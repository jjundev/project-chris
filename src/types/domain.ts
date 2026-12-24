// Shared Domain & API Contracts for Coin Zone Recovery Web Redesign
// Phase 1 Lock: Phase 2 subagents consume these types as read-only contracts.

export type AuthRole = 'guest' | 'admin';

export interface AuthSession {
  role: AuthRole;
  username: string;
  local: boolean;
  csrf: string;
}

export type ExchangeId = 'binance' | 'bybit';
export type TradingMode = 'demo' | 'live';
export type StrategyType = 'zone' | 'trend';
export type StrategyAttributionMode = 'all' | 'zone' | 'trend' | 'unattributed';
export type PositionSide = 'LONG' | 'SHORT';

export interface AccountSummary {
  id: string;
  label: string;
  alias?: string | null;
  exchange: ExchangeId;
  mode: TradingMode;
  created_at?: string;
  bot_running?: boolean;
  bot_paused_by_user?: boolean;
  active_symbol_count?: number;
  total_net_pnl?: string | null;
}

export interface AccountProbeRequest {
  exchange: ExchangeId;
  mode: TradingMode;
  api_key: string;
  api_secret: string;
}

export interface AccountProbeResult {
  exchange: ExchangeId;
  mode: TradingMode;
  available_usdt: string;
  hedge_mode: boolean | null;
  portfolio_margin: boolean;
  trade_allowed: boolean;
  confirmed_alias: string;
  confirmation: string;
  warnings?: string[];
}

export interface AccountRegisterRequest {
  exchange: ExchangeId;
  mode: TradingMode;
  label: string;
  api_key: string;
  api_secret: string;
  confirmed_alias: string;
  confirmation: string;
}

export interface PositionLeg {
  side: PositionSide;
  quantity: string;
  entry_price: string;
  mark_price?: string | null;
  exchange_unrealized_pnl?: string | null;
  leverage?: number;
  notional?: string;
  margin?: string;
  liquidation_price?: string | null;
  take_profit_price?: string | null;
  add_price?: string | null;
}

export interface PairPosition {
  symbol: string;
  strategy?: StrategyType;
  leverage?: number;
  long?: PositionLeg | null;
  short?: PositionLeg | null;
  take_profit_long?: string | null;
  take_profit_short?: string | null;
  add_long?: string | null;
  add_short?: string | null;
  zone_gap_pct?: string | null;
  updated_at?: number;
}

export interface PnlSummary {
  gross_realized_pnl: string;
  net_realized_pnl: string;
  total_commission_paid: string;
  funding_fee: string;
  open_unrealized_pnl: string;
  expected_close_fee: string;
  total_net_pnl: string | null;
  open_position_margin: string;
  fill_count: number;
  symbol_pnl: Record<string, SymbolPnlSummary>;
}

export interface SymbolPnlSummary {
  symbol: string;
  realized_gross: string;
  realized_net: string;
  commission: string;
  funding: string;
  open_unrealized: string;
  open_net: string;
  fill_count?: number;
  tp_count?: number;
}

export interface StreamStatus {
  position_stream_connected: boolean | null;
  history_verified: boolean | null;
  last_event_at?: number | null;
  detail?: string | null;
}

export interface StrategySettingsSummary {
  capital: string;
  total_units: number;
  unit_usdt: string;
  leverage?: number;
  zone_gap_pct?: string;
  target_profit_pct?: string;
  martingale_multiplier?: string;
  symbols?: Record<string, ZoneSymbolConfig>;
}

export interface PositionStrategyInfo {
  strategy: StrategyType;
  leverage: number;
}

export interface FillRecord {
  id: string;
  trade_id?: string;
  exchange_order_id?: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  position_side: PositionSide;
  action_type: 'ENTRY' | 'CLOSE';
  order_action?: string;
  price: string;
  quantity: string;
  notional?: string;
  realized_pnl: string | null;
  net_realized_pnl: string | null;
  commission: string | null;
  commission_asset: string;
  strategy?: StrategyType | 'unattributed';
  event_time: number;
}

