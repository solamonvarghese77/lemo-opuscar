// The Market Feeling — low-poly isometric market, vertical 1080×1920
import * as THREE from 'three';
import { clamp, seg, ss, eio, lerp, monotone } from '/core/lib.js';
import { DUR, T, VO, SKY, shotAt, BEAT } from './story.js';
import { makePost } from './post.js';
import { makeSea } from './sea.js';
import { buildWorld } from './world.js';

const W = innerWidth || 1080, H = innerHeight || 1920, QS = new URLSearchParams(location.search);
const SSAA = +(QS.get('ssaa') ?? 2);
document.getElementById('ov').width = W; document.getElementById('ov').height = H;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-5, 5, 9, -9, 1, 1600);
const post = makePost(renderer, scene, camera, W, H, { ssaa: SSAA, aoRadius: .6, aoScale: 1.5, aoThickness: 1 });
post.comp.res.value.set(W * SSAA, H * SSAA);
post.bloom.strength = .25; post.bloom.threshold = .95; post.bloom.radius = .55;

const sea = makeSea(scene);
const world = buildWorld(scene);

const hemi = new THREE.HemisphereLight('#eef6fb', '#c6b89c', 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff6e8', 2.6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);

const C = h => new THREE.Color(h);
const SK = SKY.map(k => ({ t: k[0], zen: C(k[1]), hor: C(k[2]), deep: C(k[3]), shal: C(k[4]), sun: C(k[5]), sunI: k[6], hs: C(k[7]), hg: C(k[8]), hI: k[9], el: k[10], az: k[11], night: k[12], sat: k[13] }));
function skyAt(t) {
  let i = 0; while (i < SK.length - 2 && t > SK[i + 1].t) i++;
  const a = SK[i], b = SK[i + 1], u = ss(seg(t, a.t, b.t)), o = {};
  for (const k of ['zen', 'hor', 'deep', 'shal', 'sun', 'hs', 'hg']) o[k] = a[k].clone().lerp(b[k], u);
  for (const k of ['sunI', 'hI', 'el', 'az', 'night', 'sat']) o[k] = lerp(a[k], b[k], u);
  return o;
}

// —— camera ——
const DEG = Math.PI / 180;
let CAM = {};
const ST = world.st, fwd = [Math.sin(ST.face), Math.cos(ST.face)];
function cam(t) {
  const [t0, t1, name] = shotAt(t), u = seg(t, t0, t1);
  let tg = [0, .8, 0], az = 45, el = 30, fh = 16, hzA = .18, hzB = .62, tiltF = .5, tiltB = .3;
  switch (name) {
    case 'click': tg = [0, 1.0, .05]; az = lerp(36, 41, u); el = 24; fh = lerp(4.6, 4.2, eio(u)); break;
    case 'alone': { const z = eio(seg(t, t0 + .15, t1 - .1)); tg = [0, lerp(1.0, .6, z), 0]; az = lerp(41, 46, u); el = lerp(24, 30, z); fh = 4.2 * Math.pow(30 / 4.2, z); break; }
    case 'bloom': tg = [.2, .9, 0]; az = lerp(46, 70, u); el = lerp(30, 32, u); fh = lerp(5.2, 7.8, eio(u)); break;
    case 'grow': { const z = eio(u); tg = [lerp(.2, -.3, z), .8, lerp(0, -.5, z)]; az = lerp(70, 38, u); el = lerp(32, 38, z); fh = lerp(7.8, 16.5, z); break; }
    case 'walk': { const F = world.famAt(Math.max(t, T.walk - .5)); const F2 = world.famAt(t - .35);
      tg = [lerp(F2.x, F.x, .5), 1.0, lerp(F2.z, F.z, .5)]; az = 52 + u * 6; el = 27; fh = lerp(6.4, 6.0, u); break; }
    case 'live': tg = [-.4, .8, -.6]; az = lerp(30, 36, u); el = 46; fh = lerp(13.5, 12.8, u); break;
    case 'counter': { const c = ST.c; tg = [c.x + fwd[0] * .55, 1.05, c.z + fwd[1] * .55]; az = ST.face / DEG - lerp(18, 26, u); el = 11; fh = lerp(3.4, 3.0, eio(u)); tg[1] = 1.15; tiltB = .26; break; }
    default: { const z = eio(seg(t, t0, t0 + 3)); tg = [-.3, lerp(1.0, .6, z), -.5]; az = lerp(40, 36, u); el = lerp(26, 22, z); fh = lerp(11, 16, z); hzA = .02; hzB = .4; }
  }
  const D = Math.max(300, fh * 3), ce = Math.cos(el * DEG);
  camera.position.set(tg[0] + D * ce * Math.sin(az * DEG), tg[1] + D * Math.sin(el * DEG), tg[2] + D * ce * Math.cos(az * DEG));
  camera.up.set(0, 1, 0); camera.lookAt(tg[0], tg[1], tg[2]);
  const fw = fh * W / H; camera.left = -fw / 2; camera.right = fw / 2; camera.top = fh / 2; camera.bottom = -fh / 2; camera.near = 1; camera.far = D + fh * 5 + 800; camera.updateProjectionMatrix();
  const cot = 1 / Math.tan(el * DEG);
  post.comp.camDist.value = D; post.comp.hz0.value = hzA * fh * cot; post.comp.hz1.value = hzB * fh * cot;
  post.tilt.fy.value = tiltF; post.tilt.band.value = tiltB;
  CAM = { tg, az, el, fh, name };
}

// —— 2D layer: subtitles and title ——
const ov = document.getElementById('ov'), g = ov.getContext('2d');
let DURS = {};
try { const r = await fetch('voices/dur.json'); if (r.ok) DURS = await r.json(); } catch (e) { }
const voDur = v => DURS[v.id] ?? v.text.length * .065;
const subSpan = v => { const i = VO.indexOf(v), nx = VO[i + 1]; let b = v.t + Math.max(1.8, voDur(v) + .6); if (nx) b = Math.min(b, nx.t - .05); return [v.t - .05, b]; };
window.SUBS = () => VO.map(v => { const [a, b] = subSpan(v); return { t0: +a.toFixed(3), t1: +b.toFixed(3), text: v.text }; });
function hexIcon(x, y, s, top) {
  const P = a => [x + Math.cos(a) * s, y + Math.sin(a) * s * .58];
  const pts = [0, 1, 2, 3, 4, 5].map(i => P(i * Math.PI / 3)), dy = s * .55;
  g.save();
  g.fillStyle = '#b88a5e'; g.beginPath(); g.moveTo(...pts[0]); g.lineTo(pts[0][0], pts[0][1] + dy); g.lineTo(pts[1][0], pts[1][1] + dy); g.lineTo(pts[2][0], pts[2][1] + dy); g.lineTo(pts[3][0], pts[3][1] + dy); g.lineTo(...pts[3]); g.closePath(); g.fill();
  g.fillStyle = '#9a7048'; g.beginPath(); g.moveTo(...pts[0]); g.lineTo(pts[0][0], pts[0][1] + dy); g.lineTo(pts[1][0], pts[1][1] + dy); g.lineTo(...pts[1]); g.closePath(); g.fill();
  g.fillStyle = top; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(x, y); g.lineTo(...pts[3]); g.lineTo(...pts[4]); g.lineTo(...pts[5]); g.closePath(); g.fill();
  g.restore();
}
const iconTop = t => t < T.open + 1 ? '#b9bcc2' : t < 37 ? '#93c96c' : t < 41 ? '#ffa860' : '#ffc676';
function spaced(text, x, track) {
  const ws = [...text].map(ch => g.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0) + track * (text.length - 1);
  let cx = x - tot / 2; const pos = []; [...text].forEach((ch, i) => { pos.push(cx); cx += ws[i] + track; }); return { pos, tot };
}
function wrap(text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > maxW && cur) { lines.push(cur); cur = w; } else cur = n; }
  if (cur) lines.push(cur); return lines;
}
const TITLE = ['THE MARKET', 'FEELING'], SUB = 'Shop in person. Feel the difference.';
const TY = [360, 470];
function titleBlock(t, t0) {
  g.save(); g.font = '600 96px "Josefin Sans"'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let n = 0;
  TITLE.forEach((line, li) => {
    const y = TY[li], { pos } = spaced(line, W / 2, 18);
    g.save(); g.beginPath(); g.rect(0, 0, W, y + 16); g.clip();
    [...line].forEach((ch, i) => {
      const s = t - (t0 + (n++) * .055); if (s < 0) return;
      const off = s < .28 ? 130 * Math.pow(1 - s / .28, 2) : -Math.sin((s - .28) * 14) * Math.exp(-(s - .28) * 8) * 12;
      g.shadowColor = 'rgba(30,30,70,.4)'; g.shadowBlur = 20; g.shadowOffsetY = 4; g.fillStyle = '#ffffff'; g.fillText(ch, pos[i], y + off);
    });
    g.restore();
    const wl = ss(seg(t, t0 + li * .4, t0 + li * .4 + .8)); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(W / 2 - 330 * wl, y + 24); g.lineTo(W / 2 + 330 * wl, y + 24); g.stroke();
  });
  g.font = '300 42px "Josefin Sans"'; g.fillStyle = '#fffaf2'; g.shadowColor = 'rgba(30,30,70,.45)'; g.shadowBlur = 12;
  g.globalAlpha = ss(seg(t, t0 + 1.3, t0 + 1.9));
  const { pos } = spaced(SUB, W / 2, 3); [...SUB].forEach((ch, i) => g.fillText(ch, pos[i], 570));
  g.restore();
}
window.TEXTS = t => {
  if (t < T.title) return [];
  const full = T.title + 17 * .055 + .4;
  return t >= full ? [{ id: 'title', text: TITLE.join(' '), x0: 120, y0: 260, x1: W - 120, y1: 500 }, ...(t >= T.title + 1.9 ? [{ id: 'sub', text: SUB, x0: 120, y0: 530, x1: W - 120, y1: 590 }] : [])] : [];
};
function hud(t) {
  g.clearRect(0, 0, W, H);
  if (QS.get('nohud')) return;
  if (t >= T.title) titleBlock(t, T.title);
  const v = VO.find(v => { const [a, b] = subSpan(v); return t >= a && t < b; });
  if (v) {
    const [a, b] = subSpan(v), al = ss(seg(t, a, a + .18)) * (1 - ss(seg(t, b - .2, b)));
    g.save(); g.globalAlpha = al; g.font = '600 50px Quicksand'; g.textBaseline = 'middle'; g.textAlign = 'center';
    const lines = wrap(v.text, 860), y0 = H - 360 - (lines.length - 1) * 33;
    const tw = Math.max(...lines.map(l => g.measureText(l).width));
    hexIcon(W / 2, y0 - 72, 20, iconTop(t));
    g.shadowColor = 'rgba(15,25,45,.6)'; g.shadowBlur = 16; g.shadowOffsetY = 2; g.fillStyle = '#fffdf8';
    lines.forEach((l, i) => g.fillText(l, W / 2, y0 + i * 66));
    g.restore();
  }
}

