import '../commun/commun.css';
import './jour24.css';
import gsap from 'gsap';
import * as THREE from 'three';
import type { Contexte, Episode } from '@/episodes/types';
import { aides, elem, pause } from '../commun/ui';
import { plaque } from '../commun/plaque';
import { finirPli, ranger, type Rangement } from '../commun/fin';
import { glowSprite } from '@/monde/fx';
import { cadreur } from './cadre';
import { cloche as dessinCloche, texture } from './photos';
import { construireChambre, CARRE, ROND } from './chambre';
import { sons } from './son';
import { spectacle, construireNiche } from './spectacle';
import {
  CAPUCHON, cran, entre, ETAPE, etapeValide, FILS, FIL_ETEINT, gagne, hauteursValides, INDICES, lire, poser, prochain,
  tiragesValides, vitreJuste, type Hauteur,
} from './regles';
import { construireVitrine, grille, SP, US, versFace, YC, YCAP, yCran, ZC, type Lanterne } from './vitrine';
import { enregistrerConsigne } from '../commun/plaque';

/** Mode d’emploi du pli, relisible à tout moment (bouton « ? »). */
const CONSIGNE = [
            'Une nuit se développe comme une photo : dans le noir, avec patience. Développe la pellicule, puis glisse les lanternes pour allumer les étoiles des deux vitres.',
            'Huit lanternes pour sept étoiles. Celle qui n’a pas sa place se range tout en haut, sous son capuchon : elle s’éteint.',
          ] as const;
enregistrerConsigne(24, 'Pli 4', CONSIGNE);

type Vue = 'large' | 'ronde' | 'carree' | 'appareil' | 'agrandisseur' | 'bac' | 'corde';
const YAW0 = (-3 * Math.PI) / 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const vibrer = (n: number | number[]) => { try { navigator.vibrate?.(n); } catch { /* rien */ } };

export default function creer(): Episode {
  let entrer: () => void = () => {}, sortir: () => void = () => {};
  return {
    monter(ctx) {
      const e = monter(ctx);
      entrer = e.entrer;
      sortir = e.sortir;
    },
    entrer: () => entrer(),
    sortir: () => sortir(),
  };
}

