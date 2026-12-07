import { describe, expect, it } from 'vitest';
import {
  formatAgentWorldbookReason,
  formatContinuationRevisionReason,
  formatContinuationStageStatus,
  formatContinuationStopReason,
  formatContinuationTaskStatus,
  formatErrorDetail,
  formatManualUpdateDiagnosticMessage,
  formatMixedStorageAnchorStatus,
  formatMixedStorageDecisionKind,
  formatMixedStorageDiagnosticCode,
  formatMixedStorageDiagnosticCodes,
  formatMixedStorageReplayStatus,
  formatResetDefaultsStep,
  formatSqliteRuntimeFailureCode,
  formatSqliteRuntimeSource,
  formatSqliteRuntimeStatus,
  formatStorageModeLabel,
  formatTemplateAssistantStopReason,
  formatVectorHealthStatus,
  formatVectorIndexReason,
  formatWorldSimulationStopReason,
  formatWorldSimulationTaskStatus,
  getManualUpdateDiagnosticGuide,
} from '../../../src/presentation-v2/copy/error-enum-labels';

describe('error-enum-labels 集中式后端枚举中文映射', () => {
  it('覆盖全部 33 个 ManualUpdateResult.diagnosticCode 与准入诊断码', () => {
    const allCodes = [
      'anchor_preflight_blocked',
      'replay_anchor_missing',
      'replay_missing_selected_sheet',
      'replay_requires_checkpoint_convergence',
      'replay_data_mismatch',
      'replay_failed',
      'catch_up_migration_failed',
      'catch_up_migration_reload_failed',
      'catch_up_migration_changed_topology',
      'catch_up_runtime_changed_after_confirmation',
      'provisional_bridge_required',
      'provisional_baseline_unreconstructable',
      'provisional_bridge_conflict',
      'bridge_finalize_failed',
      'bridge_replay_mismatch',
      'provisional_recovery_required',
      'stale_bucket_after_boundary_checkpoint',
      'staging_plan_failed',
      'boundary_commit_failed',
      'invalid_input',
      'multiple_full_checkpoints',
      'full_checkpoint_root_mismatch',
      'full_checkpoint_fingerprint_mismatch',
      'staging_scope_changed',
      'staging_target_snapshot_missing',
      'selected_sheet_boundary_mismatch',
      'non_target_boundary_mismatch',
      'non_target_head_mismatch',
      'candidate_write_surface_violation',
      'candidate_replay_requires_repair',
      'boundary_strict_save_failed',
      'runtime_publish_failed',
      'boundary_replay_mismatch',
      'table_fill_target_stale',
      'write_target_before_replay_root',
      'staging_runner_unavailable',
    ];

    for (const code of allCodes) {
      const guide = getManualUpdateDiagnosticGuide(code);
      expect(guide, `diagnosticCode "${code}" 应有中文映射`).not.toBeNull();
      expect(guide!.label).not.toBe(code);
      expect(guide!.actionHint.length).toBeGreaterThan(0);
      const formatted = formatManualUpdateDiagnosticMessage(code, 'fallback', '追平失败');
      expect(formatted).toContain(guide!.label);
      expect(formatted).toContain(guide!.actionHint);
    }

    expect(formatManualUpdateDiagnosticMessage('replay_requires_checkpoint_convergence')).toContain('「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」');
    expect(formatManualUpdateDiagnosticMessage('catch_up_runtime_changed_after_confirmation')).toContain('chạy lại bắt kịp một chạm');
  });

  it('映射混合存储枚举与存储模式标签', () => {
    expect(formatStorageModeLabel('native')).toBe('JSON gốc');
    expect(formatStorageModeLabel('sqlite')).toBe('SQLite');
    expect(formatMixedStorageDecisionKind('conflict_requires_user_choice')).toContain('xung đột');
    expect(formatMixedStorageDiagnosticCode('v2_requires_checkpoint_convergence')).toContain('hội tụ');
    expect(formatMixedStorageDiagnosticCodes(['legacy_keys_normalized', 'merge_candidate_available'])).toEqual([
      'Khóa bảng bản cũ đã được chuẩn hóa theo cấu trúc hiện tại',
      'Đã tạo ứng viên gộp thận trọng, đã qua kiểm tra',
    ]);
    expect(formatMixedStorageAnchorStatus('missing_with_artifacts')).toContain('Thiếu mốc neo nền');
    expect(formatMixedStorageReplayStatus('failed')).toBe('Phát lại thất bại');
  });

  it('映射智能续写与格林推演状态与停止原因', () => {
    expect(formatContinuationTaskStatus('paused')).toBe('Đã tạm dừng');
    expect(formatContinuationStageStatus('running')).toBe('Đang tiến hành');
    expect(formatContinuationStopReason('generation_retry_exhausted')).toBe('Hết số lần thử lại tạo nội dung');
    expect(formatContinuationRevisionReason('manual_replan')).toBe('Lập lại kế hoạch thủ công');
    expect(formatWorldSimulationTaskStatus('stopping_after_inflight')).toBe('Đang dừng');
    expect(formatWorldSimulationStopReason('interrupted')).toContain('gián đoạn');
  });

  it('映射向量索引、Agent 接管、恢复默认步骤、模板助手与 SQLite 运行时状态', () => {
    expect(formatVectorIndexReason('embedding_failed')).toContain('Embedding');
    expect(formatVectorIndexReason('vector_rerank_not_configured')).toContain('Rerank');
    expect(formatVectorIndexReason('legacy_vector_scheme_rebuild_required')).toContain('dựng lại chỉ mục');
    expect(formatVectorIndexReason('already_content_addressed')).toContain('không cần di chuyển');
    expect(formatVectorIndexReason('mirror_corrupted')).toContain('Hỏng');
    expect(formatVectorHealthStatus('healthy')).toBe('Khỏe mạnh');

    expect(formatAgentWorldbookReason('snapshot_state_write_failed')).toContain('Ghi trạng thái ảnh chụp');
    expect(formatAgentWorldbookReason('no_config_host_book')).toContain('sổ thế giới');
    expect(formatAgentWorldbookReason('scope_state_write_unconfirmed')).toContain('xác nhận đọc lại');
    expect(formatAgentWorldbookReason('scope_state_entry_missing')).toContain('mục sổ thế giới');

    expect(formatResetDefaultsStep('settings_persist')).toBe('Lưu cài đặt');
    expect(formatResetDefaultsStep('chat_persist')).toBe('Lưu dữ liệu trò chuyện');
    expect(formatResetDefaultsStep('derived_refresh')).toBe('Làm mới giao diện và dữ liệu dẫn xuất');

    expect(formatTemplateAssistantStopReason('context_budget_failure')).toContain('Ngữ cảnh vượt giới hạn');
    expect(formatTemplateAssistantStopReason('cancelled')).toContain('hủy');
    expect(formatTemplateAssistantStopReason('stale')).toContain('mất hiệu lực');

    expect(formatSqliteRuntimeStatus('degraded')).toBe('Đã giảm cấp');
    expect(formatSqliteRuntimeSource('merged')).toBe('Dữ liệu phát lại đã gộp');
    expect(formatSqliteRuntimeFailureCode('provider_fallback')).toContain('JSON gốc');
  });

  it('formatErrorDetail 保留脱敏摘要并截断过长错误文本', () => {
    expect(formatErrorDetail(new Error('  disk   full  '))).toBe('disk full');
    expect(formatErrorDetail(null, '兜底文案')).toBe('兜底文案');
    const longMsg = 'x'.repeat(200);
    expect(formatErrorDetail(longMsg).length).toBe(160);
    expect(formatErrorDetail(longMsg).endsWith('...')).toBe(true);
  });
});
