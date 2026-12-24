import { describe, expect, it } from 'vitest';
import { getRouteMeta, resolveRouteTransition } from '@/app/routeTransition';

describe('routeTransition', () => {
  it('classifies route metadata accurately across root tabs, depth 1, depth 2, inflection, and modal wizard', () => {
    expect(getRouteMeta('/home')).toEqual({ depth: 0, tabIndex: 0, isModalFlow: false });
    expect(getRouteMeta('/markets/')).toEqual({ depth: 0, tabIndex: 1, isModalFlow: false });
    expect(getRouteMeta('/activity')).toEqual({ depth: 0, tabIndex: 2, isModalFlow: false });
    expect(getRouteMeta('/settings')).toEqual({ depth: 0, tabIndex: 3, isModalFlow: false });

    expect(getRouteMeta('/markets/BTCUSDT')).toEqual({ depth: 1, tabIndex: null, isModalFlow: false });
    expect(getRouteMeta('/inflection')).toEqual({ depth: 1, tabIndex: null, isModalFlow: false });
    expect(getRouteMeta('/activity/fills')).toEqual({ depth: 1, tabIndex: null, isModalFlow: false });
    expect(getRouteMeta('/settings/accounts')).toEqual({ depth: 1, tabIndex: null, isModalFlow: false });

    expect(getRouteMeta('/markets/BTCUSDT/orderbook')).toEqual({
      depth: 2,
      tabIndex: null,
      isModalFlow: false,
    });
    expect(getRouteMeta('/settings/accounts/new')).toEqual({
      depth: 2,
      tabIndex: null,
      isModalFlow: true,
    });
  });

  it('returns fade on initial mount or identical pathname', () => {
    expect(resolveRouteTransition(null, '/home', 'POP')).toBe('fade');
    expect(resolveRouteTransition('/home', '/home', 'PUSH')).toBe('fade');
    expect(resolveRouteTransition('/markets/', '/markets', 'REPLACE')).toBe('fade');
  });

  it('resolves horizontal tab directions matching root tab order', () => {
    expect(resolveRouteTransition('/home', '/markets', 'PUSH')).toBe('tab-left');
    expect(resolveRouteTransition('/home', '/settings', 'PUSH')).toBe('tab-left');
    expect(resolveRouteTransition('/settings', '/activity', 'PUSH')).toBe('tab-right');
    expect(resolveRouteTransition('/activity', '/home', 'POP')).toBe('tab-right');
  });

  it('resolves push and pop by route depth even when TopBar backTo uses PUSH', () => {
    expect(resolveRouteTransition('/markets', '/markets/BTCUSDT', 'PUSH')).toBe('push');
    expect(resolveRouteTransition('/markets/BTCUSDT', '/markets/BTCUSDT/orderbook', 'PUSH')).toBe('push');
    expect(resolveRouteTransition('/home', '/markets/BTCUSDT', 'PUSH')).toBe('push');
    expect(resolveRouteTransition('/markets', '/inflection', 'PUSH')).toBe('push');

    // TopBar backTo calls navigate(backTo) which emits PUSH, still resolves to pop
    expect(resolveRouteTransition('/markets/BTCUSDT/orderbook', '/markets/BTCUSDT', 'PUSH')).toBe('pop');
    expect(resolveRouteTransition('/markets/BTCUSDT', '/markets', 'PUSH')).toBe('pop');
    expect(resolveRouteTransition('/inflection', '/markets', 'PUSH')).toBe('pop');
    expect(resolveRouteTransition('/activity/fills', '/activity', 'POP')).toBe('pop');
  });

  it('resolves wizard modal-up and modal-dismiss transitions for /settings/accounts/new', () => {
    expect(resolveRouteTransition('/settings/accounts', '/settings/accounts/new', 'PUSH')).toBe(
      'modal-up',
    );
    expect(resolveRouteTransition('/home', '/settings/accounts/new', 'PUSH')).toBe('modal-up');
    expect(resolveRouteTransition('/settings/accounts/new', '/settings/accounts', 'PUSH')).toBe(
      'modal-dismiss',
    );
    expect(resolveRouteTransition('/settings/accounts/new', '/settings/accounts', 'REPLACE')).toBe(
      'modal-dismiss',
    );
  });

  it('resolves same-depth cross-branch jumps as rise on PUSH and pop on browser POP', () => {
    expect(resolveRouteTransition('/markets/BTCUSDT', '/inflection', 'PUSH')).toBe('rise');
    expect(resolveRouteTransition('/markets/BTCUSDT', '/activity/fills', 'PUSH')).toBe('rise');
    expect(resolveRouteTransition('/activity/analytics', '/activity/positions', 'PUSH')).toBe('rise');
    expect(resolveRouteTransition('/activity/positions', '/activity/analytics', 'POP')).toBe('pop');
  });

  it('prioritizes POP over depth increase so back-navigation to deeper routes still animates as pop', () => {
    expect(resolveRouteTransition('/home', '/markets/BTCUSDT', 'POP')).toBe('pop');
    expect(resolveRouteTransition('/activity', '/markets/BTCUSDT/orderbook', 'POP')).toBe('pop');
    // Root tab transitions and modal-dismiss still take precedence over generic POP
    expect(resolveRouteTransition('/settings/accounts/new', '/settings/accounts', 'POP')).toBe(
      'modal-dismiss',
    );
    expect(resolveRouteTransition('/activity', '/home', 'POP')).toBe('tab-right');
  });
});
