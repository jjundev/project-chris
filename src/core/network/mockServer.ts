import type {
  AccountProbeResult,
  AccountSummary,
  AuthSession,
  CandleBar,
  CandleInterval,
  CycleRecord,
  DashboardResponse,
  EmergencyCloseState,
  ExchangeId,
  FillRecord,
  HistoryRecoveryResponse,
  HistoryResponse,
  IncomeRecord,
  InstrumentInfo,
  InstrumentsResponse,
  MarketMark,
  NotificationsResponse,
  OrderbookSnapshot,
  OrderRecord,
  OrderRecoveryResponse,
  PositionHistoryRecord,
  ReconciliationResponse,
  StrategyAllocationResponse,
  StrategyHistoryResponse,
  StreamStatus,
  SystemLogEntry,
  TickerSnapshot,
  TradingMode,
  WatchlistItem,
} from '@/types/domain';
import type { FetchTransport } from './httpClient';

const NOW = Date.now();
const HOUR = 3_600_000;

const BASE_PRICES: Record<string, number> = {
  BTCUSDT: 96420.5,
  ETHUSDT: 3412.8,
  SOLUSDT: 214.65,
  BNBUSDT: 694.2,
  XRPUSDT: 2.3418,
  DOGEUSDT: 0.34125,
  XAUUSDT: 2641.3,
  NVDAUSDT: 138.45,
  TSLAUSDT: 421.8,
  SKHYNIXUSDT: 178500,
  AAPLUSDT: 254.2,
  SOXLUSDT: 29.85,
};

function intervalSeconds(interval: CandleInterval): number {
  switch (interval) {
    case '1m':
      return 60;
    case '5m':
      return 300;
    case '15m':
      return 900;
    case '1h':
      return 3600;
    case '4h':
      return 14400;
    case '1d':
      return 86400;
    case '1w':
      return 604800;
    case '1M':
      return 2592000;
    default:
      return 900;
  }
}

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function generateMockCandles(
  symbol: string,
  interval: CandleInterval,
  limit = 200,
  endTimeSec?: number,
): CandleBar[] {
  const step = intervalSeconds(interval);
  const endSec = endTimeSec ?? Math.floor(Date.now() / 1000 / step) * step;
  const base = BASE_PRICES[symbol] ?? 100;
  const symHash = symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);

  const bars: CandleBar[] = [];
  let price = base * 0.96;

  for (let i = limit - 1; i >= 0; i -= 1) {
    const t = endSec - i * step;
    const wave = Math.sin((t / step + symHash) * 0.14) * 0.012;
    const rand = (seededNoise(t + symHash) - 0.5) * 0.01;
    const open = price;
    const close = Math.max(base * 0.5, open * (1 + wave * 0.18 + rand));
    const spread = Math.abs(close - open) + open * (0.002 + seededNoise(t * 3) * 0.004);
    const high = Math.max(open, close) + spread * 0.6;
    const low = Math.max(0.0001, Math.min(open, close) - spread * 0.6);
    bars.push({
      time: t,
      open: Number(open.toFixed(5)),
      high: Number(high.toFixed(5)),
      low: Number(low.toFixed(5)),
      close: Number(close.toFixed(5)),
      volume: Number((120 + seededNoise(t * 7) * 900).toFixed(2)),
      closed: i > 0,
    });
    price = close;
  }

  return bars;
}

export function generateMockOrderbook(symbol: string): OrderbookSnapshot {
  const mid = BASE_PRICES[symbol] ?? 100;
  const tick = mid >= 1000 ? 0.5 : mid >= 100 ? 0.05 : mid >= 1 ? 0.001 : 0.00005;
  const asks: [string, string][] = [];
  const bids: [string, string][] = [];
  for (let i = 1; i <= 20; i += 1) {
    asks.push([
      (mid + i * tick).toFixed(mid >= 100 ? 2 : 4),
      (0.35 + seededNoise(i * 11 + mid) * 3.8).toFixed(3),
    ]);
    bids.push([
      (mid - i * tick).toFixed(mid >= 100 ? 2 : 4),
      (0.35 + seededNoise(i * 17 + mid) * 3.8).toFixed(3),
    ]);
  }
  return {
    symbol,
    exchange_time: Date.now(),
    asks,
    bids,
  };
}

