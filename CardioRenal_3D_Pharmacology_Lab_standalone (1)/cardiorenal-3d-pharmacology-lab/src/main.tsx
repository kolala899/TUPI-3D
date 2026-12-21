import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { loadPacks, anatomyBase } from "./packs";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) { console.error(error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: 24, fontFamily: "system-ui", color: "#7f1d1d" }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>Something went wrong</h2>
        <pre style={{ whiteSpace: "pre-wrap", marginTop: 8, fontSize: 13 }}>{this.state.error.message}</pre>
        <button style={{ marginTop: 12, padding: "6px 12px", border: "1px solid #ccc", borderRadius: 8 }}
          onClick={() => { try { localStorage.removeItem("crl.state.v1"); } catch { /* ignore */ } location.reload(); }}>
          Reset saved state and reload
        </button>
      </div>
    );
  }
}

function Splash({ label, pct, error }: { label: string; pct: number; error: string | null }) {
  return (
    <div style={{ minHeight: "100vh", background: "#0b1020", color: "#e8eefc", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui", padding: 24 }}>
      <div style={{ maxWidth: 440, width: "100%" }}>
        <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-.01em" }}>CardioRenal 3D Pharmacology Lab</div>
        {error ? (
          <>
            <p style={{ marginTop: 10, fontSize: 13.5, lineHeight: 1.55, color: "#fca5a5" }}>{error}</p>
            <p style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.55, color: "rgba(232,238,252,.65)" }}>
              The anatomy packs are served from <code>{anatomyBase()}</code>. They ship in <code>public/anatomy/</code>;
              check that your host serves that folder, or set <code>VITE_ANATOMY_URL</code> to where you put them.
            </p>
          </>
        ) : (
          <>
            <p style={{ marginTop: 8, fontSize: 13, color: "rgba(232,238,252,.7)" }}>Loading the {label} …</p>
            <div style={{ marginTop: 12, height: 6, borderRadius: 999, background: "rgba(255,255,255,.12)", overflow: "hidden" }}>
              <div style={{ width: `${Math.round(pct * 100)}%`, height: "100%", background: "#f5c56b", transition: "width .3s ease" }} />
            </div>
            <p style={{ marginTop: 10, fontSize: 12, color: "rgba(232,238,252,.45)" }}>About 6 MB of scan-derived meshes, loaded once and cached by the browser.</p>
          </>
        )}
      </div>
    </div>
  );
}

function Boot() {
  const [st, setSt] = React.useState<{ ready: boolean; pct: number; label: string; error: string | null }>({ ready: false, pct: 0, label: "anatomy", error: null });
  React.useEffect(() => {
    let live = true;
    loadPacks((pct, label) => { if (live) setSt((s) => ({ ...s, pct, label })); })
      .then(() => { if (live) setSt((s) => ({ ...s, ready: true })); })
      .catch((e: any) => { if (live) setSt((s) => ({ ...s, error: e?.message ?? String(e) })); });
    return () => { live = false; };
  }, []);
  if (!st.ready) return <Splash label={st.label} pct={st.pct} error={st.error} />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(<ErrorBoundary><Boot /></ErrorBoundary>);
const fireResize = () => requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))));
if (document.readyState === "complete") fireResize(); else window.addEventListener("load", fireResize, { once: true });
