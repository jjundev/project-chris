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
  crosshairMoveListener:
    | ((param: { time?: number; point?: { x: number; y: number } }) => void)
    | null;
  lastCandles: Array<{ time: number }>;
  volumeApplyOptions: ReturnType<typeof vi.fn> | null;
  chartApplyOptions: ReturnType<typeof vi.fn> | null;
  candleSeriesOptions: Record<string, unknown> | null;
  lineSeriesOptions: Record<string, unknown> | null;
} = {
  crosshairMoveListener: null,
  lastCandles: [],
  volumeApplyOptions: null,
  chartApplyOptions: null,
  candleSeriesOptions: null,
  lineSeriesOptions: null,
};

vi.mock('lightweight-charts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lightweight-charts')>();
  return {
    ...actual,
    createChart: vi.fn(() => {
      const makeSeries = (recordCandles = false) => {
        const applyOptions = vi.fn();
        return {
          setData: vi.fn((data: Array<{ time: number }>) => {
            if (recordCandles) {
              chartTestBridge.lastCandles = data;
            }
          }),
          update: vi.fn(),
          setMarkers: vi.fn(),
          createPriceLine: vi.fn(() => ({})),
          removePriceLine: vi.fn(),
          priceToCoordinate: vi.fn(() => 100),
          priceScale: vi.fn(() => ({ applyOptions: vi.fn() })),
          applyOptions,
        };
      };
      const candleSeries = makeSeries(true);
      const lineSeries = makeSeries(false);
      const volumeSeries = makeSeries(false);
      const chartApplyOptions = vi.fn();
      chartTestBridge.volumeApplyOptions = volumeSeries.applyOptions;
      chartTestBridge.chartApplyOptions = chartApplyOptions;

      return {
        addCandlestickSeries: vi.fn((opts?: Record<string, unknown>) => {
          chartTestBridge.candleSeriesOptions = opts ?? null;
          return candleSeries;
        }),
        addLineSeries: vi.fn((opts?: Record<string, unknown>) => {
          chartTestBridge.lineSeriesOptions = opts ?? null;
          return lineSeries;
        }),
        addHistogramSeries: vi.fn(() => volumeSeries),
        applyOptions: chartApplyOptions,
        priceScale: vi.fn(() => ({ applyOptions: vi.fn() })),
        timeScale: vi.fn(() => ({
          subscribeVisibleLogicalRangeChange: vi.fn(),
          unsubscribeVisibleLogicalRangeChange: vi.fn(),
          timeToCoordinate: vi.fn(() => 180),
          getVisibleRange: vi.fn(() => null),
          scrollToRealTime: vi.fn(),
        })),
        subscribeCrosshairMove: vi.fn((cb: typeof chartTestBridge.crosshairMoveListener) => {
          chartTestBridge.crosshairMoveListener = cb;
        }),
        unsubscribeCrosshairMove: vi.fn(() => {
          chartTestBridge.crosshairMoveListener = null;
        }),
        remove: vi.fn(),
      };
    }),
  };
});

