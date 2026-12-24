import { useEffect, useRef, useState } from 'react';
import { triggerFeedback } from '@/core/feedback/feedback';
import {
  computePullDistance,
  PTR_DEADZONE_PX,
  PTR_MAX_PULL_PX,
  PTR_MAX_REFRESH_MS,
  PTR_MIN_REFRESH_MS,
  PTR_REFRESHING_HOLD_PX,
  PTR_THRESHOLD_PX,
} from './pullToRefresh';

export type PullToRefreshPhase = 'idle' | 'pulling' | 'ready' | 'refreshing';

export interface UsePullToRefreshOptions {
  enabled: boolean;
  onRefresh: () => Promise<void>;
  minRefreshMs?: number;
  maxRefreshMs?: number;
}

export interface UsePullToRefreshState {
  phase: PullToRefreshPhase;
  pullDistance: number;
  progress: number;
}

type GestureSource = 'touch' | 'mouse' | null;

const IGNORED_TARGET_SELECTOR =
  'canvas, input, textarea, select, [contenteditable="true"], [data-ptr-ignore], [role="dialog"]';

function isDocumentAtTop(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const scrollY = window.scrollY ?? window.pageYOffset ?? 0;
  const docTop = document.documentElement?.scrollTop ?? 0;
  const bodyTop = document.body?.scrollTop ?? 0;
  return scrollY <= 0 && docTop <= 0 && bodyTop <= 0;
}

function isModalOpen(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.body.style.overflow === 'hidden') return true;
  return document.querySelector('[role="dialog"]') !== null;
}

function isIgnoredTouchTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(IGNORED_TARGET_SELECTOR) !== null;
}

