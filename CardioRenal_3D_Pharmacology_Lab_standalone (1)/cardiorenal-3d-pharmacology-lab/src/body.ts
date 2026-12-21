// Whole-body atlas scene: HRA (Visible Human) male/female bodies + registered BodyParts3D parts.
// Supports system layers (on / ghost / off), selection + isolation, coronal cut, and scenario findings
// rendered as organ tints, focal lesion markers, glow halos and labels.
import * as THREE from "three";
import { decodePackBytes, withCutFace, type Part } from "./anatomy";
import { META as FM } from "./atlasF";
import { META as MM } from "./atlasM";
import { packBytes } from "./packs";
import type { Built, Ctx } from "./scenes";
import { CATALOG, LESION_META, baseId, organLabel, type BodyFinding, type SystemKey, type LesionSite } from "./atlasCatalog";
import { morphFor, deform, type PartBox } from "./deform";

export type Sex = "f" | "m";
export type LayerMode = "on" | "ghost" | "off";
export type BodyView = "full" | "head" | "thorax" | "abdomen" | "pelvis" | "back";
export interface BodyOpts {
  sex: Sex; layers: Partial<Record<SystemKey, LayerMode>>; selected: string | null; findings: BodyFinding[];
  isolate: boolean; cut: boolean; labels: boolean;
  /** "lifelike": opaque lit skin with an anatomical window over the selected organ / findings. "atlas": glass skin. */
  look?: "lifelike" | "atlas"; tone?: number; drape?: boolean;
  /** Exaggeration applied to the gross-morphology deformations (0 = off, 1 = as described, up to 3). */
  morph?: number;
}
/** Skin tones (sRGB), darkest first. */
export const SKIN_TONES = [0x4a2c1c, 0x6e4329, 0x9a6844, 0xc89a78, 0xe3bfa2];
export const SKIN_TONE_NAMES = ["Deep", "Brown", "Medium", "Light", "Fair"];
export const DEFAULT_LAYERS: Record<SystemKey, LayerMode> = {
  integument: "ghost", skeletal: "on", nervous: "on", cardiovascular: "on", respiratory: "on", digestive: "on",
  urinary: "on", reproductive: "on", endocrine: "on", immune: "on", muscular: "off",
};

export interface BodyPartMeta { name: string; sys: SystemKey; c: number[]; r: number; lo: number[]; hi: number[] }
export function packMeta(sex: Sex) { return (sex === "f" ? FM : MM) as any as { parts: BodyPartMeta[]; bounds: number[][] }; }
export function partIds(sex: Sex) { return packMeta(sex).parts.map((p) => p.name); }

export interface BodyBuilt extends Built {
  setOpts: (o: BodyOpts) => void;
  pickables: () => THREE.Mesh[];
  idOf: (o: THREE.Object3D) => string | null;
  hover: (id: string | null) => void;
  frame: (what: BodyView | string, fit?: { aspect: number; fov: number }) => { pos: THREE.Vector3; target: THREE.Vector3 } | null;
  cutZ: () => number | null;
  lifelike: () => boolean;
  sex: Sex;
}

const S = 0.1; // cm → scene units

// Base colours (linear-ish sRGB hex) and material style per structure
const COL: Record<string, number> = {
  frontal: 0xe9b7a9, parietal: 0xe8c3a2, temporal: 0xdcaab6, occipital: 0xcdb2d2, insula_cingulate: 0xe6a38f,
  hippocampus: 0xe58fb0, basal_ganglia: 0x9fc5e8, thalamus: 0xa8d8b9, cerebellum: 0xd99a8c, hypothalamus: 0xf2c46d,
  ventricles: 0x4aa3ff, corpus_callosum: 0xf3eadb, midbrain: 0xd8b48f, pons: 0xd3a585, medulla: 0xcf9f80,
  spinal_cord: 0xf1dc95, optic_nerves: 0xf3d27a, eye: 0xf4f1ea,
  teeth: 0xfff8e8, tongue: 0xc75b5b, salivary: 0xe0b48a, tonsils: 0xd47a86, larynx: 0xbfd6dc, thyroid: 0xb3474a,
  airways: 0xcfe3ea, lung_RUL: 0xe99a9a, lung_RML: 0xf0aaa0, lung_RLL: 0xe58e96, lung_LUL: 0xeaa0a6, lung_LLL: 0xe48b92, diaphragm: 0xb5524a,
  heart_LV: 0xa52a2a, heart_RV: 0xb8403a, heart_LA: 0xc0504a, heart_RA: 0xb14848, heart_septum: 0x9a2a2a, heart_valves: 0xf2e2c4,
  coronary_arteries: 0xff3b30, cardiac_veins: 0x3b5bd6, aorta: 0xd92b2b, arch_branches: 0xd92b2b, pulmonary_arteries: 0x3d6fe0,
  pulmonary_veins: 0xe0443a, venae_cavae: 0x2f4fc8, renal_vessels: 0xc8325a, visceral_arteries: 0xe23a2f, portal_system: 0x6a54c8,
  hepatic_veins: 0x3550c8, pelvic_veins: 0x3550c8,
  esophagus: 0xd99080, stomach: 0xdc9a86, liver: 0x7b2d22, gallbladder: 0x4e8a3a, biliary_tree: 0x7fae3e, pancreas: 0xe8c07a,
  duodenum: 0xe2a48c, jejunum: 0xe6ae96, ileum: 0xe2a28c, caecum: 0xcfa07c, appendix: 0xd6927a, colon_ascending: 0xcf9f7a,
  colon_transverse: 0xd3a47f, colon_descending: 0xcf9d78, colon_sigmoid: 0xc99572, rectum: 0xc38a6b,
  spleen: 0x6c2340, thymus: 0xe8b8a0, adrenal: 0xe0a53a,
  kidney: 0x8e3a2e, ureters: 0xe0b070, bladder: 0xe0b394, urethra: 0xe0b070,
  uterus: 0xd98a8f, cervix: 0xe2a0a5, ovary: 0xf0d0b8, tube: 0xe8a0a8, breast: 0xf3c9a3, vagina: 0xe2a0a5,
  prostate: 0xc78670, seminal_vesicles: 0xe0b890, vas_deferens: 0xf0d8a8, testis: 0xeac8b4,
};
const BONE = 0xe9dfc8;
const OPACITY: Record<string, number> = { lung_RUL: 0.5, lung_RML: 0.5, lung_RLL: 0.5, lung_LUL: 0.5, lung_LLL: 0.5, breast: 0.35, ventricles: 0.75, diaphragm: 0.5, larynx: 0.8, airways: 0.85 };
const CUT_COLOR: Record<string, number> = { liver: 0x5e1d16, kidney: 0x7a2a20, spleen: 0x4c142c, heart_LV: 0x7a1c1c, heart_RV: 0x7a1c1c };

