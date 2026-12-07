export const continuationCopy = {
  panels: {
    conditions: {
      title: "Điều kiện lặp",
      description: "Điều khiển điều kiện viết tiếp và thời gian viết tiếp.",
    },
    prompts: {
      title: "Prompt lặp",
      description:
        "Tự gửi theo thứ tự, gửi hết thì quay vòng từ đầu. Phải điền ít nhất một nội dung mới khởi động được.",
    },
    controls: {
      title: "Điều khiển chạy",
      description:
        "Sau khi khởi động sẽ tự điền prompt tiếp theo và gửi, AI trả lời xong thì tiếp tục. Dừng chỉ dừng phần sau, không ảnh hưởng nội dung đã gửi.",
    },
  },
  workflow: {
    title: "Quy trình cố định",
    description: "Agent chính mỗi lượt chỉ ra quyết định mở đầu, các bước tổng kết, lên kế hoạch, kiểm duyệt và chỉ thị viết sau đó tự chạy theo thứ tự cố định. Ở đây chỉ sửa tham số, prompt sửa trong từng nhóm vai trò bên dưới.",
  },
  composer: {
    title: "Prompt của agent phụ biên soạn chỉ thị viết (instruction-composer)",
    note: "Chạy sau bước lên kế hoạch và kiểm duyệt, chuyên tạo chỉ thị viết cuối cùng của lượt này.",
  },
};
