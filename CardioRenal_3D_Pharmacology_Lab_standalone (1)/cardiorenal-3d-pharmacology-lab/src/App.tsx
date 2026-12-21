import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  useAppState, AppShell, type CoachmarkStep, Banner, Button, Toggle, Pill, Select, Slider,
  FilterChips, StatGrid, DataTable, LineChart, RunButton, useRun, useOutputWriter, OutputFileList, EmptyState,
} from "./reusable";
import type { TableColumn } from "./reusable";
import {
  HeartPulse, Pill as PillIcon, Activity, RotateCcw, Brain, TrendingDown, AlertTriangle, FileDown, Stethoscope, Play, Pause, SkipBack,
  Clock, BookOpen, Sparkles, Trophy, GraduationCap, Tag, Layers, Target, ChevronRight, PersonStanding, Syringe,
  Keyboard, ShieldAlert, Maximize2, Minimize2,
} from "lucide-react";
import {
  simulate, trajectory, safetyAlerts, cascade, DRUGS, DRUG_ORDER, PRESETS, NO_EVENT, applyEvent,
  type DrugKey, type Patient, type SimState, type ClinicalEvent,
} from "./model";
import { PK, defaultRegimen, levelsOf, pdOf, pkParams, pkSummary, freqLabel, DEFAULT_PK_PT, type Regimen, type PKPatient } from "./pkpd";
import { PharmPanel } from "./pharmUI";
import { ScenarioCard, StudyGuideCard, EventCard, CaseTiles, BUILTIN, type StudyGuide } from "./guide";
import { Viewer, type SceneName } from "./scenes";
import { T, GLOBAL_CSS, TabBar, Badge, Panel, Vital, Meter, Kbd } from "./ui";

import { BodyToolbar, OrganChip, AtlasPanel, derivedFindings, organZoom, type Layers as BodyLayers } from "./atlasUI";
import { baseId, organLabel, CATALOG, LESION_META, type BodyFinding, type ZoomScene } from "./atlasCatalog";
import { grossText } from "./deform";
import type { Sex } from "./body";

type TabKey = "case" | "atlas" | "study" | "treat" | "pharm" | "outcomes" | "progress";
type CaseRec = { title: string; source: string; at: string; best: number; total: number; attempts: number; scene: string };
type Progress = { cases: Record<string, CaseRec>; pred: { c: number; n: number }; history: StudyGuide[] };
const NO_PROGRESS: Progress = { cases: {}, pred: { c: 0, n: 0 }, history: [] };

type Params = Patient & {
  preset: string;
  drugs: string[];
  scene: SceneName;
  predict: boolean;
  speed: string;
  labels: boolean;
  event: ClinicalEvent;
  cut: boolean;
  guide: StudyGuide | null;
  tab: TabKey;
  progress: Progress;
  sex: Sex;
  layers: BodyLayers;
  selected: string | null;
  isolate: boolean;
  findings: BodyFinding[];
  showAuto: boolean;
  look: "lifelike" | "atlas";
  bodyLook: "lifelike" | "atlas";
  tone: number;
  drape: boolean;
  morph: number;
  reg: Record<string, Regimen>;
  pkPt: PKPatient;
  pharmDrug: DrugKey;
};

const DEFAULTS: Params = {
  preset: "htn",
  ...PRESETS.htn.p,
  drugs: [],
  scene: "body",
  sex: "f",
  layers: {},
  selected: null,
  isolate: true,
  findings: [],
  showAuto: true,
  look: "atlas",
  bodyLook: "atlas",
  tone: 1,
  drape: true,
  morph: 2,
  predict: false,
  speed: "1",
  labels: true,
  event: NO_EVENT,
  cut: false,
  guide: null,
  tab: "case",
  progress: NO_PROGRESS,
  reg: {},
  pkPt: DEFAULT_PK_PT,
  pharmDrug: "acei",
};

const TOUR_STEPS: CoachmarkStep[] = [
  { header: "Present a case", body: "Type a patient story the way you would on a ward round (hypertensive emergency, inferior STEMI, putaminal haemorrhage…). The AI tutor builds the patient, places each lesion on the right organ of the 3D body and writes a study guide with a quiz. Four ready-made cases work offline.", dataCoachmarkStep: "scenario" },
  { header: "The bedside monitor", body: "Live vitals and labs from the simulated patient. They flash when a drug, event or year changes them; red tiles are out of range.", dataCoachmarkStep: "monitor" },
  { header: "A whole human body in 3D", body: "Drag to rotate, pinch or scroll to zoom. Anatomy view shows every organ in a glass body; Lifelike view shows a skinned patient, where tapping an organ's position opens a dissection window. Choose female or male, skin tone and drape, show or ghost each body system, and jump to Head, Chest, Abdomen or Pelvis. Every condition actually deforms the organ it sits on — hypertrophy, dilatation, shrinkage, granularity, compression, craters — and the Morphology control exaggerates or switches that off. The detailed Heart, Brain, Glomerulus and Nephron models respond live to the simulator.", dataCoachmarkStep: "viewer" },
  { header: "Fast-forward the disease", body: "Play runs 10 years in 12 seconds. The organs and numbers follow the patient as nephrons are lost on the current regimen.", dataCoachmarkStep: "timeline" },
  { header: "Dose-by-dose pharmacology", body: "The Pharm tab is a full clinical pharmacology window for whichever class you select: the concentration–time curve in THIS patient (their weight, age, eGFR, albumin, liver), the ADME journey organ by organ, the dose–response curve for benefit against harm, the mechanism chain from receptor to bedside, and dose-dependent adverse-effect risks. Change the dose there and the 3D organs, the monitor and the 10-year projection all follow.", dataCoachmarkStep: "tabs" },
  { header: "Your learning workspace", body: "Case → Atlas → Study guide → Treat → Pharm → Outcomes → Progress. The Atlas tab explains any organ you tap and lists every finding on the body. Badges show new guides, active drugs, safety alerts and your quiz accuracy.", dataCoachmarkStep: "tabs" },
];

const PATIENT_KEYS: (keyof Patient)[] = ["salt", "nephron", "diabetes", "htn", "ras", "contractility", "volume", "years"];

export default function App() {
  const state = useAppState<Params>({ defaults: DEFAULTS });
  if (state.loading) return <LoadingSkeleton />;
  return <AppContent state={state} />;
}

const fmt = (x: number | null | undefined, dp = 0) => (x == null || !isFinite(x) ? "—" : x.toFixed(dp));
const arrow = (d: number, tol: number) => (d > tol ? "↑" : d < -tol ? "↓" : "↔");

const eventLabel = (ev: ClinicalEvent) => {
  const out: string[] = [];
  if (ev.cardiac !== "none") out.push(`${ev.cardiac === "angina" ? `Angina · ${ev.stenosis}%` : ev.cardiac.toUpperCase()} ${ev.artery.toUpperCase()}`);
  if (ev.stroke !== "none") out.push(ev.stroke === "ich" ? `ICH · ${ev.strokeSite} ${ev.volume} mL (${ev.side})` : `${ev.stroke.toUpperCase()} infarct (${ev.side})`);
  return out;
};

