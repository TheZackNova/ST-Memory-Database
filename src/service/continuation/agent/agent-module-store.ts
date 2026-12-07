/**
 * service/continuation/agent/agent-module-store.ts — 楼层锚定的叙事资料存储
 *
 * 存储策略：schema 3 帧 = checkpoint 全量基线 + 楼层 delta。读取从最近基线起按楼层顺序
 * 叠加当前 swipe 的 delta。删楼让该楼 delta 消失，折叠结果回到剩余链。
 * schema 1/2 全量快照只在读取时当成 swipe 0 的基线，成功写入才升级。
 */

import { getChatArray_ACU, saveChatToHostStrict_ACU } from '../../../data/gateways/chat-gateway';
import { getActiveChatStorageIdentity_ACU } from '../../../data/storage/chat-history';
import { buildChatFloorIdentity_ACU } from '../../../shared/chat-floor-identity';
import { findLatestTableFullCheckpointIndex_ACU } from '../../chat/material-checkpoint-sync';
import {
  foldAgentModuleSnapshot_ACU,
  planAgentModuleSnapshotWrite_ACU,
  planAgentModuleFieldWrite_ACU,
  planAgentModuleCommitDelta_ACU,
  readMessageSwipeId_ACU,
  type AgentModuleFoldResult_ACU,
  type AgentModuleFrameDeps_ACU,
} from './agent-module-frame';
import { ContinuationValidationError_ACU, createContinuationError_ACU } from '../model';
import {
  AGENT_BLOCK_CHAR_LIMIT_ACU,
  AGENT_CHRONOLOGY_PRECISIONS_ACU,
  AGENT_HOOK_IMPORTANCES_ACU,
  AGENT_HOOK_STATUSES_ACU,
  AGENT_HOT_HOOK_LIMIT_ACU,
  AGENT_MATERIAL_COMPLETION_STATES_ACU,
  AGENT_MODULE_FIELD_ACU,
  AGENT_MODULE_SCHEMA_VERSION_ACU,
  AGENT_MODULE_SCHEMA_VERSION_V1_ACU,
  AGENT_MODULE_SCHEMA_VERSION_V2_ACU,
  AGENT_PENDING_FIX_CAP_ACU,
  AGENT_PENDING_FIX_SOURCES_ACU,
  AGENT_REVEAL_STATUSES_ACU,
  AGENT_STORY_ARC_SCOPES_ACU,
  AGENT_STORY_ARC_STATUSES_ACU,
  AGENT_VOLUME_NARRATIVE_ROLES_ACU,
  AGENT_WEB_REF_SOURCES_ACU,
  AGENT_WEB_REF_STATUSES_ACU,
  type AgentChronologyEntry_ACU,
  type AgentConstraintEntry_ACU,
  type AgentHookEntry_ACU,
  type AgentInfoGapEntry_ACU,
  type AgentMaterialCompletionRecord_ACU,
  type AgentModuleSnapshot_ACU,
  type AgentModuleFieldSnapshot_ACU,
  type AgentModuleFieldUpserts_ACU,
  type AgentModuleFloorDelta_ACU,
  type AgentPendingFix_ACU,
  type AgentSettlementBoundary_ACU,
  type AgentStoryArcEntry_ACU,
  type AgentWebRefEntry_ACU,
  isAgentWritableModule_ACU,
} from './agent-model';

const IMPORTANCE_WEIGHTS_ACU: Record<string, number> = { high: 3, mid: 2, low: 1 };

function isRecord_ACU(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readText_ACU(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readIndex_ACU(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : -1;
}

function readEnum_ACU(value: unknown, allowed: readonly string[], fallback: string): string {
  return typeof value === 'string' && allowed.includes(value) ? value : fallback;
}

export function buildEmptyAgentModuleSnapshot_ACU(): AgentModuleSnapshot_ACU {
  return {
    schemaVersion: AGENT_MODULE_SCHEMA_VERSION_ACU,
    settledThroughIndex: -1,
    updatedAt: 0,
    revisions: { hooks: 0, infoGap: 0, constraints: 0, storyArc: 0, chronology: 0, webRefs: 0, userRequirements: 0 },
    hooks: [],
    infoGap: [],
    constraints: [],
    storyArc: [],
    chronology: [],
    webRefs: [],
    userRequirements: [],
    materialCompletion: { state: 'legacy_unknown', rangeStartIndex: -1, rangeEndIndex: -1, modules: {}, updatedAt: 0 },
    pendingFixes: [],
  };
}

/** 证据楼层列表：只接受非负整数，去重后升序。是否越过结算水位由事务层校验。 */
export function normalizeEvidenceIndexes_ACU(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const indexes: number[] = [];
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0) return null;
    indexes.push(item);
  }
  return [...new Set(indexes)].sort((left, right) => left - right);
}

/** 阶段编号列表：只接受正整数，去重后升序。乱序或重复是模型回写进度时的常见噪音。 */
export function normalizeStageNumbers_ACU(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const numbers = value.filter((item): item is number => typeof item === 'number' && Number.isInteger(item) && item >= 1);
  return [...new Set(numbers)].sort((left, right) => left - right);
}

function validateHookEntry_ACU(raw: unknown): AgentHookEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const summary = readText_ACU(raw.summary).trim();
  if (!id || !summary) return null;
  return {
    id,
    summary,
    status: readEnum_ACU(raw.status, AGENT_HOOK_STATUSES_ACU, 'planted') as AgentHookEntry_ACU['status'],
    importance: readEnum_ACU(raw.importance, AGENT_HOOK_IMPORTANCES_ACU, 'mid') as AgentHookEntry_ACU['importance'],
    plantedIndex: readIndex_ACU(raw.plantedIndex),
    updatedIndex: readIndex_ACU(raw.updatedIndex),
    plannedPayoff: readText_ACU(raw.plannedPayoff),
    retired: raw.retired === true,
    retiredReason: readText_ACU(raw.retiredReason),
  };
}

function validateInfoGapEntry_ACU(raw: unknown): AgentInfoGapEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const topic = readText_ACU(raw.topic).trim();
  if (!id || !topic) return null;
  const knowledge = Array.isArray(raw.characterKnowledge) ? raw.characterKnowledge : [];
  const revealStatus = readEnum_ACU(raw.revealStatus, AGENT_REVEAL_STATUSES_ACU, 'unrevealed') as AgentInfoGapEntry_ACU['revealStatus'];
  const revealIndex = readIndex_ACU(raw.revealIndex);
  return {
    id,
    topic,
    objectiveFact: readText_ACU(raw.objectiveFact),
    readerKnown: readText_ACU(raw.readerKnown),
    characterKnowledge: knowledge.flatMap(item => {
      if (!isRecord_ACU(item)) return [];
      const name = readText_ACU(item.name).trim();
      return name ? [{ name, knows: readText_ACU(item.knows) }] : [];
    }),
    revealStatus,
    // 未揭示的条目不允许携带揭示楼层，这是模型把计划写成事实的典型症状。
    revealIndex: revealStatus === 'unrevealed' || revealIndex < 0 ? null : revealIndex,
    retired: raw.retired === true,
    retiredReason: readText_ACU(raw.retiredReason),
  };
}

function readOptionalStoryArcText_ACU(raw: Record<string, unknown>, key: string): string | undefined | null {
  if (!Object.prototype.hasOwnProperty.call(raw, key)) return undefined;
  return typeof raw[key] === 'string' ? raw[key].trim() : null;
}

function readOptionalStoryArcTextList_ACU(raw: Record<string, unknown>, key: string): string[] | undefined | null {
  if (!Object.prototype.hasOwnProperty.call(raw, key)) return undefined;
  const value = raw[key];
  if (!Array.isArray(value)) return null;
  const normalized: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) return null;
    normalized.push(item.trim());
  }
  return normalized;
}

function readOptionalTargetStageRange_ACU(raw: Record<string, unknown>): { min: number; max: number } | undefined | null {
  if (!Object.prototype.hasOwnProperty.call(raw, 'targetStageRange')) return undefined;
  const value = raw.targetStageRange;
  if (!isRecord_ACU(value)) return null;
  const { min, max } = value;
  if (!Number.isInteger(min) || (min as number) < 1 || !Number.isInteger(max) || (max as number) < 1 || (min as number) > (max as number)) return null;
  return { min: min as number, max: max as number };
}

function validateStoryArcEntry_ACU(raw: unknown): AgentStoryArcEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const title = readText_ACU(raw.title).trim();
  if (!id || !title) return null;
  const narrativeRole = Object.prototype.hasOwnProperty.call(raw, 'narrativeRole')
    ? readEnum_ACU(raw.narrativeRole, AGENT_VOLUME_NARRATIVE_ROLES_ACU, '')
    : undefined;
  const targetStageRange = readOptionalTargetStageRange_ACU(raw);
  const targetTimeSpan = readOptionalStoryArcText_ACU(raw, 'targetTimeSpan');
  const progressCeiling = readOptionalStoryArcText_ACU(raw, 'progressCeiling');
  const sustainingThreads = readOptionalStoryArcTextList_ACU(raw, 'sustainingThreads');
  const payoffTargets = readOptionalStoryArcTextList_ACU(raw, 'payoffTargets');
  const completionRationale = readOptionalStoryArcText_ACU(raw, 'completionRationale');
  if (narrativeRole === '' || targetStageRange === null || targetTimeSpan === null || progressCeiling === null || sustainingThreads === null || payoffTargets === null || completionRationale === null) return null;
  return {
    id,
    scope: readEnum_ACU(raw.scope, AGENT_STORY_ARC_SCOPES_ACU, 'volume') as AgentStoryArcEntry_ACU['scope'],
    title,
    direction: readText_ACU(raw.direction),
    escalation: readText_ACU(raw.escalation),
    withheld: readText_ACU(raw.withheld),
    status: readEnum_ACU(raw.status, AGENT_STORY_ARC_STATUSES_ACU, 'planned') as AgentStoryArcEntry_ACU['status'],
    stageNumbers: normalizeStageNumbers_ACU(raw.stageNumbers),
    completionStageNumber: typeof raw.completionStageNumber === 'number' && Number.isInteger(raw.completionStageNumber) && raw.completionStageNumber >= 1 ? raw.completionStageNumber : null,
    completionState: readText_ACU(raw.completionState),
    continuationRationale: readText_ACU(raw.continuationRationale),
    narrativeRole: narrativeRole as AgentStoryArcEntry_ACU['narrativeRole'],
    targetStageRange,
    targetTimeSpan,
    progressCeiling,
    sustainingThreads,
    payoffTargets,
    completionRationale,
    retired: raw.retired === true,
    retiredReason: readText_ACU(raw.retiredReason),
  };
}

