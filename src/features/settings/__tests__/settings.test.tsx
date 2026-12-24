import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { NotificationStatusCode } from '@/types/domain';
import { ToastProvider } from '@/components/ui';
import { ThemeProvider } from '@/app/ThemeProvider';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';
import { setCustomFetchTransport, type FetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';
import {
  clearAccountRuntimeSummaries,
  setAccountRuntimeSummary,
} from '@/core/scope/accountSummaryCache';
import {
  AccountNewWizardPage,
  AccountsPage,
  NotificationsPage,
  SettingsHubPage,
  StrategySettingsPage,
} from '../index';
import { getNotificationStatusMeta, REPORT_INTERVAL_OPTIONS } from '../NotificationsPage';

function renderSettingsRoute(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <UserPreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <ScopeProvider>
                <Routes>
                  <Route path="/" element={<div data-testid="login-route">로그인</div>} />
                  <Route path="/settings" element={<SettingsHubPage />} />
                  <Route path="/settings/strategy" element={<StrategySettingsPage />} />
                  <Route path="/settings/accounts" element={<AccountsPage />} />
                  <Route path="/settings/accounts/new" element={<AccountNewWizardPage />} />
                  <Route path="/settings/notifications" element={<NotificationsPage />} />
                </Routes>
              </ScopeProvider>
            </AuthProvider>
          </ToastProvider>
        </UserPreferencesProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('Settings feature pages (S4-1 ~ S4-4)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearAccountRuntimeSummaries();
    document.documentElement.removeAttribute('data-theme');
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
    vi.restoreAllMocks();
  });

  describe('SettingsHubPage (S4-1)', () => {
    it('does NOT render 메신저 알림 in DOM for Guest, and DOES render it for Admin', async () => {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      const { unmount } = renderSettingsRoute(['/settings']);

      await waitFor(() => {
        expect(screen.getByText('자본·전략 배분')).toBeInTheDocument();
        expect(screen.getByText('거래소 계정 관리')).toBeInTheDocument();
      });
      expect(screen.queryByText('메신저 알림')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();

      unmount();

      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      renderSettingsRoute(['/settings']);

      await waitFor(() => {
        expect(screen.getByText('메신저 알림')).toBeInTheDocument();
      });
    });

    it('updates theme mode via theme switcher and hides logout button when isLocal is true', async () => {
      setMockSession({
        role: 'admin',
        username: 'local-admin',
        local: true,
        csrf: 'local-csrf',
      });

      renderSettingsRoute(['/settings']);

      await waitFor(() => {
        expect(screen.getByText('local-admin')).toBeInTheDocument();
      });

      // Local session hides logout button
      expect(screen.queryByRole('button', { name: '로그아웃' })).not.toBeInTheDocument();

      // Defaults to dark mode when no preference is stored
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(screen.getByRole('button', { name: '다크' })).toHaveAttribute('aria-pressed', 'true');

      // Theme switcher sits inside the unified 화면·반응 설정 card and updates documentElement data-theme
      const prefsCard = document.querySelector('[data-tour-id="settings-prefs-card"]') as HTMLElement;
      expect(prefsCard).toBeTruthy();
      expect(prefsCard.contains(screen.getByRole('group', { name: '화면 테마 선택' }))).toBe(true);

      // Mobile-first DOM card order: scope → menu → prefs → helper → session
      const gridCards = Array.from(
        document.querySelectorAll('.zr-settings-desktop-grid > *'),
      ).map((el) => el.className);
      expect(gridCards).toHaveLength(5);
      expect(gridCards[0]).toContain('zr-settings-card--scope');
      expect(gridCards[1]).toContain('zr-settings-card--menu');
      expect(gridCards[2]).toContain('zr-settings-card--prefs');
      expect(gridCards[3]).toContain('zr-settings-card--helper');
      expect(gridCards[4]).toContain('zr-settings-card--session');

      fireEvent.click(screen.getByRole('button', { name: '라이트' }));
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
      expect(window.localStorage.getItem('zr_theme_mode')).toBe('light');

      fireEvent.click(screen.getByRole('button', { name: '시스템' }));
      expect(document.documentElement.getAttribute('data-theme')).toBeNull();
      expect(window.localStorage.getItem('zr_theme_mode')).toBe('system');

      fireEvent.click(screen.getByRole('button', { name: '다크' }));
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(window.localStorage.getItem('zr_theme_mode')).toBe('dark');
    });

    it('renders 화면·반응 설정 card for both Guest and Admin, persists toggles, and shows unsupported haptics hint', async () => {
      const originalVibrate = navigator.vibrate;
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      try {
        setMockSession({
          role: 'guest',
          username: 'viewer',
          local: false,
          csrf: 'guest-csrf',
        });

        const { unmount } = renderSettingsRoute(['/settings']);

        await waitFor(() => {
          expect(screen.getByText('화면·반응 설정')).toBeInTheDocument();
        });

        // Unsupported haptics hint (e.g. iOS Safari)
        expect(
          screen.getByText(/현재 기기에서는 진동을 지원하지 않아요/),
        ).toBeInTheDocument();

        const helperSwitch = screen.getByRole('switch', { name: '차트 클릭 헬퍼 말풍선' });
        const soundSwitch = screen.getByRole('switch', { name: '효과음' });

        expect(helperSwitch).toHaveAttribute('aria-checked', 'true');
        expect(soundSwitch).toHaveAttribute('aria-checked', 'false');

        // Guest can freely toggle local device preferences
        fireEvent.click(helperSwitch);
        fireEvent.click(soundSwitch);

        expect(helperSwitch).toHaveAttribute('aria-checked', 'false');
        expect(soundSwitch).toHaveAttribute('aria-checked', 'true');

        const stored = JSON.parse(
          window.localStorage.getItem(STORAGE_KEYS.UI_PREFERENCES) ?? '{}',
        ) as Record<string, boolean>;
        expect(stored.chartHelperEnabled).toBe(false);
        expect(stored.soundEnabled).toBe(true);

        unmount();

        // Admin also sees the persisted preferences
        setMockSession({
          role: 'admin',
          username: 'admin',
          local: false,
          csrf: 'admin-csrf',
        });

        renderSettingsRoute(['/settings']);
        await waitFor(() => {
          expect(screen.getByText('화면·반응 설정')).toBeInTheDocument();
        });
        expect(
          screen.getByRole('switch', { name: '차트 클릭 헬퍼 말풍선' }),
        ).toHaveAttribute('aria-checked', 'false');
      } finally {
        Object.defineProperty(navigator, 'vibrate', {
          configurable: true,
          writable: true,
          value: originalVibrate,
        });
      }
    });
  });

  describe('StrategySettingsPage (S4-2 & S4-2b)', () => {
    it('disables Save CTA on unit overflow and preserves hidden Trend fields on /strategy-allocations PUT', async () => {
      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      const recordedRequests: Array<{ url: string; method: string; body?: unknown }> = [];
      const spyTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = (init?.method ?? 'GET').toUpperCase();
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
        recordedRequests.push({ url, method, body });
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(spyTransport);

      renderSettingsRoute(['/settings/strategy']);

      // Wait for mock data load (Binance demo: 60U zone + 20U trend = 80U / 100U)
      await waitFor(() => {
        expect(screen.getByText('BTC')).toBeInTheDocument();
        expect(screen.getByText('XRP')).toBeInTheDocument();
      });

      const totalUnitsInput = screen.getByLabelText('총 유닛 수') as HTMLInputElement;
      const saveBtn = screen.getByRole('button', { name: '전략 설정 저장하기' });
      expect(saveBtn).toBeEnabled();

      // Trigger overflow: totalUnits = 50 < assignedUnits (80)
      fireEvent.change(totalUnitsInput, { target: { value: '50' } });
      expect(screen.getByRole('alert')).toHaveTextContent('초과했어요');
      expect(saveBtn).toBeDisabled();

      // Restore valid total units (100)
      fireEvent.change(totalUnitsInput, { target: { value: '100' } });
      expect(saveBtn).toBeEnabled();

      // Open Trend symbol XRP in S4-2b BottomSheet and edit trend_tp_pct
      fireEvent.click(screen.getByText('XRP'));
      const dialog = await screen.findByRole('dialog');
      const tpInput = within(dialog).getByLabelText('추세 익절 목표 (%)') as HTMLInputElement;
      expect(tpInput.value).toBe('3.0');
      fireEvent.change(tpInput, { target: { value: '4.5' } });
      fireEvent.click(within(dialog).getByRole('button', { name: '적용하기' }));

      // Save -> should route to PUT /strategy-allocations because split_strategies=true & trend present
      fireEvent.click(saveBtn);

      await waitFor(() => {
        const putReq = recordedRequests.find(
          (r) => r.method === 'PUT' && r.url.includes('/strategy-allocations'),
        );
        expect(putReq).toBeDefined();
        const payload = putReq!.body as {
          trend: Array<Record<string, unknown>>;
        };
        const xrpTrend = payload.trend.find((t) => t.symbol === 'XRPUSDT');
        expect(xrpTrend).toBeDefined();
        expect(xrpTrend!.trend_tp_pct).toBe('4.5');
        // Hidden fields strictly preserved!
        expect(xrpTrend!.leverage).toBe(5);
        expect(xrpTrend!.order_units).toBe(5);
        expect(xrpTrend!.candle_hours).toBe(1);
        expect(xrpTrend!.reason).toBe('정지 상태에서 시작 대기');
        expect(xrpTrend!.expected_units).toBe(5);
        expect(xrpTrend!.adjusted).toBe(false);
      });
    });

    it('auto-opens S4-2b sheet from ?symbol query and renders strictly read-only for Guest', async () => {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      renderSettingsRoute(['/settings/strategy?symbol=BTCUSDT']);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toHaveTextContent('BTC 전략 설정');
      });

      // Martingale preview table visible
      expect(screen.getByText('1~3차 마틴게일 투입 미리보기')).toBeInTheDocument();
      // Guest has no Apply button inside sheet and no Save button or quick chips on page
      expect(screen.queryByRole('button', { name: '적용하기' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '확인' }));

      expect(screen.queryByRole('button', { name: '전략 설정 저장하기' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '50%' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '100U' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('운용 자본')).toBeDisabled();
    });

    it('routes legacy non-split zone-only save to PUT /settings', async () => {
      window.localStorage.setItem('zr_selected_exchange', 'bybit');
      window.localStorage.setItem('zr_selected_mode', 'demo');
      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      const putUrls: string[] = [];
      const spyTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        if ((init?.method ?? 'GET').toUpperCase() === 'PUT') {
          putUrls.push(url);
        }
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(spyTransport);

      renderSettingsRoute(['/settings/strategy']);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: '전략 설정 저장하기' })).toBeEnabled();
      });

      fireEvent.click(screen.getByRole('button', { name: '전략 설정 저장하기' }));

      await waitFor(() => {
        expect(putUrls.some((u) => u.includes('/settings?mode=demo'))).toBe(true);
        expect(putUrls.some((u) => u.includes('/strategy-allocations'))).toBe(false);
      });
    });
  });

  describe('AccountNewWizardPage (S4-3b)', () => {
    it('completes 2-step Probe -> Register and forwards confirmed_alias & confirmation to POST /api/accounts', async () => {
      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      const recordedPosts: Array<{ url: string; body: Record<string, unknown> }> = [];
      let probeResponseAlias = '';
      let probeResponseConfirmation = '';

      const spyTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = (init?.method ?? 'GET').toUpperCase();
        const res = await mockFetchTransport(input, init);
        if (method === 'POST') {
          const parsedBody =
            typeof init?.body === 'string'
              ? (JSON.parse(init.body) as Record<string, unknown>)
              : {};
          recordedPosts.push({ url, body: parsedBody });
          if (url.includes('/api/accounts/probe')) {
            const cloned = res.clone();
            const json = (await cloned.json()) as {
              confirmed_alias: string;
              confirmation: string;
            };
            probeResponseAlias = json.confirmed_alias;
            probeResponseConfirmation = json.confirmation;
          }
        }
        return res;
      };
      setCustomFetchTransport(spyTransport);

      renderSettingsRoute(['/settings/accounts/new']);

      await waitFor(() => {
        expect(screen.getByLabelText('API Key')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'test-api-key-123' } });
      fireEvent.change(screen.getByLabelText('API Secret'), {
        target: { value: 'test-api-secret-456' },
      });
      fireEvent.click(screen.getByRole('button', { name: '연결 검증하기' }));

      // Step 2 shows probe result
      await waitFor(() => {
        expect(screen.getByText('거래소 연결이 확인됐어요')).toBeInTheDocument();
        expect(screen.getByText('헤지 모드 활성')).toBeInTheDocument();
        expect(screen.getByText(probeResponseAlias)).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('계정 별칭'), {
        target: { value: '내 테스트 바이낸스' },
      });
      fireEvent.click(screen.getByRole('button', { name: '계정 등록 완료' }));

      await waitFor(() => {
        const registerCall = recordedPosts.find(
          (p) => p.url.includes('/api/accounts') && !p.url.includes('/probe'),
        );
        expect(registerCall).toBeDefined();
        expect(registerCall!.body.label).toBe('내 테스트 바이낸스');
        expect(registerCall!.body.confirmed_alias).toBe(probeResponseAlias);
        expect(registerCall!.body.confirmation).toBe(probeResponseConfirmation);
      });
    });
  });

  describe('AccountsPage (S4-3)', () => {
    it('shows extra double-warning and local-ledger-only notice in LIVE account delete dialog', async () => {
      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      // Seed a LIVE account via mock transport override
      const liveAccount = {
        id: 'acc-live-1',
        label: '바이낸스 실전 메인',
        alias: 'binance-live-9999',
        exchange: 'binance' as const,
        mode: 'live' as const,
        bot_running: true,
        bot_paused_by_user: false,
        active_symbol_count: 2,
        total_net_pnl: '420.50',
      };

      const deleteCalls: string[] = [];
      const customTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = (init?.method ?? 'GET').toUpperCase();
        if (method === 'GET' && url.includes('/api/accounts') && url.includes('mode=live')) {
          const isBinance = url.includes('exchange=binance');
          return new Response(
            JSON.stringify({ accounts: isBinance ? [liveAccount] : [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (method === 'DELETE' && url.includes('/api/accounts/acc-live-1')) {
          deleteCalls.push(url);
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(customTransport);

      renderSettingsRoute(['/settings/accounts']);

      // Switch to LIVE tab
      const liveTab = await screen.findByRole('tab', { name: /실전 \(LIVE\)/ });
      fireEvent.click(liveTab);

      await waitFor(() => {
        expect(screen.getByText('바이낸스 실전 메인')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: '바이낸스 실전 메인 삭제' }));

      const alertDialog = await screen.findByRole('alertdialog');
      expect(alertDialog).toHaveTextContent(
        '로컬 원장과 연동 설정만 삭제되며, 거래소에 보유 중인 실제 포지션이나 주문은 청산되지 않아요.',
      );
      expect(alertDialog).toHaveTextContent('실전(LIVE) 계정 2중 주의 안내');

      // Clicking confirm before checking checkbox should NOT fire DELETE
      const confirmBtn = within(alertDialog).getByRole('button', {
        name: '실전 계정 연동 해제',
      });
      fireEvent.click(confirmBtn);
      expect(deleteCalls).toHaveLength(0);
      expect(alertDialog).toHaveTextContent('위 확인 항목에 체크해 주세요.');

      // Checking checkbox allows DELETE
      const checkbox = within(alertDialog).getByRole('checkbox');
      fireEvent.click(checkbox);
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(deleteCalls).toHaveLength(1);
      });
    });

    it('hides add and delete actions for Guest', async () => {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      renderSettingsRoute(['/settings/accounts']);

      await waitFor(() => {
        expect(screen.getByText('바이낸스 데모')).toBeInTheDocument();
      });

      expect(screen.queryByRole('button', { name: /계정 추가/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /삭제/ })).not.toBeInTheDocument();

      // Active account displays 현재 선택됨 badge without redundant disabled 선택됨 button
      await waitFor(() => {
        expect(screen.getByText('현재 선택됨')).toBeInTheDocument();
      });
      expect(screen.queryByRole('button', { name: '선택됨' })).not.toBeInTheDocument();
      // Inactive account still provides 선택 button
      expect(screen.getByRole('button', { name: '선택' })).toBeInTheDocument();
    });

    it('renders honest fallback for unvisited live accounts and cached runtime status for visited ones', async () => {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      setAccountRuntimeSummary('binance', 'demo', 'acc-live-visited', {
        bot_running: true,
        bot_paused_by_user: false,
        active_symbol_count: 3,
        total_net_pnl: '219.44',
      });

      const customTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/accounts') && url.includes('mode=demo')) {
          const isBinance = url.includes('exchange=binance');
          return new Response(
            JSON.stringify({
              accounts: isBinance
                ? [
                    {
                      id: 'acc-live-visited',
                      label: '바이낸스 방문 계정',
                      alias: 'alias-visited',
                      exchange: 'binance',
                      mode: 'demo',
                    },
                    {
                      id: 'acc-live-unvisited',
                      label: '바이낸스 미방문 계정',
                      alias: 'alias-unvisited',
                      exchange: 'binance',
                      mode: 'demo',
                    },
                  ]
                : [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(customTransport);

      renderSettingsRoute(['/settings/accounts']);

      await waitFor(() => {
        expect(screen.getByText('바이낸스 방문 계정')).toBeInTheDocument();
        expect(screen.getByText('바이낸스 미방문 계정')).toBeInTheDocument();
      });

      // Visited account shows real runtime summary from in-memory cache
      expect(screen.getByText('운용 중')).toBeInTheDocument();
      expect(screen.getByText('활성 3종목')).toBeInTheDocument();
      expect(screen.getByText('총 손익 +$219.44')).toBeInTheDocument();

      // Unvisited account shows honest prompt and NEVER fabricates "대기 중"
      expect(screen.getByText('선택해 현황 보기')).toBeInTheDocument();
      expect(screen.queryByText('대기 중')).not.toBeInTheDocument();
    });
  });

  describe('NotificationsPage (S4-4)', () => {
    it('validates Telegram chat_id when enabled, allows Slack empty channel_id with auto-detect hint, and maps all Korean status badges', async () => {
      setMockSession({
        role: 'admin',
        username: 'admin',
        local: false,
        csrf: 'admin-csrf',
      });

      const putCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
      const spyTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = (init?.method ?? 'GET').toUpperCase();
        if (method === 'PUT' && url.includes('/notifications/')) {
          putCalls.push({
            url,
            body: typeof init?.body === 'string' ? JSON.parse(init.body) : {},
          });
        }
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(spyTransport);

      renderSettingsRoute(['/settings/notifications']);

      await waitFor(() => {
        expect(screen.getByText('Telegram')).toBeInTheDocument();
        expect(screen.getByText('Slack')).toBeInTheDocument();
      });

      // Verify 9 exact report interval options
      expect(REPORT_INTERVAL_OPTIONS.map((o) => o.value)).toEqual([
        0, 5, 10, 15, 30, 60, 180, 360, 1440,
      ]);

      // Verify all 9 Korean status code badges map properly
      const expectedStatuses: Record<NotificationStatusCode, string> = {
        idle: '대기 중',
        sending: '발송 중',
        sent: '정상 발송',
        failed: '발송 실패',
        missing_token: '토큰 미설정',
        missing_scope: '권한 부족',
        no_channels: '채널 없음',
        partial: '일부 발송',
        invalid_token: '토큰 오류',
      };
      for (const [code, label] of Object.entries(expectedStatuses)) {
        expect(getNotificationStatusMeta(code as NotificationStatusCode).label).toBe(label);
      }

      // Telegram enabled + empty chat_id blocks save with inline error
      const chatIdInput = screen.getByLabelText('채팅 ID (Chat ID)') as HTMLInputElement;
      fireEvent.change(chatIdInput, { target: { value: '' } });
      fireEvent.click(screen.getByRole('button', { name: 'Telegram 설정 저장' }));

      expect(screen.getByRole('alert')).toHaveTextContent(
        '텔레그램 알림을 켜려면 채팅 ID를 입력해 주세요.',
      );
      expect(putCalls.filter((c) => c.url.includes('/notifications/telegram'))).toHaveLength(0);

      // Slack empty channel_id shows auto-detect hint and allows save
      expect(
        screen.getByText('비워두면 봇이 초대된 채널을 자동으로 탐색해요.'),
      ).toBeInTheDocument();

      const slackSwitch = screen.getByRole('switch', { name: 'Slack 알림 활성화' });
      fireEvent.click(slackSwitch);
      fireEvent.click(screen.getByRole('button', { name: 'Slack 설정 저장' }));

      await waitFor(() => {
        const slackPut = putCalls.find((c) => c.url.includes('/notifications/slack'));
        expect(slackPut).toBeDefined();
        expect(slackPut!.body.enabled).toBe(true);
        expect(slackPut!.body.channel_id).toBe('');
      });
    });

    it('triggers 0 /notifications network calls when rendered as Guest', async () => {
      setMockSession({
        role: 'guest',
        username: 'viewer',
        local: false,
        csrf: 'guest-csrf',
      });

      const notifCalls: string[] = [];
      const spyTransport: FetchTransport = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/notifications')) {
          notifCalls.push(url);
        }
        return mockFetchTransport(input, init);
      };
      setCustomFetchTransport(spyTransport);

      renderSettingsRoute(['/settings/notifications']);

      // Should redirect to /settings (SettingsHubPage) and never hit /notifications
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
      });

      expect(notifCalls).toHaveLength(0);
      expect(screen.queryByText('메신저 알림')).not.toBeInTheDocument();
    });
  });
});
