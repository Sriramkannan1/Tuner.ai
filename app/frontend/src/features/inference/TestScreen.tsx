import React, { useState } from 'react';
import { Send, Trash2, Package, Download, CheckCircle2, AlertTriangle, Sparkles, ZapOff } from 'lucide-react';
import type { ExportArtifact, Project, TrainingRun } from '../../types/api';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';
import { formatBytes } from '../../utils/format';
import { downloadFromApi } from '../../utils/download';

interface TestScreenProps {
  project: Project | null;
  completedRun: TrainingRun | null;
  exportsList: ExportArtifact[];
  onCreateExport: (format: 'adapter' | 'gguf' | 'merged') => Promise<void>;
  onRefineRun: (runId: string) => Promise<void>;
}

interface ChatItem {
  role: 'user' | 'assistant';
  text: string;
  latencyMs?: number;
  runtimeMode?: string;
  baseComparison?: string | null;
}

export const TestScreen: React.FC<TestScreenProps> = ({
  project,
  completedRun,
  exportsList,
  onCreateExport,
  onRefineRun,
}) => {
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [prompt, setPrompt] = useState('');
  const [compareBase, setCompareBase] = useState(false);
  const [sending, setSending] = useState(false);
  const [refining, setRefining] = useState(false);
  const [freeingVram, setFreeingVram] = useState(false);
  const [vramStatus, setVramStatus] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!project || !completedRun) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center space-y-2">
        <h2 className="text-base font-semibold text-slate-900">No completed training run yet</h2>
        <p className="text-sm text-slate-600">
          Complete a fine-tuning run first to test your model and export verified artefacts.
        </p>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;
    const text = prompt.trim();
    setPrompt('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);
    setError(null);
    try {
      const res = await api.chatWithRun(completedRun.id, { prompt: text, compare_base: compareBase });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.response,
          latencyMs: res.latency_ms,
          runtimeMode: res.runtime_mode,
          baseComparison: res.base_comparison,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inference failed');
    } finally {
      setSending(false);
    }
  };

  const handleExport = async (fmt: 'adapter' | 'gguf' | 'merged') => {
    setExporting(fmt);
    setError(null);
    try {
      await onCreateExport(fmt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Local Chat Workspace */}
      <div className="lg:col-span-7 glass-surface-strong rounded-3xl p-5 flex flex-col h-[540px]">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Test Fine-Tuned Model · {completedRun.model_id}
            </h1>
            <p className="text-[11px] text-slate-500">
              Model output can be incorrect. Verify important details against your source files.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={freeingVram}
              onClick={async () => {
                setFreeingVram(true);
                try {
                  const res = await api.freeVram();
                  setVramStatus(
                    res.vram_free_gb != null
                      ? `VRAM cleared (${res.vram_free_gb} GB free)`
                      : 'Cached model unloaded',
                  );
                } finally {
                  setFreeingVram(false);
                }
              }}
              title="Unload cached chat model from GPU VRAM"
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200/80 px-3 py-1 text-[11px] font-medium text-amber-800 cursor-pointer disabled:opacity-50"
            >
              <ZapOff className="h-3 w-3" />
              <span>{freeingVram ? 'Freeing...' : 'Free VRAM'}</span>
            </button>
            <button
              type="button"
              disabled={refining}
              onClick={async () => {
                setRefining(true);
                try {
                  await onRefineRun(completedRun.id);
                } finally {
                  setRefining(false);
                }
              }}
              title="Continue training for +2 precision epochs to reduce hallucination and improve accuracy"
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200/80 px-3 py-1 text-[11px] font-medium text-[#0b57d0] cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              <span>{refining ? 'Starting...' : 'Refine (+2 Epochs)'}</span>
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={compareBase}
                onChange={(e) => setCompareBase(e.target.checked)}
                className="rounded"
              />
              <span>Compare base</span>
            </label>
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear conversation"
              className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-3">
          {messages.length === 0 && (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-6">
              Ask a question related to your imported documents to test your fine-tuned adapter locally.
            </div>
          )}
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0f172a] text-white'
                    : 'bg-white border border-slate-200/80 text-slate-800'
                }`}
              >
                {m.text}
                {m.baseComparison && (
                  <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                    {m.baseComparison}
                  </div>
                )}
              </div>
              {m.latencyMs != null && (
                <span className="mt-1 text-[10px] text-slate-400 tabular-nums">
                  {m.latencyMs} ms · {m.runtimeMode}
                </span>
              )}
            </div>
          ))}
        </div>

        {vramStatus && <p className="text-[11px] text-emerald-700 mb-1">{vramStatus}</p>}
        {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

        <form onSubmit={handleSend} className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask your fine-tuned model..."
            className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !prompt.trim()}
            className="h-9 w-9 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Right: Export & Validation */}
      <div className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Export & Artefacts</h2>
          <p className="text-xs text-slate-500">
            Exports are verified for non-zero size and SHA-256 integrity before being marked complete.
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('adapter')}
            className="w-full rounded-2xl bg-[#0f172a] hover:bg-[#1e293b] disabled:opacity-50 text-white px-4 py-3 text-xs font-medium flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Package className="h-4 w-4" />
              <span>Export LoRA Adapter (.zip)</span>
            </span>
            <span>{exporting === 'adapter' ? 'Verifying...' : 'Recommended'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('gguf')}
            className="w-full glass-surface glass-card-hover rounded-2xl px-4 py-3 text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
          >
            <span>Export GGUF (Q4_K_M)</span>
            <span className="text-slate-400">{exporting === 'gguf' ? 'Checking...' : 'llama.cpp'}</span>
          </button>
        </div>

        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold text-slate-700">Export History</div>
          {exportsList.length === 0 ? (
            <p className="text-xs text-slate-500">No exports created yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {exportsList.map((exp) => (
                <div key={exp.id} className="rounded-2xl bg-white/75 border border-white p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 uppercase">{exp.format}</span>
                    <StatusBadge
                      tone={exp.validation_status === 'verified' ? 'success' : 'error'}
                      label={exp.validation_status === 'verified' ? 'Verified' : 'Failed'}
                      compact
                    />
                  </div>
                  {exp.validation_notes && (
                    <p className="text-[11px] text-slate-600 flex items-start gap-1.5">
                      {exp.validation_status === 'verified' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <span>{exp.validation_notes}</span>
                    </p>
                  )}
                  {exp.validation_status === 'verified' && (
                    <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                      <span className="tabular-nums">{formatBytes(exp.size_bytes)}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await downloadFromApi(
                              api.exportDownloadUrl(exp.id),
                              `${completedRun.model_id}-${exp.format}.zip`,
                            );
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Save failed');
                          }
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[#0b57d0] hover:underline cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>Save File</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
