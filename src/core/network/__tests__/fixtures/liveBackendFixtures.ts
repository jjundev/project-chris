/**
 * Sanitized real-backend wire snapshots captured from https://35.206.249.118.sslip.io
 * (account IDs and exchange aliases redacted; all structural field names and types preserved verbatim).
 */

export const LIVE_ACCOUNT_ID = 'acc-live-demo-1';

export const RAW_ACCOUNTS_ARRAY = [
  {
    id: LIVE_ACCOUNT_ID,
    label: '바이낸스 데모',
    account_alias: 'REDACTED_ALIAS',
    exchange: 'binance',
    mode: 'demo',
  },
];

export const RAW_MARKET_MARKS = {
  account_id: LIVE_ACCOUNT_ID,
  exchange: 'binance',
  mode: 'demo',
  marks: [
    {
      symbol: 'BTCUSDT',
      price: '47127.89976449',
      live: true,
      exchange_time: '2026-12-23T13:38:52+00:00',
      received_at: '2026-12-23T13:38:52.075412+00:00',
    },
    {
      symbol: 'ETHUSDT',
      price: '1510.75849806',
      live: true,
      exchange_time: '2026-12-23T13:38:52+00:00',
      received_at: '2026-12-23T13:38:52.073485+00:00',
    },
  ],
};

export const RAW_DASHBOARD = {
  account: RAW_ACCOUNTS_ARRAY[0],
  balance_usdt: '4996.97319901',
  total_balance_usdt: '5220.56101728',
  balance_observed_at: '2026-12-23T13:38:41.146443+00:00',
  bot_running: true,
  bot_paused_by_user: false,
  split_strategies: true,
  settings: {
    account_id: LIVE_ACCOUNT_ID,
    capital: '1000',
    exchange: 'binance',
    mode: 'demo',
    total_units: 100,
    symbols: [
      {
        symbol: 'BTCUSDT',
        allocated_units: '50',
        cycle_target: '0.002',
        exit_width: '0.015',
        individual_target: '0.04',
        leverage: 10,
        multiplier: '1.1',
        zone_width: '0.045',
      },
      {
        symbol: 'ETHUSDT',
        allocated_units: '30',
        cycle_target: '0.002',
        exit_width: '0.015',
        individual_target: '0.04',
        leverage: 10,
        multiplier: '1.1',
        zone_width: '0.045',
      },
    ],
  },
  pnl_summary: {
    close_fee_rate_estimated: true,
    close_fee_rates: { BTCUSDT: '0.0004' },
    default_close_fee_rate: '0.0005',
    expected_close_commission: '1.1097',
    fill_count: 202,
    gross_realized_pnl: '348.92076984',
    net_realized_pnl: '341.33006024',
    open_unrealized_gross_pnl: '-120.78322246',
    realized_pnl_complete: true,
    total_commission_paid: '9.93366042',
    total_funding_fee: '2.34295082',
    total_net_pnl: '219.4371',
  },
  symbol_pnl: [
    {
      symbol: 'BTCUSDT',
      gross_realized: '137.00391991',
      realized_net: '133.40709609',
      commission: '3.54595220',
      funding: '-0.05087162',
      open_net: '-11.56561270',
      complete: true,
    },
  ],
  pair_positions: [
    {
      base_asset: 'BTC',
      pair: 'BTC/USDT',
      symbol: 'BTCUSDT',
      observed_at: '2026-12-23T13:38:39.112616+00:00',
      long: {
        entry_price: '48831.9',
        exchange_unrealized_pnl: '-3.41461518',
        mark_price: '47124.59240942',
        quantity: '0.0020',
        side: 'LONG',
      },
      short: {
        entry_price: '45990.45857143',
        exchange_unrealized_pnl: '-7.93893686',
        mark_price: '47124.59240942',
        quantity: '0.0070',
        side: 'SHORT',
      },
    },
  ],
  strategy_positions: [
    {
      id: 'sp-long-1',
      symbol: 'BTCUSDT',
      side: 'LONG',
      entry_price: '48831.9',
      center: '48831.90',
      take_price: '50785.176',
      average_price: '46634.4645',
      quantity: '0.0020',
      recovery_round: 1,
      stage: 'holding',
    },
    {
      id: 'sp-short-1',
      symbol: 'BTCUSDT',
      side: 'SHORT',
      entry_price: '45990.45857143',
      center: '48047.27510870',
      take_price: '44150.8402285728',
      average_price: '50209.40248859150',
      quantity: '0.0070',
      recovery_round: 3,
      stage: 'holding',
    },
  ],
  position_strategies: {
    BTCUSDT: { leverage: 10, strategy: 'zone' },
  },
  recent_fills: [
    {
      action_type: 'ENTRY',
      commission: '0.03906552',
      commission_asset: 'USDT',
      event_time: '2026-12-22T22:23:22.692000+00:00',
      exchange_order_id: '28744365199',
      exchange_trade_id: '572734274',
      net_realized_pnl: '-0.03906552',
      notional_usdt: '97.66',
      order_action: 'reentry',
      position_side: 'LONG',
      price: '48831.9',
      quantity: '0.002',
      realized_pnl: '0',
      side: 'BUY',
      symbol: 'BTCUSDT',
    },
  ],
  all_fills: [
    {
      action_type: 'CLOSE',
      commission: '0.02135201',
      commission_asset: 'USDT',
      event_time: '2026-12-22T22:23:21.261000+00:00',
      exchange_order_id: '28744365103',
      exchange_trade_id: '572734227',
      net_realized_pnl: '1.45001139',
      notional_usdt: '53.38',
      order_action: 'take',
      position_side: 'LONG',
      price: '48527.3',
      quantity: '0.0011',
      realized_pnl: '1.4713634',
      side: 'SELL',
      symbol: 'BTCUSDT',
    },
  ],
  cycles: [],
  logs: [
    {
      id: 'fill-572734274',
      level: 'TRADE',
      message: '[신규/추매 진입] BTCUSDT LONG(BUY) 0.002 @ 48,831.90 USDT',
      time: '07:23:22',
    },
  ],
  stream_status: {
    last_event_at: '2026-12-23T08:00:01.866675+00:00',
    last_reconciled_at: null,
    position_stream_connected: true,
    reason: 'account_reconciliation_incomplete',
    synchronized: false,
  },
};

