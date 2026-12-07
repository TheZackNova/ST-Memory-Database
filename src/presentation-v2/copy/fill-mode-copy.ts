/**
 * fill-mode-copy — 填表模式页文案。
 *
 * 五种模式的完整名称、简介与优缺点集中在此，供下拉菜单与说明面板共用。
 */
import type { FillMode_ACU } from '../../service/fill-mode/fill-mode-preferences';

export interface FillModeIntro {
  label: string;
  summary: string;
  pros: string;
  cons: string;
}

export const FILL_MODE_INTROS: Record<FillMode_ACU, FillModeIntro> = {
  classic: {
    label: 'Chế độ bảng cổ điển',
    summary: 'Chế độ cổ điển ổn định, giao kỷ yếu cho tổng kết lớn để tóm lược dần.',
    pros: 'Nhanh và không cảm nhận được, không cần cấu hình thêm, cũng không tăng số lượt yêu cầu.',
    cons: 'Tổng kết lớn có thể nén bớt một số chi tiết.',
  },
  vector: {
    label: 'Chế độ bảng vector',
    summary: 'Dùng Embedding và Rerank chọn thẳng các kỷ yếu liên quan đến tình tiết hiện tại rồi chèn vào dưới dạng đèn xanh dương, không kích hoạt đẩy cốt truyện.',
    pros: 'Nhanh và không cảm nhận được, không gọi thêm AI trước khi viết nội dung chính.',
    cons: 'Cần cấu hình riêng tham số vector; độ chính xác không bằng truy hồi logic bằng AI.',
  },
  llm: {
    label: 'Chế độ truy hồi logic bằng mô hình LLM',
    summary: 'AI đẩy cốt truyện đọc danh mục kỷ yếu trước rồi xuất từ khóa, dùng để kích hoạt các mục trí nhớ tương ứng cho AI viết nội dung chính.',
    pros: 'Chính xác vô song.',
    cons: 'Mỗi lần viết nội dung chính cần gọi thêm một lần AI để phân tích trí nhớ.',
  },
  crossfire: {
    label: 'Chế độ giao hỏa',
    summary: 'Dùng từ khóa và vector để lọc, xếp hạng lại kỷ yếu trước, rồi giao cho AI phân tích logic.',
    pros: 'Kết hợp ưu điểm của cả chế độ vector lẫn truy hồi bằng AI.',
    cons: 'Vừa phải cấu hình tham số vector, vừa gọi thêm một lần AI trước khi viết nội dung chính.',
  },
  hybrid_algo: {
    label: 'Truy hồi thuật toán hỗn hợp (thử nghiệm)',
    summary: 'Thêm cột「Nhãn truy hồi」vào bảng kỷ yếu để dựng nhóm tin cậy động, rồi dùng 5 nhánh thuật toán thuần cục bộ hợp nhất và xếp hạng lại để tự chọn kỷ yếu liên quan (hỗ trợ chế độ thường và chế độ Tầng 0).',
    pros: 'Truy hồi cục bộ, tất định ở mức mili giây (<5ms), không cần Embedding/Rerank hay gọi thêm AI, không tốn thêm phí API hay thời gian, hỗ trợ chế độ thường và chế độ Tầng 0.',
    cons: 'Phải bật trong hội thoại mới có bảng kỷ yếu trống để tự thêm cột「Nhãn truy hồi」; với suy luận ẩn dụ thuần trừu tượng cực đoan thì hơi kém mô hình lớn. Bộ tách từ được thiết kế cho tiếng Trung, chất lượng truy hồi với nội dung tiếng Việt chưa được kiểm chứng.',
  },
};

