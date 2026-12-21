import type { Group, Intersection } from 'three';
import type { Jour } from '../calendrier/dates';
import type { Progression } from '../etat/sauvegarde';
import type { Monde } from '../monde/monde';

/**
 * Gestes reçus par un épisode, pour ses objets marqués `userData.tag = 'ep:<jour>:<nom>'`
 * (appeler `monde.rafraichir()` après en avoir ajouté ou retiré). Ils n'arrivent que pendant que
 * le pli est ouvert ; avant, toucher un de ces objets ouvre le pli.
 */
export interface Gestes {
  /** Toucher bref (sans glisser). */
  toucher(nom: string, h: Intersection): void;
  /** Doigt posé sur l'objet : renvoyer true pour le garder (glisser puis lâcher suivront). */
  saisir(nom: string, h: Intersection): boolean;
  /** Coordonnées écran en pixels CSS. `monde.rayon(x, y)` donne le rayon correspondant. */
  glisser(x: number, y: number): void;
  lacher(x: number, y: number): void;
}

export interface Contexte {
  monde: Monde;
  jour: Jour;
  /**
   * Groupe où construire le mécanisme du pli. Jours 22 à 24 : posé sur la face (centre du panneau,
   * repère de `monde.box.faces[k].group`, +z sort de la face), caché tant que la glace n'a pas fondu.
   * Jour 21 : la face de l'iris. Jour 25 : un groupe dans `monde.box.yaw` (repère de la boîte).
   */
  face: Group;
  /** Doit reconstruire l'état exact décrit par la progression (reprise de partie). */
  progression: Progression;
  sauver(): void;
  /** Pli fini : sauvegarde, allume le lampion du jour, fait fondre la glace du suivant s'il est ouvert. */
  terminer(): void;
  /** Le jour suivant est-il déjà ouvert (on peut enchaîner) ? */
  suivantOuvert(): boolean;
  /** Appelée à chaque image (dt et t en secondes). */
  chaque(f: (dt: number, t: number) => void): void;
  gestes(g: Partial<Gestes>): void;
  /** Revenir à la vue d'ensemble, comme le bouton « Reculer ». */
  reculer(): void;
  /**
   * false pendant un spectacle (ouverture, fin de pli, final) : le bouton « Reculer » disparaît et aucun
   * toucher ne peut ouvrir un autre pli ni interrompre. Remettre true à la fin.
   */
  peutReculer(oui: boolean): void;
}

export interface Episode {
  /** Au chargement : construit le mécanisme sur sa face, dans l'état sauvegardé. Ne bouge pas la caméra. */
  monter(ctx: Contexte): void | Promise<void>;
  /**
   * Le joueur ouvre ce pli. Pour les jours 22 à 24 la caméra est déjà en gros plan sur la face ;
   * le 25 cadre lui-même avec `monde.cadrer`. Afficher ici l'interface du pli.
   */
  entrer?(): void | Promise<void>;
  /** Le joueur recule : masquer l'interface. Le pli peut être rouvert ensuite. */
  sortir?(): void;
}
