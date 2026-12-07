import { getChatArray_ACU, saveChatToHostStrict_ACU } from '../../data/gateways/chat-gateway';
import { applyNativeSwipeStatePatches_ACU, planNativeSwipeStateReconcileForWrite_ACU } from './native-swipe-archive';
import { cloneIsolatedData_ACU, readIsolatedTagData_ACU } from '../../data/repositories/chat-message-data-repo';
import type { TableDataObject_ACU } from '../../shared/models/table-data';
import { currentChatFileIdentifier_ACU, getCurrentIsolationKey_ACU } from '../runtime/state-manager';
import { buildCanonicalFullCheckpoint_ACU } from './canonical-checkpoint-builder';
import { auditTableDataForUpgrade_ACU, getTableDataFingerprint_ACU } from './table-data-upgrade-audit';
import { repairTableDataFromAudit_ACU, type UpgradeIdRemap_ACU } from './table-data-repair';
import { validateCanonicalCheckpoint_ACU } from '../../shared/canonical-checkpoint-validator';
import { detectPhysicalTableNameCollisions_ACU, type PhysicalTableNameCollision_ACU } from '../../shared/sheet-identity';
import { getCurrentStorageMode } from './storage-mode';
import { isV2TagData_ACU } from './storage-strategy-resolver';
import { didSqliteFallbackAfterReload_ACU, reloadStorageProvider } from './table-storage-strategy';
import {
  applyCompatTransitionPlacementsToChat_ACU,
  buildCompatTransitionFixationPlan_ACU,
  collectCompatTransitionAffectedIndices_ACU,
  flushPendingCompatTransitionFixations_ACU,
  loadTableStateFromFramesV2Detailed_ACU,
  type CompatTransitionPlacement_ACU,
  type TableReplayCompatibilityRepairV2_ACU,
} from './storage-frame-v2-replay';
import type { TableMutationOperationV2_ACU, TablePatchV2_ACU, TableStorageFrameV2_ACU, TableV2RecoveryBackup_ACU } from './storage-frame-v2-types';
import { runTableWriteTransaction_ACU } from './table-write-transaction';
import { frameHasSheetTimelineArtifacts_ACU } from './storage-frame-v2-sheet-events';

type RecoveryKind_ACU = 'repaired_full_checkpoint' | 'confirmed_orphan_data_replace' | 'temporary_sheet_anchor_convergence' | 'redundant_full_checkpoint_convergence' | 'restored_from_recovery_backup' | 'compat_tolerant_replay_fixation';
export type V2RecoveryStatus_ACU = 'healthy' | 'recoverable_repaired_checkpoint' | 'recoverable_orphan_data_replace' | 'recoverable_temporary_sheet_anchor' | 'recoverable_compat_tolerant_replay' | 'recoverable_redundant_full_checkpoint' | 'recoverable_from_recovery_backup' | 'unrecoverable_late_checkpoint_artifacts' | 'unrecoverable_no_base' | 'unrecoverable_identity_conflict' | 'unrecoverable';
export type V2RecoveryCommitStatus_ACU = 'committed' | 'committed_postcondition_failed' | 'commit_failed_rolled_back';

export interface CurrentChatRawV2FrameEntry_ACU {
  messageIndex: number;
  aiFloor: number;
  storageFrame: TableStorageFrameV2_ACU;
  recoveryBackup?: TableV2RecoveryBackup_ACU;
  compatTransitionCheckpoint?: unknown;
}

export interface CurrentChatRawV2FramesBackup_ACU {
  format: 'acu-v2-raw-frames-backup';
  version: 1;
  exportedAt: number;
  chatIdentifier: string;
  isolationKey: string;
  frameCount: number;
  frames: CurrentChatRawV2FrameEntry_ACU[];
}

/**
 * 提交前无损导出当前聊天指定隔离域的全部原始 V2 数据帧，供用户在执行恢复或人工核对前先行备份。
 * 纯只读操作：不修改聊天消息，不触发保存，也不依赖提交后才生成的 recoveryBackup。
 */
export function exportCurrentChatRawV2FramesBackup_ACU(
  isolationKey?: string,
  chat: any[] = getChatArray_ACU(),
): CurrentChatRawV2FramesBackup_ACU {
  const resolvedIsolationKey = isolationKey ?? getCurrentIsolationKey_ACU();
  const frames: CurrentChatRawV2FrameEntry_ACU[] = [];
  if (Array.isArray(chat)) {
    for (let messageIndex = 0; messageIndex < chat.length; messageIndex += 1) {
      const message = chat[messageIndex];
      if (!message || message.is_user) continue;
      const tagData = readIsolatedTagData_ACU(message, resolvedIsolationKey) as Record<string, any> | null;
      if (!isV2TagData_ACU(tagData)) continue;
      frames.push({
        messageIndex,
        aiFloor: countAiFloorInChat_ACU(chat, messageIndex),
        storageFrame: clone_ACU(tagData.storageFrame),
        ...(tagData.recoveryBackup ? { recoveryBackup: clone_ACU(tagData.recoveryBackup) } : {}),
        ...(tagData.compatTransitionCheckpoint ? { compatTransitionCheckpoint: clone_ACU(tagData.compatTransitionCheckpoint) } : {}),
      });
    }
  }
  return {
    format: 'acu-v2-raw-frames-backup',
    version: 1,
    exportedAt: Date.now(),
    chatIdentifier: String(currentChatFileIdentifier_ACU || '').trim(),
    isolationKey: resolvedIsolationKey,
    frameCount: frames.length,
    frames,
  };
}

export interface V2RecoveryCommitResult_ACU {
  status: V2RecoveryCommitStatus_ACU;
  planId: string;
  error?: string;
}

export interface CommitPreparedV2RecoveryOptions_ACU {
  confirmOrphanDataReplace?: boolean;
  /**
   * 兼容宽容回放固化计划含 sheetKey 身份归并时必须显式确认：归并结果会成为持久历史的
   * 身份权威（同 row_id 的 loser 行被丢弃、列不做身份转换）。
   */
  confirmCompatTolerantFixation?: boolean;
}

