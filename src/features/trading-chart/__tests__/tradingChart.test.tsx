import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/app/ThemeProvider';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import type { CandleBar, FillRecord } from '@/types/domain';

const chartTestBridge: {
  clickListener: ((param: { time?: number; point?: { x: number; y: number } }) => void) | null;
  lastCandles: Array<{ time: number }>;
} = {
  clickListener: null,
  lastCandles: [],
};

vi.mock('lightweight-charts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lightweight-charts')>();
  return {
    ...actual,
    createChart: vi.fn(() => {
      const series = {
        setData: vi.fn((data: Array<{ time: number }>) => {
          chartTestBridge.lastCandles = data;
        }),
        update: vi.fn(),
        setMarkers: vi.fn(),
        createPriceLine: vi.fn(() => ({})),
        removePriceLine: vi.fn(),
        priceToCoordinate: vi.fn(() => 100),
        applyOptions: vi.fn(),
      };
      return {
        addCandlestickSeries: vi.fn(() => series),
        applyOptions: vi.fn(),
        priceScale: vi.fn(() => ({ applyOptions: vi.fn() })),
        timeScale: vi.fn(() => ({
          subscribeVisibleLogicalRangeChange: vi.fn(),
          unsubscribeVisibleLogicalRangeChange: vi.fn(),
          timeToCoordinate: vi.fn(() => 180),
          scrollToRealTime: vi.fn(),
        })),
        subscribeClick: vi.fn((cb: typeof chartTestBridge.clickListener) => {
          chartTestBridge.clickListener = cb;
        }),
        unsubscribeClick: vi.fn(() => {
          chartTestBridge.clickListener = null;
        }),
        remove: vi.fn(),
      };
    }),
  };
});
import {
  calcDivergencePct,
  computeOrderbookLevels,
  groupFillMarkersByCandle,
  layoutNonOverlappingBadges,
  OrderbookView,
  SymbolDetailPage,
} from '../index';

function renderSymbolDetail(initialPath = '/markets/BTCUSDT') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider>
        <UserPreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <MarksProvider>
                  <Routes>
                    <Route path="/markets/:symbol" element={<SymbolDetailPage />} />
                    <Route path="/markets/:symbol/orderbook" element={<div>ORDERBOOK_PAGE</div>} />
                    <Route path="/settings/strategy" element={<div>STRATEGY_SETTINGS_ROUTE</div>} />
                    <Route path="/activity/fills" element={<div>FILLS_ROUTE</div>} />
                    <Route path="/inflection" element={<div>INFLECTION_ROUTE</div>} />
                  </Routes>
                </MarksProvider>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('chartMath pure algorithms', () => {
  it('enforces >= 22px separation in layoutNonOverlappingBadges()', () => {
    const input = [
      { id: 'c', y: 105 },
      { id: 'a', y: 100 },
      { id: 'b', y: 102 },
      { id: 'd', y: 108 },
    ];

    const placed = layoutNonOverlappingBadges(input, 22, 400);
    expect(placed.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);

    for (let i = 1; i < placed.length; i += 1) {
      expect(placed[i].adjustedY - placed[i - 1].adjustedY).toBeGreaterThanOrEqual(22);
    }
  });

  it('groups fills into candle buckets via binary search with L / S / L2 / S2 labels', () => {
    const candles: CandleBar[] = [
      { time: 1000, open: 100, high: 105, low: 98, close: 102 },
      { time: 1900, open: 102, high: 108, low: 101, close: 106 },
      { time: 2800, open: 106, high: 110, low: 104, close: 109 },
    ];

    const makeFill = (id: string, position_side: 'LONG' | 'SHORT', sec: number): FillRecord => ({
      id,
      symbol: 'BTCUSDT',
      side: position_side === 'LONG' ? 'BUY' : 'SELL',
      position_side,
      action_type: 'ENTRY',
      price: '100',
      quantity: '0.01',
      realized_pnl: null,
      net_realized_pnl: null,
      commission: '0.05',
      commission_asset: 'USDT',
      event_time: sec * 1000,
    });

    const fills: FillRecord[] = [
      makeFill('f-before', 'LONG', 500), // before first candle -> ignored
      makeFill('f1', 'LONG', 1100), // bucket 1000
      makeFill('f2', 'LONG', 1500), // bucket 1000 -> L2
      makeFill('f3', 'SHORT', 1200), // bucket 1000 -> S
      makeFill('f4', 'LONG', 2900), // bucket 2800 -> L
    ];

    const grouped = groupFillMarkersByCandle(candles, fills);
    expect(grouped).toHaveLength(3);

    expect(grouped[0]).toMatchObject({ candleTime: 1000, side: 'L', count: 2, label: 'L2' });
    expect(grouped[1]).toMatchObject({ candleTime: 1000, side: 'S', count: 1, label: 'S' });
    expect(grouped[2]).toMatchObject({ candleTime: 2800, side: 'L', count: 1, label: 'L' });
  });

  it('computes reversed asks, Decimal cumulative sums, and spread in computeOrderbookLevels()', () => {
    const asks: [string, string][] = [
      ['100.50', '1.1'],
      ['101.00', '2.2'],
      ['101.50', '0.3'],
    ];
    const bids: [string, string][] = [
      ['100.00', '1.5'],
      ['99.50', '2.5'],
    ];

    const ob = computeOrderbookLevels(asks, bids, 20);
    // Asks reversed: highest price at index 0, best ask at last index
    expect(ob.asks.map((r) => r.price)).toEqual(['101.50', '101.00', '100.50']);
    // Cumulative from best ask (100.50: 1.1 -> 101.00: 3.3 -> 101.50: 3.6)
    expect(ob.asks.map((r) => r.cumulative)).toEqual(['3.6', '3.3', '1.1']);

    // Bids descending: best bid at index 0
    expect(ob.bids.map((r) => r.price)).toEqual(['100.00', '99.50']);
    expect(ob.bids.map((r) => r.cumulative)).toEqual(['1.5', '4']);

    expect(ob.spread).toBe('0.5');
    expect(calcDivergencePct('105', '100')?.toFixed(2)).toBe('5.00');
  });
});

