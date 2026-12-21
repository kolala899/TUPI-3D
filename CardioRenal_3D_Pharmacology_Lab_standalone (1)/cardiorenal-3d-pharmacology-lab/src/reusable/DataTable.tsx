import React, { useState, useMemo } from "react";

export interface EditableColumnSpec {
  type: "text" | "number" | "select";
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  onChange: (row: Record<string, unknown>, newValue: string | number) => void;
}

export interface TableColumn<T = Record<string, unknown>> {
  /** Key in the row object */
  key: string;
  label: string;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  /** Custom cell renderer. Return a React node. Takes priority over editable. */
  render?: (value: unknown, row: T) => React.ReactNode;
  /** Min column width in px */
  minWidth?: number;
  /**
   * Make this column editable. The cell renders an input; onChange receives the
   * full row and the new value. Stop-propagation is handled automatically so
   * clicking inside an input doesn't trigger column sorting.
   *
   * @example
   * { key: "score", label: "Score", editable: {
   *     type: "number", min: 0, max: 10, step: 0.5,
   *     onChange: (row, v) => updateRow(row.id as string, "score", v as number),
   *   }
   * }
   */
  editable?: EditableColumnSpec;
}

export interface DataTableProps<T extends Record<string, unknown>> {
  columns: TableColumn<T>[];
  rows: T[];
  /**
   * Derive a stable React key from each row. Prevents stale DOM reuse when
   * rows are reordered by sort. Defaults to row index if omitted — fine for
   * static lists, but provide this for sorted or animated tables.
   * @example rowKey={row => String(row.id)}
   */
  rowKey?: (row: T) => string;
  /** Show a search box above the table that filters across all string values */
  searchable?: boolean;
  /** Message shown when rows is empty or search returns nothing */
  emptyMessage?: string;
  /** Cap table body height and scroll vertically */
  maxHeight?: number | string;
}

/**
 * Sortable, optionally searchable data table.
 *
 * @example
 * <DataTable
 *   columns={[
 *     { key: "gene",   label: "Gene",      sortable: true },
 *     { key: "log2fc", label: "log₂FC",    sortable: true, align: "right" },
 *     { key: "padj",   label: "adj. p",    sortable: true, align: "right",
 *       render: v => Number(v).toExponential(2) },
 *   ]}
 *   rows={results}
 *   searchable
 *   maxHeight={400}
 * />
 */
export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  rowKey,
  searchable = false,
  emptyMessage = "No data",
  maxHeight,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.toLowerCase();
    return rows.filter(row =>
      Object.values(row).some(v => String(v ?? "").toLowerCase().includes(q))
    );
  }, [rows, query]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp: number;
      if (typeof av === "number" && typeof bv === "number") {
        if (isNaN(av) && isNaN(bv)) cmp = 0;
        else if (isNaN(av)) cmp = 1;
        else if (isNaN(bv)) cmp = -1;
        else cmp = av - bv;
      } else {
        cmp = String(av ?? "").localeCompare(String(bv ?? ""), undefined, { numeric: true });
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  return (
    // data-results-surface lets build verification confirm a run produced
    // visible output: "populated" when rows rendered, "empty" otherwise. The
    // verifier flags a run that wrote output files but left every results
    // surface empty. For a legitimately-empty result, render <EmptyState/>
    // instead of an empty table so this reads as "no surface", not "empty".
    <div data-results-surface={sorted.length > 0 ? "populated" : "empty"}>
      {searchable && (
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search…"
          style={{
            display: "block", width: "100%", marginBottom: 8,
            padding: "7px 11px", border: "1px solid #e0dcd3",
            borderRadius: 8, fontSize: 13, outline: "none",
            boxSizing: "border-box", background: "#fff", color: "#1c1917",
          }}
        />
      )}
      <div style={{ overflowX: "auto", overflowY: maxHeight ? "auto" : undefined, maxHeight }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              {columns.map(col => (
                <th
                  key={col.key}
                  onClick={col.sortable ? () => toggleSort(col.key) : undefined}
                  style={{
                    padding: "8px 12px",
                    textAlign: col.align ?? "left",
                    fontWeight: 600,
                    fontSize: 12,
                    color: "#6b6557",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    cursor: col.sortable ? "pointer" : "default",
                    userSelect: "none",
                    whiteSpace: "nowrap",
                    background: "#f3f0eb",
                    borderBottom: "1px solid #e0dcd3",
                    minWidth: col.minWidth,
                  }}
                >
                  {col.label}
                  {col.sortable && (
                    <span style={{ marginLeft: 4, color: sortKey === col.key ? "#1c1917" : "#c5bfb5" }}>
                      {sortKey === col.key && sortDir === "desc" ? "▼" : "▲"}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  style={{ padding: "32px 16px", textAlign: "center", color: "#9b8f80" }}
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sorted.map((row, i) => (
                <tr
                  key={rowKey ? rowKey(row) : i}
                  style={{ borderBottom: "1px solid #f0ece4" }}
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      style={{
                        padding: col.editable ? "5px 8px" : "9px 12px",
                        textAlign: col.align ?? "left",
                        color: "#2a2722",
                        verticalAlign: "middle",
                      }}
                    >
                      {col.render
                        ? col.render(row[col.key], row)
                        : col.editable
                          ? <EditableCell spec={col.editable} value={row[col.key]} row={row as Record<string, unknown>} />
                          : String(row[col.key] ?? "")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {searchable && query && (
        <div style={{ fontSize: 11, color: "#9b8f80", marginTop: 4, textAlign: "right" }}>
          {sorted.length} of {rows.length} rows
        </div>
      )}
    </div>
  );
}

const EDITABLE_INPUT_STYLE: React.CSSProperties = {
  padding: "5px 8px",
  border: "1px solid #e0dcd3",
  borderRadius: 6,
  fontSize: 13,
  color: "#1c1917",
  background: "#fff",
  outline: "none",
  boxSizing: "border-box",
  width: "100%",
};

function EditableCell({
  spec,
  value,
  row,
}: {
  spec: EditableColumnSpec;
  value: unknown;
  row: Record<string, unknown>;
}): React.ReactElement {
  // stopPropagation prevents the sort-toggle on the <th> from firing when
  // the user clicks into an input cell.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  if (spec.type === "select" && spec.options) {
    return (
      <select
        value={String(value ?? "")}
        onClick={stop}
        onChange={e => { stop(e); spec.onChange(row, e.target.value); }}
        style={{ ...EDITABLE_INPUT_STYLE, cursor: "pointer" }}
      >
        {spec.options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    );
  }

  if (spec.type === "number") {
    return (
      <input
        type="number"
        value={value == null ? "" : String(value)}
        min={spec.min}
        max={spec.max}
        step={spec.step ?? 1}
        onClick={stop}
        onChange={e => {
          stop(e);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) spec.onChange(row, n);
        }}
        style={EDITABLE_INPUT_STYLE}
      />
    );
  }

  return (
    <input
      type="text"
      value={String(value ?? "")}
      onClick={stop}
      onChange={e => { stop(e); spec.onChange(row, e.target.value); }}
      style={EDITABLE_INPUT_STYLE}
    />
  );
}
