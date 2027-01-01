// Collects quads into one non-indexed geometry, so a whole city is a handful of draw calls.
import * as THREE from 'three';

export class Builder {
  p = []; uv = []; c = [];
  constructor(trims) { this.trims = trims; } // rows of the trim sheet: { name: [v0, v1, metres per repeat] }
  tri(a, b, c, uv, col = [1, 1, 1]) {
    const { p, c: C } = this; // one number after another: spreading leaves garbage, and there are half a million of these at load
    p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.uv.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]);
    for (let i = 0; i < 3; i++) C.push(col[0], col[1], col[2]);
  }
  // corners counter-clockwise seen from outside
  quad(a, b, c, d, uv, col) {
    const [u0, v0, u1, v1] = uv ?? (this.trims ? this.row('plain', 3) : [0, 0, 1, 1]);
    this.tri(a, b, c, [u0, v0, u1, v0, u1, v1], col);
    this.tri(a, c, d, [u0, v0, u1, v1, u0, v1], col);
  }
  row(name, len) { const [v0, v1, m] = this.trims[name]; return [0, v0, len / m, v1]; }
  // Box standing on y, turned by yaw. tile: metres per texture repeat, or null for 0..1 per face.
  box({ x, y, z, w, h, d, yaw = 0 }, { col, tile = null, top = true, off = 0, trim = 'plain' } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = w / 2, D = d / 2;
    const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const wall = (a, b, len) => {
      const uv = this.trims ? this.row(trim, len) : tile ? [off, 0, off + Math.max(0.25, Math.round((len / tile) * 4) / 4), Math.max(0.25, Math.round((h / tile) * 4) / 4)] : [0, 0, 1, 1];
      this.quad(P(a[0], 0, a[1]), P(b[0], 0, b[1]), P(b[0], h, b[1]), P(a[0], h, a[1]), uv, col);
    };
    wall([-W, D], [W, D], w); wall([W, -D], [-W, -D], w); wall([W, D], [W, -D], d); wall([-W, -D], [-W, D], d);
    if (top) this.quad(P(-W, h, D), P(W, h, D), P(W, h, -D), P(-W, h, -D), this.trims ? this.row('plain', w) : tile ? [0, 0, w / tile, d / tile] : undefined, col);
  }
  // Pitched roof along local x
  gable({ x, y, z, w, d, yaw = 0 }, rise, over, col) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = w / 2 + over, D = d / 2 + over;
    const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const e = -over * (rise / (d / 2)), A = P(-W, e, D), B = P(W, e, D), C = P(W, e, -D), E = P(-W, e, -D), r0 = P(-W, rise, 0), r1 = P(W, rise, 0);
    const slope = this.trims ? this.row('tiles', w) : [0, 0, w / 4, d / 8], end = this.trims ? (([, a, , b]) => [0, a, 1, a, 0.5, b])(this.row('plain', 1)) : [0, 0, 1, 0, 0.5, 1];
    this.quad(A, B, r1, r0, slope, col); this.quad(C, E, r0, r1, slope, col);
    this.quad(E, C, B, A, undefined, col);
    this.tri(B, C, r1, end, [0.8, 0.77, 0.7]); this.tri(E, A, r0, end, [0.8, 0.77, 0.7]);
  }
  // Copies another builder in, turned and moved
  add(o, x, y, z, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < o.p.length; i += 3) this.p.push(x + o.p[i] * c + o.p[i + 2] * s, y + o.p[i + 1], z - o.p[i] * s + o.p[i + 2] * c);
    for (const v of o.uv) this.uv.push(v); for (const v of o.c) this.c.push(v);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}
