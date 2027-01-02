// Real models for the street, from public/nfs/street.bin with one picture sheet for all of them, street.webp. Credits: public/nfs/street-LICENSE.txt
// Without the file everything is drawn in code as before, so nothing here may be relied on. No three.js and no page, so Node can test it.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const MODELS = {}; // name: { p, n, uv, c, index }. For a vehicle: `sedan`, `sedan far` and `sedan wheel`
// What a corner says about itself goes in its uv. The kit's own are above -9 (see carPaint): these are u - 20, and v plus ten times the roughness
const MARK = 20;

/** the file: how long the header is, the header, then a block of corners and one of triangles for each model */
export async function unpack(buffer) {
  await MeshoptDecoder.ready;
  const size = new DataView(buffer).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))); let at = 4 + size;
  const take = (count, stride, bytes, mode) => { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeGltfBuffer(out, count, stride, new Uint8Array(buffer, at, bytes), mode); at += bytes; return out.buffer; };
  for (const { name, step, corners, count, sizes } of list) {
    const b = take(corners, 16, sizes[0], 'ATTRIBUTES'), i16 = new Int16Array(b), u16 = new Uint16Array(b), i8 = new Int8Array(b), g = { p: [], n: [], uv: [], c: [], index: [...new Uint16Array(take(count, 2, sizes[1], 'TRIANGLES'))] };
    for (let i = 0; i < corners; i++) {
      const a = i * 8, kind = u16[a + 3], x = i8[i * 16 + 12], y = i8[i * 16 + 13], z = i8[i * 16 + 14], l = Math.hypot(x, y, z) || 1;
      g.p.push(i16[a] * step, i16[a + 1] * step, i16[a + 2] * step); g.n.push(x / l, y / l, z / l); g.c.push(1, 1, 1);
      if (kind) g.uv.push(u16[a + 4] / 65535 - MARK - 1, u16[a + 5] / 65535 * 0.998 + 0.001 + kind); else g.uv.push(0, 0);
    }
    MODELS[name] = g;
  }
}
/** adds a model to what the kit is drawing. False if there is none, and the caller draws its own */
export function model(k, name) {
  const g = MODELS[name]; if (!g) return false;
  const o = k.out.wall, { x, y, z, c, s } = k.t, at = o.p.length / 3;
  for (let i = 0; i < g.p.length; i += 3) { o.p.push(x + g.p[i] * c + g.p[i + 2] * s, y + g.p[i + 1], z - g.p[i] * s + g.p[i + 2] * c); o.n.push(g.n[i] * c + g.n[i + 2] * s, g.n[i + 1], -g.n[i] * s + g.n[i + 2] * c); }
  for (const v of g.uv) o.uv.push(v); for (const v of g.c) o.c.push(v); for (const i of g.index) o.index.push(i + at);
  return true;
}
