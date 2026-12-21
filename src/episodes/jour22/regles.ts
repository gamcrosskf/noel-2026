/** Règles du pli 2, sans image ni son : tout se teste ici. Les niveaux sont stockés ×16, en entiers. */

/** Ballons, dans l'ordre des niveaux sauvegardés. */
export const BALLONS = ['A', 'B', 'C', 'D', 'T'] as const;
export const NOMS_BALLONS = ['la poire', 'la noisette', 'la cloche', 'la flamme', 'la tasse'] as const;
export const A = 0, B = 1, C = 2, D = 3, T = 4;
export const UNITE = 16;
/** 6 / 2 / 4 / 8 / 0 graduations. */
export const DEPART16: readonly number[] = [6, 2, 4, 8, 0].map((n) => n * UNITE);
export const BRAISES = 4;
export const CLOCHE4 = 4 * UNITE;
export const CIBLE = 5 * UNITE;
/** Volants 1 à 6, de gauche à droite (indices 0 à 5) : les deux ballons reliés, ou rien. */
export const VOLANTS: readonly (readonly [number, number] | null)[] = [[B, D], [A, T], null, [B, C], [C, T], [A, D]];
/** La seule suite gagnante en quatre coups : C–T, A–T, A–D, A–T. */
export const SOLUTION: readonly number[] = [4, 1, 5, 1];

export interface Etat {
  niveaux16: number[];
  braises: number;
  clochette4: boolean;
}
export type Effet = 'coule' | 'pfff' | 'vapeur' | 'froid' | 'fini';

export const depart = (clochette4 = false): Etat => ({ niveaux16: [...DEPART16], braises: BRAISES, clochette4 });
export const gagne = (e: Etat): boolean => e.niveaux16[T]! >= CIBLE;

/**
 * Tourne un volant. Renvoie le nouvel état (jamais le même objet) et ce qui s'est passé :
 * - vapeur : volant relié à rien, rien ne coûte ;
 * - pfff : niveaux déjà égaux, aucune braise ;
 * - froid : plus de braise, la vanne ne s'ouvre pas ;
 * - fini : le pli est déjà gagné, plus rien ne bouge ;
 * - coule : les deux ballons s'égalisent à leur moyenne, une braise s'éteint.
 */
export function tourner(e: Etat, v: number): { etat: Etat; effet: Effet } {
  const copie: Etat = { niveaux16: [...e.niveaux16], braises: e.braises, clochette4: e.clochette4 };
  const lien = VOLANTS[v];
  if (gagne(e)) return { etat: copie, effet: 'fini' };
  if (!lien) return { etat: copie, effet: 'vapeur' };
  const [a, b] = lien, n = copie.niveaux16;
  if (n[a] === n[b]) return { etat: copie, effet: 'pfff' };
  if (copie.braises <= 0) return { etat: copie, effet: 'froid' };
  // Quatre moyennes au plus depuis le départ : la somme reste paire, la division est exacte.
  const m = Math.floor((n[a]! + n[b]!) / 2);
  n[a] = n[b] = m;
  copie.braises--;
  if (n[T]! >= CLOCHE4) copie.clochette4 = true;
  return { etat: copie, effet: 'coule' };
}

/** La chaîne : tout revient au départ, gratuitement. La première clochette reste acquise. */
export const tirerChaine = (e: Etat): Etat => depart(e.clochette4);

/** Plus de braise et pas gagné : la chaîne clignote. */
export const bloque = (e: Etat): boolean => !gagne(e) && e.braises <= 0;

/** États successifs de la solution, du départ à la victoire. */
export const ETAPES_SOLUTION: readonly Etat[] = SOLUTION.reduce<Etat[]>((acc, v) => [...acc, tourner(acc.at(-1)!, v).etat], [depart()]);

/**
 * « Laisser Bella faire » : la prochaine étape seulement. Sur le chemin de la solution, le volant
 * suivant ; sinon, la chaîne.
 */
export function prochain(e: Etat): { volant: number } | { chaine: true } {
  for (let k = 0; k < SOLUTION.length; k++) {
    const s = ETAPES_SOLUTION[k]!;
    if (e.braises === s.braises && e.niveaux16.every((x, i) => x === s.niveaux16[i])) return { volant: SOLUTION[k]! };
  }
  return { chaine: true };
}

/** Relit une sauvegarde douteuse : tout état incohérent repart du départ, la clochette acquise est gardée. */
export function etatValide(d: Record<string, unknown>): Etat {
  const cloche = d.clochette4 === true;
  const n = d.niveaux16, b = d.braises;
  const somme = DEPART16.reduce((s, x) => s + x, 0);
  if (
    !Array.isArray(n) || n.length !== 5 || !n.every((x) => Number.isInteger(x) && x >= 0 && x <= 8 * UNITE) ||
    n.reduce((s: number, x: number) => s + x, 0) !== somme || !Number.isInteger(b) || (b as number) < 0 || (b as number) > BRAISES
  ) return depart(cloche);
  return { niveaux16: [...(n as number[])], braises: b as number, clochette4: cloche || (n as number[])[T]! >= CLOCHE4 };
}

export const INDICES = [
  'Retourne le panneau : les tuyaux disent qui parle à qui.',
  'Deux ballons reliés se mettent d’accord au milieu. Un ballon peu rempli aide au début, plus du tout à la fin.',
  'La cloche d’abord, puis la poire. Ensuite, la poire a besoin de reprendre des forces auprès de la flamme.',
] as const;