import {
  calcDivergencePct,
  computeOrderbookLevels,
  computePeriodDelta,
  computeTooltipSide,
  findVisibleHighLow,
  formatCompactVolume,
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
      makeFill('f-before', 'LONG', 500),
      makeFill('f1', 'LONG', 1100),
      makeFill('f2', 'LONG', 1500),
      makeFill('f3', 'SHORT', 1200),
      makeFill('f4', 'LONG', 2900),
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
    expect(ob.asks.map((r) => r.price)).toEqual(['101.50', '101.00', '100.50']);
    expect(ob.asks.map((r) => r.cumulative)).toEqual(['3.6', '3.3', '1.1']);
    expect(ob.bids.map((r) => r.price)).toEqual(['100.00', '99.50']);
    expect(ob.bids.map((r) => r.cumulative)).toEqual(['1.5', '4']);

    expect(ob.spread).toBe('0.5');
    expect(calcDivergencePct('105', '100')?.toFixed(2)).toBe('5.00');
  });

  it('computes period delta, visible high/low, tooltip side flip, and compact volume', () => {
    const candles: CandleBar[] = [
      { time: 1000, open: 100, high: 104, low: 98, close: 102, volume: 120 },
      { time: 2000, open: 102, high: 115, low: 101, close: 110, volume: 25000 },
      { time: 3000, open: 110, high: 112, low: 92, close: 95, volume: 125_000_000 },
    ];

    const delta = computePeriodDelta(candles, '108');
    expect(delta?.direction).toBe('up');
    expect(delta?.delta.toFixed(2)).toBe('8.00');
    expect(delta?.deltaPct.toFixed(2)).toBe('8.00');

    const hlAll = findVisibleHighLow(candles, null, null);
    expect(hlAll?.highBar.time).toBe(2000);
    expect(hlAll?.lowBar.time).toBe(3000);

    const hlSlice = findVisibleHighLow(candles, 1000, 2000);
    expect(hlSlice?.highBar.time).toBe(2000);
    expect(hlSlice?.lowBar.time).toBe(1000);

    // Right half crosshair -> card flips to left; left half crosshair -> card flips to right
    expect(computeTooltipSide(280, 360, 176)).toMatchObject({ side: 'left' });
    expect(computeTooltipSide(80, 360, 176)).toMatchObject({ side: 'right' });

    expect(formatCompactVolume(125_000_000)).toBe('1.25억');
    expect(formatCompactVolume(25_400)).toBe('2.54만');
    expect(formatCompactVolume(842.5)).toBe('842.5');
    expect(formatCompactVolume(undefined)).toBe('-');
  });

  it('selects wick extremes in candle mode and close extremes in line mode in findVisibleHighLow()', () => {
    const flashWickCandles: CandleBar[] = [
      { time: 1000, open: 100, high: 104, low: 94, close: 95 },
      { time: 2000, open: 95, high: 111, low: 95, close: 110 },
      { time: 3000, open: 110, high: 125, low: 80, close: 102 },
      { time: 4000, open: 102, high: 105, low: 94, close: 95 },
    ];

    const candleHL = findVisibleHighLow(flashWickCandles, null, null, 'candle');
    expect(candleHL?.highBar.time).toBe(3000);
    expect(candleHL?.lowBar.time).toBe(3000);

    const defaultHL = findVisibleHighLow(flashWickCandles, null, null);
    expect(defaultHL?.highBar.time).toBe(3000);
    expect(defaultHL?.lowBar.time).toBe(3000);

    const lineHL = findVisibleHighLow(flashWickCandles, null, null, 'line');
    expect(lineHL?.highBar.time).toBe(2000);
    expect(lineHL?.highBar.close).toBe(110);
    // Tied lowest close (95 at time 1000 & 4000) selects the most recent (rightmost) bar
    expect(lineHL?.lowBar.time).toBe(4000);
    expect(lineHL?.lowBar.close).toBe(95);
  });
});

