import React, { useRef } from 'react';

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

export function Tab<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  accent = 'primary',
  className = '',
}: TabProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isScrollable = items.length > 4;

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
      onChange(nextItem.value);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className={`ds-tabs-wrap ${className}`.trim()}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={[
          'ds-tabs',
          isScrollable ? 'ds-tabs--scroll' : 'ds-tabs--equal',
          accent === 'brand' ? 'ds-tabs--brand' : '',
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
              onClick={() => onChange(item.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span>{item.label}</span>
              {item.badge}
            </button>
          );
        })}
      </div>
      {isScrollable && <div className="ds-tabs-fade" aria-hidden="true" />}
    </div>
  );
}
