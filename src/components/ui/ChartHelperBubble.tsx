import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ChartHelperBubbleProps {
  open: boolean;
  caretX: number | null;
  title: string;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  testId?: string;
}

export function ChartHelperBubble({
  open,
  caretX,
  title,
  badge,
  onClose,
  children,
  testId = 'chart-helper-bubble',
}: ChartHelperBubbleProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasCaret = caretX !== null && Number.isFinite(caretX);

  return (
    <div className="ds-chart-helper-overlay">
      {hasCaret && (
        <div
          className="ds-chart-helper-stem"
          style={{ transform: `translateX(${Math.round(caretX)}px)` }}
          aria-hidden="true"
        />
      )}

      <div className="ds-chart-helper-dock">
        <div
          className="ds-chart-helper-card"
          role="status"
          aria-live="polite"
          data-testid={testId}
        >
          <div className="ds-chart-helper-header">
            <div className="ds-chart-helper-title-group">
              <span className="ds-chart-helper-title ds-tabular-nums">{title}</span>
              {badge}
            </div>
            <button
              type="button"
              className="ds-chart-helper-close"
              aria-label="말풍선 닫기"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="ds-chart-helper-body">{children}</div>
        </div>

        {hasCaret && (
          <div
            className="ds-chart-helper-caret"
            style={{
              transform: `translateX(${Math.round(Math.max(8, caretX - 8))}px) rotate(45deg)`,
            }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
