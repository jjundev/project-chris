import { useEffect, useMemo, useRef, useState } from 'react';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';

export interface RollingNumberProps {
  value: string;
  resetKey?: string;
  className?: string;
  'data-testid'?: string;
}

interface RollTransition {
  prevValue: string;
  direction: 'up' | 'down';
  seq: number;
}

const ROLL_DURATION_MS = 220;

function parseComparableNumber(raw: string): number | null {
  const cleaned = raw.replace(/[,\s+$]/g, '');
  if (!cleaned || cleaned === '-') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function isDigitChar(ch: string | undefined): boolean {
  return Boolean(ch && ch >= '0' && ch <= '9');
}

export function RollingNumber({
  value,
  resetKey,
  className = '',
  'data-testid': dataTestId,
}: RollingNumberProps) {
  const { effectiveNumberMotion } = useUserPreferences();
  const prevValueRef = useRef(value);
  const prevResetKeyRef = useRef(resetKey);
  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const [transition, setTransition] = useState<RollTransition | null>(null);

  useEffect(() => {
    const prevValue = prevValueRef.current;
    const prevResetKey = prevResetKeyRef.current;
    prevValueRef.current = value;
    prevResetKeyRef.current = resetKey;

    if (!effectiveNumberMotion || prevResetKey !== resetKey || prevValue === value) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setTransition(null);
      return;
    }

    const prevNum = parseComparableNumber(prevValue);
    const nextNum = parseComparableNumber(value);
    const direction: 'up' | 'down' =
      prevNum !== null && nextNum !== null && nextNum < prevNum ? 'down' : 'up';

    seqRef.current += 1;
    setTransition({ prevValue, direction, seq: seqRef.current });

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setTransition(null);
      timerRef.current = null;
    }, ROLL_DURATION_MS + 30);
  }, [value, resetKey, effectiveNumberMotion]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const slots = useMemo(() => {
    if (!effectiveNumberMotion || !transition) return null;
    const currChars = Array.from(value);
    const prevChars = Array.from(transition.prevValue);
    const currLen = currChars.length;
    const prevLen = prevChars.length;

    return currChars.map((ch, idx) => {
      const rightIdx = currLen - 1 - idx;
      const prevIdx = prevLen - 1 - rightIdx;
      const prevCh = prevIdx >= 0 ? prevChars[prevIdx] : undefined;
      const rolling = isDigitChar(ch) && isDigitChar(prevCh) && prevCh !== ch;
      return {
        key: `r-${rightIdx}`,
        ch,
        prevCh: rolling ? prevCh : undefined,
        rolling,
      };
    });
  }, [effectiveNumberMotion, transition, value]);

  const combinedClass = `ds-rolling-number ds-tabular-nums ${className}`.trim();

  if (!effectiveNumberMotion || !slots) {
    return (
      <span className={combinedClass} data-testid={dataTestId}>
        {value}
      </span>
    );
  }

  return (
    <span className={combinedClass} data-testid={dataTestId} aria-label={value}>
      {slots.map((slot) =>
        slot.rolling && slot.prevCh !== undefined ? (
          <span key={slot.key} className="ds-roll-digit">
            <span
              key={`${slot.key}-${transition?.seq ?? 0}`}
              className={`ds-roll-track ds-roll-track--${transition?.direction ?? 'up'}`}
              data-prev={slot.prevCh}
            >
              <span className="ds-roll-curr">{slot.ch}</span>
            </span>
          </span>
        ) : (
          <span key={slot.key} className="ds-roll-static">
            {slot.ch}
          </span>
        ),
      )}
    </span>
  );
}
