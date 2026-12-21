// Whole-body atlas UI: stage toolbar (sex, system layers, views), selected-organ card, organ panel with
// AI tutor, findings list and model-derived findings from the cardiorenal simulator.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Select, Slider, Textarea, anthropicStream } from "./reusable";
import { Search, Send, X, Crosshair, ZoomIn, Plus, Trash2, MapPin, Eye, EyeOff, Focus, Shirt } from "lucide-react";
import { Panel, Badge, T } from "./ui";
import { CATALOG, SYSTEMS, LESION_META, LESION_TYPES, baseId, organLabel, type BodyFinding, type LesionType, type LesionSite, type SystemKey, type ZoomScene } from "./atlasCatalog";
import { DEFAULT_LAYERS, SKIN_TONES, SKIN_TONE_NAMES, packMeta, type LayerMode, type Sex, type BodyView } from "./body";
import { grossText } from "./deform";
import type { ClinicalEvent, SimState, Patient } from "./model";

export type Layers = Partial<Record<SystemKey, LayerMode>>;
const NEXT: Record<LayerMode, LayerMode> = { on: "ghost", ghost: "off", off: "on" };
const sysOf = (sex: Sex) => { const m = new Map<string, SystemKey>(); packMeta(sex).parts.forEach((p) => m.set(p.name, p.sys)); return m; };

export function organZoom(id: string): ZoomScene | undefined {
  const z = CATALOG[baseId(id)]?.zoom; if (z) return z;
  if (id.startsWith("heart_")) return "heart";
  return undefined;
}

