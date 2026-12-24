import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ChevronRight,
  Clock,
  Info,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import type {
  DashboardResponse,
  EmergencyCloseState,
  ReconciliationResponse,
  StrategyAllocationResponse,
} from '@/types/domain';
import {
  Badge,
  BotPausedIcon,
  BotRunningIcon,
  Button,
  Card,
  EmergencyShieldIcon,
  EmptyState,
  ListRow,
  NavigatingError,
  PriceFlash,
  RollingNumber,
  Skeleton,
  SkeletonCard,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  ZoneRecoveryIcon,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { useKstClock, useMarks } from '@/core/realtime/MarksContext';
import { subscribePositionSse, type SseConnectionState } from '@/core/realtime/sseManager';
import { ApiError } from '@/core/network/httpClient';
import {
  formatQty,
  formatSignedUsdt,
  formatSymbolDisplay,
  formatUsdt,
  toDec,
} from '@/core/math/decimal';
import { BotControlSheet } from './BotControlSheet';
import {
  IDLE_EMERGENCY_STATE,
  computeHomePnlMetrics,
  getEmergencyStatusCopy,
  getPnlColorClass,
  getReconciliationMismatches,
  isEmergencyCloseActive,
  normalizeEmergencyCloseState,
} from './homeMath';
import './home.css';

const DASHBOARD_POLL_MS = 5_000;
const EMERGENCY_POLL_MS = 750;
const EMERGENCY_ERROR_BACKOFF_MS = 1_000;
const MAX_EMERGENCY_TRANSIENT_ERRORS = 5;

export function HomePage() {
  const navigate = useNavigate();
  const { session, isAdmin, isGuest } = useAuth();
  const { exchange, mode, activeAccount, isScopeReady, api, openScopeSheet } = useScope();
  const { getMark, isMarkFresh } = useMarks();
  const kstClock = useKstClock();
  const { showToast } = useToast();

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [allocation, setAllocation] = useState<StrategyAllocationResponse | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciliationResponse | null>(null);
  const [emergencyState, setEmergencyState] = useState<EmergencyCloseState>(IDLE_EMERGENCY_STATE);
  const [sseState, setSseState] = useState<SseConnectionState>('idle');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [botSheetOpen, setBotSheetOpen] = useState(false);
  const [feeHelperOpen, setFeeHelperOpen] = useState(false);

  const reqSeqRef = useRef(0);
  const emergencyErrorsRef = useRef(0);
  const feeHelperRef = useRef<HTMLDivElement | null>(null);
  const feeHelperId = useId();
  const accountId = activeAccount?.id ?? null;

  const fetchDashboardBundle = useCallback(
    async (options: { showSpinner?: boolean } = {}) => {
      if (!isScopeReady || !accountId) return;
      const seq = ++reqSeqRef.current;
      if (options.showSpinner) {
        setIsLoading(true);
      }

      const encodedId = encodeURIComponent(accountId);
      const encodedMode = encodeURIComponent(mode);

      const [dashRes, allocRes, reconRes, emergencyRes] = await Promise.allSettled([
        api.get<DashboardResponse>(
          `/api/accounts/${encodedId}/dashboard?mode=${encodedMode}&symbol=BTCUSDT`,
        ),
        api.get<StrategyAllocationResponse>(
          `/api/accounts/${encodedId}/strategy-allocations?mode=${encodedMode}`,
        ),
        api.get<ReconciliationResponse>(
          `/api/accounts/${encodedId}/reconciliation?mode=${encodedMode}`,
        ),
        api.get<Partial<EmergencyCloseState>>(
          `/api/accounts/${encodedId}/bot/emergency-close?mode=${encodedMode}`,
        ),
      ]);

      if (seq !== reqSeqRef.current) return;

      if (dashRes.status === 'fulfilled') {
        setDashboard(dashRes.value);
        setLoadError(null);
      } else {
        const err = dashRes.reason;
        const msg =
          err instanceof ApiError ? err.detail : '운용 현황 데이터를 불러오지 못했어요.';
        setLoadError(msg);
      }

      if (allocRes.status === 'fulfilled') {
        setAllocation(allocRes.value);
      }

      if (reconRes.status === 'fulfilled') {
        setReconciliation(reconRes.value);
      }

      if (emergencyRes.status === 'fulfilled') {
        const normalized = normalizeEmergencyCloseState(emergencyRes.value);
        setEmergencyState((prev) => {
          // Do not overwrite an in-flight local requesting state with stale idle
          if (prev.phase === 'requesting' && normalized.phase === 'idle') {
            return prev;
          }
          return normalized;
        });
      }

      setIsLoading(false);
    },
    [isScopeReady, accountId, mode, api],
  );

  // Reset state on scope / account change and load immediately + poll every 5s
  useEffect(() => {
    reqSeqRef.current += 1;
    setDashboard(null);
    setAllocation(null);
    setReconciliation(null);
    setEmergencyState(IDLE_EMERGENCY_STATE);
    setLoadError(null);
    setBotSheetOpen(false);
    setFeeHelperOpen(false);
    emergencyErrorsRef.current = 0;

    if (!isScopeReady || !accountId) {
      setIsLoading(false);
      return;
    }

    void fetchDashboardBundle({ showSpinner: true });
    const intervalId = window.setInterval(() => {
      void fetchDashboardBundle();
    }, DASHBOARD_POLL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isScopeReady, accountId, exchange, mode, fetchDashboardBundle]);

  useEffect(() => {
    if (!feeHelperOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (feeHelperRef.current && !feeHelperRef.current.contains(event.target as Node)) {
        setFeeHelperOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFeeHelperOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [feeHelperOpen]);

  // Admin-only Position SSE subscription (Guest receives 'disabled' with 0 network calls)
  useEffect(() => {
    if (!isScopeReady || !accountId) {
      setSseState('idle');
      return;
    }

    return subscribePositionSse({
      role: session?.role ?? null,
      accountId,
      exchange,
      mode,
      onEvent: () => {
        void fetchDashboardBundle();
      },
      onStateChange: (nextState) => {
        setSseState(nextState);
      },
    });
  }, [isScopeReady, accountId, session?.role, exchange, mode, fetchDashboardBundle]);

  // Emergency close 5-stage polling (`cg`): ALWAYS polls GET /bot/emergency-close
  // 750ms while pending/unknown, backing off to 1000ms on transient error
  useEffect(() => {
    if (!accountId || !isAdmin) return;
    const shouldPoll =
      emergencyState.phase !== 'requesting' &&
      (emergencyState.pending ||
        emergencyState.phase === 'pending' ||
        emergencyState.phase === 'unknown');

    if (!shouldPoll) {
      emergencyErrorsRef.current = 0;
      return;
    }

    let cancelled = false;
    const delay =
      emergencyErrorsRef.current > 0 ? EMERGENCY_ERROR_BACKOFF_MS : EMERGENCY_POLL_MS;

    const timerId = window.setTimeout(async () => {
      try {
        const res = await api.get<Partial<EmergencyCloseState>>(
          `/api/accounts/${encodeURIComponent(accountId)}/bot/emergency-close?mode=${encodeURIComponent(mode)}`,
        );
        if (cancelled) return;
        emergencyErrorsRef.current = 0;
        const next = normalizeEmergencyCloseState(res);
        setEmergencyState(next);

        if (next.phase === 'completed' || (next.engaged && next.completed_at && !next.pending)) {
          showToast({
            message: '전량 청산이 완료되고 봇이 일시정지되었어요.',
            tone: 'success',
          });
          void fetchDashboardBundle();
        }
      } catch (err) {
        if (cancelled) return;
        emergencyErrorsRef.current += 1;
        if (emergencyErrorsRef.current >= MAX_EMERGENCY_TRANSIENT_ERRORS) {
          const message =
            err instanceof ApiError
              ? err.detail
              : '긴급청산 상태를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.';
          setEmergencyState({
            phase: 'error',
            pending: false,
            engaged: false,
            completed_at: null,
            detail: null,
            error: message,
          });
          showToast({ message, tone: 'danger' });
        } else {
          setEmergencyState((prev) => ({
            ...prev,
            phase: 'unknown',
            pending: true,
            detail: '응답이 지연되어 긴급청산 상태를 다시 확인하고 있어요.',
          }));
        }
      }
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [accountId, isAdmin, emergencyState, api, mode, showToast, fetchDashboardBundle]);

  const pnlMetrics = useMemo(() => {
    if (!dashboard) return null;
    // Reference kstClock so 1s clock updates also re-evaluate 5s live mark freshness
    void kstClock;
    return computeHomePnlMetrics(dashboard, getMark, isMarkFresh, Date.now());
  }, [dashboard, getMark, isMarkFresh, kstClock]);

  const mismatchSymbols = useMemo(
    () => getReconciliationMismatches(reconciliation),
    [reconciliation],
  );

  const renderHomeSkeleton = (label: string) => (
    <div className="zr-home">
      <SkeletonStatus label={label}>
        <Skeleton height={72} radius="lg" />
        <div className="zr-home-grid">
          <div className="zr-home-col">
            <SkeletonCard>
              <div className="zr-row-between">
                <Skeleton width={140} height={16} />
                <Skeleton width={48} height={16} />
              </div>
              <Skeleton width={210} height={36} radius="sm" />
              <div className="zr-home-metrics">
                <div className="zr-home-metric">
                  <Skeleton width={56} height={12} />
                  <Skeleton width="85%" height={16} />
                </div>
                <div className="zr-home-metric">
                  <Skeleton width={56} height={12} />
                  <Skeleton width="85%" height={16} />
                </div>
                <div className="zr-home-metric">
                  <Skeleton width={56} height={12} />
                  <Skeleton width="85%" height={16} />
                </div>
              </div>
            </SkeletonCard>
          </div>
          <div className="zr-home-col">
            <SkeletonCard>
              <div className="zr-home-section-header">
                <Skeleton width={88} height={20} />
                <Skeleton width={28} height={22} radius="xs" />
              </div>
              <SkeletonListRows count={3} avatarSize={36} compact />
            </SkeletonCard>
          </div>
        </div>
      </SkeletonStatus>
    </div>
  );

  // Loading accounts before scope is ready
  if (!isScopeReady) {
    return renderHomeSkeleton('계좌 정보를 불러오고 있어요');
  }

  // Lifecycle Empty State 1: No connected account in current exchange:mode scope
  if (!activeAccount) {
    return (
      <div className="zr-home">
        <Card variant="elevated">
          <EmptyState
            icon={<Wallet size={24} aria-hidden="true" />}
            title={
              mode === 'live'
                ? '연결된 실전 계정이 없어요'
                : '연결된 거래소 계정이 없어요'
            }
            description={
              isAdmin
                ? mode === 'live'
                  ? '실전 LIVE 거래소 계정을 연결하면 자동 매매 현황을 바로 관리할 수 있어요.'
                  : '거래소 계정을 연결하면 실시간 손익과 보유 포지션을 한눈에 볼 수 있어요.'
                : '연결된 거래소 계정이 없어요. 상단에서 다른 계정을 선택해 보세요.'
            }
            actionLabel={isAdmin ? '거래소 계정 연결하기' : '계좌 범위 선택하기'}
            actionVariant={isAdmin ? 'primary' : 'secondary'}
            onAction={
              isAdmin ? () => navigate('/settings/accounts/new') : openScopeSheet
            }
          />
        </Card>
      </div>
    );
  }

  // Fatal initial load error when no cached dashboard is available
  if (loadError && !dashboard) {
    return (
      <div className="zr-home">
        <NavigatingError
          situation="운용 현황을 불러오지 못했어요."
          guidance="네트워크 상태를 확인한 뒤 아래 버튼을 눌러 다시 불러와 주세요."
          actionLabel="다시 불러오기"
          onAction={() => {
            void fetchDashboardBundle({ showSpinner: true });
          }}
        />
      </div>
    );
  }

  // Initial shimmer skeleton before first dashboard arrives
  if (isLoading && !dashboard) {
    return renderHomeSkeleton('운용 현황을 불러오고 있어요');
  }

  const emergencyActive = isEmergencyCloseActive(emergencyState);
  const streamDisconnected =
    dashboard?.stream_status?.position_stream_connected === false ||
    (isAdmin && sseState === 'stale');
  const hasWarningBanner = !emergencyActive && (mismatchSymbols.length > 0 || streamDisconnected);

  const isBotRunning = Boolean(dashboard?.bot_running && !dashboard?.bot_paused_by_user);
  const activePositions = pnlMetrics?.positions ?? [];
  const enabledZoneCount =
    allocation?.zone?.filter((z) => z.enabled).length ?? activePositions.length;
  const enabledTrendCount = allocation?.trend?.filter((t) => t.enabled).length ?? 0;
  const activeSymbolCount = Math.max(
    enabledZoneCount + enabledTrendCount,
    activePositions.length,
  );

  const strategyNotConfigured = Boolean(allocation && !allocation.configured);
  const hasEmptyStatePrimaryCta =
    isAdmin && (strategyNotConfigured || activePositions.length === 0);

  const emergencyCopy = getEmergencyStatusCopy(emergencyState);
  const totalNetPnl = pnlMetrics?.totalNetPnl ?? toDec(dashboard?.pnl_summary?.total_net_pnl ?? 0);
  const netRealizedPnl =
    pnlMetrics?.netRealizedPnl ?? toDec(dashboard?.pnl_summary?.net_realized_pnl ?? 0);
  const openUnrealizedPnl =
    pnlMetrics?.openUnrealizedPnl ?? toDec(dashboard?.pnl_summary?.open_unrealized_pnl ?? 0);

  return (
    <div className="zr-home">
      {/* 1. Exception-First Status Banner (Priority: Emergency > Mismatch/Stream > Calm) */}
      {emergencyActive ? (
        <section
          role="alert"
          aria-label="긴급 청산 상태"
          data-tour-id="home-status-banner"
          className="zr-home-banner zr-home-banner--danger"
        >
          <div className="zr-home-banner-top">
            <div className="zr-home-banner-main">
              <EmergencyShieldIcon
                size={22}
                className="ds-fg-danger zr-home-banner-icon"
              />
              <div className="zr-stack-sm" style={{ flex: 1 }}>
                <p className="ds-type-body1 ds-fg-danger" style={{ fontWeight: 600 }}>
                  {emergencyCopy.title}
                </p>
                {emergencyCopy.description && (
                  <p className="ds-type-caption1 ds-fg-secondary">
                    {emergencyCopy.description}
                  </p>
                )}
              </div>
            </div>
            {isAdmin && (
              <div className="zr-home-banner-action">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setBotSheetOpen(true)}
                >
                  봇 제어
                </Button>
              </div>
            )}
          </div>
        </section>
      ) : hasWarningBanner ? (
        <section
          role="alert"
          aria-label="원장 및 스트림 상태 경고"
          data-tour-id="home-status-banner"
          className="zr-home-banner zr-home-banner--warning"
        >
          <div className="zr-home-banner-top">
            <div className="zr-home-banner-main">
              <AlertTriangle
                size={20}
                className="ds-fg-warning zr-home-banner-icon"
                aria-hidden="true"
              />
              <div className="zr-stack-sm" style={{ flex: 1 }}>
                <p className="ds-type-body1 ds-fg-warning" style={{ fontWeight: 600 }}>
                  {mismatchSymbols.length > 0
                    ? '거래소 원장과 차이가 감지되었어요'
                    : '실시간 포지션 스트림 연결이 잠시 끊겼어요'}
                </p>
                <p className="ds-type-caption1 ds-fg-secondary">
                  {mismatchSymbols.length > 0
                    ? `${mismatchSymbols.map(formatSymbolDisplay).join(', ')} 포지션 또는 주문을 확인해 주세요.`
                    : '5초 주기로 현황을 불러오고 있어요. 연결 상태를 점검해 보세요.'}
                </p>
              </div>
            </div>
            <div className="zr-home-banner-action zr-row">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/activity/health')}
              >
                원장 대조 확인 ›
              </Button>
              {isAdmin && (
                <Button
                  variant={hasEmptyStatePrimaryCta ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => setBotSheetOpen(true)}
                >
                  봇 제어
                </Button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="봇 운용 상태"
          data-tour-id="home-status-banner"
          className="zr-home-banner zr-home-banner--calm"
        >
          <div className="zr-home-banner-top">
            <div className="zr-home-banner-main">
              <span className="zr-home-banner-dot-wrap" aria-hidden="true">
                {isBotRunning ? (
                  <BotRunningIcon size={20} className="ds-fg-success" />
                ) : (
                  <BotPausedIcon size={20} className="ds-fg-tertiary" />
                )}
              </span>
              <div className="zr-stack-sm" style={{ flex: 1 }}>
                <p className="ds-type-body2 ds-fg-primary" style={{ fontWeight: 600 }}>
                  {isBotRunning ? '자동 매매 실행 중' : '일시정지됨'}
                </p>
                <div className="zr-home-banner-meta">
                  <span className="ds-tabular-nums">활성 {activeSymbolCount}종목</span>
                  <span className="zr-home-banner-clock ds-tabular-nums">
                    <Clock size={14} aria-hidden="true" />
                    <span>{kstClock} KST</span>
                  </span>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="zr-home-banner-action">
                <Button
                  variant={hasEmptyStatePrimaryCta ? 'secondary' : 'primary'}
                  size="sm"
                  leftIcon={<SlidersHorizontal size={16} aria-hidden="true" />}
                  onClick={() => setBotSheetOpen(true)}
                >
                  봇 제어
                </Button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2~4. Responsive 2-column grid on desktop (>=768px): Hero PnL left, Positions right */}
      <div className="zr-home-grid">
        {/* 2. Total Net PnL Hero Card */}
        {dashboard && (
          <div className="zr-home-col">
            <Card variant="elevated" data-tour-id="home-pnl-card">
              <div className="zr-home-hero-header">
                <div className="zr-home-hero-title-group">
                  <span className="ds-type-body2 ds-fg-secondary" style={{ fontWeight: 500 }}>
                    총 손익 (수수료·평가 반영)
                  </span>
                  {pnlMetrics?.usedDefaultFeeRate && (
                    <div className="zr-home-fee-helper" ref={feeHelperRef}>
                      <button
                        type="button"
                        className="zr-home-fee-helper-btn"
                        aria-label="수수료 추정 안내"
                        aria-expanded={feeHelperOpen}
                        aria-controls={feeHelperId}
                        onClick={() => setFeeHelperOpen((prev) => !prev)}
                      >
                        <Info size={15} aria-hidden="true" />
                      </button>
                      {feeHelperOpen && (
                        <div id={feeHelperId} role="tooltip" className="zr-home-fee-bubble">
                          <span className="zr-home-fee-bubble-caret" aria-hidden="true" />
                          <span>기본 수수료율로 추정</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="zr-home-hero-link"
                  onClick={() => navigate('/activity')}
                >
                  <span>상세</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>

              <div className="zr-home-hero-value">
                <RollingNumber
                  value={formatSignedUsdt(totalNetPnl, 2)}
                  resetKey={`${exchange}:${mode}:${activeAccount?.id ?? 'none'}`}
                  className={`ds-type-display ${getPnlColorClass(totalNetPnl)}`}
                  data-testid="home-total-net-pnl"
                />
              </div>

              <div className="zr-home-metrics">
                <div className="zr-home-metric">
                  <span className="zr-home-metric-label">가용 잔고</span>
                  <span className="zr-home-metric-value ds-tabular-nums">
                    {formatUsdt(dashboard.balance_usdt, 2)}
                  </span>
                </div>
                <div className="zr-home-metric">
                  <span className="zr-home-metric-label">실현 순손익</span>
                  <span
                    className={`zr-home-metric-value ds-tabular-nums ${getPnlColorClass(netRealizedPnl)}`}
                  >
                    {formatSignedUsdt(netRealizedPnl, 2)}
                  </span>
                </div>
                <div className="zr-home-metric">
                  <span className="zr-home-metric-label">미실현 손익</span>
                  <span
                    className={`zr-home-metric-value ds-tabular-nums ${getPnlColorClass(openUnrealizedPnl)}`}
                  >
                    {formatSignedUsdt(openUnrealizedPnl, 2)}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        )}

        <div className="zr-home-col">
          {/* 3. Strategy Not Configured Lifecycle Empty State */}
          {strategyNotConfigured && (
            <Card variant="elevated">
              <EmptyState
                icon={<ZoneRecoveryIcon size={24} />}
                title="전략 배분이 아직 설정되지 않았어요"
                description={
                  isAdmin
                    ? '운용 자본과 종목별 유닛을 배분하면 자동 매매를 시작할 수 있어요.'
                    : '관리자가 전략 배분을 설정하면 자동 매매 현황이 여기에 표시돼요.'
                }
                actionLabel={isAdmin ? '전략 배분 설정하기' : undefined}
                actionVariant="primary"
                onAction={isAdmin ? () => navigate('/settings/strategy') : undefined}
              />
            </Card>
          )}

          {/* 4. Active Positions Section or 0-Position Lifecycle Empty State */}
          <section aria-label="보유 포지션" data-tour-id="home-positions-section">
            {activePositions.length > 0 ? (
              <Card variant="elevated">
                <div className="zr-home-section-header">
                  <h2 className="zr-section-title">보유 포지션</h2>
                  <Badge tone="neutral" size="sm" className="ds-tabular-nums">
                    {activePositions.length}
                  </Badge>
                </div>
                <div className="zr-home-positions-list">
                  {activePositions.map((item) => {
                    const qtyParts: string[] = [];
                    if (item.longQty.gt(0)) qtyParts.push(`L ${formatQty(item.longQty)}`);
                    if (item.shortQty.gt(0)) qtyParts.push(`S ${formatQty(item.shortQty)}`);
                    const strategyLabel = item.strategy === 'trend' ? '추세' : '존리커버리';

                    return (
                      <div key={item.position.symbol} className="zr-home-position-item">
                        <ListRow
                          compact
                          showChevron
                          onClick={() => navigate(`/markets/${item.position.symbol}`)}
                          ariaLabel={`${formatSymbolDisplay(item.position.symbol)} 종목 상세 보기`}
                          left={<SymbolBadge symbol={item.position.symbol} size="md" />}
                          title={
                            <span className="zr-home-position-title">
                              <span>{formatSymbolDisplay(item.position.symbol)}</span>
                              <Badge tone={item.strategy === 'trend' ? 'brand' : 'neutral'} size="sm">
                                {strategyLabel}
                              </Badge>
                              {item.leverage !== null && (
                                <Badge tone="neutral" size="sm" className="ds-tabular-nums">
                                  {item.leverage}x
                                </Badge>
                              )}
                            </span>
                          }
                          subtitle={
                            <span className="zr-meta-inline ds-tabular-nums">
                              {qtyParts.map((part) => (
                                <span key={part}>{part}</span>
                              ))}
                            </span>
                          }
                          right={
                            <div className="zr-home-position-pnl">
                              <PriceFlash
                                numericValue={item.netPnl.toString()}
                                resetKey={`${activeAccount?.id ?? 'none'}:${item.position.symbol}`}
                              >
                                <span
                                  className={`zr-home-position-pnl-val ds-tabular-nums ${getPnlColorClass(item.netPnl)}`}
                                >
                                  {formatSignedUsdt(item.netPnl, 2)}
                                </span>
                              </PriceFlash>
                            </div>
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : !strategyNotConfigured ? (
              <Card variant="elevated">
                <div className="zr-home-section-header">
                  <h2 className="zr-section-title">보유 포지션</h2>
                  <Badge tone="neutral" size="sm" className="ds-tabular-nums">
                    0
                  </Badge>
                </div>
                <EmptyState
                  icon={<Activity size={24} aria-hidden="true" />}
                  title={isGuest ? '현재 보유 중인 포지션이 없어요.' : '현재 보유 중인 포지션이 없어요'}
                  description={
                    isAdmin
                      ? '봇을 실행하면 설정된 전략에 따라 자동으로 포지션에 진입해요.'
                      : '봇이 새 포지션에 진입하면 이곳에 실시간으로 표시돼요.'
                  }
                  actionLabel={isAdmin ? '봇 제어 열기' : undefined}
                  actionVariant="primary"
                  onAction={isAdmin ? () => setBotSheetOpen(true) : undefined}
                />
              </Card>
            ) : null}
          </section>
        </div>
      </div>

      {/* Admin-only S1-2 Bot Control & Emergency Close Sheet */}
      {isAdmin && (
        <BotControlSheet
          open={botSheetOpen}
          onClose={() => setBotSheetOpen(false)}
          dashboard={dashboard}
          allocation={allocation}
          emergencyState={emergencyState}
          onEmergencyStateChange={setEmergencyState}
          onActionComplete={() => fetchDashboardBundle()}
        />
      )}
    </div>
  );
}
