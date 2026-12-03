import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, RotateCcw, Sliders, X } from 'lucide-react';
import { testGeminiConnection } from '../services/geminiVision';
import type { AppSettings } from '../types/security';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  onUpdate,
  onClose,
}: SettingsModalProps) {
  const [showKey, setShowKey] = useState(false);
  const [testState, setTestState] = useState<{
    busy: boolean;
    ok?: boolean;
    message?: string;
  }>({ busy: false });

  if (!open) return null;

  const handleTestKey = () => {
    setTestState({ busy: true });
    void testGeminiConnection(settings.geminiApiKey).then((res) => {
      setTestState({ busy: false, ok: res.ok, message: res.message });
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Camera Settings"
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border border-slate-700 bg-slate-900 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-slate-100">
              AI &amp; Security Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Gemini API Key */}
          <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="gemini-api-key"
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Gemini Vision API Key
              </label>
              <span className="font-mono text-[10px] text-slate-400">
                {settings.geminiApiKey.trim() ? 'Active' : 'Heuristic Fallback'}
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={settings.geminiApiKey}
                onChange={(e) =>
                  onUpdate({ ...settings, geminiApiKey: e.target.value })
                }
                placeholder="AIza... (stored locally in browser)"
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-100 placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="text-slate-400 hover:text-slate-200"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] leading-relaxed text-slate-400">
                Calls <code className="text-cyan-300">gemini-2.5-flash</code> directly
                every 2.5s when Armed.
              </p>
              <button
                type="button"
                disabled={testState.busy}
                onClick={handleTestKey}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {testState.busy ? 'Testing...' : 'Test Key'}
              </button>
            </div>
            {testState.message && (
              <p
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                  testState.ok
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-red-500/15 text-red-300'
                }`}
              >
                {testState.message}
              </p>
            )}
          </section>

          {/* Sensitivity & Cooldown */}
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Detection Sensitivity</span>
                <span className="font-mono text-cyan-300">
                  {settings.sensitivity}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={95}
                step={5}
                value={settings.sensitivity}
                onChange={(e) =>
                  onUpdate({
                    ...settings,
                    sensitivity: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Alert Snapshot Cooldown</span>
                <span className="font-mono text-cyan-300">
                  {settings.cooldownSeconds}s
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={30}
                step={1}
                value={settings.cooldownSeconds}
                onChange={(e) =>
                  onUpdate({
                    ...settings,
                    cooldownSeconds: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </section>

          {/* Optional Extra Movement Rules */}
          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Optional Movement Rules (Off by Default)
            </h3>

            <label className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Loitering Detection
                </div>
                <div className="text-[11px] text-slate-400">
                  Trigger if a person stays in zone &gt; {settings.loiteringSeconds}s
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.loiteringEnabled}
                onChange={(e) =>
                  onUpdate({ ...settings, loiteringEnabled: e.target.checked })
                }
                className="h-5 w-5 accent-cyan-400"
              />
            </label>

            {settings.loiteringEnabled && (
              <div className="pl-1">
                <input
                  type="range"
                  min={3}
                  max={25}
                  step={1}
                  value={settings.loiteringSeconds}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      loiteringSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            )}

            <label className="flex items-center justify-between gap-3 pt-1">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Sudden High-Velocity Motion
                </div>
                <div className="text-[11px] text-slate-400">
                  Trigger on rapid bounding-box sprints or lunges
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.velocityEnabled}
                onChange={(e) =>
                  onUpdate({ ...settings, velocityEnabled: e.target.checked })
                }
                className="h-5 w-5 accent-cyan-400"
              />
            </label>
          </section>

          {/* Detection Zone Reset */}
          {settings.detectionZone.enabled && (
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  ...settings,
                  detectionZone: {
                    enabled: true,
                    x: 0.15,
                    y: 0.2,
                    width: 0.7,
                    height: 0.6,
                  },
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Center Detection Zone Box
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
