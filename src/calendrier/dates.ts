/**
 * Un seul instant d'ouverture, où que soit l'appareil : minuit, heure de Paris.
 * Le décalage +01:00 est écrit en dur : la France est à l'heure d'hiver tout le mois.
 */
export const JOURS = [21, 22, 23, 24, 25] as const;
export type Jour = (typeof JOURS)[number];

export function ouverture(jour: Jour): number {
  return Date.parse(`2026-12-${jour}T00:00:00+01:00`);
}

export type EtatJour = 'verrouille' | 'bientot' | 'ouvert' | 'termine';

/**
 * - verrouille : la date n'est pas passée ;
 * - bientot    : la date est passée mais l'épisode n'est pas encore en ligne ;
 * - ouvert / termine : jouable, y compris longtemps après (le rattrapage est permanent).
 */
export function etatJour(jour: Jour, maintenant: number, publie: boolean, termine: boolean): EtatJour {
  if (maintenant < ouverture(jour)) return 'verrouille';
  if (!publie) return 'bientot';
  return termine ? 'termine' : 'ouvert';
}

export function compteARebours(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const j = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (j > 0) return `${j} j ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`;
  return m > 0 ? `${m} min` : `${s} s`;
}
