import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AccountSummary, ExchangeId, TradingMode } from '@/types/domain';
import { createScopedApi, type ScopedApiClient } from '@/core/network/httpClient';
import {
  readStoredExchange,
  readStoredMode,
  writeStoredExchange,
  writeStoredMode,
} from '@/core/storage/storageKeys';
import { useAuth } from '@/core/auth/AuthContext';

export interface ScopeContextValue {
  exchange: ExchangeId;
  mode: TradingMode;
  accountId: string | null;
  accounts: AccountSummary[];
  /** Accounts for both exchanges in the currently inspected mode (used by G1 ScopeSheet) */
  allAccountsByExchange: Record<ExchangeId, AccountSummary[]>;
  activeAccount: AccountSummary | null;
  scopeKey: string;
  accountScopeKey: string;
  isLoadingAccounts: boolean;
  /** True only when loaded account list matches current exchange:mode scope (stale guard) */
  isScopeReady: boolean;
  api: ScopedApiClient;
  isScopeSheetOpen: boolean;
  openScopeSheet: () => void;
  closeScopeSheet: () => void;
  selectScope: (next: { exchange: ExchangeId; mode: TradingMode; accountId?: string | null }) => void;
  refreshAccounts: () => Promise<void>;
}

const ScopeContext = createContext<ScopeContextValue | null>(null);

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const [exchange, setExchange] = useState<ExchangeId>(readStoredExchange);
  const [mode, setMode] = useState<TradingMode>(readStoredMode);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [allAccountsByExchange, setAllAccountsByExchange] = useState<
    Record<ExchangeId, AccountSummary[]>
  >({ binance: [], bybit: [] });
  const [loadedScopeKey, setLoadedScopeKey] = useState<string | null>(null);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);
  const [isScopeSheetOpen, setIsScopeSheetOpen] = useState(false);

  const reqSeqRef = useRef(0);
  const scopeKey = `${exchange}:${mode}`;
  const api = useMemo(() => createScopedApi(exchange), [exchange]);

  const loadAccountsForScope = useCallback(
    async (targetExchange: ExchangeId, targetMode: TradingMode, preferredAccountId?: string | null) => {
      if (status !== 'authenticated') {
        setAccounts([]);
        setAccountId(null);
        setLoadedScopeKey(null);
        return;
      }

      const seq = ++reqSeqRef.current;
      const targetScope = `${targetExchange}:${targetMode}`;
      setIsLoadingAccounts(true);

      try {
        const binanceApi = createScopedApi('binance');
        const bybitApi = createScopedApi('bybit');
        const [binanceRes, bybitRes] = await Promise.allSettled([
          binanceApi.get<{ accounts: AccountSummary[] }>(`/api/accounts?mode=${targetMode}`),
          bybitApi.get<{ accounts: AccountSummary[] }>(`/api/accounts?mode=${targetMode}`),
        ]);

        if (seq !== reqSeqRef.current) return;

        const binanceList =
          binanceRes.status === 'fulfilled'
            ? (binanceRes.value.accounts ?? []).filter(
                (a) => a.exchange === 'binance' && a.mode === targetMode,
              )
            : [];
        const bybitList =
          bybitRes.status === 'fulfilled'
            ? (bybitRes.value.accounts ?? []).filter(
                (a) => a.exchange === 'bybit' && a.mode === targetMode,
              )
            : [];

        setAllAccountsByExchange({ binance: binanceList, bybit: bybitList });

        const scopedList = targetExchange === 'binance' ? binanceList : bybitList;
        setAccounts(scopedList);
        setLoadedScopeKey(targetScope);

        setAccountId((prevId) => {
          const desired = preferredAccountId ?? prevId;
          if (desired && scopedList.some((a) => a.id === desired)) {
            return desired;
          }
          return scopedList[0]?.id ?? null;
        });
      } finally {
        if (seq === reqSeqRef.current) {
          setIsLoadingAccounts(false);
        }
      }
    },
    [status],
  );

  useEffect(() => {
    void loadAccountsForScope(exchange, mode);
  }, [exchange, mode, loadAccountsForScope]);

  const selectScope = useCallback(
    (next: { exchange: ExchangeId; mode: TradingMode; accountId?: string | null }) => {
      writeStoredExchange(next.exchange);
      writeStoredMode(next.mode);
      setExchange(next.exchange);
      setMode(next.mode);
      if (next.accountId !== undefined) {
        setAccountId(next.accountId);
      }
      if (next.exchange === exchange && next.mode === mode) {
        // Same exchange:mode, just switching account
        return;
      }
      void loadAccountsForScope(next.exchange, next.mode, next.accountId ?? null);
    },
    [exchange, mode, loadAccountsForScope],
  );

  const refreshAccounts = useCallback(async () => {
    await loadAccountsForScope(exchange, mode, accountId);
  }, [exchange, mode, accountId, loadAccountsForScope]);

  const isScopeReady = loadedScopeKey === scopeKey;
  const safeAccounts = isScopeReady ? accounts : [];
  const activeAccount = useMemo(
    () => safeAccounts.find((a) => a.id === accountId) ?? null,
    [safeAccounts, accountId],
  );
  const accountScopeKey = `${scopeKey}:${activeAccount?.id ?? 'none'}`;

  const value = useMemo<ScopeContextValue>(
    () => ({
      exchange,
      mode,
      accountId: activeAccount?.id ?? null,
      accounts: safeAccounts,
      allAccountsByExchange,
      activeAccount,
      scopeKey,
      accountScopeKey,
      isLoadingAccounts,
      isScopeReady,
      api,
      isScopeSheetOpen,
      openScopeSheet: () => setIsScopeSheetOpen(true),
      closeScopeSheet: () => setIsScopeSheetOpen(false),
      selectScope,
      refreshAccounts,
    }),
    [
      exchange,
      mode,
      activeAccount,
      safeAccounts,
      allAccountsByExchange,
      scopeKey,
      accountScopeKey,
      isLoadingAccounts,
      isScopeReady,
      api,
      isScopeSheetOpen,
      selectScope,
      refreshAccounts,
    ],
  );

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export function useScope(): ScopeContextValue {
  const ctx = useContext(ScopeContext);
  if (!ctx) {
    throw new Error('useScope must be used inside ScopeProvider');
  }
  return ctx;
}

export function formatExchangeLabel(exchange: ExchangeId): string {
  return exchange === 'binance' ? '바이낸스' : '바이비트';
}
