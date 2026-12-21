// @ts-nocheck
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U } from './material';

/** Neige qui tombe : flocons-gouaches irréguliers, trois profondeurs, rafales partagées avec lampions et sapins. */
export function snowfall(scene: THREE.Scene, n: number) {
  const p = new Float32Array(n * 3), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const near = i < n * .05; p.set([(Math.random() - .5) * (near ? 7 : 22), Math.random() * 11, near ? 4 + Math.random() * 2.5 : 4 - Math.random() * 17], i * 3); r.set([Math.random(), near ? 1.25 + Math.random() * .5 : .4 + Math.random() * .7], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: U.uTime, g: U.uGust, h: { value: 800 }, gx: { value: 0 } },
    vertexShader: `attribute vec2 r;uniform float t,g,h,gx;varying float s,f;void main(){vec3 p=position;float v=.45+r.x*.55;p.y=mod(p.y-t*v,11.)-2.2;p.x+=sin(t*(.5+r.x)+r.x*40.)*.35+gx*(.6+r.x);p.x=mod(p.x+11.,22.)-11.;p.z+=cos(t*.6+r.x*30.)*.25;vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=h*.085*r.y/-q.z;s=r.x;f=smoothstep(3.5,1.8,-q.z)*.0+smoothstep(-2.2,-1.2,p.y)*(r.y>1.2?.26:.9);}`,
    fragmentShader: `varying float s,f;void main(){vec2 q=gl_PointCoord-.5;float a=atan(q.y,q.x)+s*6.;float r=length(q)*(1.+.07*sin(a*4.+s*9.)+.06*sin(a*7.+s*20.));float d=smoothstep(.46,.36,r);vec3 c=mix(vec3(.72,.82,1.),vec3(1.,.97,.92),smoothstep(.3,-.3,q.y+q.x*.4));gl_FragColor=vec4(c*1.05,d*f);}`,
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); return m;
}
/** Boules de poudreuse (volumes, pas de fumée floue) et étincelles en coups de pinceau. */
export class Bursts {
  puffs: THREE.InstancedMesh; sparks: THREE.InstancedMesh; P: any[] = []; S: any[] = []; o = new THREE.Object3D(); c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    const ico = new THREE.IcosahedronGeometry(1, 3); ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); const g = mergeVertices(ico, 1e-3); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa as any, i); v.multiplyScalar(1 + .13 * Math.sin(v.x * 4 + 1) * Math.sin(v.y * 5) + .08 * Math.sin(v.z * 7)); pa.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    this.puffs = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#fff3e4', roughness: 1, emissive: '#4a50b0', emissiveIntensity: .30 }), 150); this.puffs.castShadow = true;
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec2 u;varying vec3 c;void main(){u=uv-.5;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying vec3 c;void main(){float w=.36*(1.-u.x*.9);float d=smoothstep(w,w*.5,abs(u.y))*smoothstep(.5,.36,abs(u.x));gl_FragColor=vec4(c*d,d);}' }), 220);
    for (const m of [this.puffs, this.sparks]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); } scene.add(m); } for (let i = 0; i < 220; i++) this.sparks.setColorAt(i, this.c.set('#fff')); this.sparks.renderOrder = 8;
    for (let i = 0; i < 150; i++) this.P.push({ l: 0 }); for (let i = 0; i < 220; i++) this.S.push({ l: 0 });
  }
  pi = 0; si = 0;
  snow(p: THREE.Vector3, n: number, sp = 1.6, up = 1.6, sz = .12, spread = .2) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = this.P[this.pi++ % 150]; q.m = q.l = .7 + Math.random() * .7; q.x = p.clone().add(new THREE.Vector3((Math.random() - .5) * spread * 2, Math.random() * .1, (Math.random() - .5) * spread * 2)); const s = sp * (.35 + Math.random()); q.v = new THREE.Vector3(Math.cos(a) * s, up * (.4 + Math.random()), Math.sin(a) * s); q.s = sz * (.4 + Math.random()); q.r = Math.random() * 6; } }
  spark(p: THREE.Vector3, n: number, dir = new THREE.Vector3(0, .4, 1), sp = 3, cone = .9, col = ['#ffc152', '#ff8a3a', '#fff0c0'], size = .07, life = 1) { for (let i = 0; i < n; i++) { const q = this.S[this.si++ % 220]; q.m = q.l = life * (.5 + Math.random() * .8); q.x = p.clone().add(new THREE.Vector3((Math.random() - .5) * .2, (Math.random() - .5) * .2, 0)); q.v = dir.clone().add(new THREE.Vector3((Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2).multiplyScalar(cone)).normalize().multiplyScalar(sp * (.3 + Math.random())); q.s = size * (.5 + Math.random()); q.c = col[(Math.random() * col.length) | 0]; } }
  update(dt: number, cam: THREE.Camera) {
    const o = this.o; let any = false;
    this.P.forEach((q, i) => { if (q.l <= 0) return; any = true; q.l -= dt; q.v.y -= 4.6 * dt; q.v.multiplyScalar(Math.exp(-dt * 1.7)); q.x.addScaledVector(q.v, dt); const k = q.l / q.m; o.position.copy(q.x); o.rotation.set(q.r, q.r + k * 2, 0); o.scale.setScalar(q.l <= 0 ? 0 : q.s * Math.min(1, (1 - k) * 9) * Math.pow(k, .55)); o.updateMatrix(); this.puffs.setMatrixAt(i, o.matrix); }); this.puffs.instanceMatrix.needsUpdate = true;
    const vv = new THREE.Vector3(), q4 = cam.quaternion; this.S.forEach((q, i) => { if (q.l <= 0) return; q.l -= dt; q.v.y -= 2.2 * dt; q.v.multiplyScalar(Math.exp(-dt * 1.9)); q.x.addScaledVector(q.v, dt); const k = Math.max(0, q.l / q.m); vv.copy(q.v).applyQuaternion(q4.clone().invert()); o.position.copy(q.x); o.quaternion.copy(q4).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(vv.y, vv.x))); const l = q.s * (1 + q.v.length() * .9); o.scale.set(q.l <= 0 ? 0 : l * k, q.s * k * .8, 1); o.updateMatrix(); this.sparks.setMatrixAt(i, o.matrix); this.sparks.setColorAt(i, this.c.set(q.c).multiplyScalar(2.2)); }); this.sparks.instanceMatrix.needsUpdate = true; this.sparks.instanceColor!.needsUpdate = true;
  }
}
export function glowSprite(col: string, size: number, op = 1) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(col) }, o: { value: op }, s: { value: size } }, vertexShader: 'varying vec2 u;uniform float s;void main(){u=uv-.5;vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.);v.xy+=position.xy*s;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float o;void main(){float r=length(u)*2.;float a=pow(max(0.,1.-r),2.2);gl_FragColor=vec4(c*a*o,a*o);}' })); m.renderOrder = 6; m.frustumCulled = false; return m; }
/** Nappes de brume peinte, entre les plans. */
export function mist(scene: THREE.Scene) { const ms = [[-7.5, -1.2, 26, 3.2, '#8fd0d8', .42], [-15, -2.6, 46, 5.5, '#a9dcd8', .62], [-28, -2.4, 80, 8, '#8fc4d6', .5]].map(([z, y, w, h, c, o]: any, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.uTime, n: U.tStroke, c: { value: new THREE.Color(c) }, o: { value: o }, k: { value: i } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,o,k;uniform sampler2D n;uniform vec3 c;void main(){float a=texture2D(n,u*vec2(1.6,.35)+vec2(t*.006*(1.+k*.4),k*.3)).b*.6+texture2D(n,u*vec2(3.1,.7)-vec2(t*.009,k*.2)).b*.4;float e=smoothstep(0.,.35,u.y)*smoothstep(1.,.30,u.y)*smoothstep(0.,.12,u.x)*smoothstep(1.,.88,u.x);gl_FragColor=vec4(c,smoothstep(.28,.78,a+e*.25)*e*o);}' })); m.position.set(0, y + h * .3, z); m.renderOrder = 1; scene.add(m); return m; }); return ms; }

export function makePost(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, samples: number) {
  const s = r.getDrawingBufferSize(new THREE.Vector2()); const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples }); const c = new EffectComposer(r, rt); c.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), .30, .7, 1.12); c.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uFlash: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 }, t: U.uTime }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float uFlash,uAsp,uFade,t;
      void main(){vec3 c=max(texture2D(tDiffuse,u).rgb,0.);
      // compression douce des hautes lumières en gardant la teinte (ACES délave les couleurs, on l'évite)
      float p=max(c.r,max(c.g,c.b));float q=p<.62?p:.62+(1.-exp(-(p-.62)*1.25))*.38;c*=q/max(p,1e-4);c=mix(c,vec3(q),smoothstep(1.2,5.,p)*.55);
      float l=dot(c,vec3(.25,.62,.13));c=mix(vec3(l),c,1.16);                       // saturation
      c+=vec3(.020,.008,.042)*(1.-smoothstep(0.,.35,l));                              // noirs prune, jamais gris
      c*=mix(vec3(.95,.98,1.07),vec3(1.06,1.,.93),smoothstep(.05,.6,l));              // ombres froides, lumières chaudes
      vec2 v=(u-vec2(.5,.48))*vec2(mix(1.,uAsp,.35),1.);float vg=smoothstep(.38,.95,length(v));c=mix(c,c*vec3(.36,.28,.55),vg*.8);
      c+=uFlash*vec3(1.,.97,.9);c=mix(vec3(.011,.012,.06),c,uFade);
      c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,1.);}`,
  }); c.addPass(grade); return { c, bloom, grade };
}
