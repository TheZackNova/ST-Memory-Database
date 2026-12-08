import type { ConfidencePoolSnapshot_ACU } from './types';

/** 通用中文高频虚词与闲聊停用词（跨题材，无特定剧本硬编码） */
export const CHINESE_STOPWORDS_ACU = new Set<string>([
  '我们',
  '你们',
  '他们',
  '她们',
  '它们',
  '自己',
  '大家',
  '别人',
  '这个',
  '那个',
  '这些',
  '那些',
  '这里',
  '那里',
  '哪里',
  '这边',
  '那边',
  '什么',
  '怎么',
  '怎样',
  '为什么',
  '多少',
  '几个',
  '时候',
  '东西',
  '事情',
  '问题',
  '地方',
  '样子',
  '可以',
  '已经',
  '还是',
  '但是',
  '因为',
  '所以',
  '如果',
  '就是',
  '不是',
  '没有',
  '不会',
  '不能',
  '不要',
  '不用',
  '应该',
  '可能',
  '其实',
  '然后',
  '接着',
  '不过',
  '而且',
  '或者',
  '非常',
  '比较',
  '真的',
  '确实',
  '还有',
  '一起',
  '一下',
  '一点',
  '一些',
  '一直',
  '一般',
  '现在',
  '刚才',
  '今天',
  '明天',
  '昨天',
  '觉得',
  '知道',
  '感觉',
  '好像',
  '似乎',
  '以为',
  '看看',
  '说说',
  '聊聊',
  '随便',
  '没事',
  '没啥',
  '没关系',
  '不错',
  '挺好',
  '很好',
  '好的',
  '好吧',
  '行吧',
  '明白',
  '收到',
  '哈哈',
  '哈哈哈',
  '呵呵',
  '嗯嗯',
  '早安',
  '晚安',
  '你好',
  '谢谢',
  '再见',
  '天气',
  '歇会儿',
  '休息下',
  '先走吧',
  '走吧',
]);

/**
 * Common Vietnamese function words and chit-chat syllables. They are dropped from BM25 unigrams and
 * break syllable pairs, so only content syllables and compounds ("lập đội", "biên chế") are indexed.
 */
export const VIETNAMESE_STOPWORDS_ACU = new Set<string>([
  'và', 'của', 'là', 'có', 'không', 'được', 'cho', 'với', 'những', 'các', 'một', 'này', 'đó', 'kia',
  'thì', 'mà', 'rồi', 'đã', 'sẽ', 'đang', 'cũng', 'như', 'khi', 'để', 'lại', 'ra', 'vào', 'ở', 'trong',
  'trên', 'dưới', 'từ', 'đến', 'tới', 'nó', 'tôi', 'ta', 'mình', 'bạn', 'họ', 'chúng', 'gì',
  'sao', 'nào', 'thế', 'vậy', 'nhé', 'nha', 'à', 'ạ', 'ừ', 'ơi', 'quá', 'rất', 'lắm', 'hơn', 'nhất',
  'đi', 'nữa', 'còn', 'chưa', 'cái', 'hôm', 'nay', 'bây', 'giờ', 'nhưng', 'nếu', 'vì', 'nên', 'hay',
  'hoặc', 'thôi', 'đây', 'kìa', 'ấy', 'chứ', 'hả', 'nhỉ', 'đâu', 'bị', 'bởi', 'về', 'theo', 'qua',
]);

/** Latin-script runs (including Vietnamese letters with diacritics), digits, underscores and hyphens. */
const LATIN_OR_CJK_RUN_REGEX = /[\p{Script=Latin}\p{N}_-]+|[㐀-鿿]+/gu;
const HAS_LATIN_LETTER_OR_DIGIT_REGEX = /[\p{Script=Latin}\p{N}]/u;
const NON_ASCII_REGEX = /[^\x00-\x7f]/;
const CJK_CHAR_REGEX = /[㐀-鿿]/;

/** 纯中文结构助词/语气词分隔符：切分 CJK 子串以减少跨边界噪声 bigram */
const CJK_PARTICLE_SPLIT_REGEX = /[的了着吗呢吧啊呀哦嗯哈嘛哇哟呗啦么]+/;

const FULLWIDTH_ASCII_OFFSET = 0xfee0;

/**
 * 归一化文本用于词典匹配与索引键：全角 ASCII 转半角、小写化、折叠空白。
 */
export function normalizeSurface_ACU(text: unknown): string {
  // NFC first: Vietnamese text may arrive decomposed (base letter + combining marks).
  const raw = String(text ?? '').normalize('NFC');
  if (!raw) return '';
  let converted = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 0xff01 && code <= 0xff5e) {
      converted += String.fromCharCode(code - FULLWIDTH_ASCII_OFFSET);
    } else if (code === 0x3000) {
      converted += ' ';
    } else {
      converted += raw[i];
    }
  }
  return converted.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Word character of a Latin-script word (ASCII or Vietnamese letters with diacritics), digit or underscore. */
