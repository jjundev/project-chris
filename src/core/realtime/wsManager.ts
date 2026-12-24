import type { CandleInterval, ExchangeId, TradingMode, WsChannel, WsEnvelope } from '@/types/domain';
import { isUsingMockTransport } from '@/core/network/httpClient';
import { adaptCandleBar } from '@/core/network/liveAdapter';
import { generateMockOrderbook } from '@/core/network/mockServer';

export interface WsSubscriptionSpec {
  exchange: ExchangeId;
  mode: TradingMode;
  symbol: string;
  channel: WsChannel;
  interval?: CandleInterval;
  /** Distinguish inflection vs trading candle reconnect policy */
  context?: 'trading' | 'inflection';
}

export interface WsValidationExpectation {
  exchange: ExchangeId;
  mode: TradingMode;
  symbol: string;
  channel: WsChannel;
  interval?: CandleInterval;
}

const MAX_FUTURE_DRIFT_MS = 5_000;

/**
 * wn() WebSocket envelope validator (screen_logic_analysis.md §1.3 & §9.3)
 * - Meta fields must strictly match
 * - 0 < exchange_time <= nowMs + 5000ms
 */
export function validateWsEnvelope<T = unknown>(
  raw: unknown,
  expected: WsValidationExpectation,
  nowMs = Date.now(),
): WsEnvelope<T> | null {
  if (!raw || typeof raw !== 'object') return null;
  const msg = raw as Partial<WsEnvelope<T>>;

  if (
    msg.exchange !== expected.exchange ||
    msg.mode !== expected.mode ||
    msg.symbol !== expected.symbol ||
    msg.channel !== expected.channel
  ) {
    return null;
  }

  if (expected.interval && msg.interval !== expected.interval) {
    return null;
  }

  if (
    typeof msg.exchange_time !== 'number' ||
    !Number.isFinite(msg.exchange_time) ||
    msg.exchange_time <= 0 ||
    msg.exchange_time > nowMs + MAX_FUTURE_DRIFT_MS
  ) {
    return null;
  }

  return msg as WsEnvelope<T>;
}

export function buildMarketWsUrl(spec: WsSubscriptionSpec): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({
    exchange: spec.exchange,
    mode: spec.mode,
    symbol: spec.symbol,
    channel: spec.channel,
  });
  if (spec.interval) {
    params.set('interval', spec.interval);
  }
  return `${protocol}//${window.location.host}/api/ws/market/v2?${params.toString()}`;
}

export interface WsSubscriptionCallbacks<T = unknown> {
  onData: (envelope: WsEnvelope<T>) => void;
  onStale?: () => void;
  onStatusChange?: (status: 'connecting' | 'open' | 'stale' | 'closed') => void;
}

function getStaleTimeoutMs(spec: WsSubscriptionSpec): number | null {
  if (spec.channel === 'orderbook') return 12_000;
  if (spec.channel === 'candle') {
    if (spec.context === 'inflection') return null;
    return spec.exchange === 'bybit' ? 75_000 : 20_000;
  }
  if (spec.channel === 'ticker') {
    return spec.context === 'inflection' ? null : 5_000;
  }
  return null;
}

function getBaseReconnectMs(spec: WsSubscriptionSpec): number {
  switch (spec.channel) {
    case 'orderbook':
      return 1_000;
    case 'candle':
      return spec.context === 'inflection' ? 4_000 : 1_500;
    case 'mark':
      return 2_000;
    case 'ticker':
      return spec.context === 'inflection' ? 4_000 : 3_000;
  }
}

/**
 * Route-scoped WebSocket subscription manager supporting exact backoff & stale watchdog policies.
 * Automatically switches to lightweight synthetic ticks when the app runs on Mock Transport.
 */
