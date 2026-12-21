import * as THREE from 'three';
import { block, at, merge, lathe, rivet, extrude, ball, prep, type G } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { H } from '@/monde/box';
import { glowSprite } from '@/monde/fx';
import type { Monde } from '@/monde/monde';
import { centreSocle } from './regles';
import { Toile, U0, U1, V1 } from './toile';

/** Plancher de la scène, échelle des pièces (unités du fichier → monde), plan de la toile. */
export const SOL = H + 0.06;
export const S = 0.0085;
export const ZT = -1.262;
export const slotX = (i: number) => (centreSocle(i) - 130) * S;
export const slotZ = (i: number) => (i % 2 ? -0.24 : 0.24);
/** Charnière du couvercle : arête arrière du dessous. */
const CH_Y = H + 0.02, CH_Z = -1.3;
/** Balançoire de Bella : axe en haut, siège en bas. */
export const BAL = { y: SOL + 2.3, z: -0.9, l: 0.86 };

const tag = (o: THREE.Object3D, t: string) => { o.traverse((c) => { c.userData.tag = t; }); return o; };
const mesh = (g: G, m: THREE.Material, parent: THREE.Object3D, ombre = true) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = ombre;
  o.receiveShadow = true;
  parent.add(o);
  return o;
};
/** Volume invisible qui agrandit une cible au doigt (44 px au moins). */
export function cible(g: THREE.BufferGeometry, parent: THREE.Object3D, t: string) {
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  o.userData.tag = t;
  parent.add(o);
  return o;
}

export interface Socle { groupe: THREE.Group; plateau: THREE.Group; aiguille: THREE.Mesh }