function isLatinWordChar_ACU(ch: string | undefined): boolean {
  if (!ch) return false;
  return ch === '_' || HAS_LATIN_LETTER_OR_DIGIT_REGEX.test(ch);
}

/**
 * Surfaces without CJK characters (English, romanized names, Vietnamese) must match whole words:
 * "lâm" must not match inside "lâmle". CJK surfaces have no word boundaries and match anywhere.
 */
function needsWordBoundary_ACU(surface: string): boolean {
  return !CJK_CHAR_REGEX.test(surface);
}

export interface PoolEntityMatch_ACU {
  entityId: string;
  surface: string;
  start: number;
  end: number;
}

/**
 * 基于可置信池做最长实体匹配与别名归并（非重叠）。
 */
export function matchPoolEntities_ACU(
  text: unknown,
  pool: ConfidencePoolSnapshot_ACU | null | undefined,
): PoolEntityMatch_ACU[] {
  if (!pool || pool.sortedEntitySurfaces.length === 0) return [];
  const normalized = normalizeSurface_ACU(text);
  if (!normalized) return [];

  const matches: PoolEntityMatch_ACU[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    const bucket = pool.entitySurfacesByFirstChar.get(ch);
    let matchedSurface = '';
    if (bucket && bucket.length > 0) {
      for (let j = 0; j < bucket.length; j += 1) {
        const surface = bucket[j];
        if (surface.length < 2) continue;
        if (i + surface.length > normalized.length) continue;
        if (!normalized.startsWith(surface, i)) continue;
        if (needsWordBoundary_ACU(surface)) {
          const prevChar = i > 0 ? normalized[i - 1] : undefined;
          const nextChar = normalized[i + surface.length];
          if (isLatinWordChar_ACU(prevChar) || isLatinWordChar_ACU(nextChar)) {
            continue;
          }
        }
        matchedSurface = surface;
        break;
      }
    }

    if (matchedSurface) {
      const entityId = pool.aliasToEntityId.get(matchedSurface);
      if (entityId) {
        matches.push({
          entityId,
          surface: matchedSurface,
          start: i,
          end: i + matchedSurface.length,
        });
      }
      i += matchedSurface.length;
    } else {
      i += 1;
    }
  }

  return matches;
}

/**
 * 基于可置信池匹配概念触发词，返回 conceptId -> 命中次数。
 */
export function matchPoolConcepts_ACU(
  text: unknown,
  pool: ConfidencePoolSnapshot_ACU | null | undefined,
): Map<string, number> {
  const counts = new Map<string, number>();
  if (!pool || pool.sortedConceptTerms.length === 0) return counts;
  const normalized = normalizeSurface_ACU(text);
  if (!normalized) return counts;

  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    const bucket = pool.conceptTermsByFirstChar.get(ch);
    let matchedTerm = '';
    if (bucket && bucket.length > 0) {
      for (let j = 0; j < bucket.length; j += 1) {
        const term = bucket[j];
        if (term.length < 2) continue;
        if (i + term.length > normalized.length) continue;
        if (!normalized.startsWith(term, i)) continue;
        if (needsWordBoundary_ACU(term)) {
          const prevChar = i > 0 ? normalized[i - 1] : undefined;
          const nextChar = normalized[i + term.length];
          if (isLatinWordChar_ACU(prevChar) || isLatinWordChar_ACU(nextChar)) {
            continue;
          }
        }
        matchedTerm = term;
        break;
      }
    }

    if (matchedTerm) {
      const conceptIds = pool.termToConceptIds.get(matchedTerm);
      if (conceptIds) {
        for (const conceptId of conceptIds) {
          counts.set(conceptId, (counts.get(conceptId) || 0) + 1);
        }
      }
      i += matchedTerm.length;
    } else {
      i += 1;
    }
  }

  return counts;
}

/**
 * 严格去单字噪声的 CJK n-gram 切分：
 * - 先按纯中文助词/语气词切分连续汉字子段；
 * - 长度 < 2 的孤字直接丢弃（彻底杜绝单字噪声）；
 * - 产出 2-gram，对 3~12 字子段额外产出 3-gram；
 * - 过滤通用中文停用词。
 */
export function extractCjkNgrams_ACU(cjkRun: string): string[] {
  if (!cjkRun || cjkRun.length < 2) return [];
  const tokens: string[] = [];
  const subSegments = cjkRun.split(CJK_PARTICLE_SPLIT_REGEX).filter((seg) => seg.length >= 2);

  for (const segment of subSegments) {
    // 2-gram
    for (let i = 0; i <= segment.length - 2; i += 1) {
      const bi = segment.slice(i, i + 2);
      if (!CHINESE_STOPWORDS_ACU.has(bi)) {
        tokens.push(bi);
      }
    }
    // 3-gram（仅对 3~12 字片段生成，避免长无标点段落无意义组合膨胀）
    if (segment.length >= 3 && segment.length <= 12) {
      for (let i = 0; i <= segment.length - 3; i += 1) {
        const tri = segment.slice(i, i + 3);
        if (!CHINESE_STOPWORDS_ACU.has(tri)) {
          tokens.push(tri);
        }
      }
    }
  }

  return tokens;
}

