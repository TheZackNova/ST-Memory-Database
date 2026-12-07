/**
 * Bảng kỷ yếu — 默认表定义
 */
export const chronicleSheet = {
  uid: "sheet_3NoMc1wI",
  name: "Bảng kỷ yếu",
  sourceData: {
    note: "Nhật ký cốt truyện theo lượt, sau mỗi lượt tương tác chèn một bản ghi mới (khi xử lý gộp nhiều lượt một lần thì hợp nhất thành một bản ghi).\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Khoảng thời gian time_span (bắt buộc, định dạng YYYY-MM-DD HH:MM ~ YYYY-MM-DD HH:MM)\n- Cột 1: Địa điểm location (bắt buộc, mô tả ngắn gọn từ lớn đến nhỏ)\n- Cột 2: Kỷ yếu chronicle_text (bắt buộc, 240-480 chữ, ghi khách quan trung lập từ góc nhìn bên thứ ba những sự thật rõ ràng trong chính văn, bỏ tu từ, hội thoại và bình luận chủ quan, để kết mở, cấm tổng kết thăng hoa hay diễn giải quá mức)\n- Cột 3: Tổng quan summary (bắt buộc, ≤30 chữ, một câu khái quát sự kiện cốt lõi của lượt này)\n- Cột 4: Mã chỉ mục code_index (bắt buộc, duy nhất, tăng dần 4 chữ số từ AM0001, không được trùng số)",
    initNode: "Khi khởi tạo câu chuyện, chèn bản ghi đầu tiên (AM0001) ghi lại sự kiện mở đầu.",
    deleteNode: "Cấm.",
    updateNode: "Cấm.",
    insertNode: "Sau mỗi lượt tương tác chèn một bản ghi mới; cả 5 cột đều phải điền, mã chỉ mục tăng dần theo bản ghi trước.\nVí dụ SQL: INSERT INTO chronicle (time_span, location, chronicle_text, summary, code_index) VALUES ('2026-03-15 09:00 ~ 2026-03-15 09:30', 'Khu phố cổ·Quán trà phố cũ', 'Nội dung kỷ yếu khách quan của lượt này...', 'Gặp mặt ở quán trà, thu được manh mối', 'AM0002');",
    ddl: `CREATE TABLE chronicle ( -- Bảng kỷ yếu
  row_id INTEGER PRIMARY KEY, -- Số hàng
  time_span TEXT NOT NULL CHECK(time_span GLOB '????-??-?? ??:?? ~ ????-??-?? ??:??'), -- Khoảng thời gian
  location TEXT NOT NULL, -- Địa điểm
  chronicle_text TEXT NOT NULL, -- Kỷ yếu
  summary TEXT, -- Tổng quan
  code_index TEXT NOT NULL UNIQUE CHECK(code_index GLOB 'AM[0-9][0-9][0-9][0-9]') -- Mã chỉ mục
);`
  },
  content: [
    [
      "row_id",
      "Khoảng thời gian",
      "Địa điểm",
      "Kỷ yếu",
      "Tổng quan",
      "Mã chỉ mục"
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
    enabled: true,
    splitByRow: true,
    entryName: "Kỷ yếu",
    entryType: "keyword",
    keywords: "Mã chỉ mục",
    preventRecursion: true,
    injectionTemplate: "<Hồi tưởng ký ức>\n$1\n</Hồi tưởng ký ức>",
    extraIndexEnabled: true,
    extraIndexEntryName: "Chỉ mục kỷ yếu",
    extraIndexColumns: [
      "Mã chỉ mục",
      "Khoảng thời gian",
      "Tổng quan"
    ],
    extraIndexColumnModes: {
      "Mã chỉ mục": "both",
      "Khoảng thời gian": "both",
      "Tổng quan": "index_only"
    },
    extraIndexInjectionTemplate: "<Tổng quan sự kiện đã xảy ra>\n$1\n</Tổng quan sự kiện đã xảy ra>",
    entryPlacement: {
      position: "at_depth_as_system",
      depth: 999,
      order: 10000
    },
    extraIndexPlacement: {
      position: "at_depth_as_system",
      depth: 1000,
      order: 10010
    },
    fixedEntryPlacement: {
      position: "at_depth_as_system",
      depth: 9999,
      order: 99987
    },
    fixedIndexPlacement: {
      position: "at_depth_as_system",
      depth: 9999,
      order: 99988
    }
  },
  orderNo: 6
};
