import './commun.css';
import type { Monde } from '@/monde/monde';

export const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const elem = <T extends HTMLElement = HTMLElement>(html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as T;
};

export const PATTE =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="43" rx="14" ry="11"/><ellipse cx="12" cy="27" rx="5.5" ry="7.5"/><ellipse cx="25" cy="15" rx="5.5" ry="7.5"/><ellipse cx="39" cy="15" rx="5.5" ry="7.5"/><ellipse cx="52" cy="27" rx="5.5" ry="7.5"/></svg>';

export interface OptionsAides {
  monde: Monde;
  /** Trois indices : où regarder, quel raisonnement, presque la réponse. */
  textes: readonly [string, string, string];
  /** Nombre d'indices déjà vus (sauvegardé par l'épisode). */
  vus: number;
  surVu(vus: number): void;
  /** Joue la prochaine étape seulement. Absent : pas de bouton « Laisser Bella faire ». */
  laisserFaire?(): void | Promise<void>;
}

const NIVEAUX = ['Où regarder', 'Comment raisonner', 'Presque la réponse'] as const;
/** Délai entre deux indices, puis avant la solution : on ne se gâche pas la surprise d’un clic de trop. */
const ATTENTE = [0, 30, 30] as const, ATTENTE_SOLUTION = 60;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.ceil(s % 60) === 60 ? 0 : Math.ceil(s % 60)).padStart(2, '0')}`;

/**
 * Carnet d’indices commun aux plis. La patte ouvre un carnet à trois niveaux, chacun lu sur demande
 * (le suivant se débloque 30 s après le précédent) ; la solution (« Bella joue le prochain coup »)
 * demande une confirmation. Après 4 min sans progrès, la patte tapote une fois.
 * Appeler `progres()` à chaque avancée du joueur, `image(dt)` à chaque image, `retirer()` à la fin du pli.
 */
export function aides(o: OptionsAides) {
  const m = o.monde;
  let vus = Math.min(3, o.vus), calme = 0, attente = 999, visible = false, ouvert = false, confirmer = false;
  const b = elem<HTMLButtonElement>(`<button type="button" id="indice" aria-label="Ouvrir le carnet d’indices" aria-expanded="false">${PATTE}</button>`);
  const carnet = elem(`<div id="carnet" role="dialog" aria-label="Carnet d’indices" hidden>
    <button type="button" class="fermer" aria-label="Fermer le carnet">×</button>
    <h3>Carnet de Bella</h3>
    <ol>${NIVEAUX.map((n, i) => `<li data-n="${i}"><span class="titre">${i + 1}. ${n}</span><button type="button" class="lire">Lire</button><p></p></li>`).join('')}</ol>
    <div class="solution"><span class="titre">Solution : Bella joue le prochain coup</span><button type="button" id="aide">Laisser Bella faire</button></div>
  </div>`);
  // Le carnet n'est dans la page que pendant que son pli est ouvert : un seul #indice à la fois.
  const lignes = [...carnet.querySelectorAll('li')];
  const bAide = carnet.querySelector<HTMLButtonElement>('#aide')!, sol = carnet.querySelector<HTMLElement>('.solution')!;
  if (!o.laisserFaire) sol.remove();
  const rendre = () => {
    lignes.forEach((li, i) => {
      const bt = li.querySelector('button')!, txt = li.querySelector('p')!;
      const lu = i < vus, reste = i === vus ? Math.max(0, ATTENTE[i]! - attente) : 0;
      li.classList.toggle('lu', lu);
      txt.textContent = lu ? o.textes[i]! : '';
      bt.hidden = lu;
      bt.disabled = i > vus || reste > 0;
      bt.textContent = i > vus ? 'Plus tard' : reste > 0 ? `Dans ${mmss(reste)}` : 'Lire';
    });
    const reste = Math.max(0, ATTENTE_SOLUTION - attente);
    bAide.disabled = vus < 3 || reste > 0;
    bAide.textContent = vus < 3 ? 'Après les trois indices' : reste > 0 ? `Dans ${mmss(reste)}` : confirmer ? 'Sûr ? Oui, montre' : 'Laisser Bella faire';
    sol.classList.toggle('confirmer', confirmer);
  };
  const basculer = (oui = !ouvert) => {
    ouvert = oui;
    confirmer = false;
    carnet.hidden = !oui;
    b.setAttribute('aria-expanded', String(oui));
    if (oui) rendre();
  };
  b.addEventListener('click', () => {
    m.sfx.start();
    m.sfx.mrr();
    calme = 0;
    b.classList.remove('toc');
    basculer();
  });
  carnet.querySelector('.fermer')!.addEventListener('click', () => basculer(false));
  carnet.addEventListener('click', (e) => {
    const bt = (e.target as HTMLElement).closest('.lire') as HTMLButtonElement | null;
    if (!bt || bt.disabled) return;
    const i = Number(bt.closest('li')!.dataset.n);
    if (i !== vus) return;
    m.sfx.tick();
    vus++;
    attente = 0;
    o.surVu(vus);
    m.say(o.textes[i]!, i >= 2 ? 11 : 8);
    rendre();
  });
  bAide.addEventListener('click', async () => {
    if (!o.laisserFaire || bAide.disabled) return;
    if (!confirmer) { confirmer = true; m.sfx.tick(); return rendre(); }
    basculer(false);
    m.sfx.mrr();
    attente = ATTENTE_SOLUTION - 8; // le coup suivant peut suivre de près
    await o.laisserFaire();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouvert) basculer(false); });
  return {
    montrer(oui: boolean) {
      visible = oui;
      if (!oui) basculer(false);
      if (oui) document.body.append(b, carnet);
      else { b.remove(); carnet.remove(); }
    },
    progres() { calme = 0; },
    image(dt: number) {
      const avant = Math.floor(attente);
      attente += dt;
      if (ouvert && Math.floor(attente) !== avant) rendre();
      if (!visible) return;
      if ((calme += dt) > 240) {
        calme = 0;
        b.classList.add('toc');
        m.sfx.tick();
      }
    },
    retirer() { b.remove(); carnet.remove(); },
  };
}
