import { Group, type Intersection } from 'three';
import { compteARebours, JOURS, ouverture, type EtatJour, type Jour } from '../calendrier/dates';
import type { Sauvegarde } from '../etat/sauvegarde';
import type { Monde } from '../monde/monde';
import { elem, pause } from './commun/ui';
import { aUneConsigne, definirPliCourant, relireConsigne } from './commun/plaque';
import { chargerEpisode, estPublie } from './registre';
import type { Contexte, Episode, Gestes } from './types';

interface Options {
  monde: Monde;
  sauvegarde: Sauvegarde;
  etat(j: Jour): EtatJour;
  maintenant(): number;
}

const PREMIER = JOURS[0];
const FACE = (j: Jour) => j - PREMIER;

/**
 * Le chef d'orchestre des cinq plis : monte chaque épisode ouvert, fait fondre la glace quand vient
 * son tour, ouvre un pli au toucher (lampion, face, glace), relaie les gestes, propose « Reculer ».
 */
export async function diriger(o: Options): Promise<void> {
  const { monde: m, sauvegarde } = o;
  const episodes = new Map<Jour, Episode>(), gestes = new Map<Jour, Partial<Gestes>>(), images: ((dt: number, t: number) => void)[] = [];
  const prog = (j: Jour) => sauvegarde.progression(j);
  const fini = (j: Jour) => sauvegarde.partie.episodes[j]?.termine ?? false;
  const ouvert = (j: Jour) => o.etat(j) !== 'verrouille' && estPublie(j);
  const suivant = (j: Jour) => JOURS.find((x) => x === j + 1);
  const faces = new Map<Jour, Group>();
  /** Un spectacle est en cours (ouverture, fin de pli, final) : aucun toucher ne doit l'interrompre. */
  let verrou = false, verrouT = 0;
  /** Filet de sécurité : un verrou oublié se lève seul au bout de 2 min. */
  const verrouille = () => { if (verrou && performance.now() - verrouT > 120_000) verrou = false; return verrou; };
  let actif: Jour | null = null, tenu: Jour | null = null, entree = false;

  const bReculer = elem<HTMLButtonElement>('<button type="button" id="reculer" class="planchette" hidden aria-label="Reculer, revenir à la boîte">← Reculer</button>');
  const bEmploi = elem<HTMLButtonElement>('<button type="button" id="emploi" hidden aria-label="Relire le mode d’emploi"><span aria-hidden="true">?</span></button>');
  document.body.append(bReculer, bEmploi);
  /** Sur la colline, tant que le premier pli n'est pas fini, le « ? » relit le mode d'emploi du 21. */
  const surColline = () => actif === null && m.vue().hf > 0.5 && !fini(PREMIER) && aUneConsigne(PREMIER);
  bEmploi.addEventListener('click', () => {
    const j = actif ?? (surColline() ? PREMIER : null);
    if (j === null) return;
    m.sfx.start(); m.sfx.tick(); relireConsigne(j, m.calme);
  });
  m.crochets.image = (dt, t) => {
    const colline = surColline();
    bEmploi.hidden = !!document.getElementById('plaque') || !(colline || (actif !== null && !bReculer.hidden && aUneConsigne(actif)));
    bEmploi.classList.toggle('colline', colline);
    for (const f of images) f(dt, t);
  };
  const reculer = () => {
    if (actif === null || entree || verrouille()) return;
    const ep = episodes.get(actif)!;
    actif = null;
    definirPliCourant(0);
    bReculer.hidden = true;
    document.body.classList.remove('gros-plan');
    ep.sortir?.();
    m.sfx.knock();
    m.reculer();
  };
  bReculer.addEventListener('click', () => { m.sfx.start(); reculer(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') reculer(); });

  /** Fait fondre la glace d'un jour quand c'est son tour, avec ou sans spectacle. */
  const degeler = async (j: Jour, spectacle: boolean) => {
    if (j === 25 || !ouvert(j)) return;
    const p = prog(j);
    const face = faces.get(j);
    if (p.donnees.degele) { if (face) face.visible = true; return void (await m.degeler(FACE(j), true)); }
    // On attend que la plaque de fin du pli précédent soit refermée.
    while (spectacle && document.getElementById('plaque')) await pause(300);
    if (spectacle) await pause(600);
    if (face) face.visible = true;
    await m.degeler(FACE(j), !spectacle);
    p.donnees.degele = true;
    sauvegarde.ecrire();
    if (spectacle) m.say(`La glace du ${j} a fondu. Touche-la quand tu veux.`, 5);
  };

  const entrer = async (j: Jour) => {
    if (actif === j || entree) return;
    if (actif !== null) reculer();
    entree = true;
    actif = j;
    definirPliCourant(j);
    sauvegarde.partie.dernier = j;
    sauvegarde.ecrire();
    m.sfx.start();
    if (j !== 25) {
      await degeler(j, false);
      await m.approcher(FACE(j));
    }
    entree = false;
    bReculer.hidden = false;
    document.body.classList.add('gros-plan');
    await episodes.get(j)!.entrer?.();
  };

  /** doux : toucher indirect. On n'ouvre alors que le pli à jouer, jamais un pli fini ni verrouillé (pas de téléportation surprise). */
  const choisir = (j: Jour, doux = false): boolean => {
    if (verrouille() || j === PREMIER || m.vue().hf > 0.5 || m.vue().occupe || actif === j) return false;
    if (doux && (actif !== null || fini(j) || !episodes.has(j) || o.etat(j) === 'verrouille' || (j !== 25 && !fini((j - 1) as Jour)))) return false;
    if (o.etat(j) === 'verrouille') { m.say(`Encore gelé. La glace cédera le ${j}, dans ${compteARebours(ouverture(j) - o.maintenant())}.`, 3.6); return false; }
    if (!episodes.has(j)) { m.say('La glace fond. Reviens un peu plus tard.', 3.4); return false; }
    const avant = JOURS.find((x) => x === j - 1)!;
    if (j !== 25 && !fini(avant)) { m.say(`Un pli à la fois. Celui du ${avant} d’abord.`, 3.4); return false; }
    if (j === 25 && !fini(PREMIER)) { m.say('Déplie d’abord la neige. Le reste suivra.', 3.4); return false; }
    void entrer(j);
    return true;
  };

  // ── crochets du monde
  const decouper = (cle: string): [Jour, string] => {
    const i = cle.indexOf(':');
    return [Number(cle.slice(0, i)) as Jour, cle.slice(i + 1)];
  };
  m.crochets.choisirJour = (j, doux) => choisir(j as Jour, doux);
  m.crochets.toucher = (cle: string, h: Intersection) => {
    const [j, nom] = decouper(cle);
    if (actif === j) gestes.get(j)?.toucher?.(nom, h);
    else choisir(j, true);
  };
  m.crochets.saisir = (cle: string, h: Intersection) => {
    const [j, nom] = decouper(cle);
    if (actif !== j || !gestes.get(j)?.saisir?.(nom, h)) return false;
    tenu = j;
    return true;
  };
  m.crochets.glisser = (x, y) => { if (tenu !== null) gestes.get(tenu)?.glisser?.(x, y); };
  m.crochets.lacher = (x, y) => {
    const j = tenu;
    tenu = null;
    if (j !== null) gestes.get(j)?.lacher?.(x, y);
  };

  // ── montage des épisodes ouverts, dans l'ordre
  const ouverts = JOURS.filter(ouvert);
  const charges = await Promise.all(ouverts.map((j) => chargerEpisode(j)));
  for (const [i, j] of ouverts.entries()) {
    const ep = charges[i]!, p = prog(j);
    let face: Group;
    if (j === PREMIER) face = m.box.faces[0]!.group;
    else {
      face = new Group();
      face.name = `face:${j}`;
      if (j === 25) m.box.yaw.add(face);
      else { m.box.faces[FACE(j)]!.group.add(face); face.visible = false; }
    }
    faces.set(j, face);
    episodes.set(j, ep);
    const ctx: Contexte = {
      monde: m, jour: j, face, progression: p,
      sauver: () => sauvegarde.ecrire(),
      terminer: () => {
        p.termine = true;
        sauvegarde.ecrire();
        if (j !== PREMIER) m.allumer(FACE(j), m.bella.head.getWorldPosition(m.cam.position.clone()));
        const s = suivant(j);
        if (s && s !== 25 && fini(j)) void degeler(s, true);
        if (s === 25 && ouvert(25)) setTimeout(() => m.say('Le dernier lampion attend. Touche-le.', 5), 6000);
      },
      suivantOuvert: () => { const s = suivant(j); return !!s && ouvert(s); },
      chaque: (f) => void images.push(f),
      gestes: (g) => void gestes.set(j, g),
      reculer,
      peutReculer: (oui) => { verrou = !oui; verrouT = performance.now(); if (actif === j) bReculer.hidden = !oui; },
    };
    await ep.monter(ctx);
    if (j !== PREMIER && p.termine) m.allumer(FACE(j));
  }

  // ── la glace des plis dont c'est le tour fond ; on rouvre le dernier pli en cours
  if (!fini(PREMIER)) return;
  for (const j of ouverts) if (j !== PREMIER && j !== 25 && fini((j - 1) as Jour)) void degeler(j, !prog(j).donnees.degele);
  const d = sauvegarde.partie.dernier;
  if (d && d !== PREMIER && episodes.has(d) && !fini(d) && (d === 25 || fini((d - 1) as Jour))) {
    await pause(1400);
    choisir(d);
  } else {
    const aFaire = ouverts.find((j) => j !== PREMIER && !fini(j));
    if (aFaire) setTimeout(() => m.say(aFaire === 25 ? 'Le dernier lampion attend. Touche-le.' : `Le pli du ${aFaire} attend. Touche sa face, ou son lampion.`, 5), 2200);
  }
}
