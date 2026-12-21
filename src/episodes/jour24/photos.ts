import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import { CARREE, RONDE, type Point } from './regles';

/**
 * Tout ce qui est peint à la main sur toile 2D : les trois souvenirs (tirages argentiques virés au
 * sépia, éclairés de côté par une lampe basse), les deux tirages d'étoiles, le négatif, la nuit du
 * fond de la vitrine, les grands nuages du spectacle. Le hasard est graine : mêmes images à chaque fois.
 */
const graine = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

export const LARGE = 320, HAUT = 400;

function toile(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
export function texture(c: HTMLCanvasElement): Texture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type G = CanvasRenderingContext2D;
const ell = (g: G, x: number, y: number, a: number, b: number, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
const poly = (g: G, pts: number[][]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.closePath(); g.fill(); };

/** Touches de pinceau : petites ellipses bruitées qui cassent les aplats. */
function touches(g: G, R: () => number, x: number, y: number, w: number, h: number, couleurs: string[], n: number, t = 6, a = 0.22) {
  g.save();
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    g.fillStyle = couleurs[(R() * couleurs.length) | 0]!;
    const q = t * (0.5 + R());
    ell(g, x + R() * w, y + R() * h, q, q * (0.3 + R() * 0.4), R() * 3);
  }
  g.restore();
}

/**
 * Bella, en tirage noir et blanc : poil court, oreilles droites, poitrail blanc, queue annelée.
 * Assise (pose 0) ou couchée (pose 1). Jamais d'ombre.
 */
function bella(g: G, x: number, y: number, s: number, pose: 0 | 1, R: () => number) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const robe = '#7d746f', fonce = '#4a403c', blanc = '#efe6da';
  if (pose === 0) {
    // queue enroulée devant les pattes
    g.strokeStyle = robe;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(14, -6);
    g.bezierCurveTo(34, -4, 30, 8, 4, 6);
    g.stroke();
    g.strokeStyle = fonce;
    g.lineWidth = 7.4;
    g.setLineDash([4, 5]);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#2a2220';
    ell(g, 3, 6, 4, 3.4);
    // corps
    g.fillStyle = robe;
    g.beginPath();
    g.moveTo(-16, 4);
    g.bezierCurveTo(-24, -14, -16, -40, -2, -44);
    g.bezierCurveTo(12, -46, 22, -20, 18, 4);
    g.closePath();
    g.fill();
    g.fillStyle = blanc;
    g.beginPath();
    g.moveTo(-8, 4);
    g.bezierCurveTo(-12, -14, -8, -34, 0, -38);
    g.bezierCurveTo(8, -34, 8, -12, 6, 4);
    g.closePath();
    g.fill();
    ell(g, -5, 3, 5, 3);
    ell(g, 5, 3, 5, 3);
    // rayures du dos
    g.strokeStyle = fonce;
    g.lineWidth = 2.2;
    for (const k of [0, 1, 2, 3]) { g.beginPath(); g.moveTo(-17 + k, -10 - k * 7); g.quadraticCurveTo(-12, -12 - k * 7, -10 + k, -8 - k * 7); g.stroke(); }
    g.translate(-1, -50);
  } else {
    // couchée en pain, de profil
    g.fillStyle = robe;
    g.beginPath();
    g.moveTo(-30, 0);
    g.bezierCurveTo(-34, -18, -10, -24, 14, -20);
    g.bezierCurveTo(26, -18, 30, -6, 26, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = robe;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-28, -4);
    g.bezierCurveTo(-46, -2, -46, 10, -26, 2);
    g.stroke();
    g.strokeStyle = fonce;
    g.setLineDash([3.5, 4.5]);
    g.lineWidth = 6.4;
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = blanc;
    ell(g, 18, -2, 9, 3.4);
    g.strokeStyle = fonce;
    g.lineWidth = 2;
    for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(-14 + k * 9, -22); g.quadraticCurveTo(-12 + k * 9, -16, -15 + k * 9, -12); g.stroke(); }
    g.translate(20, -26);
  }
  // tête : oreilles droites, masque tigré, museau asymétrique
  g.fillStyle = robe;
  poly(g, [[-11, -3], [-10, -17], [-2, -8]]);
  poly(g, [[11, -3], [10, -17], [2, -8]]);
  g.fillStyle = '#c9a8a4';
  poly(g, [[-9, -5], [-9, -13], [-4, -8]]);
  poly(g, [[9, -5], [9, -13], [4, -8]]);
  g.fillStyle = robe;
  ell(g, 0, 0, 12, 10.5);
  g.fillStyle = blanc;
  ell(g, 1.5, 5, 6.5, 4.6);
  g.fillStyle = '#5c4f4a';
  ell(g, -3.5, 6, 3.4, 2.4);
  g.strokeStyle = fonce;
  g.lineWidth = 1.6;
  for (const k of [-3, 0, 3]) { g.beginPath(); g.moveTo(k, -10); g.lineTo(k * 0.7, -5); g.stroke(); }
  g.fillStyle = '#d8dccb';
  ell(g, -4.5, 0, 2.6, 2.1);
  ell(g, 4.5, 0, 2.6, 2.1);
  g.fillStyle = '#151010';
  ell(g, -4.5, 0.2, 1, 1.9);
  ell(g, 4.5, 0.2, 1, 1.9);
  g.fillStyle = '#8a6a68';
  poly(g, [[-1.6, 3.4], [1.6, 3.4], [0, 5.2]]);
  void R;
  g.restore();
}

