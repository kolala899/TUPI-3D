// Decodes the packed BodyParts3D meshes (quantised Int16 positions + indices + optional per-vertex tag).
import * as THREE from "three";

export interface PartInfo { name: string; nv: number; ni: number; voff: number; ioff: number; i32: boolean; aoff: number }
export interface PackMeta { parts: PartInfo[]; lo: number[]; scale: number[]; [k: string]: any }

export interface Part { geo: THREE.BufferGeometry; tag: Uint8Array | null; base: Float32Array }

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const cache = new Map<string, Record<string, Part>>();

export function decodePack(key: string, meta: PackMeta, data: string): Record<string, Part> {
  return decodePackBytes(key, meta, b64ToBytes(data));
}

/** Same, from the raw pack bytes (what src/packs.ts fetches). */
export function decodePackBytes(key: string, meta: PackMeta, bytes: Uint8Array): Record<string, Part> {
  // Geometries are cloned per scene build so disposal is safe.
  let base = cache.get(key);
  if (!base) {
    const buf = bytes.buffer as ArrayBuffer;
    base = {};
    const [lx, ly, lz] = meta.lo, [sx, sy, sz] = meta.scale;
    for (const p of meta.parts) {
      const q = new Int16Array(buf, p.voff, p.nv * 3);
      const pos = new Float32Array(p.nv * 3);
      for (let i = 0; i < p.nv; i++) {
        pos[i * 3] = (q[i * 3] + 32767) * sx + lx;
        pos[i * 3 + 1] = (q[i * 3 + 1] + 32767) * sy + ly;
        pos[i * 3 + 2] = (q[i * 3 + 2] + 32767) * sz + lz;
      }
      const idx = p.i32 ? new Uint32Array(buf, p.ioff, p.ni) : new Uint16Array(buf, p.ioff, p.ni);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
      geo.computeVertexNormals();
      const tag = p.aoff >= 0 ? new Uint8Array(buf, p.aoff, p.nv).slice() : null;
      base[p.name] = { geo, tag, base: pos };
    }
    cache.set(key, base);
  }
  const out: Record<string, Part> = {};
  for (const [k, v] of Object.entries(base)) {
    const geo = v.geo.clone();
    out[k] = { geo, tag: v.tag, base: new Float32Array(v.base) };
  }
  return out;
}

/** Inject a two-sided "cut surface" colour: back faces render as sectioned tissue. */
export function withCutFace(mat: THREE.MeshPhysicalMaterial, cutColor: number) {
  const c = new THREE.Color(cutColor);
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCut = { value: c };
    sh.fragmentShader = "uniform vec3 uCut;\n" + sh.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n if(!gl_FrontFacing){ diffuseColor.rgb = uCut; }",
    ).replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n if(!gl_FrontFacing){ normal = normalize(vec3(0.2,0.3,1.0)); }",
    );
  };
  mat.customProgramCacheKey = () => "cut" + cutColor;
  return mat;
}

/** Vessel material with a travelling flow pulse along per-vertex distance-from-ostium (tag 0..255). */
export function flowMaterial(color: number, uniforms: { uTime: { value: number }; uSpeed: { value: number }; uLesion: { value: number }; uSev: { value: number } }, clip?: THREE.Plane[]) {
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.2, clippingPlanes: clip });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = "attribute float tag;\nvarying float vTag;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vTag = tag;");
    sh.fragmentShader = "uniform float uTime; uniform float uSpeed; uniform float uLesion; uniform float uSev;\nvarying float vTag;\n" + sh.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
       float beyond = step(uLesion, vTag);
       float flow = mix(1.0, 1.0 - uSev, beyond);
       float band = smoothstep(0.75, 1.0, sin(vTag * 0.16 - uTime * uSpeed * 6.0));
       totalEmissiveRadiance += vec3(1.0, 0.25, 0.2) * band * 0.9 * flow;
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.2, 0.45), beyond * uSev * 0.8);`,
    );
  };
  mat.customProgramCacheKey = () => "flow" + color;
  return mat;
}
