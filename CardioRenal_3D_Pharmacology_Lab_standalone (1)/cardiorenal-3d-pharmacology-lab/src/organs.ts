// Anatomical heart and brain scenes built from BodyParts3D meshes (scan-derived, CC BY-SA 2.1 JP),
// deformed and coloured in real time by the cardiorenal model and the clinical event layer.
import * as THREE from "three";
import { META as HM } from "./anatomyHeart";
import { META as BM } from "./anatomyBrain";
import { packBytes } from "./packs";
import { decodePackBytes, withCutFace, flowMaterial, type Part } from "./anatomy";
import { v, clamp, physMat, drugMarker, DRUG_COLORS, rng, type Ctx, type Built } from "./scenes";
import type { SimState, DrugKey, Patient, ClinicalEvent } from "./model";

const V3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const ART_NAME = { lad: "LAD", lcx: "LCx", rca: "RCA" } as const;

function centroid(p: Part) {
  const a = p.base; const c = new THREE.Vector3(); const n = a.length / 3;
  for (let i = 0; i < n; i++) { c.x += a[i * 3]; c.y += a[i * 3 + 1]; c.z += a[i * 3 + 2]; }
  return c.multiplyScalar(1 / n);
}
function mesh(p: Part, m: THREE.Material) { const x = new THREE.Mesh(p.geo, m); x.frustumCulled = false; return x; }
function addColors(geo: THREE.BufferGeometry) {
  const n = geo.attributes.position.count; const c = new Float32Array(n * 3).fill(1);
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); return c;
}
function lerp3(out: Float32Array, i: number, r: number, g: number, b: number, t: number) {
  out[i * 3] = 1 + (r - 1) * t; out[i * 3 + 1] = 1 + (g - 1) * t; out[i * 3 + 2] = 1 + (b - 1) * t;
}

