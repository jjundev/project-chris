import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import type { OrderRecord, ReconciliationResponse } from '@/types/domain';
import {
  ActivityHubPage,
  AnalyticsPage,
  CyclesPage,
  FillsPage,
  HealthPage,
  IncomePage,
  LogsPage,
  OrdersPage,
  PositionsHistoryPage,
  mergeAndDedupeOrders,
} from '../index';

function renderWithProviders(
  ui: React.ReactElement,
  {
    initialEntries = ['/activity'],
    path = '/activity',
    role = 'admin',
  }: {
    initialEntries?: string[];
    path?: string;
    role?: 'admin' | 'guest';
  } = {},
) {
  setMockSession({
    role,
    username: role === 'admin' ? 'admin' : 'viewer',
    local: false,
    csrf: `${role}-csrf`,
  });

  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          <ScopeProvider>
            <Routes>
              <Route path={path} element={ui} />
              <Route path="*" element={<div data-testid="navigated-route">moved</div>} />
            </Routes>
          </ScopeProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Subagent D — Activity, Analytics, Ledgers, Health & Logs', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  // Bug #1 regression test
  it('Bug #1 (S3-8 HealthPage): renders LONG/SHORT positions from details.position_snapshot.positions + side and caps reason badges at 2', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/reconciliation')) {
        const resp: ReconciliationResponse = {
          balance_snapshot: {
            available_usd: '100141.00032668',
            margin_mode: 'REGULAR_MARGIN',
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
              updated_at: Date.now() - 30_000,
            },
            {
              symbol: 'ETHUSDT',
              status: 'mismatch',
              details: {
                reasons: [
                  'position_qty_mismatch',
                  'open_order_mismatch',
                  'history_coverage_unverified',
                  'balance_drift',
                ],
                position_snapshot: {
                  positions: [{ side: 'LONG', quantity: '0.30', entry_price: '3374.10' }],
                },
              },
              updated_at: Date.now() - 30_000,
            },
          ],
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(customTransport);

    renderWithProviders(<HealthPage />, {
      initialEntries: ['/activity/health'],
      path: '/activity/health',
    });

    await waitFor(() => {
      expect(screen.getByText('LONG 0.02')).toBeInTheDocument();
      expect(screen.getByText('SHORT 0.01')).toBeInTheDocument();
    });

    // Reason badges capped at 2 + "+2" overflow badge
    expect(screen.getByText('포지션 수량 불일치')).toBeInTheDocument();
    expect(screen.getByText('미체결 주문 불일치')).toBeInTheDocument();
    expect(screen.queryByText('체결 이력 미검증')).not.toBeInTheDocument();
    expect(screen.queryByText('잔고 차이 감지')).not.toBeInTheDocument();
    expect(screen.getByText('+2')).toBeInTheDocument();

    // Balance snapshot summary visible when available_usd present
    expect(screen.getByText('100,141.00 USD')).toBeInTheDocument();
  });

  // Bug #2 regression test
  it('Bug #2 (S3-4 PositionsHistoryPage): re-fetches /position-history when refresh button is clicked', async () => {
    let positionHistoryFetchCount = 0;
    const spyingTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/position-history')) {
        positionHistoryFetchCount += 1;
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(spyingTransport);

    renderWithProviders(<PositionsHistoryPage />, {
      initialEntries: ['/activity/positions'],
      path: '/activity/positions',
    });

    await waitFor(() => {
      expect(positionHistoryFetchCount).toBe(1);
      expect(screen.getByText('+30.40 USDT')).toBeInTheDocument();
    });

    const refreshBtn = screen.getByRole('button', { name: '새로고침' });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(positionHistoryFetchCount).toBe(2);
    });
  });

  // Bug #3 regression test
  it('Bug #3 (S3-5 CyclesPage): renders cycle with state: null cleanly as 미확인 without crashing', async () => {
    renderWithProviders(<CyclesPage />, {
      initialEntries: ['/activity/cycles'],
      path: '/activity/cycles',
    });

    await waitFor(() => {
      expect(screen.getByText('BTC/USDT')).toBeInTheDocument();
      expect(screen.getByText('ETH/USDT')).toBeInTheDocument();
    });

    // cyc-101 has state: 'completed' -> 완료, cyc-102 has state: null -> 미확인 (UNKNOWN)
    expect(screen.getByText('완료')).toBeInTheDocument();
    expect(screen.getByText('미확인')).toBeInTheDocument();
    expect(screen.getByText('UNKNOWN')).toBeInTheDocument();
  });

  // Bug #4 regression test
  it('Bug #4 (S3-6 OrdersPage): deduplicates EX-ORD-77001 keeping realtime source and sorts descending by updated_at', async () => {
    // Unit verification of mergeAndDedupeOrders
    const sampleRt: OrderRecord[] = [
      {
        id: 'rt-1',
        exchange_order_id: 'EX-ORD-77001',
        symbol: 'BTCUSDT',
        side: 'BUY',
        type: 'LIMIT',
        status: 'FILLED',
        price: '95800',
        quantity: '0.02',
        filled_quantity: '0.02',
        source: 'realtime',
        updated_at: 2000,
      },
      {
        id: 'rt-2',
        exchange_order_id: 'EX-ORD-77002',
        symbol: 'ETHUSDT',
        side: 'SELL',
        type: 'LIMIT',
        status: 'NEW',
        price: '3455',
        quantity: '0.30',
        filled_quantity: '0',
        source: 'realtime',
        updated_at: 3000,
      },
    ];
    const sampleRest: OrderRecord[] = [
      {
        id: 'rest-1',
        exchange_order_id: 'EX-ORD-77001',
        symbol: 'BTCUSDT',
        side: 'BUY',
        type: 'LIMIT',
        status: 'FILLED',
        price: '95800',
        quantity: '0.02',
        filled_quantity: '0.02',
        source: 'rest',
        updated_at: 2500,
      },
      {
        id: 'rest-3',
        exchange_order_id: 'EX-ORD-76999',
        symbol: 'SOLUSDT',
        side: 'SELL',
        type: 'MARKET',
        status: 'FILLED',
        price: '216.97',
        quantity: '4.50',
        filled_quantity: '4.50',
        source: 'rest',
        updated_at: 1000,
      },
    ];

    const merged = mergeAndDedupeOrders(sampleRt, sampleRest);
    expect(merged.map((o) => o.exchange_order_id)).toEqual([
      'EX-ORD-77002',
      'EX-ORD-77001',
      'EX-ORD-76999',
    ]);
    expect(merged.find((o) => o.exchange_order_id === 'EX-ORD-77001')?.source).toBe('realtime');

    // UI verification against mockServer fixture
    const { container } = renderWithProviders(<OrdersPage />, {
      initialEntries: ['/activity/orders'],
      path: '/activity/orders',
    });

    await waitFor(() => {
      expect(screen.getByText('EX-ORD-77002')).toBeInTheDocument();
      expect(screen.getByText('EX-ORD-77001')).toBeInTheDocument();
      expect(screen.getByText('EX-ORD-76999')).toBeInTheDocument();
    });

    // EX-ORD-77001 appears strictly once and keeps '실시간' source
    expect(screen.getAllByText('EX-ORD-77001')).toHaveLength(1);
    const cards = Array.from(container.querySelectorAll('[data-order-id]'));
    expect(cards.map((el) => el.getAttribute('data-order-id'))).toEqual([
      'EX-ORD-77002',
      'EX-ORD-77001',
      'EX-ORD-76999',
    ]);
    expect(cards[1]).toHaveTextContent('실시간');
  });

  // ActivityHubPage tests: 4 tabs, truncated banner, 100-fill caption, Guest vs Admin principal edit
  it('S3-1 ActivityHubPage: renders 4 attribution tabs, truncated warning, 100-fill caption, and hides principal edit for Guest', async () => {
    renderWithProviders(<ActivityHubPage />, {
      initialEntries: ['/activity'],
      path: '/activity',
      role: 'guest',
    });

    await waitFor(() => {
      expect(screen.getByText('+219.44 USDT')).toBeInTheDocument();
    });

    // 4 attribution tabs present
    expect(screen.getByRole('tab', { name: '전체' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '존리커버리' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '추세' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '미확정' })).toBeInTheDocument();

    // 100-fill caption present
    expect(screen.getByText(/최근 체결 100건 기준/)).toBeInTheDocument();

    // Guest does NOT see [기준 원금 편집]
    expect(screen.queryByRole('button', { name: /기준 원금 편집/ })).not.toBeInTheDocument();

    // Switch to 존리커버리 tab -> truncated warning banner shown
    fireEvent.click(screen.getByRole('tab', { name: '존리커버리' }));

    await waitFor(() => {
      expect(
        screen.getByText('최근 기록 일부만 집계되었어요 (상한 도달)'),
      ).toBeInTheDocument();
    });
  });

  it('S3-1 ActivityHubPage: allows Admin to edit and persist base principal', async () => {
    renderWithProviders(<ActivityHubPage />, {
      initialEntries: ['/activity'],
      path: '/activity',
      role: 'admin',
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /기준 원금 편집/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /기준 원금 편집/ }));

    const input = await screen.findByLabelText('기준 원금');
    fireEvent.change(input, { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: '저장하기' }));

    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEYS.basePrincipal('acc-binance-demo-1'))).toBe(
        '2000',
      );
      expect(screen.getByText('2,000.00 USDT')).toBeInTheDocument();
    });
  });

  // FillsPage test: non-USDT (BNB) commission shows 미확정 badge + pagination
  it('S3-3 FillsPage: displays 미확정 badge for non-USDT (BNB) commission fills and paginates', async () => {
    renderWithProviders(<FillsPage />, {
      initialEntries: ['/activity/fills'],
      path: '/activity/fills',
    });

    await waitFor(() => {
      expect(screen.getByText('0.0012 BNB')).toBeInTheDocument();
    });

    expect(screen.getAllByText('미확정').length).toBeGreaterThanOrEqual(1);

    // Next page button enabled because mockServer has 42 fills (limit=20)
    const nextBtn = screen.getByRole('button', { name: '다음' });
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByText('2 페이지')).toBeInTheDocument();
    });
  });

  it('S3-3 FillsPage: falls back to dashboard.all_fills on page-1 failure and offers retry', async () => {
    const failingFillsTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/history/fills')) {
        return new Response(JSON.stringify({ detail: 'temporary error' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(failingFillsTransport);

    renderWithProviders(<FillsPage />, {
      initialEntries: ['/activity/fills'],
      path: '/activity/fills',
    });

    await waitFor(() => {
      expect(
        screen.getByText('체결 원장 서버 응답이 지연되어 최근 캐시 기록을 보여드려요.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    });
  });

  it('S3-8 HealthPage: switches to 복구 감사 tab and renders runs and empty unresolved gaps', async () => {
    renderWithProviders(<HealthPage />, {
      initialEntries: ['/activity/health'],
      path: '/activity/health',
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: '복구 감사' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: '복구 감사' }));

    await waitFor(() => {
      expect(screen.getByText('미해결 데이터 갭이 없어요.')).toBeInTheDocument();
      expect(screen.getByText(/누락 체결 3건 복구 완료/)).toBeInTheDocument();
    });
  });

  // IncomePage test: Korean labels and 6-decimal signed values
  it('S3-7 IncomePage: renders Korean labels and 6-decimal signed values', async () => {
    renderWithProviders(<IncomePage />, {
      initialEntries: ['/activity/income'],
      path: '/activity/income',
    });

    await waitFor(() => {
      expect(screen.getByText('거래 수수료')).toBeInTheDocument();
      expect(screen.getByText('펀딩비')).toBeInTheDocument();
      expect(screen.getByText('실현 손익')).toBeInTheDocument();
    });

    expect(screen.getAllByText('-0.766400 USDT').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('+0.245100 USDT').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('+14.600000 USDT')).toBeInTheDocument();
  });

  // AnalyticsPage & LogsPage smoke tests
  it('S3-2 AnalyticsPage: displays 100-fill caption and normalized symbol contribution rows', async () => {
    renderWithProviders(<AnalyticsPage />, {
      initialEntries: ['/activity/analytics'],
      path: '/activity/analytics',
    });

    await waitFor(() => {
      expect(screen.getByText('최근 체결 100건 기준')).toBeInTheDocument();
      expect(screen.getByText('BTC/USDT')).toBeInTheDocument();
      expect(screen.getByText('ETH/USDT')).toBeInTheDocument();
      expect(screen.getByText('SOL/USDT')).toBeInTheDocument();
    });
  });

  it('S3-9 LogsPage: supports level filtering, pause toggle, and clear', async () => {
    renderWithProviders(<LogsPage />, {
      initialEntries: ['/activity/logs'],
      path: '/activity/logs',
    });

    await waitFor(() => {
      expect(screen.getByText(/BTC\/USDT 롱 익절 주문 체결/)).toBeInTheDocument();
      expect(screen.getByText(/ETH\/USDT 존 사이클/)).toBeInTheDocument();
    });

    // Filter to TRADE only
    fireEvent.click(screen.getByRole('button', { name: 'TRADE' }));
    expect(screen.getByText(/BTC\/USDT 롱 익절 주문 체결/)).toBeInTheDocument();
    expect(screen.queryByText(/ETH\/USDT 존 사이클/)).not.toBeInTheDocument();

    // Pause toggle
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
    expect(screen.getByRole('button', { name: '재개' })).toBeInTheDocument();

    // Clear buffer
    fireEvent.click(screen.getByRole('button', { name: '화면 비우기' }));
    expect(screen.getByText('표시할 로그가 없어요')).toBeInTheDocument();
  });

  it('Live-contract QA: OrdersPage omits fake 0/ORDER, shows exact-coverage VWAP & action, and falls back to client_order_id when unmatched', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/history?') && !url.includes('/history/fills')) {
        return new Response(
          JSON.stringify({
            fills: [],
            orders: [
              {
                id: 'live-1',
                exchange_order_id: '28744365199',
                client_order_id: 'zrp-reentry-1',
                symbol: 'BTCUSDT',
                side: 'BUY',
                position_side: 'LONG',
                type: null,
                price: null,
                status: 'FILLED',
                quantity: '0.002',
                filled_quantity: '0.002',
                executed_avg_price: '48831.9',
                executed_fill_count: 2,
                order_action: 'reentry',
                source: 'realtime',
                updated_at: Date.now() - 10_000,
              },
              {
                id: 'live-2',
                exchange_order_id: '28744365200',
                client_order_id: 'zrp-open-2',
                symbol: 'ETHUSDT',
                side: 'SELL',
                position_side: 'SHORT',
                type: null,
                price: null,
                status: 'NEW',
                quantity: '0.5',
                filled_quantity: '0',
                source: 'rest',
                updated_at: Date.now() - 20_000,
              },
            ],
            rest_orders: [],
            income: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(customTransport);

    renderWithProviders(<OrdersPage />, {
      initialEntries: ['/activity/orders'],
      path: '/activity/orders',
    });

    await waitFor(() => {
      expect(screen.getByText('평균 체결가 (2건)')).toBeInTheDocument();
      expect(screen.getByText('48,831.90')).toBeInTheDocument();
      expect(screen.getByText('재진입')).toBeInTheDocument();
      expect(screen.getByText('zrp-open-2')).toBeInTheDocument();
    });

    expect(screen.queryByText('ORDER')).not.toBeInTheDocument();
    expect(screen.queryByText('0.00000')).not.toBeInTheDocument();
  });

  it('Live-contract QA: PositionsHistoryPage renders close_reason, recovery_round, and 미확정 badge when prices are absent', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/position-history')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'live-pos-1',
                symbol: 'BTCUSDT',
                side: 'LONG',
                entry_price: null,
                exit_price: null,
                quantity: '0.0097',
                realized_pnl: '11.19',
                commission: '0.37',
                net_pnl: '10.82',
                opened_at: Date.now() - 7_200_000,
                closed_at: Date.now() - 60_000,
                close_reason: 'take',
                recovery_round: 4,
                complete: true,
              },
              {
                id: 'live-pos-2',
                symbol: 'ETHUSDT',
                side: 'SHORT',
                entry_price: null,
                exit_price: null,
                quantity: '0.25',
                realized_pnl: '-4.20',
                commission: '0.15',
                net_pnl: '-4.35',
                opened_at: Date.now() - 3_600_000,
                closed_at: Date.now() - 30_000,
                close_reason: 'emergency',
                recovery_round: 2,
                complete: false,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(customTransport);

    renderWithProviders(<PositionsHistoryPage />, {
      initialEntries: ['/activity/positions'],
      path: '/activity/positions',
    });

    await waitFor(() => {
      expect(screen.getByText('익절')).toBeInTheDocument();
      expect(screen.getByText('4회차')).toBeInTheDocument();
      expect(screen.getByText('긴급청산')).toBeInTheDocument();
      expect(screen.getByText('2회차')).toBeInTheDocument();
      expect(screen.getByText('미확정')).toBeInTheDocument();
    });

    expect(screen.queryByText('진입가')).not.toBeInTheDocument();
    expect(screen.queryByText('청산가')).not.toBeInTheDocument();
  });

  it('Live-contract QA: HealthPage translates backend reconciliation codes like rest_snapshot_non_atomic into Korean', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/reconciliation')) {
        const resp: ReconciliationResponse = {
          items: [
            {
              symbol: 'BTCUSDT',
              status: 'matched',
              details: {
                reasons: ['rest_snapshot_non_atomic', 'conditional_orders_unreconciled'],
              },
              updated_at: Date.now() - 5_000,
            },
          ],
        };
        return new Response(JSON.stringify(resp), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(customTransport);

    renderWithProviders(<HealthPage />, {
      initialEntries: ['/activity/health'],
      path: '/activity/health',
    });

    await waitFor(() => {
      expect(screen.getByText('REST 다중 엔드포인트 순차 조회 시점 차이')).toBeInTheDocument();
      expect(screen.getByText('조건부 주문 별도 대조')).toBeInTheDocument();
    });
    expect(screen.queryByText('rest_snapshot_non_atomic')).not.toBeInTheDocument();
  });

  it('Live-contract QA: HealthPage recovery tab translates window_complete, orders, and trades_income into Korean', async () => {
    const customTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/history-recovery')) {
        return new Response(
          JSON.stringify({
            runs: [
              {
                id: 'run-live-1',
                symbol: 'BTCUSDT',
                status: 'window_complete',
                recovered_fills: 0,
                started_at: Date.now() - 60_000,
                detail: 'orders',
              },
              {
                id: 'run-live-2',
                symbol: 'ETHUSDT',
                status: 'window_complete',
                recovered_fills: 2,
                started_at: Date.now() - 30_000,
                detail: 'trades_income',
              },
            ],
            unresolved_gaps: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(customTransport);

    renderWithProviders(<HealthPage />, {
      initialEntries: ['/activity/health'],
      path: '/activity/health',
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: '복구 감사' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: '복구 감사' }));

    await waitFor(() => {
      expect(screen.getAllByText('구간 완료')).toHaveLength(2);
      expect(screen.getByText(/주문 이력/)).toBeInTheDocument();
      expect(screen.getByText(/체결·수수료 이력/)).toBeInTheDocument();
    });

    expect(screen.queryByText('window_complete')).not.toBeInTheDocument();
    expect(screen.queryByText('trades_income')).not.toBeInTheDocument();
  });
});
