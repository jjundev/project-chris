import type Decimal from 'decimal.js';
import type {
  DashboardResponse,
  EmergencyCloseState,
  MarketMark,
  PairPosition,
  PositionLeg,
  ReconciliationResponse,
  StrategyType,
} from '@/types/domain';
import {
  ZrDecimal,
  calcExpectedCloseFee,
  calcLegRoundTripNetPnl,
  calcLegUnrealizedPnl,
  calcTotalNetPnl,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';

export const IDLE_EMERGENCY_STATE: EmergencyCloseState = {
  phase: 'idle',
  pending: false,
  engaged: false,
  completed_at: null,
  detail: null,
  error: null,
};

export interface PositionViewMetrics {
  position: PairPosition;
  strategy: StrategyType;
  leverage: number | null;
  longQty: Decimal;
  shortQty: Decimal;
  netPnl: Decimal;
  unrealizedPnl: Decimal;
  closeFee: Decimal;
  isLiveMark: boolean;
  usedDefaultFeeRate: boolean;
}

export interface HomePnlMetrics {
  totalNetPnl: Decimal;
  netRealizedPnl: Decimal;
  openUnrealizedPnl: Decimal;
  expectedCloseFee: Decimal;
  usedDefaultFeeRate: boolean;
  positions: PositionViewMetrics[];
}

export function isLegOpen(leg: PositionLeg | null | undefined): leg is PositionLeg {
  return Boolean(leg && toDec(leg.quantity).gt(0));
}

export function getActivePositions(dashboard: DashboardResponse | null): PairPosition[] {
  if (!dashboard?.pair_positions) return [];
  return dashboard.pair_positions.filter((pos) => isLegOpen(pos.long) || isLegOpen(pos.short));
}

export function computeHomePnlMetrics(
  dashboard: DashboardResponse,
  getMark: (symbol: string) => MarketMark | null,
  isMarkFreshFn: (mark: MarketMark | null, nowMs?: number) => boolean,
  nowMs = Date.now(),
): HomePnlMetrics {
  const activePositions = getActivePositions(dashboard);
  const defaultFeeRate = isValidNumeric(dashboard.default_close_fee_rate)
    ? dashboard.default_close_fee_rate
    : '0.0005';

  let openUnrealizedSum = new ZrDecimal(0);
  let openCloseFeeSum = new ZrDecimal(0);
  let anyDefaultFeeRate = false;

  const positions: PositionViewMetrics[] = activePositions.map((pos) => {
    const explicitRate = dashboard.close_fee_rates?.[pos.symbol];
    const hasExplicitRate = isValidNumeric(explicitRate);
    const feeRate = hasExplicitRate ? explicitRate : defaultFeeRate;
    const usedDefaultFeeRate = !hasExplicitRate;

    const liveMark = getMark(pos.symbol);
    const isLiveMark = isMarkFreshFn(liveMark, nowMs);

    let posUnrealized = new ZrDecimal(0);
    let posCloseFee = new ZrDecimal(0);
    let posRoundTripNet = new ZrDecimal(0);

    const openLegs: PositionLeg[] = [];
    if (isLegOpen(pos.long)) openLegs.push(pos.long);
    if (isLegOpen(pos.short)) openLegs.push(pos.short);

    for (const leg of openLegs) {
      const effectiveMark =
        isLiveMark && liveMark
          ? liveMark.price
          : isValidNumeric(leg.mark_price)
            ? leg.mark_price!
            : leg.entry_price;

      const legUnrealized =
        isLiveMark && liveMark
          ? calcLegUnrealizedPnl(leg.side, leg.entry_price, liveMark.price, leg.quantity)
          : isValidNumeric(leg.exchange_unrealized_pnl)
            ? toDec(leg.exchange_unrealized_pnl)
            : calcLegUnrealizedPnl(leg.side, leg.entry_price, effectiveMark, leg.quantity);

      const legCloseFee = calcExpectedCloseFee(leg.quantity, effectiveMark, feeRate);

      const legNet =
        isLiveMark && liveMark
          ? calcLegRoundTripNetPnl(leg.side, leg.entry_price, liveMark.price, leg.quantity, feeRate)
          : isValidNumeric(leg.exchange_unrealized_pnl)
            ? toDec(leg.exchange_unrealized_pnl)
                .minus(calcExpectedCloseFee(leg.quantity, leg.entry_price, feeRate))
                .minus(legCloseFee)
            : calcLegRoundTripNetPnl(
                leg.side,
                leg.entry_price,
                effectiveMark,
                leg.quantity,
                feeRate,
              );

      posUnrealized = posUnrealized.plus(legUnrealized);
      posCloseFee = posCloseFee.plus(legCloseFee);
      posRoundTripNet = posRoundTripNet.plus(legNet);
    }

    if (openLegs.length > 0 && usedDefaultFeeRate) {
      anyDefaultFeeRate = true;
    }

    openUnrealizedSum = openUnrealizedSum.plus(posUnrealized);
    openCloseFeeSum = openCloseFeeSum.plus(posCloseFee);

    const stratInfo = dashboard.position_strategies?.[pos.symbol];
    const strategy: StrategyType = stratInfo?.strategy ?? pos.strategy ?? 'zone';
    const leverage =
      stratInfo?.leverage ??
      pos.leverage ??
      pos.long?.leverage ??
      pos.short?.leverage ??
      dashboard.settings?.leverage ??
      null;

    return {
      position: pos,
      strategy,
      leverage,
      longQty: isLegOpen(pos.long) ? toDec(pos.long.quantity) : new ZrDecimal(0),
      shortQty: isLegOpen(pos.short) ? toDec(pos.short.quantity) : new ZrDecimal(0),
      netPnl: posRoundTripNet,
      unrealizedPnl: posUnrealized,
      closeFee: posCloseFee,
      isLiveMark,
      usedDefaultFeeRate,
    };
  });

  const netRealizedPnl = toDec(dashboard.pnl_summary?.net_realized_pnl ?? 0);
  const totalNetPnl = calcTotalNetPnl(netRealizedPnl, openUnrealizedSum, openCloseFeeSum);

  return {
    totalNetPnl,
    netRealizedPnl,
    openUnrealizedPnl: openUnrealizedSum,
    expectedCloseFee: openCloseFeeSum,
    usedDefaultFeeRate: anyDefaultFeeRate,
    positions,
  };
}

export function normalizeEmergencyCloseState(
  raw: Partial<EmergencyCloseState> | null | undefined,
): EmergencyCloseState {
  if (!raw) return { ...IDLE_EMERGENCY_STATE };

  const pending = Boolean(raw.pending);
  const engaged = Boolean(raw.engaged);
  const completedAt = raw.completed_at ?? null;
  const detail = raw.detail ?? null;
  const error = raw.error ?? null;

  let phase: EmergencyCloseState['phase'] = raw.phase ?? 'idle';
  if (!raw.phase) {
    if (error) {
      phase = 'error';
    } else if (pending) {
      phase = 'pending';
    } else if (engaged && completedAt) {
      phase = 'completed';
    } else if (engaged) {
      phase = 'pending';
    } else {
      phase = 'idle';
    }
  }

  return {
    phase,
    pending,
    engaged,
    completed_at: completedAt,
    detail,
    error,
  };
}

export function isEmergencyCloseActive(state: EmergencyCloseState): boolean {
  return (
    state.phase === 'requesting' ||
    state.phase === 'pending' ||
    state.phase === 'completed' ||
    state.phase === 'unknown' ||
    state.phase === 'error' ||
    state.pending ||
    state.engaged
  );
}

export function getEmergencyStatusCopy(state: EmergencyCloseState): {
  title: string;
  description: string | null;
} {
  if (state.phase === 'requesting') {
    return {
      title: '긴급청산 요청을 접수하고 있어요',
      description: state.detail ?? '거래소에 전량 청산과 봇 정지를 요청 중이에요.',
    };
  }
  if (state.phase === 'pending' || state.pending) {
    return {
      title: '봇 일시정지 · 전량 청산을 확인하고 있어요',
      description: state.detail ?? '체결 완료 여부를 실시간으로 확인하고 있어요.',
    };
  }
  if (state.phase === 'completed' || (state.engaged && state.completed_at)) {
    return {
      title: '전량 청산 완료 · 봇 일시정지',
      description: state.detail ?? '보유 포지션이 청산되어 봇이 일시정지 상태예요.',
    };
  }
  if (state.phase === 'unknown') {
    return {
      title: '긴급청산 접수 상태를 확인하고 있어요',
      description: state.detail ?? '네트워크 응답이 지연되어 상태를 다시 조회하고 있어요.',
    };
  }
  if (state.phase === 'error') {
    return {
      title: '긴급청산 상태를 확인하지 못했어요',
      description: state.error ?? state.detail ?? '잠시 후 다시 시도하거나 원장 대조를 확인해 주세요.',
    };
  }
  return {
    title: '긴급청산이 활성화되어 있어요',
    description: state.detail ?? null,
  };
}

export function getReconciliationMismatches(
  reconciliation: ReconciliationResponse | null,
): string[] {
  if (!reconciliation?.items) return [];
  return reconciliation.items
    .filter(
      (item) =>
        item.status === 'mismatch' ||
        item.details?.reasons?.includes('position_mismatch') ||
        item.details?.reasons?.includes('open_order_mismatch'),
    )
    .map((item) => item.symbol);
}

export function formatCountdownMmSs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function getPnlColorClass(value: Decimal): string {
  if (value.gt(0)) return 'ds-fg-success';
  if (value.lt(0)) return 'ds-fg-danger';
  return 'ds-fg-primary';
}
