import { computed, ref, type ComputedRef, type Ref } from 'vue';
import {
  settings_ACU,
  abortAllActiveRequests_ACU,
  _set_isAutoUpdatingCard_ACU,
  _set_manualExtraHint_ACU,
  _set_wasStoppedByUser_ACU,
  getCurrentIsolationKey_ACU,
} from '../../service/runtime/state-manager';
import { getChatArray_ACU } from '../../service/chat/chat-service';
import { saveSettings_ACU } from '../../service/settings/settings-service';
import {
  getCurrentTableDisplayData_ACU,
  getCurrentWorldbookConfig_ACU,
  hasRuntimeTableData_ACU,
} from '../../service/settings/settings-readers';
import { isVectorPipelineEnabledForCurrentChat_ACU } from '../../service/fill-mode/fill-mode-gate';

import { getSortedSheetKeys_ACU } from '../../service/template/chat-scope';
import { collectV2CheckpointFloorsFromChat_ACU } from '../../service/table/table-history';
import {
  executeCardUpdateCore_ACU,
  orchestrateManualCatchUp_ACU,
  orchestrateManualUpdate_ACU,
  prepareManualCatchUpPlan_ACU,
  processUpdatesBatch_ACU,
  type BatchUpdateProgressContext,
  type CardUpdateProgressEvent,
} from '../../service/table/update-orchestrator';
import { resolveManualUpdateBatchSize_ACU, resolveManualUpdateContextDepth_ACU } from '../../service/table/manual-update-settings';
import { refreshMergedDataAndNotify_ACU } from '../../service/worldbook/pipeline';
import { getCurrentCharPrimaryLorebook_ACU } from '../../service/worldbook/worldbook-service';
import { topLevelWindow_ACU } from '../../shared/env';
import { getNoticeHubSnapshot_ACU } from '../../shared/notice-hub';
import { logError_ACU } from '../../shared/utils';
import { formatErrorDetail, formatManualUpdateDiagnosticMessage } from '../copy/error-enum-labels';
import { useDialogStore } from '../stores/dialog-store';
import { useToastStore } from '../stores/toast-store';

type MessageKind = 'info' | 'success' | 'warning' | 'error';

/** 气泡与桌宠里显示的功能名。 */
const MANUAL_UPDATE_TASK_FEATURE = 'Điền bảng thủ công';
const CATCH_UP_TASK_FEATURE = 'Bắt kịp thủ công';

/** 宿主世界书 API 挂起时确认弹窗不能被无限期拖住，超过该时长即降级为提示文案。 */
const INJECTION_TARGET_RESOLVE_TIMEOUT_MS = 1500;
const RESOLVE_TIMEOUT: unique symbol = Symbol('injection-target-resolve-timeout');

/**
 * 确认弹窗用的世界书注入目标描述：大规模历史回填会一次生成上百条 TavernDB 条目，
 * 用户必须在确认前看到它们将写入哪本世界书（默认是角色卡绑定的主世界书，而不是
 * 用户新建的外挂数据库世界书）。解析失败或超时不阻断确认流程，只降级为提示文案。
 */
async function describeInjectionTargetForConfirm(): Promise<string> {
  const target = String(getCurrentWorldbookConfig_ACU()?.injectionTarget || '').trim() || 'character';
  if (target !== 'character') return target;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  try {
    const primary = await Promise.race<string | null | typeof RESOLVE_TIMEOUT>([
      getCurrentCharPrimaryLorebook_ACU(),
      new Promise<typeof RESOLVE_TIMEOUT>(resolve => {
        timeoutHandle = setTimeout(() => resolve(RESOLVE_TIMEOUT), INJECTION_TARGET_RESOLVE_TIMEOUT_MS);
      }),
    ]);
    if (primary === RESOLVE_TIMEOUT) return 'Thẻ nhân vật gắn sổ thế giới (hết thời gian phân tích sổ thế giới chính)';
    return primary ? `Thẻ nhân vật gắn sổ thế giới · ${primary}` : 'Thẻ nhân vật gắn sổ thế giới (chưa phân tích được sổ thế giới chính)';
  } catch {
    return 'Thẻ nhân vật gắn sổ thế giới (chưa phân tích được sổ thế giới chính)';
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
  }
}

