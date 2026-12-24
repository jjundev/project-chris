import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  BotPausedIcon,
  BotRunningIcon,
  BrandBookmarkIcon,
  BrandStarIcon,
  EmergencyShieldIcon,
  InflectionWaveIcon,
  Select,
  Skeleton,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TopBar,
  TrendFollowingIcon,
  ZoneRecoveryIcon,
} from '@/components/ui';
import {
  getSymbolAssetShape,
  normalizeTickerBase,
} from '@/features/markets/marketCatalog';

const originalMatchMedia = window.matchMedia;

function mockViewportDesktop(isDesktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: originalMatchMedia,
  });
});

describe('Select component', () => {
  const OPTIONS = [
    { value: 'default', label: '기본순' },
    { value: 'name', label: '이름순' },
    { value: 'price_desc', label: '가격 높은순' },
    { value: 'change_desc', label: '등락률 높은순' },
  ] as const;

  it('opens desktop popover listbox, supports mouse selection, and preserves label association', () => {
    mockViewportDesktop(true);
    const onChange = vi.fn();

    render(
      <Select
        id="sort-select"
        label="정렬 기준"
        value="default"
        options={OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByLabelText('정렬 기준');
    expect(trigger).toHaveAttribute('role', 'combobox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('기본순');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();

    const priceOption = screen.getByRole('option', { name: '가격 높은순' });
    fireEvent.click(priceOption);

    expect(onChange).toHaveBeenCalledWith('price_desc');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, End, Home, Enter, Escape) and outside click', () => {
    mockViewportDesktop(true);
    const onChange = vi.fn();

    render(
      <Select
        ariaLabel="정렬 기준"
        value="default"
        options={OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: '정렬 기준' });

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'End' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('change_desc');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('opens inside BottomSheet on mobile viewports (<768px)', () => {
    mockViewportDesktop(false);
    const onChange = vi.fn();

    render(
      <Select
        ariaLabel="정렬 기준"
        sheetTitle="정렬 기준 선택"
        value="default"
        options={OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: '정렬 기준' });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('정렬 기준 선택')).toBeInTheDocument();

    const nameOption = screen.getByRole('option', { name: '이름순' });
    fireEvent.click(nameOption);

    expect(onChange).toHaveBeenCalledWith('name');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Skeleton components', () => {
  it('announces loading status with aria-busy and renders shimmer blocks', () => {
    const { container } = render(
      <SkeletonStatus label="종목 목록을 불러오고 있어요">
        <Skeleton height={24} />
        <SkeletonListRows count={4} />
      </SkeletonStatus>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('종목 목록을 불러오고 있어요')).toHaveClass('ds-sr-only');
    expect(container.querySelectorAll('.ds-skeleton-row')).toHaveLength(4);
    expect(container.querySelectorAll('.ds-skeleton').length).toBeGreaterThan(4);
  });
});

describe('BrandIcons', () => {
  it('renders custom signature SVGs with aria-hidden and state modifiers', () => {
    const { container } = render(
      <div>
        <BrandStarIcon filled />
        <BrandStarIcon filled={false} />
        <BrandBookmarkIcon active />
        <BrandBookmarkIcon active={false} />
        <ZoneRecoveryIcon />
        <TrendFollowingIcon />
        <BotRunningIcon />
        <BotPausedIcon />
        <EmergencyShieldIcon />
        <InflectionWaveIcon />
      </div>,
    );

    const svgs = container.querySelectorAll('svg.ds-brand-icon');
    expect(svgs).toHaveLength(10);
    svgs.forEach((svg) => {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    });
    expect(container.querySelector('.ds-brand-icon--filled')).toBeInTheDocument();
    expect(container.querySelector('.ds-brand-icon--active')).toBeInTheDocument();
  });
});

describe('SymbolBadge & ticker normalization', () => {
  it('normalizes multiplier prefixes and aliases accurately', () => {
    expect(normalizeTickerBase('BTCUSDT')).toBe('BTC');
    expect(normalizeTickerBase('1000PEPEUSDT')).toBe('PEPE');
    expect(normalizeTickerBase('1000SHIBUSDT')).toBe('SHIB');
    expect(normalizeTickerBase('XBTUSDT')).toBe('BTC');
    expect(normalizeTickerBase('MATICUSDT')).toBe('POL');
    expect(normalizeTickerBase('SP500USDT')).toBe('SPX');
    expect(getSymbolAssetShape('BTC')).toBe('crypto');
    expect(getSymbolAssetShape('NVDA')).toBe('equity');
    expect(getSymbolAssetShape('XAU')).toBe('commodity');
  });

  it('renders zero external image tags, uses local SVGs for major crypto, and classifies asset silhouettes', () => {
    const { container, rerender } = render(<SymbolBadge symbol="1000PEPEUSDT" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg.ds-symbol-badge-svg')).toBeInTheDocument();
    const badge = container.querySelector('.ds-symbol-badge');
    expect(badge).toHaveAttribute('data-ticker', 'PEPE');
    expect(badge).toHaveAttribute('data-asset-shape', 'crypto');
    expect(badge).toHaveClass('ds-symbol-badge--crypto');

    rerender(<SymbolBadge symbol="NVDAUSDT" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.ds-symbol-badge')).toHaveClass('ds-symbol-badge--equity');
    expect(container.querySelector('.ds-symbol-badge')).toHaveTextContent('NV');

    rerender(<SymbolBadge symbol="XAUUSDT" />);
    expect(container.querySelector('.ds-symbol-badge')).toHaveClass('ds-symbol-badge--commodity');
    expect(container.querySelector('.ds-symbol-badge')).toHaveTextContent('AU');

    // Dynamic prop change from unlisted symbol -> major crypto resets cleanly
    rerender(<SymbolBadge symbol="UNLISTEDCOINUSDT" />);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('.ds-symbol-badge')).toHaveTextContent('UNL');

    rerender(<SymbolBadge symbol="BTCUSDT" />);
    expect(container.querySelector('svg.ds-symbol-badge-svg')).toBeInTheDocument();
    expect(container.querySelector('.ds-symbol-badge')).toHaveAttribute('data-ticker', 'BTC');
  });
});

describe('TopBar component', () => {
  it('wraps primitive titles in .ds-topbar-title-text and renders JSX titles directly for flex alignment', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <TopBar title="시스템 건전성·원장 대조" />
      </MemoryRouter>,
    );

    const textSpan = container.querySelector('h1.ds-topbar-title > .ds-topbar-title-text');
    expect(textSpan).toBeInTheDocument();
    expect(textSpan).toHaveTextContent('시스템 건전성·원장 대조');

    rerender(
      <MemoryRouter>
        <TopBar
          title={
            <span className="zr-symbol-topbar-title">
              <SymbolBadge symbol="ETHUSDT" size="sm" />
              <span className="zr-symbol-topbar-meta">
                <span className="zr-symbol-topbar-name">ETH/USDT</span>
              </span>
            </span>
          }
        />
      </MemoryRouter>,
    );

    expect(container.querySelector('.ds-topbar-title-text')).toBeNull();
    expect(container.querySelector('h1.ds-topbar-title > .zr-symbol-topbar-title')).toBeInTheDocument();
    expect(screen.getByText('ETH/USDT')).toHaveClass('zr-symbol-topbar-name');
  });
});