function AppContent({ state }: { state: ReturnType<typeof useAppState<Params>> }) {
  const { params, setParams } = state;
  const patient: Patient = useMemo(() => {
    const p: any = {}; PATIENT_KEYS.forEach((k) => (p[k] = Number(params[k] ?? (DEFAULTS as any)[k]))); return p;
  }, [params]);
  const applied = useMemo(() => new Set((params.drugs ?? []) as DrugKey[]), [params.drugs]);
  const progress: Progress = { ...NO_PROGRESS, ...(params.progress ?? {}) };
  const tab: TabKey = (params.tab as TabKey) ?? "case";
  const setTab = (t: TabKey) => setParams({ tab: t });
  const [pending, setPending] = useState<DrugKey[] | null>(null);
  const [guess, setGuess] = useState<Record<string, string>>({});
  const [verdict, setVerdict] = useState<null | { rows: { k: string; you: string; model: string; ok: boolean }[]; from: string }>(null);
  const [showSliders, setShowSliders] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [seenGuide, setSeenGuide] = useState<string | null>(params.guide?.title ?? null);
  const [showKeys, setShowKeys] = useState(false);
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (tab === "study" && params.guide) setSeenGuide(params.guide.title); }, [tab, params.guide]);

  // ── prescription: dose, frequency and route per class, turned into effect levels ──
  const regBase: Record<string, Regimen> = useMemo(() => {
    const o: Record<string, Regimen> = {};
    DRUG_ORDER.forEach((k) => { const saved = (params.reg as any)?.[k]; o[k] = { ...defaultRegimen(k), ...(saved ?? {}), on: applied.has(k) }; });
    return o;
  }, [params.reg, applied]);
  const pkBase: PKPatient = useMemo(() => ({ ...DEFAULT_PK_PT, ...((params.pkPt as any) ?? {}) }), [params.pkPt]);
  const setReg = (r: Record<string, Regimen>) => {
    const on = DRUG_ORDER.filter((k) => r[k]?.on);
    const store: Record<string, Regimen> = {};
    DRUG_ORDER.forEach((k) => { store[k] = { dose: r[k].dose, freqH: r[k].freqH, route: r[k].route, on: !!r[k].on }; });
    setParams({ reg: store, drugs: on });
  };

  // ── disease-progression timeline (quarterly steps over 10 years) ──
  const [tIdx, setTIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const yearNow = tIdx / 4;
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setTIdx((i) => { if (i >= 40) { setPlaying(false); return 40; } return i + 1; });
    }, 300);
    return () => clearInterval(id);
  }, [playing]);
  const ev: ClinicalEvent = useMemo(() => ({ ...NO_EVENT, ...(params.event ?? {}) }), [params.event]);
  // Settle drug levels against eGFR (the drug changes eGFR, eGFR changes its clearance) in two passes.
  const settle = (pt: Patient) => {
    let eGFR = simulate(applyEvent(pt, ev), new Set()).eGFR;
    let lv = levelsOf(regBase, { ...pkBase, eGFR });
    for (let i = 0; i < 2; i++) { eGFR = simulate(applyEvent(pt, ev), lv).eGFR; lv = levelsOf(regBase, { ...pkBase, eGFR }); }
    return { levels: lv, pkPt: { ...pkBase, eGFR } as PKPatient };
  };
  // The 10-year projection uses the regimen as dosed today.
  const levels0 = useMemo(() => settle(patient).levels, [regBase, pkBase, patient, ev]); // eslint-disable-line react-hooks/exhaustive-deps
  const trajNone = useMemo(() => trajectory(patient, new Set(), 10), [patient]);
  const trajTx = useMemo(() => trajectory(patient, levels0, 10), [patient, levels0]);
  const ptTx: Patient = useMemo(() => tIdx === 0 ? patient : { ...patient, nephron: trajTx[tIdx].nephron, years: trajTx[tIdx].years }, [patient, trajTx, tIdx]);
  const ptNone: Patient = useMemo(() => tIdx === 0 ? patient : { ...patient, nephron: trajNone[tIdx].nephron, years: trajNone[tIdx].years }, [patient, trajNone, tIdx]);
  const base = useMemo(() => simulate(applyEvent(ptNone, ev), new Set()), [ptNone, ev]);
  // Levels at the current timepoint (accumulation rises as nephrons are lost).
  const { levels, pkPt } = useMemo(() => settle(ptTx), [regBase, pkBase, ptTx, ev]); // eslint-disable-line react-hooks/exhaustive-deps
  const tx = useMemo(() => simulate(applyEvent(ptTx, ev), levels), [ptTx, levels, ev]);
  const acuteBase = useMemo(() => tIdx === 0 ? base : simulate(applyEvent(ptTx, ev), new Set()), [ptTx, tIdx, base, ev]);
  const alerts = useMemo(() => safetyAlerts(acuteBase, tx, levels, ptTx), [acuteBase, tx, levels, ptTx]);
  const steps = useMemo(() => cascade(base, tx), [base, tx]);
  const dangerCount = alerts.filter((a) => a.level === "danger").length;

  // ── 3D viewer ──
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const ecgRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const sex: Sex = params.sex === "m" ? "m" : "f";
  const myFindings: BodyFinding[] = Array.isArray(params.findings) ? params.findings : [];
  const autoFindings = useMemo(() => derivedFindings(ev, tx, ptTx), [ev, tx, ptTx]);
  const autoKey = JSON.stringify(autoFindings);
  const shownFindings = useMemo(() => {
    const mine = new Set(myFindings.map((f) => baseId(f.organ) + ":" + f.type));
    return [...myFindings, ...(params.showAuto !== false ? autoFindings.filter((f) => !mine.has(baseId(f.organ) + ":" + f.type)) : [])];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(myFindings), autoKey, params.showAuto]);
  const look: "lifelike" | "atlas" = params.bodyLook === "lifelike" ? "lifelike" : "atlas";
  const tone = Number.isFinite(Number(params.tone)) ? Number(params.tone) : 1;
  const morph = Number.isFinite(Number(params.morph)) ? Math.max(0, Math.min(3, Number(params.morph))) : 2;
  const bodyOpts = useMemo(() => ({ sex, layers: params.layers ?? {}, selected: params.selected ?? null, findings: shownFindings, isolate: params.isolate !== false, cut: !!params.cut, labels: params.labels !== false, look, tone, drape: params.drape !== false, morph }),
    [sex, params.layers, params.selected, shownFindings, params.isolate, params.cut, params.labels, look, tone, params.drape, morph]);
  const bodyOptsRef = useRef(bodyOpts); bodyOptsRef.current = bodyOpts;
  const selectOrgan = (id: string | null, fly = false) => {
    setParams({ selected: id } as any);
    if (fly && viewerRef.current) setTimeout(() => viewerRef.current?.flyTo(id ?? "full"), 30);
  };
  const pickRef = useRef<(id: string | null) => void>(() => {});
  pickRef.current = (id) => { if (id === "skin" && params.selected !== "skin" && (params.layers?.integument ?? "ghost") === "ghost") id = null; selectOrgan(id); if (id && (tab === "case")) setTab("atlas"); };
  useEffect(() => { viewerRef.current?.setBody(bodyOpts); }, [bodyOpts]);
  const findingsKey = JSON.stringify(myFindings.map((f) => f.organ + f.type));
  const firstFly = useRef(true);
  useEffect(() => { // frame the scenario's lesions when a case places them
    if (firstFly.current) { firstFly.current = false; if (!myFindings.length) return; }
    if (params.scene === "body" && myFindings.length && !params.selected) { const t = setTimeout(() => viewerRef.current?.flyTo("findings"), 120); return () => clearTimeout(t); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingsKey, params.scene]);
  const zoomTo = (z: ZoomScene) => setParams({ scene: z } as any);
  useEffect(() => {
    if (!hostRef.current || !overlayRef.current) return;
    try {
      const vw = new Viewer(hostRef.current, overlayRef.current, ecgRef.current);
      viewerRef.current = vw;
      vw.cut = !!params.cut;
      vw.bodyOpts = bodyOptsRef.current;
      vw.onPick = (id) => pickRef.current(id);
      vw.onHover = (id) => setHoverId(id);
      vw.setScene(params.scene ?? "body");
    } catch (e: any) {
      setWebglError(`3D view unavailable on this device (WebGL could not start: ${e?.message ?? e}). The model, tables and charts still work.`);
    }
    return () => { viewerRef.current?.dispose(); viewerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { const vw = viewerRef.current; if (vw && vw.sceneName !== (params.scene ?? "body")) vw.setScene(params.scene ?? "body"); setHoverId(null); }, [params.scene]);
  useEffect(() => { viewerRef.current?.update(tx, applied, ptTx, ev); }, [tx, applied, ptTx, ev, params.scene]);
  useEffect(() => { viewerRef.current?.setCut(!!params.cut); }, [params.cut]);
  useEffect(() => { if (viewerRef.current) viewerRef.current.speed = Number(params.speed ?? 1); }, [params.speed]);
  useEffect(() => { if (viewerRef.current) viewerRef.current.showLabels = params.labels !== false; }, [params.labels]);

  // ── keyboard shortcuts (1–7 workspace, Space play/pause, 0 today, V reset view, F focus, ? help) ──
  const TAB_ORDER: TabKey[] = ["case", "atlas", "study", "treat", "pharm", "outcomes", "progress"];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const k = e.key;
      if (k >= "1" && k <= "7") { setParams({ tab: TAB_ORDER[Number(k) - 1] }); e.preventDefault(); return; }
      if (k === " ") { setPlaying((p) => { if (!p && tIdx >= 40) setTIdx(0); return !p; }); e.preventDefault(); return; }
      if (k === "0") { setPlaying(false); setTIdx(0); return; }
      if (k === "v" || k === "V") { viewerRef.current?.resetView(); return; }
      if (k === "f" || k === "F") { setFocus((f) => !f); return; }
      if (k === "?" || k === "/") { setShowKeys((s) => !s); return; }
      if (k === "Escape") { setShowKeys(false); if (params.selected) selectOrgan(null); return; }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tIdx, params.selected]);

  // ── progress tracking ──
  const recordCase = (g: StudyGuide, patch: Partial<CaseRec> = {}) => {
    const prev = progress.cases[g.title];
    const rec: CaseRec = { title: g.title, source: g.source, scene: g.scene, at: new Date().toISOString(), best: prev?.best ?? 0, total: prev?.total ?? g.mcq.length, attempts: prev?.attempts ?? 0, ...patch };
    const history = g.source === "ai" ? [g, ...progress.history.filter((h) => h.title !== g.title)].slice(0, 10) : progress.history;
    setParams({ progress: { ...progress, cases: { ...progress.cases, [g.title]: rec }, history } });
    return rec;
  };
  const onQuiz = (score: number, total: number) => {
    const g = params.guide; if (!g) return;
    const prev = progress.cases[g.title];
    recordCase(g, { best: Math.max(prev?.best ?? 0, score), total, attempts: (prev?.attempts ?? 0) + 1 });
  };

  // ── drugs / predict mode ──
  const onDrugChange = (vals: string[]) => {
    const next = vals as DrugKey[];
    if (params.predict) { setPending(next); setVerdict(null); }
    else setParams({ drugs: next });
  };
  const pendingDiff = useMemo(() => {
    if (!pending) return "";
    const add = pending.filter((d) => !applied.has(d)).map((d) => "+" + DRUGS[d].short);
    const rem = [...applied].filter((d) => !pending.includes(d)).map((d) => "−" + DRUGS[d].short);
    return [...add, ...rem].join("  ");
  }, [pending, applied]);
  const reveal = useRun(async () => {
    if (!pending) return;
    const before = tx;
    const pendReg: Record<string, Regimen> = {}; DRUG_ORDER.forEach((k) => (pendReg[k] = { ...regBase[k], on: pending.includes(k) }));
    const after = simulate(applyEvent(ptTx, ev), levelsOf(pendReg, pkPt));
    const truth: Record<string, string> = {
      eGFR: arrow((after.eGFR - before.eGFR) / before.eGFR, 0.03),
      SBP: arrow(after.SBP - before.SBP, 2),
      K: arrow(after.K - before.K, 0.08),
      UACR: arrow((after.UACR - before.UACR) / before.UACR, 0.08),
    };
    const rows = Object.keys(truth).map((k) => ({ k, you: guess[k] ?? "—", model: truth[k], ok: guess[k] === truth[k] }));
    setVerdict({ from: pendingDiff, rows });
    setParams({ drugs: pending, progress: { ...progress, pred: { c: progress.pred.c + rows.filter((r) => r.ok).length, n: progress.pred.n + rows.length } } });
    setPending(null); setGuess({});
  });

  const applyPreset = (key: string) => {
    const pr = PRESETS[key]; if (!pr) return;
    setParams({ preset: key, ...pr.p, drugs: [], event: NO_EVENT, guide: null }); setPending(null); setVerdict(null); setPlaying(false); setTIdx(0);
  };
  const applyGuide = (g: StudyGuide) => {
    const prev = progress.cases[g.title];
    const rec: CaseRec = { title: g.title, source: g.source, scene: g.scene, at: new Date().toISOString(), best: prev?.best ?? 0, total: prev?.total ?? g.mcq.length, attempts: prev?.attempts ?? 0 };
    const history = g.source === "ai" ? [g, ...progress.history.filter((h) => h.title !== g.title)].slice(0, 10) : progress.history;
    setParams({ ...(PRESETS.healthy?.p ?? {}), ...g.patient, preset: "custom", drugs: g.drugs, event: g.event, scene: g.scene, cut: g.cut, guide: g, tab: "study",
      sex: g.sex ?? sex, findings: g.findings ?? [], selected: null,
      progress: { ...progress, cases: { ...progress.cases, [g.title]: rec }, history } } as any);
    setPending(null); setVerdict(null); setPlaying(false); setTIdx(0);
  };
  const liveContext = `Scene ${params.scene}; timeline year ${yearNow}; drugs: ${[...applied].map((d) => DRUGS[d].label).join(", ") || "none"}; BP ${fmt(tx.SBP)}/${fmt(tx.DBP)} mmHg, HR ${fmt(tx.HR)}, EF ${fmt(tx.EF * 100)}%, LV wall ${fmt(tx.wall, 1)} mm, LVMI ${fmt(tx.LVMI)} g/m2, EDP ${fmt(tx.EDP)} mmHg, eGFR ${fmt(tx.eGFR)}, glomerular pressure ${fmt(tx.PGC, 1)} mmHg, UACR ${fmt(tx.UACR)} mg/g, K+ ${fmt(tx.K, 1)}, renin x${fmt(tx.renin, 1)}; event: ${JSON.stringify(ev)}; safety alerts: ${alerts.map((a) => a.text).join(" | ") || "none"}; body findings: ${shownFindings.map((f) => `${f.label} (${f.type}) on ${f.organ}`).join("; ") || "none"}; patient sex ${sex === "m" ? "male" : "female"}.`;
  const vsLabel = tIdx === 0 ? "untreated" : `untreated course, yr ${yearNow}`;

  // ── export ──
  const { writeOutput } = useOutputWriter();
  const [saving, setSaving] = useState(false);
  const exportReport = async () => {
    setSaving(true);
    try {
      const g = params.guide;
      const lines = [
        `# CardioRenal case report`, ``,
        `**Case:** ${g?.title ?? PRESETS[params.preset]?.label ?? "Custom patient"}`,
        ...(g ? [`**Vignette:** ${g.vignette}`, ``, `**Summary:** ${g.summary}`] : []),
        `**Patient settings:** ${PATIENT_KEYS.map((k) => `${k}=${patient[k]}`).join(", ")}`,
        `**Drugs:** ${[...applied].map((d) => `${DRUGS[d].label} — ${PK[d].agent.split(" (")[0]} ${regBase[d].dose} mg ${freqLabel(regBase[d].freqH)}${regBase[d].route === "iv" ? " IV" : ""} (effect ×${pdOf(d, regBase[d], pkPt).level.toFixed(2)})`).join("; ") || "none"}`,
        ...( applied.size ? [``, `## Clinical pharmacology at these doses`,
          `| Drug | Dose | Half-life here | Cmax | Cavg | Steady state | % of max effect |`, `|---|---|---|---|---|---|---|`,
          ...[...applied].map((d) => { const pp = pkParams(d, pkPt, regBase[d].route); const su = pkSummary(d, regBase[d], pkPt); const pdv = pdOf(d, regBase[d], pkPt);
            return `| ${PK[d].agent.split(" (")[0]} | ${regBase[d].dose} mg ${freqLabel(regBase[d].freqH)} | ${pp.t12.toFixed(1)} h (ref ${PK[d].t12H}) | ${su.cmax.toFixed(1)} ${PK[d].unit} | ${su.cavg.toFixed(1)} | ${pp.tssH.toFixed(0)} h | ${(pdv.frac * 100).toFixed(0)}% |`; }),
          `_PK patient: ${pkPt.weight} kg, age ${pkPt.age}, eGFR ${pkPt.eGFR.toFixed(0)}, albumin ${pkPt.albumin} g/L, hepatic impairment ${(pkPt.liver * 100).toFixed(0)}%._`] : []),
        ...(eventLabel(ev).length ? [`**Acute event:** ${eventLabel(ev).join("; ")}`] : []),
        ...(shownFindings.length ? [``, `## Findings on the 3D body`, ...shownFindings.flatMap((f) => { const g = grossText(f.organ, f);
          return [`- **${f.label}**: ${f.organ.replace(/_/g, " ")} (${f.type}${f.site ? ", " + f.site : ""}${f.auto ? ", from simulator" : ""})${f.note ? ". " + f.note : ""}`,
            ...(g ? [`  - _Gross appearance — ${g.title}_: ${g.gross}`] : [])]; }), ``] : []),
        `**Timepoint:** year ${yearNow} of the 10-year projection (functioning nephron mass ${fmt(ptTx.nephron)}% on regimen vs ${fmt(ptNone.nephron)}% untreated)`, ``,
        `| Variable | Untreated | Treated | Unit |`, `|---|---|---|---|`,
        ...steps.map((s) => `| ${s.label} | ${fmt(s.base, s.dp)} | ${fmt(s.tx, s.dp)} | ${s.unit} |`),
        `| SBP/DBP | ${fmt(base.SBP)}/${fmt(base.DBP)} | ${fmt(tx.SBP)}/${fmt(tx.DBP)} | mmHg |`,
        `| LVMI | ${fmt(base.LVMI)} | ${fmt(tx.LVMI)} | g/m² |`, `| EF | ${fmt(base.EF * 100)} | ${fmt(tx.EF * 100)} | % |`, ``,
        `## Safety alerts`, ...(alerts.length ? alerts.map((a) => `- [${a.level}] ${a.text}`) : ["- none"]), ``,
        `## 10-year eGFR`, `| Year | Untreated | Treated |`, `|---|---|---|`,
        ...[0, 8, 16, 24, 32, 40].map((i) => `| ${trajNone[i].t} | ${fmt(trajNone[i].eGFR)} | ${fmt(trajTx[i].eGFR)} |`), ``,
        ...(g ? [
          `## Symptoms`, ...g.symptoms.map((s) => `- **${s.symptom}**: ${s.mechanism}`), ``,
          `## Signs`, ...g.signs.map((s) => `- **${s.sign}**: ${s.mechanism}`), ``,
          `## Pathophysiology`, ...g.pathophysiology.map((s, i) => `${i + 1}. **${s.stage}**: ${s.detail}`), ``,
          `## Investigations`, ...g.investigations.map((s) => `- **${s.test}**: ${s.expected}. ${s.why}`), ``,
          `## Management`, ...g.management.map((m) => `- **${m.step}: ${m.drug_class}**: ${m.mechanism}${m.caution ? ` _Caution: ${m.caution}_` : ""}`), ``,
          `## Quiz`, ...g.mcq.flatMap((m, i) => [`${i + 1}. ${m.q}`, ...m.options.map((o, j) => `   ${String.fromCharCode(65 + j)}. ${o}`), `   _Answer: ${String.fromCharCode(65 + m.answer)}. ${m.explain}_`]), ``,
        ] : []),
        `_Teaching model (reduced-order cardiorenal simulation). Not for clinical decisions._`,
      ];
      await writeOutput("case_report", "cardiorenal_case_report.md", lines.join("\n"));
    } finally { setSaving(false); }
  };

  const drugValue = (pending ?? [...applied]) as string[];
  const deltaStr = (b: number, t: number, dp = 0, unit = "") => {
    const d = t - b; if (Math.abs(d) < Math.pow(10, -dp) / 2) return `no change vs ${vsLabel}`;
    return `${d > 0 ? "+" : ""}${d.toFixed(dp)}${unit} vs ${vsLabel}`;
  };

  const casCols: TableColumn<any>[] = [
    { key: "label", label: "Step", minWidth: 170 },
    { key: "b", label: "Untreated", align: "right" },
    { key: "t", label: "Treated", align: "right" },
    { key: "chg", label: "Change", align: "center", render: (v: string) => <span style={{ fontWeight: 700, color: v === "↑" ? T.crimson : v === "↓" ? T.blue : "#888" }}>{v}</span> },
    { key: "unit", label: "Unit" },
    { key: "note", label: "Where / why", minWidth: 200 },
  ];
  const casRows = steps.map((s) => ({
    label: s.label, b: fmt(s.base, s.dp), t: fmt(s.tx, s.dp), unit: s.unit, note: s.note,
    chg: arrow((s.tx - s.base) / (Math.abs(s.base) || 1), 0.02),
  }));

  const pvLoop = (s: SimState) => {
    const pts: { x: number; y: number }[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) pts.push({ x: s.EDV, y: s.EDP + (s.DBP - s.EDP) * (i / n) });
    for (let i = 0; i <= n; i++) { const f = i / n; pts.push({ x: s.EDV - (s.EDV - s.ESV) * f, y: s.DBP + (s.SBP - s.DBP) * Math.sin(Math.PI * Math.min(1, f * 1.25) / 2) - (f > 0.8 ? (f - 0.8) * 0.3 * s.SBP * 0.3 : 0) }); }
    for (let i = 0; i <= n; i++) pts.push({ x: s.ESV, y: pts[pts.length - 1].y * (1 - i / n) + 4 * (i / n) });
    for (let i = 0; i <= n; i++) { const f = i / n; pts.push({ x: s.ESV + (s.EDV - s.ESV) * f, y: 4 + (s.EDP - 4) * f * f }); }
    return pts;
  };

  const sceneLegend: Record<SceneName, string> = {
    body: "Every condition deforms the organ it sits on: the hypertrophied ventricle thickens its wall and keeps a small cavity, a dilated one goes globular, the CKD kidney shrinks and turns granular, the congested liver grows downward with a rounded edge, the stiff aorta unfolds and becomes tortuous, the IVC distends or collapses to a slit, a compressed lower lobe rides up on its effusion, the oedematous foot swells and a neuropathic ulcer is a punched-out crater with a rolled rim. Use the Morphology control to turn that off or exaggerate it ×2–×3, and read the gross-pathology description for each finding in the Atlas tab. Anatomy (default) shows every organ inside a glass body. Lifelike shows the patient as a person: tap where an organ lies and a dissection window opens over it (a case's findings open one automatically). Tap any structure. System chips cycle on → ghost → off; Spotlight ghosts everything except the selected organ or the findings. Coloured glows and labels mark findings from your scenario (and, when enabled, from the simulator: coronary or stroke lesions, LVH, CKD, renal artery stenosis, congestion). Cut-away opens a coronal section.",
    glomerulus: "Red discs = red cells (speed ∝ renal blood flow). Cyan = filtrate (rate ∝ single-nephron GFR). Green = albumin leak (∝ UACR). Capillary colour = glomerular pressure (blue low → red normal → orange high). Arteriole radius changes are exaggerated ×2.4 for visibility. Purple = renin-secreting JG cells; lime = macula densa.",
    nephron: "Yellow = Na⁺ (each particle is reabsorbed in the segment the model assigns, then leaves the tubule). Orange = glucose. Coloured studs = transporters (SGLT2, NKCC2, NCC, ENaC); grey/red studs are blocked by a drug.",
    heart: "Scan-derived cardiac anatomy (chambers, valves, coronary tree, great vessels). LV and RV myocardium are generated from the cavities with the model's wall thickness, so LVH, dilation and regional wall motion are computed, not drawn. Beyond a culprit lesion the artery darkens and the territory turns pale (infarct) or violet (ischaemia). The ECG strip shows ST changes and LVH strain.",
    brain: "Scan-derived brain: glass cortex, internal capsule, ventricles (blue) and the Circle of Willis. Orange = lenticulostriate perforators; yellow dots = Charcot–Bouchard microaneurysms (scale with hyalinosis and years of hypertension). Haematoma size follows the volume set; territorial infarcts tint the affected gyri. Section view = axial slice from above (patient's left on screen right, as on CT).",
  };

  // ── derived UI values ──
  const caseTitle = params.guide?.title ?? PRESETS[params.preset]?.label ?? "Custom patient";
  const caseStory = params.guide?.vignette ?? PRESETS[params.preset]?.story ?? "Custom physiology set with the controls in the Case tab.";
  const caseRecs = Object.values(progress.cases).sort((a, b) => b.at.localeCompare(a.at));
  const quizDone = caseRecs.filter((c) => c.attempts > 0);
  const quizAcc = quizDone.length ? quizDone.reduce((n, c) => n + c.best, 0) / Math.max(1, quizDone.reduce((n, c) => n + c.total, 0)) : null;
  const predAcc = progress.pred.n ? progress.pred.c / progress.pred.n : null;
  const hr = isFinite(tx.HR) ? tx.HR : 72;
  const tabs = [
    { key: "case" as TabKey, label: "Case", icon: <Stethoscope size={15} />, accent: T.gold, hint: "Pick or write the patient" },
    { key: "atlas" as TabKey, label: "Atlas", icon: <PersonStanding size={15} />, accent: T.teal, badge: shownFindings.length ? <Badge tone="danger">{shownFindings.length}</Badge> : undefined },
    { key: "study" as TabKey, label: "Study", icon: <BookOpen size={15} />, accent: T.teal, dot: !!params.guide && seenGuide !== params.guide.title && tab !== "study" },
    { key: "treat" as TabKey, label: "Treat", icon: <PillIcon size={15} />, accent: T.blue, badge: applied.size ? <Badge tone="info">{applied.size}</Badge> : undefined },
    { key: "pharm" as TabKey, label: "Pharm", icon: <Syringe size={15} />, accent: T.violet },
    { key: "outcomes" as TabKey, label: "Outcomes", icon: <Activity size={15} />, accent: T.crimson, badge: alerts.length ? <Badge tone={dangerCount ? "danger" : "warn"}>{alerts.length}</Badge> : undefined },
    { key: "progress" as TabKey, label: "Progress", icon: <Trophy size={15} />, accent: T.violet, badge: quizAcc != null ? <Badge tone={quizAcc >= 0.75 ? "ok" : "warn"}>{Math.round(quizAcc * 100)}%</Badge> : undefined },
  ];
  const reopen = (title: string) => {
    const g = progress.history.find((h) => h.title === title) ?? BUILTIN.find((b) => b.title === title);
    if (g) applyGuide(g);
  };
  const tabPurpose: Record<TabKey, string> = {
    case: "Choose or write the patient you want to study, and set an acute event.",
    atlas: "Read any organ you tap on the body, and manage the findings placed on it.",
    study: "The full study guide for the open case: mechanism, signs, investigations, management, quiz.",
    treat: "Prescribe drug classes and see the monitor, organs and projection respond.",
    pharm: "Dose, kinetics and dose–response for one class in THIS patient.",
    outcomes: "The numbers: cascade table, 10-year eGFR and the LV pressure–volume loop.",
    progress: "Your casebook, quiz and prediction accuracy, and the case report export.",
  };

  return (
    <AppShell
      icon={<HeartPulse size={20} />}
      title={"CardioRenal 3D Pharmacology Lab"}
      description={"Describe a clinical scenario and study it on a whole 3D human body (female or male) with every organ selectable, plus detailed heart, brain, glomerulus and nephron models driven by a cardiorenal simulator, a study guide, quiz and tutor."}
      tourSteps={TOUR_STEPS}
    >
      <style>{GLOBAL_CSS}</style>
      <div className="crl flex flex-col gap-4">
        {/* ── Patient console: identity, status strip, quick actions, live monitor ── */}
        <section style={{ borderRadius: 18, overflow: "hidden", color: "#fff", background: `linear-gradient(142deg, #182748 0%, ${T.stage1} 52%, ${T.stage0} 100%)`, boxShadow: T.sh3 }}>
          <div className="flex items-center gap-2 flex-wrap" style={{ padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)" }}>
            <span className="crl-eyebrow" style={{ color: "#f5c56b" }}>{params.guide?.source === "ai" ? "Your scenario" : "Teaching case"}</span>
            <span style={{ width: 1, height: 13, background: "rgba(255,255,255,.2)" }} />
            <span className="crl-num" style={{ fontSize: 12, color: "rgba(255,255,255,.7)" }}>
              {sex === "m" ? "Male" : "Female"} · {tIdx ? `year +${yearNow}` : "today"} · {applied.size ? `${applied.size} drug class${applied.size > 1 ? "es" : ""}` : "no drugs"}
            </span>
            <div className="flex items-center gap-2 flex-wrap" style={{ marginLeft: "auto" }}>
              {alerts.length > 0 && (
                <button className="crl-darkbtn" onClick={() => setTab("outcomes")} title="Open the safety alerts in Outcomes"
                  style={{ minHeight: 30, padding: "4px 10px", fontSize: 12, borderColor: dangerCount ? "rgba(255,140,130,.6)" : "rgba(245,197,107,.5)", background: dangerCount ? "rgba(179,38,30,.38)" : "rgba(183,121,31,.26)" }}>
                  <ShieldAlert size={13} /> {alerts.length} alert{alerts.length > 1 ? "s" : ""}
                </button>
              )}
              <button className="crl-darkbtn" onClick={exportReport} disabled={saving || state.phase === "running"} title="Save the whole case, numbers and study guide as Markdown"
                style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}><FileDown size={13} /> {saving ? "Saving…" : "Case report"}</button>
              <button className="crl-darkbtn" onClick={() => setFocus((f) => !f)} title="Give the 3D view the full width (F)"
                style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}>{focus ? <Minimize2 size={13} /> : <Maximize2 size={13} />} {focus ? "Exit focus" : "Focus"}</button>
              <button className="crl-darkbtn" onClick={() => setShowKeys((s) => !s)} aria-label="Keyboard shortcuts" aria-pressed={showKeys} title="Keyboard shortcuts (?)"
                style={{ minHeight: 30, padding: "4px 9px", fontSize: 12 }}><Keyboard size={14} /></button>
            </div>
          </div>
          {showKeys && (
            <div className="crl-fade flex flex-wrap items-center gap-x-4 gap-y-2" style={{ padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,.08)", fontSize: 12, color: "rgba(255,255,255,.72)" }}>
              {([["1–7", "workspace tab"], ["Space", "play / pause 10 years"], ["0", "back to today"], ["V", "reset the 3D view"], ["F", "focus mode"], ["Esc", "clear selection"]] as const).map(([k, l]) => (
                <span key={k} className="flex items-center gap-1.5"><Kbd>{k}</Kbd> {l}</span>
              ))}
            </div>
          )}
          <div className="flex flex-col lg:flex-row gap-4 lg:items-center" style={{ padding: 14 }}>
            <div className="min-w-0" style={{ flex: "1 1 0" }}>
              <h2 style={{ fontSize: "clamp(18px, 2vw, 22px)", fontWeight: 800, lineHeight: 1.2, letterSpacing: "-.015em" }}>{caseTitle}</h2>
              <p style={{ fontSize: 13.5, color: "rgba(255,255,255,.7)", marginTop: 6, lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{caseStory}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {eventLabel(ev).map((e) => <span key={e} style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(179,38,30,.3)", border: "1px solid rgba(255,140,130,.5)", color: "#ffd9d5" }}>{e}</span>)}
                {[...applied].map((d) => <span key={d} style={{ fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: "rgba(96,165,250,.16)", border: "1px solid rgba(147,197,253,.4)", color: "#dbeafe" }}>{DRUGS[d].short} {regBase[d]?.dose} mg</span>)}
                {!applied.size && <button onClick={() => setTab("treat")} style={{ fontSize: 11.5, padding: "3px 9px", borderRadius: 999, border: "1px dashed rgba(255,255,255,.3)", color: "rgba(255,255,255,.62)", background: "transparent", cursor: "pointer" }}>No drugs prescribed — prescribe</button>}
              </div>
            </div>
            <div style={{ flex: "1.25 1 0", minWidth: 0 }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 6 }}>
                <span style={{ width: 7, height: 7, borderRadius: 4, background: "#4ade80", animation: "crlPulse 1.8s ease-in-out infinite" }} />
                <span className="crl-eyebrow" style={{ color: "rgba(255,255,255,.5)" }}>Live monitor · simulated patient</span>
              </div>
              <div data-coachmark-step="monitor" className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div style={{ minWidth: 0, padding: "8px 11px", borderRadius: 12, background: "rgba(255,255,255,.045)", border: "1px solid rgba(255,255,255,.09)" }}>
                  <div className="crl-eyebrow flex items-center gap-1" style={{ color: "#4ade80", fontSize: 10 }}>
                    <HeartPulse size={12} style={{ animation: `crlBeat ${(60 / Math.max(30, hr)).toFixed(2)}s infinite` }} /> HR
                  </div>
                  <div key={fmt(hr)} className="crl-flash crl-num" style={{ color: "#4ade80", fontSize: "clamp(17px, 1.5vw, 23px)", fontWeight: 700, lineHeight: 1.15, letterSpacing: "-.015em" }}>{fmt(hr)}</div>
                  <div style={{ color: "rgba(255,255,255,.52)", fontSize: 10.5 }}>bpm</div>
                </div>
                <Vital label="NIBP" value={`${fmt(tx.SBP)}/${fmt(tx.DBP)}`} color="#f87171" sub="mmHg" range="<140/90" alarm={tx.SBP >= 180 || tx.SBP < 90} />
                <Vital label="LVEF" value={fmt(tx.EF * 100)} unit="%" color="#60a5fa" sub={`CO ${fmt(tx.CO, 1)}`} alarm={tx.EF < 0.4} />
                <Vital label="eGFR" value={fmt(tx.eGFR)} color="#2dd4bf" sub="mL/min/1.73m²" alarm={tx.eGFR < 30} />
                <Vital label="K⁺" value={fmt(tx.K, 1)} color="#fbbf24" sub="mmol/L" range="3.5–5.2" alarm={tx.K >= 5.5 || tx.K < 3.5} />
                <Vital label="UACR" value={fmt(tx.UACR)} color="#e879f9" sub="mg/g" range="<30" alarm={tx.UACR > 300} />
              </div>
            </div>
          </div>
        </section>

        <div className={focus ? "grid grid-cols-1 gap-4 items-start" : "grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 items-start"}>
          {/* ── Left: 3D stage ── */}
          <div className="crl-sticky flex flex-col gap-3 min-w-0">
            <section style={{ borderRadius: 20, overflow: "hidden", background: `linear-gradient(180deg, ${T.stage1}, ${T.stage0})`, boxShadow: "0 10px 30px rgba(7,12,24,.25)" }}>
              <div className="flex items-center justify-between gap-2 flex-wrap" style={{ padding: "10px 12px" }}>
                <div className="crl-seg" role="group" aria-label="Organ">
                  {([["body", "Body"], ["heart", "Heart"], ["brain", "Brain"], ["glomerulus", "Glomerulus"], ["nephron", "Nephron"]] as const).map(([k, l]) => (
                    <button key={k} aria-pressed={params.scene === k} data-csa-param="scene" onClick={() => setParams({ scene: k as SceneName })}>{l}</button>
                  ))}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {(params.scene === "heart" || params.scene === "brain" || params.scene === "body") && (
                    <button className={`crl-darkbtn ${params.cut ? "primary" : ""}`} aria-pressed={!!params.cut} data-csa-param="cut" onClick={() => setParams({ cut: !params.cut })}>
                      <Layers size={14} /> {params.scene === "brain" ? "Axial slice" : "Cut-away"}
                    </button>
                  )}
                  <button className={`crl-darkbtn ${params.labels !== false ? "" : ""}`} aria-pressed={params.labels !== false} data-csa-param="labels" title={params.labels !== false ? "Hide labels" : "Show labels"} style={params.labels === false ? { opacity: 0.55 } : undefined} onClick={() => setParams({ labels: params.labels === false })}>
                    <Tag size={14} />{params.scene === "body" ? null : params.labels !== false ? " Labels on" : " Labels off"}
                  </button>
                  <button className="crl-darkbtn" onClick={() => viewerRef.current?.resetView()} aria-label="Reset view"><RotateCcw size={14} /></button>
                </div>
              </div>
              {params.scene === "body" && <BodyToolbar sex={sex} onSex={(s) => setParams({ sex: s, selected: null } as any)} layers={params.layers ?? {}} onLayers={(l) => setParams({ layers: l } as any)}
                onView={(v) => { if (params.selected) setParams({ selected: null } as any); viewerRef.current?.flyTo(v); }} isolate={params.isolate !== false} onIsolate={(v) => setParams({ isolate: v } as any)}
                look={look} onLook={(v) => setParams({ bodyLook: v, selected: null } as any)} tone={tone} onTone={(t) => setParams({ tone: t } as any)} drape={params.drape !== false} onDrape={(v) => setParams({ drape: v } as any)}
                morph={morph} onMorph={(v) => setParams({ morph: v } as any)} />}
              <div data-coachmark-step="viewer" style={{ position: "relative", width: "100%", height: params.scene === "body" ? "clamp(420px, 72vh, 760px)" : "clamp(340px, 60vh, 640px)", background: "#0b1020" }}>
                <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />
                <div ref={overlayRef} style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }} />
                <canvas ref={ecgRef} width={220} height={64} style={{ position: "absolute", left: 8, bottom: 8, borderRadius: 6, display: "none", maxWidth: "45%" }} />
                {params.scene === "body" && !webglError && (params.selected
                  ? <OrganChip id={params.selected} findings={shownFindings.filter((f) => f.organ === params.selected || f.organ === baseId(params.selected!))}
                      onClose={() => selectOrgan(null)} onFocus={() => viewerRef.current?.flyTo(params.selected!)} onMore={() => setTab("atlas")}
                      onZoom={organZoom(params.selected) ? () => zoomTo(organZoom(params.selected!)!) : undefined} />
                  : hoverId ? <OrganChip hover id={hoverId} findings={[]} onClose={() => {}} onFocus={() => {}} onMore={() => {}} /> : null)}
                {params.scene === "body" && look === "lifelike" && !webglError && !params.selected && !hoverId && (
                  <div style={{ position: "absolute", left: "50%", bottom: 10, transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center",
                    background: "rgba(12,18,38,.82)", border: "1px solid rgba(255,255,255,.14)", borderRadius: 12, padding: "6px 8px 6px 12px", color: "rgba(255,255,255,.85)", fontSize: 12, maxWidth: "92%" }}>
                    <span>Organs are under the skin: tap the body to open a window.</span>
                    <button className="crl-darkbtn primary" onClick={() => setParams({ bodyLook: "atlas" } as any)} style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }}>Show all anatomy</button>
                  </div>
                )}
                {params.scene !== "body" && !webglError && <button className="crl-darkbtn" onClick={() => setParams({ scene: "body" } as any)} style={{ position: "absolute", right: 10, top: 10, minHeight: 30, padding: "4px 10px", fontSize: 12 }}><PersonStanding size={13} /> Whole body</button>}
                {webglError && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,.85)", padding: 24, textAlign: "center", fontSize: 14 }}>{webglError}</div>}
                {tIdx > 0 && (
                  <div style={{ position: "absolute", left: 10, top: 10, background: "rgba(12,18,38,.82)", color: "#fff", border: "1px solid rgba(245,197,107,.55)", borderRadius: 10, fontSize: 12, padding: "5px 10px", lineHeight: 1.4 }}>
                    <div style={{ fontWeight: 800, color: "#f5c56b" }}>Year +{String(yearNow)}</div>
                    <div>Nephrons {fmt(ptTx.nephron)}% · eGFR {fmt(tx.eGFR)}</div>
                  </div>
                )}
              </div>
              {params.scene === "body" && shownFindings.length > 0 && (
                <div style={{ padding: "9px 14px 10px", borderTop: "1px solid rgba(255,255,255,.08)", background: "rgba(10,15,32,.6)" }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span style={{ fontSize: 11, letterSpacing: ".07em", textTransform: "uppercase", fontWeight: 800, color: "rgba(255,255,255,.5)" }}>On this body · {shownFindings.length}</span>
                    {shownFindings.map((f, i) => {
                      const col = LESION_META[f.type]?.color ?? "#ff5555";
                      const on = params.selected === f.organ || baseId(params.selected ?? "") === f.organ;
                      return (
                        <button key={i} title={`${organLabel(f.organ)} — ${grossText(f.organ, f)?.title ?? LESION_META[f.type]?.label}. ${grossText(f.organ, f)?.gross ?? f.note ?? ""}`}
                          onClick={() => { selectOrgan(f.organ.match(/_(L|R)$/) ? f.organ : f.organ + (CATALOG[f.organ]?.paired ? "_L" : ""), true); }}
                          style={{ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 650, cursor: "pointer",
                            background: on ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.07)", color: "rgba(255,255,255,.9)",
                            border: `1px solid ${on ? col : "rgba(255,255,255,.16)"}` }}>
                          <i style={{ width: 8, height: 8, borderRadius: "50%", background: col, boxShadow: `0 0 7px ${col}` }} />
                          {f.label}
                          <span style={{ opacity: .6, fontWeight: 500 }}>· {organLabel(f.organ)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div data-coachmark-step="timeline" style={{ padding: "12px 14px 14px", borderTop: "1px solid rgba(255,255,255,.08)" }}>
                <div className="flex items-center gap-2 flex-wrap" style={{ color: "#fff" }}>
                  <button className="crl-darkbtn primary" onClick={() => { if (!playing && tIdx >= 40) setTIdx(0); setPlaying((p) => !p); }}>
                    {playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> {tIdx >= 40 ? "Replay" : tIdx > 0 ? "Resume" : "Play 10 years"}</>}
                  </button>
                  <button className="crl-darkbtn" onClick={() => { setPlaying(false); setTIdx(0); }} disabled={tIdx === 0}><SkipBack size={14} /> Today</button>
                  <input type="range" className="crl-range" min={0} max={40} step={1} value={tIdx} data-csa-param="timelineYear"
                    onChange={(e) => { setPlaying(false); setTIdx(Number(e.target.value)); }}
                    aria-label="Year of disease progression" style={{ flex: "1 1 140px", minWidth: 120, ["--p" as any]: `${(tIdx / 40) * 100}%` }} />
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "#f5c56b", minWidth: 62, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>yr {yearNow.toFixed(2).replace(/\.?0+$/, "")} / 10</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap mt-2" style={{ fontSize: 12, color: "rgba(255,255,255,.62)" }}>
                  <span><Clock size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> Nephron mass {fmt(ptTx.nephron)}% on {applied.size ? "regimen" : "no treatment"}{applied.size ? ` · untreated ${fmt(ptNone.nephron)}%` : ""}</span>
                  <span className="crl-seg" role="group" aria-label="Animation speed" style={{ padding: 2 }}>
                    {[["0.25", "¼×"], ["0.5", "½×"], ["1", "1×"], ["0", "❚❚"]].map(([v, l]) => (
                      <button key={v} aria-pressed={String(params.speed ?? "1") === v} data-csa-param="speed" onClick={() => setParams({ speed: v })} style={{ padding: "4px 9px", minHeight: 28, fontSize: 12 }}>{l}</button>
                    ))}
                  </span>
                </div>
              </div>
            </section>
            <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.55, padding: "0 4px" }}>
              {sceneLegend[params.scene ?? "heart"]}
              {(params.scene === "heart" || params.scene === "brain") && <span style={{ color: "#94a3b8" }}> Anatomy: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP), adapted.</span>}
              {params.scene === "body" && <span style={{ color: "#94a3b8" }}> Anatomy: HuBMAP Human Reference Atlas 3D reference organs (Visible Human male and female; CC BY 4.0), with skull, ribs, limb girdles, stomach, oesophagus and other gaps filled from BodyParts3D (© DBCLS, CC BY-SA 2.1 JP) registered to each body. The female ribs, hip bones and limb bones are fitted from male BodyParts3D data; the thyroid and testes are schematic. Lifelike skin is the scanned Visible Human body surface; hair, eyes and drape are added illustratively.</span>}
            </div>
          </div>

          {/* ── Right: learning workspace ── */}
          <div className="flex flex-col gap-3 min-w-0" style={focus ? { display: "none" } : undefined}>
            <div data-coachmark-step="tabs" className="flex flex-col gap-1.5">
              <TabBar<TabKey> tabs={tabs} value={tab} onChange={setTab} param="workspaceTab" wrap />
              <div className="flex items-center gap-2" style={{ padding: "0 6px", fontSize: 12, color: T.muted, lineHeight: 1.45 }}>
                <span style={{ flex: 1 }}>{tabPurpose[tab]}</span>
                <span className="hidden sm:flex items-center gap-1" style={{ color: T.faint, whiteSpace: "nowrap" }}><Kbd light>{TAB_ORDER.indexOf(tab) + 1}</Kbd></span>
              </div>
            </div>
            <div key={tab} className="crl-fade flex flex-col gap-3">
              {tab === "case" && <>
                <div data-coachmark-step="scenario"><ScenarioCard onApply={applyGuide} current={params.guide} /></div>
                <Panel eyebrow="Physiology" title="Baseline patient" icon={<Stethoscope size={16} />} accent={T.teal}>
                  <Select label="Teaching physiology" value={params.preset} onChange={applyPreset}
                    options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.label })), ...(PRESETS[params.preset] ? [] : [{ value: params.preset, label: "Custom patient" }])]} />
                  <p className="text-sm mt-2" style={{ lineHeight: 1.55, color: T.ink2 }}>{PRESETS[params.preset]?.story ?? "Custom physiology. Choose a teaching physiology to reset."}</p>
                  <div className="mt-3"><Button size="sm" variant="secondary" onClick={() => setShowSliders((s) => !s)}>{showSliders ? "Hide physiology controls" : "Adjust physiology"}</Button></div>
                  {showSliders && <div className="flex flex-col gap-3 mt-3">
                    {([
                      ["salt", "Salt intake", 2, 15, 0.5, "g/day", 1],
                      ["nephron", "Functioning nephron mass", 15, 110, 1, "%", 0],
                      ["htn", "Essential hypertension drive", 0, 1, 0.05, "", 2],
                      ["diabetes", "Diabetic hyperfiltration state", 0, 1, 0.05, "", 2],
                      ["ras", "Renal artery stenosis", 0, 95, 5, "%", 0],
                      ["contractility", "LV contractility", 0.3, 1.2, 0.05, "×", 2],
                      ["volume", "ECF volume change", -25, 20, 1, "%", 0],
                      ["years", "Disease duration", 0, 25, 1, "y", 0],
                    ] as const).map(([k, label, min, max, step, unit, dec]) => (
                      <Slider key={k} label={label} unit={unit} min={min} max={max} step={step} decimals={dec}
                        value={Number(params[k])} onChange={(v) => setParams({ [k]: v, preset: "custom" } as any)} />
                    ))}
                  </div>}
                  <p className="text-xs mt-3" style={{ color: "#94a3b8" }}>Built-in illustrative physiology, not real patient data.</p>
                </Panel>
                <EventCard ev={ev} onChange={(e) => setParams({ event: e, ...(e.stroke !== "none" && ev.stroke === "none" ? { scene: "brain" as SceneName } : e.cardiac !== "none" && ev.cardiac === "none" ? { scene: "heart" as SceneName } : {}) })} />
              </>}

              {tab === "atlas" && <AtlasPanel sex={sex} selected={params.selected ?? null} onSelect={(id, fly) => { if (params.scene !== "body") setParams({ scene: "body" } as any); selectOrgan(id, fly); }}
                findings={myFindings} auto={autoFindings} showAuto={params.showAuto !== false} onShowAuto={(v) => setParams({ showAuto: v } as any)}
                onFindings={(f) => setParams({ findings: f } as any)} onZoom={zoomTo} caseContext={`${caseTitle}. ${caseStory} ${liveContext}`} />}

              {tab === "study" && (params.guide
                ? <StudyGuideCard guide={params.guide} liveContext={liveContext} onClose={() => setParams({ guide: null })} onQuiz={onQuiz} />
                : <Panel eyebrow="Study guide" title="No case open yet" icon={<BookOpen size={16} />} accent={T.teal}>
                    <EmptyState icon={<GraduationCap size={22} />} message="Open a case to get its study guide" sub="Write your own scenario in the Case tab, or start with one of these." />
                    <div className="mt-3"><CaseTiles onApply={applyGuide} current={null} /></div>
                    <div className="mt-3"><Button size="sm" variant="primary" onClick={() => setTab("case")}><Sparkles size={14} /> Write my own scenario</Button></div>
                  </Panel>)}

              {tab === "treat" && <>
                <Panel eyebrow="Prescribe" title="Drug classes" icon={<PillIcon size={16} />} accent={T.blue}>
                  <FilterChips multiSelect options={DRUG_ORDER.map((d) => ({ value: d, label: DRUGS[d].short }))}
                    value={drugValue} onChange={(v: any) => onDrugChange(v as string[])} />
                  {applied.size > 0 && (
                    <div className="flex flex-col gap-1 mt-3">
                      {[...applied].map((k) => {
                        const rr = regBase[k]; const lv = pdOf(k, rr, pkPt);
                        return (
                          <div key={k} className="flex items-center justify-between gap-2 flex-wrap text-xs" style={{ padding: "6px 10px", border: `1px solid ${T.line}`, borderRadius: 10 }}>
                            <span><strong>{DRUGS[k].short}</strong> · {PK[k].agent.split(" (")[0]} {rr.dose} mg {freqLabel(rr.freqH)}{rr.route === "iv" ? " IV" : ""}</span>
                            <span style={{ color: lv.level > 1.15 ? "#c2410c" : lv.level < 0.6 ? T.gold : T.teal, fontWeight: 700 }}>effect ×{lv.level.toFixed(2)} · {Math.round(lv.frac * 100)}% of max</span>
                          </div>
                        );
                      })}
                      <Button size="sm" variant="secondary" onClick={() => setTab("pharm")}><Syringe size={14} /> Change doses in the pharmacology window</Button>
                    </div>
                  )}
                  <div className="flex gap-2 mt-3 flex-wrap items-center">
                    <Button size="sm" variant="ghost" onClick={() => onDrugChange([])}>Clear all</Button>
                    {params.guide?.drugs?.length ? <span className="text-xs" style={{ color: T.muted }}>Case started on: {params.guide.drugs.map((d) => DRUGS[d as DrugKey]?.short ?? d).join(", ")}</span> : null}
                  </div>
                  <div className="mt-3 p-3 rounded-xl" style={{ background: "#f6f3ec" }}>
                    <Toggle checked={!!params.predict} onChange={(v) => { setParams({ predict: v }); setPending(null); setVerdict(null); }}
                      label="Predict mode" description="Commit to what happens to eGFR, BP, K⁺ and albuminuria before the model reveals it. Scores count towards your progress." />
                  </div>
                  {params.predict && pending && pendingDiff && (
                    <div className="mt-3 p-3 rounded-xl crl-fade" style={{ border: `1px solid ${T.line}`, background: "#fffdf8" }}>
                      <div className="flex items-center gap-2 mb-2"><Brain size={15} color={T.violet} /><strong className="text-sm">Predict: {pendingDiff}</strong></div>
                      {[["eGFR", "eGFR"], ["SBP", "Systolic BP"], ["K", "Serum K⁺"], ["UACR", "Albuminuria"]].map(([k, lab]) => (
                        <div key={k} className="mb-2">
                          <div className="text-xs mb-1" style={{ color: T.muted }}>{lab}</div>
                          <FilterChips options={[{ value: "↑", label: "↑ rises" }, { value: "↔", label: "↔ ~same" }, { value: "↓", label: "↓ falls" }]}
                            value={guess[k] ?? ""} onChange={(v: any) => setGuess((g) => ({ ...g, [k]: v }))} />
                        </div>
                      ))}
                      <RunButton onClick={reveal} phase={reveal.running ? "running" : "idle"} elapsedSeconds={0} disabled={Object.keys(guess).length < 4}>Reveal</RunButton>
                    </div>
                  )}
                  {params.predict && !pending && !verdict && <p className="text-xs mt-2" style={{ color: T.muted }}>Now add or remove a drug above to make a prediction.</p>}
                  {verdict && (
                    <div className="mt-3 p-3 rounded-xl crl-fade" style={{ border: `1px solid ${T.line}` }}>
                      <div className="text-sm mb-2"><strong>{verdict.from}</strong>: {verdict.rows.filter((r) => r.ok).length}/4 correct</div>
                      {verdict.rows.map((r) => (
                        <div key={r.k} className="flex justify-between text-sm py-1" style={{ borderTop: "1px solid #f0ece4" }}>
                          <span>{r.k}</span><span>you {r.you} · model {r.model} <Pill variant={r.ok ? "success" : "danger"}>{r.ok ? "✓" : "✗"}</Pill></span>
                        </div>
                      ))}
                      <Button size="sm" variant="ghost" onClick={() => setTab("outcomes")}>See why in Outcomes <ChevronRight size={14} /></Button>
                    </div>
                  )}
                </Panel>
                {applied.size > 0 ? (
                  <Panel eyebrow="Pharmacology" title="How the regimen works" icon={<Target size={16} />} accent={T.blue}>
                    <div className="flex flex-col gap-3">
                      {[...applied].map((d) => (
                        <div key={d} style={{ borderLeft: `3px solid ${T.blue}`, paddingLeft: 12 }}>
                          <div className="text-sm font-semibold">{DRUGS[d].label} <span style={{ color: T.muted, fontWeight: 400 }}>· {DRUGS[d].examples}</span></div>
                          <div className="text-xs mt-1"><strong>Target:</strong> {DRUGS[d].target}</div>
                          <div className="text-xs"><strong>Site:</strong> {DRUGS[d].site}</div>
                          <div className="text-xs mt-1" style={{ lineHeight: 1.5 }}>{DRUGS[d].effect}</div>
                          <div className="text-xs mt-1" style={{ color: T.crimson }}><strong>Watch:</strong> {DRUGS[d].caution}</div>
                        </div>
                      ))}
                    </div>
                  </Panel>
                ) : <Panel><EmptyState icon={<PillIcon size={22} />} message="No drugs prescribed" sub="Pick one or more classes above; the 3D organ and the monitor respond immediately." /></Panel>}
                {alerts.length > 0 && <div className="flex flex-col gap-2">{alerts.map((a, i) => <Banner key={i} variant={a.level === "info" ? "info" : "warning"}><span style={{ fontWeight: a.level === "danger" ? 700 : 500 }}>{a.level === "danger" ? "⚠ " : ""}{a.text}</span></Banner>)}</div>}
              </>}

              {tab === "pharm" && (
                <PharmPanel drug={(params.pharmDrug as DrugKey) ?? "acei"} onDrug={(k) => setParams({ pharmDrug: k } as any)}
                  reg={regBase} onReg={setReg} pkPt={pkPt} onPkPt={(pp) => setParams({ pkPt: { weight: pp.weight, age: pp.age, eGFR: pp.eGFR, liver: pp.liver, albumin: pp.albumin, congest: pp.congest } } as any)}
                  patient={ptTx} sim={tx} caseContext={liveContext}
                  onOrgan={(id) => { setParams({ scene: "body", selected: id } as any); setTimeout(() => viewerRef.current?.flyTo(id), 60); }} />
              )}

              {tab === "outcomes" && <>
                {alerts.length > 0 && <div className="flex flex-col gap-2">
                  {alerts.map((a, i) => <Banner key={i} variant={a.level === "info" ? "info" : "warning"}>
                    <span style={{ fontWeight: a.level === "danger" ? 700 : 500 }}>{a.level === "danger" ? "⚠ " : ""}{a.text}</span>
                  </Banner>)}
                </div>}
                <StatGrid columns={2} stats={[
                  { label: "Blood pressure", value: `${fmt(tx.SBP)}/${fmt(tx.DBP)}`, sub: deltaStr(base.SBP, tx.SBP, 0, " mmHg SBP"), accent: tx.SBP >= 140 ? T.crimson : undefined },
                  { label: "eGFR", value: fmt(tx.eGFR), sub: deltaStr(base.eGFR, tx.eGFR, 0, " mL/min"), accent: tx.eGFR < 60 ? T.crimson : undefined },
                  { label: "Glomerular pressure", value: `${fmt(tx.PGC, 1)} mmHg`, sub: deltaStr(base.PGC, tx.PGC, 1), accent: tx.PGC > 60 ? "#c2410c" : undefined },
                  { label: "UACR", value: `${fmt(tx.UACR)} mg/g`, sub: deltaStr(base.UACR, tx.UACR, 0), accent: tx.UACR > 300 ? T.crimson : undefined },
                  { label: "Serum K⁺", value: `${fmt(tx.K, 1)}`, sub: deltaStr(base.K, tx.K, 1, " mmol/L"), accent: tx.K >= 5.5 || tx.K < 3.5 ? T.crimson : undefined },
                  { label: "LV mass index", value: `${fmt(tx.LVMI)} g/m²`, sub: `wall ${fmt(tx.wall, 1)} mm`, accent: tx.LVMI > 115 ? "#c2410c" : undefined },
                  { label: "Ejection fraction", value: `${fmt(tx.EF * 100)}%`, sub: `HR ${fmt(tx.HR)} · CO ${fmt(tx.CO, 1)} L/min`, accent: tx.EF < 0.4 ? T.crimson : undefined },
                  { label: "Renin / Ang II", value: `×${fmt(tx.renin, 1)} / ×${fmt(tx.angII, 1)}`, sub: "relative to normal" },
                ]} />
                <Panel eyebrow="Mechanism" title={tIdx === 0 ? "Cascade: untreated → treated" : `Cascade at year ${yearNow}: untreated course → regimen`} icon={<Activity size={16} />} accent={T.crimson}>
                  <div style={{ overflowX: "auto" }}><DataTable columns={casCols} rows={casRows} maxHeight={420} /></div>
                </Panel>
                <Panel eyebrow="Kidney" title="10-year eGFR trajectory" icon={<TrendingDown size={16} />} accent={T.teal}>
                  <LineChart height={230} xLabel="Years from now" yLabel="eGFR (mL/min/1.73m²)" series={[
                    { label: "Untreated", data: trajNone.map((p) => ({ x: p.t, y: Math.round(p.eGFR * 10) / 10 })), color: T.crimson, style: "dashed" },
                    { label: applied.size ? "Current regimen" : "Current regimen (none)", data: trajTx.map((p) => ({ x: p.t, y: Math.round(p.eGFR * 10) / 10 })), color: T.teal },
                    ...(tIdx > 0 ? [{ label: `Now (yr ${yearNow})`, data: [{ x: yearNow, y: 0 }, { x: yearNow, y: Math.round(Math.max(trajNone[0].eGFR, trajTx[0].eGFR) + 5) }], color: T.gold, style: "dashed" as const }] : []),
                  ]} />
                  <p className="text-xs mt-1" style={{ color: T.muted }}>Nephron loss is driven by glomerular hypertension, albuminuria, diabetes and SBP. Year 10: untreated {fmt(trajNone[40]?.eGFR)} vs regimen {fmt(trajTx[40]?.eGFR)}.</p>
                </Panel>
                <Panel eyebrow="Heart" title="LV pressure–volume loop" icon={<HeartPulse size={16} />} accent={T.crimson}>
                  <LineChart height={230} xLabel="LV volume (mL)" yLabel="LV pressure (mmHg)" series={[
                    { label: "Untreated", data: pvLoop(base), color: "#9ca3af", style: "dashed" },
                    { label: "Treated", data: pvLoop(tx), color: T.crimson },
                  ]} />
                  <p className="text-xs mt-1" style={{ color: T.muted }}>Loop width = stroke volume; top = systolic pressure (afterload); bottom-right = EDV/EDP (preload, filling pressure).</p>
                </Panel>
              </>}

              {tab === "progress" && <>
                <StatGrid columns={3} stats={[
                  { label: "Cases studied", value: caseRecs.length, sub: `${progress.history.length} written by you` },
                  { label: "Quiz accuracy", value: quizAcc != null ? `${Math.round(quizAcc * 100)}%` : "—", sub: `${quizDone.length} quiz${quizDone.length === 1 ? "" : "zes"} completed`, accent: quizAcc != null ? (quizAcc >= 0.75 ? T.teal : T.gold) : undefined },
                  { label: "Prediction accuracy", value: predAcc != null ? `${Math.round(predAcc * 100)}%` : "—", sub: `${progress.pred.n} predictions`, accent: predAcc != null ? (predAcc >= 0.75 ? T.teal : T.gold) : undefined },
                ]} />
                <Panel eyebrow="Your casebook" title="Cases you have opened" icon={<GraduationCap size={16} />} accent={T.violet}>
                  {caseRecs.length === 0 ? <EmptyState icon={<BookOpen size={22} />} message="No cases yet" sub="Open a case from the Case tab; it will appear here with your best quiz score." /> :
                    <div className="flex flex-col gap-2">
                      {caseRecs.map((c) => {
                        const can = !!(progress.history.find((h) => h.title === c.title) ?? BUILTIN.find((b) => b.title === c.title));
                        return (
                          <div key={c.title} className="flex items-center gap-3" style={{ padding: "10px 12px", border: `1px solid ${T.line}`, borderRadius: 12 }}>
                            <div className="min-w-0" style={{ flex: 1 }}>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span style={{ fontWeight: 700, fontSize: 13.5 }}>{c.title}</span>
                                <Badge tone={c.source === "ai" ? "info" : "neutral"}>{c.source === "ai" ? "yours" : "built-in"}</Badge>
                              </div>
                              <div className="flex items-center gap-2 mt-2">
                                <div style={{ flex: 1 }}><Meter value={c.best} max={c.total || 1} color={c.attempts ? (c.best / (c.total || 1) >= 0.75 ? T.teal : T.gold) : "#d6d0c4"} /></div>
                                <span style={{ fontSize: 12, color: T.muted, minWidth: 92, textAlign: "right" }}>{c.attempts ? `best ${c.best}/${c.total} · ${c.attempts}×` : "quiz not taken"}</span>
                              </div>
                            </div>
                            {can && <Button size="sm" variant="secondary" onClick={() => reopen(c.title)}>Open</Button>}
                          </div>
                        );
                      })}
                    </div>}
                  {caseRecs.length > 0 && <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => setParams({ progress: NO_PROGRESS })}>Reset progress</Button></div>}
                </Panel>
                <Panel eyebrow="Export" title="Case report" icon={<FileDown size={16} />} accent={T.gold}>
                  <p className="text-sm mb-2" style={{ color: T.muted }}>Saves the current case, simulator state, safety alerts, 10-year projection and the full study guide with quiz answers as Markdown.</p>
                  <Button variant="secondary" size="sm" onClick={exportReport} disabled={saving || state.phase === "running"}>{saving ? "Saving…" : "Save case report"}</Button>
                  <div className="mt-2"><OutputFileList files={state.outputFiles} /></div>
                </Panel>
              </>}

              <p className="text-xs" style={{ color: "#94a3b8", lineHeight: 1.5, padding: "0 4px" }}>
                Teaching model: reduced-order cardiorenal simulation (Guyton-type volume control, glomerular haemodynamics, RAAS/SNS, PK-free drug effects) calibrated to textbook directions and approximate trial effect sizes. Not a clinical tool.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function LoadingSkeleton() {
  return (
    <>
      <style>{`
        @keyframes _sk { 0%,100%{opacity:1} 50%{opacity:.55} }
        ._sk { background:#ece8e0; border-radius:4px; animation:_sk 1.6s ease-in-out infinite; }
      `}</style>
      <div style={{ minHeight:"100vh", background:"#f9f8f6", padding:"32px 24px", display:"flex", flexDirection:"column", gap:"12px" }}>
        <div className="_sk" style={{ height:24, width:"50%", marginBottom:8 }} />
        <div className="_sk" style={{ height:12 }} />
        <div className="_sk" style={{ height:12 }} />
        <div className="_sk" style={{ height:12, width:"70%" }} />
        <div className="_sk" style={{ flex:1, minHeight:80, borderRadius:8, marginTop:12 }} />
        <div className="_sk" style={{ flex:1, minHeight:80, borderRadius:8, marginTop:12 }} />
      </div>
    </>
  );
}
