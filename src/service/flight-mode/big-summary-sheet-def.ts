import type { Sheet_ACU, SheetExportConfig_ACU, SheetUpdateConfig_ACU } from '../../shared/models/table-data';
import {
  FLIGHT_MODE_BIG_SUMMARY_SHEET_KEY_ACU,
  FLIGHT_MODE_BIG_SUMMARY_SHEET_NAME_ACU,
  FLIGHT_MODE_BIG_SUMMARY_SHEET_NAMES_ACU,
} from '../../shared/models/flight-mode-model';
import { buildDefaultExtraIndexEntryName_ACU } from '../../shared/builtin-names.js';
import { RECENT_CHRONICLE_ROWS_PLACEHOLDER_ACU as N_ACU } from '../fill-mode/fill-mode-preferences';

const FLIGHT_MODE_BIG_SUMMARY_ENTRY_PLACEMENT_ACU = {
  position: 'at_depth_as_system',
  depth: 1000,
  order: 10010,
};

function cloneValue_ACU<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nextOrderNo_ACU(template: Record<string, any>): number {
  const orderNumbers = Object.keys(template)
    .filter(key => key.startsWith('sheet_'))
    .map(key => Number(template[key]?.orderNo))
    .filter(Number.isFinite);
  return orderNumbers.length > 0 ? Math.max(...orderNumbers) + 1 : 0;
}

export function buildFlightModeBigSummarySheet_ACU(
  chronicleSheet: Sheet_ACU,
  template: Record<string, any>,
): Sheet_ACU {
  const updateConfig = cloneValue_ACU<SheetUpdateConfig_ACU>(chronicleSheet.updateConfig);
  const exportConfig: SheetExportConfig_ACU = {
    enabled: true,
    splitByRow: false,
    entryName: FLIGHT_MODE_BIG_SUMMARY_SHEET_NAME_ACU,
    entryType: 'constant',
    keywords: '',
    preventRecursion: true,
    injectionTemplate: '<Tóm tắt lớn>\n$1\n</Tóm tắt lớn>',
    extraIndexEnabled: false,
    extraIndexEntryName: buildDefaultExtraIndexEntryName_ACU(FLIGHT_MODE_BIG_SUMMARY_SHEET_NAME_ACU),
    extraIndexColumns: [],
    extraIndexColumnModes: {},
    extraIndexInjectionTemplate: '',
    entryPlacement: { ...FLIGHT_MODE_BIG_SUMMARY_ENTRY_PLACEMENT_ACU },
    extraIndexPlacement: { ...FLIGHT_MODE_BIG_SUMMARY_ENTRY_PLACEMENT_ACU },
    fixedEntryPlacement: { ...FLIGHT_MODE_BIG_SUMMARY_ENTRY_PLACEMENT_ACU },
    fixedIndexPlacement: { ...FLIGHT_MODE_BIG_SUMMARY_ENTRY_PLACEMENT_ACU },
  };

  return {
    uid: FLIGHT_MODE_BIG_SUMMARY_SHEET_KEY_ACU,
    name: FLIGHT_MODE_BIG_SUMMARY_SHEET_NAME_ACU,
    sourceData: {
      note: `Tóm tắt lớn là bản ghi lịch sử bất biến được thêm theo giai đoạn, các hàng đã có chỉ được đọc để tiếp nối ngữ cảnh, cấm sửa hoặc xóa. Chỉ khi kỷ yếu đang hiển thị đạt ${N_ACU} mục (bao gồm vượt quá) mới được thêm một hàng, tóm tắt đầy đủ toàn bộ kỷ yếu đang hiển thị và giữ mạch lạc về trình tự thời gian, nhân quả và trạng thái nhân vật với các tóm tắt lớn đã có; ít hơn ${N_ACU} mục thì cấm thêm. Sau khi thêm, hệ thống tự ẩn các kỷ yếu đã được tóm tắt, không cần điền phạm vi tham chiếu kỷ yếu.`,
      initNode: `Không cần khởi tạo; khi kỷ yếu đang hiển thị chưa đạt ${N_ACU} mục, không được lấy lý do khởi tạo để chèn hàng đầu tiên.`,
      deleteNode: 'Cấm xóa.',
      updateNode: 'Cấm sửa.',
      insertNode: `Chỉ khi kỷ yếu đang hiển thị đạt ${N_ACU} mục (bao gồm vượt quá) mới thêm một hàng, tóm tắt đầy đủ toàn bộ nội dung đang hiển thị và giữ mạch lạc logic với các tóm tắt lớn đã có; ít hơn ${N_ACU} mục thì cấm thêm.`,
      ddl: `CREATE TABLE flight_big_summary ( -- ${FLIGHT_MODE_BIG_SUMMARY_SHEET_NAME_ACU}\n  row_id INTEGER PRIMARY KEY, -- Số hàng\n  summary_text TEXT NOT NULL -- Tóm tắt\n);`,
      // Chat cũ tạo bảng này với tên/cột tiếng Trung; bí danh giúp đối chiếu mẫu nhận là cùng bảng, cùng cột.
      tableAliases: FLIGHT_MODE_BIG_SUMMARY_SHEET_NAMES_ACU.slice(1),
      columnAliases: { summary_text: ['总结'] },
    },
    content: [['row_id', 'Tóm tắt']],
    updateConfig,
    exportConfig,
    orderNo: nextOrderNo_ACU(template),
  };
}
