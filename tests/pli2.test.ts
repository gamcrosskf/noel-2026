import { describe, expect, it } from 'vitest';
import {
  bloque, BRAISES, CIBLE, depart, DEPART16, ETAPES_SOLUTION, etatValide, gagne, prochain, SOLUTION, T, tirerChaine, tourner, UNITE, VOLANTS, type Etat,
} from '../src/episodes/jour22/regles';

const RELIES = VOLANTS.flatMap((l, i) => (l ? [i] : []));
const suites = (k: number, volants = RELIES): number[][] => (k ? suites(k - 1, volants).flatMap((s) => volants.map((v) => [...s, v])) : [[]]);
/** Joue une suite ; renvoie le plus haut niveau atteint par la tasse (×16) et l'état final. */
function jouer(s: number[], e: Etat = depart()) {
  let haut = e.niveaux16[T]!;
  for (const v of s) {
    e = tourner(e, v).etat;
    haut = Math.max(haut, e.niveaux16[T]!);
  }
  return { haut, e };
}

describe('pli 2, le siphon', () => {
  it('départ 6 / 2 / 4 / 8 / 0, quatre braises', () => {
    expect(DEPART16.map((x) => x / UNITE)).toEqual([6, 2, 4, 8, 0]);
    expect(depart().braises).toBe(4);
    expect(VOLANTS[2]).toBeNull();
  });
  it('une seule suite gagnante sur 625, et c’est C–T, A–T, A–D, A–T', () => {
    const toutes = suites(4);
    expect(toutes).toHaveLength(625);
    const gagnantes = toutes.filter((s) => jouer(s).haut >= CIBLE);
    expect(gagnantes).toEqual([[4, 1, 5, 1]]);
    expect(SOLUTION).toEqual([4, 1, 5, 1]);
    expect(ETAPES_SOLUTION.map((e) => e.niveaux16.map((x) => x / UNITE).join('/'))).toEqual(['6/2/4/8/0', '6/2/2/8/2', '4/2/2/8/4', '6/2/2/6/4', '5/2/2/6/5']);
  });
  it('la première clochette, en deux coups, d’une seule façon', () => {
    expect(suites(1).filter((s) => jouer(s).haut >= 4 * UNITE)).toHaveLength(0);
    expect(suites(2).filter((s) => jouer(s).haut >= 4 * UNITE)).toEqual([[4, 1]]);
  });
  it('impossible en trois coups ; le meilleur raté est à 4,5', () => {
    expect(suites(3).filter((s) => jouer(s).haut >= CIBLE)).toHaveLength(0);
    const ratés = suites(4).map((s) => jouer(s).haut).filter((h) => h < CIBLE);
    expect(Math.max(...ratés)).toBe(4.5 * UNITE);
    expect(ratés.filter((h) => h === 4.5 * UNITE)).toHaveLength(24);
  });
  it('le volant 3 et les niveaux égaux ne coûtent rien', () => {
    expect(tourner(depart(), 2)).toMatchObject({ effet: 'vapeur', etat: { braises: BRAISES } });
    const e = tourner(depart(), 4).etat; // C et T à 2
    const r = tourner(e, 4);
    expect(r.effet).toBe('pfff');
    expect(r.etat.braises).toBe(e.braises);
    // Avec le volant 3 et les « pfff » intercalés, toujours une seule façon de gagner.
    const avec3 = suites(4, [0, 1, 2, 3, 4, 5]).filter((s) => jouer(s).haut >= CIBLE);
    expect(avec3).toEqual([[4, 1, 5, 1]]);
  });
  it('les niveaux restent entiers ×16 et la somme se conserve, sur toutes les suites', () => {
    for (const s of suites(4, [0, 1, 2, 3, 4, 5])) {
      let e = depart();
      for (const v of s) {
        e = tourner(e, v).etat;
        expect(e.niveaux16.every(Number.isInteger)).toBe(true);
        expect(e.niveaux16.reduce((a, b) => a + b, 0)).toBe(320);
        expect(e.braises).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('sans braise, la vanne ne s’ouvre pas et la chaîne clignote ; la chaîne débloque tout', () => {
    const { e } = jouer([1, 4, 1, 0]); // A–T, C–T, A–T, B–D
    expect(e.braises).toBe(0);
    expect(gagne(e)).toBe(false);
    expect(bloque(e)).toBe(true);
    expect(tourner(e, 5).effet).toBe('froid');
    const r = tirerChaine(e);
    expect(r.niveaux16).toEqual(DEPART16);
    expect(r.braises).toBe(BRAISES);
    expect(bloque(r)).toBe(false);
  });
  it('la première clochette reste acquise après la chaîne', () => {
    const { e } = jouer([4, 1]);
    expect(e.clochette4).toBe(true);
    expect(tirerChaine(e).clochette4).toBe(true);
    expect(tirerChaine(depart()).clochette4).toBe(false);
  });
  it('aucun blocage : depuis tout état atteignable, « Laisser Bella faire » mène à la victoire', () => {
    const vus = new Map<string, Etat>();
    const pile = [depart(), depart(true)];
    while (pile.length) {
      const e = pile.pop()!, cle = JSON.stringify(e);
      if (vus.has(cle)) continue;
      vus.set(cle, e);
      if (!gagne(e)) for (let v = 0; v < 6; v++) pile.push(tourner(e, v).etat);
      pile.push(tirerChaine(e));
    }
    expect(vus.size).toBeGreaterThan(50);
    for (const depart0 of vus.values()) {
      let e = depart0;
      for (let i = 0; i < 6 && !gagne(e); i++) {
        const p = prochain(e);
        e = 'chaine' in p ? tirerChaine(e) : tourner(e, p.volant).etat;
      }
      expect(gagne(e)).toBe(true);
    }
  });
  it('une fois gagné, plus rien ne bouge', () => {
    const { e } = jouer(SOLUTION as number[]);
    expect(gagne(e)).toBe(true);
    expect(tourner(e, 0).effet).toBe('fini');
  });
  it('relit une sauvegarde douteuse', () => {
    expect(etatValide({})).toEqual(depart());
    expect(etatValide({ niveaux16: [1, 2, 3], braises: 2 })).toEqual(depart());
    expect(etatValide({ niveaux16: [96, 32, 64, 128, 1], braises: 2 })).toEqual(depart()); // somme fausse
    expect(etatValide({ niveaux16: [96, 32, 32, 128, 32], braises: 9, clochette4: true })).toEqual(depart(true));
    const bon = ETAPES_SOLUTION[2]!;
    expect(etatValide({ niveaux16: bon.niveaux16, braises: bon.braises, clochette4: false })).toEqual({ ...bon, clochette4: true });
  });
});
