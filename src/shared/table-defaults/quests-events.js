/**
 * Bảng nhiệm vụ và sự kiện — 默认表定义
 */
export const questsEventsSheet = {
  uid: "sheet_etak47Ve",
  name: "Bảng nhiệm vụ và sự kiện",
  sourceData: {
    note: "Ghi lại các nhiệm vụ chính, nhiệm vụ phụ đang tiến hành hoặc việc cần làm đã rõ ràng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên nhiệm vụ quest_name (bắt buộc, duy nhất, không được trùng tên)\n- Cột 1: Loại nhiệm vụ quest_type (enum: Nhiệm vụ chính / Nhiệm vụ phụ)\n- Cột 2: Người giao issuer (người ủy thác, thế lực hoặc “Tự phát”)\n- Cột 3: Mô tả chi tiết detail_desc (mục tiêu và yêu cầu)\n- Cột 4: Tiến độ hiện tại current_progress\n- Cột 5: Thời hạn nhiệm vụ time_limit (không có thời hạn rõ ràng thì chế độ gốc điền '' / SQL điền NULL)\n- Cột 6: Phần thưởng reward (không có phần thưởng rõ ràng thì chế độ gốc điền '' / SQL điền NULL)\n- Cột 7: Hình phạt penalty (không có hình phạt rõ ràng thì chế độ gốc điền '' / SQL điền NULL)",
    initNode: "Khi khởi tạo câu chuyện, thêm nhiệm vụ chính ban đầu hoặc việc cần làm đã rõ ràng theo cốt truyện và thiết lập; nếu thế giới quan hoặc phần mở đầu không có thiết lập tương ứng thì để trống, không chèn hàng, tuyệt đối không bịa.",
    deleteNode: "Khi nhiệm vụ hoàn thành, thất bại hoặc bị hủy thì xóa theo quest_name.\nVí dụ SQL: DELETE FROM quests_events WHERE quest_name = 'Điều tra vụ mất trộm kho hàng';",
    updateNode: "Khi nhiệm vụ có tiến triển then chốt hoặc thời hạn thay đổi thì cập nhật theo quest_name.\nVí dụ SQL: UPDATE quests_events SET current_progress = 'Đã lấy được sổ trực ban', time_limit = 'Còn 2 ngày' WHERE quest_name = 'Điều tra vụ mất trộm kho hàng';",
    insertNode: "Thêm khi nhân vật chính nhận hoặc kích hoạt nhiệm vụ chính/phụ mới.\nVí dụ SQL: INSERT INTO quests_events (quest_name, quest_type, issuer, detail_desc, current_progress, time_limit, reward, penalty) VALUES ('Điều tra vụ mất trộm kho hàng', 'Nhiệm vụ chính', 'Lão Chu', 'Làm rõ tung tích vật tư kho đông thành', 'Vừa nhận việc', '3 ngày', NULL, NULL);",
    ddl: `CREATE TABLE quests_events ( -- Bảng nhiệm vụ và sự kiện
  row_id INTEGER PRIMARY KEY, -- Số hàng
  quest_name TEXT NOT NULL UNIQUE, -- Tên nhiệm vụ
  quest_type TEXT NOT NULL CHECK(quest_type IN ('Nhiệm vụ chính', 'Nhiệm vụ phụ')), -- Loại nhiệm vụ
  issuer TEXT, -- Người giao
  detail_desc TEXT, -- Mô tả chi tiết
  current_progress TEXT, -- Tiến độ hiện tại
  time_limit TEXT, -- Thời hạn nhiệm vụ
  reward TEXT, -- Phần thưởng
  penalty TEXT -- Hình phạt
);`
  },
  content: [
    [
      "row_id",
      "Tên nhiệm vụ",
      "Loại nhiệm vụ",
      "Người giao",
      "Mô tả chi tiết",
      "Tiến độ hiện tại",
      "Thời hạn nhiệm vụ",
      "Phần thưởng",
      "Hình phạt"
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
    entryName: "Bảng nhiệm vụ và sự kiện",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Bảng nhiệm vụ và sự kiện-Chỉ mục",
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
      position: "at_depth_as_system",
      depth: 2,
      order: 99990
    },
    fixedIndexPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 99991
    }
  },
  orderNo: 5
};
