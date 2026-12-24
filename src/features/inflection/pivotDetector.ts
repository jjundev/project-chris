import type { CandleBar } from '@/types/domain';
import { toDec } from '@/core/math/decimal';

export type PivotWindow = 3 | 5 | 10;

export type PivotType = 'high' | 'low';

export interface PivotPoint {
  index: number;
  time: number;
  type: PivotType;
  price: number;
  changePctFromPrev: number | null;
}

export type TrendVerdictTone = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

export type TrendVerdictCode =
  | 'uptrend'
  | 'downtrend'
  | 'expanding'
  | 'converging'
  | 'collecting';

export interface TrendVerdict {
  code: TrendVerdictCode;
  label: string;
  tone: TrendVerdictTone;
  lastTwoHighs: [number, number] | null;
  lastTwoLows: [number, number] | null;
}

export interface SymbolPivotSummary {
  latestPrice: number | null;
  periodChangePct: number | null;
  latestHighPivot: PivotPoint | null;
  latestLowPivot: PivotPoint | null;
  lastPivot: PivotPoint | null;
  lastSwingPct: number | null;
  pivotCount: number;
  verdict: TrendVerdict;
}

/**
 * cv() exact pivot detection algorithm (screen_logic_analysis.md §3.2):
 * - Scans interior indices [windowN, candles.length - 1 - windowN].
 * - Local high: strictly higher than left [i - n, i - 1], >= right [i + 1, i + n]
 *   (selects the FIRST bar on a flat top).
 * - Local low: strictly lower than left [i - n, i - 1], <= right [i + 1, i + n]
 *   (selects the FIRST bar on a flat bottom).
 * - Wide bar priority: if a single bar is both local high and local low, prioritizes 'high'.
 * - Strict high <-> low alternation: collapses consecutive same-type pivots keeping
 *   the higher high or lower low (on price tie, keeps the earlier bar).
 */
export function detectPivots(candles: CandleBar[], windowN: PivotWindow): PivotPoint[] {
  const len = candles.length;
  if (len < windowN * 2 + 1) {
    return [];
  }

  const rawCandidates: Array<{
    index: number;
    time: number;
    type: PivotType;
    price: number;
  }> = [];

  const lastCandidateIdx = len - 1 - windowN;

  for (let i = windowN; i <= lastCandidateIdx; i += 1) {
    const curr = candles[i];
    let isHigh = true;
    let isLow = true;

    for (let j = i - windowN; j < i; j += 1) {
      if (candles[j].high >= curr.high) {
        isHigh = false;
      }
      if (candles[j].low <= curr.low) {
        isLow = false;
      }
      if (!isHigh && !isLow) break;
    }

    if (isHigh || isLow) {
      for (let j = i + 1; j <= i + windowN; j += 1) {
        if (candles[j].high > curr.high) {
          isHigh = false;
        }
        if (candles[j].low < curr.low) {
          isLow = false;
        }
        if (!isHigh && !isLow) break;
      }
    }

    if (isHigh) {
      // Wide bar priority: prioritize 'high' when both local high and local low
      rawCandidates.push({
        index: i,
        time: curr.time,
        type: 'high',
        price: curr.high,
      });
    } else if (isLow) {
      rawCandidates.push({
        index: i,
        time: curr.time,
        type: 'low',
        price: curr.low,
      });
    }
  }

  // Enforce strict high <-> low alternation
  const alternated: Array<{
    index: number;
    time: number;
    type: PivotType;
    price: number;
  }> = [];

  for (const candidate of rawCandidates) {
    if (alternated.length === 0) {
      alternated.push(candidate);
      continue;
    }

    const prev = alternated[alternated.length - 1];
    if (prev.type !== candidate.type) {
      alternated.push(candidate);
      continue;
    }

    // Consecutive same-type pivot: keep more extreme price (tie: keep earlier one)
    if (candidate.type === 'high') {
      if (candidate.price > prev.price) {
        alternated[alternated.length - 1] = candidate;
      }
    } else if (candidate.price < prev.price) {
      alternated[alternated.length - 1] = candidate;
    }
  }

  return alternated.map((pivot, idx) => {
    if (idx === 0) {
      return {
        ...pivot,
        changePctFromPrev: null,
      };
    }
    const prevPrice = alternated[idx - 1].price;
    const changePctFromPrev =
      prevPrice > 0
        ? toDec(pivot.price).minus(prevPrice).div(prevPrice).times(100).toNumber()
        : null;

    return {
      ...pivot,
      changePctFromPrev,
    };
  });
}

/**
 * lv() trend verdict based on last 2 highs (H1, H2) and last 2 lows (L1, L2):
 * - H2 > H1 && L2 > L1 -> 상승 추세 (HH·HL) [success]
 * - H2 < H1 && L2 < L1 -> 하락 추세 (LH·LL) [danger]
 * - H2 > H1 && L2 < L1 -> 확장 변동성 (HH·LL) [warning]
 * - H2 < H1 && L2 > L1 -> 수렴 구간 (LH·HL) [info]
 * - Otherwise          -> 데이터 수집 중 [neutral]
 */