// —— render ——
function render(t) {
  const sk = skyAt(t);
  cam(t);
  const night = sk.night, amp = 1;
  sea.U.uTime.value = t; sea.U.uAmp.value = amp; sea.U.uDeep.value.copy(sk.deep); sea.U.uShal.value.copy(sk.shal);
  hemi.color.copy(sk.hs); hemi.groundColor.copy(sk.hg); hemi.intensity = sk.hI;
  const se = sk.el * DEG, sa = sk.az * DEG;
  sun.color.copy(sk.sun); sun.intensity = sk.sunI;
  sun.target.position.set(0, 0, 0); sun.position.set(Math.cos(se) * Math.sin(sa) * 60, Math.sin(se) * 60, Math.cos(se) * Math.cos(sa) * 60);
  post.comp.zen.value.copy(sk.zen); post.comp.hor.value.copy(sk.hor);
  post.comp.stars.value = 0; post.comp.time.value = t;
  const gd = post.grade;
  gd.sat.value = sk.sat; gd.contrast.value = lerp(.06, .1, night); gd.lift.value.setRGB(.018, .016, lerp(.024, .04, night));
  gd.vig.value = lerp(.14, .26, night);
  post.bloom.strength = lerp(.22, .45, night);
  { const f = new THREE.Vector3(); camera.getWorldDirection(f); const fl = Math.hypot(f.x, f.z) || 1; sea.U.uFwd.value.set(f.x / fl, f.z / fl); sea.U.uTgt.value.set(CAM.tg[0], CAM.tg[2]); sea.U.uSpanF.value = CAM.fh / Math.tan(CAM.el * DEG) * .5; sea.U.uNight.value = night * .5; }
  world.update(t, { night, amp, sea, px: CAM.fh / H });
  post.composer.render();
  hud(t);
}

