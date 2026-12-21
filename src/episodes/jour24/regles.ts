/**
 * Règles du pli 4, « La chambre noire », sans image ni son : tout se teste ici.
 *
 * Deux axes propres à l'énigme : x de 0 à 4 vu par la vitre ronde, z de 0 à 4 vu par la carrée,
 * hauteurs de 0 (bas) à 4 (haut). Une lanterne à (x, z, h) projette, en projection parallèle,
 * un point (x, h) sur la ronde et un point (z, h) sur la carrée. `null` : sous son capuchon, éteinte.
 */
export type Hauteur = 0 | 1 | 2 | 3 | 4 | null;
export type Point = readonly [number, number];

/** Repères de la ronde : une tête de chat. */
export const RONDE: readonly Point[] = [[0, 4], [4, 4], [1, 3], [3, 3], [1, 1], [3, 1], [2, 0]];
/** Repères de la carrée : une patte. */
export const CARREE: readonly Point[] = [[0, 3], [1, 4], [3, 4], [4, 3], [1, 1], [3, 1], [2, 0]];
/** Les huit fils, (x, z). */
export const FILS: readonly Point[] = [[0, 1], [1, 0], [1, 2], [1, 3], [2, 2], [3, 1], [3, 4], [4, 3]];
export const DEPART: readonly Hauteur[] = [2, 2, 2, 2, 2, 2, 2, 2];
const SOLUTION: readonly Hauteur[] = [4, 3, null, 1, 0, 1, 3, 4];
/** Le fil dont la lanterne reste éteinte : c'est elle, la pièce en trop. */
export const FIL_ETEINT = 2;

/** Crans d'un fil : 0 à 4, puis 5 = capuchon. */
export const CAPUCHON = 5;
export const cran = (h: Hauteur): number => (h === null ? CAPUCHON : h);
export const hauteur = (c: number): Hauteur => (c >= CAPUCHON ? null : (Math.max(0, Math.round(c)) as Hauteur));

/** Étapes sauvegardées. */
export const ETAPE = {
  /** Pli jamais ouvert : mode d'emploi enneigé à lire. */
  NEUF: 0,
  /** Développer : ouvrir l'appareil, tirer la pellicule. */
  PELLICULE: 1,
  /** Régler la netteté de l'agrandisseur. */
  NETTETE: 2,
  /** Bercer le bac. */
  BAC: 3,
  /** Accrocher les cinq tirages à la corde. */
  CORDE: 4,
  /** Poser chaque tirage étoilé dans sa vitre, puis accrocher les étoiles. */
  ETOILES: 5,
  /** Résolu (spectacle joué ou en cours). */
  RESOLU: 6,
} as const;

const cle = (p: Point) => `${p[0]},${p[1]}`;
const SR = new Set(RONDE.map(cle)), SC = new Set(CARREE.map(cle));

export interface Vitre {
  /** Pour chaque repère (même ordre que RONDE ou CARREE) : un point l'atteint. */
  allumes: boolean[];
  /** Points projetés hors repère (sans doublon). */
  hors: Point[];
  /** Tous les points projetés, avec le fil qui les donne. */
  points: { fil: number; p: Point }[];
}
export interface Lecture {
  ronde: Vitre;
  carree: Vitre;
  gagne: boolean;
}

function vitre(h: readonly Hauteur[], reperes: readonly Point[], ens: Set<string>, axe: 0 | 1): Vitre {
  const points: { fil: number; p: Point }[] = [];
  h.forEach((v, i) => { if (v !== null) points.push({ fil: i, p: [FILS[i]![axe], v] }); });
  const vus = new Set(points.map((q) => cle(q.p)));
  const hors = [...vus].filter((k) => !ens.has(k)).map((k) => k.split(',').map(Number) as unknown as Point);
  return { allumes: reperes.map((r) => vus.has(cle(r))), hors, points };
}

