export type ScreenId =
  | 'home'
  | 'documents'
  | 'dataset'
  | 'models'
  | 'readiness'
  | 'train'
  | 'test'
  | 'settings'
  | 'chat';

export type DatasetStyle = 'qa' | 'instruction' | 'conversation' | 'completion';

export interface Project {
  id: string;
  name: string;
  description: string;
  status: string;
  active_stage: string;
  selected_model_id: string | null;
  storage_path: string;
  document_count: number;
  dataset_record_count: number;
  dataset_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface SourceDocument {
  id: string;
  project_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  processing_status: 'pending' | 'processing' | 'extracted' | 'warning' | 'failed';
  extraction_method: string | null;
  page_count: number;
  char_count: number;
  warning_message: string | null;
  error_message: string | null;
  created_at: string;
}

export interface DatasetRecord {
  id: string;
  dataset_version_id: string;
  record_index: number;
  record_json: Record<string, unknown>;
  raw_json_line: string;
  source_document_id: string | null;
  source_document_name: string | null;
  source_location: string | null;
  review_status: 'pending' | 'approved' | 'needs_review' | 'rejected';
  validation_error: string | null;
  task_family?: string;
  document_category?: string;
  quality_score?: number;
  evidence_quote?: string | null;
  split_group?: string;
}

export interface DatasetScorecard {
  overall_score?: number;
  verified_count?: number;
  needs_review_count?: number;
  rejected_count?: number;
  estimated_tokens?: number;
  task_distribution?: Record<string, number>;
  category_distribution?: Record<string, number>;
  split_counts?: { train: number; val: number; eval: number };
}

export interface Dataset {
  id: string;
  project_id: string;
  version: number;
  schema_type: DatasetStyle;
  record_count: number;
  valid_count: number;
  invalid_count: number;
  duplicate_count: number;
  estimated_tokens?: number;
  quality_scorecard?: DatasetScorecard;
  source_coverage_count: number;
  total_sources_count: number;
  approved_at: string | null;
  created_at: string;
  records: DatasetRecord[];
}

export interface ModelEntry {
  id: string;
  display_name: string;
  publisher: string;
  description: string;
  intended_use: string;
  role: 'base' | 'assistant';
  source_uri: string;
  hf_repo_id: string;
  revision: string;
  licence: string;
  architecture: string;
  languages: string;
  download_size_bytes: number;
  min_ram_gb: number;
  min_vram_gb: number;
  local_path: string | null;
  sha256: string | null;
  download_status: 'available' | 'downloading' | 'downloaded' | 'failed';
  download_progress: number;
  download_error?: string | null;
  training_support: string;
  gguf_export_support: boolean;
  compatibility_status: 'compatible' | 'compatible_with_limits' | 'inference_only' | 'unsupported';
  compatibility_note: string;
}

export interface SystemDiagnostics {
  checked_at: string;
  overall_status: 'ready' | 'needs_attention' | 'not_checked';
  os_name: string;
  os_version: string;
  architecture: string;
  cpu_model: string;
  cpu_cores_logical: number;
  cpu_cores_physical: number;
  ram_total_gb: number;
  ram_available_gb: number;
  gpu_detected: boolean;
  gpu_name: string | null;
  gpu_vram_total_gb: number | null;
  gpu_vram_available_gb: number | null;
  cuda_available: boolean;
  cuda_version: string | null;
  pytorch_version: string | null;
  peft_available: boolean;
  transformers_available: boolean;
  disk_total_gb: number;
  disk_free_gb: number;
  issues: string[];
  recommendations: string[];
}

export interface TrainingProfile {
  recommended_model_id: string;
  recommended_model_name: string;
  training_method: string;
  quantization: string;
  batch_size: number;
  gradient_accumulation_steps: number;
  max_seq_length: number;
  learning_rate: number;
  epochs: number;
  gradient_checkpointing: boolean;
  expected_memory_range_gb: string;
  estimated_disk_gb: number;
  performance_class: 'Fast' | 'Moderate' | 'Slow' | 'Not practical';
  cpu_fallback_available: boolean;
  estimated_time_range: string;
}

export interface ReadinessCheck {
  status: 'ready' | 'ready_with_limits' | 'not_ready' | 'inference_only';
  headline: string;
  explanation: string;
  blocking_issues: string[];
  warnings: string[];
  recommended_profile: TrainingProfile;
  diagnostics: SystemDiagnostics;
}

export interface TrainingRun {
  id: string;
  project_id: string;
  model_id: string;
  dataset_version_id: string;
  status: string;
  stage_label: string;
  training_method: string;
  resolved_config: Record<string, unknown>;
  current_step: number;
  total_steps: number;
  progress_pct: number;
  loss: string | null;
  started_at: string | null;
  finished_at: string | null;
  elapsed_seconds: number;
  estimated_remaining_seconds: number | null;
  output_path: string | null;
  error_code: string | null;
  error_message: string | null;
  pause_supported: boolean;
  logs_tail: string[];
}

export interface ChatResponse {
  response: string;
  latency_ms: number;
  model_label: string;
  runtime_mode: string;
  base_comparison: string | null;
  disclaimer: string;
}

export interface ExportArtifact {
  id: string;
  training_run_id: string;
  format: string;
  file_path: string;
  size_bytes: number;
  sha256: string | null;
  validation_status: 'pending' | 'verified' | 'failed';
  validation_notes: string | null;
  created_at: string;
}

export interface AppSettings {
  storage_root: string;
  model_cache_dir: string;
  local_only_mode: boolean;
  allow_model_downloads: boolean;
  keep_awake_during_training: boolean;
  hf_token_configured: boolean;
  helper_model_id: string;
  total_projects_bytes: number;
  total_model_cache_bytes: number;
}

export interface ChatAdapter {
  adapter_key: string;
  kind: 'adapter' | 'base';
  label: string;
  subtitle: string;
  run_id: string | null;
  project_id: string | null;
  model_id: string;
  model_name: string;
  connected: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  adapter_key: string;
  adapter_run_id: string | null;
  project_id: string | null;
  model_id: string;
  adapter_label: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRecord {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  latency_ms: number | null;
  runtime_mode: string | null;
  base_comparison: string | null;
  created_at: string;
}
