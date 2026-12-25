// 聲音全部現場合成：海浪、風、撥弦小曲、音效。
let A, out, sea, seaF, wind, music, musF, muted = false, next = 0, step = 0, nb;
try { muted = localStorage.getItem('langren-mute') === '1'; } catch { }
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : .8, A.currentTime, .05); try { localStorage.setItem('langren-mute', muted ? '1' : '0'); } catch { } return muted; }
export function start() {
  if (A) { A.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; A = new AC(); A.resume();
  out = A.createGain(); out.gain.value = muted ? 0 : .8; const cp = A.createDynamicsCompressor(); out.connect(cp); cp.connect(A.destination);
  nb = A.createBuffer(1, A.sampleRate * 4, A.sampleRate); const d = nb.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = b * 5 + w * .12; }
  const loop = (type, f, q) => { const s = A.createBufferSource(); s.buffer = nb; s.loop = true; const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = A.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start(0, Math.random() * 3); return [g, fl]; };
  [sea, seaF] = loop('lowpass', 700, .4); [wind] = loop('bandpass', 1500, .6);
  music = A.createGain(); music.gain.value = .5; musF = A.createBiquadFilter(); musF.type = 'lowpass'; musF.frequency.value = 9000; music.connect(musF); musF.connect(out); next = A.currentTime + .1;
}
export const suspend = on => A && (on ? A.suspend() : A.resume());
const hz = n => 440 * 2 ** ((n - 69) / 12), cache = {};
function pluck(n, t, g) { // Karplus–Strong 撥弦
  const buf = cache[n] ||= (() => { const sr = A.sampleRate, N = Math.round(sr / hz(n)), L = Math.floor(sr * 1.3), b = A.createBuffer(1, L, sr), d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; for (let i = N; i < L; i++) d[i] = .4965 * (d[i - N] + d[i - N + 1]); for (let i = 0; i < 400; i++) d[L - 1 - i] *= i / 400; return b; })();
  const s = A.createBufferSource(), v = A.createGain(); s.buffer = buf; v.gain.value = g; s.connect(v); v.connect(music); s.start(t);
}
function tone(f, t, dur, g, type = 'sine', to = f, dest = out) { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .012); v.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(v); v.connect(dest); o.start(t); o.stop(t + dur + .02); }
function hiss(t, dur, g, f0, f1) { const s = A.createBufferSource(), v = A.createGain(), f = A.createBiquadFilter(); s.buffer = nb; f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(v); v.connect(out); s.start(t, Math.random() * 2); s.stop(t + dur); }
const CH = [[50, 57, 62, 66, 69], [47, 54, 62, 66, 71], [43, 55, 59, 62, 67], [45, 57, 61, 64, 69]], PAT = [0, 2, 3, 1, 4, 3, 2, 3], MEL = [74, 0, 76, 78, 0, 81, 0, 78, 76, 0, 74, 0, 71, 74, 0, 0, 74, 0, 71, 69, 0, 71, 0, 74, 76, 0, 73, 0, 76, 81, 0, 0];
// near 離崩浪多近、tube 在管內、v 速度、play 遊戲中
export function tick(near, tube, v, play) {
  if (!A || A.state !== 'running') return; const t = A.currentTime;
  sea.gain.setTargetAtTime(.16 + near * .3 + tube * .22, t, .15); seaF.frequency.setTargetAtTime(500 + near * 1500 - tube * 1150, t, .2); wind.gain.setTargetAtTime(Math.max(0, v - 7) * .011 * (1 - tube * .6), t, .2);
  musF.frequency.setTargetAtTime(tube > .5 ? 650 : 9000, t, .12); music.gain.setTargetAtTime(play ? .5 : .34, t, .4);
  const S = 60 / 104 / 2; if (next < t - 1) next = t + .05;
  while (next < t + .15) { const bar = Math.floor(step / 8) % 4, i = step % 8, c = CH[bar], sw = i % 2 ? S * .12 : 0; pluck(c[PAT[i]], next + sw, i % 4 ? .28 : .4); if (i === 0 || i === 5) tone(hz(c[0] - 12), next, .5, .16, 'triangle', hz(c[0] - 12), music); const m = MEL[step % 32]; if (play && m && Math.floor(step / 32) % 2) pluck(m, next + sw, .34); if (play && i % 2) hiss(next + sw, .05, .05, 6000, 7000); step++; next += S; }
}
export const sfx = {
  coin(n) { A && [0, 4].forEach((k, i) => tone(hz([74, 76, 78, 81, 83, 86, 88, 90][Math.min(7, n)] + k * 3), A.currentTime + i * .05, .35, .1)); },
  carve() { A && hiss(A.currentTime, .4, .3, 2600, 700); }, launch() { A && hiss(A.currentTime, .7, .28, 500, 3500); },
  land() { A && (hiss(A.currentTime, .5, .6, 1400, 300), tone(120, A.currentTime, .2, .3, 'sine', 50)); },
  trick() { A && [74, 78, 81, 86].forEach((n, i) => tone(hz(n), A.currentTime + i * .06, .4, .09, 'triangle')); },
  spit() { A && hiss(A.currentTime, 1.1, .8, 300, 4000); }, wipe() { A && (hiss(A.currentTime, 1.6, 1, 1800, 160), tone(180, A.currentTime, .6, .25, 'sine', 45)); },
  end() { A && [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => pluck(n, A.currentTime + i * .11, .6)); },
};
