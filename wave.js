// 海浪：所有形狀都在一張表裡（崩潰程度 s × 剖面位置 u）。畫面（GPU）和物理（JS）讀同一張表，所以浪手永遠貼著看得到的水面。
// 座標：x 沿著浪走的方向，z 朝岸邊，y 向上。浪峰永遠在 z=0，單位公尺。
import * as T from './three.js';

// 每個形狀：[s, 背面, 浪唇上緣, 浪面（唇尖→浪底）, 前方平水]
const B = (h, a = 1) => [[-400, 0], [-70, 0], [-26, .3 * a], [-12, h * .34], [-5, h * .76]];
const SHAPES = [
  [0, B(2.9), [[0, 2.9], [.15, 2.9], [.3, 2.89], [.45, 2.86]], [[1.2, 2.72], [2.4, 2.3], [4, 1.55], [6, .75], [8.2, .25], [10.5, .03]], [[16, 0], [30, 0], [90, 0], [420, 0]]],
  [.5, B(4), [[0, 4], [.25, 4.04], [.5, 4.0], [.72, 3.88]], [[.98, 3.45], [1.28, 2.85], [1.85, 1.95], [2.9, 1.0], [4.5, .3], [6.6, -.05]], [[11, -.05], [26, 0], [90, 0], [420, 0]]],
  [.75, B(4.1), [[0, 4.1], [1.1, 4.32], [2.3, 4.12], [3.2, 3.5]], [[2, 3.66], [1.0, 3.1], [.72, 2.2], [1.25, 1.1], [2.9, .25], [5.2, -.1]], [[10, -.05], [26, 0], [90, 0], [420, 0]]],
  [1, B(4.1), [[0, 4.1], [2.4, 4.42], [4.9, 3.2], [6, -.15]], [[4.85, 2.85], [2.7, 3.85], [.8, 2.85], [.55, 1.35], [1.9, .25], [4.1, -.1]], [[10, -.05], [26, 0], [90, 0], [420, 0]]],
  [1.35, B(2.7), [[0, 2.7], [1.6, 2.85], [3.2, 2.4], [4.8, 1.6]], [[5.6, 1.2], [6.3, .88], [6.9, .62], [7.5, .4], [8.1, .2], [8.9, 0]], [[13, 0], [26, 0], [90, 0], [420, 0]]],
  [2, B(1.1, .6), [[0, 1.1], [2, 1.08], [4, .9], [6, .66]], [[7, .52], [8, .4], [9, .28], [10, .17], [11, .07], [12.5, 0]], [[17, 0], [30, 0], [90, 0], [420, 0]]],
];
const NS = 81, SMAX = 2, SEC = [30, 26, 62, 34]; // 每段的格數
export const NU = SEC.reduce((a, b) => a + b, 0) + 1;
export const U_TIP = SEC[0] + SEC[1], U_TROUGH = U_TIP + SEC[2], U_CREST = SEC[0];
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const mix = (a, b, t) => a + (b - a) * t;

