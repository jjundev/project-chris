import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  BottomSheet,
  ChartHelperBubble,
  PriceFlash,
  RollingNumber,
} from '@/components/ui';
import { UserPreferencesProvider } from '@/core/preferences/UserPreferencesContext';
import { STORAGE_KEYS } from '@/core/storage/storageKeys';

describe('Phase 3 UI motion & helper components', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('RollingNumber', () => {
    it('preserves exact textContent at rest and during directional rolling transition', () => {
      const { rerender, container } = render(
        <UserPreferencesProvider>
          <RollingNumber value="+120.45" data-testid="hero-pnl" />
        </UserPreferencesProvider>,
      );

      expect(screen.getByTestId('hero-pnl')).toHaveTextContent('+120.45');
      expect(container.querySelector('.ds-roll-track')).toBeNull();

      // Increase value -> upward reel with exact textContent preserved
      rerender(
        <UserPreferencesProvider>
          <RollingNumber value="+125.80" data-testid="hero-pnl" />
        </UserPreferencesProvider>,
      );
      expect(screen.getByTestId('hero-pnl')).toHaveTextContent('+125.80');
      expect(container.querySelectorAll('.ds-roll-track--up').length).toBeGreaterThan(0);

      // Decrease value -> downward reel
      rerender(
        <UserPreferencesProvider>
          <RollingNumber value="+119.10" data-testid="hero-pnl" />
        </UserPreferencesProvider>,
      );
      expect(screen.getByTestId('hero-pnl')).toHaveTextContent('+119.10');
      expect(container.querySelectorAll('.ds-roll-track--down').length).toBeGreaterThan(0);
    });

    it('detects up/down roll direction accurately for $-prefixed prices and signed amounts', () => {
      const { rerender, container } = render(
        <UserPreferencesProvider>
          <RollingNumber value="+$13.40" data-testid="hero-usd" />
        </UserPreferencesProvider>,
      );

      rerender(
        <UserPreferencesProvider>
          <RollingNumber value="+$18.90" data-testid="hero-usd" />
        </UserPreferencesProvider>,
      );
      expect(screen.getByTestId('hero-usd')).toHaveTextContent('+$18.90');
      expect(container.querySelectorAll('.ds-roll-track--up').length).toBeGreaterThan(0);

      rerender(
        <UserPreferencesProvider>
          <RollingNumber value="-$5.20" data-testid="hero-usd" />
        </UserPreferencesProvider>,
      );
      expect(screen.getByTestId('hero-usd')).toHaveTextContent('-$5.20');
      expect(container.querySelectorAll('.ds-roll-track--down').length).toBeGreaterThan(0);
    });

    it('renders statically when liveNumberMotionEnabled is OFF', () => {
      window.localStorage.setItem(
        STORAGE_KEYS.UI_PREFERENCES,
        JSON.stringify({ liveNumberMotionEnabled: false }),
      );

      const { rerender, container } = render(
        <UserPreferencesProvider>
          <RollingNumber value="100.00" data-testid="hero-price" />
        </UserPreferencesProvider>,
      );
      rerender(
        <UserPreferencesProvider>
          <RollingNumber value="105.50" data-testid="hero-price" />
        </UserPreferencesProvider>,
      );

      expect(screen.getByTestId('hero-price')).toHaveTextContent('105.50');
      expect(container.querySelector('.ds-roll-track')).toBeNull();
    });
  });

  describe('PriceFlash', () => {
    it('suppresses flash on initial mount and resetKey change, and flashes up/down on delta', () => {
      const { rerender, container } = render(
        <UserPreferencesProvider>
          <PriceFlash numericValue="100" resetKey="BTCUSDT">
            <span>100</span>
          </PriceFlash>
        </UserPreferencesProvider>,
      );

      const wrapper = container.querySelector('.ds-price-flash');
      expect(wrapper?.getAttribute('data-flash')).toBeNull();

      // Price rises -> up flash
      rerender(
        <UserPreferencesProvider>
          <PriceFlash numericValue="102" resetKey="BTCUSDT">
            <span>102</span>
          </PriceFlash>
        </UserPreferencesProvider>,
      );
      expect(wrapper?.getAttribute('data-flash')).toBe('up');

      // Price falls -> down flash
      rerender(
        <UserPreferencesProvider>
          <PriceFlash numericValue="99" resetKey="BTCUSDT">
            <span>99</span>
          </PriceFlash>
        </UserPreferencesProvider>,
      );
      expect(wrapper?.getAttribute('data-flash')).toBe('down');

      // Switching resetKey clears flash without false trigger
      rerender(
        <UserPreferencesProvider>
          <PriceFlash numericValue="2500" resetKey="ETHUSDT">
            <span>2500</span>
          </PriceFlash>
        </UserPreferencesProvider>,
      );
      expect(wrapper?.getAttribute('data-flash')).toBeNull();
    });
  });

  describe('ChartHelperBubble', () => {
    it('renders content with caret transform and closes via close button or Escape key', () => {
      const onClose = vi.fn();
      const { container } = render(
        <ChartHelperBubble
          open
          caretX={160}
          title="12-24 13:45 KST"
          onClose={onClose}
        >
          <span>시 100 · 종 105</span>
        </ChartHelperBubble>,
      );

      expect(screen.getByTestId('chart-helper-bubble')).toHaveTextContent('12-24 13:45 KST');
      expect(screen.getByTestId('chart-helper-bubble')).toHaveTextContent('시 100 · 종 105');

      const stem = container.querySelector('.ds-chart-helper-stem') as HTMLElement | null;
      expect(stem?.style.transform).toBe('translateX(160px)');

      fireEvent.click(screen.getByRole('button', { name: '말풍선 닫기' }));
      expect(onClose).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  describe('BottomSheet mobile swipe-down', () => {
    it('dismisses on downward swipe >= 88px on mobile viewport and ignores when dismissible={false}', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      const onClose = vi.fn();
      const { rerender } = render(
        <BottomSheet open onClose={onClose} title="테스트 시트">
          <div>내용</div>
        </BottomSheet>,
      );

      const header = document.querySelector('.ds-sheet-header') as HTMLElement;
      fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
      fireEvent.touchMove(header, { touches: [{ clientY: 210 }] });
      fireEvent.touchEnd(header);
      expect(onClose).toHaveBeenCalledTimes(1);

      // When dismissible={false}, swipe must not close
      rerender(
        <BottomSheet open onClose={onClose} title="잠긴 시트" dismissible={false}>
          <div>내용</div>
        </BottomSheet>,
      );
      const lockedHeader = document.querySelector('.ds-sheet-header') as HTMLElement;
      fireEvent.touchStart(lockedHeader, { touches: [{ clientY: 100 }] });
      fireEvent.touchMove(lockedHeader, { touches: [{ clientY: 250 }] });
      fireEvent.touchEnd(lockedHeader);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
