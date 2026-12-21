// Three.js scenes for the CardioRenal lab: glomerulus, nephron, heart.
// Every visual quantity is driven by the SimState from model.ts.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { SimState, DrugKey, Patient, ClinicalEvent } from "./model";
import { buildHeart, buildBrain } from "./organs";
import { buildBody, DEFAULT_LAYERS, type BodyOpts, type BodyBuilt, type BodyView } from "./body";

export type SceneName = "body" | "glomerulus" | "nephron" | "heart" | "brain";

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DRUG_COLORS: Record<DrugKey, number> = {
  acei: 0x4fc3f7, arb: 0x29b6f6, ccb: 0xffd54f, thiazide: 0x81c784, loop: 0x4db6ac,
  mra: 0xba68c8, sglt2: 0xaed581, bb: 0x90a4ae, nsaid: 0xff5252,
};

function pressureColor(p: number) {
  // 40 mmHg → cool blue, 55 → healthy red, 70+ → hot orange-white
  const c1 = new THREE.Color(0x4a7bd1), c2 = new THREE.Color(0xc62828), c3 = new THREE.Color(0xffa040);
  if (p <= 55) return c1.lerp(c2, clamp((p - 42) / 13, 0, 1));
  return c2.clone().lerp(c3, clamp((p - 55) / 14, 0, 1));
}

function dotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,0.85)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function fibreTexture() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080"; g.fillRect(0, 0, 512, 512);
  const R = rng(3);
  for (let i = 0; i < 900; i++) {
    const x = R() * 512, y = R() * 512, l = 30 + R() * 80;
    g.strokeStyle = `rgba(${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},${0.08 + R() * 0.12})`;
    g.lineWidth = 1 + R() * 2.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.8, y + l * 0.6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}

/** Uniformly resampled polyline route for fast particle sampling. */
export class Route {
  pts: Float32Array; n: number; length: number;
  constructor(curve: THREE.Curve<THREE.Vector3>, n = 300) {
    const sp = curve.getSpacedPoints(n);
    this.n = n; this.pts = new Float32Array((n + 1) * 3);
    sp.forEach((p, i) => { this.pts[i * 3] = p.x; this.pts[i * 3 + 1] = p.y; this.pts[i * 3 + 2] = p.z; });
    this.length = curve.getLength();
  }
  at(u: number, out: THREE.Vector3) {
    u = clamp(u, 0, 1) * this.n; const i = Math.min(this.n - 1, Math.floor(u)); const f = u - i;
    const a = i * 3, b = a + 3, P = this.pts;
    return out.set(P[a] + (P[b] - P[a]) * f, P[a + 1] + (P[b + 1] - P[a + 1]) * f, P[a + 2] + (P[b + 2] - P[a + 2]) * f);
  }
}

export interface Ctx {
  label: (key: string, html: string, pos: THREE.Vector3, accent?: string) => void;
  hideLabel: (key: string) => void;
  dot: THREE.Texture;
}

export interface Built {
  group: THREE.Group;
  update: (s: SimState, drugs: Set<DrugKey>, pt: Patient, ev: ClinicalEvent) => void;
  setCut?: (on: boolean) => void;
  ecgMode?: () => { st: number; lvh: boolean };
  fog?: [number, number];
  phase?: { v: number };
  camCut?: THREE.Vector3;
  tick: (dt: number, t: number) => void;
  cam: THREE.Vector3; target: THREE.Vector3;
  ecg?: boolean;
}

export function physMat(color: number, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o });
}

export function drugMarker(color: number) {
  const grp = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.3 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 8, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }));
  grp.add(core, ring);
  grp.userData.spin = (t: number) => { core.rotation.y = t * 2; core.rotation.x = t; ring.rotation.x = Math.PI / 2 + Math.sin(t * 2) * 0.4; ring.scale.setScalar(1 + 0.15 * Math.sin(t * 4)); };
  return grp;
}