function skinMaterial(color: THREE.Color, clip: THREE.Plane[]) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uRim: { value: new THREE.Color(0xd6e6ff) }, uOpacity: { value: 0.2 }, uSel: { value: 0 } },
    vertexShader: `#include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mvPosition = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mvPosition.xyz);
      gl_Position = projectionMatrix*mvPosition; 
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform vec3 uColor; uniform vec3 uRim; uniform float uOpacity; uniform float uSel; varying vec3 vN; varying vec3 vV;
      void main(){
      #include <clipping_planes_fragment>
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
      vec3 c = mix(uColor, uRim, f*0.75) + vec3(0.25,0.45,0.9)*uSel*0.35;
      gl_FragColor = vec4(c, clamp(uOpacity*(0.3 + 2.4*f) + uSel*0.1, 0.0, 0.92)); }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide, clipping: true, clippingPlanes: clip,
  });
}

/** Lifelike skin: wrap-lit diffuse with subsurface red bleed, soft sheen and a camera-facing anatomical window
 * (front wall discarded inside a cone around uWin; the inner surface of the far wall shows as flesh). */
function lifeSkinMaterial(clip: THREE.Plane[]) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(SKIN_TONES[1]) }, uWin: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uSel: { value: 0 }, uEyeL: { value: new THREE.Vector4(0, 0, 0, 0) }, uEyeR: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: `#include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vec4 mvPosition = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mvPosition.xyz;
      vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*mvPosition;
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform vec3 uColor; uniform vec4 uWin[4]; uniform float uSel; uniform vec4 uEyeL; uniform vec4 uEyeR; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      float eyeOpen(vec4 e){ // almond palpebral fissure in front of the eyeball; returns <1 inside
        if (e.w <= 0.0 || vW.z < e.z) return 9.0;
        vec2 d = (vW.xy - e.xy) / vec2(e.w*0.92, e.w*0.31);
        d.y -= 0.18*d.x*d.x; return dot(d,d);
      }
      void main(){
      #include <clipping_planes_fragment>
      float edge = 0.0;
      float eo = min(eyeOpen(uEyeL), eyeOpen(uEyeR));
      if (eo < 1.0) discard;
      for (int i = 0; i < 4; i++) {
        vec4 wv = uWin[i]; if (wv.w <= 0.0) continue;
        vec3 toW = wv.xyz - cameraPosition; float dw = length(toW); vec3 dir = toW / dw;
        vec3 toP = vW - cameraPosition; float along = dot(toP, dir);
        float tanA = length(toP - dir*along) / max(along, 1e-3); float tanR = wv.w / dw;
        if (along < dw) { if (tanA < tanR) discard; edge = max(edge, 1.0 - smoothstep(tanR, tanR*1.06, tanA)); }
      }
      vec3 N = normalize(vN); vec3 V = normalize(vV);
      if (!gl_FrontFacing) { // inside of the body wall, seen through the window
        float l = 0.35 + 0.65*max(0.0, dot(-N, V));
        gl_FragColor = vec4(vec3(0.30,0.07,0.06)*l, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
      }
      vec3 L1 = normalize(vec3(-0.45,0.75,0.55)); vec3 L2 = normalize(vec3(0.7,0.15,0.45)); vec3 L3 = normalize(vec3(0.15,0.5,-1.0));
      float w = 0.4;
      float d1 = clamp((dot(N,L1)+w)/(1.0+w), 0.0, 1.0); float d2 = clamp((dot(N,L2)+w)/(1.0+w), 0.0, 1.0);
      float term = smoothstep(0.0,0.45,d1)*(1.0-smoothstep(0.45,0.95,d1));
      vec3 base = uColor;
      vec3 col = base*(1.05*d1 + 0.38*d2) + base*vec3(0.9,0.22,0.12)*term*0.45;
      float hemi = 0.5 + 0.5*N.y; col += base*mix(vec3(0.16,0.13,0.12), vec3(0.30,0.32,0.36), hemi);
      vec3 H = normalize(L1+V); float nh = max(dot(N,H),0.0);
      col += vec3(1.0,0.95,0.9)*(pow(nh,36.0)*0.10 + pow(nh,8.0)*0.035);
      float fr = pow(1.0-max(dot(N,V),0.0), 3.0);
      col += vec3(0.55,0.62,0.8)*fr*0.10 + vec3(1.0,0.85,0.75)*max(0.0,dot(N,L3))*fr*0.35;
      col += vec3(0.15,0.35,0.8)*uSel*0.18;
      col *= mix(0.18, 1.0, smoothstep(1.0, 1.7, eo)); // lash line
      // cut edge of the window: dermis (pink) over subcutaneous fat (yellow)
      col = mix(col, mix(vec3(0.85,0.62,0.30), vec3(0.75,0.32,0.30), smoothstep(0.35,0.9,edge)), edge);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, clipping: true, clippingPlanes: clip,
  });
}

