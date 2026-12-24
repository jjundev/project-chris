import type { CandleBar, CandleInterval, FillRecord } from '@/types/domain';
import type { PivotPoint } from '@/features/inflection/pivotDetector';
import { formatPercent, isValidNumeric, toDec } from '@/core/math/decimal';
import { calcDivergencePct, groupFillMarkersByCandle } from './chartMath';

export interface StrategyLineInspectInput {
  label: string;
  rawPrice: string;
  tone: 'success' | 'danger' | 'brand' | 'info' | 'warning';
}

export interface TradingCandleInspection {
  time: number;
  kstLabel: string;
  dateLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
  changePct: number | null;
  fills: FillRecord[];
  nearestLevel: {
    label: string;
    tone: 'success' | 'danger' | 'brand' | 'info' | 'warning';
    price: string;
    divergencePct: string;
  } | null;
}

export interface InflectionPointInspectionRow {
  symbol: string;
  colorCss: string;
  isPrimary: boolean;
  value: number;
  rawPrice: number;
  pivot: PivotPoint | null;
}

export interface InflectionPointInspection {
  time: number;
  kstLabel: string;
  scaleMode: 'wave' | 'pct';
  rows: InflectionPointInspectionRow[];
}

export interface CaretClampResult {
  visible: boolean;
  clampedX: number;
}

const KST_OFFSET_SEC = 9 * 3600;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Deterministic KST timestamp label (`MM-DD HH:mm KST`) from Unix epoch seconds.
 */
export function formatCandleTimeKst(epochSec: number): string {
  if (!Number.isFinite(epochSec)) return '-';
  const d = new Date((epochSec + KST_OFFSET_SEC) * 1000);
  const month = pad2(d.getUTCMonth() + 1);
  const day = pad2(d.getUTCDate());
  const hours = pad2(d.getUTCHours());
  const mins = pad2(d.getUTCMinutes());
  return `${month}-${day} ${hours}:${mins} KST`;
}

/**
 * Toss-style KST date/time header for floating OHLCV scrub card:
 * - Daily/weekly/monthly -> `YYYY.MM.DD`
 * - Intraday -> `YYYY.MM.DD HH:mm`
 */
