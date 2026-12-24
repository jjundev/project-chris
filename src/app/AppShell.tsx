import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  Home,
  LineChart,
  LogOut,
  Settings,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { formatExchangeLabel, useScope } from '@/core/scope/ScopeContext';
import { ScopeSheet } from '@/core/scope/ScopeSheet';
import { useKstClock } from '@/core/realtime/MarksContext';

const ROOT_TABS = [
  { to: '/home', label: '홈', icon: Home },
  { to: '/markets', label: '종목', icon: LineChart },
  { to: '/activity', label: '기록', icon: Activity },
  { to: '/settings', label: '관리', icon: Settings },
] as const;

const ROOT_TAB_PATHS = new Set<string>(ROOT_TABS.map((t) => t.to));

function isWideRoute(pathname: string): boolean {
  if (pathname === '/inflection') return true;
  if (pathname.startsWith('/markets/')) return true;
  if (pathname.startsWith('/activity/')) return true;
  if (pathname === '/markets') return true;
  return false;
}

export function AppShell() {
  const location = useLocation();
  const { isAdmin, isGuest, isLocal, logout } = useAuth();
  const { exchange, mode, activeAccount, openScopeSheet } = useScope();
  const kstClock = useKstClock();

  const isRootTab = ROOT_TAB_PATHS.has(location.pathname);
  const wide = isWideRoute(location.pathname);
  const isLive = mode === 'live';

  const scopeLabel = activeAccount
    ? `${formatExchangeLabel(exchange)} · ${mode.toUpperCase()} · ${activeAccount.label}`
    : `${formatExchangeLabel(exchange)} · ${mode.toUpperCase()} · 계좌 선택`;

  return (
    <div className="zr-shell">
      <header
        className={`zr-shell-header ${!isRootTab ? 'zr-shell-header--sub' : ''}`.trim()}
      >
        <div className="zr-shell-header-inner">
          <button
            type="button"
            className={`zr-scope-pill ${isLive ? 'zr-scope-pill--live' : ''}`.trim()}
            onClick={openScopeSheet}
            aria-label={`현재 계좌 범위: ${scopeLabel}. 눌러서 계좌 변경`}
          >
            {isLive && <span className="zr-live-dot" aria-hidden="true" />}
            <span className="zr-scope-pill-text">{scopeLabel}</span>
            <ChevronDown size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          </button>

          <nav className="zr-shell-nav-desktop" aria-label="주요 메뉴">
            {ROOT_TABS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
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
            <Badge tone={isAdmin ? 'brand' : 'neutral'}>
              {isAdmin ? '관리자' : isGuest ? '조회 전용' : '세션'}
            </Badge>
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
          wide ? 'zr-shell-main--wide' : 'zr-shell-main--narrow',
          isRootTab ? 'zr-shell-main--with-bottom-nav' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Outlet />
      </main>

      {isRootTab && (
        <nav className="zr-bottom-nav" aria-label="하단 내비게이션">
          <div className="zr-bottom-nav-list">
            {ROOT_TABS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className="zr-bottom-nav-item"
              >
                <Icon size={22} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}

      <ScopeSheet />
    </div>
  );
}