/**
 * 严格校验一条持久化的年代学记录。chronology 是 P3 才引入的字段：旧快照根本没有它，
 * 因此不存在「宽容旧形态」的需要——字段一旦出现就必须结构完整，坏条目不做静默降级。
 */
function validateChronologyEntry_ACU(raw: unknown): AgentChronologyEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const anchor = readText_ACU(raw.anchor).trim();
  const elapsed = readText_ACU(raw.elapsed).trim();
  const transition = readText_ACU(raw.transition).trim();
  if (!id || !anchor || !elapsed || !transition) return null;
  const precision = typeof raw.precision === 'string' && (AGENT_CHRONOLOGY_PRECISIONS_ACU as readonly string[]).includes(raw.precision) ? raw.precision : null;
  if (!precision) return null;
  const evidenceIndexes = normalizeEvidenceIndexes_ACU(raw.evidenceIndexes);
  if (!evidenceIndexes || !evidenceIndexes.length) return null;
  const updatedIndex = readIndex_ACU(raw.updatedIndex);
  if (updatedIndex < 0) return null;
  const retired = raw.retired === true;
  const retiredReason = readText_ACU(raw.retiredReason);
  if (retired && !retiredReason.trim()) return null;
  return {
    id,
    anchor,
    elapsed,
    precision: precision as AgentChronologyEntry_ACU['precision'],
    transition,
    evidenceIndexes,
    updatedIndex,
    retired,
    retiredReason,
  };
}

/** 取一段文本的首句，用作旧条目缺失 brief 时的兼容兜底。 */
export function firstSentence_ACU(text: string): string {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const cut = flat.split(/(?<=[。！？!?\.])\s*|\n/)[0] ?? flat;
  return cut.length > 80 ? `${cut.slice(0, 80)}…` : cut;
}

/**
 * 校验一条资料库记录。固定内容是 title 与 brief；summary 为可空的自由格式详情。
 * 旧条目的 extract 字段故意不读取：升级后不再让网页原文继续扩张聊天快照。
 */
export function validateWebRefEntry_ACU(raw: unknown): AgentWebRefEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const title = readText_ACU(raw.title).trim();
  const url = readText_ACU(raw.url).trim();
  if (!id || !title || !url) return null;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((item): item is string => typeof item === 'string' && !!item.trim()).map(item => item.trim())
    : [];
  return {
    id,
    title,
    source: readEnum_ACU(raw.source, AGENT_WEB_REF_SOURCES_ACU, 'web') as AgentWebRefEntry_ACU['source'],
    url,
    query: readText_ACU(raw.query),
    tags,
    brief: readText_ACU(raw.brief).trim() || firstSentence_ACU(readText_ACU(raw.summary)),
    summary: readText_ACU(raw.summary),
    sourceStatus: readEnum_ACU(raw.sourceStatus, AGENT_WEB_REF_STATUSES_ACU, 'unavailable') as AgentWebRefEntry_ACU['sourceStatus'],
    fetchedAt: typeof raw.fetchedAt === 'number' && raw.fetchedAt >= 0 ? raw.fetchedAt : 0,
    retired: raw.retired === true,
    retiredReason: readText_ACU(raw.retiredReason),
  };
}

function validateConstraintEntry_ACU(raw: unknown): AgentConstraintEntry_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  const id = readText_ACU(raw.id).trim();
  const text = readText_ACU(raw.text).trim();
  if (!id || !text) return null;
  return { id, text, reason: readText_ACU(raw.reason), createdIndex: readIndex_ACU(raw.createdIndex) };
}

function validateUserRequirementLine_ACU(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  return text ? text : null;
}

function readRangeIndex_ACU(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= -1 ? value : null;
}

function validateMaterialCompletion_ACU(raw: unknown, present: boolean, legacy: boolean, fallbackUpdatedAt: number): AgentMaterialCompletionRecord_ACU | null {
  if (!present) return legacy
    ? { state: 'legacy_unknown', rangeStartIndex: -1, rangeEndIndex: -1, modules: {}, updatedAt: fallbackUpdatedAt }
    : null;
  if (!isRecord_ACU(raw) || !AGENT_MATERIAL_COMPLETION_STATES_ACU.includes(raw.state as any)) return null;
  const rangeStartIndex = readRangeIndex_ACU(raw.rangeStartIndex);
  const rangeEndIndex = readRangeIndex_ACU(raw.rangeEndIndex);
  if (rangeStartIndex === null || rangeEndIndex === null || (rangeStartIndex === -1) !== (rangeEndIndex === -1) || rangeEndIndex < rangeStartIndex) return null;
  if (!isRecord_ACU(raw.modules)) return null;
  const modules: AgentMaterialCompletionRecord_ACU['modules'] = {};
  for (const [module, state] of Object.entries(raw.modules)) {
    if (!isAgentWritableModule_ACU(module) || !AGENT_MATERIAL_COMPLETION_STATES_ACU.includes(state as any)) return null;
    modules[module] = state as AgentMaterialCompletionRecord_ACU['state'];
  }
  if (typeof raw.updatedAt !== 'number' || !Number.isInteger(raw.updatedAt) || raw.updatedAt < 0) return null;
  return { state: raw.state as AgentMaterialCompletionRecord_ACU['state'], rangeStartIndex, rangeEndIndex, modules, updatedAt: raw.updatedAt };
}

