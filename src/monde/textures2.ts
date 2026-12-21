// @ts-nocheck
import * as THREE from 'three';
import { paint, hex, mix, rng, type RGB } from './brush';
import { P } from './palette';
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** Marqueterie yosegi : quatre motifs, une face par jour. Chaque pièce est « veinée » à la brosse. */
export function yosegiTexture(kind: number, S = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const R = rng(60 + kind); g.lineCap = 'round';
  const pals = [['#f3cf98', '#c23a35', '#6d2140', '#e07a3f'], ['#e9dcb4', '#2fa19a', '#1b5a78', '#86cbb4'], ['#f7dca4', '#d08a3e', '#8a4a36', '#f0b65e'], ['#eed3c0', '#8361bd', '#43327e', '#c08bc8']];
  const p = pals[kind].map(hex);
  const piece = (pts: number[][], col: RGB, ang: number) => {
    const path = () => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
    const k = .9 + R() * .2, css = (f: number) => `rgb(${Math.min(255, col[0] * f) | 0},${Math.min(255, col[1] * f) | 0},${Math.min(255, col[2] * f) | 0})`;
    g.save(); path(); g.fillStyle = css(k); g.fill(); g.clip();
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, L = Math.hypot(x1 - x0, y1 - y0) / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let o = -L; o < L; o += 3 + R() * 6) {
      const j = (R() - .5) * 8; g.strokeStyle = css(k * (.78 + R() * .44)); g.globalAlpha = .55; g.lineWidth = 1.5 + R() * 5; g.beginPath();
      g.moveTo(cx - ca * L - sa * o, cy - sa * L + ca * o); g.quadraticCurveTo(cx - sa * (o + j), cy + ca * (o + j), cx + ca * L - sa * o, cy + sa * L + ca * o); g.stroke();
    }
    g.restore(); g.lineWidth = 3.2; g.strokeStyle = 'rgba(60,26,52,.75)'; path(); g.stroke();
  };
  g.fillStyle = pals[kind][0]; g.fillRect(0, 0, S, S);
  if (kind === 0) { // cubes
    const n = 6, w = S / n, h = w / Math.sqrt(3), rows = Math.ceil(S / (h * 1.5)) + 1;
    for (let r = -1; r < rows; r++) for (let i = -1; i <= n; i++) {
      const x = (i + (r & 1 ? .5 : 0)) * w + w / 2, y = r * h * 1.5 + h, V = (a: number) => [x + Math.sin(a * Math.PI / 3) * h, y - Math.cos(a * Math.PI / 3) * h], C = [x, y];
      piece([C, V(5), V(0), V(1)], p[0], .3); piece([C, V(1), V(2), V(3)], p[1], 1.6); piece([C, V(3), V(4), V(5)], (i * 7 + r * 3) % 5 === 0 ? p[3] : p[2], -.6);
    }
  }
  if (kind === 1) { // vagues
    const r0 = S / 10;
    for (let r = 24; r >= -2; r--) for (let i = -1; i <= 6; i++) {
      const x = i * r0 * 2 + (r & 1 ? r0 : 0), y = S - r * r0 * .5;
      for (let k = 0; k < 4; k++) { const rr = r0 * (1 - k * .25), q: number[][] = []; for (let a = 0; a < 18; a++) q.push([x + Math.cos(a / 18 * 6.283) * rr, y + Math.sin(a / 18 * 6.283) * rr]); piece(q, [p[2], p[0], p[1], p[3]][k], R() * .8 - .4); }
    }
  }
  if (kind === 2) { // chevrons
    const n = 8, w = S / n, h = w * .95, d = w * .5;
    for (let i = 0; i < n; i++) for (let r = -2; r < n + 3; r++) {
      const x = i * w, y = r * h, cc = [p[0], p[1], p[3], p[2]][(((r + (i >> 1)) % 4) + 4) % 4];
      piece(i % 2 ? [[x, y], [x + w, y + d], [x + w, y + d + h], [x, y + h]] : [[x, y + d], [x + w, y], [x + w, y + h], [x, y + d + h]], cc, i % 2 ? .5 : -.5);
    }
  }
  if (kind === 3) { // étoiles asanoha
    const w = S / 5, h = w * Math.sqrt(3) / 2;
    const tri = (A: number[], B: number[], C: number[], s: number) => { const m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3]; [[A, B], [B, C], [C, A]].forEach(([a, b], k) => piece([a, b, m], [p[1], p[2], p[0], p[3], p[1], p[0]][k + s * 3], Math.atan2(b[1] - a[1], b[0] - a[0]))); };
    for (let r = -1; r < 8; r++) for (let i = -1; i < 7; i++) { const x = i * w + (r & 1 ? w / 2 : 0), y = r * h; tri([x, y], [x + w, y], [x + w / 2, y + h], 0); tri([x + w, y], [x + w * 1.5, y + h], [x + w / 2, y + h], 1); }
  }
  return tex(c);
}
/** Papier de lampion : nervures, bandes, chiffre devant et derrière. */
export function lanternTexture(num: string) {
  const W = 1024, H = 384;
  const c = paint(W, H, '#f4dcb4', [{ n: 900, len: [60, 150], w: [14, 30], bristles: 6, dir: () => 0, jitter: .12, vary: 7, color: (x, y, r) => mix(hex('#fff0d2'), hex('#e0b184'), Math.pow(Math.abs(y / H - .5) * 2, 2) * .7 + (r - .5) * .35 + .1) }], 30 + +num, true);
  const g = c.getContext('2d')!; g.fillStyle = P.airelle;
  for (const top of [true, false]) { g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, top ? 56 + Math.sin(x * .04) * 4 : H - 56 + Math.sin(x * .05) * 4); g.lineTo(W, top ? 0 : H); g.lineTo(0, top ? 0 : H); g.fill(); }
  g.font = '700 205px Skranji'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8e1c34'; for (const x of [W * .25, W * .75]) g.fillText(num, x, H / 2 + 10);
  for (let i = 1; i < 11; i++) { const y = i / 11 * H; g.fillStyle = 'rgba(96,36,52,.34)'; g.fillRect(0, y, W, 4); g.fillStyle = 'rgba(255,246,220,.4)'; g.fillRect(0, y + 4, W, 3); }
  return tex(c);
}
export function vinylTexture() {
  const S = 1024, R = rng(3);
  const c = paint(S, S, '#2a1c40', [{ n: 1500, len: [80, 220], w: [6, 16], bristles: 5, dir: (x, y) => Math.atan2(y - S / 2, x - S / 2) + 1.5708, jitter: 0, vary: 5, color: (x, y, r) => mix(hex('#1c1434'), hex('#453062'), r * r) }], 2, false);
  const g = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) { const r = S * (.2 + .29 * i / 46); g.strokeStyle = i % 9 === 0 ? 'rgba(160,120,190,.5)' : i % 2 ? 'rgba(12,8,30,.35)' : 'rgba(120,90,160,.35)'; g.lineWidth = i % 9 === 0 ? 4 : 2; const a = R() * 6; g.beginPath(); g.arc(S / 2, S / 2, r, a, a + 5.4); g.stroke(); }
  return tex(c);
}
export const pawPath = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  g.beginPath(); g.ellipse(x, y + s * .28, s * .42, s * .34, 0, 0, 7); g.fill();
  for (const [a, b, r, t] of [[-.5, -.12, .17, -.4], [-.19, -.42, .18, -.12], [.19, -.42, .18, .12], [.5, -.12, .17, .4]]) { g.beginPath(); g.ellipse(x + a * s, y + b * s, r * s, r * s * 1.28, t, 0, 7); g.fill(); }
};
export function pawTexture(col: string, blur = 0, S = 128) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.scale(S / 128, S / 128); if (blur) g.filter = `blur(${blur * S / 128}px)`; g.fillStyle = col; pawPath(g, 64, 66, 54); return tex(c); }
export function coffeeTexture() {
  const S = 256, c = paint(S, S, '#7a3f26', [{ n: 160, len: [30, 80], w: [10, 22], bristles: 5, dir: (x, y) => Math.atan2(y - S / 2, x - S / 2) + 1.57, color: (x, y, r) => mix(hex('#5c2c22'), hex('#b8703c'), r * .6 + Math.hypot(x - S / 2, y - S / 2) / S * .6) }], 7, false);
  const g = c.getContext('2d')!; g.fillStyle = '#fff0d6'; pawPath(g, S / 2, S / 2, 74); return tex(c);
}
export function norenTexture() {
  const W = 512, H = 256, c = paint(W, H, '#1f3f92', [{ n: 700, len: [50, 120], w: [10, 22], bristles: 5, dir: () => 1.57, jitter: .15, vary: 9, color: (x, y, r) => mix(hex('#1b3480'), hex('#3560b0'), r) }], 17, false);
  const g = c.getContext('2d')!; g.fillStyle = '#fff0de'; pawPath(g, W * .24, H * .55, 62); pawPath(g, W * .76, H * .55, 62); return tex(c);
}
