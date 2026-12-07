/**
 * Bảng nhân vật quan trọng — 默认表定义
 */
export const importantCharsSheet = {
  uid: "sheet_NcBlYRH5",
  name: "Bảng nhân vật quan trọng",
  sourceData: {
    note: "Ghi lại các nhân vật then chốt có tác động đến cốt truyện cùng trạng thái động của họ.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên name (bắt buộc, duy nhất, không được trùng tên nhân vật đã có trong bảng)\n- Cột 1: Giới tính/Tuổi gender_age\n- Cột 2: Giới thiệu một câu brief_intro (≤15 chữ, chỉ ghi thân phận hoặc sự thật khách quan, không kèm nhãn tính cách)\n- Cột 3: Đặc điểm ngoại hình appearance (mô tả khách quan ngoại hình và trang phục hiện tại)\n- Cột 4: Vật phẩm quan trọng đang giữ key_items (phân tách bằng dấu chấm phẩy, không có thì để trống)\n- Cột 5: Đã rời cảnh is_absent (enum: Có / Không)\n- Cột 6: Trải nghiệm trước đây past_experience (cập nhật tăng dần theo cốt truyện, ≤300 chữ, vượt quá thì nén lại)",
    initNode: "Khi khởi tạo câu chuyện, chèn một mục riêng cho mỗi nhân vật quan trọng đã biết; nếu lúc mở đầu chưa có nhân vật quan trọng thì để trống, không chèn hàng.",
    deleteNode: "Cấm.",
    updateNode: "Khi trạng thái, vật phẩm hoặc trải nghiệm của nhân vật đã có thay đổi thì cập nhật theo name; nếu nhân vật chết thì phải ghi chú (đã chết) bên cạnh tên.\nVí dụ SQL: UPDATE important_characters SET is_absent = 'Có', past_experience = 'Sau khi giúp nhân vật chính thoát hiểm thì tạm rời khu đông thành' WHERE name = 'Lâm Mặc';",
    insertNode: "Thêm khi có nhân vật quan trọng mới chưa được ghi lại xuất hiện.\nVí dụ SQL: INSERT INTO important_characters (name, gender_age, brief_intro, appearance, key_items, is_absent, past_experience) VALUES ('Lâm Mặc', 'Nam/32', 'Bác sĩ phòng khám đông thành', 'Tóc ngắn đeo kính, mặc áo khoác xám nhạt', 'Hòm thuốc cũ;Chìa khóa phòng khám', 'Không', 'Hành nghề y lâu năm ở khu đông thành.');",
    ddl: `CREATE TABLE important_characters ( -- Bảng nhân vật quan trọng
  row_id INTEGER PRIMARY KEY, -- Số hàng
  name TEXT NOT NULL UNIQUE, -- Tên
  gender_age TEXT, -- Giới tính/Tuổi
  brief_intro TEXT, -- Giới thiệu một câu
  appearance TEXT, -- Đặc điểm ngoại hình
  key_items TEXT, -- Vật phẩm quan trọng đang giữ
  is_absent TEXT NOT NULL DEFAULT 'Không' CHECK(is_absent IN ('Có', 'Không')), -- Đã rời cảnh
  past_experience TEXT -- Trải nghiệm trước đây
);`
  },
  content: [
    [
      "row_id",
      "Tên",
      "Giới tính/Tuổi",
      "Giới thiệu một câu",
      "Đặc điểm ngoại hình",
      "Vật phẩm quan trọng đang giữ",
      "Đã rời cảnh",
      "Trải nghiệm trước đây"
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
    entryName: "Bảng nhân vật quan trọng",
    entryType: "keyword",
    keywords: "Tên",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: true,
    extraIndexEntryName: "Bảng nhân vật quan trọng-Chỉ mục",
    extraIndexColumns: [
      "Tên",
      "Giới thiệu một câu"
    ],
    extraIndexColumnModes: {
      "Tên": "both",
      "Giới thiệu một câu": "index_only"
    },
    extraIndexInjectionTemplate: "Dưới đây là các nhân vật đã xuất hiện:\n<Nhân vật đã xuất hiện>\n$1\n</Nhân vật đã xuất hiện>",
    entryPlacement: {
      position: "at_depth_as_system",
      depth: 10000,
      order: 10000
    },
    extraIndexPlacement: {
      position: "at_depth_as_system",
      depth: 10000,
      order: 8000
    },
    fixedEntryPlacement: {
      position: "at_depth_as_system",
      depth: 10000,
      order: 99983
    },
    fixedIndexPlacement: {
      position: "at_depth_as_system",
      depth: 10000,
      order: 99984
    }
  },
  orderNo: 2
};
