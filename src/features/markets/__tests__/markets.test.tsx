import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    setCustomFetchTransport(null);
  });

  it('filters markets via Korean alias search (엔비디아 -> NVDAUSDT, 비트코인 -> BTCUSDT) and toggles quick chips', async () => {
    renderMarketsPage();

    await waitFor(() => {
      expect(screen.getByText('BTC/USDT')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('종목 검색');
    fireEvent.change(searchInput, { target: { value: '엔비디아' } });

    await waitFor(() => {
      expect(screen.getByText('NVDA/USDT')).toBeInTheDocument();
      expect(screen.queryByText('BTC/USDT')).not.toBeInTheDocument();
    });

    fireEvent.change(searchInput, { target: { value: '비트코인' } });
    await waitFor(() => {
      expect(screen.getByText('BTC/USDT')).toBeInTheDocument();
      expect(screen.queryByText('NVDA/USDT')).not.toBeInTheDocument();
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
      expect(screen.getByText('COIN01/USDT')).toBeInTheDocument();
      expect(screen.queryByText('COIN21/USDT')).not.toBeInTheDocument();
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });

    // Binance DEMO with 0 TradFi instruments displays the guidance banner
    expect(
      screen.getByText(/바이낸스 모의\(DEMO\)에서는 TradFi 종목이 제공되지 않아요/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    await waitFor(() => {
      expect(screen.getByText('COIN21/USDT')).toBeInTheDocument();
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
      expect(screen.getByText('BTC/USDT')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /티커 추가/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /즐겨찾기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /관심 종목 제거/ })).not.toBeInTheDocument();
  });
});
