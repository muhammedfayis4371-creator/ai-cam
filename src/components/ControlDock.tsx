import { useRef } from 'react';
import {
  BellRing,
  Camera,
  History,
  MessageSquareWarning,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Scan,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FacingMode } from '../hooks/useCameraFeed';
import type { MediaSourceMode } from '../types/security';

interface ControlDockProps {
  isArmed: boolean;
  onToggleArm: () => void;
  onSimulateMatch: () => void;
  sourceMode: MediaSourceMode;
  uploadedFileName: string;
  isVideoPaused: boolean;
  onToggleVideoPlayback: () => void;
  onUploadFile: (file: File) => void;
  onSwitchToLiveCamera: () => void;
  onAnalyzePhoto: () => void;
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
  sourceMode,
  uploadedFileName,
  isVideoPaused,
  onToggleVideoPlayback,
  onUploadFile,
  onSwitchToLiveCamera,
  onAnalyzePhoto,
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <footer className="pointer-events-auto relative z-20 w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload video or image file for suspicion detection"
      />

      {/* Uploaded media playback / live switch bar */}
      {sourceMode !== 'camera' && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-indigo-500/40 bg-slate-950/90 px-3 py-1.5 text-xs backdrop-blur-md">
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-indigo-200">
            📁 {uploadedFileName || 'Uploaded Media'}
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            {sourceMode === 'video-file' ? (
              <button
                type="button"
                onClick={onToggleVideoPlayback}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2 py-1 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/30"
              >
                {isVideoPaused ? (
                  <>
                    <Play className="h-3 w-3" />
                    Play
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" />
                    Pause
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onAnalyzePhoto}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-2 py-1 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                <Search className="h-3 w-3" />
                Scan
              </button>
            )}

            <button
              type="button"
              onClick={onSwitchToLiveCamera}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Camera className="h-3 w-3" />
              Live Cam
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-700/80 bg-slate-950/85 p-2.5 shadow-2xl backdrop-blur-md">
        {/* Primary Action Row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleArm}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-xs font-bold tracking-wide transition active:scale-[0.98] sm:text-sm ${
              isArmed
                ? 'bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.45)] hover:bg-red-500'
                : 'bg-emerald-500 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:bg-emerald-400'
            }`}
          >
            {isArmed ? (
              <>
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>DISARM</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4 shrink-0" />
                <span>ARM CAM</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/20 px-3 py-3 text-xs font-bold text-indigo-100 transition hover:bg-indigo-500/30 active:scale-[0.98]"
          >
            <Upload className="h-4 w-4 shrink-0 text-indigo-300" />
            <span>Upload File</span>
          </button>

          <button
            type="button"
            onClick={onSimulateMatch}
            className="flex shrink-0 items-center justify-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 px-2.5 py-3 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.98]"
          >
            <BellRing className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Simulate</span>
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
            <span>
              {sourceMode !== 'camera'
                ? 'CAM'
                : facingMode === 'environment'
                  ? 'REAR'
                  : 'FRONT'}
            </span>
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