export function formatCandleDateLabelKst(
  epochSec: number,
  interval?: CandleInterval,
): string {
  if (!Number.isFinite(epochSec)) return '-';
  const d = new Date((epochSec + KST_OFFSET_SEC) * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = pad2(d.getUTCMonth() + 1);
  const dd = pad2(d.getUTCDate());
  if (interval === '1d' || interval === '1w' || interval === '1M') {
    return `${yyyy}.${mm}.${dd}`;
  }
  const hh = pad2(d.getUTCHours());
  const mins = pad2(d.getUTCMinutes());
  return `${yyyy}.${mm}.${dd} ${hh}:${mins}`;
}

function findExactCandleIndex(candles: readonly CandleBar[], targetTime: number): number {
  let lo = 0;
  let hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const t = candles[mid].time;
    if (t === targetTime) return mid;
    if (t < targetTime) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return -1;
}

function findNearestCandleIndex(candles: readonly CandleBar[], targetTime: number): number {
  if (candles.length === 0) return -1;
  let lo = 0;
  let hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const t = candles[mid].time;
    if (t === targetTime) return mid;
    if (t < targetTime) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const rightIdx = Math.min(candles.length - 1, Math.max(0, lo));
  const leftIdx = Math.max(0, lo - 1);
  const leftDiff = Math.abs(candles[leftIdx].time - targetTime);
  const rightDiff = Math.abs(candles[rightIdx].time - targetTime);
  return leftDiff <= rightDiff ? leftIdx : rightIdx;
}

/**
 * Builds the detailed inspection payload for a clicked candle on SymbolDetailPage.
 */
export function buildTradingCandleInspection(
  clickedTime: number,
  candles: readonly CandleBar[],
  fills: readonly FillRecord[],
  strategyLines: readonly StrategyLineInspectInput[],
  interval?: CandleInterval,
): TradingCandleInspection | null {
  if (!Number.isFinite(clickedTime) || candles.length === 0) return null;

  const idx = findExactCandleIndex(candles, clickedTime);
  if (idx < 0) return null;
  const bar = candles[idx];

  const changePct =
    Number.isFinite(bar.open) && bar.open > 0
      ? toDec(bar.close).minus(bar.open).div(bar.open).times(100).toNumber()
      : null;

  const grouped = groupFillMarkersByCandle(candles, fills);
  const matchedFills: FillRecord[] = [];
  for (const g of grouped) {
    if (g.candleTime === bar.time) {
      matchedFills.push(...g.fills);
    }
  }
  matchedFills.sort((a, b) => a.event_time - b.event_time);

  let nearestLevel: TradingCandleInspection['nearestLevel'] = null;
  let minAbsDiv = Number.POSITIVE_INFINITY;

  for (const line of strategyLines) {
    if (!isValidNumeric(line.rawPrice)) continue;
    const div = calcDivergencePct(line.rawPrice, bar.close);
    if (!div) continue;
    const absDiv = div.abs().toNumber();
    if (absDiv < minAbsDiv) {
      minAbsDiv = absDiv;
      nearestLevel = {
        label: line.label,
        tone: line.tone,
        price: line.rawPrice,
        divergencePct: formatPercent(div, 2, true),
      };
    }
  }

  return {
    time: bar.time,
    kstLabel: formatCandleTimeKst(bar.time),
    dateLabel: formatCandleDateLabelKst(bar.time, interval),
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume !== undefined && Number.isFinite(bar.volume) ? bar.volume : null,
    changePct,
    fills: matchedFills,
    nearestLevel,
  };
}

/**
 * Builds the multi-symbol point & ±1-bar pivot inspection payload for InflectionPage.
 */
export function buildInflectionPointInspection(
  clickedTime: number,
  selectedSymbols: readonly string[],
  primarySymbol: string,
  scaleMode: 'wave' | 'pct',
  candlesBySymbol: Readonly<Record<string, readonly CandleBar[]>>,
  pivotsBySymbol: Readonly<Record<string, readonly PivotPoint[]>>,
  colorMap: ReadonlyMap<string, string>,
): InflectionPointInspection | null {
  if (!Number.isFinite(clickedTime) || selectedSymbols.length === 0) return null;

  const orderedSymbols = [
    ...selectedSymbols.filter((s) => s === primarySymbol),
    ...selectedSymbols.filter((s) => s !== primarySymbol),
  ];

  const rows: InflectionPointInspectionRow[] = [];

  for (const sym of orderedSymbols) {
    const seriesCandles = candlesBySymbol[sym] ?? [];
    if (seriesCandles.length === 0) continue;

    const barIdx = findNearestCandleIndex(seriesCandles, clickedTime);
    if (barIdx < 0) continue;
    const bar = seriesCandles[barIdx];

    // Guard against stale/unaligned series far away from clickedTime
    const stepSec =
      seriesCandles.length >= 2
        ? Math.max(60, Math.abs(seriesCandles[1].time - seriesCandles[0].time))
        : 3600;
    if (Math.abs(bar.time - clickedTime) > stepSec * 2) continue;

    let value = bar.close;
    if (scaleMode === 'pct') {
      const firstClose = seriesCandles[0].close;
      value =
        Number.isFinite(firstClose) && firstClose > 0
          ? toDec(bar.close).minus(firstClose).div(firstClose).times(100).toNumber()
          : 0;
    }

    const pivots = pivotsBySymbol[sym] ?? [];
    let matchedPivot: PivotPoint | null = null;
    let bestPivotDist = Number.POSITIVE_INFINITY;
    for (const pivot of pivots) {
      const dist = Math.abs(pivot.index - barIdx);
      if (dist <= 1 && dist < bestPivotDist) {
        bestPivotDist = dist;
        matchedPivot = pivot;
      }
    }

    rows.push({
      symbol: sym,
      colorCss: colorMap.get(sym) ?? 'var(--ds-color-fg-brand)',
      isPrimary: sym === primarySymbol,
      value,
      rawPrice: bar.close,
      pivot: matchedPivot,
    });
  }

  if (rows.length === 0) return null;

  return {
    time: clickedTime,
    kstLabel: formatCandleTimeKst(clickedTime),
    scaleMode,
    rows,
  };
}

/**
 * Clamps the helper bubble caret X coordinate inside the chart viewport.
 * Returns `visible: false` when the clicked bar scrolls outside [0, containerWidth].
 */
export function clampCaretX(
  rawX: number | null | undefined,
  containerWidth: number,
  marginPx = 20,
): CaretClampResult {
  if (
    rawX === null ||
    rawX === undefined ||
    !Number.isFinite(rawX) ||
    !Number.isFinite(containerWidth) ||
    containerWidth <= 0
  ) {
    return { visible: false, clampedX: 0 };
  }

  if (rawX < 0 || rawX > containerWidth) {
    return { visible: false, clampedX: 0 };
  }

  const safeMargin = Math.min(marginPx, containerWidth / 2);
  const clampedX = Math.min(containerWidth - safeMargin, Math.max(safeMargin, rawX));
  return { visible: true, clampedX };
}
