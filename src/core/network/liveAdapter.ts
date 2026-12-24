import Decimal from 'decimal.js';
import type {
  AccountProbeResult,
  AccountSummary,
  CandleBar,
  CandleInterval,
  CycleRecord,
  DashboardResponse,
  EmergencyCloseState,
  ExchangeId,
  FillRecord,
  FillsCursorPage,
  HistoryRecoveryResponse,
  HistoryResponse,
  IncomeRecord,
  InstrumentInfo,
  InstrumentsResponse,
  MarketMark,
  NotificationProviderConfig,
  NotificationStatusCode,
  NotificationsResponse,
  OrderRecord,
  OrderRecoveryItem,
  OrderRecoveryResponse,
  OrderbookSnapshot,
  PairPosition,
  PnlSummary,
  PositionHistoryRecord,
  PositionLeg,
  PositionSide,
  PositionStrategyInfo,
  ReconciliationItem,
  ReconciliationResponse,
  RecoveryRun,
  StrategyAllocationResponse,
  StrategyAttributionMode,
  StrategyHistoryResponse,
  StrategySettingsSummary,
  StreamStatus,
  SymbolPnlSummary,
  SystemLogEntry,
  TradingMode,
  TrendSymbolConfig,
  UnresolvedGap,
  WatchlistItem,
  ZoneSymbolConfig,
} from '@/types/domain';
import type { FetchTransport } from '@/core/network/httpClient';
import { emitLiveSchemaWarning } from '@/core/network/livePolicy';
import {
  clearAccountRuntimeSummaries,
  setAccountRuntimeSummary,
} from '@/core/scope/accountSummaryCache';

type JsonRecord = Record<string, unknown>;

const MAX_CURSOR_CACHE = 200;
const cursorRawByKey = new Map<string, string>();

interface CachedAccountSettings {
  capital: string;
  total_units: number;
  symbols: Record<string, ZoneSymbolConfig>;
}

const cachedSettingsByAccount = new Map<string, CachedAccountSettings>();

export function clearLiveAdapterCachesForTests(): void {
  cursorRawByKey.clear();
  cachedSettingsByAccount.clear();
  clearAccountRuntimeSummaries();
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function asOptionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Normalizes heterogeneous backend timestamps:
 * - epoch milliseconds (number or numeric string)
 * - epoch seconds (< 1e11) -> multiplied by 1000
 * - ISO-8601 strings (with microseconds/timezone)
 * - KST `HH:MM:SS` log times (anchored to today in Asia/Seoul +09:00)
 */
export function parseTimestampMs(value: unknown, fallback = Date.now()): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value <= 0) return fallback;
    return value < 1e11 ? Math.round(value * 1000) : Math.round(value);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;

    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (Number.isFinite(numeric) && numeric > 0) {
        return numeric < 1e11 ? Math.round(numeric * 1000) : Math.round(numeric);
      }
    }

    if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      // Anchor HH:MM:SS to current KST calendar date (+09:00)
      const nowKst = new Date(Date.now() + 9 * 3_600_000);
      const yyyy = nowKst.getUTCFullYear();
      const mm = String(nowKst.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(nowKst.getUTCDate()).padStart(2, '0');
      const parsedKst = Date.parse(`${yyyy}-${mm}-${dd}T${trimmed}+09:00`);
      if (Number.isFinite(parsedKst)) {
        return parsedKst;
      }
    }

    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return fallback;
}

/**
 * Converts backend fractional rate (e.g. "0.045") -> UI percentage string ("4.5") via Decimal.
 */
export function fractionToPctString(value: unknown, fallback = '0'): string {
  const raw = asString(value).trim();
  if (!raw) return fallback;
  try {
    const dec = new Decimal(raw);
    if (!dec.isFinite()) return fallback;
    return dec.mul(100).toFixed();
  } catch {
    return fallback;
  }
}

/**
 * Converts UI percentage string (e.g. "4.5") -> backend fractional rate ("0.045") via Decimal.
 * Enforces strict 0 < rate < 1 guard to prevent 100x scaling mistakes.
 */
export function pctToFractionString(value: unknown, fieldName: string): string {
  const raw = asString(value).trim();
  if (!raw) {
    throw new Error(`${fieldName} 비율 값을 입력해 주세요.`);
  }
  let rate: Decimal;
  try {
    rate = new Decimal(raw).div(100);
  } catch {
    throw new Error(`${fieldName} 비율 형식이 올바르지 않아요.`);
  }
  if (!rate.isFinite() || rate.lte(0) || rate.gte(1)) {
    throw new Error(`${fieldName} 값은 0% 초과 100% 미만이어야 해요.`);
  }
  return rate.toFixed();
}

function rememberCursor(eventTimeMs: number, id: string, rawIso: string): void {
  const key = `${eventTimeMs}:${id}`;
  if (cursorRawByKey.size >= MAX_CURSOR_CACHE) {
    const firstKey = cursorRawByKey.keys().next().value;
    if (firstKey !== undefined) {
      cursorRawByKey.delete(firstKey);
    }
  }
  cursorRawByKey.set(key, rawIso);
}

export function resolveCursorTimeParam(cursorTime: string, cursorId?: string | null): string {
  if (cursorId) {
    const cached = cursorRawByKey.get(`${cursorTime}:${cursorId}`);
    if (cached) return cached;
  }
  if (/^\d+$/.test(cursorTime)) {
    const ms = Number(cursorTime);
    if (Number.isFinite(ms) && ms > 0) {
      return new Date(ms).toISOString();
    }
  }
  return cursorTime;
}

export function adaptSingleAccountResponse(raw: unknown): AccountSummary {
  const r = asRecord(raw) ?? {};
  return {
    id: asString(r.id),
    label: asString(r.label, asString(r.id)),
    alias: asOptionalString(r.alias ?? r.account_alias),
    exchange: (asString(r.exchange, 'binance') as ExchangeId),
    mode: (asString(r.mode, 'demo') as TradingMode),
    created_at: asOptionalString(r.created_at) ?? undefined,
    bot_running: typeof r.bot_running === 'boolean' ? r.bot_running : undefined,
    bot_paused_by_user:
      typeof r.bot_paused_by_user === 'boolean' ? r.bot_paused_by_user : undefined,
    active_symbol_count:
      typeof r.active_symbol_count === 'number' ? r.active_symbol_count : undefined,
    total_net_pnl: asOptionalString(r.total_net_pnl),
  };
}

export function adaptAccountsResponse(raw: unknown): { accounts: AccountSummary[] } {
  if (Array.isArray(raw)) {
    return { accounts: raw.map(adaptSingleAccountResponse) };
  }
  const r = asRecord(raw);
  if (r && Array.isArray(r.accounts)) {
    return { accounts: r.accounts.map(adaptSingleAccountResponse) };
  }
  return { accounts: [] };
}

export function adaptAccountProbeResponse(raw: unknown): AccountProbeResult {
  const r = asRecord(raw) ?? {};
  return {
    exchange: asString(r.exchange, 'binance') as ExchangeId,
    mode: asString(r.mode, 'demo') as TradingMode,
    available_usdt: asString(r.available_usdt, '0'),
    hedge_mode: typeof r.hedge_mode === 'boolean' ? r.hedge_mode : null,
    portfolio_margin:
      typeof r.portfolio_margin === 'boolean'
        ? r.portfolio_margin
        : r.margin_mode === 'PORTFOLIO_MARGIN',
    trade_allowed: typeof r.trade_allowed === 'boolean' ? r.trade_allowed : true,
    confirmed_alias: asString(r.confirmed_alias ?? r.account_alias ?? r.account_display),
    confirmation: asString(r.confirmation),
    warnings: Array.isArray(r.warnings) ? r.warnings.map((w) => String(w)) : undefined,
  };
}

export function adaptMarketMarksResponse(raw: unknown): { marks: Record<string, MarketMark> } {
  const r = asRecord(raw) ?? {};
  const marksRaw = r.marks;

  if (Array.isArray(marksRaw)) {
    const out: Record<string, MarketMark> = {};
    for (const entry of marksRaw) {
      const m = asRecord(entry);
      if (!m) continue;
      const symbol = asString(m.symbol).toUpperCase();
      if (!symbol) continue;
      const exchangeTime = parseTimestampMs(m.exchange_time);
      const receivedAt = parseTimestampMs(m.received_at, exchangeTime);
      out[symbol] = {
        symbol,
        price: asString(m.price, '0'),
        exchange_time: exchangeTime,
        received_at: receivedAt,
        live: Boolean(m.live),
      };
    }
    return { marks: out };
  }

  const recordMarks = asRecord(marksRaw);
  if (recordMarks) {
    const out: Record<string, MarketMark> = {};
    for (const [sym, entry] of Object.entries(recordMarks)) {
      const m = asRecord(entry);
      if (!m) continue;
      const symbol = asString(m.symbol, sym).toUpperCase();
      const exchangeTime = parseTimestampMs(m.exchange_time);
      out[symbol] = {
        symbol,
        price: asString(m.price, '0'),
        exchange_time: exchangeTime,
        received_at: parseTimestampMs(m.received_at, exchangeTime),
        live: Boolean(m.live),
      };
    }
    return { marks: out };
  }

  return { marks: {} };
}

