import { useEffect, useRef, useState } from 'react';
import { Layers, RefreshCw } from 'lucide-react';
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
  formatQty,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
} from '@/core/math/decimal';
import type { CycleRecord, DashboardResponse } from '@/types/domain';
import { getPnlToneClass, normalizeCycleState } from './activityUtils';
import './activity.css';

interface CyclesFallbackResponse {
  cycles: CycleRecord[];
}

export function CyclesPage() {
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [cycles, setCycles] = useState<CycleRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setCycles([]);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        const dash = await api.get<DashboardResponse>(
          `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
        );
        if (seq !== reqSeqRef.current) return;

        if (dash.cycles && dash.cycles.length > 0) {
          setCycles(dash.cycles);
          return;
        }

        const fallback = await api.get<CyclesFallbackResponse>(
          `/api/accounts/${activeAccount.id}/cycles?mode=${mode}&limit=100`,
        );
        if (seq !== reqSeqRef.current) return;
        setCycles(fallback.cycles ?? []);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '과거 사이클을 불러오지 못했어요.');
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    };

    void run();
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  return (
    <div className="act-page">
      <TopBar
        title="과거 사이클"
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
          icon={<Layers size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 존 리커버리 사이클 기록을 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="사이클 기록을 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          {loading && cycles.length === 0 ? (
            <SkeletonStatus label="사이클 기록을 불러오고 있어요">
              <SkeletonListRows count={5} avatarSize={28} />
            </SkeletonStatus>
          ) : cycles.length === 0 && !error ? (
            <EmptyState
              icon={<Layers size={24} />}
              title="기록된 사이클이 없어요"
              description="존 리커버리 사이클이 진행되거나 종료되면 이곳에 표시돼요."
            />
          ) : (
            <div className="act-ledger-list" data-tour-id="cycles-list">
              {cycles.map((cycle) => {
                // Bug #3 Fix: safe normalization even when cycle.state is null or undefined
                const stateMeta = normalizeCycleState(cycle.state);
                return (
                  <Card key={cycle.id} variant="elevated" padding="compact">
                    <div className="zr-row-between">
                      <div className="zr-row">
                        <SymbolBadge symbol={cycle.symbol} size="sm" />
                        <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                          <div className="zr-row">
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(cycle.symbol)}
                            </span>
                            <Badge tone={stateMeta.tone}>{stateMeta.label}</Badge>
                            {cycle.realized_pnl_complete === false && (
                              <Badge tone="warning">부분 집계</Badge>
                            )}
                          </div>
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {cycle.started_at ? formatKstTime(cycle.started_at) : '-'}
                            {cycle.finished_at ? ` → ${formatKstTime(cycle.finished_at)}` : ''}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <p
                          className={`ds-type-body1 ds-tabular-nums ${getPnlToneClass(
                            cycle.realized_pnl,
                          )}`}
                          style={{ fontWeight: 700 }}
                        >
                          {cycle.realized_pnl !== null && cycle.realized_pnl !== undefined
                            ? formatSignedUsdt(cycle.realized_pnl, 2)
                            : '-'}
                        </p>
                        {cycle.steps !== undefined && (
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {cycle.steps}단계
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="act-meta-grid">
                      <div className="act-meta-item">
                        <span className="act-meta-label">투입 증거금</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {cycle.committed_margin ? formatUsdt(cycle.committed_margin, 2) : '-'}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">롱 수량</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatQty(cycle.long_quantity, 4)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">숏 수량</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatQty(cycle.short_quantity, 4)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">상태 코드</span>
                        <span className="act-meta-value ds-mono">{stateMeta.code}</span>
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