export function computeTrendVerdict(pivots: PivotPoint[]): TrendVerdict {
  const highs = pivots.filter((p) => p.type === 'high');
  const lows = pivots.filter((p) => p.type === 'low');

  if (highs.length < 2 || lows.length < 2) {
    return {
      code: 'collecting',
      label: '데이터 수집 중',
      tone: 'neutral',
      lastTwoHighs: null,
      lastTwoLows: null,
    };
  }

  const h1 = highs[highs.length - 2].price;
  const h2 = highs[highs.length - 1].price;
  const l1 = lows[lows.length - 2].price;
  const l2 = lows[lows.length - 1].price;

  const lastTwoHighs: [number, number] = [h1, h2];
  const lastTwoLows: [number, number] = [l1, l2];

  if (h2 > h1 && l2 > l1) {
    return {
      code: 'uptrend',
      label: '상승 추세 (HH·HL)',
      tone: 'success',
      lastTwoHighs,
      lastTwoLows,
    };
  }

  if (h2 < h1 && l2 < l1) {
    return {
      code: 'downtrend',
      label: '하락 추세 (LH·LL)',
      tone: 'danger',
      lastTwoHighs,
      lastTwoLows,
    };
  }

  if (h2 > h1 && l2 < l1) {
    return {
      code: 'expanding',
      label: '확장 변동성 (HH·LL)',
      tone: 'warning',
      lastTwoHighs,
      lastTwoLows,
    };
  }

  if (h2 < h1 && l2 > l1) {
    return {
      code: 'converging',
      label: '수렴 구간 (LH·HL)',
      tone: 'info',
      lastTwoHighs,
      lastTwoLows,
    };
  }

  return {
    code: 'collecting',
    label: '데이터 수집 중',
    tone: 'neutral',
    lastTwoHighs,
    lastTwoLows,
  };
}

/**
 * Transforms OHLC candles to percentage change relative to the first loaded candle's close (C_0).
 * X'_i = ((X_i - C_0) / C_0) * 100
 */
export function normalizeCandlesToPercent(candles: CandleBar[]): CandleBar[] {
  if (candles.length === 0) return [];
  const c0 = candles[0].close;
  if (!Number.isFinite(c0) || c0 <= 0) return [];

  const base = toDec(c0);

  return candles.map((bar) => ({
    ...bar,
    open: toDec(bar.open).minus(base).div(base).times(100).toNumber(),
    high: toDec(bar.high).minus(base).div(base).times(100).toNumber(),
    low: toDec(bar.low).minus(base).div(base).times(100).toNumber(),
    close: toDec(bar.close).minus(base).div(base).times(100).toNumber(),
  }));
}

/**
 * Deduplicates candles by epoch second `time`, sorts strictly ascending,
 * and caps total bar count at `maxBars` (keeping the newest window).
 */
export function mergeCandlesAscending(
  existing: CandleBar[],
  incoming: CandleBar[],
  maxBars = 3000,
): CandleBar[] {
  const byTime = new Map<number, CandleBar>();

  for (const bar of existing) {
    if (Number.isFinite(bar.time)) {
      byTime.set(bar.time, bar);
    }
  }
  for (const bar of incoming) {
    if (Number.isFinite(bar.time)) {
      byTime.set(bar.time, bar);
    }
  }

  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  if (maxBars > 0 && sorted.length > maxBars) {
    return sorted.slice(sorted.length - maxBars);
  }
  return sorted;
}

/**
 * Summarizes latest price, period return, latest pivots, swing delta, and trend verdict.
 */
export function computeSymbolPivotSummary(
  candles: CandleBar[],
  pivots: PivotPoint[],
  livePrice?: number | null,
): SymbolPivotSummary {
  const verdict = computeTrendVerdict(pivots);
  if (candles.length === 0) {
    return {
      latestPrice: livePrice ?? null,
      periodChangePct: null,
      latestHighPivot: null,
      latestLowPivot: null,
      lastPivot: null,
      lastSwingPct: null,
      pivotCount: pivots.length,
      verdict,
    };
  }

  const firstClose = candles[0].close;
  const latestClose =
    livePrice !== undefined && livePrice !== null && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : candles[candles.length - 1].close;

  const periodChangePct =
    firstClose > 0
      ? toDec(latestClose).minus(firstClose).div(firstClose).times(100).toNumber()
      : null;

  let latestHighPivot: PivotPoint | null = null;
  let latestLowPivot: PivotPoint | null = null;
  for (let i = pivots.length - 1; i >= 0; i -= 1) {
    if (!latestHighPivot && pivots[i].type === 'high') {
      latestHighPivot = pivots[i];
    }
    if (!latestLowPivot && pivots[i].type === 'low') {
      latestLowPivot = pivots[i];
    }
    if (latestHighPivot && latestLowPivot) break;
  }

  const lastPivot = pivots.length > 0 ? pivots[pivots.length - 1] : null;
  const lastSwingPct =
    lastPivot && lastPivot.price > 0
      ? toDec(latestClose).minus(lastPivot.price).div(lastPivot.price).times(100).toNumber()
      : null;

  return {
    latestPrice: latestClose,
    periodChangePct,
    latestHighPivot,
    latestLowPivot,
    lastPivot,
    lastSwingPct,
    pivotCount: pivots.length,
    verdict,
  };
}
