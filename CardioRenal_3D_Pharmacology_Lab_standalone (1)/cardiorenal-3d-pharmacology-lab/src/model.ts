// ─────────────────────────────────────────────────────────────────────────────
// CardioRenal teaching model
// A reduced-order, steady-state cardiorenal model in the spirit of Guyton-type
// integrative models and nephron haemodynamic models (Hallow & Gebremichael
// 2017; Deen/Robertson/Brenner glomerular filtration). Parameters are
// calibrated for TEACHING: directions and approximate magnitudes match
// physiology and landmark trials, but this is not a clinical predictor.
// ─────────────────────────────────────────────────────────────────────────────

export type DrugKey =
  | "acei" | "arb" | "thiazide" | "loop" | "ccb" | "bb" | "mra" | "sglt2" | "nsaid";

export interface Patient {
  salt: number;          // g NaCl / day
  nephron: number;       // % of normal functioning nephron mass (current)
  diabetes: number;      // 0..1 severity of diabetic hyperfiltration state
  htn: number;           // 0..1 essential-hypertension drive (vascular tone, salt sensitivity)
  ras: number;           // % renal artery stenosis (bilateral / solitary-kidney equivalent)
  contractility: number; // LV contractility relative to normal (1 = normal)
  volume: number;        // % change in ECF from GI loss / intake (-25..+20)
  years: number;         // years the disease has been present (drives remodelling)
}

export interface SimState {
  MAP: number; SBP: number; DBP: number; HR: number; CO: number; TPR: number;
  Pren: number;
  renin: number; angII: number; at1: number; aldo: number; mr: number; sns: number;
  ecf: number;
  Ra: number; Re: number; rAff: number; rEff: number;
  PGC: number; NFP: number; RBF: number; RPF: number; GFR: number; eGFR: number; FF: number;
  sngfr: number; md: number;
  UACR: number; K: number; Na_excr_frac: number;
  LVMI: number; wall: number; EDV: number; ESV: number; EF: number; SV: number; EDP: number;
  glycosuria: number; // relative (0 = none, 1 = strong)
  segReabs: { pct: number; tal: number; dct: number; cd: number }; // % of filtered Na reabsorbed
  hyalinosis: number;
}

