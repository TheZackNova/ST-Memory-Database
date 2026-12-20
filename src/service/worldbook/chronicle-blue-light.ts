/**
 * service/worldbook/chronicle-blue-light.ts — 共享纪要表蓝灯切换与召回标签列判定
 *
 * 供 vector 模式与 hybrid_algo 模式共享调用；
 * 同时提供纯辅助函数 isHybridAlgoRecallTagColumn_ACU 供世界书导出层隐藏召回标签列。
 */
import * as sharedUtils_ACU from '../../shared/utils';
import { CHRONICLE_ENTRY_NAME_ACU, isChronicleSheetName_ACU, isOutlineSheetName_ACU, isSummarySheetName_ACU } from '../../shared/builtin-names.js';

export type ChronicleBlueLightAppliedEntry_ACU = {
    uid: unknown;
    type: string;
};

export type ChronicleBlueLightEntriesAppliedCallback_ACU = (
    book: string,
    entries: ChronicleBlueLightAppliedEntry_ACU[],
) => void;

export interface ApplyChronicleTableBlueLightsOptions_ACU {
    all?: boolean;
    assertActive?: () => void;
    /** 同步宿主本轮已加载的纪要行状态；仅按世界书和 uid 匹配。 */
    onEntriesApplied?: ChronicleBlueLightEntriesAppliedCallback_ACU;
    /** 兼容向量模式既有回调字段名；若同时提供 onEntriesApplied，优先使用 onEntriesApplied。 */
    onVectorTableEntriesApplied?: ChronicleBlueLightEntriesAppliedCallback_ACU;
    /**
     * 宿主本次请求已加载的原生世界书条目。Swipe 投影会删建条目并分配新 uid，
     * 按 uid 同步必然错过，因此这里按注释与编码索引关键词直接改写 constant。
     */
    loadedEntries?: Record<string, any[]>;
}

const HYBRID_ALGO_RECALL_TAG_COLUMN_NAMES_ACU = new Set([
    'nhãn truy hồi',
    '召回标签',
    '召回锚点',
    'recall_tags',
]);

function normalizeText_ACU(value: unknown): string {
    return String(value ?? '').trim();
}

function normalizeColumnIdentifier_ACU(value: unknown): string {
    return normalizeText_ACU(value).toLowerCase();
}

/**
 * 识别混合算法召回模式的「召回标签」列（按展示表头或 SQL 物理列名，忽略前后空白与大小写）。
 * 纯函数，不依赖宿主 API 或运行时状态，供世界书导出层与召回格式化层共享使用。
 */
export function isHybridAlgoRecallTagColumn_ACU(header?: unknown, sqlName?: unknown): boolean {
    const normalizedHeader = normalizeColumnIdentifier_ACU(header);
    if (normalizedHeader && HYBRID_ALGO_RECALL_TAG_COLUMN_NAMES_ACU.has(normalizedHeader)) {
        return true;
    }
    const normalizedSqlName = normalizeColumnIdentifier_ACU(sqlName);
    if (normalizedSqlName && HYBRID_ALGO_RECALL_TAG_COLUMN_NAMES_ACU.has(normalizedSqlName)) {
        return true;
    }
    return false;
}

/**
 * 判断表名是否属于纪要/总结/大纲类表格（供世界书导出层决定是否隐藏召回标签列）。
 * 优先委托 shared/utils.isSummaryOrOutlineTable_ACU；当单测仅部分 mock shared/utils 时回退等价实现。
 */
export function isSummaryOrOutlineTableForExport_ACU(tableName: unknown): boolean {
    if (typeof tableName !== 'string' || !tableName) return false;
    if (
        Object.prototype.hasOwnProperty.call(sharedUtils_ACU, 'isSummaryOrOutlineTable_ACU')
        && typeof sharedUtils_ACU.isSummaryOrOutlineTable_ACU === 'function'
    ) {
        return sharedUtils_ACU.isSummaryOrOutlineTable_ACU(tableName);
    }
    const trimmedName = tableName.trim();
    return isSummarySheetName_ACU(trimmedName) || isOutlineSheetName_ACU(trimmedName) || isChronicleSheetName_ACU(trimmedName);
}

