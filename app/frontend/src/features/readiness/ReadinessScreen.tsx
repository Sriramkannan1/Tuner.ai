import React, { useEffect, useState } from 'react';
import {
  Cpu,
  HardDrive,
  MemoryStick,
  MonitorCheck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  AlertTriangle,
  ZapOff,
} from 'lucide-react';
import type { Project, ReadinessCheck, SystemDiagnostics } from '../../types/api';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';

interface ReadinessScreenProps {
  project: Project | null;
  diagnostics: SystemDiagnostics | null;
  readiness: ReadinessCheck | null;
  onRefreshDiagnostics: () => Promise<void>;
  onCheckReadiness: () => Promise<void>;
  onStartTraining: (overrides?: {
    epochs?: number;
    batch_size?: number;
    max_seq_length?: number;
  }) => Promise<void>;
}

export const ReadinessScreen: React.FC<ReadinessScreenProps> = ({
  project,
  diagnostics,
  readiness,
  onRefreshDiagnostics,
  onCheckReadiness,
  onStartTraining,
}) => {
  const [loading, setLoading] = useState(false);
  const [freeingVram, setFreeingVram] = useState(false);
  const [vramNotice, setVramNotice] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [epochs, setEpochs] = useState<number>(3);
  const [batchSize, setBatchSize] = useState<number>(1);
  const [seqLen, setSeqLen] = useState<number>(512);

  useEffect(() => {
    if (project?.selected_model_id) {
      onCheckReadiness();
    }
  }, [project?.id, project?.selected_model_id]);

  useEffect(() => {
    if (readiness?.recommended_profile) {
      setEpochs(readiness.recommended_profile.epochs);
      setBatchSize(readiness.recommended_profile.batch_size);
      setSeqLen(readiness.recommended_profile.max_seq_length);
    }
  }, [readiness]);

  const handleRecheck = async () => {
    setLoading(true);
    try {
      await onRefreshDiagnostics();
      if (project?.selected_model_id) {
        await onCheckReadiness();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFreeVram = async () => {
    setFreeingVram(true);
    setVramNotice(null);
    try {
      const res = await api.freeVram();
      await onRefreshDiagnostics();
      if (project?.selected_model_id) {
        await onCheckReadiness();
      }
      setVramNotice(
        res.vram_free_gb != null
          ? `Unloaded ${res.unloaded_models} cached model(s) · ${res.vram_free_gb} GB VRAM free`
          : `Unloaded ${res.unloaded_models} cached model(s)`,
      );
    } finally {
      setFreeingVram(false);
    }
  };

  const diag = readiness?.diagnostics || diagnostics;

  const statusTone =
    readiness?.status === 'ready'
      ? 'success'
      : readiness?.status === 'ready_with_limits'
        ? 'warning'
        : readiness?.status === 'inference_only'
          ? 'info'
          : 'error';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Check Computer Readiness</h1>
          <p className="text-sm text-slate-600">
            Real hardware and runtime diagnostics for your machine before starting fine-tuning.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={freeingVram}
            onClick={handleFreeVram}
            title="Unload any cached chat LLM from GPU VRAM"
            className="glass-surface glass-card-hover inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-slate-800 cursor-pointer disabled:opacity-50"
          >
            <ZapOff className="h-3.5 w-3.5 text-amber-600" />
            <span>{freeingVram ? 'Freeing...' : 'Free VRAM'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleRecheck}
            className="glass-surface glass-card-hover inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Checking...' : 'Re-run Diagnostics'}</span>
          </button>
        </div>
      </div>

      {vramNotice && (
        <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">
          {vramNotice}
        </div>
      )}

      {/* Model-Specific Readiness Banner */}
      {readiness ? (
        <div className="glass-surface-strong rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <StatusBadge
                tone={statusTone}
                label={
                  readiness.status === 'ready'
                    ? 'Ready'
                    : readiness.status === 'ready_with_limits'
                      ? 'Ready with limits'
                      : readiness.status === 'inference_only'
                        ? 'Inference only'
                        : 'Not ready'
                }
              />
              <h2 className="mt-2 text-lg font-semibold text-slate-900">{readiness.headline}</h2>
              <p className="text-sm text-slate-600">{readiness.explanation}</p>
            </div>

            {readiness.status !== 'not_ready' && readiness.status !== 'inference_only' && (
              <button
                type="button"
                onClick={() =>
                  onStartTraining(
                    showAdvanced
                      ? { epochs, batch_size: batchSize, max_seq_length: seqLen }
                      : undefined,
                  )
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] text-white px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                <span>Start Training</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {readiness.blocking_issues.length > 0 && (
            <div className="rounded-2xl bg-red-50/90 border border-red-200 p-3.5 space-y-1">
              {readiness.blocking_issues.map((issue) => (
                <div key={issue} className="text-xs text-red-700 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{issue}</span>
                </div>
              ))}
            </div>
          )}

          {readiness.warnings.length > 0 && (
            <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 space-y-1">
              {readiness.warnings.map((w) => (
                <div key={w} className="text-xs text-amber-800 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="glass-surface rounded-3xl p-5 text-sm text-slate-600">
          Select a model in a project to view a model-specific training readiness check.
        </div>
      )}

      {/* Hardware Metrics Grid */}
      {diag && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="glass-surface rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Cpu className="h-4 w-4" />
              <span>Processor</span>
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {diag.os_name} ({diag.architecture})
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {diag.cpu_cores_physical} physical / {diag.cpu_cores_logical} logical cores
            </div>
          </div>

          <div className="glass-surface rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <MemoryStick className="h-4 w-4" />
              <span>System Memory</span>
            </div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums">
              {diag.ram_available_gb} GB available
            </div>
            <div className="text-xs text-slate-500 tabular-nums">of {diag.ram_total_gb} GB total RAM</div>
          </div>

          <div className="glass-surface rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <MonitorCheck className="h-4 w-4" />
              <span>GPU & CUDA</span>
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {diag.cuda_available ? diag.gpu_name : 'No CUDA GPU active'}
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {diag.cuda_available
                ? `${diag.gpu_vram_available_gb} GB free / ${diag.gpu_vram_total_gb} GB VRAM`
                : `PyTorch ${diag.pytorch_version || 'missing'} (CPU mode)`}
            </div>
          </div>

          <div className="glass-surface rounded-2xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <HardDrive className="h-4 w-4" />
              <span>Storage</span>
            </div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums">
              {diag.disk_free_gb} GB free
            </div>
            <div className="text-xs text-slate-500 tabular-nums">of {diag.disk_total_gb} GB disk</div>
          </div>
        </div>
      )}

      {/* Recommended Setup + Collapsible Advanced */}
      {readiness && (
        <div className="glass-surface rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recommended Setup</h3>
              <p className="text-xs text-slate-500">
                Automatically tuned for {readiness.recommended_profile.recommended_model_name}
              </p>
            </div>
            <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
              Speed: {readiness.recommended_profile.performance_class}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-2xl bg-white/60 p-3">
              <div className="text-slate-400">Method</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {readiness.recommended_profile.quantization}
              </div>
            </div>
            <div className="rounded-2xl bg-white/60 p-3">
              <div className="text-slate-400">Memory Range</div>
              <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                {readiness.recommended_profile.expected_memory_range_gb}
              </div>
            </div>
            <div className="rounded-2xl bg-white/60 p-3">
              <div className="text-slate-400">Disk Needed</div>
              <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                ~{readiness.recommended_profile.estimated_disk_gb} GB
              </div>
            </div>
            <div className="rounded-2xl bg-white/60 p-3">
              <div className="text-slate-400">Est. Time</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {readiness.recommended_profile.estimated_time_range}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>Advanced training parameters (optional)</span>
          </button>

          {showAdvanced && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Epochs</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Batch size</span>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-600 font-medium">Max sequence length</span>
                <input
                  type="number"
                  min={128}
                  max={4096}
                  step={128}
                  value={seqLen}
                  onChange={(e) => setSeqLen(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
