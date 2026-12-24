import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, RefreshCw } from 'lucide-react';
import {
  Badge,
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
} from '@/core/math/decimal';
import type { PositionHistoryRecord } from '@/types/domain';
import { getCloseReasonLabel, getPnlToneClass } from './activityUtils';
import './activity.css';

interface PositionHistoryApiResponse {
  items: PositionHistoryRecord[];
}

export function PositionsHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const initialSymbol = (searchParams.get('symbol') ?? 'ALL').toUpperCase() || 'ALL';
  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol);
  const [records, setRecords] = useState<PositionHistoryRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bug #2 Fix: refreshKey wired directly into useEffect dependencies so clicking refresh re-fetches
  const [refreshKey, setRefreshKey] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setRecords([]);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    api
      .get<PositionHistoryApiResponse>(
        `/api/accounts/${activeAccount.id}/position-history?mode=${mode}`,
      )
      .then((res) => {
        if (seq !== reqSeqRef.current) return;
        setRecords(res.items ?? []);
      })
      .catch((err) => {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '포지션 이력을 불러오지 못했어요.');
      })
      .finally(() => {
        if (seq === reqSeqRef.current) setLoading(false);
      });
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const symbolChips = useMemo(() => {
    const set = new Set<string>();
    if (selectedSymbol !== 'ALL') set.add(selectedSymbol);
    for (const r of records) set.add(r.symbol);
    return ['ALL', ...Array.from(set).sort()];
  }, [records, selectedSymbol]);

  const filteredRecords = useMemo(() => {
    if (selectedSymbol === 'ALL') return records;
    return records.filter((r) => r.symbol === selectedSymbol);
  }, [records, selectedSymbol]);

  const handleSelectSymbol = (sym: string) => {
    setSelectedSymbol(sym);
    if (sym === 'ALL') {
      searchParams.delete('symbol');
    } else {
      searchParams.set('symbol', sym);
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="act-page">
      <TopBar
        title="방향별 포지션 이력"
        variant="sub"
        backTo="/activity"
        right={
          <button
            type="button"
            className="act-icon-btn"
            aria-label="새로고침"
            onClick={() => setRefreshKey((k) => k + 1)}
          >
            <RefreshCw size={20} aria-hidden="true" />
          </button>
        }
      />

      {isScopeReady && !activeAccount && (
        <EmptyState
          icon={<History size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 완료된 롱·숏 포지션 이력을 볼 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="포지션 이력을 불러오지 못했어요."
          guidance="잠시 후 새로고침 버튼을 눌러 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          <div
            className="zr-scroll-x"
            role="group"
            aria-label="종목 필터"
            data-tour-id="positions-symbol-chips"
          >
            {symbolChips.map((sym) => (
              <button
                key={sym}
                type="button"
                className={`act-chip ${selectedSymbol === sym ? 'act-chip--active' : ''}`.trim()}
                onClick={() => handleSelectSymbol(sym)}
              >
                {sym === 'ALL' ? '전체' : formatSymbolDisplay(sym)}
              </button>
            ))}
          </div>

          {loading && records.length === 0 ? (
            <SkeletonStatus label="포지션 이력을 불러오고 있어요">
              <SkeletonListRows count={5} avatarSize={28} />
            </SkeletonStatus>
          ) : filteredRecords.length === 0 && !error ? (
            <EmptyState
              icon={<History size={24} />}
              title="완료된 포지션 이력이 없어요"
              description="포지션이 청산되면 방향별 수익 기록이 이곳에 쌓여요."
            />
          ) : (
            <div className="act-ledger-list" data-tour-id="positions-list">
              {filteredRecords.map((item) => {
                const hasPrices = Boolean(
                  item.entry_price &&
                    item.exit_price &&
                    item.entry_price !== '—' &&
                    item.exit_price !== '—',
                );
                return (
                  <Card key={item.id} variant="elevated" padding="compact">
                    <div className="zr-row-between">
                      <div className="zr-row">
                        <SymbolBadge symbol={item.symbol} size="sm" />
                        <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                          <div className="zr-row">
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(item.symbol)}
                            </span>
                            <Badge tone={item.side === 'LONG' ? 'success' : 'danger'}>
                              {item.side}
                            </Badge>
                            {item.complete === false && <Badge tone="warning">미확정</Badge>}
                          </div>
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {formatKstTime(item.opened_at)} → {formatKstTime(item.closed_at)}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <p
                          className={`ds-type-body1 ds-tabular-nums ${getPnlToneClass(item.net_pnl)}`}
                          style={{ fontWeight: 700 }}
                        >
                          {formatSignedUsdt(item.net_pnl, 2)}
                        </p>
                        <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                          수수료 {formatUsdt(item.commission, 2)}
                        </span>
                      </div>
                    </div>

                    <div className="act-meta-grid">
                      {hasPrices ? (
                        <>
                          <div className="act-meta-item">
                            <span className="act-meta-label">진입가</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {formatPrice(item.symbol, item.entry_price)}
                            </span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">청산가</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {formatPrice(item.symbol, item.exit_price)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="act-meta-item">
                            <span className="act-meta-label">청산 사유</span>
                            <span className="act-meta-value">
                              {getCloseReasonLabel(item.close_reason)}
                            </span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">회복 회차</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {item.recovery_round != null ? `${item.recovery_round}회차` : '-'}
                            </span>
                          </div>
                        </>
                      )}
                      <div className="act-meta-item">
                        <span className="act-meta-label">수량</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatQty(item.quantity, 4)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">실현 손익 (수수료 전)</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatSignedUsdt(item.realized_pnl, 2)}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