/** 缺字段视为空数组。字段存在但不合法时返回 null，调用方决定拒绝或抢救。 */
function validatePendingFixes_ACU(raw: unknown, present: boolean, legacy: boolean, fallbackUpdatedAt: number): AgentPendingFix_ACU[] | null {
  if (!present) return [];
  if (!Array.isArray(raw) || raw.length > AGENT_PENDING_FIX_CAP_ACU) return null;
  const fixes: AgentPendingFix_ACU[] = [];
  for (const item of raw) {
    if (!isRecord_ACU(item) || !isAgentWritableModule_ACU(item.module)) return null;
    if (typeof item.agentName !== 'string' || !item.agentName.trim() || typeof item.lastError !== 'string' || !item.lastError.trim()) return null;
    if (typeof item.attempts !== 'number' || !Number.isInteger(item.attempts) || item.attempts < 1 || item.attempts > 99) return null;
    if (typeof item.firstFailedAtIndex !== 'number' || !Number.isInteger(item.firstFailedAtIndex) || item.firstFailedAtIndex < -1) return null;
    if (!Array.isArray(item.violations) || item.violations.length > 32) return null;
    const violations: AgentPendingFix_ACU['violations'] = [];
    for (const violation of item.violations) {
      if (!isRecord_ACU(violation) || typeof violation.path !== 'string' || typeof violation.message !== 'string' || !violation.message.trim()) return null;
      if (violation.id !== undefined && (typeof violation.id !== 'string' || !violation.id.trim())) return null;
      if (violation.source !== undefined && !AGENT_PENDING_FIX_SOURCES_ACU.includes(violation.source as any)) return null;
      if (violation.rejectionKind !== undefined && violation.rejectionKind !== 'empty_patch') return null;
      if (violation.revision !== undefined && (typeof violation.revision !== 'number' || !Number.isInteger(violation.revision) || violation.revision < 0)) return null;
      if (violation.rejectionKind === 'empty_patch' && (violation.source !== 'contract_rejected'
        || typeof violation.id !== 'string' || /[.#:]/.test(violation.id)
        || violation.path !== `${item.module}#${violation.id}.emptyPatch` || violation.revision === undefined)) return null;
      violations.push({ path: violation.path, message: violation.message,
        ...(typeof violation.id === 'string' ? { id: violation.id } : {}),
        ...(violation.source !== undefined ? { source: violation.source as AgentPendingFix_ACU['source'] } : {}),
        ...(violation.rejectionKind === 'empty_patch' ? { rejectionKind: 'empty_patch' as const } : {}),
        ...(typeof violation.revision === 'number' ? { revision: violation.revision } : {}) });
    }
    const source = AGENT_PENDING_FIX_SOURCES_ACU.includes(item.source as any) ? item.source as AgentPendingFix_ACU['source'] : legacy ? 'transaction_rejected' : null;
    const completion = item.completion === 'partial' || item.completion === 'failed' ? item.completion : legacy ? 'failed' : null;
    const rangeStartIndex = readRangeIndex_ACU(item.rangeStartIndex ?? (legacy ? item.firstFailedAtIndex : undefined));
    const rangeEndIndex = readRangeIndex_ACU(item.rangeEndIndex ?? (legacy ? item.firstFailedAtIndex : undefined));
    const acceptedKeys = Array.isArray(item.acceptedKeys)
      ? item.acceptedKeys.filter((value): value is string => typeof value === 'string' && !!value.trim())
      : legacy ? [] : null;
    const createdAt = typeof item.createdAt === 'number' && Number.isInteger(item.createdAt) && item.createdAt >= 0
      ? item.createdAt : legacy ? fallbackUpdatedAt : null;
    const updatedAt = typeof item.updatedAt === 'number' && Number.isInteger(item.updatedAt) && item.updatedAt >= 0
      ? item.updatedAt : legacy ? fallbackUpdatedAt : null;
    if (!source || !completion || rangeStartIndex === null || rangeEndIndex === null || rangeEndIndex < rangeStartIndex || !acceptedKeys || createdAt === null || updatedAt === null || updatedAt < createdAt) return null;
    fixes.push({
      module: item.module,
      agentName: item.agentName,
      violations,
      attempts: item.attempts,
      firstFailedAtIndex: item.firstFailedAtIndex,
      lastError: item.lastError,
      source,
      completion,
      rangeStartIndex,
      rangeEndIndex,
      acceptedKeys: [...new Set(acceptedKeys)],
      createdAt,
      updatedAt,
    });
  }
  return fixes;
}

function validateSettlementBoundary_ACU(raw: unknown): AgentSettlementBoundary_ACU | null {
  if (!isRecord_ACU(raw) || readIndex_ACU(raw.startIndex) < 0
    || readIndex_ACU(raw.userMessageId) < 1 || typeof raw.reason !== 'string' || !raw.reason.trim()
    || typeof raw.updatedAt !== 'number' || !Number.isInteger(raw.updatedAt) || raw.updatedAt < 0) return null;
  const skippedPendingFixes = validatePendingFixes_ACU(raw.skippedPendingFixes, true, false, raw.updatedAt);
  if (!skippedPendingFixes) return null;
  return {
    startIndex: raw.startIndex as number,
    userMessageId: raw.userMessageId as number,
    reason: raw.reason,
    updatedAt: raw.updatedAt,
    skippedPendingFixes,
  };
}

/**
 * 校验一份持久化快照。非法返回 null 而不抛错，让读取端可以继续向前寻找上一个合法快照，
 * 因为某一楼层的字段可能只是被外部工具污染，不代表整条链路不可用。
 */
export function validateAgentModuleSnapshot_ACU(raw: unknown): AgentModuleSnapshot_ACU | null {
  if (!isRecord_ACU(raw)) return null;
  if (raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_V1_ACU && raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_V2_ACU && raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_ACU) return null;
  const legacy = raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_ACU;
  const updatedAt = typeof raw.updatedAt === 'number' && raw.updatedAt >= 0 ? raw.updatedAt : 0;
  if (!isRecord_ACU(raw.revisions)) return null;
  if (!Array.isArray(raw.hooks) || !Array.isArray(raw.infoGap) || !Array.isArray(raw.constraints)) return null;
  const settledThroughIndex = readIndex_ACU(raw.settledThroughIndex);
  if (settledThroughIndex < 0) return null;
  // storyArc 晚于前三个模块加入，存量楼层的快照里没有这个键。写成必需会让全部历史快照
  // 被判非法、资料静默回退成空，因此这里按「有则校验、无则空数组」处理。
  const storyArc = Array.isArray(raw.storyArc) ? raw.storyArc : [];
  const validatedStoryArc = storyArc.map(validateStoryArcEntry_ACU);
  // 总纲条目不能像普通搜索命中一样被悄悄过滤；任一结构损坏都应让读取端回退上一份完整快照。
  if (validatedStoryArc.some(entry => entry === null)) return null;
  // chronology 同样后于早期快照加入：缺字段兼容为空账本；但字段一旦存在就必须整体合法——
  // 时间事实被静默过滤比暂时回退旧快照更危险（后续结算会基于错误的时间线登记新事实）。
  if (Object.prototype.hasOwnProperty.call(raw, 'chronology') && !Array.isArray(raw.chronology)) return null;
  const chronology = Array.isArray(raw.chronology) ? raw.chronology : [];
  const validatedChronology = chronology.map(validateChronologyEntry_ACU);
  if (validatedChronology.some(entry => entry === null)) return null;
  if (Object.prototype.hasOwnProperty.call(raw, 'webRefs') && !Array.isArray(raw.webRefs)) return null;
  const webRefs = Array.isArray(raw.webRefs) ? raw.webRefs : [];
  // userRequirements 晚于早期快照加入：缺字段兼容为空清单；字段一旦存在就必须是字符串数组，
  // 且每条 trim 后非空——静默丢掉用户要求比暂时回退旧快照更危险。
  if (Object.prototype.hasOwnProperty.call(raw, 'userRequirements') && !Array.isArray(raw.userRequirements)) return null;
  const userRequirementsRaw = Array.isArray(raw.userRequirements) ? raw.userRequirements : [];
  const validatedUserRequirements = userRequirementsRaw.map(validateUserRequirementLine_ACU);
  if (validatedUserRequirements.some(entry => entry === null)) return null;
  const pendingPresent = Object.prototype.hasOwnProperty.call(raw, 'pendingFixes');
  const pendingFixes = validatePendingFixes_ACU(raw.pendingFixes, pendingPresent, legacy, updatedAt);
  if (!pendingFixes) return null;
  const completionPresent = Object.prototype.hasOwnProperty.call(raw, 'materialCompletion');
  const materialCompletion = validateMaterialCompletion_ACU(raw.materialCompletion, completionPresent, legacy, updatedAt);
  if (!materialCompletion) return null;
  const settlementBoundary = raw.settlementBoundary === undefined ? undefined : validateSettlementBoundary_ACU(raw.settlementBoundary);
  if (settlementBoundary === null) return null;
  return {
    schemaVersion: AGENT_MODULE_SCHEMA_VERSION_ACU,
    settledThroughIndex,
    updatedAt,
    revisions: {
      hooks: Math.max(0, readIndex_ACU(raw.revisions.hooks)),
      infoGap: Math.max(0, readIndex_ACU(raw.revisions.infoGap)),
      constraints: Math.max(0, readIndex_ACU(raw.revisions.constraints)),
      storyArc: Math.max(0, readIndex_ACU(raw.revisions.storyArc)),
      chronology: Math.max(0, readIndex_ACU(raw.revisions.chronology)),
      webRefs: Math.max(0, readIndex_ACU(raw.revisions.webRefs)),
      userRequirements: Math.max(0, readIndex_ACU(raw.revisions.userRequirements)),
    },
    hooks: raw.hooks.flatMap(item => { const entry = validateHookEntry_ACU(item); return entry ? [entry] : []; }),
    infoGap: raw.infoGap.flatMap(item => { const entry = validateInfoGapEntry_ACU(item); return entry ? [entry] : []; }),
    constraints: raw.constraints.flatMap(item => { const entry = validateConstraintEntry_ACU(item); return entry ? [entry] : []; }),
    storyArc: validatedStoryArc as AgentStoryArcEntry_ACU[],
    chronology: validatedChronology as AgentChronologyEntry_ACU[],
    webRefs: webRefs.flatMap(item => { const entry = validateWebRefEntry_ACU(item); return entry ? [entry] : []; }),
    userRequirements: validatedUserRequirements as string[],
    materialCompletion,
    pendingFixes,
    ...(settlementBoundary ? { settlementBoundary } : {}),
  };
}

/**
 * 宽容解析一份损坏的快照：丢掉单条非法记录、修正非法水位，尽量保住其余数据。
 * 只在严格路径全程无命中时作为兜底使用——静默回退成空快照会让用户误以为数据从未写入。
 */
export function salvageAgentModuleSnapshot_ACU(raw: unknown): { snapshot: AgentModuleSnapshot_ACU; problems: string[] } | null {
  if (!isRecord_ACU(raw)) return null;
  const problems: string[] = [];
  if (raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_V1_ACU && raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_V2_ACU && raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_ACU) {
    problems.push(`schemaVersion=${String(raw.schemaVersion)} không khớp với hiện tại ${AGENT_MODULE_SCHEMA_VERSION_ACU}`);
  }
  const revisions = isRecord_ACU(raw.revisions) ? raw.revisions : {};
  const pick = <T>(list: unknown, validate: (item: unknown) => T | null, label: string): T[] => {
    if (!Array.isArray(list)) { if (list !== undefined) problems.push(`${label} không phải mảng`); return []; }
    const kept: T[] = [];
    list.forEach((item, index) => { const entry = validate(item); if (entry) kept.push(entry); else problems.push(`${label}[${index}] có cấu trúc không hợp lệ, đã bỏ`); });
    return kept;
  };
  const settledThroughIndex = readIndex_ACU(raw.settledThroughIndex);
  if (settledThroughIndex < 0) problems.push(`settledThroughIndex=${String(raw.settledThroughIndex)} không hợp lệ, xử lý như 0`);
  const updatedAt = typeof raw.updatedAt === 'number' && raw.updatedAt >= 0 ? raw.updatedAt : 0;
  const legacy = raw.schemaVersion !== AGENT_MODULE_SCHEMA_VERSION_ACU;
  const pendingPresent = Object.prototype.hasOwnProperty.call(raw, 'pendingFixes');
  const pendingFixes = validatePendingFixes_ACU(raw.pendingFixes, pendingPresent, legacy, updatedAt);
  if (!pendingFixes) problems.push('pendingFixes có cấu trúc không hợp lệ, đã đọc như mảng rỗng');
  const completionPresent = Object.prototype.hasOwnProperty.call(raw, 'materialCompletion');
  const materialCompletion = validateMaterialCompletion_ACU(raw.materialCompletion, completionPresent, legacy, updatedAt);
  if (!materialCompletion) problems.push('materialCompletion có cấu trúc không hợp lệ, đã đọc như legacy_unknown');
  const snapshot: AgentModuleSnapshot_ACU = {
    schemaVersion: AGENT_MODULE_SCHEMA_VERSION_ACU,
    settledThroughIndex: Math.max(0, settledThroughIndex),
    updatedAt,
    revisions: {
      hooks: Math.max(0, readIndex_ACU(revisions.hooks)),
      infoGap: Math.max(0, readIndex_ACU(revisions.infoGap)),
      constraints: Math.max(0, readIndex_ACU(revisions.constraints)),
      storyArc: Math.max(0, readIndex_ACU(revisions.storyArc)),
      chronology: Math.max(0, readIndex_ACU(revisions.chronology)),
      webRefs: Math.max(0, readIndex_ACU(revisions.webRefs)),
      userRequirements: Math.max(0, readIndex_ACU(revisions.userRequirements)),
    },
    hooks: pick(raw.hooks, validateHookEntry_ACU, 'hooks'),
    infoGap: pick(raw.infoGap, validateInfoGapEntry_ACU, 'infoGap'),
    constraints: pick(raw.constraints, validateConstraintEntry_ACU, 'constraints'),
    storyArc: pick(raw.storyArc, validateStoryArcEntry_ACU, 'storyArc'),
    chronology: pick(raw.chronology, validateChronologyEntry_ACU, 'chronology'),
    webRefs: pick(raw.webRefs, validateWebRefEntry_ACU, 'webRefs'),
    userRequirements: pick(raw.userRequirements, validateUserRequirementLine_ACU, 'userRequirements'),
    materialCompletion: materialCompletion ?? { state: 'legacy_unknown', rangeStartIndex: -1, rangeEndIndex: -1, modules: {}, updatedAt },
    pendingFixes: pendingFixes ?? [],
    ...(validateSettlementBoundary_ACU(raw.settlementBoundary) ? { settlementBoundary: validateSettlementBoundary_ACU(raw.settlementBoundary)! } : {}),
  };
  return { snapshot, problems };
}

/** 一次读取的诊断：哪些楼层带有资料字段、基线在哪一楼、折叠了多少 delta。 */
export interface AgentModuleSnapshotReadDiagnostics_ACU {
  /** 带资料字段的楼层（从头到尾）。 */
  candidates: Array<{ index: number; valid: boolean; problems: string[] }>;
  /** 当前基线所在楼层；无基线时为 null。 */
  adoptedIndex: number | null;
  /** 采用的是否为宽容抢救结果。 */
  salvaged: boolean;
  /** 生效 schema 3 / legacy 基线的楼层。 */
  checkpointIndex: number | null;
  /** 基线之后实际叠加上的 delta 数。 */
  foldedDeltaCount: number;
}

let lastReadDiagnostics_ACU: AgentModuleSnapshotReadDiagnostics_ACU = {
  candidates: [],
  adoptedIndex: null,
  salvaged: false,
  checkpointIndex: null,
  foldedDeltaCount: 0,
};

export function agentModuleFrameDeps_ACU(): AgentModuleFrameDeps_ACU {
  return {
    validateSnapshot: validateAgentModuleSnapshot_ACU,
    salvageSnapshot: salvageAgentModuleSnapshot_ACU,
    emptySnapshot: buildEmptyAgentModuleSnapshot_ACU,
  };
}

/** 最近一次 readAgentModuleSnapshot_ACU 的诊断信息，供面板解释“为什么资料是空的/是旧的”。 */
export function readAgentModuleSnapshotDiagnostics_ACU(): AgentModuleSnapshotReadDiagnostics_ACU {
  return lastReadDiagnostics_ACU;
}

/**
 * 读取当前生效的资料快照。
 * 从最近的 checkpoint 起按楼层顺序叠加当前 swipe 的 delta。全程无合法基线但存在损坏快照时，
 * 对最靠近末楼的一份做宽容抢救并记录诊断——数据消失必须可解释。水位不再按数组长度钳制。
 * @param chat 聊天数组，缺省取当前聊天
 * @returns 折叠后的快照；没有任何资料时返回 settledThroughIndex = -1 的空快照
 */
export function readAgentModuleSnapshot_ACU(chat?: any[]): AgentModuleSnapshot_ACU {
  const messages = Array.isArray(chat) ? chat : getChatArray_ACU();
  const folded = foldAgentModuleSnapshot_ACU(messages, agentModuleFrameDeps_ACU());
  lastReadDiagnostics_ACU = {
    candidates: folded.candidates,
    adoptedIndex: folded.adoptedIndex,
    salvaged: folded.salvaged,
    checkpointIndex: folded.checkpointIndex,
    foldedDeltaCount: folded.foldedDeltaCount,
  };
  if (folded.salvaged) {
    console.warn(`[龙血玄黄·数据库][续写资料] 楼层 ${folded.adoptedIndex} 的资料快照未通过严格校验，已按宽容模式读取：${folded.candidates.find(item => item.index === folded.adoptedIndex)?.problems.join('; ') ?? ''}`);
  }
  return folded.snapshot;
}

/**
 * 读取当前生效资料的分栏视图（模块 → ID → 栏目）。
 * 与 readAgentModuleSnapshot_ACU 同一次折叠：完整领域数组仍只来自整条 writes；
 * 逐栏 delta 提交的 partial 记录只出现在本视图，不进入领域数组。
 */
export function readAgentModuleFieldSnapshot_ACU(chat?: any[]): AgentModuleFieldSnapshot_ACU {
  const messages = Array.isArray(chat) ? chat : getChatArray_ACU();
  const folded = foldAgentModuleSnapshot_ACU(messages, agentModuleFrameDeps_ACU());
  lastReadDiagnostics_ACU = {
    candidates: folded.candidates,
    adoptedIndex: folded.adoptedIndex,
    salvaged: folded.salvaged,
    checkpointIndex: folded.checkpointIndex,
    foldedDeltaCount: folded.foldedDeltaCount,
  };
  return folded.fields;
}
/**
 * 把快照写入指定楼层并真实提交到宿主。
 *
 * 结算水位以快照自带的 settledThroughIndex 为准，只做合法性钳制（0 ≤ 水位 ≤ 承载楼层）：
 * 写盘不推水位——立总纲、用户手动保存都不代表未结算正文被结算过，水位推进只由
 * 结算派工成功后显式设置。
 * @param chat 聊天数组
 * @param targetIndex 承载快照的楼层下标，通常是当前末楼
 * @param snapshot 待写入的全量快照
 */
export async function writeAgentModuleSnapshot_ACU(chat: any[], targetIndex: number, snapshot: AgentModuleSnapshot_ACU): Promise<void> {
  const message = Array.isArray(chat) ? chat[targetIndex] : null;
  if (!message || typeof message !== 'object') {
    throw new ContinuationValidationError_ACU(createContinuationError_ACU('CONTINUATION_AGENT_SNAPSHOT_INVALID', 'agent_persist', 'Tầng đích của snapshot tư liệu Agent không khả dụng', false, { targetIndex }));
  }
  const plan = planAgentModuleSnapshotWrite_ACU(
    chat,
    targetIndex,
    snapshot,
    agentModuleFrameDeps_ACU(),
    findLatestTableFullCheckpointIndex_ACU(chat),
  );
  if (!plan.changed) return;
  try {
    for (const assignment of plan.assignments) {
      const container = chat[assignment.index] as Record<string, unknown>;
      if (assignment.value === undefined) delete container[AGENT_MODULE_FIELD_ACU];
      else container[AGENT_MODULE_FIELD_ACU] = assignment.value;
    }
    await saveChatToHostStrict_ACU();
  } catch (error) {
    for (const assignment of plan.assignments) {
      const container = chat[assignment.index] as Record<string, unknown>;
      if (assignment.existed) container[AGENT_MODULE_FIELD_ACU] = assignment.previous;
      else delete container[AGENT_MODULE_FIELD_ACU];
    }
    throw new ContinuationValidationError_ACU(createContinuationError_ACU('CONTINUATION_AGENT_SNAPSHOT_INVALID', 'agent_persist', 'Ghi snapshot tư liệu Agent xuống lưu trữ thất bại, đã khôi phục các trường của tầng', false, { targetIndex, message: error instanceof Error ? error.message : String(error) }));
  }
}

/**
 * 把逐栏写集作为一条 fieldUpserts delta 写入目标楼层并真实提交到宿主。
 * 不触碰领域数组：缺栏记录只进入受控分栏视图（readAgentModuleFieldSnapshot_ACU），
 * 完整条目仍由整条 writes 路径投影。宿主保存失败时逐楼还原，不报“已写入”。
 */
export async function writeAgentModuleFields_ACU(chat: any[], targetIndex: number, fieldUpserts: AgentModuleFieldUpserts_ACU): Promise<boolean> {
  const message = Array.isArray(chat) ? chat[targetIndex] : null;
  if (!message || typeof message !== 'object') {
    throw new ContinuationValidationError_ACU(createContinuationError_ACU('CONTINUATION_AGENT_SNAPSHOT_INVALID', 'agent_persist', 'Tầng đích của việc ghi theo cột của Agent không khả dụng', false, { targetIndex }));
  }
  const plan = planAgentModuleFieldWrite_ACU(chat, targetIndex, fieldUpserts, agentModuleFrameDeps_ACU());
  if (!plan.changed) return false;
  try {
    for (const assignment of plan.assignments) {
      const container = chat[assignment.index] as Record<string, unknown>;
      if (assignment.value === undefined) delete container[AGENT_MODULE_FIELD_ACU];
      else container[AGENT_MODULE_FIELD_ACU] = assignment.value;
    }
    await saveChatToHostStrict_ACU();
    return true;
  } catch (error) {
    for (const assignment of plan.assignments) {
      const container = chat[assignment.index] as Record<string, unknown>;
      if (assignment.existed) container[AGENT_MODULE_FIELD_ACU] = assignment.previous;
      else delete container[AGENT_MODULE_FIELD_ACU];
    }
    throw new ContinuationValidationError_ACU(createContinuationError_ACU('CONTINUATION_AGENT_SNAPSHOT_INVALID', 'agent_persist', 'Ghi theo cột của Agent xuống lưu trữ thất bại, đã khôi phục các trường của tầng', false, { targetIndex, message: error instanceof Error ? error.message : String(error) }));
  }
}

function rejectSnapshotEdit_ACU(message: string, details?: Record<string, unknown>): never {
  throw new ContinuationValidationError_ACU(createContinuationError_ACU('CONTINUATION_AGENT_SNAPSHOT_INVALID', 'agent_persist', message, false, details));
}

/** 一次性折叠快照与分栏视图，并保留损坏帧的结构化诊断供提交门禁使用。 */
export function readAgentModuleFoldState_ACU(chat: any[]): AgentModuleFoldResult_ACU {
  return foldAgentModuleSnapshot_ACU(chat, agentModuleFrameDeps_ACU());
}

/** 只标记可观察到的保存与同内存聊天折叠结果；宿主没有独立文件重读原语。 */
export interface AgentModuleCommitResult_ACU {
  status: 'committed' | 'persist_failed' | 'readback_failed';
  reason?: string;
  recovery?: 'saved' | 'failed' | 'unavailable';
}

/** 规划前固定聊天各楼资料字段；未暂存的旧楼仍可能在保存监听器中被改动。 */
function agentModuleFloorIdentity_ACU(message: any, index: number): string {
  return buildChatFloorIdentity_ACU(message, index);
}

export function captureAgentModuleCommitBaseline_ACU(chat: any[]): {
  identity: string;
  floors: Array<{ floorIdentity: string; swipeId: string; existed: boolean; content: string | undefined }>;
} {
  const asJson = (value: unknown): string | undefined => JSON.stringify(value);
  return { identity: getActiveChatStorageIdentity_ACU(chat), floors: chat.map((message, index) => ({
    floorIdentity: agentModuleFloorIdentity_ACU(message, index),
    swipeId: readMessageSwipeId_ACU(message),
    existed: Object.prototype.hasOwnProperty.call(message, AGENT_MODULE_FIELD_ACU),
    content: asJson(message?.[AGENT_MODULE_FIELD_ACU]),
  })) };
}

/** 已授权的逐栏变化提交到宿主一次；保存后折叠回读。失败时尽可能补偿，不把补偿称作事务。 */
export async function writeAgentModuleCommitDelta_ACU(
  chat: any[],
  targetIndex: number,
  changes: Pick<AgentModuleFloorDelta_ACU, 'writes' | 'revisions' | 'fieldUpserts' | 'removedIds' | 'pendingFixes' | 'materialCompletion' | 'settlementBoundary'>,
  updatedAt: number,
  verify: (folded: AgentModuleFoldResult_ACU) => boolean,
  baseline: ReturnType<typeof captureAgentModuleCommitBaseline_ACU>,
  isCurrent?: () => boolean,
): Promise<AgentModuleCommitResult_ACU> {
  const asJson = (value: unknown): string | undefined => JSON.stringify(value);
  const floorCurrent = (index: number): boolean => {
    const message = chat[index];
    const entry = baseline.floors[index];
    return !!message && !!entry && agentModuleFloorIdentity_ACU(message, index) === entry.floorIdentity
      && readMessageSwipeId_ACU(message) === entry.swipeId;
  };
  const baselineIntact = (excluded: ReadonlySet<number> = new Set()): boolean =>
    getChatArray_ACU() === chat && getActiveChatStorageIdentity_ACU(chat) === baseline.identity
    && chat.length === baseline.floors.length && baseline.floors.every((entry, index) =>
      floorCurrent(index) && (excluded.has(index) || (
        Object.prototype.hasOwnProperty.call(chat[index], AGENT_MODULE_FIELD_ACU) === entry.existed
        && asJson(chat[index][AGENT_MODULE_FIELD_ACU]) === entry.content)));
  if (!baselineIntact() || isCurrent?.() === false) return { status: 'persist_failed', reason: 'Đường cơ sở tư liệu hoặc hợp đồng giao việc đã thay đổi trong lúc hoạch định', recovery: 'unavailable' };
  const plan = planAgentModuleCommitDelta_ACU(chat, targetIndex, changes, agentModuleFrameDeps_ACU(), findLatestTableFullCheckpointIndex_ACU(chat), updatedAt);
  if (!plan.changed || getChatArray_ACU() !== chat || targetIndex !== chat.length - 1) {
    return { status: 'persist_failed', reason: 'Đích nộp hoặc danh tính cuộc trò chuyện đã thay đổi' };
  }
  const identity = getActiveChatStorageIdentity_ACU(chat);
  const assigned = plan.assignments.map(assignment => ({ ...assignment,
    expected: JSON.stringify(assignment.value) }));
  const intact = (): boolean => getChatArray_ACU() === chat
    && getActiveChatStorageIdentity_ACU(chat) === identity && targetIndex === chat.length - 1
    && chat.length === baseline.floors.length && baseline.floors.every((_, index) => floorCurrent(index));
  const stagedIndexes = new Set(plan.assignments.map(assignment => assignment.index));
  const untouched = (): boolean => baselineIntact(stagedIndexes);
  const ours = (): boolean => assigned.every(assignment =>
    !!chat[assignment.index] && Object.prototype.hasOwnProperty.call(chat[assignment.index], AGENT_MODULE_FIELD_ACU) === (assignment.value !== undefined)
    && asJson(chat[assignment.index][AGENT_MODULE_FIELD_ACU]) === assignment.expected);
  const restore = (): boolean => {
    if (!intact() || !ours()) return false;
    for (const assignment of assigned) {
      const message = chat[assignment.index] as Record<string, unknown>;
      if (assignment.existed) message[AGENT_MODULE_FIELD_ACU] = assignment.previous;
      else delete message[AGENT_MODULE_FIELD_ACU];
    }
    return true;
  };
  const recover = async (): Promise<AgentModuleCommitResult_ACU['recovery']> => {
    const staleBaseline = !untouched();
    if (staleBaseline || isCurrent?.() === false || !restore() || !intact()) return 'unavailable';
    const restored = assigned.map(assignment => ({ exists: Object.prototype.hasOwnProperty.call(chat[assignment.index], AGENT_MODULE_FIELD_ACU),
      content: asJson(chat[assignment.index][AGENT_MODULE_FIELD_ACU]) }));
    try {
      await saveChatToHostStrict_ACU();
      return !staleBaseline && baselineIntact() && intact() && assigned.every((assignment, index) =>
        Object.prototype.hasOwnProperty.call(chat[assignment.index], AGENT_MODULE_FIELD_ACU) === restored[index].exists
        && asJson(chat[assignment.index][AGENT_MODULE_FIELD_ACU]) === restored[index].content) ? 'saved' : 'unavailable';
    } catch { return 'failed'; }
  };
  for (const assignment of assigned) {
    const message = chat[assignment.index] as Record<string, unknown>;
    if (assignment.value === undefined) delete message[AGENT_MODULE_FIELD_ACU];
    else message[AGENT_MODULE_FIELD_ACU] = assignment.value;
  }
  if (!intact() || !untouched() || isCurrent?.() === false) {
    restore();
    return { status: 'persist_failed', reason: 'Cuộc trò chuyện, đường cơ sở tư liệu hoặc hợp đồng giao việc đã thay đổi trước khi lưu', recovery: 'unavailable' };
  }
  try { await saveChatToHostStrict_ACU(); }
  catch (error) {
    return { status: 'persist_failed', reason: error instanceof Error ? error.message : String(error), recovery: await recover() };
  }
  try {
    if (isCurrent?.() !== false && intact() && ours() && untouched() && verify(readAgentModuleFoldState_ACU(chat))) return { status: 'committed' };
  } catch (error) {
    return { status: 'readback_failed', reason: error instanceof Error ? error.message : String(error), recovery: await recover() };
  }
  return { status: 'readback_failed', reason: 'Sau khi máy chủ lưu, danh tính cuộc trò chuyện, các trường tư liệu hoặc kết quả gộp không nhất quán', recovery: await recover() };
}

/**
 * 用户手动改写资料快照。
 *
 * 与子代理写入的关键区别是「不容忍静默丢条目」：校验器为了容错会丢掉结构非法的单条记录，
 * 那对模型输出是合理的降级，但对用户编辑是数据丢失——用户会以为自己保存成功了。因此这里
 * 逐类比对条目数，只要有条目被丢弃就整份拒绝并指出是哪一类。
 * @param raw 用户编辑后的快照对象（可只带 hooks / infoGap / constraints / storyArc）
 * @param chat 聊天数组，缺省取当前聊天
 * @returns 落盘后的快照
 */
export async function replaceAgentModuleSnapshotByUser_ACU(raw: unknown, chat?: any[],
  storage?: {
    readModuleSnapshot: (chat: any[]) => AgentModuleSnapshot_ACU;
    writeModuleSnapshot: (chat: any[], targetIndex: number, snapshot: AgentModuleSnapshot_ACU) => Promise<void>;
  },
): Promise<AgentModuleSnapshot_ACU> {
  const messages = Array.isArray(chat) ? chat : getChatArray_ACU();
  const targetIndex = messages.length - 1;
  if (targetIndex < 0) rejectSnapshotEdit_ACU('Cuộc trò chuyện hiện tại không có tầng nào để chứa snapshot tư liệu');
  if (!isRecord_ACU(raw)) rejectSnapshotEdit_ACU('Snapshot tư liệu phải là đối tượng JSON');
  const current = (storage?.readModuleSnapshot ?? readAgentModuleSnapshot_ACU)(messages);
  const merged = {
    ...current,
    ...raw,
    schemaVersion: AGENT_MODULE_SCHEMA_VERSION_ACU,
    // 手动保存不推进结算水位：用户改资料不代表未结算正文被结算过。保留现有水位，
    // 新聊天的 -1 钳制为 0（校验器拒绝负值），上限钳制交给写盘函数。
    settledThroughIndex: Math.max(current.settledThroughIndex, 0),
    // 手动编辑同样推进修订号：否则携带旧修订号的子代理写集会通过并覆盖用户刚保存的内容。
    revisions: {
      hooks: current.revisions.hooks + 1,
      infoGap: current.revisions.infoGap + 1,
      constraints: current.revisions.constraints + 1,
      storyArc: current.revisions.storyArc + 1,
      chronology: current.revisions.chronology + 1,
      webRefs: current.revisions.webRefs + 1,
      userRequirements: current.revisions.userRequirements + 1,
    },
  };
  const validated = validateAgentModuleSnapshot_ACU(merged);
  if (!validated) rejectSnapshotEdit_ACU('Cấu trúc snapshot tư liệu không hợp lệ: hooks / infoGap / constraints phải là mảng; storyArc / chronology một khi được cung cấp thì toàn bộ cấu trúc phải hợp lệ (mỗi mục chronology cần id/anchor/elapsed/transition không rỗng, precision hợp lệ, evidenceIndexes là số nguyên không âm không rỗng và updatedIndex không âm, retire cần nêu lý do)');
  const checks: Array<[string, unknown, readonly unknown[]]> = [
    ['Sổ phục bút hooks', merged.hooks, validated.hooks],
    ['Chênh lệch thông tin infoGap', merged.infoGap, validated.infoGap],
    ['Ràng buộc dài hạn constraints', merged.constraints, validated.constraints],
    ['Tổng cương câu chuyện storyArc', merged.storyArc, validated.storyArc],
    ['Sổ niên đại học câu chuyện chronology', merged.chronology, validated.chronology],
    ['Kho tư liệu bách khoa webRefs', merged.webRefs, validated.webRefs],
    ['Yêu cầu người dùng userRequirements', merged.userRequirements, validated.userRequirements],
  ];
  for (const [label, input, accepted] of checks) {
    const inputLength = Array.isArray(input) ? input.length : 0;
    if (inputLength !== accepted.length) {
      rejectSnapshotEdit_ACU(`${label} có ${inputLength - accepted.length} bản ghi không đạt yêu cầu cấu trúc (id và các trường văn bản chính không được rỗng), toàn bộ chỉnh sửa chưa được lưu`, { label, inputLength, acceptedLength: accepted.length });
    }
  }
  await (storage?.writeModuleSnapshot ?? writeAgentModuleSnapshot_ACU)(messages, targetIndex, validated);
  return validated;
}

/**
 * 从全部楼层清除资料快照字段。用于「一键清空」，只删扩展字段，绝不触碰正文。
 * @param chat 聊天数组，缺省取当前聊天
 * @returns 是否有楼层被改动
 */
export async function clearAgentModuleField_ACU(chat?: any[]): Promise<boolean> {
  const messages = Array.isArray(chat) ? chat : getChatArray_ACU();
  let changed = false;
  for (const message of messages) {
    if (!message || typeof message !== 'object') continue;
    if (!Object.prototype.hasOwnProperty.call(message, AGENT_MODULE_FIELD_ACU)) continue;
    delete (message as Record<string, unknown>)[AGENT_MODULE_FIELD_ACU];
    changed = true;
  }
  if (changed) await saveChatToHostStrict_ACU();
  return changed;
}

function truncateAgentBlock_ACU(text: string): string {
  if (text.length <= AGENT_BLOCK_CHAR_LIMIT_ACU) return text;
  return `${text.slice(0, AGENT_BLOCK_CHAR_LIMIT_ACU)}\n(Khối tư liệu này vượt giới hạn ${AGENT_BLOCK_CHAR_LIMIT_ACU} chữ, đã cắt bớt; phần chưa hiển thị không có nghĩa là không tồn tại)`;
}

function compareHooks_ACU(left: AgentHookEntry_ACU, right: AgentHookEntry_ACU): number {
  const weight = (IMPORTANCE_WEIGHTS_ACU[right.importance] ?? 0) - (IMPORTANCE_WEIGHTS_ACU[left.importance] ?? 0);
  return weight !== 0 ? weight : right.plantedIndex - left.plantedIndex;
}

/**
 * 渲染伏笔账本的热上下文。
 * @param snapshot 当前快照
 * @returns 自然语言文本；活跃条目超过上限时如实标注未展示数量
 */
export function renderAgentHooksLedger_ACU(snapshot: AgentModuleSnapshot_ACU): string {
  // 修订号必须放在首行：材料超长被截断时也不会丢失并发校验依据。
  const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.hooks}`;
  const active = snapshot.hooks.filter(hook => !hook.retired);
  if (!active.length) return `${head}\nHiện không có phục bút đang hoạt động.`;
  const sorted = [...active].sort(compareHooks_ACU);
  const shown = sorted.slice(0, AGENT_HOT_HOOK_LIMIT_ACU);
  const lines = shown.map(hook => [
    `- [${hook.id}] mức quan trọng=${hook.importance} trạng thái=${hook.status} tầng gieo=${hook.plantedIndex} tầng thay đổi gần nhất=${hook.updatedIndex}`,
    `  Nội dung: ${hook.summary}`,
    hook.plannedPayoff ? `  Dự kiến thu hồi: ${hook.plannedPayoff}` : '',
  ].filter(Boolean).join('\n'));
  const hidden = sorted.length - shown.length;
  const tail = hidden > 0 ? `\nCòn ${hidden} phục bút đang hoạt động chưa vào ngữ cảnh nóng lần này, khi cần hãy giao việc để đọc toàn bộ sổ.` : '';
  return truncateAgentBlock_ACU(`${head}\n${lines.join('\n')}${tail}`);
}

/**
 * 渲染认知与信息差时间线。
 * @param snapshot 当前快照
 * @returns 自然语言文本，包含客观事实、读者已知、各角色知晓与揭示状态
 */
export function renderAgentInfoGap_ACU(snapshot: AgentModuleSnapshot_ACU): string {
  const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.infoGap}`;
  const active = snapshot.infoGap.filter(entry => !entry.retired);
  if (!active.length) return `${head}\nHiện không có mục chênh lệch thông tin nào được đăng ký.`;
  const lines = active.map(entry => [
    `- [${entry.id}] ${entry.topic} (trạng thái tiết lộ=${entry.revealStatus}${entry.revealIndex === null ? '' : `, tầng tiết lộ=${entry.revealIndex}`})`,
    `  Sự thật khách quan: ${entry.objectiveFact || '(chưa đăng ký)'}`,
    `  Độc giả đã biết: ${entry.readerKnown || '(chưa đăng ký)'}`,
    entry.characterKnowledge.length ? `  Nhân vật biết: ${entry.characterKnowledge.map(item => `${item.name}=${item.knows}`).join('; ')}` : '',
  ].filter(Boolean).join('\n'));
  return truncateAgentBlock_ACU(`${head}\n${lines.join('\n')}`);
}

