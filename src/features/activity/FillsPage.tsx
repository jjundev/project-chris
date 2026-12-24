import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Filter, Receipt } from 'lucide-react';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  NavigatingError,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TopBar,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatKstTime,
  formatPrice,
  formatQty,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
  isValidNumeric,
  toDec,
  ZrDecimal,
} from '@/core/math/decimal';
import type { DashboardResponse, FillRecord, FillsCursorPage } from '@/types/domain';
import {
  getPnlToneClass,
  isFillNetUnconfirmed,
  isNonUsdtCommission,
} from './activityUtils';
import './activity.css';

type ActionFilter = 'ALL' | 'ENTRY' | 'CLOSE';
type SortDirection = 'desc' | 'asc';

interface FillCursor {
  event_time: number;
  id: string;
}

const PAGE_LIMIT = 20;

export function FillsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const initialSymbol = (searchParams.get('symbol') ?? 'ALL').toUpperCase() || 'ALL';

  const [symbolFilter, setSymbolFilter] = useState<string>(initialSymbol);
  const [actionFilter, setActionFilter] = useState<ActionFilter>('ALL');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  // Draft values inside Filter BottomSheet
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftSymbol, setDraftSymbol] = useState<string>(initialSymbol);
  const [draftAction, setDraftAction] = useState<ActionFilter>('ALL');
  const [draftSort, setDraftSort] = useState<SortDirection>('desc');

  const [cursorStack, setCursorStack] = useState<Array<FillCursor | null>>([null]);
  const [items, setItems] = useState<FillRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<FillCursor | null>(null);
  const [knownSymbols, setKnownSymbols] = useState<string[]>([]);
  const [usingFallback, setUsingFallback] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reqSeqRef = useRef(0);
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;
  const pageNumber = cursorStack.length;

  // Reset pagination when account/mode changes
  useEffect(() => {
    setCursorStack([null]);
  }, [activeAccount?.id, mode]);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setItems([]);
      setHasMore(false);
      setNextCursor(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    setUsingFallback(false);

    const params = new URLSearchParams();
    params.set('mode', mode);
    params.set('limit', String(PAGE_LIMIT));
    params.set('sort', sortDir);
    if (symbolFilter !== 'ALL') params.set('symbol', symbolFilter);
    if (actionFilter !== 'ALL') params.set('action', actionFilter);
    if (currentCursor) {
      params.set('cursor_time', String(currentCursor.event_time));
      params.set('cursor_id', currentCursor.id);
    }

    const run = async () => {
      try {
        const res = await api.get<FillsCursorPage>(
          `/api/accounts/${activeAccount.id}/history/fills?${params.toString()}`,
        );
        if (seq !== reqSeqRef.current) return;
        const pageItems = res.items ?? [];
        setItems(pageItems);
        setHasMore(Boolean(res.has_more));
        setNextCursor(res.next_cursor ?? null);
        setKnownSymbols((prev) => {
          const next = new Set(prev);
          if (symbolFilter !== 'ALL') next.add(symbolFilter);
          for (const f of pageItems) next.add(f.symbol);
          return Array.from(next).sort();
        });
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        // Page-1 memory fallback via dashboard.all_fills
        if (pageNumber === 1) {
          try {
            const dash = await api.get<DashboardResponse>(
              `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
            );
            if (seq !== reqSeqRef.current) return;
            let memFills = [...(dash.all_fills ?? [])];
            if (symbolFilter !== 'ALL') {
              memFills = memFills.filter((f) => f.symbol === symbolFilter);
            }
            if (actionFilter !== 'ALL') {
              memFills = memFills.filter((f) => f.action_type === actionFilter);
            }
            memFills.sort((a, b) =>
              sortDir === 'asc' ? a.event_time - b.event_time : b.event_time - a.event_time,
            );
            setItems(memFills.slice(0, PAGE_LIMIT));
            setHasMore(false);
            setNextCursor(null);
            setUsingFallback(true);
            setKnownSymbols((prev) => {
              const next = new Set(prev);
              for (const f of dash.all_fills ?? []) next.add(f.symbol);
              return Array.from(next).sort();
            });
            return;
          } catch {
            // Fall through to error display
          }
        }
        setError(err instanceof Error ? err.message : '체결 내역을 불러오지 못했어요.');
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    };

    void run();
  }, [
    activeAccount?.id,
    mode,
    api,
    isScopeReady,
    symbolFilter,
    actionFilter,
    sortDir,
    currentCursor,
    pageNumber,
    refreshKey,
  ]);

  const openFilterSheet = useCallback(() => {
    setDraftSymbol(symbolFilter);
    setDraftAction(actionFilter);
    setDraftSort(sortDir);
    setFilterOpen(true);
  }, [symbolFilter, actionFilter, sortDir]);

  const applyFilter = () => {
    setSymbolFilter(draftSymbol);
    setActionFilter(draftAction);
    setSortDir(draftSort);
    setCursorStack([null]);
    if (draftSymbol === 'ALL') {
      searchParams.delete('symbol');
    } else {
      searchParams.set('symbol', draftSymbol);
    }
    setSearchParams(searchParams, { replace: true });
    setFilterOpen(false);
  };

  const resetFilter = () => {
    setDraftSymbol('ALL');
    setDraftAction('ALL');
    setDraftSort('desc');
  };

  const activeFilterCount =
    (symbolFilter !== 'ALL' ? 1 : 0) +
    (actionFilter !== 'ALL' ? 1 : 0) +
    (sortDir !== 'desc' ? 1 : 0);

  const subtotal = useMemo(() => {
    let realizedSum = new ZrDecimal(0);
    let commUsdtSum = new ZrDecimal(0);
    let hasNonUsdt = false;
    let allConfirmed = true;

    for (const fill of items) {
      if (isNonUsdtCommission(fill)) {
        hasNonUsdt = true;
        allConfirmed = false;
      } else if (fill.commission && isValidNumeric(fill.commission)) {
        commUsdtSum = commUsdtSum.plus(toDec(fill.commission).abs());
      } else {
        allConfirmed = false;
      }

      if (fill.action_type === 'CLOSE') {
        if (fill.net_realized_pnl !== null && isValidNumeric(fill.net_realized_pnl)) {
          realizedSum = realizedSum.plus(toDec(fill.net_realized_pnl));
        } else {
          allConfirmed = false;
        }
      }
    }

    return {
      count: items.length,
      realizedSum,
      commUsdtSum,
      hasNonUsdt,
      allConfirmed,
    };
  }, [items]);

  const handlePrev = () => {
    if (cursorStack.length <= 1) return;
    setCursorStack((prev) => prev.slice(0, -1));
  };

  const handleNext = () => {
    if (!hasMore || !nextCursor) return;
    setCursorStack((prev) => [...prev, nextCursor]);
  };

  const symbolChoices = useMemo(() => {
    const set = new Set<string>(['ALL', ...knownSymbols]);
    if (symbolFilter !== 'ALL') set.add(symbolFilter);
    return Array.from(set);
  }, [knownSymbols, symbolFilter]);

  return (
    <div className="act-page">
      <TopBar
        title="체결 내역"
        variant="sub"
        backTo="/activity"
        right={
          <Button
            variant="secondary"
            size="sm"
            data-tour-id="fills-filter-btn"
            leftIcon={<Filter size={15} aria-hidden="true" />}
            onClick={openFilterSheet}
          >
            필터{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Button>
        }
      />

      {isScopeReady && !activeAccount && (
        <EmptyState
          icon={<Receipt size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 체결 내역을 조회할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {usingFallback && (
        <div role="status" className="act-banner act-banner--warning">
          <div className="act-banner-body">
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <p className="ds-type-caption1">
              체결 원장 서버 응답이 지연되어 최근 캐시 기록을 보여드려요.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setRefreshKey((k) => k + 1)}>
            다시 시도
          </Button>
        </div>
      )}

      {error && (
        <NavigatingError
          situation="체결 내역을 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          <div
            className="act-subtotal-strip"
            aria-label="현재 페이지 합계"
            data-tour-id="fills-subtotal-strip"
          >
            <div className="act-meta-item">
              <span className="act-meta-label">표시 건수</span>
              <span className="act-meta-value ds-tabular-nums">{subtotal.count}건</span>
            </div>
            <div className="act-meta-item">
              <span className="act-meta-label">실현 순손익 합계</span>
              <span
                className={`act-meta-value ds-tabular-nums ${getPnlToneClass(subtotal.realizedSum)}`}
              >
                {formatSignedUsdt(subtotal.realizedSum, 2)}
              </span>
            </div>
            <div className="act-meta-item">
              <span className="act-meta-label">수수료 합계 ($)</span>
              <span className="act-meta-value ds-tabular-nums">
                {formatUsdt(subtotal.commUsdtSum, 4)}
                {subtotal.hasNonUsdt ? ' (비-USDT 제외)' : ''}
              </span>
            </div>
          </div>

          {loading && items.length === 0 ? (
            <SkeletonStatus label="체결 내역을 불러오고 있어요">
              <SkeletonListRows count={5} avatarSize={28} />
            </SkeletonStatus>
          ) : items.length === 0 && !error ? (
            <EmptyState
              icon={<Receipt size={24} />}
              title="조건에 맞는 체결 내역이 없어요"
              description="필터를 초기화하거나 다른 기간을 확인해 보세요."
            />
          ) : (
            <div className="act-ledger-list" data-tour-id="fills-list">
              {items.map((fill) => {
                const unconfirmed = isFillNetUnconfirmed(fill);
                return (
                  <Card key={fill.id} variant="elevated" padding="compact">
                    <div className="zr-row-between">
                      <div className="zr-row">
                        <SymbolBadge symbol={fill.symbol} size="sm" />
                        <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                          <div className="zr-row">
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(fill.symbol)}
                            </span>
                            <Badge tone={fill.position_side === 'LONG' ? 'success' : 'danger'}>
                              {fill.position_side}
                            </Badge>
                            <Badge tone={fill.action_type === 'CLOSE' ? 'brand' : 'neutral'}>
                              {fill.action_type === 'CLOSE' ? '청산' : '진입'}
                            </Badge>
                          </div>
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {formatKstTime(fill.event_time, 'full')}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        {unconfirmed ? (
                          <Badge tone="warning" size="md">
                            미확정
                          </Badge>
                        ) : fill.net_realized_pnl !== null ? (
                          <span
                            className={`ds-type-body1 ds-tabular-nums ${getPnlToneClass(
                              fill.net_realized_pnl,
                            )}`}
                            style={{ fontWeight: 700 }}
                          >
                            {formatSignedUsdt(fill.net_realized_pnl, 2)}
                          </span>
                        ) : (
                          <span className="ds-type-caption1 ds-fg-tertiary">진입 체결</span>
                        )}
                      </div>
                    </div>

                    <div className="act-meta-grid">
                      <div className="act-meta-item">
                        <span className="act-meta-label">체결가</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatPrice(fill.symbol, fill.price)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">수량</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatQty(fill.quantity, 4)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">수수료</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {fill.commission !== null
                            ? !fill.commission_asset ||
                              fill.commission_asset.toUpperCase() === 'USDT'
                              ? formatUsdt(fill.commission, 4)
                              : `${fill.commission} ${fill.commission_asset}`
                            : '-'}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">실현 손익 (수수료 전)</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {fill.realized_pnl !== null
                            ? formatSignedUsdt(fill.realized_pnl, 2)
                            : '-'}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          <div className="act-pagination">
            <Button
              variant="secondary"
              size="md"
              disabled={pageNumber <= 1 || loading}
              onClick={handlePrev}
            >
              이전
            </Button>
            <span className="ds-type-caption1 ds-fg-secondary ds-tabular-nums">
              {pageNumber} 페이지
            </span>
            <Button
              variant="secondary"
              size="md"
              disabled={!hasMore || !nextCursor || loading}
              onClick={handleNext}
            >
              다음
            </Button>
          </div>
        </>
      )}

      <BottomSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="체결 내역 필터"
        footer={
          <div className="zr-row" style={{ justifyContent: 'space-between' }}>
            <Button variant="secondary" size="md" onClick={resetFilter}>
              초기화
            </Button>
            <Button variant="primary" size="md" onClick={applyFilter}>
              적용하기
            </Button>
          </div>
        }
      >
        <div className="zr-stack-md">
          <div className="zr-stack-sm">
            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
              종목
            </span>
            <div className="act-chip-row">
              {symbolChoices.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className={`act-chip ${draftSymbol === sym ? 'act-chip--active' : ''}`.trim()}
                  onClick={() => setDraftSymbol(sym)}
                >
                  {sym === 'ALL' ? '전체' : formatSymbolDisplay(sym)}
                </button>
              ))}
            </div>
          </div>

          <div className="zr-stack-sm">
            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
              구분
            </span>
            <div className="act-chip-row">
              {(
                [
                  { value: 'ALL', label: '전체' },
                  { value: 'ENTRY', label: '진입' },
                  { value: 'CLOSE', label: '청산' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`act-chip ${draftAction === opt.value ? 'act-chip--active' : ''}`.trim()}
                  onClick={() => setDraftAction(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="zr-stack-sm">
            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
              정렬
            </span>
            <div className="act-chip-row">
              {(
                [
                  { value: 'desc', label: '최신순' },
                  { value: 'asc', label: '오래된순' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`act-chip ${draftSort === opt.value ? 'act-chip--active' : ''}`.trim()}
                  onClick={() => setDraftSort(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
