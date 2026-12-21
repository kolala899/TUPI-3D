import React from 'react';
import { THEME } from './theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

const VARIANT_STYLES: Record<ButtonVariant, { background: string; color: string; border: string; hover: string }> = {
  primary:   { background: THEME.accent,    color: '#fff',          border: 'transparent',  hover: THEME.accentText },
  secondary: { background: '#f0ece4',       color: THEME.text,      border: '#e0dcd3',      hover: '#e5e0d8' },
  danger:    { background: '#fee2e2',       color: '#b91c1c',       border: '#fca5a5',      hover: '#fecaca' },
  ghost:     { background: 'transparent',  color: THEME.muted,     border: 'transparent',  hover: '#f0ece4' },
};

const SIZE_STYLES: Record<ButtonSize, { padding: string; fontSize: number; borderRadius: number }> = {
  sm: { padding: '4px 10px',  fontSize: 12, borderRadius: 6  },
  md: { padding: '7px 16px',  fontSize: 13, borderRadius: 8  },
  lg: { padding: '10px 22px', fontSize: 15, borderRadius: 10 },
};

/**
 * General-purpose button. Use instead of hand-rolling a <button> element —
 * hand-rolled buttons frequently end up with dark backgrounds and unreadable text.
 *
 * @example
 * <Button onClick={handleExport}>Export CSV</Button>
 * <Button variant="secondary" size="sm" onClick={handleClear}>Clear</Button>
 * <Button variant="danger" onClick={handleDelete}>Delete</Button>
 */
export function Button({
  variant = 'primary',
  size = 'md',
  children,
  style,
  disabled,
  ...rest
}: ButtonProps): React.ReactElement {
  const v = VARIANT_STYLES[variant];
  const s = SIZE_STYLES[size];
  return (
    <button
      type="button"
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: s.padding,
        fontSize: s.fontSize,
        fontWeight: 500,
        borderRadius: s.borderRadius,
        border: `1px solid ${v.border}`,
        background: disabled ? '#f0ece4' : v.background,
        color: disabled ? THEME.placeholder : v.color,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'background 120ms',
        ...style,
      }}
      onMouseEnter={e => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = v.hover;
      }}
      onMouseLeave={e => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = disabled ? '#f0ece4' : v.background;
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
