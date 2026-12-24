import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Coins,
  FileText,
  History,
  Info,
  Layers,
  ListOrdered,
  Pencil,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ListRow,
  NavigatingError,
  Skeleton,
  SkeletonCard,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  Tab,
  TextField,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatKstTime,
  formatPercent,
  formatPrice,
  formatQty,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import type {
  DashboardResponse,
  StrategyAttributionMode,
  StrategyHistoryResponse,
} from '@/types/domain';
import {
  computeFillsVolume,
  getPnlToneClass,
  isFillNetUnconfirmed,
  resolveBasePrincipal,
} from './activityUtils';
import './activity.css';

const ATTRIBUTION_TABS: Array<{ value: StrategyAttributionMode; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'zone', label: '존리커버리' },
  { value: 'trend', label: '추세' },
  { value: 'unattributed', label: '미확정' },
];

const PRINCIPAL_PRESETS = ['1000', '5000', '10000', '50000'];

const DRILLDOWN_ITEMS = [
  {
    to: '/activity/analytics',
    title: '성과 애널리틱스',
    subtitle: '익절 승률, 수수료 부담률, 종목별 기여도',
    icon: BarChart3,
  },
  {
    to: '/activity/fills',
    title: '체결 내역',
    subtitle: '커서 기반 전체 체결 및 수수료 원장',
    icon: Receipt,
  },
  {
    to: '/activity/positions',
    title: '방향별 포지션 이력',
    subtitle: '롱·숏 방향별 완료 포지션 수익 기록',
    icon: History,
  },
  {
    to: '/activity/cycles',
    title: '과거 사이클',
    subtitle: '존 리커버리 완료 및 진행 사이클 이력',
    icon: Layers,
  },
  {
    to: '/activity/orders',
    title: '주문 원장',
    subtitle: '실시간·조회 주문 통합 및 중복 제거 원장',
    icon: ListOrdered,
  },
  {
    to: '/activity/income',
    title: '수수료·펀딩비',
    subtitle: '거래 수수료, 펀딩비, 실현 손익 정산',
    icon: Coins,
  },
  {
    to: '/activity/health',
    title: '시스템 건전성·원장 대조',
    subtitle: '엔진·스트림 상태, 원장 대조 및 복구 감사',
    icon: ShieldCheck,
  },
  {
    to: '/activity/logs',
    title: '시스템 로그',
    subtitle: '봇 실행 로그 필터 및 일시정지 확인',
    icon: Terminal,
  },
] as const;

