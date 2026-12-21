import React from "react";

// ── Design tokens: "clinical midnight + ivory" ──
// One scale for colour, radius, shadow and type, so every panel in the platform
// reads as one instrument rather than a collection of widgets.
export const T = {
  ink: "#0e1726",
  ink2: "#334155",
  muted: "#64748b",
  faint: "#94a3b8",
  line: "#e7e2d8",
  line2: "#f0ece4",
  ivory: "#fbf9f4",
  card: "#ffffff",
  crimson: "#b3261e",
  teal: "#0f766e",
  gold: "#b7791f",
  violet: "#6d28d9",
  blue: "#1d4ed8",
  stage0: "#070c18",
  stage1: "#101a30",
  // elevation
  sh1: "0 1px 2px rgba(15,23,42,.05)",
  sh2: "0 1px 2px rgba(15,23,42,.05), 0 6px 20px rgba(15,23,42,.05)",
  sh3: "0 18px 44px rgba(7,12,24,.22)",
};

export const GLOBAL_CSS = `
.crl * { box-sizing: border-box; }
.crl { color: ${T.ink}; font-feature-settings: "tnum" 1, "ss01" 1; -webkit-font-smoothing: antialiased; }
.crl h1, .crl h2, .crl h3 { letter-spacing: -.015em; }
.crl :focus-visible { outline: 2px solid ${T.blue}; outline-offset: 2px; border-radius: 8px; }
.crl-num { font-variant-numeric: tabular-nums; }

@keyframes crlFadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes crlBeat { 0%,100% { transform: scale(1); } 12% { transform: scale(1.22); } 24% { transform: scale(.96); } 36% { transform: scale(1.08); } }
@keyframes crlFlash { 0% { background: rgba(255,214,102,.35); } 100% { background: transparent; } }
@keyframes crlGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(179,38,30,0); } 50% { box-shadow: 0 0 0 4px rgba(179,38,30,.18); } }
@keyframes crlShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes crlPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
.crl-fade { animation: crlFadeUp .2s ease-out both; }
.crl-flash { animation: crlFlash 1.1s ease-out; border-radius: 6px; }
@media (prefers-reduced-motion: reduce) { .crl *, .crl *::before, .crl *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; } }

/* ── workflow tabs: numbered steps, so the path through the platform is obvious ── */
.crl-tabs { display: flex; gap: 2px; padding: 4px; background: #eeeae1; border-radius: 14px; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; }
.crl-tabs::-webkit-scrollbar { display: none; }
.crl-tab { position: relative; flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 42px; padding: 8px 11px;
  border: 0; border-radius: 10px; background: transparent; color: ${T.ink2}; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; scroll-snap-align: center;
  transition: background .18s ease, color .18s ease, box-shadow .18s ease; }
.crl-tab:hover { background: rgba(255,255,255,.65); color: ${T.ink}; }
.crl-tab[aria-selected="true"] { background: #fff; color: ${T.ink}; box-shadow: ${T.sh1}, 0 4px 14px rgba(15,23,42,.06); }
.crl-tab[aria-selected="true"]::after { content: ""; position: absolute; left: 18%; right: 18%; bottom: 4px; height: 2px; border-radius: 2px; background: var(--tab-accent, ${T.crimson}); }
.crl-step { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 5px; font-size: 10.5px; font-weight: 800;
  background: rgba(15,23,42,.07); color: ${T.muted}; flex-shrink: 0; }
.crl-tab[aria-selected="true"] .crl-step { background: var(--tab-accent, ${T.crimson}); color: #fff; }

.crl-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; font-size: 11px; font-weight: 700; line-height: 1; }
.crl-dot { width: 8px; height: 8px; border-radius: 4px; background: ${T.crimson}; animation: crlGlow 1.6s ease-in-out infinite; }

/* ── controls on the dark 3D stage ── */
.crl-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 12px; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(6px); max-width: 100%; overflow-x: auto; }
.crl-seg button { border: 0; background: transparent; color: rgba(255,255,255,.8); font-size: 13px; font-weight: 600; padding: 7px 12px; border-radius: 9px; cursor: pointer; white-space: nowrap; min-height: 34px; transition: background .15s ease, color .15s ease; }
.crl-seg button:hover { color: #fff; background: rgba(255,255,255,.1); }
.crl-seg button[aria-pressed="true"] { background: #fff; color: ${T.ink}; box-shadow: 0 1px 3px rgba(0,0,0,.35); }
.crl-noscroll::-webkit-scrollbar, .crl-seg::-webkit-scrollbar { display: none; }
.crl-seg, .crl-noscroll { scrollbar-width: none; }
.crl-darkbtn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.08); color: #fff; border-radius: 10px; padding: 7px 12px; font-size: 13px; font-weight: 600; cursor: pointer; min-height: 36px; transition: background .15s ease, border-color .15s ease; }
.crl-darkbtn:hover:not(:disabled) { background: rgba(255,255,255,.17); border-color: rgba(255,255,255,.3); }
.crl-darkbtn:disabled { opacity: .4; cursor: default; }
.crl-darkbtn.primary { background: ${T.gold}; border-color: ${T.gold}; color: #1b1205; }
.crl-darkbtn.primary:hover:not(:disabled) { background: #c98a2a; border-color: #c98a2a; }

/* ── light chips and panels ── */
.crl-chipbtn { border: 1px solid ${T.line}; background: #fff; color: ${T.ink2}; border-radius: 999px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; min-height: 32px; transition: all .15s ease; }
.crl-chipbtn:hover { border-color: ${T.ink2}; color: ${T.ink}; }
.crl-chipbtn[aria-pressed="true"] { background: ${T.ink}; border-color: ${T.ink}; color: #fff; }
.crl-panel { background: #fff; border: 1px solid ${T.line}; border-radius: 16px; box-shadow: ${T.sh2}; }
.crl-eyebrow { font-size: 10.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.crl-skel { background: linear-gradient(90deg, #eee9df 25%, #f7f4ee 50%, #eee9df 75%); background-size: 200% 100%; animation: crlShimmer 1.4s infinite; border-radius: 8px; }
.crl-kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 19px; height: 19px; padding: 0 5px; border-radius: 5px; border: 1px solid rgba(255,255,255,.22);
  background: rgba(255,255,255,.08); font-size: 11px; font-weight: 700; line-height: 1; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.crl-kbd.light { border-color: ${T.line}; background: ${T.ivory}; color: ${T.muted}; }

.crl-range { -webkit-appearance: none; appearance: none; height: 6px; border-radius: 3px; background: linear-gradient(90deg, ${T.gold} var(--p, 0%), rgba(255,255,255,.18) var(--p, 0%)); outline: none; }
.crl-range::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 10px; background: #fff; border: 3px solid ${T.gold}; cursor: pointer; box-shadow: 0 1px 6px rgba(0,0,0,.4); }
.crl-range::-moz-range-thumb { width: 16px; height: 16px; border-radius: 8px; background: #fff; border: 3px solid ${T.gold}; cursor: pointer; }

@media (min-width: 1280px) { .crl-sticky { position: sticky; top: 12px; } }
`;

