import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, fireEvent } from '@testing-library/react';
import {
  computeOverlayThumbMetrics,
  computeScrollTopFromTrackOffset,
  DEFAULT_MIN_THUMB_HEIGHT,
} from '@/app/scrollbarMetrics';
import { OverlayScrollbar } from '@/app/OverlayScrollbar';

function setViewportMetrics(opts: {
  innerHeight: number;
  scrollHeight: number;
  scrollY?: number;
}) {
  Object.defineProperty(window, 'innerHeight', {
    value: opts.innerHeight,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(window, 'scrollY', {
    value: opts.scrollY ?? 0,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    value: opts.innerHeight,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    value: opts.scrollHeight,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(document.body, 'scrollHeight', {
    value: opts.scrollHeight,
    writable: true,
    configurable: true,
  });
}

describe('scrollbarMetrics helpers', () => {
  it('returns visible: false when there is no vertical overflow', () => {
    expect(
      computeOverlayThumbMetrics({
        scrollTop: 0,
        scrollHeight: 800,
        clientHeight: 800,
        trackHeight: 792,
      }),
    ).toEqual({ visible: false, height: 0, top: 0 });
  });

  it('computes proportional thumb height and position across top, middle, and bottom', () => {
    const topMetrics = computeOverlayThumbMetrics({
      scrollTop: 0,
      scrollHeight: 2000,
      clientHeight: 500,
      trackHeight: 400,
    });
    expect(topMetrics).toEqual({ visible: true, height: 100, top: 0 });

    const midMetrics = computeOverlayThumbMetrics({
      scrollTop: 750,
      scrollHeight: 2000,
      clientHeight: 500,
      trackHeight: 400,
    });
    expect(midMetrics).toEqual({ visible: true, height: 100, top: 150 });

    const bottomMetrics = computeOverlayThumbMetrics({
      scrollTop: 1500,
      scrollHeight: 2000,
      clientHeight: 500,
      trackHeight: 400,
    });
    expect(bottomMetrics).toEqual({ visible: true, height: 100, top: 300 });
  });

  it('clamps very small thumbs to the minimum grabbable height', () => {
    const metrics = computeOverlayThumbMetrics({
      scrollTop: 0,
      scrollHeight: 50000,
      clientHeight: 500,
      trackHeight: 400,
    });
    expect(metrics.visible).toBe(true);
    expect(metrics.height).toBe(DEFAULT_MIN_THUMB_HEIGHT);
  });

  it('maps track offsets back to clamped scrollTop values', () => {
    expect(
      computeScrollTopFromTrackOffset({
        pointerOffsetY: -20,
        trackHeight: 400,
        thumbHeight: 100,
        maxScrollTop: 1500,
      }),
    ).toBe(0);

    expect(
      computeScrollTopFromTrackOffset({
        pointerOffsetY: 150,
        trackHeight: 400,
        thumbHeight: 100,
        maxScrollTop: 1500,
      }),
    ).toBe(750);

    expect(
      computeScrollTopFromTrackOffset({
        pointerOffsetY: 500,
        trackHeight: 400,
        thumbHeight: 100,
        maxScrollTop: 1500,
      }),
    ).toBe(1500);
  });
});

describe('OverlayScrollbar component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    delete document.documentElement.dataset.customScrollbar;
    document.body.style.overflow = '';
    document.body.style.userSelect = '';
    setViewportMetrics({ innerHeight: 600, scrollHeight: 1800, scrollY: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete document.documentElement.dataset.customScrollbar;
    document.body.style.overflow = '';
    document.body.style.userSelect = '';
  });

  it('keeps native overlay scrollbars untouched when native scrollbar width is 0', () => {
    const { container } = render(
      <OverlayScrollbar measureScrollbarWidth={() => 0} />,
    );
    expect(document.documentElement.dataset.customScrollbar).toBeUndefined();
    expect(container.querySelector('[data-overlay-scrollbar="true"]')).toBeNull();
  });

  it('does not render thumb when page fits inside viewport without overflow', () => {
    setViewportMetrics({ innerHeight: 800, scrollHeight: 800, scrollY: 0 });
    const { container } = render(
      <OverlayScrollbar measureScrollbarWidth={() => 15} />,
    );
    expect(document.documentElement.dataset.customScrollbar).toBe('true');
    expect(container.querySelector('[data-overlay-scrollbar="true"]')).toBeNull();
  });

  it('shows overlay thumb on scroll and auto-hides after 900ms on classic scrollbar OSes', () => {
    const { container, unmount } = render(
      <OverlayScrollbar measureScrollbarWidth={() => 15} />,
    );

    expect(document.documentElement.dataset.customScrollbar).toBe('true');
    const track = container.querySelector('[data-overlay-scrollbar="true"]');
    expect(track).not.toBeNull();
    expect(track?.getAttribute('data-visible')).toBe('false');

    act(() => {
      setViewportMetrics({ innerHeight: 600, scrollHeight: 1800, scrollY: 300 });
      window.dispatchEvent(new Event('scroll'));
    });

    expect(track?.getAttribute('data-visible')).toBe('true');

    act(() => {
      vi.advanceTimersByTime(950);
    });

    expect(track?.getAttribute('data-visible')).toBe('false');

    unmount();
    expect(document.documentElement.dataset.customScrollbar).toBeUndefined();
  });

  it('hides overlay thumb immediately when body scroll is locked by a modal or sheet', async () => {
    const { container } = render(
      <OverlayScrollbar measureScrollbarWidth={() => 15} />,
    );
    expect(container.querySelector('[data-overlay-scrollbar="true"]')).not.toBeNull();

    await act(async () => {
      document.body.style.overflow = 'hidden';
      await Promise.resolve();
    });

    expect(container.querySelector('[data-overlay-scrollbar="true"]')).toBeNull();

    await act(async () => {
      document.body.style.overflow = '';
      await Promise.resolve();
    });

    expect(container.querySelector('[data-overlay-scrollbar="true"]')).not.toBeNull();
  });

  it('scrubs window scroll position when dragging the thumb and restores userSelect on release', () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = render(
      <OverlayScrollbar measureScrollbarWidth={() => 15} />,
    );

    const track = container.querySelector('[data-overlay-scrollbar="true"]') as HTMLElement;
    const thumb = container.querySelector('.zr-overlay-scrollbar-thumb') as HTMLElement;
    expect(track).not.toBeNull();
    expect(thumb).not.toBeNull();

    const dispatchPointer = (
      target: Element,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      clientY: number,
    ) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientY,
      });
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      act(() => {
        fireEvent(target, ev);
      });
    };

    dispatchPointer(thumb, 'pointerdown', 20);
    expect(track.getAttribute('data-dragging')).toBe('true');
    expect(document.body.style.userSelect).toBe('none');

    dispatchPointer(track, 'pointermove', 120);
    expect(scrollToSpy).toHaveBeenCalled();
    const lastCall = scrollToSpy.mock.calls[scrollToSpy.mock.calls.length - 1][0] as ScrollToOptions;
    expect(lastCall.behavior).toBe('auto');
    expect(typeof lastCall.top).toBe('number');
    expect((lastCall.top ?? 0) > 0).toBe(true);

    dispatchPointer(track, 'pointerup', 120);
    expect(track.getAttribute('data-dragging')).toBe('false');
    expect(document.body.style.userSelect).toBe('');
  });
});