const data = new Float32Array(NS * NU * 4);
function lerpPts(s) {
  let i = 0; while (i < SHAPES.length - 2 && SHAPES[i + 1][0] < s) i++;
  const A = SHAPES[i], C = SHAPES[i + 1], t = Math.min(1, Math.max(0, (s - A[0]) / (C[0] - A[0])));
  return [1, 2, 3, 4].map(k => A[k].map((p, j) => [mix(p[0], C[k][j][0], t), mix(p[1], C[k][j][1], t)]));
}
for (let si = 0; si < NS; si++) {
  const secs = lerpPts(si / (NS - 1) * SMAX), all = secs.flat();
  const starts = [0, 5, 8, 14]; // 每段起點在 all 的索引：背→峰、峰→唇尖、唇尖→浪底、浪底→前
  const ends = [5, 8, 14, all.length - 1];
  const out = [];
  secs.forEach((_, k) => {
    // 細切後依弧長重新取樣；背面和前方往浪的方向加密
    const fine = [];
    for (let i = starts[k]; i < ends[k]; i++) for (let j = 0; j < 24; j++) {
      const t = j / 24, P = n => all[Math.min(all.length - 1, Math.max(0, n))];
      const far = k === 0 && i < 1 || k === 3 && i > 15;
      fine.push(far ? [mix(P(i)[0], P(i + 1)[0], t), mix(P(i)[1], P(i + 1)[1], t)]
        : [0, 1].map(c => cr(P(i - 1)[c], P(i)[c], P(i + 1)[c], P(i + 2)[c], t)));
    }
    fine.push(all[ends[k]]);
    const L = [0]; for (let i = 1; i < fine.length; i++) L.push(L[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
    const tot = L[L.length - 1], n = SEC[k];
    let c = 0;
    for (let j = 0; j < n + (k === 3 ? 1 : 0); j++) {
      let f = j / n;
      if (k === 0) f = 1 - Math.pow(1 - f, 4); if (k === 3) f = Math.pow(f, 4);
      const w = f * tot; while (c < L.length - 2 && L[c + 1] < w) c++;
      const t = (w - L[c]) / Math.max(1e-6, L[c + 1] - L[c]);
      out.push([mix(fine[c][0], fine[c + 1][0], t), mix(fine[c][1], fine[c + 1][1], t)]);
    }
  });
  // 弧長以浪底為 0，往上（浪面方向）為正
  const arc = [0]; for (let i = 1; i < NU; i++) arc.push(arc[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  for (let i = 0; i < NU; i++) { const o = (si * NU + i) * 4; data[o] = out[i][0]; data[o + 1] = out[i][1]; data[o + 2] = arc[U_TROUGH] - arc[i]; data[o + 3] = 0; }
}
export const table = new T.DataTexture(data, NU, NS, T.RGBAFormat, T.FloatType);
table.minFilter = table.magFilter = T.NearestFilter; table.needsUpdate = true;

// 浪的狀態，main.js 每格更新
export const wave = { xb: 0, tube: 4, size: 1, amp: 1, t: 0 };
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export { sm, mix };
export function sAt(x) {
  const d = x - wave.xb;
  if (d >= 0) return d < 7 ? 1 - .5 * sm(-1.5, 7, d) / 1 + .5 * sm(-1.5, 7, 0) * (1 - d / 7) : .5 - .16 * sm(7, 26, d) - .34 * sm(22, 80, d);
  const e = -d - wave.tube;
  return e < 0 ? 1 : 1 + .35 * sm(0, 6, e) + .65 * sm(5, 45, e);
}
export const hAt = x => wave.size * (1 + .05 * Math.sin(x * .061) + .04 * Math.sin(x * .173 + 1.3));
const tmp = [0, 0, 0];
export function prof(x, u, out = tmp) { // u 是格子座標（可有小數）→ [z, y, 弧長]
  const s = Math.max(0, sAt(x)) / SMAX * (NS - 1), h = hAt(x), si = Math.min(NS - 2, Math.floor(s)), fs = s - si, ui = Math.min(NU - 2, Math.max(0, Math.floor(u))), fu = u - ui;
  const a = (si * NU + ui) * 4, b = a + NU * 4;
  for (let c = 0; c < 3; c++) out[c] = h * mix(mix(data[a + c], data[a + 4 + c], fu), mix(data[b + c], data[b + 4 + c], fu), fs);
  return out;
}
// 弧長 q → u（浪面段內）
export function uOf(x, q) { let lo = U_CREST, hi = U_TROUGH + 24; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; prof(x, m)[2] > q ? lo = m : hi = m; } return (lo + hi) / 2; }
export function point(x, q, v = new T.Vector3()) { const p = prof(x, uOf(x, q)); return v.set(x, p[1], p[0]); }
// 可以站的最高點：浪峰，或浪面開始變成天花板的地方
const QT = Float32Array.from({ length: NS }, (_, si) => { // 只跟崩潰程度有關，先算好
  const at = (u, c) => data[(si * NU + u) * 4 + c];
  for (let u = U_TROUGH; u > U_TIP; u--) if (at(u - 1, 0) - at(u, 0) > .15 * Math.abs(at(u - 1, 1) - at(u, 1)) && at(u, 1) > 1) return at(u, 2);
  return at(U_CREST + 13, 2);
});
export function qTop(x) { const s = Math.max(0, sAt(x)) / SMAX * (NS - 1), i = Math.min(NS - 2, Math.floor(s)); return hAt(x) * mix(QT[i], QT[i + 1], s - i); }
// 從上往下看，前側水面在 z 的高度與弧長（空中落水用）
export function surfaceAt(x, z) {
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let u = U_CREST; u < NU - 1; u++) { prof(x, u, a); prof(x, u + 1, b); if (a[0] <= z && b[0] > z) { const t = (z - a[0]) / (b[0] - a[0]); return [mix(a[1], b[1], t), mix(a[2], b[2], t)]; } }
  return [0, 0];
}

export const GLSL_WAVE = `
precision highp sampler2D;
uniform sampler2D uTab; uniform float uXb,uTube,uSize,uTime;
float sAt(float x){float d=x-uXb;
 if(d>=0.){ if(d<7.) return 1.-.5*smoothstep(-1.5,7.,d)+.5*smoothstep(-1.5,7.,0.)*(1.-d/7.); return .5-.16*smoothstep(7.,26.,d)-.34*smoothstep(22.,80.,d);}
 float e=-d-uTube; return e<0.?1.:1.+.35*smoothstep(0.,6.,e)+.65*smoothstep(5.,45.,e);}
float hAt(float x){return uSize*(1.+.05*sin(x*.061)+.04*sin(x*.173+1.3));}
vec3 prof(float x,float u){float s=max(0.,sAt(x))*${((NS - 1) / SMAX).toFixed(1)};float si=min(${NS - 2}.,floor(s)),fs=s-si,ui=clamp(floor(u),0.,${NU - 2}.),fu=u-ui;ivec2 i=ivec2(int(ui),int(si));
 return hAt(x)*mix(mix(texelFetch(uTab,i,0).xyz,texelFetch(uTab,i+ivec2(1,0),0).xyz,fu),mix(texelFetch(uTab,i+ivec2(0,1),0).xyz,texelFetch(uTab,i+ivec2(1,1),0).xyz,fu),fs);}
`;
export const NUc = NU;
