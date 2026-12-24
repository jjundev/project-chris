export type HistoryNavAction = 'POP' | 'PUSH' | 'REPLACE';

export interface HistoryStackEntry {
  key: string;
  pathname: string;
  search: string;
}

export interface HistoryStackState {
  entries: HistoryStackEntry[];
  cursor: number;
}

export const MAX_HISTORY_ENTRIES = 50;

const AUTH_GATE_PATHS = new Set<string>(['/', '/admin']);

export function normalizeHistoryPathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function isAuthGatePath(pathname: string): boolean {
  return AUTH_GATE_PATHS.has(normalizeHistoryPathname(pathname));
}

function clampHistoryState(entries: HistoryStackEntry[], cursor: number): HistoryStackState {
  if (entries.length <= MAX_HISTORY_ENTRIES) {
    return { entries, cursor };
  }
  const overflow = entries.length - MAX_HISTORY_ENTRIES;
  return {
    entries: entries.slice(overflow),
    cursor: Math.max(0, cursor - overflow),
  };
}

export function isValidHistoryStackState(value: unknown): value is HistoryStackState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<HistoryStackState>;
  if (!Array.isArray(candidate.entries) || typeof candidate.cursor !== 'number') {
    return false;
  }
  if (
    !Number.isInteger(candidate.cursor) ||
    candidate.cursor < 0 ||
    (candidate.entries.length > 0 && candidate.cursor >= candidate.entries.length)
  ) {
    return false;
  }
  return candidate.entries.every(
    (entry) =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof entry.key === 'string' &&
      typeof entry.pathname === 'string' &&
      typeof entry.search === 'string',
  );
}

export function updateHistoryStack(
  prev: HistoryStackState | null,
  next: HistoryStackEntry,
  navType: HistoryNavAction | `${HistoryNavAction}`,
): HistoryStackState {
  if (!prev || prev.entries.length === 0) {
    return { entries: [next], cursor: 0 };
  }

  const safeCursor = Math.min(Math.max(0, prev.cursor), prev.entries.length - 1);
  const current = prev.entries[safeCursor];

  if (navType === 'PUSH') {
    if (
      current &&
      current.key === next.key &&
      normalizeHistoryPathname(current.pathname) === normalizeHistoryPathname(next.pathname) &&
      current.search === next.search
    ) {
      return prev;
    }
    const nextEntries = [...prev.entries.slice(0, safeCursor + 1), next];
    return clampHistoryState(nextEntries, nextEntries.length - 1);
  }

  if (navType === 'REPLACE') {
    const nextEntries = prev.entries.slice();
    nextEntries[safeCursor] = next;
    return { entries: nextEntries, cursor: safeCursor };
  }

  // POP: locate matching key & pathname in tracked stack
  const normalizedNextPath = normalizeHistoryPathname(next.pathname);
  const foundIdx = prev.entries.findIndex(
    (entry) =>
      entry.key === next.key && normalizeHistoryPathname(entry.pathname) === normalizedNextPath,
  );

  if (foundIdx >= 0) {
    const nextEntries = prev.entries.slice();
    nextEntries[foundIdx] = next;
    return { entries: nextEntries, cursor: foundIdx };
  }

  // Unknown key (e.g. cloned tab, external origin hop, or fresh session): re-anchor safely
  return { entries: [next], cursor: 0 };
}

/**
 * Returns the negative history delta (e.g. -1, -2) to reach the nearest valid
 * previous route, skipping auth gates ('/', '/admin') and consecutive duplicate
 * pathnames. Returns null when no valid in-app previous entry exists.
 */
export function resolveBackDelta(
  state: HistoryStackState,
  currentPathname: string,
): number | null {
  if (state.entries.length === 0 || state.cursor <= 0) {
    return null;
  }

  const normalizedCurrent = normalizeHistoryPathname(currentPathname);
  const startIdx = Math.min(state.cursor - 1, state.entries.length - 1);

  for (let i = startIdx; i >= 0; i -= 1) {
    const entryPath = normalizeHistoryPathname(state.entries[i].pathname);
    if (AUTH_GATE_PATHS.has(entryPath)) continue;
    if (entryPath === normalizedCurrent) continue;
    return i - state.cursor;
  }

  return null;
}

/**
 * Peeks the normalized pathname of the target route that resolveBackDelta would
 * return to, or null if no valid previous route exists.
 */
export function peekPreviousPathname(state: HistoryStackState): string | null {
  if (state.entries.length === 0 || state.cursor <= 0) {
    return null;
  }
  const safeCursor = Math.min(state.cursor, state.entries.length - 1);
  const currentPathname = state.entries[safeCursor].pathname;
  const delta = resolveBackDelta(state, currentPathname);
  if (delta === null) return null;
  const target = state.entries[safeCursor + delta];
  return target ? normalizeHistoryPathname(target.pathname) : null;
}
