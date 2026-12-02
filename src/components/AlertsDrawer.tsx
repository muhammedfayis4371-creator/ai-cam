import { Download, History, Trash2, X } from 'lucide-react';
import type { AlertRecord } from '../types/security';

interface AlertsDrawerProps {
  open: boolean;
  alerts: AlertRecord[];
  onClose: () => void;
  onDeleteAlert: (id: string) => void;
  onClearAll: () => void;
}

const SOURCE_BADGE: Record<AlertRecord['source'], { label: string; cls: string }> = {
  gemini: {
    label: 'GEMINI VISION',
    cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  },
  loitering: {
    label: 'LOITERING',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  velocity: {
    label: 'VELOCITY',
    cls: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  },
  motion: {
    label: 'MOTION LINES',
    cls: 'border-yellow-500/40 bg-yellow-500/15 text-yellow-300',
  },
  simulation: {
    label: 'SIMULATION',
    cls: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
};

export function AlertsDrawer({
  open,
  alerts,
  onClose,
  onDeleteAlert,
  onClearAll,
}: AlertsDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Alerts History"
    >
      <div className="flex max-h-[84dvh] w-full flex-col rounded-t-3xl border-t border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">
              Alerts History ({alerts.length})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/20"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close alerts history"
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 py-12 text-center">
              <History className="mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">
                No captured alerts yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Arm the camera or tap Simulate Match to capture a timestamped snapshot.
              </p>
            </div>
          ) : (
            alerts.map((alert) => {
              const badge = SOURCE_BADGE[alert.source];
              return (
                <article
                  key={alert.id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/90"
                >
                  {alert.snapshotDataUrl && (
                    <img
                      src={alert.snapshotDataUrl}
                      alt={`Snapshot for ${alert.actionLabel}`}
                      className="h-44 w-full object-cover"
                    />
                  )}
                  <div className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {new Date(alert.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-bold text-red-300">
                          ⚠️ {alert.actionLabel}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {alert.reason} ({Math.round(alert.confidence * 100)}%)
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {alert.snapshotDataUrl && (
                          <a
                            href={alert.snapshotDataUrl}
                            download={`sentinel-alert-${alert.timestamp}.jpg`}
                            aria-label="Download alert snapshot"
                            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteAlert(alert.id)}
                          aria-label="Delete alert"
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-red-500/50 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
