import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dismissible?: boolean;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SHEET_EXIT_MS = 180;
const SWIPE_DISMISS_DISTANCE_PX = 88;
const SWIPE_DISMISS_VELOCITY_PX_MS = 0.5;
const MOBILE_BREAKPOINT_PX = 768;

function canAnimateSheetExit(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
  footer,
  dismissible = true,
}: BottomSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  // Mobile swipe-down tracking
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }

    if (open) {
      setRendered(true);
      setClosing(false);
      setDragY(0);
      setIsDragging(false);
      return;
    }

    if (!rendered) return;

    if (!canAnimateSheetExit()) {
      setClosing(false);
      setRendered(false);
      setDragY(0);
      setIsDragging(false);
      return;
    }

    setClosing(true);
    exitTimerRef.current = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
      setDragY(0);
      setIsDragging(false);
      exitTimerRef.current = null;
    }, SHEET_EXIT_MS);
  }, [open, rendered]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFirst = () => {
      const el = sheetRef.current;
      if (!el) return;
      const focusables = el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        el.focus();
      }
    };
    const timer = window.setTimeout(focusFirst, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, dismissible, onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!dismissible || !open || closing) return;
    if (typeof window !== 'undefined' && window.innerWidth >= MOBILE_BREAKPOINT_PX) return;
    const touch = e.touches[0];
    if (!touch) return;

    const target = e.target as Node | null;
    const startedInHeader = Boolean(target && headerRef.current?.contains(target));
    const bodyAtTop = (bodyRef.current?.scrollTop ?? 0) <= 0;

    if (!startedInHeader && !bodyAtTop) {
      dragStartYRef.current = null;
      return;
    }

    dragStartYRef.current = touch.clientY;
    dragStartTimeRef.current = performance.now();
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || !dismissible) return;
    const touch = e.touches[0];
    if (!touch) return;

    const delta = touch.clientY - dragStartYRef.current;
    if (delta <= 0) {
      if (isDragging) {
        setDragY(0);
      }
      return;
    }

    setIsDragging(true);
    setDragY(Math.min(delta, 420));
  };

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const elapsedMs = Math.max(1, performance.now() - dragStartTimeRef.current);
    const velocity = dragY / elapsedMs;
    const shouldDismiss =
      dismissible &&
      isDragging &&
      (dragY >= SWIPE_DISMISS_DISTANCE_PX || velocity >= SWIPE_DISMISS_VELOCITY_PX_MS);

    dragStartYRef.current = null;
    setIsDragging(false);

    if (shouldDismiss) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  if (!rendered) return null;

  const sheetStyle: React.CSSProperties | undefined =
    dragY > 0 ? { transform: `translateY(${Math.round(dragY)}px)` } : undefined;

  return createPortal(
    <div
      className={`ds-overlay-scrim ${closing ? 'ds-overlay-scrim--closing' : ''}`.trim()}
      onClick={(e) => {
        if (dismissible && !closing && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={sheetStyle}
        className={[
          'ds-sheet',
          closing ? 'ds-sheet--closing' : '',
          isDragging ? 'ds-sheet--dragging' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <div ref={headerRef} className="ds-sheet-header">
          <div className="ds-sheet-handle" aria-hidden="true" />
          <div className="ds-sheet-title-row">
            <h2 id={titleId} className="ds-type-t3">
              {title}
            </h2>
            {dismissible && (
              <button
                type="button"
                className="ds-sheet-close"
                onClick={onClose}
                aria-label="닫기"
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div ref={bodyRef} className="ds-sheet-body">
          {children}
        </div>
        {footer && <div className="ds-sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
