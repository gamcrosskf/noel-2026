import { elem } from '../commun/ui';
import { svgIcone, svgResultat, ETOILE, ORDRE_ICONES } from './icones';
import { COULEURS } from './platine';
import { compte, DENTS, LIBELLES, mod, SOCLE, TEMPS, type Etat } from './regles';

export interface OptionsPapier {
  /** Le doigt se pose sur une ligne. */
  saisir(k: number): void;
  /** Décalage continu, en colonnes, depuis le début du glissé. */
  glisser(k: number, d: number): void;
  lacher(k: number): void;
  basculer(k: number): void;
  tourner(k: number, pas: number): void;
  /** Le socle est riveté. */
  refus(): void;
}

const bande = (dents: readonly number[]) =>
  Array.from({ length: 48 }, (_, j) => `<i class="case">${dents.includes(j % 16) ? `<b class="dent" style="--r:${((j % 16) * 37) % 23 - 11}deg"></b>` : ''}</i>`).join('');

/** Le rouleau de papier : une ligne par disque, une ligne de résultat, l'étiquette modèle. */
export function creerPapier(o: OptionsPapier) {
  const lignes = ORDRE_ICONES.map((ic, k) => `
    <div class="ligne disque" data-k="${k}" style="--c:${COULEURS[k]}">
      <button type="button" class="poignee" aria-pressed="false" aria-label="Soulever ${LIBELLES[k]}">${svgIcone(ic)}</button>
      <div class="piste" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="15" aria-label="${LIBELLES[k][0]!.toUpperCase() + LIBELLES[k].slice(1)} : glisser, ou flèches gauche et droite"><div class="bande">${bande(DENTS[k]!)}</div></div>
    </div>`).join('');
  const el = elem(`
    <div id="p3" role="group" aria-label="Le rouleau de la platine">
      <div class="fente"></div>
      <div class="feuille"><div class="grille">
        <div class="ligne socle"><span class="rivet" aria-hidden="true">${svgIcone('rivet')}</span><div class="piste" aria-label="Le socle, riveté"><div class="bande">${bande(SOCLE)}</div></div></div>
        ${lignes}
        <div class="ligne resultat"><span class="encrier" aria-hidden="true">=</span><div class="resultats" role="img"></div></div>
        <div class="ligne modele"><span class="encrier" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="${ETOILE}"/></svg></span><div class="etoiles" aria-label="Modèle : seize étoiles">${`<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${ETOILE}"/></svg>`.repeat(16)}</div></div>
        <div class="voie"><div class="curseur"></div></div>
      </div></div>
    </div>`);
  document.body.append(el);
  const rangs = [...el.querySelectorAll<HTMLElement>('.ligne.disque')];
  const bandes = rangs.map((r) => r.querySelector<HTMLElement>('.bande')!);
  const pistes = rangs.map((r) => r.querySelector<HTMLElement>('.piste')!);
  const poignees = rangs.map((r) => r.querySelector<HTMLButtonElement>('.poignee')!);
  const socle = el.querySelector<HTMLElement>('.socle .piste')!;
  const resultats = el.querySelector<HTMLElement>('.resultats')!;
  const curseur = el.querySelector<HTMLElement>('.curseur')!;
  const cases = Array.from({ length: TEMPS }, () => { const c = document.createElement('span'); resultats.append(c); return c; });
  const vus = Array<number>(TEMPS).fill(-1);
  let bloque = false;

  // ── glisser une ligne au doigt : elle boucle
  pistes.forEach((p, k) => {
    let id = -1, x0 = 0, larg = 1;
    p.addEventListener('pointerdown', (e) => {
      if (bloque || id >= 0) return;
      id = e.pointerId;
      x0 = e.clientX;
      larg = p.getBoundingClientRect().width / TEMPS;
      p.setPointerCapture(e.pointerId);
      rangs[k]!.animate([{ transform: 'scale(1,.9)' }, { transform: 'scale(1,1.05)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      o.saisir(k);
    });
    p.addEventListener('pointermove', (e) => { if (e.pointerId === id) o.glisser(k, (e.clientX - x0) / larg); });
    const fin = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; o.lacher(k); };
    p.addEventListener('pointerup', fin);
    p.addEventListener('pointercancel', fin);
    p.addEventListener('keydown', (e) => {
      if (bloque) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); o.tourner(k, e.key === 'ArrowLeft' ? -1 : 1); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.basculer(k); }
    });
  });
  poignees.forEach((b, k) => b.addEventListener('click', () => { if (!bloque) o.basculer(k); }));
  socle.addEventListener('pointerdown', () => {
    if (bloque) return;
    socle.parentElement!.animate([{ transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 300 });
    o.refus();
  });

  const tressaute = () => el.querySelector('.feuille')!.animate([{ transform: 'none' }, { transform: 'translate(2px,-5px) rotate(-.6deg)' }, { transform: 'translate(-2px,2px)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });

  return {
    el,
    montrer(oui: boolean) {
      el.classList.toggle('la', oui);
      document.body.classList.toggle('p3-papier', oui);
      if (oui) requestAnimationFrame(() => document.body.style.setProperty('--p3-h', `${el.offsetHeight}px`));
    },
    /** Décalage visuel des lignes (en colonnes, flottant), suivi chaque image. */
    decaler(k: number, s: number) {
      const u = ((s % TEMPS) + TEMPS) % TEMPS;
      bandes[k]!.style.transform = `translateX(${((u - TEMPS) / 48) * 100}%)`;
    },
    /** Met à jour les lignes soulevées et la ligne de résultat ; renvoie true si un nouveau choc est apparu. */
    afficher(e: Etat): boolean {
      e.souleves.forEach((s, k) => {
        rangs[k]!.classList.toggle('souleve', s);
        poignees[k]!.setAttribute('aria-pressed', String(s));
        poignees[k]!.setAttribute('aria-label', `${s ? 'Reposer' : 'Soulever'} ${LIBELLES[k]}`);
        pistes[k]!.setAttribute('aria-valuenow', String(e.rotations[k]));
        pistes[k]!.setAttribute('aria-valuetext', `cran ${e.rotations[k]}${s ? ', soulevé' : ''}`);
      });
      const c = compte(e);
      let choc = false;
      c.forEach((n, i) => {
        const v = Math.min(n, 4);
        if (v === vus[i]) return;
        if (v > 1 && (vus[i]! < 2 || v > vus[i]!)) choc = true;
        vus[i] = v;
        cases[i]!.innerHTML = svgResultat(n);
        cases[i]!.firstElementChild?.animate([{ transform: 'scale(.4) rotate(-20deg)' }, { transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
      });
      resultats.setAttribute('aria-label', `Résultat : ${c.filter((n) => n === 1).length} étoiles, ${c.filter((n) => n === 0).length} vides, ${c.filter((n) => n > 1).length} pâtés`);
      if (choc) tressaute();
      return choc;
    },
    curseur(u: number | null) {
      curseur.hidden = u === null;
      if (u !== null) curseur.style.setProperty('--u', u.toFixed(3));
    },
    /** Le curseur passe sur un temps : ce qui joue sautille. */
    joue(col: number, e: Etat) {
      const saut = (x: Element | null | undefined) => x?.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-4px) scale(1.25)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
      for (let k = 0; k < 4; k++) {
        if (e.souleves[k]) continue;
        const i = mod(col - e.rotations[k]!);
        if (!DENTS[k]!.includes(i)) continue;
        for (const j of [i, i + 16, i + 32]) saut(bandes[k]!.children[j]?.firstElementChild);
      }
      if ((SOCLE as readonly number[]).includes(col)) for (const j of [col, col + 16, col + 32]) saut(socle.firstElementChild!.children[j]?.firstElementChild);
      saut(cases[col]!.firstElementChild);
    },
    tressaute,
    /** Les seize étoiles s'allument en vague. */
    gagner() {
      bloque = true;
      el.classList.add('fini');
      cases.forEach((c, i) => c.firstElementChild?.animate([{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.5) rotate(25deg)' }, { transform: 'none' }], { duration: 520, delay: i * 45, easing: 'cubic-bezier(.2,1.6,.4,1)' }));
    },
    bloquer(oui: boolean) { bloque = oui; },
    focus(k: number) { pistes[k]?.focus(); },
    retirer() { el.remove(); document.body.classList.remove('p3-papier'); },
  };
}
export type Papier = ReturnType<typeof creerPapier>;
