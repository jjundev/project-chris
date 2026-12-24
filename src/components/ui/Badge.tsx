import React from 'react';

export type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  tone?: BadgeTone;
  size?: BadgeSize;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', size = 'sm', children, className = '' }: BadgeProps) {
  return (
    <span className={`ds-badge ds-badge--${tone} ds-badge--${size} ${className}`.trim()}>
      {children}
    </span>
  );
}
