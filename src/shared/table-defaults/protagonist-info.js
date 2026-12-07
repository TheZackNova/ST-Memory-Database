/**
 * Thông tin nhân vật chính — 默认表定义
 */
export const protagonistInfoSheet = {
  uid: "sheet_DpKcVGqg",
  name: "Bảng thông tin nhân vật chính",
  sourceData: {
    note: "Ghi lại thông tin thân phận cốt lõi của nhân vật chính. Bảng này có duy nhất một hàng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên nhân vật char_name (bắt buộc)\n- Cột 1: Giới tính/Tuổi gender_age\n- Cột 2: Đặc điểm ngoại hình appearance (khách quan, ngắn gọn)\n- Cột 3: Nghề nghiệp/Thân phận occupation\n- Cột 4: Trải nghiệm trước đây past_experience (cập nhật tăng dần theo cốt truyện, ≤300 chữ, vượt quá thì nén lại)\n- Cột 5: Đặc điểm tính cách personality",
    initNode: "Khi khởi tạo câu chuyện, chèn mục duy nhất của nhân vật chính.",
    deleteNode: "Cấm.",
    updateNode: "Cập nhật khi thân phận, ngoại hình, tính cách hoặc trải nghiệm trước đây của nhân vật chính thay đổi.\nVí dụ SQL: UPDATE protagonist_info SET past_experience = 'Tìm thấy hồ sơ mất tích trong phòng lưu trữ cũ', occupation = 'Điều tra viên' WHERE row_id = 1;",
    insertNode: "Cấm.",
ddl: `CREATE TABLE protagonist_info ( -- Bảng thông tin nhân vật chính
  row_id INTEGER PRIMARY KEY, -- Số hàng
  char_name TEXT NOT NULL, -- Tên nhân vật
  gender_age TEXT, -- Giới tính/Tuổi
  appearance TEXT, -- Đặc điểm ngoại hình
  occupation TEXT, -- Nghề nghiệp/Thân phận
  past_experience TEXT, -- Trải nghiệm trước đây
  personality TEXT -- Đặc điểm tính cách
);`
  },
  content: [
    [
      "row_id",
      "Tên nhân vật",
      "Giới tính/Tuổi",
      "Đặc điểm ngoại hình",
      "Nghề nghiệp/Thân phận",
      "Trải nghiệm trước đây",
      "Đặc điểm tính cách"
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
    entryName: "Thông tin nhân vật chính",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Thông tin nhân vật chính-Chỉ mục",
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
  orderNo: 1
};
