// @ts-nocheck
import * as THREE from 'three';
import { at, ball, block, extrude, lathe, merge, n3, prep, rivet, tint, warp, type G } from './geo';
import { mat } from './material';
import { P } from './palette';
import { U } from './material';
import { pawTexture, vinylTexture } from './textures2';

// ── Pli 1. Unités du plan : rayon du couvercle = 100. Une unité = K dans le monde. ──
import { K, DEMI, xy, courbe, pas, calculerNeige, lecteur, type CarteBrute } from './carte-neige';
export { K, DEMI };
export const AMP = .15, SOMMET = 2.62;
const ss = THREE.MathUtils.smoothstep, cl = THREE.MathUtils.clamp, lp = THREE.MathUtils.lerp;

/** Carte de hauteur peinte dans l'ordre où les choses se sont passées : aucune superposition réglée à la main. */
export interface Carte { tex: THREE.DataTexture; lire: (x: number, z: number) => number; pos: Record<string, number[][]> }
function versCarte(b: CarteBrute): Carte {
  const t = new THREE.DataTexture(b.half, b.S, b.S, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, lire: lecteur(b.S, b.fl), pos: b.pos };
}
export const carteNeige = (S = 2048) => versCarte(calculerNeige(S));
/** Lance le calcul de la neige dans un Web Worker ; repli sur place si le navigateur refuse. */
export function lancerNeige(S = 2048): Promise<Carte> {
  return new Promise(ok => {
    let w: Worker; try { w = new Worker(new URL('./neige.worker.ts', import.meta.url), { type: 'module' }); } catch { return ok(carteNeige(S)); }
    w.onmessage = e => { ok(versCarte(e.data)); w.terminate(); };
    w.onerror = () => { ok(carteNeige(S)); w.terminate(); };
    w.postMessage(S);
  });
}
/** Forme de la colline : calotte douce, puis flancs qui plongent. */
export const bosse = (r: number) => { const R = 100 * K, q = r / R; return q < 1.04 ? -.30 * q * q : -.30 * 1.0816 - .624 * .30 * (r - R * 1.04) / R * 1.0 - 1.55 * Math.pow((r - R * 1.04) / R, 1.35) * 1.5; };

