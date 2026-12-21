import {
  CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CurvePath, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, LineCurve3,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, QuadraticBezierCurve3, Shape, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  TorusGeometry, TubeGeometry, Vector2, Vector3, BufferGeometry, type Material, type Object3D,
} from 'three';
import { glowSprite } from '@/monde/fx';
import { at, ball, block, extrude, gearShape, lathe, merge, prep, rivet, tint } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { geometriePiece } from '@/monde/pieces';
import { paint, hex, mix } from '@/monde/brush';
import { VOLANTS } from './regles';

// ── cotes, dans le repère de la face (centre du panneau, +z sort de la face)
/** Une graduation. */
export const G = 0.06;
/** Fond des ballons : niveau 0. */
export const Y0 = -0.04;
/** Rayon intérieur, le même pour les quatre ballons et la tasse. */
export const R = 0.074;
export const ZB = 0.17;
/** Abscisses des ballons A, B, C, D et de la tasse T. */
export const XB = [-0.56, -0.28, 0.28, 0.56, 0] as const;
/** Abscisses des six volants, de gauche à droite. */
export const XV = [-0.675, -0.405, -0.135, 0.135, 0.405, 0.675] as const;
export const YV = -0.755;
export const ZV = 0.15;
/** Échelle des volants (unités de pieces.ts). */
export const SV = 0.0048;
export const HAUT_VERRE = 0.47;
/** Hauteur du cœur d’Iris au-dessus du café. */
export const COEUR = 0.024;
export const PANNEAU = { y: -0.31, z: 0.215, l: 1.62, h: 0.28 };
export const XBRAISES = [-0.42, -0.14, 0.14, 0.42] as const;
export const NICHE = new Vector3(-0.79, 0.246, 0.075);
export const ECHELLE_NICHE = 0.0031;
export const XCHAINE = 0.795;
export const niveauY = (n: number) => Y0 + n * G;

const COULEUR_TUYAU = ['#e07a3a', '#2fa0b0', '', '#d23a4c', '#ffc152', '#9a72d6'];
const ENCRE = P.encre;

// ── icônes peintes : trait encre, aplats de la palette (viewBox 48)
type Trace = [string, string | null];
const ICONES: Record<string, Trace[]> = {
  A: [['M24 9c3 0 4 3 4 5 0 3 6 6 8 12 3 9-3 16-12 16S9 35 12 26c2-6 8-9 8-12 0-2 1-5 4-5z', '#d5d45e'], ['M24 9c0-3 1-5 4-6', null], ['M27 7c3-4 8-3 9 0-3 3-7 3-9 0z', '#5f9a4a']],
  B: [['M24 17c9 0 14 7 13 14-1 7-7 11-13 11s-12-4-13-11c-1-7 4-14 13-14z', '#b8743f'], ['M9 20c2-8 8-12 15-12s13 4 15 12c-4-2-9-3-15-3S13 18 9 20z', '#7d9a3e'], ['M24 8V4', null]],
  C: [['M24 8c-8 0-12 6-12 14v7l-5 7h34l-5-7v-7c0-8-4-14-12-14z', '#f0a640'], ['M20 36a4 4 0 0 0 8 0', '#7a4a3a'], ['M24 8V5', null]],
  D: [['M24 4c3 8 13 12 13 24 0 8-6 15-13 15s-13-7-13-15c0-6 4-9 6-15 1 4 3 7 6 7-1-5 0-11 1-16z', '#ff8a3a'], ['M24 23c2 4 7 6 7 11 0 4-3 7-7 7s-7-3-7-7c0-4 5-6 7-11z', '#ffc152']],
  T: [['M33 21h4a6 6 0 0 1 0 12h-5', null], ['M8 18h26l-3 21H12z', '#fff0de'], ['M8 18h26l-1 5H9z', '#7d4630'], ['M17 12c-3-3 3-4 0-8M25 12c-3-3 3-4 0-8', null]],
};
function dessinerIcone(g: CanvasRenderingContext2D, k: string, x: number, y: number, taille: number) {
  g.save();
  g.translate(x - taille / 2, y - taille / 2);
  g.scale(taille / 48, taille / 48);
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 3.2;
  g.strokeStyle = ENCRE;
  for (const [d, f] of ICONES[k]!) {
    const p = new Path2D(d);
    if (f) { g.fillStyle = f; g.fill(p); }
    g.stroke(p);
  }
  g.restore();
}
const texture = (c: HTMLCanvasElement) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };

function medaillon(k: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fond = g.createRadialGradient(54, 48, 6, 64, 64, 64);
  fond.addColorStop(0, '#fff6e6');
  fond.addColorStop(1, '#e9cfa2');
  g.fillStyle = fond;
  g.fillRect(0, 0, 128, 128);
  dessinerIcone(g, k, 64, 66, 96);
  return texture(c);
}

/** Règle de laiton gravée de 0 à 8, demi-graduations comprises. */
function regleTexture(h: number, cloches = false): CanvasTexture {
  const W = 64, H = 768, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#b3632a'); grad.addColorStop(0.35, '#f0b04c'); grad.addColorStop(0.7, '#e0932f'); grad.addColorStop(1, '#a85a28');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const py = (n: number) => H - ((niveauY(n) - (Y0 - 0.02)) / h) * H;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let k = 0; k <= 16; k++) {
    const n = k / 2, y = py(n), entier = k % 2 === 0;
    const l = entier ? 30 : 16;
    g.fillStyle = '#ffd98a';
    g.fillRect(W - l, y + 2, l, entier ? 4 : 3);
    g.fillStyle = '#4a2030';
    g.fillRect(W - l, y - 1, l, entier ? 4 : 3);
    if (entier) {
      g.font = '700 30px Skranji, serif';
      g.fillStyle = '#ffd98a';
      g.fillText(String(n), W - 33, y + 3);
      g.fillStyle = '#4a2030';
      g.fillText(String(n), W - 34, y + 1);
    }
  }
  if (cloches) for (const n of [4, 5]) {
    const y = py(n);
    g.fillStyle = n === 4 ? '#2fa0b0' : '#d23a4c';
    g.strokeStyle = '#4a2030'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(14, y - 14); g.quadraticCurveTo(4, y - 14, 4, y + 2); g.lineTo(0, y + 8); g.lineTo(28, y + 8); g.lineTo(24, y + 2); g.quadraticCurveTo(24, y - 14, 14, y - 14); g.fill(); g.stroke();
  }
  return texture(c);
}

