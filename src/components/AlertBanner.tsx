import { AlertTriangle, X } from 'lucide-react';
import type { ActiveAlertState } from '../types/security';

interface AlertBannerProps {
  alert: ActiveAlertState | null;
  onDismiss: () => void;
}

const WAVE_DELAYS = ['0ms', '110ms', '220ms', '90ms', '180ms', '60ms'];

export function AlertBanner({ alert, onDismiss }: AlertBannerProps) {
  if (!alert) return null;

  return (
    <>
      {/* Screen-wide pulsing red vignette border */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 border-4 border-red-500 animate-vignette-pulse"
      />

      {/* High-contrast animated warning banner with soundwave indicator */}
      <div
        role="alert"
        aria-live="assertive"
        className="pointer-events-auto relative z-40 mx-3 mt-2 flex items-center gap-2.5 rounded-2xl border border-red-400/80 bg-red-950/90 px-3 py-2.5 text-white shadow-[0_0_28px_rgba(239,68,68,0.55)] backdrop-blur-md"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white animate-pulse">
          <AlertTriangle className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs font-extrabold uppercase tracking-wider text-red-100">
              ⚠️ ALERT: {alert.actionLabel}
            </span>
          </div>
          <p className="truncate text-[11px] text-red-200/90">
            {alert.reason} • {Math.round(alert.confidence * 100)}%
          </p>
        </div>

        {/* Animated visual soundwave indicator */}
        <div
          aria-label="Audio warning active"
          className="flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-red-900/80 px-2"
        >
          {WAVE_DELAYS.map((delay, idx) => (
            <span
              key={idx}
              style={{ animationDelay: delay }}
              className="h-4 w-1 rounded-full bg-red-300 animate-sound-bar"
            />
          ))}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss active alert"
          className="shrink-0 rounded-lg p-1 text-red-200 hover:bg-red-800/60 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </>
  );
}
