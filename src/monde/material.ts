// @ts-nocheck
import * as THREE from 'three';
import { P } from './palette';
// Un seul matériau « peint » pour tout le jeu, dérivé de MeshStandardMaterial (il garde ombres, lumières, brouillard).
export const U = {
  uTime: { value: 0 }, uGust: { value: 0 }, tWood: { value: null as any }, tStroke: { value: null as any },
  uMoonV: { value: new THREE.Vector3(0, 0, 1) }, uRim: { value: new THREE.Color('#8fe6ff').multiplyScalar(1.15) },
};
export const KIND = { wood: 0, brass: 1, snow: 2, gouache: 3, ice: 4 } as const;
export interface Relief { tex: THREE.Texture; demi: number; amp: number }
export interface MO { relief?: Relief;
  kind: keyof typeof KIND; paint?: string; paint2?: string; yo?: THREE.Texture; tan?: [number, number]; chips?: number; ws?: number; ss?: number; bump?: number; facet?: number;
  snowcap?: number; wind?: number; frost?: boolean; hole?: number; rim?: number; rough?: number; emissive?: string; emi?: number; transparent?: boolean; side?: any;
}
export function mat(o: MO) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? .74, metalness: 0, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent });
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emi ?? 1; }
  if (o.kind === 'brass') m.metalness = .72;
  m.envMapIntensity = o.kind === 'brass' ? 2.3 : o.kind === 'ice' ? 1.1 : .55;
  const v = (x: any) => ({ value: x });
  const u: any = {
    ...U, uPaint: v(new THREE.Color(o.paint ?? '#fff')), uPaint2: v(new THREE.Color(o.paint2 ?? o.paint ?? '#fff')), tYo: v(o.yo ?? null), uTan: v(new THREE.Vector2(...(o.tan ?? [1, 0]))),
    uChips: v(o.chips ?? .5), uWS: v(o.ws ?? .42), uSS: v(o.ss ?? .55), uBump: v(o.bump ?? .035), uFacet: v(o.facet ?? .22), uCap: v(o.snowcap ?? 0), uWind: v(o.wind ?? 0), uFrost: v(0), uHole: v(o.hole ?? 0), uRimAmt: v(o.rim ?? 1), tH: v(o.relief?.tex ?? null), uDemi: v(o.relief?.demi ?? 1), uAmp: v(o.relief?.amp ?? 0), uL2: v(new THREE.Vector2(-1, 0)), uErode: v(0),
  };
  m.userData.u = u;
  const defs = `#define KIND ${KIND[o.kind]}\n` + [[o.paint || o.yo, 'PAINTED'], [o.yo, 'YOSEGI'], [o.snowcap, 'SNOWCAP'], [o.frost, 'FROST'], [o.hole, 'HOLE'], [o.wind, 'WIND'], [o.relief, 'RELIEF']].filter(d => d[0]).map(d => `#define ${d[1]}\n`).join('');
  m.customProgramCacheKey = () => defs;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = defs + `attribute vec3 aObj,aNrm;attribute float aEdge,aAO;varying vec3 vObj,vON,vWN,vP,vW;varying float vEdge,vAO;uniform float uTime,uGust,uWind;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vObj=aObj;vON=aNrm;vEdge=aEdge;vAO=aAO;vP=position;vW=(modelMatrix*vec4(position,1.)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);
      #ifdef WIND
      { float hh=max(0.,position.y+1.6); float ph=position.x*.35+position.z*.27; float w=sin(uTime*1.1+ph)*.5+sin(uTime*2.7+ph*2.3)*.22+uGust*1.6;
        transformed.x+=w*uWind*hh*hh*.05; transformed.z+=cos(uTime*1.4+ph)*uWind*hh*hh*.018; }
      #endif`);
    s.fragmentShader = defs + `varying vec3 vObj,vON,vWN,vP,vW;varying float vEdge,vAO;uniform sampler2D tWood,tStroke,tYo;uniform vec2 uTan;uniform vec3 uPaint,uPaint2,uMoonV,uRim;
      uniform float uTime,uChips,uWS,uSS,uBump,uFacet,uCap,uFrost,uHole,uRimAmt;
      vec4 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.xy)*w.z+texture2D(t,p.xz)*w.y+texture2D(t,p.zy)*w.x;}
      uniform sampler2D tH;uniform vec2 uL2;uniform float uDemi,uAmp,uErode;
      #ifdef RELIEF
      uniform mat3 normalMatrix;float gSh=1.;float hh(vec2 p){return texture2D(tH,p/(2.*uDemi)+.5).r;}
      #endif
      float gH,gSnow,gRough,gMetal,gFrost;vec4 gS,gN;vec3 gGlow;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef HOLE
        if(vP.z>0. && length(vec2(vP.x,vP.y-1.02))<uHole) discard;
      #endif
      vec3 tw=pow(abs(normalize(vON)),vec3(6.));tw/=tw.x+tw.y+tw.z;
      gS=tri(tStroke,vObj*uSS,tw);gN=tri(tStroke,vObj*uSS*.31+.37,tw);gSnow=0.;gFrost=0.;gGlow=vec3(0.);gMetal=metalness;gRough=roughness;
      float ed=max(vEdge,0.),cr=max(-vEdge,0.);vec3 c=diffuseColor.rgb;
      #if KIND==0
        vec3 wd=tri(tWood,vObj*uWS,tw).rgb;float wl=dot(wd,vec3(.3,.6,.1));c*=wd*1.55*mix(.82,1.15,gN.r);gH=wl*1.1+gS.g*.25;gRough=.78;
        #ifdef PAINTED
          float chip=gN.b*.55+gS.g*.25+gS.b*.2+ed*.42;float th=1.-uChips*.55;float pm=1.-smoothstep(th,th+.035,chip);float lip=smoothstep(th-.07,th,chip)*pm;
          #ifdef YOSEGI
            vec3 pc=texture2D(tYo,vec2(dot(vP.xz,uTan),vP.y)*.62+vec2(.5,.12)).rgb*1.12;pc*=mix(.80,1.18,gS.r);gH+=dot(pc,vec3(.33))*.35;
          #else
            vec3 pc=mix(uPaint,uPaint2,smoothstep(.25,.8,gN.r))*mix(.62,1.3,gS.r)*mix(.88,1.12,gS.g);pc*=mix(1.,wl*2.4,.28);
          #endif
          pc=mix(pc,pc*1.5+vec3(.05,.03,.02),lip*.7);c=mix(c*1.05,pc,pm);gH+=pm*.35;gRough=mix(gRough,.46,pm);
        #endif
        float wear=smoothstep(.25,.85,ed+(gS.r-.5)*.7);c=mix(c,c*1.75+vec3(.07,.045,.02),wear*.75);
      #elif KIND==1
        c*=mix(.62,1.35,gS.r)*mix(.9,1.12,gS.g);float pat=smoothstep(.72,.95,gN.b+(1.-vAO)*.5+cr*.5-ed*.4);c=mix(c,vec3(.10,.30,.30),pat*.5);c=mix(c,vec3(.23,.09,.10),smoothstep(.75,.35,vAO)*.6);
        float wear=smoothstep(.3,.9,ed+(gS.g-.5)*.6);c=mix(c,vec3(1.,.80,.42),wear*.8);gRough=mix(.20,.46,gS.g)+pat*.2-wear*.08;gMetal=metalness*(1.-pat*.5);gH=gS.r*.8+gS.g*.3;
      #elif KIND==2
        c*=mix(vec3(.80,.84,1.),vec3(1.),smoothstep(.2,.7,gS.r*.6+gN.r*.4));gRough=.92;gH=gS.r*.8+gN.b*.6;gSnow=1.;
        #ifdef RELIEF
        c*=mix(vec3(1.),vec3(.50,.58,.96),smoothstep(1.8,3.1,length(vP.xz)));
        #endif
      #elif KIND==3
        c*=mix(.74,1.25,gS.r)*mix(.9,1.1,gS.g);float wear=smoothstep(.3,.9,ed+(gS.g-.5)*.6);c=mix(c,c*1.5+.05,wear*.6);gH=gS.r*.7+gS.g*.3;
      #elif KIND==4
        {float f=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),1.6);c*=mix(vec3(.10,.42,.60),vec3(.75,1.,.97),clamp(f*.8+gS.r*.35+ed*.8-.1,0.,1.));
         gGlow=c*(.10+.22*f);gRough=.18;gH=gS.r*.8;diffuseColor.a=mix(.72,.97,f);}
      #endif
      #ifdef FROST
        {float cen=length(vec2(min(abs(vP.x),abs(vP.z)),(vP.y-1.02)*.9));float q=uFrost*1.25-.42+cen*.42+(gS.b-.5)*.5+(gN.b-.5)*.6;float on=step(.01,uFrost);gFrost=smoothstep(.30,.42,q)*on;
         vec3 fc=mix(vec3(.30,.60,.78),vec3(.80,.97,1.),smoothstep(.3,.7,gS.g*.6+gS.r*.3+ed*.4));float lipF=smoothstep(.24,.31,q)*(1.-gFrost)*on;
         c=mix(c,fc,gFrost*.86);c=mix(c,c*.55,lipF);gRough=mix(gRough,.36,gFrost);gMetal*=1.-gFrost*.9;gH+=gFrost*.6;gGlow+=fc*gFrost*.035;}
      #endif
      #ifdef SNOWCAP
        {float s=smoothstep(.40,.50,vWN.y*uCap+(gN.b-.5)*.55+(gS.r-.5)*.2);vec3 sc=mix(vec3(.80,.84,1.),vec3(1.,.95,.90),gS.r);c=mix(c,sc,s);gSnow=max(gSnow,s);gRough=mix(gRough,.92,s);gMetal*=1.-s;gH+=s*.8;}
      #endif
      #ifdef RELIEF
        if(uErode>0. && gN.b*.55+gS.r*.25+length(vP.xz)*.08<uErode) discard;
        { // ombre portée marchée dans la carte de hauteur : soleil rasant à ~15°, indépendant de la vraie lumière
          vec2 p=vP.xz;float h0=hh(p)*uAmp,o=0.;for(int i=1;i<=12;i++){float d=float(i)*float(i)*.0011+.004*float(i);o=max(o,hh(p+uL2*d)*uAmp-h0-d*.27);}
          gSh=1.-smoothstep(.0008,.0085,o); float hv=hh(p);
          c=mix(c,c*vec3(.50,.55,.86),smoothstep(.47,.24,hv));                 // creux : toujours plus bleus, même face à la lumière
          c=mix(c,c*1.10+vec3(.03,.02,.0),smoothstep(.53,.60,hv)*smoothstep(.75,.62,hv)); // bourrelets : toujours plus clairs
        }
      #endif
      c*=mix(vec3(.24,.11,.33),vec3(1.),clamp(vAO,0.,1.));diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace('#include <normal_fragment_maps>', `
        {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);float fd=uBump*.42/(1.+14.*fwidth(gH));float hx=dFdx(gH)*fd,hy=dFdy(gH)*fd;vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;
         vec3 gr=sign(dt)*(hx*r1+hy*r2);normal=normalize(abs(dt)*normal-gr);
         normal=normalize(normal+(vec3(gS.r,gN.r,gS.g)-.5)*uFacet);
         #ifdef RELIEF
         {vec2 p=vP.xz;float e=uDemi/1024.*1.5;vec2 g=vec2(hh(p+vec2(e,0.))-hh(p-vec2(e,0.)),hh(p+vec2(0.,e))-hh(p-vec2(0.,e)))*uAmp/(2.*e);normal=normalize(normal+normalMatrix*vec3(-g.x,0.,-g.y)*1.5);}
         #endif
         }`)
      .replace('#include <opaque_fragment>', `
        { // la lumière se concentre autour de la boîte, le reste glisse vers la nuit
         float pool=smoothstep(9.5,2.6,length((vW-vec3(0.,1.,.8))*vec3(1.,.8,1.)));outgoingLight*=mix(vec3(.50,.56,.86),vec3(1.1,1.07,1.02),pool);
         vec3 V=normalize(vViewPosition);float fr=pow(1.-clamp(dot(normal,V),0.,1.),2.4);float side=smoothstep(-.25,.8,dot(normal,uMoonV));
         outgoingLight+=uRim*fr*side*uRimAmt*mix(.25,1.,vAO)*mix(.55,1.35,gS.r)*(1.-gSnow*.35);outgoingLight+=gGlow;
         #ifdef RELIEF
         outgoingLight=mix(outgoingLight*vec3(.40,.43,.80),outgoingLight,gSh);
         #endif
         if(gSnow>.5){ // diffusion sous la surface + paillettes rares
           outgoingLight+=vec3(.055,.05,.16)*vAO; vec3 g3=floor(vObj*uSS*84.);float rr=fract(sin(dot(g3,vec3(12.98,78.23,37.71)))*43758.5);
           float tw2=fract(rr*91.7+dot(V,vec3(3.1,5.7,2.3))*2.+uTime*.05);outgoingLight+=step(.990,rr)*smoothstep(.86,1.,tw2)*vec3(.9,1.,1.25);} }
        #include <opaque_fragment>`);
  };
  return m;
}
export function envTexture(r: THREE.WebGLRenderer) {
  // Reflets « peints » : quelques cartons de couleur suffisent à faire briller le laiton.
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.30,.16,.34),vec3(.05,.07,.24),smoothstep(-.6,.5,p.y));c=mix(c,vec3(.16,.55,.62),smoothstep(.35,.0,abs(p.y-.05))*.7);gl_FragColor=vec4(c,1.);}' })));
  const card = (c: string, i: number, x: number, y: number, z: number, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  card(P.flamme, 9, -6, 4, 6, 4, 3); card('#ff8a4a', 5, 5, 0, 7, 5, 1.6); card('#b8fff4', 7, 5, 5, -6, 4, 4); card('#ffe9c8', 5, 0, 8, 2, 7, 2); card(P.prune, 2, 0, -8, 0, 10, 10);
  const g = new THREE.PMREMGenerator(r); const t = g.fromScene(s, .03).texture; g.dispose(); return t;
}
