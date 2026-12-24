import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ColorType,
  LineStyle,
  createChart,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type LineData,
  type LogicalRange,
  type MouseEventParams,
  type Range,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  Badge,
  BottomSheet,
  BrandStarIcon,
  Button,
  ChartHelperBubble,
  EmptyState,
  InflectionWaveIcon,
  NavigatingError,
  Skeleton,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TextField,
  TopBar,
  useToast,
} from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { useTheme, type ResolvedTheme } from '@/app/ThemeProvider';
import { useScope } from '@/core/scope/ScopeContext';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { isUsingMockTransport } from '@/core/network/httpClient';
import { subscribeMarketWs } from '@/core/realtime/wsManager';
import {
  STORAGE_KEYS,
  readJsonStorage,
  writeJsonStorage,
} from '@/core/storage/storageKeys';
import {
  formatPercent,
  formatPrice,
  formatSymbolDisplay,
} from '@/core/math/decimal';
import type {
  CandleBar,
  CandleInterval,
  InstrumentInfo,
  InstrumentsResponse,
  TickerSnapshot,
} from '@/types/domain';
import {
  computeSymbolPivotSummary,
  detectPivots,
  mergeCandlesAscending,
  normalizeCandlesToPercent,
  type PivotPoint,
  type PivotWindow,
  type TrendVerdictTone,
} from './pivotDetector';
import {
  buildInflectionPointInspection,
  clampCaretX,
} from '@/features/trading-chart/chartHelperMath';
import './inflection.css';

type ScaleMode = 'wave' | 'pct';
type RenderMode = 'hybrid' | 'line' | 'candles';
type InflectionInterval = Extract<CandleInterval, '5m' | '15m' | '1h' | '4h' | '1d'>;
type RgbTuple = [number, number, number];

const DEFAULT_SELECTED_SYMBOLS = ['BTCUSDT', 'ETHUSDT'] as const;
const MAX_SELECTED_SYMBOLS = 6;
const MAX_BARS = 3000;
const INITIAL_LIMIT = 500;
const BACKFILL_LIMIT = 500;
const INITIAL_VISIBLE_BARS = 80;
const CHART_RIGHT_OFFSET_BARS = 6;
const MIN_BACKFILL_BARS = 20;
const MIN_HEALTHY_VISIBLE_BARS = 5;
const TICKER_THROTTLE_MS = 250;

const INTERVAL_OPTIONS: InflectionInterval[] = ['5m', '15m', '1h', '4h', '1d'];

const WINDOW_OPTIONS: Array<{ value: PivotWindow; label: string }> = [
  { value: 3, label: 'n=3 민감' },
  { value: 5, label: 'n=5 표준' },
  { value: 10, label: 'n=10 장기' },
];

const RENDER_MODE_OPTIONS: Array<{ value: RenderMode; label: string }> = [
  { value: 'hybrid', label: '캔들+라인' },
  { value: 'line', label: '전체 라인' },
  { value: 'candles', label: '기준 캔들' },
];

/**
 * 6 semantic CSS variables for multi-symbol series palette.
 * DOM elements reference `var(...)` directly; canvas resolves computed color to RGBA.
 */
const SERIES_COLOR_TOKENS = [
  '--ds-color-fg-brand',
  '--ds-color-fg-success',
  '--ds-color-fg-warning',
  '--ds-color-fg-danger',
  '--ds-color-fg-info',
  '--ds-color-fg-secondary',
] as const;

const FALLBACK_SERIES_HSL_LIGHT: Array<[number, number, number]> = [
  [230, 66, 47],
  [158, 84, 24],
  [30, 82, 32],
  [4, 76, 40],
  [202, 95, 26],
  [220, 16, 35],
];

const FALLBACK_SERIES_HSL_DARK: Array<[number, number, number]> = [
  [231, 100, 78],
  [158, 64, 52],
  [43, 96, 56],
  [0, 91, 71],
  [213, 94, 68],
  [220, 20, 81],
];

function hslToRgb(h: number, s: number, l: number): RgbTuple {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function toRgba(rgb: RgbTuple, alpha = 1): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function isJsdomEnvironment(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    /jsdom/i.test(navigator.userAgent)
  );
}

function supportsChartCanvas(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (isJsdomEnvironment()) return false;
  try {
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && probe.getContext('2d') !== null;
  } catch {
    return false;
  }
}

let cachedColorCtx: CanvasRenderingContext2D | null | undefined;

function getColorCanvasContext(): CanvasRenderingContext2D | null {
  if (cachedColorCtx !== undefined) return cachedColorCtx;
  if (typeof document === 'undefined' || isJsdomEnvironment()) {
    cachedColorCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    cachedColorCtx = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    cachedColorCtx = null;
  }
  return cachedColorCtx;
}

const RGB_RE = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i;

function resolveCssTokenToRgb(tokenName: string, fallbackRgb: RgbTuple): RgbTuple {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallbackRgb;
  }
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(tokenName)
    .trim();
  if (!raw) return fallbackRgb;

  const rgbMatch = RGB_RE.exec(raw);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }

  const ctx = getColorCanvasContext();
  if (ctx) {
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = raw;
      ctx.fillRect(0, 0, 1, 1);
      const pixel = ctx.getImageData(0, 0, 1, 1).data;
      if (pixel[3] > 0) {
        return [pixel[0], pixel[1], pixel[2]];
      }
    } catch {
      // fall through to deterministic accessible RGB fallback
    }
  }

  return fallbackRgb;
}

interface ChartThemePalette {
  bgElevated: RgbTuple;
  fgSecondary: RgbTuple;
  borderSubtle: RgbTuple;
  borderDefault: RgbTuple;
  fgSuccess: RgbTuple;
  fgDanger: RgbTuple;
  series: RgbTuple[];
}

function readChartThemePalette(resolvedTheme: ResolvedTheme): ChartThemePalette {
  const isDark = resolvedTheme === 'dark';
  const fallbackSeries = (isDark ? FALLBACK_SERIES_HSL_DARK : FALLBACK_SERIES_HSL_LIGHT).map(
    ([h, s, l]) => hslToRgb(h, s, l),
  );

  return {
    bgElevated: resolveCssTokenToRgb(
      '--ds-color-bg-elevated',
      isDark ? hslToRgb(221, 19, 17) : hslToRgb(0, 0, 100),
    ),
    fgSecondary: resolveCssTokenToRgb(
      '--ds-color-fg-secondary',
      isDark ? hslToRgb(220, 20, 81) : hslToRgb(220, 16, 35),
    ),
    borderSubtle: resolveCssTokenToRgb(
      '--ds-color-border-subtle',
      isDark ? hslToRgb(221, 19, 17) : hslToRgb(220, 20, 95),
    ),
    borderDefault: resolveCssTokenToRgb(
      '--ds-color-border-default',
      isDark ? hslToRgb(219, 18, 25) : hslToRgb(220, 20, 90),
    ),
    fgSuccess: resolveCssTokenToRgb('--ds-color-fg-success', fallbackSeries[1]),
    fgDanger: resolveCssTokenToRgb('--ds-color-fg-danger', fallbackSeries[3]),
    series: SERIES_COLOR_TOKENS.map((token, idx) =>
      resolveCssTokenToRgb(token, fallbackSeries[idx]),
    ),
  };
}