export interface Lieu { nom: string; g: THREE.Group; corps: THREE.Group; feu: THREE.MeshBasicMaterial; volet: THREE.Mesh; bouton: THREE.Group; on: number; fumee: THREE.Vector3 }
export function buildColline(N: Carte = carteNeige()) {
  const root = new THREE.Group(); root.position.y = SOMMET;
  // maillage polaire, dense au centre utile
  const A = 220, RR = 150, pos: number[] = [0, bosse(0) + (N.lire(0, 0) - .5) * AMP, 0], nor: number[] = [0, 1, 0], ix: number[] = [];
  for (let i = 1; i <= RR; i++) { const r = i <= 118 ? i / 118 * 106 * K : 106 * K + (i - 118) / 32 * 1.9; for (let j = 0; j < A; j++) { const a = j / A * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 1 + (i > 118 ? .05 * Math.sin(a * 5 + r * 2) * (i - 118) / 32 : 0); pos.push(x * w, bosse(r) + (i <= 118 ? (N.lire(x, z) - .5) * AMP * (1 - ss(r, 96 * K, 105 * K)) : 0), z * w); const e = .02, sl = (bosse(r + e) - bosse(r - e)) / (2 * e), l = Math.hypot(sl, 1); nor.push(-sl * Math.cos(a) / l, 1 / l, -sl * Math.sin(a) / l); } }
  for (let j = 0; j < A; j++) ix.push(0, 1 + (j + 1) % A, 1 + j); for (let i = 0; i < RR - 1; i++) for (let j = 0; j < A; j++) { const a = 1 + i * A + j, b = 1 + i * A + (j + 1) % A, c = a + A, d = b + A; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(), n = pos.length / 3, set = (k: string, a: ArrayLike<number>, s: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a as any, s)); set('position', pos, 3); set('normal', nor, 3); set('aObj', pos, 3); set('aNrm', nor, 3); set('aEdge', new Float32Array(n), 1); set('aAO', new Float32Array(n).fill(1), 1); const c = new THREE.Color('#fff2e2'), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); set('color', col, 3); g.setIndex(ix);
  const sm = mat({ kind: 'snow', ss: .42, bump: .004, facet: .05, rim: .08, relief: { tex: N.tex, demi: DEMI * K, amp: AMP } }); const neige = new THREE.Mesh(g, sm); neige.castShadow = neige.receiveShadow = true; neige.userData.tag = 'neige'; root.add(neige);
  // boule de neige au bout de son ornière
  const add = (geo: G, m: any, p: THREE.Object3D, tag: string) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.userData.tag = tag; p.add(o); return o; };
  const bp = xy(203, 36), by = (x: number, z: number) => bosse(Math.hypot(x, z)); const bg = ball(6.4 * K, 26, { color: '#fff2e2' }); warp(bg, v => { v.multiplyScalar(1 + .05 * n3(v.x * 26, v.y * 26, v.z * 26)); }); const boule = add(bg, mat({ kind: 'snow', ss: 1.2, bump: .02 }), root, 'boule'); boule.position.set(bp[0] * K, by(bp[0] * K, bp[1] * K) + 5.2 * K, bp[1] * K);

  // ── les six lieux. Unités locales = des formes imposées ; façade (+z local) tournée vers Bella. ──
  const E = .70 * K, go = mat({ kind: 'gouache', ss: .05, rough: .7, bump: .003 }), sn = mat({ kind: 'snow', ss: .05, bump: .004 }), ca = mat({ kind: 'gouache', ss: .05, snowcap: .9, bump: .003 }), br = mat({ kind: 'brass', ss: .06, bump: .003 }); go.userData.u.uSS.value = .05;
  const B = (w: number, h: number, d: number, c: string, o: any = {}) => block(w, h, d, { b: 1.3, seg: 5, wob: .25, color: c, ...o });
  const lieux: Lieu[] = []; const noms = ['chalet', 'disquaire', 'jardin', 'pizzeria', 'photographe', 'cafe'];
  noms.forEach((nom, k) => {
    const g = new THREE.Group(), corps = new THREE.Group(), p = xy(k * 60, 78); g.position.set(p[0] * K, by(p[0] * K, p[1] * K) - .012, p[1] * K); g.rotation.y = -k * Math.PI / 3; g.scale.setScalar(E); g.add(corps); root.add(g); const tag = 'lieu:' + k; const feu = new THREE.MeshBasicMaterial({ color: '#5a3a4e' }); const F = (geo: G) => { const o = new THREE.Mesh(geo, feu); o.userData.tag = tag; corps.add(o); };
    let fumee = new THREE.Vector3(0, 46, 0); const M = (gs: G[], m: any = go) => add(merge(gs), m, corps, tag);
    if (nom === 'chalet') chalet(M, F, fumee);
    if (nom === 'disquaire') {
      M([at(B(40, 25, 30, '#2a8c93'), 0, 12.5, 0), at(B(44, 4, 34, '#f0d3a2'), 0, 26.5, 0), at(B(11, 18, 2, '#7a2c48'), -10, 9, 15.4), at(B(30, 3, 9, P.airelle), 2, 21.5, 18, .35), at(B(8, 5, 6, '#8e5a4c'), 0, 30, -3)]);
      const d = lathe([[0, -1.3], [17.6, -1.3], [18.2, -.6], [18.2, .6], [17.6, 1.3], [0, 1.3]], 48, { er: .8, color: '#3a2552' }).rotateX(Math.PI / 2).translate(0, 47, -3); M([d]); const vm = new THREE.MeshStandardMaterial({ map: vinylTexture(), roughness: .4 }); const et = new THREE.MeshStandardMaterial({ color: P.flamme, roughness: .6 }); for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.RingGeometry(6, 17.4, 44), vm), l = new THREE.Mesh(new THREE.CircleGeometry(6, 24), et), t = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: '#2c1f30' })); for (const [o, z] of [[f, 1.36], [l, 1.4], [t, 1.5]] as [THREE.Mesh, number][]) { o.position.set(0, 47, -3 + s * z); if (s < 0) o.rotation.y = Math.PI; o.userData.tag = tag; corps.add(o); } }
      M([at(B(45, 4.5, 14, P.neige, { b: 2.1 }), 0, 29, 10), at(B(45, 4.5, 8, P.neige, { b: 2.1 }), 0, 29, -14)], sn); F(at(B(15, 10, 1.2, '#fff'), 8, 11, 15.3)); fumee.set(0, 66, -3);
    }
    if (nom === 'jardin') {
      const st = '#a9a3bd', sd = '#8a86a8'; M([at(B(19, 5, 19, sd), -6, 2.5, 2), lathe([[6, 4], [4.2, 8], [4, 16], [6, 20]], 12, { er: 1.5, color: st }).translate(-6, 0, 2), at(B(15, 4, 15, sd), -6, 21, 2), ...[-1, 1].flatMap(a => [-1, 1].map(b => at(B(3, 10, 3, st), -6 + a * 5, 27.5, 2 + b * 5))), warp(at(B(25, 4, 25, st, { seg: 2.5 }), -6, 34, 2), v => { const e = Math.abs((v.x + 6) * (v.z - 2)) / 150; v.y += e * 4 + (1 - Math.max(Math.abs(v.x + 6), Math.abs(v.z - 2)) / 12.5) * 5; }), lathe([[0, 38], [2.6, 38.5], [3.2, 41.5], [1.6, 44.5], [0, 47]], 14, { er: 1.5, color: sd }).translate(-6, 0, 2)], ca); F(at(B(8, 9, 8, '#fff'), -6, 27.5, 2));
      const trunk = new THREE.CatmullRomCurve3([[13, 0, -2], [16, 9, -3], [11, 18, -2], [15, 28, -4]].map(q => new THREE.Vector3(...q as [number, number, number]))); M([prep(new THREE.TubeGeometry(trunk, 16, 1.9, 8), { edge: false, color: '#7a4e58' })]); M([[18, 13, 0, 8.5], [8, 21, -1, 7.5], [16, 31, -4, 9.5]].map(([x, y, z, r]) => { const b = ball(r, 18, { color: '#2f8578' }); warp(b, v => { v.y *= .48; v.multiplyScalar(1 + .12 * n3(v.x * .5 + y, v.y * .6, v.z * .5)); }); return b.translate(x, y, z); }), ca); M([at(ball(5, 12, { color: sd }), 9, 1.5, 9, 0, 0, 0, [1.2, .8, 1])], ca); fumee.set(-6, 48, 2);
    }
    if (nom === 'pizzeria') {
      const dm = lathe([[22, 0], [22.5, 6], [21, 14], [17, 22], [10, 28], [0, 30]], 32, { er: 2, color: '#c9694a' }); tint(dm, (v, n, c) => { const a = Math.atan2(v.z, v.x); const row = Math.floor(v.y / 4); if (Math.sin(a * 9 + row * 1.6) > .55) c.offsetHSL(.015, 0, .09); if (Math.sin(a * 7 + row * 2.9) < -.6) c.offsetHSL(-.01, 0, -.06); }); M([dm, at(B(48, 4, 46, '#8e7f96'), 0, 1.5, 0), lathe([[4.5, 22], [4.5, 38], [6, 39], [6, 42], [0, 42]], 14, { er: 1, color: '#a8523f' }).translate(8, 0, -8)], ca); const arc = new THREE.Shape(); arc.moveTo(-11, 2); arc.lineTo(-11, 10); arc.absarc(0, 10, 11, Math.PI, 0, true); arc.lineTo(11, 2); arc.closePath(); const inn = new THREE.Path(); inn.moveTo(-7, 2); inn.lineTo(7, 2); inn.lineTo(7, 10); inn.absarc(0, 10, 7, 0, Math.PI, false); inn.closePath(); arc.holes.push(inn); M([extrude(arc, 6, 1, { color: '#f0cfa0' }).translate(0, 0, 17)]); const f = new THREE.Shape(); f.moveTo(-7, 3); f.lineTo(7, 3); f.lineTo(7, 10); f.absarc(0, 10, 7, 0, Math.PI, false); F(extrude(f, 1, .2).translate(0, 0, 20));
      const pz: G[] = [at(lathe([[0, 0], [8.4, 0], [8.9, .9], [8.2, 1.9], [7.2, 1.4], [0, 1.2]], 26, { er: .6, color: '#e9a24a' }).rotateX(Math.PI / 2), 0, 0, 1), at(lathe([[0, 0], [7.2, 0], [7, .5], [0, .5]], 24, { color: '#d8452f' }).rotateX(Math.PI / 2), 0, 0, 2.2), ...[[-3, 2], [3, 3], [0, -3.4], [-4.4, -2], [4, -1.6]].map(([x, y]) => at(ball(1.5, 10, { color: '#fff0d8' }), x, y, 2.8, 0, 0, 0, [1, 1, .4]))]; const face = merge(pz), dos = face.clone().rotateY(Math.PI);
      M([at(B(2.8, 34, 2, '#a8714e'), -24, 17, 2), at(lathe([[0, -1], [11, -1], [11.4, 0], [11, 1], [0, 1]], 28, { er: .6, color: '#c98f5c' }).rotateX(Math.PI / 2), -24, 42, 2), at(face, -24, 42, 2, 0, 0, 0, 1.15), at(dos, -24, 42, 2, 0, 0, 0, 1.15)]); fumee.set(8, 44, -8);
    }
    if (nom === 'photographe') {
      M([at(B(36, 20, 28, '#e3b98c'), 0, 10, 0), at(B(10, 16, 2, '#43506e'), -8, 8, 14.4), at(B(40, 3, 32, '#a8604a'), 0, 20.5, 0)]); F(at(B(12, 9, 1.2, '#fff'), 8, 10, 14.2)); F(at(B(12, 9, 1.2, '#fff'), 4, 10, -14.2));
      // l'appareil géant regarde vers l'extérieur, de trois quarts : lisible de partout
      const ph = new THREE.Group(); ph.rotation.y = Math.PI - .55; corps.add(ph); add(merge([at(B(46, 26, 22, '#4c3158', { b: 3 }), 0, 35, 0), at(B(47, 7, 23, '#f0dcb4', { b: 2 }), 0, 49.5, 0), at(B(16, 7, 14, '#f0dcb4', { b: 2 }), 0, 55, 0), lathe([[4, 0], [4, 3], [0, 3.4]], 16, { er: .6, color: P.airelle }).translate(16, 53, 0), lathe([[4.6, 0], [4.6, 2.6], [0, 3]], 16, { er: .6, color: '#c98f5c' }).translate(-16, 53, 0), lathe([[12, 0], [12.4, 5], [10.6, 6], [11, 13], [9.4, 14.6], [7.8, 13], [7.4, 9], [0, 9]], 34, { er: 1.4, color: '#efd2a0' }).rotateX(Math.PI / 2).translate(0, 35, 10), at(B(9, 5, 1.4, '#ffe9c0'), -14, 43, 11.2), at(B(14, 9, 1.4, '#7c88c8'), 0, 35, -11.2), at(B(4, 3, 1.4, '#2c1f30'), 0, 50, -11.6)]), go, ph, tag);
      const l = new THREE.Mesh(new THREE.SphereGeometry(7.6, 22, 14), new THREE.MeshStandardMaterial({ color: '#2a56b8', roughness: .08, envMapIntensity: 2.4 })); l.scale.z = .5; l.position.set(0, 35, 19.5); l.userData.tag = tag; ph.add(l); add(merge([at(B(17, 4, 15, P.neige, { b: 1.9 }), 0, 59.5, 0), at(B(13, 3.4, 20, P.neige, { b: 1.6 }), -16.5, 54.4, -1)]), sn, ph, tag); fumee.set(0, 62, 0);
    }
    if (nom === 'cafe') {
      M([at(B(40, 23, 30, '#e9d2b0'), 0, 11.5, 0), at(B(44, 4, 34, '#7a4a4c'), 0, 24.5, 0), at(B(9, 16, 2, '#1f5f78'), 11, 8, 15.4), ...[-2, -1, 0, 1, 2].map(i => at(B(6.6, 2.6, 9, i & 1 ? P.neige : P.airelle), -6 + i * 6.4, 19.5, 18, .4)), lathe([[0, 27], [10, 27], [14, 30], [16, 38], [16.2, 47], [17, 48.4], [15.6, 49.4], [14, 47.5], [0, 46]], 34, { er: 1.4, color: '#f7e6cc' }), prep(new THREE.TorusGeometry(6.4, 1.9, 10, 20), { edge: false, color: '#f7e6cc' }).translate(19, 38.5, 0), lathe([[0, 46.6], [14.3, 46.6], [14, 47.3], [0, 47.4]], 28, { color: '#7d4630' })]); M([at(B(13, 4, 33, P.neige, { b: 1.9 }), -16, 27, 0), at(B(44, 4, 8, P.neige, { b: 1.9 }), 0, 27, 13)], sn); F(at(B(17, 9, 1.2, '#fff'), -7, 11, 15.3)); fumee.set(0, 50, 0);
    }
    // bouton-coussinet et son volet, côté Bella
    const bo = new THREE.Group(); bo.position.set(0, (bosse((78 - 27 * .7) * K) - bosse(78 * K) + .02) / E, 27); bo.userData.y = bo.position.y; bo.scale.setScalar(1 / .70 * .9); g.add(bo); add(lathe([[4.6, 0], [4.8, .9], [4, 1.6], [3.4, 1.2], [0, 1.2]], 24, { er: .5, color: P.laiton }), br, bo, tag); const pm = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ map: pawTexture('#5a2320'), transparent: true })); pm.rotation.x = -Math.PI / 2; pm.position.y = 1.35; bo.add(pm); const vo = add(lathe([[4.1, 0], [3.8, .8], [0, 1.1]], 20, { er: .4, color: '#8f6a4a' }), go, bo, tag); vo.position.y = 1.3;
    lieux.push({ nom, g, corps, feu, volet: vo, bouton: bo, on: 0, fumee });
  });

  // ── coussin de Bella, plaque de laiton, sapins de bord
  add(lathe([[0, 0], [12.4, .2], [14, 1.8], [14.2, 3], [12.6, 4.6], [6, 4.9], [0, 4.2]], 36, { er: 2, color: P.airelle }), mat({ kind: 'gouache', ss: .08, bump: .004 }), root, 'bella').scale.setScalar(K);
  const pl = new THREE.Group(); pl.position.set(0, bosse(112 * K) + .03, 111 * K); pl.rotation.x = -.72; root.add(pl); add(block(.86, .30, .07, { b: .03, color: '#f0b04c' }), mat({ kind: 'brass' }), pl, 'plaque'); for (const x of [-.36, .36]) add(rivet(.028, { color: '#8a4a2a' }), mat({ kind: 'brass' }), pl, 'plaque').position.set(x, 0, .035); const pw = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.MeshStandardMaterial({ map: pawTexture('#5a2320'), transparent: true })); pw.position.z = .045; pl.add(pw);
  return { root, neige, sm, lieux, boule, carte: N, plaque: pl };
}

