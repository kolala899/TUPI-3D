import React, { useRef, useEffect, useState, useMemo } from "react";
import createPlotlyComponent from "react-plotly.js/factory";
// Cartesian-only Plotly bundle: all this app needs, and a fraction of the full build.
import Plotly from "plotly.js/dist/plotly-cartesian.min.js";
const Plot = createPlotlyComponent(Plotly);

export interface LineChartPoint {
  x: number;
  y: number;
  /** Optional tooltip label for this point */
  label?: string;
}

export interface LineChartSeries {
  label: string;
  data: LineChartPoint[];
  color?: string;
  /** "line" (default) or "dashed" */
  style?: "line" | "dashed";
}

export interface LineChartProps {
  series: LineChartSeries[];
  title?: string;
  xLabel?: string;
  yLabel?: string;
  /** Container height in px. Defaults to 260. */
  height?: number;
  /** Show dots at each data point. Defaults to true when ≤ 40 total points. */
  showDots?: boolean;
}

const PALETTE = ["#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed", "#0891b2", "#db2777"];

export function LineChart({ series, title, xLabel, yLabel, height = 260, showDots }: LineChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [revision, setRevision] = useState(0);

  const allPts = useMemo(() => series.flatMap(s => s.data), [series]);
  const dots = showDots ?? allPts.length <= 40;

  const traces = useMemo(() =>
    series.map((s, i) => {
      const c = s.color ?? PALETTE[i % PALETTE.length];
      return {
        x: s.data.map(p => p.x),
        y: s.data.map(p => p.y),
        text: s.data.map(p => p.label ? `<br>${p.label}` : ""),
        hovertemplate: "(%{x}, %{y})%{text}<extra>%{fullData.name}</extra>",
        type: "scatter" as const,
        mode: (dots ? "lines+markers" : "lines") as "lines" | "lines+markers",
        name: s.label,
        line: {
          color: c,
          width: 2,
          dash: s.style === "dashed" ? ("dash" as const) : ("solid" as const),
        },
        marker: { color: c, size: 5 },
      };
    }),
    [series, dots],
  );

  const layout = useMemo(() => ({
    ...(title && {
      title: {
        text: title,
        font: { size: 13, color: "#1c1917" },
        x: 0.5,
        xanchor: "center" as const,
        pad: { b: 4 },
      },
    }),
    font: { family: "system-ui, -apple-system, sans-serif" },
    xaxis: {
      ...(xLabel && { title: { text: xLabel, font: { size: 11, color: "#6b6557" }, standoff: 8 } }),
      gridcolor: "#e0dcd3",
      gridwidth: 1,
      linecolor: "#c5bfb5",
      linewidth: 1,
      showline: true,
      tickfont: { size: 10, color: "#9b8f80" },
      zeroline: false,
    },
    yaxis: {
      ...(yLabel && { title: { text: yLabel, font: { size: 11, color: "#6b6557" }, standoff: 8 } }),
      gridcolor: "#e0dcd3",
      gridwidth: 1,
      linecolor: "#c5bfb5",
      linewidth: 1,
      showline: true,
      tickfont: { size: 10, color: "#9b8f80" },
      zeroline: false,
    },
    autosize: true,
    margin: { l: yLabel ? 60 : 44, r: series.length > 1 ? 8 : 20, t: title ? 40 : 16, b: xLabel ? 52 : 36 },
    paper_bgcolor: "transparent",
    plot_bgcolor: "#fafafa",
    showlegend: series.length > 1,
    legend: {
      orientation: "h" as const,
      x: 0.5,
      xanchor: "center" as const,
      y: -0.15,
      yanchor: "top" as const,
      font: { size: 11, color: "#44403c" },
      bgcolor: "transparent",
    },
    hovermode: "closest" as const,
    dragmode: false as const,
  }), [title, xLabel, yLabel, series.length, revision]);

  const config = useMemo(() => ({ displayModeBar: false, displaylogo: false }), []);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => setRevision(r => r + 1));
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  if (allPts.length === 0) return null;

  return (
    <div ref={containerRef} style={{ width: "100%", height }}>
      <Plot
        data={traces}
        layout={layout}
        config={config}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler={true}
      />
    </div>
  );
}
