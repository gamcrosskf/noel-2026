import {
  CanvasTexture, CylinderGeometry, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, Shape, SRGBColorSpace,
  BoxGeometry, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { at, ball, block, extrude, lathe, merge, prep, rivet, tint } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { glowSprite } from '@/monde/fx';
import { paint, hex, mix } from '@/monde/brush';
import { DENTS, SOCLE, TEMPS } from './regles';
import { ETOILE, ICONES, MARTINET, ORDRE_ICONES, type NomIcone } from './icones';

/*
 * Repères. Face (ctx.face) : centre du panneau, +z sort de la face.
 * Abattant : charnière en bas du panneau ; fermé il est debout contre la face, ouvert il est à l'horizontale.
 * Plateau (enfant de l'abattant) : y vers le haut quand l'abattant est ouvert, +z vers le joueur, origine au centre du dessus.
 */
export const CHARNIERE = new Vector3(0, -0.7, 0.03);
export const PROF = 1.16; // profondeur de la tablette ouverte
export const R = 0.36; // rayon des disques
export const EP = 0.075; // épaisseur d'un disque
export const S = new Vector3(-0.17, 0, -0.06); // centre de la pile sur le plateau
export const Y_SOCLE = 0.1;
export const RC = 0.47; // rayon du lecteur
/** Bas du disque k (0 à 3) quand ils sont espacés sur l'axe. */
export const hauteur = (k: number) => 0.27 + k * 0.17;
/** Bas du j-ième disque posé sur le socle (pile resserrée). */
export const hauteurEmpile = (j: number) => Y_SOCLE + EP + j * EP;
/** Angle d'une colonne : sens horaire vu de dessus, colonne 0 face au joueur. */
export const angle = (c: number) => (-c * 2 * Math.PI) / TEMPS;
export const SOULEVE = [0.05, 0.05, 0.05, 0.075];
export const BRAS = { pivot: new Vector3(0.52, 0.47, -0.32), repos: 0, jeu: -1.2, longueur: 0.56 };
export const COULEURS = ['#2c8c9c', '#3b3f92', '#efd9b0', '#e9893a'] as const;
const COULEURS2 = ['#1c6f80', '#2a2c70', '#ffeccb', '#ffb347'] as const;
const SOCLE_C = '#7a4f3a';

const tag = (o: Object3D, nom: string) => { o.userData.tag = `ep:23:${nom}`; return o; };
const ombre = <T extends Mesh>(o: T) => { o.castShadow = o.receiveShadow = true; return o; };
const mk = (g: BufferGeometry, m: Material, parent: Object3D, nom = 'deco') => { const o = ombre(new Mesh(g, m)); tag(o, nom); parent.add(o); return o; };
const invisible = new MeshBasicMaterial({ visible: false });
const cible = (g: BufferGeometry, parent: Object3D, nom: string) => { const o = new Mesh(g, invisible); tag(o, nom); parent.add(o); return o; };

function toile(w: number, h: number, dessin: (g: CanvasRenderingContext2D) => void, base?: HTMLCanvasElement) {
  const c = base ?? document.createElement('canvas');
  if (!base) { c.width = w; c.height = h; }
  dessin(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}
const chemin = (g: CanvasRenderingContext2D, d: string, x: number, y: number, s: number, rot = 0) => {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s / 40, s / 40); g.translate(-20, -20);
  const p = new Path2D(d); g.fill(p); g.restore();
};
const trait = (g: CanvasRenderingContext2D, d: string, x: number, y: number, s: number, rot = 0, w = 3) => {
  if (!d) return;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s / 40, s / 40); g.translate(-20, -20);
  g.lineWidth = w; g.lineCap = 'round'; g.stroke(new Path2D(d)); g.restore();
};