/**
 * 渲染长期约束清单。
 * @param snapshot 当前快照
 * @returns 自然语言文本，每条包含约束内容与登记理由
 */
export function renderAgentConstraints_ACU(snapshot: AgentModuleSnapshot_ACU): string {
  const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.constraints}`;
  if (!snapshot.constraints.length) return `${head}\nHiện không có ràng buộc dài hạn nào được đăng ký.`;
  const lines = snapshot.constraints.map(item => `- [${item.id}] ${item.text}${item.reason ? ` (lý do: ${item.reason})` : ''}`);
  return truncateAgentBlock_ACU(`${head}\n${lines.join('\n')}`);
}

/** 总纲条目排序：全书方向永远在最前，其后按卷推进状态（active → planned → done）排列。 */
const STORY_ARC_STATUS_WEIGHTS_ACU: Record<string, number> = { active: 0, planned: 1, done: 2 };

function compareStoryArc_ACU(left: AgentStoryArcEntry_ACU, right: AgentStoryArcEntry_ACU): number {
  if (left.scope !== right.scope) return left.scope === 'story' ? -1 : 1;
  return (STORY_ARC_STATUS_WEIGHTS_ACU[left.status] ?? 3) - (STORY_ARC_STATUS_WEIGHTS_ACU[right.status] ?? 3);
}

function renderStoryArcEntry_ACU(entry: AgentStoryArcEntry_ACU): string {
  const head = entry.scope === 'story' ? 'Hướng đi toàn truyện' : 'Bậc thang tập';
  return [
    `- [${entry.id}] ${head} "${entry.title}" trạng thái=${entry.status}${entry.stageNumbers.length ? ` giai đoạn đã đảm nhận=${entry.stageNumbers.join(', ')}` : ' chưa có giai đoạn nào đảm nhận'}${entry.retired ? ' đã bãi bỏ' : ''}`,
    entry.narrativeRole ? `  Chức trách cấu trúc: ${entry.narrativeRole}` : '',
    entry.targetStageRange ? `  Dung lượng giai đoạn: ${entry.targetStageRange.min}–${entry.targetStageRange.max} giai đoạn` : '',
    entry.targetTimeSpan ? `  Mục tiêu thời gian truyện: ${entry.targetTimeSpan}` : '',
    entry.direction ? `  Hướng: ${entry.direction}` : '',
    entry.escalation ? `  Mục tiêu leo thang: ${entry.escalation}` : '',
    entry.progressCeiling ? `  Trần tiến độ mạch chính: ${entry.progressCeiling}` : '',
    entry.sustainingThreads?.length ? `  Tuyến duy trì: ${entry.sustainingThreads.join('; ')}` : '',
    entry.payoffTargets?.length ? `  Mục tiêu thu hồi: ${entry.payoffTargets.join('; ')}` : '',
    entry.withheld ? `  Bài tẩy cấm lật sớm: ${entry.withheld}` : '',
    entry.completionStageNumber === null ? '' : `  Căn cứ hoàn thành: giai đoạn ${entry.completionStageNumber}; trạng thái cuối tập=${entry.completionState || '(chưa đăng ký)'}`,
    entry.completionRationale ? `  Giải thích lệch dung lượng: ${entry.completionRationale}` : '',
    entry.continuationRationale ? `  Căn cứ nối tập: ${entry.continuationRationale}` : '',
    entry.retired && entry.retiredReason ? `  Lý do bãi bỏ: ${entry.retiredReason}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * 判断总纲是否已经立起来。全部条目退役等价于没有总纲——门禁按活跃条目判定，
 * 否则用户清空总纲后大纲派工会以为总纲还在。
 * @param snapshot 当前快照
 * @returns 存在任一活跃总纲条目时为 true
 */
