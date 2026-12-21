/**
 * Standard mini-app color palette. Import these instead of hardcoding
 * hex values so every app stays visually consistent.
 *
 * @example
 * import { THEME } from "@reusable";
 * <div style={{ background: THEME.bg, color: THEME.text }}>…</div>
 */
export const THEME = {
  /** Page background — off-white */
  bg: "#f9f8f6",
  /** Card / panel surface — white */
  card: "#ffffff",
  /** Standard border — light tan */
  border: "#e0dcd3",
  /** Subtle border — very light */
  borderSubtle: "#f0ece4",
  /** Primary text — near-black */
  text: "#1c1917",
  /** Secondary text — dark brown */
  textSecondary: "#2a2722",
  /** Muted / label text — medium gray-brown */
  muted: "#6b6557",
  /** Placeholder / disabled text */
  placeholder: "#9b8f80",
  /** Accent blue — buttons, active states */
  accent: "#2563eb",
  /** Light accent background */
  accentBg: "#eff6ff",
  /** Accent text on light bg */
  accentText: "#1d4ed8",
  /** Success green */
  success: "#16a34a",
  /** Warning amber */
  warning: "#d97706",
  /** Danger red */
  danger: "#dc2626",
  /**
   * Icon badge background — ONLY for AppHeader's icon square.
   * ALWAYS pair with color:"#fff". Never use on pills, tags, or inline labels.
   */
  iconBg: "#2a2722",
} as const;
