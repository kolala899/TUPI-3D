// Gross-morphology engine: turns a finding on an organ into a real deformation of that organ's mesh,
// plus the gross-pathology description a pathologist would give for the same specimen.
//
// Everything here works in the body pack's own coordinates (centimetres; +y superior, +z anterior).
// Deformations are written as a small set of primitive operations applied to the undeformed vertex
// array, so they compose (an atrophic kidney that is also scarred, a hypertrophied ventricle that is
// also infarcted) and are reversible — the base positions are never overwritten.

import type { BodyFinding, LesionSite } from "./atlasCatalog";
import { baseId } from "./atlasCatalog";

export interface PartBox { c: [number, number, number]; lo: number[]; hi: number[]; r: number }

export type Op =
  | { k: "scale"; f: [number, number, number] }                                   // anisotropic growth about the centroid
  | { k: "round"; amt: number }                                                   // pull the surface toward a sphere (globular remodelling)
  | { k: "grow"; dir: [number, number, number]; amt: number }                     // asymmetric growth in one direction
  | { k: "nodular"; amp: number; freq: number }                                   // granular / nodular surface
  | { k: "bulge"; at: [number, number, number]; sigma: number; amp: number }      // focal expansile lesion
  | { k: "crater"; at: [number, number, number]; sigma: number; amp: number }     // punched-out defect with a rolled rim
  | { k: "thin"; at: [number, number, number]; sigma: number; amp: number; aneurysm?: number } // regional wall thinning
  | { k: "pinch"; at: [number, number, number]; sigma: number; amt: number }      // concentric luminal narrowing
  | { k: "wave"; amp: number; k0: number }                                        // tortuosity / unfolding of a long vessel
  | { k: "flatten"; axis: 0 | 1 | 2; amt: number }                                // collapse in one axis (slit-like vessel, compressed lobe)
  | { k: "compress"; dir: [number, number, number]; amt: number };                // push tissue away from a space-occupying fluid layer

export interface Morph {
  /** Pathologist's name for the gross appearance. */
  title: string;
  /** What the specimen looks and feels like, and the measurable change the deformation encodes. */
  gross: string;
  ops: Op[];
}

const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Gross morphology for one finding on one organ. `s` is the clamped severity (0.15–1).
 * Returns null when the condition has no gross counterpart at this scale (an electrolyte disturbance,
 * a retinal change, a marrow change) — the UI then says so rather than inventing a shape change.
 */
