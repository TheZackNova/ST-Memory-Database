import type { InterceptedHostRequest_ACU } from '../../data/gateways/host-generation-interceptor';
import type { ContinuationLogicalRef_ACU, TurnAttemptIdentity_ACU } from '../continuation/model';
import type { ChatCompletionPromptContext_ACU } from '../runtime/helpers-remaining';
import { captureZeroLayerTableInput_ACU } from './table-state';
import { prepareZeroLayerPlot_ACU } from './plot-preparation';
import { getTableDataFingerprint_ACU } from '../table/table-data-upgrade-audit';
import { assertZeroLayerCarrier_ACU, captureZeroLayerCarrier_ACU, readZeroLayerCarrier_ACU, type ZeroLayerCarrierContext_ACU } from './carrier-context';
import { ZeroLayerError_ACU, type ZeroLayerEnvelope_ACU, type ZeroLayerEffectReceipt_ACU, type ZeroLayerPlotCandidate_ACU } from './model';
import type { ZeroLayerCapturedPrompt_ACU, ZeroLayerRequestLease_ACU } from './host-request-forwarder';
import { bindZeroLayerPromptContext_ACU } from './request-context';
import { ZeroLayerStore_ACU } from './store';
import { buildZeroLayerTimeline_ACU, getPublishedZeroLayerPath_ACU, projectZeroLayerPromptHistory_ACU } from './timeline';
import { synchronizeZeroLayerCheckpoints_ACU } from './checkpoint-scheduler';
import { synchronizeZeroLayerBridge_ACU } from './bridge-scheduler';
import type { ZeroLayerBranchCommand_ACU } from './branch-command';
import type { ZeroLayerExitSelection_ACU } from './exit-model';
import { notifyZeroLayerViewPreview_ACU } from './view-preview';
import { buildZeroLayerWorldInfoScanText_ACU, readZeroLayerWorldInfoScanRounds_ACU } from './world-info-scan';
import { resolveCurrentChatFillMode_ACU } from '../fill-mode/fill-mode-chat-record';
import { resolveFillPlan_ACU } from '../fill-mode/fill-mode-resolver';
import { buildZeroLayerHybridAlgoRecallInjection_ACU } from '../hybrid-algo-recall/runtime';
import { logWarn_ACU } from '../../shared/utils';

/** 仅用于本地装配到 fetch 的归属传递；数据库请求不携带该字段。 */
export const ZERO_LAYER_REQUEST_ID_ACU = '_acu_zero_layer_attempt_id';

export interface ZeroLayerPreparedInvocation_ACU {
  readonly quietPrompt: string;
  readonly signal: AbortSignal;
  readonly logicalRef: ContinuationLogicalRef_ACU;
  /** 只供酒馆世界书扫描的最近逻辑对话；不进入提示词，空串表示关闭。 */
  readonly worldInfoScanText: string;
}
export type ZeroLayerResponseSettlement_ACU = (
  envelope: ZeroLayerEnvelope_ACU, turnId: string, attemptId: string, signal: AbortSignal,
) => Promise<void>;

interface ActiveTurn_ACU {
  context: ZeroLayerCarrierContext_ACU;
  envelope: ZeroLayerEnvelope_ACU;
  turnId: string;
  attemptId: string;
  controller: AbortController;
  marker: string;
  promptContext: ChatCompletionPromptContext_ACU;
  messages: unknown[] | null;
  turnUserMessage: object | null;
  request: object | null;
  claimed: boolean;
  dispatchStarted: boolean;
  responseSaved: boolean;
  settlementFailed: boolean;
  previewSequence: number;
  previewOpen: boolean;
  failure?: unknown;
}

interface ConcurrentCapture_ACU {
  context: ZeroLayerCarrierContext_ACU;
  envelope: ZeroLayerEnvelope_ACU;
  attemptId: string;
  input: string;
  controller: AbortController;
  marker: string;
  promptContext: ChatCompletionPromptContext_ACU;
  messages: unknown[] | null;
  turnUserMessage: object | null;
  request: object | null;
  claimed: boolean;
  captured: ZeroLayerCapturedPrompt_ACU | null;
  failure?: unknown;
}

export interface ZeroLayerConcurrentCaptureInvocation_ACU {
  readonly quietPrompt: string;
  readonly signal: AbortSignal;
  readonly worldInfoScanText: string;
  readonly sessionId: string;
  readonly branchId: string;
  readonly presetName: string;
}

/** 一次只持有一个正文租约；不持有宿主物理消息写权限。 */
export class ZeroLayerSession_ACU {
  private active: ActiveTurn_ACU | null = null;
  private captureLease: ConcurrentCapture_ACU | null = null;
  private preparing = false;
  private recoveryController: AbortController | null = null;
  private recoveryContext: ZeroLayerCarrierContext_ACU | null = null;
  private epoch = 0;
  constructor(
    private readonly store = new ZeroLayerStore_ACU(),
    private readonly settleResponse?: ZeroLayerResponseSettlement_ACU,
  ) {}

  hasActiveTurn(): boolean {
    return this.active !== null || this.captureLease !== null || this.preparing || this.recoveryController !== null;
  }

  /** 在途正文或启停/恢复租约的物理源是否仍一致；无在途租约时返回 null。 */
  isSourceCurrent(): boolean | null {
    const context = this.active?.context ?? this.captureLease?.context ?? this.recoveryContext;
    if (!context) return null;
    try { assertZeroLayerCarrier_ACU(context); return true; } catch { return false; }
  }

