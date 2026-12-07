/**
 * legacy-vi129-snapshots.js — Ảnh chụp văn bản quy tắc của mẫu 8 bảng mặc định bản Việt hoá 1.2.9.
 *
 * Chỉ dùng cho refreshDefaultTableTemplateOnce_ACU: nhận diện chính xác mẫu mặc định tiếng Việt
 * cũ mà người dùng chưa sửa câu nào, để làm mới sang mẫu mặc định hiện hành. Đóng băng, không sửa.
 */
export const LEGACY_TABLE_TEMPLATE_SNAPSHOTS_VI129_ACU = Object.freeze([
  Object.freeze([
    {
      "name": "Bảng dữ liệu toàn cục",
      "headers": [
        "row_id",
        "Trạng thái toàn cục",
        "Địa điểm chi tiết hiện tại",
        "Khu vực phụ hiện tại",
        "Khu vực chính hiện tại",
        "Thời gian cảnh lượt trước",
        "Thời gian đã trôi qua",
        "Thời gian hiện tại"
      ],
      "sourceData": {
        "note": "Ghi lại địa điểm hiện tại của nhân vật chính và các tham số liên quan đến thời gian. Bảng này có đúng một hàng.\n\n【Định nghĩa cột】(Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Trạng thái toàn cục (story_state)\n- Cột 1: Địa điểm chi tiết hiện tại (current_location)\n- Cột 2: Khu vực phụ hiện tại (current_minor_region)\n- Cột 3: Khu vực chính hiện tại (current_major_region)\n- Cột 4: Thời gian cảnh lượt trước (prev_scene_time; NULL khi khởi tạo)\n- Cột 5: Thời gian đã trôi qua (elapsed_time)\n- Cột 6: Thời gian hiện tại (cur_time)\n\n【Ràng buộc bắt buộc】\nGiá trị của Trạng thái toàn cục là chuỗi cố định `Trạng thái toàn cục`, mang tính tiêu đề.\n\nCấp bậc địa điểm từ nhỏ đến lớn: địa điểm chi tiết < khu vực phụ < khu vực chính.\nMỗi trường chỉ ghi tên của cấp đó, không ghép tiền tố của cấp trên.\n√ Địa điểm chi tiết hiện tại điền “Ngự Uyển”\n× Địa điểm chi tiết hiện tại điền “Tokyo-Shinjuku-Ngự Uyển”\n\nĐịnh dạng thời gian:\nprev_scene_time / cur_time: YYYY-MM-DD HH:MM\nelapsed_time: {giá trị} {đơn vị}, nhiều đơn vị nối bằng dấu cách.\nTập đơn vị: [kỷ nguyên, thiên niên kỷ, thế kỷ, năm, tháng, tuần, ngày, giờ, phút]\nVí dụ: \"3 giờ 20 phút\" | \"2 ngày\" | \"3 năm 6 tháng\"\n\nCông thức tính thời gian: cur_time = prev_scene_time + elapsed_time\n- Khi khởi tạo prev_scene_time là NULL, cur_time điền trực tiếp thời gian ban đầu, không cần tính\n- Mỗi lượt tiến triển, gán cur_time của lượt trước cho prev_scene_time, sau đó điền elapsed_time lần này, cuối cùng tính ra cur_time mới",
        "initNode": "Khi khởi tạo câu chuyện, chèn mục duy nhất, ghi lại thời gian và địa điểm mở đầu của người dùng. Cấm sao chép nguyên địa điểm và ngày tháng trong ví dụ.\n\nVí dụ SQL: INSERT INTO global_state (story_state, current_location, current_minor_region, current_major_region, prev_scene_time, elapsed_time, cur_time)\nVALUES ('Trạng thái toàn cục', 'Ngự Uyển', 'Shinjuku', 'Tokyo', NULL, '0 phút', '2026-02-03 09:00');",
        "deleteNode": "Cấm.",
        "updateNode": "Mỗi lượt tiến triển cập nhật prev_scene_time, elapsed_time và cur_time; nếu địa điểm thay đổi thì cập nhật đồng bộ ba trường địa điểm.\n\n【Ràng buộc cập nhật】\nNgoại trừ prev_scene_time có thể là NULL khi khởi tạo, các trường còn lại không được ghi NULL hay chuỗi rỗng.\n\n【Ví dụ SQL cập nhật (bao quát cùng ngày + qua ngày + đổi vị trí)】\nVí dụ SQL (tiến triển trong ngày): UPDATE global_state SET prev_scene_time = '2026-02-03 09:00', elapsed_time = '3 giờ', cur_time = '2026-02-03 12:00' WHERE row_id = 1;\n\nVí dụ SQL (qua ngày): UPDATE global_state SET prev_scene_time = '2026-02-03 23:55', elapsed_time = '20 phút', cur_time = '2026-02-04 00:15' WHERE row_id = 1;\n\nVí dụ SQL (kèm đổi vị trí): UPDATE global_state SET current_location = 'Ga Shinjuku', current_minor_region = 'Shinjuku', current_major_region = 'Tokyo', prev_scene_time = '2026-02-03 12:00', elapsed_time = '30 phút', cur_time = '2026-02-03 12:30' WHERE row_id = 1;",
        "insertNode": "Cấm."
      }
    },
    {
      "name": "Bảng thông tin nhân vật chính",
      "headers": [
        "row_id",
        "Tên",
        "Giới tính",
        "Tuổi",
        "Đặc điểm ngoại hình",
        "Thân phận",
        "Tình trạng gần đây",
        "Địa điểm hiện tại",
        "Tài sản mang theo"
      ],
      "sourceData": {
        "note": "Ghi lại thông tin danh tính cốt lõi của nhân vật chính. Bảng này có đúng một hàng.\n\n【Định nghĩa cột】(Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên (name)\n- Cột 1: Giới tính (gender)\n- Cột 2: Tuổi (age)\n- Cột 3: Đặc điểm ngoại hình (appearance; gồm phong cách ăn mặc thường ngày, viết ấn tượng tổng thể, tránh liệt kê số liệu)\n- Cột 4: Thân phận (identity_text; phân tách bằng dấu phẩy)\n- Cột 5: Tình trạng gần đây (current_condition)\n- Cột 6: Địa điểm hiện tại (location_name)\n- Cột 7: Tài sản mang theo (belongings; có thể để trống)\n\n【Ràng buộc bắt buộc】\n1. Địa điểm hiện tại chỉ ghi tên địa điểm, không kèm tiền tố cấp bậc. Cập nhật đồng bộ khi vị trí thay đổi.\n\n2. Tình trạng gần đây dùng một câu mô tả cảm giác cơ thể, trạng thái cảm xúc hoặc điều đang canh cánh trong lòng của nhân vật chính.\nThời kỳ bình thường điền \"Mọi thứ như thường\", khi có bất thường thì viết thẳng cảm nhận cụ thể, không chồng chất nhãn mác.\n√ Tối qua ngủ không ngon, đầu hơi nặng\n√ Vừa chạy về từ trong mưa, quần áo vẫn còn ướt\n\n3. Tài sản mang theo chỉ ghi những vật có ý nghĩa đang mang trên người, không ghi tài nguyên kiểu game.\n√ Trong ví kẹp vé xem phim lần đầu tiên\n√ Trong túi còn hai viên kẹo vị quýt",
        "initNode": "Khi khởi tạo câu chuyện, chèn mục duy nhất của nhân vật chính.",
        "deleteNode": "Cấm.",
        "updateNode": "Với hàng đã tồn tại, cập nhật khi giá trị trường thay đổi: tuổi, ngoại hình, thân phận, tình trạng gần đây, địa điểm hiện tại, tài sản mang theo.\n\n【Ví dụ SQL cập nhật (tình trạng + đổi vị trí)】\nVí dụ SQL cập nhật (tình trạng thay đổi): UPDATE protagonist_info SET current_condition = 'Mệt mỏi, trầy đầu gối trái', location_name = 'Ngự Uyển' WHERE row_id = 1;\n\nVí dụ SQL cập nhật (tài sản mang theo thay đổi): UPDATE protagonist_info SET belongings = 'Trong ví kẹp vé xem phim lần đầu tiên, trong túi còn hai viên kẹo vị quýt' WHERE row_id = 1;",
        "insertNode": "Cấm."
      }
    },
    {
      "name": "Bảng nhân vật quan trọng",
      "headers": [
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
      ],
      "sourceData": {
        "note": "Ghi lại tất cả nhân vật quan trọng có tác động đến cốt truyện hiện tại.\n\n【Định nghĩa cột】(Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên (name; không được trùng với nhân vật đã có trong bảng)\n- Cột 1: Giới tính (gender)\n- Cột 2: Tuổi (age)\n- Cột 3: Giới thiệu một câu (brief_intro)\n- Cột 4: Đặc điểm ngoại hình (appearance)\n- Cột 5: Trang phục (outfit_text)\n- Cột 6: Địa điểm hiện tại (location_name)\n- Cột 7: Trạng thái có mặt (presence_status; Có mặt/Rời cảnh)\n- Cột 8: Quan hệ (relation_text)\n- Cột 9: Trải nghiệm trước đây (past_experience)\n- Cột 10: Lựa chọn tương tác (interaction_options)\n\n【Ràng buộc bắt buộc】\nbrief_intro chỉ cho phép nội dung thuộc sự thật khách quan, nghiêm cấm xuất hiện bất kỳ nhãn tính cách nào, như \"cởi mở\", \"lạnh lùng\", \"dịu dàng\"...; phạm vi nội dung khách quan bao gồm nhưng không giới hạn: thân phận cốt lõi của nhân vật, hành vi khách quan liên quan chặt chẽ đến cốt truyện, liên hệ khách quan với nhân vật then chốt, đặc điểm cốt lõi không thuộc tính cách.\n√ Điều hành tiệm tạp hóa phía nam thành / từng cứu mạng nhân vật chính / anh ruột của Alice\n× Ông chủ tiệm tạp hóa tính cách cô độc / dịu dàng và từng cứu nhân vật chính / anh trai cố chấp của Alice\n\noutfit_text chỉ ghi các yếu tố nhìn thấy được bên ngoài như quần áo, phụ kiện, trang điểm, vật đang cầm, cấm ghi đặc điểm dung mạo vốn có, khí chất, khí thế và các nội dung phi thị giác khác.\n√ Áo khoác cổ đứng xám đậm phối găng tay da đen / ngón áp út tay trái đeo một chiếc nhẫn bạc hình rắn\n× Toát ra khí thế cao quý, trông giống quân nhân\n\ninteraction_options phải đồng thời tuân theo các yêu cầu sau\n1. Không dùng ngôi thứ nhất \"tôi\"\n2. Bên khởi xướng hành động là nhân vật chính, bên tiếp nhận là nhân vật\n3. Phải là hành động cụ thể, có tính nhập vai, tránh từ đơn khô khan\n√ Hỏi anh ta manh mối vụ mất tích / Giả vờ tình cờ gặp rồi bắt chuyện để moi thông tin / Cố ý làm đổ ly nước để tạo xung đột\n× Trò chuyện / Hỏi thăm\n\n【Quy tắc định dạng relation_text】(bắt buộc)\n1. Định dạng phải là: tên nhân vật:mô tả quan hệ\n   - Phải ghi rõ tiền tố \"tên nhân vật:\", cấm bỏ tên nhân vật mà viết thẳng nội dung quan hệ.\n   - Cùng một nhân vật có nhiều nhãn/mô tả quan hệ thì phân tách các nhãn bằng dấu phẩy tiếng Anh ,\n   - Các nhân vật khác nhau phân tách bằng dấu chấm phẩy tiếng Anh ;\n   - Mô tả quan hệ bỏ đại từ nhân xưng, dùng câu trần thuật ngắn gọn.\n2. Chủ yếu ghi liên hệ khách quan giữa nhân vật này với nhân vật chính và các nhân vật quan trọng khác, ít nhất phải có quan hệ với nhân vật chính.\n   √ Nhân vật chính:từng sửa xe đạp giúp họ,người quen cũ\n   √ Nhân vật chính:quen biết;Alice:bạn cùng phòng kiêm bạn thân\n   √ Nhân vật chính:thân phận hiệu trưởng,chưa từng trực tiếp nói chuyện;Alice:người giám hộ\n   × Từng sửa xe đạp giúp nhân vật chính                    ← thiếu tiền tố tên nhân vật\n   × Nhân vật chính:quen biết;bạn cùng phòng kiêm bạn thân                  ← đoạn thứ hai thiếu tên nhân vật\n   × Nhân vật chính:người quen cũ,Alice:bạn cùng phòng                 ← dùng nhầm dấu phẩy giữa các nhân vật khác nhau\n   × Nhân vật chính:từng sửa xe đạp giúp họ;người quen cũ            ← dùng nhầm dấu chấm phẩy giữa các nhãn của cùng một nhân vật",
        "initNode": "Khi câu chuyện bắt đầu, chèn mục riêng cho mỗi nhân vật quan trọng đã biết hiện tại.\n\n【Ràng buộc định dạng】\nrelation_text phải ghi theo dạng \"tên nhân vật:mô tả quan hệ\"; nhiều mô tả của cùng một nhân vật phân tách bằng dấu phẩy tiếng Anh ,; các nhân vật khác nhau phân tách bằng dấu chấm phẩy tiếng Anh ;.\n\nVí dụ SQL: INSERT INTO important_non_romance (name, gender, age, brief_intro, appearance, outfit_text, location_name, presence_status, relation_text, past_experience, interaction_options) VALUES ('Hiệu trưởng', 'Nam', 60, 'Hiệu trưởng học viện', 'Tóc bạc, cầm gậy, ánh mắt sâu thẳm', 'Áo khoác cổ đứng xám đậm phối găng tay da đen', 'Phòng hiệu trưởng', 'Rời cảnh', 'Nhân vật chính:từng sửa xe đạp giúp họ,người quen cũ;Alice:người giám hộ', 'Nghe nói biết nhiều bí mật của học viện, rất ít khi lộ diện.', 'Hỏi ông manh mối vụ mất tích');",
        "deleteNode": "Mặc định cấm xóa. Nhân vật đã xuất hiện nhưng tạm thời không có cốt truyện, tạm thời rời cảnh, quan hệ thay đổi, thân phận thay đổi đều phải giữ lại trong bảng này, chỉ cập nhật các trường như presence_status, relation_text, past_experience, interaction_options. Chỉ khi nhân vật rõ ràng rời hẳn cốt truyện hiện tại và về sau không cần theo dõi nữa mới được phép xóa.\nVí dụ SQL (rời hẳn và không theo dõi nữa):DELETE FROM important_non_romance WHERE name = 'Alice';",
        "updateNode": "Với nhân vật quan trọng đã tồn tại, cập nhật khi trường thay đổi.\n\n【Ràng buộc định dạng】\nrelation_text phải ghi theo dạng \"tên nhân vật:mô tả quan hệ\"; nhiều mô tả của cùng một nhân vật phân tách bằng dấu phẩy tiếng Anh ,; các nhân vật khác nhau phân tách bằng dấu chấm phẩy tiếng Anh ;.\n\nVí dụ SQL (cập nhật trường thường): UPDATE important_non_romance SET presence_status = 'Rời cảnh', interaction_options = 'Hỏi ông manh mối vụ mất tích' WHERE name = 'Hiệu trưởng';\nVí dụ SQL (một nhân vật nhiều mô tả): UPDATE important_non_romance SET relation_text = 'Nhân vật chính:từng sửa xe đạp giúp họ,gần đây bắt đầu để ý động thái của nhân vật chính' WHERE name = 'Hiệu trưởng';\nVí dụ SQL (quan hệ nhiều nhân vật): UPDATE important_non_romance SET relation_text = 'Nhân vật chính:người quen cũ,tình cũ;Alice:người giám hộ;Kanda:cấp dưới cũ' WHERE name = 'Hiệu trưởng';",
        "insertNode": "Thêm mới khi nhân vật quan trọng mới xuất hiện.\n\n【Ràng buộc định dạng】\nrelation_text phải ghi theo dạng \"tên nhân vật:mô tả quan hệ\"; nhiều mô tả của cùng một nhân vật phân tách bằng dấu phẩy tiếng Anh ,; các nhân vật khác nhau phân tách bằng dấu chấm phẩy tiếng Anh ;. Ít nhất phải có quan hệ với nhân vật chính.\n\nVí dụ SQL: INSERT INTO important_non_romance (name, gender, age, brief_intro, appearance, outfit_text, location_name, presence_status, relation_text, past_experience, interaction_options) VALUES ('Thương nhân chợ đen', 'Nam', 45, 'Điều hành tiệm tạp hóa phía nam thành', 'Mắt trái có vết sẹo dao', 'Áo khoác cổ đứng xám đậm phối găng tay da đen', 'Tiệm tạp hóa phía nam thành', 'Có mặt', 'Nhân vật chính:từng cứu mạng ông ta,nhà cung cấp lâu dài', 'Giao dịch lâu dài ở chợ đen ngầm.', 'Giả vờ tình cờ gặp rồi bắt chuyện để moi thông tin');"
      }
    },
    {
      "name": "Bảng kỹ năng nhân vật chính",
      "headers": [
        "row_id",
        "Tên kỹ năng",
        "Loại kỹ năng",
        "Cấp độ/Giai đoạn",
        "Mô tả hiệu quả"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả kỹ năng mà nhân vật chính có được. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên kỹ năng - Tên của kỹ năng, không được trùng với kỹ năng đã có trong bảng.\n- Cột 1: Loại kỹ năng - Loại của kỹ năng (ví dụ: “Bị động”, “Chủ động”).\n- Cột 2: Cấp độ/Giai đoạn - Cấp độ hoặc giai đoạn hiện tại của kỹ năng.\n- Cột 3: Mô tả hiệu quả - Hiệu quả cụ thể của kỹ năng ở cấp độ hiện tại.",
        "initNode": "Khi khởi tạo game, dựa theo thiết lập để thêm kỹ năng ban đầu cho nhân vật chính.",
        "deleteNode": "Xóa khi kỹ năng bị tước đoạt hoặc thay thế vì cốt truyện.\nVí dụ SQL: DELETE FROM protagonist_skills WHERE skill_name = 'Kỹ năng bị tước đoạt';",
        "updateNode": "Cập nhật cấp độ/giai đoạn và mô tả hiệu quả khi kỹ năng đã có được nâng cấp.\nVí dụ SQL: UPDATE protagonist_skills SET skill_level = 'Lv.3', effect_desc = 'Mô tả hiệu quả mới' WHERE skill_name = 'Hỏa cầu thuật';",
        "insertNode": "Thêm khi nhân vật chính có được kỹ năng mới.\nVí dụ SQL: INSERT INTO protagonist_skills (skill_name, skill_type, skill_level, effect_desc) VALUES ('Kỹ năng mới', 'Chủ động', 'Lv.1', 'Mô tả hiệu quả');"
      }
    },
    {
      "name": "Bảng vật phẩm hành trang",
      "headers": [
        "row_id",
        "Tên vật phẩm",
        "Số lượng",
        "Mô tả/Hiệu quả",
        "Loại"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả vật phẩm, trang bị mà nhân vật chính sở hữu. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên vật phẩm - Tên của vật phẩm, không được trùng với vật phẩm đã có trong bảng.\n- Cột 1: Số lượng - Số lượng đang sở hữu.\n- Cột 2: Mô tả/Hiệu quả - Công dụng hoặc mô tả bối cảnh của vật phẩm.\n- Cột 3: Loại - Loại của vật phẩm (ví dụ: “vũ khí”, “vật tiêu hao”, “đồ linh tinh”).",
        "initNode": "Khi khởi tạo game, dựa theo cốt truyện và thiết lập để thêm các vật phẩm mang theo ban đầu của nhân vật chính.",
        "deleteNode": "Xóa khi vật phẩm bị tiêu hao hết, vứt bỏ hoặc phá hủy.\nVí dụ SQL: DELETE FROM inventory WHERE item_name = 'Vật phẩm đã tiêu hao';\nVí dụ SQL (hàng loạt): DELETE FROM inventory WHERE quantity <= 0;",
        "updateNode": "Cập nhật khi nhận thêm vật phẩm đã có khiến số lượng tăng, hoặc khi trạng thái vật phẩm đã có thay đổi.\nVí dụ SQL: UPDATE inventory SET quantity = quantity + 3 WHERE item_name = 'Thuốc hồi phục';\nVí dụ SQL (nhiều cột): UPDATE inventory SET quantity = quantity - 1, description = 'Đã hỏng' WHERE item_name = 'Kiếm sắt';",
        "insertNode": "Thêm khi nhân vật chính nhận được vật phẩm hoàn toàn mới chưa có trong túi đồ.\nVí dụ SQL: INSERT INTO inventory (item_name, quantity, description, category) VALUES ('Vật phẩm mới', 1, 'Mô tả vật phẩm', 'Đồ linh tinh');"
      }
    },
    {
      "name": "Bảng nhiệm vụ và sự kiện",
      "headers": [
        "row_id",
        "Tên nhiệm vụ",
        "Loại nhiệm vụ",
        "Người giao",
        "Mô tả chi tiết",
        "Tiến độ hiện tại",
        "Thời hạn nhiệm vụ",
        "Phần thưởng",
        "Hình phạt"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả nhiệm vụ đang tiến hành hiện tại. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên nhiệm vụ - Tiêu đề nhiệm vụ, không được trùng với nhiệm vụ đã có trong bảng.\n- Cột 1: Loại nhiệm vụ - “Nhiệm vụ chính” hoặc “Nhiệm vụ phụ”.\n- Cột 2: Người giao - Nhân vật hoặc thế lực giao nhiệm vụ này.\n- Cột 3: Mô tả chi tiết - Mục tiêu và yêu cầu của nhiệm vụ.\n- Cột 4: Tiến độ hiện tại - Mô tả ngắn gọn mức độ hoàn thành nhiệm vụ.\n- Cột 5: Thời hạn nhiệm vụ - Thời gian còn lại để hoàn thành nhiệm vụ.\n- Cột 6: Phần thưởng - Phần thưởng nhận được khi hoàn thành nhiệm vụ.\n- Cột 7: Hình phạt - Hậu quả khi nhiệm vụ thất bại.",
        "initNode": "Khi khởi tạo game, dựa theo cốt truyện và thiết lập để thêm một nhiệm vụ cốt truyện chính.",
        "deleteNode": "Xóa khi nhiệm vụ hoàn thành, thất bại hoặc hết hạn.\nVí dụ SQL: DELETE FROM quests_events WHERE quest_name = 'Nhiệm vụ đã hoàn thành';",
        "updateNode": "Cập nhật khi nhiệm vụ có tiến triển then chốt.\nVí dụ SQL: UPDATE quests_events SET current_progress = 'Đã hoàn thành giai đoạn một', time_limit = 'Còn 3 ngày' WHERE quest_name = 'Giải cứu công chúa';",
        "insertNode": "Thêm khi nhân vật chính nhận hoặc kích hoạt nhiệm vụ chính hoặc nhiệm vụ phụ mới.\nVí dụ SQL: INSERT INTO quests_events (quest_name, quest_type, issuer, detail_desc, current_progress, time_limit, reward, penalty) VALUES ('Nhiệm vụ mới', 'Nhiệm vụ phụ', 'Trưởng làng', 'Mô tả nhiệm vụ', 'Vừa nhận', '7 ngày', '100 vàng', 'Giảm danh vọng');"
      }
    },
    {
      "name": "Bảng kỷ yếu",
      "headers": [
        "row_id",
        "Mã chỉ mục",
        "Khoảng thời gian",
        "Tổng quan",
        "Kỷ yếu",
        "Hội thoại quan trọng"
      ],
      "sourceData": {
        "note": "Nhật ký theo lượt. Sau khi mỗi lượt tương tác kết thúc, chèn ngay một bản ghi mới.\n\n【Định nghĩa cột】(Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Mã chỉ mục (code_index; tăng dần từ AM0001, không được trùng với mã đã có)\n- Cột 1: Khoảng thời gian (time_span)\n- Cột 2: Tổng quan (summary; ≤30 chữ)\n- Cột 3: Kỷ yếu (chronicle_text; 240-480 chữ)\n- Cột 4: Hội thoại quan trọng (key_dialogue; có thể để trống)\n\n【Ràng buộc bắt buộc】\n1. Định dạng mã chỉ mục là AMXXXX, tăng dần từ 0001.\n2. Định dạng khoảng thời gian là \"YYYY-MM-DD HH:MM ~ YYYY-MM-DD HH:MM\", bao phủ khoảng thời gian thực tế của sự kiện lượt này.\n3. Tổng quan dùng một câu khái quát nội dung kỷ yếu lượt này, ≤30 chữ.\n\n4. Quy chuẩn kỷ yếu:\n- Ghi lại mọi điều xảy ra trong chính văn theo góc nhìn bên thứ ba trung lập khách quan, loại bỏ mọi biện từ và hội thoại. Không lạm dụng miêu tả môi trường, không phân tích chi tiết hành động, không bình luận, không trữ tình, không nâng tầm ý nghĩa.\n- Dùng từ thẳng thắn, đời thường, tránh lối nói trang trọng (như “đạt được thỏa thuận”, “xác lập kế hoạch”).\n- Phần kết bắt buộc để mở, kết thúc trong dòng chảy tự nhiên của sự kiện, không được tổng kết trạng thái hay khép lại kiểu đóng.\nVí dụ vi phạm: Câu chuyện vẫn tiếp diễn / Một chương mới mở ra / Quan hệ hai người bước sang giai đoạn mới / Tương lai đang chờ họ.\n- Nhiều lượt tương tác được gộp thành một bản ghi.\n- Nội dung cấm: cảm xúc cực đoan (suy sụp, cuồng hỉ, tuyệt vọng...), cường điệu, ví von, nâng tầm, tổng kết cảm xúc, dục vọng thống trị, dục vọng kiểm soát, kết thúc mang tính tổng kết.\n\n5. Hội thoại quan trọng chỉ trích lời thoại nguyên văn trực tiếp thúc đẩy bước ngoặt cốt truyện, tiết lộ thông tin then chốt, thay đổi quan hệ/quyết định của nhân vật hoặc cấu thành lời hứa/lời thề/giao ước, ghi rõ người nói. Loại trừ xã giao, lặp lại, cảm thán cảm xúc. Thường 3 câu, tối đa 5 câu, tổng token không quá 150.",
        "initNode": "Khi khởi tạo câu chuyện, chèn một bản ghi mới để ghi lại cốt truyện.",
        "deleteNode": "Cấm.",
        "updateNode": "Cấm.",
        "insertNode": "Sau khi mỗi lượt tương tác kết thúc, chèn một bản ghi mới.\n\n【Quy chuẩn điền】\ncode_index, time_span, summary, chronicle_text phải được điền đầy đủ, không được để trống hay ghi NULL.\ntime_span bắt buộc có định dạng YYYY-MM-DD HH:MM ~ YYYY-MM-DD HH:MM.\ncode_index bắt buộc có dạng mã bốn chữ số như AM0001, và không được trùng với mã đã có.\n\nVí dụ SQL：INSERT INTO chronicle (code_index, time_span, summary, chronicle_text, key_dialogue) VALUES ('AM0036', '2026-02-04 08:00 ~ 2026-02-04 08:30', 'Tóm tắt trong một câu', 'Nội dung kỷ yếu của lượt này...', NULL);"
      }
    },
    {
      "name": "Bảng lựa chọn",
      "headers": [
        "row_id",
        "Lựa chọn 1",
        "Lựa chọn 2",
        "Lựa chọn 3",
        "Lựa chọn 4"
      ],
      "sourceData": {
        "note": "Ghi lại các lựa chọn hành động mà nhân vật chính có thể thực hiện mỗi lượt. Bảng này có đúng một hàng. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Lựa chọn 1 – Dùng ngôi thứ ba mô tả hành động hợp lý nhân vật chính có thể làm, thiên về chiến lược hoặc đẩy cốt truyện.\n- Cột 1: Lựa chọn 2 – Dùng ngôi thứ ba mô tả hành động trung lập nhân vật chính có thể làm, không thiên về lập trường nào.\n- Cột 2: Lựa chọn 3 – Dùng ngôi thứ ba mô tả hành động thiện chí nhân vật chính có thể làm, thể hiện sự giúp đỡ, bảo vệ hoặc xoa dịu.\n- Cột 3: Lựa chọn 4 – Dùng ngôi thứ ba mô tả hành động liên quan đến NSFW nhân vật chính có thể làm, nhưng phải phù hợp logic cốt truyện, không được nói thay nhân vật chính.\nTất cả lựa chọn phải dùng ngôi thứ ba (như “Nhân vật chính thử...”, “Nhân vật chính quyết định...”), không được phát ngôn thay nhân vật chính; phải bám sát cốt truyện hiện tại; bốn lựa chọn cần phong cách rõ ràng, không trùng lặp.",
        "initNode": "Khi khởi tạo game, tạo bốn lựa chọn ban đầu.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Sau mỗi lượt tương tác bắt buộc cập nhật bảng này, dựa trên cốt truyện hiện tại tạo bốn lựa chọn mới để ghi đè nội dung cũ.\nVí dụ SQL: UPDATE options SET option_1 = 'Lựa chọn một mới', option_2 = 'Lựa chọn hai mới', option_3 = 'Lựa chọn ba mới', option_4 = 'Lựa chọn bốn mới' WHERE row_id = 1;",
        "insertNode": "Cấm thao tác."
      }
    }
  ]),
  Object.freeze([
    {
      "name": "Bảng dữ liệu toàn cục",
      "headers": [
        "row_id",
        "Địa điểm hiện tại của nhân vật chính",
        "Thời gian hiện tại",
        "Thời gian cảnh lượt trước",
        "Thời gian đã trôi qua"
      ],
      "sourceData": {
        "note": "Ghi lại địa điểm hiện tại của nhân vật chính và các tham số liên quan đến thời gian. Bảng này có đúng một hàng. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Địa điểm hiện tại của nhân vật chính - Tên cảnh cụ thể nơi nhân vật chính đang ở.\n- Cột 1: Thời gian hiện tại - Thời gian hiện tại trong thế giới game. Định dạng: “YYYY-MM-DD HH:MM”, khi khởi tạo nếu cốt truyện không nêu rõ ngày giờ cụ thể thì phải tự đặt một ngày giờ rõ ràng dựa trên thế giới quan và thiết lập.\n- Cột 2: Thời gian cảnh lượt trước - Thời gian khi lượt tương tác trước kết thúc.\n- Cột 3: Thời gian đã trôi qua - Mô tả bằng văn bản được tính từ thời gian hiện tại và thời gian lượt trước (ví dụ: “vài phút”).",
        "initNode": "Chèn một bản ghi về trạng thái thế giới hiện tại.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Khi nhân vật chính rời khỏi khu vực hiện tại thì cập nhật địa điểm. Mỗi lượt bắt buộc cập nhật thời gian.\nVí dụ SQL: UPDATE global_state SET current_location = 'Địa điểm mới', prev_scene_time = cur_time, cur_time = '2024-03-15 16:00', elapsed_time = 'khoảng 1 giờ' WHERE row_id = 1;",
        "insertNode": "Cấm thao tác."
      }
    },
    {
      "name": "Bảng thông tin nhân vật chính",
      "headers": [
        "row_id",
        "Tên nhân vật",
        "Giới tính/Tuổi",
        "Đặc điểm ngoại hình",
        "Nghề nghiệp/Thân phận",
        "Trải nghiệm trước đây",
        "Đặc điểm tính cách"
      ],
      "sourceData": {
        "note": "Ghi lại thông tin danh tính cốt lõi của nhân vật chính. Bảng này có đúng một hàng. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên nhân vật - Tên của nhân vật chính.\n- Cột 1: Giới tính/Tuổi - Giới tính sinh lý và tuổi của nhân vật chính.\n- Cột 2: Đặc điểm ngoại hình - Mô tả khách quan bằng văn bản về ngoại hình nhân vật chính.\n- Cột 3: Nghề nghiệp/Thân phận - Vai trò chính của nhân vật chính trong xã hội.\n- Cột 4: Trải nghiệm trước đây - Ghi lại câu chuyện nền và các trải nghiệm then chốt về sau của nhân vật chính, cập nhật tăng dần theo cốt truyện, không quá 300 chữ, vượt quá thì phải nén lại.\n- Cột 5: Đặc điểm tính cách - Khái quát tính cách cốt lõi của nhân vật chính.",
        "initNode": "Khi khởi tạo game, chèn mục duy nhất của nhân vật chính.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Cột 'Trải nghiệm trước đây' được cập nhật tăng dần liên tục theo diễn biến cốt truyện; cập nhật khi các trạng thái của nhân vật chính thay đổi.\nVí dụ SQL: UPDATE protagonist_info SET past_experience = 'Nội dung trải nghiệm sau khi cập nhật', occupation = 'Nghề nghiệp mới' WHERE row_id = 1;",
        "insertNode": "Cấm thao tác."
      }
    },
    {
      "name": "Bảng nhân vật quan trọng",
      "headers": [
        "row_id",
        "Tên",
        "Giới tính/Tuổi",
        "Giới thiệu một câu",
        "Đặc điểm ngoại hình",
        "Vật phẩm quan trọng đang giữ",
        "Đã rời cảnh",
        "Trải nghiệm trước đây"
      ],
      "sourceData": {
        "note": "Ghi lại thông tin chi tiết và trạng thái động của tất cả NPC quan trọng. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên - Tên của NPC, không được trùng với nhân vật đã có trong bảng.\n- Cột 1: Giới tính/Tuổi - Giới tính sinh lý và tuổi của NPC.\n- Cột 2: Giới thiệu một câu – Dùng không quá 15 chữ để khái quát thân phận, bối cảnh nhân vật, không kèm đánh giá chủ quan.\n- Cột 3: Đặc điểm ngoại hình - Mô tả chi tiết ngoại hình và trang phục hiện tại của NPC; với nhân vật nữ có thể mô tả vóc dáng; với nhân vật nam không cần mô tả.\n- Cột 4: Vật phẩm quan trọng đang giữ - Danh sách vật phẩm then chốt NPC sở hữu, phân tách bằng dấu chấm phẩy.\n- Cột 5: Đã rời cảnh - Xác định nhân vật này có thể tương tác trực tiếp với nhân vật chính hay không, điền “Có” hoặc “Không”.\n- Cột 6: Trải nghiệm trước đây - Ghi lại bối cảnh nhân vật và các sự kiện then chốt, cập nhật tăng dần theo cốt truyện, không quá 300 chữ, vượt quá thì phải nén lại.",
        "initNode": "Khi khởi tạo game, chèn một mục riêng cho mỗi nhân vật quan trọng đang có mặt.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Cập nhật khi trạng thái, quan hệ, suy nghĩ hoặc trải nghiệm của nhân vật đã có thay đổi; nếu nhân vật chết thì phải ghi chú (đã chết) bên cạnh tên.\nVí dụ SQL: UPDATE important_characters SET is_absent = 'Có', past_experience = 'Trải nghiệm mới thêm...' WHERE name = 'Tên nhân vật';",
        "insertNode": "Thêm khi có nhân vật quan trọng chưa được ghi lại xuất hiện trong cốt truyện.\nVí dụ SQL: INSERT INTO important_characters (name, gender_age, brief_intro, appearance, key_items, is_absent, past_experience) VALUES ('Tên nhân vật', 'Nữ/20', 'Giới thiệu', 'Mô tả ngoại hình', 'Vật phẩm', 'Không', 'Trải nghiệm');"
      }
    },
    {
      "name": "Bảng kỹ năng nhân vật chính",
      "headers": [
        "row_id",
        "Tên kỹ năng",
        "Loại kỹ năng",
        "Cấp độ/Giai đoạn",
        "Mô tả hiệu quả"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả kỹ năng mà nhân vật chính có được. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên kỹ năng - Tên của kỹ năng, không được trùng với kỹ năng đã có trong bảng.\n- Cột 1: Loại kỹ năng - Loại của kỹ năng (ví dụ: “Bị động”, “Chủ động”).\n- Cột 2: Cấp độ/Giai đoạn - Cấp độ hoặc giai đoạn hiện tại của kỹ năng.\n- Cột 3: Mô tả hiệu quả - Hiệu quả cụ thể của kỹ năng ở cấp độ hiện tại.",
        "initNode": "Khi khởi tạo game, dựa theo thiết lập để thêm kỹ năng ban đầu cho nhân vật chính.",
        "deleteNode": "Xóa khi kỹ năng bị tước đoạt hoặc thay thế vì cốt truyện.\nVí dụ SQL: DELETE FROM protagonist_skills WHERE skill_name = 'Kỹ năng bị tước đoạt';",
        "updateNode": "Cập nhật cấp độ/giai đoạn và mô tả hiệu quả khi kỹ năng đã có được nâng cấp.\nVí dụ SQL: UPDATE protagonist_skills SET skill_level = 'Lv.3', effect_desc = 'Mô tả hiệu quả mới' WHERE skill_name = 'Hỏa cầu thuật';",
        "insertNode": "Thêm khi nhân vật chính có được kỹ năng mới.\nVí dụ SQL: INSERT INTO protagonist_skills (skill_name, skill_type, skill_level, effect_desc) VALUES ('Kỹ năng mới', 'Chủ động', 'Lv.1', 'Mô tả hiệu quả');"
      }
    },
    {
      "name": "Bảng vật phẩm hành trang",
      "headers": [
        "row_id",
        "Tên vật phẩm",
        "Số lượng",
        "Mô tả/Hiệu quả",
        "Loại"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả vật phẩm, trang bị mà nhân vật chính sở hữu. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên vật phẩm - Tên của vật phẩm, không được trùng với vật phẩm đã có trong bảng.\n- Cột 1: Số lượng - Số lượng đang sở hữu.\n- Cột 2: Mô tả/Hiệu quả - Công dụng hoặc mô tả bối cảnh của vật phẩm.\n- Cột 3: Loại - Loại của vật phẩm (ví dụ: “vũ khí”, “vật tiêu hao”, “đồ linh tinh”).",
        "initNode": "Khi khởi tạo game, dựa theo cốt truyện và thiết lập để thêm các vật phẩm mang theo ban đầu của nhân vật chính.",
        "deleteNode": "Xóa khi vật phẩm bị tiêu hao hết, vứt bỏ hoặc phá hủy.\nVí dụ SQL: DELETE FROM inventory WHERE item_name = 'Vật phẩm đã tiêu hao';\nVí dụ SQL (hàng loạt): DELETE FROM inventory WHERE quantity <= 0;",
        "updateNode": "Cập nhật khi nhận thêm vật phẩm đã có khiến số lượng tăng, hoặc khi trạng thái vật phẩm đã có thay đổi.\nVí dụ SQL: UPDATE inventory SET quantity = quantity + 3 WHERE item_name = 'Thuốc hồi phục';\nVí dụ SQL (nhiều cột): UPDATE inventory SET quantity = quantity - 1, description = 'Đã hỏng' WHERE item_name = 'Kiếm sắt';",
        "insertNode": "Thêm khi nhân vật chính nhận được vật phẩm hoàn toàn mới chưa có trong túi đồ.\nVí dụ SQL: INSERT INTO inventory (item_name, quantity, description, category) VALUES ('Vật phẩm mới', 1, 'Mô tả vật phẩm', 'Đồ linh tinh');"
      }
    },
    {
      "name": "Bảng nhiệm vụ và sự kiện",
      "headers": [
        "row_id",
        "Tên nhiệm vụ",
        "Loại nhiệm vụ",
        "Người giao",
        "Mô tả chi tiết",
        "Tiến độ hiện tại",
        "Thời hạn nhiệm vụ",
        "Phần thưởng",
        "Hình phạt"
      ],
      "sourceData": {
        "note": "Ghi lại tất cả nhiệm vụ đang tiến hành hiện tại. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Tên nhiệm vụ - Tiêu đề nhiệm vụ, không được trùng với nhiệm vụ đã có trong bảng.\n- Cột 1: Loại nhiệm vụ - “Nhiệm vụ chính” hoặc “Nhiệm vụ phụ”.\n- Cột 2: Người giao - Nhân vật hoặc thế lực giao nhiệm vụ này.\n- Cột 3: Mô tả chi tiết - Mục tiêu và yêu cầu của nhiệm vụ.\n- Cột 4: Tiến độ hiện tại - Mô tả ngắn gọn mức độ hoàn thành nhiệm vụ.\n- Cột 5: Thời hạn nhiệm vụ - Thời gian còn lại để hoàn thành nhiệm vụ.\n- Cột 6: Phần thưởng - Phần thưởng nhận được khi hoàn thành nhiệm vụ.\n- Cột 7: Hình phạt - Hậu quả khi nhiệm vụ thất bại.",
        "initNode": "Khi khởi tạo game, dựa theo cốt truyện và thiết lập để thêm một nhiệm vụ cốt truyện chính.",
        "deleteNode": "Xóa khi nhiệm vụ hoàn thành, thất bại hoặc hết hạn.\nVí dụ SQL: DELETE FROM quests_events WHERE quest_name = 'Nhiệm vụ đã hoàn thành';",
        "updateNode": "Cập nhật khi nhiệm vụ có tiến triển then chốt.\nVí dụ SQL: UPDATE quests_events SET current_progress = 'Đã hoàn thành giai đoạn một', time_limit = 'Còn 3 ngày' WHERE quest_name = 'Giải cứu công chúa';",
        "insertNode": "Thêm khi nhân vật chính nhận hoặc kích hoạt nhiệm vụ chính hoặc nhiệm vụ phụ mới.\nVí dụ SQL: INSERT INTO quests_events (quest_name, quest_type, issuer, detail_desc, current_progress, time_limit, reward, penalty) VALUES ('Nhiệm vụ mới', 'Nhiệm vụ phụ', 'Trưởng làng', 'Mô tả nhiệm vụ', 'Vừa nhận', '7 ngày', '100 vàng', 'Giảm danh vọng');"
      }
    },
    {
      "name": "Bảng kỷ yếu",
      "headers": [
        "row_id",
        "Khoảng thời gian",
        "Địa điểm",
        "Kỷ yếu",
        "Tổng quan",
        "Mã chỉ mục"
      ],
      "sourceData": {
        "note": "Nhật ký theo lượt, sau mỗi lượt tương tác phải chèn ngay một bản ghi mới. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Khoảng thời gian - Khoảng thời gian chính xác diễn ra sự kiện của lượt này.\n- Cột 1: Địa điểm - Địa điểm diễn ra sự kiện của lượt này, mô tả từ lớn đến nhỏ.\n- Cột 2: Kỷ yếu - Ghi lại sự kiện của lượt này một cách khách quan theo góc nhìn bên thứ ba, không thêm suy đoán, ngôn ngữ cảm xúc, diễn giải tiêu cực hay phán đoán chủ quan. Nội dung phải dựa trên các sự việc đã xảy ra rõ ràng trong chính văn, không bổ sung tình tiết chưa xuất hiện, không dưới 300 chữ, phần kết cấm tổng kết hoặc nâng tầm ý nghĩa.\n- Cột 3: Tổng quan - Trong vòng 30 chữ, một câu tóm tắt nội dung kỷ yếu.\n- Cột 4: Mã chỉ mục - Định dạng AMXXXX, XXXX tăng dần từ 0001, không được trùng với mã đã có.\n",
        "initNode": "Khi khởi tạo câu chuyện, chèn một bản ghi mới để ghi lại cốt truyện khởi tạo.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Cấm thao tác.",
        "insertNode": "Sau mỗi lượt tương tác, chèn một bản ghi mới.\nĐịnh dạng khoảng thời gian bắt buộc là YYYY-MM-DD HH:MM ~ YYYY-MM-DD HH:MM.\nVí dụ SQL: INSERT INTO chronicle (time_span, location, chronicle_text, summary, code_index) VALUES ('2024-03-15 14:00 ~ 2024-03-15 15:00', 'Vương thành·Quảng trường trung tâm', 'Nội dung kỷ yếu của lượt này...', 'Tóm tắt trong một câu', 'AM0002');"
      }
    },
    {
      "name": "Bảng lựa chọn",
      "headers": [
        "row_id",
        "Lựa chọn 1",
        "Lựa chọn 2",
        "Lựa chọn 3",
        "Lựa chọn 4"
      ],
      "sourceData": {
        "note": "Ghi lại các lựa chọn hành động mà nhân vật chính có thể thực hiện mỗi lượt. Bảng này có đúng một hàng. (Số cột đánh số từ 0, khớp với chỉ số cột trong dữ liệu bảng)\n- Cột 0: Lựa chọn 1 – Dùng ngôi thứ ba mô tả hành động hợp lý nhân vật chính có thể làm, thiên về chiến lược hoặc đẩy cốt truyện.\n- Cột 1: Lựa chọn 2 – Dùng ngôi thứ ba mô tả hành động trung lập nhân vật chính có thể làm, không thiên về lập trường nào.\n- Cột 2: Lựa chọn 3 – Dùng ngôi thứ ba mô tả hành động thiện chí nhân vật chính có thể làm, thể hiện sự giúp đỡ, bảo vệ hoặc xoa dịu.\n- Cột 3: Lựa chọn 4 – Dùng ngôi thứ ba mô tả hành động liên quan đến NSFW nhân vật chính có thể làm, nhưng phải phù hợp logic cốt truyện, không được nói thay nhân vật chính.\nTất cả lựa chọn phải dùng ngôi thứ ba (như “Nhân vật chính thử...”, “Nhân vật chính quyết định...”), không được phát ngôn thay nhân vật chính; phải bám sát cốt truyện hiện tại; bốn lựa chọn cần phong cách rõ ràng, không trùng lặp.",
        "initNode": "Khi khởi tạo game, tạo bốn lựa chọn ban đầu.",
        "deleteNode": "Cấm xóa.",
        "updateNode": "Sau mỗi lượt tương tác bắt buộc cập nhật bảng này, dựa trên cốt truyện hiện tại tạo bốn lựa chọn mới để ghi đè nội dung cũ.\nVí dụ SQL: UPDATE options SET option_1 = 'Lựa chọn một mới', option_2 = 'Lựa chọn hai mới', option_3 = 'Lựa chọn ba mới', option_4 = 'Lựa chọn bốn mới' WHERE row_id = 1;",
        "insertNode": "Cấm thao tác."
      }
    }
  ]),
]);
