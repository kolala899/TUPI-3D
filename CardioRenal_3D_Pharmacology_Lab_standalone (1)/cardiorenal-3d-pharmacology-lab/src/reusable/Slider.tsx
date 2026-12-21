import React from 'react';
import { THEME } from './theme';

export interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Unit shown next to the live value, e.g. "%" or "ms" */
  unit?: string;
  /** Number of decimal places shown in the live value display */
  decimals?: number;
  disabled?: boolean;
  /** Analytics key for tool.params_changed. Defaults to `label`. */
  paramName?: string;
}

/**
 * Labeled range slider that shows the current value inline next to the label.
 * Use for continuous parameters like percentages, durations, or weights.
 *
 * @example
 * <Slider
 *   label="Curtailment"
 *   unit="%"
 *   value={inputs.curtailFrac * 100}
 *   min={0} max={60} step={1}
 *   onChange={v => setInput('curtailFrac', v / 100)}
 * />
 */
export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  decimals = 0,
  disabled = false,
  paramName,
}: SliderProps): React.ReactElement {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12,
          fontWeight: 600,
          color: THEME.muted,
        }}
      >
        <span>{label}</span>
        <span style={{ color: THEME.text, fontWeight: 700 }}>
          {value.toFixed(decimals)}{unit}
        </span>
      </span>
      <input
        type="range"
        data-csa-param={paramName ?? label}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{
          width: '100%',
          accentColor: THEME.accent,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
        }}
      />
    </label>
  );
}