function normalizeSymbolParam(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s/]+/g, '').toUpperCase();
  if (!/^[A-Z0-9]{2,32}$/.test(cleaned)) return null;
  return cleaned;
}

function normalizeSymbolList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const sym = normalizeSymbolParam(item);
    if (sym && !seen.has(sym)) {
      seen.add(sym);
      result.push(sym);
    }
  }
  return result;
}

function ensureSymbolInSelection(
  current: string[],
  targetSymbol: string,
): string[] {
  if (current.includes(targetSymbol)) {
    return current;
  }
  if (current.length < MAX_SELECTED_SYMBOLS) {
    return [targetSymbol, ...current];
  }
  return [targetSymbol, ...current.slice(0, MAX_SELECTED_SYMBOLS - 1)];
}

function normalizeIncomingCandle(bar: CandleBar): CandleBar {
  const normalizedTime = bar.time > 1e11 ? Math.floor(bar.time / 1000) : bar.time;
  return {
    ...bar,
    time: normalizedTime,
  };
}

function mapVerdictBadgeTone(tone: TrendVerdictTone): {
  badgeTone: BadgeTone;
  extraClass: string;
} {
  if (tone === 'info') {
    return { badgeTone: 'brand', extraClass: 'inf-badge--info' };
  }
  return { badgeTone: tone, extraClass: '' };
}

interface CandlesApiResponse {
  symbol: string;
  interval: CandleInterval;
  candles: CandleBar[];
}

interface ManagedSeries {
  symbol: string;
  kind: 'candlestick' | 'line';
  series: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>;
  colorRgb: RgbTuple;
  isPrimary: boolean;
  zeroLine?: IPriceLine | null;
}

function buildMarkersForSymbol(
  pivots: PivotPoint[],
  palette: ChartThemePalette,
  isFocused: boolean,
): SeriesMarker<UTCTimestamp>[] {
  return pivots.map((pivot) => ({
    time: pivot.time as UTCTimestamp,
    position: pivot.type === 'high' ? 'aboveBar' : 'belowBar',
    shape: pivot.type === 'high' ? 'arrowDown' : 'arrowUp',
    color: toRgba(pivot.type === 'high' ? palette.fgDanger : palette.fgSuccess, 1),
    text: pivot.type === 'high' ? 'H' : 'L',
    size: isFocused ? 2 : 1,
  }));
}

