import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ColorType,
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
import {
  BookOpen,
  History,
  SlidersHorizontal,
} from 'lucide-react';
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
  BottomSheet,
  BrandStarIcon,
  Button,
  Card,
  ChartHelperBubble,
  EmptyState,
  InflectionWaveIcon,
  NavigatingError,
  RollingNumber,
  Skeleton,
  SkeletonStatus,
  SymbolBadge,
  TextField,
  TopBar,
  useToast,
} from '@/components/ui';
import { useTheme } from '@/app/ThemeProvider';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { useMarks } from '@/core/realtime/MarksContext';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { subscribeMarketWs } from '@/core/realtime/wsManager';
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
  formatUsdt,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';
import {
  calcDivergencePct,
  groupFillMarkersByCandle,
  layoutNonOverlappingBadges,
  resolveChartThemeColors,
} from './chartMath';
import { buildTradingCandleInspection, clampCaretX } from './chartHelperMath';
import { OrderbookView } from './OrderbookView';
import './tradingChart.css';

const CHART_INTERVALS: readonly CandleInterval[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
const BADGE_MIN_GAP_PX = 22;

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

  // Chart helper speech-bubble inspection state
  const [inspectedTime, setInspectedTime] = useState<number | null>(null);
  const [helperCaretX, setHelperCaretX] = useState<number | null>(null);
  const chartHelperEnabledRef = useRef(prefs.chartHelperEnabled);
  chartHelperEnabledRef.current = prefs.chartHelperEnabled;
  const inspectedTimeRef = useRef<number | null>(inspectedTime);
  inspectedTimeRef.current = inspectedTime;

  useEffect(() => {
    if (!prefs.chartHelperEnabled) {
      setInspectedTime(null);
      setHelperCaretX(null);
    }
  }, [prefs.chartHelperEnabled]);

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

  // BottomSheets
  const [isOrderbookOpen, setIsOrderbookOpen] = useState(false);
  const [isStrategyOpen, setIsStrategyOpen] = useState(false);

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

  const heroPriceRef = useRef<HTMLDivElement | null>(null);
  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const fitAllLinesRef = useRef(fitAllLines);
  const strategyLinesRef = useRef<StrategyLineDef[]>([]);
  const candlesReqSeqRef = useRef(0);
  const prevSymbolRef = useRef(symbol);

  fitAllLinesRef.current = fitAllLines;

  // Reset interval to 15m when :symbol changes
  useEffect(() => {
    if (prevSymbolRef.current !== symbol) {
      prevSymbolRef.current = symbol;
      setIntervalState('15m');
      setCandles([]);
      setOverlayBadges([]);
      setZoneBand(null);
    }
  }, [symbol]);

  // Show compact price in TopBar only after the hero price strip scrolls out of view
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
      { threshold: 0, rootMargin: '-64px 0px 0px 0px' },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [symbol]);

  // Countdown tick while Strategy Summary Sheet is open
  useEffect(() => {
    if (!isStrategyOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isStrategyOpen]);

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
    setIsLoadingCandles(true);
    setCandlesError(null);

    try {
      const res = await api.get<{ candles: CandleBar[] }>(
        `/api/market/candles?mode=${mode}&symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=200`,
      );
      if (seq !== candlesReqSeqRef.current) return;
      const list = [...(res.candles ?? [])].sort((a, b) => a.time - b.time);
      setCandles(list);
    } catch (err) {
      if (seq !== candlesReqSeqRef.current) return;
      setCandlesError(err instanceof Error ? err.message : '캔들 데이터를 불러오지 못했어요.');
    } finally {
      if (seq === candlesReqSeqRef.current) {
        setIsLoadingCandles(false);
      }
    }
  }, [api, mode, symbol, interval]);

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

          if (seriesRef.current) {
            try {
              seriesRef.current.update({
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

  strategyLinesRef.current = strategyLines;

  // Project strategy lines into right-edge non-overlapping badges and zone shading band
  const recomputeOverlay = useCallback(() => {
    const series = seriesRef.current;
    const host = chartHostRef.current;
    const lines = strategyLinesRef.current;

    if (!series || !host || lines.length === 0) {
      setOverlayBadges([]);
      setZoneBand(null);
      return;
    }

    const height = host.clientHeight || 360;
    const rawItems: Array<StrategyLineDef & { y: number }> = [];

    for (const line of lines) {
      const y = series.priceToCoordinate(line.price);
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

    // Zone Shading overlay: between long & short add (or entry) prices when rendered height >= 2px
    const longBoundary =
      lines.find((l) => l.id === 'add-long')?.price ??
      lines.find((l) => l.id === 'avg-long')?.price;
    const shortBoundary =
      lines.find((l) => l.id === 'add-short')?.price ??
      lines.find((l) => l.id === 'avg-short')?.price;

    if (longBoundary !== undefined && shortBoundary !== undefined) {
      const y1 = series.priceToCoordinate(longBoundary);
      const y2 = series.priceToCoordinate(shortBoundary);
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
  }, [currentPriceStr]);

  // Mount & cleanly remount lightweight-charts instance ONLY when `symbol` changes
  // (Interval changes preserve the chart instance and only swap series data!)
  useEffect(() => {
    const container = chartHostRef.current;
    if (!container) return;

    if (!supportsChartCanvas()) {
      setChartFallback(true);
      return;
    }

    setChartFallback(false);
    const colors = resolveChartThemeColors(resolvedTheme);

    let chart: IChartApi;
    let series: ISeriesApi<'Candlestick'>;

    try {
      chart = createChart(container, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: colors.background },
          textColor: colors.textTertiary,
        },
        grid: {
          vertLines: { color: colors.borderSubtle },
          horzLines: { color: colors.borderSubtle },
        },
        rightPriceScale: {
          borderColor: colors.borderStrong,
          scaleMargins: { top: 0.12, bottom: 0.12 },
        },
        timeScale: {
          borderColor: colors.borderStrong,
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 6,
        },
        crosshair: {
          vertLine: { color: colors.borderStrong },
          horzLine: { color: colors.borderStrong },
        },
      });

      series = chart.addCandlestickSeries({
        upColor: colors.success,
        downColor: colors.danger,
        borderUpColor: colors.success,
        borderDownColor: colors.danger,
        wickUpColor: colors.success,
        wickDownColor: colors.danger,
        priceFormat: {
          type: 'custom',
          formatter: (price: number) => formatPrice(symbol, price),
        },
        autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
          const base = original();
          if (!fitAllLinesRef.current || strategyLinesRef.current.length === 0) {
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
        },
      });
    } catch {
      setChartFallback(true);
      return;
    }

    chartApiRef.current = chart;
    seriesRef.current = series;

    let rafId: number | null = null;
    const syncHelperCaret = () => {
      const selTime = inspectedTimeRef.current;
      if (selTime === null || !chartHelperEnabledRef.current) return;
      try {
        const coord = chart.timeScale().timeToCoordinate(selTime as UTCTimestamp);
        const width = container.clientWidth || 320;
        const clamped = clampCaretX(coord, width);
        if (!clamped.visible) {
          setInspectedTime(null);
          setHelperCaretX(null);
        } else {
          setHelperCaretX(clamped.clampedX);
        }
      } catch {
        // ignore coordinate sync errors
      }
    };

    const scheduleOverlay = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        recomputeOverlay();
        syncHelperCaret();
      });
    };

    const onChartClick = (param: MouseEventParams) => {
      if (!chartHelperEnabledRef.current) return;
      const clickedTime = typeof param.time === 'number' ? param.time : null;
      if (clickedTime === null || clickedTime === inspectedTimeRef.current) {
        setInspectedTime(null);
        setHelperCaretX(null);
        return;
      }
      let rawX: number | null =
        param.point && Number.isFinite(param.point.x) ? param.point.x : null;
      if (rawX === null) {
        try {
          rawX = chart.timeScale().timeToCoordinate(clickedTime as UTCTimestamp);
        } catch {
          rawX = null;
        }
      }
      const width = container.clientWidth || 320;
      const clamped = clampCaretX(rawX, width);
      if (!clamped.visible) {
        setInspectedTime(null);
        setHelperCaretX(null);
        return;
      }
      setInspectedTime(clickedTime);
      setHelperCaretX(clamped.clampedX);
      triggerFeedback('tap');
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleOverlay);
    if (typeof chart.subscribeClick === 'function') {
      chart.subscribeClick(onChartClick);
    }
    container.addEventListener('wheel', scheduleOverlay, { passive: true });
    container.addEventListener('pointerup', scheduleOverlay, { passive: true });
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons !== 0) scheduleOverlay();
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (typeof chart.unsubscribeClick === 'function') {
        try {
          chart.unsubscribeClick(onChartClick);
        } catch {
          // ignore
        }
      }
      container.removeEventListener('wheel', scheduleOverlay);
      container.removeEventListener('pointerup', scheduleOverlay);
      container.removeEventListener('pointermove', onPointerMove);
      priceLinesRef.current = [];
      seriesRef.current = null;
      chartApiRef.current = null;
      try {
        chart.remove();
      } catch {
        // ignore cleanup error
      }
    };
    // Intentionally keyed by `symbol` so timeframe switches preserve the chart instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  // Apply theme updates reactively without recreating the chart
  useEffect(() => {
    const chart = chartApiRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const colors = resolveChartThemeColors(resolvedTheme);
    try {
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: colors.background },
          textColor: colors.textTertiary,
        },
        grid: {
          vertLines: { color: colors.borderSubtle },
          horzLines: { color: colors.borderSubtle },
        },
        rightPriceScale: { borderColor: colors.borderStrong },
        timeScale: { borderColor: colors.borderStrong },
      });
      series.applyOptions({
        upColor: colors.success,
        downColor: colors.danger,
        borderUpColor: colors.success,
        borderDownColor: colors.danger,
        wickUpColor: colors.success,
        wickDownColor: colors.danger,
      });
    } catch {
      // ignore
    }
  }, [resolvedTheme]);

  // Push candles + grouped fill markers onto series
  const symbolFills = useMemo(() => {
    const source = dashboard?.all_fills ?? dashboard?.recent_fills ?? [];
    return source.filter((f) => f.symbol.toUpperCase() === symbol);
  }, [dashboard, symbol]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;

    const colors = resolveChartThemeColors(resolvedTheme);

    try {
      series.setData(
        candles.map((bar) => ({
          time: bar.time as UTCTimestamp,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      );

      const grouped = groupFillMarkersByCandle(candles, symbolFills);
      const markers: SeriesMarker<UTCTimestamp>[] = grouped.map((g) => ({
        time: g.candleTime as UTCTimestamp,
        position: g.side === 'L' ? 'belowBar' : 'aboveBar',
        color: g.side === 'L' ? colors.success : colors.danger,
        shape: g.side === 'L' ? 'arrowUp' : 'arrowDown',
        text: g.label,
      }));
      series.setMarkers(markers);
    } catch {
      // ignore chart render issues in headless environments
    }

    recomputeOverlay();
  }, [candles, symbolFills, resolvedTheme, recomputeOverlay]);

  // Apply 6 strategy price lines onto series
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;

    for (const line of priceLinesRef.current) {
      try {
        series.removePriceLine(line);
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

    for (const def of strategyLines) {
      try {
        const created = series.createPriceLine({
          price: def.price,
          color: toneColor(def.tone),
          lineWidth: def.dashed ? 1 : 2,
          lineStyle: def.dashed ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: false,
          title: '',
        });
        priceLinesRef.current.push(created);
      } catch {
        // ignore
      }
    }

    if (fitAllLines && chartApiRef.current) {
      try {
        chartApiRef.current.priceScale('right').applyOptions({ autoScale: true });
      } catch {
        // ignore
      }
    }

    recomputeOverlay();
  }, [strategyLines, resolvedTheme, fitAllLines, recomputeOverlay]);

  const handleToggleFitAllLines = () => {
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

  // Resolve strategy config for S2-2b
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

  // Seed inline Zone edit fields when opening S2-2b
  useEffect(() => {
    if (!isStrategyOpen || !zoneConfig) return;
    setEditUnits(String(zoneConfig.allocated_units));
    setEditGapPct(zoneConfig.zone_gap_pct);
    setEditTpPct(zoneConfig.target_profit_pct);
    setEditMartingale(zoneConfig.martingale_multiplier);
  }, [isStrategyOpen, zoneConfig]);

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
      setIsStrategyOpen(false);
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
    if (!prefs.chartHelperEnabled || inspectedTime === null) return null;
    return buildTradingCandleInspection(inspectedTime, candles, symbolFills, strategyLines);
  }, [prefs.chartHelperEnabled, inspectedTime, candles, symbolFills, strategyLines]);

  useEffect(() => {
    setInspectedTime(null);
    setHelperCaretX(null);
  }, [symbol, interval]);

  const handleCloseHelperBubble = useCallback(() => {
    setInspectedTime(null);
    setHelperCaretX(null);
  }, []);

  return (
    <div
      className={`zr-symbol-page ${showTopBarPrice ? 'zr-symbol-page--price-sticky' : ''}`.trim()}
    >
      <TopBar
        variant="sub"
        backTo="/markets"
        title={
          <span className="zr-symbol-topbar-title">
            <SymbolBadge symbol={symbol} size="sm" />
            <span className="zr-symbol-topbar-meta">
              <span className="zr-symbol-topbar-name">{formatSymbolDisplay(symbol)}</span>
              {showTopBarPrice && currentPriceStr && (
                <span
                  className="zr-symbol-topbar-price ds-type-caption2 ds-fg-secondary ds-tabular-nums"
                  data-testid="topbar-sticky-price"
                >
                  {formatPrice(symbol, currentPriceStr)}
                </span>
              )}
            </span>
          </span>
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

      {/* Live Price & Active Position Summary */}
      <div className="zr-stack-sm">
        <div ref={heroPriceRef} className="zr-symbol-price-strip">
          <div className="zr-row">
            <RollingNumber
              value={currentPriceStr ? formatPrice(symbol, currentPriceStr) : '-'}
              resetKey={`${exchange}:${mode}:${symbol}`}
              className="ds-type-t1"
            />
          </div>
          <Badge tone={markFresh ? 'success' : 'neutral'} size="sm">
            {markFresh ? '마크 실시간' : '최근 스냅샷'}
          </Badge>
        </div>

        {(pairPosition?.long || pairPosition?.short) && (
          <div className="zr-symbol-position-pills">
            {pairPosition.long && (
              <Badge tone="success" size="md" className="ds-tabular-nums">
                롱 {formatPrice(symbol, pairPosition.long.entry_price)} ·{' '}
                {formatQty(pairPosition.long.quantity, 4)}
                {longPnl ? ` (${formatSignedUsdt(longPnl)})` : ''}
              </Badge>
            )}
            {pairPosition.short && (
              <Badge tone="danger" size="md" className="ds-tabular-nums">
                숏 {formatPrice(symbol, pairPosition.short.entry_price)} ·{' '}
                {formatQty(pairPosition.short.quantity, 4)}
                {shortPnl ? ` (${formatSignedUsdt(shortPnl)})` : ''}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Timeframe Selector & Chart View Controls */}
      <div className="zr-chart-toolbar">
        <div className="zr-interval-group" role="group" aria-label="캔들 타임프레임">
          {CHART_INTERVALS.map((tf) => (
            <button
              key={tf}
              type="button"
              aria-pressed={interval === tf}
              className={`zr-interval-btn ${interval === tf ? 'zr-interval-btn--active' : ''}`.trim()}
              onClick={() => setIntervalState(tf)}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="zr-view-controls">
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

      {/* Candlestick Chart Card + Strategy Overlay */}
      <div className="zr-chart-card">
        <div
          className="zr-chart-viewport"
          onDoubleClick={handleChartDoubleClick}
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
                  최근 {candles.length}봉 로드 완료 · 종가{' '}
                  {formatPrice(symbol, candles[candles.length - 1].close)}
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

          {/* Zone Shading + Non-Overlapping Left-Edge Micro-Tags */}
          <div className="zr-chart-overlay-layer" aria-hidden="true">
            {zoneBand && (
              <div
                className="zr-zone-band"
                style={{ top: `${zoneBand.top}px`, height: `${zoneBand.height}px` }}
              />
            )}
            {showLineLabels &&
              overlayBadges.map((badge) => (
                <div
                  key={badge.id}
                  className={`zr-strategy-badge zr-strategy-badge--${badge.tone}`}
                  style={{ top: `${badge.adjustedY}px` }}
                >
                  <span>{badge.shortLabel}</span>
                </div>
              ))}
          </div>

          <ChartHelperBubble
            open={Boolean(candleInspection)}
            caretX={helperCaretX}
            title={candleInspection?.kstLabel ?? ''}
            badge={
              candleInspection?.changePct !== null && candleInspection?.changePct !== undefined ? (
                <Badge
                  tone={candleInspection.changePct >= 0 ? 'success' : 'danger'}
                  size="sm"
                  className="ds-tabular-nums"
                >
                  {formatPercent(candleInspection.changePct, 2, true)}
                </Badge>
              ) : undefined
            }
            onClose={handleCloseHelperBubble}
            testId="trading-chart-helper-bubble"
          >
            {candleInspection && (
              <div className="zr-helper-content">
                <div className="zr-helper-ohlc ds-tabular-nums">
                  <span>
                    <span className="ds-fg-tertiary">시 </span>
                    {formatPrice(symbol, candleInspection.open)}
                  </span>
                  <span>
                    <span className="ds-fg-tertiary">고 </span>
                    {formatPrice(symbol, candleInspection.high)}
                  </span>
                  <span>
                    <span className="ds-fg-tertiary">저 </span>
                    {formatPrice(symbol, candleInspection.low)}
                  </span>
                  <span>
                    <span className="ds-fg-tertiary">종 </span>
                    {formatPrice(symbol, candleInspection.close)}
                  </span>
                </div>

                {candleInspection.fills.length > 0 && (
                  <div className="zr-helper-fills">
                    {candleInspection.fills.slice(0, 3).map((fill) => (
                      <div key={fill.id} className="zr-helper-fill-row ds-tabular-nums">
                        <Badge
                          tone={fill.position_side === 'LONG' ? 'success' : 'danger'}
                          size="sm"
                        >
                          {fill.position_side === 'LONG' ? '롱' : '숏'}
                        </Badge>
                        <span>
                          {formatQty(fill.quantity, 4)} @ {formatPrice(symbol, fill.price)}
                        </span>
                      </div>
                    ))}
                    {candleInspection.fills.length > 3 && (
                      <span className="ds-type-caption2 ds-fg-tertiary">
                        외 {candleInspection.fills.length - 3}건
                      </span>
                    )}
                  </div>
                )}

                {candleInspection.nearestLevel && (
                  <div className="zr-helper-nearest ds-tabular-nums">
                    <span
                      className={`zr-strategy-level-dot zr-strategy-level-dot--${candleInspection.nearestLevel.tone}`}
                      aria-hidden="true"
                    />
                    <span className="ds-fg-secondary">{candleInspection.nearestLevel.label}</span>
                    <span>{formatPrice(symbol, candleInspection.nearestLevel.price)}</span>
                    <span
                      className={`zr-strategy-level-div--${candleInspection.nearestLevel.tone}`}
                    >
                      ({candleInspection.nearestLevel.divergencePct})
                    </span>
                  </div>
                )}
              </div>
            )}
          </ChartHelperBubble>
        </div>
      </div>

      {/* 2x3 Strategy Reference Levels Summary Strip */}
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

      {/* Action Strip (1-Category Drill-down Triggers) */}
      <div className="zr-action-strip">
        <button
          type="button"
          className="zr-action-strip-btn"
          onClick={() => setIsOrderbookOpen(true)}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>호가창</span>
        </button>

        <button
          type="button"
          className="zr-action-strip-btn"
          onClick={() => setIsStrategyOpen(true)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>전략 요약</span>
        </button>

        <button
          type="button"
          className="zr-action-strip-btn"
          onClick={() => navigate(`/activity/fills?symbol=${encodeURIComponent(symbol)}`)}
        >
          <History size={16} aria-hidden="true" />
          <span>체결 내역</span>
        </button>
      </div>

      {/* Orderbook BottomSheet (S2-3 preview) */}
      <BottomSheet
        open={isOrderbookOpen}
        onClose={() => setIsOrderbookOpen(false)}
        title={`${formatSymbolDisplay(symbol)} 호가창`}
      >
        <OrderbookView
          symbol={symbol}
          compact
          onOpenFullScreen={() => {
            setIsOrderbookOpen(false);
            navigate(`/markets/${symbol}/orderbook`);
          }}
        />
      </BottomSheet>

      {/* S2-2b Strategy Summary BottomSheet */}
      <BottomSheet
        open={isStrategyOpen}
        onClose={() => setIsStrategyOpen(false)}
        title={`${formatSymbolDisplay(symbol)} 전략 요약`}
        footer={
          isAdmin && activeAccount && symbolStrategyType === 'zone' ? (
            dashboard?.split_strategies ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => {
                  setIsStrategyOpen(false);
                  navigate(`/settings/strategy?symbol=${encodeURIComponent(symbol)}`);
                }}
              >
                전략 설정 수정하기
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={isSavingStrategy}
                type="submit"
                form="zr-inline-zone-form"
              >
                전략 설정 저장하기
              </Button>
            )
          ) : undefined
        }
      >
        {!activeAccount ? (
          <EmptyState
            title="연결된 계좌가 없어요"
            description="상단 계좌 범위에서 계좌를 선택하면 포지션과 전략 요약을 확인할 수 있어요."
          />
        ) : (
          <div className="zr-stack-md">
            {/* Current Position Legs */}
            <div className="zr-stack-sm">
              <p className="ds-type-t4">현재 보유 포지션</p>
              {!pairPosition?.long && !pairPosition?.short ? (
                <Card variant="subtle" padding="compact">
                  <p className="ds-type-body2 ds-fg-secondary">
                    현재 이 종목으로 보유 중인 포지션이 없어요.
                  </p>
                </Card>
              ) : (
                <div className="zr-stack-sm">
                  {pairPosition.long && (
                    <Card variant="subtle" padding="compact">
                      <div className="zr-row-between">
                        <Badge tone="success" size="sm">
                          롱 (LONG)
                        </Badge>
                        <span
                          className={`ds-type-body2 ds-tabular-nums ${
                            longPnl && longPnl.gt(0)
                              ? 'ds-fg-success'
                              : longPnl && longPnl.lt(0)
                                ? 'ds-fg-danger'
                                : 'ds-fg-primary'
                          }`}
                          style={{ fontWeight: 600 }}
                        >
                          {longPnl ? formatSignedUsdt(longPnl) : '-'}
                        </span>
                      </div>
                      <div className="zr-row-between ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                        <span>진입가 {formatPrice(symbol, pairPosition.long.entry_price)}</span>
                        <span>수량 {formatQty(pairPosition.long.quantity, 4)}</span>
                      </div>
                    </Card>
                  )}

                  {pairPosition.short && (
                    <Card variant="subtle" padding="compact">
                      <div className="zr-row-between">
                        <Badge tone="danger" size="sm">
                          숏 (SHORT)
                        </Badge>
                        <span
                          className={`ds-type-body2 ds-tabular-nums ${
                            shortPnl && shortPnl.gt(0)
                              ? 'ds-fg-success'
                              : shortPnl && shortPnl.lt(0)
                                ? 'ds-fg-danger'
                                : 'ds-fg-primary'
                          }`}
                          style={{ fontWeight: 600 }}
                        >
                          {shortPnl ? formatSignedUsdt(shortPnl) : '-'}
                        </span>
                      </div>
                      <div className="zr-row-between ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                        <span>진입가 {formatPrice(symbol, pairPosition.short.entry_price)}</span>
                        <span>수량 {formatQty(pairPosition.short.quantity, 4)}</span>
                      </div>
                    </Card>
                  )}
                </div>
              )}
            </div>

            {/* Strategy Config Section */}
            <div className="zr-stack-sm">
              <div className="zr-row-between">
                <p className="ds-type-t4">적용 전략</p>
                <Badge tone={symbolStrategyType === 'trend' ? 'brand' : 'success'} size="md">
                  {symbolStrategyType === 'trend' ? '추세추종 (Trend)' : '존리커버리 (Zone)'}
                </Badge>
              </div>

              {symbolStrategyType === 'trend' ? (
                <Card variant="subtle" padding="compact">
                  <div className="zr-strat-kv-grid ds-tabular-nums">
                    <div className="zr-strat-kv">
                      <span className="ds-type-caption2 ds-fg-tertiary">배치 유닛</span>
                      <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                        {trendConfig?.allocated_units ?? '-'} U
                      </span>
                    </div>
                    <div className="zr-strat-kv">
                      <span className="ds-type-caption2 ds-fg-tertiary">목표 수익률</span>
                      <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                        {trendConfig ? `${trendConfig.trend_tp_pct}%` : '-'}
                      </span>
                    </div>
                    <div className="zr-strat-kv">
                      <span className="ds-type-caption2 ds-fg-tertiary">레버리지</span>
                      <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                        {trendConfig?.leverage ??
                          dashboard?.position_strategies?.[symbol]?.leverage ??
                          5}
                        x
                      </span>
                    </div>
                    <div className="zr-strat-kv">
                      <span className="ds-type-caption2 ds-fg-tertiary">다음 마감봉</span>
                      <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                        {nextTrendClose.formattedKst}
                      </span>
                    </div>
                  </div>
                  <p className="ds-type-caption1 ds-fg-secondary">
                    추세추종 종목은 읽기 전용으로 표시돼요. 세부 파라미터는 자본·전략 배분 화면에서
                    바꿀 수 있어요.
                  </p>
                </Card>
              ) : canInlineEditZone ? (
                <form
                  id="zr-inline-zone-form"
                  className="zr-stack-sm"
                  onSubmit={handleSaveInlineZoneSettings}
                >
                  <div className="zr-strat-kv-grid">
                    <TextField
                      label="배치 유닛"
                      unit="U"
                      tabularNums
                      value={editUnits}
                      onChange={(e) => setEditUnits(e.target.value)}
                    />
                    <TextField
                      label="존 갭"
                      unit="%"
                      tabularNums
                      value={editGapPct}
                      onChange={(e) => setEditGapPct(e.target.value)}
                    />
                    <TextField
                      label="목표 수익률"
                      unit="%"
                      tabularNums
                      value={editTpPct}
                      onChange={(e) => setEditTpPct(e.target.value)}
                    />
                    <TextField
                      label="마틴게일 배수"
                      unit="x"
                      tabularNums
                      value={editMartingale}
                      onChange={(e) => setEditMartingale(e.target.value)}
                    />
                  </div>
                </form>
              ) : (
                <div className="zr-strat-kv-grid ds-tabular-nums">
                  <div className="zr-strat-kv">
                    <span className="ds-type-caption2 ds-fg-tertiary">배치 유닛</span>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      {zoneConfig?.allocated_units ?? '-'} U
                    </span>
                  </div>
                  <div className="zr-strat-kv">
                    <span className="ds-type-caption2 ds-fg-tertiary">존 갭</span>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      {zoneConfig ? `${zoneConfig.zone_gap_pct}%` : '-'}
                    </span>
                  </div>
                  <div className="zr-strat-kv">
                    <span className="ds-type-caption2 ds-fg-tertiary">목표 수익률</span>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      {zoneConfig ? `${zoneConfig.target_profit_pct}%` : '-'}
                    </span>
                  </div>
                  <div className="zr-strat-kv">
                    <span className="ds-type-caption2 ds-fg-tertiary">마틴게일 배수</span>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      {zoneConfig ? `${zoneConfig.martingale_multiplier}x` : '-'}
                    </span>
                  </div>
                </div>
              )}

              {/* Martingale 1~3 Step Preview for Zone strategy */}
              {symbolStrategyType === 'zone' && (
                <div className="zr-stack-sm">
                  <div className="zr-row-between">
                    <span className="ds-type-caption1 ds-fg-secondary">
                      1~3차 마틴게일 투입 미리보기
                    </span>
                    <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                      1유닛 = {formatUsdt(unitUsdtDec, 0)}
                    </span>
                  </div>
                  <div className="zr-martingale-list">
                    {martingalePreview.map((item) => (
                      <div key={item.step} className="zr-martingale-row ds-tabular-nums">
                        <span className="ds-fg-secondary">{item.step}차 추가 진입</span>
                        <span style={{ fontWeight: 600 }}>
                          {item.units.toFixed(2)} U · {formatUsdt(item.budgetUsdt, 2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isAdmin && symbolStrategyType === 'zone' && dashboard?.split_strategies && (
                <p className="ds-type-caption1 ds-fg-tertiary">
                  분리 전략 모드가 켜져 있어요. 아래 버튼을 누르면 자본·전략 배분 화면에서 안전하게
                  수정할 수 있어요.
                </p>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
