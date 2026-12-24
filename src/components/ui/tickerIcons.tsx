import React from 'react';

export interface CryptoTickerIconEntry {
  bg: string;
  glyph: React.ReactNode;
}

/**
 * Cleanroom local inline SVG glyphs for the top 28 crypto assets.
 * Zero external CDN fetches, crisp at 28px and 36px in both Light and Dark themes.
 */
export const CRYPTO_TICKER_ICONS: Readonly<Record<string, CryptoTickerIconEntry>> = {
  BTC: {
    bg: '#e68619',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M14.2 8.2v2.1m3.3-2.1v2.1m-3.3 11.4v2.1m3.3-2.1v2.1M11.6 10.6h6.4a2.7 2.7 0 0 1 0 5.4h-6.4m0 0h7.1a2.9 2.9 0 0 1 0 5.8h-7.1m1.7-11.2v11.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  ETH: {
    bg: '#556ee6',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <polygon points="16,6.5 22.2,16.2 16,19.8 9.8,16.2" fill="#ffffff" fillOpacity="0.92" />
        <polygon points="16,6.5 22.2,16.2 16,19.8" fill="#ffffff" />
        <polygon points="16,21.5 22.2,17.8 16,25.5 9.8,17.8" fill="#ffffff" fillOpacity="0.82" />
      </svg>
    ),
  },
  SOL: {
    bg: '#161b26',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path d="M9.6 10.3h11.6l1.8-2.2H11.4l-1.8 2.2Z" fill="#5eead4" />
        <path d="M22.4 17.1H10.8L9 14.9h11.6l1.8 2.2Z" fill="#818cf8" />
        <path d="M9.6 23.9h11.6l1.8-2.2H11.4l-1.8 2.2Z" fill="#c084fc" />
      </svg>
    ),
  },
  BNB: {
    bg: '#c98e0b',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M16 7.4l4.1 4.1-1.9 1.9L16 11.2l-2.2 2.2-1.9-1.9L16 7.4Zm0 17.2l-4.1-4.1 1.9-1.9 2.2 2.2 2.2-2.2 1.9 1.9-4.1 4.1ZM7.4 16l2.3-2.3 2.3 2.3-2.3 2.3L7.4 16Zm12.6 0l2.3-2.3 2.3 2.3-2.3 2.3L20 16Zm-4-2.4L18.4 16 16 18.4 13.6 16 16 13.6Z"
          fill="#ffffff"
        />
      </svg>
    ),
  },
  XRP: {
    bg: '#1e2430',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M9.2 9.5l4.6 4.4a3.1 3.1 0 0 0 4.4 0l4.6-4.4M9.2 22.5l4.6-4.4a3.1 3.1 0 0 1 4.4 0l4.6 4.4"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  DOGE: {
    bg: '#a88420',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M12.2 9.5h4.2a6.5 6.5 0 0 1 0 13h-4.2V9.5Zm-2.4 6.5h7.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  ADA: {
    bg: '#0033ad',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <circle cx="16" cy="16" r="2.2" fill="#ffffff" />
        <circle cx="16" cy="10.2" r="1.45" fill="#ffffff" />
        <circle cx="16" cy="21.8" r="1.45" fill="#ffffff" />
        <circle cx="11" cy="13.1" r="1.45" fill="#ffffff" />
        <circle cx="21" cy="13.1" r="1.45" fill="#ffffff" />
        <circle cx="11" cy="18.9" r="1.45" fill="#ffffff" />
        <circle cx="21" cy="18.9" r="1.45" fill="#ffffff" />
        <circle cx="16" cy="6.8" r="0.95" fill="#ffffff" fillOpacity="0.72" />
        <circle cx="16" cy="25.2" r="0.95" fill="#ffffff" fillOpacity="0.72" />
        <circle cx="8" cy="16" r="0.95" fill="#ffffff" fillOpacity="0.72" />
        <circle cx="24" cy="16" r="0.95" fill="#ffffff" fillOpacity="0.72" />
      </svg>
    ),
  },
  AVAX: {
    bg: '#d93238',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path d="M14.7 9.2L8.4 21.5h4.2l4.4-8.4-2.3-3.9Z" fill="#ffffff" />
        <path d="M18.6 15.8l-2.9 5.7h7.9l-2.8-5.7a1.25 1.25 0 0 0-2.2 0Z" fill="#ffffff" />
      </svg>
    ),
  },
  LINK: {
    bg: '#2a5ada',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <polygon
          points="16,7.6 23.2,11.8 23.2,20.2 16,24.4 8.8,20.2 8.8,11.8"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  DOT: {
    bg: '#d4006f',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <ellipse cx="16" cy="8.5" rx="2.6" ry="1.8" fill="#ffffff" />
        <ellipse cx="16" cy="23.5" rx="2.6" ry="1.8" fill="#ffffff" />
        <ellipse cx="9.6" cy="12.2" rx="1.8" ry="2.6" transform="rotate(-30 9.6 12.2)" fill="#ffffff" />
        <ellipse cx="22.4" cy="19.8" rx="1.8" ry="2.6" transform="rotate(-30 22.4 19.8)" fill="#ffffff" />
        <ellipse cx="22.4" cy="12.2" rx="1.8" ry="2.6" transform="rotate(30 22.4 12.2)" fill="#ffffff" />
        <ellipse cx="9.6" cy="19.8" rx="1.8" ry="2.6" transform="rotate(30 9.6 19.8)" fill="#ffffff" />
      </svg>
    ),
  },
  SUI: {
    bg: '#2b7de9',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M16 7.2c3.8 4.8 6.4 8.1 6.4 11.4a6.4 6.4 0 1 1-12.8 0c0-3.3 2.6-6.6 6.4-11.4Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M12.3 18.6c1.2-1.4 2.7-1.4 3.7 0s2.5 1.4 3.7 0"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  TRX: {
    bg: '#cf2528',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M8.8 9.2l14.6 2.8-8.2 12-6.4-14.8Zm0 0l7.4 6.2 7.2-3.4m-7.2 3.4l-1 8.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  TON: {
    bg: '#0077b6',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M9.6 10.6h12.8a1.2 1.2 0 0 1 1 1.8L16 24.4l-7.4-12a1.2 1.2 0 0 1 1-1.8Zm6.4 0v13.8"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  LTC: {
    bg: '#345d9d',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M15.4 9L12 22.5h9.2M10.4 16.8l7.2-2.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  BCH: {
    bg: '#0a8a63',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <g transform="rotate(-12 16 16)">
          <path
            d="M14.2 8.6v2m3.2-2v2m-3.2 10.8v2m3.2-2v2M11.8 11h6a2.5 2.5 0 0 1 0 5h-6m0 0h6.6a2.7 2.7 0 0 1 0 5.4h-6.6m1.6-10.4v10.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    ),
  },
  NEAR: {
    bg: '#181c24',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M10.2 22.4V9.8l11.6 12.6V9.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  APT: {
    bg: '#161d29',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M8.5 11.4h8.2l1.6-2h5.2M8.5 16.2h5.5l1.6-2h7.9M8.5 21h9.6l1.6-2h3.8"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  ARB: {
    bg: '#213147',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <polygon
          points="16,7.5 23.2,11.6 23.2,20.4 16,24.5 8.8,20.4 8.8,11.6"
          fill="none"
          stroke="#93c5fd"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 20.8l3.5-8.6 3.5 8.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  OP: {
    bg: '#dc0424',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <circle cx="12.2" cy="16.2" r="3.6" fill="none" stroke="#ffffff" strokeWidth="2.2" />
        <path
          d="M18.6 20v-7.6h2.7a2.2 2.2 0 0 1 0 4.4h-2.7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  UNI: {
    bg: '#cf1b70',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M11 10.5v6.2a5 5 0 0 0 10 0v-6.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="21" cy="9.2" r="1.4" fill="#ffffff" />
      </svg>
    ),
  },
  ATOM: {
    bg: '#2e3148',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <circle cx="16" cy="16" r="2.1" fill="#ffffff" />
        <ellipse cx="16" cy="16" rx="8.4" ry="3.4" fill="none" stroke="#ffffff" strokeWidth="1.5" />
        <ellipse
          cx="16"
          cy="16"
          rx="8.4"
          ry="3.4"
          transform="rotate(60 16 16)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.5"
        />
        <ellipse
          cx="16"
          cy="16"
          rx="8.4"
          ry="3.4"
          transform="rotate(-60 16 16)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.5"
        />
      </svg>
    ),
  },
  FIL: {
    bg: '#0073c4',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M19.8 9.2c-2.6 0-3.4 2.4-4 6.8-.6 4.4-1.4 6.8-3.8 6.8M11.6 13.8l9.2 1.2M11 17.6l9.2 1.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  PEPE: {
    bg: '#2d7a36',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <ellipse cx="12.5" cy="13.2" rx="2.4" ry="2.2" fill="#ffffff" />
        <ellipse cx="19.5" cy="13.2" rx="2.4" ry="2.2" fill="#ffffff" />
        <circle cx="13" cy="13.3" r="1.05" fill="#16331b" />
        <circle cx="20" cy="13.3" r="1.05" fill="#16331b" />
        <path
          d="M9.8 19.6c3.8 1.8 8.6 1.8 12.4 0"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  SHIB: {
    bg: '#c83226',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M10.2 10.2l3.4 3.2h4.8l3.4-3.2 1 6.4c0 3.7-3 6.4-6.8 6.4s-6.8-2.7-6.8-6.4l1-6.4Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="13.6" cy="16.4" r="1.1" fill="#ffffff" />
        <circle cx="18.4" cy="16.4" r="1.1" fill="#ffffff" />
      </svg>
    ),
  },
  WIF: {
    bg: '#7a4b2c',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M9.6 17.5a6.4 6.4 0 0 1 12.8 0v2.3H9.6v-2.3Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path d="M8.5 19.8h15" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" />
        <circle cx="16" cy="9.4" r="1.8" fill="#ffffff" />
      </svg>
    ),
  },
  AAVE: {
    bg: '#5c44b5',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M10.4 22.5L16 9.2l5.6 13.3M11.6 17.6h6.4"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  ETC: {
    bg: '#2a7c45',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <polygon points="16,7 22,15.6 16,13.2 10,15.6" fill="#ffffff" />
        <polygon points="16,25 22,16.8 16,19.2 10,16.8" fill="#ffffff" fillOpacity="0.88" />
        <polygon points="16,14.6 20.6,16.2 16,17.8 11.4,16.2" fill="#ffffff" fillOpacity="0.68" />
      </svg>
    ),
  },
  POL: {
    bg: '#6d3fd4',
    glyph: (
      <svg viewBox="0 0 32 32" aria-hidden="true" className="ds-symbol-badge-svg">
        <path
          d="M11.4 13.2l3.8-2.2 3.8 2.2v4.4l-3.8 2.2-3.8-2.2m9.2-4.4l2.8 1.6v4.4l-3.8 2.2-2.6-1.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
};
