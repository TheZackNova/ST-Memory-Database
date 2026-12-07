<template>
  <section class="acu-v2-developer-page">
    <AcuPanelGrid class="acu-v2-developer-page__grid">
      <AcuPanel
        :title="developerCopy.panels.gatedFields.title"
        :description="developerCopy.panels.gatedFields.description"
      >
        <div class="acu-v2-developer-page__toggle-list">
          <ToggleRow
            v-for="item in toggles"
            :key="item.key"
            :item="item"
            @change="handleToggleChange(item.key, $event)"
          />
        </div>
      </AcuPanel>

      <AcuPanel
        :title="developerCopy.panels.formFillRuntime.title"
        :description="developerCopy.panels.formFillRuntime.description"
      >
        <AcuFormRow
          label="Số nhóm cập nhật đồng thời tối đa"
          hint="Lớn hơn 1 thì nhiều nhóm bảng sẽ gọi API điền bảng đồng thời. Càng lớn càng nhanh, nhưng áp lực API và độ khó khi kiểm tra lỗi cũng càng cao."
        >
          <AcuInput
            type="number"
            :min="1"
            :step="1"
            :model-value="maxConcurrentGroups"
            @change="settings.setNumber('maxConcurrentGroups', $event)"
          />
        </AcuFormRow>
      </AcuPanel>
    </AcuPanelGrid>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import AcuFormRow from "../components/_lib/AcuFormRow.vue";
import AcuInput from "../components/_lib/AcuInput.vue";
import AcuPanel from "../components/_lib/AcuPanel.vue";
import AcuPanelGrid from "../components/_lib/AcuPanelGrid.vue";
import ToggleRow from "../components/DashboardToggleRow.vue";
import { useDevOptions } from "../composables/useDevOptions";
import { useFormFillSettings } from "../composables/useFormFillSettings";
import { developerCopy } from "../copy/developer-copy";

const devOptions = useDevOptions();
const settings = useFormFillSettings();

interface DeveloperFieldItem {
  key: string;
  label: string;
  description: string;
  value: boolean;
}

const toggles = computed<DeveloperFieldItem[]>(() => [
  {
    key: "plotAdvanced",
    label: "Đẩy cốt truyện",
    description: 'Hiển thị trường "Khớp và thay thế" trong ngăn kéo bên khi sửa preset đẩy cốt truyện.',
    value: devOptions.plotAdvanced.value,
  },
  {
    key: "legacyUiMenuVisible",
    label: "Lối vào dự phòng trong menu tiện ích",
    description: "Hiện thêm lối tắt trong menu tiện ích của SillyTavern (mở ra vẫn là giao diện hiện tại). Mặc định ẩn, khi cần có thể bật.",
    value: devOptions.legacyUiMenuVisible.value,
  },
]);
const maxConcurrentGroups = computed(
  () =>
    settings.numberFields.value.find(
      (field) => field.key === "maxConcurrentGroups",
    )?.value ?? 1,
);

function handleToggleChange(key: string, value: boolean): void {
  if (key === "plotAdvanced") {
    devOptions.setPlotAdvanced(value);
  }
  if (key === "legacyUiMenuVisible") {
    devOptions.setLegacyUiMenuVisible(value);
  }
}
</script>

<style scoped>
.acu-v2-developer-page {
  min-height: 100%;
  min-width: 0;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.acu-v2-developer-page__toggle-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

@media (max-width: 860px) {
  .acu-v2-developer-page {
    padding: 14px;
  }
}
</style>
