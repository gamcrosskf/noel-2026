import type { Monde } from '@/monde/monde';

/**
 * Sons du pli 5, synthétisés sur le contexte du monde (rien ne démarre avant un geste).
 * Chaque répétition varie un peu : hauteur ±3 %, volume ±10 %.
 * Règle d'oreille : du bois et du feutre, graves et courts ; rien de cristallin. Un son discret par geste,
 * un vrai son seulement pour une vraie réussite. Tout passe par un passe-bas doux.
 */
const varier = (x: number, p = 0.03) => x * (1 + (Math.random() * 2 - 1) * p);
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

export function sons(m: Monde) {
  const sfx = m.sfx as unknown as { c: AudioContext | null; out: GainNode; rev: ConvolverNode; nb: AudioBuffer; muted: boolean };
  const ctx = () => (sfx.c && sfx.c.state !== 'closed' ? sfx.c : null);
  /** Bus du pli : un peu plus bas que le reste, aigus coupés. */
  let bus: GainNode | null = null;
  const sortie = (c: AudioContext) => {
    if (!bus || bus.context !== c) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 2000; f.Q.value = 0.5;
      bus = c.createGain(); bus.gain.value = 0.7;
      bus.connect(f).connect(sfx.out);
    }
    return bus;
  };

  /** Une voix : partiels qui s'éteignent chacun à leur rythme. */
  const modal = (f: number, parts: [number, number, number][], g: number, at = 0, wet = 0.35, pan = 0) => {
    const c = ctx();
    if (!c) return;
    const t = c.currentTime + at, out = c.createGain(), p = c.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    out.gain.value = varier(g, 0.1);
    out.connect(p).connect(sortie(c));
    if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w).connect(sfx.rev); }
    let fin = 0;
    for (const [r, a, d] of parts) {
      if (f * r > 2400) continue;
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(a, t + 0.003);
      e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(out);
      o.start(t);
      o.stop(t + d + 0.05);
      fin = Math.max(fin, d);
    }
    setTimeout(() => { out.disconnect(); p.disconnect(); }, (at + fin + 0.4) * 1000);
  };
  const bruit = (d: number, g: number, f: number, q = 1, at = 0, type: BiquadFilterType = 'bandpass', f2?: number) => {
    const c = ctx();
    if (!c) return;
    const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain();
    s.buffer = sfx.nb;
    b.type = type;
    b.frequency.setValueAtTime(f, t);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    b.Q.value = q;
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + 0.01);
    a.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(a).connect(sortie(c));
    s.start(t, Math.random());
    s.stop(t + d + 0.02);
  };
  const BOIS: [number, number, number][] = [[1, 0.5, 0.12], [2.4, 0.22, 0.07], [4.1, 0.1, 0.04]];
  /** Marimba feutré : fondamentale ronde, à peine un partiel. */
  const FEUTRE: [number, number, number][] = [[1, 0.4, 0.4], [3.9, 0.04, 0.06]];
  /** Piano doux, pour la musique et les vraies réussites. */
  const DOUX: [number, number, number][] = [[1, 0.32, 1.8], [2, 0.07, 0.7]];
  /** Ramène une note dans le médium (pas au-dessus du la 4). */
  const grave = (n: number) => { while (n > 69) n -= 12; return n; };

  // ── ronron continu, en trois paliers
  let ronron: { g: GainNode; o: OscillatorNode; lfo: OscillatorNode } | null = null;
  const ronronner = (niveau: number) => {
    const c = ctx();
    if (!c) return;
    if (!ronron && niveau > 0) {
      const g = c.createGain(), o = c.createOscillator(), f = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), s = c.createBufferSource();
      s.buffer = sfx.nb; s.loop = true;
      o.type = 'sawtooth'; o.frequency.value = 48;
      f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.8;
      lfo.frequency.value = 25; am.gain.value = 0;
      const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(am.gain);
      const sg = c.createGain(); sg.gain.value = 0.35;
      o.connect(f); s.connect(sg).connect(f); f.connect(am).connect(g).connect(sfx.out);
      g.gain.value = 0;
      o.start(); lfo.start(); s.start();
      ronron = { g, o, lfo };
    }
    if (ronron) ronron.g.gain.setTargetAtTime(Math.min(1, niveau) * 0.22, c.currentTime, 0.25);
  };

  // ── musique du final : valse originale, boîte à musique et nappe
  let musique: { stop(): void } | null = null;
  // Mélodie (demi-tons au-dessus de do 4), 16 mesures à trois temps ; -1 = silence.
  const MEL = [
    [64, -1, 67], [72, -1, 71], [69, 67, -1], [64, -1, -1],
    [65, -1, 69], [74, -1, 72], [71, 69, 67], [67, -1, -1],
    [64, -1, 67], [72, -1, 76], [74, 72, 69], [72, -1, 71],
    [69, 65, 67], [71, 74, 72], [67, 64, 62], [60, -1, -1],
  ];
  const BASSE = [48, 45, 41, 48, 41, 43, 43, 43, 48, 45, 41, 45, 41, 43, 43, 48];
  const ACC = [[64, 67], [64, 69], [65, 69], [64, 67], [65, 69], [65, 71], [65, 71], [62, 71], [64, 67], [64, 69], [65, 69], [64, 69], [65, 69], [65, 71], [65, 71], [64, 67]];
  const jouer = (tempo = 0.42) => {
    const c = ctx();
    if (!c || musique) return;
    let pas = 0, vivant = true;
    const bus = c.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(1, c.currentTime, 0.8);
    bus.connect(sortie(c));
    const note = (f: number, d: number, g: number, at: number, timbre: 'boite' | 'nappe' | 'basse') => {
      const t = c.currentTime + at;
      if (timbre === 'boite') { for (const [r, a, dd] of DOUX) { const o = c.createOscillator(), e = c.createGain(); o.frequency.value = f * r; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dd * 1.4); o.connect(e).connect(bus); const w = c.createGain(); w.gain.value = 0.5; e.connect(w).connect(sfx.rev); o.start(t); o.stop(t + dd * 1.4 + 0.05); } return; }
      const o = c.createOscillator(), e = c.createGain(), fl = c.createBiquadFilter();
      o.type = timbre === 'nappe' ? 'triangle' : 'sine';
      o.frequency.value = f;
      fl.type = 'lowpass'; fl.frequency.value = timbre === 'nappe' ? 900 : 420;
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(g, t + (timbre === 'nappe' ? 0.35 : 0.02));
      e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(fl).connect(e).connect(bus);
      o.start(t);
      o.stop(t + d + 0.05);
    };
    const avancer = () => {
      if (!vivant) return;
      const mesure = Math.floor(pas / 3) % 16, temps = pas % 3, n = MEL[mesure]![temps]!;
      if (n >= 0) note(midi(n), 1.4, 0.13, 0, 'boite');
      if (temps === 0) { note(midi(BASSE[mesure]!), tempo * 3, 0.15, 0, 'basse'); for (const a of ACC[mesure]!) note(midi(a - 12), tempo * 3.2, 0.035, 0.02, 'nappe'); }
      pas++;
      setTimeout(avancer, tempo * 1000);
    };
    avancer();
    musique = {
      stop() {
        vivant = false;
        bus.gain.setTargetAtTime(0, c.currentTime, 0.6);
        setTimeout(() => bus.disconnect(), 4000);
      },
    };
  };

  return {
    /** Cran d'un socle : « toc » de bois, sourd ; la note bouge à peine avec le cran. */
    cran(k: number) { modal(varier(120 * 2 ** ((k % 8) / 24)), BOIS, 0.22, 0, 0.1); bruit(0.03, 0.04, 900, 1.5); },
    /** Petit « pom » feutré (une pièce prise, posée) ; l'argument reste une note, ramenée dans le grave. */
    tinter(n = 76, g = 0.12, at = 0) { modal(midi(grave(n) - 12), FEUTRE, g * 0.6, at, 0.25, (Math.random() - 0.5) * 0.5); },
    note(n: number, g = 0.14, at = 0) { modal(midi(grave(n)), DOUX, g * 0.7, at, 0.4); },
    /** Une vraie réussite : accord chaud, posé, une seule fois. */
    reussite(at = 0) { for (const [i, n] of [48, 55, 60, 64].entries()) modal(midi(n), DOUX, 0.12, at + i * 0.07, 0.45); },
    bois(at = 0, g = 0.45) { modal(varier(140), BOIS, g * 0.55, at, 0.15); bruit(0.05, g * 0.25, 700, 1.4, at); },
    chainette() { bruit(0.14, 0.06, 1100, 1.2); for (let i = 0; i < 3; i++) modal(varier(520, 0.1), [[1, 0.04, 0.05]], 0.4, i * 0.035, 0.1); },
    declic() { bruit(0.025, 0.18, 1300, 2); modal(380, [[1, 0.2, 0.05]], 0.3); },
    /** La lampe s'allume : léger grésillement, puis souffle chaud. */
    lampe() { for (let i = 0; i < 4; i++) bruit(0.03, 0.05, 1600 + Math.random() * 500, 2, i * 0.07 + Math.random() * 0.03); bruit(1.4, 0.05, 400, 0.6, 0.3, 'lowpass', 900); modal(midi(45), [[1, 0.06, 2.2], [2, 0.02, 1.4]], 0.5, 0.3, 0.5); },
    souffle(d = 1.6, g = 0.12) { bruit(d, g * 0.7, 500, 0.5, 0, 'bandpass', 1400); },
    vol() { bruit(0.5, 0.06, 1100, 0.8, 0, 'bandpass', 500); },
    /** Volet du dépliage : bois et papier ; un volet sur deux pose une note grave. */
    volet(i: number) { modal(varier(130 - i * 4), BOIS, 0.28, 0, 0.25); bruit(0.18, 0.05, 1300, 0.7); if (i % 2 === 0) modal(midi([48, 52, 55, 57, 55, 52][(i / 2) % 6]!), DOUX, 0.08, 0.02, 0.5); },
    /** Une patte d'étoile : effleurement, pas de clochette. */
    patte(at = 0) { bruit(0.06, 0.03, 900 + Math.random() * 300, 2, at, 'bandpass'); },
    /** Le globe se pose : verre épais, bas et court. */
    verre() { modal(520, [[1, 0.16, 1.1], [2.32, 0.04, 0.5]], 0.32, 0, 0.6); },
    /** Secousse du globe : eau sourde. */
    eau() { bruit(0.9, 0.1, 340, 0.7, 0, 'lowpass', 150); bruit(0.4, 0.03, 900, 1.2, 0.1, 'bandpass', 600); },
    doigt(at = 0) { bruit(0.1, 0.03, 1200, 1.2, at, 'bandpass', 1600); },
    ronronner,
    musique: jouer,
    couperMusique() { musique?.stop(); musique = null; },
    couper() { ronronner(0); musique?.stop(); musique = null; },
  };
}
export type Sons = ReturnType<typeof sons>;
