import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import type { InstrumentInfo } from '@/types/domain';
import {
  classifyMarketCategory,
  MARKET_ALIAS_MAP,
  matchesMarketQuery,
  MarketsPage,
  QUICK_SEARCH_CHIPS,
} from '../index';

function renderMarketsPage(initialPath = '/markets') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <ScopeProvider>
              <MarksProvider>
                <Routes>
                  <Route path="/markets" element={<MarketsPage />} />
                  <Route path="/markets/:symbol" element={<div>SYMBOL_DETAIL_ROUTE</div>} />
                  <Route path="/inflection" element={<div>INFLECTION_ROUTE</div>} />
                </Routes>
              </MarksProvider>
            </ScopeProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('marketCatalog helpers', () => {
  it('covers 35+ Korean/English aliases and matches Korean queries accurately', () => {
    expect(Object.keys(MARKET_ALIAS_MAP).length).toBeGreaterThanOrEqual(35);
    expect(QUICK_SEARCH_CHIPS).toHaveLength(8);

    expect(matchesMarketQuery({ symbol: 'NVDAUSDT', base_asset: 'NVDA' }, '엔비디아')).toBe(true);
    expect(matchesMarketQuery({ symbol: 'BTCUSDT', base_asset: 'BTC' }, '비트코인')).toBe(true);
    expect(matchesMarketQuery({ symbol: 'SKHYNIXUSDT', base_asset: 'SKHYNIX' }, '하이닉스')).toBe(true);
    expect(matchesMarketQuery({ symbol: 'XAUUSDT', base_asset: 'XAU' }, '금')).toBe(true);
    expect(matchesMarketQuery({ symbol: 'ETHUSDT', base_asset: 'ETH' }, '엔비디아')).toBe(false);
  });

  it('classifies TradFi by server category first, then falls back to 30+ TradFi asset set', () => {
    expect(
      classifyMarketCategory({ symbol: 'CUSTOMUSDT', base_asset: 'CUSTOM', category: 'tradfi' }),
    ).toBe('tradfi');
    expect(
      classifyMarketCategory({ symbol: 'NVDAUSDT', base_asset: 'NVDA', category: 'crypto' }),
    ).toBe('crypto');
    expect(
      classifyMarketCategory({ symbol: 'NVDAUSDT', base_asset: 'NVDA' }),
    ).toBe('tradfi');
    expect(
      classifyMarketCategory({ symbol: 'XAUUSDT', base_asset: 'XAU' }),
    ).toBe('tradfi');
    expect(
      classifyMarketCategory({ symbol: 'SP500USDT', base_asset: 'SP500' }),
    ).toBe('tradfi');
    expect(
      classifyMarketCategory({ symbol: 'BTCUSDT', base_asset: 'BTC' }),
    ).toBe('crypto');
  });
});