export interface ManualUpdateState {
  selectedManualTableKeys: Ref<string[]>;
  manualContextDepth: Ref<number>;
  manualBatchSize: Ref<number>;
  manualExtraHint: Ref<string>;
  manualUpdateBusy: Ref<boolean>;
  catchUpBusy: Ref<boolean>;
  sheetKeys: ComputedRef<string[]>;
  sheetNames: ComputedRef<Record<string, string>>;
  /** runtime 是否已持有真实表格数据；false（如 purge 后）时展示层仅展示模板，选择器应禁用 */
  runtimeReady: ComputedRef<boolean>;
  selectedSheetSummary: ComputedRef<string>;
  checkpointFloorsLabel: ComputedRef<string>;
  manualRefillRangeLabel: ComputedRef<string>;
  checkpointRiskMessage: ComputedRef<string>;
  vectorIndexWarning: ComputedRef<boolean>;
  refresh: () => void;
  setManualContextDepth: (value: number | string) => void;
  setManualBatchSize: (value: number | string) => void;
  setManualSelectedKeys: (keys: string[]) => void;
  selectAllManualTables: () => void;
  selectNoManualTables: () => void;
  runManualUpdate: () => Promise<void>;
  runManualCatchUp: () => Promise<void>;
}

function currentSheetKeys(): string[] {
  try {
    return getSortedSheetKeys_ACU(getCurrentTableDisplayData_ACU() || {});
  } catch {
    return [];
  }
}

/**
 * 执行用表键：仅 runtime 真实表。
 * runtime 未就绪（purge 后为 null / 空）时返回 []，避免把模板表
 * 当作可执行数据传给 orchestrator。
 */
function runtimeExecutionSheetKeys(): string[] {
  if (!hasRuntimeTableData_ACU()) return [];
  try {
    return getSortedSheetKeys_ACU(getCurrentTableDisplayData_ACU() || {});
  } catch {
    return [];
  }
}

/**
 * TOCTOU 执行边界校验：确认后重新读取 runtime，
 * 要求当前 runtime 表集合与确认前快照完全一致，且快照目标仍全部有效。
 * 任一变化（purge、表删除、新增表、外部直接写 Ref 篡改选择）都会 fail-closed 阻断，
 * 避免在确认文案与最终执行目标不一致的情况下继续破坏性操作。
 */
function runtimeTargetsStillMatch(snapshotKeys: string[], requestedKeys: string[]): boolean {
  if (!requestedKeys.length || !hasRuntimeTableData_ACU()) return false;
  const currentKeys = runtimeExecutionSheetKeys();
  if (currentKeys.length !== snapshotKeys.length) return false;
  const snapshotSet = new Set(snapshotKeys);
  if (!currentKeys.every((key) => snapshotSet.has(key))) return false;
  return requestedKeys.every((key) => snapshotSet.has(key));
}

function resolveManualSelection(keys: string[]): string[] {
  if (!keys.length) return [];
  const saved = Array.isArray(settings_ACU.manualSelectedTables) ? settings_ACU.manualSelectedTables : [];
  if (settings_ACU.hasManualSelection !== true) return keys.slice();
  const valid = new Set(keys);
  return saved.filter((key: string) => valid.has(key));
}

function saveManualSelection(keys: string[]): void {
  // runtime 未就绪（如 purge 后）时禁止写入手动选表配置：
  // 此时展示的是模板表，若把空选择写回会永久覆盖用户原有选表偏好
  // （hasManualSelection=true + manualSelectedTables=[]），待 runtime 恢复后
  // resolveManualSelection 会错误地继续返回空数组。必须 fail-closed 保持原状态。
  if (!hasRuntimeTableData_ACU()) return;
  const valid = new Set(runtimeExecutionSheetKeys());
  settings_ACU.manualSelectedTables = keys.filter(key => valid.has(key));
  settings_ACU.hasManualSelection = true;
  saveSettings_ACU();
}

function normalizeNonNegativeInteger(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.floor(n);
}

// 手动面板的层数/分批参数由 service 层统一解析：手动更新与一键追平都读同一处，
// 不再在 UI 侧临时改写自动填表的全局设置来“桥接”。
const resolveManualContextDepth = resolveManualUpdateContextDepth_ACU;
const resolveManualBatchSize = resolveManualUpdateBatchSize_ACU;

interface ManualRefillRangeSummary {
  indices: number[];
  startAiFloor: number;
  endAiFloor: number;
}

function resolveManualRefillRangeSummary_ACU(manualDepth: number): ManualRefillRangeSummary | null {
  const chat = getChatArray_ACU();
  if (!Array.isArray(chat) || chat.length === 0) return null;
  const aiItems = chat
    .map((msg: any, index: number) => (msg && !msg.is_user ? { index, aiFloor: 0 } : null))
    .filter((item): item is { index: number; aiFloor: number } => item !== null);
  aiItems.forEach((item, idx) => { item.aiFloor = idx + 1; });
  const skip = normalizeNonNegativeInteger(settings_ACU.skipUpdateFloors, 0);
  const effectiveAiItems = skip > 0 ? aiItems.slice(0, -skip) : aiItems.slice();
  const contextItems = manualDepth > 0 ? effectiveAiItems.slice(-manualDepth) : effectiveAiItems;
  if (!contextItems.length) return null;
  return {
    indices: contextItems.map(item => item.index),
    startAiFloor: contextItems[0].aiFloor,
    endAiFloor: contextItems[contextItems.length - 1].aiFloor,
  };
}

