// 浪人：斗笠、紅圍巾、黃板子。沒有模型檔，每格用關節位置直接擺姿勢。
import * as T from './three.js';
import { mix, sm } from './wave.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0);
export function makeRider(scene) {
  const g = new T.Group(); scene.add(g);
  const mat = (c, r = .75) => new T.MeshStandardMaterial({ color: c, roughness: r });
  const M = { skin: mat('#d9945f'), top: mat('#fff0d2'), trim: mat('#e2472f'), shorts: mat('#2b3a80'), hat: mat('#e8bd6a', .9), hat2: mat('#b98436', .9), hair: mat('#2a1c1c'), board: mat('#ffc62e', .32), rail: mat('#fff7e6', .35), stripe: mat('#e2472f', .35), fin: mat('#1f6f8a', .4), scarf: new T.MeshStandardMaterial({ color: '#ee3f2b', roughness: .8, side: T.DoubleSide }) };
  // 板子
  const board = new T.Group(); g.add(board);
  const outline = (w, L) => { const s = new T.Shape(); s.moveTo(-L, 0); s.bezierCurveTo(-L, w * .75, -L * .72, w * .95, -L * .2, w); s.bezierCurveTo(L * .35, w, L * .8, w * .62, L, 0); s.bezierCurveTo(L * .8, -w * .62, L * .35, -w, -L * .2, -w); s.bezierCurveTo(-L * .72, -w * .95, -L, -w * .75, -L, 0); return s; };
  const slab = (w, L, d, m, y) => { const e = new T.ExtrudeGeometry(outline(w, L), { depth: d, bevelEnabled: true, bevelSize: .025, bevelThickness: .022, bevelSegments: 3, curveSegments: 20 }); e.rotateX(-Math.PI / 2); const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + .17 * Math.pow(Math.max(0, x) / 1.05, 2.6) + .04 * Math.pow(Math.max(0, -x) / 1.05, 2)); } e.computeVertexNormals(); const o = new T.Mesh(e, m); o.position.y = y; board.add(o); };
  slab(.275, 1.06, .035, M.rail, 0); slab(.235, .98, .02, M.board, .035);
  slab(.03, .9, .012, M.stripe, .062);
  const patch = new T.Mesh(new T.CircleGeometry(.13, 28), M.stripe); patch.rotation.x = -Math.PI / 2; patch.position.set(.5, .115, 0); board.add(patch);
  for (const [x, z] of [[-.72, .16], [-.72, -.16], [-.88, 0]]) { const f = new T.Mesh(new T.ConeGeometry(.07, .17, 4), M.fin); f.scale.z = .2; f.rotation.x = Math.PI; f.position.set(x, -.08, z); board.add(f); }
  // 身體零件
  const sph = new T.SphereGeometry(1, 20, 14), body = new T.Group(); g.add(body);
  const ball = (m, r) => { const o = new T.Mesh(sph, m); o.scale.setScalar(r); body.add(o); return o; };
  const limb = (m, a, b) => { const o = new T.Mesh(new T.CylinderGeometry(b, a, 1, 14, 1), m); body.add(o); return o; };
  const put = (o, a, b) => { const d = b.clone().sub(a), L = d.length() || 1e-4; o.position.copy(a).addScaledVector(d, .5); o.scale.set(1, L, 1); o.quaternion.setFromUnitVectors(Y, d.divideScalar(L)); };
  const side = () => ({ th: limb(M.shorts, .1, .082), kn: ball(M.skin, .068), sh: limb(M.skin, .064, .043), ft: ball(M.skin, .06), hip: ball(M.shorts, .108), ua: limb(M.top, .068, .056), sho: ball(M.top, .078), el: ball(M.skin, .05), fa: limb(M.skin, .047, .036), ha: ball(M.skin, .055), cuff: ball(M.shorts, .087) });
  const S = [side(), side()];
  const pelvis = ball(M.shorts, .15), chest = ball(M.top, .2), belly = limb(M.top, .135, .17), sash = ball(M.trim, .15), neck = limb(M.skin, .05, .05), headG = new T.Group(); body.add(headG);
  const hb = (m, x, y, z, sx, sy, sz) => { const o = new T.Mesh(sph, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); headG.add(o); };
  hb(M.skin, 0, 0, 0, .118, .135, .11); hb(M.hair, -.03, .035, 0, .122, .125, .12); hb(M.hair, -.12, -.06, 0, .05, .11, .07); hb(M.skin, .116, -.012, 0, .024, .02, .02);
  for (const z of [-.045, .045]) hb(M.hair, .106, .016, z, .012, .018, .012);
  const hat = new T.Group(); headG.add(hat); hat.position.set(-.01, .085, 0); hat.rotation.z = -.1;
  const hp = []; for (let i = 0; i <= 10; i++) { const t = i / 10; hp.push(new T.Vector2(.36 * t + .004, .2 * (1 - Math.pow(t, .86)) - .015 * t)); }
  const cone = new T.Mesh(new T.LatheGeometry(hp, 40), new T.MeshStandardMaterial({ color: '#efc875', roughness: .9, side: T.DoubleSide })); hat.add(cone);
  for (const t of [.35, .68, 1]) { const r = new T.Mesh(new T.TorusGeometry(.36 * t, .0075, 6, 40), M.hat2); r.rotation.x = Math.PI / 2; r.position.y = .2 * (1 - Math.pow(t, .86)) - .013 * t; hat.add(r); }
  const scarfN = ball(M.scarf, .1); scarfN.scale.set(.1, .055, .1);
  // 圍巾：在世界座標飄
  const SN = 14, sp = [...Array(SN)].map(() => V()), so = [...Array(SN)].map(() => V()), sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 6), 3)); const si = []; for (let i = 1; i < SN; i++) { const a = i * 2; si.push(a - 2, a - 1, a, a - 1, a + 1, a); } sg.setIndex(si);
  const scarf = new T.Mesh(sg, M.scarf); scarf.frustumCulled = false; scene.add(scarf); let fresh = true;
  // 影子
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const c = sc.getContext('2d'), r = c.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(6,34,60,.55)'); r.addColorStop(1, 'rgba(6,34,60,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }
  const shadow = new T.Mesh(new T.PlaneGeometry(2.6, 1.3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); shadow.renderOrder = 1; scene.add(shadow);

  const ik = (a, b, l1, l2, pole) => { const d = b.clone().sub(a); let L = d.length(); const m = (l1 + l2) * .998; if (L > m) { b.copy(a).addScaledVector(d, m / L); d.copy(b).sub(a); L = m; } d.divideScalar(L); const k = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, k).addScaledVector(p, h); };
  const st = { c: .3, lean: 0, arms: 0, twist: 0, grab: 0, tube: 0, up: V(0, 1, 0), tumble: 0 }, inv = new T.Quaternion(), tq = new T.Quaternion(), W = V(), k3 = (a, b, t) => a.lerp(b, t);
  // p: {pos, quat（板子）, up（世界座標中身體該立直的方向）, crouch, lean, air, spin, grab, tube, tumble, yell}
  function pose(p, dt, t) {
    const f = 1 - Math.exp(-dt * 11); st.c = mix(st.c, p.crouch, f); st.lean = mix(st.lean, p.lean, f); st.grab = mix(st.grab, p.grab, f); st.tube = mix(st.tube, p.tube, f * .6); st.arms = mix(st.arms, p.air ? 1 : 0, f); st.twist = mix(st.twist, p.twist || 0, f);
    g.position.copy(p.pos); g.quaternion.copy(p.quat); inv.copy(p.quat).invert(); W.copy(p.up).applyQuaternion(inv); if (W.y < .35) { W.y = .35; } W.normalize(); st.up.lerp(W, f).normalize();
    const u = st.up, c = Math.min(1, st.c), at = (h, x, z) => V(x, .1, 0).addScaledVector(u, h).add(V(0, 0, z)), wob = Math.sin(t * 5.3) * .015;
    const feet = [V(.36, .13, -.02), V(-.38, .12, .02)];
    const hip = at(mix(.82, .4, c), -.05 - .04 * c, .05 + .17 * c + wob), chestP = at(mix(1.27, .74, c), .03 + .08 * c, -.03 - .13 * c - st.lean * .1), headP = at(mix(1.62, 1.0, c), .09 + .13 * c, -.05 - .15 * c - st.lean * .12);
    const ax = V(Math.cos(st.twist + .35), 0, Math.sin(st.twist + .35)), a2 = V(1, 0, 0);
    pelvis.position.copy(hip); pelvis.scale.set(.155, .12, .13); chest.position.copy(chestP); chest.scale.set(.205, .19, .145); put(belly, hip, chestP); sash.position.copy(hip).lerp(chestP, .2); sash.scale.set(.157, .05, .14);
    neck.position.copy(chestP).lerp(headP, .6); put(neck, chestP.clone().lerp(headP, .35), headP); scarfN.position.copy(chestP).lerp(headP, .5);
    headG.position.copy(headP); headG.quaternion.setFromUnitVectors(Y, u.clone().lerp(Y, .4).normalize()); headG.rotateY(-st.lean * .35 + (p.look || 0));
    S.forEach((s, i) => {
      const d = i ? -1 : 1, hj = hip.clone().addScaledVector(a2, d * .1), an = feet[i].clone();
      const kn = ik(hj, an, .44, .44, V(d * .55, .1, -1)); s.hip.position.copy(hj); s.cuff.position.copy(hj).lerp(kn, .93); put(s.th, hj, kn); s.kn.position.copy(kn); put(s.sh, kn, an); s.ft.position.set(an.x, an.y - .025, an.z - .05); s.ft.scale.set(.05, .038, .125); s.ft.rotation.y = i ? .1 : -.35;
      const sh = chestP.clone().addScaledVector(ax, d * .19).addScaledVector(u, .09), h = sh.clone();
      // 基本：前手指方向、後手平衡；騰空張開；鑽管時後手摸浪；抓板
      const base = i ? V(-.42, .04 + st.lean * .22, -.18) : V(.4, -.08 - st.lean * .2, -.3), air = i ? V(-.42, .36, .12) : V(.4, .4, -.1); h.add(k3(base, air, st.arms));
      if (!i) k3(h, V(.5, .62, -.1).add(V(0, 0, -.1)), st.tube * .5); else k3(h, chestP.clone().add(V(-.2, -.02, -.55)), st.tube);
      if (i) k3(h, V(-.08, .16, -.27), st.grab); else k3(h, chestP.clone().add(V(.35, .5, .1)), st.grab);
      h.y += Math.sin(t * 4 + i * 2) * .02; const el = ik(sh, h, .27, .26, V(d * .3, -.8, .5)); s.sho.position.copy(sh); put(s.ua, sh, el); s.el.position.copy(el); put(s.fa, el, h); s.ha.position.copy(h);
    });
    if (p.tumble > 0) { body.rotation.set(t * 5, t * 3, t * 6); body.position.set(0, .4, 0); board.position.set(-.8, .3 + Math.sin(t * 6) * .4, .8); board.rotation.set(t * 3, t * 2, t * 5); } else { body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); board.position.set(0, 0, 0); board.rotation.set(0, 0, 0); }
    g.updateMatrixWorld(true);
    // 圍巾
    const root = scarfN.getWorldPosition(V()); if (fresh || root.distanceTo(sp[0]) > 6) { sp.forEach((q, i) => { q.set(root.x - i * .1, root.y, root.z); so[i].copy(q); }); fresh = false; }
    const wind = V(-(p.speed || 9) * .9, 1.1 + Math.sin(t * 7) * 1.5, 1.2 + Math.cos(t * 5.1) * 2.2), h = Math.min(dt, .03), mv = root.clone().sub(sp[0]); sp[0].copy(root);
    for (let i = 1; i < SN; i++) { const q = sp[i], o = so[i].add(mv); q.add(mv); const nx = q.clone().sub(o).multiplyScalar(.93); o.copy(q); q.add(nx).addScaledVector(wind, h * h * 9).add(V(0, -5 * h * h, Math.sin(t * 11 - i * .8) * .012)); }
    for (let r = 0; r < 4; r++) for (let i = 1; i < SN; i++) { const d = sp[i].clone().sub(sp[i - 1]), L = d.length() || 1; sp[i].copy(sp[i - 1]).addScaledVector(d, .095 / L); }
    const a = sg.attributes.position; for (let i = 0; i < SN; i++) { const w = .045 + .035 * i / SN, q = sp[i], tw = Math.sin(t * 6 - i * .6) * .5; a.setXYZ(i * 2, q.x, q.y + w * Math.cos(tw), q.z + w * Math.sin(tw)); a.setXYZ(i * 2 + 1, q.x, q.y - w * Math.cos(tw), q.z - w * Math.sin(tw)); } a.needsUpdate = true; sg.computeVertexNormals();
  }
  return { g, pose, shadow, scarf };
}