export const DRUGS: Record<DrugKey, {
  label: string; short: string; klass: string; target: string; site: string;
  scene: "glomerulus" | "nephron" | "heart"; effect: string; caution: string; examples: string;
}> = {
  acei: {
    label: "ACE inhibitor", short: "ACEi", klass: "RAAS blocker", examples: "enalapril, lisinopril, perindopril",
    target: "Angiotensin-converting enzyme (pulmonary & renal endothelium)",
    site: "Efferent arteriole (Ang II-dependent tone)", scene: "glomerulus",
    effect: "↓ Ang II → efferent dilation → ↓ glomerular capillary pressure → ↓ albuminuria; ↓ aldosterone; ↑ bradykinin.",
    caution: "Expected eGFR dip ≤30%; hyperkalaemia; cough/angioedema (bradykinin); AKI in bilateral RAS or volume depletion; contraindicated in pregnancy.",
  },
  arb: {
    label: "Angiotensin receptor blocker", short: "ARB", klass: "RAAS blocker", examples: "losartan, irbesartan, telmisartan",
    target: "AT1 receptor", site: "Efferent arteriole, vascular smooth muscle, adrenal zona glomerulosa", scene: "glomerulus",
    effect: "Blocks Ang II at AT1 → same renal haemodynamic effect as ACEi without bradykinin accumulation.",
    caution: "Do not combine with ACEi (dual blockade: hyperkalaemia/AKI without outcome benefit — ONTARGET, VA NEPHRON-D).",
  },
  thiazide: {
    label: "Thiazide / thiazide-like diuretic", short: "Thiazide", klass: "Diuretic", examples: "hydrochlorothiazide, chlorthalidone, indapamide",
    target: "NCC (Na⁺-Cl⁻ cotransporter, SLC12A3)", site: "Distal convoluted tubule", scene: "nephron",
    effect: "Natriuresis → ↓ ECF; later ↓ peripheral resistance. Raises renin (counter-regulation) → synergy with RAAS blockers.",
    caution: "Hypokalaemia, hyponatraemia, hyperuricaemia, hyperglycaemia; Ca²⁺ retention. Chlorthalidone still works at low eGFR (CLICK trial).",
  },
  loop: {
    label: "Loop diuretic", short: "Loop", klass: "Diuretic", examples: "furosemide, bumetanide, torasemide",
    target: "NKCC2 (SLC12A1)", site: "Thick ascending limb & macula densa", scene: "nephron",
    effect: "Powerful natriuresis, works at low GFR; blocking NKCC2 at macula densa blunts TGF and stimulates renin.",
    caution: "Volume depletion, hypokalaemia, ototoxicity; pre-renal AKI if over-diuresed.",
  },
  ccb: {
    label: "Dihydropyridine CCB", short: "CCB", klass: "Vasodilator", examples: "amlodipine, nifedipine",
    target: "L-type Ca²⁺ channel (Cav1.2) on vascular smooth muscle", site: "Resistance arterioles incl. afferent arteriole", scene: "glomerulus",
    effect: "↓ TPR → ↓ BP. Preferentially dilates the afferent arteriole → transmits more systemic pressure to the glomerulus.",
    caution: "Ankle oedema (pre-capillary dilation), reflex tachycardia; less antiproteinuric than RAAS blockade alone.",
  },
  bb: {
    label: "β1-blocker", short: "β-blocker", klass: "Sympatholytic", examples: "bisoprolol, metoprolol, carvedilol",
    target: "β1-adrenergic receptor", site: "SA/AV node, myocardium, juxtaglomerular granular cells", scene: "heart",
    effect: "↓ HR and contractility, ↓ renin release. Mortality benefit in HFrEF (long-term remodelling, not modelled acutely).",
    caution: "Bradycardia, AV block, fatigue; acute decompensation if started too high in HF.",
  },
  mra: {
    label: "Mineralocorticoid receptor antagonist", short: "MRA", klass: "Aldosterone blocker", examples: "spironolactone, eplerenone, finerenone",
    target: "Mineralocorticoid receptor", site: "Collecting duct principal cells; myocardium & renal fibroblasts", scene: "nephron",
    effect: "↓ ENaC-mediated Na reabsorption, K⁺ retention; anti-inflammatory/anti-fibrotic → ↓ albuminuria (FIDELIO/FIGARO).",
    caution: "Hyperkalaemia, especially with ACEi/ARB and low eGFR; gynaecomastia (spironolactone).",
  },
  sglt2: {
    label: "SGLT2 inhibitor", short: "SGLT2i", klass: "Gliflozin", examples: "dapagliflozin, empagliflozin, canagliflozin",
    target: "SGLT2 (SLC5A2)", site: "Early proximal tubule (S1–S2)", scene: "glomerulus",
    effect: "↑ NaCl delivery to macula densa → restores TGF → afferent constriction → ↓ PGC. Early eGFR dip then slower decline (DAPA-CKD, EMPA-KIDNEY, CREDENCE).",
    caution: "Genital mycotic infection, euglycaemic ketoacidosis (sick-day rules), volume depletion with loop diuretics.",
  },
  nsaid: {
    label: "NSAID (harm scenario)", short: "NSAID", klass: "COX inhibitor", examples: "ibuprofen, diclofenac, naproxen",
    target: "COX-1/COX-2 (renal prostaglandin synthesis)", site: "Afferent arteriole (PGE2/PGI2-dependent dilation)", scene: "glomerulus",
    effect: "When perfusion depends on prostaglandins (volume depletion, HF, CKD, high Ang II), loss of afferent dilation drops GFR. Na retention raises BP.",
    caution: "'Triple whammy' with ACEi/ARB + diuretic → AKI. Avoid in CKD and HF.",
  },
};

