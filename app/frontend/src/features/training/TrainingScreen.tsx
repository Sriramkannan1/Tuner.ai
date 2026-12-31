import React, { useState } from 'react';
import {
  Play,
  Square,
  Terminal,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { Project, ReadinessCheck, TrainingRun } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDuration } from '../../utils/format';

interface TrainingScreenProps {
  project: Project | null;
  activeRun: TrainingRun | null;
  readiness: ReadinessCheck | null;
  onStartTraining: () => Promise<void>;
  onCancelRun: (runId: string) => Promise<void>;
  onNextStage: () => void;
}

export const TrainingScreen: React.FC<TrainingScreenProps> = ({
  project,
  activeRun,
  readiness,
  onStartTraining,
  onCancelRun,
  onNextStage,
}) => {
  const [showLogs, setShowLogs] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!project) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center text-sm text-slate-600">
        Open a project to configure and monitor local training.
      </div>
    );
  }

  const isRunning =
    activeRun &&
    ['CREATED', 'VALIDATING', 'PREPARING', 'RUNNING', 'SAVING', 'CANCELLING'].includes(activeRun.status);

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      await onStartTraining();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start training');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fine-Tuning</h1>
          <p className="text-sm text-slate-600">
            Local training runs in a supervised background process. Your computer may feel slower while training.
          </p>
        </div>

        {activeRun?.status === 'COMPLETED' && (
          <button
            type="button"
            onClick={onNextStage}
            className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] text-white px-5 py-2.5 text-sm font-medium cursor-pointer"
          >
            <span>Test & Export Model</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Pre-flight Confirmation if no active/completed run */}
      {!activeRun && (
        <div className="glass-surface-strong rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Pre-flight Summary</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl bg-white/70 p-3.5">
              <div className="text-slate-400">Selected Model</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {readiness?.recommended_profile.recommended_model_name || project.selected_model_id || 'Not selected'}
              </div>
            </div>
            <div className="rounded-2xl bg-white/70 p-3.5">
              <div className="text-slate-400">Approved Dataset</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {project.dataset_record_count} records ({project.dataset_approved ? 'Approved' : 'Unapproved'})
              </div>
            </div>
            <div className="rounded-2xl bg-white/70 p-3.5">
              <div className="text-slate-400">Profile & Estimate</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {readiness?.recommended_profile.quantization || 'LoRA'} ·{' '}
                {readiness?.recommended_profile.estimated_time_range || 'Run readiness check'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Output location: <span className="mono">{project.storage_path}/runs/</span>
            </span>
            <button
              type="button"
              disabled={starting || !project.selected_model_id || !project.dataset_approved}
              onClick={handleStart}
              className="inline-flex items-center gap-2 rounded-full bg-[#0f172a] hover:bg-[#1e293b] disabled:opacity-40 text-white px-6 py-2.5 text-sm font-medium cursor-pointer"
            >
              <Play className="h-4 w-4" />
              <span>{starting ? 'Starting...' : 'Begin Fine-Tuning'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Active / Completed / Failed Run Monitor */}
      {activeRun && (
        <div className="glass-surface-strong rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <StatusBadge
                tone={
                  activeRun.status === 'COMPLETED'
                    ? 'success'
                    : activeRun.status === 'FAILED'
                      ? 'error'
                      : activeRun.status === 'CANCELLED'
                        ? 'warning'
                        : 'info'
                }
                label={activeRun.status}
              />
              <h2 className="text-lg font-semibold text-slate-900">{activeRun.stage_label}</h2>
            </div>

            <div className="flex items-center gap-2">
              {isRunning && !confirmCancel && (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="rounded-full border border-red-200 bg-red-50/80 hover:bg-red-100 text-red-700 px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Cancel Training</span>
                </button>
              )}

              {isRunning && confirmCancel && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">Save checkpoint & stop?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancel(false);
                      onCancelRun(activeRun.id);
                    }}
                    className="rounded-full bg-red-600 text-white px-3 py-1.5 text-xs font-medium"
                  >
                    Confirm Stop
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="rounded-full px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Keep Running
                  </button>
                </div>
              )}

              {(activeRun.status === 'FAILED' || activeRun.status === 'CANCELLED') && (
                <button
                  type="button"
                  onClick={handleStart}
                  className="rounded-full bg-[#0f172a] text-white px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Retry Training
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>
                Step {activeRun.current_step} of {activeRun.total_steps || '—'}
              </span>
              <span className="font-semibold text-slate-900">{activeRun.progress_pct}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  activeRun.status === 'FAILED'
                    ? 'bg-red-500'
                    : activeRun.status === 'COMPLETED'
                      ? 'bg-emerald-500'
                      : 'bg-[#0b57d0]'
                }`}
                style={{ width: `${activeRun.progress_pct}%` }}
              />
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-2xl bg-white/70 p-3">
              <div className="text-slate-400">Elapsed Time</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {formatDuration(activeRun.elapsed_seconds)}
              </div>
            </div>
            <div className="rounded-2xl bg-white/70 p-3">
              <div className="text-slate-400">Estimated Remaining</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {activeRun.status === 'COMPLETED'
                  ? 'Done'
                  : activeRun.estimated_remaining_seconds != null
                    ? `~${formatDuration(activeRun.estimated_remaining_seconds)} (approx.)`
                    : 'Calculating estimate...'}
              </div>
            </div>
            <div className="rounded-2xl bg-white/70 p-3">
              <div className="text-slate-400">Training Loss</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {activeRun.loss || '—'}
              </div>
            </div>
            <div className="rounded-2xl bg-white/70 p-3">
              <div className="text-slate-400">Pause Support</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {activeRun.pause_supported ? 'Supported' : 'Cancel + checkpoint'}
              </div>
            </div>
          </div>

          {activeRun.error_message && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-700 space-y-1">
              <div className="font-semibold">Training stopped ({activeRun.error_code})</div>
              <div>{activeRun.error_message}</div>
            </div>
          )}

          {activeRun.status === 'COMPLETED' && (
            <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Adapter weights and run metadata verified at <span className="mono">{activeRun.output_path}</span>.
              </span>
            </div>
          )}

          {/* Expandable Logs */}
          <div>
            <button
              type="button"
              onClick={() => setShowLogs((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>Technical log ({activeRun.logs_tail.length} lines)</span>
              {showLogs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {showLogs && (
              <pre className="mono mt-2 rounded-2xl bg-slate-900 text-slate-100 p-4 text-[11px] leading-relaxed max-h-56 overflow-y-auto">
                {activeRun.logs_tail.length > 0
                  ? activeRun.logs_tail.join('\n')
                  : 'Waiting for log output...'}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
