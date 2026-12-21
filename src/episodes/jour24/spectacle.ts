import gsap from 'gsap';
import * as THREE from 'three';
import type { Contexte } from '@/episodes/types';
import type { Rangement } from '../commun/fin';
import { pause } from '../commun/ui';
import { at, block, extrude, merge, prep, rivet, type G } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { glowSprite } from '@/monde/fx';
import { geometriePiece } from '@/monde/pieces';
import { COUSSINET, DOIGTS, FIL_ETEINT, TRACE_CHAT, type Point } from './regles';
import { nuage, texture } from './photos';
import type { Sons } from './son';
import { grille, RR, SOL, US, YC, yCran, type Vitrine, ZC, ZF } from './vitrine';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Petit pavillon sur le toit de la vitrine : c'est là que Bella range la lanterne boudeuse. */
export function construireNiche(face: THREE.Group): Rangement {
  const z = 0.8, y = 0.765 - 0.11 * (z - (ZC + 0.05)) / (ZF + 0.085 - (ZC + 0.05)) + 0.005;
  const g: G[] = [
    at(block(0.24, 0.035, 0.2, { color: '#6d3f3a', b: 0.012 }), 0, y + 0.017, z),
    at(block(0.2, 0.012, 0.16, { color: '#3a2236', b: 0.004 }), 0, y + 0.04, z),
  ];
  for (const sx of [-1, 1]) {
    g.push(at(block(0.025, 0.33, 0.025, { color: P.airelle, b: 0.008 }), sx * 0.1, y + 0.2, z - 0.07));
    g.push(at(block(0.025, 0.33, 0.025, { color: P.airelle, b: 0.008 }), sx * 0.1, y + 0.2, z + 0.07));
  }
  const toit = new THREE.Shape();
  toit.moveTo(-0.16, 0);
  toit.quadraticCurveTo(-0.06, 0.02, 0, 0.08);
  toit.quadraticCurveTo(0.06, 0.02, 0.16, 0);
  toit.closePath();
  g.push(extrude(toit, 0.2, 0.01, { color: '#b8673a' }).translate(0, y + 0.36, z - 0.1));
  g.push(at(rivet(0.02, { color: '#ffcf7a' }), 0, y + 0.445, z + 0.1));
  const o = new THREE.Mesh(merge(g), mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: 0.4 }));
  o.castShadow = o.receiveShadow = true;
  face.add(o);
  return { parent: face, position: V(0, y + 0.046, z), echelle: 0.0029, rotationY: 0 };
}

/** La pièce en trop : la lanterne verte, sculptée par le socle commun. Bras croisés en option. */
function fabriquerPiece(): THREE.Mesh {
  const piece = new THREE.Mesh(geometriePiece('lanterne'), mat({ kind: 'gouache', ss: 1.2 }));
  piece.name = 'piece:lanterne';
  piece.castShadow = true;
  piece.receiveShadow = true;
  // bras et mine renfrognée, retirés une fois la pièce rangée
  const b = new THREE.Group();
  b.name = 'bouderie';
  const mBras = mat({ kind: 'gouache' });
  const bras = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 19, 50, 6);
    const a = new THREE.Mesh(prep(new THREE.CapsuleGeometry(3.6, 22, 4, 8).rotateZ(Math.PI / 2).translate(-sx * 13, 0, 0), { color: '#6aa85a' }), mBras);
    a.castShadow = true;
    pivot.add(a);
    pivot.rotation.z = -sx * 1.25;
    pivot.userData.sx = sx;
    b.add(pivot);
    return pivot;
  };
  bras(-1);
  bras(1);
  const yeux = new THREE.Mesh(merge([at(block(6, 1.8, 2, { color: '#2a1a2e', b: 0.5 }), -6.5, 60, 21, 0, 0, -0.25), at(block(6, 1.8, 2, { color: '#2a1a2e', b: 0.5 }), 6.5, 60, 21, 0, 0, 0.25), at(block(4, 2.6, 2, { color: '#2a1a2e', b: 0.6 }), -6.5, 55.5, 21.6), at(block(4, 2.6, 2, { color: '#2a1a2e', b: 0.6 }), 6.5, 55.5, 21.6), at(block(7, 1.4, 2, { color: '#2a1a2e', b: 0.5 }), 0, 47, 21.6, 0, 0, 0)]), mBras);
  b.add(yeux);
  piece.add(b);
  return piece;
}

export interface OptionsSpectacle {
  ctx: Contexte;
  v: Vitrine;
  s: Sons;
  cadrer(k: string, duree?: number): void;
  montrerVues(oui: boolean): void;
  suite: HTMLButtonElement;
  dure(s: number): number;
  surPiece(p: THREE.Object3D): void;
}

/** Trait lumineux qui se dessine entre deux points d'une vitre. */
function trait(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, couleur = '#ffd27a') {
  const d = b.clone().sub(a), l = d.length();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.014).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(couleur).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(a);
  m.rotation.z = Math.atan2(d.y, d.x);
  m.scale.x = 0.0001;
  m.renderOrder = 7;
  m.userData.l = l;
  parent.add(m);
  return m;
}

