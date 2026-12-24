import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import {
  resolveRouteTransition,
  type RouteTransitionKind,
} from '@/app/routeTransition';
import { isPullToRefreshEnabledPath } from '@/app/pullToRefresh';
import { usePullToRefresh } from '@/app/usePullToRefresh';
import { OverlayScrollbar } from '@/app/OverlayScrollbar';
import {
  Activity,
  ChevronDown,
  HelpCircle,
  Home,
  LineChart,
  LogOut,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { isUsingMockTransport } from '@/core/network/httpClient';
import {
  getLiveConnectionConfig,
  LIVE_SCHEMA_WARNING_EVENT,
  type LiveSchemaWarningDetail,
} from '@/core/network/livePolicy';
import { formatExchangeLabel, useScope } from '@/core/scope/ScopeContext';
import { ScopeSheet } from '@/core/scope/ScopeSheet';
import { useKstClock, useMarks } from '@/core/realtime/MarksContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import {
  HelperTourOverlay,
  HelperTourProvider,
  resolveRootTabChapterForPath,
  useOptionalHelperTour,
} from '@/features/helper-tour';

const ROOT_TABS = [
  { to: '/home', label: '홈', icon: Home, tourId: 'nav-home' },
  { to: '/markets', label: '종목', icon: LineChart, tourId: 'nav-markets' },
  { to: '/activity', label: '기록', icon: Activity, tourId: 'nav-activity' },
  { to: '/settings', label: '관리', icon: Settings, tourId: 'nav-settings' },
] as const;

const ROOT_TAB_PATHS = new Set<string>(ROOT_TABS.map((t) => t.to));

function RootTabHelpButton({ pathname }: { pathname: string }) {
  const helperTour = useOptionalHelperTour();
  const chapter = resolveRootTabChapterForPath(pathname);
  if (!helperTour || !chapter || !helperTour.canStartChapter(chapter)) return null;

  const isUnseen = !helperTour.storageState.completedChapters[chapter];

  return (
    <button
      type="button"
      className={`ds-topbar-help ${isUnseen ? 'ds-topbar-help--unseen' : ''}`.trim()}
      data-help-unseen={isUnseen ? 'true' : 'false'}
      aria-label="이 화면 가이드 보기"
      title="이 화면 가이드 보기"
      onClick={() => {
        triggerFeedback('tap');
        helperTour.startChapter(chapter);
      }}
    >
      <HelpCircle size={19} aria-hidden="true" />
    </button>
  );
}

