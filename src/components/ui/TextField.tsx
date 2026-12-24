import React, { useId } from 'react';
import { X } from 'lucide-react';

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: string;
  unit?: string;
  clearable?: boolean;
  onClear?: () => void;
  tabularNums?: boolean;
  rightAdornment?: React.ReactNode;
}

export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    id,
    label,
    helperText,
    error,
    unit,
    clearable = false,
    onClear,
    tabularNums = false,
    rightAdornment,
    disabled,
    value,
    className = '',
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;

  const hasValue = value !== undefined && value !== null && String(value).length > 0;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className={`ds-field ${className}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="ds-field-label">
          {label}
        </label>
      )}
      <div
        className={[
          'ds-field-box',
          error ? 'ds-field-box--error' : '',
          disabled ? 'ds-field-box--disabled' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <input
          ref={ref}
          id={inputId}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`ds-field-input ${tabularNums ? 'ds-tabular-nums' : ''}`.trim()}
          {...rest}
        />
        {unit && <span className="ds-field-unit">{unit}</span>}
        {clearable && hasValue && !disabled && onClear && (
          <button
            type="button"
            className="ds-field-icon-btn"
            aria-label="입력 지우기"
            onClick={onClear}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
        {rightAdornment}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="ds-field-error">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="ds-field-helper">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