export interface V2RecoverySummary_ACU {
  planId?: string;
  status: V2RecoveryStatus_ACU;
  isolationKey: string;
  sourceMessageIndex?: number;
  affectedSheetKeys?: string[];
  compatibilityRepairs?: TableReplayCompatibilityRepairV2_ACU[];
  requiresConfirmation: boolean;
  message: string;
}
export interface V2IsolationDiagnostic_ACU extends V2RecoverySummary_ACU {
  isCurrentIsolation: boolean;
}
interface V2RecoveryDiagnosis_ACU {
  summary: V2RecoverySummary_ACU;
  plan?: Omit<RecoveryPlan_ACU, 'planId'>;
}
interface RecoveryPlan_ACU extends V2RecoverySummary_ACU {
  kind: RecoveryKind_ACU;
  chat: any[];
  chatKey: string;
  sourceFrameFingerprint: string;
  redundantFullIndices?: number[];
  redundantFrameFingerprints?: Array<{ messageIndex: number; fingerprint: string }>;
  /** compat_tolerant_replay_fixation：要写入的过渡根放置（诊断时已通过严格探针）。 */
  compatTransitionPlacements?: CompatTransitionPlacement_ACU[];
  /**
   * compat_tolerant_replay_fixation：放置会改动的楼层 tagData 指纹（含被移除旧过渡根的楼层）。
   * 过渡根不在 storageFrame 内，帧指纹校验覆盖不到，需要单独按 tagData 校验。
   */
  affectedTagDataFingerprints?: Array<{ messageIndex: number; fingerprint: string }>;
  candidateData: TableDataObject_ACU;
}
const plans_ACU = new Map<string, RecoveryPlan_ACU>();
function clone_ACU<T>(value: T): T { return JSON.parse(JSON.stringify(value)); }
function buildPlanId_ACU(): string { return `v2_recovery_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`; }
function getErrorMessage_ACU(error: unknown): string {
  return error instanceof Error ? error.message : String(error || 'Lỗi không xác định');
}
function getFrameFingerprint_ACU(frame: TableStorageFrameV2_ACU): string {
  return JSON.stringify(frame);
}
function getTagDataFingerprint_ACU(chat: any[], isolationKey: string, messageIndex: number): string {
  const message = chat[messageIndex];
  if (!message || message.is_user) return 'missing';
  return JSON.stringify(readIsolatedTagData_ACU(message, isolationKey) ?? null);
}
function countAiFloorInChat_ACU(chat: any[], messageIndex: number): number {
  let count = 0;
  for (let i = 0; i <= messageIndex && i < chat.length; i += 1) {
    if (chat[i] && !chat[i].is_user) count += 1;
  }
  return count;
}
function currentScopeMatches_ACU(plan: RecoveryPlan_ACU): boolean {
  return getChatArray_ACU() === plan.chat
    && String(currentChatFileIdentifier_ACU || '').trim() === plan.chatKey
    && getCurrentIsolationKey_ACU() === plan.isolationKey;
}
function getFrames_ACU(chat: any[], isolationKey: string): Array<{ messageIndex: number; frame: TableStorageFrameV2_ACU }> {
  const frames: Array<{ messageIndex: number; frame: TableStorageFrameV2_ACU }> = [];
  for (let messageIndex = 0; messageIndex < chat.length; messageIndex += 1) {
    const message = chat[messageIndex];
    if (!message || message.is_user) continue;
    const tagData = readIsolatedTagData_ACU(message, isolationKey);
    if (isV2TagData_ACU(tagData)) frames.push({ messageIndex, frame: tagData.storageFrame });
  }
  return frames;
}
function hasReplayArtifactsAfterCheckpoint_ACU(frame: TableStorageFrameV2_ACU): boolean {
  return (frame.logEntries?.length || 0) > 0
    || Object.keys(frame.perSheetCheckpoints || {}).length > 0
    || frameHasSheetTimelineArtifacts_ACU(frame)
    || !!frame.manualRefillProgress;
}
function hasAnyReplayArtifacts_ACU(frame: TableStorageFrameV2_ACU): boolean {
  return !!frame.checkpoint || hasReplayArtifactsAfterCheckpoint_ACU(frame);
}
function hasV2ReplayArtifact_ACU(frame: TableStorageFrameV2_ACU): boolean {
  return (frame.logEntries?.length || 0) > 0
    || Object.keys(frame.perSheetCheckpoints || {}).length > 0
    || frameHasSheetTimelineArtifacts_ACU(frame)
    || frame.manualRefillProgress !== undefined
    || (frame.headRevision !== undefined && frame.headRevision !== null);
}
function findLateCheckpointWithSuffixArtifacts_ACU(
  frames: Array<{ messageIndex: number; frame: TableStorageFrameV2_ACU }>,
): { checkpointMessageIndex: number; suffixMessageIndex: number } | null {
  const fullCheckpoints = frames.filter(item => item.frame.checkpoint?.kind === 'full');
  if (fullCheckpoints.length !== 1) return null;
  const checkpoint = fullCheckpoints[0];
  const checkpointData = checkpoint.frame.checkpoint;
  if (!checkpointData
    || !['init', 'migration'].includes(checkpointData.reason)
    || !validateCanonicalCheckpoint_ACU(checkpointData).valid
    || hasV2ReplayArtifact_ACU(checkpoint.frame)) return null;

  // 此类诊断只覆盖“较晚 reset 锚点截断了已有历史”的布局。普通 init 后的
  // 正常增量没有前置 artifact，不能误报为需要人工恢复。
  if (!frames.some(item => item.messageIndex < checkpoint.messageIndex && hasV2ReplayArtifact_ACU(item.frame))) return null;
  const suffix = frames.find(item => item.messageIndex > checkpoint.messageIndex && hasV2ReplayArtifact_ACU(item.frame));
  return suffix ? { checkpointMessageIndex: checkpoint.messageIndex, suffixMessageIndex: suffix.messageIndex } : null;
}
function isIsolatedDataReplaceFrame_ACU(frame: TableStorageFrameV2_ACU): boolean {
  if (Object.keys(frame.perSheetCheckpoints || {}).length > 0 || frameHasSheetTimelineArtifacts_ACU(frame) || frame.manualRefillProgress) return false;
  if ((frame.logEntries?.length || 0) !== 1) return false;
  const entry = frame.logEntries[0];
  return !entry?.patches?.length
    && Array.isArray(entry.operations)
    && entry.operations.length === 1
    && entry.operations[0]?.kind === 'data_replace';
}
function hasLaterReplayArtifacts_ACU(
  frames: Array<{ messageIndex: number; frame: TableStorageFrameV2_ACU }>,
  sourceMessageIndex: number,
): boolean {
  return frames.some(item => item.messageIndex > sourceMessageIndex && hasAnyReplayArtifacts_ACU(item.frame));
}

function canonicalRowId_ACU(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const rowId = String(value).trim();
  return rowId || null;
}
function buildRemappedRowIdKeys_ACU(idRemap: UpgradeIdRemap_ACU[]): Set<string> {
  const keys = new Set<string>();
  for (const remap of idRemap) {
    const rowId = canonicalRowId_ACU(remap.previousRowId);
    if (rowId) keys.add(`${remap.sheetKey}\u0000${rowId}`);
  }
  return keys;
}
function operationReferencesRemappedRowId_ACU(
  operation: TableMutationOperationV2_ACU | TablePatchV2_ACU,
  remappedRowIdKeys: Set<string>,
): string | null {
  if (operation.kind === 'row_upsert' || operation.kind === 'row_delete') {
    const rowId = canonicalRowId_ACU(operation.rowId);
    return rowId && remappedRowIdKeys.has(`${operation.sheetKey}\u0000${rowId}`) ? rowId : null;
  }
  const referencesBoundRemappedRowId = (statements: string[], params: unknown[][] | undefined, sheetKey?: string): string | null => {
    for (let index = 0; index < statements.length; index += 1) {
      if (!/\brow_id\b/i.test(statements[index] || '')) continue;
      for (const value of params?.[index] || []) {
        const rowId = canonicalRowId_ACU(value);
        if (!rowId) continue;
        if (sheetKey) {
          if (remappedRowIdKeys.has(`${sheetKey}\u0000${rowId}`)) return rowId;
        } else if ([...remappedRowIdKeys].some(key => key.endsWith(`\u0000${rowId}`))) {
          return rowId;
        }
      }
    }
    return null;
  };
  if (operation.kind === 'sql_sheet_batch') {
    return referencesBoundRemappedRowId(operation.statements, operation.params, operation.sheetKey);
  }
  if (operation.kind === 'sql_batch') {
    return referencesBoundRemappedRowId(operation.statements, operation.params);
  }
  return null;
}
function findAmbiguousRowIdReference_ACU(
  frames: Array<{ messageIndex: number; frame: TableStorageFrameV2_ACU }>,
  sourceMessageIndex: number,
  idRemap: UpgradeIdRemap_ACU[],
): string | null {
  const remappedRowIdKeys = buildRemappedRowIdKeys_ACU(idRemap);
  if (remappedRowIdKeys.size === 0) return null;
  for (const item of frames) {
    if (item.messageIndex < sourceMessageIndex) continue;
    for (const entry of item.frame.logEntries || []) {
      for (const operation of [...(entry.operations || []), ...(entry.patches || [])]) {
        const rowId = operationReferencesRemappedRowId_ACU(operation, remappedRowIdKeys);
        if (rowId) return `messageIndex=${item.messageIndex}, seq=${entry.seq}: ${operation.kind} tham chiếu row_id trước khi ánh xạ lại, row_id=${rowId}`;
      }
    }
  }
  return null;
}

