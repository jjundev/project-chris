import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import {
  computePullDistance,
  isPullToRefreshEnabledPath,
  PTR_MAX_PULL_PX,
  PTR_THRESHOLD_PX,
} from '@/app/pullToRefresh';
import {
  usePullToRefresh,
  type UsePullToRefreshState,
} from '@/app/usePullToRefresh';

function dispatchTouch(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  target: EventTarget,
  coords?: { clientX: number; clientY: number },
) {
  const touch = coords
    ? ({
        identifier: 0,
        target,
        clientX: coords.clientX,
        clientY: coords.clientY,
        pageX: coords.clientX,
        pageY: coords.clientY,
        screenX: coords.clientX,
        screenY: coords.clientY,
      } as unknown as Touch)
    : null;

  const event = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent;
  Object.defineProperty(event, 'touches', {
    value: type === 'touchend' || type === 'touchcancel' ? [] : touch ? [touch] : [],
  });
  Object.defineProperty(event, 'changedTouches', {
    value: touch ? [touch] : [],
  });
  target.dispatchEvent(event);
  return event;
}

describe('pullToRefresh helpers', () => {
  it('disables pull-to-refresh on /settings and all /settings/* routes, enables on all others', () => {
    expect(isPullToRefreshEnabledPath('/settings')).toBe(false);
    expect(isPullToRefreshEnabledPath('/settings/')).toBe(false);
    expect(isPullToRefreshEnabledPath('/settings/strategy')).toBe(false);
    expect(isPullToRefreshEnabledPath('/settings/accounts')).toBe(false);
    expect(isPullToRefreshEnabledPath('/settings/accounts/new')).toBe(false);
    expect(isPullToRefreshEnabledPath('/settings/notifications')).toBe(false);

    expect(isPullToRefreshEnabledPath('/home')).toBe(true);
    expect(isPullToRefreshEnabledPath('/markets')).toBe(true);
    expect(isPullToRefreshEnabledPath('/markets/BTCUSDT')).toBe(true);
    expect(isPullToRefreshEnabledPath('/markets/BTCUSDT/orderbook')).toBe(true);
    expect(isPullToRefreshEnabledPath('/inflection')).toBe(true);
    expect(isPullToRefreshEnabledPath('/activity')).toBe(true);
    expect(isPullToRefreshEnabledPath('/activity/fills')).toBe(true);
    expect(isPullToRefreshEnabledPath('/activity/logs')).toBe(true);
  });

  it('computes monotonic rubber-band pull distance capped by maxPullPx', () => {
    expect(computePullDistance(0)).toBe(0);
    expect(computePullDistance(-50)).toBe(0);
    expect(computePullDistance(Number.NaN)).toBe(0);

    const d1 = computePullDistance(40);
    const d2 = computePullDistance(120);
    const d3 = computePullDistance(260);
    const d4 = computePullDistance(2000);

    expect(d1).toBeGreaterThan(0);
    expect(d2).toBeGreaterThan(d1);
    expect(d3).toBeGreaterThan(d2);
    expect(d3).toBeGreaterThanOrEqual(PTR_THRESHOLD_PX);
    expect(d4).toBeLessThanOrEqual(PTR_MAX_PULL_PX);
  });
});

