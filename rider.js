// 人物的骨架、身體和板子。沒有模型檔：身體是一圈一圈連起來的皮，每格照關節位置重算，所以手肘和膝蓋是順的。
// 長相和衣服在 people.js。
import * as T from './three.js';
import { mix, sm } from './wave.js';
import { boardMap, makeBoard, makeFit, makeFoot, makeHand, makeHat, makeHead, skinTorso, tails } from './people.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0);
/* 皮：nr 圈、每圈 ns 點。side × front 決定方向；df 是前面的厚度、db 是後面的 */
function tube(mat, nr, ns = 18) {
  const g = new T.BufferGeometry(), n = nr * (ns + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), uv = new Float32Array(n * 2), I = [], cs = [], sn = [];
  for (let j = 0; j <= ns; j++) { cs.push(-Math.cos(j / ns * Math.PI * 2)); sn.push(Math.sin(j / ns * Math.PI * 2)); }
  for (let i = 0; i < nr; i++) for (let j = 0; j <= ns; j++) { const k = i * (ns + 1) + j; uv[k * 2] = j / ns; uv[k * 2 + 1] = i / (nr - 1); if (i && j < ns) { const a = k - ns - 1; I.push(a, a + 1, k, a + 1, k + 1, k); } }
  g.setAttribute('position', new T.BufferAttribute(P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(N, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(I);
  const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false;
  return { mesh, nr, ring(i, c, s, f, w, df, db, flap = 0, t = 0) { let o = i * (ns + 1) * 3; for (let j = 0; j <= ns; j++, o += 3) { const a = cs[j], b = sn[j], e = flap ? flap * Math.sin(j / ns * Math.PI * 6 + t * 13 + i * .9) : 0, x = b * (w + e), y = a * ((a > 0 ? df : db) + e), p = b / w, q = a / (a > 0 ? df : db), l = 1 / Math.hypot(p, q); P[o] = c.x + s.x * x + f.x * y; P[o + 1] = c.y + s.y * x + f.y * y; P[o + 2] = c.z + s.z * x + f.z * y; N[o] = (s.x * p + f.x * q) * l; N[o + 1] = (s.y * p + f.y * q) * l; N[o + 2] = (s.z * p + f.z * q) * l; } }, done() { g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; } };
}
// 尺寸表：[位置, 半寬, 前厚, 後厚]，中間用平滑曲線補
const size = K => x => { let i = 0; while (i < K.length - 2 && K[i + 1][0] < x) i++; const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], t = Math.min(1, Math.max(0, (x - b[0]) / h)), t2 = t * t, t3 = t2 * t; return [1, 2, 3].map(k => { const m0 = (c[k] - a[k]) / (c[0] - a[0]) * h, m1 = (d[k] - b[k]) / (d[0] - b[0]) * h; return Math.max(.004, (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1); }); };
const TORSO = size([[0, .05, .04, .045], [.2, .118, .075, .09], [.6, .152, .1, .125], [1, .154, .102, .118], [1.35, .132, .096, .096], [1.65, .15, .106, .108], [2, .178, .122, .122], [2.25, .184, .11, .12], [2.5, .152, .082, .1], [2.72, .094, .062, .076], [2.92, .056, .052, .058], [3.2, .05, .05, .052], [3.6, .05, .05, .052]]);
const LEG = size([[-.1, .03, .03, .03], [-.03, .09, .09, .1], [.1, .096, .1, .106], [.3, .078, .084, .078], [.46, .056, .062, .054], [.53, .054, .06, .052], [.68, .055, .047, .066], [.85, .037, .037, .042], [1, .033, .037, .038]]);
const ARM = size([[-.13, .018, .018, .018], [-.07, .052, .052, .052], [.06, .067, .066, .066], [.2, .055, .058, .056], [.42, .042, .043, .042], [.52, .041, .042, .043], [.66, .045, .041, .044], [.86, .031, .027, .029], [1, .027, .022, .023]]);
// 會飄的東西：圍巾、領帶、頭髮。w 給寬度，flat 是厚度（圓的就不給）
function chain(mat, n, seg, w, flat, o = {}) {
  const p = [...Array(n)].map(() => V()), old = p.map(() => V()), tb = tube(mat, n, flat ? 8 : 12), s = V(), f = V(), d = V(), wv = V(); let fresh = true;
  return { mesh: tb.mesh, step(root, dt, t, speed) {
    if (fresh || root.distanceTo(p[0]) > 6) { p.forEach((q, i) => { q.set(root.x - i * seg, root.y, root.z); old[i].copy(q); }); fresh = false; }
    const h = Math.min(dt, .03), k = o.wind ?? 9; wv.set(-speed * .9, (1.1 + Math.sin(t * 7) * 1.5) * (o.lift ?? 1), 1.2 + Math.cos(t * 5.1) * 2.2); d.copy(root).sub(p[0]); p[0].copy(root);
    for (let i = 1; i < n; i++) { const q = p[i], a = old[i].add(d); q.add(d); s.copy(q).sub(a).multiplyScalar(.93); a.copy(q); q.add(s).addScaledVector(wv, h * h * k); q.y -= (o.g ?? 5) * h * h; if (flat) q.z += Math.sin(t * 11 - i * .8) * .012 * (n > 9 ? 1 : .4); }
    for (let r = 0; r < 4; r++) for (let i = 1; i < n; i++) { s.copy(p[i]).sub(p[i - 1]); const L = s.length() || 1; p[i].copy(p[i - 1]).addScaledVector(s, seg / L); }
    for (let i = 0; i < n; i++) { d.copy(p[Math.min(n - 1, i + 1)]).sub(p[Math.max(0, i - 1)]).normalize(); const tw = flat ? Math.sin(t * 6 - i * .6) * .5 : 0; s.set(0, Math.cos(tw), Math.sin(tw)).addScaledVector(d, -s.dot(d)).normalize(); f.crossVectors(d, s); const e = i === n - 1 ? .5 : 1; tb.ring(i, p[i], s, f, w(i) * e, flat || w(i) * e, flat || w(i) * e); } tb.done();
  } };
}
export const trouble = []; // 出過的錯，畫不出人物時顯示給玩家截圖
export function makeRider(scene) {
  const g = new T.Group(); scene.add(g);
  const M = { deck: new T.MeshStandardMaterial({ roughness: .38 }), fin: new T.MeshStandardMaterial({ color: '#1f6f8a', roughness: .4 }) };
  // 板子
  const board = new T.Group(); g.add(board); board.add(new T.Mesh(makeBoard(), M.deck));
  for (const [x, z] of [[-.72, .16], [-.72, -.16], [-.88, 0]]) { const f = new T.Mesh(new T.ConeGeometry(.07, .17, 4), M.fin); f.scale.z = .2; f.rotation.x = Math.PI; f.position.set(x, -.08, z); board.add(f); }
  // 身體：換人或換衣服時整個重做
  const body = new T.Group(); g.add(body); let B = null, sig = '';
  // 新的做好了才丟掉舊的；中途出錯就把舊的放回去，不會只剩板子
  function setLook(p, fit) {
    const key = p.id + fit; if (key === sig) return; const old = B, kids = [...body.children]; body.clear(); old?.loose.forEach(o => scene.remove(o.mesh));
    try { build(p, fit); sig = key; old?.trash.forEach(x => x.dispose()); if (plain) simple(); }
    catch (e) { trouble.push('做人物 ' + e.message); body.clear(); if (!old) throw e; kids.forEach(o => body.add(o)); B = old; old.loose.forEach(o => scene.add(o.mesh)); }
  }
  // 顯示卡畫不出正常材質時改用最簡單的
  let plain = false; const simple = () => { plain = true; const f = o => { if (!o.isMesh || o.material.isMeshBasicMaterial) return; const m = o.material; o.material = new T.MeshBasicMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, alphaTest: m.alphaTest, side: m.side }); B.trash.push(o.material); }; body.traverse(f); B.loose.forEach(o => f(o.mesh)); };
  // 真的畫一次小圖，數一數身體有沒有出現在畫面上。回傳 [身體的形狀, 身體加材質] 佔了幾格
  let probe; function check(ren) {
    probe ||= { rt: new T.WebGLRenderTarget(48, 48), cam: new T.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, .1, 20), px: new Uint8Array(48 * 48 * 4), m: new T.MeshBasicMaterial(), s: new T.Scene() };
    const { rt, cam, px, m, s } = probe, home = body.parent, col = ren.getClearColor(new T.Color()), al = ren.getClearAlpha(), out = []; g.updateMatrixWorld(true); const c = body.localToWorld(V(0, .9, 0)); cam.position.copy(c).add(V(0, 0, 8)); cam.lookAt(c); cam.updateMatrixWorld();
    const hold = new T.Group(); hold.matrixAutoUpdate = false; hold.matrix.copy(home.matrixWorld); s.add(hold); hold.add(body); ren.setClearColor(0, 0); ren.setRenderTarget(rt);
    for (const mm of [m, null]) { s.overrideMaterial = mm; ren.clear(); ren.render(s, cam); ren.readRenderTargetPixels(rt, 0, 0, 48, 48, px); let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 9) n++; out.push(n); }
    ren.setRenderTarget(null); ren.setClearColor(col, al); home.add(body); s.remove(hold); return out;
  }
  function build(p, fit) {
    const F = makeFit(p, fit), h = p.shape, L = h.limb || 1, trash = [], keep = (o, to = body) => { trash.push(o.geometry, o.material); if (o.material.map) trash.push(o.material.map); to.add(o); return o; };
    const skin = new T.MeshStandardMaterial({ color: p.skin, roughness: .62 }), vc = (r = .62) => new T.MeshStandardMaterial({ vertexColors: true, roughness: r }), solid = (g, r) => keep(new T.Mesh(g, vc(r))), wrap = (m, n, s) => { const t = tube(m, n, s); keep(t.mesh); return t; };
    const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), torsoR = x => { const [w, f, b] = TORSO(x); return [w * (x < 1.1 ? mix(h.hi || 1, h.wa || 1, sm(.7, 1.1, x)) : mix(h.wa || 1, h.sh || 1, sm(1.4, 2, x)) * (x > 2.7 ? .94 : 1)), f * (h.sh || 1) ** .5 + (h.bust || 0) * bump(x, 1.92, .26) + (h.belly || 0) * bump(x, 1.3, .42), b * (h.sh || 1) ** .5]; };
    const tr = [], add = (t, lo, hi, inf, o = {}) => { const R = []; for (let i = 0; i < t.nr; i++) { const x = mix(lo, hi, i / (t.nr - 1)), q = torsoR(x), q2 = torsoR(x - .085), r = q.map((v, k) => inf && x > 1.9 ? Math.max(v, q2[k]) : v), e = inf + (o.flare || 0) * sm(lo + .75, lo, x); R.push([x, r[0] + e, r[1] + e, r[2] + e, (o.flap || 0) * sm(lo + .8, lo, x)]); } tr.push({ t, R }); };
    add(wrap(new T.MeshStandardMaterial({ map: skinTorso(p), roughness: .62 }), 40, 30), 0, 3.6, 0); if (F.top) add(wrap(F.top.m, 30, 34), F.top.lo, F.top.hi, F.top.inf, F.top); add(wrap(F.seat.m, 14, 30), F.seat.lo, F.seat.hi, F.seat.inf); if (F.sash) add(wrap(new T.MeshStandardMaterial({ color: F.sash, roughness: .8 }), 6, 30), .98, 1.24, .037);
    const limbs = (size, q, nr) => [0, 1].map(() => { const l = [], one = (m, n, lo, hi, inf, o = {}) => { const t = wrap(m, n), R = []; for (let i = 0; i < n; i++) { const x = mix(lo, hi, i / (n - 1)), r = size(x), e = inf * (o.flare !== undefined ? sm(lo, .06, x) * .5 + .5 : 1) + (o.flare || 0) * sm(hi - .3, hi, x); R.push([x, r[0] * L + e, r[1] * L + e, r[2] * L + e, (o.flap || 0) * sm(hi - .35, hi, x)]); } l.push({ t, R }); }; one(skin.clone(), nr, size === LEG ? -.1 : -.13, 1, 0); if (q) one(q.m.clone(), Math.round(10 + q.to * 16), size === LEG ? -.03 : -.1, q.to, q.inf, q); return l; });
    const legs = limbs(LEG, F.leg, 30), arms = limbs(ARM, F.sleeve, 26);
    const feet = [0, 1].map(() => solid(makeFoot(p, F.foot, F.sole), F.foot === 'shoe' ? .28 : .62)), hands = [1, -1].map(d => solid(makeHand(p, d)));
    const headG = new T.Group(); body.add(headG); keep(new T.Mesh(makeHead(p, !!F.hat), vc(.6)), headG); headG.scale.setScalar(h.head);
    if (F.hat) { const o = keep(new T.Mesh(makeHat(), vc(.9)), headG); o.material.side = T.DoubleSide; o.position.set(-.012, p.style === 'afro' ? .1 : .088, 0); o.rotation.z = -.1; o.scale.setScalar(p.kid ? .88 : 1); }
    const loose = [], fly = (at, on, ...a) => { const c = chain(...a); trash.push(c.mesh.geometry, c.mesh.material); scene.add(c.mesh); loose.push({ mesh: c.mesh, step: c.step, at, on }); }, k = h.k;
    if (F.scarf) { const m = c => new T.MeshStandardMaterial({ color: c, roughness: .8 }); add(wrap(m(F.scarf), 7, 24), 2.66, 3.02, .026); fly([-.03, .02, .02], 'neck', m(F.scarf), 14, .095 * k, i => (.045 + .035 * i / 14) * k, .007); }
    if (F.tie) fly([0, .1, -.172], 'tie', new T.MeshStandardMaterial({ color: F.tie, roughness: .7 }), 7, .05 * k, i => (i === 6 ? .008 : .02 + i * .0035) * k, .005, { g: 9, wind: 5 });
    for (const [at, n, seg, w] of tails(p)) fly(at, 'head', new T.MeshStandardMaterial({ color: p.hair, roughness: .7 }), n, seg * k * h.head, i => w(i) * k * h.head, 0, { g: 11, wind: 5, lift: .3 });
    M.deck.map?.dispose(); M.deck.map = boardMap(p); M.deck.needsUpdate = true; body.scale.setScalar(k); B = { p, h, L, tr, legs, arms, feet, hands, headG, loose, trash, lift: F.foot === 'bare' ? .004 : .014 }; loose.forEach(o => { o.mesh.visible = g.visible; });
  }
  // 影子
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const c = sc.getContext('2d'), r = c.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(6,34,60,.55)'); r.addColorStop(1, 'rgba(6,34,60,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }
  const shadow = new T.Mesh(new T.PlaneGeometry(2.6, 1.3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); shadow.renderOrder = 1; scene.add(shadow);

  // 沿著「起點、關節、終點」走，關節處磨圓
  const pa = V(), pb = V(), pc = V(), tn = V(), sd = V(), fr = V();
  const along = (a, k, b, s, out, tan) => { const e = .13; if (s < .5 - e) { out.copy(a).lerp(k, s * 2); tan.copy(k).sub(a); } else if (s > .5 + e) { out.copy(k).lerp(b, s * 2 - 1); tan.copy(b).sub(k); } else { const t = (s - .5 + e) / (2 * e); pa.copy(a).lerp(k, 1 - 2 * e); pb.copy(k).lerp(b, 2 * e); out.copy(pa).multiplyScalar((1 - t) ** 2).addScaledVector(k, 2 * t * (1 - t)).addScaledVector(pb, t * t); tan.copy(k).sub(pa).multiplyScalar(1 - t).addScaledVector(pc.copy(pb).sub(k), t); } tan.normalize(); };
  const skinLimb = (l, a, k, b, pole, t) => { for (const { t: tb, R } of l) { for (let i = 0; i < tb.nr; i++) { const r = R[i]; along(a, k, b, r[0], W2, tn); fr.copy(pole).addScaledVector(tn, -pole.dot(tn)).normalize(); sd.crossVectors(fr, tn); tb.ring(i, W2, sd, fr, r[1], r[2], r[3], r[4], t); } tb.done(); } };
  const W2 = V(), cr = (p, i, t, out) => { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], t2 = t * t, t3 = t2 * t; return out.set(0, 0, 0).addScaledVector(a, -.5 * t3 + t2 - .5 * t).addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1).addScaledVector(c, -1.5 * t3 + 2 * t2 + .5 * t).addScaledVector(d, .5 * t3 - .5 * t2); };
  const ik = (a, b, l1, l2, pole) => { const d = b.clone().sub(a); let L = d.length(); const m = (l1 + l2) * .998; if (L > m) { b.copy(a).addScaledVector(d, m / L); d.copy(b).sub(a); L = m; } d.divideScalar(L); const k = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, k).addScaledVector(p, h); };
  const st = { c: .3, lean: 0, arms: 0, twist: 0, grab: 0, tube: 0, up: V(0, 1, 0), tumble: 0 }, inv = new T.Quaternion(), mt = new T.Matrix4(), fwd = V(), W = V(), k3 = (a, b, t) => a.lerp(b, t);
  // p: {pos, quat（板子）, up（世界座標中身體該立直的方向）, crouch, lean, air, spin, grab, tube, tumble, yell}
  const ok = Number.isFinite, num = (v, d = 0) => ok(v) ? v : d;
  function pose(p, dt, t) {
    dt = Math.max(0, num(dt)); for (const k of ['c', 'lean', 'grab', 'tube', 'arms', 'twist']) if (!ok(st[k])) { st[k] = 0; trouble.push('姿勢 ' + k); } if (!ok(st.up.x + st.up.y + st.up.z) || st.up.lengthSq() < .1) { st.up.set(0, 1, 0); trouble.push('姿勢 up'); }
    p = { ...p, crouch: num(p.crouch, .3), lean: num(p.lean), tube: num(p.tube), twist: num(p.twist) };
    const f = 1 - Math.exp(-dt * 11); st.c = mix(st.c, p.crouch, f); st.lean = mix(st.lean, p.lean, f); st.grab = mix(st.grab, p.grab, f); st.tube = mix(st.tube, p.tube, f * .6); st.arms = mix(st.arms, p.air ? 1 : 0, f); st.twist = mix(st.twist, p.twist || 0, f);
    g.position.copy(p.pos); g.quaternion.copy(p.quat); inv.copy(p.quat).invert(); W.copy(p.up).applyQuaternion(inv); if (W.y < .35) { W.y = .35; } W.normalize(); st.up.lerp(W, f).normalize();
    const u = st.up, c = Math.min(1, st.c), at = (h, x, z) => V(x, .1, 0).addScaledVector(u, h).add(V(0, 0, z)), wob = Math.sin(t * 5.3) * .015;
    const feet = [V(.36, .13, -.02), V(-.38, .12, .02)];
    const hip = at(mix(.82, .4, c), -.05 - .04 * c, .05 + .17 * c + wob), chestP = at(mix(1.27, .74, c), .03 + .08 * c, -.03 - .13 * c - st.lean * .1), headP = at(mix(1.62, 1.0, c), .09 + .13 * c, -.05 - .15 * c - st.lean * .12);
    const ax = V(Math.cos(st.twist + .35), 0, Math.sin(st.twist + .35)), a2 = V(1, 0, 0); fwd.crossVectors(u, ax).normalize();
    chestP.addScaledVector(fwd, B.h.hunch || 0); headP.addScaledVector(fwd, (B.h.hunch || 0) * 1.7);
    // 軀幹：胯下、骨盆、胸、頸根、頭
    const spine = [hip.clone().addScaledVector(u, -.13), hip, chestP, chestP.clone().lerp(headP, .52), headP], a0 = V(), a1 = V();
    for (const { t: tb, R } of B.tr) { for (let i = 0; i < tb.nr; i++) { const x = R[i][0], q = Math.min(3, Math.floor(x)); cr(spine, q, x - q, W2); cr(spine, q, Math.min(1, x - q + .05), a0); cr(spine, q, Math.max(0, x - q - .05), a1); tn.copy(a0).sub(a1).normalize(); sd.copy(a2).lerp(ax, sm(.9, 1.9, x)); fr.crossVectors(tn, sd).normalize(); sd.crossVectors(fr, tn).normalize(); tb.ring(i, W2, sd, fr, R[i][1], R[i][2], R[i][3], R[i][4], t); } tb.done(); }
    B.headG.position.copy(headP); B.headG.quaternion.setFromUnitVectors(Y, u.clone().lerp(Y, .4).normalize()); B.headG.rotateY(-st.lean * .35 + (p.look || 0)); if (p.nod) B.headG.rotateZ(p.nod);
    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1, hj = hip.clone().addScaledVector(a2, d * .088 * (B.h.hi || 1)).addScaledVector(u, -.03), an = feet[i].clone(), pole = V(d * .55, .1, -1).normalize();
      const kn = ik(hj, an, .43, .43, pole); skinLimb(B.legs[i], hj, kn, an, pole, t); const ft = B.feet[i]; ft.position.set(an.x, an.y + (B.lift || .012), an.z); ft.rotation.y = i ? .1 : -.35;
      const sw = B.h.sh || 1, sh = chestP.clone().addScaledVector(ax, d * .172 * sw).addScaledVector(u, .085), h = sh.clone();
      // 基本：前手指方向、後手平衡；騰空張開；鑽管時後手摸浪；抓板
      const base = i ? V(-.42, .04 + st.lean * .22, -.18) : V(.4, -.08 - st.lean * .2, -.3), air = i ? V(-.42, .36, .12) : V(.4, .4, -.1); h.add(k3(base, air, st.arms));
      if (!i) k3(h, V(.5, .62, -.1).add(V(0, 0, -.1)), st.tube * .5); else k3(h, chestP.clone().add(V(-.2, -.02, -.55)), st.tube);
      if (i) k3(h, V(-.08, .16, -.27), st.grab); else k3(h, chestP.clone().add(V(.35, .5, .1)), st.grab);
      h.y += Math.sin(t * 4 + i * 2) * .02; const ap = V(d * .3, -.8, .5).normalize(), el = ik(sh, h, .265, .25, ap); skinLimb(B.arms[i], sh, el, h, ap, t);
      const o = B.hands[i]; tn.copy(h).sub(el).normalize(); fr.set(0, 1, 0).addScaledVector(tn, -tn.y).normalize(); sd.crossVectors(tn, fr); mt.makeBasis(sd, tn, fr); o.quaternion.setFromRotationMatrix(mt); o.position.copy(h);
    }
    if (p.tumble > 0) { body.rotation.set(t * 5, t * 3, t * 6); body.position.set(0, .4, 0); board.position.set(-.8, .3 + Math.sin(t * 6) * .4, .8); board.rotation.set(t * 3, t * 2, t * 5); } else { body.rotation.set(0, 0, 0); body.position.set(0, .07 * (1 - B.h.k), 0); board.position.set(0, 0, 0); board.rotation.set(0, 0, 0); }
    g.updateMatrixWorld(true);
    for (const o of B.loose) { W2.fromArray(o.at); if (o.on === 'head') B.headG.localToWorld(W2); else { const c = o.at; W2.copy(o.on === 'neck' ? spine[3] : chestP).addScaledVector(ax, c[0]).addScaledVector(u, c[1]).addScaledVector(fwd, -c[2] + (o.on === 'tie' ? (B.h.belly || 0) * .5 : 0)); body.localToWorld(W2); } o.step(W2, dt, t, p.speed || 9); }
  }
  return { g, pose, shadow, setLook, check, simple };
}
