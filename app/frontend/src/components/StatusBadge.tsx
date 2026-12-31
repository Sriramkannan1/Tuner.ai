import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface StatusBadgeProps {
  tone: BadgeTone;
  label: string;
  compact?: boolean;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  warning: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  error: 'bg-red-50/90 text-red-700 border-red-200/80',
  info: 'bg-blue-50/90 text-blue-700 border-blue-200/80',
  neutral: 'bg-slate-100/80 text-slate-600 border-slate-200/80',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ tone, label, compact }) => {
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'error'
          ? XCircle
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${TONE_CLASSES[tone]} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};
