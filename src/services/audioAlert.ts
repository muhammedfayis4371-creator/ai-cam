let audioCtx: AudioContext | null = null;
let lastSpokenAt = 0;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  return audioCtx;
}

/**
 * Must be invoked directly inside a user gesture (e.g. tapping Arm Camera or Simulate Match)
 * so iOS Safari and mobile Chrome permit subsequent audio playback.
 */
export async function unlockAudio(): Promise<void> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Silent 1-sample pulse to guarantee iOS audio session unlock
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore unlock failures on restricted browsers
  }
}

export function playWarningSiren(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const cycles = 3;
    const cycleDuration = 0.36;

    for (let i = 0; i < cycles; i++) {
      const start = now + i * cycleDuration;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(680, start);
      osc.frequency.exponentialRampToValueAtTime(1240, start + cycleDuration * 0.5);
      osc.frequency.exponentialRampToValueAtTime(680, start + cycleDuration);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.04);
      gain.gain.setValueAtTime(0.22, start + cycleDuration - 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, start + cycleDuration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + cycleDuration);
    }
  } catch {
    // Ignore audio errors when playback is blocked
  }
}

export function speakAlertWarning(actionLabel: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  const now = Date.now();
  if (now - lastSpokenAt < 3500) {
    return;
  }
  lastSpokenAt = now;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `Warning: ${actionLabel} detected`,
    );
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis failures
  }
}

export function stopAlertsAudio(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
