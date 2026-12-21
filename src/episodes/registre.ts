import type { Jour } from '../calendrier/dates';
import type { Episode } from './types';

/**
 * Poser un dossier « jourNN » suffit à publier l'épisode : Vite en fait un fichier
 * séparé, chargé seulement à l'ouverture du jour. Aucun autre fichier à modifier.
 */
const modules = import.meta.glob<{ default: () => Episode }>('./jour*/index.ts');

/** En développement seulement : les épisodes à venir se jouent depuis prive/episodes/, hors de git. */
if (import.meta.env.DEV) {
  const prives = import.meta.glob<{ default: () => Episode }>('/prive/episodes/jour*/index.ts');
  for (const [chemin, charger] of Object.entries(prives)) modules[chemin.replace('/prive/episodes', '.')] ??= charger;
}

export function estPublie(jour: Jour): boolean {
  return `./jour${jour}/index.ts` in modules;
}

export async function chargerEpisode(jour: Jour): Promise<Episode> {
  const charger = modules[`./jour${jour}/index.ts`];
  if (!charger) throw new Error(`Épisode ${jour} non publié`);
  return (await charger()).default();
}
