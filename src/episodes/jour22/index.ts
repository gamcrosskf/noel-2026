import '../commun/commun.css';
import './jour22.css';
import gsap from 'gsap';
import { Vector3, type Intersection, type Object3D } from 'three';
import type { Contexte, Episode } from '@/episodes/types';
import { aides, elem, pause } from '../commun/ui';
import { finirPli, ranger, type Rangement } from '../commun/fin';
import { plaque } from '../commun/plaque';
import { bloque, BRAISES, etatValide, gagne, INDICES, NOMS_BALLONS, prochain, T, tirerChaine, tourner, UNITE, VOLANTS, type Etat } from './regles';
import {
  COEUR, construireMachine, construirePatte, ECHELLE_NICHE, G, HAUT_VERRE, NICHE, PANNEAU, R, rondDeVapeur, SV, XB, XV, Y0, YV, ZB, ZV, type Machine,
} from './machine';
import { sons, vibrer } from './sons';
import { enregistrerConsigne } from '../commun/plaque';

/** Mode d’emploi du pli, relisible à tout moment (bouton « ? »). */
const CONSIGNE = [
        'La chaleur dort au fond d’une tasse. Fais monter Iris jusqu’à la seconde clochette.',
        'Un volant met deux ballons d’accord et coûte une braise. La chaîne remet tout en place, pour rien.',
      ] as const;
enregistrerConsigne(22, 'Pli 2', CONSIGNE);

const ENCOCHE = Math.PI / 16; // huit crans par quart de tour
const QUART = Math.PI / 2;
const pick = <X>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)]!;
const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Lift de la fleur épanouie : son cœur passe au-dessus du bord de la tasse. */
const ENVOL = HAUT_VERRE + 0.06 - (Y0 + 5 * G + COEUR);

export default function creer(): Episode {
  let r: ReturnType<typeof monter> | null = null;
  return {
    monter(ctx) { r = monter(ctx); },
    entrer: () => r?.entrer(),
    sortir: () => r?.sortir(),
  };
}

interface Roue { angle: number; cible: number; tenu: boolean; verrou: boolean; cran: number; v: number }
type Prise =
  | { type: 'volant'; v: number; cx: number; cy: number; a: number; x0: number; y0: number; x: number; t0: number; ouvert: boolean }
  | { type: 'panneau'; y0: number; a0: number; hpx: number; t0: number; bouge: number }
  | { type: 'chaine'; y0: number; t0: number; ppu: number; tire: number };