/** Dos du panneau : fond bleu nuit peint, icônes des ballons en haut, numéros des volants en bas. */
function dosTexture(): CanvasTexture {
  const W = 1024, H = Math.round((W * PANNEAU.h) / PANNEAU.l);
  const c = paint(W, H, '#173c4a', [{ n: 160, len: [60, 140], w: [10, 24], bristles: 5, dir: () => 0.04, jitter: 0.2, vary: 8, color: (_x: number, y: number, r: number) => mix(hex('#123241'), hex('#21566a'), r * 0.6 + (y / H) * 0.3) }], 22, false) as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  const px = (x: number) => (x / PANNEAU.l + 0.5) * W;
  g.strokeStyle = '#e0932f';
  g.lineWidth = 5;
  g.strokeRect(10, 8, W - 20, H - 16);
  ['A', 'B', 'C', 'D', 'T'].forEach((k, i) => {
    g.fillStyle = '#fff0de';
    g.beginPath(); g.arc(px(XB[i]!), 24, 18, 0, 7); g.fill();
    g.lineWidth = 4; g.strokeStyle = ENCRE; g.stroke();
    dessinerIcone(g, k, px(XB[i]!), 25, 31);
  });
  g.font = '700 24px Skranji, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  XV.forEach((x, i) => {
    g.fillStyle = '#e0932f';
    g.beginPath(); g.arc(px(x), H - 20, 15, 0, 7); g.fill();
    g.lineWidth = 4; g.strokeStyle = ENCRE; g.stroke();
    g.fillStyle = ENCRE;
    g.fillText(String(i + 1), px(x), H - 18);
  });
  return texture(c);
}

function plaqueNom(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e0932f';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#8a4a2a'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 58);
  g.font = 'italic 600 40px Grenze, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffd98a'; g.fillText('Iris', 129, 36);
  g.fillStyle = '#4a2030'; g.fillText('Iris', 128, 34);
  return texture(c);
}

function numeroTexture(n: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f3f92'; g.fillRect(0, 0, 64, 64);
  g.font = '700 40px Skranji, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#0d1a40'; g.fillText(String(n), 33, 37);
  g.fillStyle = '#fff0de'; g.fillText(String(n), 32, 35);
  return texture(c);
}

function flecheTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8a447'; g.fillRect(0, 0, 256, 96);
  g.lineCap = g.lineJoin = 'round';
  for (const [col, dy] of [['#ffd98a', 2], ['#4a2030', 0]] as const) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 9;
    g.beginPath(); g.arc(128, 48 + dy, 30, Math.PI * 1.15, Math.PI * 1.95); g.stroke();
    g.beginPath(); g.arc(128, 48 + dy, 30, Math.PI * 0.15, Math.PI * 0.95); g.stroke();
    for (const [x, y, a] of [[155, 38, 0.5], [101, 58, Math.PI + 0.5]] as const) {
      g.save(); g.translate(x, y + dy); g.rotate(a);
      g.beginPath(); g.moveTo(-12, -4); g.lineTo(10, 6); g.lineTo(-4, 16); g.closePath(); g.fill();
      g.restore();
    }
    g.fillRect(28, 44 + dy, 40, 8);
    g.fillRect(188, 44 + dy, 40, 8);
  }
  return texture(c);
}

function puffTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283, r = 20 + (i % 3) * 5, x = 64 + Math.cos(a) * 18, y = 64 + Math.sin(a) * 16;
    const d = g.createRadialGradient(x, y, 2, x, y, r + 14);
    d.addColorStop(0, 'rgba(255,250,244,.7)'); d.addColorStop(0.5, 'rgba(236,232,255,.35)'); d.addColorStop(1, 'rgba(220,220,255,0)');
    g.fillStyle = d;
    g.beginPath(); g.arc(x, y, r + 14, 0, 7); g.fill();
  }
  return texture(c);
}

// ── matériaux spéciaux
/** Verre peint : bord lumineux, reflets en coups de pinceau, graduations gravées côté gauche. */
function matVerre(graduations: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uY0: { value: Y0 }, uG: { value: G }, uGrad: { value: graduations ? 1 : 0 }, uLum: { value: 0 } },
    vertexShader: 'varying vec3 vN,vV,vP;void main(){vP=position;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*mv;}',
    fragmentShader: `varying vec3 vN,vV,vP;uniform float uY0,uG,uGrad,uLum;
      void main(){
        vec3 n=normalize(vN),v=normalize(vV);float f=pow(1.-abs(dot(n,v)),2.2);
        float a=atan(vP.x,vP.z);bool av=gl_FrontFacing;
        float s=av?smoothstep(.13,.02,abs(a+.62))*.62+smoothstep(.05,.0,abs(a+.95))*.4+smoothstep(.1,.0,abs(a-.95))*.22:0.;
        s*=smoothstep(uY0-.01,uY0+.05,vP.y)*smoothstep(.56,.48,vP.y);
        float g=(vP.y-uY0)/uG,k=floor(g+.5),d=abs(g-k)*uG,h=floor(g*2.+.5),dh=abs(g*2.-h)*uG*.5;
        float tick=0.;
        if(av&&uGrad>.5&&k>=0.&&k<=8.&&a<-.12&&a>-.78)tick=1.-smoothstep(.0016,.0032,d);
        if(av&&uGrad>.5&&h>=0.&&h<=16.&&mod(h,2.)>.5&&a<-.12&&a>-.42)tick=max(tick,1.-smoothstep(.0012,.0026,dh));
        vec3 c=mix(vec3(.78,.93,1.),vec3(1.,.98,.92),clamp(s+tick,0.,1.));
        float al=(av?.07:.04)+f*(av?.55:.3)+s+tick*.85+uLum*.25;
        gl_FragColor=vec4(c*(1.+uLum),clamp(al,0.,1.));
      }`,
  });
}

