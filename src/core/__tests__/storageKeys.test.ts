import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAccountScopedStorage,
  readGlobalWatchlistWithMigration,
  STORAGE_KEYS,
} from '@/core/storage/storageKeys';

describe('core/storage/storageKeys', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('migrates legacy 6-scope watchlist keys into global key', () => {
    window.localStorage.setItem(
      'zr_watchlist_tickers_v1:binance:demo',
      JSON.stringify(['BTCUSDT', 'ETHUSDT']),
    );
    window.localStorage.setItem(
      'zr_watchlist_tickers_v1:bybit:live',
      JSON.stringify(['ETHUSDT', 'XAUUSDT']),
    );

    const migrated = readGlobalWatchlistWithMigration();
    expect(migrated).toEqual(['BTCUSDT', 'ETHUSDT', 'XAUUSDT']);
    expect(
      JSON.parse(window.localStorage.getItem(STORAGE_KEYS.WATCHLIST_GLOBAL) || '[]'),
    ).toEqual(['BTCUSDT', 'ETHUSDT', 'XAUUSDT']);
  });

  it('clears only account-scoped keys on logout while preserving global keys', () => {
    window.localStorage.setItem(STORAGE_KEYS.SELECTED_EXCHANGE, 'bybit');
    window.localStorage.setItem(STORAGE_KEYS.SELECTED_MODE, 'live');
    window.localStorage.setItem(STORAGE_KEYS.WATCHLIST_GLOBAL, '["BTCUSDT"]');
    window.localStorage.setItem(STORAGE_KEYS.INFLECTION_FAVORITES_GLOBAL, '["BTCUSDT"]');
    window.localStorage.setItem(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL, '["BTCUSDT"]');
    window.localStorage.setItem(
      STORAGE_KEYS.strategyConfig('binance', 'demo', 'acc-1'),
      '{"capital":"1000"}',
    );
    window.localStorage.setItem(STORAGE_KEYS.basePrincipal('acc-1'), '1500');

    clearAccountScopedStorage();

    // Preserved
    expect(window.localStorage.getItem(STORAGE_KEYS.SELECTED_EXCHANGE)).toBe('bybit');
    expect(window.localStorage.getItem(STORAGE_KEYS.SELECTED_MODE)).toBe('live');
    expect(window.localStorage.getItem(STORAGE_KEYS.WATCHLIST_GLOBAL)).toBe('["BTCUSDT"]');
    expect(window.localStorage.getItem(STORAGE_KEYS.INFLECTION_FAVORITES_GLOBAL)).toBe(
      '["BTCUSDT"]',
    );
    expect(window.localStorage.getItem(STORAGE_KEYS.INFLECTION_SELECTED_GLOBAL)).toBe(
      '["BTCUSDT"]',
    );

    // Cleared
    expect(
      window.localStorage.getItem(STORAGE_KEYS.strategyConfig('binance', 'demo', 'acc-1')),
    ).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.basePrincipal('acc-1'))).toBeNull();
  });
});