function formatAiFloorRange_ACU(startAiFloor: number, endAiFloor: number): string {
  return startAiFloor === endAiFloor
    ? `phản hồi AI thứ ${startAiFloor}`
    : `phản hồi AI thứ ${startAiFloor}~${endAiFloor}`;
}

function progressLabel(event: CardUpdateProgressEvent): string {
  const prefix = event.currentBatch && event.totalBatches
    ? `Đợt ${event.currentBatch}/${event.totalBatches} · `
    : '';
  if (event.message && event.phase !== 'retry' && event.phase !== 'error') {
    return `${prefix}${normalizeManualProgressMessage(event.message)}`;
  }
  switch (event.phase) {
    case 'preparing': return `${prefix} Chuẩn bị ngữ cảnh`;
    case 'calling_ai': return `${prefix}Gọi AI${event.attempt ? ` (lần thử ${event.attempt}/${event.maxRetries || '?'})` : ''}`;
    case 'parsing': return `${prefix} Phân tích kết quả điền bảng`;
    case 'saving': return `${prefix} Lưu dữ liệu bảng`;
    case 'retry': return `${prefix} Đang thử lại ${event.message ? `:${event.message}` : ''}`;
    case 'complete': return `${prefix} Hoàn tất`;
    case 'chunk_done': return `${prefix} Hoàn tất phân khối`;
    case 'error': return `${prefix} Gặp lỗi ${event.message ? `:${event.message}` : ''}`;
    default: return prefix || 'Đang xử lý';
  }
}

function normalizeManualProgressMessage(message: string): string {
  return message
    .split(' AI 响应').join('kết quả điền bảng thủ công')
    .split('AI 响应').join('kết quả điền bảng thủ công');
}

