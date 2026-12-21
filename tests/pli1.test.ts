import { describe, expect, it } from 'vitest';
import { annuler, contredite, gagne, presser, PREUVES, prochain, suiteValide } from '../src/episodes/jour21/regles';

const suites = (debut: number[] = []): number[][] =>
  debut.length === 5 ? [debut] : [0, 1, 2, 3, 4, 5].filter((k) => !debut.includes(k)).flatMap((k) => suites([...debut, k]));

describe('pli 1', () => {
  it('une seule suite gagne sur 720', () => {
    const toutes = suites();
    expect(toutes).toHaveLength(720);
    expect(toutes.filter(gagne)).toHaveLength(1);
  });
  it('les preuves désignent exactement cette suite', () => {
    const compatibles = suites().filter((s) => contredite(s) === null);
    expect(compatibles).toHaveLength(1);
    expect(gagne(compatibles[0]!)).toBe(true);
    expect(PREUVES).toHaveLength(5);
  });
  it('refuse un doublon et un sixième lieu, annule à chaque longueur', () => {
    let s: number[] = [];
    for (const k of [2, 2, 3, 1, 5, 4, 0]) s = presser(s, k);
    expect(s).toEqual([2, 3, 1, 5, 4]);
    for (let n = 4; n >= 0; n--) expect((s = annuler(s))).toHaveLength(n);
    expect(annuler(s)).toEqual([]);
  });
  it('« Laisser Bella faire » mène à la victoire depuis n’importe quelle suite', () => {
    for (const depart of [...suites(), [], [2], [0, 3]]) {
      let s = depart;
      for (let i = 0; i < 6 && !gagne(s); i++) { const p = prochain(s); s = presser(s.slice(0, p.garder), p.lieu); }
      expect(gagne(s)).toBe(true);
    }
  });
  it('relit une sauvegarde douteuse', () => {
    expect(suiteValide('x')).toEqual([]);
    expect(suiteValide([2, 2, 9, 'a', 3, 1, 0, 4, 5])).toEqual([2, 3, 1, 0, 4]);
  });
});
