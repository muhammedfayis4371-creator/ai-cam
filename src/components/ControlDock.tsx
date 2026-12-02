import {
  BellRing,
  History,
  Moon,
  RefreshCw,
  Scan,
  Settings,
  Shield,
  ShieldAlert,
  Volume2,
  VolumeX,
  MessageSquareWarning,
} from 'lucide-react';
import type { FacingMode } from '../hooks/useCameraFeed';

interface ControlDockProps {
  isArmed: boolean;
  onToggleArm: () => void;
  onSimulateMatch: () => void;
  facingMode: FacingMode;
  onToggleCamera: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  zoneEnabled: boolean;
  onToggleZone: () => void;
  onEnableStealth: () => void;
  alertsCount: number;
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
}

export function ControlDock({
  isArmed,
  onToggleArm,
  onSimulateMatch,
  facingMode,
  onToggleCamera,
  soundEnabled,
  onToggleSound,
  voiceEnabled,
  onToggleVoice,
  zoneEnabled,
  onToggleZone,
  onEnableStealth,
  alertsCount,
  onOpenAlerts,
  onOpenSettings,
}: ControlDockProps) {
  return (
    <footer className="pointer-events-auto relative z-20 w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="rounded-2xl border border-slate-700/80 bg-slate-950/85 p-2.5 shadow-2xl backdrop-blur-md">
        {/* Primary Action Row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleArm}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold tracking-wide transition active:scale-[0.98] ${
              isArmed
                ? 'bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.45)] hover:bg-red-500'
                : 'bg-emerald-500 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:bg-emerald-400'
            }`}
          >
            {isArmed ? (
              <>
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>DISARM CAM</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4 shrink-0" />
                <span>ARM CAMERA</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSimulateMatch}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-3 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.98]"
          >
            <BellRing className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Simulate Match</span>
          </button>
        </div>

        {/* Tactical Utility Toolbar */}
        <div className="mt-2.5 grid grid-cols-7 gap-1">
          <button
            type="button"
            onClick={onToggleCamera}
            title={`Switch camera (currently ${facingMode})`}
            aria-label="Toggle front or rear camera"
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/80 py-2 text-[10px] text-slate-300 hover:border-slate-600"
          >
            <RefreshCw className="h-4 w-4 text-cyan-300" />
            <span>{facingMode === 'environment' ? 'REAR' : 'FRONT'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Toggle siren sound"
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 text-[10px] ${
              soundEnabled
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-slate-900/80 text-slate-500'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span>SIREN</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            aria-label="Toggle voice alert"
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 text-[10px] ${
              voiceEnabled
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-slate-900/80 text-slate-500'
            }`}
          >
            <MessageSquareWarning className="h-4 w-4" />
            <span>VOICE</span>
          </button>

          <button
            type="button"
            onClick={onToggleZone}
            aria-label="Toggle detection zone"
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 text-[10px] ${
              zoneEnabled
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-slate-900/80 text-slate-400'
            }`}
          >
            <Scan className="h-4 w-4" />
            <span>ZONE</span>
          </button>

          <button
            type="button"
            onClick={onEnableStealth}
            aria-label="Enable stealth dim mode"
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/80 py-2 text-[10px] text-slate-300 hover:border-slate-600"
          >
            <Moon className="h-4 w-4 text-indigo-300" />
            <span>DIM</span>
          </button>

          <button
            type="button"
            onClick={onOpenAlerts}
            aria-label="Open alerts history"
            className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/80 py-2 text-[10px] text-slate-300 hover:border-slate-600"
          >
            <History className="h-4 w-4 text-amber-300" />
            <span>ALERTS</span>
            {alertsCount > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 font-mono text-[9px] font-bold text-white">
                {alertsCount > 99 ? '99+' : alertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/80 py-2 text-[10px] text-slate-300 hover:border-slate-600"
          >
            <Settings className="h-4 w-4 text-slate-200" />
            <span>SETUP</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
