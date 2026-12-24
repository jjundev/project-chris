import React from 'react';
import { Card } from './Card';

export type SkeletonRadius = 'xs' | 'sm' | 'md' | 'lg' | 'full';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: SkeletonRadius;
  circle?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function Skeleton({
  width = '100%',
  height = 16,
  radius = 'sm',
  circle = false,
  className = '',
  style,
}: SkeletonProps) {
  const radiusClass = circle ? 'ds-skeleton--full' : `ds-skeleton--${radius}`;
  const resolvedWidth = typeof width === 'number' ? `${width}px` : width;
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <span
      className={`ds-skeleton ${radiusClass} ${className}`.trim()}
      style={{
        width: resolvedWidth,
        height: resolvedHeight,
        ...style,
      }}
      aria-hidden="true"
    />
  );
}

export interface SkeletonTextProps {
  lines?: number;
  lineHeight?: number;
  lastLineWidth?: number | string;
  gap?: number;
  className?: string;
}

export function SkeletonText({
  lines = 2,
  lineHeight = 14,
  lastLineWidth = '68%',
  gap = 8,
  className = '',
}: SkeletonTextProps) {
  return (
    <div
      className={`ds-skeleton-text ${className}`.trim()}
      style={{ gap: `${gap}px` }}
      aria-hidden="true"
    >
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          height={lineHeight}
          width={idx === lines - 1 && lines > 1 ? lastLineWidth : '100%'}
        />
      ))}
    </div>
  );
}

export interface SkeletonCardProps {
  compact?: boolean;
  variant?: 'elevated' | 'subtle';
  className?: string;
  children: React.ReactNode;
}

export function SkeletonCard({
  compact = false,
  variant = 'elevated',
  className = '',
  children,
}: SkeletonCardProps) {
  return (
    <Card
      variant={variant}
      padding={compact ? 'compact' : 'default'}
      className={`ds-skeleton-card ${className}`.trim()}
    >
      {children}
    </Card>
  );
}

export interface SkeletonListRowsProps {
  count?: number;
  showAvatar?: boolean;
  avatarSize?: number;
  avatarShape?: 'circle' | 'square';
  showSubtitle?: boolean;
  showRight?: boolean;
  compact?: boolean;
  className?: string;
}

export function SkeletonListRows({
  count = 5,
  showAvatar = true,
  avatarSize = 36,
  avatarShape = 'circle',
  showSubtitle = true,
  showRight = true,
  compact = false,
  className = '',
}: SkeletonListRowsProps) {
  return (
    <div
      className={`ds-skeleton-list ${compact ? 'ds-skeleton-list--compact' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="ds-skeleton-row">
          {showAvatar && (
            <Skeleton
              width={avatarSize}
              height={avatarSize}
              circle={avatarShape === 'circle'}
              radius={avatarShape === 'square' ? 'sm' : 'full'}
              className="ds-skeleton-row-avatar"
            />
          )}
          <div className="ds-skeleton-row-main">
            <Skeleton height={15} width={idx % 2 === 0 ? '42%' : '54%'} />
            {showSubtitle && (
              <Skeleton height={12} width={idx % 2 === 0 ? '28%' : '36%'} />
            )}
          </div>
          {showRight && (
            <div className="ds-skeleton-row-right">
              <Skeleton height={15} width={64} />
              {showSubtitle && <Skeleton height={12} width={44} />}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export interface SkeletonStatusProps {
  label: string;
  className?: string;
  children: React.ReactNode;
}

export function SkeletonStatus({ label, className = '', children }: SkeletonStatusProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={`ds-skeleton-status ${className}`.trim()}
    >
      <span className="ds-sr-only">{label}</span>
      {children}
    </div>
  );
}
