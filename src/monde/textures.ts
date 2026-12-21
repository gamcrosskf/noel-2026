// @ts-nocheck
import * as THREE from 'three';
import { paint, pnoise, fbm, hex, mix, ramp, rng, type RGB } from './brush';
import { P } from './palette';
import { cielCuit } from './cuisson';

function tex(c: HTMLCanvasElement, srgb = true) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }

/** Bois peint : le fil contourne les nœuds comme un courant contourne un rocher. */
export function woodTexture(S = 1024) {
  const R = rng(12); const knots: number[][] = []; for (let i = 0; i < 7; i++) knots.push([R() * S, (i + .5 + (R() - .5) * .5) / 7 * S, S * (.018 + R() * .026)]);
  const wrapD = (d: number) => d > S / 2 ? d - S : d < -S / 2 ? d + S : d;
  const dir = (x: number, y: number) => {
    let vx = 1, vy = (pnoise(x / S * 5, y / S * 9, 5, 9, 3) - .5) * .28;
    for (const k of knots) { const dx = wrapD(x - k[0]), dy = wrapD(y - k[1]), r2 = dx * dx + dy * dy, R2 = k[2] * k[2] * 2.2; if (r2 < R2) return Math.atan2(dx, -dy); if (r2 < R2 * 40) { const c2 = (dx * dx - dy * dy) / r2, s2 = 2 * dx * dy / r2; vx -= R2 / r2 * c2; vy -= R2 / r2 * s2; } }
    return Math.atan2(vy, vx);
  };
  const st: [number, RGB][] = [[0, hex('#6a4050')], [.28, hex('#8d5a48')], [.5, hex('#b98055')], [.74, hex('#dda76b')], [1, hex('#ffd9a0')]];
  const kn = (x: number, y: number) => { let m = 0; for (const k of knots) { const dx = wrapD(x - k[0]), dy = wrapD(y - k[1]); m = Math.max(m, 1 - Math.hypot(dx, dy) / (k[2] * 1.5)); } return Math.max(0, m); };
  const band = (x: number, y: number) => .62 * pnoise(x / S * 3, y / S * 22, 3, 22, 1) + .38 * pnoise(x / S * 4, y / S * 60, 4, 60, 2);
  const col = (amp: number, off = 0) => (x: number, y: number, r: number) => ramp(st, .5 + (band(x, y) - .5) * amp + (r - .5) * .3 + off - kn(x, y) * .55);
  return tex(paint(S, S, '#a9744f', [
    { n: 900, len: [S * .12, S * .3], w: [S * .014, S * .03], bristles: 6, dir, jitter: .05, color: col(.9), alpha: .9, vary: 10 },
    { n: 2200, len: [S * .07, S * .22], w: [S * .005, S * .013], bristles: 4, dir, jitter: .04, color: col(1.5), alpha: .85 },
    { n: 800, len: [S * .05, S * .2], w: [1.4, 3], bristles: 1, dir, jitter: .03, color: () => hex('#54304a'), alpha: .5, keep: (x, y) => band(x, y) < .5 },
    { n: 650, len: [S * .04, S * .15], w: [1.2, 2.8], bristles: 1, dir, jitter: .03, color: () => hex('#ffe2ad'), alpha: .6, keep: (x, y) => band(x, y) > .5 },
  ], 5));
}
/** Gouache neutre multi-usage : R = gros coups de brosse, G = coups fins, B = bruit doux. */
export function strokeTexture(S = 512) {
  const dirs = (s: number) => (x: number, y: number) => fbm(x / S * 4, y / S * 4, 4, 2, s) * 9;
  const gray = (x: number, y: number, r: number): RGB => { const v = 55 + r * 150; return [v, v, v]; };
  const a = paint(S, S, '#808080', [{ n: 420, len: [40, 95], w: [16, 34], bristles: 7, dir: dirs(1), color: gray, vary: 16, jitter: .5 }, { n: 900, len: [22, 60], w: [8, 18], bristles: 5, dir: dirs(1), color: gray, vary: 18, jitter: .6, alpha: .85 }], 3);
  const b = paint(S, S, '#808080', [{ n: 3200, len: [12, 34], w: [3, 7], bristles: 3, dir: dirs(4), color: gray, vary: 20, jitter: .7 }], 4);
  const da = a.getContext('2d')!.getImageData(0, 0, S, S).data, db = b.getContext('2d')!.getImageData(0, 0, S, S).data; const o = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; o[i] = da[i]; o[i + 1] = db[i]; o[i + 2] = Math.max(0, Math.min(255, (fbm(x / S * 8, y / S * 8, 8, 4, 9) - .5) * 420 + 128)); o[i + 3] = 255; }
  const t = new THREE.DataTexture(o, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Ciel : nuages en paquets, éclairés par la lune, brossés en arcs autour d'elle. */
export const MOON = { u: .52, v: .40 };
export function skyTexture(W = 2048, Hh = 1024) {
  const cuit = cielCuit(); if (cuit) { const c = document.createElement('canvas'); c.width = W; c.height = Hh; c.getContext('2d')!.drawImage(cuit, 0, 0, W, Hh); const t = tex(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; }
  const mx = MOON.u * W, my = MOON.v * Hh;
  const dens = (x: number, y: number) => { const q = fbm(x / W * 5, y / Hh * 4, 64, 2, 21); const n = fbm(x / W * 7 + q * 1.4, y / Hh * 7 + q * .8, 64, 4, 11); const bank = .20 * Math.sin(y / Hh * 11 + x / W * 5 + q * 3); return (n + bank - .47) * 4.2; };
  const grad: [number, RGB][] = [[0, hex('#10143a')], [.22, hex('#1b2560')], [.42, hex('#284a8a')], [.56, hex('#2f86a0')], [.66, hex('#7fc4b4')], [.73, hex('#f3c29a')], [.8, hex('#e88a7c')], [1, hex('#a05a86')]];
  const color = (x: number, y: number, r: number): RGB => {
    const v = y / Hh, dm = Math.hypot(x - mx, (y - my)) / Hh; let c = ramp(grad, v + (r - .5) * .05);
    c = mix(c, hex('#8fd6cf'), Math.max(0, .62 - dm * 1.7) * .9);
    const d = dens(x, y); if (d > .02) {
      const tx = (mx - x), ty = (my - y), l = Math.hypot(tx, ty) + 1; const lit = Math.max(-1, Math.min(1, (d - dens(x + tx / l * 34, y + ty / l * 34)) * 1.5)); const near = Math.max(0, 1 - dm * 1.15);
      let cl = mix(hex('#2b2f74'), hex('#4c5fa8'), .5 + lit * .5); cl = mix(cl, hex('#ffe3bd'), Math.max(0, lit) * (.25 + near * .85)); cl = mix(cl, hex('#e98d84'), Math.max(0, (v - .45) * 1.7) * (.55 - lit * .3));
      c = mix(c, cl, Math.min(1, d * 2.2));
    }
    const k = 1 + (r - .5) * .16; return [c[0] * k, c[1] * k, c[2] * k];
  };
  const dir = (x: number, y: number) => { const a = Math.atan2(y - my, x - mx) + Math.PI / 2; const w = Math.max(0, 1 - Math.hypot(x - mx, y - my) / (Hh * .55)); const n = (fbm(x / W * 6, y / Hh * 4, 64, 2, 31) - .5) * 2.2; const c = Math.cos(a) * w + Math.cos(n) * (1 - w), s = Math.sin(a) * w + Math.sin(n) * (1 - w); return Math.atan2(s, c); };
  const cv = paint(W, Hh, '#1b2560', [
    { n: 2600, len: [70, 170], w: [34, 60], bristles: 8, dir, color, vary: 5, jitter: .25 },
    { n: 6500, len: [40, 110], w: [14, 28], bristles: 5, dir, color, vary: 7, jitter: .3, alpha: .85 },
    { n: 4200, len: [26, 70], w: [5, 11], bristles: 3, dir, color, vary: 10, jitter: .35, alpha: .75, keep: (x, y) => dens(x, y) > -.1 },
  ], 8, false);
  const g = cv.getContext('2d')!; const R = rng(5);
  for (let i = 0; i < 260; i++) { const x = R() * W, y = R() * R() * Hh * .5; if (dens(x, y) > 0) continue; const s = .8 + R() * R() * 3.4; g.globalAlpha = .5 + R() * .5; g.fillStyle = R() < .3 ? '#ffe0b0' : '#dff4ff'; g.beginPath(); g.ellipse(x, y, s, s * (.7 + R() * .5), R() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; // lune : peinte, cabossée, pas un disque parfait
  const mr = Hh * .15; const hg = g.createRadialGradient(mx, my, mr * .8, mx, my, mr * 3.2); hg.addColorStop(0, 'rgba(255,238,200,.62)'); hg.addColorStop(.35, 'rgba(190,235,220,.25)'); hg.addColorStop(1, 'rgba(120,200,220,0)'); g.fillStyle = hg; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
  g.save(); g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * Math.PI * 2, r = mr * (1 + .018 * Math.sin(t * 3 + 1) + .012 * Math.sin(t * 7)); g.lineTo(mx + Math.cos(t) * r, my + Math.sin(t) * r * .97); } g.clip(); g.fillStyle = '#ffedc4'; g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  const mc = [[-.35, -.25, .3], [.3, .1, .22], [-.1, .42, .26], [.45, -.42, .15], [-.62, .25, .14], [.1, -.6, .12]];
  for (let i = 0; i < 520; i++) { const x = (R() - .5) * 2, y = (R() - .5) * 2; let d = 0; for (const m of mc) d = Math.max(d, 1 - Math.hypot(x - m[0], y - m[1]) / m[2]); const shade = x * .45 + y * .55; let c = mix(hex('#fff8dc'), hex('#f4c98e'), shade * .7 + .2 + (R() - .5) * .25); if (d > 0) c = mix(c, hex('#d9a27c'), .65); g.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},.8)`; g.lineWidth = 3 + R() * 6; g.beginPath(); const px = mx + x * mr, py = my + y * mr; g.moveTo(px, py); g.quadraticCurveTo(px + 6, py + 4, px + 12 + R() * 12, py + (R() - .5) * 14); g.stroke(); }
  g.restore(); if (import.meta.env.MODE !== 'production') (window as any).__cielCanvas = cv; const t = tex(cv); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t;
}
/** Verre de lanterne avec chiffre découpé. */
export function glassTexture(num: string, lit: boolean) {
  const S = 256; const a = lit ? ['#ff9a2e', '#ffd978', '#fff3c2'] : ['#1d3a6c', '#356c96', '#79bccb'];
  const c = paint(S, S, a[1], [{ n: 260, len: [40, 90], w: [14, 30], bristles: 6, dir: (x, y) => Math.atan2(y - S / 2, x - S / 2) + Math.PI / 2, jitter: .4, vary: 9, color: (x, y, r) => ramp([[0, hex(a[2])], [.45, hex(a[1])], [1, hex(a[0])]], Math.hypot(x - S / 2, y - S / 2) / (S * .55) + (r - .5) * .3) }], 4 + +num, false);
  const g = c.getContext('2d')!; g.font = '700 128px Skranji'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (lit) { g.fillStyle = '#6b1f22'; g.fillText(num, S / 2, S / 2 + 6); } else { g.lineWidth = 12; g.strokeStyle = '#142550'; g.strokeText(num, S / 2, S / 2 + 6); g.fillStyle = '#c9f2ee'; g.fillText(num, S / 2, S / 2 + 6); }
  return tex(c);
}
export function dialTexture() {
  const S = 512, c = paint(S, S, '#f1dcb4', [{ n: 500, len: [50, 120], w: [16, 34], bristles: 6, dir: (x, y) => Math.atan2(y - S / 2, x - S / 2) + 1.57, jitter: .3, vary: 8, color: (x, y, r) => mix(hex('#fff0cf'), hex('#c98f6a'), Math.pow(Math.hypot(x - S / 2, y - S / 2) / (S * .5), 3) * .9 + (r - .5) * .22) }], 9, false);
  const g = c.getContext('2d')!; g.translate(S / 2, S / 2); g.fillStyle = P.prune; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px Skranji';
  for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; g.fillText(String(i), Math.cos(a) * 185, Math.sin(a) * 185 + 4); } return tex(c);
}
/** Décalque de gravure : creux sombre + lèvre claire en bas, comme un coup de gouge. */
export function engraveTexture(text: string, W: number, Hh: number, px: number, dark: string, light: string) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle';
  do { g.font = `700 ${px}px Skranji`; px -= 4; } while (g.measureText(text).width > W * .92 && px > 10);
  g.fillStyle = light; g.globalAlpha = .85; g.fillText(text, W / 2 + 2, Hh / 2 + 5); g.globalAlpha = 1; g.fillStyle = dark; g.fillText(text, W / 2, Hh / 2); return tex(c);
}