function hasScrolledAncestor(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || typeof document === 'undefined') return false;
  let current: Element | null = target;
  while (current && current !== document.body && current !== document.documentElement) {
    if (current.scrollTop > 0) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function usePullToRefresh({
  enabled,
  onRefresh,
  minRefreshMs = PTR_MIN_REFRESH_MS,
  maxRefreshMs = PTR_MAX_REFRESH_MS,
}: UsePullToRefreshOptions): UsePullToRefreshState {
  const [phase, setPhase] = useState<PullToRefreshPhase>('idle');
  const [pullDistance, setPullDistance] = useState(0);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const phaseRef = useRef<PullToRefreshPhase>(phase);
  phaseRef.current = phase;

  const activeSourceRef = useRef<GestureSource>(null);
  const lockedRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const readyNotifiedRef = useRef(false);
  const isRefreshingRef = useRef(false);
  const unmountedRef = useRef(false);
  const prevUserSelectRef = useRef<string | null>(null);
  const suppressClickUntilRef = useRef(0);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    const restoreUserSelect = () => {
      if (prevUserSelectRef.current !== null && typeof document !== 'undefined') {
        document.body.style.userSelect = prevUserSelectRef.current;
        prevUserSelectRef.current = null;
      }
    };

    const cancelDrag = () => {
      activeSourceRef.current = null;
      lockedRef.current = false;
      readyNotifiedRef.current = false;
      restoreUserSelect();
      if (!isRefreshingRef.current) {
        phaseRef.current = 'idle';
        setPhase('idle');
        setPullDistance(0);
      }
    };

    if (!enabled) {
      cancelDrag();
      return;
    }

    const canStartAtTarget = (target: EventTarget | null): boolean => {
      if (isRefreshingRef.current) return false;
      if (!isDocumentAtTop()) return false;
      if (isModalOpen()) return false;
      if (isIgnoredTouchTarget(target)) return false;
      if (hasScrolledAncestor(target)) return false;
      return true;
    };

    const beginDrag = (source: Exclude<GestureSource, null>, clientX: number, clientY: number) => {
      startXRef.current = clientX;
      startYRef.current = clientY;
      activeSourceRef.current = source;
      lockedRef.current = false;
      readyNotifiedRef.current = false;
    };

    const updateDrag = (
      source: Exclude<GestureSource, null>,
      clientX: number,
      clientY: number,
      event: Event,
    ) => {
      if (activeSourceRef.current !== source || isRefreshingRef.current) return;

      const dx = clientX - startXRef.current;
      const dy = clientY - startYRef.current;

      if (!lockedRef.current) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > PTR_DEADZONE_PX) {
          cancelDrag();
          return;
        }
        if (dy < -PTR_DEADZONE_PX) {
          cancelDrag();
          return;
        }
        if (dy <= PTR_DEADZONE_PX) {
          return;
        }
        if (!isDocumentAtTop()) {
          cancelDrag();
          return;
        }
        lockedRef.current = true;
        if (source === 'mouse' && typeof document !== 'undefined') {
          prevUserSelectRef.current = document.body.style.userSelect;
          document.body.style.userSelect = 'none';
          window.getSelection?.()?.removeAllRanges();
        }
      }

      if (event.cancelable) {
        event.preventDefault();
      }

      const effectiveDy = dy - PTR_DEADZONE_PX;
      if (effectiveDy <= 0) {
        readyNotifiedRef.current = false;
        phaseRef.current = 'pulling';
        setPullDistance(0);
        setPhase('pulling');
        return;
      }

      const nextDistance = computePullDistance(effectiveDy, PTR_MAX_PULL_PX);
      const nextPhase: PullToRefreshPhase =
        nextDistance >= PTR_THRESHOLD_PX ? 'ready' : 'pulling';

      if (nextPhase === 'ready' && !readyNotifiedRef.current) {
        readyNotifiedRef.current = true;
        triggerFeedback('tap');
      } else if (nextPhase === 'pulling' && readyNotifiedRef.current) {
        readyNotifiedRef.current = false;
      }

      phaseRef.current = nextPhase;
      setPullDistance(nextDistance);
      setPhase(nextPhase);
    };

    const finishDrag = (source: Exclude<GestureSource, null>, allowTrigger: boolean) => {
      if (activeSourceRef.current !== source) return;
      const wasLocked = lockedRef.current;
      const shouldTrigger =
        allowTrigger &&
        wasLocked &&
        phaseRef.current === 'ready' &&
        !isRefreshingRef.current;

      activeSourceRef.current = null;
      lockedRef.current = false;
      readyNotifiedRef.current = false;
      restoreUserSelect();

      if (source === 'mouse' && wasLocked) {
        suppressClickUntilRef.current = Date.now() + 250;
      }

      if (!shouldTrigger) {
        if (!isRefreshingRef.current) {
          phaseRef.current = 'idle';
          setPhase('idle');
          setPullDistance(0);
        }
        return;
      }

      isRefreshingRef.current = true;
      phaseRef.current = 'refreshing';
      setPhase('refreshing');
      setPullDistance(PTR_REFRESHING_HOLD_PX);
      triggerFeedback('confirm');

      let refreshPromise: Promise<void>;
      try {
        refreshPromise = Promise.resolve(onRefreshRef.current());
      } catch (err) {
        refreshPromise = Promise.reject(err);
      }

      const refreshWork = Promise.allSettled([refreshPromise, sleep(minRefreshMs)]);

      void Promise.race([refreshWork, sleep(maxRefreshMs)]).finally(() => {
        isRefreshingRef.current = false;
        if (!unmountedRef.current) {
          phaseRef.current = 'idle';
          setPhase('idle');
          setPullDistance(0);
        }
      });
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (!event.touches || event.touches.length !== 1) return;
      if (!canStartAtTarget(event.target)) return;
      const touch = event.touches[0];
      beginDrag('touch', touch.clientX, touch.clientY);
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (activeSourceRef.current !== 'touch') return;
      if (!event.touches || event.touches.length !== 1) {
        cancelDrag();
        return;
      }
      const touch = event.touches[0];
      updateDrag('touch', touch.clientX, touch.clientY, event);
    };

    const handleTouchEnd = (event: TouchEvent) => {
      finishDrag('touch', event.type === 'touchend');
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (!canStartAtTarget(event.target)) return;
      beginDrag('mouse', event.clientX, event.clientY);
    };

    const handleMouseMove = (event: MouseEvent) => {
      if (activeSourceRef.current !== 'mouse') return;
      if (typeof event.buttons === 'number' && (event.buttons & 1) === 0) {
        finishDrag('mouse', false);
        return;
      }
      updateDrag('mouse', event.clientX, event.clientY, event);
    };

    const handleMouseUp = () => {
      finishDrag('mouse', true);
    };

    const handleWindowBlur = () => {
      if (activeSourceRef.current === 'mouse') {
        finishDrag('mouse', false);
      }
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (Date.now() <= suppressClickUntilRef.current) {
        suppressClickUntilRef.current = 0;
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('click', handleClickCapture, true);

    return () => {
      restoreUserSelect();
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('click', handleClickCapture, true);
    };
  }, [enabled, minRefreshMs, maxRefreshMs]);

  const progress = Math.min(1, Math.max(0, pullDistance / PTR_THRESHOLD_PX));

  return { phase, pullDistance, progress };
}
