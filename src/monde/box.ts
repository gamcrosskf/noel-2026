// @ts-nocheck
import * as THREE from 'three';
import { block, at, merge, warp, lathe, rivet, extrude, gearShape, prep, ball, bakeAO, rand, n3, type G } from './geo';
import { mat } from './material';
import { P, JOUR_1 } from './palette';
import { dialTexture } from './textures';
import { yosegiTexture, vinylTexture, pawTexture } from './textures2';

export const H = 1.9, FL = .22, MY = 1.02;
export const flare = (y: number) => 1 + FL * (y / H - .35);
export const TILT = Math.atan(FL / H);
export const dome = (x: number, z: number) => .46 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 1.25, 3.2)) * Math.max(0, 1 - Math.pow(Math.abs(z) / 1.25, 3.2)), .62);
// neige du couvercle : fondue là où Bella s'assoit, épaisse sur le pourtour
const lob = (x: number, z: number) => 1.0 - 1.3 * Math.exp(-((x + .05) ** 2 * 1.5 + (z - .2) ** 2 * 1.5)) - .9 * Math.exp(-((x - .55) ** 2 * 5 + (z - 1.0) ** 2 * 5)) + n3(x * 2.4, z * 2.1, 1) * .36 - 0;
const bord = (x: number, z: number) => { const a = Math.atan2(z, x), e = Math.pow(Math.pow(Math.abs(x), 8) + Math.pow(Math.abs(z), 8), 1 / 8); return 1.13 + .06 * Math.sin(a * 7 + 1) + .04 * Math.sin(a * 13 + 2) - e; };
const snowT = (x: number, z: number) => { const m = Math.min(THREE.MathUtils.smoothstep(lob(x, z), .22, .85), THREE.MathUtils.clamp(bord(x, z) / .30, 0, 1)); return Math.sqrt(1 - (1 - m) ** 2) * .25; };
export const lidTop = (x: number, z: number) => H + .34 + dome(x, z) + Math.max(0, snowT(x, z) - .05);
export interface Face { day: number; group: THREE.Group; mats: THREE.MeshStandardMaterial[]; ice?: THREE.Group; bells?: THREE.Mesh[]; hands?: THREE.Mesh[] }

