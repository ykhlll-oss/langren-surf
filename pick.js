// 選人物：自己的小攝影棚，人物站在板子上慢慢轉，左右拖可以自己轉
import * as T from './three.js';
import { makeRider } from './rider.js';
import { PEOPLE, FITS, fitName, makeHead } from './people.js';
const $ = s => document.querySelector(s), KEY = 'langren-look';
export const look = { p: PEOPLE[0], f: PEOPLE[0].fit };
try { const [a, b] = (localStorage.getItem(KEY) || '').split(':'), p = PEOPLE.find(x => x.id === a); if (p) { look.p = p; look.f = FITS.some(f => f.id === b) ? b : p.fit; } } catch { }
export const lookName = () => `${look.p.name}・${fitName(look.p, FITS.find(f => f.id === look.f))}`;
export function makePick(ren, calm, onChange) {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 60), sun = new T.DirectionalLight('#fff1dc', 2.5), rim = new T.DirectionalLight('#ffb08a', 1.3); sun.position.set(4, 5, -4); rim.position.set(-4, 3, 4); scene.add(new T.HemisphereLight('#fff6ea', '#d9b8a4', 2), sun, rim);
  { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#8f7fb8'); q.addColorStop(.45, '#f2a58f'); q.addColorStop(.72, '#ffdc9c'); q.addColorStop(.721, '#3d9aa6'); q.addColorStop(1, '#1d5f7d'); g.fillStyle = q; g.fillRect(0, 0, 4, 256); scene.background = new T.CanvasTexture(c); scene.background.colorSpace = T.SRGBColorSpace; }
  let rider = null, yaw = 0, vel = 0, drag = null, t = 0, queue = [], land = 0;
  const pos = new T.Vector3(), quat = new T.Quaternion(), up = new T.Vector3(0, 1, 0), who = $('#who'), wear = $('#wear');
  // 大頭貼：借主畫面畫一小格再拷貝出去，一格只畫一張
  const hs = new T.Scene(), hc = new T.PerspectiveCamera(15, 1, .1, 9); hs.background = new T.Color('#ffd9a0'); hs.add(new T.HemisphereLight('#fff6ea', '#e0b8a0', 2.1), sun.clone()); hc.position.set(1.35, .1, -.62); hc.lookAt(0, .012, 0);
  function thumb([p, cv]) {
    const m = new T.Mesh(makeHead(p, false), new T.MeshStandardMaterial({ vertexColors: true, roughness: .6 })), s = Math.min(192, ren.domElement.width, ren.domElement.height), pr = ren.getPixelRatio(), H = ren.domElement.height; hs.add(m); m.scale.setScalar(p.style === 'afro' ? .84 : .98);
    ren.setViewport(0, 0, s / pr, s / pr); ren.render(hs, hc); cv.width = cv.height = s; cv.getContext('2d').drawImage(ren.domElement, 0, H - s, s, s, 0, 0, s, s); ren.setViewport(0, 0, ren.domElement.width / pr, H / pr); hs.remove(m); m.geometry.dispose(); m.material.dispose();
  }
  const btn = (box, label, on) => { const b = document.createElement('button'), s = document.createElement('span'); s.textContent = label; b.type = 'button'; b.append(s); b.addEventListener('click', on); box.append(b); return b; };
  const people = PEOPLE.map(p => { const b = btn(who, p.name, () => choose(p, p.fit)), c = document.createElement('canvas'); c.width = c.height = 1; b.prepend(c); queue.push([p, c]); return b; }), fits = FITS.map(f => btn(wear, f.name, () => choose(look.p, f.id)));
  function choose(p, f) {
    look.p = p; look.f = f; try { localStorage.setItem(KEY, p.id + ':' + f); } catch { } rider.setLook(p, f); land = 1; paint(); onChange();
  }
  function paint() { people.forEach((b, i) => b.setAttribute('aria-pressed', PEOPLE[i] === look.p)); fits.forEach((b, i) => { b.setAttribute('aria-pressed', FITS[i].id === look.f); b.firstChild.textContent = fitName(look.p, FITS[i]); }); $('#name').textContent = look.p.name; $('#note').textContent = look.p.note; }
  $('#dice').addEventListener('click', () => { const pick = a => a[Math.random() * a.length | 0]; let p, f; do { p = pick(PEOPLE); f = pick(FITS).id; } while (p === look.p && f === look.f); choose(p, f); });
  const v = $('#view'); v.addEventListener('pointerdown', e => { if (document.body.dataset.mode === 'pick') { drag = e.clientX; v.setPointerCapture?.(e.pointerId); } }); v.addEventListener('pointermove', e => { if (drag !== null) { vel = (e.clientX - drag) * .012; yaw += vel; drag = e.clientX; } }); for (const k of ['pointerup', 'pointercancel']) v.addEventListener(k, () => { drag = null; });
  return {
    open() { if (!rider) { rider = makeRider(scene); rider.shadow.visible = false; } rider.setLook(look.p, look.f); yaw = 0; t = 0; paint(); },
    step(n) { const i = (PEOPLE.indexOf(look.p) + n + PEOPLE.length) % PEOPLE.length; choose(PEOPLE[i], PEOPLE[i].fit); },
    frame(dt) {
      if (queue.length) thumb(queue.shift());
      t += dt; land = Math.max(0, land - dt * 2.2); if (drag === null) { vel *= Math.exp(-dt * 4); yaw += vel * dt * 30; if (!calm && Math.abs(vel) < .002) yaw += Math.sin(t * .5) * dt * .16; }
      const k = Math.sin(land * Math.PI); pos.y = k * .16 + Math.sin(t * 1.7) * .02; quat.setFromEuler(new T.Euler(Math.sin(t * 1.3) * .04, 0, Math.sin(t * 1.7 + 1) * .05));
      rider.pose({ pos, quat, up, crouch: .16 + .1 * Math.sin(t * 1.7 + .6) + k * .45, lean: Math.sin(t * .9) * .25, air: false, grab: 0, tube: 0, tumble: 0, speed: 5 }, Math.max(dt, .001), t);
      const w = innerWidth, h = innerHeight, tall = w / h < 1, a = -.72 + yaw, y = .93, top = Math.max(120, $('.sheet.pick').getBoundingClientRect().top), D = tall ? Math.max(6.4, 3.3 * h / top) : 5.1; cam.aspect = w / h; cam.fov = tall ? 40 : 28; cam.position.set(Math.cos(a) * D, y + .55, Math.sin(a) * D); cam.lookAt(0, y, 0); const box = $('.sheet.pick').getBoundingClientRect(); tall ? cam.setViewOffset(w, h, 0, (h - box.top) / 2, w, h) : cam.setViewOffset(w, h, -box.right / 2, 0, w, h); cam.updateProjectionMatrix(); ren.render(scene, cam);
    },
  };
}
