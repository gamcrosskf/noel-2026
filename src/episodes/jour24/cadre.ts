import * as THREE from 'three';
import type { Contexte } from '@/episodes/types';

/**
 * Le gros plan commun vise le centre de la boîte : la vitrine en proue, elle, dépasse de la face
 * et s'écarte de l'axe dès que la boîte pivote. Après que le monde a placé la caméra (lacet,
 * tangage), on la décale parallèlement à elle-même pour centrer un point de la vitrine à la bonne
 * distance. La bulle de Bella est fixe en gros plan : rien d'autre ne dépend de la position.
 */
export function cadreur(ctx: Contexte) {
  const m = ctx.monde, cam = m.cam;
  const etat = { poids: 0, poidsT: 0 };
  const visee = new THREE.Vector3(), viseeT = new THREE.Vector3();
  let objet: THREE.Object3D | null = null, local = new THREE.Vector3(), largeur = 1.4, hauteur = 1.5, decalY = 0, D = 5, premier = true;
  // Téléobjectif : face à une vitre, on resserre l'angle et on recule d'autant. Les lanternes se
  // projettent alors presque à plat, comme le veut la règle, et chacune tombe sur son repère.
  let fovBase = 0, tele = 1, teleT = 1, relayout = false;
  // Le monde recalcule ses distances au redimensionnement à partir de l'angle courant : on le lui
  // rend le temps d'un calcul, l'image suivante resserre de nouveau.
  addEventListener('resize', () => {
    if (relayout || !fovBase || cam.fov === fovBase) return;
    relayout = true;
    cam.fov = fovBase;
    dispatchEvent(new Event('resize'));
    relayout = false;
  });
  const fwd = new THREE.Vector3(), d = new THREE.Vector3(), tmp = new THREE.Vector3();
  /** Distance qui fait tenir une boîte de largeur × hauteur (unités du monde) à l'écran. */
  const distance = () => {
    const tn = Math.tan((cam.fov * Math.PI) / 360), a = innerWidth / innerHeight, portrait = a < 0.85;
    const h = hauteur * (portrait ? 1.0 : 1.12), w = largeur * (portrait ? 1.08 : 1.25);
    return Math.max(h / 2 / tn, w / 2 / tn / a);
  };
  ctx.chaque((dt) => {
    const k = m.calme ? 1 : 1 - Math.exp(-dt * 5.5);
    if (!fovBase) fovBase = cam.fov;
    etat.poids += (etat.poidsT - etat.poids) * (m.calme ? 1 : 1 - Math.exp(-dt * 4));
    if (Math.abs(etat.poids - etat.poidsT) < 1e-3) etat.poids = etat.poidsT;
    tele += (teleT - tele) * k;
    if (Math.abs(tele - teleT) < 1e-3) tele = teleT;
    const fov = fovBase * (1 + (tele - 1) * etat.poids);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (etat.poids < 1e-3 || !objet) return;
    objet.localToWorld(viseeT.copy(local));
    const Dt = distance();
    if (premier) { visee.copy(viseeT); D = Dt; premier = false; }
    visee.lerp(viseeT, k);
    D += (Dt - D) * k;
    cam.getWorldDirection(fwd);
    d.copy(visee).sub(cam.position);
    const prof = d.dot(fwd);
    // décalage latéral + travelling avant, pondérés
    tmp.copy(d).addScaledVector(fwd, -prof).addScaledVector(fwd, prof - D);
    cam.position.addScaledVector(tmp, etat.poids);
    cam.position.y += decalY * etat.poids;
    cam.updateMatrixWorld();
  });
  return {
    /** Vise un point (repère local d'un objet), avec la taille de ce qu'il faut voir, en unités du monde. */
    viser(o: THREE.Object3D, p: THREE.Vector3, l: number, h: number, dy = 0, t = 1) {
      teleT = t;
      objet = o;
      local = p.clone();
      largeur = l;
      hauteur = h;
      decalY = dy;
    },
    prendre() { if (etat.poidsT === 0) premier = etat.poids < 0.05; etat.poidsT = 1; },
    lacher() { etat.poidsT = 0; },
    get actif() { return etat.poidsT > 0; },
  };
}
export type Cadreur = ReturnType<typeof cadreur>;
