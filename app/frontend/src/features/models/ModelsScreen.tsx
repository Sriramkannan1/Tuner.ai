import React, { useState } from 'react';
import { Download, CheckCircle2, ShieldCheck, ExternalLink, ArrowRight } from 'lucide-react';
import type { ModelEntry, Project } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { formatBytes } from '../../utils/format';

interface ModelsScreenProps {
  project: Project | null;
  models: ModelEntry[];
  searchQuery: string;
  onDownloadModel: (modelId: string) => Promise<void>;
  onSelectModel: (modelId: string) => Promise<void>;
  onNextStage: () => void;
}

export const ModelsScreen: React.FC<ModelsScreenProps> = ({
  project,
  models,
  searchQuery,
  onDownloadModel,
  onSelectModel,
  onNextStage,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = models.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.display_name.toLowerCase().includes(q) ||
      m.publisher.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  const handleDownload = async (id: string) => {
    setBusyId(id);
    try {
      await onDownloadModel(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleSelect = async (id: string) => {
    await onSelectModel(id);
    if (project) {
      onNextStage();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Choose Model</h1>
          <p className="text-sm text-slate-600">
            Curated open-weight models with verified licences, training recipes, and hardware compatibility.
          </p>
        </div>

        {project?.selected_model_id && (
          <button
            type="button"
            onClick={onNextStage}
            className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] text-white px-5 py-2 text-sm font-medium cursor-pointer"
          >
            <span>Check Computer Readiness</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((m) => {
          const isSelected = project?.selected_model_id === m.id;
          const compatTone =
            m.compatibility_status === 'compatible'
              ? 'success'
              : m.compatibility_status === 'compatible_with_limits'
                ? 'warning'
                : m.compatibility_status === 'inference_only'
                  ? 'info'
                  : 'error';

          const compatLabel =
            m.compatibility_status === 'compatible'
              ? 'Compatible'
              : m.compatibility_status === 'compatible_with_limits'
                ? 'Compatible with limits'
                : m.compatibility_status === 'inference_only'
                  ? 'Inference only'
                  : 'Unsupported';

          return (
            <div
              key={m.id}
              className={`glass-surface rounded-3xl p-5 flex flex-col justify-between gap-4 border ${
                isSelected ? 'ring-2 ring-[#0b57d0] border-[#0b57d0]' : 'border-white/90'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-slate-900">{m.display_name}</h2>
                      {m.role === 'assistant' && (
                        <span className="rounded-full bg-blue-50 border border-blue-200/80 px-2 py-0.5 text-[10px] font-semibold text-[#0b57d0]">
                          Dataset Assistant
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {m.publisher} · {m.licence} · {m.architecture}
                    </div>
                  </div>
                  <StatusBadge tone={compatTone} label={compatLabel} compact />
                </div>

                <p className="text-xs leading-relaxed text-slate-600">{m.description}</p>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white/60 p-2.5 text-[11px]">
                  <div>
                    <div className="text-slate-400">Size</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {formatBytes(m.download_size_bytes)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Memory</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {m.min_vram_gb} GB VRAM / {m.min_ram_gb} GB RAM
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">GGUF Export</div>
                    <div className="font-semibold text-slate-800">
                      {m.gguf_export_support ? 'Supported' : 'Not supported'}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600">{m.compatibility_note}</p>

                {m.download_status === 'failed' && m.download_error && (
                  <p className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-800 leading-snug">
                    {m.download_error}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                <a
                  href={m.source_uri}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                >
                  <span>Model card</span>
                  <ExternalLink className="h-3 w-3" />
                </a>

                <div className="flex items-center gap-2">
                  {m.download_status === 'downloaded' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-2">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Verified local</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === m.id || m.download_status === 'downloading'}
                      onClick={() => handleDownload(m.id)}
                      className="glass-surface inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-white cursor-pointer disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {m.download_status === 'downloading'
                          ? `Downloading (${m.download_progress}%)`
                          : m.download_status === 'failed'
                            ? 'Retry Download'
                            : 'Download'}
                      </span>
                    </button>
                  )}

                  {project && (
                    <button
                      type="button"
                      onClick={() => handleSelect(m.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0f172a] hover:bg-[#1e293b] text-white'
                      }`}
                    >
                      {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                      <span>{isSelected ? 'Selected' : 'Select Model'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
