import { useState } from 'react';

// TradFi 27 dedicated 2-char gradient badges (screen_logic_analysis.md §4.3)
const TRADFI_GRADIENTS: Record<string, { label: string; from: string; to: string }> = {
  SKHYNIX: { label: 'SK', from: '#dc2626', to: '#f97316' },
  SAMSUNG: { label: 'SS', from: '#1d4ed8', to: '#3b82f6' },
  HYUNDAI: { label: 'HD', from: '#0f766e', to: '#14b8a6' },
  NVDA: { label: 'NV', from: '#15803d', to: '#22c55e' },
  TSLA: { label: 'TS', from: '#b91c1c', to: '#ef4444' },
  AAPL: { label: 'AP', from: '#334155', to: '#64748b' },
  MSFT: { label: 'MS', from: '#0369a1', to: '#38bdf8' },
  AMZN: { label: 'AZ', from: '#b45309', to: '#f59e0b' },
  GOOGL: { label: 'GO', from: '#2563eb', to: '#60a5fa' },
  META: { label: 'MT', from: '#1d4ed8', to: '#6366f1' },
  AMD: { label: 'AM', from: '#991b1b', to: '#ef4444' },
  INTC: { label: 'IN', from: '#1e40af', to: '#3b82f6' },
  NFLX: { label: 'NF', from: '#991b1b', to: '#dc2626' },
  COIN: { label: 'CB', from: '#1d4ed8', to: '#2563eb' },
  MSTR: { label: 'MR', from: '#b91c1c', to: '#f97316' },
  PLTR: { label: 'PL', from: '#1e293b', to: '#475569' },
  AVGO: { label: 'AV', from: '#9f1239', to: '#e11d48' },
  TSM: { label: 'TM', from: '#991b1b', to: '#dc2626' },
  SOXL: { label: 'SX', from: '#6d28d9', to: '#8b5cf6' },
  SOXS: { label: 'XS', from: '#7c2d12', to: '#ea580c' },
  KORU: { label: 'KR', from: '#1e3a8a', to: '#2563eb' },
  XAU: { label: 'AU', from: '#a16207', to: '#eab308' },
  XAG: { label: 'AG', from: '#475569', to: '#94a3b8' },
  WTI: { label: 'WT', from: '#374151', to: '#6b7280' },
  SPX: { label: 'SP', from: '#0f766e', to: '#0ea5e9' },
  NDX: { label: 'ND', from: '#4338ca', to: '#6366f1' },
  QQQ: { label: 'QQ', from: '#4338ca', to: '#818cf8' },
  SPY: { label: 'SY', from: '#047857', to: '#10b981' },
  EUR: { label: 'EU', from: '#1d4ed8', to: '#3b82f6' },
};

function hashHue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) % 360;
  }
  return Math.abs(h);
}

export interface SymbolBadgeProps {
  symbol: string;
  size?: 'sm' | 'md';
  disableExternalIcon?: boolean;
}

export function SymbolBadge({
  symbol,
  size = 'md',
  disableExternalIcon = false,
}: SymbolBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const clean = symbol.toUpperCase().replace('/', '');
  const base = clean.endsWith('USDT') && clean.length > 4 ? clean.slice(0, -4) : clean;

  const tradfi = TRADFI_GRADIENTS[base];
  const sizeClass = size === 'sm' ? 'ds-symbol-badge--sm' : '';

  if (tradfi) {
    return (
      <span
        className={`ds-symbol-badge ${sizeClass}`.trim()}
        style={{ background: `linear-gradient(135deg, ${tradfi.from}, ${tradfi.to})` }}
        aria-hidden="true"
      >
        {tradfi.label}
      </span>
    );
  }

  const hue = hashHue(base);
  const fallbackBg = `linear-gradient(135deg, hsl(${hue}, 58%, 42%), hsl(${(hue + 28) % 360}, 64%, 52%))`;
  const shortLabel = base.slice(0, 3);

  if (disableExternalIcon || imgFailed) {
    return (
      <span
        className={`ds-symbol-badge ${sizeClass}`.trim()}
        style={{ background: fallbackBg }}
        aria-hidden="true"
      >
        {shortLabel}
      </span>
    );
  }

  const iconUrl = `https://assets.coincap.io/assets/icons/${base.toLowerCase()}@2x.png`;

  return (
    <span
      className={`ds-symbol-badge ${sizeClass}`.trim()}
      style={{ background: fallbackBg }}
      aria-hidden="true"
    >
      <img
        src={iconUrl}
        alt=""
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    </span>
  );
}
