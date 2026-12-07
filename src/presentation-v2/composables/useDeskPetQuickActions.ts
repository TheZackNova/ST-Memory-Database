/**
 * useDeskPetQuickActions — 桌宠动作菜单的快捷动作实现。
 *
 * 只做编排，不改既有 service：
 * - 跳转日志 / 打开表格编辑器复用现成入口；
 * - 一键追平复用 prepareManualCatchUpPlan_ACU + orchestrateManualCatchUp_ACU；
 * - 结果与进度全部走 notice-hub 气泡（app shell 关闭时 toast / dialog 不可见，
 *   因此确认放在菜单里的内联卡片，不依赖 dialog host）。
 */
import { computed, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue';
import { topLevelWindow_ACU } from '../../shared/env';
import { beginNoticeTask_ACU, getNoticeHubSnapshot_ACU, notify_ACU } from '../../shared/notice-hub';
import { logError_ACU } from '../../shared/utils';
import { formatErrorDetail, formatManualUpdateDiagnosticMessage } from '../copy/error-enum-labels';
import {
  getActiveTemplatePresetMeta_ACU,
} from '../../service/template/template-preset-service';
import {
  orchestrateManualCatchUp_ACU,
  prepareManualCatchUpPlan_ACU,
  type CardUpdateProgressEvent,
} from '../../service/table/update-orchestrator';
import type { ManualCatchUpPlan_ACU } from '../../service/table/manual-fill-planner';
import {
  getCurrentTableDisplayData_ACU,
  hasRuntimeTableData_ACU,
} from '../../service/settings/settings-readers';
import { getSortedSheetKeys_ACU } from '../../service/template/chat-scope';
import { refreshMergedDataAndNotify_ACU } from '../../service/worldbook/pipeline';
import { currentChatFileIdentifier_ACU, getCurrentIsolationKey_ACU, settings_ACU } from '../../service/runtime/state-manager';
import { getAcuV2PiniaForBridge, openAcuV2App } from '../bootstrap/mount';
import { useApiPresetStore } from '../stores/api-preset-store';
import { usePlotPresetStore } from '../stores/plot-preset-store';
import { useRouterStore } from '../stores/router-store';
import { openVisualizerSurface_ACU } from '../surfaces/visualizer/open-visualizer-surface';
import type { DeskPetMenuConfigRow, DeskPetMenuConfirm } from '../components/desk-pet-action-menu';

const CATCH_UP_TITLE = 'Bắt kịp một chạm';
/** 与填表工作台一致的任务特征名，用于阻止并发追平。 */
const MANUAL_CATCH_UP_FEATURE = 'Bắt kịp thủ công';
const LOG_PAGE_ID = 'advanced-tools';

/** 执行用表键：只认 runtime 真实表，模板表绝不作为追平目标。 */
function runtimeSheetKeys(): string[] {
  try {
    if (!hasRuntimeTableData_ACU()) return [];
    return getSortedSheetKeys_ACU(getCurrentTableDisplayData_ACU() || {}) || [];
  } catch {
    return [];
  }
}

function sameKeySet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((key) => rightSet.has(key));
}

function formatReplyRange(startAiFloor: number, endAiFloor: number): string {
  return startAiFloor === endAiFloor
    ? `phản hồi AI thứ ${startAiFloor}`
    : `phản hồi AI thứ ${startAiFloor}~${endAiFloor}`;
}

function progressLabel(event: CardUpdateProgressEvent): string {
  const prefix = event.currentBatch && event.totalBatches
    ? `Lô ${event.currentBatch}/${event.totalBatches} · `
    : '';
  switch (event.phase) {
    case 'preparing': return `${prefix}Đang chuẩn bị nội dung trò chuyện`;
    case 'calling_ai': return `${prefix}Đang để AI điền`;
    case 'parsing': return `${prefix}Đang xử lý phản hồi của AI`;
    case 'saving': return `${prefix}Đang lưu bảng`;
    case 'chunk_done': return `${prefix}Lô này đã xong`;
    case 'complete': return `${prefix} Hoàn tất`;
    case 'retry': return `${prefix}Gặp sự cố, đang thử lại`;
    case 'error': return `${prefix}Đã xảy ra lỗi`;
    default: return prefix || 'Đang xử lý';
  }
}

interface PendingCatchUp {
  snapshotKeys: string[];
  scopeKey: string;
  plan: ManualCatchUpPlan_ACU;
}