export function useManualUpdate(): ManualUpdateState {
  const dialogStore = useDialogStore();
  const toast = useToastStore();
  const selectedManualTableKeys = ref<string[]>(resolveManualSelection(runtimeExecutionSheetKeys()));
  const manualContextDepth = ref(resolveManualContextDepth());
  const manualBatchSize = ref(resolveManualBatchSize());
  const manualExtraHint = ref('');
  const manualUpdateBusy = ref(false);
  const catchUpBusy = ref(false);
  const refreshTick = ref(0);
  let progressToastId: string | null = null;
  let abortRequested = false;
  let catchUpAbortController: AbortController | null = null;

  function progressToastOptions(onAbort: () => void = requestAbort) {
    const isCatchUp = onAbort === requestCatchUpAbort;
    const abortDisabled = isCatchUp
      ? catchUpAbortController?.signal.aborted === true
      : abortRequested;
    return {
      durationMs: 0,
      muteable: false,
      dismissible: false,
      feature: isCatchUp ? CATCH_UP_TASK_FEATURE : MANUAL_UPDATE_TASK_FEATURE,
      action: abortDisabled
        ? undefined
        : {
            label: 'Dừng',
            variant: 'danger' as const,
            dismissOnClick: false,
            onClick: onAbort,
          },
    };
  }

  function notifyProgress(text: string, onAbort: () => void = requestAbort): void {
    if (progressToastId && toast.update(progressToastId, 'info', text, progressToastOptions(onAbort))) {
      return;
    }
    progressToastId = toast.info(text, progressToastOptions(onAbort));
  }

  function finishToast(kind: MessageKind, text: string, code?: string): void {
    const options = code ? { muteable: false as const, code } : { muteable: false as const };
    if (progressToastId) {
      if (toast.update(progressToastId, kind, text, options)) {
        progressToastId = null;
        return;
      }
      progressToastId = null;
    }
    toast[kind](text, options);
  }

  function requestAbort(): void {
    if (abortRequested) return;
    abortRequested = true;
    _set_wasStoppedByUser_ACU(true);
    abortAllActiveRequests_ACU();
    _set_isAutoUpdatingCard_ACU(false);
    // 终止后改为一次性提示：常驻任务只能等编排器返回才关闭，收尾慢或卡住时气泡会一直停留。
    // 最终结果由 finishToast 另发；manualUpdateBusy 仍保持到编排器真正返回。
    const text = 'Đã dừng điền bảng thủ công, đang dừng tác vụ hiện tại và các đợt tiếp theo...';
    const options = { muteable: false };
    if (progressToastId && toast.update(progressToastId, 'warning', text, options)) {
      progressToastId = null;
      return;
    }
    progressToastId = null;
    toast.warning(text, options);
  }

  function requestCatchUpAbort(): void {
    if (!catchUpAbortController || catchUpAbortController.signal.aborted) return;
    catchUpAbortController.abort();
    const text = 'Đã dừng bắt kịp, đang lưu phần đã ghi…';
    const options = { durationMs: 0, muteable: false, dismissible: false, feature: CATCH_UP_TASK_FEATURE };
    if (progressToastId) {
      toast.update(progressToastId, 'warning', text, options);
    } else {
      toast.warning(text, options);
    }
  }

  const sheetKeys = computed(() => {
    void refreshTick.value;
    return currentSheetKeys();
  });

  /** runtime 就绪判据：仅真实表存在时选择器才允许交互 */
  const runtimeReady = computed<boolean>(() => {
    void refreshTick.value;
    return hasRuntimeTableData_ACU();
  });

  const sheetNames = computed<Record<string, string>>(() => {
    const displayData = getCurrentTableDisplayData_ACU() || {};
    const names: Record<string, string> = {};
    for (const key of sheetKeys.value) {
      names[key] = String(displayData[key]?.name || key);
    }
    return names;
  });

  const selectedSheetSummary = computed<string>(() => {
    const keys = selectedManualTableKeys.value;
    if (!keys.length) return 'Chưa chọn bảng';
    const names = sheetNames.value;
    return keys
      .map(key => `${names[key] || key} (${key})`)
      .join(', ');
  });

  const checkpointFloors = computed(() => {
    void refreshTick.value;
    try {
      return collectV2CheckpointFloorsFromChat_ACU(getChatArray_ACU(), getCurrentIsolationKey_ACU());
    } catch {
      return [];
    }
  });

  function formatCheckpointReasonLabel(reason?: string): string {
    switch (reason) {
      case 'init':
        return 'Ban đầu';
      case 'migration':
        return 'Di chuyển';
      case 'compaction':
        return 'Tự sắp xếp';
      case 'manual':
        return 'Thủ công';
      case 'periodic':
        return 'Định kỳ';
      default:
        return 'Bản ghi cũ';
    }
  }

  const checkpointFloorsLabel = computed<string>(() => {
    const checkpoints = checkpointFloors.value;
    return checkpoints.length > 0
      ? checkpoints
        .map(item => `Phản hồi AI thứ ${item.aiFloor} (${formatCheckpointReasonLabel(item.reason)})`)
        .join(', ')
      : 'Chưa ghi tiến độ lần nào';
  });

  const manualRefillRange = computed<ManualRefillRangeSummary | null>(() => {
    void refreshTick.value;
    try {
      return resolveManualRefillRangeSummary_ACU(manualContextDepth.value);
    } catch {
      return null;
    }
  });

  const manualRefillRangeLabel = computed<string>(() => {
    const range = manualRefillRange.value;
    return range
      ? formatAiFloorRange_ACU(range.startAiFloor, range.endAiFloor)
      : 'Chưa có phản hồi AI nào để điền lại';
  });

  const checkpointRiskMessage = computed<string>(() => {
    const checkpoints = checkpointFloors.value;
    const range = manualRefillRange.value;
    if (checkpoints.length === 0 || !range) return '';
    const checkpointIndexSet = new Set(range.indices);
    const coveredCheckpoints = checkpoints.filter(item => checkpointIndexSet.has(item.messageIndex));
    if (coveredCheckpoints.length !== checkpoints.length) return '';
    const coveredFloors = coveredCheckpoints.map(item => `Phản hồi AI thứ ${item.aiFloor}`).join(', ');
    return `Nguy hiểm: lần điền lại này sẽ ghi đè toàn bộ tiến độ đã lưu trong cuộc trò chuyện hiện tại (${coveredFloors}). Hệ thống sẽ kiểm tra an toàn trước; nếu xác nhận thiếu bản lưu trước điểm bắt đầu điền lại, sẽ hỏi riêng bạn có thay nền dữ liệu của các bảng này không.`;
  });

  /** 本次重填范围是否会覆盖（删除并重建）任一 full checkpoint；不覆盖时静默执行。 */
  const refillRangeCoversCheckpoint = computed<boolean>(() => {
    const range = manualRefillRange.value;
    if (!range) return false;
    const rangeIndexSet = new Set(range.indices);
    return checkpointFloors.value.some(item => rangeIndexSet.has(item.messageIndex));
  });

  const vectorIndexWarning = computed<boolean>(() => {
    void refreshTick.value;
    try {
      return isVectorPipelineEnabledForCurrentChat_ACU();
    } catch {
      return false;
    }
  });

  function refresh(): void {
    selectedManualTableKeys.value = resolveManualSelection(runtimeExecutionSheetKeys());
    manualContextDepth.value = resolveManualContextDepth();
    manualBatchSize.value = resolveManualBatchSize();
    refreshTick.value++;
  }

  function setManualContextDepth(value: number | string): void {
    const normalized = normalizeNonNegativeInteger(value, manualContextDepth.value);
    manualContextDepth.value = normalized;
    settings_ACU.manualUpdateContextDepth = normalized;
    saveSettings_ACU();
  }

  function setManualBatchSize(value: number | string): void {
    const normalized = normalizePositiveInteger(value, manualBatchSize.value);
    manualBatchSize.value = normalized;
    settings_ACU.manualUpdateBatchSize = normalized;
    saveSettings_ACU();
  }

  function setManualSelectedKeys(keys: string[]): void {
    const valid = new Set(runtimeExecutionSheetKeys());
    selectedManualTableKeys.value = keys.filter((key) => valid.has(key));
    saveManualSelection(selectedManualTableKeys.value);
    refreshTick.value++;
  }

  function selectAllManualTables(): void {
    setManualSelectedKeys(runtimeExecutionSheetKeys());
  }

  function selectNoManualTables(): void {
    setManualSelectedKeys([]);
  }

  async function runManualUpdate(): Promise<void> {
    if (manualUpdateBusy.value || catchUpBusy.value) return;
    // 空选择优先于 runtime 状态判断：保持原有提示，避免误报“运行时未就绪”。
    if (!selectedManualTableKeys.value.length) {
      toast.warning('Chưa chọn bảng cần điền bảng thủ công.');
      return;
    }
    // 执行边界校验（确认前）：selected keys 必须仍是当前 runtime 真实表。
    // 展示层可回退模板，但破坏性重填绝不允许把模板表当作执行目标；
    // 也防止任何外部直接写 Ref 绕过 setter 隔离后仍被这里放行。
    // 在弹确认框前建立不可变快照：确认文案与最终执行目标必须来自同一快照。
    const requestedTargetKeys = selectedManualTableKeys.value.slice();
    const snapshotRuntimeKeys = runtimeExecutionSheetKeys();
    const runtimeKeys = new Set(snapshotRuntimeKeys);
    const validTargetKeys = requestedTargetKeys.filter((key) => runtimeKeys.has(key));
    if (!snapshotRuntimeKeys.length || validTargetKeys.length !== requestedTargetKeys.length) {
      toast.warning('Runtime bảng hiện chưa sẵn sàng, không thể điền bảng thủ công.');
      return;
    }

    manualUpdateBusy.value = true;
    try {
      if (refillRangeCoversCheckpoint.value) {
      const injectionTargetLabel = await describeInjectionTargetForConfirm();
      const confirmed = await dialogStore.confirm({
        title: 'Thực hiện điền bảng thủ công',
        message: `Sắp chạy điền bảng thủ công.\n\nVị trí bản lưu đầy đủ: ${checkpointFloorsLabel.value}\nPhạm vi điền lại lần này: ${manualRefillRangeLabel.value}\nBảng đã chọn: ${selectedSheetSummary.value}\nĐích chèn sổ thế giới: ${injectionTargetLabel} (kết quả điền bảng sẽ ghi vào mục TavernDB của sổ thế giới này)\n\nThao tác rủi ro cao: hệ thống sẽ xóa checkpoint và nhật ký tăng thêm V2 của các bảng đã chọn trong phạm vi điền lại trước, rồi lấy trạng thái sau khi dọn làm nền để điền lại, cuối cùng ghi checkpoint đơn bảng mới.\nNếu checkpoint bị xóa là nền dữ liệu duy nhất của các bảng này, dữ liệu bảng ở các tầng trước sẽ không thể khôi phục.\n\nCheckpoint ngoài phạm vi, dữ liệu bảng của lịch sử trò chuyện ngoài phạm vi và các bảng không chọn sẽ không bị xóa. Nếu thất bại hoặc dừng trước khi lô kết quả đầu tiên được ghi xuống, dữ liệu bảng trước khi dọn sẽ tự khôi phục. Khi đã có lô cam kết thành công, thất bại sẽ không hoàn tác việc dọn: các lô đã cam kết được giữ lại, runtime sẽ căn lại theo kết quả đã cam kết trong lịch sử trò chuyện.`,
        dangerMessage: checkpointRiskMessage.value || undefined,
        confirmLabel: 'Xác nhận và tiếp tục',
        cancelLabel: 'Hủy',
        confirmVariant: 'danger',
      });
      if (!confirmed) return;
      }
      // 兼容沿用 clearBeforeUpdate 参数名；service 层实际执行事务式重填，不会预清空聊天记录。
      const clearBeforeUpdate = true;
      // 确认后 TOCTOU 复检：确认期间 runtime 可能被 purge/表删除/新增表改变。
      // 若当前 runtime 表集合与确认前快照不一致，或目标已失效，必须 fail-closed 阻断，
      // 不得静默缩减/替换执行目标后继续破坏性重填。
      if (!runtimeTargetsStillMatch(snapshotRuntimeKeys, requestedTargetKeys)) {
        toast.warning('Runtime bảng đã thay đổi trong lúc xác nhận, đã hủy lần điền bảng thủ công này, vui lòng xác nhận rồi thử lại.');
        return;
      }
      const targetManualTableKeys = requestedTargetKeys.slice();

      progressToastId = null;
      abortRequested = false;
      _set_wasStoppedByUser_ACU(false);
      notifyProgress('Bắt đầu điền bảng thủ công.');
      const extra = manualExtraHint.value.trim();
      if (extra) _set_manualExtraHint_ACU(`Sau đây là yêu cầu điền bảng bổ sung của người dùng, hãy tuân thủ nghiêm ngặt:\n${extra}`);
      const handleProgress = (event: CardUpdateProgressEvent) => {
        // 终止后迟到的进度事件不得重建常驻气泡；结果仍由 finishToast 汇报。
        if (!abortRequested) notifyProgress(progressLabel(event));
        if (event.phase === 'complete') {
          try { (topLevelWindow_ACU as any).AutoCardUpdaterAPI?._notifyTableUpdate?.(); } catch (_) {}
          refreshTick.value++;
        }
      };

      const runProcessBatch = (indices: number[], mode: string, options: any) =>
        processUpdatesBatch_ACU(indices, mode, options, (
          messagesToUse: any[],
          saveTargetIndex: number,
          updateMode: string,
          isSilentMode: boolean,
          targetSheetKeys: string[] | null,
          requestOptions: Record<string, any> | null,
          progressContext: BatchUpdateProgressContext,
          abortController?: AbortController,
        ) => executeCardUpdateCore_ACU(
          messagesToUse,
          saveTargetIndex,
          false,
          updateMode,
          isSilentMode,
          targetSheetKeys,
          requestOptions,
          abortController ?? new AbortController(),
          progressContext,
          handleProgress,
        ));

      const result = await orchestrateManualUpdate_ACU(
        targetManualTableKeys,
        runProcessBatch,
        async () => { await refreshMergedDataAndNotify_ACU(); },
        {
          clearBeforeUpdate,
          onProgress: handleProgress,
          // 把确认前快照传给 service 层：orchestrator 在破坏性清理前会再次校验 runtime。
          executionSnapshot: { sheetKeys: snapshotRuntimeKeys },
        },
      );
      finishToast(
        result.success ? (result.checkpointWarning || result.postCommitWarnings?.length ? 'warning' : 'success') : (abortRequested || result.error?.includes('Dừng') ? 'warning' : 'error'),
        result.success
          ? `${result.autoMergeTriggered
              ? `Điền bảng thủ công hoàn tất; tự động gộp tóm tắt ${result.autoMergeSuccess ? 'đã hoàn tất' : 'chưa hoàn tất'}.`
              : 'Điền bảng thủ công hoàn tất.'}${result.checkpointWarning
                ? ` Nhưng việc tạo checkpoint ranh giới lưu giữ của tầng AI thất bại: ${result.checkpointWarning}`
                : ''}${result.postCommitWarnings?.length
                  ? `\n${[...new Set(result.postCommitWarnings.map(warning => warning.message))].join('\n')}`
                  : ''}`
          : (abortRequested
              ? 'Tác vụ điền bảng thủ công đã bị người dùng dừng.'
              : (result.diagnosticCode
                  ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Điền bảng thủ công thất bại')
                  : (result.error || 'Điền bảng thủ công thất bại.'))),
        result.success || abortRequested ? undefined : result.diagnosticCode,
      );
    } catch (error: any) {
      logError_ACU('[ACU-V2] runManualUpdate failed', error);
      finishToast('error', `Điền bảng thủ công gặp lỗi: ${formatErrorDetail(error)}`);
    } finally {
      manualUpdateBusy.value = false;
      refresh();
    }
  }

  async function retryCatchUpSyncOnly(): Promise<void> {
    if (manualUpdateBusy.value || catchUpBusy.value) return;
    catchUpBusy.value = true;
    try {
      if (progressToastId) {
        toast.update(progressToastId, 'info', 'Đang chỉ thử lại đồng bộ sổ thế giới, sẽ không gọi lại AI...', {
          durationMs: 0,
          muteable: false,
          dismissible: false,
        });
      }
      const result = await refreshMergedDataAndNotify_ACU();
      refresh();
      if (result.degraded) {
        showCatchUpSyncPending();
        return;
      }
      finishToast('success', 'Đồng bộ sổ thế giới đã hoàn tất; không gọi lại AI.');
    } catch (error: any) {
      showCatchUpSyncPending(error?.message || 'Đồng bộ sổ thế giới vẫn chưa hoàn tất.');
    } finally {
      catchUpBusy.value = false;
    }
  }

  function showCatchUpSyncPending(detail?: string): void {
    const text = `Dữ liệu điền bù đã được lưu, nhưng sổ thế giới chưa đồng bộ được.${detail ? ` ${detail}` : ''}`;
    const options = {
      durationMs: 0,
      muteable: false,
      dismissible: true,
      feature: CATCH_UP_TASK_FEATURE,
      // 待用户重试的常驻提示，不代表正在干活。
      busy: false,
      action: {
        label: 'Chỉ thử lại đồng bộ',
        dismissOnClick: false,
        onClick: retryCatchUpSyncOnly,
      },
    };
    if (progressToastId && toast.update(progressToastId, 'warning', text, options)) return;
    progressToastId = toast.warning(text, options);
  }

  async function runManualCatchUp(): Promise<void> {
    if (manualUpdateBusy.value || catchUpBusy.value) return;
    // 空选择优先于 runtime 状态判断：保持原有提示，避免误报“运行时未就绪”。
    if (!selectedManualTableKeys.value.length) {
      toast.warning('Vui lòng chọn bảng cần điền bù trước.');
      return;
    }
    // 执行边界校验（确认前）：追平同样绝不允许把模板表当作执行目标。
    // 弹确认框前建立不可变快照：确认文案与最终执行目标必须来自同一快照。
    const requestedTargetKeys = selectedManualTableKeys.value.slice();
    const snapshotRuntimeKeys = runtimeExecutionSheetKeys();
    const runtimeKeys = new Set(snapshotRuntimeKeys);
    const validTargetKeys = requestedTargetKeys.filter((key) => runtimeKeys.has(key));
    if (!snapshotRuntimeKeys.length || validTargetKeys.length !== requestedTargetKeys.length) {
      toast.warning('Bảng chưa sẵn sàng, tạm thời chưa thể điền bù; chờ bảng trong cuộc trò chuyện tải xong rồi thử lại.');
      return;
    }

    catchUpBusy.value = true;
    try {
      const planningResult = await prepareManualCatchUpPlan_ACU(requestedTargetKeys);
      if (!planningResult.success || !planningResult.plan) {
        finishToast('error', planningResult.error || 'Không tạo được kế hoạch điền bù, vui lòng thử lại sau.');
        return;
      }
      const plan = planningResult.plan;
      if (!plan.waves.length) {
        finishToast('info', 'Các bảng đã chọn đều đã mới nhất, không cần điền bù nữa.');
        return;
      }
      const waveSummary = plan.waves.map((wave, index) =>
        `Lô ${index + 1}: ${formatAiFloorRange_ACU(wave.startAiFloor, wave.endAiFloor)}; ${wave.sheetKeys.map(key => sheetNames.value[key] || key).join(', ')}`
      ).join('\n');
      const skipFloors = normalizeNonNegativeInteger(settings_ACU.skipUpdateFloors, 0);
      const skipLine = skipFloors > 0 ? `Bỏ qua ${skipFloors} phản hồi AI mới nhất (tạm chưa điền phần mới nhất).\n` : '';
      const confirmed = await dialogStore.confirm({
        title: 'Bắt kịp một chạm phần chưa điền',
        message: `Sẽ điền bù phần chưa điền của các bảng đã chọn.\nMục tiêu: điền đến phản hồi AI thứ ${plan.targetAiFloor}\nSẽ chia ${plan.waves.length} lô xử lý.\n${skipLine}\n${waveSummary}\n\nChỉ điền nội dung mới sau lần điền gần nhất của mỗi bảng, không quay lại sửa phần đã điền.\nTrước khi bắt đầu sẽ kiểm tra lại trạng thái bảng một lần; nếu phát hiện bảng thay đổi có thể ảnh hưởng nội dung đã điền, sẽ dừng trước khi bắt đầu và không sửa bất kỳ dữ liệu nào.`,
        confirmLabel: 'Bắt đầu bắt kịp',
        cancelLabel: 'Hủy',
      });
      if (!confirmed) return;
      if (getNoticeHubSnapshot_ACU().tasks.some(task => task.busy && task.feature === CATCH_UP_TASK_FEATURE)) {
        toast.warning('Đang có một lần điền bù chạy, chờ nó xong rồi thử lại.');
        return;
      }

      // 确认后 TOCTOU 复检：确认期间 runtime 可能被 purge/表删除/新增表改变。
      // 追平计划基于确认前快照生成，若当前 runtime 表集合与快照不一致，
      // 必须重新规划并要求用户重新确认，避免“确认的计划”与“执行的目标”不一致。
      if (!runtimeTargetsStillMatch(snapshotRuntimeKeys, requestedTargetKeys)) {
        finishToast('warning', 'Bảng đã thay đổi trong lúc xác nhận, lần bắt kịp này đã hủy, vui lòng xác nhận lại các bảng cần điền.');
        return;
      }
      progressToastId = null;
      abortRequested = false;
      catchUpAbortController = new AbortController();
      notifyProgress('Bắt đầu điền bù phần chưa điền…', requestCatchUpAbort);
      const result = await orchestrateManualCatchUp_ACU(
        requestedTargetKeys,
        refreshMergedDataAndNotify_ACU,
        {
          abortController: catchUpAbortController,
          onProgress: event => notifyProgress(progressLabel(event), requestCatchUpAbort),
          // 把确认前快照传给 service 层：orchestrator 内部会再次校验 runtime 一致性，
          // 使 TOCTOU 防护延伸到 UI 复检之后的异步窗口。
          executionSnapshot: { sheetKeys: snapshotRuntimeKeys },
        },
      );
      if (result.dataCommitted === true) {
        try { (topLevelWindow_ACU as any).AutoCardUpdaterAPI?._notifyTableUpdate?.(); } catch (_) {}
      }
      if (result.outcome === 'sync_pending') {
        showCatchUpSyncPending();
      } else if (result.outcome === 'no_work') {
        finishToast('info', 'Các bảng đã chọn đều đã mới nhất, không cần điền bù nữa.');
      } else if (result.outcome === 'progress_metadata_failed') {
        finishToast('warning', 'Nội dung đã được ghi vào bảng, nhưng bản ghi tiến độ chưa lưu được. Điều này không ảnh hưởng nội dung đã điền, lần điền bù sau sẽ ghi bổ sung tiến độ trước và không điền lại phần đã ghi lần này.');
      } else if (result.outcome === 'integrity_failed') {
        const msg = result.diagnosticCode
          ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Kiểm tra sau khi ghi không đạt')
          : (result.error
              ? `Sau khi ghi phát hiện dữ liệu không khớp (${result.error}), đã khôi phục về nội dung lưu lần trước trong cuộc trò chuyện. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra.`
              : 'Sau khi ghi phát hiện dữ liệu không khớp, đã khôi phục về nội dung lưu lần trước trong cuộc trò chuyện. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra. Chi tiết xem ở「Công cụ nâng cao → Nhật ký chạy」.');
        finishToast('error', msg, result.diagnosticCode);
      } else if (result.outcome === 'blocked') {
        const msg = result.diagnosticCode
          ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Lần bắt kịp này đã dừng trước khi bắt đầu')
          : (result.error
              ? `Để không ghi đè nội dung đã có, lần bắt kịp này đã dừng trước khi bắt đầu: ${result.error}. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra trước.`
              : 'Để không ghi đè nội dung đã có, lần bắt kịp này đã dừng trước khi bắt đầu. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra trước.');
        finishToast('error', msg, result.diagnosticCode);
      } else if (result.outcome === 'stopped' || catchUpAbortController.signal.aborted) {
        finishToast('warning', `Đã dừng bắt kịp; ${result.committedBucketCount || 0} đoạn đã ghi được giữ lại.`);
      } else if (result.success) {
        finishToast('success', `Bắt kịp xong, đã ghi tổng ${result.committedBucketCount || 0} đoạn.`);
      } else {
        const msg = result.diagnosticCode
          ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Bắt kịp chưa hoàn tất')
          : (result.error ? `Bắt kịp chưa hoàn tất: ${result.error}` : 'Bắt kịp chưa hoàn tất, vui lòng thử lại sau.');
        finishToast('error', msg, result.diagnosticCode);
      }
    } catch (error) {
      logError_ACU('[ACU-V2] runManualCatchUp failed', error);
      finishToast('error', `Có lỗi trong quá trình bắt kịp: ${formatErrorDetail(error)}`);
    } finally {
      catchUpAbortController = null;
      catchUpBusy.value = false;
      refresh();
    }
  }

  return {
    selectedManualTableKeys,
    manualContextDepth,
    manualBatchSize,
    manualExtraHint,
    manualUpdateBusy,
    catchUpBusy,
    sheetKeys,
    sheetNames,
    runtimeReady,
    selectedSheetSummary,
    checkpointFloorsLabel,
    manualRefillRangeLabel,
    checkpointRiskMessage,
    vectorIndexWarning,
    refresh,
    setManualContextDepth,
    setManualBatchSize,
    setManualSelectedKeys,
    selectAllManualTables,
    selectNoManualTables,
    runManualUpdate,
    runManualCatchUp,
  };
}
