import Decimal from 'decimal.js';
import type { PositionSide } from '@/types/domain';

// Precision 20, ROUND_HALF_UP matching screen_logic_analysis.md §1.4
export const ZrDecimal = Decimal.clone({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export type NumericLike = string | number | Decimal | null | undefined;

export function toDec(value: NumericLike, fallback = 0): Decimal {
  if (value === null || value === undefined || value === '') {
    return new ZrDecimal(fallback);
  }
  try {
    const d = new ZrDecimal(value);
    return d.isFinite() ? d : new ZrDecimal(fallback);
  } catch {
    return new ZrDecimal(fallback);
  }
}

export function isValidNumeric(value: NumericLike): boolean {
  if (value === null || value === undefined || value === '') return false;
  try {
    return new ZrDecimal(value).isFinite();
  } catch {
    return false;
  }
}

/**
 * th() price precision rule (screen_logic_analysis.md §1.4):
 * - XRPUSDT -> 4
 * - DOGEUSDT -> 5
 * - p < 0.1 -> 5, p < 10 -> 4, p < 100 -> 3, p >= 100 -> 2
 */
export function getPriceDecimals(symbol: string, price: NumericLike): number {
  const sym = symbol.toUpperCase().replace('/', '');
  if (sym === 'XRPUSDT') return 4;
  if (sym === 'DOGEUSDT') return 5;
  const p = toDec(price).abs();
  if (p.lt('0.1')) return 5;
  if (p.lt('10')) return 4;
  if (p.lt('100')) return 3;
  return 2;
}

/**
 * Symbol display formatter: BTCUSDT -> BTC, ETH/USDT -> ETH (keeps non-USDT pairs intact)
 */
export function formatSymbolDisplay(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  if (clean.endsWith('/USDT') && clean.length > 5) {
    return clean.slice(0, -5);
  }
  if (clean.endsWith('USDT') && clean.length > 4) {
    return clean.slice(0, -4);
  }
  return clean;
}

/**
 * Manual ticker normalization: strip '/', uppercase, append 'USDT' if missing, validate [A-Z0-9]{2,32}
 */
export function normalizeSymbolInput(raw: string): string | null {
  const cleaned = raw.replace(/[\s/]+/g, '').toUpperCase();
  if (!cleaned) return null;
  const withQuote = cleaned.endsWith('USDT') ? cleaned : `${cleaned}USDT`;
  if (!/^[A-Z0-9]{2,32}$/.test(withQuote)) return null;
  return withQuote;
}

function addCommas(fixedStr: string): string {
  const [intPart, decPart] = fixedStr.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
}

export function formatPrice(symbol: string, price: NumericLike): string {
  if (!isValidNumeric(price)) return '-';
  const d = toDec(price);
  const decimals = getPriceDecimals(symbol, d);
  const absFormatted = addCommas(d.abs().toFixed(decimals));
  return d.lt(0) ? `-$${absFormatted}` : `$${absFormatted}`;
}

export function formatUsdt(value: NumericLike, decimals = 2): string {
  if (!isValidNumeric(value)) return '-';
  const d = toDec(value);
  const absFormatted = addCommas(d.abs().toFixed(decimals));
  return d.lt(0) ? `-$${absFormatted}` : `$${absFormatted}`;
}

export function formatSignedUsdt(value: NumericLike, decimals = 2): string {
  if (!isValidNumeric(value)) return '-';
  const d = toDec(value);
  const absFormatted = addCommas(d.abs().toFixed(decimals));
  if (d.gt(0)) return `+$${absFormatted}`;
  if (d.lt(0)) return `-$${absFormatted}`;
  return `$${absFormatted}`;
}

export function formatSignedNumber(value: NumericLike, decimals = 2): string {
  if (!isValidNumeric(value)) return '-';
  const d = toDec(value);
  const absFormatted = addCommas(d.abs().toFixed(decimals));
  if (d.gt(0)) return `+${absFormatted}`;
  if (d.lt(0)) return `-${absFormatted}`;
  return absFormatted;
}

export function formatSignedAsset(
  value: NumericLike,
  asset?: string | null,
  decimals = 2,
): string {
  if (!isValidNumeric(value)) return '-';
  const normalizedAsset = (asset ?? '').trim().toUpperCase();
  if (!normalizedAsset || normalizedAsset === 'USDT') {
    return formatSignedUsdt(value, decimals);
  }
  return `${formatSignedNumber(value, decimals)} ${normalizedAsset}`;
}

export function formatPercent(value: NumericLike, decimals = 2, signed = true): string {
  if (!isValidNumeric(value)) return '-';
  const d = toDec(value);
  const absStr = d.abs().toFixed(decimals);
  if (!signed) return `${d.toFixed(decimals)}%`;
  if (d.gt(0)) return `+${absStr}%`;
  if (d.lt(0)) return `-${absStr}%`;
  return `0.${'0'.repeat(decimals)}%`;
}

export function formatQty(value: NumericLike, maxDecimals = 4): string {
  if (!isValidNumeric(value)) return '-';
  const fixed = toDec(value).toFixed(maxDecimals);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return addCommas(trimmed || '0');
}

/**
 * ag() real-time leg unrealized PnL
 * LONG: (mark - entry) * qty
 * SHORT: (entry - mark) * qty
 */
export function calcLegUnrealizedPnl(
  side: PositionSide,
  entryPrice: NumericLike,
  markPrice: NumericLike,
  quantity: NumericLike,
): Decimal {
  const entry = toDec(entryPrice);
  const mark = toDec(markPrice);
  const qty = toDec(quantity);
  return side === 'LONG' ? mark.minus(entry).times(qty) : entry.minus(mark).times(qty);
}

/**
 * og() expected close fee: qty * mark * feeRate
 */
export function calcExpectedCloseFee(
  quantity: NumericLike,
  markPrice: NumericLike,
  feeRate: NumericLike,
): Decimal {
  return toDec(quantity).times(toDec(markPrice)).times(toDec(feeRate));
}

/**
 * Position table leg net PnL (deducts round-trip entry + close fee)
 */
export function calcLegRoundTripNetPnl(
  side: PositionSide,
  entryPrice: NumericLike,
  markPrice: NumericLike,
  quantity: NumericLike,
  feeRate: NumericLike,
): Decimal {
  const gross = calcLegUnrealizedPnl(side, entryPrice, markPrice, quantity);
  const entryFee = toDec(quantity).times(toDec(entryPrice)).times(toDec(feeRate));
  const closeFee = calcExpectedCloseFee(quantity, markPrice, feeRate);
  return gross.minus(entryFee).minus(closeFee);
}

/**
 * sg() Total Net PnL: net_realized_pnl + sum(openUnrealized) - sum(openCloseFee)
 */
export function calcTotalNetPnl(
  netRealizedPnl: NumericLike,
  openUnrealizedSum: NumericLike,
  openCloseFeeSum: NumericLike,
): Decimal {
  return toDec(netRealizedPnl).plus(toDec(openUnrealizedSum)).minus(toDec(openCloseFeeSum));
}

/**
 * wg() unitUsdt = floor(capital / totalUnits) when capital > 0 and totalUnits >= 10
 */
export function calcUnitUsdt(capital: NumericLike, totalUnits: number): Decimal {
  const cap = toDec(capital);
  if (cap.lte(0) || totalUnits < 10) return new ZrDecimal(0);
  return cap.div(totalUnits).floor();
}

export interface MartingaleStepPreview {
  step: number;
  units: Decimal;
  budgetUsdt: Decimal;
}

/**
 * wg() 1~3 step martingale preview: m > 1 else 1.4 fallback
 */
export function calcMartingalePreview(
  unitUsdt: NumericLike,
  multiplier: NumericLike,
): MartingaleStepPreview[] {
  const u = toDec(unitUsdt);
  const rawM = toDec(multiplier, 1.4);
  const m = rawM.gt(1) ? rawM : new ZrDecimal('1.4');
  return [1, 2, 3].map((step) => {
    const units = m.pow(step);
    return {
      step,
      units,
      budgetUsdt: u.times(units),
    };
  });
}

/**
 * h1() next trend candle close time in KST (UTC+9)
 */
export function calcNextTrendCloseKst(nowMs: number, candleHours = 1): {
  nextCloseMs: number;
  formattedKst: string;
} {
  const hours = candleHours > 0 ? candleHours : 1;
  const intervalMs = hours * 3_600_000;
  const nextCloseMs = (Math.floor(nowMs / intervalMs) + 1) * intervalMs;
  const kstDate = new Date(nextCloseMs + 9 * 3_600_000);
  const hh = String(kstDate.getUTCHours()).padStart(2, '0');
  const mm = String(kstDate.getUTCMinutes()).padStart(2, '0');
  return {
    nextCloseMs,
    formattedKst: `${hh}:${mm} KST`,
  };
}

/**
 * Format timestamp (ms) in KST: YYYY-MM-DD HH:mm:ss or MM/DD HH:mm
 */
export function formatKstTime(timestampMs: number, style: 'full' | 'short' | 'clock' = 'short'): string {
  const d = new Date(timestampMs + 9 * 3_600_000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  if (style === 'clock') return `${hh}:${mi}:${ss}`;
  if (style === 'full') return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
  return `${mm}/${dd} ${hh}:${mi}`;
}
