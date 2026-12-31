import type {
  AppSettings,
  ChatAdapter,
  ChatMessageRecord,
  ChatResponse,
  ChatSession,
  Dataset,
  DatasetRecord,
  DatasetStyle,
  ExportArtifact,
  ModelEntry,
  Project,
  ReadinessCheck,
  SourceDocument,
  SystemDiagnostics,
  TrainingRun,
} from '../types/api';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  code: string;
  recovery?: string;

  constructor(message: string, code = 'API_ERROR', recovery?: string) {
    super(message);
    this.code = code;
    this.recovery = recovery;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let code = 'HTTP_ERROR';
    let recovery: string | undefined;
    try {
      const data = await res.json();
      const detail = data?.detail;
      if (typeof detail === 'string') {
        msg = detail;
      } else if (detail && typeof detail === 'object') {
        msg = detail.message || msg;
        code = detail.code || code;
        recovery = detail.recovery;
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(msg, code, recovery);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Projects
  listProjects: () => request<Project[]>('/projects'),
  createProject: (name: string, description = '') =>
    request<Project>('/projects', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  getProject: (id: string) => request<Project>(`/projects/${id}`),
  updateProject: (
    id: string,
    patch: Partial<Pick<Project, 'name' | 'description' | 'active_stage' | 'selected_model_id' | 'status'>>,
  ) =>
    request<Project>(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteProject: (id: string) =>
    request<{ deleted: boolean }>(`/projects/${id}`, { method: 'DELETE' }),

  // Documents
  listDocuments: (projectId: string) =>
    request<SourceDocument[]>(`/projects/${projectId}/documents`),
  uploadDocuments: (projectId: string, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return request<SourceDocument[]>(`/projects/${projectId}/documents`, {
      method: 'POST',
      body: fd,
    });
  },
  reprocessDocument: (docId: string) =>
    request<SourceDocument>(`/documents/${docId}/process`, { method: 'POST' }),
  deleteDocument: (docId: string) =>
    request<{ deleted: boolean }>(`/documents/${docId}`, { method: 'DELETE' }),

  // Dataset
  getDataset: (projectId: string) =>
    request<Dataset | null>(`/projects/${projectId}/dataset`),
  generateDataset: (projectId: string, style: DatasetStyle, maxRecordsPerChunk = 1) =>
    request<Dataset>(`/projects/${projectId}/dataset/generate`, {
      method: 'POST',
      body: JSON.stringify({ style, max_records_per_chunk: maxRecordsPerChunk }),
    }),
  patchRecord: (
    recordId: string,
    patch: { record_json?: Record<string, unknown>; review_status?: DatasetRecord['review_status'] },
  ) =>
    request<DatasetRecord>(`/dataset/records/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  validateDataset: (projectId: string) =>
    request<Dataset>(`/projects/${projectId}/dataset/validate`, { method: 'POST' }),
  approveDataset: (projectId: string) =>
    request<Dataset>(`/projects/${projectId}/dataset/approve`, { method: 'POST' }),
  datasetDownloadUrl: (projectId: string) => `${API_BASE}/projects/${projectId}/dataset/export`,

  // Models
  listModels: () => request<ModelEntry[]>('/models'),
  downloadModel: (modelId: string) =>
    request<{ status: string }>(`/models/${modelId}/download`, { method: 'POST' }),
  verifyModel: (modelId: string) =>
    request<{ verified: boolean; sha256?: string; reason?: string }>(`/models/${modelId}/verify`, {
      method: 'POST',
    }),

  // Diagnostics & Readiness
  getDiagnostics: () => request<SystemDiagnostics>('/system/diagnostics'),
  runDiagnostics: () => request<SystemDiagnostics>('/system/diagnostics/run', { method: 'POST' }),
  freeVram: () =>
    request<{ unloaded_models: number; vram_free_gb: number | null; vram_total_gb: number | null }>(
      '/system/free-vram',
      { method: 'POST' },
    ),
  checkReadiness: (projectId: string, modelId: string) =>
    request<ReadinessCheck>('/training/readiness-check', {
      method: 'POST',
      body: JSON.stringify({ project_id: projectId, model_id: modelId }),
    }),

  // Training
  listRuns: (projectId: string) =>
    request<TrainingRun[]>(`/projects/${projectId}/training/runs`),
  startRun: (payload: {
    project_id: string;
    model_id: string;
    epochs?: number;
    batch_size?: number;
    max_seq_length?: number;
    learning_rate?: number;
    resume_from_run_id?: string;
  }) =>
    request<TrainingRun>('/training/runs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRun: (runId: string) => request<TrainingRun>(`/training/runs/${runId}`),
  cancelRun: (runId: string) =>
    request<{ cancelling: boolean }>(`/training/runs/${runId}/cancel`, { method: 'POST' }),
  runEventsUrl: (runId: string) => `${API_BASE}/training/runs/${runId}/events`,

  // Inference & Export
  chatWithRun: (
    runId: string,
    payload: { prompt: string; compare_base?: boolean; temperature?: number; max_tokens?: number },
  ) =>
    request<ChatResponse>(`/inference/runs/${runId}/chat`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createExport: (trainingRunId: string, format: 'adapter' | 'gguf' | 'merged', quantization = 'Q4_K_M') =>
    request<ExportArtifact>('/exports', {
      method: 'POST',
      body: JSON.stringify({ training_run_id: trainingRunId, format, quantization }),
    }),
  listExports: (projectId: string) =>
    request<ExportArtifact[]>(`/projects/${projectId}/exports`),
  exportDownloadUrl: (exportId: string) => `${API_BASE}/exports/${exportId}/download`,

  // Settings
  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (
    patch: Partial<
      Pick<
        AppSettings,
        'local_only_mode' | 'allow_model_downloads' | 'keep_awake_during_training' | 'helper_model_id'
      > & { hf_token?: string }
    >,
  ) =>
    request<AppSettings>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Chat Workspace
  listChatAdapters: () => request<ChatAdapter[]>('/chat/adapters'),
  listChatSessions: (adapterKey?: string) =>
    request<ChatSession[]>(
      adapterKey ? `/chat/sessions?adapter_key=${encodeURIComponent(adapterKey)}` : '/chat/sessions',
    ),
  createChatSession: (adapterKey: string, title = 'New Conversation') =>
    request<ChatSession>('/chat/sessions', {
      method: 'POST',
      body: JSON.stringify({ adapter_key: adapterKey, title }),
    }),
  getChatMessages: (sessionId: string) =>
    request<ChatMessageRecord[]>(`/chat/sessions/${sessionId}/messages`),
  sendChatSessionMessage: (
    sessionId: string,
    payload: {
      prompt: string;
      compare_base?: boolean;
      temperature?: number;
      max_tokens?: number;
      truncate_from_message_id?: string;
    },
  ) =>
    request<ChatMessageRecord[]>(`/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteChatSession: (sessionId: string) =>
    request<{ deleted: boolean }>(`/chat/sessions/${sessionId}`, { method: 'DELETE' }),
};
