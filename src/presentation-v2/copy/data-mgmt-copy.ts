export const dataMgmtCopy = {
  panels: {
    isolation: {
      title: "Cách ly dữ liệu (đã ngừng dùng)",
      description:
        "Cô lập theo nhãn đã ngừng dùng, để trống là được. Mã cô lập cũ chỉ giữ lại để đọc dữ liệu lịch sử.",
    },
    backup: {
      title: "Sao lưu và khôi phục",
      description:
        "Dùng để sao lưu và khôi phục Checkpoint của cuộc trò chuyện hiện tại, và chẩn đoán khôi phục dữ liệu bảng V2. Các nhánh Swipe khác nhau của cùng một tầng AI dùng chung một bản dữ liệu bảng.",
      sqliteRuntime: {
        title: "Chẩn đoán runtime SQLite",
        description:
          "Hiển thị trạng thái chạy của cuộc trò chuyện hiện tại. Khởi tạo lại chỉ dựng lại dữ liệu trong bộ nhớ, không sửa cuộc trò chuyện, Checkpoint, mẫu hay sổ thế giới.",
        reloadLabel: "Khởi tạo lại runtime SQLite của cuộc trò chuyện hiện tại",
        reloadSuccess: "Đã khởi tạo lại runtime SQLite trong bộ nhớ của cuộc trò chuyện hiện tại.",
        reloadDegraded: "Runtime SQLite trong bộ nhớ sau khi khởi tạo lại đã giảm cấp về JSON gốc; hãy xem「Công cụ nâng cao → Nhật ký chạy」.",
        reloadFailed: "Khởi tạo lại runtime SQLite trong bộ nhớ thất bại; hãy xem「Công cụ nâng cao → Nhật ký chạy」.",
        healthSnapshot: {
          status: "Trạng thái",
          expectedMode: "Chế độ mong đợi",
          activeMode: "Chế độ thực tế",
          source: "Nguồn tải",
          loadToken: "Số thứ tự tải",
          failureCode: "Mã lỗi",
          unavailable: "Không có",
        },
      },
    },
    cleanup: {
      title: "Xóa và dọn dẹp",
      description:
        "Dùng để dọn dữ liệu bảng cục bộ của cuộc trò chuyện hiện tại, hoặc khôi phục mẫu và prompt về mặc định, không ảnh hưởng nội dung trò chuyện. Chính sách giữ lại tự động sẽ dọn tầng cũ sau khi cập nhật tự động; nút xóa sẽ xóa ngay theo phạm vi đã chọn.",
    },
  },
};