export function adaptFillRecord(raw: unknown, index = 0): FillRecord {
  const f = asRecord(raw) ?? {};
  const realized = asOptionalString(f.realized_pnl);
  const commission = asOptionalString(f.commission);
  let netRealized = asOptionalString(f.net_realized_pnl);
  if (netRealized === null && realized !== null) {
    try {
      const commAbs = commission ? new Decimal(commission).abs() : new Decimal(0);
      netRealized = new Decimal(realized).minus(commAbs).toFixed();
    } catch {
      netRealized = realized;
    }
  }

  const rawActionType = asString(f.action_type).toUpperCase();
  const orderAction = asOptionalString(f.order_action) ?? undefined;
  let actionType: 'ENTRY' | 'CLOSE';
  if (rawActionType === 'ENTRY' || rawActionType === 'CLOSE') {
    actionType = rawActionType;
  } else if (
    orderAction === 'take' ||
    orderAction === 'close' ||
    (realized !== null && Number(realized) !== 0)
  ) {
    actionType = 'CLOSE';
  } else {
    actionType = 'ENTRY';
  }

  const id =
    asString(f.id) ||
    asString(f.exchange_trade_id) ||
    asString(f.trade_id) ||
    `fill-${index}-${asString(f.symbol)}`;

  return {
    id,
    trade_id: asOptionalString(f.trade_id ?? f.exchange_trade_id) ?? undefined,
    exchange_order_id: asOptionalString(f.exchange_order_id) ?? undefined,
    symbol: asString(f.symbol).toUpperCase(),
    side: asString(f.side, 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
    position_side:
      asString(f.position_side, 'LONG').toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG',
    action_type: actionType,
    order_action: orderAction,
    price: asString(f.price, '0'),
    quantity: asString(f.quantity, '0'),
    notional: asOptionalString(f.notional ?? f.notional_usdt) ?? undefined,
    realized_pnl: realized,
    net_realized_pnl: netRealized,
    commission,
    commission_asset: asString(f.commission_asset, 'USDT'),
    strategy: (asOptionalString(f.strategy) as FillRecord['strategy']) ?? undefined,
    event_time: parseTimestampMs(f.event_time),
  };
}

export function adaptZoneSymbolFromLive(raw: unknown): ZoneSymbolConfig {
  const z = asRecord(raw) ?? {};
  const allocatedUnits = asNumber(z.allocated_units, 0);
  return {
    symbol: asString(z.symbol).toUpperCase(),
    enabled: typeof z.enabled === 'boolean' ? z.enabled : allocatedUnits > 0,
    allocated_units: allocatedUnits,
    zone_gap_pct:
      z.zone_gap_pct !== undefined
        ? asString(z.zone_gap_pct, '0.5')
        : fractionToPctString(z.zone_width, '0.5'),
    target_profit_pct:
      z.target_profit_pct !== undefined
        ? asString(z.target_profit_pct, '1.5')
        : fractionToPctString(z.individual_target, '1.5'),
    martingale_multiplier: asString(z.martingale_multiplier ?? z.multiplier, '1.4'),
    leverage: z.leverage != null ? asNumber(z.leverage, 10) : undefined,
    cycle_target: asOptionalString(z.cycle_target) ?? undefined,
    exit_width: asOptionalString(z.exit_width) ?? undefined,
  };
}

export function adaptTrendSymbolFromLive(raw: unknown): TrendSymbolConfig {
  const t = asRecord(raw) ?? {};
  const allocatedUnits = asNumber(t.allocated_units, 0);
  return {
    symbol: asString(t.symbol).toUpperCase(),
    enabled: typeof t.enabled === 'boolean' ? t.enabled : allocatedUnits > 0,
    allocated_units: allocatedUnits,
    trend_tp_pct:
      t.trend_tp_pct !== undefined
        ? asString(t.trend_tp_pct, '3')
        : fractionToPctString(t.take_profit, '3'),
    leverage: t.leverage != null ? asNumber(t.leverage, 5) : undefined,
    order_units: t.order_units != null ? asNumber(t.order_units, 5) : undefined,
    candle_hours: t.candle_hours != null ? asNumber(t.candle_hours, 1) : undefined,
    reason: asOptionalString(t.reason),
    expected_units: t.expected_units != null ? asNumber(t.expected_units, 0) : null,
    adjusted: typeof t.adjusted === 'boolean' ? t.adjusted : undefined,
  };
}

export function adaptSettingsSummary(
  raw: unknown,
  accountId?: string,
): StrategySettingsSummary {
  const s = asRecord(raw) ?? {};
  const capital = asString(s.capital, '0');
  const totalUnits = asNumber(s.total_units, 100);
  let unitUsdt = asString(s.unit_usdt);
  if (!unitUsdt) {
    try {
      const capDec = new Decimal(capital || '0');
      unitUsdt = totalUnits > 0 ? capDec.div(totalUnits).toFixed() : '0';
    } catch {
      unitUsdt = '0';
    }
  }

  const symbolsRecord: Record<string, ZoneSymbolConfig> = {};
  if (Array.isArray(s.symbols)) {
    for (const item of s.symbols) {
      const adapted = adaptZoneSymbolFromLive(item);
      if (adapted.symbol) {
        symbolsRecord[adapted.symbol] = adapted;
      }
    }
  } else {
    const symObj = asRecord(s.symbols);
    if (symObj) {
      for (const [sym, item] of Object.entries(symObj)) {
        const adapted = adaptZoneSymbolFromLive({ symbol: sym, ...(asRecord(item) ?? {}) });
        if (adapted.symbol) {
          symbolsRecord[adapted.symbol] = adapted;
        }
      }
    }
  }

  const firstSymbol = Object.values(symbolsRecord)[0];

  if (accountId) {
    cachedSettingsByAccount.set(accountId, {
      capital,
      total_units: totalUnits,
      symbols: symbolsRecord,
    });
  }

  return {
    capital,
    total_units: totalUnits,
    unit_usdt: unitUsdt,
    leverage: s.leverage != null ? asNumber(s.leverage, 10) : firstSymbol?.leverage,
    zone_gap_pct:
      s.zone_gap_pct !== undefined
        ? asString(s.zone_gap_pct)
        : firstSymbol?.zone_gap_pct,
    target_profit_pct:
      s.target_profit_pct !== undefined
        ? asString(s.target_profit_pct)
        : firstSymbol?.target_profit_pct,
    martingale_multiplier:
      s.martingale_multiplier !== undefined
        ? asString(s.martingale_multiplier)
        : firstSymbol?.martingale_multiplier,
    symbols: symbolsRecord,
  };
}

function adaptPositionLeg(
  raw: unknown,
  fallbackSide: PositionSide,
  takeProfit?: string | null,
  addPrice?: string | null,
): PositionLeg | null {
  const leg = asRecord(raw);
  if (!leg) return null;
  const qty = asString(leg.quantity, '0');
  return {
    side:
      asString(leg.side, fallbackSide).toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG',
    quantity: qty,
    entry_price: asString(leg.entry_price, '0'),
    mark_price: asOptionalString(leg.mark_price),
    exchange_unrealized_pnl: asOptionalString(
      leg.exchange_unrealized_pnl ?? leg.unrealized_pnl,
    ),
    leverage: leg.leverage != null ? asNumber(leg.leverage, 10) : undefined,
    notional: asOptionalString(leg.notional) ?? undefined,
    margin: asOptionalString(leg.margin) ?? undefined,
    liquidation_price: asOptionalString(leg.liquidation_price),
    take_profit_price: asOptionalString(leg.take_profit_price) ?? takeProfit ?? null,
    add_price: asOptionalString(leg.add_price) ?? addPrice ?? null,
  };
}

export function adaptStreamStatusResponse(raw: unknown): StreamStatus {
  const ss = asRecord(raw) ?? {};
  return {
    position_stream_connected:
      typeof ss.position_stream_connected === 'boolean'
        ? ss.position_stream_connected
        : null,
    history_verified:
      typeof ss.history_verified === 'boolean'
        ? ss.history_verified
        : typeof ss.synchronized === 'boolean'
          ? ss.synchronized
          : null,
    last_event_at: ss.last_event_at ? parseTimestampMs(ss.last_event_at) : null,
    detail: asOptionalString(ss.detail ?? ss.reason),
  };
}

export function adaptDashboardResponse(
  raw: unknown,
  querySymbol = 'BTCUSDT',
): DashboardResponse {
  const d = asRecord(raw) ?? {};
  const acc = asRecord(d.account) ?? {};
  const accountId = asString(d.account_id ?? acc.id);
  const exchange = asString(d.exchange ?? acc.exchange, 'binance') as ExchangeId;
  const mode = asString(d.mode ?? acc.mode, 'demo') as TradingMode;
  const balanceUsdt = asString(d.balance_usdt, '0');
  const totalBalanceUsdt = asOptionalString(d.total_balance_usdt);

  const ps = asRecord(d.pnl_summary) ?? {};
  const defaultCloseFeeRate = asString(
    d.default_close_fee_rate ?? ps.default_close_fee_rate,
    '0.0005',
  );
  const closeFeeRatesRaw = asRecord(d.close_fee_rates ?? ps.close_fee_rates) ?? {};
  const closeFeeRates: Record<string, string> = {};
  for (const [k, v] of Object.entries(closeFeeRatesRaw)) {
    closeFeeRates[k] = asString(v, defaultCloseFeeRate);
  }

  // Normalize symbol_pnl array (top-level or nested) -> Record<string, SymbolPnlSummary>
  const symbolPnlMap: Record<string, SymbolPnlSummary> = {};
  const rawSymbolPnl = d.symbol_pnl ?? ps.symbol_pnl;
  if (Array.isArray(rawSymbolPnl)) {
    for (const item of rawSymbolPnl) {
      const sp = asRecord(item);
      if (!sp) continue;
      const sym = asString(sp.symbol).toUpperCase();
      if (!sym) continue;
      symbolPnlMap[sym] = {
        symbol: sym,
        realized_gross: asString(sp.realized_gross ?? sp.gross_realized, '0'),
        realized_net: asString(sp.realized_net, '0'),
        commission: asString(sp.commission, '0'),
        funding: asString(sp.funding, '0'),
        open_unrealized: asString(sp.open_unrealized ?? sp.open_net, '0'),
        open_net: asString(sp.open_net, '0'),
        fill_count: sp.fill_count != null ? asNumber(sp.fill_count) : undefined,
        tp_count: sp.tp_count != null ? asNumber(sp.tp_count) : undefined,
      };
    }
  } else {
    const spObj = asRecord(rawSymbolPnl);
    if (spObj) {
      for (const [sym, item] of Object.entries(spObj)) {
        const sp = asRecord(item);
        if (!sp) continue;
        const upper = asString(sp.symbol, sym).toUpperCase();
        symbolPnlMap[upper] = {
          symbol: upper,
          realized_gross: asString(sp.realized_gross ?? sp.gross_realized, '0'),
          realized_net: asString(sp.realized_net, '0'),
          commission: asString(sp.commission, '0'),
          funding: asString(sp.funding, '0'),
          open_unrealized: asString(sp.open_unrealized ?? sp.open_net, '0'),
          open_net: asString(sp.open_net, '0'),
          fill_count: sp.fill_count != null ? asNumber(sp.fill_count) : undefined,
          tp_count: sp.tp_count != null ? asNumber(sp.tp_count) : undefined,
        };
      }
    }
  }

  let openPositionMargin = asOptionalString(ps.open_position_margin);
  if (openPositionMargin === null) {
    if (totalBalanceUsdt !== null) {
      try {
        const diff = new Decimal(totalBalanceUsdt).minus(new Decimal(balanceUsdt));
        openPositionMargin = Decimal.max(0, diff).toFixed(2);
      } catch {
        openPositionMargin = '0';
      }
    } else {
      openPositionMargin = '0';
    }
  }

  const pnlSummary: PnlSummary = {
    gross_realized_pnl: asString(ps.gross_realized_pnl, '0'),
    net_realized_pnl: asString(ps.net_realized_pnl, '0'),
    total_commission_paid: asString(ps.total_commission_paid, '0'),
    funding_fee: asString(ps.funding_fee ?? ps.total_funding_fee, '0'),
    open_unrealized_pnl: asString(
      ps.open_unrealized_pnl ?? ps.open_unrealized_gross_pnl,
      '0',
    ),
    expected_close_fee: asString(
      ps.expected_close_fee ?? ps.expected_close_commission,
      '0',
    ),
    total_net_pnl: asOptionalString(ps.total_net_pnl),
    open_position_margin: openPositionMargin,
    fill_count: asNumber(ps.fill_count, 0),
    symbol_pnl: symbolPnlMap,
  };

  // Index strategy_positions[] by (symbol, side) for 6 strategy levels on chart
  const stratPosIndex = new Map<string, JsonRecord>();
  if (Array.isArray(d.strategy_positions)) {
    for (const spItem of d.strategy_positions) {
      const sp = asRecord(spItem);
      if (!sp) continue;
      const sym = asString(sp.symbol).toUpperCase();
      const side = asString(sp.side).toUpperCase();
      if (sym && (side === 'LONG' || side === 'SHORT')) {
        stratPosIndex.set(`${sym}:${side}`, sp);
      }
    }
  }

  const posStratRaw = asRecord(d.position_strategies) ?? {};
  const positionStrategies: Record<string, PositionStrategyInfo> = {};
  for (const [sym, info] of Object.entries(posStratRaw)) {
    const rec = asRecord(info);
    if (!rec) continue;
    positionStrategies[sym.toUpperCase()] = {
      strategy: asString(rec.strategy, 'zone') === 'trend' ? 'trend' : 'zone',
      leverage: asNumber(rec.leverage, 10),
    };
  }

  const pairPositions: PairPosition[] = Array.isArray(d.pair_positions)
    ? d.pair_positions.map((rawPair) => {
        const p = asRecord(rawPair) ?? {};
        const sym = asString(p.symbol).toUpperCase();
        const spLong = stratPosIndex.get(`${sym}:LONG`);
        const spShort = stratPosIndex.get(`${sym}:SHORT`);
        const takeProfitLong =
          asOptionalString(p.take_profit_long) ?? asOptionalString(spLong?.take_price);
        const addLong =
          asOptionalString(p.add_long) ?? asOptionalString(spLong?.average_price);
        const takeProfitShort =
          asOptionalString(p.take_profit_short) ?? asOptionalString(spShort?.take_price);
        const addShort =
          asOptionalString(p.add_short) ?? asOptionalString(spShort?.average_price);
        const stratInfo = positionStrategies[sym];

        return {
          symbol: sym,
          strategy:
            (asOptionalString(p.strategy) as PairPosition['strategy']) ??
            stratInfo?.strategy,
          leverage: p.leverage != null ? asNumber(p.leverage) : stratInfo?.leverage,
          long: adaptPositionLeg(p.long, 'LONG', takeProfitLong, addLong),
          short: adaptPositionLeg(p.short, 'SHORT', takeProfitShort, addShort),
          take_profit_long: takeProfitLong,
          take_profit_short: takeProfitShort,
          add_long: addLong,
          add_short: addShort,
          zone_gap_pct: asOptionalString(p.zone_gap_pct),
          updated_at: parseTimestampMs(p.updated_at ?? p.observed_at),
        };
      })
    : [];

  const recentFills = Array.isArray(d.recent_fills)
    ? d.recent_fills.map((item, idx) => adaptFillRecord(item, idx))
    : [];
  const allFills = Array.isArray(d.all_fills)
    ? d.all_fills.map((item, idx) => adaptFillRecord(item, idx))
    : recentFills;

  const cycles: CycleRecord[] = Array.isArray(d.cycles)
    ? d.cycles.map((rawCycle, idx) => {
        const c = asRecord(rawCycle) ?? {};
        return {
          id: asString(c.id, `cycle-${idx}`),
          symbol: asString(c.symbol).toUpperCase(),
          state: asOptionalString(c.state),
          started_at: c.started_at ? parseTimestampMs(c.started_at) : undefined,
          finished_at: c.finished_at ? parseTimestampMs(c.finished_at) : null,
          committed_margin: asOptionalString(c.committed_margin),
          long_quantity: asOptionalString(c.long_quantity),
          short_quantity: asOptionalString(c.short_quantity),
          realized_pnl: asOptionalString(c.realized_pnl),
          realized_pnl_complete:
            typeof c.realized_pnl_complete === 'boolean'
              ? c.realized_pnl_complete
              : undefined,
          steps: c.steps != null ? asNumber(c.steps) : undefined,
        };
      })
    : [];

  const logs: SystemLogEntry[] = Array.isArray(d.logs)
    ? d.logs.map((rawLog, idx) => {
        const l = asRecord(rawLog) ?? {};
        const rawLevel = asString(l.level, 'INFO').toUpperCase();
        const level: SystemLogEntry['level'] =
          rawLevel === 'TRADE' ||
          rawLevel === 'CYCLE' ||
          rawLevel === 'WARN' ||
          rawLevel === 'ERROR'
            ? rawLevel
            : 'INFO';
        return {
          id: asString(l.id, `log-${idx}`),
          level,
          symbol: asOptionalString(l.symbol),
          message: asString(l.message),
          timestamp: parseTimestampMs(l.timestamp ?? l.time),
        };
      })
    : [];

  if (accountId) {
    setAccountRuntimeSummary(exchange, mode, accountId, {
      bot_running: Boolean(d.bot_running),
      bot_paused_by_user: Boolean(d.bot_paused_by_user),
      active_symbol_count: pairPositions.length,
      total_net_pnl: pnlSummary.total_net_pnl,
    });
  }

  return {
    account_id: accountId,
    exchange,
    mode,
    symbol: asString(d.symbol, querySymbol).toUpperCase(),
    balance_usdt: balanceUsdt,
    balance_observed_at: parseTimestampMs(d.balance_observed_at),
    bot_running: Boolean(d.bot_running),
    bot_paused_by_user: Boolean(d.bot_paused_by_user),
    split_strategies: Boolean(d.split_strategies),
    default_close_fee_rate: defaultCloseFeeRate,
    close_fee_rates: closeFeeRates,
    settings: adaptSettingsSummary(d.settings, accountId),
    pnl_summary: pnlSummary,
    pair_positions: pairPositions,
    position_strategies: positionStrategies,
    recent_fills: recentFills,
    all_fills: allFills,
    cycles,
    logs,
    stream_status: d.stream_status ? adaptStreamStatusResponse(d.stream_status) : undefined,
  };
}

export function adaptStrategyAllocationResponse(raw: unknown): StrategyAllocationResponse {
  const a = asRecord(raw) ?? {};
  return {
    configured: Boolean(a.configured),
    capital: asString(a.capital, '0'),
    total_units: asNumber(a.total_units, 100),
    unit_usdt: asString(a.unit_usdt, '0'),
    zone_units: asNumber(a.zone_units, 0),
    trend_units: asNumber(a.trend_units, 0),
    zone_paused: Boolean(a.zone_paused ?? false),
    trend_paused: Boolean(a.trend_paused ?? true),
    trend_emergency: Boolean(a.trend_emergency ?? false),
    zone: Array.isArray(a.zone) ? a.zone.map(adaptZoneSymbolFromLive) : [],
    trend: Array.isArray(a.trend) ? a.trend.map(adaptTrendSymbolFromLive) : [],
  };
}

export function adaptFillsCursorPage(raw: unknown): FillsCursorPage {
  const r = asRecord(raw) ?? {};
  const list = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.fills)
      ? r.fills
      : [];
  const items = list.map((item, idx) => adaptFillRecord(item, idx));

  let nextCursor: FillsCursorPage['next_cursor'] = null;
  const rawCursor = asRecord(r.next_cursor);
  if (rawCursor && rawCursor.event_time != null && rawCursor.id != null) {
    const id = asString(rawCursor.id);
    const eventTimeMs = parseTimestampMs(rawCursor.event_time);
    if (typeof rawCursor.event_time === 'string') {
      rememberCursor(eventTimeMs, id, rawCursor.event_time);
    }
    nextCursor = { event_time: eventTimeMs, id };
  }

  return {
    items,
    has_more: typeof r.has_more === 'boolean' ? r.has_more : nextCursor !== null,
    next_cursor: nextCursor,
  };
}

