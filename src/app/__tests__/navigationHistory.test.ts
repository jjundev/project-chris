import { describe, expect, it } from 'vitest';
import {
  MAX_HISTORY_ENTRIES,
  isValidHistoryStackState,
  peekPreviousPathname,
  resolveBackDelta,
  updateHistoryStack,
  type HistoryStackEntry,
  type HistoryStackState,
} from '@/app/navigationHistory';

function entry(key: string, pathname: string, search = ''): HistoryStackEntry {
  return { key, pathname, search };
}

describe('navigationHistory', () => {
  it('tracks PUSH, REPLACE, and POP with forward-branch truncation', () => {
    let state: HistoryStackState | null = null;
    state = updateHistoryStack(state, entry('k0', '/home'), 'POP');
    state = updateHistoryStack(state, entry('k1', '/markets'), 'PUSH');
    state = updateHistoryStack(state, entry('k2', '/markets/BTCUSDT'), 'PUSH');
    state = updateHistoryStack(state, entry('k2b', '/markets/BTCUSDT', '?tab=orderbook'), 'REPLACE');
    state = updateHistoryStack(state, entry('k3', '/markets/BTCUSDT/orderbook'), 'PUSH');

    expect(state.cursor).toBe(3);
    expect(state.entries.map((e) => `${e.key}:${e.pathname}${e.search}`)).toEqual([
      'k0:/home',
      'k1:/markets',
      'k2b:/markets/BTCUSDT?tab=orderbook',
      'k3:/markets/BTCUSDT/orderbook',
    ]);

    // POP back to k2b
    state = updateHistoryStack(state, entry('k2b', '/markets/BTCUSDT', '?tab=orderbook'), 'POP');
    expect(state.cursor).toBe(2);

    // PUSH new branch truncates k3
    state = updateHistoryStack(state, entry('k4', '/inflection', '?symbol=BTCUSDT'), 'PUSH');
    expect(state.cursor).toBe(3);
    expect(state.entries.map((e) => e.key)).toEqual(['k0', 'k1', 'k2b', 'k4']);
  });

  it('skips consecutive duplicate pathnames and auth gates in resolveBackDelta and peekPreviousPathname', () => {
    const state: HistoryStackState = {
      entries: [
        entry('k0', '/'),
        entry('k1', '/admin'),
        entry('k2', '/home'),
        entry('k3', '/activity/positions', '?symbol=BTCUSDT'),
        entry('k4', '/activity/positions', '?symbol=ETHUSDT'),
      ],
      cursor: 4,
    };

    // Skips k3 (same pathname /activity/positions) -> lands on k2 (/home) => delta -2
    expect(resolveBackDelta(state, '/activity/positions')).toBe(-2);
    expect(peekPreviousPathname(state)).toBe('/home');

    // From /home, only auth gates ('/', '/admin') precede it -> returns null
    const atHome: HistoryStackState = { ...state, cursor: 2 };
    expect(resolveBackDelta(atHome, '/home')).toBeNull();
    expect(peekPreviousPathname(atHome)).toBeNull();
  });

  it('re-anchors safely when POP encounters an unknown location.key or mismatched pathname', () => {
    const prev: HistoryStackState = {
      entries: [entry('default', '/home'), entry('k1', '/markets')],
      cursor: 1,
    };

    const unknownKey = updateHistoryStack(prev, entry('ext1', '/activity/health'), 'POP');
    expect(unknownKey).toEqual({
      entries: [entry('ext1', '/activity/health')],
      cursor: 0,
    });

    // Same 'default' key from another session/test with a different pathname also re-anchors
    const mismatchedDefault = updateHistoryStack(prev, entry('default', '/inflection'), 'POP');
    expect(mismatchedDefault).toEqual({
      entries: [entry('default', '/inflection')],
      cursor: 0,
    });
  });

  it('caps stored entries at MAX_HISTORY_ENTRIES while preserving cursor accuracy', () => {
    let state: HistoryStackState | null = null;
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 12; i += 1) {
      state = updateHistoryStack(
        state,
        entry(`k${i}`, i % 2 === 0 ? `/markets/SYM${i}` : `/activity/logs`),
        i === 0 ? 'POP' : 'PUSH',
      );
    }

    expect(state).not.toBeNull();
    expect(state!.entries).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(state!.cursor).toBe(MAX_HISTORY_ENTRIES - 1);
    expect(state!.entries[0].key).toBe('k12');
    expect(resolveBackDelta(state!, state!.entries[state!.cursor].pathname)).toBe(-1);
  });

  it('validates persisted sessionStorage shapes safely', () => {
    expect(
      isValidHistoryStackState({
        entries: [entry('k0', '/home')],
        cursor: 0,
      }),
    ).toBe(true);
    expect(isValidHistoryStackState(null)).toBe(false);
    expect(isValidHistoryStackState({ entries: [entry('k0', '/home')], cursor: 2 })).toBe(false);
    expect(isValidHistoryStackState({ entries: [{ key: 123 }], cursor: 0 })).toBe(false);
  });
});
