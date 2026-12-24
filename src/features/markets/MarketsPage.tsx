import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Info,
  Plus,
  Search,
} from 'lucide-react';
import type { InstrumentInfo, TickerSnapshot, WatchlistItem } from '@/types/domain';
import {
  Badge,
  BottomSheet,
  BrandBookmarkIcon,
  BrandStarIcon,
  Button,
  EmptyState,
  InflectionWaveIcon,
  ListRow,
  NavigatingError,
  RollingNumber,
  Select,
  type SelectOption,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  Tab,
  TextField,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { useMarks } from '@/core/realtime/MarksContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { ApiError } from '@/core/network/httpClient';
import {
  formatPercent,
  formatPrice,
  formatSymbolDisplay,
  isValidNumeric,
  normalizeSymbolInput,
  toDec,
} from '@/core/math/decimal';
import {
  readGlobalWatchlistWithMigration,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/core/storage/storageKeys';
import {
  classifyMarketCategory,
  extractBaseAsset,
  getMarketSubtitle,
  matchesMarketQuery,
  QUICK_SEARCH_CHIPS,
} from './marketCatalog';
import './markets.css';

type MarketsTab = 'watchlist' | 'all';
type CategoryFilter = 'all' | 'crypto' | 'tradfi';
type SortOption = 'default' | 'name' | 'price_desc' | 'change_desc';
type PageSizeOption = 20 | 50 | 100 | 200;

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [20, 50, 100, 200];
const SORT_SELECT_OPTIONS: readonly SelectOption<SortOption>[] = [
  { value: 'default', label: '기본순' },
  { value: 'name', label: '이름순' },
  { value: 'price_desc', label: '가격 높은순' },
  { value: 'change_desc', label: '등락률 높은순' },
];
const PAGE_SIZE_SELECT_OPTIONS: readonly SelectOption<PageSizeOption>[] = PAGE_SIZE_OPTIONS.map(
  (size) => ({ value: size, label: `${size}개` }),
);
const TICKER_POLL_MS = 6_000;
const MAX_VISIBLE_POLL_SYMBOLS = 25;
const TICKER_CONCURRENCY = 6;
const VIEWPORT_PREFETCH_MARGIN = '200px 0px';

interface CommittedPriceSnapshot {
  price: string | null;
  changePct: string | null;
}

function buildLatestSnapshotMap(
  currentMarks: Record<string, { price: string }>,
  currentTickers: Record<string, TickerSnapshot>,
): Record<string, CommittedPriceSnapshot> {
  const result: Record<string, CommittedPriceSnapshot> = {};
  const symbols = new Set<string>([
    ...Object.keys(currentMarks),
    ...Object.keys(currentTickers),
  ]);
  for (const rawSym of symbols) {
    const upper = rawSym.toUpperCase();
    const mark = currentMarks[upper];
    const ticker = currentTickers[upper];
    const price =
      mark && isValidNumeric(mark.price)
        ? mark.price
        : ticker && isValidNumeric(ticker.last_price)
          ? ticker.last_price
          : null;
    const changePct = ticker?.price_change_pct ?? null;
    if (price !== null || changePct !== null) {
      result[upper] = { price, changePct };
    }
  }
  return result;
}

async function fetchTickersWithConcurrency(
  symbols: string[],
  concurrency: number,
  fetcher: (symbol: string) => Promise<TickerSnapshot>,
  isCancelled: () => boolean,
  onBatch?: (batch: Record<string, TickerSnapshot>, settledSymbols: string[]) => void,
  flushSize = concurrency,
): Promise<void> {
  if (symbols.length === 0) return;
  let cursor = 0;
  let pendingUpdates: Record<string, TickerSnapshot> = {};
  let pendingSettled: string[] = [];

  const flush = () => {
    if (pendingSettled.length === 0 || isCancelled()) return;
    const batch = pendingUpdates;
    const settled = pendingSettled;
    pendingUpdates = {};
    pendingSettled = [];
    onBatch?.(batch, settled);
  };

  const workerCount = Math.min(concurrency, symbols.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (!isCancelled()) {
      const idx = cursor++;
      if (idx >= symbols.length) break;
      const sym = symbols[idx];
      try {
        const snapshot = await fetcher(sym);
        if (!isCancelled()) {
          if (snapshot?.symbol) {
            pendingUpdates[snapshot.symbol.toUpperCase()] = snapshot;
          }
          pendingSettled.push(sym);
        }
      } catch {
        if (!isCancelled()) {
          pendingSettled.push(sym);
        }
      }
      if (pendingSettled.length >= flushSize) {
        flush();
      }
    }
  });

  await Promise.all(workers);
  flush();
}

interface ResolvedMarketRow {
  symbol: string;
  base_asset: string;
  category: 'crypto' | 'tradfi';
  subtitle: string | null;
  watched: boolean;
  favorite: boolean;
  price: string | null;
  changePct: string | null;
  originalIndex: number;
}

export function MarketsPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { api, exchange, mode, openScopeSheet } = useScope();
  const { marks } = useMarks();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<MarketsTab>('watchlist');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sortOption, setSortOption] = useState<SortOption>('default');
  const [pageSize, setPageSize] = useState<PageSizeOption>(20);
  const [currentPage, setCurrentPage] = useState(1);

  const [instruments, setInstruments] = useState<InstrumentInfo[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    readGlobalWatchlistWithMigration().map((symbol) => ({ symbol, favorite: false })),
  );
  const [tickers, setTickers] = useState<Record<string, TickerSnapshot>>({});
  const [loadingTickerSymbols, setLoadingTickerSymbols] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [committedPrices, setCommittedPrices] = useState<Record<string, CommittedPriceSnapshot>>(
    {},
  );
  const [inViewportSymbols, setInViewportSymbols] = useState<ReadonlySet<string>>(() => new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // S2-1b Manual Ticker Add BottomSheet
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  const reqSeqRef = useRef(0);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const tickersRef = useRef<Record<string, TickerSnapshot>>({});
  const marksRef = useRef(marks);
  const attemptedTickersRef = useRef<Set<string>>(new Set());
  const inFlightInitialRef = useRef<Set<string>>(new Set());
  const pollSymbolsRef = useRef<string[]>([]);
  const scopeGenerationRef = useRef(0);
  const isMountedRef = useRef(true);

  marksRef.current = marks;
  tickersRef.current = tickers;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const syncWatchlistStorage = useCallback((items: WatchlistItem[]) => {
    writeJsonStorage(
      STORAGE_KEYS.WATCHLIST_GLOBAL,
      items.map((item) => item.symbol),
    );
  }, []);

  const loadMarketsData = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setIsLoading(true);
    setLoadError(null);

    const [instResult, watchResult] = await Promise.allSettled([
      api.get<{ instruments: InstrumentInfo[] }>(`/api/market/instruments?mode=${mode}`),
      api.get<{ items: WatchlistItem[] }>(`/api/watchlist?mode=${mode}`),
    ]);

    if (seq !== reqSeqRef.current) return;

    if (instResult.status === 'fulfilled') {
      setInstruments(instResult.value.instruments ?? []);
    } else {
      const msg =
        instResult.reason instanceof Error
          ? instResult.reason.message
          : '종목 목록을 불러오지 못했어요.';
      setLoadError(msg);
    }

    const localSymbols = readGlobalWatchlistWithMigration();
    if (watchResult.status === 'fulfilled') {
      const serverItems = watchResult.value.items ?? [];
      const mergedMap = new Map<string, WatchlistItem>();
      for (const item of serverItems) {
        const sym = item.symbol.trim().toUpperCase();
        if (sym) {
          mergedMap.set(sym, { ...item, symbol: sym });
        }
      }
      if (mergedMap.size === 0 && localSymbols.length > 0) {
        for (const sym of localSymbols) {
          mergedMap.set(sym, { symbol: sym, favorite: false });
        }
      }
      const nextList = Array.from(mergedMap.values());
      setWatchlist(nextList);
      syncWatchlistStorage(nextList);
    } else if (localSymbols.length > 0) {
      setWatchlist(localSymbols.map((symbol) => ({ symbol, favorite: false })));
    }

    setIsLoading(false);
  }, [api, mode, syncWatchlistStorage]);

  useEffect(() => {
    void loadMarketsData();
  }, [loadMarketsData, exchange]);

  // Reset pagination when filters/search/tab/pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, categoryFilter, sortOption, pageSize]);

  // Clear cached ticker/price snapshots immediately on scope change
  useEffect(() => {
    scopeGenerationRef.current += 1;
    tickersRef.current = {};
    attemptedTickersRef.current.clear();
    inFlightInitialRef.current.clear();
    setTickers({});
    setLoadingTickerSymbols(new Set());
    setCommittedPrices({});
    setInViewportSymbols(new Set());
  }, [exchange, mode]);

  // Immediate first-paint commit: never wait 6s for initial price or changePct
  useEffect(() => {
    const latest = buildLatestSnapshotMap(marks, tickers);
    setCommittedPrices((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [sym, snap] of Object.entries(latest)) {
        const existing = prev[sym];
        if (!existing) {
          next[sym] = snap;
          changed = true;
        } else {
          const nextPrice = existing.price ?? snap.price;
          const nextChangePct = existing.changePct ?? snap.changePct;
          if (nextPrice !== existing.price || nextChangePct !== existing.changePct) {
            next[sym] = { price: nextPrice, changePct: nextChangePct };
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [marks, tickers]);

  const commitLatestPrices = useCallback(() => {
    const latest = buildLatestSnapshotMap(marksRef.current, tickersRef.current);
    setCommittedPrices((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [sym, snap] of Object.entries(latest)) {
        const existing = prev[sym];
        if (
          !existing ||
          existing.price !== snap.price ||
          existing.changePct !== snap.changePct
        ) {
          next[sym] = snap;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const instrumentMap = useMemo(() => {
    const map = new Map<string, InstrumentInfo>();
    for (const inst of instruments) {
      map.set(inst.symbol.toUpperCase(), inst);
    }
    return map;
  }, [instruments]);

  const watchlistMap = useMemo(() => {
    const map = new Map<string, WatchlistItem>();
    for (const item of watchlist) {
      map.set(item.symbol.toUpperCase(), item);
    }
    return map;
  }, [watchlist]);

  const tradfiCount = useMemo(
    () => instruments.filter((inst) => classifyMarketCategory(inst) === 'tradfi').length,
    [instruments],
  );

  const showBinanceDemoTradfiBanner =
    exchange === 'binance' &&
    mode === 'demo' &&
    !isLoading &&
    !loadError &&
    instruments.length > 0 &&
    tradfiCount === 0;

  // Build rows for Watchlist tab
  const watchlistRows = useMemo<ResolvedMarketRow[]>(() => {
    return watchlist
      .map((item, idx) => {
        const sym = item.symbol.toUpperCase();
        const inst = instrumentMap.get(sym);
        const base = extractBaseAsset(sym, inst?.base_asset);
        const category = classifyMarketCategory(
          inst ?? { symbol: sym, base_asset: base, category: undefined },
        );
        const snap = committedPrices[sym];
        return {
          symbol: sym,
          base_asset: base,
          category,
          subtitle: getMarketSubtitle(sym, base),
          watched: true,
          favorite: item.favorite,
          price: snap?.price ?? null,
          changePct: snap?.changePct ?? null,
          originalIndex: idx,
        };
      })
      .filter((row) => matchesMarketQuery(row, searchQuery))
      .sort((a, b) => {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return a.originalIndex - b.originalIndex;
      });
  }, [watchlist, instrumentMap, committedPrices, searchQuery]);

  // Build filtered & sorted rows for All Markets tab
  const allFilteredRows = useMemo<ResolvedMarketRow[]>(() => {
    const list: ResolvedMarketRow[] = [];
    instruments.forEach((inst, idx) => {
      const sym = inst.symbol.toUpperCase();
      const base = extractBaseAsset(sym, inst.base_asset);
      const category = classifyMarketCategory(inst);
      if (categoryFilter !== 'all' && category !== categoryFilter) {
        return;
      }
      if (!matchesMarketQuery({ symbol: sym, base_asset: base }, searchQuery)) {
        return;
      }
      const watchEntry = watchlistMap.get(sym);
      const snap = committedPrices[sym];
      list.push({
        symbol: sym,
        base_asset: base,
        category,
        subtitle: getMarketSubtitle(sym, base),
        watched: Boolean(watchEntry),
        favorite: Boolean(watchEntry?.favorite),
        price: snap?.price ?? null,
        changePct: snap?.changePct ?? null,
        originalIndex: idx,
      });
    });

    if (sortOption === 'name') {
      list.sort((a, b) => a.symbol.localeCompare(b.symbol));
    } else if (sortOption === 'price_desc') {
      list.sort((a, b) => {
        const aVal = a.price !== null ? toDec(a.price) : null;
        const bVal = b.price !== null ? toDec(b.price) : null;
        if (aVal && bVal) return bVal.comparedTo(aVal);
        if (bVal) return 1;
        if (aVal) return -1;
        return a.originalIndex - b.originalIndex;
      });
    } else if (sortOption === 'change_desc') {
      list.sort((a, b) => {
        const aVal = a.changePct !== null ? toDec(a.changePct) : null;
        const bVal = b.changePct !== null ? toDec(b.changePct) : null;
        if (aVal && bVal) return bVal.comparedTo(aVal);
        if (bVal) return 1;
        if (aVal) return -1;
        return a.originalIndex - b.originalIndex;
      });
    }

    return list;
  }, [instruments, categoryFilter, searchQuery, watchlistMap, committedPrices, sortOption]);

  const totalPages = Math.max(1, Math.ceil(allFilteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const visibleRows = useMemo(() => {
    if (activeTab === 'watchlist') return watchlistRows;
    const start = (safePage - 1) * pageSize;
    return allFilteredRows.slice(start, start + pageSize);
  }, [activeTab, watchlistRows, allFilteredRows, safePage, pageSize]);

  const visibleRowSymbolsKey = useMemo(
    () => visibleRows.map((row) => row.symbol).join(','),
    [visibleRows],
  );

  // Track viewport-visible rows (+200px margin) for bounded ticker polling
  useEffect(() => {
    if (isLoading || typeof IntersectionObserver === 'undefined') {
      setInViewportSymbols((prev) => (prev.size > 0 ? new Set() : prev));
      return;
    }
    const container = listContainerRef.current;
    if (!container) return;

    const nodes = container.querySelectorAll<HTMLElement>('[data-symbol]');
    if (nodes.length === 0) return;

    const visibleSet = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const sym = (entry.target as HTMLElement).dataset.symbol;
          if (!sym) continue;
          if (entry.isIntersecting) {
            if (!visibleSet.has(sym)) {
              visibleSet.add(sym);
              changed = true;
            }
          } else if (visibleSet.has(sym)) {
            visibleSet.delete(sym);
            changed = true;
          }
        }
        if (changed) {
          setInViewportSymbols(new Set(visibleSet));
        }
      },
      { rootMargin: VIEWPORT_PREFETCH_MARGIN },
    );

    nodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, [isLoading, visibleRowSymbolsKey]);

  const pollSymbols = useMemo(() => {
    if (isLoading || visibleRows.length === 0) return [];
    if (visibleRows.length <= MAX_VISIBLE_POLL_SYMBOLS) {
      return visibleRows.map((row) => row.symbol);
    }
    const intersecting = visibleRows.filter((row) => inViewportSymbols.has(row.symbol));
    const targetRows = intersecting.length > 0 ? intersecting : visibleRows;
    return targetRows.slice(0, MAX_VISIBLE_POLL_SYMBOLS).map((row) => row.symbol);
  }, [isLoading, visibleRows, inViewportSymbols]);

  const pollSymbolsKey = useMemo(() => pollSymbols.join(','), [pollSymbols]);

  useEffect(() => {
    pollSymbolsRef.current = pollSymbols;
  }, [pollSymbols]);

  const fetchTickerBatch = useCallback(
    async (
      symbols: string[],
      options: { markInitialLoading: boolean; isCancelled: () => boolean },
    ) => {
      if (symbols.length === 0 || options.isCancelled()) return;

      if (options.markInitialLoading) {
        const newlyLoading = symbols.filter(
          (sym) => !tickersRef.current[sym] && !attemptedTickersRef.current.has(sym),
        );
        if (newlyLoading.length > 0) {
          newlyLoading.forEach((sym) => inFlightInitialRef.current.add(sym));
          setLoadingTickerSymbols((prev) => {
            const next = new Set(prev);
            newlyLoading.forEach((sym) => next.add(sym));
            return next;
          });
        }
      }

      await fetchTickersWithConcurrency(
        symbols,
        TICKER_CONCURRENCY,
        (sym) =>
          api.get<TickerSnapshot>(
            `/api/market/ticker?mode=${mode}&symbol=${encodeURIComponent(sym)}`,
          ),
        options.isCancelled,
        (batch, settledSymbols) => {
          settledSymbols.forEach((sym) => {
            attemptedTickersRef.current.add(sym);
            inFlightInitialRef.current.delete(sym);
          });

          const batchKeys = Object.keys(batch);
          if (batchKeys.length > 0) {
            const nextTickers = { ...tickersRef.current, ...batch };
            tickersRef.current = nextTickers;
            setTickers(nextTickers);
          }

          if (settledSymbols.length > 0) {
            setLoadingTickerSymbols((prev) => {
              let changed = false;
              const next = new Set(prev);
              for (const sym of settledSymbols) {
                if (next.delete(sym)) changed = true;
              }
              return changed ? next : prev;
            });
          }
        },
        options.markInitialLoading ? 1 : TICKER_CONCURRENCY,
      );
    },
    [api, mode],
  );

  // Immediately fetch any visible symbols that do not have a ticker yet.
  // Never cancel in-flight fetches on scroll/viewport changes; only cancel on scope change or unmount.
  useEffect(() => {
    if (!pollSymbolsKey) return;
    const symbols = pollSymbolsKey.split(',').filter(Boolean);
    const missing = symbols.filter(
      (sym) =>
        !tickersRef.current[sym] &&
        !attemptedTickersRef.current.has(sym) &&
        !inFlightInitialRef.current.has(sym),
    );
    if (missing.length === 0) return;

    const gen = scopeGenerationRef.current;

    void fetchTickerBatch(missing, {
      markInitialLoading: true,
      isCancelled: () => !isMountedRef.current || gen !== scopeGenerationRef.current,
    });
  }, [pollSymbolsKey, exchange, mode, fetchTickerBatch]);

  // 6-second periodic refresh + display snapshot commit (paused while tab is hidden)
  useEffect(() => {
    let cancelled = false;
    const gen = scopeGenerationRef.current;
    const isCancelled = () => cancelled || gen !== scopeGenerationRef.current;

    const runPeriodicRefresh = async () => {
      if (isCancelled() || document.visibilityState === 'hidden') return;
      const targets = pollSymbolsRef.current;
      if (targets.length > 0) {
        await fetchTickerBatch(targets, {
          markInitialLoading: false,
          isCancelled,
        });
      }
      if (!isCancelled()) {
        commitLatestPrices();
      }
    };

    const id = window.setInterval(() => {
      void runPeriodicRefresh();
    }, TICKER_POLL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runPeriodicRefresh();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [exchange, mode, fetchTickerBatch, commitLatestPrices]);

  // Admin write actions (optimistic + rollback on error)
  const handleToggleFavorite = async (symbol: string) => {
    if (!isAdmin) return;
    triggerFeedback('tap');
    const upper = symbol.toUpperCase();
    const prevList = watchlist;
    const existing = watchlistMap.get(upper);
    const nextFavorite = !(existing?.favorite ?? false);

    const nextList = existing
      ? watchlist.map((w) => (w.symbol === upper ? { ...w, favorite: nextFavorite } : w))
      : [...watchlist, { symbol: upper, favorite: nextFavorite, added_at: Date.now() }];

    setWatchlist(nextList);
    syncWatchlistStorage(nextList);

    try {
      if (!existing) {
        await api.put(`/api/watchlist/${encodeURIComponent(upper)}?mode=${mode}`);
      }
      await api.patch(`/api/watchlist/${encodeURIComponent(upper)}/favorite?mode=${mode}`, {
        favorite: nextFavorite,
      });
    } catch (err) {
      setWatchlist(prevList);
      syncWatchlistStorage(prevList);
      showToast({
        message:
          err instanceof Error ? err.message : '즐겨찾기 상태를 저장하지 못했어요.',
        tone: 'danger',
      });
    }
  };

  const handleToggleWatchlist = async (symbol: string) => {
    if (!isAdmin) return;
    triggerFeedback('tap');
    const upper = symbol.toUpperCase();
    const prevList = watchlist;
    const isWatched = watchlistMap.has(upper);

    const nextList = isWatched
      ? watchlist.filter((w) => w.symbol !== upper)
      : [...watchlist, { symbol: upper, favorite: false, added_at: Date.now() }];

    setWatchlist(nextList);
    syncWatchlistStorage(nextList);

    try {
      if (isWatched) {
        await api.delete(`/api/watchlist/${encodeURIComponent(upper)}?mode=${mode}`);
        showToast({
          message: `${formatSymbolDisplay(upper)} 종목을 관심 목록에서 뺐어요.`,
          tone: 'info',
        });
      } else {
        await api.put(`/api/watchlist/${encodeURIComponent(upper)}?mode=${mode}`);
        showToast({
          message: `${formatSymbolDisplay(upper)} 종목을 관심 목록에 담았어요.`,
          tone: 'success',
        });
      }
    } catch (err) {
      setWatchlist(prevList);
      syncWatchlistStorage(prevList);
      showToast({
        message:
          err instanceof Error ? err.message : '관심 목록을 업데이트하지 못했어요.',
        tone: 'danger',
      });
    }
  };

  // S2-1b Manual Ticker Add
  const normalizedPreview = useMemo(() => normalizeSymbolInput(manualInput), [manualInput]);

  const handleManualAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setManualError(null);

    const normalized = normalizeSymbolInput(manualInput);
    if (!normalized) {
      setManualError('영문과 숫자 2~32자로 입력해 주세요. (예: BTC, ETH/USDT)');
      return;
    }

    if (watchlistMap.has(normalized)) {
      setManualError('이미 관심 종목에 추가된 티커예요.');
      return;
    }

    setIsSubmittingManual(true);
    try {
      const ticker = await api.get<TickerSnapshot>(
        `/api/market/ticker?mode=${mode}&symbol=${encodeURIComponent(normalized)}`,
      );
      await api.put(`/api/watchlist/${encodeURIComponent(normalized)}?mode=${mode}`);

      const nextList: WatchlistItem[] = [
        { symbol: normalized, favorite: false, added_at: Date.now() },
        ...watchlist,
      ];
      setWatchlist(nextList);
      syncWatchlistStorage(nextList);
      if (ticker?.symbol) {
        setTickers((prev) => ({ ...prev, [normalized]: ticker }));
      }
      setManualInput('');
      setIsAddSheetOpen(false);
      showToast({
        message: `${formatSymbolDisplay(normalized)} 종목을 관심 목록에 추가했어요.`,
        tone: 'success',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setManualError(
          `${formatSymbolDisplay(normalized)} 티커를 현재 거래소에서 찾지 못했어요. 스코프나 철자를 확인해 주세요.`,
        );
      } else {
        setManualError(
          err instanceof Error ? err.message : '티커를 추가하지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
      }
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleQuickChipClick = (chipQuery: string) => {
    setSearchQuery((prev) =>
      prev.trim().toLowerCase() === chipQuery.trim().toLowerCase() ? '' : chipQuery,
    );
  };

  return (
    <div className="zr-markets-page">
      {/* Top Header */}
      <div className="zr-markets-header" data-tour-id="markets-header-and-tabs">
        <h1 className="ds-type-t2">종목</h1>
        <div className="zr-markets-header-actions">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<InflectionWaveIcon size={16} />}
            onClick={() => navigate('/inflection')}
          >
            변곡점 비교
          </Button>
          {isAdmin && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={16} aria-hidden="true" />}
              onClick={() => {
                setManualError(null);
                setIsAddSheetOpen(true);
              }}
            >
              티커 추가
            </Button>
          )}
        </div>
      </div>

      {/* Search Field + Quick Chips */}
      <div className="zr-stack-sm" data-tour-id="markets-search">
        <TextField
          aria-label="종목 검색"
          placeholder="종목·한글 별칭 검색 (예: 엔비디아, 금, BTC)"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          clearable
          onClear={() => setSearchQuery('')}
          rightAdornment={
            !searchQuery ? <Search size={18} className="ds-fg-tertiary" aria-hidden="true" /> : null
          }
        />

        <div className="zr-markets-chip-row" role="group" aria-label="빠른 검색 칩">
          {QUICK_SEARCH_CHIPS.map((chip) => {
            const active =
              searchQuery.trim().toLowerCase() === chip.query.trim().toLowerCase();
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                className={`zr-markets-chip ${active ? 'zr-markets-chip--active' : ''}`.trim()}
                onClick={() => handleQuickChipClick(chip.query)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Watchlist / All Markets Tab */}
      <Tab<MarketsTab>
        ariaLabel="종목 보기 탭"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            value: 'watchlist',
            label: '관심 종목',
            badge: (
              <Badge tone="neutral" size="sm" className="ds-tabular-nums">
                {watchlist.length}
              </Badge>
            ),
          },
          {
            value: 'all',
            label: '전체 종목',
            badge: (
              <Badge tone="neutral" size="sm" className="ds-tabular-nums">
                {instruments.length}
              </Badge>
            ),
          },
        ]}
      />

      {/* All Markets Controls (Category Filter + Sort) */}
      {activeTab === 'all' && (
        <div className="zr-markets-controls">
          <div className="zr-markets-controls-row">
            <div className="zr-markets-pill-group" role="group" aria-label="카테고리 필터">
              {(
                [
                  { id: 'all', label: '전체' },
                  { id: 'crypto', label: '크립토' },
                  { id: 'tradfi', label: 'TradFi' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={categoryFilter === cat.id}
                  className={`zr-markets-chip ${categoryFilter === cat.id ? 'zr-markets-chip--active' : ''}`.trim()}
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="zr-markets-select-wrap">
              <Select<SortOption>
                ariaLabel="정렬 기준"
                sheetTitle="정렬 기준"
                size="sm"
                value={sortOption}
                options={SORT_SELECT_OPTIONS}
                onChange={(val) => setSortOption(val)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Binance DEMO TradFi = 0 Guidance Banner */}
      {showBinanceDemoTradfiBanner && (
        <div className="zr-info-banner" role="status">
          <div className="zr-row" style={{ alignItems: 'flex-start' }}>
            <Info
              size={18}
              className="ds-fg-info"
              style={{ flexShrink: 0, marginTop: 2 }}
              aria-hidden="true"
            />
            <div className="zr-stack-sm" style={{ flex: 1 }}>
              <p className="ds-type-body2" style={{ fontWeight: 600 }}>
                바이낸스 모의(DEMO)에서는 TradFi 종목이 제공되지 않아요
              </p>
              <p className="ds-type-caption1 ds-fg-secondary">
                바이낸스 모의 환경은 크립토 선물 종목만 노출해요. 주식·원자재(TradFi) 종목을
                보려면 실전(LIVE) 또는 바이비트 스코프로 전환해 보세요.
              </p>
            </div>
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={openScopeSheet}>
              스코프 변경하기
            </Button>
          </div>
        </div>
      )}

      {/* Error State */}
      {loadError && (
        <NavigatingError
          situation="종목 목록을 불러오지 못했어요."
          guidance="잠시 네트워크가 불안정할 수 있어요. 다시 시도해 주세요."
          actionLabel="다시 불러오기"
          onAction={() => void loadMarketsData()}
        />
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <SkeletonStatus label="종목 목록을 불러오고 있어요">
          <SkeletonListRows count={6} avatarSize={28} />
        </SkeletonStatus>
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon={<Search size={22} />}
          title={
            searchQuery.trim()
              ? '검색 조건에 맞는 종목이 없어요'
              : activeTab === 'watchlist'
                ? '아직 담은 관심 종목이 없어요'
                : '표시할 종목이 없어요'
          }
          description={
            searchQuery.trim()
              ? '다른 티커명이나 한글 별칭으로 다시 검색해 보세요.'
              : activeTab === 'watchlist'
                ? '전체 종목 탭에서 자주 보는 종목을 추가해 보세요.'
                : '필터 조건을 바꾸거나 거래소 스코프를 확인해 주세요.'
          }
          actionLabel={
            searchQuery.trim()
              ? '검색어 지우기'
              : activeTab === 'watchlist'
                ? '전체 종목 보기'
                : undefined
          }
          actionVariant="secondary"
          onAction={
            searchQuery.trim()
              ? () => setSearchQuery('')
              : activeTab === 'watchlist'
                ? () => setActiveTab('all')
                : undefined
          }
        />
      ) : (
        <div
          ref={listContainerRef}
          className="zr-markets-list"
          role="list"
          aria-label="종목 목록"
        >
          {visibleRows.map((row) => {
            const changeDec = row.changePct !== null ? toDec(row.changePct) : null;
            const changeClass =
              changeDec && changeDec.gt(0)
                ? 'ds-fg-success'
                : changeDec && changeDec.lt(0)
                  ? 'ds-fg-danger'
                  : 'ds-fg-tertiary';
            const isInitialTickerLoading =
              row.price === null && loadingTickerSymbols.has(row.symbol);

            return (
              <div
                key={row.symbol}
                data-symbol={row.symbol}
                className="zr-market-row-shell"
                role="listitem"
              >
                {isAdmin && (
                  <button
                    type="button"
                    className={`zr-icon-action-btn ${row.favorite ? 'zr-icon-action-btn--starred' : ''}`.trim()}
                    aria-label={
                      row.favorite
                        ? `${row.symbol} 즐겨찾기 해제`
                        : `${row.symbol} 즐겨찾기 추가`
                    }
                    aria-pressed={row.favorite}
                    onClick={() => void handleToggleFavorite(row.symbol)}
                  >
                    <BrandStarIcon size={18} filled={row.favorite} />
                  </button>
                )}

                <div className="zr-market-row-main">
                  <ListRow
                    compact
                    className="zr-market-list-row"
                    left={<SymbolBadge symbol={row.symbol} size="sm" />}
                    title={
                      <span className="zr-market-symbol-title">
                        <span>{formatSymbolDisplay(row.symbol)}</span>
                        {!isAdmin && row.favorite && (
                          <BrandStarIcon size={14} filled className="ds-fg-warning" />
                        )}
                      </span>
                    }
                    subtitle={
                      <span className="zr-market-symbol-sub">
                        {row.subtitle && (
                          <span className="zr-market-symbol-name">{row.subtitle}</span>
                        )}
                        <Badge
                          tone={row.category === 'tradfi' ? 'brand' : 'neutral'}
                          size="sm"
                        >
                          {row.category === 'tradfi' ? 'TradFi' : '크립토'}
                        </Badge>
                      </span>
                    }
                    right={
                      <div className="zr-market-price-col">
                        {isInitialTickerLoading ? (
                          <span className="zr-market-price-skeleton" aria-hidden="true" />
                        ) : row.price !== null ? (
                          <RollingNumber
                            value={formatPrice(row.symbol, row.price)}
                            resetKey={`${exchange}:${mode}:${row.symbol}`}
                            className="ds-type-body2 zr-market-price-value"
                          />
                        ) : (
                          <span className="ds-type-body2 ds-tabular-nums zr-market-price-value">
                            -
                          </span>
                        )}
                        {row.changePct !== null && (
                          <span className={`ds-type-caption2 ds-tabular-nums ${changeClass}`}>
                            {formatPercent(row.changePct)}
                          </span>
                        )}
                      </div>
                    }
                    showChevron={!isAdmin}
                    onClick={() => navigate(`/markets/${row.symbol}`)}
                  />
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    className={`zr-icon-action-btn ${row.watched ? 'zr-icon-action-btn--watched' : ''}`.trim()}
                    aria-label={
                      row.watched
                        ? `${row.symbol} 관심 종목 제거`
                        : `${row.symbol} 관심 종목 추가`
                    }
                    aria-pressed={row.watched}
                    onClick={() => void handleToggleWatchlist(row.symbol)}
                  >
                    <BrandBookmarkIcon size={18} active={row.watched} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination for All Markets tab */}
      {activeTab === 'all' && allFilteredRows.length > 0 && (
        <div className="zr-markets-pagination">
          <div className="zr-row">
            <label htmlFor="zr-markets-page-size" className="ds-type-caption1 ds-fg-secondary">
              페이지당 표시
            </label>
            <Select<PageSizeOption>
              id="zr-markets-page-size"
              ariaLabel="페이지당 표시 개수"
              sheetTitle="페이지당 표시 개수"
              size="sm"
              className="ds-tabular-nums"
              value={pageSize}
              options={PAGE_SIZE_SELECT_OPTIONS}
              onChange={(val) => setPageSize(val)}
            />
          </div>

          <div className="zr-markets-pagination-nav">
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              이전
            </Button>
            <span className="ds-type-caption1 ds-fg-secondary ds-tabular-nums">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              다음
            </Button>
          </div>
        </div>
      )}

      {/* S2-1b Manual Ticker Add BottomSheet (Admin Only) */}
      {isAdmin && (
        <BottomSheet
          open={isAddSheetOpen}
          onClose={() => {
            if (!isSubmittingManual) {
              setIsAddSheetOpen(false);
              setManualError(null);
            }
          }}
          title="티커 직접 추가"
          footer={
            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={isSubmittingManual}
              type="submit"
              form="zr-manual-ticker-form"
            >
              관심 종목에 추가하기
            </Button>
          }
        >
          <form
            id="zr-manual-ticker-form"
            className="zr-stack-md"
            onSubmit={handleManualAddSubmit}
          >
            <p className="ds-type-body2 ds-fg-secondary">
              추가할 선물 심볼을 입력하면 현재 거래소 지원 여부를 확인한 뒤 관심 목록에 담아 드려요.
            </p>
            <TextField
              label="심볼 입력"
              placeholder="예: BTC, ETH/USDT, NVDA"
              value={manualInput}
              onChange={(e) => {
                setManualInput(e.target.value);
                setManualError(null);
              }}
              clearable
              onClear={() => {
                setManualInput('');
                setManualError(null);
              }}
              error={manualError ?? undefined}
              helperText={
                normalizedPreview
                  ? `정규화된 티커: ${formatSymbolDisplay(normalizedPreview)} (${normalizedPreview})`
                  : 'USDT가 없으면 자동으로 붙어 정규화돼요.'
              }
              autoComplete="off"
            />
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
