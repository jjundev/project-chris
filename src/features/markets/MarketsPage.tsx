import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookmarkCheck,
  BookmarkPlus,
  Info,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import type { InstrumentInfo, TickerSnapshot, WatchlistItem } from '@/types/domain';
import {
  Badge,
  BottomSheet,
  Button,
  EmptyState,
  ListRow,
  NavigatingError,
  SymbolBadge,
  Tab,
  TextField,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { useMarks } from '@/core/realtime/MarksContext';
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
const TICKER_POLL_MS = 10_000;
const MAX_CONCURRENT_TICKERS = 15;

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
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // S2-1b Manual Ticker Add BottomSheet
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  const reqSeqRef = useRef(0);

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

  // Visible watchlist symbols for 10s parallel ticker polling (capped at 15)
  const pollSymbolsKey = useMemo(() => {
    const syms = watchlist.slice(0, MAX_CONCURRENT_TICKERS).map((w) => w.symbol);
    return syms.join(',');
  }, [watchlist]);

  useEffect(() => {
    if (!pollSymbolsKey) return;
    const symbolsToPoll = pollSymbolsKey.split(',').filter(Boolean);
    if (symbolsToPoll.length === 0) return;

    let cancelled = false;

    const pollTickers = async () => {
      const results = await Promise.allSettled(
        symbolsToPoll.map((sym) =>
          api.get<TickerSnapshot>(
            `/api/market/ticker?mode=${mode}&symbol=${encodeURIComponent(sym)}`,
          ),
        ),
      );
      if (cancelled) return;
      setTickers((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const res of results) {
          if (res.status === 'fulfilled' && res.value?.symbol) {
            next[res.value.symbol.toUpperCase()] = res.value;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    void pollTickers();
    const id = window.setInterval(() => {
      void pollTickers();
    }, TICKER_POLL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [api, mode, pollSymbolsKey]);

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

  const resolvePrice = useCallback(
    (symbol: string): string | null => {
      const upper = symbol.toUpperCase();
      const mark = marks[upper];
      if (mark && isValidNumeric(mark.price)) {
        return mark.price;
      }
      const ticker = tickers[upper];
      if (ticker && isValidNumeric(ticker.last_price)) {
        return ticker.last_price;
      }
      return null;
    },
    [marks, tickers],
  );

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
        const ticker = tickers[sym];
        return {
          symbol: sym,
          base_asset: base,
          category,
          subtitle: getMarketSubtitle(sym, base),
          watched: true,
          favorite: item.favorite,
          price: resolvePrice(sym),
          changePct: ticker?.price_change_pct ?? null,
          originalIndex: idx,
        };
      })
      .filter((row) => matchesMarketQuery(row, searchQuery))
      .sort((a, b) => {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return a.originalIndex - b.originalIndex;
      });
  }, [watchlist, instrumentMap, tickers, resolvePrice, searchQuery]);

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
      const ticker = tickers[sym];
      list.push({
        symbol: sym,
        base_asset: base,
        category,
        subtitle: getMarketSubtitle(sym, base),
        watched: Boolean(watchEntry),
        favorite: Boolean(watchEntry?.favorite),
        price: resolvePrice(sym),
        changePct: ticker?.price_change_pct ?? null,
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
  }, [instruments, categoryFilter, searchQuery, watchlistMap, tickers, resolvePrice, sortOption]);

  const totalPages = Math.max(1, Math.ceil(allFilteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const visibleRows = useMemo(() => {
    if (activeTab === 'watchlist') return watchlistRows;
    const start = (safePage - 1) * pageSize;
    return allFilteredRows.slice(start, start + pageSize);
  }, [activeTab, watchlistRows, allFilteredRows, safePage, pageSize]);

  // Admin write actions (optimistic + rollback on error)
  const handleToggleFavorite = async (symbol: string) => {
    if (!isAdmin) return;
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
      <div className="zr-markets-header">
        <h1 className="ds-type-t2">종목</h1>
        <div className="zr-markets-header-actions">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Activity size={16} aria-hidden="true" />}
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
      <div className="zr-stack-sm">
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
              <select
                aria-label="정렬 기준"
                className="zr-markets-select"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
              >
                <option value="default">기본순</option>
                <option value="name">이름순</option>
                <option value="price_desc">가격 높은순</option>
                <option value="change_desc">등락률 높은순</option>
              </select>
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
        <div className="zr-markets-list" aria-busy="true" aria-label="종목 불러오는 중">
          <div className="zr-markets-skeleton" />
          <div className="zr-markets-skeleton" />
          <div className="zr-markets-skeleton" />
        </div>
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
        <div className="zr-markets-list" role="list" aria-label="종목 목록">
          {visibleRows.map((row) => {
            const changeDec = row.changePct !== null ? toDec(row.changePct) : null;
            const changeClass =
              changeDec && changeDec.gt(0)
                ? 'ds-fg-success'
                : changeDec && changeDec.lt(0)
                  ? 'ds-fg-danger'
                  : 'ds-fg-tertiary';

            return (
              <div key={row.symbol} className="zr-market-row-shell" role="listitem">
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
                    <Star
                      size={18}
                      fill={row.favorite ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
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
                          <Star
                            size={14}
                            className="ds-fg-warning"
                            fill="currentColor"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    }
                    subtitle={
                      <span className="zr-market-symbol-sub">
                        <span className="zr-market-symbol-name">
                          {row.subtitle ?? row.base_asset}
                        </span>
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
                        <span className="ds-type-body2 ds-tabular-nums" style={{ fontWeight: 600 }}>
                          {row.price !== null ? formatPrice(row.symbol, row.price) : '-'}
                        </span>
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
                    {row.watched ? (
                      <BookmarkCheck size={18} aria-hidden="true" />
                    ) : (
                      <BookmarkPlus size={18} aria-hidden="true" />
                    )}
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
            <select
              id="zr-markets-page-size"
              className="zr-markets-select ds-tabular-nums"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) as PageSizeOption)}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}개
                </option>
              ))}
            </select>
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
