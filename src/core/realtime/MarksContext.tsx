import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MarketMark } from '@/types/domain';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { formatKstTime } from '@/core/math/decimal';

const POLL_MARKS_MS = 4_000;
const FRESH_MARK_MS = 5_000;

interface MarksContextValue {
  marks: Record<string, MarketMark>;
  getMark: (symbol: string) => MarketMark | null;
  isMarkFresh: (mark: MarketMark | null, nowMs?: number) => boolean;
  upsertLiveMark: (mark: MarketMark) => void;
  refreshMarks: () => Promise<void>;
}

const MarksContext = createContext<MarksContextValue | null>(null);

export function isMarkFresh(mark: MarketMark | null, nowMs = Date.now()): boolean {
  if (!mark || !mark.live) return false;
  return (
    Math.abs(nowMs - mark.received_at) <= FRESH_MARK_MS &&
    Math.abs(nowMs - mark.exchange_time) <= FRESH_MARK_MS
  );
}

export function MarksProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const { api, mode, accountId } = useScope();
  const [marks, setMarks] = useState<Record<string, MarketMark>>({});

  // rAF batched buffer for high-frequency mark WS updates
  const pendingRef = useRef<Record<string, MarketMark>>({});
  const rafRef = useRef<number | null>(null);
  const fetchSeqRef = useRef(0);

  const flushPending = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    pendingRef.current = {};
    if (Object.keys(batch).length === 0) return;
    setMarks((prev) => {
      const next = { ...prev };
      for (const [sym, incoming] of Object.entries(batch)) {
        const cur = prev[sym];
        if (!cur || incoming.exchange_time >= cur.exchange_time) {
          next[sym] = incoming;
        }
      }
      return next;
    });
  }, []);

  const upsertLiveMark = useCallback(
    (mark: MarketMark) => {
      pendingRef.current[mark.symbol] = mark;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushPending);
      }
    },
    [flushPending],
  );

  const refreshMarks = useCallback(async () => {
    if (status !== 'authenticated' || !accountId) {
      return;
    }
    const seq = ++fetchSeqRef.current;
    try {
      const data = await api.get<{ marks: Record<string, MarketMark> }>(
        `/api/accounts/${encodeURIComponent(accountId)}/market-marks?mode=${mode}`,
      );
      if (seq !== fetchSeqRef.current || !data?.marks) return;
      const nowMs = Date.now();
      setMarks((prev) => {
        const next = { ...prev };
        for (const [sym, item] of Object.entries(data.marks)) {
          const cur = prev[sym];
          // Only overwrite if REST timestamp is at least as fresh as live WS mark
          if (!cur || item.exchange_time >= cur.exchange_time) {
            next[sym] = {
              ...item,
              received_at: nowMs,
            };
          }
        }
        return next;
      });
    } catch {
      // Keep last known marks on transient poll failure
    }
  }, [status, api, mode, accountId]);

  // Global 4s `/api/accounts/{id}/market-marks` poller
  useEffect(() => {
    if (status !== 'authenticated' || !accountId) {
      fetchSeqRef.current += 1;
      setMarks({});
      return;
    }

    void refreshMarks();
    const pollId = window.setInterval(() => {
      void refreshMarks();
    }, POLL_MARKS_MS);

    return () => {
      fetchSeqRef.current += 1;
      window.clearInterval(pollId);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [status, accountId, refreshMarks]);

  const getMark = useCallback((symbol: string) => marks[symbol.toUpperCase()] ?? null, [marks]);

  const value = useMemo<MarksContextValue>(
    () => ({ marks, getMark, isMarkFresh, upsertLiveMark, refreshMarks }),
    [marks, getMark, upsertLiveMark, refreshMarks],
  );

  return <MarksContext.Provider value={value}>{children}</MarksContext.Provider>;
}

export function useMarks(): MarksContextValue {
  const ctx = useContext(MarksContext);
  if (!ctx) {
    throw new Error('useMarks must be used inside MarksProvider');
  }
  return ctx;
}

/**
 * Global KST 1s clock hook (screen_logic_analysis.md §1.2)
 */
export function useKstClock(): string {
  const [clock, setClock] = useState(() => formatKstTime(Date.now(), 'clock'));
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatKstTime(Date.now(), 'clock'));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return clock;
}
