/**
 * error-enum-labels.ts — 集中式后端枚举中文映射词典
 *
 * 统一将服务层返回的英文枚举、诊断码、状态值与停止原因翻译为面向用户的中文文案，
 * 避免各页面 / composable 散落硬编码或直接把内部英文码暴露给用户。
 */

export const STORAGE_MODE_LABELS: Record<string, string> = {
  native: 'JSON gốc',
  sqlite: 'SQLite',
};

export function formatStorageModeLabel(mode?: string | null): string {
  const key = String(mode || '').trim();
  if (!key) return 'Chế độ không rõ';
  return STORAGE_MODE_LABELS[key] ?? key;
}

export const MIXED_STORAGE_DECISION_KIND_LABELS: Record<string, string> = {
  blocked_replay_unavailable: 'Không phát lại được V2, đã chặn tự động chuyển',
  blocked_checkpoint_convergence: 'V2 cần hoàn tất hội tụ khôi phục trước, đã chặn tự động chuyển',
  blocked_legacy_requires_confirmation: 'Dữ liệu bản cũ cần xác nhận thủ công, đã chặn tự động chuyển',
  equivalent_provenance_verified: 'Dữ liệu bản cũ và V2 khớp nhau (đã xác minh nguồn di chuyển)',
  equivalent_projection_verified: 'Phép chiếu dữ liệu bản cũ và V2 khớp nhau',
  v2_successor_verified: 'V2 đã bao phủ và mới hơn dữ liệu bản cũ',
  legacy_has_v2_missing_data: 'Bản cũ có dữ liệu mà V2 thiếu (có thể cam kết ứng viên gộp)',
  conflict_requires_user_choice: 'Dữ liệu bản cũ và V2 xung đột, cần xuất sao lưu trước rồi xử lý thủ công',
};

export const MIXED_STORAGE_DIAGNOSTIC_CODE_LABELS: Record<string, string> = {
  v2_replay_unavailable: 'Không phát lại được V2',
  v2_anchor_missing_without_artifacts: 'Thiếu mốc neo nền V2 (không còn frame dữ liệu sót lại)',
  v2_anchor_missing_with_artifacts: 'Thiếu mốc neo nền V2 (có phần tăng thêm hoặc frame dữ liệu mồ côi)',
  v2_replay_failed: 'Phát lại nghiêm ngặt V2 thất bại',
  v2_slot_malformed: 'Định dạng ô lưu trữ V2 bị hỏng',
  v2_requires_checkpoint_convergence: 'V2 cần chạy hội tụ checkpoint trước',
  legacy_requires_confirmation: 'Dữ liệu bản cũ có bất thường cần xác nhận',
  scope_isolation_mismatch: 'Cuộc trò chuyện hoặc phạm vi cô lập hiện tại đã thay đổi',
  provenance_missing_or_invalid: 'Thiếu bản ghi truy nguồn di chuyển hợp lệ',
  provenance_claim_mismatch: 'Khai báo truy nguồn di chuyển không khớp bản ghi hiện tại',
  v2_coverage_insufficient: 'Tầng mà V2 bao phủ cũ hơn dữ liệu bản cũ',
  v2_successor_activity_missing: 'Sau mốc neo V2 thiếu bản ghi ghi tiếp theo',
  legacy_v2_fingerprints_equal: 'Dấu vân tay dữ liệu bản cũ và V2 khớp nhau',
  legacy_v2_fingerprints_differ: 'Dấu vân tay dữ liệu bản cũ và V2 khác nhau',
  legacy_keys_normalized: 'Khóa bảng bản cũ đã được chuẩn hóa theo cấu trúc hiện tại',
  merge_candidate_available: 'Đã tạo ứng viên gộp thận trọng, đã qua kiểm tra',
  merge_candidate_conflict: 'Bản cũ và V2 xung đột cùng khóa, không thể tự động gộp',
};

export const MIXED_STORAGE_ANCHOR_STATUS_LABELS: Record<string, string> = {
  anchored: 'Đã lập mốc neo nền',
  missing_with_artifacts: 'Thiếu mốc neo nền (có frame mồ côi)',
  missing_without_artifacts: 'Không có mốc neo nền',
};

export const MIXED_STORAGE_REPLAY_STATUS_LABELS: Record<string, string> = {
  not_present: 'Không có dữ liệu V2',
  unavailable: 'Không phát lại được',
  success: 'Phát lại bình thường',
  failed: 'Phát lại thất bại',
};