export const spectacle = {
  preparer() { /* rien à préchauffer : la pièce et les nuages se fabriquent au moment voulu */ },
  piece: fabriquerPiece,
  async jouer(o: OptionsSpectacle) {
    const { ctx, v, s, dure } = o, m = ctx.monde, attendre = (t: number) => pause(dure(t) * 1000);
    const pos = (rond: boolean, p: Point) => V((rond ? 1 : -1) * grille(p[0]), yCran(p[1]), US + 0.06);
    const traits: THREE.Mesh[] = [];
    const dessiner = async (parent: THREE.Object3D, segs: [THREE.Vector3, THREE.Vector3][]) => {
      for (const [a, b] of segs) {
        const t = trait(parent, a, b);
        traits.push(t);
        gsap.to(t.scale, { x: t.userData.l, duration: dure(0.22), ease: 'power2.out' });
        m.fx.spark(parent.localToWorld(b.clone()), 3, V(0, 0.2, 1), 0.6, 0.8, ['#fff0c0', '#ffc152'], 0.03, 0.5);
        await attendre(0.2);
      }
    };
    // 1. par la ronde : une tête de chat
    o.cadrer('ronde', 1.2);
    await attendre(1.4);
    const segChat: [THREE.Vector3, THREE.Vector3][] = [];
    for (let i = 0; i < TRACE_CHAT.length - 1; i++) segChat.push([pos(true, TRACE_CHAT[i]!), pos(true, TRACE_CHAT[i + 1]!)]);
    await dessiner(v.ronde.g, segChat);
    s.accord();
    m.say('Une tête de chat. Évidemment.', 3.4);
    await attendre(2.2);
    // 2. la boîte pivote : la même nuit devient une patte
    o.cadrer('carree', 2.6);
    s.coulisse(1.6);
    await attendre(2.4);
    const anneaux: THREE.Mesh[] = [];
    for (const p of DOIGTS) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.068, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.position.copy(pos(false, p));
      r.scale.setScalar(0.0001);
      r.renderOrder = 7;
      v.carree.g.add(r);
      anneaux.push(r);
      gsap.to(r.scale, { x: 1, y: 1, z: 1, duration: dure(0.5), ease: 'elastic.out(1,.45)' });
      await attendre(0.18);
    }
    const c = COUSSINET.map((p) => pos(false, p)), haut = pos(false, [2, 1.75]);
    await dessiner(v.carree.g, [[c[0]!, c[1]!], [c[1]!, c[2]!], [c[2]!, haut], [haut, c[0]!]]);
    s.accord();
    m.say('Et de ce côté, sa patte. C’est la même nuit.', 4);
    await attendre(1.2);
    // 3. le joueur garde la main pour aller et venir
    o.montrerVues(true);
    o.suite.hidden = false;
    await new Promise<void>((fin) => {
      const t = setTimeout(fin, 45000);
      o.suite.onclick = () => { clearTimeout(t); m.sfx.start(); fin(); };
    });
    o.suite.hidden = true;
    o.montrerVues(false);
    // 4. les vitres s'effacent, les étoiles sortent
    o.cadrer('large', 1);
    await attendre(1.1);
    s.fondre();
    for (const w of [v.ronde, v.carree]) {
      gsap.to(w.verreMat, { opacity: 0, duration: dure(1.4), onComplete: () => { w.verre.visible = false; } });
      // l'animation de chaque image éteint les repères d'elle-même quand leur cible tombe à zéro
      for (const r of w.reperes) { r.m.userData.cible = 0; r.halo.userData.cible = 0; }
      for (const q of w.points) q.m.visible = q.x.visible = false;
      for (const r of w.reperes) {
        // chaque repère s'envole en étoile vers le ciel
        const st = glowSprite('#ffe2a0', 0.35, 0.95), de = r.m.getWorldPosition(V());
        st.position.copy(de);
        m.scene.add(st);
        const vers = de.clone().add(V((Math.random() - 0.5) * 3, 3 + Math.random() * 2.5, -2 - Math.random() * 2)), u = { t: 0 };
        gsap.to(u, {
          t: 1, duration: dure(2.4 + Math.random()), delay: dure(Math.random() * 0.8), ease: 'power1.in',
          onUpdate: () => { st.position.lerpVectors(de, vers, u.t); st.position.x += Math.sin(u.t * 9) * 0.05; (st.material as THREE.ShaderMaterial).uniforms.o!.value = 0.95 * (1 - u.t * u.t); },
          onComplete: () => void st.removeFromParent(),
        });
      }
    }
    for (const t of [...traits, ...anneaux]) gsap.to(t.material, { opacity: 0, duration: dure(1.6), delay: dure(0.4), onComplete: () => void t.removeFromParent() });
    await attendre(1.4);
    // 5. de grands nuages peints traversent la pièce dans un souffle de vent
    s.vent(3.6);
    m.secouer(0.3);
    m.garland.lamps.forEach((_, i) => m.garland.bump(i, 2.6));
    if (!m.calme) {
      const nuages = [0, 1, 2, 3].map((k) => {
        const n = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: texture(nuage(k)), transparent: true, depthWrite: false, fog: false, opacity: 0.96 }));
        n.renderOrder = 9;
        m.scene.add(n);
        return n;
      });
      const avant = V(), droite = V(), hautV = V();
      const u = { t: 0 };
      await new Promise<void>((fin) => gsap.to(u, {
        t: 1, duration: 3.4, ease: 'none',
        onUpdate: () => {
          m.cam.getWorldDirection(avant);
          droite.set(1, 0, 0).applyQuaternion(m.cam.quaternion);
          hautV.set(0, 1, 0).applyQuaternion(m.cam.quaternion);
          nuages.forEach((n, k) => {
            const d = 1.6 + k * 0.7, lt = 2 * d * Math.tan((m.cam.fov * Math.PI) / 360) * (innerWidth / innerHeight), w = Math.max(lt * 0.9, d * 1.1);
            const x = (-1 + 2.6 * (u.t * (1.1 + k * 0.12) - k * 0.12)) * (lt / 2 + w / 2);
            n.position.copy(m.cam.position).addScaledVector(avant, d).addScaledVector(droite, x).addScaledVector(hautV, (k % 2 ? 0.18 : -0.22) * d);
            n.quaternion.copy(m.cam.quaternion);
            n.scale.set(w, w, 1);
          });
          if (Math.random() < 0.3) m.fx.snow(ctx.face.localToWorld(V(-1.2, Math.random() - 0.4, 0.8)), 1, 0.6, 0.2, 0.04, 0.4);
        },
        onComplete: () => fin(),
      }));
      for (const n of nuages) n.removeFromParent();
    }
    for (const l of v.lanternes) { l.bvz += (Math.random() + 0.5) * 2.4; l.bvx += (Math.random() - 0.5) * 1.5; }
    await attendre(0.8);
    // 6. la lanterne éteinte tombe de son capuchon, et boude
    const l = v.lanternes[FIL_ETEINT]!;
    m.bella.follow(l.g.getWorldPosition(V()), 4);
    s.ploc(-5);
    const y0 = l.g.position.y;
    const chute = { y: y0 };
    l.fil.visible = false;
    await new Promise<void>((fin) => gsap.to(chute, { y: SOL + 0.1, duration: dure(0.7), ease: 'bounce.out', onUpdate: () => { l.g.position.y = chute.y; l.y = 99; }, onComplete: () => fin() }));
    s.butee(0.5);
    const piece = fabriquerPiece();
    const ou = l.corps.getWorldPosition(V()).add(V(0, -0.06, 0));
    l.g.visible = false;
    m.scene.add(piece);
    piece.position.copy(ou);
    // elle regarde dehors par la vitre ronde (vue large : la fenêtre de gauche)
    const q = new THREE.Quaternion();
    v.cube.getWorldQuaternion(q);
    piece.quaternion.copy(q);
    const e = 0.0029 * 0.84 * 0.9;
    piece.scale.setScalar(e * 0.6);
    gsap.to(piece.scale, { x: e, y: e, z: e, duration: dure(0.6), ease: 'elastic.out(1,.4)' });
    m.fx.spark(ou, 10, V(0, 1, 0.5), 1.2, 0.8, ['#9fe08a', '#ffffff'], 0.04, 0.6);
    // un bond, deux bonds : la voilà assise sur le rebord de la vitre ronde, bien en vue
    const vers = v.cube.localToWorld(V(0.02, YC - RR + 0.03, US + 0.015));
    const de = piece.position.clone(), b = { t: 0 };
    await attendre(0.5);
    await new Promise<void>((fin) => gsap.to(b, { t: 1, duration: dure(0.8), ease: 'power1.inOut', onUpdate: () => { piece.position.lerpVectors(de, vers, b.t); piece.position.y += Math.abs(Math.sin(b.t * Math.PI * 2)) * 0.1; }, onComplete: () => fin() }));
    s.butee(0.4);
    // bras croisés, demi-tour, « hmpf »
    const bras = piece.getObjectByName('bouderie')!.children.filter((c) => c.userData.sx !== undefined);
    for (const a of bras) gsap.to(a.rotation, { z: a.userData.sx * 0.3, duration: dure(0.45), ease: 'back.out(2.5)' });
    for (const a of bras) gsap.to(a.position, { z: a.userData.sx < 0 ? 24 : 26, duration: dure(0.45) });
    await attendre(0.5);
    s.hmpf();
    m.say('Une lanterne verte qui boude, à Noël. Ça me dit quelque chose.', 4.4);
    m.bella.follow(piece.getWorldPosition(V()), 4);
    await attendre(0.9);
    gsap.to(piece.rotation, { y: '+=' + Math.PI, duration: dure(0.5), ease: 'back.out(2)' });
    await attendre(1.3);
    s.hmpf();
    gsap.to(piece.rotation, { y: '-=' + Math.PI, duration: dure(0.4), ease: 'back.out(2)' });
    await attendre(1.0);
    o.surPiece(piece);
  },
};
