import React from 'react';
import { THEME } from './theme';
import { trackEvent } from './analytics';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  /** Secondary description shown below the label */
  description?: string;
  disabled?: boolean;
  /** Analytics key for tool.params_changed. Defaults to `label`. */
  paramName?: string;
}

/**
 * On/off toggle switch with an optional label.
 *
 * @example
 * <Toggle checked={useDemoData} onChange={v => setParams({ useDemoData: v })} label="Use demo data" />
 */
export function Toggle({ checked, onChange, label, description, disabled = false, paramName }: ToggleProps): React.ReactElement {
  // Toggle is a custom control (not a native input), so the shell's change/input
  // listener never sees it — emit the param-change value action directly.
  const handleChange = (next: boolean): void => {
    onChange(next);
    trackEvent('tool.params_changed', { changed_keys: [paramName ?? label ?? 'toggle'], coalesced_count: 1 });
  };
  return (
    <label
      style={{
        display: 'inline-flex',
        alignItems: description ? 'flex-start' : 'center',
        gap: 10,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* Track */}
      <div
        role="switch"
        aria-checked={checked}
        onClick={() => !disabled && handleChange(!checked)}
        style={{
          position: 'relative',
          width: 36,
          height: 20,
          borderRadius: 10,
          background: checked ? THEME.accent : '#d4cfc7',
          transition: 'background 150ms',
          flexShrink: 0,
          marginTop: description ? 2 : 0,
        }}
      >
        {/* Thumb */}
        <div
          style={{
            position: 'absolute',
            top: 2,
            left: checked ? 18 : 2,
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: '#fff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
            transition: 'left 150ms',
          }}
        />
      </div>

      {(label || description) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {label && (
            <span style={{ fontSize: 13, fontWeight: 500, color: THEME.text, lineHeight: 1.3 }}>
              {label}
            </span>
          )}
          {description && (
            <span style={{ fontSize: 11, color: THEME.muted, lineHeight: 1.4 }}>
              {description}
            </span>
          )}
        </div>
      )}
    </label>
  );
}