export const DRUG_ORDER: DrugKey[] = ["acei", "arb", "ccb", "thiazide", "loop", "mra", "sglt2", "bb", "nsaid"];

export const PRESETS: Record<string, { label: string; story: string; p: Patient }> = {
  healthy: {
    label: "Healthy adult (reference)",
    story: "Normal autoregulation: myogenic response and tubuloglomerular feedback hold glomerular pressure near 55 mmHg.",
    p: { salt: 5, nephron: 100, diabetes: 0, htn: 0, ras: 0, contractility: 1, volume: 0, years: 0 },
  },
  htn: {
    label: "Primary hypertension, 15 y untreated",
    story: "Salt-sensitive essential hypertension: raised vascular tone and a right-shifted pressure–natriuresis curve. Watch the LV hypertrophy and arteriolar hyalinosis.",
    p: { salt: 10, nephron: 88, diabetes: 0, htn: 0.75, ras: 0, contractility: 1, volume: 0, years: 15 },
  },
  dkd: {
    label: "Diabetic kidney disease + hypertension",
    story: "52-year-old woman, 12 y of type 2 diabetes and untreated hypertension. Proximal SGLT2 up-regulation lowers macula densa NaCl → afferent dilation → hyperfiltration and albuminuria.",
    p: { salt: 9, nephron: 45, diabetes: 0.85, htn: 0.5, ras: 0, contractility: 1, volume: 0, years: 12 },
  },
  apol1: {
    label: "Hypertensive CKD (APOL1 high-risk)",
    story: "Nephron loss with remnant-nephron hyperfiltration (Brenner hypothesis), impaired autoregulation and salt sensitivity — a common pattern of CKD in people of African ancestry.",
    p: { salt: 8, nephron: 40, diabetes: 0, htn: 0.65, ras: 0, contractility: 1, volume: 0, years: 15 },
  },
  ras: {
    label: "Renovascular hypertension (bilateral RAS 90%)",
    story: "90% bilateral renal artery stenosis: low renal perfusion pressure drives renin. GFR is held up by Ang II-mediated efferent constriction — try an ACE inhibitor.",
    p: { salt: 6, nephron: 85, diabetes: 0, htn: 0.15, ras: 90, contractility: 1, volume: 0, years: 4 },
  },
  hfref: {
    label: "HFrEF with CKD (cardiorenal type 2)",
    story: "Reduced contractility → low forward flow → neurohormonal activation (RAAS, SNS) → Na retention and renal vasoconstriction.",
    p: { salt: 7, nephron: 60, diabetes: 0.2, htn: 0.25, ras: 0, contractility: 0.45, volume: 8, years: 5 },
  },
  dehydration: {
    label: "Gastroenteritis in a patient with CKD",
    story: "Volume depletion (−20% ECF) on top of diabetic CKD. GFR now depends on prostaglandins and Ang II. Try ACEi + diuretic + NSAID to see the 'triple whammy'.",
    p: { salt: 5, nephron: 60, diabetes: 0.5, htn: 0.3, ras: 0, contractility: 1, volume: -20, years: 8 },
  },
};

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// Reference constants
const Pv = 4, PBS = 15, HCT = 0.42, PIa = 25;
const Ra0 = 1.0, Re0 = 1.2, Rv0 = 0.345, K_FLOW = 31.5;
const KF0 = 8.0;
const TPR0 = 93 / 5.25;

/** Either a plain set of drugs (full reference dose) or a map of drug → effect level
 *  (1.0 = the reference dose; 0.5 = half the effect; 1.3 = a supratherapeutic dose). */
export type DrugLevels = Set<DrugKey> | Map<DrugKey, number>;
export const levelOf = (drugs: DrugLevels, k: DrugKey): number =>
  drugs instanceof Set ? (drugs.has(k) ? 1 : 0) : (drugs.get(k) ?? 0);

