export const PTR_DEADZONE_PX = 10;
export const PTR_THRESHOLD_PX = 72;
export const PTR_MAX_PULL_PX = 96;
export const PTR_REFRESHING_HOLD_PX = 48;
export const PTR_MIN_REFRESH_MS = 450;
export const PTR_MAX_REFRESH_MS = 5_000;

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * Pull-to-refresh is enabled on all authenticated AppShell screens except
 * the 관리 tab (`/settings`) and its sub-routes (`/settings/*`).
 */
export function isPullToRefreshEnabledPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (path === '/settings' || path.startsWith('/settings/')) {
    return false;
  }
  return true;
}

/**
 * Rubber-band damping curve: maps raw downward finger drag (px) to visual pull distance (px).
 * Monotonic, starts at 0, asymptotically approaches `maxPullPx`.
 */
export function computePullDistance(
  rawDeltaY: number,
  maxPullPx: number = PTR_MAX_PULL_PX,
): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0 || maxPullPx <= 0) {
    return 0;
  }
  return Math.round(maxPullPx * (1 - Math.exp(-rawDeltaY / 160)));
}