export type TabDef<K extends string> = { key: K; label: string; icon?: React.ReactNode; badge?: React.ReactNode; accent?: string; dot?: boolean; hint?: string };

/** Numbered workflow tabs. The number is the step in the intended path through the platform. */
export function TabBar<K extends string>({ tabs, value, onChange, param, wrap, numbered = true }:
  { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void; param?: string; wrap?: boolean; numbered?: boolean }) {
  return (
    <div className="crl-tabs" role="tablist" style={wrap ? { flexWrap: "wrap" } : undefined}>
      {tabs.map((t, i) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className="crl-tab" data-csa-param={param}
          title={t.hint ? `${t.hint}  (key ${i + 1})` : `${t.label}  (key ${i + 1})`}
          style={{ ["--tab-accent" as any]: t.accent ?? T.crimson }} onClick={() => onChange(t.key)}>
          {numbered ? <span className="crl-step">{i + 1}</span> : t.icon}
          <span>{t.label}</span>{t.badge}{t.dot && <span className="crl-dot" />}
        </button>
      ))}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "danger" | "warn" | "ok" | "info" }) {
  const c = { neutral: ["#e2e8f0", "#1e293b"], danger: ["#fde2e1", "#9f1c15"], warn: ["#fdf0d5", "#7a4a06"], ok: ["#dcf3ea", "#0b5d50"], info: ["#e0e9ff", "#1e3a8a"] }[tone];
  return <span className="crl-badge" style={{ background: c[0], color: c[1] }}>{children}</span>;
}