export function adaptPositionHistoryResponse(
  raw: unknown,
): { items: PositionHistoryRecord[] } {
  const r = asRecord(raw) ?? {};
  const list = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.positions)
      ? r.positions
      : [];

  const items: PositionHistoryRecord[] = list.map((entry, idx) => {
    const p = asRecord(entry) ?? {};
    return {
      id: asString(p.id, `pos-hist-${idx}`),
      symbol: asString(p.symbol).toUpperCase(),
      side:
        asString(p.side ?? p.position_side, 'LONG').toUpperCase() === 'SHORT'
          ? 'SHORT'
          : 'LONG',
      entry_price: asOptionalString(p.entry_price),
      exit_price: asOptionalString(p.exit_price),
      quantity: asString(p.quantity ?? p.closed_quantity, '0'),
      realized_pnl: asString(p.realized_pnl ?? p.gross_realized, '0'),
      commission: asString(p.commission ?? p.usdt_fees, '0'),
      net_pnl: asString(p.net_pnl ?? p.realized_net, '0'),
      opened_at: parseTimestampMs(p.opened_at),
      closed_at: parseTimestampMs(p.closed_at),
      strategy: (asOptionalString(p.strategy) as PositionHistoryRecord['strategy']) ?? undefined,
      close_reason: asOptionalString(p.close_reason),
      recovery_round: p.recovery_round != null ? asNumber(p.recovery_round) : null,
      complete: typeof p.complete === 'boolean' ? p.complete : undefined,
    };
  });

  return { items };
}

