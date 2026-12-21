import { JOURS, type Jour } from '../calendrier/dates';

/** github.io partage son localStorage entre tous les dépôts d'un compte : préfixe obligatoire. */
const CLE = import.meta.env.MODE === 'essai' ? 'noel-2026:essai' : 'noel-2026:partie';
const VERSION = 1;

export interface Progression {
  etape: number;
  termine: boolean;
  donnees: Record<string, unknown>;
}
export interface Partie {
  v: number;
  /** Dernier jour joué : rouvert directement au retour. */
  dernier: Jour | null;
  episodes: Partial<Record<Jour, Progression>>;
  reglages: { son: boolean };
}

export const partieVide = (): Partie => ({ v: VERSION, dernier: null, episodes: {}, reglages: { son: true } });

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Relit une sauvegarde sans jamais lui faire confiance : tout champ douteux est ignoré. */
export function lire(brut: string | null): Partie {
  const partie = partieVide();
  if (!brut) return partie;
  let o: unknown;
  try {
    o = JSON.parse(brut);
  } catch {
    return partie;
  }
  if (!estObjet(o) || typeof o.v !== 'number' || o.v > VERSION) return partie;
  // Les futures migrations (v1 vers v2…) s'enchaînent ici.
  partie.dernier = JOURS.find((j) => j === o.dernier) ?? null;
  if (estObjet(o.episodes)) {
    for (const jour of JOURS) {
      const p = o.episodes[jour];
      if (!estObjet(p)) continue;
      partie.episodes[jour] = {
        etape: typeof p.etape === 'number' ? p.etape : 0,
        termine: p.termine === true,
        donnees: estObjet(p.donnees) ? p.donnees : {},
      };
    }
  }
  if (estObjet(o.reglages)) partie.reglages.son = o.reglages.son !== false;
  return partie;
}

export class Sauvegarde {
  readonly partie: Partie;
  private stockage: Pick<Storage, 'getItem' | 'setItem'> | null;

  constructor(stockage: Pick<Storage, 'getItem' | 'setItem'> | null = stockageSur()) {
    this.stockage = stockage;
    let brut: string | null = null;
    try {
      brut = stockage?.getItem(CLE) ?? null;
    } catch {
      this.stockage = null;
    }
    this.partie = lire(brut);
  }
  progression(jour: Jour): Progression {
    return (this.partie.episodes[jour] ??= { etape: 0, termine: false, donnees: {} });
  }
  ecrire(): void {
    try {
      this.stockage?.setItem(CLE, JSON.stringify(this.partie));
    } catch {
      this.stockage = null; // Navigation privée ou quota : on continue en mémoire.
    }
  }
}

function stockageSur(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
