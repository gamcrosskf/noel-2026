import './monde/style.css';
import { compteARebours, etatJour, JOURS, ouverture, type Jour } from './calendrier/dates';
import { creerHorloge, type Horloge } from './calendrier/horloge';
import { estPublie } from './episodes/registre';
import { Sauvegarde } from './etat/sauvegarde';

const BASE = import.meta.env.BASE_URL;
/** La date de test n'existe pas dans le site publié : la branche disparaît à la compilation. */
const dateTest =
  import.meta.env.MODE === 'production'
    ? null
    : (new URLSearchParams(location.search).get('date') ?? (import.meta.env.MODE === 'essai' ? '2026-12-26T12:00:00+01:00' : null));

/** Onglet resté ouvert depuis la veille : on recharge une fois pour obtenir l'épisode du jour. */
function rechargerSiPerime(version: string | null): boolean {
  if (import.meta.env.DEV || !version || version === __VERSION__) return false;
  if (sessionStorage.getItem('noel-2026:recharge') === version) return false;
  sessionStorage.setItem('noel-2026:recharge', version);
  location.reload();
  return true;
}
function secours(texte: string): void {
  const p = document.getElementById('secours')!;
  p.textContent = texte;
  p.hidden = false;
  document.body.classList.add('pret', 'perdu');
}
function webgl2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function demarrer(): Promise<void> {
  const sauvegarde = new Sauvegarde();
  if (import.meta.env.MODE === 'essai') (await import('./essai')).barreEssai(sauvegarde);
  performance.mark('noel-debut');
  let horloge: Horloge = await creerHorloge(`${BASE}etat.json`, dateTest);
  performance.mark('noel-horloge');
  if (rechargerSiPerime(horloge.versionEnLigne)) return;
  const etat = (j: Jour) => etatJour(j, horloge.maintenant(), estPublie(j), sauvegarde.partie.episodes[j]?.termine ?? false);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    horloge = await creerHorloge(`${BASE}etat.json`, dateTest);
    rechargerSiPerime(horloge.versionEnLigne);
  });
  const premier = JOURS[0];
  if (etat(premier) === 'verrouille') return secours(`La nuit arrive, encore pliée. Reviens dans ${compteARebours(ouverture(premier) - horloge.maintenant())}.`);
  if (!webgl2()) return secours('Ton navigateur n’affiche pas la 3D. Essaie un navigateur à jour, ou active l’accélération matérielle.');

  // Un fichier de l'ancienne version a disparu après une mise en ligne : on recharge une fois.
  addEventListener('vite:preloadError', (e) => {
    if (sessionStorage.getItem('noel-2026:perdu')) return;
    sessionStorage.setItem('noel-2026:perdu', '1');
    e.preventDefault();
    location.reload();
  });
  const progression = sauvegarde.progression(premier);
  const [{ creerMonde }, { diriger }] = await Promise.all([import('./monde/monde'), import('./episodes/directeur')]);
  performance.mark('noel-modules');
  const monde = await creerMonde({ revele: progression.termine || progression.etape >= 2, ouvert: progression.termine });
  performance.mark('noel-monde');
  await diriger({ monde, sauvegarde, etat, maintenant: () => horloge.maintenant() });
  sessionStorage.removeItem('noel-2026:perdu');
  performance.mark('noel-pret');
}

demarrer().catch((e) => {
  console.error(e);
  secours('La nuit est coincée. Recharge la page pour réessayer.');
});
