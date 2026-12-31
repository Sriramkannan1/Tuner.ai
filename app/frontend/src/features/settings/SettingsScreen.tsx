import React, { useState } from 'react';
import { HardDrive, ShieldCheck, Cpu, KeyRound } from 'lucide-react';
import type { AppSettings, ModelEntry, SystemDiagnostics } from '../../types/api';
import { formatBytes } from '../../utils/format';

interface SettingsScreenProps {
  settings: AppSettings | null;
  models: ModelEntry[];
  diagnostics: SystemDiagnostics | null;
  onUpdateSettings: (
    patch: Partial<
      Pick<
        AppSettings,
        'local_only_mode' | 'allow_model_downloads' | 'keep_awake_during_training' | 'helper_model_id'
      > & { hf_token?: string }
    >,
  ) => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  models,
  diagnostics,
  onUpdateSettings,
}) => {
  const [hfToken, setHfToken] = useState('');
  const [tokenSaved, setTokenSaved] = useState(false);

  if (!settings) {
    return (
      <div className="glass-surface rounded-3xl p-8 text-sm text-slate-500">Loading settings...</div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings & Storage</h1>
        <p className="text-sm text-slate-600">
          Manage local storage paths, privacy controls, and dataset assistant preferences.
        </p>
      </div>

      {/* Privacy & Network */}
      <div className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>Privacy & Local-First Controls</span>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900">Local-only processing mode</div>
            <div className="text-xs text-slate-500">
              Keep all documents, datasets, training runs, and prompts strictly on this device.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.local_only_mode}
            onChange={(e) => onUpdateSettings({ local_only_mode: e.target.checked })}
            className="h-4 w-4 accent-[#0b57d0]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer pt-2 border-t border-slate-200/60">
          <div>
            <div className="text-sm font-medium text-slate-900">Allow curated model downloads</div>
            <div className="text-xs text-slate-500">
              Permit fetching verified model files from Hugging Face Hub when you click Download.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.allow_model_downloads}
            onChange={(e) => onUpdateSettings({ allow_model_downloads: e.target.checked })}
            className="h-4 w-4 accent-[#0b57d0]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer pt-2 border-t border-slate-200/60">
          <div>
            <div className="text-sm font-medium text-slate-900">
              Keep training running when window or laptop lid is closed
            </div>
            <div className="text-xs text-slate-500">
              Runs fine-tuning in the background service and requests Windows stay-awake mode during active runs.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.keep_awake_during_training}
            onChange={(e) => onUpdateSettings({ keep_awake_during_training: e.target.checked })}
            className="h-4 w-4 accent-[#0b57d0]"
          />
        </label>

        <div className="pt-3 border-t border-slate-200/60 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
              <KeyRound className="h-4 w-4 text-slate-600" />
              <span>Hugging Face Access Token (optional, for gated models like Llama 3.2)</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {settings.hf_token_configured ? 'Token saved locally' : 'Not set'}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={hfToken}
              onChange={(e) => {
                setHfToken(e.target.value);
                setTokenSaved(false);
              }}
              placeholder="hf_..."
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                await onUpdateSettings({ hf_token: hfToken });
                setHfToken('');
                setTokenSaved(true);
              }}
              className="rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white px-4 py-2 text-xs font-medium cursor-pointer"
            >
              {tokenSaved ? 'Saved' : 'Save Token'}
            </button>
          </div>
        </div>
      </div>

      {/* Storage */}
      <div className="glass-surface rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <HardDrive className="h-4 w-4 text-slate-700" />
          <span>Local Storage</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl bg-white/70 p-3.5 space-y-1">
            <div className="text-slate-400">Projects Directory</div>
            <div className="mono text-[11px] text-slate-800 break-all">{settings.storage_root}</div>
            <div className="font-semibold text-slate-900 tabular-nums pt-1">
              {formatBytes(settings.total_projects_bytes)} used
            </div>
          </div>

          <div className="rounded-2xl bg-white/70 p-3.5 space-y-1">
            <div className="text-slate-400">Model Cache Directory</div>
            <div className="mono text-[11px] text-slate-800 break-all">{settings.model_cache_dir}</div>
            <div className="font-semibold text-slate-900 tabular-nums pt-1">
              {formatBytes(settings.total_model_cache_bytes)} used
            </div>
          </div>
        </div>
      </div>

      {/* Helper Model & Runtime */}
      <div className="glass-surface rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Cpu className="h-4 w-4 text-slate-700" />
          <span>Dataset Assistant & Runtime</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-700">Preferred Dataset Assistant</div>
            <div className="text-[11px] text-slate-500">
              Small local model class (~4 GB) used for optional dataset assistance.
            </div>
          </div>
          <select
            value={settings.helper_model_id}
            onChange={(e) => onUpdateSettings({ helper_model_id: e.target.value })}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </div>

        {diagnostics && (
          <div className="pt-2 border-t border-slate-200/60 text-xs text-slate-600 flex flex-wrap gap-x-5 gap-y-1">
            <span>PyTorch: {diagnostics.pytorch_version || 'Not installed'}</span>
            <span>Transformers: {diagnostics.transformers_available ? 'Available' : 'Missing'}</span>
            <span>PEFT: {diagnostics.peft_available ? 'Available' : 'Not installed'}</span>
            <span>CUDA: {diagnostics.cuda_available ? `Active (${diagnostics.cuda_version})` : 'Inactive'}</span>
          </div>
        )}
      </div>
    </div>
  );
};
