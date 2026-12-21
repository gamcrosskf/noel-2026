import { JOURS, type Jour } from './calendrier/dates';
import type { Sauvegarde } from './etat/sauvegarde';

/** Mode essai (npm run essai) : barre de test. Ce fichier est absent du site publié. */
export function barreEssai(sauvegarde: Sauvegarde): void {
  const barre = document.createElement('div');
  barre.id = 'essai';
  barre.style.cssText =
    'position:fixed;top:max(8px,env(safe-area-inset-top));left:8px;z-index:9;display:flex;gap:6px;align-items:center;font-size:.8rem;background:#000a;padding:6px 8px;border-radius:12px';
  const choix = document.createElement('select');
  choix.setAttribute('aria-label', 'Jour à recommencer');
  for (const j of JOURS) choix.add(new Option(`Jour ${j}`, String(j)));
  choix.add(new Option('Tout', 'tout'));
  choix.value = String(sauvegarde.partie.dernier ?? JOURS[0]);
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.textContent = 'Recommencer';
  for (const e of [choix, bouton]) e.style.cssText = 'font:inherit;min-height:36px;border-radius:8px';
  bouton.addEventListener('click', () => {
    if (choix.value === 'tout') sauvegarde.partie.episodes = {};
    else delete sauvegarde.partie.episodes[Number(choix.value) as Jour];
    sauvegarde.partie.dernier = choix.value === 'tout' ? null : (Number(choix.value) as Jour);
    sauvegarde.ecrire();
    location.reload();
  });
  barre.append('ESSAI', choix, bouton);
  document.body.append(barre);
}