export function AppShell() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const { isAdmin, isGuest, isLocal, logout } = useAuth();
  const { exchange, mode, activeAccount, openScopeSheet, refreshAccounts } = useScope();
  const { refreshMarks } = useMarks();
  const kstClock = useKstClock();
  const [schemaWarning, setSchemaWarning] = useState<LiveSchemaWarningDetail | null>(null);
  const [refreshEpoch, setRefreshEpoch] = useState(0);
  const [routeTransition, setRouteTransition] = useState<{
    pathname: string;
    kind: RouteTransitionKind;
  }>(() => ({
    pathname: location.pathname,
    kind: 'fade',
  }));

  if (routeTransition.pathname !== location.pathname) {
    setRouteTransition({
      pathname: location.pathname,
      kind: resolveRouteTransition(
        routeTransition.pathname,
        location.pathname,
        navigationType,
      ),
    });
  }

  const ptrEnabled = isPullToRefreshEnabledPath(location.pathname);

  const handlePullRefresh = useCallback(async () => {
    setRouteTransition((prev) => ({ pathname: prev.pathname, kind: 'fade' }));
    setRefreshEpoch((prev) => prev + 1);
    await Promise.allSettled([refreshAccounts(), refreshMarks()]);
  }, [refreshAccounts, refreshMarks]);

  const {
    phase: ptrPhase,
    pullDistance: ptrPullDistance,
    progress: ptrProgress,
  } = usePullToRefresh({
    enabled: ptrEnabled,
    onRefresh: handlePullRefresh,
  });

  useEffect(() => {
    if (!ptrEnabled || typeof document === 'undefined') return;
    const prevOverscrollY = document.documentElement.style.overscrollBehaviorY;
    document.documentElement.style.overscrollBehaviorY = 'contain';
    return () => {
      document.documentElement.style.overscrollBehaviorY = prevOverscrollY;
    };
  }, [ptrEnabled]);

  const isRootTab = ROOT_TAB_PATHS.has(location.pathname);
  const activeRootTabIndex = Math.max(
    0,
    ROOT_TABS.findIndex((tab) => tab.to === location.pathname),
  );
  const isLive = mode === 'live';
  const liveConnected = !isUsingMockTransport();
  const liveConfig = getLiveConnectionConfig();

  useEffect(() => {
    const onSchemaWarning = (event: Event) => {
      const detail = (event as CustomEvent<LiveSchemaWarningDetail>).detail;
      if (detail) {
        setSchemaWarning(detail);
      }
    };
    window.addEventListener(LIVE_SCHEMA_WARNING_EVENT, onSchemaWarning);
    return () => window.removeEventListener(LIVE_SCHEMA_WARNING_EVENT, onSchemaWarning);
  }, []);

  const exchangeLabel = formatExchangeLabel(exchange);
  const modeLabel = mode.toUpperCase();
  const accountDisplayLabel = activeAccount ? activeAccount.label : '계좌 선택';
  const scopeLabel = `${exchangeLabel} ${modeLabel} ${accountDisplayLabel}`;

  return (
    <HelperTourProvider>
    <div className="zr-shell">
      <header
        className={`zr-shell-header ${!isRootTab ? 'zr-shell-header--sub' : ''}`.trim()}
      >
        <div className="zr-shell-header-inner">
          <button
            type="button"
            data-tour-id="scope-pill"
            className={`zr-scope-pill ${isLive ? 'zr-scope-pill--live' : ''}`.trim()}
            onClick={() => {
              triggerFeedback('tap');
              openScopeSheet();
            }}
            aria-label={`현재 계좌 범위: ${scopeLabel}. 눌러서 계좌 변경`}
          >
            {isLive && <span className="zr-live-dot" aria-hidden="true" />}
            <span className="zr-scope-pill-text">
              <span className="zr-scope-pill-exchange">{exchangeLabel}</span>
              <span className="zr-scope-pill-mode">{modeLabel}</span>
              <span className="zr-scope-pill-account">{accountDisplayLabel}</span>
            </span>
            <ChevronDown size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          </button>

          <nav className="zr-shell-nav-desktop" aria-label="주요 메뉴">
            {ROOT_TABS.map(({ to, label, icon: Icon, tourId }) => (
              <NavLink
                key={to}
                to={to}
                data-tour-id={tourId}
                onClick={() => triggerFeedback('tap')}
                className={({ isActive }) =>
                  `zr-shell-nav-link ${
                    isActive || (to === '/markets' && location.pathname === '/inflection')
                      ? 'zr-shell-nav-link--active'
                      : ''
                  }`.trim()
                }
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="zr-row" style={{ flexShrink: 0 }}>
            <span
              className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums"
              style={{ display: 'none' }}
              data-kst-clock
            >
              {kstClock} KST
            </span>
            {liveConnected && (
              <Badge
                tone={
                  !liveConfig.writesEnabled
                    ? 'warning'
                    : liveConfig.liveTradingWritesEnabled
                      ? 'brand'
                      : 'neutral'
                }
              >
                {!liveConfig.writesEnabled
                  ? '실서버 (조회전용)'
                  : liveConfig.liveTradingWritesEnabled
                    ? '실서버'
                    : '실서버 (DEMO 쓰기)'}
              </Badge>
            )}
            <Badge tone={isAdmin ? 'brand' : 'neutral'}>
              {isAdmin ? '관리자' : isGuest ? '조회 전용' : '세션'}
            </Badge>
            {isRootTab && <RootTabHelpButton pathname={location.pathname} />}
            {!isLocal && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="로그아웃"
                onClick={() => void logout()}
              >
                <LogOut size={18} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </header>

      <main
        className={[
          'zr-shell-main',
          'zr-shell-main--wide',
          isRootTab ? 'zr-shell-main--with-bottom-nav' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-ptr-enabled={ptrEnabled ? 'true' : 'false'}
        data-ptr-phase={ptrPhase}
      >
        {ptrEnabled && (
          <div
            className={`zr-ptr-indicator ${ptrPhase !== 'idle' ? 'zr-ptr-indicator--visible' : ''} ${
              ptrPhase === 'ready' || ptrPhase === 'refreshing'
                ? 'zr-ptr-indicator--active'
                : ''
            }`.trim()}
            style={
              ptrPhase !== 'idle'
                ? {
                    opacity: ptrPhase === 'refreshing' ? 1 : Math.min(1, ptrProgress * 1.25),
                    transform: `translate3d(-50%, ${Math.max(0, ptrPullDistance - 44)}px, 0)`,
                  }
                : undefined
            }
            role="status"
            aria-live="polite"
            aria-hidden={ptrPhase === 'idle'}
          >
            <div className="zr-ptr-pill">
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={`zr-ptr-icon ${
                  ptrPhase === 'refreshing' ? 'zr-ptr-icon--spinning' : ''
                }`.trim()}
                style={
                  ptrPhase === 'pulling' || ptrPhase === 'ready'
                    ? { transform: `rotate(${Math.round(ptrProgress * 180)}deg)` }
                    : undefined
                }
              />
              <span className="ds-type-caption1">
                {ptrPhase === 'refreshing'
                  ? '새로고침 중...'
                  : ptrPhase === 'ready'
                    ? '놓으면 새로고침'
                    : '당겨서 새로고침'}
              </span>
            </div>
          </div>
        )}
        <div
          className={`zr-ptr-content ${
            ptrPhase === 'idle' || ptrPhase === 'refreshing' ? 'zr-ptr-content--settling' : ''
          }`.trim()}
          style={
            ptrPullDistance > 0
              ? { transform: `translate3d(0, ${ptrPullDistance}px, 0)` }
              : undefined
          }
        >
          {schemaWarning && (
            <div style={{ marginBottom: 'var(--ds-space-3)' }} role="status" aria-live="polite">
              <Card variant="subtle" padding="compact">
                <div className="zr-row-between">
                  <p className="ds-type-caption1 ds-fg-secondary">
                    일부 항목을 원본 응답 형식으로 확인하지 못했어요. 화면은 안전한 기본값으로 표시 중이에요.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSchemaWarning(null)}
                  >
                    닫기
                  </Button>
                </div>
              </Card>
            </div>
          )}
          <div
            key={`${location.pathname}:${refreshEpoch}`}
            className={`zr-route-stage zr-route-stage--${routeTransition.kind}`}
            data-route-transition={routeTransition.kind}
            data-refresh-epoch={refreshEpoch}
          >
            <Outlet />
          </div>
        </div>
      </main>

      {isRootTab && (
        <nav className="zr-bottom-nav" aria-label="하단 내비게이션">
          <div className="zr-bottom-nav-scrim" aria-hidden="true" />
          <div className="zr-bottom-nav-dock">
            <div
              className="zr-bottom-nav-list"
              data-active-index={activeRootTabIndex}
              style={
                {
                  '--zr-nav-active-index': activeRootTabIndex,
                } as CSSProperties
              }
            >
              <span className="zr-bottom-nav-indicator" aria-hidden="true" />
              {ROOT_TABS.map(({ to, label, icon: Icon, tourId }) => (
                <NavLink
                  key={to}
                  to={to}
                  data-tour-id={tourId}
                  onClick={(event) => {
                    triggerFeedback('tap');
                    if (
                      location.pathname === to &&
                      typeof window !== 'undefined' &&
                      window.scrollY > 0
                    ) {
                      event.preventDefault();
                      const reducedMotion =
                        typeof window.matchMedia === 'function' &&
                        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                      window.scrollTo({
                        top: 0,
                        behavior: reducedMotion ? 'auto' : 'smooth',
                      });
                    }
                  }}
                  className="zr-bottom-nav-item"
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </nav>
      )}

      <OverlayScrollbar />
      <ScopeSheet />
      <HelperTourOverlay />
    </div>
    </HelperTourProvider>
  );
}
