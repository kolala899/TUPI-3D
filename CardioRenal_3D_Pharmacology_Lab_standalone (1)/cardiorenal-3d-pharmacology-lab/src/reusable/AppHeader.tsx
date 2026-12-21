import React from "react";

export interface AppHeaderProps {
  /** Icon element, e.g. <FlaskConical size={20} /> from lucide-react */
  icon: React.ReactNode;
  title: string;
  description?: string;
  /** Extra content aligned to the far right (e.g. a button) */
  actions?: React.ReactNode;
}

/**
 * Standard app header: icon badge + title + optional description.
 * Use at the top of AppContent, outside any scroll container.
 */
export function AppHeader({ icon, title, description, actions }: AppHeaderProps) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 24 }}>
      <div
        style={{
          width: 40, height: 40, borderRadius: 10,
          background: "#2a2722", color: "#fff",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#1c1917", lineHeight: 1.2 }}>
          {title}
        </h1>
        {description && (
          <p style={{ margin: "3px 0 0", fontSize: 13, color: "#6b6557", lineHeight: 1.5 }}>
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 8 }}>
          {actions}
        </div>
      )}
    </div>
  );
}
