/**
 * Règles du pli 5, sans image ni son : les ombres des quatre pièces et leur écart à l'ombre de Bella.
 * Portage fidèle de `verif/pli5.py` et `verif/pli5_formes.py` (mêmes grilles, mêmes arrondis).
 */
import FORMES from '../../monde/pieces.json';

export type NomPiece = 'chalet' | 'volant' | 'disque' | 'lanterne';
type Poly = number[][];
interface Forme { hauteur: number; face: Poly[]; profil: Poly[] }
const PIECES = FORMES as unknown as Record<NomPiece, Forme>;

export const NOMS: readonly NomPiece[] = ['chalet', 'volant', 'lanterne', 'disque'];
/** Ordre de départ sur les socles, de gauche à droite (tous de face). */
export const DEPART: readonly NomPiece[] = ['chalet', 'volant', 'lanterne', 'disque'];
/** L'ombre exacte : de gauche à droite, tous à 90°. */
export const SOLUTION: readonly NomPiece[] = ['disque', 'chalet', 'volant', 'lanterne'];
/** Son miroir, accepté aussi : tous à 270°. */
export const MIROIR: readonly NomPiece[] = ['lanterne', 'volant', 'chalet', 'disque'];
export const CRANS = 8;
export const CRAN_SOLUTION = 2;
export const CRAN_MIROIR = 6;
export const SEUIL = 0.08;
export const CARESSES = 3;
/** Une caresse : au moins 80 px sur le dos de l'ombre. */
export const CARESSE_PX = 80;

// ── grilles du script (unités du fichier : socles espacés de 40, base à y = 0)
export const H = 96;
export const R = 2;
export const W = 80;
/** Colonnes d'une pièce (2·W·R) et lignes (H·R). */
export const COLS = 2 * W * R;
export const LIGNES = H * R;
/** Largeur de la toile du script : 260 unités. */
export const LARGEUR = 260 * R;
const CW = LARGEUR / 4, CH = LIGNES / 4;
/** Centre du socle i en unités de toile. */
export const centreSocle = (i: number) => 70 + 40 * i;

/** Abscisse (en unités) de la colonne c d'une pièce : centre du pixel. */
const X = (c: number) => (c + 0.5) / R - W;

/** Arrondis du remplissage de polygones de la bibliothèque d'images du script. */
const arrondiHaut = (f: number) => (f >= 0 ? Math.floor(f + 0.5) : -Math.floor(Math.abs(f) + 0.5));
const arrondiBas = (f: number) => (f >= 0 ? Math.ceil(f - 0.5) : -Math.ceil(Math.abs(f) - 0.5));

/**
 * Remplissage d'une union de polygones, comme le script : dessin au double (4 px par unité,
 * sommets arrondis au pixel, balayage aux lignes entières), puis un pixel sur deux (2c + 1).
 */
function raster(polys: Poly[]): Uint8Array {
  const F = 2 * R, LW = COLS * 2, LH = LIGNES * 2;
  const fin = new Uint8Array(LW * LH);
  const ligne = (x0: number, y: number, x1: number) => {
    if (y < 0 || y >= LH) return;
    for (let x = Math.max(0, x0); x <= Math.min(LW - 1, x1); x++) fin[y * LW + x] = 1;
  };
  for (const p of polys) {
    const v = p.map(([x, y]) => [Math.trunc((x! + W) * F), Math.trunc((H - y!) * F)] as const);
    const bords: { ymin: number; ymax: number; x0: number; y0: number; dx: number }[] = [];
    for (let i = 0; i < v.length; i++) {
      const [x0, y0] = v[i]!, [x1, y1] = v[(i + 1) % v.length]!;
      if (i === v.length - 1 && x1 === x0 && y1 === y0) continue;
      if (y0 === y1) { ligne(Math.min(x0, x1), y0, Math.max(x0, x1)); continue; }
      bords.push({ ymin: Math.min(y0, y1), ymax: Math.max(y0, y1), x0, y0, dx: (x1 - x0) / (y1 - y0) });
    }
    if (!bords.length) continue;
    const ymin = Math.min(...bords.map((b) => b.ymin)), ymax = Math.max(...bords.map((b) => b.ymax));
    const xx: number[] = [];
    for (let y = ymin; y <= ymax; y++) {
      xx.length = 0;
      for (const b of bords) {
        if (y < b.ymin || y > b.ymax) continue;
        xx.push(Math.fround((y - b.y0) * b.dx + b.x0));
        if (y === b.ymax && y < ymax) xx.push(xx[xx.length - 1]!);
      }
      xx.sort((a, b) => a - b);
      for (let i = 1; i < xx.length; i += 2) {
        const f = arrondiBas(xx[i]!);
        if (f >= xx[i - 1]!) ligne(arrondiHaut(xx[i - 1]!), y, f);
      }
    }
  }
  const o = new Uint8Array(LIGNES * COLS);
  for (let r = 0; r < LIGNES; r++) for (let c = 0; c < COLS; c++) o[r * COLS + c] = fin[(2 * r + 1) * LW + 2 * c + 1]!;
  return o;
}

