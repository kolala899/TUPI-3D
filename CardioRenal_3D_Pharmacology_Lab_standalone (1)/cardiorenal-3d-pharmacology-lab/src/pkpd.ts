// ─────────────────────────────────────────────────────────────────────────────
// Clinical pharmacology layer: what the body does to the drug (PK) and what the
// drug does to the body (PD), dose by dose.
//
// PK: one-compartment model with first-order absorption and linear elimination,
//     superposed over a repeated dosing interval, with clearance split into a
//     renal and a non-renal (mostly hepatic) path so that the patient's own
//     eGFR, weight, age, albumin, liver function and congestion change the
//     curve. An effect compartment (ke0) reproduces the lag between plasma
//     concentration and effect.
// PD: sigmoid Emax (Hill) on the effect-site concentration, scaled so that the
//     reference dose in a reference patient = the effect size the cardiorenal
//     simulator was calibrated for. Benefit and harm have separate Emax curves,
//     because they rarely share an EC50.
//
// Values are textbook/label figures for the representative agent of each class
// (ranges are reported in the text, point estimates are used for the maths).
// Teaching model — not a dosing calculator.
// ─────────────────────────────────────────────────────────────────────────────
import type { DrugKey, Patient, SimState } from "./model";

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export type RouteKey = "po" | "iv";

export interface AdrDef {
  name: string;
  mech: string;
  /** "benefit-linked" risks track the effect curve; "steep" ones outrun it. */
  curve: "steep" | "parallel" | "shallow";
  /** relative risk weight at reference exposure (0..1) */
  at_ref: number;
  /** patient factors that multiply the risk */
  worseIf?: (p: PKPatient, s?: SimState) => { f: number; why: string } | null;
}

export interface ChainStep { step: string; where: string; detail: string; organ?: string }

export interface PKProfile {
  agent: string;          // representative agent modelled
  klassNote: string;      // other agents in the class and how they differ
  routes: RouteKey[];
  doses: number[];        // licensed oral dose steps (mg)
  refDose: number;        // dose the simulator's "full effect" is calibrated to
  refFreqH: number;       // hours between doses at reference
  freqOptions: number[];  // allowed dosing intervals (h)
  maxDaily: number;       // mg/day above which the model flags overdosing
  unit: string;           // display unit of concentration
  // ── absorption ──
  F: number;              // oral bioavailability (fraction)
  FText: string;
  tmaxH: number;          // observed Tmax (h) — sets ka
  ivOnsetMin?: number;
  prodrug?: string;
  // ── distribution ──
  VdPerKg: number;        // L/kg
  pb: number;             // fraction bound to plasma protein
  distText: string;
  // ── metabolism ──
  fe: number;             // fraction of absorbed dose cleared unchanged by the kidney
  enzymes: string;
  metabText: string;
  activeMetabolite?: string;
  // ── elimination ──
  t12H: number;           // terminal half-life in a reference adult (h)
  excrText: string;
  // ── PD ──
  target: string;
  ke0H: number;           // effect-compartment rate constant (1/h); 0 = no lag
  hill: number;
  fracAtRef: number;      // fraction of Emax reached at the reference dose
  advHill: number;
  advFracAtRef: number;
  luminal?: boolean;      // acts from inside the tubule → delivery depends on secretion
  onset: string;
  duration: string;
  pdText: string;
  chain: ChainStep[];
  adrs: AdrDef[];
  monitoring: string[];
  pgx?: string;
  interactions: { with: string; effect: string; sev: "danger" | "warning" | "info" }[];
  renalAdj: string;
  hepaticAdj: string;
  pearls: string[];
}

export interface PKPatient {
  weight: number;   // kg
  age: number;      // years
  eGFR: number;     // mL/min/1.73m²
  liver: number;    // 0 normal → 1 decompensated cirrhosis
  albumin: number;  // g/L
  congest: number;  // 0 → 1 gut/venous congestion (decompensated HF)
}

export const REF_PT: PKPatient = { weight: 75, age: 45, eGFR: 100, liver: 0, albumin: 42, congest: 0 };

export const DEFAULT_PK_PT: PKPatient = { weight: 72, age: 55, eGFR: 90, liver: 0, albumin: 40, congest: 0 };