export function simulate(pt: Patient, drugs: DrugLevels): SimState {
  const lv = (k: DrugKey) => levelOf(drugs, k);
  const d = (k: DrugKey) => lv(k) > 0;
  /** interpolate between no drug (1) and the full reference effect */
  const mx = (k: DrugKey, full: number) => 1 + lv(k) * (full - 1);
  const Nf = clamp(pt.nephron / 100, 0.08, 1.3);
  const loss = Math.max(0, 1 - Nf);
  const dm = pt.diabetes, htn = pt.htn;
  const hyal = clamp(htn * Math.min(1, pt.years / 15) * 0.8 + loss * 0.5 + dm * 0.2, 0, 1);
  const stenosisDrop = pt.ras > 40 ? Math.pow((pt.ras - 40) / 60, 1.5) * 0.65 : 0;
  const mapRef = 93 * (1 + 0.2 * htn);

  let MAP = 93, K = 4.2, at1 = 1, mr = 1, sns = 1, md = 1, GFR = 120, ecf = 1;
  let renin = 1, angII = 1, aldo = 1, HR = 70, CO = 5.25, TPR = TPR0;
  let Ra = Ra0, Re = Re0, PGC = 55, RBF = 1100, RPF = 638, FF = 0.19, NFP = 15, Pren = 93;
  let EDV = 120, EF = 0.62, SV = 74;
  const thzEff = () => clamp((GFR * 0.88) / 40, 0.45, 1);

  for (let it = 0; it < 160; it++) {
    Pren = MAP * (1 - stenosisDrop);

    // ── Neurohormones ──
    const mdSensed = md * mx("loop", 0.85);
    let r = Math.pow(clamp(Pren / mapRef, 0.4, 2), -3.5) * Math.pow(clamp(mdSensed, 0.3, 2), -1.3) * sns
      * Math.pow(clamp(ecf, 0.7, 1.3), -4);
    r *= mx("bb", 0.6);
    r *= Math.pow(clamp(at1, 0.1, 3), -0.35); // short-loop feedback (lost on RAAS block → reactive rise)
    r *= 1 - 0.25 * dm; // hyporeninaemia tendency in diabetes
    renin = 0.8 * renin + 0.2 * clamp(r, 0.05, 25);
    angII = renin * mx("acei", 0.35);
    at1 = angII * mx("arb", 0.25);
    aldo = Math.pow(at1, 0.7) * Math.pow(K / 4.2, 3);
    mr = aldo * mx("mra", 0.35);

    // ── Sodium / volume balance (steady-state ECF) ──
    const saltSens = 0.25 + 0.9 * htn + 1.4 * loss + 0.4 * dm;
    let v = 1 + pt.volume / 100;
    v += (pt.salt - 5) * 0.0045 * saltSens * (0.6 + 0.4 * clamp(mr, 0.3, 3));
    v += 0.035 * (clamp(mr, 0.2, 4) - 1) + 0.03 * (clamp(at1, 0.1, 4) - 1);
    v += 0.06 * (1 - pt.contractility) ; // HF retention beyond RAAS
    v -= lv("thiazide") * 0.05 * thzEff();
    v -= lv("loop") * 0.05;
    v -= lv("sglt2") * 0.014;
    v += lv("nsaid") * 0.022;
    ecf = 0.85 * ecf + 0.15 * clamp(v, 0.72, 1.3);

    // ── Sympathetic tone with baroreflex ──
    const s = (1 + 0.25 * htn + 0.5 * loss) * clamp(Math.pow(mapRef / MAP, 1.0), 0.6, 2.8) * Math.pow(clamp(ecf, 0.7, 1.3), -0.6);
    sns = 0.85 * sns + 0.15 * s;

    // ── Heart ──
    HR = 70 * Math.pow(sns, 0.45) * mx("bb", 0.84) * mx("ccb", 1.03);
    const cEff = pt.contractility * Math.pow(sns, 0.25) * mx("bb", 0.96);
    EDV = 120 * Math.pow(ecf, 1.6) / Math.pow(pt.contractility, 0.55);
    EF = clamp(0.62 * Math.pow(cEff, 0.85) * (MAP > 110 ? Math.pow(110 / MAP, 0.3) : 1), 0.12, 0.78);
    SV = EDV * EF;
    CO = HR * SV / 1000;

    // ── Vascular resistance ──
    TPR = TPR0 * (1 + 0.5 * htn) * (0.68 + 0.32 * clamp(at1, 0.1, 5)) * Math.pow(sns, 0.35)
      * mx("ccb", 0.81) * mx("thiazide", 1 - 0.1 * thzEff()) * mx("bb", 1.05) * mx("nsaid", 1.03)
      * (1 + 0.12 * loss) * (1 + 0.05 * hyal);
    const MAPnew = CO * TPR;
    MAP = 0.8 * MAP + 0.2 * MAPnew;

    // ── Renal haemodynamics ──
    const myoGain = 0.9 * (1 - 0.65 * hyal);
    const tgfGain = 1.1 * (1 - 0.5 * hyal);
    // prostaglandin dependence of afferent dilation (volume depletion, HF, CKD, high Ang II / SNS)
    const pgDep = clamp(0.6 * (at1 - 1) + (sns - 1) + 4 * (1 - ecf) + 0.8 * loss + 1.5 * (1 - pt.contractility), 0, 3);
    const pgOff = 1 / (1 + 0.12 * pgDep);        // prostaglandins intact
    const pgBlocked = 1 + 0.05 + 0.5 * pgDep;     // COX fully inhibited
    Ra = Ra0 * Math.pow(Pren / 93, myoGain) * Math.pow(clamp(md, 0.3, 3), tgfGain)
      * (1 + 0.6 * hyal) * (1 - 0.28 * dm) * (1 - 0.35 * loss)
      * mx("ccb", 0.86) * Math.pow(sns, 0.5) * mx("loop", 1.06)
      * (pgOff + clamp(lv("nsaid"), 0, 1.4) * (pgBlocked - pgOff));
    Re = Re0 * (0.55 + 0.45 * clamp(at1, 0.05, 6)) * Math.pow(sns, 0.1);
    const Rv = Rv0;
    const Rtot = Ra + Re + Rv;
    RBF = K_FLOW * (Pren - Pv) / Rtot * (0.4 + 0.6 * Nf);
    PGC = Pv + (Pren - Pv) * (Re + Rv) / Rtot;
    RPF = RBF * (1 - HCT);
    const Kf = KF0 * Nf * (1 + 0.55 * loss) * (1 - 0.25 * hyal * loss);
    // inner solve for filtration equilibrium-limited GFR
    let ff = FF;
    let g = GFR;
    for (let j = 0; j < 12; j++) {
      const piAvg = PIa * (1 + 1 / (1 - clamp(ff, 0, 0.6))) / 2;
      NFP = Math.max(0, PGC - PBS - piAvg);
      g = Kf * NFP;
      ff = 0.5 * ff + 0.5 * clamp(g / Math.max(RPF, 1), 0, 0.55);
    }
    FF = ff;
    GFR = 0.7 * GFR + 0.3 * g;

    // ── Macula densa signal (per-nephron NaCl delivery) ──
    const sn = GFR / (120 * Nf);
    let distal = 1 - 0.22 * dm;
    distal *= 1 + lv("sglt2") * (0.07 + 0.12 * dm);
    distal *= 1 + 0.03 * Math.min(1, lv("acei") + lv("arb")); // less Ang II-driven proximal reabsorption
    distal *= 1 + 0.25 * (pt.volume < 0 ? pt.volume / 100 : 0);
    md = 0.7 * md + 0.3 * clamp(sn * distal, 0.2, 3);

    // ── Potassium ──
    const eg = GFR * 0.88;
    let k = 4.2 + 0.85 * (1 - clamp(mr, 0.1, 3)) * (1 + Math.max(0, (60 - eg) / 40)) + 1.2 * Math.pow(Math.max(0, (60 - eg) / 60), 1.3);
    k -= lv("thiazide") * 0.35 * thzEff();
    k -= lv("loop") * 0.3;
    k -= lv("sglt2") * 0.05;
    k += lv("nsaid") * 0.15;
    k += lv("bb") * 0.05;
    K = 0.8 * K + 0.2 * clamp(k, 2.6, 7.5);
  }

  const eGFR = GFR * 0.88;
  // Albuminuria: glomerular pressure + barrier injury
  let UACR = 8 * Math.exp(0.13 * (PGC - 55))
    * (1 + 25 * dm * Math.min(1, pt.years / 8))
    * (1 + 2.5 * htn * Math.min(1, pt.years / 15))
    * (1 + 2.2 * loss);
  UACR *= mx("mra", 0.72);
  UACR *= mx("sglt2", 0.92);
  if (pt.contractility < 0.7) UACR *= 1.4;
  UACR = clamp(UACR, 2, 5000);

  // Heart structure
  const PP = 40 + 0.45 * Math.max(0, MAP - 93) + 18 * htn * Math.min(1, pt.years / 20) + 6 * dm;
  const SBP = MAP + (2 / 3) * PP;
  const DBP = MAP - PP / 3;
  const chronic = Math.min(1, pt.years / 10);
  const LVMI = 78 + 1.1 * Math.max(0, SBP - 120) * chronic + 20 * clamp(at1 - 1, 0, 3) * chronic
    + (pt.contractility < 0.8 ? 40 * (1 - pt.contractility) : 0) + 10 * loss;
  const wall = clamp(8.5 + (LVMI - 78) * 0.045 - (pt.contractility < 0.7 ? 1.2 : 0), 6.5, 17);
  const ESV = EDV * (1 - EF);
  const EDP = clamp(8 + 0.08 * Math.max(0, LVMI - 95) + 25 * Math.max(0, ecf - 1) + 8 * Math.max(0, 1 - pt.contractility), 3, 32);

  const gly = clamp((dm > 0 ? 0.25 * dm : 0) + 0.75 * Math.min(1, lv("sglt2")), 0, 1);

  // Segmental Na reabsorption (% of filtered load)
  let tal = 25 * mx("loop", 0.35);
  let dct = 6 * mx("thiazide", 0.4 * thzEff() + (1 - thzEff()) * 0.9) * mx("loop", 1.25);
  let pct = 65 * (1 + 0.04 * dm) * mx("sglt2", 0.95) * (1 + 0.03 * (clamp(at1, 0.2, 3) - 1));
  let cd = 2.5 * clamp(mr, 0.3, 2.5) / 1;
  const total = pct + tal + dct + cd;
  const excr = Math.max(0.3, 100 - total);

  return {
    MAP, SBP, DBP, HR, CO, TPR, Pren, renin, angII, at1, aldo, mr, sns, ecf,
    Ra, Re, rAff: Math.pow(Ra0 / Ra, 0.25), rEff: Math.pow(Re0 / Re, 0.25),
    PGC, NFP, RBF, RPF, GFR, eGFR, FF, sngfr: GFR / (120 * Nf), md, UACR, K, Na_excr_frac: excr,
    LVMI, wall, EDV, ESV, EF, SV, EDP, glycosuria: gly,
    segReabs: { pct, tal, dct, cd }, hyalinosis: hyal,
  };
}

