import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  appendExchangeQuery,
  createScopedApi,
  GuestReadOnlyError,
  rawFetch,
  SESSION_EXPIRED_EVENT,
  setCustomFetchTransport,
  setHttpAuthState,
} from '@/core/network/httpClient';

describe('core/network/httpClient', () => {
  afterEach(() => {
    setCustomFetchTransport(null);
    setHttpAuthState({ role: null, csrf: '' });
  });

  it('blocks Guest mutating requests outside /api/auth/* before reaching transport', async () => {
    const spy = vi.fn();
    setCustomFetchTransport(spy);
    setHttpAuthState({ role: 'guest', csrf: 'guest-token' });

    await expect(rawFetch('/api/accounts/1/bot/start', { method: 'POST' })).rejects.toBeInstanceOf(
      GuestReadOnlyError,
    );
    expect(spy).not.toHaveBeenCalled();

    // /api/auth/logout is allowed for guest
    spy.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const res = await rawFetch('/api/auth/logout', { method: 'POST' });
    expect(res.ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('attaches X-CSRF-Token on admin mutating calls and injects exchange query param', async () => {
    const spy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    setCustomFetchTransport(spy);
    setHttpAuthState({ role: 'admin', csrf: 'secret-csrf-123' });

    const api = createScopedApi('bybit');
    await api.put('/api/accounts/1/settings?mode=demo', { capital: '1000' });

    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe('/api/accounts/1/settings?mode=demo&exchange=bybit');
    const headers = new Headers(init.headers);
    expect(headers.get('X-CSRF-Token')).toBe('secret-csrf-123');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init.credentials).toBe('same-origin');
    expect(init.cache).toBe('no-store');
  });

  it('preserves explicit exchange query parameter when already present', () => {
    expect(appendExchangeQuery('/api/accounts?exchange=binance&mode=demo', 'bybit')).toBe(
      '/api/accounts?exchange=binance&mode=demo',
    );
  });

  it('dispatches zone-session-expired on non-auth 401 and throws ApiError with detail', async () => {
    const spy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: '세션이 만료되었습니다.' }), { status: 401 }),
    );
    setCustomFetchTransport(spy);
    setHttpAuthState({ role: 'admin', csrf: 'csrf' });

    const expiredListener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);

    const api = createScopedApi('binance');
    await expect(api.get('/api/accounts/1/dashboard')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      detail: '세션이 만료되었습니다.',
    } satisfies Partial<ApiError>);

    expect(expiredListener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
  });
});
