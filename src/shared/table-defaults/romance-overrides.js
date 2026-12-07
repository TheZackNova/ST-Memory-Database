/**
 * romance-overrides.js — 恋爱特化默认表覆盖片段
 *
 * 只包含与原默认模板同名的表。
 * 组装新默认模板时会保留原默认表的 key/uid/orderNo，
 * 仅用这里的表结构、提示词、导出配置等内容覆盖。
 */
export const romanceDefaultSheetOverrides = {
  "sheet_global_data": {
    "uid": "sheet_global_data",
    "name": "Bảng dữ liệu toàn cục",
    "sourceData": {
      "note": "Ghi lại địa điểm hiện tại của nhân vật chính và trạng thái thời gian. Bảng này có duy nhất một hàng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Trạng thái toàn cục story_state (cố định điền “Trạng thái toàn cục”)\n- Cột 1: Địa điểm chi tiết hiện tại current_location (chỉ ghi tên cảnh cấp hiện tại, không ghép tiền tố cấp trên, ví dụ “Quán trà phố cũ”)\n- Cột 2: Khu vực phụ hiện tại current_minor_region (chỉ ghi tên quận/khu cấp hiện tại, ví dụ “Khu đông thành”)\n- Cột 3: Khu vực chính hiện tại current_major_region (chỉ ghi tên thành phố/vùng lớn cấp hiện tại, ví dụ “Thanh Châu thành”)\n- Cột 4: Thời gian cảnh lượt trước prev_scene_time (YYYY-MM-DD HH:MM; khi khởi tạo, chế độ gốc điền '' / SQL điền NULL)\n- Cột 5: Thời gian đã trôi qua elapsed_time ({số}{đơn vị} viết liền; đơn vị: kỷ nguyên/thiên niên kỷ/thế kỷ/năm/tháng/tuần/ngày/giờ/phút, ví dụ “3 giờ 20 phút”, “2 ngày”, “3 năm 6 tháng”)\n- Cột 6: Thời gian hiện tại cur_time (YYYY-MM-DD HH:MM; mỗi lượt tiến lên theo prev_scene_time + elapsed_time, khi khởi tạo điền thẳng thời gian mở đầu)",
      "initNode": "Khi khởi tạo câu chuyện, chèn mục duy nhất ghi lại địa điểm và thời gian mở đầu, cấm chép nguyên ví dụ.\nVí dụ SQL: INSERT INTO global_state (story_state, current_location, current_minor_region, current_major_region, prev_scene_time, elapsed_time, cur_time) VALUES ('Trạng thái toàn cục', 'Quán trà phố cũ', 'Khu đông thành', 'Thanh Châu thành', NULL, '0 phút', '2026-03-15 09:00');",
      "deleteNode": "Cấm.",
      "updateNode": "Mỗi lượt tiến triển, ghi cur_time của lượt trước vào prev_scene_time, cập nhật elapsed_time và cur_time; khi địa điểm thay đổi thì đồng thời cập nhật cả ba cấp địa điểm, không được để trống.\nVí dụ SQL: UPDATE global_state SET current_location = 'Nhà ga đông thành', prev_scene_time = '2026-03-15 09:00', elapsed_time = '30 phút', cur_time = '2026-03-15 09:30' WHERE row_id = 1;",
      "insertNode": "Cấm.",
      "ddl": "CREATE TABLE global_state ( -- Bảng dữ liệu toàn cục\n  row_id INTEGER PRIMARY KEY, -- Số hàng\n  story_state TEXT NOT NULL CHECK(story_state = 'Trạng thái toàn cục'), -- Trạng thái toàn cục\n  current_location TEXT NOT NULL, -- Địa điểm chi tiết hiện tại\n  current_minor_region TEXT NOT NULL, -- Khu vực phụ hiện tại\n  current_major_region TEXT NOT NULL, -- Khu vực chính hiện tại\n  prev_scene_time TEXT CHECK(prev_scene_time IS NULL OR prev_scene_time GLOB '????-??-?? ??:??'), -- Thời gian cảnh lượt trước\n  elapsed_time TEXT NOT NULL, -- Thời gian đã trôi qua\n  cur_time TEXT NOT NULL CHECK(cur_time GLOB '????-??-?? ??:??') -- Thời gian hiện tại\n);"
    },
    "content": [
      [
        "row_id",
        "Trạng thái toàn cục",
        "Địa điểm chi tiết hiện tại",
        "Khu vực phụ hiện tại",
        "Khu vực chính hiện tại",
        "Thời gian cảnh lượt trước",
        "Thời gian đã trôi qua",
        "Thời gian hiện tại"
      ]
    ],
    "updateConfig": {
      "uiSentinel": -1,
      "contextDepth": -1,
      "updateFrequency": -1,
      "batchSize": -1,
      "skipFloors": -1,
      "groupId": -1
    },
    "exportConfig": {
      "enabled": false,
      "splitByRow": false,
      "entryName": "Bảng dữ liệu toàn cục",
      "entryType": "constant",
      "keywords": "",
      "preventRecursion": true,
      "injectionTemplate": "",
      "extraIndexEnabled": false,
      "extraIndexEntryName": "Bảng dữ liệu toàn cục-Chỉ mục",
      "extraIndexColumns": [],
      "extraIndexColumnModes": {},
      "extraIndexInjectionTemplate": "",
      "entryPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 10000
      },
      "extraIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 10010
      },
      "fixedEntryPlacement": {
        "position": "before_character_definition",
        "depth": 2,
        "order": 99981
      },
      "fixedIndexPlacement": {
        "position": "before_character_definition",
        "depth": 2,
        "order": 99982
      }
    },
    "orderNo": 0
  },
  "sheet_protagonist": {
    "uid": "sheet_protagonist",
    "name": "Bảng thông tin nhân vật chính",
    "sourceData": {
      "note": "Ghi lại thân phận cốt lõi và trạng thái tức thời của nhân vật chính. Bảng này có duy nhất một hàng.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên name (bắt buộc)\n- Cột 1: Giới tính gender\n- Cột 2: Tuổi age (chỉ điền số, không kèm đơn vị)\n- Cột 3: Đặc điểm ngoại hình appearance (gồm phong cách ăn mặc thường ngày, ghi ấn tượng tổng thể, tránh liệt kê số liệu)\n- Cột 4: Thân phận identity_text (nhiều mục thì phân tách bằng dấu phẩy)\n- Cột 5: Tình trạng gần đây current_condition (dùng một câu tự nhiên mô tả cảm giác cơ thể hoặc tâm trạng hiện tại, bình thường điền “Mọi thứ như thường”, không chồng nhãn)\n- Cột 6: Địa điểm hiện tại location_name (chỉ ghi tên địa điểm, không kèm tiền tố cấp trên, cập nhật đồng bộ với “Bảng dữ liệu toàn cục”)\n- Cột 7: Tài sản mang theo belongings (có thể để trống; chỉ ghi ngắn gọn đồ cá nhân nhỏ/đồ thường mang theo; đạo cụ quan trọng, vật phẩm tiêu hao, trang bị, vật phẩm nhiệm vụ then chốt hãy ghi vào “Bảng vật phẩm hành trang”, tránh ghi trùng)",
      "initNode": "Khi khởi tạo câu chuyện, chèn mục duy nhất của nhân vật chính.",
      "deleteNode": "Cấm.",
      "updateNode": "Cập nhật khi tuổi, ngoại hình, thân phận, tình trạng gần đây, địa điểm hoặc tài sản mang theo của nhân vật chính thay đổi.\nVí dụ SQL: UPDATE protagonist_info SET current_condition = 'Đêm qua ngủ không ngon, đầu gối trái vẫn hơi mỏi', location_name = 'Quán trà phố cũ' WHERE row_id = 1;",
      "insertNode": "Cấm.",
      "ddl": "CREATE TABLE protagonist_info ( -- Thông tin nhân vật chính\n  row_id INTEGER PRIMARY KEY CHECK(row_id = 1), -- Số hàng, chỉ được là 1\n  name TEXT NOT NULL, -- Tên\n  gender TEXT NOT NULL, -- Giới tính\n  age INTEGER CHECK(age IS NULL OR age >= 0), -- Tuổi\n  appearance TEXT NOT NULL, -- Đặc điểm ngoại hình\n  identity_text TEXT NOT NULL, -- Thân phận\n  current_condition TEXT NOT NULL DEFAULT 'Mọi thứ như thường', -- Tình trạng gần đây\n  location_name TEXT NOT NULL, -- Địa điểm hiện tại\n  belongings TEXT -- Tài sản mang theo\n);"
    },
    "content": [
      [
        "row_id",
        "Tên",
        "Giới tính",
        "Tuổi",
        "Đặc điểm ngoại hình",
        "Thân phận",
        "Tình trạng gần đây",
        "Địa điểm hiện tại",
        "Tài sản mang theo"
      ]
    ],
    "updateConfig": {
      "uiSentinel": -1,
      "contextDepth": -1,
      "updateFrequency": -1,
      "batchSize": -1,
      "skipFloors": -1,
      "groupId": -1
    },
    "exportConfig": {
      "enabled": false,
      "splitByRow": false,
      "entryName": "Thông tin nhân vật chính",
      "entryType": "constant",
      "keywords": "",
      "preventRecursion": true,
      "injectionTemplate": "",
      "extraIndexEnabled": false,
      "extraIndexEntryName": "Thông tin nhân vật chính-Chỉ mục",
      "extraIndexColumns": [],
      "extraIndexColumnModes": {},
      "extraIndexInjectionTemplate": "",
      "entryPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 10000
      },
      "extraIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 10010
      },
      "fixedEntryPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 99990
      },
      "fixedIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 2,
        "order": 99991
      }
    },
    "orderNo": 2
  },
  "sheet_important_non_romance": {
    "uid": "sheet_important_non_romance",
    "name": "Bảng nhân vật quan trọng",
    "sourceData": {
      "note": "Ghi lại mọi nhân vật quan trọng có tác động đến cốt truyện.\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên name (bắt buộc, duy nhất, không được trùng tên)\n- Cột 1: Giới tính gender\n- Cột 2: Tuổi age (chỉ điền số, không kèm đơn vị)\n- Cột 3: Giới thiệu một câu brief_intro (chỉ ghi thân phận khách quan/liên hệ sự thật, nghiêm cấm nhãn tính cách như “cởi mở”, “lạnh lùng”)\n- Cột 4: Đặc điểm ngoại hình appearance (tướng mạo và vóc dáng cố hữu)\n- Cột 5: Trang phục outfit_text (chỉ ghi các yếu tố nhìn thấy được như quần áo, trang sức, trang điểm, đồ cầm tay; không ghi khí chất)\n- Cột 6: Địa điểm hiện tại location_name\n- Cột 7: Trạng thái có mặt presence_status (enum: Có mặt / Rời cảnh)\n- Cột 8: Quan hệ relation_text (bắt buộc, ít nhất có quan hệ với nhân vật chính; định dạng cố định “Tên nhân vật:quan hệ 1,quan hệ 2;nhân vật khác:quan hệ”, nhiều mô tả cho cùng nhân vật dùng dấu phẩy tiếng Anh ,, các nhân vật khác nhau dùng dấu chấm phẩy tiếng Anh ;, không được bỏ tiền tố “Tên nhân vật:”)\n- Cột 9: Trải nghiệm trước đây past_experience (cập nhật tăng dần theo cốt truyện, ≤300 chữ, vượt quá thì nén lại)\n- Cột 10: Lựa chọn tương tác interaction_options (không dùng “tôi”, bên khởi xướng hành động là nhân vật chính, bên nhận là nhân vật này, ghi hành động cụ thể thay vì động từ chung chung)",
      "initNode": "Khi khởi tạo câu chuyện, chèn một mục riêng cho mỗi nhân vật quan trọng đã biết, điền relation_text theo quy chuẩn trong Note; nếu lúc mở đầu chưa có nhân vật quan trọng thì để trống, không chèn hàng.\nVí dụ SQL: INSERT INTO important_non_romance (name, gender, age, brief_intro, appearance, outfit_text, location_name, presence_status, relation_text, past_experience, interaction_options) VALUES ('Lâm Mặc', 'Nam', 32, 'Bác sĩ phòng khám đông thành', 'Tóc ngắn, đeo kính gọng tròn', 'Áo len xám nhạt khoác blouse trắng', 'Phòng khám đông thành', 'Rời cảnh', 'Nhân vật chính:từng giúp băng bó vết thương,người quen cũ;Chu Minh:đồng hương', 'Hành nghề y lâu năm ở đông thành, nắm rõ tin tức địa phương.', 'Hỏi anh ta manh mối về lô hàng mất tích');",
      "deleteNode": "Mặc định cấm. Nhân vật tạm rời cảnh hoặc thay đổi trạng thái phải được giữ lại và chỉ cập nhật trường; chỉ khi nhân vật rõ ràng rời cốt truyện vĩnh viễn và không còn theo dõi mới được xóa theo name.\nVí dụ SQL: DELETE FROM important_non_romance WHERE name = 'Lâm Mặc';",
      "updateNode": "Khi trạng thái, vị trí, quan hệ, trải nghiệm hoặc lựa chọn tương tác của nhân vật quan trọng đã có thay đổi thì cập nhật theo name (relation_text tuân thủ nghiêm định dạng trong Note).\nVí dụ SQL: UPDATE important_non_romance SET presence_status = 'Rời cảnh', relation_text = 'Nhân vật chính:người quen cũ,gần đây ngầm hỗ trợ điều tra;Chu Minh:đồng hương' WHERE name = 'Lâm Mặc';",
      "insertNode": "Thêm khi nhân vật quan trọng mới xuất hiện (relation_text tuân thủ nghiêm định dạng trong Note, ít nhất có quan hệ với nhân vật chính).\nVí dụ SQL: INSERT INTO important_non_romance (name, gender, age, brief_intro, appearance, outfit_text, location_name, presence_status, relation_text, past_experience, interaction_options) VALUES ('Chưởng quầy Trần', 'Nam', 45, 'Chủ tiệm tạp hóa nam thành', 'Khóe mắt trái có vết sẹo mờ', 'Áo khoác xám đậm, găng tay da đen', 'Tiệm tạp hóa nam thành', 'Có mặt', 'Nhân vật chính:từng ngủ nhờ ở tiệm,nguồn tin', 'Quanh năm lo hàng hóa của thương đoàn nam thành.', 'Lấy danh nghĩa mua hàng để dò hỏi đơn hàng bất thường gần đây');",
      "ddl": "CREATE TABLE important_non_romance ( -- Bảng nhân vật quan trọng\n  row_id INTEGER PRIMARY KEY, -- Số hàng\n  name TEXT NOT NULL UNIQUE, -- Tên\n  gender TEXT, -- Giới tính\n  age INTEGER CHECK(age IS NULL OR age >= 0), -- Tuổi\n  brief_intro TEXT NOT NULL, -- Giới thiệu một câu\n  appearance TEXT, -- Đặc điểm ngoại hình\n  outfit_text TEXT, -- Trang phục\n  location_name TEXT, -- Địa điểm hiện tại\n  presence_status TEXT NOT NULL DEFAULT 'Có mặt' CHECK(presence_status IN ('Có mặt', 'Rời cảnh')), -- Trạng thái có mặt\n  relation_text TEXT NOT NULL, -- Quan hệ\n  past_experience TEXT, -- Trải nghiệm trước đây\n  interaction_options TEXT -- Lựa chọn tương tác\n);"
    },
    "content": [
      [
        "row_id",
        "Tên",
        "Giới tính",
        "Tuổi",
        "Giới thiệu một câu",
        "Đặc điểm ngoại hình",
        "Trang phục",
        "Địa điểm hiện tại",
        "Trạng thái có mặt",
        "Quan hệ",
        "Trải nghiệm trước đây",
        "Lựa chọn tương tác"
      ]
    ],
    "updateConfig": {
      "uiSentinel": -1,
      "contextDepth": -1,
      "updateFrequency": -1,
      "batchSize": -1,
      "skipFloors": -1,
      "groupId": -1
    },
    "exportConfig": {
      "enabled": true,
      "splitByRow": true,
      "entryName": "Bảng nhân vật quan trọng",
      "entryType": "keyword",
      "keywords": "Tên",
      "preventRecursion": true,
      "injectionTemplate": "",
      "extraIndexEnabled": true,
      "extraIndexEntryName": "Bảng nhân vật quan trọng-Chỉ mục",
      "extraIndexColumns": [
        "Tên",
        "Giới thiệu một câu"
      ],
      "extraIndexColumnModes": {
        "Tên": "both",
        "Giới thiệu một câu": "index_only"
      },
      "extraIndexInjectionTemplate": "Dưới đây là các nhân vật quan trọng đã xuất hiện:\n<Chỉ mục nhân vật quan trọng>\n$1\n</Chỉ mục nhân vật quan trọng>",
      "entryPlacement": {
        "position": "at_depth_as_system",
        "depth": 10000,
        "order": 10000
      },
      "extraIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 10000,
        "order": 8010
      },
      "fixedEntryPlacement": {
        "position": "at_depth_as_system",
        "depth": 10000,
        "order": 99985
      },
      "fixedIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 10000,
        "order": 99986
      }
    },
    "orderNo": 5
  },
  "sheet_summary": {
    "uid": "sheet_summary",
    "name": "Bảng kỷ yếu",
    "sourceData": {
      "note": "Nhật ký cốt truyện theo lượt, sau mỗi lượt tương tác chèn một bản ghi mới (khi xử lý gộp nhiều lượt hội thoại một lần thì hợp nhất thành một bản ghi).\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Mã chỉ mục code_index (bắt buộc, duy nhất, tăng dần 4 chữ số từ AM0001, không được trùng số)\n- Cột 1: Khoảng thời gian time_span (bắt buộc, định dạng YYYY-MM-DD HH:MM ~ YYYY-MM-DD HH:MM)\n- Cột 2: Tổng quan summary (bắt buộc, ≤30 chữ, một câu khái quát sự kiện cốt lõi của lượt này)\n- Cột 3: Kỷ yếu chronicle_text (bắt buộc, 240-480 chữ)\n- Cột 4: Hội thoại quan trọng key_dialogue (có thể để trống; một dòng, không xuống dòng, không dùng nháy kép nửa độ rộng, định dạng “A:lời thoại / B:lời thoại”)\n\n【Quy chuẩn kỷ yếu và hội thoại】\n- Kỷ yếu ghi trung lập, thẳng thắn từ góc nhìn bên thứ ba những sự thật rõ ràng trong chính văn, bỏ tu từ, bỏ hội thoại, không bình luận, không thăng hoa, giữ kết mở (cấm kết khép kiểu “câu chuyện vẫn tiếp diễn”, “quan hệ bước sang giai đoạn mới”, cấm tô đậm cảm xúc cực đoan hoặc diễn giải áp đặt một chiều).\n- Hội thoại quan trọng chỉ trích nguyên văn những lời thoại tạo bước ngoặt, hé lộ thông tin then chốt hoặc tạo thành lời hẹn (thường 3 câu, tối đa 5 câu, tổng ≤150 chữ, loại bỏ chào hỏi, cảm thán).",
      "initNode": "Khi khởi tạo câu chuyện, chèn bản ghi đầu tiên (AM0001) ghi lại sự kiện mở đầu.",
      "deleteNode": "Cấm.",
      "updateNode": "Cấm.",
      "insertNode": "Sau mỗi lượt tương tác chèn một bản ghi mới (khi xử lý gộp nhiều lượt một lần thì hợp nhất thành một bản ghi); code_index, time_span, summary, chronicle_text bắt buộc, key_dialogue có thể để trống nếu không có lời thoại then chốt.\nVí dụ SQL: INSERT INTO chronicle (code_index, time_span, summary, chronicle_text, key_dialogue) VALUES ('AM0002', '2026-03-15 09:00 ~ 2026-03-15 09:30', 'Gặp ở quán trà, xác nhận manh mối mất tích', 'Nội dung kỷ yếu khách quan của lượt này...', 'Lâm Mặc:Đêm qua có người động vào phiếu hàng / Nhân vật chính:Tối nay đến kho đối chiếu');",
      "ddl": "CREATE TABLE chronicle ( -- Bảng kỷ yếu\n  row_id INTEGER PRIMARY KEY, -- Số hàng\n  code_index TEXT NOT NULL UNIQUE CHECK(code_index GLOB 'AM[0-9][0-9][0-9][0-9]'), -- Mã chỉ mục\n  time_span TEXT NOT NULL CHECK(time_span GLOB '????-??-?? ??:?? ~ ????-??-?? ??:??'), -- Khoảng thời gian\n  summary TEXT NOT NULL, -- Tổng quan\n  chronicle_text TEXT NOT NULL, -- Kỷ yếu\n  key_dialogue TEXT -- Hội thoại quan trọng\n);"
    },
    "content": [
      [
        "row_id",
        "Mã chỉ mục",
        "Khoảng thời gian",
        "Tổng quan",
        "Kỷ yếu",
        "Hội thoại quan trọng"
      ]
    ],
    "updateConfig": {
      "uiSentinel": -1,
      "contextDepth": -1,
      "updateFrequency": -1,
      "batchSize": -1,
      "skipFloors": -1,
      "groupId": -1
    },
    "exportConfig": {
      "enabled": true,
      "splitByRow": true,
      "entryName": "Kỷ yếu",
      "entryType": "keyword",
      "keywords": "Mã chỉ mục",
      "preventRecursion": true,
      "injectionTemplate": "<Hồi tưởng ký ức>\n$1\n</Hồi tưởng ký ức>",
      "extraIndexEnabled": true,
      "extraIndexEntryName": "Chỉ mục kỷ yếu",
      "extraIndexColumns": [
        "Mã chỉ mục",
        "Khoảng thời gian",
        "Tổng quan"
      ],
      "extraIndexColumnModes": {
        "Mã chỉ mục": "both",
        "Khoảng thời gian": "both",
        "Tổng quan": "index_only"
      },
      "extraIndexInjectionTemplate": "<Tổng quan sự kiện đã xảy ra>\n$1\n</Tổng quan sự kiện đã xảy ra>",
      "entryPlacement": {
        "position": "at_depth_as_system",
        "depth": 999,
        "order": 10000
      },
      "extraIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 1000,
        "order": 10010
      },
      "fixedEntryPlacement": {
        "position": "at_depth_as_system",
        "depth": 9999,
        "order": 99987
      },
      "fixedIndexPlacement": {
        "position": "at_depth_as_system",
        "depth": 9999,
        "order": 99988
      }
    },
    "orderNo": 10
  }
};