/** Plages [début, fin] (colonnes incluses) de chaque ligne. */
type Plages = number[][];
function plages(img: Uint8Array): Plages[] {
  const out: Plages[] = [];
  for (let r = 0; r < LIGNES; r++) {
    const l: number[][] = [];
    let d = -1;
    for (let c = 0; c <= COLS; c++) {
      const v = c < COLS && img[r * COLS + c];
      if (v && d < 0) d = c;
      if (!v && d >= 0) { l.push([d, c - 1]); d = -1; }
    }
    out.push(l);
  }
  return out;
}

interface Gabarit { face: Plages[]; profil: Plages[]; pixels: [number, number]; incompatibles: number }
const gabarits = new Map<NomPiece, Gabarit>();
export function gabarit(n: NomPiece): Gabarit {
  let g = gabarits.get(n);
  if (!g) {
    const a = raster(PIECES[n].face), b = raster(PIECES[n].profil);
    let incompatibles = 0;
    for (let r = 0; r < LIGNES; r++) {
      let ra = 0, rb = 0;
      for (let c = 0; c < COLS; c++) { ra |= a[r * COLS + c]!; rb |= b[r * COLS + c]!; }
      if (ra !== rb) incompatibles++;
    }
    g = { face: plages(a), profil: plages(b), pixels: [a.reduce((s, v) => s + v, 0), b.reduce((s, v) => s + v, 0)], incompatibles };
    gabarits.set(n, g);
  }
  return g;
}

const fusionner = (l: number[][]): number[][] => {
  l.sort((a, b) => a[0]! - b[0]!);
  const o: number[][] = [];
  // Le script comble les trous d'un pixel : deux plages séparées d'un seul pixel se rejoignent.
  for (const p of l) {
    const d = o[o.length - 1];
    if (d && p[0]! <= d[1]! + 2) d[1] = Math.max(d[1]!, p[1]!);
    else o.push([p[0]!, p[1]!]);
  }
  return o;
};
const miroirLigne = (l: number[][]) => l.map(([a, b]) => [COLS - 1 - b!, COLS - 1 - a!]).reverse();

/**
 * Ombre d'une pièce tournée de `deg` degrés : chaque point (a, b) tombe en a·cos t + b·sin t.
 * Renvoie, ligne par ligne (du haut vers le bas), les plages de colonnes noires (0 à COLS − 1).
 * Accepte n'importe quel angle : l'ombre suit la pièce pendant qu'elle tourne.
 */
export function ombre(n: NomPiece, deg: number): Plages[] {
  const g = gabarit(n), t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  if (Math.abs(s) < 1e-9) return c > 0 ? g.face.map((l) => l.map((p) => [...p])) : g.face.map(miroirLigne);
  if (Math.abs(c) < 1e-9) return s > 0 ? g.profil.map((l) => l.map((p) => [...p])) : g.profil.map(miroirLigne);
  const out: Plages[] = [];
  for (let r = 0; r < LIGNES; r++) {
    const A = g.face[r]!, B = g.profil[r]!, l: number[][] = [];
    for (const [a0, a1] of A) for (const [b0, b1] of B) {
      const va = [X(a0!) * c, X(a1!) * c], vb = [X(b0!) * s, X(b1!) * s];
      const lo = Math.min(va[0]!, va[1]!) + Math.min(vb[0]!, vb[1]!), hi = Math.max(va[0]!, va[1]!) + Math.max(vb[0]!, vb[1]!);
      const i0 = Math.max(0, Math.floor((lo + W) * R)), i1 = Math.min(COLS - 1, Math.floor((hi + W) * R));
      if (i0 <= i1) l.push([i0, i1]);
    }
    out.push(fusionner(l));
  }
  return out;
}