/** Le chalet a des formes imposées, à ne pas modifier. Les murs avancent en porche pour cacher les skis. */
export const faite = (z: number) => { const T = [[-20, 24.6], [-19.6, 28], [-19, 31], [-18, 34], [-17, 35], [-15, 37.6], [-12, 40], [-10, 41.2], [-7, 43], [-4, 44.1], [0, 45.2], [5, 45.9], [7, 46], [10, 45.6], [15, 44.4], [20, 43]]; for (let i = 1; i < T.length; i++) if (z <= T[i][0]) return lp(T[i - 1][1], T[i][1], (z - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return 43; };
function chalet(M: (g: G[], m?: any) => any, F: (g: G) => void, fumee: THREE.Vector3) {
  const bois = mat({ kind: 'gouache', ss: .05, bump: .003 }), neige = mat({ kind: 'snow', ss: .05, bump: .004 }); const wa = '#a8604a', wb = '#c9805a'; const mur: G[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) mur.push(at(block(3.2, 6.1, 40, { b: .7, seg: 4, wob: 0, color: i & 1 ? wa : wb }), s * 16.4, 3.05 + i * 6, 0)); for (const z of [-18.4, 14]) for (let i = 0; i < 4; i++) mur.push(at(block(33, 6.1, 3.2, { b: .7, seg: 4, wob: .1, color: i & 1 ? wb : wa }), 0, 3.05 + i * 6, z)); mur.push(at(block(36, 1.6, 40, { b: .3, seg: 6, wob: 0, color: '#8a5060' }), 0, .8, 0)); M(mur, bois);
  // toit : un prisme dont le faîte suit le profil imposé
  const toit = (dy: number, x0: number, z0: number, z1: number, col: string) => { const Z = 26, X = 16, pos: number[] = [], ix: number[] = []; const top = (x: number, z: number) => 21 + (1 - Math.abs(x) / 25) * (faite(z) - 21) - dy; for (let i = 0; i <= Z; i++) for (let j = 0; j <= X; j++) { const z = lp(z0, z1, i / Z), x = (j / X * 2 - 1) * x0; pos.push(x, top(x, z), z); } const o = pos.length / 3; for (let i = 0; i <= Z; i++) for (let j = 0; j <= X; j++) { const z = lp(z0, z1, i / Z), x = (j / X * 2 - 1) * x0; pos.push(x, Math.max(21, top(x, z) - 4.2), z); } const w = X + 1; const q = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, a, c, d); for (let i = 0; i < Z; i++) for (let j = 0; j < X; j++) { const a = i * w + j; q(a, a + w, a + w + 1, a + 1); q(o + a, o + a + 1, o + a + w + 1, o + a + w); } for (let i = 0; i < Z; i++) for (const j of [0, X]) { const a = i * w + j; j ? q(a, a + w, o + a + w, o + a) : q(a, o + a, o + a + w, a + w); } for (let j = 0; j < X; j++) { q(j, j + 1, o + j + 1, o + j); const a = Z * w + j; q(a, o + a, o + a + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const n = g.toNonIndexed(); n.computeVertexNormals(); return prep(n, { color: col, edge: false }); };
  M([toit(0, 25, -20, 20, P.neige)], neige);
  // pignon et cheminée (x de 8 à 14, sommet à 41, dans l'ombre du faîte)
  const pi = new THREE.Shape(); pi.moveTo(-17, 21); pi.lineTo(17, 21); pi.lineTo(0, 38); pi.closePath(); M([extrude(pi, 2, .2, { color: '#d9996c' }).translate(0, 0, 12)], bois); M([at(block(5.4, 14, 5.4, { b: .6, seg: 3, wob: 0, color: '#8a7d98' }), 11, 33.4, 7)], bois); M([at(block(6, 1.2, 6, { b: .4, seg: 3, wob: 0, color: P.neige }), 11, 40.4, 7)], neige);
  // porte, fenêtre, skis rangés sous le porche
  M([at(block(8, 14, 1.6, { b: .5, seg: 4, wob: .1, color: '#1d5570' }), -7, 8.4, 16.2), at(block(2.2, 20, .9, { b: .4, seg: 2, wob: 0, color: P.airelle }), 10.4, 11.4, 17.6, -.04, 0, .06), at(block(2.2, 20, .9, { b: .4, seg: 2, wob: 0, color: '#2fa19a' }), 13, 11.3, 17.6, -.04, 0, -.03)], bois); F(at(block(8, 8, 1.2, { b: .4, seg: 4, wob: 0 }), 3, 11, 15.8)); F(at(block(5, 5, 1.2, { b: .4, seg: 4, wob: 0 }), 0, 27, 14.4)); fumee.set(11, 42, 7);
}
