// Scenario engine + study guide: turns a typed clinical vignette into a simulated patient, a 3D view and a structured study guide.
import React, { useEffect, useRef, useState } from "react";
import { Card, Button, FilterChips, Textarea, RunButton, useRun, Pill, Select, Slider, Banner, anthropicComplete, anthropicStream } from "./reusable";
import { BookOpen, Sparkles, Send, Zap, Siren, HeartPulse, ArrowRight, Wind } from "lucide-react";
import { Panel, TabBar, Badge, T } from "./ui";
import { DRUG_ORDER, NO_EVENT, type ClinicalEvent, type DrugKey, type Patient } from "./model";
import type { SceneName } from "./scenes";
import { CATALOG, LESION_TYPES, type BodyFinding, type LesionSite } from "./atlasCatalog";
import { partIds } from "./body";

export interface StudyGuide {
  source: "ai" | "builtin";
  title: string;
  summary: string;
  vignette: string;
  patient: Partial<Patient>;
  drugs: DrugKey[];
  event: ClinicalEvent;
  scene: SceneName;
  cut: boolean;
  sex?: "f" | "m";
  findings?: BodyFinding[];
  view_note: string;
  symptoms: { symptom: string; mechanism: string }[];
  signs: { sign: string; mechanism: string }[];
  investigations: { test: string; expected: string; why: string }[];
  differentials: { dx: string; distinguishing: string }[];
  pathophysiology: { stage: string; detail: string }[];
  management: { step: string; drug_class: string; mechanism: string; caution: string }[];
  red_flags: string[];
  pearls: string[];
  mcq: { q: string; options: string[]; answer: number; explain: string }[];
}

