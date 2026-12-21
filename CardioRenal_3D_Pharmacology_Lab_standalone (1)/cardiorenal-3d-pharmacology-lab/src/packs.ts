// Anatomy pack loader.
//
// The quantised mesh packs (whole-body female and male atlases, heart, brain) are not bundled
// into the JavaScript: they live as compressed binary assets in `public/anatomy/*.pack.gz` and
// are fetched once at start-up. That keeps every source file small (the largest is ~25 KB) and
// the whole project around 6.5 MB instead of 13 MB.
//
// Format of each `.pack.bin`:
//   gzip( delta-transformed pack binary )
// (the `.bin` extension is deliberate: hosts leave it alone, where a `.gz` name makes some of
//  them set Content-Encoding and decompress it behind your back)
// The pack binary is exactly what `decodePackBytes` expects — quantised Int16 positions, index
// buffers and optional per-vertex tags, laid out at the offsets given by the pack's META (which
// stays in src/atlasF.ts, src/atlasM.ts, src/anatomyHeart.ts and src/anatomyBrain.ts).
// Before compression, positions and indices are delta-encoded per part (each value replaced by
// its difference from the previous one, wrapping within the integer width), which makes the
// packs ~16% smaller. `undelta` below reverses that, byte for byte.

import { META as FM } from "./atlasF";
import { META as MM } from "./atlasM";
import { META as HM } from "./anatomyHeart";
import { META as BM } from "./anatomyBrain";

export type PackName = "atlasF" | "atlasM" | "heart" | "brain";

const METAS: Record<PackName, any> = { atlasF: FM, atlasM: MM, heart: HM, brain: BM };
const REG: Partial<Record<PackName, Uint8Array>> = {};

/** Reverse the delta transform applied when the asset was written. */
function undelta(bytes: Uint8Array, meta: any): Uint8Array {
  const buf = bytes.buffer as ArrayBuffer;
  for (const p of meta.parts) {
    const q = new Int16Array(buf, bytes.byteOffset + p.voff, p.nv * 3);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < p.nv; i++) {
      x = (x + q[i * 3]) << 16 >> 16;
      y = (y + q[i * 3 + 1]) << 16 >> 16;
      z = (z + q[i * 3 + 2]) << 16 >> 16;
      q[i * 3] = x; q[i * 3 + 1] = y; q[i * 3 + 2] = z;
    }
    if (p.i32) {
      const idx = new Uint32Array(buf, bytes.byteOffset + p.ioff, p.ni);
      let a = 0;
      for (let i = 0; i < p.ni; i++) { a = (a + idx[i]) >>> 0; idx[i] = a; }
    } else {
      const idx = new Uint16Array(buf, bytes.byteOffset + p.ioff, p.ni);
      let a = 0;
      for (let i = 0; i < p.ni; i++) { a = (a + idx[i]) & 0xffff; idx[i] = a; }
    }
  }
  return bytes;
}

async function gunzip(res: Response): Promise<Uint8Array> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  // Already inflated (some hosts decompress transparently) — use as it is.
  if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) return bytes;
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot inflate the anatomy packs (DecompressionStream is unavailable). Use a current Chrome, Edge, Firefox or Safari.");
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Where the packs are served from. Override with VITE_ANATOMY_URL to host them on a CDN. */
export function anatomyBase(): string {
  const env = (import.meta as any).env ?? {};
  const custom = env.VITE_ANATOMY_URL as string | undefined;
  if (custom) return custom.endsWith("/") ? custom : custom + "/";
  return (env.BASE_URL ?? "/") + "anatomy/";
}

/**
 * Fetch and decode every anatomy pack. Call once before rendering the app;
 * `onProgress` reports 0–1 so the caller can show a loading bar.
 */
export async function loadPacks(onProgress?: (frac: number, label: string) => void): Promise<void> {
  const base = anatomyBase();
  const names: PackName[] = ["atlasF", "atlasM", "heart", "brain"];
  const labels: Record<PackName, string> = { atlasF: "female body atlas", atlasM: "male body atlas", heart: "heart", brain: "brain" };
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    if (REG[n]) continue;
    onProgress?.(i / names.length, labels[n]);
    const url = `${base}${n}.pack.bin`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load the ${labels[n]} mesh pack (${url} returned HTTP ${res.status}).`);
    REG[n] = undelta(await gunzip(res), METAS[n]);
  }
  onProgress?.(1, "ready");
}

/** The decoded bytes of one pack. Throws if loadPacks() has not finished. */
export function packBytes(name: PackName): Uint8Array {
  const b = REG[name];
  if (!b) throw new Error(`Anatomy pack "${name}" is not loaded yet — call loadPacks() before building a scene.`);
  return b;
}

export const packMetaOf = (name: PackName) => METAS[name];
