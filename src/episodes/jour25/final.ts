import gsap from 'gsap';
import * as THREE from 'three';
import type { Monde } from '@/monde/monde';
import { mat } from '@/monde/material';
import { lathe, merge, type G } from '@/monde/geo';
import { P } from '@/monde/palette';
import { pawTexture } from '@/monde/textures2';
import { glowSprite, snowfall } from '@/monde/fx';
import type { Theatre } from './theatre';
import type { sons } from './son';
import { traceMain } from './toile';

/**
 * Le final : la boîte se déplie face après face, plus grande qu'elle-même ; neige, vapeur, musique et étoiles
 * reviennent ; des chatons d'étoiles traversent le ciel ; puis la nuit se referme sous un globe de verre.
 * Tout est réglé sur une seule ligne de temps GSAP (accélérable pour les essais, sautée en mouvement réduit).
 * Règle : on ne masque jamais un objet existant (le nombre de lumières changerait, et tout se recompilerait),
 * on le réduit à presque rien.
 */
type Sons = ReturnType<typeof sons>;
type LieuBella = 'coin' | 'balancoire' | 'spectatrice';
export interface OptionsFinal {
  m: Monde; th: Theatre; son: Sons; racine: THREE.Group; porte: THREE.Group; messages: string[]; voix: HTMLElement;
  pieces: () => THREE.Mesh[];
  bella: { placer: (l: LieuBella) => void; ici: () => void };
  surFin: () => void;
}
export interface EtatFinal { t: number; duree: number; fini: boolean; ecrit: number; total: number; globe: boolean }
export interface Final { arreter(): void; secouer(f: number): void; etat(): EtatFinal; accelerer(k: number): void; image(dt: number, t: number): void }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Hasard reproductible : le même ciel à chaque fois. */
const hasard = (graine: number) => () => { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NOIR = '#191c3f';

/** Repères de temps (secondes). */
const T = { pieces: 3.6, scene: 4.3, couvercle: 4.7, faces: 5.0, silence: 6.0, deplier: 6.6, musique: 12, ciel: 19, chatons: 22, petit: 31.5, replier: 38, globe: 40.6, verre: 43.4, chalet: 46, tour: 47, ombre: 50, main: 52, buee: 54.5, ecrire: 55.5 };
const PAR_LETTRE = 0.035;

/** Globe : centre et rayon du verre, hauteur du dessus du tertre. */
const GC = V(0, 1.66, 0), GR = 1.22, HAUT = 0.93;
const tertre = (r: number) => (r < 0.8 ? HAUT + (0.8 - r) * 0.03 : r < 1.0 ? HAUT - (r - 0.8) * 0.9 : HAUT - 0.18 - (r - 1.0) * 2.5);

export function jouerFinal(o: OptionsFinal): Final {
  const { m, th, son, racine, porte } = o;
  const yaw = m.box.yaw, calme = m.calme;
  const tl = gsap.timeline();
  const remis: (() => void)[] = [];
  const cree: THREE.Object3D[] = [];
  const jetables: { dispose(): void }[] = [];
  let fini = false, globeVu = false;
  const garder = (x: THREE.Object3D) => {
    const v = x.visible, s = x.scale.clone(), p = x.position.clone(), q = x.quaternion.clone(), par = x.parent;
    remis.push(() => { if (par && x.parent !== par) par.add(x); x.visible = v; x.scale.copy(s); x.position.copy(p); x.quaternion.copy(q); });
  };
  const ajouter = <O extends THREE.Object3D>(x: O, parent: THREE.Object3D = racine) => { parent.add(x); cree.push(x); return x; };
  const enMonde = (x: THREE.Object3D) => x.getWorldPosition(V());
  const bouffee = (p: THREE.Vector3, n = 10, couleurs?: string[]) => {
    if (calme) return;
    m.fx.spark(p, n, V(0, 0.7, 0.3), 1.6, 1, couleurs ?? ['#ffe6a0', '#ffffff', '#ffc152'], 0.06, 0.9);
    m.fx.snow(p, Math.ceil(n / 3), 0.8, 0.6, 0.06, 0.2);
  };
  /** Réduire à presque rien (sans masquer), avec un petit nuage d'étincelles. */
  const eclipser = (x: THREE.Object3D, quand: number, d = 0.42, nuage = true) => {
    garder(x);
    tl.to(x.scale, { x: 0.001, y: 0.001, z: 0.001, duration: d, ease: 'back.in(2.2)', onComplete: () => { if (nuage) { const b = new THREE.Box3().setFromObject(x); bouffee(b.isEmpty() ? enMonde(x) : b.getCenter(V()), 8); } } }, quand);
  };

  // ══ 0. prélude : la lampe s'emballe, l'ombre ronronne, la boîte vibre
  const lueur = th.lueur, lueurP = lueur.parent!, lueurPos = lueur.position.clone(), lueurI = lueur.intensity, lueurD = lueur.distance;
  remis.push(() => { lueurP.add(lueur); lueur.position.copy(lueurPos); lueur.intensity = lueurI; lueur.distance = lueurD; lueur.color.set('#ffc27a'); });
  const voileU = (th.voile.material as THREE.ShaderMaterial).uniforms.o!, voileO = voileU.value as number, voileVu = th.voile.visible;
  remis.push(() => { voileU.value = voileO; th.voile.visible = voileVu; });
  const toile = th.toile;
  tl.call(() => { m.bella.follow(enMonde(th.toileMesh), 3); toile.vibre = 1.2; m.secouer(0.25); }, [], 0.2);
  tl.to(toile, { vibre: 2.2, duration: 3, ease: 'power1.in', onUpdate: () => { toile.sale = true; } }, 0.3);
  tl.to(lueur, { intensity: lueurI * 2.4, duration: 3, ease: 'power2.in' }, 0.3);
  for (const k of [1.2, 2.2, 2.9, 3.4]) tl.call(() => { m.secouer(0.2 + k * 0.08); if (!calme && 'vibrate' in navigator) navigator.vibrate(12); }, [], k);

  // ══ 1. les quatre restes montent et deviennent des étoiles
  const etoilesPieces: THREE.Mesh[] = [];
  const POS_ETOILES = [V(-2.6, 7.4, -3.4), V(-0.9, 8.3, -3.8), V(0.9, 8.0, -3.6), V(2.5, 7.0, -3.2)];
  o.pieces().forEach((pc, i) => {
    if (!pc.parent) return;
    garder(pc);
    racine.attach(pc);
    const de = pc.position.clone(), vers = POS_ETOILES[i]!, s0 = pc.scale.x, u = { v: 0 }, quand = T.pieces + i * 0.18;
    tl.to(u, {
      v: 1, duration: 2.2, ease: 'power2.in', onUpdate: () => {
        const v = u.v;
        pc.position.lerpVectors(de, vers, v);
        pc.position.x += Math.sin(v * 9 + i) * 0.25 * (1 - v);
        pc.rotation.y = v * 14;
        pc.scale.setScalar(Math.max(0.0001, s0 * (1 - v * v)));
        if (!calme && Math.random() < 0.5) m.fx.spark(enMonde(pc), 1, V(0, -0.4, 0), 0.3, 1, ['#ffe6a0', '#ffc152'], 0.05, 0.7);
      },
      onComplete: () => {
        const e = ajouter(glowSprite('#ffe9b0', 1.1, 1));
        e.position.copy(vers);
        etoilesPieces.push(e);
        bouffee(enMonde(e), 14);
        son.tinter(84 + i * 3, 0.1);
      },
    }, quand);
  });

  // ══ 2. le théâtre se range : Bella saute au fond de la boîte, la scène et le couvercle s'éclipsent
  {
    o.bella.ici();
    if (porte.parent !== racine) racine.attach(porte);
    garder(porte);
    const de = porte.position.clone(), q0 = porte.quaternion.clone(), qf = new THREE.Quaternion(), s0 = porte.scale.x, u = { v: 0 };
    tl.call(() => { m.bella.sqV -= 2; son.souffle(0.5, 0.06); }, [], T.scene - 0.4);
    tl.to(u, {
      v: 1, duration: 0.8, ease: 'power1.inOut', onUpdate: () => {
        porte.position.lerpVectors(de, V(0, 0, 0.05), u.v);
        porte.position.y += Math.sin(u.v * Math.PI) * 0.7;
        porte.quaternion.slerpQuaternions(q0, qf, u.v);
        porte.scale.setScalar(s0 + (0.8 - s0) * u.v);
      },
      onComplete: () => { m.bella.sqV -= 3; son.bois(0, 0.3); },
    }, T.scene - 0.4);
  }
  eclipser(th.scene, T.scene, 0.5);
  tl.call(() => { son.bois(0, 0.3); son.volet(0); }, [], T.scene + 0.4);
  const lid = m.box.lidGroup;
  garder(lid);
  tl.to(lid.position, { y: '+=3.2', duration: 1.1, ease: 'power2.in' }, T.couvercle);
  tl.to(lid.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 1.1, ease: 'power3.in', onComplete: () => bouffee(enMonde(racine).add(V(0, 5, 0)), 18) }, T.couvercle);
  tl.call(() => { son.vol(); m.cadrer({ yaw: 0, k: m.portrait() ? 1.05 : 0.86, y: 0.1, pitch: 0.34, duree: 1.8 }); }, [], T.couvercle);

  // les façades, les plaques, la glace : tout ce qui n'est pas un panneau s'éclipse
  const panneaux: { mesh: THREE.Mesh; k: number }[] = [], autres: THREE.Object3D[] = [];
  for (const c of [...yaw.children]) {
    if (c === racine || c === lid) continue;
    const mm = (c as THREE.Mesh).material as THREE.Material | undefined;
    if (c.userData.tag === 'vinyl') continue;
    if ((c as THREE.Mesh).isMesh && (mm?.userData as { u?: { tYo?: { value: unknown } } } | undefined)?.u?.tYo?.value) {
      const g = (c as THREE.Mesh).geometry;
      g.computeBoundingBox();
      const ce = g.boundingBox!.getCenter(V()), k = ((Math.round(Math.atan2(ce.x, ce.z) / (Math.PI / 2)) % 4) + 4) % 4;
      panneaux.push({ mesh: c as THREE.Mesh, k });
    } else autres.push(c);
  }
  const avant: THREE.Object3D[] = [], charpente: THREE.Object3D[] = [];
  for (const c of autres) {
    if ((c as THREE.Mesh).isMesh && c.userData.tag === 'knock') charpente.push(c);
    else if (c.type === 'Group' && c.children.length && m.box.faces.some((f) => f.group.parent === c)) avant.push(...c.children);
    else avant.push(c);
  }
  avant.forEach((x, i) => eclipser(x, T.faces + (i % 8) * 0.08, 0.4, i % 2 === 0));
  tl.call(() => { son.ronronner(0); son.souffle(0.8, 0.04); }, [], T.silence);
  const voileM = th.voile.material as THREE.ShaderMaterial, voileC = (voileM.uniforms.c!.value as THREE.Vector2).clone(), voileR = (voileM.uniforms.r!.value as THREE.Vector2).clone();
  remis.push(() => { (voileM.uniforms.c!.value as THREE.Vector2).copy(voileC); (voileM.uniforms.r!.value as THREE.Vector2).copy(voileR); });
  const trou = { r: 1 };
  tl.call(() => { th.voile.visible = true; }, [], T.silence - 0.6);
  tl.to(voileU, { value: 0.5, duration: 1.6, ease: 'power1.inOut' }, T.silence - 0.6);
  tl.to(trou, { r: 1.5, duration: 2, ease: 'power1.inOut' }, T.silence - 0.6);
  tl.to(trou, { r: 1, duration: 3, ease: 'power1.inOut' }, T.verre - 0.4);
  tl.to(voileU, { value: 0.7, duration: 3 }, T.verre);

  // ══ 3. le dépliage : chaque panneau tombe vers l'extérieur, puis des rabats plus grands qu'elle
  const ciel1 = texCiel(7), ciel2 = texCiel(21);
  jetables.push(ciel1, ciel2);
  const bordM = new THREE.MeshStandardMaterial({ color: '#7a4652', roughness: 0.7 });
  const dosM = new THREE.MeshStandardMaterial({ color: '#5e3446', roughness: 0.85 });
  const cielM = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.62, roughness: 0.75 });
  const cielM1 = cielM(ciel1), cielM2 = cielM(ciel2);
  jetables.push(bordM, dosM, cielM1, cielM2);
  const rabat = (w0: number, w1: number, l: number) => {
    const g = new THREE.BoxGeometry(w0, l, 0.045, 1, 4, 1).translate(0, l / 2, 0), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + (p.getY(i) / l) * (w1 / w0 - 1)));
    g.computeVertexNormals();
    jetables.push(g);
    return g;
  };
  const g2 = rabat(1.5, 2.3, 1.8), g3 = rabat(2.3, 4.2, 2.5);
  const charnieres: { h: THREE.Group; f2: THREE.Group; f3: THREE.Group; k: number }[] = [];
  panneaux.sort((a, b) => a.k - b.k).forEach(({ mesh, k }) => {
    const piv = ajouter(new THREE.Group(), yaw);
    piv.rotation.y = (k * Math.PI) / 2;
    const h = new THREE.Group();
    h.position.set(0, 0.12, 0.98);
    piv.add(h);
    garder(mesh);
    h.attach(mesh);
    const f2 = new THREE.Group();
    f2.position.set(0, 1.5, -0.08);
    h.add(f2);
    const r2 = new THREE.Mesh(g2, [bordM, bordM, bordM, bordM, dosM, k % 2 ? cielM2 : cielM1]);
    f2.add(r2);
    const f3 = new THREE.Group();
    f3.position.set(0, 1.8, 0);
    f2.add(f3);
    const r3 = new THREE.Mesh(g3, [bordM, bordM, bordM, bordM, dosM, k % 2 ? cielM1 : cielM2]);
    f3.add(r3);
    for (const f of [f2, f3]) { f.rotation.x = Math.PI * 0.98; f.scale.setScalar(0.001); }
    charnieres.push({ h, f2, f3, k });
  });
  charpente.forEach((x) => eclipser(x, T.deplier - 0.1, 0.5, false));
  tl.call(() => { if (!calme) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.fx.snow(yaw.localToWorld(V(Math.sin(a) * 1.1, 0.4, Math.cos(a) * 1.1)), 4, 1.2, 0.8, 0.08, 0.2); } }, [], T.deplier);
  tl.call(() => m.cadrer({ yaw: 0.55, k: m.portrait() ? 2.05 : 1.5, y: -0.3, pitch: 0.98, duree: 5 }), [], T.deplier + 0.2);
  charnieres.forEach(({ h, f2, f3, k }) => {
    const a = T.deplier + k * 0.32;
    tl.to(h.rotation, { x: Math.PI / 2, duration: 1.05, ease: 'bounce.out' }, a);
    tl.call(() => { son.volet(k); m.secouer(0.25); bouffee(h.localToWorld(V(0, 0.2, 1.2)), 6); }, [], a + 0.42);
    const b = T.deplier + 1.5 + k * 0.28;
    tl.to(f2.scale, { x: 1, y: 1, z: 1, duration: 0.9, ease: 'back.out(1.4)' }, b);
    tl.to(f2.rotation, { x: 0, duration: 1.2, ease: 'back.out(1.1)' }, b);
    tl.call(() => son.volet(4 + k), [], b + 0.5);
    const c = T.deplier + 3.0 + k * 0.28;
    tl.to(f3.scale, { x: 1, y: 1, z: 1, duration: 1.0, ease: 'back.out(1.4)' }, c);
    tl.to(f3.rotation, { x: 0, duration: 1.4, ease: 'back.out(1.05)' }, c);
    tl.call(() => { son.volet(8 + k); bouffee(f3.localToWorld(V(0, 2.4, 0)), 10); }, [], c + 0.7);
  });

  // ══ 4. la neige, la vapeur, la musique et les étoiles reviennent
  const ciel = nuagePoints(260, { additif: true, couleur: '#fff3d6' });
  ajouter(ciel.pts);
  {
    const r = hasard(3);
    for (let i = 0; i < 260; i++) {
      ciel.pos.set([(r() - 0.5) * 34, 2.5 + r() * 14, -3 - r() * 12], i * 3);
      ciel.s[i] = 0.05 + r() * r() * 0.16;
      ciel.a[i] = r() * 6.28;
    }
    ciel.maj();
  }
  ciel.u.o.value = 0;
  let neigeDehors: THREE.Points | null = null, neigeU: { value: number } | null = null;
  tl.call(() => {
    son.musique();
    const mm = snowfall(m.scene, m.mobile ? 260 : 480);
    neigeDehors = m.scene.children[m.scene.children.length - 1] as THREE.Points;
    neigeU = mm.uniforms.h as { value: number };
    neigeU.value = 0;
    gsap.to(neigeU, { value: 800, duration: calme ? 0 : 4 });
  }, [], T.musique);
  tl.to(ciel.u.o, { value: 1, duration: 4 }, T.musique);
  for (let i = 0; i < 9; i++) tl.call(() => {
    if (calme) return;
    const a = i * 2.4, rr = 2.4 + (i % 3) * 1.4;
    m.fumer(yaw.localToWorld(V(Math.sin(a) * rr, 0.25, Math.cos(a) * rr)), 0.8);
    m.fx.spark(yaw.localToWorld(V(Math.sin(a + 1) * rr, 0.3, Math.cos(a + 1) * rr)), 8, V(0, 2.2, 0), 2.2, 0.5, ['#ffe6a0', '#ffffff', '#a6ebe6'], 0.06, 1.6);
  }, [], T.musique + 0.3 + i * 0.75);
  tl.call(() => m.cadrer({ yaw: 0.85, k: m.portrait() ? 1.35 : 1.08, y: 4.6, pitch: -0.12, duree: 3.2 }), [], T.ciel);

  // ══ 5. les chatons d'étoiles
  const tex = { droite: texChaton('court', 1), gauche: texChaton('court', -1), assis: texChaton('assis', 1), baille: texChaton('baille', 1) };
  const spr = (t: THREE.Texture) => new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const mats = { droite: spr(tex.droite), gauche: spr(tex.gauche), assis: spr(tex.assis), baille: spr(tex.baille) };
  jetables.push(...Object.values(tex), ...Object.values(mats));
  interface Chaton { s: number; d: number; x0: number; x1: number; y: number; z: number; taille: number; bonds: number; haut: number; sp: THREE.Sprite; phase: number }
  const chatons: Chaton[] = [];
  {
    const r = hasard(11), n = m.mobile ? 26 : 42;
    for (let i = 0; i < n; i++) {
      const sens = r() < 0.62 ? 1 : -1, d = 3.6 + r() * 3.2, taille = 0.45 + r() * 0.5;
      const sp = ajouter(new THREE.Sprite(sens > 0 ? mats.droite : mats.gauche));
      sp.visible = false;
      sp.renderOrder = 9;
      chatons.push({ s: T.chatons + (i / n) * 10 + r() * 0.8, d, x0: -11 * sens, x1: 11 * sens, y: 3.8 + r() * 6.4, z: -2.5 - r() * 4, taille, bonds: Math.round(d * (2.2 - taille)), haut: 0.25 + r() * 0.35, sp, phase: 0 });
    }
    // le plus petit, qui s'arrête au milieu du ciel pour bâiller
    const sp = ajouter(new THREE.Sprite(mats.droite));
    sp.visible = false;
    sp.renderOrder = 9;
    chatons.unshift({ s: T.petit, d: 8, x0: -10, x1: 10, y: 6.6, z: -1.6, taille: 0.6, bonds: 12, haut: 0.3, sp, phase: 0 });
  }
  const traces = nuagePoints(360, { carte: pawTexture('#ffe2a0', 1.5), additif: true, couleur: '#ffe7b0' });
  ajouter(traces.pts);
  let trace = 0, dernierePatte = 0;
  const poserTrace = (p: THREE.Vector3, taille: number) => {
    const i = trace++ % 360;
    traces.pos.set([p.x, p.y, p.z], i * 3);
    traces.s[i] = taille * 0.42;
    traces.vie[i] = 2.6;
  };
  tl.call(() => { m.sfx.mrr(); }, [], 35.3);

  // ══ 6. le repli, puis le globe
  tl.call(() => m.cadrer({ yaw: 0, k: m.portrait() ? 1.0 : 0.82, y: 0.15, pitch: 0.3, duree: 3 }), [], T.replier - 0.6);
  charnieres.forEach(({ h, f2, f3, k }) => {
    tl.to(f3.rotation, { x: Math.PI * 0.98, duration: 0.8, ease: 'power2.in' }, T.replier + k * 0.1);
    tl.to(f3.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.8, ease: 'power2.in' }, T.replier + k * 0.1);
    tl.to(f2.rotation, { x: Math.PI * 0.98, duration: 0.8, ease: 'power2.in' }, T.replier + 0.8 + k * 0.1);
    tl.to(f2.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.8, ease: 'power2.in' }, T.replier + 0.8 + k * 0.1);
    tl.to(h.rotation, { x: 0, duration: 0.9, ease: 'power2.inOut' }, T.replier + 1.5 + k * 0.08);
    tl.call(() => son.volet(11 - k), [], T.replier + 2.2 + k * 0.08);
  });
  panneaux.forEach(({ mesh }, i) => {
    tl.to(mesh.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.45, ease: 'back.in(2)', onComplete: () => bouffee(yaw.localToWorld(V(Math.sin(i * Math.PI / 2), 0.9, Math.cos(i * Math.PI / 2))), 12) }, T.globe + i * 0.12);
  });

  const globe = ajouter(new THREE.Group());
  globe.name = 'pli5:globe';
  const pied = new THREE.Group(), interieur = new THREE.Group(), verre = new THREE.Group();
  globe.add(pied, interieur, verre);
  {
    const laque = mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: 0.4 }), laiton = mat({ kind: 'brass' }), neige = mat({ kind: 'snow', bump: 0.02, ss: 0.12 });
    const pm = (g: G, mm: THREE.Material, parent: THREE.Object3D) => { const x = new THREE.Mesh(g, mm); x.castShadow = false; x.receiveShadow = true; parent.add(x); jetables.push(g); return x; };
    pm(lathe([[0, 0], [1.14, 0], [1.18, 0.04], [1.14, 0.1], [1.03, 0.13], [0.97, 0.36], [1.02, 0.41], [1.05, 0.46], [0, 0.46]], 64, { er: 0.04, color: '#fff' }), laque, pied);
    const bague: G[] = [lathe([[0.96, 0.44], [1.08, 0.44], [1.11, 0.5], [1.07, 0.57], [0.99, 0.57], [0.96, 0.5]], 64, { er: 0.03, color: P.laiton }), lathe([[1.12, 0.1], [1.17, 0.1], [1.19, 0.06], [1.17, 0.02], [1.12, 0.02]], 64, { er: 0.02, color: P.laiton })];
    pm(merge(bague), laiton, pied);
    const patte = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: pawTexture('#f2b04e'), transparent: true, roughness: 0.5, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
    patte.position.set(0, 0.25, 1.01);
    patte.rotation.x = -0.25;
    pied.add(patte);
    jetables.push(patte.geometry, patte.material as THREE.Material, (patte.material as THREE.MeshStandardMaterial).map!);
    const prof: number[][] = [];
    for (let i = 0; i <= 12; i++) { const r = 1.1 - (i / 12) * 1.1; prof.push([r, tertre(r)]); }
    prof.unshift([1.1, 0.5]);
    pm(lathe(prof, 64, { color: P.neige, edge: false }), neige, interieur);
    // sapins
    const sap: G[] = [];
    const sapin = (x: number, z: number, h: number) => {
      const y0 = tertre(Math.hypot(x, z)) - 0.01;
      for (let i = 0; i < 4; i++) { const q = i / 4; sap.push(lathe([[h * 0.3 * (1 - q * 0.7), h * (0.14 + q * 0.62)], [h * 0.2 * (1 - q * 0.75), h * (0.26 + q * 0.62)], [0.004, h * (0.46 + q * 0.56)]], 9, { er: 0.02, color: i % 2 ? '#2f8f78' : '#23766c' }).translate(x, y0, z)); }
      sap.push(lathe([[0.02, 0], [0.02, h * 0.16], [0, h * 0.16]], 6, { color: '#6e4250' }).translate(x, y0, z));
    };
    sapin(-0.24, -0.7, 0.5); sapin(0.3, -0.74, 0.44); sapin(-0.8, 0.12, 0.34); sapin(0.82, -0.24, 0.36); sapin(-0.02, -0.86, 0.3); sapin(0.58, 0.56, 0.28); sapin(-0.84, -0.42, 0.26);
    pm(merge(sap), mat({ kind: 'gouache', ss: 1.2, snowcap: 0.62 }), interieur);
  }
  // le village : six maisons du sommet, en miniature ; le chalet allumé
  const maisons: THREE.Object3D[] = [];
  const feuChalet = new THREE.MeshBasicMaterial({ color: '#5a3a4e' });
  jetables.push(feuChalet);
  {
    const place: [number, number, number][] = [[0.02, -0.46, 0.0102], [-0.66, -0.2, 0.0074], [-0.42, -0.6, 0.007], [0.5, -0.5, 0.0074], [0.68, 0.08, 0.0072], [-0.58, 0.42, 0.007]];
    m.col.lieux.forEach((l, k) => {
      const c = l.corps.clone(true), [x, z, s] = place[k]!;
      c.traverse((x2) => { x2.userData.tag = ''; const me = x2 as THREE.Mesh; if (k === 0 && me.isMesh && me.material === l.feu) me.material = feuChalet; });
      c.position.set(x, tertre(Math.hypot(x, z)) - 0.012, z);
      c.rotation.y = k === 0 ? 0 : Math.atan2(-x, -z) * 0.6;
      c.scale.setScalar(s);
      c.userData.s = s;
      interieur.add(c);
      maisons.push(c);
    });
  }
  // le verre
  const verreU = { o: { value: 0 } };
  const verreMat = (side: THREE.Side, k: number) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side, uniforms: { o: verreU.o, k: { value: k } },
    vertexShader: 'varying vec3 n,v;void main(){n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
    fragmentShader: 'varying vec3 n,v;uniform float o,k;void main(){vec3 N=normalize(n),E=normalize(v);if(!gl_FrontFacing)N=-N;float f=1.-abs(dot(N,E));float a=.015+pow(f,3.)*.5;vec3 c=mix(vec3(.62,.78,1.),vec3(1.,.98,.94),f);vec3 h=normalize(E+normalize(vec3(-.45,.65,.6)));float s=pow(max(dot(N,h),0.),260.)*.7;vec3 h2=normalize(E+normalize(vec3(.6,.2,.75)));float s2=pow(max(dot(N,h2),0.),70.)*.05;c+=vec3(s+s2);a+=s*.9+s2;gl_FragColor=vec4(c,a*o*k);}',
  });
  const sph = new THREE.SphereGeometry(GR, 48, 32);
  jetables.push(sph);
  const vDos = new THREE.Mesh(sph, verreMat(THREE.BackSide, 0.45)), vFace = new THREE.Mesh(sph, verreMat(THREE.FrontSide, 1));
  vDos.renderOrder = 6; vFace.renderOrder = 7;
  vDos.position.copy(GC); vFace.position.copy(GC);
  verre.add(vDos, vFace);
  jetables.push(vDos.material, vFace.material);
  // neige du globe
  const flocons = nuagePoints(m.mobile ? 200 : 280, { couleur: '#ffffff' });
  interieur.add(flocons.pts);
  const vit = new Float32Array(flocons.n * 3);
  {
    const r = hasard(5);
    for (let i = 0; i < flocons.n; i++) {
      const a = r() * 6.28, rr = Math.sqrt(r()) * 0.95;
      flocons.pos.set([Math.cos(a) * rr, tertre(rr), Math.sin(a) * rr], i * 3);
      flocons.s[i] = 0.02 + r() * 0.025;
      flocons.a[i] = 0.7 + r() * 0.3;
    }
    flocons.maj();
  }
  // les ombres posées sur la neige : celle de Bella (la silhouette trouvée), et celle de la main
  const ombreChat = decal(toile.silhouette(), 0.9, 0.8, 'chat');
  const ombreMain = decal(null, 0.4, 0.48, 'main');
  jetables.push(ombreChat.tex, ombreMain.tex, ombreChat.mesh.geometry, ombreMain.mesh.geometry, ombreChat.mesh.material as THREE.Material, ombreMain.mesh.material as THREE.Material);
  const BELLA = V(0.04, tertre(0.16) - 0.005, 0.16);
  ombreChat.mesh.position.set(BELLA.x, HAUT + 0.07, BELLA.z + 0.36);
  ombreMain.mesh.position.set(BELLA.x - 0.56, HAUT + 0.072, BELLA.z + 0.4);
  interieur.add(ombreChat.mesh, ombreMain.mesh);

  // état de départ du globe : tout à zéro
  pied.scale.set(1, 0.001, 1);
  for (const x of maisons) x.scale.setScalar(0.00001);
  interieur.scale.set(1, 0.001, 1);
  verre.position.y = 3.6;
  flocons.pts.visible = false;

  tl.call(() => { globeVu = true; son.souffle(1.4, 0.05); }, [], T.globe);
  tl.to(pied.scale, { y: 1, duration: 1.1, ease: 'back.out(1.6)' }, T.globe + 0.3);
  tl.to(interieur.scale, { y: 1, duration: 1.2, ease: 'back.out(1.4)' }, T.globe + 0.6);
  {
    const u = { v: 0 }, de = V(0, 0, 0.05);
    tl.to(u, { v: 1, duration: 1.4, ease: 'power2.inOut', onUpdate: () => { porte.position.lerpVectors(de, BELLA, u.v); porte.scale.setScalar(0.8 + (0.34 - 0.8) * u.v); } }, T.globe + 0.62);
  }
  maisons.forEach((x, i) => {
    const s = x.userData.s as number;
    tl.to(x.scale, { x: s, y: s, z: s, duration: 0.7, ease: 'elastic.out(1,.45)', onStart: () => { son.note([67, 71, 74, 79, 76, 72][i]!, 0.1); bouffee(enMonde(x), 5); } }, T.globe + 1.4 + i * 0.16);
  });
  tl.call(() => m.cadrer({ yaw: 0, k: m.portrait() ? 0.8 : 0.58, y: 0.14, pitch: 0.56, duree: 2.6 }), [], T.verre - 0.4);
  tl.to(verreU.o, { value: 1, duration: 0.6 }, T.verre);
  tl.to(verre.position, { y: 0, duration: 1.0, ease: 'bounce.out' }, T.verre);
  tl.call(() => { son.verre(); m.secouer(0.35); flocons.pts.visible = true; secouer(0.9); }, [], T.verre + 0.36);
  // le chalet s'allume (la lampe du théâtre, réemployée : pas de nouvelle lumière)
  const fenetre = V(0.02, HAUT + 0.2, -0.26);
  tl.call(() => {
    interieur.add(lueur);
    lueur.position.copy(fenetre);
    lueur.color.set('#ffb45a');
    lueur.distance = 1.4;
    lueur.intensity = 0;
    son.lampe();
  }, [], T.chalet - 0.05);
  tl.to(lueur, { intensity: 0.55, duration: 1.4, ease: 'power2.out' }, T.chalet);
  tl.to(feuChalet.color, { r: 1, g: 0.8, b: 0.45, duration: 0.9 }, T.chalet);
  tl.call(() => m.bella.follow(enMonde(maisons[0]!).add(V(0, 0.2, 0)), 2.5), [], T.chalet + 0.2);
  // Bella tourne deux fois sur elle-même et s'installe
  const tour = { v: 0 };
  tl.to(tour, { v: 1, duration: 2.4, ease: 'power1.inOut', onUpdate: () => { porte.rotation.y = tour.v * Math.PI * 4; } }, T.tour);
  for (const k of [0.3, 1.0, 1.7]) tl.call(() => { m.bella.hopV = 1.6; son.patte(); }, [], T.tour + k);
  tl.call(() => { m.bella.sqV -= 3; m.bella.pet(); son.ronronner(0.4); interieur.attach(porte); }, [], T.tour + 2.5);
  // les ombres apparaissent : la sienne, puis une main tout près
  const om = ombreChat.mesh.material as THREE.MeshBasicMaterial, mm2 = ombreMain.mesh.material as THREE.MeshBasicMaterial;
  tl.to(om, { opacity: 0.9, duration: 2.2, ease: 'power1.inOut' }, T.ombre);
  tl.call(() => son.reussite(), [], T.ombre + 0.5);
  tl.to(mm2, { opacity: 0.8, duration: 1.8 }, T.main);
  tl.from(ombreMain.mesh.position, { x: BELLA.x - 0.95, duration: 2.4, ease: 'power2.out' }, T.main);
  tl.call(() => { m.bella.pet(); son.ronronner(0.7); }, [], T.main + 1.8);

  // ══ 7. la buée sur le verre, et le message écrit du bout du doigt
  const buee = document.createElement('canvas');
  buee.id = 'pli5-buee';
  buee.tabIndex = 0;
  buee.setAttribute('role', 'button');
  buee.setAttribute('aria-label', 'Lire le message écrit sur le globe');
  const texte = o.messages.join(' ');
  let ecrit = -1, diam = 0;
  const lignes: { s: string; x: number; y: number; debut: number }[] = [];
  let police = 16;
  const mettreEnPage = (D: number) => {
    lignes.length = 0;
    const g = buee.getContext('2d')!, l = D * 0.7;
    for (police = Math.round(D * 0.085); police > 9; police--) {
      g.font = `600 ${police}px Grenze, serif`;
      const out: string[][] = [];
      for (const para of o.messages) {
        let cur = '';
        const ls: string[] = [];
        for (const mot of para.split(' ')) { const t = cur ? `${cur} ${mot}` : mot; if (g.measureText(t).width > l && cur) { ls.push(cur); cur = mot; } else cur = t; }
        if (cur) ls.push(cur);
        out.push(ls);
      }
      const n = out.reduce((a, b) => a + b.length, 0), h = n * police * 1.12 + (out.length - 1) * police * 0.45;
      if (h < D * 0.64) {
        let y = D / 2 - h / 2 + police * 0.56, debut = 0;
        for (const ls of out) { for (const s of ls) { lignes.push({ s, x: D / 2, y, debut }); debut += s.length + 1; y += police * 1.12; } y += police * 0.45; }
        return;
      }
    }
  };
  const peindreBuee = (n: number) => {
    const g = buee.getContext('2d')!, D = diam, k = buee.width / D;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, D, D);
    const r = g.createRadialGradient(D / 2, D * 0.6, D * 0.1, D / 2, D / 2, D / 2);
    r.addColorStop(0, 'rgba(232,240,255,.34)');
    r.addColorStop(0.55, 'rgba(228,238,255,.42)');
    r.addColorStop(0.85, 'rgba(225,235,255,.5)');
    r.addColorStop(1, 'rgba(225,235,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, D, D);
    const rnd = hasard(9);
    for (let i = 0; i < 40; i++) { const x = rnd() * D, y = rnd() * D, rr = D * (0.04 + rnd() * 0.12); const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, `rgba(255,255,255,${0.08 + rnd() * 0.1})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    g.globalCompositeOperation = 'destination-out';
    g.font = `600 ${police}px Grenze, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,1)';
    g.shadowBlur = police * 0.18;
    g.fillStyle = 'rgba(0,0,0,.92)';
    for (const l of lignes) {
      const vis = Math.max(0, Math.min(l.s.length, n - l.debut));
      if (!vis) continue;
      const w = g.measureText(l.s).width, x0 = l.x - w / 2;
      g.save();
      g.beginPath();
      g.rect(x0 - 4, l.y - police, g.measureText(l.s.slice(0, vis)).width + 4, police * 2);
      g.clip();
      g.fillText(l.s, l.x, l.y);
      // le verre essuyé est plus sombre que la buée : on lit la nuit à travers
      g.globalCompositeOperation = 'source-over';
      g.shadowBlur = police * 0.1;
      g.shadowColor = 'rgba(16,20,56,.5)';
      g.fillStyle = 'rgba(18,22,62,.58)';
      g.fillText(l.s, l.x, l.y);
      g.restore();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = 'rgba(0,0,0,.92)';
      g.shadowColor = 'rgba(0,0,0,1)';
      g.shadowBlur = police * 0.18;
      // une goutte coule sous quelques lettres
      if (vis === l.s.length && l.s.length > 8) { const dx = x0 + w * 0.73, gy = l.y + police * 0.4; g.fillRect(dx, gy, 1.6, police * 0.9); g.beginPath(); g.arc(dx + 0.8, gy + police * 0.9, 2.2, 0, 7); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
  };
  const grand = document.createElement('div');
  grand.id = 'pli5-grand';
  grand.hidden = true;
  grand.innerHTML = `<div role="dialog" aria-label="Le message">${o.messages.map((p) => `<p>${p.replace(/[<>&]/g, '')}</p>`).join('')}</div>`;
  const ouvrirGrand = () => { grand.hidden = false; requestAnimationFrame(() => grand.classList.add('la')); son.doigt(); ouvertA = performance.now(); };
  let ouvertA = 0, glisse = 0;
  const fermerGrand = () => {
    if (performance.now() - ouvertA < 350) return; grand.classList.remove('la'); setTimeout(() => { grand.hidden = true; }, calme ? 0 : 400); };
  grand.addEventListener('click', fermerGrand);
  const echap = (ev: KeyboardEvent) => { if (!grand.hidden && ev.key === 'Escape') { ev.stopImmediatePropagation(); ev.preventDefault(); fermerGrand(); } };
  addEventListener('keydown', echap, { capture: true });
  // secouer : glisser sur le verre, ou secouer le téléphone
  let appui: { x: number; y: number; px: number; py: number; l: number } | null = null, permis = false;
  buee.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    buee.setPointerCapture(ev.pointerId);
    appui = { x: ev.clientX, y: ev.clientY, px: ev.clientX, py: ev.clientY, l: 0 };
    const DM = (globalThis as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (!permis && DM?.requestPermission) { permis = true; DM.requestPermission().catch(() => undefined); }
  });
  buee.addEventListener('pointermove', (ev) => {
    if (!appui) return;
    const dx = ev.clientX - appui.px, dy = ev.clientY - appui.py;
    appui.px = ev.clientX; appui.py = ev.clientY;
    appui.l += Math.hypot(dx, dy);
    if (Math.hypot(dx, dy) > 3) secouer(Math.min(1, Math.hypot(dx, dy) / 40), dx / 60);
  });
  buee.addEventListener('pointerup', () => { glisse = appui?.l ?? 99; appui = null; });
  // le clic (et non le relâcher) ouvre le message : sinon, au doigt, le clic qui suit tomberait sur la carte et la refermerait
  buee.addEventListener('click', () => { if (glisse < 10) ouvrirGrand(); });
  buee.addEventListener('pointercancel', () => { appui = null; });
  buee.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ouvrirGrand(); } });
  let acc: THREE.Vector3 | null = null;
  const surMouvement = (ev: DeviceMotionEvent) => {
    const a = ev.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    const v = V(a.x, a.y, a.z);
    if (acc) { const d = v.distanceTo(acc); if (d > 7 && globeVu) secouer(Math.min(1, d / 22), (v.x - acc.x) / 30); }
    acc = v;
  };
  addEventListener('devicemotion', surMouvement);
  tl.call(() => {
    document.body.append(buee, grand);
    placerBuee(true);
    peindreBuee(0);
    requestAnimationFrame(() => buee.classList.add('la'));
    son.souffle(1.8, 0.07);
    o.voix.textContent = '';
  }, [], T.buee);
  tl.call(() => { o.voix.textContent = texte; }, [], T.ecrire);
  const finEcriture = T.ecrire + texte.length * PAR_LETTRE;
  tl.call(() => m.say('Secoue, pour voir. Doucement.', 4.5), [], finEcriture + 0.6);
  tl.call(() => { fini = true; o.surFin(); }, [], finEcriture + 1.4);

  const projeter = (p: THREE.Vector3) => { const v = p.clone().project(m.cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] as const; };
  const placerBuee = (force = false) => {
    globe.updateWorldMatrix(true, true);
    const c = globe.localToWorld(GC.clone()), dr = V(1, 0, 0).applyQuaternion(m.cam.quaternion).multiplyScalar(GR * 0.97);
    const [cx, cy] = projeter(c), [ex, ey] = projeter(c.clone().add(dr)), D = Math.max(40, Math.hypot(ex - cx, ey - cy) * 2);
    buee.style.left = `${cx - D / 2}px`;
    buee.style.top = `${cy - D / 2}px`;
    buee.style.width = buee.style.height = `${D}px`;
    if (force || Math.abs(D - diam) / Math.max(1, diam) > 0.04) {
      diam = D;
      const k = Math.min(2, devicePixelRatio || 1);
      buee.width = buee.height = Math.round(D * k);
      mettreEnPage(D);
      peindreBuee(Math.max(0, ecrit));
    }
  };

  // ══ secouer le globe
  const roulis = { a: 0, v: 0, b: 0, w: 0 };
  function secouer(f: number, lat = 0) {
    if (!globeVu) return;
    const r = Math.random;
    for (let i = 0; i < flocons.n; i++) {
      vit[i * 3] = (vit[i * 3] ?? 0) + (r() - 0.5) * 1.6 * f + lat * 1.2;
      vit[i * 3 + 1] = (vit[i * 3 + 1] ?? 0) + (0.6 + r() * 1.8) * f;
      vit[i * 3 + 2] = (vit[i * 3 + 2] ?? 0) + (r() - 0.5) * 1.6 * f;
    }
    roulis.v += (lat || (r() - 0.5)) * 1.6 * f;
    roulis.w += (r() - 0.5) * 1.2 * f;
    if (f > 0.25) son.eau();
    if (!calme && 'vibrate' in navigator && f > 0.4) navigator.vibrate(10);
  }

  // ══ chaque image
  let tPrec = 0;
  const image = (dt: number, t: number) => {
    const Tn = tl.time(), dtt = Math.min(0.1, dt) * Math.max(1, tl.timeScale());
    ciel.u.t.value = t;
    // chatons
    if (Tn > T.chatons - 1 && Tn < 42) {
      for (const [i, c] of chatons.entries()) {
        let u = (Tn - c.s) / c.d;
        const petit = i === 0;
        let posee = false;
        if (petit) {
          // court jusqu'au milieu (34 s), s'assoit, bâille, repart (37 s)
          if (Tn < 34) u = ((Tn - c.s) / (34 - c.s)) * 0.5;
          else if (Tn < 37) { u = 0.5; posee = true; }
          else u = 0.5 + ((Tn - 37) / 2.6) * 0.5;
        }
        if (u <= 0 || u >= 1) { c.sp.visible = false; continue; }
        c.sp.visible = true;
        const x = c.x0 + (c.x1 - c.x0) * u, ph = u * c.bonds, hop = Math.abs(Math.sin(ph * Math.PI));
        const y = c.y + (posee ? 0 : hop * c.haut);
        c.sp.position.set(x, y, c.z);
        const k = Math.min(1, u * 12, (1 - u) * 12);
        if (posee) {
          c.sp.material = Tn > 35.2 && Tn < 36.3 ? mats.baille : mats.assis;
          c.sp.scale.set(c.taille * 1.5 * k, c.taille * k, 1);
        } else {
          if (petit) c.sp.material = mats.droite;
          const sq = hop < 0.25 ? 0.88 : 1;
          c.sp.scale.set(c.taille * 1.5 * k / sq, c.taille * k * sq, 1);
          const f = Math.floor(ph);
          if (f !== c.phase) {
            c.phase = f;
            const pas = c.x1 > c.x0 ? 1 : -1;
            poserTrace(V(x - pas * c.taille * 0.2, c.y - c.taille * 0.36, c.z + 0.01), c.taille);
            poserTrace(V(x - pas * c.taille * 0.42, c.y - c.taille * 0.3, c.z + 0.02), c.taille * 0.9);
            if (performance.now() - dernierePatte > 420 && Math.random() < 0.4) { dernierePatte = performance.now(); son.patte(); }
          }
        }
      }
    } else if (Tn >= 42 && chatons[0]!.sp.visible) for (const c of chatons) c.sp.visible = false;
    // traces de pattes : elles s'éteignent
    let vives = false;
    for (let i = 0; i < 360; i++) { const v = traces.vie[i]!; if (v <= 0) { traces.a[i] = 0; continue; } vives = true; traces.vie[i] = v - dtt; traces.a[i] = Math.min(1, v / 1.2); }
    if (vives || tPrec < Tn) traces.majA();
    // neige du globe
    if (flocons.pts.visible) {
      const p = flocons.pos;
      for (let i = 0; i < flocons.n; i++) {
        const j = i * 3;
        let vx = vit[j]!, vy = vit[j + 1]!, vz = vit[j + 2]!;
        let x = p[j]!, y = p[j + 1]!, z = p[j + 2]!;
        const sol = tertre(Math.hypot(x, z)) + 0.008;
        const pose = y <= sol + 0.002 && Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 0.02;
        if (pose) continue;
        vy -= 0.42 * dtt;
        const fr = Math.exp(-dtt * 2.2);
        vx *= fr; vy *= fr; vz *= fr;
        vx += Math.sin(t * 1.3 + i) * 0.02 * dtt * 10; vz += Math.cos(t * 1.1 + i * 1.7) * 0.02 * dtt * 10;
        vy = Math.max(vy, -0.32);
        x += vx * dtt; y += vy * dtt; z += vz * dtt;
        const dx = x - GC.x, dy = y - GC.y, dz = z - GC.z, d = Math.hypot(dx, dy, dz), lim = GR * 0.93;
        if (d > lim) { const k = lim / d; x = GC.x + dx * k; y = GC.y + dy * k; z = GC.z + dz * k; vx *= -0.3; vy *= -0.3; vz *= -0.3; }
        if (y < sol) { y = sol; vx = vy = vz = 0; }
        p[j] = x; p[j + 1] = y; p[j + 2] = z; vit[j] = vx; vit[j + 1] = vy; vit[j + 2] = vz;
      }
      flocons.majPos();
    }
    // le globe tangue quand on le secoue
    roulis.v += (-roulis.a * 60 - roulis.v * 6) * dtt; roulis.a += roulis.v * dtt;
    roulis.w += (-roulis.b * 60 - roulis.w * 6) * dtt; roulis.b += roulis.w * dtt;
    globe.rotation.z = roulis.a * 0.05;
    globe.rotation.x = roulis.b * 0.04;
    // la main caresse doucement
    if (Tn > T.main + 2.4) ombreMain.mesh.position.x = BELLA.x - 0.56 + Math.sin(t * 1.4) * 0.035;
    if (Tn > T.chalet + 1.4 && lueur.parent === interieur) lueur.intensity = 0.55 * (1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 17.3) * 0.02);
    // le voile de nuit : un trou autour de la boîte, puis autour du globe
    if (Tn > T.silence - 0.6) {
      const c = racine.localToWorld(GC.clone()).project(m.cam), e = racine.localToWorld(GC.clone().add(V(GR, 0, 0))).project(m.cam);
      const rx = Math.max(0.2, Math.hypot(e.x - c.x, (e.y - c.y) * (innerHeight / innerWidth))) * 1.5 * trou.r;
      (voileM.uniforms.c!.value as THREE.Vector2).set(c.x, c.y);
      (voileM.uniforms.r!.value as THREE.Vector2).set(rx, (rx * innerWidth) / innerHeight);
    }
    // la buée suit le globe à l'écran ; les lettres s'écrivent
    if (buee.isConnected) {
      placerBuee();
      const n = Math.max(0, Math.min(texte.length, Math.floor((Tn - T.ecrire) / PAR_LETTRE)));
      if (n !== ecrit) {
        if (n > ecrit && texte[n - 1] && texte[n - 1] !== ' ' && Math.random() < 0.12) son.doigt();
        ecrit = n;
        peindreBuee(n);
      }
    }
    tPrec = Tn;
  };

  // mouvement réduit : on saute directement au globe
  if (calme) tl.progress(1);

  return {
    image,
    secouer: (f: number) => secouer(f, (Math.random() - 0.5) * 0.8),
    accelerer: (k: number) => { tl.timeScale(k); },
    etat: () => ({ t: tl.time(), duree: tl.duration(), fini, ecrit: Math.max(0, ecrit), total: texte.length, globe: globeVu }),
    arreter() {
      tl.kill();
      removeEventListener('keydown', echap, { capture: true });
      removeEventListener('devicemotion', surMouvement);
      buee.remove();
      grand.remove();
      son.couperMusique();
      son.ronronner(0);
      if (neigeDehors) { m.scene.remove(neigeDehors); neigeDehors.geometry.dispose(); (neigeDehors.material as THREE.Material).dispose(); }
      for (const f of remis.reverse()) f();
      for (const x of cree) x.removeFromParent();
      for (const j of [...jetables, ciel, traces, flocons]) j.dispose();
      th.poser();
      o.bella.placer('spectatrice');
      m.bella.follow(null);
      toile.vibre = 0;
      toile.sale = true;
    },
  };
}