export function formatMixedStorageDecisionKind(kind?: string | null): string {
  const key = String(kind || '').trim();
  if (!key) return 'Trạng thái không rõ';
  return MIXED_STORAGE_DECISION_KIND_LABELS[key] ?? 'Trạng thái quyết định không rõ';
}

export function formatMixedStorageDiagnosticCode(code?: string | null): string {
  const key = String(code || '').trim();
  if (!key) return 'Mục chẩn đoán không rõ';
  return MIXED_STORAGE_DIAGNOSTIC_CODE_LABELS[key] ?? key;
}

export function formatMixedStorageDiagnosticCodes(codes?: readonly string[] | null): string[] {
  if (!Array.isArray(codes)) return [];
  return codes.map(code => formatMixedStorageDiagnosticCode(code));
}

export function formatMixedStorageAnchorStatus(status?: string | null): string {
  const key = String(status || '').trim();
  if (!key) return 'Không rõ';
  return MIXED_STORAGE_ANCHOR_STATUS_LABELS[key] ?? key;
}

export function formatMixedStorageReplayStatus(status?: string | null): string {
  const key = String(status || '').trim();
  if (!key) return 'Không rõ';
  return MIXED_STORAGE_REPLAY_STATUS_LABELS[key] ?? key;
}

export interface ManualUpdateDiagnosticGuide {
  label: string;
  actionHint: string;
}

const GOTO_V2_RECOVERY_HINT = 'Vui lòng vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra và hoàn tất sửa chữa.';
const RETRY_CATCH_UP_HINT = 'Vui lòng làm mới để xác nhận rồi thực hiện lại thao tác.';
const CHECK_LOGS_AND_RETRY_HINT = 'Có thể xem「Công cụ nâng cao → Nhật ký chạy」để tìm nguyên nhân rồi thử lại.';