/** Close-cropped natural hair: a thin shell lifted off the scalp of the scanned skin, tapering to nothing at the hairline. */
function hairGeometry(skin: THREE.BufferGeometry, sex: Sex) {
  const pos = skin.attributes.position as THREE.BufferAttribute; const nor = skin.attributes.normal as THREE.BufferAttribute;
  const idx = skin.index!; const n = pos.count;
  let yTop = -1e9; for (let i = 0; i < n; i++) yTop = Math.max(yTop, pos.getY(i));
  let zs = 0, xs = 0, c = 0, zmin = 1e9, zmax = -1e9;
  for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y > yTop - 13 && y < yTop - 7) { zs += pos.getZ(i); xs += pos.getX(i); c++; zmin = Math.min(zmin, pos.getZ(i)); zmax = Math.max(zmax, pos.getZ(i)); } }
  const zc = zs / Math.max(1, c), xc = xs / Math.max(1, c), rz = Math.max(4, (zmax - zmin) / 2);
  const front = sex === "f" ? 6.2 : 6.8, back = sex === "f" ? 15.5 : 13.5, thick = sex === "f" ? 0.95 : 0.42;
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const rel = yTop - pos.getY(i); if (rel > back + 1) { w[i] = 0; continue; }
    const t = Math.max(-1, Math.min(1, (pos.getZ(i) - zc) / rz)); // +1 face, -1 occiput
    const side = Math.abs(pos.getX(i) - xc) / rz;
    let lim = t > 0 ? front + (1 - t) * (back - front) * 0.42 : front + (back - front) * (0.42 + 0.58 * -t);
    if (t > 0.15 && side > 0.55) lim = Math.min(lim, front + 3.2); // temples / sideburns stay above the ear
    w[i] = Math.max(0, Math.min(1, (lim - rel) / 1.6));
  }
  return shellGeometry(skin, w, thick, 0.18);
}

