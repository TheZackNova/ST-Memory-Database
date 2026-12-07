/**
 * service/preview/prompt-preview-gate.ts — 提示词预览门控（纯读、同步）
 *
 * 三个入口管线共享同一组互斥开关；任一开启即视为对应场景不可预览：
 *  1. agent 世界书接管（运行时优先，静态配置兼容字符串/对象双形态）
 *  2. 智能续写（页面开关 + 全局设置）
 *  3. 正文优化
 *  4. 格林推演
 * 填表场景额外要求当前聊天填表模式为 classic/llm；
 * 剧情场景额外要求 llm 且剧情任务总开关开启。
 */
import { settings_ACU } from '../runtime/state-manager';
import { resolveCurrentChatFillMode_ACU } from '../fill-mode/fill-mode-chat-record';
import { isAgentWorldbookRuntimeEnabled_ACU } from '../agent/agent-worldbook-runtime-state';
import { readOrdinaryZeroLayerState_ACU } from '../zero-layer/ordinary-state';
import type { PromptPreviewBlocker_ACU, PromptPreviewGateResult_ACU } from './prompt-preview-types';

// UI 组合层（usePromptPreview.ts）直接从本文件取类型：对外 re-export 契约类型。
export type { PromptPreviewGateResult_ACU, PromptPreviewScenarioGate_ACU, PromptPreviewBlocker_ACU } from './prompt-preview-types';

function readCurrentFillMode_ACU(): string {
  try {
    return String(resolveCurrentChatFillMode_ACU()?.mode || '');
  } catch (_) {
    return '';
  }
}

/** agent 世界书接管判定：运行时快照优先；未装载时回退 settings 静态配置。 */
function isAgentWorldbookTakeoverActive_ACU(): boolean {
  if (isAgentWorldbookRuntimeEnabled_ACU()) return true;
  const control: any = (settings_ACU as any)?.plotSettings?.agentWorldbookControl;
  if (typeof control === 'string') return control !== 'disabled';
  if (control && typeof control === 'object') {
    return control.enabled === true && String(control.mode || '') !== 'disabled';
  }
  return false;
}

function isContinuationActive_ACU(): boolean {
  // ContinuationSettings_ACU 无 enabled 字段（全局副本只承载参数）；
  // 「智能续写已开启」的用户可见语义即页面开关。
  return (settings_ACU as any)?.continuationPageEnabled !== false;
}

function collectSharedBlockers_ACU(): PromptPreviewBlocker_ACU[] {
  const blockers: PromptPreviewBlocker_ACU[] = [];
  try {
    readOrdinaryZeroLayerState_ACU();
  } catch (error) {
    blockers.push({
      feature: 'zero_layer',
      reason: (error as { code?: string })?.code === 'mode-disabled'
        ? 'Hội thoại Tầng 0 tạm chưa hỗ trợ xem trước'
        : `Đọc trạng thái Tầng 0 thất bại, đã chặn xem trước: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  if (isAgentWorldbookTakeoverActive_ACU()) {
    blockers.push({
      feature: 'agent_worldbook',
      reason: 'Agent tiếp quản sổ thế giới đang bật, prompt do luồng tiếp quản lắp ráp, không dùng chung được với xem trước chỉ đọc',
    });
  }
  if (isContinuationActive_ACU()) {
    blockers.push({
      feature: 'continuation',
      reason: 'Viết tiếp thông minh đang bật, không dùng chung được với xem trước chỉ đọc',
    });
  }
  if ((settings_ACU as any)?.contentOptimizationSettings?.enabled === true) {
    blockers.push({
      feature: 'content_optimization',
      reason: 'Tối ưu nội dung chính đang bật, không dùng chung được với xem trước chỉ đọc',
    });
  }
  if ((settings_ACU as any)?.worldSimulationPageEnabled === true) {
    blockers.push({
      feature: 'world_simulation',
      reason: 'Mô phỏng thế giới đang bật, không dùng chung được với xem trước chỉ đọc',
    });
  }
  return blockers;
}

const FILL_MODE_DISPLAY_LABELS_ACU: Record<string, string> = {
  classic: 'Chế độ bảng cổ điển',
  vector: 'Chế độ bảng vector',
  llm: 'Chế độ truy hồi logic bằng mô hình LLM',
  crossfire: 'Chế độ giao hỏa',
  hybrid_algo: 'Truy hồi thuật toán hỗn hợp (thử nghiệm)',
};

function formatFillModeLabel_ACU(fillMode: string): string {
  if (!fillMode) return 'Không rõ';
  return FILL_MODE_DISPLAY_LABELS_ACU[fillMode] || fillMode;
}

export function evaluatePromptPreviewGate_ACU(): PromptPreviewGateResult_ACU {
  const fillMode = readCurrentFillMode_ACU();
  const fillModeLabel = formatFillModeLabel_ACU(fillMode);
  const sharedBlockers = collectSharedBlockers_ACU();

  const tableFillBlockers = [...sharedBlockers];
  if (fillMode !== 'classic' && fillMode !== 'llm') {
    tableFillBlockers.push({
      feature: 'fill_mode',
      reason: `Chế độ điền bảng của hội thoại hiện tại là「${fillModeLabel}」, chỉ chế độ bảng cổ điển / LLM hỗ trợ xem trước`,
    });
  }

  const plotBlockers = [...sharedBlockers];
  if (fillMode !== 'llm') {
    plotBlockers.push({
      feature: 'fill_mode',
      reason: `Xem trước tác vụ cốt truyện cần chế độ điền bảng LLM, hiện đang là「${fillModeLabel}」`,
    });
  }
  if ((settings_ACU as any)?.plotSettings?.enabled !== true) {
    plotBlockers.push({
      feature: 'plot_tasks_disabled',
      reason: 'Công tắc tổng tác vụ cốt truyện chưa bật',
    });
  }

  return {
    tableFill: {
      available: tableFillBlockers.length === 0,
      blockers: tableFillBlockers,
    },
    plot: {
      available: plotBlockers.length === 0,
      blockers: plotBlockers,
    },
  };
}
