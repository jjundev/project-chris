import { describe, expect, it } from 'vitest';
import type { CandleBar, FillRecord } from '@/types/domain';
import type { PivotPoint } from '@/features/inflection/pivotDetector';
import {
  buildInflectionPointInspection,
  buildTradingCandleInspection,
  clampCaretX,
  formatCandleDateLabelKst,
  formatCandleTimeKst,
} from '../chartHelperMath';

describe('chartHelperMath pure helpers', () => {
  it('formats epoch seconds deterministically in KST', () => {
    // 2026-01-01 00:00:00 UTC === 2026-01-01 09:00 KST
    const utcMidnight = Date.UTC(2026, 0, 1, 0, 0, 0) / 1000;
    expect(formatCandleTimeKst(utcMidnight)).toBe('01-01 09:00 KST');
    expect(formatCandleDateLabelKst(utcMidnight, '15m')).toBe('2026.01.01 09:00');
    expect(formatCandleDateLabelKst(utcMidnight, '1d')).toBe('2026.01.01');
  });

  it('builds TradingCandleInspection with OHLC, volume, candle %, grouped fills, and nearest strategy level', () => {
    const candles: CandleBar[] = [
      { time: 1_700_000_000, open: 100, high: 106, low: 99, close: 105, volume: 420 },
      { time: 1_700_000_900, open: 105, high: 112, low: 104, close: 110, volume: 1250.5 },
      { time: 1_700_001_800, open: 110, high: 115, low: 108, close: 112, volume: 980 },
    ];

    const fills: FillRecord[] = [
      {
        id: 'f1',
        symbol: 'BTCUSDT',
        side: 'BUY',
        position_side: 'LONG',
        action_type: 'ENTRY',
        price: '106.5',
        quantity: '0.02',
        realized_pnl: '0',
        net_realized_pnl: '-0.01',
        commission: '0.01',
        commission_asset: 'USDT',
        event_time: 1_700_001_000_000, // inside second candle [900..1800)
      },
      {
        id: 'f2',
        symbol: 'BTCUSDT',
        side: 'SELL',
        position_side: 'SHORT',
        action_type: 'ENTRY',
        price: '109.2',
        quantity: '0.01',
        realized_pnl: '0',
        net_realized_pnl: '-0.01',
        commission: '0.01',
        commission_asset: 'USDT',
        event_time: 1_700_001_200_000, // also inside second candle
      },
      {
        id: 'f3',
        symbol: 'BTCUSDT',
        side: 'BUY',
        position_side: 'LONG',
        action_type: 'ENTRY',
        price: '111.0',
        quantity: '0.03',
        realized_pnl: '0',
        net_realized_pnl: '-0.01',
        commission: '0.01',
        commission_asset: 'USDT',
        event_time: 1_700_001_900_000, // third candle
      },
    ];

    const strategyLines = [
      { label: '익절 기준가 (TP)', rawPrice: '112.2', tone: 'success' as const },
      { label: '숏 진입가', rawPrice: '125.0', tone: 'danger' as const },
    ];

    const result = buildTradingCandleInspection(
      1_700_000_900,
      candles,
      fills,
      strategyLines,
      '15m',
    );

    expect(result).not.toBeNull();
    expect(result?.open).toBe(105);
    expect(result?.close).toBe(110);
    expect(result?.volume).toBe(1250.5);
    expect(result?.dateLabel).toMatch(/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}$/);
    expect(result?.changePct).toBeCloseTo(((110 - 105) / 105) * 100, 4);
    expect(result?.fills.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(result?.nearestLevel?.label).toBe('익절 기준가 (TP)');
    expect(result?.nearestLevel?.divergencePct).toBe('+2.00%');
  });

  it('builds InflectionPointInspection with multi-symbol rows, pct normalization, and ±1 bar pivot matching', () => {
    const btcCandles: CandleBar[] = [
      { time: 1000, open: 100, high: 102, low: 98, close: 100 },
      { time: 1900, open: 100, high: 112, low: 99, close: 110 },
      { time: 2800, open: 110, high: 114, low: 106, close: 108 },
    ];
    const ethCandles: CandleBar[] = [
      { time: 1000, open: 50, high: 51, low: 49, close: 50 },
      { time: 1900, open: 50, high: 53, low: 48, close: 52 },
      { time: 2800, open: 52, high: 56, low: 51, close: 55 },
    ];

    const btcPivots: PivotPoint[] = [
      { index: 2, time: 2800, type: 'high', price: 114, changePctFromPrev: 14.0 },
    ];
    const ethPivots: PivotPoint[] = [];

    const colorMap = new Map<string, string>([
      ['BTCUSDT', 'var(--ds-color-fg-brand)'],
      ['ETHUSDT', 'var(--ds-color-fg-success)'],
    ]);

    // Click bar index 1 (time 1900) -> within ±1 bar of BTC pivot at index 2
    const pctResult = buildInflectionPointInspection(
      1900,
      ['ETHUSDT', 'BTCUSDT'],
      'BTCUSDT',
      'pct',
      { BTCUSDT: btcCandles, ETHUSDT: ethCandles },
      { BTCUSDT: btcPivots, ETHUSDT: ethPivots },
      colorMap,
    );

    expect(pctResult).not.toBeNull();
    // Primary symbol ordered first
    expect(pctResult?.rows.map((r) => r.symbol)).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(pctResult?.rows[0].value).toBeCloseTo(10, 4); // +10%
    expect(pctResult?.rows[0].pivot?.type).toBe('high');
    expect(pctResult?.rows[0].pivot?.changePctFromPrev).toBe(14);
    expect(pctResult?.rows[1].value).toBeCloseTo(4, 4); // +4%
    expect(pctResult?.rows[1].pivot).toBeNull();
  });

  it('clamps caret X inside bounds and auto-dismisses when off-screen', () => {
    expect(clampCaretX(150, 400)).toEqual({ visible: true, clampedX: 150 });
    expect(clampCaretX(5, 400, 20)).toEqual({ visible: true, clampedX: 20 });
    expect(clampCaretX(395, 400, 20)).toEqual({ visible: true, clampedX: 380 });
    expect(clampCaretX(-1, 400)).toEqual({ visible: false, clampedX: 0 });
    expect(clampCaretX(401, 400)).toEqual({ visible: false, clampedX: 0 });
    expect(clampCaretX(null, 400)).toEqual({ visible: false, clampedX: 0 });
  });
});
