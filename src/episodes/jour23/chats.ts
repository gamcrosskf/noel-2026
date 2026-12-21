import { Group, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { ball, block, lathe, merge, prep } from '@/monde/geo';
import { lidTop } from '@/monde/box';
import { CylinderGeometry, ConeGeometry, TorusGeometry } from 'three';

/**
 * Trois chats musiciens, inventés pour l'occasion : un soufflet, un tambourin, des clochettes.
 * Ils apparaissent sur le couvercle, au-dessus de la face, le temps de la musique.
 */
const ROBES = [
  { poil: '#d98a4a', ventre: '#fff0de', yeux: '#3b2a1a' },
  { poil: '#7d8bb5', ventre: '#d9def0', yeux: '#2a2440' },
  { poil: '#2f2638', ventre: '#fff0de', yeux: '#e9c25a' },
];

function chat(i: number, m: Material, mLaiton: Material): { g: Group; corps: Group; tete: Group; instr: Group } {
  const r = ROBES[i]!, g = new Group(), corps = new Group(), tete = new Group(), instr = new Group();
  g.add(corps);
  corps.add(tete, instr);
  const c: BufferGeometry[] = [
    ball(0.075, 16, { color: r.poil }).scale(1, 1.05, 0.9).translate(0, 0.075, 0),
    ball(0.05, 12, { color: r.ventre }).scale(0.9, 1.1, 0.6).translate(0, 0.075, 0.045),
    ball(0.028, 10, { color: r.poil }).translate(-0.045, 0.02, 0.05),
    ball(0.028, 10, { color: r.poil }).translate(0.045, 0.02, 0.05),
  ];
  // queue en crochet
  c.push(prep(new TorusGeometry(0.06, 0.016, 8, 16, Math.PI * 1.2), { color: r.poil }).rotateY(Math.PI / 2).translate(0, 0.1, -0.11));
  const mc = new Mesh(merge(c), m);
  corps.add(mc);
  tete.position.set(0, 0.17, 0.01);
  const t: BufferGeometry[] = [
    ball(0.062, 16, { color: r.poil }).scale(1.1, 0.95, 1),
    ball(0.03, 10, { color: r.ventre }).scale(1.2, 0.8, 0.8).translate(0, -0.02, 0.05),
    ball(0.011, 8, { color: r.yeux }).translate(-0.024, 0.008, 0.055),
    ball(0.011, 8, { color: r.yeux }).translate(0.024, 0.008, 0.055),
    ball(0.008, 8, { color: '#c0604c' }).translate(0, -0.012, 0.068),
  ];
  for (const s of [-1, 1]) t.push(prep(new ConeGeometry(0.026, 0.05, 6), { color: r.poil }).rotateZ(-s * 0.3).translate(s * 0.04, 0.062, 0));
  tete.add(new Mesh(merge(t), m));
  // instruments
  const ig: BufferGeometry[] = [];
  if (i === 0) {
    for (let k = 0; k < 6; k++) ig.push(block(0.02, 0.07, 0.06, { b: 0.006, color: k % 2 ? '#b8283a' : '#fff0de' }).translate(-0.05 + k * 0.02, 0.09, 0.08));
    ig.push(block(0.03, 0.08, 0.07, { b: 0.008, color: '#2c8c9c' }).translate(-0.08, 0.09, 0.08), block(0.03, 0.08, 0.07, { b: 0.008, color: '#2c8c9c' }).translate(0.08, 0.09, 0.08));
  } else if (i === 1) {
    ig.push(prep(new CylinderGeometry(0.07, 0.07, 0.03, 20), { color: '#e0932f' }).rotateX(Math.PI / 2 - 0.4).translate(0, 0.1, 0.08));
    ig.push(prep(new CylinderGeometry(0.064, 0.064, 0.032, 20), { color: '#fff0de' }).rotateX(Math.PI / 2 - 0.4).translate(0, 0.1, 0.082));
  } else {
    for (let k = 0; k < 3; k++) ig.push(lathe([[0.001, 0], [0.02, 0.004], [0.024, 0.03], [0.012, 0.04], [0.001, 0.042]], 10, { color: '#f2b04e' }).translate(-0.03 + k * 0.03, 0.12 - k * 0.015, 0.08));
    ig.push(block(0.1, 0.012, 0.012, { b: 0.004, color: '#7a4a4c' }).translate(0, 0.165, 0.08));
  }
  instr.add(new Mesh(merge(ig), i === 2 ? mLaiton : m));
  g.traverse((o: Object3D) => { if ((o as Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { g, corps, tete, instr };
}

/** Points du couvercle au-dessus de la face du 23, dans le repère de la boîte (yaw). */
export const PERCHOIRS = [[1.0, -1.08], [-0.55, -1.1], [-1.0, -1.06]] as const;

export function construireChats(m: Material, mLaiton: Material) {
  return [0, 1, 2].map((i) => chat(i, m, mLaiton));
}
/** Position d'un perchoir, convertie dans le repère d'un objet (la face). */
export function perchoir(i: number, yaw: Object3D, vers: Object3D): Vector3 {
  const [x, z] = PERCHOIRS[i]!;
  const p = new Vector3(x, lidTop(x, z) - 0.03, z);
  return vers.worldToLocal(yaw.localToWorld(p));
}
