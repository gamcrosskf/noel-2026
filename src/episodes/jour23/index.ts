import '../commun/commun.css';
import './jour23.css';
import gsap from 'gsap';
import { Matrix4, Mesh, Quaternion, Vector3, type Intersection, type Object3D } from 'three';
import type { Contexte, Episode } from '@/episodes/types';
import { lidTop } from '@/monde/box';
import { tint } from '@/monde/geo';
import { mat } from '@/monde/material';
import { geometriePiece } from '@/monde/pieces';
import { finirPli, ranger, type Rangement } from '../commun/fin';
import { plaque } from '../commun/plaque';
import { aides, elem, pause } from '../commun/ui';
import { construireChats, perchoir } from './chats';
import { creerPapier } from './papier';
import { angle, BRAS, construirePlatine, EP, hauteur, hauteurEmpile, S, SOULEVE } from './platine';
import {
  appliquer, basculer as basculerEtat, compte, DENTS, ecart, etatValide, gagne, INDICES, joueurs, mod, prochain, SOCLE, TEMPS, type Etat,
} from './regles';
import { creerSon } from './son';
import { enregistrerConsigne } from '../commun/plaque';

/** Mode d’emploi du pli, relisible à tout moment (bouton « ? »). */
const CONSIGNE = ['La musique dort en morceaux, sur cinq disques.', 'Fais jouer chaque temps une fois, une seule. L’étiquette montre la ligne parfaite.'] as const;
enregistrerConsigne(23, 'Pli 3', CONSIGNE);

type Phase = 'ferme' | 'jeu' | 'bras' | 'spectacle' | 'fini';
const TOUR = 2.4; // durée d'un tour du lecteur, en secondes
const NICHE = { position: new Vector3(0.6, 0.115, 0.05), echelle: 0.0042 };
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const SUCRE = ['#fff6ec', '#ffe1ea', '#ffffff', '#ffd9a0'];

export default function creer(): Episode {
  let ep: ReturnType<typeof monter> | null = null;
  return {
    monter(ctx) { ep = monter(ctx); },
    entrer() { return ep?.entrer(); },
    sortir() { ep?.sortir(); },
  };
}

/** La pièce en trop : le volume commun du disque, repeint aux couleurs du soleil qu'il était. */
function fabriquerPiece(): Mesh {
  const g = tint(geometriePiece('disque').clone(), (v, _n, c) => {
    const r = Math.hypot(v.x, v.y - 39);
    c.set('#e9893a');
    if (r < 12) c.set('#ffc152');
    else if (r > 29) c.set('#c9652a');
    else if (Math.abs(r - 21) < 1.6) c.set('#fff0de');
  });
  const piece = new Mesh(g, mat({ kind: 'gouache', rough: 0.45 }));
  piece.name = 'piece:disque';
  piece.castShadow = piece.receiveShadow = true;
  return piece;
}

