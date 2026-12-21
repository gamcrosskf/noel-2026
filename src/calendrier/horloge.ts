export type SourceHeure = 'serveur' | 'appareil' | 'test';

export interface Horloge {
  maintenant(): number;
  source: SourceHeure;
  /** Version du site actuellement en ligne, si le serveur a répondu. */
  versionEnLigne: string | null;
}

export interface Dependances {
  chercher: (url: string, init: RequestInit) => Promise<Response>;
  chrono: () => number;
  heureAppareil: () => number;
}

const REELLES: Dependances = {
  chercher: (url, init) => fetch(url, init),
  chrono: () => performance.now(),
  heureAppareil: () => Date.now(),
};

/**
 * Heure de référence : l'en-tête HTTP « Date » de notre propre hébergeur.
 * Elle avance ensuite avec performance.now(), insensible aux changements d'horloge.
 * Sans réseau, on se rabat sur l'heure de l'appareil : on préfère laisser jouer.
 */
export async function creerHorloge(url: string, dateTest: string | null, deps = REELLES): Promise<Horloge> {
  if (dateTest) {
    const depart = Date.parse(dateTest);
    if (!Number.isNaN(depart)) {
      const t0 = deps.chrono();
      return { source: 'test', versionEnLigne: null, maintenant: () => depart + deps.chrono() - t0 };
    }
  }
  try {
    const rep = await deps.chercher(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const serveur = Date.parse(rep.headers.get('Date') ?? '');
    if (!rep.ok || Number.isNaN(serveur)) throw new Error('heure serveur absente');
    const t0 = deps.chrono();
    const corps = (await rep.json().catch(() => null)) as { version?: unknown } | null;
    return {
      source: 'serveur',
      versionEnLigne: typeof corps?.version === 'string' ? corps.version : null,
      maintenant: () => serveur + deps.chrono() - t0,
    };
  } catch {
    return { source: 'appareil', versionEnLigne: null, maintenant: deps.heureAppareil };
  }
}
