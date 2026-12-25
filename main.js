import * as T from './three.js';
import { wave, sAt, hAt, prof, point, uOf, qTop, surfaceAt, sm, mix } from './wave.js';
import { build, setDay, U } from './world.js';
import { makeRider, trouble } from './rider.js';
import { makeLife } from './life.js';
import { look, lookName, makePick } from './pick.js';
import * as au from './audio.js';
import { body, startBody, stopBody, recalibrate } from './body.js';

const $ = s => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEN = 1500, BARREL = [[.26, .37], [.6, .74]];
let ren;
try { ren = new T.WebGLRenderer({ canvas: $('#view'), antialias: true, stencil: true, powerPreference: 'high-performance' }); } catch { $('#load').textContent = '這台裝置的瀏覽器開不了 3D 畫面，換一個瀏覽器或電腦試試。'; throw new Error('webgl'); }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .12, 9000), world = build(scene, touch), rider = makeRider(scene), picker = makePick(ren, calm, () => dress()), life = makeLife(scene, world);
const hemi = new T.HemisphereLight('#fff', '#2b8fa0', 1.7), sun = new T.DirectionalLight('#fff', 2.6), fill = new T.DirectionalLight('#ffe9d8', .9); fill.position.set(-5, 4, 6); scene.add(hemi, sun, fill);
let pr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75);
function size() { const w = innerWidth, h = innerHeight; ren.setPixelRatio(pr); ren.setSize(w, h, false); cam.aspect = w / h; U.uPx.value = h * pr * .9; }
addEventListener('resize', size); size();

