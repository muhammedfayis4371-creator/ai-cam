import { Moon } from 'lucide-react';

interface StealthOverlayProps {
  active: boolean;
  isArmed: boolean;
  onWake: () => void;
}

export function StealthOverlay({
  active,
  isArmed,
  onWake,
}: StealthOverlayProps) {
  if (!active) return null;

  return (
    <button
      type="button"
      onClick={onWake}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 text-slate-500 transition-opacity"
      aria-label="Wake from stealth dim mode"
    >
      <Moon className="mb-2 h-6 w-6 text-slate-700" />
      <span className="font-mono text-xs tracking-widest uppercase text-slate-600">
        {isArmed ? 'STEALTH • ARMED' : 'STEALTH • STANDBY'}
      </span>
      <span className="mt-1 text-[11px] text-slate-700">
        Tap anywhere to wake HUD
      </span>
    </button>
  );
}