function hasSamePlanScope_ACU(left: RecoveryPlan_ACU, right: RecoveryPlan_ACU): boolean {
  return left.chat === right.chat
    && left.chatKey === right.chatKey
    && left.isolationKey === right.isolationKey;
}

function createPlan_ACU(plan: Omit<RecoveryPlan_ACU, 'planId'>): V2RecoverySummary_ACU {
  for (const [existingPlanId, existingPlan] of plans_ACU) {
    if (hasSamePlanScope_ACU(existingPlan, plan as RecoveryPlan_ACU)) plans_ACU.delete(existingPlanId);
  }
  const planId = buildPlanId_ACU();
  plans_ACU.set(planId, { ...plan, planId });
  return {
    planId,
    status: plan.status,
    isolationKey: plan.isolationKey,
    sourceMessageIndex: plan.sourceMessageIndex,
    ...(plan.affectedSheetKeys?.length ? { affectedSheetKeys: clone_ACU(plan.affectedSheetKeys) } : {}),
    ...(plan.compatibilityRepairs?.length ? { compatibilityRepairs: clone_ACU(plan.compatibilityRepairs) } : {}),
    requiresConfirmation: plan.requiresConfirmation,
    message: plan.message,
  };
}
function getPlanSourceFrame_ACU(plan: RecoveryPlan_ACU): TableStorageFrameV2_ACU | null {
  if (!Number.isInteger(plan.sourceMessageIndex)) return null;
  const message = plan.chat[plan.sourceMessageIndex as number];
  const tagData = readIsolatedTagData_ACU(message, plan.isolationKey);
  return isV2TagData_ACU(tagData) ? tagData.storageFrame : null;
}
function planAffectedFramesUnchanged_ACU(plan: RecoveryPlan_ACU): string | null {
  // 单根收敛会改写多个 full 帧：任一受影响帧在计划创建后变化，计划即失效。
  // 校验全部冗余 full 帧 + 根帧指纹，缺一即拒绝（P4-5）。
  for (const item of plan.redundantFrameFingerprints || []) {
    const message = plan.chat[item.messageIndex as number];
    const tagData = readIsolatedTagData_ACU(message, plan.isolationKey);
    const frame = isV2TagData_ACU(tagData) ? tagData.storageFrame : null;
    if (!frame || getFrameFingerprint_ACU(frame) !== item.fingerprint) {
      return `Khung bị ảnh hưởng đã thay đổi: messageIndex=${item.messageIndex}. `;
    }
  }
  for (const item of plan.affectedTagDataFingerprints || []) {
    if (getTagDataFingerprint_ACU(plan.chat, plan.isolationKey, item.messageIndex) !== item.fingerprint) {
      return `Tầng đích đặt gốc chuyển tiếp đã thay đổi: messageIndex=${item.messageIndex}, hãy chẩn đoán lại.`;
    }
  }
  const sourceFrame = getPlanSourceFrame_ACU(plan);
  if (!sourceFrame || getFrameFingerprint_ACU(sourceFrame) !== plan.sourceFrameFingerprint) {
    return 'frame nguồn khôi phục đã thay đổi, hãy chẩn đoán lại.';
  }
  return null;
}
function buildRecoveredCandidateChat_ACU(plan: RecoveryPlan_ACU): any[] {
  const sourceMessageIndex = plan.sourceMessageIndex;
  if (!Number.isInteger(sourceMessageIndex)) throw new Error('Kế hoạch khôi phục thiếu sourceMessageIndex.');
  const candidateChat = clone_ACU(plan.chat);
  if (plan.kind === 'compat_tolerant_replay_fixation') {
    // 过渡根写在 tagData.compatTransitionCheckpoint，不改写任何 storageFrame：原始
    // 历史（含被宽容的坏 entry）原样保留，可随时删除过渡根回到兼容读取。
    const placements = plan.compatTransitionPlacements || [];
    if (placements.length === 0) throw new Error('Kế hoạch cố định phát lại tương thích thiếu vị trí đặt gốc chuyển tiếp.');
    applyCompatTransitionPlacementsToChat_ACU(candidateChat, plan.isolationKey, placements);
    return candidateChat;
  }
  if (plan.kind === 'redundant_full_checkpoint_convergence') {
    // 多消息降级：保留末位 full（回放根）不动，其余 full 帧无损降级为
    // data_replace fallback entry，原帧整体入 recoveryBackup。
    // 根帧 data 已含全部累计状态（convergence full 由该根之上的 replay 构造），
    // 降级多余 full 后回放输出必须与降级前完全一致（P4-6 强校验）。
    const redundantIndices = plan.redundantFullIndices || [];
    if (redundantIndices.length === 0) throw new Error('Kế hoạch hội tụ single-full thiếu chỉ số khung full dư thừa.');
    for (const messageIndex of redundantIndices) {
      const message = candidateChat[messageIndex as number];
      if (!message) throw new Error(`Thiếu tin nhắn đích để hạ cấp: messageIndex=${messageIndex}. `);
      const tagData = readIsolatedTagData_ACU(message, plan.isolationKey);
      if (!isV2TagData_ACU(tagData)) throw new Error(`Tin nhắn đích để hạ cấp không còn chứa V2 storage frame: messageIndex=${messageIndex}. `);
      const originalFrame = clone_ACU(tagData.storageFrame);
      const originalCheckpoint = originalFrame.checkpoint;
      const originalEntries = originalFrame.logEntries || [];
      // data_replace 是完整替换语义，必须排在原日志之后且 seq 大于所有原日志，
      // 否则会被回放当成“替换基底之前的普通日志”而重新应用，破坏替换语义。
      const fallbackSeq = originalEntries.reduce((max, entry) => Math.max(max, entry.seq || 0), 0) + 1;
      const fallbackEntry = {
        seq: fallbackSeq,
        entryId: `redundant-full-fallback-${messageIndex}`,
        createdAt: originalCheckpoint?.createdAt ?? Date.now(),
        source: 'system' as const,
        targetMessageIndex: messageIndex,
        aiFloor: countAiFloorInChat_ACU(plan.chat, messageIndex),
        filledSheetKeys: originalCheckpoint?.event?.filledSheetKeys ?? [],
        changedSheetKeys: originalCheckpoint?.event?.changedSheetKeys ?? [],
        groupKeys: originalCheckpoint?.event?.groupKeys ?? [],
        operations: [{ kind: 'data_replace' as const, data: clone_ACU(originalCheckpoint?.data || {}) as TableDataObject_ACU, reason: 'checkpoint_fallback' as const }],
      };
      const downgradedFrame: TableStorageFrameV2_ACU = {
        version: 2,
        headRevision: 'redundant-full-downgraded',
        logEntries: [...originalEntries, fallbackEntry],
        ...(originalFrame.perSheetCheckpoints ? { perSheetCheckpoints: clone_ACU(originalFrame.perSheetCheckpoints) } : {}),
        ...(originalFrame.sheetTimelineEvents !== undefined ? { sheetTimelineEvents: clone_ACU(originalFrame.sheetTimelineEvents) } : {}),
        ...(originalFrame.manualRefillProgress ? { manualRefillProgress: clone_ACU(originalFrame.manualRefillProgress) } : {}),
      };
      const isolatedData = cloneIsolatedData_ACU(message);
      const recoveryBackup: TableV2RecoveryBackup_ACU = {
        version: 1,
        createdAt: Date.now(),
        recoveryKind: plan.kind,
        sourceMessageIndex,
        failedMessageIndex: messageIndex,
        storageFrame: originalFrame,
      };
      isolatedData[plan.isolationKey] = {
        ...isolatedData[plan.isolationKey],
        _acu_storage_version: 2 as const,
        storageFrame: downgradedFrame,
        recoveryBackup,
      };
      message.TavernDB_ACU_IsolatedData = isolatedData;
    }
    return candidateChat;
  }

  const sourceMessage = candidateChat[sourceMessageIndex as number];
  const sourceTagData = readIsolatedTagData_ACU(sourceMessage, plan.isolationKey);
  if (!isV2TagData_ACU(sourceTagData)) throw new Error('Tin nhắn nguồn khôi phục không còn chứa V2 storage frame.');

  const checkpointBuild = buildCanonicalFullCheckpoint_ACU({
    createdAt: Date.now(),
    reason: 'integrity_repair',
    data: plan.candidateData,
  });
  if (!checkpointBuild.checkpoint) throw new Error(checkpointBuild.error);

  const recoveryBackup: TableV2RecoveryBackup_ACU = {
    version: 1,
    createdAt: Date.now(),
    recoveryKind: plan.kind,
    sourceMessageIndex,
    failedMessageIndex: sourceMessageIndex,
    storageFrame: clone_ACU(sourceTagData.storageFrame),
  };
  const isolatedData = cloneIsolatedData_ACU(sourceMessage);
  // 修复的是已验证的 checkpoint 基底，不是把其后 artifact 一并抹掉。
  // 只有已被诊断为完整可替换的孤立 frame/临时补锚才收敛为纯 checkpoint。
  const recoveredFrame: TableStorageFrameV2_ACU = plan.kind === 'repaired_full_checkpoint'
    ? { ...clone_ACU(sourceTagData.storageFrame), checkpoint: checkpointBuild.checkpoint }
    : { version: 2, checkpoint: checkpointBuild.checkpoint, logEntries: [] };
  const nextTagData = {
    ...isolatedData[plan.isolationKey],
    _acu_storage_version: 2 as const,
    storageFrame: recoveredFrame,
    recoveryBackup,
  };
  isolatedData[plan.isolationKey] = nextTagData;
  sourceMessage.TavernDB_ACU_IsolatedData = isolatedData;
  return candidateChat;
}
async function validateRecoveredCandidateReplay_ACU(plan: RecoveryPlan_ACU, candidateChat: any[]): Promise<void> {
  const replay = await loadTableStateFromFramesV2Detailed_ACU(candidateChat, plan.isolationKey, {
    updateRuntimeState: false,
    compatibilityMode: 'disabled',
  });
  if (!replay) throw new Error('Ứng viên khôi phục không tạo ra dữ liệu bảng có thể phát lại.');
  if (replay.requiresCheckpointConvergence || replay.compatibilityRepairs?.length) throw new Error('Ứng viên khôi phục vẫn phụ thuộc neo bù Sheet tạm.');
  if (plan.kind === 'compat_tolerant_replay_fixation') {
    // 每个放置楼层的 bounded 严格回放都必须以过渡根为基底：追平/写前门闸做的正是
    // bounded 回放，只验证无界回放通过不足以证明它们不再被拒绝。
    for (const placement of plan.compatTransitionPlacements || []) {
      const bounded = await loadTableStateFromFramesV2Detailed_ACU(candidateChat, plan.isolationKey, {
        updateRuntimeState: false,
        compatibilityMode: 'disabled',
        maxMessageIndex: placement.messageIndex,
      });
      if (!bounded) throw new Error(`Phát lại bounded của tầng gốc chuyển tiếp #${placement.messageIndex} không tạo ra dữ liệu bảng.`);
      if (bounded.baseKind !== 'compat_transition_checkpoint') {
        throw new Error(`Phát lại bounded của tầng gốc chuyển tiếp #${placement.messageIndex} không dùng gốc chuyển tiếp làm nền (baseKind=${bounded.baseKind}).`);
      }
    }
    if (getTableDataFingerprint_ACU(replay.data) !== getTableDataFingerprint_ACU(plan.candidateData)) {
      throw new Error('Kết quả phát lại nghiêm ngặt sau khi cố định không khớp kết quả thăm dò lúc chẩn đoán, từ chối commit.');
    }
    return;
  }
  // 单 full 收敛：收敛前（原始 chat）必须可完整回放，且收敛前后 replay 指纹必须完全一致，否则拒绝提交。
  // 在 validate 内重算基线而非依赖诊断期存档，可覆盖 diagnose 与 commit 之间任何帧的外部改动。
  if (plan.kind === 'redundant_full_checkpoint_convergence') {
    const baselineReplay = await loadTableStateFromFramesV2Detailed_ACU(plan.chat, plan.isolationKey, {
      updateRuntimeState: false,
      compatibilityMode: 'disabled',
    });
    if (!baselineReplay) throw new Error('Lịch sử gốc trước khi hội tụ không thể phát lại, từ chối thực hiện hội tụ single-full.');
    if (baselineReplay.requiresCheckpointConvergence || baselineReplay.compatibilityRepairs?.length) {
      throw new Error('Lịch sử gốc trước khi hội tụ vẫn phụ thuộc neo bù Sheet tạm, từ chối thực hiện hội tụ single-full.');
    }
    if (getTableDataFingerprint_ACU(baselineReplay.data) !== getTableDataFingerprint_ACU(replay.data)) {
      throw new Error('Kết quả replay trước và sau hội tụ single-full không nhất quán, từ chối commit.');
    }
  }
  // 基底修复后的 suffix 必须被严格回放；其结果不应再与修复时的基底本身相等。
  if (plan.kind !== 'repaired_full_checkpoint'
    && getTableDataFingerprint_ACU(replay.data) !== getTableDataFingerprint_ACU(plan.candidateData)) {
    throw new Error('Kết quả replay của ứng viên khôi phục không khớp dữ liệu đã sửa.');
  }
}
function repairCandidate_ACU(data: unknown): { candidateData: TableDataObject_ACU | null; idRemap: UpgradeIdRemap_ACU[]; status: 'clean' | 'repairable' | 'requires_confirmation' | 'unrecoverable' } {
  const audit = auditTableDataForUpgrade_ACU(data);
  if (audit.status !== 'repairable') return { candidateData: null, idRemap: [], status: audit.status };
  const repair = repairTableDataFromAudit_ACU(audit);
  return {
    candidateData: repair.requiresConfirmation ? null : repair.candidateData as TableDataObject_ACU,
    idRemap: repair.idRemap,
    status: audit.status,
  };
}
function findOrphanDataReplace_ACU(frame: TableStorageFrameV2_ACU): TableDataObject_ACU | null {
  let candidate: TableDataObject_ACU | null = null;
  for (const entry of frame.logEntries || []) for (const operation of entry?.operations || []) {
    if (operation?.kind === 'data_replace') candidate = operation.data;
  }
  return candidate;
}
type IdentityConflictCategory_ACU = 'empty_shell' | 'duplicate_structure' | 'heterogeneous_with_data' | 'ambiguous_conflict';

