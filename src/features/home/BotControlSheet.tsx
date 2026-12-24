import { useCallback, useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import type {
  DashboardResponse,
  EmergencyCloseState,
  StrategyAllocationResponse,
} from '@/types/domain';
import {
  Badge,
  BotPausedIcon,
  BotRunningIcon,
  BottomSheet,
  Button,
  Card,
  Dialog,
  EmergencyShieldIcon,
  TrendFollowingIcon,
  ZoneRecoveryIcon,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { ApiError, LiveWriteBlockedError } from '@/core/network/httpClient';
import { calcNextTrendCloseKst, formatSymbolDisplay } from '@/core/math/decimal';
import {
  formatCountdownMmSs,
  getEmergencyStatusCopy,
  isEmergencyCloseActive,
  normalizeEmergencyCloseState,
} from './homeMath';
import './home.css';

const TREND_POLL_MS = 5_000;

export interface BotControlSheetProps {
  open: boolean;
  onClose: () => void;
  dashboard: DashboardResponse | null;
  allocation: StrategyAllocationResponse | null;
  emergencyState: EmergencyCloseState;
  onEmergencyStateChange: (next: EmergencyCloseState) => void;
  onActionComplete: () => Promise<void> | void;
}

type PendingLiveStartTarget = 'zone' | 'trend' | null;

export function BotControlSheet({
  open,
  onClose,
  dashboard,
  allocation,
  emergencyState,
  onEmergencyStateChange,
  onActionComplete,
}: BotControlSheetProps) {
  const { isAdmin } = useAuth();
  const { activeAccount, mode, api } = useScope();
  const { showToast } = useToast();

  const [liveAllocation, setLiveAllocation] = useState<StrategyAllocationResponse | null>(
    allocation,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [zoneBusy, setZoneBusy] = useState(false);
  const [trendBusy, setTrendBusy] = useState(false);
  const [liveStartConfirmTarget, setLiveStartConfirmTarget] =
    useState<PendingLiveStartTarget>(null);
  const [emergencyConfirmOpen, setEmergencyConfirmOpen] = useState(false);

  // Keep local allocation synced with parent
  useEffect(() => {
    setLiveAllocation(allocation);
  }, [allocation]);

  const hasTrend = (liveAllocation?.trend?.length ?? 0) > 0;
  const accountId = activeAccount?.id ?? null;

  // Poll GET /strategy-allocations every 5s while sheet is open and trend symbols exist
  useEffect(() => {
    if (!open || !isAdmin || !accountId || !hasTrend) return;

    let cancelled = false;
    let timerId: number | null = null;

    const pollTrendAllocations = async () => {
      try {
        const next = await api.get<StrategyAllocationResponse>(
          `/api/accounts/${encodeURIComponent(accountId)}/strategy-allocations?mode=${encodeURIComponent(mode)}`,
        );
        if (!cancelled && next) {
          setLiveAllocation(next);
        }
      } catch {
        // Keep last known allocation on transient failure
      } finally {
        if (!cancelled) {
          timerId = window.setTimeout(() => {
            void pollTrendAllocations();
          }, TREND_POLL_MS);
        }
      }
    };

    timerId = window.setTimeout(() => {
      void pollTrendAllocations();
    }, TREND_POLL_MS);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [open, isAdmin, accountId, hasTrend, api, mode]);

  // 1s ticker for next trend candle close KST countdown
  useEffect(() => {
    if (!open || !hasTrend) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, hasTrend]);

  const splitStrategies = Boolean(dashboard?.split_strategies);
  const isZoneRunning = Boolean(
    dashboard?.bot_running && !dashboard?.bot_paused_by_user && !liveAllocation?.zone_paused,
  );
  const isTrendPaused = Boolean(liveAllocation?.trend_paused ?? true);
  const isTrendEmergency = Boolean(liveAllocation?.trend_emergency);
  const isEmergencyBusy =
    emergencyState.phase === 'requesting' ||
    emergencyState.phase === 'pending' ||
    emergencyState.pending;

  const executeZoneToggle = useCallback(
    async (action: 'start' | 'pause') => {
      if (!accountId || !isAdmin) return;
      setZoneBusy(true);
      try {
        const basePath = splitStrategies
          ? `/api/accounts/${encodeURIComponent(accountId)}/strategies/zone/${action}`
          : `/api/accounts/${encodeURIComponent(accountId)}/bot/${action}`;
        await api.post(`${basePath}?mode=${encodeURIComponent(mode)}`);
        showToast({
          message:
            action === 'start'
              ? '존 리커버리 봇을 시작했어요.'
              : '존 리커버리 봇을 일시정지했어요.',
          tone: 'success',
        });
        await onActionComplete();
      } catch (err) {
        const message =
          err instanceof ApiError || err instanceof LiveWriteBlockedError
            ? err.detail
            : '존 리커버리 봇 상태를 바꾸지 못했어요.';
        showToast({ message, tone: 'danger' });
      } finally {
        setZoneBusy(false);
      }
    },
    [accountId, isAdmin, splitStrategies, api, mode, showToast, onActionComplete],
  );

  const executeTrendToggle = useCallback(
    async (action: 'start' | 'pause') => {
      if (!accountId || !isAdmin) return;
      setTrendBusy(true);
      try {
        await api.post(
          `/api/accounts/${encodeURIComponent(accountId)}/strategies/trend/${action}?mode=${encodeURIComponent(mode)}`,
        );
        showToast({
          message:
            action === 'start' ? '추세추종 봇을 시작했어요.' : '추세추종 봇을 일시정지했어요.',
          tone: 'success',
        });
        await onActionComplete();
      } catch (err) {
        const message =
          err instanceof ApiError || err instanceof LiveWriteBlockedError
            ? err.detail
            : '추세추종 봇 상태를 바꾸지 못했어요.';
        showToast({ message, tone: 'danger' });
      } finally {
        setTrendBusy(false);
      }
    },
    [accountId, isAdmin, api, mode, showToast, onActionComplete],
  );

  const handleZoneButtonClick = () => {
    if (isZoneRunning) {
      void executeZoneToggle('pause');
      return;
    }
    if (mode === 'live') {
      setLiveStartConfirmTarget('zone');
      return;
    }
    void executeZoneToggle('start');
  };

  const handleTrendButtonClick = () => {
    if (!isTrendPaused) {
      void executeTrendToggle('pause');
      return;
    }
    if (mode === 'live') {
      setLiveStartConfirmTarget('trend');
      return;
    }
    void executeTrendToggle('start');
  };

  const handleConfirmLiveStart = () => {
    const target = liveStartConfirmTarget;
    setLiveStartConfirmTarget(null);
    if (target === 'zone') {
      void executeZoneToggle('start');
    } else if (target === 'trend') {
      void executeTrendToggle('start');
    }
  };

  const handleConfirmEmergencyClose = async () => {
    if (!accountId || !isAdmin) return;
    setEmergencyConfirmOpen(false);
    triggerFeedback('emergency');
    onEmergencyStateChange({
      phase: 'requesting',
      pending: false,
      engaged: false,
      completed_at: null,
      detail: '긴급청산 요청을 접수하고 있어요.',
      error: null,
    });

    const postPath = splitStrategies
      ? `/api/accounts/${encodeURIComponent(accountId)}/strategies/zone/emergency-close?mode=${encodeURIComponent(mode)}`
      : `/api/accounts/${encodeURIComponent(accountId)}/bot/emergency-close?mode=${encodeURIComponent(mode)}`;

    try {
      const response = await api.post<Partial<EmergencyCloseState>>(postPath);
      const next = normalizeEmergencyCloseState(response);
      onEmergencyStateChange(next);

      if (next.phase === 'completed' || (next.engaged && next.completed_at && !next.pending)) {
        triggerFeedback('fill');
        showToast({
          message: '전량 청산이 완료되고 봇이 일시정지되었어요.',
          tone: 'success',
          silent: true,
        });
        await onActionComplete();
      }
    } catch (err) {
      const message =
        err instanceof ApiError || err instanceof LiveWriteBlockedError
          ? err.detail
          : '긴급 전량 청산 요청을 처리하지 못했어요. 상태를 다시 확인해 주세요.';
      onEmergencyStateChange({
        phase: 'error',
        pending: false,
        engaged: false,
        completed_at: null,
        detail: null,
        error: message,
      });
      showToast({ message, tone: 'danger' });
    }
  };

  // Hard security boundary: Guest must never render BotControlSheet
  if (!isAdmin || !activeAccount) return null;

  const activeZoneSymbols = (liveAllocation?.zone ?? [])
    .filter((item) => item.enabled)
    .map((item) => item.symbol.replace(/USDT$/i, ''));

  const firstTrend = liveAllocation?.trend?.[0];
  const nextClose = calcNextTrendCloseKst(nowMs, firstTrend?.candle_hours ?? 1);
  const remainingCountdown = formatCountdownMmSs(nextClose.nextCloseMs - nowMs);
  const emergencyCopy = getEmergencyStatusCopy(emergencyState);
  const showEmergencyStatus = isEmergencyCloseActive(emergencyState);

  // Enforce max 1 Primary CTA inside BotControlSheet
  const zoneButtonVariant = isZoneRunning ? 'secondary' : 'primary';
  const trendButtonVariant = !isTrendPaused
    ? 'secondary'
    : isZoneRunning
      ? 'primary'
      : 'secondary';

  const hasNestedDialogOpen = liveStartConfirmTarget !== null || emergencyConfirmOpen;

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title="봇 제어"
        dismissible={!hasNestedDialogOpen}
      >
        <div className="zr-bot-sheet">
          {mode === 'live' && (
            <div className="zr-row">
              <Badge tone="danger" size="md">
                실전 LIVE
              </Badge>
              <span className="ds-type-caption1 ds-fg-secondary">
                실제 계좌 자금으로 주문이 실행되는 환경이에요.
              </span>
            </div>
          )}

          {/* Zone Recovery Bot Control */}
          <Card variant="subtle" padding="compact">
            <div className="zr-bot-card-header">
              <div className="zr-bot-card-title">
                <ZoneRecoveryIcon size={20} className="ds-fg-brand" />
                <span>존 리커버리 봇</span>
              </div>
              <Badge tone={isZoneRunning ? 'success' : 'neutral'} size="sm">
                {isZoneRunning ? '실행 중' : '일시정지'}
              </Badge>
            </div>

            <p className="ds-type-caption1 ds-fg-secondary ds-tabular-nums">
              {activeZoneSymbols.length > 0
                ? `활성 ${activeZoneSymbols.length}종목 (${activeZoneSymbols.join(', ')})`
                : '활성화된 존 리커버리 종목이 없어요.'}
            </p>

            <Button
              variant={zoneButtonVariant}
              size="md"
              fullWidth
              loading={zoneBusy}
              disabled={isEmergencyBusy}
              leftIcon={
                isZoneRunning ? (
                  <BotPausedIcon size={18} />
                ) : (
                  <BotRunningIcon size={18} />
                )
              }
              onClick={handleZoneButtonClick}
            >
              {isZoneRunning ? '존 봇 일시정지하기' : '존 봇 시작하기'}
            </Button>
          </Card>

          {/* Conditional Trend Bot Control (only when allocation.trend.length > 0) */}
          {hasTrend && liveAllocation && (
            <Card variant="subtle" padding="compact">
              <div className="zr-bot-card-header">
                <div className="zr-bot-card-title">
                  <TrendFollowingIcon size={20} className="ds-fg-brand" />
                  <span>추세추종 봇</span>
                </div>
                <Badge
                  tone={isTrendEmergency ? 'danger' : isTrendPaused ? 'neutral' : 'success'}
                  size="sm"
                >
                  {isTrendEmergency ? '긴급 청산 확인 중' : isTrendPaused ? '일시정지' : '실행 중'}
                </Badge>
              </div>

              <div className="zr-bot-trend-countdown">
                <span className="zr-row ds-type-caption1 ds-fg-secondary">
                  <Clock size={16} aria-hidden="true" />
                  <span>
                    {isTrendPaused
                      ? '시작 후 다음 마감봉부터 판정'
                      : `다음 마감 ${nextClose.formattedKst}`}
                  </span>
                </span>
                <span className="ds-type-caption1 ds-fg-primary ds-tabular-nums" style={{ fontWeight: 600 }}>
                  {isTrendPaused
                    ? `${nextClose.formattedKst} (${remainingCountdown})`
                    : remainingCountdown}
                </span>
              </div>

              <div className="zr-bot-trend-list">
                {liveAllocation.trend.map((item) => (
                  <div key={item.symbol} className="zr-bot-trend-row">
                    <span className="ds-fg-primary" style={{ fontWeight: 600 }}>
                      {formatSymbolDisplay(item.symbol)}
                    </span>
                    <span className="ds-fg-secondary ds-tabular-nums">
                      1회 {item.order_units ?? item.allocated_units}유닛
                      {item.expected_units != null && item.adjusted
                        ? ` (예상 ${item.expected_units}U, 최소 주문 보정)`
                        : item.expected_units != null
                          ? ` (예상 ${item.expected_units}U)`
                          : item.adjusted
                            ? ' (최소 주문 보정)'
                            : ''}
                    </span>
                  </div>
                ))}
              </div>

              <Button
                variant={trendButtonVariant}
                size="md"
                fullWidth
                loading={trendBusy}
                disabled={isEmergencyBusy || isTrendEmergency}
                leftIcon={
                  !isTrendPaused ? (
                    <BotPausedIcon size={18} />
                  ) : (
                    <BotRunningIcon size={18} />
                  )
                }
                onClick={handleTrendButtonClick}
              >
                {!isTrendPaused ? '추세 봇 일시정지하기' : '추세 봇 시작하기'}
              </Button>
            </Card>
          )}

          {/* Destructive Emergency Close Section */}
          <div className="zr-bot-danger-zone">
            <div className="zr-stack-sm">
              <div className="zr-row">
                <EmergencyShieldIcon size={20} className="ds-fg-danger" />
                <span className="ds-type-t4 ds-fg-danger">위험 작업</span>
              </div>
              <p className="ds-type-caption1 ds-fg-secondary">
                봇을 즉시 일시정지하고 현재 계좌의 보유 포지션을 시장가로 전량 청산해요.
              </p>
            </div>

            {showEmergencyStatus && (
              <div role="status" className="zr-bot-emergency-status">
                <p className="ds-type-body2 ds-fg-danger" style={{ fontWeight: 600 }}>
                  {emergencyCopy.title}
                </p>
                {emergencyCopy.description && (
                  <p className="ds-type-caption1 ds-fg-secondary">{emergencyCopy.description}</p>
                )}
              </div>
            )}

            <Button
              variant="danger"
              size="md"
              fullWidth
              loading={isEmergencyBusy}
              onClick={() => setEmergencyConfirmOpen(true)}
            >
              긴급 전량 청산하기
            </Button>
          </div>
        </div>
      </BottomSheet>

      {/* LIVE Mode Start Confirmation Dialog */}
      <Dialog
        open={liveStartConfirmTarget !== null}
        onClose={() => setLiveStartConfirmTarget(null)}
        title={
          liveStartConfirmTarget === 'trend'
            ? '실전(LIVE) 추세추종 봇을 시작할까요?'
            : '실전(LIVE) 존 리커버리 봇을 시작할까요?'
        }
        description="실전 LIVE 모드에서는 실제 계좌 자금으로 자동 매매 주문이 실행돼요. 잔고와 전략 배분을 확인한 뒤 시작해 주세요."
        confirmLabel="실전 봇 시작하기"
        cancelLabel="취소"
        onConfirm={handleConfirmLiveStart}
      />

      {/* Destructive Emergency Close Confirmation Dialog (role="alertdialog") */}
      <Dialog
        open={emergencyConfirmOpen}
        onClose={() => setEmergencyConfirmOpen(false)}
        destructive
        title="보유 포지션을 전량 청산할까요?"
        description={
          mode === 'live'
            ? '실전 LIVE 계좌의 모든 보유 포지션이 시장가로 즉시 청산되고 봇이 일시정지돼요. 실행 후에는 되돌릴 수 없어요.'
            : '현재 계좌의 모든 보유 포지션이 시장가로 즉시 청산되고 봇이 일시정지돼요. 실행 후에는 되돌릴 수 없어요.'
        }
        confirmLabel="긴급 전량 청산 실행"
        cancelLabel="취소"
        onConfirm={() => {
          void handleConfirmEmergencyClose();
        }}
      />
    </>
  );
}
