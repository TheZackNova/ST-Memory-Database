<template>
  <section class="acu-v2-fill-mode-page">
    <AcuMobilePanelNav :items="panelNavItems" />

    <AcuPanelGrid class="acu-v2-fill-mode-page__grid" :columns="1">
      <AcuPanel
        id="fill-mode-select-panel"
        :title="fillModeCopy.panels.mode.title"
        :description="fillModeCopy.panels.mode.description"
      >
        <AcuFormRow label="Chế độ điền bảng của hội thoại hiện tại" :hint="currentModeHint">
          <AcuPresetDropdown
            :items="modeItems"
            :model-value="formFillMode.selectedMode"
            :default-name="formFillMode.preferredMode"
            :disabled="formFillMode.switching"
            :default-active-title="fillModeCopy.panels.mode.preferActiveTitle"
            :default-inactive-title="fillModeCopy.panels.mode.preferInactiveTitle"
            data-acu-fill-mode-select="1"
            @update:model-value="selectFillMode"
            @set-default="setPreferredMode"
          />
        </AcuFormRow>

        <AcuFormRow
          v-if="classicNotReady"
          :label="fillModeCopy.classicReadiness.label"
          :hint="classicReadinessHint"
        >
          <div class="acu-v2-fill-mode-page__readiness" :data-acu-classic-readiness="formFillMode.classicReadiness.status">
            <span
              class="acu-v2-fill-mode-page__readiness-status"
              :class="{ 'acu-v2-fill-mode-page__readiness-status--failed': formFillMode.classicReadiness.status === 'failed' }"
            >{{ classicReadinessTitle }}</span>
            <AcuButton
              size="sm"
              :loading="formFillMode.retryingClassic"
              :disabled="formFillMode.switching"
              data-acu-classic-retry="1"
              @click="formFillMode.retryClassicEnable()"
            >{{ fillModeCopy.classicReadiness.retryLabel }}</AcuButton>
          </div>
        </AcuFormRow>

        <AcuFormRow
          v-if="hybridAlgoNotReady"
          :label="fillModeCopy.hybridAlgoReadiness.label"
          :hint="hybridAlgoReadinessHint"
        >
          <div class="acu-v2-fill-mode-page__readiness" :data-acu-hybrid-algo-readiness="formFillMode.hybridAlgoReadiness.status">
            <span
              class="acu-v2-fill-mode-page__readiness-status"
              :class="{ 'acu-v2-fill-mode-page__readiness-status--failed': formFillMode.hybridAlgoReadiness.status === 'failed' }"
            >{{ hybridAlgoReadinessTitle }}</span>
            <AcuButton
              size="sm"
              :loading="formFillMode.retryingHybridAlgo"
              :disabled="formFillMode.switching"
              data-acu-hybrid-algo-retry="1"
              @click="formFillMode.retryHybridAlgoEnable()"
            >{{ fillModeCopy.hybridAlgoReadiness.retryLabel }}</AcuButton>
          </div>
        </AcuFormRow>

        <div class="acu-v2-fill-mode-page__intro" :data-acu-fill-mode-intro="formFillMode.selectedMode">
          <p class="acu-v2-fill-mode-page__intro-summary">{{ currentIntro.summary }}</p>
          <p class="acu-v2-fill-mode-page__intro-line">
            <span class="acu-v2-fill-mode-page__intro-tag acu-v2-fill-mode-page__intro-tag--pro">Ưu điểm</span>
            {{ currentIntro.pros }}
          </p>
          <p class="acu-v2-fill-mode-page__intro-line">
            <span class="acu-v2-fill-mode-page__intro-tag acu-v2-fill-mode-page__intro-tag--con">Nhược điểm</span>
            {{ currentIntro.cons }}
          </p>
        </div>

        <AcuMessage v-if="formFillMode.saveError" kind="error">
          {{ formFillMode.saveError }}
        </AcuMessage>

        <template v-if="formFillMode.selectedMode === 'classic'">
          <AcuFormRow label="Số mục bảng kỷ yếu gần nhất" hint="Số kỷ yếu gần đây giữ lại trong giao diện và chế độ cổ điển, mặc định 15 mục.">
            <AcuInput
              type="number"
              :min="1"
              :max="200"
              :step="1"
              :model-value="formFillMode.profiles.classic.recentChronicleRows"
              @change="formFillMode.setClassicRecentChronicleRows($event)"
            />
          </AcuFormRow>
        </template>

        <template v-if="formFillMode.selectedMode === 'vector'">
          <AcuFormRow label="Số kỷ yếu liên quan cần giữ" hint="Mỗi lần chọn tối đa bao nhiêu kỷ yếu liên quan (mặc định 30 mục), mục được chọn sẽ chèn thành đèn xanh dương trong lượt này; tổng số không đủ thì không lọc, tất cả thành đèn xanh dương. Cấu hình ở bảng「Embedding / Rerank」bên dưới.">
            <AcuInput
              type="number"
              :min="1"
              :max="1000"
              :step="1"
              :model-value="formFillMode.profiles.vector.resultCount"
              @change="formFillMode.setVectorResultCount($event)"
            />
          </AcuFormRow>
          <AcuFormRow label="Điểm sàng lọc tối thiểu" hint="Ngưỡng độ liên quan tối thiểu, thấp hơn điểm này bị loại ngay, mặc định 0.35 (độc lập với chế độ giao hỏa).">
            <AcuInput
              type="number"
              :min="0"
              :max="1"
              :step="0.01"
              :model-value="formFillMode.profiles.vector.minScore"
              @change="formFillMode.setVectorMinScore($event)"
            />
          </AcuFormRow>
          <AcuFormRow label="Giới hạn ứng viên" hint="Giới hạn số ứng viên gửi Rerank chọn lọc, không được nhỏ hơn số kỷ yếu giữ lại ở trên (độc lập với chế độ giao hỏa).">
            <AcuInput
              type="number"
              :min="1"
              :max="5000"
              :step="1"
              :model-value="formFillMode.profiles.vector.candidateLimit"
              @change="formFillMode.setVectorCandidateLimit($event)"
            />
          </AcuFormRow>
        </template>

        <template v-if="formFillMode.selectedMode === 'hybrid_algo'">
          <AcuFormRow
            label="Số kỷ yếu liên quan cần giữ"
            hint="Mỗi lượt truy hồi và giữ tối đa bao nhiêu kỷ yếu liên quan (mặc định 20 mục, phạm vi 1~200); khi tổng số kỷ yếu hợp lệ không vượt giá trị này thì giữ toàn bộ, không cần yêu cầu vector hay AI bên ngoài."
          >
            <AcuInput
              type="number"
              :min="1"
              :max="200"
              :step="1"
              :model-value="formFillMode.profiles.hybridAlgo.resultCount"
              data-acu-hybrid-algo-field="resultCount"
              @change="formFillMode.setHybridAlgoResultCount($event)"
            />
          </AcuFormRow>
          <AcuFormRow
            label="Số mục gần đây luôn giữ"
            hint="Luôn giữ bao nhiêu kỷ yếu mới nhất không tham gia loại (mặc định 3 mục, phạm vi 0~50), tránh đứt mạch cốt truyện vừa diễn ra."
          >
            <AcuInput
              type="number"
              :min="0"
              :max="50"
              :step="1"
              :model-value="formFillMode.profiles.hybridAlgo.recentFixedCount"
              data-acu-hybrid-algo-field="recentFixedCount"
              @change="formFillMode.setHybridAlgoRecentFixedCount($event)"
            />
          </AcuFormRow>
          <AcuFormRow
            label="Ngưỡng liên quan tối thiểu"
            hint="Kỷ yếu có điểm hợp nhất nhiều nhánh cục bộ thấp hơn ngưỡng này sẽ bị lọc (mặc định 0.18, phạm vi 0~1), tăng hợp lý có thể giảm truy hồi nhầm do tán gẫu."
          >
            <AcuInput
              type="number"
              :min="0"
              :max="1"
              :step="0.02"
              :model-value="formFillMode.profiles.hybridAlgo.minRelevance"
              data-acu-hybrid-algo-field="minRelevance"
              @change="formFillMode.setHybridAlgoMinRelevance($event)"
            />
          </AcuFormRow>
          <AcuFormRow
            label="Hệ số phạt trùng lặp"
            hint="Hệ số phạt mềm của xếp hạng lại đa dạng MMR (mặc định 0.78, phạm vi 0.3~1.0); càng nhỏ càng nghiêng về lọc các kỷ yếu đời thường rất giống nhau, 1.0 là không phạt."
          >
            <AcuInput
              type="number"
              :min="0.3"
              :max="1"
              :step="0.02"
              :model-value="formFillMode.profiles.hybridAlgo.mmrPenalty"
              data-acu-hybrid-algo-field="mmrPenalty"
              @change="formFillMode.setHybridAlgoMmrPenalty($event)"
            />
          </AcuFormRow>
        </template>

        <!-- 填表工具调用对所有模式都生效，始终显示。 -->
        <AcuFormRow
          :label="fillModeCopy.panels.mode.nativeToolLabel"
          :hint="fillModeCopy.panels.mode.nativeToolHint"
        >
          <AcuToggle
            :model-value="formFillSettings.tableFillNativeToolEnabled.value"
            :aria-label="fillModeCopy.panels.mode.nativeToolLabel"
            data-acu-table-fill-native-tool-toggle="1"
            @update:model-value="formFillSettings.setTableFillNativeToolEnabled($event)"
          />
        </AcuFormRow>
      </AcuPanel>
    </AcuPanelGrid>

    <FormFillVectorPanels v-if="vectorPanelMode" :mode="vectorPanelMode" />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { subscribeChatConfigurationChanges_ACU } from "../../shared/chat-configuration-change";
