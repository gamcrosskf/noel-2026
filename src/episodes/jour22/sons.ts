import type { Monde } from '@/monde/monde';

/** Accès aux briques de synthèse du monde (privées dans sa classe, mais faites pour ça). */
interface Synthe {
  c: AudioContext | null;
  out: GainNode;
  rev: ConvolverNode;
  tone(f: number, d: number, g: number, type?: OscillatorType, at?: number, f2?: number, wet?: number): void;
  noise(d: number, g: number, f: number, q?: number, at?: number, type?: BiquadFilterType): void;
}

const varie = (x: number, k = 0.035) => x * (1 + (Math.random() - 0.5) * 2 * k);
let derniereVibration = 0;
/** Vibration, au plus une toutes les 35 ms. Les iPhone ne vibrent pas : le mouvement suffit. */
export function vibrer(motif: number | number[]): void {
  const t = performance.now();
  if (t - derniereVibration < 35 || !('vibrate' in navigator)) return;
  derniereVibration = t;
  try { navigator.vibrate(motif); } catch { /* refusé hors geste */ }
}

/** Sons du siphon : laiton, verre, braise, vapeur. Chaque répétition varie un peu. */
export function sons(m: Monde) {
  const s = m.sfx as unknown as Synthe;
  const t = (f: number, d: number, g: number, type: OscillatorType = 'sine', at = 0, f2 = f, wet = 0.5) => s.tone(f, d, g, type, at, f2, wet);
  const n = (d: number, g: number, f: number, q = 1, at = 0, type: BiquadFilterType = 'bandpass') => s.noise(d, g, f, q, at, type);
  /** Sifflet de vapeur : sinus avec vibrato et souffle. */
  const sifflet = (f: number, d: number, g: number, at = 0) => {
    const c = s.c;
    if (!c) return;
    const t0 = c.currentTime + at, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), a = c.createGain(), w = c.createGain();
    o.frequency.setValueAtTime(f * 0.94, t0);
    o.frequency.exponentialRampToValueAtTime(f, t0 + 0.18);
    lfo.frequency.value = 5.2 + Math.random();
    lg.gain.value = f * 0.012;
    lfo.connect(lg).connect(o.frequency);
    a.gain.setValueAtTime(0, t0);
    a.gain.linearRampToValueAtTime(g, t0 + 0.12);
    a.gain.setValueAtTime(g, t0 + d * 0.6);
    a.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    w.gain.value = 0.5;
    o.connect(a).connect(s.out);
    a.connect(w).connect(s.rev);
    o.start(t0); lfo.start(t0);
    o.stop(t0 + d + 0.05); lfo.stop(t0 + d + 0.05);
    n(d * 0.8, g * 0.6, f * 2.2, 2.5, at);
  };
  return {
    /** Cran de volant : la note monte à chaque cran. */
    cran(k: number) { n(0.025, 0.07, varie(1300, 0.1), 2); t(varie(300 * 2 ** ((k % 4) / 12)), 0.05, 0.04, 'triangle', 0, 220, 0); },
    prise() { t(varie(190), 0.22, 0.035, 'sawtooth', 0, 150, 0.2); n(0.05, 0.05, 1400, 2); },
    vanne() { t(varie(150), 0.22, 0.45, 'sine', 0, 72, 0.3); n(0.08, 0.22, 900, 1.4); t(320, 0.08, 0.12, 'triangle', 0.005, 200); },
    glouglou(duree = 1.2, aigu = 1) {
      for (let i = 0; i < 11; i++) { const f = varie(330 + Math.random() * 380, 0) * aigu; t(f, 0.07, 0.05, 'sine', (i / 11) * duree + Math.random() * 0.05, f * 1.9, 0.4); }
      n(duree, 0.03, 500, 0.6, 0, 'lowpass');
    },
    /** Verre frappé : plus le ballon est plein, plus la note est grave. */
    verre(niveau: number, at = 0) { const f = 640 - niveau * 30; t(f, 0.9, 0.045, 'sine', at, f, 0.3); t(f * 2.76, 0.3, 0.008, 'sine', at, f * 2.76, 0.1); },
    tss() { n(0.45, 0.07, 1800, 0.6, 0, 'lowpass'); n(0.16, 0.04, 1200, 1.5); },
    rallumer(i = 0) { n(0.35, 0.12, 700, 0.6, i * 0.09); t(varie(260), 0.3, 0.04, 'triangle', i * 0.09, 520, 0.3); },
    pfff() { n(0.55, 0.13, 650, 0.5, 0, 'lowpass'); n(0.3, 0.05, 2400, 0.8, 0.05); },
    bouchon() { t(varie(500), 0.07, 0.16, 'sine', 0, 220, 0.2); n(0.6, 0.06, 1200, 0.6, 0.05); t(190, 0.5, 0.03, 'sine', 0.06, 420, 0.4); },
    refus() { m.sfx.tick(0, 0.1); m.sfx.tick(0.06, 0.1); t(110, 0.2, 0.15, 'triangle', 0.02, 90, 0.1); },
    chaine() {
      for (let i = 0; i < 6; i++) { n(0.02, 0.07, varie(1100, 0.2), 2, i * 0.06); t(varie(300 + i * 12), 0.03, 0.025, 'triangle', i * 0.06, 220, 0); }
      n(1.3, 0.07, 600, 0.5, 0.3); t(220, 1.2, 0.03, 'sine', 0.3, 520, 0.6);
    },
    clochette(k: number, at = 0) { const f = k === 4 ? 659.25 : 783.99; for (const [q, g, d] of [[1, 0.11, 1.8], [2.01, 0.035, 1.0], [2.76, 0.015, 0.6]] as const) t(f * q, d, g, 'sine', at, f * q, 0.35); },
    petale(i: number, at = 0) { const f = 261.63 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][i % 8]! / 12); t(f, 0.6, 0.04, 'sine', at, f, 0.3); },
    soupir() { n(0.9, 0.06, 480, 0.7, 0, 'lowpass'); t(420, 0.7, 0.03, 'sine', 0.05, 240, 0.5); },
    bulle() { const f = varie(380, 0.3); t(f, 0.06, 0.03, 'sine', 0, f * 1.8, 0.2); },
    volet(fin = false) { if (fin) { m.sfx.knock(); return; } t(varie(240), 0.35, 0.05, 'triangle', 0, 360, 0.3); n(0.3, 0.06, 1200, 0.8); },
    sifflet,
    /** Les ballons chantent en vapeur : un accord qui s'empile. */
    choeur() { [392, 493.88, 587.33, 783.99, 659.25].forEach((f, i) => sifflet(f, 2.4 - i * 0.12, 0.05, i * 0.28)); },
    plop() { t(varie(240), 0.25, 0.25, 'sine', 0, 520, 0.4); n(0.2, 0.08, 900, 0.8); },
    secoue() { for (let i = 0; i < 4; i++) n(0.04, 0.05, varie(900, 0.3), 1.5, i * 0.08); },
  };
}
export type Sons = ReturnType<typeof sons>;
