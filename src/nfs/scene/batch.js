// Many different small models in one draw: begin(), put() each thing that should show this frame, end().
import * as THREE from 'three';
import { Kit, empty } from './kit.js';

const WHITE = new THREE.Color('#ffffff');
/** models: { name: draw(kit) }; only the kit's `wall` parts are used, in plain colours. lod: also build the simple version, as `name far` */
export function batch(models, material, max, lod = false) {
  const list = Object.entries(models).flatMap(([name, draw]) => (lod ? [true, false] : [true]).map((fine) => {
    const out = { wall: empty(), front: empty(), cut: empty() }, k = new Kit(out, { x: 0, y: 0, z: 0, yaw: 0, seed: 0.5 }, fine); k.v = 0; draw(k); return [fine ? name : `${name} far`, out.wall];
  }));
  const mesh = new THREE.BatchedMesh(max, list.reduce((n, [, g]) => n + g.p.length / 3, 0), list.reduce((n, [, g]) => n + g.index.length, 0), material), ids = {};
  for (const [name, g] of list) {
    const o = new THREE.BufferGeometry(); for (const [k, src, n] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'uv', 2], ['color', 'c', 3]]) o.setAttribute(k, new THREE.Float32BufferAttribute(g[src], n));
    o.setIndex(g.index); ids[name] = mesh.addGeometry(o);
  }
  for (let i = 0; i < max; i++) { mesh.addInstance(0); mesh.setVisibleAt(i, false); mesh.setColorAt(i, WHITE); }
  mesh.sortObjects = false; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  let n = 0, used = 0;
  return {
    mesh, begin() { n = 0; },
    put(name, matrix, color = WHITE) { if (n >= max) return; mesh.setGeometryIdAt(n, ids[name]); mesh.setMatrixAt(n, matrix); mesh.setColorAt(n, color); if (n >= used) mesh.setVisibleAt(n, true); n++; },
    end() { for (let i = n; i < used; i++) mesh.setVisibleAt(i, false); used = n; },
  };
}