export function hasActiveStoryArc_ACU(snapshot: AgentModuleSnapshot_ACU): boolean {
  return snapshot.storyArc.some(entry => !entry.retired);
}

/** 判断是否存在可承载下一份阶段大纲的活动卷。全书方向本身不是阶段规划目标。 */
export function hasActiveStoryArcVolume_ACU(snapshot: AgentModuleSnapshot_ACU): boolean {
  return snapshot.storyArc.some(entry => (
    entry.scope === 'volume'
    && !entry.retired
    && entry.status === 'active'
  ));
}

/**
 * 找出已完成但没有登记进任何活跃 volume 条目 stageNumbers 的阶段编号。
 * 这些阶段是总纲进度的空洞：卷台阶不知道自己已经被走过，后续判断「本卷该收了没」就没有依据。
 * @param snapshot 当前快照
 * @param completedStageNumbers 已完成的阶段编号
 * @returns 未登记的阶段编号，升序去重
 */
export function findUnregisteredStageNumbers_ACU(snapshot: AgentModuleSnapshot_ACU, completedStageNumbers: readonly number[]): number[] {
  const registered = new Set<number>();
  for (const entry of snapshot.storyArc) {
    if (entry.retired) continue;
    for (const stageNumber of entry.stageNumbers) registered.add(stageNumber);
  }
  return [...new Set(completedStageNumbers)].filter(stageNumber => !registered.has(stageNumber)).sort((left, right) => left - right);
}

