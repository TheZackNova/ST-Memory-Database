/**
 * Bảng dữ liệu toàn cục — 默认表定义
 */
export const globalStateSheet = {
  uid: "sheet_dCudvUnH",
  name: "Bảng dữ liệu toàn cục",
  sourceData: {
    note: "Ghi lại địa điểm hiện tại của nhân vật chính và trạng thái thời gian. Bảng này có duy nhất một hàng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Địa điểm hiện tại của nhân vật chính current_location (chỉ ghi tên cảnh cấp hiện tại, không ghép tiền tố cấp trên)\n- Cột 1: Thời gian hiện tại cur_time (YYYY-MM-DD HH:MM; khi mở đầu không có thời gian rõ ràng thì tự đặt theo thiết lập)\n- Cột 2: Thời gian cảnh lượt trước prev_scene_time (YYYY-MM-DD HH:MM; khi khởi tạo, chế độ gốc điền '' / SQL điền NULL)\n- Cột 3: Thời gian đã trôi qua elapsed_time ({số}{đơn vị} viết liền không cách, ví dụ “3 giờ 20 phút”, “2 ngày”)",
    initNode: "Khi khởi tạo câu chuyện, chèn mục duy nhất ghi lại thời gian và địa điểm mở đầu, cấm chép nguyên ví dụ.\nVí dụ SQL: INSERT INTO global_state (current_location, cur_time, prev_scene_time, elapsed_time) VALUES ('Quán trà phố cũ', '2026-03-15 09:00', NULL, '0 phút');",
    deleteNode: "Cấm.",
    updateNode: "Mỗi lượt cập nhật thời gian cảnh lượt trước, thời gian đã trôi qua và thời gian hiện tại; khi địa điểm thay đổi thì đồng thời cập nhật địa điểm.\nVí dụ SQL: UPDATE global_state SET current_location = 'Chợ phía đông thành', prev_scene_time = cur_time, cur_time = '2026-03-15 10:30', elapsed_time = '1 giờ 30 phút' WHERE row_id = 1;",
    insertNode: "Cấm.",
    ddl: `CREATE TABLE global_state ( -- Bảng dữ liệu toàn cục
  row_id INTEGER PRIMARY KEY, -- Số hàng
  current_location TEXT NOT NULL, -- Địa điểm hiện tại của nhân vật chính
  cur_time TEXT NOT NULL CHECK(cur_time GLOB '????-??-?? ??:??'), -- Thời gian hiện tại
  prev_scene_time TEXT CHECK(prev_scene_time IS NULL OR prev_scene_time GLOB '????-??-?? ??:??'), -- Thời gian cảnh lượt trước
  elapsed_time TEXT -- Thời gian đã trôi qua
);`
  },
  content: [
    [
      "row_id",
      "Địa điểm hiện tại của nhân vật chính",
      "Thời gian hiện tại",
      "Thời gian cảnh lượt trước",
      "Thời gian đã trôi qua"
    ]
  ],
  updateConfig: {
    uiSentinel: -1,
    contextDepth: -1,
    updateFrequency: -1,
    batchSize: -1,
    skipFloors: -1
  },
  exportConfig: {
    enabled: false,
    splitByRow: false,
    entryName: "Bảng dữ liệu toàn cục",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Bảng dữ liệu toàn cục-Chỉ mục",
    extraIndexColumns: [],
    extraIndexColumnModes: {},
    extraIndexInjectionTemplate: "",
    entryPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 10000
    },
    extraIndexPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 10010
    },
    fixedEntryPlacement: {
      position: "before_character_definition",
      depth: 2,
      order: 99981
    },
    fixedIndexPlacement: {
      position: "before_character_definition",
      depth: 2,
      order: 99980
    }
  },
  orderNo: 0
};