describe('OrderbookView & SymbolDetailPage (Toss Chart Redesign)', () => {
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
    chartTestBridge.candleSeriesOptions = null;
    chartTestBridge.lineSeriesOptions = null;
    chartTestBridge.chartApplyOptions = null;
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
    const firstPrice = Number(askRows[0].textContent?.split('.')[0].replace(/[^\d]/g, ''));
    const lastPrice = Number(
      askRows[askRows.length - 1].textContent?.split('.')[0].replace(/[^\d]/g, ''),
    );
    expect(firstPrice).toBeGreaterThan(lastPrice);

    expect(askRows[0].querySelector('.zr-orderbook-col-price')).toBeInTheDocument();
    expect(askRows[0].querySelector('.zr-orderbook-col-qty')).toBeInTheDocument();
    expect(askRows[0].querySelector('.zr-orderbook-col-cum')).toBeInTheDocument();
    const depthEl = askRows[0].querySelector('.zr-orderbook-depth') as HTMLElement | null;
    expect(depthEl?.style.transform).toMatch(/^scaleX\(/);
  });

  it('renders Toss Hero header, period delta, underline tabs, 2x3 level strip, and detailed chart toggle', async () => {
    renderSymbolDetail('/markets/BTCUSDT');

    // Hero displays Korean subtitle, ticker badge, and period delta
    const deltaEl = await screen.findByTestId('hero-period-delta');
    expect(deltaEl).toHaveTextContent('15m 구간 기준');
    expect(screen.queryByTestId('topbar-sticky-price')).not.toBeInTheDocument();

    // 4 underline tabs in bot-priority order
    expect(screen.getByRole('tab', { name: '차트' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '전략' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '호가' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '체결' })).toBeInTheDocument();

    // 2x3 strategy level summary strip remains visible under chart tab
    const strip = await screen.findByTestId('strategy-level-strip');
    expect(strip).toHaveTextContent('롱 익절');
    expect(strip).toHaveTextContent('숏 익절');
    expect(strip).toHaveTextContent('롱 물타기');
    expect(strip).toHaveTextContent('숏 물타기');
    expect(strip).toHaveTextContent('롱 평단');
    expect(strip).toHaveTextContent('숏 평단');

    // Detailed chart is OFF by default; turning it ON reveals label & view controls
    const detailedBtn = screen.getByTestId('toggle-detailed-chart');
    expect(detailedBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('detailed-chart-controls')).not.toBeInTheDocument();

    fireEvent.click(detailedBtn);
    expect(detailedBtn).toHaveAttribute('aria-pressed', 'true');
    const labelToggle = await screen.findByRole('button', { name: '라벨 숨기기' });
    expect(labelToggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(labelToggle);
    expect(screen.getByRole('button', { name: '라벨 보기' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('toggles Candlestick <-> Line mode and persists chart view settings in localStorage', async () => {
    const { unmount } = renderSymbolDetail('/markets/BTCUSDT');

    const typeToggle = await screen.findByTestId('toggle-chart-type');
    expect(typeToggle).toHaveAttribute('aria-pressed', 'false');
    expect(typeToggle).toHaveAttribute('aria-label', '라인 차트로 전환');

    fireEvent.click(typeToggle);
    expect(typeToggle).toHaveAttribute('aria-pressed', 'true');
    expect(typeToggle).toHaveAttribute('aria-label', '캔들 차트로 전환');

    fireEvent.click(screen.getByTestId('toggle-detailed-chart'));

    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.TRADING_CHART_VIEW) || '{}');
    expect(saved).toEqual({ chartType: 'line', detailedChart: true });

    unmount();

    // Re-mounting restores persisted line + detailed state
    renderSymbolDetail('/markets/ETHUSDT');
    expect(await screen.findByTestId('toggle-chart-type')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('toggle-detailed-chart')).toHaveAttribute('aria-pressed', 'true');
  });

  it('navigates to /settings/strategy from Strategy tab when split_strategies is true (never calling PUT /settings)', async () => {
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
      expect(screen.getByText(/롱 \$95,800/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: '전략' }));

    const editBtn = await screen.findByRole('button', { name: '전략 설정 수정하기' });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByText('STRATEGY_SETTINGS_ROUTE')).toBeInTheDocument();
    });
    expect(putSettingsSpy).not.toHaveBeenCalled();
  });

  it('switches to Orderbook and Fills inline tabs cleanly', async () => {
    renderSymbolDetail('/markets/BTCUSDT');

    fireEvent.click(screen.getByRole('tab', { name: '호가' }));
    expect(await screen.findByTestId('symbol-orderbook-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '체결' }));
    const fillsPanel = await screen.findByTestId('symbol-fills-panel');
    expect(fillsPanel).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '전체 체결 내역 보기' }));
    await waitFor(() => {
      expect(screen.getByText('FILLS_ROUTE')).toBeInTheDocument();
    });
  });

  it('renders Strategy tab strictly read-only for Guest role', async () => {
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

    expect(screen.queryByRole('button', { name: /즐겨찾기/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '전략' }));

    await waitFor(() => {
      expect(screen.getByText(/1~3차 마틴게일 투입 미리보기/)).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /전략 설정 수정하기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /전략 설정 저장하기/ })).not.toBeInTheDocument();
  });

  it('shows auto-flipping Toss scrub OHLCV tooltip on crosshair move when enabled and hides when disabled', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    chartTestBridge.crosshairMoveListener = null;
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

      const { unmount } = renderSymbolDetail('/markets/BTCUSDT');

      await waitFor(() => {
        expect(chartTestBridge.crosshairMoveListener).not.toBeNull();
        expect(chartTestBridge.lastCandles.length).toBeGreaterThan(0);
      });

      const targetTime = chartTestBridge.lastCandles[chartTestBridge.lastCandles.length - 1].time;

      // Scrub on right side -> card renders on left side
      act(() => {
        chartTestBridge.crosshairMoveListener?.({ time: targetTime, point: { x: 280, y: 120 } });
      });

      const tooltip = await screen.findByTestId('trading-chart-scrub-tooltip');
      expect(tooltip).toHaveAttribute('data-side', 'left');
      expect(tooltip).toHaveTextContent('시작');
      expect(tooltip).toHaveTextContent('마지막');
      expect(tooltip).toHaveTextContent('거래량');
      expect(tooltip).toHaveTextContent('등락률');

      // Scrub on left side -> card flips to right side
      act(() => {
        chartTestBridge.crosshairMoveListener?.({ time: targetTime, point: { x: 60, y: 120 } });
      });
      expect(screen.getByTestId('trading-chart-scrub-tooltip')).toHaveAttribute('data-side', 'right');

      // Leaving chart clears tooltip
      act(() => {
        chartTestBridge.crosshairMoveListener?.({ time: undefined, point: undefined });
      });
      expect(screen.queryByTestId('trading-chart-scrub-tooltip')).not.toBeInTheDocument();

      unmount();

      // Disabled via preferences: scrub stays hidden
      window.localStorage.setItem(
        STORAGE_KEYS.UI_PREFERENCES,
        JSON.stringify({ chartHelperEnabled: false }),
      );
      chartTestBridge.crosshairMoveListener = null;
      chartTestBridge.lastCandles = [];

      renderSymbolDetail('/markets/BTCUSDT');
      await waitFor(() => {
        expect(chartTestBridge.crosshairMoveListener).not.toBeNull();
        expect(chartTestBridge.lastCandles.length).toBeGreaterThan(0);
      });

      act(() => {
        chartTestBridge.crosshairMoveListener?.({
          time: chartTestBridge.lastCandles[chartTestBridge.lastCandles.length - 1].time,
          point: { x: 180, y: 120 },
        });
      });

      expect(screen.queryByTestId('trading-chart-scrub-tooltip')).not.toBeInTheDocument();
    } finally {
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });

  it('plays left-to-right chart reveal curtain on load and timeframe switch, dismisses on pointerDown, and respects reduced motion', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origMatchMedia = window.matchMedia;

    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    window.matchMedia = vi.fn(() => ({
      matches: false,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    try {
      const { unmount } = renderSymbolDetail('/markets/BTCUSDT');

      // Initial candle load mounts the reveal curtain
      const firstCurtain = await screen.findByTestId('chart-reveal-curtain');
      expect(firstCurtain).toHaveAttribute('data-reveal-seq', '1');

      // Finishing CSS animation unmounts the curtain
      fireEvent.animationEnd(firstCurtain);
      expect(screen.queryByTestId('chart-reveal-curtain')).not.toBeInTheDocument();

      // Switching timeframe replays the reveal curtain with incremented seq
      fireEvent.click(screen.getByRole('button', { name: '1h' }));
      const secondCurtain = await screen.findByTestId('chart-reveal-curtain');
      expect(secondCurtain).toHaveAttribute('data-reveal-seq', '2');

      // Pointer interaction immediately dismisses the curtain without blocking input
      const viewport = secondCurtain.parentElement as HTMLElement;
      fireEvent.pointerDown(viewport);
      expect(screen.queryByTestId('chart-reveal-curtain')).not.toBeInTheDocument();

      unmount();

      // prefers-reduced-motion: reduce suppresses the reveal curtain entirely
      window.matchMedia = vi.fn(() => ({
        matches: true,
        media: '(prefers-reduced-motion: reduce)',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })) as unknown as typeof window.matchMedia;

      renderSymbolDetail('/markets/ETHUSDT');
      await screen.findByTestId('hero-period-delta');
      expect(screen.queryByTestId('chart-reveal-curtain')).not.toBeInTheDocument();
    } finally {
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      window.matchMedia = origMatchMedia;
    }
  });

  it('switches high/low callouts between wick extremes (최고/최저) and close extremes (종가 최고/종가 최저)', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origRaf = window.requestAnimationFrame;

    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof window.requestAnimationFrame;

    const flashWickTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(urlStr, 'http://localhost');
      if (parsed.pathname === '/api/market/candles') {
        return new Response(
          JSON.stringify({
            symbol: 'BTCUSDT',
            interval: '15m',
            candles: [
              { time: 1700000000, open: 880, high: 885, low: 878, close: 880, volume: 10 },
              { time: 1700000900, open: 880, high: 901, low: 880, close: 900, volume: 12 },
              { time: 1700001800, open: 900, high: 905, low: 860, close: 886, volume: 30 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };

    try {
      setCustomFetchTransport(flashWickTransport);
      renderSymbolDetail('/markets/BTCUSDT');

      const highCallout = await screen.findByTestId('chart-high-callout');
      const lowCallout = await screen.findByTestId('chart-low-callout');
      expect(highCallout).toHaveTextContent('최고 $905.00');
      expect(lowCallout).toHaveTextContent('최저 $860.00');

      // Switch to Line mode -> switches to close extremes & 종가 최고/종가 최저 labels
      fireEvent.click(screen.getByTestId('toggle-chart-type'));

      await waitFor(() => {
        expect(screen.getByTestId('chart-high-callout')).toHaveTextContent('종가 최고 $900.00');
        expect(screen.getByTestId('chart-low-callout')).toHaveTextContent('종가 최저 $880.00');
      });
    } finally {
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      window.requestAnimationFrame = origRaf;
    }
  });

  it('pins candle and line series to the right price scale even when detailedChart starts off', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origRaf = window.requestAnimationFrame;

    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof window.requestAnimationFrame;

    try {
      renderSymbolDetail('/markets/BTCUSDT');

      await waitFor(() => {
        expect(chartTestBridge.candleSeriesOptions).not.toBeNull();
        expect(chartTestBridge.lineSeriesOptions).not.toBeNull();
      });

      // Must explicitly pin to 'right' so lightweight-charts does not attach series to 'left'
      // when rightPriceScale.visible starts as false (detailedChart = false).
      expect(chartTestBridge.candleSeriesOptions?.priceScaleId).toBe('right');
      expect(chartTestBridge.lineSeriesOptions?.priceScaleId).toBe('right');

      // Toggling detailed chart ON must reveal the right price scale & time scale
      fireEvent.click(screen.getByTestId('toggle-detailed-chart'));

      await waitFor(() => {
        expect(chartTestBridge.chartApplyOptions).toHaveBeenCalledWith(
          expect.objectContaining({
            rightPriceScale: expect.objectContaining({ visible: true }),
            timeScale: expect.objectContaining({ visible: true }),
          }),
        );
      });
    } finally {
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      window.requestAnimationFrame = origRaf;
    }
  });
});