function identityConflictRows_ACU(sheet: unknown): unknown[][] {
  if (!sheet || typeof sheet !== 'object' || !Array.isArray((sheet as any).content)) return [];
  return ((sheet as any).content as unknown[][]).slice(1);
}

function identityConflictHeader_ACU(sheet: unknown): string[] {
  if (!sheet || typeof sheet !== 'object' || !Array.isArray((sheet as any).content) || !Array.isArray((sheet as any).content[0])) return [];
  return ((sheet as any).content[0] as unknown[]).map(String);
}

function describeIdentityConflict_ACU(
  collision: PhysicalTableNameCollision_ACU,
  data: unknown,
): { category: IdentityConflictCategory_ACU; detail: string } {
  const dataRecord = (data || {}) as Record<string, unknown>;
  const rowsList = collision.sheetKeys.map(key => identityConflictRows_ACU(dataRecord[key]));
  const headers = collision.sheetKeys.map(key => identityConflictHeader_ACU(dataRecord[key]));
  const nonEmptyRows = rowsList.map(rows => rows.filter(row => row && row.some(cell => cell !== null && cell !== undefined && String(cell).trim() !== '')));
  const allEmpty = nonEmptyRows.every(rows => rows.length === 0);
  const sameHeader = headers.length > 1 && headers.every(header => JSON.stringify(header) === JSON.stringify(headers[0]));
  const sameStructure = sameHeader && rowsList.every(rows => JSON.stringify(rows) === JSON.stringify(rowsList[0]));
  const rowCounts = rowsList.map(rows => rows.length).join(' vs ');

  if (allEmpty) return { category: 'empty_shell', detail: 'Cả hai bên đều không có hàng dữ liệu (chỉ tiêu đề hoặc vỏ rỗng).' };
  if (sameStructure) return { category: 'duplicate_structure', detail: 'Cấu trúc cột giống nhau và dữ liệu hoàn toàn trùng khớp, đây là key trùng chứ không phải dữ liệu mới.' };
  if (sameHeader) {
    const rowIdSets = rowsList.map(rows => new Set(rows.map(row => String((row as unknown[])?.[0] ?? '').trim()).filter(Boolean)));
    const hasSharedRowId = rowIdSets.length === 2 && [...rowIdSets[0]].some(rowId => rowIdSets[1].has(rowId));
    if (hasSharedRowId) {
      return { category: 'ambiguous_conflict', detail: `Cấu trúc cột giống nhau nhưng có xung đột cùng row_id (số hàng ${rowCounts}), không thể chỉ dựa vào row_id để chọn bên thắng.` };
    }
    return { category: 'heterogeneous_with_data', detail: `Cấu trúc cột giống nhau nhưng hàng dữ liệu khác nhau (số hàng ${rowCounts}), có thể gộp bổ sung theo row_id nhưng cần xác nhận các key cũ có cùng thuộc một bảng hay không.` };
  }
  return {
    category: 'heterogeneous_with_data',
    detail: `Cấu trúc cột khác nhau (${headers.map((header, index) => `${collision.sheetKeys[index]}:[${header.join(', ')}]`).join(' vs ')}) và có dữ liệu.`,
  };
}

