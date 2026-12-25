// 天空、海面、岸上的風景、浪花。所有顏色跟著「天亮的程度」uDay（0 破曉 → 1 早晨）走。
import * as T from './three.js';
import { wave, table, GLSL_WAVE, prof, U_TIP, U_CREST, U_TROUGH, NUc, sAt, sm, mix } from './wave.js';

const C = h => new T.Color().setStyle(h, T.LinearSRGBColorSpace); // 著色器直接用螢幕色
// 天亮：[天頂, 中間, 地平線, 太陽, 深水, 淺水, 透光, 太陽仰角]
const DAY = [
  [0, '#3d4f94', '#c987a8', '#ffb27a', '#ffd9a0', '#173a5e', '#3f7f96', '#f7a878', .075],
  [.4, '#4a7cc0', '#f2b9a0', '#ffd08a', '#ffe9b0', '#0f4a70', '#2f9aa6', '#ffd287', .17],
  [.72, '#3f8fd6', '#a9d8ea', '#ffe6b4', '#fff3cf', '#0a5a80', '#2bb0b4', '#b8f0b4', .32],
  [1, '#2f8be0', '#9fd8f2', '#e6f4ee', '#fffbe8', '#0a6590', '#2cbcc0', '#a6f5cf', .55],
].map(r => r.map(v => typeof v === 'string' ? C(v) : v));

export const U = {
  uTab: { value: table }, uXb: { value: 0 }, uTube: { value: 4 }, uSize: { value: 1 }, uTime: { value: 0 }, uDay: { value: 0 },
  uTop: { value: C('#fff') }, uMid: { value: C('#fff') }, uHor: { value: C('#fff') }, uSun: { value: C('#fff') }, uDeep: { value: C('#fff') }, uShal: { value: C('#fff') }, uGlow: { value: C('#fff') },
  uSunDir: { value: new T.Vector3(1, .1, 0) }, uNoise: { value: null }, uShore: { value: 300 }, uX0: { value: 0 }, uPx: { value: 1 },
};
export function setDay(d) {
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] < d) i++;
  const a = DAY[i], b = DAY[i + 1], t = sm(0, 1, (d - a[0]) / (b[0] - a[0]));
  [U.uTop, U.uMid, U.uHor, U.uSun, U.uDeep, U.uShal, U.uGlow].forEach((u, k) => u.value.copy(a[k + 1]).lerp(b[k + 1], t));
  const e = mix(a[8], b[8], t), az = -.36;
  U.uSunDir.value.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)); U.uDay.value = d;
}

// 可無縫拼接的雜訊圖：R 雲霧、G 泡沫網、B 細碎、A 大塊
function noiseTex() {
  const N = 256, d = new Uint8Array(N * N * 4), rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296))(7);
  const lat = {}; const val = (g, x, y) => { const k = lat[g] ||= Float32Array.from({ length: g * g }, rnd); const xi = Math.floor(x), yi = Math.floor(y), f = t => t * t * (3 - 2 * t), fx = f(x - xi), fy = f(y - yi), at = (a, b) => k[(b % g) * g + a % g]; return mix(mix(at(xi, yi), at(xi + 1, yi), fx), mix(at(xi, yi + 1), at(xi + 1, yi + 1), fx), fy); };
  const fbm = (x, y, g, o) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * val(g, x * g, y * g); t += a; a *= .5; g *= 2; } return s / t; };
  const cells = g => { const p = Array.from({ length: g * g }, () => [rnd(), rnd()]); return (x, y) => { x *= g; y *= g; const xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = p[((yi + j + g) % g) * g + (xi + i + g) % g], r = Math.hypot(xi + i + q[0] - x, yi + j + q[1] - y); if (r < a) { b = a; a = r; } else if (r < b) b = r; } return b - a; }; };
  const c1 = cells(9), c2 = cells(21);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w = fbm(u, v, 8, 3) * .06, o = (y * N + x) * 4;
    const e = Math.min(c1((u + w) % 1, (v + w) % 1) * 1.5, c2((u + w) % 1, v) * 1.5 + .12);
    d[o] = 255 * fbm(u, v, 4, 6); d[o + 1] = 255 * (1 - Math.min(1, e * 1.7)); d[o + 2] = 255 * fbm(u, v, 32, 3); d[o + 3] = 255 * val(6, u * 6, v * 6);
  }
  const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