export function construireTheatre(m: Monde, racine: THREE.Group) {
  const bois = mat({ kind: 'wood' }), laiton = mat({ kind: 'brass' }), gouache = mat({ kind: 'gouache', ss: 0.9 });
  const velours = mat({ kind: 'gouache', ss: 1.4, rough: 0.9, bump: 0.02 });
  const laque = mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: 0.45 });

  // ── la scène : un plateau qui monte de l'intérieur de la boîte
  const scene = new THREE.Group();
  scene.name = 'pli5:scene';
  racine.add(scene);
  const pl: G[] = [];
  for (let i = 0; i < 7; i++) pl.push(at(block(1.84, 0.08, 0.262, { b: 0.02, seg: 0.1, wob: 0.004, color: i % 2 ? '#c98a5a' : '#b97a4e' }), 0, SOL - 0.04, -0.79 + i * 0.263));
  // le plancher et sa bordure : les toucher lance la pièce quand tout le monde est en place
  mesh(merge(pl), bois, scene).userData.tag = 'ep:25:plancher';
  mesh(at(block(1.9, 0.16, 0.06, { b: 0.025, color: '#fff' }), 0, SOL - 0.1, 0.95), laque, scene).userData.tag = 'ep:25:plancher';
  const garni: G[] = [];
  for (const x of [-0.93, 0.93]) for (const z of [-0.93, 0.93]) garni.push(at(block(0.12, 0.12, 0.12, { b: 0.03, color: P.laiton }), x, SOL - 0.03, z));
  for (let i = 0; i < 9; i++) { const r = rivet(0.018, { color: '#ffcf7a' }); garni.push(at(r, -0.84 + i * 0.21, SOL - 0.1, 0.985)); }
  mesh(merge(garni), laiton, scene);

  // ── quatre socles tournants : tambour de bois, plateau de laiton cranté, aiguille laquée
  const socles: Socle[] = [];
  for (let i = 0; i < 4; i++) {
    const groupe = new THREE.Group();
    groupe.position.set(slotX(i), SOL, slotZ(i));
    scene.add(groupe);
    mesh(lathe([[0, 0], [0.15, 0], [0.155, 0.02], [0.142, 0.05], [0.13, 0.055], [0, 0.055]], 28, { er: 0.03, color: '#7a4652' }), bois, groupe);
    const plateau = new THREE.Group();
    plateau.position.y = 0.055;
    groupe.add(plateau);
    const pg: G[] = [lathe([[0, 0], [0.138, 0], [0.142, 0.012], [0.134, 0.024], [0, 0.026]], 32, { er: 0.02, color: P.laiton })];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = rivet(0.011, { color: '#ffcf7a' }); r.rotateX(-Math.PI / 2); pg.push(at(r, Math.sin(a) * 0.118, 0.024, Math.cos(a) * 0.118)); }
    pg.push(at(lathe([[0, 0], [0.018, 0], [0.016, 0.03], [0.022, 0.036], [0.012, 0.05], [0, 0.052]], 10, { er: 0.01, color: '#f7c266' }), 0.128, 0.02, 0));
    mesh(merge(pg), laiton, plateau);
    const fl = new THREE.Shape();
    fl.moveTo(-0.022, 0); fl.lineTo(0.022, 0); fl.lineTo(0, 0.04); fl.closePath();
    const aiguille = mesh(extrude(fl, 0.006, 0.003, { color: P.airelle }).rotateX(-Math.PI / 2).translate(0, 0.027, 0.098), gouache, plateau);
    tag(plateau, `ep:25:socle:${i}`);
    cible(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 16).translate(0, 0.05, 0), groupe, `ep:25:socle:${i}`);
    socles.push({ groupe, plateau, aiguille });
  }

  // ── la lanterne magique, basse, devant ; sa chaînette pend sur la face avant
  const lampe = new THREE.Group();
  lampe.position.set(0, SOL, 0.74);
  scene.add(lampe);
  const corps: G[] = [
    lathe([[0, 0], [0.09, 0], [0.095, 0.012], [0.05, 0.03], [0.03, 0.09], [0, 0.09]], 20, { er: 0.02, color: P.laiton }),
    at(lathe([[0, -0.12], [0.085, -0.12], [0.092, -0.1], [0.092, 0.08], [0.085, 0.1], [0, 0.1]], 24, { er: 0.02, color: '#7a2c48' }).rotateX(Math.PI / 2), 0, 0.17, 0),
    at(lathe([[0.04, 0], [0.066, 0], [0.07, 0.02], [0.064, 0.13], [0.072, 0.15], [0.058, 0.16]], 22, { er: 0.015, color: P.laiton }).rotateX(-Math.PI / 2), 0, 0.17, -0.09),
    at(lathe([[0, 0], [0.032, 0], [0.032, 0.1], [0.05, 0.11], [0.048, 0.13], [0, 0.14]], 14, { er: 0.015, color: P.laiton }), 0, 0.25, 0.02),
    at(lathe([[0, -0.015], [0.098, -0.015], [0.104, 0], [0.098, 0.015], [0, 0.015]], 24, { er: 0.01, color: '#f0b04c' }).rotateX(Math.PI / 2), 0, 0.17, 0.1),
  ];
  for (const a of [0.6, 2.2, 3.8, 5.4]) corps.push(at(rivet(0.012, { color: '#ffcf7a' }), Math.cos(a) * 0.09, 0.17 + Math.sin(a) * 0.09, 0.0, 0, 0, 0));
  mesh(merge(corps), laiton, lampe);
  const verre = new THREE.MeshStandardMaterial({ color: '#3a2a50', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: 0.2 });
  const lentille = new THREE.Mesh(new THREE.CircleGeometry(0.058, 24), verre);
  lentille.position.set(0, 0.17, -0.252);
  lentille.rotation.y = Math.PI;
  lampe.add(lentille);
  const arriere = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), verre);
  arriere.position.set(0, 0.17, 0.116);
  lampe.add(arriere);
  const halo = glowSprite('#ffb85a', 1.4, 0);
  halo.position.set(0, 0.17, -0.27);
  lampe.add(halo);
  const lueur = new THREE.PointLight('#ffc27a', 0, 3.2, 1.6);
  lueur.position.set(0, 0.3, -0.4);
  lampe.add(lueur);

  // chaînette : perles de laiton, gland au bout
  const chaine = new THREE.Group();
  chaine.position.set(0.1, 0.17, 0);
  lampe.add(chaine);
  const N = 30, perles = new THREE.InstancedMesh(ball(0.011, 8, { color: '#f7c266' }), laiton, N);
  perles.castShadow = true;
  chaine.add(perles);
  const gland = new THREE.Group();
  chaine.add(gland);
  mesh(merge([lathe([[0, -0.07], [0.02, -0.065], [0.03, -0.04], [0.028, -0.015], [0.014, 0], [0, 0.004]], 14, { er: 0.015, color: P.laiton }), at(ball(0.012, 8, { color: P.airelle }), 0, -0.074, 0)]), laiton, gland);
  const trajet = (tir: number) => {
    // de la lampe au bord de la scène, puis le long de la face avant
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, -0.06, 0.08), new THREE.Vector3(0.03, -0.15, 0.2), new THREE.Vector3(0.03, -0.2, 0.27), new THREE.Vector3(0.03, -0.42 - tir * 0.5, 0.32), new THREE.Vector3(0.03, -0.62 - tir, 0.31)];
    return new THREE.CatmullRomCurve3(pts);
  };
  const o3 = new THREE.Object3D();
  const tendre = (tir: number, t = 0) => {
    const c = trajet(tir);
    for (let i = 0; i < N; i++) {
      const p = c.getPointAt(i / (N - 1));
      p.x += Math.sin(t * 2 + i * 0.3) * 0.004 * (i / N);
      o3.position.copy(p);
      o3.updateMatrix();
      perles.setMatrixAt(i, o3.matrix);
    }
    perles.instanceMatrix.needsUpdate = true;
    gland.position.copy(c.getPointAt(1));
    gland.rotation.z = Math.sin(t * 1.7) * 0.06;
  };
  tendre(0);
  tag(chaine, 'ep:25:chaine');
  const prise = cible(new THREE.BoxGeometry(0.36, 0.56, 0.36), chaine, 'ep:25:chaine');
  prise.position.set(0.03, -0.5, 0.31);

  // ── la balançoire de Bella, suspendue au cadre de la toile
  const bal = new THREE.Group();
  bal.position.set(0, BAL.y, BAL.z);
  scene.add(bal);
  const siege = new THREE.Group();
  siege.position.y = -BAL.l;
  bal.add(siege);
  mesh(merge([at(block(0.74, 0.04, 0.26, { b: 0.015, color: '#fff' }), 0, 0, 0), at(block(0.78, 0.02, 0.3, { b: 0.008, color: '#fff' }), 0, -0.025, 0)]), laque, siege);
  const cordes: G[] = [];
  for (const x of [-0.33, 0.33]) {
    cordes.push(at(prep(new THREE.CylinderGeometry(0.008, 0.008, BAL.l, 6), { color: '#e9d8b8', edge: false }), x, -BAL.l / 2, 0));
    cordes.push(at(rivet(0.02, { color: P.laiton }), x, -BAL.l + 0.03, 0.13, 0, 0, 0));
  }
  mesh(merge(cordes), gouache, bal);
  const potence: G[] = [];
  for (const x of [-0.33, 0.33]) potence.push(at(prep(new THREE.CylinderGeometry(0.014, 0.014, ZT - BAL.z, 8).rotateX(Math.PI / 2), { color: P.laiton }), x, 0, (ZT - BAL.z) / 2), at(ball(0.024, 10, { color: '#f7c266' }), x, 0, 0));
  const potenceM = mesh(merge(potence), laiton, scene);
  potenceM.position.set(0, BAL.y, BAL.z);
  /** Où Bella s'assoit : sur le siège. */
  const assise = new THREE.Group();
  assise.position.y = 0.02;
  siege.add(assise);

  // ── l'écran : la toile tendue sous le couvercle, qui se lève avec lui
  const lid = m.box.lidGroup;
  const ouvert = new THREE.Matrix4();
  {
    // matrice du couvercle grand ouvert (rotation de −90° autour de la charnière)
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const pivot = new THREE.Vector3(0, CH_Y, CH_Z), p = pivot.clone().sub(pivot.clone().applyQuaternion(q));
    ouvert.compose(p, q, new THREE.Vector3(1, 1, 1));
  }
  const pivotEcran = new THREE.Group();
  pivotEcran.matrixAutoUpdate = false;
  pivotEcran.matrix.copy(ouvert).invert();
  lid.add(pivotEcran);
  const ecran = new THREE.Group();
  pivotEcran.add(ecran);
  const toile = new Toile();
  const tw = (U1 - U0) * S, th = V1 * S;
  const toileM = new THREE.MeshStandardMaterial({ map: toile.texture, emissiveMap: toile.texture, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.95 });
  const toileMesh = new THREE.Mesh(new THREE.PlaneGeometry(tw, th, 24, 24), toileM);
  {
    // la toile se creuse un peu, comme tendue
    const p = toileMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (tw / 2), y = p.getY(i) / (th / 2); p.setZ(i, -0.012 * (1 - x * x) * (1 - y * y)); }
    toileMesh.geometry.computeVertexNormals();
  }
  toileMesh.position.set(((U0 + U1) / 2 - 130) * S, SOL + th / 2, ZT);
  toileMesh.receiveShadow = true;
  toileMesh.userData.tag = 'ep:25:toile';
  ecran.add(toileMesh);
  // derrière la toile, une large prise invisible : le fond (cadre, rideaux, couvercle) se touche aussi
  cible(new THREE.PlaneGeometry(tw + 1.2, th + 1), ecran, 'ep:25:fond').position.set(toileMesh.position.x, SOL + th / 2, ZT - 0.05);
  // cadre, rideaux de velours, lambrequin festonné
  const cadre: G[] = [];
  const cx0 = -tw / 2 - 0.05, cx1 = tw / 2 + 0.05, cy0 = SOL - 0.02, cy1 = SOL + th + 0.05;
  cadre.push(at(block(tw + 0.2, 0.09, 0.07, { b: 0.025, color: '#9a5a4a' }), 0, cy1, ZT - 0.01), at(block(tw + 0.2, 0.07, 0.07, { b: 0.025, color: '#9a5a4a' }), 0, cy0, ZT - 0.01));
  for (const x of [cx0, cx1]) cadre.push(at(block(0.08, th + 0.12, 0.07, { b: 0.025, color: '#9a5a4a' }), x, SOL + th / 2, ZT - 0.01));
  mesh(merge(cadre), bois, ecran);
  const coins: G[] = [];
  for (const x of [cx0, cx1]) for (const y of [cy0, cy1]) coins.push(at(block(0.13, 0.13, 0.09, { b: 0.035, color: P.laiton }), x, y, ZT));
  mesh(merge(coins), laiton, ecran);
  const rideau = (sx: number) => {
    const gs: G[] = [];
    for (let k = 0; k < 4; k++) {
      const r = 0.06 + k * 0.004, g = lathe([[0, 0], [r, 0.02], [r * 1.1, 0.4], [r * 0.7, 1.2], [r * 0.9, th - 0.1], [r * 1.3, th + 0.02], [0, th + 0.04]], 12, { er: 0.04, color: k % 2 ? '#a0233a' : '#b8283a' });
      g.scale(1, 1, 0.55);
      gs.push(at(g, sx * (tw / 2 + 0.02 - k * 0.07), SOL, ZT + 0.06 + k * 0.012, 0, 0, sx * 0.02 * k));
    }
    gs.push(at(prep(new THREE.TorusGeometry(0.11, 0.022, 8, 18), { color: P.laiton }), sx * (tw / 2 - 0.08), SOL + 0.82, ZT + 0.1, 0, Math.PI / 2, 0));
    return merge(gs);
  };
  mesh(rideau(-1), velours, ecran);
  mesh(rideau(1), velours, ecran);
  const feston = new THREE.Shape();
  feston.moveTo(-tw / 2 - 0.12, 0.16);
  feston.lineTo(tw / 2 + 0.12, 0.16);
  feston.lineTo(tw / 2 + 0.12, -0.05);
  for (let k = 7; k >= 0; k--) { const x = -tw / 2 - 0.12 + (k / 7) * (tw + 0.24); feston.quadraticCurveTo(x + (tw + 0.24) / 14, -0.16, x, -0.05); }
  feston.closePath();
  mesh(extrude(feston, 0.05, 0.015, { color: '#b8283a', cs: 6 }).translate(0, cy1 - 0.06, ZT + 0.04), velours, ecran);
  const glands: G[] = [];
  for (let k = 0; k <= 7; k++) glands.push(at(lathe([[0, 0], [0.018, -0.01], [0.022, -0.04], [0, -0.06]], 8, { color: '#ffc152' }), -tw / 2 - 0.12 + (k / 7) * (tw + 0.24), cy1 - 0.11, ZT + 0.07));
  mesh(merge(glands), laiton, ecran);

  // ── faisceau de la lanterne vers la toile : nappe additive, très légère
  const faisceau = (() => {
    const a = new THREE.Vector3(0, SOL + 0.17, 0.48), hw = tw / 2, g = new THREE.BufferGeometry();
    const coin = [[-hw, SOL + 0.1], [hw, SOL + 0.1], [hw, SOL + th - 0.1], [-hw, SOL + th - 0.1]];
    const pos: number[] = [], uv: number[] = [];
    for (let k = 0; k < 4; k++) {
      const [x0, y0] = coin[k]!, [x1, y1] = coin[(k + 1) % 4]!;
      pos.push(a.x + x0 * 0.05, a.y + (y0 - SOL - 1.2) * 0.04, a.z, x0, y0, ZT + 0.02, x1, y1, ZT + 0.02, a.x + x0 * 0.05, a.y + (y0 - SOL - 1.2) * 0.04, a.z, x1, y1, ZT + 0.02, a.x + x1 * 0.05, a.y + (y1 - SOL - 1.2) * 0.04, a.z);
      uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const mm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { o: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform float o,t;void main(){float e=smoothstep(0.,.25,u.x)*smoothstep(1.,.75,u.x);float l=mix(.9,.25,u.y);float poussiere=.85+.15*sin(u.x*40.+t*.7)*sin(u.y*23.-t*.4);gl_FragColor=vec4(vec3(1.,.78,.5)*o*e*l*poussiere*.1,1.);}',
    });
    const f = new THREE.Mesh(g, mm);
    f.renderOrder = 6;
    f.frustumCulled = false;
    scene.add(f);
    return f;
  })();

  // ── la pièce s'éteint : un voile sombre à l'écran, troué autour de la scène
  const voile = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: { o: { value: 0 }, c: { value: new THREE.Vector2() }, r: { value: new THREE.Vector2(0.5, 0.5) } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'varying vec2 p;uniform float o;uniform vec2 c,r;void main(){float d=length((p-c)/r);float a=smoothstep(.75,1.25,d);gl_FragColor=vec4(vec3(.035,.04,.12)*(1.-a*.3),a*o);}',
  }));
  voile.frustumCulled = false;
  voile.renderOrder = 4;
  voile.visible = false;
  m.scene.add(voile);

  // ── ouverture : le couvercle bascule en arrière, le plateau monte
  const etat = { couvercle: 0, plateau: 0 };
  const poser = () => {
    const a = -Math.PI / 2 * etat.couvercle, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    const pivot = new THREE.Vector3(0, CH_Y, CH_Z);
    lid.quaternion.copy(q);
    lid.position.copy(pivot).sub(pivot.clone().applyQuaternion(q));
    scene.position.y = -0.75 * (1 - etat.plateau);
    scene.visible = etat.plateau > 0.001;
    ecran.visible = etat.couvercle > 0.02;
  };
  poser();

  return { scene, socles, lampe, lentille, verre, halo, lueur, chaine, gland, tendre, bal, siege, assise, ecran, toile, toileMesh, toileM, faisceau, voile, etat, poser, potenceM };
}
export type Theatre = ReturnType<typeof construireTheatre>;