/** Ombre portée par une lampe basse à gauche : on étire la silhouette vers la droite, sur le sol. */
function ombre(g: G, forme: number[][], a = 0.55) {
  g.save();
  g.globalAlpha = a;
  g.fillStyle = '#1d1512';
  g.filter = 'blur(1.2px)';
  poly(g, forme);
  g.restore();
}

/** Finition argentique : virage sépia, grain, vignette, marge blanche. */
function tirer(c: HTMLCanvasElement, g: G, R: () => number) {
  const w = c.width, h = c.height;
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i]! * 0.3 + p[i + 1]! * 0.59 + p[i + 2]! * 0.11) / 255, n = (R() - 0.5) * 0.09, x = Math.min(1, Math.max(0, l + n));
    const k = x * x * (3 - 2 * x) * 0.6 + x * 0.4;
    p[i] = 255 * Math.min(1, k * 1.06 + 0.03);
    p[i + 1] = 255 * Math.min(1, k * 0.95 + 0.02);
    p[i + 2] = 255 * Math.min(1, k * 0.8 + 0.02);
  }
  g.putImageData(d, 0, 0);
  const v = g.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.75);
  v.addColorStop(0, '#0000');
  v.addColorStop(1, '#2a140c88');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
  // marge blanche, bord légèrement irrégulier
  g.fillStyle = '#f4ead8';
  const m = 16;
  g.fillRect(0, 0, w, m);
  g.fillRect(0, h - m * 1.9, w, m * 1.9);
  g.fillRect(0, 0, m, h);
  g.fillRect(w - m, 0, m, h);
  g.strokeStyle = '#d9c9ae';
  g.lineWidth = 1;
  g.strokeRect(m + 0.5, m + 0.5, w - 2 * m - 1, h - m * 2.9 - 1);
}

