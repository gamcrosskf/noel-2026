// @ts-nocheck
// Son 100 % synthétisé. Rien ne démarre avant un geste (règle des navigateurs mobiles).
export class Sfx {
  c: AudioContext | null = null; out!: GainNode; rev!: ConvolverNode; nb!: AudioBuffer; muted = false; note = 0; wind!: GainNode;
  // petite ritournelle originale : tourner la boîte la déroule, comme une aiguille sur un sillon
  tune = [0, 4, 7, 11, 9, 7, 4, 2, 0, 4, 9, 12, 11, 7, 9, 4, 5, 9, 12, 16, 14, 12, 9, 7];
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .55; const doux = c.createBiquadFilter(); doux.type = 'lowpass'; doux.frequency.value = 3800; doux.Q.value = .5; const lim = c.createDynamicsCompressor(); this.out.connect(doux).connect(lim).connect(c.destination);
    const L = c.sampleRate * 2, b = this.nb = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1; const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .22; this.rev.connect(rg).connect(this.out);
    const w = c.createBufferSource(); w.buffer = b; w.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = .7; this.wind = c.createGain(); this.wind.gain.value = .05; w.connect(f).connect(this.wind).connect(this.out); w.start();
  }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .55, this.c.currentTime, .05); }
  recents: [number, number][] = [];
  /** Garde-fou contre le « gling-gling » : aigus adoucis, pas de note répétée en rafale. */
  filtre(f: number, t: number) { this.recents = this.recents.filter(([, u]) => t - u < .12); if (this.recents.length >= 6 || this.recents.some(([h, u]) => Math.abs(h / f - 1) < .03 && t - u < .09)) return false; this.recents.push([f, t]); return true; }
  tone(f: number, d: number, g: number, type: OscillatorType = 'sine', at = 0, f2 = f, wet = .5) { const c = this.c; if (!c) return; const t = c.currentTime + at; if (!this.filtre(f, t)) return; if (f > 900) g *= Math.pow(900 / f, 1.2); const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d * .6); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .004); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(this.out); if (wet) { const s = c.createGain(); s.gain.value = wet; a.connect(s).connect(this.rev); } o.start(t); o.stop(t + d + .05); }
  noise(d: number, g: number, f: number, q = 1, at = 0, type: BiquadFilterType = 'bandpass') { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.nb; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(a).connect(this.out); a.connect(this.rev); s.start(t, Math.random()); s.stop(t + d); }
  box(f: number, at = 0, g = .16) { this.tone(f, 1.3, g, 'sine', at, f, .35); this.tone(f * 2, .45, g * .14, 'sine', at, f * 2, .2); }
  dernierPas = 0;
  /** Tourner la boîte déroule la ritournelle, une octave plus bas et pas plus d'une note toutes les 0,22 s. */
  step() { const c = this.c; if (!c || c.currentTime - this.dernierPas < .22) return; this.dernierPas = c.currentTime; const n = this.tune[this.note++ % this.tune.length]; this.box(261.63 * 2 ** (n / 12), 0, .07); }
  tick(at = 0, g = .16) { this.noise(.03, g * .55, 1500 + Math.random() * 300, 2, at); this.tone(260, .05, g * .45, 'triangle', at, 160, 0); }
  knock() { this.tone(150, .18, .55, 'sine', 0, 78, .3); this.noise(.06, .3, 720, 1.4); this.tone(310, .07, .16, 'triangle', .004, 200); }
  thump() { this.tone(95, .4, .8, 'sine', 0, 38, .5); this.noise(.3, .28, 300, .6, 0, 'lowpass'); }
  snow() { this.noise(.22, .16, 1100, .6); this.noise(.12, .1, 3000, .7, .03); }
  ice() { this.noise(.22, .14, 1600, .8, 0, 'lowpass'); this.noise(.08, .08, 2400, 1.5, .05); this.tone(520, .25, .04, 'sine', .02, 380, .3); }
  bell(i: number) { const f = [392, 329.63, 523.25][i]; for (const [k, g, d] of [[1, .2, 2.4], [2.01, .12, 1.7], [2.76, .08, 1.1], [5.4, .04, .5]]) this.tone(f * k, d, g); }
  mrr() { this.tone(430, .20, .07, 'triangle', 0, 720, .4); this.tone(860, .16, .025, 'sine', .01, 1380, .4); }
  purr() { for (let i = 0; i < 34; i++) this.noise(.035, .09 * Math.sin((i + 1) / 35 * 3.14), 170, 1.2, i * .045, 'lowpass'); }
  shutter() { this.noise(.02, .3, 2600, 1); this.noise(.03, .26, 1600, 1.5, .075); }
  whoosh() { const c = this.c; if (!c) return; this.noise(.9, .12, 900, .5); this.tone(380, .9, .05, 'sine', 0, 1500); }
  open() { [0, 4, 7, 12].forEach((n, i) => this.box(196 * 2 ** (n / 12), i * .11, .14)); }
  light() { this.noise(.3, .16, 600, .6, 0, 'lowpass'); [0, 7].forEach((n, i) => this.box(261.63 * 2 ** (n / 12), i * .09, .11)); }
}