U.uNoise.value = noiseTex();

export const GLSL_SKY = `
uniform vec3 uTop,uMid,uHor,uSun,uDeep,uShal,uGlow,uSunDir; uniform float uDay; uniform highp sampler2D uNoise;
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uMid,smoothstep(0.,.22,y));c=mix(c,uTop,smoothstep(.12,.75,y));
 float s=max(dot(d,uSunDir),0.);c+=uSun*(.34*pow(s,9.)*(1.-.5*uDay)+.4*pow(s,90.));return c;}
`;
const VERT_FAR = `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export function build(scene, low) {
  const mat = (vs, fs, o = {}) => new T.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, ...o });
  // 天空
  const skyM = new T.Mesh(new T.SphereGeometry(1, 48, 32), mat(VERT_FAR, GLSL_SKY + `varying vec3 vD;uniform float uTime;
void main(){vec3 d=normalize(vD);vec3 c=sky(d);float s=dot(d,uSunDir);
 vec2 q=d.xz/(d.y+.16);float n=texture2D(uNoise,q*.045+vec2(uTime*.0006,0.)).r*.65+texture2D(uNoise,q*vec2(.12,.2)+.3).r*.35;
 float cl=smoothstep(.5,.72,n)*smoothstep(.015,.14,d.y);
 float n2=texture2D(uNoise,q*.045+vec2(uTime*.0006,0.)+uSunDir.xz*.012).r;
 vec3 cc=mix(mix(uMid,uTop,.35),mix(uSun,vec3(1.),.35),clamp(.55+(n-n2)*3.+.35*max(s,0.),0.,1.));c=mix(c,cc,cl*.8);
 float st=smoothstep(.55,.62,texture2D(uNoise,vec2(atan(d.z,d.x)*.35,d.y*5.)).r)*smoothstep(.02,.05,d.y)*smoothstep(.17,.07,d.y);c=mix(c,mix(uMid,uSun,.55),st*.5);
 c=mix(c,vec3(1.,.985,.93),smoothstep(.9990,.9994,s));
 gl_FragColor=vec4(c,1.);}`, { side: T.BackSide, depthWrite: false }));
  skyM.renderOrder = -10; skyM.frustumCulled = false; scene.add(skyM);

  // 海：x 方向在浪手附近較密
  const xs = []; let x = -60; while (x < 900) { xs.push(x); const a = x < -14 ? -14 - x : x > 22 ? x - 22 : 0; x += (low ? .55 : .36) + a * .05; }
  const us = []; for (let u = 0; u < NUc; u += (low && (u < U_CREST - 8 || u > U_TROUGH + 6)) ? 2 : 1) us.push(u); if (us[us.length - 1] !== NUc - 1) us.push(NUc - 1);
  const pos = new Float32Array(xs.length * us.length * 3), idx = [], m = us.length;
  xs.forEach((X, i) => us.forEach((u, j) => { const o = (i * m + j) * 3; pos[o] = X; pos[o + 1] = u; if (i && j) { const a = (i - 1) * m + j - 1, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); } }));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx);
  const sea = new T.Mesh(g, mat(GLSL_WAVE + `
uniform highp sampler2D uNoise;uniform float uX0;varying vec3 vP,vN,vX;varying vec4 vI;
vec3 P(float x,float u){vec3 p=prof(x,u);float s=sAt(x);vec3 r=vec3(x,p.y,p.x);
 float back=smoothstep(-9.,-34.,p.x);r.y+=back*(.75*sin((p.x+uTime*3.)*.16+x*.012)+.35*sin((p.x+uTime*2.4)*.31-x*.05));
 float ft=smoothstep(12.,40.,p.x);r.y+=ft*.12*sin(p.x*.35-uTime*1.3+x*.06);
 return r;}
