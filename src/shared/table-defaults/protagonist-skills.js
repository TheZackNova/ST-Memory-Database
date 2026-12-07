/**
 * Bảng kỹ năng nhân vật chính — 默认表定义
 */
export const protagonistSkillsSheet = {
  uid: "sheet_lEARaBa8",
  name: "Bảng kỹ năng nhân vật chính",
  sourceData: {
    note: "Ghi lại các kỹ năng, sở trường hoặc năng lực đặc biệt nhân vật chính nắm giữ.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên kỹ năng skill_name (bắt buộc, duy nhất, không được trùng tên)\n- Cột 1: Loại kỹ năng skill_type (enum: Chủ động / Bị động)\n- Cột 2: Cấp độ/Giai đoạn skill_level (ví dụ “Nhập môn”, “Thành thạo”, “Tinh thông” hoặc ký hiệu cấp độ)\n- Cột 3: Mô tả hiệu quả effect_desc (ghi ngắn gọn hiệu quả ở giai đoạn hiện tại)",
    initNode: "Khi khởi tạo câu chuyện, thêm kỹ năng hoặc sở trường ban đầu cho nhân vật chính theo thiết lập; nếu thế giới quan hoặc phần mở đầu không có thiết lập tương ứng thì để trống, không chèn hàng, tuyệt đối không bịa.",
    deleteNode: "Khi kỹ năng bị mất hoặc bị thay thế do cốt truyện thì xóa theo skill_name.\nVí dụ SQL: DELETE FROM protagonist_skills WHERE skill_name = 'Kỹ năng cũ';",
    updateNode: "Khi độ thành thạo, giai đoạn hoặc hiệu quả của kỹ năng đã có thay đổi thì cập nhật theo skill_name.\nVí dụ SQL: UPDATE protagonist_skills SET skill_level = 'Tinh thông', effect_desc = 'Có thể nhanh chóng cầm máu băng bó trong điều kiện thiếu sáng' WHERE skill_name = 'Sơ cứu dã ngoại';",
    insertNode: "Thêm khi nhân vật chính học được kỹ năng hoặc sở trường mới.\nVí dụ SQL: INSERT INTO protagonist_skills (skill_name, skill_type, skill_level, effect_desc) VALUES ('Sơ cứu dã ngoại', 'Chủ động', 'Thành thạo', 'Dùng vật tư y tế cơ bản xử lý vết thương ngoài');",
    ddl: `CREATE TABLE protagonist_skills ( -- Bảng kỹ năng nhân vật chính
  row_id INTEGER PRIMARY KEY, -- Số hàng
  skill_name TEXT NOT NULL UNIQUE, -- Tên kỹ năng
  skill_type TEXT NOT NULL CHECK(skill_type IN ('Bị động', 'Chủ động')), -- Loại kỹ năng
  skill_level TEXT, -- Cấp độ/Giai đoạn
  effect_desc TEXT -- Mô tả hiệu quả
);`
  },
  content: [
    [
      "row_id",
      "Tên kỹ năng",
      "Loại kỹ năng",
      "Cấp độ/Giai đoạn",
      "Mô tả hiệu quả"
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
    entryName: "Bảng kỹ năng nhân vật chính",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Bảng kỹ năng nhân vật chính-Chỉ mục",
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
  orderNo: 3
};
