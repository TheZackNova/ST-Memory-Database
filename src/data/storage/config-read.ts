/** 配置读取失败保留分类与键名，不携带可能包含密钥的原文或解析器错误。 */
export class ConfigStorageReadError_ACU extends Error {
    readonly code = 'CONFIG_STORAGE_READ_FAILED';
    constructor(readonly key: string, readonly reason: 'corrupt' | 'read_failed') {
        super(`Đọc cấu hình ${reason === 'corrupt' ? 'phát hiện hỏng' : 'thất bại'}, đã dừng ghi đè; hãy khôi phục cấu hình gốc rồi tải lại.`);
        this.name = 'ConfigStorageReadError_ACU';
    }
}

/**
 * 已连接酒馆设置，但内存中的配置来自本浏览器本地副本（IndexedDB）。
 * 此时写入会用本地副本覆盖酒馆设置中的真实配置，因此拒绝写入，等待从酒馆设置重新加载。
 */
export class ConfigStorageWriteBlockedError_ACU extends Error {
    readonly code = 'CONFIG_STORAGE_WRITE_BLOCKED';
    constructor(readonly key: string) {
        super('Đã kết nối cài đặt SillyTavern, nhưng cấu hình hiện tại đến từ bản sao cục bộ của trình duyệt này; đã chặn ghi để tránh ghi đè cấu hình trong SillyTavern; đang tải lại từ cài đặt SillyTavern.');
        this.name = 'ConfigStorageWriteBlockedError_ACU';
    }
}

/** null 仅表示键确实不存在；有效值必须是 JSON 对象。 */
export function readConfigObject_ACU(store: any, key: string): Record<string, any> | null {
    let raw: unknown;
    try {
        if (!store || typeof store.getItem !== 'function') throw new Error();
        raw = store.getItem(key);
    } catch {
        throw new ConfigStorageReadError_ACU(key, 'read_failed');
    }
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== 'string') throw new ConfigStorageReadError_ACU(key, 'corrupt');
    let value: unknown;
    try { value = JSON.parse(raw); }
    catch { throw new ConfigStorageReadError_ACU(key, 'corrupt'); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new ConfigStorageReadError_ACU(key, 'corrupt');
    }
    return value as Record<string, any>;
}

/** 写入配置项：存储提供 setItemIfChanged（酒馆设置模式）时内容未变则跳过，否则照常写入。 */
export function writeConfigItem_ACU(store: any, key: string, value: string): void {
    if (typeof store?.setItemIfChanged === 'function') store.setItemIfChanged(key, value);
    else store.setItem(key, value);
}
