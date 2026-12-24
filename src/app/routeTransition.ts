export type RouteNavAction = 'POP' | 'PUSH' | 'REPLACE';

export type RouteTransitionKind =
  | 'fade'
  | 'tab-left'
  | 'tab-right'
  | 'push'
  | 'pop'
  | 'modal-up'
  | 'modal-dismiss'
  | 'rise';

export interface RouteMeta {
  depth: 0 | 1 | 2;
  tabIndex: number | null;
  isModalFlow: boolean;
}

const ROOT_TAB_INDEX: Record<string, number> = {
  '/home': 0,
  '/markets': 1,
  '/activity': 2,
  '/settings': 3,
};

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function getRouteMeta(pathname: string): RouteMeta {
  const path = normalizePathname(pathname);

  if (path in ROOT_TAB_INDEX) {
    return {
      depth: 0,
      tabIndex: ROOT_TAB_INDEX[path],
      isModalFlow: false,
    };
  }

  if (path === '/settings/accounts/new') {
    return {
      depth: 2,
      tabIndex: null,
      isModalFlow: true,
    };
  }

  if (path === '/inflection') {
    return {
      depth: 1,
      tabIndex: null,
      isModalFlow: false,
    };
  }

  const segments = path.split('/').filter(Boolean);
  if (segments.length >= 3) {
    return {
      depth: 2,
      tabIndex: null,
      isModalFlow: false,
    };
  }

  return {
    depth: 1,
    tabIndex: null,
    isModalFlow: false,
  };
}

export function resolveRouteTransition(
  prevPathname: string | null,
  nextPathname: string,
  navType: RouteNavAction | `${RouteNavAction}`,
): RouteTransitionKind {
  if (!prevPathname) return 'fade';

  const prevPath = normalizePathname(prevPathname);
  const nextPath = normalizePathname(nextPathname);
  if (prevPath === nextPath) return 'fade';

  const prev = getRouteMeta(prevPath);
  const next = getRouteMeta(nextPath);

  if (next.isModalFlow) return 'modal-up';
  if (prev.isModalFlow) return 'modal-dismiss';

  if (
    prev.depth === 0 &&
    next.depth === 0 &&
    prev.tabIndex !== null &&
    next.tabIndex !== null
  ) {
    return next.tabIndex > prev.tabIndex ? 'tab-left' : 'tab-right';
  }

  if (next.depth > prev.depth) return 'push';
  if (next.depth < prev.depth) return 'pop';
  if (navType === 'POP') return 'pop';

  return 'rise';
}