export interface TokenizeBm25Options_ACU {
  /**
   * 为 true 时将池内已命中的实体表层片段从 BM25F 词流中剔除（且不注入 ent:* 键），
   * 使 S_bm25 与 S_ent 保持严格正交，避免单一实体名被两路重复计分并伪触发多路共振。
   */
  excludeEntitySpans?: boolean;
}

/**
 * 面向 BM25F 的去单字噪声分词器：
 * 1. 若提供可置信池，先做最长实体匹配与别名归并，默认注入规范 `ent:<canonical>` 词条；
 * 2. CJK 片段严格仅切 2-gram + 3-gram（3~12 字片段），彻底剔除单字噪声与停用词；
 * 3. 英文/数字/编码保留 `[a-z0-9_-]{2,}`（排除纯符号如 `--`）。
 */
export function tokenizeTextForBm25_ACU(
  text: unknown,
  pool?: ConfidencePoolSnapshot_ACU | null,
  options?: TokenizeBm25Options_ACU,
): string[] {
  const normalized = normalizeSurface_ACU(text);
  if (!normalized) return [];

  const excludeEntitySpans = Boolean(options?.excludeEntitySpans);
  const tokens: string[] = [];
  let textForNgrams = normalized;

  if (pool) {
    const entityMatches = matchPoolEntities_ACU(normalized, pool);
    if (entityMatches.length > 0) {
      if (excludeEntitySpans) {
        let masked = '';
        let cursor = 0;
        for (let i = 0; i < entityMatches.length; i += 1) {
          const m = entityMatches[i];
          if (m.start > cursor) {
            masked += normalized.slice(cursor, m.start);
          }
          masked += ' ';
          cursor = Math.max(cursor, m.end);
        }
        if (cursor < normalized.length) {
          masked += normalized.slice(cursor);
        }
        textForNgrams = masked;
      } else {
        for (let i = 0; i < entityMatches.length; i += 1) {
          tokens.push(entityMatches[i].entityId);
        }
      }
    }
  }

  const pattern = new RegExp(LATIN_OR_CJK_RUN_REGEX.source, LATIN_OR_CJK_RUN_REGEX.flags);
  // Previous Latin word, kept only while the next word may still pair with it (separated by one space).
  let previousWord: { text: string; end: number } | null = null;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(textForNgrams)) !== null) {
    const part = match[0];
    if (!part) continue;
    if (CJK_CHAR_REGEX.test(part[0])) {
      previousWord = null;
      if (part.length >= 2) {
        const ngrams = extractCjkNgrams_ACU(part);
        for (let i = 0; i < ngrams.length; i += 1) {
          tokens.push(ngrams[i]);
        }
      }
      continue;
    }
    if (!HAS_LATIN_LETTER_OR_DIGIT_REGEX.test(part) || VIETNAMESE_STOPWORDS_ACU.has(part)) {
      previousWord = null;
      continue;
    }
    if (part.length >= 2) tokens.push(part);
    // Vietnamese words are usually two syllables ("l\u1eadp \u0111\u1ed9i", "bi\u00ean ch\u1ebf"): index adjacent syllable pairs.
    // Pairs are only built when one side carries Vietnamese letters, so English tokenization is unchanged.
    if (
      previousWord
      && textForNgrams.slice(previousWord.end, match.index) === ' '
      && (NON_ASCII_REGEX.test(previousWord.text) || NON_ASCII_REGEX.test(part))
    ) {
      tokens.push(`${previousWord.text} ${part}`);
    }
    previousWord = { text: part, end: match.index + part.length };
  }

  return tokens;
}

/**
 * 提取文本的 2-gram（及长度 >= 2 英文/数字词）集合，供 MMR 多样性 Jaccard 相似度计算。
 */
export function extractBigramSet_ACU(text: unknown): Set<string> {
  const normalized = normalizeSurface_ACU(text);
  const set = new Set<string>();
  if (!normalized) return set;

  const pattern = new RegExp(LATIN_OR_CJK_RUN_REGEX.source, LATIN_OR_CJK_RUN_REGEX.flags);
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(normalized)) !== null) {
    const part = match[0];
    if (!part) continue;
    if (CJK_CHAR_REGEX.test(part[0])) {
      if (part.length >= 2) {
        for (let i = 0; i <= part.length - 2; i += 1) {
          set.add(part.slice(i, i + 2));
        }
      }
    } else if (part.length >= 2 && HAS_LATIN_LETTER_OR_DIGIT_REGEX.test(part)) {
      set.add(part);
    }
  }

  return set;
}

/**
 * 计算两个集合的 Jaccard 相似度 [0, 1]。
 */
export function computeJaccardSimilarity_ACU(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of smaller) {
    if (larger.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}
