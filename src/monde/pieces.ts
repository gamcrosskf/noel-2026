import * as THREE from 'three';
import { nets } from './bella';
import { tint } from './geo';
import FORMES from './pieces.json';

/**
 * Les quatre pièces en trop. Chacune est l'intersection de deux extrusions à angle droit :
 * la « face » (l'objet reconnaissable, plan x-y) et le « profil » (sa tranche, plan z-y).
 * Vue de face (le long de z), on voit la face ; vue de côté (le long de x), on voit le profil.
 * Unités du fichier : base à y = 0, socles espacés de 40 unités au pli 5.
 */
export type NomPiece = 'chalet' | 'volant' | 'disque' | 'lanterne';
type Poly = number[][];
export interface Forme { hauteur: number; face: Poly[]; profil: Poly[] }
export const PIECES = FORMES as unknown as Record<NomPiece, Forme>;

/** Distance signée à une union de polygones : négative dedans. */
export function distance2D(polys: Poly[], x: number, y: number): number {
  let d = Infinity, dedans = false;
  for (const p of polys) {
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[i]!, [bx, by] = p[j]!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
      d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    }
    if (inside) dedans = true;
  }
  return dedans ? -d : d;
}

const bornes = (polys: Poly[]) => {
  let lo = Infinity, hi = -Infinity;
  for (const p of polys) for (const [x] of p) { lo = Math.min(lo, x!); hi = Math.max(hi, x!); }
  return [lo, hi] as const;
};

const COULEURS: Record<NomPiece, (v: THREE.Vector3, c: THREE.Color) => void> = {
  chalet: (v, c) => c.set(v.y > 30 ? '#b8283a' : '#9a6a52'),
  volant: (v, c) => c.set('#e0932f').lerp(new THREE.Color('#fff0de'), Math.max(0, v.y / 56 - 0.75)),
  disque: (v, c) => c.set('#2a2440').lerp(new THREE.Color('#ffc152'), Math.abs(v.z) < 4 && v.y > 30 && v.y < 42 ? 0.9 : 0),
  lanterne: (v, c) => c.set(v.y > 30 && v.y < 72 ? '#7fbf6a' : '#43285f'),
};

const cache = new Map<string, THREE.BufferGeometry>();

/**
 * Volume d'une pièce, en unités du fichier (multiplier l'échelle de l'objet par taille/hauteur).
 * Base à y = 0, centré en x et z. Peinte par sommet, prête pour `mat({ kind: 'gouache' })`.
 */
export function geometriePiece(nom: NomPiece, pas = 1.1): THREE.BufferGeometry {
  const cle = nom + pas;
  const vu = cache.get(cle);
  if (vu) return vu;
  const f = PIECES[nom], [x0, x1] = bornes(f.face), [z0, z1] = bornes(f.profil), m = 3 * pas;
  const lo = [x0 - m, -m, z0 - m], hi = [x1 + m, f.hauteur + m, z1 + m];
  // Les deux champs 2D sont calculés une fois sur leur grille, puis croisés en 3D.
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / pas) + 1) as [number, number, number];
  const F = new Float32Array(n[0] * n[1]), P = new Float32Array(n[2] * n[1]);
  for (let j = 0; j < n[1]; j++) {
    const y = lo[1]! + j * pas;
    for (let i = 0; i < n[0]; i++) F[j * n[0] + i] = distance2D(f.face, lo[0]! + i * pas, y);
    for (let k = 0; k < n[2]; k++) P[j * n[2] + k] = distance2D(f.profil, lo[2]! + k * pas, y);
  }
  const idx = (v: number, a: number, c: number) => Math.max(0, Math.min(c - 1, Math.round((v - a) / pas)));
  const g = nets(
    (x, y, z) => {
      const i = idx(x, lo[0]!, n[0]), j = idx(y, lo[1]!, n[1]), k = idx(z, lo[2]!, n[2]);
      return Math.max(F[j * n[0] + i]!, P[j * n[2] + k]!, -y);
    },
    lo, hi, pas,
  );
  tint(g, (v, _n, c) => COULEURS[nom](v, c));
  cache.set(cle, g);
  return g;
}
