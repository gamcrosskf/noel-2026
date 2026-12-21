import * as THREE from 'three';
import { at, ball, block, extrude, lathe, merge, prep, rivet, type G } from '@/monde/geo';
import { mat } from '@/monde/material';
import { P } from '@/monde/palette';
import { glowSprite } from '@/monde/fx';
import { BAS, PLAFOND, XW, ZF, ZL } from './vitrine';
import { negatif, souvenir, texture, tirageEtoiles } from './photos';

/**
 * La chambre noire : un tiroir en pointe glisse sous la proue, ses deux rabats s'ouvrent à plat.
 * Dessus : l'appareil et sa pellicule, l'agrandisseur, le bac, une lampe inactinique.
 * La corde à linge court le long des avant-toits de la vitrine.
 */
export const COURSE = 0.6; // course du tiroir
const PROF = ZF - ZL; // profondeur du triangle du tiroir
const DESSUS = 0.085;

/** Tirages : 0, 1, 2 souvenirs des plis 1, 2, 3 ; 3 étoiles rondes ; 4 étoiles carrées. */
export const ROND = 3, CARRE = 4;
/** Places sur la corde : pan (0 gauche, 1 droite), position le long du pan. */
const PLACES: [number, number][] = [[0, 0.2], [0, 0.48], [1, 0.62], [0, 0.8], [1, 0.26]];

