// @ts-nocheck
import * as THREE from 'three';
import { prep, tint, bakeAO, n3, warp, type G } from './geo';
import { mat } from './material';

// ── Robe de Bella, d'après photos (couleurs peintes, aucune photo utilisée comme texture) ──
export const ROBE = {
  blanc: '#fff5e8', brun: '#8d6c52', brunClair: '#b59777', raie: '#2f2230', roux: '#bd7a42', gris: '#8d8389', noir: '#2c1f30',
  oeilCoeur: '#dbe6a8', oeilBord: '#84a56c', truffe: '#c0604c', oreille: '#ee9d95', bouche: '#8a3b44',
};
const C = Object.fromEntries(Object.entries(ROBE).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof ROBE, THREE.Color>;
const ss = THREE.MathUtils.smoothstep, cl = THREE.MathUtils.clamp;

// ── Sculpture : champ de distance avec fusions douces, puis « surface nets ». Une seule peau, pas des boules collées. ──
type F = (x: number, y: number, z: number) => number;
const ell = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): F => { const m = Math.min(rx, ry, rz); return (x, y, z) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c); const g = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2); return k < 1e-5 ? -m : k * (k - 1) / g; }; };
const cap = (a: number[], b: number[], r0: number, r1: number): F => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (x, y, z) => { const t = cl(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l, 0, 1); return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (r0 + (r1 - r0) * t); }; };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const fuse = (fs: [F, number][]): F => (x, y, z) => { let d = 1e3; for (const [f, k] of fs) d = smin(d, f(x, y, z), k); return d; };
export function nets(f: F, lo: number[], hi: number[], h: number): G {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), [nx, ny, nz] = n, id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const vi = new Int32Array(v.length).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0; const q = (a: number) => v[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))];
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const p = q(a), r = q(a | b); if (p < 0 !== r < 0) { const t = p / (p - r); sx += (a & 1) + (b === 1 ? t : 0); sy += (a >> 1 & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); c++; } }
    if (c) { vi[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  }
  const quad = (a: number, b: number, c: number, d: number, fl: boolean) => fl ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[id(i, j, k)] < 0;
    if (s !== v[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], s);
    if (s !== v[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], s);
    if (s !== v[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return prep(g, { edge: false });
}

// zones de pelage : >0 dedans, bord irrégulier comme des poils couchés
const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
const poil = (x: number, y: number, z: number) => n3(x * 34, y * 22, z * 30) * .10 + n3(x * 70, y * 50, z * 60) * .06;
const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, t = cl(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };

function teteCouleur(v: THREE.Vector3, c: THREE.Color) {
  const { x, y, z } = v, p = poil(x, y, z), front = z > .02;
  let m = blob(x, y, 0, .20, .36, .19);                                    // calotte
  m = Math.max(m, blob(x, y, -.175, .015, .125, .125), blob(x, y, .18, 0, .135, .145)); // tour des yeux, descend un peu plus à gauche
  m = Math.max(m, blob(x, y, 0, .03, .05, .105));                          // arête du nez
  if (front) m = Math.max(m, blob(x, y, .062, -.088, .068, .078));         // SIGNATURE : tache du museau, côté gauche de Bella
  if (front) m = Math.min(m, -blob(x, y, -.062, -.01, .030, .045) * 1.2 + .0); // blanc entre l'œil droit et le nez
  if (z < -.02) m = Math.max(m, blob(x, y, 0, .06, .30, .27));             // nuque
  const w = ss(m + p * .55, -.02, .07); c.copy(C.blanc); if (w <= 0) return;
  const b = C.brun.clone().lerp(C.brunClair, cl(.45 + n3(x * 13, y * 9, z * 11) * .6 + (front && y < -.02 ? .3 : 0), 0, 1));
  let r = 0; const wob = n3(x * 9, y * 11, 2) * .012;                      // rayures du front en éventail
  if (y > .075) for (const [a, b2] of [[0, 0], [.048, .075], [.098, .15], [.155, .23]]) for (const s of [-1, 1]) r = Math.max(r, 1 - ss(seg(x + wob, y, s * a, .085 + a * .2, s * b2, .30), .006, .017));
  for (const s of [-1, 1]) { r = Math.max(r, 1 - ss(seg(x, y, s * .215, .0, s * .285, -.125), .008, .02)); r = Math.max(r, .75 * (1 - ss(seg(x, y, s * .225, .05, s * .32, .02), .004, .016))); } // trait noir derrière l'œil
  if (z < 0) r = Math.max(r, .7 * ss(Math.sin(y * 48 + x * 6), .25, .75));
  b.lerp(C.raie, r * .92); c.lerp(b, w);
}
function corpsCouleur(v: THREE.Vector3, c: THREE.Color) {
  const { x, y, z } = v, p = poil(x, y, z) * .7; c.copy(C.blanc);
  let m = Math.min(blob(z, y, -.30, .42, .25, .36), (-.02 - z) * 6);                                 // selle sur le dos
  if (x > .13) m = Math.max(m, blob(z, y, -.02, .40, .16, .15));          // lobe rond du flanc gauche
  if (x < -.13) m = Math.max(m, blob(z, y, -.12, .46, .13, .16));
  if (z < -.02) m = Math.max(m, blob(x, y, 0, .62, .2, .14));              // nuque rousse
  const w = ss(m + p, -.02, .07); const b = C.brun.clone().lerp(C.raie, .25 + .55 * ss(Math.sin(y * 40 + n3(x * 6, y * 5, z * 6) * 3), .1, .8)); c.lerp(b, w);
  const h = x < -.12 ? blob(z, y, -.0, .20, .25, .165) + p : -1;       // patte arrière droite : brun-roux rayé, chaussette blanche
  if (h > -.02) { const q = C.roux.clone().lerp(C.raie, .8 * ss(Math.sin((z + y * .7) * 44 + p * 5), .35, .85)); c.lerp(q, ss(h, -.02, .07) * ss(y, .085, .115)); }
  for (const s of [-1, 1]) for (const o of [-.022, .022]) { // doigts
    if (y < .085 && z > .28 && Math.abs(x - s * .098 - o) < .006) c.lerp(C.gris, .65); if (y < .07 && z > .26 && Math.abs(x - s * .235 - o) < .006) c.lerp(C.gris, .65); }
}

export class Bella {
  root = new THREE.Group(); body = new THREE.Group(); head = new THREE.Group(); ears: THREE.Group[] = []; eyeU: any[] = []; tail: THREE.Mesh; tailBase: Float32Array;
  look = new THREE.Vector2(); lookT = new THREE.Vector2(); open = 1; happy = 0; pupil = .45; pupilT = .45; blinkT = 2; earT = 1; startleT = 0; petT = 0; hop = 0; hopV = 0; watch: THREE.Vector3 | null = null; watchT = 0; puff = 0; leve = 0; sq = 0; sqV = 0; steps = 0; tilt = 0;
  constructor() {
    const fur = mat({ kind: 'gouache', ss: 1.5, bump: .005, facet: .14, rim: .9, rough: .85 });
    const mk = (g: G, m: any, p: THREE.Object3D) => { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; o.userData.tag = 'bella'; p.add(o); return o; };
    this.root.add(this.body); this.body.add(this.head); this.head.position.set(0, .66, .07);
    const bodyF = fuse([[ell(0, .33, -.07, .26, .34, .26), .01], [ell(0, .47, .05, .2, .26, .18), .12], [ell(-.2, .18, .0, .15, .18, .23), .07], [ell(.2, .18, .0, .15, .18, .23), .07],
      [cap([-.1, .42, .11], [-.098, .08, .25], .085, .062), .05], [cap([.1, .42, .11], [.098, .08, .25], .085, .062), .05], [ell(-.098, .052, .285, .08, .056, .1), .04], [ell(.098, .052, .285, .08, .056, .1), .04], [ell(-.235, .05, .24, .08, .052, .12), .04], [ell(.235, .05, .24, .08, .052, .12), .04], [ell(0, .64, .03, .15, .14, .14), .1]]);
    const bg = nets(bodyF, [-.42, -.03, -.4], [.42, .82, .46], .0155); tint(bg, (v, n, c) => corpsCouleur(v, c));
    const headF = fuse([[ell(0, .03, 0, .32, .255, .26), .01], [ell(-.17, -.075, .09, .155, .125, .14), .09], [ell(.17, -.075, .09, .155, .125, .14), .09], [ell(-.052, -.088, .225, .076, .058, .07), .05], [ell(.052, -.088, .225, .076, .058, .07), .05], [ell(0, -.14, .19, .06, .045, .06), .04], [ell(0, .0, .23, .045, .085, .055), .07],
      [cap([-.27, -.09, .03], [-.385, -.15, -.01], .06, .012), .06], [cap([.27, -.09, .03], [.385, -.15, -.01], .06, .012), .06], [cap([-.28, -.03, .0], [-.375, -.06, -.03], .05, .01), .05], [cap([.28, -.03, .0], [.375, -.06, -.03], .05, .01), .05], [ell(0, .17, .12, .17, .1, .1), .1]]);
    const hg = nets(headF, [-.46, -.28, -.34], [.46, .36, .36], .0115); tint(hg, (v, n, c) => teteCouleur(v, c));
    bakeAO([bg], [bg], 10, .3, .9); bakeAO([hg], [hg], 8, .2, .8); mk(bg, fur, this.body); const hc = new THREE.Group(); hc.position.y = .2; this.head.add(hc); mk(hg, fur, hc);
    // oreilles : grandes, creuses, intérieur rose
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * .195, .175, -.01); hc.add(e); this.ears.push(e);
      const g = prep(new THREE.SphereGeometry(1, 26, 20), { edge: false }); const inn = (v: THREE.Vector3) => 1 - Math.hypot(v.x / .098 / (1.08 - ss(v.y, -.1, .34) * .85), (v.y - .09) / .20);
      warp(g, v => { const t = (v.y + 1) / 2, w = 1 - .86 * Math.pow(t, 1.5); const fz = v.z; v.x *= .145 * w; v.z *= .05 * (1 - .5 * t); v.y = v.y * .21 + .1; if (fz > 0) { const q = Math.max(0, inn(v)); v.z -= q * .11; } v.z -= t * t * .03; v.x += s * t * t * .02; });
      tint(g, (v, n, c) => { const q = inn(v); c.copy(C.brun).lerp(C.raie, .35); if (n.z > -.1) { c.copy(C.blanc); c.lerp(C.oreille, ss(q + poil(v.x, v.y, v.z) * .6, .05, .2)); if (v.y < .05 && q > 0) c.lerp(C.blanc, .75 * ss(Math.sin(v.x * 190), -.2, .5)); } });
      mk(g, fur, e); e.rotation.set(-.08, s * .22, -s * .34);
    }
    // yeux
    for (const s of [-1, 1]) {
      const u = { uLook: { value: this.look }, uP: { value: .5 }, uO: { value: 1 }, uH: { value: 0 }, uS: { value: s }, uF: { value: C.brunClair }, uA: { value: C.oeilCoeur }, uB: { value: C.oeilBord }, uN: { value: C.noir } }; this.eyeU.push(u);
      const m = new THREE.MeshStandardMaterial({ roughness: .3, envMapIntensity: .35 }); m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, u); sh.vertexShader = 'varying vec2 vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position.xy;');
        sh.fragmentShader = 'varying vec2 vQ;uniform vec2 uLook;uniform float uP,uO,uH,uS;uniform vec3 uF,uA,uB,uN;vec3 gl;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
          vec2 q=vQ;float sx=q.x*uS;float top=mix(-.22,.98-.44*q.x*q.x-.06*sx,uO);float bot=mix(-.26,-.86+.44*q.x*q.x+.02*sx,uO);
          top=mix(top,.34-.85*q.x*q.x,uH);bot=mix(bot,.24-.95*q.x*q.x,uH);float edge=min(top-q.y,q.y-bot);edge=min(edge,(.93-abs(q.x))*1.2);
          float r=length(q);vec3 c=mix(uA,uB,smoothstep(.35,.95,r+.12*smoothstep(.0,.9,q.y)));c*=1.02+.07*sin(atan(q.y,q.x)*23.)*smoothstep(.2,.7,r);
          vec2 pq=(q+vec2(uS*.11,.0)-uLook*vec2(.30,.22))/vec2(mix(.10,.60,uP),mix(.60,.68,uP));float pl=length(pq);c=mix(c,uN*.55,1.-smoothstep(.92,1.04,pl));c*=mix(.55,1.,smoothstep(.0,.35,top-q.y));
          vec3 hi=vec3(0.);hi+=(1.-smoothstep(.17,.21,length(q-vec2(-.26-uS*.16,.36)+uLook*.05)))*vec3(1.);hi+=(1.-smoothstep(.07,.10,length(q-vec2(.22-uS*.16,-.30)+uLook*.05)))*vec3(.45,.55,.6);
          float in_=smoothstep(.0,.05,edge);c=mix(uN,c,smoothstep(.08,.15,edge));vec3 fur=mix(uF*1.25,uF*.95,smoothstep(-.05,-.35,edge));c=mix(fur,c,in_);c=mix(c,uN,(1.-smoothstep(.04,.12,abs(edge-.02)))*.95);
          gl=hi*smoothstep(.07,.14,edge)*(1.-uH)*smoothstep(.4,.8,uO)+c*.16*in_*smoothstep(.1,.2,edge);diffuseColor.rgb=c;`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gl;');
      };
      const e = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 16, 0, Math.PI * 2, 0, 1.45).rotateX(Math.PI / 2), m); e.scale.set(.117, .117, .050); e.position.set(s * .137, .028, .193); e.rotation.set(-.06, s * .40, 0); e.userData.tag = 'bella'; hc.add(e);
    }
    // truffe, bouche, moustaches
    const plain = (c: string, r = .5) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), plain(ROBE.truffe, .35)); { const p = nose.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) * (1 + p.getY(i) * .55)); nose.geometry.computeVertexNormals(); } nose.scale.set(.036, .025, .024); nose.position.set(0, -.048, .290); hc.add(nose);
    const line = (pts: number[][], r: number, m: any) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p as [number, number, number]))), 14, r, 5), m); hc.add(o); return o; };
    const mm = plain(ROBE.bouche, .8); line([[0, -.068, .300], [0, -.098, .296]], .0055, mm); for (const s of [-1, 1]) line([[0, -.098, .296], [s * .022, -.122, .290], [s * .055, -.122, .283], [s * .088, -.100, .268]], .0055, mm);
    const wm = new THREE.MeshBasicMaterial({ color: '#e9e6ff' }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (i - 1.2) * .16; line([[s * .075, -.075 - i * .012, .275], [s * .22, -.075 + a * .25, .28], [s * .40, -.10 + a * .7, .22], [s * .50, -.15 + a * .9, .15]], .0019, wm); }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) line([[s * (.12 + i * .03), .14, .2], [s * (.15 + i * .05), .25, .23], [s * (.21 + i * .07), .34, .20]], .0019, wm);
    // queue : tube recalculé à chaque image
    const N = 44, M = 12, pos = new Float32Array(N * M * 3), col = new Float32Array(N * M * 3), ix: number[] = []; const obj = new Float32Array(N * M * 3), c = new THREE.Color();
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const s = i / (N - 1), k = i * M + j, w = s + n3(j, i * .9, 1) * .01; c.copy(C.roux).lerp(C.gris, ss(w, .22, .42)); const ring = ss(Math.sin((w - .30) * 46), -.1, .35) * ss(w, .28, .36); c.lerp(C.raie, ring * .95); c.lerp(C.noir, ss(w, .83, .87)); if (j > 7 && w < .3) c.lerp(C.brunClair, .3);
      col.set([c.r, c.g, c.b], k * 3); obj.set([s * 1.1, Math.cos(j / M * 6.283) * .07, Math.sin(j / M * 6.283) * .07], k * 3); if (i < N - 1) { const a = k, b = i * M + (j + 1) % M, d = a + M, e = b + M; ix.push(a, b, d, b, e, d); }
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.setAttribute('aObj', new THREE.BufferAttribute(obj, 3)); tg.setAttribute('aNrm', new THREE.BufferAttribute(obj.map(v => v || 1e-3), 3)); tg.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(N * M), 1)); tg.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(N * M).fill(1), 1)); tg.setIndex(ix);
    this.tail = mk(tg, fur, this.body); this.tail.frustumCulled = false; this.tailBase = pos; this.poseTail(0);
  }
  poseTail(t: number) {
    const N = 44, M = 12, p = this.tailBase, P = new THREE.Vector3(.10, .10, -.26), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1); const L = 1.12 / (N - 1);
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1), sway = Math.sin(t * 1.5 - s * 2.6) * .42 * s + Math.sin(t * 3.4 - s * 5) * .10 * s * (1 + this.petT); const th = .05 + 2.15 * ss(s, .05, .62) - 1.75 * ss(s, .6, 1) + sway * (1 - this.puff * .8);
      T.set(Math.cos(th) * .98, Math.sin(th), .25 * Math.cos(s * 4) - .1).normalize(); if (i) P.addScaledVector(T, L); A.crossVectors(Z, T).normalize(); B.crossVectors(T, A);
      const r = (.058 + .022 * Math.sin(s * 3.1)) * (s > .88 ? Math.sqrt(Math.max(0, 1 - ((s - .88) / .12) ** 2)) : 1) * (1 + this.puff * 1.1 * Math.sin(Math.min(1, s * 1.2) * 3.0));
      for (let j = 0; j < M; j++) { const a = j / M * 6.283, k = (i * M + j) * 3; p[k] = P.x + (A.x * Math.cos(a) + B.x * Math.sin(a)) * r; p[k + 1] = P.y + (A.y * Math.cos(a) + B.y * Math.sin(a)) * r; p[k + 2] = P.z + (A.z * Math.cos(a) + B.z * Math.sin(a)) * r; }
    }
    this.tail.geometry.attributes.position.needsUpdate = true; this.tail.geometry.computeVertexNormals();
  }
  pet() { this.petT = 1.9; this.sqV -= 2.2; }
  startle(k = 1) { if (this.startleT > .3) return; this.startleT = 1.1 * k; this.hopV = 2.6 * k; this.puff = 1; this.petT = 0; this.open = 1; }
  follow(p: THREE.Vector3 | null, d = 2) { this.watch = p; this.watchT = d; }
  update(dt: number, t: number, pointer: THREE.Vector2, yawV: number, cam: THREE.Camera) {
    this.startleT = Math.max(0, this.startleT - dt); this.petT = Math.max(0, this.petT - dt); this.watchT -= dt; if (this.watchT < 0) this.watch = null; const pet = Math.min(1, this.petT * 2.5), st = Math.min(1, this.startleT * 2);
    if (this.watch) { const h = this.head.getWorldPosition(new THREE.Vector3()).project(cam), w = this.watch.clone().project(cam); this.lookT.set(cl((w.x - h.x) * 1.6, -1, 1), cl((w.y - h.y) * 1.6, -1, 1)); } else { const h = this.head.getWorldPosition(new THREE.Vector3()).project(cam); this.lookT.set(cl((pointer.x - h.x) * 1.1, -1, 1), cl((pointer.y - h.y) * 1.1, -1, 1)); }
    this.look.lerp(this.lookT, 1 - Math.exp(-dt * 7));
    this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = Math.random() < .25 ? .28 : 1.8 + Math.random() * 3.5; const bl = this.blinkT < .14 ? Math.abs(this.blinkT - .07) / .07 : 1; this.open = Math.min(bl, 1 - .12 * Math.sin(t * .31) ** 8); this.happy += (pet - this.happy) * (1 - Math.exp(-dt * 12));
    this.pupilT = st > 0 ? 1 : this.watch ? .95 : .62 + .10 * Math.sin(t * .4); this.pupil += (this.pupilT - this.pupil) * (1 - Math.exp(-dt * 6)); for (const u of this.eyeU) { u.uP.value = this.pupil; u.uO.value = this.open; u.uH.value = this.happy; }
    // saut, ressort
    this.hopV -= 13 * dt; this.hop += this.hopV * dt; if (this.hop < 0) { if (this.hopV < -1) this.sqV -= 2.4; this.hop = 0; this.hopV = 0; } this.sqV += (-this.sq * 170 - this.sqV * 11) * dt; this.sq += this.sqV * dt; this.puff = Math.max(0, this.puff - dt * .7);
    this.steps += Math.abs(yawV) * dt * 5; const walk = Math.min(1, Math.abs(yawV) * .6); const br = Math.sin(t * 1.9) * .012 + (pet ? Math.sin(t * 46) * .0022 : 0);
    const k = 1 + this.sq + br; this.body.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); this.root.position.y = this.hop; this.body.rotation.z = Math.sin(this.steps) * .05 * walk; this.body.position.y = Math.abs(Math.sin(this.steps)) * .03 * walk;
    this.tilt += ((pet ? .22 : Math.sin(t * .23) ** 5 * .16) - this.tilt) * (1 - Math.exp(-dt * 4)); this.head.rotation.set(-this.look.y * .42 - this.leve + pet * .05 - st * .08, this.look.x * .62, this.tilt - this.look.x * .06);
    this.earT -= dt; if (this.earT < -.25) this.earT = 1.2 + Math.random() * 3; this.ears.forEach((e, i) => { const s = i ? 1 : -1, fl = this.earT < 0 && i === (Math.floor(t * 3) & 1) ? Math.sin(this.earT * 50) * .22 : 0; e.rotation.z = -s * (.34 + st * .75 + pet * .22 - (this.watch ? .12 : 0)) + fl; e.rotation.x = -.08 - st * .45; e.rotation.y = s * (.22 + st * .3) + this.look.x * .15; });
    this.poseTail(t * (1 + (this.watch ? .8 : 0)));
  }
}