function formatIdentityConflictCategoryLabel_ACU(category: IdentityConflictCategory_ACU): string {
  switch (category) {
    case 'empty_shell': return 'cấu trúc bảng trống';
    case 'duplicate_structure': return 'cấu trúc bảng trùng';
    case 'heterogeneous_with_data': return 'cấu trúc khác nhau có dữ liệu';
    case 'ambiguous_conflict': return 'xung đột dòng cùng số';
  }
}

function formatIdentityConflictReasonLabel_ACU(reason: PhysicalTableNameCollision_ACU['reason']): string {
  return reason === 'homophone_distinct_names' ? 'tên bảng khác nhưng cùng pinyin' : 'một tên bảng có nhiều định danh lịch sử';
}

function formatRecoveryBackupKindLabel_ACU(kind: string | undefined): string {
  switch (kind) {
    case 'repaired_full_checkpoint': return 'Sao lưu trước khi sửa snapshot toàn phần';
    case 'confirmed_orphan_data_replace': return 'Sao lưu trước khi nâng bản thay thế toàn phần mồ côi';
    case 'temporary_sheet_anchor_convergence': return 'Sao lưu trước khi hội tụ neo bù bảng tạm';
    case 'redundant_full_checkpoint_convergence': return 'Sao lưu trước khi hạ cấp snapshot toàn phần thừa';
    case 'restored_from_recovery_backup': return 'Lưu giữ trước khi khôi phục sao lưu';
    case 'compat_tolerant_replay_fixation': return 'Sao lưu trước khi cố định phát lại tương thích';
    default: return 'Sao lưu lịch sử';
  }
}

/**
 * 回放无法自动解决的身份冲突：只保留「不同表拼音同名」（homophone_distinct_names）。
 * 「同一显示名多个 key」（identity_merge_failed）由严格回放按名归并处理，不是恢复阻断项。
 */
function detectUnmergeableIdentityConflicts_ACU(data: unknown): PhysicalTableNameCollision_ACU[] {
  return detectPhysicalTableNameCollisions_ACU((data || {}) as Record<string, unknown>)
    .filter(collision => collision.reason === 'homophone_distinct_names');
}