// ── Built-in, offline scenarios (illustrative teaching cases, not real patients) ──
export const BUILTIN: StudyGuide[] = [
  {
    source: "builtin", title: "Exertional chest pain on a background of hypertensive heart disease",
    vignette: "A 58-year-old teacher with hypertension for 12 years (irregular amlodipine) reports 3 months of central chest tightness when climbing the hill to school, relieved within 5 minutes by rest. BP 168/102, HR 84, heaving apex beat, S4. Resting ECG: LVH with strain.",
    summary: "Stable angina: a fixed ~75% proximal LAD stenosis limits flow reserve, and hypertensive LVH raises oxygen demand while compressing subendocardial vessels. Ischaemia appears only when demand rises.",
    patient: { htn: 0.85, salt: 10, years: 12, nephron: 85, diabetes: 0.2, contractility: 1, volume: 2, ras: 0 },
    drugs: [], event: { ...NO_EVENT, cardiac: "angina", artery: "lad", stenosis: 75, lesionSite: 0.25 }, scene: "heart", cut: false, sex: "f", findings: [],
    view_note: "The anterior wall and apex (LAD territory) pulse dusky violet: reversible, demand-related ischaemia. The plaque sits in the proximal LAD. Turn on the cut-away to see the thick, concentric LV wall. Add a β-blocker and watch HR (and the ECG) fall.",
    symptoms: [
      { symptom: "Central chest tightness on exertion, relieved by rest", mechanism: "Exercise raises HR, contractility and afterload (O₂ demand). A stenosis above ~70% cannot dilate further, so supply cannot follow demand and the subendocardium becomes ischaemic." },
      { symptom: "Breathlessness with the pain", mechanism: "An ischaemic, stiff hypertrophied LV relaxes poorly (diastolic dysfunction); LV end-diastolic pressure rises and is transmitted to the pulmonary veins." },
      { symptom: "Pain radiating to the left arm or jaw", mechanism: "Visceral cardiac afferents enter T1–T5 with somatic afferents from the arm and neck (referred pain)." },
    ],
    signs: [
      { sign: "Heaving, sustained apex beat", mechanism: "Concentric LVH from chronic pressure overload (Laplace: wall stress = P·r / 2h; the wall thickens to normalise stress)." },
      { sign: "S4 gallop", mechanism: "Atrial contraction into a stiff, non-compliant LV." },
      { sign: "BP 168/102", mechanism: "Uncontrolled hypertension raises afterload, the main driver of O₂ demand along with HR." },
    ],
    investigations: [
      { test: "Resting 12-lead ECG", expected: "LVH voltage (Sokolow–Lyon S V1 + R V5/6 > 35 mm) with lateral strain; may be normal between attacks", why: "Baseline. Strain changes make exercise ECG harder to interpret." },
      { test: "Exercise ECG or stress echo", expected: "Horizontal ST depression ≥1 mm in leads V2–V5 at a high workload; anterior hypokinesis on stress echo", why: "Shows demand ischaemia and its territory." },
      { test: "CT coronary angiography / invasive angiography", expected: "~75% proximal LAD stenosis", why: "Defines anatomy if high risk or symptoms persist despite treatment." },
      { test: "Lipids, HbA1c, creatinine/eGFR, urine ACR", expected: "Risk factors; hypertensive kidney involvement", why: "Global vascular risk; guides choice of ACEi/ARB and statin." },
    ],
    differentials: [
      { dx: "Aortic stenosis", distinguishing: "Ejection systolic murmur radiating to the carotids, slow-rising pulse; echo shows the valve gradient." },
      { dx: "Rheumatic mitral stenosis with pulmonary hypertension", distinguishing: "Common in sub-Saharan Africa. Mid-diastolic rumble, AF, younger patient; echo is diagnostic." },
      { dx: "Gastro-oesophageal reflux / oesophageal spasm", distinguishing: "Relation to meals or lying down; not reproducibly exertional." },
    ],
    pathophysiology: [
      { stage: "Endothelial injury", detail: "Shear stress plus hypertension, LDL and smoking → LDL enters the intima and is oxidised → monocyte recruitment → foam cells (fatty streak)." },
      { stage: "Fibrous plaque", detail: "Smooth-muscle migration and a collagen cap; the plaque grows outward first (positive remodelling), then into the lumen." },
      { stage: "Flow-limiting stenosis", detail: "Beyond ~70% diameter narrowing, distal arterioles are already maximally dilated at rest, so coronary flow reserve is exhausted." },
      { stage: "Supply–demand mismatch", detail: "LVH raises O₂ demand and has a lower capillary density; tachycardia shortens diastole, when most LV perfusion occurs. The subendocardium is hit first." },
      { stage: "Ischaemic cascade", detail: "Perfusion defect → diastolic then systolic dysfunction → ECG ST depression → angina (pain is a late step)." },
    ],
    management: [
      { step: "Relieve attacks", drug_class: "Sublingual GTN", mechanism: "NO donor → cGMP → venodilation (↓ preload, ↓ wall stress) plus epicardial coronary dilation.", caution: "Avoid within 24–48 h of a PDE5 inhibitor; causes headache and hypotension." },
      { step: "Prevent attacks (first line)", drug_class: "β-blocker (e.g. atenolol, bisoprolol)", mechanism: "β1 block → ↓ HR and contractility → ↓ O₂ demand and a longer diastole for perfusion.", caution: "Asthma, bradycardia, heart block; do not stop abruptly." },
      { step: "Or / add", drug_class: "Dihydropyridine CCB (amlodipine)", mechanism: "L-type Ca²⁺ channel block → arteriolar dilation → ↓ afterload, plus coronary vasodilation.", caution: "Ankle oedema; avoid verapamil/diltiazem with a β-blocker (bradycardia/block)." },
      { step: "Secondary prevention", drug_class: "Aspirin 75 mg + high-intensity statin", mechanism: "COX-1 inhibition → ↓ TXA₂ platelet aggregation; HMG-CoA reductase inhibition → ↓ LDL and plaque stabilisation.", caution: "GI bleeding; myopathy." },
      { step: "Treat the hypertension / regress LVH", drug_class: "ACE inhibitor or ARB", mechanism: "↓ Ang II → ↓ afterload and ↓ trophic stimulus to myocytes and fibroblasts → LVH regression.", caution: "Check K⁺ and creatinine in 1–2 weeks; contraindicated in pregnancy." },
    ],
    red_flags: ["Pain at rest or lasting >20 min (acute coronary syndrome)", "Syncope on exertion (think aortic stenosis or arrhythmia)", "New breathlessness or orthopnoea"],
    pearls: ["Angina in LVH can occur with normal coronaries (demand + microvascular disease).", "β-blockers and CCBs (dihydropyridine) are both first line; combine if needed.", "In many African settings, check access to GTN and statins on the national essential medicines list."],
    mcq: [
      { q: "Why is the subendocardium most vulnerable to ischaemia in LVH?", options: ["It has more mitochondria", "It is perfused mainly in diastole and is compressed by high intramyocardial pressure", "It is supplied by the RCA", "Its O₂ extraction is low"], answer: 1, explain: "Systolic compression is greatest in the inner layers; LVH and tachycardia worsen this." },
      { q: "Which drug relieves an acute anginal attack mainly by reducing preload?", options: ["Atenolol", "Amlodipine", "Glyceryl trinitrate", "Aspirin"], answer: 2, explain: "Nitrates are predominantly venodilators at usual doses, reducing LV volume and wall stress." },
      { q: "Combining a β-blocker with verapamil risks:", options: ["Hyperkalaemia", "Severe bradycardia and AV block", "Hypoglycaemia", "Cough"], answer: 1, explain: "Both depress SA/AV nodal conduction." },
    ],
  },
  {
    source: "builtin", title: "Inferior STEMI with bradycardia",
    vignette: "A 62-year-old man with type 2 diabetes and hypertension presents 2 hours after sudden crushing retrosternal pain with sweating and vomiting. HR 48, BP 96/60, JVP raised, lungs clear. ECG: ST elevation in II, III and aVF with reciprocal ST depression in I and aVL.",
    summary: "Thrombotic occlusion of the proximal RCA after plaque rupture → transmural infarction of the inferior LV wall, often the RV, and ischaemia of the AV node (bradycardia).",
    patient: { htn: 0.6, diabetes: 0.7, salt: 9, years: 8, nephron: 75, contractility: 1, volume: 0, ras: 0 },
    drugs: [], event: { ...NO_EVENT, cardiac: "stemi", artery: "rca", stenosis: 100, lesionSite: 0.25 }, scene: "heart", cut: false, sex: "m", findings: [],
    view_note: "Rotate to see the inferior (diaphragmatic) surface: the RCA beyond the thrombus loses its flow pulse, and the inferior wall is pale and akinetic. The ECG shows ST elevation. Compare with an LAD occlusion in the Clinical event card.",
    symptoms: [
      { symptom: "Crushing central chest pain >20 min, unrelieved by rest", mechanism: "Complete occlusion → transmural ischaemia → anaerobic metabolism, lactate, K⁺ and adenosine stimulate cardiac afferents." },
      { symptom: "Sweating, nausea and vomiting", mechanism: "Sympathetic surge (diaphoresis); vagal afferents from the inferior wall (Bezold–Jarisch reflex) cause nausea, bradycardia and hypotension." },
      { symptom: "Light-headedness", mechanism: "Bradycardia (AV-nodal artery from the RCA in ~90%) plus RV infarction → ↓ LV preload → ↓ cardiac output." },
    ],
    signs: [
      { sign: "HR 48 (sinus bradycardia or heart block)", mechanism: "RCA supplies the SA node (~60%) and AV node (~90%); vagal reflex." },
      { sign: "Hypotension, raised JVP, clear lungs", mechanism: "RV infarction: the RV cannot pump into the lungs, so venous pressure rises while LV filling falls." },
    ],
    investigations: [
      { test: "12-lead ECG + right-sided leads (V4R)", expected: "ST↑ II, III, aVF; reciprocal ST↓ I, aVL; ST↑ V4R if RV involved", why: "Diagnoses STEMI and localises the territory. Do it within 10 minutes of arrival." },
      { test: "High-sensitivity troponin", expected: "Rising", why: "Confirms necrosis, but do not wait for it before reperfusion in STEMI." },
      { test: "Echocardiography", expected: "Inferior akinesis, RV dilation/hypokinesis", why: "Function and mechanical complications (papillary muscle rupture → acute MR)." },
      { test: "Glucose, K⁺, creatinine", expected: "Hyperglycaemia; baseline renal function", why: "Contrast and drug dosing; diabetes worsens outcomes." },
    ],
    differentials: [
      { dx: "Aortic dissection", distinguishing: "Tearing pain to the back, unequal arm BPs, wide mediastinum. It can occlude the RCA ostium. Do not thrombolyse." },
      { dx: "Acute pericarditis", distinguishing: "Pleuritic positional pain, diffuse concave ST↑ with PR depression, rub." },
      { dx: "Pulmonary embolism", distinguishing: "Pleuritic pain, hypoxia, tachycardia, S1Q3T3, risk factors." },
    ],
    pathophysiology: [
      { stage: "Vulnerable plaque", detail: "Thin fibrous cap, large lipid core, macrophage MMPs weaken the cap." },
      { stage: "Rupture & thrombosis", detail: "Exposed collagen and tissue factor → platelet adhesion (GPIb–vWF), activation (TXA₂, ADP), aggregation (GPIIb/IIIa) → fibrin → occlusive thrombus." },
      { stage: "Wavefront of necrosis", detail: "Subendocardium dies first (~20–40 min), then necrosis spreads outward to become transmural over 3–6 h. Time is muscle." },
      { stage: "Loss of contraction", detail: "Ischaemic myocytes stop contracting within seconds (akinesis), so stroke volume and BP fall and SNS/RAAS activate." },
      { stage: "Complications", detail: "Arrhythmias (VF, heart block), RV failure, papillary muscle rupture (days 2–7), later remodelling and heart failure." },
    ],
    management: [
      { step: "Immediately", drug_class: "Aspirin 300 mg chewed + P2Y12 inhibitor (clopidogrel/ticagrelor)", mechanism: "Irreversible COX-1 inhibition (↓ TXA₂) + ADP-receptor block → dual antiplatelet therapy.", caution: "Bleeding; ask about dissection features first." },
      { step: "Reperfusion", drug_class: "Primary PCI (<120 min) or fibrinolysis (tenecteplase/streptokinase) if PCI is unavailable", mechanism: "Restores flow. A lytic converts plasminogen → plasmin → fibrin breakdown.", caution: "Lytic contraindications: prior ICH, recent stroke or surgery, active bleeding, suspected dissection. In many SSA hospitals, lysis is the realistic option." },
      { step: "Anticoagulate", drug_class: "Enoxaparin / UFH", mechanism: "Antithrombin-mediated factor Xa (± IIa) inhibition → prevents thrombus propagation.", caution: "Renal dosing of enoxaparin." },
      { step: "RV infarct physiology", drug_class: "IV fluids; AVOID nitrates and diuretics", mechanism: "The RV is preload-dependent; venodilators collapse LV filling.", caution: "Atropine for symptomatic bradycardia; pacing if high-grade block persists." },
      { step: "Secondary prevention", drug_class: "β-blocker, ACEi, high-intensity statin, (MRA if EF ≤40%)", mechanism: "↓ demand and arrhythmia, ↓ remodelling, plaque stabilisation.", caution: "Delay the β-blocker while bradycardic or hypotensive." },
    ],
    red_flags: ["Hypotension with clear lungs → RV infarct (fluids, no nitrates)", "New pansystolic murmur → papillary muscle rupture or VSD", "Complete heart block"],
    pearls: ["Inferior STEMI + hypotension: get V4R before giving GTN.", "Reciprocal changes in aVL help confirm the inferior STEMI.", "Diabetics may present with atypical or silent ischaemia."],
    mcq: [
      { q: "Which artery most often supplies the AV node?", options: ["LAD", "LCx", "RCA", "Left main"], answer: 2, explain: "Right-dominant circulation: the AV-nodal artery arises from the RCA at the crux." },
      { q: "In inferior STEMI with hypotension and clear lungs, which drug should be avoided?", options: ["Aspirin", "IV normal saline", "Glyceryl trinitrate", "Clopidogrel"], answer: 2, explain: "RV infarction is preload-dependent; nitrates cause profound hypotension." },
      { q: "Which layer of myocardium dies first after occlusion?", options: ["Epicardium", "Subendocardium", "Mid-wall equally", "Pericardium"], answer: 1, explain: "The wavefront of necrosis moves from subendocardium to epicardium." },
    ],
  },
  {
    source: "builtin", title: "Hypertensive intracerebral haemorrhage (left putamen)",
    vignette: "A 46-year-old man with untreated hypertension collapses at work with sudden headache, vomiting and weakness of the right arm and leg. He cannot find his words. GCS 13, BP 220/124, eyes deviated to the left. CT head: hyperdense 30 mL haematoma in the left putamen with surrounding oedema.",
    summary: "Years of uncontrolled hypertension cause lipohyalinosis and Charcot–Bouchard microaneurysms in the lenticulostriate arteries. One ruptures and bleeds into the putamen, compressing the internal capsule.",
    patient: { htn: 1, salt: 12, years: 10, nephron: 80, diabetes: 0, contractility: 1, volume: 3, ras: 0 },
    drugs: [], event: { ...NO_EVENT, stroke: "ich", strokeSite: "putamen", side: "L", volume: 30 }, scene: "brain", cut: false, sex: "m",
    findings: [{ organ: "eye", type: "inflammation", severity: 0.35, label: "Hypertensive retinopathy", note: "AV nipping and flame haemorrhages on fundoscopy." }],
    view_note: "The glass brain shows the lenticulostriate arteries (orange) arising from the MCA, with yellow Charcot–Bouchard microaneurysms (their number scales with modelled hyalinosis and years of hypertension). The haematoma lies lateral to the internal capsule (white). Turn on the section view for a CT-like axial slice.",
    symptoms: [
      { symptom: "Sudden severe headache and vomiting", mechanism: "A rapidly expanding mass raises intracranial pressure and stretches pain-sensitive meninges and vessels." },
      { symptom: "Right arm and leg weakness", mechanism: "The haematoma compresses or disrupts the corticospinal fibres in the posterior limb of the left internal capsule. The pyramids decussate, so weakness is contralateral." },
      { symptom: "Word-finding difficulty (aphasia)", mechanism: "The left hemisphere is language-dominant; oedema and disconnection affect perisylvian language networks." },
    ],
    signs: [
      { sign: "Eyes deviated to the left (toward the lesion)", mechanism: "Disruption of the left frontal eye field pathways leaves the intact right side driving gaze to the left." },
      { sign: "BP 220/124", mechanism: "Chronic hypertension plus the acute Cushing-type pressor response to raised ICP." },
      { sign: "Falling GCS", mechanism: "Haematoma expansion (often in the first 6 h), oedema, intraventricular extension and hydrocephalus." },
    ],
    investigations: [
      { test: "Non-contrast CT head", expected: "Hyperdense putaminal haematoma; volume ≈ A×B×C/2", why: "Distinguishes haemorrhage from infarct. Essential before any antithrombotic." },
      { test: "CT angiography (spot sign)", expected: "Contrast extravasation predicts expansion", why: "Risk stratification; excludes AVM or aneurysm in younger or atypical patients." },
      { test: "Coagulation, platelets, glucose, creatinine, HIV test", expected: "Usually normal", why: "Exclude coagulopathy; HIV is relevant in SSA (vasculopathy, opportunistic infection mimics)." },
      { test: "ECG, echo, urine ACR, fundoscopy", expected: "LVH, hypertensive retinopathy, albuminuria", why: "Target-organ damage confirms chronic hypertension." },
    ],
    differentials: [
      { dx: "Ischaemic stroke (MCA territory)", distinguishing: "Clinically indistinguishable; CT is needed. Headache and vomiting favour haemorrhage." },
      { dx: "Cerebral venous sinus thrombosis", distinguishing: "Younger, often women, peripartum or prothrombotic; haemorrhagic infarcts not in typical arterial territories." },
      { dx: "Space-occupying lesion (toxoplasmosis, tumour)", distinguishing: "Subacute course; ring enhancement; consider HIV status." },
    ],
    pathophysiology: [
      { stage: "Chronic hypertension", detail: "High pressure is transmitted directly to small, end-artery perforators (lenticulostriates arise at right angles from the high-pressure MCA)." },
      { stage: "Lipohyalinosis", detail: "Smooth-muscle loss and hyaline deposition weaken the vessel wall (the same process causes hyaline arteriolosclerosis in the kidney)." },
      { stage: "Charcot–Bouchard microaneurysms", detail: "Focal dilatations of 0.3–0.9 mm form in weakened perforators, mainly in the putamen, thalamus, pons and cerebellum." },
      { stage: "Rupture", detail: "Blood dissects through tissue; about one-third of haematomas expand within hours." },
      { stage: "Secondary injury", detail: "Perihaematomal oedema (thrombin, haemoglobin breakdown, iron) peaks at 3–7 days → mass effect, herniation." },
    ],
    management: [
      { step: "Airway & neuro observations", drug_class: "ABC, head up 30°", mechanism: "Protects the airway; improves venous drainage and lowers ICP.", caution: "Intubate if GCS ≤8 or the airway is threatened." },
      { step: "Lower BP early (within 1 h)", drug_class: "IV labetalol, nicardipine, or hydralazine; oral amlodipine/captopril if IV agents unavailable", mechanism: "Target SBP ~140 mmHg (avoid <110–130): ↓ haematoma expansion.", caution: "Avoid precipitous drops; monitor closely." },
      { step: "Reverse anticoagulation if present", drug_class: "Vitamin K + PCC/FFP (warfarin)", mechanism: "Replace clotting factors.", caution: "Not applicable here; check INR." },
      { step: "Avoid", drug_class: "Aspirin, heparin, thrombolysis", mechanism: "Would worsen bleeding.", caution: "This is why CT must precede stroke thrombolysis." },
      { step: "Long-term secondary prevention", drug_class: "ACEi/ARB + thiazide-like diuretic ± CCB", mechanism: "Sustained BP <130/80 cuts recurrence; RAAS blockade also protects the kidney.", caution: "Check K⁺ and creatinine; screen for adherence barriers and drug cost." },
    ],
    red_flags: ["Falling GCS or new pupil asymmetry → expansion or herniation", "Cerebellar haematoma >3 cm or hydrocephalus → neurosurgical decompression"],
    pearls: ["Hypertensive ICH occurs a decade or more earlier in many African cohorts than in Europe.", "The same arteriolopathy is visible in the kidney (hyaline arteriolosclerosis): look at the glomerulus scene.", "Volume ≥30 mL, GCS <9, IVH and age ≥80 feature in the ICH score."],
    mcq: [
      { q: "Charcot–Bouchard microaneurysms most typically arise from:", options: ["Middle meningeal artery", "Lenticulostriate arteries", "Basilar tip", "Anterior communicating artery"], answer: 1, explain: "Small deep perforators exposed to high MCA pressure develop lipohyalinosis and microaneurysms." },
      { q: "Left putaminal haemorrhage with eyes deviated to the left: the eyes look", options: ["Toward the hemiparesis", "Away from the lesion", "Toward the lesion", "Down and in"], answer: 2, explain: "Supratentorial lesions cause gaze deviation toward the side of the lesion, away from the weak limbs." },
      { q: "Which acute treatment is contraindicated?", options: ["Lowering SBP toward 140 mmHg", "Head elevation", "Alteplase", "Treating hyperglycaemia"], answer: 2, explain: "Thrombolysis is absolutely contraindicated in intracerebral haemorrhage." },
    ],
  },
  {
    source: "builtin", title: "Pulmonary TB with HIV co-infection (cavitating right upper lobe)",
    vignette: "A 34-year-old market trader in Livingstone has had a productive cough for 6 weeks, with night sweats, fevers and 7 kg weight loss. She tested HIV-positive 3 years ago but stopped ART after 4 months. Temp 38.2 °C, RR 24, SpO₂ 93%, oral thrush, bronchial breathing at the right apex, stony dullness and absent breath sounds at the left base. CD4 not yet known.",
    summary: "Reactivation of Mycobacterium tuberculosis in untreated HIV. CD4 T-cell loss weakens granuloma containment; caseous necrosis liquefies and drains into a bronchus to form an apical cavity, and a delayed hypersensitivity reaction in the pleura causes a lymphocytic exudate.",
    patient: { htn: 0, salt: 7, years: 0, nephron: 95, diabetes: 0, contractility: 1, volume: -5, ras: 0 },
    drugs: [], event: { ...NO_EVENT }, scene: "body", cut: false, sex: "f",
    findings: [
      { organ: "lung_RUL", type: "infection", severity: 0.8, site: "upper", label: "Cavitating TB", note: "Apical cavity with surrounding consolidation; GeneXpert positive." },
      { organ: "lung_LLL", type: "effusion", severity: 0.55, site: "lower", label: "TB pleural effusion", note: "Lymphocytic exudate, high ADA." },
      { organ: "tongue", type: "inflammation", severity: 0.4, label: "Oral candidiasis", note: "Marker of advanced immunosuppression (WHO stage 3)." },
    ],
    view_note: "The whole-body atlas spotlights the diseased organs: the right upper lobe cavity (lime), the left basal pleural effusion (blue) and oral thrush on the tongue. Tap a lung lobe for its anatomy, or switch Spotlight off to see the rest of the chest.",
    symptoms: [
      { symptom: "Productive cough for more than 2 weeks, sometimes haemoptysis", mechanism: "Caseous necrosis erodes into bronchi. Cavity walls carry bronchial arteries; Rasmussen aneurysms in them can bleed." },
      { symptom: "Night sweats and fevers", mechanism: "Macrophage TNF-α, IL-1 and IL-6 reset the hypothalamic set point; symptoms peak when cortisol is lowest at night." },
      { symptom: "Weight loss", mechanism: "TNF-α (cachectin) drives catabolism and anorexia; HIV adds enteropathy and a higher resting energy expenditure." },
      { symptom: "Pleuritic pain and breathlessness", mechanism: "Delayed-type hypersensitivity to mycobacterial antigen in the pleura raises capillary permeability; the exudate compresses the lower lobe." },
    ],
    signs: [
      { sign: "Bronchial breathing at the right apex", mechanism: "Consolidated lung around the cavity conducts large-airway sounds to the chest wall." },
      { sign: "Stony dullness, absent breath sounds at the left base", mechanism: "Pleural fluid damps vibration between lung and chest wall." },
      { sign: "Oral thrush", mechanism: "Loss of CD4 Th17 mucosal immunity allows Candida overgrowth." },
      { sign: "Fever, RR 24, SpO₂ 93%", mechanism: "Systemic inflammation plus V/Q mismatch from consolidation and lung compression." },
    ],
    investigations: [
      { test: "Sputum GeneXpert MTB/RIF Ultra", expected: "MTB detected; rifampicin resistance reported", why: "Rapid diagnosis and screen for rifampicin-resistant TB; first-line test in Zambia." },
      { test: "Urine TB-LAM", expected: "Positive when CD4 is low", why: "Point-of-care test for people with advanced HIV." },
      { test: "Chest X-ray", expected: "Right upper lobe cavity with consolidation; left pleural effusion", why: "Extent of disease and a baseline for response." },
      { test: "Diagnostic pleural tap", expected: "Straw-coloured lymphocytic exudate, high protein, high ADA", why: "Supports TB pleurisy; culture yield from fluid is low." },
      { test: "CD4, viral load, creatinine, ALT, Hb, serum CrAg", expected: "Advanced HIV likely (CD4 <200)", why: "Stages HIV, guides cotrimoxazole and cryptococcal screening, baseline for drug toxicity." },
    ],
    differentials: [
      { dx: "Bacterial pneumonia or lung abscess", distinguishing: "Shorter history, high fever, responds to antibiotics; abscess shows an air–fluid level." },
      { dx: "Pneumocystis pneumonia", distinguishing: "Dry cough, marked exertional desaturation, bilateral interstitial shadows; effusion is rare." },
      { dx: "Pulmonary Kaposi sarcoma", distinguishing: "Skin or palatal lesions, blood-stained effusion, nodular infiltrates." },
    ],
    pathophysiology: [
      { stage: "Primary infection", detail: "Inhaled droplet nuclei reach the alveoli; macrophages ingest bacilli, which block phagosome–lysosome fusion." },
      { stage: "Granuloma containment", detail: "IFN-γ from CD4 Th1 cells activates macrophages; epithelioid and giant cells wall off the bacilli (latent TB)." },
      { stage: "HIV erodes control", detail: "CD4 depletion and weaker TNF/IFN-γ signalling let bacilli multiply; TB risk rises many-fold, even early in HIV." },
      { stage: "Caseation and cavitation", detail: "Necrosis liquefies and drains into a bronchus, leaving an oxygen-rich cavity with huge bacillary loads (highly infectious). The apex has the highest V/Q and alveolar PO₂." },
      { stage: "Pleural hypersensitivity", detail: "A subpleural focus ruptures into the pleural space; antigen-driven lymphocytes produce an exudate." },
    ],
    management: [
      { step: "Start TB treatment", drug_class: "2HRZE / 4HR fixed-dose combination (rifampicin, isoniazid, pyrazinamide, ethambutol)", mechanism: "Rifampicin blocks bacterial DNA-dependent RNA polymerase; isoniazid (activated by KatG) inhibits mycolic-acid synthesis via InhA; pyrazinamide works in acidic compartments; ethambutol inhibits arabinosyl transferase.", caution: "Hepatotoxicity (H, R, Z): check ALT. Ethambutol optic neuritis. Rifampicin colours urine orange." },
      { step: "With isoniazid", drug_class: "Pyridoxine (vitamin B6)", mechanism: "Isoniazid depletes pyridoxal phosphate, causing peripheral neuropathy, more so in HIV and malnutrition.", caution: "" },
      { step: "Restart ART within 2 weeks of TB treatment", drug_class: "TDF/3TC/DTG, with dolutegravir 50 mg twice daily while on rifampicin", mechanism: "Integrase strand-transfer inhibitor; rifampicin induces UGT1A1 and CYP3A4 and halves dolutegravir exposure.", caution: "Watch for TB-IRIS after ART starts; defer ART in TB or cryptococcal meningitis." },
      { step: "Prophylaxis", drug_class: "Cotrimoxazole", mechanism: "Sequential folate-pathway block (dihydropteroate synthase + DHFR) prevents PCP, toxoplasmosis and bacterial infections.", caution: "Rash, cytopenias, hyperkalaemia." },
      { step: "Oral candidiasis", drug_class: "Fluconazole (or nystatin)", mechanism: "Inhibits fungal lanosterol 14α-demethylase, blocking ergosterol synthesis.", caution: "CYP inhibitor: check interactions." },
    ],
    red_flags: ["Massive haemoptysis", "Worsening after starting ART: TB-IRIS or drug resistance", "Jaundice or ALT >3× ULN with symptoms: stop hepatotoxic drugs", "Headache or neck stiffness: TB or cryptococcal meningitis"],
    pearls: ["In advanced HIV a normal chest X-ray does not exclude TB: use GeneXpert and urine LAM.", "Rifampicin is a strong inducer: double the dolutegravir dose and review hormonal contraception.", "Zambia is on WHO's high-burden lists for TB and TB/HIV; a large share of people with TB are also living with HIV."],
    mcq: [
      { q: "Rifampicin lowers dolutegravir levels mainly by:", options: ["Inhibiting CYP3A4", "Inducing UGT1A1 and CYP3A4", "Displacing it from albumin", "Blocking its renal secretion"], answer: 1, explain: "Enzyme induction lowers exposure; give dolutegravir 50 mg twice daily during rifampicin and for 2 weeks after." },
      { q: "Pyridoxine is co-prescribed with isoniazid to prevent:", options: ["Hepatitis", "Optic neuritis", "Peripheral neuropathy", "Hyperuricaemia"], answer: 2, explain: "Isoniazid depletes pyridoxal phosphate, a cofactor needed by neurons." },
      { q: "Which pleural fluid result best supports TB pleurisy?", options: ["Neutrophil-rich transudate", "Lymphocytic exudate with high ADA", "Protein <25 g/L", "pH >7.6"], answer: 1, explain: "A lymphocytic exudate with raised adenosine deaminase in a high-burden setting is treated as TB." },
      { q: "Reactivation TB favours the lung apices because:", options: ["Alveolar PO₂ is lowest there", "High V/Q gives the highest alveolar PO₂ for an obligate aerobe", "The apices have the most lymphatics", "Macrophages are absent there"], answer: 1, explain: "M. tuberculosis is an obligate aerobe; apical high V/Q and poorer lymphatic clearance favour growth." },
    ],
  },
];

