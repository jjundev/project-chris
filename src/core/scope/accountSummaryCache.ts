import { useSyncExternalStore } from 'react';
import type { AccountSummary, ExchangeId, TradingMode } from '@/types/domain';

export interface AccountRuntimeSummary {
  bot_running: boolean;
  bot_paused_by_user: boolean;
  active_symbol_count: number;
  total_net_pnl: string | null;
  observed_at: number;
}

const runtimeSummaryMap = new Map<string, AccountRuntimeSummary>();
const listeners = new Set<() => void>();
let snapshotVersion = 0;

function makeKey(exchange: ExchangeId, mode: TradingMode, accountId: string): string {
  return `${exchange}:${mode}:${accountId}`;
}

function notifyListeners(): void {
  snapshotVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function setAccountRuntimeSummary(
  exchange: ExchangeId,
  mode: TradingMode,
  accountId: string,
  summary: Omit<AccountRuntimeSummary, 'observed_at'> & { observed_at?: number },
): void {
  if (!accountId) return;
  runtimeSummaryMap.set(makeKey(exchange, mode, accountId), {
    bot_running: summary.bot_running,
    bot_paused_by_user: summary.bot_paused_by_user,
    active_symbol_count: summary.active_symbol_count,
    total_net_pnl: summary.total_net_pnl,
    observed_at: summary.observed_at ?? Date.now(),
  });
  notifyListeners();
}

export function getAccountRuntimeSummary(
  exchange: ExchangeId,
  mode: TradingMode,
  accountId: string,
): AccountRuntimeSummary | null {
  if (!accountId) return null;
  return runtimeSummaryMap.get(makeKey(exchange, mode, accountId)) ?? null;
}

export function clearAccountRuntimeSummaries(): void {
  if (runtimeSummaryMap.size === 0) return;
  runtimeSummaryMap.clear();
  notifyListeners();
}

export function subscribeAccountRuntimeSummaries(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAccountRuntimeSummaryVersion(): number {
  return useSyncExternalStore(
    subscribeAccountRuntimeSummaries,
    () => snapshotVersion,
    () => snapshotVersion,
  );
}

/**
 * Resolves honest runtime status for an account card:
 * 1. If the account payload itself carries `bot_running` (mock mode or future backend), use it.
 * 2. Otherwise fall back to the in-memory session cache populated when `/dashboard` is fetched.
 * 3. Returns `null` for unvisited live accounts so callers avoid fabricating "대기 중 / 0종목".
 */
export function resolveAccountRuntimeSummary(
  account: AccountSummary,
): AccountRuntimeSummary | null {
  if (typeof account.bot_running === 'boolean') {
    return {
      bot_running: account.bot_running,
      bot_paused_by_user: Boolean(account.bot_paused_by_user),
      active_symbol_count: account.active_symbol_count ?? 0,
      total_net_pnl: account.total_net_pnl ?? null,
      observed_at: Date.now(),
    };
  }
  return getAccountRuntimeSummary(account.exchange, account.mode, account.id);
}
