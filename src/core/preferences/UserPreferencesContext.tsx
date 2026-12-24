import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  STORAGE_KEYS,
  readJsonStorage,
  writeJsonStorage,
} from '@/core/storage/storageKeys';
import {
  detectHapticsSupported,
  syncFeedbackPreferences,
} from '@/core/feedback/feedback';

export interface UserPreferences {
  chartHelperEnabled: boolean;
  liveNumberMotionEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  chartHelperEnabled: true,
  liveNumberMotionEnabled: true,
  soundEnabled: false,
  hapticsEnabled: true,
};

export interface UserPreferencesContextValue {
  prefs: UserPreferences;
  prefersReducedMotion: boolean;
  hapticsSupported: boolean;
  effectiveNumberMotion: boolean;
  setPreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
  resetPreferences: () => void;
}

function readReducedMotionQuery(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function normalizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_PREFERENCES };
  const obj = raw as Partial<Record<keyof UserPreferences, unknown>>;
  return {
    chartHelperEnabled:
      typeof obj.chartHelperEnabled === 'boolean'
        ? obj.chartHelperEnabled
        : DEFAULT_USER_PREFERENCES.chartHelperEnabled,
    liveNumberMotionEnabled:
      typeof obj.liveNumberMotionEnabled === 'boolean'
        ? obj.liveNumberMotionEnabled
        : DEFAULT_USER_PREFERENCES.liveNumberMotionEnabled,
    soundEnabled:
      typeof obj.soundEnabled === 'boolean'
        ? obj.soundEnabled
        : DEFAULT_USER_PREFERENCES.soundEnabled,
    hapticsEnabled:
      typeof obj.hapticsEnabled === 'boolean'
        ? obj.hapticsEnabled
        : DEFAULT_USER_PREFERENCES.hapticsEnabled,
  };
}

function readStoredPreferences(): UserPreferences {
  const stored = readJsonStorage<unknown>(STORAGE_KEYS.UI_PREFERENCES, null);
  return normalizePreferences(stored);
}

const FALLBACK_CONTEXT_VALUE: UserPreferencesContextValue = {
  prefs: DEFAULT_USER_PREFERENCES,
  prefersReducedMotion: false,
  hapticsSupported: false,
  effectiveNumberMotion: true,
  setPreference: () => undefined,
  resetPreferences: () => undefined,
};

const UserPreferencesContext = createContext<UserPreferencesContextValue>(FALLBACK_CONTEXT_VALUE);

export function UserPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UserPreferences>(readStoredPreferences);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(readReducedMotionQuery);
  const hapticsSupported = detectHapticsSupported();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    syncFeedbackPreferences({
      soundEnabled: prefs.soundEnabled,
      hapticsEnabled: prefs.hapticsEnabled,
      prefersReducedMotion,
      hapticsSupported,
    });
  }, [prefs.soundEnabled, prefs.hapticsEnabled, prefersReducedMotion, hapticsSupported]);

  const setPreference = useCallback(
    <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
      setPrefs((prev) => {
        const next: UserPreferences = { ...prev, [key]: value };
        writeJsonStorage(STORAGE_KEYS.UI_PREFERENCES, next);
        syncFeedbackPreferences({
          soundEnabled: next.soundEnabled,
          hapticsEnabled: next.hapticsEnabled,
          prefersReducedMotion,
          hapticsSupported,
        });
        return next;
      });
    },
    [prefersReducedMotion, hapticsSupported],
  );

  const resetPreferences = useCallback(() => {
    const next = { ...DEFAULT_USER_PREFERENCES };
    setPrefs(next);
    writeJsonStorage(STORAGE_KEYS.UI_PREFERENCES, next);
    syncFeedbackPreferences({
      soundEnabled: next.soundEnabled,
      hapticsEnabled: next.hapticsEnabled,
      prefersReducedMotion,
      hapticsSupported,
    });
  }, [prefersReducedMotion, hapticsSupported]);

  const effectiveNumberMotion = prefs.liveNumberMotionEnabled && !prefersReducedMotion;

  const value = useMemo<UserPreferencesContextValue>(
    () => ({
      prefs,
      prefersReducedMotion,
      hapticsSupported,
      effectiveNumberMotion,
      setPreference,
      resetPreferences,
    }),
    [
      prefs,
      prefersReducedMotion,
      hapticsSupported,
      effectiveNumberMotion,
      setPreference,
      resetPreferences,
    ],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferencesContextValue {
  return useContext(UserPreferencesContext);
}