export function buildBox(font: any) {
  const yaw = new THREE.Group();
  const add = (g: G, m: any, tag: string, parent: THREE.Object3D = yaw) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.tag = tag; parent.add(o); return o; };
  const wb = (v: THREE.Vector3) => { const s = flare(v.y); v.x *= s; v.z *= s; };
  const dark = '#74505c', mid = '#92685a', gold = '#f2b04e';
  // ── charpente évasée, coins de laiton trop gros
  const beams: G[] = [], brass: G[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    beams.push(at(block(.30, H, .30, { b: .065, color: dark }), sx * .89, H / 2, sz * .89));
    for (const [y, h] of [[.2, .44], [H - .2, .4]]) {
      brass.push(at(block(.42, h * .9, .42, { b: .085, wob: .016, color: P.laiton, seg: .12 }), sx * .88, y, sz * .88, 0, rand(-.04, .04), 0));
      for (const a of [0, 1]) for (const q of [-.1, .1]) {
        const r = rivet(.05, { color: gold }); if (a) r.rotateY(sx * Math.PI / 2); else if (sz < 0) r.rotateY(Math.PI);
        brass.push(at(r, sx * (a ? 1.09 : .88 + q * .8), y + (q > 0 ? .06 : -.06), sz * (a ? .88 + q * .8 : 1.09)));
      }
    }
  }
  for (let k = 0; k < 4; k++) for (const y of [.16, H - .15]) beams.push(at(at(block(1.56, .30, .26, { b: .065, color: mid }), 0, y, .92, 0, 0, rand(-.018, .018)), 0, 0, 0, 0, k * Math.PI / 2));
  beams.push(at(block(1.9, .1, 1.9, { color: dark }), 0, .06, 0));
  const beamG = warp(merge(beams), wb), brassG = warp(merge(brass), wb);
  // ── panneaux marquetés : un motif par jour
  const faces: Face[] = [], panels: G[] = [];
  for (let k = 0; k < 4; k++) {
    const ps: G[] = []; let x = -.775;
    [.34, .28, .33, .28, .32].forEach((w, i) => { ps.push(at(block(w - .012, 1.3, .15, { b: .034, color: '#fff', grain: 'y', wob: .01, bulge: .01 }), x + w / 2, H / 2, .86 + (i % 2 ? .022 : -.02) + rand(-.008, .008), 0, 0, rand(-.008, .008))); x += w; });
    panels.push(at(warp(merge(ps), wb), 0, 0, 0, 0, k * Math.PI / 2));
  }
  // ── couvercle bombé
  const lid: G[] = [], lidB: G[] = [], lidP: G[] = []; const ld = (v: THREE.Vector3) => { v.y += dome(v.x, v.z); };
  lid.push(at(block(2.6, .26, 2.6, { b: .08, seg: .2, color: mid }), 0, H + .15, 0));
  for (let i = 0; i < 5; i++) lidP.push(warp(at(block(2.42, .17, .475, { b: .05, seg: .13, color: '#fff' }), rand(-.02, .02), H + .25 + rand(-.01, .012), -.97 + i * .485), ld));
  for (const x of [-.72, .72]) {
    lidB.push(warp(at(block(.3, .12, 2.5, { b: .045, seg: .11, color: P.laiton, wob: .006 }), x, H + .31, 0), ld));
    for (const z of [-.95, -.5, 0, .5, .95]) { const r = rivet(.06, { color: gold }); r.rotateX(-Math.PI / 2); lidB.push(at(r, x, H + .365 + dome(x, z), z)); }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lidB.push(at(block(.46, .38, .46, { b: .1, wob: .02, color: P.laiton, seg: .12 }), sx * 1.13, H + .16, sz * 1.13));
  lidB.push(lathe([[0, 0], [.2, 0], [.22, .03], [.18, .07], [.15, .05], [0, .05]], 28, { er: .03, color: '#f0b04c' }).rotateX(Math.PI / 2).translate(0, H + .155, 1.3));
  const lidG = merge(lid), lidBG = merge(lidB), lidPG = merge(lidP);
  const sg = new THREE.PlaneGeometry(2.8, 2.8, 110, 110).rotateX(-Math.PI / 2);
  warp(sg, v => { const t = snowT(v.x, v.z), e = Math.max(Math.abs(v.x), Math.abs(v.z)); v.y = H + .30 + dome(v.x, v.z) + t - (t < .004 ? .10 : 0) - THREE.MathUtils.smoothstep(e, 1.14, 1.32) * .16; });
  { const p = sg.attributes.position, ix = Array.from(sg.index!.array), k: number[] = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].some(j => snowT(p.getX(ix[i + j]), p.getZ(ix[i + j])) > .004)) k.push(ix[i], ix[i + 1], ix[i + 2]); sg.setIndex(k); }
  const snowG = prep(sg, { color: P.neige, edge: false });
  // ── la boîte repose sur un vinyle géant : tourner la boîte fait tourner le disque
  const vin = lathe([[0, -.12], [1.86, -.12], [1.9, -.09], [1.9, -.04], [1.86, -.01], [0, -.01]], 72, { er: .04, color: '#2e2046' });
  const mBeam = mat({ kind: 'wood' }), mBrass = mat({ kind: 'brass' });
  add(vin, mat({ kind: 'gouache', rough: .35 }), 'vinyl');
  const vt = new THREE.MeshStandardMaterial({ map: vinylTexture(), roughness: .42, envMapIntensity: .5 });
  vt.onBeforeCompile = s => { // reflets en papillon, fixes dans le monde pendant que le disque tourne
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWp;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float an=atan(vWp.x,vWp.z);float sh=pow(abs(cos(an-.62)),46.)+.6*pow(abs(cos(an+.95)),70.);outgoingLight+=sh*vec3(.85,.55,.46)*(.6+.4*sin(length(vWp.xz)*90.));\n#include <opaque_fragment>');
  };
  const disc = new THREE.Mesh(new THREE.RingGeometry(.2, 1.86, 72, 1).rotateX(-Math.PI / 2), vt); disc.position.y = -.004; disc.receiveShadow = true; disc.userData.tag = 'vinyl'; yaw.add(disc);

  const lidGroup = new THREE.Group(); yaw.add(lidGroup);
  add(beamG, mBeam, 'knock'); add(brassG, mBrass, 'knock'); add(lidG, mBeam, 'lid', lidGroup); add(lidBG, mBrass, 'lid', lidGroup);
  add(lidPG, mat({ kind: 'wood', paint: P.airelle, paint2: '#8f1f3d', chips: .52 }), 'lid', lidGroup);
  const snow = add(snowG, mat({ kind: 'snow', bump: .03 }), 'snow', lidGroup);
  const paw = new THREE.Mesh(new THREE.PlaneGeometry(.22, .22), new THREE.MeshStandardMaterial({ map: pawTexture('#5a2320'), transparent: true, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 })); paw.position.set(0, H + .155, 1.358); lidGroup.add(paw);

  // ── chiffres : plaques émaillées façon numéro de rue
  const numeral = (s: string, size: number) => { const g = extrude(font.generateShapes(s, size), .03, .012, { color: P.neige, cs: 5 }); g.computeBoundingBox(); const b = g.boundingBox!; g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0); return g; };
  const rr = (w: number, h: number, r: number) => { const s = new THREE.Shape(), a = w / 2, b = h / 2, q = Math.PI / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a, -b, r, Math.PI, q, true); s.lineTo(a, b - r); s.absarc(a, b, r, -q, -Math.PI, true); s.lineTo(-a + r, b); s.absarc(-a, b, r, 0, -q, true); s.lineTo(-a, -b + r); s.absarc(-a, -b, r, q, 0, true); return s; };
  const plaque = (d: number) => merge([extrude(rr(.74, .42, .07), .05, .02, { color: '#e7c38a' }), extrude(rr(.68, .36, .06), .05, .015, { color: '#1f3f92' }).translate(0, 0, .03), numeral(String(d), .25).translate(0, 0, .09)]);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, day = JOUR_1 + k, tag = k ? 'ice:' + day : 'knock'; const group = new THREE.Group(); group.rotation.y = a; yaw.add(group);
    const pm = mat({ kind: 'wood', yo: yosegiTexture(k), tan: [Math.cos(a), -Math.sin(a)], chips: .3, frost: true, hole: k === 0 ? .40 : 0 }); add(panels[k], pm, tag);
    const enamel = mat({ kind: 'gouache', ss: .8, rough: .4, facet: .07, bump: .01 }); const pl = new THREE.Group(); pl.position.set(0, .165, 1.06 * flare(.17) + .012); pl.rotation.x = TILT; add(plaque(day), enamel, tag, pl); group.add(pl);
    const mech = new THREE.Group(); mech.position.set(0, MY, .955 * flare(MY)); mech.rotation.x = TILT; mech.scale.setScalar(k ? .84 : .80); group.add(mech); faces.push({ day, group: mech, mats: [pm] });
  }
  // ── 22 : carillon
  {
    const m = faces[1].group, b = mat({ kind: 'brass' }); faces[1].bells = []; add(at(block(1.3, .16, .2, { color: dark }), 0, .5, .1), mBeam, 'ice:22', m);
    [[-.4, .25], [.02, .31], [.42, .21]].forEach(([x, r], i) => {
      const g = merge([lathe([[r * 1.12, -r * 1.2], [r * 1.16, -r * 1.1], [r * .98, -r * .85], [r * .72, -r * .3], [r * .62, r * .25], [r * .4, r * .6], [.001, r * .7]], 24, { er: r * .25, color: [P.laiton, '#e9a347', '#d98a3a'][i] }), ball(r * .26, 12, { color: '#7a4a3a' }).translate(0, -r * 1.22, 0), prep(new THREE.TorusGeometry(r * .2, r * .07, 8, 14), { color: '#c77f2c' }).translate(0, r * .8, 0)]);
      g.translate(0, -r * .9, 0); const o = add(g, b, 'bell:' + i, m); o.position.set(x, .42, .2); faces[1].bells!.push(o);
    });
  }
  // ── 23 : horloge
  {
    const m = faces[2].group, b = mat({ kind: 'brass' }); add(lathe([[.5, 0], [.64, 0], [.66, .06], [.6, .15], [.52, .13], [.5, .06]], 40, { er: .05, color: P.laiton }).rotateX(Math.PI / 2), b, 'ice:23', m);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(.54, 40), new THREE.MeshStandardMaterial({ map: dialTexture(), roughness: .6 })); dial.position.z = .06; dial.receiveShadow = true; dial.userData.tag = 'ice:23'; m.add(dial);
    const hand = (l: number, w: number) => { const s = new THREE.Shape(); s.moveTo(-w * .5, -.08); s.lineTo(w * .5, -.08); s.lineTo(w * .42, l * .55); s.quadraticCurveTo(w * 1.5, l * .7, 0, l); s.quadraticCurveTo(-w * 1.5, l * .7, -w * .42, l * .55); return extrude(s, .02, .01, { color: '#4a2350' }); };
    const gm = mat({ kind: 'gouache' }), h1 = add(hand(.28, .06), gm, 'ice:23', m), h2 = add(hand(.42, .045), gm, 'ice:23', m); h1.position.z = .1; h2.position.z = .13; h1.rotation.z = 1; h2.rotation.z = -.9; add(rivet(.05, { color: P.laiton }).translate(0, 0, .15), b, 'ice:23', m); faces[2].hands = [h1, h2];
  }
  // ── 24 : hublot de glace
  {
    const m = faces[3].group, gs: G[] = [lathe([[.44, 0], [.64, 0], [.67, .07], [.6, .18], [.48, .16], [.44, .06]], 40, { er: .05, color: P.laiton }).rotateX(Math.PI / 2)];
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; gs.push(at(rivet(.075, { color: gold }), Math.cos(a) * .56, Math.sin(a) * .56, .15)); }
    add(merge(gs), mat({ kind: 'brass' }), 'ice:24', m); add(prep(new THREE.SphereGeometry(.5, 28, 14, 0, 6.283, 0, 1.1).rotateX(Math.PI / 2).translate(0, 0, -.15), { edge: false, color: '#fff' }), mat({ kind: 'ice', ss: .9 }), 'ice:24', m);
  }
  // ── glace des jours à venir
  const iceM = mat({ kind: 'ice', transparent: true, ss: .7, facet: .12 });
  const crystal = (r: number, h: number) => { const m = merge([prep(new THREE.CylinderGeometry(r * .55, r, h, 6, 1), { er: .05 }), prep(new THREE.ConeGeometry(r * .55, r * .9, 6, 1).translate(0, h / 2 + r * .45, 0), { er: .05 })]).toNonIndexed(); m.computeVertexNormals(); return m; };
  for (let k = 1; k < 4; k++) {
    const gp = new THREE.Group(), gs: G[] = [];
    for (const [cx, cy, sx, sy] of [[-.62, .34, -1, -1], [.66, 1.42, 1, 1], [.6, .3, 1, -1], [-.66, 1.5, -1, 1]]) for (let i = 0; i < (cy > 1 ? 3 : 5); i++) gs.push(at(crystal(rand(.07, .16), rand(.14, .38)), cx + rand(-.2, .2), cy + rand(-.12, .12), .98 * flare(cy) + .02, rand(.5, 1.3), 0, rand(-.9, .9) + sx * .5 * sy));
    for (let i = 0; i < 9; i++) { const l = rand(.16, .46); gs.push(at(prep(new THREE.ConeGeometry(rand(.035, .075), l, 7, 3).rotateX(Math.PI).translate(0, -l / 2, 0), { er: .03 }).toNonIndexed(), -.72 + i * .18 + rand(-.05, .05), H - .33, 1.17, 0, rand(3), 0)); }
    const o = new THREE.Mesh(merge(gs), iceM); o.castShadow = true; o.userData.tag = 'ice:' + (JOUR_1 + k); gp.add(o); gp.rotation.y = k * Math.PI / 2; yaw.add(gp); faces[k].ice = gp; for (const m of faces[k].mats) m.userData.u.uFrost.value = .55;
  }
  const m20 = buildIris(faces[0].group, add);
  const t0 = performance.now(), st = [beamG, brassG, ...panels, lidG, lidBG, lidPG, vin]; bakeAO([...st, snowG], st); console.info('occlusion cuite en', Math.round(performance.now() - t0), 'ms');
  return { yaw, faces, lidGroup, snow, m20 };
}

