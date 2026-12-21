/** Règles du pli 3, sans image ni son : tout se teste ici. */
export const TEMPS = 16;
/** Disque du bas, riveté : il ne tourne pas et ne se soulève pas. */
export const SOCLE = [0, 3, 11, 13, 14] as const;
export const NOMS = ['vague', 'lune', 'plume', 'soleil'] as const;
export const LIBELLES = ['la vague', 'la lune', 'la plume', 'le soleil'] as const;
/** Dents des quatre disques mobiles, en position de repos. */
export const DENTS: readonly (readonly number[])[] = [
  [0, 5, 6, 11],
  [0, 10, 14, 15],
  [0, 7, 12],
  [0, 4, 10, 11],
];
export const DEPART = [0, 3, 12, 6] as const;

export interface Etat {
  rotations: number[];
  souleves: boolean[];
}

export const mod = (a: number) => ((Math.round(a) % TEMPS) + TEMPS) % TEMPS;
/** Dent i tournée de r : colonne (i + r) mod 16. */
export const colonnes = (k: number, r: number) => DENTS[k]!.map((i) => mod(i + r));
const masque = (cols: readonly number[]) => cols.reduce((m, c) => m | (1 << c), 0);

export const etatDepart = (): Etat => ({ rotations: [...DEPART], souleves: [false, false, false, false] });

/** Relit une sauvegarde sans lui faire confiance. */
export function etatValide(rotations: unknown, souleves: unknown): Etat {
  const e = etatDepart();
  if (Array.isArray(rotations) && rotations.length === 4 && rotations.every((r) => Number.isInteger(r))) e.rotations = rotations.map(mod);
  if (Array.isArray(souleves) && souleves.length === 4 && souleves.every((s) => typeof s === 'boolean')) e.souleves = [...souleves];
  return e;
}

/** Nombre de dents qui jouent à chaque temps (socle compris, disques soulevés exclus). */
export function compte(e: Etat): number[] {
  const c = Array<number>(TEMPS).fill(0);
  for (const i of SOCLE) c[i]!++;
  for (let k = 0; k < 4; k++) if (!e.souleves[k]) for (const col of colonnes(k, e.rotations[k]!)) c[col]!++;
  return c;
}
/** Qui joue à chaque temps : -1 pour le socle, 0 à 3 pour les disques. */
export function joueurs(e: Etat): number[][] {
  const j: number[][] = Array.from({ length: TEMPS }, () => []);
  for (const i of SOCLE) j[i]!.push(-1);
  for (let k = 0; k < 4; k++) if (!e.souleves[k]) for (const col of colonnes(k, e.rotations[k]!)) j[col]!.push(k);
  return j;
}
export const gagne = (e: Etat) => compte(e).every((n) => n === 1);
export const tourner = (e: Etat, k: number, pas: number): Etat => ({ ...e, rotations: e.rotations.map((r, i) => (i === k ? mod(r + pas) : r)) });
export const basculer = (e: Etat, k: number): Etat => ({ ...e, souleves: e.souleves.map((s, i) => (i === k ? !s : s)) });

/** Toutes les façons de faire jouer chaque temps exactement une fois (null : disque soulevé). */
export function solutions(): (number | null)[][] {
  const R: (number | null)[][] = [];
  const go = (k: number, m: number, c: (number | null)[]) => {
    if (k === 4) { if (m === (1 << TEMPS) - 1) R.push(c); return; }
    go(k + 1, m, [...c, null]);
    for (let r = 0; r < TEMPS; r++) {
      const x = masque(colonnes(k, r));
      if (!(x & m)) go(k + 1, m | x, [...c, r]);
    }
  };
  go(0, masque(SOCLE), []);
  return R;
}

let cache: (number | null)[] | null = null;
const solution = () => (cache ??= solutions()[0]!);

export type Pas = { quoi: 'soulever' | 'reposer'; k: number } | { quoi: 'tourner'; k: number; vers: number };
/** « Laisser Bella faire » : la prochaine étape seulement, vers l'unique solution. */
export function prochain(e: Etat): Pas | null {
  const s = solution();
  for (let k = 0; k < 4; k++) if ((s[k] === null) !== e.souleves[k]) return { quoi: e.souleves[k] ? 'reposer' : 'soulever', k };
  for (let k = 0; k < 4; k++) if (s[k] !== null && e.rotations[k] !== s[k]) return { quoi: 'tourner', k, vers: s[k]! };
  return null;
}
export function appliquer(e: Etat, p: Pas): Etat {
  if (p.quoi === 'tourner') return { ...e, rotations: e.rotations.map((r, i) => (i === p.k ? p.vers : r)) };
  return { ...e, souleves: e.souleves.map((s, i) => (i === p.k ? p.quoi === 'soulever' : s)) };
}
/** Plus court chemin d'un cran à l'autre : +1 ou -1 répété. */
export const ecart = (de: number, vers: number) => { const d = mod(vers - de); return d > TEMPS / 2 ? d - TEMPS : d; };

/** Une note par temps : la mélodie n'existe qu'assemblée (MIDI). */
export const MELODIE = [62, 69, 66, 71, 69, 64, 66, 74, 73, 69, 71, 66, 67, 64, 69, 57] as const;
/** Basse, une par temps fort : ré, si mineur, fa dièse mineur, la. */
export const BASSE = [38, 35, 42, 45] as const;

export const INDICES = [
  'Regarde la ligne du bas : chaque temps veut une étoile, ni vide ni pâté.',
  'Compte les dents, puis compte les temps. Quelqu’un doit se taire, et il a quatre dents.',
  'Le soleil cogne le socle quoi qu’il fasse : soulève-le. Cale ensuite la vague : sa première dent vient juste après la deuxième dent du socle.',
] as const;
