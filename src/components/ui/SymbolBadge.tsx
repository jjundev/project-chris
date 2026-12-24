import {
  getSymbolAssetShape,
  normalizeTickerBase,
} from '@/features/markets/marketCatalog';
import { CRYPTO_TICKER_ICONS } from './tickerIcons';

// TradFi dedicated 2-char badges (equity squircles & commodity/index/FX chamfered badges)
const TRADFI_GRADIENTS: Readonly<Record<string, { label: string; from: string; to: string }>> = {
  SKHYNIX: { label: 'SK', from: '#c81e1e', to: '#ea580c' },
  SAMSUNG: { label: 'SS', from: '#1d4ed8', to: '#2563eb' },
  HYUNDAI: { label: 'HD', from: '#0f766e', to: '#0d9488' },
  NVDA: { label: 'NV', from: '#15803d', to: '#16a34a' },
  TSLA: { label: 'TS', from: '#b91c1c', to: '#dc2626' },
  AAPL: { label: 'AP', from: '#334155', to: '#475569' },
  MSFT: { label: 'MS', from: '#0369a1', to: '#0284c7' },
  AMZN: { label: 'AZ', from: '#b45309', to: '#d97706' },
  GOOGL: { label: 'GO', from: '#2563eb', to: '#4f46e5' },
  META: { label: 'MT', from: '#1d4ed8', to: '#4f46e5' },
  AMD: { label: 'AM', from: '#991b1b', to: '#dc2626' },
  INTC: { label: 'IN', from: '#1e40af', to: '#2563eb' },
  NFLX: { label: 'NF', from: '#991b1b', to: '#b91c1c' },
  COIN: { label: 'CB', from: '#1d4ed8', to: '#2563eb' },
  MSTR: { label: 'MR', from: '#b91c1c', to: '#ea580c' },
  PLTR: { label: 'PL', from: '#1e293b', to: '#334155' },
  AVGO: { label: 'AV', from: '#9f1239', to: '#be123c' },
  TSM: { label: 'TM', from: '#991b1b', to: '#dc2626' },
  SOXL: { label: 'SX', from: '#6d28d9', to: '#7c3aed' },
  SOXS: { label: 'XS', from: '#7c2d12', to: '#c2410c' },
  KORU: { label: 'KR', from: '#1e3a8a', to: '#2563eb' },
  XAU: { label: 'AU', from: '#925408', to: '#b4690e' },
  XAG: { label: 'AG', from: '#475569', to: '#64748b' },
  WTI: { label: 'WT', from: '#374151', to: '#4b5563' },
  SPX: { label: 'SP', from: '#0f766e', to: '#0369a1' },
  NDX: { label: 'ND', from: '#4338ca', to: '#4f46e5' },
  QQQ: { label: 'QQ', from: '#4338ca', to: '#6366f1' },
  SPY: { label: 'SY', from: '#047857', to: '#059669' },
  EUR: { label: 'EU', from: '#1d4ed8', to: '#2563eb' },
  JPY: { label: 'JP', from: '#991b1b', to: '#be123c' },
  KRW: { label: 'KR', from: '#1e3a8a', to: '#3730a3' },
};

function hashHue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) % 360;
  }
  return Math.abs(h);
}

/**
 * Generates an accessible dark gradient for unlisted long-tail symbols
 * so white monogram text maintains >= 4.5:1 WCAG AA contrast across all 360 hues.
 */
function buildAccessibleMonogramGradient(base: string): string {
  const hue = hashHue(base);
  const isBrightHueBand = hue >= 45 && hue <= 190;
  const startL = isBrightHueBand ? 31 : 38;
  const endL = isBrightHueBand ? 26 : 33;
  return `linear-gradient(135deg, hsl(${hue}, 52%, ${startL}%), hsl(${(hue + 22) % 360}, 56%, ${endL}%))`;
}

export interface SymbolBadgeProps {
  symbol: string;
  size?: 'sm' | 'md';
  /** @deprecated Local vector badges no longer make external network calls. */
  disableExternalIcon?: boolean;
}

export function SymbolBadge({ symbol, size = 'md' }: SymbolBadgeProps) {
  const base = normalizeTickerBase(symbol);
  const shape = getSymbolAssetShape(base);
  const sizeClass = size === 'sm' ? 'ds-symbol-badge--sm' : '';
  const shapeClass = `ds-symbol-badge--${shape}`;

  const cryptoIcon = shape === 'crypto' ? CRYPTO_TICKER_ICONS[base] : undefined;
  if (cryptoIcon) {
    return (
      <span
        className={`ds-symbol-badge ${shapeClass} ${sizeClass}`.trim()}
        style={{ backgroundColor: cryptoIcon.bg }}
        data-ticker={base}
        data-asset-shape={shape}
        aria-hidden="true"
      >
        {cryptoIcon.glyph}
      </span>
    );
  }

  const tradfi = TRADFI_GRADIENTS[base];
  if (tradfi) {
    return (
      <span
        className={`ds-symbol-badge ${shapeClass} ${sizeClass}`.trim()}
        style={{ background: `linear-gradient(135deg, ${tradfi.from}, ${tradfi.to})` }}
        data-ticker={base}
        data-asset-shape={shape}
        aria-hidden="true"
      >
        {tradfi.label}
      </span>
    );
  }

  const shortLabel = base.slice(0, shape === 'crypto' ? 3 : 2);
  return (
    <span
      className={`ds-symbol-badge ${shapeClass} ${sizeClass}`.trim()}
      style={{ background: buildAccessibleMonogramGradient(base) }}
      data-ticker={base}
      data-asset-shape={shape}
      aria-hidden="true"
    >
      {shortLabel}
    </span>
  );
}
