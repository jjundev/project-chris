import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from '@/core/storage/storageKeys';
import type { HelperTourStorageState, TutorialChapterId } from './types';

export const DEFAULT_HELPER_TOUR_STATE: HelperTourStorageState = {
  version: 1,
  coreCompleted: false,
  coreDismissed: false,
  screenGuidesEnabled: true,
  completedChapters: {},
};

const VALID_CHAPTERS: readonly TutorialChapterId[] = [
  'core',
  'home-guide',
  'markets-guide',
  'activity-guide',
  'settings-guide',
  'symbol-detail',
  'symbol-strategy',
  'orderbook',
  'symbol-fills',
  'inflection',
  'analytics',
  'health',
  'cycles',
  'fills',
  'positions',
  'orders',
  'income',
  'logs',
  'strategy',
  'accounts',
  'account-new',
  'notifications',
];

function sanitizeStorageState(raw: unknown): HelperTourStorageState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_HELPER_TOUR_STATE, completedChapters: {} };
  }
  const obj = raw as Partial<HelperTourStorageState>;
  if (obj.version !== 1) {
    return { ...DEFAULT_HELPER_TOUR_STATE, completedChapters: {} };
  }

  const completedChapters: Partial<Record<TutorialChapterId, boolean>> = {};
  if (obj.completedChapters && typeof obj.completedChapters === 'object') {
    for (const id of VALID_CHAPTERS) {
      if (obj.completedChapters[id] === true) {
        completedChapters[id] = true;
      }
    }
  }

  return {
    version: 1,
    coreCompleted: obj.coreCompleted === true,
    coreDismissed: obj.coreDismissed === true,
    screenGuidesEnabled:
      typeof obj.screenGuidesEnabled === 'boolean' ? obj.screenGuidesEnabled : true,
    completedChapters,
  };
}

export function readHelperTourState(): HelperTourStorageState {
  const raw = readJsonStorage<unknown>(STORAGE_KEYS.HELPER_TUTORIAL, null);
  return sanitizeStorageState(raw);
}

export function writeHelperTourState(next: HelperTourStorageState): HelperTourStorageState {
  const sanitized = sanitizeStorageState(next);
  writeJsonStorage(STORAGE_KEYS.HELPER_TUTORIAL, sanitized);
  return sanitized;
}

export function markChapterCompletedInState(
  prev: HelperTourStorageState,
  chapter: TutorialChapterId,
): HelperTourStorageState {
  return {
    ...prev,
    coreCompleted: chapter === 'core' ? true : prev.coreCompleted,
    completedChapters: {
      ...prev.completedChapters,
      [chapter]: true,
    },
  };
}

export function markChapterDismissedInState(
  prev: HelperTourStorageState,
  chapter: TutorialChapterId,
): HelperTourStorageState {
  if (chapter === 'core') {
    return {
      ...prev,
      coreDismissed: true,
    };
  }
  return {
    ...prev,
    completedChapters: {
      ...prev.completedChapters,
      [chapter]: true,
    },
  };
}

export function resetHelperTourState(prev: HelperTourStorageState): HelperTourStorageState {
  return {
    ...DEFAULT_HELPER_TOUR_STATE,
    screenGuidesEnabled: prev.screenGuidesEnabled,
    completedChapters: {},
  };
}

export function resetDeepScreenGuidesInState(
  prev: HelperTourStorageState,
): HelperTourStorageState {
  const nextCompleted: Partial<Record<TutorialChapterId, boolean>> = {};
  if (prev.completedChapters.core) {
    nextCompleted.core = true;
  }
  return {
    ...prev,
    completedChapters: nextCompleted,
  };
}
