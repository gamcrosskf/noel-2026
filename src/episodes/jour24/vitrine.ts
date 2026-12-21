import * as THREE from 'three';
import { at, ball, block, extrude, lathe, merge, prep, rivet, type G } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { glowSprite } from '@/monde/fx';
import { CAPUCHON, CARREE, FILS, RONDE, type Point } from './regles';
import { croix, givre, nuit, repere, texture } from './photos';

/**
 * La vitrine en proue : un cube de nuit posé en losange sur la face, l'arête vers nous.
 * Ses deux faces avant sont les deux vitres : la ronde à gauche, la carrée à droite.
 * Dans le repère du « cube » (groupe tourné de −45°), x = u (axe vu par la ronde), z = v (axe vu
 * par la carrée), y = hauteur : tout y est aligné et les projections sont exactes.
 */
export const SP = 0.15; // pas de la grille, en unités de la face
export const ZC = 0.4; // centre du cube, devant la face
export const YB = -0.36; // cran 0
export const US = 3.45 * SP; // plan de la vitre carrée (u) et de la ronde (v)
export const EB = 3.5 * SP; // arrière des pans vitrés
export const RR = 3.2 * SP; // rayon de la vitre ronde
export const QS = 2.62 * SP; // demi-côté de la vitre carrée
export const SOL = -0.6, PLAFOND = 0.555, BAS = -0.72;
export const YC = YB + 2 * SP; // centre des vitres
export const YCAP = YB + 5.35 * SP;
const R2 = Math.SQRT1_2;
export const XW = (EB + US) * R2; // demi-largeur de la vitrine sur la face
export const ZL = ZC + (US - EB) * R2; // profondeur des coins latéraux
export const ZF = ZC + 2 * US * R2; // pointe de la proue
export const TOIT = PLAFOND + 0.13;

export const grille = (i: number) => (i - 2) * SP;
export const yCran = (c: number) => (c >= CAPUCHON ? YCAP : YB + c * SP);
/** Repère du cube vers repère de la face. */
export const versFace = (u: number, y: number, v: number) => new THREE.Vector3((u - v) * R2, y, ZC + (u + v) * R2);

const bois = (c: string) => mat({ kind: 'wood', paint: c, paint2: c, chips: 0.42 });

export interface Lanterne {
  i: number;
  g: THREE.Group; // suspendue au plafond, se déplace en y
  corps: THREE.Group; // ce qui s'écrase et se balance
  papier: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
  fil: THREE.Mesh;
  cible: THREE.Mesh;
  /** Lueur du capuchon : il s'éclaire au survol et pendant qu'on glisse, pour inviter à y ranger la lanterne. */
  coiffe: THREE.Mesh;
  /** Cran affiché, continu pendant qu'on glisse. */
  y: number;
  vy: number;
  /** Balancement (ressort) */
  bx: number; bvx: number; bz: number; bvz: number;
  lum: number; lumT: number;
}
export interface Vitre {
  g: THREE.Group;
  verre: THREE.Mesh;
  verreMat: THREE.MeshStandardMaterial;
  reperes: { m: THREE.Mesh; halo: THREE.Mesh; p: Point; on: number }[];
  points: { m: THREE.Mesh; x: THREE.Mesh }[];
  traits: THREE.Group;
}