describe('OrderbookView & SymbolDetailPage (S2-2, S2-2b, S2-3)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
    setMockSession({
      role: 'admin',
      username: 'operator',
      local: false,
      csrf: 'admin-csrf',
    });
  });

  afterEach(() => {
    setCustomFetchTransport(null);
  });

  it('renders OrderbookView with reversed asks and Decimal cumulative quantities', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(urlStr, 'http://localhost');
      if (parsed.pathname === '/api/market/orderbook') {
        return new Response(
          JSON.stringify({
            symbol: 'BTCUSDT',
            exchange_time: Date.now(),
            asks: [
              ['96500.00', '0.1'],
              ['96510.00', '0.2'],
            ],
            bids: [
              ['96490.00', '0.3'],
              ['96480.00', '0.4'],
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(customTransport);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <MarksProvider>
                  <OrderbookView symbol="BTCUSDT" />
                </MarksProvider>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    const askList = await screen.findByRole('list', { name: '매도 호가' });
    await waitFor(() => {
      const rows = askList.querySelectorAll('[role="listitem"]');
      expect(rows.length).toBeGreaterThanOrEqual(2);
    });
    const askRows = askList.querySelectorAll('[role="listitem"]');
    // First rendered ask price should be strictly higher than last rendered ask price (best ask)
    const firstPrice = Number(askRows[0].textContent?.split('.')[0].replace(/[^\d]/g, ''));
    const lastPrice = Number(
      askRows[askRows.length - 1].textContent?.split('.')[0].replace(/[^\d]/g, ''),
    );
    expect(firstPrice).toBeGreaterThan(lastPrice);

    // Explicit column alignment classes and transform-based depth bar
    expect(askRows[0].querySelector('.zr-orderbook-col-price')).toBeInTheDocument();
    expect(askRows[0].querySelector('.zr-orderbook-col-qty')).toBeInTheDocument();
    expect(askRows[0].querySelector('.zr-orderbook-col-cum')).toBeInTheDocument();
    const depthEl = askRows[0].querySelector('.zr-orderbook-depth') as HTMLElement | null;
    expect(depthEl?.style.transform).toMatch(/^scaleX\(/);
  });

  it('renders 2x3 strategy level summary strip, label toggle, and hides TopBar sticky price at top', async () => {
    renderSymbolDetail('/markets/BTCUSDT');

    const strip = await screen.findByTestId('strategy-level-strip');
    expect(strip).toHaveTextContent('롱 익절');
    expect(strip).toHaveTextContent('숏 익절');
    expect(strip).toHaveTextContent('롱 물타기');
    expect(strip).toHaveTextContent('숏 물타기');
    expect(strip).toHaveTextContent('롱 평단');
    expect(strip).toHaveTextContent('숏 평단');

    // Hero price is visible at top, so sticky TopBar price is NOT duplicated
    expect(screen.queryByTestId('topbar-sticky-price')).not.toBeInTheDocument();

    // Label toggle switches between 라벨 숨기기 and 라벨 보기
    const toggleBtn = screen.getByRole('button', { name: '라벨 숨기기' });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: '라벨 보기' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('navigates to /settings/strategy when split_strategies is true (never calling PUT /settings)', async () => {
    const putSettingsSpy = vi.fn();
    const spyingTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (urlStr.includes('/settings') && (init?.method ?? 'GET').toUpperCase() === 'PUT') {
        putSettingsSpy(urlStr);
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(spyingTransport);
    renderSymbolDetail('/markets/BTCUSDT');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '전략 요약' })).toBeInTheDocument();
    });

    // Wait for binance demo dashboard (split_strategies: true) to load
    await waitFor(() => {
      expect(screen.getByText(/롱 \$95,800/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '전략 요약' }));

    const editBtn = await screen.findByRole('button', { name: '전략 설정 수정하기' });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByText('STRATEGY_SETTINGS_ROUTE')).toBeInTheDocument();
    });
    expect(putSettingsSpy).not.toHaveBeenCalled();
  });

  it('renders S2-2b Strategy Summary strictly read-only for Guest role', async () => {
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderSymbolDetail('/markets/BTCUSDT');

    await waitFor(() => {
      expect(screen.getByText(/롱 \$95,800/)).toBeInTheDocument();
    });

    // Favorite toggle hidden for Guest
    expect(screen.queryByRole('button', { name: /즐겨찾기/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '전략 요약' }));

    await waitFor(() => {
      expect(screen.getByText(/1~3차 마틴게일 투입 미리보기/)).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /전략 설정 수정하기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /전략 설정 저장하기/ })).not.toBeInTheDocument();
  });

  it('opens trading chart helper bubble on candle click when enabled and stays hidden when disabled', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    chartTestBridge.clickListener = null;
    chartTestBridge.lastCandles = [];

    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    try {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      // 1) Enabled (default): clicking a candle shows helper bubble with OHLC
      const { unmount } = renderSymbolDetail('/markets/BTCUSDT');

      await waitFor(() => {
        expect(chartTestBridge.clickListener).not.toBeNull();
        expect(chartTestBridge.lastCandles.length).toBeGreaterThan(0);
      });

      const targetTime = chartTestBridge.lastCandles[chartTestBridge.lastCandles.length - 1].time;
      act(() => {
        chartTestBridge.clickListener?.({ time: targetTime, point: { x: 180, y: 120 } });
      });

      const bubble = await screen.findByTestId('trading-chart-helper-bubble');
      expect(bubble).toHaveTextContent('KST');
      expect(bubble).toHaveTextContent('종');

      // Closing via close button hides bubble
      fireEvent.click(screen.getByRole('button', { name: '말풍선 닫기' }));
      expect(screen.queryByTestId('trading-chart-helper-bubble')).not.toBeInTheDocument();

      unmount();

      // 2) Disabled via preferences: clicking a candle keeps bubble hidden
      window.localStorage.setItem(
        STORAGE_KEYS.UI_PREFERENCES,
        JSON.stringify({ chartHelperEnabled: false }),
      );
      chartTestBridge.clickListener = null;
      chartTestBridge.lastCandles = [];

      renderSymbolDetail('/markets/BTCUSDT');
      await waitFor(() => {
        expect(chartTestBridge.clickListener).not.toBeNull();
        expect(chartTestBridge.lastCandles.length).toBeGreaterThan(0);
      });

      act(() => {
        chartTestBridge.clickListener?.({
          time: chartTestBridge.lastCandles[chartTestBridge.lastCandles.length - 1].time,
          point: { x: 180, y: 120 },
        });
      });

      expect(screen.queryByTestId('trading-chart-helper-bubble')).not.toBeInTheDocument();
    } finally {
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });
});
