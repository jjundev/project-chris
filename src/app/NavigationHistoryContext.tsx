import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { SESSION_STORAGE_KEYS } from '@/core/storage/storageKeys';
import {
  isValidHistoryStackState,
  peekPreviousPathname,
  resolveBackDelta,
  updateHistoryStack,
  type HistoryNavAction,
  type HistoryStackEntry,
  type HistoryStackState,
} from './navigationHistory';

export interface NavigationHistoryContextValue {
  canGoBack: boolean;
  getBackDelta: () => number | null;
  previousPathname: string | null;
  goBack: (fallbackTo?: string) => void;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue | null>(null);

function readSessionHistoryStack(): HistoryStackState | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEYS.NAV_HISTORY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidHistoryStackState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionHistoryStack(state: HistoryStackState): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEYS.NAV_HISTORY, JSON.stringify(state));
  } catch {
    // Ignore private browsing / quota errors; in-memory stack still works.
  }
}

function makeLocationSignature(
  entry: HistoryStackEntry,
  navType: HistoryNavAction | `${HistoryNavAction}`,
): string {
  return `${entry.key}|${entry.pathname}|${entry.search}|${navType}`;
}

export function NavigationHistoryProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const currentEntry: HistoryStackEntry = {
    key: location.key,
    pathname: location.pathname,
    search: location.search,
  };

  const [stack, setStack] = useState<HistoryStackState>(() => {
    const stored = readSessionHistoryStack();
    return updateHistoryStack(stored, currentEntry, navigationType);
  });

  const stackRef = useRef<HistoryStackState>(stack);
  const locationPathnameRef = useRef<string>(location.pathname);
  const lastAppliedSigRef = useRef<string>(makeLocationSignature(currentEntry, navigationType));

  locationPathnameRef.current = location.pathname;

  useLayoutEffect(() => {
    const entry: HistoryStackEntry = {
      key: location.key,
      pathname: location.pathname,
      search: location.search,
    };
    const sig = makeLocationSignature(entry, navigationType);

    if (sig === lastAppliedSigRef.current) {
      writeSessionHistoryStack(stackRef.current);
      return;
    }

    lastAppliedSigRef.current = sig;
    const nextState = updateHistoryStack(stackRef.current, entry, navigationType);
    stackRef.current = nextState;
    writeSessionHistoryStack(nextState);
    setStack(nextState);
  }, [location.key, location.pathname, location.search, navigationType]);

  const getBackDelta = useCallback(() => {
    return resolveBackDelta(stackRef.current, locationPathnameRef.current);
  }, []);

  const goBack = useCallback(
    (fallbackTo?: string) => {
      const delta = resolveBackDelta(stackRef.current, locationPathnameRef.current);
      if (delta !== null) {
        navigate(delta);
        return;
      }
      navigate(fallbackTo || '/home', { replace: true });
    },
    [navigate],
  );

  const previousPathname = useMemo(() => peekPreviousPathname(stack), [stack]);
  const canGoBack = useMemo(
    () => resolveBackDelta(stack, location.pathname) !== null,
    [stack, location.pathname],
  );

  const value = useMemo<NavigationHistoryContextValue>(
    () => ({
      canGoBack,
      getBackDelta,
      previousPathname,
      goBack,
    }),
    [canGoBack, getBackDelta, previousPathname, goBack],
  );

  return (
    <NavigationHistoryContext.Provider value={value}>
      {children}
    </NavigationHistoryContext.Provider>
  );
}

export function useOptionalNavigationHistory(): NavigationHistoryContextValue | null {
  return useContext(NavigationHistoryContext);
}