function buildIdentityConflictSummary_ACU(
  isolationKey: string,
  sourceMessageIndex: number,
  conflicts: PhysicalTableNameCollision_ACU[],
  data: unknown,
): V2RecoverySummary_ACU {
  const detail = conflicts
    .map(collision => {
      const described = describeIdentityConflict_ACU(collision, data);
      return `Tên bảng「${collision.physicalTableName}」← ${collision.sheetNames.map((name, index) => `「${name}」(${collision.sheetKeys[index]})`).join(' / ')}; lý do: ${formatIdentityConflictReasonLabel_ACU(collision.reason)}; loại: ${formatIdentityConflictCategoryLabel_ACU(described.category)}; ${described.detail}`;
    })
    .join('; ');
  return {
    status: 'unrecoverable_identity_conflict',
    isolationKey,
    sourceMessageIndex,
    affectedSheetKeys: [...new Set(conflicts.flatMap(collision => collision.sheetKeys))],
    requiresConfirmation: false,
    message: `Phát hiện ${conflicts.length} nhóm xung đột tên bảng: ${detail}. Khi một tên bảng có nhiều định danh lịch sử, cần hoàn tất gộp danh tính trước; các bảng khác tên nhưng cùng pinyin cần đổi tên một bảng. Đã từ chối khôi phục tự động.`,
  };
}
async function diagnoseV2Recovery_ACU(chat: any[], isolationKey: string): Promise<V2RecoveryDiagnosis_ACU> {
  const frames = getFrames_ACU(chat, isolationKey);
  if (frames.length === 0) return { summary: { status: 'unrecoverable_no_base', isolationKey, requiresConfirmation: false, message: 'Không có khung dữ liệu lịch sử V2 dưới định danh cô lập hiện tại.' } };
  const latestFull = [...frames].reverse().find(item => item.frame.checkpoint?.kind === 'full');
  if (latestFull?.frame.checkpoint) {
    // 单根不变量：同一隔离键下同一时刻只能存在一个 full checkpoint。
    // 双 full（如 convergence 旧缺陷在 (0,10) 落盘）会让 findLateCheckpointWithSuffixArtifacts_ACU
    // 因 fullCheckpoints.length !== 1 返回 null，导致下方走到「无需恢复」死锁。
    // 必须在其它判定之前识别并给出可恢复路径：保留末位 full（回放根），其余无损降级。
    const fullCheckpoints = frames.filter(item => item.frame.checkpoint?.kind === 'full');
    if (fullCheckpoints.length >=2) {
      const rootIndex = fullCheckpoints[fullCheckpoints.length - 1].messageIndex;
      const redundantIndices = fullCheckpoints.slice(0, -1).map(item => item.messageIndex);
      // 末位 full 是回放根；其 data 已含之前全部累计状态（convergence full 由该根之上的 replay 构造）。
      // 降级多余 full 在数学上不可能改变回放输出 —— 降级前后指纹必须一致，由 P4-6 强校验。
      const rootReplay = await loadTableStateFromFramesV2Detailed_ACU(chat, isolationKey, { updateRuntimeState: false });
      const rootData = rootReplay?.data || latestFull.frame.checkpoint.data;
      const rootIdentityConflicts = detectUnmergeableIdentityConflicts_ACU(rootData);
      if (rootIdentityConflicts.length > 0) {
        return { summary: buildIdentityConflictSummary_ACU(isolationKey, rootIndex, rootIdentityConflicts, rootData) };
      }
      const summary: V2RecoverySummary_ACU = {
        status: 'recoverable_redundant_full_checkpoint',
        isolationKey,
        sourceMessageIndex: rootIndex,
        affectedSheetKeys: [],
        requiresConfirmation: false,
        message: `Phát hiện ${fullCheckpoints.length} full checkpoint (#${fullCheckpoints.map(item => item.messageIndex).join(', ')}); sẽ giữ cái cuối #${rootIndex} làm gốc phát lại duy nhất, các cái còn lại (#${redundantIndices.join(', ')}) được hạ cấp không mất dữ liệu thành bản ghi thay thế toàn phần, mỗi cái đều giữ sao lưu khung dữ liệu gốc.`,
      };
      return { summary, plan: {
        ...summary,
        kind: 'redundant_full_checkpoint_convergence',
        chat,
        chatKey: String(currentChatFileIdentifier_ACU || '').trim(),
        sourceFrameFingerprint: getFrameFingerprint_ACU(latestFull.frame),
        redundantFullIndices: redundantIndices,
        redundantFrameFingerprints: fullCheckpoints.slice(0, -1).map(item => ({
          messageIndex: item.messageIndex,
          fingerprint: getFrameFingerprint_ACU(item.frame),
        })),
        candidateData: rootData,
      } };
    }
    const repair = repairCandidate_ACU(latestFull.frame.checkpoint.data);
    if (repair.status === 'clean') {
      // P5：不同表拼音同名的物理表名冲突无法由回放自动解决，是需要用户重命名的硬冲突。
      // 同名不同 key（identity_merge_failed）则由严格回放按名归并（模板演进的正常结果），
      // 不在这里判为不可恢复。
      const identityConflicts = detectUnmergeableIdentityConflicts_ACU(latestFull.frame.checkpoint.data);
      if (identityConflicts.length > 0) {
        return { summary: buildIdentityConflictSummary_ACU(isolationKey, latestFull.messageIndex, identityConflicts, latestFull.frame.checkpoint.data) };
      }
      // 诊断是纯读取：不调度后台固化（读取不得隐式改历史，也避免与下方生成的固化 plan 竞争）。
      let replay;
      try {
        replay = await loadTableStateFromFramesV2Detailed_ACU(chat, isolationKey, { updateRuntimeState: false, backgroundFixation: 'skip' });
      } catch (error) {
        return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: latestFull.messageIndex, requiresConfirmation: false, message: `Snapshot toàn phần mới nhất qua kiểm tra tĩnh nhưng phát lại đầy đủ thất bại: ${getErrorMessage_ACU(error)}` } };
      }
      // F2：Tier-1 宽容回放结果是「兼容只读」诊断，不是 temporary_sheet_anchor 模型
      //（无 compatibilityRepairs，下方 AND 门不会命中，历史会被「已通过完整性审计，
      // 无需恢复」误判）。显式返回 recoverable 诊断：数据当前可经宽容回放读取，但
      // 写入/模板提交/追平已被结果契约拒绝；无身份归并的纯 legacy 容忍项会在加载时
      // 后台固化为兼容过渡根，含身份归并的历史则拒绝自动固化，持久修复连 F3（身份归一化）。
      if (replay?.baseKind === 'compat_tolerant_replay') {
        // 宿主聊天此前的普通加载可能已调度后台固化；等它结束再诊断，避免固化写入与
        // 本次 plan 的指纹/放置竞争。后台固化成功则历史已严格可回放，直接复检。
        if (chat === getChatArray_ACU()) {
          await flushPendingCompatTransitionFixations_ACU();
          const recheck = await loadTableStateFromFramesV2Detailed_ACU(chat, isolationKey, { updateRuntimeState: false, backgroundFixation: 'skip' });
          if (recheck?.baseKind !== 'compat_tolerant_replay') {
            return { summary: { status: 'healthy', isolationKey, sourceMessageIndex: latestFull.messageIndex, requiresConfirmation: false, message: 'Kết quả phát lại tương thích khoan dung đã được cố định ngầm thành gốc chuyển tiếp, lịch sử hiện tại có thể phát lại nghiêm ngặt, không cần khôi phục.' } };
          }
          replay = recheck;
        }
        const identityRemaps = replay.legacyToleranceDiagnosis?.identityRemaps || [];
        const remapDetail = identityRemaps.length > 0
          ? identityRemaps.map(remap => `${remap.fromKey}→${remap.toKey}「${remap.canonicalName}」(ghi đè ${remap.overriddenRows} hàng, gộp ${remap.appendedRows} hàng)`).join('; ')
          : 'không có';
        const baseMessage = `Phát lại nghiêm ngặt V2 thất bại, dữ liệu hiện tại được đọc qua phát lại tương thích khoan dung (lỗi nghiêm ngặt: ${replay.legacyToleranceDiagnosis?.strictError || 'Lỗi không xác định'}). Dữ liệu tương thích hiện chỉ đọc được: ghi, commit mẫu và bắt kịp sẽ bị chặn cho tới khi hoàn tất hội tụ khôi phục. Quy tắc tương thích đã bật: ${(replay.legacyToleranceDiagnosis?.tolerances || []).join(', ') || 'không có'}; gộp danh tính=${remapDetail}. ${identityRemaps.length > 0 ? 'Kết quả tương thích có gộp danh tính sẽ không tự động được cố định thành gốc chuyển tiếp, cần xác nhận tường minh tại đây rồi mới cố định (kết quả gộp sẽ trở thành thẩm quyền danh tính của lịch sử lưu bền).' : 'Kết quả tương thích không có gộp danh tính sẽ được cố định ngầm thành gốc chuyển tiếp khi tải; cũng có thể cố định ngay tại đây.'}`;
        const summaryBase: V2RecoverySummary_ACU = {
          status: 'recoverable_compat_tolerant_replay',
          isolationKey,
          sourceMessageIndex: latestFull.messageIndex,
          affectedSheetKeys: [...new Set(identityRemaps.flatMap(remap => [remap.fromKey, remap.toKey]))],
          requiresConfirmation: identityRemaps.length > 0,
          message: baseMessage,
        };
        // 显式恢复路径允许身份归并（用户确认后提交）；固化候选在这里就通过严格探针，
        // 不可固化的历史只返回诊断（无 plan），并把原因写进 message。
        let fixation: Awaited<ReturnType<typeof buildCompatTransitionFixationPlan_ACU>>;
        try {
          fixation = await buildCompatTransitionFixationPlan_ACU(chat, isolationKey, {
            strictFailure: replay.legacyToleranceDiagnosis?.strictFailure,
            allowIdentityRemaps: true,
          });
        } catch (error) {
          return { summary: { ...summaryBase, message: `${baseMessage}Cố định tự động không khả dụng: ${getErrorMessage_ACU(error)}` } };
        }
        if (fixation.ok === false) {
          return { summary: { ...summaryBase, message: `${baseMessage}Cố định tự động không khả dụng: ${fixation.reason}` } };
        }
        const placementIndices = fixation.placements.map(placement => placement.messageIndex);
        const affectedIndices = collectCompatTransitionAffectedIndices_ACU(chat, isolationKey, fixation.placements);
        const summary: V2RecoverySummary_ACU = {
          ...summaryBase,
          message: `${baseMessage}Phương án cố định: ghi gốc chuyển tiếp tương thích tại tầng #${placementIndices.join(', #')} (quy tắc tương thích: ${fixation.tolerances.join(', ') || 'không có'}; sửa danh tính hàng ${fixation.rowIdentityRepairs.length} vị trí), sau khi cố định phát lại nghiêm ngặt đã qua xác minh; khung dữ liệu lịch sử gốc sẽ không bị sửa.`,
        };
        return { summary, plan: {
          ...summary,
          kind: 'compat_tolerant_replay_fixation',
          chat,
          chatKey: String(currentChatFileIdentifier_ACU || '').trim(),
          sourceFrameFingerprint: getFrameFingerprint_ACU(latestFull.frame),
          compatTransitionPlacements: fixation.placements,
          affectedTagDataFingerprints: affectedIndices.map(messageIndex => ({
            messageIndex,
            fingerprint: getTagDataFingerprint_ACU(chat, isolationKey, messageIndex),
          })),
          candidateData: fixation.strictProbeData,
        } };
      }
      // 根快照干净不代表整条历史干净：回放结果里若仍有拼音同名的不同表（回放归并只处理
      // 同名表），必须在此报出，否则会落到下方「无需恢复」。
      const replayIdentityConflicts = detectUnmergeableIdentityConflicts_ACU(replay?.data || {});
      if (replayIdentityConflicts.length > 0) {
        return { summary: buildIdentityConflictSummary_ACU(isolationKey, latestFull.messageIndex, replayIdentityConflicts, replay?.data) };
      }
      if (replay?.requiresCheckpointConvergence && replay.compatibilityRepairs?.length) {
        const source = frames[frames.length - 1];
        const repairedSheetKeys = [...new Set(replay.compatibilityRepairs.map(item => item.sheetKey))];
        const repairPositions = replay.compatibilityRepairs.map(item => `#${item.messageIndex}/seq=${item.seq}/op=${item.operationIndex}`).join(', ');
        const summary: V2RecoverySummary_ACU = {
          status: 'recoverable_temporary_sheet_anchor', isolationKey, sourceMessageIndex: source.messageIndex,
          affectedSheetKeys: repairedSheetKeys,
          compatibilityRepairs: clone_ACU(replay.compatibilityRepairs),
          requiresConfirmation: false,
          message: `Phát hiện phát lại lịch sử phụ thuộc neo bù Sheet tạm (${repairedSheetKeys.join(', ')}, vị trí ${repairPositions}); có thể tự động hội tụ qua integrity_repair full checkpoint.`,
        };
        return { summary, plan: {
          ...summary, kind: 'temporary_sheet_anchor_convergence', chat,
          chatKey: String(currentChatFileIdentifier_ACU || '').trim(),
          sourceFrameFingerprint: getFrameFingerprint_ACU(source.frame), candidateData: replay.data,
        } };
      }
      const lateCheckpoint = findLateCheckpointWithSuffixArtifacts_ACU(frames);
      if (lateCheckpoint) {
        return {
          summary: {
            status: 'unrecoverable_late_checkpoint_artifacts',
            isolationKey,
            sourceMessageIndex: lateCheckpoint.checkpointMessageIndex,
            requiresConfirmation: false,
            message: `Phát hiện full checkpoint muộn hơn (#${lateCheckpoint.checkpointMessageIndex}) có bản ghi thay đổi lịch sử ở cả hai phía; tự động dời lên sẽ làm đổi ngữ nghĩa phát lại phần hậu tố, đã từ chối khôi phục tự động. Hãy xuất sao lưu khung dữ liệu gốc của cuộc trò chuyện hiện tại và kiểm tra thủ công, rồi mới quyết định giữ checkpoint đó hay dựng lại dữ liệu thủ công.`,
          },
        };
      }
      const isTemplateFallbackRoot = latestFull.frame.checkpoint.fallbackProvenance?.kind === 'manual_refill_template_root';
      return {
        summary: {
          status: 'healthy',
          isolationKey,
          sourceMessageIndex: latestFull.messageIndex,
          requiresConfirmation: false,
          message: isTemplateFallbackRoot
            ? 'Snapshot toàn phần mới nhất là gốc tạm của mẫu điền lại thủ công, phát lại bình thường; không cần khôi phục toàn vẹn, bước dọn ranh giới sau sẽ cố định nó thành snapshot chính thức.'
            : 'Snapshot toàn phần mới nhất đã qua kiểm tra toàn vẹn, không cần khôi phục.',
        },
      };
    }
    if (!repair.candidateData) return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: latestFull.messageIndex, requiresConfirmation: false, message: 'Snapshot toàn phần mới nhất không thể tự sửa không mất mát; hãy xuất sao lưu khung dữ liệu gốc trước.' } };
    const ambiguity = findAmbiguousRowIdReference_ACU(frames, latestFull.messageIndex, repair.idRemap);
    if (ambiguity) {
      const message = `Sửa row_id trùng sẽ làm đổi ngữ nghĩa của các tham chiếu phía sau: ${ambiguity}; từ chối đoán.`;
      return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: latestFull.messageIndex, requiresConfirmation: false, message } };
    }
    const suffixCount = frames.filter(item => item.messageIndex > latestFull.messageIndex && hasAnyReplayArtifacts_ACU(item.frame)).length
      + (hasReplayArtifactsAfterCheckpoint_ACU(latestFull.frame) ? 1 : 0);
    const summary: V2RecoverySummary_ACU = { status: 'recoverable_repaired_checkpoint', isolationKey, sourceMessageIndex: latestFull.messageIndex, requiresConfirmation: false, message: suffixCount > 0 ? 'Đã tạo ứng viên sửa snapshot toàn phần; sẽ giữ và phát lại nghiêm ngặt các bản ghi thay đổi lịch sử phía sau.' : 'Đã tạo ứng viên sửa snapshot toàn phần.' };
    return { summary, plan: { ...summary, kind: 'repaired_full_checkpoint', chat, chatKey: String(currentChatFileIdentifier_ACU || '').trim(), sourceFrameFingerprint: getFrameFingerprint_ACU(latestFull.frame), candidateData: repair.candidateData } };
  }
  for (const item of [...frames].reverse()) {
    if (!isIsolatedDataReplaceFrame_ACU(item.frame)) continue;
    if (hasLaterReplayArtifacts_ACU(frames, item.messageIndex)) return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: item.messageIndex, requiresConfirmation: false, message: 'Sau bản ghi thay thế toàn phần không neo vẫn còn bản ghi thay đổi lịch sử; không chứng minh được việc thay thế không cắt dữ liệu, từ chối tự khôi phục.' } };
    const candidateData = findOrphanDataReplace_ACU(item.frame);
    if (!candidateData) continue;
    const repair = repairCandidate_ACU(candidateData);
    if (repair.status !== 'clean' && !repair.candidateData) return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: item.messageIndex, requiresConfirmation: false, message: 'Bản ghi thay thế toàn phần không neo không đạt điều kiện tự sửa không mất mát.' } };
    const summary: V2RecoverySummary_ACU = { status: 'recoverable_orphan_data_replace', isolationKey, sourceMessageIndex: item.messageIndex, requiresConfirmation: true, message: 'Phát hiện bản ghi thay thế toàn phần không neo; phải xác nhận rõ mới nâng thành snapshot toàn phần chính thức.' };
    return { summary, plan: { ...summary, kind: 'confirmed_orphan_data_replace', chat, chatKey: String(currentChatFileIdentifier_ACU || '').trim(), sourceFrameFingerprint: getFrameFingerprint_ACU(item.frame), candidateData: repair.candidateData || candidateData } };
  }
  // 空信封无锚点状态（手动重填全范围清理删除唯一 full checkpoint 后遗留）：
  // 无任何 full checkpoint、无 artifact，但 tagData 上可能保留 recoveryBackup
  // （demote/清理/恢复动作写入的原帧证据）。若 backup 内 frame 携带合法 full
  // checkpoint，可用其 data 作为 integrity_repair 根的无损重建基底。
  for (let messageIndex = 0; messageIndex < chat.length; messageIndex += 1) {
    const message = chat[messageIndex];
    if (!message || message.is_user) continue;
    const tagData = readIsolatedTagData_ACU(message, isolationKey) as any;
    if (!tagData || typeof tagData !== 'object') continue;
    const backup = tagData.recoveryBackup as TableV2RecoveryBackup_ACU | undefined;
    if (!backup || typeof backup !== 'object' || !backup.storageFrame || typeof backup.storageFrame !== 'object') continue;
    const backupCheckpoint = backup.storageFrame.checkpoint;
    if (!backupCheckpoint || backupCheckpoint.kind !== 'full' || !backupCheckpoint.data) continue;
    const candidateData = backupCheckpoint.data as TableDataObject_ACU;
    const repair = repairCandidate_ACU(candidateData);
    if (repair.status !== 'clean' && !repair.candidateData) {
      return { summary: { status: 'unrecoverable', isolationKey, sourceMessageIndex: messageIndex, requiresConfirmation: false, message: 'Dữ liệu snapshot toàn phần trong sao lưu khôi phục không đạt điều kiện tự sửa không mất mát.' } };
    }
    const summary: V2RecoverySummary_ACU = {
      status: 'recoverable_from_recovery_backup',
      isolationKey,
      sourceMessageIndex: messageIndex,
      requiresConfirmation: false,
      message: `Phát hiện bản ghi lịch sử rỗng không có neo, nhưng còn giữ sao lưu khôi phục (nguồn: ${formatRecoveryBackupKindLabel_ACU(backup.recoveryKind)}); có thể dùng dữ liệu full checkpoint trong bản sao lưu để dựng lại gốc sửa chữa. Khi áp dụng sửa chữa, khung dữ liệu gốc sẽ được giữ làm bản sao lưu cô lập.`,
    };
    return { summary, plan: { ...summary, kind: 'restored_from_recovery_backup', chat, chatKey: String(currentChatFileIdentifier_ACU || '').trim(), sourceFrameFingerprint: getFrameFingerprint_ACU(backup.storageFrame), candidateData: repair.candidateData || candidateData } };
  }
  return { summary: { status: 'unrecoverable_no_base', isolationKey, requiresConfirmation: false, message: 'Chỉ phát hiện nhật ký lịch sử V2 không có snapshot nền; không thể bịa dữ liệu khôi phục.' } };
}
export async function scanV2IsolationDiagnostics_ACU(chat: any[] = getChatArray_ACU()): Promise<V2IsolationDiagnostic_ACU[]> {
  const isolationKeys = new Set<string>();
  for (const message of chat) {
    if (message?.is_user) continue;
    const isolatedData = message?.TavernDB_ACU_IsolatedData;
    if (!isolatedData || typeof isolatedData !== 'object' || Array.isArray(isolatedData)) continue;
    for (const isolationKey of Object.keys(isolatedData)) {
      if (isV2TagData_ACU(isolatedData[isolationKey])) isolationKeys.add(isolationKey);
    }
  }
  const currentIsolationKey = getCurrentIsolationKey_ACU();
  const diagnostics = await Promise.all([...isolationKeys].map(async isolationKey => ({
    ...(await diagnoseV2Recovery_ACU(chat, isolationKey)).summary,
    isCurrentIsolation: isolationKey === currentIsolationKey,
  })));
  return diagnostics;
}
export async function prepareV2Recovery_ACU(options: { chat?: any[]; isolationKey?: string } = {}): Promise<V2RecoverySummary_ACU> {
  const chat = options.chat || getChatArray_ACU();
  const isolationKey = options.isolationKey ?? getCurrentIsolationKey_ACU();
  const diagnosis = await diagnoseV2Recovery_ACU(chat, isolationKey);
  return diagnosis.plan ? createPlan_ACU(diagnosis.plan) : diagnosis.summary;
}

