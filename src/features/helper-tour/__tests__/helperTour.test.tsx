import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { AppRouter } from '@/routes/AppRouter';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import { DEFAULT_HELPER_TOUR_STATE, readHelperTourState, writeHelperTourState } from '../tourStorage';

function renderFullApp(initialEntries: string[] = ['/home']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <UserPreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <MarksProvider>
                  <AppRouter />
                </MarksProvider>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('Helper Mode (Game Tutorial) integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  it('auto-opens Welcome card on first /home visit, walks through all 4 tabs, completes, and does not reopen on reload', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    const { unmount } = renderFullApp(['/home']);

    // Wait for auto-launch welcome card
    const overlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(overlay).toHaveAttribute('data-tour-mode', 'welcome');
    expect(within(overlay).getByText(/Zone Recovery 사용법을 1분 만에 둘러볼까요/)).toBeInTheDocument();

    // Start tutorial -> Step 1 (scope pill)
    fireEvent.click(within(overlay).getByRole('button', { name: '튜토리얼 시작하기' }));
    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'core-scope-pill',
      );
    });
    expect(screen.getByText('지금 보고 있는 거래소·모드·계좌예요')).toBeInTheDocument();

    // Advance through Home steps -> click-through Markets step
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // home-banner
    expect(screen.getByText(/봇 제어/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음' })); // home-pnl
    expect(screen.getByText('내 총 손익은 이렇게 계산돼요')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음' })); // home-positions
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // nav-markets (click-through)
    expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
      'data-tour-step',
      'core-nav-markets',
    );

    // Hybrid click-through: clicking the REAL '종목' nav link advances to core-markets-overview!
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: '종목' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '종목' })).toBeInTheDocument();
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'core-markets-overview',
      );
    });

    // Advance via '다음' button through Activity -> Settings -> Finish
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // nav-activity
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // navigates to /activity + activity-overview
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '기록' })).toBeInTheDocument();
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'core-activity-overview',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: '다음' })); // nav-settings
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // navigates to /settings + settings-finish
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'core-settings-finish',
      );
    });

    // Complete tour
    fireEvent.click(screen.getByRole('button', { name: '튜토리얼 완료' }));
    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });

    const persisted = readHelperTourState();
    expect(persisted.coreCompleted).toBe(true);
    expect(persisted.completedChapters.core).toBe(true);

    unmount();

    // Reloading /home must NOT re-open welcome card
    renderFullApp(['/home']);
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
  });

  it('closes immediately on Esc/건너뛰기 and persists dismissed state without nagging', async () => {
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderFullApp(['/home']);

    const overlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(within(overlay).getByText(/조회하는 방법을 핵심만/)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });
    expect(readHelperTourState().coreDismissed).toBe(true);
  });

  it('replays core tour and specialist chapters from Settings card and toggles specialist auto-guides', async () => {
    // Mark core already completed so /settings opens cleanly
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true },
    });

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderFullApp(['/settings']);

    await waitFor(() => {
      expect(screen.getByText('헬퍼 모드 (앱 튜토리얼)')).toBeInTheDocument();
    });

    // Distinct from existing chart helper toggle
    expect(screen.getByRole('switch', { name: '차트 클릭 헬퍼 말풍선' })).toBeInTheDocument();
    const screenGuidesSwitch = screen.getByRole('switch', { name: '심화 화면 첫 방문 가이드' });
    expect(screenGuidesSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screenGuidesSwitch);
    expect(screenGuidesSwitch).toHaveAttribute('aria-checked', 'false');
    expect(
      JSON.parse(window.localStorage.getItem(STORAGE_KEYS.HELPER_TUTORIAL) ?? '{}')
        .screenGuidesEnabled,
    ).toBe(false);

    // Replay core tour -> navigates to /home and skips welcome straight to step 1
    fireEvent.click(screen.getByRole('button', { name: '핵심 투어 다시 시작' }));

    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'core-scope-pill',
      );
    });

    // Close and go back to /settings to replay a specialist chapter (변곡점 비교)
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: '관리' }));

    await waitFor(() => {
      expect(screen.getByText('헬퍼 모드 (앱 튜토리얼)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /화면별 심화 가이드 다시 보기/ }));
    fireEvent.click(screen.getByRole('button', { name: '변곡점 비교' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '변곡점 비교' })).toBeInTheDocument();
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'inf-scale-mode',
      );
    });
  });

  it('yields/closes active tutorial cleanly when an external dialog (ScopeSheet) opens', async () => {
    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderFullApp(['/home']);

    await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });

    // Open ScopeSheet while tutorial overlay is open -> tutorial yields immediately
    fireEvent.click(screen.getByRole('button', { name: /현재 계좌 범위/ }));

    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('바이비트 모의 테스트1')).toBeInTheDocument();
    });
  });

  it('handles empty account gracefully using centered fallback description without crashing', async () => {
    const emptyAccountsTransport: FetchTransport = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/accounts')) {
        return new Response(JSON.stringify({ accounts: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return mockFetchTransport(input, init);
    };
    setCustomFetchTransport(emptyAccountsTransport);

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderFullApp(['/home']);

    const overlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    fireEvent.click(within(overlay).getByRole('button', { name: '튜토리얼 시작하기' }));

    // Step to home-pnl where dashboard card does not exist -> renders centered fallback copy
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // home-banner
    fireEvent.click(screen.getByRole('button', { name: '다음' })); // home-pnl

    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-mode',
        'centered',
      );
      expect(
        screen.getByText(/거래소 계정을 연결하면 이 자리에 총 손익/),
      ).toBeInTheDocument();
    });
  });

  it('auto-launches deep-screen guide on first visit, persists completion, and replays via TopBar ? button', async () => {
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true },
    });

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderFullApp(['/activity/analytics']);

    // Auto-launches analytics step 1 after core tour is already completed
    const overlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(overlay).toHaveAttribute('data-tour-step', 'an-kpis');
    expect(screen.getByText('4가지 핵심 지표로 전략 효율을 점검해요')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
      'data-tour-step',
      'an-contrib',
    );

    fireEvent.click(screen.getByRole('button', { name: '가이드 완료' }));
    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });
    expect(readHelperTourState().completedChapters.analytics).toBe(true);

    // TopBar contextual '?' button replays the same screen guide on demand
    const helpBtn = screen.getByRole('button', { name: '이 화면 가이드 보기' });
    fireEvent.click(helpBtn);

    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'an-kpis',
      );
    });
  });

  it('hides Admin-only deep chapters from Guest in Settings and resets deep guide history', async () => {
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true, analytics: true, health: true },
    });

    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    const { container } = renderFullApp(['/settings']);

    await waitFor(() => {
      expect(screen.getByText('헬퍼 모드 (앱 튜토리얼)')).toBeInTheDocument();
    });

    const helperCard = container.querySelector('[data-tour-id="settings-helper-card"]') as HTMLElement;
    expect(helperCard).toBeTruthy();

    // Deep chapter list is collapsed by default; expand it via accordion trigger
    const deepAccordion = within(helperCard).getByRole('button', {
      name: /화면별 심화 가이드 다시 보기/,
    });
    expect(deepAccordion).toHaveAttribute('aria-expanded', 'false');
    expect(within(helperCard).queryByRole('button', { name: /성과 애널리틱스/ })).not.toBeInTheDocument();

    fireEvent.click(deepAccordion);
    expect(deepAccordion).toHaveAttribute('aria-expanded', 'true');

    // Accessible deep chapters visible inside helper card
    expect(within(helperCard).getByRole('button', { name: /성과 애널리틱스/ })).toBeInTheDocument();
    expect(within(helperCard).getByRole('button', { name: /원장 대조/ })).toBeInTheDocument();
    expect(within(helperCard).getByRole('button', { name: /계정 관리/ })).toBeInTheDocument();

    // Admin-only deep chapters hidden from Guest
    expect(within(helperCard).queryByRole('button', { name: /새 계정 연결/ })).not.toBeInTheDocument();
    expect(within(helperCard).queryByRole('button', { name: /알림 연동/ })).not.toBeInTheDocument();

    // Reset deep guide history clears analytics/health while keeping coreCompleted
    const resetBtn = within(helperCard).getByRole('button', { name: '세부 가이드 기록 초기화' });
    expect(resetBtn).not.toBeDisabled();
    fireEvent.click(resetBtn);

    const state = readHelperTourState();
    expect(state.coreCompleted).toBe(true);
    expect(state.completedChapters.analytics).toBeUndefined();
    expect(state.completedChapters.health).toBeUndefined();
    expect(resetBtn).toBeDisabled();
  });

  it('runs tailored tab guides on /markets/:symbol (?tab=strategy, orderbook, fills) and shares orderbook completion with full-screen', async () => {
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true },
    });

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    const { unmount } = renderFullApp(['/markets/BTCUSDT?tab=strategy']);

    // 1. Auto-launches symbol-strategy on ?tab=strategy
    const strategyOverlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(strategyOverlay).toHaveAttribute('data-tour-step', 'ss-positions');

    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute('data-tour-step', 'ss-config');

    fireEvent.click(screen.getByRole('button', { name: '가이드 완료' }));
    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });
    expect(readHelperTourState().completedChapters['symbol-strategy']).toBe(true);

    // TopBar '?' replays symbol-strategy (NOT hidden chart step)
    fireEvent.click(screen.getByRole('button', { name: '이 화면 가이드 보기' }));
    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'ss-positions',
      );
    });
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));

    // 2. Switch to '호가' tab -> auto-launches shared 'orderbook' chapter
    fireEvent.click(screen.getByRole('tab', { name: '호가' }));
    const obOverlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(obOverlay).toHaveAttribute('data-tour-step', 'ob-levels');
    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    fireEvent.click(screen.getByRole('button', { name: '가이드 완료' }));
    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });
    expect(readHelperTourState().completedChapters.orderbook).toBe(true);

    // 3. Switch to '체결' tab -> auto-launches 'symbol-fills' chapter
    fireEvent.click(screen.getByRole('tab', { name: '체결' }));
    const fillsOverlay = await screen.findByTestId('helper-tour-overlay', {}, { timeout: 2500 });
    expect(fillsOverlay).toHaveAttribute('data-tour-step', 'sf-list');
    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
      'data-tour-step',
      'sf-all-btn',
    );
    fireEvent.click(screen.getByRole('button', { name: '가이드 완료' }));
    await waitFor(() => {
      expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();
    });
    expect(readHelperTourState().completedChapters['symbol-fills']).toBe(true);

    unmount();

    // 4. Full-screen /markets/BTCUSDT/orderbook does NOT auto-popup again after inline orderbook completed
    renderFullApp(['/markets/BTCUSDT/orderbook']);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '이 화면 가이드 보기' })).toBeInTheDocument();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(screen.queryByTestId('helper-tour-overlay')).not.toBeInTheDocument();

    // Manual '?' still replays orderbook on demand
    fireEvent.click(screen.getByRole('button', { name: '이 화면 가이드 보기' }));
    await waitFor(() => {
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute('data-tour-step', 'ob-levels');
    });
  });

  it('launches symbol-strategy directly from the Settings helper chip with ?tab=strategy', async () => {
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true },
    });

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    const { container } = renderFullApp(['/settings']);
    await waitFor(() => {
      expect(screen.getByText('헬퍼 모드 (앱 튜토리얼)')).toBeInTheDocument();
    });

    const helperCard = container.querySelector('[data-tour-id="settings-helper-card"]') as HTMLElement;
    fireEvent.click(
      within(helperCard).getByRole('button', { name: /화면별 심화 가이드 다시 보기/ }),
    );
    expect(within(helperCard).getByRole('button', { name: /종목 차트/ })).toBeInTheDocument();
    expect(within(helperCard).getByRole('button', { name: /종목 전략/ })).toBeInTheDocument();
    expect(within(helperCard).getByRole('button', { name: /호가창/ })).toBeInTheDocument();
    expect(within(helperCard).getByRole('button', { name: /종목 체결/ })).toBeInTheDocument();

    fireEvent.click(within(helperCard).getByRole('button', { name: /종목 전략/ }));

    await waitFor(() => {
      expect(screen.getByTestId('symbol-strategy-panel')).toBeInTheDocument();
      expect(screen.getByTestId('helper-tour-overlay')).toHaveAttribute(
        'data-tour-step',
        'ss-positions',
      );
    });
  });

  it('shows contextual ? help button on all 4 root tabs and starts each screen guide at progress 1', async () => {
    writeHelperTourState({
      ...DEFAULT_HELPER_TOUR_STATE,
      coreCompleted: true,
      completedChapters: { core: true },
    });

    setMockSession({
      role: 'admin',
      username: 'admin',
      local: false,
      csrf: 'admin-csrf',
    });

    renderFullApp(['/home']);
    await waitFor(() => {
      expect(screen.getByText('실현 순손익')).toBeInTheDocument();
    });

    // 1. /home -> starts at 1 / 4; unseen circular highlight disappears once viewed
    const homeHelpBtn = screen.getByRole('button', { name: '이 화면 가이드 보기' });
    expect(homeHelpBtn).toHaveClass('ds-topbar-help--unseen');
    expect(homeHelpBtn).toHaveAttribute('data-help-unseen', 'true');
    fireEvent.click(homeHelpBtn);
    let overlay = await screen.findByTestId('helper-tour-overlay');
    expect(overlay).toHaveAttribute('data-tour-step', 'home-guide-scope');
    expect(within(overlay).getByText('1 / 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '이 화면 가이드 보기' })).not.toHaveClass(
        'ds-topbar-help--unseen',
      );
    });
    expect(readHelperTourState().completedChapters['home-guide']).toBe(true);

    // 2. /markets -> still unseen before viewing, starts at 1 / 2, then clears highlight
    const desktopNav = screen.getByRole('navigation', { name: '주요 메뉴' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: '종목' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '종목' })).toBeInTheDocument();
    });
    const marketsHelpBtn = screen.getByRole('button', { name: '이 화면 가이드 보기' });
    expect(marketsHelpBtn).toHaveClass('ds-topbar-help--unseen');
    fireEvent.click(marketsHelpBtn);
    overlay = await screen.findByTestId('helper-tour-overlay');
    expect(overlay).toHaveAttribute('data-tour-step', 'markets-guide-header');
    expect(within(overlay).getByText('1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '이 화면 가이드 보기' })).not.toHaveClass(
        'ds-topbar-help--unseen',
      );
    });
    expect(readHelperTourState().completedChapters['markets-guide']).toBe(true);

    // 3. /activity -> starts at 1 / 3
    fireEvent.click(within(desktopNav).getByRole('link', { name: '기록' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '기록' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '이 화면 가이드 보기' }));
    overlay = await screen.findByTestId('helper-tour-overlay');
    expect(overlay).toHaveAttribute('data-tour-step', 'activity-guide-tabs');
    expect(within(overlay).getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));

    // 4. /settings -> starts at 1 / 3
    fireEvent.click(within(desktopNav).getByRole('link', { name: '관리' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '이 화면 가이드 보기' }));
    overlay = await screen.findByTestId('helper-tour-overlay');
    expect(overlay).toHaveAttribute('data-tour-step', 'settings-guide-menu');
    expect(within(overlay).getByText('1 / 3')).toBeInTheDocument();
  });
});
