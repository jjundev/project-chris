import type Decimal from 'decimal.js';
import type { CandleBar, FillRecord } from '@/types/domain';
import { isValidNumeric, toDec, ZrDecimal, type NumericLike } from '@/core/math/decimal';

export interface BadgePositionInput {
  id: string;
  y: number;
}

export type PositionedBadge<T extends BadgePositionInput> = T & {
  adjustedY: number;
};

/**
 * Non-overlapping right-edge price badge layout algorithm (`hh`, screen_logic_analysis.md §2.2).
 * Sorts badges by vertical coordinate `y` ascending and guarantees at least `minGapPx` (default 22px)
 * separation between every adjacent pair. Optionally clamps within `[pad, containerHeight - pad]`.
 */
export function layoutNonOverlappingBadges<T extends BadgePositionInput>(
  items: readonly T[],
  minGapPx = 22,
  containerHeight?: number,
): PositionedBadge<T>[] {
  if (items.length === 0) return [];

  const sorted = [...items]
    .filter((item) => Number.isFinite(item.y))
    .sort((a, b) => a.y - b.y);

  const result: PositionedBadge<T>[] = sorted.map((item) => ({
    ...item,
    adjustedY: item.y,
  }));

  const halfBadge = minGapPx / 2;

  // Top clamp if container height is known
  if (containerHeight !== undefined && result.length > 0) {
    if (result[0].adjustedY < halfBadge) {
      result[0].adjustedY = halfBadge;
    }
  }

  // Forward pass: enforce minimum downward spacing
  for (let i = 1; i < result.length; i += 1) {
    const minAllowed = result[i - 1].adjustedY + minGapPx;
    if (result[i].adjustedY < minAllowed) {
      result[i].adjustedY = minAllowed;
    }
  }

  // Backward pass: if bottom overflows container, shift upward while preserving separation
  if (containerHeight !== undefined && result.length > 0) {
    const maxY = Math.max(halfBadge, containerHeight - halfBadge);
    if (result[result.length - 1].adjustedY > maxY) {
      result[result.length - 1].adjustedY = maxY;
      for (let i = result.length - 2; i >= 0; i -= 1) {
        const maxAllowed = result[i + 1].adjustedY - minGapPx;
        if (result[i].adjustedY > maxAllowed) {
          result[i].adjustedY = maxAllowed;
        }
      }
      // Re-clamp top in case badges exceed total container height
      if (result[0].adjustedY < halfBadge) {
        result[0].adjustedY = halfBadge;
        for (let i = 1; i < result.length; i += 1) {
          const minAllowed = result[i - 1].adjustedY + minGapPx;
          if (result[i].adjustedY < minAllowed) {
            result[i].adjustedY = minAllowed;
          }
        }
      }
    }
  }

  return result;
}

/**
 * Divergence % formula (`Sh`, screen_logic_analysis.md §2.2):
 * (targetPrice - currentPrice) / currentPrice * 100
 */
export function calcDivergencePct(
  targetPrice: NumericLike,
  currentPrice: NumericLike,
): Decimal | null {
  if (!isValidNumeric(targetPrice) || !isValidNumeric(currentPrice)) return null;
  const cur = toDec(currentPrice);
  if (cur.lte(0)) return null;
  return toDec(targetPrice).minus(cur).div(cur).times(100);
}

export interface GroupedFillMarker {
  candleTime: number;
  side: 'L' | 'S';
  count: number;
  label: string;
  fills: FillRecord[];
}

/**
 * Binary search for the rightmost candle whose `time <= targetSec`.
 * Returns -1 if `targetSec` is before the first candle.
 */
function findCandleBucketIndex(sortedCandles: readonly CandleBar[], targetSec: number): number {
  let lo = 0;
  let hi = sortedCandles.length - 1;
  let ans = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedCandles[mid].time <= targetSec) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * Binary-search grouped fill markers (`ph`/`gh`, screen_logic_analysis.md §2.2):
 * Maps each fill onto its corresponding candle timestamp bucket and groups by `{candleTime}-{L|S}`.
 * Single fill -> 'L' or 'S'; multiple fills in same bucket -> 'L2', 'S3', etc.
 */