export async function commitPreparedV2Recovery_ACU(
  planId: string,
  options: CommitPreparedV2RecoveryOptions_ACU = {},
): Promise<V2RecoveryCommitResult_ACU> {
  const plan = plans_ACU.get(planId);
  const failure = (error: string): V2RecoveryCommitResult_ACU => ({ status: 'commit_failed_rolled_back', planId, error });
  if (!plan) return failure('Kế hoạch khôi phục không tồn tại hoặc đã hết hiệu lực, hãy chẩn đoán lại.');
  if (plan.requiresConfirmation) {
    if (plan.kind === 'compat_tolerant_replay_fixation') {
      if (options.confirmCompatTolerantFixation !== true) {
        return failure('Cố định phát lại tương thích có gộp danh tính sheetKey phải được xác nhận tường minh.');
      }
    } else if (options.confirmOrphanDataReplace !== true) {
      return failure('Khôi phục data_replace không có neo phải được xác nhận tường minh.');
    }
  }
  if (!currentScopeMatches_ACU(plan)) {
    plans_ACU.delete(planId);
    return failure('Phạm vi của kế hoạch khôi phục đã thay đổi, hãy chẩn đoán lại.');
  }
  const affectedChanged = planAffectedFramesUnchanged_ACU(plan);
  if (affectedChanged) {
    plans_ACU.delete(planId);
    return failure(affectedChanged);
  }

  let candidateChat: any[];
  try {
    candidateChat = buildRecoveredCandidateChat_ACU(plan);
  } catch (error) {
    return failure(`Dựng ứng viên khôi phục thất bại: ${getErrorMessage_ACU(error)}`);
  }
  try {
    await validateRecoveredCandidateReplay_ACU(plan, candidateChat);
  } catch (error) {
    return failure(`Kiểm tra replay ứng viên khôi phục thất bại, chưa lưu thay đổi nào: ${getErrorMessage_ACU(error)}`);
  }

  const commitResult = await runTableWriteTransaction_ACU<V2RecoveryCommitResult_ACU>({
    source: 'system',
    reason: 'v2_integrity_recovery',
    isolationKey: plan.isolationKey,
    writeSet: [{ kind: 'all' }],
    maintenanceMode: 'exclusive',
  }, async (ctx) => {
    try {
      return await ctx.runCommit(async () => {
        if (!currentScopeMatches_ACU(plan)) {
          plans_ACU.delete(planId);
          return failure('Phạm vi của kế hoạch khôi phục đã thay đổi, hãy chẩn đoán lại.');
        }
        const affectedChanged = planAffectedFramesUnchanged_ACU(plan);
        if (affectedChanged) {
          plans_ACU.delete(planId);
          return failure(affectedChanged);
        }

        const beforeChat = clone_ACU(plan.chat);
        const swipePatches = planNativeSwipeStateReconcileForWrite_ACU({
          beforeChat,
          afterChat: candidateChat,
          isolationKey: plan.isolationKey,
          policy: 'invalidate_only',
          source: 'system',
        });
        plan.chat.splice(0, plan.chat.length, ...candidateChat);
        if (swipePatches.length > 0) applyNativeSwipeStatePatches_ACU(plan.chat, swipePatches);
        try {
          await saveChatToHostStrict_ACU();
        } catch (error) {
          plan.chat.splice(0, plan.chat.length, ...beforeChat);
          return failure(`Lưu host thất bại, đã khôi phục cuộc trò chuyện trong bộ nhớ: ${getErrorMessage_ACU(error)}`);
        }

        plans_ACU.delete(planId);
        if (!currentScopeMatches_ACU(plan)) {
          return failure('Sau khi host lưu, phạm vi của kế hoạch khôi phục đã thay đổi.');
        }
        return { status: 'committed', planId };
      });
    } catch (error) {
      return failure(getErrorMessage_ACU(error));
    }
  });
  if (commitResult.status !== 'committed') return commitResult;

  const expectedStorageMode = getCurrentStorageMode();
  try {
    if (expectedStorageMode === 'sqlite') {
      await reloadStorageProvider();
      if (didSqliteFallbackAfterReload_ACU(expectedStorageMode)) {
        throw new Error('Sau khi tải lại runtime SQLite, hệ thống đã âm thầm lùi về native provider.');
      }
    }
    if (!currentScopeMatches_ACU(plan)) throw new Error('Phạm vi của kế hoạch khôi phục đã thay đổi trong lúc tải lại runtime sau khi host lưu.');
    return commitResult;
  } catch (error) {
    return { status: 'committed_postcondition_failed', planId, error: getErrorMessage_ACU(error) };
  }
}
