import './jour25.css';
import gsap from 'gsap';
import * as THREE from 'three';
import type { Contexte, Episode } from '@/episodes/types';
import { geometriePiece } from '@/monde/pieces';
import { mat } from '@/monde/material';
import PERSO from '@/personnalisation.json';
import { aides, elem, pause } from '../commun/ui';
import { plaque } from '../commun/plaque';
import {
  CARESSE_PX, CARESSES, complet, CRANS, DEPART, echanger, ecart, gagne, INDICES, message, NOMS, prochainCoup, relire, retouches, tourner,
  type Coup, type Emplacements, type NomPiece, type Sens,
} from './regles';
import { BAL, cible, construireTheatre, S, slotX, slotZ, SOL, ZT } from './theatre';
import { LEVE, U0, U1, V1 } from './toile';
import { sons } from './son';
import { jouerFinal, type Final } from './final';
import { Sauvegarde } from '@/etat/sauvegarde';
import { enregistrerConsigne } from '../commun/plaque';

/** Mode d’emploi du pli, relisible à tout moment (bouton « ? »). */
const CONSIGNE = ['Utiliser ce qui reste.', 'Les pièces en trop se posent sur les socles. Touche un socle : il tourne d’un cran.'] as const;
enregistrerConsigne(25, 'Pli 5', CONSIGNE);

export default function creer(): Episode {
  let api: ReturnType<typeof monter> | null = null;
  return {
    monter(ctx) {
      const t0 = performance.now();
      api = monter(ctx);
      if (import.meta.env.MODE !== 'production') (window as unknown as { __pli5ms: number }).__pli5ms = performance.now() - t0;
    },
    entrer: () => api?.entrer(),
    sortir: () => api?.sortir(),
  };
}