export function InflectionPage() {
  const [searchParams] = useSearchParams();
  const { exchange, mode, api } = useScope();
  const { resolvedTheme } = useTheme();
  const { showToast } = useToast();

  const querySymbol = useMemo(
    () => normalizeSymbolParam(searchParams.get('symbol')),
    [searchParams],
  );

  // Restore favorites & selected symbols from global localStorage keys
  const [favorites, setFavorites] = useState<string[]>(() =>
    normalizeSymbolList(
      readJsonStorage<string[]>(STORAGE_KEYS.INFLECTION_FAVORITES_GLOBAL, []),
    ),
  );

  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(() => {
    const stored = normalizeSymbolList(
      readJsonStorage<string[]>(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL, []),
    ).slice(0, MAX_SELECTED_SYMBOLS);
    const base = stored.length > 0 ? stored : [...DEFAULT_SELECTED_SYMBOLS];
    return querySymbol ? ensureSymbolInSelection(base, querySymbol) : base;
  });

  const [primarySymbol, setPrimarySymbol] = useState<string>(() => {
    if (querySymbol) return querySymbol;
    const stored = normalizeSymbolList(
      readJsonStorage<string[]>(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL, []),
    );
    return stored[0] ?? DEFAULT_SELECTED_SYMBOLS[0];
  });

  const [focusedSymbol, setFocusedSymbol] = useState<string | null>(null);
  const [interval, setInterval] = useState<InflectionInterval>('15m');
  const [scaleMode, setScaleMode] = useState<ScaleMode>('wave');
  const [renderMode, setRenderMode] = useState<RenderMode>('hybrid');
  const [windowN, setWindowN] = useState<PivotWindow>(5);

  // Candles & live ticker prices per symbol
  const [candlesBySymbol, setCandlesBySymbol] = useState<Record<string, CandleBar[]>>({});
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Collapsible pivot summary drawer
  const [summaryOpen, setSummaryOpen] = useState(true);

  // Symbol Picker BottomSheet state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [instruments, setInstruments] = useState<InstrumentInfo[]>([]);
  const [isLoadingInstruments, setIsLoadingInstruments] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Refs for chart, series, backfill guards, and visible range preservation
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const managedSeriesRef = useRef<Map<string, ManagedSeries>>(new Map());
  const fetchSeqRef = useRef(0);
  const backfillInFlightRef = useRef(false);
  const isInitialLoadingRef = useRef(false);
  const needsInitialViewportRef = useRef(true);
  const pendingVisibleRangeRef = useRef<Range<Time> | null>(null);
  const prevSelectionKeyRef = useRef(`${primarySymbol}|${selectedSymbols.join(',')}`);
  const candlesBySymbolRef = useRef<Record<string, CandleBar[]>>({});
  candlesBySymbolRef.current = candlesBySymbol;

  const selectedSymbolsKey = useMemo(() => selectedSymbols.join(','), [selectedSymbols]);

  // React to `?symbol=...` changes while mounted
  useEffect(() => {
    if (!querySymbol) return;
    setSelectedSymbols((prev) => ensureSymbolInSelection(prev, querySymbol));
    setPrimarySymbol(querySymbol);
  }, [querySymbol]);

  // Keep primarySymbol valid if selectedSymbols changes
  useEffect(() => {
    if (selectedSymbols.length > 0 && !selectedSymbols.includes(primarySymbol)) {
      setPrimarySymbol(selectedSymbols[0]);
    }
  }, [selectedSymbols, primarySymbol]);

  // Persist favorites & selectedSymbols to global localStorage
  useEffect(() => {
    writeJsonStorage(STORAGE_KEYS.INFLECTION_FAVORITES_GLOBAL, favorites);
  }, [favorites]);

  useEffect(() => {
    writeJsonStorage(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL, selectedSymbols);
  }, [selectedSymbols]);

  // Load instruments list for Symbol Picker
  useEffect(() => {
    let cancelled = false;
    setIsLoadingInstruments(true);
    api
      .get<InstrumentsResponse>(`/api/market/instruments?mode=${mode}`)
      .then((res) => {
        if (cancelled) return;
        setInstruments(res.instruments ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        setInstruments([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingInstruments(false);
      });

    return () => {
      cancelled = true;
    };
  }, [api, exchange, mode]);

  // Reset candle cache when scope (exchange/mode) or interval changes
  const scopeIntervalKey = `${exchange}:${mode}:${interval}`;
  const prevScopeIntervalRef = useRef(scopeIntervalKey);

  const loadCandlesForSymbols = useCallback(
    async (symbolsToFetch: string[], replaceAll: boolean) => {
      if (symbolsToFetch.length === 0) return;
      const seq = ++fetchSeqRef.current;
      if (replaceAll) {
        isInitialLoadingRef.current = true;
        needsInitialViewportRef.current = true;
        pendingVisibleRangeRef.current = null;
        setIsInitialLoading(true);
        setLoadError(null);
      }

      const results = await Promise.allSettled(
        symbolsToFetch.map((sym) =>
          api.get<CandlesApiResponse>(
            `/api/market/candles?mode=${mode}&symbol=${encodeURIComponent(sym)}&interval=${interval}&limit=${INITIAL_LIMIT}`,
          ),
        ),
      );

      if (seq !== fetchSeqRef.current) return;

      let successCount = 0;
      const nextEntries: Record<string, CandleBar[]> = {};

      results.forEach((result, idx) => {
        const sym = symbolsToFetch[idx];
        if (result.status === 'fulfilled') {
          const bars = (result.value.candles ?? []).map(normalizeIncomingCandle);
          nextEntries[sym] = mergeCandlesAscending([], bars, MAX_BARS);
          successCount += 1;
        }
      });

      if (successCount === 0 && replaceAll) {
        setLoadError('차트 데이터를 불러오지 못했어요.');
      } else {
        setLoadError(null);
      }

      setCandlesBySymbol((prev) => {
        const base = replaceAll ? {} : { ...prev };
        for (const [sym, bars] of Object.entries(nextEntries)) {
          base[sym] = bars;
        }
        return base;
      });

      if (replaceAll) {
        isInitialLoadingRef.current = false;
        setIsInitialLoading(false);
      }
    },
    [api, mode, interval],
  );

  // Trigger initial fetch on scope/interval change or when new symbols are added
  useEffect(() => {
    const scopeChanged = prevScopeIntervalRef.current !== scopeIntervalKey;
    prevScopeIntervalRef.current = scopeIntervalKey;

    if (scopeChanged) {
      setLivePrices({});
      void loadCandlesForSymbols(selectedSymbols, true);
      return;
    }

    const missing = selectedSymbols.filter(
      (sym) => !candlesBySymbolRef.current[sym] || candlesBySymbolRef.current[sym].length === 0,
    );
    if (missing.length > 0) {
      void loadCandlesForSymbols(missing, Object.keys(candlesBySymbolRef.current).length === 0);
    }
  }, [scopeIntervalKey, selectedSymbolsKey, selectedSymbols, loadCandlesForSymbols]);

  // Dual WebSocket per selected symbol (candle + 250ms throttled ticker)
  useEffect(() => {
    const unsubscribers: Array<() => void> = [];
    const lastTickerAt = new Map<string, number>();
    const pendingTickers = new Map<string, number>();
    const pendingTimers = new Map<string, number>();

    const applyLivePrice = (sym: string, price: number) => {
      if (!Number.isFinite(price) || price <= 0) return;
      setLivePrices((prev) => (prev[sym] === price ? prev : { ...prev, [sym]: price }));
      setCandlesBySymbol((prev) => {
        const bars = prev[sym];
        if (!bars || bars.length === 0) return prev;
        const last = bars[bars.length - 1];
        if (last.close === price && price <= last.high && price >= last.low) {
          return prev;
        }
        const updatedLast: CandleBar = {
          ...last,
          close: price,
          high: Math.max(last.high, price),
          low: Math.min(last.low, price),
        };
        const nextBars = bars.slice(0, -1);
        nextBars.push(updatedLast);
        return { ...prev, [sym]: nextBars };
      });
    };

    for (const sym of selectedSymbols) {
      const unsubCandle = subscribeMarketWs<CandleBar>(
        {
          exchange,
          mode,
          symbol: sym,
          channel: 'candle',
          interval,
          context: 'inflection',
        },
        {
          onData: (env) => {
            if (isInitialLoadingRef.current) return;
            if (!env.data || typeof env.data.time !== 'number') return;
            const incoming = normalizeIncomingCandle(env.data);
            setCandlesBySymbol((prev) => {
              const existing = prev[sym];
              if (!existing || existing.length === 0) return prev;
              const merged = mergeCandlesAscending(existing, [incoming], MAX_BARS);
              return { ...prev, [sym]: merged };
            });
          },
        },
      );
      unsubscribers.push(unsubCandle);

      const unsubTicker = subscribeMarketWs<TickerSnapshot>(
        {
          exchange,
          mode,
          symbol: sym,
          channel: 'ticker',
          context: 'inflection',
        },
        {
          onData: (env) => {
            const rawPrice = env.data?.last_price;
            const parsed = Number(rawPrice);
            if (!Number.isFinite(parsed) || parsed <= 0) return;

            const now = Date.now();
            const prevAt = lastTickerAt.get(sym) ?? 0;
            const elapsed = now - prevAt;

            if (elapsed >= TICKER_THROTTLE_MS) {
              lastTickerAt.set(sym, now);
              const timerId = pendingTimers.get(sym);
              if (timerId !== undefined) {
                window.clearTimeout(timerId);
                pendingTimers.delete(sym);
              }
              pendingTickers.delete(sym);
              applyLivePrice(sym, parsed);
            } else {
              pendingTickers.set(sym, parsed);
              if (!pendingTimers.has(sym)) {
                const waitMs = TICKER_THROTTLE_MS - elapsed;
                const timerId = window.setTimeout(() => {
                  pendingTimers.delete(sym);
                  const latest = pendingTickers.get(sym);
                  pendingTickers.delete(sym);
                  if (latest !== undefined) {
                    lastTickerAt.set(sym, Date.now());
                    applyLivePrice(sym, latest);
                  }
                }, waitMs);
                pendingTimers.set(sym, timerId);
              }
            }
          },
        },
      );
      unsubscribers.push(unsubTicker);
    }

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
      for (const timerId of pendingTimers.values()) {
        window.clearTimeout(timerId);
      }
      pendingTimers.clear();
      pendingTickers.clear();
    };
  }, [exchange, mode, interval, selectedSymbolsKey, selectedSymbols]);

  // Check whether all selected symbols have reached the 3,000 bar cap
  const isBackfillCapped = useMemo(() => {
    if (selectedSymbols.length === 0) return false;
    const loadedCounts = selectedSymbols.map((sym) => candlesBySymbol[sym]?.length ?? 0);
    return loadedCounts.every((count) => count >= MAX_BARS);
  }, [selectedSymbols, candlesBySymbol]);

  const primaryBarCount = candlesBySymbol[primarySymbol]?.length ?? 0;

  // Manual & auto historical backfill (500 bars per symbol, capped at 3,000)
  const handleBackfill = useCallback(async () => {
    if (backfillInFlightRef.current || isInitialLoadingRef.current) return;

    const eligible = selectedSymbols.filter((sym) => {
      const bars = candlesBySymbolRef.current[sym];
      return bars && bars.length >= MIN_BACKFILL_BARS && bars.length < MAX_BARS;
    });

    if (eligible.length === 0) return;

    backfillInFlightRef.current = true;
    setIsBackfilling(true);

    // Capture current visible range before data merge to prevent chart jump
    if (chartRef.current) {
      try {
        const range = chartRef.current.timeScale().getVisibleRange();
        pendingVisibleRangeRef.current =
          range && Number(range.from) < Number(range.to) ? range : null;
      } catch {
        pendingVisibleRangeRef.current = null;
      }
    }

    try {
      const results = await Promise.allSettled(
        eligible.map((sym) => {
          const oldestTime = candlesBySymbolRef.current[sym][0].time;
          // Mock server expects epoch seconds for end_time; real backend expects epoch ms (oldestTime * 1000 - 1)
          const endTimeParam = isUsingMockTransport()
            ? Math.max(1, oldestTime - 1)
            : oldestTime * 1000 - 1;
          return api.get<CandlesApiResponse>(
            `/api/market/candles?mode=${mode}&symbol=${encodeURIComponent(sym)}&interval=${interval}&limit=${BACKFILL_LIMIT}&end_time=${endTimeParam}`,
          );
        }),
      );

      setCandlesBySymbol((prev) => {
        const next = { ...prev };
        results.forEach((result, idx) => {
          const sym = eligible[idx];
          if (result.status === 'fulfilled') {
            const incoming = (result.value.candles ?? []).map(normalizeIncomingCandle);
            next[sym] = mergeCandlesAscending(prev[sym] ?? [], incoming, MAX_BARS);
          }
        });
        return next;
      });
    } finally {
      backfillInFlightRef.current = false;
      setIsBackfilling(false);
    }
  }, [api, mode, interval, selectedSymbols]);

  const handleBackfillRef = useRef(handleBackfill);
  handleBackfillRef.current = handleBackfill;

  // Compute pivots & summary per selected symbol
  const pivotsBySymbol = useMemo(() => {
    const map: Record<string, PivotPoint[]> = {};
    for (const sym of selectedSymbols) {
      map[sym] = detectPivots(candlesBySymbol[sym] ?? [], windowN);
    }
    return map;
  }, [selectedSymbols, candlesBySymbol, windowN]);

  const summaryBySymbol = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeSymbolPivotSummary>> = {};
    for (const sym of selectedSymbols) {
      map[sym] = computeSymbolPivotSummary(
        candlesBySymbol[sym] ?? [],
        pivotsBySymbol[sym] ?? [],
        livePrices[sym],
      );
    }
    return map;
  }, [selectedSymbols, candlesBySymbol, pivotsBySymbol, livePrices]);

  // Resolve chart palette reacting to theme changes
  const chartPalette = useMemo(() => readChartThemePalette(resolvedTheme), [resolvedTheme]);

  // Map symbol -> semantic CSS token index (0..5)
  const symbolColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    selectedSymbols.forEach((sym, idx) => {
      map.set(sym, idx % SERIES_COLOR_TOKENS.length);
    });
    return map;
  }, [selectedSymbols]);

  const symbolColorVarMap = useMemo(() => {
    const map = new Map<string, string>();
    selectedSymbols.forEach((sym, idx) => {
      map.set(sym, `var(${SERIES_COLOR_TOKENS[idx % SERIES_COLOR_TOKENS.length]})`);
    });
    return map;
  }, [selectedSymbols]);

  // Chart helper speech-bubble inspection state
  const { prefs } = useUserPreferences();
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

  useEffect(() => {
    setInspectedTime(null);
    setHelperCaretX(null);
  }, [interval]);

  const handleCloseHelperBubble = useCallback(() => {
    setInspectedTime(null);
    setHelperCaretX(null);
  }, []);

  const inflectionInspection = useMemo(() => {
    if (!prefs.chartHelperEnabled || inspectedTime === null) return null;
    return buildInflectionPointInspection(
      inspectedTime,
      selectedSymbols,
      primarySymbol,
      scaleMode,
      candlesBySymbol,
      pivotsBySymbol,
      symbolColorVarMap,
    );
  }, [
    prefs.chartHelperEnabled,
    inspectedTime,
    selectedSymbols,
    primarySymbol,
    scaleMode,
    candlesBySymbol,
    pivotsBySymbol,
    symbolColorVarMap,
  ]);

  // 1) Mount & clean up lightweight-charts instance (guarded for JSDOM)
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container || !supportsChartCanvas()) return;

    let chart: IChartApi | null = null;
    try {
      chart = createChart(container, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: toRgba(chartPalette.bgElevated, 1) },
          textColor: toRgba(chartPalette.fgSecondary, 1),
        },
        grid: {
          vertLines: { color: toRgba(chartPalette.borderSubtle, 0.8) },
          horzLines: { color: toRgba(chartPalette.borderSubtle, 0.8) },
        },
        rightPriceScale: {
          visible: true,
          borderColor: toRgba(chartPalette.borderDefault, 1),
          scaleMargins: { top: 0.08, bottom: 0.08 },
        },
        timeScale: {
          timeVisible: true,
          secondsVisible: false,
          borderColor: toRgba(chartPalette.borderDefault, 1),
          rightOffset: CHART_RIGHT_OFFSET_BARS,
        },
        crosshair: {
          vertLine: { color: toRgba(chartPalette.borderDefault, 0.9) },
          horzLine: { color: toRgba(chartPalette.borderDefault, 0.9) },
        },
      });
    } catch {
      chartRef.current = null;
      return;
    }

    chartRef.current = chart;

    let rafId: number | null = null;
    const syncHelperCaret = () => {
      const selTime = inspectedTimeRef.current;
      if (selTime === null || !chartHelperEnabledRef.current || !chart) return;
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

    const onVisibleLogicalRangeChange = (range: LogicalRange | null) => {
      if (
        range &&
        range.from < MIN_BACKFILL_BARS &&
        !isInitialLoadingRef.current &&
        !needsInitialViewportRef.current
      ) {
        void handleBackfillRef.current();
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          syncHelperCaret();
        });
      }
    };

    const onChartClick = (param: MouseEventParams) => {
      if (!chartHelperEnabledRef.current || !chart) return;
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

    try {
      chart.timeScale().subscribeVisibleLogicalRangeChange(onVisibleLogicalRangeChange);
      if (typeof chart.subscribeClick === 'function') {
        chart.subscribeClick(onChartClick);
      }
    } catch {
      // ignore if mocked chart omits subscribeVisibleLogicalRangeChange
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      try {
        chart?.timeScale().unsubscribeVisibleLogicalRangeChange(onVisibleLogicalRangeChange);
        if (typeof chart?.unsubscribeClick === 'function') {
          chart.unsubscribeClick(onChartClick);
        }
      } catch {
        // ignore cleanup error
      }
      managedSeriesRef.current.clear();
      try {
        chart?.remove();
      } catch {
        // ignore cleanup error
      }
      chartRef.current = null;
    };
  }, []);

  // 2) Apply theme palette updates to existing chart instance
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: toRgba(chartPalette.bgElevated, 1) },
          textColor: toRgba(chartPalette.fgSecondary, 1),
        },
        grid: {
          vertLines: { color: toRgba(chartPalette.borderSubtle, 0.8) },
          horzLines: { color: toRgba(chartPalette.borderSubtle, 0.8) },
        },
        rightPriceScale: {
          borderColor: toRgba(chartPalette.borderDefault, 1),
        },
        timeScale: {
          borderColor: toRgba(chartPalette.borderDefault, 1),
        },
      });
    } catch {
      // ignore in mocked environments
    }
  }, [chartPalette]);

  // 3) Rebuild series when symbols, primarySymbol, scaleMode, renderMode, or palette change
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    // Remove previous series cleanly
    for (const entry of managedSeriesRef.current.values()) {
      try {
        if (entry.zeroLine) {
          entry.series.removePriceLine(entry.zeroLine);
        }
        chart.removeSeries(entry.series);
      } catch {
        // ignore
      }
    }
    managedSeriesRef.current.clear();

    // Draw secondary symbols first, primary symbol last (top z-order)
    const ordered =
      renderMode === 'candles'
        ? [primarySymbol]
        : [
            ...selectedSymbols.filter((s) => s !== primarySymbol),
            ...selectedSymbols.filter((s) => s === primarySymbol),
          ];

    const pctPriceFormat = {
      type: 'custom' as const,
      formatter: (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`,
    };

    for (const sym of ordered) {
      const isPrimary = sym === primarySymbol;
      const colorIdx = symbolColorIndex.get(sym) ?? 0;
      const colorRgb = chartPalette.series[colorIdx];
      const priceScaleId =
        scaleMode === 'pct' ? 'right' : isPrimary ? 'right' : `scale-${sym}`;

      const useCandle =
        (renderMode === 'hybrid' && isPrimary) || renderMode === 'candles';

      let created: ManagedSeries;

      const seriesPriceFormat =
        scaleMode === 'pct'
          ? pctPriceFormat
          : {
              type: 'custom' as const,
              formatter: (price: number) => formatPrice(sym, price),
            };

      try {
        if (useCandle) {
          const series = chart.addCandlestickSeries({
            priceScaleId,
            upColor: toRgba(chartPalette.fgSuccess, 1),
            downColor: toRgba(chartPalette.fgDanger, 1),
            borderUpColor: toRgba(chartPalette.fgSuccess, 1),
            borderDownColor: toRgba(chartPalette.fgDanger, 1),
            wickUpColor: toRgba(chartPalette.fgSuccess, 1),
            wickDownColor: toRgba(chartPalette.fgDanger, 1),
            priceFormat: seriesPriceFormat,
          });
          created = {
            symbol: sym,
            kind: 'candlestick',
            series,
            colorRgb,
            isPrimary,
            zeroLine: null,
          };
        } else {
          const series = chart.addLineSeries({
            priceScaleId,
            color: toRgba(colorRgb, 1),
            lineWidth: 2,
            lastValueVisible: isPrimary || scaleMode === 'pct',
            priceLineVisible: isPrimary,
            priceFormat: seriesPriceFormat,
          });
          created = {
            symbol: sym,
            kind: 'line',
            series,
            colorRgb,
            isPrimary,
            zeroLine: null,
          };
        }

        if (scaleMode === 'wave' && !isPrimary) {
          chart.priceScale(priceScaleId).applyOptions({
            visible: false,
            scaleMargins: { top: 0.08, bottom: 0.08 },
          });
        } else {
          chart.priceScale('right').applyOptions({
            visible: true,
            scaleMargins: { top: 0.08, bottom: 0.08 },
          });
        }

        if (scaleMode === 'pct' && isPrimary) {
          created.zeroLine = created.series.createPriceLine({
            price: 0,
            color: toRgba(chartPalette.fgSecondary, 0.7),
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: '0%',
          });
        }

        managedSeriesRef.current.set(sym, created);
      } catch {
        // ignore series creation failure in restricted environments
      }
    }
  }, [selectedSymbolsKey, selectedSymbols, primarySymbol, scaleMode, renderMode, chartPalette, symbolColorIndex]);

  // 4) Push candle data + markers into series, restoring visibleRange after backfill
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    for (const [sym, entry] of managedSeriesRef.current.entries()) {
      const rawBars = candlesBySymbol[sym] ?? [];
      const seriesBars =
        scaleMode === 'pct' ? normalizeCandlesToPercent(rawBars) : rawBars;

      try {
        if (entry.kind === 'candlestick') {
          const data: CandlestickData<UTCTimestamp>[] = seriesBars.map((b) => ({
            time: b.time as UTCTimestamp,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
          }));
          (entry.series as ISeriesApi<'Candlestick'>).setData(data);
        } else {
          const data: LineData<UTCTimestamp>[] = seriesBars.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.close,
          }));
          (entry.series as ISeriesApi<'Line'>).setData(data);
        }

        const shouldShowMarkers =
          sym === primarySymbol || (focusedSymbol !== null && sym === focusedSymbol);
        if (shouldShowMarkers) {
          const markers = buildMarkersForSymbol(
            pivotsBySymbol[sym] ?? [],
            chartPalette,
            focusedSymbol === sym,
          );
          entry.series.setMarkers(markers);
        } else {
          entry.series.setMarkers([]);
        }
      } catch {
        // ignore chart update error
      }
    }

    const primaryBars = candlesBySymbol[primarySymbol] ?? [];
    const currentSelectionKey = `${primarySymbol}|${selectedSymbolsKey}`;
    const selectionChanged = prevSelectionKeyRef.current !== currentSelectionKey;
    prevSelectionKeyRef.current = currentSelectionKey;

    const applyInitialWindow = (barCount: number) => {
      try {
        chart.timeScale().setVisibleLogicalRange({
          from: Math.max(0, barCount - INITIAL_VISIBLE_BARS),
          to: barCount - 1 + CHART_RIGHT_OFFSET_BARS,
        });
      } catch {
        // ignore if logical range cannot be applied
      }
    };

    if (pendingVisibleRangeRef.current && !needsInitialViewportRef.current) {
      const saved = pendingVisibleRangeRef.current;
      pendingVisibleRangeRef.current = null;
      try {
        chart.timeScale().setVisibleRange(saved);
      } catch {
        // ignore if range no longer applies
      }
    } else if (needsInitialViewportRef.current && primaryBars.length >= 2) {
      applyInitialWindow(primaryBars.length);
      needsInitialViewportRef.current = false;
    } else if (
      selectionChanged &&
      !needsInitialViewportRef.current &&
      primaryBars.length >= MIN_BACKFILL_BARS
    ) {
      try {
        const logical = chart.timeScale().getVisibleLogicalRange?.();
        if (logical && logical.to - logical.from < MIN_HEALTHY_VISIBLE_BARS) {
          applyInitialWindow(primaryBars.length);
        }
      } catch {
        // ignore if logical range query is unsupported
      }
    }
  }, [
    candlesBySymbol,
    scaleMode,
    renderMode,
    primarySymbol,
    pivotsBySymbol,
    chartPalette,
    focusedSymbol,
    selectedSymbolsKey,
  ]);

  // 5) Apply hover/focus dimming without recreating series
  useEffect(() => {
    for (const [sym, entry] of managedSeriesRef.current.entries()) {
      const isDimmed = focusedSymbol !== null && focusedSymbol !== sym;
      const isFocused = focusedSymbol === sym;
      const alpha = isDimmed ? 0.18 : 1;

      try {
        if (entry.kind === 'candlestick') {
          (entry.series as ISeriesApi<'Candlestick'>).applyOptions({
            upColor: toRgba(chartPalette.fgSuccess, alpha),
            downColor: toRgba(chartPalette.fgDanger, alpha),
            borderUpColor: toRgba(chartPalette.fgSuccess, alpha),
            borderDownColor: toRgba(chartPalette.fgDanger, alpha),
            wickUpColor: toRgba(chartPalette.fgSuccess, alpha),
            wickDownColor: toRgba(chartPalette.fgDanger, alpha),
          });
        } else {
          (entry.series as ISeriesApi<'Line'>).applyOptions({
            color: toRgba(entry.colorRgb, alpha),
            lineWidth: isFocused ? 3 : isDimmed ? 1 : 2,
          });
        }
      } catch {
        // ignore
      }
    }
  }, [focusedSymbol, chartPalette, selectedSymbolsKey, primarySymbol, scaleMode, renderMode]);

  // Handlers for symbol selection & favorites
  const handleToggleSelectSymbol = useCallback(
    (symbol: string) => {
      setSelectedSymbols((prev) => {
        if (prev.includes(symbol)) {
          if (prev.length <= 1) {
            showToast({ message: '최소 1개 종목은 선택되어 있어야 해요.', tone: 'info' });
            return prev;
          }
          return prev.filter((s) => s !== symbol);
        }
        if (prev.length >= MAX_SELECTED_SYMBOLS) {
          showToast({
            message: `최대 ${MAX_SELECTED_SYMBOLS}개 종목까지 함께 비교할 수 있어요.`,
            tone: 'info',
          });
          return prev;
        }
        return [...prev, symbol];
      });
    },
    [showToast],
  );

  const handleRemoveChip = useCallback(
    (symbol: string) => {
      setSelectedSymbols((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((s) => s !== symbol);
        if (symbol === primarySymbol && next.length > 0) {
          setPrimarySymbol(next[0]);
        }
        return next;
      });
      setFocusedSymbol((prev) => (prev === symbol ? null : prev));
    },
    [primarySymbol],
  );

  const handleToggleFavorite = useCallback((symbol: string) => {
    triggerFeedback('tap');
    setFavorites((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [symbol, ...prev],
    );
  }, []);

  // Filtered instruments for picker BottomSheet
  const filteredInstruments = useMemo(() => {
    const q = pickerQuery.trim().toUpperCase().replace(/\s+/g, '');
    const favSet = new Set(favorites);
    return instruments.filter((inst) => {
      if (favoritesOnly && !favSet.has(inst.symbol)) return false;
      if (!q) return true;
      return (
        inst.symbol.includes(q) ||
        inst.base_asset.toUpperCase().includes(q) ||
        formatSymbolDisplay(inst.symbol).includes(q)
      );
    });
  }, [instruments, pickerQuery, favoritesOnly, favorites]);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeRenderLabel =
    RENDER_MODE_OPTIONS.find((opt) => opt.value === renderMode)?.label ?? '캔들+라인';
  const activeScaleLabel = scaleMode === 'pct' ? '% 비교' : '파동';
  const mobileFilterSummary = `${interval} / ${activeScaleLabel} / ${activeRenderLabel} / n=${windowN}`;

  return (
    <div className="inf-page">
      <TopBar
        title="변곡점 비교"
        variant="sub"
        backTo="/markets"
        right={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus size={16} aria-hidden="true" />}
            onClick={() => setPickerOpen(true)}
          >
            종목 선택
          </Button>
        }
      />

      {/* Compact Control Strip (collapsed to 1-row summary + toggle on mobile <768px) */}
      <section
        className="inf-controls"
        aria-label="변곡점 차트 설정"
        data-tour-id="inflection-controls-bar"
      >
        <div className="inf-mobile-bar">
          <span
            className="inf-mobile-summary ds-tabular-nums"
            data-testid="inf-mobile-filter-summary"
          >
            {mobileFilterSummary}
          </span>
          <Button
            variant={mobileFiltersOpen ? 'primary' : 'secondary'}
            size="sm"
            aria-expanded={mobileFiltersOpen}
            aria-controls="inf-controls-body"
            leftIcon={<SlidersHorizontal size={14} aria-hidden="true" />}
            rightIcon={
              mobileFiltersOpen ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )
            }
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            필터
          </Button>
        </div>

        <div
          id="inf-controls-body"
          data-testid="inf-controls-body"
          data-expanded={mobileFiltersOpen ? 'true' : 'false'}
          className={`inf-controls-body ${mobileFiltersOpen ? 'inf-controls-body--open' : ''}`.trim()}
        >
          <div className="inf-controls-row">
            <div className="inf-control-group" role="group" aria-label="타임프레임 선택">
              <div className="inf-seg-group">
                {INTERVAL_OPTIONS.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    className="inf-seg-btn ds-tabular-nums"
                    aria-pressed={interval === tf}
                    onClick={() => setInterval(tf)}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="inf-control-group"
              role="group"
              aria-label="스케일 모드 선택"
              data-tour-id="inflection-scale-controls"
            >
              <div className="inf-seg-group">
                <button
                  type="button"
                  className="inf-seg-btn"
                  aria-pressed={scaleMode === 'wave'}
                  onClick={() => setScaleMode('wave')}
                >
                  파동
                </button>
                <button
                  type="button"
                  className="inf-seg-btn"
                  aria-pressed={scaleMode === 'pct'}
                  onClick={() => setScaleMode('pct')}
                >
                  % 비교
                </button>
              </div>
            </div>
          </div>

          <div className="inf-controls-row">
            <div className="inf-control-group" role="group" aria-label="차트 표시 모드">
              <div className="inf-seg-group">
                {RENDER_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="inf-seg-btn"
                    aria-pressed={renderMode === opt.value}
                    onClick={() => setRenderMode(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="inf-control-group"
              role="group"
              aria-label="변곡 민감도 선택"
              data-tour-id="inflection-pivot-controls"
            >
              <div className="inf-seg-group">
                {WINDOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="inf-seg-btn ds-tabular-nums"
                    aria-pressed={windowN === opt.value}
                    onClick={() => setWindowN(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              loading={isBackfilling}
              disabled={isBackfillCapped || isInitialLoading}
              leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
              onClick={() => void handleBackfill()}
            >
              {isBackfillCapped ? '최대 3,000봉 도달' : '과거'}
            </Button>
          </div>
        </div>

        {scaleMode === 'pct' && (
          <div className="inf-pct-caption" role="note">
            <Info size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>기준 시점(C₀) 대비 변동률 (과거 데이터 로드 시 재계산)</span>
          </div>
        )}
      </section>

      {/* Multi-Symbol HUD Chips */}
      <section className="inf-hud" aria-label="선택된 비교 종목">
        {selectedSymbols.map((sym) => {
          const isPrimary = sym === primarySymbol;
          const isFocused = focusedSymbol === sym;
          const isDimmed = focusedSymbol !== null && !isFocused;
          const colorIdx = symbolColorIndex.get(sym) ?? 0;
          const colorVar = `var(${SERIES_COLOR_TOKENS[colorIdx]})`;
          const summary = summaryBySymbol[sym];
          const pctToneClass =
            summary?.periodChangePct !== null && summary?.periodChangePct !== undefined
              ? summary.periodChangePct > 0
                ? 'ds-fg-success'
                : summary.periodChangePct < 0
                  ? 'ds-fg-danger'
                  : 'ds-fg-secondary'
              : 'ds-fg-tertiary';

          return (
            <div
              key={sym}
              data-testid={`hud-chip-${sym}`}
              data-primary={isPrimary ? 'true' : 'false'}
              data-focused={isFocused ? 'true' : 'false'}
              data-dimmed={isDimmed ? 'true' : 'false'}
              className={[
                'inf-chip-wrap',
                isPrimary ? 'inf-chip-wrap--primary' : '',
                isFocused ? 'inf-chip-wrap--focused' : '',
                isDimmed ? 'inf-chip-wrap--dimmed' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onMouseEnter={() => setFocusedSymbol(sym)}
              onMouseLeave={() => setFocusedSymbol(null)}
            >
              <button
                type="button"
                className="inf-chip-main"
                aria-pressed={isPrimary}
                onClick={() => setPrimarySymbol(sym)}
                onFocus={() => setFocusedSymbol(sym)}
                onBlur={() => setFocusedSymbol(null)}
              >
                <span
                  className="inf-chip-dot"
                  style={{ backgroundColor: colorVar }}
                  aria-hidden="true"
                />
                <span className="inf-chip-body">
                  <span className="inf-chip-top">
                    <span className="inf-chip-symbol">{formatSymbolDisplay(sym)}</span>
                    {isPrimary && (
                      <Badge tone="brand" size="sm">
                        <BrandStarIcon size={11} filled />
                        기준
                      </Badge>
                    )}
                  </span>
                  <span className="inf-chip-metrics ds-tabular-nums">
                    <span>
                      {summary?.latestPrice != null
                        ? formatPrice(sym, summary.latestPrice)
                        : '-'}
                    </span>
                    <span className={pctToneClass}>
                      {summary?.periodChangePct != null
                        ? formatPercent(summary.periodChangePct)
                        : '-'}
                    </span>
                  </span>
                </span>
              </button>

              {selectedSymbols.length > 1 && (
                <button
                  type="button"
                  className="inf-chip-remove"
                  aria-label={`${formatSymbolDisplay(sym)} 비교에서 제거`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveChip(sym);
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Main Multi-Series Chart */}
      {loadError ? (
        <NavigatingError
          situation={loadError}
          guidance="네트워크 상태를 확인한 뒤 다시 불러와 주세요."
          actionLabel="다시 불러오기"
          onAction={() => void loadCandlesForSymbols(selectedSymbols, true)}
        />
      ) : (
        <section
          className="inf-chart-card"
          aria-label="변곡점 비교 차트"
          data-tour-id="inflection-chart-area"
        >
          <div className="inf-chart-toolbar">
            <div className="inf-chart-meta">
              <InflectionWaveIcon size={16} />
              <span>
                기준: <strong>{formatSymbolDisplay(primarySymbol)}</strong>
              </span>
              <span className="ds-tabular-nums">
                로드된 봉 {primaryBarCount.toLocaleString()} / {MAX_BARS.toLocaleString()}
              </span>
            </div>
            <div className="inf-chart-meta">
              <span>
                {scaleMode === 'wave' ? '독립 파형 비교' : '수익률(%) 정규화'}
              </span>
              <span>피벗 n={windowN}</span>
            </div>
          </div>

          <div className="inf-chart-canvas-wrap">
            {isInitialLoading && (
              <div className="inf-chart-loading">
                <SkeletonStatus label="차트 데이터를 불러오고 있어요">
                  <Skeleton height="100%" radius="md" style={{ minHeight: 300 }} />
                </SkeletonStatus>
              </div>
            )}
            <div
              ref={chartContainerRef}
              className="inf-chart-canvas"
              data-testid="inflection-chart-canvas"
            />

            <ChartHelperBubble
              open={Boolean(inflectionInspection)}
              caretX={helperCaretX}
              title={inflectionInspection?.kstLabel ?? ''}
              badge={
                <Badge tone="neutral" size="sm">
                  {scaleMode === 'pct' ? '수익률(%)' : '파형'}
                </Badge>
              }
              onClose={handleCloseHelperBubble}
              testId="inflection-chart-helper-bubble"
            >
              {inflectionInspection && (
                <div className="inf-helper-rows">
                  {inflectionInspection.rows.map((row) => (
                    <div key={row.symbol} className="inf-helper-row ds-tabular-nums">
                      <span className="inf-helper-row-left">
                        <span
                          className="inf-chip-dot"
                          style={{ backgroundColor: row.colorCss }}
                          aria-hidden="true"
                        />
                        <span className="inf-helper-symbol">
                          {formatSymbolDisplay(row.symbol)}
                        </span>
                        {row.pivot && (
                          <Badge
                            tone={row.pivot.type === 'high' ? 'danger' : 'success'}
                            size="sm"
                          >
                            {row.pivot.type === 'high' ? '고점 H' : '저점 L'}
                          </Badge>
                        )}
                      </span>
                      <span className="inf-helper-row-right">
                        <span className="inf-helper-val">
                          {inflectionInspection.scaleMode === 'pct'
                            ? formatPercent(row.value, 2, true)
                            : formatPrice(row.symbol, row.rawPrice)}
                        </span>
                        {row.pivot && (
                          <span className="ds-type-caption2 ds-fg-secondary">
                            피벗 {formatPrice(row.symbol, row.pivot.price)}
                            {row.pivot.changePctFromPrev !== null
                              ? ` (${formatPercent(row.pivot.changePctFromPrev, 2, true)})`
                              : ''}
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </ChartHelperBubble>
          </div>
        </section>
      )}

      {/* Collapsible Pivot Summary Drawer / List */}
      <section className="inf-summary-card" aria-label="변곡점 요약">
        <button
          type="button"
          className="inf-summary-toggle"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen((prev) => !prev)}
        >
          <span className="zr-row">
            <span className="ds-type-t4">변곡점 요약</span>
            <Badge tone="neutral" size="sm" className="ds-tabular-nums">
              {selectedSymbols.length}종목
            </Badge>
          </span>
          {summaryOpen ? (
            <ChevronUp size={20} aria-hidden="true" />
          ) : (
            <ChevronDown size={20} aria-hidden="true" />
          )}
        </button>

        {summaryOpen && (
          <div className="inf-summary-list" data-testid="pivot-summary-list">
            {selectedSymbols.map((sym) => {
              const isPrimary = sym === primarySymbol;
              const isFocused = focusedSymbol === sym;
              const isDimmed = focusedSymbol !== null && !isFocused;
              const colorIdx = symbolColorIndex.get(sym) ?? 0;
              const colorVar = `var(${SERIES_COLOR_TOKENS[colorIdx]})`;
              const summary = summaryBySymbol[sym];
              const { badgeTone, extraClass } = mapVerdictBadgeTone(summary.verdict.tone);
              const swingClass =
                summary.lastSwingPct !== null
                  ? summary.lastSwingPct > 0
                    ? 'ds-fg-success'
                    : summary.lastSwingPct < 0
                      ? 'ds-fg-danger'
                      : 'ds-fg-secondary'
                  : 'ds-fg-tertiary';

              return (
                <button
                  key={sym}
                  type="button"
                  className={[
                    'inf-summary-row',
                    isPrimary ? 'inf-summary-row--primary' : '',
                    isDimmed ? 'inf-summary-row--dimmed' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setPrimarySymbol(sym)}
                  onMouseEnter={() => setFocusedSymbol(sym)}
                  onMouseLeave={() => setFocusedSymbol(null)}
                  onFocus={() => setFocusedSymbol(sym)}
                  onBlur={() => setFocusedSymbol(null)}
                >
                  <div className="inf-summary-row-head">
                    <span className="zr-row">
                      <span
                        className="inf-chip-dot"
                        style={{ backgroundColor: colorVar }}
                        aria-hidden="true"
                      />
                      <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                        {formatSymbolDisplay(sym)}
                      </span>
                      {isPrimary && (
                        <Badge tone="brand" size="sm">
                          기준
                        </Badge>
                      )}
                    </span>
                    <Badge tone={badgeTone} size="sm" className={extraClass}>
                      {summary.verdict.label}
                    </Badge>
                  </div>

                  <div className="inf-summary-metrics">
                    <div className="inf-metric-cell">
                      <span className="inf-metric-label">최근 고점 피벗 (H)</span>
                      <span className="inf-metric-value ds-tabular-nums">
                        {summary.latestHighPivot
                          ? formatPrice(sym, summary.latestHighPivot.price)
                          : '-'}
                      </span>
                    </div>
                    <div className="inf-metric-cell">
                      <span className="inf-metric-label">최근 저점 피벗 (L)</span>
                      <span className="inf-metric-value ds-tabular-nums">
                        {summary.latestLowPivot
                          ? formatPrice(sym, summary.latestLowPivot.price)
                          : '-'}
                      </span>
                    </div>
                    <div className="inf-metric-cell">
                      <span className="inf-metric-label">직전 변곡 대비</span>
                      <span className={`inf-metric-value ds-tabular-nums ${swingClass}`}>
                        {summary.lastSwingPct !== null
                          ? formatPercent(summary.lastSwingPct)
                          : '-'}
                      </span>
                    </div>
                    <div className="inf-metric-cell">
                      <span className="inf-metric-label">탐지 피벗 수</span>
                      <span className="inf-metric-value ds-tabular-nums">
                        {summary.pivotCount}개
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Symbol Picker BottomSheet */}
      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="비교할 종목 선택"
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => setPickerOpen(false)}
          >
            선택 완료 ({selectedSymbols.length}/{MAX_SELECTED_SYMBOLS})
          </Button>
        }
      >
        <div className="inf-picker-toolbar">
          <TextField
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            placeholder="티커 검색 (예: BTC, ETH, SOL)"
            aria-label="비교 종목 검색"
            clearable
            onClear={() => setPickerQuery('')}
            rightAdornment={
              <Search size={18} className="ds-fg-tertiary" aria-hidden="true" />
            }
          />

          <div className="inf-picker-meta-row">
            <button
              type="button"
              className="inf-seg-btn"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((prev) => !prev)}
            >
              <BrandStarIcon size={14} filled={favoritesOnly} />
              즐겨찾기만 보기 ({favorites.length})
            </button>
            <Badge tone="brand" size="sm" className="ds-tabular-nums">
              {selectedSymbols.length} / {MAX_SELECTED_SYMBOLS} 선택
            </Badge>
          </div>
        </div>

        {isLoadingInstruments ? (
          <SkeletonStatus label="종목 목록을 불러오고 있어요">
            <SkeletonListRows count={6} avatarSize={28} showRight={false} compact />
          </SkeletonStatus>
        ) : filteredInstruments.length === 0 ? (
          <EmptyState
            title="조건에 맞는 종목이 없어요"
            description="검색어를 바꾸거나 즐겨찾기 필터를 해제해 보세요."
            actionLabel={favoritesOnly || pickerQuery ? '필터 초기화하기' : undefined}
            actionVariant="secondary"
            onAction={() => {
              setPickerQuery('');
              setFavoritesOnly(false);
            }}
          />
        ) : (
          <div className="inf-picker-list">
            {filteredInstruments.map((inst) => {
              const isSelected = selectedSymbols.includes(inst.symbol);
              const isFav = favoriteSet.has(inst.symbol);

              return (
                <div
                  key={inst.symbol}
                  className={[
                    'inf-picker-item',
                    isSelected ? 'inf-picker-item--selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <button
                    type="button"
                    className="inf-picker-select-btn"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleSelectSymbol(inst.symbol)}
                  >
                    <SymbolBadge symbol={inst.symbol} size="sm" />
                    <span className="ds-list-row-center">
                      <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                        {formatSymbolDisplay(inst.symbol)}
                      </span>
                      <span className="ds-type-caption2 ds-fg-tertiary">
                        {inst.category === 'tradfi' ? 'TradFi' : 'Crypto'}
                      </span>
                    </span>
                    <span
                      className={[
                        'inf-picker-check',
                        isSelected ? 'inf-picker-check--selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-hidden="true"
                    >
                      {isSelected && <Check size={14} />}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={[
                      'inf-picker-fav-btn',
                      isFav ? 'inf-picker-fav-btn--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={
                      isFav
                        ? `${formatSymbolDisplay(inst.symbol)} 즐겨찾기 해제`
                        : `${formatSymbolDisplay(inst.symbol)} 즐겨찾기 추가`
                    }
                    aria-pressed={isFav}
                    onClick={() => handleToggleFavorite(inst.symbol)}
                  >
                    <BrandStarIcon size={18} filled={isFav} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
