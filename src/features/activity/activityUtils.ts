import type { BadgeTone } from '@/components/ui';
import type { FillRecord, OrderRecord } from '@/types/domain';
import { isValidNumeric, toDec, ZrDecimal, type NumericLike } from '@/core/math/decimal';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';

export const RECONCILIATION_REASON_LABELS: Record<string, string> = {
  history_coverage_unverified: '체결 이력 미검증',
  rest_snapshot_non_atomic: 'REST 다중 엔드포인트 순차 조회 시점 차이',
  stream_changed_during_snapshot: '스냅샷 조회 중 실시간 체결 이벤트 발생',
  invalid_or_incomplete_position_history: '포지션 이력 재구성 검증 대기',
  position_mismatch: '포지션 수량 차이 감지',
  position_qty_mismatch: '포지션 수량 불일치',
  position_side_mismatch: '포지션 방향 불일치',
  entry_price_mismatch: '진입가 불일치',
  missing_local_position: '로컬 포지션 누락',
  missing_exchange_position: '거래소 포지션 누락',
  open_order_mismatch: '미체결 주문 불일치',
  conditional_orders_unreconciled: '조건부 주문 별도 대조',
  order_history_observations_differ: '주문 이력 관측값 차이',
  order_history_comparison_truncated: '주문 이력 비교 범위 제한',
  order_fill_observations_differ: '주문-체결 수수료 집계 시점 차이',
  order_fill_comparison_truncated: '체결 비교 범위 제한',
  balance_drift: '잔고 차이 감지',
  stream_disconnected: '실시간 스트림 끊김',
  stale_snapshot: '스냅샷 지연',
  unknown_symbol: '미등록 종목',
};

export function getReconciliationReasonLabel(code: string): string {
  return RECONCILIATION_REASON_LABELS[code] ?? code;
}

const CLOSE_REASON_LABELS: Record<string, string> = {
  take: '익절',
  take_profit: '익절',
  emergency: '긴급청산',
  emergency_close: '긴급청산',
  stop: '손절',
  stop_loss: '손절',
  manual: '수동 청산',
  liquidation: '강제 청산',
  adl: '자동 디레버리징',
};

export function getCloseReasonLabel(reason: string | null | undefined): string {
  if (!reason) return '-';
  return CLOSE_REASON_LABELS[reason.toLowerCase()] ?? reason;
}

const ORDER_ACTION_LABELS: Record<string, string> = {
  entry: '신규 진입',
  initial: '신규 진입',
  open: '신규 진입',
  reentry: '재진입',
  average: '추가 진입',
  add: '추가 진입',
  dca: '추가 진입',
  take: '익절',
  take_profit: '익절',
  emergency: '긴급청산',
  emergency_close: '긴급청산',
  close: '청산',
  stop: '손절',
  stop_loss: '손절',
  liquidation: '강제 청산',
  adl: '자동 디레버리징',
};

export function getOrderActionLabel(action: string | null | undefined): string {
  if (!action) return '-';
  return ORDER_ACTION_LABELS[action.toLowerCase()] ?? action;
}

export function getRecoveryRunStatusMeta(status: string | null | undefined): {
  label: string;
  tone: BadgeTone;
} {
  const normalized = (status ?? '').toLowerCase();
  switch (normalized) {
    case 'completed':
      return { label: '완료', tone: 'success' };
    case 'window_complete':
      return { label: '구간 완료', tone: 'success' };
    case 'partial':
    case 'incomplete':
    case 'window_incomplete':
      return { label: '일부 복구', tone: 'warning' };
    case 'running':
    case 'in_progress':
      return { label: '진행 중', tone: 'brand' };
    case 'failed':
    case 'error':
      return { label: '실패', tone: 'danger' };
    case 'skipped':
      return { label: '건너뜀', tone: 'neutral' };
    default:
      return { label: status || '미확인', tone: 'neutral' };
  }
}

const RECOVERY_DETAIL_LABELS: Record<string, string> = {
  orders: '주문 이력',
  trades_income: '체결·수수료 이력',
  fills: '체결 이력',
  income: '수수료·펀딩비 이력',
  positions: '포지션 이력',
  unverified_window: '미검증 구간',
};

export function getRecoveryDetailLabel(detail: string | null | undefined): string | null {
  if (!detail) return null;
  return RECOVERY_DETAIL_LABELS[detail.toLowerCase()] ?? detail;
}

export function getPnlToneClass(value: NumericLike): string {
  if (!isValidNumeric(value)) return 'ds-fg-primary';
  const d = toDec(value);
  if (d.gt(0)) return 'ds-fg-success';
  if (d.lt(0)) return 'ds-fg-danger';
  return 'ds-fg-primary';
}

export interface ResolvedPrincipal {
  value: string;
  source: 'custom' | 'capital' | 'balance' | 'default';
}

export function resolveBasePrincipal(
  accountId: string | null,
  settingsCapital?: string | null,
  balanceUsdt?: string | null,
): ResolvedPrincipal {
  if (accountId) {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEYS.basePrincipal(accountId));
      if (stored && isValidNumeric(stored) && toDec(stored).gt(0)) {
        return { value: toDec(stored).toFixed(), source: 'custom' };
      }
    } catch {
      // ignore storage errors
    }
  }
  if (settingsCapital && isValidNumeric(settingsCapital) && toDec(settingsCapital).gt(0)) {
    return { value: toDec(settingsCapital).toFixed(), source: 'capital' };
  }
  if (balanceUsdt && isValidNumeric(balanceUsdt) && toDec(balanceUsdt).gt(0)) {
    return { value: toDec(balanceUsdt).toFixed(), source: 'balance' };
  }
  return { value: '5000', source: 'default' };
}