/** Face (et niche de secours) de chaque pièce en trop. */
const FACE: Record<NomPiece, number> = { chalet: 0, volant: 1, disque: 2, lanterne: 3 };
/** Jour d’où vient chaque pièce en trop. */
const JOUR: Record<NomPiece, 21 | 22 | 23 | 24> = { chalet: 21, volant: 22, disque: 23, lanterne: 24 };
const NOM_JOLI: Record<NomPiece, string> = { chalet: 'le chalet', volant: 'le volant', disque: 'le disque', lanterne: 'la lanterne' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function monter(ctx: Contexte) {
  const m = ctx.monde, p = ctx.progression, racine = ctx.face;
  const D = relire(p.donnees, p.termine ? 4 : p.etape);
  let etape = p.termine ? 4 : D.etape;
  let e: Emplacements = D.emplacements, crans = D.crans, caresses = D.caresses, indices = D.indices;
  const angles = crans.map((k) => k * 45);
  let actif = false, occupe = false, sens: Sens = 'exacte', finale: Final | null = null;
  const son = sons(m);
  const duree = (s: number) => (m.calme ? 0 : s);
  const attendre = (ms: number) => pause(m.calme ? Math.min(ms, 120) : ms);
  const sauver = () => {
    p.etape = Math.min(etape, 3);
    Object.assign(p.donnees, { emplacements: e, crans, caresses, indices });
    ctx.sauver();
  };

  // ── le théâtre, rangé dans la boîte tant que le pli n'est pas ouvert
  const th = construireTheatre(m, racine);
  const toile = th.toile;
  const porte = new THREE.Group();
  porte.name = 'pli5:bella';
  racine.add(porte);
  const nid = m.bella.root.parent!;
  const matPiece = mat({ kind: 'gouache', ss: 0.06, bump: 0.004, facet: 0.1, rim: 0.7 });
  const pieces = new Map<NomPiece, THREE.Mesh>();
  const piece = (n: NomPiece) => {
    let o = pieces.get(n);
    if (!o) {
      o = new THREE.Mesh(geometriePiece(n), matPiece);
      o.castShadow = o.receiveShadow = true;
      o.scale.setScalar(S);
      o.name = `pli5:${n}`;
      pieces.set(n, o);
    }
    return o;
  };
  const slotDe = (n: NomPiece) => e.indexOf(n);
  const enPlace = (i: number) => {
    const n = e[i];
    if (!n) return;
    const o = piece(n);
    th.socles[i]!.plateau.add(o);
    o.position.set(0, 0.026, 0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(S);
    o.visible = true;
    tagPiece(o, i);
  };
  const tagPiece = (o: THREE.Mesh, i: number) => {
    o.userData.tag = `ep:25:piece:${i}`;
    let c = o.userData.cible as THREE.Mesh | undefined;
    if (!c) {
      const h = (o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox!)).max.y;
      c = cible(new THREE.CylinderGeometry(22, 22, h + 10, 12).translate(0, h / 2, 0), o, '');
      o.userData.cible = c;
    }
    c.userData.tag = `ep:25:piece:${i}`;
    m.rafraichir();
  };

  // ── les quatre restes, dans leurs niches (ou gardés par Bella)
  interface Niche { objet: THREE.Object3D; fabrique: boolean; carte?: THREE.Mesh; prise: THREE.Mesh; base: THREE.Euler; w: number; vw: number }
  const niches = new Map<NomPiece, Niche>();
  const carte = () => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff3df'; g.beginPath(); g.roundRect(6, 6, 244, 148, 14); g.fill();
    g.strokeStyle = '#b8283a'; g.lineWidth = 4; g.setLineDash([10, 7]); g.beginPath(); g.roundRect(16, 16, 224, 128, 10); g.stroke();
    g.fillStyle = '#43285f'; g.font = '600 34px Grenze, serif'; g.textAlign = 'center';
    g.fillText('Bella', 128, 66); g.fillText('l’avait gardée', 128, 106);
    g.fillStyle = '#b8283a';
    for (const [x, y, s] of [[214, 128, 7], [40, 132, 5]] as const) { g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0, 7); g.fill(); for (const [a, b] of [[-1, -1.3], [-0.35, -1.9], [0.35, -1.9], [1, -1.3]]) { g.beginPath(); g.ellipse(x + a! * s, y + b! * s, s * 0.35, s * 0.45, 0, 0, 7); g.fill(); } }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }));
    o.castShadow = true;
    return o;
  };
  // Une pièce n’est « en trop » qu’une fois son pli fini : avant, elle sert encore à son mécanisme
  // (le volant du 22 est l’une des roues). On relit la partie, sans rien y écrire ; à défaut de
  // stockage, une pièce rangée dans sa niche est posée sur sa face.
  const rangee = (n: NomPiece, reel: THREE.Object3D | undefined) => {
    if (!reel || !reel.visible) return false;
    if (new Sauvegarde().partie.episodes[JOUR[n]]?.termine) return true;
    return m.box.faces.some((f) => f.group === reel.parent);
  };
  const trouverNiches = () => {
    for (const n of NOMS) {
      if (slotDe(n) >= 0) continue;
      const vu = niches.get(n), reel = m.scene.getObjectByName(`piece:${n}`), dispo = rangee(n, reel);
      if (vu && !vu.fabrique) continue;
      if (vu && vu.fabrique && !dispo) continue;
      if (vu) { vu.objet.removeFromParent(); vu.carte?.removeFromParent(); vu.prise.removeFromParent(); }
      let objet: THREE.Object3D, fabrique = false, c: THREE.Mesh | undefined;
      if (reel && dispo) objet = reel;
      else {
        // Jour pas joué : la pièce attend au pied de sa face, avec sa carte.
        fabrique = true;
        const k = FACE[n], a = (k * Math.PI) / 2, nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
        const o = new THREE.Mesh(geometriePiece(n), matPiece);
        o.castShadow = true;
        o.scale.setScalar(0.0046);
        o.position.set(nx * 1.48 + tx * 0.62, -0.012, nz * 1.48 + tz * 0.62);
        o.rotation.y = a + 0.5;
        o.name = `pli5:garde:${n}`;
        racine.add(o);
        c = carte();
        c.position.set(nx * 1.5 + tx * 0.36, 0.05, nz * 1.5 + tz * 0.36);
        c.rotation.set(-0.25, a + 0.25, 0.08);
        racine.add(c);
        objet = o;
      }
      const w = objet.getWorldPosition(V()), l = racine.worldToLocal(w.clone());
      const prise = cible(new THREE.SphereGeometry(0.3, 10, 8), racine, `ep:25:niche:${n}`);
      prise.position.copy(l).add(V(0, 0.12, 0));
      niches.set(n, { objet, fabrique, carte: c, prise, base: objet.rotation.clone(), w: 0, vw: 0 });
    }
    m.rafraichir();
  };

  // ── Bella sur la scène
  type Lieu = 'coin' | 'balancoire' | 'spectatrice';
  const LIEUX: Record<Exclude<Lieu, 'balancoire'>, { p: THREE.Vector3; r: number; s: number }> = {
    coin: { p: V(0.8, SOL, 0.6), r: -0.55, s: 0.82 },
    spectatrice: { p: V(0.9, SOL, 0.7), r: Math.PI + 0.4, s: 0.66 },
  };
  let lieuBella: Lieu | 'nid' = 'nid';
  const bellaIci = () => {
    const r = m.bella.root;
    if (r.parent !== porte) { porte.add(r); r.position.set(0, 0, 0); r.rotation.set(0, 0, 0); }
  };
  const placerBella = (l: Lieu) => {
    bellaIci();
    lieuBella = l;
    if (l === 'balancoire') {
      th.assise.add(porte);
      porte.position.set(0, 0, 0);
      porte.rotation.set(0, sens === 'exacte' ? Math.PI / 2 : -Math.PI / 2, 0);
      porte.scale.setScalar(0.74);
    } else {
      racine.add(porte);
      porte.position.copy(LIEUX[l].p);
      porte.rotation.set(0, LIEUX[l].r, 0);
      porte.scale.setScalar(LIEUX[l].s);
    }
  };
  /** Bond en arc jusqu'à un lieu. */
  const bondir = async (l: Lieu, haut = 0.7) => {
    bellaIci();
    const de = porte.getWorldPosition(V()), r0 = porte.rotation.y, s0 = porte.scale.x;
    racine.attach(porte);
    const a = racine.worldToLocal(de.clone());
    placerBella(l);
    const b = porte.getWorldPosition(V()), q1 = porte.quaternion.clone(), s1 = porte.scale.x;
    racine.attach(porte);
    const bl = racine.worldToLocal(b.clone()), q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r0, 0));
    const qf = porte.quaternion.clone();
    porte.position.copy(a);
    porte.scale.setScalar(s0);
    if (m.calme) { placerBella(l); return; }
    m.bella.sqV -= 2.4;
    son.souffle(0.4, 0.06);
    await attendre(160);
    const o = { u: 0 };
    await new Promise<void>((fin) => gsap.to(o, {
      u: 1, duration: 0.62, ease: 'power1.inOut',
      onUpdate: () => {
        porte.position.lerpVectors(a, bl, o.u);
        porte.position.y += Math.sin(o.u * Math.PI) * haut;
        porte.quaternion.slerpQuaternions(q0, qf, Math.min(1, o.u * 1.4));
        porte.scale.setScalar(s0 + (s1 - s0) * o.u);
      },
      onComplete: () => fin(),
    }));
    void q1;
    placerBella(l);
    m.bella.sqV -= 3;
    son.bois(0, 0.25);
    m.fx.snow(porte.getWorldPosition(V()), 4, 0.5, 0.6, 0.04, 0.1);
  };

  // ── état de la scène selon l'étape
  const lampe = { v: 0 };
  const allumerLampe = (v: number) => {
    lampe.v = v;
    toile.lampe = v;
    th.verre.emissiveIntensity = v * 2.2;
    th.halo.material.uniforms.o!.value = v * 0.55;
    th.lueur.intensity = v * 2.2;
    (th.faisceau.material as THREE.ShaderMaterial).uniforms.o!.value = v;
    th.toileM.emissiveIntensity = v * 0.9;
    toile.balancoire.vu = v;
    toile.sale = true;
  };
  const poserOmbres = () => { for (let i = 0; i < 4; i++) toile.poser(i, e[i] ?? null, angles[i]!); };
  const ouvrirTheatre = () => {
    th.etat.couvercle = 1; th.etat.plateau = 1;
    th.poser();
  };
  // Reconstitution de l'état sauvegardé
  if (etape >= 1) ouvrirTheatre();
  if (etape >= 3) {
    const g = gagne(e, crans);
    sens = g || 'exacte';
    toile.sens = sens === 'exacte' ? 1 : -1;
    toile.vivant = 1;
    toile.texte = 1;
  }
  if (etape >= 2) allumerLampe(1);
  // Les pièces se sculptent après le montage (le montage doit rester rapide).
  const sculpter = async () => {
    for (const n of NOMS) { await pause(0); piece(n); }
    for (let i = 0; i < 4; i++) enPlace(i);
    poserOmbres();
  };
  if (etape >= 1) setTimeout(() => void sculpter(), 30);
  for (let i = 0; i < 4; i++) th.socles[i]!.plateau.rotation.y = (angles[i]! * Math.PI) / 180;

  // ── interface : aides, clavier, bouton « Revoir »
  const clavier = elem('<div id="pli5-clavier" role="group" aria-label="Le théâtre d’ombres"></div>');
  const revoir = elem<HTMLButtonElement>('<button type="button" id="pli5-revoir" class="planchette" hidden>Revoir la nuit</button>');
  const voixMessage = elem('<div id="pli5-message" class="pli5-lecteur" aria-live="polite"></div>');
  const aide = aides({
    monde: m, textes: INDICES, vus: indices,
    surVu: (n) => { indices = n; sauver(); },
    laisserFaire: () => laisserFaire(),
  });
  const majClavier = () => {
    const b: string[] = [];
    if (etape === 1) {
      for (const n of DEPART) if (slotDe(n) < 0) b.push(`<button type="button" class="planchette" data-a="poser" data-n="${n}">Poser ${NOM_JOLI[n]}</button>`);
      b.push('<button type="button" class="planchette" data-a="chaine">Tirer la chaînette</button>');
    } else if (etape === 2) {
      for (let i = 0; i < 4; i++) {
        b.push(`<button type="button" class="planchette" data-a="tourner" data-i="${i}">Tourner ${NOM_JOLI[e[i]!]} (socle ${i + 1})</button>`);
        if (i < 3) b.push(`<button type="button" class="planchette" data-a="echanger" data-i="${i}">Échanger les socles ${i + 1} et ${i + 2}</button>`);
      }
    } else if (etape === 3 && !finale) b.push('<button type="button" class="planchette" data-a="caresser">Caresser l’ombre (flèches)</button>');
    else if (finale) b.push('<button type="button" class="planchette" data-a="secouer">Secouer le globe</button>');
    clavier.innerHTML = b.join('');
  };
  clavier.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest('button');
    if (!t || !actif) return;
    m.sfx.start();
    const a = t.dataset.a, i = Number(t.dataset.i);
    if (a === 'poser') void prendre(t.dataset.n as NomPiece);
    if (a === 'chaine') void tirer();
    if (a === 'tourner') void tournerSocle(i, 1);
    if (a === 'echanger') void echangerSocles(i, i + 1);
    if (a === 'caresser') void caresserAuto(1);
    if (a === 'secouer') finale?.secouer(1);
  });
  revoir.addEventListener('click', () => { m.sfx.start(); lancerFinal(true); });

  // ── étape 0 : la boîte s'ouvre sur une scène vide
  const ouvrir = async () => {
    occupe = true;
    ctx.peutReculer(false);
    await m.cadrer({ yaw: 0, k: m.portrait() ? 1.0 : 0.92, y: 0.75, pitch: 0.3, duree: 1.2 });
    m.bella.follow(m.box.yaw.localToWorld(V(0, 2.3, 1.3)), 1.6);
    son.declic();
    await attendre(260);
    son.declic();
    m.secouer(0.4);
    await attendre(500);
    // Bella descend du couvercle et s'installe dans le coin de la scène
    await bondir('coin', 0.55);
    const o = { u: 0 };
    son.bois(0, 0.6);
    if (!m.calme) for (let i = 0; i < 6; i++) m.fx.snow(m.box.yaw.localToWorld(V(-0.9 + i * 0.36, 2.5, 0.2)), 4, 1.4, 0.6, 0.08, 0.3);
    await new Promise<void>((fin) => gsap.to(o, { u: 1, duration: duree(1.5), ease: 'back.out(1.15)', onUpdate: () => { th.etat.couvercle = o.u; th.poser(); }, onComplete: () => fin() }));
    m.sfx.thump();
    m.secouer(0.8);
    m.fx.snow(m.box.yaw.localToWorld(V(0, 2.1, -1.5)), 22, 2, 0.8, 0.12, 0.9);
    await attendre(200);
    const q = { u: 0 };
    son.souffle(1.2, 0.08);
    gsap.to(q, { u: 1, duration: duree(1.3), ease: 'power3.out', onUpdate: () => { th.etat.plateau = q.u; th.poser(); } });
    th.socles.forEach((s, i) => {
      s.groupe.scale.setScalar(m.calme ? 1 : 0.001);
      gsap.to(s.groupe.scale, { x: 1, y: 1, z: 1, duration: duree(0.7), delay: duree(0.7 + i * 0.12), ease: 'elastic.out(1,.45)', onStart: () => son.tinter(72 + i * 3, 0.1) });
    });
    th.bal.rotation.x = m.calme ? 0 : -1.2;
    gsap.to(th.bal.rotation, { x: 0, duration: duree(2.2), delay: duree(0.9), ease: 'elastic.out(1,.3)' });
    await attendre(1600);
    etape = 1;
    sauver();
    occupe = false;
    plaque({
      titre: 'Pli 5', lignes: [...CONSIGNE], bouton: 'C’est parti', neige: true, calme: m.calme,
      souffle: () => { m.sfx.start(); m.sfx.snow(); },
      surFerme: () => {
        m.sfx.knock();
        ctx.peutReculer(true);
        m.reculer();
        montrerUI();
        setTimeout(() => m.say('Les pièces en trop attendent au pied des faces. Touche-les, elles iront sur scène.', 5.5), 700);
        if ([...niches.values()].some((n) => n.fabrique)) setTimeout(() => m.say('J’en avais gardé une ou deux. Au chaud.', 4.5), 6200);
      },
    });
  };

  // ── étape 1 : glisser les restes sur les socles
  const enVol = new Set<NomPiece>();
  const prendre = async (n: NomPiece, vers?: number) => {
    if (etape !== 1 || occupe || enVol.has(n) || slotDe(n) >= 0) return;
    const ni = niches.get(n);
    if (!ni) return;
    let i = vers ?? DEPART.indexOf(n);
    if (e[i] || [...enVol].some((x) => (x as unknown) === i)) i = [0, 1, 2, 3].find((k) => !e[k])!;
    if (i === undefined) return;
    e = [...e];
    e[i] = n;
    crans = [...crans]; crans[i] = 0; angles[i] = 0;
    th.socles[i]!.plateau.rotation.y = 0;
    enVol.add(n);
    aide.progres();
    if (ni.fabrique) setTimeout(() => m.say('Celle-là, je l’avais gardée.', 3), 200);
    await voler(n, ni, i);
    enVol.delete(n);
    sauver();
    majClavier();
    if (complet(e)) {
      th.gland.scale.setScalar(1);
      gsap.fromTo(th.gland.scale, { x: 1.6, y: 1.6, z: 1.6 }, { x: 1, y: 1, z: 1, duration: 0.9, ease: 'elastic.out(1,.3)' });
      setTimeout(() => m.say('Tout le monde est là. Tire la chaînette, ou touche la toile.', 4.5), 600);
      m.bella.follow(th.gland.getWorldPosition(V()), 2.5);
    }
  };
  /** Vol d'une pièce, de sa niche à son socle. Le chalet du 21 change de corps en route, dans un nuage. */
  const voler = async (n: NomPiece, ni: Niche, i: number) => {
    const o = ni.objet, w = o.getWorldPosition(V()), q = o.getWorldQuaternion(new THREE.Quaternion()), sw = o.getWorldScale(V());
    const de = racine.worldToLocal(w.clone()), mesh = piece(n);
    ni.prise.userData.tag = '';
    m.rafraichir();
    let vole: THREE.Object3D = mesh;
    const qr = racine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q);
    const echange = n === 'chalet' && !ni.fabrique;
    if (echange) { vole = o; racine.attach(o); }
    else { o.visible = false; racine.add(mesh); mesh.position.copy(de); mesh.quaternion.copy(qr); mesh.scale.setScalar(ni.fabrique ? 0.0046 : sw.x); }
    if (ni.carte) {
      const c = ni.carte;
      gsap.to(c.position, { y: c.position.y + 0.3, duration: duree(0.4), ease: 'power2.out' });
      gsap.to(c.rotation, { z: 2.4, x: 1, duration: duree(1.1) });
      gsap.to(c.scale, { x: 0.001, y: 0.001, z: 0.001, duration: duree(0.5), delay: duree(0.55), onComplete: () => void c.removeFromParent() });
    }
    const s0 = vole.scale.x, s1 = S, socle = th.socles[i]!;
    const but = racine.worldToLocal(socle.plateau.localToWorld(V(0, 0.026, 0)));
    const haut = de.clone().lerp(but, 0.5).add(V(0, 0.9, 0.2));
    const q0 = vole.quaternion.clone(), qf = new THREE.Quaternion();
    m.fx.spark(w, 12, V(0, 1, 0), 1.6, 0.9);
    son.vol();
    m.bella.follow(w, 1.4);
    const t = { u: 0 };
    let change = false;
    await new Promise<void>((fin) => gsap.to(t, {
      u: 1, duration: duree(1.25), ease: 'power1.inOut',
      onUpdate: () => {
        const u = t.u, v = 1 - u;
        vole.position.set(0, 0, 0).addScaledVector(de, v * v).addScaledVector(haut, 2 * u * v).addScaledVector(but, u * u);
        vole.quaternion.slerpQuaternions(q0, qf, Math.min(1, u * 1.3));
        vole.rotateY(u * Math.PI * 2);
        const sc = (echange && !change ? s0 : n === 'chalet' && echange ? s1 : s0) + 0;
        vole.scale.setScalar(change || !echange ? s0 + (s1 - s0) * u : sc);
        if (echange && !change && u > 0.45) {
          // Le chalet du village devient la pièce : un nuage de neige masque l'échange.
          change = true;
          const p = vole.getWorldPosition(V());
          m.fx.snow(p, 10, 0.7, 0.5, 0.07, 0.08);
          m.fx.spark(p, 16, V(0, 0.4, 1), 1.8, 1);
          o.visible = false;
          if (ni.objet.parent === racine) racine.remove(o);
          ranger21(o);
          racine.add(mesh);
          mesh.position.copy(vole.position);
          mesh.quaternion.copy(vole.quaternion);
          vole = mesh;
        }
        if (Math.random() < 0.35) m.fx.spark(vole.getWorldPosition(V()), 1, V(0, -0.3, 0), 0.3, 1, undefined, 0.04, 0.5);
      },
      onComplete: () => fin(),
    }));
    m.bella.follow(socle.groupe.getWorldPosition(V()), 1.2);
    enPlace(i);
    toile.poser(i, n, 0);
    gsap.fromTo(mesh.scale, { y: S * 0.7, x: S * 1.15, z: S * 1.15 }, { x: S, y: S, z: S, duration: duree(0.7), ease: 'elastic.out(1,.35)' });
    son.bois(0, 0.4);
    m.fx.spark(mesh.getWorldPosition(V()), 14, V(0, 0.8, 0.5), 1.6, 0.9);
    if ('vibrate' in navigator) navigator.vibrate(16);
  };
  /** Le chalet d'origine reste rangé (caché) dans la face du 21. */
  const ranger21 = (o: THREE.Object3D) => {
    const f = m.box.faces[0]!.group;
    f.add(o);
    o.position.set(-0.02, -0.33, -0.06);
    o.rotation.set(0, -0.35, 0);
    o.scale.setScalar(0.0068);
    o.visible = false;
  };

  // ── glisser une pièce : depuis une niche (étape 1) ou d'un socle à l'autre (étape 2)
  type Prise = { type: 'niche'; n: NomPiece; x0: number; y0: number; bouge: boolean } | { type: 'socle'; i: number; x0: number; a0: number; cran: number }
    | { type: 'porter'; i: number; o: THREE.Mesh; vers: number } | { type: 'chaine'; y0: number; tir: number };
  let prise: Prise | null = null;
  const plan = new THREE.Plane(), inv = new THREE.Matrix4();
  /** Point du plan horizontal y = h (repère de la boîte) sous le pointeur. */
  const surPlan = (x: number, y: number, h: number) => {
    const r = m.rayon(x, y).ray.clone();
    racine.updateWorldMatrix(true, false);
    inv.copy(racine.matrixWorld).invert();
    r.applyMatrix4(inv);
    plan.set(V(0, 1, 0), -h);
    return r.intersectPlane(plan, V());
  };
  const slotProche = (x: number, z: number, max = 0.24) => {
    let best = -1, d = max;
    for (let i = 0; i < 4; i++) { const dd = Math.hypot(x - slotX(i), (z - slotZ(i)) * 0.6); if (dd < d) { d = dd; best = i; } }
    return best;
  };
  /** Un geste arrivé pendant une animation : la cible frémit quand même, pour dire « attends ». */
  const refus = (nom: string) => {
    const [type, arg] = nom.split(':'), i = Number(arg);
    const o = type === 'socle' ? th.socles[i]?.groupe : type === 'piece' && e[i] ? piece(e[i]!) : type === 'niche' ? niches.get(arg as NomPiece)?.objet : type === 'chaine' ? th.gland : null;
    if (o && !gsap.isTweening(o.scale)) sautiller(o, o.scale.x);
  };
  const sautiller = (o: THREE.Object3D, s = 1) => gsap.timeline().to(o.scale, { x: 0.92 * s, y: 0.92 * s, z: 0.92 * s, duration: 0.07 }).to(o.scale, { x: 1.04 * s, y: 1.04 * s, z: 1.04 * s, duration: 0.09 }).to(o.scale, { x: s, y: s, z: s, duration: 0.1 });

  // ── étape 2 : tourner, échanger
  let enRetouche = false;
  const apres = () => {
    sauver();
    majClavier();
    aide.progres();
    poserOmbres();
    if (etape !== 2 || enRetouche || !complet(e)) return;
    const g = gagne(e, crans);
    if (g) return void gagner(g);
    const x = ecart(e, crans), best = Math.min(x.exacte, x.miroir);
    if (best < 0.2 && !rapproche) { rapproche = true; setTimeout(() => m.say('Tiens. Ça me dit quelque chose.', 3.6), 500); m.bella.earT = -0.01; }
  };
  let rapproche = false;
  // Flèches de laiton autour des socles : on voit tout de suite que ça tourne. Elles s'effacent après quelques tours.
  const texFleches = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d')!; g.translate(128, 128); g.lineCap = 'round';
    for (const a0 of [0, Math.PI]) {
      const a1 = a0 + 2.3, R = 104;
      for (const [w, col] of [[22, '#161c46'], [12, '#ffc152']] as const) {
        g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, R, a0 + 0.25, a1); g.stroke();
        g.fillStyle = col; g.beginPath();
        const x = Math.cos(a1) * R, y = Math.sin(a1) * R, tx = -Math.sin(a1), ty = Math.cos(a1), k = w === 22 ? 1.35 : 1;
        g.moveTo(x + tx * 26 * k, y + ty * 26 * k); g.lineTo(x + Math.cos(a1) * 22 * k - tx * 6, y + Math.sin(a1) * 22 * k - ty * 6); g.lineTo(x - Math.cos(a1) * 22 * k - tx * 6, y - Math.sin(a1) * 22 * k - ty * 6); g.closePath(); g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const fleches = th.socles.map((so) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texFleches, transparent: true, depthWrite: false, opacity: 0 }));
    f.position.y = 0.062; f.renderOrder = 3; f.visible = false; so.groupe.add(f); return f;
  });
  let toursFaits = 0;
  const tournerSocle = async (i: number, pas: number) => {
    if (etape !== 2 || occupe || !e[i]) return;
    toursFaits++;
    crans = tourner(crans, i, pas);
    const a0 = angles[i]!, a1 = a0 + pas * 45, o = { a: a0 };
    sautiller(th.socles[i]!.groupe);
    son.cran(crans[i]!);
    if ('vibrate' in navigator) navigator.vibrate(11);
    m.fx.spark(th.socles[i]!.groupe.getWorldPosition(V()).add(V(0, 0.08, 0)), 4, V(0, 0.6, 0.6), 1, 0.9, undefined, 0.04, 0.5);
    await new Promise<void>((fin) => gsap.to(o, { a: a1, duration: duree(0.34), ease: 'back.out(2)', onUpdate: () => { angles[i] = o.a; majAngle(i); }, onComplete: () => fin() }));
    angles[i] = crans[i]! * 45 + Math.round((a1 - crans[i]! * 45) / 360) * 360;
    angles[i] = ((angles[i]! % 360) + 360) % 360;
    majAngle(i);
    apres();
  };
  const majAngle = (i: number) => {
    th.socles[i]!.plateau.rotation.y = (angles[i]! * Math.PI) / 180;
    toile.poser(i, e[i] ?? null, angles[i]!);
  };
  const echangerSocles = async (i: number, j: number, porte?: THREE.Mesh) => {
    if (etape !== 2 || occupe || i === j || !e[i] || !e[j]) return;
    occupe = true;
    const a = piece(e[i]!), b = piece(e[j]!);
    const pa = racine.worldToLocal(a.getWorldPosition(V())), pb = racine.worldToLocal(b.getWorldPosition(V()));
    const qa = a.getWorldQuaternion(new THREE.Quaternion()), qb = b.getWorldQuaternion(new THREE.Quaternion());
    racine.attach(a); racine.attach(b);
    const ba = racine.worldToLocal(th.socles[j]!.plateau.localToWorld(V(0, 0.026, 0))), bb = racine.worldToLocal(th.socles[i]!.plateau.localToWorld(V(0, 0.026, 0)));
    const o = { u: 0 };
    await new Promise<void>((fin) => gsap.to(o, {
      u: 1, duration: duree(0.62), ease: 'power2.inOut',
      onUpdate: () => {
        const u = o.u, h = Math.sin(u * Math.PI);
        a.position.lerpVectors(porte ? a.position.clone() : pa, ba, porte ? Math.min(1, u * 1.6) : u); if (!porte) a.position.y += h * 0.32;
        b.position.lerpVectors(pb, bb, u); b.position.y += h * 0.22; b.position.z += h * 0.18;
        void qa; void qb;
      },
      onComplete: () => fin(),
    }));
    ({ e, crans } = echanger(e, crans, i, j));
    [angles[i], angles[j]] = [angles[j]!, angles[i]!];
    enPlace(i); enPlace(j);
    majAngle(i); majAngle(j);
    son.bois(0, 0.35);
    for (const k of [i, j]) gsap.fromTo(piece(e[k]!).scale, { y: S * 0.75, x: S * 1.12, z: S * 1.12 }, { x: S, y: S, z: S, duration: duree(0.6), ease: 'elastic.out(1,.35)' });
    occupe = false;
    apres();
  };

  // ── la chaînette
  const tirer = async () => {
    if (occupe) return;
    const t = { v: 0 };
    son.chainette();
    son.declic();
    gsap.timeline().to(t, { v: 0.12, duration: 0.12, ease: 'power2.out', onUpdate: () => th.tendre(t.v) }).to(t, { v: 0, duration: 0.7, ease: 'elastic.out(1.1,.3)', onUpdate: () => th.tendre(t.v) });
    if (etape === 1 && !complet(e)) {
      // la lampe grésille, pas assez de monde
      allumerLampe(0.35); setTimeout(() => allumerLampe(0), 90); setTimeout(() => allumerLampe(0.2), 180); setTimeout(() => allumerLampe(0), 260);
      m.bella.startle(0.5);
      m.say('Pas encore. Il manque du monde sur scène.', 3.6);
      echecs++;
      return;
    }
    if (etape === 1) return void allumer();
    if (etape >= 2 && !finale) {
      allumerLampe(0.6); setTimeout(() => allumerLampe(1), 80);
      if (Math.random() < 0.5) m.say('Elle tient bon, cette lampe.', 2.6);
    }
  };
  let echecs = 0;
  const vue = () => ({ yaw: 0, k: m.portrait() ? 0.84 : 0.6, y: m.portrait() ? 1.28 : 1.42, pitch: 0.17, duree: 1.3 });
  const allumer = async () => {
    occupe = true;
    etape = 2;
    sauver();
    majClavier();
    await m.cadrer(vue());
    son.lampe();
    for (const [v, t] of [[0.5, 0], [0.1, 70], [0.8, 150], [0.3, 230], [1, 320]] as const) setTimeout(() => allumerLampe(v), m.calme ? 0 : t);
    th.voile.visible = true;
    gsap.to((th.voile.material as THREE.ShaderMaterial).uniforms.o!, { value: 0.82, duration: duree(1.6) });
    await attendre(1100);
    // Bella monte sur sa balançoire, dans la lumière
    await bondir('balancoire', 0.9);
    toile.traverse = 1;
    m.bella.follow(null);
    occupe = false;
    m.say('Touche un socle : il tourne d’un cran. Glisse une pièce sur une autre pour les échanger.', 6);
  };

  // ── victoire : Bella pousse du museau les pièces mal tournées
  const gagner = async (g: Sens) => {
    occupe = true;
    sens = g;
    etape = 3;
    const coups = retouches(e, crans, g);
    aide.progres();
    sauver();
    majClavier();
    await attendre(500);
    m.bella.pet();
    son.reussite();
    if (coups.length) {
      await bondir('spectatrice', 0.8);
      for (const c of coups) await pousser(c);
    }
    else await bondir('spectatrice', 0.8);
    // la position parfaite est enregistrée
    sauver();
    toile.sens = g === 'exacte' ? 1 : -1;
    toile.traverse = 0;
    m.bella.follow(th.toileMesh.getWorldPosition(V()), 4);
    await attendre(900);
    await reveiller();
    occupe = false;
    calme3 = 0;
  };
  const pousser = async (c: Exclude<Coup, null>) => {
    const i = c.type === 'echanger' ? c.i : c.i, s = th.socles[c.type === 'echanger' ? c.j : i]!;
    const de = racine.worldToLocal(s.groupe.getWorldPosition(V())).add(V(0.02, 0, 0.3));
    const r0 = porte.rotation.y;
    gsap.to(porte.position, { x: de.x, y: SOL, z: de.z, duration: duree(0.45), ease: 'power2.inOut' });
    gsap.to(porte.rotation, { y: Math.PI, duration: duree(0.35) });
    await attendre(480);
    m.bella.follow(s.groupe.getWorldPosition(V()).add(V(0, 0.2, 0)), 1);
    gsap.timeline().to(m.bella.body.rotation, { x: 0.32, duration: duree(0.2), ease: 'power2.in' }).to(m.bella.body.rotation, { x: 0, duration: duree(0.8), ease: 'elastic.out(1,.4)' }, '+=.08');
    await attendre(200);
    son.doigt();
    // En retouche (étape 3), on rouvre l’étape 2 le temps du geste, sans rejuger l’ombre ;
    // en solution (étape 2), le coup est un coup normal et peut gagner.
    const retouche = etape === 3;
    etape = 2; occupe = false; enRetouche = retouche;
    if (c.type === 'tourner') await tournerSocle(c.i, c.pas);
    else await echangerSocles(c.i, c.j);
    enRetouche = false;
    if (retouche) { occupe = true; etape = 3; }
    void r0;
    await attendre(250);
  };

  // ── étape 3 : l'ombre s'éveille, la phrase s'écrit
  const reveiller = async () => {
    const o = { v: 0 };
    son.tinter(84, 0.08);
    await new Promise<void>((fin) => gsap.to(o, { v: 1, duration: duree(1.4), onUpdate: () => { toile.vivant = o.v; toile.sale = true; }, onComplete: () => fin() }));
    // elle cligne, remue la queue, se couche, puis regarde la place vide
    for (const k of [0, 1]) { gsap.to(toile, { oeil: 0.05, duration: 0.09, delay: k * 0.4, yoyo: true, repeat: 1 }); }
    await attendre(1200);
    gsap.to(toile, { couche: 1, duration: duree(1.6), ease: 'power2.inOut' });
    await attendre(1700);
    gsap.to(toile, { tete: -1, duration: duree(0.9), ease: 'power2.inOut' });
    await attendre(900);
    gsap.to(toile, { oeil: 0.05, duration: 0.12, yoyo: true, repeat: 1 });
    son.lampe();
    const t = { v: 0 };
    await new Promise<void>((fin) => gsap.to(t, { v: 1, duration: duree(2.6), ease: 'none', onUpdate: () => { toile.texte = t.v; toile.sale = true; if (Math.random() < 0.06) son.doigt(); }, onComplete: () => fin() }));
    p.donnees.ecrit = true;
    sauver();
  };

  // ── la main dans la lumière, les caresses
  const main = { u: 0, v: 0, cible: 0, vu: false, presse: false, sx: 0, sy: 0 };
  let trait = { l: 0, dir: 0, compte: false, dernier: 0 };
  let calme3 = 0, relance = 0, armer = false;
  const surToile = (x: number, y: number) => {
    const r = m.rayon(x, y).ray.clone();
    racine.updateWorldMatrix(true, false);
    inv.copy(racine.matrixWorld).invert();
    r.applyMatrix4(inv);
    if (Math.abs(r.direction.z) < 1e-4) return null;
    const t = (ZT - r.origin.z) / r.direction.z;
    if (t <= 0) return null;
    const pt = r.origin.clone().addScaledVector(r.direction, t), u = pt.x / S + 130, v = (pt.y - SOL) / S;
    return u > U0 && u < U1 && v > 0 && v < V1 ? { u, v } : null;
  };
  const surLeDos = (u: number, v: number) => {
    const uu = sens === 'exacte' ? u : 260 - u;
    return uu > 84 && uu < 178 && v > LEVE + 18 && v < LEVE + 80;
  };
  const caresse = () => {
    if (etape !== 3 || finale) return;
    caresses = Math.min(CARESSES, caresses + 1);
    sauver();
    aide.progres();
    son.ronronner(caresses / 3);
    m.bella.pet();
    m.sfx.purr();
    toile.vibre = 0.4 + caresses * 0.3;
    gsap.fromTo(toile, { queue: 1.4 }, { queue: 0, duration: 1.6, ease: 'elastic.out(1,.3)' });
    gsap.fromTo(toile, { oeil: 0.05 }, { oeil: 1, duration: 0.9, delay: 0.3 });
    if ('vibrate' in navigator) navigator.vibrate([14, 26, 14]);
    if (caresses >= CARESSES) setTimeout(() => { if (actif) lancerFinal(false); }, 900);
  };
  const bouger = (x: number, y: number, presse: boolean) => {
    const dx = x - main.sx, dy = y - main.sy;
    main.sx = x; main.sy = y;
    if (!actif || etape < 2 || finale) return;
    const h = surToile(x, y);
    if (!h) { main.cible = 0; finTrait(); return; }
    calme3 = 0;
    main.cible = m.mobile && !presse ? 0 : 1;
    main.u = h.u; main.v = h.v;
    toile.main.u = h.u; toile.main.v = h.v;
    toile.main.caresse += Math.abs(dx) * 0.05;
    toile.sale = true;
    if (etape !== 3 || (m.mobile && !presse)) return;
    // un saut du pointeur (il arrive d'ailleurs) n'est pas une caresse
    if (!surLeDos(h.u, h.v) || Math.hypot(dx, dy) > 90) { finTrait(); return; }
    const d = Math.sign(dx);
    if (d && trait.dir && d !== trait.dir && Math.abs(dx) > 1) finTrait();
    if (d) trait.dir = d;
    trait.l += Math.hypot(dx, dy);
    trait.dernier = performance.now();
    if (!trait.compte && trait.l >= CARESSE_PX) { trait.compte = true; caresse(); }
  };
  const finTrait = () => { trait = { l: 0, dir: 0, compte: false, dernier: 0 }; };
  const surDeplacement = (ev: PointerEvent) => bouger(ev.clientX, ev.clientY, ev.pointerType === 'mouse' || ev.buttons > 0 || main.presse);
  const surAppui = (ev: PointerEvent) => {
    if (!actif) return;
    main.presse = true;
    main.sx = ev.clientX; main.sy = ev.clientY;
    finTrait();
    if (armer && etape === 3 && !finale) { armer = false; lancerFinal(false); return; }
    bouger(ev.clientX, ev.clientY, true);
  };
  const surLever = () => { main.presse = false; finTrait(); if (m.mobile) main.cible = 0; };
  const caresserAuto = async (dir: number) => {
    if (etape !== 3 || finale || occupe) return;
    if (armer) { armer = false; return lancerFinal(false); }
    occupe = true;
    const s = sens === 'exacte' ? 1 : -1, u0 = 130 - s * dir * 40, u1 = 130 + s * dir * 40;
    main.cible = 1;
    const o = { u: u0 };
    toile.main.v = LEVE + 52;
    await new Promise<void>((fin) => gsap.to(o, { u: u1, duration: duree(0.7), ease: 'sine.inOut', onUpdate: () => { toile.main.u = o.u; toile.main.caresse += 0.12; toile.sale = true; }, onComplete: () => fin() }));
    occupe = false;
    calme3 = 0;
    caresse();
    setTimeout(() => { if (!main.presse) main.cible = 0; }, 700);
  };
  const surTouche = (ev: KeyboardEvent) => {
    if (!actif || etape !== 3 || finale) return;
    if (armer && ev.key !== 'Tab' && ev.key !== 'Escape') { armer = false; lancerFinal(false); return; }
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); void caresserAuto(ev.key === 'ArrowLeft' ? -1 : 1); }
  };

  // ── le final
  const messages = message((PERSO as Record<string, unknown>).messageFinal);
  const lancerFinal = (revue: boolean) => {
    if (finale && !revue) return;
    if (finale) { finale.arreter(); finale = null; }
    occupe = true;
    armer = false;
    ctx.peutReculer(false);
    aide.montrer(false);
    revoir.hidden = true;
    main.cible = 0;
    majClavier();
    son.ronronner(1);
    finale = jouerFinal({
      m, th, son, racine, porte, messages, voix: voixMessage, pieces: () => NOMS.map((n) => piece(n)),
      bella: { placer: placerBella, ici: bellaIci },
      surFin: () => {
        occupe = false;
        ctx.peutReculer(true);
        revoir.hidden = false;
        majClavier();
        if (!p.termine) {
          etape = 4;
          sauver();
          ctx.terminer();
        }
      },
    });
    majClavier();
  };

  // ── Laisser Bella faire : la prochaine étape seulement
  const laisserFaire = async () => {
    if (occupe) return;
    if (etape === 1) {
      const n = DEPART.find((x) => slotDe(x) < 0);
      if (n) return prendre(n);
      return tirer();
    }
    if (etape === 2) {
      const c = prochainCoup(e, crans);
      if (!c) return;
      const lieu = lieuBella;
      await bondir('spectatrice', 0.7);
      await pousser(c);
      if (etape === 2 && lieu === 'balancoire') await bondir('balancoire', 0.9);
      return;
    }
    if (etape === 3) return caresserAuto(1);
  };

  // ── gestes
  ctx.gestes({
    toucher(nom) {
      m.sfx.start();
      if (occupe) return void refus(nom);
      const [type, arg] = nom.split(':');
      if (type === 'niche' && etape === 1) return void prendre(arg as NomPiece);
      if (type === 'chaine') return void tirer();
      // la toile, le fond, le plancher : une fois les quatre pièces posées, ça lance la pièce comme la chaînette
      if ((type === 'toile' || type === 'fond' || type === 'plancher') && etape === 1 && complet(e)) return void tirer();
      if (type === 'toile' || type === 'fond' || type === 'plancher') return;
      if ((type === 'piece' || type === 'socle') && etape === 2) return void tournerSocle(Number(arg), 1);
      if (type === 'piece' || type === 'socle') { const o = type === 'piece' ? piece(e[Number(arg)]!) : th.socles[Number(arg)]!.plateau; sautiller(o, o.scale.x); son.tinter(81, 0.08); }
    },
    saisir(nom, h) {
      if (occupe) return false;
      const [type, arg] = nom.split(':');
      const x = (h as unknown as { pointer?: { x: number } }).pointer?.x ?? main.sx;
      if (type === 'niche' && etape === 1 && !enVol.has(arg as NomPiece)) { prise = { type: 'niche', n: arg as NomPiece, x0: main.sx, y0: main.sy, bouge: false }; return true; }
      if (type === 'chaine') { prise = { type: 'chaine', y0: main.sy, tir: 0 }; return true; }
      if (etape !== 2) return false;
      const i = Number(arg);
      if (type === 'socle' && e[i]) { prise = { type: 'socle', i, x0: main.sx, a0: angles[i]!, cran: crans[i]! }; son.tinter(70, 0.05); return true; }
      if (type === 'piece' && e[i]) {
        const o = piece(e[i]!);
        racine.attach(o);
        gsap.to(o.position, { y: o.position.y + 0.16, duration: 0.18, ease: 'power2.out' });
        sautiller(o, S);
        son.tinter(74, 0.08);
        prise = { type: 'porter', i, o, vers: i };
        void x;
        return true;
      }
      return false;
    },
    glisser(x, y) {
      const pr = prise;
      if (!pr) return;
      if (pr.type === 'niche') {
        if (!pr.bouge && Math.hypot(x - pr.x0, y - pr.y0) < 14) return;
        pr.bouge = true;
        return;
      }
      if (pr.type === 'chaine') { pr.tir = Math.max(0, Math.min(0.2, (y - pr.y0) / 500)); th.tendre(pr.tir); return; }
      if (pr.type === 'socle') {
        const a = pr.a0 + (x - pr.x0) * 0.75, k = Math.round(a / 45);
        angles[pr.i] = a;
        majAngle(pr.i);
        const c = ((k % CRANS) + CRANS) % CRANS;
        if (c !== pr.cran) { pr.cran = c; son.cran(c); if ('vibrate' in navigator) navigator.vibrate(8); }
        return;
      }
      const pt = surPlan(x, y, SOL + 0.18);
      if (!pt) return;
      pt.x = Math.max(-0.9, Math.min(0.9, pt.x));
      pt.z = Math.max(-0.5, Math.min(0.6, pt.z));
      pr.o.position.lerp(pt, 0.5);
      const j = slotProche(pt.x, pt.z, 0.3);
      if (j !== pr.vers) { pr.vers = j; if (j >= 0) son.tinter(70 + j * 2, 0.05); }
      th.socles.forEach((s, k) => s.groupe.scale.setScalar(k === j && j !== pr.i ? 1.12 : 1));
    },
    lacher(x, y) {
      const pr = prise;
      prise = null;
      if (!pr) return;
      if (pr.type === 'niche') {
        if (!pr.bouge) return void prendre(pr.n);
        const pt = surPlan(x, y, SOL);
        const j = pt && Math.abs(pt.x) < 1 && Math.abs(pt.z) < 1 ? slotProche(pt.x, pt.z, 0.45) : -1;
        return void prendre(pr.n, j >= 0 && !e[j] ? j : undefined);
      }
      if (pr.type === 'chaine') {
        const t = { v: pr.tir };
        gsap.to(t, { v: 0, duration: 0.7, ease: 'elastic.out(1.1,.3)', onUpdate: () => th.tendre(t.v) });
        if (pr.tir > 0.03 || Math.abs(y) >= 0) void tirer();
        return;
      }
      if (pr.type === 'socle') {
        const k = Math.round(angles[pr.i]! / 45), a = { v: angles[pr.i]! };
        gsap.to(a, { v: k * 45, duration: duree(0.25), ease: 'back.out(2)', onUpdate: () => { angles[pr.i] = a.v; majAngle(pr.i); }, onComplete: () => {
          crans = [...crans]; crans[pr.i] = ((k % CRANS) + CRANS) % CRANS;
          angles[pr.i] = crans[pr.i]! * 45; majAngle(pr.i);
          son.bois(0, 0.25);
          apres();
        } });
        return;
      }
      th.socles.forEach((s) => s.groupe.scale.setScalar(1));
      const j = pr.vers;
      if (j >= 0 && j !== pr.i) return void echangerSocles(pr.i, j, pr.o);
      const but = racine.worldToLocal(th.socles[pr.i]!.plateau.localToWorld(V(0, 0.026, 0)));
      gsap.to(pr.o.position, { x: but.x, y: but.y, z: but.z, duration: duree(0.3), ease: 'power2.in', onComplete: () => { enPlace(pr.i); son.bois(0, 0.25); } });
    },
  });
  // la souris ou le doigt : position mémorisée pour les gestes
  addEventListener('pointermove', surDeplacement, { passive: true });
  addEventListener('pointerdown', (ev) => { main.sx = ev.clientX; main.sy = ev.clientY; surAppui(ev); }, { capture: true });
  addEventListener('pointerup', surLever);
  addEventListener('pointercancel', surLever);
  addEventListener('keydown', surTouche);

  // ── chaque image
  let dernierYaw = m.vue().yaw, horloge = 0;
  let attenteFinal = 0;
  // Si personne n'a encore tourné un socle, Bella montre le geste une fois : un coup de patte, un cran.
  let sansTour = 0, demoFaite = false;
  const montrerTour = async () => {
    demoFaite = true;
    const i = th.socles.findIndex((_, k) => !!e[k]);
    if (i < 0) return;
    const s = th.socles[i]!;
    m.bella.follow(s.groupe.getWorldPosition(V()).add(V(0, 0.15, 0)), 1);
    m.say('Psst. Les socles tournent, tu sais. Regarde l’ombre.', 4.5);
    await attendre(700);
    if (etape !== 2 || occupe || toursFaits > 0) return void m.bella.follow(null);
    gsap.timeline().to(m.bella.body.rotation, { x: 0.28, duration: duree(0.18), ease: 'power2.in' }).to(m.bella.body.rotation, { x: 0, duration: duree(0.7), ease: 'elastic.out(1,.4)' }, '+=.06');
    await attendre(180);
    son.doigt();
    await tournerSocle(i, 1);
    toursFaits = 0; // la démonstration ne compte pas : les flèches restent
    await attendre(900);
    m.bella.follow(null);
  };
  ctx.chaque((dt, t) => {
    horloge += dt;
    if (actif && etape === 2 && !occupe && !finale && toursFaits === 0 && !demoFaite) { if ((sansTour += dt) > 9) void montrerTour(); } else sansTour = 0;
    // filet : les trois caresses sont faites mais le final n'est pas parti (geste interrompu) : on le lance.
    if (actif && etape === 3 && caresses >= CARESSES && !finale && !occupe) { if ((attenteFinal += dt) > 1.6) { attenteFinal = 0; lancerFinal(false); } } else attenteFinal = 0;
    const montrerFleches = etape === 2 && !occupe && toursFaits < 4 && !finale;
    fleches.forEach((f, i) => {
      const mat = f.material as THREE.MeshBasicMaterial, but = montrerFleches && e[i] ? 0.55 + 0.35 * Math.sin(t * 3 + i) : 0;
      mat.opacity += (but - mat.opacity) * Math.min(1, dt * 5);
      f.visible = mat.opacity > 0.02;
      f.rotation.y -= dt * (m.calme ? 0 : 0.9);
    });
    finale?.image(dt, t);
    // pendant le final, la toile n'est plus à l'écran : on ne la repeint plus
    if (finale && finale.etat().t > 5) { aide.image(dt); return; }
    // niches : les restes bougent quand la boîte tourne
    const yaw = m.vue().yaw, vy = (yaw - dernierYaw) / Math.max(dt, 1e-3);
    dernierYaw = yaw;
    if (etape === 1) for (const ni of niches.values()) {
      if (!ni.objet.visible) continue;
      ni.vw += (-ni.w * 90 - ni.vw * 5 + vy * 2.2) * dt;
      ni.w += ni.vw * dt;
      ni.objet.rotation.z = ni.base.z + Math.max(-0.4, Math.min(0.4, ni.w * 0.2));
    }
    if (!th.scene.visible) return;
    th.tendre(0, t);
    // balançoire
    th.bal.rotation.x = m.calme ? 0 : Math.sin(t * 0.9) * 0.05 * lampe.v;
    toile.balancoire.v = 172 + th.bal.rotation.x * 30;
    (th.faisceau.material as THREE.ShaderMaterial).uniforms.t!.value = t;
    // voile : troué autour de la scène
    if (th.voile.visible) {
      const c = racine.localToWorld(V(0, SOL + 1.05, -0.2)).project(m.cam), mat2 = th.voile.material as THREE.ShaderMaterial;
      mat2.uniforms.c!.value.set(c.x, c.y);
      mat2.uniforms.r!.value.set(m.portrait() ? 1.25 : 0.62, m.portrait() ? 0.72 : 0.9);
    }
    // main
    const cibleMain = main.cible * (etape >= 2 && actif && !finale ? 1 : 0);
    const a0 = toile.main.a;
    toile.main.a += (cibleMain * 0.85 - toile.main.a) * Math.min(1, dt * 8);
    if (Math.abs(a0 - toile.main.a) > 0.002) toile.sale = true;
    if (trait.dernier && performance.now() - trait.dernier > 600) finTrait();
    // étape 3 : l'ombre vit, les relances
    if (etape === 3 && !finale && actif) {
      toile.queue = toile.queue * 0.98 + Math.sin(t * 1.3) * 0.02 * 50 * 0.02;
      if (Math.random() < dt / 3.5) gsap.to(toile, { oeil: 0.05, duration: 0.08, yoyo: true, repeat: 1 });
      toile.vibre *= Math.exp(-dt * 1.2);
      toile.sale = true;
      if (!occupe) calme3 += dt;
      if (calme3 > 25 && relance === 0) {
        relance = 1;
        // l'ombre vient se frotter près de la main
        gsap.to(toile, { frotte: 1, duration: 1.2, ease: 'power2.inOut', yoyo: true, repeat: 5, repeatDelay: 0.2 });
        son.ronronner(0.25);
        setTimeout(() => son.ronronner(caresses / 3), 5000);
      }
      if (calme3 > 60 && !armer) { armer = true; relance = 2; }
      if (calme3 < 1) relance = 0;
    }
    if (toile.sale || (etape >= 3 && Math.floor(horloge * 30) !== Math.floor((horloge - dt) * 30))) toile.dessiner(t);
    aide.image(dt);
  });

  // ── entrer, sortir
  const montrerUI = () => {
    document.body.append(clavier, revoir, voixMessage);
    majClavier();
    aide.montrer(etape >= 1 && etape <= 3 && !finale);
    revoir.hidden = !(p.termine && !finale);
  };
  const entrer = async () => {
    actif = true;
    trouverNiches();
    // Bella ne vient au théâtre que quand on y entre
    if (etape >= 1 && lieuBella === 'nid') placerBella(etape >= 3 ? 'spectatrice' : etape === 2 ? 'balancoire' : 'coin');
    if (etape === 0) return void ouvrir();
    if (etape === 1) {
      montrerUI();
      m.say(complet(e) ? 'Tout le monde est là. Tire la chaînette, ou touche la toile.' : 'Te revoilà. Il reste des restes.', 4);
      return;
    }
    await m.cadrer(vue());
    th.voile.visible = true;
    gsap.to((th.voile.material as THREE.ShaderMaterial).uniforms.o!, { value: 0.82, duration: duree(1.2) });
    montrerUI();
    if (etape === 2) { if (lieuBella !== 'balancoire') placerBella('balancoire'); toile.traverse = 1; m.say('On en était là. La lampe chauffe encore.', 4); }
    else if (p.termine) m.say('Elle est dépliée. On peut la revoir, si tu veux.', 5);
    else if (caresses >= CARESSES) lancerFinal(false);
    else { calme3 = 0; m.bella.follow(th.toileMesh.getWorldPosition(V()), 3); }
  };
  const sortir = () => {
    actif = false;
    prise = null;
    main.cible = 0;
    if (finale) { finale.arreter(); finale = null; occupe = false; }
    son.couper();
    aide.montrer(false);
    clavier.remove();
    revoir.remove();
    voixMessage.remove();
    th.socles.forEach((s) => s.groupe.scale.setScalar(1));
    gsap.to((th.voile.material as THREE.ShaderMaterial).uniforms.o!, { value: 0, duration: duree(0.6), onComplete: () => { th.voile.visible = false; } });
    m.bella.follow(null);
    // Bella retourne à sa place, devant la boîte
    const r = m.bella.root;
    if (r.parent !== nid) { nid.add(r); r.position.set(0, 0, 0); r.rotation.set(0, 0, 0); }
    m.bella.body.rotation.x = 0;
    lieuBella = 'nid';
  };
  // pour les essais automatisés
  if (import.meta.env.MODE !== 'production') (window as unknown as { __pli5: unknown }).__pli5 = {
    etat: () => ({ etape, e, crans, caresses, angles: [...angles], ecart: complet(e) ? ecart(e, crans) : null, finale: !!finale, occupe, armer }),
    toile: () => toile.canvas.toDataURL('image/png'),
    ecranDe: (k: string) => {
      const o = k.startsWith('niche:') ? niches.get(k.slice(6) as NomPiece)?.prise : k.startsWith('socle:') ? th.socles[Number(k.slice(6))]!.groupe : k.startsWith('piece:') ? piece(e[Number(k.slice(6))]!) : k === 'chaine' ? th.gland : k === 'toile' ? th.toileMesh : null;
      if (!o) return null;
      const v = o.getWorldPosition(V()).project(m.cam);
      return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
    },
    toileEcran: (u: number, v: number) => {
      const w = racine.localToWorld(V((u - 130) * S, SOL + v * S, ZT)).project(m.cam);
      return [((w.x + 1) / 2) * innerWidth, ((1 - w.y) / 2) * innerHeight];
    },
    main: () => ({ ...main, a: toile.main.a, u: toile.main.u, v: toile.main.v, trait: { ...trait }, actif }),
    surToile: (x: number, y: number) => surToile(x, y),
    final: () => finale?.etat() ?? null,
    accelerer: (k: number) => finale?.accelerer(k),
  };
  void BAL;
  return { entrer, sortir };
}