export function ActivityHubPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();
  const { showToast } = useToast();

  const [tab, setTab] = useState<StrategyAttributionMode>('all');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [strategyData, setStrategyData] = useState<StrategyHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [principalVersion, setPrincipalVersion] = useState(0);
  const [principalSheetOpen, setPrincipalSheetOpen] = useState(false);
  const [principalInput, setPrincipalInput] = useState('');
  const [principalError, setPrincipalError] = useState('');

  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setDashboard(null);
      setStrategyData(null);
      setError(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        if (tab === 'all') {
          const dash = await api.get<DashboardResponse>(
            `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
          );
          if (seq !== reqSeqRef.current) return;
          setDashboard(dash);
          setStrategyData(null);
        } else {
          const [strat, dash] = await Promise.all([
            api.get<StrategyHistoryResponse>(
              `/api/accounts/${activeAccount.id}/strategies/${tab}/history?mode=${mode}`,
            ),
            dashboard && dashboard.account_id === activeAccount.id
              ? Promise.resolve(dashboard)
              : api.get<DashboardResponse>(
                  `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
                ),
          ]);
          if (seq !== reqSeqRef.current) return;
          setStrategyData(strat);
          setDashboard(dash);
        }
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '기록 정보를 불러오지 못했어요.');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    };

    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAccount?.id, mode, api, isScopeReady, tab, refreshKey]);

  const resolvedPrincipal = useMemo(() => {
    void principalVersion;
    return resolveBasePrincipal(
      activeAccount?.id ?? null,
      dashboard?.settings.capital,
      dashboard?.balance_usdt,
    );
  }, [activeAccount?.id, dashboard?.settings.capital, dashboard?.balance_usdt, principalVersion]);

  const openPrincipalSheet = useCallback(() => {
    setPrincipalInput(resolvedPrincipal.value);
    setPrincipalError('');
    setPrincipalSheetOpen(true);
  }, [resolvedPrincipal.value]);

  const handleSavePrincipal = () => {
    if (!activeAccount) return;
    const cleaned = principalInput.replace(/,/g, '').trim();
    if (!isValidNumeric(cleaned) || toDec(cleaned).lte(0)) {
      setPrincipalError('0보다 큰 금액을 입력해 주세요.');
      return;
    }
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.basePrincipal(activeAccount.id),
        toDec(cleaned).toFixed(),
      );
      setPrincipalVersion((v) => v + 1);
      setPrincipalSheetOpen(false);
      showToast({ message: '기준 원금을 저장했어요.', tone: 'success' });
    } catch {
      setPrincipalError('브라우저 저장소에 기록하지 못했어요.');
    }
  };

  const handleResetPrincipal = () => {
    if (!activeAccount) return;
    try {
      window.localStorage.removeItem(STORAGE_KEYS.basePrincipal(activeAccount.id));
      setPrincipalVersion((v) => v + 1);
      setPrincipalSheetOpen(false);
      showToast({ message: '기준 원금을 기본값으로 되돌렸어요.', tone: 'info' });
    } catch {
      // ignore
    }
  };

  const pnlSummary = dashboard?.pnl_summary ?? null;
  const allFills = dashboard?.all_fills ?? [];
  const fillsVolume = useMemo(() => computeFillsVolume(allFills), [allFills]);
  const symbolPnlEntries = useMemo(
    () => Object.values(pnlSummary?.symbol_pnl ?? {}),
    [pnlSummary?.symbol_pnl],
  );

  const returnRatePct = useMemo(() => {
    if (!pnlSummary || pnlSummary.total_net_pnl === null || pnlSummary.total_net_pnl === undefined) {
      return null;
    }
    const base = toDec(resolvedPrincipal.value);
    if (base.lte(0)) return null;
    return toDec(pnlSummary.total_net_pnl).div(base).times(100);
  }, [pnlSummary, resolvedPrincipal.value]);

  const netEquity = useMemo(() => {
    if (!pnlSummary) return null;
    const base = toDec(resolvedPrincipal.value);
    return base
      .plus(toDec(pnlSummary.net_realized_pnl))
      .plus(toDec(pnlSummary.open_unrealized_pnl))
      .minus(toDec(pnlSummary.expected_close_fee));
  }, [pnlSummary, resolvedPrincipal.value]);

  if (isScopeReady && !activeAccount) {
    return (
      <div className="act-page">
        <div className="act-header-row">
          <h1 className="ds-type-t2">기록</h1>
        </div>
        <EmptyState
          icon={<Activity size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 손익 요약과 체결 원장을 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      </div>
    );
  }

  return (
    <div className="act-page">
      <div className="act-header-row">
        <h1 className="ds-type-t2">기록</h1>
        <button
          type="button"
          className="act-icon-btn"
          aria-label="새로고침"
          onClick={() => setRefreshKey((k) => k + 1)}
        >
          <RefreshCw size={20} aria-hidden="true" />
        </button>
      </div>

      <div data-tour-id="activity-tabs">
        <Tab
          ariaLabel="전략 귀속 구분"
          items={ATTRIBUTION_TABS}
          value={tab}
          onChange={setTab}
          accent="brand"
        />
      </div>

      {error && (
        <NavigatingError
          situation="기록 데이터를 불러오지 못했어요."
          guidance="잠시 후 다시 시도하거나 네트워크 상태를 확인해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {loading && !dashboard && !strategyData && (
        <SkeletonStatus label="기록 데이터를 불러오고 있어요">
          <div className="act-hub-grid">
            <div className="act-hub-col">
              <SkeletonCard compact variant="subtle">
                <div className="zr-row-between">
                  <Skeleton width={96} height={16} />
                  <Skeleton width={88} height={32} radius="md" />
                </div>
              </SkeletonCard>
              <SkeletonCard compact>
                <Skeleton width={72} height={14} />
                <Skeleton width={190} height={30} />
                <Skeleton width="60%" height={12} />
              </SkeletonCard>
              <div className="act-kpi-grid">
                {[0, 1, 2, 3].map((idx) => (
                  <SkeletonCard key={idx} compact>
                    <Skeleton width={68} height={12} />
                    <Skeleton width="76%" height={20} />
                  </SkeletonCard>
                ))}
              </div>
            </div>
            <div className="act-hub-col">
              <SkeletonListRows count={6} avatarSize={32} avatarShape="square" showRight={false} compact />
            </div>
          </div>
        </SkeletonStatus>
      )}

      <div className="act-hub-grid">
        <div className="act-hub-col" data-tour-id="activity-summary">
          {tab === 'all' && pnlSummary && (
            <>
              <Card variant="subtle" padding="compact">
                <div className="zr-row-between">
                  <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                    <span className="ds-type-caption1 ds-fg-secondary">기준 원금</span>
                    <span className="ds-type-t4 ds-tabular-nums">
                      {formatUsdt(resolvedPrincipal.value, 2)}
                    </span>
                  </div>
                  {isAdmin && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Pencil size={14} aria-hidden="true" />}
                      onClick={openPrincipalSheet}
                    >
                      기준 원금 편집
                    </Button>
                  )}
                </div>
              </Card>

              <div className="act-kpi-grid act-kpi-grid--single-hero">
                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <div className="zr-row-between">
                    <span className="act-kpi-label">총 순손익</span>
                    {netEquity && (
                      <span className="act-kpi-sub ds-tabular-nums">
                        실질 자산 {formatUsdt(netEquity, 2)}
                      </span>
                    )}
                  </div>
                  {pnlSummary.total_net_pnl === null ? (
                    <div className="zr-row">
                      <Badge tone="warning" size="md">
                        미확정
                      </Badge>
                    </div>
                  ) : (
                    <p
                      className={`act-kpi-value act-kpi-value--hero ds-tabular-nums ${getPnlToneClass(
                        pnlSummary.total_net_pnl,
                      )}`}
                    >
                      {formatSignedUsdt(pnlSummary.total_net_pnl, 2)}
                    </p>
                  )}
                </Card>

                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">수익률</span>
                  {returnRatePct === null ? (
                    <Badge tone="warning">미확정</Badge>
                  ) : (
                    <p
                      className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(returnRatePct)}`}
                    >
                      {formatPercent(returnRatePct, 2)}
                    </p>
                  )}
                  <span className="act-kpi-sub">기준 원금 대비</span>
                </Card>

                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">실현 순손익</span>
                  <p
                    className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(
                      pnlSummary.net_realized_pnl,
                    )}`}
                  >
                    {formatSignedUsdt(pnlSummary.net_realized_pnl, 2)}
                  </p>
                  <span className="act-kpi-sub ds-tabular-nums">
                    총 실현 {formatSignedUsdt(pnlSummary.gross_realized_pnl, 2)}
                  </span>
                </Card>

                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">수수료·펀딩비</span>
                  <p className="act-kpi-value ds-tabular-nums">
                    {formatUsdt(pnlSummary.total_commission_paid, 2)}
                  </p>
                  <span className="act-kpi-sub ds-tabular-nums">
                    펀딩 {formatSignedUsdt(pnlSummary.funding_fee, 2)}
                  </span>
                </Card>

                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">체결 거래량·건수</span>
                  <p className="act-kpi-value ds-tabular-nums">
                    {formatUsdt(fillsVolume, 0)}
                  </p>
                  <span className="act-kpi-sub ds-tabular-nums">
                    누적 {pnlSummary.fill_count}건
                  </span>
                  <span className="act-kpi-sub">최근 체결 100건 기준</span>
                </Card>
              </div>

              {symbolPnlEntries.length > 0 && (
                <section className="zr-stack-sm" aria-label="종목별 손익">
                  <h2 className="zr-section-title">종목별 손익</h2>
                  <div className="act-symbol-strip-wrap">
                    <div className="zr-scroll-x act-symbol-strip">
                      {symbolPnlEntries.map((item) => {
                        const combined = toDec(item.realized_net).plus(toDec(item.open_net));
                        return (
                          <button
                            key={item.symbol}
                            type="button"
                            className="act-symbol-chip"
                            onClick={() => navigate(`/activity/fills?symbol=${encodeURIComponent(item.symbol)}`)}
                          >
                            <SymbolBadge symbol={item.symbol} size="sm" />
                            <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                              <span className="ds-type-caption1" style={{ fontWeight: 600 }}>
                                {formatSymbolDisplay(item.symbol)}
                              </span>
                              <span
                                className={`ds-type-caption2 ds-tabular-nums ${getPnlToneClass(combined)}`}
                              >
                                {formatSignedUsdt(combined, 2)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </>
          )}

          {tab !== 'all' && strategyData && (
            <div className="zr-stack-md">
              {strategyData.truncated && (
                <div role="status" className="act-notice-subtle">
                  <Info size={14} className="act-notice-subtle-icon" aria-hidden="true" />
                  <p className="ds-type-caption2">
                    {strategyData.fills.length > 0
                      ? `최근 체결 ${strategyData.fills.length}건까지만 집계된 수치예요.`
                      : '최근 기록 일부만 집계된 수치예요.'}
                  </p>
                </div>
              )}

              <div className="act-kpi-grid">
                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">순실현손익</span>
                  <p
                    className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(
                      strategyData.summary.net_realized_pnl,
                    )}`}
                  >
                    {formatSignedUsdt(strategyData.summary.net_realized_pnl, 2)}
                  </p>
                </Card>
                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">실현손익</span>
                  <p
                    className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(
                      strategyData.summary.realized_pnl,
                    )}`}
                  >
                    {formatSignedUsdt(strategyData.summary.realized_pnl, 2)}
                  </p>
                </Card>
                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">거래 수수료</span>
                  <p className="act-kpi-value ds-tabular-nums">
                    {formatUsdt(strategyData.summary.commission, 2)}
                  </p>
                </Card>
                <Card variant="elevated" padding="compact" className="act-kpi-card">
                  <span className="act-kpi-label">펀딩 손익</span>
                  <p
                    className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(
                      strategyData.summary.funding,
                    )}`}
                  >
                    {formatSignedUsdt(strategyData.summary.funding, 2)}
                  </p>
                </Card>
              </div>

              <Card variant="elevated" padding="compact">
                <div className="zr-row-between">
                  <h2 className="zr-section-title">전략별 최근 체결</h2>
                  <span className="zr-meta-inline ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                    <span>체결 {strategyData.fills.length}건</span>
                    <span>포지션 {strategyData.positions.length}종목</span>
                  </span>
                </div>
                {strategyData.fills.length === 0 ? (
                  <EmptyState
                    icon={<FileText size={22} />}
                    title="아직 체결 기록이 없어요"
                    description="이 전략으로 체결이 발생하면 이곳에 집계돼요."
                  />
                ) : (
                  <div className="zr-stack-sm">
                    {strategyData.fills.slice(0, 5).map((fill) => (
                      <ListRow
                        key={fill.id}
                        compact
                        left={<SymbolBadge symbol={fill.symbol} size="sm" />}
                        title={
                          <span className="zr-row">
                            <span>{formatSymbolDisplay(fill.symbol)}</span>
                            <Badge tone={fill.position_side === 'LONG' ? 'success' : 'danger'}>
                              {fill.position_side}
                            </Badge>
                          </span>
                        }
                        subtitle={
                          <span className="zr-meta-inline ds-tabular-nums">
                            <span>{formatPrice(fill.symbol, fill.price)}</span>
                            <span>수량 {formatQty(fill.quantity)}</span>
                            <span className="ds-fg-tertiary">{formatKstTime(fill.event_time)}</span>
                          </span>
                        }
                        right={
                          isFillNetUnconfirmed(fill) ? (
                            <Badge tone="warning">미확정</Badge>
                          ) : fill.net_realized_pnl !== null ? (
                            <span
                              className={`ds-type-body2 ds-tabular-nums ${getPnlToneClass(
                                fill.net_realized_pnl,
                              )}`}
                              style={{ fontWeight: 600 }}
                            >
                              {formatSignedUsdt(fill.net_realized_pnl, 2)}
                            </span>
                          ) : (
                            <Badge tone="neutral">진입</Badge>
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>

        <section
          className="zr-stack-sm act-hub-col"
          aria-label="세부 기록 메뉴"
          data-tour-id="activity-drilldown-menu"
        >
          <h2 className="zr-section-title">세부 기록</h2>
          <Card padding="compact">
            <div className="zr-stack-sm">
              {DRILLDOWN_ITEMS.map(({ to, title, subtitle, icon: Icon }) => (
                <ListRow
                  key={to}
                  compact
                  left={<Icon size={20} className="ds-fg-secondary" aria-hidden="true" />}
                  title={title}
                  subtitle={subtitle}
                  showChevron
                  onClick={() => navigate(to)}
                />
              ))}
            </div>
          </Card>
        </section>
      </div>

      <BottomSheet
        open={principalSheetOpen}
        onClose={() => setPrincipalSheetOpen(false)}
        title="기준 원금 편집"
        footer={
          <div className="zr-row" style={{ justifyContent: 'space-between' }}>
            <Button variant="secondary" size="md" onClick={handleResetPrincipal}>
              기본값으로 초기화
            </Button>
            <Button variant="primary" size="md" onClick={handleSavePrincipal}>
              저장하기
            </Button>
          </div>
        }
      >
        <div className="zr-stack-md">
          <p className="ds-type-body2 ds-fg-secondary">
            수익률 계산의 기준이 되는 원금을 입력해 주세요. 이 브라우저에만 저장돼요.
          </p>
          <TextField
            label="기준 원금"
            unit="$"
            inputMode="decimal"
            tabularNums
            value={principalInput}
            error={principalError || undefined}
            onChange={(e) => {
              setPrincipalInput(e.target.value);
              setPrincipalError('');
            }}
            clearable
            onClear={() => setPrincipalInput('')}
          />
          <div className="act-preset-grid">
            {PRINCIPAL_PRESETS.map((preset) => (
              <Button
                key={preset}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPrincipalInput(preset);
                  setPrincipalError('');
                }}
              >
                <span className="ds-tabular-nums">{formatUsdt(preset, 0)}</span>
              </Button>
            ))}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