describe('usePullToRefresh hook', () => {
  let latestState: UsePullToRefreshState;

  function Harness({
    enabled,
    onRefresh,
  }: {
    enabled: boolean;
    onRefresh: () => Promise<void>;
  }) {
    latestState = usePullToRefresh({
      enabled,
      onRefresh,
      minRefreshMs: 10,
      maxRefreshMs: 200,
    });
    return (
      <div data-testid="ptr-area">
        <canvas data-testid="chart-canvas" />
        <div data-testid="scroll-box" />
      </div>
    );
  }

  beforeEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollTop', {
      value: 0,
      writable: true,
      configurable: true,
    });
    document.body.style.overflow = '';
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('transitions idle -> pulling -> ready -> refreshing -> idle on full top pull', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { getByTestId } = render(<Harness enabled onRefresh={onRefresh} />);
    const area = getByTestId('ptr-area');

    expect(latestState.phase).toBe('idle');

    act(() => {
      dispatchTouch('touchstart', area, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 110 });
    });
    expect(latestState.phase).toBe('pulling');
    expect(latestState.pullDistance).toBeGreaterThan(0);

    act(() => {
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 320 });
    });
    expect(latestState.phase).toBe('ready');
    expect(latestState.pullDistance).toBeGreaterThanOrEqual(PTR_THRESHOLD_PX);

    act(() => {
      dispatchTouch('touchend', area, { clientX: 100, clientY: 320 });
    });
    expect(latestState.phase).toBe('refreshing');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(latestState.phase).toBe('idle');
    });
    expect(latestState.pullDistance).toBe(0);
  });

  it('cancels without refreshing when released below threshold', () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { getByTestId } = render(<Harness enabled onRefresh={onRefresh} />);
    const area = getByTestId('ptr-area');

    act(() => {
      dispatchTouch('touchstart', area, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 120 });
      dispatchTouch('touchend', area, { clientX: 100, clientY: 120 });
    });

    expect(onRefresh).not.toHaveBeenCalled();
    expect(latestState.phase).toBe('idle');
  });

  it('ignores gestures when disabled, scrolled down, on canvas, horizontal swipe, or modal open', () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { getByTestId, rerender } = render(<Harness enabled={false} onRefresh={onRefresh} />);
    const area = getByTestId('ptr-area');
    const canvas = getByTestId('chart-canvas');

    // 1. Disabled
    act(() => {
      dispatchTouch('touchstart', area, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 350 });
      dispatchTouch('touchend', area, { clientX: 100, clientY: 350 });
    });
    expect(onRefresh).not.toHaveBeenCalled();

    rerender(<Harness enabled onRefresh={onRefresh} />);

    // 2. Scrolled down
    Object.defineProperty(window, 'scrollY', { value: 120, writable: true, configurable: true });
    act(() => {
      dispatchTouch('touchstart', area, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 350 });
      dispatchTouch('touchend', area, { clientX: 100, clientY: 350 });
    });
    expect(onRefresh).not.toHaveBeenCalled();
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });

    // 3. Touch on chart canvas
    act(() => {
      dispatchTouch('touchstart', canvas, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', canvas, { clientX: 100, clientY: 350 });
      dispatchTouch('touchend', canvas, { clientX: 100, clientY: 350 });
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // 4. Horizontal swipe
    act(() => {
      dispatchTouch('touchstart', area, { clientX: 50, clientY: 100 });
      dispatchTouch('touchmove', area, { clientX: 140, clientY: 115 });
      dispatchTouch('touchmove', area, { clientX: 140, clientY: 400 });
      dispatchTouch('touchend', area, { clientX: 140, clientY: 400 });
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // 5. Body overflow hidden (modal/sheet open)
    document.body.style.overflow = 'hidden';
    act(() => {
      dispatchTouch('touchstart', area, { clientX: 100, clientY: 50 });
      dispatchTouch('touchmove', area, { clientX: 100, clientY: 350 });
      dispatchTouch('touchend', area, { clientX: 100, clientY: 350 });
    });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('supports desktop primary-button mouse drag pull-to-refresh and ignores right-click or horizontal drag', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { getByTestId } = render(<Harness enabled onRefresh={onRefresh} />);
    const area = getByTestId('ptr-area');

    // Right-click drag is ignored
    act(() => {
      area.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, button: 2, buttons: 2, clientX: 100, clientY: 50 }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, button: 2, buttons: 2, clientX: 100, clientY: 350 }),
      );
      window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 2, buttons: 0 }));
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // Horizontal mouse drag (text selection) is ignored
    act(() => {
      area.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1, clientX: 50, clientY: 100 }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, button: 0, buttons: 1, clientX: 150, clientY: 112 }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, button: 0, buttons: 1, clientX: 150, clientY: 380 }),
      );
      window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, buttons: 0 }));
    });
    expect(onRefresh).not.toHaveBeenCalled();

    // Full vertical primary-button drag triggers refresh
    act(() => {
      area.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1, clientX: 100, clientY: 50 }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, button: 0, buttons: 1, clientX: 100, clientY: 340 }),
      );
    });
    expect(latestState.phase).toBe('ready');

    act(() => {
      window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, buttons: 0 }));
    });
    expect(latestState.phase).toBe('refreshing');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(latestState.phase).toBe('idle');
    });
    expect(document.body.style.userSelect).toBe('');
  });
});