export interface DeskPetQuickActions {
  /** 「检测当前配置」的行数据，随设置变化实时重算。 */
  configRows: ComputedRef<DeskPetMenuConfigRow[]>;
  /** 追平规划或执行中：菜单按钮置灰，避免重复触发。 */
  busy: ComputedRef<boolean>;
  /** 非空时菜单切换为内联确认卡片。 */
  confirm: Ref<DeskPetMenuConfirm | null>;
  openLogs: () => void;
  openVisualizer: () => void;
  detect: () => void;
  requestCatchUp: () => Promise<void>;
  acceptCatchUp: () => void;
  cancelCatchUp: () => void;
}

export function useDeskPetQuickActions(): DeskPetQuickActions {
  const apiPresetStore = useApiPresetStore();
  const plotPresetStore = usePlotPresetStore();
  const planningBusy = ref(false);
  const catchUpBusy = ref(false);
  const confirm = ref<DeskPetMenuConfirm | null>(null);
  const detectVersion = ref(0);
  let pending: PendingCatchUp | null = null;
  let abortController: AbortController | null = null;
  let planningGeneration = 0;
  let disposed = false;
  const scopeKey = () => JSON.stringify([currentChatFileIdentifier_ACU, getCurrentIsolationKey_ACU()]);
  const runningElsewhere = () => getNoticeHubSnapshot_ACU().tasks.some(
    task => task.busy && task.feature === MANUAL_CATCH_UP_FEATURE,
  );


  const busy = computed(() => planningBusy.value || catchUpBusy.value);

  function refreshPreviewStores(): void {
    try { apiPresetStore.refreshFromSettings(); } catch { /* 预览失败不阻断动作 */ }
    try { plotPresetStore.refreshFromSettings(); } catch { /* 预览失败不阻断动作 */ }
  }

  refreshPreviewStores();

  const configRows = computed<DeskPetMenuConfigRow[]>(() => {
    void detectVersion.value;
    const rows: DeskPetMenuConfigRow[] = [];

    try {
      const meta = getActiveTemplatePresetMeta_ACU();
      rows.push({ label: 'Mẫu bảng', value: `${meta.displayName || 'Preset mặc định'} (${meta.scopeLabel})` });
    } catch {
      rows.push({ label: 'Mẫu bảng', value: 'Đọc thất bại' });
    }

    const tablePreset = String(settings_ACU.tableApiPreset || '').trim();
    rows.push({
      label: 'API điền bảng',
      value: tablePreset
        ? `${tablePreset}${apiPresetStore.presets.some(preset => preset.name === tablePreset) ? '' : ' (đã mất hiệu lực)'}`
        : apiPresetStore.activePresetName || apiPresetStore.currentConfigLabel || 'Cấu hình API hiện tại chưa đầy đủ',
    });

    if (plotPresetStore.enabled) {
      rows.push({
        label: 'Preset cốt truyện',
        value: plotPresetStore.activePresetName || plotPresetStore.defaultPresetName || 'Chưa chọn preset',
      });
      rows.push({ label: 'API cốt truyện', value: plotPresetStore.pageApiPresetName || 'Theo API mặc định' });
    } else {
      rows.push({ label: 'Preset cốt truyện', value: 'Đẩy cốt truyện đã tắt' });
      rows.push({ label: 'API cốt truyện', value: '—' });
    }
    return rows;
  });

  function detect(): void {
    refreshPreviewStores();
    detectVersion.value += 1;
  }

  function openLogs(): void {
    void (async () => {
      try {
        await openAcuV2App();
        const pinia = getAcuV2PiniaForBridge();
        if (!pinia) throw new Error('v2 app was not mounted.');
        useRouterStore(pinia).setActivePage(LOG_PAGE_ID);
      } catch {
        notify_ACU('warning', 'Mở nhật ký chạy thất bại, hãy tự vào trang Công cụ nâng cao từ trang Tổng quan.', { title: 'Mở nhật ký' });
      }
    })();
  }

  function openVisualizer(): void {
    void (async () => {
      try {
        const opened = await openVisualizerSurface_ACU({ source: 'v2-shell' });
        if (opened) return;
      } catch { /* 与返回 false 使用同一可见失败提示。 */ }
      notify_ACU('warning', 'Mở trình chỉnh sửa bảng thất bại, vui lòng thử lại sau.', { title: 'Trình chỉnh sửa bảng' });
    })();
  }

  function cancelCatchUp(): void {
    planningGeneration += 1;
    planningBusy.value = false;
    pending = null;
    confirm.value = null;
  }

  async function requestCatchUp(): Promise<void> {
    if (disposed || busy.value || confirm.value) return;
    if (runningElsewhere()) {
      notify_ACU('warning', 'Đang có một lần điền bù chạy, chờ nó xong rồi thử lại.', { title: CATCH_UP_TITLE });
      return;
    }
    const targetKeys = runtimeSheetKeys();
    if (!targetKeys.length) {
      notify_ACU('warning', 'Bảng chưa tải xong, tạm thời chưa thể điền bù; chờ bảng trong cuộc trò chuyện hiện ra rồi thử lại.', { title: CATCH_UP_TITLE });
      return;
    }
    planningBusy.value = true;
    const generation = ++planningGeneration;
    const planningScope = scopeKey();
    try {
      const planning = await prepareManualCatchUpPlan_ACU(targetKeys);
      if (disposed || generation !== planningGeneration) return;
      if (scopeKey() !== planningScope || !sameKeySet(runtimeSheetKeys(), targetKeys)) {
        finishCatchUp('warning', 'Cuộc trò chuyện hoặc bảng đã thay đổi trong lúc lập kế hoạch, vui lòng chạy lại điền bù.');
        return;
      }
      if (!planning.success || !planning.plan) {
        const planError = planning.error ? `Không tạo được kế hoạch điền bù: ${planning.error}` : 'Không tạo được kế hoạch điền bù, vui lòng thử lại sau.';
        notify_ACU('error', planError, { title: CATCH_UP_TITLE });
        return;
      }
      const plan = planning.plan;
      if (!plan.waves.length) {
        notify_ACU('info', 'Tất cả bảng đều đã mới nhất, không cần điền bù nữa.', { title: CATCH_UP_TITLE });
        return;
      }
      const waveSummary = plan.waves.slice(0, 3).map((wave, index) =>
        `Lô ${index + 1}: ${formatReplyRange(wave.startAiFloor, wave.endAiFloor)}`
      ).join('\n') + (plan.waves.length > 3 ? `\n… tổng ${plan.waves.length} lô` : '');
      const skipFloors = Number(settings_ACU.skipUpdateFloors) || 0;
      const skipLine = skipFloors > 0 ? `· Bỏ qua ${skipFloors} phản hồi AI mới nhất (tạm chưa điền phần mới nhất)\n` : '';
      pending = { snapshotKeys: targetKeys.slice(), scopeKey: planningScope, plan };
      confirm.value = {
        title: 'Điền bù phần chưa điền',
        message: `Chuẩn bị điền bù phần chưa điền của ${targetKeys.length} bảng.\n· Phạm vi: ${formatReplyRange(plan.waves[0].startAiFloor, plan.waves[plan.waves.length - 1].endAiFloor)}, chia ${plan.waves.length} lô xử lý\n${skipLine}· Chỉ điền nội dung mới sau lần điền gần nhất, phần đã điền sẽ không điền lại\n\n${waveSummary}\n\nTrước khi bắt đầu sẽ kiểm tra lại trạng thái bảng một lần; nếu phát hiện bảng thay đổi có thể ảnh hưởng nội dung đã điền, sẽ dừng trước khi bắt đầu và không sửa bất kỳ dữ liệu nào.`,
        confirmLabel: 'Bắt đầu bắt kịp',
        cancelLabel: 'Hủy',
      };
    } catch (error) {
      if (disposed || generation !== planningGeneration) return;
      logError_ACU('[ACU-V2] deskPet requestCatchUp failed', error);
      notify_ACU('error', `Tạo kế hoạch điền bù bị lỗi: ${formatErrorDetail(error)}`, { title: CATCH_UP_TITLE });
    } finally {
      if (generation === planningGeneration) planningBusy.value = false;
    }
  }

  function finishCatchUp(kind: 'info' | 'success' | 'warning' | 'error', text: string, code?: string): void {
    notify_ACU(kind, text, code ? { title: CATCH_UP_TITLE, code } : { title: CATCH_UP_TITLE });
  }

  function acceptCatchUp(): void {
    const current = pending;
    if (disposed || !current || catchUpBusy.value) return;
    confirm.value = null;
    pending = null;
    if (scopeKey() !== current.scopeKey) {
      finishCatchUp('warning', 'Cuộc trò chuyện hoặc nhãn cô lập đã bị đổi trong lúc xác nhận, vui lòng chạy lại điền bù.');
      return;
    }
    if (runningElsewhere()) {
      finishCatchUp('warning', 'Đang có một lần điền bù chạy, chờ nó xong rồi thử lại.');
      return;
    }
    // TOCTOU 复检：确认期间 runtime 可能被 purge / 删表 / 新增表。
    const targetKeys = runtimeSheetKeys();
    if (!sameKeySet(targetKeys, current.snapshotKeys)) {
      finishCatchUp('warning', 'Bảng đã thay đổi trong lúc xác nhận, lần điền bù này đã hủy, vui lòng xác nhận lại.');
      return;
    }
    catchUpBusy.value = true;
    abortController = new AbortController();
    const controller = abortController;
    const task = beginNoticeTask_ACU(MANUAL_CATCH_UP_FEATURE, {
      detail: 'Đang chuẩn bị điền bù…',
      kind: 'info',
      busy: true,
      action: {
        label: 'Dừng',
        variant: 'danger',
        run: () => {
          if (!controller.signal.aborted) controller.abort();
        },
      },
    });
    void (async () => {
      try {
        const result = await orchestrateManualCatchUp_ACU(
          targetKeys,
          refreshMergedDataAndNotify_ACU,
          {
            abortController: controller,
            onProgress: event => task.update(progressLabel(event)),
            executionSnapshot: { sheetKeys: current.snapshotKeys },
          },
        );
        if (result.dataCommitted === true) {
          try { (topLevelWindow_ACU as any).AutoCardUpdaterAPI?._notifyTableUpdate?.(); } catch { /* 忽略宿主通知失败 */ }
        }
        const ended = result.outcome === 'complete' || result.outcome === 'no_work' || result.success;
        if (result.outcome === 'sync_pending') {
          finishCatchUp('warning', 'Nội dung đã được ghi, nhưng đồng bộ sổ thế giới chưa xong; có thể vào trang「Sổ thế giới」hoặc「Bàn điền bảng」làm mới để thử đồng bộ lại.');
        } else if (result.outcome === 'no_work') {
          finishCatchUp('info', 'Tất cả bảng đều đã mới nhất, không cần điền bù nữa.');
        } else if (result.outcome === 'progress_metadata_failed') {
          finishCatchUp('warning', 'Nội dung đã được ghi vào bảng, nhưng bản ghi tiến độ chưa lưu được. Điều này không ảnh hưởng nội dung đã điền, lần điền bù sau sẽ ghi bổ sung tiến độ trước và không điền lại phần đã ghi lần này.');
        } else if (result.outcome === 'integrity_failed') {
          const msg = result.diagnosticCode
            ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Kiểm tra sau khi ghi không đạt')
            : (result.error
                ? `Sau khi ghi phát hiện dữ liệu không khớp (${result.error}), đã khôi phục về nội dung lưu lần trước trong cuộc trò chuyện. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra.`
                : 'Sau khi ghi phát hiện dữ liệu không khớp, đã khôi phục về nội dung lưu lần trước trong cuộc trò chuyện. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra.');
          finishCatchUp('error', msg, result.diagnosticCode);
        } else if (result.outcome === 'blocked') {
          const msg = result.diagnosticCode
            ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Lần điền bù này đã dừng trước khi bắt đầu')
            : (result.error
                ? `Để không ghi đè nội dung đã có, lần điền bù này đã dừng trước khi bắt đầu: ${result.error}. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra trước.`
                : 'Để không ghi đè nội dung đã có, lần điền bù này đã dừng trước khi bắt đầu. Có thể vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra trước.');
          finishCatchUp('error', msg, result.diagnosticCode);
        } else if (result.outcome === 'stopped' || controller.signal.aborted) {
          finishCatchUp('warning', `Đã dừng; ${result.committedBucketCount || 0} đoạn đã ghi được giữ lại.`);
        } else if (ended) {
          finishCatchUp('success', `Điền bù xong, đã ghi tổng ${result.committedBucketCount || 0} đoạn.`);
        } else {
          const msg = result.diagnosticCode
            ? formatManualUpdateDiagnosticMessage(result.diagnosticCode, result.error, 'Điền bù chưa hoàn tất')
            : (result.error ? `Điền bù chưa hoàn tất: ${result.error}` : 'Điền bù chưa hoàn tất, vui lòng thử lại sau.');
          finishCatchUp('error', msg, result.diagnosticCode);
        }
      } catch (error) {
        logError_ACU('[ACU-V2] deskPet acceptCatchUp failed', error);
        finishCatchUp('error', `Có lỗi trong quá trình điền bù: ${formatErrorDetail(error)}`);
      } finally {
        task.end();
        abortController = null;
        catchUpBusy.value = false;
      }
    })();
  }

  onScopeDispose(() => {
    disposed = true;
    cancelCatchUp();
    if (abortController && !abortController.signal.aborted) abortController.abort();
    abortController = null;
  });

  return {
    configRows,
    busy,
    confirm,
    openLogs,
    openVisualizer,
    detect,
    requestCatchUp,
    acceptCatchUp,
    cancelCatchUp,
  };
}
