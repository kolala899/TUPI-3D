import React from "react";

export interface FilterOption {
  value: string;
  label: string;
  /** Optional count badge shown next to the label */
  count?: number;
}

// ─── Single-select (default) ───────────────────────────────────────────────

export interface FilterChipsProps {
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  multiSelect?: false;
}

// ─── Multi-select ──────────────────────────────────────────────────────────

export interface FilterChipsMultiProps {
  options: FilterOption[];
  /** Array of currently active values */
  value: string[];
  onChange: (value: string[]) => void;
  multiSelect: true;
}

/** @deprecated Use FilterChipsMultiProps */
export type MultiFilterChipsProps = FilterChipsMultiProps;

const chipStyle = (active: boolean): React.CSSProperties => ({
  padding: "5px 13px",
  borderRadius: 20,
  border: `1.5px solid ${active ? "#2563eb" : "#d4cfc7"}`,
  background: active ? "#eff6ff" : "#fff",
  color: active ? "#1d4ed8" : "#44403c",
  fontSize: 13,
  fontWeight: active ? 600 : 400,
  cursor: "pointer",
  transition: "all 0.1s",
  lineHeight: 1.4,
});

/**
 * Filter chip row. Supports single-select (default) and multi-select via the
 * `multiSelect` prop.
 *
 * Single-select — one chip is always active:
 * @example
 * <FilterChips
 *   options={[{ value: "all", label: "All", count: 42 }, { value: "sig", label: "Sig.", count: 18 }]}
 *   value={status}
 *   onChange={setStatus}
 * />
 *
 * Multi-select — any number of chips can be active simultaneously:
 * @example
 * <FilterChips
 *   multiSelect
 *   options={classifierOptions}
 *   value={activeClassifiers}
 *   onChange={setActiveClassifiers}
 * />
 */
export function FilterChips(props: FilterChipsProps): React.ReactElement;
export function FilterChips(props: FilterChipsMultiProps): React.ReactElement;
export function FilterChips(props: FilterChipsProps | FilterChipsMultiProps): React.ReactElement {
  if (props.multiSelect) {
    const { options, value, onChange } = props;
    const toggle = (v: string) =>
      onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
    return (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {options.map(opt => {
          const active = value.includes(opt.value);
          return (
            <button key={opt.value} onClick={() => toggle(opt.value)} style={chipStyle(active)}>
              {opt.label}
              {opt.count != null && (
                <span style={{ marginLeft: 5, opacity: 0.65, fontWeight: 400 }}>{opt.count}</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const { options, value, onChange } = props;
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {options.map(opt => {
        const active = opt.value === value;
        return (
          <button key={opt.value} onClick={() => onChange(opt.value)} style={chipStyle(active)}>
            {opt.label}
            {opt.count != null && (
              <span style={{ marginLeft: 5, opacity: 0.65, fontWeight: 400 }}>
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** @deprecated Use <FilterChips multiSelect ... /> instead */
export function MultiFilterChips({ options, value, onChange }: MultiFilterChipsProps): React.ReactElement {
  return <FilterChips multiSelect options={options} value={value} onChange={onChange} />;
}