import AcuButton from "../components/_lib/AcuButton.vue";
import AcuFormRow from "../components/_lib/AcuFormRow.vue";
import AcuInput from "../components/_lib/AcuInput.vue";
import AcuMessage from "../components/_lib/AcuMessage.vue";
import AcuMobilePanelNav from "../components/_lib/AcuMobilePanelNav.vue";
import AcuPanel from "../components/_lib/AcuPanel.vue";
import AcuPanelGrid from "../components/_lib/AcuPanelGrid.vue";
import AcuPresetDropdown from "../components/_lib/AcuPresetDropdown.vue";
import AcuToggle from "../components/_lib/AcuToggle.vue";
import FormFillVectorPanels from "../components/FormFillVectorPanels.vue";
import { useChatChangedTick, useChatMutationTick } from "../composables/useChatChangedListener";
import { useFormFillSettings } from "../composables/useFormFillSettings";
import { FILL_MODE_INTROS, fillModeCopy } from "../copy/fill-mode-copy";
import { vectorIndexCopy } from "../copy/vector-index-copy";
import {
  FORM_FILL_MODE_OPTIONS,
  useFormFillModeStore,
  type FillMode,
} from "../stores/form-fill-mode-store";
import { useDialogStore } from "../stores/dialog-store";

const formFillMode = useFormFillModeStore();
const dialogStore = useDialogStore();
const formFillSettings = useFormFillSettings();