/** Dessus peint d'un disque : laque à la gouache, seize repères, l'emblème, l'emplacement des dents. */
function dessusDisque(couleur: string, couleur2: string, icone: NomIcone, dents: readonly number[], graine: number) {
  const N = 256, c0 = N / 2, rr = N / 2;
  const fond = paint(N, N, couleur, [{ n: 90, len: [30, 70], w: [10, 20], bristles: 5, dir: (x, y) => Math.atan2(y - c0, x - c0) + 1.57, jitter: 0.25, vary: 10, color: (x, y, r) => mix(hex(couleur), hex(couleur2), Math.hypot(x - c0, y - c0) / rr * 0.6 + (r - 0.5) * 0.4) }], graine, false);
  return toile(N, N, (g) => {
    g.translate(c0, c0);
    // filet clair près du bord
    g.strokeStyle = '#fff0de66'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, rr * 0.86, 0, 7); g.stroke();
    g.strokeStyle = '#161c4655'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, rr * 0.3, 0, 7); g.stroke();
    for (let c = 0; c < TEMPS; c++) {
      const a = (c * 2 * Math.PI) / TEMPS, x = -Math.sin(a), y = Math.cos(a), plein = dents.includes(c);
      g.fillStyle = plein ? '#ffc152' : '#fff0de99';
      g.beginPath(); g.arc(x * rr * 0.93, y * rr * 0.93, plein ? 6.5 : 2.6, 0, 7); g.fill();
      if (plein) { g.strokeStyle = '#161c46'; g.lineWidth = 2; g.stroke(); }
    }
    g.fillStyle = '#fff0dedd'; g.strokeStyle = '#fff0dedd';
    for (let i = 0; i < 3; i++) {
      const a = ((i + 0.5) * 2 * Math.PI) / 3, x = -Math.sin(a) * rr * 0.6, y = Math.cos(a) * rr * 0.6;
      chemin(g, ICONES[icone].plein, x, y, 46, a + Math.PI);
      g.strokeStyle = couleur; trait(g, ICONES[icone].trait, x, y, 46, a + Math.PI);
    }
  }, fond);
}

/** Étiquette de la machine : la ligne modèle, seize étoiles pleines. */
function etiquette() {
  return toile(512, 64, (g) => {
    g.fillStyle = '#f3dfb6'; g.fillRect(0, 0, 512, 64);
    g.strokeStyle = '#8a4a2a'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 58);
    for (let c = 0; c < TEMPS; c++) {
      g.fillStyle = '#ffc152'; chemin(g, ETOILE, 32 + c * 29.9, 32, 30);
      g.strokeStyle = '#161c46'; g.lineWidth = 3; g.save(); g.translate(32 + c * 29.9, 32); g.scale(30 / 40, 30 / 40); g.translate(-20, -20); g.stroke(new Path2D(ETOILE)); g.restore();
    }
  });
}
/** Pastille émaillée d'une poignée. */
function pastille(icone: NomIcone, couleur: string) {
  return toile(128, 128, (g) => {
    g.fillStyle = '#161c46'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill();
    g.fillStyle = couleur; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill();
    g.fillStyle = '#ffffff33'; g.beginPath(); g.ellipse(52, 44, 30, 18, -0.5, 0, 7); g.fill();
    g.fillStyle = '#fff0de'; chemin(g, ICONES[icone].plein, 64, 64, 80);
    g.strokeStyle = couleur; trait(g, ICONES[icone].trait, 64, 64, 80, 0, 3.5);
  });
}

