import { playSoundCue, preemptActiveSounds, unlockSoundEngine } from './soundEngine';

export type FeedbackEvent =
  | 'tap'
  | 'confirm'
  | 'fill'
  | 'warning'
  | 'error'
  | 'emergency';

export type FeedbackPriority = 0 | 1 | 2;

export const VISUAL_PULSE_EVENT = 'zr:visual-pulse';

export interface FeedbackRuntimeConfig {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  prefersReducedMotion: boolean;
  hapticsSupported: boolean;
}

export interface FeedbackResult {
  event: FeedbackEvent;
  priority: FeedbackPriority;
  dropped: boolean;
  playedSound: boolean;
  vibrated: boolean;
  visualPulse: boolean;
}

const HIGH_PRIORITY_COOLDOWN_MS = 250;

const PRIORITY_BY_EVENT: Record<FeedbackEvent, FeedbackPriority> = {
  emergency: 0,
  error: 0,
  confirm: 1,
  fill: 1,
  warning: 1,
  tap: 2,
};

const HAPTIC_PATTERNS: Record<FeedbackEvent, number[]> = {
  tap: [8],
  confirm: [14],
  fill: [12, 40, 16],
  warning: [20, 40, 20],
  error: [35, 50, 35],
  emergency: [35, 50, 35],
};

export function detectHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

let runtimeConfig: FeedbackRuntimeConfig = {
  soundEnabled: false,
  hapticsEnabled: true,
  prefersReducedMotion: false,
  hapticsSupported: detectHapticsSupported(),
};

let lastHighPriorityAtMs = -Infinity;

export function syncFeedbackPreferences(next: FeedbackRuntimeConfig): void {
  runtimeConfig = { ...next };
}

export function getFeedbackPreferencesSnapshot(): FeedbackRuntimeConfig {
  return runtimeConfig;
}

export function getFeedbackPriority(event: FeedbackEvent): FeedbackPriority {
  return PRIORITY_BY_EVENT[event];
}

export function unlockFeedbackAudio(): boolean {
  return unlockSoundEngine();
}

export function triggerFeedback(
  event: FeedbackEvent,
  options?: { forceSound?: boolean; nowMs?: number },
): FeedbackResult {
  const priority = PRIORITY_BY_EVENT[event];
  const nowMs = options?.nowMs ?? Date.now();

  // P2 refractory cooldown: drop tap cues for 250ms after any P0/P1 event
  if (priority === 2 && nowMs - lastHighPriorityAtMs < HIGH_PRIORITY_COOLDOWN_MS) {
    return {
      event,
      priority,
      dropped: true,
      playedSound: false,
      vibrated: false,
      visualPulse: false,
    };
  }

  if (priority <= 1) {
    lastHighPriorityAtMs = nowMs;
  }

  const isPreempt = priority === 0;
  let playedSound = false;
  let vibrated = false;
  let visualPulse = false;

  if (runtimeConfig.soundEnabled || options?.forceSound) {
    playedSound = playSoundCue(event, { preempt: isPreempt });
  } else if (isPreempt) {
    preemptActiveSounds();
  }

  const canVibrate = runtimeConfig.hapticsEnabled && detectHapticsSupported();
  if (canVibrate) {
    try {
      if (isPreempt) {
        navigator.vibrate(0);
      }
      navigator.vibrate(HAPTIC_PATTERNS[event]);
      vibrated = true;
    } catch {
      vibrated = false;
    }
  } else if (
    isPreempt &&
    runtimeConfig.hapticsEnabled &&
    !runtimeConfig.prefersReducedMotion &&
    typeof window !== 'undefined'
  ) {
    // iOS Safari / desktop fallback: subtle visual pulse signal for P0 danger toasts
    try {
      window.dispatchEvent(new CustomEvent(VISUAL_PULSE_EVENT, { detail: { event } }));
      visualPulse = true;
    } catch {
      visualPulse = false;
    }
  }

  return {
    event,
    priority,
    dropped: false,
    playedSound,
    vibrated,
    visualPulse,
  };
}

export function resetFeedbackArbiterForTests(): void {
  lastHighPriorityAtMs = -Infinity;
  runtimeConfig = {
    soundEnabled: false,
    hapticsEnabled: true,
    prefersReducedMotion: false,
    hapticsSupported: detectHapticsSupported(),
  };
}