const modeItems = FORM_FILL_MODE_OPTIONS.map((option) => ({ value: option.value, label: option.label }));
const currentIntro = computed(() => FILL_MODE_INTROS[formFillMode.selectedMode]);
const currentModeHint = computed(() => {
  const status = formFillMode.recordStatus;
  const recordHint = status === "recorded" ? "Chế độ hiện tại đã được lưu vào phiên này."
    : status === "invalid" ? "Không nhận diện được bản ghi chế độ của phiên này, hãy kiểm tra rồi chọn lại chế độ."
    : status === "no_chat" ? "Chưa mở phiên, hiện đang hiển thị ưu tiên của phiên mới."
    : "Phiên này chưa lưu dấu chế độ, hiện đang hiển thị kết quả suy đoán tương thích hoặc chế độ ưu tiên.";
  return `${recordHint} ${fillModeCopy.panels.mode.selectHint}`;
});

const classicNotReady = computed(() => formFillMode.selectedMode === "classic"
  && (formFillMode.classicReadiness.status === "pending" || formFillMode.classicReadiness.status === "failed"));
const classicReadinessTitle = computed(() => formFillMode.classicReadiness.status === "failed"
  ? fillModeCopy.classicReadiness.failedTitle
  : fillModeCopy.classicReadiness.pendingTitle);
const classicReadinessHint = computed(() => {
  const readiness = formFillMode.classicReadiness;
  if (readiness.status === "failed") return fillModeCopy.classicReadiness.failed(readiness.error);
  if (readiness.status === "pending") return fillModeCopy.classicReadiness.pending(readiness.reason);
  return "";
});

const hybridAlgoNotReady = computed(() => formFillMode.selectedMode === "hybrid_algo"
  && (formFillMode.hybridAlgoReadiness.status === "pending" || formFillMode.hybridAlgoReadiness.status === "failed"));
const hybridAlgoReadinessTitle = computed(() => formFillMode.hybridAlgoReadiness.status === "failed"
  ? fillModeCopy.hybridAlgoReadiness.failedTitle
  : fillModeCopy.hybridAlgoReadiness.pendingTitle);
const hybridAlgoReadinessHint = computed(() => {
  const readiness = formFillMode.hybridAlgoReadiness;
  if (readiness.status === "failed") return fillModeCopy.hybridAlgoReadiness.failed(readiness.error);
  if (readiness.status === "pending") return fillModeCopy.hybridAlgoReadiness.pending(readiness.reason);
  return "";
});

