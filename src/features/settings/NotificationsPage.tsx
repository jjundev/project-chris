import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound, MessageSquare, Send } from 'lucide-react';
import type {
  NotificationProviderConfig,
  NotificationsResponse,
  NotificationStatusCode,
} from '@/types/domain';
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  EmptyState,
  NavigatingError,
  Select,
  Skeleton,
  SkeletonCard,
  SkeletonStatus,
  Switch,
  TextField,
  TopBar,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import { formatKstTime } from '@/core/math/decimal';
import './settings.css';

const POLL_INTERVAL_MS = 30_000;

export const REPORT_INTERVAL_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '비활성 (이벤트만)' },
  { value: 5, label: '5분' },
  { value: 10, label: '10분' },
  { value: 15, label: '15분' },
  { value: 30, label: '30분' },
  { value: 60, label: '1시간' },
  { value: 180, label: '3시간' },
  { value: 360, label: '6시간' },
  { value: 1440, label: '24시간' },
];

export const NOTIFICATION_STATUS_MAP: Record<
  NotificationStatusCode,
  { label: string; tone: BadgeTone }
> = {
  idle: { label: '대기 중', tone: 'neutral' },
  sending: { label: '발송 중', tone: 'brand' },
  sent: { label: '정상 발송', tone: 'success' },
  failed: { label: '발송 실패', tone: 'danger' },
  missing_token: { label: '토큰 미설정', tone: 'warning' },
  missing_scope: { label: '권한 부족', tone: 'warning' },
  no_channels: { label: '채널 없음', tone: 'warning' },
  partial: { label: '일부 발송', tone: 'warning' },
  invalid_token: { label: '토큰 오류', tone: 'danger' },
};

export function getNotificationStatusMeta(code: NotificationStatusCode): {
  label: string;
  tone: BadgeTone;
} {
  return NOTIFICATION_STATUS_MAP[code] ?? { label: '대기 중', tone: 'neutral' };
}

interface ProviderDraft {
  enabled: boolean;
  token: string;
  targetId: string;
  intervalMinutes: number;
}

