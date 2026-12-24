import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export type ToastTone = 'info' | 'success' | 'danger';

export interface ToastPayload {
  message: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ActiveToast extends Required<ToastPayload> {
  id: number;
}

interface ToastContextValue {
  showToast: (payload: ToastPayload | string) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const dismissToast = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (payload: ToastPayload | string) => {
      const normalized: ToastPayload = typeof payload === 'string' ? { message: payload } : payload;
      const tone: ToastTone = normalized.tone ?? 'info';
      const durationMs = normalized.durationMs ?? (tone === 'danger' ? 4500 : 3000);

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }

      seqRef.current += 1;
      setToast({
        id: seqRef.current,
        message: normalized.message,
        tone,
        durationMs,
      });

      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="ds-toast-region">
          <div
            key={toast.id}
            role={toast.tone === 'danger' ? 'alert' : 'status'}
            aria-live={toast.tone === 'danger' ? 'assertive' : 'polite'}
            className="ds-toast"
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