function adaptOrderRecord(raw: unknown, source: 'realtime' | 'rest', idx: number): OrderRecord {
  const o = asRecord(raw) ?? {};
  const exchangeOrderId = asString(o.exchange_order_id);
  const id =
    asString(o.id) ||
    exchangeOrderId ||
    asString(o.client_order_id) ||
    `${source}-ord-${idx}`;

  return {
    id,
    exchange_order_id: exchangeOrderId || id,
    client_order_id: asOptionalString(o.client_order_id),
    symbol: asString(o.symbol).toUpperCase(),
    side: asString(o.side, 'BUY').toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
    position_side:
      o.position_side != null
        ? asString(o.position_side).toUpperCase() === 'SHORT'
          ? 'SHORT'
          : 'LONG'
        : undefined,
    type: asOptionalString(o.type),
    status: asString(o.status, 'UNKNOWN'),
    price: asOptionalString(o.price),
    quantity: asString(o.quantity ?? o.original_quantity, '0'),
    filled_quantity: asString(o.filled_quantity, '0'),
    source: (asOptionalString(o.source) as 'realtime' | 'rest') ?? source,
    updated_at: parseTimestampMs(
      o.updated_at ?? o.exchange_updated_at ?? o.event_time ?? o.observed_at ?? o.exchange_created_at,
    ),
  };
}

function enrichOrderWithExactFills(
  order: OrderRecord,
  fillsByOrderId: Map<string, FillRecord[]>,
): OrderRecord {
  if (!order.exchange_order_id) return order;
  const matched = fillsByOrderId.get(order.exchange_order_id);
  if (!matched || matched.length === 0) return order;

  let filledQty: Decimal;
  try {
    filledQty = new Decimal(order.filled_quantity);
  } catch {
    return order;
  }
  if (!filledQty.isFinite() || filledQty.lte(0)) return order;

  let totalQty = new Decimal(0);
  let weightedNotional = new Decimal(0);
  const actions = new Set<string>();

  for (const fill of matched) {
    try {
      const q = new Decimal(fill.quantity);
      const p = new Decimal(fill.price);
      if (!q.isFinite() || !p.isFinite() || q.lte(0) || p.lte(0)) {
        return order;
      }
      totalQty = totalQty.plus(q);
      weightedNotional = weightedNotional.plus(p.mul(q));
      if (fill.order_action) {
        actions.add(fill.order_action);
      }
    } catch {
      return order;
    }
  }

  // Exact coverage guard: only attach executed_avg_price when matched fills account for 100% of filled_quantity
  if (!totalQty.eq(filledQty)) {
    return order;
  }

  return {
    ...order,
    executed_avg_price: weightedNotional.div(totalQty).toFixed(),
    executed_fill_count: matched.length,
    order_action: actions.size === 1 ? Array.from(actions)[0] : null,
  };
}

function adaptIncomeRecord(raw: unknown, idx: number, fallbackType = 'INCOME'): IncomeRecord {
  const i = asRecord(raw) ?? {};
  return {
    id: asString(i.id ?? i.exchange_transaction_id, `inc-${idx}`),
    symbol: asString(i.symbol).toUpperCase(),
    income_type: asString(i.income_type, fallbackType),
    income: asString(i.income ?? i.amount, '0'),
    asset: asString(i.asset, 'USDT'),
    event_time: parseTimestampMs(i.event_time),
  };
}

