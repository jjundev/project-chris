import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { readGlobalWatchlistWithMigration } from '@/core/storage/storageKeys';
import {
  getStepsForChapter,
  isChapterAccessibleForRole,
  resolveRootTabChapterForPath,
  resolveSpecialistChapterForPath,
  TUTORIAL_CHAPTERS,
} from './tourScripts';
import {
  markChapterCompletedInState,
  markChapterDismissedInState,
  readHelperTourState,
  resetDeepScreenGuidesInState,
  resetHelperTourState,
  writeHelperTourState,
} from './tourStorage';
import type {
  HelperTourContextValue,
  HelperTourStorageState,
  StartChapterOptions,
  TutorialChapterId,
} from './types';

const HelperTourContext = createContext<HelperTourContextValue | null>(null);

export const DEFAULT_AUTO_LAUNCH_DELAY_MS = 450;

function hasExternalDialogOpen(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.querySelector(
      '[role="dialog"]:not([data-helper-tour="true"]), [role="alertdialog"]',
    ) !== null
  );
}

function isPullToRefreshBusy(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.querySelector(
      '[data-ptr-phase="pulling"], [data-ptr-phase="ready"], [data-ptr-phase="refreshing"]',
    ) !== null
  );
}

function getPreferredSymbol(): string {
  const watchlist = readGlobalWatchlistWithMigration();
  const preferred = watchlist.find((s) => typeof s === 'string' && s.trim().length > 0);
  return preferred ?? 'BTCUSDT';
}

function resolveChapterEntryPath(
  chapter: TutorialChapterId,
  override?: string,
): string {
  if (override) return override;
  if (chapter === 'symbol-detail') {
    return `/markets/${encodeURIComponent(getPreferredSymbol())}`;
  }
  if (chapter === 'symbol-strategy') {
    return `/markets/${encodeURIComponent(getPreferredSymbol())}?tab=strategy`;
  }
  if (chapter === 'symbol-fills') {
    return `/markets/${encodeURIComponent(getPreferredSymbol())}?tab=fills`;
  }
  if (chapter === 'orderbook') {
    return `/markets/${encodeURIComponent(getPreferredSymbol())}/orderbook`;
  }
  return TUTORIAL_CHAPTERS[chapter].entryRoute;
}

export interface HelperTourProviderProps {
  children: React.ReactNode;
  /** Delay before auto-opening first-visit guides so page transitions settle cleanly. */
  autoLaunchDelayMs?: number;
}