export interface CycleRecord {
  id: string;
  symbol: string;
  state: string | null | undefined;
  started_at?: number;
  finished_at?: number | null;
  committed_margin?: string | null;
  long_quantity?: string | null;
  short_quantity?: string | null;
  realized_pnl?: string | null;
  realized_pnl_complete?: boolean;
  steps?: number;
}

export interface SystemLogEntry {
  id: string;
  level: 'INFO' | 'TRADE' | 'CYCLE' | 'WARN' | 'ERROR';
  symbol?: string | null;
  message: string;
  timestamp: number;
}

export interface DashboardResponse {
  account_id: string;
  exchange: ExchangeId;
  mode: TradingMode;
  symbol: string;
  balance_usdt: string;
  balance_observed_at: number;
  bot_running: boolean;
  bot_paused_by_user: boolean;
  split_strategies: boolean;
  default_close_fee_rate: string;
  close_fee_rates: Record<string, string>;
  settings: StrategySettingsSummary;
  pnl_summary: PnlSummary;
  pair_positions: PairPosition[];
  position_strategies: Record<string, PositionStrategyInfo>;
  recent_fills: FillRecord[];
  all_fills: FillRecord[];
  cycles: CycleRecord[];
  logs: SystemLogEntry[];
  stream_status?: StreamStatus;
}

export interface EmergencyCloseState {
  phase: 'idle' | 'requesting' | 'pending' | 'completed' | 'unknown' | 'error';
  pending: boolean;
  engaged: boolean;
  completed_at?: number | null;
  detail?: string | null;
  error?: string | null;
}

export interface MarketMark {
  symbol: string;
  price: string;
  exchange_time: number;
  received_at: number;
  live: boolean;
}

export type CandleInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w' | '1M';

export interface CandleBar {
  time: number; // epoch seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  closed?: boolean;
}

export interface OrderbookLevel {
  price: string;
  quantity: string;
}

export interface OrderbookSnapshot {
  symbol: string;
  exchange_time: number;
  asks: [string, string][];
  bids: [string, string][];
}

export interface TickerSnapshot {
  symbol: string;
  last_price: string;
  price_change_pct?: string;
  high_24h?: string;
  low_24h?: string;
  volume_24h?: string;
  exchange_time?: number;
}

export interface InstrumentInfo {
  symbol: string;
  base_asset: string;
  quote_asset: string;
  category?: 'crypto' | 'tradfi' | string;
  contract_type?: string;
  max_leverage?: number;
  min_leverage?: number;
}

export interface InstrumentsResponse {
  market_source: string;
  supported_intervals: CandleInterval[];
  instruments: InstrumentInfo[];
}

export interface WatchlistItem {
  symbol: string;
  favorite: boolean;
  added_at?: number;
}

export interface ZoneSymbolConfig {
  symbol: string;
  enabled: boolean;
  allocated_units: number;
  zone_gap_pct: string;
  target_profit_pct: string;
  martingale_multiplier: string;
  leverage?: number;
  cycle_target?: string;
  exit_width?: string;
}

export interface TrendSymbolConfig {
  symbol: string;
  enabled: boolean;
  allocated_units: number;
  trend_tp_pct: string;
  leverage?: number;
  order_units?: number;
  candle_hours?: number;
  reason?: string | null;
  expected_units?: number | null;
  adjusted?: boolean;
}

export interface StrategyAllocationResponse {
  configured: boolean;
  capital: string;
  total_units: number;
  unit_usdt: string;
  zone_units: number;
  trend_units: number;
  zone_paused: boolean;
  trend_paused: boolean;
  trend_emergency?: boolean;
  zone: ZoneSymbolConfig[];
  trend: TrendSymbolConfig[];
}

export interface FillsCursorPage {
  items: FillRecord[];
  has_more: boolean;
  next_cursor?: {
    event_time: number;
    id: string;
  } | null;
}

