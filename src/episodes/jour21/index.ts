import '../commun/commun.css';
import gsap from 'gsap';
import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { lidTop } from '@/monde/box';
import { K, SOMMET } from '@/monde/colline';
import { glowSprite } from '@/monde/fx';
import { pawTexture } from '@/monde/textures2';
import type { Contexte, Episode } from '@/episodes/types';
import { ICONES, PATTE } from './icones';
import { enregistrerConsigne, plaque } from '../commun/plaque';
import { aides } from '../commun/ui';
import { annuler, contredite, gagne, INDICES, NOMS, presser, prochain, suiteValide, TAILLE } from './regles';

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const elem = <T extends HTMLElement>(html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d.firstElementChild as T;
};
const HAUT = new Vector3(0, 1, 0);
/** Place et taille du chalet une fois rangé dans la face ouverte. */
const NICHE = new Vector3(-0.02, -0.33, -0.06);
const T_NICHE = 0.0068;
const T_BORD = 0.0125;

export default function creer(): Episode {
  return { monter };
}

function monter(ctx: Contexte): void {
  const { monde: m, progression: p } = ctx;
  const d = p.donnees;
  let suite = suiteValide(d.suite);
  let indices = Math.min(3, Number(d.indices) || 0);
  let echecs = Number(d.echecs) || 0;
  let occupe = false;
  let fumee = 0, dernierSouffle = 0;
  const sauver = () => {
    Object.assign(d, { suite, indices, echecs });
    ctx.sauver();
  };

  // ── la pièce en trop
  const mech = m.box.faces[0]!.group;
  const chalet = m.col.lieux[0].corps.clone();
  chalet.name = 'piece:chalet';
  const allumer = () => m.col.lieux[0].feu.color.set('#ffb648').multiplyScalar(1.7);
  const ranger = () => {
    mech.add(chalet);
    chalet.position.copy(NICHE);
    chalet.rotation.set(0, -0.35, 0);
    chalet.scale.setScalar(T_NICHE);
    allumer();
  };
  if (p.termine) {
    ranger();
    setTimeout(() => m.say('Déjà plié, celui-là. Enfin, déplié.', 5), 1800);
    return;
  }
  const montrerPatte = () => { if (!p.termine && !m.vue().occupe) m.say('La patte d’ambre, devant. Appuie donc.', 6); };
  m.crochets.surRevele = () => {
    m.say('C’était une boîte. Je le savais, évidemment.', 4.4);
    setTimeout(montrerPatte, 5200);
  };
  m.crochets.surOuvert = async () => {
    ctx.peutReculer(false);
    const depart = new Vector3(0.62, lidTop(0.62, 1.02) + 0.01, 1.02);
    const ou = () => chalet.getWorldPosition(new Vector3());
    m.box.yaw.add(chalet);
    chalet.position.copy(depart);
    chalet.rotation.set(0, 0.3, 0);
    chalet.scale.setScalar(0.0001);
    allumer();
    gsap.to(chalet.scale, { x: T_BORD, y: T_BORD, z: T_BORD, duration: 0.9, ease: 'elastic.out(1,.4)' });
    m.sfx.knock();
    m.fx.snow(m.box.yaw.localToWorld(depart.clone()), 8, 0.7, 1, 0.06, 0.1);
    m.bella.follow(ou(), 6);
    m.say('Tiens. Il reste un chalet.', 3);
    await pause(2600);
    // Elle regarde la pièce, regarde le joueur, puis pousse.
    m.bella.follow(m.cam.position.clone(), 1.3);
    await pause(1300);
    m.bella.follow(ou(), 3);
    await pause(500);
    gsap.timeline().to(m.bella.body.rotation, { x: 0.24, duration: 0.22, ease: 'power2.in' }).to(m.bella.body.rotation, { x: 0, duration: 0.9, ease: 'elastic.out(1,.4)' }, '+=.1');
    await pause(190);
    m.sfx.knock();
    gsap.to(chalet.position, { z: depart.z + 0.16, duration: 0.3, ease: 'power2.out' });
    gsap.to(chalet.rotation, { z: -0.25, x: 0.45, duration: 0.35 });
    await pause(420);
    const de = chalet.position.clone(), rx = chalet.rotation.x, rz = chalet.rotation.z;
    const but = m.box.yaw.worldToLocal(mech.localToWorld(NICHE.clone())) as Vector3;
    const haut = new Vector3((de.x + but.x) / 2, de.y + 0.12, 2.15);
    const o = { u: 0 };
    gsap.to(o, {
      u: 1, duration: 0.8, ease: 'power1.in',
      onUpdate: () => {
        const u = o.u, v = 1 - u;
        chalet.position.set(0, 0, 0).addScaledVector(de, v * v).addScaledVector(haut, 2 * u * v).addScaledVector(but, u * u);
        chalet.rotation.set(rx + (Math.PI * 2 - rx) * u, 0.3 - 0.65 * u, rz * v);
        chalet.scale.setScalar(T_BORD + (T_NICHE * 0.8 - T_BORD) * u);
      },
      onComplete: () => {
        ranger();
        m.sfx.thump();
        m.sfx.tick(0.12);
        m.secouer(0.8);
        gsap.fromTo(chalet.scale, { y: T_NICHE * 0.6 }, { y: T_NICHE, duration: 0.8, ease: 'elastic.out(1,.35)' });
        m.fx.spark(ou(), 26, new Vector3(0, 0.5, 1), 2.4, 0.9);
      },
    });
    await pause(1500);
    m.bella.pet();
    m.sfx.purr();
    ctx.terminer();
    await pause(1500);
    plaque({
      titre: 'Premier pli', lignes: ['La neige est dépliée.', 'Il en reste toujours un.'], bouton: 'À demain',
      neige: false, calme: m.calme, souffle() {}, surFerme: () => { ctx.peutReculer(true); m.say('Essuie tes bottes en sortant.', 4); },
    });
  };
  if (p.etape >= 2) {
    setTimeout(montrerPatte, 2600);
    return;
  }

  // ── interface de la tournée
  const tournee = elem(`<div id="tournee" role="group" aria-label="La tournée de Bella, cinq visites">${Array.from({ length: TAILLE }, (_, i) => `<button type="button" style="--i:${i}"><span class="creux">${PATTE}</span><span class="lieu"></span></button>`).join('')}</div>`);
  const clavier = elem(`<div id="lieux-clavier" role="group" aria-label="Lieux">${NOMS.map((n, k) => `<button type="button" class="planchette" data-k="${k}">Visiter ${n}</button>`).join('')}</div>`);
  document.body.append(tournee, clavier);
  const carnet = aides({
    monde: m, textes: INDICES as unknown as readonly [string, string, string], vus: indices,
    surVu: (v) => { indices = v; sauver(); },
    laisserFaire: async () => {
      if (occupe) return;
      const s = prochain(suite);
      while (suite.length > s.garder) {
        retirerDernier();
        await pause(160);
      }
      await m.viser(s.lieu);
      visiter(s.lieu);
    },
  });
  carnet.montrer(true);
  const cases = [...tournee.querySelectorAll('button')];
  const afficher = () =>
    cases.forEach((b, i) => {
      const k = suite[i], dernier = i === suite.length - 1;
      if (k !== undefined) b.querySelector('.lieu')!.innerHTML = ICONES[k]!;
      b.classList.toggle('plein', k !== undefined);
      b.classList.toggle('dernier', dernier);
      b.disabled = !dernier;
      b.setAttribute('aria-label', k === undefined ? `Visite ${i + 1}, vide` : `Visite ${i + 1} : ${NOMS[k]}${dernier ? '. Retirer' : ''}`);
    });
  const enfoncer = (k: number, oui: boolean) => {
    const b = m.col.lieux[k].bouton;
    gsap.killTweensOf(b.position);
    gsap.to(b.position, { y: b.userData.y - (oui ? 1.5 : 0), duration: oui ? 0.08 : 0.5, ease: oui ? 'power2.in' : 'elastic.out(1.2,.4)' });
  };
  const retirerDernier = () => {
    enfoncer(suite[suite.length - 1]!, false);
    m.sfx.tick(0, 0.12);
    suite = annuler(suite);
    afficher();
  };
  const fumerLieu = (k: number, taille = 1) => {
    const L = m.col.lieux[k];
    m.fumer(L.corps.localToWorld(L.fumee.clone()), taille);
  };

  const visiter = (k: number) => {
    if (occupe) return;
    const avant = suite;
    suite = presser(suite, k);
    const L = m.col.lieux[k];
    gsap.timeline().to(L.corps.scale, { y: 0.82, x: 1.09, z: 1.09, duration: 0.08 }).to(L.corps.scale, { x: 1, y: 1, z: 1, duration: 0.75, ease: 'elastic.out(1.1,.35)' });
    m.sfx.knock();
    if (suite === avant) return;
    carnet.progres();
    enfoncer(k, true);
    fumerLieu(k);
    m.fx.snow(L.g.getWorldPosition(new Vector3()), 7, 0.8, 1, 0.05, 0.12);
    if ('vibrate' in navigator) navigator.vibrate(14);
    afficher();
    sauver();
    if (suite.length < TAILLE) return;
    occupe = true;
    setTimeout(() => void (gagne(suite) ? gagner() : rater()), 900);
  };

  const rater = async () => {
    echecs++;
    const vise = echecs >= 3 ? contredite(suite) : null;
    tournee.classList.add('non');
    m.bella.startle(0.8);
    m.sfx.snow();
    m.sfx.mrr();
    m.secouer(0.9);
    for (let i = 0; i < 4; i++) m.fx.snow(new Vector3((Math.random() - 0.5) * 0.5, SOMMET + 0.75, 0.35), 8, 1.5, 1, 0.07, 0.12);
    while (suite.length) {
      await pause(180);
      retirerDernier();
    }
    tournee.classList.remove('non');
    sauver();
    occupe = false;
    m.say(vise ? 'Non. Et regarde où je regarde.' : ['Je m’en souviendrais, quand même.', 'Atchoum. Non, pas dans cet ordre.'][echecs % 2]!, 4);
    if (!vise) return;
    const v = new Vector3(vise.x * K, 0, vise.z * K).applyAxisAngle(HAUT, m.vue().yaw);
    v.y = SOMMET;
    m.bella.follow(v, 4.5);
  };

  const gagner = async () => {
    p.etape = 2;
    sauver();
    carnet.retirer();
    clavier.remove();
    tournee.classList.add('oui');
    // Les cinq fumées se rejoignent au-dessus de Bella et dessinent une patte.
    // À gauche de la lune : une patte claire sur le ciel sombre se lit mieux que sur la lune.
    const centre = new Vector3(-0.85, SOMMET + 1.35, 0.2);
    const forme = [[0, -0.14, 1.05], [-0.42, 0.14, 0.55], [-0.15, 0.36, 0.58], [0.15, 0.36, 0.58], [0.42, 0.14, 0.55]] as const;
    const lueurs = suite.map((k, i) => {
      const s = glowSprite('#ffd9a0', 0.25, 0.9), L = m.col.lieux[k];
      const de = L.corps.localToWorld(L.fumee.clone()), [x, y, t] = forme[i]!;
      const vers = centre.clone().add(new Vector3(x, y, 0)), o = { u: 0 };
      m.scene.add(s);
      gsap.to(o, {
        u: 1, duration: 1.1, delay: i * 0.09, ease: 'power2.inOut',
        onUpdate: () => {
          s.position.lerpVectors(de, vers, o.u);
          s.position.y += Math.sin(o.u * Math.PI) * 0.5;
          s.material.uniforms.s!.value = 0.25 + t * 0.7 * o.u;
          m.fx.spark(s.position, 1, new Vector3(0, -0.3, 0), 0.4, 1, undefined, 0.04, 0.6);
        },
      });
      m.sfx.box([523.25, 659.25, 783.99, 987.77, 1174.66][i]!, 0.15 + i * 0.16);
      return s;
    });
    m.bella.follow(centre, 3.4);
    await pause(1450);
    // Les lueurs se fondent en une patte de lumière, face à nous.
    const patte = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: pawTexture('#fff3dc', 0.6, 512), transparent: true, depthWrite: false, depthTest: false, opacity: 0.97 }));
    const halo = glowSprite('#ffb040', 2.6, 0);
    patte.position.copy(centre).add(new Vector3(0, 0.1, 0));
    halo.position.copy(patte.position);
    patte.renderOrder = 9;
    halo.renderOrder = 8;
    (halo.material as { depthTest: boolean }).depthTest = false;
    patte.scale.setScalar(0.001);
    m.scene.add(patte, halo);
    const face = () => patte.quaternion.copy(m.cam.quaternion);
    face();
    gsap.to(patte.scale, { x: 1.15, y: 1.15, z: 1, duration: 0.9, ease: 'elastic.out(1,.45)', onUpdate: face });
    gsap.to(halo.material.uniforms.o!, { value: 0.85, duration: 0.25 });
    for (const s of lueurs) gsap.to(s.material.uniforms.o!, { value: 0, duration: 0.3, onComplete: () => void s.removeFromParent() });
    m.sfx.light();
    m.fx.spark(centre, 40, new Vector3(0, 0.2, 1), 3, 1);
    await pause(1700);
    gsap.to(patte.material, { opacity: 0, duration: 0.5, onComplete: () => void patte.removeFromParent() });
    gsap.to(patte.scale, { x: 1.6, y: 1.6, duration: 0.5, onUpdate: face });
    gsap.to(halo.material.uniforms.o!, { value: 0, duration: 0.5, onComplete: () => void halo.removeFromParent() });
    tournee.classList.remove('la');
    setTimeout(() => tournee.remove(), 800);
    m.reveler();
  };

  // ── branchements
  m.crochets.presse = (k) => suite.includes(k);
  let enRoute = false;
  // Toucher une maison suffit : le monde tourne pour l'amener devant Bella, puis la visite compte.
  m.crochets.surLieu = async (k) => {
    if (occupe || enRoute) return;
    if (m.devant() !== k) {
      enRoute = true;
      await m.viser(k);
      enRoute = false;
    }
    visiter(k);
  };
  for (const b of cases)
    b.addEventListener('click', () => {
      if (occupe || !suite.length) return;
      retirerDernier();
      sauver();
    });
  clavier.addEventListener('click', async (e) => {
    const k = (e.target as HTMLElement).dataset.k;
    if (k === undefined || occupe) return;
    m.sfx.start();
    await m.viser(+k);
    visiter(+k);
  });
  ctx.chaque((dt) => {
    if (m.vue().hf < 0.5) return;
    carnet.image(dt);
    if ((fumee += dt) > 1.5 && suite.length) {
      fumee = 0;
      fumerLieu(suite[Math.floor(Math.random() * suite.length)]!, 0.7);
    }
  });
  for (const k of suite) enfoncer(k, true);
  afficher();

  // ── mode d'emploi
  const CONSIGNE = ['La nuit ne se déplie pas sans sa gardienne.', 'Bella a fait cinq visites avant de s’asseoir là. Refais sa tournée.'];
  enregistrerConsigne(21, 'Pli 1', CONSIGNE);
  const emploi = (neige: boolean) =>
    plaque({
      titre: 'Pli 1', bouton: 'C’est parti', neige, calme: m.calme,
      lignes: CONSIGNE,
      souffle: () => {
        m.sfx.start();
        const t = performance.now();
        if (t - dernierSouffle < 110) return;
        dernierSouffle = t;
        m.sfx.snow();
      },
      surFerme: () => {
        m.sfx.start();
        m.sfx.knock();
        tournee.classList.add('la');
        if (p.etape >= 1) return;
        p.etape = 1;
        sauver();
        setTimeout(() => m.say(m.mobile ? 'Glisse : c’est le monde qui tourne, pas moi.' : 'Tourne le monde. Moi, je ne bouge pas.', 6), 500);
      },
    });
  m.crochets.surPlaque = () => { if (!document.getElementById('plaque')) emploi(false); };
  // Une partie sauvée à cinq visites n'attend plus que sa vérification.
  if (suite.length === TAILLE) { suite = []; for (let k = 0; k < NOMS.length; k++) enfoncer(k, false); afficher(); sauver(); }
  if (p.etape < 1) setTimeout(() => emploi(true), 1100);
  else {
    tournee.classList.add('la');
    setTimeout(() => m.say('Te revoilà. On en était là.', 4), 900);
  }
}