/** Souvenir 0 : la neige du premier pli. 1 : le siphon. 2 : la platine. */
export function souvenir(k: number): HTMLCanvasElement {
  const [c, g] = toile(LARGE, HAUT), R = graine(31 + k * 7);
  const W = LARGE, H = HAUT;
  g.save();
  g.translate(16, 16);
  g.scale((W - 32) / 100, (H - 16 - 30) / 112);
  if (k === 0) {
    // ciel de nuit, colline enneigée, lampe basse à gauche (une lanterne posée dans la neige)
    const ciel = g.createLinearGradient(0, 0, 0, 70);
    ciel.addColorStop(0, '#202028');
    ciel.addColorStop(1, '#55565c');
    g.fillStyle = ciel;
    g.fillRect(0, 0, 100, 112);
    g.fillStyle = '#e8e4dc';
    for (let i = 0; i < 40; i++) ell(g, R() * 100, R() * 60, 0.5 + R() * 0.7, 0.5 + R() * 0.7);
    g.fillStyle = '#cfcac2';
    g.beginPath();
    g.moveTo(0, 74);
    g.bezierCurveTo(30, 56, 66, 58, 100, 70);
    g.lineTo(100, 112);
    g.lineTo(0, 112);
    g.fill();
    touches(g, R, 0, 70, 100, 42, ['#f2efe9', '#b8b2aa'], 160, 3);
    // maisons et leurs ombres longues vers la droite
    const maison = (x: number, y: number, s: number) => {
      ombre(g, [[x + 4 * s, y], [x + 10 * s, y - 7 * s], [x + 42 * s, y - 2 * s], [x + 30 * s, y + 3 * s]]);
      g.fillStyle = '#6b625c';
      g.fillRect(x - 5 * s, y - 9 * s, 10 * s, 9 * s);
      g.fillStyle = '#3b3230';
      poly(g, [[x - 7 * s, y - 8 * s], [x, y - 15 * s], [x + 7 * s, y - 8 * s]]);
      g.fillStyle = '#f2ede5';
      poly(g, [[x - 7.5 * s, y - 8 * s], [x, y - 15.5 * s], [x + 2 * s, y - 13.5 * s], [x - 4 * s, y - 8 * s]]);
      g.fillStyle = '#fff6dd';
      g.fillRect(x - 2 * s, y - 6 * s, 3 * s, 3 * s);
    };
    maison(14, 84, 1.05);
    maison(36, 80, 0.85);
    maison(58, 86, 1.0);
    // le chalet, à l'écart : son ombre a un dos rond et une hanche
    g.save();
    ombre(g, [[80, 100], [84, 95], [92, 92], [99, 90], [104, 92], [110, 91], [112, 96], [106, 102], [92, 104]], 0.62);
    g.restore();
    g.fillStyle = '#5c4038';
    g.fillRect(74, 91, 12, 10);
    g.fillStyle = '#2e2422';
    poly(g, [[72, 92], [80, 83], [88, 92]]);
    g.fillStyle = '#f2ede5';
    poly(g, [[71.5, 92], [80, 82.5], [82, 85], [75, 92]]);
    g.fillStyle = '#fff6dd';
    g.fillRect(78, 94, 3, 3);
    // la lanterne posée, source de lumière
    g.fillStyle = '#fffbe9';
    ell(g, 3, 98, 3, 4);
    const halo = g.createRadialGradient(3, 98, 0, 3, 98, 26);
    halo.addColorStop(0, '#fff8e055');
    halo.addColorStop(1, '#fff8e000');
    g.fillStyle = halo;
    g.fillRect(0, 70, 40, 42);
    // Bella assise au sommet, sans ombre
    bella(g, 47, 68, 0.42, 0, R);
    g.fillStyle = '#f7f4ee';
    for (let i = 0; i < 60; i++) ell(g, R() * 100, R() * 112, 0.5 + R(), 0.5 + R());
  } else if (k === 1) {
    // table, mur, siphon, tasse, le volant debout : sa drôle d'ombre a deux épaules
    g.fillStyle = '#5a5150';
    g.fillRect(0, 0, 100, 70);
    touches(g, R, 0, 0, 100, 70, ['#6d6462', '#4b4342'], 120, 6);
    g.fillStyle = '#a2938a';
    g.fillRect(0, 70, 100, 42);
    touches(g, R, 0, 70, 100, 42, ['#b9aba1', '#8a7c74'], 140, 4);
    g.strokeStyle = '#7d6f68';
    g.lineWidth = 0.5;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 76 + i * 6); g.lineTo(100, 75 + i * 6.3); g.stroke(); }
    // siphon
    ombre(g, [[18, 94], [26, 88], [64, 86], [66, 92], [30, 96]]);
    g.fillStyle = '#3c3434';
    g.fillRect(14, 92, 20, 4);
    g.fillRect(22.5, 50, 3, 42);
    g.fillStyle = '#d7d2cb';
    ell(g, 24, 80, 9, 10);
    g.fillStyle = '#3b2a24';
    ell(g, 24, 83, 8, 6.5);
    g.fillStyle = '#d7d2cb';
    poly(g, [[18, 44], [30, 44], [27, 64], [21, 64]]);
    g.fillStyle = '#f6f1ea';
    ell(g, 21, 76, 2, 4, -0.4);
    // tasse
    ombre(g, [[38, 99], [42, 95], [58, 95], [56, 100]]);
    g.fillStyle = '#e9e1d6';
    poly(g, [[37, 92], [47, 92], [46, 100], [38, 100]]);
    g.fillStyle = '#3b2a24';
    ell(g, 42, 92, 5, 1.4);
    // le volant, debout sur sa tranche
    ombre(g, [[74, 100], [78, 95], [84, 92], [88, 94], [92, 91], [97, 92], [103, 96], [104, 101], [86, 103]], 0.62);
    g.strokeStyle = '#3e3332';
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(76, 90, 9, 0, 7);
    g.stroke();
    for (let a = 0; a < 6; a++) { g.beginPath(); g.moveTo(76, 90); g.lineTo(76 + Math.cos(a) * 9, 90 + Math.sin(a) * 9); g.stroke(); }
    g.fillStyle = '#3e3332';
    ell(g, 76, 90, 2.2, 2.2);
    // la lampe basse, à gauche, hors champ : un rai de lumière
    const rai = g.createLinearGradient(0, 0, 60, 0);
    rai.addColorStop(0, '#fff4dc44');
    rai.addColorStop(1, '#fff4dc00');
    g.fillStyle = rai;
    g.fillRect(0, 60, 60, 52);
    // Bella, assise derrière la tasse, sans ombre
    bella(g, 56, 96, 0.46, 0, R);
  } else {
    // platine : coffret, disque, bras ; le disque en trop debout, son ombre fait une queue
    g.fillStyle = '#4f4645';
    g.fillRect(0, 0, 100, 112);
    touches(g, R, 0, 0, 100, 60, ['#5d5453', '#3e3636'], 120, 7);
    g.fillStyle = '#968a82';
    g.fillRect(0, 74, 100, 38);
    touches(g, R, 0, 74, 100, 38, ['#ab9e95', '#7e726b'], 120, 4);
    ombre(g, [[14, 94], [24, 84], [86, 80], [92, 88], [40, 98]]);
    g.fillStyle = '#5e4a40';
    poly(g, [[6, 82], [58, 80], [64, 94], [10, 97]]);
    g.fillStyle = '#7c6556';
    poly(g, [[6, 82], [58, 80], [58, 77], [8, 79]]);
    g.fillStyle = '#1e1a1a';
    ell(g, 31, 81, 20, 6);
    g.fillStyle = '#bfb5aa';
    ell(g, 31, 81, 5, 1.6);
    g.strokeStyle = '#d8d0c6';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(54, 74);
    g.lineTo(52, 80);
    g.lineTo(40, 81);
    g.stroke();
    // le disque debout, à droite ; son ombre s'enroule comme une queue
    ombre(g, [[74, 101], [80, 99], [92, 98], [100, 96], [106, 92], [107, 87], [103, 86], [102, 91], [97, 93], [86, 95], [78, 96]], 0.62);
    g.fillStyle = '#1b1717';
    ell(g, 74, 92, 4, 10);
    g.fillStyle = '#c9bfb4';
    ell(g, 74, 92, 1.2, 3);
    // Bella couchée au premier plan, sans ombre
    bella(g, 46, 106, 0.42, 1, R);
  }
  g.restore();
  tirer(c, g, R);
  return c;
}