export interface UniformsLiquide { uNiv: { value: number }; uTilt: { value: Vector2 }; uT: { value: number } }
function matLiquide(u: UniformsLiquide): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#3c180c', roughness: 0.2, metalness: 0, envMapIntensity: 1.2, emissive: new Color('#8a3210'), emissiveIntensity: 0.36 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uNiv,uT;uniform vec2 uTilt;varying float vCap,vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCap=step(.5,normal.y);vH=position.y;
      if(position.y>.5){transformed.y=max(.0008,uNiv+dot(uTilt,position.xz)+sin(uT*2.3+position.x*70.+position.z*50.)*.0016);}`);
    s.fragmentShader = 'varying float vCap,vH;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb*=mix(.7,1.25,vH);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.38,.17),vCap*.9);`);
  };
  return m;
}

const invisible = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
/** Cible de toucher, invisible mais assez grande pour un doigt. */
function cible(g: BufferGeometry, tag: string, parent: Object3D): Mesh {
  const o = new Mesh(g, invisible);
  o.userData.tag = tag;
  parent.add(o);
  return o;
}
function maille(g: BufferGeometry, m: Material, parent: Object3D, tag?: string, ombre = true): Mesh {
  const o = new Mesh(g, m);
  o.castShadow = ombre;
  o.receiveShadow = true;
  if (tag) o.userData.tag = tag;
  parent.add(o);
  return o;
}

/** Tuyau à coudes arrondis suivant une ligne brisée (x, y) à profondeur z. */
function tuyau(pts: [number, number][], z: number, r: number, couleur: string, coude = 0.018): BufferGeometry {
  const chemin = new CurvePath<Vector3>();
  const V = (p: [number, number]) => new Vector3(p[0], p[1], z);
  let depart = V(pts[0]!);
  for (let i = 1; i < pts.length; i++) {
    const a = V(pts[i - 1]!), b = V(pts[i]!), fin = i === pts.length - 1;
    if (fin) { chemin.add(new LineCurve3(depart, b)); break; }
    const c = V(pts[i + 1]!);
    const ab = b.clone().sub(a), bc = c.clone().sub(b);
    const k1 = Math.min(coude, ab.length() / 2), k2 = Math.min(coude, bc.length() / 2);
    const p1 = b.clone().addScaledVector(ab.normalize(), -k1), p2 = b.clone().addScaledVector(bc.normalize(), k2);
    if (depart.distanceTo(p1) > 1e-4) chemin.add(new LineCurve3(depart, p1));
    chemin.add(new QuadraticBezierCurve3(p1, b, p2));
    depart = p2;
  }
  return prep(new TubeGeometry(chemin, Math.max(24, pts.length * 14), r, 8, false), { color: couleur, er: 0.02 });
}

export interface Ballon {
  g: Group; x: number; niv: number; liquide: Mesh; u: UniformsLiquide; verre: Mesh; verreMat: ShaderMaterial;
  tilt: Vector2; vt: Vector2; sortie: Vector3;
}
export interface Volant { g: Group; corps: Mesh; croix: Mesh; cible: Mesh; angle: number }
export interface Braise { g: Group; charbon: Mesh; mat: MeshStandardMaterial; lueur: Mesh<PlaneGeometry, ShaderMaterial>; flamme: Mesh; allume: number }
export interface Clochette { g: Group; cloche: Group; perle: Mesh; fil: Mesh; repos: number; x: number; mat: MeshStandardMaterial; lueur: Mesh<PlaneGeometry, ShaderMaterial>; acquise: number }

