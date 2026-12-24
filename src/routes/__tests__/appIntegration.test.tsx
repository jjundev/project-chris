import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { AppRouter } from '@/routes/AppRouter';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';

function renderRoutedApp(initialEntries: string[] = ['/home']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <ScopeProvider>
              <MarksProvider>
                <AppRouter />
              </MarksProvider>
            </ScopeProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('Phase 3 full routed app integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  it('navigates across all 4 root tabs and renders real feature pages', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderRoutedApp(['/home']);

    // 1. Home (S1-1)
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
      expect(screen.getByText('보유 포지션')).toBeInTheDocument();
    });

    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });

    // 2. Markets (S2-1)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '종목' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '종목' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /변곡점 비교/ })).toBeInTheDocument();
    });

    // 3. Activity (S3-1)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '기록' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '기록' })).toBeInTheDocument();
      expect(screen.getByText('성과 애널리틱스')).toBeInTheDocument();
      expect(screen.getByText('시스템 건전성·원장 대조')).toBeInTheDocument();
    });

    // 4. Settings (S4-1)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '관리' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
      expect(screen.getByText('메신저 알림')).toBeInTheDocument();
    });
  });

  it('supports cross-screen drill-down from Home -> SymbolDetail and Activity -> Analytics -> Positions', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderRoutedApp(['/home']);

    await waitFor(() => {
      expect(screen.getByText('BTC')).toBeInTheDocument();
    });

    // Click active position row to drill down to S2-2 SymbolDetailPage
    fireEvent.click(screen.getByText('BTC'));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /전략/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /변곡점/ })).toBeInTheDocument();
    });

    // Navigate via top nav to Activity -> Analytics -> Positions history
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: '기록' }));

    await waitFor(() => {
      expect(screen.getByText('성과 애널리틱스')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('성과 애널리틱스'));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '성과 애널리틱스' })).toBeInTheDocument();
    });

    // Click symbol contribution row (BTC) to open PositionsHistoryPage filtered by symbol
    await waitFor(() => {
      expect(screen.getByText('BTC')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('BTC'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '방향별 포지션 이력' })).toBeInTheDocument();
    });
  });

  it('opens StrategySettingsPage edit sheet directly via ?symbol=BTCUSDT query param', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderRoutedApp(['/settings/strategy?symbol=BTCUSDT']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '자본·전략 배분' })).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toHaveTextContent('BTC 전략 설정');
    });
  });

  it('renders InflectionPage (S2-4), OrderbookPage (S2-3), and HealthPage (S3-8)', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    const { unmount } = renderRoutedApp(['/inflection?symbol=BTCUSDT']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '변곡점 비교' })).toBeInTheDocument();
    });
    unmount();

    const r2 = renderRoutedApp(['/markets/BTCUSDT/orderbook']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /호가/ })).toBeInTheDocument();
    });
    r2.unmount();

    renderRoutedApp(['/activity/health']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '시스템 건전성·원장 대조' })).toBeInTheDocument();
    });
  });

  it('enforces Guest isolation across routes and prevents /positions/stream & /notifications calls', async () => {
    const requestedUrls: string[] = [];
    const spyingTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(urlStr);
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(spyingTransport);

    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    // Direct access to /settings/accounts/new should redirect to /settings/accounts
    const { unmount } = renderRoutedApp(['/settings/accounts/new']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '거래소 계정 관리' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /새 계정 추가|계정 추가/ })).not.toBeInTheDocument();
    unmount();

    // Direct access to /home as Guest: no bot control write buttons, 0 SSE / notifications calls
    renderRoutedApp(['/home']);
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /봇 제어/ })).not.toBeInTheDocument();

    const forbidden = requestedUrls.filter(
      (u) => u.includes('/positions/stream') || u.includes('/notifications'),
    );
    expect(forbidden).toHaveLength(0);
  });

  it('allows Admin login via /admin and switching account scope through G1 ScopeSheet', async () => {
    renderRoutedApp(['/admin']);

    await waitFor(() => {
      expect(screen.getByLabelText('아이디')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('아이디'), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'admin1234' } });
    fireEvent.click(screen.getByRole('button', { name: '로그인하기' }));

    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });

    const scopeBtn = screen.getByRole('button', { name: /현재 계좌 범위/ });
    expect(scopeBtn).toHaveTextContent('바이낸스 데모');

    fireEvent.click(scopeBtn);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('바이비트 모의 테스트1')).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByText('바이비트 모의 테스트1'));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /현재 계좌 범위/ })).toHaveTextContent(
        '바이비트 모의 테스트1',
      );
    });
  });

  it('applies directional route transition classes across tab switch, drill-down, back, and wizard', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    const { container } = renderRoutedApp(['/home']);
    const getTransition = () =>
      container.querySelector('.zr-route-stage')?.getAttribute('data-route-transition');

    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });
    expect(getTransition()).toBe('fade');

    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });

    // Root tab left -> right (/home -> /markets)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '종목' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '종목' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('tab-left');

    // Drill-down (/markets -> /inflection)
    fireEvent.click(screen.getByRole('button', { name: /변곡점 비교/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '변곡점 비교' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('push');

    // Back via TopBar backTo (/inflection -> /markets)
    fireEvent.click(screen.getByRole('button', { name: '이전 화면으로 이동' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '종목' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('pop');

    // Root tab right -> left (/markets -> /home)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '홈' }));
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });
    expect(getTransition()).toBe('tab-right');

    // Navigate to Settings -> Accounts -> New Wizard (modal-up) -> Back (modal-dismiss)
    fireEvent.click(within(desktopNav).getByRole('link', { name: '관리' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('tab-left');

    fireEvent.click(screen.getByText('거래소 계정 관리'));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '거래소 계정 관리' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('push');

    fireEvent.click(screen.getByRole('button', { name: /새 계정 추가|계정 추가/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '새 거래소 계정 연결' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('modal-up');

    fireEvent.click(screen.getByRole('button', { name: '이전 화면으로 이동' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '거래소 계정 관리' })).toBeInTheDocument();
    });
    expect(getTransition()).toBe('modal-dismiss');
  });

  it('supports pull-to-refresh on /home and disables it on /settings', async () => {
    const requestedUrls: string[] = [];
    const spyingTransport: FetchTransport = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(urlStr);
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(spyingTransport);

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollTop', {
      value: 0,
      writable: true,
      configurable: true,
    });

    const { container } = renderRoutedApp(['/home']);
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });

    const mainEl = container.querySelector('main');
    expect(mainEl?.getAttribute('data-ptr-enabled')).toBe('true');
    expect(container.querySelector('.zr-route-stage')?.getAttribute('data-refresh-epoch')).toBe('0');

    const dashboardCountBefore = requestedUrls.filter((u) => u.includes('/dashboard')).length;
    const marksCountBefore = requestedUrls.filter((u) => u.includes('/market-marks')).length;

    const sendTouch = (
      type: 'touchstart' | 'touchmove' | 'touchend',
      target: Element,
      clientY: number,
    ) => {
      const touch = {
        identifier: 0,
        target,
        clientX: 120,
        clientY,
      } as unknown as Touch;
      const evt = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent;
      Object.defineProperty(evt, 'touches', { value: type === 'touchend' ? [] : [touch] });
      Object.defineProperty(evt, 'changedTouches', { value: [touch] });
      target.dispatchEvent(evt);
    };

    const stageEl = container.querySelector('.zr-route-stage')!;
    act(() => {
      sendTouch('touchstart', stageEl, 60);
      sendTouch('touchmove', stageEl, 340);
      sendTouch('touchend', stageEl, 340);
    });

    await waitFor(() => {
      expect(container.querySelector('.zr-route-stage')?.getAttribute('data-refresh-epoch')).toBe('1');
    });
    expect(container.querySelector('.zr-route-stage')?.getAttribute('data-route-transition')).toBe('fade');
    await waitFor(() => {
      expect(requestedUrls.filter((u) => u.includes('/dashboard')).length).toBeGreaterThan(
        dashboardCountBefore,
      );
      expect(requestedUrls.filter((u) => u.includes('/market-marks')).length).toBeGreaterThan(
        marksCountBefore,
      );
    });

    // Wait for indicator to settle back to idle before navigating
    await waitFor(() => {
      expect(container.querySelector('main')?.getAttribute('data-ptr-phase')).toBe('idle');
    });

    // Navigate to /settings (관리 탭) -> PTR must be disabled
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: '관리' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
    });

    expect(container.querySelector('main')?.getAttribute('data-ptr-enabled')).toBe('false');

    const settingsStage = container.querySelector('.zr-route-stage')!;
    act(() => {
      sendTouch('touchstart', settingsStage, 60);
      sendTouch('touchmove', settingsStage, 340);
      sendTouch('touchend', settingsStage, 340);
    });

    expect(container.querySelector('.zr-route-stage')?.getAttribute('data-refresh-epoch')).toBe('1');
  });
});
