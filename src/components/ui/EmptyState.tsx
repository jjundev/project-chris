import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  actionVariant?: 'primary' | 'secondary';
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionVariant = 'primary',
  onAction,
}: EmptyStateProps) {
  return (
    <div className="ds-empty">
      {icon && (
        <div className="ds-empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="zr-stack-sm">
        <p className="ds-type-t4">{title}</p>
        {description && <p className="ds-type-body2 ds-fg-secondary">{description}</p>}
      </div>
      {actionLabel && onAction && (
        <Button variant={actionVariant} size="md" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
