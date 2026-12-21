// @ts-nocheck
import * as THREE from 'three';
import { aoCuite, garderAo } from './cuisson';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { rng } from './brush';
const R = rng(404); export const rand = (a = 1, b?: number) => b === undefined ? R() * a : a + R() * (b - a);
export type G = THREE.BufferGeometry;
// bruit 3D lisse et peu coûteux, pour cabosser les volumes
export const n3 = (x: number, y: number, z: number) => (Math.sin(x * 1.7 + y * 2.3 + 1.3) + Math.sin(y * 1.9 - z * 2.1 + 4.1) + Math.sin(z * 1.6 + x * 2.7 + 2.2)) / 3;

/** Ajoute les attributs « peinture » : position/normale locales, usure d'arête, occlusion, teinte. */
export function prep(g: G, o: { er?: number; color?: string; edge?: boolean } = {}) {
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); let m = mergeVertices(g, 1e-4); m.computeVertexNormals();
  const p = m.attributes.position, n = m.attributes.normal, N = p.count; m.setAttribute('aObj', p.clone()); m.setAttribute('aNrm', n.clone());
  const e = new Float32Array(N), w = new Float32Array(N), ix = m.index!.array, er = o.er ?? .05; const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { const i = ix[t + k], j = ix[t + (k + 1) % 3]; a.fromBufferAttribute(p as any, i); b.fromBufferAttribute(p as any, j); a.sub(b); const l2 = a.lengthSq() + 1e-8; const d = (n.getX(i) - n.getX(j)) * a.x + (n.getY(i) - n.getY(j)) * a.y + (n.getZ(i) - n.getZ(j)) * a.z; const c = d / l2 * er; e[i] += c; e[j] += c; w[i]++; w[j]++; }
  for (let i = 0; i < N; i++) e[i] = o.edge === false ? 0 : THREE.MathUtils.clamp(e[i] / (w[i] || 1) * 1.6, -1, 1);
  m.setAttribute('aEdge', new THREE.BufferAttribute(e, 1)); return finish(m, o.color);
}
function finish(m: G, color?: string) {
  const N = m.attributes.position.count; const c = new THREE.Color(color ?? '#ffffff'); const col = new Float32Array(N * 3); for (let i = 0; i < N; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  m.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(N).fill(1), 1)); return m;
}
/** Bloc taillé à la main : arêtes arrondies irrégulières, faces légèrement bombées. Fil du bois = axe le plus long. */
export function block(w: number, h: number, d: number, o: { b?: number; seg?: number; wob?: number; bulge?: number; color?: string; grain?: 'x' | 'y' | 'z' } = {}): G {
  const b = Math.min(o.b ?? .05, w / 2.2, h / 2.2, d / 2.2), bs = 2, wob = o.wob ?? .012, sg = o.seg ?? .16;
  const dims = [w, h, d], inn = dims.map(v => Math.max(1, Math.min(16, Math.round((v - 2 * b) / sg)))), tot = inn.map(i => i + 2 * bs);
  let g: G = new THREE.BoxGeometry(2, 2, 2, tot[0], tot[1], tot[2]); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute, N = p.count, ed = new Float32Array(N), obj = new Float32Array(N * 3), nr = new Float32Array(N * 3); const s = [rand(40), rand(40), rand(40)];
  const mp = (v: number, ax: number) => { const n = tot[ax], i = Math.round((v + 1) / 2 * n), H = dims[ax] / 2; if (i <= bs) return -H + b * i / bs; if (i >= n - bs) return H - b * (n - i) / bs; return -H + b + (2 * H - 2 * b) * (i - bs) / inn[ax]; };
  const gax = o.grain ? 'xyz'.indexOf(o.grain) : dims.indexOf(Math.max(...dims)); const ord = gax === 0 ? [0, 1, 2] : gax === 1 ? [1, 0, 2] : [2, 1, 0];
  for (let i = 0; i < N; i++) {
    const v = [mp(p.getX(i), 0), mp(p.getY(i), 1), mp(p.getZ(i), 2)]; const q = v.map((x, k) => THREE.MathUtils.clamp(x, -dims[k] / 2 + b, dims[k] / 2 - b)); let dv = v.map((x, k) => x - q[k]); const l = Math.hypot(...dv) || 1; const mxd = Math.max(...dv.map(Math.abs)); dv = dv.map(x => x / l); const nd = dv.slice();
    const e = Math.min(1, (1 - mxd / l) / .293); ed[i] = e; const chip = n3(v[0] * 5 + s[0], v[1] * 5 + s[1], v[2] * 5 + s[2]); const rr = b * (1 + e * chip * .45);
    let out = q.map((x, k) => x + dv[k] * rr); const bl = (o.bulge ?? .0); if (bl) { const c = out.map((x, k) => 1 - Math.pow(2 * x / dims[k], 2)); out = out.map((x, k) => x + nd[k] * bl * c[(k + 1) % 3] * c[(k + 2) % 3]); }
    const f = 1.9; out[0] += n3(out[1] * f + s[0], out[2] * f + s[1], out[0] * f) * wob; out[1] += n3(out[0] * f + s[2], out[2] * f + s[0], out[1] * f) * wob; out[2] += n3(out[0] * f + s[1], out[1] * f + s[2], out[2] * f) * wob;
    p.setXYZ(i, out[0], out[1], out[2]); for (let k = 0; k < 3; k++) { obj[i * 3 + k] = v[ord[k]] + s[k]; nr[i * 3 + k] = nd[ord[k]]; }
  }
  g.setAttribute('aObj', new THREE.BufferAttribute(obj, 3)); g.setAttribute('aNrm', new THREE.BufferAttribute(nr, 3)); g.setAttribute('aEdge', new THREE.BufferAttribute(ed, 1)); g.computeVertexNormals(); return finish(g, o.color);
}
export const at = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | number[] = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s as [number, number, number])); g.applyMatrix4(m); return g; };
export const merge = (a: G[]) => { const ks = ['position', 'normal', 'aObj', 'aNrm', 'aEdge', 'aAO', 'color']; for (const g of a) for (const k of Object.keys(g.attributes)) if (!ks.includes(k)) g.deleteAttribute(k); return mergeGeometries(a, false)!; };
export const warp = (g: G, f: (v: THREE.Vector3) => void) => { const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; g.computeVertexNormals(); return g; };
export const tint = (g: G, f: (v: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => void) => { const p = g.attributes.position as any, q = g.attributes.normal as any, c = g.attributes.color as any, v = new THREE.Vector3(), n = new THREE.Vector3(), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n.fromBufferAttribute(q, i); k.fromBufferAttribute(c, i); f(v, n, k); c.setXYZ(i, k.r, k.g, k.b); } return g; };
/** profil [rayon, hauteur] de bas en haut */
export const lathe = (pts: number[][], seg = 24, o: any = {}) => prep(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), seg), o);
export const ball = (r: number, seg = 16, o: any = {}) => prep(new THREE.SphereGeometry(r, seg, Math.round(seg * .7)), { edge: false, ...o });
export const rivet = (r: number, o: any = {}) => lathe([[r * 1.15, 0], [r * 1.1, r * .25], [r * .8, r * .62], [r * .35, r * .8], [0, r * .84]], 10, { er: r * .5, ...o }).rotateX(Math.PI / 2);
export function extrude(sh: THREE.Shape | THREE.Shape[], depth: number, bevel = .02, o: any = {}) { const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: o.cs ?? 8 }); return prep(g, { er: bevel * .9, ...o }); }
export function gearShape(r: number, teeth: number, th: number, hole = 0) { const s = new THREE.Shape(); const st = Math.PI * 2 / teeth; for (let i = 0; i < teeth; i++) { const a = i * st; [[0, r], [.28, r], [.36, r + th], [.64, r + th], [.72, r]].forEach(([k, q], j) => { const x = Math.cos(a + k * st) * q, y = Math.sin(a + k * st) * q; i + j ? s.lineTo(x, y) : s.moveTo(x, y); }); } s.closePath(); if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); } return s; }
/** Occlusion cuite au sommet : statique, gratuite à l'exécution, teintée prune dans le shader. */
export function bakeAO(targets: G[], occluders: G[], rays = 14, far = .55, power = 1.15) {
  const cuits = targets.map(g => aoCuite(g.attributes.position.array, g.attributes.position.count));
  if (cuits.every(Boolean)) { targets.forEach((g, i) => { g.attributes.aAO.array.set(cuits[i]); g.attributes.aAO.needsUpdate = true; }); return; }
  const oc = mergeGeometries(occluders.map(g => { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.attributes.position); c.setIndex(g.index); return c; }), false)!; const bvh = new MeshBVH(oc); 
  const dirs: THREE.Vector3[] = []; for (let i = 0; i < rays; i++) { const u = (i + .5) / rays, ph = i * 2.39996; dirs.push(new THREE.Vector3(Math.cos(ph) * Math.sqrt(u), Math.sin(ph) * Math.sqrt(u), Math.sqrt(1 - u))); }
  const q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), ray = new THREE.Ray();
  for (const g of targets) { const p = g.attributes.position as any, nn = g.attributes.normal as any, ao = g.attributes.aAO as any; for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(nn, i); q.setFromUnitVectors(z, n); ray.origin.fromBufferAttribute(p, i).addScaledVector(n, .012); let s = 0; for (const d of dirs) { ray.direction.copy(d).applyQuaternion(q); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); s += h ? h.distance / far : 1; } ao.setX(i, Math.pow(s / rays, power)); } ao.needsUpdate = true; garderAo(p.array, ao.array, p.count); }
}
