import { Eye, Sparkles, X } from 'lucide-react';
import {
  ACTION_PRESETS,
  type CameraStatus,
  type MediaSourceMode,
  type ModelStatus,
  type VisionStatus,
} from '../types/security';

interface WatchForBarProps {
  watchFor: string;
  onChangeWatchFor: (value: string) => void;
  isArmed: boolean;
  cameraStatus: CameraStatus;
  sourceMode: MediaSourceMode;
  modelStatus: ModelStatus;
  visionStatus: VisionStatus;
  visionNote: string;
  fps: number;
  motionEnergy: number;
  hasApiKey: boolean;
  peopleCount: number;
}

export function WatchForBar({
  watchFor,
  onChangeWatchFor,
  isArmed,
  cameraStatus,
  sourceMode,
  modelStatus,
  visionStatus,
  visionNote,
  fps,
  motionEnergy,
  hasApiKey,
  peopleCount,
}: WatchForBarProps) {
  const camBadge =
    sourceMode === 'video-file'
      ? { label: 'FILE VIDEO', cls: 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200' }
      : sourceMode === 'image-file'
        ? { label: 'FILE PHOTO', cls: 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200' }
        : cameraStatus === 'ready'
          ? { label: 'LIVE CAM', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' }
          : cameraStatus === 'initializing'
            ? { label: 'CAM INIT', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300' }
            : { label: 'DEMO / SIM', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300' };

  const aiBadge =
    !hasApiKey
      ? { label: 'HEURISTIC MODE', cls: 'border-slate-600 bg-slate-800/80 text-slate-300' }
      : visionStatus === 'auth-error'
        ? { label: 'KEY ERROR', cls: 'border-red-500/50 bg-red-500/20 text-red-300' }
        : visionStatus === 'rate-limited'
          ? { label: 'RATE LIMIT', cls: 'border-amber-500/50 bg-amber-500/20 text-amber-300' }
          : visionStatus === 'network-error'
            ? { label: 'NET RETRY', cls: 'border-amber-500/50 bg-amber-500/20 text-amber-300' }
            : visionStatus === 'analyzing' || visionStatus === 'capturing'
              ? { label: 'VISION SCAN', cls: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 animate-pulse' }
              : { label: 'GEMINI 2.5', cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300' };

  const modelBadge =
    modelStatus === 'ready'
      ? `${fps || 6} FPS`
      : modelStatus === 'loading'
        ? 'COCO LOADING'
        : modelStatus === 'error'
          ? 'COCO ERR'
          : 'COCO IDLE';

  const motionPct = Math.round(motionEnergy * 100);

  return (
    <header className="pointer-events-auto relative z-20 w-full px-3 pt-[max(0.6rem,env(safe-area-inset-top))]">
      {/* Compact status telemetry row */}
      <div className="mb-2 flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
              isArmed
                ? 'border-red-500/60 bg-red-500/20 text-red-200'
                : 'border-slate-700 bg-slate-900/85 text-slate-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isArmed ? 'bg-red-400 animate-ping' : 'bg-slate-400'
              }`}
            />
            {isArmed ? 'ARMED' : 'STANDBY'}
          </span>

          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${camBadge.cls}`}
          >
            {camBadge.label}
          </span>

          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${aiBadge.cls}`}
          >
            {aiBadge.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-slate-300">
          {sourceMode !== 'image-file' && (
            <span
              className={`rounded-full border px-2 py-0.5 ${
                motionPct >= 25
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700/80 bg-slate-900/80 text-slate-400'
              }`}
            >
              MOV {motionPct}%
            </span>
          )}
          <span className="rounded-full border border-slate-700/80 bg-slate-900/80 px-2 py-0.5">
            {peopleCount} {peopleCount === 1 ? 'PERSON' : 'PEOPLE'}
          </span>
          <span className="rounded-full border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-cyan-300">
            {modelBadge}
          </span>
        </div>
      </div>

      {/* Prominent "Watch For" action input */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-950/80 p-2 shadow-xl backdrop-blur-md">
        <label
          htmlFor="watch-for-input"
          className="mb-1 flex items-center justify-between px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300"
        >
          <span className="flex items-center gap-1">
            <Eye className="h-3 w-3" />
            Watch For Custom Action
          </span>
          {visionNote && (
            <span className="max-w-[52%] truncate text-[10px] font-normal normal-case text-slate-400">
              {visionNote}
            </span>
          )}
        </label>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/90 bg-slate-900/90 px-2.5 py-1.5 focus-within:border-cyan-400">
          <Sparkles className="h-4 w-4 shrink-0 text-cyan-400" />
          <input
            id="watch-for-input"
            type="text"
            value={watchFor}
            onChange={(e) => onChangeWatchFor(e.target.value)}
            placeholder="e.g. handing over something"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
          {watchFor.length > 0 && (
            <button
              type="button"
              aria-label="Clear Watch For action"
              onClick={() => onChangeWatchFor('')}
              className="rounded-full p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable quick-select preset chips */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {ACTION_PRESETS.map((preset) => {
            const active = watchFor.trim().toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeWatchFor(preset)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-slate-500'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </div>

      {(visionStatus === 'auth-error' ||
        visionStatus === 'rate-limited' ||
        visionStatus === 'network-error') &&
        visionNote && (
          <div className="mt-1.5 rounded-xl border border-red-500/40 bg-red-950/80 px-3 py-1.5 font-mono text-[11px] text-red-200 backdrop-blur-md">
            {visionNote}
          </div>
        )}
    </header>
  );
}