/** 向量表格与交火模式需要向量服务与索引维护面板。 */
const vectorPanelMode = computed<"vector" | "crossfire" | null>(() => {
  const mode = formFillMode.selectedMode;
  return mode === "vector" || mode === "crossfire" ? mode : null;
});
const panelNavItems = computed(() => {
  const items = [
    { id: "fill-mode-select-panel", label: fillModeCopy.nav.mode },
  ];
  if (vectorPanelMode.value === "crossfire") {
    items.push(
      { id: "vector-index-status-panel", label: vectorIndexCopy.nav.status },
      { id: "vector-index-keyword-panel", label: vectorIndexCopy.nav.keyword },
      { id: "vector-index-api-panel", label: vectorIndexCopy.nav.api },
      { id: "vector-index-prompt-panel", label: vectorIndexCopy.nav.prompt },
      { id: "vector-index-recall-panel", label: vectorIndexCopy.nav.recall },
      { id: "vector-index-archive-panel", label: vectorIndexCopy.nav.archive },
    );
  } else if (vectorPanelMode.value === "vector") {
    items.push(
      { id: "vector-index-status-panel", label: vectorIndexCopy.nav.status },
      { id: "vector-index-api-panel", label: vectorIndexCopy.nav.api },
      { id: "vector-index-archive-panel", label: vectorIndexCopy.nav.archive },
    );
  }
  return items;
});

function isFillMode(value: string): value is FillMode {
  return value === "classic" || value === "vector" || value === "llm" || value === "crossfire" || value === "hybrid_algo";
}

async function selectFillMode(value: string): Promise<void> {
  if (!isFillMode(value)) return;
  const options = { confirmIrreversibleChange: false, confirmTemplateScopeChange: false };
  let result = await formFillMode.selectMode(value, options);
  if ("reason" in result && result.reason === "irreversible_confirmation_required") {
    const leaveCopy = result.currentMode === "hybrid_algo"
      ? fillModeCopy.leaveHybridAlgo
      : fillModeCopy.leaveClassic;
    const confirmed = await dialogStore.confirm({
      title: leaveCopy.title,
      message: leaveCopy.message(FILL_MODE_INTROS[value].label),
      confirmLabel: leaveCopy.confirmLabel,
      confirmVariant: "danger",
    });
    if (!confirmed) return;
    options.confirmIrreversibleChange = true;
    result = await formFillMode.selectMode(value, options);
  }
  if ("reason" in result && result.reason === "template_scope_changed") {
    const confirmed = await dialogStore.confirm({
      title: fillModeCopy.templateChanged.title,
      message: fillModeCopy.templateChanged.message,
      confirmLabel: fillModeCopy.templateChanged.confirmLabel,
      confirmVariant: "danger",
    });
    if (!confirmed) return;
    options.confirmTemplateScopeChange = true;
    result = await formFillMode.selectMode(value, options);
  }
  if ("reason" in result) {
    await dialogStore.alert({
      title: fillModeCopy.reject.title,
      message: fillModeCopy.reject.message(result.reason, FILL_MODE_INTROS[result.currentMode].label, result.error),
    });
  }
}

function setPreferredMode(value: string): void {
  if (isFillMode(value)) formFillMode.setPreferredMode(value);
}

onMounted(() => formFillMode.refresh());
watch([useChatChangedTick(), useChatMutationTick()], () => formFillMode.refresh());
onBeforeUnmount(subscribeChatConfigurationChanges_ACU(() => formFillMode.refresh()));
</script>

<style scoped>
.acu-v2-fill-mode-page {
  min-height: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--acu-page-gap, 14px);
}

.acu-v2-fill-mode-page__intro {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--acu-space-075, 3px);
  margin: 0 0 var(--acu-space-3, 12px);
}

.acu-v2-fill-mode-page__intro-summary {
  margin: 0;
  color: var(--acu-text-2);
  font-size: var(--acu-font-size-body, 12px);
  line-height: 1.55;
}

.acu-v2-fill-mode-page__readiness {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--acu-space-2, 8px);
}

.acu-v2-fill-mode-page__readiness-status {
  color: var(--acu-warning);
  font-weight: 650;
}

.acu-v2-fill-mode-page__readiness-status--failed {
  color: var(--acu-danger);
}

.acu-v2-fill-mode-page__intro-line {
  margin: 0;
  color: var(--acu-text-3);
  font-size: var(--acu-font-size-caption, 11px);
  line-height: 1.55;
}

.acu-v2-fill-mode-page__intro-tag {
  margin-right: var(--acu-space-150, 6px);
  font-weight: 650;
}

.acu-v2-fill-mode-page__intro-tag--pro {
  color: var(--acu-success);
}

.acu-v2-fill-mode-page__intro-tag--con {
  color: var(--acu-warning);
}
</style>
