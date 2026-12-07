/**
 * service/runtime/plot-runtime/plot-data-format.ts
 * 剧情推进 — 表格数据格式化（LLM 可读文本 / 大纲表 / 纪要索引）
 * 从 helpers-plot-runtime.ts 拆出（L26-L219）
 */
import { logDebug_ACU, logError_ACU, logWarn_ACU } from '../../../shared/utils';
import { getCharLorebooks_ACU } from '../../../data/gateways/character-gateway';
import { createStrictLorebookReadError_ACU, getLorebookEntriesStrict_ACU } from '../../worldbook/pipeline';
import { createPlotWorldbookReadContext_ACU, type PlotWorldbookReadContext_ACU } from './plot-worldbook-read-context';
import { getIsolationPrefix_ACU } from '../../worldbook/injection-engine';
import { INDEX_CODE_COLUMN_NAME_ACU, OVERVIEW_COLUMN_NAME_ACU, SUMMARY_INDEX_ENTRY_COMMENTS_ACU, endsWithSummaryIndexEntryComment_ACU, isChronicleSheetName_ACU, isIndexCodeColumnName_ACU, isOutlineSheetName_ACU, isOverviewColumnName_ACU, isSummarySheetName_ACU, isTimeSpanColumnName_ACU, TIME_SPAN_COLUMN_NAMES_ACU } from '../../../shared/builtin-names.js';

