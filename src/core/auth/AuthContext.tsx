import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthRole, AuthSession } from '@/types/domain';
import {
  ApiError,
  apiJson,
  SESSION_EXPIRED_EVENT,
  setHttpAuthState,
} from '@/core/network/httpClient';
import { clearAccountScopedStorage } from '@/core/storage/storageKeys';

interface AuthContextValue {
  session: AuthSession | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
  isGuest: boolean;
  isAdmin: boolean;
  isLocal: boolean;
  sessionExpiredNotice: boolean;
  dismissExpiredNotice: () => void;
  login: (targetRole: AuthRole, username: string, password: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<AuthSession | null>;
  clearSessionForRoleSwitch: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_POLL_MS = 60_000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading');
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const prevUsernameRef = useRef<string | null>(null);

  const applySession = useCallback((next: AuthSession | null) => {
    if (next) {
      if (prevUsernameRef.current && prevUsernameRef.current !== next.username) {
        clearAccountScopedStorage();
      }
      prevUsernameRef.current = next.username;
      setHttpAuthState({ role: next.role, csrf: next.csrf });
      setSession(next);
      setStatus('authenticated');
    } else {
      prevUsernameRef.current = null;
      setHttpAuthState({ role: null, csrf: '' });
      setSession(null);
      setStatus('unauthenticated');
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthSession | null> => {
    try {
      const data = await apiJson<AuthSession>('/api/auth/session', { method: 'GET' });
      if (data && (data.role === 'guest' || data.role === 'admin')) {
        applySession(data);
        return data;
      }
      applySession(null);
      return null;
    } catch {
      applySession(null);
      return null;
    }
  }, [applySession]);

  // Initial session validation on mount
  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // 60s re-validation polling for remote (!local) sessions
  useEffect(() => {
    if (!session || session.local) return;
    const id = window.setInterval(() => {
      void refreshSession();
    }, SESSION_POLL_MS);
    return () => window.clearInterval(id);
  }, [session, refreshSession]);

  // Listen to 401 `zone-session-expired` event
  useEffect(() => {
    const onExpired = () => {
      clearAccountScopedStorage();
      applySession(null);
      setSessionExpiredNotice(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [applySession]);

  const login = useCallback(
    async (targetRole: AuthRole, username: string, password: string): Promise<AuthSession> => {
      const endpoint = targetRole === 'admin' ? '/api/auth/admin/login' : '/api/auth/login';
      const data = await apiJson<AuthSession>(endpoint, {
        method: 'POST',
        body: { username, password },
      });
      setSessionExpiredNotice(false);
      applySession(data);
      return data;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await apiJson('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network failures on logout
    } finally {
      clearAccountScopedStorage();
      applySession(null);
    }
  }, [applySession]);

  const clearSessionForRoleSwitch = useCallback(() => {
    clearAccountScopedStorage();
    applySession(null);
  }, [applySession]);

  const dismissExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      status,
      isGuest: session?.role === 'guest',
      isAdmin: session?.role === 'admin',
      isLocal: Boolean(session?.local),
      sessionExpiredNotice,
      dismissExpiredNotice,
      login,
      logout,
      refreshSession,
      clearSessionForRoleSwitch,
    }),
    [
      session,
      status,
      sessionExpiredNotice,
      dismissExpiredNotice,
      login,
      logout,
      refreshSession,
      clearSessionForRoleSwitch,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function mapLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    }
    if (error.status === 403) {
      return '이 계정은 접속 권한이 없어요.';
    }
  }
  return '아이디나 비밀번호를 확인해 주세요.';
}