// Long-term trajectory: nephron loss driven by glomerular hypertension,
// albuminuria, diabetes and ageing (hyperfiltration-injury hypothesis).
export function trajectory(pt: Patient, drugs: DrugLevels, years = 10) {
  const out: { t: number; eGFR: number; SBP: number; UACR: number; nephron: number; years: number }[] = [];
  let neph = pt.nephron;
  let yrs = pt.years;
  for (let i = 0; i <= years * 4; i++) {
    const t = i / 4;
    const s = simulate({ ...pt, nephron: neph, years: yrs }, drugs);
    out.push({ t, eGFR: s.eGFR, SBP: s.SBP, UACR: s.UACR, nephron: neph, years: yrs });
    const glomHTN = Math.max(0, (s.PGC - 54) / 10);
    const metabolic = pt.diabetes * (1 - 0.5 * Math.min(1, levelOf(drugs, "sglt2"))) * (1 - 0.2 * Math.min(1, levelOf(drugs, "mra")));
    const rate = 0.5 + 6 * Math.pow(glomHTN, 1.4) + 1.0 * Math.max(0, Math.log10(s.UACR / 15)) + 1.8 * metabolic
      + (s.SBP > 140 ? (s.SBP - 140) * 0.03 : 0);
    neph = Math.max(5, neph * (1 - rate / 100 / 4));
    yrs += 0.25;
  }
  return out;
}

