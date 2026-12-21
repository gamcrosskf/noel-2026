import { describe, expect, it } from 'vitest';
import { lire, partieVide, Sauvegarde } from '../src/etat/sauvegarde';

describe('sauvegarde', () => {
  it('survit à des données absentes ou corrompues', () => {
    for (const brut of [null, '', '{', '[]', 'null', '{"v":99}', '{"v":1,"episodes":3,"dernier":12}']) expect(lire(brut)).toEqual(partieVide());
  });
  it('relit ce qu’elle écrit', () => {
    const m = new Map<string, string>();
    const stockage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const a = new Sauvegarde(stockage);
    Object.assign(a.progression(21), { etape: 2, donnees: { crans: [0, 1, 2] } });
    a.partie.dernier = 21;
    a.ecrire();
    expect(new Sauvegarde(stockage).partie).toEqual(a.partie);
  });
  it('continue en mémoire si le stockage est interdit', () => {
    const refus = () => {
      throw new Error('interdit');
    };
    const s = new Sauvegarde({ getItem: refus, setItem: refus });
    s.progression(21).termine = true;
    expect(() => s.ecrire()).not.toThrow();
    expect(s.partie.episodes[21]?.termine).toBe(true);
  });
});
