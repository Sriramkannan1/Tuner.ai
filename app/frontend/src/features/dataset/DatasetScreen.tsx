import React, { useState } from 'react';
import {
  Sparkles,
  Download,
  CheckCircle2,
  Search,
  Code2,
  Edit3,
  Check,
  X,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import type { Dataset, DatasetRecord, DatasetStyle, Project } from '../../types/api';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';
import { downloadFromApi } from '../../utils/download';

interface DatasetScreenProps {
  project: Project | null;
  dataset: Dataset | null;
  onGenerate: (style: DatasetStyle) => Promise<void>;
  onPatchRecord: (
    recordId: string,
    patch: { record_json?: Record<string, unknown>; review_status?: DatasetRecord['review_status'] },
  ) => Promise<void>;
  onApproveDataset: () => Promise<void>;
  onNextStage: () => void;
}

const STYLE_INFO: { id: DatasetStyle; label: string; desc: string }[] = [
  { id: 'instruction', label: 'Instruction & Response', desc: 'Task instruction paired with a grounded output.' },
  { id: 'qa', label: 'Question & Answer', desc: 'Direct questions and source-grounded answers.' },
  { id: 'conversation', label: 'Conversation (Chat)', desc: 'User/assistant message turns for chat models.' },
  { id: 'completion', label: 'Completion', desc: 'Prompt prefix and continuation text.' },
];

export const DatasetScreen: React.FC<DatasetScreenProps> = ({
  project,
  dataset,
  onGenerate,
  onPatchRecord,
  onApproveDataset,
  onNextStage,
}) => {
  const [style, setStyle] = useState<DatasetStyle>(dataset?.schema_type || 'instruction');
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [filter, setFilter] = useState('');
  const [showJsonl, setShowJsonl] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'needs_review' | 'rejected'>('all');
  const [taskFilter, setTaskFilter] = useState<string>('all');
  const [page, setPage] = useState(0);
  const pageSize = 10;

  if (!project) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center">
        <p className="text-sm text-slate-600">Open a project to prepare its training dataset.</p>
      </div>
    );
  }

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      await onGenerate(style);
      setPage(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    setError(null);
    try {
      await onApproveDataset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setApproving(false);
    }
  };

  const startEdit = (rec: DatasetRecord) => {
    setEditingId(rec.id);
    setEditDraft(JSON.stringify(rec.record_json, null, 2));
  };

  const saveEdit = async (recId: string) => {
    try {
      const parsed = JSON.parse(editDraft);
      await onPatchRecord(recId, { record_json: parsed, review_status: 'approved' });
      setEditingId(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON in edited record');
    }
  };

  const filteredRecords = (dataset?.records || []).filter((r) => {
    if (statusFilter !== 'all' && r.review_status !== statusFilter) return false;
    if (taskFilter !== 'all' && (r.task_family || 'Factual Knowledge') !== taskFilter) return false;
    if (!filter.trim()) return true;
    return (
      r.raw_json_line.toLowerCase().includes(filter.toLowerCase()) ||
      (r.source_document_name || '').toLowerCase().includes(filter.toLowerCase()) ||
      (r.task_family || '').toLowerCase().includes(filter.toLowerCase())
    );
  });

  const taskFamilies = Array.from(
    new Set((dataset?.records || []).map((r) => r.task_family || 'Factual Knowledge')),
  );

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const pagedRecords = filteredRecords.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Prepare & Review Dataset</h1>
          <p className="text-sm text-slate-600">
            Generate structured JSONL training examples and inspect sample records before training.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {dataset && (
            <button
              type="button"
              onClick={async () => {
                setError(null);
                setDownloadNotice(null);
                try {
                  const saved = await downloadFromApi(
                    api.datasetDownloadUrl(project.id),
                    `${project.name.replace(/[^a-z0-9_-]/gi, '_')}-v${dataset.version}.jsonl`,
                  );
                  if (saved) setDownloadNotice(`Dataset saved to ${saved}`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Download failed');
                }
              }}
              className="glass-surface glass-card-hover inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download JSONL</span>
            </button>
          )}

          {dataset?.approved_at ? (
            <button
              type="button"
              onClick={onNextStage}
              className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947b0] text-white px-5 py-2 text-sm font-medium cursor-pointer"
            >
              <span>Choose Model</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            dataset && (
              <button
                type="button"
                disabled={approving || dataset.valid_count === 0}
                onClick={handleApprove}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-5 py-2 text-sm font-medium cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{approving ? 'Approving...' : 'Approve Dataset'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Style & Generate Bar */}
      <div className="glass-surface rounded-3xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {STYLE_INFO.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStyle(item.id)}
              className={`rounded-2xl p-3 text-left border transition-all cursor-pointer ${
                style === item.id
                  ? 'bg-blue-50/90 border-[#0b57d0] shadow-xs'
                  : 'bg-white/60 border-white/80 hover:bg-white/90'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900">{item.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-500 leading-snug">{item.desc}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Generated examples are candidates grounded in your documents — always inspect sample records.
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 rounded-full bg-[#0f172a] hover:bg-[#1e293b] disabled:opacity-50 text-white px-5 py-2 text-xs font-medium cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{generating ? 'Generating...' : dataset ? 'Regenerate Dataset' : 'Generate Dataset'}</span>
          </button>
        </div>
      </div>

      {downloadNotice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{downloadNotice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {dataset && (
        <>
          {/* Validation & Quality Scorecard Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            {[
              { label: 'Total Records', value: dataset.record_count },
              { label: 'Verified / Valid', value: dataset.valid_count },
              { label: 'Needs Review', value: dataset.invalid_count },
              { label: 'Quality Score', value: dataset.quality_scorecard?.overall_score ? `${dataset.quality_scorecard.overall_score}/100` : '—' },
              { label: 'Est. Tokens', value: (dataset.estimated_tokens || 0).toLocaleString() },
              { label: 'Source Coverage', value: `${dataset.source_coverage_count}/${dataset.total_sources_count}` },
            ].map((stat) => (
              <div key={stat.label} className="glass-surface rounded-2xl px-4 py-3">
                <div className="text-[11px] font-medium text-slate-500">{stat.label}</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{stat.value}</div>
              </div>
            ))}
          </div>

          {dataset.quality_scorecard?.task_distribution &&
            Object.keys(dataset.quality_scorecard.task_distribution).length > 0 && (
              <div className="glass-surface rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-semibold text-slate-700 mr-1">Task Mix:</span>
                {Object.entries(dataset.quality_scorecard.task_distribution).map(([task, cnt]) => (
                  <span
                    key={task}
                    className="rounded-full bg-white/80 border border-slate-200/80 px-2.5 py-0.5 text-slate-700 tabular-nums"
                  >
                    {task}: <strong>{cnt}</strong>
                  </span>
                ))}
              </div>
            )}

          {/* Search, Filters & JSONL Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="glass-surface flex items-center gap-2 rounded-full px-3.5 py-1.5 w-64">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search records or source..."
                  className="w-full bg-transparent text-xs text-slate-800 focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setPage(0);
                }}
                className="glass-surface rounded-full px-3 py-1.5 text-xs text-slate-700 focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="approved">Verified / Approved</option>
                <option value="needs_review">Needs Review</option>
                <option value="rejected">Rejected</option>
              </select>

              {taskFamilies.length > 1 && (
                <select
                  value={taskFilter}
                  onChange={(e) => {
                    setTaskFilter(e.target.value);
                    setPage(0);
                  }}
                  className="glass-surface rounded-full px-3 py-1.5 text-xs text-slate-700 focus:outline-none"
                >
                  <option value="all">All task types</option>
                  {taskFamilies.map((tf) => (
                    <option key={tf} value={tf}>
                      {tf}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              {dataset.approved_at && <StatusBadge tone="success" label="Dataset Approved" compact />}
              <button
                type="button"
                onClick={() => setShowJsonl((v) => !v)}
                className="glass-surface inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{showJsonl ? 'Card View' : 'JSONL Preview'}</span>
              </button>
            </div>
          </div>

          {showJsonl ? (
            <div className="glass-surface-strong rounded-3xl p-4 overflow-x-auto">
              <pre className="mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                {pagedRecords.map((r) => r.raw_json_line).join('\n')}
              </pre>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pagedRecords.map((rec) => (
                <div key={rec.id} className="glass-surface rounded-2xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700 tabular-nums">#{rec.record_index + 1}</span>
                      {rec.task_family && (
                        <span className="rounded-full bg-blue-50 border border-blue-200/70 px-2 py-0.5 text-[10px] font-medium text-[#0b57d0]">
                          {rec.task_family}
                        </span>
                      )}
                      {rec.document_category && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {rec.document_category}
                        </span>
                      )}
                      {rec.quality_score != null && (
                        <span className="text-[10px] font-semibold text-slate-600 tabular-nums">
                          · Score {rec.quality_score}/100
                        </span>
                      )}
                      {rec.source_document_name && (
                        <span>
                          · {rec.source_document_name}
                          {rec.source_location ? ` (${rec.source_location})` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        tone={
                          rec.review_status === 'approved'
                            ? 'success'
                            : rec.review_status === 'needs_review' || rec.validation_error
                              ? 'warning'
                              : rec.review_status === 'rejected'
                                ? 'error'
                                : 'neutral'
                        }
                        label={rec.validation_error ? 'Needs review' : rec.review_status}
                        compact
                      />
                      <button
                        type="button"
                        title="Edit record"
                        onClick={() => startEdit(rec)}
                        className="h-7 w-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Approve record"
                        onClick={() => onPatchRecord(rec.id, { review_status: 'approved' })}
                        className="h-7 w-7 rounded-full flex items-center justify-center text-emerald-600 hover:bg-emerald-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Reject record"
                        onClick={() => onPatchRecord(rec.id, { review_status: 'rejected' })}
                        className="h-7 w-7 rounded-full flex items-center justify-center text-red-600 hover:bg-red-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {rec.validation_error && (
                    <p className="text-xs text-amber-700">{rec.validation_error}</p>
                  )}

                  {editingId === rec.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={5}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="mono w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-full px-3 py-1 text-xs text-slate-600 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(rec.id)}
                          className="rounded-full bg-[#0b57d0] text-white px-4 py-1 text-xs font-medium"
                        >
                          Save JSON
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-700">
                      {Object.entries(rec.record_json).map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-white/60 px-3 py-2">
                          <span className="font-semibold text-slate-500 uppercase text-[10px]">{k}: </span>
                          <span className="break-words">
                            {typeof v === 'string' ? v : JSON.stringify(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
                  <span className="tabular-nums">
                    Page {page + 1} of {totalPages} ({filteredRecords.length} records)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="glass-surface rounded-full px-3 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      className="glass-surface rounded-full px-3 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
