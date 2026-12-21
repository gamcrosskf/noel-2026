import { describe, expect, it } from 'vitest';
import {
  bouger, CAPUCHON, CARREE, cran, DEPART, entre, etapeValide, FIL_ETEINT, FILS, gagne, hauteursValides, lire, permises, poser, prochain, RONDE,
  tiragesValides, TRACE_CHAT, vitreJuste, type Hauteur,
} from '../src/episodes/jour24/regles';

/** Les 6^8 = 1 679 616 réglages possibles des huit lanternes. */
function* tous(): Generator<Hauteur[]> {
  const h: Hauteur[] = new Array(8).fill(null);
  for (let c = 0; c < 6 ** 8; c++) {
    let k = c;
    for (let i = 0; i < 8; i++) { const v = k % 6; k = (k - v) / 6; h[i] = v === 5 ? null : (v as Hauteur); }
    yield h;
  }
}

describe('pli 4', () => {
  it('une seule solution sur 1 679 616, 24 avec la ronde seule, 12 avec la carrée seule', () => {
    let deux = 0, ronde = 0, carree = 0, sol: Hauteur[] = [];
    for (const h of tous()) {
      const r = vitreJuste(h, 'ronde'), c = vitreJuste(h, 'carree');
      if (r) ronde++;
      if (c) carree++;
      if (r && c) { deux++; sol = [...h]; }
    }
    expect(deux).toBe(1);
    expect(ronde).toBe(24);
    expect(carree).toBe(12);
    expect(sol).toEqual([4, 3, null, 1, 0, 1, 3, 4]);
    expect(gagne(sol)).toBe(true);
    expect(sol[FIL_ETEINT]).toBeNull();
  }, 120_000);

  it('les hauteurs permises des deux côtés désignent la solution', () => {
    expect(FILS.map((_, i) => permises(i))).toEqual([[4], [3], [], [1], [0], [1], [3], [4]]);
  });

  it('projection parallèle : (x, z, h) donne (x, h) sur la ronde et (z, h) sur la carrée', () => {
    const l = lire([4, 2, null, 2, 2, 2, 2, 2]);
    expect(l.ronde.points[0]!.p).toEqual([0, 4]);
    expect(l.carree.points[0]!.p).toEqual([1, 4]);
    expect(l.ronde.points.some((q) => q.fil === 2)).toBe(false);
    // (0,4) est un repère de la ronde ; (1,4) en est un de la carrée.
    expect(l.ronde.allumes[RONDE.findIndex((p) => p[0] === 0 && p[1] === 4)]).toBe(true);
    expect(l.carree.allumes[CARREE.findIndex((p) => p[0] === 1 && p[1] === 4)]).toBe(true);
    // Les points hors repère sont comptés une fois, même si deux lanternes les donnent.
    expect(l.ronde.hors.filter((p) => p[0] === 1 && p[1] === 2)).toHaveLength(1);
  });

  it('le départ n’est pas gagnant et chaque geste s’annule (aucun blocage)', () => {
    expect(gagne(DEPART)).toBe(false);
    for (const h0 of [DEPART, [null, null, null, null, null, null, null, null] as Hauteur[], [0, 0, 0, 0, 0, 0, 0, 0] as Hauteur[]])
      for (let i = 0; i < 8; i++) for (const d of [1, -1]) {
        const h1 = bouger(h0, i, d);
        if (h1[i] !== h0[i]) expect(bouger(h1, i, -d)).toEqual([...h0]);
      }
    expect(bouger(DEPART, 0, 1)[0]).toBe(3);
    expect(bouger([4, 2, 2, 2, 2, 2, 2, 2], 0, 1)[0]).toBeNull();
    expect(bouger([null, 2, 2, 2, 2, 2, 2, 2], 0, 1)[0]).toBeNull();
    expect(bouger([0, 2, 2, 2, 2, 2, 2, 2], 0, -1)[0]).toBe(0);
    expect(poser(DEPART, 3, CAPUCHON)[3]).toBeNull();
    expect(cran(null)).toBe(CAPUCHON);
  });

  it('« Laisser Bella faire » corrige une lanterne à la fois et gagne en huit coups au plus', () => {
    let n = 0;
    for (const h0 of tous()) {
      if (n++ % 997) continue;
      let h = [...h0];
      for (let k = 0; k < 8 && !gagne(h); k++) {
        const p = prochain(h)!;
        const avant = h.filter((v, i) => v !== h0[i]).length;
        h = poser(h, p.fil, p.cran);
        expect(h.filter((v, i) => v !== h0[i]).length).toBeLessThanOrEqual(avant + 1);
      }
      expect(gagne(h)).toBe(true);
    }
    expect(prochain([4, 3, null, 1, 0, 1, 3, 4])).toBeNull();
  }, 120_000);

  it('chaque tirage étoilé n’entre que dans le cadre de sa forme', () => {
    expect([entre(0, 'ronde'), entre(0, 'carree'), entre(1, 'ronde'), entre(1, 'carree')]).toEqual([true, false, false, true]);
  });

  it('relit une sauvegarde douteuse', () => {
    expect(hauteursValides('x')).toEqual([...DEPART]);
    expect(hauteursValides([1, 2, 3])).toEqual([...DEPART]);
    expect(hauteursValides([0, null, 4, 5, -1, 'a', 2.5, 3])).toEqual([0, null, 4, 2, 2, 2, 2, 3]);
    expect(tiragesValides([true, 'oui'])).toEqual([true, false]);
    expect(tiragesValides(null)).toEqual([false, false]);
    expect(etapeValide(9)).toBe(0);
    expect(etapeValide(5)).toBe(5);
  });

  it('le tracé du chat passe par les sept repères de la ronde', () => {
    for (const r of RONDE) expect(TRACE_CHAT.some((p) => p[0] === r[0] && p[1] === r[1])).toBe(true);
  });
});
