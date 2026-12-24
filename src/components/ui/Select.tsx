import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string | number = string> {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  sheetTitle?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  placement: 'bottom' | 'top';
}

function getIsDesktopViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(min-width: 768px)').matches;
}

export function Select<T extends string | number = string>({
  id,
  label,
  ariaLabel,
  value,
  options,
  onChange,
  size = 'md',
  sheetTitle,
  disabled = false,
  fullWidth,
  className = '',
}: SelectProps<T>) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const labelId = `${triggerId}-label`;
  const listboxId = `${triggerId}-listbox`;

  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(getIsDesktopViewport);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const resolvedFullWidth = fullWidth ?? size === 'md';
  const resolvedSheetTitle = sheetTitle ?? label ?? ariaLabel ?? '항목 선택';

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = () => setIsDesktop(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const findNextEnabledIndex = useCallback(
    (startIndex: number, delta: 1 | -1): number => {
      if (options.length === 0) return -1;
      let idx = startIndex;
      for (let step = 0; step < options.length; step += 1) {
        idx = (idx + delta + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options],
  );

  const findEdgeEnabledIndex = useCallback(
    (fromEnd: boolean): number => {
      if (options.length === 0) return -1;
      if (fromEnd) {
        for (let i = options.length - 1; i >= 0; i -= 1) {
          if (!options[i].disabled) return i;
        }
      } else {
        for (let i = 0; i < options.length; i += 1) {
          if (!options[i].disabled) return i;
        }
      }
      return -1;
    },
    [options],
  );

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 168);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < 220 && rect.top > spaceBelow;
    const clampedLeft = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - minWidth - 12),
    );

    if (openAbove) {
      setCoords({
        bottom: Math.max(12, window.innerHeight - rect.top + 6),
        left: clampedLeft,
        minWidth,
        placement: 'top',
      });
    } else {
      setCoords({
        top: rect.bottom + 6,
        left: clampedLeft,
        minWidth,
        placement: 'bottom',
      });
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    const initialIdx =
      selectedIndex >= 0 && !options[selectedIndex].disabled
        ? selectedIndex
        : findEdgeEnabledIndex(false);
    setActiveIndex(initialIdx);
    setOpen(true);
  }, [disabled, options, selectedIndex, findEdgeEnabledIndex]);

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const selectOptionAt = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [options, onChange, closeMenu],
  );

  useLayoutEffect(() => {
    if (!open || !isDesktop) return;
    updatePopoverPosition();
  }, [open, isDesktop, updatePopoverPosition]);

  useEffect(() => {
    if (!open || !isDesktop) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleReposition = () => updatePopoverPosition();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, isDesktop, closeMenu, updatePopoverPosition]);

  useEffect(() => {
    if (!open || !isDesktop || activeIndex < 0) return;
    const optionEl = popoverRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    optionEl?.scrollIntoView?.({ block: 'nearest' });
  }, [open, isDesktop, activeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!open) {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) =>
          findNextEnabledIndex(prev < 0 ? selectedIndex : prev, 1),
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) =>
          findNextEnabledIndex(prev < 0 ? selectedIndex : prev, -1),
        );
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(findEdgeEnabledIndex(false));
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(findEdgeEnabledIndex(true));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (activeIndex >= 0) {
          selectOptionAt(activeIndex);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        break;
    }
  };

  const activeOptionId =
    open && activeIndex >= 0 ? `${triggerId}-opt-${activeIndex}` : undefined;

  const triggerButton = (
    <button
      ref={triggerRef}
      id={triggerId}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listboxId : undefined}
      aria-activedescendant={isDesktop ? activeOptionId : undefined}
      aria-labelledby={label ? labelId : undefined}
      aria-label={!label ? ariaLabel : undefined}
      disabled={disabled}
      className={`ds-select-trigger ds-select-trigger--${size} ${
        resolvedFullWidth ? 'ds-select-trigger--full' : ''
      } ${open ? 'ds-select-trigger--open' : ''} ${className}`.trim()}
      onClick={() => {
        if (open) {
          closeMenu(false);
        } else {
          openMenu();
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <span className="ds-select-value">{selectedOption?.label ?? ''}</span>
      <ChevronDown
        size={size === 'sm' ? 16 : 18}
        strokeWidth={1.75}
        className={`ds-select-chevron ${open ? 'ds-select-chevron--open' : ''}`}
        aria-hidden="true"
      />
    </button>
  );

  const desktopPopover =
    open && isDesktop && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
            aria-label={!label ? ariaLabel ?? resolvedSheetTitle : undefined}
            className={`ds-select-popover ds-select-popover--${coords?.placement ?? 'bottom'}`}
            style={
              coords
                ? {
                    top: coords.top,
                    bottom: coords.bottom,
                    left: coords.left,
                    minWidth: coords.minWidth,
                  }
                : undefined
            }
            onKeyDown={handleKeyDown}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <div
                  key={String(opt.value)}
                  id={`${triggerId}-opt-${idx}`}
                  role="option"
                  data-option-index={idx}
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  className={`ds-select-option ${
                    isSelected ? 'ds-select-option--selected' : ''
                  } ${isActive ? 'ds-select-option--active' : ''} ${
                    opt.disabled ? 'ds-select-option--disabled' : ''
                  }`.trim()}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => selectOptionAt(idx)}
                >
                  <span className="ds-select-option-text">
                    <span className="ds-select-option-label">{opt.label}</span>
                    {opt.description && (
                      <span className="ds-select-option-desc">{opt.description}</span>
                    )}
                  </span>
                  {isSelected && (
                    <Check
                      size={16}
                      strokeWidth={2}
                      className="ds-select-option-check"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  const mobileSheet =
    open && !isDesktop ? (
      <BottomSheet
        open={open}
        onClose={() => closeMenu(true)}
        title={resolvedSheetTitle}
      >
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={label ? labelId : undefined}
          aria-label={!label ? ariaLabel ?? resolvedSheetTitle : undefined}
          className="ds-select-sheet-list"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                className={`ds-select-sheet-option ${
                  isSelected ? 'ds-select-sheet-option--selected' : ''
                }`.trim()}
                onClick={() => selectOptionAt(idx)}
              >
                <span className="ds-select-option-text">
                  <span className="ds-select-option-label">{opt.label}</span>
                  {opt.description && (
                    <span className="ds-select-option-desc">{opt.description}</span>
                  )}
                </span>
                {isSelected && (
                  <Check
                    size={18}
                    strokeWidth={2}
                    className="ds-select-option-check"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    ) : null;

  if (label) {
    return (
      <div className={`ds-field ${resolvedFullWidth ? '' : 'ds-select-field--inline'}`.trim()}>
        <label id={labelId} htmlFor={triggerId} className="ds-field-label">
          {label}
        </label>
        {triggerButton}
        {desktopPopover}
        {mobileSheet}
      </div>
    );
  }

  return (
    <>
      {triggerButton}
      {desktopPopover}
      {mobileSheet}
    </>
  );
}
