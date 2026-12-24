import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  computeOverlayThumbMetrics,
  computeScrollTopFromTrackOffset,
  measureNativeScrollbarWidth,
  OVERLAY_TRACK_INSET_PX,
} from '@/app/scrollbarMetrics';

const AUTO_HIDE_DELAY_MS = 900;

export interface OverlayScrollbarProps {
  /** Test seam for injecting a deterministic native scrollbar width measurement. */
  measureScrollbarWidth?: () => number;
}

function getDocumentScrollMetrics() {
  const docEl = document.documentElement;
  const scrollTop = window.scrollY ?? docEl.scrollTop ?? 0;
  const clientHeight = window.innerHeight || docEl.clientHeight || 0;
  const scrollHeight = Math.max(
    docEl.scrollHeight,
    document.body?.scrollHeight ?? 0,
  );
  const trackHeight = Math.max(0, clientHeight - OVERLAY_TRACK_INSET_PX * 2);
  return { scrollTop, scrollHeight, clientHeight, trackHeight };
}

export function OverlayScrollbar({
  measureScrollbarWidth = measureNativeScrollbarWidth,
}: OverlayScrollbarProps) {
  const [enabled, setEnabled] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [bodyLocked, setBodyLocked] = useState(false);
  const [visible, setVisible] = useState(false);
  const [dragging, setDragging] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientY: number;
    startThumbTop: number;
    thumbHeight: number;
    trackHeight: number;
    maxScrollTop: number;
    prevUserSelect: string;
  } | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (hoveredRef.current || draggingRef.current) return;
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!hoveredRef.current && !draggingRef.current) {
        setVisible(false);
      }
    }, AUTO_HIDE_DELAY_MS);
  }, [clearHideTimer]);

  const endDrag = useCallback(() => {
    const state = dragStateRef.current;
    if (!state) return;
    dragStateRef.current = null;
    draggingRef.current = false;
    setDragging(false);
    if (typeof document !== 'undefined' && document.body) {
      document.body.style.userSelect = state.prevUserSelect;
    }
    scheduleHide();
  }, [scheduleHide]);

  const syncThumb = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const { scrollTop, scrollHeight, clientHeight, trackHeight } =
      getDocumentScrollMetrics();
    const metrics = computeOverlayThumbMetrics({
      scrollTop,
      scrollHeight,
      clientHeight,
      trackHeight,
    });

    setHasOverflow(metrics.visible);

    const thumb = thumbRef.current;
    if (thumb && metrics.visible) {
      thumb.style.height = `${metrics.height}px`;
      thumb.style.transform = `translate3d(0, ${OVERLAY_TRACK_INSET_PX + metrics.top}px, 0)`;
    }
  }, []);

  const scheduleSyncThumb = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      syncThumb();
    });
  }, [syncThumb]);

  // 1. Detect classic scrollbar width (`sbw > 0`) and toggle html[data-custom-scrollbar]
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const evaluate = () => {
      const sbw = measureScrollbarWidth();
      const shouldEnable = sbw > 0;
      setEnabled(shouldEnable);
      if (shouldEnable) {
        document.documentElement.dataset.customScrollbar = 'true';
      } else {
        delete document.documentElement.dataset.customScrollbar;
      }
    };

    evaluate();

    window.addEventListener('resize', evaluate);
    const finePointerMedia =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: fine)')
        : null;
    finePointerMedia?.addEventListener?.('change', evaluate);

    return () => {
      window.removeEventListener('resize', evaluate);
      finePointerMedia?.removeEventListener?.('change', evaluate);
      delete document.documentElement.dataset.customScrollbar;
    };
  }, [measureScrollbarWidth]);

  // 2. Track document.body.style.overflow === 'hidden' (BottomSheet / Dialog scroll lock)
  useEffect(() => {
    if (!enabled || typeof document === 'undefined' || !document.body) return;

    const checkBodyLock = () => {
      const locked = document.body.style.overflow === 'hidden';
      setBodyLocked(locked);
      if (locked) {
        clearHideTimer();
        setVisible(false);
        endDrag();
      }
    };

    checkBodyLock();

    if (typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver(checkBodyLock);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
    });

    return () => observer.disconnect();
  }, [enabled, clearHideTimer, endDrag]);

  // 3. Subscribe to scroll, resize, and document height changes when active
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    syncThumb();

    const onScroll = () => {
      scheduleSyncThumb();
      if (document.body?.style.overflow === 'hidden') return;
      setVisible(true);
      scheduleHide();
    };

    const onResize = () => {
      scheduleSyncThumb();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        scheduleSyncThumb();
      });
      resizeObserver.observe(document.documentElement);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      clearHideTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      endDrag();
    };
  }, [enabled, syncThumb, scheduleSyncThumb, scheduleHide, clearHideTimer, endDrag]);

  // Re-apply thumb inline geometry right after the thumb mounts
  useEffect(() => {
    if (enabled && hasOverflow && !bodyLocked) {
      syncThumb();
    }
  }, [enabled, hasOverflow, bodyLocked, syncThumb]);

  const handleTrackPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (typeof event.button === 'number' && event.button !== 0) return;
      const { scrollTop, scrollHeight, clientHeight, trackHeight } =
        getDocumentScrollMetrics();
      const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
      if (maxScrollTop <= 1 || trackHeight <= 0) return;

      const metrics = computeOverlayThumbMetrics({
        scrollTop,
        scrollHeight,
        clientHeight,
        trackHeight,
      });
      if (!metrics.visible) return;

      event.preventDefault();

      const isThumbTarget =
        thumbRef.current !== null &&
        (event.target === thumbRef.current ||
          thumbRef.current.contains(event.target as Node));

      let startThumbTop = metrics.top;

      if (!isThumbTarget) {
        // Clicking track outside the thumb jumps thumb center to pointer position
        const pointerOffsetInTrack =
          event.clientY - OVERLAY_TRACK_INSET_PX - metrics.height / 2;
        const targetScrollTop = computeScrollTopFromTrackOffset({
          pointerOffsetY: pointerOffsetInTrack,
          trackHeight,
          thumbHeight: metrics.height,
          maxScrollTop,
        });
        window.scrollTo({ top: targetScrollTop, behavior: 'auto' });
        const availableTravel = Math.max(0, trackHeight - metrics.height);
        startThumbTop = Math.min(
          availableTravel,
          Math.max(0, pointerOffsetInTrack),
        );
      }

      const prevUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = 'none';

      dragStateRef.current = {
        pointerId: event.pointerId,
        startClientY: event.clientY,
        startThumbTop,
        thumbHeight: metrics.height,
        trackHeight,
        maxScrollTop,
        prevUserSelect,
      };
      draggingRef.current = true;
      setDragging(true);
      setVisible(true);
      clearHideTimer();

      trackRef.current?.setPointerCapture?.(event.pointerId);
    },
    [clearHideTimer],
  );

  const handleTrackPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state || event.pointerId !== state.pointerId) return;

      const deltaY = event.clientY - state.startClientY;
      const nextThumbTop = state.startThumbTop + deltaY;
      const targetScrollTop = computeScrollTopFromTrackOffset({
        pointerOffsetY: nextThumbTop,
        trackHeight: state.trackHeight,
        thumbHeight: state.thumbHeight,
        maxScrollTop: state.maxScrollTop,
      });

      window.scrollTo({ top: targetScrollTop, behavior: 'auto' });
    },
    [],
  );

  const handleTrackPointerUpOrCancel = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state || event.pointerId !== state.pointerId) return;
      if (trackRef.current?.hasPointerCapture?.(event.pointerId)) {
        trackRef.current.releasePointerCapture(event.pointerId);
      }
      endDrag();
    },
    [endDrag],
  );

  const handleTrackPointerEnter = useCallback(() => {
    hoveredRef.current = true;
    clearHideTimer();
  }, [clearHideTimer]);

  const handleTrackPointerLeave = useCallback(() => {
    hoveredRef.current = false;
    if (!draggingRef.current && visible) {
      scheduleHide();
    }
  }, [scheduleHide, visible]);

  if (!enabled || !hasOverflow || bodyLocked) {
    return null;
  }

  return (
    <div
      ref={trackRef}
      className={[
        'zr-overlay-scrollbar',
        visible ? 'zr-overlay-scrollbar--visible' : '',
        dragging ? 'zr-overlay-scrollbar--dragging' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
      data-overlay-scrollbar="true"
      data-visible={visible ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : 'false'}
      onPointerDown={handleTrackPointerDown}
      onPointerMove={handleTrackPointerMove}
      onPointerUp={handleTrackPointerUpOrCancel}
      onPointerCancel={handleTrackPointerUpOrCancel}
      onPointerEnter={handleTrackPointerEnter}
      onPointerLeave={handleTrackPointerLeave}
    >
      <div ref={thumbRef} className="zr-overlay-scrollbar-thumb" />
    </div>
  );
}
