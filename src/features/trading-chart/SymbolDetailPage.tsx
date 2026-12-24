import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CandlestickChart,
  Circle,
  CircleCheck,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  ColorType,
  CrosshairMode,
  createChart,
  LineStyle,
  type AutoscaleInfo,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
  type SeriesMarker,
  type UTCTimestamp,
} from 'lightweight-charts';
import type {
  CandleBar,
  CandleInterval,
  DashboardResponse,
  PairPosition,
  StrategyAllocationResponse,
  WatchlistItem,
  ZoneSymbolConfig,
} from '@/types/domain';
import {
  Badge,
  BrandStarIcon,
  Button,
  InflectionWaveIcon,
  NavigatingError,
  RollingNumber,
  Skeleton,
  SkeletonStatus,
  SymbolBadge,
  Tab,
  TopBar,
  useToast,
  type TabItem,
} from '@/components/ui';
import { useTheme } from '@/app/ThemeProvider';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { useMarks } from '@/core/realtime/MarksContext';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { subscribeMarketWs } from '@/core/realtime/wsManager';
import {
  readStoredTradingChartView,
  writeStoredTradingChartView,
  type TradingChartType,
} from '@/core/storage/storageKeys';
import {
  calcLegUnrealizedPnl,
  calcMartingalePreview,
  calcNextTrendCloseKst,
  calcUnitUsdt,
  formatPercent,
  formatPrice,
  formatQty,
  formatSignedUsdt,
  formatSymbolDisplay,
  getPriceDecimals,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';
import { getMarketSubtitle } from '@/features/markets/marketCatalog';
import {
  calcDivergencePct,
  computePeriodDelta,
  findVisibleHighLow,
  groupFillMarkersByCandle,
  layoutNonOverlappingBadges,
  resolveChartThemeColors,
} from './chartMath';
import { buildTradingCandleInspection } from './chartHelperMath';
import { OrderbookView } from './OrderbookView';
import { TossScrubTooltip } from './TossScrubTooltip';
import { SymbolStrategyPanel } from './SymbolStrategyPanel';
import { SymbolFillsPanel } from './SymbolFillsPanel';
import './tradingChart.css';

const CHART_INTERVALS: readonly CandleInterval[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
const BADGE_MIN_GAP_PX = 22;
const CHART_REVEAL_FALLBACK_MS = 920;

type SymbolDetailTab = 'chart' | 'strategy' | 'orderbook' | 'fills';

function parseSymbolDetailTab(raw: string | null): SymbolDetailTab {
  if (raw === 'strategy' || raw === 'orderbook' || raw === 'fills') {
    return raw;
  }
  return 'chart';
}

const SYMBOL_TABS: TabItem<SymbolDetailTab>[] = [
  { value: 'chart', label: '차트' },
  { value: 'strategy', label: '전략' },
  { value: 'orderbook', label: '호가' },
  { value: 'fills', label: '체결' },
];

interface StrategyLineDef {
  id: string;
  label: string;
  shortLabel: string;
  price: number;
  rawPrice: string;
  tone: 'success' | 'danger' | 'brand' | 'info' | 'warning';
  dashed: boolean;
}

interface ZoneBandRect {
  top: number;
  height: number;
}

interface OverlayBadgeState extends StrategyLineDef {
  adjustedY: number;
  divergenceText: string;
}

interface HighLowLabelState {
  high: { x: number; y: number; text: string } | null;
  low: { x: number; y: number; text: string } | null;
}

interface ScrubState {
  time: number;
  x: number;
  y: number | null;
}

interface CandleWsPayload {
  time?: number;
  open?: number | string;
  high?: number | string;
  low?: number | string;
  close?: number | string;
  volume?: number | string;
  closed?: boolean;
}

interface MarkWsPayload {
  price?: string;
}

function supportsChartCanvas(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof window.ResizeObserver === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return Boolean(typeof probe.getContext === 'function' && probe.getContext('2d'));
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SymbolDetailPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>();
  const symbol = (rawSymbol || 'BTCUSDT').trim().toUpperCase();

  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const { isAdmin } = useAuth();
  const { api, exchange, mode, activeAccount } = useScope();
  const { getMark, isMarkFresh, upsertLiveMark } = useMarks();
  const { prefs } = useUserPreferences();
  const { showToast } = useToast();

  // Persisted chart view state (#13)
  const initialChartView = useMemo(() => readStoredTradingChartView(), []);
  const [chartType, setChartType] = useState<TradingChartType>(initialChartView.chartType);
  const [detailedChart, setDetailedChart] = useState<boolean>(initialChartView.detailedChart);
  const [isTypeCrossfading, setIsTypeCrossfading] = useState(false);
  const [revealSeq, setRevealSeq] = useState(0);
  const [isRevealing, setIsRevealing] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseSymbolDetailTab(searchParams.get('tab'));
  const handleChangeTab = useCallback(
    (nextTab: SymbolDetailTab) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextTab === 'chart') {
            next.delete('tab');
          } else {
            next.set('tab', nextTab);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const [interval, setIntervalState] = useState<CandleInterval>('15m');
  const [fitAllLines, setFitAllLines] = useState(true);
  const [showLineLabels, setShowLineLabels] = useState(true);
  const [showTopBarPrice, setShowTopBarPrice] = useState(false);
  const [candles, setCandles] = useState<CandleBar[]>([]);
  const [isLoadingCandles, setIsLoadingCandles] = useState(true);
  const [candlesError, setCandlesError] = useState<string | null>(null);
  const [chartFallback, setChartFallback] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [allocation, setAllocation] = useState<StrategyAllocationResponse | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isInWatchlist, setIsInWatchlist] = useState(false);

  // Scrubbing tooltip state
  const [scrubState, setScrubState] = useState<ScrubState | null>(null);
  const [chartSize, setChartSize] = useState({ width: 340, height: 340 });

  // Inline Zone edit state (when Admin && split_strategies === false)
  const [editUnits, setEditUnits] = useState('');
  const [editGapPct, setEditGapPct] = useState('');
  const [editTpPct, setEditTpPct] = useState('');
  const [editMartingale, setEditMartingale] = useState('');
  const [isSavingStrategy, setIsSavingStrategy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Overlay layout state
  const [overlayBadges, setOverlayBadges] = useState<OverlayBadgeState[]>([]);
  const [zoneBand, setZoneBand] = useState<ZoneBandRect | null>(null);
  const [highLowLabels, setHighLowLabels] = useState<HighLowLabelState>({
    high: null,
    low: null,
  });

  const heroPriceRef = useRef<HTMLDivElement | null>(null);
  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const lineSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const highlightedVolTimeRef = useRef<number | null>(null);

  const fitAllLinesRef = useRef(fitAllLines);
  const detailedChartRef = useRef(detailedChart);
  const chartTypeRef = useRef(chartType);
  const strategyLinesRef = useRef<StrategyLineDef[]>([]);
  const candlesRef = useRef<CandleBar[]>(candles);
  const resolvedThemeRef = useRef(resolvedTheme);
  const chartHelperEnabledRef = useRef(prefs.chartHelperEnabled);
  const candlesReqSeqRef = useRef(0);
  const prevSymbolRef = useRef(symbol);
  const revealTimerRef = useRef<number | null>(null);

  const cancelReveal = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setIsRevealing(false);
  }, []);

  const triggerReveal = useCallback(() => {
    if (prefersReducedMotion()) {
      cancelReveal();
      return;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setRevealSeq((prev) => prev + 1);
    setIsRevealing(true);
    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null;
      setIsRevealing(false);
    }, CHART_REVEAL_FALLBACK_MS);
  }, [cancelReveal]);

  useEffect(() => cancelReveal, [cancelReveal]);

  fitAllLinesRef.current = fitAllLines;
  detailedChartRef.current = detailedChart;
  chartTypeRef.current = chartType;
  candlesRef.current = candles;
  resolvedThemeRef.current = resolvedTheme;
  chartHelperEnabledRef.current = prefs.chartHelperEnabled;

  // Persist chartType and detailedChart changes
  useEffect(() => {
    writeStoredTradingChartView({ chartType, detailedChart });
  }, [chartType, detailedChart]);

  // Clear scrub tooltip immediately if chart helper preference is disabled
  useEffect(() => {
    if (!prefs.chartHelperEnabled) {
      setScrubState(null);
    }
  }, [prefs.chartHelperEnabled]);

  // Reset per-symbol state when :symbol changes
  useEffect(() => {
    if (prevSymbolRef.current !== symbol) {
      prevSymbolRef.current = symbol;
      setIntervalState('15m');
      setCandles([]);
      setOverlayBadges([]);
      setZoneBand(null);
      setHighLowLabels({ high: null, low: null });
      setScrubState(null);
      highlightedVolTimeRef.current = null;
      cancelReveal();
    }
  }, [symbol, cancelReveal]);

  useEffect(() => {
    setScrubState(null);
    highlightedVolTimeRef.current = null;
  }, [symbol, interval]);

  // Show compact symbol & price in TopBar only after the hero block scrolls out of view
  useEffect(() => {
    const target = heroPriceRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setShowTopBarPrice(false);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setShowTopBarPrice(!entry.isIntersecting);
        }
      },
      { threshold: 0, rootMargin: '-56px 0px 0px 0px' },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [symbol]);

  // Countdown tick while Strategy tab is active
  useEffect(() => {
    if (activeTab !== 'strategy') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTab]);

  // Fetch watchlist favorite status
  useEffect(() => {
    let cancelled = false;
    api
      .get<{ items: WatchlistItem[] }>(`/api/watchlist?mode=${mode}`)
      .then((res) => {
        if (cancelled) return;
        const found = (res.items ?? []).find((w) => w.symbol.toUpperCase() === symbol);
        setIsInWatchlist(Boolean(found));
        setIsFavorite(Boolean(found?.favorite));
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [api, mode, symbol]);

  // Fetch account dashboard & strategy-allocations
  const loadAccountContext = useCallback(async () => {
    if (!activeAccount) {
      setDashboard(null);
      setAllocation(null);
      return;
    }
    const [dashRes, allocRes] = await Promise.allSettled([
      api.get<DashboardResponse>(
        `/api/accounts/${encodeURIComponent(activeAccount.id)}/dashboard?mode=${mode}&symbol=${encodeURIComponent(symbol)}`,
      ),
      api.get<StrategyAllocationResponse>(
        `/api/accounts/${encodeURIComponent(activeAccount.id)}/strategy-allocations?mode=${mode}`,
      ),
    ]);
    if (dashRes.status === 'fulfilled') {
      setDashboard(dashRes.value);
    }
    if (allocRes.status === 'fulfilled') {
      setAllocation(allocRes.value);
    }
  }, [api, activeAccount, mode, symbol]);

  useEffect(() => {
    void loadAccountContext();
  }, [loadAccountContext]);

  // Fetch candles whenever symbol, interval, exchange, or mode changes
  const fetchCandles = useCallback(async () => {
    const seq = ++candlesReqSeqRef.current;
    cancelReveal();
    setIsLoadingCandles(true);
    setCandlesError(null);

    try {
      const res = await api.get<{ candles: CandleBar[] }>(
        `/api/market/candles?mode=${mode}&symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=200`,
      );
      if (seq !== candlesReqSeqRef.current) return;
      const list = [...(res.candles ?? [])].sort((a, b) => a.time - b.time);
      setCandles(list);
      if (list.length > 0) {
        triggerReveal();
      }
    } catch (err) {
      if (seq !== candlesReqSeqRef.current) return;
      setCandlesError(err instanceof Error ? err.message : '캔들 데이터를 불러오지 못했어요.');
    } finally {
      if (seq === candlesReqSeqRef.current) {
        setIsLoadingCandles(false);
      }
    }
  }, [api, mode, symbol, interval, cancelReveal, triggerReveal]);

  useEffect(() => {
    void fetchCandles();
  }, [fetchCandles]);

  // Live mark & candle WebSocket subscriptions
  useEffect(() => {
    const unsubMark = subscribeMarketWs<MarkWsPayload>(
      {
        exchange,
        mode,
        symbol,
        channel: 'mark',
      },
      {
        onData: (env) => {
          const price = env.data?.price;
          if (!price || !isValidNumeric(price)) return;
          upsertLiveMark({
            symbol,
            price,
            exchange_time: env.exchange_time,
            received_at: Date.now(),
            live: true,
          });
        },
      },
    );

    const unsubCandle = subscribeMarketWs<CandleWsPayload>(
      {
        exchange,
        mode,
        symbol,
        channel: 'candle',
        interval,
        context: 'trading',
      },
      {
        onData: (env) => {
          const d = env.data;
          if (!d || typeof d.time !== 'number') return;
          const bar: CandleBar = {
            time: d.time,
            open: Number(d.open),
            high: Number(d.high),
            low: Number(d.low),
            close: Number(d.close),
            volume: d.volume !== undefined ? Number(d.volume) : undefined,
            closed: d.closed,
          };
          if (!Number.isFinite(bar.close)) return;

          if (candleSeriesRef.current) {
            try {
              candleSeriesRef.current.update({
                time: bar.time as UTCTimestamp,
                open: bar.open,
                high: bar.high,
                low: bar.low,
                close: bar.close,
              });
            } catch {
              // ignore out-of-order live bar updates
            }
          }

          if (lineSeriesRef.current) {
            try {
              lineSeriesRef.current.update({
                time: bar.time as UTCTimestamp,
                value: bar.close,
              });
            } catch {
              // ignore
            }
          }

          if (
            volumeSeriesRef.current &&
            bar.volume !== undefined &&
            Number.isFinite(bar.volume)
          ) {
            try {
              const colors = resolveChartThemeColors(resolvedThemeRef.current);
              volumeSeriesRef.current.update({
                time: bar.time as UTCTimestamp,
                value: bar.volume,
                color:
                  highlightedVolTimeRef.current === bar.time
                    ? colors.volumeActive
                    : colors.volumeDefault,
              });
            } catch {
              // ignore
            }
          }

          setCandles((prev) => {
            if (prev.length === 0) return [bar];
            const last = prev[prev.length - 1];
            if (bar.time === last.time) {
              return [...prev.slice(0, -1), bar];
            }
            if (bar.time > last.time) {
              return [...prev, bar];
            }
            return prev;
          });
        },
      },
    );

    return () => {
      unsubMark();
      unsubCandle();
    };
  }, [exchange, mode, symbol, interval, upsertLiveMark]);

  const liveMark = getMark(symbol);
  const latestCandleClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const currentPriceStr =
    liveMark && isValidNumeric(liveMark.price)
      ? liveMark.price
      : latestCandleClose !== null
        ? String(latestCandleClose)
        : null;
  const markFresh = isMarkFresh(liveMark);

  const periodDelta = useMemo(
    () => computePeriodDelta(candles, currentPriceStr),
    [candles, currentPriceStr],
  );

  const pairPosition = useMemo<PairPosition | null>(() => {
    if (!dashboard?.pair_positions) return null;
    return (
      dashboard.pair_positions.find((p) => p.symbol.toUpperCase() === symbol) ?? null
    );
  }, [dashboard, symbol]);

  // Build 6 strategy price lines from pairPosition
  const strategyLines = useMemo<StrategyLineDef[]>(() => {
    if (!pairPosition) return [];
    const lines: StrategyLineDef[] = [];

    const pushLine = (
      id: string,
      label: string,
      shortLabel: string,
      raw: string | null | undefined,
      tone: StrategyLineDef['tone'],
      dashed: boolean,
    ) => {
      if (!raw || !isValidNumeric(raw)) return;
      const num = Number(raw);
      if (!Number.isFinite(num) || num <= 0) return;
      lines.push({ id, label, shortLabel, price: num, rawPrice: raw, tone, dashed });
    };

    pushLine('tp-long', '롱 익절', '롱익', pairPosition.take_profit_long, 'success', true);
    pushLine('tp-short', '숏 익절', '숏익', pairPosition.take_profit_short, 'danger', true);
    pushLine('add-long', '롱 물타기', '롱물', pairPosition.add_long, 'info', true);
    pushLine('add-short', '숏 물타기', '숏물', pairPosition.add_short, 'warning', true);
    pushLine('avg-long', '롱 평단', '롱평', pairPosition.long?.entry_price, 'brand', false);
    pushLine('avg-short', '숏 평단', '숏평', pairPosition.short?.entry_price, 'danger', false);

    return lines;
  }, [pairPosition]);

  // In simple Toss view, show only entry average lines (analogous to "내 주식 평균");
  // in detailed view, show all 6 strategy lines.
  const activeStrategyLines = useMemo<StrategyLineDef[]>(() => {
    if (detailedChart) return strategyLines;
    return strategyLines.filter((line) => line.id === 'avg-long' || line.id === 'avg-short');
  }, [detailedChart, strategyLines]);

  strategyLinesRef.current = activeStrategyLines;

  // Sync single highlighted volume bar without rewriting the full array (#16)
  const syncHighlightedVolumeBar = useCallback((nextTime: number | null) => {
    const volSeries = volumeSeriesRef.current;
    if (!volSeries) return;
    const prevTime = highlightedVolTimeRef.current;
    if (prevTime === nextTime) return;
    highlightedVolTimeRef.current = nextTime;

    const colors = resolveChartThemeColors(resolvedThemeRef.current);
    const list = candlesRef.current;

    if (prevTime !== null) {
      const prevBar = list.find((c) => c.time === prevTime);
      if (prevBar && prevBar.volume !== undefined && Number.isFinite(prevBar.volume)) {
        try {
          volSeries.update({
            time: prevBar.time as UTCTimestamp,
            value: prevBar.volume,
            color: colors.volumeDefault,
          });
        } catch {
          // ignore
        }
      }
    }

    if (nextTime !== null) {
      const nextBar = list.find((c) => c.time === nextTime);
      if (nextBar && nextBar.volume !== undefined && Number.isFinite(nextBar.volume)) {
        try {
          volSeries.update({
            time: nextBar.time as UTCTimestamp,
            value: nextBar.volume,
            color: colors.volumeActive,
          });
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // Project strategy lines, zone band, and visible-range 최고/최저 callouts
  const recomputeOverlay = useCallback(() => {
    const chart = chartApiRef.current;
    const activeSeries =
      chartTypeRef.current === 'line' ? lineSeriesRef.current : candleSeriesRef.current;
    const host = chartHostRef.current;
    const lines = strategyLinesRef.current;
    const currentCandles = candlesRef.current;

    if (!chart || !activeSeries || !host) {
      setOverlayBadges([]);
      setZoneBand(null);
      setHighLowLabels({ high: null, low: null });
      return;
    }

    const width = host.clientWidth || 340;
    const height = host.clientHeight || 340;
    setChartSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );

    // 1. Strategy badges
    if (lines.length === 0) {
      setOverlayBadges([]);
      setZoneBand(null);
    } else {
      const rawItems: Array<StrategyLineDef & { y: number }> = [];
      for (const line of lines) {
        const y = activeSeries.priceToCoordinate(line.price);
        if (y !== null && Number.isFinite(y)) {
          rawItems.push({ ...line, y });
        }
      }

      const positioned = layoutNonOverlappingBadges(rawItems, BADGE_MIN_GAP_PX, height);
      const nextBadges: OverlayBadgeState[] = positioned.map((item) => {
        const div = calcDivergencePct(item.rawPrice, currentPriceStr);
        return {
          id: item.id,
          label: item.label,
          shortLabel: item.shortLabel,
          price: item.price,
          rawPrice: item.rawPrice,
          tone: item.tone,
          dashed: item.dashed,
          adjustedY: item.adjustedY,
          divergenceText: div ? formatPercent(div, 2, true) : '',
        };
      });
      setOverlayBadges(nextBadges);

      // Zone shading only in detailed view
      if (detailedChartRef.current) {
        const longBoundary =
          lines.find((l) => l.id === 'add-long')?.price ??
          lines.find((l) => l.id === 'avg-long')?.price;
        const shortBoundary =
          lines.find((l) => l.id === 'add-short')?.price ??
          lines.find((l) => l.id === 'avg-short')?.price;

        if (longBoundary !== undefined && shortBoundary !== undefined) {
          const y1 = activeSeries.priceToCoordinate(longBoundary);
          const y2 = activeSeries.priceToCoordinate(shortBoundary);
          if (y1 !== null && y2 !== null && Math.abs(y1 - y2) >= 2) {
            setZoneBand({
              top: Math.min(y1, y2),
              height: Math.abs(y1 - y2),
            });
          } else {
            setZoneBand(null);
          }
        } else {
          setZoneBand(null);
        }
      } else {
        setZoneBand(null);
      }
    }

    // 2. Visible-range 최고 / 최저 in-chart callouts (#10)
    if (currentCandles.length < 2) {
      setHighLowLabels({ high: null, low: null });
      return;
    }

    let visibleFrom: number | null = null;
    let visibleTo: number | null = null;
    try {
      const range =
        typeof chart.timeScale().getVisibleRange === 'function'
          ? chart.timeScale().getVisibleRange()
          : null;
      if (range && typeof range.from === 'number' && typeof range.to === 'number') {
        visibleFrom = range.from;
        visibleTo = range.to;
      }
    } catch {
      // fallback to full loaded range
    }

    const priceMode = chartTypeRef.current;
    const isLine = priceMode === 'line';
    const hl = findVisibleHighLow(currentCandles, visibleFrom, visibleTo, priceMode);
    if (!hl) {
      setHighLowLabels({ high: null, low: null });
      return;
    }

    const rightSafeMargin = detailedChartRef.current ? 78 : 16;
    const minX = isLine ? 68 : 54;
    const rightPad = isLine ? 62 : 46;
    const clampLabelX = (rawX: number) =>
      Math.max(minX, Math.min(Math.max(minX, width - rightSafeMargin - rightPad), rawX));

    let highLabel: HighLowLabelState['high'] = null;
    let lowLabel: HighLowLabelState['low'] = null;

    try {
      const highPriceVal = isLine ? hl.highBar.close : hl.highBar.high;
      const highX = chart.timeScale().timeToCoordinate(hl.highBar.time as UTCTimestamp);
      const highY = activeSeries.priceToCoordinate(highPriceVal);
      if (highX !== null && highY !== null && Number.isFinite(highX) && Number.isFinite(highY)) {
        highLabel = {
          x: clampLabelX(highX),
          y: Math.max(18, Math.min(height - 40, highY - 12)),
          text: `${isLine ? '종가 최고' : '최고'} ${formatPrice(symbol, highPriceVal)}`,
        };
      }

      const lowPriceVal = isLine ? hl.lowBar.close : hl.lowBar.low;
      const lowX = chart.timeScale().timeToCoordinate(hl.lowBar.time as UTCTimestamp);
      const lowY = activeSeries.priceToCoordinate(lowPriceVal);
      if (lowX !== null && lowY !== null && Number.isFinite(lowX) && Number.isFinite(lowY)) {
        const bottomCap = isLine ? height - 20 : height - 34;
        lowLabel = {
          x: clampLabelX(lowX),
          y: Math.max(36, Math.min(bottomCap, lowY + 6)),
          text: `${isLine ? '종가 최저' : '최저'} ${formatPrice(symbol, lowPriceVal)}`,
        };
      }
    } catch {
      // ignore coordinate errors in headless environments
    }

    setHighLowLabels({ high: highLabel, low: lowLabel });
  }, [currentPriceStr, symbol]);

  // Mount & cleanly remount single lightweight-charts instance ONLY when `symbol` changes
  useEffect(() => {
    const container = chartHostRef.current;
    if (!container) return;

    if (!supportsChartCanvas()) {
      setChartFallback(true);
      return;
    }

    setChartFallback(false);
    const colors = resolveChartThemeColors(resolvedThemeRef.current);
    const isDetailed = detailedChartRef.current;
    const isCandle = chartTypeRef.current === 'candle';

    let chart: IChartApi;
    let candleSeries: ISeriesApi<'Candlestick'>;
    let lineSeries: ISeriesApi<'Line'>;
    let volumeSeries: ISeriesApi<'Histogram'>;

    try {
      chart = createChart(container, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: colors.canvasBackground },
          textColor: colors.textTertiary,
          attributionLogo: false,
        },
        grid: {
          vertLines: { visible: false },
          horzLines: { visible: isDetailed, color: colors.borderSubtle },
        },
        rightPriceScale: {
          visible: isDetailed,
          borderVisible: false,
          borderColor: colors.borderStrong,
          scaleMargins: { top: 0.14, bottom: isCandle ? 0.27 : 0.16 },
        },
        timeScale: {
          visible: isDetailed,
          borderVisible: false,
          borderColor: colors.borderStrong,
          timeVisible: true,
          secondsVisible: false,
          rightOffset: isDetailed ? 3 : 0,
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: { visible: false, labelVisible: false },
          horzLine: { visible: false, labelVisible: false },
        },
      });

      const sharedAutoscale = (original: () => AutoscaleInfo | null) => {
        const base = original();
        if (
          !detailedChartRef.current ||
          !fitAllLinesRef.current ||
          strategyLinesRef.current.length === 0
        ) {
          return base;
        }
        let minP = base?.priceRange?.minValue ?? Number.POSITIVE_INFINITY;
        let maxP = base?.priceRange?.maxValue ?? Number.NEGATIVE_INFINITY;
        for (const line of strategyLinesRef.current) {
          if (line.price < minP) minP = line.price;
          if (line.price > maxP) maxP = line.price;
        }
        if (!Number.isFinite(minP) || !Number.isFinite(maxP)) return base;
        const pad = Math.max((maxP - minP) * 0.1, maxP * 0.0012);
        return {
          priceRange: {
            minValue: minP - pad,
            maxValue: maxP + pad,
          },
        };
      };

      candleSeries = chart.addCandlestickSeries({
        visible: isCandle,
        priceScaleId: 'right',
        upColor: colors.success,
        downColor: colors.danger,
        borderUpColor: colors.success,
        borderDownColor: colors.danger,
        wickUpColor: colors.success,
        wickDownColor: colors.danger,
        priceLineVisible: isDetailed,
        lastValueVisible: isDetailed,
        priceFormat: {
          type: 'custom',
          formatter: (price: number) => formatPrice(symbol, price),
        },
        autoscaleInfoProvider: sharedAutoscale,
      });

      lineSeries = chart.addLineSeries({
        visible: !isCandle,
        priceScaleId: 'right',
        color: colors.success,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: isDetailed,
        crosshairMarkerVisible: false,
        priceFormat: {
          type: 'custom',
          formatter: (price: number) => formatPrice(symbol, price),
        },
        autoscaleInfoProvider: sharedAutoscale,
      });

      volumeSeries = chart.addHistogramSeries({
        visible: isCandle,
        priceScaleId: '',
        priceFormat: { type: 'volume' },
        color: colors.volumeDefault,
        lastValueVisible: false,
        priceLineVisible: false,
      });

      try {
        volumeSeries.priceScale().applyOptions({
          scaleMargins: { top: 0.82, bottom: 0 },
        });
      } catch {
        // ignore in mock environments
      }
    } catch {
      setChartFallback(true);
      return;
    }

    chartApiRef.current = chart;
    candleSeriesRef.current = candleSeries;
    lineSeriesRef.current = lineSeries;
    volumeSeriesRef.current = volumeSeries;

    let rafId: number | null = null;
    const scheduleOverlay = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        recomputeOverlay();
      });
    };

    const onCrosshairMove = (param: MouseEventParams) => {
      if (!chartHelperEnabledRef.current) {
        setScrubState(null);
        syncHighlightedVolumeBar(null);
        return;
      }

      const time = typeof param.time === 'number' ? param.time : null;
      const point = param.point;
      const width = container.clientWidth || 340;
      const height = container.clientHeight || 340;

      if (
        time === null ||
        !point ||
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        point.x < 0 ||
        point.x > width ||
        point.y < 0 ||
        point.y > height
      ) {
        setScrubState(null);
        syncHighlightedVolumeBar(null);
        return;
      }

      const matched = candlesRef.current.find((c) => c.time === time);
      const activeSeries =
        chartTypeRef.current === 'line' ? lineSeriesRef.current : candleSeriesRef.current;
      let closeY: number | null = point.y;
      if (matched && activeSeries) {
        try {
          const coord = activeSeries.priceToCoordinate(matched.close);
          if (coord !== null && Number.isFinite(coord)) {
            closeY = coord;
          }
        } catch {
          // fallback to pointer y
        }
      }

      setScrubState({ time, x: point.x, y: closeY });
      syncHighlightedVolumeBar(time);
    };

    const clearScrub = () => {
      setScrubState(null);
      syncHighlightedVolumeBar(null);
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleOverlay);
    if (typeof chart.subscribeCrosshairMove === 'function') {
      chart.subscribeCrosshairMove(onCrosshairMove);
    }

    const ro =
      typeof window.ResizeObserver === 'function'
        ? new window.ResizeObserver(() => scheduleOverlay())
        : null;
    ro?.observe(container);

    container.addEventListener('wheel', scheduleOverlay, { passive: true });
    container.addEventListener('pointerup', scheduleOverlay, { passive: true });
    container.addEventListener('pointerleave', clearScrub, { passive: true });
    container.addEventListener('touchend', clearScrub, { passive: true });
    container.addEventListener('touchcancel', clearScrub, { passive: true });
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons !== 0) scheduleOverlay();
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (typeof chart.unsubscribeCrosshairMove === 'function') {
        try {
          chart.unsubscribeCrosshairMove(onCrosshairMove);
        } catch {
          // ignore
        }
      }
      container.removeEventListener('wheel', scheduleOverlay);
      container.removeEventListener('pointerup', scheduleOverlay);
      container.removeEventListener('pointerleave', clearScrub);
      container.removeEventListener('touchend', clearScrub);
      container.removeEventListener('touchcancel', clearScrub);
      container.removeEventListener('pointermove', onPointerMove);
      priceLinesRef.current = [];
      candleSeriesRef.current = null;
      lineSeriesRef.current = null;
      volumeSeriesRef.current = null;
      chartApiRef.current = null;
      highlightedVolTimeRef.current = null;
      try {
        chart.remove();
      } catch {
        // ignore cleanup error
      }
    };
    // Intentionally keyed by `symbol` so timeframe/mode switches preserve the chart instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  // Reactively apply theme, detailedChart, chartType, and line trend color options
  const lineDirection = periodDelta?.direction ?? 'up';

  useEffect(() => {
    const chart = chartApiRef.current;
    const candleSeries = candleSeriesRef.current;
    const lineSeries = lineSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !lineSeries || !volumeSeries) return;

    const colors = resolveChartThemeColors(resolvedTheme);
    const isCandle = chartType === 'candle';
    const lineColor = lineDirection === 'down' ? colors.danger : colors.success;

    try {
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: colors.canvasBackground },
          textColor: colors.textTertiary,
        },
        grid: {
          vertLines: { visible: false },
          horzLines: { visible: detailedChart, color: colors.borderSubtle },
        },
        rightPriceScale: {
          visible: detailedChart,
          borderVisible: false,
          borderColor: colors.borderStrong,
          scaleMargins: { top: 0.14, bottom: isCandle ? 0.27 : 0.16 },
        },
        timeScale: {
          visible: detailedChart,
          borderVisible: false,
          borderColor: colors.borderStrong,
          rightOffset: detailedChart ? 3 : 0,
        },
      });

      candleSeries.applyOptions({
        visible: isCandle,
        upColor: colors.success,
        downColor: colors.danger,
        borderUpColor: colors.success,
        borderDownColor: colors.danger,
        wickUpColor: colors.success,
        wickDownColor: colors.danger,
        priceLineVisible: detailedChart,
        lastValueVisible: detailedChart,
      });

      lineSeries.applyOptions({
        visible: !isCandle,
        color: lineColor,
        lastValueVisible: detailedChart,
      });

      volumeSeries.applyOptions({
        visible: isCandle,
        color: colors.volumeDefault,
      });

      chart.priceScale('right').applyOptions({ autoScale: true });
    } catch {
      // ignore
    }

    window.requestAnimationFrame(recomputeOverlay);
  }, [resolvedTheme, detailedChart, chartType, lineDirection, recomputeOverlay]);

  // Recompute overlay when switching back to chart tab (Technical Choice #15)
  useEffect(() => {
    if (activeTab !== 'chart') return;
    const raf = window.requestAnimationFrame(() => {
      recomputeOverlay();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab, recomputeOverlay]);

  // Push candles + grouped fill markers + volume bars onto series
  const symbolFills = useMemo(() => {
    const source = dashboard?.all_fills ?? dashboard?.recent_fills ?? [];
    return source.filter((f) => f.symbol.toUpperCase() === symbol);
  }, [dashboard, symbol]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const lineSeries = lineSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !lineSeries || !volumeSeries) return;

    const colors = resolveChartThemeColors(resolvedTheme);

    try {
      candleSeries.setData(
        candles.map((bar) => ({
          time: bar.time as UTCTimestamp,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      );

      lineSeries.setData(
        candles.map((bar) => ({
          time: bar.time as UTCTimestamp,
          value: bar.close,
        })),
      );

      const volumeData = candles
        .filter((bar) => bar.volume !== undefined && Number.isFinite(bar.volume))
        .map((bar) => ({
          time: bar.time as UTCTimestamp,
          value: bar.volume as number,
          color:
            highlightedVolTimeRef.current === bar.time
              ? colors.volumeActive
              : colors.volumeDefault,
        }));
      volumeSeries.setData(volumeData);

      const grouped = groupFillMarkersByCandle(candles, symbolFills);
      const markers: SeriesMarker<UTCTimestamp>[] = detailedChart
        ? grouped.map((g) => ({
            time: g.candleTime as UTCTimestamp,
            position: g.side === 'L' ? 'belowBar' : 'aboveBar',
            color: g.side === 'L' ? colors.success : colors.danger,
            shape: g.side === 'L' ? 'arrowUp' : 'arrowDown',
            text: g.label,
          }))
        : [];
      candleSeries.setMarkers(markers);
    } catch {
      // ignore chart render issues in headless environments
    }

    recomputeOverlay();
  }, [candles, symbolFills, resolvedTheme, detailedChart, recomputeOverlay]);

  // Apply active strategy price lines (entry avg only in simple view, all 6 in detailed view)
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const lineSeries = lineSeriesRef.current;
    const targetSeries = chartType === 'line' ? lineSeries : candleSeries;
    if (!candleSeries || !lineSeries || !targetSeries) return;

    // Remove previous lines from both series safely
    for (const line of priceLinesRef.current) {
      try {
        candleSeries.removePriceLine(line);
      } catch {
        // ignore
      }
      try {
        lineSeries.removePriceLine(line);
      } catch {
        // ignore
      }
    }
    priceLinesRef.current = [];

    const colors = resolveChartThemeColors(resolvedTheme);
    const toneColor = (tone: StrategyLineDef['tone']): string => {
      switch (tone) {
        case 'success':
          return colors.success;
        case 'danger':
          return colors.danger;
        case 'brand':
          return colors.brand;
        case 'info':
          return colors.info;
        case 'warning':
          return colors.warning;
      }
    };

    for (const def of activeStrategyLines) {
      try {
        const isSimpleAvg = !detailedChart;
        const created = targetSeries.createPriceLine({
          price: def.price,
          color: isSimpleAvg ? colors.borderStrong : toneColor(def.tone),
          lineWidth: isSimpleAvg || def.dashed ? 1 : 2,
          lineStyle: isSimpleAvg || def.dashed ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: false,
          title: '',
        });
        priceLinesRef.current.push(created);
      } catch {
        // ignore
      }
    }

    if (detailedChart && fitAllLines && chartApiRef.current) {
      try {
        chartApiRef.current.priceScale('right').applyOptions({ autoScale: true });
      } catch {
        // ignore
      }
    }

    recomputeOverlay();
  }, [activeStrategyLines, resolvedTheme, detailedChart, fitAllLines, chartType, recomputeOverlay]);

  const handleToggleChartType = () => {
    triggerFeedback('tap');
    setIsTypeCrossfading(true);
    setChartType((prev) => (prev === 'candle' ? 'line' : 'candle'));
    window.setTimeout(() => setIsTypeCrossfading(false), 180);
  };

  const handleToggleDetailedChart = () => {
    triggerFeedback('tap');
    setDetailedChart((prev) => !prev);
  };

  const handleToggleFitAllLines = () => {
    triggerFeedback('tap');
    setFitAllLines((prev) => {
      const next = !prev;
      fitAllLinesRef.current = next;
      try {
        chartApiRef.current?.priceScale('right').applyOptions({ autoScale: true });
      } catch {
        // ignore
      }
      window.requestAnimationFrame(recomputeOverlay);
      return next;
    });
  };

  const handleFitLatestCandle = () => {
    triggerFeedback('tap');
    try {
      chartApiRef.current?.timeScale().scrollToRealTime();
      chartApiRef.current?.priceScale('right').applyOptions({ autoScale: true });
    } catch {
      // ignore
    }
    window.requestAnimationFrame(recomputeOverlay);
  };

  const handleChartDoubleClick = () => {
    try {
      chartApiRef.current?.timeScale().scrollToRealTime();
      chartApiRef.current?.priceScale('right').applyOptions({ autoScale: true });
    } catch {
      // ignore
    }
    window.requestAnimationFrame(recomputeOverlay);
  };

  const handleToggleFavorite = async () => {
    if (!isAdmin) return;
    triggerFeedback('tap');
    const prevFav = isFavorite;
    const prevWatched = isInWatchlist;
    const nextFav = !prevFav;
    setIsFavorite(nextFav);
    setIsInWatchlist(true);

    try {
      if (!prevWatched) {
        await api.put(`/api/watchlist/${encodeURIComponent(symbol)}?mode=${mode}`);
      }
      await api.patch(`/api/watchlist/${encodeURIComponent(symbol)}/favorite?mode=${mode}`, {
        favorite: nextFav,
      });
      showToast({
        message: nextFav
          ? `${formatSymbolDisplay(symbol)} 종목을 즐겨찾기에 추가했어요.`
          : `${formatSymbolDisplay(symbol)} 즐겨찾기를 해제했어요.`,
        tone: 'info',
      });
    } catch (err) {
      setIsFavorite(prevFav);
      setIsInWatchlist(prevWatched);
      showToast({
        message: err instanceof Error ? err.message : '즐겨찾기를 변경하지 못했어요.',
        tone: 'danger',
      });
    }
  };

  // Resolve strategy config for Strategy tab
  const trendConfig = useMemo(
    () => allocation?.trend?.find((t) => t.symbol.toUpperCase() === symbol) ?? null,
    [allocation, symbol],
  );
  const zoneConfig = useMemo<ZoneSymbolConfig | null>(() => {
    const fromAlloc = allocation?.zone?.find((z) => z.symbol.toUpperCase() === symbol);
    if (fromAlloc) return fromAlloc;
    const fromSettings = dashboard?.settings?.symbols?.[symbol];
    if (fromSettings) return fromSettings;
    if (dashboard?.settings) {
      return {
        symbol,
        enabled: Boolean(pairPosition),
        allocated_units: Math.max(10, Math.floor((dashboard.settings.total_units ?? 100) / 4)),
        zone_gap_pct: dashboard.settings.zone_gap_pct ?? '1.2',
        target_profit_pct: dashboard.settings.target_profit_pct ?? '0.8',
        martingale_multiplier: dashboard.settings.martingale_multiplier ?? '1.4',
        leverage: dashboard.settings.leverage ?? 10,
      };
    }
    return null;
  }, [allocation, dashboard, pairPosition, symbol]);

  const symbolStrategyType: 'trend' | 'zone' =
    trendConfig ||
    dashboard?.position_strategies?.[symbol]?.strategy === 'trend' ||
    pairPosition?.strategy === 'trend'
      ? 'trend'
      : 'zone';

  // Seed inline Zone edit fields when Strategy tab opens
  useEffect(() => {
    if (activeTab !== 'strategy' || !zoneConfig) return;
    setEditUnits(String(zoneConfig.allocated_units));
    setEditGapPct(zoneConfig.zone_gap_pct);
    setEditTpPct(zoneConfig.target_profit_pct);
    setEditMartingale(zoneConfig.martingale_multiplier);
  }, [activeTab, zoneConfig]);

  const unitUsdtDec = useMemo(() => {
    if (allocation && isValidNumeric(allocation.unit_usdt)) {
      return toDec(allocation.unit_usdt);
    }
    if (dashboard?.settings) {
      if (isValidNumeric(dashboard.settings.unit_usdt)) {
        return toDec(dashboard.settings.unit_usdt);
      }
      return calcUnitUsdt(dashboard.settings.capital, dashboard.settings.total_units);
    }
    return toDec(0);
  }, [allocation, dashboard]);

  const canInlineEditZone =
    isAdmin &&
    Boolean(activeAccount) &&
    symbolStrategyType === 'zone' &&
    dashboard?.split_strategies === false;

  const activeMartingaleInput = canInlineEditZone
    ? editMartingale
    : (zoneConfig?.martingale_multiplier ?? '1.4');

  const martingalePreview = useMemo(
    () => calcMartingalePreview(unitUsdtDec, activeMartingaleInput),
    [unitUsdtDec, activeMartingaleInput],
  );

  const nextTrendClose = useMemo(
    () => calcNextTrendCloseKst(nowMs, trendConfig?.candle_hours ?? 1),
    [nowMs, trendConfig?.candle_hours],
  );

  const handleSaveInlineZoneSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canInlineEditZone || !activeAccount || !dashboard) return;

    setIsSavingStrategy(true);
    try {
      await api.put(
        `/api/accounts/${encodeURIComponent(activeAccount.id)}/settings?mode=${mode}`,
        {
          symbol,
          allocated_units: Number(editUnits) || zoneConfig?.allocated_units || 10,
          zone_gap_pct: editGapPct,
          target_profit_pct: editTpPct,
          martingale_multiplier: editMartingale,
        },
      );
      showToast({
        message: `${formatSymbolDisplay(symbol)} 존 전략 설정을 저장했어요.`,
        tone: 'success',
      });
      void loadAccountContext();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : '전략 설정을 저장하지 못했어요.',
        tone: 'danger',
      });
    } finally {
      setIsSavingStrategy(false);
    }
  };

  // Compute live unrealized PnL for long & short legs
  const longPnl = useMemo(() => {
    if (!pairPosition?.long) return null;
    if (currentPriceStr && markFresh) {
      return calcLegUnrealizedPnl(
        'LONG',
        pairPosition.long.entry_price,
        currentPriceStr,
        pairPosition.long.quantity,
      );
    }
    if (isValidNumeric(pairPosition.long.exchange_unrealized_pnl)) {
      return toDec(pairPosition.long.exchange_unrealized_pnl);
    }
    if (currentPriceStr) {
      return calcLegUnrealizedPnl(
        'LONG',
        pairPosition.long.entry_price,
        currentPriceStr,
        pairPosition.long.quantity,
      );
    }
    return null;
  }, [pairPosition, currentPriceStr, markFresh]);

  const shortPnl = useMemo(() => {
    if (!pairPosition?.short) return null;
    if (currentPriceStr && markFresh) {
      return calcLegUnrealizedPnl(
        'SHORT',
        pairPosition.short.entry_price,
        currentPriceStr,
        pairPosition.short.quantity,
      );
    }
    if (isValidNumeric(pairPosition.short.exchange_unrealized_pnl)) {
      return toDec(pairPosition.short.exchange_unrealized_pnl);
    }
    if (currentPriceStr) {
      return calcLegUnrealizedPnl(
        'SHORT',
        pairPosition.short.entry_price,
        currentPriceStr,
        pairPosition.short.quantity,
      );
    }
    return null;
  }, [pairPosition, currentPriceStr, markFresh]);

  const candleInspection = useMemo(() => {
    if (!prefs.chartHelperEnabled || !scrubState) return null;
    return buildTradingCandleInspection(
      scrubState.time,
      candles,
      symbolFills,
      strategyLines,
      interval,
    );
  }, [prefs.chartHelperEnabled, scrubState, candles, symbolFills, strategyLines, interval]);

  const displayName = getMarketSubtitle(symbol);
  const tickerShort = formatSymbolDisplay(symbol);
  const heroPrimaryName = displayName ?? tickerShort;
  const heroTickerBadge = displayName ? tickerShort : symbol.endsWith('USDT') ? 'USDT' : null;

  const formattedDeltaPrice = useMemo(() => {
    if (!periodDelta || !currentPriceStr) return null;
    const decimals = getPriceDecimals(symbol, currentPriceStr);
    const absFixed = periodDelta.delta.abs().toFixed(decimals);
    const [intPart, decPart] = absFixed.split('.');
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const absStr = decPart !== undefined ? `$${withCommas}.${decPart}` : `$${withCommas}`;
    if (periodDelta.direction === 'up') return `+${absStr}`;
    if (periodDelta.direction === 'down') return `-${absStr}`;
    return absStr;
  }, [periodDelta, symbol, currentPriceStr]);

  const deltaToneClass =
    periodDelta?.direction === 'up'
      ? 'ds-fg-success'
      : periodDelta?.direction === 'down'
        ? 'ds-fg-danger'
        : 'ds-fg-secondary';

  const isScrubbing = Boolean(candleInspection);

  return (
    <div
      className={`zr-symbol-page ${showTopBarPrice ? 'zr-symbol-page--price-sticky' : ''}`.trim()}
    >
      {/* Slim Toss-style Top Bar */}
      <TopBar
        variant="sub"
        backTo="/markets"
        title={
          showTopBarPrice ? (
            <span className="zr-symbol-topbar-title">
              <SymbolBadge symbol={symbol} size="sm" />
              <span className="zr-symbol-topbar-meta">
                <span className="zr-symbol-topbar-name">{tickerShort}</span>
                {currentPriceStr && (
                  <span
                    className="zr-symbol-topbar-price ds-type-caption2 ds-fg-secondary ds-tabular-nums"
                    data-testid="topbar-sticky-price"
                  >
                    {formatPrice(symbol, currentPriceStr)}
                  </span>
                )}
              </span>
            </span>
          ) : (
            <span className="ds-sr-only">{heroPrimaryName}</span>
          )
        }
        right={
          <div className="zr-row" style={{ gap: 'var(--ds-space-1)' }}>
            {isAdmin && (
              <button
                type="button"
                className={`zr-star-btn ${isFavorite ? 'zr-star-btn--active' : ''}`.trim()}
                aria-label={isFavorite ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                aria-pressed={isFavorite}
                onClick={() => void handleToggleFavorite()}
              >
                <BrandStarIcon size={20} filled={isFavorite} />
              </button>
            )}
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<InflectionWaveIcon size={16} />}
              onClick={() => navigate(`/inflection?symbol=${encodeURIComponent(symbol)}`)}
            >
              변곡점
            </Button>
          </div>
        }
      />

      {/* Toss-style Hero Header: Identity + Hero Price + Period Delta + Active Positions */}
      <section ref={heroPriceRef} className="zr-symbol-hero" aria-label="종목 시세 요약">
        <div className="zr-symbol-hero-identity">
          <SymbolBadge symbol={symbol} size="sm" />
          <span className="zr-symbol-hero-name ds-type-t4">{heroPrimaryName}</span>
          {heroTickerBadge && (
            <span className="zr-symbol-hero-ticker ds-type-caption2">{heroTickerBadge}</span>
          )}
          <span
            className={`zr-live-status ${markFresh ? 'zr-live-status--live' : 'zr-live-status--stale'}`}
            data-testid="live-status-indicator"
          >
            <span className="zr-live-status-dot" aria-hidden="true" />
            <span>{markFresh ? '실시간' : '스냅샷'}</span>
          </span>
        </div>

        <div className="zr-symbol-hero-price">
          <RollingNumber
            value={currentPriceStr ? formatPrice(symbol, currentPriceStr) : '-'}
            resetKey={`${exchange}:${mode}:${symbol}`}
            className="ds-type-display"
          />
        </div>

        {periodDelta && formattedDeltaPrice && (
          <div
            className="zr-symbol-hero-delta ds-tabular-nums"
            data-testid="hero-period-delta"
          >
            <span className="ds-fg-tertiary">{interval} 구간 기준</span>
            <span className={`zr-symbol-hero-delta-value ${deltaToneClass}`}>
              {formattedDeltaPrice} ({formatPercent(periodDelta.deltaPct, 2, true)})
            </span>
          </div>
        )}

        {(pairPosition?.long || pairPosition?.short) && (
          <div className="zr-symbol-position-pills">
            {pairPosition.long && (
              <Badge tone="success" size="md" className="ds-tabular-nums">
                롱 {formatPrice(symbol, pairPosition.long.entry_price)} /{' '}
                {formatQty(pairPosition.long.quantity, 4)}
                {longPnl ? ` (${formatSignedUsdt(longPnl)})` : ''}
              </Badge>
            )}
            {pairPosition.short && (
              <Badge tone="danger" size="md" className="ds-tabular-nums">
                숏 {formatPrice(symbol, pairPosition.short.entry_price)} /{' '}
                {formatQty(pairPosition.short.quantity, 4)}
                {shortPnl ? ` (${formatSignedUsdt(shortPnl)})` : ''}
              </Badge>
            )}
          </div>
        )}
      </section>

      {/* Toss-style Underline Sub-Tabs: 차트 | 전략 | 호가 | 체결 */}
      <div data-tour-id="symbol-detail-tabs">
        <Tab
          items={SYMBOL_TABS}
          value={activeTab}
          onChange={handleChangeTab}
          ariaLabel="종목 상세 섹션"
          className="zr-symbol-tabs"
        />
      </div>

      {/* Tab 1: Chart (kept mounted to preserve chart instance & zoom state, #15) */}
      <div
        className={`zr-chart-tab-panel ${activeTab !== 'chart' ? 'zr-tab-panel--hidden' : ''}`.trim()}
        hidden={activeTab !== 'chart'}
        data-testid="symbol-chart-panel"
      >
        {/* Slim Toss Utility Row: 자세한 차트 toggle + Detailed Controls */}
        <div className="zr-chart-top-bar">
          <button
            type="button"
            className={`zr-detailed-toggle ${detailedChart ? 'zr-detailed-toggle--active' : ''}`.trim()}
            aria-pressed={detailedChart}
            data-testid="toggle-detailed-chart"
            onClick={handleToggleDetailedChart}
          >
            {detailedChart ? (
              <CircleCheck size={16} aria-hidden="true" />
            ) : (
              <Circle size={16} aria-hidden="true" />
            )}
            <span>자세한 차트</span>
          </button>

          {detailedChart && (
            <div className="zr-view-controls" data-testid="detailed-chart-controls">
              {strategyLines.length > 0 && (
                <Button
                  variant={showLineLabels ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={showLineLabels}
                  onClick={() => setShowLineLabels((prev) => !prev)}
                >
                  {showLineLabels ? '라벨 숨기기' : '라벨 보기'}
                </Button>
              )}
              <Button
                variant={fitAllLines ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={fitAllLines}
                onClick={handleToggleFitAllLines}
              >
                전체 기준선 뷰
              </Button>
              <Button variant="secondary" size="sm" onClick={handleFitLatestCandle}>
                최신 캔들 맞춤
              </Button>
            </div>
          )}
        </div>

        {/* Error State for Candles */}
        {candlesError && (
          <NavigatingError
            situation="차트 데이터를 불러오지 못했어요."
            guidance="네트워크 연결을 확인한 뒤 다시 불러와 주세요."
            actionLabel="차트 다시 불러오기"
            onAction={() => void fetchCandles()}
          />
        )}

        {/* Borderless Full-Bleed Chart Canvas Stage */}
        <div
          data-tour-id="symbol-chart-area"
          className={`zr-chart-stage ${detailedChart ? 'zr-chart-stage--detailed' : ''}`.trim()}
          data-chart-type={chartType}
          data-detailed-chart={detailedChart ? 'true' : 'false'}
        >
          <div
            className={`zr-chart-viewport ${isTypeCrossfading ? 'zr-chart-viewport--crossfade' : ''}`.trim()}
            onDoubleClick={handleChartDoubleClick}
            onPointerDown={isRevealing ? cancelReveal : undefined}
            title="더블클릭하면 최신 캔들과 자동 스케일로 복원돼요"
          >
            <div ref={chartHostRef} className="zr-chart-canvas-host" />

            {chartFallback && (
              <div className="zr-chart-fallback">
                <p className="ds-type-body2 ds-fg-secondary">
                  현재 환경에서는 캔버스 차트를 그릴 수 없어 요약 정보로 표시하고 있어요.
                </p>
                {candles.length > 0 && (
                  <p className="ds-type-caption1 ds-fg-tertiary ds-tabular-nums">
                    최근 {candles.length}봉 로드 완료 (종가{' '}
                    {formatPrice(symbol, candles[candles.length - 1].close)})
                  </p>
                )}
              </div>
            )}

            {isLoadingCandles && candles.length === 0 && !candlesError && (
              <div className="zr-chart-fallback">
                <SkeletonStatus label="캔들 차트를 불러오고 있어요">
                  <Skeleton height="100%" radius="md" style={{ minHeight: 280 }} />
                </SkeletonStatus>
              </div>
            )}

            {/* Overlay Layer: Zone Band + Strategy Labels + 최고/최저 Callouts */}
            <div
              className={`zr-chart-overlay-layer ${isScrubbing ? 'zr-chart-overlay-layer--dimmed' : ''}`.trim()}
              aria-hidden="true"
            >
              {zoneBand && (
                <div
                  className="zr-zone-band"
                  style={{ top: `${zoneBand.top}px`, height: `${zoneBand.height}px` }}
                />
              )}

              {detailedChart
                ? showLineLabels &&
                  overlayBadges.map((badge) => (
                    <div
                      key={badge.id}
                      className={`zr-strategy-badge zr-strategy-badge--${badge.tone}`}
                      style={{ top: `${badge.adjustedY}px` }}
                    >
                      <span>{badge.shortLabel}</span>
                    </div>
                  ))
                : overlayBadges.map((badge) => (
                    <div
                      key={badge.id}
                      className="zr-avg-pill"
                      style={{ top: `${badge.adjustedY}px` }}
                    >
                      <span>{badge.label}</span>
                    </div>
                  ))}

              {highLowLabels.high && (
                <div
                  className="zr-hl-callout zr-hl-callout--high ds-tabular-nums"
                  data-testid="chart-high-callout"
                  style={{
                    transform: `translate3d(${Math.round(highLowLabels.high.x)}px, ${Math.round(highLowLabels.high.y)}px, 0) translate(-50%, -100%)`,
                  }}
                >
                  {highLowLabels.high.text}
                </div>
              )}

              {highLowLabels.low && (
                <div
                  className="zr-hl-callout zr-hl-callout--low ds-tabular-nums"
                  data-testid="chart-low-callout"
                  style={{
                    transform: `translate3d(${Math.round(highLowLabels.low.x)}px, ${Math.round(highLowLabels.low.y)}px, 0) translate(-50%, 0%)`,
                  }}
                >
                  {highLowLabels.low.text}
                </div>
              )}
            </div>

            {/* Left-to-right GPU chart reveal curtain on data load */}
            {isRevealing && !chartFallback && candles.length > 0 && (
              <div
                key={revealSeq}
                className="zr-chart-reveal-curtain"
                data-testid="chart-reveal-curtain"
                data-reveal-seq={revealSeq}
                aria-hidden="true"
                onAnimationEnd={cancelReveal}
              />
            )}

            {/* Toss-style Auto-Flipping Vertical OHLCV Scrub Tooltip */}
            <TossScrubTooltip
              symbol={symbol}
              inspection={candleInspection}
              crosshairX={scrubState?.x ?? null}
              crosshairY={scrubState?.y ?? null}
              containerWidth={chartSize.width}
              containerHeight={chartSize.height}
            />
          </div>
        </div>

        {/* Toss-style Bottom Control Bar: Reset | 1m 5m 15m 1h 4h 1d | Candle↔Line Toggle */}
        <div
          className="zr-chart-bottom-bar"
          data-testid="chart-bottom-bar"
          data-tour-id="symbol-chart-controls"
        >
          <button
            type="button"
            className="zr-chart-icon-btn"
            aria-label="차트 위치 초기화"
            title="최신 캔들과 자동 스케일로 복원"
            onClick={handleFitLatestCandle}
          >
            <RotateCcw size={18} aria-hidden="true" />
          </button>

          <div className="zr-interval-group" role="group" aria-label="캔들 타임프레임">
            {CHART_INTERVALS.map((tf) => (
              <button
                key={tf}
                type="button"
                aria-pressed={interval === tf}
                className={`zr-interval-btn ${interval === tf ? 'zr-interval-btn--active' : ''}`.trim()}
                onClick={() => {
                  triggerFeedback('tap');
                  setIntervalState(tf);
                }}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`zr-chart-icon-btn zr-chart-icon-btn--type ${
              chartType === 'line' ? 'zr-chart-icon-btn--active' : ''
            }`.trim()}
            aria-label={chartType === 'candle' ? '라인 차트로 전환' : '캔들 차트로 전환'}
            aria-pressed={chartType === 'line'}
            data-testid="toggle-chart-type"
            onClick={handleToggleChartType}
          >
            {chartType === 'candle' ? (
              <TrendingUp size={18} aria-hidden="true" />
            ) : (
              <CandlestickChart size={18} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* 2x3 Strategy Reference Levels Summary Strip (#12) */}
        {strategyLines.length > 0 && (
          <section
            className="zr-strategy-levels"
            aria-label="전략 기준선 요약"
            data-testid="strategy-level-strip"
          >
            {strategyLines.map((line) => {
              const div = calcDivergencePct(line.rawPrice, currentPriceStr);
              const divText = div ? formatPercent(div, 2, true) : '';
              return (
                <div key={line.id} className="zr-strategy-level-item">
                  <div className="zr-strategy-level-head">
                    <span className="zr-strategy-level-label-wrap">
                      <span
                        className={`zr-strategy-level-dot zr-strategy-level-dot--${line.tone}`}
                        aria-hidden="true"
                      />
                      <span className="zr-strategy-level-label">{line.label}</span>
                    </span>
                    {divText && (
                      <span
                        className={`zr-strategy-level-div ds-tabular-nums zr-strategy-level-div--${line.tone}`}
                      >
                        {divText}
                      </span>
                    )}
                  </div>
                  <span className="zr-strategy-level-price ds-tabular-nums">
                    {formatPrice(symbol, line.rawPrice)}
                  </span>
                </div>
              );
            })}
          </section>
        )}
      </div>

      {/* Tab 2: Strategy Summary Inline Panel */}
      {activeTab === 'strategy' && (
        <SymbolStrategyPanel
          symbol={symbol}
          activeAccount={activeAccount}
          isAdmin={isAdmin}
          dashboard={dashboard}
          pairPosition={pairPosition}
          longPnl={longPnl}
          shortPnl={shortPnl}
          symbolStrategyType={symbolStrategyType}
          trendConfig={trendConfig}
          zoneConfig={zoneConfig}
          unitUsdtDec={unitUsdtDec}
          martingalePreview={martingalePreview}
          nextTrendCloseFormatted={nextTrendClose.formattedKst}
          canInlineEditZone={canInlineEditZone}
          editUnits={editUnits}
          editGapPct={editGapPct}
          editTpPct={editTpPct}
          editMartingale={editMartingale}
          isSavingStrategy={isSavingStrategy}
          onChangeUnits={setEditUnits}
          onChangeGapPct={setEditGapPct}
          onChangeTpPct={setEditTpPct}
          onChangeMartingale={setEditMartingale}
          onSaveInlineZone={(e) => void handleSaveInlineZoneSettings(e)}
          onNavigateStrategySettings={() =>
            navigate(`/settings/strategy?symbol=${encodeURIComponent(symbol)}`)
          }
        />
      )}

      {/* Tab 3: Orderbook Inline Panel */}
      {activeTab === 'orderbook' && (
        <div className="zr-tab-panel" data-testid="symbol-orderbook-panel">
          <OrderbookView
            symbol={symbol}
            compact
            onOpenFullScreen={() => navigate(`/markets/${symbol}/orderbook`)}
          />
        </div>
      )}

      {/* Tab 4: Symbol Recent Fills Inline Panel */}
      {activeTab === 'fills' && (
        <SymbolFillsPanel
          symbol={symbol}
          activeAccount={activeAccount}
          fills={symbolFills}
          onOpenAllFills={() => navigate(`/activity/fills?symbol=${encodeURIComponent(symbol)}`)}
        />
      )}
    </div>
  );
}
