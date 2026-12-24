export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, ariaLabel, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className="ds-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="ds-switch-track">
        <span className="ds-switch-thumb" />
      </span>
    </button>
  );
}