export function subscribeMarketWs<T = unknown>(
  spec: WsSubscriptionSpec,
  callbacks: WsSubscriptionCallbacks<T>,
): () => void {
  let closed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let watchdogTimer: number | null = null;
  let mockTimer: number | null = null;
  let attempt = 0;
  let lastMessageAt = Date.now();
  let lastExchangeTime = 0;

  // Mock transport mode: emit deterministic live updates so charts/orderbook feel alive
  if (isUsingMockTransport()) {
    callbacks.onStatusChange?.('open');
    const emitMock = () => {
      if (closed) return;
      const nowMs = Date.now();
      let data: unknown = null;
      if (spec.channel === 'orderbook') {
        const snap = generateMockOrderbook(spec.symbol);
        data = { asks: snap.asks, bids: snap.bids };
      } else if (spec.channel === 'mark') {
        const base =
          spec.symbol === 'BTCUSDT'
            ? 96420.5
            : spec.symbol === 'ETHUSDT'
              ? 3412.8
              : spec.symbol === 'SOLUSDT'
                ? 214.65
                : 100;
        const delta = Math.sin(nowMs / 2500 + spec.symbol.length) * base * 0.0007;
        data = { price: (base + delta).toFixed(base >= 100 ? 2 : 4) };
      } else if (spec.channel === 'ticker') {
        const base =
          spec.symbol === 'BTCUSDT'
            ? 96420.5
            : spec.symbol === 'ETHUSDT'
              ? 3412.8
              : spec.symbol === 'SOLUSDT'
                ? 214.65
                : 100;
        const delta = Math.sin(nowMs / 2500 + spec.symbol.length) * base * 0.0007;
        data = { last_price: (base + delta).toFixed(base >= 100 ? 2 : 4) };
      }
      if (data) {
        callbacks.onData({
          exchange: spec.exchange,
          mode: spec.mode,
          symbol: spec.symbol,
          channel: spec.channel,
          interval: spec.interval,
          exchange_time: nowMs,
          data: data as T,
        });
      }
    };
    emitMock();
    mockTimer = window.setInterval(emitMock, spec.channel === 'orderbook' ? 1500 : 2000);
    return () => {
      closed = true;
      if (mockTimer !== null) window.clearInterval(mockTimer);
      callbacks.onStatusChange?.('closed');
    };
  }

  const staleTimeoutMs = getStaleTimeoutMs(spec);
  const baseDelay = getBaseReconnectMs(spec);
  const useExponential =
    spec.channel === 'orderbook' ||
    (spec.channel === 'candle' && spec.context !== 'inflection');

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (watchdogTimer !== null) {
      window.clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (closed) return;
    const delay = useExponential ? Math.min(30_000, baseDelay * 2 ** attempt) : baseDelay;
    attempt += 1;
    reconnectTimer = window.setTimeout(connect, delay);
  };

  const connect = () => {
    if (closed) return;
    callbacks.onStatusChange?.('connecting');
    lastMessageAt = Date.now();

    try {
      socket = new WebSocket(buildMarketWsUrl(spec));
    } catch {
      callbacks.onStatusChange?.('stale');
      scheduleReconnect();
      return;
    }

    socket.onopen = () => {
      attempt = 0;
      lastMessageAt = Date.now();
      callbacks.onStatusChange?.('open');
    };

    socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data));
        const valid = validateWsEnvelope<T>(parsed, {
          exchange: spec.exchange,
          mode: spec.mode,
          symbol: spec.symbol,
          channel: spec.channel,
          interval: spec.interval,
        });
        if (!valid) return;
        // Orderbook drops out-of-order timestamps
        if (spec.channel === 'orderbook' && valid.exchange_time < lastExchangeTime) {
          return;
        }
        lastExchangeTime = valid.exchange_time;
        lastMessageAt = Date.now();
        if (valid.data === null) {
          callbacks.onStale?.();
          return;
        }
        if (spec.channel === 'candle') {
          const normalizedBar = adaptCandleBar(valid.data);
          if (!normalizedBar) return;
          callbacks.onData({
            ...valid,
            data: normalizedBar as unknown as T,
          });
          return;
        }
        callbacks.onData(valid);
      } catch {
        // ignore malformed frames
      }
    };

    socket.onclose = () => {
      if (closed) return;
      callbacks.onStatusChange?.('stale');
      scheduleReconnect();
    };

    socket.onerror = () => {
      socket?.close();
    };

    if (staleTimeoutMs !== null && watchdogTimer === null) {
      watchdogTimer = window.setInterval(() => {
        if (closed) return;
        if (Date.now() - lastMessageAt > staleTimeoutMs) {
          callbacks.onStale?.();
          callbacks.onStatusChange?.('stale');
          socket?.close();
        }
      }, 2_000);
    }
  };

  connect();

  return () => {
    closed = true;
    clearTimers();
    if (socket) {
      socket.onclose = null;
      socket.close();
      socket = null;
    }
    callbacks.onStatusChange?.('closed');
  };
}