  async prepare(input: string, requiredEffects: ZeroLayerEffectReceipt_ACU['kind'][], continuationIdentity?: TurnAttemptIdentity_ACU): Promise<ZeroLayerPreparedInvocation_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Phiên Tầng 0 đã có lượt đang chạy.');
    if (!input.trim()) throw new ZeroLayerError_ACU('corrupt-data', 'Đầu vào Tầng 0 không được để trống.');
    this.preparing = true;
    try {
      return await this.prepareWithinLease(input, requiredEffects, continuationIdentity);
    } finally { this.preparing = false; }
  }

  private async prepareWithinLease(input: string, requiredEffects: ZeroLayerEffectReceipt_ACU['kind'][], continuationIdentity?: TurnAttemptIdentity_ACU): Promise<ZeroLayerPreparedInvocation_ACU> {
    const epoch = this.epoch;
    const context = captureZeroLayerCarrier_ACU();
    let envelope = await this.store.read();
    assertZeroLayerCarrier_ACU(context);
    if (epoch !== this.epoch) throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực trong lúc chuẩn bị.');
    if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
    envelope = await synchronizeZeroLayerCheckpoints_ACU(this.store, envelope, new AbortController().signal, () => {
      assertZeroLayerCarrier_ACU(context);
      if (epoch !== this.epoch) throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực trong lúc khôi phục checkpoint.');
    });
    const turnId = crypto.randomUUID();
    const attemptId = crypto.randomUUID();
    const tableInput = captureZeroLayerTableInput_ACU(envelope, context.chat);
    assertZeroLayerCarrier_ACU(context);
    envelope = await this.store.commit({ type: 'prepare-turn', turnId, attemptId, input,
      requiredEffects: [...new Set<ZeroLayerEffectReceipt_ACU['kind']>([...requiredEffects, 'plot', ...(continuationIdentity ? ['continuation' as const] : [])])],
      tableInput, ...(continuationIdentity ? { continuationIdentity } : {}) }, envelope.revision);
    assertZeroLayerCarrier_ACU(context);
    if (epoch !== this.epoch) throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực sau khi chuẩn bị lưu, hãy khôi phục lượt đã lưu.');
    const timeline = buildZeroLayerTimeline_ACU(envelope, context.chat as Record<string, unknown>[]);
    const active = this.createPreparedLease(envelope, context, turnId, attemptId);
    this.active = active;
    try {
      const turn = active.envelope.turns.find(item => item.turnId === turnId)!;
      const candidate = await prepareZeroLayerPlot_ACU(turn,
        projectZeroLayerPromptHistory_ACU(timeline), active.controller.signal, () => this.assertCurrent(active));
      this.assertCurrent(active);
      active.envelope = await this.store.commit({ type: 'prepare-plot', turnId, attemptId, candidate,
        receipt: { effectId: `${turnId}:${attemptId}:plot`, kind: 'plot', status: 'durable',
          fingerprint: getTableDataFingerprint_ACU(candidate) } }, active.envelope.revision);
      this.assertCurrent(active);
      active.promptContext.plotCandidate = structuredClone(candidate);
      return this.preparedInvocation(active);
    } catch (error) {
      try { await this.failActive(active, error); }
      finally { if (this.active === active) this.active = null; }
      throw error;
    }
  }

  /** 显式恢复正文尚未发送的指定回合；只回读候选，不再次调用剧情 API。 */
  async recoverPrepared(turnId: string, attemptId: string): Promise<ZeroLayerPreparedInvocation_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Đang có tác vụ Tầng 0 chạy.');
    const epoch = this.epoch;
    const context = captureZeroLayerCarrier_ACU();
    this.preparing = true;
    try {
      const envelope = await this.store.recover();
      assertZeroLayerCarrier_ACU(context);
      if (epoch !== this.epoch) throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực trong lúc khôi phục.');
      if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      const turn = envelope.turns.find(item => item.turnId === turnId && item.attemptId === attemptId);
      const branch = envelope.branches.find(item => item.branchId === envelope.activeBranchId);
      if (!turn || turn.branchId !== envelope.activeBranchId || turn.phase !== 'prepared'
        || turn.body !== null || !turn.plotCandidate || !turn.tableInput || branch?.headTurnId !== turn.parentTurnId) {
        throw new ZeroLayerError_ACU('invalid-transition', 'Chỉ có thể khôi phục lượt đang hoạt động đã lưu ứng viên cốt truyện và chưa gửi nội dung chính.');
      }
      const active = this.createPreparedLease(envelope, context, turnId, attemptId);
      this.active = active;
      this.assertCurrent(active);
      return this.preparedInvocation(active);
    } finally { this.preparing = false; }
  }

  /**
   * 零层纯同步混合算法召回装配：仅当当前聊天模式为 hybrid_algo 时执行，
   * 绝不读取或修改任何宿主世界书状态，仅产出请求内注入消息与重复绿灯过滤文本。
   */
  private buildHybridAlgoPromptContext(
    allTablesJson: ChatCompletionPromptContext_ACU['allTablesJson'],
    history: readonly Record<string, unknown>[],
    currentInput: string,
  ): Pick<ChatCompletionPromptContext_ACU, 'hybridAlgoRecallPrompts' | 'hybridAlgoFilterTexts'> {
    try {
      const resolved = resolveCurrentChatFillMode_ACU();
      if (resolved.mode !== 'hybrid_algo') return {};
      const plan = resolveFillPlan_ACU(resolved.preferences.preferences, resolved.mode).hybridAlgoRecall;
      const injection = buildZeroLayerHybridAlgoRecallInjection_ACU({
        tableData: allTablesJson,
        history,
        currentInput,
        plan,
      });
      if (injection.prompts.length === 0) return {};
      return {
        hybridAlgoRecallPrompts: injection.prompts,
        ...(injection.filterTexts.length > 0 ? { hybridAlgoFilterTexts: injection.filterTexts } : {}),
      };
    } catch (error) {
      logWarn_ACU('[ZeroLayer][HybridAlgoRecall] 零层请求内纯算法召回装配失败，已跳过本轮注入:', error);
      return {};
    }
  }

  private createPreparedLease(
    envelope: ZeroLayerEnvelope_ACU, context: ZeroLayerCarrierContext_ACU, turnId: string, attemptId: string,
  ): ActiveTurn_ACU {
    const turn = envelope.turns.find(item => item.turnId === turnId && item.attemptId === attemptId);
    if (!turn?.tableInput) throw new ZeroLayerError_ACU('effects-pending', 'Lượt chuẩn bị thiếu snapshot bảng.');
    const timeline = buildZeroLayerTimeline_ACU(envelope, context.chat as Record<string, unknown>[]);
    const history = projectZeroLayerPromptHistory_ACU(timeline, turn.input);
    const allTablesJson = structuredClone(turn.tableInput.tableData);
    const hybridAlgoPromptContext = this.buildHybridAlgoPromptContext(allTablesJson, history, turn.input);
    const active: ActiveTurn_ACU = {
      context, envelope, turnId, attemptId, controller: new AbortController(),
      marker: `ACU_ZERO_LAYER_${attemptId.replace(/-/g, '')}`,
      promptContext: { history,
        allTablesJson, storageMode: turn.tableInput.storageMode,
        ...(turn.plotCandidate ? { plotCandidate: structuredClone(turn.plotCandidate) } : {}),
        ...hybridAlgoPromptContext,
        assertCurrent: () => this.assertCurrent(active) },
      messages: null, turnUserMessage: null, request: null, claimed: false, dispatchStarted: false, responseSaved: false,
      settlementFailed: false, previewSequence: 0, previewOpen: false,
    };
    return active;
  }

  private preparedInvocation(active: ActiveTurn_ACU): ZeroLayerPreparedInvocation_ACU {
    const turn = active.envelope.turns.find(item => item.turnId === active.turnId)!;
    return { quietPrompt: `${active.marker}_BEGIN\n${turn.input}\n${active.marker}_END`, signal: active.controller.signal,
      logicalRef: { sessionId: active.envelope.sessionId, branchId: turn.branchId,
        turnId: turn.turnId, attemptId: turn.attemptId, floorId: turn.assistantFloor.floorId },
      worldInfoScanText: buildZeroLayerWorldInfoScanText_ACU(active.envelope, readZeroLayerWorldInfoScanRounds_ACU()) };
  }

  /** 续写等待身份保存后接纳新 revision；正文与其它回合数据必须仍是原候选。 */
  async refreshPrepared(ref: ContinuationLogicalRef_ACU): Promise<void> {
    const active = this.active;
    if (!active || active.controller.signal.aborted) throw new ZeroLayerError_ACU('scope-changed', 'Lease chuẩn bị đã mất hiệu lực.');
    assertZeroLayerCarrier_ACU(active.context);
    const current = await this.store.read();
    const turn = current?.turns.find(item => item.turnId === ref.turnId && item.attemptId === ref.attemptId);
    const before = active.envelope.turns.find(item => item.turnId === active.turnId);
    if (this.active !== active || active.controller.signal.aborted || !current || !turn
      || current.sessionId !== ref.sessionId || current.sessionId !== active.envelope.sessionId
      || current.activeBranchId !== ref.branchId || current.activeBranchId !== active.envelope.activeBranchId
      || turn.turnId !== active.turnId || turn.attemptId !== active.attemptId
      || turn.assistantFloor.floorId !== ref.floorId || turn.phase !== 'prepared'
      || JSON.stringify(turn) !== JSON.stringify(before)) {
      throw new ZeroLayerError_ACU('revision-conflict', 'Ứng viên nội dung logic đã thay đổi trước khi gửi.');
    }
    if (turn.continuationIdentity) {
      const task = current.branches.find(branch => branch.branchId === ref.branchId)?.continuation?.envelope?.activeTask;
      const pending = task?.pendingHostTurn;
      if (task?.status !== 'running' || pending?.status !== 'awaiting_generation'
        || !(['chatIdentity', 'taskId', 'stageId', 'revision', 'nodeId', 'turnId', 'attemptId'] as const)
          .every(key => pending.identity[key] === turn.continuationIdentity![key])
        || !pending.capture.logicalRef || !(['sessionId', 'branchId', 'turnId', 'attemptId', 'floorId'] as const)
          .every(key => pending.capture.logicalRef![key] === ref[key])) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Trước khi gửi nội dung chính phải lưu danh tính chờ viết tiếp khớp.');
      }
    }
    active.envelope = current;
    this.assertCurrent(active);
  }

  /** 并发打标生成第一阶段（<150ms）：不落盘 pending 回合，仅借宿主装配当前逻辑历史与世界书提示词。 */
  async beginConcurrentCapture(input: string): Promise<ZeroLayerConcurrentCaptureInvocation_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Phiên Tầng 0 đã có lượt đang chạy.');
    if (!input.trim()) throw new ZeroLayerError_ACU('corrupt-data', 'Đầu vào Tầng 0 không được để trống.');
    const epoch = this.epoch;
    this.preparing = true;
    try {
      const context = captureZeroLayerCarrier_ACU();
      const envelope = await this.store.read();
      assertZeroLayerCarrier_ACU(context);
      if (epoch !== this.epoch) throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực trong lúc bắt prompt.');
      if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      const tableInput = captureZeroLayerTableInput_ACU(envelope, context.chat);
      const timeline = buildZeroLayerTimeline_ACU(envelope, context.chat as Record<string, unknown>[]);
      const history = projectZeroLayerPromptHistory_ACU(timeline, input);
      const allTablesJson = structuredClone(tableInput.tableData);
      const hybridAlgoPromptContext = this.buildHybridAlgoPromptContext(allTablesJson, history, input);
      const attemptId = crypto.randomUUID();
      const capture: ConcurrentCapture_ACU = {
        context,
        envelope,
        attemptId,
        input,
        controller: new AbortController(),
        marker: `ACU_ZERO_LAYER_CONC_${attemptId.replace(/-/g, '')}`,
        promptContext: {
          history,
          allTablesJson,
          storageMode: tableInput.storageMode,
          ...hybridAlgoPromptContext,
          assertCurrent: () => this.assertCaptureCurrent(capture),
        },
        messages: null,
        turnUserMessage: null,
        request: null,
        claimed: false,
        captured: null,
      };
      this.captureLease = capture;
      return {
        quietPrompt: `${capture.marker}_BEGIN\n${input}\n${capture.marker}_END`,
        signal: capture.controller.signal,
        worldInfoScanText: buildZeroLayerWorldInfoScanText_ACU(envelope, readZeroLayerWorldInfoScanRounds_ACU()),
        sessionId: envelope.sessionId,
        branchId: envelope.activeBranchId,
        presetName: envelope.apiPresetName,
      };
    } finally {
      this.preparing = false;
    }
  }

  /** 释放并发捕获短锁并取出已装配好的 messages/parameters（不改写存档）。 */
  finishConcurrentCapture(error?: unknown): ZeroLayerCapturedPrompt_ACU {
    const capture = this.captureLease;
    this.captureLease = null;
    if (!capture) throw new ZeroLayerError_ACU('scope-changed', 'Hợp đồng thuê bắt prompt đồng thời đã mất hiệu lực.');
    if (capture.captured) return capture.captured;
    const failure = capture.failure ?? error;
    if (failure instanceof ZeroLayerError_ACU) throw failure;
    throw new ZeroLayerError_ACU(
      'invalid-transition',
      failure instanceof Error && failure.message ? `Bắt prompt đồng thời thất bại: ${failure.message}` : 'Bắt prompt đồng thời thất bại.',
    );
  }

  /** 并发打标生成第三阶段（<20ms）：正文返回后按最新 headTurnId 原子落盘并发布，异步队列随后回填表格。 */
  async commitPreparedTurn(
    input: string,
    body: string,
    options: {
      requiredEffects?: ZeroLayerEffectReceipt_ACU['kind'][];
      expectedSessionId?: string;
      expectedBranchId?: string;
      signal?: AbortSignal;
    } = {},
  ): Promise<{ envelope: ZeroLayerEnvelope_ACU; turnId: string; attemptId: string }> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Đang có tác vụ Tầng 0 chạy.');
    if (!input.trim()) throw new ZeroLayerError_ACU('corrupt-data', 'Đầu vào Tầng 0 không được để trống.');
    if (typeof body !== 'string' || !body.trim()) throw new ZeroLayerError_ACU('corrupt-data', 'Nội dung ghi ngược không được để trống.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });
    if (options.signal?.aborted) controller.abort();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Hợp đồng thuê lượt ghi ngược đã mất hiệu lực.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      let envelope = await this.store.read();
      assertLease();
      if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      if (options.expectedSessionId && envelope.sessionId !== options.expectedSessionId) {
        throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã bị đổi khi ghi ngược.');
      }
      if (options.expectedBranchId && envelope.activeBranchId !== options.expectedBranchId) {
        throw new ZeroLayerError_ACU('scope-changed', 'Nhánh hoạt động đã bị đổi khi ghi ngược.');
      }
      envelope = await synchronizeZeroLayerCheckpoints_ACU(this.store, envelope, controller.signal, assertLease);
      const turnId = crypto.randomUUID();
      const attemptId = crypto.randomUUID();
      const tableInput = captureZeroLayerTableInput_ACU(envelope, context.chat);
      const requiredEffects = [...new Set<ZeroLayerEffectReceipt_ACU['kind']>([
        ...(options.requiredEffects ?? ['table']),
        'plot',
        'simulation',
      ])];
      envelope = await this.store.commit({
        type: 'prepare-turn',
        turnId,
        attemptId,
        input,
        requiredEffects,
        tableInput,
      }, envelope.revision);
      assertLease();
      const turn = envelope.turns.find(item => item.turnId === turnId && item.attemptId === attemptId);
      if (!turn) throw new ZeroLayerError_ACU('revision-conflict', 'Lượt vừa chuẩn bị bị thiếu trong bản lưu.');
      const plotCandidate: ZeroLayerPlotCandidate_ACU = {
        floorId: turn.userFloor.floorId,
        presetName: '',
        outcome: 'disabled',
        finalMessage: null,
        content: '',
        taskContents: {},
        finalPrompts: [],
        filterEntries: [],
        agentActive: false,
      };
      envelope = await this.store.commit({
        type: 'prepare-plot',
        turnId,
        attemptId,
        candidate: plotCandidate,
        receipt: {
          effectId: `${turnId}:${attemptId}:plot`,
          kind: 'plot',
          status: 'durable',
          fingerprint: getTableDataFingerprint_ACU(plotCandidate),
        },
      }, envelope.revision);
      assertLease();
      envelope = await this.store.commit({
        type: 'transition-turn',
        turnId,
        attemptId,
        phase: 'dispatching',
      }, envelope.revision);
      assertLease();
      envelope = await this.store.commit({
        type: 'transition-turn',
        turnId,
        attemptId,
        phase: 'response-durable',
        changes: { body, errorCode: null },
      }, envelope.revision);
      assertLease();
      const published = await this.settleAndPublish(envelope, turnId, attemptId, controller.signal, assertLease);
      return { envelope: published, turnId, attemptId };
    } finally {
      options.signal?.removeEventListener('abort', onExternalAbort);
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 请求级历史投影，保留酒馆已装配的角色卡、世界书及其前后位置。 */
  bindPrompt(data: { chat?: unknown[]; dryRun?: boolean }): void {
    const capture = !this.active ? this.captureLease : null;
    if (capture) {
      if (data?.dryRun || !Array.isArray(data?.chat)) return;
      const start = `${capture.marker}_BEGIN`;
      const end = `${capture.marker}_END`;
      const matches = data.chat.flatMap((value, index) => {
        const message = value as Record<string, unknown>;
        return typeof message?.content === 'string' && message.content.includes(start) ? [index] : [];
      });
      if (!matches.length) return;
      this.assertCaptureCurrent(capture);
      if (matches.length !== 1 || capture.messages) throw new ZeroLayerError_ACU('revision-conflict', 'Danh tính prompt đồng thời bị trùng hoặc lắp ráp bị gọi lại.');
      const index = matches[0];
      const message = data.chat[index] as Record<string, unknown>;
      const content = message.content as string;
      const begin = content.indexOf(start);
      const finish = content.indexOf(end, begin + start.length);
      if (finish < 0 || content.indexOf(start, begin + start.length) >= 0) {
        throw new ZeroLayerError_ACU('corrupt-data', 'Dấu đánh của prompt đồng thời không đầy đủ.');
      }
      const replacement: unknown[] = [];
      const prefix = content.slice(0, begin);
      const suffix = content.slice(finish + end.length);
      if (prefix.trim()) replacement.push({ ...message, content: prefix });
      for (const turn of getPublishedZeroLayerPath_ACU(capture.envelope)) {
        replacement.push({ role: 'user', content: turn.input }, { role: 'assistant', content: turn.body });
      }
      const turnUserMessage = { role: 'user', content: capture.input };
      replacement.push(turnUserMessage);
      if (suffix.trim()) replacement.push({ ...message, content: suffix });
      data.chat.splice(index, 1, ...replacement);
      capture.messages = data.chat;
      capture.turnUserMessage = turnUserMessage;
      return;
    }
    const active = this.active;
    if (!active || data?.dryRun || !Array.isArray(data?.chat)) return;
    const start = `${active.marker}_BEGIN`;
    const end = `${active.marker}_END`;
    const matches = data.chat.flatMap((value, index) => {
      const message = value as Record<string, unknown>;
      return typeof message?.content === 'string' && message.content.includes(start) ? [index] : [];
    });
    if (!matches.length) return;
    this.assertCurrent(active);
    if (matches.length !== 1 || active.messages) throw new ZeroLayerError_ACU('revision-conflict', 'Danh tính prompt của lượt này bị trùng hoặc lắp ráp bị vào lại.');
    const index = matches[0];
    const message = data.chat[index] as Record<string, unknown>;
    const content = message.content as string;
    const begin = content.indexOf(start);
    const finish = content.indexOf(end, begin + start.length);
    if (finish < 0 || content.indexOf(start, begin + start.length) >= 0) {
      throw new ZeroLayerError_ACU('corrupt-data', 'Dấu prompt của lượt này không đầy đủ.');
    }
    const replacement: unknown[] = [];
    const prefix = content.slice(0, begin);
    const suffix = content.slice(finish + end.length);
    if (prefix.trim()) replacement.push({ ...message, content: prefix });
    for (const turn of getPublishedZeroLayerPath_ACU(active.envelope)) {
      replacement.push({ role: 'user', content: turn.input }, { role: 'assistant', content: turn.body });
    }
    const turn = active.envelope.turns.find(item => item.turnId === active.turnId)!;
    if (!turn.plotCandidate) throw new ZeroLayerError_ACU('effects-pending', 'Lắp ráp nội dung chính thiếu ứng viên cốt truyện đã xác nhận.');
    if (turn.plotCandidate.finalMessage) replacement.push({ role: 'system', content: turn.plotCandidate.finalMessage });
    const turnUserMessage = { role: 'user', content: turn.input };
    replacement.push(turnUserMessage);
    if (suffix.trim()) replacement.push({ ...message, content: suffix });
    data.chat.splice(index, 1, ...replacement);
    active.messages = data.chat;
    active.turnUserMessage = turnUserMessage;
  }

  private isBoundSettingsMessages(active: ActiveTurn_ACU, messages: unknown[]): boolean {
    if (messages === active.messages) return true;
    // SillyTavern 1.19+ 在 createGenerationParameters 中会对 messages 执行 filter() 产生新数组引用，但消息对象引用保持不变。
    if (!active.messages || !active.turnUserMessage || !messages.includes(active.turnUserMessage)) return false;
    const filtered = active.messages.filter(msg => msg && typeof msg === 'object');
    return messages.length === filtered.length && messages.every((msg, idx) => msg === filtered[idx]);
  }

  bindSettings(data: Record<string, unknown>): void {
    const capture = !this.active ? this.captureLease : null;
    if (capture) {
      if (!capture.messages || !Array.isArray(data?.messages)) return;
      const same = data.messages === capture.messages || (
        Boolean(capture.turnUserMessage)
        && data.messages.includes(capture.turnUserMessage)
        && data.messages.length === capture.messages.filter(msg => msg && typeof msg === 'object').length
      );
      if (!same) return;
      this.assertCaptureCurrent(capture);
      if (capture.request && capture.request !== data) throw new ZeroLayerError_ACU('revision-conflict', 'Lần bắt đồng thời đã gắn với đối tượng yêu cầu khác.');
      capture.request = data;
      data[ZERO_LAYER_REQUEST_ID_ACU] = capture.attemptId;
      bindZeroLayerPromptContext_ACU(data, capture.promptContext);
      return;
    }
    const active = this.active;
    if (!active?.messages || !Array.isArray(data?.messages)) return;
    if (!this.isBoundSettingsMessages(active, data.messages)) return;
    this.assertCurrent(active);
    if (active.request && active.request !== data) throw new ZeroLayerError_ACU('revision-conflict', 'Lượt này đã gắn với đối tượng yêu cầu khác.');
    active.request = data;
    data[ZERO_LAYER_REQUEST_ID_ACU] = active.attemptId;
    bindZeroLayerPromptContext_ACU(data, active.promptContext);
  }

  claim(request: InterceptedHostRequest_ACU): ZeroLayerRequestLease_ACU | null {
    const capture = !this.active ? this.captureLease : null;
    if (capture) {
      if (request.bodyText === null) return null;
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(request.bodyText); }
      catch { return null; }
      if (payload?.[ZERO_LAYER_REQUEST_ID_ACU] !== capture.attemptId) {
        if (request.bodyText.includes(capture.marker)) throw new ZeroLayerError_ACU('corrupt-data', 'Yêu cầu Tầng 0 đồng thời chưa gắn mẫu xong, lần gửi gốc đã bị chặn.');
        return null;
      }
      this.assertCaptureCurrent(capture);
      if (capture.claimed) throw new ZeroLayerError_ACU('revision-conflict', 'Lần bắt đồng thời này đã được nhận.');
      capture.claimed = true;
      return {
        signal: capture.controller.signal,
        presetName: capture.envelope.apiPresetName,
        isCurrent: () => this.isCaptureCurrent(capture),
        beforeDispatch: async () => {},
        commitReply: async () => {},
        captureOnly: captured => {
          capture.captured = captured;
        },
        fail: async error => {
          capture.failure = error;
        },
      };
    }
    const active = this.active;
    if (!active || request.bodyText === null) return null;
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(request.bodyText); }
    catch { return null; }
    if (payload?.[ZERO_LAYER_REQUEST_ID_ACU] !== active.attemptId) {
      if (request.bodyText.includes(active.marker)) throw new ZeroLayerError_ACU('corrupt-data', 'Yêu cầu Tầng 0 chưa hoàn tất gắn mẫu, lần gửi gốc đã bị chặn.');
      return null;
    }
    this.assertCurrent(active);
    if (active.claimed) throw new ZeroLayerError_ACU('revision-conflict', 'Yêu cầu này đã được nhận, cấm gửi lặp.');
    if (!active.request || JSON.stringify(payload.messages) !== JSON.stringify((active.request as Record<string, unknown>).messages)) {
      throw new ZeroLayerError_ACU('revision-conflict', 'Tin nhắn yêu cầu thực tế không khớp với kết quả xử lý mẫu của lượt này.');
    }
    active.claimed = true;
    return {
      signal: active.controller.signal, presetName: active.envelope.apiPresetName,
      isCurrent: () => this.isCurrent(active),
      preview: body => this.preview(active, body),
      endPreview: () => this.preview(active, null),
      beforeDispatch: async () => {
        this.assertCurrent(active);
        await this.transition(active, 'dispatching');
        this.assertCurrent(active);
        active.dispatchStarted = true;
      },
      commitReply: async body => {
        this.assertCurrent(active);
        await this.transition(active, 'response-durable', { body, errorCode: null });
        active.responseSaved = true;
        this.assertCurrent(active);
        if (this.settleResponse) {
          try {
            active.envelope = await this.settleAndPublish(
              active.envelope, active.turnId, active.attemptId, active.controller.signal,
              () => {
                if (this.active !== active) throw new ZeroLayerError_ACU('scope-changed', 'Lease quyết toán đã mất hiệu lực.');
                assertZeroLayerCarrier_ACU(active.context);
              },
            );
          } catch (error) {
            active.settlementFailed = true;
            throw error;
          }
        }
      },
      fail: async error => {
        active.failure = error;
        try { await this.failActive(active, error); }
        catch (persistError) {
          active.failure = persistError;
          throw persistError;
        }
      },
    };
  }

  /** 宿主可能吞掉 fetch 的取消异常；结果仅以本轮内部响应保存状态判定。 */
  async finish(error?: unknown): Promise<ZeroLayerEnvelope_ACU> {
    const active = this.active;
    if (!active) throw new ZeroLayerError_ACU('scope-changed', 'Lease Tầng 0 đã mất hiệu lực.');
    try {
      if (!active.responseSaved) {
        const failure = active.failure ?? error;
        if (failure instanceof ZeroLayerError_ACU && ['persist-failed', 'persist-unknown', 'scope-changed', 'source-changed'].includes(failure.code)) {
          throw failure;
        }
        await this.failActive(active, failure);
        throw new ZeroLayerError_ACU(active.dispatchStarted ? 'pending-turn' : 'invalid-transition', 'Lượt này chưa có phản hồi đầy đủ đã lưu, hãy kiểm tra trạng thái khôi phục.');
      }
      if (active.failure instanceof ZeroLayerError_ACU && ['persist-failed', 'persist-unknown'].includes(active.failure.code)) {
        throw active.failure;
      }
      if (this.active !== active || active.controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Lease đã bị hủy hoặc mất hiệu lực sau khi lưu phản hồi.');
      }
      assertZeroLayerCarrier_ACU(active.context);
      const current = await this.store.read();
      const turn = current?.turns.find(item => item.turnId === active.turnId && item.attemptId === active.attemptId);
      if (!current || current.sessionId !== active.envelope.sessionId || !turn) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Dữ liệu đọc lại của phản hồi không khớp danh tính lượt này.');
      }
      if (active.settlementFailed || turn.phase !== 'published') {
        throw new ZeroLayerError_ACU('effects-pending', 'Phản hồi đầy đủ đã lưu, quyết toán chưa được xác nhận; chỉ khôi phục quyết toán, không gửi lại yêu cầu nội dung chính.');
      }
      return current;
    } finally {
      this.preview(active, null);
      if (this.active === active) this.active = null;
    }
  }

  /** 指定持久化身份补结算；不装配提示词、不认领 fetch，也不重发正文。 */
  async recoverSettlement(turnId: string, attemptId: string): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Đang có tác vụ Tầng 0 chạy.');
    if (!this.settleResponse) throw new ZeroLayerError_ACU('effects-pending', 'Bộ chuyển đổi quyết toán Tầng 0 chưa sẵn sàng.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller) {
        throw new ZeroLayerError_ACU('scope-changed', 'Phiên đã mất hiệu lực trong lúc quyết toán bù.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      const envelope = await this.store.recover();
      assertLease();
      if (controller.signal.aborted) throw new ZeroLayerError_ACU('scope-changed', 'Quyết toán bù đã bị hủy.');
      if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      return await this.settleAndPublish(envelope, turnId, attemptId, controller.signal, assertLease);
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 用户显式放弃正文未保存的回合；先回读权威存档，只记取消，不认领宿主请求、不重发正文。 */
  async abandonPending(turnId: string, attemptId: string): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Hãy dừng tác vụ đang chạy trước, rồi hãy bỏ lượt chưa lưu.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Lease bỏ lượt đã mất hiệu lực.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      const envelope = await this.store.recover();
      assertLease();
      if (!envelope) throw new ZeroLayerError_ACU('carrier-unavailable', 'Không có lượt Tầng 0 nào để bỏ.');
      const saved = await this.store.commit({ type: 'abandon-turn', turnId, attemptId }, envelope.revision);
      assertLease();
      return saved;
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 分支操作只修改 carrier；保存未知时不能重试或重新生成正文。 */
  async changeBranch(command: ZeroLayerBranchCommand_ACU): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Hãy dừng hoặc khôi phục tác vụ đang chạy trước, rồi hãy thao tác nhánh logic.');
    const frozen = structuredClone(command);
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Lease thao tác nhánh đã mất hiệu lực.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      assertLease();
      let current = await this.store.read();
      assertLease();
      if (!current?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      current = await synchronizeZeroLayerCheckpoints_ACU(this.store, current, controller.signal, assertLease);
      assertLease();
      const saved = await this.store.commit(frozen, current.revision);
      assertLease();
      const confirmed = await this.store.read();
      assertLease();
      if (!confirmed || getTableDataFingerprint_ACU(confirmed) !== getTableDataFingerprint_ACU(saved)) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Dữ liệu đọc lại sau khi lưu nhánh không nhất quán, cấm tiếp tục.');
      }
      return confirmed;
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 退出只保存所选状态；不启动生成，也不改写原逻辑身份。 */
  async exitToOrdinary(selection: ZeroLayerExitSelection_ACU): Promise<ZeroLayerEnvelope_ACU> {
    const frozen = structuredClone(selection);
    return this.withExitLease(assertLease => this.store.exitToOrdinary(frozen, assertLease));
  }

  async recoverExit(): Promise<ZeroLayerEnvelope_ACU> {
    return this.withExitLease(assertLease => this.store.recoverExit(assertLease));
  }

  private async withExitLease(
    work: (assertLease: () => void) => Promise<ZeroLayerEnvelope_ACU>,
  ): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Hãy dừng tác vụ đang chạy trước, rồi hãy thoát hoặc khôi phục thoát.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Lease thao tác thoát đã mất hiệu lực; ý định đã lưu phải được khôi phục rõ ràng.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      assertLease();
      const saved = await work(assertLease);
      assertLease();
      return saved;
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 聊天级启用必须先确认三类首基线；普通初始化和未知保存恢复不混用。 */
  async setEnabled(enabled: boolean, apiPresetName?: string): Promise<ZeroLayerEnvelope_ACU> {
    return this.configureBridge({ enabled, apiPresetName });
  }

  /** 仅显式回读并续接已保存迁移；不自动启用，不发送任何模型请求。 */
  async recoverBridge(): Promise<ZeroLayerEnvelope_ACU> {
    return this.configureBridge({ recover: true });
  }

  private async configureBridge(options: { enabled?: boolean; apiPresetName?: string; recover?: boolean }): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Đang có tác vụ Tầng 0 chạy.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Việc bật Tầng 0 hoặc khôi phục cầu nối đã mất hiệu lực.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      assertLease();
      // 启停不能把保存未知当成一次自动恢复；只有显式 recover 入口解除该门禁。
      let envelope = options.recover ? await this.store.recover() : await this.store.readPersisted();
      assertLease();
      if (!envelope) {
        if (options.enabled !== true || !options.apiPresetName?.trim()) {
          throw new ZeroLayerError_ACU('carrier-unavailable', 'Bản lưu Tầng 0 chưa được khởi tạo, lần bật đầu tiên cần preset API cơ sở dữ liệu.');
        }
        envelope = await this.store.commit({ type: 'initialize', apiPresetName: options.apiPresetName }, null);
        assertLease();
      }
      if (options.enabled === true || options.recover) {
        envelope = await synchronizeZeroLayerBridge_ACU(this.store, envelope, context, controller.signal, assertLease);
        assertLease();
      }
      if (options.enabled !== undefined && (options.enabled === false
        || envelope.enabled !== options.enabled
        || options.apiPresetName !== undefined && envelope.apiPresetName !== options.apiPresetName)) {
        envelope = await this.store.commit({ type: 'set-enabled', enabled: options.enabled,
          ...(options.apiPresetName === undefined ? {} : { apiPresetName: options.apiPresetName }) }, envelope.revision);
        assertLease();
      }
      const confirmed = await this.store.read();
      assertLease();
      if (!confirmed || getTableDataFingerprint_ACU(confirmed) !== getTableDataFingerprint_ACU(envelope)) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Vật mang đã thay đổi sau khi bật hoặc khôi phục Tầng 0.');
      }
      return confirmed;
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  /** 显式恢复 checkpoint 阶段；不规划、不调用模型、不认领宿主请求。 */
  async recoverCheckpoints(): Promise<ZeroLayerEnvelope_ACU> {
    if (this.hasActiveTurn()) throw new ZeroLayerError_ACU('pending-turn', 'Đang có tác vụ Tầng 0 chạy.');
    const context = captureZeroLayerCarrier_ACU();
    const epoch = this.epoch;
    const controller = new AbortController();
    this.recoveryController = controller;
    this.recoveryContext = context;
    const assertLease = () => {
      if (epoch !== this.epoch || this.recoveryController !== controller || controller.signal.aborted) {
        throw new ZeroLayerError_ACU('scope-changed', 'Khôi phục checkpoint đã mất hiệu lực hoặc bị hủy.');
      }
      assertZeroLayerCarrier_ACU(context);
    };
    try {
      const envelope = await this.store.recover();
      assertLease();
      if (!envelope?.enabled) throw new ZeroLayerError_ACU('mode-disabled', 'Chế độ Tầng 0 chưa được bật.');
      return await synchronizeZeroLayerCheckpoints_ACU(this.store, envelope, controller.signal, assertLease);
    } finally {
      if (this.recoveryController === controller) {
        this.recoveryController = null;
        this.recoveryContext = null;
      }
    }
  }

  private async settleAndPublish(
    envelope: ZeroLayerEnvelope_ACU, turnId: string, attemptId: string,
    signal: AbortSignal, assertLease: () => void,
  ): Promise<ZeroLayerEnvelope_ACU> {
    const assertCurrent = (current: ZeroLayerEnvelope_ACU | null): ZeroLayerEnvelope_ACU => {
      assertLease();
      if (signal.aborted) throw new ZeroLayerError_ACU('scope-changed', 'Quyết toán đã bị hủy.');
      if (!current || !current.enabled || current.sessionId !== envelope.sessionId
        || current.activeBranchId !== envelope.activeBranchId) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Phiên quyết toán bù hoặc nhánh đang hoạt động đã thay đổi.');
      }
      const turn = current.turns.find(item => item.turnId === turnId && item.attemptId === attemptId);
      if (!turn || turn.branchId !== current.activeBranchId) {
        throw new ZeroLayerError_ACU('revision-conflict', 'Lượt quyết toán bù hoặc danh tính lần thử không khớp.');
      }
      if (!['response-durable', 'effects-durable', 'published'].includes(turn.phase)) {
        throw new ZeroLayerError_ACU('invalid-transition', 'Lượt chưa có phản hồi đầy đủ đã lưu, không thể quyết toán bù.');
      }
      return current;
    };
    let current = assertCurrent(envelope);
    let turn = current.turns.find(item => item.turnId === turnId)!;
    if (turn.phase === 'response-durable') {
      if (!this.settleResponse) throw new ZeroLayerError_ACU('effects-pending', 'Bộ chuyển đổi quyết toán Tầng 0 chưa sẵn sàng.');
      await this.settleResponse(structuredClone(current), turnId, attemptId, signal);
      current = assertCurrent(await this.store.read());
      turn = current.turns.find(item => item.turnId === turnId)!;
      if (turn.phase === 'response-durable') {
        if (!turn.requiredEffects.every(kind => turn.effectReceipts.some(
          receipt => receipt.kind === kind && (receipt.status === 'durable'
            || kind === 'simulation' && receipt.status === 'skipped-by-config'),
        ))) {
          throw new ZeroLayerError_ACU('effects-pending', 'Hiệu ứng bắt buộc chưa có biên nhận lưu bền, cấm phát hành.');
        }
        current = assertCurrent(await this.store.commit({
          type: 'transition-turn', turnId, attemptId, phase: 'effects-durable',
        }, current.revision));
        turn = current.turns.find(item => item.turnId === turnId)!;
      }
    }
    if (turn.phase === 'effects-durable') {
      current = assertCurrent(await this.store.commit({
        type: 'transition-turn', turnId, attemptId, phase: 'published',
      }, current.revision));
    }
    return assertCurrent(await synchronizeZeroLayerCheckpoints_ACU(this.store, current, signal, assertLease));
  }

  cancel(): void {
    // preparation 的等待窗口同样撤销，不能在停止后新建活动请求。
    this.epoch += 1;
    this.active?.controller.abort();
    if (this.active) this.preview(this.active, null);
    this.captureLease?.controller.abort();
    this.recoveryController?.abort();
  }

  invalidate(): void {
    this.epoch += 1;
    this.cancel();
    this.active = null;
    this.captureLease = null;
    this.recoveryContext = null;
  }

  /** 仅临时展示；终止通知保留原身份，不能触发保存或把候选当 published。 */
  private preview(active: ActiveTurn_ACU, body: string | null): void {
    if (body !== null) {
      if (!this.isCurrent(active) || active.responseSaved) return;
      active.previewOpen = true;
    } else {
      if (!active.previewOpen) return;
      active.previewOpen = false;
    }
    notifyZeroLayerViewPreview_ACU({
      sessionId: active.envelope.sessionId, branchId: active.envelope.activeBranchId,
      carrierId: active.envelope.carrierId, carrierSwipeId: active.envelope.carrierSwipeId,
      turnId: active.turnId, attemptId: active.attemptId, revision: active.envelope.revision,
      sequence: ++active.previewSequence, body,
    });
  }

  private async failActive(active: ActiveTurn_ACU, error: unknown): Promise<void> {
    this.preview(active, null);
    if (active.responseSaved || this.active !== active) return;
    // 保存未知及作用域失效不追加写入；恢复时从权威 snapshot 决定后续。
    if (error instanceof ZeroLayerError_ACU && (['persist-unknown', 'source-changed'].includes(error.code)
      || (error.code === 'scope-changed' && !active.controller.signal.aborted))) return;
    assertZeroLayerCarrier_ACU(active.context);
    const turn = active.envelope.turns.find(item => item.turnId === active.turnId)!;
    if (!['prepared', 'dispatching'].includes(turn.phase)) return;
    const phase = active.dispatchStarted ? 'delivery-unknown' : active.controller.signal.aborted ? 'cancelled' : 'failed';
    await this.transition(active, phase, { errorCode: phase === 'delivery-unknown' ? 'delivery-unknown' : 'generation-failed' });
  }

  private async transition(
    active: ActiveTurn_ACU,
    phase: import('./model').ZeroLayerTurnPhase_ACU,
    changes?: Pick<Partial<import('./model').ZeroLayerTurn_ACU>, 'body' | 'errorCode'>,
  ): Promise<void> {
    assertZeroLayerCarrier_ACU(active.context);
    active.envelope = await this.store.commit({ type: 'transition-turn', turnId: active.turnId,
      attemptId: active.attemptId, phase, changes }, active.envelope.revision);
  }

  private isCaptureCurrent(capture: ConcurrentCapture_ACU): boolean {
    try { this.assertCaptureCurrent(capture); return true; } catch { return false; }
  }

  private assertCaptureCurrent(capture: ConcurrentCapture_ACU): void {
    if (this.captureLease !== capture || capture.controller.signal.aborted) {
      throw new ZeroLayerError_ACU('scope-changed', 'Hợp đồng thuê bắt đồng thời đã bị hủy hoặc mất hiệu lực.');
    }
    assertZeroLayerCarrier_ACU(capture.context);
    const current = readZeroLayerCarrier_ACU(capture.context);
    if (current?.sessionId !== capture.envelope.sessionId
      || current.activeBranchId !== capture.envelope.activeBranchId || !current.enabled) {
      throw new ZeroLayerError_ACU('revision-conflict', 'Phiên hoặc nhánh hoạt động đã thay đổi trong lúc bắt đồng thời.');
    }
  }

  private isCurrent(active: ActiveTurn_ACU): boolean {
    try { this.assertCurrent(active); return true; } catch { return false; }
  }

  private assertCurrent(active: ActiveTurn_ACU): void {
    if (this.active !== active || active.controller.signal.aborted) throw new ZeroLayerError_ACU('scope-changed', 'Lease của lượt này đã bị hủy hoặc mất hiệu lực.');
    assertZeroLayerCarrier_ACU(active.context);
    const current = readZeroLayerCarrier_ACU(active.context);
    if (current?.sessionId !== active.envelope.sessionId || current.revision !== active.envelope.revision
      || current.activeBranchId !== active.envelope.activeBranchId || !current.enabled) {
      throw new ZeroLayerError_ACU('revision-conflict', 'Phiên hoặc revision của lượt này đã thay đổi.');
    }
  }
}
