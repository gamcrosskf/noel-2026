// @ts-nocheck
/**
 * Carte de hauteur de la neige du pli 1, peinte dans l'ordre où les choses se sont passées.
 * Calcul pur (aucun objet Three.js) : il tourne dans un Web Worker pendant que le reste du monde se construit.
 */
import NEIGE from './neige.json';

export const K = .019, DEMI = 108;
const cl = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
const ss = (x: number, a: number, b: number) => { if (x <= a) return 0; if (x >= b) return 1; x = (x - a) / (b - a); return x * x * (3 - 2 * x); };
const lp = (a: number, b: number, t: number) => (1 - t) * a + t * b;
const n3 = (x: number, y: number, z: number) => (Math.sin(x * 1.7 + y * 2.3 + 1.3) + Math.sin(y * 1.9 - z * 2.1 + 4.1) + Math.sin(z * 1.6 + x * 2.7 + 2.2)) / 3;
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const demi = (v: number) => { f32[0] = v; const x = u32[0], sg = (x >>> 16) & 0x8000; const e = ((x >>> 23) & 0xff) - 112, m = x & 0x7fffff; if (e <= 0) { if (e < -10) return sg; return sg + (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13); } if (e >= 31) return sg | 0x7c00; return sg + (e << 10) + ((m + 0x1000) >> 13); };
export const xy = (a: number, r: number) => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)]; // x à droite, z vers le joueur
export function courbe(p: number[][], n = 60) { const q = p.map(t => xy(t[0], t[1])); q.unshift(q[0]); q.push(q[q.length - 1]); const o: number[][] = []; for (let i = 1; i < q.length - 2; i++) for (let j = 0; j < n; j++) { const t = j / n, f = (k: number) => .5 * (2 * q[i][k] + (q[i + 1][k] - q[i - 1][k]) * t + (2 * q[i - 1][k] - 5 * q[i][k] + 4 * q[i + 1][k] - q[i + 2][k]) * t * t + (3 * q[i][k] - q[i - 1][k] - 3 * q[i + 1][k] + q[i + 2][k]) * t ** 3); o.push([f(0), f(1)]); } o.push(q[q.length - 1]); return o; }
export function pas(c: number[][], step: number, phase: number) { const o: number[][] = []; let d = -phase, n = 0; for (let i = 1; i < c.length; i++) { const dx = c[i][0] - c[i - 1][0], dy = c[i][1] - c[i - 1][1], l = Math.hypot(dx, dy); d += l; if (d >= 0) { o.push([c[i][0], c[i][1], Math.atan2(dy, dx), n++ & 1 ? 1 : -1]); d -= step; } } return o; }

export interface CarteBrute { S: number; half: Uint16Array; fl: Float32Array; pos: Record<string, number[][]> }