/** Simple particle pool rendered as THREE.Points. */
export class Particles {
  n: number; geo: THREE.BufferGeometry; pos: Float32Array; points: THREE.Points;
  alive: Uint8Array; age: Float32Array; data: Float32Array; // 8 floats scratch per particle
  constructor(n: number, color: number, size: number, tex: THREE.Texture, opacity = 0.95) {
    this.n = n; this.pos = new Float32Array(n * 3).fill(9999);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({
      color, size, map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    this.alive = new Uint8Array(n); this.age = new Float32Array(n); this.data = new Float32Array(n * 8);
  }
  spawn(): number { for (let i = 0; i < this.n; i++) if (!this.alive[i]) { this.alive[i] = 1; this.age[i] = 0; return i; } return -1; }
  kill(i: number) { this.alive[i] = 0; this.pos[i * 3] = 9999; this.pos[i * 3 + 1] = 9999; this.pos[i * 3 + 2] = 9999; }
  set(i: number, p: THREE.Vector3) { this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; }
  commit() { (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; }
}

// ════════════════════════════════════════════════════════════════════════════
// GLOMERULUS
// ════════════════════════════════════════════════════════════════════════════
function buildGlomerulus(ctx: Ctx): Built {
  const g = new THREE.Group();
  const R = rng(11);
  const center = v(-0.1, 0, 0);
  const affCurve = new THREE.CatmullRomCurve3([v(-8.5, 1.7, 0.9), v(-6.2, 1.3, 0.55), v(-4.2, 0.9, 0.22), v(-2.7, 0.48, 0.05), v(-1.8, 0.2, 0)]);
  const effCurve = new THREE.CatmullRomCurve3([v(-1.8, -0.2, 0), v(-2.7, -0.52, -0.05), v(-4.2, -0.98, -0.28), v(-6.2, -1.45, -0.6), v(-8.5, -1.8, -0.9)]);

  // Bowman's capsule
  const capsule = new THREE.Mesh(new THREE.SphereGeometry(2.15, 72, 48),
    physMat(0xa9d6ff, { transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, roughness: 0.1, clearcoat: 1 }));
  g.add(capsule);
  const parietal = new THREE.Mesh(new THREE.SphereGeometry(2.2, 36, 24),
    new THREE.MeshBasicMaterial({ color: 0x9ccfff, wireframe: true, transparent: true, opacity: 0.025 }));
  g.add(parietal);

  // Capillary loops
  const loops: THREE.CatmullRomCurve3[] = [];
  const NL = 18;
  for (let i = 0; i < NL; i++) {
    let d = v(R() * 1.7 - 0.35, R() * 2 - 1, R() * 2 - 1).normalize();
    if (d.x < -0.35) { d.x = -0.35; d.normalize(); }
    let perp = new THREE.Vector3().crossVectors(d, v(0, 0, 1));
    if (perp.length() < 0.2) perp = new THREE.Vector3().crossVectors(d, v(0, 1, 0));
    perp.normalize();
    const perp2 = new THREE.Vector3().crossVectors(d, perp).normalize();
    const pts = [v(-1.8, 0.16, 0)];
    for (let k = 1; k <= 4; k++) {
      pts.push(center.clone().addScaledVector(d, 0.3 + k * 0.28)
        .addScaledVector(perp, 0.22 + Math.sin(k * 1.7 + i) * 0.12).addScaledVector(perp2, Math.cos(k * 1.3 + i * 2) * 0.18));
    }
    pts.push(center.clone().addScaledVector(d, 1.62).addScaledVector(perp2, 0.12));
    for (let k = 4; k >= 1; k--) {
      pts.push(center.clone().addScaledVector(d, 0.28 + k * 0.28)
        .addScaledVector(perp, -0.22 - Math.sin(k * 1.5 + i) * 0.12).addScaledVector(perp2, Math.sin(k * 1.1 + i) * 0.18));
    }
    pts.push(v(-1.8, -0.16, 0));
    loops.push(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5));
  }
  const capMat = physMat(0xc62828, { transparent: true, opacity: 0.82, emissive: 0x000000, roughness: 0.28, clearcoat: 0.9 });
  const capGeos: THREE.TubeGeometry[] = [];
  const capMeshes: THREE.Mesh[] = [];
  loops.forEach((c) => { const geo = new THREE.TubeGeometry(c, 110, 0.085, 8, false); capGeos.push(geo); const m = new THREE.Mesh(geo, capMat); capMeshes.push(m); g.add(m); });
  // Segmental glomerulosclerosis: obliterated loops turn to pale hyaline matrix (order fixed so progression is monotonic)
  const sclMat = physMat(0xd9ccb0, { roughness: 0.9, clearcoat: 0 });
  const sclOrder = [3, 11, 7, 15, 0, 9, 13, 5, 17, 1, 10, 6, 14, 2, 12, 8, 16, 4];
  const sclerosed = new Array(NL).fill(false);
  const setSclerosis = (k: number) => {
    sclerosed.fill(false); for (let j = 0; j < k; j++) sclerosed[sclOrder[j]] = true;
    capMeshes.forEach((m, j) => { m.material = sclerosed[j] ? sclMat : capMat; m.scale.setScalar(1); });
  };
  const openSpawn = () => { for (let t = 0; t < 12; t++) { const idx = (Math.random() * spawnPts.length) | 0; if (!sclerosed[Math.floor(idx / 120)]) return spawnPts[idx]; } return spawnPts[0]; };

  // Spawn points on capillary surfaces
  const spawnPts: THREE.Vector3[] = [];
  loops.forEach((c) => { for (let k = 0; k < 120; k++) spawnPts.push(c.getPointAt(0.04 + 0.92 * (k / 119))); });

  // Podocytes (instanced) — flatten with effacement
  const NP = 260;
  const podo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8),
    physMat(0xcbb8ff, { sheen: 1, sheenColor: new THREE.Color(0xffffff), roughness: 0.5, clearcoat: 0.2 }), NP);
  const podoBase: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  for (let i = 0; i < NP; i++) {
    const p = spawnPts[Math.floor(R() * spawnPts.length)];
    const n = p.clone().sub(center).normalize();
    podoBase.push({ p: p.clone().addScaledVector(n, 0.11), n });
  }
  g.add(podo);
  const setPodo = (efface: number) => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    podoBase.forEach((b, i) => {
      q.setFromUnitVectors(v(0, 1, 0), b.n);
      s.set(1 + efface * 0.8, 1 - efface * 0.65, 1 + efface * 0.8);
      m.compose(b.p, q, s); podo.setMatrixAt(i, m);
    });
    podo.instanceMatrix.needsUpdate = true;
  };

  // Mesangium
  const mesGeo = new THREE.IcosahedronGeometry(0.28, 4);
  { const pa = mesGeo.attributes.position as THREE.BufferAttribute; const tmp = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) { tmp.fromBufferAttribute(pa, i); const k = 1 + 0.25 * Math.sin(tmp.x * 9) * Math.cos(tmp.y * 7 + tmp.z * 5); tmp.multiplyScalar(k); pa.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    mesGeo.computeVertexNormals(); }
  const mesangium = new THREE.Mesh(mesGeo, physMat(0xe8cfa8, { roughness: 0.7, clearcoat: 0.1, transparent: true, opacity: 0.55, depthWrite: false }));
  mesangium.position.copy(center).add(v(-0.5, 0, 0));
  g.add(mesangium);

  // Arterioles (rebuilt when radius changes)
  const affMat = physMat(0xd84343, { transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const effMat = physMat(0x9b3b6e, { transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const hyalMat = physMat(0xf8c8dc, { transparent: true, opacity: 0.25, depthWrite: false, roughness: 0.05, clearcoat: 1 });
  const smcMat = physMat(0xb5654d, { roughness: 0.55 });
  let affMesh: THREE.Mesh | null = null, effMesh: THREE.Mesh | null = null, hyalMesh: THREE.Mesh | null = null;
  let affRings: THREE.InstancedMesh | null = null, effRings: THREE.InstancedMesh | null = null;
  let lastRA = -1, lastRE = -1, lastH = -1;
  const ringsAlong = (curve: THREE.Curve<THREE.Vector3>, r: number, n: number) => {
    const inst = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.11, 6, 24), smcMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const u = 0.04 + 0.9 * (i / (n - 1));
      const p = curve.getPointAt(u), tng = curve.getTangentAt(u);
      q.setFromUnitVectors(v(0, 0, 1), tng);
      m.compose(p, q, v(r * 1.08, r * 1.08, r * 0.9)); inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true; return inst;
  };
  const rebuildArterioles = (rA: number, rE: number, hyal: number) => {
    if (Math.abs(rA - lastRA) < 0.002 && Math.abs(rE - lastRE) < 0.002 && Math.abs(hyal - lastH) < 0.01) return;
    [affMesh, effMesh, hyalMesh, affRings, effRings].forEach((m) => { if (m) { g.remove(m); m.geometry.dispose(); } });
    affMesh = new THREE.Mesh(new THREE.TubeGeometry(affCurve, 80, rA, 20, false), affMat);
    effMesh = new THREE.Mesh(new THREE.TubeGeometry(effCurve, 80, rE, 20, false), effMat);
    hyalMesh = new THREE.Mesh(new THREE.TubeGeometry(affCurve, 60, rA + 0.04 + hyal * 0.16, 20, false), hyalMat);
    hyalMesh.visible = hyal > 0.08;
    affRings = ringsAlong(affCurve, rA + 0.02, 26);
    effRings = ringsAlong(effCurve, rE + 0.02, 20);
    g.add(affMesh, effMesh, hyalMesh, affRings, effRings);
    lastRA = rA; lastRE = rE; lastH = hyal;
  };

  // Proximal tubule
  const ptCurve = new THREE.CatmullRomCurve3([v(2.05, 0, 0), v(3, 0.45, 0.4), v(4.2, -0.2, 1.1), v(5.4, 0.55, 0.4), v(6.8, -0.1, -0.6), v(8.4, 0.3, -1)]);
  const ptRoute = new Route(ptCurve, 200);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(ptCurve, 100, 0.44, 20, false),
    physMat(0xf3b37a, { transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, emissive: 0x3a1f05 })));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(ptCurve, 100, 0.36, 14, false),
    physMat(0xf9e0c7, { transparent: true, opacity: 0.12, depthWrite: false, roughness: 0.9 })));

  // Distal tubule with macula densa
  const dtCurve = new THREE.CatmullRomCurve3([v(-2.7, -0.05, 3.6), v(-2.45, 0, 1.4), v(-2.35, 0, 0), v(-2.45, 0, -1.4), v(-3.0, 0.4, -3.6)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(dtCurve, 80, 0.27, 16, false),
    physMat(0x5dade2, { transparent: true, opacity: 0.45, depthWrite: false })));
  const mdMat = new THREE.MeshStandardMaterial({ color: 0xc6ff70, emissive: 0x9cff2a, emissiveIntensity: 0.6, roughness: 0.4 });
  const md = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 8), mdMat, 24);
  { const m = new THREE.Matrix4(); for (let i = 0; i < 24; i++) {
      const z = -0.5 + (i % 6) * 0.2, a = -0.6 + Math.floor(i / 6) * 0.4;
      m.makeTranslation(-2.35 + 0.27 * Math.cos(a) * 0.9, 0.27 * Math.sin(a), z); md.setMatrixAt(i, m); }
    md.instanceMatrix.needsUpdate = true; }
  g.add(md);

  // JG granular cells (renin)
  const jgMat = new THREE.MeshStandardMaterial({ color: 0xc39bff, emissive: 0x8a4dff, emissiveIntensity: 0.5, roughness: 0.3 });
  const jg = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), jgMat, 14);
  const jgPts: THREE.Vector3[] = [];
  for (let i = 0; i < 14; i++) {
    const u = 0.82 + (i % 7) * 0.022; const p = affCurve.getPointAt(u); const a = (i / 14) * Math.PI * 4;
    jgPts.push(p.clone().add(v(0, Math.cos(a) * 0.3, Math.sin(a) * 0.3)));
  }
  g.add(jg);

  // Red cells
  const routes = loops.map((c) => {
    const pts = [...affCurve.getSpacedPoints(14), ...c.getSpacedPoints(40).slice(1), ...effCurve.getSpacedPoints(14).slice(1)];
    return new Route(new THREE.CatmullRomCurve3(pts), 400);
  });
  const NR = 260;
  const rbcGeo = new THREE.SphereGeometry(0.065, 12, 8); rbcGeo.scale(1, 0.38, 1);
  const rbc = new THREE.InstancedMesh(rbcGeo, physMat(0xb0001a, { roughness: 0.35, clearcoat: 0.5 }), NR);
  const rbcRoute = new Uint16Array(NR), rbcU = new Float32Array(NR), rbcRot: THREE.Quaternion[] = [];
  for (let i = 0; i < NR; i++) {
    rbcRoute[i] = Math.floor(R() * routes.length); rbcU[i] = R();
    rbcRot.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)));
  }
  g.add(rbc);

  const filt = new Particles(600, 0x7fdbff, 0.09, ctx.dot, 0.85);
  const alb = new Particles(220, 0x76ff7a, 0.17, ctx.dot, 1);
  g.add(filt.points, alb.points);

  const markers: Partial<Record<DrugKey, THREE.Group>> = {};
  const markerPos: Partial<Record<DrugKey, THREE.Vector3>> = {
    acei: v(-3.7, -1.35, 0.2), arb: v(-4.5, -1.6, 0.3), ccb: v(-3.7, 1.35, 0.3), nsaid: v(-5.0, 1.75, 0.5),
    sglt2: v(3.8, 1.05, 0.7), loop: v(-2.35, 0.0, 1.9),
  };
  const markerText: Partial<Record<DrugKey, string>> = {
    acei: "ACEi ↓Ang II → efferent dilates", arb: "ARB blocks AT1 → efferent dilates", ccb: "CCB dilates afferent",
    nsaid: "NSAID: ↓PGE2 → afferent constricts", sglt2: "SGLT2i: ↑NaCl to macula densa", loop: "Loop: blocks NKCC2 at macula densa",
  };

  let S: SimState | null = null;
  let spawnAcc = 0, albAcc = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), mtx = new THREE.Matrix4();
  const one = v(1, 1, 1);

  return {
    group: g, cam: v(-2.5, 3.2, 8.5), target: v(-1.2, 0, 0),
    update(s, drugs, pt) {
      S = s;
      const nScl = Math.round(NL * clamp((72 - pt.nephron) / 75, 0, 0.6) + NL * 0.12 * s.hyalinosis * clamp((s.PGC - 55) / 10, 0, 1));
      setSclerosis(Math.min(NL - 4, nScl));
      if (nScl > 0) ctx.label("scl", `Segmental sclerosis · ${Math.min(NL - 4, nScl)}/${NL} loops`, v(1.6, -1.9, 0.4), "#e8d9b5"); else ctx.hideLabel("scl");
      const rA = 0.3 * Math.pow(s.rAff, 2.4), rE = 0.23 * Math.pow(s.rEff, 2.4);
      rebuildArterioles(rA, rE, s.hyalinosis);
      const pc = pressureColor(s.PGC);
      capMat.color.copy(pc);
      capMat.emissive.copy(pc).multiplyScalar(clamp((s.PGC - 56) / 14, 0, 1) * 0.55);
      const efface = clamp(Math.log10(Math.max(s.UACR, 10) / 10) / 2.5, 0, 1);
      setPodo(efface);
      mesangium.scale.setScalar(1 + 0.6 * clamp((s.UACR - 30) / 2000, 0, 1) + 0.3 * s.hyalinosis);
      (Object.keys(markerPos) as DrugKey[]).forEach((k) => {
        if (drugs.has(k)) {
          if (!markers[k]) { markers[k] = drugMarker(DRUG_COLORS[k]); markers[k]!.position.copy(markerPos[k]!); g.add(markers[k]!); }
          ctx.label("drug-" + k, markerText[k]!, markerPos[k]!.clone().add(v(0, 0.4, 0)), "#" + DRUG_COLORS[k].toString(16).padStart(6, "0"));
        } else {
          if (markers[k]) { g.remove(markers[k]!); markers[k] = undefined; }
          ctx.hideLabel("drug-" + k);
        }
      });
      ctx.label("aff", `Afferent arteriole · r ${(s.rAff * 100).toFixed(0)}%`, v(-6.4, 2.0, 0.6));
      ctx.label("eff", `Efferent arteriole · r ${(s.rEff * 100).toFixed(0)}%`, v(-6.4, -2.15, -0.6));
      ctx.label("pgc", `P<sub>GC</sub> ${s.PGC.toFixed(0)} mmHg · SNGFR ${(s.sngfr * 100).toFixed(0)}%`, v(0.2, 2.45, 0), s.PGC > 60 ? "#ff8a50" : undefined);
      ctx.label("md", `Macula densa · NaCl ${(s.md * 100).toFixed(0)}%`, v(-2.4, -0.4, -2.4));
      ctx.label("jg", `JG cells · renin ×${s.renin.toFixed(1)}`, v(-2.4, 1.05, -0.2));
      ctx.label("pt", `Proximal tubule · UACR ${s.UACR.toFixed(0)} mg/g`, v(6.0, 1.1, 0.2), s.UACR > 300 ? "#7dff8a" : undefined);
    },
    tick(dt, t) {
      if (!S) return;
      // markers spin
      Object.values(markers).forEach((m) => m && m.userData.spin(t));
      // macula densa glow & JG
      mdMat.emissiveIntensity = 0.25 + 0.9 * clamp(S.md - 0.5, 0, 1.6) * (0.75 + 0.25 * Math.sin(t * 5));
      jgMat.emissiveIntensity = 0.2 + 0.5 * clamp(S.renin, 0, 5) * (0.8 + 0.2 * Math.sin(t * 3));
      jgPts.forEach((p, i) => { mtx.compose(p, rbcRot[i], one.clone().multiplyScalar(0.8 + 0.25 * clamp(S!.renin, 0, 4))); jg.setMatrixAt(i, mtx); });
      jg.instanceMatrix.needsUpdate = true;
      // red cells
      const speed = 0.11 * (S.RBF / 1100);
      for (let i = 0; i < NR; i++) {
        rbcU[i] += dt * speed * (0.8 + 0.4 * ((i * 37) % 10) / 10);
        if (rbcU[i] > 1 || sclerosed[rbcRoute[i]]) { if (rbcU[i] > 1) rbcU[i] -= 1; let r = rbcRoute[i]; for (let t = 0; t < NL; t++) { r = (r + 7) % routes.length; if (!sclerosed[r]) break; } rbcRoute[i] = r; }
        routes[rbcRoute[i]].at(rbcU[i], tmp);
        mtx.compose(tmp, rbcRot[i], one); rbc.setMatrixAt(i, mtx);
      }
      rbc.instanceMatrix.needsUpdate = true;
      // filtrate
      spawnAcc += dt * 55 * clamp(S.sngfr, 0, 3) * (S.NFP > 0 ? 1 : 0);
      while (spawnAcc > 1) { spawnAcc -= 1; const i = filt.spawn(); if (i < 0) break;
        const p = openSpawn(); const d = filt.data; d.set([p.x, p.y, p.z, 0, 0, 0, 0, Math.random()], i * 8); }
      albAcc += dt * 0.22 * Math.sqrt(S.UACR);
      while (albAcc > 1) { albAcc -= 1; const i = alb.spawn(); if (i < 0) break;
        const p = openSpawn(); alb.data.set([p.x, p.y, p.z, 0, 0, 0, 0, Math.random()], i * 8); }
      for (const P of [filt, alb]) {
        for (let i = 0; i < P.n; i++) {
          if (!P.alive[i]) continue;
          P.age[i] += dt; const d = P.data, o = i * 8; const a = P.age[i];
          const start = tmp2.set(d[o], d[o + 1], d[o + 2]);
          const dir = start.clone().sub(center).normalize();
          if (a < 0.9) { tmp.copy(start).lerp(center.clone().addScaledVector(dir, 2.0), a / 0.9); }
          else if (a < 2.3) {
            const f = (a - 0.9) / 1.4; const pole = v(2.0, 0, 0);
            tmp.copy(center).addScaledVector(dir, 2.0).lerp(pole, f * f);
            const r = tmp.distanceTo(center); if (r < 1.85) tmp.sub(center).setLength(1.95).add(center);
          } else if (a < 6.3) {
            ptRoute.at((a - 2.3) / 4, tmp);
            tmp.x += Math.sin(d[o + 7] * 40) * 0.18; tmp.y += Math.cos(d[o + 7] * 33) * 0.18; tmp.z += Math.sin(d[o + 7] * 21) * 0.18;
          } else { P.kill(i); continue; }
          P.set(i, tmp);
        }
        P.commit();
      }
    },
  };
}

