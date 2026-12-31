import React from 'react';
import { Check } from 'lucide-react';
import type { Project, ScreenId } from '../types/api';

interface StageBarProps {
  activeScreen: ScreenId;
  project: Project | null;
  readinessChecked?: boolean;
  onNavigate: (screen: ScreenId) => void;
}

const STAGES: { id: ScreenId; label: string }[] = [
  { id: 'documents', label: 'Documents' },
  { id: 'dataset', label: 'Dataset' },
  { id: 'models', label: 'Model' },
  { id: 'readiness', label: 'Ready check' },
  { id: 'train', label: 'Train' },
  { id: 'test', label: 'Test & export' },
];

export const StageBar: React.FC<StageBarProps> = ({
  activeScreen,
  project,
  readinessChecked,
  onNavigate,
}) => {
  if (!project || activeScreen === 'home' || activeScreen === 'settings' || activeScreen === 'chat') {
    return null;
  }

  return (
    <div className="glass-surface mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Project</span>
        <span className="truncate text-sm font-semibold text-slate-900 max-w-[200px]">{project.name}</span>
      </div>

      <nav aria-label="Workspace stages" className="flex items-center gap-1 overflow-x-auto">
        {STAGES.map((stage, idx) => {
          const isActive = activeScreen === stage.id;
          const isDone =
            (stage.id === 'documents' && project.document_count > 0) ||
            (stage.id === 'dataset' && project.dataset_approved) ||
            (stage.id === 'models' && Boolean(project.selected_model_id)) ||
            (stage.id === 'readiness' &&
              (Boolean(readinessChecked) || project.status === 'training' || project.status === 'completed')) ||
            (stage.id === 'train' && project.status === 'completed') ||
            (stage.id === 'test' && project.status === 'completed');

          return (
            <React.Fragment key={stage.id}>
              <button
                type="button"
                onClick={() => onNavigate(stage.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0b57d0] text-white shadow-sm'
                    : isDone
                      ? 'bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100/80'
                      : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                }`}
              >
                {isDone && !isActive && <Check className="h-3 w-3" />}
                <span>{stage.label}</span>
              </button>
              {idx < STAGES.length - 1 && <span className="text-slate-300 text-xs select-none">→</span>}
            </React.Fragment>
          );
        })}
      </nav>
    </div>
  );
};
