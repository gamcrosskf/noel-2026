import gsap from 'gsap';
import { Object3D, Vector3 } from 'three';
import type { Contexte } from '@/episodes/types';
import { plaque } from './plaque';
import { pause } from './ui';

export interface Rangement {
  /** Parent de la niche, en général `monde.box.faces[k].group`. */
  parent: Object3D;
  position: Vector3;
  echelle: number;
  rotationY?: number;
}

/** Range la pièce en trop dans sa niche, sans animation (partie reprise, pli déjà fini). */
export function ranger(piece: Object3D, r: Rangement): void {
  r.parent.add(piece);
  piece.position.copy(r.position);
  piece.rotation.set(0, r.rotationY ?? 0, 0);
  piece.scale.setScalar(r.echelle);
}

export interface OptionsFin {
  ctx: Contexte;
  /** La pièce en trop. Nommer l'objet « piece:<nom> » : le pli 5 la retrouve par ce nom. */
  piece: Object3D;
  /** Où elle apparaît et roule, en coordonnées du parent de la niche. */
  depart: Vector3;
  niche: Rangement;
  /** Phrase de Bella quand la pièce apparaît. */
  remarque: string;
  titre: string;
  /** Avant-dernière ligne de la plaque ; la dernière est toujours « Il en reste toujours un. » */
  ligne: string;
  /** Réplique de Bella à la fermeture de la plaque. */
  auRevoir?: string;
}

/**
 * Fin commune des plis 1 à 4 : la pièce en trop se détache, Bella la regarde, regarde le joueur,
 * la pousse, et elle tombe dans sa niche. Puis la plaque se referme sur « Il en reste toujours un ».
 */
export async function finirPli(o: OptionsFin): Promise<void> {
  const { ctx, piece, depart, niche } = o, m = ctx.monde, par = niche.parent;
  ctx.peutReculer(false);
  const ou = () => piece.getWorldPosition(new Vector3());
  const e = niche.echelle * 1.6;
  par.add(piece);
  piece.position.copy(depart);
  piece.rotation.set(0, 0.3, 0);
  piece.scale.setScalar(0.0001);
  gsap.to(piece.scale, { x: e, y: e, z: e, duration: 0.9, ease: 'elastic.out(1,.4)' });
  m.sfx.knock();
  m.fx.spark(ou(), 14, new Vector3(0, 0.6, 0.4), 1.4, 0.8);
  m.bella.follow(ou(), 6);
  m.say(o.remarque, 3);
  await pause(2600);
  m.bella.follow(m.cam.position.clone(), 1.3);
  await pause(1300);
  m.bella.follow(ou(), 3);
  await pause(500);
  gsap.timeline().to(m.bella.body.rotation, { x: 0.24, duration: 0.22, ease: 'power2.in' }).to(m.bella.body.rotation, { x: 0, duration: 0.9, ease: 'elastic.out(1,.4)' }, '+=.1');
  await pause(190);
  m.sfx.knock();
  const de = piece.position.clone(), but = niche.position.clone();
  const haut = de.clone().lerp(but, 0.5).add(new Vector3(0, 0.35, 0.45));
  const o2 = { u: 0 }, rx = piece.rotation.x;
  await new Promise<void>((fin) =>
    gsap.to(o2, {
      u: 1, duration: 0.85, ease: 'power1.in',
      onUpdate: () => {
        const u = o2.u, v = 1 - u;
        piece.position.set(0, 0, 0).addScaledVector(de, v * v).addScaledVector(haut, 2 * u * v).addScaledVector(but, u * u);
        piece.rotation.set(rx + Math.PI * 2 * u, 0.3 + ((niche.rotationY ?? 0) - 0.3) * u, 0);
        piece.scale.setScalar(e + (niche.echelle * 0.8 - e) * u);
      },
      onComplete: () => fin(),
    }),
  );
  ranger(piece, niche);
  m.sfx.thump();
  m.sfx.tick(0.12);
  m.secouer(0.8);
  gsap.fromTo(piece.scale, { y: niche.echelle * 0.6 }, { y: niche.echelle, duration: 0.8, ease: 'elastic.out(1,.35)' });
  m.fx.spark(ou(), 26, new Vector3(0, 0.5, 1), 2.4, 0.9);
  await pause(1500);
  m.bella.pet();
  m.sfx.purr();
  ctx.terminer();
  await pause(1500);
  await new Promise<void>((fin) =>
    plaque({
      titre: o.titre, lignes: [o.ligne, 'Il en reste toujours un.'], bouton: ctx.suivantOuvert() ? 'Continuer' : 'À demain',
      neige: false, calme: m.calme, souffle() {},
      surFerme: () => {
        ctx.peutReculer(true);
        if (o.auRevoir) m.say(o.auRevoir, 4);
        fin();
      },
    }),
  );
}