export interface Alert { level: "danger" | "warning" | "info"; text: string }

export function safetyAlerts(base: SimState, tx: SimState, drugs: DrugLevels, pt: Patient): Alert[] {
  const a: Alert[] = [];
  const has = (k: DrugKey) => levelOf(drugs, k) > 0.05;
  const raas = has("acei") || has("arb");
  const diur = has("thiazide") || has("loop");
  if (raas && diur && has("nsaid"))
    a.push({ level: "danger", text: "Triple whammy: RAAS blocker + diuretic + NSAID removes efferent tone, volume and afferent prostaglandin dilation at once." });
  if (has("acei") && has("arb"))
    a.push({ level: "danger", text: "Dual RAAS blockade (ACEi + ARB): more hyperkalaemia and AKI without cardiorenal benefit." });
  const drop = (base.eGFR - tx.eGFR) / base.eGFR;
  if (drop > 0.3) a.push({ level: "danger", text: `eGFR falls ${(drop * 100).toFixed(0)}% vs untreated (>30%): investigate — volume depletion, renal artery stenosis or nephrotoxin.` });
  else if (drop > 0.05 && (raas || has("sglt2")))
    a.push({ level: "info", text: `eGFR dips ${(drop * 100).toFixed(0)}%: an expected haemodynamic dip from lower glomerular pressure (continue if <30%).` });
  if (tx.K >= 6) a.push({ level: "danger", text: `Severe hyperkalaemia (K⁺ ${tx.K.toFixed(1)} mmol/L).` });
  else if (tx.K >= 5.5) a.push({ level: "warning", text: `Hyperkalaemia (K⁺ ${tx.K.toFixed(1)} mmol/L) — review MRA/RAAS dose, diet, potassium binder.` });
  if (tx.K < 3.5) a.push({ level: "warning", text: `Hypokalaemia (K⁺ ${tx.K.toFixed(1)} mmol/L) — consider adding a RAAS blocker or K⁺-sparing agent.` });
  if (has("thiazide") && tx.eGFR < 30)
    a.push({ level: "info", text: "eGFR <30: classic thiazides lose potency; chlorthalidone or a loop diuretic is preferred." });
  if (pt.ras >= 70 && raas)
    a.push({ level: "warning", text: "Bilateral/solitary renal artery stenosis: GFR depends on Ang II-mediated efferent tone — RAAS block can precipitate AKI." });
  if (tx.SBP < 100) a.push({ level: "warning", text: `Hypotension (SBP ${tx.SBP.toFixed(0)} mmHg).` });
  if (has("loop") && has("sglt2") && pt.volume < 0)
    a.push({ level: "warning", text: "Loop diuretic + SGLT2i during volume depletion: hold (sick-day rules)." });
  if (has("bb") && tx.HR < 52) a.push({ level: "warning", text: `Bradycardia (HR ${tx.HR.toFixed(0)}).` });
  return a;
}

