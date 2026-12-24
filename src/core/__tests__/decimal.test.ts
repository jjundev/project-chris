import { describe, expect, it } from 'vitest';
import {
  calcExpectedCloseFee,
  calcLegRoundTripNetPnl,
  calcLegUnrealizedPnl,
  calcMartingalePreview,
  calcNextTrendCloseKst,
  calcTotalNetPnl,
  calcUnitUsdt,
  formatPrice,
  formatSignedAsset,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
  getPriceDecimals,
  normalizeSymbolInput,
} from '@/core/math/decimal';

describe('core/math/decimal', () => {
  it('applies exact th() price decimal rules', () => {
    expect(getPriceDecimals('XRPUSDT', 2.34)).toBe(4);
    expect(getPriceDecimals('DOGEUSDT', 0.34)).toBe(5);
    expect(getPriceDecimals('PEPEUSDT', 0.0042)).toBe(5);
    expect(getPriceDecimals('ADAUSDT', 1.25)).toBe(4);
    expect(getPriceDecimals('LINKUSDT', 24.5)).toBe(3);
    expect(getPriceDecimals('BTCUSDT', 96420.5)).toBe(2);
  });

  it('formats symbols as base asset (strips USDT) and normalizes manual ticker input', () => {
    expect(formatSymbolDisplay('BTCUSDT')).toBe('BTC');
    expect(formatSymbolDisplay('ETH/USDT')).toBe('ETH');
    expect(formatSymbolDisplay('BTC/USDC')).toBe('BTC/USDC');
    expect(normalizeSymbolInput('btc')).toBe('BTCUSDT');
    expect(normalizeSymbolInput('sol/usdt')).toBe('SOLUSDT');
    expect(normalizeSymbolInput('!!invalid!!')).toBeNull();
  });

  it('calculates real-time leg PnL, close fee, and Total Net PnL with decimal precision', () => {
    const longPnl = calcLegUnrealizedPnl('LONG', '95800', '96420.5', '0.02');
    expect(longPnl.toFixed(2)).toBe('12.41');

    const shortPnl = calcLegUnrealizedPnl('SHORT', '96690', '96420.5', '0.01');
    expect(shortPnl.toFixed(4)).toBe('2.6950');

    const closeFee = calcExpectedCloseFee('0.02', '96420.5', '0.0005');
    expect(closeFee.toFixed(6)).toBe('0.964205');

    const roundTripNet = calcLegRoundTripNetPnl('LONG', '95800', '96420.5', '0.02', '0.0005');
    expect(roundTripNet.toFixed(4)).toBe('10.4878');

    const totalNet = calcTotalNetPnl('184.20', '37.14', '1.90');
    expect(totalNet.toFixed(2)).toBe('219.44');
    expect(formatSignedUsdt(totalNet)).toBe('+$219.44');
    expect(formatSignedUsdt('-13.40')).toBe('-$13.40');
    expect(formatSignedUsdt('0')).toBe('$0.00');
    expect(formatUsdt('13.40')).toBe('$13.40');
    expect(formatUsdt(null)).toBe('-');
    expect(formatSignedAsset('-0.0012', 'BNB', 4)).toBe('-0.0012 BNB');
    expect(formatSignedAsset('14.6', 'USDT', 2)).toBe('+$14.60');
    expect(formatPrice('BTCUSDT', '96420.5')).toBe('$96,420.50');
    expect(formatPrice('BTCUSDT', null)).toBe('-');
  });

  it('calculates unit budget (floor) and 1~3x martingale preview with 1.4 fallback', () => {
    expect(calcUnitUsdt('49991', 1000).toString()).toBe('49');
    expect(calcUnitUsdt('1000', 9).toString()).toBe('0');

    const preview = calcMartingalePreview('10', '1.4');
    expect(preview).toHaveLength(3);
    expect(preview[0].units.toFixed(2)).toBe('1.40');
    expect(preview[0].budgetUsdt.toFixed(2)).toBe('14.00');
    expect(preview[1].units.toFixed(2)).toBe('1.96');
    expect(preview[2].units.toFixed(3)).toBe('2.744');

    // Invalid multiplier <= 1 falls back to 1.4
    const fallbackPreview = calcMartingalePreview('10', '0.8');
    expect(fallbackPreview[0].units.toFixed(2)).toBe('1.40');
  });

  it('computes next trend candle close in KST', () => {
    // 2026-01-01T00:15:00Z = 09:15 KST -> next 1h close is 10:00 KST
    const utcMs = Date.UTC(2026, 0, 1, 0, 15, 0);
    const result = calcNextTrendCloseKst(utcMs, 1);
    expect(result.formattedKst).toBe('10:00 KST');
  });
});