/** Image réduite (48 × 130, un pixel pour 2 unités) de l'ombre d'une pièce posée sur le socle i. */
function poser(o: Plages[], i: number, plein: Uint8Array): void {
  const x0 = (centreSocle(i) - W) * R;
  for (let r = 0; r < LIGNES; r++) for (const [a, b] of o[r]!) {
    const d = Math.max(0, x0 + a!), f = Math.min(LARGEUR - 1, x0 + b!);
    plein.fill(1, r * LARGEUR + d, r * LARGEUR + f + 1);
  }
}
function reduire(plein: Uint8Array): Uint8Array {
  const o = new Uint8Array(CH * CW);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    let n = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) n += plein[(y * 4 + j) * LARGEUR + x * 4 + i]!;
    o[y * CW + x] = n >= 8 ? 1 : 0;
  }
  return o;
}

export type Emplacements = (NomPiece | null)[];

/** Ombre réduite d'une pièce sur un socle (le script réduit chaque pièce, puis les réunit). */
const memo = new Map<string, Uint8Array>();
export function imagePiece(n: NomPiece, deg: number, i: number): Uint8Array {
  const cle = `${n}:${deg}:${i}`;
  let im = memo.get(cle);
  if (!im) {
    const plein = new Uint8Array(LIGNES * LARGEUR);
    poser(ombre(n, deg), i, plein);
    im = reduire(plein);
    if (memo.size < 400) memo.set(cle, im);
  }
  return im;
}
/** Ombre réduite d'une disposition complète, pour la comparer. */
export function image(e: readonly (NomPiece | null)[], angles: readonly number[]): Uint8Array {
  const o = new Uint8Array(CH * CW);
  e.forEach((n, i) => {
    if (!n) return;
    const im = imagePiece(n, angles[i] ?? 0, i);
    for (let k = 0; k < o.length; k++) o[k]! |= im[k]!;
  });
  return o;
}
export const TAILLE_IMAGE = { l: CW, h: CH };

let cibles: { exacte: Uint8Array; miroir: Uint8Array; aire: number } | null = null;
export function cible() {
  if (!cibles) {
    const exacte = image(SOLUTION, [90, 90, 90, 90]), miroir = new Uint8Array(exacte.length);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) miroir[y * CW + x] = exacte[y * CW + CW - 1 - x]!;
    cibles = { exacte, miroir, aire: exacte.reduce((s, v) => s + v, 0) };
  }
  return cibles;
}

/** Écart = surface fausse ÷ surface du chat, pour l'ombre exacte et pour son miroir. */
export function ecart(e: readonly (NomPiece | null)[], crans: readonly number[]): { exacte: number; miroir: number } {
  const im = image(e, crans.map((k) => k * 45)), c = cible();
  let a = 0, b = 0;
  for (let i = 0; i < im.length; i++) { a += im[i]! ^ c.exacte[i]!; b += im[i]! ^ c.miroir[i]!; }
  return { exacte: a / c.aire, miroir: b / c.aire };
}

export const complet = (e: readonly (NomPiece | null)[]) => e.length === 4 && e.every((n) => n !== null) && new Set(e).size === 4;

/** Gagné à 8 % ou moins, vers l'ombre exacte ou vers son miroir. */
export function gagne(e: readonly (NomPiece | null)[], crans: readonly number[]): false | 'exacte' | 'miroir' {
  if (!complet(e)) return false;
  const x = ecart(e, crans);
  if (Math.min(x.exacte, x.miroir) > SEUIL) return false;
  return x.exacte <= x.miroir ? 'exacte' : 'miroir';
}

export const cranMod = (k: number) => ((Math.round(k) % CRANS) + CRANS) % CRANS;

/** Échange deux socles : chaque pièce garde son orientation. */
export function echanger(e: Emplacements, crans: number[], i: number, j: number): { e: Emplacements; crans: number[] } {
  const e2 = [...e], c2 = [...crans];
  [e2[i], e2[j]] = [e2[j]!, e2[i]!];
  [c2[i], c2[j]] = [c2[j]!, c2[i]!];
  return { e: e2, crans: c2 };
}
export function tourner(crans: number[], i: number, pas: number): number[] {
  const c = [...crans];
  c[i] = cranMod((c[i] ?? 0) + pas);
  return c;
}

/** Position parfaite visée depuis une disposition : celle des deux ombres la plus proche. */
export type Sens = 'exacte' | 'miroir';
export function visee(e: readonly (NomPiece | null)[], crans: readonly number[], force?: Sens): { e: NomPiece[]; cran: number; sens: Sens } {
  // La plus proche en nombre de gestes : chaque coup la rapproche, on ne tourne jamais en rond.
  const loin = (cible: readonly NomPiece[], k: number) => e.filter((n, i) => n !== cible[i]).length + crans.filter((c) => cranMod(c) !== k).length;
  const a = loin(SOLUTION, CRAN_SOLUTION), b = loin(MIROIR, CRAN_MIROIR);
  let sens: Sens = b < a ? 'miroir' : 'exacte';
  if (a === b && complet(e)) { const x = ecart(e, crans); sens = x.exacte <= x.miroir ? 'exacte' : 'miroir'; }
  if (force) sens = force;
  return sens === 'exacte' ? { e: [...SOLUTION], cran: CRAN_SOLUTION, sens } : { e: [...MIROIR], cran: CRAN_MIROIR, sens };
}