// ── matériaux et textures du final ────────────────────────────────────────────

/** Un nuage de points (étoiles, traces, flocons), taille en unités du monde. */
function nuagePoints(n: number, o: { carte?: THREE.Texture; additif?: boolean; couleur: string }) {
  const pos = new Float32Array(n * 3), s = new Float32Array(n), a = new Float32Array(n), vie = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  g.setAttribute('a', new THREE.BufferAttribute(a, 1));
  const u = { o: { value: 1 }, t: { value: 0 }, k: { value: innerHeight * Math.min(2, devicePixelRatio || 1) * 1.6 }, c: { value: new THREE.Color(o.couleur) }, map: { value: o.carte ?? null } };
  const etoile = o.additif && !o.carte;
  const mm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: o.additif ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: u,
    vertexShader: `attribute float s,a;uniform float k,t;varying float va;void main(){vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;float tw=${etoile ? '.55+.45*sin(t*(1.3+fract(a*7.)*2.)+a)' : '1.'};gl_PointSize=s*k/-q.z*${etoile ? '(.7+.3*tw)' : '1.'};va=${etoile ? 'tw' : 'a'};}`,
    fragmentShader: o.carte
      ? 'uniform sampler2D map;uniform vec3 c;uniform float o;varying float va;void main(){vec4 x=texture2D(map,vec2(gl_PointCoord.x,1.-gl_PointCoord.y));gl_FragColor=vec4(c*x.a*va*o,x.a*va*o);}'
      : etoile
        ? 'uniform vec3 c;uniform float o;varying float va;void main(){vec2 q=gl_PointCoord-.5;float d=length(q);float x=smoothstep(.5,.0,d);float r=max(0.,1.-abs(q.x)*14.)*smoothstep(.5,.0,abs(q.y))+max(0.,1.-abs(q.y)*14.)*smoothstep(.5,.0,abs(q.x));float l=pow(x,3.)+r*.5;gl_FragColor=vec4(c*l*va*o,1.);}'
        : 'uniform vec3 c;uniform float o;varying float va;void main(){float d=length(gl_PointCoord-.5);float x=smoothstep(.5,.25,d);gl_FragColor=vec4(c,x*va*o);}',
  });
  const pts = new THREE.Points(g, mm);
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  return {
    pts, pos, s, a, vie, n, u,
    maj: () => { for (const k of ['position', 's', 'a']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true; },
    majPos: () => { (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; },
    majA: () => { for (const k of ['position', 's', 'a']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true; },
    dispose: () => { g.dispose(); mm.dispose(); o.carte?.dispose(); },
  };
}

/** Le ciel peint à l'intérieur des rabats : nuit d'indigo, étoiles, constellations, frise de marqueterie. */
function texCiel(graine: number) {
  const c = document.createElement('canvas'), S = 512;
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = hasard(graine);
  const f = g.createLinearGradient(0, 0, 0, S);
  f.addColorStop(0, '#2a2f78'); f.addColorStop(0.55, '#1c2260'); f.addColorStop(1, '#3a2a6c');
  g.fillStyle = f;
  g.fillRect(0, 0, S, S);
  // voile laiteux
  for (let i = 0; i < 18; i++) { const x = r() * S, y = r() * S, rr = 40 + r() * 120, q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(166,235,230,.08)'); q.addColorStop(1, 'rgba(166,235,230,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  // étoiles
  for (let i = 0; i < 220; i++) {
    const x = r() * S, y = r() * S, rr = 0.6 + r() * r() * 2.6;
    g.fillStyle = r() < 0.2 ? '#ffd88a' : '#fff6e6';
    g.globalAlpha = 0.5 + r() * 0.5;
    g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    if (rr > 2.2) { g.fillRect(x - rr * 3, y - 0.5, rr * 6, 1); g.fillRect(x - 0.5, y - rr * 3, 1, rr * 6); }
  }
  g.globalAlpha = 1;
  // constellations : quelques lignes d'or
  for (let k = 0; k < 3; k++) {
    let x = 60 + r() * (S - 120), y = 60 + r() * (S - 120);
    g.strokeStyle = 'rgba(255,193,82,.55)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y);
    const pts: number[][] = [[x, y]];
    for (let i = 0; i < 4; i++) { x += (r() - 0.5) * 110; y += (r() - 0.5) * 110; g.lineTo(x, y); pts.push([x, y]); }
    g.stroke();
    g.fillStyle = '#ffe9b0';
    for (const [px, py] of pts) { g.beginPath(); g.arc(px!, py!, 3, 0, 7); g.fill(); }
  }
  // une patte d'étoiles, quelque part
  {
    const x = 120 + r() * 270, y = 120 + r() * 270;
    g.fillStyle = '#ffe9b0';
    g.beginPath(); g.ellipse(x, y, 9, 7, 0, 0, 7); g.fill();
    for (const [a, b] of [[-13, -12], [-5, -19], [5, -19], [13, -12]]) { g.beginPath(); g.arc(x + a!, y + b!, 3.4, 0, 7); g.fill(); }
  }
  // frise de marqueterie sur les bords
  const cols = ['#e0932f', '#b8283a', '#2c8c9c', '#fff0de'];
  for (let i = 0; i < S / 16; i++) for (const [x0, y0, horiz] of [[0, 0, 1], [0, S - 14, 1], [0, 0, 0], [S - 14, 0, 0]] as const) {
    g.fillStyle = cols[(i + (horiz ? 0 : 2)) % 4]!;
    g.beginPath();
    if (horiz) { g.moveTo(i * 16, y0); g.lineTo(i * 16 + 16, y0); g.lineTo(i * 16 + 8, y0 + 14); }
    else { g.moveTo(x0, i * 16); g.lineTo(x0, i * 16 + 16); g.lineTo(x0 + 14, i * 16 + 8); }
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Un chaton d'étoiles : silhouette de lumière, trois poses. */
function texChaton(pose: 'court' | 'assis' | 'baille', sens: 1 | -1) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 128;
  const g = c.getContext('2d')!;
  if (sens < 0) { g.translate(192, 0); g.scale(-1, 1); }
  const dessin = () => {
    g.beginPath();
    if (pose === 'court') {
      g.ellipse(92, 68, 40, 16, -0.1, 0, 7);
      g.moveTo(152, 52); g.arc(140, 54, 15, 0, 7);
      g.moveTo(129, 46); g.lineTo(131, 27); g.lineTo(142, 40); g.closePath();
      g.moveTo(144, 40); g.lineTo(153, 27); g.lineTo(154, 46); g.closePath();
      g.fill();
      g.lineCap = 'round';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(118, 72); g.quadraticCurveTo(136, 84, 160, 86);
      g.moveTo(112, 76); g.quadraticCurveTo(128, 92, 150, 98);
      g.moveTo(66, 74); g.quadraticCurveTo(48, 90, 26, 92);
      g.moveTo(62, 70); g.quadraticCurveTo(44, 80, 24, 78);
      g.stroke();
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(54, 62); g.bezierCurveTo(30, 52, 22, 34, 34, 18); g.stroke();
    } else {
      g.ellipse(96, 88, 24, 30, 0, 0, 7);
      g.moveTo(113, 46); g.arc(96, 46, 17, 0, 7);
      g.moveTo(82, 38); g.lineTo(82, 18); g.lineTo(94, 31); g.closePath();
      g.moveTo(98, 31); g.lineTo(110, 18); g.lineTo(110, 38); g.closePath();
      g.fill();
      g.lineCap = 'round';
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(118, 108); g.bezierCurveTo(146, 112, 150, 92, 136, 84); g.stroke();
    }
  };
  g.fillStyle = '#fff1c8';
  g.strokeStyle = '#fff1c8';
  g.shadowColor = '#ffb84a';
  g.shadowBlur = 20;
  dessin();
  g.shadowBlur = 6;
  dessin();
  // les yeux : deux traits fermés, heureux ; la bouche ouverte quand il bâille
  g.shadowBlur = 0;
  g.strokeStyle = '#7a4a3a';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  if (pose === 'court') { g.beginPath(); g.arc(146, 52, 3, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  else {
    for (const x of [90, 102]) { g.beginPath(); g.arc(x, pose === 'baille' ? 44 : 46, 3, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    if (pose === 'baille') { g.fillStyle = '#7a4a3a'; g.beginPath(); g.ellipse(96, 55, 4.5, 5.5, 0, 0, 7); g.fill(); }
  }
  // une étoile au bout de la queue
  g.fillStyle = '#ffffff';
  g.shadowColor = '#ffe9b0';
  g.shadowBlur = 10;
  const [sx, sy] = pose === 'court' ? [34, 18] : [136, 84];
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? 3 : 7.5; g.lineTo(sx + Math.cos(a) * q, sy + Math.sin(a) * q); }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Une ombre posée à plat sur la neige du globe : bleu nuit, bords flous, plus claire au loin. */
function decal(source: HTMLCanvasElement | null, w: number, l: number, quoi: 'chat' | 'main') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round((512 * l) / w);
  const g = c.getContext('2d')!;
  g.filter = 'blur(5px)';
  if (quoi === 'chat' && source) {
    // la silhouette, debout sur son bord bas : étirée vers le loin, comme par une lampe basse
    g.drawImage(source, 0, 0, source.width, source.height, 16, 16, c.width - 32, c.height - 32);
    g.globalCompositeOperation = 'source-in';
    const d = g.createLinearGradient(0, c.height, 0, 0);
    d.addColorStop(0, 'rgba(25,28,63,1)');
    d.addColorStop(1, 'rgba(25,28,63,.45)');
    g.fillStyle = d;
    g.fillRect(0, 0, c.width, c.height);
  } else {
    g.fillStyle = NOIR;
    // doigts vers le chat, bras qui vient de devant (du côté de celui qui regarde)
    g.translate(c.width * 0.42, c.height * 0.72);
    g.rotate(0.15);
    g.scale(2.4, -2.4);
    traceMain(g);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, color: '#ffffff', fog: false }));
  mesh.rotation.set(-Math.PI / 2, 0, Math.PI);
  mesh.name = `pli5:ombre:${quoi}`;
  mesh.renderOrder = 2;
  return { mesh, tex };
}
