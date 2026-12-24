import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, ChevronRight, RefreshCw } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  NavigatingError,
  Skeleton,
  SkeletonCard,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TopBar,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatPercent,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
  toDec,
  ZrDecimal,
} from '@/core/math/decimal';
import type { DashboardResponse } from '@/types/domain';
import { computeTpEfficiency, getPnlToneClass } from './activityUtils';
import './activity.css';

export function AnalyticsPage() {
  const navigate = useNavigate();
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setDashboard(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    api
      .get<DashboardResponse>(
        `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
      )
      .then((res) => {
        if (seq !== reqSeqRef.current) return;
        setDashboard(res);
      })
      .catch((err) => {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '애널리틱스 정보를 불러오지 못했어요.');
      })
      .finally(() => {
        if (seq === reqSeqRef.current) setLoading(false);
      });
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const pnlSummary = dashboard?.pnl_summary ?? null;

  const tpStats = useMemo(
    () => computeTpEfficiency(dashboard?.all_fills ?? []),
    [dashboard?.all_fills],
  );

  const feeBurdenPct = useMemo(() => {
    if (!pnlSummary) return null;
    const commAbs = toDec(pnlSummary.total_commission_paid).abs();
    const grossAbs = toDec(pnlSummary.gross_realized_pnl).abs();
    const denom = ZrDecimal.max(grossAbs, new ZrDecimal(1));
    return commAbs.div(denom).times(100);
  }, [pnlSummary]);

  const contributions = useMemo(() => {
    const entries = Object.values(pnlSummary?.symbol_pnl ?? []).map((item) => {
      const net = toDec(item.realized_net).plus(toDec(item.open_net));
      return {
        symbol: item.symbol,
        net,
        realizedNet: item.realized_net,
        openNet: item.open_net,
        commission: item.commission,
      };
    });

    let maxAbs = new ZrDecimal(0);
    for (const entry of entries) {
      const a = entry.net.abs();
      if (a.gt(maxAbs)) maxAbs = a;
    }

    return entries
      .sort((a, b) => b.net.comparedTo(a.net))
      .map((entry) => {
        const pct = maxAbs.gt(0)
          ? Math.min(100, entry.net.abs().div(maxAbs).times(100).toNumber())
          : 0;
        return { ...entry, barPct: pct };
      });
  }, [pnlSummary?.symbol_pnl]);

  return (
    <div className="act-page">
      <TopBar
        title="성과 애널리틱스"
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
          icon={<BarChart3 size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 전략 효율과 종목 기여도를 볼 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="성과 지표를 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {loading && !dashboard && (
        <SkeletonStatus label="성과 지표를 계산하고 있어요">
          <div className="act-kpi-grid act-kpi-grid--four">
            {[0, 1, 2, 3].map((idx) => (
              <SkeletonCard key={idx} compact>
                <Skeleton width={76} height={12} />
                <Skeleton width="78%" height={22} />
                <Skeleton width="52%" height={12} />
              </SkeletonCard>
            ))}
          </div>
          <SkeletonListRows count={4} avatarSize={28} compact />
        </SkeletonStatus>
      )}

      {pnlSummary && (
        <>
          <div className="act-kpi-grid act-kpi-grid--four" data-tour-id="analytics-kpi-grid">
            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">총 순손익</span>
              {pnlSummary.total_net_pnl === null ? (
                <div className="zr-row">
                  <Badge tone="warning" size="md">
                    미확정
                  </Badge>
                </div>
              ) : (
                <p
                  className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(
                    pnlSummary.total_net_pnl,
                  )}`}
                >
                  {formatSignedUsdt(pnlSummary.total_net_pnl, 2)}
                </p>
              )}
              <span className="act-kpi-sub ds-tabular-nums">
                실현 {formatSignedUsdt(pnlSummary.net_realized_pnl, 2)}
              </span>
            </Card>

            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">익절 승률 / 평균 순이익</span>
              <p className="act-kpi-value ds-tabular-nums">
                {tpStats.winRatePct !== null ? `${tpStats.winRatePct}%` : '-'}
              </p>
              <span className="act-kpi-sub ds-tabular-nums">
                {tpStats.avgNetProfit !== null
                  ? `평균 ${formatSignedUsdt(tpStats.avgNetProfit, 2)} (${tpStats.winCount}/${tpStats.totalCloseCount})`
                  : '청산 체결 없음'}
              </span>
              <span className="act-kpi-sub">최근 체결 100건 기준</span>
            </Card>

            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">수수료 부담률</span>
              <p className="act-kpi-value ds-tabular-nums">
                {feeBurdenPct !== null ? formatPercent(feeBurdenPct, 2, false) : '-'}
              </p>
              <span className="act-kpi-sub ds-tabular-nums">
                누적 수수료 {formatUsdt(pnlSummary.total_commission_paid, 2)}
              </span>
            </Card>

            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">활성 증거금</span>
              <p className="act-kpi-value ds-tabular-nums">
                {formatUsdt(pnlSummary.open_position_margin, 2)}
              </p>
              <span className="act-kpi-sub">현재 보유 포지션 기준</span>
            </Card>
          </div>

          <Card variant="elevated" data-tour-id="analytics-contrib-card">
            <div className="zr-row-between">
              <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                <h2 className="zr-section-title">종목별 손익 기여도</h2>
                <p className="ds-type-caption1 ds-fg-secondary">
                  최대 절대값 기준으로 정규화했어요. 종목을 누르면 방향별 이력을 볼 수 있어요.
                </p>
              </div>
            </div>

            {contributions.length === 0 ? (
              <EmptyState
                icon={<BarChart3 size={22} />}
                title="아직 집계된 종목이 없어요"
                description="거래가 누적되면 종목별 손익 기여도가 표시돼요."
              />
            ) : (
              <div className="act-contrib-list">
                {contributions.map((row) => {
                  const isPositive = row.net.gte(0);
                  return (
                    <button
                      key={row.symbol}
                      type="button"
                      className="act-contrib-row"
                      onClick={() =>
                        navigate(`/activity/positions?symbol=${encodeURIComponent(row.symbol)}`)
                      }
                    >
                      <div className="zr-row-between">
                        <div className="zr-row">
                          <SymbolBadge symbol={row.symbol} size="sm" />
                          <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                            {formatSymbolDisplay(row.symbol)}
                          </span>
                        </div>
                        <div className="zr-row">
                          <span
                            className={`ds-type-body2 ds-tabular-nums ${getPnlToneClass(row.net)}`}
                            style={{ fontWeight: 600 }}
                          >
                            {formatSignedUsdt(row.net, 2)}
                          </span>
                          <ChevronRight size={18} className="ds-fg-tertiary" aria-hidden="true" />
                        </div>
                      </div>

                      <div className="act-diverging-bar" aria-hidden="true">
                        <div className="act-diverging-half act-diverging-half--neg">
                          {!isPositive && (
                            <div
                              className="act-diverging-fill--neg"
                              style={{ width: `${row.barPct}%` }}
                            />
                          )}
                        </div>
                        <div className="act-diverging-half act-diverging-half--pos">
                          {isPositive && (
                            <div
                              className="act-diverging-fill--pos"
                              style={{ width: `${row.barPct}%` }}
                            />
                          )}
                        </div>
                      </div>

                      <div className="zr-row-between ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                        <span>실현 {formatSignedUsdt(row.realizedNet, 2)}</span>
                        <span>평가 {formatSignedUsdt(row.openNet, 2)}</span>
                        <span>수수료 {formatUsdt(row.commission, 2)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