function monter(ctx: Contexte) {
  const { monde: m, progression: p, face } = ctx;
  const d = p.donnees;
  let etat: Etat = etatValide(d.rotations, d.souleves);
  let indicesVus = Math.min(3, Number(d.indicesVus) || 0);
  let phase: Phase = p.termine ? 'fini' : p.etape >= 2 ? 'bras' : p.etape >= 1 ? 'jeu' : 'ferme';
  let actif = false, occupe = false, dernierSouffle = 0, depuisBras = 0, chocsDits = 0;
  const pf = construirePlatine(face);
  const son = creerSon(m);
  const sauver = () => {
    Object.assign(d, { rotations: [...etat.rotations], souleves: [...etat.souleves], indicesVus });
    ctx.sauver();
  };

  // ── état visuel : ressorts des disques, levée, pile, dents
  const vis = [...etat.rotations], vv = [0, 0, 0, 0], cib = [...etat.rotations];
  const lev = etat.souleves.map((s) => (s ? 1 : 0)), lv = [0, 0, 0, 0];
  const pile = { k: [0, 0, 0, 0], soleil: 0 };
  let tourne = 0, vTourne = 0, musique = false, lecteurU = 0, dernierTemps = -1;
  const dents = [
    ...pf.socle.dents.map((t, i) => ({ t, k: -1, i: SOCLE[i]!, b: 0, v: 0 })),
    ...pf.disques.flatMap((dq, k) => dq.dents.map((t, i) => ({ t, k, i: DENTS[k]![i]!, b: 0, v: 0 }))),
  ];
  const colonne = (x: { k: number; i: number }) => (x.k < 0 ? x.i : mod(x.i + etat.rotations[x.k]!));
  const joue = (x: { k: number }) => x.k < 0 || !etat.souleves[x.k];

  const poserFin = () => {
    pf.abattant.rotation.x = Math.PI / 2;
    pf.plateau.visible = pf.niche.visible = true;
    pile.k = [1, 1, 1, 1];
    pf.disques[3]!.g.visible = false;
    pf.bras.rotation.y = BRAS.jeu;
    pf.levee.rotation.x = 0.05;
    pf.volet.position.x = -0.4;
    pf.lecteur.visible = false;
    for (const l of pf.leviers) l.rotation.x = -0.5;
    ranger(fabriquerPiece(), niche());
  };
  const niche = (): Rangement => ({ parent: face, position: NICHE.position.clone(), echelle: NICHE.echelle, rotationY: 0 });

  if (phase === 'ferme') {
    pf.plateau.visible = false;
    pf.niche.visible = false;
  } else if (phase === 'fini') poserFin();
  else {
    pf.abattant.rotation.x = Math.PI / 2;
    if (phase === 'bras') {
      etat = { rotations: [4, 8, 5, etat.rotations[3]!], souleves: [false, false, false, true] };
      pile.k = [1, 1, 1, 0];
      pile.soleil = 1;
      lev[3] = 1;
      pf.lecteur.visible = false;
    }
  }
  for (let k = 0; k < 4; k++) { vis[k] = cib[k] = etat.rotations[k]!; lev[k] = etat.souleves[k] ? 1 : 0; pf.leviers[k]!.rotation.x = etat.souleves[k] ? -0.55 : 0; }
  m.rafraichir();

  // ── interface (créée à la première entrée)
  let papier: ReturnType<typeof creerPapier> | null = null;
  let aide: ReturnType<typeof aides> | null = null;
  let clavier: HTMLElement | null = null;
  const bouton = (n: string) => clavier?.querySelector<HTMLButtonElement>(`[data-b="${n}"]`);
  const interface_ = () => {
    if (papier) return;
    papier = creerPapier({
      saisir: (k) => { if (!bloque()) { saisirDisque(k, 'papier'); } },
      glisser: (k, dx) => { if (glisse?.k === k && glisse.source === 'papier') regler(k, glisse.r0 + dx); },
      lacher: (k) => { if (glisse?.k === k && glisse.source === 'papier') lacherDisque(); },
      basculer: (k) => basculer(k),
      tourner: (k, pas) => { if (bloque()) return; regler(k, Math.round(cib[k]!) + pas); valider(k); },
      refus: () => refuser(),
    });
    papier.afficher(etat);
    if (phase === 'bras' || phase === 'fini') papier.gagner();
    aide = aides({
      monde: m, textes: INDICES, vus: indicesVus,
      surVu: (n) => { indicesVus = n; sauver(); },
      laisserFaire: () => laisserFaire(),
    });
    clavier = elem(`<div id="p3-clavier" role="group" aria-label="Platine">
      <button type="button" class="planchette" data-b="bras" hidden>Poser le bras sur la pile</button>
      <button type="button" class="planchette" data-b="porte" hidden>Faire le porté</button>
      <button type="button" class="planchette" data-b="volet" hidden>Faire glisser le volet</button></div>`);
    document.body.append(clavier);
    bouton('bras')!.addEventListener('click', () => void poserBras());
    bouton('porte')!.addEventListener('click', () => porte?.());
    bouton('volet')!.addEventListener('click', () => void ouvrirVolet());
  };
  const bloque = () => phase !== 'jeu' || occupe;

  // ── gestes sur les disques
  let glisse: { k: number; r0: number; source: '3d' | 'papier'; a?: number; acc: number; t0: number; bouge: number } | null = null;
  const inv = new Matrix4();
  const surPlan = (x: number, y: number, hy: number) => {
    const r = m.rayon(x, y).ray.clone();
    inv.copy(pf.platine.matrixWorld).invert();
    r.applyMatrix4(inv);
    const t = (hy - r.origin.y) / r.direction.y;
    return Number.isFinite(t) && t > 0 ? r.at(t, V()) : null;
  };
  const poussiere = (k: number, n = 4) => {
    const o = pf.disques[k]!.g, a = angle(-1.5) + 0.0;
    const w = pf.platine.localToWorld(V(S.x + Math.sin(a) * 0.4, o.position.y + EP, S.z + Math.cos(a) * 0.4));
    m.fx.spark(w, n, V(0, 0.8, 0.4), 0.8, 1, SUCRE, 0.035, 0.6);
  };
  const ecraser = (o: Object3D) => {
    gsap.killTweensOf(o.scale);
    gsap.timeline().to(o.scale, { x: 1.03, y: 0.9, z: 1.03, duration: 0.06 }).to(o.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1.1,.35)' });
  };
  function saisirDisque(k: number, source: '3d' | 'papier', h?: Intersection) {
    glisse = { k, r0: cib[k]!, source, acc: 0, t0: performance.now(), bouge: 0 };
    if (h) {
      const q = pf.platine.worldToLocal(h.point.clone());
      glisse.a = Math.atan2(q.x - S.x, q.z - S.z);
    }
    ecraser(pf.disques[k]!.g);
    son.cran(k);
    poussiere(k, 3);
    aide?.progres();
  }
  function regler(k: number, val: number) {
    cib[k] = val;
    if (glisse) glisse.bouge = Math.max(glisse.bouge, Math.abs(val - glisse.r0));
    const r = mod(Math.round(val));
    if (r === etat.rotations[k]) return;
    etat = { ...etat, rotations: etat.rotations.map((x, i) => (i === k ? r : x)) };
    son.cran(k);
    poussiere(k, 2);
    if ('vibrate' in navigator && m.mobile) navigator.vibrate(6);
    rafraichirEtat();
  }
  function valider(k: number) {
    cib[k] = Math.round(cib[k]!);
    etat = { ...etat, rotations: etat.rotations.map((x, i) => (i === k ? mod(cib[k]!) : x)) };
    rafraichirEtat();
    sauver();
    aide?.progres();
    if (gagne(etat)) void resoudre();
  }
  function lacherDisque() {
    if (!glisse) return;
    const { k, bouge, t0 } = glisse;
    glisse = null;
    // Un toucher bref fait avancer d'un cran.
    if (bouge < 0.3 && performance.now() - t0 < 400) cib[k] = Math.round(cib[k]!) + (bouge > 0.05 ? 0 : 1);
    valider(k);
  }
  function rafraichirEtat() {
    const choc = papier?.afficher(etat) ?? false;
    if (choc && actif) {
      son.choc(0, 2);
      if (chocsDits++ === 0) m.say('Deux dents sur le même temps : ça cogne.', 3.2);
    }
  }
  function basculer(k: number) {
    if (bloque()) return;
    etat = basculerEtat(etat, k);
    const haut = etat.souleves[k]!;
    gsap.to(pf.leviers[k]!.rotation, { x: haut ? -0.55 : 0, duration: 0.45, ease: 'back.out(3)' });
    ecraser(pf.leviers[k]!);
    haut ? son.soulever() : son.reposer();
    poussiere(k, haut ? 3 : 6);
    if (!haut) m.secouer(0.15);
    rafraichirEtat();
    sauver();
    aide?.progres();
    if (gagne(etat)) void resoudre();
  }
  function refuser() {
    son.refus();
    ecraser(pf.socle.g);
    gsap.fromTo(pf.socle.rot.rotation, { y: 0.04 }, { y: 0, duration: 0.5, ease: 'elastic.out(1,.25)' });
    m.say('Celui-là est riveté. Comme moi sur cette boîte.', 3.2);
  }

  // ── « Laisser Bella faire » : une étape, pas plus
  async function laisserFaire() {
    if (phase === 'bras') return void poserBras();
    if (bloque()) return;
    const pas = prochain(etat);
    if (!pas) return;
    m.bella.follow(pf.disques[pas.k]!.g.getWorldPosition(V()), 3);
    m.sfx.mrr();
    if (pas.quoi !== 'tourner') return basculer(pas.k);
    occupe = true;
    const e = ecart(etat.rotations[pas.k]!, pas.vers), s = Math.sign(e);
    for (let i = 0; i < Math.abs(e); i++) { regler(pas.k, Math.round(cib[pas.k]!) + s); await pause(110); }
    occupe = false;
    etat = appliquer(etat, pas);
    valider(pas.k);
  }

  // ── tout s'accorde : la pile se resserre, le soleil reste en l'air
  async function resoudre() {
    if (phase !== 'jeu') return;
    phase = 'bras';
    occupe = true;
    p.etape = 2;
    sauver();
    aide?.montrer(false);
    papier?.gagner();
    papier?.curseur(null);
    m.say('Seize temps, seize étoiles. Écoute ça.', 3.4);
    m.bella.follow(pf.platine.getWorldPosition(V()), 4);
    for (let c = 0; c < TEMPS; c++) son.note(c, joueurs(etat)[c]![0]!, c * 0.09, 0.8);
    await pause(m.calme ? 100 : 1700);
    gsap.to(pile, { soleil: 1, duration: m.calme ? 0 : 1.2, ease: 'back.out(1.6)' });
    gsap.to(pf.lecteur.scale, { y: 0.001, duration: m.calme ? 0 : 0.4, ease: 'back.in(2)', onComplete: () => { pf.lecteur.visible = false; } });
    const ordre = [0, 1, 2];
    ordre.forEach((k, j) => {
      gsap.to(pile.k, {
        [k]: 1, duration: m.calme ? 0 : 0.7, delay: m.calme ? 0 : 0.35 + j * 0.28, ease: 'bounce.out',
        onStart: () => setTimeout(() => { son.empile(j); m.secouer(0.25); poussiere(k, 8); }, m.calme ? 0 : 380),
      });
    });
    await pause(m.calme ? 100 : 2300);
    occupe = false;
    depuisBras = 0;
    gsap.to(pf.halo.material.uniforms.o!, { value: 0.8, duration: 0.6 });
    m.say('Le bras, maintenant. C’est toi qui le poses.', 5);
    if (bouton('bras')) bouton('bras')!.hidden = false;
  }

  // ── le bras : glissé jusqu'à la pile, ou touché
  let brasTenu = false;
  const angleBras = (x: number, y: number) => {
    const q = surPlan(x, y, BRAS.pivot.y);
    return q ? Math.atan2(q.x - BRAS.pivot.x, q.z - BRAS.pivot.z) : null;
  };
  async function poserBras() {
    if (phase !== 'bras' || occupe) return;
    phase = 'spectacle';
    occupe = true;
    brasTenu = false;
    if (bouton('bras')) bouton('bras')!.hidden = true;
    ctx.peutReculer(false);
    gsap.to(pf.halo.material.uniforms.o!, { value: 0, duration: 0.3 });
    son.bras();
    await new Promise<void>((fin) => gsap.to(pf.bras.rotation, { y: BRAS.jeu, duration: m.calme ? 0 : 0.6, ease: 'power2.inOut', onComplete: fin }));
    await new Promise<void>((fin) => gsap.to(pf.levee.rotation, { x: 0.05, duration: m.calme ? 0 : 0.35, ease: 'power2.in', onComplete: fin }));
    son.aiguille();
    m.fx.spark(pf.levee.localToWorld(V(0, -0.05, BRAS.longueur)), 10, V(0, 0.6, 0.3), 1, 1, ['#ffc152', '#fff0c0'], 0.04, 0.6);
    papier?.montrer(false);
    await spectacle();
  }

  // ── le spectacle
  let porte: (() => void) | null = null;
  let danse = 0, sieste = 0;
  const chatsG: ReturnType<typeof construireChats> = [];
  async function spectacle() {
    musique = true;
    lecteurU = 0;
    dernierTemps = -1;
    gsap.to({ v: 0 }, { v: 1, duration: 1.2, onUpdate() { vTourne = (this as unknown as { progress(): number }).progress() * 2.6; } });
    danse = 1;
    m.bella.follow(pf.danse.getWorldPosition(V()), 3);
    await pause(m.calme ? 200 : 2200);
    // trois chats musiciens sur le couvercle
    await m.cadrer(cadrage('toits'));
    if (!chatsG.length) chatsG.push(...construireChats(pf.mGouache, pf.mLaiton));
    for (const [i, c] of chatsG.entries()) {
      face.add(c.g);
      c.g.position.copy(perchoir(i, m.box.yaw, face));
      c.g.rotation.set(-0.1, (i - 1) * -0.3, 0);
      c.g.scale.setScalar(0.0001);
      await pause(m.calme ? 50 : 650);
      gsap.to(c.g.scale, { x: 1.9, y: 1.9, z: 1.9, duration: m.calme ? 0 : 0.8, ease: 'elastic.out(1,.4)' });
      m.fx.spark(c.g.getWorldPosition(V()), 14, V(0, 1, 0.3), 1.6, 0.9, ['#ffc152', '#fff0c0', '#f5b8c4'], 0.05, 0.8);
      m.sfx.mrr();
      m.bella.follow(c.g.getWorldPosition(V()), 1.2);
    }
    m.say('Des musiciens. Sur MON toit.', 3);
    await pause(m.calme ? 300 : 2600);
    // le projecteur se resserre : au joueur de faire le porté
    await m.cadrer(cadrage('danse'));
    await pause(m.calme ? 0 : 500);
    await projecteur();
    son.porte();
    await porter();
    for (let i = 0; i < 30; i++) setTimeout(() => {
      const w = pf.danse.localToWorld(V((Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.3, (Math.random() - 0.5) * 0.6));
      m.fx.spark(w, 5, V(0, -1, 0.2), 0.7, 0.8, ['#ffc152', '#ffe9a8', '#f5b8c4', '#a6ebe6'], 0.05, 1.6);
      if (i % 3 === 0) son.paillette(i / 3);
    }, i * 110);
    await pause(m.calme ? 400 : 3000);
    void m.cadrer({ ...cadrage('toits'), duree: 1.8 });
    await sur_le_soleil();
    musique = false;
    vTourne = 0;
    gsap.to(pf.levee.rotation, { x: 0.05, duration: 0.3 });
    for (const c of chatsG) gsap.to(c.g.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: m.calme ? 0 : 0.5, delay: Math.random() * 0.3, ease: 'back.in(2)', onComplete: () => void c.g.removeFromParent() });
    danse = 0;
    await m.cadrer(cadrage('fin'));
    await volet();
    phase = 'fini';
    aide?.retirer();
    aide = null;
    await finirPli({
      ctx, piece: piece!, depart: piece!.position.clone(), niche: niche(),
      remarque: 'Il ne s’accorde avec personne, celui-là.',
      titre: 'Troisième pli', ligne: 'La musique est dépliée.',
      auRevoir: 'Fredonne en sortant. Juste, si possible.',
    });
    ctx.peutReculer(true);
    occupe = false;
    papier?.retirer();
    clavier?.remove();
    papier = null;
  }

  /** Le projecteur se resserre sur les danseurs ; on glisse vers le haut (ou on touche) : rien ne peut rater. */
  function projecteur() {
    return new Promise<void>((fin) => {
      const o = elem<HTMLDivElement>('<div id="p3-projo" role="button" tabindex="0" aria-label="Le porté : glisser vers le haut"><div class="fleche"><b></b><b></b></div><p>Glisse vers le haut</p></div>');
      document.body.append(o);
      let y0 = -1, fait = false, t = 0;
      const placer = () => {
        const v = pf.danse.localToWorld(V(0, 0.22, 0)).project(m.cam);
        const x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight;
        o.style.setProperty('--x', `${x}px`);
        o.style.setProperty('--y', `${y}px`);
        o.style.setProperty('--rr', `${Math.max(110, Math.min(innerWidth, innerHeight) * 0.2)}px`);
        if (!fait) t = requestAnimationFrame(placer);
      };
      placer();
      requestAnimationFrame(() => o.classList.add('la'));
      m.say('Le porté. Vers le haut, et tiens bon.', 4);
      const finir = () => {
        if (fait) return;
        fait = true;
        cancelAnimationFrame(t);
        porte = null;
        if (bouton('porte')) bouton('porte')!.hidden = true;
        o.classList.remove('la');
        setTimeout(() => o.remove(), m.calme ? 0 : 600);
        fin();
      };
      porte = finir;
      if (bouton('porte')) bouton('porte')!.hidden = false;
      o.addEventListener('pointerdown', (e) => { m.sfx.start(); y0 = e.clientY; o.setPointerCapture(e.pointerId); });
      o.addEventListener('pointermove', (e) => { if (y0 >= 0 && y0 - e.clientY > 40) finir(); });
      o.addEventListener('pointerup', () => { if (y0 >= 0) finir(); });
      o.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); finir(); } });
      if (m.calme) setTimeout(() => o.focus(), 50);
    });
  }
  /** L'un soulève l'autre à bout de bras. */
  async function porter() {
    danse = 0;
    const { lui, elle, piste } = pf, du = m.calme ? 0 : 1;
    piste.rotation.y %= Math.PI * 2;
    gsap.to(piste.rotation, { y: Math.PI / 2 + 0.25, duration: 0.5 * du, ease: 'power2.out' });
    gsap.to(lui.f.position, { z: 0, duration: 0.4 * du });
    await pause(450 * du);
    gsap.to(elle.f.position, { y: 0.255, z: -0.1, duration: 0.6 * du, ease: 'power3.out' });
    gsap.to(elle.f.rotation, { x: Math.PI / 2 - 0.12, duration: 0.6 * du, ease: 'power3.out' });
    for (const [i, b] of lui.bras.entries()) gsap.to(b.rotation, { z: (i ? 1 : -1) * (Math.PI - 0.12), x: 0, duration: 0.5 * du, ease: 'back.out(2)' });
    for (const [i, b] of elle.bras.entries()) gsap.to(b.rotation, { z: (i ? 1 : -1) * 1.5, duration: 0.6 * du, ease: 'back.out(2)' });
    m.fx.spark(pf.danse.localToWorld(V(0, 0.5, 0)), 30, V(0, 1, 0.3), 2.2, 0.9, ['#ffc152', '#fff0c0', '#f5b8c4'], 0.06, 1);
    m.bella.follow(pf.danse.localToWorld(V(0, 0.5, 0)), 3);
    await pause(2600 * du);
    gsap.to(elle.f.position, { y: 0, z: -0.045, duration: 0.6 * du, ease: 'power2.inOut' });
    gsap.to(elle.f.rotation, { x: 0, duration: 0.6 * du, ease: 'power2.inOut' });
    for (const [i, b] of [...lui.bras, ...elle.bras].entries()) gsap.to(b.rotation, { z: (i % 2 ? 1 : -1) * 0.25, duration: 0.6 * du });
    gsap.to(lui.f.position, { z: 0.045, duration: 0.6 * du });
    await pause(700 * du);
    // salut
    gsap.timeline().to([lui.f.rotation, elle.f.rotation], { x: 0.35, duration: 0.3 * du }).to([lui.f.rotation, elle.f.rotation], { x: 0, duration: 0.5 * du, ease: 'back.out(2)' });
  }

  /** Bella s'allonge sur le disque soleil tiède ; quand elle se lève, il a gondolé. */
  let piece: Mesh | null = null;
  async function sur_le_soleil() {
    const disque = pf.disques[3]!.g, cat = m.bella.root.parent!, du = m.calme ? 0 : 1;
    m.say('Il est tiède, celui-là. Je réquisitionne.', 3.4);
    m.bella.follow(disque.getWorldPosition(V()), 3);
    await pause(1200 * du);
    m.scene.attach(disque);
    const de = disque.position.clone(), q0 = disque.quaternion.clone(), q1 = cat.getWorldQuaternion(new Quaternion());
    const but = cat.localToWorld(V(0, 0.005, 0.04)), haut = de.clone().lerp(but, 0.5).add(V(0, 0.9, 0.3)), o = { u: 0 };
    son.boing();
    await new Promise<void>((fin) => gsap.to(o, {
      u: 1, duration: 1.1 * du, ease: 'power1.inOut',
      onUpdate: () => {
        const u = o.u, w = 1 - u;
        disque.position.set(0, 0, 0).addScaledVector(de, w * w).addScaledVector(haut, 2 * u * w).addScaledVector(but, u * u);
        disque.quaternion.slerpQuaternions(q0, q1, u);
      },
      onComplete: fin,
    }));
    cat.attach(disque);
    m.sfx.thump();
    m.fx.spark(disque.getWorldPosition(V()), 16, V(0, 1, 0.4), 1.4, 1, ['#ffc152', '#ff8a3a', '#fff0c0'], 0.05, 0.8);
    gsap.to({ s: 0 }, { s: 1, duration: 0.6 * du, ease: 'power2.out', onUpdate() { sieste = (this as unknown as { targets(): { s: number }[] }).targets()[0]!.s; } });
    m.bella.pet();
    son.ronron();
    m.sfx.purr();
    for (let i = 0; i < 3; i++) { await pause(900 * du); m.bella.pet(); }
    // elle se lève ; le disque a pris la forme d'une crêpe
    gsap.to({ s: 1 }, { s: 0, duration: 0.3 * du, ease: 'power2.in', onUpdate() { sieste = (this as unknown as { targets(): { s: number }[] }).targets()[0]!.s; } });
    await pause(300 * du);
    m.bella.head.scale.setScalar(1);
    m.bella.hopV = 2.2;
    m.bella.sqV = 3;
    const yawP = m.box.yaw.worldToLocal(cat.localToWorld(V(0.16, 0, 0.62)));
    yawP.y = lidTop(yawP.x, yawP.z) - 0.02;
    const pos = face.worldToLocal(m.box.yaw.localToWorld(yawP.clone()));
    const w0 = disque.getWorldPosition(V());
    disque.removeFromParent();
    piece = fabriquerPiece();
    face.add(piece);
    piece.position.copy(pos);
    piece.rotation.set(0, 0.3, 0);
    const e = NICHE.echelle * 1.6;
    piece.scale.set(e * 1.4, e * 0.2, e * 1.4);
    gsap.to(piece.scale, { x: e, y: e, z: e, duration: 0.9 * du, ease: 'elastic.out(1,.3)' });
    m.fx.snow(w0, 10, 0.9, 1.2, 0.06, 0.12);
    m.fx.spark(w0, 12, V(0, 1, 0.5), 1.4, 0.9, SUCRE, 0.05, 0.7);
    son.boing();
    await pause(500 * du);
    m.say('Ah. Il a un peu gondolé.', 3.2);
    m.bella.follow(piece.getWorldPosition(V()), 3);
    await pause(2200 * du);
  }

  /** Un volet de marqueterie brille ; le joueur le fait coulisser, cran par cran. */
  let voletOuvert: (() => void) | null = null;
  function volet() {
    return new Promise<void>((fin) => {
      voletOuvert = () => { voletOuvert = null; if (bouton('volet')) bouton('volet')!.hidden = true; fin(); };
      if (bouton('volet')) bouton('volet')!.hidden = false;
      gsap.to(pf.lueurVolet.material.uniforms.o!, { value: 0.9, duration: 0.6 });
      m.bella.follow(pf.volet.getWorldPosition(V()), 4);
      m.say('Il y a une niche, là. Fais glisser le volet.', 5);
    });
  }
  let voletX = 0, voletCran = 0, voletTenu: { x0: number } | null = null;
  const placerVolet = (x: number) => {
    voletX = Math.max(-0.4, Math.min(0, x));
    pf.volet.position.x = voletX;
    const c = Math.floor(-voletX / 0.1);
    if (c !== voletCran) { voletCran = c; m.sfx.tick(0, 0.2); m.sfx.knock(); }
  };
  async function ouvrirVolet() {
    if (!voletOuvert) return;
    const fin = voletOuvert;
    voletOuvert = null;
    gsap.to(pf.lueurVolet.material.uniforms.o!, { value: 0, duration: 0.4 });
    const o = { x: voletX };
    await new Promise<void>((f) => gsap.to(o, { x: -0.4, duration: m.calme ? 0 : 0.5, ease: 'power2.out', onUpdate: () => placerVolet(o.x), onComplete: f }));
    m.sfx.thump();
    m.fx.spark(pf.niche.getWorldPosition(V()), 12, V(0, 0.5, 1), 1.2, 0.9);
    fin();
  }

  // ── l'abattant se rabat : la platine se déplie comme un livre animé
  async function ouvrirPanneau() {
    const du = m.calme ? 0 : 1;
    occupe = true;
    pf.plateau.visible = true;
    pf.niche.visible = true;
    pf.platine.scale.set(1, 0.001, 1);
    pf.danse.scale.setScalar(0.001);
    m.sfx.whoosh();
    await new Promise<void>((fin) => gsap.to(pf.abattant.rotation, { x: Math.PI / 2, duration: 1.1 * du, ease: 'bounce.out', onComplete: fin }));
    m.sfx.thump();
    m.secouer(0.5);
    m.fx.snow(face.localToWorld(V(0, -0.7, 1.1)), 12, 1.2, 1, 0.07, 0.6);
    p.etape = 1;
    phase = 'jeu';
    sauver();
    await m.cadrer(cadrage('jeu'));
    gsap.to(pf.platine.scale, { y: 1, duration: 1.1 * du, ease: 'elastic.out(1,.45)' });
    gsap.to(pf.danse.scale, { x: 1, y: 1, z: 1, duration: 0.9 * du, delay: 0.3 * du, ease: 'elastic.out(1,.4)' });
    for (let i = 0; i < 5; i++) setTimeout(() => son.empile(i), i * 90 * du);
    m.fx.spark(pf.platine.localToWorld(V(S.x, 0.5, S.z)), 30, V(0, 1, 0.3), 2, 0.9);
    await pause(900 * du);
    occupe = false;
    m.rafraichir();
  }

  const cadrage = (mode: 'jeu' | 'danse' | 'toits' | 'fin') => {
    const portrait = m.portrait();
    if (mode === 'jeu') return portrait ? { yaw: -2.95, k: 0.55, y: -2.05, pitch: 0.47, duree: 1 } : { yaw: -2.95, k: 0.46, y: -1.5, pitch: 0.43, duree: 1 };
    if (mode === 'danse') return portrait ? { yaw: -2.86, k: 0.42, y: -1.45, pitch: 0.3, duree: 1.1 } : { yaw: -2.86, k: 0.33, y: -1.3, pitch: 0.3, duree: 1.1 };
    if (mode === 'toits') return portrait ? { yaw: -3.0, k: 0.75, y: 0.75, pitch: 0.22, duree: 1.2 } : { yaw: -3.0, k: 0.62, y: 0.55, pitch: 0.22, duree: 1.2 };
    return portrait ? { yaw: -3.0, k: 0.8, y: 0.55, pitch: 0.24, duree: 1.2 } : { yaw: -3.0, k: 0.64, y: 0.42, pitch: 0.24, duree: 1.2 };
  };

  // ── gestes relayés par le directeur
  ctx.gestes({
    saisir(nom, h) {
      if (nom.startsWith('disque:') && !bloque()) { saisirDisque(+nom.slice(7), '3d', h); return true; }
      if (nom === 'bras' && phase === 'bras' && !occupe) { brasTenu = true; son.bras(); ecraser(pf.levee); return true; }
      if (nom === 'volet' && voletOuvert) { voletTenu = { x0: voletX }; ecraser(pf.volet); m.sfx.tick(); const q = surFace(h.point); if (q) voletTenu.x0 = voletX - q.x; return true; }
      return false;
    },
    glisser(x, y) {
      if (glisse?.source === '3d') {
        const k = glisse.k, q = surPlan(x, y, pf.disques[k]!.g.position.y + EP / 2);
        if (!q) return;
        const a = Math.atan2(q.x - S.x, q.z - S.z);
        if (glisse.a === undefined) glisse.a = a;
        glisse.acc += Math.atan2(Math.sin(a - glisse.a), Math.cos(a - glisse.a));
        glisse.a = a;
        regler(k, glisse.r0 - glisse.acc / ((2 * Math.PI) / TEMPS));
      } else if (brasTenu) {
        const a = angleBras(x, y);
        if (a !== null) pf.bras.rotation.y = Math.max(BRAS.jeu - 0.1, Math.min(BRAS.repos + 0.05, a));
      } else if (voletTenu) {
        const r = m.rayon(x, y).ray, n = face.getWorldDirection(V()), o = face.getWorldPosition(V());
        const t = n.dot(o.clone().sub(r.origin)) / n.dot(r.direction);
        if (Number.isFinite(t)) { const q = face.worldToLocal(r.at(t, V())); placerVolet(voletTenu.x0 + q.x); if (voletX < -0.34) { voletTenu = null; void ouvrirVolet(); } }
      }
    },
    lacher() {
      if (glisse?.source === '3d') lacherDisque();
      else if (brasTenu) {
        brasTenu = false;
        if (pf.bras.rotation.y < BRAS.jeu * 0.55 || Math.abs(pf.bras.rotation.y - BRAS.repos) < 0.05) void poserBras();
        else gsap.to(pf.bras.rotation, { y: BRAS.repos, duration: 0.6, ease: 'elastic.out(1,.4)' });
      } else if (voletTenu) {
        voletTenu = null;
        if (voletX < -0.15 || voletX > -0.02) void ouvrirVolet();
        else { const o = { x: voletX }; gsap.to(o, { x: 0, duration: 0.4, ease: 'back.out(2)', onUpdate: () => placerVolet(o.x) }); }
      }
    },
    toucher(nom, h) {
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : V(0, 1, 0);
      if (nom.startsWith('poignee:')) return basculer(+nom.slice(8));
      if (nom === 'socle') return phase === 'jeu' ? refuser() : void m.sfx.knock();
      if (nom === 'panneau' && phase === 'ferme' && actif && !document.getElementById('plaque')) return void ouvrirPanneau();
      if (nom === 'bras') { son.bras(); ecraser(pf.levee); if (phase === 'jeu') m.say('Pas encore. D’abord, que tout s’accorde.', 3); return; }
      if (nom === 'danseurs') { ecraser(pf.piste); m.fx.spark(h.point, 8, n, 1, 0.9, SUCRE, 0.04, 0.6); son.paillette(Math.floor(Math.random() * 8)); return; }
      if (nom === 'pasteque') {
        gsap.fromTo(pf.pasteque.rotation, { z: 0.6 }, { z: 0.25, duration: 1, ease: 'elastic.out(1,.25)' });
        m.fx.snow(h.point, 5, 0.6, 0.8, 0.04, 0.05);
        m.sfx.snow();
        m.say('Une pastèque. En décembre. Je ne pose pas de questions.', 3.4);
        return;
      }
      m.sfx.knock();
      m.fx.spark(h.point, 4, n, 1, 0.9, ['#d98a4a', '#8a5060'], 0.04, 0.5);
    },
  });
  const surFace = (w: Vector3) => face.worldToLocal(w.clone());

  // ── chaque image
  ctx.chaque((dt, t) => {
    const calme = m.calme;
    for (let k = 0; k < 4; k++) {
      if (calme) { vis[k] = cib[k]!; vv[k] = 0; }
      else { vv[k]! += ((cib[k]! - vis[k]!) * 320 - vv[k]! * 24) * dt; vis[k]! += vv[k]! * dt; }
      const ciblel = etat.souleves[k] ? 1 : 0;
      if (calme) lev[k] = ciblel;
      else { lv[k]! += ((ciblel - lev[k]!) * 260 - lv[k]! * 16) * dt; lev[k]! += lv[k]! * dt; }
      const g = pf.disques[k]!;
      const empile = k === 3 ? 0 : pile.k[k]!;
      const base = hauteur(k) + (hauteurEmpile(k) - hauteur(k)) * empile;
      g.g.position.y = k === 3 ? base + lev[k]! * SOULEVE[k]! + pile.soleil * (0.97 - hauteur(3)) + Math.sin(t * 2) * 0.01 * pile.soleil : base + lev[k]! * SOULEVE[k]! * (1 - empile);
      g.rot.rotation.y = angle(vis[k]!) + (k === 3 ? 0 : tourne);
      papier?.decaler(k, vis[k]!);
    }
    pf.socle.rot.rotation.y = tourne;
    tourne -= vTourne * dt;
    // dents : pliées si elles cognent, vibrantes quand elles jouent
    const n = compte(etat);
    for (const x of dents) {
      const c = colonne(x), cogne = joue(x) && n[c]! > 1 && phase === 'jeu';
      const but = cogne ? (x.k < 0 ? -0.42 : x.k % 2 ? 0.42 : -0.3) : 0;
      x.v += ((but - x.b) * 300 - x.v * 9) * dt;
      x.b += x.v * dt;
      x.t.rotation.x = calme ? but : x.b;
    }
    // le lecteur fait le tour et pince chaque temps
    if (actif && phase === 'jeu' && !occupe) {
      lecteurU = (lecteurU + (dt / TOUR) * TEMPS) % TEMPS;
      const c = Math.floor(lecteurU);
      if (c !== dernierTemps) { dernierTemps = c; jouerTemps(c); }
      pf.lecteur.rotation.y = angle(lecteurU);
      papier?.curseur(lecteurU);
      pf.lueur.material.uniforms.o!.value = 0.5 + 0.3 * Math.sin(t * 9);
    } else if (musique) {
      lecteurU = (lecteurU + (dt / TOUR) * TEMPS) % TEMPS;
      const c = Math.floor(lecteurU);
      if (c !== dernierTemps) {
        dernierTemps = c;
        son.note(c, joueurs(etat)[c]![0] ?? 0, 0, 1.1);
        son.accompagner(c);
        if (Math.random() < 0.5) son.craque(Math.random() * 0.1);
        for (const x of dents) if (joue(x) && colonne(x) === c) x.v += 14;
        if (c % 4 === 0) for (const [i, ch] of chatsG.entries()) gsap.fromTo(ch.corps.scale, { y: 0.86, x: 1.08, z: 1.08 }, { x: 1, y: 1, z: 1, duration: 0.5, delay: i * 0.05, ease: 'elastic.out(1,.35)' });
      }
    }
    // le bras attend qu'on le pose
    if (phase === 'bras' && actif && !occupe) {
      pf.halo.material.uniforms.o!.value = 0.55 + 0.3 * Math.sin(t * 4);
      if ((depuisBras += dt) > 14) { depuisBras = 0; m.say('Le bras. Glisse-le jusqu’à la pile, ou touche-le.', 4); m.bella.follow(pf.levee.localToWorld(V(0, 0, BRAS.longueur)), 2); }
    }
    // danseurs
    if (danse) {
      pf.piste.rotation.y += dt * 1.6;
      pf.elle.f.rotation.y = Math.sin(t * 3) * 0.6;
      pf.lui.f.position.y = Math.abs(Math.sin(t * 5.2)) * 0.01;
    }
    if (chatsG.length && musique) for (const [i, c] of chatsG.entries()) { c.tete.rotation.z = Math.sin(t * 5.2 + i) * 0.18; c.instr.rotation.z = Math.sin(t * 2.6 + i * 2) * 0.12; }
    // Bella, allongée sur le disque tiède
    if (sieste > 0) {
      const b = m.bella, s = sieste;
      b.body.scale.set(b.body.scale.x * (1 + 0.2 * s), b.body.scale.y * (1 - 0.36 * s), b.body.scale.z * (1 + 0.2 * s));
      b.head.scale.set(1 / (1 + 0.2 * s), 1 / (1 - 0.36 * s), 1 / (1 + 0.2 * s));
      b.root.position.y += EP * 0.84 * 0.85 * s;
    }
    aide?.image(dt);
  });
  function jouerTemps(c: number) {
    const j = joueurs(etat)[c]!;
    if (!j.length) son.vide();
    else if (j.length === 1) son.note(c, j[0]!);
    else son.choc(c, j.length);
    for (const x of dents) if (joue(x) && colonne(x) === c) x.v += j.length > 1 ? 30 : 16;
    papier?.joue(c, etat);
  }

  if (import.meta.env.DEV) Object.assign(window, { __p3: { cadrer: m.cadrer, cadrage, etat: () => etat, phase: () => phase, attente: () => (voletOuvert ? 'volet' : porte ? 'porte' : phase), pf, face } });

  // ── entrer, sortir
  const emploi = () =>
    new Promise<void>((fin) =>
      plaque({
        titre: 'Pli 3', bouton: 'Ouvrir la platine', neige: true, calme: m.calme,
        lignes: [...CONSIGNE],
        souffle: () => {
          m.sfx.start();
          const t = performance.now();
          if (t - dernierSouffle < 110) return;
          dernierSouffle = t;
          m.sfx.snow();
        },
        surFerme: () => { m.sfx.start(); m.sfx.knock(); fin(); },
      }),
    );

  return {
    async entrer() {
      actif = true;
      interface_();
      if (phase === 'fini') {
        await m.cadrer(cadrage('jeu'));
        m.say('La platine se repose. Le disque aussi, à sa façon.', 4);
        return;
      }
      if (phase === 'ferme') {
        await emploi();
        if (!actif) return;
        await ouvrirPanneau();
        if (!actif) return;
        papier!.montrer(true);
        aide!.montrer(true);
        setTimeout(() => m.say('Le papier écrit ce que joue la platine. Lis la ligne du bas.', 5), 600);
        return;
      }
      await m.cadrer(cadrage('jeu'));
      if (!actif) return;
      papier!.montrer(true);
      if (phase === 'jeu') {
        aide!.montrer(true);
        m.say('Te revoilà. Les disques n’ont pas bougé. Moi non plus.', 4);
      } else if (phase === 'bras') {
        depuisBras = 0;
        if (bouton('bras')) bouton('bras')!.hidden = false;
        gsap.to(pf.halo.material.uniforms.o!, { value: 0.8, duration: 0.6 });
        m.say('Tout s’accorde. Le bras, maintenant : c’est toi qui le poses.', 5);
      }
    },
    sortir() {
      actif = false;
      papier?.montrer(false);
      papier?.curseur(null);
      aide?.montrer(false);
      if (glisse) lacherDisque();
      if (brasTenu) { brasTenu = false; gsap.to(pf.bras.rotation, { y: BRAS.repos, duration: 0.4 }); }
      if (bouton('bras')) bouton('bras')!.hidden = true;
      porte?.();
    },
  };
}
