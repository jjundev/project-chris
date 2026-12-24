import type { AuthRole, ExchangeId, TradingMode } from '@/types/domain';
import { appendExchangeQuery, isUsingMockTransport, rawFetch } from '@/core/network/httpClient';
import { adaptSsePositionPayload } from '@/core/network/liveAdapter';

export type SseConnectionState = 'idle' | 'connecting' | 'connected' | 'stale' | 'disabled';

export interface PositionSseOptions {
  role: AuthRole | null;
  accountId: string | null;
  exchange: ExchangeId;
  mode: TradingMode;
  onEvent: (payload: unknown) => void;
  onStateChange?: (state: SseConnectionState) => void;
  readTimeoutMs?: number;
  reconnectDelayMs?: number;
}

/**
 * HTTP SSE reader for `/api/accounts/{id}/positions/stream?mode={mode}`
 * - Strictly disabled for Guest (`role !== 'admin'`) — makes 0 network requests!
 * - 20s read watchdog cancels reader & marks stale, reconnects after 1.5s.
 */
export function subscribePositionSse(options: PositionSseOptions): () => void {
  const {
    role,
    accountId,
    exchange,
    mode,
    onEvent,
    onStateChange,
    readTimeoutMs = 20_000,
    reconnectDelayMs = 1_500,
  } = options;

  // Hard security / permission boundary: Guest never opens /positions/stream
  if (role !== 'admin' || !accountId) {
    onStateChange?.('disabled');
    return () => {};
  }

  if (isUsingMockTransport()) {
    onStateChange?.('connected');
    return () => {
      onStateChange?.('idle');
    };
  }

  let closed = false;
  let abortController: AbortController | null = null;
  let reconnectTimer: number | null = null;

  const scheduleReconnect = () => {
    if (closed) return;
    onStateChange?.('stale');
    reconnectTimer = window.setTimeout(runLoop, reconnectDelayMs);
  };

  const runLoop = async () => {
    if (closed) return;
    onStateChange?.('connecting');
    abortController = new AbortController();

    const url = appendExchangeQuery(
      `/api/accounts/${encodeURIComponent(accountId)}/positions/stream?mode=${encodeURIComponent(mode)}`,
      exchange,
    );

    try {
      const response = await rawFetch(url, {
        method: 'GET',
        headers: { Accept: 'text/event-stream' },
        signal: abortController.signal,
      });

      if (!response.ok || !response.body) {
        scheduleReconnect();
        return;
      }

      onStateChange?.('connected');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!closed) {
        let watchdogId: number | null = null;
        const readPromise = reader.read();
        const timeoutPromise = new Promise<never>((_, reject) => {
          watchdogId = window.setTimeout(() => {
            reader.cancel().catch(() => {});
            reject(new Error('SSE read timeout'));
          }, readTimeoutMs);
        });

        let result: ReadableStreamReadResult<Uint8Array>;
        try {
          result = await Promise.race([readPromise, timeoutPromise]);
        } finally {
          if (watchdogId !== null) window.clearTimeout(watchdogId);
        }

        if (result.done) break;
        buffer += decoder.decode(result.value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const dataLines = frame
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim());
          if (dataLines.length === 0) continue;
          const rawData = dataLines.join('\n');
          if (!rawData) continue;
          try {
            const parsed = JSON.parse(rawData);
            onEvent(adaptSsePositionPayload(parsed, url));
          } catch {
            // ignore non-JSON keepalive
          }
        }
      }

      scheduleReconnect();
    } catch {
      if (!closed) {
        scheduleReconnect();
      }
    }
  };

  runLoop();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    abortController?.abort();
    onStateChange?.('idle');
  };
}
