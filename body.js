// 用身體玩：鏡頭畫面只在這台裝置上算出骨架，不會傳出去。
const IDX = { sL: 11, sR: 12, wL: 15, wR: 16, hL: 23, hR: 24 }, BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const base = new URL('./pose/', import.meta.url).href;
export const body = { on: false, seen: false, ready: false, steer: 0, crouch: false, stall: false, calib: 0, depth: 0, zone: '', lost: 0 };
let lm, vid, stream, raf, last = 0, N = null, lastT = -1;
export async function startBody(canvas, say) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
  say('請允許使用鏡頭');
  stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
  try {
    vid = document.createElement('video'); vid.playsInline = true; vid.muted = true; vid.srcObject = stream; await vid.play();
    if (!lm) {
      say('準備中，第一次要下載約 15 MB');
      const { PoseLandmarker } = await import('./pose/vision.js');
      const files = { wasmLoaderPath: base + 'loader.js', wasmBinaryPath: base + 'engine.wasm' };
      const res = await fetch(base + 'model.wasm'); if (!res.ok) throw new Error('model ' + res.status); const modelAssetBuffer = new Uint8Array(await res.arrayBuffer());
      const opt = delegate => ({ baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
      try { lm = await PoseLandmarker.createFromOptions(files, opt('GPU')); } catch { lm = await PoseLandmarker.createFromOptions(files, opt('CPU')); }
    }
  } catch (e) { stopBody(); throw e; }
  N = null; Object.assign(body, { on: true, ready: false, seen: false, calib: 0, depth: 0, lost: 0, zone: MISS }); canvas.width = 480; canvas.height = Math.round(480 * (vid.videoHeight || 480) / (vid.videoWidth || 640)); const c = canvas.getContext('2d');
  const loop = now => {
    if (!body.on) return; raf = requestAnimationFrame(loop); if (now - last < 33 || vid.currentTime === lastT || vid.readyState < 2) return; const dt = Math.min(.3, (now - last) / 1000); last = now; lastT = vid.currentTime;
    let r; try { r = lm.detectForVideo(vid, now); } catch { return; } read(r.landmarks?.[0], dt, canvas.width / canvas.height); draw(r.landmarks?.[0], c, canvas);
  };
  raf = requestAnimationFrame(loop);
}
export function stopBody() { body.on = body.seen = body.ready = false; body.steer = 0; body.crouch = body.stall = false; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); stream = null; }
export function recalibrate() { N = null; body.ready = false; body.calib = 0; body.depth = 0; body.crouch = false; }
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), MISS = '看不到你，站到畫面中間';
let farT = 0;
// p 是 33 個骨架點（0～1），dt 秒，as 畫面寬高比
export function read(p, dt, as) {
  const vis = i => p[i].visibility ?? 1, inside = i => p[i].y < 1.02 && p[i].y > -.02;
  if (!p || !(vis(11) >= .5 && vis(12) >= .5) || ![0, 11, 12, 15, 16, 23, 24, 27, 28].every(i => Number.isFinite(p[i].x + p[i].y))) {
    body.seen = false; body.lost += dt; body.zone = MISS; body.steer *= .8; body.stall = false;
    if (body.depth < .3 || body.lost > 2.5) { body.crouch = false; body.depth = 0; } // 蹲到出鏡頭時，先當作還蹲著
    if (!body.ready) { N = null; body.calib = 0; } return;
  }
  body.seen = true; body.lost = 0;
  const X = i => (1 - p[i].x) * as, Y = i => p[i].y, m = (f, a, b) => (f(a) + f(b)) / 2;
  const sx = m(X, 11, 12), sy = m(Y, 11, 12), hips = Math.min(vis(23), vis(24)) > .5 && inside(23) && inside(24), hx = m(X, 23, 24), hy = m(Y, 23, 24), nose = Math.hypot(X(0) - sx, Y(0) - sy);
  const tor = hips ? Math.hypot(sx - hx, sy - hy) : nose * 2, ang = hips ? Math.atan2(sx - hx, hy - sy) : 0;
  const legs = hips && Math.min(vis(27), vis(28)) > .5 && inside(27) && inside(28) ? m(Y, 27, 28) - hy : 0;
  body.zone = Y(0) < .05 ? '頭快出畫面了，退後一點' : !hips ? '再退後一點，要看得到腰' : sy + tor * .75 > .93 ? '再退後一點，不然蹲下去會看不到' : sx < as * .22 ? '往右站一點' : sx > as * .78 ? '往左站一點' : tor < .13 ? '太遠了，靠近一點' : '';
  if (!body.ready) { // 站在範圍內、站穩一秒，才拿來當基準
    if (body.zone && !body.loose) { N = null; body.calib = 0; return; }
    if (N && (Math.abs(sx - N.sx) > tor * .25 || Math.abs(sy - N.sy) > tor * .15)) N = null;
    N ||= { t: 0, k: 0, sx: 0, sy: 0, ang: 0, tor: 0, legs: 0, hips }; const k = N.k++; N.t += dt;
    for (const [a, v] of [['sx', sx], ['sy', sy], ['ang', ang], ['tor', tor], ['legs', legs]]) N[a] = (N[a] * k + v) / (k + 1);
    body.calib = Math.min(1, N.t / 1.1); if (N.t >= 1.1 && N.k >= 5) body.ready = true; return;
  }
  const side = (sx - N.sx) / N.tor, raw = (hips && N.hips ? (ang - N.ang) / .3 : side * 1.6) + cl(side, -.6, .6) * .5, dz = Math.abs(raw) < .12 ? 0 : raw - Math.sign(raw) * .12;
  body.steer = (Number.isFinite(body.steer) ? body.steer : 0) * .5 + (Number.isFinite(dz) ? cl(dz, -1, 1) : 0) * .5;
  // 蹲低：肩膀下降，或腿變短，哪個明顯就用哪個。1 = 一定算蹲
  const drop = (sy - N.sy) / N.tor, tilt = 1 - Math.cos(ang - N.ang), fold = legs && N.legs > N.tor * .8 ? 1 - legs / N.legs : 0;
  const want = cl(Math.max((drop - tilt) / .24, fold / .2), 0, 1.6); body.depth += (want - body.depth) * .6; body.crouch = body.depth > (body.crouch ? .55 : .85);
  body.stall = Y(15) < sy - tor * .15 && Y(16) < sy - tor * .15 && vis(15) > .4 && vis(16) > .4;
  if (Math.abs(drop) < .1 && Math.abs(body.steer) < .3) { N.sx += (sx - N.sx) * .004; N.sy += (sy - N.sy) * .004; } // 站直時才慢慢跟上站的位置
  farT = hips && N.hips && Math.abs(tor / N.tor - 1) > .35 && body.depth < .5 ? farT + dt : 0; if (farT > 1.5) { farT = 0; recalibrate(); } // 明顯走近或走遠，重新對準
}
function draw(p, c, canvas) {
  const w = canvas.width, h = canvas.height; c.save(); c.translate(w, 0); c.scale(-1, 1); try { c.drawImage(vid, 0, 0, w, h); } catch { } c.restore();
  const col = !body.seen ? '#ff5a3c' : body.zone ? '#ffb02e' : '#5fe08a'; c.lineCap = c.lineJoin = 'round';
  if (body.ready && N) { c.setLineDash([14, 12]); c.lineWidth = 4; c.strokeStyle = body.crouch ? '#5fe08a' : '#ffffffd0'; const y = (N.sy + N.tor * .22) * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); c.setLineDash([]); }
  if (p && body.seen) { const v = i => p[i].visibility ?? 1, line = () => { for (const [a, b] of BONES) { if (v(a) < .4 || v(b) < .4) continue; c.beginPath(); c.moveTo((1 - p[a].x) * w, p[a].y * h); c.lineTo((1 - p[b].x) * w, p[b].y * h); c.stroke(); } }; c.strokeStyle = '#0d2a45b0'; c.lineWidth = w * .032; line(); c.strokeStyle = body.crouch ? '#ffd24d' : '#fff4dc'; c.lineWidth = w * .018; line(); c.beginPath(); c.arc((1 - p[0].x) * w, p[0].y * h, w * .032, 0, 7); c.stroke(); }
  c.strokeStyle = col; c.lineWidth = w * .035; c.strokeRect(0, 0, w, h);
}
