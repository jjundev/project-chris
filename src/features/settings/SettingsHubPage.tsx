import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Check,
  ChevronDown,
  Compass,
  KeyRound,
  LogOut,
  MessageSquareText,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  User,
  Volume2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ListRow,
  Switch,
  ZoneRecoveryIcon,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { formatExchangeLabel, useScope } from '@/core/scope/ScopeContext';
import { useTheme, type ThemeMode } from '@/app/ThemeProvider';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';
import { triggerFeedback, unlockFeedbackAudio } from '@/core/feedback/feedback';
import {
  DEEP_SCREEN_CHAPTER_GROUPS,
  isChapterAccessibleForRole,
  readHelperTourState,
  resetDeepScreenGuidesInState,
  TUTORIAL_CHAPTERS,
  useOptionalHelperTour,
  writeHelperTourState,
  type TutorialChapterId,
} from '@/features/helper-tour';
import './settings.css';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Monitor }> = [
  { value: 'system', label: '시스템', icon: Monitor },
  { value: 'light', label: '라이트', icon: Sun },
  { value: 'dark', label: '다크', icon: Moon },
];

export function SettingsHubPage() {
  const navigate = useNavigate();
  const { session, isAdmin, isLocal, logout } = useAuth();
  const { exchange, mode, activeAccount, openScopeSheet } = useScope();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const { prefs, prefersReducedMotion, hapticsSupported, setPreference } = useUserPreferences();
  const helperTour = useOptionalHelperTour();
  const [standaloneTourState, setStandaloneTourState] = useState(readHelperTourState);
  const [deepGuidesOpen, setDeepGuidesOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const tourState = helperTour ? helperTour.storageState : standaloneTourState;

  const handleStartTourChapter = (chapter: TutorialChapterId, skipWelcome = true) => {
    triggerFeedback('tap');
    if (helperTour) {
      helperTour.startChapter(chapter, { navigateToEntry: true, skipWelcome });
    } else {
      navigate(TUTORIAL_CHAPTERS[chapter].entryRoute);
    }
  };

  const handleToggleScreenGuides = (enabled: boolean) => {
    triggerFeedback('tap');
    if (helperTour) {
      helperTour.setScreenGuidesEnabled(enabled);
    } else {
      setStandaloneTourState((prev) =>
        writeHelperTourState({ ...prev, screenGuidesEnabled: enabled }),
      );
    }
  };

  const handleResetDeepGuides = () => {
    triggerFeedback('confirm');
    if (helperTour) {
      helperTour.resetDeepScreenGuides();
    } else {
      setStandaloneTourState((prev) =>
        writeHelperTourState(resetDeepScreenGuidesInState(prev)),
      );
    }
  };

  const role = session?.role ?? null;
  const visibleDeepGroups = DEEP_SCREEN_CHAPTER_GROUPS.map((group) => ({
    ...group,
    chapters: group.chapters.filter((id) => isChapterAccessibleForRole(id, role)),
  })).filter((group) => group.chapters.length > 0);
  const completedDeepCount = visibleDeepGroups.reduce(
    (sum, group) =>
      sum + group.chapters.filter((id) => Boolean(tourState.completedChapters[id])).length,
    0,
  );
  const totalDeepCount = visibleDeepGroups.reduce((sum, group) => sum + group.chapters.length, 0);

  const handleThemeChange = (next: ThemeMode) => {
    setThemeMode(next);
    triggerFeedback('tap');
  };

  const handleSoundToggle = (checked: boolean) => {
    setPreference('soundEnabled', checked);
    if (checked) {
      unlockFeedbackAudio();
      triggerFeedback('confirm', { forceSound: true });
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="zr-settings-page">
      <div className="zr-settings-header">
        <h1 className="ds-type-t2">관리</h1>
      </div>

      <div className="zr-settings-desktop-grid">
        {/* 1. Current Scope Summary Card */}
        <Card variant="elevated" className="zr-settings-card--scope">
          <div className="zr-row-between">
            <div className="zr-row">
              <Badge tone="brand" size="md">
                {formatExchangeLabel(exchange)}
              </Badge>
              <Badge tone={mode === 'live' ? 'danger' : 'neutral'} size="md">
                {mode === 'live' ? '실전 LIVE' : '모의 DEMO'}
              </Badge>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeftRight size={15} aria-hidden="true" />}
              onClick={openScopeSheet}
            >
              계정 전환
            </Button>
          </div>

          <div className="zr-stack-sm">
            <p className="ds-type-t4">
              {activeAccount ? activeAccount.label : '연결된 계정이 없어요'}
            </p>
            <p className="ds-type-caption1 ds-fg-secondary">
              {activeAccount ? (
                <span className="zr-kv-inline">
                  <span className="ds-fg-tertiary">{activeAccount.alias ? '별칭' : 'ID'}</span>
                  <span className="ds-mono">{activeAccount.alias ?? activeAccount.id}</span>
                </span>
              ) : (
                '계정 전환에서 다른 거래소나 모드를 선택해 보세요.'
              )}
            </p>
          </div>
        </Card>

        {/* 2. Main Settings Navigation */}
        <Card
          variant="elevated"
          className="zr-settings-menu-card zr-settings-card--menu"
          data-tour-id="settings-menu-card"
        >
          <ListRow
            left={
              <span className="zr-settings-icon-box zr-settings-icon-box--brand" aria-hidden="true">
                <ZoneRecoveryIcon size={18} />
              </span>
            }
            title="자본·전략 배분"
            subtitle={
              isAdmin
                ? '현재 자본/유닛 설정 보기 또는 편집'
                : '적용 중인 자본과 종목별 전략 배분을 확인해요'
            }
            showChevron
            onClick={() => navigate('/settings/strategy')}
          />

          <ListRow
            left={
              <span className="zr-settings-icon-box" aria-hidden="true">
                <KeyRound size={18} />
              </span>
            }
            title="거래소 계정 관리"
            subtitle={
              isAdmin
                ? '연결된 계정 목록 확인 및 추가'
                : '연결된 거래소 계정 목록을 확인해요'
            }
            showChevron
            onClick={() => navigate('/settings/accounts')}
          />

          {isAdmin && (
            <ListRow
              left={
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <Bell size={18} />
                </span>
              }
              title="메신저 알림"
              subtitle="Telegram, Slack 연동"
              showChevron
              onClick={() => navigate('/settings/notifications')}
            />
          )}
        </Card>

        {/* 3. Unified Display & Sensory Preferences Card (Theme + local device prefs, Guest + Admin) */}
        <Card
          variant="elevated"
          className="zr-settings-card--prefs"
          data-tour-id="settings-prefs-card"
        >
          <div className="zr-stack-sm">
            <h2 className="zr-section-title">화면·반응 설정</h2>
            <p className="ds-type-caption1 ds-fg-secondary">
              이 기기에만 저장되며 로그아웃해도 유지돼요.
            </p>
          </div>

          <div className="zr-pref-theme-block">
            <div className="zr-row-between">
              <span className="zr-pref-row-title">화면 테마</span>
              <span className="ds-type-caption2 ds-fg-tertiary">기본값: 다크</span>
            </div>
            <div className="zr-segmented" role="group" aria-label="화면 테마 선택">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  className="zr-segmented-btn"
                  aria-pressed={themeMode === value}
                  onClick={() => handleThemeChange(value)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="zr-pref-list">
            <div className="zr-pref-row">
              <div className="zr-pref-row-left">
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <MessageSquareText size={18} />
                </span>
                <div className="zr-pref-row-copy">
                  <span className="zr-pref-row-title">차트 클릭 헬퍼 말풍선</span>
                  <span className="zr-pref-row-desc">
                    캔들·피벗을 누르면 상세 수치를 말풍선으로 보여줘요.
                  </span>
                </div>
              </div>
              <Switch
                checked={prefs.chartHelperEnabled}
                ariaLabel="차트 클릭 헬퍼 말풍선"
                onChange={(next) => {
                  setPreference('chartHelperEnabled', next);
                  triggerFeedback('tap');
                }}
              />
            </div>

            <div className="zr-pref-row">
              <div className="zr-pref-row-left">
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <Activity size={18} />
                </span>
                <div className="zr-pref-row-copy">
                  <span className="zr-pref-row-title">실시간 숫자 모션</span>
                  <span className="zr-pref-row-desc">
                    대표 손익·가격 롤링과 목록 등락 플래시를 켜요.
                  </span>
                  {prefersReducedMotion && (
                    <span className="zr-pref-row-hint">
                      기기의 동작 줄이기 설정이 켜져 있어 현재 모션이 비활성화돼 있어요.
                    </span>
                  )}
                </div>
              </div>
              <Switch
                checked={prefs.liveNumberMotionEnabled}
                ariaLabel="실시간 숫자 모션"
                onChange={(next) => {
                  setPreference('liveNumberMotionEnabled', next);
                  triggerFeedback('tap');
                }}
              />
            </div>

            <div className="zr-pref-row">
              <div className="zr-pref-row-left">
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <Volume2 size={18} />
                </span>
                <div className="zr-pref-row-copy">
                  <span className="zr-pref-row-title">효과음</span>
                  <span className="zr-pref-row-desc">
                    봇 제어·오류·주요 조작에 부드러운 알림음을 울려요.
                  </span>
                </div>
              </div>
              <Switch
                checked={prefs.soundEnabled}
                ariaLabel="효과음"
                onChange={handleSoundToggle}
              />
            </div>

            <div className="zr-pref-row">
              <div className="zr-pref-row-left">
                <span className="zr-settings-icon-box" aria-hidden="true">
                  <Smartphone size={18} />
                </span>
                <div className="zr-pref-row-copy">
                  <span className="zr-pref-row-title">진동 (모바일)</span>
                  <span className="zr-pref-row-desc">
                    {hapticsSupported
                      ? '지원 기기에서 조작·경고에 맞춰 짧은 진동을 울려요.'
                      : '현재 기기에서는 진동을 지원하지 않아요. 긴급·오류 알림은 화면 강조로 대신해요.'}
                  </span>
                </div>
              </div>
              <Switch
                checked={prefs.hapticsEnabled}
                ariaLabel="진동 (모바일)"
                onChange={(next) => {
                  setPreference('hapticsEnabled', next);
                  if (next) triggerFeedback('tap');
                }}
              />
            </div>
          </div>
        </Card>

        {/* 4. Helper Mode (App Tutorial) Card */}
        <Card
          variant="elevated"
          className="zr-settings-card--helper"
          data-tour-id="settings-helper-card"
        >
          <div className="zr-row-between">
            <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
              <div className="zr-row">
                <span className="zr-settings-icon-box zr-settings-icon-box--brand" aria-hidden="true">
                  <Sparkles size={18} />
                </span>
                <h2 className="zr-section-title">헬퍼 모드 (앱 튜토리얼)</h2>
              </div>
              <p className="ds-type-caption1 ds-fg-secondary">
                처음 사용자를 위한 화면·지표 가이드예요. 언제든 다시 시작할 수 있어요.
              </p>
            </div>
          </div>

          <div className="zr-helper-card-actions">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<RotateCcw size={15} aria-hidden="true" />}
              onClick={() => handleStartTourChapter('core', true)}
            >
              핵심 투어 다시 시작
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={completedDeepCount === 0}
              onClick={handleResetDeepGuides}
            >
              세부 가이드 기록 초기화
            </Button>
          </div>

          <div className="zr-helper-groups">
            <button
              type="button"
              className="zr-helper-accordion-trigger"
              aria-expanded={deepGuidesOpen}
              onClick={() => {
                setDeepGuidesOpen((prev) => !prev);
                triggerFeedback('tap');
              }}
            >
              <span>화면별 심화 가이드 다시 보기</span>
              <span className="zr-helper-accordion-meta ds-type-caption2 ds-tabular-nums">
                <span>
                  {completedDeepCount} / {totalDeepCount} 완료
                </span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={
                    deepGuidesOpen
                      ? 'zr-helper-accordion-chevron zr-helper-accordion-chevron--open'
                      : 'zr-helper-accordion-chevron'
                  }
                />
              </span>
            </button>

            {deepGuidesOpen &&
              visibleDeepGroups.map((group) => (
                <div key={group.id} className="zr-helper-group">
                  <span className="zr-helper-group-label ds-type-caption2 ds-fg-tertiary">
                    {group.label}
                  </span>
                  <div className="zr-helper-chapter-grid">
                    {group.chapters.map((chapterId) => {
                      const meta = TUTORIAL_CHAPTERS[chapterId];
                      const completed = Boolean(tourState.completedChapters[chapterId]);
                      return (
                        <button
                          key={chapterId}
                          type="button"
                          className="zr-helper-chapter-chip"
                          onClick={() => handleStartTourChapter(chapterId, false)}
                        >
                          <Compass size={14} aria-hidden="true" />
                          <span>{meta.shortLabel}</span>
                          {completed && (
                            <span className="zr-helper-chapter-done" aria-label="완료됨">
                              <Check size={14} aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>

          <div className="zr-pref-list">
            <div className="zr-pref-row">
              <div className="zr-pref-row-left">
                <div className="zr-pref-row-copy">
                  <span className="zr-pref-row-title">심화 화면 첫 방문 가이드</span>
                  <span className="zr-pref-row-desc">
                    세부 화면에 처음 들어갈 때 지표·사용법 미니 가이드를 자동으로 띄워요.
                  </span>
                </div>
              </div>
              <Switch
                checked={tourState.screenGuidesEnabled}
                ariaLabel="심화 화면 첫 방문 가이드"
                onChange={handleToggleScreenGuides}
              />
            </div>
          </div>
        </Card>

        {/* 5. Session & Logout Card */}
        <Card variant="elevated" className="zr-settings-card--session">
          <div className="zr-row-between">
            <div className="zr-row">
              <span className="zr-settings-icon-box" aria-hidden="true">
                {isAdmin ? <ShieldCheck size={18} /> : <User size={18} />}
              </span>
              <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                <div className="zr-row">
                  <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                    {session?.username ?? '사용자'}
                  </span>
                  <Badge tone={isAdmin ? 'brand' : 'neutral'} size="sm">
                    {isAdmin ? '관리자' : '게스트'}
                  </Badge>
                </div>
                <p className="ds-type-caption1 ds-fg-tertiary">
                  {isLocal
                    ? '로컬 자동 인증으로 접속 중이에요'
                    : isAdmin
                      ? '모든 설정과 봇 제어를 사용할 수 있어요'
                      : '계좌 현황을 안전하게 조회할 수 있어요'}
                </p>
              </div>
            </div>

            {!isLocal && (
              <Button
                variant="secondary"
                size="sm"
                loading={loggingOut}
                leftIcon={<LogOut size={15} aria-hidden="true" />}
                onClick={handleLogout}
              >
                로그아웃
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