export function morphFor(organ: string, f: BodyFinding, box: PartBox): Morph | null {
  const b = baseId(organ);
  const s = cl(f.severity, 0.15, 1);
  const lab = (f.label ?? "").toLowerCase();
  const c = box.c;
  // focal lesions sit at different depths: an ulcer is on the surface, a tumour or haematoma is in the substance
  const depth = f.type === "ulcer" || f.type === "fracture" ? 0.95 : f.type === "infarct" ? 0.82 : f.type === "effusion" ? 0.8 : 0.5;
  const at = siteAnchor(box, f.site ?? (f.type === "effusion" ? "lower" : f.type === "ulcer" ? "lower" : undefined), depth);
  const ext = [box.hi[0] - box.lo[0], box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]];
  const R = box.r;

  // ── heart ──────────────────────────────────────────────────────────────────
  if (b === "heart_LV" || b === "heart_RV") {
    if (f.type === "enlargement" && /lvh|hypertroph/.test(lab)) return {
      title: "Concentric left ventricular hypertrophy",
      gross: `Myocardium uniformly thickened (wall grows by ~${pct(0.3 * s)}), cavity small and slit-like, papillary muscles and trabeculae coarse. The heart is heavy and firm; the short axis thickens far more than the long axis, so the ventricle keeps its conical shape.`,
      ops: [{ k: "scale", f: [1 + 0.3 * s, 1 + 0.06 * s, 1 + 0.3 * s] }],
    };
    if (f.type === "enlargement") return {
      title: "Eccentric hypertrophy / dilated ventricle",
      gross: `Globular, flabby ventricle: the cavity dilates (~${pct(0.25 * s)} in every axis), the apex rounds off and the wall is thin for the chamber size. On section the cavity dominates; the papillary muscles are flattened against the wall.`,
      ops: [{ k: "scale", f: [1 + 0.22 * s, 1 + 0.16 * s, 1 + 0.22 * s] }, { k: "round", amt: 0.45 * s }],
    };
    if (f.type === "infarct") return {
      title: s > 0.7 ? "Transmural infarct with aneurysmal bulge" : "Regional infarct — thinned, akinetic wall",
      gross: s > 0.7
        ? `Full-thickness necrosis of the territory: the wall there thins to a fraction of normal, loses trabeculation and bulges outward in systole as a true aneurysm. The border zone is hyperaemic; mural thrombus may line the cavity side.`
        : `Subendocardial / partial-thickness necrosis: the affected wall is thinned and dull, moves less than the rest, and the endocardial surface is mottled. Surrounding myocardium is unaffected.`,
      ops: [{ k: "thin", at, sigma: Math.max(1.2, R * 0.55), amp: (0.25 + 0.3 * s) * R * 0.5, aneurysm: s > 0.7 ? 0.5 * s : 0 }],
    };
    if (f.type === "fibrosis") return {
      title: "Interstitial and replacement fibrosis",
      gross: `Pale grey streaks and patches between muscle bundles; the ventricle is stiffer than it is weak. Shape changes little — the wall becomes slightly irregular and the chamber less compliant.`,
      ops: [{ k: "nodular", amp: 0.18 * s, freq: 2.1 }],
    };
  }
  if (b === "heart_LA" || b === "heart_RA") {
    if (f.type === "enlargement") return {
      title: "Atrial dilatation",
      gross: `The atrium balloons (~${pct(0.32 * s)}) under chronically raised filling pressure, the appendage fills out and the endocardium may show jet lesions. A dilated left atrium is the anatomical substrate for atrial fibrillation and for thrombus in the appendage.`,
      ops: [{ k: "scale", f: [1 + 0.3 * s, 1 + 0.26 * s, 1 + 0.3 * s] }, { k: "round", amt: 0.35 * s }],
    };
  }
  if (b === "heart_septum" || b === "heart_valves") {
    if (f.type === "inflammation") return null; // electrolyte / conduction change: no gross counterpart
    if (f.type === "enlargement") return {
      title: "Septal hypertrophy",
      gross: `The interventricular septum thickens disproportionately, encroaching on the outflow tract.`,
      ops: [{ k: "scale", f: [1 + 0.35 * s, 1 + 0.05 * s, 1 + 0.2 * s] }],
    };
  }

  // ── great vessels ──────────────────────────────────────────────────────────
  if (b === "aorta" || b === "arch_branches") {
    if (f.type === "fibrosis" || f.type === "enlargement") return {
      title: "Arteriosclerotic stiffening with unfolding",
      gross: `The aorta loses elastin, dilates (~${pct(0.12 * s)}) and lengthens, so it unfolds and becomes tortuous within the fixed mediastinum. The intima is rough with atheromatous plaques; the wall no longer recoils, which is what widens the pulse pressure.`,
      ops: [{ k: "scale", f: [1 + 0.12 * s, 1, 1 + 0.12 * s] }, { k: "wave", amp: 0.9 * s, k0: 0.18 }],
    };
    if (f.type === "thrombus" || f.type === "obstruction") return {
      title: "Atheromatous stenosis",
      gross: `A raised, ulcerated plaque narrows the lumen locally; beyond it the vessel dilates post-stenotically.`,
      ops: [{ k: "pinch", at, sigma: 1.6, amt: 0.5 * s }],
    };
  }
  if (b === "venae_cavae" || b === "pelvic_veins" || b === "hepatic_veins" || b === "portal_system") {
    if (f.type === "enlargement") return {
      title: "Venous distension (plethoric IVC)",
      gross: `The vein is round and tense rather than oval, its calibre up ~${pct(0.45 * s)}, and it no longer collapses with inspiration. This is the anatomical equivalent of the raised JVP you see at the bedside.`,
      ops: [{ k: "scale", f: [1 + 0.45 * s, 1, 1 + 0.45 * s] }],
    };
    if (f.type === "atrophy") return {
      title: "Collapsed, slit-like vena cava",
      gross: `With a depleted intravascular volume the cava flattens anteroposteriorly into a slit (calibre down ~${pct(0.45 * s)}) and collapses completely on inspiration — the ultrasound sign of hypovolaemia.`,
      ops: [{ k: "scale", f: [1 - 0.2 * s, 1, 1 - 0.45 * s] }, { k: "flatten", axis: 2, amt: 0.35 * s }],
    };
    if (f.type === "thrombus") return {
      title: "Occlusive venous thrombus",
      gross: `The segment is distended and firm, packed with laminated clot; the wall itself is normal.`,
      ops: [{ k: "scale", f: [1 + 0.25 * s, 1, 1 + 0.25 * s] }],
    };
  }
  if (b === "renal_vessels" || b === "coronary_arteries" || b === "visceral_arteries" || b === "pulmonary_arteries") {
    if (f.type === "obstruction" || f.type === "thrombus") return {
      title: f.type === "thrombus" ? "Occlusive thrombus on a ruptured plaque" : "Ostial / proximal stenosis",
      gross: `The lumen is narrowed concentrically over a short segment (calibre down ~${pct(0.6 * s)}); the vessel beyond is small and underfilled, and distal to a tight renal artery stenosis the kidney itself shrinks while renin pours out of the juxtaglomerular cells.`,
      ops: [{ k: "pinch", at, sigma: 1.3, amt: 0.6 * s }],
    };
  }

  // ── kidney and urinary tract ───────────────────────────────────────────────
  if (b === "kidney") {
    if (f.type === "atrophy") return {
      title: "Shrunken, granular end-stage kidney",
      gross: `The kidney is small (~${pct(0.28 * s)} loss of length and width) and firm, the capsule strips with difficulty and the subcapsular surface is finely granular from alternating scarred and hypertrophied nephrons. On section the cortex is thin and the corticomedullary junction blurred.`,
      ops: [{ k: "scale", f: [1 - 0.28 * s, 1 - 0.24 * s, 1 - 0.28 * s] }, { k: "nodular", amp: 0.42 * s, freq: 1.9 }],
    };
    if (f.type === "fibrosis") return {
      title: "Glomerulosclerosis and tubulointerstitial fibrosis",
      gross: `Surface granularity without much loss of size yet: scarred glomeruli and fibrotic interstitium give the cortex a finely pitted, irregular surface. This is the structural correlate of the albuminuria.`,
      ops: [{ k: "nodular", amp: 0.3 * s, freq: 2.4 }, { k: "scale", f: [1 - 0.05 * s, 1 - 0.05 * s, 1 - 0.05 * s] }],
    };
    if (f.type === "enlargement") return {
      title: "Hyperfiltering, enlarged kidney",
      gross: `Early diabetic nephropathy enlarges the kidney (~${pct(0.15 * s)}) with smooth, glistening surfaces — glomerular hypertrophy and hyperfiltration before any scarring.`,
      ops: [{ k: "scale", f: [1 + 0.15 * s, 1 + 0.15 * s, 1 + 0.15 * s] }],
    };
    if (f.type === "infarct") return {
      title: "Wedge-shaped cortical infarct / hypoperfusion",
      gross: `A pale wedge with its base on the capsule and its apex at the hilum; acutely it is swollen and haemorrhagic at the rim, later it becomes a depressed cortical scar.`,
      ops: [{ k: "thin", at, sigma: Math.max(1, R * 0.5), amp: 0.5 * s }],
    };
    if (f.type === "obstruction") return {
      title: "Hydronephrosis",
      gross: `The pelvicalyceal system balloons and the renal parenchyma is compressed into a thin rim around the dilated calyces; the kidney looks big but is mostly fluid.`,
      ops: [{ k: "scale", f: [1 + 0.26 * s, 1 + 0.2 * s, 1 + 0.26 * s] }, { k: "round", amt: 0.4 * s }],
    };
  }
  if (b === "bladder") {
    if (f.type === "obstruction" || f.type === "enlargement") return {
      title: "Distended, trabeculated bladder",
      gross: `The bladder is distended and its wall hypertrophied into coarse trabeculae with diverticula between them — chronic outflow obstruction.`,
      ops: [{ k: "scale", f: [1 + 0.35 * s, 1 + 0.3 * s, 1 + 0.35 * s] }, { k: "round", amt: 0.4 * s }],
    };
    if (f.type === "inflammation") return null; // glycosuria / cystitis: mucosal, not a shape change
  }
  if (b === "ureters") {
    if (f.type === "obstruction") return {
      title: "Dilated, tortuous ureter",
      gross: `The ureter above the obstruction is dilated and tortuous, its muscle initially hypertrophied and later thinned.`,
      ops: [{ k: "scale", f: [1 + 0.5 * s, 1, 1 + 0.5 * s] }, { k: "wave", amp: 0.5 * s, k0: 0.4 }],
    };
  }
  if (b === "adrenal" && (f.type === "enlargement" || f.type === "mass")) return {
    title: "Adrenal hyperplasia / adenoma",
    gross: `The gland is thickened and golden-yellow on section (diffuse hyperplasia), or carries a discrete yellow nodule that flattens the adjacent cortex (adenoma).`,
    ops: f.type === "mass" ? [{ k: "bulge", at, sigma: Math.max(0.5, R * 0.5), amp: 0.7 * s * R }] : [{ k: "scale", f: [1 + 0.35 * s, 1 + 0.3 * s, 1 + 0.35 * s] }],
  };

  // ── liver, pancreas, spleen, gut ───────────────────────────────────────────
  if (b === "liver") {
    if (f.type === "enlargement") return {
      title: "Congestive hepatomegaly (nutmeg liver)",
      gross: `The liver enlarges downward and forward past the costal margin (~${pct(0.3 * s)} of its height), the capsule is tense and the inferior edge becomes rounded and palpable. The cut surface is mottled — congested red centrilobular zones against paler periportal tissue.`,
      ops: [{ k: "grow", dir: [0, -1, 0.35], amt: 0.3 * s }, { k: "round", amt: 0.22 * s }],
    };
    if (f.type === "fibrosis") return {
      title: "Cirrhosis — shrunken nodular liver",
      gross: `A hard, shrunken liver (~${pct(0.2 * s)} smaller) whose surface is studded with regenerative nodules separated by fibrous septa; the edge is firm and irregular rather than smooth.`,
      ops: [{ k: "scale", f: [1 - 0.2 * s, 1 - 0.18 * s, 1 - 0.2 * s] }, { k: "nodular", amp: 0.75 * s, freq: 1.15 }],
    };
    if (f.type === "mass") return {
      title: "Hepatic mass",
      gross: `A rounded tumour deforms the capsule and displaces surrounding parenchyma; the capsular surface over it is umbilicated if the centre is necrotic.`,
      ops: [{ k: "bulge", at, sigma: Math.max(1.5, R * 0.4), amp: 0.8 * s * R * 0.5 }],
    };
  }
  if (b === "pancreas") {
    if (f.type === "atrophy") return {
      title: "Atrophic, fatty pancreas of type 2 diabetes",
      gross: `The gland is small (~${pct(0.18 * s)} smaller), firm and pale, lobules replaced by fat; histologically the islets carry amyloid and the β-cell mass is reduced. Gross change is subtle — the functional loss far exceeds what the eye sees.`,
      ops: [{ k: "scale", f: [1 - 0.18 * s, 1 - 0.16 * s, 1 - 0.18 * s] }, { k: "nodular", amp: 0.22 * s, freq: 2.6 }],
    };
    if (f.type === "inflammation") return {
      title: "Acute pancreatitis",
      gross: `The gland is swollen, oedematous and haemorrhagic with chalky fat necrosis over the surface and in the surrounding omentum.`,
      ops: [{ k: "scale", f: [1 + 0.25 * s, 1 + 0.22 * s, 1 + 0.25 * s] }, { k: "nodular", amp: 0.35 * s, freq: 2.2 }],
    };
  }
  if (b === "spleen" && (f.type === "enlargement" || f.type === "infection")) return {
    title: "Splenomegaly",
    gross: `The spleen enlarges below the costal margin toward the right iliac fossa, with a firm capsule and a notched medial border that stays palpable.`,
    ops: [{ k: "scale", f: [1 + 0.3 * s, 1 + 0.35 * s, 1 + 0.3 * s] }, { k: "grow", dir: [0, -1, 0.2], amt: 0.2 * s }],
  };
  if (/^(stomach|duodenum|jejunum|ileum|caecum|colon_|rectum|esophagus)/.test(b)) {
    if (f.type === "obstruction") return {
      title: "Proximal dilatation above an obstruction",
      gross: `Bowel proximal to the lesion is dilated and fluid-filled with thickened, hypertrophied muscle; distal bowel is collapsed and empty.`,
      ops: [{ k: "scale", f: [1 + 0.4 * s, 1 + 0.1 * s, 1 + 0.4 * s] }],
    };
    if (f.type === "ulcer") return {
      title: "Mucosal ulcer",
      gross: `A punched-out defect with clean, sharply cut edges and a smooth base; chronic ulcers pucker the surrounding wall as they heal.`,
      ops: [{ k: "crater", at, sigma: Math.max(0.6, R * 0.3), amp: 0.5 * s * R * 0.4 }],
    };
    if (f.type === "mass") return {
      title: "Annular / polypoid tumour",
      gross: `A firm, heaped-up mass with rolled everted edges that narrows the lumen and tethers the serosa.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.35), amp: 0.7 * s * R * 0.5 }],
    };
  }

  // ── lungs and pleura ───────────────────────────────────────────────────────
  if (b.startsWith("lung_")) {
    if (f.type === "effusion") return {
      title: "Pleural effusion with basal compression",
      gross: `Fluid collects in the most dependent part of the pleural space and the lobe above it is compressed and airless (lobe volume down ~${pct(0.3 * s)}), riding up on the fluid. The diaphragm is pushed down and the costophrenic angle blunted.`,
      ops: [{ k: "compress", dir: [0, 1, 0], amt: 0.3 * s }],
    };
    if (f.type === "infection") return {
      title: "Lobar consolidation / cavitation",
      gross: `The lobe is heavy, airless and firm, red then grey on section; a tuberculous cavity leaves a ragged walled space in the apex with surrounding fibrosis that retracts the hilum upward.`,
      ops: [{ k: "bulge", at, sigma: Math.max(1.2, R * 0.4), amp: 0.3 * s * R * 0.4 }, { k: "nodular", amp: 0.3 * s, freq: 1.8 }],
    };
    if (f.type === "fibrosis") return {
      title: "Fibrotic, shrunken lobe",
      gross: `Dense scarring contracts the lobe (~${pct(0.18 * s)}) and puckers the pleura; the mediastinum shifts toward the affected side.`,
      ops: [{ k: "scale", f: [1 - 0.18 * s, 1 - 0.18 * s, 1 - 0.18 * s] }, { k: "nodular", amp: 0.3 * s, freq: 2.0 }],
    };
    if (f.type === "mass") return {
      title: "Pulmonary mass",
      gross: `A firm grey mass with irregular spiculated edges, often with a central necrotic cavity, distorting the surrounding lung.`,
      ops: [{ k: "bulge", at, sigma: Math.max(1, R * 0.3), amp: 0.7 * s * R * 0.4 }],
    };
  }

  // ── brain ──────────────────────────────────────────────────────────────────
  if (/^(basal_ganglia|thalamus|pons|cerebellum|frontal|parietal|temporal|occipital|insula_cingulate|hippocampus|midbrain|medulla)/.test(b)) {
    if (f.type === "haemorrhage") return {
      title: "Intracerebral haematoma with mass effect",
      gross: `Clot expands and destroys the nucleus, which swells (~${pct(0.3 * s)}) and pushes neighbouring structures aside; the ipsilateral ventricle is compressed and the midline shifted away from the bleed. Blood may dissect into the ventricle.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.6), amp: 0.9 * s * R * 0.5 }, { k: "scale", f: [1 + 0.22 * s, 1 + 0.2 * s, 1 + 0.22 * s] }],
    };
    if (f.type === "infarct") return {
      title: "Territorial infarct — acute swelling, late cavitation",
      gross: `In the first days the infarct is soft, swollen and the gyri flattened; by weeks the dead tissue liquefies and is removed, leaving a shrunken, cystic cavity with widened sulci over it.`,
      ops: s > 0.55
        ? [{ k: "thin", at, sigma: Math.max(1.2, R * 0.7), amp: 0.5 * s }, { k: "nodular", amp: 0.4 * s, freq: 2.4 }]
        : [{ k: "thin", at, sigma: Math.max(1, R * 0.5), amp: 0.3 * s }],
    };
    if (f.type === "fibrosis") return {
      title: "Hypertensive small-vessel disease",
      gross: `No change in the outline: the damage is in the deep perforating arterioles, whose walls are thickened by hyaline material. The nucleus is peppered with tiny lacunar cavities and the surrounding white matter is pale.`,
      ops: [{ k: "nodular", amp: 0.22 * s, freq: 3.0 }],
    };
    if (f.type === "atrophy") return {
      title: "Atrophy with compensatory ventricular dilatation",
      gross: `The structure shrinks (~${pct(0.2 * s)}), sulci widen and the ventricles enlarge to fill the space.`,
      ops: [{ k: "scale", f: [1 - 0.2 * s, 1 - 0.2 * s, 1 - 0.2 * s] }, { k: "nodular", amp: 0.25 * s, freq: 2.8 }],
    };
    if (f.type === "mass" || f.type === "infection") return {
      title: f.type === "mass" ? "Space-occupying lesion" : "Abscess / ring lesion",
      gross: `A rounded lesion with surrounding oedema swells the hemisphere, effaces the sulci and shifts the midline; an abscess has a thick enhancing capsule and liquid pus at its centre.`,
      ops: [{ k: "bulge", at, sigma: Math.max(1, R * 0.5), amp: 0.8 * s * R * 0.45 }, { k: "scale", f: [1 + 0.12 * s, 1 + 0.12 * s, 1 + 0.12 * s] }],
    };
  }
  if (b === "ventricles") {
    if (f.type === "enlargement") return {
      title: "Ventricular dilatation",
      gross: `The ventricles balloon (~${pct(0.4 * s)}), the temporal horns become visible and the periventricular white matter is compressed.`,
      ops: [{ k: "scale", f: [1 + 0.4 * s, 1 + 0.3 * s, 1 + 0.4 * s] }],
    };
  }

  // ── endocrine, limbs, soft tissue ──────────────────────────────────────────
  if (b === "thyroid") {
    if (f.type === "enlargement") return {
      title: "Goitre / parathyroid hyperplasia",
      gross: `The gland is enlarged (~${pct(0.45 * s)}) and nodular, moving with swallowing and sometimes compressing the trachea. In CKD it is the four parathyroids behind the thyroid that enlarge — diffuse then nodular hyperplasia driven by phosphate retention and low calcitriol.`,
      ops: [{ k: "scale", f: [1 + 0.45 * s, 1 + 0.35 * s, 1 + 0.45 * s] }, { k: "nodular", amp: 0.45 * s, freq: 2.0 }],
    };
  }
  if (b === "foot" || b === "hand" || b === "leg_bones" || b === "forearm") {
    if (f.type === "effusion" || f.type === "inflammation") return {
      title: "Dependent pitting oedema",
      gross: `The dorsum of the foot and the ankle are swollen (girth up ~${pct(0.2 * s)}), the skin tight and shiny with the tendons buried; firm pressure leaves a pit that takes seconds to refill. Fluid tracks to the most dependent part, so it is worst in the evening and over the sacrum in a bed-bound patient.`,
      ops: [{ k: "scale", f: [1 + 0.2 * s, 1 + 0.08 * s, 1 + 0.2 * s] }, { k: "round", amt: 0.25 * s }],
    };
    if (f.type === "ulcer") return {
      title: "Neuropathic (plantar) ulcer",
      gross: `A punched-out, painless ulcer over a pressure point — the metatarsal heads or the heel — ringed by thick callus, with a clean or sloughy base that often probes down to bone. The foot around it is warm and well perfused but insensate.`,
      ops: [{ k: "crater", at, sigma: Math.max(0.5, R * 0.22), amp: 0.55 * s * Math.max(0.35, R * 0.4) }],
    };
    if (f.type === "infection") return {
      title: "Cellulitis / deep foot infection",
      gross: `The foot is swollen, hot and erythematous with loss of the normal contours; crepitus or a discharging sinus indicates deep spread.`,
      ops: [{ k: "scale", f: [1 + 0.22 * s, 1 + 0.12 * s, 1 + 0.22 * s] }, { k: "nodular", amp: 0.3 * s, freq: 1.6 }],
    };
  }
  if (b === "femur" || b === "humerus" || b.startsWith("spine_") || b === "hip" || b === "ribs" || b === "skull") {
    if (f.type === "fibrosis" || f.type === "atrophy") return {
      title: f.type === "fibrosis" ? "Renal osteodystrophy (CKD–MBD)" : "Osteopenic, marrow-depleted bone",
      gross: `The outline is preserved — this is a change in the inside of the bone. The cortex is thinned and porous, the trabeculae coarse and irregular, with subperiosteal resorption at the phalanges and a “rugger-jersey” banding of the vertebrae in high-turnover disease. Marrow is pale when erythropoietin is lacking.`,
      ops: [{ k: "nodular", amp: 0.2 * s, freq: 2.6 }, { k: "scale", f: [1 - 0.04 * s, 1 - 0.02 * s, 1 - 0.04 * s] }],
    };
    if (f.type === "fracture") return {
      title: "Fracture",
      gross: `A break in cortical continuity with surrounding haematoma; displaced ends angulate the bone and callus builds around them as it heals.`,
      ops: [{ k: "crater", at, sigma: Math.max(0.5, R * 0.2), amp: 0.3 * s * R * 0.3 }],
    };
  }
  if (b === "eye" || b === "optic_nerves") return {
    title: "Retinal, not globe, pathology",
    gross: `The eye keeps its shape: the changes are inside it. Hypertension narrows the arterioles, nips the veins where they cross, and in severe disease throws out flame haemorrhages, cotton-wool spots and disc swelling. Diabetes adds microaneurysms, dot-blot haemorrhages, hard exudates and, later, new vessels that drag the retina forward.`,
    ops: [],
  };
  if (b === "breast" || b === "prostate" || b === "uterus" || b === "ovary" || b === "testis") {
    if (f.type === "enlargement") return {
      title: "Glandular enlargement",
      gross: `Symmetrical enlargement (~${pct(0.3 * s)}) with preserved outline; in the prostate the median lobe encroaches on the bladder outlet.`,
      ops: [{ k: "scale", f: [1 + 0.3 * s, 1 + 0.25 * s, 1 + 0.3 * s] }],
    };
    if (f.type === "mass") return {
      title: "Discrete mass",
      gross: `A hard, irregular, poorly mobile lump that tethers the surface over it.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.35), amp: 0.7 * s * R * 0.5 }],
    };
  }

  // ── generic fallbacks, by lesion type ──────────────────────────────────────
  switch (f.type) {
    case "enlargement": return {
      title: "Organ enlargement",
      gross: `The organ is uniformly enlarged (~${pct(0.28 * s)}), its capsule tense and its edges rounded.`,
      ops: [{ k: "scale", f: [1 + 0.28 * s, 1 + 0.25 * s, 1 + 0.28 * s] }, { k: "round", amt: 0.2 * s }],
    };
    case "atrophy": return {
      title: "Atrophy",
      gross: `The organ is smaller (~${pct(0.24 * s)}) and firmer, with a wrinkled capsule and an irregular surface as scarred tissue contracts.`,
      ops: [{ k: "scale", f: [1 - 0.24 * s, 1 - 0.22 * s, 1 - 0.24 * s] }, { k: "nodular", amp: 0.28 * s, freq: 2.2 }],
    };
    case "mass": return {
      title: "Space-occupying mass",
      gross: `A rounded lesion expands the organ outward and compresses the tissue around it.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.4), amp: 0.7 * s * R * 0.45 }],
    };
    case "haemorrhage": return {
      title: "Haematoma",
      gross: `Blood dissects through the tissue, swelling it and displacing everything around it.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.5), amp: 0.8 * s * R * 0.45 }],
    };
    case "infarct": return {
      title: "Infarct",
      gross: `A pale, wedge-shaped area of dead tissue that is swollen at first and later contracts into a depressed scar.`,
      ops: [{ k: "thin", at, sigma: Math.max(1, R * 0.5), amp: 0.4 * s }],
    };
    case "effusion": return {
      title: "Fluid collection",
      gross: `Fluid gathers in the dependent part of the space and compresses the organ against it.`,
      ops: [{ k: "compress", dir: [0, 1, 0], amt: 0.22 * s }],
    };
    case "ulcer": return {
      title: "Ulcer",
      gross: `A punched-out surface defect with a raised rim and a sloughy base.`,
      ops: [{ k: "crater", at, sigma: Math.max(0.5, R * 0.25), amp: 0.45 * s * R * 0.35 }],
    };
    case "obstruction": return {
      title: "Luminal obstruction",
      gross: `The lumen is narrowed at the lesion and dilated proximal to it.`,
      ops: [{ k: "pinch", at, sigma: Math.max(0.8, R * 0.3), amt: 0.5 * s }],
    };
    case "thrombus": return {
      title: "Thrombus",
      gross: `Laminated clot fills and distends the lumen; the wall is unchanged.`,
      ops: [{ k: "pinch", at, sigma: Math.max(0.8, R * 0.3), amt: 0.35 * s }],
    };
    case "fibrosis": return {
      title: "Fibrosis / scarring",
      gross: `Scar tissue contracts the organ slightly and makes its surface irregular and firm.`,
      ops: [{ k: "nodular", amp: 0.3 * s, freq: 2.1 }, { k: "scale", f: [1 - 0.08 * s, 1 - 0.08 * s, 1 - 0.08 * s] }],
    };
    case "inflammation": return {
      title: "Inflammatory swelling",
      gross: `The organ is swollen, hyperaemic and tense — the oedema of acute inflammation.`,
      ops: [{ k: "scale", f: [1 + 0.14 * s, 1 + 0.12 * s, 1 + 0.14 * s] }],
    };
    case "infection": return {
      title: "Infection / abscess",
      gross: `A swollen, hyperaemic organ with a walled collection of pus that bulges its surface.`,
      ops: [{ k: "bulge", at, sigma: Math.max(0.8, R * 0.4), amp: 0.6 * s * R * 0.4 }, { k: "scale", f: [1 + 0.1 * s, 1 + 0.1 * s, 1 + 0.1 * s] }],
    };
    case "stone": return {
      title: "Calculus",
      gross: `A hard concretion in the lumen; the organ around it dilates if the stone obstructs.`,
      ops: [],
    };
    case "fracture": return {
      title: "Fracture",
      gross: `Cortical continuity is broken, with haematoma and later callus around the break.`,
      ops: [{ k: "crater", at, sigma: Math.max(0.5, R * 0.2), amp: 0.3 * s * R * 0.3 }],
    };
  }
  return null;
}

/** A point inside the part for a focal lesion: pulled from the extreme surface in the named direction toward the centroid. */
function siteAnchor(box: PartBox, site: LesionSite | undefined, depth = 0.6): [number, number, number] {
  const c = box.c;
  if (!site || site === "diffuse" || site === "central") return [c[0], c[1], c[2]];
  const lo = box.lo, hi = box.hi;
  const side = c[0] >= 0 ? 1 : -1;
  const p: [number, number, number] = [c[0], c[1], c[2]];
  if (site === "upper") p[1] = c[1] + (hi[1] - c[1]) * depth;
  else if (site === "lower") p[1] = c[1] + (lo[1] - c[1]) * depth;
  else if (site === "anterior") p[2] = c[2] + (hi[2] - c[2]) * depth;
  else if (site === "posterior") p[2] = c[2] + (lo[2] - c[2]) * depth;
  else if (site === "lateral") p[0] = c[0] + (side > 0 ? hi[0] - c[0] : lo[0] - c[0]) * depth;
  else if (site === "medial") p[0] = c[0] + (side > 0 ? lo[0] - c[0] : hi[0] - c[0]) * depth;
  return p;
}

const noise3 = (x: number, y: number, z: number) =>
  Math.sin(x * 1.0 + 1.7) * Math.sin(y * 1.31 - 0.9) * Math.sin(z * 0.87 + 2.3)
  + 0.55 * Math.sin(x * 2.3 - 2.1) * Math.sin(z * 2.11 + 0.4)
  + 0.35 * Math.sin(y * 3.7 + 1.1) * Math.sin(x * 3.1 - 0.6);

/**
 * Apply a list of operations to an organ's undeformed vertices.
 * `amp` is the global exaggeration factor from the UI (1 = as specified above).
 * Returns a new Float32Array of positions, or null when nothing would move.
 */
export function deform(base: Float32Array, box: PartBox, ops: Op[], amp = 1): Float32Array | null {
  if (!ops.length || amp <= 0) return null;
  const n = base.length / 3;
  const out = new Float32Array(base);
  const c = box.c;
  const ext: [number, number, number] = [box.hi[0] - box.lo[0], box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]];
  const R = Math.max(0.3, box.r);
  // principal axis of the part (used by pinch / wave on tubular structures)
  const ax = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2;

  for (const op of ops) {
    switch (op.k) {
      case "scale": {
        const f = [1 + (op.f[0] - 1) * amp, 1 + (op.f[1] - 1) * amp, 1 + (op.f[2] - 1) * amp];
        for (let i = 0; i < n; i++) {
          out[i * 3] = c[0] + (out[i * 3] - c[0]) * f[0];
          out[i * 3 + 1] = c[1] + (out[i * 3 + 1] - c[1]) * f[1];
          out[i * 3 + 2] = c[2] + (out[i * 3 + 2] - c[2]) * f[2];
        }
        break;
      }
      case "round": {
        const t = cl(op.amt * amp, 0, 0.9);
        for (let i = 0; i < n; i++) {
          const dx = out[i * 3] - c[0], dy = out[i * 3 + 1] - c[1], dz = out[i * 3 + 2] - c[2];
          const r = Math.hypot(dx, dy, dz) || 1e-6; const k = 1 + t * (R / r - 1);
          out[i * 3] = c[0] + dx * k; out[i * 3 + 1] = c[1] + dy * k; out[i * 3 + 2] = c[2] + dz * k;
        }
        break;
      }
      case "grow": {
        const d = norm(op.dir); const a = op.amt * amp;
        const span = Math.abs(d[0]) * ext[0] + Math.abs(d[1]) * ext[1] + Math.abs(d[2]) * ext[2];
        for (let i = 0; i < n; i++) {
          const dx = out[i * 3] - c[0], dy = out[i * 3 + 1] - c[1], dz = out[i * 3 + 2] - c[2];
          const proj = (dx * d[0] + dy * d[1] + dz * d[2]) / (span * 0.5 || 1);
          const w = cl(proj, 0, 1); const ws = w * w * (3 - 2 * w);
          out[i * 3] += d[0] * a * span * 0.5 * ws;
          out[i * 3 + 1] += d[1] * a * span * 0.5 * ws;
          out[i * 3 + 2] += d[2] * a * span * 0.5 * ws;
        }
        break;
      }
      case "nodular": {
        const a = op.amp * amp * Math.min(0.5 * R, 1.6);
        for (let i = 0; i < n; i++) {
          const x = out[i * 3], y = out[i * 3 + 1], z = out[i * 3 + 2];
          let dx = x - c[0], dy = y - c[1], dz = z - c[2];
          const r = Math.hypot(dx, dy, dz) || 1e-6; dx /= r; dy /= r; dz /= r;
          const d = a * noise3(x * op.freq, y * op.freq, z * op.freq) * 0.5;
          out[i * 3] += dx * d; out[i * 3 + 1] += dy * d; out[i * 3 + 2] += dz * d;
        }
        break;
      }
      case "bulge":
      case "thin": {
        const sg = Math.max(0.2, op.sigma); const two = 2 * sg * sg;
        const sign = op.k === "bulge" ? 1 : -1;
        const a = (op.k === "bulge" ? op.amp : op.amp * Math.min(R * 0.5, 2.2)) * amp;
        const an = op.k === "thin" ? (op as any).aneurysm ?? 0 : 0;
        for (let i = 0; i < n; i++) {
          const x = out[i * 3], y = out[i * 3 + 1], z = out[i * 3 + 2];
          const q = (x - op.at[0]) ** 2 + (y - op.at[1]) ** 2 + (z - op.at[2]) ** 2;
          const w = Math.exp(-q / two); if (w < 0.01) continue;
          let dx = x - c[0], dy = y - c[1], dz = z - c[2];
          const r = Math.hypot(dx, dy, dz) || 1e-6; dx /= r; dy /= r; dz /= r;
          // an infarcted wall thins, but an aneurysmal segment balloons outward at its centre
          const d = sign * a * w + (an ? an * a * Math.exp(-q / (two * 0.35)) * 2 : 0);
          out[i * 3] += dx * d; out[i * 3 + 1] += dy * d; out[i * 3 + 2] += dz * d;
        }
        break;
      }
      case "crater": {
        const sg = Math.max(0.15, op.sigma); const two = 2 * sg * sg; const a = op.amp * amp;
        for (let i = 0; i < n; i++) {
          const x = out[i * 3], y = out[i * 3 + 1], z = out[i * 3 + 2];
          const q = (x - op.at[0]) ** 2 + (y - op.at[1]) ** 2 + (z - op.at[2]) ** 2;
          const dist = Math.sqrt(q); if (dist > sg * 4) continue;
          let dx = x - c[0], dy = y - c[1], dz = z - c[2];
          const r = Math.hypot(dx, dy, dz) || 1e-6; dx /= r; dy /= r; dz /= r;
          const pit = Math.exp(-q / two);
          const rim = Math.exp(-((dist - sg * 1.5) ** 2) / (0.6 * sg * sg));
          const d = -a * pit + 0.42 * a * rim;             // punched-out defect with a rolled rim
          out[i * 3] += dx * d; out[i * 3 + 1] += dy * d; out[i * 3 + 2] += dz * d;
        }
        break;
      }
      case "pinch": {
        const sg = Math.max(0.2, op.sigma); const two = 2 * sg * sg; const t = cl(op.amt * amp, 0, 0.92);
        for (let i = 0; i < n; i++) {
          const x = out[i * 3], y = out[i * 3 + 1], z = out[i * 3 + 2];
          const along = ax === 0 ? x - op.at[0] : ax === 1 ? y - op.at[1] : z - op.at[2];
          const w = Math.exp(-(along * along) / two); if (w < 0.01) continue;
          // shrink the cross-section perpendicular to the part's long axis
          const k = 1 - t * w;
          if (ax !== 0) out[i * 3] = op.at[0] + (x - op.at[0]) * k;
          if (ax !== 1) out[i * 3 + 1] = op.at[1] + (y - op.at[1]) * k;
          if (ax !== 2) out[i * 3 + 2] = op.at[2] + (z - op.at[2]) * k;
        }
        break;
      }
      case "wave": {
        const a = op.amp * amp;
        for (let i = 0; i < n; i++) {
          const y = out[i * 3 + 1];
          out[i * 3] += a * Math.sin(y * op.k0 * 2 * Math.PI * 0.5);
          out[i * 3 + 2] += a * 0.55 * Math.cos(y * op.k0 * 2 * Math.PI * 0.38);
        }
        break;
      }
      case "flatten": {
        const t = cl(op.amt * amp, 0, 0.85); const j = op.axis;
        for (let i = 0; i < n; i++) out[i * 3 + j] = c[j] + (out[i * 3 + j] - c[j]) * (1 - t);
        break;
      }
      case "compress": {
        const d = norm(op.dir); const t = cl(op.amt * amp, 0, 0.7);
        // tissue is pushed away from the dependent part of the space: the far side moves most
        const span = Math.abs(d[0]) * ext[0] + Math.abs(d[1]) * ext[1] + Math.abs(d[2]) * ext[2];
        for (let i = 0; i < n; i++) {
          const dx = out[i * 3] - c[0], dy = out[i * 3 + 1] - c[1], dz = out[i * 3 + 2] - c[2];
          const proj = (dx * d[0] + dy * d[1] + dz * d[2]) / (span * 0.5 || 1);
          const w = cl(0.5 - proj * 0.5, 0, 1);            // 1 at the dependent end, 0 at the far end
          out[i * 3] += d[0] * t * span * 0.5 * w;
          out[i * 3 + 1] += d[1] * t * span * 0.5 * w;
          out[i * 3 + 2] += d[2] * t * span * 0.5 * w;
          // and the lobe narrows as it collapses
          out[i * 3] = c[0] + (out[i * 3] - c[0]) * (1 - 0.25 * t * w);
          out[i * 3 + 2] = c[2] + (out[i * 3 + 2] - c[2]) * (1 - 0.2 * t * w);
        }
        break;
      }
    }
  }
  return out;
}

function norm(d: [number, number, number]): [number, number, number] {
  const m = Math.hypot(d[0], d[1], d[2]) || 1;
  return [d[0] / m, d[1] / m, d[2] / m];
}

const UNIT_BOX: PartBox = { c: [0, 0, 0], lo: [-1, -1, -1], hi: [1, 1, 1], r: 1 };
/** The gross-pathology description for a finding, for the UI (no geometry needed). */
export function grossText(organ: string, f: BodyFinding): { title: string; gross: string; shape: boolean } | null {
  const m = morphFor(organ, f, UNIT_BOX);
  if (!m) return null;
  return { title: m.title, gross: m.gross, shape: m.ops.length > 0 };
}
