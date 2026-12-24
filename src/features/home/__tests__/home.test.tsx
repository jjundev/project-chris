import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { DashboardResponse, EmergencyCloseState, MarketMark } from '@/types/domain';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider, useScope } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import {
  setCustomFetchTransport,
  type FetchTransport,
} from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import { writeStoredExchange, writeStoredMode } from '@/core/storage/storageKeys';
import { HomePage } from '../HomePage';
import { computeHomePnlMetrics } from '../homeMath';

function LocationProbe() {
  const location = useLocation();
  const { isScopeSheetOpen } = useScope();
  return (
    <div>
      <span data-testid="current-path">{location.pathname}</span>
      <span data-testid="scope-sheet-open">{String(isScopeSheetOpen)}</span>
    </div>
  );
}

function renderHome(initialPath = '/home') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider>
        <AuthProvider>
          <ScopeProvider>
            <MarksProvider>
              <LocationProbe />
              <Routes>
                <Route path="/home" element={<HomePage />} />
                <Route path="/markets/:symbol" element={<div>Market Detail Route</div>} />
                <Route path="/activity" element={<div>Activity Hub Route</div>} />
                <Route path="/activity/health" element={<div>Health Audit Route</div>} />
                <Route path="/settings/accounts/new" element={<div>Account Wizard Route</div>} />
                <Route path="/settings/strategy" element={<div>Strategy Config Route</div>} />
              </Routes>
            </MarksProvider>
          </ScopeProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Home feature (S1-1 & S1-2)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  it('renders Admin Home with Total Net PnL, active positions, default fee caption, and opens BotControlSheet', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByTestId('home-total-net-pnl')).toBeInTheDocument();
    });

    // Total Net PnL & default fee helper bubble (SOLUSDT falls back to default_close_fee_rate in mockServer)
    expect(screen.getByTestId('home-total-net-pnl')).toHaveClass('ds-tabular-nums');
    expect(screen.queryByText('기본 수수료율로 추정')).not.toBeInTheDocument();
    const feeHelperBtn = screen.getByRole('button', { name: '수수료 추정 안내' });
    expect(feeHelperBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(feeHelperBtn);
    expect(feeHelperBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('tooltip')).toHaveTextContent('기본 수수료율로 추정');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(feeHelperBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('기본 수수료율로 추정')).not.toBeInTheDocument();

    expect(screen.getByText('가용 잔고')).toBeInTheDocument();
    expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    expect(screen.getByText('미실현 손익')).toBeInTheDocument();

    // Active positions rendered with symbol & quantities
    expect(screen.getByText('BTC')).toBeInTheDocument();
    expect(screen.getByText('ETH')).toBeInTheDocument();
    expect(screen.getByText('SOL')).toBeInTheDocument();
    expect(screen.getByText('L 0.02')).toBeInTheDocument();
    expect(screen.getByText('S 0.01')).toBeInTheDocument();

    // Admin primary action opens S1-2 BotControlSheet
    const botControlBtn = screen.getByRole('button', { name: '봇 제어' });
    fireEvent.click(botControlBtn);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('존 리커버리 봇');
      // Binance demo has XRPUSDT in trend allocation -> conditional Trend Bot card renders
      expect(dialog).toHaveTextContent('추세추종 봇');
      expect(dialog).toHaveTextContent('KST');
      expect(dialog).toHaveTextContent('긴급 전량 청산하기');
    });

    // Close sheet and verify clicking a position navigates to /markets/BTCUSDT
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    fireEvent.click(screen.getByRole('button', { name: 'BTC 종목 상세 보기' }));
    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/markets/BTCUSDT');
    });
  });

  it('hides bot controls and emergency close for Guest and makes zero /positions/stream calls', async () => {
    const requestedUrls: string[] = [];
    const spyTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(`${(init?.method ?? 'GET').toUpperCase()} ${url}`);
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(spyTransport);
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByTestId('home-total-net-pnl')).toBeInTheDocument();
      expect(screen.getByText('BTC')).toBeInTheDocument();
    });

    // Strictly zero write controls in DOM for Guest
    expect(screen.queryByRole('button', { name: /봇 제어/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/긴급 전량 청산/)).not.toBeInTheDocument();
    expect(screen.queryByText(/긴급 청산/)).not.toBeInTheDocument();

    // Strictly zero /positions/stream network requests
    expect(requestedUrls.some((u) => u.includes('/positions/stream'))).toBe(false);
  });

  it('posts emergency close to /strategies/zone/emergency-close when split_strategies=true and polls /bot/emergency-close', async () => {
    const calls: Array<{ method: string; path: string }> = [];
    let pollCount = 0;

    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://localhost');
      const method = (init?.method ?? 'GET').toUpperCase();
      calls.push({ method, path: parsed.pathname });

      if (parsed.pathname.endsWith('/strategies/zone/emergency-close') && method === 'POST') {
        const pendingState: EmergencyCloseState = {
          phase: 'pending',
          pending: true,
          engaged: false,
          completed_at: null,
          detail: '청산 주문 전송됨',
        };
        return new Response(JSON.stringify(pendingState), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (parsed.pathname.endsWith('/bot/emergency-close') && method === 'GET') {
        // Initial load returns idle; after POST is sent, first poll returns completed
        const posted = calls.some(
          (c) => c.method === 'POST' && c.path.endsWith('/strategies/zone/emergency-close'),
        );
        if (posted) {
          pollCount += 1;
          const completedState: EmergencyCloseState = {
            phase: 'completed',
            pending: false,
            engaged: true,
            completed_at: Date.now(),
            detail: '전량 청산 완료',
          };
          return new Response(JSON.stringify(completedState), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(customTransport);
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '봇 제어' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '봇 제어' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '긴급 전량 청산하기' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '긴급 전량 청산하기' }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '긴급 전량 청산 실행' }));

    await waitFor(
      () => {
        expect(pollCount).toBeGreaterThanOrEqual(1);
      },
      { timeout: 2500 },
    );

    expect(
      calls.some(
        (c) =>
          c.method === 'POST' &&
          c.path === '/api/accounts/acc-binance-demo-1/strategies/zone/emergency-close',
      ),
    ).toBe(true);
    expect(
      calls.some(
        (c) =>
          c.method === 'GET' &&
          c.path === '/api/accounts/acc-binance-demo-1/bot/emergency-close',
      ),
    ).toBe(true);
    expect(screen.getAllByText('전량 청산 완료, 봇 일시정지').length).toBeGreaterThanOrEqual(1);
  });

  it('posts emergency close to /bot/emergency-close when split_strategies=false (Bybit demo)', async () => {
    const calls: Array<{ method: string; path: string }> = [];
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://localhost');
      const method = (init?.method ?? 'GET').toUpperCase();
      calls.push({ method, path: parsed.pathname });
      return mockFetchTransport(input, init);
    };

    writeStoredExchange('bybit');
    writeStoredMode('demo');
    setCustomFetchTransport(customTransport);
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '봇 제어' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '봇 제어' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '긴급 전량 청산하기' })).toBeInTheDocument();
    });

    // Bybit demo has trend: [] so Trend Bot section should NOT be rendered
    expect(screen.queryByText('추세추종 봇')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '긴급 전량 청산하기' }));
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '긴급 전량 청산 실행' }));

    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.method === 'POST' &&
            c.path ===
              '/api/accounts/654179aa-1139-4355-b7b7-ee93cccb7565/bot/emergency-close',
        ),
      ).toBe(true);
    });

    expect(
      calls.some((c) => c.method === 'POST' && c.path.endsWith('/strategies/zone/emergency-close')),
    ).toBe(false);
  });

  it('renders reconciliation mismatch warning banner with link to /activity/health', async () => {
    const mismatchTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://localhost');
      if (parsed.pathname.endsWith('/reconciliation')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                symbol: 'BTCUSDT',
                status: 'mismatch',
                details: {
                  reasons: ['position_mismatch'],
                  position_snapshot: { positions: [] },
                },
                updated_at: Date.now(),
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };

    setCustomFetchTransport(mismatchTransport);
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByText('거래소 원장과 차이가 감지되었어요')).toBeInTheDocument();
    });

    const healthBtn = screen.getByRole('button', { name: '원장 대조 확인 ›' });
    fireEvent.click(healthBtn);

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/activity/health');
    });
  });

  it('shows Admin [거래소 계정 연결하기] CTA in LIVE empty-account state and navigates to /settings/accounts/new', async () => {
    writeStoredExchange('binance');
    writeStoredMode('live');
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByText('연결된 실전 계정이 없어요')).toBeInTheDocument();
    });

    const connectBtn = screen.getByRole('button', { name: '거래소 계정 연결하기' });
    fireEvent.click(connectBtn);

    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/settings/accounts/new');
    });
  });

  it('shows Guest read-only message in LIVE empty-account state and opens scope sheet on secondary button click', async () => {
    writeStoredExchange('binance');
    writeStoredMode('live');
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(
        screen.getByText('연결된 거래소 계정이 없어요. 상단에서 다른 계정을 선택해 보세요.'),
      ).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: '거래소 계정 연결하기' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /봇 제어/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '계좌 범위 선택하기' }));
    expect(screen.getByTestId('scope-sheet-open')).toHaveTextContent('true');
  });

  it('requires LIVE confirmation dialog before starting paused bot in LIVE mode', async () => {
    const postCalls: string[] = [];
    const liveTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://localhost');
      const method = (init?.method ?? 'GET').toUpperCase();

      if (method === 'POST') {
        postCalls.push(parsed.pathname);
      }

      if (parsed.pathname === '/api/accounts' && parsed.searchParams.get('mode') === 'live') {
        const exchange = parsed.searchParams.get('exchange');
        return new Response(
          JSON.stringify({
            accounts:
              exchange === 'binance'
                ? [
                    {
                      id: 'acc-binance-live-1',
                      label: '바이낸스 실전',
                      exchange: 'binance',
                      mode: 'live',
                      bot_running: false,
                      bot_paused_by_user: true,
                    },
                  ]
                : [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (parsed.pathname.endsWith('/dashboard')) {
        const res = await mockFetchTransport(input, init);
        const data = (await res.json()) as DashboardResponse;
        data.bot_running = false;
        data.bot_paused_by_user = true;
        data.pair_positions = [];
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return mockFetchTransport(input, init);
    };

    writeStoredExchange('binance');
    writeStoredMode('live');
    setCustomFetchTransport(liveTransport);
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderHome();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '봇 제어 열기' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '봇 제어 열기' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '존 봇 시작하기' })).toBeInTheDocument();
    });

    // Clicking start in LIVE mode must open confirmation dialog BEFORE calling POST
    fireEvent.click(screen.getByRole('button', { name: '존 봇 시작하기' }));
    expect(postCalls).toHaveLength(0);
    expect(screen.getByText('실전(LIVE) 존 리커버리 봇을 시작할까요?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '실전 봇 시작하기' }));
    await waitFor(() => {
      expect(postCalls).toContain('/api/accounts/acc-binance-live-1/strategies/zone/start');
    });
  });

  it('computes live Total Net PnL using fresh marks and detects default fee fallback', () => {
    const now = Date.now();
    const dashboard = {
      account_id: 'acc-1',
      exchange: 'binance',
      mode: 'demo',
      symbol: 'BTCUSDT',
      balance_usdt: '1000',
      balance_observed_at: now,
      bot_running: true,
      bot_paused_by_user: false,
      split_strategies: true,
      default_close_fee_rate: '0.0005',
      close_fee_rates: { BTCUSDT: '0.0004' },
      settings: { capital: '1000', total_units: 100, unit_usdt: '10' },
      pnl_summary: {
        gross_realized_pnl: '100',
        net_realized_pnl: '90',
        total_commission_paid: '10',
        funding_fee: '0',
        open_unrealized_pnl: '0',
        expected_close_fee: '0',
        total_net_pnl: '90',
        open_position_margin: '50',
        fill_count: 10,
        symbol_pnl: {},
      },
      pair_positions: [
        {
          symbol: 'BTCUSDT',
          long: {
            side: 'LONG',
            quantity: '1',
            entry_price: '100',
            mark_price: '105',
            exchange_unrealized_pnl: '5',
          },
          short: null,
        },
        {
          symbol: 'SOLUSDT',
          long: null,
          short: {
            side: 'SHORT',
            quantity: '2',
            entry_price: '50',
            mark_price: '48',
            exchange_unrealized_pnl: '4',
          },
        },
      ],
      position_strategies: {},
      recent_fills: [],
      all_fills: [],
      cycles: [],
      logs: [],
    } satisfies DashboardResponse;

    const freshMark: MarketMark = {
      symbol: 'BTCUSDT',
      price: '110',
      exchange_time: now,
      received_at: now,
      live: true,
    };

    const result = computeHomePnlMetrics(
      dashboard,
      (sym) => (sym === 'BTCUSDT' ? freshMark : null),
      (m) => Boolean(m && m.live),
      now,
    );

    // BTC LONG live: (110 - 100) * 1 = +10, closeFee = 1 * 110 * 0.0004 = 0.044
    // SOL SHORT fallback exchange_unrealized_pnl: +4, closeFee = 2 * 48 * 0.0005 = 0.048
    // Total Net PnL = 90 + 14 - 0.092 = 103.908
    expect(result.usedDefaultFeeRate).toBe(true);
    expect(result.openUnrealizedPnl.toFixed(2)).toBe('14.00');
    expect(result.totalNetPnl.toFixed(3)).toBe('103.908');
  });
});