/** Un seul geste vers la position parfaite (« Laisser Bella faire », et les retouches de Bella). */
export type Coup = { type: 'echanger'; i: number; j: number } | { type: 'tourner'; i: number; pas: number } | null;
export function prochainCoup(e: readonly (NomPiece | null)[], crans: readonly number[], force?: Sens): Coup {
  const v = visee(e, crans, force);
  for (let i = 0; i < 4; i++) if (e[i] !== v.e[i]) {
    const j = e.indexOf(v.e[i]!);
    if (j >= 0) return { type: 'echanger', i, j };
  }
  for (let i = 0; i < 4; i++) {
    const d = cranMod(v.cran - (crans[i] ?? 0));
    if (d) return { type: 'tourner', i, pas: d <= 4 ? d : d - CRANS };
  }
  return null;
}

/** Les coups qui mènent à la position parfaite (ce que Bella fait en poussant du museau). */
export function retouches(e: readonly (NomPiece | null)[], crans: readonly number[], force?: Sens): Exclude<Coup, null>[] {
  let ee: Emplacements = [...e], cc = [...crans];
  const out: Exclude<Coup, null>[] = [];
  for (let k = 0; k < 12; k++) {
    const c = prochainCoup(ee, cc, force);
    if (!c) break;
    out.push(c);
    if (c.type === 'echanger') ({ e: ee, crans: cc } = echanger(ee, cc, c.i, c.j));
    else cc = tourner(cc, c.i, c.pas);
  }
  return out;
}

// ── sauvegarde
export interface Donnees { etape: number; emplacements: Emplacements; crans: number[]; caresses: number; indices: number }
const estNom = (x: unknown): x is NomPiece => typeof x === 'string' && (NOMS as readonly string[]).includes(x);
export function relire(d: Record<string, unknown>, etape: number): Donnees {
  const brut = Array.isArray(d.emplacements) ? d.emplacements : [];
  const vus = new Set<NomPiece>();
  const emplacements: Emplacements = [0, 1, 2, 3].map((i) => {
    const n = brut[i];
    if (!estNom(n) || vus.has(n)) return null;
    vus.add(n);
    return n;
  });
  const cb = Array.isArray(d.crans) ? d.crans : [];
  const crans = [0, 1, 2, 3].map((i) => (Number.isFinite(cb[i]) ? cranMod(Number(cb[i])) : 0));
  let e = Math.max(0, Math.min(4, Math.floor(Number(etape) || 0)));
  // Une étape ne peut pas précéder ce qu'elle exige : sinon on recule d'une étape.
  if (e >= 2 && !complet(emplacements)) e = 1;
  if (e >= 3 && !gagne(emplacements, crans)) e = 2;
  return { etape: e, emplacements, crans, caresses: Math.max(0, Math.min(CARESSES, Math.floor(Number(d.caresses) || 0))), indices: Math.max(0, Math.min(3, Math.floor(Number(d.indices) || 0))) };
}

export const INDICES = [
  'Les pièces en trop des quatre autres jours se posent sur les socles du théâtre. Ensuite, la chaînette.',
  'Regarde la toile, pas les pièces. Touche un socle pour le tourner ; une pièce glissée sur une autre change de place avec elle. Et cherche qui n’a pas d’ombre.',
  'Une pièce vue par la tranche fait une queue ; une autre, vue de face, fait des oreilles. Elles vont aux deux bouts.',
] as const;

export const MESSAGE_PROVISOIRE = [
  'La nuit est dépliée. Elle tient pile, ce qui est rare pour une nuit.',
  'Bella a retrouvé son ombre. La place d’à côté est prise, maintenant.',
  'Joyeux Noël. Reste encore un peu, le café est chaud.',
];
/** Le message final : celui du client, ou le provisoire. */
export function message(brut: unknown): string[] {
  if (typeof brut !== 'string' || !brut.trim() || brut.trim() === 'PROVISOIRE') return MESSAGE_PROVISOIRE;
  return brut.split(/\n+/).map((l) => l.trim()).filter(Boolean);
}
