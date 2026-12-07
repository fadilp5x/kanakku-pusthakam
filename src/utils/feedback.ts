/**
 * Lightweight, crash-proof Web Audio synthesizer & Haptic feedback engine.
 * - Zero network requests (100% offline-safe).
 * - Never blocks the main thread or throws if audio/vibration is unavailable.
 * - Lazy-initializes a single shared AudioContext on first user interaction.
 */

export type FeedbackType =
  | 'tap'
  | 'full'
  | 'half'
  | 'absent'
  | 'paid'
  | 'save'
  | 'delete';

const SOUND_PREF_KEY = 'kanakpustakam_sound_v1';

let audioCtx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage restriction
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  startFreq: number,
  endFreq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  waveType: OscillatorType = 'sine'
): void {
  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = waveType;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Never interrupt UI flow
  }
}

function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported platforms (e.g. desktop / iOS Safari without vibrate)
  }
}

/**
 * Plays a short, crisp semantic sound + gentle haptic pulse so every action feels recorded.
 */
export function playFeedback(type: FeedbackType): void {
  // Haptics always fire softly (safe no-op where unsupported)
  switch (type) {
    case 'tap':
      triggerHaptic(8);
      break;
    case 'full':
      triggerHaptic(16);
      break;
    case 'half':
      triggerHaptic([10, 22, 10]);
      break;
    case 'absent':
      triggerHaptic([18, 28, 14]);
      break;
    case 'paid':
      triggerHaptic([16, 36, 26]);
      break;
    case 'save':
      triggerHaptic(15);
      break;
    case 'delete':
      triggerHaptic([22, 30, 18]);
      break;
  }

  if (!isSoundEnabled()) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  switch (type) {
    case 'tap':
      // Soft crisp tactile pop
      scheduleTone(ctx, 540, 380, 0, 0.038, 0.045, 'triangle');
      break;
    case 'full':
      // Crisp upbeat two-note chime (C5 -> E5)
      scheduleTone(ctx, 523.25, 523.25, 0, 0.075, 0.08, 'sine');
      scheduleTone(ctx, 659.25, 659.25, 0.055, 0.11, 0.085, 'sine');
      break;
    case 'half':
      // Balanced mid-tone double-note (A4 -> C5)
      scheduleTone(ctx, 440, 440, 0, 0.065, 0.07, 'triangle');
      scheduleTone(ctx, 523.25, 523.25, 0.05, 0.095, 0.075, 'sine');
      break;
    case 'absent':
      // Soft distinct low muted thud
      scheduleTone(ctx, 270, 175, 0, 0.11, 0.085, 'triangle');
      break;
    case 'paid':
      // Celebratory luxury confirmation chord arpeggio (E5 -> G#5 -> B5)
      scheduleTone(ctx, 659.25, 659.25, 0, 0.075, 0.08, 'sine');
      scheduleTone(ctx, 830.61, 830.61, 0.055, 0.085, 0.085, 'sine');
      scheduleTone(ctx, 987.77, 987.77, 0.11, 0.16, 0.09, 'sine');
      break;
    case 'save':
      // Bright recorded confirmation pop (G5 -> C6)
      scheduleTone(ctx, 783.99, 783.99, 0, 0.06, 0.07, 'sine');
      scheduleTone(ctx, 1046.5, 1046.5, 0.05, 0.11, 0.075, 'sine');
      break;
    case 'delete':
      // Crisp descending tone
      scheduleTone(ctx, 390, 210, 0, 0.12, 0.075, 'triangle');
      break;
  }
}
