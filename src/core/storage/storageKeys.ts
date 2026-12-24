import type { ExchangeId, TradingMode } from '@/types/domain';
import { clearAccountRuntimeSummaries } from '@/core/scope/accountSummaryCache';

// Exact localStorage key patterns from screen_logic_analysis.md §1.2 + global UI preferences
export const STORAGE_KEYS = {
  SELECTED_EXCHANGE: 'zr_selected_exchange',
  SELECTED_MODE: 'zr_selected_mode',
  WATCHLIST_GLOBAL: 'zr_watchlist_tickers_v1:global',
  INFLECTION_FAVORITES_GLOBAL: 'zr_inflection_favorites_v1:global',
  INFLECTION_SELECTED_GLOBAL: 'zr_inflection_selected_v1:global',
  UI_PREFERENCES: 'zr_ui_preferences_v1',
  TRADING_CHART_VIEW: 'zr_trading_chart_view_v1',
  HELPER_TUTORIAL: 'zr_helper_tutorial_v1',
  strategyConfig: (exchange: ExchangeId, mode: TradingMode, accountId?: string | null) =>
    `zr_strategy_config_v3:${exchange}:${mode}:${accountId || 'public'}`,
  basePrincipal: (accountId?: string | null) =>
    `zr_base_principal_${accountId || 'default'}`,
} as const;

export const SESSION_STORAGE_KEYS = {
  NAV_HISTORY: 'zr_nav_history_v1',
} as const;

const LEGACY_WATCHLIST_KEYS = [
  'zr_watchlist_tickers_v1:binance:demo',
  'zr_watchlist_tickers_v1:binance:live',
  'zr_watchlist_tickers_v1:bybit:demo',
  'zr_watchlist_tickers_v1:bybit:live',
  'zr_watchlist_tickers_v1:demo',
  'zr_watchlist_tickers_v1:live',
];

export function readStoredExchange(): ExchangeId {
  try {
    const v = window.localStorage.getItem(STORAGE_KEYS.SELECTED_EXCHANGE);
    if (v === 'binance' || v === 'bybit') return v;
  } catch {
    // ignore
  }
  return 'binance';
}

export function writeStoredExchange(exchange: ExchangeId): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.SELECTED_EXCHANGE, exchange);
  } catch {
    // ignore
  }
}

export function readStoredMode(): TradingMode {
  try {
    const v = window.localStorage.getItem(STORAGE_KEYS.SELECTED_MODE);
    if (v === 'demo' || v === 'live') return v;
  } catch {
    // ignore
  }
  return 'demo';
}

export function writeStoredMode(mode: TradingMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.SELECTED_MODE, mode);
  } catch {
    // ignore
  }
}

export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export type TradingChartType = 'candle' | 'line';

export interface StoredTradingChartView {
  chartType: TradingChartType;
  detailedChart: boolean;
}

export function readStoredTradingChartView(): StoredTradingChartView {
  const raw = readJsonStorage<Partial<StoredTradingChartView> | null>(
    STORAGE_KEYS.TRADING_CHART_VIEW,
    null,
  );
  return {
    chartType: raw?.chartType === 'line' ? 'line' : 'candle',
    detailedChart: raw?.detailedChart === true,
  };
}

export function writeStoredTradingChartView(view: StoredTradingChartView): void {
  writeJsonStorage(STORAGE_KEYS.TRADING_CHART_VIEW, view);
}

/**
 * Reads global watchlist, automatically migrating any of the 6 legacy scoped keys if empty.
 */
export function readGlobalWatchlistWithMigration(): string[] {
  const existing = readJsonStorage<string[]>(STORAGE_KEYS.WATCHLIST_GLOBAL, []);
  if (Array.isArray(existing) && existing.length > 0) {
    return existing;
  }
  const merged = new Set<string>();
  for (const legacyKey of LEGACY_WATCHLIST_KEYS) {
    const legacy = readJsonStorage<string[]>(legacyKey, []);
    if (Array.isArray(legacy)) {
      for (const sym of legacy) {
        if (typeof sym === 'string' && sym.trim()) {
          merged.add(sym.trim().toUpperCase());
        }
      }
    }
  }
  if (merged.size > 0) {
    const list = Array.from(merged);
    writeJsonStorage(STORAGE_KEYS.WATCHLIST_GLOBAL, list);
    return list;
  }
  return [];
}

/**
 * Logout / user switch cleanup policy (screen_logic_analysis.md §1.2):
 * Clears account-scoped keys (`zr_strategy_config_v3:*` & `zr_base_principal_*`),
 * while preserving exchange/mode/watchlist/inflection global preferences.
 */
export function clearAccountScopedStorage(): void {
  clearAccountRuntimeSummaries();
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith('zr_strategy_config_v3:') ||
        key.startsWith('zr_base_principal_')
      ) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}