export const MANUAL_UPDATE_DIAGNOSTIC_MAP: Record<string, ManualUpdateDiagnosticGuide> = {
  // ─── 19 个 orchestrator 诊断码 ───
  anchor_preflight_blocked: {
    label: 'Kiểm tra mốc neo trước khi ghi không đạt',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  replay_anchor_missing: {
    label: 'Thiếu mốc neo nền phát lại V2 khả dụng',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  replay_missing_selected_sheet: {
    label: 'Kết quả phát lại thiếu bảng đã chọn',
    actionHint: 'Vui lòng xác nhận mẫu hiện tại khớp với bảng đã chọn, hoặc vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để kiểm tra.',
  },
  replay_requires_checkpoint_convergence: {
    label: 'Lịch sử V2 hiện tại cần hoàn tất hội tụ khôi phục trước',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  replay_data_mismatch: {
    label: 'Kiểm tra phát lại sau khi ghi không khớp với dữ liệu mong đợi',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  replay_failed: {
    label: 'Phát lại lịch sử V2 thất bại',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  catch_up_migration_failed: {
    label: 'Di chuyển dữ liệu bản cũ trước khi bắt kịp thất bại',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  catch_up_migration_reload_failed: {
    label: 'Tải lại lưu trữ SQLite sau khi di chuyển bị giảm cấp hoặc thất bại',
    actionHint: 'Vui lòng làm mới cuộc trò chuyện hoặc đổi chế độ lưu trữ rồi thử lại, chi tiết xem「Công cụ nâng cao → Nhật ký chạy」.',
  },
  catch_up_migration_changed_topology: {
    label: 'Cấu trúc hoặc phạm vi bảng đã thay đổi sau khi di chuyển',
    actionHint: 'Vui lòng chạy lại bắt kịp một chạm để lập kế hoạch theo cấu trúc bảng mới nhất.',
  },
  catch_up_runtime_changed_after_confirmation: {
    label: 'Trạng thái cuộc trò chuyện hoặc bảng đã thay đổi trong lúc xác nhận',
    actionHint: 'Chỉ cần chạy lại bắt kịp một chạm.',
  },
  provisional_bridge_required: {
    label: 'Cần lập nền cầu nối tạm thời trước',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  provisional_baseline_unreconstructable: {
    label: 'Không thể dựng lại trạng thái nền tạm thời',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  provisional_bridge_conflict: {
    label: 'Cầu nối tạm thời xung đột với lịch sử đã có',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  bridge_finalize_failed: {
    label: 'Lưu bản chốt nền cầu nối thất bại',
    actionHint: CHECK_LOGS_AND_RETRY_HINT,
  },
  bridge_replay_mismatch: {
    label: 'Kiểm tra phát lại sau khi chốt cầu nối không khớp',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  provisional_recovery_required: {
    label: 'Có trạng thái cầu nối tạm thời chưa hoàn tất, cần khôi phục trước',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  stale_bucket_after_boundary_checkpoint: {
    label: 'Lô đích đã cũ hơn checkpoint ranh giới',
    actionHint: 'Tầng đích đã mất hiệu lực, vui lòng thực hiện lại thao tác.',
  },
  staging_plan_failed: {
    label: 'Không thể tạo kế hoạch ghi ranh giới an toàn',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  boundary_commit_failed: {
    label: 'Cam kết checkpoint ranh giới thất bại',
    actionHint: CHECK_LOGS_AND_RETRY_HINT,
  },

  // ─── 14 个 TableFillBoundaryDiagnosticCode_ACU 诊断码（boundary_commit_failed 与上方共用） ───
  invalid_input: {
    label: 'Tham số đầu vào cam kết ranh giới không hợp lệ',
    actionHint: RETRY_CATCH_UP_HINT,
  },
  multiple_full_checkpoints: {
    label: 'Phạm vi cô lập hiện tại có nhiều checkpoint đầy đủ',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  full_checkpoint_root_mismatch: {
    label: 'Vị trí mốc neo của checkpoint đầy đủ không khớp mong đợi',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  full_checkpoint_fingerprint_mismatch: {
    label: 'Checkpoint đầy đủ bị sửa từ bên ngoài trong lúc thực thi',
    actionHint: RETRY_CATCH_UP_HINT,
  },
  staging_scope_changed: {
    label: 'Cuộc trò chuyện hoặc phạm vi cô lập đã bị đổi trong lúc thực thi',
    actionHint: 'Vui lòng xác nhận cuộc trò chuyện hiện tại rồi thực hiện lại thao tác.',
  },
  staging_target_snapshot_missing: {
    label: 'Thiếu ảnh chụp tạm của tầng đích',
    actionHint: RETRY_CATCH_UP_HINT,
  },
  selected_sheet_boundary_mismatch: {
    label: 'Bảng đã chọn không khớp trạng thái checkpoint ranh giới',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  non_target_boundary_mismatch: {
    label: 'Bảng không phải đích bị lệch khi kiểm tra ranh giới',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  non_target_head_mismatch: {
    label: 'Trạng thái mới nhất của bảng không phải đích đã thay đổi trong lúc thực thi',
    actionHint: RETRY_CATCH_UP_HINT,
  },
  candidate_write_surface_violation: {
    label: 'Ứng viên ghi vượt quá phạm vi tầng hoặc bảng được phép sửa',
    actionHint: CHECK_LOGS_AND_RETRY_HINT,
  },
  candidate_replay_requires_repair: {
    label: 'Ứng viên ghi phụ thuộc sửa chữa tương thích, không qua kiểm tra phát lại nghiêm ngặt',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  boundary_strict_save_failed: {
    label: 'Ghi checkpoint ranh giới vào lịch sử trò chuyện thất bại',
    actionHint: 'Vui lòng xác nhận SillyTavern lưu lịch sử trò chuyện bình thường rồi thử lại.',
  },
  runtime_publish_failed: {
    label: 'Checkpoint ranh giới đã lưu, nhưng phát hành trạng thái runtime thất bại',
    actionHint: 'Vui lòng làm mới cuộc trò chuyện hiện tại để tải lại dữ liệu bảng mới nhất.',
  },
  boundary_replay_mismatch: {
    label: 'Kết quả phát lại sau khi cam kết checkpoint ranh giới không khớp',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },

  // ─── WriteTargetAdmissionDiagnosticCode_ACU ───
  table_fill_target_stale: {
    label: 'Tầng đích đã mất hiệu lực hoặc đã bị sửa',
    actionHint: 'Vui lòng chạy lại điền bảng.',
  },
  write_target_before_replay_root: {
    label: 'Tầng đích sớm hơn nền phát lại hiện tại',
    actionHint: GOTO_V2_RECOVERY_HINT,
  },
  staging_runner_unavailable: {
    label: 'Môi trường hiện tại không hỗ trợ ghi tạm vượt ranh giới nền',
    actionHint: 'Vui lòng dùng bắt kịp thủ công, hoặc vào「Quản lý dữ liệu」→「Chẩn đoán khôi phục dữ liệu V2」để xử lý.',
  },
};

export function getManualUpdateDiagnosticGuide(code?: string | null): ManualUpdateDiagnosticGuide | null {
  const key = String(code || '').trim();
  if (!key) return null;
  return MANUAL_UPDATE_DIAGNOSTIC_MAP[key] ?? null;
}

export function formatManualUpdateDiagnosticMessage(
  code?: string | null,
  fallbackDetail?: string | null,
  prefix?: string,
): string {
  const guide = getManualUpdateDiagnosticGuide(code);
  const cleanDetail = String(fallbackDetail || '').trim();
  const cleanPrefix = String(prefix || '').trim();
  if (guide) {
    const core = `${guide.label}. ${guide.actionHint}`;
    return cleanPrefix ? `${cleanPrefix}: ${core}` : core;
  }
  if (cleanDetail) {
    return cleanPrefix ? `${cleanPrefix}: ${cleanDetail}` : cleanDetail;
  }
  return cleanPrefix || 'Thao tác chưa hoàn tất, vui lòng thử lại sau.';
}

// ─── 智能续写 & 格林推演 ───

export const CONTINUATION_TASK_STATUS_LABELS: Record<string, string> = {
  drafting: 'Đang soạn thảo',
  awaiting_outline_review: 'Chờ duyệt dàn ý',
  paused: 'Đã tạm dừng',
  running: 'Đang chạy',
  stopping_after_inflight: 'Đang dừng',
  completed: 'Đã hoàn tất',
  abandoned: 'Đã hủy',
  failed: 'Đã thất bại',
};

export const CONTINUATION_STAGE_STATUS_LABELS: Record<string, string> = {
  planning: 'Đang lập kế hoạch',
  awaiting_review: 'Chờ duyệt',
  running: 'Đang tiến hành',
  completed: 'Đã hoàn tất',
  abandoned: 'Đã hủy',
  failed: 'Đã thất bại',
};

export const CONTINUATION_STOP_REASON_LABELS: Record<string, string> = {
  manual: 'Người dùng dừng thủ công',
  duration_reached: 'Đã hết tổng thời lượng',
  stage_limit_reached: 'Số giai đoạn tự động đã đạt giới hạn',
  outline_validation_failed: 'Kiểm tra dàn ý thất bại',
  internal_ai_retry_exhausted: 'Hết số lần thử lại AI nội bộ',
  generation_retry_exhausted: 'Hết số lần thử lại tạo nội dung',
  host_input_unavailable: 'Ô nhập của SillyTavern không khả dụng',
  api_preset_missing: 'Thiếu preset API',
  state_invalid: 'Gán nội dung thất bại hoặc trạng thái bất thường',
  chat_changed: 'Đã chuyển cuộc trò chuyện',
  completed: 'Tác vụ hoàn tất',
};

export const CONTINUATION_REVISION_REASON_LABELS: Record<string, string> = {
  initial: 'Kế hoạch ban đầu',
  auto_next_stage: 'Tự động sang giai đoạn tiếp theo',
  manual_replan: 'Lập lại kế hoạch thủ công',
};

export const WORLD_SIMULATION_TASK_STATUS_LABELS: Record<string, string> = {
  drafting: 'Đang chạy',
  running: 'Đang chạy',
  stopping_after_inflight: 'Đang dừng',
  paused: 'Đã tạm dừng',
  completed: 'Đã hoàn tất',
  failed: 'Đã thất bại',
  abandoned: 'Đã hủy',
};

export const WORLD_SIMULATION_STOP_REASON_LABELS: Record<string, string> = {
  manual: 'Người dùng dừng thủ công',
  interrupted: 'Lần chạy bị gián đoạn (tải lại trang hoặc mất sự kiện), có thể khôi phục ngay',
  superseded: 'Đã bị thay thế bởi lần suy diễn ở tầng mới hơn',
  cancelled: 'Đã hủy',
  completed: 'Tác vụ hoàn tất',
  chat_changed: 'Đã chuyển cuộc trò chuyện',
};

export function formatContinuationTaskStatus(status?: string | null): string {
  const key = String(status || '').trim();
  return CONTINUATION_TASK_STATUS_LABELS[key] ?? (key || 'Trạng thái không rõ');
}

export function formatContinuationStageStatus(status?: string | null): string {
  const key = String(status || '').trim();
  return CONTINUATION_STAGE_STATUS_LABELS[key] ?? (key || 'Trạng thái không rõ');
}

export function formatContinuationStopReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  return CONTINUATION_STOP_REASON_LABELS[key] ?? (key || 'Nguyên nhân không rõ');
}

export function formatContinuationRevisionReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  return CONTINUATION_REVISION_REASON_LABELS[key] ?? (key || 'Sửa đổi khác');
}

export function formatWorldSimulationTaskStatus(status?: string | null): string {
  const key = String(status || '').trim();
  return WORLD_SIMULATION_TASK_STATUS_LABELS[key] ?? (key || 'Trạng thái không rõ');
}

export function formatWorldSimulationStopReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  return WORLD_SIMULATION_STOP_REASON_LABELS[key]
    ?? CONTINUATION_STOP_REASON_LABELS[key]
    ?? (key || 'Nguyên nhân không rõ');
}

// ─── 向量索引原因 & 健康态 ───

export const VECTOR_INDEX_REASON_LABELS: Record<string, string> = {
  embedding_failed: 'Gọi API vector hóa (Embedding) thất bại',
  empty_query_embedding: 'API vector hóa trả về vector rỗng',
  vector_rerank_not_configured: 'Chưa cấu hình API hoặc mô hình xếp hạng lại (Rerank)',
  vector_rerank_failed: 'Gọi xếp hạng lại (Rerank) thất bại, chế độ bảng vector không dùng thứ tự dự phòng',
  rerank_failed: 'Gọi xếp hạng lại (Rerank) thất bại và không có kết quả dự phòng',
  legacy_vector_scheme_rebuild_required: 'Phương án vector bản cũ đã được nâng cấp, cần dựng lại chỉ mục',
  embedding_identity_changed_rebuild_required: 'Mô hình hoặc cấu hình vector hóa đã thay đổi, cần dựng lại chỉ mục',
  already_content_addressed: 'Chỉ mục hiện tại đã là cấu trúc mới, không cần di chuyển',
  no_manifest: 'Cuộc trò chuyện hiện tại chưa có bản ghi chỉ mục cũ',
  no_mirror: 'Cuộc trò chuyện hiện tại chưa có chỉ mục vector đã dựng',
  no_chunks: 'Hiện không có phân đoạn kỷ yếu nào để truy xuất',
  no_candidates: 'Không tìm thấy kỷ yếu ứng viên đạt ngưỡng',
  no_selected_rows: 'Sau khi xếp hạng lại hoặc lọc không còn mục kỷ yếu nào để chèn',
  below_min_rows: 'Số kỷ yếu chưa đạt ngưỡng tối thiểu để bật truy xuất',
  invalid_config: 'Cấu hình dịch vụ vector chưa đầy đủ',
  summary_vector_index_config_invalid: 'Cấu hình dịch vụ vector chưa đầy đủ',
  summary_vector_index_delayed_publish_unsupported: 'Không hỗ trợ lưu chỉ mục vector trì hoãn',
  legacy_manifest_missing_rows_or_chunks: 'Chỉ mục cũ thiếu trạng thái hàng đầy đủ, đã từ chối di chuyển nửa chừng',
  target_message_invalid: 'Tầng đích không hợp lệ hoặc không phải tầng AI',
  target_message_not_found: 'Không tìm thấy tầng AI để ghi chỉ mục vector',
  archive_scope_not_active: 'Chỉ có thể lưu trữ phạm vi cô lập đang kích hoạt',
  summary_table_not_found: 'Cuộc trò chuyện hiện tại không tìm thấy bảng kỷ yếu',
  legacy_manifest_migrated_non_destructive: 'Chỉ mục cũ đã di chuyển không phá hủy xong',
  runtime_stale_intersection: 'Chỉ mục và các hàng kỷ yếu hiện tại có phần giao đã hết hạn',
  unknown: 'Nguyên nhân không rõ',
};

export const VECTOR_HEALTH_STATUS_LABELS: Record<string, string> = {
  healthy: 'Khỏe mạnh',
  ok: 'bình thường',
  degraded: 'Giảm cấp',
  corrupted: 'Hỏng',
  missing: 'Thiếu',
  legacy: 'Bản cũ chờ di chuyển',
  empty: 'Chưa có chỉ mục',
  none: 'Chưa lập',
  unknown: 'Không rõ',
};

export function formatVectorIndexReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  if (!key) return 'Nguyên nhân không rõ';
  if (VECTOR_INDEX_REASON_LABELS[key]) return VECTOR_INDEX_REASON_LABELS[key];
  if (key.startsWith('mirror_')) {
    const suffix = key.slice('mirror_'.length);
    return `Trạng thái bản sao chỉ mục bất thường (${VECTOR_HEALTH_STATUS_LABELS[suffix] ?? suffix})`;
  }
  return key;
}

export function formatVectorHealthStatus(status?: string | null): string {
  const key = String(status || '').trim();
  if (!key) return 'Không rõ';
  return VECTOR_HEALTH_STATUS_LABELS[key] ?? key;
}

// ─── Agent 世界书接管原因 ───

export const AGENT_WORLDBOOK_REASON_LABELS: Record<string, string> = {
  snapshot_state_write_failed: 'Ghi trạng thái ảnh chụp tiếp quản vào sổ thế giới thất bại',
  no_config_host_book: 'Không tìm thấy sổ thế giới chủ cấu hình có thể ghi',
  scope_state_write_unconfirmed: 'Trạng thái phạm vi sau khi ghi không qua xác nhận đọc lại',
  scope_state_entry_missing: 'Không tìm thấy mục sổ thế giới dùng để lưu trạng thái Agent',
  scope_state_write_failed: 'Ghi trạng thái phạm vi Agent thất bại (đã hoàn tác)',
  scope_state_write_rollback_failed: 'Ghi trạng thái phạm vi Agent và hoàn tác đều thất bại, vui lòng kiểm tra trạng thái mục sổ thế giới',
  scope_restore_rollback_failed: 'Khôi phục sổ thế giới phạm vi cũ thất bại và hoàn tác cũng thất bại',
  scope_restore_signature_mismatch: 'Chữ ký phạm vi sổ thế giới đã thay đổi, đã hủy khôi phục',
  scope_restore_incomplete: 'Một số mục sổ thế giới phạm vi cũ chưa khôi phục xong',
  state_entry_uid_unresolved: 'Đã tạo mục trạng thái nhưng không phân giải được UID',
  native_worldbook_trigger_disabled: 'Đã tắt kích hoạt gốc của các mục sổ thế giới được quản lý',
  native_worldbook_trigger_snapshot_reconciled: 'Đã đối chiếu và dọn các mục ảnh chụp tiếp quản thừa',
  native_worldbook_trigger_already_disabled: 'Các mục sổ thế giới được quản lý đã ở trạng thái tiếp quản',
  native_worldbook_trigger_restored: 'Đã khôi phục trạng thái mục sổ thế giới được quản lý theo ảnh chụp',
  native_worldbook_trigger_restore_failed: 'Một số mục sổ thế giới khôi phục thất bại, đã giữ ảnh chụp để tránh mất',
  native_worldbook_trigger_restore_skipped: 'Một số mục sổ thế giới bị bỏ qua do xung đột, đã giữ ảnh chụp để tránh mất',
  empty_candidates: 'Phạm vi sổ thế giới hiện tại không có mục nào để tiếp quản',
  empty_scope: 'Chưa chọn phạm vi sổ thế giới nào',
  no_card_agent_config: 'Thẻ nhân vật hiện tại chưa cấu hình trạng thái sổ thế giới Agent cấp thẻ',
  not_agent_mode: 'Hiện chưa bật chế độ Agent tiếp quản',
  no_skill_data: 'Mục sổ thế giới hiện tại không có siêu dữ liệu Skill',
  runtime_filter_only: 'Hiện dùng bộ lọc runtime, không cần khôi phục mục sổ thế giới',
  legacy_artifacts_cleaned: 'Đã dọn các mục nội bộ của Agent và trạng thái sót lại từ bản cũ',
  no_active_snapshot: 'Không có ảnh chụp Agent nào để khôi phục',
  worldbook_config_not_found: 'Không tìm thấy mục cấu hình Agent trong sổ thế giới',
  legacy_settings_fallback: 'Hiện đang dùng cài đặt toàn cục bản cũ làm dự phòng',
  unknown: 'Nguyên nhân không rõ',
};

export function formatAgentWorldbookReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  if (!key) return 'Nguyên nhân không rõ';
  return AGENT_WORLDBOOK_REASON_LABELS[key] ?? key;
}

// ─── 恢复默认配置 step ───

export const RESET_DEFAULTS_STEP_LABELS: Record<string, string> = {
  selection: 'Chọn mục khôi phục',
  settings_persist: 'Lưu cài đặt',
  chat_persist: 'Lưu dữ liệu trò chuyện',
  derived_refresh: 'Làm mới giao diện và dữ liệu dẫn xuất',
  reset: 'Thực hiện đặt lại',
};

export function formatResetDefaultsStep(step?: string | null): string {
  const key = String(step || '').trim();
  if (!key) return 'Thực hiện đặt lại';
  return RESET_DEFAULTS_STEP_LABELS[key] ?? key;
}

// ─── 模板助手 stopReason ───

export const TEMPLATE_ASSISTANT_STOP_REASON_LABELS: Record<string, string> = {
  empty_operations: 'AI không tạo ra sửa đổi nào (có thể tiếp tục thử lại)',
  repair_retry_capped: 'Số lần thử sửa đã đạt giới hạn',
  environment_failure: 'Công cụ SQLite không khả dụng',
  context_budget_failure: 'Ngữ cảnh vượt giới hạn ngân sách của mô hình (hãy rút gọn yêu cầu hoặc đổi sang mô hình ngữ cảnh lớn hơn)',
  cancelled: 'Đã hủy lần tạo này',
  stale: 'Cấu trúc bảng hoặc bảng đã chọn đã thay đổi, kết quả lần này đã mất hiệu lực',
  completed: 'Đã hoàn tất',
  applied: 'Đã áp dụng sửa đổi',
};

export function formatTemplateAssistantStopReason(reason?: string | null): string {
  const key = String(reason || '').trim();
  if (!key) return '';
  return TEMPLATE_ASSISTANT_STOP_REASON_LABELS[key] ?? key;
}

// ─── SQLite 运行时状态快照 ───

export const SQLITE_RUNTIME_STATUS_LABELS: Record<string, string> = {
  idle: 'Rảnh',
  loading: 'Đang tải',
  ready: 'Sẵn sàng',
  degraded: 'Đã giảm cấp',
  failed: 'Thất bại',
  disposed: 'Đã giải phóng',
};

export const SQLITE_RUNTIME_SOURCE_LABELS: Record<string, string> = {
  merged: 'Dữ liệu phát lại đã gộp',
  initialized: 'Cấu trúc rỗng khởi tạo',
  empty: 'Trạng thái rỗng',
};

export const SQLITE_RUNTIME_FAILURE_CODE_LABELS: Record<string, string> = {
  provider_fallback: 'SQLite bất thường, đã giảm cấp về JSON gốc',
  provider_load_failed: 'Tải dữ liệu bảng vào SQLite thất bại',
  provider_init_failed: 'Khởi tạo công cụ SQLite thất bại',
  stale_load_discarded: 'Đã bỏ kết quả tải đã hết hạn',
};

export function formatSqliteRuntimeStatus(status?: string | null): string {
  const key = String(status || '').trim();
  return SQLITE_RUNTIME_STATUS_LABELS[key] ?? (key || 'Không rõ');
}

export function formatSqliteRuntimeSource(source?: string | null): string {
  const key = String(source || '').trim();
  return SQLITE_RUNTIME_SOURCE_LABELS[key] ?? (key || 'Không có');
}

export function formatSqliteRuntimeFailureCode(code?: string | null): string {
  const key = String(code || '').trim();
  return SQLITE_RUNTIME_FAILURE_CODE_LABELS[key] ?? (key || 'Không có');
}

// ─── 通用脱敏错误摘要 ───

export function formatErrorDetail(error: unknown, fallback = 'Vui lòng xem「Công cụ nâng cao → Nhật ký chạy」'): string {
  const raw = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : (error && typeof error === 'object' && 'message' in error && typeof (error as any).message === 'string')
        ? (error as any).message
        : '';
  const compact = raw.replace(/\s+/g, ' ').trim();
  if (!compact) return fallback;
  return compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
}
