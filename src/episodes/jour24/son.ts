import type { Monde } from '@/monde/monde';

type Partiel = [ratio: number, gain: number, decay: number];
// Timbres feutrés : peu de partiels, aigus vite éteints. Rien ne doit tinter.
const BOIS: Partiel[] = [[1, 1, 0.08], [2.4, 0.25, 0.04]];
const FEUTRE: Partiel[] = [[1, 1, 0.9], [2, 0.18, 0.45], [3, 0.06, 0.2]];
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const r = (a: number, b: number) => a + Math.random() * (b - a);
const varie = (x: number, p = 0.04) => x * (1 + r(-p, p));
const PENTA = [0, 2, 4, 7, 9, 12];

/**
 * Sons du pli 4, synthétisés sur le contexte audio du monde (même sortie, même sourdine).
 * Règle de la maison : un son discret par geste, jamais un par cran ni par image, des fréquences
 * basses passées dans un filtre doux ; un vrai son seulement pour une vraie réussite.
 */
export function sons(m: Monde) {
  const s = m.sfx as unknown as { c: AudioContext | null; out: GainNode; rev: ConvolverNode; nb: AudioBuffer };
  /** Une voix : filtre passe-bas (rien de cristallin), panoramique, un peu de réverbération. */
  const voix = (t: number, vie: number, pan = 0, humide = 0.2, coupe = 1600) => {
    const c = s.c!, f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), w = c.createGain();
    f.type = 'lowpass';
    f.frequency.value = coupe;
    f.Q.value = 0.5;
    p.pan.value = Math.max(-0.6, Math.min(0.6, pan));
    w.gain.value = humide;
    g.connect(f);
    f.connect(p);
    p.connect(s.out);
    p.connect(w);
    w.connect(s.rev);
    setTimeout(() => { p.disconnect(); w.disconnect(); }, (t - c.currentTime + vie + 0.3) * 1000);
    return g;
  };
  const modal = (o: AudioNode, t: number, f: number, ps: Partiel[], gain = 1, attaque = 0.006) => {
    const c = s.c!;
    for (const [k, a, d] of ps) {
      const fr = f * k * r(0.997, 1.003);
      if (fr > 2400) continue;
      const osc = c.createOscillator(), g = c.createGain();
      osc.frequency.value = fr;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a * gain, t + attaque);
      g.gain.exponentialRampToValueAtTime(0.00005, t + attaque + d);
      osc.connect(g);
      g.connect(o);
      osc.start(t);
      osc.stop(t + attaque + d + 0.02);
    }
  };
  const bruit = (o: AudioNode, t: number, q: { type?: BiquadFilterType; f: number; f2?: number; q?: number; dur: number; gain: number; attaque?: number }) => {
    const c = s.c!, src = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), at = q.attaque ?? 0.004;
    src.buffer = s.nb;
    src.loop = true;
    b.type = q.type ?? 'bandpass';
    b.Q.value = q.q ?? 0.8;
    b.frequency.setValueAtTime(q.f, t);
    if (q.f2) b.frequency.exponentialRampToValueAtTime(q.f2, t + at + q.dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(q.gain, t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + q.dur);
    src.connect(b);
    b.connect(g);
    g.connect(o);
    src.start(t, Math.random() * 1.5);
    src.stop(t + at + q.dur + 0.02);
  };
  const coup = (o: AudioNode, t: number, f0: number, f1: number, dur: number, gain: number) => {
    const c = s.c!, osc = c.createOscillator(), g = c.createGain();
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(o);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };
  /** Dernier passage de chaque recette : une même recette ne se répète pas en rafale. */
  const derniers = new Map<string, number>();
  const jouer = (nom: string, ecart: number, f: (t: number) => void, retard = 0) => {
    if (!s.c || s.c.state === 'closed') return;
    const t = s.c.currentTime + retard;
    if (t - (derniers.get(nom) ?? -9) < ecart) return;
    derniers.set(nom, t);
    f(t);
  };

  return {
    /** Prise d'une lanterne : un petit « tac » de bois, rien de plus (aucun son par cran). */
    cran: (_h = 0) => jouer('cran', 0.25, (t) => {
      const o = voix(t, 0.2, 0, 0.05, 1200);
      modal(o, t, varie(330), BOIS, 0.07);
    }),
    /** Lanterne lâchée : le fil se tend, une corde grave. p = hauteur 0..1. */
    pince: (p: number) => jouer('pince', 0.2, (t) => {
      const o = voix(t, 0.7, 0, 0.2, 900);
      modal(o, t, varie(110 + p * 55, 0.02), [[1, 1, 0.35], [2, 0.3, 0.18]], 0.09);
    }),
    /** Repères qui s'allument : une seule note douce par geste. */
    repere: (k: number, retard = 0) => jouer('repere', 0.35, (t) => {
      const o = voix(t, 1.2, 0, 0.35, 1100);
      modal(o, t, midi(60 + PENTA[Math.max(0, Math.min(5, k % 6))]!), FEUTRE, 0.05, 0.02);
    }, retard),
    /** La lanterne se range sous son capuchon : un « toc » de laiton feutré, la flamme soufflée. */
    eteindre: () => jouer('eteindre', 0.2, (t) => {
      const o = voix(t, 0.6, 0, 0.18, 1000);
      coup(o, t, 190, 120, 0.14, 0.16);
      modal(o, t, varie(240), [[1, 1, 0.22], [2.7, 0.15, 0.08]], 0.06);
      bruit(o, t + 0.05, { f: 700, f2: 300, q: 0.6, dur: 0.3, gain: 0.05, attaque: 0.02 });
    }),
    /** Lanterne qui se rallume : une bouffée chaude. */
    allumer: () => jouer('allumer', 0.3, (t) => {
      const o = voix(t, 0.5, 0, 0.2, 900);
      bruit(o, t, { f: 250, f2: 600, q: 0.6, dur: 0.2, gain: 0.06, attaque: 0.04 });
    }),
    /** Non, pas là : deux petits coups de bois descendants. */
    refus: () => jouer('refus', 0.3, (t) => {
      const o = voix(t, 0.4, 0, 0.1, 1000), f = varie(180);
      modal(o, t, f, BOIS, 0.16);
      modal(o, t + 0.09, f * 0.84, BOIS, 0.13);
    }),
    /** Petit « ploc » : quelque chose s'offre. */
    ploc: (p = 0) => jouer('ploc', 0.15, (t) => {
      const c = s.c!, o = voix(t, 0.4, 0, 0.2, 1000), k = 2 ** (p / 24), osc = c.createOscillator(), g = c.createGain(), f = varie(200 * k, 0.03);
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.8, t + 0.08);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(g);
      g.connect(o);
      osc.start(t);
      osc.stop(t + 0.16);
    }),
    /** Obturateur : rideau, miroir, rideau, assourdis. */
    declic: () => jouer('declic', 0.15, (t) => {
      const o = voix(t, 0.4, 0, 0.15, 1400);
      bruit(o, t, { f: 1200, q: 1, dur: 0.015, gain: 0.18 });
      coup(o, t + 0.006, 170, 80, 0.06, 0.16);
      bruit(o, t + 0.06, { f: 900, q: 1, dur: 0.02, gain: 0.14 });
    }),
    /** Cliquet : seulement à la prise du geste, jamais à chaque cran. */
    cliquet: (_p = 0) => jouer('cliquet', 0.3, (t) => {
      const o = voix(t, 0.15, 0, 0.05, 1200);
      bruit(o, t, { f: 900, q: 1.5, dur: 0.012, gain: 0.1 });
    }),
    /** Bois en butée, un tiroir qui s'arrête. */
    butee: (p = 1) => jouer('butee', 0.15, (t) => {
      const o = voix(t, 0.4, 0, 0.2, 800);
      coup(o, t, 110, 55, 0.16, 0.18 * p);
      modal(o, t, varie(200), BOIS, 0.1 * p);
    }),
    /** Frottement de bois qui coulisse. */
    coulisse: (d = 0.5) => jouer('coulisse', 0.3, (t) => {
      const o = voix(t, d + 0.2, 0, 0.15, 1100);
      bruit(o, t, { f: 500, f2: 750, q: 1.2, dur: d, gain: 0.05, attaque: 0.06 });
    }),
    /** Clapotis dans le bac. p = force. */
    clapotis: (p = 0.5) => jouer('clapotis', 0.45, (t) => {
      const o = voix(t, 0.5, r(-0.2, 0.2), 0.25, 1200);
      for (let i = 0; i < 3; i++) bruit(o, t + i * r(0.03, 0.07), { f: r(400, 800), f2: r(700, 1100), q: r(2, 4), dur: r(0.04, 0.09), gain: 0.025 + p * 0.035 });
    }),
    /** Papier qu'on manipule. */
    papier: () => jouer('papier', 0.25, (t) => {
      const o = voix(t, 0.3, r(-0.2, 0.2), 0.08, 1800);
      for (let i = 0; i < 2; i++) bruit(o, t + i * r(0.02, 0.05), { f: r(1000, 1500), q: 0.7, dur: r(0.03, 0.06), gain: r(0.03, 0.05) });
    }),
    /** Pince à linge : un clac de bois. */
    pince_linge: () => jouer('pince_linge', 0.2, (t) => {
      const o = voix(t, 0.25, r(-0.2, 0.2), 0.1, 1100);
      modal(o, t, varie(420), BOIS, 0.12);
    }),
    /** Mise au point trouvée : une note ronde et basse. */
    net: () => jouer('net', 0.5, (t) => {
      const o = voix(t, 1.4, 0, 0.4, 1000);
      modal(o, t, midi(67), FEUTRE, 0.07, 0.02);
    }),
    /** Gravure : un seul frottement doux pour tout le tirage. */
    graver: (_k = 0) => jouer('graver', 1.2, (t) => {
      const o = voix(t, 1, 0, 0.3, 1200);
      bruit(o, t, { f: 900, f2: 600, q: 1.2, dur: 0.6, gain: 0.04, attaque: 0.1 });
      modal(o, t + 0.25, midi(64), FEUTRE, 0.05, 0.03);
    }),
    /** Souffle de vent : les nuages passent. */
    vent: (d = 3) => jouer('vent', 1, (t) => {
      const o = voix(t, d + 0.5, 0, 0.4, 900);
      bruit(o, t, { f: 220, f2: 600, q: 0.6, dur: d, gain: 0.16, attaque: d * 0.35 });
    }),
    /** Le verre se dissout : un souffle, pas de tintement. */
    fondre: () => jouer('fondre', 1, (t) => {
      const o = voix(t, 2, 0, 0.5, 900);
      bruit(o, t, { f: 300, f2: 800, q: 0.6, dur: 1.2, gain: 0.05, attaque: 0.4 });
    }),
    /** Vraie réussite : un accord chaud, grave, quatre notes posées. */
    accord: () => jouer('accord', 1.5, (t) => {
      const o = voix(t, 3, 0, 0.6, 1100);
      [48, 55, 60, 64].forEach((n, i) => modal(o, t + i * 0.09, midi(n), FEUTRE.map(([a, b, d]) => [a, b, d * 2.2] as Partiel), 0.07, 0.03));
    }),
    /** Bouderie : un « hmpf » nasal. */
    hmpf: () => jouer('hmpf', 0.4, (t) => {
      const c = s.c!, o = voix(t, 0.4, 0, 0.1, 900), osc = c.createOscillator(), g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(130, t + 0.22);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(g);
      g.connect(o);
      osc.start(t);
      osc.stop(t + 0.3);
      bruit(o, t + 0.02, { f: 500, q: 0.8, dur: 0.12, gain: 0.03 });
    }),
  };
}
export type Sons = ReturnType<typeof sons>;