void main(){float x=uX0+position.x,u=position.y;vec3 p=P(x,u);float h=.12+.01*max(position.x,0.);
 vec3 du=P(x,min(u+.6,${NUc - 1}.))-P(x,max(u-.6,0.)),dx=P(x+h,u)-P(x-h,u);vec3 n=normalize(cross(du,dx));
 float s=sAt(x),a=prof(x,u).z;
 float f=smoothstep(1.02,1.25,s)*smoothstep(${U_CREST - 9}.,${U_CREST + 2}.,u)*smoothstep(${U_TROUGH + 8}.,${U_TROUGH - 6}.,u);
 float q=textureLod(uNoise,vec2(x*.045,a*.05+uTime*.35),2.).r+.5*textureLod(uNoise,vec2(x*.13+uTime*.1,a*.12+uTime*.5),1.).b;
 p+=n*f*(q-.55)*1.7*uSize;
 vP=p;vN=n;vX=du;vI=vec4(s,a,u,f*(q-.4));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    GLSL_SKY + `uniform float uTime,uShore,uXb,uTube,uSize;varying vec3 vP,vN,vX;varying vec4 vI;
void main(){vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;vec3 n=normalize(vN),t=normalize(vX),b=normalize(cross(n,t));
 float s=vI.x,a=vI.y,u=vI.z;bool face=u>${U_TIP - 3}.;
 vec2 w=vec2(vP.x,a+uTime*5.5); // 水沿著浪面往上流
 float far=1./(1.+dist*.02);
 vec2 g1=texture2D(uNoise,w*vec2(.05,.035)).ra,g2=texture2D(uNoise,w*vec2(.05,.035)+vec2(.006,0.)).ra,g3=texture2D(uNoise,w*vec2(.05,.035)+vec2(0.,.006)).ra;
 float r1=texture2D(uNoise,w*vec2(.19,.13)+uTime*.012).r,r2=texture2D(uNoise,w*vec2(.19,.13)+uTime*.012+vec2(.012,0.)).r,r3=texture2D(uNoise,w*vec2(.19,.13)+uTime*.012+vec2(0.,.012)).r;
 vec2 bump=(vec2(g1.x-g2.x,g1.x-g3.x)*2.4+vec2(r1-r2,r1-r3)*1.3)*mix(.35,1.,far);
 n=normalize(n+b*bump.x+t*bump.y);
 float nv=max(dot(n,V),0.);float fr=.025+.975*pow(1.-nv,5.);fr*=1.-.85*smoothstep(4.,0.,abs(u-30.))*step(s,.7);
 vec3 R=reflect(-V,n);R.y=abs(R.y)*.9+.03;vec3 ref=sky(normalize(R));
 float hy=clamp(vP.y/(4.*uSize),0.,1.1);
 float thin=smoothstep(.25,1.,hy)*(u>${U_CREST - 6}.?1.:.35);
 float back=pow(max(dot(-V,normalize(vec3(uSunDir.x,.12,uSunDir.z))),0.),2.)*.75+.25;
 vec3 body=mix(uDeep,uShal,smoothstep(0.,.8,hy)*.8+.12+.1*(g1.y-.5));
 body=mix(body,uGlow,thin*back*(face?.62:.35)*(.75+.5*(g1.x-.5)));
 float tube=smoothstep(.72,.95,s)*(face?1.:0.)*step(u,${U_TROUGH}.);
 body*=1.-.34*tube*(1.-hy*.7);body+=uGlow*tube*.2*smoothstep(.55,1.,hy)*back;
 vec3 c=mix(body,ref,fr*(1.-.55*tube));
 vec3 H=normalize(V+uSunDir);float sp=pow(max(dot(n,H),0.),mix(90.,260.,far));c+=uSun*sp*(.9+1.4*uDay)*(1.-tube);
 float gl=smoothstep(.62,.8,texture2D(uNoise,vP.xz*.21+uTime*.03).b)*pow(max(dot(normalize(vec3(R.x,R.y*.4,R.z)),uSunDir),0.),24.);c+=uSun*gl*.9;
 // 泡沫
 float lace=texture2D(uNoise,w*vec2(.13,.062)+(g1-.5)*.12).g,lace2=texture2D(uNoise,w*vec2(.31,.17)+.4+(g1-.5)*.2).g,cl=texture2D(uNoise,w*vec2(.02,.014)).r;
 float d=vP.x-uXb;
 float amt=0.;
 amt=max(amt,smoothstep(1.,1.22,s)*smoothstep(${U_CREST - 14}.,${U_CREST}.,u)*(1.-smoothstep(${U_TROUGH}.,${U_TROUGH + 13}.,u)*.75)*(1.-.35*smoothstep(1.6,2.,s)));
 amt=max(amt,smoothstep(.55,.95,s)*smoothstep(${U_CREST + 13}.,${U_TIP}.,u)*smoothstep(${U_TIP + 9}.,${U_TIP}.,u));
 amt=max(amt,.62*smoothstep(.44,.6,s)*smoothstep(${U_CREST - 3}.,${U_CREST + 4}.,u)*smoothstep(${U_TIP + 14}.,${U_TIP}.,u));
 amt=max(amt,(.27+.45*smoothstep(.42,.68,cl))*smoothstep(.1,.5,s)*smoothstep(${U_TIP - 4}.,${U_TIP + 8}.,u)*smoothstep(${U_TROUGH + 14}.,${U_TROUGH - 14}.,u));
 amt=max(amt,.95*smoothstep(1.6,-1.,d)*smoothstep(3.4*uSize,5.4*uSize,vP.z)*smoothstep(12.,6.,vP.z)*step(vP.y,1.3));
 amt=max(amt,.55*smoothstep(4.,-25.,d)*smoothstep(-34.,-4.,vP.z)*step(u,${U_CREST}.)*(.5+cl));
 amt=max(amt,.5*smoothstep(-4.,-30.,d)*smoothstep(34.,10.,vP.z)*step(${U_TROUGH}.,u));
 float sd=uShore-vP.z;amt=max(amt,.75*smoothstep(26.,3.,sd+6.*cl));
 float pat=max(lace*lace,lace2*lace2*.85)*.7+(r1-.5)*.5+cl*.36;float fo=smoothstep(1.-amt,1.3-amt*.9,pat);fo=mix(fo,1.,smoothstep(.72,1.,amt)*.85);
 fo*=mix(1.,.75,smoothstep(40.,200.,dist));
 float li=.62+.38*clamp(dot(n,normalize(uSunDir+vec3(0.,.7,.4)))+.25,0.,1.);
 vec3 fc=mix(mix(uMid,uTop,.45)*.93,mix(uSun,vec3(1.),.62),clamp(li*1.15-.35+vI.w*.7+.18*(r1-.5),0.,1.));fc=mix(fc,mix(uShal,uGlow,.3+.4*hy)*1.05,.5*tube);
 c=mix(c,fc,fo*mix(.7,.97,smoothstep(.45,.9,amt)));
 c=mix(c,mix(uShal,vec3(.85,.9,.8),.3),smoothstep(40.,2.,sd)*(1.-fo)*.55);
 c=mix(c,sky(normalize(vec3(-V.x,.015,-V.z))),1.-exp(-pow(dist*.0021,1.6)));
 if(sd<-3.)discard;
 gl_FragColor=vec4(c,1.);}`, { side: T.DoubleSide }));
  sea.frustumCulled = false; sea.renderOrder = -3; /* 先畫海並做記號，生物才能只畫在海水裡 */ sea.material.stencilWrite = true; sea.material.stencilRef = 1; sea.material.stencilZPass = T.ReplaceStencilOp; scene.add(sea);

  // 岸：跟著 uShore 靠近
  const land = new T.Group(); scene.add(land);
  const LIT = `uniform float uFogK;vec3 haze(vec3 c,vec3 p){vec3 V=p-cameraPosition;float d=length(V);return mix(c,sky(normalize(vec3(V.x,max(V.y,.0)+4.,V.z))),1.-exp(-pow(d*uFogK,1.3)));}`;
  const own = o => ({ ...U, ...o });
  const flat = new T.ShaderMaterial({ uniforms: own({ uFogK: { value: .0011 } }), vertexColors: true, side: T.DoubleSide,
    vertexShader: `attribute float lamp;varying vec3 vC,vP,vN;varying float vL;void main(){vC=color;vL=lamp;vec4 p=vec4(position,1.);vN=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;vN=mat3(instanceMatrix)*normal;
#ifdef USE_INSTANCING_COLOR
vC*=instanceColor;
#endif
#endif
p=modelMatrix*p;vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: GLSL_SKY + LIT + `varying vec3 vC,vP,vN;varying float vL;void main(){vec3 n=normalize(vN);float l=clamp(dot(n,normalize(uSunDir+vec3(-.6,.5,-.5)))*.5+.5,0.,1.);
 vec3 c=vC*mix(mix(uTop,uMid,.6)*.85,mix(uSun,vec3(1.),.4)*1.08,l);c=haze(c,vP);float on=vL*(1.-smoothstep(.35,.75,uDay));c=mix(c,vec3(1.,.84,.5),on);gl_FragColor=vec4(c,1.);}` });
  const addLamp = g => { if (!g.attributes.lamp) g.setAttribute('lamp', new T.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; };
  const R = (s => () => (s = Math.imul(s ^ s >>> 13, 1597334677) + 0x6d2b79f5 | 0, (s >>> 0) / 4294967296))(11);
  // 沙灘
  { const g = new T.PlaneGeometry(4200, 90, 200, 8); g.rotateX(-Math.PI / 2); g.translate(1100, 0, 44); const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, -.35 + sm(-2, 34, z) * 2.6 + .25 * Math.sin(p.getX(i) * .05 + z)); const k = sm(2, 13, z); c.push(mix(.62, .93, k), mix(.55, .85, k), mix(.47, .7, k)); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); land.add(new T.Mesh(addLamp(g), flat)); }
  // 三層山
  const ridge = (z, h, col, seed, f) => { const g = new T.PlaneGeometry(9000, 1, 700, 6), p = g.attributes.position, c = [], k = C(col); for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1500, v = p.getY(i) + .5, n = Math.abs(Math.sin(x * f + seed)) * .5 + .3 * Math.abs(Math.sin(x * f * 2.7 + seed * 3)) + .16 * Math.sin(x * f * 6.1 + seed) + .07 * Math.sin(x * f * 17) + .04 * Math.sin(x * f * 41); p.setXYZ(i, x, v * h * (.42 + n * .6), z - (1 - v) * h * 1.3 + 30 * Math.sin(x * .011 + v * 5)); const q = .8 + .3 * v; c.push(k.r * q, k.g * q, k.b * q); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); land.add(new T.Mesh(addLamp(g), flat)); };
  ridge(1500, 620, '#6d8a8c', 1, .0011); ridge(820, 330, '#4f7f68', 4, .0019); ridge(400, 105, '#3f7a50', 2.4, .0042);
  // 房子
  const parts = (list) => { const P = [], N = [], K = [], L = []; for (const [geo, col, m, lamp = 0] of list) { const g = geo.toNonIndexed(); g.applyMatrix4(m); const k = col && C(col), own = g.attributes.color; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { k ? K.push(k.r, k.g, k.b) : K.push(own.getX(i), own.getY(i), own.getZ(i)); L.push(lamp); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('lamp', new T.Float32BufferAttribute(L, 1)); return g; };
  const M = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)), new T.Vector3(sx, sy, sz));
  const box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 10), cone = new T.ConeGeometry(1, 1, 12);
  const houseGeo = fl => { const l = [[box, '#ffffff', M(0, fl * 1.6, 0, 9, fl * 3.2, 9)], [box, '#8a9aa6', M(1.5, fl * 3.2 + .9, 1, 3.4, 1.8, 3)], [cyl, '#c9d3d8', M(-2.5, fl * 3.2 + 1.1, 0, .9, 1.7, .9)]]; for (let f = 0; f < fl; f++) for (let i = -1; i < 2; i++) l.push([box, f ? '#4d6478' : '#d86a4a', M(i * 2.8, f * 3.2 + 1.8, -4.55, 1.7, f ? 1.5 : 2.4, .2), (f * 3 + i * 5 + fl) % 4 ? .95 : 0]), l.push([box, '#e8e0d2', M(i * 2.8, f * 3.2 + .8, -4.9, 2.1, .25, .9)]); return parts(l); };
  const cols = ['#f3e6d0', '#e9c7a8', '#d9e2dc', '#f0b9a0', '#c8dbe2', '#f6dc9c'].map(C), q = new T.Matrix4();
  [2, 3, 5].forEach((fl, k) => { const n = 90, im = new T.InstancedMesh(houseGeo(fl), flat, n); for (let i = 0; i < n; i++) { const x = -300 + i * 38 + R() * 22 + k * 9; q.compose(new T.Vector3(x, 1.6, 78 + k * 14 + R() * 16), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (R() - .5) * .3), new T.Vector3(1 + R() * .5, 1, 1)); im.setMatrixAt(i, q); im.setColorAt(i, cols[Math.floor(R() * 6)]); } im.frustumCulled = false; land.add(im); });
  // 椰子樹
  { const l = []; for (let i = 0; i < 7; i++) l.push([cyl, '#8f7355', M(Math.sin(i * .28) * 1.1, i * 1.15 + .5, 0, .19 - i * .012, 1.25, .19 - i * .012, 0, -.14 * Math.cos(i * .3))]); const leaf = new T.BufferGeometry(), lp = [], ls = []; for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, y = t => .9 * Math.sin(t * 2.2) - t * t * 1.9, w = t => .42 * Math.sin(Math.PI * Math.min(1, t * .9 + .1)); const A = [a * 3.6, y(a), -w(a)], B = [a * 3.6, y(a), w(a)], CC = [b * 3.6, y(b), -w(b)], D = [b * 3.6, y(b), w(b)]; lp.push(...A, ...B, ...CC, ...B, ...D, ...CC); } leaf.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); leaf.computeVertexNormals(); leaf.toNonIndexed = () => leaf.clone(); for (let i = 0; i < 9; i++) l.push([leaf, i % 2 ? '#3f8a4c' : '#5da552', M(1.05, 8.2, 0, 1, 1, 1, i * .698)]); const n = 170, im = new T.InstancedMesh(parts(l), flat, n); for (let i = 0; i < n; i++) { q.compose(new T.Vector3(-300 + i * 20 + R() * 16, 1.2, 38 + R() * 26), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), R() * 6.3), new T.Vector3().setScalar(.8 + R() * .5)); im.setMatrixAt(i, q); } im.frustumCulled = false; land.add(im); }
  // 沙灘傘、立著的板子
  { const n = 70, ug = parts([[cyl, '#ffffff', M(0, 1.1, 0, .05, 2.2, .05)], [cone, '#ffffff', M(0, 2.3, 0, 1.6, .7, 1.6)]]), im = new T.InstancedMesh(ug, flat, n), bg = parts([[new T.SphereGeometry(1, 12, 8), '#ffffff', M(0, 1.1, 0, .28, 1.25, .06)]]), bm = new T.InstancedMesh(bg, flat, n), pc = ['#ff6f4f', '#ffd24d', '#2fa7b5', '#f7f2e4', '#f08fa6'].map(C); for (let i = 0; i < n; i++) { const x = -200 + i * 40 + R() * 30; im.setMatrixAt(i, M(x, .9, 20 + R() * 12)); im.setColorAt(i, pc[i % 5]); bm.setMatrixAt(i, M(x + 3 + R() * 3, .9, 19 + R() * 8, 1, 1, 1, R() * 3, .15)); bm.setColorAt(i, pc[(i + 2) % 5]); } im.frustumCulled = bm.frustumCulled = false; land.add(im, bm); }
  // 終點：海邊早餐店
  const shop = new T.Group(); { const l = [[box, '#fff1d6', M(0, 2, 0, 12, 4, 7)], [box, '#e4553d', M(0, 4.3, -.6, 13, .7, 8.4)], [box, '#5b3a2a', M(0, 1.6, -3.55, 9.6, 2.4, .2), .9], [box, '#c98b52', M(0, .9, -4.1, 10, 1, 1)], [box, '#ffd24d', M(0, 6, -3, 9.4, 2.2, .4)]]; for (let i = 0; i < 9; i++) l.push([box, i % 2 ? '#fff6e6' : '#e4553d', M(-5.2 + i * 1.3, 3.6, -4.7, 1.3, .14, 2.4, 0, 0)]); for (let i = 0; i < 3; i++) { l.push([cyl, '#d9493a', M(-4 + i * 4, .8, -8, 1, .14, 1)], [cyl, '#8a8f94', M(-4 + i * 4, .4, -8, .1, .8, .1)]); for (let k = 0; k < 4; k++) l.push([cyl, '#3e9ec0', M(-4 + i * 4 + 1.6 * Math.cos(k * 1.57), .35, -8 + 1.6 * Math.sin(k * 1.57), .35, .7, .35)]); } shop.add(new T.Mesh(parts(l), flat)); shop.position.y = 1.6; land.add(shop); }
  { const c = document.createElement('canvas'); c.width = 512; c.height = 120; const t = new T.CanvasTexture(c), draw = () => { const g = c.getContext('2d'); g.fillStyle = '#ffd24d'; g.fillRect(0, 0, 512, 120); g.fillStyle = '#c23324'; g.font = '96px "WDXL Lubrifont TC","Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('浪人早餐店', 256, 64); t.needsUpdate = true; }; draw(); document.fonts?.load('96px "WDXL Lubrifont TC"', '浪人早餐店').then(draw).catch(() => { }); t.colorSpace = T.SRGBColorSpace; const s = new T.Mesh(new T.PlaneGeometry(9.2, 2.1), new T.MeshBasicMaterial({ map: t })); s.rotation.y = Math.PI; s.position.set(0, 6, -3.25); shop.add(s); }
  // 龜山島：頭在左、龜背、龜尾沙嘴
  const isle = (() => { const g = new T.PlaneGeometry(1, 1, 160, 10), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) + .5; const h = 62 * Math.exp(-(((u - .13) / .055) ** 2)) + 150 * Math.exp(-(((u - .43) / .13) ** 2)) + 96 * Math.exp(-(((u - .6) / .1) ** 2)) + 20 * Math.exp(-(((u - .24) / .09) ** 2)) + 7 * sm(.97, .8, u) * sm(.02, .1, u) + 5 * Math.sin(u * 60) * sm(.25, .4, u) * sm(.8, .6, u); p.setXYZ(i, 0, Math.max(0, h) * v - 1, (u - .5) * 760); const k = .72 + .5 * v + .1 * Math.sin(u * 23 + v * 4); c.push(.36 * k, .47 * k, .44 * k); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new T.Mesh(addLamp(g), new T.ShaderMaterial({ ...{ uniforms: own({ uFogK: { value: .00042 } }), vertexColors: true, side: T.DoubleSide, vertexShader: flat.vertexShader, fragmentShader: flat.fragmentShader } })); m.frustumCulled = false; scene.add(m); return m; })();
  // 飛行傘
  const paras = [0, 1, 2].map(i => { const l = []; for (let k = -5; k <= 5; k++) l.push([box, k % 2 ? '#ffffff' : ['#ff6f4f', '#ffd24d', '#f08fa6'][i], M(0, 6 - k * k * .07, k * .95, 2.2, .2, 1)]); l.push([box, '#2b2f45', M(0, -.4, 0, .6, 1.5, .5)]); for (const k of [-4, 4]) l.push([box, '#e8e8ee', M(0, 2.5, k * .45, .05, 6, .05)]); const m = new T.Mesh(parts(l), flat); land.add(m); return m; });
  // 海鷗
  const gulls = [...Array(7)].map((_, i) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.16, .3, 0, 0, 0, 0, .16, 0, 0, -.1, .1, 0, 0, -.1, 0, -1.2, 0, 0, .1, .1, 0, 0, -.1, 0, 1.2], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Array(9).fill([0, 1, 0]).flat(), 3)); g.setAttribute('color', new T.Float32BufferAttribute(Array(27).fill(1), 3)); const m = new T.Mesh(addLamp(g), flat); m.frustumCulled = false; scene.add(m); return m; });

  // 浪花粒子
  const N = low ? 900 : 1800, pp = new Float32Array(N * 3), pa = new Float32Array(N * 2), vel = new Float32Array(N * 3), life = new Float32Array(N), dur = new Float32Array(N).fill(1), siz = new Float32Array(N), al = new Float32Array(N); let head = 0;
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('a', new T.BufferAttribute(pa, 2));
  const pts = new T.Points(pg, mat(`attribute vec2 a;uniform float uPx;varying float vA;varying vec3 vP;void main(){vA=a.y;vP=position;vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(a.x*uPx/max(.6,-p.z),0.,uPx*.22);if(a.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    GLSL_SKY + `varying float vA;varying vec3 vP;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float n=texture2D(uNoise,gl_PointCoord*.22+vP.xy*.01).r;float a=smoothstep(1.,.25,r+(n-.5)*1.1)*vA;if(a<.01)discard;float s=max(dot(normalize(vP-cameraPosition),uSunDir),0.);vec3 c=mix(mix(vec3(1.),uMid,.22),uSun,.2+.45*pow(s,4.));gl_FragColor=vec4(c,a);}`, { transparent: true, depthWrite: false }));
  pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const spray = (x, y, z, vx, vy, vz, size, dr, a = .8) => { const i = head; head = (head + 1) % N; pp.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = dur[i] = dr; siz[i] = size; al[i] = a; };
  const A = [0, 0, 0], rr = (a, b) => a + Math.random() * (b - a); let acc = 0;
  function update(dt, cx, shoreX) {
    U.uXb.value = wave.xb; U.uTube.value = wave.tube; U.uSize.value = wave.size; U.uTime.value = wave.t; U.uX0.value = cx; land.position.z = U.uShore.value; shop.position.set(shoreX, 1.5, 26);
    isle.position.set(cx * .93 + 1500, 0, -520); isle.rotation.y = -.25;
    paras.forEach((p, i) => { const t = wave.t * .05 + i * 2; p.position.set(cx + 190 + i * 120 + 40 * Math.sin(t), 75 + i * 26 + 9 * Math.sin(t * 1.7), 70 + i * 40 + 40 * Math.cos(t)); p.rotation.y = Math.sin(t) * .8; });
    gulls.forEach((m, i) => { const t = wave.t * .22 + i * .9; m.position.set(cx + 42 + i * 9 + 16 * Math.sin(t), 9 + i * 1.3 + 2 * Math.sin(t * 2.1), 5 + 17 * Math.cos(t * .8 + i)); m.rotation.y = t + 1.5; const p = m.geometry.attributes.position, f = Math.sin(wave.t * (6 + i * .4)) * .45; p.setY(5, f); p.setY(8, f); p.needsUpdate = true; });
    // 浪唇落水、浪峰吹起的水霧
    acc += dt * (low ? 60 : 130) * wave.size; while (acc > 1) { acc--;
      const k = Math.random(), h = wave.size;
      if (k < .5) { const x = wave.xb + rr(-wave.tube - 7, 1); prof(x, U_TIP, A); spray(x, Math.max(.1, A[1]), A[0] + rr(-.3, .5), rr(-1, 3), rr(1.5, 5.5) * h, rr(.5, 4.5), rr(.5, 1.6) * h, rr(.5, 1.1), rr(.3, .7)); }
      else if (k < .82) { const x = wave.xb + rr(-3, 14); prof(x, U_CREST + rr(0, 8), A); spray(x, A[1] + .1, A[0], rr(-3, 0), rr(.8, 3), rr(-6, -2), rr(.25, .8), rr(.5, 1.2), rr(.15, .45)); }
      else { const x = wave.xb - wave.tube - rr(4, 26); prof(x, U_CREST + rr(0, 60), A); spray(x, A[1] + .3, A[0], rr(-1, 2), rr(1, 4) * h, rr(0, 3), rr(.8, 2.2) * h, rr(.5, 1), rr(.2, .5)); }
    }
    for (let i = 0; i < N; i++) { if (life[i] <= 0) { pa[i * 2 + 1] = 0; continue; } life[i] -= dt; vel[i * 3 + 1] -= 8 * dt; for (let c = 0; c < 3; c++) { vel[i * 3 + c] *= 1 - dt * .8; pp[i * 3 + c] += vel[i * 3 + c] * dt; } const f = Math.max(0, life[i] / dur[i]); pa[i * 2] = siz[i] * (1.5 - .7 * f); pa[i * 2 + 1] = al[i] * Math.min(1, f * 2.2); }
    pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = true;
  }
  return { update, spray, flat, parts, M, geo: { box, cyl, cone }, land, shop };
}
