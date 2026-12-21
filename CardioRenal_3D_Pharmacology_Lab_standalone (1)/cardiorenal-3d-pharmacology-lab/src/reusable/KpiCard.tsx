import React from "react";

export interface KpiCardProps {
  label: string;
  value: string | number;
  /** Small text below the value — units, date, p-value, etc. */
  sub?: string;
  /** Override value text color, e.g. "#dc2626" for a warning */
  accent?: string;
}

/**
 * Single stat card: large value + small label above + optional sub below.
 *
 * @example
 * <KpiCard label="Genes detected" value={1842} sub="FDR < 0.05" />
 * <KpiCard label="Median FC" value="2.3×" accent="#16a34a" />
 */
export function KpiCard({ label, value, sub, accent = "#1c1917" }: KpiCardProps) {
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #e0dcd3",
        borderRadius: 10,
        padding: "14px 18px",
        minWidth: 100,
      }}
    >
      <div
        style={{
          fontSize: 11, color: "#9b8f80", marginBottom: 4,
          fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em",
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: 26, fontWeight: 700, color: accent, lineHeight: 1.1 }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 11, color: "#9b8f80", marginTop: 3 }}>{sub}</div>
      )}
    </div>
  );
}

export interface StatGridProps {
  stats: KpiCardProps[];
  /** Number of columns. Defaults to min(stats.length, 3). */
  columns?: 1 | 2 | 3 | 4;
}

/**
 * Responsive grid of KpiCards.
 *
 * @example
 * <StatGrid stats={[
 *   { label: "Samples", value: 48 },
 *   { label: "Sig. genes", value: 312, sub: "padj < 0.05" },
 *   { label: "Mean log₂FC", value: "1.87", accent: "#16a34a" },
 * ]} />
 */
export function StatGrid({ stats, columns }: StatGridProps) {
  const cols = columns ?? Math.min(stats.length, 3) as 1 | 2 | 3 | 4;
  return (
    <div
      // Results-surface marker for build verification (see DataTable).
      data-results-surface={stats.length > 0 ? "populated" : "empty"}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gap: 12,
      }}
    >
      {stats.map((s, i) => <KpiCard key={s.label ?? i} {...s} />)}
    </div>
  );
}