/** Findings implied by the simulator state (acute event, LVH, CKD, renal artery stenosis, congestion). */
export function derivedFindings(ev: ClinicalEvent, s: SimState, pt: Patient): BodyFinding[] {
  const out: BodyFinding[] = []; const r2 = (x: number) => Math.round(Math.max(0.15, Math.min(1, x)) * 20) / 20;
  if (ev.cardiac !== "none") {
    const art = ev.artery.toUpperCase();
    out.push({ organ: "coronary_arteries", type: ev.cardiac === "angina" ? "obstruction" : "thrombus", severity: r2(ev.stenosis / 100), label: ev.cardiac === "angina" ? `${art} stenosis ${ev.stenosis}%` : `${art} occlusion`, auto: true });
    const site: LesionSite = ev.artery === "lad" ? "anterior" : ev.artery === "lcx" ? "lateral" : "posterior";
    out.push({ organ: "heart_LV", type: "infarct", site, severity: ev.cardiac === "stemi" ? 0.9 : ev.cardiac === "nstemi" ? 0.55 : 0.3, label: ev.cardiac === "stemi" ? "Transmural infarct" : ev.cardiac === "nstemi" ? "Subendocardial infarct" : "Demand ischaemia", auto: true });
  }
  if (ev.stroke !== "none") {
    const sd = ev.side;
    if (ev.stroke === "ich" || ev.stroke === "lacunar") {
      const organ = ev.strokeSite === "thalamus" ? `thalamus_${sd}` : ev.strokeSite === "pons" ? "pons" : ev.strokeSite === "cerebellum" ? `cerebellum_${sd}` : `basal_ganglia_${sd}`;
      out.push(ev.stroke === "ich" ? { organ, type: "haemorrhage", severity: r2(ev.volume / 60), label: `ICH ${ev.volume} mL`, auto: true } : { organ, type: "infarct", severity: 0.3, label: "Lacunar infarct", auto: true });
    } else {
      const organ = ev.stroke === "mca" ? `temporal_${sd}` : ev.stroke === "aca" ? `frontal_${sd}` : `occipital_${sd}`;
      out.push({ organ, type: "infarct", severity: 0.7, site: ev.stroke === "aca" ? "medial" : "diffuse", label: `${ev.stroke.toUpperCase()} infarct`, auto: true });
      if (ev.stroke === "mca") out.push({ organ: `parietal_${sd}`, type: "infarct", severity: 0.6, site: "diffuse", label: "MCA territory", auto: true });
    }
  }
  const A = (organ: string, type: LesionType, sev: number, label: string, note: string, site?: LesionSite) => out.push({ organ, type, severity: r2(sev), label, note, site, auto: true });
  const yrs = pt.years ?? 0;
  // heart: hypertrophy vs dilated / failing ventricle (one enlargement per chamber)
  if (s.LVMI > 115) A("heart_LV", "enlargement", (s.LVMI - 115) / 70, `LVH · LVMI ${Math.round(s.LVMI)}`, "Concentric hypertrophy from chronic pressure load.");
  else if (s.EF < 0.45) A("heart_LV", "enlargement", (0.5 - s.EF) / 0.3, `Dilated LV · EF ${Math.round(s.EF * 100)}%`, "Systolic failure: the ventricle dilates to preserve stroke volume.");
  if (s.LVMI > 115 && s.EF < 0.45) A("heart_LV", "fibrosis", (0.5 - s.EF) / 0.3, `Reduced EF ${Math.round(s.EF * 100)}%`, "Hypertrophied ventricle now failing (HFrEF).", "diffuse");
  if (s.EDP > 16) A("heart_LA", "enlargement", (s.EDP - 14) / 16, `LA dilated · LVEDP ${Math.round(s.EDP)}`, "Raised filling pressure stretches the left atrium (AF risk).");
  // potassium → conduction system
  if (s.K >= 5.5) A("heart_septum", "inflammation", (s.K - 5) / 2, `Hyperkalaemia · K⁺ ${s.K.toFixed(1)}`, "Peaked T waves, widened QRS, risk of brady-arrest.", "diffuse");
  else if (s.K < 3.5) A("heart_septum", "inflammation", (3.7 - s.K) / 1.2, `Hypokalaemia · K⁺ ${s.K.toFixed(1)}`, "U waves, ectopy; arrhythmia risk with digoxin.", "diffuse");
  // congestion
  if (s.EDP > 20) {
    A("lung_RLL", "effusion", (s.EDP - 18) / 14, "Pulmonary congestion", "Raised LVEDP transmits back to pulmonary capillaries.");
    A("lung_LLL", "effusion", (s.EDP - 20) / 14, "Pleural effusion", "Bilateral basal transudate in left heart failure.");
  }
  if (s.EDP > 22 || pt.volume >= 10) {
    A("liver", "enlargement", Math.max((s.EDP - 20) / 15, (pt.volume - 6) / 14), "Congestive hepatomegaly", "Raised venous pressure engorges the liver.");
    A("foot", "effusion", Math.max((s.EDP - 18) / 14, (pt.volume - 4) / 14), "Pitting oedema", "Salt and water retention pools in dependent tissue.");
  }
  // volume state
  if (pt.volume >= 8) A("venae_cavae", "enlargement", (pt.volume - 4) / 16, `Distended IVC · ECF +${Math.round(pt.volume)}%`, "Volume overload: plethoric IVC, raised JVP.");
  else if (pt.volume <= -10) A("venae_cavae", "atrophy", (-pt.volume - 6) / 18, `Collapsed IVC · ECF ${Math.round(pt.volume)}%`, "Volume depletion: pre-renal state, RAAS maximally on.");
  // hypertension target-organ damage
  if (s.SBP >= 145) A("aorta", "fibrosis", (s.SBP - 135) / 60, `Arterial stiffening · SBP ${Math.round(s.SBP)}`, "Pressure load stiffens the aorta and widens pulse pressure.", "diffuse");
  if (s.SBP >= 150 && yrs >= 2) A("eye", "inflammation", (s.SBP - 140) / 60, "Hypertensive retinopathy", "AV nipping and arteriolar narrowing on fundoscopy.", "diffuse");
  if (s.SBP >= 160 && yrs >= 8) A("basal_ganglia", "fibrosis", (s.SBP - 150) / 50, "Small-vessel disease", "Lipohyalinosis; risk of lacunes and deep haemorrhage.");
  // kidney
  if (s.eGFR < 60) A("kidney", "atrophy", (60 - s.eGFR) / 50, `CKD · eGFR ${Math.round(s.eGFR)}`, "Nephron loss shrinks the kidneys.");
  if (s.UACR >= 30) A("kidney", "fibrosis", Math.log10(s.UACR / 15) / 1.6, `Albuminuria · UACR ${Math.round(s.UACR)}`, s.UACR >= 300 ? "Severely increased (A3): glomerular barrier damage." : "Moderately increased (A2): early glomerular injury.", "diffuse");
  if (s.eGFR >= 60 && s.eGFR < 70 && pt.volume <= -10) A("kidney", "infarct", 0.4, "Pre-renal hypoperfusion", "Low renal blood flow; GFR held up by Ang II.");
  if (pt.ras >= 50) A("renal_vessels", "obstruction", pt.ras / 100, `Renal artery stenosis ${pt.ras}%`, "Low perfusion pressure drives renin release.");
  if (s.glycosuria > 0.15) A("bladder", "inflammation", s.glycosuria, "Glycosuria", "Filtered glucose exceeds SGLT2 capacity (or SGLT2 blocked).", "diffuse");
  // diabetes
  if (pt.diabetes >= 0.2) {
    A("pancreas", "atrophy", pt.diabetes * 0.9, "Type 2 diabetes", "β-cell failure and insulin resistance.");
    if (yrs >= 5) A("eye", "haemorrhage", pt.diabetes * Math.min(1, yrs / 15), "Diabetic retinopathy", "Microaneurysms and dot-blot haemorrhages.");
    if (yrs >= 10) A("foot", "ulcer", pt.diabetes * 0.8, "Neuropathic foot ulcer", "Sensory neuropathy plus microvascular disease.", "lower");
  }
  // advanced CKD complications
  if (s.eGFR < 30) {
    A("thyroid", "enlargement", (30 - s.eGFR) / 25, "Secondary hyperparathyroidism", "Phosphate retention and low calcitriol drive PTH (parathyroids sit behind the thyroid).");
    A("spine_lumbar", "fibrosis", (30 - s.eGFR) / 25, "Renal osteodystrophy", "CKD–MBD: high-turnover bone disease.", "diffuse");
    A("femur", "atrophy", (35 - s.eGFR) / 30, "Anaemia of CKD", "Low erythropoietin; marrow under-stimulated.", "diffuse");
  }
  const seen = new Set<string>();
  const uniq = out.filter((f) => { const k = f.organ + ":" + f.type; if (seen.has(k)) return false; seen.add(k); return true; });
  return uniq.sort((a, b) => b.severity - a.severity).slice(0, 12);
}