export function adaptHistoryResponse(raw: unknown): HistoryResponse {
  const r = asRecord(raw) ?? {};
  const fills = Array.isArray(r.fills)
    ? r.fills.map((item, idx) => adaptFillRecord(item, idx))
    : [];

  const fillsByOrderId = new Map<string, FillRecord[]>();
  for (const fill of fills) {
    if (!fill.exchange_order_id) continue;
    const list = fillsByOrderId.get(fill.exchange_order_id);
    if (list) {
      list.push(fill);
    } else {
      fillsByOrderId.set(fill.exchange_order_id, [fill]);
    }
  }

  return {
    fills,
    orders: Array.isArray(r.orders)
      ? r.orders.map((item, idx) =>
          enrichOrderWithExactFills(adaptOrderRecord(item, 'realtime', idx), fillsByOrderId),
        )
      : [],
    rest_orders: Array.isArray(r.rest_orders)
      ? r.rest_orders.map((item, idx) =>
          enrichOrderWithExactFills(adaptOrderRecord(item, 'rest', idx), fillsByOrderId),
        )
      : [],
    income: Array.isArray(r.income)
      ? r.income.map((item, idx) => adaptIncomeRecord(item, idx))
      : [],
  };
}

export function adaptStrategyHistoryResponse(
  raw: unknown,
  strategy: Exclude<StrategyAttributionMode, 'all'>,
): StrategyHistoryResponse {
  const r = asRecord(raw) ?? {};
  const s = asRecord(r.summary) ?? {};
  const fills = Array.isArray(r.fills)
    ? r.fills.map((item, idx) => adaptFillRecord(item, idx))
    : [];
  const funding = Array.isArray(r.funding)
    ? r.funding.map((item, idx) => adaptIncomeRecord(item, idx, 'FUNDING_FEE'))
    : [];

  let positions: PairPosition[] = [];
  if (Array.isArray(r.positions)) {
    const first = asRecord(r.positions[0]);
    if (first && ('long' in first || 'short' in first)) {
      positions = r.positions as PairPosition[];
    } else {
      // Group flat strategy positions by symbol into PairPosition[]
      const bySymbol = new Map<string, PairPosition>();
      for (const rawPos of r.positions) {
        const p = asRecord(rawPos);
        if (!p) continue;
        const sym = asString(p.symbol).toUpperCase();
        if (!sym) continue;
        const side: PositionSide =
          asString(p.position_side ?? p.side, 'LONG').toUpperCase() === 'SHORT'
            ? 'SHORT'
            : 'LONG';
        const existing = bySymbol.get(sym) ?? {
          symbol: sym,
          strategy: strategy === 'trend' ? 'trend' : 'zone',
          long: null,
          short: null,
          updated_at: parseTimestampMs(p.event_time),
        };
        const leg: PositionLeg = {
          side,
          quantity: asString(p.quantity, '0'),
          entry_price: asString(p.entry_price, '0'),
          exchange_unrealized_pnl: asOptionalString(
            p.unrealized_pnl ?? p.exchange_unrealized_pnl,
          ),
        };
        if (side === 'LONG') {
          existing.long = leg;
        } else {
          existing.short = leg;
        }
        bySymbol.set(sym, existing);
      }
      positions = Array.from(bySymbol.values());
    }
  }

  return {
    strategy,
    truncated: Boolean(r.truncated),
    summary: {
      net_realized_pnl: asString(s.net_realized_pnl ?? s.net, '0'),
      realized_pnl: asString(s.realized_pnl ?? s.gross, '0'),
      commission: asString(s.commission ?? s.fees, '0'),
      funding: asString(s.funding, '0'),
    },
    fills,
    positions,
    funding,
  };
}

export function adaptReconciliationResponse(raw: unknown): ReconciliationResponse {
  const r = asRecord(raw) ?? {};
  const rawList = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.reports)
      ? r.reports
      : [];

  let balanceSnapshot: ReconciliationResponse['balance_snapshot'] = undefined;
  const topBal = asRecord(r.balance_snapshot);
  if (topBal) {
    balanceSnapshot = {
      available_usd: asOptionalString(topBal.available_usd),
      margin_mode: asOptionalString(topBal.margin_mode),
    };
  }

  const items: ReconciliationItem[] = rawList.map((entry) => {
    const item = asRecord(entry) ?? {};
    const details = asRecord(item.details) ?? {};

    if (!balanceSnapshot) {
      const nestedBal = asRecord(details.balance_snapshot);
      if (nestedBal) {
        balanceSnapshot = {
          available_usd: asOptionalString(nestedBal.available_usd),
          margin_mode: asOptionalString(nestedBal.margin_mode),
        };
      }
    }

    const reasons = Array.isArray(details.reasons)
      ? details.reasons.map((x) => String(x))
      : [];

    const posMismatches = asRecord(details.position_mismatches);
    const hasPosMismatch = posMismatches ? Object.keys(posMismatches).length > 0 : false;
    const currentIssues = Array.isArray(details.current_issues)
      ? details.current_issues
      : [];
    const hasReasonMismatch = reasons.some(
      (reason) =>
        reason.includes('mismatch') ||
        reason.includes('missing') ||
        reason.includes('error'),
    );

    const status: 'matched' | 'mismatch' =
      item.status === 'matched' || item.status === 'mismatch'
        ? item.status
        : details.current_verified === false ||
            hasPosMismatch ||
            currentIssues.length > 0 ||
            hasReasonMismatch
          ? 'mismatch'
          : 'matched';

    const posSnap = asRecord(details.position_snapshot);
    const positions = Array.isArray(posSnap?.positions)
      ? posSnap.positions.map((rawPos) => {
          const pos = asRecord(rawPos) ?? {};
          return {
            side:
              asString(pos.side ?? pos.position_side, 'LONG').toUpperCase() === 'SHORT'
                ? ('SHORT' as PositionSide)
                : ('LONG' as PositionSide),
            quantity: asString(pos.quantity, '0'),
            entry_price: asOptionalString(pos.entry_price) ?? undefined,
          };
        })
      : undefined;

    return {
      symbol: asString(item.symbol).toUpperCase(),
      status,
      details: {
        reasons,
        position_snapshot: positions ? { positions } : undefined,
      },
      updated_at: parseTimestampMs(item.updated_at ?? item.observed_at ?? item.recorded_at),
    };
  });

  return {
    balance_snapshot: balanceSnapshot,
    items,
  };
}

export function adaptHistoryRecoveryResponse(
  raw: unknown,
  endpoint = '/history-recovery',
): HistoryRecoveryResponse {
  const r = asRecord(raw) ?? {};
  const runs: RecoveryRun[] = Array.isArray(r.runs)
    ? r.runs.map((entry, idx) => {
        const run = asRecord(entry) ?? {};
        const counts = asRecord(run.counts) ?? {};
        const recovered =
          run.recovered_fills != null
            ? asNumber(run.recovered_fills, 0)
            : asNumber(counts.fills_added, 0) +
              asNumber(counts.income_added, 0) +
              asNumber(counts.observations_changed, 0);
        const kind = asOptionalString(run.kind);
        return {
          id: asString(run.id, `run-${asString(run.symbol)}-${kind ?? idx}-${idx}`),
          symbol: asString(run.symbol).toUpperCase(),
          status: asString(run.status, 'unknown'),
          recovered_fills: recovered,
          started_at: parseTimestampMs(run.started_at),
          finished_at: run.finished_at ? parseTimestampMs(run.finished_at) : null,
          detail: asOptionalString(run.detail ?? run.reason) ?? kind,
        };
      })
    : [];

  const unresolvedGaps: UnresolvedGap[] = Array.isArray(r.unresolved_gaps)
    ? r.unresolved_gaps.map((entry, idx) => {
        const g = asRecord(entry) ?? {};
        if (!g.symbol && !g.reason) {
          emitLiveSchemaWarning({
            endpoint,
            reason: 'unexpected_unresolved_gap_shape',
            missingKeys: ['symbol', 'reason'],
          });
        }
        return {
          id: asString(g.id, `gap-${idx}`),
          symbol: asString(g.symbol).toUpperCase(),
          from_time: parseTimestampMs(g.from_time ?? g.start_ms ?? g.started_at),
          to_time: parseTimestampMs(g.to_time ?? g.end_ms ?? g.finished_at),
          reason: asString(g.reason, 'unverified_window'),
          detected_at: parseTimestampMs(g.detected_at ?? g.observed_at),
        };
      })
    : [];

  return { runs, unresolved_gaps: unresolvedGaps };
}

