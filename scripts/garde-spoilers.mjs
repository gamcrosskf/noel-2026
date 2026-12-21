/**
 * Empêche de publier les notes privées (solutions, prototypes). Lancé par le crochet git avant
 * chaque envoi, puis à nouveau par GitHub Actions. Les épisodes à venir peuvent être en ligne :
 * le site ne les ouvre qu'à leur date.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function fuites(chemins) {
  const f = new Set();
  for (const c of chemins) {
    if (/(^|\/)prive\//.test(c)) f.add(`${c} : le dossier prive/ ne doit jamais être publié`);
  }
  return [...f];
}

const git = (...a) => {
  try {
    return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  } catch {
    return [];
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const suivis = git('ls-files');
  // Un fichier ajouté puis supprimé resterait lisible dans l'historique : on regarde aussi les commits non envoyés.
  const passes = git('log', '--format=', '--name-only', 'HEAD', '--not', '--remotes');
  const alertes = fuites([...suivis, ...passes]);
  if (alertes.length) {
    console.error(`ENVOI BLOQUÉ :\n- ${alertes.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Garde : rien à signaler (${suivis.length} fichiers suivis).`);
}
