import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { triggerFeedback } from '@/core/feedback/feedback';

export interface TabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface TabProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  accent?: 'primary' | 'brand';
  className?: string;
}

interface IndicatorTransform {
  x: number;
  scaleX: number;
}

const INDICATOR_INSET_PX = 8;

export function Tab<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  accent = 'primary',
  className = '',
}: TabProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isScrollable = items.length > 4;
  const [indicator, setIndicator] = useState<IndicatorTransform | null>(null);

  const measureIndicator = useCallback(() => {
    const listEl = listRef.current;
    if (!listEl) {
      setIndicator(null);
      return;
    }
    const activeIdx = items.findIndex((item) => item.value === value);
    const activeEl = activeIdx >= 0 ? tabRefs.current[activeIdx] : null;
    const trackWidth = listEl.scrollWidth;
    if (!activeEl || activeEl.offsetWidth <= 0 || trackWidth <= 0) {
      setIndicator(null);
      return;
    }
    const width = Math.max(0, activeEl.offsetWidth - INDICATOR_INSET_PX * 2);
    const x = activeEl.offsetLeft + INDICATOR_INSET_PX;
    if (width <= 0) {
      setIndicator(null);
      return;
    }
    setIndicator({ x, scaleX: width / trackWidth });
  }, [items, value]);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl || typeof window === 'undefined' || typeof window.ResizeObserver !== 'function') {
      return;
    }
    const ro = new window.ResizeObserver(() => {
      measureIndicator();
    });
    ro.observe(listEl);
    return () => ro.disconnect();
  }, [measureIndicator]);

  const handleSelect = (nextValue: T) => {
    if (nextValue !== value) {
      triggerFeedback('tap');
    }
    onChange(nextValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    let nextIdx = idx;
    for (let i = 0; i < items.length; i += 1) {
      nextIdx = (nextIdx + dir + items.length) % items.length;
      if (!items[nextIdx].disabled) break;
    }
    const nextItem = items[nextIdx];
    if (nextItem && !nextItem.disabled) {
      handleSelect(nextItem.value);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className={`ds-tabs-wrap ${className}`.trim()}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        className={[
          'ds-tabs',
          isScrollable ? 'ds-tabs--scroll' : 'ds-tabs--equal',
          accent === 'brand' ? 'ds-tabs--brand' : '',
          indicator ? 'ds-tabs--sliding' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {items.map((item, idx) => {
          const selected = item.value === value;
          return (
            <button
              key={item.value}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              className="ds-tab"
              onClick={() => handleSelect(item.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span>{item.label}</span>
              {item.badge}
            </button>
          );
        })}
        {indicator && (
          <span
            className="ds-tabs-indicator"
            style={{
              transform: `translateX(${indicator.x.toFixed(1)}px) scaleX(${indicator.scaleX.toFixed(5)})`,
            }}
            aria-hidden="true"
          />
        )}
      </div>
      {isScrollable && <div className="ds-tabs-fade" aria-hidden="true" />}
    </div>
  );
}
