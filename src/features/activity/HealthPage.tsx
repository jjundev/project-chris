import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  NavigatingError,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  Tab,
  TopBar,
  type BadgeTone,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatKstTime,
  formatPrice,
  formatSymbolDisplay,
  formatUsdt,
} from '@/core/math/decimal';
import type {
  DashboardResponse,
  HistoryRecoveryResponse,
  OrderRecoveryResponse,
  ReconciliationItem,
  ReconciliationResponse,
  StreamStatus,
} from '@/types/domain';
import {
  getReconciliationReasonLabel,
  getRecoveryDetailLabel,
  getRecoveryRunStatusMeta,
} from './activityUtils';
import './activity.css';

type HealthTab = 'reconciliation' | 'recovery';

const HEALTH_TABS: Array<{ value: HealthTab; label: string }> = [
  { value: 'reconciliation', label: '원장 대조' },
  { value: 'recovery', label: '복구 감사' },
];

const MISMATCH_REASONS = new Set([
  'position_mismatch',
  'position_qty_mismatch',
  'position_side_mismatch',
  'open_order_mismatch',
  'missing_local_position',
  'missing_exchange_position',
]);

function isItemMismatch(item: ReconciliationItem): boolean {
  if (item.status === 'mismatch') return true;
  const reasons = item.details?.reasons ?? [];
  return reasons.some((r) => MISMATCH_REASONS.has(r));
}

function getStreamBadge(connected: boolean | null | undefined): { label: string; tone: BadgeTone } {
  if (connected === true) return { label: '정상', tone: 'success' };
  if (connected === false) return { label: '끊김', tone: 'danger' };
  return { label: '미확인', tone: 'neutral' };
}

function getHistoryVerifiedBadge(verified: boolean | null | undefined): {
  label: string;
  tone: BadgeTone;
} {
  if (verified === true) return { label: '검증 완료', tone: 'success' };
  if (verified === false) return { label: '미검증', tone: 'warning' };
  return { label: '미확인', tone: 'neutral' };
}