/* ---------- 海上的東西 ---------- */
const { parts, M, flat, geo } = world, inst = (g, n) => { const m = new T.InstancedMesh(g, flat, n); m.frustumCulled = false; scene.add(m); return m; };
const floatG = parts([[new T.SphereGeometry(.34, 16, 12), '#ffce3a', M(0, 0, 0)], [new T.TorusGeometry(.35, .04, 6, 20), '#fff6da', M(0, 0, 0, 1, 1, 1, 0, .5)], [new T.TorusGeometry(.35, .04, 6, 20), '#fff6da', M(0, 0, 0, 1, 1, 1, 1.57, .3)]]);
const buoyG = parts([[geo.cyl, '#f04a2c', M(0, .3, 0, .62, .8, .62)], [geo.cyl, '#ffffff', M(0, .45, 0, .64, .22, .64)], [geo.cone, '#f04a2c', M(0, 1.3, 0, .5, 1.3, .5)], [geo.cyl, '#7a2417', M(0, 2.2, 0, .05, .8, .05)], [geo.box, '#ffd24d', M(-.4, 2.45, 0, .8, .45, .04)]]);
const NF = 110, NB = 14, floats = inst(floatG, NF), buoys = inst(buoyG, NB); let F = [], O = [];
// 板子劃過的白痕：水往浪頂流，所以痕跡會跟著爬上去
const TR = 70, trail = [], trG = new T.BufferGeometry(); trG.setAttribute('position', new T.BufferAttribute(new Float32Array(TR * 6), 3)); trG.setAttribute('al', new T.BufferAttribute(new Float32Array(TR * 4), 2));
{ const i = []; for (let k = 1; k < TR; k++) { const a = k * 2; i.push(a - 2, a - 1, a, a - 1, a + 1, a); } trG.setIndex(i); }
const trM = new T.Mesh(trG, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, vertexShader: 'attribute vec2 al;varying vec2 vA;varying vec3 vP;void main(){vA=al;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'uniform highp sampler2D uNoise;uniform vec3 uSun;varying vec2 vA;varying vec3 vP;void main(){float n=texture2D(uNoise,vP.xy*.3+vP.z*.2).g*.6+texture2D(uNoise,vP.xy*.9).b*.5;float e=1.-abs(vA.y*2.-1.);float a=smoothstep(.75-vA.x*.75,1.-vA.x*.4,n*.6+e*.6)*min(1.,vA.x*1.6);gl_FragColor=vec4(mix(vec3(1.),uSun,.25),a*.9);}' })); trM.frustumCulled = false; scene.add(trM);

/* ---------- 遊戲狀態 ---------- */
let mode = 'title', setup = null, r, tt = 0, camP = V(), camL = V(), shake = 0, slow = 1, best = 0, hintQ, flash = 0, endT = 0, fov = 62;
try { best = +localStorage.getItem('langren-best') || 0; } catch { }
const pr01 = () => clamp(r.x / LEN, 0, 1), inBarrel = p => BARREL.some(b => p > b[0] && p < b[1]);
const curve = (k, p) => { let i = 0; while (i < k.length - 2 && k[i + 1][0] < p) i++; return mix(k[i][1], k[i + 1][1], sm(k[i][0], k[i + 1][0], p)); };
const SIZE = [[0, .82], [.12, .92], [.3, 1.08], [.5, 1.05], [.66, 1.2], [.86, .98], [1, .42]];
function reset() {
  r = { x: 0, q: 5, th: -.5, v: 9.5, dth: 0, air: null, wipe: 0, safe: 2.5, charge: 0, pump: 0, score: 0, chain: 0, chainT: 0, coins: 0, met: new Set(), tubeT: 0, tubeBest: 0, tubeSum: 0, airBest: 0, falls: 0, tricks: 0, spinBest: 0, peak: 0, d: 14, tube: 0, bot: 0, steer: 0, run: 0, barrelSaid: -1 };
  wave.xb = -13; wave.tube = 4; wave.size = SIZE[0][1]; trail.length = 0; life.reset();
  const R = (s => () => (s = Math.imul(s ^ s >>> 14, 1540483477) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296))(Date.now() | 0);
  F = []; O = [];
  for (let x = 90; x < LEN * .95 && F.length < NF - 8;) { const p = x / LEN; if (inBarrel(p)) { for (let i = 0; i < 6 && F.length < NF; i++) F.push({ x: x + i * 7, k: .42 + .1 * Math.sin(i * .8) }); x += 75; continue; } const up = R() < .5, n = 6; for (let i = 0; i < n; i++) F.push({ x: x + i * 4.6, k: up ? .25 + .6 * Math.sin(i / (n - 1) * Math.PI) : .8 - .55 * Math.sin(i / (n - 1) * Math.PI) }); x += 62 + R() * 26; }
  for (let x = 250; x < LEN * .93 && O.length < NB; x += 85 + R() * 50) { const p = x / LEN; if (BARREL.some(b => p > b[0] - .03 && p < b[1] + .02)) continue; O.push({ x, k: .12 + R() * .55 }); }
}
/* ---------- 操作 ---------- */
const key = {}, tc = { id: null, x: 0, steer: 0, crouch: false, stall: false };
const KEYS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 's', KeyS: 's', Space: 'c', ArrowUp: 'c', KeyW: 'c' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = KEYS[e.code]; if (k) { key[k] = 1; if (!/title|pick/.test(mode) || !e.target.closest?.('button') || mode === 'pick' && e.code !== 'Space') e.preventDefault(); }
  if (mode === 'pick') { if (k === 'l' || k === 'r') picker.step(k === 'l' ? -1 : 1); else if (!e.repeat && (e.code === 'Escape' || e.code === 'Enter' && !e.target.closest?.('button'))) home(); return; }
  if (e.repeat) return; if (e.code === 'KeyM') { mute(); return; } if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; }
  if (e.target.closest?.('button') && /Enter|Space/.test(e.code)) return; if (setup) { if (e.code === 'Escape') home(); return; } if (mode === 'title' && (k || e.code === 'Enter')) play(false); else if (mode === 'end' && endT > 1.5 && (e.code === 'Enter' || e.code === 'Space')) play(body.on);
});
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) key[k] = 0; }); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
const view = $('#view');
view.addEventListener('pointerdown', e => { if (setup) return; if (mode === 'title') return play(false); if (mode !== 'play' || tc.id !== null) return; tc.id = e.pointerId; tc.x = e.clientX; tc.steer = 0; view.setPointerCapture?.(e.pointerId); });
view.addEventListener('pointermove', e => { if (e.pointerId !== tc.id) return; const w = Math.min(90, innerWidth * .16), d = e.clientX - tc.x; tc.steer = clamp(-d / w, -1, 1); if (Math.abs(d) > w) tc.x = e.clientX - Math.sign(d) * w; });
const up = e => { if (e.pointerId === tc.id) { tc.id = null; tc.steer = 0; } }; view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
for (const [s, k] of [['#bC', 'crouch'], ['#bS', 'stall']]) { const b = $(s); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); tc[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { tc[k] = false; }); }
addEventListener('contextmenu', e => { if (e.target.closest('#view,.pads')) e.preventDefault(); });
function input() { if (window.G?.pilot && mode === 'play') return { crouch: false, stall: false, ...window.G.pilot(r.run) }; if (r.bot) return bot(); return { steer: clamp((key.l ? 1 : 0) - (key.r ? 1 : 0) + tc.steer - (body.on ? body.steer : 0), -1, 1), crouch: !!(key.c || tc.crouch || body.crouch), stall: !!(key.s || tc.stall || body.stall) }; }
function bot() { // 標題畫面和測試用的自動駕駛
  const qt = qTop(r.x), k = r.q / qt, p = pr01(); if (r.air) return { steer: r.bot > 1 && Math.abs(r.air.yaw) < 5.6 && r.air.t < r.air.T * .75 && r.air.T > 1.3 ? 1 : 0, crouch: false, stall: r.bot > 1 && r.air.t > .2 && r.air.t < .9 };
  if (inBarrel(p) || r.d < 4) return { steer: clamp(((.45 - k) * 1.4 - r.th) * 3, -1, 1), crouch: false, stall: false };
  r.bs ??= -1; if (k > .84 && (r.bot < 2 || r.air2)) { r.bs = -1; r.air2 = 0; } if (k < .16 && r.bs < 0) { r.bs = 1; r.air2 = Math.random() < .5; } const want = r.bs > 0 ? 1.05 : -.85; return { steer: clamp((want - r.th) * 3, -1, 1), crouch: r.bot > 1 && r.bs > 0 && k < .8, stall: r.d > 24 };
}
/* ---------- 計分與字 ---------- */
let popT = 0; const pop = (t, s, big) => { const e = $('#pop'); e.firstChild.textContent = t; e.lastChild.textContent = s || ''; e.className = 'show' + (big ? ' big' : ''); popT = big ? 1.9 : 1.3; void e.offsetWidth; e.classList.add('in'); };
function trick(name, pts, big) { r.chain = Math.min(9, r.chain + 1); r.chainT = 5; r.tricks++; const seen = (r.names ||= []).filter(n => n === name).length; r.names.push(name); if (r.names.length > 4) r.names.shift(); pts /= 1 + seen * .7; /* 同一招一直用，分數會變少 */ const g = Math.round(pts * (1 + (r.chain - 1) * .25) / 10) * 10; r.score += g; if (mode === 'play') { pop(name, `+${g}${seen > 1 ? '　換一招分數更高' : r.chain > 1 ? `　連續 ${r.chain} 招` : ''}`, big); au.sfx.trick(); } }
const seaPop = []; let seaT = 0; // 遇見海洋生物：每種第一次跳名字，之後只加分
function meet(name) { if (mode !== 'play') return; const first = !r.met.has(name); r.met.add(name); r.score += first ? 200 : 40; if (first) { seaPop.push(name); au.sfx.trick(); } else au.sfx.coin(2); }
let hintT = 0; const hint = (t, s = 4) => { const e = $('#hint'); e.textContent = t; e.classList.toggle('on', !!t); hintT = s; };
function wipe(why) { if (r.wipe > 0 || r.safe > 0) return; (r.log ||= []).push(why + '@' + Math.round(r.x)); r.wipe = 1.9; r.air = null; r.chain = 0; r.falls++; if (r.tubeT > .6) r.tubeSum += r.tubeT; r.tubeT = 0; shake = .8; if (mode === 'play') { au.sfx.wipe(); pop(why, '爬起來再衝', true); $('#dunk').classList.add('on'); } const p = rider.g.position; for (let i = 0; i < 90; i++) world.spray(p.x + (Math.random() - .5) * 2, p.y + Math.random(), p.z + (Math.random() - .5) * 2, r.v * .6 + (Math.random() - .5) * 7, 2 + Math.random() * 6, (Math.random() - .3) * 6, .5 + Math.random() * 1.6, .7 + Math.random(), .7); }