export interface CascadeStep { label: string; base: number; tx: number; unit: string; dp: number; note: string }

export function cascade(base: SimState, tx: SimState): CascadeStep[] {
  return [
    { label: "Plasma renin activity", base: base.renin, tx: tx.renin, unit: "× normal", dp: 2, note: "JG cells: baroreceptor, macula densa, β1 input" },
    { label: "Angiotensin II", base: base.angII, tx: tx.angII, unit: "× normal", dp: 2, note: "ACE converts Ang I → Ang II" },
    { label: "AT1 receptor activation", base: base.at1, tx: tx.at1, unit: "× normal", dp: 2, note: "Efferent tone, aldosterone, vasoconstriction" },
    { label: "Aldosterone / MR activity", base: base.mr, tx: tx.mr, unit: "× normal", dp: 2, note: "ENaC, ROMK — Na retention, K excretion" },
    { label: "ECF volume", base: base.ecf * 100, tx: tx.ecf * 100, unit: "% normal", dp: 0, note: "Pressure–natriuresis set-point" },
    { label: "Sympathetic tone", base: base.sns, tx: tx.sns, unit: "× normal", dp: 2, note: "Baroreflex & renal afferents" },
    { label: "Mean arterial pressure", base: base.MAP, tx: tx.MAP, unit: "mmHg", dp: 0, note: "CO × TPR" },
    { label: "Afferent arteriole radius", base: base.rAff * 100, tx: tx.rAff * 100, unit: "% normal", dp: 0, note: "Myogenic + TGF + PG + CCB" },
    { label: "Efferent arteriole radius", base: base.rEff * 100, tx: tx.rEff * 100, unit: "% normal", dp: 0, note: "Ang II-dependent" },
    { label: "Glomerular capillary pressure", base: base.PGC, tx: tx.PGC, unit: "mmHg", dp: 1, note: "Driver of hyperfiltration injury" },
    { label: "Single-nephron GFR", base: base.sngfr * 100, tx: tx.sngfr * 100, unit: "% normal", dp: 0, note: "Remnant nephron workload" },
    { label: "eGFR", base: base.eGFR, tx: tx.eGFR, unit: "mL/min/1.73m²", dp: 0, note: "Whole-kidney filtration" },
    { label: "Albuminuria (UACR)", base: base.UACR, tx: tx.UACR, unit: "mg/g", dp: 0, note: "Glomerular barrier stress" },
    { label: "Serum K⁺", base: base.K, tx: tx.K, unit: "mmol/L", dp: 1, note: "Aldosterone, GFR, distal flow" },
  ];
}

