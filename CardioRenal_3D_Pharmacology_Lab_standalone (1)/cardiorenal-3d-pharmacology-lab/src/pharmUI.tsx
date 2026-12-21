import React, { useMemo, useState } from "react";
import {
  Button, Pill, Toggle, Select, Slider, LineChart, StatGrid, FilterChips, Banner, EmptyState, DataTable, anthropicComplete,
} from "./reusable";
import type { TableColumn } from "./reusable";
import {
  Syringe, Activity, FlaskConical, Droplets, Beaker, Wind, AlertTriangle, Target, Sparkles, ChevronRight,
  Gauge, Timer, Microscope, HeartPulse, Scale, Stethoscope,
} from "lucide-react";
import { T, Panel, Badge, Meter } from "./ui";
import { DRUGS, DRUG_ORDER, type DrugKey, type Patient, type SimState } from "./model";
import {
  PK, pkParams, concSeries, pkSummary, pdOf, doseResponse, adrRisks, conditionNotes, effectiveExposure, ec50Of,
  freqLabel, routeLabel, type PKPatient, type Regimen, type RouteKey, clamp,
} from "./pkpd";

const n1 = (x: number, dp = 1) => (!isFinite(x) ? "—" : x.toFixed(dp));
const pct = (x: number) => `${Math.round(clamp(x, 0, 4) * 100)}%`;

function Stage({ icon, title, tag, body, organ, onOrgan }: { icon: React.ReactNode; title: string; tag?: string; body: React.ReactNode; organ?: string; onOrgan?: (id: string) => void }) {
  return (
    <div style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: `1px solid ${T.line}` }}>
      <div style={{ flex: "0 0 30px", height: 30, borderRadius: 9, background: "#eef5f4", color: T.teal, display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>
      <div className="min-w-0" style={{ flex: 1 }}>
        <div className="flex items-center gap-2 flex-wrap">
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>{title}</span>
          {tag && <Badge tone="neutral">{tag}</Badge>}
          {organ && onOrgan && <Button size="sm" variant="ghost" onClick={() => onOrgan(organ)}>Show in body <ChevronRight size={13} /></Button>}
        </div>
        <div style={{ fontSize: 12.5, lineHeight: 1.55, color: T.ink2, marginTop: 3 }}>{body}</div>
      </div>
    </div>
  );
}

function Bar({ label, value, color, right }: { label: string; value: number; color: string; right?: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div className="flex justify-between" style={{ fontSize: 12, marginBottom: 3 }}><span>{label}</span><span style={{ color: T.muted }}>{right}</span></div>
      <Meter value={clamp(value, 0, 1) * 100} max={100} color={color} />
    </div>
  );
}