describe('MarketsPage (S2-1 & S2-1b)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
    setMockSession({
      role: 'admin',
      username: 'operator',
      local: false,
      csrf: 'admin-csrf',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    setCustomFetchTransport(null);
  });

  it('filters markets via Korean alias search (엔비디아 -> NVDAUSDT, 비트코인 -> BTCUSDT) and toggles quick chips', async () => {
    renderMarketsPage();

    await waitFor(() => {
      expect(screen.getByText('비트코인')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('종목 검색');
    fireEvent.change(searchInput, { target: { value: '엔비디아' } });

    await waitFor(() => {
      expect(screen.getByText('NVDA')).toBeInTheDocument();
      expect(screen.queryByText('비트코인')).not.toBeInTheDocument();
    });

    fireEvent.change(searchInput, { target: { value: '비트코인' } });
    await waitFor(() => {
      expect(screen.getByText('비트코인')).toBeInTheDocument();
      expect(screen.queryByText('NVDA')).not.toBeInTheDocument();
    });

    // Quick chip toggle on and off
    const nvdaChip = screen.getByRole('button', { name: '엔비디아' });
    fireEvent.click(nvdaChip);
    expect(nvdaChip).toHaveAttribute('aria-pressed', 'true');
    expect((searchInput as HTMLInputElement).value).toBe('엔비디아');

    // Clicking active chip clears search query
    fireEvent.click(nvdaChip);
    expect(nvdaChip).toHaveAttribute('aria-pressed', 'false');
    expect((searchInput as HTMLInputElement).value).toBe('');
  });

  it('paginates All Markets tab and switches page size', async () => {
    const manyInstruments: InstrumentInfo[] = Array.from({ length: 25 }, (_, i) => ({
      symbol: `COIN${String(i + 1).padStart(2, '0')}USDT`,
      base_asset: `COIN${String(i + 1).padStart(2, '0')}`,
      quote_asset: 'USDT',
      category: 'crypto',
    }));

    const customTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(urlStr, 'http://localhost');
      if (parsed.pathname === '/api/market/instruments') {
        return new Response(
          JSON.stringify({
            market_source: 'binance_demo',
            supported_intervals: ['1m', '5m', '15m', '1h', '4h', '1d'],
            instruments: manyInstruments,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(customTransport);
    renderMarketsPage();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /전체 종목/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /전체 종목/ }));

    await waitFor(() => {
      expect(screen.getByText('COIN01')).toBeInTheDocument();
      expect(screen.queryByText('COIN21')).not.toBeInTheDocument();
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });

    // Binance DEMO with 0 TradFi instruments displays the guidance banner
    expect(
      screen.getByText(/바이낸스 모의\(DEMO\)에서는 TradFi 종목이 제공되지 않아요/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    await waitFor(() => {
      expect(screen.getByText('COIN21')).toBeInTheDocument();
      expect(screen.getByText('2 / 2')).toBeInTheDocument();
    });
  });

  it('hides [+ 티커 추가] and write controls for Guest role', async () => {
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderMarketsPage();

    await waitFor(() => {
      expect(screen.getByText('BTC')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /티커 추가/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /즐겨찾기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /관심 종목 제거/ })).not.toBeInTheDocument();
  });

  it('fetches and previews prices with RollingNumber on All Markets tab and paginates cleanly', async () => {
    const manyInstruments: InstrumentInfo[] = Array.from({ length: 25 }, (_, i) => ({
      symbol: `COIN${String(i + 1).padStart(2, '0')}USDT`,
      base_asset: `COIN${String(i + 1).padStart(2, '0')}`,
      quote_asset: 'USDT',
      category: 'crypto',
    }));

    const requestedTickerSymbols: string[] = [];
    const customTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(urlStr, 'http://localhost');
      if (parsed.pathname === '/api/market/instruments') {
        return new Response(
          JSON.stringify({
            market_source: 'binance_demo',
            supported_intervals: ['1m', '5m', '15m', '1h', '4h', '1d'],
            instruments: manyInstruments,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (parsed.pathname === '/api/market/ticker') {
        const sym = (parsed.searchParams.get('symbol') ?? '').toUpperCase();
        requestedTickerSymbols.push(sym);
        const match = /^COIN(\d+)USDT$/.exec(sym);
        if (match) {
          const num = Number(match[1]);
          return new Response(
            JSON.stringify({
              symbol: sym,
              last_price: (100 + num).toFixed(2),
              price_change_pct: '+2.50',
              quote_volume_24h: '1000000',
              updated_at: Date.now(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(customTransport);
    renderMarketsPage();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /전체 종목/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /전체 종목/ }));

    await waitFor(() => {
      expect(screen.getByText('$101.00')).toBeInTheDocument();
      expect(screen.getByText('$120.00')).toBeInTheDocument();
    });

    expect(requestedTickerSymbols).toContain('COIN01USDT');
    expect(requestedTickerSymbols).toContain('COIN20USDT');
    expect(requestedTickerSymbols).not.toContain('COIN21USDT');

    const rollingPrice = screen.getByText('$101.00');
    expect(rollingPrice.className).toContain('ds-rolling-number');

    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    await waitFor(() => {
      expect(screen.getByText('$121.00')).toBeInTheDocument();
      expect(screen.getByText('$125.00')).toBeInTheDocument();
    });
    expect(requestedTickerSymbols).toContain('COIN21USDT');
  });

  it('polls visible tickers on a 6-second cadence and pauses while tab is hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });

    let pollCount = 0;
    const customTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(urlStr, 'http://localhost');
      if (parsed.pathname === '/api/watchlist') {
        return new Response(
          JSON.stringify({ items: [{ symbol: 'COIN01USDT', favorite: false }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (parsed.pathname === '/api/market/instruments') {
        return new Response(
          JSON.stringify({
            market_source: 'binance_demo',
            supported_intervals: ['1m', '5m', '15m', '1h', '4h', '1d'],
            instruments: [
              {
                symbol: 'COIN01USDT',
                base_asset: 'COIN01',
                quote_asset: 'USDT',
                category: 'crypto',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (parsed.pathname === '/api/market/ticker') {
        pollCount += 1;
        const price = pollCount === 1 ? '100.00' : '105.25';
        return new Response(
          JSON.stringify({
            symbol: 'COIN01USDT',
            last_price: price,
            price_change_pct: pollCount === 1 ? '+1.00' : '+3.50',
            quote_volume_24h: '1000000',
            updated_at: Date.now(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(customTransport);
    renderMarketsPage();

    // Flush initial async fetches
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getByText('$100.00')).toBeInTheDocument();
    expect(pollCount).toBe(1);

    // Before 6s, no second poll has fired
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(pollCount).toBe(1);

    // At 6s, second poll fires, commits updated price, and triggers RollingNumber animation
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(pollCount).toBe(2);
    const rollingEl = screen.getByLabelText('$105.25');
    expect(rollingEl).toBeInTheDocument();
    expect(rollingEl.querySelectorAll('.ds-roll-track--up').length).toBeGreaterThan(0);
    expect(screen.getByText('+3.50%')).toBeInTheDocument();

    // After 250ms roll animation settles back into static text
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(screen.getByText('$105.25')).toBeInTheDocument();

    // When hidden, 6s interval skips polling
    const visibilitySpy = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(pollCount).toBe(2);

    // Returning to visible triggers an immediate refresh
    visibilitySpy.mockReturnValue('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(pollCount).toBe(3);
    visibilitySpy.mockRestore();
  });
});
