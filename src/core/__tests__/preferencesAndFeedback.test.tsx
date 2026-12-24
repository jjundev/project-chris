import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  clearAccountScopedStorage,
  STORAGE_KEYS,
} from '@/core/storage/storageKeys';
import {
  UserPreferencesProvider,
  useUserPreferences,
} from '@/core/preferences/UserPreferencesContext';
import {
  resetFeedbackArbiterForTests,
  syncFeedbackPreferences,
  triggerFeedback,
  VISUAL_PULSE_EVENT,
} from '@/core/feedback/feedback';
import { resetSoundEngineForTests } from '@/core/feedback/soundEngine';

function PreferencesProbe() {
  const {
    prefs,
    prefersReducedMotion,
    effectiveNumberMotion,
    setPreference,
    resetPreferences,
  } = useUserPreferences();

  return (
    <div>
      <span data-testid="chart-helper">{String(prefs.chartHelperEnabled)}</span>
      <span data-testid="live-motion">{String(prefs.liveNumberMotionEnabled)}</span>
      <span data-testid="sound-enabled">{String(prefs.soundEnabled)}</span>
      <span data-testid="haptics-enabled">{String(prefs.hapticsEnabled)}</span>
      <span data-testid="reduced-motion">{String(prefersReducedMotion)}</span>
      <span data-testid="effective-motion">{String(effectiveNumberMotion)}</span>
      <button type="button" onClick={() => setPreference('chartHelperEnabled', false)}>
        disable-helper
      </button>
      <button type="button" onClick={() => setPreference('soundEnabled', true)}>
        enable-sound
      </button>
      <button type="button" onClick={() => resetPreferences()}>
        reset-prefs
      </button>
    </div>
  );
}

describe('UserPreferencesContext & feedback arbiter (Phase 3)', () => {
  const originalMatchMedia = window.matchMedia;
  const originalVibrate = navigator.vibrate;

  beforeEach(() => {
    window.localStorage.clear();
    resetFeedbackArbiterForTests();
    resetSoundEngineForTests();
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: originalVibrate,
    });
    vi.restoreAllMocks();
  });

  it('persists preferences to zr_ui_preferences_v1 and survives clearAccountScopedStorage()', () => {
    render(
      <UserPreferencesProvider>
        <PreferencesProbe />
      </UserPreferencesProvider>,
    );

    expect(screen.getByTestId('chart-helper')).toHaveTextContent('true');
    expect(screen.getByTestId('sound-enabled')).toHaveTextContent('false');
    expect(screen.getByTestId('haptics-enabled')).toHaveTextContent('true');

    fireEvent.click(screen.getByText('disable-helper'));
    fireEvent.click(screen.getByText('enable-sound'));

    expect(screen.getByTestId('chart-helper')).toHaveTextContent('false');
    expect(screen.getByTestId('sound-enabled')).toHaveTextContent('true');

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.UI_PREFERENCES) ?? '{}',
    ) as Record<string, boolean>;
    expect(stored.chartHelperEnabled).toBe(false);
    expect(stored.soundEnabled).toBe(true);

    // Account-scoped storage cleanup must preserve UI preferences
    window.localStorage.setItem(STORAGE_KEYS.basePrincipal('acc-1'), '1000');
    clearAccountScopedStorage();
    expect(window.localStorage.getItem(STORAGE_KEYS.basePrincipal('acc-1'))).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.UI_PREFERENCES)).not.toBeNull();
  });

  it('disables effectiveNumberMotion when OS prefers-reduced-motion: reduce is active', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(
      <UserPreferencesProvider>
        <PreferencesProbe />
      </UserPreferencesProvider>,
    );

    expect(screen.getByTestId('live-motion')).toHaveTextContent('true');
    expect(screen.getByTestId('reduced-motion')).toHaveTextContent('true');
    expect(screen.getByTestId('effective-motion')).toHaveTextContent('false');
  });

  it('enforces priority preemption (P0 > P1 > P2) and 250ms cooldown on P2 tap cues', () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: vibrateMock,
    });

    syncFeedbackPreferences({
      soundEnabled: false,
      hapticsEnabled: true,
      prefersReducedMotion: false,
      hapticsSupported: true,
    });

    // P1 confirm plays at t=1000
    const r1 = triggerFeedback('confirm', { nowMs: 1000 });
    expect(r1.dropped).toBe(false);
    expect(r1.vibrated).toBe(true);
    expect(vibrateMock).toHaveBeenLastCalledWith([14]);

    // P2 tap within 250ms is dropped
    const r2 = triggerFeedback('tap', { nowMs: 1120 });
    expect(r2.dropped).toBe(true);
    expect(r2.vibrated).toBe(false);

    // P0 emergency inside cooldown still preempts immediately (cancels vibrate with 0 first)
    const r3 = triggerFeedback('emergency', { nowMs: 1150 });
    expect(r3.dropped).toBe(false);
    expect(r3.priority).toBe(0);
    expect(vibrateMock).toHaveBeenCalledWith(0);
    expect(vibrateMock).toHaveBeenLastCalledWith([35, 50, 35]);

    // P2 tap after >= 250ms cooldown passes
    const r4 = triggerFeedback('tap', { nowMs: 1450 });
    expect(r4.dropped).toBe(false);
    expect(vibrateMock).toHaveBeenLastCalledWith([8]);
  });

  it('falls back safely without navigator.vibrate and emits visual pulse on P0 (iOS fallback)', () => {
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const pulseSpy = vi.fn();
    window.addEventListener(VISUAL_PULSE_EVENT, pulseSpy);

    syncFeedbackPreferences({
      soundEnabled: true, // AudioContext is missing in JSDOM -> must not throw
      hapticsEnabled: true,
      prefersReducedMotion: false,
      hapticsSupported: false,
    });

    const res = triggerFeedback('error', { nowMs: 2000 });
    expect(res.vibrated).toBe(false);
    expect(res.visualPulse).toBe(true);
    expect(pulseSpy).toHaveBeenCalledTimes(1);

    // Suppressed when prefersReducedMotion is true
    syncFeedbackPreferences({
      soundEnabled: false,
      hapticsEnabled: true,
      prefersReducedMotion: true,
      hapticsSupported: false,
    });
    const resReduced = triggerFeedback('emergency', { nowMs: 3000 });
    expect(resReduced.visualPulse).toBe(false);
    expect(pulseSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener(VISUAL_PULSE_EVENT, pulseSpy);
  });
});
