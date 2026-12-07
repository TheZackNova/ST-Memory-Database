/**
 * log-error-hints — 把运行日志与错误气泡里的报错翻译成「大概是什么问题 + 可以怎么处理」。
 *
 * 匹配策略：
 * 1. 先经 stripLogStackTrace_ACU 剥离 JS/V8 堆栈帧，避免函数名跨模块劫持规则；
 * 2. 若有显式传入或文本内的强约束结构化业务码（如 CONFIG_STORAGE_*、API_PRESET_UNRESOLVED），直接映射；
 * 3. 按优先级匹配具体根因规则（配置保护、中止、浏览器配额、向量网关、世界书读错、连接层网络、语义根因、HTTP、V2 回放、SQLite/表结构等）；
 * 4. 未命中具体根因时，若存在结构化业务码（如 CONTINUATION_* / WORLD_SIMULATION_*），优先按业务码归类对应模块；
 * 5. 最后按功能模块正则兜底，末尾以 generic 兜底，保证每条 error 都有可操作建议。
 *
 * 只做字符串匹配，不依赖 DOM 与 Vue，方便单测。
 */
import { type LogEntry, stripLogStackTrace_ACU } from '../../shared/log-buffer';

export interface LogErrorHint {
  /** 规则 ID，便于测试与后续针对性调整文案。 */
  id: string;
  /** 面向用户展示的错误代码（规则 ID 的大写形式，如 NETWORK_DNS、HTTP_429）。 */
  code: string;
  /** 从报错文本中识别出的 HTTP 状态码；仅 HTTP / 网络 / API 类规则附带。 */
  httpStatus?: number;
  /** 一句话说明这条报错大致意味着什么。 */
  summary: string;
  /** 用户可以直接照做的处理步骤，按先后顺序排列。 */
  steps: string[];
}

type HintRuleTier = 'root' | 'module' | 'generic';

interface HintContext {
  /** 剥离堆栈并小写化后的文本。 */
  text: string;
  /** 可信的 HTTP 状态码（4xx / 5xx）；没有时为 null。 */
  status: number | null;
  /** 归一化为大写的业务错误码（调用方传入优先，其次从文本提取）。 */
  businessCode: string;
}

interface HintRule {
  id: string;
  tier?: HintRuleTier;
  /** 仅 HTTP / 网络 / API 类规则为 true，允许在 hint 上附带 httpStatus。 */
  attachHttpStatus?: boolean;
  /** 正则在小写化后的去堆栈文本上匹配；函数可同时使用 HTTP 状态码与业务错误码。 */
  test: RegExp | ((context: HintContext) => boolean);
  summary: string;
  steps: string[];
}

/** 有可信状态码时只按状态码判定；没有状态码时才用关键词兜底，避免正文里的词把状态码盖掉。 */
function httpRule(statusTest: (status: number) => boolean, fallback?: RegExp): (context: HintContext) => boolean {
  return ({ status, text }) => (status !== null ? statusTest(status) : !!fallback && fallback.test(text));
}

const RETRY_LATER = 'Chờ một lát rồi thử lại; nhiều sự cố chỉ là chập chờn tạm thời của nhà cung cấp.';
const SEE_PREVIOUS_LOG = 'Xem nhật ký ngay trước đó, thường sẽ cho biết nguyên nhân cụ thể hơn (mã trạng thái HTTP, nội dung phân tích thất bại, v.v.).';
const EXPORT_LOGS = 'Nếu lặp lại, vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」, gửi nhật ký kèm các bước tái hiện cho tác giả.';

/** 内部流程中止/回放保护的负向排除词：绝不能被当作「用户主动中止」。 */
const ABORT_EXCLUSION_RE = /v2 replay|checkpoint|compaction|避免写出冲突|避免恢复链断裂|回放失败|事务已中止|已终止本轮召回|召回已终止|phát lại thất bại|giao dịch đã bị hủy|đã dừng truy hồi lượt này|truy hồi đã dừng/;
const ABORT_MATCH_RE = /request aborted|\baborterror\b|the user aborted|taskabortedbyuser|用户(?:主动)?(?:取消|中止|停止|终止)|手动(?:取消|中止|停止)|请求已(?:中止|取消)|abort signal|signal is aborted|đã bị hủy|bị người dùng (?:hủy|dừng|chấm dứt)|người dùng đã (?:hủy|dừng)|yêu cầu đã (?:bị )?(?:hủy|ngắt)/;

/** 连接层 / fetch 网络异常特征：存在时不让 tavern-profile / world-simulation / agent-decision 抢占。 */
const CONNECTION_LAYER_RE = /err_internet_disconnected|err_network_changed|err_blocked_by_client|mixed content|\bcors\b|cross-origin|enotfound|eai_again|getaddrinfo|err_name_not_resolved|econnrefused|err_connection_refused|connection refused|econnreset|err_connection_reset|err_connection_closed|socket hang up|etimedout|err_connection_timed_out|err_timed_out|err_cert|err_ssl|err_proxy|err_tunnel|failed to fetch|network ?error|fetch failed|load failed|net::err/;

/** 超时 / fetch 断连特征：用于避免模块规则覆盖明确的超时或网络根因。 */
const TIMEOUT_OR_NETWORK_RE = new RegExp(
  `${CONNECTION_LAYER_RE.source}|timeouterror|timed out|\\btimeout\\b|gateway time-?out|请求超时|响应超时|读取超时|hết thời gian`,
);

/** 从文本中提取显式结构化业务码（大写下划线形态）。 */
const EMBEDDED_STRUCTURED_CODE_RE = /\b((?:CONFIG_STORAGE|CONFIG_PROFILE|WORLD_SIMULATION|CONTINUATION|MANUAL_UPDATE|TABLE_UPDATE|API_PRESET|SCHEMA_MISSING|WORLDBOOK|VECTOR)_[A-Z0-9_]+)\b/;