export const RAW_STRATEGY_ALLOCATIONS = {
  capital: '1000',
  configured: true,
  total_units: 100,
  unit_usdt: '10',
  zone_units: 80,
  trend_units: 20,
  trend_emergency: false,
  trend_paused: true,
  zone: [
    {
      symbol: 'BTCUSDT',
      allocated_units: '50',
      cycle_target: '0.002',
      exit_width: '0.015',
      individual_target: '0.04',
      leverage: 10,
      multiplier: '1.1',
      zone_width: '0.045',
    },
  ],
  trend: [
    {
      symbol: 'SOLUSDT',
      allocated_units: '20',
      leverage: 5,
      order_units: '5',
      take_profit: '0.03',
      candle_hours: 4,
    },
  ],
};

export const RAW_FILLS_PAGE = {
  fills: [
    {
      id: 'fill-uuid-1',
      commission: '0.03906552',
      commission_asset: 'USDT',
      event_time: '2026-12-22T22:23:22.692000+00:00',
      exchange_order_id: '28744365199',
      exchange_trade_id: '572734274',
      order_action: 'reentry',
      position_side: 'LONG',
      price: '48831.9',
      quantity: '0.002',
      realized_pnl: '0',
      side: 'BUY',
      symbol: 'BTCUSDT',
    },
  ],
  next_cursor: {
    event_time: '2026-12-19T00:34:35.660000+00:00',
    id: '014196be-e1a0-4309-ad25-b7b2e55c1b4c',
  },
};

export const RAW_POSITION_HISTORY = {
  positions: [
    {
      id: 'pos-hist-1',
      symbol: 'BTCUSDT',
      position_side: 'LONG',
      closed_quantity: '0.0097',
      gross_realized: '11.19196999',
      usdt_fees: '0.37066882',
      realized_net: '10.82130117',
      opened_at: '2026-12-09T18:12:32.439000+00:00',
      closed_at: '2026-12-22T22:23:21.261000+00:00',
      close_reason: 'take',
      recovery_round: 4,
      complete: true,
    },
  ],
  truncated: false,
};

export const RAW_HISTORY = {
  fills: RAW_FILLS_PAGE.fills,
  orders: [
    {
      client_order_id: 'zrp-order-1',
      event_time: '2026-12-22T22:23:22.693000+00:00',
      exchange_order_id: '28744365199',
      filled_quantity: '0.002',
      original_quantity: '0.002',
      position_side: 'LONG',
      side: 'BUY',
      status: 'FILLED',
      symbol: 'BTCUSDT',
    },
  ],
  rest_orders: [
    {
      client_order_id: 'zrp-order-1',
      exchange_created_at: '2026-12-22T22:23:22.692000+00:00',
      exchange_order_id: '28744365199',
      exchange_updated_at: '2026-12-22T22:23:22.692000+00:00',
      observed_at: '2026-12-22T22:24:23.157510+00:00',
      filled_quantity: '0.0020',
      original_quantity: '0.0020',
      position_side: 'LONG',
      side: 'BUY',
      status: 'FILLED',
      symbol: 'BTCUSDT',
    },
  ],
  income: [
    {
      amount: '0.03319554',
      asset: 'USDT',
      event_time: '2026-12-23T08:00:00+00:00',
      exchange_transaction_id: '1880282200966637631',
      income_type: 'FUNDING_FEE',
      symbol: 'BTCUSDT',
    },
  ],
};

