import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/app/ThemeProvider';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';

const inflectionChartBridge: {
  clickListener: ((param: { time?: number; point?: { x: number; y: number } }) => void) | null;
  visibleLogicalRangeListener: ((range: { from: number; to: number } | null) => void) | null;
  lastCandles: Array<{ time: number }>;
  setVisibleLogicalRangeCalls: Array<{ from: number; to: number }>;
  setVisibleRangeCalls: Array<{ from: unknown; to: unknown }>;
  visibleRangeToReturn: { from: number; to: number } | null;
  visibleLogicalRangeToReturn: { from: number; to: number } | null;
} = {
  clickListener: null,
  visibleLogicalRangeListener: null,
  lastCandles: [],
  setVisibleLogicalRangeCalls: [],
  setVisibleRangeCalls: [],
  visibleRangeToReturn: { from: 1_700_000_000, to: 1_700_000_900 },
  visibleLogicalRangeToReturn: { from: 420, to: 505 },
};

vi.mock('lightweight-charts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lightweight-charts')>();
  return {
    ...actual,
    createChart: vi.fn(() => {
      const makeSeries = () => ({
        setData: vi.fn((data: Array<{ time: number }>) => {
          if (data.length > 0) inflectionChartBridge.lastCandles = data;
        }),
        update: vi.fn(),
        setMarkers: vi.fn(),
        createPriceLine: vi.fn(() => ({})),
        removePriceLine: vi.fn(),
        applyOptions: vi.fn(),
      });
      return {
        addCandlestickSeries: vi.fn(() => makeSeries()),
        addLineSeries: vi.fn(() => makeSeries()),
        removeSeries: vi.fn(),
        applyOptions: vi.fn(),
        priceScale: vi.fn(() => ({ applyOptions: vi.fn() })),
        timeScale: vi.fn(() => ({
          subscribeVisibleLogicalRangeChange: vi.fn(
            (cb: typeof inflectionChartBridge.visibleLogicalRangeListener) => {
              inflectionChartBridge.visibleLogicalRangeListener = cb;
            },
          ),
          unsubscribeVisibleLogicalRangeChange: vi.fn(() => {
            inflectionChartBridge.visibleLogicalRangeListener = null;
          }),
          timeToCoordinate: vi.fn(() => 180),
          fitContent: vi.fn(),
          getVisibleRange: vi.fn(() => inflectionChartBridge.visibleRangeToReturn),
          setVisibleRange: vi.fn((range: { from: unknown; to: unknown }) => {
            inflectionChartBridge.setVisibleRangeCalls.push(range);
          }),
          getVisibleLogicalRange: vi.fn(() => inflectionChartBridge.visibleLogicalRangeToReturn),
          setVisibleLogicalRange: vi.fn((range: { from: number; to: number }) => {
            inflectionChartBridge.setVisibleLogicalRangeCalls.push(range);
          }),
        })),
        subscribeClick: vi.fn((cb: typeof inflectionChartBridge.clickListener) => {
          inflectionChartBridge.clickListener = cb;
        }),
        unsubscribeClick: vi.fn(() => {
          inflectionChartBridge.clickListener = null;
        }),
        remove: vi.fn(),
      };
    }),
  };
});
import {
  setCustomFetchTransport,
  type FetchTransport,
} from '@/core/network/httpClient';
import {
  mockFetchTransport,
  resetMockServer,
  setMockSession,
} from '@/core/network/mockServer';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import type { CandleBar } from '@/types/domain';
import {
  InflectionPage,
  computeTrendVerdict,
  detectPivots,
  mergeCandlesAscending,
  normalizeCandlesToPercent,
  type PivotPoint,
} from '../index';

function makeBar(
  idx: number,
  high: number,
  low: number,
  close?: number,
  open?: number,
): CandleBar {
  const mid = (high + low) / 2;
  return {
    time: 1_700_000_000 + idx * 900,
    open: open ?? mid,
    high,
    low,
    close: close ?? mid,
  };
}

function makeWaveCandles(prices: number[]): CandleBar[] {
  return prices.map((p, idx) => makeBar(idx, p + 1, p - 1, p, p));
}