// ─────────────────────────────────────────────────────────────────────────────
export const PK: Record<DrugKey, PKProfile> = {
  acei: {
    agent: "Enalapril (10 mg, twice daily)",
    klassNote: "Lisinopril is not a prodrug and is excreted unchanged (t½ 12 h, once daily). Perindopril and ramipril are prodrugs with long-acting diacid metabolites. Captopril has a sulfhydryl group, a 2 h half-life and must be given three times a day.",
    routes: ["po"], doses: [2.5, 5, 10, 20, 40], refDose: 10, refFreqH: 12, freqOptions: [12, 24], maxDaily: 40, unit: "ng/mL",
    F: 0.4, FText: "About 60% of an oral dose is absorbed; roughly two-thirds of that is hydrolysed to the active diacid, so effective bioavailability of enalaprilat is ~40%. Food does not matter.",
    tmaxH: 3.5, prodrug: "Enalapril is an ester prodrug. Hepatic carboxylesterase 1 hydrolyses it to enalaprilat, the active diacid, which is too polar to be absorbed if given orally itself.",
    VdPerKg: 0.4, pb: 0.55,
    distText: "Enalaprilat is polar and stays largely in the extracellular fluid (Vd ≈ 0.4 L/kg), with high-affinity binding to tissue ACE in lung and vascular endothelium — that tissue binding, not the plasma half-life, is why once- to twice-daily dosing works.",
    fe: 0.88, enzymes: "Carboxylesterase 1 (activation only); no cytochrome P450 involvement",
    metabText: "No CYP metabolism, so it is remarkably free of metabolic drug interactions. The only biotransformation is the activating hydrolysis in the liver.",
    activeMetabolite: "Enalaprilat (the species that inhibits ACE)",
    t12H: 11, excrText: "Enalaprilat is cleared almost entirely by the kidney: glomerular filtration plus active tubular secretion by OAT1/OAT3. Around 88% of the absorbed dose appears in urine as enalaprilat or enalapril.",
    target: "Angiotensin-converting enzyme (ACE, kininase II) on pulmonary and renal endothelium",
    ke0H: 0.5, hill: 1.1, fracAtRef: 0.75, advHill: 1.6, advFracAtRef: 0.3,
    onset: "ACE inhibition within 1 h of enalaprilat appearing; peak haemodynamic effect 4–6 h after the dose.",
    duration: "24 h of measurable ACE inhibition after 10 mg, but trough inhibition falls to ~50%, which is why twice-daily dosing gives smoother control.",
    pdText: "Blocking ACE lowers angiotensin II and raises bradykinin. Less AT1 stimulation means efferent arteriolar dilation (so glomerular capillary pressure and albuminuria fall), less aldosterone (so sodium is lost and potassium retained), less vasoconstriction (so blood pressure falls) and less direct trophic signalling to myocardium and renal fibroblasts (so hypertrophy regresses over months).",
    chain: [
      { step: "ACE inhibited in the pulmonary and renal endothelium", where: "Lung, kidney, vascular endothelium", detail: "Enalaprilat occupies the zinc-containing active site; Ang I is no longer converted and bradykinin is no longer degraded.", organ: "lung_RUL" },
      { step: "Plasma angiotensin II falls", where: "Circulation", detail: "The model drops Ang II to roughly one-third at full effect; renin rises as the short-loop feedback is released ('ACE escape' limits the fall over months)." },
      { step: "AT1 receptors on the efferent arteriole relax", where: "Glomerulus, efferent arteriole", detail: "Efferent resistance falls, so the pressure held back inside the glomerular capillary is released.", organ: "kidney" },
      { step: "Glomerular capillary pressure falls", where: "Glomerular capillary", detail: "This is the whole point: a few mmHg off P_GC gives an acute eGFR dip of up to 30% and a large fall in albuminuria, and protects the barrier for years.", organ: "kidney" },
      { step: "Aldosterone falls, potassium is retained", where: "Adrenal cortex → collecting duct", detail: "Less MR drive on ENaC and ROMK: sodium is lost, potassium rises. The dose-dependent hazard of the class.", organ: "adrenal" },
      { step: "Afterload and LV mass fall", where: "Resistance arterioles, myocardium", detail: "Lower systemic resistance plus loss of the trophic Ang II signal regresses LV hypertrophy over 6–12 months.", organ: "heart_LV" },
    ],
    adrs: [
      { name: "Hyperkalaemia", mech: "Loss of aldosterone drive on ENaC/ROMK in the collecting duct; worse with low GFR, MRA, NSAIDs or potassium supplements.", curve: "steep", at_ref: 0.3,
        worseIf: (p) => p.eGFR < 45 ? { f: 1.9, why: "eGFR < 45 — the kidney cannot excrete the potassium load" } : null },
      { name: "Functional AKI / exaggerated eGFR dip", mech: "When renal perfusion depends on Ang II-mediated efferent tone (bilateral renal artery stenosis, volume depletion, NSAID, heart failure), removing that tone collapses filtration pressure.", curve: "steep", at_ref: 0.25,
        worseIf: (p) => p.eGFR < 30 ? { f: 1.6, why: "advanced CKD — less reserve for a haemodynamic dip" } : null },
      { name: "Dry cough", mech: "Bradykinin and substance P accumulate in the airway (kininase II is ACE). Class effect, not dose-proportional; 5–20%, higher in women and in people of East Asian ancestry.", curve: "shallow", at_ref: 0.35 },
      { name: "Angioedema", mech: "Bradykinin-mediated; idiosyncratic rather than dose-dependent, but 3–5 times more common in people of African ancestry. Stop the drug permanently; it is not a dose problem.", curve: "shallow", at_ref: 0.08 },
      { name: "First-dose hypotension", mech: "Marked in high-renin states: volume depletion, diuretic use, heart failure. Start low, at night.", curve: "parallel", at_ref: 0.2 },
    ],
    monitoring: ["Creatinine and potassium before starting, then 1–2 weeks after every dose increase", "Accept an eGFR fall up to 30%; above that, look for stenosis, volume depletion or an NSAID", "Blood pressure sitting and standing after the first dose"],
    interactions: [
      { with: "arb", effect: "Dual RAAS blockade: more hyperkalaemia and AKI with no outcome benefit (ONTARGET, VA NEPHRON-D). Do not combine.", sev: "danger" },
      { with: "nsaid", effect: "NSAID removes the afferent prostaglandin dilation while the ACE inhibitor removes efferent tone — with a diuretic this is the 'triple whammy' causing AKI.", sev: "danger" },
      { with: "mra", effect: "Additive hyperkalaemia; the combination is still right in HFrEF but needs potassium checks at 1 and 4 weeks.", sev: "warning" },
      { with: "thiazide", effect: "Useful synergy: the diuretic raises renin, which the ACE inhibitor then blocks; the ACE inhibitor offsets the potassium loss.", sev: "info" },
    ],
    renalAdj: "Enalaprilat accumulates in proportion to the fall in GFR. Start at 2.5–5 mg when eGFR < 30 and titrate by potassium and creatinine, not by the number on the box.",
    hepaticAdj: "Activation is hepatic, so in cirrhosis the conversion to enalaprilat is slower and less complete — effect is blunted and delayed rather than exaggerated. Lisinopril avoids the problem.",
    pgx: "No clinically used pharmacogenomic test. ACE insertion/deletion genotype changes enzyme levels but is not used to dose.",
    pearls: [
      "The eGFR dip is the drug working, not the drug failing: a 10–30% fall at 2 weeks predicts better long-term kidney survival.",
      "Absolutely contraindicated in pregnancy — fetal renal dysgenesis and oligohydramnios in the second and third trimesters.",
      "Stop on a sick day with vomiting or diarrhoea: volume depletion plus RAAS blockade is the commonest avoidable cause of community AKI.",
    ],
  },

  arb: {
    agent: "Losartan (50 mg once daily)",
    klassNote: "Losartan is the weakest and shortest-acting of the class but is uricosuric. Telmisartan has the longest half-life (24 h) and the highest lipophilicity; irbesartan and candesartan are insurmountable antagonists with longer trough cover; valsartan is used in sacubitril/valsartan.",
    routes: ["po"], doses: [25, 50, 100], refDose: 50, refFreqH: 24, freqOptions: [12, 24], maxDaily: 100, unit: "ng/mL",
    F: 0.33, FText: "Oral bioavailability of losartan is about 33% because of a large first-pass effect; that first pass is useful, since it generates the active metabolite.",
    tmaxH: 1.0,
    VdPerKg: 0.45, pb: 0.987,
    distText: "Both losartan and its metabolite are 98.7–99.8% bound to albumin, so the free fraction that acts on tissue is tiny and very sensitive to hypoalbuminaemia. Vd is small (~34 L for losartan, ~12 L for the metabolite).",
    fe: 0.06, enzymes: "CYP2C9 (major) and CYP3A4 — oxidation to the carboxylic acid E-3174",
    metabText: "About 14% of a dose becomes E-3174 (EXP3174), which is 10–40 times more potent at AT1 than losartan and carries most of the effect. CYP2C9 poor metabolisers and fluconazole generate less of it; rifampicin induction clears both faster.",
    activeMetabolite: "E-3174 (EXP3174), t½ 6–9 h — the main effector",
    t12H: 7.5, excrText: "Mostly biliary/faecal elimination of metabolites; only about 4–6% of the dose appears in urine as unchanged losartan. That is why no dose change is needed until eGFR is very low.",
    target: "AT1 angiotensin II receptor (insurmountable, non-competitive for the metabolite)",
    ke0H: 0.6, hill: 1.0, fracAtRef: 0.6, advHill: 1.4, advFracAtRef: 0.25,
    onset: "Blood pressure falls within 6 h; the full antihypertensive effect takes 3–6 weeks as sodium balance resets.",
    duration: "24 h at 100 mg; 50 mg once daily leaves a weaker trough, which is why 100 mg or twice-daily dosing gives better 24-hour cover.",
    pdText: "Blocking the AT1 receptor gives the same downstream picture as an ACE inhibitor — efferent dilation, less aldosterone, lower blood pressure — without touching bradykinin, so no cough. Angiotensin II still rises and stimulates unopposed AT2 receptors, which may be mildly vasodilatory.",
    chain: [
      { step: "AT1 receptor blocked", where: "Vascular smooth muscle, efferent arteriole, adrenal zona glomerulosa, myocardium", detail: "Ang II is still present (and rises) but cannot signal through AT1; Gq → PLC → IP3/DAG → Ca²⁺ coupling is interrupted." },
      { step: "Efferent arteriolar tone falls", where: "Glomerulus", detail: "Same haemodynamic result as an ACE inhibitor: P_GC and albuminuria fall, eGFR dips.", organ: "kidney" },
      { step: "Aldosterone secretion falls", where: "Adrenal cortex", detail: "Less ENaC and ROMK insertion in the collecting duct — sodium out, potassium retained.", organ: "adrenal" },
      { step: "Vasodilatation, lower afterload", where: "Resistance arterioles", detail: "Total peripheral resistance falls without reflex tachycardia." },
      { step: "Anti-fibrotic signalling withdrawn", where: "Myocardium, renal interstitium", detail: "Less TGF-β and NADPH-oxidase activation: LVH and glomerulosclerosis progress more slowly (RENAAL, IDNT).", organ: "heart_LV" },
    ],
    adrs: [
      { name: "Hyperkalaemia", mech: "Same aldosterone withdrawal as an ACE inhibitor.", curve: "steep", at_ref: 0.28, worseIf: (p) => p.eGFR < 45 ? { f: 1.9, why: "eGFR < 45" } : null },
      { name: "Functional AKI", mech: "Loss of efferent tone in a perfusion-dependent kidney.", curve: "steep", at_ref: 0.22 },
      { name: "Dizziness / hypotension", mech: "Dose-related fall in blood pressure, especially in high-renin or volume-depleted states.", curve: "parallel", at_ref: 0.18 },
      { name: "Fetal toxicity", mech: "Class contraindication in pregnancy, as for ACE inhibitors.", curve: "shallow", at_ref: 0.05 },
    ],
    monitoring: ["Potassium and creatinine 1–2 weeks after starting and after each increase", "Remember that 50 mg is a half dose — titrate to 100 mg before calling it a failure"],
    interactions: [
      { with: "acei", effect: "Dual RAAS blockade — avoid.", sev: "danger" },
      { with: "nsaid", effect: "Blunts the antihypertensive effect and risks AKI; the 'triple whammy' with a diuretic.", sev: "danger" },
      { with: "mra", effect: "Additive potassium retention.", sev: "warning" },
    ],
    renalAdj: "No dose reduction needed for renal impairment — elimination is hepatic/biliary. The potassium risk still rises steeply as eGFR falls.",
    hepaticAdj: "Halve the starting dose in cirrhosis: less first-pass conversion to E-3174 but much higher losartan exposure.",
    pgx: "CYP2C9*2/*3 poor metabolisers form less E-3174 and get a smaller blood-pressure response — the clearest pharmacogenomic story in this class.",
    pearls: [
      "Losartan lowers urate (uricosuric at the URAT1 transporter) — useful when a thiazide has raised it.",
      "No cough means an ARB is the standard substitute when an ACE inhibitor is not tolerated, but angioedema can still recur in a small minority.",
    ],
  },

  ccb: {
    agent: "Amlodipine (5 mg once daily)",
    klassNote: "Amlodipine's very long half-life gives smooth 24-hour cover and no reflex tachycardia; nifedipine immediate-release is the opposite and should not be used for chronic hypertension. Non-dihydropyridines (verapamil, diltiazem) act on the heart as well and must not be combined with a β-blocker.",
    routes: ["po"], doses: [2.5, 5, 10], refDose: 5, refFreqH: 24, freqOptions: [24], maxDaily: 10, unit: "ng/mL",
    F: 0.74, FText: "64–90% bioavailable; absorption is slow and almost complete, and is not affected by food.",
    tmaxH: 8,
    VdPerKg: 21, pb: 0.93,
    distText: "A very large volume of distribution (≈21 L/kg): amlodipine is lipophilic and sits in membranes, approaching its binding site on the L-type channel from within the lipid bilayer. That is the physical reason for its slow onset and long action.",
    fe: 0.1, enzymes: "CYP3A4 (extensive)",
    metabText: "90% is oxidised by CYP3A4 to inactive pyridine metabolites. Grapefruit juice, clarithromycin, ketoconazole and ritonavir raise levels; rifampicin and carbamazepine lower them. Amlodipine is also a mild CYP3A4 inhibitor itself — it raises simvastatin levels, so simvastatin is capped at 20 mg.",
    t12H: 40, excrText: "Metabolites are excreted renally; only about 10% of the dose leaves as unchanged drug. No dose change is needed in renal failure or on dialysis.",
    target: "L-type voltage-gated calcium channel (Cav1.2) α1C subunit in vascular smooth muscle",
    ke0H: 0.3, hill: 1.2, fracAtRef: 0.68, advHill: 2.0, advFracAtRef: 0.25,
    onset: "Hours; the full effect of a dose change takes 7–10 days because five half-lives is nearly a week.",
    duration: "More than 24 h — a missed dose is forgiving, which matters for adherence.",
    pdText: "Blocking Cav1.2 in arteriolar smooth muscle reduces calcium entry, so less calcium–calmodulin activates myosin light-chain kinase and the vessel relaxes. The effect is selective for resistance arterioles, including the renal afferent arteriole — which is why a CCB lowers systemic pressure but transmits more of it to the glomerulus unless a RAAS blocker is given alongside.",
    chain: [
      { step: "Cav1.2 channels blocked in arteriolar smooth muscle", where: "Resistance arterioles throughout the body", detail: "Less Ca²⁺ influx during depolarisation; intracellular Ca²⁺ falls." },
      { step: "Myosin light-chain kinase activity falls", where: "Smooth muscle cell", detail: "Less phosphorylated myosin, fewer cross-bridges — the vessel dilates." },
      { step: "Total peripheral resistance falls ~20%", where: "Systemic circulation", detail: "Blood pressure falls with no change in cardiac output and almost no reflex tachycardia, because the onset is so slow." },
      { step: "Afferent arteriole dilates preferentially", where: "Glomerulus", detail: "Autoregulation is bypassed: systemic pressure is transmitted into the glomerulus, so a CCB alone is less antiproteinuric than RAAS blockade and can raise P_GC.", organ: "kidney" },
      { step: "Pre-capillary dilation raises capillary hydrostatic pressure", where: "Lower-limb microcirculation", detail: "Fluid moves into the interstitium: the characteristic ankle oedema, which is not fluid overload and does not respond to a diuretic." },
    ],
    adrs: [
      { name: "Ankle oedema", mech: "Pre-capillary arteriolar dilation without matching venodilation raises capillary hydrostatic pressure. Strongly dose-dependent: ~3% at 2.5 mg, ~10% at 5 mg, ~25% at 10 mg. Adding an ACE inhibitor or ARB (venodilation) halves it; a diuretic does not help.", curve: "steep", at_ref: 0.3 },
      { name: "Flushing and headache", mech: "Arteriolar dilation in the face and meninges; usually settles within two weeks.", curve: "parallel", at_ref: 0.2 },
      { name: "Gingival hyperplasia", mech: "Fibroblast proliferation with chronic use; dental hygiene matters.", curve: "shallow", at_ref: 0.05 },
      { name: "Reflex tachycardia", mech: "Minimal with amlodipine because of the slow onset — a real problem with immediate-release nifedipine.", curve: "parallel", at_ref: 0.07 },
    ],
    monitoring: ["Ankle oedema at each visit — ask, do not just look", "No blood tests are required for the drug itself"],
    interactions: [
      { with: "acei", effect: "Rational pairing: the RAAS blocker protects the glomerulus the CCB exposes, and halves the ankle oedema (ACCOMPLISH).", sev: "info" },
      { with: "arb", effect: "Same rational pairing as with an ACE inhibitor.", sev: "info" },
      { with: "bb", effect: "Safe with a dihydropyridine (not with verapamil or diltiazem, where bradycardia and heart block are the risk).", sev: "info" },
    ],
    renalAdj: "None — amlodipine is one of the few antihypertensives usable at any eGFR, including on dialysis.",
    hepaticAdj: "Clearance falls markedly in cirrhosis: start at 2.5 mg and titrate slowly.",
    pearls: [
      "Because steady state takes a week, do not judge a dose change at a 3-day review.",
      "If ankle oedema limits the dose, add or increase a RAAS blocker rather than adding furosemide.",
    ],
  },

  thiazide: {
    agent: "Hydrochlorothiazide (25 mg once daily)",
    klassNote: "Chlorthalidone is 1.5–2 times more potent with a 40–60 h half-life, works down to eGFR 15–30 (CLICK trial) and carries the outcome evidence (SHEP, ALLHAT); indapamide is the agent in HYVET. Hydrochlorothiazide at 12.5–25 mg is widely used but a weaker 24-hour drug.",
    routes: ["po"], doses: [12.5, 25, 50], refDose: 25, refFreqH: 24, freqOptions: [24], maxDaily: 50, unit: "ng/mL",
    F: 0.7, FText: "65–75% absorbed from the gut; absorption is slower but not reduced in heart failure.",
    tmaxH: 2,
    VdPerKg: 3.0, pb: 0.4,
    distText: "Distributes into extracellular water and concentrates in erythrocytes. The site of action is not in the blood at all: the drug must reach the LUMEN of the distal convoluted tubule.",
    fe: 0.95, enzymes: "Not metabolised",
    metabText: "Hydrochlorothiazide is not biotransformed. It reaches its target by active secretion into the proximal tubular lumen through OAT1/OAT3, which is also why it competes with uric acid and raises urate.",
    t12H: 10, excrText: "Essentially all of the absorbed dose is excreted unchanged in urine. As GFR falls, less drug reaches the luminal binding site, so the natriuretic effect fades — the classic reason classic thiazides 'stop working' in CKD.",
    target: "NCC, the Na⁺–Cl⁻ cotransporter (SLC12A3) on the luminal membrane of the distal convoluted tubule",
    ke0H: 0.4, hill: 1.4, fracAtRef: 0.72, advHill: 1.8, advFracAtRef: 0.3, luminal: true,
    onset: "Diuresis in 2 h, peak at 4–6 h. The blood-pressure effect takes 2–4 weeks and outlasts the diuresis.",
    duration: "6–12 h of natriuresis (hydrochlorothiazide) versus 24–72 h for chlorthalidone — the reason chlorthalidone controls night-time pressure better.",
    pdText: "Two phases. Acutely, blocking NCC in the distal convoluted tubule prevents reabsorption of ~5% of the filtered sodium load, so extracellular volume and cardiac output fall. Chronically, volume partly recovers but peripheral resistance falls — probably through vascular smooth-muscle effects — and that is where most of the sustained blood-pressure reduction comes from.",
    chain: [
      { step: "Secreted into the proximal tubular lumen by OAT1/3", where: "Proximal tubule", detail: "The drug must be delivered into the urine to work. Competing organic anions (urate, uraemic anions, NSAIDs) slow this step.", organ: "kidney" },
      { step: "NCC blocked in the distal convoluted tubule", where: "Distal convoluted tubule", detail: "About 5–7% of the filtered sodium load is no longer reabsorbed." },
      { step: "Extracellular volume falls 5%", where: "Whole body", detail: "Cardiac output falls first; the pressure–natriuresis curve is reset leftwards." },
      { step: "Renin and aldosterone rise", where: "Juxtaglomerular apparatus, adrenal", detail: "Counter-regulation partly limits the effect — and is exactly why a RAAS blocker added on top works so well." },
      { step: "Distal sodium delivery to the collecting duct rises", where: "Collecting duct", detail: "With aldosterone up, more Na⁺ is exchanged for K⁺ and H⁺: hypokalaemia and metabolic alkalosis." },
      { step: "Peripheral resistance falls over weeks", where: "Resistance arterioles", detail: "The sustained antihypertensive mechanism; it is not just volume." },
    ],
    adrs: [
      { name: "Hypokalaemia", mech: "More sodium reaches the aldosterone-sensitive distal nephron and is exchanged for potassium. Dose-dependent and the main reason not to exceed 25 mg.", curve: "steep", at_ref: 0.35 },
      { name: "Hyponatraemia", mech: "Impaired diluting capacity with continued ADH-driven water intake; older women are most at risk, often within the first weeks.", curve: "steep", at_ref: 0.18,
        worseIf: (p) => p.age >= 70 ? { f: 1.8, why: "age ≥ 70 — the highest-risk group for thiazide hyponatraemia" } : null },
      { name: "Hyperuricaemia and gout", mech: "Competition with urate for OAT secretion plus volume contraction.", curve: "parallel", at_ref: 0.2 },
      { name: "Dysglycaemia and dyslipidaemia", mech: "Partly potassium-dependent: hypokalaemia impairs insulin secretion. Smaller at 12.5–25 mg.", curve: "steep", at_ref: 0.15 },
      { name: "Hypercalcaemia", mech: "Increased distal calcium reabsorption — a disadvantage in hyperparathyroidism and an advantage in calcium stones and osteoporosis.", curve: "parallel", at_ref: 0.07 },
    ],
    monitoring: ["Sodium, potassium and creatinine at 2–4 weeks, then 6-monthly", "Urate if there is a gout history", "HbA1c in people with diabetes"],
    interactions: [
      { with: "acei", effect: "Strong synergy: the ACE inhibitor blocks the reactive renin rise and corrects the potassium loss.", sev: "info" },
      { with: "loop", effect: "Sequential nephron blockade for diuretic resistance — powerful, and a fast route to hypokalaemia and volume depletion. Use with daily weights and electrolytes.", sev: "warning" },
      { with: "nsaid", effect: "NSAIDs compete for tubular secretion and block the prostaglandin component: the antihypertensive effect is blunted.", sev: "warning" },
    ],
    renalAdj: "Classic teaching is that thiazides fail below eGFR 30; chlorthalidone remains effective there (CLICK) if hypokalaemia is watched. The model lowers the luminal delivery of the drug as eGFR falls.",
    hepaticAdj: "Use carefully in cirrhosis: hypokalaemia and alkalosis can precipitate hepatic encephalopathy.",
    pearls: [
      "A thiazide is the drug that 'unlocks' resistant hypertension when the patient is salt-loaded — ask about salt before adding a fourth drug.",
      "Check sodium at two weeks in anyone over 70 starting a thiazide.",
    ],
  },

  loop: {
    agent: "Furosemide (40 mg twice daily, oral)",
    klassNote: "Bumetanide and torasemide are nearly completely and predictably absorbed (bioavailability ~80–100% versus furosemide's erratic 10–100%), and torasemide lasts longer; 40 mg furosemide ≈ 1 mg bumetanide ≈ 20 mg torasemide. Intravenous furosemide is twice as potent as the same oral dose.",
    routes: ["po", "iv"], doses: [20, 40, 80, 120, 160, 250], refDose: 40, refFreqH: 12, freqOptions: [8, 12, 24], maxDaily: 500, unit: "ng/mL",
    F: 0.5, FText: "Oral bioavailability averages 50% but ranges from 10% to 100% between patients and within the same patient from day to day. Gut wall oedema in decompensated heart failure delays and reduces absorption — the reason to switch to intravenous dosing when the patient is wet.",
    tmaxH: 1.2, ivOnsetMin: 5,
    VdPerKg: 0.2, pb: 0.99,
    distText: "A small volume of distribution (~0.2 L/kg): furosemide stays in the plasma and extracellular fluid because it is 99% albumin-bound. That binding is not a problem but a transport mechanism — it keeps the drug in the circulation until the proximal tubule secretes it into the urine.",
    fe: 0.65, enzymes: "Glucuronidation (UGT1A9) for the non-renal fraction",
    metabText: "Roughly two-thirds of a dose is excreted unchanged; the remainder is glucuronidated in the kidney and liver. There is essentially no CYP interaction.",
    t12H: 1.8, excrText: "Cleared by OAT1/OAT3-mediated secretion in the proximal tubule into the lumen, then carried downstream to its binding site on NKCC2. In renal failure the half-life rises towards 9 h, but the drug is LESS effective, because less of it reaches the lumen and uraemic anions compete for the same transporter.",
    target: "NKCC2 (Na⁺-K⁺-2Cl⁻ cotransporter, SLC12A1) on the luminal membrane of the thick ascending limb",
    ke0H: 1.5, hill: 3.0, fracAtRef: 0.5, advHill: 2.2, advFracAtRef: 0.25, luminal: true,
    onset: "Intravenously within 5 min with a peak at 30 min; orally 30–60 min with a peak at 1–2 h.",
    duration: "6 h orally ('lasix' = lasts six). Between doses the nephron avidly retains sodium — post-diuretic sodium rebound, or braking — so once-daily dosing can leave the patient in neutral sodium balance.",
    pdText: "This is a threshold drug with a ceiling. Nothing happens until enough drug is secreted into the tubular lumen to exceed the natriuretic threshold; above that the dose–response is steep; above the ceiling dose, more drug does nothing except add toxicity. Blocking NKCC2 prevents reabsorption of up to 25% of the filtered sodium load and abolishes the medullary concentration gradient, so free water cannot be reabsorbed either.",
    chain: [
      { step: "Secreted into the proximal tubular lumen (OAT1/3)", where: "Proximal tubule", detail: "Hypoalbuminaemia, uraemic organic anions and NSAIDs all reduce delivery — the pharmacokinetic form of diuretic resistance.", organ: "kidney" },
      { step: "NKCC2 blocked in the thick ascending limb", where: "Thick ascending limb", detail: "Up to 25% of filtered Na⁺ is no longer reabsorbed. K⁺ recycling through ROMK stops, so the lumen-positive potential that drives paracellular Ca²⁺ and Mg²⁺ reabsorption collapses." },
      { step: "Medullary gradient dissipates", where: "Renal medulla", detail: "Urine can no longer be concentrated: a large, dilute diuresis." },
      { step: "Macula densa senses less NaCl", where: "Juxtaglomerular apparatus", detail: "Tubuloglomerular feedback is blunted and renin release is stimulated — GFR is defended, but RAAS activation drives the rebound." },
      { step: "Preload falls, venous capacitance rises", where: "Venous circulation, lungs", detail: "Furosemide relieves pulmonary congestion within minutes of an intravenous dose, before any urine is passed, through a prostaglandin-mediated venodilator effect.", organ: "lung_RLL" },
      { step: "Distal Na⁺ delivery rises", where: "Collecting duct", detail: "With secondary aldosteronism, K⁺ and H⁺ are lost: hypokalaemic metabolic alkalosis.", organ: "kidney" },
    ],
    adrs: [
      { name: "Volume depletion and pre-renal AKI", mech: "Over-diuresis beyond the rate at which interstitial fluid can refill the plasma.", curve: "steep", at_ref: 0.3,
        worseIf: (p) => p.eGFR < 30 ? { f: 1.4, why: "CKD — less capacity to defend perfusion" } : null },
      { name: "Hypokalaemia and metabolic alkalosis", mech: "High distal sodium delivery plus secondary hyperaldosteronism; contraction alkalosis adds to it.", curve: "steep", at_ref: 0.35 },
      { name: "Hypomagnesaemia and hypocalcaemia", mech: "Loss of the lumen-positive potential that drives paracellular divalent cation reabsorption. Magnesium must be replaced before potassium will correct.", curve: "parallel", at_ref: 0.2 },
      { name: "Ototoxicity", mech: "NKCC1 inhibition in the stria vascularis — dose-rate dependent: fast intravenous boluses above 4 mg/min, high doses, and co-administered aminoglycosides.", curve: "steep", at_ref: 0.06 },
      { name: "Hyperuricaemia / gout", mech: "Competition for OAT secretion plus volume contraction.", curve: "parallel", at_ref: 0.2 },
    ],
    monitoring: ["Daily weight — 0.5–1 kg/day is the target rate of decongestion", "Urea, creatinine and electrolytes every 1–3 days during active diuresis", "Postural blood pressure and jugular venous pressure, not just the urine output"],
    interactions: [
      { with: "nsaid", effect: "NSAIDs compete for the OAT transporter AND remove the prostaglandin-mediated component: a major cause of true diuretic resistance.", sev: "danger" },
      { with: "thiazide", effect: "Sequential nephron blockade overcomes distal tubular hypertrophy — very effective, high risk of hypokalaemia and over-diuresis.", sev: "warning" },
      { with: "sglt2", effect: "Additive natriuresis and osmotic diuresis; reduce the loop dose when starting an SGLT2 inhibitor in a euvolaemic patient.", sev: "warning" },
      { with: "acei", effect: "Standard heart-failure pairing; the ACE inhibitor blunts the reactive RAAS activation of chronic diuresis.", sev: "info" },
    ],
    renalAdj: "Do not reduce the dose in CKD — increase it. The dose must be large enough to deliver drug into a lumen it reaches less easily; 80–160 mg or an infusion may be needed at eGFR < 30.",
    hepaticAdj: "In cirrhosis with ascites, pair with spironolactone in a 40 mg : 100 mg ratio to avoid hypokalaemia and encephalopathy.",
    pearls: [
      "If a dose produces no diuresis, double it — do not give the same ineffective dose more often. Once you find the effective dose, increase the FREQUENCY to control total sodium loss.",
      "A continuous infusion and intermittent boluses were equivalent in DOSE-AHF; what mattered was giving enough.",
      "Restrict dietary sodium, or post-diuretic rebound absorption will undo the whole day's work.",
    ],
  },

  mra: {
    agent: "Spironolactone (25 mg once daily)",
    klassNote: "Eplerenone is more selective (no gynaecomastia) but weaker and shorter-acting. Finerenone is a non-steroidal MRA with a 2–3 h half-life, dosed 10 or 20 mg by eGFR and potassium, with the strongest kidney-outcome data in diabetic CKD (FIDELIO-DKD, FIGARO-DKD).",
    routes: ["po"], doses: [12.5, 25, 50, 100], refDose: 25, refFreqH: 24, freqOptions: [24], maxDaily: 100, unit: "ng/mL",
    F: 0.75, FText: "About 75% bioavailable and increased by food, so take it with a meal.",
    tmaxH: 2.5,
    VdPerKg: 0.8, pb: 0.9,
    distText: "Spironolactone itself is rapidly cleared; the clinical effect belongs to its long-lived metabolites, which is why the dosing interval bears no relation to the parent half-life.",
    fe: 0.02, enzymes: "Extensive hepatic metabolism (CYP3A4 and sulfur-retaining pathways)",
    metabText: "Converted to canrenone and 7α-thiomethylspironolactone, both active, with half-lives of 16–20 h. Spironolactone's steroid backbone is also why it binds androgen and progesterone receptors — the source of gynaecomastia and menstrual irregularity.",
    activeMetabolite: "Canrenone and 7α-thiomethylspironolactone (t½ 16–20 h)",
    t12H: 17, excrText: "Metabolites are excreted in urine and bile; almost nothing leaves as unchanged drug.",
    target: "Mineralocorticoid receptor (a nuclear receptor) in collecting-duct principal cells, myocardium and renal fibroblasts",
    ke0H: 0.06, hill: 1.0, fracAtRef: 0.6, advHill: 1.7, advFracAtRef: 0.3,
    onset: "Slow — this is a nuclear receptor, so the effect requires changes in gene transcription. Natriuresis begins at 24–48 h and the full effect takes 2–3 days.",
    duration: "2–3 days after stopping, because the receptor effect outlives the metabolites.",
    pdText: "Blocking the mineralocorticoid receptor stops aldosterone from inducing ENaC, ROMK and Na⁺/K⁺-ATPase in the collecting duct, so sodium is lost and potassium retained. Beyond the tubule, MR blockade in myocardium, vessels and renal fibroblasts reduces inflammation and fibrosis — the mechanism behind the mortality benefit in heart failure and the albuminuria reduction in diabetic kidney disease.",
    chain: [
      { step: "Mineralocorticoid receptor blocked", where: "Collecting-duct principal cell cytoplasm", detail: "Aldosterone can no longer translocate the receptor to the nucleus; transcription of the aldosterone-induced proteins stops." },
      { step: "Fewer ENaC channels and Na⁺/K⁺-ATPase pumps", where: "Collecting duct", detail: "Sodium reabsorption falls by 2–3% of the filtered load — modest alone, decisive when the distal nephron is the site of escape.", organ: "kidney" },
      { step: "Potassium secretion through ROMK falls", where: "Collecting duct", detail: "Potassium is retained: the therapeutic effect in a thiazide-treated patient and the lethal effect in a patient with CKD." },
      { step: "MR blocked in myocardium and vessels", where: "Heart, vasculature", detail: "Less collagen deposition, less oxidative stress, less endothelial dysfunction — RALES, EPHESUS, EMPHASIS-HF.", organ: "heart_LV" },
      { step: "MR blocked in renal fibroblasts and podocytes", where: "Kidney interstitium", detail: "Less inflammation and fibrosis: a 30% fall in albuminuria with finerenone, on top of RAAS blockade.", organ: "kidney" },
    ],
    adrs: [
      { name: "Hyperkalaemia", mech: "The defining risk. Steeply dose-dependent, multiplied by low eGFR, RAAS blockade, NSAIDs and potassium supplements. RALES used 25 mg for a reason.", curve: "steep", at_ref: 0.4,
        worseIf: (p) => p.eGFR < 45 ? { f: 2.2, why: "eGFR < 45 — avoid or use finerenone with strict potassium rules" } : null },
      { name: "Gynaecomastia, breast tenderness, menstrual irregularity", mech: "Spironolactone's steroid structure binds androgen and progesterone receptors; 10% at 25 mg and over 50% at 150 mg. Switch to eplerenone or finerenone.", curve: "steep", at_ref: 0.18 },
      { name: "Metabolic acidosis", mech: "Reduced H⁺ secretion by the α-intercalated cell (type 4 renal tubular acidosis), especially in diabetic CKD.", curve: "parallel", at_ref: 0.12 },
      { name: "AKI with volume depletion", mech: "Natriuresis on top of other diuretics during an intercurrent illness.", curve: "parallel", at_ref: 0.12 },
    ],
    monitoring: ["Potassium and creatinine at 1 week, 4 weeks, 3 months, then 6-monthly, and after every dose change or intercurrent illness", "Stop if potassium > 5.5 mmol/L and look for the contributing drug or dietary cause"],
    interactions: [
      { with: "acei", effect: "Additive hyperkalaemia — the right combination in HFrEF, but only with potassium monitoring.", sev: "warning" },
      { with: "arb", effect: "Additive hyperkalaemia.", sev: "warning" },
      { with: "nsaid", effect: "Reduces renal potassium excretion further and blunts the natriuresis.", sev: "danger" },
      { with: "thiazide", effect: "Complementary: the MRA repairs the hypokalaemia the thiazide causes, and the pair is the standard regimen for resistant hypertension (PATHWAY-2).", sev: "info" },
    ],
    renalAdj: "Avoid when eGFR is below 30 unless there is a compelling indication and daily access to potassium testing. Finerenone is licensed down to eGFR 25 with explicit potassium rules.",
    hepaticAdj: "First-line for ascites in cirrhosis — the whole picture is secondary hyperaldosteronism. Dose with furosemide in a 100 : 40 ratio.",
    pearls: [
      "Spironolactone was the clear winner as the fourth drug in resistant hypertension (PATHWAY-2), beating doxazosin and bisoprolol.",
      "Hyperkalaemia on an MRA is usually a combination problem: look for the NSAID, the potassium-containing salt substitute, or the recent diarrhoea.",
    ],
  },

  sglt2: {
    agent: "Dapagliflozin (10 mg once daily)",
    klassNote: "Empagliflozin, canagliflozin and dapagliflozin behave alike for cardiorenal protection. Canagliflozin also inhibits SGLT1 slightly. All are flat-dose drugs: there is no titration.",
    routes: ["po"], doses: [5, 10], refDose: 10, refFreqH: 24, freqOptions: [24], maxDaily: 10, unit: "ng/mL",
    F: 0.78, FText: "78% bioavailable, unaffected by food; absorption is fast and complete.",
    tmaxH: 1.5,
    VdPerKg: 1.6, pb: 0.91,
    distText: "Vd ≈ 118 L. High protein binding does not matter much here, because the drug reaches its target by glomerular filtration into the proximal tubular lumen as well as from the blood side.",
    fe: 0.02, enzymes: "UGT1A9 glucuronidation (not CYP)",
    metabText: "Converted to the inactive 3-O-glucuronide, so there are very few interactions. Rifampicin modestly reduces exposure; nothing else is clinically important.",
    t12H: 12.9, excrText: "Metabolites are excreted in urine; less than 2% of the dose appears as unchanged drug. No dose adjustment is needed for renal impairment — but the GLYCOSURIC effect depends on the filtered glucose load, so it fades as eGFR falls while the cardiorenal benefit persists.",
    target: "SGLT2 (SLC5A2) in the S1–S2 segment of the proximal tubule",
    ke0H: 0.4, hill: 1.5, fracAtRef: 0.88, advHill: 1.4, advFracAtRef: 0.2,
    onset: "Glycosuria within hours; the eGFR dip appears over 2–4 weeks and then plateaus.",
    duration: "24 h — SGLT2 inhibition is near-complete for the whole interval even though the half-life is 13 h.",
    pdText: "Blocking SGLT2 stops reabsorption of about 90% of the filtered glucose load and the sodium coupled to it. More sodium chloride then reaches the macula densa, which restores tubuloglomerular feedback, constricts the afferent arteriole and lowers glomerular capillary pressure — the same destination as an ACE inhibitor, approached from the opposite arteriole. Added to that: less proximal tubular workload and oxygen demand, a shift to ketone metabolism, a mild osmotic diuresis with preferential interstitial fluid loss, lower uric acid, and ~3 mmHg off systolic pressure.",
    chain: [
      { step: "SGLT2 blocked in the early proximal tubule", where: "Proximal tubule S1–S2", detail: "Glucose and sodium are no longer co-transported out of the lumen; 50–80 g of glucose per day is lost in the urine.", organ: "kidney" },
      { step: "NaCl delivery to the macula densa rises", where: "Macula densa", detail: "The signal that had been blunted by diabetic hyperfiltration is restored." },
      { step: "Tubuloglomerular feedback constricts the afferent arteriole", where: "Afferent arteriole", detail: "Adenosine-mediated. The acute eGFR dip of 3–5 mL/min is the fingerprint of the mechanism working." },
      { step: "Glomerular capillary pressure falls", where: "Glomerulus", detail: "Albuminuria falls ~30%, and the long-term slope of eGFR decline flattens (DAPA-CKD, EMPA-KIDNEY, CREDENCE).", organ: "kidney" },
      { step: "Proximal tubular oxygen demand falls, ketones rise", where: "Proximal tubule, heart", detail: "Less ATP spent on sodium reabsorption; a mild shift towards β-hydroxybutyrate as a more efficient fuel for the failing heart." },
      { step: "Interstitial volume falls more than plasma volume", where: "Whole body", detail: "Unlike a loop diuretic, decongestion occurs with little neurohormonal activation — the probable reason for the heart-failure benefit regardless of ejection fraction or diabetes.", organ: "heart_LV" },
    ],
    adrs: [
      { name: "Genital mycotic infection", mech: "Glycosuria feeds candida. 3–8%, far more common in women and in uncircumcised men; treat and continue the drug. Hygiene advice at the time of prescribing prevents most discontinuations.", curve: "parallel", at_ref: 0.3 },
      { name: "Euglycaemic diabetic ketoacidosis", mech: "Glycosuria plus a shift to ketogenesis; precipitated by fasting, surgery, alcohol or acute illness, and the glucose can be normal. Sick-day rules: stop when acutely unwell and 3 days before surgery.", curve: "parallel", at_ref: 0.08 },
      { name: "Volume depletion and hypotension", mech: "Osmotic diuresis, most apparent in older patients already on a loop diuretic.", curve: "parallel", at_ref: 0.15,
        worseIf: (p) => p.age >= 75 ? { f: 1.5, why: "age ≥ 75 — greater sensitivity to osmotic diuresis" } : null },
      { name: "Acute eGFR dip", mech: "Haemodynamic, expected, reversible and prognostically good. Do not stop the drug for a dip of up to 10%.", curve: "shallow", at_ref: 0.25 },
      { name: "Fournier gangrene", mech: "Very rare necrotising fasciitis of the perineum; teach the patient to report perineal pain with fever urgently.", curve: "shallow", at_ref: 0.01 },
    ],
    monitoring: ["Creatinine at 2–4 weeks: expect a dip, continue", "Volume status if also on a loop diuretic — pre-emptively reduce the loop dose by 25% in euvolaemic patients", "Sick-day rules spoken out loud at every prescription"],
    interactions: [
      { with: "loop", effect: "Additive diuresis: reduce the loop dose if the patient is euvolaemic, hold both if they are ill and dehydrated.", sev: "warning" },
      { with: "acei", effect: "Complementary — afferent constriction and efferent dilation both lower glomerular pressure; the combination is the backbone of modern CKD care.", sev: "info" },
      { with: "mra", effect: "The 'four pillars' combination in diabetic CKD; the SGLT2 inhibitor slightly lowers potassium and makes the MRA safer.", sev: "info" },
    ],
    renalAdj: "No dose change. Start down to eGFR 20–25 and continue until dialysis; the glucose-lowering effect fades below eGFR 45 but the cardiorenal protection does not.",
    hepaticAdj: "No adjustment in mild or moderate impairment; limited data in severe.",
    pearls: [
      "The eGFR dip–then–plateau pattern is the signature of a renoprotective haemodynamic drug — the same shape as with an ACE inhibitor.",
      "It works for heart failure and kidney protection in people without diabetes, which tells you the mechanism is not about glucose.",
    ],
  },

  bb: {
    agent: "Bisoprolol (5 mg once daily)",
    klassNote: "Metoprolol succinate, carvedilol and bisoprolol are the agents with mortality data in HFrEF. Carvedilol also blocks α1 (more hypotension, no metabolic penalty); atenolol is renally cleared and accumulates in CKD; propranolol is non-selective and lipophilic (nightmares, bronchospasm).",
    routes: ["po"], doses: [1.25, 2.5, 3.75, 5, 7.5, 10], refDose: 5, refFreqH: 24, freqOptions: [24], maxDaily: 10, unit: "ng/mL",
    F: 0.9, FText: "About 90% bioavailable with little first-pass loss — one reason the dose–response is so predictable.",
    tmaxH: 3,
    VdPerKg: 3.5, pb: 0.3,
    distText: "Moderately lipophilic with low protein binding; it crosses into the central nervous system less than propranolol, so fatigue and vivid dreams are less prominent.",
    fe: 0.5, enzymes: "CYP3A4 (about half the dose); the other half is excreted unchanged",
    metabText: "Balanced elimination — half hepatic, half renal — so neither renal nor hepatic impairment alone causes dramatic accumulation. This is the pharmacokinetic argument for bisoprolol in a patient with both heart and kidney disease.",
    t12H: 11, excrText: "50% of the dose appears unchanged in urine; the rest leaves as inactive metabolites.",
    target: "β1-adrenergic receptor (Gs-coupled) in the sinoatrial node, myocardium and juxtaglomerular granular cells",
    ke0H: 0.8, hill: 1.0, fracAtRef: 0.7, advHill: 1.8, advFracAtRef: 0.25,
    onset: "Heart rate falls within hours of the first dose; the heart-failure benefit takes 3–6 months of remodelling.",
    duration: "24 h of β1 blockade at 5–10 mg.",
    pdText: "Blocking β1 receptors removes Gs–adenylyl cyclase–cAMP–PKA signalling from the sinoatrial node (slower rate), the myocardium (less contractility and lower oxygen demand) and the juxtaglomerular cells (less renin release). Acutely cardiac output falls, which is why a β-blocker is dangerous in decompensated heart failure. Chronically, protecting the myocardium from catecholamine toxicity reverses remodelling and raises ejection fraction — the opposite of the acute effect, and the reason to start low and go slow.",
    chain: [
      { step: "β1 receptors blocked", where: "SA node, AV node, myocardium, juxtaglomerular cells", detail: "Gs → adenylyl cyclase → cAMP → protein kinase A signalling is withdrawn." },
      { step: "Slower sinus rate, longer diastole", where: "SA node", detail: "Heart rate falls 10–20%; longer diastole means better coronary perfusion — the anti-anginal mechanism.", organ: "heart_RA" },
      { step: "Contractility and myocardial oxygen demand fall", where: "Ventricular myocardium", detail: "Acutely this lowers cardiac output; it is the reason never to start a β-blocker in a wet, decompensated patient.", organ: "heart_LV" },
      { step: "Renin release falls", where: "Juxtaglomerular apparatus", detail: "Less angiotensin II and aldosterone — part of the antihypertensive effect and a reason β-blockers work less well in low-renin (often older or African-ancestry) hypertension.", organ: "kidney" },
      { step: "Chronic reverse remodelling", where: "Myocardium", detail: "Over months, β1 receptors are re-expressed, apoptosis falls and ejection fraction rises (CIBIS-II, MERIT-HF)." },
    ],
    adrs: [
      { name: "Bradycardia and AV block", mech: "Direct nodal effect; multiplied by verapamil, diltiazem, digoxin or amiodarone.", curve: "steep", at_ref: 0.3,
        worseIf: (p) => p.age >= 75 ? { f: 1.4, why: "age ≥ 75 — more conduction system disease" } : null },
      { name: "Fatigue and exercise intolerance", mech: "Blunted chronotropic response to exercise; the commonest reason patients stop the drug.", curve: "parallel", at_ref: 0.3 },
      { name: "Acute decompensation of heart failure", mech: "Negative inotropy before reverse remodelling has had time to happen. Start at 1.25 mg and double no faster than every 2 weeks.", curve: "steep", at_ref: 0.15 },
      { name: "Bronchospasm", mech: "β2 cross-reactivity at higher doses — β1 selectivity is relative, not absolute, and is lost as the dose rises.", curve: "steep", at_ref: 0.1 },
      { name: "Masking of hypoglycaemia", mech: "Adrenergic warning symptoms (tremor, palpitations) are blunted; sweating is preserved. Matters in insulin-treated diabetes.", curve: "parallel", at_ref: 0.12 },
    ],
    monitoring: ["Heart rate and blood pressure before each uptitration; target resting rate 55–65 in heart failure", "Weight and symptoms during uptitration — a 2 kg gain means treat the congestion before going up", "Never stop abruptly: rebound tachycardia, hypertension and ischaemia"],
    interactions: [
      { with: "ccb", effect: "Safe with a dihydropyridine such as amlodipine; verapamil or diltiazem plus a β-blocker risks profound bradycardia and heart block.", sev: "info" },
      { with: "thiazide", effect: "Effective combination but metabolically unfavourable — more new-onset diabetes than other pairings.", sev: "warning" },
    ],
    renalAdj: "Half the dose is renally cleared, so reduce in severe impairment — but far less than with atenolol, which should simply be avoided at a low eGFR.",
    hepaticAdj: "Reduce in severe hepatic impairment; the renal half gives some protection.",
    pgx: "CYP2D6 poor metabolisers accumulate metoprolol (not bisoprolol) and get exaggerated bradycardia — the classic example in this class.",
    pearls: [
      "In heart failure, the first weeks feel worse before they feel better. Warn the patient, or they will stop.",
      "A β-blocker is not first-line for uncomplicated hypertension — unless there is angina, prior infarction, heart failure or atrial fibrillation.",
    ],
  },

  nsaid: {
    agent: "Ibuprofen (400 mg three times daily)",
    klassNote: "Diclofenac has the worst cardiovascular profile; naproxen the most neutral; celecoxib spares COX-1 in the stomach but not the kidney. No NSAID is renally safe when perfusion is prostaglandin-dependent.",
    routes: ["po"], doses: [200, 400, 600, 800], refDose: 400, refFreqH: 8, freqOptions: [6, 8, 12], maxDaily: 2400, unit: "µg/mL",
    F: 0.85, FText: "Over 80% bioavailable; food delays but does not reduce absorption.",
    tmaxH: 1.5,
    VdPerKg: 0.15, pb: 0.99,
    distText: "Very small volume of distribution and 99% albumin binding — but acidic NSAIDs concentrate in inflamed tissue and in the renal medulla, which is why renal effects appear at ordinary analgesic doses.",
    fe: 0.01, enzymes: "CYP2C9 (major), CYP2C8",
    metabText: "Oxidised and glucuronidated in the liver; essentially nothing leaves unchanged. CYP2C9 poor metabolisers have higher exposure and more gastrointestinal bleeding.",
    t12H: 2.1, excrText: "Metabolites are excreted renally. The short half-life means the harm is intermittent and reversible — stopping the drug restores renal prostaglandin synthesis within a day.",
    target: "COX-1 and COX-2 (prostaglandin G/H synthase) — in the kidney, the source of PGE₂ and PGI₂",
    ke0H: 1.5, hill: 1.3, fracAtRef: 0.65, advHill: 1.5, advFracAtRef: 0.45,
    onset: "Analgesia in 30–60 min; the renal effect is present from the first dose in a susceptible patient.",
    duration: "6–8 h.",
    pdText: "This is the harm scenario in the model. In a healthy, euvolaemic person, renal prostaglandins contribute little and an NSAID does almost nothing to the kidney. In a patient whose afferent arteriole is being held open by PGE₂ and PGI₂ — volume depletion, heart failure, cirrhosis, CKD, high angiotensin II or high sympathetic tone — blocking COX removes that dilation, afferent resistance rises, glomerular pressure and GFR fall, and sodium is retained. Add a RAAS blocker (no efferent tone) and a diuretic (no volume) and you have the triple whammy.",
    chain: [
      { step: "COX-1 and COX-2 inhibited", where: "Renal medulla, macula densa, gastric mucosa, platelets", detail: "Arachidonic acid is no longer converted to PGG₂/PGH₂." },
      { step: "Renal PGE₂ and PGI₂ fall", where: "Afferent arteriole", detail: "The vasodilator brake that defends renal blood flow when angiotensin II and noradrenaline are high is removed.", organ: "kidney" },
      { step: "Afferent arteriole constricts", where: "Glomerulus", detail: "Renal blood flow and glomerular pressure fall — the greater the prostaglandin dependence, the larger the fall." },
      { step: "GFR falls, sodium and water are retained", where: "Whole kidney", detail: "Blood pressure rises 3–5 mmHg, oedema worsens, and antihypertensives appear to stop working." },
      { step: "Gastric mucosal protection lost", where: "Stomach", detail: "COX-1 inhibition removes the mucus and bicarbonate layer: ulcer and bleeding risk, multiplied by steroids and anticoagulants.", organ: "stomach" },
      { step: "Renin release suppressed", where: "Juxtaglomerular apparatus", detail: "Prostaglandin-dependent renin secretion falls, which adds hyperkalaemia to the picture — type 4 renal tubular acidosis." },
    ],
    adrs: [
      { name: "Acute kidney injury", mech: "Loss of afferent prostaglandin dilation in a perfusion-dependent kidney; the risk is multiplied several-fold by a RAAS blocker plus a diuretic.", curve: "steep", at_ref: 0.45,
        worseIf: (p) => p.eGFR < 60 ? { f: 1.8, why: "existing CKD — the kidney is already prostaglandin-dependent" } : null },
      { name: "Gastrointestinal ulceration and bleeding", mech: "COX-1 inhibition in the gastric mucosa plus direct topical injury; add a proton-pump inhibitor if the drug is unavoidable.", curve: "steep", at_ref: 0.35 },
      { name: "Fluid retention, oedema and worsening heart failure", mech: "Sodium retention in the thick ascending limb and collecting duct.", curve: "parallel", at_ref: 0.3 },
      { name: "Rise in blood pressure", mech: "Sodium retention plus loss of vasodilator prostaglandins; typically 3–5 mmHg, more in treated hypertension.", curve: "parallel", at_ref: 0.3 },
      { name: "Hyperkalaemia", mech: "Hyporeninaemic hypoaldosteronism.", curve: "parallel", at_ref: 0.2 },
    ],
    monitoring: ["Creatinine and potassium within 5–7 days in anyone with CKD, heart failure, cirrhosis or on RAAS blockade", "Blood pressure, weight and oedema", "Use the lowest dose for the shortest time; paracetamol or topical NSAID first"],
    interactions: [
      { with: "acei", effect: "Triple whammy with a diuretic: afferent constriction, no efferent tone, no volume. The commonest avoidable cause of community-acquired AKI.", sev: "danger" },
      { with: "arb", effect: "Same triple-whammy risk.", sev: "danger" },
      { with: "loop", effect: "Competes for OAT secretion and removes the prostaglandin component: true diuretic resistance.", sev: "danger" },
      { with: "thiazide", effect: "Blunts the antihypertensive effect and adds sodium retention.", sev: "warning" },
    ],
    renalAdj: "Avoid in CKD, and absolutely in CKD plus RAAS blockade plus a diuretic. If unavoidable, use the smallest dose for a few days with a creatinine check.",
    hepaticAdj: "Avoid in cirrhosis: prostaglandin-dependent renal perfusion makes hepatorenal syndrome much more likely.",
    pgx: "CYP2C9 poor metabolisers have higher ibuprofen exposure and more gastrointestinal bleeding.",
    pearls: [
      "Ask every CKD patient about over-the-counter painkillers and traditional remedies by name — most will not volunteer them.",
      "Topical NSAIDs give about 5% of the systemic exposure and are a genuine alternative for joint pain.",
    ],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// PK engine
// ─────────────────────────────────────────────────────────────────────────────
export interface Regimen { dose: number; freqH: number; route: RouteKey; on: boolean }

export const defaultRegimen = (k: DrugKey): Regimen => ({ dose: PK[k].refDose, freqH: PK[k].refFreqH, route: "po", on: false });

export interface PKParams {
  Vd: number; CL: number; CLr: number; CLnr: number; ke: number; ka: number; t12: number;
  F: number; tssH: number; fu: number; delivery: number;
  mods: { label: string; factor: number; what: string }[];
}

/** Patient-specific PK parameters for one drug. */
export function pkParams(key: DrugKey, pt: PKPatient, route: RouteKey = "po"): PKParams {
  const p = PK[key];
  const mods: { label: string; factor: number; what: string }[] = [];

  // Volume of distribution scales with body size (and with ECF for the polar drugs)
  const Vd = p.VdPerKg * pt.weight;

  // Reference clearance from the quoted half-life in a reference adult
  const VdRef = p.VdPerKg * REF_PT.weight;
  const CLref = (0.693 * VdRef) / p.t12H; // L/h

  // Renal path scales with this patient's eGFR; non-renal path with liver function and age
  const renalRatio = clamp(pt.eGFR / REF_PT.eGFR, 0.05, 1.4);
  const hepFactor = clamp(1 - 0.55 * pt.liver, 0.3, 1) * clamp(1 - 0.006 * Math.max(0, pt.age - 40), 0.65, 1);
  const CLr = CLref * p.fe * renalRatio;
  const CLnr = CLref * (1 - p.fe) * hepFactor;
  const CL = Math.max(0.02, CLr + CLnr);

  if (pt.eGFR < 85 && p.fe > 0.15) mods.push({ label: `eGFR ${pt.eGFR.toFixed(0)}`, factor: renalRatio, what: `renal clearance (${(p.fe * 100).toFixed(0)}% of total) scaled by filtration` });
  if (pt.liver > 0.05 && p.fe < 0.9) mods.push({ label: `liver ${(pt.liver * 100).toFixed(0)}%`, factor: clamp(1 - 0.55 * pt.liver, 0.3, 1), what: "hepatic clearance reduced" });
  if (pt.age > 55) mods.push({ label: `age ${pt.age.toFixed(0)}`, factor: clamp(1 - 0.006 * (pt.age - 40), 0.65, 1), what: "age-related fall in metabolic clearance" });
  if (Math.abs(pt.weight - REF_PT.weight) > 6) mods.push({ label: `${pt.weight.toFixed(0)} kg`, factor: pt.weight / REF_PT.weight, what: "volume of distribution scales with body size" });

  // Bioavailability: gut congestion (decompensated HF) mainly hurts furosemide
  let F = route === "iv" ? 1 : p.F;
  if (route === "po" && pt.congest > 0 && key === "loop") {
    const f = clamp(1 - 0.45 * pt.congest, 0.4, 1);
    F *= f; mods.push({ label: "gut oedema", factor: f, what: "congested bowel wall slows and reduces absorption" });
  }
  if (route === "iv") mods.push({ label: "IV route", factor: 1 / Math.max(0.05, p.F), what: "no first-pass loss: same mg, higher exposure" });

  // Free fraction rises when albumin falls (matters for the 99%-bound drugs)
  const fu0 = 1 - p.pb;
  const fu = clamp(fu0 * (1 + (REF_PT.albumin - pt.albumin) / REF_PT.albumin * p.pb * 2.2), fu0, Math.min(1, fu0 * 4));
  if (p.pb > 0.9 && pt.albumin < 35) mods.push({ label: `albumin ${pt.albumin.toFixed(0)} g/L`, factor: fu / fu0, what: "free (active) fraction rises as binding sites are lost" });

  // Luminal drugs must be secreted into the tubule to work
  let delivery = 1;
  if (p.luminal) {
    delivery = clamp(0.25 + 0.75 * (pt.eGFR / REF_PT.eGFR), 0.12, 1.15);
    if (key === "loop") delivery *= clamp(0.55 + 0.45 * (pt.albumin / REF_PT.albumin), 0.5, 1.05);
    mods.push({ label: "luminal delivery", factor: delivery, what: "the drug works from inside the tubule; secretion falls with eGFR" + (key === "loop" ? " and with albumin" : "") });
  }

  const ka = Math.max(0.25, 2.2 / Math.max(0.3, p.tmaxH));
  const ke = CL / Vd;
  const t12 = 0.693 / ke;
  return { Vd, CL, CLr, CLnr, ke, ka, t12, F, tssH: 4.5 * t12, fu, delivery, mods };
}

/** mg/L → display units for this drug */
const toUnit = (key: DrugKey, mgPerL: number) => (PK[key].unit === "ng/mL" ? mgPerL * 1000 : mgPerL);

export interface PKPoint { t: number; C: number; Ce: number }

/** Plasma and effect-site concentration over a dosing schedule. */
export function concSeries(key: DrugKey, r: Regimen, pt: PKPatient, horizonH: number, stepH = 0.25): PKPoint[] {
  const pp = pkParams(key, pt, r.route);
  const { ka, ke, Vd, F } = pp;
  const ke0 = PK[key].ke0H || 0;
  const out: PKPoint[] = [];
  const nDoses = Math.floor(horizonH / r.freqH) + 1;
  let Ce = 0;
  for (let t = 0; t <= horizonH + 1e-9; t += stepH) {
    let c = 0;
    for (let i = 0; i < nDoses; i++) {
      const td = t - i * r.freqH;
      if (td < 0) break;
      if (r.route === "iv") c += (r.dose / Vd) * Math.exp(-ke * td);
      else if (Math.abs(ka - ke) < 1e-6) c += ((F * r.dose) / Vd) * ka * td * Math.exp(-ka * td);
      else c += ((F * r.dose) / Vd) * (ka / (ka - ke)) * (Math.exp(-ke * td) - Math.exp(-ka * td));
    }
    Ce = ke0 > 0 ? Ce + ke0 * (c - Ce) * stepH : c;
    out.push({ t, C: toUnit(key, Math.max(0, c)), Ce: toUnit(key, Math.max(0, Ce)) });
  }
  return out;
}

/** Average steady-state concentration (display units) — the exposure that drives the PD model. */
export function cavgSS(key: DrugKey, r: Regimen, pt: PKPatient): number {
  const pp = pkParams(key, pt, r.route);
  return toUnit(key, (pp.F * r.dose) / (pp.CL * r.freqH));
}

export interface PKSummary { cmax: number; cmin: number; cavg: number; tmaxH: number; t12: number; tssH: number; accum: number; fluct: number; auc24: number }

export function pkSummary(key: DrugKey, r: Regimen, pt: PKPatient): PKSummary {
  const pp = pkParams(key, pt, r.route);
  const ss = concSeries(key, r, pt, Math.max(pp.tssH * 1.3, r.freqH * 4) + r.freqH, Math.min(0.25, r.freqH / 40));
  const lastStart = ss[ss.length - 1].t - r.freqH;
  const win = ss.filter((p) => p.t >= lastStart);
  const cmax = Math.max(...win.map((p) => p.C));
  const cmin = Math.min(...win.map((p) => p.C));
  const tAt = win.find((p) => p.C === cmax)?.t ?? 0;
  const cavg = cavgSS(key, r, pt);
  const single = concSeries(key, { ...r, freqH: 1e6 }, pt, r.freqH, Math.min(0.25, r.freqH / 40));
  const cmax1 = Math.max(...single.map((p) => p.C));
  return { cmax, cmin, cavg, tmaxH: tAt - lastStart, t12: pp.t12, tssH: pp.tssH, accum: cmax / Math.max(1e-9, cmax1), fluct: (cmax - cmin) / Math.max(1e-9, cavg), auc24: (cavg * 24) };
}

// ─────────────────────────────────────────────────────────────────────────────
// PD engine — sigmoid Emax on the effect-site concentration
// ─────────────────────────────────────────────────────────────────────────────
const emax = (C: number, EC50: number, h: number) => {
  const c = Math.max(0, C);
  return Math.pow(c, h) / (Math.pow(EC50, h) + Math.pow(c, h));
};

/** Exposure (display units) that actually reaches the target in this patient. */
export function effectiveExposure(key: DrugKey, r: Regimen, pt: PKPatient): number {
  const pp = pkParams(key, pt, r.route);
  return cavgSS(key, r, pt) * pp.delivery * (PK[key].pb > 0.9 ? pp.fu / (1 - PK[key].pb) : 1);
}

/** EC50 in display units, back-calculated so the reference dose gives fracAtRef of Emax. */
export function ec50Of(key: DrugKey, adverse = false): number {
  const p = PK[key];
  const refR: Regimen = { dose: p.refDose, freqH: p.refFreqH, route: "po", on: true };
  const cRef = effectiveExposure(key, refR, REF_PT);
  const f = adverse ? p.advFracAtRef : p.fracAtRef;
  const h = adverse ? p.advHill : p.hill;
  return cRef * Math.pow((1 - f) / f, 1 / h);
}

export interface PDResult { frac: number; level: number; advFrac: number; advLevel: number; exposure: number; occupancy: number }

/** Effect of a regimen: fraction of Emax, and the level fed to the cardiorenal simulator
 *  (1.0 = the reference dose in a reference patient — what the simulator is calibrated to). */
export function pdOf(key: DrugKey, r: Regimen, pt: PKPatient): PDResult {
  const p = PK[key];
  if (!r.on || r.dose <= 0) return { frac: 0, level: 0, advFrac: 0, advLevel: 0, exposure: 0, occupancy: 0 };
  const C = effectiveExposure(key, r, pt);
  const frac = emax(C, ec50Of(key), p.hill);
  const advFrac = emax(C, ec50Of(key, true), p.advHill);
  return {
    frac, advFrac, exposure: C,
    level: clamp(frac / p.fracAtRef, 0, 1.6),
    advLevel: clamp(advFrac / p.advFracAtRef, 0, 4),
    occupancy: frac,
  };
}

/** Drug levels for the cardiorenal simulator, from the whole prescription. */
export function levelsOf(reg: Record<string, Regimen>, pt: PKPatient): Map<DrugKey, number> {
  const m = new Map<DrugKey, number>();
  (Object.keys(PK) as DrugKey[]).forEach((k) => {
    const r = reg[k]; if (!r?.on) return;
    const l = pdOf(k, r, pt).level;
    if (l > 0.001) m.set(k, l);
  });
  return m;
}

export interface DoseResponsePoint { dose: number; effect: number; adverse: number }

export function doseResponse(key: DrugKey, r: Regimen, pt: PKPatient, n = 36): DoseResponsePoint[] {
  const p = PK[key];
  const top = Math.max(p.doses[p.doses.length - 1], r.dose) * 1.6;
  const out: DoseResponsePoint[] = [];
  for (let i = 0; i <= n; i++) {
    const dose = (top * i) / n;
    const pd = pdOf(key, { ...r, dose, on: true }, pt);
    out.push({ dose, effect: pd.frac * 100, adverse: pd.advFrac * 100 });
  }
  return out;
}

export interface AdrRisk { name: string; mech: string; risk: number; why: string[] }

export function adrRisks(key: DrugKey, r: Regimen, pt: PKPatient, s?: SimState): AdrRisk[] {
  const p = PK[key];
  const pd = pdOf(key, r, pt);
  return p.adrs.map((a) => {
    const scale = a.curve === "steep" ? pd.advLevel : a.curve === "parallel" ? pd.level : Math.min(1, pd.level > 0 ? 0.85 + 0.15 * pd.level : 0);
    let risk = clamp(a.at_ref * scale, 0, 1);
    const why: string[] = [];
    const w = a.worseIf?.(pt, s);
    if (w) { risk = clamp(risk * w.f, 0, 1); why.push(w.why); }
    if (a.curve === "steep" && pd.advLevel > 1.2) why.push("rises faster than the benefit as the dose goes up");
    if (a.curve === "shallow") why.push("largely dose-independent — a class effect");
    return { name: a.name, mech: a.mech, risk, why };
  }).sort((x, y) => y.risk - x.risk);
}

/** How this patient's conditions change PK and PD for this drug. */
export function conditionNotes(key: DrugKey, pt: PKPatient, patient: Patient): { title: string; pk: string; pd: string }[] {
  const out: { title: string; pk: string; pd: string }[] = [];
  const p = PK[key];
  if (pt.eGFR < 60) out.push({
    title: `Chronic kidney disease (eGFR ${pt.eGFR.toFixed(0)})`,
    pk: p.fe > 0.3 ? `${(p.fe * 100).toFixed(0)}% of this drug is cleared unchanged by the kidney, so clearance falls roughly in proportion to eGFR and the half-life lengthens.` : "Elimination is mostly non-renal, so plasma levels change little — but that does not make the drug safe here.",
    pd: p.luminal ? "The drug acts from inside the tubule and has to be secreted there, so the SAME plasma level produces LESS effect: higher doses are needed, not lower ones." : key === "mra" || key === "acei" || key === "arb" ? "The potassium risk rises steeply because the distal nephron can no longer excrete a potassium load." : key === "sglt2" ? "Glycosuria fades below eGFR 45 because less glucose is filtered, but the cardiorenal benefit persists." : "Effect size is largely preserved.",
  });
  if (patient.volume < -8) out.push({
    title: `Volume depletion (${patient.volume}% ECF)`,
    pk: p.VdPerKg < 1 ? "A drug confined to extracellular water is distributed into a smaller space: concentrations run higher for the same dose." : "Little change in distribution for a lipophilic, widely distributed drug.",
    pd: key === "nsaid" || key === "acei" || key === "arb" ? "Renal perfusion is now prostaglandin- and angiotensin-dependent — this is the setting in which the drug precipitates AKI." : key === "loop" || key === "thiazide" ? "Further diuresis will cause pre-renal injury; hold the dose." : "Greater hypotensive response.",
  });
  if (patient.contractility < 0.8) out.push({
    title: "Heart failure with congestion",
    pk: key === "loop" ? "Gut wall oedema delays and reduces oral absorption — switch to intravenous dosing while the patient is wet, and expect roughly double the effect from the same number of milligrams." : "Reduced hepatic blood flow slows the clearance of high-extraction drugs; splanchnic congestion slows absorption generally.",
    pd: key === "bb" ? "Negative inotropy is dangerous until the patient is dry: start only when euvolaemic, at the lowest dose." : key === "loop" ? "Diuretic braking and distal tubular hypertrophy blunt each dose — the reason for sequential nephron blockade." : "Neurohormonal activation makes renal perfusion dependent on angiotensin II and prostaglandins.",
  });
  if (patient.ras >= 60) out.push({
    title: `Renal artery stenosis (${patient.ras}%)`,
    pk: "Unchanged — this is a pharmacodynamic trap, not a kinetic one.",
    pd: key === "acei" || key === "arb" ? "GFR behind the stenosis is held up entirely by angiotensin II-mediated efferent constriction. Removing it can collapse filtration: the classic post-ACE-inhibitor AKI." : "Perfusion pressure beyond the stenosis is already low; any further fall in systemic pressure reduces it.",
  });
  if (patient.diabetes > 0.3) out.push({
    title: "Diabetes with hyperfiltration",
    pk: "Little kinetic effect; gastroparesis can delay absorption in long-standing disease.",
    pd: key === "sglt2" ? "Maximum benefit: proximal SGLT2 is up-regulated, so blocking it restores tubuloglomerular feedback and reverses hyperfiltration." : key === "thiazide" ? "Watch glucose and potassium — hypokalaemia worsens glycaemic control." : key === "bb" ? "Warning symptoms of hypoglycaemia are masked." : "Albuminuria reduction is the outcome to follow.",
  });
  if (pt.liver > 0.2) out.push({
    title: "Hepatic impairment",
    pk: p.fe < 0.5 ? "This drug depends on the liver: clearance falls and exposure rises, so start at the lowest dose." : "Mostly renally cleared, so the kinetics are relatively protected.",
    pd: p.prodrug ? "A prodrug needs a working liver to be activated — the effect is BLUNTED, not exaggerated." : key === "nsaid" ? "Avoid: prostaglandin-dependent renal perfusion makes hepatorenal syndrome much more likely." : "Greater sensitivity to hypotension and electrolyte shifts.",
  });
  if (pt.albumin < 34 && p.pb > 0.9) out.push({
    title: `Hypoalbuminaemia (${pt.albumin.toFixed(0)} g/L)`,
    pk: `This drug is ${(p.pb * 100).toFixed(1)}% protein-bound, so the free, active fraction rises when albumin falls — the total level can look normal while the patient is over-exposed.`,
    pd: key === "loop" ? "Furosemide needs albumin to be carried to the proximal secretory site: nephrotic patients get less drug into the tubule despite high free levels." : "More free drug at the receptor for the same measured concentration.",
  });
  if (pt.age >= 70) out.push({
    title: `Older age (${pt.age.toFixed(0)} years)`,
    pk: "Lower lean mass and liver blood flow, and a lower eGFR for the same creatinine, all raise exposure. Serum creatinine alone will mislead you.",
    pd: key === "thiazide" ? "The highest-risk group for hyponatraemia — check sodium at two weeks." : key === "bb" ? "More conduction-system disease: start low." : "Baroreflex blunting means more postural hypotension at any given blood-pressure drop.",
  });
  return out;
}

export const routeLabel = (r: RouteKey) => (r === "iv" ? "Intravenous" : "Oral");
export const freqLabel = (h: number) => (h === 24 ? "once daily" : h === 12 ? "twice daily" : h === 8 ? "three times daily" : h === 6 ? "four times daily" : `every ${h} h`);