/** Ce que montrent les deux vitres pour ces hauteurs. */
export function lire(h: readonly Hauteur[]): Lecture {
  const ronde = vitre(h, RONDE, SR, 0), carree = vitre(h, CARREE, SC, 1);
  const ok = (v: Vitre) => v.hors.length === 0 && v.allumes.every(Boolean);
  return { ronde, carree, gagne: ok(ronde) && ok(carree) };
}
export const gagne = (h: readonly Hauteur[]): boolean => lire(h).gagne;
/** Une vitre seule est-elle satisfaite ? (fausse piste : croire l'énigme finie après la ronde) */
export const vitreJuste = (h: readonly Hauteur[], laquelle: 'ronde' | 'carree'): boolean => {
  const v = lire(h)[laquelle];
  return v.hors.length === 0 && v.allumes.every(Boolean);
};

/** Hauteurs qu'un fil peut prendre sans sortir d'un repère, des deux côtés. */
export function permises(i: number): Hauteur[] {
  const [x, z] = FILS[i]!;
  return ([0, 1, 2, 3, 4] as const).filter((v) => SR.has(`${x},${v}`) && SC.has(`${z},${v}`));
}

/** Déplace une lanterne d'un cran (d = +1 vers le capuchon, −1 vers le bas). Toujours réversible. */
export function bouger(h: readonly Hauteur[], i: number, d: number): Hauteur[] {
  const c = Math.max(0, Math.min(CAPUCHON, cran(h[i]!) + Math.sign(d)));
  return h.map((v, k) => (k === i ? hauteur(c) : v));
}
/** Pose une lanterne à un cran donné (0 à 5). */
export function poser(h: readonly Hauteur[], i: number, c: number): Hauteur[] {
  return h.map((v, k) => (k === i ? hauteur(Math.max(0, Math.min(CAPUCHON, c))) : v));
}

/** « Laisser Bella faire » : la prochaine lanterne à corriger, et son cran juste. */
export function prochain(h: readonly Hauteur[]): { fil: number; cran: number } | null {
  // D'abord celles qui donnent un point hors repère, puis les autres, dans l'ordre des fils.
  const l = lire(h), hors = new Set<number>();
  for (const q of l.ronde.points) if (!SR.has(cle(q.p))) hors.add(q.fil);
  for (const q of l.carree.points) if (!SC.has(cle(q.p))) hors.add(q.fil);
  const ordre = [...FILS.keys()].sort((a, b) => Number(hors.has(b)) - Number(hors.has(a)));
  for (const i of ordre) if (h[i] !== SOLUTION[i]) return { fil: i, cran: cran(SOLUTION[i]!) };
  return null;
}

/** Relit des hauteurs sauvegardées sans leur faire confiance. */
export function hauteursValides(x: unknown): Hauteur[] {
  if (!Array.isArray(x) || x.length !== FILS.length) return [...DEPART];
  return x.map((v) => (v === null ? null : Number.isInteger(v) && v >= 0 && v <= 4 ? (v as Hauteur) : 2));
}
export function tiragesValides(x: unknown): [boolean, boolean] {
  return Array.isArray(x) ? [x[0] === true, x[1] === true] : [false, false];
}
export function etapeValide(x: unknown): number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= ETAPE.RESOLU ? x : ETAPE.NEUF;
}

/** Tirages étoilés : 0 rond, 1 carré. Chacun n'entre que dans le cadre de sa forme. */
export const TIRAGE_ROND = 0, TIRAGE_CARRE = 1;
export const entre = (tirage: number, vitre: 'ronde' | 'carree'): boolean => (tirage === TIRAGE_ROND) === (vitre === 'ronde');

export const INDICES = [
  'Deux vitres, deux photos, une seule nuit.',
  'Choisis un fil. Quelles hauteurs lui permet la ronde ? Et la carrée ? Garde celle qui plaît aux deux.',
  'Vue par la ronde, une lanterne de la deuxième colonne ne convient nulle part : remonte-la sous son capuchon. Les deux plus hautes sont aux deux bouts.',
] as const;

/** Tracés du spectacle : la tête de chat (ronde) et la patte (carrée), en points de repère. */
export const TRACE_CHAT: readonly Point[] = [[2, 0], [1, 1], [0, 4], [1, 3], [3, 3], [4, 4], [3, 1], [2, 0]];
export const DOIGTS: readonly Point[] = [[0, 3], [1, 4], [3, 4], [4, 3]];
export const COUSSINET: readonly Point[] = [[1, 1], [2, 0], [3, 1]];
