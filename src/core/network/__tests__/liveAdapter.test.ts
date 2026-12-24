import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AccountProbeResult,
  AccountSummary,
  CandleBar,
  DashboardResponse,
  FillsCursorPage,
  HistoryRecoveryResponse,
  HistoryResponse,
  InstrumentsResponse,
  MarketMark,
  NotificationsResponse,
  OrderbookSnapshot,
  PositionHistoryRecord,
  ReconciliationResponse,
  StrategyAllocationResponse,
  StrategyHistoryResponse,
  WatchlistItem,
} from '@/types/domain';
import {
  apiJson,
  isUsingMockTransport,
  setCustomFetchTransport,
  setHttpAuthState,
  type FetchTransport,
} from '@/core/network/httpClient';
import {
  LIVE_SCHEMA_WARNING_EVENT,
  LiveWriteBlockedError,
  setLivePolicyOverrideForTests,
} from '@/core/network/livePolicy';
import {
  adaptHistoryResponse,
  adaptPositionHistoryResponse,
  adaptSsePositionPayload,
  clearLiveAdapterCachesForTests,
  createLiveFetchTransport,
  fractionToPctString,
  parseTimestampMs,
  pctToFractionString,
} from '@/core/network/liveAdapter';
import { getAccountRuntimeSummary } from '@/core/scope/accountSummaryCache';
import { clearAccountScopedStorage } from '@/core/storage/storageKeys';
import { mockFetchTransport } from '@/core/network/mockServer';
import {
  LIVE_ACCOUNT_ID,
  RAW_ACCOUNTS_ARRAY,
  RAW_CANDLES,
  RAW_DASHBOARD,
  RAW_FILLS_PAGE,
  RAW_HISTORY,
  RAW_HISTORY_RECOVERY,
  RAW_INSTRUMENTS,
  RAW_MARKET_MARKS,
  RAW_NOTIFICATIONS_ARRAY,
  RAW_ORDERBOOK,
  RAW_POSITION_HISTORY,
  RAW_RECONCILIATION,
  RAW_STRATEGY_ALLOCATIONS,
  RAW_STRATEGY_HISTORY,
  RAW_WATCHLIST,
} from './fixtures/liveBackendFixtures';

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('liveAdapter & livePolicy contract tests', () => {
  beforeEach(() => {
    clearLiveAdapterCachesForTests();
    setLivePolicyOverrideForTests({
      mode: 'live',
      writesEnabled: false,
      liveTradingWritesEnabled: false,
    });
    setHttpAuthState({ role: 'admin', csrf: 'test-csrf' });
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    setLivePolicyOverrideForTests(null);
    setHttpAuthState({ role: null, csrf: '' });
  });

  it('keeps isUsingMockTransport() false in live adapter mode and true in mock mode', () => {
    setCustomFetchTransport(createLiveFetchTransport(vi.fn()), 'live');
    expect(isUsingMockTransport()).toBe(false);

    setCustomFetchTransport(mockFetchTransport, 'mock');
    expect(isUsingMockTransport()).toBe(true);
  });

  it('converts Decimal strategy rates bidirectionally without floating-point drift or 100x scaling bugs', () => {
    expect(fractionToPctString('0.045')).toBe('4.5');
    expect(fractionToPctString('0.04')).toBe('4');
    expect(fractionToPctString('0.005')).toBe('0.5');

    expect(pctToFractionString('4.5', 'zone_width')).toBe('0.045');
    expect(pctToFractionString('4', 'individual_target')).toBe('0.04');
    expect(pctToFractionString('0.5', 'zone_width')).toBe('0.005');

    expect(() => pctToFractionString('0', 'zone_width')).toThrow();
    expect(() => pctToFractionString('-1', 'zone_width')).toThrow();
    expect(() => pctToFractionString('100', 'zone_width')).toThrow();
    expect(() => pctToFractionString('150', 'zone_width')).toThrow();
  });

  it('parses ISO-8601, epoch sec/ms, and HH:MM:SS timestamps cleanly', () => {
    expect(parseTimestampMs('2026-12-23T13:38:52+00:00')).toBe(
      Date.parse('2026-12-23T13:38:52+00:00'),
    );
    expect(parseTimestampMs(1798029000)).toBe(1798029000000);
    expect(parseTimestampMs(1798033159171)).toBe(1798033159171);
    const hhmmss = parseTimestampMs('07:23:22');
    expect(Number.isFinite(hhmmss)).toBe(true);
    expect(hhmmss).toBeGreaterThan(1_700_000_000_000);
  });

  it('adapts all 14 real-backend read endpoints through createLiveFetchTransport', async () => {
    const mockUpstream = vi.fn<FetchTransport>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      const pathname = new URL(url, 'http://localhost').pathname;

      if (pathname === '/api/accounts') return jsonRes(RAW_ACCOUNTS_ARRAY);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/market-marks`)
        return jsonRes(RAW_MARKET_MARKS);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/dashboard`)
        return jsonRes(RAW_DASHBOARD);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/strategy-allocations`)
        return jsonRes(RAW_STRATEGY_ALLOCATIONS);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/history/fills`)
        return jsonRes(RAW_FILLS_PAGE);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/position-history`)
        return jsonRes(RAW_POSITION_HISTORY);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/history`)
        return jsonRes(RAW_HISTORY);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/strategies/zone/history`)
        return jsonRes(RAW_STRATEGY_HISTORY);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/reconciliation`)
        return jsonRes(RAW_RECONCILIATION);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/history-recovery`)
        return jsonRes(RAW_HISTORY_RECOVERY);
      if (pathname === '/api/market/candles') return jsonRes(RAW_CANDLES);
      if (pathname === '/api/market/orderbook') return jsonRes(RAW_ORDERBOOK);
      if (pathname === '/api/market/instruments') return jsonRes(RAW_INSTRUMENTS);
      if (pathname === '/api/watchlist') return jsonRes(RAW_WATCHLIST);
      if (pathname === `/api/accounts/${LIVE_ACCOUNT_ID}/notifications`)
        return jsonRes(RAW_NOTIFICATIONS_ARRAY);

      return jsonRes({ detail: 'not found' }, 404);
    });

    setCustomFetchTransport(createLiveFetchTransport(mockUpstream), 'live');

    // 1. Accounts array -> { accounts } + alias
    const accRes = await apiJson<{ accounts: AccountSummary[] }>('/api/accounts?mode=demo');
    expect(accRes.accounts).toHaveLength(1);
    expect(accRes.accounts[0].alias).toBe('REDACTED_ALIAS');

    // 2. Market marks array -> Record + epoch ms
    const marksRes = await apiJson<{ marks: Record<string, MarketMark> }>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/market-marks?mode=demo`,
    );
    expect(marksRes.marks.BTCUSDT.price).toBe('47127.89976449');
    expect(marksRes.marks.BTCUSDT.exchange_time).toBe(Date.parse('2026-12-23T13:38:52+00:00'));

    // 3, 4, 5, 6. Dashboard (pnl_summary, strategy_positions join, settings decimal->%, logs/fills/stream)
    const dash = await apiJson<DashboardResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/dashboard?mode=demo&symbol=BTCUSDT`,
    );
    expect(dash.account_id).toBe(LIVE_ACCOUNT_ID);
    expect(dash.pnl_summary.open_unrealized_pnl).toBe('-120.78322246');
    expect(dash.pnl_summary.expected_close_fee).toBe('1.1097');
    expect(dash.pnl_summary.funding_fee).toBe('2.34295082');
    expect(dash.pnl_summary.open_position_margin).toBe('223.59');
    expect(dash.pnl_summary.symbol_pnl.BTCUSDT.realized_gross).toBe('137.00391991');
    expect(dash.default_close_fee_rate).toBe('0.0005');
    expect(dash.close_fee_rates.BTCUSDT).toBe('0.0004');
    // strategy_positions joined onto pair_positions
    expect(dash.pair_positions[0].take_profit_long).toBe('50785.176');
    expect(dash.pair_positions[0].add_long).toBe('46634.4645');
    expect(dash.pair_positions[0].take_profit_short).toBe('44150.8402285728');
    expect(dash.pair_positions[0].add_short).toBe('50209.40248859150');
    // settings array -> Record + % conversion
    expect(dash.settings.symbols?.BTCUSDT.allocated_units).toBe(50);
    expect(dash.settings.symbols?.BTCUSDT.zone_gap_pct).toBe('4.5');
    expect(dash.settings.symbols?.BTCUSDT.target_profit_pct).toBe('4');
    expect(dash.settings.symbols?.BTCUSDT.martingale_multiplier).toBe('1.1');
    // stream_status & fills
    expect(dash.stream_status?.history_verified).toBe(false);
    expect(dash.stream_status?.detail).toBe('account_reconciliation_incomplete');
    expect(dash.recent_fills[0].notional).toBe('97.66');
    expect(dash.recent_fills[0].id).toBe('572734274');
    expect(dash.logs[0].timestamp).toBeGreaterThan(1_700_000_000_000);

    // 7. Strategy allocations (zone + trend take_profit -> %)
    const alloc = await apiJson<StrategyAllocationResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/strategy-allocations?mode=demo`,
    );
    expect(alloc.zone[0].zone_gap_pct).toBe('4.5');
    expect(alloc.zone[0].target_profit_pct).toBe('4');
    expect(alloc.trend[0].trend_tp_pct).toBe('3');

    // 8. Fills cursor page & microsecond cursor round-trip
    const fillsPage = await apiJson<FillsCursorPage>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/history/fills?mode=demo&limit=10`,
    );
    expect(fillsPage.items).toHaveLength(1);
    expect(fillsPage.has_more).toBe(true);
    expect(fillsPage.next_cursor?.id).toBe('014196be-e1a0-4309-ad25-b7b2e55c1b4c');

    // Next page request must send exact raw microsecond ISO string back to upstream
    await apiJson<FillsCursorPage>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/history/fills?mode=demo&cursor_time=${fillsPage.next_cursor!.event_time}&cursor_id=${fillsPage.next_cursor!.id}`,
    );
    const lastCallUrl = String(mockUpstream.mock.calls.at(-1)?.[0]);
    const sentParams = new URL(lastCallUrl, 'http://localhost').searchParams;
    expect(sentParams.get('cursor_time')).toBe('2026-12-19T00:34:35.660000+00:00');

    // 9. Position history
    const posHist = await apiJson<{ items: PositionHistoryRecord[] }>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/position-history?mode=demo`,
    );
    expect(posHist.items[0].side).toBe('LONG');
    expect(posHist.items[0].quantity).toBe('0.0097');
    expect(posHist.items[0].net_pnl).toBe('10.82130117');
    expect(posHist.items[0].entry_price).toBeNull();
    expect(posHist.items[0].exit_price).toBeNull();
    expect(posHist.items[0].close_reason).toBe('take');
    expect(posHist.items[0].recovery_round).toBe(4);
    expect(posHist.items[0].complete).toBe(true);

    // 10. History
    const hist = await apiJson<HistoryResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/history?mode=demo`,
    );
    expect(hist.orders[0].quantity).toBe('0.002');
    expect(hist.orders[0].price).toBeNull();
    expect(hist.orders[0].type).toBeNull();
    expect(hist.orders[0].client_order_id).toBe('zrp-order-1');
    expect(hist.orders[0].executed_avg_price).toBe('48831.9');
    expect(hist.orders[0].executed_fill_count).toBe(1);
    expect(hist.orders[0].order_action).toBe('reentry');
    expect(hist.rest_orders[0].source).toBe('rest');
    expect(hist.rest_orders[0].executed_avg_price).toBe('48831.9');
    expect(hist.income[0].income).toBe('0.03319554');

    // Dashboard fetch populates in-memory accountSummaryCache and logout clears it
    const cachedSummary = getAccountRuntimeSummary('binance', 'demo', LIVE_ACCOUNT_ID);
    expect(cachedSummary).not.toBeNull();
    expect(cachedSummary?.bot_running).toBe(true);
    expect(cachedSummary?.active_symbol_count).toBe(1);
    expect(cachedSummary?.total_net_pnl).toBe('219.4371');
    clearAccountScopedStorage();
    expect(getAccountRuntimeSummary('binance', 'demo', LIVE_ACCOUNT_ID)).toBeNull();

    // 11. Strategy history (summary keys + flat positions grouped into PairPosition)
    const stratHist = await apiJson<StrategyHistoryResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/strategies/zone/history?mode=demo`,
    );
    expect(stratHist.summary.net_realized_pnl).toBe('365.8667472');
    expect(stratHist.summary.realized_pnl).toBe('373.13596984');
    expect(stratHist.positions).toHaveLength(1);
    expect(stratHist.positions[0].long?.quantity).toBe('0.002');
    expect(stratHist.positions[0].short?.quantity).toBe('0.007');
    expect(stratHist.funding[0].income).toBe('0.01610854');

    // 12. Reconciliation & history recovery
    const recon = await apiJson<ReconciliationResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/reconciliation?mode=demo`,
    );
    expect(recon.items).toHaveLength(1);
    expect(recon.items[0].status).toBe('matched');
    expect(recon.balance_snapshot?.margin_mode).toBe('REGULAR_MARGIN');
    expect(recon.items[0].details.position_snapshot?.positions).toHaveLength(2);

    const recov = await apiJson<HistoryRecoveryResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/history-recovery?mode=demo`,
    );
    expect(recov.runs[0].recovered_fills).toBe(4);

    // 13. Candles, orderbook, instruments
    const candles = await apiJson<{ candles: CandleBar[] }>(
      '/api/market/candles?mode=demo&symbol=BTCUSDT&interval=15m',
    );
    expect(typeof candles.candles[0].open).toBe('number');
    expect(candles.candles[0].close).toBe(47347.3);

    const book = await apiJson<OrderbookSnapshot>(
      '/api/market/orderbook?mode=demo&symbol=BTCUSDT',
    );
    expect(book.asks[0]).toEqual(['47156.70', '0.0012']);
    expect(book.bids[0]).toEqual(['47147.80', '0.0018']);

    const inst = await apiJson<InstrumentsResponse>('/api/market/instruments?mode=demo');
    expect(inst.supported_intervals).toEqual(['15m', '1h', '4h', '1d']);
    expect(inst.instruments[0].quote_asset).toBe('USDT');

    // 14. Watchlist
    const wl = await apiJson<{ items: WatchlistItem[] }>('/api/watchlist?mode=demo');
    expect(wl.items[0].favorite).toBe(true);
    expect(wl.items[0].added_at).toBe(Date.parse('2026-12-09T06:33:38.187026+00:00'));

    // Notifications array -> { telegram, slack }
    const notif = await apiJson<NotificationsResponse>(
      `/api/accounts/${LIVE_ACCOUNT_ID}/notifications?mode=demo`,
    );
    expect(notif.telegram.enabled).toBe(true);
    expect(notif.telegram.chat_id).toBe('-1001234567890');
    expect(notif.telegram.has_token).toBe(true);
    expect(notif.slack.enabled).toBe(false);
    expect(notif.slack.has_token).toBe(false);
  });

  it('enforces 2-tier write safety gate (safe read-only default -> DEMO writes -> explicit LIVE writes)', async () => {
    const upstreamSpy = vi.fn<FetchTransport>(async () => jsonRes({ ok: true }));
    setCustomFetchTransport(createLiveFetchTransport(upstreamSpy), 'live');

    // Tier 0: Default live read-only allows auth mutations, blocks trading/config writes
    await apiJson('/api/auth/login', {
      method: 'POST',
      body: { username: 'guest', password: 'secret' },
    });
    expect(upstreamSpy).toHaveBeenCalledTimes(1);

    await expect(
      apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/start?mode=demo`, { method: 'POST' }),
    ).rejects.toThrow(LiveWriteBlockedError);
    expect(upstreamSpy).toHaveBeenCalledTimes(1);

    // Tier 1: VITE_LIVE_WRITES=true unlocks DEMO writes, still blocks LIVE (query or body)
    setLivePolicyOverrideForTests({
      mode: 'live',
      writesEnabled: true,
      liveTradingWritesEnabled: false,
    });

    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/start?mode=demo`, { method: 'POST' });
    expect(upstreamSpy).toHaveBeenCalledTimes(2);

    await expect(
      apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/start?mode=live`, { method: 'POST' }),
    ).rejects.toThrow(LiveWriteBlockedError);

    await expect(
      apiJson('/api/accounts/probe?exchange=binance', {
        method: 'POST',
        body: { exchange: 'binance', mode: 'live', api_key: 'k', api_secret: 's' },
      }),
    ).rejects.toThrow(LiveWriteBlockedError);
    expect(upstreamSpy).toHaveBeenCalledTimes(2);

    // Tier 2: VITE_ALLOW_LIVE_TRADING_WRITES=true unlocks LIVE writes
    setLivePolicyOverrideForTests({
      mode: 'live',
      writesEnabled: true,
      liveTradingWritesEnabled: true,
    });
    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/start?mode=live`, { method: 'POST' });
    expect(upstreamSpy).toHaveBeenCalledTimes(3);
  });

  it('serializes all 6 verified write payloads and rewrites bot pause paths accurately', async () => {
    setLivePolicyOverrideForTests({
      mode: 'live',
      writesEnabled: true,
      liveTradingWritesEnabled: false,
    });

    const recorded: Array<{ url: string; method: string; body: unknown }> = [];
    const upstreamSpy = vi.fn<FetchTransport>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method ?? 'GET').toUpperCase();
      const parsedBody =
        typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : null;
      recorded.push({ url, method, body: parsedBody });

      if (url.startsWith('/api/accounts/probe')) {
        return jsonRes({
          exchange: 'binance',
          mode: 'demo',
          available_usdt: '5000',
          hedge_mode: true,
          margin_mode: 'REGULAR_MARGIN',
          trade_allowed: true,
          account_alias: 'ALIAS-1',
          confirmation: 'CONF-1',
        });
      }
      if (url.includes('/strategy-allocations')) {
        return jsonRes(RAW_STRATEGY_ALLOCATIONS);
      }
      if (url.includes('/notifications/telegram')) {
        return jsonRes(RAW_NOTIFICATIONS_ARRAY[0]);
      }
      return jsonRes({ ok: true });
    });

    setCustomFetchTransport(createLiveFetchTransport(upstreamSpy), 'live');

    // 1. Account probe: api_secret -> secret, account_alias -> confirmed_alias
    const probe = await apiJson<AccountProbeResult>('/api/accounts/probe?exchange=binance', {
      method: 'POST',
      body: { exchange: 'binance', mode: 'demo', api_key: 'K1', api_secret: 'S1' },
    });
    expect(recorded[0].body).toEqual({
      exchange: 'binance',
      mode: 'demo',
      api_key: 'K1',
      secret: 'S1',
    });
    expect(probe.confirmed_alias).toBe('ALIAS-1');

    // 2. Strategy allocations: % -> fractional Decimal strings
    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/strategy-allocations?mode=demo`, {
      method: 'PUT',
      body: {
        capital: '1000',
        total_units: 100,
        zone_units: 80,
        trend_units: 20,
        zone: [
          {
            symbol: 'BTCUSDT',
            enabled: true,
            allocated_units: 50,
            zone_gap_pct: '4.5',
            target_profit_pct: '4',
            martingale_multiplier: '1.1',
            leverage: 10,
          },
        ],
        trend: [
          {
            symbol: 'SOLUSDT',
            enabled: true,
            allocated_units: 20,
            trend_tp_pct: '3',
            leverage: 5,
            order_units: 5,
          },
        ],
      },
    });
    expect(recorded[1].body).toEqual({
      capital: '1000',
      total_units: 100,
      zone_units: 80,
      trend_units: 20,
      zone: [
        {
          symbol: 'BTCUSDT',
          allocated_units: '50',
          leverage: 10,
          multiplier: '1.1',
          zone_width: '0.045',
          individual_target: '0.04',
        },
      ],
      trend: [
        {
          symbol: 'SOLUSDT',
          allocated_units: '20',
          leverage: 5,
          order_units: '5',
          take_profit: '0.03',
        },
      ],
    });

    // 3. Notifications PUT: chat_id/enabled -> destination/interval_minutes
    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/notifications/telegram?mode=demo`, {
      method: 'PUT',
      body: { enabled: true, interval_minutes: 30, chat_id: '-100999' },
    });
    expect(recorded[2].body).toEqual({
      destination: '-100999',
      interval_minutes: 30,
    });

    // 4. Watchlist PUT (injects base_asset & category) & PATCH (favorite -> is_favorite)
    await apiJson('/api/watchlist/BTCUSDT?mode=demo', { method: 'PUT' });
    expect(recorded[3].body).toEqual({ base_asset: 'BTC', category: 'crypto' });

    await apiJson('/api/watchlist/BTCUSDT/favorite?mode=demo', {
      method: 'PATCH',
      body: { favorite: true },
    });
    expect(recorded[4].body).toEqual({ is_favorite: true });

    // 5. Bot pause path rewrites (/bot/pause -> /bot/stop, /strategies/trend/pause -> /strategies/trend/stop)
    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/pause?mode=demo`, { method: 'POST' });
    expect(recorded[5].url).toBe(`/api/accounts/${LIVE_ACCOUNT_ID}/bot/stop?mode=demo`);

    await apiJson(`/api/accounts/${LIVE_ACCOUNT_ID}/strategies/trend/pause?mode=demo`, {
      method: 'POST',
    });
    expect(recorded[6].url).toBe(
      `/api/accounts/${LIVE_ACCOUNT_ID}/strategies/trend/stop?mode=demo`,
    );
  });

  it('emits non-blocking zone-live-schema-warning on unexpected Admin notification or SSE payloads', async () => {
    const warnings: unknown[] = [];
    const listener = (e: Event) => warnings.push((e as CustomEvent).detail);
    window.addEventListener(LIVE_SCHEMA_WARNING_EVENT, listener);

    try {
      const upstreamSpy = vi.fn<FetchTransport>(async () => jsonRes({ unexpected: true }));
      setCustomFetchTransport(createLiveFetchTransport(upstreamSpy), 'live');

      const notif = await apiJson<NotificationsResponse>(
        `/api/accounts/${LIVE_ACCOUNT_ID}/notifications?mode=demo`,
      );
      expect(notif.telegram.enabled).toBe(false);
      expect(notif.slack.enabled).toBe(false);
      expect(warnings.length).toBe(1);

      adaptSsePositionPayload({ strange_field: 123 }, '/api/accounts/acc-1/positions/stream');
      expect(warnings.length).toBe(2);
    } finally {
      window.removeEventListener(LIVE_SCHEMA_WARNING_EVENT, listener);
    }
  });

  it('computes exact Decimal VWAP on orders only when matched fills cover 100% of filled_quantity', () => {
    const adapted = adaptHistoryResponse({
      fills: [
        {
          id: 'f-1',
          exchange_order_id: 'ORD-EXACT',
          symbol: 'BTCUSDT',
          side: 'BUY',
          position_side: 'LONG',
          price: '100',
          quantity: '1',
          order_action: 'average',
          event_time: '2026-12-23T00:00:00Z',
        },
        {
          id: 'f-2',
          exchange_order_id: 'ORD-EXACT',
          symbol: 'BTCUSDT',
          side: 'BUY',
          position_side: 'LONG',
          price: '130',
          quantity: '2',
          order_action: 'average',
          event_time: '2026-12-23T00:00:01Z',
        },
        {
          id: 'f-3',
          exchange_order_id: 'ORD-TRUNCATED',
          symbol: 'BTCUSDT',
          side: 'SELL',
          position_side: 'LONG',
          price: '150',
          quantity: '1',
          order_action: 'take',
          event_time: '2026-12-23T00:00:02Z',
        },
      ],
      orders: [
        {
          exchange_order_id: 'ORD-EXACT',
          client_order_id: 'cli-exact',
          symbol: 'BTCUSDT',
          side: 'BUY',
          position_side: 'LONG',
          status: 'FILLED',
          original_quantity: '3',
          filled_quantity: '3.0',
          event_time: '2026-12-23T00:00:01Z',
        },
        {
          exchange_order_id: 'ORD-TRUNCATED',
          client_order_id: 'cli-trunc',
          symbol: 'BTCUSDT',
          side: 'SELL',
          position_side: 'LONG',
          status: 'FILLED',
          original_quantity: '5',
          filled_quantity: '5',
          event_time: '2026-12-23T00:00:02Z',
        },
      ],
      rest_orders: [],
      income: [],
    });

    const exact = adapted.orders.find((o) => o.exchange_order_id === 'ORD-EXACT')!;
    expect(exact.price).toBeNull();
    expect(exact.type).toBeNull();
    // (100*1 + 130*2) / 3 = 360 / 3 = 120
    expect(exact.executed_avg_price).toBe('120');
    expect(exact.executed_fill_count).toBe(2);
    expect(exact.order_action).toBe('average');

    // Truncated fills (sum 1 !== filled_quantity 5) must NOT attach misleading partial VWAP
    const truncated = adapted.orders.find((o) => o.exchange_order_id === 'ORD-TRUNCATED')!;
    expect(truncated.price).toBeNull();
    expect(truncated.executed_avg_price).toBeUndefined();
    expect(truncated.executed_fill_count).toBeUndefined();

    // Position history preserves null prices and incomplete flag
    const incompletePos = adaptPositionHistoryResponse({
      positions: [
        {
          id: 'pos-inc-1',
          symbol: 'ETHUSDT',
          position_side: 'SHORT',
          closed_quantity: '0.5',
          gross_realized: '-5',
          usdt_fees: '0.2',
          realized_net: '-5.2',
          opened_at: '2026-12-22T00:00:00Z',
          closed_at: '2026-12-23T00:00:00Z',
          close_reason: 'emergency',
          recovery_round: 2,
          complete: false,
        },
      ],
    });
    expect(incompletePos.items[0].entry_price).toBeNull();
    expect(incompletePos.items[0].exit_price).toBeNull();
    expect(incompletePos.items[0].close_reason).toBe('emergency');
    expect(incompletePos.items[0].recovery_round).toBe(2);
    expect(incompletePos.items[0].complete).toBe(false);
  });
});