// ════════════════════════════════════════════════════════════════════════════
// HEART
// ════════════════════════════════════════════════════════════════════════════
export function buildHeart(ctx: Ctx): Built {
  const P = decodePackBytes("heart", HM as any, packBytes("heart"));
  const g = new THREE.Group();
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 100);
  const C = [clip];
  const lowCut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 6.5), topCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 8.5);
  const CV = [clip, lowCut, topCut];

  const myoMat = withCutFace(physMat(0xffffff, { roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.35, sheenColor: new THREE.Color(0xff7a7a), vertexColors: true, clippingPlanes: C }), 0x5c1414);
  const rvMat = withCutFace(physMat(0x972a33, { roughness: 0.5, clearcoat: 0.35, sheen: 0.3, sheenColor: new THREE.Color(0xff7a7a), clippingPlanes: C }), 0x5a1519);
  const endoMat = physMat(0x5e0d14, { roughness: 0.55, clearcoat: 0.7, side: THREE.BackSide, clippingPlanes: C });
  const atrMat = withCutFace(physMat(0x8a2a3a, { roughness: 0.45, clearcoat: 0.5, clippingPlanes: C }), 0x6a1c28);
  const valveMat = physMat(0xf0e2c8, { roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide, clippingPlanes: C, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) });
  const papMat = physMat(0x8e2222, { roughness: 0.5, clearcoat: 0.3, clippingPlanes: C });
  const veinMat = physMat(0x4a58b0, { roughness: 0.35, clearcoat: 0.8, clippingPlanes: C });
  const aoMat = withCutFace(physMat(0xc8403f, { roughness: 0.32, clearcoat: 0.9, clippingPlanes: CV, emissive: 0x330000 }), 0xe8b0a8);
  const paMat = withCutFace(physMat(0x4c5fc4, { roughness: 0.35, clearcoat: 0.8, clippingPlanes: CV }), 0xb0b8e8);
  const cvMat = withCutFace(physMat(0x3a4aa8, { roughness: 0.35, clearcoat: 0.7, clippingPlanes: CV }), 0xb0b8e8);
  const pvMat = physMat(0xa8344e, { roughness: 0.35, clearcoat: 0.8, clippingPlanes: C });

  // ── ventricles: myocardium generated from scan-derived cavities, thickness from the model ──
  const lvCav = P.lv_cav, rvCav = P.rv_cav;
  const lvEpiGeo = lvCav.geo.clone(); const lvCol = addColors(lvEpiGeo);
  const MYO = new THREE.Color(0xa32a2a), INF = new THREE.Color(0xc9a49a), NST = new THREE.Color(0x8a4a6a), ISC = new THREE.Color(0x6a4a9a);
  const tint = (i: number, c: THREE.Color, t: number) => { lvCol[i * 3] = MYO.r + (c.r - MYO.r) * t; lvCol[i * 3 + 1] = MYO.g + (c.g - MYO.g) * t; lvCol[i * 3 + 2] = MYO.b + (c.b - MYO.b) * t; };
  for (let i = 0; i < lvCol.length / 3; i++) tint(i, MYO, 0);
  const rvEpiGeo = rvCav.geo.clone();
  const lvN = (lvCav.geo.attributes.normal.array as Float32Array).slice();
  const rvN = (rvCav.geo.attributes.normal.array as Float32Array).slice();
  const lvEpi = new THREE.Mesh(lvEpiGeo, myoMat), lvEndo = mesh(lvCav, endoMat);
  const rvEpi = new THREE.Mesh(rvEpiGeo, rvMat), rvEndo = mesh(rvCav, endoMat);
  [lvEpi, rvEpi].forEach((m) => (m.frustumCulled = false));
  g.add(lvEndo, lvEpi, rvEndo, rvEpi);
  const lvTag = lvCav.tag!, rvSept = rvCav.tag!;
  const nLV = lvTag.length, nRV = rvSept.length;
  const terr = new Uint8Array(nLV); const lvSept = new Uint8Array(nLV);
  for (let i = 0; i < nLV; i++) { terr[i] = lvTag[i] & 3; lvSept[i] = (lvTag[i] >> 2) & 1; }

  // LV / RV long axes (base = valve plane centroid → apex)
  const B = V3(HM.lvBase), Ap = V3(HM.lvApex); const ax = Ap.clone().sub(B); const Llv = ax.length(); ax.normalize();
  const RB = V3(HM.rvBase), RAp = V3(HM.rvApex); const rax = RAp.clone().sub(RB); rax.normalize();
  // fraction along the axis (0 base → 1 apex) for regional lesions
  const alongF = new Float32Array(nLV);
  for (let i = 0; i < nLV; i++) {
    const dx = lvCav.base[i * 3] - B.x, dy = lvCav.base[i * 3 + 1] - B.y, dz = lvCav.base[i * 3 + 2] - B.z;
    alongF[i] = clamp((dx * ax.x + dy * ax.y + dz * ax.z) / Llv, 0, 1);
  }
  const wMotion = new Float32Array(nLV).fill(1);

  // atria, valves, papillary muscles
  const la = mesh(P.la_wall, atrMat), ra = mesh(P.ra_wall, atrMat);
  const laC = centroid(P.la_cav), raC = centroid(P.ra_cav);
  const mitral = mesh(P.mitral, valveMat), tric = mesh(P.tricuspid, valveMat), aov = mesh(P.aov, valveMat), pv = mesh(P.pv, valveMat);
  const mC = centroid(P.mitral), tC = centroid(P.tricuspid), aC = centroid(P.aov), pC = centroid(P.pv);
  [mitral, tric, aov, pv].forEach((m) => (m.matrixAutoUpdate = false));
  const papL = mesh(P.pap_lv, papMat), papR = mesh(P.pap_rv, papMat);
  g.add(la, ra, mitral, tric, aov, pv, papL, papR);

  // great vessels
  const aorta = mesh(P.aorta, aoMat); g.add(aorta, mesh(P.branches, aoMat), mesh(P.pa, paMat), mesh(P.svc, cvMat), mesh(P.ivc, cvMat), mesh(P.pulmv, pvMat));

  // coronary arteries with flow shader; veins
  const U = (k: string) => ({ uTime: { value: 0 }, uSpeed: { value: 1 }, uLesion: { value: 999 }, uSev: { value: 0 }, k });
  const cu: Record<"lad" | "lcx" | "rca", ReturnType<typeof U>> = { lad: U("lad"), lcx: U("lcx"), rca: U("rca") };
  const cor: Record<string, THREE.Mesh> = {};
  (["lad", "lcx", "rca"] as const).forEach((k) => {
    const p = P[k]; p.geo.setAttribute("tag", new THREE.BufferAttribute(Float32Array.from(p.tag!), 1));
    const { k: _k, ...uni } = cu[k];
    cor[k] = mesh(p, flowMaterial(0xd93a2e, uni as any, C)); g.add(cor[k]);
  });
  const veins = mesh(P.veins, veinMat); g.add(veins);
  const ride = [P.lad, P.lcx, P.rca, P.veins, P.pap_lv];

  // culprit plaque / thrombus
  const plaque = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), physMat(0xffe082, { emissive: 0x8a5a00, emissiveIntensity: 0.6, roughness: 0.6 }));
  const thrombus = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), physMat(0x4a0010, { roughness: 0.7 }));
  plaque.visible = thrombus.visible = false; g.add(plaque, thrombus);

  // drug markers around the heart
  const markers: Partial<Record<DrugKey, THREE.Group>> = {};
  const markerPos: Partial<Record<DrugKey, THREE.Vector3>> = {
    bb: v(-7.5, 5, 3), ccb: v(6.5, 6.5, 2), acei: v(-7.5, 1.5, 3), arb: v(-7.5, -1.5, 3),
    mra: v(7.5, -2.5, 3), sglt2: v(7.5, 0.5, 3), loop: v(-7, -5, 3), thiazide: v(6.5, -5.5, 3),
  };
  const markerText: Partial<Record<DrugKey, string>> = {
    bb: "β-blocker: ↓HR, ↓O₂ demand, longer diastolic perfusion", ccb: "CCB: ↓ afterload; coronary vasodilation", acei: "ACEi: ↓ afterload, ↓ Ang II remodelling",
    arb: "ARB: ↓ AT1-driven hypertrophy", mra: "MRA: ↓ myocardial fibrosis", sglt2: "SGLT2i: ↓ preload, HF benefit",
    loop: "Loop: ↓ preload / congestion", thiazide: "Thiazide: ↓ volume, ↓ TPR",
  };

  let S: SimState | null = null; let EV: ClinicalEvent | null = null;
  let edv = 120, esv = 50, hr = 70, wallCm = 1.0;
  const phase = { v: 0 };
  const tmp = new THREE.Vector3(), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const lvPos = lvCav.geo.attributes.position.array as Float32Array, lvEpiPos = lvEpiGeo.attributes.position.array as Float32Array;
  const rvPos = rvCav.geo.attributes.position.array as Float32Array, rvEpiPos = rvEpiGeo.attributes.position.array as Float32Array;
  const up = new THREE.Vector3(0, 1, 0);

  /** Deform points around a long axis: longitudinal kL, radial kR, about base Bp, with global dilation sD and per-vertex weight. */
  function deform(src: Float32Array, dst: Float32Array, Bp: THREE.Vector3, a: THREE.Vector3, sD: number, kL: number, kR: number, w?: Float32Array) {
    const n = src.length / 3;
    for (let i = 0; i < n; i++) {
      const dx = src[i * 3] - Bp.x, dy = src[i * 3 + 1] - Bp.y, dz = src[i * 3 + 2] - Bp.z;
      const al = dx * a.x + dy * a.y + dz * a.z;
      const rx = dx - al * a.x, ry = dy - al * a.y, rz = dz - al * a.z;
      const ww = w ? w[i] : 1;
      const fl = sD * (1 + ww * (kL - 1)), fr = sD * (1 + ww * (kR - 1));
      dst[i * 3] = Bp.x + al * a.x * fl + rx * fr; dst[i * 3 + 1] = Bp.y + al * a.y * fl + ry * fr; dst[i * 3 + 2] = Bp.z + al * a.z * fl + rz * fr;
    }
  }
  const valveMatrix = (m: THREE.Mesh, c: THREE.Vector3, axis: THREE.Vector3, sAx: number, sRad: number) => {
    q.setFromUnitVectors(up, axis);
    const R = new THREE.Matrix4().makeRotationFromQuaternion(q), Ri = R.clone().invert();
    mtx.makeTranslation(c.x, c.y, c.z).multiply(R).multiply(new THREE.Matrix4().makeScale(sRad, sAx, sRad)).multiply(Ri).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    m.matrix.copy(mtx); m.matrixWorldNeedsUpdate = true;
  };

  const centers = { lv: centroid(lvCav), rv: centroid(rvCav), lad: centroid(P.lad), lcx: centroid(P.lcx), rca: centroid(P.rca), ao: centroid(P.aorta), pa: centroid(P.pa) };
  let cutOn = false;

  const api: Built = {
    group: g, cam: v(-3, 4, 27), target: v(0.3, 0.2, 0), ecg: true, phase, fog: [45, 95],
    setCut(on) { cutOn = on; clip.constant = on ? 0.4 : 100; },
    ecgMode: () => ({
      st: EV?.cardiac === "stemi" ? 1 : EV?.cardiac === "nstemi" ? -1 : EV?.cardiac === "angina" ? -0.6 : 0,
      lvh: (S?.LVMI ?? 0) > 115,
    }),
    update(s, drugs, _pt, ev) {
      S = s; EV = ev; edv = s.EDV; esv = s.ESV; hr = s.HR; wallCm = s.wall / 10;
      // regional wall motion + tissue colour from the culprit lesion
      const art = ev.cardiac !== "none" ? ["lad", "lcx", "rca"].indexOf(ev.artery) : -1;
      const sev = ev.cardiac === "stemi" ? 1 : ev.cardiac === "nstemi" ? 0.55 : ev.cardiac === "angina" ? 0.25 * clamp(ev.stenosis / 70, 0, 1.3) : 0;
      const startF = clamp(ev.lesionSite, 0, 1) * 0.75; // distal lesions spare the base
      for (let i = 0; i < nLV; i++) {
        let hit = 0;
        if (art >= 0 && terr[i] === art) hit = clamp((alongF[i] - startF) / 0.15, 0, 1);
        const motion = ev.cardiac === "stemi" ? -0.05 : ev.cardiac === "nstemi" ? 0.45 : 0.8;
        wMotion[i] = 1 + (motion - 1) * hit * (sev > 0 ? 1 : 0);
        if (ev.cardiac === "stemi") tint(i, INF, hit * (0.85 + 0.15 * Math.sin(i * 0.37)));
        else if (ev.cardiac === "nstemi") tint(i, NST, hit * 0.8);
        else if (ev.cardiac === "angina") tint(i, ISC, hit * 0.6);
        else tint(i, MYO, 0);
      }
      (lvEpiGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      // coronary lesion → flow shader
      (["lad", "lcx", "rca"] as const).forEach((k) => {
        const on = ev.cardiac !== "none" && ev.artery === k;
        const lesionTag = (k === "rca" ? 20 : 30) + clamp(ev.lesionSite, 0, 1) * 150;
        cu[k].uLesion.value = on ? lesionTag : 999;
        cu[k].uSev.value = on ? (ev.cardiac === "stemi" ? 1 : ev.cardiac === "nstemi" ? 0.75 : clamp(ev.stenosis / 100, 0, 0.9) * 0.6) : 0;
      });
      plaque.visible = thrombus.visible = false;
      if (ev.cardiac !== "none") {
        const p = P[ev.artery]; const lt = cu[ev.artery].uLesion.value; const c = new THREE.Vector3(); let n = 0;
        for (let i = 0; i < p.tag!.length; i++) if (Math.abs(p.tag![i] - lt) < 5) { c.x += p.base[i * 3]; c.y += p.base[i * 3 + 1]; c.z += p.base[i * 3 + 2]; n++; }
        if (n) {
          c.multiplyScalar(1 / n); plaque.position.copy(c); plaque.visible = true;
          plaque.scale.setScalar(0.6 + ev.stenosis / 160);
          if (ev.cardiac === "stemi" || ev.cardiac === "nstemi") { thrombus.position.copy(c).add(v(0.15, 0.1, 0.15)); thrombus.visible = true; }
          const what = ev.cardiac === "stemi" ? "occlusive thrombus on ruptured plaque" : ev.cardiac === "nstemi" ? "non-occlusive thrombus" : `${ev.stenosis.toFixed(0)}% fixed stenosis`;
          ctx.label("culprit", `Culprit: ${ev.lesionSite < 0.34 ? "proximal" : ev.lesionSite < 0.67 ? "mid" : "distal"} ${ART_NAME[ev.artery]} · ${what}`, c.clone().add(v(0, 1.2, 0.5)), "#ffd54f");
          const wall = ev.artery === "lad" ? "anterior wall, septum & apex" : ev.artery === "lcx" ? "lateral / posterolateral wall" : "inferior wall (+ RV, AV node)";
          const state = ev.cardiac === "stemi" ? "akinetic (transmural infarct)" : ev.cardiac === "nstemi" ? "hypokinetic (subendocardial)" : "ischaemic on exertion (reversible)";
          ctx.label("territory", `${wall}: ${state}`, centers.lv.clone().add(v(2.5, -2.5, 3)), "#c5b3ff");
        }
      } else { ctx.hideLabel("culprit"); ctx.hideLabel("territory"); }
      (Object.keys(markerPos) as DrugKey[]).forEach((k) => {
        if (drugs.has(k)) {
          if (!markers[k]) { markers[k] = drugMarker(DRUG_COLORS[k]); markers[k]!.scale.setScalar(2.2); markers[k]!.position.copy(markerPos[k]!); g.add(markers[k]!); }
          ctx.label("drug-" + k, markerText[k]!, markerPos[k]!.clone().add(v(0, 1.0, 0)), "#" + DRUG_COLORS[k].toString(16).padStart(6, "0"));
        } else { if (markers[k]) { g.remove(markers[k]!); markers[k] = undefined; } ctx.hideLabel("drug-" + k); }
      });
      const lvh = s.LVMI > 115 ? (s.EF < 0.45 ? " (eccentric, dilated)" : " (concentric LVH)") : "";
      ctx.label("lv", `LV · wall ${s.wall.toFixed(1)} mm${lvh}`, centers.lv.clone().add(v(4.2, -3.4, 1.5)), s.LVMI > 115 ? "#ffb74d" : undefined);
      ctx.label("rv", "RV", centers.rv.clone().add(v(-1.5, -1.2, 2.5)));
      ctx.label("la", `LA · EDP ${s.EDP.toFixed(0)} mmHg`, laC.clone().add(v(1.5, 1.6, -1)), s.EDP > 15 ? "#ff8a50" : undefined);
      ctx.label("ra", "RA", raC.clone().add(v(-2.2, 0.5, 0.5)));
      ctx.label("ao", `Aorta ${s.SBP.toFixed(0)}/${s.DBP.toFixed(0)} mmHg`, centers.ao.clone().add(v(-3.2, 3.6, 0)), s.SBP >= 140 ? "#ff8a50" : undefined);
      ctx.label("pa", "Pulmonary trunk", centers.pa.clone().add(v(3.2, 0.4, 1)));
      ctx.label("ef", `EF ${(s.EF * 100).toFixed(0)}% · EDV ${s.EDV.toFixed(0)} · ESV ${s.ESV.toFixed(0)} mL · CO ${s.CO.toFixed(1)} L/min`, v(0, -7.2, 2), s.EF < 0.4 ? "#ff8a50" : undefined);
      ctx.label("ladl", "LAD", centers.lad.clone().add(v(0.5, -0.5, 1.2)), "#ff8a80");
      ctx.label("lcxl", "LCx", centers.lcx.clone().add(v(1.5, 0, -0.5)), "#ff8a80");
      ctx.label("rcal", "RCA", centers.rca.clone().add(v(-2.2, 0.3, 1)), "#ff8a80");
      if (cutOn) { ctx.label("mv", "Mitral valve", mC.clone().add(v(0.5, 0.3, 0)), "#f0e2c8"); ctx.label("tv", "Tricuspid", tC.clone().add(v(-0.5, 0.3, 0)), "#f0e2c8"); }
      else { ctx.hideLabel("mv"); ctx.hideLabel("tv"); }
    },
    tick(dt, t) {
      if (!S) return;
      Object.values(markers).forEach((m) => m && m.userData.spin(t));
      const T = 60 / hr; const ph = (t % T) / T; phase.v = ph;
      const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1));
      const sv = edv - esv; let V: number;
      if (ph < 0.04) V = edv;
      else if (ph < 0.33) V = edv - sv * ease((ph - 0.04) / 0.29);
      else if (ph < 0.4) V = esv;
      else if (ph < 0.7) V = esv + sv * 0.75 * ease((ph - 0.4) / 0.3);
      else if (ph < 0.85) V = esv + sv * (0.75 + 0.05 * (ph - 0.7) / 0.15);
      else V = esv + sv * (0.8 + 0.2 * ease((ph - 0.85) / 0.12));
      const r = V / edv;
      const kL = Math.pow(r, 0.22), kR = Math.pow(r, 0.39);
      const sD = Math.cbrt(edv / HM.lvCavVol);
      // LV endocardium + epicardium (wall thickens as it shortens; ischaemic segments do not)
      deform(lvCav.base, lvPos, B, ax, sD, kL, kR, wMotion);
      for (let i = 0; i < nLV; i++) {
        const th = wallCm * (1 + Math.max(0, wMotion[i]) * 0.9 * (1 - r)) * (lvSept[i] ? 1.05 : 1);
        lvEpiPos[i * 3] = lvPos[i * 3] + lvN[i * 3] * th; lvEpiPos[i * 3 + 1] = lvPos[i * 3 + 1] + lvN[i * 3 + 1] * th; lvEpiPos[i * 3 + 2] = lvPos[i * 3 + 2] + lvN[i * 3 + 2] * th;
      }
      lvCav.geo.attributes.position.needsUpdate = true; lvEpiGeo.attributes.position.needsUpdate = true;
      // RV (bellows-like; septal region tucked inside LV wall)
      const rS = Math.cbrt((edv * 1.08) / HM.rvCavVol);
      deform(rvCav.base, rvPos, RB, rax, rS, Math.pow(r, 0.3), Math.pow(r, 0.42));
      for (let i = 0; i < nRV; i++) {
        const th = rvSept[i] ? 0 : 0.38 * (1 + 0.6 * (1 - r));
        rvEpiPos[i * 3] = rvPos[i * 3] + rvN[i * 3] * th; rvEpiPos[i * 3 + 1] = rvPos[i * 3 + 1] + rvN[i * 3 + 1] * th; rvEpiPos[i * 3 + 2] = rvPos[i * 3 + 2] + rvN[i * 3 + 2] * th;
      }
      rvCav.geo.attributes.position.needsUpdate = true; rvEpiGeo.attributes.position.needsUpdate = true;
      // coronaries, veins, papillary muscles ride on the LV
      for (const p of ride) { deform(p.base, p.geo.attributes.position.array as Float32Array, B, ax, sD, kL, Math.pow(r, 0.25)); p.geo.attributes.position.needsUpdate = true; }
      // atria: fill in ventricular systole, contract at end-diastole; LA dilates with filling pressure
      const atr = ph > 0.84 && ph < 0.97 ? 1 - 0.1 * Math.sin(Math.PI * (ph - 0.84) / 0.13) : 1 + 0.05 * Math.sin(Math.PI * clamp((ph - 0.05) / 0.4, 0, 1));
      const laS = (1 + 0.013 * Math.max(0, S.EDP - 10)) * atr;
      la.scale.setScalar(laS); la.position.copy(laC).multiplyScalar(1 - laS);
      ra.scale.setScalar(atr); ra.position.copy(raC).multiplyScalar(1 - atr);
      // valves: AV valves open in diastole, semilunar valves open in ejection
      const avOpen = ph > 0.4 && ph < 0.97 ? Math.sin(Math.PI * clamp((ph - 0.4) / 0.57, 0, 1)) : 0;
      const slOpen = ph > 0.05 && ph < 0.33 ? Math.sin(Math.PI * (ph - 0.05) / 0.28) : 0;
      valveMatrix(mitral, mC, ax, 0.75 + 0.5 * avOpen, 1 - 0.12 * avOpen);
      valveMatrix(tric, tC, rax, 0.75 + 0.5 * avOpen, 1 - 0.12 * avOpen);
      const ao = B.clone().sub(aC).normalize().negate();
      valveMatrix(aov, aC, ao, 1 + 0.35 * slOpen, 1 + 0.25 * slOpen);
      valveMatrix(pv, pC, ao, 1 + 0.35 * slOpen, 1 + 0.25 * slOpen);
      // aortic pulse + coronary flow (coronary perfusion is mainly diastolic)
      aoMat.emissiveIntensity = 0.3 + 1.4 * slOpen * clamp(S.SBP / 140, 0.6, 1.5);
      const diast = ph > 0.36 ? 1 : 0.25;
      (["lad", "lcx", "rca"] as const).forEach((k) => { cu[k].uTime.value += dt * diast; cu[k].uSpeed.value = clamp(S!.MAP / 95, 0.5, 1.5); });
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      if (EV?.cardiac === "angina") { for (let i = 0; i < nLV; i++) if (wMotion[i] < 1) tint(i, ISC, 0.35 + 0.45 * pulse); (lvEpiGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true; }
      if (plaque.visible) { sc.setScalar(1 + 0.08 * pulse); thrombus.scale.copy(sc); }
      void tmp;
    },
  };
  return api;
}