function extractSelectedIndexCodes_ACU(
    selectedIndexCodes: readonly (string | { indexCode?: unknown } | null | undefined)[] | Iterable<string> | null | undefined,
): Set<string> {
    const selectedCodes = new Set<string>();
    if (!selectedIndexCodes) return selectedCodes;
    const list = Array.isArray(selectedIndexCodes)
        ? selectedIndexCodes
        : typeof (selectedIndexCodes as Iterable<unknown>)[Symbol.iterator] === 'function'
            ? Array.from(selectedIndexCodes as Iterable<unknown>)
            : [];
    for (const item of list) {
        const raw = item && typeof item === 'object' ? (item as { indexCode?: unknown }).indexCode : item;
        const normalized = normalizeText_ACU(raw);
        if (normalized) selectedCodes.add(normalized);
    }
    return selectedCodes;
}

/**
 * 共享纪要表蓝灯切换：把召回选中的纪要行条目切为蓝灯（constant），其余纪要行条目恢复模板的条目类型（默认绿灯 keyword）。
 * 纪要行条目按注释前缀加行号定位、按编码索引关键词匹配选中行（导出时 keys 取自编码索引列），不依赖行下标；
 * 纪要索引条目的注释没有数字行号后缀，不在匹配范围内。传入空数组即撤回全部蓝灯；options.all 为 true 时全部纪要条目切为蓝灯。
 * 返回本轮切为蓝灯的条目数。
 */
export async function applyChronicleTableBlueLights_ACU(
    selectedIndexCodes: readonly (string | { indexCode?: unknown } | null | undefined)[] | Iterable<string>,
    options: ApplyChronicleTableBlueLightsOptions_ACU = {},
): Promise<number> {
    options.assertActive?.();
    const [worldbookService, injectionEngine, archiveService] = await Promise.all([
        import('./worldbook-service'),
        import('./injection-engine'),
        import('../vector/summary-vector-index-archive-service'),
    ]);
    options.assertActive?.();
    if (!worldbookService.isWorldbookApiAvailable_ACU()) return 0;
    const targetLorebook = await injectionEngine.getInjectionTargetLorebook_ACU();
    options.assertActive?.();
    if (!targetLorebook) return 0;
    const summary = archiveService.findSummaryTable_ACU();
    const exportConfig = summary?.table?.exportConfig || {};
    const restoreType = exportConfig.entryType === 'constant' ? 'constant' : 'keyword';
    const entryName = normalizeText_ACU(exportConfig.entryName || summary?.table?.name || CHRONICLE_ENTRY_NAME_ACU);
    const rowPrefix = [injectionEngine.getIsolationPrefix_ACU(), 'TavernDB-ACU-CustomExport-', entryName, '-'].join('');
    const isChronicleRowComment = (comment: string): boolean =>
        comment.startsWith(rowPrefix) && /^\d+$/.test(comment.slice(rowPrefix.length));
    const selectedCodes = extractSelectedIndexCodes_ACU(selectedIndexCodes);
    const isSelected = (rawKeys: unknown): boolean => options.all === true
        || (Array.isArray(rawKeys) && rawKeys.some(key => selectedCodes.has(normalizeText_ACU(key))));
    const entries = await worldbookService.getLorebookEntries_ACU(targetLorebook);
    options.assertActive?.();
    const updates: Array<{ uid: any; type: string }> = [];
    const applied: ChronicleBlueLightAppliedEntry_ACU[] = [];
    let blueLightCount = 0;
    for (const entry of Array.isArray(entries) ? entries : []) {
        if (entry?.uid == null || !isChronicleRowComment(String(entry?.comment || ''))) continue;
        const selected = isSelected(entry.keys);
        if (selected) blueLightCount += 1;
        const nextType = selected ? 'constant' : restoreType;
        applied.push({ uid: entry.uid, type: nextType });
        if (entry.type !== nextType) updates.push({ uid: entry.uid, type: nextType });
    }
    options.assertActive?.();
    if (updates.length > 0) await worldbookService.setLorebookEntries_ACU(targetLorebook, updates);
    options.assertActive?.();
    const onEntriesApplied = options.onEntriesApplied ?? options.onVectorTableEntriesApplied;
    onEntriesApplied?.(targetLorebook, applied);
    for (const list of Object.values(options.loadedEntries ?? {})) {
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
            if (entry?.world !== targetLorebook || !isChronicleRowComment(String(entry.comment || ''))) continue;
            entry.constant = isSelected(entry.key) || restoreType === 'constant';
        }
    }
    return blueLightCount;
}
