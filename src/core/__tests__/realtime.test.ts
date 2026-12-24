import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateWsEnvelope } from '@/core/realtime/wsManager';
import { subscribePositionSse } from '@/core/realtime/sseManager';
import { setCustomFetchTransport } from '@/core/network/httpClient';

describe('core/realtime', () => {
  afterEach(() => {
    setCustomFetchTransport(null);
  });

  it('validates wn() WS envelope meta fields and +5000ms future drift limit', () => {
    const now = 1_700_000_000_000;
    const expected = {
      exchange: 'binance' as const,
      mode: 'demo' as const,
      symbol: 'BTCUSDT',
      channel: 'mark' as const,
    };

    expect(
      validateWsEnvelope(
        { ...expected, exchange_time: now + 4999, data: { price: '96420' } },
        expected,
        now,
      ),
    ).not.toBeNull();

    // > +5000ms future timestamp dropped
    expect(
      validateWsEnvelope(
        { ...expected, exchange_time: now + 5001, data: { price: '96420' } },
        expected,
        now,
      ),
    ).toBeNull();

    // <= 0 timestamp dropped
    expect(
      validateWsEnvelope(
        { ...expected, exchange_time: 0, data: { price: '96420' } },
        expected,
        now,
      ),
    ).toBeNull();

    // Symbol mismatch dropped
    expect(
      validateWsEnvelope(
        { ...expected, symbol: 'ETHUSDT', exchange_time: now, data: { price: '3400' } },
        expected,
        now,
      ),
    ).toBeNull();
  });

  it('never opens /positions/stream SSE for guest role (0 network requests)', () => {
    const fetchSpy = vi.fn();
    setCustomFetchTransport(fetchSpy);
    const states: string[] = [];

    const unsub = subscribePositionSse({
      role: 'guest',
      accountId: 'acc-binance-demo-1',
      exchange: 'binance',
      mode: 'demo',
      onEvent: vi.fn(),
      onStateChange: (s) => states.push(s),
    });

    expect(states).toContain('disabled');
    expect(fetchSpy).not.toHaveBeenCalled();
    unsub();
  });
});