// ════════════════════════════════════════════════════════════════════════════
// NEPHRON
// ════════════════════════════════════════════════════════════════════════════
function buildNephron(ctx: Ctx): Built {
  const g = new THREE.Group();
  // zones
  const zone = (y0: number, y1: number, color: number, op: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, y1 - y0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
    m.position.set(0, (y0 + y1) / 2, -2.5); g.add(m);
  };
  zone(1.2, 6.2, 0x7a2e2e, 0.22); zone(-2.0, 1.2, 0x8a4a3a, 0.16); zone(-6.5, -2.0, 0x6b4f7a, 0.16);

  const glomC = v(-4.2, 4.3, 0);
  const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 3), physMat(0xc62828, { roughness: 0.3, clearcoat: 1, emissive: 0x330000 }));
  tuft.position.copy(glomC); g.add(tuft);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.78, 40, 30), physMat(0xa9d6ff, { transparent: true, opacity: 0.2, depthWrite: false }));
  bow.position.copy(glomC); g.add(bow);

  // PCT coil
  const pctPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pctPts.push(v(-3.45 + 2.5 * t, 4.3 + 0.55 * Math.sin(t * Math.PI * 5) - 0.6 * t, 0.7 * Math.cos(t * Math.PI * 5) - 0.7)); }
  pctPts.push(v(-0.85, 3.0, 0), v(-0.8, 1.5, 0));
  const segs: { key: string; name: string; curve: THREE.CatmullRomCurve3; r: number; color: number }[] = [
    { key: "pct", name: "Proximal tubule", curve: new THREE.CatmullRomCurve3(pctPts), r: 0.26, color: 0xf0b27a },
    { key: "tdl", name: "Thin descending limb", curve: new THREE.CatmullRomCurve3([v(-0.8, 1.5, 0), v(-0.78, -1.5, 0), v(-0.72, -4.9, 0), v(-0.35, -5.5, 0), v(0.0, -4.9, 0)]), r: 0.11, color: 0xd6eaf8 },
    { key: "tal", name: "Thick ascending limb", curve: new THREE.CatmullRomCurve3([v(0.0, -4.9, 0), v(0.05, -2.0, 0), v(0.15, 1.5, 0), v(-0.6, 3.2, 0.7), v(-2.6, 3.75, 0.9)]), r: 0.19, color: 0x48c9b0 },
    { key: "dct", name: "Distal convoluted tubule", curve: new THREE.CatmullRomCurve3((() => { const p: THREE.Vector3[] = [v(-2.6, 3.75, 0.9)]; for (let i = 1; i <= 24; i++) { const t = i / 24; p.push(v(-2.6 + 4.6 * t, 3.75 + 0.35 * Math.sin(t * Math.PI * 4), 0.9 + 0.5 * Math.cos(t * Math.PI * 4) - 0.5)); } p.push(v(2.6, 3.4, 0.3)); return p; })()), r: 0.2, color: 0x5dade2 },
    { key: "cd", name: "Collecting duct", curve: new THREE.CatmullRomCurve3([v(2.6, 3.4, 0.3), v(3.4, 3.0, 0), v(3.55, 0, 0), v(3.6, -3.5, 0), v(3.65, -6.2, 0)]), r: 0.3, color: 0xaf7ac5 },
  ];
  const segMats: Record<string, THREE.MeshPhysicalMaterial> = {};
  const routes: Record<string, Route> = {};
  segs.forEach((s) => {
    const m = physMat(s.color, { transparent: true, opacity: 0.6, depthWrite: false, emissive: 0x000000, side: THREE.DoubleSide });
    segMats[s.key] = m; routes[s.key] = new Route(s.curve, 240);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(s.curve, Math.max(60, s.curve.points.length * 6), s.r, 14, false), m));
  });
  const order = ["pct", "tdl", "tal", "dct", "cd"];
  const lens = order.map((k) => routes[k].length); const totalLen = lens.reduce((a, b) => a + b, 0);
  const cum: number[] = []; lens.reduce((a, b, i) => (cum[i] = a, a + b), 0);
  const posAt = (s: number, out: THREE.Vector3) => { // s in [0,totalLen]
    for (let i = order.length - 1; i >= 0; i--) if (s >= cum[i]) return routes[order[i]].at((s - cum[i]) / lens[i], out);
    return routes.pct.at(0, out);
  };

  // Transporters
  const trans: { key: string; seg: string; color: number; drug: DrugKey; label: string; u0: number; u1: number }[] = [
    { key: "sglt2", seg: "pct", color: 0x9ccc65, drug: "sglt2", label: "SGLT2", u0: 0.02, u1: 0.45 },
    { key: "nkcc2", seg: "tal", color: 0x26a69a, drug: "loop", label: "NKCC2", u0: 0.05, u1: 0.95 },
    { key: "ncc", seg: "dct", color: 0x42a5f5, drug: "thiazide", label: "NCC", u0: 0.05, u1: 0.95 },
    { key: "enac", seg: "cd", color: 0xab47bc, drug: "mra", label: "ENaC (MR)", u0: 0.05, u1: 0.6 },
  ];
  const transMeshes: Record<string, THREE.InstancedMesh> = {};
  const transBase: Record<string, { p: THREE.Vector3; q: THREE.Quaternion }[]> = {};
  trans.forEach((tr) => {
    const seg = segs.find((s) => s.key === tr.seg)!; const N = 46;
    const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.08, 4, 8),
      new THREE.MeshStandardMaterial({ color: tr.color, emissive: tr.color, emissiveIntensity: 0.5, roughness: 0.3 }), N);
    const base: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const u = tr.u0 + (tr.u1 - tr.u0) * (i / (N - 1));
      const p = seg.curve.getPointAt(u), tg = seg.curve.getTangentAt(u);
      let n = new THREE.Vector3().crossVectors(tg, v(0, 0, 1)); if (n.length() < 0.1) n = new THREE.Vector3().crossVectors(tg, v(1, 0, 0));
      n.normalize().applyAxisAngle(tg, i * 2.4);
      const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), n);
      const pp = p.clone().addScaledVector(n, seg.r);
      base.push({ p: pp, q }); m.compose(pp, q, v(1, 1, 1)); im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true; transMeshes[tr.key] = im; transBase[tr.key] = base; g.add(im);
  });

  // Peritubular capillary hint
  const ptc = new THREE.CatmullRomCurve3([v(-4.6, 5.6, -1.2), v(-2, 5.2, -1.4), v(0.8, 4.6, -1.2), v(1.2, 0, -1.3), v(0.6, -4.6, -1.3), v(1.6, -5.2, -1.2), v(2.4, -1, -1.3), v(2.8, 4.8, -1.2), v(5, 5.6, -1.2)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(ptc, 200, 0.07, 8, false), physMat(0xb71c1c, { transparent: true, opacity: 0.35, depthWrite: false })));

  const na = new Particles(900, 0xfff176, 0.12, ctx.dot, 0.95);
  const glu = new Particles(300, 0xff9f43, 0.15, ctx.dot, 1);
  g.add(na.points, glu.points);

  const markers: Partial<Record<DrugKey, THREE.Group>> = {};
  const markerPos: Partial<Record<DrugKey, THREE.Vector3>> = {
    sglt2: v(-2.2, 5.4, 0.4), loop: v(0.9, -1.8, 0.4), thiazide: v(0.2, 4.9, 0.6), mra: v(4.5, 1.2, 0.4),
    acei: v(-5.5, 3.2, 0.2), arb: v(-5.5, 2.4, 0.2), nsaid: v(-5.5, 5.4, 0.2),
  };
  const markerText: Partial<Record<DrugKey, string>> = {
    sglt2: "SGLT2i → glucose & Na⁺ stay in lumen", loop: "Loop diuretic blocks NKCC2", thiazide: "Thiazide blocks NCC",
    mra: "MRA blocks MR → ↓ENaC, K⁺ retained", acei: "ACEi: ↓ proximal Na⁺ reabsorption via Ang II", arb: "ARB: ↓ AT1-driven NHE3",
    nsaid: "NSAID: Na⁺ retention",
  };

  let S: SimState | null = null; let drugsNow = new Set<DrugKey>(); let dm = 0;
  let acc = 0, gacc = 0;
  const tmp = new THREE.Vector3(), mtx = new THREE.Matrix4();
  const fateBounds: number[] = []; // cumulative probabilities pct, tal, dct, cd

  return {
    group: g, cam: v(0.5, 0.2, 17), target: v(0, -0.2, 0),
    update(s, drugs, pt) {
      S = s; drugsNow = drugs; dm = pt.diabetes;
      const r = s.segReabs; let c = 0;
      [r.pct, r.tal, r.dct, r.cd].forEach((x, i) => { c += x / 100; fateBounds[i] = c; });
      // segment emphasis by work done
      const work: Record<string, number> = { pct: r.pct / 65, tdl: 0.2, tal: r.tal / 25, dct: r.dct / 6, cd: r.cd / 2.5 };
      Object.entries(segMats).forEach(([k, m]) => { m.emissive.setHex(segs.find((x) => x.key === k)!.color); m.emissiveIntensity = 0.08 + 0.25 * clamp(work[k], 0, 2); });
      trans.forEach((tr) => {
        const blocked = drugs.has(tr.drug);
        const mat = transMeshes[tr.key].material as THREE.MeshStandardMaterial;
        mat.color.setHex(blocked ? 0x555555 : tr.color); mat.emissive.setHex(blocked ? 0xff1744 : tr.color);
        mat.emissiveIntensity = blocked ? 0.9 : 0.5;
      });
      (Object.keys(markerPos) as DrugKey[]).forEach((k) => {
        if (drugs.has(k)) {
          if (!markers[k]) { markers[k] = drugMarker(DRUG_COLORS[k]); markers[k]!.position.copy(markerPos[k]!); g.add(markers[k]!); }
          ctx.label("drug-" + k, markerText[k]!, markerPos[k]!.clone().add(v(0, 0.42, 0)), "#" + DRUG_COLORS[k].toString(16).padStart(6, "0"));
        } else { if (markers[k]) { g.remove(markers[k]!); markers[k] = undefined; } ctx.hideLabel("drug-" + k); }
      });
      ctx.label("glom", `Glomerulus · eGFR ${s.eGFR.toFixed(0)}`, glomC.clone().add(v(0, 1.0, 0)));
      ctx.label("pct", `PCT ${r.pct.toFixed(0)}% Na⁺ · SGLT2${drugs.has("sglt2") ? " blocked" : ""}`, v(-2.0, 3.2, 1.2));
      ctx.label("tal", `TAL ${r.tal.toFixed(0)}% · NKCC2${drugs.has("loop") ? " blocked" : ""}`, v(0.9, -0.6, 0.3));
      ctx.label("dct", `DCT ${r.dct.toFixed(1)}% · NCC${drugs.has("thiazide") ? " blocked" : ""}`, v(0.4, 4.45, 0.6));
      ctx.label("cd", `Collecting duct ${r.cd.toFixed(1)}% · ENaC/MR ×${s.mr.toFixed(2)}`, v(4.6, -2.6, 0));
      ctx.label("urine", `Urine · FENa ${s.Na_excr_frac.toFixed(1)}%${s.glycosuria > 0.2 ? " · glycosuria" : ""} · K⁺ ${s.K.toFixed(1)}`, v(3.7, -6.6, 0), s.K > 5.5 || s.K < 3.5 ? "#ff8a50" : undefined);
      ctx.label("zones", "Cortex", v(-6.6, 5.7, -2.4)); ctx.label("zones2", "Outer medulla", v(-6.4, 0.6, -2.4)); ctx.label("zones3", "Inner medulla", v(-6.4, -2.6, -2.4));
    },
    tick(dt, t) {
      if (!S) return;
      Object.values(markers).forEach((m) => m && m.userData.spin(t));
      tuft.scale.setScalar(1 + 0.04 * Math.sin(t * 7));
      // transporter jiggle
      trans.forEach((tr) => {
        const blocked = drugsNow.has(tr.drug); const im = transMeshes[tr.key];
        transBase[tr.key].forEach((b, i) => { const s = blocked ? 0.6 : 1 + 0.25 * Math.sin(t * 9 + i); mtx.compose(b.p, b.q, v(s, s, s)); im.setMatrixAt(i, mtx); });
        im.instanceMatrix.needsUpdate = true;
      });
      const speed = 2.6;
      acc += dt * 70 * clamp(S.eGFR / 100, 0.1, 2);
      while (acc > 1) { acc -= 1; const i = na.spawn(); if (i < 0) break;
        const rr = Math.random(); let fate = 4; for (let k = 0; k < 4; k++) if (rr < fateBounds[k]) { fate = k; break; }
        const segIdx = [0, 2, 3, 4][fate] ?? 4;
        const exitS = fate === 4 ? totalLen + 1 : cum[segIdx] + lens[segIdx] * (0.05 + Math.random() * 0.9);
        na.data.set([exitS, fate, Math.random() * 6.28, 0, 0, 0, 0, 0], i * 8); }
      const gRate = dm > 0 ? 18 * dm : 0;
      gacc += dt * (gRate + (drugsNow.has("sglt2") ? 10 : 0));
      while (gacc > 1) { gacc -= 1; const i = glu.spawn(); if (i < 0) break;
        const excrete = Math.random() < S.glycosuria;
        glu.data.set([excrete ? totalLen + 1 : lens[0] * (0.05 + Math.random() * 0.45), excrete ? 4 : 0, Math.random() * 6.28, 0, 0, 0, 0, 0], i * 8); }
      for (const P of [na, glu]) {
        for (let i = 0; i < P.n; i++) {
          if (!P.alive[i]) continue;
          P.age[i] += dt; const o = i * 8, d = P.data;
          const s = P.age[i] * speed;
          if (s < d[o]) {
            if (s > totalLen) { P.kill(i); continue; }
            posAt(s, tmp); const ph = d[o + 2] + P.age[i] * 3;
            tmp.x += Math.cos(ph) * 0.08; tmp.z += Math.sin(ph) * 0.08;
          } else {
            const out = s - d[o];
            if (out > 2.2) { P.kill(i); continue; }
            posAt(d[o], tmp); tmp.z -= out * 0.55; tmp.x += Math.cos(d[o + 2]) * out * 0.25; tmp.y += Math.sin(d[o + 2]) * out * 0.12;
          }
          P.set(i, tmp);
        }
        P.commit();
      }
    },
  };
}