function renderInflectionPage(initialEntry = '/inflection') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ThemeProvider>
        <UserPreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <Routes>
                  <Route path="/inflection" element={<InflectionPage />} />
                  <Route path="/markets" element={<div>Markets Route</div>} />
                </Routes>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('pivotDetector pure algorithms', () => {
  describe('detectPivots (cv() specification)', () => {
    it('detects standard peaks and troughs for n = 3', () => {
      // Peak at idx 4 (120), trough at idx 10 (80), peak at idx 16 (130)
      const prices = [
        100, 105, 110, 115, 120, 114, 108, 100, 92, 86, 80, 88, 96, 104, 112, 122, 130, 124,
        118, 112, 106,
      ];
      const candles = makeWaveCandles(prices);
      const pivots = detectPivots(candles, 3);

      expect(pivots.map((p) => ({ index: p.index, type: p.type, price: p.price }))).toEqual([
        { index: 4, type: 'high', price: 121 },
        { index: 10, type: 'low', price: 79 },
        { index: 16, type: 'high', price: 131 },
      ]);

      expect(pivots[0].changePctFromPrev).toBeNull();
      expect(pivots[1].changePctFromPrev).toBeCloseTo(((79 - 121) / 121) * 100, 6);
      expect(pivots[2].changePctFromPrev).toBeCloseTo(((131 - 79) / 79) * 100, 6);
    });

    it('detects standard peaks and troughs for n = 5 and n = 10', () => {
      // Build a clean triangular wave with period 24 (peaks at 12, 36; trough at 24)
      const prices: number[] = [];
      for (let i = 0; i <= 48; i += 1) {
        const phase = i % 24;
        const val = phase <= 12 ? 100 + phase * 2 : 100 + (24 - phase) * 2;
        prices.push(val);
      }
      const candles = makeWaveCandles(prices);

      const pivots5 = detectPivots(candles, 5);
      expect(pivots5.map((p) => ({ index: p.index, type: p.type }))).toEqual([
        { index: 12, type: 'high' },
        { index: 24, type: 'low' },
        { index: 36, type: 'high' },
      ]);

      const pivots10 = detectPivots(candles, 10);
      expect(pivots10.map((p) => ({ index: p.index, type: p.type }))).toEqual([
        { index: 12, type: 'high' },
        { index: 24, type: 'low' },
        { index: 36, type: 'high' },
      ]);
    });

    it('returns empty array when candles length < 2 * n + 1', () => {
      const candles = makeWaveCandles([100, 105, 110, 105, 100, 95]); // 6 bars < 7 for n=3
      expect(detectPivots(candles, 3)).toEqual([]);
    });

    it('selects the FIRST bar on a flat top and flat bottom', () => {
      // Flat top at indices 4, 5, 6 (price 120); flat bottom at indices 12, 13 (price 80)
      const prices = [
        100, 105, 110, 115, 120, 120, 120, 114, 108, 102, 95, 88, 80, 80, 86, 92, 98, 104,
      ];
      const candles = makeWaveCandles(prices);
      const pivots = detectPivots(candles, 3);

      expect(pivots).toHaveLength(2);
      expect(pivots[0].type).toBe('high');
      expect(pivots[0].index).toBe(4); // FIRST bar of flat top
      expect(pivots[1].type).toBe('low');
      expect(pivots[1].index).toBe(12); // FIRST bar of flat bottom
    });

    it('prioritizes high when a single wide bar satisfies both local high and local low', () => {
      // Bars 0..8 all around high=105, low=95 except bar 4 which is wide: high=130, low=70
      const candles: CandleBar[] = [
        makeBar(0, 105, 95),
        makeBar(1, 105, 95),
        makeBar(2, 105, 95),
        makeBar(3, 105, 95),
        makeBar(4, 130, 70), // both local high AND local low for n=3
        makeBar(5, 105, 95),
        makeBar(6, 105, 95),
        makeBar(7, 105, 95),
        makeBar(8, 105, 95),
      ];

      const pivots = detectPivots(candles, 3);
      expect(pivots).toHaveLength(1);
      expect(pivots[0].index).toBe(4);
      expect(pivots[0].type).toBe('high');
      expect(pivots[0].price).toBe(130);
    });

    it('enforces strict high <-> low alternation and keeps extreme value (tie keeps earlier bar)', () => {
      // Two consecutive local highs with no local low between them:
      // idx 3: high=120, low=100; idx 7: high=125, low=100 -> must keep idx 7 (higher high 125)
      // Then idx 11: high=125, low=100 -> tie with 125, must keep earlier idx 7!
      const candles: CandleBar[] = [
        makeBar(0, 105, 100),
        makeBar(1, 105, 100),
        makeBar(2, 105, 100),
        makeBar(3, 120, 100), // candidate high 120
        makeBar(4, 105, 100),
        makeBar(5, 105, 100),
        makeBar(6, 105, 100),
        makeBar(7, 125, 100), // candidate high 125 -> replaces 120
        makeBar(8, 105, 100),
        makeBar(9, 105, 100),
        makeBar(10, 105, 100),
        makeBar(11, 125, 100), // candidate high 125 tie -> keeps earlier idx 7
        makeBar(12, 105, 100),
        makeBar(13, 105, 100),
        makeBar(14, 105, 100),
      ];

      const pivots = detectPivots(candles, 3);
      expect(pivots).toHaveLength(1);
      expect(pivots[0].type).toBe('high');
      expect(pivots[0].index).toBe(7);
      expect(pivots[0].price).toBe(125);
    });
  });

  describe('computeTrendVerdict (lv() specification)', () => {
    const mkPivots = (h1: number, l1: number, h2: number, l2: number): PivotPoint[] => [
      { index: 1, time: 100, type: 'high', price: h1, changePctFromPrev: null },
      { index: 2, time: 200, type: 'low', price: l1, changePctFromPrev: -10 },
      { index: 3, time: 300, type: 'high', price: h2, changePctFromPrev: 15 },
      { index: 4, time: 400, type: 'low', price: l2, changePctFromPrev: -8 },
    ];

    it('returns 상승 추세 (HH·HL) with tone success', () => {
      const v = computeTrendVerdict(mkPivots(100, 80, 115, 90));
      expect(v.label).toBe('상승 추세 (HH·HL)');
      expect(v.tone).toBe('success');
    });

    it('returns 하락 추세 (LH·LL) with tone danger', () => {
      const v = computeTrendVerdict(mkPivots(120, 95, 105, 80));
      expect(v.label).toBe('하락 추세 (LH·LL)');
      expect(v.tone).toBe('danger');
    });

    it('returns 확장 변동성 (HH·LL) with tone warning', () => {
      const v = computeTrendVerdict(mkPivots(100, 90, 120, 75));
      expect(v.label).toBe('확장 변동성 (HH·LL)');
      expect(v.tone).toBe('warning');
    });

    it('returns 수렴 구간 (LH·HL) with tone info', () => {
      const v = computeTrendVerdict(mkPivots(120, 75, 105, 88));
      expect(v.label).toBe('수렴 구간 (LH·HL)');
      expect(v.tone).toBe('info');
    });

    it('returns 데이터 수집 중 with tone neutral when < 2 highs or < 2 lows', () => {
      const v = computeTrendVerdict([
        { index: 1, time: 100, type: 'high', price: 100, changePctFromPrev: null },
        { index: 2, time: 200, type: 'low', price: 80, changePctFromPrev: -20 },
      ]);
      expect(v.label).toBe('데이터 수집 중');
      expect(v.tone).toBe('neutral');
    });
  });

  describe('normalizeCandlesToPercent & mergeCandlesAscending', () => {
    it('normalizes OHLC to percentage shifts relative to C_0 with 0% at index 0 close', () => {
      const candles: CandleBar[] = [
        { time: 100, open: 100, high: 110, low: 90, close: 100 },
        { time: 200, open: 105, high: 120, low: 95, close: 115 },
      ];
      const normalized = normalizeCandlesToPercent(candles);

      expect(normalized[0].close).toBe(0);
      expect(normalized[0].high).toBeCloseTo(10, 6);
      expect(normalized[0].low).toBeCloseTo(-10, 6);
      expect(normalized[1].open).toBeCloseTo(5, 6);
      expect(normalized[1].high).toBeCloseTo(20, 6);
      expect(normalized[1].low).toBeCloseTo(-5, 6);
      expect(normalized[1].close).toBeCloseTo(15, 6);
    });

    it('returns empty array when candles empty or C_0 <= 0', () => {
      expect(normalizeCandlesToPercent([])).toEqual([]);
      expect(
        normalizeCandlesToPercent([{ time: 100, open: 0, high: 0, low: 0, close: 0 }]),
      ).toEqual([]);
    });

    it('deduplicates, sorts ascending, and caps at maxBars keeping newest bars', () => {
      const existing: CandleBar[] = [
        makeBar(2, 102, 98, 100),
        makeBar(3, 103, 99, 101),
        makeBar(4, 104, 100, 102),
      ];
      const incoming: CandleBar[] = [
        makeBar(1, 101, 97, 99),
        makeBar(2, 109, 98, 105), // updated duplicate at idx 2
        makeBar(0, 100, 96, 98),
      ];

      const merged = mergeCandlesAscending(existing, incoming, 4);
      expect(merged).toHaveLength(4);
      expect(merged.map((b) => b.time)).toEqual([
        1_700_000_000 + 1 * 900,
        1_700_000_000 + 2 * 900,
        1_700_000_000 + 3 * 900,
        1_700_000_000 + 4 * 900,
      ]);
      // Incoming update at idx 2 wins
      expect(merged[1].close).toBe(105);
    });
  });
});