function events() {
  const ev = world.EVS.slice();
  VO.forEach(v => ev.push({ t: v.t, type: 'vo', id: v.id, text: v.text }));
  ev.push({ t: 0, type: 'amb', what: 'hum', d: T.open + .3 });
  ev.push({ t: T.open - .2, type: 'amb', what: 'waves', d: DUR - T.open + .2 });
  ev.push({ t: T.people - 1, type: 'amb', what: 'murmur', d: T.dusk + 3 - T.people });
  ev.push({ t: T.ring2 + 2, type: 'amb', what: 'birds', d: T.dusk + 2 - T.ring2 });
  ev.push({ t: T.dusk, type: 'amb', what: 'crickets', d: DUR - T.dusk });
  { const F = world.famAt; for (let t = T.walk - .6; t < T.service - .4; t += .3) if (F(t).moving && F(t).u > .02 && F(t).u < .98) ev.push({ t: +t.toFixed(3), type: 'step', v: .3 }); }
  ev.push({ t: T.title, type: 'title' });
  for (const k of ['open', 'ring2', 'stalls', 'people', 'service', 'dusk', 'title']) ev.push({ t: T[k], type: 'cue', name: k });
  return ev.sort((a, b) => a.t - b.t);
}

window.render = render; window.DUR = DUR; window.EV = events(); window.DBG = { camera, world, post, scene };
await document.fonts.load('600 96px "Josefin Sans"'); await document.fonts.load('300 42px "Josefin Sans"'); await document.fonts.load('600 50px Quicksand');
render(parseFloat(QS.get('t') ?? '10'));
window.READY = true;