export function PharmPanel({
  drug, onDrug, reg, onReg, pkPt, onPkPt, patient, sim, onOrgan, caseContext,
}: {
  drug: DrugKey; onDrug: (k: DrugKey) => void;
  reg: Record<string, Regimen>; onReg: (r: Record<string, Regimen>) => void;
  pkPt: PKPatient; onPkPt: (p: PKPatient) => void;
  patient: Patient; sim: SimState;
  onOrgan: (id: string) => void;
  caseContext: string;
}) {
  const p = PK[drug];
  const d = DRUGS[drug];
  const r: Regimen = reg[drug] ?? { dose: p.refDose, freqH: p.refFreqH, route: "po", on: false };
  const set = (patch: Partial<Regimen>) => onReg({ ...reg, [drug]: { ...r, ...patch } });
  const [horizon, setHorizon] = useState<"1" | "3" | "ss">("3");
  const [ask, setAsk] = useState<string>("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string>("");

  const pp = useMemo(() => pkParams(drug, pkPt, r.route), [drug, pkPt, r.route]);
  const sum = useMemo(() => pkSummary(drug, r, pkPt), [drug, r, pkPt]);
  const pd = useMemo(() => pdOf(drug, { ...r, on: true }, pkPt), [drug, r, pkPt]);
  const live = useMemo(() => pdOf(drug, r, pkPt), [drug, r, pkPt]);
  const hrs = horizon === "1" ? 24 : horizon === "3" ? 72 : Math.max(24, Math.min(336, Math.ceil(pp.tssH * 1.4 / r.freqH) * r.freqH));
  const series = useMemo(() => concSeries(drug, { ...r, on: true }, pkPt, hrs, Math.max(0.1, hrs / 400)), [drug, r, pkPt, hrs]);
  const dr = useMemo(() => doseResponse(drug, { ...r, on: true }, pkPt), [drug, r, pkPt]);
  const risks = useMemo(() => adrRisks(drug, { ...r, on: true }, pkPt, sim), [drug, r, pkPt, sim]);
  const conds = useMemo(() => conditionNotes(drug, pkPt, patient), [drug, pkPt, patient]);
  const ec50 = useMemo(() => ec50Of(drug), [drug, pkPt]);
  const dailyMg = (r.dose * 24) / r.freqH;
  const over = dailyMg > p.maxDaily + 1e-6;

  const others = (Object.keys(reg) as DrugKey[]).filter((k) => k !== drug && reg[k]?.on);
  const inter = p.interactions.filter((i) => others.includes(i.with as DrugKey));

  const explain = async () => {
    setAsking(true); setAnswer("");
    try {
      const q = ask.trim() || `Teach me, at the level of a final-year medical student on a ward round, exactly what is happening to ${p.agent} in this patient and what it is doing to them right now.`;
      const msg = await anthropicComplete({
        max_tokens: 900,
        messages: [{ role: "user", content:
`You are a clinical pharmacology tutor inside a teaching simulator. Answer in no more than 260 words, in plain prose with no headings, using exact numbers from the state below. Be specific about mechanism and about this patient's own pharmacokinetics. Never give dosing advice for a real patient; this is a simulation.

DRUG: ${p.agent} (class: ${d.label}; target ${p.target})
PRESCRIPTION: ${r.dose} mg ${freqLabel(r.freqH)} ${routeLabel(r.route).toLowerCase()} = ${dailyMg} mg/day (reference ${p.refDose} mg ${freqLabel(p.refFreqH)}; max ${p.maxDaily} mg/day)
THIS PATIENT'S PK: bioavailability ${(pp.F * 100).toFixed(0)}%, Vd ${pp.Vd.toFixed(0)} L, clearance ${pp.CL.toFixed(2)} L/h (renal ${pp.CLr.toFixed(2)}, non-renal ${pp.CLnr.toFixed(2)}), half-life ${pp.t12.toFixed(1)} h (reference ${p.t12H} h), steady state in ${pp.tssH.toFixed(0)} h, Cmax ${sum.cmax.toFixed(1)} ${p.unit}, Cmin ${sum.cmin.toFixed(1)}, Cavg ${sum.cavg.toFixed(1)}, accumulation ×${sum.accum.toFixed(2)}${p.luminal ? `, luminal delivery factor ${pp.delivery.toFixed(2)}` : ""}, free fraction ${(pp.fu * 100).toFixed(1)}%
PD: ${(pd.frac * 100).toFixed(0)}% of maximum effect, effect level ${pd.level.toFixed(2)} relative to the standard dose, adverse-effect exposure index ${pd.advLevel.toFixed(2)}
PATIENT: weight ${pkPt.weight} kg, age ${pkPt.age}, eGFR ${pkPt.eGFR.toFixed(0)}, albumin ${pkPt.albumin} g/L, liver impairment ${(pkPt.liver * 100).toFixed(0)}%, congestion ${(pkPt.congest * 100).toFixed(0)}%
OTHER DRUGS PRESCRIBED: ${others.map((k) => `${PK[k].agent} ${reg[k].dose} mg ${freqLabel(reg[k].freqH)}`).join("; ") || "none"}
SIMULATOR NOW: ${caseContext}

QUESTION: ${q}` }],
      });
      setAnswer((msg as any).content?.[0]?.text ?? "");
    } catch (e: any) {
      setAnswer(`Could not reach the AI tutor: ${e?.message ?? e}`);
    } finally { setAsking(false); }
  };

  const cmaxLine = Math.max(...series.map((s) => s.C));
  const intCols: TableColumn<any>[] = [
    { key: "drug", label: "With", minWidth: 120 },
    { key: "effect", label: "What happens", minWidth: 260 },
    { key: "sev", label: "", align: "center", render: (v: string) => <Pill variant={v === "danger" ? "danger" : v === "warning" ? "warning" : "accent"}>{v === "danger" ? "avoid" : v === "warning" ? "caution" : "synergy"}</Pill> },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* ── drug picker + prescription ── */}
      <Panel eyebrow="Pharmacology window" title={p.agent} icon={<Syringe size={16} />} accent={T.violet}>
        <FilterChips options={DRUG_ORDER.map((k) => ({ value: k, label: DRUGS[k].short, count: reg[k]?.on ? Math.round((reg[k].dose * 24) / reg[k].freqH) : undefined }))}
          value={drug} onChange={(v: any) => onDrug(v as DrugKey)} />
        <p className="text-sm mt-3" style={{ lineHeight: 1.55, color: T.ink2 }}>{p.klassNote}</p>

        <div className="mt-3 p-3 rounded-xl" style={{ background: "#f6f3ec" }}>
          <Toggle checked={!!r.on} onChange={(v) => set({ on: v })} label={`Prescribe ${DRUGS[drug].short}`}
            description="When on, this exact dose drives the 3D organs, the monitor and the 10-year projection — not an on/off switch." />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
          <Select label="Dose" value={String(r.dose)} onChange={(v) => set({ dose: Number(v) })}
            options={p.doses.map((x) => ({ value: String(x), label: `${x} mg${x === p.refDose ? "  · standard" : ""}` }))} />
          <Select label="Frequency" value={String(r.freqH)} onChange={(v) => set({ freqH: Number(v) })}
            options={p.freqOptions.map((h) => ({ value: String(h), label: freqLabel(h) }))} />
          <Select label="Route" value={r.route} onChange={(v) => set({ route: v as RouteKey })}
            options={p.routes.map((x) => ({ value: x, label: routeLabel(x) }))} />
        </div>
        <div className="flex items-center gap-2 flex-wrap mt-2" style={{ fontSize: 12.5, color: T.muted }}>
          <Pill variant={over ? "danger" : dailyMg === p.refDose * 24 / p.refFreqH ? "accent" : "default"}>{dailyMg} mg/day</Pill>
          <span>maximum {p.maxDaily} mg/day · standard {p.refDose} mg {freqLabel(p.refFreqH)}</span>
          <Button size="sm" variant="ghost" onClick={() => set({ dose: p.refDose, freqH: p.refFreqH, route: "po" })}>Reset to standard</Button>
        </div>
        {over && <div className="mt-2"><Banner variant="warning">{dailyMg} mg/day is above the licensed maximum of {p.maxDaily} mg/day. The effect curve has nearly flattened here; the adverse-effect curve has not.</Banner></div>}
        {!r.on && <div className="mt-2"><Banner variant="info">Curves below show what WOULD happen at this dose. Turn the drug on to feed it into the simulator.</Banner></div>}
      </Panel>

      {/* ── this patient's PK ── */}
      <Panel eyebrow="What the body does to the drug" title="Pharmacokinetics in this patient" icon={<Beaker size={16} />} accent={T.blue}>
        <StatGrid columns={4} stats={[
          { label: "Cmax (steady state)", value: `${n1(sum.cmax, 1)}`, sub: p.unit },
          { label: "Cmin (trough)", value: `${n1(sum.cmin, 1)}`, sub: `${n1(sum.fluct * 100, 0)}% peak-trough swing` },
          { label: "Half-life here", value: `${n1(pp.t12, 1)} h`, sub: `reference ${p.t12H} h`, accent: pp.t12 > p.t12H * 1.4 ? T.crimson : undefined },
          { label: "Steady state in", value: pp.tssH > 48 ? `${n1(pp.tssH / 24, 1)} days` : `${n1(pp.tssH, 0)} h`, sub: `accumulation ×${n1(sum.accum, 2)}` },
        ]} />

        <div className="flex items-center gap-2 flex-wrap mt-3 mb-1">
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>Concentration–time curve</span>
          <FilterChips options={[{ value: "1", label: "First 24 h" }, { value: "3", label: "3 days" }, { value: "ss", label: "To steady state" }]}
            value={horizon} onChange={(v: any) => setHorizon(v)} />
        </div>
        <LineChart height={240} xLabel="Hours from the first dose" yLabel={`Concentration (${p.unit})`} series={[
          { label: "Plasma", data: series.map((s) => ({ x: Math.round(s.t * 10) / 10, y: Math.round(s.C * 100) / 100 })), color: T.blue },
          ...(p.ke0H > 0 ? [{ label: "Effect site", data: series.map((s) => ({ x: Math.round(s.t * 10) / 10, y: Math.round(s.Ce * 100) / 100 })), color: T.violet, style: "dashed" as const }] : []),
          { label: "EC50 (half-maximal effect)", data: [{ x: 0, y: Math.round(ec50 * 100) / 100 }, { x: hrs, y: Math.round(ec50 * 100) / 100 }], color: T.gold, style: "dashed" },
        ]} />
        <p className="text-xs mt-1" style={{ color: T.muted, lineHeight: 1.5 }}>
          Peak {n1(sum.tmaxH, 1)} h after each dose; trough {n1(sum.cmin, 1)} {p.unit} just before the next.
          {p.ke0H > 0 ? ` The effect-site curve lags the plasma curve (ke0 ${p.ke0H} /h) — the reason the effect of ${DRUGS[drug].short} is smoother than its plasma levels.` : " Effect follows plasma concentration closely."}
          {cmaxLine > ec50 * 6 ? " Peaks run far above the EC50, so most of the interval is spent on the flat top of the effect curve." : ""}
        </p>

        {/* ADME journey */}
        <div className="mt-3">
          <Stage icon={<Droplets size={15} />} title="Absorption" tag={`F ${(pp.F * 100).toFixed(0)}% · Tmax ${p.tmaxH} h`} organ="duodenum" onOrgan={onOrgan}
            body={<>{r.route === "iv" ? "Given intravenously: the whole dose is in the circulation immediately, so there is no first-pass loss and the effect begins within minutes." : p.FText}{p.prodrug ? ` ${p.prodrug}` : ""}</>} />
          <Stage icon={<Wind size={15} />} title="Distribution" tag={`Vd ${pp.Vd.toFixed(0)} L · ${(p.pb * 100).toFixed(1)}% bound`} organ="aorta" onOrgan={onOrgan}
            body={<>{p.distText} In this patient the free fraction is {(pp.fu * 100).toFixed(1)}% ({((1 - p.pb) * 100).toFixed(1)}% at a normal albumin of 42 g/L).</>} />
          <Stage icon={<FlaskConical size={15} />} title="Metabolism" tag={p.enzymes.split(";")[0]} organ="liver" onOrgan={onOrgan}
            body={<>{p.metabText}{p.activeMetabolite ? <> <strong>Active metabolite:</strong> {p.activeMetabolite}.</> : null}</>} />
          <Stage icon={<Microscope size={15} />} title="Excretion" tag={`${(p.fe * 100).toFixed(0)}% renal, unchanged`} organ="kidney" onOrgan={onOrgan}
            body={<>{p.excrText}</>} />
        </div>

        <div className="mt-3">
          <Bar label="Renal clearance" value={pp.CLr / Math.max(1e-6, pp.CL)} color={T.teal} right={`${n1(pp.CLr, 2)} L/h`} />
          <Bar label="Non-renal (mostly hepatic) clearance" value={pp.CLnr / Math.max(1e-6, pp.CL)} color={T.gold} right={`${n1(pp.CLnr, 2)} L/h`} />
          <Bar label="Bound to plasma protein" value={1 - pp.fu} color={T.blue} right={`free ${(pp.fu * 100).toFixed(1)}%`} />
          {p.luminal && <Bar label="Delivery into the tubular lumen (where it works)" value={pp.delivery} color={pp.delivery < 0.6 ? T.crimson : T.violet} right={`×${n1(pp.delivery, 2)}`} />}
        </div>
        {pp.mods.length > 0 && (
          <div className="mt-2" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, marginBottom: 2 }}>Why this patient is not the textbook patient</div>
            {pp.mods.map((m) => (
              <div key={m.label + m.what} className="flex gap-2" style={{ color: T.ink2 }}>
                <span style={{ minWidth: 92, fontWeight: 600 }}>{m.label}</span>
                <span style={{ color: m.factor < 0.85 ? T.crimson : m.factor > 1.15 ? "#c2410c" : T.muted, fontWeight: 700, minWidth: 48 }}>×{n1(m.factor, 2)}</span>
                <span>{m.what}</span>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
          <div style={{ borderLeft: `3px solid ${T.teal}`, paddingLeft: 10 }}><strong>Renal impairment</strong><br />{p.renalAdj}</div>
          <div style={{ borderLeft: `3px solid ${T.gold}`, paddingLeft: 10 }}><strong>Hepatic impairment</strong><br />{p.hepaticAdj}</div>
        </div>
      </Panel>

      {/* ── patient PK variables ── */}
      <Panel eyebrow="The person" title="Body factors that change the curve" icon={<Scale size={16} />} accent={T.teal}>
        <div className="flex flex-col gap-3">
          <Slider label="Body weight" unit=" kg" min={35} max={140} step={1} decimals={0} value={pkPt.weight} onChange={(v) => onPkPt({ ...pkPt, weight: v })} />
          <Slider label="Age" unit=" years" min={18} max={95} step={1} decimals={0} value={pkPt.age} onChange={(v) => onPkPt({ ...pkPt, age: v })} />
          <Slider label="Serum albumin" unit=" g/L" min={15} max={50} step={1} decimals={0} value={pkPt.albumin} onChange={(v) => onPkPt({ ...pkPt, albumin: v })} />
          <Slider label="Hepatic impairment" unit="" min={0} max={1} step={0.05} decimals={2} value={pkPt.liver} onChange={(v) => onPkPt({ ...pkPt, liver: v })} />
          <Slider label="Gut / venous congestion" unit="" min={0} max={1} step={0.05} decimals={2} value={pkPt.congest} onChange={(v) => onPkPt({ ...pkPt, congest: v })} />
        </div>
        <p className="text-xs mt-2" style={{ color: T.muted }}>eGFR ({pkPt.eGFR.toFixed(0)} mL/min/1.73m²) comes from the cardiorenal simulator itself, so a drug that damages or protects the kidney changes its own clearance as the years run.</p>
      </Panel>

      {/* ── PD ── */}
      <Panel eyebrow="What the drug does to the body" title="Pharmacodynamics" icon={<Target size={16} />} accent={T.crimson}>
        <StatGrid columns={3} stats={[
          { label: "Receptor / target effect", value: pct(pd.frac), sub: `of maximum possible at ${p.target.split("(")[0].trim()}` },
          { label: "Effect vs standard dose", value: `×${n1(pd.level, 2)}`, sub: `${p.refDose} mg ${freqLabel(p.refFreqH)} = ×1.00`, accent: pd.level > 1.15 ? "#c2410c" : pd.level < 0.6 ? T.gold : T.teal },
          { label: "Adverse-effect exposure", value: `×${n1(pd.advLevel, 2)}`, sub: "relative to the standard dose", accent: pd.advLevel > 1.3 ? T.crimson : undefined },
        ]} />
        <div className="mt-3">
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 2 }}>Dose–response: where benefit stops and harm keeps going</div>
          <LineChart height={230} xLabel="Dose per administration (mg)" yLabel="% of maximum" series={[
            { label: "Therapeutic effect", data: dr.map((x) => ({ x: Math.round(x.dose * 100) / 100, y: Math.round(x.effect) })), color: T.teal },
            { label: "Adverse-effect drive", data: dr.map((x) => ({ x: Math.round(x.dose * 100) / 100, y: Math.round(x.adverse) })), color: T.crimson, style: "dashed" },
            { label: `Your dose (${r.dose} mg)`, data: [{ x: r.dose, y: 0 }, { x: r.dose, y: 100 }], color: T.gold, style: "dashed" },
          ]} />
          <p className="text-xs mt-1" style={{ color: T.muted, lineHeight: 1.5 }}>
            Hill coefficient {p.hill} for effect, {p.advHill} for harm. Doubling from {r.dose} mg to {r.dose * 2} mg moves the effect from {pct(pd.frac)} to {pct(pdOf(drug, { ...r, dose: r.dose * 2, on: true }, pkPt).frac)} of maximum, and the adverse-effect drive from {pct(pd.advFrac)} to {pct(pdOf(drug, { ...r, dose: r.dose * 2, on: true }, pkPt).advFrac)}. That gap is the whole argument for stopping at the standard dose and adding a second drug instead.
          </p>
        </div>
        <p className="text-sm mt-3" style={{ lineHeight: 1.6 }}>{p.pdText}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
          <div style={{ borderLeft: `3px solid ${T.violet}`, paddingLeft: 10 }}><strong>Onset</strong><br />{p.onset}</div>
          <div style={{ borderLeft: `3px solid ${T.violet}`, paddingLeft: 10 }}><strong>Duration</strong><br />{p.duration}</div>
        </div>
      </Panel>

      {/* ── mechanism chain, live ── */}
      <Panel eyebrow="Mechanism" title="From receptor to patient, right now" icon={<Activity size={16} />} accent={T.violet}>
        {p.chain.map((c, i) => (
          <Stage key={c.step} icon={<span style={{ fontWeight: 800, fontSize: 13 }}>{i + 1}</span>} title={c.step} tag={c.where} organ={c.organ} onOrgan={onOrgan} body={c.detail} />
        ))}
        <div className="mt-3 p-3 rounded-xl" style={{ background: "#f6f3ec", fontSize: 12.5, lineHeight: 1.6 }}>
          <strong>In this patient at this dose:</strong> BP {n1(sim.SBP, 0)}/{n1(sim.DBP, 0)} mmHg · HR {n1(sim.HR, 0)} · eGFR {n1(sim.eGFR, 0)} · glomerular pressure {n1(sim.PGC, 1)} mmHg · UACR {n1(sim.UACR, 0)} mg/g · K⁺ {n1(sim.K, 1)} mmol/L · renin ×{n1(sim.renin, 1)} · Ang II ×{n1(sim.angII, 1)} · LVMI {n1(sim.LVMI, 0)} g/m².
          {live.level === 0 && " (Drug not prescribed — these are the values without it.)"}
        </div>
      </Panel>

      {/* ── harms ── */}
      <Panel eyebrow="Safety" title="Dose-dependent adverse effects" icon={<AlertTriangle size={16} />} accent={T.crimson}>
        {risks.map((a) => (
          <div key={a.name} style={{ padding: "10px 0", borderTop: `1px solid ${T.line}` }}>
            <div className="flex items-center gap-2 flex-wrap">
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>{a.name}</span>
              <Pill variant={a.risk > 0.45 ? "danger" : a.risk > 0.2 ? "warning" : "default"}>{a.risk > 0.45 ? "high" : a.risk > 0.2 ? "moderate" : a.risk > 0.02 ? "low" : "minimal"}</Pill>
            </div>
            <div className="mt-1"><Meter value={a.risk * 100} max={100} color={a.risk > 0.45 ? T.crimson : a.risk > 0.2 ? T.gold : T.teal} /></div>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, color: T.ink2, marginTop: 4 }}>{a.mech}</div>
            {a.why.map((w) => <div key={w} style={{ fontSize: 12, color: T.crimson, marginTop: 2 }}>▲ {w}</div>)}
          </div>
        ))}
        <div className="mt-3" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
          <strong>Monitoring</strong>
          <ul style={{ margin: "4px 0 0 16px", listStyle: "disc" }}>{p.monitoring.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
        {p.pgx && <div className="mt-2" style={{ fontSize: 12.5, lineHeight: 1.6 }}><strong>Pharmacogenomics</strong><br />{p.pgx}</div>}
      </Panel>

      {/* ── interactions ── */}
      <Panel eyebrow="Combinations" title="Interactions with what is already prescribed" icon={<Gauge size={16} />} accent={T.gold}>
        {inter.length === 0
          ? <EmptyState icon={<Gauge size={20} />} message={others.length ? "No modelled interaction with the current regimen" : "Nothing else is prescribed yet"} sub="Prescribe another class to see how the pair behaves." />
          : <div style={{ overflowX: "auto" }}><DataTable columns={intCols} rows={inter.map((i) => ({ drug: DRUGS[i.with as DrugKey]?.short ?? i.with, effect: i.effect, sev: i.sev }))} /></div>}
        {p.interactions.filter((i) => !others.includes(i.with as DrugKey)).length > 0 && (
          <details style={{ marginTop: 10 }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, color: T.muted }}>All modelled interactions for this class</summary>
            <div className="mt-2" style={{ overflowX: "auto" }}>
              <DataTable columns={intCols} rows={p.interactions.map((i) => ({ drug: DRUGS[i.with as DrugKey]?.short ?? i.with, effect: i.effect, sev: i.sev }))} />
            </div>
          </details>
        )}
      </Panel>

      {/* ── condition-specific ── */}
      <Panel eyebrow="This patient's conditions" title="How the disease changes the drug, and the drug the disease" icon={<Stethoscope size={16} />} accent={T.teal}>
        {conds.length === 0
          ? <EmptyState icon={<HeartPulse size={20} />} message="No modifying condition in this patient" sub="Change the physiology in the Case tab, or run the timeline forward, and the kinetics will shift." />
          : conds.map((c) => (
            <div key={c.title} style={{ padding: "10px 0", borderTop: `1px solid ${T.line}` }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{c.title}</div>
              <div style={{ fontSize: 12.5, lineHeight: 1.55, marginTop: 3 }}><Badge tone="info">PK</Badge> {c.pk}</div>
              <div style={{ fontSize: 12.5, lineHeight: 1.55, marginTop: 3 }}><Badge tone="warn">PD</Badge> {c.pd}</div>
            </div>
          ))}
        <div className="mt-3" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
          <strong>Clinical pearls</strong>
          <ul style={{ margin: "4px 0 0 16px", listStyle: "disc" }}>{p.pearls.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      </Panel>

      {/* ── tutor ── */}
      <Panel eyebrow="Tutor" title="Ask about this drug in this patient" icon={<Sparkles size={16} />} accent={T.violet}>
        <div className="flex flex-col sm:flex-row gap-2">
          <input value={ask} onChange={(e) => setAsk(e.target.value)} data-csa-param="pharmQuestion"
            placeholder={`e.g. why is the half-life ${n1(pp.t12, 1)} h here?`}
            style={{ flex: 1, minWidth: 0, padding: "9px 12px", borderRadius: 10, border: `1px solid ${T.line}`, fontSize: 13.5 }}
            onKeyDown={(e) => { if (e.key === "Enter" && !asking) explain(); }} />
          <Button variant="primary" size="sm" onClick={explain} disabled={asking}>{asking ? "Thinking…" : "Ask the AI tutor"}</Button>
        </div>
        {answer && <div className="mt-3 p-3 rounded-xl crl-fade" style={{ background: "#f6f3ec", fontSize: 13, lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{answer}</div>}
        <p className="text-xs mt-2" style={{ color: "#94a3b8" }}>The AI tutor is given the live kinetics, the dose and the simulator state. Teaching only — never a dosing recommendation.</p>
      </Panel>
    </div>
  );
}
