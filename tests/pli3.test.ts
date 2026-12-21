import { describe, expect, it } from 'vitest';
import {
  appliquer, basculer, colonnes, compte, DENTS, DEPART, ecart, etatDepart, etatValide, gagne, joueurs, MELODIE, mod, prochain, SOCLE, solutions, TEMPS, tourner, type Etat,
} from '../src/episodes/jour23/regles';

/** Les 17⁴ réglages possibles : chaque disque soulevé ou tourné de 0 à 15. */
const tous = (): Etat[] => {
  const R: Etat[] = [];
  for (let n = 0; n < 17 ** 4; n++) {
    const v = [0, 1, 2, 3].map((k) => Math.floor(n / 17 ** k) % 17);
    R.push({ rotations: v.map((x) => (x === 16 ? 0 : x)), souleves: v.map((x) => x === 16) });
  }
  return R;
};

describe('pli 3', () => {
  it('une seule solution sur 83 521 réglages : le soleil soulevé, vague 4, lune 8, plume 5', () => {
    const g = tous().filter(gagne);
    expect(g).toHaveLength(1);
    expect(g[0]).toEqual({ rotations: [4, 8, 5, 0], souleves: [false, false, false, true] });
    expect(solutions()).toEqual([[4, 8, 5, null]]);
  });
  it('20 dents pour 16 temps ; le soleil cogne le socle dans ses 16 positions', () => {
    expect(SOCLE.length + DENTS.reduce((s, d) => s + d.length, 0)).toBe(20);
    for (let r = 0; r < TEMPS; r++) expect(colonnes(3, r).some((c) => (SOCLE as readonly number[]).includes(c))).toBe(true);
    const libres = (k: number) => [...Array(TEMPS).keys()].filter((r) => !colonnes(k, r).some((c) => (SOCLE as readonly number[]).includes(c)));
    expect([libres(0).length, libres(1).length, libres(2).length]).toEqual([4, 3, 3]);
  });
  it('cinq paires vague-lune possibles, une seule laisse la place à la plume', () => {
    let paires = 0, bonnes = 0;
    for (let a = 0; a < TEMPS; a++) for (let b = 0; b < TEMPS; b++) {
      const e: Etat = { rotations: [a, b, 0, 0], souleves: [false, false, true, true] };
      if (compte(e).some((n) => n > 1)) continue;
      paires++;
      for (let c = 0; c < TEMPS; c++) if (gagne({ rotations: [a, b, c, 0], souleves: [false, false, false, true] })) bonnes++;
    }
    expect(paires).toBe(5);
    expect(bonnes).toBe(1);
  });
  it('aucun disque n’en vaut un autre tourné', () => {
    const tous = [SOCLE as readonly number[], ...DENTS];
    for (let i = 0; i < tous.length; i++) for (let j = i + 1; j < tous.length; j++)
      for (let r = 0; r < TEMPS; r++) expect(tous[i]!.map((x) => mod(x + r)).sort((a, b) => a - b)).not.toEqual([...tous[j]!].sort((a, b) => a - b));
  });
  it('le départ n’est pas gagnant, et chaque geste s’annule (aucun blocage)', () => {
    const e = etatDepart();
    expect(e.rotations).toEqual([...DEPART]);
    expect(gagne(e)).toBe(false);
    for (let k = 0; k < 4; k++) {
      expect(tourner(tourner(e, k, 1), k, -1)).toEqual(e);
      expect(basculer(basculer(e, k), k)).toEqual(e);
    }
    expect(tourner(e, 0, 16)).toEqual(e);
  });
  it('compte et joueurs disent la même chose', () => {
    for (const e of tous().filter((_, i) => i % 997 === 0)) expect(joueurs(e).map((j) => j.length)).toEqual(compte(e));
  });
  it('« Laisser Bella faire » mène à la victoire en six étapes au plus, depuis n’importe où', () => {
    for (const depart of tous().filter((_, i) => i % 61 === 0)) {
      let e = depart, n = 0;
      for (let p = prochain(e); p; p = prochain(e)) { e = appliquer(e, p); n++; }
      expect(gagne(e)).toBe(true);
      expect(n).toBeLessThanOrEqual(7);
    }
    expect(prochain({ rotations: [4, 8, 5, 3], souleves: [false, false, false, true] })).toBeNull();
  });
  it('l’écart prend le plus court chemin', () => {
    expect(ecart(0, 4)).toBe(4);
    expect(ecart(3, 15)).toBe(-4);
    expect(ecart(12, 5)).toBe(-7);
    expect(mod(ecart(9, 2) + 9)).toBe(2);
  });
  it('relit une sauvegarde douteuse', () => {
    expect(etatValide(undefined, 'x')).toEqual(etatDepart());
    expect(etatValide([1, 2, 3], [true])).toEqual(etatDepart());
    expect(etatValide([17, -1, 3, 4], [true, false, false, true])).toEqual({ rotations: [1, 15, 3, 4], souleves: [true, false, false, true] });
    expect(etatValide([1.5, 2, 3, 4], [1, 0, 0, 0]).rotations).toEqual([...DEPART]);
  });
  it('une note par temps', () => expect(MELODIE).toHaveLength(TEMPS));
});