/* ---------- 物理 ---------- */
const pos = V(), T1 = V(), N1 = V(), Fw = V(), quat = new T.Quaternion(), mtx = new T.Matrix4(), upV = V(), A0 = V(), A1 = V();
function frame(x, q) { point(x, q - .25, A0); point(x, q + .25, A1); T1.copy(A1).sub(A0).normalize(); N1.set(-1, 0, 0).cross(T1).negate(); N1.set(0, T1.z, -T1.y).multiplyScalar(-1); if (N1.y < 0 && N1.z < 0) N1.negate(); return N1; }
function basis(f, n) { const z = V().crossVectors(f, n).normalize(), y = V().crossVectors(z, f).normalize(); mtx.makeBasis(f, y, z); return quat.setFromRotationMatrix(mtx); }
function stepWave(dt) {
  const p = pr01(), b = inBarrel(p), D = b ? -2.5 : 12; wave.t += dt; wave.size = mix(wave.size, curve(SIZE, p), Math.min(1, dt * 2)); wave.tube = mix(wave.tube, b ? 15 : 4, Math.min(1, dt * (b ? 1.5 : .55)));
  const d = r.x - wave.xb; let vb = 10.6 + clamp((d - D) * .55, b ? -4.5 : -5.5, b ? 5 : 3.5); if (r.wipe > 0) vb = 5; if (mode === 'end') vb = Math.max(2, r.v - 2); wave.xb += Math.max(0, vb) * dt; r.d = r.x - wave.xb;
}
function stepRider(dt) {
  const I = input(); r.steer = mix(r.steer, I.steer, 1 - Math.exp(-dt * 14)); r.I = I; if (r.safe > 0) r.safe -= dt;
  if (r.wipe > 0) { r.wipe -= dt; r.x += 4 * dt; r.q = mix(r.q, 2.5, dt); if (r.wipe <= 0) { r.safe = 2.2; r.v = 11; r.th = 0; r.q = qTop(r.x) * .5; wave.xb = Math.min(wave.xb, r.x - 13); $('#dunk').classList.remove('on'); } point(r.x, r.q, pos); pos.y += .1; return; }
  if (r.air) {
    const a = r.air; a.t += dt; a.vy -= 9.6 * dt; r.x += a.vx * dt; a.p.set(r.x, a.p.y + a.vy * dt, a.p.z + a.vz * dt); r.peak = Math.max(r.peak, a.p.y - a.y0);
    const left = (a.vy + Math.sqrt(Math.max(0, a.vy * a.vy + 19.2 * (a.p.y - 1.8)))) / 9.6; // 快落水時自動把板頭轉正
    if (Math.abs(I.steer) > .35 && left > .42) { a.yr = mix(a.yr, I.steer * 6.6, Math.min(1, dt * 9)); a.yaw += a.yr * dt; } else { const near = Math.round(a.yaw / (2 * Math.PI)) * 2 * Math.PI, e = near - a.yaw; a.yaw += clamp(e * 7, -7, 7) * dt; a.yr *= .9; }
    if (I.stall) a.grab += dt; pos.copy(a.p); const [y, q] = surfaceAt(r.x, a.p.z);
    if (a.vy < 0 && a.p.y <= y + .05) {
      const err = Math.abs(Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw))); r.air = null; r.q = q; r.v = clamp(a.vx * 1.02 + 1.2, 9, 17); r.th = -.45; shake = .35; if (mode !== 'title') au.sfx.land(); burst(26, 1);
      if (err > 1.35 && r.safe <= 0) return wipe('轉過頭了'); const n = Math.round(Math.abs(a.yaw) / (2 * Math.PI)); r.airBest = Math.max(r.airBest, a.t); r.spinBest = Math.max(r.spinBest, n * 360);
      if (a.t > .7) trick((n ? `${n * 360} 度` : '') + (a.grab > .25 ? '抓板' : '') + (n || a.grab > .25 ? '飛越' : '騰空飛越'), 220 + a.t * 160 + n * 420 + (a.grab > .25 ? 180 : 0), true);
    } return;
  }
  const qt = qTop(r.x), k = r.q / qt, s = sAt(r.x), roof = s > .7;
  const want = Math.abs(I.steer) > .06 ? I.steer * 1.15 : clamp((.42 - k) * .9, -.5, .4), old = r.th; r.th += clamp((want - r.th) * 6, -4.4, 4.4) * dt * (I.crouch ? 1.15 : 1); r.dth = mix(r.dth, (r.th - old) / dt, Math.min(1, dt * 10));
  frame(r.x, r.q); const sl = T1.y, sn = Math.sin(r.th), wall = (inBarrel(pr01()) || r.tube > .5 ? sm(-20, -6, r.d) : sm(-9, 0, r.d)) * (1 - .82 * sm(16, 46, r.d)) * (.55 + .45 * sm(-.05, .35, k));
  let acc = 5.6 * wall - 9 * sl * sn * (sn > 0 ? .42 : .8) - .043 * r.v * r.v * (I.crouch ? .86 : 1); if (I.stall) acc -= 7; if (r.q < 0) acc -= 1.2;
  if (I.crouch) r.charge = Math.min(1, r.charge + dt * 2); else if (r.charge > 0) { if (r.charge > .3) { r.v += 2.2 * r.charge; r.pop = .25; burst(8, .5); } r.charge = 0; } r.pop = Math.max(0, (r.pop || 0) - dt);
  r.v = clamp(r.v + acc * dt, 4.5, 18); r.x += r.v * Math.cos(r.th) * dt; r.q += r.v * sn * dt * .82; r.hi = Math.max((r.hi || 0) - dt * .7, k);
  if (r.dth < -2.2 && old > 0 && r.th <= 0 && k > .6 && r.v > 8 && !roof && r.th > -.3) { trick(k > .85 ? '浪頂甩尾' : '浪壁迴轉', 90 + r.v * 6 + k * 60); if (mode === 'play') au.sfx.carve(); burst(34, 1.2); shake = .15; }
  if (r.dth > 2.4 && old < 0 && r.th >= 0 && k < .3) { r.v += .9; burst(16, .8); if (mode === 'play') au.sfx.carve(); }
  if (r.q > qt) {
    const vq = r.v * Math.sin(r.th);
    if (!roof && vq > 3.4 && wave.size > .6) { point(r.x, qt, pos); const vy = vq * .62 + 1.9 + (r.charge * 1.4 || (r.pop > 0 ? 1.4 : 0)), Tt = 2 * vy / 9.6 + .2; r.air = { p: pos.clone(), y0: pos.y, vy, vz: (2.6 * wave.size - pos.z) / Tt, vx: Math.max(8.5, r.v * .92), t: 0, T: Tt, yaw: 0, yr: 0, grab: 0 }; r.charge = 0; if (mode === 'play') au.sfx.launch(); burst(30, 1.3); return; }
    r.q = qt; r.th = Math.min(r.th, -.12);
  }
  if (r.q < -1 && r.th < 0) r.th *= 1 - Math.min(1, dt * 9); if (r.q < -3.5) { r.q = -3.5; r.th = Math.max(r.th, 0); }
  point(r.x, r.q, pos); if (mode === 'end') return;
  // 管浪
  const inT = s > .8 && r.d < 2.5 && k > .05; r.tube = mix(r.tube, inT ? 1 : 0, Math.min(1, dt * 5));
  if (inT) { r.tubeT += dt; r.score += dt * (r.I?.crouch ? 256 : 160) * (1 + r.chain * .25); r.chainT = 5; r.tubeBest = Math.max(r.tubeBest, r.tubeT); }
  else if (r.tubeT > 0) { const t = r.tubeT; r.tubeT = 0; if (t > .6) { r.tubeSum += t; trick(t > 4 ? '超長管浪' : '鑽出管浪', 200 + t * 220, true); if (mode === 'play') au.sfx.spit(); r.v += 2; shake = .4; for (let i = 0; i < 70; i++) world.spray(r.x - 5 - Math.random() * 5, 1 + Math.random() * 2, 1.5 + Math.random() * 3, 15 + Math.random() * 9, Math.random() * 3, Math.random() * 3 - 1, .5 + Math.random(), .5 + Math.random() * .7, .4); } }
  if (r.safe <= 0) { if (r.d < -wave.tube + 1.6) wipe('被白浪追上了'); else if (r.d < .5 && r.q < -1.2) wipe('被浪唇打到了'); }
}
function burst(n, p) { for (let i = 0; i < n; i++) world.spray(pos.x - .5 + Math.random() * .5, pos.y + .1, pos.z + (Math.random() - .5) * .4, r.v * .55 + (Math.random() - .5) * 4, (1.5 + Math.random() * 5) * p, (Math.random() - .25) * 5 * p, .2 + Math.random() * .6 * p, .5 + Math.random() * .6, .75); }
function things(dt) {
  const q = new T.Quaternion(), e = new T.Euler(), one = V(1, 1, 1), z0 = V(0, 0, 0), m = new T.Matrix4(), rp = rider.g.position;
  F.forEach((f, i) => { let sc = one; if (f.got || f.x < r.x - 12 || f.x > r.x + 190) sc = z0; else { const qt = qTop(f.x); point(f.x, qt * f.k, A0); frame(f.x, qt * f.k); A0.addScaledVector(N1, .75); A0.y += .08 * Math.sin(wave.t * 3 + i); if (mode === 'play' && r.wipe <= 0 && A0.distanceToSquared(A1.copy(rp).addScaledVector(upV, .6)) < 2.1) { f.got = 1; r.coins++; r.cn = r.ct > 0 ? r.cn + 1 : 0; r.ct = 1.2; r.score += 30; au.sfx.coin(r.cn); for (let k = 0; k < 6; k++) world.spray(A0.x, A0.y, A0.z, r.v + (Math.random() - .5) * 5, Math.random() * 4, (Math.random() - .5) * 5, .22, .5, .9); } } m.compose(A0, q.setFromEuler(e.set(0, wave.t * 2 + i, 0)), sc); floats.setMatrixAt(i, m); }); floats.count = F.length; floats.instanceMatrix.needsUpdate = true; r.ct = Math.max(0, (r.ct || 0) - dt);
  O.forEach((o, i) => { let sc = one; if (o.x < r.x - 14 || o.x > r.x + 260 || mode === 'title') sc = z0; else { const qt = qTop(o.x); point(o.x, qt * o.k, A0); if (mode === 'play' && r.wipe <= 0 && Math.abs(o.x - r.x) < 1 && Math.hypot(A0.y - pos.y, A0.z - pos.z) < 1.05) wipe('撞到浮標了'); } m.compose(A0, q.setFromEuler(e.set(.12 * Math.sin(wave.t * 1.7 + i), 0, .14 * Math.sin(wave.t * 1.3 + i))), sc); buoys.setMatrixAt(i, m); }); buoys.count = O.length; buoys.instanceMatrix.needsUpdate = true;
  life.update(dt, r, cam.aspect < 1, mode === 'title', meet);
}
/* ---------- 每一格 ---------- */
function track(dt) {
  if (!r.air && r.wipe <= 0) trail.unshift({ x: r.x - .55 * Math.cos(r.th), q: r.q - .55 * Math.sin(r.th), a: clamp(.45 + Math.abs(r.dth) * .16, 0, 1) }); else trail.unshift({ x: r.x, q: r.q, a: 0 }); if (trail.length > TR) trail.pop();
  const P = trG.attributes.position, L = trG.attributes.al; for (let i = 0; i < TR; i++) { const t = trail[Math.min(i, trail.length - 1)] || { x: r.x, q: r.q, a: 0 }; if (i < trail.length && i) { t.q += dt * 2.6; } const w = .1 + i * .012, f = t.a * Math.pow(1 - i / TR, 1.2) * (i < 1 ? .3 : 1) * (sAt(t.x) > 1.05 ? 0 : 1), qt = i % 3 && t.qt ? t.qt : (t.qt = qTop(t.x)); const q = Math.min(t.q, qt); point(t.x, q + w, A0); frame(t.x, q); A0.addScaledVector(N1, .03); P.setXYZ(i * 2, A0.x, A0.y, A0.z); point(t.x, q - w, A0); A0.addScaledVector(N1, .03); P.setXYZ(i * 2 + 1, A0.x, A0.y, A0.z); const ff = t.q > qt ? 0 : f; L.setXY(i * 2, ff, 0); L.setXY(i * 2 + 1, ff, 1); } P.needsUpdate = L.needsUpdate = true;
}
function pose(dt) {
  if (r.air) { const a = r.air, k = sm(0, .25, a.t), pitch = clamp(a.vy * .085, -.5, .7) * (1 - .3 * k); Fw.set(Math.cos(a.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(a.yaw)); N1.set(-.15, 1, .35 * (1 - k) + .1).normalize(); basis(Fw.normalize(), N1); upV.set(0, 1, .12).normalize(); }
  else { frame(r.x, r.q); const c = Math.cos(r.th), s = Math.sin(r.th); Fw.set(c, T1.y * s, T1.z * s); point(r.x + .5, r.q, A0); point(r.x - .5, r.q, A1); A0.sub(A1); Fw.y += A0.y * c * .5; Fw.normalize(); basis(Fw, N1); quat.multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -clamp(r.dth * .13, -.55, .55))); upV.set(0, .78, 0).addScaledVector(N1, .55).addScaledVector(T1, clamp(r.dth * .1, -.4, .4)).normalize(); }
  const I = r.I || {}; rider.pose({ pos: A0.copy(pos).addScaledVector(r.air ? upV : N1, .07), quat, up: upV, crouch: clamp((r.air ? .62 : .3 + r.tube * .16) + (I.crouch ? .5 : 0) + Math.min(.3, Math.abs(r.dth) * .08) - (I.stall && !r.air ? .15 : 0), 0, 1), lean: clamp(r.dth * .3, -1, 1), air: !!r.air, grab: r.air && I.stall ? 1 : 0, tube: r.tube, twist: clamp(-r.dth * .12, -.5, .5), tumble: r.wipe, speed: r.v }, dt, wave.t);
  if (!r.air && r.wipe <= 0) { const n = Math.abs(r.dth) * 8 + r.v * .35; if (Math.random() < n * dt * 8) world.spray(pos.x - .7, pos.y + .05, pos.z, r.v * .45, .8 + Math.random() * 2 + Math.abs(r.dth) * .7, Math.sign(r.dth || 1) * (1 + Math.random() * 2), .2 + Math.random() * .4, .5, .6); }
  const s = rider.shadow; if (r.air) { const [y, q] = surfaceAt(r.x, pos.z); s.position.set(r.x, y + .06, pos.z); frame(r.x, q); } else { s.position.copy(pos).addScaledVector(N1, .04); frame(r.x, r.q); } s.quaternion.setFromUnitVectors(V(0, 1, 0), N1); s.material.opacity = r.wipe > 0 ? 0 : r.air ? .5 : .8;
}
function camera(dt, snap) {
  const h = wave.size, tall = cam.aspect < 1, t = r.tube; let P, L, f = tall ? 76 : 64;
  if (mode === 'title' || (mode === 'pause' && !r.run)) { const a = wave.t * .07; P = tall ? V(r.x - 5.4, 3.5, 8.2) : V(r.x - 5.6 + Math.sin(a) * .5, 3.3 + Math.sin(a * 1.7) * .25, 7.6); L = tall ? V(r.x + 2.6, 2.9, 1.2) : V(r.x + 1.4, 3.1, -.6); f = tall ? 66 : 56; }
  else if (mode === 'end') { const a = Math.min(1, endT / 4); P = V(r.x - 5 + a * 2, 2.6 + a * 1.1, pos.z - 3.6 * a + 3 * (1 - a)); L = tall ? V(r.x + 5, .2, pos.z + 6) : V(r.x + 7 + a * 1.6, 1.5, pos.z + 5); f = tall ? 74 : 60; }
  else {
    const far = tall ? 1.25 : 1; P = V(pos.x - 6.1 * far, Math.max(1.5 * h, pos.y * .72 + 1.15) + 1.1, Math.max(5.4 * h, pos.z * .6 + 4.6 * h)); L = V(pos.x + 6.5, pos.y * .62 + 1.15, pos.z * .62 + .9);
    if (r.air) { P.y += 1; P.z += .8; P.x -= .6; } const B = V(pos.x - 3.5, 1.62 * h, 2.55 * h), BL = V(pos.x + 7, 1.55 * h, 3.0 * h); P.lerp(B, t); L.lerp(BL, t); f += t * 12 + clamp(r.v - 10, 0, 6) * 1.3 * (calm ? 0 : 1);
    if (r.wipe > 0) { P.set(pos.x + 9, 3.2 * h, 13 * h); L.set(pos.x - 1, 1.7, 2); }
  }
  const k = snap ? 1 : 1 - Math.exp(-dt * (mode === 'end' ? 1.6 : 6)); if (!snap) camP.x += r.x - (camera.lx ?? r.x), camL.x += r.x - (camera.lx ?? r.x); camera.lx = r.x; camP.lerp(P, k); camL.lerp(L, k); fov = snap ? f : mix(fov, f, k * .6);
  cam.position.copy(camP); if (mode !== 'title' && t < .3) { const w = surfaceAt(camP.x, camP.z)[0]; cam.position.y = Math.max(cam.position.y, w + .55); }
  shake = Math.max(0, shake - dt * 1.4); if (!calm) { cam.position.y += Math.sin(wave.t * 47) * shake * .12; cam.position.z += Math.sin(wave.t * 39) * shake * .1; }
  cam.up.set(0, 1, 0); cam.lookAt(camL); cam.rotateZ(calm || mode === 'title' ? 0 : -clamp(r.dth * .012, -.05, .05)); cam.fov = fov; cam.updateProjectionMatrix();
}
const lc = (c, u, m, w = .25) => { c.copy(u.value).lerp(new T.Color(1, 1, 1), w).convertSRGBToLinear(); };
function sim(dt, snap) {
  const p = pr01(); slow = mix(slow, mode === 'play' && (r.air && r.air.T > 1.5 ? .82 : r.tube > .5 ? .88 : 1), .1); const g = dt * slow;
  if (mode === 'title') { r.x = Math.min(r.x, LEN * .2); if (r.x >= LEN * .2) { r.x -= LEN * .15; wave.xb -= LEN * .15; trail.forEach(t => t.x -= LEN * .15); camera.lx = r.x; } }
  setDay(mode === 'title' ? .16 : p * 1.02); U.uShore.value = mix(300, 40, sm(0, 1, p * .92 + (mode === 'end' ? .08 : 0)));
  sun.position.copy(U.uSunDir.value).multiplyScalar(50).add(V(0, 14, 0)); lc(sun.color, U.uSun); lc(hemi.color, U.uMid, 0, .35); hemi.groundColor.copy(U.uShal.value).convertSRGBToLinear();
  stepWave(g); stepRider(g); if (r.wipe <= 0 && r.air === null) point(r.x, r.q, pos); things(g); pose(g); track(g); world.update(g, r.x, LEN + 34); camera(dt, snap);
  if (mode === 'play') {
    r.run += dt; if (r.chainT > 0 && !r.air) { r.chainT -= dt; if (r.chainT <= 0) r.chain = 0; }
    BARREL.forEach((b, i) => { if (p > b[0] && r.barrelSaid < i) { r.barrelSaid = i; hint(body.on ? '管浪來了！站在中間，蹲低分數更高' : touch ? '管浪來了！待在浪面中間，按住「壓低」分數更高' : '管浪來了！待在浪面中間，按住空白鍵分數更高', 5); } });
    if (p >= 1) finish();
  }
  if (mode === 'end') { endT += dt; r.v = mix(r.v, 1.2, dt * .5); }
  au.tick(1 - sm(0, 30, Math.abs(r.d)), r.tube, r.v, mode === 'play');
}
function hud(dt) {
  if (popT > 0 && (popT -= dt) <= 0) $('#pop').className = ''; if (hintT > 0 && (hintT -= dt) <= 0) hint('');
  if (seaT > 0) { if ((seaT -= dt) <= 0) $('#meet').className = ''; } else if (seaPop.length) { $('#meet').textContent = `遇見${seaPop.shift()} +200`; $('#meet').className = 'on'; seaT = 1.7; }
  if (mode !== 'play') return; $('#score').textContent = Math.floor(r.score).toLocaleString('en-US'); $('#chain').textContent = r.chain > 1 ? `×${(1 + (r.chain - 1) * .25).toFixed(2).replace(/0$/, '')}` : ''; $('#me').style.left = pr01() * 100 + '%'; $('#tube').textContent = r.tubeT > .4 ? `管內 ${r.tubeT.toFixed(1)} 秒${r.I?.crouch ? '　蹲低，分數 ×1.6' : ''}` : '';
  if (hintQ && hintQ.length && r.run > hintQ[0][0]) { const [, t, s] = hintQ.shift(); if (hintT <= 0) hint(t, s); }
  if (body.on) { const s = $('#cam p'), z = body.zone; s.textContent = !body.seen ? (body.crouch ? '蹲低中' : '看不到你') : !body.ready ? '站直別動…' : body.stall ? '舉手：收速' : body.crouch ? '蹲低中' : z || (Math.abs(body.steer) < .1 ? '站直' : body.steer > 0 ? '往右：下浪' : '往左：上浪'); s.dataset.k = !body.seen && !body.crouch ? 'bad' : body.crouch ? 'low' : z ? 'warn' : ''; }
}
/* ---------- 流程 ---------- */
const show = m => { document.body.dataset.mode = m; };
function play(b) {
  au.start(); if (!b && body.on) endBody(); reset(); mode = 'play'; show('play'); rider.g.visible = true; $('#dunk').classList.remove('on'); $('#pop').className = ''; camera.lx = r.x; stepRider(1e-3); camP.set(r.x - 9, 6.5, 9); camL.set(r.x + 6, 2, 1); hint(''); document.activeElement?.blur?.();
  checkT = 1.2; hintQ = b ? [[.4, '身體往左倒，衝上浪頂', 4], [5, '往右倒，衝下浪底，速度會變快', 4], [10, '蹲低再站起來，可以加速', 4], [15.5, '一路往左衝出浪頂，就會飛起來', 4.5], [21, '兩手舉高可以收速，飛在空中就是抓板', 4.5]]
    : touch ? [[.4, '手指按住往左滑，衝上浪頂', 4], [5, '往右滑，衝下浪底，速度會變快', 4], [10, '按住「壓低」再放開，可以加速', 4], [15.5, '一路往左衝出浪頂，就會飛起來', 4.5], [21, '飛在空中左右滑是轉圈，「收速」是抓板', 4.5]]
      : [[.4, '按 ← 衝上浪頂', 4], [5, '按 → 衝下浪底，速度會變快', 4], [10, '按住空白鍵再放開，可以加速', 4], [15.5, '一路按 ← 衝出浪頂，就會飛起來', 4.5], [21, '飛在空中按 ← → 轉圈，按 ↓ 抓板', 4.5]];
}
function dress() { rider.setLook(look.p, look.f); $('#now').textContent = lookName(); }
function openPick() { checkT = -1; au.start(); endBody(); mode = 'pick'; show('pick'); hint(''); $('#pop').className = ''; picker.open(); }
function pause() { if (mode !== 'play') return; mode = 'pause'; show('pause'); au.suspend(true); $('#resume').focus(); }
function resume() { mode = 'play'; show('play'); au.suspend(false); document.activeElement?.blur?.(); }
function home() { au.suspend(false); endBody(); reset(); r.bot = 1; r.x = 80; wave.xb = 70; mode = 'title'; show('title'); camera.lx = r.x; $('#dunk').classList.remove('on'); hint(''); $('#pop').className = ''; bestLine(); sim(1 / 60, true); }
function finish() {
  mode = 'end'; endT = 0; show('end'); r.air = null; r.q = Math.min(r.q, 2); r.bot = 1; hint(''); $('#pop').className = ''; au.sfx.end(); if (r.tubeT > .6) r.tubeSum += r.tubeT; const s = Math.floor(r.score), old = best;
  if (s > best) { best = s; try { localStorage.setItem('langren-best', s); } catch { } }
  const R = [[70000, '浪裡來去的浪人', '老闆娘說今天這餐她請'], [42000, '外澳老手', '招牌蛋餅配大冰奶'], [22000, '浪頭上的人', '鐵板麵加蛋'], [9000, '衝浪學徒', '火腿吐司，不要美乃滋'], [0, '喝了不少海水', '先來一杯溫豆漿']].find(x => s >= x[0]);
  $('#rank').textContent = R[1]; $('#food').textContent = R[2]; $('#total').textContent = s.toLocaleString('en-US'); $('#rec').textContent = s > old ? (old ? `新紀錄，比上次多 ${(s - old).toLocaleString('en-US')} 分` : '第一筆紀錄') : `最高分 ${best.toLocaleString('en-US')}`;
  const rows = [['管浪', `${r.tubeSum.toFixed(1)} 秒`], ['最久騰空', `${r.airBest.toFixed(1)} 秒`], ['最大轉體', `${r.spinBest} 度`], ['招式', `${r.tricks} 招`], ['浮球', `${r.coins} 顆`], ['落水', `${r.falls} 次`]]; $('#met').textContent = r.met.size ? `這趟遇見：${[...r.met].join('、')}` : ''; $('#stats').replaceChildren(...rows.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
}
function endBody() { stopBody(); setup = null; $('#cam').hidden = true; $('#lost').className = ''; }
/* 用身體玩：先確認站位，再試三個動作 */
const STEPS = [['站好', () => body.ready], ['左傾', () => body.steer < -.55], ['右傾', () => body.steer > .55], ['蹲低', () => body.crouch && body.seen]];
const SAY = ['站直，別動', '身體往左倒', '身體往右倒', '蹲下去，肩膀低過虛線'];
function beginSetup() { mode = 'title'; if (!r.bot) { reset(); r.bot = 1; r.x = 80; wave.xb = 70; camera.lx = r.x; } setup = { i: 0, t: 0 }; body.loose = false; recalibrate(); $('#cam').hidden = false; show('setup'); hint(''); $('#pop').className = ''; }
function stepSetup(dt) {
  const s = setup; if (s.i > 0 && s.i < 4 && !body.ready) { s.i = 0; s.t = 0; } // 走動太多就重新站位
  if (s.i < 4) { s.t = STEPS[s.i][1]() ? s.t + dt : 0; if (s.t > (s.i ? .2 : 0)) { s.i++; s.t = 0; au.sfx.coin(s.i); } }
  else if (body.seen && !body.crouch && (s.t += dt) > .5) { setup = null; return play(true); }
  $('#say').textContent = s.i > 3 ? '都感應到了，站起來就出發' : body.zone && (s.i === 0 || !body.seen) ? body.zone : SAY[s.i];
  [...$('#steps').children].forEach((e, i) => { e.className = i < s.i ? 'ok' : i === s.i ? 'now' : ''; }); $('#calib').style.width = (s.i ? 1 : body.calib) * 100 + '%';
}
let gone = 0; // 遊戲中看不到人：先停住，回來自動繼續
function waitBody(dt) { gone = body.on && mode === 'play' && !body.seen ? gone + dt : 0; const w = gone > 2.6; $('#lost').className = w ? 'on' : ''; return w; }
const bestLine = () => { $('#best').textContent = best ? `最高分 ${best.toLocaleString('en-US')}` : ''; };
let busy = false;
async function playBody() {
  if (busy) return; busy = true; const b = $('#goBody small'), orig = b.textContent; au.start();
  try { await startBody($('#sk'), t => { b.textContent = t; }); if (mode === 'title' || mode === 'end') beginSetup(); else endBody(); b.textContent = orig; }
  catch (e) { b.textContent = e.name === 'NotAllowedError' ? '沒有拿到鏡頭權限，可以先用按鍵玩' : e.name === 'NotFoundError' ? '找不到鏡頭，可以先用按鍵玩' : '這台裝置跑不動身體偵測，請用按鍵玩'; } busy = false;
}
const mute = () => { const m = au.toggleMute(); $('#mute').setAttribute('aria-pressed', m); $('#mute').setAttribute('aria-label', m ? '開聲音' : '關聲音'); };
$('#mute').setAttribute('aria-pressed', au.isMuted());
$('#goPick').addEventListener('click', openPick); $('.repick').addEventListener('click', openPick); $('#picked').addEventListener('click', home); $('#go').addEventListener('click', () => play(false)); $('#goBody').addEventListener('click', playBody); $('#skip').addEventListener('click', () => { body.loose = true; setup = null; play(true); }); $('#mute').addEventListener('click', e => { mute(); e.currentTarget.blur(); }); $('#pause').addEventListener('click', pause); $('#resume').addEventListener('click', resume); $('#again').addEventListener('click', () => play(body.on)); $('#restart').addEventListener('click', () => { au.suspend(false); play(body.on); }); document.querySelectorAll('.home').forEach(b => b.addEventListener('click', home)); $('#recal').addEventListener('click', e => { recalibrate(); e.currentTarget.blur(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play') pause(); else au.suspend(true); } else if (mode !== 'pause') au.suspend(false); });

if (touch) { document.body.classList.add('touch'); $('#go small').textContent = '手指左右滑，或點畫面任何地方開始'; }
/* 有些電腦可能畫不出人物：自己檢查，先換簡單材質，還是不行就把原因寫在畫面上 */
let lostN = 0, checkT = -1; view.addEventListener('webglcontextlost', () => { lostN++; trouble.push('顯示卡中斷'); }); view.addEventListener('webglcontextrestored', () => { checkT = 1; }); addEventListener('error', e => { if (trouble.length < 9) trouble.push(String(e.message).slice(0, 80)); });
function checkRider() {
  checkT = -1; let a = [0, 0]; try { a = rider.check(ren); if (a[0] > 40 && a[1] < a[0] * .5) { rider.simple(); trouble.push('改用簡單材質 ' + a); a = rider.check(ren); } } catch (e) { trouble.push('檢查 ' + e.message); }
  const bad = a[0] <= 40 || a[1] < a[0] * .5; if (bad) { const x = ren.getContext(), d = x.getExtension('WEBGL_debug_renderer_info'); $('#sick').textContent = `這台裝置畫不出人物，請截圖這段給做遊戲的人：${a}｜${[...new Set(trouble)].slice(0, 4).join('、') || '沒有錯誤訊息'}｜${d ? x.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''}｜${navigator.userAgent.replace(/^.*?\)\s*/, '')}`; } $('#sick').hidden = !bad; return a;
}
dress(); home(); checkRider(); let last = 0, slowN = 0, okN = 0; const test = location.hash === '#test';
const fresh = () => ren.render(scene, cam);
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (document.hidden) return; const dt = Math.min(.05, raw);
  if (raw < .2) { if (raw > .024) slowN++; else okN++; if (slowN + okN > 90) { if (slowN > 45 && pr > .7) { pr = Math.max(.7, pr * .82); size(); } slowN = okN = 0; } } // 跑不動就降解析度
  if (mode === 'pick') return picker.frame(dt);
  if (checkT > 0 && (checkT -= dt) <= 0 && !r.wipe) checkRider();
  if (mode !== 'pause') { let d = waitBody(dt) ? 0 : dt; while (d > 1e-4) { const s = Math.min(d, 1 / 50); sim(s); d -= s; } hud(dt); if (setup) stepSetup(dt); } fresh();
}
if (test) window.G = { checkRider, trouble, picker, look, rider, openPick, life, ren, sim, hud, fresh, stepSetup, waitBody, get setup() { return setup; }, play, finish, home, get r() { return r; }, wave, cam, get mode() { return mode; }, pos }; else requestAnimationFrame(loop);
fresh(); $('#load').remove(); document.body.classList.add('ready');