/** Matériau de tirage : l'image « monte » avec `rev` (0 papier blanc, 1 image), les noirs d'abord. */
export function matTirage(t: THREE.Texture) {
  const rev = { value: 1 };
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.rev = rev;
    s.fragmentShader = 'uniform float rev;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec4 tc=texture2D(map,vMapUv);float l=dot(tc.rgb,vec3(.3,.59,.11));
      float n=sin(vMapUv.x*23.+sin(vMapUv.y*17.)*2.)*.5+.5;n=n*.6+fract(sin(dot(floor(vMapUv*64.),vec2(12.9898,78.233)))*43758.5453)*.4;
      float k=clamp((rev*1.7-l*.9-n*.45+.05)*3.2,0.,1.);
      diffuseColor.rgb*=mix(vec3(.93,.9,.84),tc.rgb,k);`);
  };
  m.customProgramCacheKey = () => 'tirage24';
  return { m, rev };
}

export function construireChambre(parent: THREE.Group) {
  const ajouter = (g: G, m: THREE.Material, p: THREE.Object3D, tag?: string) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    if (tag) o.userData.tag = `ep:24:${tag}`;
    p.add(o);
    return o;
  };
  const mBois = mat({ kind: 'wood' }), mLaiton = mat({ kind: 'brass' }), mG = mat({ kind: 'gouache' });

  // ── le tiroir et ses rabats
  const tiroir = new THREE.Group();
  tiroir.position.set(0, BAS, ZL);
  parent.add(tiroir);
  const tri = new THREE.Shape();
  tri.moveTo(-XW + 0.01, 0);
  tri.lineTo(XW - 0.01, 0);
  tri.lineTo(0, -PROF + 0.01);
  tri.closePath();
  const base = ajouter(merge([extrude(tri, 0.045, 0.012, { color: '#6d3f3a' }).rotateX(-Math.PI / 2).translate(0, 0.004, 0), at(ball(0.026, 10, { color: P.laiton }), 0, 0.035, PROF + 0.012)]), mBois, tiroir, 'tiroir');
  void base;
  const rabats: THREE.Group[] = [];
  const L = Math.hypot(XW, PROF), mRabat = mat({ kind: 'wood', paint: '#3a2236', paint2: '#4a2c46', chips: 0.3 });
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * XW, 0.06, 0);
    pivot.rotation.y = -Math.atan2(PROF, -sx * XW) * 1 + (sx < 0 ? 0 : 0);
    // hinge : du coin arrière vers la pointe
    pivot.rotation.y = sx < 0 ? -Math.atan2(PROF, XW) : -Math.atan2(PROF, -XW);
    tiroir.add(pivot);
    const s = new THREE.Shape(), h = L / 2;
    s.moveTo(0.005, 0);
    s.lineTo(L - 0.005, 0);
    s.lineTo(h, -sx * h * 0.98);
    s.closePath();
    // forme dans le plan local x-z (rotateX), épaisseur centrée sur la charnière
    const g = extrude(s, 0.024, 0.008, { color: '#fff' }).rotateX(Math.PI / 2).translate(0, 0.012, 0);
    ajouter(g, mRabat, pivot, 'tiroir');
    // marqueterie : un liseré de laiton
    rabats.push(pivot);
  }
  const replier = (u: number) => { rabats[0]!.rotation.x = -Math.PI * u; rabats[1]!.rotation.x = Math.PI * u; };

  // ── le nécessaire, posé sur le tiroir ouvert
  const kit = new THREE.Group();
  kit.position.y = DESSUS;
  tiroir.add(kit);

  // appareil argentique : cuir sombre, capot crème, objectif de laiton
  const appareil = new THREE.Group();
  appareil.position.set(-0.46, 0, 0.42);
  appareil.rotation.y = 0.35;
  kit.add(appareil);
  const corpsApp = new THREE.Group();
  appareil.add(corpsApp);
  corpsApp.name = 'ch24:appareil';
  ajouter(merge([at(block(0.26, 0.12, 0.085, { color: '#3a2323', b: 0.025 }), 0, 0.075, 0), at(block(0.262, 0.035, 0.088, { color: '#e8d3a4', b: 0.012 }), 0, 0.152, 0), at(block(0.09, 0.05, 0.07, { color: '#e8d3a4', b: 0.015 }), -0.01, 0.18, 0)]), mG, corpsApp, 'appareil');
  ajouter(merge([
    lathe([[0.052, 0], [0.052, 0.025], [0.046, 0.03], [0.042, 0.03], [0.042, 0.055], [0.036, 0.06], [0.026, 0.06]], 24, { color: P.laiton, er: 0.02 }).rotateX(Math.PI / 2).translate(-0.01, 0.075, 0.04),
    at(rivet(0.016, { color: '#ffcf7a' }), 0.085, 0.175, 0, -Math.PI / 2),
    at(block(0.05, 0.015, 0.02, { color: P.laiton, b: 0.005 }), -0.085, 0.178, 0),
    lathe([[0.018, 0], [0.018, 0.02], [0.012, 0.03], [0.001, 0.03]], 12, { color: P.laiton }).translate(0.06, 0.17, 0),
  ]), mLaiton, corpsApp, 'appareil');
  const lentille = new THREE.Mesh(new THREE.CircleGeometry(0.027, 24), new THREE.MeshStandardMaterial({ color: '#1d2a3a', roughness: 0.08, metalness: 0.4, emissive: '#3a1a10', emissiveIntensity: 0.4 }));
  lentille.position.set(-0.01, 0.075, 0.101);
  corpsApp.add(lentille);
  // volet arrière, charnière sur le côté
  const volet = new THREE.Group();
  volet.position.set(-0.13, 0.075, -0.043);
  corpsApp.add(volet);
  ajouter(at(block(0.25, 0.11, 0.014, { color: '#2e1c1c', b: 0.006 }), 0.125, 0, -0.004), mG, volet, 'appareil');
  // compteur de vues
  const flash = glowSprite('#fff2d8', 1.4, 0);
  flash.position.set(-0.01, 0.1, 0.12);
  appareil.add(flash);

  // la cartouche, cachée dans l'appareil jusqu'à son ouverture
  const cartouche = new THREE.Group();
  cartouche.position.set(-0.04, 0.0, 0.15);
  cartouche.scale.setScalar(0.0001);
  appareil.add(cartouche);
  ajouter(merge([
    prep(new THREE.CylinderGeometry(0.03, 0.03, 0.075, 18), { color: '#e0932f', er: 0.02 }).translate(0, 0.0375, 0),
    prep(new THREE.CylinderGeometry(0.031, 0.031, 0.02, 18), { color: '#1c1a2a' }).translate(0, 0.045, 0),
    prep(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 10), { color: '#c9c4bc' }).translate(0, 0.083, 0),
  ]), mG, cartouche, 'amorce');

  // la pellicule : une bande qu'on tire de la cartouche vers l'agrandisseur
  const vues = [0, 1, 2].map(souvenir);
  const etoiles = [tirageEtoiles(0), tirageEtoiles(1)];
  const tNeg = texture(negatif([...vues, ...etoiles]));
  tNeg.wrapS = THREE.ClampToEdgeWrapping;
  const bandeMat = new THREE.MeshStandardMaterial({ map: tNeg, roughness: 0.35, emissive: '#5a1e08', emissiveIntensity: 0.25, side: THREE.DoubleSide });
  const bande = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0).rotateX(-Math.PI / 2), bandeMat);
  bande.castShadow = true;
  bande.userData.tag = 'ep:24:amorce';
  const LONG = 0.36;
  bande.position.set(-0.3, 0.004, 0.58);
  bande.rotation.y = 0.12;
  bande.scale.set(0.0001, 1, 1);
  kit.add(bande);
  const amorce = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  amorce.userData.tag = 'ep:24:amorce';
  bande.add(amorce);
  const tirer = (u: number) => {
    const l = Math.max(0.0001, u * LONG);
    bande.scale.x = l;
    bandeMat.map!.repeat.set(Math.min(1, l / (LONG * 1.05)), 1);
    amorce.position.x = 1;
    amorce.scale.set(1 / l, 1, 1);
  };

  // agrandisseur : plateau, colonne, tête qui coulisse, lampe et objectif
  const agr = new THREE.Group();
  agr.position.set(0.02, 0, 0.36);
  kit.add(agr);
  ajouter(merge([
    at(block(0.32, 0.025, 0.3, { color: '#7a4a3a', b: 0.01 }), 0, 0.0125, 0.05),
    at(block(0.22, 0.008, 0.17, { color: '#f4ead8', b: 0.003 }), 0, 0.028, 0.08),
  ]), mBois, agr);
  ajouter(merge([
    prep(new THREE.CylinderGeometry(0.014, 0.016, 0.5, 10), { color: P.laiton, er: 0.02 }).translate(0, 0.27, -0.07),
    lathe([[0.03, 0], [0.03, 0.02], [0.02, 0.03], [0.001, 0.03]], 12, { color: P.laiton }).translate(0, 0.02, -0.07),
    at(ball(0.02, 10, { color: '#ffcf7a' }), 0, 0.52, -0.07),
  ]), mLaiton, agr);
  const tete = new THREE.Group();
  tete.position.set(0, 0.3, -0.07);
  agr.add(tete);
  ajouter(merge([
    at(block(0.05, 0.05, 0.08, { color: '#2b2f78', b: 0.012 }), 0, 0, 0.04),
    lathe([[0.001, 0.1], [0.04, 0.095], [0.065, 0.07], [0.072, 0.035], [0.07, 0], [0.06, -0.006], [0.001, -0.006]], 22, { color: '#2b2f78', er: 0.03 }).translate(0, 0.03, 0.11),
    at(block(0.09, 0.05, 0.09, { color: '#1c1a2a', b: 0.012 }), 0, 0.0, 0.11),
  ]), mat({ kind: 'wood', paint: '#2b2f78', paint2: '#3a3f9a', chips: 0.35 }), tete, 'tete');
  ajouter(merge([
    lathe([[0.03, 0], [0.032, -0.02], [0.026, -0.05], [0.02, -0.052]], 18, { color: P.laiton, er: 0.02 }).translate(0, -0.03, 0.11),
    at(rivet(0.012, { color: '#ffcf7a' }), 0.07, 0.04, 0.11, 0, Math.PI / 2),
  ]), mLaiton, tete, 'tete');
  const molette = ajouter(lathe([[0.03, -0.012], [0.034, 0], [0.03, 0.012]], 14, { color: P.airelle, er: 0.02 }).rotateZ(Math.PI / 2), mat({ kind: 'gouache' }), tete, 'tete');
  molette.position.set(0.05, 0, 0.03);
  const cibleTete = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), new THREE.MeshBasicMaterial({ visible: false }));
  cibleTete.position.set(0, 0.01, 0.08);
  cibleTete.userData.tag = 'ep:24:tete';
  tete.add(cibleTete);
  // lumière projetée sur le papier : floue ou nette selon la hauteur de la tête
  const tPlanche = texture(negatif([...vues, ...etoiles]));
  const proj = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: tPlanche }, flou: { value: 0.05 }, lum: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D map;uniform float flou,lum;
        void main(){vec3 c=vec3(0.);for(int i=0;i<16;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/16.)*flou;c+=texture2D(map,u+vec2(cos(a),sin(a))*r*vec2(.3,1.)).rgb;}c/=16.;
        float g=fract(sin(dot(floor(u*vec2(560.,150.)),vec2(12.9898,78.233)))*43758.5);c*=1.+(g-.5)*.9*(1.-smoothstep(.0,.03,flou));
        float e=smoothstep(.5,.47,abs(u.x-.5))*smoothstep(.5,.4,abs(u.y-.5));gl_FragColor=vec4(c*vec3(1.,.82,.55)*lum*e,1.);}`,
    }),
  );
  proj.position.set(0, 0.034, 0.08);
  proj.renderOrder = 3;
  agr.add(proj);
  const cone = glowSprite('#ffd9a0', 0.5, 0);
  cone.position.set(0, 0.2, 0.08);
  agr.add(cone);

  // bac : émail blanc, bord rouge, révélateur ; il se berce
  const bac = new THREE.Group();
  bac.position.set(0.47, 0, 0.42);
  bac.rotation.y = -0.3;
  kit.add(bac);
  const bacCorps = new THREE.Group();
  bac.add(bacCorps);
  bacCorps.name = 'ch24:bac';
  {
    const g: G[] = [at(block(0.28, 0.012, 0.21, { color: '#efe8dc', b: 0.005 }), 0, 0.006, 0)];
    for (const s of [-1, 1]) {
      g.push(at(block(0.28, 0.05, 0.014, { color: '#efe8dc', b: 0.006 }), 0, 0.03, s * 0.105));
      g.push(at(block(0.014, 0.05, 0.21, { color: '#efe8dc', b: 0.006 }), s * 0.14, 0.03, 0));
    }
    const rouge = merge([-1, 1].flatMap((s) => [
      at(block(0.29, 0.01, 0.018, { color: P.airelle, b: 0.004 }), 0, 0.058, s * 0.105),
      at(block(0.018, 0.01, 0.22, { color: P.airelle, b: 0.004 }), s * 0.14, 0.058, 0),
    ]));
    ajouter(rouge, mat({ kind: 'gouache', ss: 0.6 }), bacCorps, 'bac');
    const cadre = merge(g);
    ajouter(cadre, mat({ kind: 'gouache', ss: 0.6 }), bacCorps, 'bac');
  }
  const liquide = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.19, 12, 8).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, pente: { value: 0 }, agite: { value: 0 } },
      vertexShader: `uniform float t,pente,agite;varying vec2 u;varying float h;void main(){u=uv;vec3 p=position;h=p.x*pente*2.+sin(p.x*60.-t*7.)*.002*agite+sin(p.z*50.+t*5.)*.0015*agite;p.y+=h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 u;varying float h;uniform float t,agite;void main(){float r=sin(u.x*40.+t*3.+sin(u.y*20.))*.5+.5;vec3 c=mix(vec3(.42,.06,.08),vec3(.95,.35,.25),r*.25+h*60.+.1);float a=.38+r*.08;c+=pow(r,8.)*vec3(1.,.6,.5)*.4*(.3+agite);gl_FragColor=vec4(c,a);}`,
    }),
  );
  liquide.position.y = 0.035;
  liquide.renderOrder = 3;
  bacCorps.add(liquide);
  const cibleBac = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.28), new THREE.MeshBasicMaterial({ visible: false }));
  cibleBac.position.y = 0.05;
  cibleBac.userData.tag = 'ep:24:bac';
  bac.add(cibleBac);

  // lampe inactinique : une lueur rouge qui fait « chambre noire »
  const lampe = new THREE.Group();
  lampe.position.set(0.62, 0, 0.12);
  kit.add(lampe);
  ajouter(merge([
    lathe([[0.03, 0], [0.032, 0.02], [0.012, 0.03], [0.012, 0.12], [0.02, 0.125]], 12, { color: P.laiton }),
    at(block(0.07, 0.06, 0.05, { color: '#2b2f78', b: 0.012 }), 0, 0.15, 0),
  ]), mLaiton, lampe);
  const verreRouge = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(2.2) }));
  verreRouge.position.set(0, 0.15, 0.026);
  lampe.add(verreRouge);
  const lueurRouge = glowSprite('#ff3020', 1.1, 0.7);
  lueurRouge.position.set(0, 0.15, 0.06);
  lampe.add(lueurRouge);

  // ── tirages : trois souvenirs, deux d'étoiles (rond et carré)
  const tVues = [...vues, ...etoiles].map(texture);
  const tirages = tVues.map((t, k) => {
    const { m, rev } = matTirage(t);
    const etoile = k >= ROND;
    const w = etoile ? 0.17 : 0.15, h = etoile ? 0.17 : 0.19;
    let geo: THREE.BufferGeometry;
    if (k === ROND) geo = new THREE.CircleGeometry(w / 2, 40);
    else geo = new THREE.PlaneGeometry(w, h);
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    o.userData.tag = `ep:24:tirage:${k}`;
    o.name = `ch24:tirage:${k}`;
    const g = new THREE.Group();
    g.add(o);
    // la pince à linge, au-dessus
    const pince = ajouter(merge([at(block(0.016, 0.05, 0.012, { color: '#d9b07a', b: 0.004 }), -0.005, 0, 0.004), at(block(0.016, 0.05, 0.012, { color: '#c99a62', b: 0.004 }), 0.005, 0, -0.004)]), mBois, g);
    pince.position.y = (etoile ? 0.085 : h / 2) + 0.005;
    pince.visible = false;
    return { g, o, m, rev, w, h, pince };
  });

  // ── la corde à linge, le long des avant-toits
  const yCorde = PLAFOND + 0.065;
  const pans = [
    [new THREE.Vector3(-XW - 0.07, yCorde, ZL + 0.02), new THREE.Vector3(0, yCorde, ZF + 0.1)],
    [new THREE.Vector3(0, yCorde, ZF + 0.1), new THREE.Vector3(XW + 0.07, yCorde, ZL + 0.02)],
  ];
  const surCorde = (pan: number, t: number) => {
    const [a, b] = pans[pan]!;
    return a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.05, 0));
  };
  const corde = new THREE.Group();
  parent.add(corde);
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) pts.push(surCorde(0, i / 24));
    for (let i = 1; i <= 24; i++) pts.push(surCorde(1, i / 24));
    const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.006, 5), new THREE.MeshStandardMaterial({ color: '#e8d6b0', roughness: 0.8 }));
    c.castShadow = true;
    corde.add(c);
    ajouter(merge([at(ball(0.02, 8, { color: P.laiton }), pans[0]![0]!.x, yCorde, pans[0]![0]!.z), at(ball(0.02, 8, { color: P.laiton }), 0, yCorde + 0.005, ZF + 0.1), at(ball(0.02, 8, { color: P.laiton }), pans[1]![1]!.x, yCorde, pans[1]![1]!.z)]), mLaiton, corde);
  }
  /** Pose d'un tirage accroché : position, orientation (face au dehors du pan). */
  const place = (k: number) => {
    const [pan, t] = PLACES[k]!, p = surCorde(pan, t), tr = tirages[k]!;
    p.y -= (k >= ROND ? 0.085 : tr.h / 2) + 0.01;
    return { p, ry: pan === 0 ? -Math.PI / 4 : Math.PI / 4 };
  };
  const accrocher = (k: number) => {
    const tr = tirages[k]!, { p, ry } = place(k);
    parent.add(tr.g);
    tr.g.position.copy(p);
    tr.g.rotation.set(0, ry, 0);
    tr.g.scale.setScalar(1);
    tr.pince.visible = true;
    tr.rev.value = 1;
  };
  /** Position d'un tirage au fond du bac (repère du bac). */
  const auBain = (k: number) => {
    const tr = tirages[k]!;
    bacCorps.add(tr.g);
    tr.g.position.set(-0.06 + k * 0.03, 0.018 + k * 0.002, -0.03 + (k % 2) * 0.04);
    tr.g.rotation.set(-Math.PI / 2, 0, (k - 2) * 0.2);
    tr.g.scale.setScalar(0.8);
    tr.pince.visible = false;
  };

  return {
    tiroir, kit, replier, appareil, corpsApp, volet, flash, cartouche, bande, tirer, LONG, agr, tete, molette, proj, cone,
    bac, bacCorps, liquide, lampe, lueurRouge, tirages, accrocher, auBain, place, corde, vues, etoiles,
  };
}
export type Chambre = ReturnType<typeof construireChambre>;
