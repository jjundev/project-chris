import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface ListRowProps {
  left?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  showChevron?: boolean;
  compact?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export function ListRow({
  left,
  title,
  subtitle,
  right,
  showChevron = false,
  compact = false,
  onClick,
  ariaLabel,
  className = '',
}: ListRowProps) {
  const classes = [
    'ds-list-row',
    compact ? 'ds-list-row--compact' : '',
    onClick ? 'ds-list-row--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {left && <div className="ds-list-row-left">{left}</div>}
      <div className="ds-list-row-center">
        <div className="ds-list-row-title">{title}</div>
        {subtitle && <div className="ds-list-row-subtitle">{subtitle}</div>}
      </div>
      {(right || showChevron) && (
        <div className="ds-list-row-right">
          {right}
          {showChevron && <ChevronRight size={20} className="ds-list-row-chevron" aria-hidden="true" />}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} aria-label={ariaLabel}>
        {content}
      </button>
    );
  }

  return (
    <div className={classes} aria-label={ariaLabel}>
      {content}
    </div>
  );
}