/** Plain teaching drape: briefs for both sexes and a bandeau for the female model, fitted to the scanned skin. */
function drapeGeometry(skin: THREE.BufferGeometry, sex: Sex, parts: BodyPartMeta[]) {
  const pos = skin.attributes.position as THREE.BufferAttribute; const n = pos.count; const w = new Float32Array(n);
  const P = (id: string) => parts.find((p) => p.name === id);
  const hl = P("hip_L"), hr = P("hip_R"); if (!hl || !hr) return null;
  const crest = Math.max(hl.hi[1], hr.hi[1]); const hipLo = Math.min(hl.lo[1], hr.lo[1]);
  const halfW = Math.max(hl.hi[0], -hr.lo[0]) + 6;
  const waist = crest - (sex === "f" ? 7 : 6); const crotch = sex === "m" ? hipLo - 9.5 : hipLo - 4.5;
  const bl = P("breast_L"), br = P("breast_R");
  const s = (e0: number, e1: number, x: number) => Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  const band = sex === "f" && bl && br ? [Math.min(bl.lo[1], br.lo[1]) - 1.5, Math.max(bl.hi[1], br.hi[1]) - 6, Math.max(bl.hi[0], -br.lo[0]) + 1.2] : [0, 0, 0];
  // shell covers a margin past the hems; the shader cuts the hems crisply from the same analytic outline
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), ax = Math.abs(x);
    let v = 0;
    if (ax < halfW + 2) { const leg = crotch + 0.62 * ax; v = Math.min(s(leg - 2.5, leg - 0.5, y), s(waist + 2.5, waist + 0.5, y), s(halfW + 2, halfW + 0.5, ax)); }
    if (band[2]) { const [bot, top, bw] = band; if (ax < bw + 2) v = Math.max(v, Math.min(s(bot - 2.5, bot - 0.5, y), s(top + 2.5, top + 0.5, y), s(bw + 2, bw + 0.5, ax))); }
    w[i] = v;
  }
  const geo = shellGeometry(skin, w, 0.3, 0.0, 6);
  geo.userData.outline = { waist, crotch, halfW, bot: band[0], top: band[1], bw: band[2] };
  return geo;
}
function drapeMaterial(geo: THREE.BufferGeometry, clip: THREE.Plane[]) {
  const o = geo.userData.outline;
  const m = new THREE.MeshPhysicalMaterial({ color: 0x24334a, roughness: 0.9, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x6b7f9e), clippingPlanes: clip,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uO = { value: new THREE.Vector3(o.waist, o.crotch, o.halfW) }; sh.uniforms.uB = { value: new THREE.Vector3(o.bot, o.top, o.bw) };
    sh.vertexShader = "varying vec3 vLoc;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLoc = position;");
    sh.fragmentShader = "varying vec3 vLoc; uniform vec3 uO; uniform vec3 uB;\n" + sh.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      float ax = abs(vLoc.x); float leg = uO.y + 0.62*ax;
      float dB = min(min(vLoc.y - leg, uO.x - vLoc.y), uO.z - ax);
      float dT = uB.z > 0.0 ? min(min(vLoc.y - uB.x, uB.y - vLoc.y), uB.z - ax) : -1.0;
      float dd = max(dB, dT); if (dd < 0.0) discard;
      float hem = smoothstep(0.0, 0.55, dd);`).replace("#include <dithering_fragment>", "#include <dithering_fragment>\n gl_FragColor.rgb *= mix(0.62, 1.0, hem);");
  };
  return m;
}

/** Offset a weighted region of the skin outward along the normals (hair, drapes). Alpha follows the weight so edges are soft. */
function shellGeometry(skin: THREE.BufferGeometry, w: Float32Array, thick: number, rough: number, sharp = 1) {
  const pos = skin.attributes.position as THREE.BufferAttribute; const nor = skin.attributes.normal as THREE.BufferAttribute;
  const idx = skin.index!; const n = pos.count;
  const out = new Float32Array(n * 3); const keep: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = w[i] * w[i] * (3 - 2 * w[i]); const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const noise = 1 + rough * Math.sin(x * 2.1 + z * 1.3) * Math.sin(y * 2.7 - x * 0.9) + rough * 0.55 * Math.sin(z * 5.3 + y * 4.1);
    const d = thick * k * noise + 0.04;
    out[i * 3] = x + nor.getX(i) * d; out[i * 3 + 1] = y + nor.getY(i) * d; out[i * 3 + 2] = z + nor.getZ(i) * d;
  }
  for (let f = 0; f < idx.count; f += 3) { const a = idx.getX(f), b = idx.getX(f + 1), cc = idx.getX(f + 2); if (w[a] > 0 || w[b] > 0 || w[cc] > 0) keep.push(a, b, cc); }
  const col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 4] = 1; col[i * 4 + 1] = 1; col[i * 4 + 2] = 1; col[i * 4 + 3] = Math.min(1, Math.pow(w[i], 0.7) * 1.15 * sharp); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(out, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 4)); g.setIndex(keep); g.computeVertexNormals();
  return g;
}

function bumpyBlob(seed: number, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position as THREE.BufferAttribute;
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const k = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.18 * Math.sin(3.1 * x + k[0]) * Math.sin(2.7 * y + k[1]) + 0.12 * Math.sin(4.3 * z + k[2]) + 0.05 * Math.sin(9 * x * y + k[0]);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals(); return g;
}

/** Site anchor: a point inside the part, pulled from an extreme surface vertex toward the centroid. */
function siteAnchor(base: Float32Array, c: THREE.Vector3, site: LesionSite | undefined, side: number, depth = 0.35) {
  if (!site || site === "diffuse" || site === "central") return c.clone();
  const d = site === "upper" ? [0, 1, 0] : site === "lower" ? [0, -1, 0] : site === "anterior" ? [0, 0, 1] : site === "posterior" ? [0, 0, -1]
    : site === "lateral" ? [side || 1, 0, 0] : [-(side || 1), 0, 0];
  let best = -1e9, bi = 0; const n = base.length / 3;
  for (let i = 0; i < n; i += 3) { const s = base[i * 3] * d[0] + base[i * 3 + 1] * d[1] + base[i * 3 + 2] * d[2]; if (s > best) { best = s; bi = i; } }
  const e = new THREE.Vector3(base[bi * 3], base[bi * 3 + 1], base[bi * 3 + 2]);
  return e.lerp(c, depth);
}

const FOCAL = new Set(["mass", "haemorrhage", "stone", "ulcer", "effusion", "infection", "thrombus", "obstruction", "fracture", "infarct"]);

export function buildBody(ctx: Ctx, initial: BodyOpts): BodyBuilt {
  const sex = initial.sex;
  const meta = packMeta(sex);
  const P = decodePackBytes("body_" + sex, (sex === "f" ? FM : MM) as any, packBytes(sex === "f" ? "atlasF" : "atlasM")) as Record<string, Part>;
  const root = new THREE.Group(); const g = new THREE.Group(); g.scale.setScalar(S); root.add(g);
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1000);
  const clip = [cutPlane];

  interface Item { id: string; base: string; sys: SystemKey; mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial | THREE.ShaderMaterial; color: THREE.Color; op: number; c: THREE.Vector3; r: number; m: BodyPartMeta; pos0: Float32Array; morphKey: string }
  const items = new Map<string, Item>();
  let skinBack: THREE.Mesh | null = null; let hair: THREE.Mesh | null = null; let eyes: THREE.Group | null = null; let drape: THREE.Mesh | null = null; let skinLife: THREE.ShaderMaterial | null = null;
  const pickSet = new Set<string>();
  /** In lifelike mode internal anatomy is drawn only where the skin window marked the stencil buffer. */
  const stencilOnly = (m: THREE.Material, on: boolean) => {
    if (on) { m.stencilWrite = true; m.stencilRef = 2; m.stencilFunc = THREE.EqualStencilFunc; m.stencilZPass = THREE.KeepStencilOp; m.stencilFail = THREE.KeepStencilOp; m.stencilZFail = THREE.KeepStencilOp; }
    else { m.stencilWrite = false; m.stencilFunc = THREE.AlwaysStencilFunc; }
  };
  for (const pm of meta.parts) {
    const part = P[pm.name]; if (!part) continue;
    const b = baseId(pm.name);
    const isBone = pm.sys === "skeletal";
    const col = new THREE.Color(pm.name === "skin" ? (sex === "f" ? 0x9a6a4e : 0x8a5d44) : isBone ? BONE : (COL[b] ?? 0xd0a090));
    let mat: THREE.MeshPhysicalMaterial | THREE.ShaderMaterial;
    const op = OPACITY[b] ?? 1;
    if (pm.name === "skin") mat = skinMaterial(col, clip);
    else {
      const pmat = new THREE.MeshPhysicalMaterial({
        color: col.clone(), roughness: isBone ? 0.62 : pm.sys === "cardiovascular" ? 0.32 : 0.45, metalness: 0,
        clearcoat: isBone ? 0.15 : 0.55, clearcoatRoughness: 0.3, sheen: isBone ? 0 : 0.25, sheenColor: new THREE.Color(0xffd0c0),
        clippingPlanes: clip, transparent: op < 1, opacity: op, depthWrite: op >= 1,
      });
      mat = withCutFace(pmat, CUT_COLOR[b] ?? col.clone().multiplyScalar(0.72).getHex());
    }
    const mesh = new THREE.Mesh(part.geo, mat); mesh.frustumCulled = false; mesh.userData.id = pm.name; mesh.userData.sys = pm.sys;
    if (pm.name === "skin") {
      mesh.renderOrder = 20; mesh.userData.ghostMat = mat;
      const front = lifeSkinMaterial(clip); front.side = THREE.FrontSide; mesh.userData.lifeMat = front; skinLife = front;
      // inner surface of the body wall: only reachable through the window, so it marks the window in the stencil buffer
      const back = lifeSkinMaterial(clip); back.uniforms = front.uniforms; back.side = THREE.BackSide;
      back.stencilWrite = true; back.stencilRef = 2; back.stencilFunc = THREE.AlwaysStencilFunc; back.stencilZPass = THREE.ReplaceStencilOp;
      skinBack = new THREE.Mesh(part.geo, back); skinBack.frustumCulled = false; skinBack.renderOrder = -0.5; skinBack.visible = false; g.add(skinBack);
      hair = new THREE.Mesh(hairGeometry(part.geo, sex), new THREE.MeshPhysicalMaterial({ color: 0x15100c, roughness: 0.78, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x5a4a40), clippingPlanes: clip,
        vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      hair.frustumCulled = false; hair.renderOrder = 1; hair.visible = false; g.add(hair);
      const dg = drapeGeometry(part.geo, sex, meta.parts);
      if (dg) { dg.deleteAttribute("color"); drape = new THREE.Mesh(dg, drapeMaterial(dg, clip)); drape.frustumCulled = false; drape.renderOrder = 0; drape.visible = false; g.add(drape); }
      eyes = new THREE.Group(); eyes.visible = false; g.add(eyes);
      for (const side of ["eye_L", "eye_R"]) {
        const em = meta.parts.find((x) => x.name === side); if (!em) continue;
        const r = 1.18; const c = new THREE.Vector3(em.c[0], em.c[1], em.hi[2] - r - 0.05);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xa09482, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, clippingPlanes: clip }));
        const iris = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.MeshPhysicalMaterial({ color: 0x3a2213, roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.02, clippingPlanes: clip }));
        const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.24, 40), new THREE.MeshBasicMaterial({ color: 0x040302, clippingPlanes: clip }));
        iris.position.set(0, 0, r + 0.012); pupil.position.set(0, 0, r + 0.02);
        const eg = new THREE.Group(); eg.add(ball, iris, pupil); eg.position.copy(c); eyes.add(eg);
        const u = (skinLife!.uniforms[side === "eye_L" ? "uEyeL" : "uEyeR"].value as THREE.Vector4); u.set(c.x * S, (c.y + 0.05) * S, c.z * S, 1.25 * S);
      }
    } else if (op < 1) mesh.renderOrder = 10;
    g.add(mesh);
    items.set(pm.name, { id: pm.name, base: b, sys: pm.sys, mesh, mat, color: col, op, c: new THREE.Vector3(...(pm.c as [number, number, number])), r: pm.r, m: pm,
      pos0: new Float32Array((part.geo.attributes.position as THREE.BufferAttribute).array as Float32Array), morphKey: "" });
  }

  const zc = ["heart_LV", "liver", "kidney_L", "stomach"].map((k) => items.get(k)?.c.z).filter((x) => x !== undefined) as number[];
  const cutZcm = zc.length ? zc.reduce((a, b) => a + b, 0) / zc.length + 1.5 : -4;
  // lesion layer
  const lesions = new THREE.Group(); g.add(lesions);
  const halos: { sp: THREE.Sprite; base: number; ph: number }[] = [];
  const pulsing: { it: Item; color: THREE.Color; amp: number }[] = [];
  let opts = initial; let hoverId: string | null = null; let selPulse = 0;

  const disposeLesions = () => {
    lesions.children.slice().forEach((o) => { lesions.remove(o); (o as any).geometry?.dispose?.(); const m = (o as any).material; if (m && !Array.isArray(m)) m.dispose(); });
    halos.length = 0; pulsing.length = 0;
  };

  const modeOf = (it: Item): LayerMode => opts.layers[it.sys] ?? DEFAULT_LAYERS[it.sys];
  const findingsFor = (id: string) => opts.findings.filter((f) => f.organ === id || (f.organ === baseId(id) && f.organ !== id));
  const affected = () => { const s = new Set<string>(); items.forEach((it) => { if (findingsFor(it.id).length) s.add(it.id); }); return s; };

  // ── gross morphology: the finding actually deforms the organ's mesh ──
  const applyMorph = (it: Item, fs: BodyFinding[]) => {
    const amp = opts.morph == null ? 1 : Math.max(0, Math.min(3, opts.morph));
    const key = amp <= 0 || !fs.length ? "" : fs.map((f) => `${f.type}:${(f.severity ?? 0).toFixed(2)}:${f.site ?? ""}:${(f.label ?? "").slice(0, 28)}`).join("|") + "@" + amp.toFixed(2);
    if (key === it.morphKey) return;
    it.morphKey = key;
    const attr = it.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    if (!key) { arr.set(it.pos0); attr.needsUpdate = true; it.mesh.geometry.computeVertexNormals(); return; }
    const box: PartBox = { c: [it.c.x, it.c.y, it.c.z], lo: it.m.lo, hi: it.m.hi, r: it.r };
    const ops = fs.flatMap((f) => morphFor(it.id, f, box)?.ops ?? []);
    const np = ops.length ? deform(it.pos0, box, ops, amp) : null;
    arr.set(np ?? it.pos0); attr.needsUpdate = true; it.mesh.geometry.computeVertexNormals();
  };

  const apply = () => {
    disposeLesions();
    cutPlane.constant = opts.cut ? cutZcm * S : 1000; // world units; keeps z < cutZ (posterior half) when cut
    const aff = affected();
    items.forEach((it) => { if (it.id !== "skin") applyMorph(it, findingsFor(it.id)); });
    const sel = opts.selected && items.has(opts.selected) ? opts.selected : null;
    const isoSet = new Set<string>(); if (sel) isoSet.add(sel);
    const spotlight = opts.isolate && !sel && opts.findings.length > 0; // findings present, nothing picked: ghost the unaffected
    const isolating = opts.isolate && (!!sel || spotlight);
    const life = opts.look === "lifelike";
    // windows open for a picked organ or the scenario's own findings; simulator-derived findings glow through the skin instead
    const hasManual = opts.findings.some((f) => !f.auto);
    const winIds = new Set<string>(); items.forEach((it) => { if (it.id !== "skin" && it.sys !== "integument" && opts.findings.some((f) => (hasManual ? !f.auto : true) && (f.organ === it.id || (f.organ === it.base && f.organ !== it.id)))) winIds.add(it.id); });
    const winOn = life && ((!!sel && sel !== "skin") || winIds.size > 0);
    if (skinBack) skinBack.visible = life; if (hair) hair.visible = life; if (eyes) eyes.visible = life; if (drape) drape.visible = life && opts.drape !== false;
    for (const o of [hair, drape]) if (o) { const mm = o.material as THREE.Material; mm.stencilWrite = true; mm.stencilRef = 2; mm.stencilFunc = THREE.NotEqualStencilFunc; mm.stencilZPass = THREE.KeepStencilOp; }
    pickSet.clear();
    items.forEach((it) => {
      let mode = modeOf(it);
      if (aff.has(it.id) && mode === "off") mode = "ghost"; // never hide a diseased organ completely
      if (it.id === sel && mode !== "on") mode = "on";
      let faint = false;
      if (!life && isolating && !isoSet.has(it.id) && mode !== "off" && it.id !== "skin" && !aff.has(it.id)) { faint = true; mode = "ghost"; }
      // lifelike dissection view: keep the organs real; only see through the bones that sit over the window
      if (life && winOn && it.sys === "skeletal" && mode === "on" && !isoSet.has(it.id) && !aff.has(it.id)) { mode = "ghost"; faint = true; }
      if (life && winOn && isolating && it.sys !== "skeletal" && mode !== "off" && it.id !== "skin" && !isoSet.has(it.id) && !aff.has(it.id) && sel) mode = "ghost";
      it.mesh.visible = mode !== "off";
      if (it.mesh.visible) pickSet.add(it.id);
      if (life && it.id !== "skin") { stencilOnly(it.mat, winOn); if (!winOn) it.mesh.visible = false; }
      if (it.id === "skin") {
        if (opts.look === "lifelike") {
          const m = it.mesh.userData.lifeMat as THREE.ShaderMaterial; it.mesh.material = m; it.mat = m; it.mesh.visible = true; it.mesh.renderOrder = -1; pickSet.add("skin");
          m.uniforms.uColor.value.setHex(SKIN_TONES[Math.max(0, Math.min(SKIN_TONES.length - 1, opts.tone ?? 1))]);
          m.uniforms.uSel.value = sel === "skin" ? 1 : 0;
          // anatomical windows: over the selected organ, else one per organ carrying a scenario finding (max 4)
          const wins = m.uniforms.uWin.value as THREE.Vector4[]; wins.forEach((w) => w.set(0, 0, 0, 0));
          const winFor = (id: string, k: number) => {
            const x = items.get(id); if (!x || k > 3) return;
            const ext = Math.max(x.m.hi[0] - x.m.lo[0], x.m.hi[1] - x.m.lo[1]);
            const f = findingsFor(id)[0];
            if (ext > 40) { // vessels, skeleton, nerves: open over the lesion's site, not the whole tree
              const a = f ? siteAnchor(P[id].base, x.c, f.site, x.c.x >= 0 ? 1 : -1) : x.c; wins[k].set(a.x * S, a.y * S, a.z * S, 6 * S); return;
            }
            const c = new THREE.Vector3(...x.m.lo).add(new THREE.Vector3(...x.m.hi)).multiplyScalar(0.5);
            wins[k].set(c.x * S, c.y * S, c.z * S, Math.max(4.5, Math.min(ext * 0.6 + 2, 16)) * S);
          };
          if (sel && sel !== "skin") winFor(sel, 0);
          else [...winIds].slice(0, 4).forEach((id, k) => winFor(id, k));
          return;
        }
        const gm = it.mesh.userData.ghostMat as THREE.ShaderMaterial; it.mesh.material = gm; it.mat = gm; it.mesh.renderOrder = 20;
        const m = gm; m.uniforms.uOpacity.value = mode === "on" ? 0.6 : 0.2; m.uniforms.uSel.value = sel === "skin" ? 1 : 0; return;
      }
      const m = it.mat as THREE.MeshPhysicalMaterial;
      m.color.copy(it.color); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 1;
      const fs = findingsFor(it.id);
      let op = mode === "ghost" ? Math.min(faint ? 0.06 : 0.14, it.op) : it.op;
      // skull goes translucent when the brain is visible so the brain can be read
      if (it.base === "skull" && mode === "on" && (opts.layers.nervous ?? DEFAULT_LAYERS.nervous) === "on") op = 0.42;
      if (it.base === "salivary" && mode === "on") op = Math.min(op, 0.7);
      if (fs.length) {
        const f = fs[0]; const lc = new THREE.Color(LESION_META[f.type]?.color ?? "#ff5555");
        const sv = Math.max(0.15, Math.min(1, f.severity));
        const diffuse = !FOCAL.has(f.type) || f.site === "diffuse";
        m.color.lerp(lc, diffuse ? 0.5 + 0.4 * sv : 0.18);
        if (diffuse) { m.emissive.copy(lc).multiplyScalar(0.2 + 0.3 * sv); pulsing.push({ it, color: lc, amp: 0.22 + 0.35 * sv }); }
        else { m.emissive.copy(lc).multiplyScalar(0.06 + 0.1 * sv); }
        if (FOCAL.has(f.type) && op > 0.8) op = 0.72; // let the internal lesion show through
        // enlargement / atrophy scale about centroid
      }
      m.opacity = op; m.transparent = op < 1; m.depthWrite = op >= 0.95; m.needsUpdate = true;
      it.mesh.renderOrder = op < 1 ? (mode === "ghost" ? 15 : 10) : 0;
      if (it.id === sel) m.emissive.add(new THREE.Color(0x1d3f66));
    });
    // focal lesion markers
    let k = 0;
    for (const f of opts.findings) {
      const targets = [...items.values()].filter((it) => it.id === f.organ || (it.base === f.organ && it.id !== f.organ) );
      for (const it of targets) {
        k++;
        const sv = Math.max(0.15, Math.min(1, f.severity)); const lc = new THREE.Color(LESION_META[f.type]?.color ?? "#ff5555");
        const side = it.c.x >= 0 ? 1 : -1;
        const anchor = siteAnchor(P[it.id].base, it.c, f.site ?? (f.type === "effusion" ? "lower" : f.type === "ulcer" ? "anterior" : undefined), side, f.type === "ulcer" ? 0.05 : 0.35);
        const R = Math.max(0.5, Math.min(it.r * (0.16 + 0.22 * sv), 6));
        let obj: THREE.Object3D | null = null;
        const mk = (geo: THREE.BufferGeometry, color: number | THREE.Color, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
          new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, emissive: new THREE.Color(color).multiplyScalar(0.25), clippingPlanes: clip, ...o }));
        if (FOCAL.has(f.type) && f.site !== "diffuse") {
          if (f.type === "mass") { obj = mk(bumpyBlob(7 + k), 0xd8c8f0, { roughness: 0.55, emissive: new THREE.Color(0x3a2060) }); obj.scale.setScalar(R); }
          else if (f.type === "haemorrhage") { obj = mk(bumpyBlob(11 + k), 0x5d0a12, { emissive: new THREE.Color(0x2a0006) }); obj.scale.setScalar(R); }
          else if (f.type === "infection") { obj = mk(bumpyBlob(17 + k), 0xd9e27a, { emissive: new THREE.Color(0x404800), transparent: true, opacity: 0.9 }); obj.scale.setScalar(R * 0.9); }
          else if (f.type === "infarct") { obj = mk(bumpyBlob(23 + k, 2), 0x8d8aa0, { emissive: new THREE.Color(0x15142a), roughness: 0.8 }); obj.scale.set(R, R * 0.8, R); }
          else if (f.type === "effusion") { obj = mk(new THREE.SphereGeometry(1, 32, 20), 0x5aa8ff, { transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.1, clearcoat: 1, emissive: new THREE.Color(0x0a2a55) }); obj.scale.set(it.r * 0.55, it.r * (0.12 + 0.3 * sv), it.r * 0.5); }
          else if (f.type === "stone") {
            const grp = new THREE.Group(); const n = 2 + Math.round(sv * 4);
            for (let i = 0; i < n; i++) { const s = mk(new THREE.DodecahedronGeometry(1, 0), 0xf2c94c, { roughness: 0.7, emissive: new THREE.Color(0x3a2a00) }); s.scale.setScalar(0.35 + 0.35 * Math.random() * (0.5 + sv)); s.position.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6); grp.add(s); }
            obj = grp;
          }
          else if (f.type === "ulcer") { obj = mk(new THREE.CylinderGeometry(1, 0.6, 0.35, 28), 0x5a1010, { emissive: new THREE.Color(0x300000) }); obj.scale.set(R * 0.7, 1, R * 0.7); obj.lookAt(anchor.clone().sub(it.c).add(anchor)); obj.rotateX(Math.PI / 2); }
          else if (f.type === "thrombus") { obj = mk(new THREE.CapsuleGeometry(0.5, 1.6, 6, 12), 0x4a1060, { emissive: new THREE.Color(0x200830) }); obj.scale.setScalar(Math.max(0.7, R * 0.5)); }
          else if (f.type === "obstruction") { obj = mk(new THREE.TorusGeometry(1, 0.32, 12, 36), 0xf472b6, { emissive: new THREE.Color(0x501030) }); obj.scale.setScalar(Math.max(0.8, R * 0.6)); obj.rotation.x = Math.PI / 2; }
          else if (f.type === "fracture") { obj = mk(new THREE.BoxGeometry(1, 0.12, 1), 0xff7a1a, { emissive: new THREE.Color(0x802a00), transparent: true, opacity: 0.85 }); obj.scale.setScalar(Math.max(1.2, it.r * 0.5)); obj.rotation.set(0.5, 0.3, 0.4); }
        }
        if (obj) { obj.position.copy(anchor); obj.traverse((o) => { o.renderOrder = 20; const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm && life) stencilOnly(mm, true); }); lesions.add(obj); }
        // halo (visible through tissue)
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctx.dot, color: lc, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
        const hs = Math.max(2.4, Math.min(it.r * 0.8, 10)) * (0.55 + 0.45 * sv);
        sp.scale.setScalar(hs); sp.position.copy(anchor); sp.renderOrder = 30; lesions.add(sp); halos.push({ sp, base: hs, ph: k * 1.7 });
        if (opts.labels !== false) ctx.label("f_" + k, `<span style="color:#fff"><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${LESION_META[f.type]?.color};margin-right:5px;vertical-align:1px"></i><b>${f.label || LESION_META[f.type]?.label}</b><span style="opacity:.7"> · ${organLabel(it.id)}</span></span>`, anchor.clone().multiplyScalar(S).add(new THREE.Vector3(0, hs * S * 0.45, 0)), LESION_META[f.type]?.color);
      }
    }
    for (let i = k + 1; i <= 40; i++) ctx.hideLabel("f_" + i);
    // selection label
    if (sel) {
      const it = items.get(sel)!; const top = new THREE.Vector3(it.c.x, it.m.hi[1], it.c.z);
      ctx.label("sel", `${organLabel(sel)}`, top.multiplyScalar(S).add(new THREE.Vector3(0, 0.25, 0)), "#9ad1ff");
    } else ctx.hideLabel("sel");
    // overview labels when idle
    const OVER = ["brain:frontal_L", "heart_LV", "lung_RUL", "liver", "stomach", "kidney_L", "bladder"];
    OVER.forEach((key, i) => {
      const [lab, id] = key.includes(":") ? key.split(":") : [null, key];
      const it = items.get(id);
      if (!it || sel || !opts.labels || opts.findings.length || !pickSet.has(id) || modeOf(it) !== "on") { ctx.hideLabel("o" + i); return; }
      const name = lab === "brain" ? "Brain" : id === "heart_LV" ? "Heart" : id === "lung_RUL" ? "Lungs" : id === "kidney_L" ? "Kidneys" : id === "colon_transverse" ? "Large bowel" : organLabel(id);
      ctx.label("o" + i, name, it.c.clone().multiplyScalar(S));
    });
  };

  const frameFor = (what: BodyView | string, fit?: { aspect: number; fov: number }): { pos: THREE.Vector3; target: THREE.Vector3 } | null => {
    const b = meta.bounds; const H = (b[1][1] - b[0][1]) * S; const top = b[1][1] * S;
    if (fit && (what === "full" || what === "back")) {
      const t = Math.tan((fit.fov * Math.PI) / 360); const W = (b[1][0] - b[0][0]) * S;
      const d = Math.max((H * 1.06) / (2 * t), (W * 1.04) / (2 * t * fit.aspect)) + 1.2;
      const az = what === "back" ? Math.PI : 0; const ty = (b[0][1] + b[1][1]) / 2 * S;
      return { target: new THREE.Vector3(0, ty, -0.3), pos: new THREE.Vector3(Math.sin(az) * d, ty + 0.02 * H, Math.cos(az) * d - 0.3) };
    }
    const views: Record<string, [number, number, number, number]> = { // [targetY, dist, camY offset, az]
      full: [(b[0][1] + b[1][1]) / 2 * S, H * 1.42, 0.04 * H, 0],
      head: [top - 1.1, 5.2, 0.2, 0.25], thorax: [top - 4.4, 8.2, 0.4, 0.2], abdomen: [top - 6.6, 8.6, 0.4, 0.15], pelvis: [top - 8.9, 8, 0.6, 0.15],
      back: [(b[0][1] + b[1][1]) / 2 * S, H * 1.42, 0.04 * H, Math.PI],
    };
    if (views[what]) {
      const [ty, d, cy, az] = views[what];
      return { target: new THREE.Vector3(0, ty, -0.3), pos: new THREE.Vector3(Math.sin(az) * d, ty + cy, Math.cos(az) * d - 0.3) };
    }
    if (what === "findings") {
      const aff = [...affected()].map((id) => items.get(id)!).filter((x) => x && x.id !== "skin");
      if (!aff.length) return frameFor("full");
      const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      aff.forEach((x) => { lo.min(new THREE.Vector3(...x.m.lo)); hi.max(new THREE.Vector3(...x.m.hi)); });
      const c = lo.clone().add(hi).multiplyScalar(0.5 * S); const ext = Math.max(hi.y - lo.y, (hi.x - lo.x) * 0.9, 12) * S;
      const d = Math.min(H * 1.42, ext * 2.1 + 2.2);
      return { target: c, pos: c.clone().add(new THREE.Vector3(0, 0.08 * d, d)) };
    }
    const it = items.get(what); if (!it) return null;
    const c = it.c.clone().multiplyScalar(S); const d = Math.max(2.6, it.r * S * 7.5);
    const lateral = Math.abs(it.c.x) > 6 ? Math.sign(it.c.x) * 0.45 : 0.18;
    return { target: c, pos: c.clone().add(new THREE.Vector3(lateral * d, 0.18 * d, 0.9 * d)) };
  };

  apply();
  const full = frameFor("full")!;
  const api: BodyBuilt = {
    group: root, cam: full.pos, target: full.target, fog: [60, 120], sex,
    update() { /* body atlas is driven by setOpts */ },
    setCut(on) { opts = { ...opts, cut: on }; apply(); },
    tick(dt, t) {
      selPulse += dt;
      halos.forEach((h) => { const s = h.base * (0.85 + 0.2 * Math.sin(t * 3 + h.ph)); h.sp.scale.setScalar(s); (h.sp.material as THREE.SpriteMaterial).opacity = 0.32 + 0.16 * Math.sin(t * 3 + h.ph); });
      pulsing.forEach((p) => { const m = p.it.mat as THREE.MeshPhysicalMaterial; m.emissive.copy(p.color).multiplyScalar(p.amp * (0.6 + 0.4 * Math.sin(t * 2.6))); });
      const sel = opts.selected ? items.get(opts.selected) : null;
      if (sel && sel.id !== "skin" && !findingsFor(sel.id).length) { const m = sel.mat as THREE.MeshPhysicalMaterial; m.emissive.setRGB(0.06, 0.16, 0.3).multiplyScalar(0.7 + 0.5 * Math.sin(selPulse * 4)); }
      if (hoverId && hoverId !== opts.selected) { const h = items.get(hoverId); if (h && h.id !== "skin" && !findingsFor(h.id).length) (h.mat as THREE.MeshPhysicalMaterial).emissive.setRGB(0.1, 0.13, 0.18); }
    },
    setOpts(o) { opts = o; apply(); },
    pickables() { return [...items.values()].filter((it) => pickSet.has(it.id)).map((it) => it.mesh); },
    lifelike() { return opts.look === "lifelike"; },
    idOf(o) { return (o as any).userData?.id ?? null; },
    hover(id) {
      if (hoverId && hoverId !== id) { const h = items.get(hoverId); if (h && h.id !== "skin" && !findingsFor(h.id).length && h.id !== opts.selected) (h.mat as THREE.MeshPhysicalMaterial).emissive.setRGB(0, 0, 0); }
      hoverId = id;
    },
    frame: frameFor,
    cutZ() { return opts.cut ? cutZcm * S : null; },
  };
  return api;
}

export function catalogFor(id: string) { return CATALOG[baseId(id)]; }
