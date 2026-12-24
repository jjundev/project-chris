export type SoundCueEvent =
  | 'tap'
  | 'confirm'
  | 'fill'
  | 'warning'
  | 'error'
  | 'emergency';

interface WebkitAudioWindow extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

interface ActiveVoice {
  gain: GainNode;
  oscillators: OscillatorNode[];
}

let sharedAudioCtx: AudioContext | null = null;
const activeVoices = new Set<ActiveVoice>();

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as WebkitAudioWindow;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function ensureAudioContext(): AudioContext | null {
  if (sharedAudioCtx) {
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {
        // Ignore autoplay restriction errors until next gesture
      });
    }
    return sharedAudioCtx;
  }

  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;

  try {
    sharedAudioCtx = new Ctor();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {
        // Ignore autoplay restriction errors
      });
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockSoundEngine(): boolean {
  const ctx = ensureAudioContext();
  return ctx !== null;
}

export function preemptActiveSounds(): void {
  const ctx = sharedAudioCtx;
  if (!ctx || activeVoices.size === 0) return;

  const now = ctx.currentTime;
  for (const voice of Array.from(activeVoices)) {
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.015);
      for (const osc of voice.oscillators) {
        try {
          osc.stop(now + 0.02);
        } catch {
          // Already stopped
        }
      }
    } catch {
      // Ignore AudioParam edge errors
    }
    activeVoices.delete(voice);
  }
}

interface ToneStep {
  freq: number;
  endFreq?: number;
  offsetSec: number;
  durationSec: number;
  type: OscillatorType;
  peakGain: number;
}

const CUE_RECIPES: Record<SoundCueEvent, ToneStep[]> = {
  tap: [
    { freq: 660, endFreq: 880, offsetSec: 0, durationSec: 0.028, type: 'sine', peakGain: 0.038 },
  ],
  confirm: [
    { freq: 523.25, offsetSec: 0, durationSec: 0.06, type: 'sine', peakGain: 0.055 },
    { freq: 783.99, offsetSec: 0.05, durationSec: 0.08, type: 'sine', peakGain: 0.06 },
  ],
  fill: [
    { freq: 587.33, offsetSec: 0, durationSec: 0.065, type: 'triangle', peakGain: 0.055 },
    { freq: 880, offsetSec: 0.055, durationSec: 0.095, type: 'sine', peakGain: 0.065 },
  ],
  warning: [
    { freq: 440, offsetSec: 0, durationSec: 0.055, type: 'triangle', peakGain: 0.058 },
    { freq: 440, offsetSec: 0.08, durationSec: 0.06, type: 'triangle', peakGain: 0.058 },
  ],
  error: [
    { freq: 330, offsetSec: 0, durationSec: 0.08, type: 'triangle', peakGain: 0.075 },
    { freq: 261.63, offsetSec: 0.09, durationSec: 0.09, type: 'triangle', peakGain: 0.08 },
  ],
  emergency: [
    { freq: 330, offsetSec: 0, durationSec: 0.085, type: 'triangle', peakGain: 0.08 },
    { freq: 261.63, offsetSec: 0.095, durationSec: 0.095, type: 'triangle', peakGain: 0.08 },
  ],
};

export function playSoundCue(event: SoundCueEvent, options?: { preempt?: boolean }): boolean {
  const ctx = ensureAudioContext();
  if (!ctx) return false;

  if (options?.preempt) {
    preemptActiveSounds();
  }

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, now);
    masterGain.connect(ctx.destination);

    const steps = CUE_RECIPES[event];
    const oscillators: OscillatorNode[] = [];
    let maxEnd = now;

    for (const step of steps) {
      const start = now + step.offsetSec;
      const end = start + step.durationSec;
      if (end > maxEnd) maxEnd = end;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = step.type;
      osc.frequency.setValueAtTime(step.freq, start);
      if (step.endFreq && step.endFreq !== step.freq) {
        osc.frequency.exponentialRampToValueAtTime(step.endFreq, end);
      }

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(step.peakGain, start + Math.min(0.008, step.durationSec * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(env);
      env.connect(masterGain);

      osc.start(start);
      osc.stop(end + 0.005);
      oscillators.push(osc);
    }

    const voice: ActiveVoice = { gain: masterGain, oscillators };
    activeVoices.add(voice);

    const lastOsc = oscillators[oscillators.length - 1];
    if (lastOsc) {
      lastOsc.onended = () => {
        activeVoices.delete(voice);
        try {
          masterGain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
    }

    return true;
  } catch {
    return false;
  }
}

export function resetSoundEngineForTests(): void {
  activeVoices.clear();
  sharedAudioCtx = null;
}