export const fillModeCopy = {
  pageTitle: 'Chế độ điền bảng',
  nav: {
    mode: 'Chế độ điền bảng',
    plot: 'Đẩy cốt truyện',
  },
  reject: {
    title: 'Không thể chuyển chế độ điền bảng',
    message(reason: string, currentLabel: string, error?: string): string {
      if (reason === 'classic_locked') {
        return `Hội thoại hiện tại đang dùng「${currentLabel}」, kỷ yếu đã vượt giới hạn của chế độ cổ điển nên không thể chuyển về. Muốn dùng lại chế độ cổ điển hãy mở hội thoại mới, nhớ đặt nó làm mặc định trước.`;
      }
      if (reason === 'record_invalid') {
        return 'Không nhận diện được bản ghi chế độ điền bảng của hội thoại hiện tại; để tránh mẫu bảng và trạng thái kỷ yếu bị rối, đã từ chối chuyển chế độ điền bảng.';
      }
      if (reason === 'no_active_chat') {
        return 'Hiện không có hội thoại nào đang mở nên không thể chuyển chế độ điền bảng. Bấm ngôi sao để đặt chế độ ưu tiên cho hội thoại mới.';
      }
      if (reason === 'classic_enable_failed') {
        return `Không thể bật chế độ bảng cổ điển, hội thoại hiện tại vẫn dùng「${currentLabel}」.${error ? ` Nguyên nhân: ${error}` : ''}`;
      }
      if (reason === 'classic_disable_failed') {
        return `Không thể thoát chế độ bảng cổ điển, hội thoại hiện tại vẫn dùng chế độ bảng cổ điển.${error ? ` Nguyên nhân: ${error}` : ''}`;
      }
      if (reason === 'hybrid_algo_chronicle_not_empty') {
        return `Bảng kỷ yếu của hội thoại hiện tại đã có dữ liệu, không thể chuyển sang「Truy hồi thuật toán hỗn hợp (thử nghiệm)」. Hãy đặt nó làm chế độ mặc định (ngôi sao) trước, rồi mở hội thoại trống mới để dùng.${error ? ` Chi tiết: ${error}` : ''}`;
      }
      if (reason === 'hybrid_algo_zero_layer_locked') {
        return `Hội thoại hiện tại đã bật chế độ Tầng 0, cấm chuyển vào hoặc ra khỏi「Truy hồi thuật toán hỗn hợp (thử nghiệm)」. Hãy chọn chế độ trước khi bật Tầng 0, hoặc đặt làm ưu tiên cho hội thoại mới rồi mở hội thoại mới trước khi bật Tầng 0.${error ? ` Chi tiết: ${error}` : ''}`;
      }
      if (reason === 'hybrid_algo_enable_failed') {
        return `Không thể bật truy hồi thuật toán hỗn hợp (thử nghiệm), hội thoại hiện tại vẫn dùng「${currentLabel}」.${error ? ` Nguyên nhân: ${error}` : ''}`;
      }
      if (reason === 'hybrid_algo_disable_failed') {
        return `Không thể thoát truy hồi thuật toán hỗn hợp (thử nghiệm), hội thoại hiện tại vẫn dùng truy hồi thuật toán hỗn hợp (thử nghiệm).${error ? ` Nguyên nhân: ${error}` : ''}`;
      }
      return `Lưu chế độ điền bảng thất bại, hội thoại hiện tại vẫn dùng「${currentLabel}」.${error ? ` Nguyên nhân: ${error}` : ''}`;
    },
  },
  leaveClassic: {
    title: 'Thoát chế độ bảng cổ điển',
    confirmLabel: 'Xác nhận chuyển',
    message(targetLabel: string): string {
      return `Sắp chuyển sang「${targetLabel}」. Sau khi chuyển sẽ xóa bảng tổng kết lớn và hiển thị lại các kỷ yếu cũ, sau đó không thể chuyển lại chế độ cổ điển.`;
    },
  },
  leaveHybridAlgo: {
    title: 'Thoát truy hồi thuật toán hỗn hợp (thử nghiệm)',
    confirmLabel: 'Xác nhận ẩn cột và chuyển',
    message(targetLabel: string): string {
      return `Sắp chuyển sang「${targetLabel}」. Bảng kỷ yếu hiện đã có dữ liệu, sau khi chuyển hệ thống sẽ tự ẩn cột「Nhãn truy hồi」(toàn bộ kỷ yếu và dữ liệu nhãn cũ đều được giữ nguyên), nhưng sau đó không thể chuyển lại「Truy hồi thuật toán hỗn hợp (thử nghiệm)」.`;
    },
  },
  templateChanged: {
    title: 'Mẫu bảng đã bị sửa',
    confirmLabel: 'Khôi phục mẫu và chuyển',
    message: 'Mẫu bảng đã bị sửa sau khi bật chế độ hiện tại. Tiếp tục chuyển sẽ khôi phục mẫu như trước khi bật, ghi đè các thay đổi này.',
  },
  classicReadiness: {
    label: 'Trạng thái bảng cổ điển',
    retryLabel: 'Bật lại',
    pendingTitle: 'Chưa sẵn sàng',
    failedTitle: 'Bật thất bại',
    pending(reason: string): string {
      if (reason === 'table_not_loaded') return 'Dữ liệu bảng chưa tải xong, sau khi tải hãy mở lại hội thoại hoặc bấm “Bật lại”.';
      if (reason === 'chat_changed') return 'Hội thoại đã bị đổi trong lúc bật, hãy bấm “Bật lại”.';
      return 'Bảng cổ điển chưa được bật, đã bỏ qua đẩy cốt truyện và truy hồi vector theo chế độ cổ điển.';
    },
    failed(error: string): string {
      return `Bật bảng cổ điển thất bại, đã bỏ qua đẩy cốt truyện và truy hồi vector theo chế độ cổ điển. Nguyên nhân: ${error}`;
    },
  },
  hybridAlgoReadiness: {
    label: 'Trạng thái truy hồi thuật toán hỗn hợp',
    retryLabel: 'Bật lại',
    pendingTitle: 'Chưa sẵn sàng',
    failedTitle: 'Bật thất bại',
    pending(reason: string): string {
      if (reason === 'table_not_loaded') return 'Dữ liệu bảng chưa tải xong, sau khi tải hãy mở lại hội thoại hoặc bấm “Bật lại”.';
      if (reason === 'chat_changed') return 'Hội thoại đã bị đổi trong lúc bật, hãy bấm “Bật lại”.';
      return 'Truy hồi thuật toán hỗn hợp (thử nghiệm) chưa thêm xong cột vào bảng kỷ yếu, đã bỏ qua đẩy cốt truyện và truy hồi vector.';
    },
    failed(error: string): string {
      return `Bật truy hồi thuật toán hỗn hợp (thử nghiệm) thất bại, đã bỏ qua đẩy cốt truyện và truy hồi vector. Nguyên nhân: ${error}`;
    },
  },
  panels: {
    mode: {
      title: 'Chế độ điền bảng',
      description: 'Chọn cách hội thoại hiện tại truy hồi trí nhớ. Tham số của mỗi chế độ được lưu độc lập, chuyển chế độ không ghi đè lẫn nhau.',
      selectHint: 'Bấm ngôi sao để đặt làm chế độ mặc định cho hội thoại mới. Chế độ cổ điển có thể chuyển sang chế độ khác, nhưng chế độ khác không thể chuyển về cổ điển.',
      preferActiveTitle: 'Chế độ ưu tiên cho hội thoại mới',
      preferInactiveTitle: 'Đặt làm chế độ ưu tiên cho hội thoại mới',
      nativeToolLabel: 'Điền bảng bằng gọi công cụ',
      nativeToolHint:
        'Mặc định tắt. Khi bật sẽ điền bảng bằng cách gọi công cụ, prompt mặc định cũng chuyển theo; một số kênh không hỗ trợ gọi công cụ, bật lên sẽ báo lỗi ngay.',
    },
    plot: {
      title: 'Đẩy cốt truyện',
      description: 'Truy hồi logic bằng AI và chế độ giao hỏa dựa vào đẩy cốt truyện để phân tích trí nhớ trước khi viết nội dung chính. Khi tắt chỉ giữ truy hồi bảng, không lập kế hoạch cốt truyện nữa.',
      enableLabel: 'Bật đẩy cốt truyện',
      enableHint: 'Khi tắt sẽ không gọi thêm AI trước khi viết nội dung chính, các chức năng trí nhớ khác không đổi.',
      disguiseDisabledLabel: 'Bỏ ngụy trang khi gửi',
      disguiseDisabledHint: 'Mặc định tắt. Khi bật, lời bạn gửi sẽ ở lại trong ô nhập chờ đẩy cốt truyện chạy xong mới gửi, không hiển thị tầng tạm; nếu thất bại hoặc dừng thủ công thì hủy gửi.',
    },
    worldbook: {
      title: 'Sổ thế giới đẩy cốt truyện',
      description: 'Chọn các mục sổ thế giới được đọc khi đẩy cốt truyện phân tích.',
    },
  },
};