/**
 * 渲染活动卷给阶段规划与审查使用的集中上下文。
 * 阶段承载与卷收束是两层事实：stageNumbers 是卷已承载的阶段，completedStageNumbers 才是正文已完成的阶段。
 */
export function renderAgentActiveVolumePlanningContext_ACU(snapshot: AgentModuleSnapshot_ACU, completedStageNumbers: readonly number[]): string {
  const volumes = snapshot.storyArc.filter(entry => entry.scope === 'volume' && !entry.retired);
  const active = volumes.filter(entry => entry.status === 'active');
  const completed = new Set(completedStageNumbers);
  if (!volumes.length) return '【活动卷规划上下文】\nHiện không có bậc thang tập; phải do arc-architect lập tổng cương thì mới có thể tạo dàn ý giai đoạn.';
  if (!active.length) {
    return '【活动卷规划上下文】\nTất cả các tập hiện có đều đã hoàn thành. Khi người dùng tiếp tục viết, arc-architect phải trước hết dựa trên kết quả, cái giá, thay đổi quan hệ hoặc vấn đề chưa giải quyết của tập cuối để thêm một tập active vào cuối, rồi outline-architect mới tạo dàn ý giai đoạn kế tiếp.';
  }
  if (active.length > 1) return `【活动卷规划上下文】\nTrạng thái tổng cương không hợp lệ: hiện có ${active.length} tập active (${active.map(entry => entry.id).join(', ')}), phải do arc-architect sửa trước.`;
  const volume = active[0];
  const completedCarriers = volume.stageNumbers.filter(stageNumber => completed.has(stageNumber));
  const pendingCarriers = volume.stageNumbers.filter(stageNumber => !completed.has(stageNumber));
  return [
    '【活动卷规划上下文】',
    `Tập active hiện tại: [${volume.id}] "${volume.title}"`,
    `Chức trách cấu trúc cấp tập: ${volume.narrativeRole ?? 'snapshot cũ chưa đánh dấu'}`,
    `Dung lượng giai đoạn mục tiêu: ${volume.targetStageRange ? `${volume.targetStageRange.min}–${volume.targetStageRange.max} giai đoạn` : 'snapshot cũ chưa đánh dấu'}`,
    `Thời gian truyện mục tiêu: ${volume.targetTimeSpan || 'snapshot cũ chưa đánh dấu'}`,
    `Giai đoạn đã đảm nhận: ${volume.stageNumbers.length ? volume.stageNumbers.join(', ') : '(chưa có)'}`,
    `Tiến độ hoàn thành thực: ${completedCarriers.length ? `giai đoạn đã hoàn thành ${completedCarriers.join(', ')}` : 'chưa có giai đoạn nào hoàn thành'}${pendingCarriers.length ? `; giai đoạn đã đăng ký nhưng chưa hoàn thành ${pendingCarriers.join(', ')}` : ''}`,
    `Giai đoạn này chỉ đảm nhận đoạn chưa hoàn thành của tập này: ${volume.direction}`,
    `Điều kiện khép tập: ${volume.escalation}`,
    `Trần tiến độ mạch chính: ${volume.progressCeiling || 'snapshot cũ chưa đánh dấu'}`,
    `Tuyến duy trì: ${volume.sustainingThreads?.length ? volume.sustainingThreads.join('; ') : 'snapshot cũ chưa đánh dấu'}`,
    `Mục tiêu thu hồi: ${volume.payoffTargets?.length ? volume.payoffTargets.join('; ') : 'snapshot cũ chưa đánh dấu'}`,
    `Cấm giải phóng sớm: ${volume.withheld || '(không có bài tẩy bổ sung)'}`,
  ].join('\n');
}

