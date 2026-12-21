import type { Monde } from '@/monde/monde';
import { BASSE, MELODIE } from './regles';

type Partiel = [ratio: number, gain: number, decay: number];
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const r = (a: number, b: number) => a + Math.random() * (b - a);
const vary = (x: number, p = 0.05) => x * r(1 - p, 1 + p);

/** Une voix par disque : la même note, quatre matières. Le socle est en bois. */
const VOIX: Partiel[][] = [
  [[1, 1, 0.5], [3.98, 0.18, 0.12], [9.2, 0.04, 0.03]], // socle : marimba
  [[1, 1, 1.1], [2, 0.16, 0.5], [6.27, 0.2, 0.12], [13.1, 0.05, 0.04]], // vague : lame de boîte à musique
  [[1, 1, 1.3], [3.98, 0.16, 0.22], [9.2, 0.05, 0.05]], // lune : vibraphone
  [[1, 1, 0.9], [2.01, 0.3, 0.5], [3.02, 0.12, 0.2], [5.4, 0.05, 0.08]], // plume : clochette
  [[1, 1, 0.8], [2, 0.5, 0.4], [3, 0.3, 0.25], [4.1, 0.15, 0.1]], // soleil : cuivre
];
const WOOD: Partiel[] = [[1, 1, 0.09], [2.57, 0.45, 0.05], [4.2, 0.22, 0.03]];
const BELL: Partiel[] = [[1, 1, 1.5], [2, 0.35, 1.0], [2.99, 0.3, 0.7], [4.2, 0.18, 0.4], [5.43, 0.1, 0.25]];