const TIME_SPAN_COLUMN_NAME_ACU = TIME_SPAN_COLUMN_NAMES_ACU[0];

  export function formatTableDataForLLM_ACU(jsonData: any) {
    if (!jsonData || typeof jsonData !== 'object' || Object.keys(jsonData).length === 0) {
      return 'Hiện không có dữ liệu bảng nào khả dụng.';
    }

    let output = 'Sau đây là toàn bộ dữ liệu bảng do plugin st-memory-enhancement lưu trong lịch sử trò chuyện của nhân vật hiện tại:\n';

    for (const sheetId in jsonData) {
      if (Object.prototype.hasOwnProperty.call(jsonData, sheetId)) {
        const sheet = jsonData[sheetId];
        if (sheet && sheet.name && sheet.content && sheet.content.length > 1) {
          output += `\n## Bảng: ${sheet.name}\n`;
          const headers = sheet.content[0].slice(1);
          const rows = sheet.content.slice(1);

          rows.forEach((row: any, rowIndex: number) => {
            const rowData = row.slice(1);
            let rowOutput = '';
            let hasContent = false;
            headers.forEach((header: any, index: number) => {
              const cellValue = rowData[index];
              if (cellValue !== null && cellValue !== undefined && String(cellValue).trim() !== '') {
                rowOutput += `  - ${header}: ${cellValue}\n`;
                hasContent = true;
              }
            });

            if (hasContent) {
              output += `\n### ${sheet.name} - Bản ghi thứ ${rowIndex + 1}\n${rowOutput}`;
            }
          });
        }
      }
    }
    output += '\n--- Hết dữ liệu bảng ---\n';
    return output;
  }

  /**
   * 剥离最外层完整包裹的 `<已发生的事件概览>...</已发生的事件概览>` 外壳（兼容多层嵌套），
   * 避免 `$5` 注入到提示词模板的 `<已发生的事件概览>\n$5\n</已发生的事件概览>` 时出现双重外壳。
   * 若外壳前后存在其他正文、标签未闭合或包含多个并列块，则保留原文。
   */
  export function unwrapEventOverviewShell_ACU(content: string): string {
    const raw = String(content ?? '');
    let current = raw;
    const openTagRegex = /^<已发生的事件概览(?:\s[^>]*)?>/i;
    const tagRegex = /<(\/?)\s*已发生的事件概览(?:\s[^>]*)?>/gi;
    for (let pass = 0; pass < 10; pass += 1) {
      const trimmed = current.trim();
      const openMatch = openTagRegex.exec(trimmed);
      if (!openMatch) break;
      let depth = 0;
      let closingStart = -1;
      let closingEnd = -1;
      tagRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = tagRegex.exec(trimmed)) !== null) {
        const isClose = match[1] === '/';
        depth += isClose ? -1 : 1;
        if (depth === 0) {
          closingStart = match.index;
          closingEnd = match.index + match[0].length;
          break;
        }
      }
      if (closingEnd !== trimmed.length || closingStart < openMatch[0].length) break;
      current = trimmed.slice(openMatch[0].length, closingStart).trim();
    }
    return current;
  }

  /** 从世界书获取"纪要索引"条目内容（用于$5优先替换） */
  export async function getSummaryIndexContentForPlot_ACU(plotSettings: any, readContext?: PlotWorldbookReadContext_ACU) {
    if (!plotSettings) return null;
    const context = readContext ?? createPlotWorldbookReadContext_ACU({
      resolveCharacterLorebookNames: async () => {
        const binding = await getCharLorebooks_ACU({ type: 'all' });
        return [binding?.primary, binding?.secondary, ...(binding?.additional || [])]
          .filter((name): name is string => typeof name === 'string' && !!name.trim());
      },
    });
    try {
      const plotCfg = plotSettings?.plotWorldbookConfig;
      const worldbookSource = plotCfg?.source || plotSettings.worldbookSource || 'character';
      const candidates = worldbookSource === 'manual'
        ? (plotCfg?.manualSelection ?? plotSettings.selectedWorldbooks ?? [])
        : await context.characterLorebookNamesPromise;
      const bookNames = [...new Set<string>((Array.isArray(candidates) ? candidates : [])
        .filter((name): name is string => typeof name === 'string' && !!name.trim()))];
      const result = await getLorebookEntriesStrict_ACU(bookNames, {
        source: 'plot_runtime',
        validationPolicy: worldbookSource === 'manual' ? 'validate_list' : 'trusted_direct',
        runId: context.runId,
        context,
      });
      if (result.status !== 'success') throw createStrictLorebookReadError_ACU(result);
      const baseComment = 'TavernDB-ACU-CustomExport-纪要索引';
      const targetComment = getIsolationPrefix_ACU() + baseComment;
      for (const bookName of bookNames) {
          const indexEntry = result.entriesByBook[bookName]?.find((entry: any) => {
            const comment = String(entry?.comment || '').trim();
            return comment === targetComment || comment.endsWith(baseComment);
          });
          if (indexEntry?.content) {
            logDebug_ACU('[剧情推进] $5 从世界书纪要索引条目获取成功' + (indexEntry.enabled ? '' : '(条目已禁用)'));
            return unwrapEventOverviewShell_ACU(indexEntry.content);
          }
      }
      return null;
    } finally {
      if (!readContext) context.dispose();
    }
  }

  /** [剧情推进专用] $5 只注入"总体大纲"表（含表头） */
  export function formatOutlineTableForPlot_ACU(allTablesJson: any) {
    try {
      if (!allTablesJson || typeof allTablesJson !== 'object') {
        return 'Bảng dàn ý tổng thể: không lấy được dữ liệu bảng.';
      }
      const sheets: any[] = Object.values(allTablesJson).filter((x: any) => x && typeof x === 'object' && x.name && x.content);
      const outline = sheets.find(s => isOutlineSheetName_ACU(s.name));
      if (!outline || !Array.isArray(outline.content) || outline.content.length === 0) {
        return 'Bảng dàn ý tổng thể: không tìm thấy bảng này hoặc cấu trúc bảng trống.';
      }

      const headerRow = Array.isArray(outline.content[0]) ? outline.content[0] : [];
      const headers = headerRow.slice(1).map((h: any) => String(h ?? '').trim()).filter(Boolean);
      let out = `## Bảng: ${String(outline.name || '').trim()}\n`;
      out += headers.length ? `Columns: ${headers.join(', ')}\n` : 'Columns: (không có tiêu đề)\n';

      const rows = outline.content.slice(1).filter((r: any) => Array.isArray(r));
      if (rows.length === 0) {
        out += '(không có hàng dữ liệu)\n';
        return out;
      }

      rows.forEach((row: any, idx: number) => {
        const cells = row.slice(1);
        const parts: string[] = [];
        for (let i = 0; i < headers.length; i++) {
          const v = cells[i];
          if (v !== null && v !== undefined && String(v).trim() !== '') {
            parts.push(`${headers[i]}: ${String(v)}`);
          }
        }
        out += parts.length ? `- [${idx}] ${parts.join(' | ')}\n` : `- [${idx}] (hàng trống)\n`;
      });
      return out;
    } catch (e) {
      return 'Bảng dàn ý tổng thể: đã xảy ra lỗi khi định dạng.';
    }
  }

  /** [剧情推进专用] $5 从纪要表本地数据读取概要和编码索引两列 */
  export function formatSummaryIndexForPlot_ACU(allTablesJson: any) {
    try {
      if (!allTablesJson || typeof allTablesJson !== 'object') {
        logDebug_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 未获取到表格数据');
        return { success: false, content: 'Chỉ mục kỷ yếu: không lấy được dữ liệu bảng.' };
      }
      const sheets: any[] = Object.values(allTablesJson).filter((x: any) => x && typeof x === 'object' && x.name && x.content);
      const summaryTable = sheets.find(s => {
        const name = String(s.name || '').trim();
        return isChronicleSheetName_ACU(name) || isSummarySheetName_ACU(name);
      });

      if (!summaryTable) {
        logDebug_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 未找到纪要表，可用表格:', sheets.map(s => s.name));
        return { success: false, content: 'Chỉ mục kỷ yếu: không tìm thấy bảng kỷ yếu.' };
      }

      if (!Array.isArray(summaryTable.content) || summaryTable.content.length <= 1) {
        logDebug_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 纪要表为空，content长度:', summaryTable.content?.length);
        return { success: false, content: 'Chỉ mục kỷ yếu: bảng kỷ yếu trống.' };
      }

      const headerRow = Array.isArray(summaryTable.content[0]) ? summaryTable.content[0] : [];
      logDebug_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 纪要表表头:', JSON.stringify(headerRow));

      const summaryColIdx = headerRow.findIndex((h: any) => {
        const name = String(h ?? '').trim();
        return isOverviewColumnName_ACU(name) || name.toLowerCase() === 'summary';
      });
      const indexColIdx = headerRow.findIndex((h: any) => {
        const name = String(h ?? '').trim();
        return isIndexCodeColumnName_ACU(name) || name.toLowerCase() === 'code_index';
      });
      const timeSpanColIdx = headerRow.findIndex((h: any) => {
        const name = String(h ?? '').trim();
        const lower = name.toLowerCase();
        return isTimeSpanColumnName_ACU(name) || lower === 'time_span' || lower === 'timespan';
      });

      if (summaryColIdx === -1 || indexColIdx === -1) {
        logWarn_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 未找到概要列或编码索引列，概要列索引=', summaryColIdx, ', 编码索引列索引=', indexColIdx);
        return { success: false, content: `Chỉ mục kỷ yếu: không tìm thấy cột ${OVERVIEW_COLUMN_NAME_ACU} hoặc cột ${INDEX_CODE_COLUMN_NAME_ACU}.` };
      }

      let out = `## Bảng: Chỉ mục kỷ yếu\n`;
      out += timeSpanColIdx !== -1
        ? `Columns: ${TIME_SPAN_COLUMN_NAME_ACU}, ${OVERVIEW_COLUMN_NAME_ACU}, ${INDEX_CODE_COLUMN_NAME_ACU}\n`
        : `Columns: ${OVERVIEW_COLUMN_NAME_ACU}, ${INDEX_CODE_COLUMN_NAME_ACU}\n`;

      const rows = summaryTable.content.slice(1).filter((r: any) => Array.isArray(r));
      if (rows.length === 0) {
        out += '(không có hàng dữ liệu)\n';
        return { success: true, content: out };
      }

      rows.forEach((row: any, idx: number) => {
        const summary = row[summaryColIdx] ? String(row[summaryColIdx]).trim() : '';
        const indexCode = row[indexColIdx] ? String(row[indexColIdx]).trim() : '';
        const timeSpan = timeSpanColIdx !== -1 && row[timeSpanColIdx] ? String(row[timeSpanColIdx]).trim() : '';
        if (timeSpanColIdx !== -1) {
          if (timeSpan || summary || indexCode) {
            out += `- [${idx}] ${TIME_SPAN_COLUMN_NAME_ACU}: ${timeSpan} | ${OVERVIEW_COLUMN_NAME_ACU}: ${summary} | ${INDEX_CODE_COLUMN_NAME_ACU}: ${indexCode}\n`;
          }
        } else if (summary || indexCode) {
          out += `- [${idx}] ${OVERVIEW_COLUMN_NAME_ACU}: ${summary} | ${INDEX_CODE_COLUMN_NAME_ACU}: ${indexCode}\n`;
        }
      });
      logDebug_ACU('[剧情推进] formatSummaryIndexForPlot_ACU: 成功生成纪要索引，行数=', rows.length);
      return { success: true, content: out };
    } catch (e) {
      logError_ACU('[剧情推进] 格式化纪要索引时出错:', e);
      return { success: false, content: 'Chỉ mục kỷ yếu: đã xảy ra lỗi khi định dạng.' };
    }
  }