export function construireVitrine(parent: THREE.Group) {
  const racine = new THREE.Group();
  racine.name = 'vitrine24';
  parent.add(racine);
  const cube = new THREE.Group();
  cube.position.set(0, 0, ZC);
  cube.rotation.y = -Math.PI / 4;
  racine.add(cube);
  const ajouter = (g: G, m: THREE.Material, p: THREE.Object3D = racine, ombre = true) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = ombre;
    o.receiveShadow = true;
    p.add(o);
    return o;
  };
  const mLaque = bois('#2b2f78'), mBois = mat({ kind: 'wood' }), mLaiton = mat({ kind: 'brass' }), mGouache = mat({ kind: 'gouache' });

  // ── socle et caisson (repère de la face)
  const penta = (marge: number) => {
    const s = new THREE.Shape(), x = XW + marge;
    s.moveTo(-x, 0.02);
    s.lineTo(-x, -(ZL + marge * 0.4));
    s.lineTo(0, -(ZF + marge * 1.41));
    s.lineTo(x, -(ZL + marge * 0.4));
    s.lineTo(x, 0.02);
    s.closePath();
    return s;
  };
  const dalle = (marge: number, y: number, e: number, couleur: string, b = 0.015) => extrude(penta(marge), e, b, { color: couleur }).rotateX(-Math.PI / 2).translate(0, y, 0);
  const socleArriere = (() => {
    const s = new THREE.Shape(), x = XW + 0.04;
    s.moveTo(-x, 0.02);
    s.lineTo(-x, -(ZL + 0.02));
    s.lineTo(x, -(ZL + 0.02));
    s.lineTo(x, 0.02);
    s.closePath();
    return extrude(s, 0.1, 0.018, { color: '#6d3f3a' }).rotateX(-Math.PI / 2).translate(0, BAS, 0);
  })();
  ajouter(merge([socleArriere, dalle(0.0, SOL - 0.02, 0.02, '#3a2236')]), mBois, racine);
  ajouter(merge([dalle(0.05, PLAFOND, 0.05, P.airelle, 0.02), dalle(0.0, PLAFOND + 0.05, 0.05, '#8f1f3d', 0.02)]), bois(P.airelle));
  // toit en croupe, cuivre et laiton : il suit la proue, un épi au sommet
  {
    const y0 = PLAFOND + 0.1, h = 0.11, m = 0.06;
    const bord = [[-XW - m, 0.02], [-XW - m, ZL + m * 0.4], [0, ZF + m * 1.41], [XW + m, ZL + m * 0.4], [XW + m, 0.02]];
    const sommet = [0, y0 + h, ZC + 0.05];
    const pos: number[] = [];
    for (let i = 0; i < bord.length - 1; i++) {
      const [ax, az] = bord[i]!, [bx, bz] = bord[i + 1]!;
      pos.push(ax!, y0, az!, bx!, y0, bz!, sommet[0]!, sommet[1]!, sommet[2]!);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const g: G[] = [prep(tg, { color: '#b8673a', er: 0.03 })];
    // nervures de laiton sur les arêtiers
    for (const [x, z] of bord.slice(1, 4)) {
      const a = new THREE.Vector3(x!, y0, z!), b = new THREE.Vector3(sommet[0]!, sommet[1]!, sommet[2]!), d = b.clone().sub(a);
      const c = prep(new THREE.CylinderGeometry(0.012, 0.016, d.length(), 6), { color: '#f2b04e', er: 0.02 });
      c.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
      g.push(c);
    }
    g.push(lathe([[0.03, 0], [0.034, 0.02], [0.018, 0.04], [0.028, 0.07], [0.001, 0.11]], 12, { color: '#ffcf7a', er: 0.03 }).translate(sommet[0]!, sommet[1]! - 0.01, sommet[2]!));
    ajouter(merge(g), mLaiton);
  }
  // parois latérales, du coin jusqu'à la face
  for (const sx of [-1, 1]) ajouter(at(block(0.05, PLAFOND - SOL + 0.02, ZL + 0.02, { color: '#2b2f78', b: 0.015 }), sx * XW, (PLAFOND + SOL) / 2, ZL / 2), mLaque);

  // ── fond de nuit (non éclairé : il reste profond quoi qu'il arrive)
  const tNuit = texture(nuit());
  const mNuit = new THREE.MeshBasicMaterial({ map: tNuit });
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(2 * XW, PLAFOND - SOL), mNuit);
  fond.position.set(0, (PLAFOND + SOL) / 2, 0.05);
  racine.add(fond);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ZL, PLAFOND - SOL), mNuit);
    p.position.set(sx * (XW - 0.03), (PLAFOND + SOL) / 2, ZL / 2 + 0.025);
    p.rotation.y = -sx * Math.PI / 2;
    racine.add(p);
  }
  const plafond = new THREE.Mesh(new THREE.ShapeGeometry(penta(-0.02)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0b0d26', side: THREE.DoubleSide }));
  plafond.position.y = PLAFOND - 0.004;
  racine.add(plafond);
  const sol = new THREE.Mesh(new THREE.ShapeGeometry(penta(-0.02)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1b1740', map: tNuit }));
  sol.position.y = SOL + 0.002;
  racine.add(sol);

  // ── pans vitrés (repère du cube) : bois laqué percé, cadres de laiton
  const H0 = SOL, H1 = PLAFOND;
  const panRond = new THREE.Shape();
  panRond.moveTo(-EB, H0);
  panRond.lineTo(US, H0);
  panRond.lineTo(US, H1);
  panRond.lineTo(-EB, H1);
  panRond.closePath();
  panRond.holes.push(new THREE.Path().absarc(0, YC, RR, 0, Math.PI * 2, true));
  ajouter(extrude(panRond, 0.03, 0.01, { color: '#2b2f78', cs: 48 }).translate(0, 0, US), mLaque, cube);
  const anneau: G[] = [prep(new THREE.TorusGeometry(RR + 0.012, 0.028, 10, 64), { color: P.laiton, er: 0.04 }).translate(0, YC, US + 0.045)];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.31; anneau.push(at(rivet(0.017, { color: '#ffcf7a' }), Math.cos(a) * (RR + 0.012), YC + Math.sin(a) * (RR + 0.012), US + 0.07)); }
  ajouter(merge(anneau), mLaiton, cube);

  const carreG = new THREE.Group();
  carreG.rotation.y = Math.PI / 2;
  cube.add(carreG);
  const panCarre = new THREE.Shape();
  panCarre.moveTo(-US, H0);
  panCarre.lineTo(EB, H0);
  panCarre.lineTo(EB, H1);
  panCarre.lineTo(-US, H1);
  panCarre.closePath();
  const trou = new THREE.Path();
  trou.moveTo(-QS, YC - QS);
  trou.lineTo(-QS, YC + QS);
  trou.lineTo(QS, YC + QS);
  trou.lineTo(QS, YC - QS);
  trou.closePath();
  panCarre.holes.push(trou);
  ajouter(extrude(panCarre, 0.03, 0.01, { color: '#2b2f78' }).translate(0, 0, US), mLaque, carreG);
  {
    const g: G[] = [], e = 0.034;
    for (const s of [-1, 1]) {
      g.push(at(block(2 * QS + 2 * e, e, e, { color: P.laiton, b: 0.01 }), 0, YC + s * (QS + e / 2), US + 0.045));
      g.push(at(block(e, 2 * QS, e, { color: P.laiton, b: 0.01 }), s * (QS + e / 2), YC, US + 0.045));
      for (const t of [-1, 1]) g.push(at(rivet(0.017, { color: '#ffcf7a' }), s * (QS + e / 2), YC + t * (QS + e / 2), US + 0.065));
    }
    ajouter(merge(g), mLaiton, carreG);
  }
  // montants : la proue, les deux coins
  {
    const g: G[] = [], h = H1 - H0 + 0.04;
    for (const [u, v] of [[US, US], [-EB, US], [US, -EB]]) {
      g.push(at(block(0.07, h, 0.07, { color: '#2b2f78', b: 0.02 }), u! + 0.01, (H0 + H1) / 2, v! + 0.01));
      g.push(at(block(0.09, 0.05, 0.09, { color: P.laiton, b: 0.02 }), u! + 0.01, H1 - 0.02, v! + 0.01));
      g.push(at(block(0.09, 0.05, 0.09, { color: P.laiton, b: 0.02 }), u! + 0.01, H0 + 0.02, v! + 0.01));
    }
    ajouter(merge(g), mLaque, cube);
  }

  // ── capuchons : huit cloches de laiton sous le plafond
  {
    const g: G[] = [];
    for (const [x, z] of FILS) {
      const c = lathe([[0.001, 0.11], [0.02, 0.105], [0.035, 0.08], [0.055, 0.03], [0.062, -0.02], [0.068, -0.04], [0.06, -0.045]], 18, { color: P.laiton, er: 0.03 });
      g.push(c.translate(grille(x), YCAP + 0.02, grille(z)));
      g.push(at(block(0.012, PLAFOND - (YCAP + 0.13), 0.012, { color: '#c77f2c', b: 0.004 }), grille(x), (PLAFOND + YCAP + 0.13) / 2, grille(z)));
    }
    ajouter(merge(g), mLaiton, cube);
  }

  // ── vitres dépolies, repères gravés, points projetés
  const tRep = texture(repere()), tCroix = texture(croix());
  const vitre = (rond: boolean): Vitre => {
    const g = new THREE.Group();
    if (rond) cube.add(g);
    else carreG.add(g);
    const verreMat = new THREE.MeshStandardMaterial({ color: '#d8e4ff', map: texture(givre(rond)), transparent: true, opacity: 1, roughness: 0.25, metalness: 0, depthWrite: false, envMapIntensity: 1.6 });
    const verre = new THREE.Mesh(rond ? new THREE.CircleGeometry(RR + 0.005, 64) : new THREE.PlaneGeometry(2 * QS, 2 * QS), verreMat);
    verre.position.set(0, YC, US + 0.018);
    verre.renderOrder = 2;
    g.add(verre);
    const reperes = (rond ? RONDE : CARREE).map((p) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ map: tRep, transparent: true, opacity: 0, depthWrite: false, color: '#e8eeff' }));
      // Sur la carrée, l'axe local x est −v : z grandit vers la gauche (dessin symétrique, sans effet sur la solution).
      m.position.set((rond ? 1 : -1) * grille(p[0]), yCran(p[1]), US + 0.036);
      m.renderOrder = 4;
      const halo = glowSprite('#ffcf6a', 0.32, 0);
      halo.position.copy(m.position).setZ(US + 0.05);
      g.add(m, halo);
      return { m, halo, p, on: 0 };
    });
    const points = FILS.map(() => {
      const m = glowSprite('#ffb85a', 0.2, 0);
      const x = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ map: tCroix, transparent: true, opacity: 0, depthWrite: false, color: '#ff7a5a' }));
      x.renderOrder = 5;
      g.add(m, x);
      return { m, x };
    });
    const traits = new THREE.Group();
    g.add(traits);
    return { g, verre, verreMat, reperes, points, traits };
  };
  const ronde = vitre(true), carree = vitre(false);

  // ── lanternes
  const corpsG = (() => {
    const pts: number[][] = [];
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; pts.push([Math.sin(a) * 0.046 * (1 + 0.04 * Math.cos(a * 9)), -Math.cos(a) * 0.05]); }
    const papier = lathe(pts, 14, { color: '#fff', er: 0.02 });
    // nervures de bambou : on creuse légèrement le papier par bandes
    const p = papier.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)), k = 1 - 0.07 * Math.pow(Math.abs(Math.sin(y * 70)), 6); if (r > 0.01) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
    papier.computeVertexNormals();
    return papier;
  })();
  const rebords = merge([
    lathe([[0.001, 0.07], [0.012, 0.07], [0.014, 0.06], [0.026, 0.056], [0.028, 0.046], [0.024, 0.044], [0.001, 0.044]], 12, { color: P.laiton, er: 0.02 }),
    lathe([[0.001, -0.06], [0.026, -0.06], [0.028, -0.05], [0.022, -0.046], [0.001, -0.046]], 12, { color: P.laiton, er: 0.02 }),
    ball(0.011, 8, { color: '#b8283a' }).translate(0, -0.072, 0),
    prep(new THREE.CylinderGeometry(0.004, 0.009, 0.04, 6), { color: '#b8283a' }).translate(0, -0.1, 0),
  ]);
  const filG = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5).translate(0, 0.5, 0);
  const mFil = new THREE.MeshStandardMaterial({ color: '#e8d6b0', roughness: 0.8 });
  const cibleG = new THREE.SphereGeometry(0.1, 10, 8);
  const mCible = new THREE.MeshBasicMaterial({ visible: false });
  const lanternes: Lanterne[] = FILS.map(([x, z], i) => {
    const g = new THREE.Group();
    g.position.set(grille(x), yCran(2), grille(z));
    cube.add(g);
    const corps = new THREE.Group();
    g.add(corps);
    const papier = mat({ kind: 'gouache', emissive: '#ffb347', emi: 1, ss: 1.4 }) as THREE.MeshStandardMaterial;
    papier.color.set('#7fbf6a');
    const m = new THREE.Mesh(corpsG, papier);
    m.castShadow = true;
    const r = new THREE.Mesh(rebords, mLaiton);
    r.castShadow = true;
    corps.add(m, r);
    const halo = glowSprite('#ffb04a', 0.42, 0.55);
    corps.add(halo);
    const fil = new THREE.Mesh(filG, mFil);
    fil.position.y = 0.07;
    g.add(fil);
    const cible = new THREE.Mesh(cibleG, mCible);
    cible.userData.tag = `ep:24:lanterne:${i}`;
    g.add(cible);
    const coiffe = glowSprite('#ffd98a', 0.34, 0);
    coiffe.position.set(grille(x), YCAP + 0.03, grille(z));
    cube.add(coiffe);
    return { i, g, corps, papier, halo, fil, cible, coiffe, y: 2, vy: 0, bx: 0, bvx: 0, bz: 0, bvz: 0, lum: 1, lumT: 1 };
  });
  void mGouache;
  return { racine, cube, carreG, ronde, carree, lanternes };
}
export type Vitrine = ReturnType<typeof construireVitrine>;
