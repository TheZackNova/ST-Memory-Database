/**
 * Bảng lựa chọn — 默认表定义
 */
export const optionsSheet = {
  uid: "sheet_OptionsNew",
  name: "Bảng lựa chọn",
  sourceData: {
    note: "Ghi lại bốn lựa chọn hành động nhân vật chính có thể thực hiện ở lượt tiếp theo. Bảng này có duy nhất một hàng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Lựa chọn 1 option_1 (chiến lược, điều tra hoặc đẩy mạch chính)\n- Cột 1: Lựa chọn 2 option_2 (trung lập, thận trọng hoặc quan sát thăm dò)\n- Cột 2: Lựa chọn 3 option_3 (thiện ý, hỗ trợ, bảo vệ hoặc trấn an)\n- Cột 3: Lựa chọn 4 option_4 (thúc đẩy thân mật/tình cảm hoặc hành động đặc biệt có độ căng cao, bám sát bầu không khí và mức độ của cốt truyện hiện tại, không gượng ép)\n\n【Ràng buộc định dạng】\nCả bốn lựa chọn đều phải dùng ngôi thứ ba (ví dụ “Nhân vật chính thử…”, “Nhân vật chính quyết định…”), không được nói thay nhân vật chính, bám sát cốt truyện hiện tại và không trùng lặp nhau.",
    initNode: "Khi khởi tạo câu chuyện, tạo bốn lựa chọn hành động ban đầu.",
    deleteNode: "Cấm.",
    updateNode: "Sau mỗi lượt tương tác, ghi đè cập nhật hàng này, tạo bốn lựa chọn mới bám sát cốt truyện hiện tại.\nVí dụ SQL: UPDATE options SET option_1 = 'Nhân vật chính hỏi chưởng quầy manh mối về lô hàng mất tích', option_2 = 'Nhân vật chính ở lại chỗ cũ lặng lẽ quan sát người đến', option_3 = 'Nhân vật chính đưa nước trấn an người đồng hành đang hoảng sợ', option_4 = 'Nhân vật chính nhân cơ hội tiến lại gần, khẽ thăm dò ý đồ thật của đối phương' WHERE row_id = 1;",
    insertNode: "Cấm.",
    ddl: `CREATE TABLE options ( -- Bảng lựa chọn
  row_id INTEGER PRIMARY KEY, -- Số hàng
  option_1 TEXT NOT NULL, -- Lựa chọn 1
  option_2 TEXT NOT NULL, -- Lựa chọn 2
  option_3 TEXT NOT NULL, -- Lựa chọn 3
  option_4 TEXT NOT NULL -- Lựa chọn 4
);`
  },
  content: [
    [
      "row_id",
      "Lựa chọn 1",
      "Lựa chọn 2",
      "Lựa chọn 3",
      "Lựa chọn 4"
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
    entryName: "Bảng lựa chọn",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Bảng lựa chọn-Chỉ mục",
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
    },
    injectIntoWorldbook: false
  },
  orderNo: 7
};