function monter(ctx: Contexte) {
  const t0 = performance.now();
  const m = ctx.monde, p = ctx.progression, d = p.donnees;
  const son = sons(m);
  const mac: Machine = construireMachine(ctx.face);
  // Le volant sculpté arrive à la tâche suivante : le montage reste sous 150 ms, la face est encore gelée.
  setTimeout(() => mac.completer(), 0);
  let etat: Etat = etatValide(d);
  if (p.etape >= 2 && !gagne(etat)) p.etape = 1; // sauvegarde incohérente : on reprend le jeu
  let panneauRetourne = d.panneauRetourne === true;
  let indicesVus = Math.min(3, Number(d.indicesVus) || 0);
  let ouvert = false, occupe = false, spectacle = false, prise: Prise | null = null;
  let aRetourne = panneauRetourne, sansRetourner = 0, dejaVapeur = false, dejaPfff = false, dernierSouffle = 0, yawPrec = m.vue().yaw;
  const vis = { eclos: 0, engrenage: 0.15, soupir: 0, mousse: 0 };
  const roues: Roue[] = mac.volants.map(() => ({ angle: 0, cible: 0, tenu: false, verrou: false, cran: 0, v: 0 }));
  const petalesV = mac.petales.map(() => 0);
  const niche: Rangement = { parent: ctx.face, position: NICHE.clone(), echelle: ECHELLE_NICHE, rotationY: 0.25 };
  const T_BALLON = mac.ballons[T]!;
  let gradPrec = Math.floor(etat.niveaux16[T]! / UNITE + 1e-3);
  const touche = [false, false];

  const sauver = () => {
    Object.assign(d, {
      niveaux16: [...etat.niveaux16], braises: etat.braises, clochette4: etat.clochette4, panneauRetourne, indicesVus,
      fini: p.termine || p.etape >= 2,
    });
    ctx.sauver();
  };

  // ── état visible, reconstruit depuis la sauvegarde
  mac.ballons.forEach((b, i) => { b.niv = etat.niveaux16[i]! / UNITE; });
  mac.braises.forEach((b, i) => { b.allume = i < etat.braises ? 1 : 0; });
  mac.clochettes[0]!.acquise = etat.clochette4 ? 1 : 0;
  mac.panneau.angle = panneauRetourne ? Math.PI : 0;
  const poseResolue = () => {
    mac.braises.forEach((b) => { b.allume = 1; });
    mac.clochettes.forEach((c) => { c.acquise = 1; });
    vis.eclos = 1;
    vis.mousse = 1;
    vis.engrenage = 0.6;
    mac.mousse.visible = true;
    mac.mousse.scale.setScalar(1);
    mac.croix3.visible = false;
    ranger(mac.piece, niche);
  };
  if (p.termine) poseResolue();

  // ── vapeur, bulles, ronds
  const ou = (o: Object3D, l = new Vector3()) => o.localToWorld(l.clone());
  const local = (v: Vector3) => ctx.face.localToWorld(v.clone());
  const ecran = (w: Vector3): [number, number] => { const v = w.clone().project(m.cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; };
  let iBouffee = 0;
  const vapeur = (w: Vector3, n: number, taille = 0.07, monte = 0.32) => {
    for (let k = 0; k < n; k++) {
      const b = mac.bouffees[iBouffee++ % mac.bouffees.length]!;
      if (!b.o.parent) m.scene.add(b.o);
      b.o.visible = true;
      b.o.position.copy(w).add(new Vector3((Math.random() - 0.5) * 0.03, Math.random() * 0.02, (Math.random() - 0.5) * 0.03));
      b.v.set((Math.random() - 0.5) * 0.08, monte * (0.7 + Math.random() * 0.6), (Math.random() - 0.2) * 0.06);
      b.duree = b.vie = (m.calme ? 0.6 : 1.4) + Math.random() * 0.9;
      b.taille = taille * (0.7 + Math.random() * 0.6);
    }
  };
  let iBulle = 0;
  const bulles = (i: number, n: number, etale = 0) => {
    for (let k = 0; k < n; k++) {
      const b = mac.bulles[iBulle++ % mac.bulles.length]!;
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * R * 0.8;
      b.ballon = i;
      b.o.position.set(XB[i]! + Math.cos(a) * rr, Y0 + 0.006, ZB + Math.sin(a) * rr);
      b.o.scale.setScalar(0.003 + Math.random() * 0.004);
      b.v = 0.12 + Math.random() * 0.2;
      b.vie = -Math.random() * etale;
      b.o.visible = false;
    }
  };
  const rond = rondDeVapeur();
  m.scene.add(rond);

  // ── retours communs
  const ecraser = (o: Object3D, base = 1) => {
    gsap.killTweensOf(o.scale);
    gsap.timeline().to(o.scale, { x: base * 0.92, y: base * 0.92, z: base * 0.92, duration: 0.06 }).to(o.scale, { x: base * 1.04, y: base * 1.04, z: base * 1.04, duration: 0.09 }).to(o.scale, { x: base, y: base, z: base, duration: 0.11 });
  };
  const etincelle = (w: Vector3, n = 6, couleurs?: string[]) => m.fx.spark(w, n, new Vector3(0, 0.5, 0.8), 1.2, 0.9, couleurs, 0.04, 0.6);

  // ── braises
  const eteindre = (i: number) => {
    const b = mac.braises[i];
    if (!b) return;
    const w = ou(b.g, new Vector3(0, 0.02, 0));
    gsap.timeline().to(b.charbon.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 0.1 }).to(b.charbon.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1,.4)' });
    gsap.to(b, { allume: 0, duration: m.calme ? 0 : 0.3, delay: 0.08 });
    son.tss();
    vibrer(10);
    m.fx.spark(w, 10, new Vector3(0, 1, 0.3), 0.9, 0.7, ['#ffc152', '#ff8a3a', '#8a8090'], 0.03, 0.7);
    setTimeout(() => m.fumer(w, 0.22), 200);
    mac.braises.forEach((o, k) => { if (k !== i && o.allume > 0.5) gsap.fromTo(o.g.position, { x: o.g.position.x + 0.004 }, { x: o.g.position.x, duration: 0.4, ease: 'elastic.out(1,.2)' }); });
  };
  const rallumer = (lent = true) => {
    mac.braises.forEach((b, i) => {
      if (b.allume > 0.5) return;
      gsap.to(b, { allume: 1, duration: 0.3, delay: lent && !m.calme ? 0.15 + i * 0.12 : 0, onStart: () => { son.rallumer(i); etincelle(ou(b.g), 8); } });
    });
  };

  // ── panneau
  const retourner = (vers = !panneauRetourne) => {
    const avant = panneauRetourne;
    panneauRetourne = vers;
    gsap.killTweensOf(mac.panneau);
    gsap.to(mac.panneau, { angle: vers ? Math.PI : 0, duration: m.calme ? 0.01 : 0.75, ease: 'back.out(1.3)', onComplete: () => son.volet(true) });
    son.volet();
    vibrer(16);
    sauver();
    if (vers && !aRetourne) {
      aRetourne = true;
      setTimeout(() => m.say('Voilà. Les tuyaux disent qui parle à qui.', 4.5), 700);
    } else if (vers !== avant && vers && Math.random() < 0.3) setTimeout(() => m.say('Toujours les mêmes tuyaux. Rassurant.', 3), 700);
    a.progres();
  };

  // ── écoulement
  const couler = async (v: number, nouvel: Etat) => {
    const [ia, ib] = VOLANTS[v]!, cible = nouvel.niveaux16[ia]! / UNITE;
    const ba = mac.ballons[ia]!, bb = mac.ballons[ib]!;
    const du = m.calme ? 0.25 : 1.35;
    eteindre(nouvel.braises);
    const tuyau = mac.panneau.tuyaux[v];
    if (tuyau) {
      const mm = tuyau.material as unknown as { emissiveIntensity: number };
      gsap.fromTo(mm, { emissiveIntensity: 0 }, { emissiveIntensity: 1.4, duration: du * 0.3, yoyo: true, repeat: 1, ease: 'sine.inOut' });
    }
    for (const b of [ba, bb]) b.vt.x += (b.niv > cible ? -1 : 1) * 2.2 * (b === ba ? 1 : -1);
    son.glouglou(du, ba.niv > bb.niv ? 1 : 1.1);
    bulles(ia, 10, du);
    bulles(ib, 10, du);
    gsap.to(vis, { engrenage: 2.2, duration: 0.3, yoyo: true, repeat: 1, repeatDelay: du * 0.6 });
    gsap.to(ba, { niv: cible, duration: du, ease: 'sine.inOut' });
    gsap.to(bb, { niv: cible, duration: du, ease: 'sine.inOut' });
    m.bella.follow(ou(ib === T ? T_BALLON.g : bb.g, new Vector3(0, niveau(bb), 0)), du + 0.6);
    await pause(du * 1000);
    son.verre(cible);
    for (const b of [ba, bb]) etincelle(ou(b.g, new Vector3(0, niveau(b), R)), 4, ['#fff0de', '#ffc152']);
  };
  const niveau = (b: { niv: number }) => Y0 + b.niv * G;

  // ── volants
  const centreVolant = (v: number) => ou(mac.volants[v]!.croix);
  const ouvrirVolant = async (v: number, sens: number) => {
    if (occupe || spectacle) return;
    occupe = true;
    const w = roues[v]!;
    w.tenu = false;
    w.verrou = true;
    a.progres();
    gsap.killTweensOf(w);
    await new Promise<void>((fin) => gsap.to(w, { angle: sens * QUART, duration: 0.08, onComplete: fin }));
    son.vanne();
    vibrer(20);
    const avant = etat;
    const r = tourner(etat, v);
    etat = r.etat;
    sauver();
    const pos = centreVolant(v);
    switch (r.effet) {
      case 'vapeur': {
        son.bouchon();
        rond.position.copy(local(new Vector3(XV[v]!, PANNEAU_HAUT, ZV + 0.08)));
        rond.visible = true;
        rond.quaternion.copy(m.cam.quaternion);
        rond.scale.setScalar(0.3);
        (rond.material as { opacity: number }).opacity = 0.9;
        const vers = rond.position.clone().add(new Vector3(0, 0.45, 0.15));
        gsap.to(rond.position, { x: vers.x, y: vers.y, z: vers.z, duration: m.calme ? 0.2 : 2.2, ease: 'power1.out' });
        gsap.to(rond.scale, { x: 1.8, y: 1.8, z: 1.8, duration: m.calme ? 0.2 : 2.2, ease: 'power1.out' });
        gsap.to(rond.material, { opacity: 0, duration: m.calme ? 0.2 : 2.2, ease: 'power2.in', onComplete: () => { rond.visible = false; } });
        vapeur(pos, 3, 0.05);
        m.bella.follow(pos, 2);
        m.say(dejaVapeur ? pick(['Bouché. Un rond, c’est tout.', 'Celui-là parle tout seul.', 'Joli rond. Inutile, mais joli.']) : 'Celui-là ne mène nulle part. Il fait des ronds, c’est tout.', 3.6);
        dejaVapeur = true;
        break;
      }
      case 'pfff': {
        son.pfff();
        const [ia, ib] = VOLANTS[v]!;
        for (const i of [ia, ib]) vapeur(local(mac.ballons[i]!.sortie), 3, 0.045, 0.2);
        m.say(dejaPfff ? pick(['Ils étaient déjà d’accord.', 'Pfff. Rien à se dire.']) : 'Pfff. Ils étaient déjà d’accord : rien ne coule, rien ne brûle.', 3.6);
        dejaPfff = true;
        break;
      }
      case 'froid': {
        son.refus();
        vibrer([8, 30, 8]);
        gsap.fromTo(mac.volants[v]!.g.position, { x: XV[v]! - 0.008 }, { x: XV[v]!, duration: 0.4, ease: 'elastic.out(1.2,.25)' });
        m.say('Plus une braise. Tire la chaîne, à droite.', 3.6);
        m.bella.follow(ou(mac.chaine.poignee), 2.5);
        break;
      }
      case 'fini': break;
      case 'coule': {
        await couler(v, etat);
        if (!avant.clochette4 && etat.clochette4) setTimeout(() => { if (!spectacle) m.say('Ding. La première clochette. Elle est à toi, même si tu recommences.', 5); }, 500);
        break;
      }
    }
    gsap.to(w, { angle: 0, duration: m.calme ? 0.05 : 0.9, ease: 'power2.inOut', onComplete: () => { w.verrou = false; } });
    occupe = false;
    if (gagne(etat)) return void gagner();
    if (r.effet === 'coule' && bloque(etat)) rate();
  };
  const tournerSeul = async (v: number) => {
    if (occupe || spectacle) return;
    const w = roues[v]!;
    if (w.verrou) return;
    w.verrou = true;
    ecraser(mac.volants[v]!.croix);
    son.prise();
    await new Promise<void>((fin) => gsap.to(w, { angle: QUART, duration: m.calme ? 0.05 : 0.5, ease: 'power2.in', onComplete: fin }));
    w.verrou = false;
    await ouvrirVolant(v, 1);
  };
  const refuserVolant = (v: number) => {
    son.refus();
    gsap.fromTo(roues[v]!, { angle: 0.12 }, { angle: 0, duration: 0.5, ease: 'elastic.out(1.2,.25)' });
  };

  // ── raté : plus de braise, pas de seconde clochette
  const rate = () => {
    const demi = etat.niveaux16[T] === 4.5 * UNITE;
    setTimeout(() => {
      son.soupir();
      gsap.timeline().to(vis, { soupir: 1, duration: 0.5, ease: 'power2.out' }).to(vis, { soupir: 0, duration: 1.6, ease: 'sine.inOut' }, '+=.4');
      const w = ou(mac.iris, new Vector3(0, 0.05, 0));
      vapeur(w, 1, 0.035, 0.18);
      bulles(T, 4);
      m.bella.follow(w, 2);
      m.say(demi ? 'Quatre et demi. Une demi-graduation : c’est vexant, pour une fleur.' : 'Plus de braise, et Iris soupire. La chaîne, à droite.', 5);
      if (demi) setTimeout(() => m.bella.follow(ou(mac.chaine.poignee), 2.5), 3000);
    }, 600);
  };

  // ── chaîne
  const tirer = async () => {
    if (occupe || spectacle) return;
    occupe = true;
    a.progres();
    son.chaine();
    vibrer([12, 40, 12]);
    gsap.timeline().to(mac.chaine.brins.scale, { y: 1.1, duration: 0.12 }).to(mac.chaine.brins.scale, { y: 1, duration: 0.7, ease: 'elastic.out(1,.35)' });
    gsap.timeline().to(mac.chaine.poignee.position, { y: poigneeY - 0.06, duration: 0.12 }).to(mac.chaine.poignee.position, { y: poigneeY, duration: 0.7, ease: 'elastic.out(1,.35)' });
    const avant = etat;
    etat = tirerChaine(etat);
    sauver();
    const du = m.calme ? 0.2 : 1.5;
    const pareil = avant.niveaux16.every((x, i) => x === etat.niveaux16[i]) && avant.braises === BRAISES;
    mac.ballons.forEach((b, i) => {
      const c = etat.niveaux16[i]! / UNITE;
      if (Math.abs(b.niv - c) > 0.01) { bulles(i, 6, du); b.vt.x += (c > b.niv ? 1 : -1) * 1.5; }
      gsap.to(b, { niv: c, duration: du, ease: 'power2.inOut' });
    });
    gsap.to(vis, { engrenage: -2, duration: 0.3, yoyo: true, repeat: 1, repeatDelay: du * 0.5 });
    rallumer();
    await pause(du * 1000);
    occupe = false;
    if (pareil) m.say('Tout est déjà au départ. La chaîne aime qu’on la tire, c’est tout.', 4);
    else if (avant.clochette4) m.say(pick(['Tout revient. Sauf la première clochette : elle se souvient.', 'On recommence. La clochette, elle, reste à toi.']), 4.5);
    else m.say(pick(['On recommence. Le café ne se vexe pas.', 'Tout revient au départ. Les braises aussi.']), 4);
  };

  // ── « Laisser Bella faire » : la prochaine étape seulement
  const laisserFaire = async () => {
    if (occupe || spectacle) return;
    const pr = prochain(etat);
    m.bella.pet();
    if ('chaine' in pr) { m.say('D’abord, on remet tout en place.', 3); await tirer(); return; }
    m.say(`Le volant ${pr.volant + 1}. Regarde bien qui il relie.`, 3.6);
    m.bella.follow(centreVolant(pr.volant), 2.5);
    await pause(m.calme ? 100 : 900);
    await tournerSeul(pr.volant);
  };

  // ── interface
  const clavier = elem(`<div id="siphon-clavier" role="group" aria-label="Le siphon" hidden>${XV.map((_, i) => `<button type="button" class="planchette" data-v="${i}">Tourner le volant ${i + 1}</button>`).join('')}<button type="button" class="planchette" data-a="panneau">Retourner le panneau</button><button type="button" class="planchette" data-a="chaine">Tirer la chaîne</button></div>`);
  document.body.append(clavier);
  clavier.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || !ouvert || spectacle) return;
    m.sfx.start();
    if (b.dataset.v !== undefined) void tournerSeul(+b.dataset.v);
    else if (b.dataset.a === 'panneau') retourner();
    else if (b.dataset.a === 'chaine') void tirer();
  });
  const a = aides({ monde: m, textes: INDICES, vus: indicesVus, surVu: (v) => { indicesVus = v; sauver(); }, laisserFaire });
  const montrerUI = (oui: boolean) => {
    const actif = oui && !spectacle && !p.termine;
    a.montrer(actif);
    clavier.hidden = !actif;
  };

  // ── gestes
  const libre = () => ouvert && !spectacle && !document.getElementById('plaque');
  const PANNEAU_HAUT = PANNEAU.y + PANNEAU.h / 2;
  const poigneeY = mac.chaine.poignee.position.y;
  ctx.gestes({
    toucher(nom: string, h: Intersection) {
      if (!libre()) return;
      m.sfx.start();
      const [quoi, k] = nom.split(':') as [string, string | undefined];
      const n = Number(k);
      if (quoi === 'volant') return refuserVolant(n);
      if (quoi === 'ballon') {
        const b = mac.ballons[n]!;
        son.verre(b.niv);
        vibrer(6);
        b.vt.x += (Math.random() - 0.5) * 2.4;
        b.vt.y += 1.2;
        etincelle(h.point, 4, ['#e9fbff', '#ffffff']);
        if (Math.random() < 0.35) m.say(`${NOMS_BALLONS[n]![0]!.toUpperCase()}${NOMS_BALLONS[n]!.slice(1)} : ${fmt(b.niv)}.`, 2.6);
        return;
      }
      if (quoi === 'braise') {
        const b = mac.braises[n]!;
        ecraser(b.charbon);
        son.rallumer();
        etincelle(h.point, 5);
        if (Math.random() < 0.5) m.say(b.allume > 0.5 ? 'Ça brûle. Je dis ça pour toi.' : 'Éteinte. La chaîne la rallumera.', 3);
        return;
      }
      if (quoi === 'iris') {
        ecraser(mac.fleur);
        son.petale(Math.floor(Math.random() * 8));
        T_BALLON.vt.x += 0.8;
        m.say(p.termine ? 'Elle a fleuri. Ne la cueille pas.' : pick(['Iris. Elle dort au fond, monte-la doucement.', 'Un pétale par graduation. Elle compte pour toi.']), 3.4);
        return;
      }
      if (quoi === 'clochette') {
        const c = mac.clochettes[n === 4 ? 0 : 1]!;
        son.clochette(n);
        gsap.fromTo(c.cloche.rotation, { z: 0.5 }, { z: 0, duration: 1.6, ease: 'elastic.out(1,.18)' });
        m.say(n === 4 ? (etat.clochette4 ? 'Celle-là, tu l’as.' : 'Graduation quatre. Iris doit la toucher.') : 'Graduation cinq. C’est elle qu’on veut.', 3);
        return;
      }
      if (quoi === 'engrenage') { son.cran(Math.floor(Math.random() * 6)); vis.engrenage += 1.5; gsap.to(vis, { engrenage: 0.15, duration: 1.5, delay: 0.2 }); return; }
      m.sfx.knock();
      vibrer(14);
    },
    saisir(nom: string, h: Intersection) {
      if (!libre()) return false;
      m.sfx.start();
      const [quoi, k] = nom.split(':') as [string, string | undefined];
      const tps = performance.now();
      if (quoi === 'volant') {
        const v = Number(k), w = roues[v]!;
        if (occupe || w.verrou) return false;
        ecraser(mac.volants[v]!.croix);
        son.prise();
        vibrer(7);
        const [cx, cy] = ecran(centreVolant(v)), [x, y] = ecran(h.point);
        w.tenu = true;
        w.cible = w.angle;
        prise = { type: 'volant', v, cx, cy, a: Math.atan2(y - cy, x - cx), x0: x, y0: y, x, t0: tps, ouvert: false };
        return true;
      }
      if (quoi === 'panneau') {
        const haut = ecran(local(new Vector3(0, PANNEAU_HAUT, PANNEAU.z))), bas = ecran(local(new Vector3(0, PANNEAU_HAUT - PANNEAU.h, PANNEAU.z)));
        const [, y] = ecran(h.point);
        gsap.killTweensOf(mac.panneau);
        son.prise();
        vibrer(7);
        prise = { type: 'panneau', y0: y, a0: mac.panneau.angle, hpx: Math.max(40, Math.abs(bas[1] - haut[1])), t0: tps, bouge: 0 };
        return true;
      }
      if (quoi === 'chaine') {
        if (occupe) return false;
        const [, y] = ecran(h.point);
        const y1 = ecran(local(new Vector3(0.83, 0, 0.09)))[1], y2 = ecran(local(new Vector3(0.83, 0.1, 0.09)))[1];
        ecraser(mac.chaine.poignee);
        m.sfx.tick(0, 0.1);
        vibrer(7);
        prise = { type: 'chaine', y0: y, t0: tps, ppu: Math.max(50, Math.abs(y1 - y2) * 10), tire: 0 };
        return true;
      }
      return false;
    },
    glisser(x: number, y: number) {
      const q = prise;
      if (!q) return;
      if (q.type === 'volant') {
        if (q.ouvert) return;
        const w = roues[q.v]!;
        const ang = Math.atan2(y - q.cy, x - q.cx), rayon = Math.hypot(x - q.cx, y - q.cy);
        let da = rayon > 14 ? Math.atan2(Math.sin(ang - q.a), Math.cos(ang - q.a)) : (x - q.x) * 0.012;
        q.a = ang;
        q.x = x;
        da = borne(da, -0.6, 0.6);
        w.cible = borne(w.cible - da, -QUART - 0.05, QUART + 0.05);
        if (Math.abs(w.cible) >= QUART) {
          q.ouvert = true;
          w.tenu = false;
          void ouvrirVolant(q.v, Math.sign(w.cible));
        }
        return;
      }
      if (q.type === 'panneau') {
        q.bouge = Math.max(q.bouge, Math.abs(y - q.y0));
        mac.panneau.angle = borne(q.a0 + ((y - q.y0) / q.hpx) * Math.PI, -0.15, Math.PI + 0.15);
        return;
      }
      q.tire = borne((y - q.y0) / q.ppu, 0, 0.09);
      mac.chaine.poignee.position.y = poigneeY - q.tire;
      mac.chaine.brins.scale.y = 1 + q.tire * 1.2;
    },
    lacher(x: number, y: number) {
      const q = prise;
      prise = null;
      if (!q) return;
      const bref = performance.now() - q.t0 < 450;
      if (q.type === 'volant') {
        if (q.ouvert) return;
        const w = roues[q.v]!;
        w.tenu = false;
        if (bref && Math.hypot(x - q.x0, y - q.y0) < 10) { w.angle = w.cible = 0; void tournerSeul(q.v); return; }
        gsap.to(w, { angle: 0, duration: m.calme ? 0.05 : 0.7, ease: 'elastic.out(1,.5)' });
        return;
      }
      if (q.type === 'panneau') {
        if (q.bouge < 8 && bref) return retourner();
        const vers = mac.panneau.angle > Math.PI / 2;
        if (vers === panneauRetourne) {
          gsap.to(mac.panneau, { angle: vers ? Math.PI : 0, duration: 0.5, ease: 'back.out(1.5)' });
          son.volet(true);
        } else retourner(vers);
        return;
      }
      gsap.to(mac.chaine.poignee.position, { y: poigneeY, duration: 0.6, ease: 'elastic.out(1,.35)' });
      gsap.to(mac.chaine.brins.scale, { y: 1, duration: 0.6, ease: 'elastic.out(1,.35)' });
      if (q.tire > 0.035 || (bref && Math.abs(y - q.y0) < 10)) void tirer();
    },
  });
  const fmt = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')} graduation${n >= 2 ? 's' : ''}`;

  // ── chaque image
  ctx.chaque((dt, t) => {
    if (!ctx.face.visible) return;
    const yaw = m.vue().yaw, yv = borne((yaw - yawPrec) / Math.max(dt, 1e-3), -8, 8);
    yawPrec = yaw;
    // café qui se balance
    for (const b of mac.ballons) {
      const c = borne(-yv * 0.035, -0.3, 0.3);
      b.vt.x += ((c - b.tilt.x) * 70 - b.vt.x * 3.4) * dt;
      b.vt.y += (-b.tilt.y * 70 - b.vt.y * 3.4) * dt;
      b.tilt.x = borne(b.tilt.x + b.vt.x * dt, -0.32, 0.32);
      b.tilt.y = borne(b.tilt.y + b.vt.y * dt, -0.32, 0.32);
      b.u.uNiv.value = Math.max(0, b.niv) * G;
      b.u.uTilt.value.copy(b.tilt);
      b.u.uT.value = t;
      b.liquide.visible = b.niv > 0.01;
    }
    // Iris flotte, dodeline, ouvre un pétale par graduation
    const nT = T_BALLON.niv;
    const yo = niveau(T_BALLON) + Math.sin(t * 1.7) * 0.0018 - vis.soupir * 0.012;
    mac.iris.position.y = yo;
    mac.iris.rotation.z = T_BALLON.tilt.x * 0.9 + Math.sin(t * 1.1) * 0.05 * (1 - vis.eclos * 0.6);
    mac.iris.rotation.x = -T_BALLON.tilt.y * 0.9 + vis.soupir * 0.25;
    mac.fleur.position.y = vis.eclos * ENVOL;
    mac.fleur.scale.setScalar(1 + vis.eclos * 0.7);
    mac.tige.scale.y = Math.max(0.0001, vis.eclos * ENVOL);
    mac.tige.visible = vis.eclos > 0.01;
    mac.petales.forEach((pe, i) => {
      const k = Math.max(borne(nT - i, 0, 1), vis.eclos) * (1 - vis.soupir * 0.35);
      const cible = -0.12 + k * 1.28 + (vis.eclos > 0.5 ? Math.sin(t * 2 + i) * 0.04 : 0);
      petalesV[i]! += ((cible - pe.rotation.x) * 220 - petalesV[i]! * 16) * dt;
      pe.rotation.x += petalesV[i]! * dt;
    });
    const grad = Math.floor(nT + 1e-3);
    if (grad > gradPrec && grad <= 8 && !spectacle) { son.petale(grad - 1); etincelle(ou(mac.fleur, new Vector3(0, 0.03, 0)), 3, ['#ffd0d8', '#ffffff']); vibrer(7); }
    gradPrec = grad;
    // clochettes : le cœur d’Iris pousse la perle
    const coeur = yo + vis.eclos * ENVOL + COEUR * (1 + vis.eclos * 0.7) + 0.0085;
    mac.clochettes.forEach((c, i) => {
      const y = Math.max(c.repos, coeur);
      c.perle.position.y = y;
      c.fil.scale.y = Math.max(0.001, 0.6 - y);
      if (coeur >= c.repos - 0.0004 && !touche[i]) {
        touche[i] = true;
        son.clochette(i ? 5 : 4);
        vibrer(i ? [30, 40, 14] : 14);
        gsap.fromTo(c.cloche.rotation, { z: 0.55 }, { z: 0, duration: 1.8, ease: 'elastic.out(1,.18)' });
        etincelle(ou(c.g, new Vector3(0, -0.02, 0)), 10, ['#ffc152', '#fff0c0']);
        if (i === 0 && etat.clochette4) gsap.to(c, { acquise: 1, duration: 0.5 });
      } else if (coeur < c.repos - 0.012) touche[i] = false;
      c.mat.emissiveIntensity = c.acquise * (0.55 + Math.sin(t * 2.4 + i) * 0.12);
      c.lueur.material.uniforms.o!.value = c.acquise * 0.45;
    });
    // braises
    mac.braises.forEach((b, i) => {
      const f = 0.82 + Math.sin(t * 7.3 + i * 2.1) * 0.12 + Math.sin(t * 13.1 + i) * 0.08;
      b.mat.emissiveIntensity = b.allume * 1.5 * f;
      b.mat.color.setRGB(0.55 + 0.45 * b.allume, 0.5 + 0.5 * b.allume, 0.55 + 0.45 * b.allume);
      b.lueur.material.uniforms.o!.value = b.allume * 0.65 * f;
      b.flamme.visible = b.allume > 0.02;
      b.flamme.scale.set(b.allume * (0.9 + Math.sin(t * 17 + i * 3) * 0.1), b.allume * (0.85 + Math.sin(t * 11.3 + i) * 0.2 + Math.sin(t * 23 + i * 2) * 0.08), b.allume);
      b.flamme.rotation.z = Math.sin(t * 5 + i) * 0.12;
    });
    // la chaîne clignote quand il ne reste qu'elle
    const cl = bloque(etat) && !occupe && !spectacle ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
    mac.chaine.mat.emissiveIntensity = cl * 0.9;
    mac.chaine.lueur.material.uniforms.o!.value = cl * 0.7;
    // panneau
    if (!aRetourne && ouvert && !occupe && !spectacle && !prise && p.etape >= 1 && (sansRetourner += dt) > 35) {
      sansRetourner = 0;
      son.volet();
      gsap.timeline().to(mac.panneau, { angle: 0.32, duration: 0.25, ease: 'power2.out' }).to(mac.panneau, { angle: 0, duration: 0.9, ease: 'elastic.out(1,.3)' });
    }
    mac.panneau.pivot.rotation.x = mac.panneau.angle;
    // volants : crans durs, la croix saute de cran en cran
    roues.forEach((w, i) => {
      if (w.tenu) w.angle += (w.cible - w.angle) * (1 - Math.exp(-dt * 30));
      const cran = Math.round(w.angle / ENCOCHE);
      const affiche = cran * ENCOCHE + (w.angle - cran * ENCOCHE) * 0.3;
      mac.volants[i]!.croix.rotation.z = affiche;
      if (cran !== w.cran) {
        son.cran(Math.abs(cran));
        if (w.tenu) vibrer(8);
        w.cran = cran;
      }
    });
    // roues dorées
    mac.engrenages.forEach((o, i) => { o.rotation.z += vis.engrenage * dt * (i % 2 ? -1.7 : 1) * (i > 1 ? 1.8 : 1); });
    // vapeur
    for (const b of mac.bouffees) {
      if (!b.o.visible) continue;
      b.vie -= dt;
      if (b.vie <= 0) { b.o.visible = false; continue; }
      const k = b.vie / b.duree;
      b.o.position.addScaledVector(b.v, dt);
      b.v.multiplyScalar(Math.exp(-dt * 0.6));
      b.o.scale.setScalar(b.taille * (0.45 + (1 - k) * 1.6));
      b.o.quaternion.copy(m.cam.quaternion);
      (b.o.material as { opacity: number }).opacity = Math.sin(Math.PI * Math.min(1, (1 - k) * 1.4)) * 0.6 * Math.min(1, k * 3);
    }
    // bulles
    for (const b of mac.bulles) {
      if (b.vie === 0 && !b.o.visible) continue;
      b.vie += dt;
      if (b.vie < 0) continue;
      b.o.visible = true;
      b.o.position.y += b.v * dt;
      b.o.position.x += Math.sin(t * 9 + b.v * 40) * 0.0004;
      if (b.o.position.y > niveau(mac.ballons[b.ballon]!) - 0.003) {
        b.o.visible = false;
        b.vie = 0;
        if (Math.random() < 0.25) son.bulle();
      }
    }
    a.image(dt);
  });

  // ── le grand final
  const gagner = async () => {
    if (spectacle) return;
    spectacle = true;
    p.etape = 2;
    sauver();
    montrerUI(false);
    ctx.peutReculer(false);
    const lent = !m.calme, P_ = (ms: number) => pause(lent ? ms : 30);
    const tasse = ou(T_BALLON.g, new Vector3(0, HAUT_VERRE, 0));
    m.bella.follow(tasse, 14);
    // la seconde clochette sonne ; un silence ; puis tout s'éveille
    await P_(1100);
    son.clochette(4);
    son.clochette(5, 0.18);
    mac.clochettes.forEach((c) => { gsap.to(c, { acquise: 1, duration: 0.4 }); gsap.fromTo(c.cloche.rotation, { z: -0.5 }, { z: 0, duration: 1.8, ease: 'elastic.out(1,.18)' }); });
    await P_(700);
    m.sfx.light();
    m.secouer(0.25);
    mac.braises.forEach((b, i) => { gsap.to(b, { allume: 1, duration: 0.3, delay: i * 0.08 }); m.fx.spark(ou(b.g), 12, new Vector3(0, 1, 0.4), 1.6, 0.8); });
    // Iris s'épanouit au-dessus du bord
    gsap.to(vis, { eclos: 1, duration: lent ? 1.8 : 0.01, ease: 'back.out(1.4)' });
    for (let i = 0; i < 8; i++) son.petale(i, 0.1 + i * 0.09);
    for (let i = 0; i < 6; i++) setTimeout(() => m.fx.spark(ou(mac.fleur, new Vector3(0, 0.03, 0)), 8, new Vector3(0, 1, 0.5), 1.4, 1, ['#ffd0d8', '#ffffff', '#ffc152'], 0.04, 0.9), i * 220);
    vibrer([30, 40, 14]);
    await P_(1700);
    // les ballons chantent en vapeur
    son.choeur();
    gsap.to(vis, { engrenage: 5, duration: 0.6 });
    mac.ballons.forEach((b, i) => {
      if (i === T) return;
      for (let k = 0; k < 5; k++) setTimeout(() => vapeur(local(b.sortie), 2, 0.08, 0.5), i * 280 + k * 260);
      setTimeout(() => { b.vt.x += 1.5; bulles(i, 8); }, i * 280);
    });
    await P_(1500);
    // la mousse monte et dessine une tête de chat
    mac.mousse.visible = true;
    son.plop();
    bulles(T, 14);
    gsap.fromTo(mac.mousse.scale, { x: 0.4, y: 0.01, z: 0.4 }, { x: 1, y: 1, z: 1, duration: lent ? 1.3 : 0.01, ease: 'elastic.out(1,.45)' });
    m.fx.snow(ou(mac.mousse, new Vector3(0, 0.05, 0.05)), 10, 0.5, 0.6, 0.025, 0.05);
    await P_(1500);
    m.say('Tiens. Ça ressemble à quelqu’un.', 3);
    await P_(1400);
    // Bella trempe une patte, et le regrette
    await patte(lent);
    gsap.to(vis, { engrenage: 0.6, duration: 2 });
    await P_(600);
    // le volant 3 se dévisse seul
    await devisser(lent);
    m.rafraichir();
    await finirPli({
      ctx, piece: mac.piece, depart: new Vector3(XV[2]!, YV + 0.01, ZV + 0.11), niche,
      remarque: 'Tiens. Il reste un volant.', titre: 'Deuxième pli', ligne: 'La chaleur est dépliée.', auRevoir: 'Le café, très peu pour moi.',
    });
    spectacle = false;
    ctx.peutReculer(true);
  };

  const patte = async (lent: boolean) => {
    const g = construirePatte();
    ctx.face.add(g);
    const x = 0.012, z = ZB + 0.075, haut = 1.25, bain = HAUT_VERRE + 0.07;
    g.position.set(x, haut, z);
    g.rotation.set(0.25, 0, -0.08);
    m.bella.follow(ou(mac.mousse, new Vector3(0, 0.06, 0)), 8);
    m.sfx.mrr();
    if (!lent) { g.removeFromParent(); m.say('Beurk. C’est mouillé, le café.', 3.4); return; }
    await new Promise<void>((fin) => gsap.to(g.position, { y: bain + 0.06, duration: 0.9, ease: 'power2.inOut', onComplete: fin }));
    await pause(250);
    await new Promise<void>((fin) => gsap.to(g.position, { y: bain, duration: 0.18, ease: 'power2.in', onComplete: fin }));
    son.plop();
    gsap.fromTo(mac.mousse.scale, { y: 0.8, x: 1.08 }, { y: 1, x: 1, duration: 0.6, ease: 'elastic.out(1,.35)' });
    await pause(320);
    m.bella.startle(0.7);
    m.say('Beurk. C’est mouillé, le café.', 3.4);
    await new Promise<void>((fin) => gsap.to(g.position, { y: bain + 0.2, duration: 0.25, ease: 'power2.out', onComplete: fin }));
    son.secoue();
    const tl = gsap.timeline();
    for (let k = 0; k < 7; k++) tl.to(g.rotation, { z: k % 2 ? -0.5 : 0.35, duration: 0.07 });
    tl.to(g.rotation, { z: -0.08, duration: 0.15 });
    for (let k = 0; k < 5; k++) setTimeout(() => m.fx.spark(ou(g), 6, new Vector3((k % 2 ? 1 : -1) * 0.8, 0.4, 0.6), 1.6, 0.7, ['#7d4630', '#c98a5a', '#fff1dc'], 0.035, 0.6), k * 80);
    await pause(700);
    await new Promise<void>((fin) => gsap.to(g.position, { y: haut, duration: 0.6, ease: 'power2.in', onComplete: fin }));
    g.removeFromParent();
  };

  const devisser = async (lent: boolean) => {
    const v = mac.volants[2]!, w = roues[2]!;
    m.bella.follow(ou(v.croix), 4);
    son.prise();
    const tours = { a: 0 };
    let dernierCran = 0;
    vapeur(ou(v.croix), 2, 0.05, 0.2);
    await new Promise<void>((fin) => gsap.to(tours, {
      a: Math.PI * 6, duration: lent ? 1.6 : 0.01, ease: 'power1.in',
      onUpdate: () => {
        w.angle = tours.a;
        v.g.position.z = ZV + (tours.a / (Math.PI * 6)) * 0.11;
        v.corps.rotation.y = Math.sin(tours.a * 2) * 0.05;
        const c = Math.floor(tours.a / (Math.PI / 4));
        if (c !== dernierCran) { dernierCran = c; son.cran(c % 12); }
      },
      onComplete: fin,
    }));
    son.bouchon();
    vibrer(20);
    vapeur(ou(v.croix), 6, 0.07, 0.3);
    m.fx.snow(ou(v.croix), 8, 0.6, 0.6, 0.03, 0.04);
    gsap.to(v.croix.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.25, ease: 'back.in(2)', onComplete: () => { v.croix.visible = false; } });
    gsap.to(v.corps.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: 0.25, ease: 'back.in(2)' });
    v.cible.removeFromParent();
    await pause(lent ? 450 : 20);
    v.corps.rotation.set(0, 0, 0);
    v.corps.scale.setScalar(SV);
  };

  // ── mode d'emploi, entrée, sortie
  const emploi = (neige: boolean) =>
    plaque({
      titre: 'Pli 2', bouton: 'C’est parti', neige, calme: m.calme,
      lignes: [...CONSIGNE],
      souffle: () => {
        m.sfx.start();
        const tt = performance.now();
        if (tt - dernierSouffle < 110) return;
        dernierSouffle = tt;
        m.sfx.snow();
      },
      surFerme: () => {
        m.sfx.start();
        m.sfx.knock();
        if (p.etape >= 1) return;
        p.etape = 1;
        sauver();
        setTimeout(() => m.say('Quatre braises. Pas une de plus. Réfléchis avant de tourner.', 5), 500);
      },
    });

  m.rafraichir();
  console.info('pli 2 monté en', Math.round(performance.now() - t0), 'ms');

  return {
    entrer() {
      ouvert = true;
      // Pli rouvert seul juste après le chargement : l'arrivée de la boîte peut écraser le gros plan.
      if (performance.now() - t0 < 8000) setTimeout(() => { if (ouvert) void m.approcher(1); }, 1700);
      if (p.termine) { m.say(pick(['Déjà déplié. Iris fait la belle.', 'Le café a refroidi. La chaleur, non.']), 4); return; }
      if (p.etape >= 2) { void gagner(); return; }
      montrerUI(true);
      if (p.etape < 1) setTimeout(() => emploi(true), 300);
      else setTimeout(() => m.say(etat.braises < BRAISES || etat.clochette4 ? 'Te revoilà. Le café n’a pas bougé.' : 'Te revoilà. Quatre braises, une fleur, à toi.', 4), 400);
    },
    sortir() {
      ouvert = false;
      prise = null;
      montrerUI(false);
    },
  };
}