function monter(ctx: Contexte) {
  const m = ctx.monde, p = ctx.progression, d = p.donnees, face = ctx.face;
  const dure = (s: number) => (m.calme ? 0.01 : s);
  let etape = etapeValide(d.etape ?? p.etape);
  let hauteurs: Hauteur[] = hauteursValides(d.hauteurs);
  const tirages = tiragesValides(d.tirages);
  let indicesVus = Math.min(3, Number(d.indicesVus) || 0);
  // Un spectacle interrompu par un rechargement se rejoue à la prochaine entrée.
  if (etape === ETAPE.RESOLU && !p.termine) etape = ETAPE.ETOILES;
  if (p.termine) etape = ETAPE.RESOLU;
  const sauver = () => {
    p.etape = etape;
    Object.assign(d, { etape, tirages: [...tirages], hauteurs: [...hauteurs], indicesVus, fini: p.termine });
    ctx.sauver();
  };

  const s = sons(m);
  const v = construireVitrine(face);
  const ch = construireChambre(face);
  const cam = cadreur(ctx);
  const niche: Rangement = construireNiche(face);
  let actif = false, occupe = false, vue: Vue = 'large';

  // ── fond invisible : glisser le vide pour changer de vitre (le monde est figé en gros plan)
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.1), new THREE.MeshBasicMaterial({ visible: false }));
  fond.position.set(0, 0, 0.06); // devant la boîte ; les lanternes qu'il recouvre sont retrouvées dans saisir()
  fond.userData.tag = 'ep:24:fond';
  face.add(fond);

  // ── cadrages
  const TELE = 0.45;
  const CADRES: Record<Vue, () => { yaw: number; pitch: number; o: THREE.Object3D; p: THREE.Vector3; l: number; h: number; dy?: number; tele?: number }> = {
    large: () => ({ yaw: YAW0, pitch: 0.14, o: face, p: versFace(0, YC + 0.04, 0).setZ(ZC + 0.25), l: 1.5, h: 1.42 }),
    ronde: () => ({ yaw: YAW0 + Math.PI / 4, pitch: 0, o: v.cube, p: V(0, YC + 0.05, US), l: 1.05, h: 1.12, tele: TELE }),
    carree: () => ({ yaw: YAW0 - Math.PI / 4, pitch: 0, o: v.cube, p: V(US, YC + 0.05, 0), l: 1.05, h: 1.12, tele: TELE }),
    appareil: () => ({ yaw: YAW0, pitch: 0.55, o: ch.appareil, p: V(0.08, 0.06, 0.02), l: 0.62, h: 0.5 }),
    agrandisseur: () => ({ yaw: YAW0, pitch: 0.42, o: ch.agr, p: V(0, 0.2, 0.02), l: 0.6, h: 0.62 }),
    bac: () => ({ yaw: YAW0, pitch: 0.62, o: ch.bac, p: V(-0.02, 0.03, 0), l: 0.58, h: 0.46 }),
    corde: () => ({ yaw: YAW0, pitch: 0.18, o: face, p: V(0, -0.08, 0.75), l: 1.7, h: 1.75 }),
  };
  const cadrer = (k: Vue, duree = 0.9) => {
    vue = k;
    const c = CADRES[k]();
    void m.cadrer({ yaw: c.yaw, k: m.portrait() ? 0.52 : 0.42, y: 0, pitch: c.pitch, duree: dure(duree) });
    cam.viser(c.o, c.p, c.l, c.h, c.dy ?? 0, c.tele ?? 1);
    cam.prendre();
    majVues();
  };

  // ── interface
  const ICONES: Record<string, string> = {
    ronde: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14"/></svg>',
    large: '<svg viewBox="0 0 40 40"><path d="M20 5 35 20 20 35 5 20Z"/></svg>',
    carree: '<svg viewBox="0 0 40 40"><rect x="7" y="7" width="26" height="26" rx="2"/></svg>',
  };
  const NOMS_VUES: Record<string, string> = { ronde: 'Regarder par la vitre ronde', large: 'Voir les deux vitres, sur l’arête', carree: 'Regarder par la vitre carrée' };
  const barre = elem(`<div id="ch-vues" role="group" aria-label="Changer de vitre" hidden>${(['ronde', 'large', 'carree'] as const).map((k) => `<button type="button" data-v="${k}" aria-label="${NOMS_VUES[k]}" aria-pressed="false">${ICONES[k]}${k === 'large' ? '' : '<span class="compte" aria-hidden="true"></span>'}</button>`).join('')}</div>`);
  const clavier = elem('<div id="ch-clavier" role="group" aria-label="Commandes du pli au clavier"></div>');
  const suite = elem<HTMLButtonElement>('<button type="button" id="ch-suite" class="planchette" hidden>Ouvrir les vitres</button>');
  document.body.append(barre, clavier, suite);
  const majVues = () => barre.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === vue)));
  let vuesLibres = false;
  const montrerVues = (oui: boolean) => {
    vuesLibres = oui;
    barre.hidden = !oui || !actif;
    if (!barre.hidden) requestAnimationFrame(() => barre.classList.add('la'));
    else barre.classList.remove('la');
  };
  barre.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b || !vuesLibres) return;
    m.sfx.start();
    s.cliquet(0.5);
    s.coulisse(0.35);
    cadrer(b.dataset.v as Vue);
  });
  const pivoter = (sens: number) => {
    const ordre: Vue[] = ['carree', 'large', 'ronde'];
    const i = Math.max(0, ordre.indexOf(vue)), j = Math.max(0, Math.min(2, i + sens));
    if (j === i) { barre.classList.remove('non'); void barre.offsetWidth; barre.classList.add('non'); s.butee(0.4); return; }
    s.coulisse(0.35);
    cadrer(ordre[j]!);
  };
  addEventListener('keydown', (ev) => {
    if (!actif || !vuesLibres || occupe) return;
    if ((ev.target as HTMLElement)?.dataset?.l !== undefined) return;
    if (ev.key === 'ArrowLeft') pivoter(1);
    if (ev.key === 'ArrowRight') pivoter(-1);
  });

  const aide = aides({
    monde: m, textes: INDICES, vus: indicesVus,
    surVu: (n) => { indicesVus = n; sauver(); },
    laisserFaire: async () => {
      if (occupe || etape !== ETAPE.ETOILES) return;
      const t = [ROND, CARRE].find((k) => !tirages[k - ROND]);
      if (t !== undefined) return poserTirage(t, t === ROND ? 'ronde' : 'carree');
      const q = prochain(hauteurs);
      if (!q) return;
      if (vue !== 'large') cadrer('large');
      await amener(q.fil, q.cran);
    },
  });

  // ── petites mécaniques communes
  const ecraser = (o: THREE.Object3D, k = 1) => {
    const b = o.userData.echelle ?? (o.userData.echelle = o.scale.clone());
    gsap.killTweensOf(o.scale);
    gsap.timeline()
      .to(o.scale, { x: b.x * (1 + 0.04 * k), y: b.y * (1 - 0.08 * k), z: b.z * (1 + 0.04 * k), duration: 0.05 })
      .to(o.scale, { x: b.x * (1 - 0.02 * k), y: b.y * (1 + 0.04 * k), z: b.z * (1 - 0.02 * k), duration: 0.1 })
      .to(o.scale, { x: b.x, y: b.y, z: b.z, duration: 0.5, ease: 'elastic.out(1,.4)' });
  };
  const monde = (o: THREE.Object3D, l = V()) => o.localToWorld(l.clone());
  const etincelles = (o: THREE.Object3D, n = 6, l = V(), cols?: string[]) => m.fx.spark(monde(o, l), n, V(0, 0.5, 0.6), 1.2, 0.9, cols, 0.04, 0.6);
  const ecran = (w: THREE.Vector3) => { const q = w.clone().project(m.cam); return [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight] as const; };
  let calme = 0, relance = 0;
  const progres = () => { calme = 0; relance = 0; aide.progres(); };

  // ── état visuel des lanternes et des vitres
  const allumee = (i: number) => etape >= ETAPE.ETOILES && hauteurs[i] !== null && !(p.termine && i === FIL_ETEINT);
  const placerLanternes = (instant: boolean) => v.lanternes.forEach((l, i) => {
    const c = cran(hauteurs[i]!);
    if (instant) { l.y = c; l.lum = allumee(i) ? 1 : 0; }
    l.lumT = allumee(i) ? 1 : 0;
  });
  const vitres = { ronde: v.ronde, carree: v.carree };
  const actives = () => ({ ronde: tirages[0], carree: tirages[1] });
  let selection = -1, selT = 0, survol = -1;
  // Les capuchons sont au-dessus des vitres, cachés par le bois : pendant qu'on tient (ou survole) une
  // lanterne, ses crans et une petite cloche « range-la ici » se dessinent par-dessus tout.
  const parDessus = (o: THREE.Mesh) => { (o.material as THREE.Material).depthTest = false; o.renderOrder = 9; return o; };
  const reglette = [0, 1, 2, 3, 4].map(() => { const b = parDessus(glowSprite('#ffe2a8', 0.07, 0)); v.cube.add(b); return b; });
  const cloche = parDessus(new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshBasicMaterial({ map: texture(dessinCloche()), transparent: true, opacity: 0, depthWrite: false })));
  v.cube.add(cloche);
  for (const l of v.lanternes) parDessus(l.coiffe);
  // au survol de la souris, la lanterne visée se désigne (et son capuchon s'éclaire)
  addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse' || !actif || glisse || etape !== ETAPE.ETOILES || !(tirages[0] && tirages[1]) || occupe) {
      if (survol >= 0) document.body.style.cursor = '';
      survol = -1;
      return;
    }
    survol = lanterneSous(ev.clientX, ev.clientY)?.i ?? -1;
    document.body.style.cursor = survol >= 0 ? 'grab' : '';
  });
  const lueurs = new Map<string, number>();
  const majPoints = () => {
    const l = lire(hauteurs), a = actives();
    for (const k of ['ronde', 'carree'] as const) {
      const w = vitres[k], lec = l[k], on = a[k] && etape >= ETAPE.ETOILES && !(p.termine);
      // compteur discret sur le bouton de la vitre : repères allumés / repères
      const n = lec.allumes.filter(Boolean).length, bt = barre.querySelector<HTMLElement>(`[data-v="${k}"]`)!, cpt = bt.querySelector<HTMLElement>('.compte')!;
      cpt.textContent = on ? `${n}/${lec.allumes.length}${lec.hors.length ? ` ✕${lec.hors.length}` : ''}` : '';
      cpt.classList.toggle('plein', on && n === lec.allumes.length && lec.hors.length === 0);
      bt.setAttribute('aria-label', NOMS_VUES[k] + (on ? ` : ${n} repères allumés sur ${lec.allumes.length}` : ''));
      w.reperes.forEach((r, j) => {
        const avant = lueurs.get(k + j) ?? 0, maintenant = on && lec.allumes[j] ? 1 : 0;
        void avant;
        lueurs.set(k + j, maintenant);
        r.m.userData.cible = on ? (maintenant ? 1 : 0.45) : 0;
        r.halo.userData.cible = maintenant ? 1 : 0;
      });
      FILS.forEach(([x, z], i) => {
        const h = hauteurs[i], pt = w.points[i]!;
        const visible = on && h !== null;
        pt.m.visible = pt.x.visible = visible;
        if (!visible) return;
        const a2 = k === 'ronde' ? x! : z!;
        const pos = V((k === 'ronde' ? 1 : -1) * grille(a2), yCran(h!), US + 0.045);
        pt.m.position.copy(pos);
        pt.x.position.copy(pos).setZ(US + 0.05);
        const bon = lec.points.find((q) => q.fil === i) && w.reperes.some((r) => r.p[0] === a2 && r.p[1] === h);
        pt.m.userData.bon = !!bon;
        (pt.m.material as THREE.ShaderMaterial).uniforms.c!.value.set(bon ? '#ffd07a' : '#ff8a5a');
      });
    }
  };
  // fils lumineux : de la lanterne touchée vers chacune des deux vitres
  const rayonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc66a').multiplyScalar(2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const rayons = [0, 1].map(() => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(1, 0.008, 0.008).translate(0.5, 0, 0), rayonMat);
    r.renderOrder = 6;
    v.cube.add(r);
    return r;
  });
  const majRayons = () => {
    if (selection < 0) return;
    const l = v.lanternes[selection]!, [x, z] = FILS[selection]!, y = yCran(l.y);
    const [r0, r1] = rayons;
    r0!.position.set(grille(x!), y, grille(z!));
    r0!.rotation.set(0, -Math.PI / 2, 0);
    r0!.scale.x = US - grille(z!);
    r1!.position.set(grille(x!), y, grille(z!));
    r1!.rotation.set(0, 0, 0);
    r1!.scale.x = US - grille(x!);
    const vis = hauteurs[selection] !== null && etape >= ETAPE.ETOILES;
    r0!.visible = r1!.visible = vis;
  };
  const choisirLanterne = (i: number, duree = 2.6) => { selection = i; selT = duree; majRayons(); };

  // ── animation de chaque image
  ctx.chaque((dt, t) => {
    if (!face.visible) return;
    aide.image(dt);
    // lanternes : ressorts de hauteur, balancement, lumière
    for (const l of v.lanternes) {
      const c = l === glisse?.l ? glisse.c : cran(hauteurs[l.i]!);
      const k = l === glisse?.l ? 1 - Math.exp(-dt * 22) : 0;
      if (k) { l.y += (c - l.y) * k; l.vy = 0; }
      else { l.vy = (l.vy ?? 0) + ((c - l.y) * 140 - (l.vy ?? 0) * 13) * dt; l.y += l.vy * dt; }
      const y = yCran(Math.min(CAPUCHON, Math.max(0, l.y)));
      l.g.position.y = y;
      l.fil.scale.y = Math.max(0.001, yCran(CAPUCHON) - 0.03 - (y + 0.07));
      l.fil.visible = l.fil.scale.y > 0.01;
      l.bvx += (-l.bx * 60 - l.bvx * 2.2) * dt; l.bx += l.bvx * dt;
      l.bvz += (-l.bz * 60 - l.bvz * 2.2) * dt; l.bz += l.bvz * dt;
      l.corps.rotation.set(l.bx + Math.sin(t * 0.9 + l.i) * 0.03, 0, l.bz + Math.sin(t * 0.7 + l.i * 2) * 0.03);
      l.lum += (l.lumT - l.lum) * (1 - Math.exp(-dt * 6));
      const fl = 0.94 + 0.06 * Math.sin(t * 9 + l.i * 3) * Math.sin(t * 5.3 + l.i);
      l.papier.emissiveIntensity = l.lum * 1.25 * fl;
      l.papier.color.setRGB(0.5 + 0.5 * l.lum, 0.75 + 0.13 * l.lum, 0.42 + 0.2 * l.lum);
      (l.halo.material as THREE.ShaderMaterial).uniforms.o!.value = l.lum * 0.55 * fl;
      // le capuchon luit quand on tient la lanterne (de plus en plus en approchant du haut) ou au survol
      const tenue = glisse?.l === l, haut = tenue ? Math.max(0, Math.min(1, (l.y - 3) / 1.8)) : 0;
      const co = !actif || etape !== ETAPE.ETOILES || !(tirages[0] && tirages[1]) ? 0 : tenue ? 0.4 + 0.6 * haut : survol === l.i ? 0.6 : hauteurs[l.i] === null ? 0.22 : 0;
      const uo = (l.coiffe.material as THREE.ShaderMaterial).uniforms.o!;
      uo.value += (co * (0.85 + 0.15 * Math.sin(t * 6 + l.i)) - uo.value) * (1 - Math.exp(-dt * 10));
    }
    // les crans du fil tenu : cinq perles, le capuchon tout en haut
    const lt = glisse?.l ?? (survol >= 0 ? v.lanternes[survol]! : null);
    reglette.forEach((b, c) => {
      const uo = (b.material as THREE.ShaderMaterial).uniforms.o!;
      let cible = 0;
      if (lt) {
        const [fx, fz] = FILS[lt.i]!;
        b.position.set(grille(fx!), yCran(c), grille(fz!));
        cible = (glisse ? 0.75 : 0.35) * (Math.round(lt.y) === c ? 1.5 : 1);
      }
      uo.value += (cible - uo.value) * (1 - Math.exp(-dt * 12));
    });
    {
      const mc = cloche.material as THREE.MeshBasicMaterial;
      let cible = 0;
      if (lt) {
        const [fx, fz] = FILS[lt.i]!, haut = glisse ? Math.max(0, Math.min(1, (lt.y - 3) / 1.8)) : 0;
        cloche.position.set(grille(fx!), YCAP - 0.05 + Math.sin(t * 5) * 0.006, grille(fz!));
        cloche.quaternion.copy(v.cube.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(m.cam.quaternion));
        cloche.scale.setScalar(1 + haut * 0.35);
        cible = glisse ? 0.75 + 0.25 * haut : 0.7;
      }
      mc.opacity += (cible - mc.opacity) * (1 - Math.exp(-dt * 12));
    }
    // repères et points sur les vitres
    for (const w of [v.ronde, v.carree]) {
      for (const r of w.reperes) {
        const mm = r.m.material as THREE.MeshBasicMaterial, c = r.m.userData.cible ?? 0;
        mm.opacity += (c - mm.opacity) * (1 - Math.exp(-dt * 8));
        r.on += ((r.halo.userData.cible ?? 0) - r.on) * (1 - Math.exp(-dt * 8));
        mm.color.setRGB(0.85 + 0.15 * r.on, 0.9 - 0.08 * r.on, 1 - 0.55 * r.on);
        (r.halo.material as THREE.ShaderMaterial).uniforms.o!.value = r.on * (0.75 + 0.15 * Math.sin(t * 3 + r.p[0] + r.p[1]));
        r.m.scale.setScalar(1 + r.on * 0.15);
      }
      w.points.forEach((pt, i) => {
        if (!pt.m.visible) return;
        const bon = pt.m.userData.bon, scint = bon ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(t * 7 + i * 1.7)) * (Math.sin(t * 13 + i) > -0.6 ? 1 : 0.2);
        (pt.m.material as THREE.ShaderMaterial).uniforms.o!.value = (bon ? 0.75 : 0.9) * scint;
        (pt.x.material as THREE.MeshBasicMaterial).opacity = bon ? 0 : 0.85 * scint;
      });
    }
    // fils lumineux
    if (selT > 0) { selT -= dt; majRayons(); }
    rayonMat.opacity += ((selT > 0 && selection >= 0 ? 0.9 : 0) - rayonMat.opacity) * (1 - Math.exp(-dt * 10));
    if (rayonMat.opacity < 0.01 && selT <= 0) selection = -1;
    // le bac
    (ch.liquide.material as THREE.ShaderMaterial).uniforms.t!.value = t;
    bain.vs += (-(bain.s + ch.bacCorps.rotation.z * 0.9) * 90 - bain.vs * 5) * dt;
    bain.s += bain.vs * dt;
    const u = (ch.liquide.material as THREE.ShaderMaterial).uniforms;
    u.pente!.value = bain.s * 0.06;
    u.agite!.value = Math.min(1, Math.abs(bain.vs) * 0.4 + 0.15);
    // relances douces
    if (actif && !occupe && etape >= ETAPE.PELLICULE && etape < ETAPE.RESOLU) {
      calme += dt;
      if (calme > 13 + relance * 9) { calme = 0; relance++; relancer(); }
    }
    // pièce rangée : on lui retire ses bras croisés
    if (piece && piece.parent === niche.parent && piece.position.distanceTo(niche.position) < 1e-5) {
      const b = piece.getObjectByName('bouderie');
      if (b) piece.remove(b);
    }
  });
  let piece: THREE.Object3D | null = null;
  const bain = { s: 0, vs: 0, progres: etape > ETAPE.BAC ? 1 : 0 };

  // ── état initial
  placerLanternes(true);
  const majTiroir = (ouvert: boolean) => {
    ch.tiroir.position.z = ch.tiroir.userData.z0 + (ouvert ? 0.6 : 0);
    ch.replier(ouvert ? 0 : 1);
    ch.kit.visible = ouvert;
    ch.kit.scale.setScalar(ouvert ? 1 : 0.0001);
  };
  ch.tiroir.userData.z0 = ch.tiroir.position.z;
  const devant = etape >= ETAPE.PELLICULE && etape <= ETAPE.CORDE;
  majTiroir(devant);
  ch.tete.userData.t = 0.12;
  const regler = (tt: number) => {
    ch.tete.userData.t = tt;
    ch.tete.position.y = 0.14 + tt * 0.3;
    const pm = ch.proj.material as THREE.ShaderMaterial, w = 0.11 + tt * 0.13;
    ch.proj.scale.set(w, 1, w / 3.6);
    pm.uniforms.flou!.value = Math.abs(tt - NET) * 0.28;
  };
  const NET = 0.63;
  regler(0.12);
  for (let k = 0; k < 5; k++) {
    const placeOuLigne = etape >= ETAPE.ETOILES && !(k >= ROND && tirages[k - ROND]);
    if (placeOuLigne) ch.accrocher(k);
    else if (etape === ETAPE.BAC || etape === ETAPE.CORDE) { ch.auBain(k); ch.tirages[k]!.rev.value = etape === ETAPE.CORDE ? 1 : 0; }
    else ch.tirages[k]!.g.visible = false;
  }
  if (etape >= ETAPE.BAC && etape <= ETAPE.CORDE) for (const tr of ch.tirages) tr.g.visible = true;
  if (p.termine) {
    for (const w of [v.ronde, v.carree]) { w.verre.visible = false; }
    v.lanternes[FIL_ETEINT]!.g.visible = false;
  }
  if (etape > ETAPE.PELLICULE) { ch.bande.visible = false; ch.cartouche.visible = false; }
  majPoints();

  // ── la pièce en trop, déjà rangée (fabriquée hors du montage : la sculpter prend du temps)
  if (p.termine) setTimeout(() => { piece = spectacle.piece(); ranger(piece, niche); }, 30);

  // ── clavier
  const majClavier = () => {
    const b: [string, () => void][] = [];
    if (etape === ETAPE.PELLICULE) b.push(['Ouvrir l’appareil et tirer la pellicule', () => void (ouvertApp ? tirerTout() : ouvrirAppareil())]);
    if (etape === ETAPE.NETTETE) b.push(['Monter la tête de l’agrandisseur', () => pas(0.05)], ['Descendre la tête de l’agrandisseur', () => pas(-0.05)]);
    if (etape === ETAPE.BAC) b.push(['Bercer le bac', () => void bercer()]);
    if (etape === ETAPE.CORDE) b.push(['Accrocher le tirage suivant', () => void accrocherSuivant()]);
    if (etape === ETAPE.ETOILES) {
      for (const k of [ROND, CARRE]) if (!tirages[k - ROND]) for (const w of ['ronde', 'carree'] as const) b.push([`Poser le tirage ${k === ROND ? 'rond' : 'carré'} dans la vitre ${w === 'ronde' ? 'ronde' : 'carrée'}`, () => void poserTirage(k, w)]);
      if (tirages[0] && tirages[1]) {
        FILS.forEach(([x, z], i) => b.push([`Lanterne ${i + 1} (fil ${x}, ${z}) : ${hauteurs[i] === null ? 'rangée sous son capuchon, éteinte' : `hauteur ${hauteurs[i]}`}. Flèches haut et bas.`, () => choisirLanterne(i)]));
        // ranger sous le capuchon, en clair : c'est le geste qu'on ne devine pas tout seul
        FILS.forEach((_, i) => b.push(hauteurs[i] === null
          ? [`Ressortir la lanterne ${i + 1} de son capuchon`, () => void amener(i, 4)]
          : [`Ranger la lanterne ${i + 1} sous son capuchon (elle s’éteint)`, () => void amener(i, CAPUCHON)]));
      }
    }
    for (const k of [0, 1, 2]) if (etape >= ETAPE.ETOILES) b.push([`Regarder le souvenir ${k + 1}`, () => void inspecter(k)]);
    const focus = (document.activeElement as HTMLElement)?.dataset?.l;
    clavier.replaceChildren(...b.map(([t, f], i) => {
      const e2 = elem<HTMLButtonElement>(`<button type="button" class="planchette"></button>`);
      e2.textContent = t;
      e2.addEventListener('click', () => { m.sfx.start(); f(); });
      if (t.startsWith('Lanterne')) {
        e2.dataset.l = String(i - b.findIndex(([x]) => x.startsWith('Lanterne')));
        e2.addEventListener('keydown', (ev) => {
          if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
          ev.preventDefault();
          const j = Number(e2.dataset.l);
          void amener(j, cran(hauteurs[j]!) + (ev.key === 'ArrowUp' ? 1 : -1));
        });
      }
      return e2;
    }));
    if (focus !== undefined) (clavier.querySelector(`[data-l="${focus}"]`) as HTMLElement | null)?.focus();
  };

  // ── étape 1 : développer
  let ouvertApp = false, pellicule = 0, accroches = 0;
  const ouvrirTiroir = async () => {
    s.coulisse(0.7);
    gsap.to(ch.tiroir.position, { z: ch.tiroir.userData.z0 + 0.6, duration: dure(0.8), ease: 'power2.out' });
    await pause(dure(0.75) * 1000);
    s.butee(0.7);
    m.secouer(0.25);
    const o = { u: 1 };
    gsap.to(o, { u: 0, duration: dure(0.7), ease: 'back.out(1.6)', onUpdate: () => ch.replier(o.u) });
    setTimeout(() => s.butee(0.4), dure(0.5) * 1000);
    await pause(dure(0.6) * 1000);
    ch.kit.visible = true;
    ch.kit.scale.setScalar(0.0001);
    gsap.to(ch.kit.scale, { x: 1, y: 1, z: 1, duration: dure(0.8), ease: 'elastic.out(1,.5)' });
    s.ploc(0);
    s.ploc(5);
    m.fx.spark(monde(ch.kit), 14, V(0, 1, 0.4), 0.7, 0.9, ['#ffd27a', '#fff0c0'], 0.025, 0.7);
  };
  const fermerTiroir = async () => {
    gsap.to(ch.kit.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: dure(0.4), ease: 'back.in(2)' });
    await pause(dure(0.4) * 1000);
    ch.kit.visible = false;
    const o = { u: 0 };
    gsap.to(o, { u: 1, duration: dure(0.6), ease: 'power2.inOut', onUpdate: () => ch.replier(o.u) });
    await pause(dure(0.6) * 1000);
    s.butee(0.5);
    s.coulisse(0.6);
    gsap.to(ch.tiroir.position, { z: ch.tiroir.userData.z0, duration: dure(0.7), ease: 'power2.in' });
    await pause(dure(0.7) * 1000);
    s.butee(1);
    m.secouer(0.3);
  };
  const ouvrirAppareil = async () => {
    if (ouvertApp || occupe) return;
    occupe = true;
    progres();
    ouvertApp = true;
    ecraser(ch.corpsApp, 1.4);
    s.declic();
    const fl = (ch.flash.material as THREE.ShaderMaterial).uniforms.o!;
    gsap.fromTo(fl, { value: m.calme ? 0.2 : 1 }, { value: 0, duration: 0.7 });
    vibrer([12, 45, 30]);
    m.say('Vingt-quatre poses. Que des chats, j’espère.', 3.4);
    await pause(dure(0.6) * 1000);
    s.cliquet(0.5);
    gsap.to(ch.volet.rotation, { y: -1.9, duration: dure(0.6), ease: 'back.out(2)' });
    await pause(dure(0.35) * 1000);
    // la cartouche saute et roule jusqu'au début de la bande
    const c = ch.cartouche;
    c.scale.setScalar(1);
    const de = c.position.clone(), vers = V(0.18, 0, 0.1);
    const o = { u: 0 };
    s.ploc(3);
    await new Promise<void>((fin) => gsap.to(o, {
      u: 1, duration: dure(0.55), ease: 'power1.inOut',
      onUpdate: () => { c.position.lerpVectors(de, vers, o.u); c.position.y = Math.sin(o.u * Math.PI) * 0.12; c.rotation.z = -o.u * Math.PI * 2; },
      onComplete: () => fin(),
    }));
    s.butee(0.3);
    c.rotation.z = 0;
    ch.tirer(0.06);
    etincelles(c, 8);
    occupe = false;
    majClavier();
    if (!m.calme) gsap.fromTo(ch.bande.position, { y: 0.03 }, { y: 0.004, duration: 0.6, ease: 'bounce.out' });
    m.say('Maintenant, la pellicule. Tire sur la languette.', 4);
  };
  const tirerBande = (u: number) => {
    const avant = Math.floor(pellicule * 6);
    pellicule = Math.max(pellicule, Math.min(1, u));
    ch.tirer(Math.max(0.06, pellicule));
    if (Math.floor(pellicule * 6) > avant) vibrer(6);
    ch.cartouche.rotation.y = -pellicule * 12;
  };
  const finirBande = async () => {
    occupe = true;
    progres();
    s.papier();
    // la bande file dans l'agrandisseur
    const o = { u: 0 };
    await new Promise<void>((fin) => gsap.to(o, { u: 1, duration: dure(0.6), ease: 'power2.in', onUpdate: () => { ch.bande.scale.x = ch.LONG * (1 - o.u) + 0.0001; ch.bande.position.x = -0.3 + o.u * 0.36; }, onComplete: () => fin() }));
    ch.bande.visible = false;
    s.cliquet(0.6);
    ecraser(ch.tete, 1);
    gsap.to(ch.cartouche.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: dure(0.3), delay: dure(0.2) });
    m.say('Doucement. Les souvenirs, ça se froisse.', 3.6);
    etape = ETAPE.NETTETE;
    sauver();
    await pause(dure(0.6) * 1000);
    allumerAgrandisseur(true);
    cadrer('agrandisseur');
    occupe = false;
    majClavier();
    setTimeout(() => { if (etape === ETAPE.NETTETE) m.say(m.mobile ? 'Fais glisser la tête de l’agrandisseur jusqu’à voir le grain.' : 'Monte ou descends la tête jusqu’à voir le grain.', 5); }, 1600);
  };
  const tirerTout = async () => {
    if (occupe) return;
    if (!ouvertApp) return ouvrirAppareil();
    const o = { u: pellicule };
    await new Promise<void>((fin) => gsap.to(o, { u: 1, duration: dure(0.9), ease: 'power1.inOut', onUpdate: () => tirerBande(o.u), onComplete: () => fin() }));
    await finirBande();
  };
  const allumerAgrandisseur = (oui: boolean) => {
    const pm = ch.proj.material as THREE.ShaderMaterial;
    gsap.to(pm.uniforms.lum!, { value: oui ? 1 : 0, duration: dure(0.4) });
    gsap.to((ch.cone.material as THREE.ShaderMaterial).uniforms.o!, { value: oui ? 0.25 : 0, duration: dure(0.4) });
    if (oui) s.allumer();
  };
  let dansNet = false;
  const majNet = () => {
    const ok = Math.abs(ch.tete.userData.t - NET) < 0.035;
    if (ok && !dansNet) { s.net(); vibrer(12); }
    dansNet = ok;
  };
  const pas = (dd: number) => {
    if (etape !== ETAPE.NETTETE || occupe) return;
    progres();
    const t2 = Math.max(0, Math.min(1, ch.tete.userData.t + dd));
    gsap.to(ch.tete.userData, { t: t2, duration: dure(0.25), onUpdate: () => regler(ch.tete.userData.t), onComplete: () => { majNet(); if (dansNet) void exposer(); } });
    s.cliquet(t2);
    ecraser(ch.molette, 1);
  };
  const exposer = async () => {
    if (occupe || etape !== ETAPE.NETTETE) return;
    occupe = true;
    progres();
    gsap.to(ch.tete.userData, { t: NET, duration: dure(0.2), onUpdate: () => regler(ch.tete.userData.t) });
    m.say('Net. Comme mes moustaches.', 3);
    m.bella.follow(monde(ch.proj), 2);
    await pause(dure(0.5) * 1000);
    // exposition : la lampe s'emballe une seconde
    const pm = ch.proj.material as THREE.ShaderMaterial;
    s.declic();
    gsap.to(pm.uniforms.lum!, { value: 2.6, duration: dure(0.15) });
    gsap.to((ch.cone.material as THREE.ShaderMaterial).uniforms.o!, { value: 0.8, duration: dure(0.15) });
    await pause(dure(1.1) * 1000);
    allumerAgrandisseur(false);
    s.declic();
    // cinq feuilles blanches glissent du margeur et plongent dans le bac
    etape = ETAPE.BAC;
    sauver();
    cadrer('bac', 1.1);
    for (let k = 0; k < 5; k++) {
      const tr = ch.tirages[k]!;
      tr.rev.value = 0;
      tr.g.visible = true;
      const de = monde(ch.proj), q = new THREE.Quaternion();
      ch.auBain(k);
      m.rafraichir();
      const vers = tr.g.position.clone(), rv = tr.g.quaternion.clone();
      const local = ch.bacCorps.worldToLocal(de.clone());
      tr.g.position.copy(local);
      q.copy(rv);
      const o = { u: 0 };
      gsap.to(o, {
        u: 1, duration: dure(0.6), delay: dure(0.15 * k), ease: 'power1.in',
        onStart: () => s.papier(),
        onUpdate: () => { tr.g.position.lerpVectors(local, vers, o.u); tr.g.position.y += Math.sin(o.u * Math.PI) * 0.12; tr.g.rotation.z = (k - 2) * 0.2 + (1 - o.u) * 1.2; },
        onComplete: () => { s.clapotis(0.6); bain.vs += 3; m.fx.spark(monde(ch.bac, V(0, 0.05, 0)), 5, V(0, 1, 0), 0.8, 0.7, ['#ffb0a0', '#ffffff'], 0.03, 0.5); },
      });
    }
    await pause(dure(1.5) * 1000);
    occupe = false;
    majClavier();
    m.say('Berce le bac. Pas trop : les images ont le mal de mer.', 5);
  };
  // le bain
  const avancerBain = (q: number) => {
    if (etape !== ETAPE.BAC) return;
    bain.progres = Math.min(1, bain.progres + q);
    ch.tirages.forEach((tr, k) => { tr.rev.value = Math.max(0, Math.min(1, bain.progres * 1.35 - k * 0.07)); });
    if (bain.progres >= 1) void bainFini();
  };
  let dernierClapotis = 0;
  const pencher = (a: number) => {
    const avant = ch.bacCorps.rotation.z;
    ch.bacCorps.rotation.z = a;
    const dv = Math.abs(a - avant);
    avancerBain(dv * 0.32);
    if (dv > 0.012 && performance.now() - dernierClapotis > 160) { dernierClapotis = performance.now(); s.clapotis(Math.min(1, dv * 12)); vibrer(5); }
  };
  const bercer = async () => {
    if (etape !== ETAPE.BAC || occupe) return;
    progres();
    ecraser(ch.bac, 0.6);
    const o = { a: ch.bacCorps.rotation.z };
    await new Promise<void>((fin) => gsap.timeline({ onComplete: () => fin() })
      .to(o, { a: 0.3, duration: dure(0.25), ease: 'sine.inOut', onUpdate: () => pencher(o.a) })
      .to(o, { a: -0.3, duration: dure(0.4), ease: 'sine.inOut', onUpdate: () => pencher(o.a) })
      .to(o, { a: 0, duration: dure(0.3), ease: 'sine.inOut', onUpdate: () => pencher(o.a) }));
    if (m.calme) avancerBain(0.26);
  };
  let bainOk = false;
  const bainFini = async () => {
    if (bainOk) return;
    bainOk = true;
    occupe = true;
    glisse = null;
    gsap.to(ch.bacCorps.rotation, { z: 0, duration: dure(0.5), ease: 'elastic.out(1,.4)' });
    s.accord();
    m.fx.spark(monde(ch.bac, V(0, 0.06, 0)), 14, V(0, 1, 0.2), 0.6, 0.8, ['#ffd0c8', '#fff0c0', '#ffffff'], 0.022, 0.7);
    etape = ETAPE.CORDE;
    sauver();
    await pause(dure(0.8) * 1000);
    m.say('Elles sont montées. Accrochons-les, qu’elles sèchent.', 4.5);
    cadrer('corde', 1.1);
    occupe = false;
    majClavier();
  };
  // accrocher
  const REMARQUES = [
    'Moi, sur la colline. Très réussie.',
    'Le café. Je n’avais pas peur du tout.',
    'La musique. Je dormais à peine.',
    'Des étoiles, en rond.',
    'Et en carré. Drôle d’idée, pour des étoiles.',
  ];
  const poseVue = (h: number) => {
    // devant la caméra, assez grand pour être regardé
    const dist = 1.6, f = new THREE.Vector3();
    m.cam.getWorldDirection(f);
    const pos = m.cam.position.clone().addScaledVector(f, dist);
    const hv = 2 * dist * Math.tan((m.cam.fov * Math.PI) / 360) * (m.portrait() ? 0.42 : 0.6);
    return { p: pos, q: m.cam.quaternion.clone(), s: hv / h };
  };
  const vol = (o: THREE.Object3D, vers: () => { p: THREE.Vector3; q: THREE.Quaternion; s: number }, duree: number, arc = 0.2) => new Promise<void>((fin) => {
    m.scene.attach(o);
    m.rafraichir();
    const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x, u = { t: 0 };
    gsap.to(u, {
      t: 1, duration: dure(duree), ease: 'power2.inOut',
      onUpdate: () => {
        const c = vers();
        o.position.lerpVectors(p0, c.p, u.t);
        o.position.y += Math.sin(u.t * Math.PI) * arc;
        o.quaternion.slerpQuaternions(q0, c.q, u.t);
        o.scale.setScalar(s0 + (c.s - s0) * u.t);
      },
      onComplete: () => fin(),
    });
  });
  const surPlace = (k: number) => () => {
    const { p: pl, ry } = ch.place(k);
    const w = face.localToWorld(pl.clone()), q = new THREE.Quaternion();
    face.getWorldQuaternion(q);
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)));
    const sc = new THREE.Vector3();
    face.getWorldScale(sc);
    return { p: w, q, s: sc.x };
  };
  const accrocherSuivant = async () => {
    if (etape !== ETAPE.CORDE || occupe || accroches >= 5) return;
    occupe = true;
    progres();
    const k = accroches, tr = ch.tirages[k]!;
    s.clapotis(0.4);
    s.papier();
    m.fx.spark(monde(tr.g), 6, V(0, -1, 0), 0.5, 0.4, ['#ffd0c8', '#ffffff'], 0.025, 0.6);
    tr.g.visible = true;
    await vol(tr.g, () => poseVue(tr.h), 0.75, 0.15);
    m.say(REMARQUES[k]!, 3);
    s.ploc(k * 2);
    // l'image reste un instant devant nous, puis rejoint la corde
    const u = { t: 0 };
    await new Promise<void>((fin) => gsap.to(u, { t: 1, duration: dure(1.5), onUpdate: () => { const c = poseVue(tr.h); tr.g.position.copy(c.p); tr.g.quaternion.copy(c.q); tr.g.rotation.z += Math.sin(u.t * 6) * 0.01; }, onComplete: () => fin() }));
    await vol(tr.g, surPlace(k), 0.7, 0.1);
    ch.accrocher(k);
    m.rafraichir();
    s.pince_linge();
    vibrer(9);
    gsap.fromTo(tr.g.rotation, { x: 0.4 }, { x: 0, duration: dure(1.2), ease: 'elastic.out(1,.25)' });
    accroches++;
    occupe = false;
    if (accroches < 5) return;
    await pause(dure(0.8) * 1000);
    await fermerTiroir();
    etape = ETAPE.ETOILES;
    sauver();
    cadrer('large', 1.1);
    await pause(dure(0.9) * 1000);
    // la nuit se réveille : les lanternes s'allument une à une
    for (const l of v.lanternes) { setTimeout(() => { l.lumT = 1; s.allumer(); l.bvx += 1.5; }, dure(0.14) * 1000 * l.i); }
    await pause(dure(1.4) * 1000);
    m.say('Chaque tirage d’étoiles a son cadre. Comme chaque chat a son carton.', 5.5);
    entrerEtoiles();
  };

  // ── étape 2 : les tirages étoilés dans leurs vitres
  let tirageChoisi = -1;
  const etiqueterVitres = (oui: boolean) => {
    v.ronde.verre.userData.tag = oui ? 'ep:24:vitre:ronde' : undefined;
    v.carree.verre.userData.tag = oui ? 'ep:24:vitre:carree' : undefined;
    m.rafraichir();
  };
  const choisirTirage = (k: number) => {
    if (tirageChoisi === k) { reposer(); return; }
    reposer();
    tirageChoisi = k;
    const tr = ch.tirages[k]!;
    s.papier();
    ecraser(tr.o, 1);
    gsap.to(tr.g.position, { y: tr.g.position.y + 0.06, duration: dure(0.3), ease: 'back.out(2)' });
    gsap.fromTo(tr.g.rotation, { z: 0.25 }, { z: 0, duration: dure(1), ease: 'elastic.out(1,.3)' });
    etiqueterVitres(true);
    m.say('Et maintenant, sa vitre.', 2.6);
  };
  const reposer = () => {
    if (tirageChoisi < 0) return;
    const k = tirageChoisi;
    tirageChoisi = -1;
    const { p: pl } = ch.place(k);
    gsap.to(ch.tirages[k]!.g.position, { y: pl.y, duration: dure(0.4), ease: 'bounce.out' });
    etiqueterVitres(false);
  };
  const poserTirage = async (k: number, w: 'ronde' | 'carree') => {
    if (occupe || etape !== ETAPE.ETOILES || tirages[k - ROND]) return;
    occupe = true;
    progres();
    tirageChoisi = -1;
    etiqueterVitres(false);
    const tr = ch.tirages[k]!, cible = vitres[w].verre;
    const surVitre = () => {
      const pp = monde(cible, V(0, 0, 0.05)), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      cible.getWorldQuaternion(q);
      cible.getWorldScale(sc);
      return { p: pp, q, s: (sc.x * (2 * 3.2 * SP)) / 0.17 };
    };
    if (!entre(k - ROND, w)) {
      // il n'entre pas : il bute contre le cadre et revient
      const de = { p: tr.g.getWorldPosition(V()), q: tr.g.getWorldQuaternion(new THREE.Quaternion()), s: tr.g.getWorldScale(V()).x };
      await vol(tr.g, () => { const c = surVitre(); return { p: de.p.clone().lerp(c.p, 0.75), q: c.q, s: de.s * 1.6 }; }, 0.45, 0.05);
      s.refus();
      vibrer([8, 30, 8]);
      m.secouer(0.25);
      gsap.fromTo(tr.g.rotation, { z: 0.3 }, { z: 0, duration: 0.5, ease: 'elastic.out(1,.3)' });
      m.say(k === ROND ? 'Rond dans un carré. Audacieux. Non.' : 'Un carré dans un rond ? Même moi, je n’essaie pas.', 3.4);
      await pause(dure(0.3) * 1000);
      await vol(tr.g, surPlace(k), 0.5, 0.05);
      ch.accrocher(k);
      m.rafraichir();
      occupe = false;
      return;
    }
    s.papier();
    await vol(tr.g, surVitre, 0.8, 0.1);
    s.butee(0.5);
    vibrer(14);
    // il se plaque sur le verre ; ses étoiles s'y gravent une à une
    const reps = vitres[w].reperes;
    tirages[k - ROND] = true;
    sauver();
    for (let j = 0; j < reps.length; j++) {
      setTimeout(() => {
        reps[j]!.m.userData.cible = 0.45;
        s.graver(j);
        m.fx.spark(monde(reps[j]!.m), 4, V(0, 0, 1), 0.6, 0.6, ['#ffffff', '#cfe0ff'], 0.03, 0.4);
      }, dure(0.11) * 1000 * j);
    }
    tr.m.transparent = true;
    gsap.to(tr.m, { opacity: 0, duration: dure(1.1), delay: dure(0.5), onComplete: () => { tr.g.visible = false; } });
    await pause(dure(1.2) * 1000);
    majPoints();
    occupe = false;
    majClavier();
    if (tirages[0] && tirages[1]) {
      m.say('Voilà nos repères. Glisse les lanternes pour les allumer. Huit lanternes, sept étoiles : celle de trop se range tout en haut, sous son capuchon.', 8);
      choisirLanterne(4, 3);
      aide.montrer(true);
    } else m.say(w === 'ronde' ? 'Gravé. Il en reste un.' : 'Gravé. Et l’autre ?', 2.8);
  };
  const entrerEtoiles = () => {
    montrerVues(true);
    majPoints();
    majClavier();
    if (tirages[0] && tirages[1]) aide.montrer(true);
  };

  // ── les lanternes
  let glisse: { l: Lanterne; c: number; y0: number; x0: number; bouge: boolean; ecrans: number[]; decal: number; dernier: number } | null = null;
  const interactives = () => etape === ETAPE.ETOILES && tirages[0] && tirages[1] && !occupe;
  /** Lanterne la plus proche d'un point de l'écran : distance au segment corps–capuchon, en pixels. */
  const lanterneSous = (x: number, y: number, seuil = 46) => {
    let best: Lanterne | null = null, dmin = seuil;
    for (const q of v.lanternes) {
      const [ax, ay] = ecran(monde(q.corps)), [fx, fz] = FILS[q.i]!;
      const [bx, by] = ecran(monde(v.cube, V(grille(fx!), YCAP, grille(fz!))));
      const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      // le corps l'emporte un peu sur le fil d'une voisine
      const d = Math.hypot(x - (ax + u * dx), y - (ay + u * dy)) + (u > 0.08 ? 8 : 0);
      if (d < dmin) { dmin = d; best = q; }
    }
    return best;
  };
  const projeterCrans = (l: Lanterne) => {
    const [x, z] = FILS[l.i]!;
    return [0, 1, 2, 3, 4, 5].map((c) => ecran(monde(v.cube, V(grille(x!), yCran(c), grille(z!))))[1]);
  };
  const cranSous = (ecrans: number[], y: number) => {
    // ecrans[c] décroît quand c monte ; interpolation par morceaux
    if (y >= ecrans[0]!) return 0;
    for (let c = 0; c < 5; c++) { const a = ecrans[c]!, b = ecrans[c + 1]!; if (y <= a && y >= b) return c + (a - y) / (a - b || 1); }
    return CAPUCHON;
  };
  let ditRonde = false, ditCarree = false, ditEteinte = false;
  const changer = (i: number, c: number) => {
    const avant = hauteurs[i] ?? null;
    hauteurs = poser(hauteurs, i, c);
    const apres = hauteurs[i] ?? null;
    if (avant === apres) return false;
    const l = v.lanternes[i]!;
    vibrer(8);
    if (apres === null) { l.lumT = 0; s.eteindre(); (l.coiffe.material as THREE.ShaderMaterial).uniforms.o!.value = 1.9; l.bvz += 1.6; m.fumer(monde(v.cube, V(grille(FILS[i]![0]!), yCran(CAPUCHON) + 0.12, grille(FILS[i]![1]!))), 0.4); }
    else if (avant === null) { l.lumT = 1; s.allumer(); }
    majPoints();
    progres();
    return true;
  };
  let allumesAvant = -1;
  const compter = () => { const l = lire(hauteurs); return l.ronde.allumes.filter(Boolean).length + l.carree.allumes.filter(Boolean).length; };
  const relacher = (l: Lanterne) => {
    // un seul son par geste : la corde qui se tend, et une note douce si des repères se sont allumés
    const n = compter();
    if (hauteurs[l.i] !== null) s.pince(cran(hauteurs[l.i]!) / 5);
    if (allumesAvant >= 0 && n > allumesAvant) s.repere(n, 0.12);
    allumesAvant = n;
    l.bvx += (Math.random() - 0.5) * 3;
    l.bvz += (Math.random() - 0.5) * 3;
    // les voisines se balancent, avec un petit retard
    v.lanternes.forEach((o) => {
      if (o === l) return;
      const [a, b] = FILS[o.i]!, [c, e] = FILS[l.i]!, dd = Math.hypot(a! - c!, b! - e!);
      if (dd < 2.3) setTimeout(() => { o.bvx += (Math.random() - 0.5) * 1.4 / dd; o.bvz += (Math.random() - 0.5) * 1.4 / dd; }, 70 * dd);
    });
    sauver();
    majClavier();
    verifier();
  };
  const amener = async (i: number, c: number) => {
    if (!interactives()) return;
    const cible = Math.max(0, Math.min(CAPUCHON, c));
    choisirLanterne(i, 2.5);
    ecraser(v.lanternes[i]!.corps, 1);
    while (cran(hauteurs[i]!) !== cible) {
      changer(i, cran(hauteurs[i]!) + Math.sign(cible - cran(hauteurs[i]!)));
      await pause(dure(0.12) * 1000);
    }
    relacher(v.lanternes[i]!);
  };
  const verifier = () => {
    if (gagne(hauteurs)) return void gagner();
    const r = vitreJuste(hauteurs, 'ronde'), c = vitreJuste(hauteurs, 'carree');
    if (r && !ditRonde) { ditRonde = true; setTimeout(() => m.say('La ronde est contente. La carrée, beaucoup moins.', 4.6), 600); }
    else if (c && !ditCarree) { ditCarree = true; setTimeout(() => m.say('La carrée est parfaite. Et la ronde, alors ?', 4.6), 600); }
    else if (hauteurs.some((h) => h === null) && !ditEteinte) { ditEteinte = true; setTimeout(() => m.say('Éteinte. Elle boude, là-haut.', 3), 400); }
  };

  // ── examen d'une photo souvenir
  const voile = elem<HTMLButtonElement>('<button type="button" id="ch-voile" aria-label="Reposer la photo"></button>');
  let examen: Promise<void> | null = null;
  const inspecter = (k: number) => {
    if (examen || occupe) return examen;
    const tr = ch.tirages[k]!;
    occupe = true;
    s.papier();
    m.bella.follow(monde(tr.g), 2);
    examen = (async () => {
      await vol(tr.g, () => poseVue(tr.h), 0.6, 0.05);
      document.body.append(voile);
      requestAnimationFrame(() => voile.classList.add('la'));
      voile.focus({ preventScroll: true });
      let tenir = true;
      const suivre = () => { if (!tenir) return; const c = poseVue(tr.h); tr.g.position.copy(c.p); tr.g.quaternion.copy(c.q); requestAnimationFrame(suivre); };
      suivre();
      await new Promise<void>((fin) => { voile.onclick = () => fin(); voile.onkeydown = (ev) => { if (ev.key === 'Escape') fin(); }; });
      tenir = false;
      voile.classList.remove('la');
      setTimeout(() => voile.remove(), 300);
      s.papier();
      await vol(tr.g, surPlace(k), 0.55, 0.05);
      ch.accrocher(k);
      m.rafraichir();
      s.pince_linge();
      occupe = false;
      examen = null;
    })();
    return examen;
  };

  // ── relances (sans texte imposé : Bella regarde, l'objet frétille)
  const relancer = () => {
    const viser = (o: THREE.Object3D, t2: string) => { ecraser(o, 1.6); m.bella.follow(monde(o), 2.5); if (relance <= 2) m.say(t2, 4); };
    if (etape === ETAPE.PELLICULE) viser(ouvertApp ? ch.cartouche : ch.corpsApp, ouvertApp ? 'La languette. Tire-la vers l’agrandisseur.' : 'L’appareil. Touche-le, il ne mord pas.');
    else if (etape === ETAPE.NETTETE) viser(ch.tete, 'La tête de l’agrandisseur monte et descend. Cherche le grain.');
    else if (etape === ETAPE.BAC) viser(ch.bac, 'Berce-le. Comme un chat qu’on endort.');
    else if (etape === ETAPE.CORDE) viser(ch.bac, 'Touche le bac : un tirage à la fois, sur la corde.');
    else if (etape === ETAPE.ETOILES && !(tirages[0] && tirages[1])) viser(ch.tirages[!tirages[0] ? ROND : CARRE]!.o, 'Les tirages d’étoiles, sur la corde. Chacun dans sa vitre.');
  };

  /**
   * Un toucher dans le vide ne reste jamais sans réponse : selon l'étape, il fait le geste attendu
   * (bercer, accrocher), prend le tirage le plus proche, ou fait sautiller ce qu'il faut toucher.
   */
  const inviter = (x: number, y: number) => {
    if (examen || occupe) return;
    if (etape === ETAPE.BAC) return void bercer();
    if (etape === ETAPE.CORDE) return void accrocherSuivant();
    if (etape === ETAPE.ETOILES && !(tirages[0] && tirages[1])) {
      const proche = [ROND, CARRE].filter((k) => !tirages[k - ROND]).map((k) => { const [a, b] = ecran(monde(ch.tirages[k]!.g)); return { k, d: Math.hypot(a - x, b - y) }; }).sort((a, b) => a.d - b.d)[0];
      if (tirageChoisi < 0 && proche && proche.d < 70) return choisirTirage(proche.k);
      if (tirageChoisi >= 0) {
        // la vitre la plus proche du doigt reçoit le tirage choisi
        const w = (['ronde', 'carree'] as const).map((k) => { const [a, b] = ecran(monde(vitres[k].verre)); return { k, d: Math.hypot(a - x, b - y) }; }).sort((a, b) => a.d - b.d)[0]!;
        if (w.d < 260) return void poserTirage(tirageChoisi, w.k);
        return reposer();
      }
      for (const k of [ROND, CARRE]) if (!tirages[k - ROND]) { ecraser(ch.tirages[k]!.o, 0.7); etincelles(ch.tirages[k]!.o, 3); }
      return;
    }
    if (etape === ETAPE.ETOILES) {
      const l = lanterneSous(x, y, 90);
      if (l) { choisirLanterne(l.i, 2.6); ecraser(l.corps, 0.6); l.bvx += 1; s.pince(cran(hauteurs[l.i]!) / 5); }
      return;
    }
    const cible = etape === ETAPE.PELLICULE ? (ouvertApp ? ch.bande : ch.corpsApp) : etape === ETAPE.NETTETE ? ch.tete : null;
    if (cible) { ecraser(cible, 0.6); etincelles(cible, 3); s.ploc(0); }
  };

  // ── gestes
  let balayage: { x: number; y: number } | null = null;
  ctx.gestes({
    toucher(nom, h) {
      m.sfx.start();
      if (examen) return;
      const [quoi, arg] = nom.split(':');
      if (quoi === 'appareil') { if (etape === ETAPE.PELLICULE) void ouvrirAppareil(); else { ecraser(ch.corpsApp); s.declic(); } return; }
      if (quoi === 'tiroir') { s.butee(0.4); ecraser(ch.tiroir, 0.5); return; }
      if (quoi === 'bac') { if (etape === ETAPE.CORDE) void accrocherSuivant(); else { ecraser(ch.bac, 0.5); s.clapotis(0.3); } return; }
      if (quoi === 'tirage') {
        const k = Number(arg);
        if (etape === ETAPE.CORDE) return void accrocherSuivant();
        if (k < ROND || etape !== ETAPE.ETOILES) return void inspecter(k);
        return choisirTirage(k);
      }
      if (quoi === 'vitre' && tirageChoisi >= 0) return void poserTirage(tirageChoisi, arg as 'ronde' | 'carree');
      if (quoi === 'lanterne') {
        const l = v.lanternes[Number(arg)]!;
        ecraser(l.corps);
        l.bvx += 1.2;
        s.pince(0.3);
        if (etape === ETAPE.ETOILES && !(tirages[0] && tirages[1])) m.say('D’abord, les étoiles dans leurs cadres.', 3);
        else if (etape < ETAPE.ETOILES) m.say('Pas encore. On développe d’abord.', 3);
        return;
      }
      if (quoi === 'fond') { const [x, y] = ecran(h.point); return inviter(x, y); }
    },
    saisir(nom, h) {
      m.sfx.start();
      if (occupe || examen) return false;
      const [quoi, arg] = nom.split(':');
      const [x, y] = ecran(h.point);
      // Vues de face, les lanternes s'alignent (c'est tout l'intérêt) et se cachent l'une l'autre, et le
      // fond invisible passe devant les plus lointaines : on prend la lanterne la plus proche du doigt
      // à l'écran, corps ou fil, avec une marge généreuse. Pas besoin de viser au pixel.
      const l0 = (quoi === 'lanterne' || quoi === 'fond') && interactives() ? lanterneSous(x, y) ?? (quoi === 'lanterne' ? v.lanternes[Number(arg)]! : null) : null;
      if (l0) {
        const l = l0, ecrans = projeterCrans(l);
        allumesAvant = compter();
        glisse = { l, c: cran(hauteurs[l.i]!), y0: y, x0: x, bouge: false, ecrans, decal: y - ecrans[Math.round(Math.min(5, l.y))]!, dernier: cran(hauteurs[l.i]!) };
        choisirLanterne(l.i, 999);
        ecraser(l.corps);
        s.cran(cran(hauteurs[l.i]!));
        etincelles(l.corps, 4);
        vibrer(6);
        return true;
      }
      if (quoi === 'amorce' && etape === ETAPE.PELLICULE && ouvertApp) {
        mode = 'bande';
        s.papier();
        return true;
      }
      if (quoi === 'tete' && etape === ETAPE.NETTETE) {
        mode = 'tete';
        const [, ya] = ecran(monde(ch.agr, V(0, 0.14, -0.07))), [, yb] = ecran(monde(ch.agr, V(0, 0.44, -0.07)));
        teteGeste = { ya, yb, y0: y, t0: ch.tete.userData.t, bouge: false };
        ecraser(ch.molette, 1);
        s.cliquet(0.2);
        return true;
      }
      if (quoi === 'bac' && etape === ETAPE.BAC) { mode = 'bac'; bacGeste = { x0: x, a0: ch.bacCorps.rotation.z, bouge: false }; ecraser(ch.bac, 0.4); return true; }
      if (quoi === 'tirage' && etape === ETAPE.ETOILES && Number(arg) >= ROND && !tirages[Number(arg) - ROND]) {
        mode = 'tirage';
        tirageGeste = { k: Number(arg), x0: x, y0: y, bouge: false };
        return true;
      }
      if (quoi === 'fond' && vuesLibres) { mode = 'fond'; balayage = { x, y }; return true; }
      return false;
    },
    glisser(x, y) {
      if (glisse?.l) {
        const g = glisse;
        if (!g.bouge && Math.hypot(x - g.x0, y - g.y0) > 6) g.bouge = true;
        if (!g.bouge) return;
        g.c = cranSous(g.ecrans, y - g.decal);
        const n = Math.round(Math.max(0, Math.min(CAPUCHON, g.c)));
        if (n !== g.dernier) { g.dernier = n; changer(g.l.i, n); }
        return;
      }
      if (mode === 'bande') {
        const a = ecran(monde(ch.bande, V(0, 0, 0))), b = ecran(monde(ch.kit, V(-0.3 + ch.LONG * Math.cos(0.12), 0, 0.58 - ch.LONG * Math.sin(0.12))));
        const dx = b[0] - a[0], dy = b[1] - a[1], u = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
        tirerBande(u);
        return;
      }
      if (mode === 'tete' && teteGeste) {
        const g = teteGeste;
        if (Math.abs(y - g.y0) > 5) g.bouge = true;
        const t2 = Math.max(0, Math.min(1, g.t0 + (y - g.y0) / (g.yb - g.ya || -1)));
        regler(t2);
        majNet();
        return;
      }
      if (mode === 'bac' && bacGeste) {
        if (Math.abs(x - bacGeste.x0) > 6) bacGeste.bouge = true;
        pencher(Math.max(-0.38, Math.min(0.38, bacGeste.a0 - ((x - bacGeste.x0) / Math.min(innerWidth, 700)) * 1.6)));
        return;
      }
      if (mode === 'tirage' && tirageGeste) {
        if (Math.hypot(x - tirageGeste.x0, y - tirageGeste.y0) > 10) tirageGeste.bouge = true;
        const tr = ch.tirages[tirageGeste.k]!, r = m.rayon(x, y), plan = new THREE.Plane();
        const n = V();
        m.cam.getWorldDirection(n);
        plan.setFromNormalAndCoplanarPoint(n.negate(), tr.g.getWorldPosition(V()));
        const pt = r.ray.intersectPlane(plan, V());
        if (pt && tirageGeste.bouge) tr.g.position.copy(tr.g.parent!.worldToLocal(pt.add(V(0, -0.03, 0))));
      }
    },
    lacher(x, y) {
      if (glisse?.l) {
        const g = glisse;
        glisse = null;
        if (!g.bouge) { choisirLanterne(g.l.i, 2.6); g.l.bvx += 1; s.pince(cran(hauteurs[g.l.i]!) / 5); return; }
        choisirLanterne(g.l.i, 1.6);
        relacher(g.l);
        return;
      }
      glisse = null;
      const md = mode;
      mode = null;
      if (md === 'bande') {
        if (pellicule > 0.9) { tirerBande(1); void finirBande(); }
        else if (pellicule < 0.12) void tirerTout();
        else { s.papier(); m.say('Encore un peu. Jusqu’à l’agrandisseur.', 2.6); }
        progres();
        return;
      }
      if (md === 'tete' && teteGeste) {
        const g = teteGeste;
        teteGeste = null;
        if (!g.bouge) return pas(ch.tete.userData.t > 0.9 ? -0.9 : 0.1);
        progres();
        majNet();
        if (dansNet) void exposer();
        else s.cliquet(0.3);
        return;
      }
      if (md === 'bac' && bacGeste) {
        const b = bacGeste;
        bacGeste = null;
        if (!b.bouge) return void bercer();
        progres();
        gsap.to(ch.bacCorps.rotation, { z: 0, duration: dure(0.6), ease: 'elastic.out(1,.4)', onUpdate: () => avancerBain(0.002) });
        return;
      }
      if (md === 'tirage' && tirageGeste) {
        const g = tirageGeste;
        tirageGeste = null;
        if (!g.bouge) return choisirTirage(g.k);
        const r = m.rayon(x, y).intersectObjects([v.ronde.verre, v.carree.verre], false)[0];
        if (r) { tirageChoisi = -1; void poserTirage(g.k, r.object === v.ronde.verre ? 'ronde' : 'carree'); }
        else { s.papier(); const { p: pl } = ch.place(g.k); gsap.to(ch.tirages[g.k]!.g.position, { x: pl.x, y: pl.y, z: pl.z, duration: dure(0.5), ease: 'back.out(1.5)' }); }
        return;
      }
      if (md === 'fond' && balayage) {
        const dx = x - balayage.x, dy = y - balayage.y;
        balayage = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) pivoter(dx > 0 ? 1 : -1);
        else if (Math.hypot(dx, dy) < 14) inviter(x, y);
      }
    },
  });
  let mode: null | 'bande' | 'tete' | 'bac' | 'tirage' | 'fond' = null;
  let teteGeste: { ya: number; yb: number; y0: number; t0: number; bouge: boolean } | null = null;
  let bacGeste: { x0: number; a0: number; bouge: boolean } | null = null;
  let tirageGeste: { k: number; x0: number; y0: number; bouge: boolean } | null = null;

  // ── victoire
  const gagner = async () => {
    if (occupe || etape !== ETAPE.ETOILES) return;
    occupe = true;
    etape = ETAPE.RESOLU;
    sauver();
    aide.retirer();
    clavier.replaceChildren();
    ctx.peutReculer(false);
    selT = 0;
    await pause(dure(0.6) * 1000);
    await spectacle.jouer({
      ctx, v, s, cadrer: (k) => cadrer(k as Vue), montrerVues, suite, dure,
      surPiece: (pc) => { piece = pc; },
    });
    const pc = piece!;
    const depart = face.worldToLocal(pc.getWorldPosition(V()));
    await finirPli({
      ctx, piece: pc, depart, niche,
      remarque: 'Une lanterne qui boude. Il en reste une, évidemment.',
      titre: 'Quatrième pli',
      ligne: 'Les étoiles sont dépliées.',
      auRevoir: 'Demain, la nuit entière. Enfin, presque.',
    });
    occupe = false;
    ctx.peutReculer(true);
    montrerVues(true);
  };
  spectacle.preparer();
  // Aides aux parcours automatisés (absentes du site publié) : où viser à l'écran.
  if (import.meta.env.MODE !== 'production') {
    (window as unknown as Record<string, unknown>).__p4 = {
      etat: () => ({ etape, hauteurs: [...hauteurs], tirages: [...tirages], vue, occupe, examen: !!examen, choisi: tirageChoisi, mode }),
      lanterne: (i: number, c?: number) => { const [x, z] = FILS[i]!; return ecran(monde(v.cube, V(grille(x!), yCran(c ?? v.lanternes[i]!.y), grille(z!)))); },
      objet: (nom: string) => { const o = m.scene.getObjectByName(nom); return o ? ecran(o.getWorldPosition(V())) : null; },
      bande: (u: number) => ecran(monde(ch.kit, V(-0.3 + ch.LONG * u * Math.cos(0.12), 0.01, 0.58 - ch.LONG * u * Math.sin(0.12)))),
      tete: (t: number) => ecran(monde(ch.agr, V(0, 0.14 + t * 0.3 + 0.01, 0.01))),
      vitre: (w: 'ronde' | 'carree') => ecran(monde(vitres[w].verre, V(0.12, -0.15, 0))),
    };
  }

  return {
    entrer: () => {
      actif = true;
      m.sfx.start();
      if (p.termine) {
        cadrer('large');
        montrerVues(true);
        setTimeout(() => m.say('Déjà dépliée. Les étoiles sont sorties prendre l’air.', 4.5), 600);
        return;
      }
      if (etape === ETAPE.NEUF) {
        cadrer('large');
        setTimeout(() => plaque({
          titre: 'Pli 4', bouton: 'C’est parti', neige: true, calme: m.calme,
          lignes: [...CONSIGNE],
          souffle: () => { m.sfx.start(); if (Math.random() < 0.2) m.sfx.snow(); },
          surFerme: async () => {
            etape = ETAPE.PELLICULE;
            sauver();
            cadrer('appareil', 1.1);
            await pause(400);
            await ouvrirTiroir();
            m.say('Une chambre noire. Mon endroit préféré : on n’y voit rien.', 4.5);
            majClavier();
          },
        }), 700);
        return;
      }
      const reprise: Record<number, Vue> = { [ETAPE.PELLICULE]: 'appareil', [ETAPE.NETTETE]: 'agrandisseur', [ETAPE.BAC]: 'bac', [ETAPE.CORDE]: 'corde', [ETAPE.ETOILES]: 'large' };
      cadrer(reprise[etape] ?? 'large');
      if (etape === ETAPE.NETTETE) allumerAgrandisseur(true);
      if (etape === ETAPE.ETOILES) {
        entrerEtoiles();
        if (gagne(hauteurs)) { setTimeout(() => void gagner(), 900); return; }
      }
      majClavier();
      setTimeout(() => m.say('Te revoilà. On en était là.', 3.4), 700);
    },
    sortir: () => {
      actif = false;
      survol = -1;
      document.body.style.cursor = '';
      cam.lacher();
      montrerVues(false);
      aide.montrer(false);
      reposer();
      selT = 0;
    },
  };
}
