// @ts-nocheck
import './style.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import skranjiUrl from '@fontsource/skranji/files/skranji-latin-700-normal.woff?url';
import { U, envTexture } from './material';
import { woodTexture, strokeTexture } from './textures';
import { buildBox, lidTop, H, MY } from './box';
import { Bella } from './bella';
import { buildDecor, buildSky, Garland, MOON_DIR, DECK } from './decor';
import { Bursts, glowSprite, makePost, mist, snowfall } from './fx';
import { JOUR_1 } from './palette';
import { Sfx } from './audio';
import { buildColline, bosse, K, SOMMET, lancerNeige } from './colline';
import { pawTexture } from './textures2';
import { prechauffer } from './cuisson';

const q = new URLSearchParams(import.meta.env.MODE === 'production' ? '' : location.search), STILL = q.has('still'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(pointer: coarse)').matches; const $ = (s: string) => document.querySelector(s) as HTMLElement; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tick = () => new Promise(r => setTimeout(r, 0));

/** Branchements posés par l'épisode en cours. */
export interface Crochets {
  surLieu(k: number): void; surPlaque(): void; presse(k: number): boolean; surRevele(): void; surOuvert(): void; image(dt: number, t: number): void;
  /** Lampion ou glace touchés : l'appli décide d'approcher la face ou d'expliquer qu'elle est gelée. */
  /** doux : toucher indirect (bois d'une face, objet d'un pli) ; renvoyer false pour le laisser au monde. */
  choisirJour(jour: number, doux?: boolean): boolean | void;
  /** Objet marqué « ep:<jour>:<nom> » : toucher, ou saisir puis glisser (renvoyer true pour garder le doigt). */
  toucher(cle: string, h: THREE.Intersection): void; saisir(cle: string, h: THREE.Intersection): boolean; glisser(x: number, y: number): void; lacher(x: number, y: number): void;
}
export interface OptionsMonde { revele: boolean; ouvert: boolean }
export async function creerMonde(opt: OptionsMonde) {
  const crochets: Crochets = { surLieu() {}, surPlaque() {}, presse: () => false, surRevele() {}, surOuvert() {}, image() {}, choisirJour() {}, toucher() {}, saisir: () => false, glisser() {}, lacher() {} };
  const t0 = performance.now(); const neigeP = lancerNeige(opt.revele || q.has('boite') ? 512 : 2048); await Promise.all([document.fonts.load('700 100px Skranji'), document.fonts.load('600 20px Grenze'), prechauffer()]);
  const canvas = $('#scene') as HTMLCanvasElement; const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; let dpr = Math.min(devicePixelRatio, mobile ? 1.75 : 2); r.setPixelRatio(dpr);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .5, 160); scene.fog = new THREE.Fog('#5f9fb4', 11, 46);
  U.tWood.value = woodTexture(); await tick(); U.tStroke.value = strokeTexture(); await tick(); scene.environment = envTexture(r); scene.environmentIntensity = .75;
  const font = new Font(new TTFLoader().parse(await (await fetch(skranjiUrl)).arrayBuffer()) as any); const ciel = buildSky(scene); await tick();
  // ── lumière : une chaude qui raconte, une lune froide qui découpe, des ombres prune
  const key = new THREE.DirectionalLight('#ffd9a6', 2.5); key.position.set(-5.2, 7.2, 6.4); key.target.position.set(0, .6, 0); key.castShadow = true; key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); const sc = key.shadow.camera; sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 24; key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 3; scene.add(key, key.target);
  const moon = new THREE.DirectionalLight('#8fd8ff', 1.25); moon.position.copy(MOON_DIR).multiplyScalar(20); scene.add(moon); scene.add(new THREE.HemisphereLight('#6a86e6', '#54408c', 1.0));
  const avant = scene.children.length; const decor = buildDecor(scene); await tick(); const box = buildBox(font); await tick(); const rig = new THREE.Group(); scene.add(rig); rig.add(box.yaw); const bella = new Bella(); const catRig = new THREE.Group(); rig.add(catRig); catRig.add(bella.root); bella.root.scale.setScalar(1.16); const garland = new Garland(scene); mist(scene); const terrasse = scene.children.slice(avant).filter(o => o !== rig); const snow = snowfall(scene, mobile ? 520 : 900), fx = new Bursts(scene), sfx = new Sfx();
  const face20 = box.faces[0].group, gemGlow = glowSprite('#ff8a2a', 1.5, .30), openGlow = glowSprite('#ffa040', 4.2, 0); gemGlow.position.z = .2; openGlow.position.z = .25; face20.add(gemGlow, openGlow); const lampGlow = glowSprite('#ff9a3a', 3.0, 0); garland.group.add(lampGlow); const lampGlows = garland.lamps.map((_, i) => { if (!i) return lampGlow; const g = glowSprite('#ff9a3a', 3.0, 0); garland.group.add(g); return g; });
  const wisp = new THREE.Group(), wc = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2a0').multiplyScalar(3) })); wisp.add(wc, glowSprite('#ffb040', 1.5, .9)); wisp.visible = false; scene.add(wisp);
  const col = buildColline(await neigeP); scene.add(col.root); const CAP_LUNE = q.get('cap') === 'lune'; // variante du document : Bella dos au joueur, face à la lune
  // hf : 1 = colline du pli 1, 0 = boîte révélée sur la terrasse
  let hf = opt.revele || q.has('boite') ? 0 : 1; const montre = () => { for (const o of terrasse) o.visible = hf < .999; box.yaw.visible = hf < .999; col.root.visible = hf > .001; }; 
  const pattesFumee = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.34, .34), new THREE.MeshBasicMaterial({ map: pawTexture('#fff3e2'), transparent: true, opacity: 0, depthWrite: false, color: '#e9e4ff' })); m.visible = false; m.renderOrder = 7; scene.add(m); return m; }); let pfi = 0;
  const fumer = (p: THREE.Vector3, s = 1) => { const m = pattesFumee[pfi++ % 14], x = p.x; m.visible = true; m.position.copy(p); m.quaternion.copy(cam.quaternion); const o = { u: 0 }, r = (Math.random() - .5) * .5; gsap.to(o, { u: 1, duration: 2.6, ease: 'power1.out', onUpdate: () => { m.position.set(x + Math.sin(o.u * 5) * .07, p.y + o.u * 1.25, p.z); m.quaternion.copy(cam.quaternion); m.rotateZ(r + Math.sin(o.u * 4) * .15); m.scale.setScalar(s * (.25 + o.u * .95)); (m.material as any).opacity = Math.min(1, o.u * 8) * (1 - o.u) ** .7 * .95; }, onComplete: () => { m.visible = false; } }); };
  const post = makePost(r, scene, cam, mobile ? 2 : 4);

  // ── cadrage : deux compositions, pas une seule rétrécie
  let portrait = false, dist = 10, distH = 12, tgt = V(0, 1.7, 0); const fogS = scene.fog as THREE.Fog;
  const layout = () => { const w = innerWidth, h = innerHeight, a = w / h; portrait = a < .85; cam.aspect = a; const tn = Math.tan(cam.fov * Math.PI / 360); const needH = portrait ? 6.6 : 6.0, needW = portrait ? 3.45 : 5.2; dist = Math.max(needH / 2 / tn, needW / 2 / tn / a) + 1; tgt.set(0, portrait ? 1.62 : 1.52, 0); distH = Math.max((portrait ? 4.0 : 4.6) / 2 / tn / Math.min(a, 1.15), 4.9 / 2 / tn) + (portrait ? .6 : 0); fogS.near = dist + 2.5; fogS.far = dist + 38; const vis = 2 * tn * dist * a; if (portrait) garland.layout(Math.min(vis * .47, 2.4), 5.36, .22, -.7, Math.min(.86, vis * .205), [-.80, -.40, 0, .40, .80]); else garland.layout(Math.min(vis * .36, 4.3), 4.72, .5, -1.0, .96, [-.80, -.42, .33, .60, .87]); cam.updateProjectionMatrix(); r.setPixelRatio(dpr); r.setSize(w, h, false); post.c.setPixelRatio(dpr); post.c.setSize(w, h); post.grade.uniforms.uAsp.value = a; snow.uniforms.h.value = h * dpr * 2; }; layout(); addEventListener('resize', layout);

  // ── parole de Bella : unique zone de texte du jeu
  const bubble = $('#bubble'), btxt = $('#bubble p'); let bT = 0; const say = (s: string, d = 4.2) => { btxt.textContent = s; bubble.classList.remove('on'); void bubble.offsetWidth; bubble.classList.add('on'); bT = d; };
  const pick = (a: string[]) => a[(Math.random() * a.length) | 0];

  // ── ressorts de la boîte
  const J = { x: 0, vx: 0, z: 0, vz: 0, s: 0, vs: 0 }; let yaw = q.has('yaw') ? +q.get('yaw')! : STILL ? -.34 : -.34, yv = 0, pit = q.has('pit') ? +q.get('pit')! : .135, pitT = pit, stepAcc = 0, drag = false, snap: number | null = null, gust = 0, gustT = 3, open20 = false, busy = false, shake = 0;
  const jelly = (p: THREE.Vector3, f = 1) => { J.vz -= p.x * 1.5 * f; J.vx += p.z * 1.2 * f; J.vs -= 1.7 * f; };
  const shedSnow = (n: number) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random(), x = Math.cos(a) * 1.28, z = Math.sin(a) * 1.28; fx.snow(box.yaw.localToWorld(V(x, H + .4, z)), 2, .8, .7, .10, .1); } };
  const clock = { t: 0 };

  // ── ouverture de la face du 21 : anticipation, mécanique, révélation, récompense
  const solve = () => {
    if (busy) return; busy = true; const m = box.m20, wp = () => face20.getWorldPosition(V()), tl = gsap.timeline({ onComplete: () => { busy = false; } });
    if (open20) { busy = false; return; }
    open20 = true; sfx.tick(); bella.follow(wp(), 3.2);
    tl.to(m.core.position, { z: -.0, duration: .12, ease: 'power2.in' }, 0).to(J, { s: -.045, duration: .14 }, 0).call(() => sfx.knock(), [], .1).to(m.core.position, { z: .12, duration: .5, ease: 'elastic.out(1.2,.4)' }, .14).to(m.gemMat.uniforms.k, { value: 1.7, duration: .4 }, .1);
    m.bolts.forEach((b, i) => { const t = .34 + i * .055; tl.to(b.position, { z: .17, duration: .22, ease: 'back.out(4)' }, t).to(b.rotation, { z: b.rotation.z + 2.1, duration: .3 }, t).call(() => sfx.tick(0, .14), [], t); });
    tl.to(m.ring.rotation, { z: -.35, duration: .32, ease: 'power2.inOut' }, .55).to(m.ring.rotation, { z: Math.PI * 1.5, duration: 1.15, ease: 'back.out(1.5)' }, .87); for (let i = 0; i < 14; i++) tl.call(() => sfx.tick(0, .09), [], .9 + .75 * Math.pow(i / 14, 1.7));
    tl.to(m.core.scale, { x: .02, y: .02, z: .02, duration: .22, ease: 'back.in(3)' }, 1.32).set(m.core.scale, { x: .0001, y: .0001, z: .0001 }, 1.55); m.petals.forEach((p, i) => { const t = 1.5 + i * .03; tl.to(p.rotation, { z: -.62, duration: .55, ease: 'back.out(1.5)' }, t).to(p.position, { x: .12, y: .60, duration: .55, ease: 'power3.inOut' }, t); });
    tl.set(m.dio.scale, { x: .3, y: .1, z: .3 }, 1.4).to(m.dio.scale, { x: 1, z: 1, y: 1, duration: .9, ease: 'elastic.out(1,.45)' }, 1.72).to(m.light, { intensity: .42, duration: .25 }, 1.55).to(m.back.material.uniforms.k, { value: 1, duration: .3 }, 1.5).to(openGlow.material.uniforms.o, { value: .75, duration: .16 }, 1.58).to(openGlow.material.uniforms.o, { value: .14, duration: 1.1 }, 1.78).to(gemGlow.material.uniforms.o, { value: 0, duration: .3 }, 1.3);
    tl.call(() => { sfx.open(); const p = wp(), d = p.clone().setY(0).normalize().setY(.25); fx.spark(p, 70, d, 4.6, .8); jelly(V(0, 0, 1), 1.6); J.vs += 2.6; shedSnow(14); sfx.snow(); gust = 1.1; bella.startle(.7); shake = .6; }, [], 1.6);
    tl.call(() => flame(wp()), [], 2.15).call(() => crochets.surOuvert(), [], 4.0);
  };
  // la flamme quitte la boîte et va allumer le premier lampion, Bella la suit des yeux
  const flame = (from: THREE.Vector3, i = 0) => { const L = garland.lamps[i]; if (L.light > .5) return; const to = L.g.getWorldPosition(V()).add(V(0, -.6 * L.g.scale.x, 0)); const c = new THREE.CatmullRomCurve3([from, from.clone().add(V(.9, .5, 1.3)), V(1.1, 3.0, 1.3), V(-.2, 4.0, 1.1), to.clone().add(V(.5, .5, .5)), to]); const o = { u: 0 }; wisp.visible = true; sfx.whoosh(); bella.follow(wisp.position, 2.2); gsap.to(o, { u: 1, duration: 1.65, ease: 'power1.inOut', onUpdate: () => { wisp.position.copy(c.getPoint(o.u)); fx.spark(wisp.position, 2, V(0, -.2, 0), .5, 1, ['#ffc152', '#ff8a3a'], .05, .7); }, onComplete: () => { wisp.visible = false; gsap.to(L, { light: 1, duration: .9, ease: 'elastic.out(1,.35)' }); gsap.to(lampGlows[i].material.uniforms.o, { value: .34, duration: .5 }); garland.bump(i, 3.2); fx.spark(to.clone().add(V(0, 0, .3)), 34, V(0, .3, .6), 2.6, 1); sfx.light(); } }); };
  if (q.has('lit')) { garland.lamps[0].light = 1; lampGlow.material.uniforms.o.value = .34; }

  // ── gestes
  const ptr = new THREE.Vector2(0, .1), ray = new THREE.Raycaster(); let dtap = 0, pince = 0; const doigts = new Map<number, [number, number]>(); let px = 0, py = 0, sx = 0, sy = 0, st = 0, moved = false, last = 0; let pickables: THREE.Object3D[] = [], sale = true, saisie = -1, fige = false; const cibles = () => { if (sale) { pickables = []; scene.traverse(o => { if (o.userData.tag) pickables.push(o); }); sale = false; } return pickables; };
  const cast = (x: number, y: number) => { ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); return ray.intersectObjects(cibles(), false).find(h => { const p = h.object.parent!; let v = true; h.object.traverseAncestors(o => { if (!o.visible) v = false; }); return v && h.object.visible && !(h.object.userData.tag === 'knock' && inHole(h.point)) && p.visible; }); };
  const inHole = (p: THREE.Vector3) => { const l = box.yaw.worldToLocal(p.clone()); return l.z > .3 && Math.hypot(l.x, l.y - 1.02) < .40; };
  const tap = (x: number, y: number) => {
    const h = cast(x, y); if (!h) return; const [tag, a] = (h.object.userData.tag as string).split(':'), p = h.point, n = h.face!.normal.clone().transformDirection(h.object.matrixWorld);
    if (tag === 'ep') return crochets.toucher((h.object.userData.tag as string).slice(3), h);
    if (hf > .5) { const now = performance.now(); if (now - dtap < 330 && tag !== 'plaque') { dtap = 0; if (zkT < .9) zkT = 1; else { zkT = .36; focL.copy(col.root.worldToLocal(p.clone())); } return; } dtap = now; }
    if (tag === 'plaque') { sfx.tick(); return crochets.surPlaque(); }
    if ((tag === 'neige' || tag === 'boule') && hf > .5 && !busy) { let kp = -1, dm = .55; col.lieux.forEach((L, k) => { const d = L.g.getWorldPosition(V()).distanceTo(p); if (d < dm) { dm = d; kp = k; } }); if (kp >= 0) return crochets.surLieu(kp); }
    if (tag === 'neige' || tag === 'boule') { fx.snow(p, 6, .7, .9, .05, .05); sfx.snow(); if (tag === 'boule') gsap.fromTo(col.boule.scale, { y: .8, x: 1.12, z: 1.12 }, { x: 1, y: 1, z: 1, duration: .8, ease: 'elastic.out(1,.35)' }); return; }
    if (tag === 'lieu') { if (!busy) crochets.surLieu(+a); return; }
    if (tag === 'core' || tag === 'inside') return solve();
    if (tag === 'ring') { if (busy) return; if (!open20 && hf < .5) return solve(); sfx.tick(); gsap.to(box.m20.ring.rotation, { z: '+=' + Math.PI / 5, duration: .5, ease: 'back.out(2.4)' }); fx.spark(p, 6, n, 1.6, .8); return; }
    if (tag === 'bella') { bella.pet(); sfx.mrr(); sfx.purr(); say(pick(['Encore. Derrière l’oreille.', 'Je surveille la boîte. C’est un vrai métier.', 'Chaque boîte appartient au premier chat assis dessus.']), 3.4); return; }
    if (tag === 'lamp') { const i = +a; garland.bump(i, (i & 1 ? 1 : -1) * 3.4); crochets.choisirJour(JOUR_1 + i); if (garland.lamps[i].light > .5) { fx.spark(p, 14, V(0, .3, .7), 1.8, 1); sfx.box(784); } else { sfx.tick(); if (!i && !open20) say('Celui-là attend sa flamme. Essaie la patte d’ambre.', 3.2); } return; }
    if (tag === 'ice') { sfx.ice(); jelly(box.yaw.worldToLocal(p.clone()).applyAxisAngle(V(0, 1, 0), yaw), .5); fx.spark(p, 16, n, 2.4, .9, ['#a6ebe6', '#ffffff', '#4fb4d8'], .06, .8); const ic = box.faces[+a - JOUR_1].ice!; gsap.fromTo(ic.scale, { x: 1.03, z: 1.03 }, { x: 1, z: 1, duration: .5, ease: 'elastic.out(1,.3)' }); bella.follow(p.clone(), 1.2); crochets.choisirJour(+a); return; }
    if (tag === 'bell') { const b = box.faces[1].bells![+a]; sfx.bell(+a); gsap.fromTo(b.rotation, { z: .5 }, { z: 0, duration: 1.8, ease: 'elastic.out(1,.18)' }); fx.spark(p, 5, n, 1.4, .9); return; }
    if (tag === 'snow' || tag === 'ground') { const m = decor.stamp(p, n, Math.atan2(cam.position.x - p.x, cam.position.z - p.z) + Math.PI + (Math.random() - .5) * .6, tag === 'snow' ? .8 : 1.1); if (tag === 'snow') box.lidGroup.attach(m); else if (m.parent !== scene) scene.attach(m); gsap.fromTo(m.scale, { x: 1.7, y: 1.7 }, { x: m.scale.x, y: m.scale.y, duration: .25, ease: 'power3.out' }); fx.snow(p, 7, .8, .9, .07, .08); sfx.snow(); return; }
    if (tag === 'camera') { sfx.shutter(); gsap.fromTo(post.grade.uniforms.uFlash, { value: .9 }, { value: 0, duration: .7, ease: 'power2.out' }); gsap.fromTo(decor.cam.scale, { y: .8, x: 1.1, z: 1.1 }, { y: 1, x: 1, z: 1, duration: .7, ease: 'elastic.out(1,.35)' }); bella.pupil = 0; bella.follow(p.clone(), 1.6); say('J’ai cligné. On la refait.', 3); return; }
    if (tag === 'mug') { sfx.tick(); gsap.fromTo(decor.mug.rotation, { z: .22 }, { z: 0, duration: 1.3, ease: 'elastic.out(1,.22)' }); bella.follow(p.clone(), 1.8); say('Près du bord, cette tasse. Très près du bord.', 3.2); return; }
    if (tag === 'arm' || tag === 'vinyl' || tag === 'knob') { sfx.step(); gsap.fromTo(decor.arm.rotation, { x: -.10 }, { x: 0, duration: .9, ease: 'elastic.out(1,.3)' }); yv += 2.2; if (tag === 'vinyl') say('Tourne la boîte, le disque joue.', 3); return; }
    // toc : le bois répond
    if (tag === 'knock' || tag === 'lid' || tag === 'cab' || tag === 'bolt') { if (hf < .5 && !fige && tag !== 'lid') { const l = box.yaw.worldToLocal(p.clone()); if (l.y > .3 && l.y < H - .35) { const k = ((Math.round(Math.atan2(l.x, l.z) / (Math.PI / 2)) % 4) + 4) % 4, an = k * Math.PI / 2, prof = l.x * Math.sin(an) + l.z * Math.cos(an), lat = Math.abs(l.x * Math.cos(an) - l.z * Math.sin(an)); const fc = box.faces[k].group.getWorldPosition(V()), vers = cam.position.clone().sub(fc).setY(0).normalize(), nf = fc.clone().sub(box.yaw.getWorldPosition(V())).setY(0).normalize(); if (!k && prof > .75 && lat < .8 && !open20 && !busy) return solve(); if (k && prof > .75 && lat < .8 && nf.dot(vers) > .55 && crochets.choisirJour(JOUR_1 + k, true)) { sfx.knock(); jelly(V(l.x, 0, l.z), .6); return; } } } sfx.knock(); const l = p.clone(); jelly(V(l.x, 0, l.z), 1); if (tag === 'bolt') { const b = box.m20.bolts[+a]; gsap.to(b.rotation, { z: '+=2.1', duration: .5, ease: 'back.out(2)' }); sfx.tick(.03); } shedSnow(5); sfx.snow(); fx.spark(p, 5, n, 1.3, .9, ['#d98a4a', '#8a5060'], .05, .6); bella.startle(.75); garland.lamps.forEach((_, i) => garland.bump(i, (Math.random() - .5) * .8)); return; }
    if (tag === 'deck') sfx.knock();
  };
  canvas.addEventListener('wheel', e => { if (hf < .5) return; e.preventDefault(); if (zkT > .95 && e.deltaY < 0) { const h = cast(e.clientX, e.clientY); if (h) focL.copy(col.root.worldToLocal(h.point.clone())); } zkT = THREE.MathUtils.clamp(zkT * Math.exp(e.deltaY * .0016), .3, 1); }, { passive: false });
  canvas.addEventListener('pointerdown', e => { sfx.start(); doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 2) { const [a, b] = [...doigts.values()]; pince = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = false; if (hf > .5 && zkT > .95) { const h = cast((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (h) focL.copy(col.root.worldToLocal(h.point.clone())); } return; } { const h0 = cast(e.clientX, e.clientY), t0 = h0?.object.userData.tag as string | undefined; if (h0 && t0?.startsWith('ep:') && crochets.saisir(t0.slice(3), h0)) { saisie = e.pointerId; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; return; } } canvas.setPointerCapture(e.pointerId); drag = true; moved = false; px = sx = e.clientX; py = sy = e.clientY; st = last = performance.now(); snap = null; canvas.classList.add('grab'); });
  addEventListener('pointermove', e => { if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 2) { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (hf > .5 && pince) zkT = THREE.MathUtils.clamp(zkT * pince / d, .3, 1); pince = d; return; } if (saisie === e.pointerId) { crochets.glisser(e.clientX, e.clientY); return; } ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (!drag) { if (!mobile) { const h = cast(e.clientX, e.clientY); canvas.style.cursor = h && !['deck', 'ground', 'neige'].includes(h.object.userData.tag) ? 'pointer' : 'grab'; } return; } const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; if (Math.hypot(px - sx, py - sy) > (fige ? 26 : mobile ? 16 : 10)) moved = true; if (!moved || fige) return; canvas.style.cursor = 'grabbing'; const now = performance.now(), dt = Math.max(.004, (now - last) / 1000); last = now; const d = dx / Math.min(innerWidth, 900) * 4.4; yaw += d; yv = THREE.MathUtils.clamp(THREE.MathUtils.lerp(yv, d / dt, .4), -7, 7); pitT = THREE.MathUtils.clamp(pitT + dy / innerHeight * 1.5, hf > .5 ? .3 : .03, hf > .5 ? 1.2 : .92); });
  const up = (e: PointerEvent) => { doigts.delete(e.pointerId); if (saisie === e.pointerId) { saisie = -1; canvas.style.cursor = ''; crochets.lacher(e.clientX, e.clientY); return; } if (!drag) return; drag = false; canvas.classList.remove('grab'); if (!moved && (fige || performance.now() - st < 900)) tap(px, py); else if (performance.now() - last > 90) yv = 0; }; addEventListener('pointerup', up); addEventListener('pointercancel', e => { doigts.delete(e.pointerId); drag = false; });
  addEventListener('keydown', e => { const k = e.key; if (fige) return; if (k === 'ArrowLeft' || k === 'ArrowRight') { sfx.start(); const s = k === 'ArrowLeft' ? -1 : 1; snap = (Math.round(yaw / (Math.PI / 2)) + s) * Math.PI / 2; yv = s * 3; } if (k === 'ArrowUp') pitT = Math.min(.92, pitT + .2); if (k === 'ArrowDown') pitT = Math.max(.03, pitT - .2); if (k === 'Enter' && document.activeElement === document.body) { sfx.start(); if (hf < .5) solve(); } });
  const sb = $('#son') as HTMLButtonElement; sb.onclick = () => { sfx.start(); const m = !sfx.muted; sfx.mute(m); sb.setAttribute('aria-pressed', String(!m)); sb.setAttribute('aria-label', m ? 'Activer le son' : 'Couper le son'); };

  // ── boucle
  let prev = performance.now(), slow = 0, frames = 0, gx = 0; const perf = { ms: 16 }; const hv = V();
  const frame = (dt: number) => {
    clock.t += dt; const t = clock.t; U.uTime.value = t; gustT -= dt; if (gustT < 0) { gustT = 5 + Math.random() * 6; if (!calm) gsap.to({ v: 0 }, { v: 1, duration: 2.4, onUpdate() { gust = Math.max(gust, Math.sin((this as any).progress() * Math.PI) * .6); } }); } gust *= Math.exp(-dt * 1.4); U.uGust.value += (gust - U.uGust.value) * Math.min(1, dt * 4); gx += U.uGust.value * dt * 2.2 + dt * .12; snow.uniforms.gx.value = gx;
    if (fige) { yv = 0; } else if (!drag) { if (hf > .5) { snap = null; const a = (CAP_LUNE ? 0 : Math.PI), n = Math.round((yaw - a) / (Math.PI / 3)) * Math.PI / 3 + a; if (Math.abs(yaw - n) < .21 && Math.abs(yv) < .7 && dragged) snap = n; } else if (snap === null && Math.abs(yv) < .9) snap = Math.abs(yaw - Math.round(yaw / (Math.PI / 2)) * Math.PI / 2) < .62 ? Math.round(yaw / (Math.PI / 2)) * Math.PI / 2 - .26 : null; if (snap !== null && (clock.t > 1) && Math.abs(yv) < 4 && dragged) { yv += (-(yaw - snap) * 26 - yv * 7) * dt; } else yv *= Math.exp(-dt * 2.1); yaw += yv * dt; } else { yv *= Math.exp(-dt * 6); dragged = dragged || moved; }
    stepAcc += (yaw - lastYaw); lastYaw = yaw; if (Math.abs(stepAcc) > Math.PI / 12) { stepAcc = 0; sfx.step(); }
    J.vx += (-J.x * 190 - J.vx * 9) * dt; J.x += J.vx * dt; J.vz += (-J.z * 190 - J.vz * 9) * dt; J.z += J.vz * dt; J.vs += (-J.s * 260 - J.vs * 11) * dt; J.s += J.vs * dt; rig.rotation.x = J.x * .28; rig.rotation.z = J.z * .28 - yv * .004; const k = 1 + J.s; rig.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); box.yaw.rotation.y = yaw; colline(dt, t);
    // Bella ne tourne pas : c'est la boîte qui tourne sous ses pattes
    const cx = lerp(-.02, 0, hf), cz = lerp(.30, 0, hf), c = Math.cos(yaw), s = Math.sin(yaw); let gy = 0; for (const [a, b] of [[-.1, .28], [.1, .28], [0, -.1]]) { const wx = cx + a, wz = cz + b; gy = Math.max(gy, lidTop(wx * c - wz * s, wx * s + wz * c)); } catRig.position.set(cx, lerp(gy - .03, SOMMET + 4.4 * K - rig.position.y, hf) + drop.y, cz); catRig.rotation.y = lerp(-.10, CAP_LUNE ? Math.PI : -.06, hf); bella.root.scale.setScalar(lerp(1.16, .66, hf)); bella.update(dt, t, ptr, yv, cam);
    box.m20.back.material.uniforms.t.value = t; box.m20.gemMat.uniforms.t.value = t; if (!open20) { const b = .5 + .5 * Math.sin(t * 2.1); box.m20.gemMat.uniforms.k.value = .35 + b * .35; gemGlow.material.uniforms.o.value = .16 + b * .16; box.m20.gem.scale.setScalar(1 + b * .035); } box.m20.dio.rotation.y = t * .5; box.m20.star.rotation.y = t; box.faces[2].hands![0].rotation.z = 1 - t * .02; box.faces[2].hands![1].rotation.z = -.9 - Math.floor(t) * .105 - .105 * Math.min(1, (t % 1) * 6);
    decor.arm.rotation.y = -.16 + Math.sin(t * 1.7) * .006 + yv * .004; garland.update(t, dt); lampGlows.forEach((g, i) => { const L = garland.lamps[i]; g.position.copy(L.g.position).add(hv.set(Math.sin(L.a) * .6, -.62 * L.g.scale.x, .1)); });
    fx.update(dt, cam); pit += (pitT - pit) * (1 - Math.exp(-dt * 8)); shake *= Math.exp(-dt * 5); const ya = calm ? 0 : ptr.x * .05 * (mobile ? 0 : 1) + Math.sin(t * .21) * .012; const d = lerp(dist * zoom.k, distH * zk, hf); const px0 = lerp(0, foc.x, hf), py0 = lerp(tgt.y + zoom.y, lerp(SOMMET + (portrait ? 1.12 : .38), foc.y, fk), hf), pz0 = lerp(0, foc.z, hf); cam.position.set(px0 + Math.sin(ya) * Math.cos(pit) * d + Math.sin(t * 61) * shake * .04, py0 + Math.sin(pit) * d - .2 * (1 - hf) + Math.cos(t * 53) * shake * .04, pz0 + Math.cos(ya) * Math.cos(pit) * d); cam.lookAt(px0, py0 - pit * .5 * (1 - hf), pz0); ciel.material.uniforms.off.value = hf * (.17 - 2.3 * (-pit + (portrait ? .150 : .165))); bella.leve = hf * pit * .55; cam.updateMatrixWorld(); U.uMoonV.value.copy(MOON_DIR).transformDirection(cam.matrixWorldInverse);
    if (bT > 0) { bT -= dt; if (bT <= 0) bubble.classList.remove('on'); bella.head.getWorldPosition(hv).project(cam); const hx = (hv.x * .5 + .5) * innerWidth, hy = (-hv.y * .5 + .5) * innerHeight; const bw = bubble.offsetWidth, off = portrait ? 34 : 92; let x = hx + off; if (portrait) x = Math.min(innerWidth - bw - 12, Math.max(12, hx - bw * .22)); const haut = portrait && hf > .5; let y = haut ? hy - bubble.offsetHeight - 46 - (1 - zk) * 90 : portrait ? hy + innerHeight * .112 : hf > .5 ? hy - bubble.offsetHeight * .35 : hy + innerHeight * .07; const tetePlan = hx > 40 && hx < innerWidth - 40 && hy > 20 && hy < innerHeight * .7; if (fige && !tetePlan) { x = (innerWidth - bw) / 2; y = portrait ? 74 : 26; } else if (fige) { x = hx + bw + 110 < innerWidth ? hx + 70 : Math.max(12, hx - bw - 70); y = Math.max(portrait ? 74 : 26, hy - bubble.offsetHeight * .5); } bubble.classList.toggle('haut', haut); bubble.style.transform = `translate(${x}px,${y}px)`; bubble.classList.toggle('bas', portrait && !haut); bubble.style.setProperty('--tail', `${Math.max(24, Math.min(bw - 34, fige && !tetePlan ? bw / 2 : hx - x))}px`); }
    crochets.image(dt, t); post.c.render();
  }; let dragged = false, lastYaw = yaw; const lerp = THREE.MathUtils.lerp; let zk = 1, zkT = 1, fk = 0, revele = hf === 0, cible = -1; const foc = V(), focL = V(), keyB = V(-5.2, 7.2, 6.4), keyH = V(-5.6, 5.0, -4.2), cT = new THREE.Color(), cB = new THREE.Color('#ffd9a6'), cH = new THREE.Color('#ffe6c4');
  const devant = () => { const a = yaw - (CAP_LUNE ? 0 : Math.PI), k = Math.round(a / (Math.PI / 3)); return Math.abs(a - k * Math.PI / 3) < .21 ? ((k % 6) + 6) % 6 : -1; };
  const colline = (dt: number, t: number) => {
    key.position.lerpVectors(keyB, keyH, hf); key.intensity = lerp(2.5, 2.9, hf); key.color.copy(cT.lerpColors(cB, cH, hf)); key.target.position.y = lerp(.6, SOMMET, hf); moon.intensity = lerp(1.25, .55, hf); if (hf < .001) { zk = zkT = 1; return; }
    col.root.rotation.y = yaw; const c = Math.cos(yaw), s = Math.sin(yaw), l = Math.hypot(keyH.x, keyH.z), lx = keyH.x / l, lz = keyH.z / l; col.sm.userData.u.uL2.value.set(lx * c - lz * s, lx * s + lz * c);
    zk += (zkT - zk) * (1 - Math.exp(-dt * 7)); fk = THREE.MathUtils.clamp((1 - zk) / .5, 0, 1); foc.copy(focL).applyAxisAngle(V(0, 1, 0), yaw).multiplyScalar(fk); foc.y = SOMMET + focL.y;
    const d = revele ? -1 : devant(); if (d !== cible) { if (cible >= 0) sfx.tick(0, .08); cible = d; if (d >= 0 && dragged) { sfx.box([523, 587, 659, 784, 880, 1047][d], 0, .14); bella.follow(col.lieux[d].g.getWorldPosition(V()).add(V(0, .3, 0)), 1.2); bella.earT = -.01; } }
    col.lieux.forEach((L, i) => { const on = i === d || (!revele && crochets.presse(i)) ? 1 : 0; L.on += (on - L.on) * (1 - Math.exp(-dt * 11)); L.feu.color.set('#5a3a4e').lerp(cT.set('#ffb648').multiplyScalar(1.75), L.on * (.94 + .06 * Math.sin(t * 8 + i))); L.volet.rotation.x = -L.on * 1.9; L.volet.position.set(0, 1.3 + L.on * 2.6, -L.on * 4.4); });
  };
  // la neige explose : la colline était une boîte
  const reveler = () => { if (revele || busy) return; revele = true; busy = true; zkT = 1; dragged = false; yv = 0; const tl = gsap.timeline({ onComplete: () => { busy = false; } }), e = col.sm.userData.u.uErode, o = { h: 1 };
    sfx.snow(); bella.pet(); for (let i = 0; i < 9; i++) tl.to(bella.head.position, { x: (i & 1 ? 1 : -1) * .07 * (1 - i / 9), duration: .06 }, i * .06).call(() => { fx.snow(V(0, SOMMET + .6, 0), 2, 1.2, 1, .05, .2); }, [], i * .06); tl.to(bella.head.position, { x: 0, duration: .05 }, .56);
    tl.call(() => { shake = 2.2; sfx.thump(); sfx.whoosh(); gust = 1.6; bella.startle(1); for (let r = 0; r < 4; r++) for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 + r * .4, R = 1 + r * .62, p = V(Math.cos(a) * R, SOMMET + bosse(R) + .05, Math.sin(a) * R); fx.snow(p, 1, 0, 2.2 + Math.random() * 1.6, .34, .1); const q = fx.P[(fx.pi + 149) % 150]; q.v.x = Math.cos(a) * (1.6 + Math.random() * 3.4); q.v.z = Math.sin(a) * (1.6 + Math.random() * 3.4); } }, [], .62);
    tl.fromTo(e, { value: .12 }, { value: 1.45, duration: 1.0, ease: 'power1.in' }, .66).to(post.grade.uniforms.uFlash, { value: .34, duration: .07 }, .62).to(post.grade.uniforms.uFlash, { value: 0, duration: .7 }, .7); tl.to(col.plaque.scale, { x: 0, y: 0, z: 0, duration: .25, ease: 'back.in(2)' }, .7); tl.to(col.boule.scale, { x: 0, y: 0, z: 0, duration: .3 }, .64);
    col.lieux.forEach((L, i) => tl.to(L.g.scale, { x: .0001, y: .0001, z: .0001, duration: .42, ease: 'back.in(2)' }, .64 + i * .05)); tl.to(o, { h: 0, duration: 2.3, ease: 'power3.inOut', onUpdate: () => { hf = o.h; montre(); } }, .74); tl.to({ p: 0 }, { p: 1, duration: 1.9, ease: 'power2.inOut', onUpdate() { pitT = lerp(pitT, .135, .09); } }, .74); const y0 = yaw, y1 = Math.round((yaw + .34) / (Math.PI * 2)) * Math.PI * 2 - .34; const w = { y: y0 }; tl.to(w, { y: y1, duration: 2.1, ease: 'power3.inOut', onUpdate: () => { yaw = w.y; yv = 0; } }, .7);
    tl.call(() => { J.vs += 2; garland.lamps.forEach((_, i) => garland.bump(i, (i - 2) * 1.1)); }, [], 1.5).call(() => crochets.surRevele(), [], 3.3); };
  montre(); if (hf) { pit = pitT = q.has('pit') ? +q.get('pit')! : innerWidth / innerHeight < .85 ? .70 : .56; yaw = q.has('yaw') ? +q.get('yaw')! : Math.PI / 6; } const zoom = { k: 1, y: 0 }, drop = { y: 0 };
  const loop = (now: number) => { const raw = (now - prev) / 1000; prev = now; perf.ms = perf.ms * .95 + raw * 50; frames++; if (frames > 90 && raw > .026 && raw < .2) { if (++slow > 45 && dpr > 1) { dpr = Math.max(1, dpr - .25); slow = 0; layout(); } } else if (slow > 0) slow -= .5; frame(Math.min(raw, 1 / 20)); requestAnimationFrame(loop); };

  // ── entrée : la boîte tombe du ciel, Bella arrive après, en propriétaire
  if (import.meta.env.MODE !== 'production') (window as any).__da = { reveler, zoomer: (x: number, z: number, k = .36) => { focL.set(x * K, bosse(Math.hypot(x, z) * K), z * K); zkT = zk = k; }, col, THREE, scene, cam, box, bella, garland, solve, tap, frame, perf, info: () => r.info, set: (o: any) => { if ('yaw' in o) { yaw = o.yaw; yv = 0; snap = null; dragged = false; } if ('pit' in o) pit = pitT = o.pit; }, dpr: () => dpr };
  for (const o of terrasse) o.visible = true; box.yaw.visible = col.root.visible = true; await r.compileAsync(scene, cam); frame(0); montre(); // tout est compilé d'avance : pas de saccade à la révélation
  console.info('prêt en', Math.round(performance.now() - t0), 'ms'); document.body.classList.add('pret');
  if (hf) {
  } else if (!STILL && !calm) { rig.position.y = 7; catRig.visible = false; zoom.k = 1.16; zoom.y = .5; gsap.to(zoom, { k: 1, y: 0, duration: 3, ease: 'power3.inOut' }); gsap.to(rig.position, { y: 0, duration: .62, delay: .9, ease: 'power2.in', onComplete: () => { J.vs = -4.6; J.vz = 1.4; shake = 1.3; fx.snow(V(0, DECK + 1.2, 0), 46, 3.6, 1.6, .16, 1.9); shedSnow(10); gust = 1.2; sfx.thump(); garland.lamps.forEach((_, i) => garland.bump(i, (i - 2) * 1.2)); catRig.visible = true; drop.y = 4.2; gsap.to(drop, { y: 0, duration: .55, delay: .55, ease: 'power2.in', onComplete: () => { bella.sqV = -3.6; J.vs -= 1.6; sfx.mrr();  } }); } }); }
  if (opt.ouvert) { // partie déjà finie : on rouvre l'iris sans rejouer la scène
    open20 = true; const m = box.m20; m.petals.forEach(p => { p.rotation.z = -.62; p.position.set(.12, .60, p.position.z); }); m.ring.rotation.z = Math.PI * 1.5; m.core.scale.setScalar(.0001); m.light.intensity = .42; m.back.material.uniforms.k.value = 1; openGlow.material.uniforms.o.value = .14; gemGlow.material.uniforms.o.value = 0; garland.lamps[0].light = 1; lampGlow.material.uniforms.o.value = .34;
  }
  prev = performance.now(); requestAnimationFrame(loop);
  /** Amène un lieu devant Bella par le plus court chemin. */
  const viser = (k: number) => new Promise<void>(fin => { const a = k * Math.PI / 3 + (CAP_LUNE ? 0 : Math.PI), d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)), w = { y: yaw }; zkT = 1; gsap.to(w, { y: yaw + d, duration: .35 + Math.abs(d) * .45, ease: 'power2.inOut', onUpdate: () => { yaw = w.y; yv = 0; dragged = true; }, onComplete: () => fin() }); });
  const deco = box.faces.map(f => [...f.group.children]);
  /** Fait fondre la glace d'une face et retire ses ornements provisoires. */
  const degeler = (k: number, instant = false) => new Promise<void>(fin => {
    const f = box.faces[k]; for (const o of deco[k]) o.visible = false; sale = true; const fondu = () => { if (f.ice) f.ice.visible = false; for (const m of f.mats) m.userData.u.uFrost.value = 0; sale = true; fin(); };
    if (!f.ice?.visible || instant || calm) return fondu();
    sfx.ice(); setTimeout(() => sfx.ice(), 260); const c = f.group.getWorldPosition(V()); fx.spark(c, 40, c.clone().setY(0).normalize().setY(.6), 2.4, 1, ['#a6ebe6', '#ffffff', '#4fb4d8'], .06, .9); fx.snow(c, 14, 1.2, 1.4, .07, .5);
    gsap.to(f.ice.scale, { y: .01, x: 1.06, z: 1.06, duration: 1.1, ease: 'power2.in', onComplete: fondu }); gsap.to(f.ice.position, { y: -.3, duration: 1.1, ease: 'power2.in' }); gsap.to(f.mats.map(m => m.userData.u.uFrost), { value: 0, duration: 1.3 }); J.vs -= 1.2;
  });
  /** Cadre la boîte : lacet (la boîte tourne), distance relative k, hauteur visée y (au-dessus de la cible de base), tangage. Fige la rotation libre. */
  const cadrer = (c: { yaw: number; k: number; y: number; pitch?: number; duree?: number }) => new Promise<void>(fin => {
    fige = true; snap = null; gsap.killTweensOf(zoom); const d = Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw)), w = { y: yaw }, du = calm ? 0 : c.duree ?? .9;
    gsap.to(w, { y: yaw + d, duration: du, ease: 'power3.inOut', onUpdate: () => { yaw = w.y; yv = 0; } }); pitT = c.pitch ?? .05;
    gsap.to(zoom, { k: c.k, y: c.y, duration: du, ease: 'power3.inOut', onComplete: () => fin() });
  });
  /** Gros plan sur une face (k = 0 pour le 21 … 3 pour le 24). */
  const approcher = (k: number) => cadrer({ yaw: -k * Math.PI / 2, k: portrait ? .52 : .42, y: MY - tgt.y + .04, duree: 1 });
  const reculer = () => { fige = false; pitT = .135; gsap.killTweensOf(zoom); gsap.to(zoom, { k: 1, y: 0, duration: calm ? 0 : .9, ease: 'power3.inOut' }); };
  /** Allume le lampion d'un jour, avec une flamme partie d'un point de la scène, ou tout de suite. */
  const allumer = (i: number, depuis?: THREE.Vector3) => { if (depuis && !calm) return flame(depuis, i); garland.lamps[i].light = 1; lampGlows[i].material.uniforms.o.value = .34; };
  const rayon = (x: number, y: number) => { ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); return ray; };
  return { crochets, scene, cam, box, col, bella, fx, sfx, garland, say, fumer, reveler, viser, cadrer, approcher, reculer, degeler, allumer, rayon, calme: calm, mobile, portrait: () => portrait,
    rafraichir: () => { sale = true; }, devant: () => cible, vue: () => ({ yaw, zoom: zkT, hf, occupe: busy, fige }), secouer: (f: number) => { shake = f; } };
}
export type Monde = Awaited<ReturnType<typeof creerMonde>>;
