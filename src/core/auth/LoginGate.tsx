import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AuthRole } from '@/types/domain';
import { Badge, Button, Card, Dialog, TextField } from '@/components/ui';
import { isUsingMockTransport } from '@/core/network/httpClient';
import { getLiveConnectionConfig } from '@/core/network/livePolicy';
import { mapLoginErrorMessage, useAuth } from './AuthContext';

export interface LoginGateProps {
  targetRole: AuthRole;
}

export function LoginGate({ targetRole }: LoginGateProps) {
  const navigate = useNavigate();
  const { login, sessionExpiredNotice, dismissExpiredNotice } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isAdminGate = targetRole === 'admin';
  const mockMode = isUsingMockTransport();
  const liveConfig = getLiveConnectionConfig();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login(targetRole, trimmedUser, password);
      navigate('/home', { replace: true });
    } catch (err) {
      setError(mapLoginErrorMessage(err));
    } finally {
      // Security requirement (S0-1): clear password state immediately in finally
      setPassword('');
      setSubmitting(false);
    }
  };

  const handleQuickMockLogin = async (role: AuthRole) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(role, role === 'admin' ? 'admin' : 'viewer', 'demo-pass');
      navigate('/home', { replace: true });
    } catch (err) {
      setError(mapLoginErrorMessage(err));
    } finally {
      setPassword('');
      setSubmitting(false);
    }
  };

  return (
    <main
      className="zr-shell-main zr-shell-main--narrow"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
      }}
    >
      <div className="zr-stack-lg">
        <div className="zr-stack-sm">
          <div className="zr-row">
            <Badge tone={isAdminGate ? 'brand' : 'neutral'} size="md">
              {isAdminGate ? '관리자' : '조회 전용'}
            </Badge>
            {!mockMode && (
              <Badge tone={liveConfig.writesEnabled ? 'brand' : 'warning'} size="md">
                {liveConfig.writesEnabled ? '실서버' : '실서버 (조회전용)'}
              </Badge>
            )}
          </div>
          <h1 className="ds-type-t1">Zone Recovery에 로그인해 주세요</h1>
          <p className="ds-type-body2 ds-fg-secondary">
            {isAdminGate
              ? '봇 제어와 전략·계정 관리를 안전하게 이용할 수 있어요'
              : '계좌 현황과 실시간 시세를 안전하게 확인할 수 있어요'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="zr-stack-md" noValidate>
          <TextField
            label="아이디"
            name="username"
            autoComplete="username"
            placeholder="아이디 입력"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={submitting}
          />
          <TextField
            label="비밀번호"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="비밀번호 입력"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error ?? undefined}
            disabled={submitting}
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
          >
            로그인하기
          </Button>
        </form>

        <div className="zr-row-between">
          <span className="ds-type-caption1 ds-fg-tertiary">
            {isAdminGate ? '조회 전용으로 보시겠어요?' : '관리자 권한이 필요하신가요?'}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(isAdminGate ? '/' : '/admin', { replace: true })}
          >
            {isAdminGate ? '조회 전용 로그인' : '관리자 로그인'}
          </Button>
        </div>

        {mockMode && (
          <Card variant="subtle" padding="compact">
            <div className="zr-stack-sm">
              <p className="ds-type-caption1 ds-fg-secondary">
                로컬 미리보기 모드예요. 실제 백엔드 없이 샘플 데이터로 바로 둘러볼 수 있어요.
              </p>
              <div className="zr-row">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleQuickMockLogin('guest')}
                  disabled={submitting}
                >
                  게스트로 체험
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleQuickMockLogin('admin')}
                  disabled={submitting}
                >
                  관리자로 체험
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>

      <Dialog
        open={sessionExpiredNotice}
        onClose={dismissExpiredNotice}
        title="세션이 만료되었어요"
        description="안전을 위해 로그아웃되었어요. 다시 로그인하면 이어서 확인할 수 있어요."
        confirmLabel="확인했어요"
        hideCancel
        onConfirm={dismissExpiredNotice}
      />
    </main>
  );
}
