import type { StorageMode } from "../../shared/table-storage-provider";

export const dashboardCopy = {
  pageTitle: "Bảng điều khiển",
  panels: {
    healthTitle: "Tổng quan hoạt động",
    healthDescription:
      "Ở đây hiển thị cuộc trò chuyện hiện tại và các chức năng đã bật có bình thường không. Chỉ mục được đánh dấu “Cần xử lý” mới ảnh hưởng đến việc dùng; “Chưa bật” hoặc “Chờ chuẩn bị” thì không cần để ý.",
    togglesTitle: "Công tắc",
    togglesDescription:
      "Cài đặt cơ bản: bật tắt lúc nào cũng được; Cài đặt nâng cao: chỉnh có thể ảnh hưởng việc chạy, cần sửa thận trọng.",
  },
  groups: {
    ariaLabel: "Chuyển nhóm công tắc",
    basic: "Cài đặt cơ bản",
    advanced: "Cài đặt nâng cao",
  },
  developerToggle: {
    label: "Bật tùy chọn nhà phát triển",
    description: "Mặc định tắt. Hiển thị trang nhà phát triển, không khuyến khích người dùng chưa có kinh nghiệm bật.",
  },
  storage: {
    sectionLabel: "Chế độ lưu trữ",
    description:
      "Chọn chế độ lưu trữ dữ liệu bảng. Sau khi chuyển, prompt điền bảng sẽ khôi phục về mặc định; nếu điền bảng bất thường có thể chuyển lại chế độ cũ để kiểm tra.",
    modeLabel(mode: StorageMode): string {
      return mode === "sqlite" ? "SQLite" : "JSON gốc";
    },
    optionDescription: {
      native: "Tương thích cao, phù hợp bảng cơ bản.",
      sqlite: "Độ chính xác cao, phù hợp bảng phức tạp và liên kết nhiều bảng.",
    },
    switchLabel(mode: StorageMode): string {
      return mode === "sqlite" ? "SQL" : "Gốc";
    },
    badge(mode: StorageMode): string {
      return mode === "native" ? "Tương thích tốt nhất" : "Hợp bảng phức tạp";
    },
    switched(mode: StorageMode): string {
      return `Đã chuyển sang chế độ ${dashboardCopy.storage.modeLabel(mode)}.`;
    },
    switchFailed: "Chuyển chế độ lưu trữ thất bại.",
  },
  api: {
    title: "API",
    action: "Cấu hình API",
    unavailableBadge: "Không khả dụng",
    unavailableSummary: "Cơ sở dữ liệu chưa kết nối được SillyTavern, không thể xác nhận trạng thái API hiện tại.",
    unconfiguredBadge: "Chưa cấu hình",
    configuredBadge: "Đã cấu hình",
    tavernPresetLabel(name: string): string {
      return `Preset kết nối SillyTavern ${name}`;
    },
    tavernPresetMissingLabel: "Preset kết nối SillyTavern",
    tavernPresetMissingIssue: "Chưa chọn preset kết nối SillyTavern",
    mainApiLabel: "API chính của SillyTavern",
    customApiLabel: "API tùy chỉnh",
    endpointField: "Endpoint",
    modelField: "Mô hình",
    missingIssue(fields: string): string {
      return `Thiếu ${fields}`;
    },
    namedPresetNotReady(name: string, issue: string): string {
      return `Preset hiện tại "${name}" ở trang API chưa thể gửi yêu cầu: ${issue}.`;
    },
    noUsablePreset(issue: string): string {
      return `Trang API hiện không có preset khả dụng, cấu hình kết nối hiện tại cũng chưa đầy đủ: ${issue}.`;
    },
    namedPresetReady(name: string, statusLabel: string): string {
      return `Preset hiện tại "${name}" ở trang API đã được cấu hình, dùng ${statusLabel}.`;
    },
    configReadyWithoutPreset(statusLabel: string): string {
      return `Cấu hình kết nối hiện tại đã được thiết lập, dùng ${statusLabel}, nhưng chưa chọn preset API.`;
    },
  },
  tableHealth: {
    title: "Cập nhật bảng",
    noChatBadge: "Chưa nạp cuộc trò chuyện",
    noChatSummary:
      "Bạn chưa mở cửa sổ trò chuyện nào nên không đọc được bảng.",
    notLoadedBadge: "Chờ chuẩn bị",
    notLoadedSummary(totalAi: number): string {
      return `Cuộc trò chuyện hiện tại chưa dựng xong bảng, sau lần điền bảng đầu tiên ở đây sẽ hiển thị trạng thái cập nhật; hiện đã có ${totalAi} phản hồi AI.`;
    },
    updateSettingsAction: "Xem bàn làm việc điền bảng",
    statusAction: "Xem trạng thái bảng",
    overdueBadge: "Chờ cập nhật",
    dueRowsDetail(count: number): string {
      return `${count} bảng đã đến điểm kích hoạt nhưng tầng cập nhật cuối chưa tiến lên`;
    },
    initialDueRowsDetail(count: number): string {
      return `${count} bảng đủ điều kiện cập nhật lần đầu nhưng chưa từng ghi nhận cập nhật`;
    },
    maxOverdueDetail(count: number): string {
      return `Tồn đọng tối đa ${count} tầng`;
    },
    overdueSummary(issueCount: number, detail: string): string {
      return detail
        ? `Đã có ${issueCount} bảng đến lúc cần cập nhật, lần điền bảng sau sẽ tiếp tục cập nhật: ${detail}.`
        : `Đã có ${issueCount} bảng đến lúc cần cập nhật, lần điền bảng sau sẽ tiếp tục cập nhật.`;
    },
    okBadge: "Bình thường",
    okSummary(
      activeCount: number,
      totalAi: number,
      disabledCount: number,
    ): string {
      return activeCount
        ? `Hiện ${activeCount} bảng cập nhật tự động không bị tồn đọng; đã có ${totalAi} phản hồi AI${disabledCount ? `, ngoài ra có ${disabledCount} bảng không tham gia cập nhật tự động` : ""}.`
        : `Hiện không có bảng nào tham gia cập nhật tự động; đã có ${totalAi} phản hồi AI.`;
    },
  },
  sqlHealth: {
    title: "Chế độ SQL",
    action: "Xem mẫu bảng",
    tableNameSamples(visibleNames: string, totalCount: number): string {
      return totalCount > 3
        ? `${visibleNames} và ${totalCount} bảng`
        : visibleNames;
    },
    noChatBadge: "Chưa nạp cuộc trò chuyện",
    noChatSummary(sqlEnabled: boolean): string {
      return sqlEnabled
        ? "Hiện chưa nạp cuộc trò chuyện SillyTavern nào, tạm thời không thể kiểm tra mẫu bảng của cuộc trò chuyện hiện tại có phù hợp hay không."
        : "Hiện chưa nạp cuộc trò chuyện SillyTavern nào, tạm thời không thể kiểm tra mẫu bảng của cuộc trò chuyện hiện tại có phù hợp hay không.";
    },
    pendingBadge: "Chờ kiểm tra",
    disabledBadge: "Chưa bật",
    noTemplatesSummary(sqlEnabled: boolean): string {
      return sqlEnabled
        ? "Hiện là chế độ SQLite nhưng chưa tải mẫu bảng. Trước lần điền bảng đầu tiên, hãy xác nhận mẫu bảng có cú pháp SQL."
        : "Hiện là chế độ JSON gốc nhưng chưa tải mẫu bảng. Tiếp tục dùng JSON gốc thì không cần xóa cú pháp SQL.";
    },
    looksSqlBadge: "Gợi ý cho nhà phát triển",
    looksSqlSummary(ddlCount: number, total: number): string {
      return `Hiện là chế độ JSON gốc nhưng mẫu bảng có ${ddlCount}/${total} bảng chứa cú pháp SQL. Muốn đổi sang chế độ SQLite thì có thể chuyển; tiếp tục dùng JSON gốc thì không cần để ý.`;
    },
    nativeModeBadge: "JSON gốc",
    nativeModeSummary(total: number): string {
      return `Chế độ lưu trữ hiện tại là JSON gốc, đã nạp ${total} bảng. Thông tin SQL trong mẫu không ảnh hưởng đến việc chạy chế độ JSON gốc; khi cần chuyển sang SQLite hãy kiểm tra mẫu.`;
    },
    nativeMatchBadge: "Mẫu phù hợp",
    nativeMatchSummary(total: number): string {
      return `Chế độ lưu trữ hiện tại là JSON gốc, ${total} bảng hiện tại cũng đều là mẫu bảng thông thường, chế độ và mẫu phù hợp nhau.`;
    },
    missingDdlBadge: "Mẫu chưa phù hợp",
    missingDdlSummary(count: number, total: number, names: string): string {
      return `Hiện là chế độ SQLite nhưng có ${count}/${total} bảng cú pháp SQL chưa đầy đủ: ${names}. Hãy vào “Bàn điền bảng → Preset mẫu bảng → Mở trình chỉnh sửa bảng trực quan” để bổ sung, hoặc chuyển lại JSON gốc.`;
    },
    invalidDdlBadge: "Mẫu không phù hợp",
    invalidDdlSummary(count: number, total: number, names: string): string {
      return `Hiện là chế độ SQLite nhưng có ${count}/${total} bảng có cú pháp SQL không khớp tiêu đề bảng: ${names}, có thể gây ghi thất bại, hãy hiệu chỉnh mẫu trước.`;
    },
    templateMatchBadge: "Mẫu phù hợp",
    templateMatchSummary(total: number): string {
      return `Chế độ lưu trữ hiện tại là SQLite, ${total} bảng hiện tại đều là mẫu bảng phù hợp với SQL, cấu trúc bảng cũng khớp với tiêu đề bảng.`;
    },
  },
  vectorHealth: {
    title: "Vector giao hỏa",
    configureAction: "Đến chế độ điền bảng",
    disabledBadge: "Chưa bật",
    disabledSummary: "Chế độ điền bảng hiện tại không dùng dịch vụ vector, không cần cấu hình.",
    incompleteBadge: "Cấu hình chưa đầy đủ",
    incompleteSummary(errors: string[]): string {
      return errors.length
        ? `Chế độ điền bảng hiện tại cần dịch vụ vector, nhưng nó chưa thể dùng bình thường: ${errors.join("; ")}.`
        : "Chế độ điền bảng hiện tại cần dịch vụ vector, nhưng nó chưa thể dùng bình thường.";
    },
    configuredBadge: "Đã cấu hình",
    configuredSummary:
      "Chế độ điền bảng hiện tại cần dịch vụ vector, dịch vụ vector đã cấu hình đầy đủ.",
    readFailedBadge: "Đọc thất bại",
    readFailedSummary(message: string): string {
      return `Đọc cấu hình vector giao hỏa thất bại: ${message}.`;
    },
    readFailedFallback: "Vui lòng vào “Chế độ điền bảng” kiểm tra lại cấu hình dịch vụ vector",
    missingEmbeddingEndpoint: "Thiếu “Embedding → URL”",
    missingEmbeddingModel: "Thiếu “Embedding → Tên mô hình”",
    rerankPairRequired: "“Rerank → URL” và “Rerank → Tên mô hình” phải điền đủ thành cặp (bắt buộc với chế độ bảng vector).",
  },
  logs: {
    title: "Nhật ký chạy",
    action: "Xem nhật ký chạy",
    noErrorBadge: "Không có lỗi",
    noErrorSummary(warnCount: number, showDeveloperDiagnostics = false): string {
      return showDeveloperDiagnostics && warnCount
        ? `Phiên giao diện lần này không ghi nhận nhật ký cấp Error; ở chế độ nhà phát triển có thể thấy ${warnCount} dòng Warn.`
        : "Phiên giao diện lần này không ghi nhận nhật ký cấp Error.";
    },
    errorBadge(errorCount: number): string {
      return `${errorCount} lỗi`;
    },
    errorSummary(
      reason: string,
      errorCount: number,
      warnCount: number,
      tag: string,
    ): string {
      return `${reason} Phiên giao diện lần này tích lũy ${errorCount} dòng Error, ${warnCount} dòng Warn, dòng gần nhất đến từ ${tag}.`;
    },
    apiIssue: "Lỗi gần đây chỉ ra vấn đề cấu hình hoặc kết nối API, yêu cầu điền bảng có thể chưa được gửi.",
    outputFormatIssue:
      "Lỗi gần đây chỉ ra vấn đề định dạng đầu ra điền bảng, nội dung AI trả về không được nhận là lệnh sửa bảng hợp lệ.",
    commandParseIssue: "Lỗi gần đây chỉ ra vấn đề phân tích lệnh điền bảng, có thể một số thay đổi chưa có hiệu lực.",
    sqlIssue:
      "Lỗi gần đây chỉ ra vấn đề cú pháp SQL hoặc cấu trúc bảng, hãy kiểm tra mẫu bảng, tên cột và prompt điền bảng SQL.",
    saveIssue: "Lỗi gần đây chỉ ra lưu thất bại, bảng đã được sửa nhưng chưa lưu được vào lịch sử trò chuyện.",
    genericError: "Nhật ký chạy có lỗi, hãy vào công cụ nâng cao để xem chi tiết.",
    genericWarning: "Nhật ký chạy có cảnh báo, hãy vào công cụ nâng cao để xác nhận có cần xử lý hay không.",
  },
  tableStatus: {
    none: "Không có",
    notInitialized: "Chưa khởi tạo",
    pendingInitial: "Chờ khởi tạo",
  },
  toggles: {
    takeover: { label: "Bật cơ sở dữ liệu tiếp quản", description: "Công tắc tổng của cơ sở dữ liệu. Khi tắt sẽ tạm dừng mọi chức năng và giữ nguyên cấu hình." },
    autoUpdate: {
      label: "Cập nhật tự động",
      description:
        "Mặc định bật. Khi tắt sẽ không tự cập nhật được, chỉ cập nhật bảng thủ công.",
    },
    silentMode: {
      label: "Chế độ im lặng",
      description:
        "Mặc định tắt. Khi bật sẽ không hiện bất kỳ hộp thoại nào nữa, lỗi chỉ ghi vào nhật ký.",
    },
    desktopPet: {
      label: "Thú cưng màn hình",
      description:
        "Mặc định bật. Khi bật, hộp thông báo sẽ hiện cạnh thú cưng màn hình.",
    },
    deskPetJokes: {
      label: "Chèn truyện cười nhạt",
      description:
        "Mặc định bật. Khi rảnh, thú cưng màn hình sẽ chèn truyện cười nhạt.",
    },
    deskPetRealWork: {
      label: "Hiển thị nội dung công việc thật",
      description:
        "Mặc định tắt. Khi bật, hộp thoại hiển thị thẳng tiến độ tác vụ bình thường, không còn hiện từ trạng thái “Đang XXXX…”.",
    },
    zeroTk: {
      label: "Chế độ chiếm 0TK",
      description: "Mặc định bật. Khi bật, tổng quan kỷ yếu không chiếm ngữ cảnh.",
    },
    streaming: {
      label: "Bật xuất streaming",
      description:
        "Khi bật sẽ tạo theo streaming; khi tắt sẽ xuất toàn bộ kết quả một lần.",
    },
    continuation: {
      label: "Viết tiếp thông minh",
      description: "Chức năng thủ công. Tự gửi prompt thay bạn để AI viết tiếp liên tục.",
    },
    worldSimulation: {
      label: "Mô phỏng thế giới",
      description: "Tự suy diễn các thay đổi hậu trường mà nhân vật chính không thấy, sau khi xác nhận có thể đưa các tín hiệu bên ngoài mà nhân vật nhận ra vào nội dung chính.",
    },
    externalImport: {
      label: "Nhập từ bên ngoài",
      description:
        "Chức năng thủ công. Chuyển TXT thành mục sổ thế giới, tiện làm thẻ nhân vật.",
    },
    contentReplace: {
      label: "Thay thế nội dung chính",
      description:
        "Mặc định tắt. Khi bật, mỗi lượt sau khi tạo xong nội dung chính sẽ tự kiểm tra và tối ưu phản hồi AI.",
    },
  },
  templatePreset: {
    defaultName: "Preset mặc định",
    globalScope: "Toàn cục",
    readFailed: "Đọc thất bại",
  },
};
