import { describe, expect, it } from 'vitest';
import { buildConfidencePoolWithCorpus_ACU } from '../../../src/service/hybrid-algo-recall/confidence-pool-builder';
import { runHybridAlgoRecall_ACU } from '../../../src/service/hybrid-algo-recall/scorer';
import {
  extractBigramSet_ACU,
  matchPoolEntities_ACU,
  tokenizeTextForBm25_ACU,
} from '../../../src/service/hybrid-algo-recall/tokenizer';

const tableData: any = {
  mate: { type: 'chatSheets', version: 1 },
  sheet_c: {
    uid: 'sheet_c',
    name: 'Bảng kỷ yếu',
    content: [
      ['row_id', 'Mã chỉ mục', 'Khoảng thời gian', 'Tổng quan', 'Kỷ yếu', 'Nhãn truy hồi'],
      ['1', 'AM0001', 'Ngày 1', 'Tranh giành lập đội ở Sảnh Guild', 'Kaji Akuma và Oosuki Mamako tranh nhau lập đội trước khi vào Tháp Thử Thách. Masato miễn cưỡng ký tên vào biên chế.', 'Thực thể:Kaji Akuma[chính],Oosuki Mamako,Lâm | Khái niệm:tranh giành lập đội | Mức độ:high | Phục bút:cột ký tên biên chế'],
      ['2', 'AM0002', 'Ngày 2', 'Đi chợ mua vũ khí', 'Masato cùng Wise ra chợ mua kiếm mới, mặc cả với thợ rèn.', 'Thực thể:Oosuki Masato[chính],Wise | Khái niệm:mua sắm trang bị | Mức độ:normal | Phục bút:không'],
      ['3', 'AM0003', 'Ngày 3', 'Nghỉ ngơi ở quán trọ', 'Cả nhóm nghỉ tại quán trọ, Porta nấu ăn.', 'Thực thể:Porta[chính] | Khái niệm:nghỉ ngơi | Mức độ:low | Phục bút:không'],
    ],
  },
};

describe('tokenizer với tiếng Việt', () => {
  it('giữ nguyên âm tiết có dấu, không cắt vụn thành mảnh không dấu', () => {
    const tokens = tokenizeTextForBm25_ACU('Kaji Akuma muốn vào Tháp Thử Thách cùng Mamako');
    expect(tokens).toEqual(expect.arrayContaining(['kaji', 'akuma', 'muốn', 'tháp', 'thử', 'thách', 'mamako']));
    for (const fragment of ['mu', 'th', 'ch', 'ng']) expect(tokens).not.toContain(fragment);
  });

  it('sinh cặp âm tiết liền kề để khớp từ ghép tiếng Việt, bỏ hư từ thông dụng', () => {
    const tokens = tokenizeTextForBm25_ACU('Họ tranh nhau lập đội và ký tên vào biên chế');
    expect(tokens).toEqual(expect.arrayContaining(['lập đội', 'ký tên', 'biên chế']));
    expect(tokens).not.toContain('và');
    expect(tokens).not.toContain('vào');
  });

  it('chuẩn hóa NFD về NFC để chữ tổ hợp và chữ dựng sẵn cho cùng một từ', () => {
    const composed = 'Tháp Thử Thách';
    expect(tokenizeTextForBm25_ACU(composed.normalize('NFD'))).toEqual(tokenizeTextForBm25_ACU(composed));
  });

  it('giữ nguyên cách tách từ tiếng Anh và tiếng Trung', () => {
    expect(tokenizeTextForBm25_ACU('API key 401 hết hạn')).toEqual(expect.arrayContaining(['api', 'key', '401']));
    expect(tokenizeTextForBm25_ACU('老林的 KEY-07B 密钥卡')).toEqual(expect.arrayContaining(['key-07b', '老林', '密钥', '钥卡', '密钥卡']));
  });

  it('thực thể tên tiếng Việt chỉ khớp trọn âm tiết, không khớp giữa từ', () => {
    const { pool } = buildConfidencePoolWithCorpus_ACU(tableData, { bypassCache: true });
    expect(matchPoolEntities_ACU('Lâm đến rồi', pool).map(m => m.surface)).toContain('lâm');
    expect(matchPoolEntities_ACU('Chúng ta lâmle ở đây', pool).map(m => m.surface)).not.toContain('lâm');
  });

  it('câu chuyện phiếm không kéo về kỷ yếu nhờ mảnh chữ vụn', () => {
    const result = runHybridAlgoRecall_ACU({
      tableData,
      currentInput: 'Thời tiết hôm nay đẹp quá',
      recentTurns: [],
      config: { resultCount: 2, recentFixedCount: 0 },
      bypassPoolCache: true,
    } as any);
    for (const candidate of result.candidates) expect(candidate.bm25Score).toBe(0);
  });

  it('từ ghép tiếng Việt trong câu hỏi kéo đúng dòng kỷ yếu', () => {
    const result = runHybridAlgoRecall_ACU({
      tableData,
      currentInput: 'Còn ai chưa ký tên vào biên chế?',
      recentTurns: [],
      config: { resultCount: 1, recentFixedCount: 0 },
      bypassPoolCache: true,
    } as any);
    expect(result.rankedRowIds[0]).toBe('1');
    const bm25ByRow = Object.fromEntries(result.candidates.map(c => [c.rowId, c.bm25Score]));
    expect(bm25ByRow['1']).toBeGreaterThan(0);
    expect(bm25ByRow['2'] ?? 0).toBe(0);
  });

  it('extractBigramSet giữ từ tiếng Việt có dấu cho tính đa dạng MMR', () => {
    const set = extractBigramSet_ACU('Nghỉ ngơi ở quán trọ');
    expect(set.has('nghỉ')).toBe(true);
    expect(set.has('quán')).toBe(true);
    expect(set.has('ngh')).toBe(false);
  });
});