export interface NormalizedCycleState {
  code: string;
  label: string;
  tone: BadgeTone;
}

/**
 * Bug #3 Fix: Safely guard cycle.state against null/undefined before calling .toUpperCase()
 */
export function normalizeCycleState(state: string | null | undefined): NormalizedCycleState {
  const code = (state ?? 'UNKNOWN').toUpperCase();
  switch (code) {
    case 'ACTIVE':
      return { code, label: '진행 중', tone: 'brand' };
    case 'COMPLETED':
      return { code, label: '완료', tone: 'success' };
    case 'CLOSED':
      return { code, label: '종료', tone: 'neutral' };
    case 'PAUSED':
      return { code, label: '일시정지', tone: 'warning' };
    case 'UNKNOWN':
    case '':
      return { code: 'UNKNOWN', label: '미확인', tone: 'neutral' };
    default:
      return { code, label: code, tone: 'neutral' };
  }
}

/**
 * Bug #4 Fix: Merge `orders` and `rest_orders`, deduplicate by `exchange_order_id`
 * preferring `source === 'realtime'` over `'rest'` (or latest `updated_at` on tie),
 * and sort descending by `updated_at`.
 */
export function mergeAndDedupeOrders(
  orders: OrderRecord[] = [],
  restOrders: OrderRecord[] = [],
): OrderRecord[] {
  const byKey = new Map<string, OrderRecord>();

  const consider = (order: OrderRecord) => {
    const key = order.exchange_order_id || order.id;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, order);
      return;
    }
    const existingIsRealtime = existing.source === 'realtime';
    const nextIsRealtime = order.source === 'realtime';

    if (nextIsRealtime && !existingIsRealtime) {
      byKey.set(key, order);
      return;
    }
    if (existingIsRealtime && !nextIsRealtime) {
      return;
    }
    if (order.updated_at > existing.updated_at) {
      byKey.set(key, order);
    }
  };

  for (const ord of orders) consider(ord);
  for (const ord of restOrders) consider(ord);

  return Array.from(byKey.values()).sort((a, b) => b.updated_at - a.updated_at);
}

export function getIncomeTypeMeta(incomeType: string): { label: string; tone: BadgeTone } {
  switch (incomeType) {
    case 'COMMISSION':
      return { label: '거래 수수료', tone: 'warning' };
    case 'FUNDING_FEE':
      return { label: '펀딩비', tone: 'brand' };
    case 'REALIZED_PNL':
      return { label: '실현 손익', tone: 'success' };
    default:
      return { label: incomeType, tone: 'neutral' };
  }
}

export function isNonUsdtCommission(fill: FillRecord): boolean {
  return Boolean(fill.commission_asset && fill.commission_asset.toUpperCase() !== 'USDT');
}

export function isFillNetUnconfirmed(fill: FillRecord): boolean {
  if (isNonUsdtCommission(fill)) return true;
  if (fill.commission === null || fill.commission === undefined) return true;
  if (fill.action_type === 'CLOSE' && (fill.net_realized_pnl === null || fill.net_realized_pnl === undefined)) {
    return true;
  }
  return false;
}

export function computeFillsVolume(fills: FillRecord[]): string {
  let total = new ZrDecimal(0);
  for (const fill of fills) {
    if (fill.notional && isValidNumeric(fill.notional)) {
      total = total.plus(toDec(fill.notional).abs());
    } else if (isValidNumeric(fill.price) && isValidNumeric(fill.quantity)) {
      total = total.plus(toDec(fill.price).times(toDec(fill.quantity)).abs());
    }
  }
  return total.toFixed(2);
}

export interface TpEfficiencyStats {
  totalCloseCount: number;
  winCount: number;
  winRatePct: string | null;
  avgNetProfit: string | null;
}

export function computeTpEfficiency(allFills: FillRecord[]): TpEfficiencyStats {
  const closeFills = allFills.filter(
    (f) =>
      f.action_type === 'CLOSE' &&
      f.order_action !== 'liquidation' &&
      f.order_action !== 'adl' &&
      f.net_realized_pnl !== null &&
      f.net_realized_pnl !== undefined &&
      isValidNumeric(f.net_realized_pnl),
  );

  if (closeFills.length === 0) {
    return {
      totalCloseCount: 0,
      winCount: 0,
      winRatePct: null,
      avgNetProfit: null,
    };
  }

  let wins = 0;
  let sum = new ZrDecimal(0);
  for (const fill of closeFills) {
    const net = toDec(fill.net_realized_pnl);
    if (net.gt(0)) wins += 1;
    sum = sum.plus(net);
  }

  return {
    totalCloseCount: closeFills.length,
    winCount: wins,
    winRatePct: new ZrDecimal(wins).div(closeFills.length).times(100).toFixed(1),
    avgNetProfit: sum.div(closeFills.length).toFixed(2),
  };
}
