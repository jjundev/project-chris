import type { CSSProperties } from 'react';

export interface TutorialFingerIconProps {
  size?: number;
  direction?: 'up-left' | 'up' | 'down';
  showRipple?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Animated game-tutorial pointing hand icon + concentric tap ripple.
 * Strictly uses Tier 2 semantic color tokens so contrast stays crisp on dark and light themes.
 */
export function TutorialFingerIcon({
  size = 40,
  direction = 'up-left',
  showRipple = true,
  className = '',
  style,
}: TutorialFingerIconProps) {
  return (
    <span
      className={`zr-tour-finger zr-tour-finger--${direction} ${className}`.trim()}
      style={style}
      aria-hidden="true"
    >
      {showRipple && <span className="zr-tour-finger-ripple" />}
      <span className="zr-tour-finger-hand">
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Crisp high-contrast pointing hand pointing UP (rotated by CSS direction class) */}
          <path
            d="M15.2 15.8V7.6a2.3 2.3 0 0 1 4.6 0v7.8c.55-.48 1.27-.76 2.05-.76 1.24 0 2.28.82 2.62 1.94.49-.3 1.07-.48 1.69-.48 1.68 0 3.04 1.36 3.04 3.04v3.46c0 4.86-3.7 8.6-8.46 8.6h-2.18c-3.18 0-6.06-1.7-7.64-4.46l-3.04-5.3a2.28 2.28 0 0 1 3.74-2.56l3.58 3.24v-6.32Z"
            fill="var(--ds-color-bg-elevated)"
            stroke="var(--ds-color-interactive-primary-default)"
            strokeWidth="2.1"
          />
          <path
            d="M19.8 15.4v3.1M24.47 16.6v2.7"
            stroke="var(--ds-color-interactive-primary-default)"
            strokeWidth="1.75"
          />
          {/* Subtle fingertip accent dot */}
          <circle
            cx="17.5"
            cy="7.8"
            r="1.1"
            fill="var(--ds-color-interactive-primary-default)"
          />
        </svg>
      </span>
    </span>
  );
}
