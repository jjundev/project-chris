import { useEffect, useRef, useState } from 'react';

export interface BrandIconProps {
  size?: number;
  className?: string;
  'aria-hidden'?: boolean;
}

export interface BrandStarIconProps extends BrandIconProps {
  filled?: boolean;
}

export interface BrandBookmarkIconProps extends BrandIconProps {
  active?: boolean;
}

const BASE_SVG_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function useActivationPop(active: boolean): boolean {
  const prevRef = useRef(active);
  const [popping, setPopping] = useState(false);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = active;
    if (!prev && active) {
      setPopping(true);
      const id = window.setTimeout(() => setPopping(false), 240);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [active]);

  return popping;
}

/**
 * Soft-corner 5-point brand star for favorites (Markets / SymbolDetail / Inflection).
 */
export function BrandStarIcon({
  size = 18,
  filled = false,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandStarIconProps) {
  const popping = useActivationPop(filled);
  const starPath =
    'M11.15 3.62c.35-.71 1.35-.71 1.7 0l2.14 4.34c.14.28.41.48.72.52l4.79.7c.78.11 1.09 1.07.53 1.62l-3.47 3.38c-.22.22-.33.53-.27.84l.82 4.77c.13.78-.68 1.37-1.38 1l-4.29-2.25a.94.94 0 0 0-.88 0l-4.29 2.25c-.7.37-1.51-.22-1.38-1l.82-4.77a.95.95 0 0 0-.27-.84L2.97 10.8c-.56-.55-.25-1.51.53-1.62l4.79-.7c.31-.04.58-.24.72-.52l2.14-4.34Z';

  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={[
        'ds-brand-icon',
        filled ? 'ds-brand-icon--filled' : '',
        popping ? 'ds-icon-pop' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden={ariaHidden}
    >
      <path
        d={starPath}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={1.75}
      />
    </svg>
  );
}

/**
 * Rounded ribbon bookmark with duotone tint for watchlist toggle.
 */
export function BrandBookmarkIcon({
  size = 18,
  active = false,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandBookmarkIconProps) {
  const popping = useActivationPop(active);
  const ribbonPath =
    'M6.25 4.75C6.25 3.78 7.03 3 8 3h8c.97 0 1.75.78 1.75 1.75v15.48c0 .65-.72 1.04-1.27.68L12 17.95l-4.48 2.96c-.55.36-1.27-.03-1.27-.68V4.75Z';

  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={[
        'ds-brand-icon',
        active ? 'ds-brand-icon--active' : '',
        popping ? 'ds-icon-pop' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden={ariaHidden}
    >
      <path
        d={ribbonPath}
        fill="currentColor"
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={1.75}
      />
      {active ? (
        <path
          d="M9.4 10.65l1.75 1.75 3.45-3.65"
          stroke="currentColor"
          strokeWidth={1.85}
        />
      ) : (
        <path
          d="M12 8.25v4.5M9.75 10.5h4.5"
          stroke="currentColor"
          strokeWidth={1.75}
        />
      )}
    </svg>
  );
}

/**
 * Zone Recovery emblem: horizontal recovery corridor with duotone zone band and bounce breakout.
 */
export function ZoneRecoveryIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <rect
        x="3.5"
        y="7.5"
        width="17"
        height="9"
        rx="2.5"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path
        d="M3.5 7.5h17M3.5 16.5h17"
        stroke="currentColor"
        strokeOpacity={0.45}
        strokeWidth={1.5}
      />
      <path
        d="M4.75 14.25L8.75 9.75L12.75 14.5L19.25 5.75"
        stroke="currentColor"
        strokeWidth={1.85}
      />
      <path
        d="M15.75 5.75h3.5v3.5"
        stroke="currentColor"
        strokeWidth={1.85}
      />
    </svg>
  );
}

/**
 * Trend Following emblem: smooth upward momentum trajectory with subtle area tint.
 */
export function TrendFollowingIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <path
        d="M4 17.5C7 17.2 8.8 13.4 11.8 12.6C14.8 11.8 16.6 9.2 19.75 6.25V18.5H4V17.5Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path
        d="M4 17.5C7 17.2 8.8 13.4 11.8 12.6C14.8 11.8 16.6 9.2 19.75 6.25"
        stroke="currentColor"
        strokeWidth={1.85}
      />
      <path
        d="M15.75 6.25h4v4"
        stroke="currentColor"
        strokeWidth={1.85}
      />
    </svg>
  );
}

/**
 * Bot Running emblem: soft duotone ring with rounded play indicator.
 */
export function BotRunningIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="currentColor"
        fillOpacity={0.15}
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <path
        d="M10.4 9.05c0-.62.68-1 1.21-.67l4.26 2.65c.5.31.5 1.03 0 1.34l-4.26 2.65c-.53.33-1.21-.05-1.21-.67V9.05Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Bot Paused emblem: soft duotone ring with rounded dual pause bars.
 */
export function BotPausedIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="currentColor"
        fillOpacity={0.15}
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <rect x="9.1" y="8.5" width="2.1" height="7" rx="1" fill="currentColor" />
      <rect x="12.8" y="8.5" width="2.1" height="7" rx="1" fill="currentColor" />
    </svg>
  );
}

/**
 * Emergency Shield emblem: rounded safety shield with exclamation alert.
 */
export function EmergencyShieldIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <path
        d="M12 3.25l7 2.8v5.55c0 4.5-2.95 7.9-7 9.15-4.05-1.25-7-4.65-7-9.15V6.05l7-2.8Z"
        fill="currentColor"
        fillOpacity={0.15}
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <path d="M12 8.4v4.4" stroke="currentColor" strokeWidth={1.9} />
      <circle cx="12" cy="15.8" r="1.05" fill="currentColor" />
    </svg>
  );
}

/**
 * Inflection Wave emblem: alternating pivot wave with marked high/low inflection nodes.
 */
export function InflectionWaveIcon({
  size = 20,
  className = '',
  'aria-hidden': ariaHidden = true,
}: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      {...BASE_SVG_PROPS}
      className={`ds-brand-icon ${className}`.trim()}
      aria-hidden={ariaHidden}
    >
      <path
        d="M3.5 15.75L8.25 8.5L15.75 15.5L20.5 8.25"
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <circle
        cx="8.25"
        cy="8.5"
        r="2.35"
        fill="currentColor"
        fillOpacity={0.22}
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <circle
        cx="15.75"
        cy="15.5"
        r="2.35"
        fill="currentColor"
        fillOpacity={0.22}
        stroke="currentColor"
        strokeWidth={1.75}
      />
    </svg>
  );
}