export function construireMachine(racine: Group) {
  const mBrass = mat({ kind: 'brass' });
  const mGouache = mat({ kind: 'gouache' });
  const mPorc = mat({ kind: 'gouache', rough: 0.32, ss: 0.9, facet: 0.08 });
  const mPlanche = mat({ kind: 'wood', paint: '#1d4b58', paint2: '#27606c', chips: 0.32 });
  const mRouge = mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: 0.45 });
  const tag = (n: string) => `ep:22:${n}`;

  // ── planche du laboratoire, cadre de laiton
  const fond: BufferGeometry[] = [at(block(1.8, 0.86, 0.035, { b: 0.03, color: '#fff', wob: 0.006 }), 0, 0.255, 0.03)];
  maille(merge(fond), mPlanche, racine, tag('planche'));
  const cadre: BufferGeometry[] = [];
  for (const [x, y, w, h] of [[0, 0.68, 1.82, 0.035], [0, -0.17, 1.82, 0.035], [-0.9, 0.255, 0.035, 0.88], [0.9, 0.255, 0.035, 0.88]] as const) cadre.push(at(block(w, h, 0.03, { b: 0.012, color: P.laiton }), x, y, 0.05));
  for (const x of [-0.9, 0.9]) for (const y of [-0.17, 0.68]) cadre.push(at(rivet(0.022, { color: '#f7c266' }), x, y, 0.066));
  // collecteur du bas : les volants y sont vissés
  cadre.push(prep(new CylinderGeometry(0.02, 0.02, 1.6, 12).rotateZ(Math.PI / 2).translate(0, YV + 0.008, ZV), { color: '#c9772b' }));
  for (const x of [-0.82, 0.82]) cadre.push(at(lathe([[0.03, 0], [0.034, 0.01], [0.03, 0.03], [0.026, 0.035], [0, 0.035]], 14, { color: P.laiton }).rotateZ(x < 0 ? Math.PI / 2 : -Math.PI / 2), x, YV + 0.008, ZV));
  XV.forEach((x) => cadre.push(prep(new CylinderGeometry(0.014, 0.017, 0.03, 10).translate(x, YV + 0.02, ZV), { color: '#a85a28' })));
  for (const s of [-1, 1]) cadre.push(at(block(0.03, 0.06, 0.2, { b: 0.01, color: P.laiton }), s * (PANNEAU.l / 2 + 0.035), PANNEAU.y, PANNEAU.z / 2 + 0.01));
  // rampe des braises
  cadre.push(prep(new CylinderGeometry(0.012, 0.012, 1.24, 10).rotateZ(Math.PI / 2).translate(0, -0.135, ZB), { color: '#8a4a2a' }));
  maille(merge(cadre), mBrass, racine, tag('planche'));

  // ── ballons et tasse
  const mRegle = new MeshStandardMaterial({ map: regleTexture(0.52), roughness: 0.4, metalness: 0.35, envMapIntensity: 1.4 });
  const mRegleT = new MeshStandardMaterial({ map: regleTexture(0.52, true), roughness: 0.4, metalness: 0.35, envMapIntensity: 1.4 });
  const ballons: Ballon[] = [];
  const metal: BufferGeometry[] = [], porcelaine: BufferGeometry[] = [];
  ['A', 'B', 'C', 'D', 'T'].forEach((k, i) => {
    const x = XB[i]!, tasse = k === 'T', g = new Group();
    g.position.set(x, 0, ZB);
    g.name = `j22:ballon:${k}`;
    racine.add(g);
    // verre
    const profil = tasse
      ? [[R + 0.006, Y0 - 0.006], [R + 0.006, HAUT_VERRE - 0.01], [R + 0.012, HAUT_VERRE]]
      : [[R + 0.006, Y0 - 0.006], [R + 0.006, HAUT_VERRE - 0.01], [R * 0.86, HAUT_VERRE + 0.035], [R * 0.42, HAUT_VERRE + 0.058], [0.022, HAUT_VERRE + 0.066], [0.022, HAUT_VERRE + 0.095]];
    const vm = matVerre(true);
    const verre = new Mesh(new LatheGeometry(profil.map(([a, b]) => new Vector2(a, b)), 36), vm);
    verre.renderOrder = 3;
    if (!tasse) verre.userData.tag = tag(`ballon:${i}`);
    g.add(verre);
    // café : cylindre unité dont le dessus suit le niveau
    const u: UniformsLiquide = { uNiv: { value: 0 }, uTilt: { value: new Vector2() }, uT: { value: 0 } };
    const liquide = new Mesh(new CylinderGeometry(R * 0.985, R * 0.985, 1, 32, 1).translate(0, 0.5, 0), matLiquide(u));
    liquide.position.y = Y0;
    liquide.castShadow = false;
    g.add(liquide);
    // règle gravée, à gauche du verre
    const rg = new Mesh(new PlaneGeometry(0.036, 0.52), tasse ? mRegleT : mRegle);
    rg.position.set(-R - 0.032, Y0 - 0.02 + 0.26, -0.03);
    rg.receiveShadow = true;
    g.add(rg);
    metal.push(at(block(0.044, 0.53, 0.012, { b: 0.005, color: '#a85a28' }), x - R - 0.032, Y0 - 0.02 + 0.26, ZB - 0.038));
    if (tasse) {
      // soucoupe, anse, lèvre
      porcelaine.push(at(lathe([[0.105, -0.01], [0.108, -0.003], [0.095, 0.006], [0.08, 0.004], [0, 0.004]], 32, { color: '#d8c4ae' }), x, Y0 - 0.034, ZB));
      porcelaine.push(at(lathe([[0.05, -0.012], [0.052, 0], [0, 0]], 20, { color: '#2c8c9c' }), x, Y0 - 0.044, ZB));
      porcelaine.push(prep(new TorusGeometry(R + 0.011, 0.007, 8, 40).rotateX(Math.PI / 2).translate(x, HAUT_VERRE, ZB), { color: '#d8c4ae' }));
      porcelaine.push(prep(new TorusGeometry(0.04, 0.01, 10, 20, Math.PI * 1.2).rotateZ(-Math.PI * 0.6).translate(x + R + 0.018, 0.2, ZB), { color: '#d8c4ae' }));
      porcelaine.push(prep(new TorusGeometry(R + 0.009, 0.004, 6, 40).rotateX(Math.PI / 2).translate(x, Y0 + 0.002, ZB), { color: '#2c8c9c' }));
    } else {
      metal.push(at(lathe([[0.088, 0], [0.091, 0.012], [0.082, 0.024], [0.08, 0.05], [0.088, 0.056], [0.082, 0.062], [0, 0.062]], 32, { color: P.laiton, er: 0.03 }), x, Y0 - 0.064, ZB));
      metal.push(at(lathe([[0.03, 0], [0.032, 0.012], [0.026, 0.02], [0.028, 0.03], [0.012, 0.036], [0, 0.036]], 16, { color: '#f0b04c' }), x, HAUT_VERRE + 0.082, ZB));
    }
    // médaillon de l'icône
    const my = tasse ? 0.66 : 0.632, mr = tasse ? 0.03 : 0.042;
    metal.push(prep(new TorusGeometry(mr, 0.007, 8, 28).translate(x, my, ZB), { color: '#f0b04c' }));
    const md = new Mesh(new CircleGeometry(mr - 0.002, 28), new MeshStandardMaterial({ map: medaillon(k), roughness: 0.38, envMapIntensity: 0.6 }));
    md.position.set(x, my, ZB + 0.002);
    md.userData.tag = tag(`ballon:${i}`);
    racine.add(md);
    
    if (!tasse) cible(new PlaneGeometry(0.2, 0.56), tag(`ballon:${i}`), g).position.set(0, 0.2, R + 0.03);
    ballons.push({ g, x, niv: 0, liquide, u, verre, verreMat: vm, tilt: new Vector2(), vt: new Vector2(), sortie: new Vector3(x, tasse ? HAUT_VERRE + 0.02 : HAUT_VERRE + 0.12, ZB) });
  });

  // ── potence des clochettes, au-dessus de la tasse
  const potence = tuyau([[-0.11, 0.38], [-0.11, 0.632], [0.11, 0.632], [0.11, 0.38]], 0.06, 0.008, P.laiton, 0.03);
  metal.push(potence);
  for (const x of [-0.11, 0.11]) metal.push(prep(new CylinderGeometry(0.007, 0.007, ZB - 0.06, 8).rotateX(Math.PI / 2).translate(x, 0.632, (ZB + 0.06) / 2), { color: P.laiton }));
  metal.push(prep(new CylinderGeometry(0.006, 0.006, 0.22, 8).rotateZ(Math.PI / 2).translate(0, 0.632, ZB), { color: '#f0b04c' }));
  maille(merge(metal), mBrass, racine, tag('planche'));
  maille(merge(porcelaine), mPorc, racine, tag('ballon:4'));

  const clochettes: Clochette[] = [4, 5].map((n, i) => {
    const x = i ? 0.024 : -0.024, g = new Group();
    g.position.set(x, 0.626, ZB);
    racine.add(g);
    const cloche = new Group();
    g.add(cloche);
    const m = mat({ kind: 'brass', emissive: P.flamme, emi: 0 });
    const r = 0.022;
    maille(merge([
      lathe([[r * 1.12, -r * 1.2], [r * 1.16, -r * 1.1], [r * 0.98, -r * 0.85], [r * 0.72, -r * 0.3], [r * 0.62, r * 0.25], [r * 0.4, r * 0.6], [0.001, r * 0.7]], 20, { er: r * 0.25, color: i ? '#f0b04c' : P.laiton }).translate(0, -r * 0.7, 0),
      ball(r * 0.26, 10, { color: '#7a4a3a' }).translate(0, -r * 1.9, 0),
    ]), m, cloche, tag(`clochette:${n}`));
    const repos = niveauY(n) + COEUR + 0.004;
    const fil = maille(prep(new CylinderGeometry(0.0016, 0.0016, 1, 5).translate(0, -0.5, 0), { color: '#fff0de' }), mGouache, racine, undefined, false);
    fil.position.set(x, 0.6, ZB);
    const perle = maille(ball(0.0085, 10, { color: i ? '#d23a4c' : '#2fa0b0' }), mGouache, racine, tag(`clochette:${n}`));
    perle.position.set(x, repos, ZB);
    const lueur = glowSprite('#ffc152', 0.16, 0);
    lueur.position.set(0, -0.02, 0.01);
    g.add(lueur);
    cible(new SphereGeometry(0.04, 8, 6), tag(`clochette:${n}`), g).position.y = -0.02;
    return { g, cloche, perle, fil, repos, x, mat: m, lueur, acquise: 0 };
  });

  // ── Iris, fleur de porcelaine sur son flotteur
  const iris = new Group();
  iris.name = 'j22:iris';
  iris.position.set(0, Y0, ZB);
  racine.add(iris);
  const fleur = new Group();
  iris.add(fleur);
  maille(merge([
    lathe([[0.056, 0.0], [0.06, 0.004], [0.057, 0.009], [0.03, 0.012], [0, 0.012]], 28, { color: '#a6dcc8' }),
    prep(new TorusGeometry(0.058, 0.0035, 6, 32).rotateX(Math.PI / 2).translate(0, 0.006, 0), { color: '#f0b04c' }),
  ]), mPorc, iris, tag('iris'));
  const nom = new Mesh(new PlaneGeometry(0.05, 0.0125), new MeshStandardMaterial({ map: plaqueNom(), roughness: 0.4, metalness: 0.3 }));
  nom.position.set(0, 0.006, 0.0605);
  nom.rotation.x = -0.2;
  iris.add(nom);
  const petaleG = prep(new SphereGeometry(1, 14, 10).translate(0, 1, 0).scale(0.02, 0.03, 0.006), { color: '#fff' });
  tint(petaleG, (v, _n, c) => c.set('#fbeee6').lerp(new Color('#ec7f93'), Math.min(1, Math.max(0, (v.y - 0.018) / 0.04) ** 1.2)));
  const petales: Group[] = [];
  for (let i = 0; i < 8; i++) {
    const pivot = new Group();
    pivot.rotation.y = (i / 8) * Math.PI * 2 + (i % 2) * 0.12;
    pivot.position.y = 0.012 + (i % 2) * 0.002;
    fleur.add(pivot);
    const p = new Group();
    p.position.z = 0.008;
    pivot.add(p);
    maille(petaleG, mPorc, p, tag('iris'));
    p.rotation.x = -0.12;
    petales.push(p);
  }
  maille(merge([ball(0.011, 12, { color: '#ffc152' }).translate(0, 0.022, 0), ball(0.006, 8, { color: '#e0932f' }).translate(0, 0.031, 0)]), mat({ kind: 'gouache', emissive: '#ff9a3a', emi: 0.25 }), fleur, tag('iris'));
  cible(new SphereGeometry(0.06, 8, 6), tag('iris'), iris).position.y = 0.02;
  const tige = maille(prep(new CylinderGeometry(0.0035, 0.005, 1, 6).translate(0, 0.5, 0), { color: '#6fae8a' }), mPorc, iris, tag('iris'));
  tige.position.y = 0.01;
  tige.scale.y = 0.0001;
  tige.visible = false;

  // ── braises, entre les pieds des ballons
  const flammeG = new LatheGeometry([[0, 0], [0.012, 0.006], [0.014, 0.016], [0.009, 0.03], [0.003, 0.042], [0, 0.046]].map(([a, b]) => new Vector2(a, b)), 12);
  const braises: Braise[] = XBRAISES.map((x, i) => {
    const g = new Group();
    g.position.set(x, -0.118, ZB);
    racine.add(g);
    maille(lathe([[0.034, -0.024], [0.04, -0.017], [0.039, 0.004], [0.034, 0.007], [0.031, -0.012], [0, -0.015]], 18, { color: '#3a2638' }), mGouache, g, tag(`braise:${i}`));
    const ico = new IcosahedronGeometry(1, 2);
    const pos = ico.attributes.position!;
    for (let k = 0; k < pos.count; k++) {
      const v = new Vector3().fromBufferAttribute(pos, k);
      v.multiplyScalar(1 + 0.18 * Math.sin(v.x * 5 + i) * Math.sin(v.y * 4) + 0.1 * Math.sin(v.z * 7));
      pos.setXYZ(k, v.x * 0.03, v.y * 0.02, v.z * 0.026);
    }
    const geo = prep(ico, { color: '#4a2a30', edge: false });
    tint(geo, (v, _n, c) => c.set('#3a2028').lerp(new Color('#ff8a3a'), Math.max(0, Math.sin(v.x * 300 + v.z * 260) * 0.5 + 0.5 - v.y * 30) * 0.8));
    const m = mat({ kind: 'gouache', emissive: '#ff6a1a', emi: 1.4 });
    const charbon = maille(geo, m, g, tag(`braise:${i}`));
    charbon.position.y = 0.006;
    const lueur = glowSprite('#ff8a2a', 0.3, 0.7);
    lueur.position.set(0, 0.02, 0.03);
    g.add(lueur);
    const flamme = new Mesh(flammeG, new MeshBasicMaterial({ color: new Color('#ffb040').multiplyScalar(2.2), transparent: true, opacity: 0.9, depthWrite: false }));
    flamme.position.y = 0.012;
    flamme.renderOrder = 4;
    g.add(flamme);
    cible(new SphereGeometry(0.05, 8, 6), tag(`braise:${i}`), g);
    return { g, charbon, mat: m, lueur, flamme, allume: 1 };
  });

  // ── six volants identiques ; le troisième est la pièce en trop
  // La sculpture de la pièce (≈ 80 ms) est faite juste après le montage : voir `completer`.
  const formeVolant = new BufferGeometry();
  const r = 22 * SV, cy = 34 * SV;
  const croixG = merge([
    prep(new TorusGeometry(r * 0.86, r * 0.12, 8, 30), { color: '#f0b04c' }),
    ...[0, 1, 2, 3, 4].map((k) => prep(new CylinderGeometry(r * 0.065, r * 0.065, r * 0.86, 6).translate(0, r * 0.43, 0).rotateZ((k / 5) * Math.PI * 2), { color: '#e0932f' })),
    rivet(r * 0.24, { color: '#ffcf7a' }),
    ball(r * 0.14, 10, { color: P.airelle }).translate(0, r * 0.86, r * 0.1),
  ]);
  const volants: Volant[] = XV.map((x, i) => {
    const g = new Group();
    g.position.set(x, YV + 0.01, ZV);
    g.name = `j22:volant:${i + 1}`;
    racine.add(g);
    const corps = maille(formeVolant, mBrass, g, tag(`volant:${i}`));
    corps.scale.setScalar(SV);
    corps.name = i === 2 ? 'piece:volant' : `j22:corps:${i + 1}`;
    const croix = maille(croixG, mBrass, g, tag(`volant:${i}`));
    croix.position.set(0, cy, 20 * SV + 0.006);
    const c = cible(new CircleGeometry(0.122, 20), tag(`volant:${i}`), g);
    c.position.set(0, cy - 0.01, 20 * SV + 0.02);
    return { g, corps, croix, cible: c, angle: 0 };
  });

  // ── le panneau qui se retourne : laque rouge devant, tuyaux derrière
  const pivot = new Group();
  pivot.position.set(0, PANNEAU.y, PANNEAU.z);
  pivot.name = 'j22:panneau';
  racine.add(pivot);
  const { l, h } = PANNEAU;
  maille(at(block(l, h, 0.022, { b: 0.012, color: '#fff', grain: 'x', wob: 0.002 }), 0, 0, 0.011), mRouge, pivot, tag('panneau'));
  const dos = new Mesh(new PlaneGeometry(l - 0.02, h - 0.02), new MeshStandardMaterial({ map: dosTexture(), roughness: 0.7 }));
  dos.rotation.x = Math.PI;
  dos.position.z = -0.012;
  dos.receiveShadow = true;
  dos.userData.tag = tag('panneau');
  pivot.add(dos);
  const laiton: BufferGeometry[] = [];
  for (const s of [-1, 1]) laiton.push(at(block(l + 0.02, 0.018, 0.034, { b: 0.007, color: P.laiton }), 0, s * (h / 2), 0.005));
  for (const s of [-1, 1]) laiton.push(at(block(0.018, h + 0.02, 0.034, { b: 0.007, color: P.laiton }), s * (l / 2), 0, 0.005));
  for (const s of [-1, 1]) laiton.push(prep(new CylinderGeometry(0.016, 0.016, 0.03, 12).rotateZ(Math.PI / 2).translate(s * (l / 2 + 0.02), 0, 0), { color: '#f0b04c' }));
  XV.forEach((x) => laiton.push(prep(new TorusGeometry(0.026, 0.005, 6, 24).translate(x, -0.085, 0.024), { color: '#f0b04c' })));
  // poignées : en bas du devant, et en haut du dos (qui devient le bas une fois retourné)
  laiton.push(prep(new TorusGeometry(0.03, 0.007, 8, 16, Math.PI).rotateZ(Math.PI).translate(0.64, -h / 2 - 0.004, 0.026), { color: '#f0b04c' }));
  laiton.push(prep(new TorusGeometry(0.03, 0.007, 8, 16, Math.PI).translate(0.64, h / 2 + 0.004, -0.02), { color: '#f0b04c' }));
  maille(merge(laiton), mBrass, pivot, tag('panneau'));
  XV.forEach((x, i) => {
    const o = new Mesh(new CircleGeometry(0.025, 24), new MeshStandardMaterial({ map: numeroTexture(i + 1), roughness: 0.4 }));
    o.position.set(x, -0.085, 0.0245);
    o.userData.tag = tag('panneau');
    pivot.add(o);
  });
  const cartouche = new Mesh(new PlaneGeometry(0.26, 0.0975), new MeshStandardMaterial({ map: flecheTexture(), roughness: 0.35, metalness: 0.45, envMapIntensity: 1.5 }));
  cartouche.position.set(0, 0.02, 0.0235);
  cartouche.userData.tag = tag('panneau');
  pivot.add(cartouche);
  // tuyaux du dos, en coordonnées « affichées » (y vers le haut une fois retourné)
  const ARRIVEE: Record<string, number> = { '0:1': -0.255, '0:3': 0.535, '1:0': -0.585, '1:4': -0.025, '3:1': -0.305, '3:2': 0.255, '4:2': 0.305, '4:4': 0.025, '5:0': -0.535, '5:3': 0.585 };
  const COULOIR: Record<number, number> = { 4: 0.054, 1: 0.027, 3: 0, 0: -0.027, 5: -0.055 };
  const tuyaux: Mesh[] = [];
  const HAUT = 0.072, BAS = -0.083, RT = 0.0075;
  VOLANTS.forEach((lien, v) => {
    if (!lien) return;
    const y = COULOIR[v]!, xw = XV[v]!, c = COULEUR_TUYAU[v]!;
    const [a, b] = lien.map((ballon) => ARRIVEE[`${v}:${ballon}`]!) as [number, number];
    const geo = merge([
      tuyau([[xw, BAS], [xw, y]], 0, RT, c),
      tuyau([[Math.min(a, b, xw), y], [Math.max(a, b, xw), y]], 0, RT, c),
      tuyau([[a, y], [a, HAUT]], 0, RT, c),
      tuyau([[b, y], [b, HAUT]], 0, RT, c),
      ...[a, b, xw].map((x) => ball(RT * 1.45, 10, { color: c }).translate(x, y, 0)),
    ]);
    // retourne en coordonnées du dos : (x, y, z) affiché → (x, −y, −z)
    geo.rotateX(Math.PI);
    geo.translate(0, 0, -0.022 - v * 0.003);
    const o = maille(geo, mat({ kind: 'gouache', emissive: c, emi: 0, rough: 0.4 }), pivot, tag('panneau'));
    tuyaux[v] = o;
  });
  // bouchon de liège du volant 3
  {
    const x = XV[2]!;
    const g3 = merge([
      tuyau([[x, BAS], [x, -0.04]], 0, RT, '#8a8f9a'),
      prep(new CylinderGeometry(0.014, 0.012, 0.03, 12).translate(x, -0.03, 0), { color: '#c9a26a' }),
      prep(new CylinderGeometry(0.0145, 0.0145, 0.004, 12).translate(x, -0.014, 0), { color: '#a77d4a' }),
    ]);
    g3.rotateX(Math.PI);
    g3.translate(0, 0, -0.03);
    maille(g3, mGouache, pivot, tag('panneau'));
  }
  cible(new PlaneGeometry(l + 0.04, h), tag('panneau'), pivot).position.z = 0.03;
  const cibleDos = cible(new PlaneGeometry(l + 0.04, h), tag('panneau'), pivot);
  cibleDos.position.z = -0.045;
  cibleDos.rotation.x = Math.PI;

  // ── chaîne de remise à zéro
  const chaine = new Group();
  chaine.position.set(XCHAINE, 0.64, 0.09);
  chaine.name = 'j22:chaine';
  racine.add(chaine);
  const support: BufferGeometry[] = [
    prep(new CylinderGeometry(0.035, 0.035, 0.016, 20).rotateX(Math.PI / 2), { color: '#f0b04c' }),
    rivet(0.012, { color: '#ffcf7a' }).translate(0, 0, 0.008),
    at(block(0.03, 0.05, 0.06, { b: 0.008, color: P.laiton }), 0, 0.03, -0.035),
  ];
  maille(merge(support), mBrass, chaine, tag('chaine'));
  const maillons: BufferGeometry[] = [];
  const N = 20, PAS = 0.0255;
  for (let k = 0; k < N; k++) maillons.push(prep(new TorusGeometry(0.0095, 0.0028, 6, 12).scale(0.75, 1.15, 1).rotateY(k % 2 ? Math.PI / 2 : 0).translate(0.032, -0.03 - k * PAS, 0), { color: '#d98a3a' }));
  const brins = new Group();
  chaine.add(brins);
  maille(merge(maillons), mBrass, brins, tag('chaine'));
  const poignee = new Group();
  poignee.position.set(0.032, -0.03 - N * PAS, 0);
  chaine.add(poignee);
  const mPoignee = mat({ kind: 'gouache', rough: 0.3, ss: 0.9, emissive: P.flamme, emi: 0 });
  maille(merge([
    lathe([[0.004, 0], [0.016, -0.01], [0.022, -0.035], [0.026, -0.06], [0.02, -0.08], [0, -0.085]], 18, { color: '#d8c4ae' }),
    prep(new TorusGeometry(0.0235, 0.004, 6, 20).rotateX(Math.PI / 2).translate(0, -0.05, 0), { color: '#2c8c9c' }),
  ]), mPoignee, poignee, tag('chaine'));
  const lueurChaine = glowSprite('#ffc152', 0.22, 0);
  lueurChaine.position.set(0, -0.045, 0.03);
  poignee.add(lueurChaine);
  cible(new PlaneGeometry(0.24, 0.66), tag('chaine'), chaine).position.set(0.05, -0.3, 0.04);

  // ── roues dorées qui tournent quand le café passe
  const engrenages = [-1, 1].map((s, i) => {
    const o = maille(extrude(gearShape(0.036, 11, 0.012, 0.012), 0.012, 0.004, { color: i ? '#f0b04c' : P.laiton }), mBrass, racine, tag('engrenage'));
    o.position.set(s * 0.178, 0.585, 0.055);
    return o;
  });
  const petits = [-1, 1].map((s) => {
    const o = maille(extrude(gearShape(0.02, 8, 0.009, 0.006), 0.01, 0.003, { color: '#ffcf7a' }), mBrass, racine, tag('engrenage'));
    o.position.set(s * 0.236, 0.64, 0.06);
    return o;
  });

  // ── niche de la pièce en trop
  {
    const w = 0.19, hh = 0.27, cx = NICHE.x, base = NICHE.y - 0.02;
    const arche = (a: number, b: number) => {
      const s = new Shape();
      s.moveTo(-a / 2, 0); s.lineTo(a / 2, 0); s.lineTo(a / 2, b - a / 2); s.absarc(0, b - a / 2, a / 2, 0, Math.PI, false); s.lineTo(-a / 2, 0);
      return s;
    };
    const ext = arche(w, hh), int = arche(w - 0.03, hh - 0.02);
    const trou = new Shape(int.getPoints(24).map((p) => new Vector2(p.x, p.y + 0.004)));
    ext.holes.push(trou);
    maille(extrude(ext, 0.03, 0.006, { color: P.laiton }).translate(cx, base, 0.05), mBrass, racine, tag('niche'));
    maille(extrude(int, 0.006, 0.002, { color: '#2a1a3c' }).translate(cx, base + 0.004, 0.05), mGouache, racine, tag('niche'));
    maille(at(block(0.14, 0.016, 0.06, { b: 0.006, color: '#7a4a4c' }), cx, NICHE.y - 0.008, NICHE.z), mGouache, racine, tag('niche'));
  }

  // ── mousse en tête de chat (montera au final)
  const mousse = new Group();
  mousse.position.set(0, HAUT_VERRE, ZB);
  mousse.scale.setScalar(0.0001);
  mousse.visible = false;
  racine.add(mousse);
  {
    const creme = '#fff1dc', cafe = '#7d4630';
    const parts: BufferGeometry[] = [ball(0.06, 20, { color: creme }).scale(1.25, 0.95, 0.9).translate(0, 0.06, 0)];
    for (const s of [-1, 1]) {
      parts.push(prep(new SphereGeometry(1, 12, 8).scale(0.026, 0.04, 0.02).translate(s * 0.05, 0.116, -0.005), { color: creme }).rotateZ(0));
      parts.push(prep(new SphereGeometry(1, 10, 6).scale(0.014, 0.024, 0.01).translate(s * 0.05, 0.114, 0.012), { color: '#f2b2a2' }));
    }
    for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; parts.push(ball(0.018 + (k % 3) * 0.004, 10, { color: creme }).translate(Math.cos(a) * 0.074, 0.006, Math.sin(a) * 0.05)); }
    for (const s of [-1, 1]) parts.push(prep(new TorusGeometry(0.011, 0.0028, 6, 12, Math.PI).rotateZ(Math.PI).translate(s * 0.026, 0.076, 0.052), { color: cafe }));
    parts.push(ball(0.007, 8, { color: '#d97a6a' }).translate(0, 0.058, 0.056));
    for (const s of [-1, 1]) parts.push(prep(new TorusGeometry(0.008, 0.0024, 6, 10, Math.PI).translate(s * 0.008, 0.05, 0.055).rotateZ(0), { color: cafe }));
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) parts.push(prep(new CylinderGeometry(0.0013, 0.0013, 0.05, 4).rotateZ(Math.PI / 2 + k * 0.18 * s).translate(s * 0.07, 0.055 + k * 0.008, 0.045), { color: cafe }));
    maille(merge(parts), mat({ kind: 'gouache', ss: 1.4, facet: 0.1, rough: 0.9 }), mousse, tag('iris'));
  }

  // ── vapeur : bouffées peintes, en espace monde (toujours face à la caméra)
  const puff = puffTexture();
  const bouffees = Array.from({ length: 36 }, () => {
    const o = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0, color: '#ffffff' }));
    o.visible = false;
    o.renderOrder = 7;
    return { o, vie: 0, duree: 1, v: new Vector3(), taille: 0.1 };
  });
  // ── bulles dans le café
  const bulleG = new SphereGeometry(1, 8, 6), bulleM = new MeshBasicMaterial({ color: '#ffe8c8', transparent: true, opacity: 0.75, depthWrite: false });
  const bulles = Array.from({ length: 40 }, () => {
    const o = new Mesh(bulleG, bulleM);
    o.visible = false;
    o.renderOrder = 2;
    racine.add(o);
    return { o, ballon: 0, vie: 0, v: 0.1 };
  });

  return {
    completer: () => { const f = geometriePiece('volant'); for (const v of volants) v.corps.geometry = f; },
    ballons, volants, piece: volants[2]!.corps, croix3: volants[2]!.croix, braises, clochettes, iris, fleur, petales, tige, mousse,
    panneau: { pivot, angle: 0, tuyaux }, chaine: { g: chaine, brins, poignee, lueur: lueurChaine, mat: mPoignee, N, PAS },
    engrenages: [...engrenages, ...petits], bouffees, bulles,
  };
}
export type Machine = ReturnType<typeof construireMachine>;