export function groupFillMarkersByCandle(
  candles: readonly CandleBar[],
  fills: readonly FillRecord[],
): GroupedFillMarker[] {
  if (candles.length === 0 || fills.length === 0) return [];

  // Ensure candles are sorted ascending by time
  const sortedCandles = [...candles].sort((a, b) => a.time - b.time);
  const stepSec =
    sortedCandles.length >= 2
      ? Math.max(60, sortedCandles[1].time - sortedCandles[0].time)
      : 900;
  const maxAllowedTimeSec = sortedCandles[sortedCandles.length - 1].time + stepSec;

  const groups = new Map<string, GroupedFillMarker>();

  for (const fill of fills) {
    if (!Number.isFinite(fill.event_time)) continue;
    const fillSec = Math.floor(fill.event_time / 1000);
    if (fillSec > maxAllowedTimeSec) continue;

    const idx = findCandleBucketIndex(sortedCandles, fillSec);
    if (idx < 0) continue;

    const candleTime = sortedCandles[idx].time;
    const side: 'L' | 'S' = fill.position_side === 'LONG' ? 'L' : 'S';
    const key = `${candleTime}-${side}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.label = `${side}${existing.count}`;
      existing.fills.push(fill);
    } else {
      groups.set(key, {
        candleTime,
        side,
        count: 1,
        label: side,
        fills: [fill],
      });
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.candleTime !== b.candleTime) return a.candleTime - b.candleTime;
    return a.side === b.side ? 0 : a.side === 'L' ? -1 : 1;
  });
}

export interface ComputedOrderbookRow {
  price: string;
  quantity: string;
  cumulative: string;
  depthPct: number;
}

export interface ComputedOrderbook {
  /** Reversed: highest price at top -> best ask at bottom */
  asks: ComputedOrderbookRow[];
  /** Best bid at top -> lowest price at bottom */
  bids: ComputedOrderbookRow[];
  bestAsk: string | null;
  bestBid: string | null;
  spread: string | null;
  spreadPct: string | null;
}

/**
 * Computes reversed asks (highest -> best ask), bids (best bid -> lowest),
 * ZrDecimal cumulative quantities, depth bar percentages, and spread.
 */
export function computeOrderbookLevels(
  rawAsks: readonly [string, string][],
  rawBids: readonly [string, string][],
  maxLevels = 20,
): ComputedOrderbook {
  // Sort asks ascending so index 0 is always best ask (lowest sell price)
  const asksAscending = [...rawAsks]
    .filter(([p, q]) => isValidNumeric(p) && isValidNumeric(q) && toDec(q).gt(0))
    .sort((a, b) => toDec(a[0]).comparedTo(toDec(b[0])))
    .slice(0, maxLevels);

  // Sort bids descending so index 0 is always best bid (highest buy price)
  const bidsDescending = [...rawBids]
    .filter(([p, q]) => isValidNumeric(p) && isValidNumeric(q) && toDec(q).gt(0))
    .sort((a, b) => toDec(b[0]).comparedTo(toDec(a[0])))
    .slice(0, maxLevels);

  let askCum = new ZrDecimal(0);
  const asksWithCum = asksAscending.map(([price, quantity]) => {
    askCum = askCum.plus(toDec(quantity));
    return { price, quantity, cumDec: askCum };
  });

  let bidCum = new ZrDecimal(0);
  const bidsWithCum = bidsDescending.map(([price, quantity]) => {
    bidCum = bidCum.plus(toDec(quantity));
    return { price, quantity, cumDec: bidCum };
  });

  const maxAskCum = askCum.gt(0) ? askCum : new ZrDecimal(1);
  const maxBidCum = bidCum.gt(0) ? bidCum : new ZrDecimal(1);

  const asks: ComputedOrderbookRow[] = asksWithCum
    .map(({ price, quantity, cumDec }) => ({
      price,
      quantity,
      cumulative: cumDec.toFixed(),
      depthPct: Math.min(100, cumDec.div(maxAskCum).times(100).toNumber()),
    }))
    .reverse();

  const bids: ComputedOrderbookRow[] = bidsWithCum.map(({ price, quantity, cumDec }) => ({
    price,
    quantity,
    cumulative: cumDec.toFixed(),
    depthPct: Math.min(100, cumDec.div(maxBidCum).times(100).toNumber()),
  }));

  const bestAsk = asksAscending[0]?.[0] ?? null;
  const bestBid = bidsDescending[0]?.[0] ?? null;

  let spread: string | null = null;
  let spreadPct: string | null = null;
  if (bestAsk && bestBid) {
    const askDec = toDec(bestAsk);
    const bidDec = toDec(bestBid);
    const diff = askDec.minus(bidDec);
    spread = diff.toFixed();
    if (askDec.gt(0)) {
      spreadPct = diff.div(askDec).times(100).toFixed(4);
    }
  }

  return { asks, bids, bestAsk, bestBid, spread, spreadPct };
}

export interface ChartThemeColors {
  background: string;
  canvasBackground: string;
  textPrimary: string;
  textTertiary: string;
  borderSubtle: string;
  borderStrong: string;
  success: string;
  danger: string;
  brand: string;
  info: string;
  warning: string;
  volumeDefault: string;
  volumeActive: string;
}

export interface PeriodDeltaResult {
  delta: Decimal;
  deltaPct: Decimal;
  basePrice: Decimal;
  direction: 'up' | 'down' | 'flat';
}

/**
 * Computes price delta and % change from the first loaded candle's open (or close)
 * to the current price, matching Toss's timeframe-linked period delta subtitle.
 */
export function computePeriodDelta(
  candles: readonly CandleBar[],
  currentPrice: NumericLike,
): PeriodDeltaResult | null {
  if (candles.length === 0 || !isValidNumeric(currentPrice)) return null;
  const first = candles[0];
  const baseRaw = Number.isFinite(first.open) && first.open > 0 ? first.open : first.close;
  if (!Number.isFinite(baseRaw) || baseRaw <= 0) return null;

  const basePrice = toDec(baseRaw);
  const cur = toDec(currentPrice);
  const delta = cur.minus(basePrice);
  const deltaPct = delta.div(basePrice).times(100);
  const direction: PeriodDeltaResult['direction'] = delta.gt(0)
    ? 'up'
    : delta.lt(0)
      ? 'down'
      : 'flat';

  return { delta, deltaPct, basePrice, direction };
}

export type HighLowPriceMode = 'candle' | 'line';

export interface VisibleHighLow {
  highBar: CandleBar;
  lowBar: CandleBar;
}

/**
 * Finds the highest and lowest bars inside the currently visible time range
 * (falling back to all loaded candles when no range is provided or matched).
 * - `candle` mode compares wick extremes (`high` / `low`).
 * - `line` mode compares plotted curve values (`close` / `close`).
 */
export function findVisibleHighLow(
  candles: readonly CandleBar[],
  visibleFromTime: number | null,
  visibleToTime: number | null,
  priceMode: HighLowPriceMode = 'candle',
): VisibleHighLow | null {
  if (candles.length === 0) return null;

  const hasRange =
    visibleFromTime !== null &&
    visibleToTime !== null &&
    Number.isFinite(visibleFromTime) &&
    Number.isFinite(visibleToTime);

  const subset = hasRange
    ? candles.filter((c) => c.time >= visibleFromTime && c.time <= visibleToTime)
    : candles;

  const target = subset.length > 0 ? subset : candles;

  let highBar = target[0];
  let lowBar = target[0];

  if (priceMode === 'line') {
    for (let i = 1; i < target.length; i += 1) {
      const bar = target[i];
      if (bar.close >= highBar.close) {
        highBar = bar;
      }
      if (bar.close <= lowBar.close) {
        lowBar = bar;
      }
    }
  } else {
    for (let i = 1; i < target.length; i += 1) {
      const bar = target[i];
      if (bar.high >= highBar.high) {
        highBar = bar;
      }
      if (bar.low <= lowBar.low) {
        lowBar = bar;
      }
    }
  }

  return { highBar, lowBar };
}

export interface TooltipPlacement {
  side: 'left' | 'right';
  leftPx: number;
}

/**
 * Computes Toss-style auto-flipping horizontal placement for the floating OHLCV scrub card:
 * - Crosshair on right half -> card sits to the left of crosshair
 * - Crosshair on left half -> card sits to the right of crosshair
 * Always clamped cleanly within `[edgePadPx, containerWidth - cardWidth - edgePadPx]`.
 */
export function computeTooltipSide(
  crosshairX: number,
  containerWidth: number,
  cardWidth = 176,
  gapPx = 14,
  edgePadPx = 8,
): TooltipPlacement {
  const safeWidth = Math.max(cardWidth + edgePadPx * 2, containerWidth);
  const maxLeft = Math.max(edgePadPx, safeWidth - cardWidth - edgePadPx);

  if (crosshairX >= safeWidth * 0.5) {
    const rawLeft = crosshairX - gapPx - cardWidth;
    return {
      side: 'left',
      leftPx: Math.min(maxLeft, Math.max(edgePadPx, rawLeft)),
    };
  }

  const rawLeft = crosshairX + gapPx;
  return {
    side: 'right',
    leftPx: Math.min(maxLeft, Math.max(edgePadPx, rawLeft)),
  };
}

/**
 * Formats candle volume compactly in Korean financial units (`억` / `만` / comma-separated).
 */
export function formatCompactVolume(volume: number | null | undefined): string {
  if (volume === null || volume === undefined || !Number.isFinite(volume) || volume < 0) {
    return '-';
  }
  if (volume === 0) return '0';
  if (volume >= 100_000_000) {
    return `${(volume / 100_000_000).toFixed(2).replace(/\.?0+$/, '')}억`;
  }
  if (volume >= 10_000) {
    return `${(volume / 10_000).toFixed(2).replace(/\.?0+$/, '')}만`;
  }
  if (volume >= 1_000) {
    return Math.round(volume).toLocaleString('en-US');
  }
  if (volume >= 1) {
    return Number(volume.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return volume.toFixed(4).replace(/\.?0+$/, '');
}

const RGB_OR_HEX_RE = /^(#[0-9a-f]{3,8}|rgba?\([^)]+\))$/i;

function withCanvasAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const rgbMatch = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${clamped})`;
  }
  const hexMatch = color.match(/^#([0-9a-f]{6})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return color;
}

/**
 * Converts any resolved CSS color (including oklch(...) from Tier 2 tokens)
 * into an rgb()/rgba() string accepted by lightweight-charts v4 canvas renderer.
 */
function normalizeCanvasColor(cssValue: string, fallbackRgb: string): string {
  const trimmed = cssValue.trim();
  if (!trimmed) return fallbackRgb;
  if (RGB_OR_HEX_RE.test(trimmed)) return trimmed;

  try {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = trimmed;
        ctx.fillRect(0, 0, 1, 1);
        const data = ctx.getImageData(0, 0, 1, 1).data;
        if (data[3] === 255) {
          return `rgb(${data[0]}, ${data[1]}, ${data[2]})`;
        }
        if (data[3] > 0) {
          return `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${(data[3] / 255).toFixed(3)})`;
        }
      }
    }
  } catch {
    // Headless/JSDOM fallback
  }

  return fallbackRgb;
}

