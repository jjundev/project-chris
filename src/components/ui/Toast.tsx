import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { triggerFeedback, VISUAL_PULSE_EVENT } from '@/core/feedback/feedback';

export type ToastTone = 'info' | 'success' | 'danger';

export interface ToastPayload {
  message: string;
  tone?: ToastTone;
  durationMs?: number;
  silent?: boolean;
}

interface ActiveToast {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

interface ToastContextValue {
  showToast: (payload: ToastPayload | string) => void;
  dismissToast: () => void;
}

const TOAST_EXIT_MS = 140;
const ToastContext = createContext<ToastContextValue | null>(null);

function shouldAnimateToastExit(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [closing, setClosing] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimers();
    if (!shouldAnimateToastExit()) {
      setClosing(false);
      setToast(null);
      return;
    }
    setClosing(true);
    exitTimerRef.current = window.setTimeout(() => {
      setToast(null);
      setClosing(false);
      exitTimerRef.current = null;
    }, TOAST_EXIT_MS);
  }, [clearTimers]);

  const showToast = useCallback(
    (payload: ToastPayload | string) => {
      const normalized: ToastPayload = typeof payload === 'string' ? { message: payload } : payload;
      const tone: ToastTone = normalized.tone ?? 'info';
      const durationMs = normalized.durationMs ?? (tone === 'danger' ? 4500 : 3000);

      clearTimers();
      setClosing(false);

      seqRef.current += 1;
      setToast({
        id: seqRef.current,
        message: normalized.message,
        tone,
        durationMs,
      });

      if (!normalized.silent) {
        if (tone === 'danger') {
          triggerFeedback('error');
        } else if (tone === 'success') {
          triggerFeedback('confirm');
        }
      }

      timerRef.current = window.setTimeout(() => {
        dismissToast();
      }, durationMs);
    },
    [clearTimers, dismissToast],
  );

  useEffect(() => {
    const onVisualPulse = () => {
      setPulsing(true);
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      pulseTimerRef.current = window.setTimeout(() => {
        setPulsing(false);
        pulseTimerRef.current = null;
      }, 240);
    };

    window.addEventListener(VISUAL_PULSE_EVENT, onVisualPulse);
    return () => {
      window.removeEventListener(VISUAL_PULSE_EVENT, onVisualPulse);
      clearTimers();
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, [clearTimers]);

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  const toastClassName = [
    'ds-toast',
    closing ? 'ds-toast--closing' : '',
    pulsing && toast?.tone === 'danger' ? 'ds-toast--pulse' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="ds-toast-region">
          <div
            key={toast.id}
            role={toast.tone === 'danger' ? 'alert' : 'status'}
            aria-live={toast.tone === 'danger' ? 'assertive' : 'polite'}
            className={toastClassName}
            onClick={dismissToast}
          >
            {toast.tone === 'success' && (
              <CheckCircle2 size={18} className="ds-toast-icon--success" aria-hidden="true" />
            )}
            {toast.tone === 'danger' && (
              <AlertCircle size={18} className="ds-toast-icon--danger" aria-hidden="true" />
            )}
            {toast.tone === 'info' && <Info size={18} aria-hidden="true" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