export function adaptOrderRecoveryResponse(
  raw: unknown,
  endpoint = '/order-recovery',
): OrderRecoveryResponse {
  const r = asRecord(raw) ?? {};
  const list = Array.isArray(r.orders) ? r.orders : [];
  const orders: OrderRecoveryItem[] = list.map((entry, idx) => {
    const o = asRecord(entry) ?? {};
    const missing: string[] = [];
    if (!o.symbol) missing.push('symbol');
    if (!o.exchange_order_id && !o.id) missing.push('exchange_order_id');
    if (missing.length > 0) {
      emitLiveSchemaWarning({
        endpoint,
        reason: 'unexpected_order_recovery_shape',
        missingKeys: missing,
      });
    }
    return {
      id: asString(o.id ?? o.exchange_order_id, `ord-rec-${idx}`),
      symbol: asString(o.symbol).toUpperCase(),
      exchange_order_id: asString(o.exchange_order_id ?? o.id),
      quantity: asString(o.quantity ?? o.original_quantity, '0'),
      observed_filled_quantity: asOptionalString(
        o.observed_filled_quantity ?? o.filled_quantity,
      ),
      status: asString(o.status, 'UNKNOWN'),
      observed_exchange_status: asOptionalString(o.observed_exchange_status),
      comparison: asOptionalString(o.comparison),
      stream_status: asOptionalString(o.stream_status),
      last_recovery_result: asOptionalString(o.last_recovery_result),
      updated_at: parseTimestampMs(o.updated_at ?? o.observed_at ?? o.event_time),
    };
  });
  return { orders };
}

export function adaptCandleBar(raw: unknown): CandleBar | null {
  const c = asRecord(raw);
  if (!c) return null;
  const timeRaw = asNumber(c.time, NaN);
  const open = asNumber(c.open, NaN);
  const high = asNumber(c.high, NaN);
  const low = asNumber(c.low, NaN);
  const close = asNumber(c.close, NaN);
  if (![timeRaw, open, high, low, close].every(Number.isFinite)) {
    return null;
  }
  const timeSec = timeRaw > 1e11 ? Math.floor(timeRaw / 1000) : Math.floor(timeRaw);
  const volume = c.volume != null ? asNumber(c.volume, NaN) : undefined;
  return {
    time: timeSec,
    open,
    high,
    low,
    close,
    volume: volume !== undefined && Number.isFinite(volume) ? volume : undefined,
    closed: typeof c.closed === 'boolean' ? c.closed : undefined,
  };
}

export function adaptCandlesResponse(raw: unknown): { candles: CandleBar[] } {
  const r = asRecord(raw) ?? {};
  const rawCandles = Array.isArray(r.candles) ? r.candles : [];
  const candles: CandleBar[] = [];
  for (const item of rawCandles) {
    const bar = adaptCandleBar(item);
    if (bar) candles.push(bar);
  }
  return { candles };
}

export function adaptOrderbookResponse(raw: unknown): OrderbookSnapshot {
  const r = asRecord(raw) ?? {};
  const inner = asRecord(r.data) ?? r;
  const normalizeSide = (levels: unknown): [string, string][] => {
    if (!Array.isArray(levels)) return [];
    return levels
      .filter((lvl): lvl is unknown[] => Array.isArray(lvl) && lvl.length >= 2)
      .map((lvl) => [asString(lvl[0], '0'), asString(lvl[1], '0')]);
  };
  return {
    symbol: asString(r.symbol).toUpperCase(),
    exchange_time: parseTimestampMs(r.exchange_time),
    asks: normalizeSide(inner.asks),
    bids: normalizeSide(inner.bids),
  };
}

export function adaptInstrumentsResponse(raw: unknown): InstrumentsResponse {
  const r = asRecord(raw) ?? {};
  const rawIntervals = Array.isArray(r.supported_intervals)
    ? r.supported_intervals
    : Array.isArray(r.intervals)
      ? r.intervals
      : ['1m', '5m', '15m', '1h', '4h', '1d'];
  const instruments: InstrumentInfo[] = Array.isArray(r.instruments)
    ? r.instruments.map((entry) => {
        const inst = asRecord(entry) ?? {};
        const symbol = asString(inst.symbol).toUpperCase();
        return {
          symbol,
          base_asset: asString(inst.base_asset, symbol.replace(/USDT$/, '')),
          quote_asset: asString(inst.quote_asset, 'USDT'),
          category: asOptionalString(inst.category) ?? 'crypto',
          contract_type: asOptionalString(inst.contract_type) ?? undefined,
          max_leverage: inst.max_leverage != null ? asNumber(inst.max_leverage) : undefined,
          min_leverage: inst.min_leverage != null ? asNumber(inst.min_leverage) : undefined,
        };
      })
    : [];

  return {
    market_source: asString(r.market_source, 'live'),
    supported_intervals: rawIntervals.map((i) => String(i) as CandleInterval),
    instruments,
  };
}

export function adaptWatchlistResponse(raw: unknown): { items: WatchlistItem[] } {
  const r = asRecord(raw) ?? {};
  const rawItems = Array.isArray(r.items) ? r.items : [];
  const items: WatchlistItem[] = rawItems.map((entry) => {
    const item = asRecord(entry) ?? {};
    return {
      symbol: asString(item.symbol).toUpperCase(),
      favorite: Boolean(item.favorite ?? item.is_favorite),
      added_at: parseTimestampMs(item.added_at ?? item.created_at),
    };
  });
  return { items };
}

const VALID_NOTIF_STATUSES = new Set<NotificationStatusCode>([
  'idle',
  'sending',
  'sent',
  'failed',
  'missing_token',
  'missing_scope',
  'no_channels',
  'partial',
  'invalid_token',
]);

function makeDefaultNotification(
  provider: 'telegram' | 'slack',
): NotificationProviderConfig {
  return {
    provider,
    enabled: false,
    interval_minutes: 0,
    chat_id: provider === 'telegram' ? '' : undefined,
    channel_id: provider === 'slack' ? '' : undefined,
    has_token: false,
    last_status: 'idle',
    last_sent_at: null,
    last_error: null,
  };
}

export function adaptNotificationProviderResponse(
  raw: unknown,
  fallbackProvider: 'telegram' | 'slack',
  endpoint = '/notifications',
): NotificationProviderConfig {
  const n = asRecord(raw);
  if (!n) {
    emitLiveSchemaWarning({
      endpoint,
      reason: 'unexpected_notification_provider_shape',
    });
    return makeDefaultNotification(fallbackProvider);
  }
  const provider =
    n.provider === 'slack' || n.provider === 'telegram' ? n.provider : fallbackProvider;
  const intervalMinutes = asNumber(n.interval_minutes, 0);
  const rawStatus = asString(n.last_status, 'idle') as NotificationStatusCode;
  const lastStatus: NotificationStatusCode = VALID_NOTIF_STATUSES.has(rawStatus)
    ? rawStatus
    : 'idle';
  const destination = asString(n.destination);

  return {
    provider,
    enabled: typeof n.enabled === 'boolean' ? n.enabled : intervalMinutes > 0,
    interval_minutes: intervalMinutes,
    chat_id:
      provider === 'telegram' ? asString(n.chat_id ?? destination) : undefined,
    channel_id:
      provider === 'slack' ? asString(n.channel_id ?? destination) : undefined,
    has_token: Boolean(n.has_token ?? n.token_configured),
    last_status: lastStatus,
    last_sent_at: n.last_sent_at ? parseTimestampMs(n.last_sent_at) : null,
    last_error: asOptionalString(n.last_error),
  };
}

export function adaptNotificationsResponse(
  raw: unknown,
  endpoint = '/notifications',
): NotificationsResponse {
  if (Array.isArray(raw)) {
    let telegram = makeDefaultNotification('telegram');
    let slack = makeDefaultNotification('slack');
    let matchedAny = false;
    for (const item of raw) {
      const rec = asRecord(item);
      if (rec?.provider === 'telegram') {
        telegram = adaptNotificationProviderResponse(rec, 'telegram', endpoint);
        matchedAny = true;
      } else if (rec?.provider === 'slack') {
        slack = adaptNotificationProviderResponse(rec, 'slack', endpoint);
        matchedAny = true;
      }
    }
    if (raw.length > 0 && !matchedAny) {
      emitLiveSchemaWarning({
        endpoint,
        reason: 'unexpected_notifications_array_items',
        missingKeys: ['provider'],
      });
    }
    return { telegram, slack };
  }

  const r = asRecord(raw);
  if (r && (r.telegram || r.slack)) {
    return {
      telegram: adaptNotificationProviderResponse(r.telegram, 'telegram', endpoint),
      slack: adaptNotificationProviderResponse(r.slack, 'slack', endpoint),
    };
  }

  emitLiveSchemaWarning({
    endpoint,
    reason: 'unexpected_notifications_shape',
    missingKeys: ['telegram', 'slack'],
  });
  return {
    telegram: makeDefaultNotification('telegram'),
    slack: makeDefaultNotification('slack'),
  };
}