function buildMockFills(accountId: string): FillRecord[] {
  const isBybit = accountId.includes('bybit');
  const fills: FillRecord[] = [];
  const symbols = isBybit ? ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'] : ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
  for (let i = 0; i < 42; i += 1) {
    const sym = symbols[i % symbols.length];
    const basePrice = BASE_PRICES[sym] ?? 100;
    const isClose = i % 2 === 0;
    const isLong = i % 3 !== 0;
    const isNonUsdtFee = i === 5;
    const gross = isClose ? (i % 7 === 0 ? -3.42 : 7.85 + (i % 5) * 1.15) : null;
    const comm = isNonUsdtFee ? '0.0012' : (0.42 + (i % 3) * 0.11).toFixed(4);
    const net =
      isClose && !isNonUsdtFee && gross !== null ? (gross - Number(comm)).toFixed(4) : null;

    fills.push({
      id: `fill-${accountId}-${1000 - i}`,
      trade_id: isBybit ? `2900ef6a-7f61-4d3b-a100-${String(i).padStart(12, '0')}` : String(892000 + i),
      exchange_order_id: isBybit
        ? `ord-uuid-${String(i).padStart(6, '0')}`
        : String(5100200 + i),
      symbol: sym,
      side: isClose ? (isLong ? 'SELL' : 'BUY') : isLong ? 'BUY' : 'SELL',
      position_side: isLong ? 'LONG' : 'SHORT',
      action_type: isClose ? 'CLOSE' : 'ENTRY',
      order_action: isClose ? 'take_profit' : 'entry',
      price: (basePrice * (1 + ((i % 9) - 4) * 0.0012)).toFixed(basePrice >= 100 ? 2 : 4),
      quantity: sym === 'BTCUSDT' ? '0.01' : sym === 'ETHUSDT' ? '0.15' : '2.0',
      notional: (basePrice * (sym === 'BTCUSDT' ? 0.01 : sym === 'ETHUSDT' ? 0.15 : 2.0)).toFixed(2),
      realized_pnl: gross !== null ? gross.toFixed(4) : null,
      net_realized_pnl: net,
      commission: comm,
      commission_asset: isNonUsdtFee ? 'BNB' : 'USDT',
      strategy: i % 11 === 0 ? 'trend' : 'zone',
      event_time: NOW - i * 18 * 60_000,
    });
  }
  return fills;
}

interface MockState {
  session: AuthSession | null;
  accounts: AccountSummary[];
  watchlist: WatchlistItem[];
  botRunning: Record<string, boolean>;
  botPaused: Record<string, boolean>;
  trendPaused: Record<string, boolean>;
  emergency: Record<string, EmergencyCloseState>;
  allocations: Record<string, StrategyAllocationResponse>;
  notifications: Record<string, NotificationsResponse>;
}

const DEFAULT_ACCOUNTS: AccountSummary[] = [
  {
    id: 'acc-binance-demo-1',
    label: '바이낸스 데모',
    alias: 'binance-demo-01',
    exchange: 'binance',
    mode: 'demo',
    bot_running: true,
    bot_paused_by_user: false,
    active_symbol_count: 3,
    total_net_pnl: '219.44',
  },
  {
    id: '654179aa-1139-4355-b7b7-ee93cccb7565',
    label: '바이비트 모의 테스트1',
    alias: '602382683',
    exchange: 'bybit',
    mode: 'demo',
    bot_running: true,
    bot_paused_by_user: false,
    active_symbol_count: 4,
    total_net_pnl: '1754.68',
  },
];

