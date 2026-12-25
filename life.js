// 海洋生物。牆裡的（海龜、魟魚、海膽、魚群、海豚）畫在水面「裡面」：只畫在看得到海水的像素上，並染上水色。
// 旁邊陪游的鯨魚和海豚是一般物件，會躍出水面。
import * as T from './three.js';
import { U, GLSL_SKY } from './world.js';
import { wave, prof, U_TIP, U_TROUGH, NUc, sm, mix } from './wave.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rr = (a, b) => a + Math.random() * (b - a);
const C = h => new T.Color().setStyle(h, T.LinearSRGBColorSpace);
// 身體往 +X 游、背朝 +Y。mode 0 上下擺尾（鯨豚）1 拍翅（魟、龜）2 左右擺尾（魚）3 不動
const VERT = `attribute float lamp;uniform float uTime,uAmp,uFreq,uPh,uLen;uniform int uMode;varying vec3 vC,vP,vN,vL;
void main(){vC=color;vec3 p=position;float t=uTime*uFreq+uPh,b=smoothstep(.45,-1.,p.x/uLen);
 if(uMode==0){p.y+=uAmp*uLen*b*sin(t-p.x/uLen*1.8);}
 else if(uMode==1){float a=max(abs(p.z)-lamp,0.);p.y+=uAmp*a*sin(t-a*.7-p.x*.5);p.x-=uAmp*.35*a*cos(t);}
 else if(uMode==2){p.z+=.05*sin(t*2.-p.x*9.+floor(position.y*7.)*2.);p.y+=.08*sin(t*.4+p.x*2.);}
 vL=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = GLSL_SKY + `uniform float uTime,uIn,uFade;varying vec3 vC,vP,vN,vL;void main(){vec3 n=normalize(vN);float l=clamp(dot(n,normalize(uSunDir+vec3(-.5,.7,.1)))*.5+.5,0.,1.);
 vec3 c=vC*mix(mix(uTop,uMid,.6)*.8,mix(uSun,vec3(1.),.5)*1.1,l);float d=length(vP-cameraPosition);
 float ca=texture2D(uNoise,vP.xy*.22+vP.z*.13+uTime*.05).g;
 vec3 w=vC*(.62+.5*l)+uGlow*ca*ca*.4;w=mix(w,mix(uDeep,uShal,.75),.3+.45*smoothstep(4.,24.,d));
 c=mix(mix(c,sky(normalize(vec3(vP.x-cameraPosition.x,2.,vP.z-cameraPosition.z))),1.-exp(-pow(d*.0021,1.6))),w,uIn);
 gl_FragColor=vec4(c,uFade);}`;

export function makeLife(scene, world) {
  const { parts, M } = world, sph = new T.SphereGeometry(1, 22, 14), cone = new T.ConeGeometry(1, 1, 5);
  // 依位置上色的幾何
  const paint = (g, f) => { const p = g.attributes.position, n = g.attributes.normal, a = []; for (let i = 0; i < p.count; i++) { const c = f(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); a.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); return g; };
  const shape = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; };
  const body = (pts, L, f) => { const c = new T.SplineCurve(pts.map(p => new T.Vector2(p[1], p[0]))).getPoints(34).map(v => new T.Vector2(Math.max(0, v.x), v.y * L)); const g = new T.LatheGeometry(c, 24); g.rotateZ(-Math.PI / 2); return shape(g, f || ((x, y, z) => [x, y, z])); };
  const fin = (len, w, sweep, th = .06) => shape(new T.SphereGeometry(1, 16, 10), (x, y, z) => { const t = (z + 1) / 2; return [x * w * (1 - t * .72) - sweep * t * t, y * th * (1 - t * .6), t * len]; }); // 從根部往 +Z 長
  const at = (x, y, z, rx = 0, ry = 0, rz = 0, sz = 1) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, sz));
  const mirror = (g, m, col) => [[g, col, m], [shape(g.clone(), (x, y, z) => [x, y, z]).applyMatrix4(new T.Matrix4().makeScale(1, 1, -1)), col, new T.Matrix4().makeScale(1, 1, -1).multiply(m).multiply(new T.Matrix4().makeScale(1, 1, -1))]].map(([a, c, b], i) => { if (i) { const id = a.index.array; for (let k = 0; k < id.length; k += 3) { const t = id[k]; id[k] = id[k + 1]; id[k + 1] = t; } a.computeVertexNormals(); } return [a, c, b]; });
  const hold = (g, r) => { g.attributes.lamp.array.fill(r); return g; }; // lamp 欄位借來放「翅膀從哪裡開始擺」

  const G = {};
  { // 海豚：灰背白肚
    const g = body([[-1.25, .05], [-.9, .13], [-.35, .29], [.15, .34], [.62, .27], [.9, .19], [1.0, .1], [1.2, .075], [1.29, .01]], 1, (x, y, z) => [x, y * 1.02 - .07 * x * x, z * .88]);
    const top = C('#4c7590'), mid = C('#87a9ba'), bot = C('#f2f1ea'); paint(g, (x, y, z, a, b) => top.clone().lerp(mid, sm(.35, -.1, b)).lerp(bot, sm(-.2, -.55, b)));
    G.dolphin = parts([[fin(.42, .2, .28), '#456c86', at(-.05, .24, 0, -Math.PI / 2, 0, 0)], ...mirror(fin(.46, .13, .25), at(.42, -.17, .2, .75), '#4c7590'), ...mirror(fin(.46, .17, .24, .04), at(-1.22, -.12, 0), '#456c86'), [g, null, M(0, 0, 0)], [sph, '#17242e', M(.86, .0, .165, .025, .025, .015)], [sph, '#17242e', M(.86, .0, -.165, .025, .025, .015)]]);
  }
  { // 大翅鯨：長胸鰭、喉部有溝、尾鰭帶白
    const g = body([[-6.4, .12], [-5, .5], [-3, 1.15], [-.5, 1.75], [2, 1.85], [4, 1.5], [5.4, .95], [6.3, .45], [6.6, .02]], 1, (x, y, z) => [x, y * (y < 0 && x > 0 ? 1.08 : .95) - .012 * x * x, z * .95]);
    const top = C('#2f4a63'), mid = C('#466985'), bot = C('#eef0ec'), gr = C('#a9bcc4'); paint(g, (x, y, z, a, b) => { const k = top.clone().lerp(mid, sm(.6, -.1, b)); const belly = sm(-.15, -.4, b) * sm(-3.5, -1, x); return k.lerp(Math.sin(Math.atan2(z, -y) * 26) > .25 && x > .5 ? gr : bot, belly); });
    const kn = []; for (let i = 0; i < 9; i++) kn.push([sph, '#3a5871', M(4.3 + (i % 3) * .55, 1.12 - (i % 3) * .3, (Math.floor(i / 3) - 1) * .42, .11, .08, .11)]);
    G.whale = parts([...mirror(fin(4.4, .62, 1.5, .14), at(2.2, -.75, 1.2, .35), '#dfe7e8'), ...mirror(fin(2.6, .85, 1.1, .1), at(-6.2, -.45, 0), '#2f4a63'), ...mirror(fin(1.1, .4, .5, .11), at(-6.35, -.47, .8), '#e8ecea'), [fin(.75, .6, .9, .14), '#2f4a63', at(-2.2, 1.0, 0, -Math.PI / 2)], [g, null, M(0, 0, 0)], ...kn, [sph, '#10181f', M(4.1, -.25, 1.35, .11, .11, .06)], [sph, '#10181f', M(4.1, -.25, -1.35, .11, .11, .06)]]);
  }
  { // 海龜
    const sh = shape(new T.SphereGeometry(1, 28, 14), (x, y, z) => [x * .62 - .05 * z * z, y > 0 ? y * .25 : y * .1, z * .5 * (1 - .16 * (x < 0 ? -x : 0))]), dark = C('#5b4a22'), l = [];
    paint(sh, (x, y) => y > 0 ? dark : C('#efe0a8')); const pl = (x, z, s) => l.push([sph, '#a8842f', M(x, .235 * Math.sqrt(Math.max(.05, 1 - (x / .62) ** 2 - (z / .5) ** 2)) - .005, z, .115 * s, .03, .1 * s, 0, -x * .4)]);
    [-.4, -.14, .13, .4].forEach((x, i) => pl(x, 0, [.8, 1.12, 1.15, .85][i])); for (const s of [-1, 1]) [-.27, 0, .27].forEach(x => pl(x, s * .235, 1.02));
    G.turtle = hold(parts([...mirror(fin(.78, .17, .42, .05), at(.36, 0, .3, 0, .1), '#5f8a4a'), ...mirror(fin(.36, .12, .25, .04), at(-.42, -.02, .24, 0, -.3), '#5f8a4a'), [sph, '#6f9a55', M(.68, .03, 0, .19, .11, .12)], [sph, '#12201a', M(.77, .07, .085, .025, .025, .02)], [sph, '#12201a', M(.77, .07, -.085, .025, .025, .02)], [sh, null, M(0, 0, 0)], ...l]), .42);
  }
  { // 魟魚：深藍背、白點、長尾
    const w = shape(new T.SphereGeometry(1, 40, 14), (x, y, z) => { const a = Math.abs(z); return [x * .62 * Math.pow(1 - a * .92, .8) - .36 * a * a + .08, y * .15 * (1 - a * .85), z * 1.25]; });
    const a = C('#27477f'), b = C('#eef2f2'); paint(w, (x, y) => y > -.005 ? a : b); const sp = []; for (let i = 0; i < 26; i++) { const z = ((i * .7549) % 1 - .5) * 1.7, x = ((i * .5698) % 1 - .5) * .75 * (1 - Math.abs(z) * .75) - .2 * z * z; sp.push([sph, '#e9f4f5', M(x + .04, .14 * (1 - Math.abs(z) * .68) * Math.sqrt(Math.max(.1, 1 - (x * 1.9) ** 2)), z, .042, .012, .042)]); }
    G.ray = hold(parts([[shape(new T.CylinderGeometry(.006, .035, 1.9, 6), (x, y, z) => [x, y, z]), '#1f3764', M(-1.35, 0, 0, 1, 1, 1, 0, Math.PI / 2)], [sph, '#27477f', M(.6, .01, .16, .16, .045, .05)], [sph, '#27477f', M(.6, .01, -.16, .16, .045, .05)], [w, null, M(0, 0, 0)], ...sp]), .12);
  }
  { // 海膽：深紫、一身刺
    const l = [], q = new T.Quaternion(), n = 90; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, t = i * 2.39996, r = Math.sqrt(1 - y * y), d = V(r * Math.cos(t), y, r * Math.sin(t)); q.setFromUnitVectors(V(0, 1, 0), d); const L = .3 + .13 * ((i * 7) % 5) / 4; l.push([cone, i % 3 ? '#5a2f86' : '#8a4fb8', new T.Matrix4().compose(d.clone().multiplyScalar(.22 + L / 2), q, V(.024, L, .024))]); }
    G.urchin = parts([...l, [sph, '#3a1d5c', M(0, 0, 0, .27, .25, .27)], [sph, '#ffffff', M(.13, .1, .2, .06, .06, .04)], [sph, '#ffffff', M(-.08, .1, .23, .06, .06, .04)], [sph, '#15101f', M(.14, .1, .235, .03, .035, .02)], [sph, '#15101f', M(-.075, .1, .265, .03, .035, .02)]]);
  }
  { // 魚群
    const l = [], cs = ['#ffd24d', '#ff8a5c', '#f7f4e6']; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .22 * Math.sqrt(i), x = r * Math.cos(a) * 1.7, y = r * Math.sin(a) * .8, z = ((i * .37) % 1 - .5) * .7; l.push([fin(.13, .07, .08, .012), cs[i % 3], at(x - .13, y, z, -Math.PI / 2, 0, .5)], [sph, cs[i % 3], M(x, y, z, .15, .062, .03)], [sph, '#1a2a3a', M(x + .09, y + .012, z + .026, .014, .014, .008)]); }
    G.fish = parts(l);
  }
  const KIND = { // 名字, 擺動方式, 幅度, 頻率, 身長, 大小
    turtle: ['海龜', 1, .55, 3.4, 1, 1.15], ray: ['魟魚', 1, .5, 3.2, 1, 1.05], urchin: ['海膽', 3, 0, 1, 1, .85], fish: ['魚群', 2, 1, 5, 1, 1], dolphin: ['海豚', 0, .13, 7, 1.25, .8], whale: ['大翅鯨', 0, .085, 1.7, 6.4, 1] };
  const mesh = (k, wall) => {
    const [, md, amp, f, len] = KIND[k], m = new T.Mesh(G[k], new T.ShaderMaterial({ vertexColors: true, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uMode: { value: md }, uAmp: { value: amp }, uFreq: { value: f }, uPh: { value: rr(0, 6) }, uLen: { value: len }, uIn: { value: wall ? 1 : 0 }, uFade: { value: 1 } } }));
    // 牆裡的不看深度，只看「這個像素是不是海水」；部件依繪製順序蓋上去
    if (wall) { const a = m.material; a.depthTest = a.depthWrite = false; a.stencilWrite = true; a.stencilRef = 1; a.stencilFunc = T.EqualStencilFunc; a.blending = T.CustomBlending; a.blendSrc = T.SrcAlphaFactor; a.blendDst = T.OneMinusSrcAlphaFactor; m.renderOrder = -2; }
    m.frustumCulled = false; m.visible = false; scene.add(m); return m;
  };
  const wall = ['turtle', 'ray', 'fish', 'dolphin', 'urchin', 'turtle', 'fish', 'ray', 'urchin', 'dolphin', 'turtle', 'urchin'].map(k => ({ k, m: mesh(k, true), on: false }));
  const pod = [0, 1, 2, 3].map(i => ({ m: mesh('dolphin'), i, air: false })), whale = mesh('whale');
  let wait = 0, turn = 0, podT = 0, whT = 0, whUp = false;
  const a = [0, 0, 0], b = [0, 0, 0], X = V(), Yv = V(), Z = V(), mt = new T.Matrix4(), q2 = new T.Quaternion();

  function reset() { wall.forEach(w => { w.on = w.m.visible = false; }); podT = -3; whT = -7; wait = 0; }
  // meet(名稱, 種類)：遇見時呼叫一次
  function update(dt, r, tall, title, meet) {
    const tube = r.tube > .35, deep = wave.tube > 8;
    // 水牆裡
    if ((wait -= dt) < 0) {
      wait = tube ? rr(.45, .85) : deep ? .3 : rr(2.4, 4);
      if (!r.air && r.wipe <= 0 && (tube || r.d > 6)) for (let n = 0; n < wall.length; n++) {
        const w = wall[turn++ % wall.length]; if (w.on || (!tube && w.k === 'urchin')) continue;
        const back = w.k === 'urchin' || !tube; // 從前面漂過來，其他從身後追上
        Object.assign(w, { on: true, met: false, t: 0, rel: back ? rr(12, 18) : -3.8, sp: back ? (tube ? rr(-4, -2.8) : rr(-2.6, -1.6)) : rr(1, 2.1), k0: tube ? (turn % 3 ? rr(.3, .66) : rr(.68, .95)) : rr(.3, .72), wob: rr(0, 6), sc: KIND[w.k][5] * rr(.85, 1.2) }); break;
      }
    }
    for (const w of wall) {
      if (!w.on) continue; w.t += dt; w.rel += w.sp * dt; const x = r.x + w.rel;
      if (w.rel > 24 || w.rel < -6 || w.t > 16) { w.on = w.m.visible = false; continue; }
      // k0：0 靠近浪底、1 到頭頂上方
      const u = mix(U_TROUGH - 7, U_TIP + 12, w.k0) + 2 * Math.sin(w.t * 1.1 + w.wob); prof(x, u, a); prof(x, u - 1.5, b);
      Yv.set(0, b[1] - a[1], b[0] - a[0]).normalize(); Z.set(0, -Yv.z, Yv.y); // Yv 沿浪面往上，Z 朝水外（浪手這邊）
      w.m.position.set(x, a[1], a[0]).addScaledVector(Z, -.35); const f = w.m.material.uniforms.uFade; f.value = Math.min(1, w.t * 2.5) * sm(24, 17, w.rel);
      const tilt = .22 * Math.cos(w.t * 1.1 + w.wob); X.set(1, 0, 0).addScaledVector(Yv, tilt).normalize();
      if (w.k === 'urchin') { q2.setFromEuler(new T.Euler(Math.sin(w.t * .9) * .4, -.5 + Math.sin(w.t) * .3, -w.t * 1.1)); mt.makeBasis(V(1, 0, 0), Yv, Z); w.m.quaternion.setFromRotationMatrix(mt).multiply(q2); }
      else { const top = w.k === 'turtle' || w.k === 'ray' ? .82 : w.k === 'fish' ? 0 : .3; const up = V().copy(Yv).multiplyScalar(1 - top).addScaledVector(Z, top); const side = V().crossVectors(X, up).normalize(); up.crossVectors(side, X).normalize(); mt.makeBasis(X, up, side); w.m.quaternion.setFromRotationMatrix(mt); }
      w.m.scale.setScalar(w.sc); w.m.visible = true;
      if (!w.met && tube && w.rel > .5 && w.rel < 5) { w.met = true; meet(KIND[w.k][0]); }
    }
    // 陪游的海豚：14 秒一輪，接連跳出水面；進管浪時先離開
    podT += dt; if (podT > 23) podT = 0; const here = podT > 0 && podT < 15 && r.tube < .5;
    for (const d of pod) {
      const per = 2.5, t = podT - d.i * .42, c = Math.floor(t / per), k = t / per - c; d.m.visible = here && t > 0 || d.air; if (!d.m.visible) continue;
      const fl = .62, z = (tall ? 5.4 : 7.6) + d.i * (tall ? .9 : 1.35), x = r.x + (tall ? 14 : 6) + (d.i * 37 % 11) * .5 + 1.5 * Math.sin(podT * .5 + d.i), h = 2.2 + .5 * (d.i % 2);
      const y = k < fl ? 4 * h * (k / fl) * (1 - k / fl) - .5 : -.5 - .9 * Math.sin((k - fl) / (1 - fl) * Math.PI), vy = k < fl ? 4 * h * (1 - 2 * k / fl) / (fl * per) : 0;
      d.m.position.set(x, y, z); d.m.rotation.set(d.i % 2 ? Math.sin(k * 6) * .25 : 0, -.42, k < fl ? Math.atan2(vy, 8.5) : Math.sin((k - fl) / (1 - fl) * Math.PI * 2) * .3 - .3, 'YZX'); d.m.scale.setScalar(1.1);
      const air = k < fl; if (air !== d.air || (air && (k < .07 || k > fl - .07) && Math.random() < .7)) for (let n = 0; n < (air !== d.air ? 7 : 1); n++) world.spray(x + rr(-.6, .6), .15, z + rr(-.4, .4), r.v * .6 + rr(-2, 2), rr(1.5, 4.5), rr(-1.6, 1.6), rr(.15, .4), rr(.35, .7), .75); d.air = air;
      if (d.i === 0 && c === 1 && k < .1 && !title) meet('海豚');
    }
    if (!here) pod.forEach(d => { d.air = false; });
    // 大翅鯨：浮上來噴氣，陪一段，再整隻躍出水面
    if (r.tube < .5 || whT > 0) whT += dt; if (whT > 27) whT = -2; const near = U.uShore.value > 82; whale.visible = whT > 0 && whT < 17 && near && r.tube < .6;
    if (whale.visible) {
      const z = (tall ? 11 : 19) + (tall ? -3 : 4) * sm(9, 10.4, whT), x = r.x + (tall ? 54 : 29) + 2 * Math.sin(whT * .3); let y, p, roll = 0;
      if (whT < 10) { const s = Math.sin(whT * 1.05 - .7); y = -1.75 + 1.15 * s - 3 * sm(1.2, 0, whT) - 5 * sm(8.6, 10, whT); p = .13 * Math.cos(whT * 1.05 - .7) - .4 * sm(8.6, 9.6, whT); if (s > .55 && whT > 1 && whT < 8.5 && s < .97) for (let n = 0; n < 2; n++) world.spray(x + 3, y + 1.7, z + 2.8, r.v + rr(-1.2, .6), rr(6, 10), rr(-.8, .8), rr(.7, 1.5), rr(.8, 1.4), .55); }
      else { const k = Math.min(1, (whT - 10) / 3.6); y = -7 + 4 * 11.5 * k * (1 - k) - 3 * sm(.9, 1, k); p = mix(1.15, -.75, sm(.12, .95, k)); roll = 1.5 * sm(.25, .8, k); const up = y > -3.5; if (up !== whUp || (up && k > .72 && k < .9)) for (let n = 0; n < (up !== whUp ? 60 : 9); n++) world.spray(x + rr(-5, 5), .2, z + rr(-3, 3), r.v * .8 + rr(-4, 4), rr(3, 10), rr(-5, 5), rr(1, 2.8), rr(.8, 1.7), .8); whUp = up; if (k > .3 && !title) meet('大翅鯨'); if (k >= 1) whale.visible = false; }
      whale.position.set(x, y, z); whale.rotation.set(roll, -.75, p, 'YZX');
    } else whUp = false;
  }
  return { update, reset, meshes: mesh, get wall() { return wall; }, set whale(t) { whT = t; }, set pod(t) { podT = t; } };
}
