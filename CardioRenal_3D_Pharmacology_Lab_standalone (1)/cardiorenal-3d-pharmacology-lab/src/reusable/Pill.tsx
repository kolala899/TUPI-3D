import React from "react";
import { THEME } from "./theme";

export type PillVariant = "default" | "accent" | "success" | "warning" | "danger";

export interface PillProps {
  children: React.ReactNode;
  variant?: PillVariant;
  /** Extra inline styles — use sparingly */
  style?: React.CSSProperties;
}

const VARIANT_STYLES: Record<PillVariant, { background: string; color: string }> = {
  default: { background: "#f0ece4", color: THEME.muted },
  accent:  { background: THEME.accentBg, color: THEME.accentText },
  success: { background: "#dcfce7", color: "#15803d" },
  warning: { background: "#fef9c3", color: "#92400e" },
  danger:  { background: "#fee2e2", color: "#b91c1c" },
};

/**
 * Small inline label / status badge.
 *
 * @example
 * <Pill>Draft</Pill>
 * <Pill variant="success">Passed</Pill>
 * <Pill variant="danger">Failed</Pill>
 */
export function Pill({ children, variant = "default", style }: PillProps) {
  const { background, color } = VARIANT_STYLES[variant];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 500,
        lineHeight: "18px",
        background,
        color,
        ...style,
      }}
    >
      {children}
    </span>
  );
}
