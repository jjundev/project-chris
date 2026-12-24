import React from 'react';

export type CardVariant = 'elevated' | 'subtle' | 'interactive';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'default' | 'compact';
  onClick?: () => void;
}

export function Card({
  variant = 'elevated',
  padding = 'default',
  onClick,
  className = '',
  children,
  ...rest
}: CardProps) {
  const resolvedVariant: CardVariant = onClick ? 'interactive' : variant;
  const classes = [
    'ds-card',
    `ds-card--${resolvedVariant}`,
    padding === 'compact' ? 'ds-card--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-label={rest['aria-label']}
        style={rest.style}
      >
        {children}
      </button>
    );
  }

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