export function calculerNeige(S = 2048): CarteBrute {
  const h = new Float32Array(S * S), px = (v: number) => (v / DEMI * .5 + .5) * S, u = S / (2 * DEMI);
  // bruit de fond : n3 est séparable (sin(a+b) = sin a cos b + cos a sin b), on le calcule par lignes et colonnes
  { const sep = (f: number, z: number) => { const X = new Float32Array(S * 3), Y = new Float32Array(S * 3); for (let i = 0; i < S; i++) { const u = i / S * f; X[i * 3] = Math.sin(1.7 * u); X[i * 3 + 1] = Math.cos(1.7 * u); X[i * 3 + 2] = Math.sin(1.6 * z + 2.7 * u + 2.2); Y[i * 3] = Math.cos(2.3 * u + 1.3); Y[i * 3 + 1] = Math.sin(2.3 * u + 1.3); Y[i * 3 + 2] = Math.sin(1.9 * u - 2.1 * z + 4.1); } return [X, Y]; };
    const [X1, Y1] = sep(11, 3), [X2, Y2] = sep(34, 1);
    for (let y = 0; y < S; y++) { const a1 = Y1[y * 3], b1 = Y1[y * 3 + 1], c1 = Y1[y * 3 + 2], a2 = Y2[y * 3], b2 = Y2[y * 3 + 1], c2 = Y2[y * 3 + 2]; for (let x = 0; x < S; x++) { const i = x * 3; h[y * S + x] = .5 + .010 / 3 * (X1[i] * a1 + X1[i + 1] * b1 + c1 + X1[i + 2]) + .004 / 3 * (X2[i] * a2 + X2[i + 1] * b2 + c2 + X2[i + 2]); } } }
  const tampon = (cx: number, cy: number, R: number, f: (dx: number, dy: number, i: number) => void) => { const a = Math.floor(px(cx - R)), b = Math.ceil(px(cx + R)), c = Math.floor(px(cy - R)), d = Math.ceil(px(cy + R)); for (let y = Math.max(0, c); y <= Math.min(S - 1, d); y++) for (let x = Math.max(0, a); x <= Math.min(S - 1, b); x++) f((x - px(cx)) / u, (y - px(cy)) / u, y * S + x); };
  const G1 = 1.42; // patte agrandie par rapport au plan (1,0) pour rester lisible sur téléphone
  const patte = (x: number, y: number, a: number, cote: number, k = G1) => {
    const ox = x - Math.sin(a) * cote * 1.75, oy = y + Math.cos(a) * cote * 1.75, ca = Math.cos(a), sa = Math.sin(a); let base = 0, n = 0; tampon(ox, oy, 3 * k, (dx, dy, i) => { base += h[i]; n++; }); base = Math.max(.5, base / n - .02);
    const doigts = [[.95, -1.32], [1.72, -.50], [1.72, .50], [.95, 1.32]];
    tampon(ox, oy, 3.4 * k, (dx, dy, i) => {
      const fx = (dx * ca + dy * sa) / k, fy = (-dx * sa + dy * ca) / k, r = Math.hypot(fx - .25, fy) + .10 * Math.sin(Math.atan2(fy, fx) * 5 + x); // bourrelet : efface ce qui est dessous
      const rim = 1 - ss(r, 2.15, 2.75); h[i] = lp(h[i], base + .055 + .045 * ss(r, 1.2, 2.2), rim);
      let m = 1 - ss(Math.hypot((fx + .55) / 1.02, fy / 1.22), .78, 1.10); for (const d of doigts) m = Math.max(m, 1 - ss(Math.hypot((fx - d[0]) / 1.2, fy - d[1]), .38, .60)); h[i] = lp(h[i], base - .30, m);
    });
  };
  const C = Object.fromEntries(Object.entries(NEIGE.pistes).map(([k, v]) => [k, courbe(v as number[][])])); const pos: Record<string, number[][]> = {};
  const PAS = 6.6; pos.jardin = pas(C.jardin, PAS, 0);
  { // preuve A : caler la phase pour qu'une patte « pizzeria » morde franchement sur une patte « jardin »
    let best = 1e9, bp = 0; const reel = (q: number[]) => [q[0] - Math.sin(q[2]) * q[3] * 1.75, q[1] + Math.cos(q[2]) * q[3] * 1.75]; for (let f = 0; f < PAS; f += .15) for (const a of pas(C.pizzeria, PAS, f)) for (const b of pos.jardin) { const p = reel(a), r = reel(b), d = Math.abs(Math.hypot(p[0] - r[0], p[1] - r[1]) - 2.9); if (d < best) { best = d; bp = f; } } pos.pizzeria = pas(C.pizzeria, PAS, bp); }
  for (const k of ['disquaire', 'cafe', 'photographe']) pos[k] = pas(C[k], PAS, 0);
  const ligne = (c: number[][], R: number, f: (d: number, i: number, t: number) => void) => { const D = new Map<number, [number, number]>(); for (let j = 0; j < c.length; j += 1) tampon(c[j][0], c[j][1], R, (dx, dy, i) => { const d = Math.hypot(dx, dy), o = D.get(i); if (!o || d < o[0]) D.set(i, [d, j]); }); D.forEach((v, i) => f(v[0], i, v[1])); };
  const decale = (c: number[][], o: number) => c.map((p, i) => { const q = c[Math.min(c.length - 1, i + 1)], r = c[Math.max(0, i - 1)], a = Math.atan2(q[1] - r[1], q[0] - r[0]); return [p[0] - Math.sin(a) * o, p[1] + Math.cos(a) * o]; });
  const amas = xy(NEIGE.amas.angle, NEIGE.amas.rayon), TA = NEIGE.amas.taille;
  for (const e of NEIGE.chronologie) {
    if (e === 'ski') for (const s of [-1, 1]) ligne(decale(C.ski, s * 2.1), 2.3, (d, i) => { h[i] = lp(h[i], .575, 1 - ss(d, 1.5, 2.2)); h[i] = lp(h[i], .24, 1 - ss(d, .70, 1.05)); });
    else if (e === 'amas') { tampon(amas[0], amas[1], TA * 1.25, (dx, dy, i) => { const a = Math.atan2(dy, dx), r = Math.hypot(dx, dy) / TA / (1 + .10 * Math.sin(a * 3 + 1) + .05 * Math.sin(a * 7)); const m = 1 - ss(r, .55, 1.02); if (r < 1.05) h[i] = lp(h[i], .56 + .42 * Math.sqrt(Math.max(0, 1 - r * r)) + .02 * n3(dx * .4, dy * .4, 2), ss(1.05 - r, 0, .12)); }); for (let q = 0; q < 12; q++) { const a = q * 2.4, r = TA * (1.02 + (q % 3) * .10), s = 1 + (q % 4) * .35; tampon(amas[0] + Math.cos(a) * r, amas[1] + Math.sin(a) * r, s, (dx, dy, i) => { const d = Math.hypot(dx, dy) / s; if (d < 1) h[i] = Math.max(h[i], .52 + .13 * Math.sqrt(1 - d * d)); }); } }
    else if (e === 'boule') ligne(C.boule, 6.2, (d, i, t) => { h[i] = lp(h[i], .64, 1 - ss(d, 4.6, 5.9)); h[i] = lp(h[i], .36 + .008 * Math.sin(t * .35), 1 - ss(d, 3.2, 4.2)); });
    else for (const p of pos[e]) patte(p[0], p[1], p[2], p[3]);
  }
  const o = new Float32Array(h.length); for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; o[i] = (h[i] * 4 + (h[i - 1] + h[i + 1] + h[i - S] + h[i + S]) * 2 + h[i - S - 1] + h[i - S + 1] + h[i + S - 1] + h[i + S + 1]) / 16; } for (let i = 0; i < S; i++) o[i] = o[i * S] = o[i * S + S - 1] = o[(S - 1) * S + i] = .5;
  // version floue pour le maillage : il ne porte que les grandes masses (tas, ornière), le shader porte le détail
  const D = 256, f = S / D, dx0 = new Float32Array(D * D); for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { let s = 0; for (let j = 0; j < f; j += 2) for (let i = 0; i < f; i += 2) s += o[(y * f + j) * S + x * f + i]; dx0[y * D + x] = s / (f / 2) ** 2; }
  const fl = new Float32Array(D * D); for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { let s = 0, n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= D || b >= D) continue; const w = Math.exp(-(i * i + j * j) / 6); s += dx0[b * D + a] * w; n += w; } fl[y * D + x] = s / n; }
  const half = new Uint16Array(o.length); for (let i = 0; i < o.length; i++) half[i] = demi(o[i]);
  return { S, half, fl, pos };
}

/** Relecture douce de la carte floue (pour le maillage), en unités du monde. */
export function lecteur(S: number, fl: Float32Array) {
  const px = (v: number) => (v / DEMI * .5 + .5) * S, D = 256, f = S / D;
  const doux = (x: number, z: number) => { const a = cl(px(x / K) / f - .5, 0, D - 1.001), b = cl(px(z / K) / f - .5, 0, D - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j; return lp(lp(fl[j * D + i], fl[j * D + i + 1], u), lp(fl[(j + 1) * D + i], fl[(j + 1) * D + i + 1], u), v); };
  return doux;
}