const RULES: HintRule[] = [
  // ─── 配置读取 / 写保护 / 未落盘（排在 aborted、storage-quota、export 之前）───
  {
    id: 'config-storage',
    test: /configstoragereaderror|configstoragewriteblockederror|config_storage_(?:read_failed|write_blocked|unsaved)|config_profile_recovery_required|配置读取发现损坏|配置读取失败|已阻止写入|配置未写入磁盘|未落盘|配置保存(?:失败|异常|未写入)|未找到全局配置记录[^\n]{0,40}配置档/,
    summary: 'Đọc cấu hình bất thường, bị chặn bởi bảo vệ ghi hoặc chưa ghi xuống đĩa; để tránh ghi đè làm mất dữ liệu, tiện ích đã tạm dừng tự động ghi đè.',
    steps: [
      'Đừng làm mới trang khi chưa sao lưu: hãy bấm「Xuất cấu hình hiện tại」trên bong bóng thông báo để giữ cấu hình đang có trong bộ nhớ.',
      'Nếu báo「Phát hiện cấu hình bị hỏng khi đọc」hoặc「Đã chặn ghi」, nghĩa là phát hiện cấu hình hỏng hoặc bản sao cục bộ không khớp cài đặt SillyTavern; hãy xác nhận cài đặt SillyTavern bình thường và chờ tải lại, hoặc khôi phục bằng bản sao lưu cấu hình đã xuất trước đó.',
      'Nếu báo「Không tìm thấy bản ghi cấu hình toàn cục, bộ nhớ vẫn còn hồ sơ cấu hình」, hãy vào trang「Quản lý dữ liệu」chọn hồ sơ cấu hình cần khôi phục (trước khi chọn sẽ không ghi đè cấu hình toàn cục).',
      'Xác nhận máy chủ SillyTavern chạy bình thường và có quyền ghi tệp cấu hình; chờ xác nhận đã ghi xuống đĩa rồi mới làm mới trang.',
    ],
  },

  // ─── 主动中止（严禁匹配裸词 已中止/已取消，并排除 V2 回放/清理/召回保护）───
  {
    id: 'aborted',
    test: ({ text }) => !ABORT_EXCLUSION_RE.test(text) && ABORT_MATCH_RE.test(text),
    summary: 'Yêu cầu bị chủ động hủy (thường do bạn bấm dừng, đổi cuộc trò chuyện hoặc đóng bảng điều khiển).',
    steps: [
      'Nếu bạn tự dừng thì có thể bỏ qua bản ghi này.',
      'Nếu không dừng thủ công mà vẫn bị hủy, hãy kiểm tra mạng có bị ngắt giữa chừng không rồi thử lại.',
    ],
  },

  // ─── 浏览器存储配额（仅在无 HTTP 状态码时匹配，避免劫持 API 429 quota）───
  {
    id: 'storage-quota',
    test: ({ status, text }) => status === null
      && /quotaexceeded|(?:storage|browser|indexeddb|localstorage|cache|disk)[^\n.]{0,40}exceeded the quota|exceeded the quota[^\n.]{0,30}(?:storage|indexeddb|localstorage|browser)|storage[^\n.]{0,30}full|out of storage|存储空间不足|localstorage[^\n.]{0,40}(?:full|quota|已满|空间不足)/.test(text),
    summary: 'Bộ nhớ cục bộ của trình duyệt đã đầy, không ghi được cài đặt hoặc bộ nhớ đệm.',
    steps: [
      'Nếu cần dọn bộ nhớ đệm nhập từ ngoài, hãy chuyển sang「Chế độ nâng cao」ở thanh trên, rồi vào trang「Nhập từ ngoài」bấm「Xóa bộ nhớ đệm nhập」.',
      'Dọn dung lượng lưu trữ mà các trang web hoặc tiện ích mở rộng khác trong trình duyệt đang chiếm.',
      'Ở chế độ riêng tư / ẩn danh, hạn mức lưu trữ bị giới hạn mạnh, hãy dùng cửa sổ thường.',
    ],
  },

  // ─── 启动 / 宿主 / 界面就绪 ───
  {
    id: 'startup',
    test: /等待 ?sillytavern|core apis not available|getcontext\(\)|not ready after|jquery|#extensionsmenu|failed to initialize\. core|插件启动|插件无法启动|host doc|failed to load one or more critical apis/,
    summary: 'Khởi tạo tiện ích thất bại: chưa chờ được API lõi của SillyTavern sẵn sàng.',
    steps: [
      'Làm mới trang (Ctrl+F5).',
      'Xác nhận SillyTavern không quá cũ và đã bật tiện ích này trong trình quản lý tiện ích mở rộng.',
      'Cài nhiều tiện ích sẽ tải chậm, hãy chờ tải xong rồi mới mở tiện ích; nếu vẫn lỗi, kiểm tra lỗi của các tiện ích khác trong console trình duyệt.',
    ],
  },
  {
    id: 'ui-not-ready',
    test: /ui元素未初始化|cannot find .*dom|popup dom|ui surface is not registered|界面未初始化/,
    summary: 'Giao diện chưa tải xong đã kích hoạt thao tác.',
    steps: [
      'Đóng rồi mở lại bảng điều khiển của tiện ích.',
      'Nếu vẫn xảy ra thì làm mới trang.',
    ],
  },

  // ─── 模板变量 / 表达式（排在 HTTP 状态码之前，防止表达式里的 status=500 等字样被误判）───
  {
    id: 'template-vars',
    test: /\[条件模板\]|\[db\.(?:expr|rand|calc|max|min)\]|\[orm\]|模板变量|evaluatecondexpression|表达式执行失败|随机数生成失败/,
    summary: 'Biểu thức biến mẫu ({{db.xxx}} hoặc mẫu điều kiện) trong sổ thế giới / prompt phân tích thất bại.',
    steps: [
      'Mở mục sổ thế giới hoặc prompt tương ứng, đối chiếu tên biến, tên bảng, tên cột có khớp hoàn toàn với tiêu đề bảng hiện tại không, và kiểm tra ngoặc, dấu nháy có đóng đủ cặp không.',
      'Xác nhận tên hàm, toán tử và định dạng tham số đúng (ví dụ cận trên/dưới của khoảng số ngẫu nhiên, hai vế của biểu thức số học có đủ toán hạng không).',
      'Thay biểu thức bằng một ví dụ đơn giản nhất để xác nhận chạy được, rồi tăng dần độ phức tạp.',
    ],
  },

  // ─── 向量 Embedding / Rerank 专属规则（排在 HTTP / Timeout / 网络通用规则之前）───
  {
    id: 'vector-rerank-required',
    attachHttpStatus: true,
    test: /向量表格模式依赖\s*rerank|撤回纪要条目|向量表格模式不回退\s*embedding|vector_rerank_failed/,
    summary: 'Xếp hạng lại Rerank của chế độ bảng vector thất bại, lần truy hồi này đã dừng và rút lại các mục kỷ yếu (chế độ bảng vector không quay về sắp xếp theo Embedding).',
    steps: [
      'Chế độ bảng vector bắt buộc phải cấu hình dịch vụ Rerank khả dụng, không thể bỏ qua bằng cách xóa trống địa chỉ Rerank.',
      'Vào bảng「Embedding / Rerank」ở trang「Chế độ điền bảng」(cần chọn chế độ bảng vector hoặc chế độ giao hỏa) để đối chiếu địa chỉ Rerank đầy đủ (đến cấp /rerank), API Key và tên mô hình.',
      'Thời gian chờ của cổng Rerank cố định 30 giây, tăng thời gian chờ API chính ở trang「API」không có tác dụng; nếu thường xuyên hết thời gian chờ hoặc lỗi mạng, hãy đổi sang dịch vụ hoặc reverse proxy ổn định hơn và hỗ trợ CORS.',
      'Khi tạm thời không có dịch vụ Rerank khả dụng, hãy vào trang「Chế độ điền bảng」đổi sang「Chế độ giao hỏa」hoặc「Chế độ bảng cổ điển」.',
    ],
  },
  {
    id: 'vector-rerank-fallback',
    attachHttpStatus: true,
    test: /rerank 调用失败|rerank 响应没有任何可用的评分/,
    summary: 'Rerank không có hiệu lực, lượt giao hỏa này đã quay về chỉ sắp xếp theo độ tương đồng Embedding.',
    steps: [
      'Vào bảng「Embedding / Rerank」ở trang「Chế độ điền bảng」(cần chọn chế độ bảng vector hoặc chế độ giao hỏa) để đối chiếu địa chỉ API Rerank đầy đủ (phải điền đến cấp /rerank), API Key và tên mô hình.',
      'Khi lỗi có「Network failure / Failed to fetch」thì thường là nhà cung cấp không cho trình duyệt kết nối thẳng khác nguồn, hãy đổi sang dịch vụ Rerank hỗ trợ CORS hoặc địa chỉ reverse proxy.',
      'Khi lỗi có「hết thời gian chờ」nghĩa là đã vượt giới hạn cố định 30 giây của cổng Rerank (chỉnh thời gian chờ chính ở trang「API」không có tác dụng); khi lỗi có「không có điểm số khả dụng」hãy đổi sang nhà cung cấp tương thích định dạng Jina / Cohere (results[].index / relevance_score).',
      'Ở chế độ giao hỏa nếu không muốn dùng xếp hạng lại, có thể xóa trống cả địa chỉ và mô hình Rerank, nhật ký sẽ không còn lỗi này.',
    ],
  },
  {
    id: 'vector-api-error',
    attachHttpStatus: true,
    test: ({ status, text }) => /\b(?:embedding|rerank)\b/.test(text)
      && (
        (status !== null && status >= 400 && status <= 599)
        || /超时|timed out|\btimeout\b|网络失败|failed to fetch|network ?error|fetch failed|enotfound|econnrefused|econnreset|etimedout|err_|cors|请求失败|request failed|不是合法 json|unauthorized|invalid[ _-]?api[ _-]?key|rate[ _-]?limit|model[^\n]{0,30}not found|not found/.test(text)
      ),
    summary: 'Yêu cầu dịch vụ vector Embedding / Rerank thất bại (xác thực, địa chỉ, giới hạn tốc độ, hết thời gian chờ hoặc sự cố mạng).',
    steps: [
      'Vào bảng「Embedding / Rerank」ở trang「Chế độ điền bảng」(cần chọn chế độ bảng vector hoặc chế độ giao hỏa) kiểm tra địa chỉ API, API Key và tên mô hình tương ứng (lưu ý không cấu hình ở trang「API」).',
      '401 / 403: kiểm tra khóa và quyền dùng mô hình; 404: kiểm tra đường dẫn API và chính tả tên mô hình; 429: thử lại sau hoặc giảm tần suất gọi.',
      'Về hết thời gian chờ: cổng Embedding cố định 45 giây, cổng Rerank cố định 30 giây, tăng thời gian chờ API chính ở trang「API」không có tác dụng; nếu liên tục hết thời gian chờ hoặc lỗi mạng, hãy đổi sang dịch vụ hoặc reverse proxy ổn định và hỗ trợ CORS.',
      'Khi tạm thời chưa sửa được, có thể vào trang「Chế độ điền bảng」chuyển sang「Chế độ bảng cổ điển」hoặc「Chế độ truy hồi logic bằng mô hình LLM」.',
    ],
  },

  // ─── 世界书读错专属规则（排在 HTTP / Timeout 之前）───
  {
    id: 'worldbook-api-unavailable',
    test: /worldbookhostapiunavailableerror|strictlorebookread:api_unavailable|(?:worldbookreaderror|strictlorebookread|worldbook|lorebook|世界书)[^\n]{0,120}\bapi_unavailable\b/,
    summary: 'Mô-đun sổ thế giới của host không khả dụng, hiện không thể đọc hoặc ghi sổ thế giới.',
    steps: [
      'Làm mới trang SillyTavern (Ctrl+F5), xác nhận SillyTavern tải đầy đủ và đã bật「Trợ lý SillyTavern (JS-Slash-Runner)」hoặc API sổ thế giới host tương thích.',
      'Mở bảng sổ thế giới có sẵn của SillyTavern để xác nhận các mục tải bình thường; nếu vẫn bất thường hãy kiểm tra lỗi trong console của trình duyệt.',
    ],
  },
  {
    id: 'worldbook-scope-changed',
    test: /strictlorebookread:scope_changed|(?:worldbookreaderror|strictlorebookread|worldbook|lorebook|世界书)[^\n]{0,120}\bscope_changed\b/,
    summary: 'Cuộc trò chuyện hoặc nhân vật đã bị đổi trong lúc đọc sổ thế giới, lần đọc này đã bị hủy để tránh lẫn dữ liệu.',
    steps: [
      'Đây là cơ chế bảo vệ chống lẫn dữ liệu, dữ liệu cũ không bị ghi hỏng.',
      'Chờ cuộc trò chuyện hiện tại tải ổn định rồi chạy lại một lần là được; trong lúc thao tác đừng đổi cuộc trò chuyện hoặc nhân vật liên tục.',
    ],
  },
  {
    id: 'worldbook-not-found',
    test: /strictlorebookread:lorebook_not_found|(?:worldbookreaderror|strictlorebookread|worldbook|lorebook|世界书)[^\n]{0,120}\blorebook_not_found\b|\b(?:worldbook|lorebook)\b(?:\s+['"`][^'"`\r\n]+['"`])?\s+(?:not found|does not exist|(?:is\s+)?missing)\b|世界书(?!\s*条目)\s*(?:[“"'`][^”"'`\r\n]+[”"'`])?\s*(?:未能找到|无法找到|找不到|不存在)|(?:未能找到|无法找到|找不到)\s*世界书(?!\s*条目)/,
    summary: 'Thiếu sổ thế giới đã liên kết: sổ thế giới đích không tồn tại, đã đổi tên hoặc đã bị xóa.',
    steps: [
      'Mở bảng sổ thế giới có sẵn của SillyTavern, xác nhận sổ thế giới đích vẫn còn.',
      'Xác nhận thẻ nhân vật hiện tại đã liên kết đúng sổ thế giới, hoặc vào trang chức năng tương ứng chọn lại sổ thế giới đích rồi lưu.',
    ],
  },
  {
    id: 'worldbook-read',
    test: /worldbookreaderror_acu|strictlorebookreaderror_acu|strictlorebookread:/,
    summary: 'Đọc nghiêm ngặt sổ thế giới thất bại (API host bất thường, thiếu sổ thế giới đã liên kết hoặc ngữ cảnh trò chuyện đã thay đổi).',
    steps: [
      'Kiểm tra theo loại lỗi: api_unavailable thì kiểm tra API sổ thế giới host và Trợ lý SillyTavern; scope_changed thì quay lại cuộc trò chuyện đích rồi thử lại; lorebook_not_found thì kiểm tra sổ thế giới đã liên kết có tồn tại không.',
      'Mở bảng sổ thế giới có sẵn của SillyTavern xác nhận đọc được sổ thế giới đích, rồi thử lại thao tác này.',
    ],
  },

  // ─── 酒馆侧 API 配置 ───
  {
    id: 'tavern-profile',
    test: ({ status, text }) => status === null
      && !CONNECTION_LAYER_RE.test(text)
      && /未选择(?:酒馆)?连接预设|无法找到\s*id\s*为|没有配置\s*api|没有选择预设|无法读取该代理配置|不是\s*chat\s*completion|需要有效的\s*chat\s*completion\s*连接预设|连接预设[^\n]{0,20}(?:不存在|无效)|connection profile[^\n]{0,30}(?:not found|invalid|missing|not configured)|chưa chọn preset kết nối|không tìm thấy preset kết nối|chưa cấu hình api|preset kết nối[^\n]{0,30}(?:không tồn tại|không hợp lệ|thất bại)/.test(text),
    summary: '「Preset kết nối」SillyTavern đã chọn không khả dụng: đã bị xóa, đổi tên, không phải Chat Completion, hoặc chưa cấu hình API bên trong.',
    steps: [
      'Mở「Kết nối API」→「Cấu hình kết nối」ở góc trên bên trái SillyTavern, xác nhận preset đó tồn tại, loại là Chat Completion và đã gắn API cùng preset.',
      'Quay lại trang「API」của tiện ích, chọn lại preset kết nối một lần rồi lưu.',
      'Cũng có thể đổi sang chế độ「API tùy chỉnh」, điền thẳng địa chỉ API, khóa và mô hình.',
    ],
  },
  {
    id: 'tavern-helper-missing',
    test: /tavernhelper\.generateraw|未检测到酒馆助手|主api生成不可用|connectionmanagerrequestservice 不可用|请检查酒馆版本|js-slash-runner|không phát hiện tavern ?helper|không thể tạo bằng api chính|connectionmanagerrequestservice không khả dụng|kiểm tra phiên bản sillytavern/,
    summary: 'Thiếu tiện ích「Trợ lý SillyTavern (TavernHelper)」, hoặc SillyTavern quá cũ nên không gọi được API chính.',
    steps: [
      'Cài và bật「Trợ lý SillyTavern (JS-Slash-Runner)」trong trình quản lý tiện ích mở rộng.',
      'Cập nhật SillyTavern lên bản mới nhất rồi làm mới trang.',
      'Cách tạm thời: vào trang「API」đổi sang chế độ「API tùy chỉnh」, không phụ thuộc API chính của SillyTavern.',
    ],
  },
  {
    id: 'api-config-incomplete',
    test: /url\s*或模型未配置|缺少\s*embedding\s*endpoint|缺少\s*embedding\s*model|rerank\s*endpoint\s*为空|rerank\s*model\s*为空|api\s*端点必须是\s*http\s*或\s*https|缺少数据库独立\s*api\s*配置|(?:自定义|独立)?\s*api\s*(?:配置|地址|url|模型|密钥)?\s*(?:未配置|未填写|不完整)|endpoint\s*(?:为空|missing|未配置)|未配置\s*api|thiếu\s*embedding\s*(?:endpoint|model)|rerank\s*(?:endpoint|model)\s*(?:rỗng|trống)|api[^\n]{0,30}(?:chưa được cấu hình|chưa cấu hình|chưa điền)|endpoint[^\n]{0,20}(?:rỗng|trống)/,
    summary: 'Cấu hình API chưa đầy đủ hoặc sai định dạng: địa chỉ API, khóa hoặc tên mô hình chưa điền đúng.',
    steps: [
      'Vào trang「API」điền đủ địa chỉ API của preset đó (phải bắt đầu bằng http:// hoặc https://), API Key và tên mô hình, rồi lưu preset.',
      'Với lỗi liên quan vector, hãy kiểm tra địa chỉ và mô hình Embedding / Rerank ở bảng「Embedding / Rerank」trong trang「Chế độ điền bảng」(cần chọn chế độ bảng vector hoặc chế độ giao hỏa).',
      'Xác nhận chức năng tương ứng (điền bảng / đẩy cốt truyện / viết tiếp thông minh / mô phỏng thế giới) đang chọn đúng preset đã điền đủ này.',
    ],
  },

  // ─── 网络：带明确错误码的连接层故障（排在 HTTP 状态码之前）───
  {
    id: 'network-offline',
    attachHttpStatus: true,
    test: /err_internet_disconnected|err_network_changed|网络已断开|网络连接已断开|设备离线/,
    summary: 'Mạng của máy đã ngắt, hoặc mạng bị chuyển giữa chừng khi gửi yêu cầu.',
    steps: [
      'Xác nhận máy tính / điện thoại đã kết nối mạng.',
      'Sau khi đổi Wi-Fi, mạng dây hoặc VPN, hãy làm mới trang SillyTavern rồi thử lại.',
    ],
  },
  {
    id: 'network-blocked-by-client',
    attachHttpStatus: true,
    test: /err_blocked_by_client|blocked by client|被扩展拦截/,
    summary: 'Yêu cầu bị tiện ích mở rộng của trình duyệt (chặn quảng cáo / bảo vệ quyền riêng tư) chặn, chưa được gửi đi.',
    steps: [
      'Thêm địa chỉ SillyTavern vào danh sách trắng của tiện ích chặn quảng cáo, hoặc tạm tắt tiện ích đó rồi làm mới trang.',
      'Cũng có thể bật「Gửi qua kênh SillyTavern」cho preset API đó, để backend SillyTavern gửi yêu cầu thay.',
    ],
  },
  {
    id: 'network-mixed-content',
    attachHttpStatus: true,
    test: /mixed content|混合内容/,
    summary: 'Trang SillyTavern là https nhưng địa chỉ API là http, trình duyệt đã chặn yêu cầu theo quy tắc「nội dung hỗn hợp」.',
    steps: [
      'Đổi địa chỉ API sang địa chỉ bắt đầu bằng https.',
      'Hoặc bật「Gửi qua kênh SillyTavern」cho preset API đó, để backend SillyTavern chuyển tiếp.',
    ],
  },
  {
    id: 'network-cors',
    attachHttpStatus: true,
    test: /\bcors\b|cross-origin|access-control-allow-origin|preflight/,
    summary: 'Trình duyệt chặn liên miền (CORS): nhà cung cấp này không cho trang web gọi trực tiếp.',
    steps: [
      'Bật「Gửi qua kênh SillyTavern」cho preset API đó, để backend SillyTavern chuyển tiếp thay (khuyên dùng).',
      'Hoặc đổi sang dịch vụ trung chuyển hỗ trợ rõ ràng kết nối thẳng từ trình duyệt (trả về Access-Control-Allow-Origin).',
    ],
  },
  {
    id: 'network-dns',
    attachHttpStatus: true,
    test: /enotfound|eai_again|getaddrinfo|err_name_not_resolved|name not resolved|\bdns\b|域名解析/,
    summary: 'Phân giải tên miền thất bại: tên miền trong địa chỉ API không tìm thấy máy chủ tương ứng.',
    steps: [
      'Kiểm tra tên miền trong địa chỉ API có viết sai, thừa dấu cách hay thiếu chữ không.',
      'Sao chép địa chỉ mở trong trình duyệt; nếu không mở được hãy đổi DNS hoặc kiểm tra proxy / VPN.',
      'Khi đã bật「Gửi qua kênh SillyTavern」, nghĩa là máy chủ chạy SillyTavern không phân giải được tên miền đó, cần kiểm tra mạng và DNS trên máy chủ đó.',
    ],
  },
  {
    id: 'network-refused',
    attachHttpStatus: true,
    test: /econnrefused|err_connection_refused|connection refused|连接被拒绝|拒绝连接/,
    summary: 'Địa chỉ đích từ chối kết nối: không có dịch vụ nào chạy trên địa chỉ và cổng đó.',
    steps: [
      'Mô hình cục bộ (Ollama, KoboldCpp, LM Studio, v.v.): xác nhận chương trình đã khởi động, số cổng khớp với địa chỉ API.',
      'Kiểm tra http / https ở đầu địa chỉ có khớp với giao thức thực tế của dịch vụ không.',
      'Khi SillyTavern chạy trên máy chủ từ xa hoặc trong Docker, 127.0.0.1 / localhost trong địa chỉ là chính máy chủ đó, cần đổi sang địa chỉ mà nó truy cập được.',
    ],
  },
  {
    id: 'network-reset',
    attachHttpStatus: true,
    test: /econnreset|err_connection_reset|err_connection_closed|err_empty_response|socket hang up|connection reset|other side closed|typeerror: terminated|连接被重置|连接中断/,
    summary: 'Kết nối bị ngắt giữa chừng sau khi đã thiết lập (connection reset), thường do proxy, trạm trung chuyển hoặc nhà cung cấp chủ động ngắt.',
    steps: [
      RETRY_LATER,
      'Yêu cầu streaming lâu không có dữ liệu dễ bị proxy trung gian cắt: có thể vào「Tổng quan」→「Công tắc」→「Cài đặt cơ bản」tắt「Bật xuất streaming」, hoặc đổi sang tuyến ổn định hơn.',
      'Nếu lặp lại liên tục, hãy đổi kênh API khác, hoặc liên hệ trạm trung chuyển xác nhận dịch vụ có ổn định không.',
    ],
  },
  {
    id: 'network-connect-timeout',
    attachHttpStatus: true,
    test: /etimedout|err_connection_timed_out|err_timed_out|connect ?timeout|und_err_connect_timeout|连接超时/,
    summary: 'Kết nối tới máy chủ đích hết thời gian chờ: máy chủ không phản hồi, thường do mạng không thông, bị tường lửa hoặc mạng khu vực chặn.',
    steps: [
      'Sao chép địa chỉ API mở trong trình duyệt, xác nhận mạng hiện tại truy cập được; truy cập dịch vụ ở nước ngoài thường cần proxy.',
      'Khi đã bật「Gửi qua kênh SillyTavern」, nghĩa là máy chủ chạy SillyTavern không kết nối được địa chỉ đó, cần cấu hình proxy mạng cho máy chủ.',
      'Đây không phải mô hình trả lời chậm: tăng「Hết thời gian chờ (giây)」không giải quyết được hết thời gian chờ kết nối.',
    ],
  },
  {
    id: 'network-ssl',
    attachHttpStatus: true,
    test: /err_cert|err_ssl|certificate|self[ _-]signed|unable_to_verify|\bssl\b|\btls\b|证书/,
    summary: 'Kiểm tra chứng chỉ HTTPS thất bại: chứng chỉ máy chủ hết hạn, tự ký hoặc không khớp tên miền.',
    steps: [
      'Sao chép địa chỉ API mở trong trình duyệt, xem có cảnh báo chứng chỉ không.',
      'Kiểm tra giờ hệ thống của máy tính có đúng không, sai giờ cũng làm chứng chỉ mất hiệu lực.',
      'Dịch vụ tự dựng hãy dùng chứng chỉ hợp lệ; lỗi chứng chỉ của trạm trung chuyển hãy liên hệ bên vận hành.',
    ],
  },
  {
    id: 'network-proxy',
    attachHttpStatus: true,
    test: ({ status, text }) => status === 407 || /err_proxy|err_tunnel|proxy connection|tunneling socket|proxy authentication|代理服务器/.test(text),
    summary: 'Kết nối máy chủ proxy thất bại, hoặc proxy yêu cầu xác thực (407).',
    steps: [
      'Kiểm tra cài đặt proxy của hệ thống / trình duyệt: phần mềm proxy có đang chạy không, cổng có đúng không.',
      'Khi đã bật「Gửi qua kênh SillyTavern」, hãy kiểm tra cấu hình proxy trong config.yaml của máy chủ SillyTavern.',
      'Tạm tắt proxy rồi thử lại, để xác nhận vấn đề có nằm ở proxy không.',
    ],
  },

  // ─── 语义根因层（排在 http-403 / http-400 / http-5xx 之前，高置信语义词穿透状态码）───
  {
    id: 'api-region-blocked',
    attachHttpStatus: true,
    test: /unsupported_country|country, region,? or territory|location is not supported|user location|地区不支持|所在地区/,
    summary: 'Nhà cung cấp không phục vụ khu vực hiện tại (xét theo IP đầu ra của yêu cầu).',
    steps: [
      'Đổi sang tuyến trung chuyển hỗ trợ khu vực hiện tại, hoặc gửi yêu cầu qua proxy từ khu vực được hỗ trợ.',
      'Khi đã bật「Gửi qua kênh SillyTavern」, căn cứ xét là IP đầu ra của máy chủ SillyTavern, không phải máy của bạn.',
    ],
  },
  {
    id: 'api-quota',
    attachHttpStatus: true,
    // 429 + 「quota exceeded」在 Gemini 等服务商是「每分钟配额」限流，归 http-429；
    // Anthropic `credit balance is too low`（常伴 HTTP 400）等明确余额措辞穿透状态码归额度耗尽。
    test: ({ status, text }) => status === 402
      || /insufficient[ _]quota|exceeded your current quota|credit balance is too low|insufficient[ _](?:balance|funds|credits?)|billing[ _](?:hard[ _])?limit|billing_not_active|余额不足|额度不足|额度已用完|欠费|账户余额/.test(text)
      || (status !== 429 && /quota (?:exceeded|exhausted)/.test(text)),
    summary: 'Hạn mức hoặc số dư tài khoản đã hết (không liên quan tần suất yêu cầu, chờ đợi sẽ không tự khôi phục).',
    steps: [
      'Đăng nhập trang quản trị của nhà cung cấp / trạm trung chuyển xem số dư và hóa đơn, nạp thêm hoặc đổi sang API Key còn số dư.',
      'Hạn mức miễn phí thường đặt lại theo ngày hoặc theo tháng, có thể chờ đặt lại rồi dùng tiếp.',
      'Xác nhận preset hiện tại đang điền đúng Key bạn nghĩ (có nhiều preset thì dễ dùng nhầm).',
    ],
  },
  {
    id: 'content-filter',
    attachHttpStatus: true,
    test: /content[ _-]?filter|content_policy|safety (?:setting|filter|system)|safety_ratings|blocked by[^\n]{0,30}(?:safety|policy|filter|moderation|content)|finish_reason["'\s:=]+(?:safety|content_filter|prohibited_content|recitation)|(?:flagged as|flagged by)[^\n]{0,30}(?:unsafe|inappropriate|harmful|moderation|policy)|prohibited_content|\brecitation\b|内容审查|违规内容|敏感内容|安全策略|触发安全过滤/,
    summary: 'Nội dung bị kiểm duyệt an toàn của nhà cung cấp chặn, mô hình từ chối hoặc cắt bớt đầu ra.',
    steps: [
      'Dùng mô hình hoặc kênh kiểm duyệt lỏng hơn; kênh chính thức thường rất nghiêm với nội dung người lớn / bạo lực.',
      'Điều chỉnh cách diễn đạt trong prompt hoặc sổ thế giới gây kích hoạt kiểm duyệt.',
      'Nếu điền bảng bị chặn, có thể vào「Bàn điền bảng」điền bảng thủ công hoặc bỏ qua tầng này.',
    ],
  },
  {
    id: 'proxy-html-response',
    attachHttpStatus: true,
    test: ({ status, text }) =>
      /<!doctype\s+html|<html\b|返回了\s*html|returned\s+html|expected json[^\n]{0,40}html|unexpected token\s*['"`]?<['"`]?/.test(text)
      || (status !== null && /\bhtml:\s/.test(text)),
    summary: 'API trả về trang HTML thay vì JSON, thường do điền sai địa chỉ API, sai đường dẫn reverse proxy, hoặc bị Cloudflare / trang đăng nhập chặn.',
    steps: [
      'Vào trang「API」đối chiếu địa chỉ API (chú ý đường dẫn cuối có thừa hay thiếu /v1, đừng điền địa chỉ trang quản trị web của trạm trung chuyển).',
      'Sao chép địa chỉ API mở ở thẻ mới của trình duyệt, xác nhận không phải trang đăng nhập, trang thông báo bảo trì hay trang xác minh người dùng của Cloudflare.',
      'Nếu dùng trạm trung chuyển, thử bật hoặc đổi「Gửi qua kênh SillyTavern」, hoặc đổi sang tuyến khả dụng khác.',
    ],
  },
  {
    id: 'http-401',
    attachHttpStatus: true,
    // Gemini 常返回 HTTP 400 + API_KEY_INVALID / API key not valid，允许高置信密钥无效词穿透状态码。
    test: ({ status, text }) => status === 401
      || /api_key_invalid|api key not valid|invalid[ _-]?api[ _-]?key|incorrect api key|invalid x-api-key/.test(text)
      || (status === null && /unauthorized|authentication[ _-]?error|no auth credentials|令牌无效|密钥无效|api key 无效/.test(text)),
    summary: 'API từ chối yêu cầu: khóa không hợp lệ, nhập sai hoặc đã hết hạn (401).',
    steps: [
      'Vào trang「API」, mở preset đang dùng, kiểm tra API Key có đầy đủ và không thừa khoảng trắng.',
      'Xác nhận nhà cung cấp của Key này khớp với địa chỉ API và「Giao thức API」(ví dụ Key của OpenAI không thể dùng cho địa chỉ Claude).',
      'Nếu là trạm trung chuyển, đăng nhập trang để xác nhận Key vẫn còn hiệu lực, chưa bị vô hiệu hóa.',
    ],
  },
  {
    id: 'context-length',
    attachHttpStatus: true,
    test: ({ status, text }) => status !== 429
      && /context[ _-]?length|maximum context|context window|too many tokens|token count exceeds|tokens? (?:exceed|limit|too long)|prompt is too long|input is too long|max_tokens.*(?:exceed|invalid)|超出.*(?:上下文|长度)|上下文.*(?:超限|过长)|token.*超|vượt[^\n]{0,30}(?:ngữ cảnh|độ dài)|ngữ cảnh[^\n]{0,30}(?:vượt|quá dài)/.test(text),
    summary: 'Nội dung gửi cho mô hình quá dài, vượt giới hạn ngữ cảnh của mô hình.',
    steps: [
      'Điền bảng: vào「Bàn điền bảng」→「Cài đặt cập nhật tự động」→ mở「Tham số nâng cao」, giảm「Kích thước lô」hoặc「Số tầng ngữ cảnh」xuống một chút.',
      'Viết tiếp thông minh (chế độ nâng cao): giảm「Số tầng cửa sổ đọc nội dung」「Ngưỡng tự động tóm tắt phiên」và các ngân sách đọc.',
      'Dùng mô hình có ngữ cảnh lớn hơn, hoặc rút gọn prompt tùy chỉnh và các mục sổ thế giới quá dài.',
    ],
  },

  // ─── 格林推演（世界推演）与世界书智能决策（排在 http-403 与 continuation 之前）───
  {
    id: 'world-simulation',
    test: ({ status, text }) => status === null
      && !TIMEOUT_OR_NETWORK_RE.test(text)
      && /格林推演|world_simulation|world-simulation/.test(text),
    summary: 'Mô phỏng thế giới bị cản trở khi chạy hoặc kiểm tra trạng thái không đạt.',
    steps: [
      'Chuyển sang「Chế độ cao cấp」ở thanh trên rồi mở trang「Mô phỏng thế giới」, xem mô tả lỗi cụ thể trong dòng thời gian và trạng thái chạy.',
      'Nếu báo sổ cái / mốc neo hết hạn (LEDGER_STALE / ANCHOR_STALE / REVISION_CONFLICT) hoặc bị chặn quyền (FORBIDDEN / UNAUTHORIZED), nghĩa là tầng trò chuyện hoặc trạng thái sổ cái đã được cập nhật, làm mới trạng thái rồi chạy lại là được.',
      'Nếu báo lỗi giao thức hoặc tác tử con (AGENT_*), hãy kiểm tra preset API gắn với từng kênh Agent ở trang「Mô phỏng thế giới」có khả dụng không, ưu tiên mô hình tuân thủ chỉ dẫn ổn định hơn.',
    ],
  },
  {
    id: 'agent-decision',
    test: ({ status, text }) => status === null
      && !TIMEOUT_OR_NETWORK_RE.test(text)
      && /agent_decision_shard_|agent_request_error|\[agent决策\]|getagentpromptconfig|agent世界书/.test(text),
    summary: 'Quyết định thông minh của Agent sổ thế giới thất bại (yêu cầu phân đoạn hoặc phân tích kết quả quyết định bất thường).',
    steps: [
      'Chuyển sang「Chế độ nâng cao」ở thanh trên rồi vào trang「Agent」, xác nhận preset API đã chọn khả dụng và cấu hình sổ thế giới tiếp quản đúng.',
      'Nếu nhật ký có agent_request_error, xem phần trong ngoặc hoặc dòng nhật ký ngay trước để tìm nguyên nhân về khóa, mạng hoặc giới hạn tốc độ.',
      'Khi phân tích phân đoạn thường xuyên thất bại, hãy đổi sang mô hình tuân thủ chỉ dẫn ổn định hơn, hoặc giảm giới hạn mục ứng viên và số luồng đồng thời.',
    ],
  },

  // ─── HTTP 状态码（识别到状态码时按状态码判定）───
  {
    id: 'http-403',
    attachHttpStatus: true,
    // 词边界并排除 `[a-z0-9_]+_forbidden`，避免业务错误码（如 WORLD_SIMULATION_*_FORBIDDEN）误判 403。
    test: httpRule(
      status => status === 403,
      /(?<![a-z0-9_])forbidden\b|permission[ _-]?denied|not allowed to|access denied|无权访问|权限不足/,
    ),
    summary: 'Nhà cung cấp từ chối truy cập (403): Key không có quyền dùng mô hình đó, hoặc nguồn yêu cầu bị hạn chế.',
    steps: [
      'Xác nhận Key có quyền dùng mô hình đã chọn (một số mô hình cần mở riêng hoặc cấp tài khoản cao hơn).',
      'Một số nhà cung cấp từ chối yêu cầu kết nối thẳng từ trình duyệt: hãy bật「Gửi qua kênh SillyTavern」cho preset đó.',
      'Nếu là trạm trung chuyển, liên hệ bên vận hành xác nhận tài khoản hoặc IP có bị hạn chế không.',
    ],
  },
  {
    id: 'http-404',
    attachHttpStatus: true,
    test: httpRule(status => status === 404 || status === 405, /not[ _]found.*(?:model|endpoint|route)|model.*(?:not found|does not exist|not exist)|no such model|unknown model|invalid model|模型不存在|找不到模型/),
    summary: 'Địa chỉ API hoặc tên mô hình không tồn tại (404 / 405).',
    steps: [
      'Vào trang「API」kiểm tra địa chỉ API: mỗi nhà cung cấp yêu cầu khác nhau về việc có /v1 ở cuối hay không, đừng tự thêm đường dẫn cụ thể như /chat/completions, hãy điền theo tài liệu của nhà cung cấp.',
      'Bấm「Lấy danh sách mô hình」để chọn lại mô hình, tránh gõ tay sai tên mô hình.',
      'Xác nhận nhà cung cấp vẫn cung cấp mô hình đó, mô hình cũ có thể đã ngừng hoạt động.',
    ],
  },
  {
    id: 'api-timeout',
    attachHttpStatus: true,
    test: httpRule(status => status === 408 || status === 504 || status === 524, /timeouterror|timed out|\btimeout\b|gateway time-?out|请求超时|响应超时|读取超时/),
    summary: 'Chờ phản hồi quá thời gian: đã kết nối được máy chủ nhưng không trả về phản hồi đầy đủ trong thời hạn (tiện ích hết thời gian chờ, hoặc cổng 408 / 504 / 524).',
    steps: [
      'Vào trang「API」tăng「Hết thời gian chờ (giây)」của preset đó (mặc định 300 giây), mô hình suy luận và đầu ra dài cần lâu hơn.',
      'Giảm độ dài đầu ra, hoặc vào「Bàn điền bảng」→「Cài đặt cập nhật tự động」→ mở「Tham số nâng cao」giảm「Kích thước lô」, để mỗi lần phản hồi kết thúc nhanh hơn.',
      '504 / 524 là do cổng như trạm trung chuyển hoặc Cloudflare hết kiên nhẫn trước, tăng thời gian chờ ở tiện ích không có tác dụng: hãy đổi tuyến hoặc liên hệ bên vận hành.',
    ],
  },
  {
    id: 'http-413',
    attachHttpStatus: true,
    test: httpRule(status => status === 413, /payload too large|request entity too large|请求体过大/),
    summary: 'Thân yêu cầu quá lớn, bị nhà cung cấp hoặc proxy trung gian từ chối (413).',
    steps: [
      'Vào「Bàn điền bảng」→「Cài đặt cập nhật tự động」→ mở「Tham số nâng cao」, giảm「Kích thước lô」hoặc「Số tầng ngữ cảnh」để mỗi yêu cầu nhỏ hơn.',
      'Nếu tự dựng reverse proxy (như nginx) hãy tăng client_max_body_size; giới hạn của trạm trung chuyển hãy liên hệ bên vận hành.',
    ],
  },
  {
    id: 'http-429',
    attachHttpStatus: true,
    test: httpRule(status => status === 429, /rate[ _-]?limit|too many requests|\bquota\b|resource[ _-]?exhausted|请求过于频繁|限流|配额/),
    summary: 'Yêu cầu quá dày nên bị giới hạn tốc độ (429): số yêu cầu hoặc lượng Token trong thời gian ngắn vượt giới hạn của nhà cung cấp.',
    steps: [
      'Chờ 1–2 phút rồi thử lại; thử lại liên tục trong thời gian ngắn chỉ khiến bị giới hạn lâu hơn.',
      'Trong cài đặt của chức năng tương ứng, tăng「Độ trễ thử lại」/「Độ trễ giữa các vòng」hoặc giảm số luồng đồng thời; với điền bảng có thể vào「Bàn điền bảng」→「Cài đặt cập nhật tự động」→ mở「Tham số nâng cao」giảm「Kích thước lô」.',
      'Viết tiếp thông minh (chế độ nâng cao) sẽ gửi liên tục nhiều yêu cầu, hãy dùng API hỗ trợ RPM cao, đừng dùng trạm công cộng.',
      'Nếu lỗi ghi là hết hạn mức (quota) chứ không phải tần suất, hãy đăng nhập trang quản trị của nhà cung cấp để kiểm tra số dư.',
    ],
  },
  {
    id: 'http-5xx',
    attachHttpStatus: true,
    test: httpRule(status => status >= 500 && status <= 599, /bad gateway|service unavailable|internal server error|overloaded|server error|服务器错误|服务不可用|lỗi phía máy chủ|dịch vụ không khả dụng/),
    summary: 'Máy chủ của nhà cung cấp bị lỗi hoặc quá tải (5xx), không phải vấn đề cấu hình cục bộ.',
    steps: [
      RETRY_LATER,
      'Nếu lặp lại liên tục, hãy đổi mô hình hoặc đổi kênh API; với trạm trung chuyển hãy xem thông báo của bên vận hành xem có đang bảo trì không.',
      'Khi đã bật「Gửi qua kênh SillyTavern」, lỗi 500 cũng có thể do backend SillyTavern chuyển tiếp lỗi: xem lỗi cụ thể ở cửa sổ console của máy chủ SillyTavern.',
    ],
  },
  {
    id: 'http-400',
    attachHttpStatus: true,
    test: httpRule(status => status === 400, /bad request|invalid_request_error|unsupported parameter|invalid parameter|unrecognized request argument|unknown parameter|参数错误|请求参数无效/),
    summary: 'Nhà cung cấp cho rằng nội dung yêu cầu có vấn đề (400): thường là tên mô hình hoặc một tham số không được hỗ trợ.',
    steps: [
      'Vào trang「API」xác nhận tên mô hình viết đúng, tốt nhất chọn qua「Lấy danh sách mô hình」.',
      'Nếu đã chỉnh các tham số nâng cao như temperature / top_p, hãy khôi phục mặc định rồi thử lại.',
      'Thử đổi mô hình: một số mô hình không hỗ trợ vai trò system hoặc một số trường.',
    ],
  },
  {
    id: 'http-4xx',
    attachHttpStatus: true,
    test: httpRule(status => status >= 400 && status <= 499),
    summary: 'Nhà cung cấp đã từ chối yêu cầu này (4xx), nguyên nhân cụ thể nằm trong nội dung lỗi.',
    steps: [
      'Đọc trường message / code mà nhà cung cấp trả về trong lỗi, sửa tên mô hình, tham số hoặc địa chỉ API theo gợi ý.',
      'Xác nhận「Giao thức API」ở trang「API」khớp với nhà cung cấp, chọn tên mô hình qua「Lấy danh sách mô hình」.',
      SEE_PREVIOUS_LOG,
    ],
  },
  {
    id: 'api-upstream-error',
    attachHttpStatus: true,
    test: /返回上游错误|lỗi từ upstream/,
    summary: 'Nhà cung cấp trả về đối tượng lỗi trong phản hồi (mã trạng thái HTTP bình thường nhưng nội dung là lỗi chứ không phải câu trả lời).',
    steps: [
      'Xem type / code / message kèm theo trong lỗi, xử lý theo ý nghĩa (hạn mức, mô hình, tham số, v.v.).',
      'Xác nhận「Giao thức API」ở trang「API」khớp với nhà cung cấp: chọn sai giao thức thì nhà cung cấp thường trả về đối tượng lỗi.',
      RETRY_LATER,
    ],
  },

  // ─── 网络（无状态码的兜底）───
  {
    id: 'network-fetch-failed',
    attachHttpStatus: true,
    test: /failed to fetch|network ?error|load failed|fetch failed|net::err|网络错误|网络失败|网络不可达|无法连接|lỗi mạng|không thể kết nối/,
    summary: 'Yêu cầu không gửi đi được hoặc không nhận được phản hồi nào (Failed to fetch). Vì lý do bảo mật trình duyệt không nêu nguyên nhân cụ thể, thường gặp nhất là bị chặn khác nguồn (CORS), địa chỉ không mở được hoặc bị tiện ích mở rộng chặn.',
    steps: [
      'Khi kết nối thẳng (đã tắt「Gửi qua kênh SillyTavern」) nguyên nhân thường gặp nhất là bị chặn khác nguồn: hãy bật「Gửi qua kênh SillyTavern」cho preset đó rồi thử lại.',
      'Sao chép địa chỉ API mở ở thẻ mới của trình duyệt, xác nhận truy cập được và không có cảnh báo chứng chỉ.',
      'Kiểm tra proxy / VPN và tiện ích chặn quảng cáo; bấm F12 mở console, net::ERR_… trong lỗi màu đỏ chính là nguyên nhân cụ thể.',
    ],
  },

  // ─── V2 历史回放 / 恢复（全部排在表结构 / 行列 / SQL 规则之前）───
  {
    id: 'v2-write-guard-schema-mismatch',
    test: /(?:写入时基底与回放基底不一致|不可严格回放的历史)[\s\S]*(?:has no column named|no such table|no such column)|(?:has no column named|no such table|no such column)[\s\S]*(?:写入时基底与回放基底不一致|不可严格回放的历史)/,
    summary: 'Bảng hoặc cột mà lần ghi này tham chiếu không tồn tại trong cấu trúc lịch sử của tầng đích (cấu trúc bảng runtime đã rẽ nhánh khỏi cấu trúc checkpoint lịch sử của tầng đó), tiện ích đã chặn trước khi ghi xuống, lịch sử trò chuyện không bị ghi hỏng.',
    steps: [
      'Đây không phải lỗi định dạng đầu ra của AI, tạo lại không giải quyết được khác biệt cấu trúc, nên tiện ích đã dừng tự động thử lại.',
      'Hãy làm mới trang để tải lại cuộc trò chuyện hiện tại, cho runtime SQLite khớp lại với cấu trúc lịch sử trò chuyện; nếu gần đây đã đổi hoặc sửa mẫu bảng, hãy hoàn tất đồng bộ mẫu chính thức trong「Quản lý dữ liệu」hoặc cài đặt mẫu trước.',
      'Nếu đang bắt kịp thủ công các tầng đầu và sau tầng đó đã sửa bảng/đổi mẫu, nên tiếp tục bắt kịp từ tầng sau thay đổi, hoặc xuất bản sao lưu frame dữ liệu gốc trước rồi mới kiểm tra.',
      EXPORT_LOGS,
    ],
  },
  {
    id: 'v2-write-guard-suffix-conflict',
    test: /(?:写入时基底与回放基底不一致|不可严格回放的历史)[\s\S]*导致后续楼层\s*#\d+\s*无法严格回放/,
    summary: 'Phần tăng thêm của bảng ghi vào tầng sớm xung đột với lịch sử đã có ở tầng muộn hơn (sẽ làm phát lại các tầng sau thất bại), tiện ích đã chặn trước khi ghi xuống, lịch sử trò chuyện không bị ghi hỏng.',
    steps: [
      'Đây không phải lỗi định dạng đầu ra của AI lần này, tạo lại không xóa được xung đột với bản ghi đã có ở các tầng sau, nên tiện ích đã dừng tự động thử lại.',
      'Nếu tầng muộn hơn đã điền cùng bảng này, nên dùng「Điền lại thủ công」để ghi đè một khoảng liên tục, hoặc bắt kịp từ tầng mới nhất chưa điền.',
      EXPORT_LOGS,
    ],
  },
  {
    id: 'v2-write-guard',
    test: /写入时基底与回放基底不一致|不可严格回放的历史|không thể phát lại nghiêm ngặt|không khớp trạng thái phát lại lịch sử/,
    summary: 'Phần tăng thêm của bảng lần này không khớp với trạng thái phát lại lịch sử trò chuyện, tiện ích đã chặn trước khi ghi (lịch sử không bị hỏng).',
    steps: [
      'Thường do mô hình điền trùng hàng: câu INSERT nó sinh ra xung đột row_id với hàng đã có khi phát lại theo tầng. Điền bảng / bắt kịp sẽ phản hồi lỗi này cho mô hình tự thử lại, thường không cần xử lý.',
      'Nếu cùng một tầng liên tục thất bại, nghĩa là nội dung bảng mô hình thấy không khớp với trạng thái lịch sử của tầng đó (hay gặp khi bắt kịp thủ công các tầng đầu); hãy đổi điểm bắt đầu bắt kịp hoặc thu hẹp phạm vi chọn bảng rồi thử lại.',
      EXPORT_LOGS,
    ],
  },
  {
    id: 'v2-compat-readonly',
    test: /兼容宽容(?:回放|模式)读出|仅可经兼容|phát lại tương thích khoan dung|compat_tolerant_replay|v2 恢复收敛|固化为过渡根|兼容过渡根|hội tụ khôi phục|gốc chuyển tiếp tương thích/,
    summary: 'Lịch sử bảng trong cuộc trò chuyện chỉ đọc được ở chế độ tương thích (khoan dung): một phần tăng thêm lịch sử thất bại khi phát lại nghiêm ngặt (thường do chèn trùng cùng một row_id). Việc đọc vẫn bình thường, nhưng ghi, bắt kịp và gửi mẫu sẽ bị từ chối.',
    steps: [
      'Đây không phải vấn đề của đầu ra AI lần này, thử sinh lại không sửa được lịch sử nên tiện ích không tự động thử lại.',
      'Vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」, bấm「Cố định phát lại tương thích thành gốc chuyển tiếp」: ghi kết quả đọc tương thích hiện tại thành gốc có thể phát lại nghiêm ngặt, sau đó ghi và bắt kịp trở lại bình thường (khi gộp danh tính sheetKey cần xác nhận thêm).',
      'Việc cố định không ghi lại bất kỳ storage frame gốc nào; trước khi cam kết có thể dùng「Xuất bản sao lưu frame dữ liệu gốc」(hoặc xuất bản sao lưu frame gốc đã lưu) để lưu hồ sơ, tiện đối chiếu thủ công.',
    ],
  },
  {
    id: 'checkpoint-replay',
    test: /\[v2 replay\]|v2replayoperationerror|v2 replay|checkpoint|snapshot hydrate|数据库重建|回放|增量更新流程失败|merge base|compaction|staging|provisional|临时根|phát lại|gốc tạm|gốc chuyển tiếp/,
    summary: 'Phát lại lịch sử bảng / xử lý checkpoint thất bại, dữ liệu đang hiển thị có thể không phải mới nhất.',
    steps: [
      'Làm mới trang trước, hoặc chuyển sang cuộc trò chuyện khác rồi quay lại để tiện ích nạp lại.',
      'Vào trang「Quản lý dữ liệu」bấm「Xuất Checkpoint」để giữ bản sao lưu dữ liệu, tránh thao tác sau ghi đè.',
      'Bấm「Chẩn đoán khôi phục dữ liệu V2」trong「Quản lý dữ liệu」để kiểm tra và sửa; nếu vẫn không được hãy vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」để báo lỗi.',
    ],
  },

  // ─── SQLite DDL / 结构 / 身份冲突 / 存储模式切换（全部排在 sqlite-init 之前）───
  {
    id: 'sqlite-ddl-exec',
    test: /ddl[^\n]{0,30}(?:执行|apply|run|fail|失败|error)|(?:执行|apply)[^\n]{0,20}ddl|建表失败|创建表失败|\bcreate table\b[^\n]{0,120}(?:失败|fail|error|错误|duplicate|syntax|constraint)|(?:失败|fail|error|错误|syncbridge)[^\n]{0,60}\bcreate table\b|syncbridge[^\n]{0,40}加载表[^\n]{0,20}失败|duplicate column name|alter table[^\n]{0,40}(?:失败|fail)|drop table[^\n]{0,40}(?:失败|fail)|完整 candidate sqlite hydrate 失败|candidate[^\n]{0,30}hydrate 失败|ddl[^\n]{0,30}(?:thất bại|không thể thực thi)|hydrate[^\n]{0,40}thất bại/,
    summary: 'Tạo bảng / sửa bảng (DDL) của SQLite thất bại, cấu trúc mẫu không thể hiện thực trong SQLite.',
    steps: [
      'Thường do mẫu có tên cột trùng, xung đột ràng buộc hoặc không tương thích với bảng vật lý lịch sử.',
      'Trước tiên vào「Bàn điền bảng」kiểm tra tiêu đề mẫu có cột trùng tên không, hoặc vào trang「Quản lý dữ liệu」bấm「Chẩn đoán khôi phục dữ liệu V2」và xuất bản sao lưu Checkpoint.',
      'Nếu vừa đổi mẫu bảng, hãy làm mới trang rồi thử lại; vẫn thất bại thì vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」để báo lỗi.',
    ],
  },
  {
    id: 'schema-mismatch',
    test: /schema_missing|未在 sqlite runtime 中创建|未在 sqlite 运行时|缺列|缺少列|runtime 中不存在|结构不一致|schema 不一致|表结构[^\n]{0,20}(?:不一致|缺失|不匹配)|hydrate 失败[^\n]{0,30}(?:schema|列)|schema[^\n]{0,30}(?:fail|mismatch|不一致)|chưa được tạo trong sqlite runtime|schema[^\n]{0,30}không khớp|cấu trúc[^\n]{0,20}(?:không khớp|không nhất quán)|thiếu cột/,
    summary: 'Cấu trúc bảng (cột / bảng vật lý) không khớp với kết quả tạo bảng thực tế của SQLite, đây là vấn đề dữ liệu hoặc cấu trúc mẫu, không phải lỗi tải công cụ.',
    steps: [
      'Đây không phải lỗi tải wasm hay công cụ, không cần kiểm tra việc chặn tải xuống.',
      'Vào trang「Quản lý dữ liệu」bấm「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra cấu trúc trò chuyện hiện tại, khi cần hãy「Xuất Checkpoint」lưu hồ sơ trước, và đối chiếu tiêu đề mẫu trong「Bàn điền bảng」.',
      'Nếu vừa đổi mẫu bảng, hãy làm mới trang và tải lại cuộc trò chuyện hiện tại; vẫn thất bại thì vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」để báo lỗi.',
    ],
  },
  {
    id: 'identity-conflict',
    test: /表身份[^\n]{0,20}(?:失败|冲突|歧义)|身份冲突|identity conflict|多对一冲突|同时指向|同名[^\n]{0,20}(?:冲突|重复)|物理表名冲突|sheetkey[^\n]{0,20}(?:冲突|歧义)|表名[^\n]{0,20}(?:冲突|歧义)|schema 身份|danh tính bảng[^\n]{0,20}(?:thất bại|xung đột|mơ hồ)|xung đột danh tính|xung đột tên bảng|tên bảng[^\n]{0,20}(?:xung đột|mơ hồ)|sheetkey[^\n]{0,20}(?:xung đột|mơ hồ)/,
    summary: 'Danh tính bảng bị xung đột hoặc mơ hồ: cùng một tên bảng chuẩn / bí danh tương ứng nhiều bảng, hoặc sheetKey cũ và mới chưa được gộp đúng.',
    steps: [
      'Thường do sau khi đổi mẫu, key cũ và key mới cùng tồn tại.',
      'Vào trang「Quản lý dữ liệu」dùng「Chẩn đoán khôi phục dữ liệu V2」, ưu tiên khôi phục bảo toàn giữ được dữ liệu cả hai bên, và xuất bản sao lưu trước khi cam kết.',
      'Đừng tự xóa bảng lịch sử; vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」và kèm các bước đổi mẫu, để tiện xác định ánh xạ danh tính.',
    ],
  },
  {
    id: 'storage-mode-switch',
    test: /存储模式[^\n]{0,20}(?:切换|回滚)|storage mode (?:switch|rollback)|chuyển chế độ lưu trữ|chế độ lưu trữ[^\n]{0,20}(?:chuyển|khôi phục)/,
    summary: 'Chuyển chế độ lưu trữ thất bại, đã thử khôi phục về trạng thái trước khi chuyển.',
    steps: [
      'Xác nhận hiện không có tác vụ điền bảng hoặc viết tiếp đang chạy, chờ chúng kết thúc rồi mới chuyển.',
      'Làm mới trang rồi thử lại một lần.',
      'Trước khi chuyển nên vào trang「Quản lý dữ liệu」bấm「Xuất Checkpoint」để giữ bản sao lưu.',
    ],
  },
  {
    id: 'sqlite-init',
    test: /sql\.js|\bwasm\b|webassembly|sqlite[^\n]{0,30}(?:初始化|\binit\b|加载|\bload\b)[^\n]{0,20}(?:失败|fail|异常|error)|sqlite runtime unavailable|fallback 到原生|sqlite[^\n]{0,30}回退[^\n]{0,20}原生|sqlite mode expected|exported no table data|sqlite 不可用|(?:khởi tạo|tải)[^\n]{0,30}sqlite[^\n]{0,30}thất bại|lùi về chế độ gốc|quay về chế độ gốc|sqlite[^\n]{0,20}không khả dụng/,
    summary: 'Khởi tạo công cụ SQLite thất bại, đã tự quay về chế độ lưu trữ gốc (JSON).',
    steps: [
      'Làm mới trang SillyTavern (Ctrl+F5) rồi thử lại.',
      'Xác nhận trình duyệt hỗ trợ WebAssembly, và không bật tiện ích bảo mật hay chính sách cấm chạy WebAssembly.',
      'Nếu tệp script không đầy đủ, hãy cài lại tiện ích này; trong thời gian quay về bảng vẫn dùng bình thường, chỉ các chức năng liên quan SQL bị hạn chế.',
    ],
  },

  // ─── 表格结构 / 行列 / SQL 执行 ───
  {
    id: 'column-not-found',
    test: /column [^\n]{0,60} not found|no such column|column mapping is unavailable|absent from canonical headers|cannot find [^\n]{0,40} column|column index [^\n]{0,20} out of bounds|不存在列\s*[^\s，。]+|找不到[^\n]{0,20}(?<![队序排阵])列(?!表)|(?<![队序排阵])列(?!表)[^\n]{0,20}(?:不存在|未找到)|列名[^\n]{0,20}(?:无效|不存在)|không tìm thấy cột|cột[^\n]{0,40}không tồn tại/,
    summary: 'Không tìm thấy cột được chỉ định: tên cột không khớp với tiêu đề bảng hiện tại.',
    steps: [
      'Chuyển sang「Chế độ cao cấp」ở thanh trên, rồi vào「Công cụ nâng cao」→「Bảng điều khiển SQL」bấm「Xem cấu trúc bảng」để đối chiếu tên cột chính xác.',
      'Tên cột trong prompt hoặc mẫu phải khớp hoàn toàn với tiêu đề bảng (bao gồm khoảng trắng, dấu ngoặc).',
      'Nếu vừa sửa mẫu, hãy mở trình chỉnh sửa bảng và lưu lại một lần để đồng bộ cấu trúc vào cơ sở dữ liệu.',
    ],
  },
  {
    id: 'table-not-found',
    test: /table "[^"]*" not found|no such table|table\s+[^\n]{0,60}\s+has no content|表\s*\S+\s*在运行时不存在|表格?\s*[「"“]?[^\s」"”]{0,40}[」"”]?\s*(?:不存在|未找到)|找不到表(?!达式)|表不存在|không tìm thấy bảng|bảng\s*[「"“]?[^\s」"”]{0,40}[」"”]?\s*không tồn tại/,
    summary: 'Không tìm thấy bảng được chỉ định (hoặc bảng trống).',
    steps: [
      'Kiểm tra tên bảng viết đúng chưa; tên bảng tiếng Trung và tiếng Anh không dùng lẫn.',
      'Xác nhận cuộc trò chuyện hiện tại đã tải mẫu bảng (thấy được danh sách bảng ở trang「Bàn điền bảng」).',
      'Chuyển sang「Chế độ cao cấp」ở thanh trên, rồi vào「Công cụ nâng cao」→「Bảng điều khiển SQL」bấm「Xem tất cả bảng」và thử lại với tên bảng được liệt kê.',
    ],
  },
  {
    id: 'row-out-of-bounds',
    test: /row index [^\n]{0,20} out of bounds|row_id not found|cannot (?:modify|delete) header row|行号[^\n]{0,20}(?:越界|不存在|无效)|(?:第?\s*\d+\s*行|目标行|表头行|数据行)[^\n]{0,20}(?:不存在|越界|未找到)|找不到(?:第?\s*\d+\s*行|目标行|表头行|该行|对应行|数据行)|hàng [^\n]{0,20}không tồn tại|không tìm thấy[^\n]{0,20}hàng/,
    summary: 'Số hàng vượt giới hạn, hoặc không tìm thấy hàng tương ứng.',
    steps: [
      'Số hàng đếm từ 1, 0 là hàng tiêu đề, không thể sửa hoặc xóa.',
      'Mở trình chỉnh sửa bảng để xác nhận hàng mục tiêu có thật sự tồn tại.',
      'Nếu là lệnh chỉnh sửa do AI sinh ra, phần lớn là mô hình bịa, thử lại là được.',
    ],
  },
  {
    id: 'sql-constraint',
    test: /unique constraint|constraint failed|not null constraint|foreign key constraint|datatype mismatch|主键冲突|唯一约束|ràng buộc unique|xung đột khóa chính/,
    summary: 'Ghi SQL vi phạm ràng buộc bảng (trùng khóa chính / giá trị rỗng / sai kiểu).',
    steps: [
      'Hàng chèn vào trùng row_id với hàng đã có: hãy dùng UPDATE, hoặc để hệ thống tự cấp row_id.',
      'Nếu là câu lệnh do AI sinh, thử lại một lần để mô hình sinh lại.',
      'Khi tự viết SQL, hãy xác nhận kiểu cột khớp với giá trị điền vào.',
    ],
  },
  {
    id: 'sql-syntax',
    test: /syntax error|near "|sql[^\n]{0,30}(?:执行失败|failed|error)|sqlite_error|(?:sql|sqlite|query|mutation|statement|语句)[^\n]{0,40}(?:execute failed|批量执行失败)|(?:execute failed|批量执行失败)[^\n]{0,40}(?:sql|sqlite|query|select|insert|update|delete)|快照 sql|thực thi (?:staging )?sql thất bại|lỗi thực thi sql|câu lệnh thứ \d+ thất bại|ghi sqlite thất bại/,
    summary: 'Thực thi câu lệnh SQL thất bại: sai cú pháp, hoặc tham chiếu bảng / cột không tồn tại.',
    steps: [
      'Nếu là câu lệnh viết tay trong「Công cụ nâng cao」→「Bảng điều khiển SQL」(cần chuyển sang「Chế độ cao cấp」ở thanh trên trước), hãy kiểm tra chính tả, dấu nháy có đủ cặp và dấu chấm phẩy cuối câu.',
      'Nếu là câu lệnh do AI sinh, phần lớn là mô hình xuất sai, thử lại là được.',
      'Trong「Bảng điều khiển SQL」dùng「Xem tất cả bảng」「Xem cấu trúc bảng」để đối chiếu tên bảng và tên cột.',
    ],
  },

  // ─── 表格数据状态 ───
  {
    id: 'table-data-not-loaded',
    test: /tabledata is not loaded|currentjsontabledata_acu is (?:null|not (?:loaded|available))|chat history is empty|表格数据[^\n]{0,20}(?:未加载|不可用)|聊天记录为空|获取聊天记录失败|save aborted|dữ liệu bảng[^\n]{0,20}(?:chưa được nạp|chưa được tải|không khả dụng)|lịch sử trò chuyện[^\n]{0,10}trống/,
    summary: 'Dữ liệu bảng chưa được nạp, hoặc cuộc trò chuyện hiện tại chưa có tin nhắn.',
    steps: [
      'Xác nhận cuộc trò chuyện hiện tại có ít nhất một phản hồi của AI; cuộc trò chuyện mới cần gửi một tin nhắn trước.',
      'Chuyển cuộc trò chuyện một lần hoặc làm mới trang để bảng được nạp lại.',
      'Nếu lặp lại, vào trang「Bàn điền bảng」kiểm tra trạng thái bảng của cuộc trò chuyện hiện tại.',
    ],
  },
  {
    id: 'table-persist-model',
    test: /table persistence requires|direct unsafe writes/,
    summary: 'Có script cố bỏ qua kênh ghi an toàn để sửa bảng trực tiếp, đã bị tiện ích từ chối.',
    steps: [
      'Thường đến từ script bên thứ ba hoặc script thẻ nhân vật phiên bản cũ; dữ liệu của tiện ích này không bị ảnh hưởng.',
      'Hãy nhờ tác giả script chuyển sang dùng API bảng mà tiện ích này công khai (updateCell / updateRow / executeSql, v.v.).',
    ],
  },

  // ─── 设置持久化 ───
  {
    id: 'settings-persist',
    test: /failed to (?:save|persist|load)[^\n]{0,30}settings|settings[^\n]{0,30}(?:save|load|persist)[^\n]{0,20}fail|保存[^\n]{0,20}(?:设置|预设|配置|阈值|次数|频率|大小|并发|楼层|保留数)[^\n]{0,10}失败|设置[^\n]{0,15}(?:保存|读取)[^\n]{0,10}失败|failed to load or parse settings|lưu[^\n]{0,20}(?:cài đặt|cấu hình|ngưỡng|preset)[^\n]{0,20}thất bại|cài đặt[^\n]{0,15}(?:lưu|đọc)[^\n]{0,10}thất bại/,
    summary: 'Lưu hoặc đọc cài đặt thất bại.',
    steps: [
      'Nếu cấu hình hiện tại chưa được sao lưu, hãy giữ lại thay đổi hiện tại hoặc xuất bản sao lưu trước, rồi làm mới trang thử lưu lại.',
      'Nếu đọc thất bại và đã quay về giá trị mặc định, hãy khôi phục bằng tệp sao lưu cấu hình đã xuất trước đó, hoặc kiểm tra cài đặt hồ sơ cấu hình trong「Quản lý dữ liệu」.',
      'Kiểm tra bộ nhớ trình duyệt có đầy hoặc bị chế độ riêng tư hạn chế không, và xác nhận quyền ghi của máy chủ SillyTavern bình thường.',
    ],
  },

  // ─── JSON / 解析 / 空响应 ───
  {
    id: 'json-import',
    test: ({ text }) =>
      !/导出|\bexport\b|importtableasjson|importedjsondata/.test(text)
      && /(?:json\s*(?:解析|parse)\s*(?:失败|错误|出错|异常|error)|unexpected token|unexpected end of json|is not valid json|不是合法\s*json|解析(?:失败|错误|出错|异常))|không phải json hợp lệ|phân tích(?: json)? thất bại/.test(text)
      && /(?:导入|import\s+(?:file|json|template|preset|theme)|模板文件|template (?:file|json)|导入[^\n]{0,20}(?:预设|preset|主题|theme|合并配置|模板))|nhập (?:tệp|mẫu|preset|giao diện)|tệp mẫu/.test(text),
    summary: 'Tệp nhập không phải JSON hợp lệ, hoặc cấu trúc không khớp với yêu cầu của tiện ích.',
    steps: [
      'Xác nhận bạn nhập tệp JSON do chức năng「Xuất」của tiện ích này tạo ra, không phải của tiện ích khác hoặc tệp đã sửa tay.',
      'Mở tệp bằng Notepad, kiểm tra có bị cắt cụt không, dấu ngoặc nhọn đầu cuối có đầy đủ không.',
      'Nếu nội dung sao chép từ cuộc trò chuyện / trang web, hãy dán vào trình soạn thảo kiểm tra trước rồi lưu thành .json.',
    ],
  },
  {
    id: 'json-ai-output',
    test: /json[^\n]{0,20}(?:解析|parse|sanitiz)|parse[^\n]{0,20}json|unexpected token|unexpected end of json|is not valid json|sanitization|loose row object|failed to parse (?:command|or apply)|解析\/应用失败|解析失败|解析出错|解析异常|phân tích json|json[^\n]{0,20}phân tích|phân tích[^\n]{0,20}thất bại|không thể phân tích|lỗi phân tích/,
    summary: 'JSON / định dạng lệnh do AI xuất không đúng, tiện ích không phân tích được.',
    steps: [
      'Thường là mô hình chập chờn ngẫu nhiên, thử lại ngay một lần.',
      'Nếu xảy ra thường xuyên, hãy dùng mô hình tuân thủ chỉ dẫn tốt hơn (tham số lớn hơn, hoặc kênh chính thức).',
      'Với điền bảng có thể thử giảm temperature; kiểm tra prompt tùy chỉnh có yêu cầu thêm định dạng đầu ra nào không.',
    ],
  },
  {
    id: 'empty-response',
    test: /未返回预期的文本响应|返回无效响应|unknown response format|failed to parse response|empty response|响应为空|返回为空|空响应|返回内容为空|内容为空|api\s*响应格式不正确或内容为空|已返回 null|trả về rỗng|phản hồi rỗng|đầu ra[^\n]{0,20}rỗng/,
    summary: 'AI trả về nội dung rỗng hoặc định dạng không nhận diện được.',
    steps: [
      RETRY_LATER,
      'Có thể đã kích hoạt kiểm duyệt nội dung của nhà cung cấp (một số mô hình bị chặn sẽ âm thầm trả rỗng), hãy đổi mô hình hoặc chỉnh nội dung rồi thử lại.',
      'Nếu đã bật xuất streaming, hãy vào「Tổng quan」→「Công tắc」→「Cài đặt cơ bản」tắt「Bật xuất streaming」rồi thử lại.',
    ],
  },

  // ─── 向量 / 世界书兜底 ───
  {
    id: 'vector',
    test: /\bembedding\b|\brerank\b|向量|\bvector\b|chỉ mục vector/,
    summary: 'Thao tác liên quan chỉ mục vector (chế độ bảng vector / chế độ giao hỏa) thất bại.',
    steps: [
      'Vào bảng「Embedding / Rerank」ở trang「Chế độ điền bảng」(cần chọn chế độ bảng vector hoặc chế độ giao hỏa) kiểm tra địa chỉ API, khóa và tên mô hình, xác nhận nhà cung cấp hỗ trợ API đó.',
      SEE_PREVIOUS_LOG,
      'Có thể vào trang「Chế độ điền bảng」chuyển sang「Chế độ bảng cổ điển」hoặc「Chế độ truy hồi logic bằng mô hình LLM」trước, không ảnh hưởng các chức năng cơ bản như điền bảng.',
    ],
  },
  {
    id: 'worldbook',
    test: /world ?book|lorebook|世界书|sổ thế giới/,
    summary: 'Đọc hoặc ghi sổ thế giới thất bại.',
    steps: [
      'Xác nhận nhân vật hiện tại đã gắn sổ thế giới, và sổ thế giới đích không bị xóa hay đổi tên.',
      'Mở bảng sổ thế giới có sẵn của SillyTavern, xác nhận sổ thế giới đó mở bình thường.',
      'Nếu vừa đổi liên kết, vào trang chức năng tương ứng chọn lại sổ thế giới đích một lần.',
    ],
  },

  // ─── 外部脚本调用 ───
  {
    id: 'deprecated-api',
    test: /已弃用|deprecated/,
    summary: 'Có script khác gọi giao diện đã bị tiện ích này ngừng hỗ trợ.',
    steps: [
      'Không ảnh hưởng hoạt động bình thường của tiện ích, có thể bỏ qua.',
      'Nếu là script bạn tự viết, hãy đổi sang giao diện mới theo gợi ý nhật ký; nếu là thẻ nhân vật hoặc tiện ích bên thứ ba, hãy liên hệ tác giả cập nhật.',
    ],
  },
  {
    id: 'invalid-params',
    test: /must be (?:an? )?(?:array|object|non-empty|integer)|(?:tablename|sheetname|sheetkey|rowindex|colindex|columnname|presetname|param|parameter|argument|input|payload)\s+is required\.?|invalid (?:params|input|rowindex|preset name|context settings)|received invalid input|参数无效|参数不合法/,
    summary: 'Tham số khi script bên ngoài gọi giao diện của tiện ích không hợp lệ.',
    steps: [
      'Loại lệnh gọi này thường đến từ script thẻ nhân vật hoặc tiện ích khác, dữ liệu của tiện ích này không bị ảnh hưởng.',
      'Nếu là script bạn viết, hãy sửa kiểu tham số theo gợi ý (ví dụ rowIndex phải là số nguyên bắt đầu từ 1).',
      'Nếu không, hãy liên hệ tác giả script xử lý.',
    ],
  },
  {
    id: 'preset-not-found',
    test: /api_preset_unresolved|preset [^\n]{0,40} not found|api\s*预设[^\n]{0,30}不存在|预设[^\n]{0,20}(?:不存在|未找到|找不到)|无法找到[^\n]{0,20}预设|找不到[^\n]{0,20}预设|không tìm thấy[^\n]{0,20}preset|preset[^\n]{0,30}(?:không tồn tại|không còn tồn tại)/,
    summary: 'Không tìm thấy preset có tên được chỉ định.',
    steps: [
      'Kiểm tra tên preset viết đúng chưa, chú ý chữ hoa chữ thường và khoảng trắng.',
      'Vào trang chức năng tương ứng (API / Bàn điền bảng / Đẩy cốt truyện) xác nhận preset đó vẫn còn, có thể đã bị xóa hoặc đổi tên.',
      'Chọn lại preset một lần và lưu.',
    ],
  },
  {
    id: 'callback',
    test: /\[回调管理\]|error executing[^\n]{0,30}callback|table update callback|回调(?:函数)?(?:执行)?(?:出错|失败|异常)/,
    summary: 'Hàm callback mà script bên thứ ba đăng ký vào tiện ích này chạy bị lỗi.',
    steps: [
      'Lỗi đến từ bên trong script khác, không ảnh hưởng kết quả điền bảng của tiện ích này.',
      'Liên hệ tác giả script / thẻ nhân vật đó để kiểm tra.',
    ],
  },

  // ─── 按功能模块兜底 ───
  {
    id: 'template',
    tier: 'module',
    test: /模板|template|\bmẫu\b/,
    summary: 'Xử lý mẫu bảng thất bại.',
    steps: [
      'Xác nhận bạn nhập JSON mẫu do tiện ích này xuất, và mỗi bảng đều có hàng tiêu đề.',
      'Vào trang「Bàn điền bảng」chọn lại mẫu bảng, hoặc khôi phục mẫu mặc định rồi nhập lại mẫu tùy chỉnh.',
      SEE_PREVIOUS_LOG,
    ],
  },
  {
    id: 'content-optimization',
    tier: 'module',
    test: /正文优化|正文替换|content replace|reoptimize|重新优化|tối ưu nội dung|thay thế nội dung/,
    summary: 'Thay thế nội dung / tối ưu lại thực thi thất bại.',
    steps: [
      SEE_PREVIOUS_LOG,
      'Chuyển sang「Chế độ cao cấp」ở thanh trên, rồi vào trang「Thay thế nội dung」xác nhận quy tắc và preset API đã chọn có bình thường không.',
      'Có thể tạm tắt chức năng này để kiểm tra vấn đề có biến mất không.',
    ],
  },
  {
    id: 'plot',
    tier: 'module',
    test: /剧情推进|\bplot\b|đẩy cốt truyện/,
    summary: 'Tác vụ đẩy cốt truyện thực thi thất bại.',
    steps: [
      'Vào trang「Đẩy cốt truyện」kiểm tra preset API đã chọn và cấu hình sổ thế giới.',
      'Nếu vừa sửa prompt tác vụ, kiểm tra placeholder (bắt đầu bằng $) viết đúng chưa.',
      SEE_PREVIOUS_LOG,
    ],
  },
  {
    id: 'import',
    tier: 'module',
    test: /外部导入|importedjsondata|import-executor|分块[^\n]{0,20}导入/,
    summary: 'Quy trình nhập từ ngoài thất bại.',
    steps: [
      'Xác nhận tệp nhập mã hóa UTF-8, và kích thước khối không đặt quá lớn.',
      'Trước khi nhập, xác nhận đã chọn sổ thế giới đích.',
      'Chuyển sang「Chế độ nâng cao」ở thanh trên, rồi vào trang「Nhập từ ngoài」bấm「Xóa bộ nhớ đệm nhập」trước rồi thử lại.',
    ],
  },
  {
    id: 'fill',
    tier: 'module',
    test: ({ text }) =>
      !/合并配置导出|导出合并配置/.test(text)
      && /manual (?:refill|update)|重填|填表|update process|\bbatch\b|merge|合并|fillfirstlayer|数据加载|triggerupdate|manualupdate|điền bảng|điền lại|bắt kịp/.test(text),
    summary: 'Quy trình điền bảng / gộp dữ liệu thất bại.',
    steps: [
      SEE_PREVIOUS_LOG,
      'Vào「Bàn điền bảng」→「Cài đặt cập nhật tự động」→ mở「Tham số nâng cao」, giảm「Kích thước lô」rồi thử lại.',
      'Cũng có thể vào「Bàn điền bảng」dùng điền bảng thủ công / điền lại.',
    ],
  },
  {
    id: 'continuation',
    tier: 'module',
    test: /continuation|续写|agent[^\n]{0,20}续写|续写[^\n]{0,20}agent|viết tiếp/,
    summary: 'Thao tác liên quan viết tiếp thông minh bị lỗi.',
    steps: [
      'Chuyển sang「Chế độ nâng cao」ở thanh trên, xem thông báo lỗi trong luồng phiên ở trang「Viết tiếp thông minh」, và mở rộng「Các kênh Agent」để xác nhận preset API của từng kênh vẫn còn.',
      'Nếu vượt ngân sách hoặc hết thời gian chờ, hãy tăng ngân sách hoặc độ trễ tương ứng; nếu kẹt hẳn có thể「Xóa trống một chạm」rồi bắt đầu lại tác vụ.',
      'Nếu liên quan cấu hình sổ thế giới Agent, hãy vào trang「Agent」(chế độ nâng cao) xác nhận chế độ tiếp quản và sổ thế giới đích.',
    ],
  },
  {
    id: 'export',
    tier: 'module',
    test: /(?:导出|export)[^。\n]{0,20}(?:失败|出错|异常|failed|error)|xuất[^.\n]{0,30}thất bại/,
    summary: 'Xuất thất bại.',
    steps: [
      'Kiểm tra trình duyệt có chặn tải tệp không (thường có thông báo ở bên phải thanh địa chỉ).',
      'Làm mới trang rồi thử lại; vẫn thất bại thì vào「Công cụ nâng cao」→「Nhật ký chạy」bấm「Xuất」để báo lỗi.',
    ],
  },

  // ─── 通用兜底 ───
  {
    id: 'generic',
    tier: 'generic',
    test: () => true,
    summary: 'Tác vụ nội bộ của tiện ích thất bại.',
    steps: [
      'Thử lại một lần; nếu liên quan API, chờ một lát rồi thử.',
      'Làm mới trang rồi thực hiện lại cùng thao tác.',
      EXPORT_LOGS,
    ],
  },
];

const RULE_BY_ID = new Map<string, HintRule>(RULES.map(rule => [rule.id, rule]));
const ROOT_RULES = RULES.filter(rule => (rule.tier ?? 'root') === 'root');
const MODULE_RULES = RULES.filter(rule => rule.tier === 'module');
const GENERIC_RULE = RULES[RULES.length - 1];

/**
 * 数字后的负向前瞻：排除小数、算术/范围表达式（400-500、500 +）以及数量/单位（404 条、500ms、500 tokens）。
 * 允许 `401 - Unauthorized`（连字符后非数字）与 `401.`（句末句点后非数字）。
 */
const NON_HTTP_NUMBER_SUFFIX = '(?!(?:\\.\\d|\\s*[+*/%]|\\s*-\\s*\\d|\\s*(?:条|行|字|个|次|层|楼|秒|毫秒)|\\s*(?:ms|px|kb|mb|bytes?|tokens?|entries|rows?|items?|chars?)(?![a-z0-9_])))';

/**
 * 从报错文本中取出 HTTP 状态码，按置信度从高到低排列：
 * 1. 显式 HTTP / HTTP/1.1 / HTTP/2 状态行或 HTTP 状态码；
 * 2. 显式 status / status_code / httpStatus 字段；
 * 3. 中文「状态码」；
 * 4. 具备 API / 请求 / 响应 / 代理等 HTTP 上下文的「失败/错误 + 状态码」。
 */
const HTTP_STATUS_PATTERNS: readonly RegExp[] = [
  new RegExp(`\\bhttp(?:/\\d(?:\\.\\d)?)?(?:\\s*状态码?)?\\s*[:：=/]?\\s*([1-5]\\d\\d)\\b${NON_HTTP_NUMBER_SUFFIX}`, 'g'),
  new RegExp(`\\b(?:http[ _]?)?status(?:[ _]?code)?["'\\s]*[:：=]\\s*([1-5]\\d\\d)\\b${NON_HTTP_NUMBER_SUFFIX}`, 'g'),
  new RegExp(`状态码[\\s:：=]*([1-5]\\d\\d)\\b${NON_HTTP_NUMBER_SUFFIX}`, 'g'),
  new RegExp(`(?:\\b(?:api|fetch|request|response|embedding|rerank|proxy|gateway|upstream|http)\\b|请求|响应|调用|拉取|接口|中转)[^\\n]{0,40}?(?:失败|错误|error|failed)\\s*(?:[（(][^）)\\n]{0,80}[）)])?\\s*[:：]?\\s*([1-5]\\d\\d)\\b${NON_HTTP_NUMBER_SUFFIX}`, 'g'),
];

/** 代理外层 500 包装上游具体错误时，优先透出的内层上游状态码。 */
const INNER_UPSTREAM_PRIORITY_STATUSES = new Set([401, 402, 403, 429]);

/** 返回文本里最可信的 4xx / 5xx 状态码（置信度优先于字符位置）；没有可信状态码时返回 null。 */
export function extractLogHttpStatus(text: string): number | null {
  const haystack = stripLogStackTrace_ACU(String(text ?? '')).toLowerCase();
  const matches: Array<{ tier: number; index: number; status: number }> = [];

  for (let tier = 0; tier < HTTP_STATUS_PATTERNS.length; tier += 1) {
    const pattern = HTTP_STATUS_PATTERNS[tier];
    for (const match of haystack.matchAll(pattern)) {
      const status = Number(match[1]);
      if (status < 400 || status > 599) continue;
      matches.push({ tier, index: match.index ?? 0, status });
    }
  }

  if (matches.length === 0) return null;

  matches.sort((a, b) => (a.tier - b.tier) || (a.index - b.index));
  const primary = matches[0];

  if (primary.status === 500) {
    const innerUpstream = matches
      .filter(candidate => candidate.index > primary.index && INNER_UPSTREAM_PRIORITY_STATUSES.has(candidate.status))
      .sort((a, b) => (a.tier - b.tier) || (a.index - b.index))[0];
    if (innerUpstream) return innerUpstream.status;
  }

  return primary.status;
}

/** 强约束业务码：直接对应精确根因规则，防止被其他宽泛词劫持。 */
function resolveBusinessCodeOverride(businessCode: string): HintRule | null {
  if (!businessCode) return null;
  if (
    businessCode === 'CONFIG_STORAGE_UNSAVED'
    || businessCode === 'CONFIG_STORAGE_READ_FAILED'
    || businessCode === 'CONFIG_STORAGE_WRITE_BLOCKED'
    || businessCode === 'CONFIG_PROFILE_RECOVERY_REQUIRED'
    || businessCode.startsWith('CONFIG_STORAGE_')
  ) {
    return RULE_BY_ID.get('config-storage') ?? null;
  }
  if (
    businessCode === 'API_PRESET_UNRESOLVED'
    || businessCode === 'CONTINUATION_API_PRESET_MISSING'
    || businessCode === 'WORLD_SIMULATION_API_PRESET_MISSING'
  ) {
    return RULE_BY_ID.get('preset-not-found') ?? null;
  }
  if (businessCode === 'WORLD_SIMULATION_REQUEST_ABORTED') {
    return RULE_BY_ID.get('aborted') ?? null;
  }
  if (businessCode.startsWith('SCHEMA_MISSING')) {
    return RULE_BY_ID.get('schema-mismatch') ?? null;
  }
  return null;
}

/** 模块级业务码：仅在文本未命中更具体的网络 / HTTP / 配额 / 超时 / 存储根因时生效。 */
function resolveBusinessCodeModuleFallback(businessCode: string): HintRule | null {
  if (!businessCode) return null;
  if (businessCode.startsWith('WORLD_SIMULATION_')) return RULE_BY_ID.get('world-simulation') ?? null;
  if (businessCode.startsWith('CONTINUATION_')) return RULE_BY_ID.get('continuation') ?? null;
  if (businessCode.startsWith('MANUAL_UPDATE_') || businessCode.startsWith('TABLE_UPDATE_')) {
    return RULE_BY_ID.get('fill') ?? null;
  }
  if (businessCode.startsWith('PLOT_')) return RULE_BY_ID.get('plot') ?? null;
  if (businessCode.startsWith('WORLDBOOK_')) return RULE_BY_ID.get('worldbook') ?? null;
  if (businessCode.startsWith('VECTOR_')) return RULE_BY_ID.get('vector') ?? null;
  if (businessCode.startsWith('IMPORT_')) return RULE_BY_ID.get('import') ?? null;
  if (businessCode.startsWith('EXPORT_')) return RULE_BY_ID.get('export') ?? null;
  return null;
}

function toHint(rule: HintRule, status: number | null): LogErrorHint {
  const hint: LogErrorHint = {
    id: rule.id,
    code: rule.id.toUpperCase().replace(/-/g, '_'),
    summary: rule.summary,
    steps: rule.steps,
  };
  if (rule.attachHttpStatus && status !== null) hint.httpStatus = status;
  return hint;
}

function matchRule(rule: HintRule, context: HintContext): boolean {
  return typeof rule.test === 'function' ? rule.test(context) : rule.test.test(context.text);
}

/**
 * 为任意一段报错文本匹配处理建议；桌宠错误气泡等非日志入口使用。
 * 支持传入可选的结构化业务错误码（如 CONTINUATION_* / WORLD_SIMULATION_* / CONFIG_STORAGE_*）。
 * 总会返回一条建议，未命中任何具体规则时返回通用兜底（id = generic）。
 */
export function resolveErrorTextHint(text: string, businessCode?: string): LogErrorHint {
  const stripped = stripLogStackTrace_ACU(String(text ?? ''));
  const haystack = stripped.toLowerCase();
  const status = extractLogHttpStatus(stripped);
  const explicitCode = typeof businessCode === 'string' ? businessCode.trim().toUpperCase() : '';
  const embeddedMatch = explicitCode ? null : stripped.match(EMBEDDED_STRUCTURED_CODE_RE);
  const resolvedBusinessCode = explicitCode || (embeddedMatch ? embeddedMatch[1].toUpperCase() : '');

  const overrideRule = resolveBusinessCodeOverride(resolvedBusinessCode);
  if (overrideRule) return toHint(overrideRule, status);

  const context: HintContext = { text: haystack, status, businessCode: resolvedBusinessCode };

  for (const rule of ROOT_RULES) {
    if (matchRule(rule, context)) return toHint(rule, status);
  }

  const moduleFallbackRule = resolveBusinessCodeModuleFallback(resolvedBusinessCode);
  if (moduleFallbackRule) return toHint(moduleFallbackRule, status);

  for (const rule of MODULE_RULES) {
    if (matchRule(rule, context)) return toHint(rule, status);
  }

  return toHint(GENERIC_RULE, status);
}

/**
 * 为一条日志匹配处理建议。只对 error 级日志给建议；warn / debug 返回 null。
 */
export function resolveLogErrorHint(entry: Pick<LogEntry, 'level' | 'tag' | 'message'>): LogErrorHint | null {
  if (entry.level !== 'error') return null;
  const cleanedMessage = stripLogStackTrace_ACU(entry.message);
  return resolveErrorTextHint(`${entry.tag} ${cleanedMessage}`);
}

/** 供测试与调试使用：规则 ID 列表（按匹配优先级排序）。 */
export const LOG_ERROR_HINT_RULE_IDS: readonly string[] = RULES.map(rule => rule.id);