/** A keyboard-shortcut key cap. */
export function Kbd({ children, light }: { children: React.ReactNode; light?: boolean }) {
  return <span className={`crl-kbd${light ? " light" : ""}`}>{children}</span>;
}

export function Panel({ eyebrow, title, icon, actions, accent = T.crimson, children, className = "", footer, ...rest }:
  { eyebrow?: string; title?: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode; accent?: string; children: React.ReactNode; className?: string; footer?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <section className={`crl-panel ${className}`} {...rest}>
      {(title || eyebrow) && (
        <header className="flex items-start justify-between gap-3 flex-wrap" style={{ padding: "14px 16px 12px", borderBottom: `1px solid ${T.line2}` }}>
          <div className="flex items-start gap-3 min-w-0">
            {icon && <div style={{ width: 32, height: 32, borderRadius: 10, background: accent + "14", color: accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</div>}
            <div className="min-w-0">
              {eyebrow && <div className="crl-eyebrow" style={{ color: accent }}>{eyebrow}</div>}
              {title && <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.3, marginTop: eyebrow ? 1 : 0 }}>{title}</div>}
            </div>
          </div>
          {actions}
        </header>
      )}
      <div style={{ padding: 16 }}>{children}</div>
      {footer && <div style={{ padding: "10px 16px", borderTop: `1px solid ${T.line2}`, background: T.ivory, borderRadius: "0 0 16px 16px", fontSize: 12, color: T.muted }}>{footer}</div>}
    </section>
  );
}

/** A vital-sign tile for the bedside monitor; flashes when its value changes. */
export function Vital({ label, value, unit, color, sub, alarm, range }:
  { label: string; value: string; unit?: string; color: string; sub?: string; alarm?: boolean; range?: string }) {
  return (
    <div style={{ minWidth: 0, padding: "8px 11px", borderRadius: 12, background: alarm ? "rgba(179,38,30,.22)" : "rgba(255,255,255,.045)", border: `1px solid ${alarm ? "rgba(255,120,110,.6)" : "rgba(255,255,255,.09)"}`, transition: "background .3s ease, border-color .3s ease" }}>
      <div className="crl-eyebrow flex items-center gap-1" style={{ color, opacity: 0.95, fontSize: 10 }}>
        {label}{alarm && <span style={{ width: 5, height: 5, borderRadius: 3, background: "#fca5a5", animation: "crlPulse 1.1s ease-in-out infinite" }} />}
      </div>
      <div key={value} className="crl-flash crl-num" style={{ color, fontSize: "clamp(17px, 1.5vw, 23px)", fontWeight: 700, lineHeight: 1.15, whiteSpace: "nowrap", letterSpacing: "-.015em" }}>
        {value}{unit && <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginLeft: 3 }}>{unit}</span>}
      </div>
      {(sub || range) && <div style={{ color: "rgba(255,255,255,.52)", fontSize: 10.5, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}{range && <span style={{ opacity: .8 }}>{sub ? " · " : ""}{range}</span>}</div>}
    </div>
  );
}

export function Meter({ value, max = 1, color = T.teal, height = 8 }: { value: number; max?: number; color?: string; height?: number }) {
  const p = Math.max(0, Math.min(1, max ? value / max : 0));
  return <div style={{ height, borderRadius: height / 2, background: "#eee9df", overflow: "hidden" }}><div style={{ width: `${p * 100}%`, height: "100%", background: color, borderRadius: height / 2, transition: "width .5s ease" }} /></div>;
}