export function HelperTourProvider({
  children,
  autoLaunchDelayMs = DEFAULT_AUTO_LAUNCH_DELAY_MS,
}: HelperTourProviderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { status, session } = useAuth();
  const { isScopeReady, isScopeSheetOpen } = useScope();

  const role = session?.role ?? null;
  const [storageState, setStorageState] = useState<HelperTourStorageState>(() =>
    readHelperTourState(),
  );
  const [activeChapter, setActiveChapter] = useState<TutorialChapterId | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  // Prevents immediate re-popup in the same session after yielding to an external dialog
  const sessionAutoTriggeredRef = useRef<Set<TutorialChapterId>>(new Set());
  // Tracks an in-flight navigateToEntry transition so the mismatch guard waits for arrival
  const pendingEntryChapterRef = useRef<TutorialChapterId | null>(null);

  const persistState = useCallback(
    (updater: (prev: HelperTourStorageState) => HelperTourStorageState) => {
      setStorageState((prev) => writeHelperTourState(updater(prev)));
    },
    [],
  );

  const activeSteps = useMemo(
    () => (activeChapter ? getStepsForChapter(activeChapter, role) : []),
    [activeChapter, role],
  );

  const currentStep =
    activeChapter && activeStepIndex >= 0 && activeStepIndex < activeSteps.length
      ? activeSteps[activeStepIndex]
      : null;

  const isActive = activeChapter !== null && currentStep !== null;

  const closeOverlayOnly = useCallback(() => {
    pendingEntryChapterRef.current = null;
    setActiveChapter(null);
    setActiveStepIndex(0);
  }, []);

  const startChapter = useCallback(
    (chapter: TutorialChapterId, options?: StartChapterOptions) => {
      if (!isChapterAccessibleForRole(chapter, role)) return;
      const steps = getStepsForChapter(chapter, role);
      if (steps.length === 0) return;

      const startIdx =
        chapter === 'core' && options?.skipWelcome && steps.length > 1 ? 1 : 0;

      sessionAutoTriggeredRef.current.add(chapter);

      if (options?.navigateToEntry) {
        const entryPath = resolveChapterEntryPath(chapter, options.entryPathOverride);
        const currentFullPath = `${location.pathname}${location.search}`;
        if (currentFullPath !== entryPath) {
          pendingEntryChapterRef.current = chapter;
          navigate(entryPath);
        } else {
          pendingEntryChapterRef.current = null;
        }
      } else {
        pendingEntryChapterRef.current = null;
      }

      setActiveChapter(chapter);
      setActiveStepIndex(startIdx);
    },
    [role, location.pathname, location.search, navigate],
  );

  const completeTour = useCallback(() => {
    if (!activeChapter) return;
    const finishedChapter = activeChapter;
    triggerFeedback('confirm');
    persistState((prev) => markChapterCompletedInState(prev, finishedChapter));
    closeOverlayOnly();
  }, [activeChapter, persistState, closeOverlayOnly]);

  const skipTour = useCallback(() => {
    if (!activeChapter) return;
    const skippedChapter = activeChapter;
    triggerFeedback('tap');
    persistState((prev) => markChapterDismissedInState(prev, skippedChapter));
    closeOverlayOnly();
  }, [activeChapter, persistState, closeOverlayOnly]);

  const nextStep = useCallback(() => {
    if (!activeChapter || !currentStep) return;

    const nextIdx = activeStepIndex + 1;
    if (nextIdx >= activeSteps.length) {
      completeTour();
      return;
    }

    triggerFeedback('tap');

    // Click-through step: clicking "다음" programmatically navigates as fallback
    if (
      currentStep.interaction === 'click-through' &&
      currentStep.advanceOnRoute &&
      location.pathname !== currentStep.advanceOnRoute
    ) {
      navigate(currentStep.advanceOnRoute);
      setActiveStepIndex(nextIdx);
      return;
    }

    const nextStepItem = activeSteps[nextIdx];
    if (
      nextStepItem &&
      nextStepItem.route &&
      !nextStepItem.route.endsWith('/') &&
      location.pathname !== nextStepItem.route
    ) {
      navigate(nextStepItem.route);
    }

    setActiveStepIndex(nextIdx);
  }, [
    activeChapter,
    currentStep,
    activeStepIndex,
    activeSteps,
    completeTour,
    location.pathname,
    navigate,
  ]);

  const prevStep = useCallback(() => {
    if (!activeChapter || activeStepIndex <= 0) return;

    const prevIdx = activeStepIndex - 1;
    const prevStepItem = activeSteps[prevIdx];
    if (!prevStepItem) return;

    triggerFeedback('tap');

    if (
      prevStepItem.route &&
      !prevStepItem.route.endsWith('/') &&
      location.pathname !== prevStepItem.route
    ) {
      navigate(prevStepItem.route);
    }

    setActiveStepIndex(prevIdx);
  }, [activeChapter, activeStepIndex, activeSteps, location.pathname, navigate]);

  const setScreenGuidesEnabled = useCallback(
    (enabled: boolean) => {
      persistState((prev) => ({
        ...prev,
        screenGuidesEnabled: enabled,
      }));
    },
    [persistState],
  );

  const resetAllGuides = useCallback(() => {
    sessionAutoTriggeredRef.current.clear();
    persistState((prev) => resetHelperTourState(prev));
  }, [persistState]);

  const resetDeepScreenGuides = useCallback(() => {
    for (const id of Array.from(sessionAutoTriggeredRef.current)) {
      if (id !== 'core') {
        sessionAutoTriggeredRef.current.delete(id);
      }
    }
    persistState((prev) => resetDeepScreenGuidesInState(prev));
  }, [persistState]);

  const canStartChapter = useCallback(
    (chapter: TutorialChapterId) => isChapterAccessibleForRole(chapter, role),
    [role],
  );

  // 1. Auto-advance click-through steps when the user clicks the real navigation tab
  useEffect(() => {
    if (!isActive || !currentStep) return;
    if (
      currentStep.interaction === 'click-through' &&
      currentStep.advanceOnRoute &&
      location.pathname === currentStep.advanceOnRoute
    ) {
      const nextIdx = activeStepIndex + 1;
      if (nextIdx < activeSteps.length) {
        setActiveStepIndex(nextIdx);
      } else {
        completeTour();
      }
    }
  }, [
    isActive,
    currentStep,
    location.pathname,
    activeStepIndex,
    activeSteps.length,
    completeTour,
  ]);

  // 2. Yield/close immediately if ScopeSheet or any external Dialog / BottomSheet mounts
  useEffect(() => {
    if (!isActive) return;

    if (isScopeSheetOpen || hasExternalDialogOpen()) {
      closeOverlayOnly();
      return;
    }

    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const observer = new MutationObserver(() => {
      if (hasExternalDialogOpen()) {
        closeOverlayOnly();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role'],
    });

    return () => observer.disconnect();
  }, [isActive, isScopeSheetOpen, closeOverlayOnly]);

  // 2.5 Close a screen-scoped overlay if the route or ?tab= query leaves its chapter
  useEffect(() => {
    if (!isActive || !activeChapter || activeChapter === 'core') {
      pendingEntryChapterRef.current = null;
      return;
    }

    const matched =
      resolveSpecialistChapterForPath(location.pathname, location.search) ??
      resolveRootTabChapterForPath(location.pathname);
    if (matched === activeChapter) {
      pendingEntryChapterRef.current = null;
      return;
    }

    if (pendingEntryChapterRef.current === activeChapter) {
      return;
    }

    closeOverlayOnly();
  }, [isActive, activeChapter, location.pathname, location.search, closeOverlayOnly]);

  // 3. First-visit auto-launch for core tour (/home) & deep-screen chapters
  useEffect(() => {
    if (status !== 'authenticated' || !isScopeReady) return;
    if (isActive || isScopeSheetOpen) return;

    let candidateChapter: TutorialChapterId | null = null;

    if (
      location.pathname === '/home' &&
      !storageState.coreCompleted &&
      !storageState.coreDismissed &&
      !sessionAutoTriggeredRef.current.has('core')
    ) {
      candidateChapter = 'core';
    } else if (
      storageState.screenGuidesEnabled &&
      (storageState.coreCompleted || storageState.coreDismissed)
    ) {
      const specialist = resolveSpecialistChapterForPath(
        location.pathname,
        location.search,
      );
      const isDeepLinkedStrategySheet =
        specialist === 'strategy' && location.search.includes('symbol=');
      if (
        specialist &&
        isChapterAccessibleForRole(specialist, role) &&
        !isDeepLinkedStrategySheet &&
        !storageState.completedChapters[specialist] &&
        !sessionAutoTriggeredRef.current.has(specialist)
      ) {
        candidateChapter = specialist;
      }
    }

    if (!candidateChapter) return;
    const chapterToLaunch = candidateChapter;

    const timerId = window.setTimeout(() => {
      if (hasExternalDialogOpen() || isPullToRefreshBusy()) return;
      sessionAutoTriggeredRef.current.add(chapterToLaunch);
      setActiveChapter(chapterToLaunch);
      setActiveStepIndex(0);
    }, autoLaunchDelayMs);

    return () => window.clearTimeout(timerId);
  }, [
    status,
    role,
    isScopeReady,
    isActive,
    isScopeSheetOpen,
    location.pathname,
    location.search,
    storageState.coreCompleted,
    storageState.coreDismissed,
    storageState.screenGuidesEnabled,
    storageState.completedChapters,
    autoLaunchDelayMs,
  ]);

  const value = useMemo<HelperTourContextValue>(
    () => ({
      isActive,
      activeChapter,
      activeStepIndex,
      activeSteps,
      currentStep,
      storageState,
      startChapter,
      nextStep,
      prevStep,
      skipTour,
      completeTour,
      setScreenGuidesEnabled,
      resetAllGuides,
      resetDeepScreenGuides,
      canStartChapter,
    }),
    [
      isActive,
      activeChapter,
      activeStepIndex,
      activeSteps,
      currentStep,
      storageState,
      startChapter,
      nextStep,
      prevStep,
      skipTour,
      completeTour,
      setScreenGuidesEnabled,
      resetAllGuides,
      resetDeepScreenGuides,
      canStartChapter,
    ],
  );

  return (
    <HelperTourContext.Provider value={value}>{children}</HelperTourContext.Provider>
  );
}

export function useOptionalHelperTour(): HelperTourContextValue | null {
  return useContext(HelperTourContext);
}

export function useHelperTour(): HelperTourContextValue {
  const ctx = useContext(HelperTourContext);
  if (!ctx) {
    throw new Error('useHelperTour must be used within HelperTourProvider');
  }
  return ctx;
}