// ── Acute clinical events (scenario layer) ──
export type CardiacEvent = "none" | "angina" | "nstemi" | "stemi";
export type StrokeEvent = "none" | "ich" | "lacunar" | "mca" | "aca" | "pca";
export interface ClinicalEvent {
  cardiac: CardiacEvent;
  artery: "lad" | "lcx" | "rca";
  stenosis: number;      // % luminal narrowing of the culprit lesion
  lesionSite: number;    // 0 proximal → 1 distal
  stroke: StrokeEvent;
  strokeSite: "putamen" | "thalamus" | "pons" | "cerebellum" | "capsule";
  side: "L" | "R";       // patient's side of the lesion
  volume: number;        // haematoma volume, mL
}
export const NO_EVENT: ClinicalEvent = { cardiac: "none", artery: "lad", stenosis: 0, lesionSite: 0.2, stroke: "none", strokeSite: "putamen", side: "L", volume: 25 };

/** Fraction of LV myocardium supplied by each artery (right-dominant circulation). */
export const TERRITORY_FRACTION = { lad: 0.45, lcx: 0.25, rca: 0.3 };

/** Applies the acute event to the patient's physiology (regional LV dysfunction, sympathetic surge). */
export function applyEvent(pt: Patient, ev: ClinicalEvent | undefined): Patient {
  if (!ev) return pt;
  let p = { ...pt };
  if (ev.cardiac === "stemi" || ev.cardiac === "nstemi") {
    const prox = 1 - 0.6 * clamp(ev.lesionSite, 0, 1);
    const frac = TERRITORY_FRACTION[ev.artery] * prox;
    const sev = ev.cardiac === "stemi" ? 0.85 : 0.35;
    p.contractility = p.contractility * (1 - frac * sev * 1.2);
  }
  if (ev.stroke === "ich" || ev.stroke === "mca") p.htn = clamp(p.htn + 0.2, 0, 1); // acute hypertensive response
  return p;
}