function createDraftFromConfig(cfg: NotificationProviderConfig): ProviderDraft {
  return {
    enabled: cfg.enabled,
    token: '',
    targetId: cfg.provider === 'telegram' ? (cfg.chat_id ?? '') : (cfg.channel_id ?? ''),
    intervalMinutes: cfg.interval_minutes ?? 0,
  };
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const { status, isAdmin } = useAuth();
  const { mode, activeAccount, isScopeReady, api } = useScope();
  const { showToast } = useToast();

  const telegramSelectId = useId();
  const slackSelectId = useId();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [serverData, setServerData] = useState<NotificationsResponse | null>(null);
  const [telegramDraft, setTelegramDraft] = useState<ProviderDraft>({
    enabled: false,
    token: '',
    targetId: '',
    intervalMinutes: 60,
  });
  const [slackDraft, setSlackDraft] = useState<ProviderDraft>({
    enabled: false,
    token: '',
    targetId: '',
    intervalMinutes: 30,
  });

  const [telegramChatError, setTelegramChatError] = useState<string | undefined>(undefined);
  const [savingProvider, setSavingProvider] = useState<'telegram' | 'slack' | null>(null);

  const dirtyRef = useRef<{ telegram: boolean; slack: boolean }>({
    telegram: false,
    slack: false,
  });
  const reqSeqRef = useRef(0);

  const fetchNotifications = useCallback(
    async (isBackgroundPoll = false) => {
      // CRITICAL SECURITY GUARD: never fetch /notifications when not Admin
      if (!isAdmin || !activeAccount) {
        setLoading(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      if (!isBackgroundPoll) {
        setLoading(true);
        setErrorMsg(null);
      }

      try {
        const res = await api.get<NotificationsResponse>(
          `/api/accounts/${activeAccount.id}/notifications?mode=${mode}`,
        );
        if (seq !== reqSeqRef.current) return;

        setServerData(res);
        if (!isBackgroundPoll || !dirtyRef.current.telegram) {
          setTelegramDraft(createDraftFromConfig(res.telegram));
        }
        if (!isBackgroundPoll || !dirtyRef.current.slack) {
          setSlackDraft(createDraftFromConfig(res.slack));
        }
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        if (!isBackgroundPoll) {
          setErrorMsg(
            err instanceof Error ? err.message : '메신저 알림 설정을 불러오지 못했어요.',
          );
        }
      } finally {
        if (seq === reqSeqRef.current && !isBackgroundPoll) {
          setLoading(false);
        }
      }
    },
    [isAdmin, activeAccount, api, mode],
  );

  // Initial fetch + 30s polling (strictly Admin-only)
  useEffect(() => {
    if (!isAdmin || !activeAccount) return;
    dirtyRef.current = { telegram: false, slack: false };
    void fetchNotifications(false);

    const timer = window.setInterval(() => {
      void fetchNotifications(true);
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isAdmin, activeAccount, fetchNotifications]);

  // Wait for auth session check without making any /notifications calls
  if (status === 'loading') {
    return null;
  }

  // Immediately block Guest before rendering any UI
  if (!isAdmin) {
    return <Navigate to="/settings" replace />;
  }

  const handleSaveProvider = async (provider: 'telegram' | 'slack') => {
    if (!isAdmin || !activeAccount) return;

    const draft = provider === 'telegram' ? telegramDraft : slackDraft;

    if (provider === 'telegram' && draft.enabled && !draft.targetId.trim()) {
      setTelegramChatError('텔레그램 알림을 켜려면 채팅 ID를 입력해 주세요.');
      return;
    }

    if (provider === 'telegram') {
      setTelegramChatError(undefined);
    }

    setSavingProvider(provider);
    try {
      const payload: Record<string, unknown> = {
        enabled: draft.enabled,
        interval_minutes: draft.intervalMinutes,
        ...(provider === 'telegram'
          ? { chat_id: draft.targetId.trim() }
          : { channel_id: draft.targetId.trim() }),
      };
      if (draft.token.trim()) {
        payload.token = draft.token.trim();
      }

      const updated = await api.put<NotificationProviderConfig>(
        `/api/accounts/${activeAccount.id}/notifications/${provider}?mode=${mode}`,
        payload,
      );

      dirtyRef.current[provider] = false;
      setServerData((prev) =>
        prev
          ? {
              ...prev,
              [provider]: {
                ...prev[provider],
                ...updated,
                provider,
                has_token: Boolean(updated.has_token || draft.token.trim()),
              },
            }
          : prev,
      );

      if (provider === 'telegram') {
        setTelegramDraft((prev) => ({ ...prev, token: '' }));
      } else {
        setSlackDraft((prev) => ({ ...prev, token: '' }));
      }

      showToast({
        message: `${provider === 'telegram' ? 'Telegram' : 'Slack'} 알림 설정을 저장했어요.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : '알림 설정을 저장하지 못했어요.',
        tone: 'danger',
      });
    } finally {
      setSavingProvider(null);
    }
  };

  const renderStatusFooter = (cfg?: NotificationProviderConfig) => {
    if (!cfg) return null;
    return (
      <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-1)' }}>
        <p className="ds-type-caption1 ds-fg-tertiary ds-tabular-nums">
          최근 발송:{' '}
          {cfg.last_sent_at ? `${formatKstTime(cfg.last_sent_at, 'full')} KST` : '기록 없음'}
        </p>
        {cfg.last_error && (
          <p className="ds-type-caption1 ds-fg-danger" role="alert">
            오류: {cfg.last_error}
          </p>
        )}
      </div>
    );
  };

  const telegramStatus = getNotificationStatusMeta(serverData?.telegram.last_status ?? 'idle');
  const slackStatus = getNotificationStatusMeta(serverData?.slack.last_status ?? 'idle');

  return (
    <div className="zr-settings-page">
      <TopBar title="메신저 알림" backTo="/settings" />

      {!isScopeReady || loading ? (
        <SkeletonStatus label="알림 설정을 불러오고 있어요">
          <div className="zr-settings-desktop-grid">
            {[0, 1].map((idx) => (
              <SkeletonCard key={idx}>
                <div className="zr-row-between">
                  <div className="zr-row">
                    <Skeleton width={36} height={36} radius="md" />
                    <Skeleton width={108} height={20} />
                  </div>
                  <Skeleton width={44} height={26} radius="full" />
                </div>
                <Skeleton height={52} radius="md" />
                <Skeleton height={52} radius="md" />
                <Skeleton height={52} radius="md" />
                <Skeleton height={48} radius="md" />
              </SkeletonCard>
            ))}
          </div>
        </SkeletonStatus>
      ) : !activeAccount ? (
        <EmptyState
          icon={<KeyRound size={24} />}
          title="선택된 거래소 계정이 없어요"
          description="거래소 계정을 먼저 연결하면 Telegram과 Slack 알림을 설정할 수 있어요."
          actionLabel="거래소 계정 연결하기"
          onAction={() => navigate('/settings/accounts/new')}
        />
      ) : errorMsg ? (
        <NavigatingError
          situation="메신저 알림 설정을 불러오지 못했어요."
          guidance="네트워크와 관리자 권한 상태를 확인한 뒤 다시 시도해 주세요."
          actionLabel="다시 불러오기"
          onAction={() => void fetchNotifications(false)}
        />
      ) : (
        <div className="zr-settings-desktop-grid" data-tour-id="notifications-grid">
          {/* Telegram Card */}
          <Card variant="elevated" data-tour-id="notifications-telegram-card">
            <div className="zr-row-between">
              <div className="zr-row">
                <span className="zr-settings-icon-box zr-settings-icon-box--brand" aria-hidden="true">
                  <Send size={18} />
                </span>
                <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                  <div className="zr-row">
                    <h2 className="zr-section-title">Telegram</h2>
                    <Badge tone={telegramStatus.tone} size="sm">
                      {telegramStatus.label}
                    </Badge>
                  </div>
                </div>
              </div>
              <Switch
                checked={telegramDraft.enabled}
                ariaLabel="Telegram 알림 활성화"
                onChange={(checked) => {
                  dirtyRef.current.telegram = true;
                  setTelegramDraft((prev) => ({ ...prev, enabled: checked }));
                  if (!checked) setTelegramChatError(undefined);
                }}
              />
            </div>

            <TextField
              label="Telegram 봇 토큰"
              type="password"
              placeholder={
                serverData?.telegram.has_token
                  ? '저장된 토큰 유지 (변경 시에만 입력)'
                  : 'BotFather에서 발급한 토큰을 입력해 주세요'
              }
              value={telegramDraft.token}
              onChange={(e) => {
                dirtyRef.current.telegram = true;
                setTelegramDraft((prev) => ({ ...prev, token: e.target.value }));
              }}
              autoComplete="new-password"
            />

            <TextField
              label="채팅 ID (Chat ID)"
              placeholder="예: -100192837465"
              value={telegramDraft.targetId}
              error={telegramChatError}
              onChange={(e) => {
                dirtyRef.current.telegram = true;
                setTelegramDraft((prev) => ({ ...prev, targetId: e.target.value }));
                if (e.target.value.trim()) setTelegramChatError(undefined);
              }}
            />

            <Select<number>
              id={telegramSelectId}
              label="정기 리포트 발송 주기"
              sheetTitle="Telegram 정기 리포트 발송 주기"
              size="md"
              className="ds-tabular-nums"
              value={telegramDraft.intervalMinutes}
              options={REPORT_INTERVAL_OPTIONS}
              onChange={(val) => {
                dirtyRef.current.telegram = true;
                setTelegramDraft((prev) => ({
                  ...prev,
                  intervalMinutes: val,
                }));
              }}
            />

            {renderStatusFooter(serverData?.telegram)}

            <Button
              variant="secondary"
              size="md"
              fullWidth
              loading={savingProvider === 'telegram'}
              onClick={() => void handleSaveProvider('telegram')}
            >
              Telegram 설정 저장
            </Button>
          </Card>

          {/* Slack Card */}
          <Card variant="elevated">
            <div className="zr-row-between">
              <div className="zr-row">
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <MessageSquare size={18} />
                </span>
                <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                  <div className="zr-row">
                    <h2 className="zr-section-title">Slack</h2>
                    <Badge tone={slackStatus.tone} size="sm">
                      {slackStatus.label}
                    </Badge>
                  </div>
                </div>
              </div>
              <Switch
                checked={slackDraft.enabled}
                ariaLabel="Slack 알림 활성화"
                onChange={(checked) => {
                  dirtyRef.current.slack = true;
                  setSlackDraft((prev) => ({ ...prev, enabled: checked }));
                }}
              />
            </div>

            <TextField
              label="Slack 봇 토큰"
              type="password"
              placeholder={
                serverData?.slack.has_token
                  ? '저장된 토큰 유지 (변경 시에만 입력)'
                  : 'Slack Bot User OAuth Token을 입력해 주세요'
              }
              value={slackDraft.token}
              onChange={(e) => {
                dirtyRef.current.slack = true;
                setSlackDraft((prev) => ({ ...prev, token: e.target.value }));
              }}
              autoComplete="new-password"
            />

            <TextField
              label="채널 ID (Channel ID)"
              placeholder="선택 입력 (예: C0123456789)"
              helperText="비워두면 봇이 초대된 채널을 자동으로 탐색해요."
              value={slackDraft.targetId}
              onChange={(e) => {
                dirtyRef.current.slack = true;
                setSlackDraft((prev) => ({ ...prev, targetId: e.target.value }));
              }}
            />

            <Select<number>
              id={slackSelectId}
              label="정기 리포트 발송 주기"
              sheetTitle="Slack 정기 리포트 발송 주기"
              size="md"
              className="ds-tabular-nums"
              value={slackDraft.intervalMinutes}
              options={REPORT_INTERVAL_OPTIONS}
              onChange={(val) => {
                dirtyRef.current.slack = true;
                setSlackDraft((prev) => ({
                  ...prev,
                  intervalMinutes: val,
                }));
              }}
            />

            {renderStatusFooter(serverData?.slack)}

            <Button
              variant="secondary"
              size="md"
              fullWidth
              loading={savingProvider === 'slack'}
              onClick={() => void handleSaveProvider('slack')}
            >
              Slack 설정 저장
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
