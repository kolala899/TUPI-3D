import React from 'react';
import { THEME } from './theme';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Secondary label shown next to the label in muted text */
  hint?: string;
  disabled?: boolean;
  /** Analytics key for tool.params_changed. Defaults to `label`. */
  paramName?: string;
}

/**
 * Labeled dropdown select. Use when the user must choose from a fixed set of options.
 * For yes/no choices use Toggle; for filtering use FilterChips.
 *
 * @example
 * <Select
 *   label="Analysis metric"
 *   value={params.metric}
 *   onChange={v => setParams({ metric: v })}
 *   options={[
 *     { value: "smd", label: "Hedges' g (SMD)" },
 *     { value: "lor", label: "Log odds ratio"  },
 *   ]}
 * />
 */
export function Select({
  label,
  value,
  onChange,
  options,
  hint,
  disabled = false,
  paramName,
}: SelectProps): React.ReactElement {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: THEME.muted }}>
        {label}
        {hint && <span style={{ fontWeight: 400, marginLeft: 5 }}>{hint}</span>}
      </span>
      <select
        data-csa-param={paramName ?? label}
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
        style={{
          padding: '8px 10px',
          border: `1px solid ${THEME.border}`,
          borderRadius: 7,
          fontSize: 13,
          color: disabled ? THEME.placeholder : THEME.text,
          background: disabled ? THEME.bg : '#fff',
          cursor: disabled ? 'not-allowed' : 'pointer',
          outline: 'none',
          boxSizing: 'border-box',
          width: '100%',
          appearance: 'auto',
        }}
      >
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
