import React from "react";

export interface EmptyStateProps {
  /** Icon element shown above the message, e.g. <Upload size={28} /> */
  icon?: React.ReactNode;
  message: string;
  /** Optional secondary line */
  sub?: string;
  /** Optional CTA — e.g. a button */
  children?: React.ReactNode;
}

/**
 * Dashed-border placeholder shown when there is no data to display yet —
 * before a file is uploaded, before a run completes, or when a filter
 * returns nothing.
 */
export function EmptyState({ icon, message, sub, children }: EmptyStateProps) {
  return (
    <div
      style={{
        border: "1.5px dashed #d4cfc7",
        borderRadius: 12,
        padding: "40px 24px",
        textAlign: "center",
        background: "#faf9f7",
      }}
    >
      {icon && (
        <div
          style={{
            display: "flex", justifyContent: "center",
            marginBottom: 12, color: "#b5afa5",
          }}
        >
          {icon}
        </div>
      )}
      <div style={{ fontSize: 14, fontWeight: 600, color: "#6b6557" }}>{message}</div>
      {sub && (
        <div style={{ fontSize: 12, color: "#9b8f80", marginTop: 4, lineHeight: 1.5 }}>{sub}</div>
      )}
      {children && <div style={{ marginTop: 16 }}>{children}</div>}
    </div>
  );
}