/**
 * 渲染故事总纲的热上下文。
 * @param snapshot 当前快照
 * @param completedStageNumbers 已真实完成的阶段编号
 * @returns 自然语言文本；总纲为空时明确指出由 open_round 固定工作流建立
 */
export function renderAgentStoryArc_ACU(snapshot: AgentModuleSnapshot_ACU, completedStageNumbers: readonly number[] = []): string {
  const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.storyArc}`;
  const active = snapshot.storyArc.filter(entry => !entry.retired);
  if (!active.length) return `${head}\nHiện chưa có tổng cương câu chuyện. Có thể delegate arc-architect để lập hướng đi toàn truyện và bậc thang tập, hoặc dùng quy trình cố định open_round để lập tổng cương trước; tổng cương đã có có thể do phiên chính sửa bằng correct_materials hoặc giao bảo trì.`;
  const sorted = [...active].sort(compareStoryArc_ACU);
  return truncateAgentBlock_ACU(`${head}\n${sorted.map(renderStoryArcEntry_ACU).join('\n')}\n\n${renderAgentActiveVolumePlanningContext_ACU(snapshot, completedStageNumbers)}`);
}

function renderHookFull_ACU(hook: AgentHookEntry_ACU): string {
  return [
    `- [${hook.id}] mức quan trọng=${hook.importance} trạng thái=${hook.status} tầng gieo=${hook.plantedIndex} tầng thay đổi gần nhất=${hook.updatedIndex}${hook.retired ? ' đã cho nghỉ' : ''}`,
    `  Nội dung: ${hook.summary}`,
    hook.plannedPayoff ? `  Dự kiến thu hồi: ${hook.plannedPayoff}` : '',
    hook.retired && hook.retiredReason ? `  Lý do cho nghỉ: ${hook.retiredReason}` : '',
  ].filter(Boolean).join('\n');
}

function renderInfoGapFull_ACU(entry: AgentInfoGapEntry_ACU): string {
  return [
    `- [${entry.id}] ${entry.topic} (trạng thái tiết lộ=${entry.revealStatus}${entry.revealIndex === null ? '' : `, tầng tiết lộ=${entry.revealIndex}`}${entry.retired ? ', đã cho nghỉ' : ''})`,
    `  Sự thật khách quan: ${entry.objectiveFact || '(chưa đăng ký)'}`,
    `  Độc giả đã biết: ${entry.readerKnown || '(chưa đăng ký)'}`,
    entry.characterKnowledge.length ? `  Nhân vật biết: ${entry.characterKnowledge.map(item => `${item.name}=${item.knows}`).join('; ')}` : '',
    entry.retired && entry.retiredReason ? `  Lý do cho nghỉ: ${entry.retiredReason}` : '',
  ].filter(Boolean).join('\n');
}

function renderConstraintFull_ACU(item: AgentConstraintEntry_ACU): string {
  return `- [${item.id}] ${item.text}${item.reason ? ` (lý do: ${item.reason})` : ''} (tầng đăng ký=${item.createdIndex})`;
}

interface AgentModuleReadSpec_ACU<Entry extends { id: string }> {
  label: string;
  revision: number;
  entries: readonly Entry[];
  render: (entry: Entry) => string;
}

interface RetirableEntry_ACU {
  id: string;
  retired?: boolean;
}

function renderModuleEntries_ACU<Entry extends RetirableEntry_ACU>(spec: AgentModuleReadSpec_ACU<Entry>, ids?: readonly string[]): string {
  const head = `Số hiệu chỉnh hiện tại=${spec.revision}`;
  if (!ids || !ids.length) {
    // 全量读默认只列活跃条目；退休条目可被搜索命中并按 ID 精读，避免全量视图被历史噪音撑大。
    const active = spec.entries.filter(entry => entry.retired !== true);
    const retiredCount = spec.entries.length - active.length;
    if (!active.length) return `${head}\n${spec.label}: hiện không có mục đang hoạt động.${retiredCount ? ` Còn ${retiredCount} mục đã cho nghỉ, có thể dùng search để khớp rồi đọc kỹ theo ID.` : ''}`;
    const tail = retiredCount ? `\nCòn ${retiredCount} mục đã cho nghỉ chưa liệt kê, có thể dùng search để khớp rồi đọc kỹ theo ID.` : '';
    return `${head}\n${spec.label}: ${active.length} mục đang hoạt động:\n${active.map(spec.render).join('\n')}${tail}`;
  }
  const wanted = ids.map(id => id.trim()).filter(Boolean);
  const found = spec.entries.filter(entry => wanted.includes(entry.id));
  const missing = wanted.filter(id => !spec.entries.some(entry => entry.id === id));
  const lines: string[] = [head];
  if (found.length) lines.push(...found.map(spec.render));
  if (missing.length) lines.push(`Các ID sau không tồn tại trong ${spec.label}: ${missing.join(', ')}. Có thể đọc toàn bộ trước hoặc dùng search để xác nhận ID khả dụng.`);
  if (!found.length && !missing.length) lines.push('Chưa chỉ định ID hợp lệ.');
  return lines.join('\n');
}

/**
 * 按 ID 精读伏笔账本（含退休条目）；不传 ID 则输出全部活跃条目，支撑 `$HOOKS_LEDGER` / `$HOOKS_LEDGER:ID1,ID2`。
 */
export function renderAgentHooksByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[]): string {
  return renderModuleEntries_ACU({ label: 'Sổ phục bút', revision: snapshot.revisions.hooks, entries: snapshot.hooks, render: renderHookFull_ACU }, ids);
}

/**
 * 按 ID 精读信息差时间线（含退休条目）；不传 ID 则输出全部活跃条目，支撑 `$INFO_GAP` / `$INFO_GAP:ID1,ID2`。
 */
export function renderAgentInfoGapByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[]): string {
  return renderModuleEntries_ACU({ label: 'Dòng thời gian chênh lệch thông tin', revision: snapshot.revisions.infoGap, entries: snapshot.infoGap, render: renderInfoGapFull_ACU }, ids);
}

/**
 * 按 ID 精读长期约束；不传 ID 则输出全量，支撑 `$CONSTRAINTS` / `$CONSTRAINTS:ID1,ID2`。
 */
export function renderAgentConstraintsByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[]): string {
  return renderModuleEntries_ACU({ label: 'Danh sách ràng buộc dài hạn', revision: snapshot.revisions.constraints, entries: snapshot.constraints, render: renderConstraintFull_ACU }, ids);
}

/**
 * 按 ID 精读故事总纲（含已废止条目）；不传 ID 则输出全部活跃条目，支撑 `$STORY_ARC` / `$STORY_ARC:ID1,ID2`。
 */
export function renderAgentStoryArcByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[], completedStageNumbers: readonly number[] = []): string {
  const entries = renderModuleEntries_ACU({ label: 'Tổng cương câu chuyện', revision: snapshot.revisions.storyArc, entries: snapshot.storyArc, render: renderStoryArcEntry_ACU }, ids);
  return ids?.length ? entries : `${entries}\n\n${renderAgentActiveVolumePlanningContext_ACU(snapshot, completedStageNumbers)}`;
}

const CHRONOLOGY_PRECISION_LABELS_ACU: Record<string, string> = { exact: 'chính xác', approximate: 'gần đúng', unknown: 'chưa rõ' };

function renderChronologyEntry_ACU(entry: AgentChronologyEntry_ACU): string {
  return [
    `- [${entry.id}] Mốc thời gian: ${entry.anchor} (độ chính xác=${CHRONOLOGY_PRECISION_LABELS_ACU[entry.precision] ?? entry.precision}${entry.retired ? ', đã vô hiệu' : ''})`,
    `  Đã trôi qua tích lũy: ${entry.elapsed}`,
    `  Chuyển đổi thời gian: ${entry.transition}`,
    `  Tầng bằng chứng: ${entry.evidenceIndexes.join(', ')} (tầng quyết toán=${entry.updatedIndex})`,
    entry.retired && entry.retiredReason ? `  Lý do vô hiệu: ${entry.retiredReason}` : '',
  ].filter(Boolean).join('\n');
}

/** 年代学记录按结算次序展示：updatedIndex 相同（同一次结算多条转换）时保持登记顺序。 */
function sortChronology_ACU(entries: readonly AgentChronologyEntry_ACU[]): AgentChronologyEntry_ACU[] {
  return [...entries].sort((left, right) => left.updatedIndex - right.updatedIndex);
}

/**
 * 渲染故事年代学账本的热上下文。
 * @param snapshot 当前快照
 * @returns 自然语言文本；空账本时明确说明时间事实只能由维护代理依据真实正文结算
 */
export function renderAgentChronology_ACU(snapshot: AgentModuleSnapshot_ACU): string {
  const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.chronology}`;
  const active = sortChronology_ACU(snapshot.chronology.filter(entry => !entry.retired));
  const retiredCount = snapshot.chronology.length - active.length;
  const retiredNote = retiredCount ? `\nCòn ${retiredCount} bản ghi đã vô hiệu chưa liệt kê, có thể dùng search để khớp rồi đọc kỹ theo ID.` : '';
  if (!active.length) return `${head}\nHiện không có bản ghi thời gian truyện nào đã quyết toán. Sự thật thời gian chỉ có thể do agent bảo trì quyết toán đăng ký dựa trên chính văn thật; trường thời gian trong dàn ý là kế hoạch, không phải sự thật.${retiredNote}`;
  const latest = active[active.length - 1];
  return truncateAgentBlock_ACU([
    head,
    `Mốc thời gian hiện tại: ${latest.anchor} (độ chính xác=${CHRONOLOGY_PRECISION_LABELS_ACU[latest.precision] ?? latest.precision}); đã trôi qua tích lũy từ điểm khởi đầu truyện: ${latest.elapsed}.`,
    ...active.map(renderChronologyEntry_ACU),
  ].join('\n') + retiredNote);
}