/** Positions des étoiles d'un tirage : repères de la ronde (tête) ou de la carrée (patte). */
export const pointsTirage = (forme: 0 | 1): readonly Point[] => (forme === 0 ? RONDE : CARREE);

/**
 * Tirage d'étoiles. Les sept étoiles vives sont exactement les repères (grille 5 × 5, h vers le haut).
 * Autour, une poussière de toutes petites étoiles pâles qui ne comptent pas.
 */
export function tirageEtoiles(forme: 0 | 1): HTMLCanvasElement {
  const S = 360, [c, g] = toile(S, S), R = graine(77 + forme);
  g.fillStyle = '#f4ead8';
  g.fillRect(0, 0, S, S);
  g.save();
  g.beginPath();
  if (forme === 0) g.arc(S / 2, S / 2, S / 2 - 14, 0, 7);
  else g.rect(14, 14, S - 28, S - 28);
  g.clip();
  const ciel = g.createRadialGradient(S / 2, S * 0.4, 10, S / 2, S / 2, S * 0.7);
  ciel.addColorStop(0, '#2a2622');
  ciel.addColorStop(1, '#0d0b0a');
  g.fillStyle = ciel;
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#cfc6b8';
  for (let i = 0; i < 160; i++) { g.globalAlpha = 0.15 + R() * 0.3; ell(g, R() * S, R() * S, 0.6 + R() * 0.6, 0.6 + R() * 0.6); }
  g.globalAlpha = 1;
  const pas = forme === 0 ? 54 : 62, o = S / 2 - 2 * pas;
  for (const [a, h] of pointsTirage(forme)) {
    const x = o + a * pas, y = S - (o + h * pas);
    const halo = g.createRadialGradient(x, y, 0, x, y, 20);
    halo.addColorStop(0, '#fff8e8');
    halo.addColorStop(0.25, '#fff0d0aa');
    halo.addColorStop(1, '#fff0d000');
    g.fillStyle = halo;
    g.fillRect(x - 20, y - 20, 40, 40);
    g.strokeStyle = '#fffaf0';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x - 11, y);
    g.lineTo(x + 11, y);
    g.moveTo(x, y - 11);
    g.lineTo(x, y + 11);
    g.stroke();
  }
  g.restore();
  const d = g.getImageData(0, 0, S, S), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (R() - 0.5) * 16; p[i] = p[i]! + n; p[i + 1] = p[i + 1]! + n; p[i + 2] = p[i + 2]! + n; }
  g.putImageData(d, 0, 0);
  return c;
}