function formeSvg(d: string, taille: number): Shape[] {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="${d}"/></svg>`);
  const formes = data.paths.flatMap((p) => SVGLoader.createShapes(p));
  const k = taille / 40;
  return formes.map((f) => {
    const s = new Shape(f.getPoints(6).map((p) => p.clone().set((p.x - 20) * k, (20 - p.y) * k)).reverse());
    return s;
  });
}
const arche = (w: number, h: number) => {
  const s = new Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - w / 2);
  s.absarc(0, h / 2 - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, -h / 2);
  return s;
};

export interface Disque {
  g: Group; // levée (y)
  rot: Group; // rotation (y)
  dents: Mesh[];
  corps: Mesh;
}

export function construirePlatine(face: Group) {
  const mBois = mat({ kind: 'wood' });
  const mNoyer = mat({ kind: 'wood', paint: SOCLE_C, paint2: '#5e3a2e', chips: 0.3 });
  const mLaque = mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: 0.5 });
  const mLaiton = mat({ kind: 'brass' });
  const mGouache = mat({ kind: 'gouache', rough: 0.5 });
  const mSucre = mat({ kind: 'gouache', rough: 0.28, ss: 1.4, bump: 0.01 });
  const mNeige = mat({ kind: 'snow', bump: 0.03 });

  // ── l'abattant
  const abattant = new Group();
  abattant.position.copy(CHARNIERE);
  face.add(abattant);
  mk(block(1.72, PROF, 0.06, { b: 0.022, color: '#c99a72', grain: 'y' }).translate(0, PROF / 2, 0.03), mBois, abattant, 'panneau');
  mk(block(1.64, PROF - 0.08, 0.016, { b: 0.008, color: '#fff', grain: 'y' }).translate(0, PROF / 2, 0.064), mLaque, abattant, 'panneau');
  const lai: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    lai.push(at(lathe([[0.03, 0], [0.034, 0.01], [0.034, 0.2], [0.03, 0.21]], 12, { color: P.laiton }), sx * 0.5, 0, 0.03, 0, 0, Math.PI / 2));
    for (const y of [0.05, PROF - 0.05]) lai.push(at(rivet(0.03, { color: '#f2b04e' }), sx * 0.8, y, 0.074));
    lai.push(at(block(0.16, 0.16, 0.02, { b: 0.01, color: P.laiton }), sx * 0.79, PROF - 0.07, 0.07));
  }
  // martinet gravé : incrustation de laiton dans un médaillon
  lai.push(lathe([[0.2, 0], [0.235, 0], [0.245, 0.012], [0.235, 0.022], [0.2, 0.018]], 40, { er: 0.02, color: P.laiton }).rotateX(Math.PI / 2).translate(0, PROF * 0.55, 0.072));
  for (const f of formeSvg(MARTINET, 0.34)) lai.push(extrude(f, 0.006, 0.004, { color: '#f2b04e' }).translate(0, PROF * 0.55, 0.074));
  // tirette
  lai.push(prep(new CylinderGeometry(0.012, 0.012, 0.03, 8).rotateX(Math.PI / 2), { color: P.laiton }).translate(-0.05, PROF - 0.12, 0.085));
  lai.push(prep(new CylinderGeometry(0.012, 0.012, 0.03, 8).rotateX(Math.PI / 2), { color: P.laiton }).translate(0.05, PROF - 0.12, 0.085));
  mk(merge(lai), mLaiton, abattant, 'panneau');
  const tirette = mk(prep(new CylinderGeometry(0.016, 0.016, 0.14, 10).rotateZ(Math.PI / 2), { color: '#f2b04e' }), mLaiton, abattant, 'panneau');
  tirette.position.set(0, PROF - 0.12, 0.1);
  cible(new BoxGeometry(1.72, PROF, 0.12).translate(0, PROF / 2, 0.06), abattant, 'panneau');

  // ── le plateau et la platine
  const plateau = new Group();
  plateau.position.set(0, PROF / 2, 0);
  plateau.rotation.x = -Math.PI / 2;
  abattant.add(plateau);
  const platine = new Group();
  plateau.add(platine);
  mk(block(1.52, 0.1, 0.92, { b: 0.03, color: '#8a5a44', grain: 'x' }).translate(-0.06, 0.05, -0.1), mBois, platine);
  const lp: BufferGeometry[] = [
    lathe([[0.44, 0], [0.52, 0], [0.535, 0.012], [0.52, 0.024], [0.45, 0.022], [0.44, 0.012]], 64, { er: 0.03, color: P.laiton }).translate(S.x, Y_SOCLE, S.z),
    lathe([[0.026, 0], [0.026, 0.86], [0.034, 0.87], [0.042, 0.9], [0.03, 0.935], [0.001, 0.95]], 14, { color: '#f0b04c' }).translate(S.x, Y_SOCLE, S.z),
  ];
  for (const [x, z] of [[-0.78, -0.52], [0.66, -0.52], [-0.78, 0.32], [0.66, 0.32]] as const) lp.push(at(rivet(0.035, { color: '#f2b04e' }).rotateX(-Math.PI / 2), x, 0.1, z));
  mk(merge(lp), mLaiton, platine);
  const lab = new Mesh(new PlaneGeometry(0.62, 0.0775), new MeshStandardMaterial({ map: etiquette(), roughness: 0.45, metalness: 0.1 }));
  lab.position.set(S.x, 0.05, 0.361);
  tag(lab, 'deco');
  platine.add(lab);

  // ── les disques
  const geoDisque = (rr: number, couleur: string) => lathe([[0.032, 0], [rr - 0.025, 0], [rr - 0.004, 0.01], [rr, 0.028], [rr, 0.047], [rr - 0.004, 0.065], [rr - 0.025, EP], [0.032, EP], [0.032, 0]], 72, { er: 0.03, color: couleur });
  const geoDent = block(0.05, 0.034, 0.085, { b: 0.016, color: P.laiton }).translate(0, 0, 0.042);
  const geoMoyeu = lathe([[0.03, 0], [0.065, 0], [0.07, 0.01], [0.06, 0.022], [0.03, 0.024]], 20, { color: P.laiton });
  const geoCible = new CylinderGeometry(R + 0.11, R + 0.11, 0.16, 24).translate(0, EP / 2, 0);
  const fabriquer = (dents: readonly number[], m: Material, decal: CanvasTexture, nom: string) => {
    const g = new Group(), rot = new Group();
    g.add(rot);
    const corps = mk(geoDisque(R, '#fff'), m, rot, nom);
    const d = new Mesh(new RingGeometry(0.034, R - 0.003, 72, 1).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: decal, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));
    d.position.y = EP + 0.0006;
    d.receiveShadow = true;
    tag(d, nom);
    rot.add(d);
    mk(geoMoyeu, mLaiton, rot, nom).position.y = EP;
    const mesDents = dents.map((i) => {
      const a = angle(i), t = mk(geoDent, mLaiton, rot, nom);
      t.position.set(Math.sin(a) * (R - 0.012), EP / 2, Math.cos(a) * (R - 0.012));
      t.rotation.y = a;
      t.rotation.order = 'YXZ';
      return t;
    });
    cible(geoCible, g, nom);
    return { g, rot, dents: mesDents, corps };
  };
  const socle = fabriquer(SOCLE, mNoyer, dessusDisque(SOCLE_C, '#a8735a', 'rivet', SOCLE, 30), 'socle');
  socle.g.position.set(S.x, Y_SOCLE + 0.012, S.z);
  platine.add(socle.g);
  {
    const rv: BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; rv.push(at(rivet(0.034, { color: '#ffcf7a' }).rotateX(-Math.PI / 2), Math.sin(a) * 0.2, EP + 0.002, Math.cos(a) * 0.2)); }
    mk(merge(rv), mLaiton, socle.rot, 'socle');
  }
  const disques: Disque[] = DENTS.map((dents, k) => {
    const m = mat({ kind: 'wood', paint: COULEURS[k], paint2: COULEURS2[k], chips: 0.34, ss: 0.9, ws: 0.9 });
    const d = fabriquer(dents, m, dessusDisque(COULEURS[k]!, COULEURS2[k]!, ORDRE_ICONES[k]!, dents, 40 + k), `disque:${k}`);
    d.g.position.set(S.x, hauteur(k), S.z);
    platine.add(d.g);
    return d;
  });

  // ── poignées : un râtelier de laiton, une manette émaillée par disque
  const ratelier = new Group();
  ratelier.position.set(-0.72, 0, -0.3);
  platine.add(ratelier);
  mk(merge([
    lathe([[0.06, 0], [0.065, 0.015], [0.04, 0.03], [0.022, 0.05], [0.022, 0.86], [0.03, 0.88], [0.001, 0.9]], 14, { color: P.laiton }).translate(0, Y_SOCLE, 0),
  ]), mLaiton, ratelier);
  const geoManche = merge([block(0.03, 0.03, 0.14, { b: 0.01, color: P.laiton }).translate(0, 0, 0.07), lathe([[0.03, 0], [0.034, 0.012], [0.028, 0.04]], 10, { color: P.laiton }).rotateX(Math.PI / 2)]);
  const leviers = ORDRE_ICONES.map((ic, k) => {
    const l = new Group();
    l.position.set(0, hauteur(k) + EP / 2, 0);
    l.rotation.y = 0.55;
    ratelier.add(l);
    mk(geoManche, mLaiton, l, `poignee:${k}`);
    const p = mk(lathe([[0.001, 0], [0.05, 0], [0.056, 0.01], [0.05, 0.022], [0.001, 0.022]], 24, { color: COULEURS[k] }).rotateX(Math.PI / 2), mGouache, l, `poignee:${k}`);
    p.position.z = 0.15;
    const em = new Mesh(new PlaneGeometry(0.092, 0.092), new MeshStandardMaterial({ map: pastille(ic, COULEURS[k]!), transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 }));
    em.position.z = 0.023;
    tag(em, `poignee:${k}`);
    p.add(em);
    cible(new BoxGeometry(0.2, 0.15, 0.26).translate(0, 0, 0.12), l, `poignee:${k}`);
    return l;
  });

  // ── lecteur : une tige qui tourne autour de la pile et pince chaque temps
  const lecteur = new Group();
  lecteur.position.set(S.x, 0, S.z);
  platine.add(lecteur);
  const lg: BufferGeometry[] = [
    lathe([[0.012, 0], [0.012, 0.76]], 8, { color: P.laiton }).translate(0, Y_SOCLE + 0.02, RC),
    lathe([[0.04, 0], [0.042, 0.012], [0.026, 0.03], [0.001, 0.032]], 12, { color: P.laiton }).translate(0, Y_SOCLE + 0.02, RC),
    block(0.04, 0.03, 0.06, { b: 0.012, color: P.laiton }).translate(0, Y_SOCLE + 0.028, RC),
  ];
  for (const y of [Y_SOCLE + 0.012 + EP / 2, ...[0, 1, 2, 3].map((k) => hauteur(k) + EP / 2)]) lg.push(block(0.014, 0.014, 0.05, { b: 0.006, color: '#f0b04c' }).translate(0, y, RC - 0.025));
  mk(merge(lg), mLaiton, lecteur);
  const perle = mk(ball(0.026, 14, { color: '#ffd98a' }), mat({ kind: 'gouache', emissive: P.flamme, emi: 1.6 }), lecteur);
  perle.position.set(0, Y_SOCLE + 0.8, RC);
  const lueur = glowSprite('#ffb648', 0.38, 0.7);
  lueur.position.copy(perle.position);
  lecteur.add(lueur);

  // ── bras de lecture, avec son bracelet de treize perles
  const tourelle = new Group();
  tourelle.position.set(BRAS.pivot.x, Y_SOCLE, BRAS.pivot.z);
  platine.add(tourelle);
  mk(lathe([[0.1, 0], [0.11, 0.02], [0.08, 0.045], [0.05, 0.06], [0.04, BRAS.pivot.y - Y_SOCLE - 0.04], [0.055, BRAS.pivot.y - Y_SOCLE - 0.02], [0.05, BRAS.pivot.y - Y_SOCLE + 0.02], [0.001, BRAS.pivot.y - Y_SOCLE + 0.03]], 20, { color: P.laiton }), mLaiton, tourelle, 'bras');
  const bras = new Group();
  bras.position.copy(BRAS.pivot);
  bras.rotation.y = BRAS.repos;
  platine.add(bras);
  const levee = new Group();
  bras.add(levee);
  const bg: BufferGeometry[] = [
    lathe([[0.014, -0.12], [0.014, BRAS.longueur - 0.02]], 10, { color: '#f0b04c' }).rotateX(Math.PI / 2),
    lathe([[0.001, 0], [0.04, 0.005], [0.048, 0.03], [0.048, 0.07], [0.04, 0.095], [0.001, 0.1]], 16, { color: '#c9772b' }).rotateX(Math.PI / 2).translate(0, 0, -0.22),
    block(0.07, 0.032, 0.11, { b: 0.012, color: '#e9a347' }).translate(0, -0.006, BRAS.longueur),
    lathe([[0.001, -0.065], [0.008, -0.03], [0.01, 0]], 8, { color: '#fff0de' }).translate(0, -0.012, BRAS.longueur + 0.02),
  ];
  mk(merge(bg), mLaiton, levee, 'bras');
  const perles = ['#f5b8c4', '#a6ebe6', '#ffc152', '#c9b6f0', '#fff0de', '#9fd6a0', '#f7a072'];
  const pg: BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; pg.push(ball(0.0105, 8, { color: perles[i % perles.length] }).translate(Math.cos(a) * 0.024, Math.sin(a) * 0.024, 0.14 + (i % 2) * 0.004)); }
  mk(merge(pg), mSucre, levee, 'bras');
  cible(new BoxGeometry(0.16, 0.12, BRAS.longueur + 0.2).translate(0, 0, BRAS.longueur / 2), levee, 'bras');
  // repose-bras
  mk(merge([
    lathe([[0.035, 0], [0.03, 0.02], [0.012, 0.04], [0.012, BRAS.pivot.y - Y_SOCLE - 0.04]], 10, { color: P.laiton }),
    block(0.07, 0.012, 0.02, { b: 0.005, color: P.laiton }).translate(0, BRAS.pivot.y - Y_SOCLE - 0.035, 0),
  ]).translate(BRAS.pivot.x, Y_SOCLE, BRAS.pivot.z + BRAS.longueur - 0.06), mLaiton, platine, 'bras');
  const halo = glowSprite('#ffc152', 0.55, 0);
  halo.position.set(0, 0, BRAS.longueur);
  levee.add(halo);

  // ── danseurs de sucre, au bord
  const danse = new Group();
  danse.position.set(-0.64, 0, 0.42);
  plateau.add(danse);
  mk(lathe([[0.13, 0], [0.135, 0.012], [0.12, 0.03], [0.001, 0.034]], 28, { color: '#fff6ec' }), mSucre, danse, 'danseurs');
  const piste = new Group();
  piste.position.y = 0.034;
  piste.scale.setScalar(1.7);
  danse.add(piste);
  const membre = (l: number, r: number, c: string) => lathe([[r, 0], [r * 1.1, -l * 0.3], [r * 0.9, -l], [0.001, -l - r * 0.6]], 8, { color: c });
  const figurine = (habit: string, peau: string, cheveux: string, robe: boolean) => {
    const f = new Group(), g: BufferGeometry[] = [];
    if (robe) {
      g.push(lathe([[0.001, 0.05], [0.07, 0.045], [0.074, 0.055], [0.05, 0.08], [0.028, 0.11], [0.024, 0.12]], 18, { color: habit }));
      g.push(membre(0.05, 0.008, peau).translate(-0.014, 0.055, 0), membre(0.05, 0.008, peau).translate(0.014, 0.055, 0));
      g.push(lathe([[0.001, 0.11], [0.024, 0.112], [0.027, 0.14], [0.02, 0.165], [0.001, 0.17]], 14, { color: habit }));
      g.push(ball(0.016, 10, { color: cheveux }).translate(0, 0.222, -0.016));
    } else {
      g.push(membre(0.1, 0.012, habit).translate(-0.014, 0.1, 0), membre(0.1, 0.012, habit).translate(0.014, 0.1, 0));
      g.push(lathe([[0.001, 0.095], [0.026, 0.095], [0.032, 0.14], [0.034, 0.16], [0.022, 0.178], [0.001, 0.18]], 14, { color: habit }));
      g.push(ball(0.023, 12, { color: cheveux }).translate(0, 0.214, -0.006).scale(1, 0.8, 1));
    }
    g.push(ball(0.021, 12, { color: peau }).translate(0, 0.198, 0));
    mk(merge(g), mSucre, f, 'danseurs');
    const brasF = [-1, 1].map((s) => {
      const b = new Group();
      b.position.set(s * (robe ? 0.026 : 0.034), robe ? 0.158 : 0.168, 0);
      mk(membre(robe ? 0.075 : 0.08, robe ? 0.007 : 0.01, robe ? peau : habit), mSucre, b, 'danseurs');
      b.rotation.z = s * 0.25;
      f.add(b);
      return b;
    });
    return { f, bras: brasF };
  };
  const lui = figurine('#2d3a78', '#f2c9a8', '#3a2430', false), elle = figurine('#f6b2c0', '#f6d2b8', '#c47a3a', true);
  lui.f.position.set(0, 0, 0.045);
  lui.f.rotation.y = Math.PI;
  elle.f.position.set(0, 0, -0.045);
  piste.add(lui.f, elle.f);
  cible(new BoxGeometry(0.34, 0.5, 0.34).translate(0, 0.24, 0), danse, 'danseurs');

  // ── la pastèque oubliée dans la neige, et quelques congères
  const neige: BufferGeometry[] = [];
  for (const [x, z, r, h] of [[0.66, 0.44, 0.13, 0.5], [0.79, -0.5, 0.08, 0.6], [-0.8, -0.46, 0.09, 0.55], [0.5, 0.5, 0.07, 0.4], [-0.46, 0.5, 0.06, 0.45]] as const) neige.push(ball(r, 14, { color: P.neige }).scale(1, h, 1).translate(x, 0.0, z));
  mk(merge(neige), mNeige, plateau);
  const pasteque = mk(tint(ball(0.07, 18, { color: '#3f8f4f' }), (v, _n, c) => {
    const a = Math.atan2(v.z, v.x);
    c.set(Math.sin(a * 7 + v.y * 9) > 0.3 ? '#2a6e3c' : '#5aaa5e');
  }).scale(1, 0.82, 1), mGouache, plateau, 'pasteque');
  pasteque.position.set(0.64, 0.035, 0.43);
  pasteque.rotation.set(0.5, 0.3, 0.25);

  // ── la niche, sur le panneau, derrière son volet de marqueterie
  const niche = new Group();
  niche.position.set(0.6, 0.3, 0);
  face.add(niche);
  mk(extrude(arche(0.36, 0.46), 0.01, 0.004, { color: '#2a1d3c' }), mGouache, niche);
  mk(merge([
    extrude((() => { const s = arche(0.42, 0.52); s.holes.push(arche(0.34, 0.44)); return s; })(), 0.04, 0.012, { color: P.laiton }),
    block(0.38, 0.03, 0.09, { b: 0.01, color: P.laiton }).translate(0, -0.215, 0.05),
  ]), mLaiton, niche);
  const volet = new Group();
  volet.position.z = 0.03;
  niche.add(volet);
  mk(merge([
    extrude(arche(0.35, 0.45), 0.02, 0.006, { color: '#fff' }),
  ]), mat({ kind: 'wood', paint: '#e8c48a', paint2: '#c98f5a', chips: 0.4 }), volet, 'volet');
  mk(merge([
    ...formeSvg(ETOILE, 0.12).map((f) => extrude(f, 0.004, 0.003, { color: '#f2b04e' }).translate(0, 0.04, 0.024)),
    at(rivet(0.016, { color: P.laiton }), 0.13, -0.17, 0.024),
  ]), mLaiton, volet, 'volet');
  cible(new BoxGeometry(0.4, 0.5, 0.06).translate(0, 0, 0.02), volet, 'volet');
  const lueurVolet = glowSprite('#ffc152', 0.7, 0);
  lueurVolet.position.z = 0.06;
  volet.add(lueurVolet);

  return { abattant, plateau, platine, socle, disques, leviers, lecteur, perle, lueur, bras, levee, halo, danse, piste, lui, elle, niche, volet, lueurVolet, pasteque, mSucre, mLaiton, mGouache };
}
export type Platine = ReturnType<typeof construirePlatine>;
