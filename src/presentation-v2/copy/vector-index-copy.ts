export const vectorIndexCopy = {
  nav: {
    status: "Trạng thái chỉ mục",
    keyword: "Từ khóa",
    api: "Dịch vụ vector",
    prompt: "Prompt",
    recall: "Tham số truy hồi",
    archive: "Lưu trữ và chia khối",
  },
  panels: {
    status: {
      title: "Trạng thái chỉ mục",
      description: "Hiển thị trạng thái chỉ mục hiện tại. Xóa bộ nhớ đệm chỉ xóa dữ liệu tạm; xóa chỉ mục thì cần dựng lại.",
    },
    keyword: {
      title: "Tạo từ khóa",
      description: "Trước khi gửi dùng AI nhẹ tạo từ khóa hỗ trợ truy hồi trí nhớ, thất bại cũng không ảnh hưởng việc gửi bình thường.",
    },
    api: {
      title: "Embedding / Rerank",
      description:
        "Chế độ bảng vector và chế độ giao hỏa dùng chung cấu hình này. Embedding lo lọc sơ các ký ức liên quan; Rerank lo chọn lọc lần hai, tùy chọn ở chế độ giao hỏa, bắt buộc ở chế độ bảng vector.",
    },
    prompt: {
      title: "Prompt tạo từ khóa",
      description: "Điều chỉnh cách AI rút từ khóa, nên giữ mặc định.",
    },
    recall: {
      title: "Tham số truy hồi",
      description:
        "Điều chỉnh kỷ yếu đạt bao nhiêu mục mới bật truy hồi, mỗi lần truy hồi mấy mục và cố định giữ lại mấy mục. Điền sai sẽ tự sửa; nên đặt “Ngưỡng kích hoạt ≥ số gần nhất cố định + số mục truy hồi mỗi lần”.",
    },
    archive: {
      title: "Lưu trữ và chia khối",
      description:
        "Kỷ yếu sau khi lưu sẽ tự chia và lưu trữ. Chia càng nhỏ tìm càng chính xác, nhưng càng nhiều mảnh; giảm số yêu cầu đồng thời sẽ chậm hơn.",
    },
  },
};