// ════════════════════════════════════════════════════════════════════════════
// BRAIN (hypertensive cerebrovascular disease)
// ════════════════════════════════════════════════════════════════════════════
function blobGeometry(seed: number) {
  const geo = new THREE.IcosahedronGeometry(1, 5); const p = geo.attributes.position as THREE.BufferAttribute; const R = rng(seed);
  const k = [R() * 6, R() * 6, R() * 6, R() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.16 * Math.sin(3.1 * x + k[0]) * Math.sin(2.7 * y + k[1]) + 0.1 * Math.sin(5.3 * z + k[2] + 2 * x) + 0.06 * Math.sin(9 * y + k[3]);
    p.setXYZ(i, x * n * 1.1, y * n * 0.85, z * n * 1.05);
  }
  geo.computeVertexNormals(); return geo;
}

export const DEFICITS: Record<string, (side: "L" | "R") => string> = {
  ich_putamen: (s) => `${s === "L" ? "Right" : "Left"} hemiparesis & hemisensory loss, gaze deviation to the ${s === "L" ? "left" : "right"}${s === "L" ? ", aphasia" : ", neglect"}`,
  ich_thalamus: (s) => `${s === "L" ? "Right" : "Left"} hemisensory loss > weakness, upgaze palsy, risk of intraventricular extension`,
  ich_pons: () => "Coma, pinpoint pupils, quadriparesis, hyperthermia",
  ich_cerebellum: (s) => `Vertigo, vomiting, ${s === "L" ? "left" : "right"} limb ataxia; 4th-ventricle compression → hydrocephalus`,
  lacunar: (s) => `Pure motor ${s === "L" ? "right" : "left"} hemiparesis (face, arm, leg equally), no cortical signs`,
  mca: (s) => `${s === "L" ? "Right" : "Left"} face & arm > leg weakness, ${s === "L" ? "global aphasia" : "neglect, anosognosia"}, homonymous hemianopia, eyes deviate to the ${s === "L" ? "left" : "right"}`,
  aca: (s) => `${s === "L" ? "Right" : "Left"} leg > arm weakness, abulia, urinary incontinence`,
  pca: (s) => `${s === "L" ? "Right" : "Left"} homonymous hemianopia with macular sparing${s === "L" ? ", alexia without agraphia" : ""}`,
};