export function HealthPage() {
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [tab, setTab] = useState<HealthTab>('reconciliation');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciliationResponse | null>(null);
  const [historyRecovery, setHistoryRecovery] = useState<HistoryRecoveryResponse | null>(null);
  const [orderRecovery, setOrderRecovery] = useState<OrderRecoveryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setDashboard(null);
      setStreamStatus(null);
      setReconciliation(null);
      setHistoryRecovery(null);
      setOrderRecovery(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        const [dashRes, streamRes, reconRes, histRecRes, ordRecRes] = await Promise.all([
          api.get<DashboardResponse>(
            `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
          ),
          api
            .get<StreamStatus>(`/api/accounts/${activeAccount.id}/stream-status?mode=${mode}`)
            .catch(() => null),
          api.get<ReconciliationResponse>(
            `/api/accounts/${activeAccount.id}/reconciliation?mode=${mode}`,
          ),
          api.get<HistoryRecoveryResponse>(
            `/api/accounts/${activeAccount.id}/history-recovery?mode=${mode}`,
          ),
          api.get<OrderRecoveryResponse>(
            `/api/accounts/${activeAccount.id}/order-recovery?mode=${mode}`,
          ),
        ]);
        if (seq !== reqSeqRef.current) return;
        setDashboard(dashRes);
        setStreamStatus(dashRes.stream_status ?? streamRes);
        setReconciliation(reconRes);
        setHistoryRecovery(histRecRes);
        setOrderRecovery(ordRecRes);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '시스템 상태를 불러오지 못했어요.');
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    };

    void run();
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const engineRunning = Boolean(dashboard?.bot_running && !dashboard?.bot_paused_by_user);
  const streamMeta = getStreamBadge(streamStatus?.position_stream_connected);
  const historyMeta = getHistoryVerifiedBadge(streamStatus?.history_verified);

  const reconItems = reconciliation?.items ?? [];
  const balanceSnap = reconciliation?.balance_snapshot;
  const runs = historyRecovery?.runs ?? [];
  const gaps = historyRecovery?.unresolved_gaps ?? [];
  const recoveryOrders = orderRecovery?.orders ?? [];

  return (
    <div className="act-page">
      <TopBar
        title="시스템 건전성·원장 대조"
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
          icon={<ShieldCheck size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 원장 대조와 스트림 건전성을 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="시스템 건전성 정보를 불러오지 못했어요."
          guidance="잠시 후 새로고침 버튼을 눌러 다시 확인해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          <div
            className="act-status-grid"
            aria-label="핵심 시스템 상태"
            data-tour-id="health-status-grid"
          >
            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">엔진</span>
              <div className="zr-row-between">
                <Badge tone={engineRunning ? 'success' : 'neutral'} size="md">
                  {engineRunning ? '운용 중' : '대기 중'}
                </Badge>
                <span className="ds-type-caption2 ds-fg-tertiary">
                  {dashboard?.bot_paused_by_user ? '일시정지됨' : engineRunning ? 'RUNNING' : 'STANDBY'}
                </span>
              </div>
            </Card>

            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">포지션 스트림</span>
              <div className="zr-row-between">
                <Badge tone={streamMeta.tone} size="md">
                  {streamMeta.label}
                </Badge>
                {streamStatus?.last_event_at && (
                  <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                    {formatKstTime(streamStatus.last_event_at, 'clock')}
                  </span>
                )}
              </div>
            </Card>

            <Card variant="elevated" padding="compact" className="act-kpi-card">
              <span className="act-kpi-label">거래 이력 검증</span>
              <div className="zr-row-between">
                <Badge tone={historyMeta.tone} size="md">
                  {historyMeta.label}
                </Badge>
              </div>
            </Card>
          </div>

          <div data-tour-id="health-tabs">
            <Tab
              ariaLabel="시스템 점검 메뉴"
              items={HEALTH_TABS}
              value={tab}
              onChange={setTab}
              accent="brand"
            />
          </div>

          {loading && !reconciliation && (
            <SkeletonStatus label="원장 대조 결과를 불러오고 있어요">
              <SkeletonListRows count={4} avatarSize={28} />
            </SkeletonStatus>
          )}

          {tab === 'reconciliation' && (
            <div className="zr-stack-md">
              {balanceSnap?.available_usd && (
                <Card variant="subtle" padding="compact">
                  <div className="zr-row-between">
                    <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                      <span className="ds-type-caption1 ds-fg-secondary">거래소 잔고 스냅샷</span>
                      <span className="ds-type-t4 ds-tabular-nums">
                        {formatUsdt(balanceSnap.available_usd, 2)}
                      </span>
                    </div>
                    {balanceSnap.margin_mode && (
                      <Badge tone="neutral">{balanceSnap.margin_mode}</Badge>
                    )}
                  </div>
                </Card>
              )}

              {reconItems.length === 0 && !loading && !error ? (
                <EmptyState
                  icon={<CheckCircle2 size={24} />}
                  title="대조된 종목이 없어요"
                  description="봇이 종목을 관찰하기 시작하면 거래소 원장 대조 결과가 표시돼요."
                />
              ) : (
                <div className="act-ledger-list" data-tour-id="health-recon-list">
                  {reconItems.map((item) => {
                    const mismatch = isItemMismatch(item);
                    const reasons = item.details?.reasons ?? [];
                    const visibleReasons = reasons.slice(0, 2);
                    const overflowCount = Math.max(0, reasons.length - 2);
                    // Bug #1 Fix: strictly read `details?.position_snapshot?.positions` and each leg's `side`
                    const positions = item.details?.position_snapshot?.positions ?? [];

                    return (
                      <Card key={item.symbol} variant="elevated" padding="compact">
                        <div className="zr-row-between">
                          <div className="zr-row">
                            <SymbolBadge symbol={item.symbol} size="sm" />
                            <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                              <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                                {formatSymbolDisplay(item.symbol)}
                              </span>
                              <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                                {formatKstTime(item.updated_at, 'full')}
                              </span>
                            </div>
                          </div>
                          <Badge tone={mismatch ? 'danger' : 'success'} size="md">
                            {mismatch ? '차이 감지' : '일치'}
                          </Badge>
                        </div>

                        <div className="act-reason-row" aria-label="점검 사유">
                          {visibleReasons.length === 0 ? (
                            <span className="ds-type-caption1 ds-fg-secondary">완전 일치</span>
                          ) : (
                            <>
                              {visibleReasons.map((code) => (
                                <Badge key={code} tone={mismatch ? 'danger' : 'warning'}>
                                  {getReconciliationReasonLabel(code)}
                                </Badge>
                              ))}
                              {overflowCount > 0 && (
                                <Badge tone="neutral">+{overflowCount}</Badge>
                              )}
                            </>
                          )}
                        </div>

                        <div className="act-leg-list" aria-label="포지션 스냅샷">
                          {positions.length === 0 ? (
                            <span className="ds-type-caption1 ds-fg-tertiary">보유 없음</span>
                          ) : (
                            positions.map((pos, idx) => (
                              <div key={`${item.symbol}-${pos.side}-${idx}`} className="act-leg-row">
                                <div className="zr-row">
                                  <Badge tone={pos.side === 'LONG' ? 'success' : 'danger'}>
                                    {pos.side}
                                  </Badge>
                                  <span
                                    className="ds-type-caption1 ds-tabular-nums"
                                    style={{ fontWeight: 600 }}
                                  >
                                    {pos.side} {pos.quantity}
                                  </span>
                                </div>
                                {pos.entry_price && (
                                  <span className="ds-type-caption2 ds-fg-secondary ds-tabular-nums">
                                    진입가 {formatPrice(item.symbol, pos.entry_price)}
                                  </span>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'recovery' && (
            <div className="zr-stack-lg">
              <section className="zr-stack-sm" aria-label="미해결 데이터 갭">
                <h2 className="zr-section-title">미해결 갭 ({gaps.length})</h2>
                {gaps.length === 0 ? (
                  <Card variant="subtle" padding="compact">
                    <div className="zr-row">
                      <CheckCircle2 size={18} className="ds-fg-success" aria-hidden="true" />
                      <span className="ds-type-body2 ds-fg-secondary">
                        미해결 데이터 갭이 없어요.
                      </span>
                    </div>
                  </Card>
                ) : (
                  <div className="act-ledger-list">
                    {gaps.map((gap) => (
                      <div key={gap.id} className="act-banner act-banner--warning">
                        <div className="act-banner-body">
                          <AlertTriangle
                            size={18}
                            style={{ flexShrink: 0, marginTop: 2 }}
                            aria-hidden="true"
                          />
                          <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                            <p className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(gap.symbol)} (
                              {getRecoveryDetailLabel(gap.reason) ??
                                getReconciliationReasonLabel(gap.reason)}
                              )
                            </p>
                            <p className="ds-type-caption2 ds-tabular-nums">
                              {formatKstTime(gap.from_time, 'full')} ~{' '}
                              {formatKstTime(gap.to_time, 'full')}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="zr-stack-sm" aria-label="이력 복구 실행 기록">
                <h2 className="zr-section-title">이력 복구 실행 ({runs.length})</h2>
                {runs.length === 0 ? (
                  <EmptyState
                    icon={<ShieldCheck size={22} />}
                    title="이력 복구 기록이 없어요"
                    description="누락 체결 복구가 실행되면 이곳에 기록돼요."
                  />
                ) : (
                  <div className="act-ledger-list">
                    {runs.map((run) => {
                      const statusMeta = getRecoveryRunStatusMeta(run.status);
                      const detailLabel = getRecoveryDetailLabel(run.detail);
                      return (
                        <Card key={run.id} variant="elevated" padding="compact">
                          <div className="zr-row-between">
                            <div className="zr-row">
                              <SymbolBadge symbol={run.symbol} size="sm" />
                              <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                                <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                                  {formatSymbolDisplay(run.symbol)}
                                </span>
                                <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                                  {formatKstTime(run.started_at, 'full')}
                                </span>
                              </div>
                            </div>
                            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          </div>
                          <p className="ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                            복구 체결 {run.recovered_fills}건
                            {detailLabel ? ` (${detailLabel})` : ''}
                          </p>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="zr-stack-sm" aria-label="주문 복구 감사">
                <h2 className="zr-section-title">주문 복구 감사 ({recoveryOrders.length})</h2>
                {recoveryOrders.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 size={22} />}
                    title="주문 복구 이력이 없어요"
                    description="미확인 주문 재조회 내역이 생기면 이곳에 표시돼요."
                  />
                ) : (
                  <div className="act-ledger-list">
                    {recoveryOrders.map((ord) => (
                      <Card key={ord.id} variant="elevated" padding="compact">
                        <div className="zr-row-between">
                          <div className="zr-row">
                            <SymbolBadge symbol={ord.symbol} size="sm" />
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(ord.symbol)}
                            </span>
                          </div>
                          <Badge tone="neutral">{ord.observed_exchange_status ?? ord.status}</Badge>
                        </div>
                        <div className="act-meta-grid">
                          <div className="act-meta-item">
                            <span className="act-meta-label">주문번호</span>
                            <span className="act-meta-value ds-mono ds-tabular-nums">
                              {ord.exchange_order_id}
                            </span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">수량</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {ord.observed_filled_quantity ?? ord.quantity}
                            </span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">비교 결과</span>
                            <span className="act-meta-value">
                              {ord.comparison || ord.stream_status || '-'}
                            </span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">최근 복구</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {ord.last_recovery_result || formatKstTime(ord.updated_at, 'full')}
                            </span>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