function createInitialMockState(): MockState {
  return {
    session: null,
    accounts: [...DEFAULT_ACCOUNTS],
    watchlist: [
      { symbol: 'BTCUSDT', favorite: true, added_at: NOW - 10 * HOUR },
      { symbol: 'ETHUSDT', favorite: true, added_at: NOW - 9 * HOUR },
      { symbol: 'SOLUSDT', favorite: true, added_at: NOW - 8 * HOUR },
      { symbol: 'BNBUSDT', favorite: false, added_at: NOW - 7 * HOUR },
      { symbol: 'XRPUSDT', favorite: false, added_at: NOW - 6 * HOUR },
      { symbol: 'XAUUSDT', favorite: true, added_at: NOW - 5 * HOUR },
      { symbol: 'NVDAUSDT', favorite: false, added_at: NOW - 4 * HOUR },
      { symbol: 'SKHYNIXUSDT', favorite: false, added_at: NOW - 3 * HOUR },
    ],
    botRunning: {
      'acc-binance-demo-1': true,
      '654179aa-1139-4355-b7b7-ee93cccb7565': true,
    },
    botPaused: {
      'acc-binance-demo-1': false,
      '654179aa-1139-4355-b7b7-ee93cccb7565': false,
    },
    trendPaused: {
      'acc-binance-demo-1': true,
      '654179aa-1139-4355-b7b7-ee93cccb7565': true,
    },
    emergency: {},
    allocations: {
      'acc-binance-demo-1': {
        configured: true,
        capital: '1000',
        total_units: 100,
        unit_usdt: '10',
        zone_units: 60,
        trend_units: 20,
        zone_paused: false,
        trend_paused: true,
        trend_emergency: false,
        zone: [
          {
            symbol: 'BTCUSDT',
            enabled: true,
            allocated_units: 20,
            zone_gap_pct: '1.2',
            target_profit_pct: '0.8',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
          {
            symbol: 'ETHUSDT',
            enabled: true,
            allocated_units: 20,
            zone_gap_pct: '1.3',
            target_profit_pct: '0.9',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
          {
            symbol: 'SOLUSDT',
            enabled: true,
            allocated_units: 20,
            zone_gap_pct: '1.5',
            target_profit_pct: '1.0',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
        ],
        trend: [
          {
            symbol: 'XRPUSDT',
            enabled: true,
            allocated_units: 20,
            trend_tp_pct: '3.0',
            leverage: 5,
            order_units: 5,
            candle_hours: 1,
            reason: '정지 상태에서 시작 대기',
            expected_units: 5,
            adjusted: false,
          },
        ],
      },
      '654179aa-1139-4355-b7b7-ee93cccb7565': {
        configured: false,
        capital: '49991',
        total_units: 1000,
        unit_usdt: '49',
        zone_units: 800,
        trend_units: 0,
        zone_paused: false,
        trend_paused: true,
        zone: [
          {
            symbol: 'BTCUSDT',
            enabled: true,
            allocated_units: 200,
            zone_gap_pct: '1.2',
            target_profit_pct: '0.8',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
          {
            symbol: 'ETHUSDT',
            enabled: true,
            allocated_units: 200,
            zone_gap_pct: '1.2',
            target_profit_pct: '0.8',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
          {
            symbol: 'SOLUSDT',
            enabled: true,
            allocated_units: 200,
            zone_gap_pct: '1.4',
            target_profit_pct: '0.9',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
          {
            symbol: 'BNBUSDT',
            enabled: true,
            allocated_units: 200,
            zone_gap_pct: '1.3',
            target_profit_pct: '0.8',
            martingale_multiplier: '1.4',
            leverage: 10,
          },
        ],
        trend: [],
      },
    },
    notifications: {
      'acc-binance-demo-1': {
        telegram: {
          provider: 'telegram',
          enabled: true,
          interval_minutes: 60,
          chat_id: '-100192837465',
          has_token: true,
          last_status: 'sent',
          last_sent_at: NOW - 12 * 60_000,
        },
        slack: {
          provider: 'slack',
          enabled: false,
          interval_minutes: 30,
          channel_id: '',
          has_token: true,
          last_status: 'idle',
          last_sent_at: null,
        },
      },
    },
  };
}

const MOCK_SESSION_STORAGE_KEY = 'zr_mock_session_v1';

function loadPersistedMockSession(): AuthSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(MOCK_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

function persistMockSession(session: AuthSession | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (session) {
      window.sessionStorage.setItem(MOCK_SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(MOCK_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

let mockState = createInitialMockState();
mockState.session = loadPersistedMockSession();

export function resetMockServer(): void {
  mockState = createInitialMockState();
  persistMockSession(null);
}

export function setMockSession(session: AuthSession | null): void {
  mockState.session = session;
  persistMockSession(session);
}

const MOCK_INSTRUMENTS_BASE: InstrumentInfo[] = [
  { symbol: 'BTCUSDT', base_asset: 'BTC', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 125, min_leverage: 1 },
  { symbol: 'ETHUSDT', base_asset: 'ETH', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 100, min_leverage: 1 },
  { symbol: 'SOLUSDT', base_asset: 'SOL', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 75, min_leverage: 1 },
  { symbol: 'BNBUSDT', base_asset: 'BNB', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 75, min_leverage: 1 },
  { symbol: 'XRPUSDT', base_asset: 'XRP', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 75, min_leverage: 1 },
  { symbol: 'DOGEUSDT', base_asset: 'DOGE', quote_asset: 'USDT', category: 'crypto', contract_type: 'PERPETUAL', max_leverage: 50, min_leverage: 1 },
  { symbol: 'XAUUSDT', base_asset: 'XAU', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 20, min_leverage: 1 },
  { symbol: 'NVDAUSDT', base_asset: 'NVDA', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 10, min_leverage: 1 },
  { symbol: 'TSLAUSDT', base_asset: 'TSLA', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 10, min_leverage: 1 },
  { symbol: 'SKHYNIXUSDT', base_asset: 'SKHYNIX', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 10, min_leverage: 1 },
  { symbol: 'AAPLUSDT', base_asset: 'AAPL', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 10, min_leverage: 1 },
  { symbol: 'SOXLUSDT', base_asset: 'SOXL', quote_asset: 'USDT', category: 'tradfi', contract_type: 'TRADIFI_PERPETUAL', max_leverage: 5, min_leverage: 1 },
];

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function buildDashboard(accountId: string, exchange: ExchangeId, mode: TradingMode, symbol: string): DashboardResponse {
  const isBybit = exchange === 'bybit' || accountId === '654179aa-1139-4355-b7b7-ee93cccb7565';
  const fills = buildMockFills(accountId);
  const running = mockState.botRunning[accountId] ?? true;
  const paused = mockState.botPaused[accountId] ?? false;

  const logs: SystemLogEntry[] = [
    { id: 'log-1', level: 'TRADE', symbol: 'BTCUSDT', message: 'BTC/USDT 롱 익절 주문 체결 (+7.85 USDT)', timestamp: NOW - 4 * 60_000 },
    { id: 'log-2', level: 'CYCLE', symbol: 'ETHUSDT', message: 'ETH/USDT 존 사이클 #48 진입 확인', timestamp: NOW - 14 * 60_000 },
    { id: 'log-3', level: 'INFO', symbol: null, message: '거래소 원장 대조 주기 완료 (3/3 일치)', timestamp: NOW - 28 * 60_000 },
  ];

  const cycles: CycleRecord[] = [
    {
      id: 'cyc-101',
      symbol: 'BTCUSDT',
      state: 'completed',
      started_at: NOW - 6 * HOUR,
      finished_at: NOW - 2 * HOUR,
      committed_margin: '120.00',
      long_quantity: '0.0200',
      short_quantity: '0.0100',
      realized_pnl: '24.80',
      realized_pnl_complete: true,
      steps: 2,
    },
    // Regression fixture for Bug #3: state === null
    {
      id: 'cyc-102',
      symbol: 'ETHUSDT',
      state: null,
      started_at: NOW - 12 * HOUR,
      finished_at: NOW - 9 * HOUR,
      committed_margin: '95.00',
      long_quantity: '0.3000',
      short_quantity: '0.0000',
      realized_pnl: '11.40',
      realized_pnl_complete: true,
      steps: 1,
    },
  ];

  return {
    account_id: accountId,
    exchange,
    mode,
    symbol,
    balance_usdt: isBybit ? '100141.00' : '1184.20',
    balance_observed_at: Date.now(),
    bot_running: running,
    bot_paused_by_user: paused,
    split_strategies: !isBybit,
    default_close_fee_rate: isBybit ? '0.00055' : '0.0005',
    close_fee_rates: isBybit ? {} : { BTCUSDT: '0.0004', ETHUSDT: '0.0004' },
    settings: {
      capital: isBybit ? '49991' : '1000',
      total_units: isBybit ? 1000 : 100,
      unit_usdt: isBybit ? '49' : '10',
      leverage: 10,
      zone_gap_pct: '1.2',
      target_profit_pct: '0.8',
      martingale_multiplier: '1.4',
    },
    pnl_summary: {
      gross_realized_pnl: isBybit ? '1812.40' : '198.52',
      net_realized_pnl: isBybit ? '1698.12' : '184.20',
      total_commission_paid: isBybit ? '98.10' : '14.32',
      funding_fee: isBybit ? '-16.18' : '0.00',
      open_unrealized_pnl: isBybit ? '64.20' : '37.14',
      expected_close_fee: isBybit ? '7.64' : '1.90',
      total_net_pnl: isBybit ? '1754.68' : '219.44',
      open_position_margin: isBybit ? '480.00' : '142.50',
      fill_count: isBybit ? 224 : 202,
      symbol_pnl: {
        BTCUSDT: {
          symbol: 'BTCUSDT',
          realized_gross: '104.50',
          realized_net: '98.20',
          commission: '6.30',
          funding: '0.00',
          open_unrealized: '15.10',
          open_net: '14.20',
          fill_count: 42,
          tp_count: 19,
        },
        ETHUSDT: {
          symbol: 'ETHUSDT',
          realized_gross: '76.10',
          realized_net: '71.40',
          commission: '4.70',
          funding: '0.00',
          open_unrealized: '11.60',
          open_net: '11.04',
          fill_count: 34,
          tp_count: 15,
        },
        SOLUSDT: {
          symbol: 'SOLUSDT',
          realized_gross: '17.92',
          realized_net: '14.60',
          commission: '3.32',
          funding: '0.00',
          open_unrealized: '10.44',
          open_net: '10.00',
          fill_count: 24,
          tp_count: 11,
        },
      },
    },
    pair_positions: [
      {
        symbol: 'BTCUSDT',
        strategy: 'zone',
        leverage: 10,
        long: {
          side: 'LONG',
          quantity: '0.02',
          entry_price: '95800.00',
          mark_price: '96420.50',
          exchange_unrealized_pnl: '12.41',
          leverage: 10,
        },
        short: {
          side: 'SHORT',
          quantity: '0.01',
          entry_price: '96690.00',
          mark_price: '96420.50',
          exchange_unrealized_pnl: '2.69',
          leverage: 10,
        },
        take_profit_long: '97200.00',
        take_profit_short: '95100.00',
        add_long: '94900.00',
        add_short: '97500.00',
      },
      {
        symbol: 'ETHUSDT',
        strategy: 'zone',
        leverage: 10,
        long: {
          side: 'LONG',
          quantity: '0.30',
          entry_price: '3374.10',
          mark_price: '3412.80',
          exchange_unrealized_pnl: '11.61',
          leverage: 10,
        },
        short: null,
        take_profit_long: '3455.00',
        add_long: '3325.00',
      },
      {
        symbol: 'SOLUSDT',
        strategy: 'zone',
        leverage: 10,
        long: null,
        short: {
          side: 'SHORT',
          quantity: '4.50',
          entry_price: '216.97',
          mark_price: '214.65',
          exchange_unrealized_pnl: '10.44',
          leverage: 10,
        },
        take_profit_short: '211.20',
        add_short: '220.40',
      },
    ],
    position_strategies: {
      BTCUSDT: { strategy: 'zone', leverage: 10 },
      ETHUSDT: { strategy: 'zone', leverage: 10 },
      SOLUSDT: { strategy: 'zone', leverage: 10 },
      XRPUSDT: { strategy: 'trend', leverage: 5 },
    },
    recent_fills: fills.slice(0, 20),
    all_fills: fills,
    cycles,
    logs,
    stream_status: {
      position_stream_connected: true,
      history_verified: true,
      last_event_at: Date.now() - 1200,
    },
  };
}

export const mockFetchTransport: FetchTransport = async (input, init = {}) => {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const parsed = new URL(urlStr, 'http://localhost');
  const path = parsed.pathname;
  const method = (init.method ?? 'GET').toUpperCase();
  const exchange = (parsed.searchParams.get('exchange') as ExchangeId) || 'binance';
  const mode = (parsed.searchParams.get('mode') as TradingMode) || 'demo';

  let body: Record<string, unknown> = {};
  if (typeof init.body === 'string' && init.body) {
    try {
      body = JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }

  // Auth endpoints
  if (path === '/api/auth/session' && method === 'GET') {
    if (!mockState.session) {
      return jsonResponse({ detail: '인증이 필요해요' }, 401);
    }
    return jsonResponse(mockState.session);
  }

  if ((path === '/api/auth/login' || path === '/api/auth/admin/login') && method === 'POST') {
    const username = String(body.username ?? '').trim();
    const password = String(body.password ?? '');
    if (!username || !password) {
      return jsonResponse({ detail: '아이디와 비밀번호를 입력해 주세요.' }, 400);
    }
    if (password === 'rate-limit') {
      return jsonResponse({ detail: '요청이 너무 많습니다.' }, 429);
    }
    if (password === 'forbidden') {
      return jsonResponse({ detail: '접속 권한이 없습니다.' }, 403);
    }
    if (password === 'wrong') {
      return jsonResponse({ detail: '로그인 정보가 올바르지 않습니다.' }, 401);
    }
    const role = path.includes('/admin/') ? 'admin' : 'guest';
    setMockSession({
      role,
      username,
      local: false,
      csrf: `mock-csrf-${role}-${Date.now()}`,
    });
    return jsonResponse(mockState.session);
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    setMockSession(null);
    return jsonResponse({ ok: true });
  }

  // Market endpoints (accept both legacy /api/market-marks and real backend /api/accounts/:id/market-marks)
  if (
    (path === '/api/market-marks' || /^\/api\/accounts\/[^/]+\/market-marks$/.test(path)) &&
    method === 'GET'
  ) {
    const nowMs = Date.now();
    const marks: Record<string, MarketMark> = {};
    for (const [sym, p] of Object.entries(BASE_PRICES)) {
      const jitter = 1 + (Math.sin(nowMs / 4000 + sym.length) * 0.0008);
      marks[sym] = {
        symbol: sym,
        price: (p * jitter).toFixed(p >= 100 ? 2 : 4),
        exchange_time: nowMs,
        received_at: nowMs,
        live: true,
      };
    }
    return jsonResponse({ marks });
  }

  if (path === '/api/market/instruments' && method === 'GET') {
    const payload: InstrumentsResponse = {
      market_source: exchange === 'bybit' ? 'bybit_mainnet' : `binance_${mode}`,
      supported_intervals:
        exchange === 'bybit'
          ? ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M']
          : ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M'],
      instruments: MOCK_INSTRUMENTS_BASE,
    };
    return jsonResponse(payload);
  }

  if (path === '/api/market/ticker' && method === 'GET') {
    const sym = (parsed.searchParams.get('symbol') || 'BTCUSDT').toUpperCase();
    const base = BASE_PRICES[sym];
    if (!base) {
      return jsonResponse({ detail: '지원하지 않는 티커예요.' }, 404);
    }
    const ticker: TickerSnapshot = {
      symbol: sym,
      last_price: base.toFixed(base >= 100 ? 2 : 4),
      price_change_pct: sym === 'SOLUSDT' ? '-1.08' : '2.14',
      high_24h: (base * 1.032).toFixed(2),
      low_24h: (base * 0.978).toFixed(2),
      volume_24h: '184230000',
      exchange_time: Date.now(),
    };
    return jsonResponse(ticker);
  }

  if (path === '/api/market/orderbook' && method === 'GET') {
    const sym = (parsed.searchParams.get('symbol') || 'BTCUSDT').toUpperCase();
    return jsonResponse(generateMockOrderbook(sym));
  }

  if (path === '/api/market/candles' && method === 'GET') {
    const sym = (parsed.searchParams.get('symbol') || 'BTCUSDT').toUpperCase();
    const interval = (parsed.searchParams.get('interval') as CandleInterval) || '15m';
    const limit = Math.min(500, Number(parsed.searchParams.get('limit') || 200));
    const endTime = parsed.searchParams.get('end_time')
      ? Number(parsed.searchParams.get('end_time'))
      : undefined;
    return jsonResponse({
      symbol: sym,
      interval,
      candles: generateMockCandles(sym, interval, limit, endTime),
    });
  }

  // Watchlist
  if (path === '/api/watchlist' && method === 'GET') {
    return jsonResponse({ items: mockState.watchlist });
  }
  const watchMatch = path.match(/^\/api\/watchlist\/([A-Z0-9]+)(\/favorite)?$/i);
  if (watchMatch) {
    const sym = watchMatch[1].toUpperCase();
    const isFav = Boolean(watchMatch[2]);
    if (isFav && method === 'PATCH') {
      mockState.watchlist = mockState.watchlist.map((w) =>
        w.symbol === sym ? { ...w, favorite: Boolean(body.favorite) } : w,
      );
      return jsonResponse({ ok: true });
    }
    if (method === 'PUT') {
      if (!mockState.watchlist.some((w) => w.symbol === sym)) {
        mockState.watchlist.push({ symbol: sym, favorite: false, added_at: Date.now() });
      }
      return jsonResponse({ ok: true });
    }
    if (method === 'DELETE') {
      mockState.watchlist = mockState.watchlist.filter((w) => w.symbol !== sym);
      return jsonResponse({ ok: true });
    }
  }

  // Accounts
  if (path === '/api/accounts' && method === 'GET') {
    const filtered = mockState.accounts.filter(
      (a) => a.mode === mode && (!parsed.searchParams.has('exchange') || a.exchange === exchange),
    );
    return jsonResponse({ accounts: filtered });
  }

  if (path === '/api/accounts/probe' && method === 'POST') {
    const probeExchange = (body.exchange as ExchangeId) || exchange;
    const probeMode = (body.mode as TradingMode) || mode;
    const result: AccountProbeResult = {
      exchange: probeExchange,
      mode: probeMode,
      available_usdt: probeMode === 'live' ? '3250.40' : '10000.00',
      hedge_mode: true,
      portfolio_margin: false,
      trade_allowed: true,
      confirmed_alias: `${probeExchange}-${probeMode}-${Math.floor(1000 + Math.random() * 9000)}`,
      confirmation: `confirm-token-${Date.now()}`,
    };
    return jsonResponse(result);
  }

  if (path === '/api/accounts' && method === 'POST') {
    const newAccount: AccountSummary = {
      id: `acc-${Date.now()}`,
      label: String(body.label || '새 거래소 계정'),
      alias: String(body.confirmed_alias || ''),
      exchange: (body.exchange as ExchangeId) || exchange,
      mode: (body.mode as TradingMode) || mode,
      bot_running: false,
      bot_paused_by_user: true,
      active_symbol_count: 0,
      total_net_pnl: '0.00',
    };
    mockState.accounts.push(newAccount);
    return jsonResponse(newAccount, 201);
  }

  const accDeleteMatch = path.match(/^\/api\/accounts\/([^/]+)$/);
  if (accDeleteMatch && method === 'DELETE') {
    const id = accDeleteMatch[1];
    mockState.accounts = mockState.accounts.filter((a) => a.id !== id);
    return jsonResponse({ ok: true });
  }

  // Account-scoped routes
  const accRoute = path.match(/^\/api\/accounts\/([^/]+)\/(.+)$/);
  if (accRoute) {
    const accountId = accRoute[1];
    const subPath = accRoute[2];

    if (subPath === 'dashboard' && method === 'GET') {
      const sym = (parsed.searchParams.get('symbol') || 'BTCUSDT').toUpperCase();
      return jsonResponse(buildDashboard(accountId, exchange, mode, sym));
    }

    if (subPath === 'strategy-allocations') {
      if (method === 'GET') {
        const alloc = mockState.allocations[accountId] ?? mockState.allocations['acc-binance-demo-1'];
        return jsonResponse({
          ...alloc,
          zone_paused: mockState.botPaused[accountId] ?? alloc.zone_paused,
          trend_paused: mockState.trendPaused[accountId] ?? alloc.trend_paused,
        });
      }
      if (method === 'PUT') {
        mockState.allocations[accountId] = {
          ...(mockState.allocations[accountId] ?? mockState.allocations['acc-binance-demo-1']),
          ...(body as unknown as Partial<StrategyAllocationResponse>),
          configured: true,
        };
        return jsonResponse(mockState.allocations[accountId]);
      }
    }

    if (subPath === 'settings') {
      if (method === 'GET') {
        return jsonResponse(buildDashboard(accountId, exchange, mode, 'BTCUSDT').settings);
      }
      if (method === 'PUT') {
        return jsonResponse({ ok: true, settings: body });
      }
    }

    if (subPath === 'bot/start' || subPath === 'strategies/zone/start') {
      mockState.botRunning[accountId] = true;
      mockState.botPaused[accountId] = false;
      return jsonResponse({ ok: true, bot_running: true });
    }
    if (subPath === 'bot/pause' || subPath === 'strategies/zone/pause') {
      mockState.botPaused[accountId] = true;
      return jsonResponse({ ok: true, bot_paused_by_user: true });
    }
    if (subPath === 'strategies/trend/start') {
      mockState.trendPaused[accountId] = false;
      return jsonResponse({ ok: true, trend_paused: false });
    }
    if (subPath === 'strategies/trend/pause') {
      mockState.trendPaused[accountId] = true;
      return jsonResponse({ ok: true, trend_paused: true });
    }

    if (
      (subPath === 'bot/emergency-close' || subPath === 'strategies/zone/emergency-close') &&
      method === 'POST'
    ) {
      mockState.botPaused[accountId] = true;
      mockState.emergency[accountId] = {
        phase: 'completed',
        pending: false,
        engaged: true,
        completed_at: Date.now(),
        detail: '보유 포지션 전량 청산 완료',
      };
      return jsonResponse(mockState.emergency[accountId]);
    }

    if (subPath === 'bot/emergency-close' && method === 'GET') {
      return jsonResponse(
        mockState.emergency[accountId] ?? {
          phase: 'idle',
          pending: false,
          engaged: false,
          completed_at: null,
          detail: null,
        },
      );
    }

    if (subPath === 'history' && method === 'GET') {
      const fills = buildMockFills(accountId);
      // Intentional duplicate exchange_order_id across orders & rest_orders to verify Bug #4 fix
      const orders: OrderRecord[] = [
        {
          id: 'ord-rt-1',
          exchange_order_id: 'EX-ORD-77001',
          symbol: 'BTCUSDT',
          side: 'BUY',
          position_side: 'LONG',
          type: 'LIMIT',
          status: 'FILLED',
          price: '95800.00',
          quantity: '0.02',
          filled_quantity: '0.02',
          source: 'realtime',
          updated_at: NOW - 20 * 60_000,
        },
        {
          id: 'ord-rt-2',
          exchange_order_id: 'EX-ORD-77002',
          symbol: 'ETHUSDT',
          side: 'SELL',
          position_side: 'LONG',
          type: 'TAKE_PROFIT_MARKET',
          status: 'NEW',
          price: '3455.00',
          quantity: '0.30',
          filled_quantity: '0.00',
          source: 'realtime',
          updated_at: NOW - 10 * 60_000,
        },
      ];
      const restOrders: OrderRecord[] = [
        {
          id: 'ord-rest-1',
          exchange_order_id: 'EX-ORD-77001',
          symbol: 'BTCUSDT',
          side: 'BUY',
          position_side: 'LONG',
          type: 'LIMIT',
          status: 'FILLED',
          price: '95800.00',
          quantity: '0.02',
          filled_quantity: '0.02',
          source: 'rest',
          updated_at: NOW - 21 * 60_000,
        },
        {
          id: 'ord-rest-3',
          exchange_order_id: 'EX-ORD-76999',
          symbol: 'SOLUSDT',
          side: 'SELL',
          position_side: 'SHORT',
          type: 'MARKET',
          status: 'FILLED',
          price: '216.97',
          quantity: '4.50',
          filled_quantity: '4.50',
          source: 'rest',
          updated_at: NOW - 45 * 60_000,
        },
      ];
      const income: IncomeRecord[] = [
        { id: 'inc-1', symbol: 'BTCUSDT', income_type: 'COMMISSION', income: '-0.766400', asset: 'USDT', event_time: NOW - 20 * 60_000 },
        { id: 'inc-2', symbol: 'ETHUSDT', income_type: 'FUNDING_FEE', income: '0.245100', asset: 'USDT', event_time: NOW - 2 * HOUR },
        { id: 'inc-3', symbol: 'SOLUSDT', income_type: 'REALIZED_PNL', income: '14.600000', asset: 'USDT', event_time: NOW - 3 * HOUR },
      ];
      const resp: HistoryResponse = { fills, orders, rest_orders: restOrders, income };
      return jsonResponse(resp);
    }

    if (subPath === 'history/fills' && method === 'GET') {
      let fills = buildMockFills(accountId);
      const sym = parsed.searchParams.get('symbol');
      const action = parsed.searchParams.get('action');
      const sort = parsed.searchParams.get('sort') || 'desc';
      const cursorTime = parsed.searchParams.get('cursor_time')
        ? Number(parsed.searchParams.get('cursor_time'))
        : null;
      const limit = Number(parsed.searchParams.get('limit') || 20);

      if (sym && sym !== 'ALL') fills = fills.filter((f) => f.symbol === sym);
      if (action === 'ENTRY' || action === 'CLOSE') fills = fills.filter((f) => f.action_type === action);
      if (sort === 'asc') fills = [...fills].reverse();
      if (cursorTime !== null) {
        fills = fills.filter((f) =>
          sort === 'asc' ? f.event_time > cursorTime : f.event_time < cursorTime,
        );
      }
      const pageItems = fills.slice(0, limit);
      const hasMore = fills.length > limit;
      const last = pageItems[pageItems.length - 1];
      return jsonResponse({
        items: pageItems,
        has_more: hasMore,
        next_cursor: hasMore && last ? { event_time: last.event_time, id: last.id } : null,
      });
    }

    if (subPath === 'position-history' && method === 'GET') {
      const records: PositionHistoryRecord[] = [
        {
          id: 'ph-1',
          symbol: 'BTCUSDT',
          side: 'LONG',
          entry_price: '95120.00',
          exit_price: '96210.00',
          quantity: '0.03',
          realized_pnl: '32.70',
          commission: '2.30',
          net_pnl: '30.40',
          opened_at: NOW - 8 * HOUR,
          closed_at: NOW - 3 * HOUR,
          strategy: 'zone',
        },
        {
          id: 'ph-2',
          symbol: 'ETHUSDT',
          side: 'SHORT',
          entry_price: '3442.00',
          exit_price: '3398.50',
          quantity: '0.40',
          realized_pnl: '17.40',
          commission: '1.10',
          net_pnl: '16.30',
          opened_at: NOW - 11 * HOUR,
          closed_at: NOW - 5 * HOUR,
          strategy: 'zone',
        },
      ];
      return jsonResponse({ items: records });
    }

    if (subPath === 'cycles' && method === 'GET') {
      return jsonResponse({ cycles: buildDashboard(accountId, exchange, mode, 'BTCUSDT').cycles });
    }

    const stratHistMatch = subPath.match(/^strategies\/(zone|trend|unattributed)\/history$/);
    if (stratHistMatch && method === 'GET') {
      const strategy = stratHistMatch[1] as 'zone' | 'trend' | 'unattributed';
      const all = buildMockFills(accountId).filter((f) => f.strategy === strategy);
      const resp: StrategyHistoryResponse = {
        strategy,
        truncated: strategy === 'zone',
        summary: {
          net_realized_pnl: strategy === 'zone' ? '184.20' : '0.00',
          realized_pnl: strategy === 'zone' ? '198.52' : '0.00',
          commission: strategy === 'zone' ? '14.32' : '0.00',
          funding: '0.00',
        },
        fills: all,
        positions: strategy === 'zone' ? buildDashboard(accountId, exchange, mode, 'BTCUSDT').pair_positions : [],
        funding: [],
      };
      return jsonResponse(resp);
    }

    if (subPath === 'reconciliation' && method === 'GET') {
      // Exact actual API schema (`details.position_snapshot.positions` + `side`) for Bug #1 fix
      const resp: ReconciliationResponse = {
        balance_snapshot: {
          available_usd: exchange === 'bybit' ? '100141.00032668' : null,
          margin_mode: exchange === 'bybit' ? 'REGULAR_MARGIN' : null,
        },
        items: [
          {
            symbol: 'BTCUSDT',
            status: 'matched',
            details: {
              reasons: [],
              position_snapshot: {
                positions: [
                  { side: 'LONG', quantity: '0.02', entry_price: '95800.00' },
                  { side: 'SHORT', quantity: '0.01', entry_price: '96690.00' },
                ],
              },
            },
            updated_at: NOW - 45_000,
          },
          {
            symbol: 'ETHUSDT',
            status: 'matched',
            details: {
              reasons: ['history_coverage_unverified'],
              position_snapshot: {
                positions: [{ side: 'LONG', quantity: '0.30', entry_price: '3374.10' }],
              },
            },
            updated_at: NOW - 45_000,
          },
          {
            symbol: 'SOLUSDT',
            status: 'matched',
            details: {
              reasons: [],
              position_snapshot: {
                positions: [{ side: 'SHORT', quantity: '4.50', entry_price: '216.97' }],
              },
            },
            updated_at: NOW - 45_000,
          },
        ],
      };
      return jsonResponse(resp);
    }

    if (subPath === 'position-observations' && method === 'GET') {
      return jsonResponse({ observations: [] });
    }

    if (subPath === 'stream-status' && method === 'GET') {
      const status: StreamStatus = {
        position_stream_connected: true,
        history_verified: true,
        last_event_at: Date.now() - 1000,
      };
      return jsonResponse(status);
    }

    if (subPath === 'history-recovery' && method === 'GET') {
      const resp: HistoryRecoveryResponse = {
        runs: [
          {
            id: 'run-1',
            symbol: 'BTCUSDT',
            status: 'completed',
            recovered_fills: 3,
            started_at: NOW - 4 * HOUR,
            finished_at: NOW - 4 * HOUR + 1800,
            detail: '누락 체결 3건 복구 완료',
          },
        ],
        unresolved_gaps: [],
      };
      return jsonResponse(resp);
    }

    if (subPath === 'order-recovery' && method === 'GET') {
      const resp: OrderRecoveryResponse = { orders: [] };
      return jsonResponse(resp);
    }

    if (subPath === 'notifications' && method === 'GET') {
      if (mockState.session?.role !== 'admin') {
        return jsonResponse({ detail: '관리자만 접근할 수 있어요.' }, 403);
      }
      const cfg =
        mockState.notifications[accountId] ?? mockState.notifications['acc-binance-demo-1'];
      return jsonResponse(cfg);
    }

    const notifPutMatch = subPath.match(/^notifications\/(telegram|slack)$/);
    if (notifPutMatch && method === 'PUT') {
      const provider = notifPutMatch[1] as 'telegram' | 'slack';
      const current =
        mockState.notifications[accountId] ?? mockState.notifications['acc-binance-demo-1'];
      mockState.notifications[accountId] = {
        ...current,
        [provider]: {
          ...current[provider],
          ...body,
          provider,
        },
      };
      return jsonResponse(mockState.notifications[accountId][provider]);
    }
  }

  return jsonResponse({ detail: `Mock route not found: ${method} ${path}` }, 404);
};
