/** Règles du pli 1, sans image ni son : tout se teste ici. */
export const LIEUX = ['chalet', 'disquaire', 'jardin', 'pizzeria', 'photographe', 'cafe'] as const;
export const NOMS = ['le chalet', 'le disquaire', 'le jardin', 'la pizzeria', 'le photographe', 'le café'] as const;
export const TAILLE = 5;
const ORDRE = [2, 3, 1, 5, 4];

/** Une preuve : deux lieux dont l'ordre se lit à un croisement (position en unités du plan, z vers le joueur). */
export const PREUVES: { avant: number; apres: number; x: number; z: number }[] = [
  { avant: 2, apres: 3, x: 18, z: 32 },
  { avant: 2, apres: 1, x: 37, z: 33 },
  { avant: 3, apres: 1, x: 8, z: 50 },
  { avant: 1, apres: 5, x: 0, z: -34 },
  { avant: 5, apres: 4, x: -36, z: 4 },
];
export const CHALET = { x: 0, z: -78 };

export function suiteValide(x: unknown): number[] {
  if (!Array.isArray(x)) return [];
  const s = x.filter((k): k is number => Number.isInteger(k) && k >= 0 && k < LIEUX.length);
  return [...new Set(s)].slice(0, TAILLE);
}
/** Renvoie la même suite si le lieu est refusé. */
export const presser = (suite: number[], k: number): number[] => (suite.length >= TAILLE || suite.includes(k) ? suite : [...suite, k]);
export const annuler = (suite: number[]): number[] => suite.slice(0, -1);
export const gagne = (suite: number[]): boolean => suite.length === TAILLE && suite.every((k, i) => k === ORDRE[i]);
/** Aide « Laisser Bella faire » : garde le début juste et donne le lieu suivant. */
export function prochain(suite: number[]): { garder: number; lieu: number } {
  let garder = 0;
  while (garder < suite.length && suite[garder] === ORDRE[garder]) garder++;
  return { garder, lieu: ORDRE[Math.min(garder, TAILLE - 1)]! };
}
/** Où Bella regarde après plusieurs échecs : la première preuve que la suite contredit. */
export function contredite(suite: number[]): { x: number; z: number } | null {
  for (const p of PREUVES) {
    const a = suite.indexOf(p.avant), b = suite.indexOf(p.apres);
    if (a >= 0 && b >= 0 && a > b) return { x: p.x, z: p.z };
  }
  return suite.includes(0) ? CHALET : null;
}
export const INDICES = [
  'La neige se souvient de tout. Approche-toi là où deux traces se croisent.',
  'Une trace qui passe par-dessus est venue après. Commence par les skis : qui est passé avant, qui est passé après ?',
  'Jardin puis pizzeria avant les skis. Le disquaire entre les skis et la neige tombée du toit. Le café ensuite. Je ne suis jamais allée au chalet.',
] as const;