/** Bande de négatif : orange, perforée, cinq vues en négatif. */
export function negatif(vues: HTMLCanvasElement[]): HTMLCanvasElement {
  const H = 120, L = 96, [c, g] = toile(L * vues.length + 40, H);
  g.fillStyle = '#c8682e';
  g.fillRect(0, 0, c.width, H);
  g.fillStyle = '#5a2a14';
  for (let x = 6; x < c.width; x += 14) { g.fillRect(x, 6, 7, 9); g.fillRect(x, H - 15, 7, 9); }
  vues.forEach((v, i) => {
    const x = 20 + i * L + 6, y = 22, w = L - 12, h = H - 44;
    g.save();
    g.filter = 'invert(1) sepia(1) saturate(2.4) hue-rotate(-12deg) brightness(0.8)';
    g.drawImage(v, 16, 16, v.width - 32, v.height - 46, x, y, w, h);
    g.restore();
    g.strokeStyle = '#3c180a';
    g.strokeRect(x, y, w, h);
  });
  return c;
}

/** Feuille contact : les cinq vues positives, côte à côte (ce que l'agrandisseur projette). */
export function planche(vues: HTMLCanvasElement[]): HTMLCanvasElement {
  const L = 104, [c, g] = toile(L * vues.length + 16, 150);
  g.fillStyle = '#0d0907';
  g.fillRect(0, 0, c.width, c.height);
  vues.forEach((v, i) => g.drawImage(v, 0, 0, v.width, v.height, 8 + i * L + 4, 12, L - 8, 126));
  return c;
}

/** La nuit profonde du fond de la vitrine : indigo, poussière d'étoiles, une voie lactée au pinceau. */
export function nuit(): HTMLCanvasElement {
  const [c, g] = toile(512, 512), R = graine(5);
  const f = g.createLinearGradient(0, 0, 0, 512);
  f.addColorStop(0, '#0c0f2e');
  f.addColorStop(0.6, '#1a1648');
  f.addColorStop(1, '#2c1e52');
  g.fillStyle = f;
  g.fillRect(0, 0, 512, 512);
  touches(g, R, 0, 0, 512, 512, ['#232a6a', '#10143a', '#2d2366'], 500, 30, 0.25);
  g.save();
  g.translate(256, 256);
  g.rotate(-0.6);
  touches(g, R, -360, -40, 720, 80, ['#3a3f8a', '#5a5aa8', '#2a2e70'], 260, 14, 0.18);
  g.restore();
  for (let i = 0; i < 260; i++) {
    g.fillStyle = R() < 0.7 ? '#c9d3ff' : '#ffe6b8';
    g.globalAlpha = 0.25 + R() * 0.55;
    ell(g, R() * 512, R() * 512, 0.7 + R() * 1.2, 0.7 + R() * 1.2);
  }
  g.globalAlpha = 1;
  return c;
}

