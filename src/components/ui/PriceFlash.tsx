import React, { useEffect, useRef, useState } from 'react';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';

export interface PriceFlashProps {
  numericValue: number | string | null | undefined;
  resetKey?: string;
  children: React.ReactNode;
  className?: string;
}

interface FlashState {
  dir: 'up' | 'down';
  parity: 'a' | 'b';
}

const FLASH_RESET_MS = 300;

function parseNumeric(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = val.replace(/[,\s+]/g, '');
  if (!cleaned || cleaned === '-') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function PriceFlash({
  numericValue,
  resetKey,
  children,
  className = '',
}: PriceFlashProps) {
  const { effectiveNumberMotion } = useUserPreferences();
  const initializedRef = useRef(false);
  const prevNumRef = useRef<number | null>(null);
  const prevResetKeyRef = useRef<string | undefined>(resetKey);
  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const [flash, setFlash] = useState<FlashState | null>(null);

  useEffect(() => {
    const nextNum = parseNumeric(numericValue);

    if (!initializedRef.current) {
      initializedRef.current = true;
      prevNumRef.current = nextNum;
      prevResetKeyRef.current = resetKey;
      return;
    }

    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      prevNumRef.current = nextNum;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setFlash(null);
      return;
    }

    const prevNum = prevNumRef.current;
    prevNumRef.current = nextNum;

    if (!effectiveNumberMotion || prevNum === null || nextNum === null || prevNum === nextNum) {
      return;
    }

    seqRef.current += 1;
    const dir: 'up' | 'down' = nextNum > prevNum ? 'up' : 'down';
    const parity: 'a' | 'b' = seqRef.current % 2 === 0 ? 'a' : 'b';
    setFlash({ dir, parity });

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setFlash(null);
      timerRef.current = null;
    }, FLASH_RESET_MS);
  }, [numericValue, resetKey, effectiveNumberMotion]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const flashClass =
    flash && effectiveNumberMotion
      ? `ds-price-flash--${flash.dir} ds-price-flash--${flash.dir}-${flash.parity}`
      : '';

  return (
    <span
      className={`ds-price-flash ${flashClass} ${className}`.trim()}
      data-flash={flash && effectiveNumberMotion ? flash.dir : undefined}
      onAnimationEnd={() => {
        setFlash(null);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      }}
    >
      {children}
    </span>
  );
}
