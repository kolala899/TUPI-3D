# Pharmacology window — design and model notes

Added to **CardioRenal 3D Pharmacology Lab** as a new **Pharm** tab, plus a change that runs
through the whole app: the simulator is now **dose-dependent** rather than drug-on/drug-off.

## 1. What changed in the simulator

`simulate()`, `trajectory()` and `safetyAlerts()` now accept either a `Set<DrugKey>` (as before,
= full reference dose) or a `Map<DrugKey, number>` of **effect levels**, where

- `0` = not prescribed,
- `1.0` = the reference dose in a reference patient (the effect the model was calibrated to),
- `>1` = accumulation or supratherapeutic dosing, `<1` = a sub-therapeutic dose.

Every drug term in the model was rewritten so the effect interpolates with the level: multiplicative
terms become `1 + level × (full − 1)`, additive terms are scaled by `level`. Nothing else about the
cardiorenal physiology changed, so all existing cases behave identically at standard doses.

## 2. PK engine (`src/pkpd.ts`)

One-compartment model, first-order absorption, linear elimination, superposed over the dosing
interval, with an **effect compartment** (`ke0`) for drugs whose effect lags their plasma level.

- Reference clearance is derived from the quoted half-life in a 75 kg, eGFR 100 adult.
- Clearance is split into a **renal** path (scaled by this patient's eGFR) and a **non-renal** path
  (scaled by hepatic impairment and age), weighted by the fraction excreted unchanged (`fe`).
- Volume of distribution scales with body weight.
- **Free fraction** rises as albumin falls — material for the 99%-bound drugs (furosemide, losartan,
  ibuprofen).
- **Bioavailability** falls with gut-wall oedema for oral furosemide; the IV route removes first-pass loss.
- **Luminal delivery factor** for the drugs that act from inside the tubule (thiazide, loop): the same
  plasma level produces less effect as eGFR falls, and for furosemide as albumin falls. This is why the
  app tells you to *increase* the loop dose in CKD while *decreasing* RAAS-blocker doses.
- Outputs: Cmax, Cmin, Cavg, Tmax, half-life in this patient, time to steady state, accumulation index,
  peak–trough fluctuation, AUC24.

The feedback loop is closed: eGFR comes out of the cardiorenal simulator and feeds back into clearance,
settled in two passes each render.

## 3. PD engine

Sigmoid Emax (Hill) on the effect-site concentration, with **separate curves for benefit and harm**:

- `EC50` is back-calculated so that the reference dose in a reference patient produces the
  class-specific fraction of Emax (`fracAtRef`), which keeps the existing calibration exact.
- The adverse curve uses a lower EC50 and a steeper Hill coefficient, so harm outruns benefit above the
  standard dose — the central teaching point of the dose–response panel.
- Furosemide uses a steep Hill (3.0) to reproduce its threshold-and-ceiling behaviour; SGLT2 inhibitors
  use a flat curve to reproduce their flat dose–response.

## 4. Drug data

One representative agent per class, with full ADME, target, mechanism chain, dose-dependent adverse
effects, monitoring, interactions, special populations, pharmacogenomics and clinical pearls:

| Class | Agent modelled | Teaching point carried by the PK |
|---|---|---|
| ACE inhibitor | Enalapril 10 mg bd | Prodrug activated in the liver; 88% renal, accumulates in CKD |
| ARB | Losartan 50 mg od | CYP2C9 → active E-3174; biliary clearance, no renal dose change |
| CCB | Amlodipine 5 mg od | Vd 21 L/kg, t½ 40 h → steady state takes a week |
| Thiazide | HCTZ 25 mg od | Acts from the lumen; fades as eGFR falls |
| Loop | Furosemide 40 mg bd (PO/IV) | Erratic oral F, gut oedema, albumin-dependent secretion, threshold + ceiling |
| MRA | Spironolactone 25 mg od | Effect lives in long-lived active metabolites; nuclear receptor lag |
| SGLT2 | Dapagliflozin 10 mg od | Flat dose, UGT metabolism, glycosuria tracks filtered load |
| Beta-blocker | Bisoprolol 5 mg od | 50:50 hepatic/renal clearance — the cardiorenal-friendly β-blocker |
| NSAID | Ibuprofen 400 mg tds | Short t½, prostaglandin-dependent harm, triple whammy |

## 5. The Pharm tab

1. **Prescription console** — class, dose, frequency, route; flags doses above the licensed maximum.
2. **PK panel** — Cmax/Cmin/half-life/steady state, concentration–time curve (24 h / 3 days / to steady
   state) with the effect-site curve and the EC50 line, the ADME journey with "show in body" links to
   duodenum, aorta, liver and kidney, clearance split bars, and an explicit list of why this patient
   differs from the textbook one (each modifier with its multiplier).
3. **Body factors** — weight, age, albumin, hepatic impairment, congestion; eGFR comes from the simulator.
4. **PD panel** — % of maximum effect, effect level vs standard dose, adverse-effect exposure index, and
   the dose–response curve with benefit and harm plotted against the current dose.
5. **Mechanism chain** — receptor → cell → organ → patient, each step linked to the 3D body, ending in the
   live simulator numbers at that dose.
6. **Dose-dependent adverse effects** — risk meters driven by the adverse curve and patient modifiers.
7. **Interactions** with whatever else is prescribed, and **condition-specific PK/PD notes**.
8. **Tutor** — Co-scientist answers questions with the live kinetics, dose and simulator state in context.

Teaching model throughout: reduced-order PK/PD with textbook point estimates. Not a dosing calculator.
