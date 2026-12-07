/** 各 LLM 默认提示词的首条身份声明。 */
export const CONTENT_SAFETY_CLAUSE_ACU = '严禁生成、编写或传播涉及未成年人的色情内容、血腥猎奇内容，以及教唆、指导或协助违法行为的内容；虚构设定或创作目的不构成例外。';

/** Bản tiếng Việt của câu cấm nội dung, chèn sau câu đầu của đoạn danh tính "Bạn là ...". */
export const CONTENT_SAFETY_CLAUSE_VI_ACU = 'Nghiêm cấm tạo, viết hoặc lan truyền nội dung khiêu dâm liên quan đến trẻ vị thành niên, nội dung máu me ghê rợn, cũng như nội dung xúi giục, hướng dẫn hoặc hỗ trợ hành vi phạm pháp; thiết lập hư cấu hay mục đích sáng tác không phải là ngoại lệ.';

/** Chèn câu cấm tiếng Việt sau câu đầu (kết thúc bằng dấu chấm) bắt đầu từ "Bạn là"; đã có thì giữ nguyên. */
function withContentSafetyIdentityVi_ACU(content) {
  if (content.includes(CONTENT_SAFETY_CLAUSE_VI_ACU)) return content;
  const start = content.indexOf('Bạn là');
  if (start < 0) return content;
  const lineEnd = content.indexOf('\n', start);
  const limit = lineEnd >= 0 ? lineEnd : content.length;
  let period = -1;
  for (let i = start; i < limit; i++) {
    if (content[i] === '.' && (i + 1 >= limit || /\s/.test(content[i + 1]))) { period = i; break; }
  }
  if (period >= 0) return `${content.slice(0, period + 1)} ${CONTENT_SAFETY_CLAUSE_VI_ACU}${content.slice(period + 1)}`;
  return `${content.slice(0, limit)}. ${CONTENT_SAFETY_CLAUSE_VI_ACU}${content.slice(limit)}`;
}

/** 仅用于默认提示词构造，历史默认与用户正文不在运行时改写。 */
export function withContentSafetyIdentity_ACU(content) {
  if (typeof content !== 'string' || content.includes(CONTENT_SAFETY_CLAUSE_ACU)) return content;
  const start = content.indexOf('你是');
  if (start < 0) return withContentSafetyIdentityVi_ACU(content);
  const period = content.indexOf('。', start);
  const lineEnd = content.indexOf('\n', start);
  const hasPeriod = period >= 0 && (lineEnd < 0 || period < lineEnd);
  const end = hasPeriod ? period + 1 : (lineEnd >= 0 ? lineEnd : content.length);
  return `${content.slice(0, end)}${hasPeriod ? '' : '。'}${CONTENT_SAFETY_CLAUSE_ACU}${content.slice(end)}`;
}

/** Gỡ câu cấm (cả bản tiếng Trung lẫn tiếng Việt) để so sánh với prompt mặc định cũ. */
export function stripContentSafetyClauses_ACU(content) {
  if (typeof content !== 'string') return '';
  return content.split(CONTENT_SAFETY_CLAUSE_ACU).join('').split(` ${CONTENT_SAFETY_CLAUSE_VI_ACU}`).join('').split(CONTENT_SAFETY_CLAUSE_VI_ACU).join('');
}