// ── Stage toolbar (dark, inside the 3D panel) ──
export function BodyToolbar({ sex, onSex, layers, onLayers, onView, isolate, onIsolate, look, onLook, tone, onTone, drape, onDrape, morph, onMorph }: {
  sex: Sex; onSex: (s: Sex) => void; layers: Layers; onLayers: (l: Layers) => void; onView: (v: BodyView) => void; isolate: boolean; onIsolate: (v: boolean) => void;
  look: "lifelike" | "atlas"; onLook: (v: "lifelike" | "atlas") => void; tone: number; onTone: (t: number) => void; drape: boolean; onDrape: (v: boolean) => void;
  morph: number; onMorph: (v: number) => void;
}) {
  const life = look === "lifelike";
  const pill = (on: boolean, accent = "#f5c56b"): React.CSSProperties => ({ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer", minHeight: 30,
    border: `1px solid ${on ? accent : "rgba(255,255,255,.18)"}`, background: on ? accent + "2e" : "transparent", color: on ? accent : "rgba(255,255,255,.7)" });
  return (
    <div style={{ padding: "0 12px 10px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="flex items-center gap-2 flex-wrap">
        <div className="crl-seg" role="group" aria-label="Appearance">
          {([["atlas", "Anatomy"], ["lifelike", "Lifelike"]] as const).map(([k, l]) => <button key={k} aria-pressed={look === k} data-csa-param="look" onClick={() => onLook(k)} style={{ padding: "5px 9px", fontSize: 12.5, minHeight: 30 }}>{l}</button>)}
        </div>
        <div className="crl-seg" role="group" aria-label="Body model">
          {([["f", "Female"], ["m", "Male"]] as const).map(([k, l]) => <button key={k} aria-pressed={sex === k} data-csa-param="sex" onClick={() => onSex(k)} style={{ padding: "5px 9px", fontSize: 12.5, minHeight: 30 }}>{l}</button>)}
        </div>
        <div className="crl-seg" role="group" aria-label="View">
          {([["full", "Full"], ["head", "Head"], ["thorax", "Chest"], ["abdomen", "Abdomen"], ["pelvis", "Pelvis"], ["back", "Back"]] as const).map(([k, l]) =>
            <button key={k} onClick={() => onView(k)} style={{ padding: "5px 9px", fontSize: 12.5, minHeight: 30 }}>{l}</button>)}
        </div>
      </div>
      <div className="flex gap-1 crl-noscroll items-center" style={{ overflowX: "auto", scrollbarWidth: "none" }} role="group" aria-label="Body systems">
        {life && <>
          <span className="flex items-center gap-1" role="group" aria-label="Skin tone" style={{ flexShrink: 0, padding: "0 4px" }}>
            {SKIN_TONES.map((c, i) => (
              <button key={i} aria-pressed={tone === i} data-csa-param="tone" title={`${SKIN_TONE_NAMES[i]} skin`} aria-label={`${SKIN_TONE_NAMES[i]} skin`} onClick={() => onTone(i)}
                style={{ width: 24, height: 24, borderRadius: 12, cursor: "pointer", background: "#" + c.toString(16).padStart(6, "0"), border: tone === i ? "2px solid #fff" : "2px solid rgba(255,255,255,.15)", boxShadow: tone === i ? "0 0 0 2px rgba(245,197,107,.6)" : "none", flexShrink: 0 }} />
            ))}
          </span>
          <button aria-pressed={drape} data-csa-param="drape" onClick={() => onDrape(!drape)} title="Plain underwear for teaching in groups" style={pill(drape, "#93c5fd")}><Shirt size={13} /> Draped</button>
          <span style={{ width: 1, alignSelf: "stretch", flexShrink: 0, background: "rgba(255,255,255,.14)", margin: "4px 2px" }} />
        </>}
        <button aria-pressed={isolate} data-csa-param="isolate" onClick={() => onIsolate(!isolate)} title="Spotlight: ghost everything except the selected organ or the findings"
          style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer", minHeight: 30,
            border: `1px solid ${isolate ? "#f5c56b" : "rgba(255,255,255,.18)"}`, background: isolate ? "rgba(245,197,107,.18)" : "transparent", color: isolate ? "#f5c56b" : "rgba(255,255,255,.7)" }}>
          <Focus size={13} /> Spotlight
        </button>
        <span className="crl-seg" role="group" aria-label="Gross morphology" style={{ padding: 2, flexShrink: 0 }} title="How strongly each condition deforms the organ it sits on (shape, size, surface). ×1 is the change described in the finding; ×2 exaggerates it for teaching.">
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "rgba(255,255,255,.5)", padding: "0 6px", alignSelf: "center" }}>Morphology</span>
          {([[0, "Off"], [1, "×1"], [2, "×2"], [3, "×3"]] as const).map(([v, l]) => (
            <button key={v} aria-pressed={Math.round(morph) === v} data-csa-param="morph" onClick={() => onMorph(v)} style={{ padding: "4px 9px", minHeight: 28, fontSize: 12 }}>{l}</button>
          ))}
        </span>
        <span style={{ width: 1, flexShrink: 0, background: "rgba(255,255,255,.14)", margin: "4px 2px" }} />
        {SYSTEMS.filter((s) => !(life && s.key === "integument")).map((s) => {
          const m = layers[s.key] ?? DEFAULT_LAYERS[s.key];
          return (
            <button key={s.key} onClick={() => onLayers({ ...layers, [s.key]: NEXT[m] })} title={`${s.label}: ${m} (tap to cycle on → ghost → off)`}
              style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer", minHeight: 30,
                border: `1px solid ${m === "off" ? "rgba(255,255,255,.14)" : s.color + (m === "on" ? "" : "88")}`,
                background: m === "on" ? s.color + "2e" : "transparent", color: m === "off" ? "rgba(255,255,255,.4)" : "#fff", textDecoration: m === "off" ? "line-through" : "none" }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: m === "off" ? "transparent" : s.color, border: `1.5px solid ${s.color}`, opacity: m === "ghost" ? 0.5 : 1 }} />
              {s.label}{m === "ghost" ? <span style={{ opacity: 0.6, fontWeight: 500 }}> · ghost</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Floating card over the viewer for the selected / hovered organ ──
export function OrganChip({ id, findings, onClose, onFocus, onMore, onZoom, hover }: {
  id: string; findings: BodyFinding[]; onClose: () => void; onFocus: () => void; onMore: () => void; onZoom?: () => void; hover?: boolean;
}) {
  const info = CATALOG[baseId(id)];
  return (
    <div className="crl-fade" style={{ position: "absolute", left: 10, right: 10, bottom: 10, maxWidth: 420, background: "rgba(12,18,38,.88)", color: "#fff", border: "1px solid rgba(160,190,255,.3)", borderRadius: 14, padding: "10px 12px", backdropFilter: "blur(8px)", pointerEvents: hover ? "none" : "auto" }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0" style={{ flex: 1 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "#9ad1ff" }}>{info?.region ?? "Structure"}{hover ? " · tap to select" : ""}</div>
          <div style={{ fontSize: 15, fontWeight: 800, marginTop: 1 }}>{organLabel(id)}</div>
          {!hover && info && <div style={{ fontSize: 12.5, color: "rgba(255,255,255,.75)", marginTop: 3, lineHeight: 1.45, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{info.fn}</div>}
          {findings.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{findings.map((f, i) => <span key={i} style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, border: `1px solid ${LESION_META[f.type].color}`, color: "#fff" }}><span style={{ color: LESION_META[f.type].color }}>●</span> {f.label}</span>)}</div>}
          {!hover && findings.length > 0 && (() => { const g = grossText(findings[0].organ, findings[0]); if (!g) return null; return (
            <div style={{ marginTop: 6, fontSize: 12, color: "rgba(255,255,255,.82)", lineHeight: 1.45, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              <strong style={{ color: "#ffd9a8" }}>{g.title}.</strong> {g.gross}
            </div>); })()}
        </div>
        {!hover && <button onClick={onClose} aria-label="Clear selection" style={{ background: "transparent", border: 0, color: "rgba(255,255,255,.7)", cursor: "pointer", padding: 2 }}><X size={16} /></button>}
      </div>
      {!hover && <div className="flex gap-2 mt-2 flex-wrap">
        <button className="crl-darkbtn" onClick={onFocus} style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}><Crosshair size={13} /> Focus</button>
        <button className="crl-darkbtn primary" onClick={onMore} style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}>Learn about it</button>
        {onZoom && <button className="crl-darkbtn" onClick={onZoom} style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}><ZoomIn size={13} /> Detailed model</button>}
      </div>}
    </div>
  );
}

// ── Atlas tab: organ search, organ card + tutor, findings list and editor ──
export function AtlasPanel({ sex, selected, onSelect, findings, auto, showAuto, onShowAuto, onFindings, onZoom, caseContext }: {
  sex: Sex; selected: string | null; onSelect: (id: string | null, fly?: boolean) => void;
  findings: BodyFinding[]; auto: BodyFinding[]; showAuto: boolean; onShowAuto: (v: boolean) => void; onFindings: (f: BodyFinding[]) => void;
  onZoom: (z: ZoomScene) => void; caseContext: string;
}) {
  const sys = useMemo(() => sysOf(sex), [sex]);
  const ids = useMemo(() => [...sys.keys()].sort((a, b) => organLabel(a).localeCompare(organLabel(b))), [sys]);
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(); if (t.length < 2) return [];
    return ids.filter((id) => { const i = CATALOG[baseId(id)]; return organLabel(id).toLowerCase().includes(t) || (i?.dx ?? []).some((d) => d.toLowerCase().includes(t)) || (i?.region ?? "").toLowerCase() === t; }).slice(0, 8);
  }, [q, ids]);
  const all = [...findings, ...(showAuto ? auto : [])];
  const onOrgan = (f: BodyFinding, id: string) => f.organ === id || (f.organ === baseId(id) && f.organ !== id);
  const sysColor = (id: string) => SYSTEMS.find((s) => s.key === sys.get(id))?.color ?? T.muted;
  const firstPart = (organ: string) => (sys.has(organ) ? organ : ids.find((i) => baseId(i) === organ) ?? null);

  return (
    <>
      <Panel eyebrow="Whole-body atlas" title={selected ? organLabel(selected) : "Pick any organ"} icon={<MapPin size={16} />} accent={T.teal}
        actions={selected ? <Button size="sm" variant="ghost" onClick={() => onSelect(null)}>Clear</Button> : undefined}>
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${T.line}`, borderRadius: 12, padding: "8px 12px", background: "#fff" }}>
            <Search size={15} color={T.muted} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search organs or diseases (e.g. pancreas, gout, TB)" aria-label="Search organs"
              style={{ border: 0, outline: "none", flex: 1, fontSize: 14, background: "transparent", minWidth: 0 }} />
            {q && <button onClick={() => setQ("")} aria-label="Clear search" style={{ border: 0, background: "transparent", cursor: "pointer", color: T.muted }}><X size={14} /></button>}
          </div>
          {hits.length > 0 && <div style={{ marginTop: 6, border: `1px solid ${T.line}`, borderRadius: 12, overflow: "hidden" }}>
            {hits.map((id) => <button key={id} onClick={() => { onSelect(id, true); setQ(""); }}
              style={{ display: "flex", width: "100%", gap: 8, alignItems: "center", padding: "8px 12px", border: 0, borderTop: `1px solid ${T.line}`, background: "#fff", cursor: "pointer", textAlign: "left", fontSize: 13.5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: sysColor(id) }} />
              <span style={{ fontWeight: 600, color: T.ink }}>{organLabel(id)}</span>
              <span style={{ marginLeft: "auto", fontSize: 12, color: T.muted }}>{CATALOG[baseId(id)]?.region}</span>
            </button>)}
          </div>}
        </div>
        {selected ? <OrganInfoBlock key={selected} id={selected} sex={sex} color={sysColor(selected)} findings={all.filter((f) => onOrgan(f, selected))}
          onZoom={onZoom} onFindings={(add) => onFindings([...findings, add])} caseContext={caseContext} />
          : <p className="text-sm mt-3" style={{ color: T.muted, lineHeight: 1.55 }}>Tap any structure in the 3D body, or search above. Use the system chips under the viewer to show, ghost or hide skin, skeleton, organs and vessels. {sex === "f" ? "Switch to the male model" : "Switch to the female model"} for sex-specific anatomy.</p>}
      </Panel>

      <Panel eyebrow="Findings" title={all.length ? `${all.length} finding${all.length === 1 ? "" : "s"} on the body` : "No findings placed"} icon={<Eye size={16} />} accent={T.crimson}>
        {all.length === 0 && <p className="text-sm" style={{ color: T.muted, lineHeight: 1.55 }}>Describe a scenario in the Case tab and the AI tutor places each lesion on the organ where it belongs. You can also add one yourself from any organ card above.</p>}
        <div className="flex flex-col gap-2">
          {all.map((f, i) => {
            const mine = i < findings.length;
            const part = firstPart(f.organ);
            return (
              <div key={i} className="flex items-center gap-2" style={{ padding: "8px 10px", border: `1px solid ${T.line}`, borderRadius: 12, borderLeft: `4px solid ${LESION_META[f.type].color}` }}>
                <button onClick={() => part && onSelect(part, true)} disabled={!part} className="min-w-0" style={{ flex: 1, textAlign: "left", background: "transparent", border: 0, cursor: part ? "pointer" : "default", padding: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: T.ink }}>{f.label || LESION_META[f.type].label}</div>
                  <div style={{ fontSize: 12, color: T.muted }}>{organLabel(f.organ)} · {LESION_META[f.type].label}{f.site && f.site !== "diffuse" ? ` · ${f.site}` : ""}</div>
                  {f.note && <div style={{ fontSize: 12, color: T.ink2, marginTop: 2, lineHeight: 1.45 }}>{f.note}</div>}
                  {(() => { const g = grossText(f.organ, f); if (!g) return null; return (
                    <div style={{ marginTop: 5, paddingTop: 5, borderTop: `1px dashed ${T.line}` }}>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".05em", textTransform: "uppercase", color: g.shape ? T.teal : T.muted }}>{g.shape ? "Gross appearance · shown in 3D" : "Gross appearance · no shape change"}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: T.ink, marginTop: 1 }}>{g.title}</div>
                      <div style={{ fontSize: 12, color: T.ink2, marginTop: 2, lineHeight: 1.5 }}>{g.gross}</div>
                    </div>); })()}
                </button>
                {!mine ? <Badge tone="info">model</Badge> : <button onClick={() => onFindings(findings.filter((_, j) => j !== i))} aria-label="Remove finding" style={{ border: 0, background: "transparent", cursor: "pointer", color: T.muted }}><Trash2 size={14} /></button>}
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          <button className="crl-chipbtn" aria-pressed={showAuto} onClick={() => onShowAuto(!showAuto)}>{showAuto ? <Eye size={12} style={{ display: "inline", verticalAlign: "-1px" }} /> : <EyeOff size={12} style={{ display: "inline", verticalAlign: "-1px" }} />} Model-derived findings{auto.length ? ` (${auto.length})` : ""}</button>
          {findings.length > 0 && <Button size="sm" variant="ghost" onClick={() => onFindings([])}>Clear my findings</Button>}
        </div>
        <p className="text-xs mt-2" style={{ color: "#94a3b8", lineHeight: 1.5 }}>“Model” findings follow the simulator: coronary or stroke events, LVH, CKD, renal artery stenosis and congestion. They change as you prescribe drugs or play the 10-year timeline.</p>
      </Panel>
    </>
  );
}

const SITES: LesionSite[] = ["diffuse", "upper", "lower", "anterior", "posterior", "medial", "lateral", "central"];

function OrganInfoBlock({ id, color, findings, onZoom, onFindings, caseContext }: {
  id: string; sex: Sex; color: string; findings: BodyFinding[]; onZoom: (z: ZoomScene) => void; onFindings: (f: BodyFinding) => void; caseContext: string;
}) {
  const info = CATALOG[baseId(id)]; const zoom = organZoom(id);
  const [adding, setAdding] = useState(false);
  const [nf, setNf] = useState<{ type: LesionType; severity: number; site: LesionSite; label: string }>({ type: "mass", severity: 0.6, site: "diffuse", label: "" });
  const [ans, setAns] = useState(""); const [busy, setBusy] = useState(false); const [qq, setQq] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [ans]);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setBusy(true); setAns(""); setQq("");
    const prompt = `You are an expert AI tutor, an anatomy, pathology and pharmacology tutor for medical students in sub-Saharan Africa (Zambia). Be accurate, concise and clinically oriented: short paragraphs or bullets, under 250 words. Mention locally relevant points only where they matter. Educational use only.

STRUCTURE: ${organLabel(id)} (${info?.region ?? ""})
${findings.length ? `FINDINGS PLACED ON IT IN THIS CASE: ${findings.map((f) => `${f.label} (${f.type}${f.site ? ", " + f.site : ""})`).join("; ")}` : ""}
CURRENT CASE: ${caseContext}

QUESTION: ${question}`;
    try { await anthropicStream({ messages: [{ role: "user", content: prompt }], max_tokens: 1200 }, (c: string) => setAns((a) => a + c)); }
    catch (e: any) { setAns("The tutor is unavailable right now (" + (e?.message ?? e) + ")."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span style={{ width: 10, height: 10, borderRadius: 5, background: color }} />
        <span className="text-xs" style={{ color: T.muted, fontWeight: 600 }}>{info?.region}</span>
        {findings.map((f, i) => <Badge key={i} tone="danger">{f.label}</Badge>)}
      </div>
      {info ? <>
        <p className="text-sm mt-2" style={{ lineHeight: 1.6, color: T.ink }}>{info.about}</p>
        <div className="text-sm mt-2" style={{ lineHeight: 1.55 }}><strong>Function:</strong> {info.fn}</div>
        {info.dx.length > 0 && <div className="mt-2"><div className="text-sm font-semibold mb-1">Common disease here</div>
          <div className="flex flex-wrap gap-1">{info.dx.map((d) => <button key={d} className="crl-chipbtn" style={{ fontSize: 12, padding: "4px 10px", minHeight: 28 }} onClick={() => ask(`Explain ${d} in the ${organLabel(id).toLowerCase()}: pathophysiology, key signs, investigations and drug treatment.`)}>{d}</button>)}</div></div>}
        <div className="mt-3 p-3 rounded-xl text-sm" style={{ background: "#f6f3ec", lineHeight: 1.55 }}><strong style={{ color: T.gold }}>Zambia & region:</strong> {info.ssa}</div>
      </> : <p className="text-sm mt-2" style={{ color: T.muted }}>No catalogue entry yet; ask the AI tutor below.</p>}
      <div className="flex gap-2 mt-3 flex-wrap">
        {zoom && <Button size="sm" variant="primary" onClick={() => onZoom(zoom)}><ZoomIn size={14} /> Open detailed {zoom} model</Button>}
        <Button size="sm" variant="secondary" onClick={() => setAdding((a) => !a)}><Plus size={14} /> {adding ? "Cancel" : "Add a finding here"}</Button>
      </div>
      {adding && <div className="mt-3 p-3 rounded-xl crl-fade flex flex-col gap-2" style={{ border: `1px solid ${T.line}` }}>
        <Select label="Lesion type" value={nf.type} onChange={(v) => setNf({ ...nf, type: v as LesionType })} options={LESION_TYPES.map((t) => ({ value: t, label: LESION_META[t].label }))} />
        <Select label="Where in the organ" value={nf.site} onChange={(v) => setNf({ ...nf, site: v as LesionSite })} options={SITES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
        <Slider label="Severity" min={0.1} max={1} step={0.05} decimals={2} value={nf.severity} onChange={(v) => setNf({ ...nf, severity: v })} />
        <Textarea label="Label (optional)" value={nf.label} onChange={(v) => setNf({ ...nf, label: v })} rows={1} placeholder={LESION_META[nf.type].label} />
        <div><Button size="sm" variant="primary" onClick={() => { onFindings({ organ: id, type: nf.type, severity: nf.severity, site: nf.site, label: nf.label.trim() || LESION_META[nf.type].label }); setAdding(false); }}>Place on {organLabel(id).toLowerCase()}</Button></div>
      </div>}
      <div className="mt-4">
        <div className="text-sm font-semibold mb-1">Ask the AI tutor about this {findings.length ? "finding" : "structure"}</div>
        <div className="flex flex-wrap gap-1 mb-2">
          {(findings.length ? [`Why does ${findings[0].label.toLowerCase()} happen here?`, "Which drugs act on this organ in this case?", "What would I see on imaging?"]
            : ["Explain its anatomy and blood supply", "How do common drugs affect it?", "Clinical examination of this structure"]).map((s) =>
            <button key={s} className="crl-chipbtn" style={{ fontSize: 12, padding: "4px 10px", minHeight: 28 }} onClick={() => ask(s)} disabled={busy}>{s}</button>)}
        </div>
        {(ans || busy) && <div className="text-sm p-3 rounded-xl mb-2" style={{ background: "#f6f3ec", whiteSpace: "pre-wrap", lineHeight: 1.6, maxHeight: 340, overflowY: "auto" }}>{ans || "Thinking…"}<div ref={endRef} /></div>}
        <div className="flex gap-2 items-end">
          <div className="flex-1"><Textarea label="Your question" value={qq} onChange={setQq} rows={2} /></div>
          <Button variant="primary" size="sm" onClick={() => ask(qq)} disabled={busy || !qq.trim()}><Send size={14} /> Ask</Button>
        </div>
      </div>
    </div>
  );
}