export function adaptEmergencyCloseResponse(raw: unknown): Partial<EmergencyCloseState> {
  const r = asRecord(raw) ?? {};
  return {
    phase: (asOptionalString(r.phase) as EmergencyCloseState['phase']) ?? undefined,
    pending: typeof r.pending === 'boolean' ? r.pending : undefined,
    engaged: typeof r.engaged === 'boolean' ? r.engaged : undefined,
    completed_at: r.completed_at ? parseTimestampMs(r.completed_at) : null,
    detail: asOptionalString(r.detail ?? r.message),
    error: asOptionalString(r.error),
  };
}

export function adaptSsePositionPayload(
  raw: unknown,
  endpoint = '/positions/stream',
): unknown {
  const r = asRecord(raw);
  if (!r) {
    emitLiveSchemaWarning({
      endpoint,
      reason: 'unexpected_sse_frame',
    });
    return raw;
  }

  const hasKnownKey =
    'positions' in r ||
    'pair_positions' in r ||
    'observed_at' in r ||
    'type' in r ||
    'heartbeat' in r;
  if (!hasKnownKey) {
    emitLiveSchemaWarning({
      endpoint,
      reason: 'unrecognized_sse_payload_keys',
      missingKeys: ['positions', 'observed_at'],
    });
  }

  const positionsList = Array.isArray(r.positions)
    ? r.positions
    : Array.isArray(r.pair_positions)
      ? r.pair_positions
      : undefined;

  if (!positionsList) {
    return r;
  }

  const normalizedPositions: PairPosition[] = positionsList.map((rawPair) => {
    const p = asRecord(rawPair) ?? {};
    const sym = asString(p.symbol).toUpperCase();
    return {
      symbol: sym,
      strategy: (asOptionalString(p.strategy) as PairPosition['strategy']) ?? undefined,
      leverage: p.leverage != null ? asNumber(p.leverage) : undefined,
      long: adaptPositionLeg(p.long, 'LONG'),
      short: adaptPositionLeg(p.short, 'SHORT'),
      take_profit_long: asOptionalString(p.take_profit_long),
      take_profit_short: asOptionalString(p.take_profit_short),
      add_long: asOptionalString(p.add_long),
      add_short: asOptionalString(p.add_short),
      updated_at: parseTimestampMs(p.updated_at ?? p.observed_at ?? r.observed_at),
    };
  });

  return {
    ...r,
    positions: normalizedPositions,
    observed_at: r.observed_at ? parseTimestampMs(r.observed_at) : Date.now(),
  };
}

function serializeZoneToLive(z: ZoneSymbolConfig): JsonRecord {
  return {
    symbol: z.symbol.toUpperCase(),
    allocated_units: String(z.allocated_units),
    leverage: z.leverage ?? 10,
    multiplier: String(z.martingale_multiplier || '1.4'),
    zone_width: pctToFractionString(z.zone_gap_pct, `${z.symbol} 존 간격`),
    individual_target: pctToFractionString(z.target_profit_pct, `${z.symbol} 익절 목표`),
    ...(z.cycle_target ? { cycle_target: z.cycle_target } : {}),
    ...(z.exit_width ? { exit_width: z.exit_width } : {}),
  };
}

function serializeTrendToLive(t: TrendSymbolConfig): JsonRecord {
  const allocated = new Decimal(t.allocated_units || 0);
  const orderUnits = t.order_units != null ? new Decimal(t.order_units) : Decimal.min(allocated, 5);
  return {
    symbol: t.symbol.toUpperCase(),
    allocated_units: allocated.toFixed(),
    leverage: t.leverage ?? 5,
    order_units: Decimal.min(allocated, orderUnits).toFixed(),
    take_profit: pctToFractionString(t.trend_tp_pct, `${t.symbol} 추세 익절 목표`),
  };
}

export interface RewrittenRequest {
  url: string;
  body?: BodyInit | null;
  headers?: Headers;
}

/**
 * Rewrites canonical frontend paths & JSON request bodies to match the live backend contract.
 */
export function rewriteLiveRequest(
  rawUrl: string,
  method: string,
  init: RequestInit = {},
): RewrittenRequest {
  const upperMethod = method.toUpperCase();
  const parsed = new URL(rawUrl, 'http://localhost');
  let pathname = parsed.pathname;
  let body = init.body;
  const headers = new Headers(init.headers);

  // 1. Path rewrites for live backend bot control & cursor pagination
  if (upperMethod === 'POST') {
    pathname = pathname
      .replace(/^(\/api\/accounts\/[^/]+)\/bot\/pause$/, '$1/bot/stop')
      .replace(/^(\/api\/accounts\/[^/]+)\/strategies\/zone\/start$/, '$1/bot/start')
      .replace(/^(\/api\/accounts\/[^/]+)\/strategies\/zone\/pause$/, '$1/bot/stop')
      .replace(/^(\/api\/accounts\/[^/]+)\/strategies\/trend\/pause$/, '$1/strategies/trend/stop');
  }

  if (upperMethod === 'GET' && /^\/api\/accounts\/[^/]+\/history\/fills$/.test(pathname)) {
    const cursorTime = parsed.searchParams.get('cursor_time');
    const cursorId = parsed.searchParams.get('cursor_id');
    if (cursorTime) {
      parsed.searchParams.set('cursor_time', resolveCursorTimeParam(cursorTime, cursorId));
    }
  }

  const parseBodyJson = (): JsonRecord | null => {
    if (typeof body !== 'string' || !body.trim()) return null;
    try {
      return asRecord(JSON.parse(body));
    } catch {
      return null;
    }
  };

  const setJsonBody = (payload: JsonRecord) => {
    body = JSON.stringify(payload);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  };

  // 2. Payload serialization for the 6 verified write endpoints
  if (upperMethod === 'POST' && pathname === '/api/accounts/probe') {
    const json = parseBodyJson();
    if (json) {
      setJsonBody({
        exchange: json.exchange,
        mode: json.mode,
        api_key: json.api_key,
        secret: json.secret ?? json.api_secret,
      });
    }
  } else if (upperMethod === 'POST' && pathname === '/api/accounts') {
    const json = parseBodyJson();
    if (json) {
      setJsonBody({
        exchange: json.exchange,
        mode: json.mode,
        label: json.label,
        api_key: json.api_key,
        secret: json.secret ?? json.api_secret,
        confirmed_alias: json.confirmed_alias,
        confirmation: json.confirmation,
      });
    }
  } else if (
    upperMethod === 'PUT' &&
    /^\/api\/accounts\/[^/]+\/strategy-allocations$/.test(pathname)
  ) {
    const json = parseBodyJson();
    if (json) {
      const zoneArr = Array.isArray(json.zone)
        ? (json.zone as ZoneSymbolConfig[]).filter((z) => z.enabled !== false).map(serializeZoneToLive)
        : [];
      const trendArr = Array.isArray(json.trend)
        ? (json.trend as TrendSymbolConfig[]).filter((t) => t.enabled !== false).map(serializeTrendToLive)
        : [];
      setJsonBody({
        capital: asString(json.capital, '0'),
        total_units: asNumber(json.total_units, 100),
        zone_units: asNumber(json.zone_units, 0),
        trend_units: asNumber(json.trend_units, 0),
        zone: zoneArr,
        trend: trendArr,
      });
    }
  } else if (upperMethod === 'PUT' && /^\/api\/accounts\/([^/]+)\/settings$/.test(pathname)) {
    const accId = pathname.match(/^\/api\/accounts\/([^/]+)\/settings$/)?.[1] ?? '';
    const json = parseBodyJson();
    if (json) {
      const modeParam = (parsed.searchParams.get('mode') ?? asString(json.mode, 'demo')) as TradingMode;
      const exchangeParam = (parsed.searchParams.get('exchange') ??
        asString(json.exchange, 'binance')) as ExchangeId;

      if (json.symbols && !Array.isArray(json.symbols)) {
        const symRecord = asRecord(json.symbols) ?? {};
        const symbolsArr = Object.values(symRecord)
          .map((item) => item as ZoneSymbolConfig)
          .filter((z) => z.enabled !== false)
          .map(serializeZoneToLive);
        setJsonBody({
          mode: modeParam,
          exchange: exchangeParam,
          capital: asString(json.capital, '0'),
          total_units: asNumber(json.total_units, 100),
          symbols: symbolsArr,
        });
      } else if (typeof json.symbol === 'string') {
        // Inline single-symbol Zone update from SymbolDetailPage: merge with cached settings
        const cached = cachedSettingsByAccount.get(accId);
        const targetSym = json.symbol.toUpperCase();
        const mergedMap: Record<string, ZoneSymbolConfig> = { ...(cached?.symbols ?? {}) };
        mergedMap[targetSym] = {
          ...(mergedMap[targetSym] ?? {
            symbol: targetSym,
            enabled: true,
            allocated_units: 10,
            zone_gap_pct: '0.5',
            target_profit_pct: '1.5',
            martingale_multiplier: '1.4',
            leverage: 10,
          }),
          symbol: targetSym,
          enabled: asNumber(json.allocated_units, 0) > 0,
          allocated_units: asNumber(json.allocated_units, 10),
          zone_gap_pct: asString(json.zone_gap_pct, '0.5'),
          target_profit_pct: asString(json.target_profit_pct, '1.5'),
          martingale_multiplier: asString(json.martingale_multiplier, '1.4'),
        };
        const symbolsArr = Object.values(mergedMap)
          .filter((z) => z.enabled !== false)
          .map(serializeZoneToLive);
        setJsonBody({
          mode: modeParam,
          exchange: exchangeParam,
          capital: cached?.capital ?? '1000',
          total_units: cached?.total_units ?? 100,
          symbols: symbolsArr,
        });
      }
    }
  } else if (
    upperMethod === 'PUT' &&
    /^\/api\/accounts\/[^/]+\/notifications\/(telegram|slack)$/.test(pathname)
  ) {
    const provider = pathname.endsWith('/telegram') ? 'telegram' : 'slack';
    const json = parseBodyJson();
    if (json) {
      const enabled = json.enabled !== false;
      const interval = enabled ? asNumber(json.interval_minutes, 0) : 0;
      const destination = asString(
        json.destination ?? (provider === 'telegram' ? json.chat_id : json.channel_id),
      ).trim();
      setJsonBody({
        destination,
        interval_minutes: interval,
      });
    }
  } else if (upperMethod === 'PUT' && /^\/api\/watchlist\/([^/]+)$/.test(pathname)) {
    const sym = decodeURIComponent(
      pathname.match(/^\/api\/watchlist\/([^/]+)$/)?.[1] ?? '',
    ).toUpperCase();
    const json = parseBodyJson();
    if (!json) {
      setJsonBody({
        base_asset: sym.replace(/USDT$/, ''),
        category: 'crypto',
      });
    }
  } else if (
    upperMethod === 'PATCH' &&
    /^\/api\/watchlist\/[^/]+\/favorite$/.test(pathname)
  ) {
    const json = parseBodyJson();
    if (json) {
      setJsonBody({
        is_favorite: Boolean(json.is_favorite ?? json.favorite),
        ...(json.base_asset ? { base_asset: json.base_asset } : {}),
        ...(json.category ? { category: json.category } : {}),
      });
    }
  }

  const finalUrl = parsed.search ? `${pathname}${parsed.search}` : pathname;
  return { url: finalUrl, body, headers };
}