export const RAW_STRATEGY_HISTORY = {
  summary: {
    complete: true,
    fees: '9.56652506',
    funding: '2.29730242',
    gross: '373.13596984',
    net: '365.8667472',
  },
  fills: RAW_FILLS_PAGE.fills,
  funding: [
    {
      amount: '0.01610854',
      asset: 'USDT',
      event_time: '2026-12-23T08:00:00+00:00',
      exchange_transaction_id: '1880282206251459691',
      symbol: 'SOLUSDT',
    },
  ],
  positions: [
    {
      symbol: 'BTCUSDT',
      position_side: 'LONG',
      entry_price: '48831.9',
      quantity: '0.002',
      unrealized_pnl: '0.65385746',
      event_time: '2026-12-22T22:23:22.693000+00:00',
    },
    {
      symbol: 'BTCUSDT',
      position_side: 'SHORT',
      entry_price: '45990.45857143',
      quantity: '0.007',
      unrealized_pnl: '-14.39771576',
      event_time: '2026-12-22T21:51:22.531000+00:00',
    },
  ],
  truncated: false,
};

export const RAW_RECONCILIATION = {
  reports: [
    {
      symbol: 'BTCUSDT',
      observed_at: '2026-12-23T13:39:09.625573+00:00',
      details: {
        balance_snapshot: {
          available_usd: null,
          available_usdt: '4996.13824388',
          margin_mode: 'REGULAR_MARGIN',
          total_usdt: '5219.74181136',
        },
        current_issues: [],
        current_verified: true,
        position_mismatches: {},
        position_snapshot: {
          positions: [
            { side: 'LONG', quantity: '0.0020', entry_price: '48831.9' },
            { side: 'SHORT', quantity: '0.0070', entry_price: '45990.45857143' },
          ],
        },
        reasons: ['history_coverage_unverified'],
        synchronized: false,
      },
    },
  ],
};

export const RAW_HISTORY_RECOVERY = {
  runs: [
    {
      symbol: 'BTCUSDT',
      kind: 'fills',
      status: 'window_complete',
      reason: null,
      counts: { fills_added: 3, income_added: 1, windows_checked: 1 },
      started_at: '2026-12-23T13:31:04.180442+00:00',
      finished_at: '2026-12-23T13:31:07.772271+00:00',
    },
  ],
  unresolved_gaps: [],
};

export const RAW_CANDLES = {
  exchange: 'binance',
  mode: 'demo',
  symbol: 'BTCUSDT',
  interval: '15m',
  candles: [
    {
      time: 1798029000,
      open: '47345.70',
      high: '47347.30',
      low: '47294.70',
      close: '47347.30',
      volume: '22922.8939',
    },
  ],
};

export const RAW_ORDERBOOK = {
  channel: 'orderbook',
  exchange: 'binance',
  mode: 'demo',
  symbol: 'BTCUSDT',
  exchange_time: 1798033159171,
  data: {
    asks: [['47156.70', '0.0012']],
    bids: [['47147.80', '0.0018']],
  },
};

export const RAW_INSTRUMENTS = {
  exchange: 'binance',
  mode: 'demo',
  market_source: 'binance_demo',
  intervals: ['15m', '1h', '4h', '1d'],
  instruments: [
    {
      base_asset: 'BTC',
      category: 'crypto',
      contract_type: 'PERPETUAL',
      price_tick: '0.10',
      symbol: 'BTCUSDT',
    },
  ],
};

export const RAW_WATCHLIST = {
  exchange: 'binance',
  mode: 'demo',
  items: [
    {
      symbol: 'SOXLUSDT',
      base_asset: 'SOXL',
      category: 'tradfi',
      is_favorite: true,
      created_at: '2026-12-09T06:33:38.187026+00:00',
    },
  ],
};

export const RAW_NOTIFICATIONS_ARRAY = [
  {
    provider: 'telegram',
    destination: '-1001234567890',
    interval_minutes: 60,
    token_configured: true,
    last_status: 'sent',
    last_sent_at: '2026-12-23T12:00:00+00:00',
  },
  {
    provider: 'slack',
    destination: '',
    interval_minutes: 0,
    token_configured: false,
    last_status: null,
    last_sent_at: null,
  },
];
