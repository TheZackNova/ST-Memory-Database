export const plotCopy = {
  pageTitle: "Đẩy cốt truyện",
  unsupported: (modeLabel: string) => `Chế độ điền bảng hiện tại là「${modeLabel}」, không hỗ trợ và cũng không cần đẩy cốt truyện.`,
  nav: { settings: "Đẩy cốt truyện", preset: "Preset đẩy cốt truyện", worldbook: "Sổ thế giới đẩy cốt truyện" },
  controls: {
    title: "Đẩy cốt truyện",
    description: "Chế độ truy hồi logic bằng mô hình LLM và chế độ giao hỏa dựa vào đẩy cốt truyện để phân tích trí nhớ trước khi tạo nội dung chính. Khi tắt vẫn giữ truy hồi bảng, nhưng không lập kế hoạch cốt truyện nữa.",
    enableLabel: "Bật đẩy cốt truyện",
    enableHint: "Khi tắt sẽ không gọi thêm AI trước khi viết nội dung chính, các chức năng trí nhớ khác không đổi.",
    disguiseDisabledLabel: "Bỏ ngụy trang khi gửi",
    disguiseDisabledHint: "Mặc định tắt. Khi bật, lời bạn gửi sẽ ở lại trong ô nhập chờ đẩy cốt truyện chạy xong mới gửi, không hiển thị tầng tạm; nếu thất bại hoặc dừng thủ công thì hủy gửi.",
  },
  panels: {
    preset: {
      title: "Preset đẩy cốt truyện",
      description:
        "Dùng hộp thả xuống để đổi preset đẩy cốt truyện, bấm ngôi sao để đặt làm mặc định toàn cục. Preset mặc định có sẵn không sửa trực tiếp được, hãy dùng “Tạo mới từ mặc định”. Một preset có thể chứa nhiều tác vụ, hỗ trợ chạy đồng thời hoặc theo thứ tự.",
    },
    worldbook: {
      title: "Sổ thế giới đẩy cốt truyện",
      description:
        "Sổ thế giới mà đẩy cốt truyện tham khảo, mặc định theo sổ thế giới chính của thẻ nhân vật, cũng có thể chỉ định thủ công. Khi bật chế độ Agent, Agent sẽ quyết định cho qua những mục sổ thế giới nào.",
    },
  },
  worldbook: {
    emptyDefault: "Sổ thế giới đã chọn không có mục nào để hiển thị.",
    emptyCharacter:
      "Không tìm thấy sổ thế giới của thẻ nhân vật. Mở cuộc trò chuyện sẽ hiển thị các mục, cũng có thể tự chọn một sổ.",
    emptyManual: "Hãy chọn một sổ thế giới trước.",
  },
  agentControl: {
    title: "Điều khiển tổng sổ thế giới của Agent",
    description: "Bật/tắt trạng thái Agent tiếp quản. Khi bật, Agent quyết định cho qua những mục sổ thế giới nào; bấm “Dọn dẹp và khởi tạo” sẽ khôi phục sổ thế giới và tắt tiếp quản.",
    modes: { disabled: "Tắt", passive: "Chỉ quan sát", agent: "Agent tiếp quản" },
    modeChanged: {
      disabled: "Chế độ sổ thế giới của Agent đã tắt.",
      passive: "Sổ thế giới của Agent đã chuyển sang chế độ chỉ quan sát.",
      agent: "Sổ thế giới của Agent đã chuyển sang chế độ tiếp quản.",
    },
    status: {
      inactive: "Lọc khi chạy chưa bật",
      active: () => "Lọc khi chạy đã bật",
    },
    config: {
      status: (state: { source: string; bookName?: string; writableBookName?: string; reason?: string }) => {
        if (state.source === "worldbook" && state.bookName) return `Cấu hình được lưu trong sổ thế giới: ${state.bookName}`;
        if (state.source === "legacy_settings") {
          return state.writableBookName
            ? `Đang dùng cấu hình toàn cục cũ; lần lưu tiếp theo sẽ ghi vào sổ thế giới: ${state.writableBookName}`
            : "Đang dùng cấu hình toàn cục cũ; hiện không tìm thấy sổ thế giới có thể ghi, không thể lưu thành cấu hình cấp thẻ.";
        }
        if (state.writableBookName) return `Đang dùng cấu hình mặc định; sau khi lưu sẽ ghi vào sổ thế giới: ${state.writableBookName}`;
        return "Đang dùng cấu hình mặc định; không tìm thấy sổ thế giới có thể ghi, không thể lưu cấu hình Agent cấp thẻ.";
      },
      saveFailed: (reason: string) => reason === "no_config_host_book"
        ? "Không tìm thấy sổ thế giới có thể ghi, cấu hình Agent cấp thẻ chưa được lưu."
        : `Lưu cấu hình Agent cấp thẻ thất bại: ${reason || "Lý do không rõ"}`,
    },
    apiPresets: {
      decisionLabel: "API quyết định của Agent",
      decisionHint: "API mà Agent dùng để chọn mục sổ thế giới, để trống thì dùng API hiện tại.",
      skillLabel: "API Skill hóa của Agent",
      skillHint: "API dùng cho “Skill hóa nhanh” để tạo phần giới thiệu mục, để trống thì dùng API hiện tại.",
      followCurrentLabel: "Dùng cấu hình API hiện tại",
    },
    restore: {
      button: "Dọn dẹp và khởi tạo",
      confirm: {
        title: "Dọn dẹp và khởi tạo trạng thái sổ thế giới của Agent",
        message: "Khôi phục các mục sổ thế giới bị Agent sửa, tắt chế độ Agent và xóa bản ghi nội bộ, lần dùng sau sẽ khởi tạo lại.",
        confirmLabel: "Xác nhận dọn dẹp và khởi tạo",
        cancelLabel: "Hủy",
      },
      success: () => "Đã dọn dẹp và khởi tạo trạng thái sổ thế giới của Agent; chế độ Agent đã tắt, lần dùng sau sẽ được khởi tạo lại.",
      noop: "Không có snapshot hay trạng thái nội bộ nào của Agent cần khôi phục; chế độ Agent đã tắt.",
      error: "Dọn dẹp và khởi tạo trạng thái sổ thế giới của Agent thất bại",
      reasons: {
        runtime_filter_only: "Hiện dùng cơ chế lọc khi chạy, không có trạng thái mục sổ thế giới nào cần khôi phục; chế độ Agent đã tắt.",
        legacy_artifacts_cleaned: "Đã dọn các mục nội bộ của Agent và trạng thái còn sót từ phiên bản cũ; chế độ Agent đã tắt.",
        native_worldbook_trigger_restored: "Đã khôi phục theo snapshot trạng thái các mục sổ thế giới bị Agent ghi đè, và đã tắt chế độ Agent.",
        native_worldbook_trigger_restore_failed: "Một số mục sổ thế giới khôi phục thất bại, đã giữ snapshot của Agent để tránh mất vĩnh viễn; chế độ Agent đã tắt.",
        native_worldbook_trigger_restore_skipped: "Một số mục sổ thế giới bị xung đột, đã giữ snapshot của Agent để tránh mất vĩnh viễn; chế độ Agent đã tắt.",
        no_active_snapshot: "Không có snapshot Agent nào để khôi phục; chế độ Agent đã tắt.",
      } as Record<string, string>,
    },
    skillify: {
      button: "Skill hóa nhanh",
      confirm: {
        title: "Tạo nhanh metadata Skill",
        message: "Gọi API để tạo hàng loạt mô tả công dụng và thời điểm kích hoạt cho các mục sổ thế giới đã đánh dấu, mục đã viết sẽ tự bỏ qua.",
        confirmLabel: "Bắt đầu tạo",
        cancelLabel: "Hủy",
      },
      success: (updated: number, skipped: number) => `Skill hóa hoàn tất: cập nhật ${updated} mục, bỏ qua ${skipped} mục.`,
      partial: (updated: number, skipped: number, failed: number) => `Skill hóa hoàn tất một phần: cập nhật ${updated} mục, bỏ qua ${skipped} mục, thất bại ${failed} mục.`,
      noSelection: "Hãy chọn trước các mục sổ thế giới cần Skill hóa.",
      noCandidates: "Phạm vi hiện tại không có mục sổ thế giới nào có thể Skill hóa.",
      error: "Skill hóa nhanh thất bại",
    },
    clearSkillMeta: {
      button: "Xóa Skill hóa",
      confirm: {
        title: "Xóa metadata Skill của sổ thế giới",
        message: "Xóa thông tin giới thiệu Skill của các mục đã đánh dấu, không xóa nội dung sổ thế giới và không ảnh hưởng cấu hình khác.",
        confirmLabel: "Xác nhận xóa",
        cancelLabel: "Hủy",
      },
      success: (cleared: number) => `Đã xóa metadata Skill của ${cleared} mục sổ thế giới.`,
      partial: (cleared: number, skipped: number, failed: number) => `Xóa metadata Skill hoàn tất một phần: đã xóa ${cleared} mục, bỏ qua ${skipped} mục, thất bại ${failed} mục.`,
      noop: "Phạm vi sổ thế giới Agent hiện tại không có metadata Skill nào để xóa.",
      error: "Xóa metadata Skill thất bại",
    },
    advanced: {
      button: "Cài đặt nâng cao của Agent",
      title: "Cài đặt nâng cao sổ thế giới của Agent",
      description: "Sửa các prompt liên quan Agent, và chỉnh số tầng ngữ cảnh, giới hạn ứng viên và số yêu cầu đồng thời.",
    },
    decisionSettings: {
      title: "Tham số thực thi quyết định của Agent",
      description: "Chia các mục sổ thế giới thành nhiều lô phân tích đồng thời. Càng cao càng nhanh, nhưng số yêu cầu và chi phí cũng tăng gấp bội.",
      concurrency: {
        label: "Mức đồng thời quyết định của Agent",
        hint: "Mặc định 1. Khi tăng sẽ chia lô phân tích mục đồng thời, và chia ngân sách Token đèn xanh theo tỷ lệ, sau khi gộp vẫn kiểm tra theo giới hạn tổng.",
      },
    },
    skillifySettings: {
      title: "Tham số thực thi Skill hóa",
      description: "Điều chỉnh tốc độ chạy Skill hóa nhanh. Số xử lý đồng thời càng cao càng nhanh, nhưng cũng dễ chạm giới hạn tốc độ API.",
      maxConcurrency: {
        label: "Mức đồng thời API Skill hóa",
        hint: "Số mục mà Skill hóa nhanh xử lý đồng thời, mặc định 3.",
      },
    },
    executionMode: {
      label: "Cách thực thi Agent và đẩy cốt truyện",
      hint: "Chế độ tuần tự để Agent toàn quyền tiếp quản tác vụ cốt truyện và đèn xanh sổ thế giới; ở chế độ đồng thời, tác vụ cốt truyện chạy theo quy tắc cũ, Agent chỉ phụ trách quyết định đèn xanh sổ thế giới cho nội dung chính.",
      options: {
        sequential: "Tiếp quản tuần tự",
        concurrent: "Song song bỏ qua",
      },
    },
    contextSettings: {
      title: "Tham số ngữ cảnh",
      description: "Điều chỉnh phạm vi quyết định của Agent, Skill hóa và quét sổ thế giới. Đặt quá lớn vừa tăng chi phí API, vừa có thể vượt giới hạn của mô hình.",
      resetButton: "Khôi phục tham số ngữ cảnh mặc định",
      resetSuccess: "Đã khôi phục tham số ngữ cảnh mặc định.",
      fields: {
        decisionRecentContextCharLimit: {
          label: "Số tầng ngữ cảnh gần nhất",
          hint: "Số lượt hội thoại gần nhất gửi cho Agent tham khảo (1 lượt = 1 đầu vào người dùng + 1 phản hồi AI).",
        },
        decisionWorldbookCandidateLimit: {
          label: "Số ứng viên sổ thế giới cho quyết định",
          hint: "Mỗi lần đưa tối đa bao nhiêu mục sổ thế giới cho Agent chọn (chỉ gửi tên và giới thiệu, không gửi nội dung).",
        },
        skillifyMaxEntries: {
          label: "Số mục Skill hóa tối đa",
          hint: "Số mục sổ thế giới tối đa mà Skill hóa nhanh xử lý mỗi lần.",
        },
        plotWorldbookScanMessageLimit: {
          label: "Số tin nhắn quét sổ thế giới cốt truyện",
          hint: "Số tin nhắn trò chuyện nhìn lại khi đẩy cốt truyện quét sổ thế giới.",
        },
        agentAiMaxRetries: {
          label: "Số lần thử tối đa của AI Agent",
          hint: "Số lần thử lại tối đa khi Agent và Skill hóa gọi thất bại, đặt quá cao chỉ tăng chi phí.",
        },
        greenlightMinTkBudget: {
          label: "Ngân sách TK tối thiểu của đèn xanh",
          hint: "Số chữ tham khảo tối thiểu khi Agent chọn mục đèn xanh, tránh chọn quá ít, nhưng sẽ không nhét các mục không liên quan.",
        },
        greenlightMaxTkBudget: {
          label: "Ngân sách TK tối đa của đèn xanh",
          hint: "Giới hạn Token của các mục đèn xanh mà mỗi kênh/tác vụ được cho qua, tránh vượt ngân sách.",
        },
      },
    },
    prompts: {
      title: "Mẫu prompt",
      description: "Hỗ trợ dùng placeholder có sẵn, viết sai sẽ không có hiệu lực, đừng tùy tiện sửa.",
      scopeHint: "Chỉnh sửa được lưu thành bản nháp trước. “Lưu vào sổ thế giới hiện tại” chỉ sửa sổ hiện tại; “Lưu thành mẫu toàn cục” chỉ sửa mẫu toàn cục, không ảnh hưởng sổ thế giới hiện tại.",
      unsavedChanges: "Bản nháp prompt có thay đổi chưa lưu. Đóng sẽ bỏ các thay đổi này.",
      scopeChanged: "Cấu hình Agent bên dưới đã thay đổi, bản nháp hiện tại có thể thuộc vai trò hoặc sổ thế giới cũ. Để tránh ghi nhầm, nút lưu đã bị khóa; hãy đóng, bỏ bản nháp rồi mở lại.",
      loadingNotReady: "Cấu hình sổ thế giới của Agent vẫn đang tải, vui lòng chờ. Trước khi tải xong sẽ không nhận chỉnh sửa hay lưu.",
      loadFailed: "Đọc cấu hình sổ thế giới của Agent thất bại. Để tránh giá trị mặc định ghi đè cấu hình đã lưu, chỉnh sửa và lưu đã bị khóa.",
      retryLoad: "Đọc lại cấu hình",
      saveCurrent: "Lưu vào sổ thế giới hiện tại",
      saveCurrentSuccess: "Đã lưu vào sổ thế giới hiện tại.",
      saveAsGlobal: "Lưu thành mẫu toàn cục",
      saveAsGlobalSuccess: "Đã lưu vào mẫu toàn cục, sổ thế giới hiện tại không thay đổi.",
      decisionTitle: "Prompt quyết định của Agent",
      decisionReset: "Nạp prompt quyết định mặc định tích hợp",
      decisionResetSuccess: "Đã nạp prompt quyết định mặc định tích hợp; bấm lưu mới ghi vào phạm vi đã chọn.",
      skillifyTitle: "Prompt Skill hóa của Agent",
      skillifyReset: "Nạp prompt Skill hóa mặc định tích hợp",
      skillifyResetSuccess: "Đã nạp prompt Skill hóa mặc định tích hợp; bấm lưu mới ghi vào phạm vi đã chọn.",
      emptyText: "Chưa có đoạn prompt nào.",
    },
  },
};