/** Givre de vitre dépolie : opacité forte au bord, plus claire au centre, rayures fines. */
export function givre(rond: boolean): HTMLCanvasElement {
  const S = 256, [c, g] = toile(S, S), R = graine(rond ? 9 : 11);
  g.clearRect(0, 0, S, S);
  const f = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * (rond ? 0.5 : 0.7));
  f.addColorStop(0, 'rgba(225,235,255,0.10)');
  f.addColorStop(0.75, 'rgba(225,235,255,0.22)');
  f.addColorStop(1, 'rgba(240,245,255,0.55)');
  g.fillStyle = f;
  g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.13)';
  g.lineWidth = 1;
  for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, a = R() * 3, l = 6 + R() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 200; i++) ell(g, R() * S, R() * S, 1 + R() * 3, 1 + R() * 2);
  return c;
}

/** Repère gravé : une étoile à quatre branches, incisée, et son anneau. */
export function repere(): HTMLCanvasElement {
  const S = 128, [c, g] = toile(S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 40, 0, 7);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 9 : 30;
    if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  return c;
}

/** Petite croix de point hors repère. */
export function croix(): HTMLCanvasElement {
  const S = 64, [c, g] = toile(S, S);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(16, 16);
  g.lineTo(48, 48);
  g.moveTo(48, 16);
  g.lineTo(16, 48);
  g.stroke();
  return c;
}

/** Petit capuchon de laiton, cerné d'encre, avec une flèche qui monte : « range-la ici ». */
export function cloche(): HTMLCanvasElement {
  const S = 128, [c, g] = toile(S, S);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // flèche
  g.strokeStyle = '#1b1d52';
  g.lineWidth = 12;
  g.beginPath(); g.moveTo(64, 120); g.lineTo(64, 84); g.moveTo(50, 98); g.lineTo(64, 84); g.lineTo(78, 98); g.stroke();
  g.strokeStyle = '#ffe2a8';
  g.lineWidth = 6;
  g.stroke();
  // cloche
  const forme = () => { g.beginPath(); g.moveTo(64, 10); g.quadraticCurveTo(84, 12, 88, 40); g.quadraticCurveTo(92, 62, 108, 70); g.lineTo(20, 70); g.quadraticCurveTo(36, 62, 40, 40); g.quadraticCurveTo(44, 12, 64, 10); g.closePath(); };
  forme();
  g.lineWidth = 10;
  g.strokeStyle = '#1b1d52';
  g.stroke();
  const d = g.createLinearGradient(30, 0, 100, 0);
  d.addColorStop(0, '#c77f2c'); d.addColorStop(0.45, '#ffd98a'); d.addColorStop(1, '#b8692a');
  g.fillStyle = d;
  forme();
  g.fill();
  g.fillStyle = '#fff3cf';
  g.beginPath(); g.ellipse(54, 34, 5, 12, 0.3, 0, Math.PI * 2); g.fill();
  return c;
}

/** Grand nuage peint : cumulus, sommet crème éclairé, dessous lilas. */
export function nuage(k: number): HTMLCanvasElement {
  const [c, g] = toile(512, 256), R = graine(101 + k * 13);
  const bosses: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) { const x = 70 + R() * 372, r = 38 + R() * 54; bosses.push([x, 170 - r * 0.6 - R() * 30, r]); }
  bosses.push([256, 175, 120]);
  for (const [teinte, dy, k2] of [['#9c8fd0', 14, 1.0], ['#dcd2f0', 4, 0.96], ['#fff6e6', -6, 0.86]] as const) {
    g.fillStyle = teinte;
    for (const [x, y, r] of bosses) ell(g, x, y + dy, r * k2, r * k2 * 0.82);
    g.fillRect(70, 170 + dy, 372, 30);
  }
  touches(g, R, 40, 40, 432, 160, ['#ffffff', '#e8def6', '#b7a8de'], 380, 10, 0.2);
  // bord inférieur plat, comme posé sur l'air
  g.globalCompositeOperation = 'destination-out';
  const b = g.createLinearGradient(0, 196, 0, 236);
  b.addColorStop(0, '#0000');
  b.addColorStop(1, '#000f');
  g.fillStyle = b;
  g.fillRect(0, 196, 512, 60);
  const cote = g.createLinearGradient(0, 0, 512, 0);
  cote.addColorStop(0, '#000f');
  cote.addColorStop(0.12, '#0000');
  cote.addColorStop(0.88, '#0000');
  cote.addColorStop(1, '#000f');
  g.fillStyle = cote;
  g.fillRect(0, 0, 512, 256);
  return c;
}
