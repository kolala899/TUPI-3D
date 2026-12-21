import React from 'react';
import { THEME } from './theme';

export interface TextareaProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  /** Number of visible rows (approximate height). Defaults to 5. */
  rows?: number;
  /** Use monospace font — recommended when pasting tabular data or code. */
  monospace?: boolean;
  disabled?: boolean;
  /** Analytics key for tool.params_changed. Defaults to `label`. */
  paramName?: string;
}

/**
 * Styled multiline text area. Use for paste-in data paths (CSV tables, JSON),
 * free-text notes, or any multi-line string input.
 *
 * @example
 * <Textarea
 *   label="Or paste a table"
 *   monospace
 *   value={params.pasted}
 *   onChange={v => setParams({ pasted: v })}
 *   placeholder="patient_id,sex,height_cm,..."
 * />
 */
export function Textarea({
  value,
  onChange,
  label,
  placeholder,
  rows = 5,
  monospace = false,
  disabled = false,
  paramName,
}: TextareaProps): React.ReactElement {
  const textarea = (
    <textarea
      data-csa-param={paramName ?? label ?? 'text'}
      value={value}
      placeholder={placeholder}
      rows={rows}
      disabled={disabled}
      onChange={e => onChange(e.target.value)}
      spellCheck={false}
      style={{
        width: '100%',
        padding: '9px 10px',
        border: `1px solid ${THEME.border}`,
        borderRadius: 8,
        fontSize: 12,
        fontFamily: monospace
          ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
          : 'inherit',
        color: disabled ? THEME.placeholder : THEME.text,
        background: disabled ? THEME.bg : '#fff',
        cursor: disabled ? 'not-allowed' : 'text',
        resize: 'vertical',
        outline: 'none',
        boxSizing: 'border-box',
        lineHeight: 1.5,
      }}
    />
  );

  if (!label) return textarea;

  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: THEME.muted }}>{label}</span>
      {textarea}
    </label>
  );
}
