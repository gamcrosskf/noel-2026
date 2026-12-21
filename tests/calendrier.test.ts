import { describe, expect, it } from 'vitest';
import { compteARebours, etatJour, JOURS, ouverture } from '../src/calendrier/dates';
import { creerHorloge, type Dependances } from '../src/calendrier/horloge';

describe('verrou de date', () => {
  it('ouvre à minuit pile, heure de Paris', () => {
    expect(new Date(ouverture(22)).toISOString()).toBe('2026-12-21T23:00:00.000Z');
    for (const j of JOURS) {
      const paris = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
      expect(paris.format(ouverture(j))).toBe(`${j}/12 00:00`);
    }
  });
  it('reste fermé une milliseconde avant', () => {
    expect(etatJour(22, ouverture(22) - 1, true, false)).toBe('verrouille');
    expect(etatJour(22, ouverture(22), true, false)).toBe('ouvert');
  });
  it('distingue « pas encore en ligne » et « terminé »', () => {
    expect(etatJour(23, ouverture(23), false, false)).toBe('bientot');
    expect(etatJour(21, ouverture(25), true, true)).toBe('termine');
  });
  it('laisse tout ouvert aux retardataires', () => {
    const fevrier = Date.parse('2027-02-01T12:00:00Z');
    expect(JOURS.map((j) => etatJour(j, fevrier, true, false))).toEqual(JOURS.map(() => 'ouvert'));
  });
  it('écrit un compte à rebours lisible', () => {
    expect(compteARebours(90_061_000)).toBe('1 j 1 h');
    expect(compteARebours(3 * 3600_000 + 5 * 60_000)).toBe('3 h 05');
    expect(compteARebours(4_200)).toBe('5 s');
    expect(compteARebours(-5)).toBe('0 s');
  });
});

describe('horloge', () => {
  const deps = (rep: () => Promise<Response>, chrono = { v: 0 }): Dependances => ({ chercher: rep, chrono: () => chrono.v, heureAppareil: () => 42 });
  const dateHttp = 'Mon, 21 Dec 2026 22:59:59 GMT';

  it('suit le serveur, pas l’appareil', async () => {
    const chrono = { v: 1000 };
    const h = await creerHorloge('x', null, deps(async () => Response.json({ version: 'abc' }, { headers: { Date: dateHttp } }), chrono));
    expect([h.source, h.versionEnLigne]).toEqual(['serveur', 'abc']);
    expect(etatJour(22, h.maintenant(), true, false)).toBe('verrouille');
    chrono.v += 1000;
    expect(etatJour(22, h.maintenant(), true, false)).toBe('ouvert');
  });
  it('se rabat sur l’appareil hors ligne, sans en-tête ou en erreur 404', async () => {
    for (const rep of [
      () => Promise.reject(new Error('hors ligne')),
      async () => Response.json({}),
      async () => new Response('', { status: 404, headers: { Date: dateHttp } }),
    ]) {
      const h = await creerHorloge('x', null, deps(rep));
      expect([h.source, h.maintenant()]).toEqual(['appareil', 42]);
    }
  });
  it('accepte une date de test, ignore une date absurde', async () => {
    expect((await creerHorloge('x', '2026-12-25T10:00:00+01:00', deps(() => Promise.reject()))).source).toBe('test');
    expect((await creerHorloge('x', 'demain', deps(() => Promise.reject()))).source).toBe('appareil');
  });
});