/** La patte de Bella, venue d'en haut pour goûter. Jamais d'ombre. */
export function construirePatte(): Group {
  const g = new Group();
  const blanc = '#fff5e8', brun = '#8d6c52', gris = '#8d8389';
  const parts: BufferGeometry[] = [];
  const jambe = prep(new CylinderGeometry(0.03, 0.034, 0.5, 14, 6).translate(0, 0.25, 0), { color: blanc, edge: false });
  tint(jambe, (v, _n, c) => { if (v.y > 0.14) c.set(brun).lerp(new Color('#2f2230'), Math.sin(v.y * 90) > 0.4 ? 0.6 : 0); });
  parts.push(jambe);
  parts.push(ball(0.04, 16, { color: blanc }).scale(1, 0.8, 1.1));
  for (const [x, z] of [[-0.026, 0.02], [-0.009, 0.033], [0.009, 0.033], [0.026, 0.02]] as const) parts.push(ball(0.014, 10, { color: blanc }).translate(x, -0.018, z));
  for (const [x, z] of [[-0.018, 0.04], [0, 0.044], [0.018, 0.04]] as const) parts.push(prep(new CylinderGeometry(0.0016, 0.0016, 0.02, 4).translate(x, -0.012, z), { color: gris }));
  const m = new Mesh(merge(parts), mat({ kind: 'gouache', ss: 1.5, bump: 0.005, facet: 0.14, rim: 0.9, rough: 0.85 }));
  m.castShadow = false;
  m.receiveShadow = true;
  m.userData.tag = 'bella';
  g.add(m);
  // Règle absolue : rien de Bella ne projette d'ombre.
  g.traverse((o) => { o.castShadow = false; });
  return g;
}

/** Rond de vapeur du volant 3. */
export function rondDeVapeur(): Mesh {
  const o = new Mesh(new TorusGeometry(0.05, 0.016, 8, 24), new MeshBasicMaterial({ color: '#fffaf2', transparent: true, opacity: 0.85, depthWrite: false }));
  o.renderOrder = 7;
  o.visible = false;
  return o;
}

/** Fil de fumée d'une braise qui s'éteint. */
export function filDeFumee(): Mesh {
  const c = new CatmullRomCurve3([0, 1, 2, 3, 4, 5].map((k) => new Vector3(Math.sin(k * 1.3) * 0.012, k * 0.03, 0)));
  const o = new Mesh(new TubeGeometry(c, 30, 0.004, 5, false), new MeshBasicMaterial({ color: '#d9d4ec', transparent: true, opacity: 0, depthWrite: false }));
  o.renderOrder = 6;
  return o;
}