/**
 * 按 ID 精读故事年代学账本（含已作废条目）；不传 ID 则输出全部活跃条目，支撑 `$CHRONOLOGY` / `$CHRONOLOGY:ID1,ID2`。
 */
export function renderAgentChronologyByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[]): string {
  return renderModuleEntries_ACU({ label: 'Sổ niên đại học câu chuyện', revision: snapshot.revisions.chronology, entries: sortChronology_ACU(snapshot.chronology), render: renderChronologyEntry_ACU }, ids);
}

export const WEB_REF_SOURCE_LABELS_ACU: Record<AgentWebRefEntry_ACU['source'], string> = {
  moegirl: 'Moegirl Wiki',
  wikipedia_zh: 'Wikipedia tiếng Trung',
  wikipedia_en: 'Wikipedia tiếng Anh',
  baidu: 'Baidu Baike',
  web: 'trang web',
};

const WEB_REF_STATUS_LABELS_ACU: Record<AgentWebRefEntry_ACU['sourceStatus'], string> = {
  ok: 'bình thường',
  unavailable: 'nguồn không khả dụng',
  blocked: 'bị chặn',
};

/** 唯一会进入预览上下文的资料形态：名称 + 一句话简介。 */
function renderWebRefPreview_ACU(entry: AgentWebRefEntry_ACU): string {
  const flags = [
    entry.tags.length ? entry.tags.join('/') : '',
    entry.sourceStatus !== 'ok' ? WEB_REF_STATUS_LABELS_ACU[entry.sourceStatus] : '',
    entry.retired ? 'đã cho nghỉ' : '',
  ].filter(Boolean);
  return `- [${entry.id}] "${entry.title}" ${entry.brief || '(không có giới thiệu)'}${flags.length ? ` (${flags.join('; ')})` : ''}`;
}

/** 按 ID 查询时才给自由格式详情与来源；网页原文不会被保存。 */
function renderWebRefFull_ACU(entry: AgentWebRefEntry_ACU): string {
  return [
    `- [${entry.id}] "${entry.title}" nguồn=${WEB_REF_SOURCE_LABELS_ACU[entry.source]} trạng thái=${WEB_REF_STATUS_LABELS_ACU[entry.sourceStatus]}${entry.retired ? ' đã cho nghỉ' : ''}`,
    `  Giới thiệu: ${entry.brief || '(không có)'}`,
    `  Liên kết: ${entry.url}`,
    entry.query ? `  Từ khóa tra cứu: ${entry.query}` : '',
    entry.tags.length ? `  Nhãn: ${entry.tags.join(', ')}` : '',
    entry.summary ? `  Chi tiết:\n${entry.summary}` : '  Chi tiết: (chưa viết)',
    entry.retired && entry.retiredReason ? `  Lý do cho nghỉ: ${entry.retiredReason}` : '',
  ].filter(Boolean).join('\n');
}

/** 将所有活跃资料压成预览，供主 Agent 运行时快照注入。 */
export function renderAgentWebRefsCatalog_ACU(snapshot: AgentModuleSnapshot_ACU, enabled: boolean): string {
  const active = snapshot.webRefs.filter(entry => !entry.retired);
  if (!active.length) {
    return enabled
      ? 'Kho tư liệu bách khoa đang trống. Tra cứu mở đầu chưa tạo ra mục nào, hoặc các nguồn đều không truy cập được; khi cần thiết lập gốc/công khai thì giao web-researcher.'
      : 'Kho tư liệu bách khoa đang trống (chức năng tra cứu web chưa bật).';
  }
  return truncateAgentBlock_ACU([
    `Kho tư liệu bách khoa ${active.length} mục (tư liệu tham khảo bên ngoài, không phải sự thật đã xảy ra trong câu chuyện này; khi mâu thuẫn với sổ thế giới hoặc chính văn thì lấy sổ thế giới/chính văn làm chuẩn). Dưới đây chỉ là tên và giới thiệu một câu, chi tiết thì đọc kỹ bằng read $WEB_REFS:ID:`,
    ...active.map(renderWebRefPreview_ACU),
  ].join('\n'));
}

/** 不传 ID 也只返回预览；按 ID 才返回详情。 */
export function renderAgentWebRefsByIds_ACU(snapshot: AgentModuleSnapshot_ACU, ids?: readonly string[]): string {
  if (!ids || !ids.length) {
    const head = `Số hiệu chỉnh hiện tại=${snapshot.revisions.webRefs}`;
    const active = snapshot.webRefs.filter(entry => !entry.retired);
    const retiredCount = snapshot.webRefs.length - active.length;
    const tail = retiredCount ? `\nCòn ${retiredCount} mục đã cho nghỉ chưa liệt kê, có thể dùng search để khớp rồi đọc kỹ theo ID.` : '';
    if (!active.length) return `${head}\nKho tư liệu bách khoa hiện không có mục đang hoạt động.${tail}`;
    return `${head}\nKho tư liệu bách khoa có ${active.length} mục đang hoạt động (xem trước: tên + giới thiệu một câu; chi tiết thì đọc kỹ bằng $WEB_REFS:ID):\n${active.map(renderWebRefPreview_ACU).join('\n')}${tail}`;
  }
  return renderModuleEntries_ACU({ label: 'Kho tư liệu bách khoa', revision: snapshot.revisions.webRefs, entries: snapshot.webRefs, render: renderWebRefFull_ACU }, ids);
}