// ════════════════════════════════════════════════════════════════════════════
// Viewer
// ════════════════════════════════════════════════════════════════════════════
export class Viewer {
  container: HTMLElement; overlay: HTMLDivElement; renderer: THREE.WebGLRenderer; scene: THREE.Scene;
  camera: THREE.PerspectiveCamera; controls: OrbitControls; built: Built | null = null;
  labels = new Map<string, { el: HTMLDivElement; pos: THREE.Vector3; on: boolean; w?: number; h?: number }>();
  raf = 0; last = performance.now(); ro: ResizeObserver; t = 0;
  speed = 1; showLabels = true; dot: THREE.Texture; ecgCanvas: HTMLCanvasElement | null = null;
  ecgBuf: number[] = []; lastArgs: [SimState, Set<DrugKey>, Patient, ClinicalEvent] | null = null; cut = true;
  sceneName: SceneName = "heart";
  bodyOpts: BodyOpts = { sex: "f", layers: { ...DEFAULT_LAYERS }, selected: null, findings: [], isolate: true, cut: false, labels: true };
  onPick: ((id: string | null) => void) | null = null;
  onHover: ((id: string | null) => void) | null = null;
  fly: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; k: number; s?: number } | null = null;
  ray = new THREE.Raycaster(); down = { x: 0, y: 0, t: 0 }; hoverT = 0;

  constructor(container: HTMLElement, overlay: HTMLDivElement, ecg: HTMLCanvasElement | null) {
    this.container = container; this.overlay = overlay; this.ecgCanvas = ecg;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, stencil: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block"; this.renderer.domElement.style.touchAction = "none";
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 18, 40);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.environmentIntensity = 0.55;
    this.scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a1010, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(5, 8, 7); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x6fa8ff, 1.4); rim.position.set(-6, 2, -8); this.scene.add(rim);
    const warm = new THREE.PointLight(0xff7a5a, 12, 14, 2); warm.position.set(0, 0, 3); this.scene.add(warm);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08; this.controls.minDistance = 2; this.controls.maxDistance = 70;
    this.dot = dotTexture();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(container);
    this.resize();
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => { this.down = { x: e.clientX, y: e.clientY, t: performance.now() }; this.fly = null; });
    el.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6 || performance.now() - this.down.t > 600) return;
      if (this.sceneName !== "body") return;
      const id = this.pickAt(e.clientX, e.clientY); this.onPick?.(id);
    });
    el.addEventListener("pointermove", (e) => {
      if (this.sceneName !== "body" || e.buttons) return;
      const now = performance.now(); if (now - this.hoverT < 60) return; this.hoverT = now;
      const id = this.pickAt(e.clientX, e.clientY); (this.built as BodyBuilt).hover?.(id); el.style.cursor = id ? "pointer" : "grab"; this.onHover?.(id);
    });
    el.addEventListener("pointerleave", () => { if (this.sceneName === "body") { (this.built as BodyBuilt).hover?.(null); this.onHover?.(null); } });
    const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); };
    loop();
  }

  resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + "px"; this.renderer.domElement.style.height = h + "px";
    this.camera.aspect = w / h;
    // pull back on narrow viewports
    this.camera.fov = w < 520 ? 55 : 42;
    this.camera.updateProjectionMatrix();
  }

  private ctx(): Ctx {
    return {
      dot: this.dot,
      label: (key, html, pos, accent) => {
        let L = this.labels.get(key);
        if (!L) {
          const el = document.createElement("div");
          el.style.cssText = "position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;pointer-events:none;font:600 11px/1.25 system-ui,-apple-system,Segoe UI,sans-serif;color:#f4f7ff;background:rgba(12,18,38,.72);border:1px solid rgba(160,190,255,.35);padding:3px 7px;border-radius:999px;backdrop-filter:blur(4px);";
          this.overlay.appendChild(el); L = { el, pos: pos.clone(), on: true }; this.labels.set(key, L);
        }
        if (L.el.innerHTML !== html) { L.el.innerHTML = html; L.w = 0; }
        L.pos.copy(pos); L.on = true;
        L.el.style.borderColor = accent ?? "rgba(160,190,255,.35)";
        L.el.style.color = accent ? accent : "#f4f7ff";
      },
      hideLabel: (key) => { const L = this.labels.get(key); if (L) { L.on = false; L.el.style.display = "none"; } },
    };
  }

  pickAt(cx: number, cy: number): string | null {
    const b = this.built as BodyBuilt; if (!b?.pickables) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    const hits = this.ray.intersectObjects(b.pickables(), false); const cz = b.cutZ();
    const ok = hits.filter((h) => cz === null || h.point.z <= cz + 1e-3);
    if (b.lifelike()) { // tap through the skin: prefer the organ under the finger over ribs/skull, then bone, then skin
      const sysOf = (h: THREE.Intersection) => (h.object as any).userData?.sys;
      const pick = ok.find((h) => b.idOf(h.object) !== "skin" && sysOf(h) !== "skeletal" && sysOf(h) !== "muscular") ?? ok.find((h) => b.idOf(h.object) !== "skin") ?? ok[0];
      return pick ? b.idOf(pick.object) : null;
    }
    const solid = ok.find((h) => { const id = b.idOf(h.object); const m = (h.object as THREE.Mesh).material as THREE.Material; return id !== "skin" && m.opacity > 0.3; });
    const any = ok.find((h) => b.idOf(h.object) !== "skin");
    const pick = solid ?? any ?? ok[0];
    return pick ? b.idOf(pick.object) : null;
  }

  flyTo(what: BodyView | string) {
    const b = this.built as BodyBuilt; if (!b?.frame) return;
    const f = b.frame(what, { aspect: this.camera.aspect, fov: this.camera.fov }); if (!f) return;
    const narrow = (this.container.clientWidth || 600) < 520;
    const p1 = f.target.clone().add(f.pos.clone().sub(f.target).multiplyScalar(narrow && what !== "full" && what !== "back" ? 1.25 : 1));
    this.fly = { p0: this.camera.position.clone(), p1, t0: this.controls.target.clone(), t1: f.target.clone(), k: 0, s: performance.now() };
  }

  setBody(o: BodyOpts) {
    const sexChanged = o.sex !== this.bodyOpts.sex; this.bodyOpts = o;
    if (this.sceneName !== "body") return;
    if (sexChanged || !(this.built as BodyBuilt)?.setOpts) this.setScene("body");
    else (this.built as BodyBuilt).setOpts(o);
  }

  setScene(name: SceneName) {
    if (this.built) { this.disposeGroup(this.built.group); this.scene.remove(this.built.group); }
    this.labels.forEach((L) => L.el.remove()); this.labels.clear();
    const ctx = this.ctx(); this.sceneName = name; this.fly = null;
    this.renderer.domElement.style.cursor = name === "body" ? "grab" : "";
    this.camera.far = name === "body" ? 260 : 100; this.camera.updateProjectionMatrix();
    this.controls.maxDistance = name === "body" ? 60 : 70; this.controls.minDistance = name === "body" ? 0.8 : 2;
    this.built = name === "body" ? buildBody(ctx, this.bodyOpts) : name === "glomerulus" ? buildGlomerulus(ctx) : name === "nephron" ? buildNephron(ctx) : name === "brain" ? buildBrain(ctx) : buildHeart(ctx);
    const fg = this.built.fog ?? [18, 40]; (this.scene.fog as THREE.Fog).near = fg[0]; (this.scene.fog as THREE.Fog).far = fg[1];
    this.built.setCut?.(name === "body" ? this.bodyOpts.cut : this.cut);
    const camStart = name !== "body" && this.cut && this.built.camCut ? this.built.camCut : this.built.cam;
    this.scene.add(this.built.group);
    const narrow = (this.container.clientWidth || 600) < 520;
    this.camera.position.copy(camStart).multiplyScalar(narrow ? 1.15 : 1);
    this.controls.target.copy(this.built.target);
    if (name === "body") { const f = (this.built as BodyBuilt).frame("full", { aspect: this.camera.aspect, fov: this.camera.fov }); if (f) { this.camera.position.copy(f.pos); this.controls.target.copy(f.target); } }
    this.controls.update();
    if (this.ecgCanvas) this.ecgCanvas.style.display = this.built.ecg ? "block" : "none";
    if (this.lastArgs) this.built.update(...this.lastArgs);
  }

  update(s: SimState, drugs: Set<DrugKey>, pt: Patient, ev: ClinicalEvent) {
    this.lastArgs = [s, drugs, pt, ev];
    this.built?.update(s, drugs, pt, ev);
  }
  setCut(on: boolean) {
    if (this.sceneName === "body") this.bodyOpts = { ...this.bodyOpts, cut: on };
    const changed = on !== this.cut; this.cut = on; this.built?.setCut?.(on);
    if (changed && this.built?.camCut) { this.camera.position.copy(on ? this.built.camCut : this.built.cam); this.controls.target.copy(this.built.target); }
    if (this.lastArgs && this.built) this.built.update(...this.lastArgs);
  }

  resetView() { if (this.sceneName === "body") { this.flyTo("full"); return; } if (this.built) { this.camera.position.copy(this.cut && this.built.camCut ? this.built.camCut : this.built.cam); this.controls.target.copy(this.built.target); } }

  frame() {
    const now = performance.now(); const rdt = Math.min(0.05, (now - this.last) / 1000); const dt = rdt * this.speed; this.last = now;
    this.t += dt;
    this.built?.tick(dt, this.t);
    if (this.fly) {
      const f = this.fly; f.k = Math.min(1, (now - (f.s ?? now)) / 650); const e = f.k < 0.5 ? 2 * f.k * f.k : 1 - Math.pow(-2 * f.k + 2, 2) / 2;
      this.camera.position.lerpVectors(f.p0, f.p1, e); this.controls.target.lerpVectors(f.t0, f.t1, e);
      if (f.k >= 1) this.fly = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    // labels
    const w = this.container.clientWidth, h = this.container.clientHeight; const p = new THREE.Vector3();
    const vis: { L: any; x: number; y: number }[] = [];
    this.labels.forEach((L) => {
      if (!L.on || !this.showLabels) { L.el.style.display = "none"; return; }
      p.copy(L.pos).project(this.camera);
      if (p.z > 1 || p.x < -1.1 || p.x > 1.1 || p.y < -1.1 || p.y > 1.1) { L.el.style.display = "none"; return; }
      L.el.style.display = "block";
      if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
      vis.push({ L, x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h });
    });
    // de-clutter: greedy downward nudge of overlapping labels (rects anchored bottom-centre)
    vis.sort((a, b) => a.y - b.y);
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const v of vis) {
      const lw = v.L.w || 80, lh = (v.L.h || 20) + 2; let y = v.y;
      for (let it = 0; it < 12; it++) {
        const hit = placed.find((r) => v.x - lw / 2 < r.x1 && v.x + lw / 2 > r.x0 && y - lh < r.y1 && y > r.y0);
        if (!hit) break; y = hit.y1 + lh;
      }
      placed.push({ x0: v.x - lw / 2, x1: v.x + lw / 2, y0: y - lh, y1: y });
      v.L.el.style.transform = `translate(${v.x}px, ${y}px) translate(-50%,-100%)`;
    }
    this.drawEcg();
  }

  drawEcg() {
    const c = this.ecgCanvas; if (!c || !this.built?.ecg || !this.lastArgs) return;
    const ph = (this.built as any).phase?.v ?? 0;
    // Synthetic ECG aligned to mechanical phase (QRS just before ejection)
    const x = ((ph + 0.06) % 1);
    const gauss = (m: number, s: number, a: number) => a * Math.exp(-((x - m) ** 2) / (2 * s * s));
    const m = this.built.ecgMode?.() ?? { st: 0, lvh: false };
    const R = m.lvh ? 1.45 : 1.0; // LVH voltage criteria
    const Tamp = m.lvh && m.st === 0 ? -0.12 : m.st > 0 ? 0.45 : m.st < 0 ? -0.1 : 0.3; // strain pattern / hyperacute T / inversion
    const stSeg = x > 0.04 && x < 0.26 ? m.st * 0.28 * Math.sin(Math.PI * (x - 0.04) / 0.22) ** 0.5 : 0;
    const y = gauss(0.9, 0.025, 0.15) + gauss(0.995, 0.006, -0.12) + gauss(0.01, 0.008, R) + gauss(0.03, 0.008, -0.25) + gauss(0.3, 0.04, Tamp) + stSeg;
    this.ecgBuf.push(y); if (this.ecgBuf.length > 220) this.ecgBuf.shift();
    const g = c.getContext("2d")!; const W = c.width, H = c.height;
    g.clearRect(0, 0, W, H); g.fillStyle = "rgba(5,10,24,.65)"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(80,255,160,.15)"; g.lineWidth = 1;
    for (let i = 0; i < W; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
    g.strokeStyle = "#5dff9c"; g.lineWidth = 2; g.beginPath();
    this.ecgBuf.forEach((val, i) => { const px = (i / 220) * W, py = H * 0.68 - val * H * 0.55; i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
    g.fillStyle = "#5dff9c"; g.font = "600 11px system-ui"; g.fillText(`${this.lastArgs[0].HR.toFixed(0)} bpm${m.st > 0 ? " · ST↑" : m.st < 0 ? " · ST↓" : m.lvh ? " · LVH strain" : ""}`, 6, 13);
  }

  disposeGroup(o: THREE.Object3D) {
    o.traverse((c: any) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m: any) => { m.map?.dispose?.(); m.bumpMap?.dispose?.(); m.dispose(); });
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    if (this.built) this.disposeGroup(this.built.group);
    this.labels.forEach((L) => L.el.remove());
    this.controls.dispose(); this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
