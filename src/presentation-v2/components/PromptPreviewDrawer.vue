<template>
  <AcuDrawer :is-open="isOpen" :title="drawerTitle" width="860px" @close="emit('close')">
    <div class="acu-v2-prompt-preview-drawer">
      <AcuMessage v-if="error" kind="error">
        <div class="acu-v2-prompt-preview-drawer__error">
          <p class="acu-v2-prompt-preview-drawer__error-title">Tạo bản xem trước prompt thất bại</p>
          <p class="acu-v2-prompt-preview-drawer__error-message">{{ error.message }}</p>
          <p v-if="error.detail" class="acu-v2-prompt-preview-drawer__error-detail">{{ error.detail }}</p>
        </div>
      </AcuMessage>

      <div v-if="loading" class="acu-v2-prompt-preview-drawer__loading" role="status">
        <i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i>
        Đang tạo bản xem trước prompt…
      </div>

      <template v-else>
        <!-- 填表模式：管线切换 + meta + 分段 + 脱敏请求体 -->
        <div v-if="mode === 'table-fill'" class="acu-v2-prompt-preview-drawer__body">
          <div class="acu-v2-prompt-preview-drawer__scenario">
            <span class="acu-v2-prompt-preview-drawer__scenario-label">Luồng</span>
            <AcuSegmentedControl
              :options="scenarioOptions"
              :model-value="scenario"
              size="sm"
              aria-label="Chọn luồng điền bảng"
              @update:model-value="onScenarioChange"
            />
          </div>

          <dl v-if="tableFillPreview" class="acu-v2-prompt-preview-drawer__meta">
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Luồng</dt>
              <dd>{{ scenarioMetaLabel }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Chế độ lưu trữ</dt>
              <dd>{{ storageLabel }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Chế độ điền bảng</dt>
              <dd>{{ tableFillPreview.meta.fillMode }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Cách cập nhật</dt>
              <dd>{{ tableFillPreview.meta.updateMode }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Preset API</dt>
              <dd>{{ tableFillPreview.meta.presetName }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Bảng đích</dt>
              <dd>{{ targetSheetLabel }}</dd>
            </div>
            <div class="acu-v2-prompt-preview-drawer__meta-item">
              <dt>Tổng tokens</dt>
              <dd>{{ tableFillPreview.totalTokens }}</dd>
            </div>
          </dl>

          <div
            v-for="(segment, index) in tableFillPreview?.segments ?? []"
            :key="index"
            class="acu-v2-prompt-preview-drawer__segment"
          >
            <div class="acu-v2-prompt-preview-drawer__segment-header">
              <AcuBadge :variant="roleVariant(segment.role)">{{ segment.role }}</AcuBadge>
              <span class="acu-v2-prompt-preview-drawer__segment-tokens">{{ segment.tokens }} tokens</span>
            </div>
            <pre class="acu-v2-prompt-preview-drawer__segment-content">{{ segment.content }}</pre>
          </div>

          <AcuDisclosureGroup
            v-if="tableFillPreview"
            class="acu-v2-prompt-preview-drawer__request-body"
            label="Xem trước thân yêu cầu (đã ẩn thông tin nhạy cảm)"
            :expanded="requestBodyOpen"
            body-mode="if"
            @toggle="requestBodyOpen = !requestBodyOpen"
          >
            <pre class="acu-v2-prompt-preview-drawer__request-body-json">{{ requestBodyJson }}</pre>
          </AcuDisclosureGroup>

          <p
            v-if="!tableFillPreview && !error"
            class="acu-v2-prompt-preview-drawer__empty"
          >
            Chưa tạo bản xem trước prompt điền bảng.
          </p>
        </div>

        <!-- 剧情模式：模拟输入 + 按任务分组 -->
        <div v-else class="acu-v2-prompt-preview-drawer__body">
          <div class="acu-v2-prompt-preview-drawer__plot-input">
            <AcuTextarea
              class="acu-v2-prompt-preview-drawer__plot-textarea"
              :model-value="plotVirtualInput"
              placeholder="Văn bản ô nhập mô phỏng, để trống thì $7/$8 rỗng"
              :rows="3"
              @update:model-value="onPlotInput"
            />
            <AcuButton
              variant="primary"
              size="sm"
              class="acu-v2-prompt-preview-drawer__plot-generate"
              @click="emit('generate-plot')"
            >
              Tạo bản xem trước
            </AcuButton>
          </div>

          <AcuInfoBanner
            v-if="plotPreview?.truncatedToFirstStage"
            tone="warning"
            class="acu-v2-prompt-preview-drawer__truncated-note"
          >
            Để tránh gửi yêu cầu thật, chỉ hiển thị prompt của tác vụ giai đoạn đầu, các giai đoạn sau chưa chạy
          </AcuInfoBanner>

          <p v-if="!plotPreview && !error" class="acu-v2-prompt-preview-drawer__empty">
            Nhập đầu vào người dùng mô phỏng rồi bấm「Tạo bản xem trước」, sẽ mô phỏng prompt tác vụ cốt truyện theo cấu hình hiện tại (không gửi yêu cầu thật).
          </p>

          <section
            v-for="task in plotPreview?.tasks ?? []"
            :key="task.taskId"
            class="acu-v2-prompt-preview-drawer__plot-task"
          >
            <header class="acu-v2-prompt-preview-drawer__plot-task-header">
              <span class="acu-v2-prompt-preview-drawer__plot-task-name">{{ task.taskName }}</span>
              <AcuBadge variant="accent">Giai đoạn {{ task.stage }}</AcuBadge>
              <span class="acu-v2-prompt-preview-drawer__plot-task-preset">Preset: {{ task.presetName }}</span>
              <span class="acu-v2-prompt-preview-drawer__plot-task-tokens">{{ task.totalTokens }} tokens</span>
            </header>
            <div
              v-for="(segment, index) in task.segments"
              :key="index"
              class="acu-v2-prompt-preview-drawer__segment"
            >
              <div class="acu-v2-prompt-preview-drawer__segment-header">
                <AcuBadge :variant="roleVariant(segment.role)">{{ segment.role }}</AcuBadge>
                <span class="acu-v2-prompt-preview-drawer__segment-tokens">{{ segment.tokens }} tokens</span>
              </div>
              <pre class="acu-v2-prompt-preview-drawer__segment-content">{{ segment.content }}</pre>
            </div>
          </section>
        </div>
      </template>

      <footer class="acu-v2-prompt-preview-drawer__actions">
        <AcuButton @click="emit('close')">Đóng</AcuButton>
      </footer>
    </div>
  </AcuDrawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import AcuBadge, { type AcuBadgeVariant } from './_lib/AcuBadge.vue';
import AcuButton from './_lib/AcuButton.vue';
import AcuDisclosureGroup from './_lib/AcuDisclosureGroup.vue';
import AcuDrawer from './_lib/AcuDrawer.vue';
import AcuInfoBanner from './_lib/AcuInfoBanner.vue';
import AcuMessage from './_lib/AcuMessage.vue';
import AcuSegmentedControl, { type AcuSegmentedOption } from './_lib/AcuSegmentedControl.vue';
import AcuTextarea from './_lib/AcuTextarea.vue';
import type { PromptPreviewErrorView, PromptPreviewMode } from '../composables/usePromptPreview';
import type {
  TableFillPromptPreview_ACU,
  TableFillPreviewScenario_ACU,
} from '../../service/preview/table-fill-prompt-preview'; // arch-ok: 仅类型导入，用于 props/emits 标注，编译后无运行时依赖
import type { PlotPromptPreview_ACU } from '../../service/preview/plot-prompt-preview'; // arch-ok: 仅类型导入，用于 props 标注，编译后无运行时依赖

const props = withDefaults(defineProps<{
  isOpen: boolean;
  mode: PromptPreviewMode;
  loading?: boolean;
  error?: PromptPreviewErrorView | null;
  scenario?: TableFillPreviewScenario_ACU;
  tableFillPreview?: TableFillPromptPreview_ACU | null;
  plotVirtualInput?: string;
  plotPreview?: PlotPromptPreview_ACU | null;
}>(), {
  loading: false,
  error: null,
  scenario: 'auto',
  tableFillPreview: null,
  plotVirtualInput: '',
  plotPreview: null,
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'update:scenario', value: TableFillPreviewScenario_ACU): void;
  (e: 'update:plotVirtualInput', value: string): void;
  (e: 'generate-plot'): void;
}>();

/** 管线三档标签（与 lead 指定的文案一致） */
const SCENARIO_LABELS: Record<TableFillPreviewScenario_ACU, string> = {
  auto: 'Điền bảng tự động',
  manual_refill: 'Điền lại thủ công',
  catch_up: 'Bắt kịp một chạm',
};

const STORAGE_LABELS: Record<'json' | 'sqlite', string> = {
  json: 'JSON gốc',
  sqlite: 'SQLite',
};

const scenarioOptions: AcuSegmentedOption[] = [
  { value: 'auto', label: SCENARIO_LABELS.auto },
  { value: 'manual_refill', label: SCENARIO_LABELS.manual_refill },
  { value: 'catch_up', label: SCENARIO_LABELS.catch_up },
];

const drawerTitle = computed(() =>
  props.mode === 'table-fill' ? 'Xem trước prompt điền bảng' : 'Xem trước prompt cốt truyện',
);
const requestBodyOpen = ref(false);

const scenarioMetaLabel = computed(
  () => SCENARIO_LABELS[props.tableFillPreview?.meta.scenario ?? props.scenario],
);
const storageLabel = computed(() => STORAGE_LABELS[props.tableFillPreview?.meta.storageMode ?? 'json']);
const targetSheetLabel = computed(() => {
  const keys = props.tableFillPreview?.meta.targetSheetKeys;
  return keys && keys.length > 0 ? keys.join('、') : 'Không giới hạn';
});
const requestBodyJson = computed(() =>
  props.tableFillPreview
    ? (props.tableFillPreview.requestBody ? JSON.stringify(props.tableFillPreview.requestBody, null, 2) : 'Đường dẫn API này không dùng thân yêu cầu tùy chỉnh')
    : '',
);

function roleVariant(role: string): AcuBadgeVariant {
  if (role === 'user') return 'accent';
  if (role === 'assistant') return 'success';
  return 'neutral';
}

function onScenarioChange(value: string): void {
  emit('update:scenario', value as TableFillPreviewScenario_ACU);
}

function onPlotInput(value: string): void {
  emit('update:plotVirtualInput', value);
}
</script>

<style scoped>
.acu-v2-prompt-preview-drawer__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.acu-v2-prompt-preview-drawer__scenario {
  display: flex;
  align-items: center;
  gap: 8px;
}

.acu-v2-prompt-preview-drawer__scenario-label {
  font-size: var(--acu-font-size-caption, 11px);
  color: var(--acu-text-3);
}

.acu-v2-prompt-preview-drawer__meta {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 6px 16px;
  padding: 10px 12px;
  border-radius: var(--acu-radius-sm);
  background: color-mix(in srgb, var(--acu-text-3) 8%, transparent);
}

.acu-v2-prompt-preview-drawer__meta-item dt {
  font-size: var(--acu-font-size-caption, 11px);
  color: var(--acu-text-3);
}

.acu-v2-prompt-preview-drawer__meta-item dd {
  margin: 0;
  font-size: var(--acu-font-size-body, 12px);
  color: var(--acu-text-1);
  word-break: break-word;
}

.acu-v2-prompt-preview-drawer__segment {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.acu-v2-prompt-preview-drawer__segment-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.acu-v2-prompt-preview-drawer__segment-tokens {
  font-size: var(--acu-font-size-caption, 11px);
  color: var(--acu-text-3);
}

.acu-v2-prompt-preview-drawer__segment-content,
.acu-v2-prompt-preview-drawer__request-body-json {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--acu-radius-sm);
  background: var(--acu-bg-2);
  color: var(--acu-text-1);
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Courier New', monospace;
  font-size: var(--acu-font-size-caption, 11px);
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  max-height: 320px;
  overflow-y: auto;
}

.acu-v2-prompt-preview-drawer__plot-input {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.acu-v2-prompt-preview-drawer__plot-generate {
  align-self: flex-start;
}

.acu-v2-prompt-preview-drawer__plot-task {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--acu-radius-sm);
  background: color-mix(in srgb, var(--acu-text-3) 6%, transparent);
}

.acu-v2-prompt-preview-drawer__plot-task-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.acu-v2-prompt-preview-drawer__plot-task-name {
  font-weight: 600;
  color: var(--acu-text-1);
}

.acu-v2-prompt-preview-drawer__plot-task-preset,
.acu-v2-prompt-preview-drawer__plot-task-tokens {
  font-size: var(--acu-font-size-caption, 11px);
  color: var(--acu-text-3);
}

.acu-v2-prompt-preview-drawer__loading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
  color: var(--acu-text-2);
}

.acu-v2-prompt-preview-drawer__empty {
  margin: 0;
  color: var(--acu-text-2);
  line-height: 1.55;
}

.acu-v2-prompt-preview-drawer__error-title {
  margin: 0;
  font-weight: 600;
}

.acu-v2-prompt-preview-drawer__error-message,
.acu-v2-prompt-preview-drawer__error-detail {
  margin: 4px 0 0;
  word-break: break-word;
}

.acu-v2-prompt-preview-drawer__error-detail {
  color: var(--acu-text-3);
}

.acu-v2-prompt-preview-drawer__actions {
  position: sticky;
  bottom: -16px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 0 0;
  margin-top: 12px;
  background: var(--acu-bg-1);
}
</style>
