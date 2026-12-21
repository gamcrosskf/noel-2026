// @ts-nocheck
import * as THREE from 'three';
import { block, at, merge, warp, lathe, rivet, extrude, prep, ball, rand, n3, tint, type G } from './geo';
import { mat, U } from './material';
import { P, JOUR_1 } from './palette';
import { skyTexture, MOON } from './textures';
import { lanternTexture, coffeeTexture, norenTexture, pawTexture } from './textures2';

export const DECK = -1.32;
const mesh = (g: G, m: any, parent: THREE.Object3D, tag = '', cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; if (tag) o.userData.tag = tag; parent.add(o); return o; };
export const MOON_DIR = new THREE.Vector3(.36, .40, -.84).normalize();

export function buildSky(scene: THREE.Scene) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: skyTexture() }, t: U.uTime, off: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform sampler2D map;uniform float t,off;void main(){vec3 d=normalize(p);float az=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.));vec2 u=vec2(${MOON.u.toFixed(3)}+(az-.052)*1.15*mix(1.,cos(el),.9),.43+el*2.3+off);
      vec2 mo=vec2(${MOON.u.toFixed(3)},${(1 - MOON.v).toFixed(3)});float md=smoothstep(.16,.34,distance(u*vec2(2.,1.),mo*vec2(2.,1.)));
      // les coups de pinceau dérivent lentement : deux phases décalées en fondu
      vec2 fl=vec2(.016,.0)+.006*vec2(sin(u.y*19.+t*.05),cos(u.x*23.));float a=fract(t*.045),b=fract(t*.045+.5);vec3 c1=texture2D(map,u-fl*(a-.5)*md).rgb,c2=texture2D(map,u-fl*(b-.5)*md).rgb;vec3 c=mix(c1,c2,abs(a-.5)*2.);
      float tw=sin(u.x*900.+t*2.)*sin(u.y*700.-t*1.3);c*=1.+.35*smoothstep(.55,.9,max(c.r,c.b))*tw*step(.62,u.y)*md;
      float ay=u.y-(.74+.04*sin(u.x*7.+t*.12)+.025*sin(u.x*17.-t*.2));float cur=smoothstep(0.,.02,ay)*exp(-max(ay,0.)*13.)*(.55+.45*sin(u.x*70.+sin(u.x*21.+t*.3)*3.));c+=cur*mix(vec3(.12,.85,.62),vec3(.45,.25,.9),smoothstep(0.,.15,ay))*.42*smoothstep(.95,.35,u.x);
      c=mix(c,vec3(.016,.020,.115),smoothstep(.88,.99,u.y));float bas=smoothstep(.50,.12,u.y)*smoothstep(.25,.8,off);c=mix(c,c*vec3(.42,.40,.82)+vec3(.0,.012,.05),bas*.85);gl_FragColor=vec4(c*1.02,1.);}`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s); return s;
}

/** Sapin trapu : jupes tombantes en étoile, pas des cônes. */
function pine(h: number): [G, G] {
  const tiers = Math.max(3, Math.round(h * 1.05)), gs: G[] = []; const seedA = rand(6), lobes = 7;
  for (let i = 0; i < tiers; i++) {
    const q = i / tiers, r = h * .30 * (1 - q * .72), y0 = h * (.14 + q * .70), th = h * .36 * (1 - q * .35);
    const g = lathe([[r * .55, y0 + th * .10], [r * .96, y0 - th * .02], [r, y0 + th * .05], [r * .72, y0 + th * .30], [r * .36, y0 + th * .66], [.004, y0 + th]], 28, { er: .12 });
    warp(g, v => { const a = Math.atan2(v.z, v.x), d = Math.hypot(v.x, v.z) / r; const l = Math.abs(Math.sin(a * lobes / 2 + seedA + i * 1.3)); const k = 1 + (l - .55) * .30 * d * d; v.x *= k; v.z *= k; v.y -= d * d * d * (1 - l) * -.10 * h * .3 + d * d * l * h * .035; });
    tint(g, (v, n, c) => { const d = Math.hypot(v.x, v.z) / r; c.set('#17505c').lerp(new THREE.Color('#3f9a82'), Math.min(1, d * d * .9)); if (n.y < -.1) c.set('#122f4a'); }); gs.push(g);
  }
  return [merge(gs), lathe([[h * .07, -.3], [h * .045, h * .3], [0, h * .32]], 8, { color: '#6b4552' })];
}

export function ground(x: number, z: number) { // hauteur de la neige
  const r = Math.hypot(x, z - .5); let y = -1.52 + .42 * n3(x * .42, 2, z * .46) + .16 * n3(x * 1.1 + 4, 1, z * 1.2); y = THREE.MathUtils.lerp(-1.62, y, THREE.MathUtils.smoothstep(r, 3.5, 6.5)); y += THREE.MathUtils.smoothstep(Math.abs(x), 6, 13) * 1.6; const b = THREE.MathUtils.smoothstep(-z, 9, 20); return y - b * 3.4 + THREE.MathUtils.smoothstep(-z, 20, 34) * 1.2;
}

export function buildDecor(scene: THREE.Scene) {
  const ups: ((t: number, dt: number) => void)[] = [];
  // ── neige au sol
  { const g = new THREE.PlaneGeometry(46, 46, 150, 150).rotateX(-Math.PI / 2).translate(0, 0, -12); warp(g, v => { v.y = ground(v.x, v.z); }); mesh(prep(g, { color: '#f4ecff', edge: false }), mat({ kind: 'snow', ss: .35, bump: .05 }), scene, 'ground', false); }
  // ── montagnes peintes en aplats, du plus froid au plus clair
  const ridge = (z: number, base: number, amp: number, c0: string, c1: string, snow: string, sd: number, peak?: [number, number, number]) => {
    const N = 130, W = 90, pos: number[] = [], col: number[] = [], ix: number[] = [], a = new THREE.Color(c0), b = new THREE.Color(c1), s = new THREE.Color(snow), R = 9;
    for (let i = 0; i <= N; i++) { const x = (i / N - .5) * W; let h = base + amp * (.6 * Math.sin(x * .16 + sd) + .4 * Math.sin(x * .37 + sd * 2) + .22 * Math.abs(Math.sin(x * .9 + sd))); if (peak) { const d = Math.abs(x - peak[0]) / peak[2]; h = Math.max(h, peak[1] * Math.pow(Math.max(0, 1 - d), 1.25) + base - .5); }
      for (let j = 0; j <= R; j++) { const q = j / R, y = THREE.MathUtils.lerp(-9, h, q); pos.push(x + n3(x, q * 8, sd) * .25, y, z); const c = a.clone().lerp(b, q); const line = peak ? ss(y + Math.sin(x * 2.3 + q * 3) * .8 + Math.sin(x * 5.1) * .35, base + 1.2, base + 2) : 0; c.lerp(s, Math.max(line, j === R ? .35 : 0) * (Math.sin(x * 1.3 + q * 5) > .2 ? .7 : 1)); col.push(c.r, c.g, c.b); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const k = i * (R + 1) + j; ix.push(k, k + R + 1, k + 1, k + 1, k + R + 1, k + R + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); scene.add(o); };
  const ss = THREE.MathUtils.smoothstep;
  ridge(-58, 1.5, 1.2, '#5d8fb0', '#44659f', '#d3e2f6', 1, [-13, 5.2, 17]); ridge(-46, .8, 1.3, '#5fa3b4', '#35689a', '#cfe9ea', 3.2); ridge(-36, -.8, 1.1, '#4b8fa6', '#27507f', '#a9d6dd', 5.1);
  // ── sapins
  { const near: G[] = [], tr: G[] = []; const spots = [[6.2, -3.4, 4.6], [8.3, -5.2, 6], [4.6, -6.6, 4.2], [-8.8, -8.6, 5.6], [10.5, -2.4, 5.4], [2.6, -9.5, 3.8], [6.8, -9.5, 5.2], [-3.4, -11, 4.2], [-6.4, -12.5, 5], [0.2, -13, 3.6], [11.5, -8, 6.2], [4.4, -13.5, 4.6], [-11, -6, 6.2], [9.4, 1.2, 4.6], [-1.4, -15.5, 4], [7.6, -14.5, 5]];
    for (const [x, z, h] of spots) { const [a, b] = pine(h), lean = -Math.sign(x) * rand(.02, .11), r = rand(6); for (const g of [a, b]) { warp(g, v => { v.x += Math.pow(Math.max(0, v.y) / h, 2) * h * lean; }); at(g, x, ground(x, z) - .1, z, 0, r * .0, 0); } near.push(a); tr.push(b); }
    mesh(merge(near), mat({ kind: 'gouache', snowcap: .86, wind: .05, ss: .7, rough: .9 }), scene); mesh(merge(tr), mat({ kind: 'wood' }), scene); }
  // ── village au loin : fenêtres allumées
  { const gs: G[] = [], win: G[] = []; for (const [x, z, s, r] of [[-1.6, -20, 1.5, .4], [1.1, -21.5, 1.2, -.5], [3.4, -20, 1.35, .2], [5.6, -22, 1.1, -.3], [-4, -22, 1.25, .1], [.1, -24, 1.4, .3]] as number[][]) { const y = ground(x, z); const grp = [block(1.5, .95, 1.2, { b: .06, seg: .5, color: '#c99a78' }).translate(0, .5, 0)]; const roof = block(2.1, .16, 1.15, { b: .06, seg: .3, color: '#7a3a52' }); grp.push(at(roof.clone(), 0, 1.25, .5, .75), at(roof.clone(), 0, 1.25, -.5, -.75)); const h = at(merge(grp), x, y, z, 0, r, 0, s); gs.push(h); for (const wx of [-.4, .3]) win.push(at(at(block(.3, .36, .05, { b: .02, seg: .4 }), wx, .52, .62), x, y, z, 0, r, 0, s)); } mesh(merge(gs), mat({ kind: 'gouache', snowcap: .9 }), scene, '', false); const w = new THREE.Mesh(merge(win), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb04a').multiplyScalar(2.4), fog: false })); scene.add(w);
    // pagode : silhouette seulement
    const pg: G[] = []; for (let i = 0; i < 4; i++) { const r = 1.15 - i * .19; pg.push(at(block(r * 1.1, .55, r * 1.1, { b: .05, seg: .5, color: '#9a4a52' }), 0, .35 + i * .85, 0)); const g = block(r * 2.3, .14, r * 2.3, { b: .05, seg: .22, color: '#3d3564' }); warp(g, v => { const e = Math.max(Math.abs(v.x), Math.abs(v.z)) / (r * 1.15), q = Math.abs(v.x * v.z) / (r * r * 1.3); v.y += (1 - e) * .28 + q * .16; }); pg.push(at(g, 0, .72 + i * .85, 0)); } pg.push(lathe([[.05, 0], [.07, .3], [.02, .9], [0, 1]], 8, { color: P.laiton }).translate(0, 3.5, 0)); mesh(at(merge(pg), 8.6, ground(8.6, -20) + .1, -20, 0, .5, 0, 1.15), mat({ kind: 'gouache', snowcap: .8 }), scene, '', false); }

  // ── terrasse en bois
  { const gs: G[] = [], sn: G[] = []; for (let i = 0; i < 13; i++) { const x = -6 + i * .86; const l = 7 + rand(.3); gs.push(at(block(.82, .16, l, { b: .05, seg: .42, wob: .02, color: ['#a87c74', '#9a6f70', '#b58a78'][i % 3] }), x, DECK - .08 + rand(-.012, .012), 1.0 + rand(-.1, .1), 0, rand(-.004, .004))); } const dm = mat({ kind: 'wood', ws: .34, rim: .35 }); mesh(merge(gs), dm, scene, 'deck');
    // bourrelets de neige au bord et dans les coins
    const drift = (x: number, z: number, rx: number, ry: number, rz: number) => { const g = new THREE.SphereGeometry(1, 34, 16, 0, 6.3, 0, 1.65); warp(g, v => { const k = 1 + n3(v.x * 2.6 + x, v.y, v.z * 2.6 + z) * .28; v.x *= rx * k; v.z *= rz * k; v.y *= ry * (1 + n3(v.x * 1.5, 1, v.z * 2) * .3); }); sn.push(prep(g, { color: P.neige, edge: false }).translate(x, DECK, z)); };
    drift(3.5, -1.9, 1.9, .42, .9); drift(.6, -2.3, 2.6, .30, .55); drift(-2.4, -2.1, 1.4, .34, .7); drift(4.4, 1.2, 1.0, .34, 1.8); drift(3.3, 3.7, 1.4, .30, .7); drift(-3.6, 3.9, 1.5, .28, .6); mesh(merge(sn), mat({ kind: 'snow', ss: .6 }), scene, 'ground'); }

  // ── platine vinyle : le socle de la boîte
  const cab = new THREE.Group(); scene.add(cab);
  { const wd = mat({ kind: 'wood', ws: .38, paint: '#1d5570', paint2: '#23808a', chips: .46, rim: .25 }), br = mat({ kind: 'brass' }); const gs = [at(block(4.7, .62, 4.3, { b: .14, seg: .3, wob: .03, color: '#b98a6a' }), 0, -.56, .05), at(block(4.86, .14, 4.46, { b: .06, seg: .34, color: '#b98a6a' }), 0, -.23, .05), at(block(4.86, .14, 4.46, { b: .06, seg: .34, color: '#8a5060' }), 0, -.87, .05)]; mesh(merge(gs), wd, cab, 'cab'); const bs: G[] = []; for (const x of [-1, 1]) for (const z of [-1, 1]) { bs.push(at(block(.5, .74, .5, { b: .1, color: P.laiton, wob: .02 }), x * 2.25, -.55, .05 + z * 2.06)); bs.push(lathe([[.2, 0], [.27, .1], [.24, .22], [.15, .3]], 18, { er: .08, color: '#c77f2c' }).translate(x * 2.0, DECK, .05 + z * 1.85)); }
    // boutons et grille de haut-parleur
    for (const [x, r] of [[-1.45, .17], [-.98, .13]]) bs.push(lathe([[r * 1.25, 0], [r * 1.25, .03], [r, .05], [r * .92, .17], [r * .7, .2], [0, .2]], 22, { er: .03, color: '#f0ad4a' }).rotateX(Math.PI / 2).translate(x, -.56, 2.19)); mesh(merge(bs), br, cab, 'knob');
    const sl: G[] = []; for (let i = 0; i < 9; i++) sl.push(at(block(.075, .34, .06, { b: .03, color: '#f1c98e' }), .55 + i * .145, -.56, 2.2)); mesh(merge(sl), br, cab, 'cab'); mesh(at(block(1.42, .42, .05, { b: .05, color: '#4a2746' }), 1.13, -.56, 2.175), mat({ kind: 'gouache' }), cab, 'cab'); }
  // bras de lecture
  const arm = new THREE.Group(); arm.position.set(2.02, -.14, -1.55); cab.add(arm);
  { const br = mat({ kind: 'brass' }); mesh(lathe([[.3, 0], [.3, .07], [.2, .1], [.17, .34], [.2, .38], [.1, .46], [0, .47]], 26, { er: .05, color: P.laiton }), br, arm, 'arm'); const c = new THREE.CatmullRomCurve3([[0, .36, -.35], [0, .38, .1], [.05, .36, 1.1], [-.02, .30, 1.95], [-.18, .22, 2.45]].map(p => new THREE.Vector3(...p as [number, number, number]))); const t = merge([prep(new THREE.TubeGeometry(c, 30, .045, 10), { edge: false, color: '#f4c87a' }), lathe([[.1, -.13], [.14, -.1], [.14, .1], [.1, .13], [0, .13]], 16, { er: .04, color: '#c77f2c' }).rotateX(Math.PI / 2).translate(0, .36, -.4), at(block(.17, .1, .34, { b: .035, color: '#e8a54a' }), -.235, .19, 2.6, .12, -.32)]); mesh(t, br, arm, 'arm'); arm.rotation.y = -.16; }

  // ── tasse et appareil argentique, au plus près du joueur
  const mug = new THREE.Group(); mug.position.set(1.62, -.16, 1.78); cab.add(mug);
  { const g = merge([lathe([[0, 0], [.2, 0], [.25, .05], [.27, .2], [.26, .38], [.275, .42], [.255, .44], [.235, .40], [.23, .3], [0, .29]], 30, { er: .05, color: '#f3e2c6' }), prep(new THREE.TorusGeometry(.12, .035, 10, 18), { color: '#f3e2c6', edge: false }).translate(.33, .22, 0), lathe([[0, -.02], [.36, -.02], [.4, .03], [.37, .045], [.3, .01], [0, .01]], 30, { er: .04, color: P.airelle })]); tint(g, (v, n, c) => { if (v.y > .1 && v.y < .17 && Math.hypot(v.x, v.z) > .24 && v.x < .28) c.set(P.lagon); }); mesh(g, mat({ kind: 'gouache', ss: .9, rough: .32 }), mug, 'mug'); const cf = new THREE.Mesh(new THREE.CircleGeometry(.242, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: coffeeTexture(), roughness: .35 })); cf.position.y = .365; cf.rotation.y = .4; cf.userData.tag = 'mug'; mug.add(cf); mug.rotation.y = -.5;
    const steam = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.5, 1, 1).translate(0, .75, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.uTime, n: U.tStroke, g: U.uGust }, vertexShader: 'varying vec2 u;void main(){u=uv;vec4 m=modelMatrix*vec4(0.,0.,0.,1.);vec4 v=viewMatrix*m;v.x+=position.x;v.y+=position.y;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 u;uniform float t,g;uniform sampler2D n;void main(){float y=u.y;float x=(u.x-.5)*2.;x+=sin(y*7.-t*1.6)*.16*y+sin(y*13.-t*2.3)*.06*y-g*y*y*1.2;float w=.14+.26*y;float a=smoothstep(w,w*.35,abs(x-.10*sin(t*.7+y*3.)));float k=texture2D(n,vec2(x*.5,y*.7-t*.16)).b;a*=smoothstep(.35,.62,k+.15*(1.-y))*smoothstep(0.,.12,y)*smoothstep(1.,.35,y);gl_FragColor=vec4(vec3(1.,.93,.86)*1.05,a*.55);}' })); steam.position.set(0, .42, 0); steam.frustumCulled = false; mug.add(steam); }
  const cam = new THREE.Group(); cam.position.set(-1.62, -.16, 1.78); cam.rotation.y = .42; cab.add(cam);
  { const g = merge([at(block(.74, .34, .26, { b: .07, color: '#53324f' }), 0, .2, 0), at(block(.75, .13, .27, { b: .045, color: '#ecd3a4' }), 0, .42, 0), at(block(.24, .12, .22, { b: .04, color: '#ecd3a4' }), 0, .52, 0), lathe([[.17, 0], [.18, .06], [.15, .08], [.16, .2], [.13, .23], [.11, .2], [.10, .16], [0, .16]], 26, { er: .04, color: '#e8c58a' }).rotateX(Math.PI / 2).translate(0, .23, .12), lathe([[.07, 0], [.07, .05], [0, .06]], 14, { er: .02, color: P.airelle }).translate(.25, .48, 0), lathe([[.085, 0], [.085, .045], [0, .05]], 16, { er: .02, color: '#d9a860' }).translate(-.25, .48, 0)]); mesh(g, mat({ kind: 'gouache', ss: 1.1, rough: .45 }), cam, 'camera'); const lens = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 12), new THREE.MeshStandardMaterial({ color: '#1f3f92', roughness: .08, envMapIntensity: 2.2 })); lens.scale.z = .45; lens.position.set(0, .23, .29); lens.userData.tag = 'camera'; cam.add(lens);
    const st = new THREE.CatmullRomCurve3([[-.38, .38, 0], [-.62, .12, .1], [-.5, .02, .42], [.1, .02, .52], [.55, .03, .3], [.38, .38, 0]].map(p => new THREE.Vector3(...p as [number, number, number]))); mesh(prep(new THREE.TubeGeometry(st, 40, .022, 6), { edge: false, color: P.airelle }), mat({ kind: 'gouache' }), cam, 'camera'); }

  // ── café : façade à gauche, fenêtre ronde, noren, skis
  const cafe = new THREE.Group(); cafe.position.set(-5.35, DECK, -3.3); cafe.rotation.y = .56; scene.add(cafe);
  { const wd = mat({ kind: 'wood', snowcap: 0 }); const gs: G[] = []; for (const x of [-2.3, -.15, 2.15]) gs.push(at(block(.34, 4.2, .34, { b: .07, color: '#7d4f5c' }), x, 2, 0)); gs.push(at(block(5.2, .32, .36, { b: .07, color: '#7d4f5c' }), 0, 3.35, .02), at(block(5.2, .3, .3, { b: .07, color: '#7d4f5c' }), 0, .12, .02)); mesh(merge(gs), wd, cafe); mesh(at(block(4.7, 3.3, .2, { b: .03, seg: .5, color: '#c9a08c' }), 0, 1.75, -.08), mat({ kind: 'gouache', ss: .5 }), cafe);
    const ring = lathe([[.62, 0], [.82, 0], [.84, .08], [.78, .17], [.66, .16], [.62, .08]], 40, { er: .05, color: '#9a5f5a' }).rotateX(Math.PI / 2); mesh(at(ring, 1.0, 1.9, .02), wd, cafe); const w = new THREE.Mesh(new THREE.CircleGeometry(.66, 36), new THREE.ShaderMaterial({ uniforms: { t: U.uTime, n: U.tStroke }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t;uniform sampler2D n;void main(){float k=texture2D(n,u*.8).r;float g=smoothstep(.75,.1,distance(u,vec2(.45,.35)));vec3 c=mix(vec3(1.,.42,.12),vec3(1.,.80,.38),g+k*.35-.1);c*=1.05+.06*sin(t*6.)*sin(t*2.3);float sh=smoothstep(.30,.28,u.y-.06*step(.5,fract(u.x*5.))*step(.12,fract(u.x*5.)));c=mix(c,vec3(.38,.10,.12),sh*.8);gl_FragColor=vec4(c*1.45,1.);}' })); w.position.set(1, 1.9, .06); cafe.add(w); const lat: G[] = []; for (const o of [-.22, .22]) { lat.push(at(block(.06, 1.25, .07, { b: .02 }), 1 + o, 1.9, .1), at(block(1.25, .06, .07, { b: .02 }), 1, 1.9 + o, .1)); } for (const g of lat) tint(g, (v, n, c) => c.set('#7d4f5c')); mesh(merge(lat), wd, cafe);
    mesh(at(block(1.5, 2.5, .08, { b: .03, seg: .4, color: '#6b3d4c' }), -1.2, 1.35, .04), wd, cafe); const nm = new THREE.MeshStandardMaterial({ map: norenTexture(), roughness: .9, side: THREE.DoubleSide }); nm.onBeforeCompile = s => { s.uniforms.t = U.uTime; s.uniforms.g = U.uGust; s.vertexShader = 'uniform float t,g;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat d=(.45-position.y)/.9;transformed.z+=(sin(t*1.7+position.x*3.+floor(position.x*1.33)*2.)*.10+g*.5)*d*d;'); }; const no = new THREE.Mesh(new THREE.PlaneGeometry(1.55, .9, 16, 8), nm); no.position.set(-1.2, 2.45, .24); no.castShadow = true; cafe.add(no); mesh(at(block(1.75, .09, .09, { b: .035, color: '#c98a5a' }), -1.2, 2.92, .24), wd, cafe);
    // toit courbe chargé de neige
    const rg = block(6.2, .2, 2.6, { b: .08, seg: .3, color: '#4d3a6b' }); warp(rg, v => { v.y += -.28 * (v.z + 1.3) + .10 * v.z * v.z + Math.pow(Math.abs(v.x) / 3.1, 3) * .35; }); mesh(at(rg, 0, 3.95, .35), mat({ kind: 'wood' }), cafe); const sg = block(6.3, .46, 2.75, { b: .22, seg: .2, wob: .09, color: P.neige, bulge: .12 }); warp(sg, v => { v.y += -.28 * (v.z + 1.3) + .10 * v.z * v.z + Math.pow(Math.abs(v.x) / 3.1, 3) * .35 + n3(v.x * 2, 1, v.z * 2) * .08; if (v.z > 1.1 && v.y < .1) v.y -= Math.max(0, Math.sin(v.x * 2.7) * .5 + Math.sin(v.x * 6) * .25) * .22; }); mesh(at(sg, 0, 4.26, .38), mat({ kind: 'snow', ss: .5 }), cafe);
    const ic: G[] = []; for (let i = 0; i < 17; i++) { const l = rand(.15, .6); ic.push(at(prep(new THREE.ConeGeometry(rand(.04, .08), l, 7, 3).rotateX(Math.PI).translate(0, -l / 2, 0), { er: .03 }), -2.8 + i * .35 + rand(-.08, .08), 3.52 + Math.pow(Math.abs(-2.8 + i * .35) / 3.1, 3) * .3, 1.62)); } mesh(merge(ic), mat({ kind: 'ice', transparent: true }), cafe);
    // skis
    const ski = (c: string) => { const g = block(.26, 2.9, .07, { b: .03, seg: .12, color: c, grain: 'y' }); warp(g, v => { const t = Math.max(0, (v.y - .95) / .5); v.z += t * t * .30; v.x *= 1 - ss(v.y, 1.15, 1.5) * .75 - .18 * (1 - Math.abs(v.y) / 1.45); }); tint(g, (v, n, k) => { if (Math.abs(v.y - .5) < .10 || Math.abs(v.y + .75) < .07) k.set(P.neige); }); return g; }; mesh(merge([at(ski(P.airelle), 2.62, 1.48, .42, -.16, .25, .10), at(ski('#2fa19a'), 2.96, 1.46, .50, -.16, .25, -.07)]), mat({ kind: 'gouache', ss: .9, rough: .4 }), cafe); mesh(merge([at(lathe([[.02, 0], [.025, 2.3], [.05, 2.32], [.05, 2.6], [0, 2.62]], 8, { er: .02, color: '#e7c38a' }), 3.32, 0, .5, -.12, 0, .1), prep(new THREE.TorusGeometry(.13, .016, 6, 18), { color: '#4a2746' }).rotateX(Math.PI / 2).translate(3.3, .22, .5)]), mat({ kind: 'gouache' }), cafe);
    const l = new THREE.PointLight('#ff9d4a', 9, 9, 1.8); l.position.set(1.1, 1.8, 1.3); cafe.add(l); }

  // ── traces de pattes dans la neige et tampons au clic
  const pawT = pawTexture('#ffffff', 1.5), paws: THREE.Mesh[] = []; let pi = 0; const pm = () => new THREE.MeshBasicMaterial({ map: pawT, color: '#5560b4', transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), pm()); m.visible = false; m.renderOrder = 2; scene.add(m); paws.push(m); }
  const stamp = (p: THREE.Vector3, n: THREE.Vector3, ang: number, s = 1) => { const m = paws[pi++ % paws.length]; m.visible = true; m.position.copy(p).addScaledVector(n, .012); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); m.rotateZ(ang); m.scale.setScalar(s); (m.material as any).opacity = .78; return m; };
  { const path = new THREE.CatmullRomCurve3([[2.9, 0, -3.2], [3.2, 0, -5], [1.6, 0, -6.6], [.6, 0, -8.4], [1.4, 0, -10.5]].map(p => new THREE.Vector3(...p as [number, number, number]))); for (let i = 0; i < 22; i++) { const u = i / 22, p = path.getPointAt(u), t = path.getTangentAt(u), s = i & 1 ? .11 : -.11; p.x += t.z * s; p.z -= t.x * s; const e = .1, n = new THREE.Vector3(ground(p.x - e, p.z) - ground(p.x + e, p.z), 2 * e, ground(p.x, p.z - e) - ground(p.x, p.z + e)).normalize(); p.y = ground(p.x, p.z) + .012; stamp(p, n, Math.atan2(-t.x, -t.z), 1.35); } }
  return { cab, arm, mug, cam, cafe, stamp, ups };
}

// ── lampions : le calendrier vit dans le décor, pas dans l'interface ──
export interface Lamp { g: THREE.Group; m: THREE.MeshStandardMaterial; day: number; v: number; a: number; va: number; light: number; sq: number; vs: number }
export class Garland {
  group = new THREE.Group(); lamps: Lamp[] = []; rope: THREE.Mesh; posts: THREE.Group[] = []; glow: THREE.PointLight; curve = new THREE.CatmullRomCurve3(); span = 3;
  constructor(scene: THREE.Scene) {
    scene.add(this.group); const cap = mat({ kind: 'gouache', rough: .4 }), br = mat({ kind: 'brass' });
    for (const s of [-1, 1]) { const p = new THREE.Group(); const g = block(.3, 7.2, .3, { b: .07, seg: .22, wob: .05, color: '#8a5a63' }); warp(g, v => { v.x += Math.sin(v.y * .8 + s) * .07; }); mesh(g.translate(0, 2.0, 0), mat({ kind: 'wood', snowcap: .8 }), p); mesh(at(block(.5, .26, .5, { b: .12, color: P.neige, wob: .03 }), .0, 5.7, 0), mat({ kind: 'snow' }), p); mesh(at(block(.4, .4, .4, { b: .08, color: P.laiton }), 0, 4.9, 0), br, p); this.group.add(p); this.posts.push(p); }
    this.rope = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#5a3350', roughness: 1 })); this.rope.castShadow = true; this.group.add(this.rope);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(), day = JOUR_1 + i, t = lanternTexture(String(day)), q: THREE.Vector2[] = []; for (let k = 0; k <= 44; k++) { const u = k / 44, y = u * .62 - .31; const r = .155 + .165 * Math.pow(Math.sin(Math.PI * (.12 + u * .76)), .8); q.push(new THREE.Vector2(r + .010 * Math.sin(u * 11 * 2 * Math.PI), y)); }
      const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffae52', emissiveIntensity: 0, roughness: .85 }); const sh = new THREE.Mesh(new THREE.LatheGeometry(q, 36), m); sh.position.y = -.62; sh.rotation.y = Math.PI * .5; sh.castShadow = true; sh.userData.tag = 'lamp:' + i; g.add(sh);
      const c = merge([lathe([[.17, -.03], [.19, 0], [.18, .05], [.12, .07], [0, .07]], 22, { er: .03, color: '#4a2746' }).translate(0, -.32, 0), lathe([[0, -.06], [.12, -.06], [.17, -.03], [.18, .02], [.16, .04]], 22, { er: .03, color: '#4a2746' }).translate(0, -.93, 0), lathe([[.0, -.34], [.05, -.33], [.035, -.05], [.05, 0], [0, .03]], 10, { er: .02, color: i === 0 ? P.flamme : P.airelle }).translate(0, -1.0, 0)]); mesh(c, cap, g, 'lamp:' + i); mesh(lathe([[.018, -.27], [.018, 0], [0, .01]], 6, { color: '#f0ad4a' }), br, g, 'lamp:' + i); this.group.add(g); this.lamps.push({ g, m, day, v: 0, a: 0, va: 0, light: 0, sq: 0, vs: 0 });
    }
    this.glow = new THREE.PointLight('#ffa04a', 0, 7, 1.7); this.group.add(this.glow);
  }
  layout(span: number, y: number, sag: number, z: number, s: number, at: number[]) {
    this.span = span; this.curve.points = [-1.12, -.8, -.4, 0, .4, .8, 1.12].map(k => new THREE.Vector3(k * span, y - sag * (1 - (k / 1.12) ** 2) + (k === 0 ? 0 : 0), z - .25 * (1 - k * k))); this.curve.updateArcLengths(); this.rope.geometry.dispose(); this.rope.geometry = new THREE.TubeGeometry(this.curve, 50, .022, 6);
    this.lamps.forEach((l, i) => { l.g.position.copy(this.curve.getPointAt(.5 + at[i] / 2.24)); l.g.scale.setScalar(s); }); this.posts.forEach((p, i) => { p.position.set((i ? 1 : -1) * span * 1.12, y - 4.92, z); });
  }
  bump(i: number, f: number) { this.lamps[i].va += f; this.lamps[i].vs -= 3; }
  update(t: number, dt: number) { this.lamps.forEach((l, i) => { const w = U.uGust.value * 1.5 + Math.sin(t * 1.15 + i * .9) * .10; l.va += (-(l.a - w * .5) * 16 - l.va * 1.5) * dt; l.a += l.va * dt; l.vs += (-l.sq * 220 - l.vs * 12) * dt; l.sq += l.vs * dt; l.g.rotation.z = l.a; l.g.rotation.x = Math.sin(t * .9 + i) * .05; l.g.rotation.y = Math.sin(t * .5 + i * 2) * .12 + l.a * .4; l.g.children[0].scale.set(1 - l.sq * .5, 1 + l.sq, 1 - l.sq * .5); l.m.color.setRGB(1 - l.light * .62, 1 - l.light * .74, 1 - l.light * .80); l.m.emissiveIntensity = l.light * (.95 + .06 * Math.sin(t * 9 + i) * Math.sin(t * 3.1)); }); const L = this.lamps[0]; this.glow.position.copy(L.g.position).add(new THREE.Vector3(.35, -1.0, 1.3)); this.glow.intensity = L.light * 7; }
}
const ss = THREE.MathUtils.smoothstep;