export function buildBrain(ctx: Ctx): Built {
  const P = decodePackBytes("brain", BM as any, packBytes("brain"));
  const g = new THREE.Group();
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
  const C = [clip, new THREE.Plane(new THREE.Vector3(0, 1, 0), 7)];
  const gyriTerr: number[] = BM.terr;

  const cortexMat = withCutFace(physMat(0xe9c3b6, { roughness: 0.62, clearcoat: 0.25, vertexColors: true, clippingPlanes: C, transparent: true, opacity: 0.2, depthWrite: false }), 0x84665f);
  const whiteMat = withCutFace(physMat(0xe9dfcf, { roughness: 0.8, clippingPlanes: C }), 0xd9cfbf);
  const cbMat = withCutFace(physMat(0xd7aaa0, { roughness: 0.6, clearcoat: 0.2, clippingPlanes: C, transparent: true, opacity: 0.55 }), 0xa88a84);
  const bsMat = withCutFace(physMat(0xdcbcaa, { roughness: 0.6, clippingPlanes: C, transparent: true, opacity: 0.7 }), 0xe8dccc);
  const capMat = withCutFace(physMat(0xfbf7ee, { roughness: 0.5, emissive: 0x332f26, clippingPlanes: C }), 0xfffaf0);
  const ventMat = withCutFace(physMat(0x55a8ff, { roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.6, clippingPlanes: C, emissive: 0x0a2850 }), 0x1a2f55);
  const hipMat = physMat(0xe2a2b8, { roughness: 0.5, clippingPlanes: C });
  const artMat = physMat(0xd8312b, { roughness: 0.3, clearcoat: 0.9, emissive: 0x400000, clippingPlanes: C });
  const lsaMat = physMat(0xff6e40, { roughness: 0.3, clearcoat: 0.9, emissive: 0x501000, clippingPlanes: C });
  const mcaMat = physMat(0xd8312b, { roughness: 0.3, clearcoat: 0.9, emissive: 0x400000, vertexColors: true, clippingPlanes: C });

  const colL = addColors(P.cortexL.geo), colR = addColors(P.cortexR.geo), mcaCol = addColors(P.mca.geo);
  const cortexL = mesh(P.cortexL, cortexMat), cortexR = mesh(P.cortexR, cortexMat);
  const whiteL = mesh(P.whiteL, whiteMat), whiteR = mesh(P.whiteR, whiteMat);
  cortexL.renderOrder = cortexR.renderOrder = 5;
  g.add(whiteL, whiteR, mesh(P.cerebellum, cbMat), mesh(P.brainstem, bsMat), mesh(P.capsuleL, capMat), mesh(P.capsuleR, capMat), mesh(P.ventricles, ventMat), mesh(P.hippocampus, hipMat));
  const arts = ["ica", "aca", "pcom", "pca", "vb", "post_small", "pica"].map((k) => mesh(P[k], artMat));
  g.add(...arts, mesh(P.mca, mcaMat), mesh(P.lsa, lsaMat), cortexL, cortexR);

  // Charcot–Bouchard microaneurysms on lenticulostriate arteries (number ∝ hypertensive arteriolopathy)
  const lsaP = P.lsa.base; const nLsa = lsaP.length / 3;
  const ma = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 8), physMat(0xffd54f, { emissive: 0x6a4a00, roughness: 0.4 }), 40);
  const R = rng(5); const maIdx: number[] = []; for (let i = 0; i < 40; i++) maIdx.push(Math.floor(R() * nLsa));
  const m4 = new THREE.Matrix4();
  maIdx.forEach((vi, i) => { m4.makeTranslation(lsaP[vi * 3], lsaP[vi * 3 + 1], lsaP[vi * 3 + 2]); ma.setMatrixAt(i, m4); });
  ma.count = 0; g.add(ma);

  // lesions
  const L = BM.lesions as Record<string, number[]>;
  const hemMat = withCutFace(physMat(0x5d0a12, { roughness: 0.45, clearcoat: 0.5, emissive: 0x200004, clippingPlanes: C }), 0x8a1420);
  const hem = new THREE.Mesh(blobGeometry(7), hemMat);
  const edema = new THREE.Mesh(blobGeometry(9), physMat(0xfff176, { transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.8, clippingPlanes: C, emissive: 0x403a00 }));
  const lacune = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), physMat(0x2b1d1d, { roughness: 0.9, clippingPlanes: C }));
  const clot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), physMat(0x3a0010, { roughness: 0.7 }));
  hem.visible = edema.visible = lacune.visible = clot.visible = false; g.add(hem, edema, lacune, clot);

  // medial-most MCA vertex on each side = MCA origin (for clot placement)
  const mcaP = P.mca.base; const nM = mcaP.length / 3; const mcaOrigin: Record<string, THREE.Vector3> = {};
  (["L", "R"] as const).forEach((s) => {
    let best = -1, bx = 1e9;
    for (let i = 0; i < nM; i++) { const x = mcaP[i * 3]; if ((s === "L" ? x > 0.2 : x < -0.2) && Math.abs(x) < bx) { bx = Math.abs(x); best = i; } }
    mcaOrigin[s] = best >= 0 ? v(mcaP[best * 3], mcaP[best * 3 + 1], mcaP[best * 3 + 2]) : v(0, 0, 0);
  });

  const tintCortex = (stroke: string, side: "L" | "R") => {
    const want = stroke === "aca" ? 0 : stroke === "mca" ? 1 : stroke === "pca" ? 2 : -1;
    for (const [col, part, s] of [[colL, P.cortexL, "L"], [colR, P.cortexR, "R"]] as const) {
      const tag = part.tag!; const pos = part.base; const n = tag.length;
      for (let i = 0; i < n; i++) {
        let hit = want >= 0 && s === side && gyriTerr[tag[i]] === want ? 1 : 0;
        // superior-medial convexity (leg area) belongs to ACA even on precentral/postcentral gyri
        if (hit && want === 1 && Math.abs(pos[i * 3]) < 1.8 && pos[i * 3 + 1] > 3) hit = 0;
        if (want === 0 && s === side && Math.abs(pos[i * 3]) < 1.8 && pos[i * 3 + 1] > 3 && (gyriTerr[tag[i]] === 1)) hit = 1;
        lerp3(col, i, 0.95, 0.92, 0.55, hit * 0.9);
      }
    }
    (P.cortexL.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true; (P.cortexR.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    for (let i = 0; i < nM; i++) { const x = mcaP[i * 3]; const on = stroke === "mca" && (side === "L" ? x > 0.2 : x < -0.2) && Math.abs(x - mcaOrigin[side].x) > 0.3; lerp3(mcaCol, i, 0.35, 0.3, 0.5, on ? 1 : 0); }
    (P.mca.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };

  let cutOn = false; let S: SimState | null = null; let hr = 70;
  const api: Built = {
    group: g, cam: v(17, 7, 21), target: v(0, -0.5, 0), fog: [45, 95],
    camCut: v(4, 26, 9),
    setCut(on) {
      cutOn = on; clip.constant = on ? 0.35 : 100;
      cortexMat.opacity = on ? 1 : 0.2; cortexMat.transparent = !on; cortexMat.depthWrite = on; cortexMat.needsUpdate = true;
      whiteL.visible = whiteR.visible = on;
    },
    update(s, _drugs, pt, ev) {
      S = s; hr = s.HR;
      const hyal = s.hyalinosis; const nMA = Math.round(clamp(40 * (0.6 * hyal + 0.4 * pt.htn * Math.min(1, pt.years / 10)), 0, 40));
      ma.count = nMA; ma.instanceMatrix.needsUpdate = true;
      tintCortex(ev.stroke, ev.side);
      hem.visible = edema.visible = lacune.visible = clot.visible = false;
      let deficit = "";
      if (ev.stroke === "ich") {
        const key = ev.strokeSite === "pons" ? "pons" : ev.strokeSite === "capsule" ? "putamen" + ev.side : ev.strokeSite + ev.side;
        const c = V3(L[key] ?? L["putamen" + ev.side]);
        const r = Math.cbrt((3 * clamp(ev.volume, 2, 120)) / (4 * Math.PI)) * (ev.strokeSite === "pons" ? 0.7 : 1);
        hem.position.copy(c); hem.scale.setScalar(r); edema.position.copy(c); edema.scale.setScalar(r * 1.5);
        hem.visible = edema.visible = true;
        const site = ev.strokeSite === "capsule" ? "putamen" : ev.strokeSite;
        deficit = DEFICITS["ich_" + site]?.(ev.side) ?? "";
        ctx.label("lesion", `${ev.strokeSite === "pons" ? "Pontine" : (ev.side === "L" ? "Left " : "Right ") + site} haemorrhage · ~${ev.volume.toFixed(0)} mL${ev.volume >= 30 ? " (poor prognosis ≥30 mL)" : ""}`, c.clone().add(v(0, r + 1.6, 0.5)), "#ff8a80");
      } else if (ev.stroke === "lacunar") {
        const c = V3(L["capsule" + ev.side]).add(v(0, -0.2, -0.9)); lacune.position.copy(c); lacune.visible = true;
        deficit = DEFICITS.lacunar(ev.side);
        ctx.label("lesion", `Lacunar infarct · posterior limb, ${ev.side === "L" ? "left" : "right"} internal capsule`, c.clone().add(v(0, 1.2, 0)), "#ff8a80");
      } else if (ev.stroke === "mca" || ev.stroke === "aca" || ev.stroke === "pca") {
        if (ev.stroke === "mca") { clot.position.copy(mcaOrigin[ev.side]); clot.visible = true; }
        deficit = DEFICITS[ev.stroke](ev.side);
        const lp = ev.stroke === "mca" ? v(ev.side === "L" ? 6.5 : -6.5, 2, 1) : ev.stroke === "aca" ? v(ev.side === "L" ? 1.5 : -1.5, 6.5, 1) : v(ev.side === "L" ? 3 : -3, 1.5, -7);
        ctx.label("lesion", `${ev.side === "L" ? "Left" : "Right"} ${ev.stroke.toUpperCase()} territory infarct${ev.stroke === "mca" ? " · M1 thrombo-embolus" : ""}`, lp, "#fff176");
      } else ctx.hideLabel("lesion");
      if (deficit) ctx.label("deficit", `Expected deficit: ${deficit}`, v(0, -8.2, 4), "#ffe082"); else ctx.hideLabel("deficit");
      ctx.label("bp", `BP ${s.SBP.toFixed(0)}/${s.DBP.toFixed(0)} mmHg · MAP ${s.MAP.toFixed(0)}`, v(0, 8.5, -7), s.SBP >= 180 ? "#ff5252" : s.SBP >= 140 ? "#ff8a50" : undefined);
      ctx.label("lsa", `Lenticulostriate arteries${nMA > 4 ? ` · ${nMA} Charcot–Bouchard microaneurysms` : ""}`, V3(L.putamenL).add(v(2.5, -1.5, 3.5)), nMA > 4 ? "#ffd54f" : "#ffab91");
      ctx.label("cow", "Circle of Willis", v(-2.5, -3.2, 3.5));
      ctx.label("ic", "Internal capsule", V3(L.capsuleR).add(v(-2.2, 0.6, 1.2)));
      ctx.label("vent", "Lateral ventricle", v(-2.2, 2.8, -3.5), "#90caf9");
    },
    tick(_dt, t) {
      if (!S) return;
      const T = 60 / hr; const ph = (t % T) / T;
      const pulse = ph < 0.3 ? Math.sin(Math.PI * ph / 0.3) : 0;
      artMat.emissiveIntensity = 0.4 + 1.2 * pulse; lsaMat.emissiveIntensity = 0.5 + 1.4 * pulse; mcaMat.emissiveIntensity = artMat.emissiveIntensity;
      if (hem.visible) edema.material && ((edema.material as THREE.MeshPhysicalMaterial).opacity = 0.16 + 0.06 * Math.sin(t * 2));
      void cutOn;
    },
  };
  return api;
}
