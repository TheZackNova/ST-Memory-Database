export const formFillCopy = {
  nav: {
    status: "Trạng thái bảng",
    update: "Cập nhật tự động",
    manual: "Điền bảng thủ công",
    filter: "Lọc theo thẻ",
    prompt: "Prompt",
  },
  panels: {
    status: {
      title: "Trạng thái bảng",
      description:
        "Xem tiến độ cập nhật bảng. Khi cập nhật bị gián đoạn, có thể dựa vào “Lần cập nhật trước” để chỉnh “Cài đặt cập nhật tự động”.",
    },
    update: {
      title: "Cài đặt cập nhật tự động",
      description: "Điều chỉnh các tham số của điền bảng tự động. Bình thường không cần sửa tham số nâng cao.",
    },
    filter: {
      title: "Lọc theo thẻ",
      description:
        "Lọc nội dung theo thẻ để tăng độ chính xác điền bảng. Trích xuất chỉ giữ phạm vi chỉ định, loại trừ sẽ bỏ phạm vi chỉ định.",
    },
    prompt: {
      title: "Prompt điền bảng",
      description:
        "Điều chỉnh cách AI hiểu và ghi vào bảng. Nên giữ mặc định hoặc nhập prompt điền bảng của người khác, không khuyến khích tự sửa.",
    },
    manual: {
      title: "Điền bảng thủ công",
      description:
        "Có thể điền lại các bảng đã chọn theo phạm vi chỉ định, hoặc điền bù nhanh phần đã bỏ sót trước đó. Dùng API trong “Cài đặt cập nhật tự động”.",
      runLabel: "Chạy điền bảng thủ công",
      catchUpLabel: "Bắt kịp một chạm phần chưa điền",
      catchUpBusyLabel: "Đang điền bù…",
      catchUpBoundary:
        "Chỉ điền nội dung mới sau lần trước của mỗi bảng, phần đã điền sẽ không điền lại.",
      syncPending: "Dữ liệu điền bù đã được lưu, nhưng sổ thế giới chưa đồng bộ được.",
      syncRetryLabel: "Chỉ thử đồng bộ lại",
    },
  },
};
