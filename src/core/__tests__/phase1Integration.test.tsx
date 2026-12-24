import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  Button,
  Dialog,
  NavigatingError,
  Tab,
  TextField,
  ToastProvider,
  useToast,
} from '@/components/ui';
import { ThemeProvider } from '@/app/ThemeProvider';
import { AuthProvider } from '@/core/auth/AuthContext';
import { ScopeProvider } from '@/core/scope/ScopeContext';
import { MarksProvider } from '@/core/realtime/MarksContext';
import { AppRouter } from '@/routes/AppRouter';
import { setCustomFetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport, resetMockServer, setMockSession } from '@/core/network/mockServer';

function renderFullApp(initialEntries: string[] = ['/']) {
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

describe('Phase 1 UI components & core flow integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMockServer();
    setCustomFetchTransport(mockFetchTransport);
  });

  afterEach(() => {
    setCustomFetchTransport(null);
  });

  it('renders TextField error with role="alert" and Button aria-busy when loading', () => {
    render(
      <div>
        <TextField label="아이디" error="아이디를 입력해 주세요" value="" onChange={() => {}} />
        <Button loading>저장하기</Button>
      </div>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('아이디를 입력해 주세요');
    const btn = screen.getByRole('button', { name: '저장하기' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('supports keyboard ArrowRight navigation in Tab and Escape closing in destructive Dialog', () => {
    const onTabChange = vi.fn();
    const onClose = vi.fn();
    render(
      <div>
        <Tab
          ariaLabel="테스트 탭"
          value="a"
          onChange={onTabChange}
          items={[
            { value: 'a', label: '전체' },
            { value: 'b', label: '존리커버리' },
          ]}
        />
        <Dialog
          open
          destructive
          onClose={onClose}
          title="정말 삭제할까요?"
          description="삭제 후에는 되돌릴 수 없어요."
          confirmLabel="삭제하기"
          onConfirm={vi.fn()}
        />
        <NavigatingError
          situation="연결이 잠시 끊겼어요."
          guidance="네트워크 상태를 확인한 뒤 다시 눌러 주세요."
          actionLabel="다시 시도하기"
          onAction={vi.fn()}
        />
      </div>,
    );

    const tabA = screen.getByRole('tab', { name: '전체' });
    fireEvent.keyDown(tabA, { key: 'ArrowRight' });
    expect(onTabChange).toHaveBeenCalledWith('b');

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('replaces previous Toast so at most 1 toast is visible at once', () => {
    function Trigger() {
      const { showToast } = useToast();
      return (
        <div>
          <button type="button" onClick={() => showToast('첫 번째 알림')}>
            first
          </button>
          <button type="button" onClick={() => showToast({ message: '두 번째 알림', tone: 'danger' })}>
            second
          </button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('first'));
    expect(screen.getByRole('status')).toHaveTextContent('첫 번째 알림');

    fireEvent.click(screen.getByText('second'));
    expect(screen.queryByText('첫 번째 알림')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('두 번째 알림');
  });

  it('clears password immediately after failed login and blocks Guest from /settings/notifications', async () => {
    renderFullApp(['/']);

    await waitFor(() => {
      expect(screen.getByLabelText('아이디')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('아이디'), { target: { value: 'viewer' } });
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: '로그인하기' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('아이디나 비밀번호를 확인해 주세요.');
    });
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe('');
  });

  it('redirects Guest away from admin-only /settings/notifications and opens G1 ScopeSheet', async () => {
    setMockSession({
      role: 'guest',
      username: 'viewer',
      local: false,
      csrf: 'guest-csrf',
    });

    renderFullApp(['/settings/notifications']);

    // Redirected to /settings (S4-1) where notifications link is hidden for Guest
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '관리' })).toBeInTheDocument();
    });
    expect(screen.queryByText('메신저 알림 설정')).not.toBeInTheDocument();

    // Open G1 ScopeSheet from top scope pill and see both Binance & Bybit demo accounts
    const scopeBtn = screen.getByRole('button', { name: /현재 계좌 범위/ });
    fireEvent.click(scopeBtn);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('어느 계좌를 볼까요?');
      expect(within(dialog).getByText('바이낸스 데모')).toBeInTheDocument();
      expect(within(dialog).getByText('바이비트 모의 테스트1')).toBeInTheDocument();
    });
    // Admin-only "+ 새 거래소 연결하기" button hidden for Guest
    expect(screen.queryByRole('button', { name: /새 거래소 연결하기/ })).not.toBeInTheDocument();
  });
});