/**
 * Reads Tier 2 semantic CSS variables from document.documentElement for lightweight-charts.
 * Reacts to `useTheme().resolvedTheme`. Never uses raw HEX literals.
 */
export function resolveChartThemeColors(resolvedTheme: 'light' | 'dark'): ChartThemeColors {
  const styles =
    typeof window !== 'undefined' && typeof document !== 'undefined'
      ? window.getComputedStyle(document.documentElement)
      : null;

  const readToken = (name: string, lightFallback: string, darkFallback: string): string => {
    const raw = styles?.getPropertyValue(name) ?? '';
    return normalizeCanvasColor(raw, resolvedTheme === 'dark' ? darkFallback : lightFallback);
  };

  const textPrimary = readToken('--ds-color-fg-primary', 'rgb(21, 24, 33)', 'rgb(247, 248, 250)');
  const textTertiary = readToken('--ds-color-fg-tertiary', 'rgb(98, 109, 130)', 'rgb(154, 163, 181)');

  return {
    background: readToken('--ds-color-bg-elevated', 'rgb(255, 255, 255)', 'rgb(35, 40, 51)'),
    canvasBackground: readToken('--ds-color-bg-canvas', 'rgb(255, 255, 255)', 'rgb(16, 19, 26)'),
    textPrimary,
    textTertiary,
    borderSubtle: readToken('--ds-color-border-subtle', 'rgb(238, 240, 244)', 'rgb(35, 40, 51)'),
    borderStrong: readToken('--ds-color-border-strong', 'rgb(197, 204, 217)', 'rgb(75, 85, 104)'),
    success: readToken('--ds-color-fg-success', 'rgb(10, 112, 76)', 'rgb(52, 211, 153)'),
    danger: readToken('--ds-color-fg-danger', 'rgb(180, 35, 24)', 'rgb(248, 113, 113)'),
    brand: readToken('--ds-color-fg-brand', 'rgb(40, 65, 199)', 'rgb(145, 162, 255)'),
    info: readToken('--ds-color-fg-info', 'rgb(3, 83, 130)', 'rgb(96, 165, 250)'),
    warning: readToken('--ds-color-fg-warning', 'rgb(146, 64, 14)', 'rgb(251, 191, 36)'),
    volumeDefault: withCanvasAlpha(textTertiary, resolvedTheme === 'dark' ? 0.24 : 0.2),
    volumeActive: withCanvasAlpha(textPrimary, resolvedTheme === 'dark' ? 0.72 : 0.62),
  };
}
