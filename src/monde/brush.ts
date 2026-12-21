// @ts-nocheck
// Moteur de pinceau : toutes les matières du jeu sortent de la même « main ».
// Des coups de brosse à poils suivent un champ de direction, du plus large au plus fin.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const H = new Float32Array(65536); { const r = rng(77); for (let i = 0; i < 65536; i++) H[i] = r(); }
const h2 = (x: number, y: number, s: number) => H[((x * 374761 + y * 668265 + s * 9176) ^ ((x + 31 * y) << 3)) & 65535];
/** bruit de valeur périodique : px/py = période en cellules */
export function pnoise(x: number, y: number, px: number, py = px, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = (a: number, p: number) => ((a % p) + p) % p;
  const x0 = m(xi, px), x1 = m(xi + 1, px), y0 = m(yi, py), y1 = m(yi + 1, py);
  const a = h2(x0, y0, s), b = h2(x1, y0, s), c = h2(x0, y1, s), d = h2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, p: number, oct = 4, s = 0) { let a = .5, r = 0, t = 0; for (let i = 0; i < oct; i++) { r += a * pnoise(x, y, p, p, s + i); t += a; a *= .5; x *= 2; y *= 2; p *= 2; } return r / t; }
export type RGB = [number, number, number];
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a: RGB, b: RGB, t: number): RGB => { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const ramp = (stops: [number, RGB][], t: number): RGB => { if (t <= stops[0][0]) return stops[0][1]; for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])); return stops[stops.length - 1][1]; };
export interface Pass { n: number; len: [number, number]; w: [number, number]; bristles?: number; dir: (x: number, y: number) => number; jitter?: number; color: (x: number, y: number, r: number) => RGB; alpha?: number; vary?: number; keep?: (x: number, y: number) => boolean }
export function paint(W: number, Hh: number, base: string, passes: Pass[], seed = 1, wrap = true) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = base; g.fillRect(0, 0, W, Hh); g.lineCap = 'round'; g.lineJoin = 'round';
  const R = rng(seed);
  for (const p of passes) {
    const B = p.bristles ?? 5, vary = p.vary ?? 14;
    for (let i = 0; i < p.n; i++) {
      const x0 = R() * W, y0 = R() * Hh; const keep = !p.keep || p.keep(x0, y0); const r = R();
      const L = p.len[0] + R() * (p.len[1] - p.len[0]), w = p.w[0] + R() * (p.w[1] - p.w[0]); const j = (R() - .5) * (p.jitter ?? .3); const flip = R() < .5 ? Math.PI : 0;
      if (!keep) continue;
      const col = p.color(x0, y0, r); const steps = Math.max(3, Math.min(9, (L / 14) | 0));
      const pts: number[] = [x0, y0]; let x = x0, y = y0, ang = 0;
      for (let s = 0; s < steps; s++) { ang = p.dir(x, y) + j + flip; x += Math.cos(ang) * L / steps; y += Math.sin(ang) * L / steps; pts.push(x, y); }
      const nx = -Math.sin(ang), ny = Math.cos(ang); const pad = L + w; const ox = [0], oy = [0];
      if (wrap) { if (x0 < pad) ox.push(W); if (x0 > W - pad) ox.push(-W); if (y0 < pad) oy.push(Hh); if (y0 > Hh - pad) oy.push(-Hh); }
      g.globalAlpha = p.alpha ?? .9;
      for (let b = 0; b < B; b++) {
        const o = B === 1 ? 0 : (b / (B - 1) - .5) * w, v = (R() - .5) * 2 * vary, s0 = R() < .35 ? 1 : 0, s1 = steps - (R() < .4 ? 1 : 0);
        g.strokeStyle = `rgb(${col[0] + v | 0},${col[1] + v * .9 | 0},${col[2] + v * .8 | 0})`; g.lineWidth = B === 1 ? w : w / B * 1.7;
        for (const dx of ox) for (const dy of oy) { g.beginPath(); g.moveTo(pts[s0 * 2] + nx * o + dx, pts[s0 * 2 + 1] + ny * o + dy); for (let s = s0 + 1; s <= s1; s++) g.lineTo(pts[s * 2] + nx * o + dx, pts[s * 2 + 1] + ny * o + dy); g.stroke(); }
      }
    }
  }
  g.globalAlpha = 1; return c;
}