/** Son du pli 3, synthétisé sur le contexte du monde (le bouton son le coupe aussi). */
export function creerSon(m: Monde) {
  let bruit: AudioBuffer | null = null;
  const ctx = () => m.sfx.c;
  const voix = (t: number, vie: number, pan = 0, wet = 0.3) => {
    const c = ctx()!, g = c.createGain(), p = c.createStereoPanner(), w = c.createGain();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    w.gain.value = wet;
    g.connect(p).connect(m.sfx.out);
    p.connect(w).connect(m.sfx.rev);
    setTimeout(() => { p.disconnect(); w.disconnect(); }, (t - c.currentTime + vie + 0.3) * 1000);
    return g;
  };
  const modal = (o: AudioNode, t: number, f: number, ps: Partiel[], gain = 1, attaque = 0.0015) => {
    const c = ctx()!;
    for (const [k, a, d] of ps) {
      const fr = f * k * r(0.997, 1.003);
      if (fr > 15000) continue;
      const osc = c.createOscillator(), g = c.createGain();
      osc.frequency.value = fr;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a * gain, t + attaque);
      g.gain.exponentialRampToValueAtTime(0.00005, t + attaque + d);
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + attaque + d + 0.03);
    }
  };
  const souffle = (o: AudioNode, t: number, x: { type?: BiquadFilterType; f: number; f2?: number; q?: number; dur: number; gain: number; attaque?: number }) => {
    const c = ctx()!;
    if (!bruit) {
      bruit = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = bruit.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), at = x.attaque ?? 0.001;
    s.buffer = bruit;
    s.loop = true;
    b.type = x.type ?? 'bandpass';
    b.Q.value = x.q ?? 1;
    b.frequency.setValueAtTime(x.f, t);
    if (x.f2) b.frequency.exponentialRampToValueAtTime(x.f2, t + at + x.dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(x.gain, t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + x.dur);
    s.connect(b).connect(g).connect(o);
    s.start(t, Math.random() * 1.5);
    s.stop(t + at + x.dur + 0.03);
  };
  const coup = (o: AudioNode, t: number, f0: number, f1: number, dur: number, gain: number) => {
    const c = ctx()!, osc = c.createOscillator(), g = c.createGain();
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(o);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  };
  /** Joue seulement si le son a démarré (après un geste). */
  const si = (f: (t: number) => void, dans = 0) => { const c = ctx(); if (c && c.state === 'running') f(c.currentTime + dans); };

  return {
    /** Une dent qui joue : la note de la colonne, la matière du disque (-1 : socle). */
    note(col: number, disque: number, dans = 0, gain = 1) {
      si((t) => {
        const o = voix(t, 1.8, (col - 7.5) * 0.06, 0.4);
        modal(o, t, midi(MELODIE[col]! + (disque === 3 ? -12 : 0)), VOIX[disque + 1]!, 0.13 * gain);
      }, dans);
    },
    /** Deux dents ou plus au même temps : elles plient et grincent. */
    choc(col: number, n: number, dans = 0) {
      si((t) => {
        const o = voix(t, 0.8, (col - 7.5) * 0.06, 0.25), f = midi(MELODIE[col]!);
        for (let i = 0; i < Math.min(n, 3); i++) modal(o, t + i * 0.012, f * 2 ** ((i ? 0.7 : -0.45) / 12), [[1, 1, 0.22], [2.4, 0.4, 0.08]], 0.13);
        coup(o, t, 210, 90, 0.12, 0.35);
        souffle(o, t, { f: 1300, q: 1.5, dur: 0.05, gain: 0.25 });
      }, dans);
    },
    /** Temps vide : un souffle de papier. */
    vide(dans = 0) { si((t) => souffle(voix(t, 0.2, 0, 0.05), t, { type: 'lowpass', f: 1400, dur: 0.03, gain: 0.02 }), dans); },
    /** Cran d'un disque : grattement doux. */
    cran(k = 0) {
      si((t) => {
        const o = voix(t, 0.25, 0, 0.12), f = 620 * (1 + k * 0.04);
        souffle(o, t, { f: vary(1500), q: 1.6, dur: 0.012, gain: 0.12 });
        modal(o, t, vary(f, 0.03), [[1, 1, 0.04], [2.7, 0.5, 0.02], [0.31, 0.8, 0.04]], 0.16);
        souffle(o, t, { f: vary(1800), q: 0.7, dur: 0.06, gain: 0.05, attaque: 0.01 });
      });
    },
    papier() { si((t) => { const o = voix(t, 0.3, 0.2, 0.08); souffle(o, t, { type: 'bandpass', f: 1300, dur: 0.09, gain: 0.05, attaque: 0.02 }); souffle(o, t + 0.05, { f: 2000, q: 1, dur: 0.05, gain: 0.05 }); }); },
    soulever() {
      si((t) => { const o = voix(t, 0.6, 0, 0.25); modal(o, t, vary(520), WOOD, 0.3); souffle(o, t, { f: 600, f2: 1800, q: 1.4, dur: 0.12, gain: 0.12, attaque: 0.03 }); });
    },
    reposer() {
      si((t) => { const o = voix(t, 0.6, 0, 0.25); coup(o, t, 180, 80, 0.12, 0.45); modal(o, t, vary(380), WOOD, 0.35); souffle(o, t, { f: 2400, q: 2, dur: 0.012, gain: 0.2 }); });
    },
    refus() {
      si((t) => {
        const o = voix(t, 0.4, 0, 0.12);
        for (const [d, f] of [[0, 300], [0.11, 250]] as const) { coup(o, t + d, f, f * 0.6, 0.09, 0.4); souffle(o, t + d, { f: 1800, q: 2, dur: 0.012, gain: 0.2 }); }
      });
    },
    /** Les disques tombent l'un sur l'autre. */
    empile(i: number) { si((t) => { const o = voix(t, 0.8, 0, 0.3); coup(o, t, 150 - i * 12, 60, 0.2, 0.6); modal(o, t, vary(260 + i * 40), WOOD.map(([a, b, d]) => [a, b, d * 1.6] as Partiel), 0.4); }); },
    aiguille() {
      si((t) => {
        const o = voix(t, 1.2, 0.2, 0.12);
        coup(o, t, 105, 48, 0.17, 0.5);
        souffle(o, t, { f: 1500, q: 1, dur: 0.02, gain: 0.32 });
        souffle(o, t + 0.03, { f: 2800, q: 0.7, dur: 0.3, gain: 0.06 });
        for (let i = 0; i < 9; i++) souffle(o, t + r(0.02, 0.5), { f: r(900, 2400), q: 2, dur: 0.004, gain: r(0.05, 0.12) });
      });
    },
    bras() { si((t) => { const o = voix(t, 0.3, 0.3, 0.12); modal(o, t, vary(520), WOOD, 0.18); souffle(o, t, { f: vary(1500), q: 2, dur: 0.008, gain: 0.14 }); }); },
    craque(dans = 0) { si((t) => souffle(voix(t, 0.1, r(-0.5, 0.5), 0.05), t, { f: r(900, 2600), q: r(1, 4), dur: r(0.001, 0.006), gain: r(0.03, 0.07) }), dans); },
    /** Basse feutrée et accord tenu, sous la mélodie entière. */
    accompagner(temps: number, dans = 0) {
      si((t) => {
        if (temps % 4) return;
        const b = BASSE[temps / 4]!, o = voix(t, 1.4, 0, 0.2);
        modal(o, t, midi(b), [[1, 1, 0.9], [2, 0.42, 0.4], [3, 0.16, 0.2]], 0.24, 0.006);
        for (const n of [b + 12 + 7, b + 24, b + 24 + (temps === 4 || temps === 8 ? 3 : 4)]) modal(o, t + 0.02, midi(n), [[1, 1, 0.9], [2, 0.2, 0.4]], 0.035, 0.04);
      }, dans);
    },
    paillette(i: number, dans = 0) { si((t) => { const o = voix(t, 2, r(-0.5, 0.5), 0.7); modal(o, t, midi(74 + [0, 2, 4, 7, 9, 12, 14, 16][i % 8]!), BELL, 0.13); }, dans); },
    porte() {
      si((t) => {
        const o = voix(t, 3, 0, 0.7);
        souffle(o, t, { f: 300, f2: 2400, q: 1, dur: 0.6, gain: 0.12, attaque: 0.4 });
        [50, 62, 66, 69, 74, 78, 81].forEach((n, i) => modal(o, t + 0.45 + i * 0.05, midi(n), BELL.map(([a, b, d]) => [a, b, d * 1.6] as Partiel), i < 2 ? 0.13 : 0.1));
      });
    },
    ronron() { si((t) => { const o = voix(t, 2, 0, 0.1); for (let i = 0; i < 30; i++) souffle(o, t + i * 0.05, { type: 'lowpass', f: 170, q: 1.2, dur: 0.04, gain: 0.12 * Math.sin(((i + 1) / 31) * Math.PI) }); }); },
    boing() { si((t) => { const o = voix(t, 0.8, 0, 0.3); coup(o, t, 220, 520, 0.35, 0.18); modal(o, t, 330, [[1, 1, 0.3], [2.3, 0.3, 0.15]], 0.12); }); },
  };
}
export type Son = ReturnType<typeof creerSon>;
