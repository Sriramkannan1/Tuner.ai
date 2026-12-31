import React, { useState } from 'react';
import {
  Plus,
  Play,
  MessageSquare,
  Layers,
  BookOpen,
  MoreHorizontal,
  Cpu,
  Database,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Download,
  FileText,
  Box,
  Trash2,
  X,
} from 'lucide-react';
import type { ModelEntry, Project, ScreenId, SystemDiagnostics } from '../../types/api';
import { formatRelativeTime } from '../../utils/format';

interface HomeScreenProps {
  projects: Project[];
  models: ModelEntry[];
  diagnostics: SystemDiagnostics | null;
  searchQuery: string;
  onNewProject: () => void;
  onOpenProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  onNavigate: (screen: ScreenId) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  projects,
  models,
  diagnostics,
  searchQuery,
  onNewProject,
  onOpenProject,
  onDeleteProject,
  onNavigate,
}) => {
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
  });

  const visibleProjects = showAllProjects ? filtered : filtered.slice(0, 3);
  const downloadedModels = models.filter((m) => m.download_status === 'downloaded').length;

  const envStatus = diagnostics?.overall_status ?? 'not_checked';
  const envLabel =
    envStatus === 'ready'
      ? 'Ready'
      : envStatus === 'needs_attention'
        ? 'Needs Attention'
        : 'Not Checked';

  const getProjectIcon = (idx: number) => {
    const icons = [MessageSquare, Layers, BookOpen];
    const Icon = icons[idx % icons.length];
    return <Icon className="h-4 w-4 text-slate-600" />;
  };

  const formatStatusLabel = (status: string) => {
    const map: Record<string, string> = {
      draft: 'Draft',
      preparing: 'Preparing',
      ready: 'Ready',
      training: 'Training',
      completed: 'Completed',
      failed: 'Needs attention',
    };
    return map[status] || status;
  };

  return (
    <div className="flex-1 flex flex-col justify-between gap-6 py-2">
      {/* Hero Section matching Screen 1 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-1">
        <div className="lg:col-span-6 space-y-5">
          <h1 className="text-4xl sm:text-[48px] font-bold tracking-[-0.035em] leading-[1.08] text-slate-900">
            Build Your
            <br />
            Own AI Model
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-600 max-w-md">
            Download models, add your data, fine-tune locally and use it right away — all in one place.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-2 rounded-full bg-[#0f172a] hover:bg-[#1e293b] active:scale-[0.98] text-white px-6 py-3 text-sm font-medium shadow-md shadow-slate-900/15 transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Project</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHowItWorks(true)}
              className="glass-surface glass-card-hover inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium text-slate-800 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-slate-800 text-slate-800" />
              <span>How It Works</span>
            </button>
          </div>
        </div>

        {/* Orbital Glass Visual matching Screen 1 (Pure SVG + CSS, zero generated images) */}
        <div className="lg:col-span-6 hidden sm:flex justify-center items-center">
          <div className="relative w-[380px] h-[250px] flex items-center justify-center">
            {/* Tilted Orbital Ring SVG */}
            <svg
              viewBox="0 0 380 240"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="orbitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
                  <stop offset="50%" stopColor="rgba(147,197,253,0.65)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.25)" />
                </linearGradient>
              </defs>
              <ellipse
                cx="190"
                cy="125"
                rx="162"
                ry="62"
                transform="rotate(-12 190 125)"
                fill="none"
                stroke="url(#orbitGrad)"
                strokeWidth="2.5"
              />
            </svg>

            {/* Central Tuner Core */}
            <div className="glass-surface-strong relative z-10 h-28 w-28 rounded-[28px] flex flex-col items-center justify-center gap-1.5 shadow-xl">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#0b57d0] to-[#1e3a8a] text-white flex items-center justify-center text-2xl font-bold shadow-md shadow-blue-600/30">
                T
              </div>
              <span className="text-[11px] font-semibold text-slate-600">Local Engine</span>
            </div>

            {/* 4 Floating Glass Icon Chips matching Screen 1 */}
            <button
              type="button"
              onClick={() => onNavigate('models')}
              title="Download Models"
              className="float-chip-1 glass-surface-strong absolute left-8 top-4 h-14 w-14 rounded-2xl flex items-center justify-center text-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <Download className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('readiness')}
              title="Hardware Readiness"
              className="float-chip-2 glass-surface-strong absolute right-5 top-6 h-14 w-14 rounded-2xl flex items-center justify-center text-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <Cpu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dataset')}
              title="Prepare Dataset"
              className="float-chip-3 glass-surface-strong absolute left-4 bottom-4 h-14 w-14 rounded-2xl flex items-center justify-center text-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <FileText className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('test')}
              title="Test & Export"
              className="float-chip-4 glass-surface-strong absolute right-8 bottom-3 h-14 w-14 rounded-2xl flex items-center justify-center text-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <Box className="h-5 w-5" />
            </button>
          </div>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900">Recent Projects</h2>
          {filtered.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllProjects((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span>{showAllProjects ? 'Show Less' : 'View All'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {visibleProjects.length === 0 ? (
          <div className="glass-surface rounded-2xl p-6 text-center">
            <p className="text-sm text-slate-600 mb-3">
              {searchQuery
                ? 'No projects match your search.'
                : 'No projects yet. Create your first local fine-tuning project to get started.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onNewProject}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0b57d0] text-white px-4 py-2 text-xs font-medium cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Project</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {visibleProjects.map((project, idx) => (
              <div
                key={project.id}
                onClick={() => onOpenProject(project)}
                className="glass-surface glass-card-hover rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer relative"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-slate-100/90 border border-white flex items-center justify-center shrink-0">
                    {getProjectIcon(idx)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{project.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {formatStatusLabel(project.status)} · {formatRelativeTime(project.updated_at)}
                    </div>
                  </div>
                </div>

                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label={`Project options for ${project.name}`}
                    onClick={() => setOpenMenuId(openMenuId === project.id ? null : project.id)}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-white/80 hover:text-slate-700"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {openMenuId === project.id && (
                    <div className="absolute right-0 top-9 z-20 w-36 rounded-xl bg-white shadow-lg border border-slate-200/80 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          onOpenProject(project);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                      >
                        Open workspace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          onDeleteProject(project.id);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-1.5"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Status Tiles matching Screen 1 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('readiness')}
          className="glass-surface glass-card-hover rounded-2xl px-5 py-4 flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="h-11 w-11 rounded-xl bg-slate-100/90 border border-white flex items-center justify-center shrink-0">
            <Cpu className="h-5 w-5 text-slate-700" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Local Environment</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold">
              {envStatus === 'ready' ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-emerald-700">{envLabel}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span className="text-amber-700">{envLabel}</span>
                </>
              )}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('models')}
          className="glass-surface glass-card-hover rounded-2xl px-5 py-4 flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="h-11 w-11 rounded-xl bg-slate-100/90 border border-white flex items-center justify-center shrink-0">
            <Database className="h-5 w-5 text-slate-700" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Models Available</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">{models.length}</span>
              <span className="text-xs text-slate-500 tabular-nums">({downloadedModels} local)</span>
            </div>
          </div>
        </button>

        <div className="glass-surface rounded-2xl px-5 py-4 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-slate-100/90 border border-white flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5 text-slate-700" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Projects</div>
            <div className="mt-0.5 text-2xl font-bold text-slate-900 tabular-nums">{projects.length}</div>
          </div>
        </div>
      </section>

      {/* How It Works Modal */}
      {showHowItWorks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-xs p-4">
          <div className="glass-surface-strong w-full max-w-lg rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">How Tuner.ai Works</h3>
              <button
                type="button"
                onClick={() => setShowHowItWorks(false)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-sm text-slate-700">
              <li><strong>1. Add documents:</strong> Import PDF, DOCX, TXT, or Markdown files. Originals are never overwritten.</li>
              <li><strong>2. Review dataset:</strong> Tuner.ai extracts text with page traceability and builds a clean JSONL dataset you inspect and approve.</li>
              <li><strong>3. Choose model & check readiness:</strong> Pick a tested open-weight model and verify your real CPU, GPU, RAM, and disk capacity.</li>
              <li><strong>4. Train, test & export:</strong> Fine-tune locally with live progress, test in the built-in chat, and export your verified adapter.</li>
            </ol>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowHowItWorks(false);
                  onNewProject();
                }}
                className="rounded-full bg-[#0f172a] text-white px-5 py-2 text-sm font-medium"
              >
                Start a Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
