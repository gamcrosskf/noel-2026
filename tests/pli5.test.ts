import { describe, expect, it, vi } from 'vitest';
import {
  CRAN_MIROIR, CRAN_SOLUTION, cible, complet, DEPART, echanger, ecart, gagne, imagePiece, message, MESSAGE_PROVISOIRE, MIROIR, NOMS, ombre,
  prochainCoup, relire, retouches, SEUIL, SOLUTION, tourner, type Emplacements, type NomPiece,
} from '../src/episodes/jour25/regles';

// L'exploration exhaustive (98 304 dispositions) prend quelques secondes.
vi.setConfig({ testTimeout: 60_000 });

const permutations = (l: readonly NomPiece[]): NomPiece[][] =>
  l.length <= 1 ? [[...l]] : l.flatMap((n, i) => permutations([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [n, ...p]));

/** Les 98 304 dispositions du script, comptées en bits (ombre réduite de 48 × 130). */
function toutes() {
  const c = cible(), mots = Math.ceil(c.exacte.length / 32);
  const bits = (im: Uint8Array) => { const b = new Uint32Array(mots); im.forEach((v, k) => { if (v) b[k >> 5]! |= 1 << (k & 31); }); return b; };
  const pop = (x: number) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const ex = bits(c.exacte), mi = bits(c.miroir);
  const im = new Map<string, Uint32Array>();
  for (const n of NOMS) for (let k = 0; k < 8; k++) for (let i = 0; i < 4; i++) im.set(`${n}${k}${i}`, bits(imagePiece(n, 45 * k, i)));
  const res: { x: number; m: number; p: NomPiece[]; k: number[] }[] = [];
  const u = new Uint32Array(mots);
  for (const p of permutations(NOMS)) for (let q = 0; q < 4096; q++) {
    const k = [q & 7, (q >> 3) & 7, (q >> 6) & 7, (q >> 9) & 7];
    const a = im.get(`${p[0]}${k[0]}0`)!, b = im.get(`${p[1]}${k[1]}1`)!, cc = im.get(`${p[2]}${k[2]}2`)!, d = im.get(`${p[3]}${k[3]}3`)!;
    let x = 0, m = 0;
    for (let w = 0; w < mots; w++) { u[w] = a[w]! | b[w]! | cc[w]! | d[w]!; x += pop(u[w]! ^ ex[w]!); m += pop(u[w]! ^ mi[w]!); }
    res.push({ x: x / c.aire, m: m / c.aire, p, k });
  }
  return res;
}
const pct = (x: number) => Math.round(x * 1000) / 10;

describe('pli 5 : les ombres', () => {
  const res = toutes();
  const bien = (r: (typeof res)[number]) => r.p[0] === 'disque' && r.p[3] === 'lanterne' && r.k[0] === 2 && r.k[3] === 2;

  it('teste les 98 304 dispositions du script', () => expect(res).toHaveLength(98304));
  it('une seule ombre exacte, plus son miroir', () => {
    expect(res.filter((r) => r.x === 0).map((r) => [r.p, r.k])).toEqual([[SOLUTION, [2, 2, 2, 2]]]);
    expect(res.filter((r) => r.m === 0).map((r) => [r.p, r.k])).toEqual([[MIROIR, [6, 6, 6, 6]]]);
    expect(ecart(SOLUTION, [2, 2, 2, 2]).exacte).toBe(0);
    expect(ecart(MIROIR, [6, 6, 6, 6]).miroir).toBe(0);
    expect(cible().aire).toBe(1809);
  });
  it('mêmes écarts que le script : les 8 meilleures et les 3 meilleures en miroir', () => {
    expect([...res].sort((a, b) => a.x - b.x).slice(0, 8).map((r) => pct(r.x))).toEqual([0, 2.2, 2.3, 2.7, 3, 3.1, 3.4, 3.6]);
    expect([...res].sort((a, b) => a.m - b.m).slice(0, 3).map((r) => pct(r.m))).toEqual([0, 2.2, 2.3]);
    expect(pct(ecart(SOLUTION, [2, 1, 2, 2]).exacte)).toBe(2.2);
  });
  it('à 4 % ou moins : 10 dispositions, toutes dans le bon ordre, queue et tête justes', () => {
    const q = res.filter((r) => r.x <= 0.04);
    expect(q).toHaveLength(10);
    expect(q.every((r) => r.p.join() === SOLUTION.join() && r.k[0] === 2 && r.k[3] === 2)).toBe(true);
    expect(pct(Math.min(...res.filter((r) => r.p.join() !== SOLUTION.join()).map((r) => r.x)))).toBe(4);
  });
  it('à 8 % ou moins : 48 dispositions, disque et lanterne toujours bien posés ; sinon 11,5 % au mieux', () => {
    const q = res.filter((r) => r.x <= SEUIL);
    expect(q).toHaveLength(48);
    expect(q.every(bien)).toBe(true);
    expect(pct(Math.min(...res.filter((r) => !bien(r)).map((r) => r.x)))).toBe(11.5);
    // Le miroir est la même chose, retournée : 96 dispositions gagnent en tout, jamais les deux à la fois.
    expect(res.filter((r) => r.m <= SEUIL)).toHaveLength(48);
    expect(res.filter((r) => gagne(r.p, r.k))).toHaveLength(96);
  });
  it('l’ombre suit la pièce à tout angle, et 0° et 180° sont des miroirs', () => {
    for (const n of NOMS) {
      const a = ombre(n, 0), b = ombre(n, 180), c = ombre(n, 37.5);
      expect(a.length).toBe(192);
      expect(a.map((l) => l.map(([x, y]) => [319 - y!, 319 - x!]).reverse())).toEqual(b);
      expect(c.some((l) => l.length > 0)).toBe(true);
    }
  });
});

describe('pli 5 : les gestes', () => {
  it('chaque geste s’annule : aucun blocage', () => {
    const e: Emplacements = [...DEPART], c = [0, 3, 5, 7];
    const s = echanger(e, c, 0, 2), r = echanger(s.e, s.crans, 0, 2);
    expect(r).toEqual({ e, crans: c });
    expect(s.crans).toEqual([5, 3, 0, 7]);
    expect(tourner(tourner(c, 1, 1), 1, -1)).toEqual(c);
    expect(tourner([7, 0, 0, 0], 0, 1)).toEqual([0, 0, 0, 0]);
  });
  it('« Laisser Bella faire » gagne depuis n’importe quelle disposition, un coup à la fois', () => {
    for (const p of permutations(NOMS)) for (let q = 0; q < 4096; q += 7) {
      let e: Emplacements = p, c = [q & 7, (q >> 3) & 7, (q >> 6) & 7, (q >> 9) & 7], n = 0;
      while (!gagne(e, c) && n < 20) {
        const coup = prochainCoup(e, c)!;
        if (coup.type === 'echanger') ({ e, crans: c } = echanger(e, c, coup.i, coup.j));
        else c = tourner(c, coup.i, coup.pas);
        n++;
      }
      expect(gagne(e, c)).not.toBe(false);
      expect(n).toBeLessThanOrEqual(7);
    }
  });
  it('à la victoire, Bella pousse les pièces jusqu’à l’ombre parfaite', () => {
    for (const [e, c, sens] of [[SOLUTION, [2, 1, 2, 2], 'exacte'], [['disque', 'volant', 'chalet', 'lanterne'], [2, 2, 4, 2], 'exacte'], [MIROIR, [6, 6, 7, 6], 'miroir']] as const) {
      expect(gagne(e, c)).toBe(sens);
      let ee: Emplacements = [...e], cc: number[] = [...c];
      for (const r of retouches(ee, cc, sens)) {
        if (r.type === 'echanger') ({ e: ee, crans: cc } = echanger(ee, cc, r.i, r.j));
        else cc = tourner(cc, r.i, r.pas);
      }
      expect(ee).toEqual(sens === 'exacte' ? SOLUTION : MIROIR);
      expect(cc).toEqual(Array(4).fill(sens === 'exacte' ? CRAN_SOLUTION : CRAN_MIROIR));
    }
    expect(retouches(SOLUTION, [2, 2, 2, 2])).toEqual([]);
  });
  it('rien ne gagne tant qu’il manque une pièce', () => {
    expect(complet([null, 'chalet', 'volant', 'lanterne'])).toBe(false);
    expect(gagne(['disque', 'chalet', 'volant', null], [2, 2, 2, 2])).toBe(false);
    expect(gagne(DEPART, [0, 0, 0, 0])).toBe(false);
  });
  it('relit une sauvegarde douteuse sans jamais sauter d’étape', () => {
    expect(relire({}, 0)).toEqual({ etape: 0, emplacements: [null, null, null, null], crans: [0, 0, 0, 0], caresses: 0, indices: 0 });
    expect(relire({ emplacements: ['chalet', 'chalet', 'x', 'disque'], crans: [9, -1, 'a', 2.2], caresses: 12 }, 2)).toEqual({
      etape: 1, emplacements: ['chalet', null, null, 'disque'], crans: [1, 7, 0, 2], caresses: 3, indices: 0,
    });
    expect(relire({ emplacements: DEPART, crans: [0, 0, 0, 0] }, 3).etape).toBe(2);
    expect(relire({ emplacements: SOLUTION, crans: [2, 2, 2, 2], caresses: 2 }, 3)).toMatchObject({ etape: 3, caresses: 2 });
    expect(relire({}, 99).etape).toBe(1);
  });
  it('message final : celui du client, ou le provisoire', () => {
    expect(message('PROVISOIRE')).toEqual(MESSAGE_PROVISOIRE);
    expect(message(undefined)).toEqual(MESSAGE_PROVISOIRE);
    expect(message('Une ligne.\nUne autre.')).toEqual(['Une ligne.', 'Une autre.']);
    expect(MESSAGE_PROVISOIRE.join(' ')).not.toMatch(/'/);
  });
  it('calcule l’écart assez vite pour suivre chaque geste', () => {
    const t = performance.now();
    for (let i = 0; i < 40; i++) ecart(DEPART, [i % 8, 1, 2, 3]);
    expect((performance.now() - t) / 40).toBeLessThan(15);
  });
});