/**
 * Adapts a parsed JSON response from the live backend into the canonical `domain.ts` contract.
 */
export function adaptLiveJsonResponse(
  rawUrl: string,
  method: string,
  parsedJson: unknown,
): unknown {
  const upperMethod = method.toUpperCase();
  const parsed = new URL(rawUrl, 'http://localhost');
  const pathname = parsed.pathname;

  if (pathname === '/api/accounts' && upperMethod === 'GET') {
    return adaptAccountsResponse(parsedJson);
  }
  if (pathname === '/api/accounts/probe' && upperMethod === 'POST') {
    return adaptAccountProbeResponse(parsedJson);
  }
  if (pathname === '/api/accounts' && upperMethod === 'POST') {
    return adaptSingleAccountResponse(parsedJson);
  }

  if (pathname === '/api/market/candles' && upperMethod === 'GET') {
    return adaptCandlesResponse(parsedJson);
  }
  if (pathname === '/api/market/orderbook' && upperMethod === 'GET') {
    return adaptOrderbookResponse(parsedJson);
  }
  if (pathname === '/api/market/instruments' && upperMethod === 'GET') {
    return adaptInstrumentsResponse(parsedJson);
  }
  if (pathname === '/api/watchlist' && upperMethod === 'GET') {
    return adaptWatchlistResponse(parsedJson);
  }

  const accMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/(.+)$/);
  if (accMatch) {
    const accountId = accMatch[1];
    const subPath = accMatch[2];

    if (subPath === 'market-marks' && upperMethod === 'GET') {
      return adaptMarketMarksResponse(parsedJson);
    }
    if (subPath === 'dashboard' && upperMethod === 'GET') {
      return adaptDashboardResponse(parsedJson, parsed.searchParams.get('symbol') ?? 'BTCUSDT');
    }
    if (subPath === 'settings' && upperMethod === 'GET') {
      return parsedJson ? adaptSettingsSummary(parsedJson, accountId) : null;
    }
    if (subPath === 'strategy-allocations' && (upperMethod === 'GET' || upperMethod === 'PUT')) {
      return adaptStrategyAllocationResponse(parsedJson);
    }
    if (subPath === 'history/fills' && upperMethod === 'GET') {
      return adaptFillsCursorPage(parsedJson);
    }
    if (subPath === 'position-history' && upperMethod === 'GET') {
      return adaptPositionHistoryResponse(parsedJson);
    }
    if (subPath === 'history' && upperMethod === 'GET') {
      return adaptHistoryResponse(parsedJson);
    }
    const stratHistMatch = subPath.match(/^strategies\/(zone|trend|unattributed)\/history$/);
    if (stratHistMatch && upperMethod === 'GET') {
      return adaptStrategyHistoryResponse(
        parsedJson,
        stratHistMatch[1] as Exclude<StrategyAttributionMode, 'all'>,
      );
    }
    if (subPath === 'reconciliation' && upperMethod === 'GET') {
      return adaptReconciliationResponse(parsedJson);
    }
    if (subPath === 'stream-status' && upperMethod === 'GET') {
      return adaptStreamStatusResponse(parsedJson);
    }
    if (subPath === 'history-recovery' && upperMethod === 'GET') {
      return adaptHistoryRecoveryResponse(parsedJson, pathname);
    }
    if (subPath === 'order-recovery' && upperMethod === 'GET') {
      return adaptOrderRecoveryResponse(parsedJson, pathname);
    }
    if (subPath === 'notifications' && upperMethod === 'GET') {
      return adaptNotificationsResponse(parsedJson, pathname);
    }
    const notifPutMatch = subPath.match(/^notifications\/(telegram|slack)$/);
    if (notifPutMatch && upperMethod === 'PUT') {
      return adaptNotificationProviderResponse(
        parsedJson,
        notifPutMatch[1] as 'telegram' | 'slack',
        pathname,
      );
    }
    if (
      subPath === 'bot/emergency-close' ||
      subPath === 'strategies/zone/emergency-close'
    ) {
      return adaptEmergencyCloseResponse(parsedJson);
    }
  }

  return parsedJson;
}

/**
 * FetchTransport wrapping real `fetch` with live request rewriting and response normalization.
 * Preserves streaming SSE responses (`text/event-stream`) untouched.
 */
export function createLiveFetchTransport(
  baseFetch: FetchTransport = (input, init) => globalThis.fetch(input, init),
): FetchTransport {
  return async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init.method ?? 'GET').toUpperCase();

    const rewritten = rewriteLiveRequest(rawUrl, method, init);
    const response = await baseFetch(rewritten.url, {
      ...init,
      method,
      headers: rewritten.headers,
      body: rewritten.body,
    });

    const contentType = response.headers.get('content-type') ?? '';
    // Leave non-OK responses, SSE streams, and non-JSON responses intact
    if (!response.ok || contentType.includes('text/event-stream')) {
      return response;
    }

    const text = await response.text();
    if (!text) {
      return new Response(null, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    }

    const adapted = adaptLiveJsonResponse(rawUrl, method, parsed);
    const nextHeaders = new Headers(response.headers);
    nextHeaders.set('Content-Type', 'application/json; charset=utf-8');
    nextHeaders.delete('content-length');

    return new Response(JSON.stringify(adapted), {
      status: response.status,
      statusText: response.statusText,
      headers: nextHeaders,
    });
  };
}