/** Face du 21 : un iris. Bague dentée, huit pétales laqués, une patte d'ambre au centre. */
function buildIris(m: THREE.Group, add: any) {
  const br = mat({ kind: 'brass', ss: .8 }), R0 = .47, inner = new THREE.Group(); m.add(inner);
  const tb = add(lathe([[R0 * .98, -.95], [R0, -.4], [R0 * 1.03, .1]], 40, { edge: false, color: '#8a3f3a' }).rotateX(Math.PI / 2), mat({ kind: 'gouache', side: THREE.BackSide, ss: .6 }), 'inside', inner); tb.castShadow = false;
  const back = new THREE.Mesh(new THREE.CircleGeometry(R0, 40), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform float t,k;void main(){float r=length(u)*2.,a=atan(u.y,u.x);float ray=smoothstep(.1,.5,sin(a*9.+t*.35+sin(r*5.)*.25));vec3 c=mix(vec3(.95,.42,.12),vec3(1.,.66,.22),ray);c=mix(c,vec3(1.,.93,.66),smoothstep(.75,.0,r));c*=mix(.10,.95,k);gl_FragColor=vec4(c,1.);}`,
  })); back.position.z = -.85; back.userData.tag = 'inside'; inner.add(back);
  const dio = new THREE.Group(); dio.position.set(0, -.34, -.36); inner.add(dio); const gs: G[] = [lathe([[.4, -.06], [.42, -.02], [.36, .03], [.2, .06], [0, .075]], 28, { color: P.neige, edge: false })];
  const tree = (x: number, z: number, h: number) => { for (let i = 0; i < 4; i++) { const q = i / 4; gs.push(lathe([[h * .30 * (1 - q * .7), h * (.14 + q * .62)], [h * .2 * (1 - q * .75), h * (.26 + q * .62)], [.004, h * (.46 + q * .56)]], 9, { er: .02, color: i % 2 ? '#2f8f78' : '#23766c' }).translate(x, 0, z)); } };
  tree(0, 0, .6); tree(.22, -.1, .3); tree(-.23, -.06, .36);
  const house = (x: number, z: number, s: number, ry: number, c: string) => gs.push(at(merge([block(.16, .13, .14, { b: .015, color: c }).translate(0, .065, 0), at(block(.14, .14, .17, { b: .015, color: '#8e2c44' }), 0, .135, 0, 0, 0, Math.PI / 4)]), x, .03, z, 0, ry, 0, s));
  house(.19, .16, 1, .5, '#f0c98c'); house(-.16, .2, .85, -.4, '#e9a987');
  add(merge(gs), mat({ kind: 'gouache', ss: 1.6, snowcap: .62 }), 'inside', dio); const star = add(starGeo(.07), mat({ kind: 'gouache', emissive: P.flamme, emi: 2 }), 'inside', dio); star.position.y = .68;
  const light = new THREE.PointLight('#ffb45a', 0, 4.5, 1.6); light.position.set(0, .12, -.1); inner.add(light);
  // pétales
  const petals: THREE.Group[] = [], em = [mat({ kind: 'wood', paint: '#1c6f80', paint2: '#2b98a0', chips: .36, ss: .9, ws: .9 }), mat({ kind: 'wood', paint: '#f0d9b0', paint2: '#ffeccb', chips: .36, ss: .9, ws: .9 })];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(); g.rotation.z = i / 8 * Math.PI * 2; const p = new THREE.Group(); g.add(p); const hw = Math.PI / 8 * .97;
    const s = new THREE.Shape(); s.moveTo(0, .03); s.lineTo(Math.sin(hw) * .54, Math.cos(hw) * .54); s.lineTo(-Math.sin(hw) * .54, Math.cos(hw) * .54); s.closePath();
    const ri = new THREE.Shape(); ri.moveTo(0, .1); ri.lineTo(.035, .34); ri.quadraticCurveTo(.06, .40, 0, .45); ri.quadraticCurveTo(-.06, .40, -.035, .34);
    p.position.z = -.25; add(extrude(s, .045, .016), em[i % 2], 'core', p); add(extrude(ri, .03, .014, { color: P.laiton }).translate(0, 0, .055), br, 'core', p); m.add(g); petals.push(p);
  }
  // bague dentée mobile + socle fixe + boulons
  const ring = new THREE.Group(); m.add(ring); const gg: G[] = [extrude(gearShape(.585, 20, .06, .475), .1, .02, { color: '#c9772b', cs: 24 }).translate(0, 0, .07)];
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; gg.push(at(rivet(i % 5 === 0 ? .05 : .032, { color: '#ffcf7a' }), Math.cos(a) * .53, Math.sin(a) * .53, .185)); } add(merge(gg), br, 'ring', ring);
  add(lathe([[.50, -.06], [.72, -.04], [.755, .03], [.735, .09], [.66, .075], [.655, .05], [.50, .05]], 56, { er: .04, color: P.laiton }).rotateX(Math.PI / 2), br, 'ring', m);
  const bolts: THREE.Mesh[] = []; for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; const b = add(extrude(gearShape(.05, 6, 0), .07, .014, { color: '#f7c266' }), br, 'bolt:' + i, m) as THREE.Mesh; b.position.set(Math.cos(a) * .705, Math.sin(a) * .705, .07); b.rotation.z = rand(3); bolts.push(b); }
  // patte d'ambre : un coussinet et quatre doigts dans un médaillon
  const core = new THREE.Group(); core.position.z = .075; m.add(core); add(lathe([[.2, -.01], [.225, 0], [.235, .04], [.215, .075], [.185, .06], [.18, .02], [0, .02]], 30, { er: .03, color: '#f0a640' }).rotateX(Math.PI / 2), br, 'core', core);
  const gemMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: .6 } }, vertexShader: 'varying vec3 n,v,p;void main(){p=(modelMatrix*vec4(position,1.)).xyz*8.5;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec3 n,v,p;uniform float t,k;void main(){float f=dot(normalize(n),normalize(v));float s=sin(p.x*2.+t*.8+sin(p.y*3.-t)*.9)*.5+.5;vec3 c=mix(vec3(.62,.07,.03),vec3(1.,.44,.06),smoothstep(.1,.75,f));c=mix(c,vec3(1.,.82,.36),smoothstep(.55,1.,f)*(.35+.55*s));c+=smoothstep(.93,.96,dot(normalize(n),normalize(vec3(-.5,.65,.6))))*vec3(1.1,1.,.8);gl_FragColor=vec4(c*mix(.7,1.9,k),1.);}`,
  });
  const gem = new THREE.Group(); gem.position.z = .06; core.add(gem);
  const bean = (x: number, y: number, rx: number, ry: number, a = 0) => { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), gemMat); b.scale.set(rx, ry, .045); b.position.set(x, y, 0); b.rotation.z = a; b.userData.tag = 'core'; gem.add(b); };
  bean(0, -.045, .078, .062); bean(-.098, .035, .028, .038, .45); bean(-.038, .09, .030, .042, .12); bean(.038, .09, .030, .042, -.12); bean(.098, .035, .028, .038, -.45);
  return { petals, ring, bolts, core, gem, gemMat, light, back, dio, star, inner };
}
export function starGeo(r: number) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + Math.PI / 2, q = i % 2 ? r * .5 : r; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); return extrude(s, r * .3, r * .18, { color: '#ffcf6a' }).translate(0, 0, -r * .15); }
