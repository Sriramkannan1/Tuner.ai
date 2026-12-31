import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  FilePlus2,
  Database,
  Box,
  Activity,
  TrendingUp,
  FlaskConical,
  MessageSquareMore,
  Settings,
  Search,
  Plus,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import type { ScreenId } from '../types/api';

interface AppShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNewProject: () => void;
  localOnlyMode: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Projects', icon: LayoutGrid },
  { id: 'documents', label: 'Documents', icon: FilePlus2 },
  { id: 'dataset', label: 'Dataset', icon: Database },
  { id: 'models', label: 'Models', icon: Box },
  { id: 'readiness', label: 'Ready Check', icon: Activity },
  { id: 'train', label: 'Train', icon: TrendingUp },
  { id: 'test', label: 'Test & Export', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'chat', label: 'Chat Workspace', icon: MessageSquareMore },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  onNavigate,
  searchQuery,
  onSearchChange,
  onNewProject,
  localOnlyMode,
  children,
}) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [bulgeY, setBulgeY] = useState<number>(210);

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((i) => i.id === activeScreen),
  );

  useEffect(() => {
    const updateBulgePosition = () => {
      const aside = asideRef.current;
      const btn = btnRefs.current[activeIdx];
      if (!aside || !btn) return;
      const asideRect = aside.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setBulgeY(btnRect.top - asideRect.top + btnRect.height / 2);
    };
    updateBulgePosition();
    window.addEventListener('resize', updateBulgePosition);
    return () => window.removeEventListener('resize', updateBulgePosition);
  }, [activeIdx]);

  // Single 3000px-tall seamless SVG path centered at y=1500 so there is zero seam at any screen height.
  const bulgeTranslateY = bulgeY - 1500;

  return (
    <div className="tuner-canvas h-screen w-screen overflow-hidden flex select-none">
      {/* Completely Embedded Full-Height Left Sidebar with Seamless Organic Bulge */}
      <aside
        ref={asideRef}
        aria-label="Primary navigation"
        className="relative z-30 w-[76px] h-full shrink-0 flex flex-col items-center pt-5 pb-6"
      >
        {/* Seamless Full-Height Backdrop + Animated Bulge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 bottom-0 w-[124px] overflow-hidden"
        >
          <svg
            width="124"
            height="3000"
            viewBox="0 0 124 3000"
            className="sidebar-bulge-group"
            style={{
              transform: `translateY(${bulgeTranslateY}px)`,
              filter: 'drop-shadow(8px 0 20px rgba(15, 23, 42, 0.06))',
            }}
          >
            <defs>
              <linearGradient id="sidebarGlassGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.90)" />
                <stop offset="50%" stopColor="rgba(244, 248, 255, 0.84)" />
                <stop offset="100%" stopColor="rgba(232, 241, 255, 0.86)" />
              </linearGradient>
            </defs>
            {/* Continuous strip at x=76 with smooth S-curve bulge out to x=116 centered at y=1500 */}
            <path
              d="M0,0 L76,0 L76,1438 C76,1465 114,1472 114,1500 C114,1528 76,1535 76,1562 L76,3000 L0,3000 Z"
              fill="url(#sidebarGlassGrad)"
            />
          </svg>
        </div>

        {/* Top Brand Logo (Tuner.ai-logo.png) */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          title="Tuner.ai Home"
          className="relative z-10 h-11 w-11 rounded-2xl overflow-hidden shadow-sm hover:scale-105 active:scale-95 transition-transform duration-200 cursor-pointer mb-6"
        >
          <img
            src="/Tuner.ai-logo.png"
            alt="Tuner.ai"
            className="h-full w-full object-cover"
          />
        </button>

        {/* Navigation Icons */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full gap-[10px]">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  btnRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`group relative h-[46px] w-[46px] rounded-full flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                  active
                    ? 'sidebar-active-pill text-white translate-x-[18px] scale-105'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-white/75 hover:scale-105 active:scale-95'
                }`}
              >
                <Icon className="h-[19px] w-[19px] transition-transform duration-200 group-hover:scale-110" />

                {/* Smooth Slide-Out Tooltip */}
                <span className="pointer-events-none absolute left-[60px] whitespace-nowrap rounded-full bg-slate-900/90 px-3 py-1 text-[11px] font-medium text-white opacity-0 -translate-x-1.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0 shadow-md z-40">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Area: Top Ribbon + Scrollable Workspace */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden pl-4">
        {/* Top Ribbon to the right of the sidebar */}
        <header className="w-full px-6 pt-5 pb-3 flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-left focus:outline-none cursor-pointer"
          >
            <span className="text-[20px] font-bold tracking-tight text-slate-900">Tuner.ai</span>
          </button>

          {/* Centered Search Pill */}
          <div className="hidden md:flex flex-1 max-w-md mx-auto">
            <div className="glass-surface flex w-full items-center gap-2.5 rounded-full px-4 py-2 focus-within:bg-white/95">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search projects, models..."
                aria-label="Search projects and models"
                className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5">
            <div
              className="hidden lg:flex items-center gap-1.5 rounded-full bg-white/65 border border-white/85 px-3 py-1.5 text-xs text-slate-600"
              title="Documents, datasets, and training stay on this machine"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>{localOnlyMode ? 'Local mode · On-device' : 'Local mode'}</span>
            </div>

            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0f172a] hover:bg-[#1e293b] active:scale-[0.97] text-white px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('models')}
              className="glass-surface glass-card-hover inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
            >
              <Layers className="h-4 w-4 text-slate-600" />
              <span className="hidden sm:inline">My Models</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto px-6 pb-6 pt-1 select-text">
          <div key={activeScreen} className="screen-enter max-w-[1320px] w-full mx-auto min-h-full flex flex-col">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
