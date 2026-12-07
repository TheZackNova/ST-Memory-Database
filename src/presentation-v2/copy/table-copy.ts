export const tableCopy = {
  panels: {
    templatePreset: {
      title: "Preset mẫu bảng",
      description:
        "Hộp thả xuống để đổi mẫu bảng hiện tại, bấm ngôi sao để đặt làm mặc định toàn cục. Có thể xuất thẳng mẫu đang có hiệu lực (đã sửa trong trình chỉnh sửa nhưng chưa lưu vào thư viện preset thì xuất bản đã sửa). Preset mặc định có sẵn không sửa được, hãy dùng “Tạo mới từ mặc định”.",
    },
    injectionTarget: {
      title: "Sổ thế giới đích để ghi",
      description:
        "Sổ thế giới để ghi dữ liệu bảng. Mặc định chọn sổ thế giới chính của thẻ nhân vật, cũng có thể chọn khác; thẻ nhân vật chưa có sổ thế giới thì cần tạo mới và liên kết trước.",
    },
    entries: {
      title: "Mục sổ thế giới bổ sung",
      description:
        "Các mục sổ thế giới gửi kèm cho AI tham khảo khi điền bảng. Mặc định theo thẻ nhân vật, cũng có thể chỉ định thủ công và bật tắt riêng, không ảnh hưởng “Sổ thế giới đích để ghi”.",
    },
  },
  worldbook: {
    emptyDefault: "Sổ thế giới đã chọn không có mục nào để hiển thị.",
    emptyCharacter:
      "Không tìm thấy sổ thế giới của thẻ nhân vật. Mở cuộc trò chuyện sẽ hiển thị các mục, cũng có thể tự chọn một sổ.",
    emptyManual: "Hãy chọn một sổ thế giới trước.",
  },
};