describe('InflectionPage component', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setMockSession({
      role: 'admin',
      username: 'tester',
      local: true,
      csrf: 'test-csrf',
    });
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  it('pins ?symbol=SOLUSDT as primarySymbol and includes it in HUD chips', async () => {
    renderInflectionPage('/inflection?symbol=SOLUSDT');

    await waitFor(() => {
      const solChip = screen.getByTestId('hud-chip-SOLUSDT');
      expect(solChip).toBeInTheDocument();
      expect(solChip).toHaveAttribute('data-primary', 'true');
    });

    expect(screen.getByTestId('hud-chip-BTCUSDT')).toHaveAttribute('data-primary', 'false');
    expect(screen.getByTestId('hud-chip-ETHUSDT')).toHaveAttribute('data-primary', 'false');

    // Persisted to INFLECTION_SELECTED_GLOBAL
    const saved = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL) || '[]',
    ) as string[];
    expect(saved).toContain('SOLUSDT');
  });

  it('switches wave <-> % mode and displays the C_0 recalculation caption in % mode', async () => {
    renderInflectionPage('/inflection');

    await waitFor(() => {
      expect(screen.getByText(/로드된 봉 500 \/ 3,000/)).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/기준 시점\(C₀\) 대비 변동률/),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '% 비교' }));

    expect(
      screen.getByText('기준 시점(C₀) 대비 변동률 (과거 데이터 로드 시 재계산)'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '파동' }));
    expect(
      screen.queryByText(/기준 시점\(C₀\) 대비 변동률/),
    ).not.toBeInTheDocument();
  });

  it('switches primary symbol on chip click, dims siblings on hover, and triggers backfill with end_time', async () => {
    const requestedUrls: string[] = [];
    const spyTransport: FetchTransport = async (input, init) => {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      requestedUrls.push(urlStr);
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(spyTransport);

    renderInflectionPage('/inflection');

    await waitFor(() => {
      expect(screen.getByText(/로드된 봉 500 \/ 3,000/)).toBeInTheDocument();
    });

    const btcChip = screen.getByTestId('hud-chip-BTCUSDT');
    const ethChip = screen.getByTestId('hud-chip-ETHUSDT');

    expect(btcChip).toHaveAttribute('data-primary', 'true');
    expect(ethChip).toHaveAttribute('data-primary', 'false');

    // Hover ETH chip -> ETH focused, BTC dimmed
    fireEvent.mouseEnter(ethChip);
    expect(ethChip).toHaveAttribute('data-focused', 'true');
    expect(btcChip).toHaveAttribute('data-dimmed', 'true');

    // Mouse leave -> restores all
    fireEvent.mouseLeave(ethChip);
    expect(ethChip).toHaveAttribute('data-focused', 'false');
    expect(btcChip).toHaveAttribute('data-dimmed', 'false');

    // Click ETH chip -> switches primarySymbol to ETHUSDT
    const ethMainBtn = within(ethChip).getByRole('button', {
      name: /^ETH/,
      pressed: false,
    });
    fireEvent.click(ethMainBtn);
    expect(ethChip).toHaveAttribute('data-primary', 'true');
    expect(btcChip).toHaveAttribute('data-primary', 'false');

    // Click [과거] -> triggers backfill with end_time and grows loaded bars from 500 to 1,000
    const backfillBtn = screen.getByRole('button', { name: /^과거$/ });
    fireEvent.click(backfillBtn);

    await waitFor(() => {
      const backfillReqs = requestedUrls.filter(
        (u) => u.includes('/api/market/candles') && u.includes('end_time='),
      );
      expect(backfillReqs.length).toBeGreaterThanOrEqual(2);
    });

    await waitFor(() => {
      expect(screen.getByText(/로드된 봉 1,000 \/ 3,000/)).toBeInTheDocument();
    });
  });

  it('renders collapsible pivot summary with trend verdict badges and toggles open/closed', async () => {
    renderInflectionPage('/inflection');

    await waitFor(() => {
      expect(screen.getByText(/로드된 봉 500 \/ 3,000/)).toBeInTheDocument();
    });

    const summaryList = screen.getByTestId('pivot-summary-list');
    expect(summaryList).toBeInTheDocument();

    // Every selected symbol has a trend verdict badge rendered inside summary
    const verdictPattern =
      /상승 추세 \(HH·HL\)|하락 추세 \(LH·LL\)|확장 변동성 \(HH·LL\)|수렴 구간 \(LH·HL\)|데이터 수집 중/;
    const verdictBadges = within(summaryList).getAllByText(verdictPattern);
    expect(verdictBadges.length).toBe(2);

    // Toggle collapse
    const toggleBtn = screen.getByRole('button', { name: /변곡점 요약/ });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('pivot-summary-list')).not.toBeInTheDocument();

    // Toggle reopen
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('pivot-summary-list')).toBeInTheDocument();
  });

  it('opens Symbol Picker BottomSheet, toggles favorites, and adds a new symbol', async () => {
    renderInflectionPage('/inflection');

    await waitFor(() => {
      expect(screen.getByTestId('hud-chip-BTCUSDT')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /종목 선택/ }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('비교할 종목 선택')).toBeInTheDocument();

    // Search for SOL
    const searchInput = within(dialog).getByLabelText('비교 종목 검색');
    fireEvent.change(searchInput, { target: { value: 'SOL' } });

    const solSelectBtn = await within(dialog).findByRole('button', {
      name: /SOL\s+Crypto/,
    });
    fireEvent.click(solSelectBtn);

    // Toggle favorite on SOLUSDT
    const solFavBtn = within(dialog).getByRole('button', {
      name: /SOL 즐겨찾기 추가/,
    });
    fireEvent.click(solFavBtn);

    fireEvent.click(within(dialog).getByRole('button', { name: /선택 완료/ }));

    await waitFor(() => {
      expect(screen.getByTestId('hud-chip-SOLUSDT')).toBeInTheDocument();
    });

    const savedFavs = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.INFLECTION_FAVORITES_GLOBAL) || '[]',
    ) as string[];
    expect(savedFavs).toContain('SOLUSDT');
  });

  it('renders mobile 1-row filter summary and toggles filter panel open/closed', async () => {
    renderInflectionPage('/inflection');

    await waitFor(() => {
      expect(screen.getByTestId('inf-mobile-filter-summary')).toHaveTextContent(
        '15m / 파동 / 캔들+라인 / n=5',
      );
    });

    const body = screen.getByTestId('inf-controls-body');
    const filterBtn = screen.getByRole('button', { name: '필터', hidden: true });
    expect(filterBtn).toHaveAttribute('aria-expanded', 'false');
    expect(body).toHaveAttribute('data-expanded', 'false');

    fireEvent.click(filterBtn);
    expect(filterBtn).toHaveAttribute('aria-expanded', 'true');
    expect(body).toHaveAttribute('data-expanded', 'true');

    fireEvent.click(filterBtn);
    expect(filterBtn).toHaveAttribute('aria-expanded', 'false');
    expect(body).toHaveAttribute('data-expanded', 'false');
  });

  it('opens inflection chart helper bubble on click when enabled and stays hidden when disabled', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origUserAgent = navigator.userAgent;
    inflectionChartBridge.clickListener = null;
    inflectionChartBridge.lastCandles = [];

    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 Chrome/120.0.0.0',
    });
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    try {
      const { unmount } = renderInflectionPage('/inflection');

      await waitFor(() => {
        expect(inflectionChartBridge.clickListener).not.toBeNull();
        expect(inflectionChartBridge.lastCandles.length).toBeGreaterThan(0);
      });

      const targetTime =
        inflectionChartBridge.lastCandles[inflectionChartBridge.lastCandles.length - 1].time;
      act(() => {
        inflectionChartBridge.clickListener?.({ time: targetTime, point: { x: 160, y: 110 } });
      });

      const bubble = await screen.findByTestId('inflection-chart-helper-bubble');
      expect(bubble).toHaveTextContent('KST');
      expect(bubble).toHaveTextContent('BTC');

      unmount();

      // Disabled via preferences
      window.localStorage.setItem(
        STORAGE_KEYS.UI_PREFERENCES,
        JSON.stringify({ chartHelperEnabled: false }),
      );
      inflectionChartBridge.clickListener = null;
      inflectionChartBridge.lastCandles = [];

      renderInflectionPage('/inflection');
      await waitFor(() => {
        expect(inflectionChartBridge.clickListener).not.toBeNull();
        expect(inflectionChartBridge.lastCandles.length).toBeGreaterThan(0);
      });

      act(() => {
        inflectionChartBridge.clickListener?.({
          time: inflectionChartBridge.lastCandles[inflectionChartBridge.lastCandles.length - 1].time,
          point: { x: 160, y: 110 },
        });
      });

      expect(screen.queryByTestId('inflection-chart-helper-bubble')).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: origUserAgent,
      });
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });

  it('frames initial 500-bar load to recent 80 bars + 6 right offset and resets on interval switch', async () => {
    const origResizeObserver = window.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origUserAgent = navigator.userAgent;
    inflectionChartBridge.visibleLogicalRangeListener = null;
    inflectionChartBridge.lastCandles = [];
    inflectionChartBridge.setVisibleLogicalRangeCalls = [];
    inflectionChartBridge.setVisibleRangeCalls = [];

    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 Chrome/120.0.0.0',
    });
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    try {
      renderInflectionPage('/inflection');

      // Initial 500 bars loaded -> framed to recent 80 bars (from=420, to=505)
      await waitFor(() => {
        expect(inflectionChartBridge.setVisibleLogicalRangeCalls.length).toBeGreaterThanOrEqual(1);
      });
      expect(inflectionChartBridge.setVisibleLogicalRangeCalls[0]).toEqual({
        from: 420,
        to: 505,
      });
      // Initial entry must never lock onto a tiny pendingVisibleRange via setVisibleRange
      expect(inflectionChartBridge.setVisibleRangeCalls).toHaveLength(0);

      // Switching timeframe resets initial viewport again
      const callsBeforeSwitch = inflectionChartBridge.setVisibleLogicalRangeCalls.length;
      fireEvent.click(screen.getByRole('button', { name: '1h', hidden: true }));

      await waitFor(() => {
        expect(inflectionChartBridge.setVisibleLogicalRangeCalls.length).toBeGreaterThan(
          callsBeforeSwitch,
        );
      });
      const latestCall =
        inflectionChartBridge.setVisibleLogicalRangeCalls[
          inflectionChartBridge.setVisibleLogicalRangeCalls.length - 1
        ];
      expect(latestCall).toEqual({ from: 420, to: 505 });
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: origUserAgent,
      });
      window.ResizeObserver = origResizeObserver;
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });
});