export interface PositionHistoryRecord {
  id: string;
  symbol: string;
  side: PositionSide;
  entry_price?: string | null;
  exit_price?: string | null;
  quantity: string;
  realized_pnl: string;
  commission: string;
  net_pnl: string;
  opened_at: number;
  closed_at: number;
  strategy?: StrategyType | 'unattributed';
  close_reason?: string | null;
  recovery_round?: number | null;
  complete?: boolean;
}

export interface OrderRecord {
  id: string;
  exchange_order_id: string;
  client_order_id?: string | null;
  symbol: string;
  side: 'BUY' | 'SELL';
  position_side?: PositionSide;
  type?: string | null;
  status: string;
  price?: string | null;
  quantity: string;
  filled_quantity: string;
  executed_avg_price?: string | null;
  executed_fill_count?: number;
  order_action?: string | null;
  source?: 'realtime' | 'rest';
  updated_at: number;
}

export interface IncomeRecord {
  id: string;
  symbol: string;
  income_type: 'COMMISSION' | 'FUNDING_FEE' | string;
  income: string;
  asset: string;
  event_time: number;
}

export interface HistoryResponse {
  fills: FillRecord[];
  orders: OrderRecord[];
  rest_orders: OrderRecord[];
  income: IncomeRecord[];
}

export interface StrategyHistoryResponse {
  strategy: Exclude<StrategyAttributionMode, 'all'>;
  truncated: boolean;
  summary: {
    net_realized_pnl: string;
    realized_pnl: string;
    commission: string;
    funding: string;
  };
  fills: FillRecord[];
  positions: PairPosition[];
  funding: IncomeRecord[];
}

export interface ReconciliationPositionItem {
  side: PositionSide;
  quantity: string;
  entry_price?: string;
}

export interface ReconciliationItem {
  symbol: string;
  status: 'matched' | 'mismatch';
  details: {
    reasons: string[];
    // Correct schema from actual API (Bug #1 fix)
    position_snapshot?: {
      positions: ReconciliationPositionItem[];
    };
  };
  updated_at: number;
}

export interface ReconciliationResponse {
  balance_snapshot?: {
    available_usd: string | null;
    margin_mode: string | null;
  };
  items: ReconciliationItem[];
}

export interface RecoveryRun {
  id: string;
  symbol: string;
  status: string;
  recovered_fills: number;
  started_at: number;
  finished_at?: number | null;
  detail?: string | null;
}

export interface OrderRecoveryItem {
  id: string;
  symbol: string;
  exchange_order_id: string;
  quantity: string;
  observed_filled_quantity?: string | null;
  status: string;
  observed_exchange_status?: string | null;
  comparison?: string | null;
  stream_status?: string | null;
  last_recovery_result?: string | null;
  updated_at: number;
}

export interface UnresolvedGap {
  id: string;
  symbol: string;
  from_time: number;
  to_time: number;
  reason: string;
  detected_at: number;
}

export interface HistoryRecoveryResponse {
  runs: RecoveryRun[];
  unresolved_gaps: UnresolvedGap[];
}

export interface OrderRecoveryResponse {
  orders: OrderRecoveryItem[];
}

export type NotificationStatusCode =
  | 'idle'
  | 'sending'
  | 'sent'
  | 'failed'
  | 'missing_token'
  | 'missing_scope'
  | 'no_channels'
  | 'partial'
  | 'invalid_token';

export interface NotificationProviderConfig {
  provider: 'telegram' | 'slack';
  enabled: boolean;
  interval_minutes: number;
  chat_id?: string;
  channel_id?: string;
  has_token: boolean;
  last_status: NotificationStatusCode;
  last_sent_at?: number | null;
  last_error?: string | null;
}

export interface NotificationsResponse {
  telegram: NotificationProviderConfig;
  slack: NotificationProviderConfig;
}

export type WsChannel = 'orderbook' | 'candle' | 'mark' | 'ticker';

export interface WsEnvelope<T = unknown> {
  exchange: ExchangeId;
  mode: TradingMode;
  symbol: string;
  channel: WsChannel;
  interval?: CandleInterval;
  exchange_time: number;
  data: T | null;
}