export const EXAMPLE_PROMPTS = [
  "45-year-old woman, BP 190/120, severe headache, blurred vision, papilloedema and proteinuria",
  "28-year-old man from the Zambezi valley with painless haematuria and a thickened bladder wall on ultrasound",
  "52-year-old man with HBV, RUQ mass, weight loss and ascites; AFP 2,000",
  "Teenager with sickle cell disease, left upper quadrant pain and Hb falling to 5 g/dL",
  "70-year-old with sudden left face and arm weakness, neglect, AF, not anticoagulated",
  "55-year-old diabetic on lisinopril, started ibuprofen for knee pain, now K⁺ 6.4 and rising creatinine",
  "Young man with central chest pain at rest, troponin rising, ST depression V4–V6",
];

const PATIENT_RANGES: Record<keyof Patient, [number, number]> = {
  salt: [2, 15], nephron: [15, 110], diabetes: [0, 1], htn: [0, 1], ras: [0, 95], contractility: [0.3, 1.2], volume: [-25, 20], years: [0, 25],
};
const cl = (x: any, a: number, b: number, d: number) => { const n = Number(x); return isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const arr = (x: any) => (Array.isArray(x) ? x : []);
const str = (x: any) => (x == null ? "" : String(x));

const ALL_PARTS = new Set([...partIds("f"), ...partIds("m")]);
const ALL_BASES = new Set([...ALL_PARTS].map((p) => p.replace(/_(L|R)$/, "")));
const SITE_SET: LesionSite[] = ["diffuse", "upper", "lower", "anterior", "posterior", "medial", "lateral", "central"];
const normOrgan = (o: any): string | null => {
  let t = String(o ?? "").trim().replace(/\s+/g, "_"); if (!t) return null;
  if (ALL_PARTS.has(t) || ALL_BASES.has(t)) return t;
  t = t.toLowerCase().replace(/_(l|r)$/, (m) => m.toUpperCase());
  if (ALL_PARTS.has(t) || ALL_BASES.has(t)) return t;
  const lab = Object.entries(CATALOG).find(([, v]) => v.label.toLowerCase() === String(o).toLowerCase());
  return lab ? lab[0] : null;
};
export const ORGAN_ID_LIST = [...ALL_BASES].join(", ");

function sanitize(j: any, vignette: string): StudyGuide {
  const patient: Partial<Patient> = {};
  (Object.keys(PATIENT_RANGES) as (keyof Patient)[]).forEach((k) => { if (j?.patient?.[k] != null) patient[k] = cl(j.patient[k], PATIENT_RANGES[k][0], PATIENT_RANGES[k][1], 0); });
  const e = j?.event ?? {};
  const event: ClinicalEvent = {
    cardiac: ["none", "angina", "nstemi", "stemi"].includes(e.cardiac) ? e.cardiac : "none",
    artery: ["lad", "lcx", "rca"].includes(e.artery) ? e.artery : "lad",
    stenosis: cl(e.stenosis, 0, 100, 0), lesionSite: cl(e.lesionSite, 0, 1, 0.2),
    stroke: ["none", "ich", "lacunar", "mca", "aca", "pca"].includes(e.stroke) ? e.stroke : "none",
    strokeSite: ["putamen", "thalamus", "pons", "cerebellum", "capsule"].includes(e.strokeSite) ? e.strokeSite : "putamen",
    side: e.side === "R" ? "R" : "L", volume: cl(e.volume, 2, 120, 25),
  };
  const findings: BodyFinding[] = arr(j?.body_findings ?? j?.findings).map((f: any) => {
    const organ = normOrgan(f?.organ); if (!organ || !LESION_TYPES.includes(f?.type)) return null;
    return { organ, type: f.type, severity: cl(f.severity, 0.1, 1, 0.6), site: SITE_SET.includes(f.site) ? f.site : undefined, label: str(f.label).slice(0, 60) || f.type, note: str(f.note).slice(0, 200) || undefined } as BodyFinding;
  }).filter(Boolean).slice(0, 10) as BodyFinding[];
  const scene: SceneName = ["body", "heart", "brain", "glomerulus", "nephron"].includes(j?.scene) ? j.scene : findings.length ? "body" : event.stroke !== "none" ? "brain" : event.cardiac !== "none" ? "heart" : "body";
  const sex: "f" | "m" = j?.sex === "m" || j?.sex === "male" ? "m" : "f";
  return {
    source: "ai", title: str(j?.title) || "Clinical scenario", summary: str(j?.summary), vignette,
    patient, drugs: arr(j?.drugs).filter((d: any) => (DRUG_ORDER as string[]).includes(d)), event, scene, cut: !!j?.cut, sex, findings,
    view_note: str(j?.view_note),
    symptoms: arr(j?.symptoms).map((s: any) => ({ symptom: str(s.symptom), mechanism: str(s.mechanism) })),
    signs: arr(j?.signs).map((s: any) => ({ sign: str(s.sign), mechanism: str(s.mechanism) })),
    investigations: arr(j?.investigations).map((s: any) => ({ test: str(s.test), expected: str(s.expected), why: str(s.why) })),
    differentials: arr(j?.differentials).map((s: any) => ({ dx: str(s.dx ?? s), distinguishing: str(s.distinguishing) })),
    pathophysiology: arr(j?.pathophysiology).map((s: any) => ({ stage: str(s.stage ?? ""), detail: str(s.detail ?? s) })),
    management: arr(j?.management).map((s: any) => ({ step: str(s.step), drug_class: str(s.drug_class), mechanism: str(s.mechanism), caution: str(s.caution) })),
    red_flags: arr(j?.red_flags).map(str), pearls: arr(j?.pearls).map(str),
    mcq: arr(j?.mcq).filter((m: any) => Array.isArray(m?.options) && m.options.length >= 2).map((m: any) => ({ q: str(m.q), options: m.options.map(str), answer: cl(m.answer, 0, m.options.length - 1, 0), explain: str(m.explain) })),
  };
}

const SETUP_SCHEMA = `Return ONLY a JSON object (no markdown fences, no commentary) with this exact shape:
{
 "title": string (short diagnosis-style title),
 "summary": string (2-3 sentences: the unifying mechanism),
 "patient": {"salt": g/day 2-15, "nephron": % functioning nephron mass 15-110 (100 normal), "diabetes": 0-1 (diabetic hyperfiltration state), "htn": 0-1 (essential hypertension drive; 0.5 ~ stage 1, 1 ~ severe), "ras": renal artery stenosis % 0-95, "contractility": LV contractility 0.3-1.2 (1 normal; 0.5 ~ HFrEF), "volume": ECF volume change % -25..20, "years": disease duration 0-25},
 "drugs": array of drug classes the patient is CURRENTLY taking, chosen only from ["acei","arb","thiazide","loop","ccb","bb","mra","sglt2","nsaid"],
 "event": {"cardiac": "none"|"angina"|"nstemi"|"stemi", "artery": "lad"|"lcx"|"rca", "stenosis": 0-100, "lesionSite": 0 (proximal) to 1 (distal),
           "stroke": "none"|"ich"|"lacunar"|"mca"|"aca"|"pca", "strokeSite": "putamen"|"thalamus"|"pons"|"cerebellum"|"capsule", "side": "L"|"R" (patient's side of the LESION), "volume": haematoma mL},
 "sex": "f"|"m" (patient's sex; "f" if not stated),
 "body_findings": [{"organ": organ id, "type": one of ${JSON.stringify(LESION_TYPES)}, "severity": 0.1-1, "site": "diffuse"|"upper"|"lower"|"anterior"|"posterior"|"medial"|"lateral"|"central", "label": short lesion name (2-4 words), "note": one short sentence}] (1-6 key lesions placed where the scenario puts them, shown on a 3D whole-body atlas; use the patient's anatomical side with _L/_R for paired organs, a base id for both sides. Do NOT add coronary/stroke/LVH/CKD findings that the event and patient settings already produce),
 "scene": "body"|"heart"|"brain"|"glomerulus"|"nephron" ("body" = whole-body atlas with the findings; choose heart/brain/glomerulus/nephron only when the case is mainly about that organ's internal detail),
 "cut": boolean (body: true = coronal cut-away; heart: true = cut-away showing chambers/LVH; brain: true = axial section),
 "view_note": string (what the learner should look at in the 3D view),
 "symptoms": [{"symptom","mechanism"}] (4-5; mechanism = concise cellular/physiological explanation, 1-2 sentences),
 "signs": [{"sign","mechanism"}] (3-5),
 "pathophysiology": [{"stage","detail"}] (5-6 ordered steps from cause to clinical picture),
 "red_flags": [string] (2-4)
}`;

const TEACH_SCHEMA = `Return ONLY a JSON object (no markdown fences, no commentary) with this exact shape:
{
 "investigations": [{"test","expected","why"}] (4-6),
 "differentials": [{"dx","distinguishing"}] (3-5),
 "management": [{"step","drug_class","mechanism","caution"}] (4-6; receptor/channel-level mechanism, 1-2 sentences each),
 "pearls": [string] (3-4 exam/clinical pearls),
 "mcq": [{"q","options":[4 strings],"answer": index 0-3,"explain"}] (4 single-best-answer questions)
}`;

const ROLE = `You are an expert AI tutor, an expert anatomy, clinical pharmacology and pathophysiology tutor writing a study guide for medical students and junior doctors in sub-Saharan Africa (e.g. Zambia). Where truly relevant, mention locally important points (HIV, APOL1 kidney disease, rheumatic heart disease, earlier-onset hypertensive stroke, essential-medicines availability, limited CT/PCI access). Be accurate and specific; mechanisms must be correct at the receptor/channel/cellular level. Keep each text field concise. Educational use only. Output valid JSON only.`;

/** Parse JSON from model text; tolerates fences, leading prose and truncation at the end. */
export function parseLooseJson(text: string): any {
  let t = text.replace(/```(?:json)?/gi, "").trim();
  const a = t.indexOf("{"); if (a < 0) throw new Error("no JSON object in reply");
  t = t.slice(a);
  try { return JSON.parse(t.slice(0, t.lastIndexOf("}") + 1)); } catch { /* repair below */ }
  // Repair a truncated object: walk the text, track open strings/brackets, cut to last complete value, close brackets.
  const stack: string[] = []; let inStr = false, esc = false, lastSafe = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") { stack.pop(); lastSafe = i + 1; }
    else if (c === ",") lastSafe = i;
  }
  let cut = t.slice(0, lastSafe).replace(/,\s*$/, "");
  const st: string[] = []; inStr = false; esc = false;
  for (const c of cut) {
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === "{" || c === "[") st.push(c === "{" ? "}" : "]"); else if (c === "}" || c === "]") st.pop();
  }
  cut += st.reverse().join("");
  return JSON.parse(cut);
}

async function callJson(prompt: string, onChars: (n: number) => void): Promise<any> {
  let text = "";
  await anthropicStream({ system: ROLE, messages: [{ role: "user", content: prompt }], max_tokens: 4096 }, (chunk: string) => { text += chunk; onChars(text.length); });
  return parseLooseJson(text);
}

export async function envision(vignette: string, onProgress?: (msg: string) => void): Promise<StudyGuide> {
  const chars = [0, 0];
  const tick = () => onProgress?.(`Writing the study guide… ${Math.round((chars[0] + chars[1]) / 100) / 10}k characters`);
  const setupP = callJson(`Map this scenario onto the 3D whole-body atlas and the cardiorenal simulator, and explain it. If the scenario describes an acute coronary event set event.cardiac; if a stroke set event.stroke; otherwise leave both "none". Hypertensive haemorrhage is "ich" with a deep site; a small deep infarct with pure motor/sensory signs is "lacunar". For cases outside the cardiorenal system, keep patient settings near normal and place the lesions with body_findings.

${SETUP_SCHEMA}

Valid organ ids (add _L or _R to paired ones such as kidney, lung lobes are already sided): ${ORGAN_ID_LIST}

Scenario: """${vignette}"""`, (n) => { chars[0] = n; tick(); });
  const teachP = callJson(`For the clinical scenario below, write the investigations, differentials, management, pearls and quiz parts of a study guide.

${TEACH_SCHEMA}

Scenario: """${vignette}"""`, (n) => { chars[1] = n; tick(); });
  const [setupR, teachR] = await Promise.allSettled([setupP, teachP]);
  if (setupR.status === "rejected") {
    const m = String((setupR.reason as any)?.message ?? setupR.reason);
    throw new Error(/HTTP 4\d\d/.test(m) ? `The AI service rejected the request (${m}).` : /JSON/i.test(m) ? "The reply could not be read as a study guide. Please press Envision again." : `Could not reach the AI tutor: ${m}`);
  }
  const merged = { ...setupR.value, ...(teachR.status === "fulfilled" ? teachR.value : {}) };
  const g = sanitize(merged, vignette);
  if (teachR.status === "rejected") g.pearls = [...g.pearls, "Part of this guide (investigations, management, quiz) could not be generated; press Envision again to complete it."];
  return g;
}

// ── Scenario input card ──
export function ScenarioCard({ onApply, current }: { onApply: (g: StudyGuide) => void; current: StudyGuide | null }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [t0, setT0] = useState(0); const [el, setEl] = useState(0); const [prog, setProg] = useState("");
  const [lastText, setLastText] = useState("");
  const run = useRun(async () => {
    setErr(null); setT0(Date.now()); setEl(0); setProg("Reading the scenario…"); setLastText(text.trim());
    try { onApply(await envision(text.trim(), setProg)); setProg(""); }
    catch (e: any) { setErr(String(e?.message ?? e)); setProg(""); }
  });
  useEffect(() => { if (!run.running) return; const id = setInterval(() => setEl(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(id); }, [run.running, t0]);
  return (
    <Panel eyebrow="Present a case" title="What is the patient's story?" icon={<Sparkles size={16} />} accent={T.gold}>
      <p className="text-sm mb-3" style={{ color: T.muted, lineHeight: 1.55 }}>Write it the way you would present on a ward round. The AI tutor builds the patient, places each lesion on the right organ of the 3D body and writes a full study guide with a quiz.</p>
      <Textarea label="Scenario" value={text} onChange={setText} rows={4} placeholder="e.g. 52-year-old man with long-standing hypertension, sudden crushing chest pain, sweating, ST elevation V1–V4" />
      <div className="crl-eyebrow mt-3 mb-1" style={{ color: T.muted }}>Try one</div>
      <div className="flex flex-wrap gap-2">
        {EXAMPLE_PROMPTS.map((p) => <button key={p} onClick={() => setText(p)} className="crl-chipbtn" style={{ textAlign: "left" }}>{p.length > 52 ? p.slice(0, 50) + "…" : p}</button>)}
      </div>
      <div className="mt-3">
        <RunButton onClick={run} phase={run.running ? "running" : "idle"} elapsedSeconds={el} disabled={text.trim().length < 8}>Envision this case</RunButton>
      </div>
      {run.running && prog && <div className="text-xs mt-2" style={{ color: "#6b665e" }}>{prog} (usually 20–60 s)</div>}
      {err && <div className="mt-2"><Banner variant="warning">{err}{lastText ? " Your scenario text is kept above." : ""}</Banner></div>}
      {current?.source === "ai" && !run.running && !err && <div className="text-xs mt-2" style={{ color: T.teal, fontWeight: 600 }}>Loaded: {current.title}. Open the Study tab for the guide.</div>}
      {run.running && <div className="mt-3 flex flex-col gap-2"><div className="crl-skel" style={{ height: 12, width: "80%" }} /><div className="crl-skel" style={{ height: 12, width: "60%" }} /><div className="crl-skel" style={{ height: 12, width: "70%" }} /></div>}
      <div className="crl-eyebrow mt-4 mb-2" style={{ color: T.muted }}>Or open a ready-made case (works offline)</div>
      <CaseTiles onApply={onApply} current={current} />
    </Panel>
  );
}

export function CaseTiles({ onApply, current }: { onApply: (g: StudyGuide) => void; current: StudyGuide | null }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      {BUILTIN.map((g) => {
        const on = current?.title === g.title; const brain = g.event.stroke !== "none"; const body = g.scene === "body";
        const col = body ? T.teal : brain ? T.violet : T.crimson;
        return (
          <button key={g.title} onClick={() => onApply(g)} aria-pressed={on}
            style={{ textAlign: "left", display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 12, cursor: "pointer",
              border: `1px solid ${on ? col : T.line}`, background: on ? col + "0d" : "#fff", transition: "all .15s" }}>
            <span style={{ width: 30, height: 30, borderRadius: 9, background: col + "18", color: col, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              {body ? <Wind size={15} /> : brain ? <Zap size={15} /> : g.event.cardiac !== "none" ? <Siren size={15} /> : <HeartPulse size={15} />}
            </span>
            <span className="min-w-0" style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: T.ink }}>{g.title}</span>
              <span style={{ display: "block", fontSize: 12, color: T.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{g.vignette}</span>
            </span>
            <ArrowRight size={15} color={T.muted} />
          </button>
        );
      })}
    </div>
  );
}

// ── Manual event controls ──
export function EventCard({ ev, onChange }: { ev: ClinicalEvent; onChange: (e: ClinicalEvent) => void }) {
  const set = (p: Partial<ClinicalEvent>) => onChange({ ...ev, ...p });
  return (
    <Panel eyebrow="Acute event" title="Coronary or cerebrovascular lesion" icon={<Siren size={16} />} accent={T.violet}>
      <div className="flex flex-col gap-3">
        <Select label="Coronary event" value={ev.cardiac} onChange={(v) => set({ cardiac: v as any, stenosis: v === "stemi" ? 100 : v === "nstemi" ? 90 : v === "angina" ? 75 : 0 })}
          options={[{ value: "none", label: "None" }, { value: "angina", label: "Stable angina (fixed stenosis)" }, { value: "nstemi", label: "NSTEMI (subendocardial)" }, { value: "stemi", label: "STEMI (transmural)" }]} />
        {ev.cardiac !== "none" && <>
          <FilterChips options={[{ value: "lad", label: "LAD" }, { value: "lcx", label: "LCx" }, { value: "rca", label: "RCA" }]} value={ev.artery} onChange={(v: any) => set({ artery: v })} />
          <Slider label="Lesion position (proximal → distal)" min={0} max={1} step={0.05} decimals={2} value={ev.lesionSite} onChange={(v) => set({ lesionSite: v })} />
          {ev.cardiac === "angina" && <Slider label="Stenosis" unit="%" min={40} max={95} step={5} decimals={0} value={ev.stenosis} onChange={(v) => set({ stenosis: v })} />}
        </>}
        <Select label="Stroke" value={ev.stroke} onChange={(v) => set({ stroke: v as any })}
          options={[{ value: "none", label: "None" }, { value: "ich", label: "Intracerebral haemorrhage" }, { value: "lacunar", label: "Lacunar infarct" }, { value: "mca", label: "MCA territory infarct" }, { value: "aca", label: "ACA territory infarct" }, { value: "pca", label: "PCA territory infarct" }]} />
        {ev.stroke !== "none" && <>
          {ev.stroke !== "pca" && ev.stroke !== "aca" && ev.stroke !== "mca" && ev.stroke === "ich" &&
            <Select label="Site" value={ev.strokeSite} onChange={(v) => set({ strokeSite: v as any })}
              options={[{ value: "putamen", label: "Putamen (most common)" }, { value: "thalamus", label: "Thalamus" }, { value: "pons", label: "Pons" }, { value: "cerebellum", label: "Cerebellum" }]} />}
          {!(ev.stroke === "ich" && ev.strokeSite === "pons") && <FilterChips options={[{ value: "L", label: "Left hemisphere" }, { value: "R", label: "Right hemisphere" }]} value={ev.side} onChange={(v: any) => set({ side: v })} />}
          {ev.stroke === "ich" && <Slider label="Haematoma volume" unit="mL" min={3} max={80} step={1} decimals={0} value={ev.volume} onChange={(v) => set({ volume: v })} />}
        </>}
        <p className="text-xs" style={{ color: "#6b665e", lineHeight: 1.5 }}>STEMI/NSTEMI lower LV contractility in proportion to the territory at risk (LAD ≈45%, RCA ≈30%, LCx ≈25% of LV mass). Haemorrhagic and MCA strokes add an acute pressor response.</p>
      </div>
    </Panel>
  );
}

// ── Study guide ──
type Tab = "overview" | "symptoms" | "tests" | "mechanism" | "management" | "quiz" | "tutor";
const H = ({ children }: { children: React.ReactNode }) => <div className="text-sm font-semibold mt-3 mb-1">{children}</div>;
const Row = ({ a, b, c, color = "#c2410c" }: { a: string; b: string; c?: string; color?: string }) => (
  <div style={{ borderLeft: `3px solid ${color}`, paddingLeft: 10, marginBottom: 10 }}>
    <div className="text-sm font-semibold">{a}</div>
    <div className="text-sm" style={{ lineHeight: 1.55 }}>{b}</div>
    {c && <div className="text-xs mt-1" style={{ color: "#6b665e", lineHeight: 1.5 }}>{c}</div>}
  </div>
);

export function StudyGuideCard({ guide, liveContext, onClose, onQuiz }: { guide: StudyGuide; liveContext: string; onClose: () => void; onQuiz?: (score: number, total: number) => void }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [chat, setChat] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setAnswers({}); setChat([]); setTab("overview"); }, [guide.title]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [chat]);
  const score = guide.mcq.reduce((n, m, i) => n + (answers[i] === m.answer ? 1 : 0), 0);
  const nAns = Object.keys(answers).length;
  useEffect(() => { if (guide.mcq.length && nAns === guide.mcq.length) onQuiz?.(score, guide.mcq.length); /* eslint-disable-next-line */ }, [nAns]);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const hist = [...chat, { role: "user" as const, content: question }];
    setChat([...hist, { role: "assistant", content: "" }]); setQ(""); setBusy(true);
    const ctx = `You are an expert AI tutor, a patient, precise clinical pharmacology tutor. Answer the learner's question about this case in clear, detailed but focused prose (use short paragraphs or bullet points; explain mechanisms at the receptor/cellular level; be accurate; note when something depends on local guidelines). Educational use only.

CASE: ${guide.title}
VIGNETTE: ${guide.vignette}
SUMMARY: ${guide.summary}
LIVE SIMULATOR STATE: ${liveContext}`;
    try {
      const messages = hist.map((m, i) => (i === 0 ? { role: m.role, content: ctx + "\n\nQUESTION: " + m.content } : m));
      await anthropicStream({ messages, max_tokens: 1500 }, (chunk: string) =>
        setChat((c) => { const n = [...c]; n[n.length - 1] = { role: "assistant", content: n[n.length - 1].content + chunk }; return n; }));
    } catch (e: any) {
      setChat((c) => { const n = [...c]; n[n.length - 1] = { role: "assistant", content: "Sorry, the tutor is unavailable right now (" + (e?.message ?? e) + ")." }; return n; });
    } finally { setBusy(false); }
  };

  return (
    <Panel eyebrow={guide.source === "ai" ? "Study guide · your scenario" : "Study guide · built-in case"} title={guide.title} icon={<BookOpen size={16} />} accent={T.teal}
      actions={<Button size="sm" variant="ghost" onClick={onClose}>Close</Button>}>
      <div className="mb-4">
        <TabBar<Tab> wrap value={tab} onChange={setTab} param="guideTab" tabs={[
          { key: "overview", label: "Overview", accent: T.teal },
          { key: "symptoms", label: "Symptoms & signs", accent: T.crimson, badge: <Badge>{guide.symptoms.length + guide.signs.length}</Badge> },
          { key: "mechanism", label: "Mechanism", accent: T.gold },
          { key: "tests", label: "Investigations", accent: "#15803d" },
          { key: "management", label: "Management", accent: T.blue },
          { key: "quiz", label: "Quiz", accent: T.violet, badge: nAns ? <Badge tone={nAns === guide.mcq.length ? (score === guide.mcq.length ? "ok" : "warn") : "info"}>{score}/{guide.mcq.length}</Badge> : guide.mcq.length ? <Badge tone="info">{guide.mcq.length}</Badge> : undefined },
          { key: "tutor", label: "Ask the tutor", accent: T.gold, badge: chat.length ? <Badge tone="info">{Math.ceil(chat.length / 2)}</Badge> : undefined },
        ]} />
      </div>
      <div key={tab} className="crl-fade">
      {tab === "overview" && <div>
        <div className="p-3 rounded-lg text-sm" style={{ background: "#f6f3ec", lineHeight: 1.55, fontStyle: "italic" }}>{guide.vignette}</div>
        <H>In one paragraph</H><p className="text-sm" style={{ lineHeight: 1.6 }}>{guide.summary}</p>
        {guide.view_note && <><H>What to look at in 3D</H><p className="text-sm" style={{ lineHeight: 1.6 }}>{guide.view_note}</p></>}
        {guide.red_flags.length > 0 && <><H>Red flags</H>{guide.red_flags.map((r, i) => <div key={i} className="text-sm mb-1">🚩 {r}</div>)}</>}
        {guide.pearls.length > 0 && <><H>Pearls</H>{guide.pearls.map((r, i) => <div key={i} className="text-sm mb-1">💡 {r}</div>)}</>}
        <p className="text-xs mt-3" style={{ color: "#8a857c" }}>{guide.source === "ai" ? "Generated by the AI tutor from your scenario; verify against your local guidelines." : "Built-in illustrative case."} For education, not clinical decisions.</p>
      </div>}
      {tab === "symptoms" && <div>
        <H>Symptoms: why the patient feels this</H>{guide.symptoms.map((s, i) => <Row key={i} a={s.symptom} b={s.mechanism} />)}
        <H>Signs: why the examination shows this</H>{guide.signs.map((s, i) => <Row key={i} a={s.sign} b={s.mechanism} color="#1565c0" />)}
      </div>}
      {tab === "mechanism" && <div>
        {guide.pathophysiology.map((s, i) => (
          <div key={i} className="flex gap-3 mb-3">
            <div style={{ minWidth: 26, height: 26, borderRadius: 13, background: "#c2410c", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 }}>{i + 1}</div>
            <div><div className="text-sm font-semibold">{s.stage}</div><div className="text-sm" style={{ lineHeight: 1.55 }}>{s.detail}</div></div>
          </div>
        ))}
        {guide.differentials.length > 0 && <><H>Differential diagnosis</H>{guide.differentials.map((d, i) => <Row key={i} a={d.dx} b={d.distinguishing} color="#6a1b9a" />)}</>}
      </div>}
      {tab === "tests" && <div>{guide.investigations.map((s, i) => <Row key={i} a={s.test} b={`Expected: ${s.expected}`} c={s.why} color="#2e7d32" />)}</div>}
      {tab === "management" && <div>{guide.management.map((m, i) => (
        <div key={i} style={{ borderLeft: "3px solid #1565c0", paddingLeft: 10, marginBottom: 12 }}>
          <div className="text-xs" style={{ color: "#6b665e", textTransform: "uppercase", letterSpacing: 0.4 }}>{m.step}</div>
          <div className="text-sm font-semibold">{m.drug_class}</div>
          <div className="text-sm" style={{ lineHeight: 1.55 }}><strong>Mechanism:</strong> {m.mechanism}</div>
          {m.caution && <div className="text-xs mt-1" style={{ color: "#a33" }}><strong>Caution:</strong> {m.caution}</div>}
        </div>))}
        <p className="text-xs" style={{ color: "#6b665e" }}>Try the regimen: prescribe the classes on the right and watch the 3D organ, BP, K⁺ and eGFR respond.</p>
      </div>}
      {tab === "quiz" && <div>
        {guide.mcq.map((m, i) => (
          <div key={i} className="mb-4">
            <div className="text-sm font-semibold mb-1">{i + 1}. {m.q}</div>
            <div className="flex flex-col gap-1">
              {m.options.map((o, j) => {
                const chosen = answers[i]; const done = chosen != null; const right = j === m.answer;
                const bg = !done ? "#fff" : right ? "#e8f5e9" : chosen === j ? "#ffebee" : "#fff";
                return <button key={j} disabled={done} onClick={() => setAnswers((a) => ({ ...a, [i]: j }))}
                  style={{ textAlign: "left", border: "1px solid #e4dfd5", borderRadius: 8, padding: "6px 10px", background: bg, cursor: done ? "default" : "pointer", fontSize: 14 }}>
                  {String.fromCharCode(65 + j)}. {o} {done && right ? "✓" : done && chosen === j ? "✗" : ""}</button>;
              })}
            </div>
            {answers[i] != null && <div className="text-xs mt-1" style={{ color: "#4a463f", lineHeight: 1.5 }}>{m.explain}</div>}
          </div>
        ))}
        {Object.keys(answers).length === guide.mcq.length && guide.mcq.length > 0 && <div className="flex items-center gap-2"><Pill variant={score === guide.mcq.length ? "success" : "warning"}>Score {score}/{guide.mcq.length}</Pill><Button size="sm" variant="ghost" onClick={() => setAnswers({})}>Retry</Button></div>}
      </div>}
      {tab === "tutor" && <div>
        <div style={{ maxHeight: 380, overflowY: "auto" }} className="flex flex-col gap-2 mb-2">
          {chat.length === 0 && <div className="text-xs" style={{ color: "#6b665e" }}>Ask anything about this case. The tutor sees the scenario and the live simulator state (BP, eGFR, EF, drugs, timeline year).
            <div className="flex flex-wrap gap-1 mt-2">{["Why does this drug help here?", "What happens if we add an NSAID?", "Explain the ECG changes", "What would I see at autopsy?"].map((s) => <button key={s} onClick={() => ask(s)} style={{ border: "1px solid #e4dfd5", borderRadius: 999, padding: "2px 8px", background: "#fffdf8", cursor: "pointer" }}>{s}</button>)}</div></div>}
          {chat.map((m, i) => (
            <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "92%", background: m.role === "user" ? "#1565c0" : "#f6f3ec", color: m.role === "user" ? "#fff" : "#2b2925", borderRadius: 10, padding: "6px 10px", fontSize: 14, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
              {m.content || (busy ? "…" : "")}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div className="flex gap-2 items-end">
          <div className="flex-1"><Textarea label="Your question" value={q} onChange={setQ} rows={2} /></div>
          <Button variant="primary" size="sm" onClick={() => ask(q)} disabled={busy || !q.trim()}><Send size={14} /> Ask</Button>
        </div>
      </div>}
      </div>
    </Panel>
  );
}
