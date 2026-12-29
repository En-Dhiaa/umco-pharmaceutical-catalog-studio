export type SoundKind = 'success' | 'error' | 'info' | 'warning';

const STORAGE_KEY = 'umco.soundMuted';

let sharedAudioCtx: AudioContext | null = null;

export function isSoundMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMutedPref(muted: boolean): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage quota errors
  }
  return muted;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.min(0.08, peakGain), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSound(kind: SoundKind): boolean {
  if (isSoundMuted()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    switch (kind) {
      case 'success':
        // Soft ascending C5 -> E5 chime
        playTone(ctx, 523.25, 0, 0.09, 'sine', 0.055);
        playTone(ctx, 659.25, 0.075, 0.14, 'sine', 0.06);
        break;
      case 'error':
        // Subtle low double triangle alert
        playTone(ctx, 220, 0, 0.11, 'triangle', 0.065);
        playTone(ctx, 185, 0.11, 0.14, 'triangle', 0.06);
        break;
      case 'warning':
        // Warm two-note amber cue
        playTone(ctx, 440, 0, 0.09, 'triangle', 0.05);
        playTone(ctx, 392, 0.09, 0.11, 'triangle', 0.045);
        break;
      case 'info':
      default:
        // Soft single click/chime
        playTone(ctx, 587.33, 0, 0.08, 'sine', 0.045);
        break;
    }
    return true;
  } catch {
    return false;
  }
}
