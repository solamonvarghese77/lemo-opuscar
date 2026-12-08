// The market island: hex tiles, the online "screen" and its box, stalls, crates of produce, people, lanterns.
// Every growth event carries a pitch, so the picture writes the tune.
import * as THREE from 'three';
import { clamp, seg, ss, eio, lerp, hash, TAU } from '/core/lib.js';
import { T, BEAT, BAR, bar, noteAt } from './story.js';
import { waveH } from './sea.js';

const SQ3 = Math.sqrt(3);
export const hex2w = (q, r) => [SQ3 * (q + r / 2), 1.5 * r];
const hdist = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));

const MC = new Map();
export function mat(hex, o = {}) {
  const k = hex + JSON.stringify(o);
  if (!MC.has(k)) MC.set(k, new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: .88, metalness: 0, ...o }));
  return MC.get(k);
}
const jit = (hex, a) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h); c.setHSL(h.h, h.s, clamp(h.l * (1 + a))); return '#' + c.getHexString(); };
const M = (g, m, cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; return x; };

export const PAL = {
  paveTop: '#efe2cc', paveSide: '#c9ae8e', sandTop: '#f3dfab', sandSide: '#e2c68e', grassTop: '#93c96c', grassTop2: '#84bf63', earth: '#c99c6e',
  wood: '#b07c52', woodDark: '#7d5436', card: '#caa478', cardDark: '#a9845a',
  awn: [['#e46a56', '#fbf3e6'], ['#4f9c8a', '#fbf3e6'], ['#f2b84b', '#fbf3e6'], ['#6f8fd0', '#fbf3e6'], ['#e0874f', '#fbf3e6'], ['#9a7cc4', '#fbf3e6']],
  leaf: ['#7fc36a', '#9ad06f', '#6fb35e'], pine: ['#3f8a5a', '#4f9c63'], trunk: '#8a5a3c',
  skin: ['#f1c7a5', '#d9a27c', '#a8704c', '#7b4e32', '#eab68f'],
  shirts: ['#e46a56', '#4f7fb8', '#f2b84b', '#3f8f86', '#e9c9e6', '#f5c2b0', '#6a5a8e', '#a9cbe8', '#b5dccb', '#e0874f'],
  hair: ['#3b2a20', '#6b4a2e', '#1f1a18', '#c98a4a', '#8a8a8a'],
  warm: '#ffc676',
};
const FRUIT = {   // colour, size, shape
  tomato: ['#e0483c', .075, 'ico'], orange: ['#f39a2c', .08, 'ico'], lemon: ['#f6d64a', .07, 'oct'], apple: ['#c7372f', .075, 'ico'],
  green: ['#8cc63f', .075, 'ico'], aubergine: ['#5b3a78', .07, 'egg'], cabbage: ['#8fcf6a', .12, 'ico'], carrot: ['#f07f2a', .06, 'cone'],
  grape: ['#7d4a9e', .05, 'oct'], pepper: ['#e9b23a', .075, 'oct'],
};

// —— layout: hex radius 3, an irregular coast ——
const REMOVE = new Set(['3,0', '0,3', '-3,3', '3,-3']);
function buildLayout() {
  const cells = [];
  for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
    const d = hdist(q, r); if (d > 3 || REMOVE.has(q + ',' + r)) continue;
    const [x, z] = hex2w(q, r), key = q + ',' + r;
    let type = 'pave', h = .55;
    if (d === 2) { type = 'grass'; h = .62 + hash(q * 7 + r * 13) * .08; }
    if (d === 3) { const far = x + z < 0.5; type = far ? 'grass' : 'sand'; h = far ? .78 + hash(q * 3 + r) * .14 : .34 + hash(q * 3 + r * 5) * .05; }
    cells.push({ q, r, d, x, z, key, type, h });
  }
  return cells;
}
export const CELLS = buildLayout();
const byKey = k => CELLS.find(c => c.key === k);
// stalls on the far arc of ring 2, facing the centre; the service stall is '0,-2'
const STALL_KEYS = ['-2,1', '-2,0', '-1,-1', '0,-2', '1,-2', '2,-2'];
for (const k of STALL_KEYS) { const c = byKey(k); c.type = 'pave'; c.h = .58; }
export const SERVICE = '0,-2';
export function groundH(x, z) {   // smooth ground height under a walker (weighted by nearby tile tops)
  let a = 0, w = 0;
  for (const c of CELLS) { const d = Math.hypot(c.x - x, c.z - z); if (d < 1.25) { const k = Math.pow(1.25 - d, 3); a += c.h * k; w += k; } }
  return w ? a / w : .55;
}

function hexPrism(r, h, top, side, y0 = -2.4) {
  const g = new THREE.Group(), bt = h - .1;   // side column sunk under the cap (no z-fighting)
  const body = M(new THREE.CylinderGeometry(r * .985, r * .985, bt - y0, 6, 1), mat(side)); body.position.y = (bt + y0) / 2; g.add(body);
  const cap = M(new THREE.CylinderGeometry(r, r, .16, 6, 1), mat(top)); cap.position.y = h - .08; g.add(cap);
  return g;
}

// a striped awning: slanted slats alternating two colours
function awning(w, d, cols) {
  const g = new THREE.Group(), n = 6, sw = w / n;
  for (let i = 0; i < n; i++) { const s = M(new THREE.BoxGeometry(sw * 1.001, .035, d), mat(cols[i % 2])); s.position.x = -w / 2 + sw * (i + .5); g.add(s); }
  // scalloped front edge: small prisms
  for (let i = 0; i < n; i++) { const p = M(new THREE.ConeGeometry(sw * .5, .1, 3), mat(cols[i % 2])); p.rotation.x = Math.PI; p.position.set(-w / 2 + sw * (i + .5), -.06, d / 2); g.add(p); }
  g.rotation.x = .32;
  return g;
}

function person(o = {}) {   // a low-poly person: tapered body, legs, head, hair
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const sk = mat(o.skin), sh = mat(o.shirt), tr = mat(o.legs ?? '#4d5c74');
  const legL = M(new THREE.BoxGeometry(.065, .2, .07), tr), legR = legL.clone(); legL.position.set(-.045, .1, 0); legR.position.set(.045, .1, 0); g.add(legL, legR);
  const torso = M(new THREE.CylinderGeometry(.1, .13, .3, 6), sh); torso.position.y = .35; body.add(torso);
  const head = M(new THREE.IcosahedronGeometry(.085, 0), sk); head.position.y = .58; body.add(head);
  const hair = M(new THREE.SphereGeometry(.09, 6, 3, 0, TAU, 0, Math.PI / 2.2), mat(o.hair)); hair.position.y = .595; hair.rotation.x = -.25; body.add(hair);
  const armL = new THREE.Group(), armR = new THREE.Group();
  for (const [a, s] of [[armL, -1], [armR, 1]]) { a.position.set(s * .125, .46, 0); const m = M(new THREE.BoxGeometry(.05, .22, .05), sh); m.position.y = -.1; a.add(m); const hd = M(new THREE.IcosahedronGeometry(.03, 0), sk); hd.position.y = -.22; a.add(hd); body.add(a); }
  if (o.basket) { const b = M(new THREE.BoxGeometry(.14, .08, .1), mat('#c9955e')); b.position.set(0, -.25, .03); armR.add(b); }
  if (o.apron) { const ap = M(new THREE.BoxGeometry(.18, .22, .02), mat('#fbf3e6')); ap.position.set(0, .32, .12); body.add(ap); }
  g.scale.setScalar(o.s ?? 1);
  return { g, body, legL, legR, armL, armR, head };
}

export function buildWorld(scene) {
  const W = {}, S = new THREE.Group(); scene.add(S);
  const EVS = []; const ev = (t, type, o = {}) => { EVS.push({ t: +t.toFixed(4), type, ...o }); return t; };

  // —— tiles ——
  const tiles = CELLS.map(c => {
    const j = (hash(c.q * 17 + c.r * 31) - .5) * .08;
    let top = PAL.paveTop, side = PAL.paveSide;
    if (c.type === 'sand') { top = PAL.sandTop; side = PAL.sandSide; }
    if (c.type === 'grass') { top = hash(c.q * 5 - c.r * 11) > .5 ? PAL.grassTop2 : PAL.grassTop; side = PAL.earth; }
    const g = hexPrism(1, c.h, jit(top, j), jit(side, j * .7)); g.position.set(c.x, 0, c.z); S.add(g);
    const foam = new THREE.Mesh(new THREE.RingGeometry(.99, 1.12, 6, 1, Math.PI / 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(c.x, .07, c.z); S.add(foam);
    return { c, g, foam, t0: 99 };
  });
  const centre = tiles.find(t => t.c.key === '0,0'); centre.t0 = -10;

  // —— the online moment: a screen slab with a BUY button, and the box it sends ——
  const scrCv = document.createElement('canvas'); scrCv.width = 256; scrCv.height = 448; const sg = scrCv.getContext('2d');
  const scrTex = new THREE.CanvasTexture(scrCv); scrTex.colorSpace = THREE.SRGBColorSpace;
  function drawScreen(pressed) {
    sg.fillStyle = '#eceef0'; sg.fillRect(0, 0, 256, 448);
    sg.fillStyle = '#c9cdd2'; sg.fillRect(24, 30, 208, 150);           // product image
    sg.fillStyle = '#b2b7bd'; sg.beginPath(); sg.arc(128, 105, 46, 0, 7); sg.fill();
    sg.fillStyle = '#9aa0a7'; [[24, 200, 160], [24, 226, 110], [24, 262, 70]].forEach(([x, y, w]) => sg.fillRect(x, y, w, 12));
    sg.fillStyle = pressed ? '#5c6167' : '#7d838a'; sg.fillRect(24, 330, 208, 70);
    sg.fillStyle = '#ffffff'; sg.font = '700 34px sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('BUY NOW', 128, 366);
    if (!pressed) { sg.fillStyle = '#2a2d31'; sg.beginPath(); sg.moveTo(170, 372); sg.lineTo(170, 412); sg.lineTo(180, 402); sg.lineTo(188, 420); sg.lineTo(194, 417); sg.lineTo(186, 400); sg.lineTo(199, 399); sg.closePath(); sg.fill(); }
    scrTex.needsUpdate = true;
  }
  drawScreen(false);
  const phone = new THREE.Group();
  { const frame = M(new THREE.BoxGeometry(.92, 1.6, .1), mat('#5a5f66')); frame.position.y = .8; phone.add(frame);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.4), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false })); scr.position.set(0, .8, .052); phone.add(scr);
    const stand = M(new THREE.BoxGeometry(.5, .06, .4), mat('#5a5f66')); stand.position.y = .03; phone.add(stand); }
  const PH = [-.55, .55 + .0, .35]; phone.position.set(PH[0], .55, PH[2]); phone.rotation.y = .75; S.add(phone);
  // the box: body + four flaps hinged on the top edges
  const BX = [.55, .55, -.25], BS = .62, box = new THREE.Group(), boxBody = new THREE.Group(); box.add(boxBody);
  { const b = M(new THREE.BoxGeometry(BS, BS * .8, BS), mat(PAL.card)); b.position.y = BS * .4; boxBody.add(b);
    const tape = M(new THREE.BoxGeometry(BS * 1.004, .02, .1), mat('#e2cfae')); tape.position.y = BS * .8 + .002; boxBody.add(tape); }
  const flaps = [0, 1, 2, 3].map(i => { const h = new THREE.Group(), a = i * Math.PI / 2; h.position.set(Math.sin(a) * BS / 2, BS * .8, Math.cos(a) * BS / 2); h.rotation.y = a;
    const f = M(new THREE.BoxGeometry(BS, .02, BS / 2), mat(i % 2 ? PAL.cardDark : PAL.card)); f.position.z = -BS / 4; h.add(f); box.add(h); return h; });
  const boxGlowM = new THREE.MeshStandardMaterial({ color: '#ffe6a8', emissive: '#ffc676', emissiveIntensity: 0, flatShading: true });
  const boxGlow = M(new THREE.BoxGeometry(BS * .94, .02, BS * .94), boxGlowM, false); boxGlow.position.y = BS * .78; box.add(boxGlow);
  box.position.set(BX[0], BX[1], BX[2]); box.rotation.y = .3; S.add(box);
  const boxLight = new THREE.PointLight('#ffcf8a', 0, 4, 1.6); boxLight.position.set(BX[0], BX[1] + .9, BX[2]); S.add(boxLight);
  ev(T.press, 'click', { v: .8 }); ev(T.thud, 'thud', { v: 1 });
  ev(T.open, 'bell', { note: 79, v: 1 }); ev(T.open, 'flaps', { v: .8 });
  ev(T.phone, 'plunk', { note: 43, v: .8 });

  // fruit piles: one InstancedMesh per fruit kind, per-instance pop time
  const geoFor = (k) => { const [, s, sh] = FRUIT[k]; if (sh === 'oct') return new THREE.OctahedronGeometry(s, 0); if (sh === 'cone') { const g = new THREE.ConeGeometry(s * .55, s * 3, 5); g.rotateZ(Math.PI / 2); return g; } if (sh === 'egg') { const g = new THREE.IcosahedronGeometry(s, 0); g.scale(1, 1, 1.6); return g; } return new THREE.IcosahedronGeometry(s, 0); };
  const fruitList = {}; Object.keys(FRUIT).forEach(k => fruitList[k] = []);
  function pile(kind, cx, cy, cz, w, d, n, t0, yaw = 0, spread = 1) {   // a heap in a crate of w×d
    const s = FRUIT[kind][1];
    for (let i = 0; i < n; i++) {
      const layer = i < n * .6 ? 0 : 1, u = hash(i * 3.7 + cx * 9.1), v = hash(i * 5.3 + cz * 7.7);
      const lx = (u - .5) * (w - s * 2) * spread * (layer ? .6 : 1), lz = (v - .5) * (d - s * 2) * spread * (layer ? .6 : 1);
      const x = cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), z = cz - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      fruitList[kind].push({ p: [x, cy + s * (.8 + layer * 1.3), z], r: [u * 6, v * 6, i], t0: t0 + (i % 3) * .03 });
    }
  }
  // the opened box fills with oranges and apples
  const boxFruit = T.open + BEAT * 2.5;
  pile('orange', BX[0], BX[1] + BS * .5, BX[2], BS * .9, BS * .9, 9, boxFruit, .3, .9);
  pile('apple', BX[0], BX[1] + BS * .62, BX[2], BS * .7, BS * .7, 5, boxFruit + .06, .3, .8);
  ev(boxFruit, 'pop', { note: 74, v: .7 });

  // —— growth schedule: ring 1 on beats, ring 2 two per eighth, ring 3 three per eighth ——
  const order = d => CELLS.filter(c => c.d === d).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  const r1 = order(1), r2 = order(2), r3 = order(3);
  const r1T = [T.ring1, T.ring1 + BEAT * 2, T.ring1 + BEAT * 3, T.ring1 + BEAT * 4, T.ring1 + BEAT * 4.5, T.ring1 + BEAT * 5];
  const CONT = [.3, .55, .45, .75, .6, .9, .7, .5, .65, .85, .4, .8, .6, 1, .55, .7];
  const setRise = (cs, t, i, lo = 55, hi = 79) => { cs.forEach(c => { tiles.find(x => x.c === c).t0 = t; }); ev(t, 'rise', { note: noteAt(t, CONT[i % CONT.length], lo, hi), n: cs.length, v: .6 }); };
  r1.forEach((c, i) => setRise([c], r1T[i], i, 55, 74));
  // ring 2 in pairs on eighths from 12.5, then ring 3 in threes
  let slot = 0; const E8 = i => T.ring2 + i * BEAT / 2;
  for (let i = 0; i < r2.length; i += 2) { setRise(r2.slice(i, i + 2), E8(slot), slot + 3); slot++; }
  const t3 = E8(slot); for (let i = 0, k = 0; i < r3.length; i += 4, k++) setRise(r3.slice(i, i + 4), t3 + k * BEAT / 4, k + 9, 62, 86);
  if (t3 + 3 * BEAT / 4 >= T.stalls) throw new Error('tiles overflow');

  // —— stalls ——
  const S16 = i => T.stalls + i * BEAT / 4;
  const stalls = STALL_KEYS.map((k, i) => {
    const c = byKey(k), face = Math.atan2(-c.x, -c.z);   // +z of the stall group faces the centre
    const g = new THREE.Group(); g.position.set(c.x, c.h, c.z); g.rotation.y = face; S.add(g);
    const counter = new THREE.Group();
    { const b = M(new THREE.BoxGeometry(1.15, .42, .42), mat(PAL.wood)); b.position.y = .21; counter.add(b);
      const top = M(new THREE.BoxGeometry(1.22, .04, .48), mat('#d9b48a')); top.position.y = .44; counter.add(top);
      for (const s of [-1, 1]) { const p = M(new THREE.BoxGeometry(.05, 1.05, .05), mat(PAL.woodDark)); p.position.set(s * .57, .52, -.18); counter.add(p); } }
    counter.position.z = .05; g.add(counter);
    const awn = awning(1.3, .7, PAL.awn[i]); const awnG = new THREE.Group(); awnG.add(awn); awnG.position.set(0, 1.08, .02); g.add(awnG);
    // crates on the counter and on the ground in front
    const kinds = [['tomato', 'lemon', 'green'], ['orange', 'aubergine', 'cabbage'], ['carrot', 'apple', 'pepper'], ['apple', 'grape', 'orange'], ['cabbage', 'tomato', 'lemon'], ['pepper', 'green', 'carrot']][i];
    const crates = kinds.map((kind, j) => {
      const cg = new THREE.Group(), cr = M(new THREE.BoxGeometry(.34, .12, .3), mat(j === 1 ? '#c9955e' : '#b98552')); cr.position.y = .06; cg.add(cr);
      if (j < 2) cg.position.set((j - .5) * .72, .46, .1); else cg.position.set(.28, 0, .48);
      cg.rotation.x = j < 2 ? -.18 : 0; counter.add(cg); return { cg, kind };
    });
    // a back shelf box + lantern hanging at the awning front
    const lanternM = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: PAL.warm, emissiveIntensity: 0, flatShading: true });
    const lantern = new THREE.Group(); { const cord = M(new THREE.BoxGeometry(.012, .14, .012), mat('#3d4250'), false); cord.position.y = .07; lantern.add(cord); const hd = M(new THREE.OctahedronGeometry(.065, 0), lanternM, false); hd.position.y = -.03; lantern.add(hd); }
    lantern.position.set(.42, .82, .32); g.add(lantern); lantern.scale.setScalar(0);
    const pl = new THREE.PointLight('#ffb766', 0, 3.2, 1.6); g.add(pl); pl.position.set(.42, .7, .45);
    const keeper = person({ skin: PAL.skin[(i * 2) % 5], shirt: PAL.shirts[(i * 3 + 1) % 10], hair: PAL.hair[i % 5], apron: true });
    keeper.g.position.set(0, .2, -.34); g.add(keeper.g); keeper.g.scale.setScalar(0);
    const step = M(new THREE.BoxGeometry(.5, .2, .3), mat(PAL.woodDark)); step.position.set(0, .1, -.36); counter.add(step);
    return { c, g, counter, awnG, crates, lantern, lanternM, pl, keeper, face, i };
  });
  stalls.forEach((st, i) => {   // counter knock, then awning clack
    st.t0 = S16(i * 2); st.tA = S16(i * 2 + 1);
    ev(st.t0, 'drop', { note: noteAt(st.t0, .1 + (i % 3) * .15, 43, 62), v: .7 });
    ev(st.tA, 'awning', { note: noteAt(st.tA, .4 + CONT[i] * .6, 67, 86), v: .65 });
  });
  // crates of produce: a pop per stall on sixteenths, then the keepers
  stalls.forEach((st, i) => {
    const t = T.crates + i * BEAT / 4; st.tC = t;
    st.crates.forEach((cr, j) => { const w = new THREE.Vector3(); cr.cg.updateWorldMatrix(true, true); });
    ev(t, 'pop', { note: noteAt(t, CONT[(i + 5) % CONT.length], 69, 88), v: .6, n: 3 });
    st.tK = t + BEAT / 8;
  });
  // fruit world positions need the stall transforms
  S.updateMatrixWorld(true);
  stalls.forEach(st => st.crates.forEach((cr, j) => {
    const p = new THREE.Vector3(0, .12, 0); cr.cg.localToWorld(p);
    const yaw = st.face; pile(cr.kind, p.x, p.y - .02, p.z, .34, .3, cr.kind === 'cabbage' ? 4 : 8, st.tC + j * .05, yaw);
  }));

  // —— trees, flower beds, lamp posts on the outer rings ——
  const trees = [], treeSpots = [];
  CELLS.filter(c => c.d === 3 && c.type === 'grass').forEach((c, i) => { treeSpots.push({ c, kind: i % 3 === 1 ? 'pine' : 'round', dx: (hash(i) - .5) * .5, dz: (hash(i + 4) - .5) * .5 }); if (i % 2 === 0) treeSpots.push({ c, kind: 'round', dx: (hash(i + 9) - .5) * .9, dz: (hash(i + 2) - .5) * .9 }); });
  const NEAR2 = ['2,0', '1,1', '0,2', '-1,2', '-2,2', '2,-1'];
  ['1,1'].forEach(k => treeSpots.push({ c: byKey(k), kind: 'round', dx: .2, dz: -.1 }));
  treeSpots.sort((a, b) => Math.atan2(a.c.z, a.c.x) - Math.atan2(b.c.z, b.c.x));
  function makeTree(kind, s) {
    const g = new THREE.Group();
    if (kind === 'pine') { const tr = M(new THREE.CylinderGeometry(.06, .08, .3, 5), mat(PAL.trunk)); tr.position.y = .15; g.add(tr);
      const c1 = M(new THREE.ConeGeometry(.36, .62, 6), mat(PAL.pine[0])); c1.position.y = .55; g.add(c1); const c2 = M(new THREE.ConeGeometry(.26, .5, 6), mat(PAL.pine[1])); c2.position.y = .92; c2.rotation.y = .5; g.add(c2); }
    else { const tr = M(new THREE.CylinderGeometry(.06, .08, .34, 5), mat(PAL.trunk)); tr.position.y = .17; g.add(tr);
      const c = M(new THREE.IcosahedronGeometry(.36, 0), mat(PAL.leaf[Math.floor(s * 3) % 3])); c.position.y = .6; c.rotation.set(s * 3, s * 5, 0); g.add(c); }
    return g;
  }
  const TS = 4, per = Math.ceil(treeSpots.length / TS);
  treeSpots.forEach((sp, i) => { const slotI = Math.floor(i / per), t = T.trees + slotI * BEAT / 2; const g = makeTree(sp.kind, hash(i * 3.1)); g.position.set(sp.c.x + sp.dx, sp.c.h, sp.c.z + sp.dz); g.rotation.y = hash(i) * TAU; g.scale.setScalar(0); S.add(g); trees.push({ g, t0: t, s: .85 + hash(i * 7) * .3 }); });
  for (let i = 0; i < TS; i++) ev(T.trees + i * BEAT / 2, 'pop', { note: noteAt(T.trees + i * BEAT / 2, .25 + i * .22, 62, 86), v: .55, n: per });

  // lamp posts on the near arc (lanterns come on at dusk)
  const lampMats = [], lampPosts = [];
  ['2,0', '0,2', '-1,2', '2,-1'].forEach((k, i) => {
    const c = byKey(k), g = new THREE.Group(), lm = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: PAL.warm, emissiveIntensity: 0, flatShading: true });
    const post = M(new THREE.CylinderGeometry(.025, .035, .75, 5), mat('#3d4250')); post.position.y = .37; g.add(post);
    const head = M(new THREE.OctahedronGeometry(.08, 0), lm, false); head.position.y = .8; g.add(head);
    const cap = M(new THREE.ConeGeometry(.08, .07, 6), mat('#3d4250')); cap.position.y = .88; g.add(cap);
    const pl = new THREE.PointLight('#ffb766', 0, 3, 1.6); pl.position.y = .8; g.add(pl);
    g.position.set(c.x * .92 + .3, c.h, c.z * .92 - .25); g.scale.setScalar(0); S.add(g); lampPosts.push({ g, lm, pl, t0: T.trees + 1.25 + i * .04 });
  });
  ev(T.trees + 1.25, 'pop', { note: 74, v: .45 });
  // flower beds and benches on the near ring 2 cells
  const flowers = [];
  NEAR2.forEach((k, i) => { const c = byKey(k); for (let f = 0; f < 5; f++) { const a = hash(i * 9 + f) * TAU, r = .35 + hash(i * 3 + f) * .45, col = ['#ffffff', '#ffd35c', '#ff8fa0', '#c9a8ff', '#ff9f6b'][(i + f) % 5];
    const m = M(new THREE.IcosahedronGeometry(.05, 0), mat(col), false); m.position.set(c.x + Math.cos(a) * r, c.h + .04, c.z + Math.sin(a) * r); m.scale.setScalar(0); S.add(m); flowers.push({ m, t0: 99 }); } });
  const benches = ['1,1', '-2,2'].map(k => { const c = byKey(k), g = new THREE.Group(); const seat = M(new THREE.BoxGeometry(.6, .05, .18), mat(PAL.wood)); seat.position.y = .2; g.add(seat);
    for (const s of [-1, 1]) { const l = M(new THREE.BoxGeometry(.05, .2, .16), mat('#3d4250')); l.position.set(s * .25, .1, 0); g.add(l); }
    g.position.set(c.x - .35, c.h, c.z + .25); g.rotation.y = Math.atan2(-c.x, -c.z); g.scale.setScalar(0); S.add(g); return { g, t0: T.trees + 1.25 + BEAT / 2 }; });
  ev(T.trees + 1.25 + BEAT / 2, 'drop', { note: 55, v: .4 });

  // —— people ——
  const shoppers = [];
  const SP = [   // [x, z, yaw, wander amplitude]
    [-2.6, .9, -2.2, .12], [1.4, -1.6, 2.6, .1], [1.1, -1.9, 3.0, .0], [-.2, .9, -2.2, .0], [1.8, .8, -.9, .2], [1.3, 1.3, .3, .2], [2.4, -2.1, 2.8, .0], [-1.2, 2.6, 2.0, .15],
  ];
  SP.forEach((p, i) => { const P = person({ skin: PAL.skin[(i + 1) % 5], shirt: PAL.shirts[(i * 7 + 3) % 10], hair: PAL.hair[(i + 2) % 5], basket: i % 2 === 0 });
    P.g.position.set(p[0], groundH(p[0], p[1]), p[1]); P.g.rotation.y = p[2]; P.g.scale.setScalar(0); S.add(P.g);
    shoppers.push({ ...P, p, t0: T.people + i * BEAT / 2, i }); ev(T.people + i * BEAT / 2, 'pop', { note: noteAt(T.people + i * BEAT / 2, CONT[(i + 2) % 16], 72, 91), v: .45, who: 1 }); });
  // the family: two adults and a child walking together to the service stall
  const fam = [
    person({ skin: PAL.skin[1], shirt: '#4f7fb8', hair: PAL.hair[0], basket: true }),
    person({ skin: PAL.skin[0], shirt: '#e46a56', hair: PAL.hair[3] }),
    person({ skin: PAL.skin[1], shirt: '#f2b84b', hair: PAL.hair[0], s: .62 }),
  ];
  fam.forEach(f => { f.g.scale.setScalar(0); S.add(f.g); });
  const st = stalls.find(s => s.c.key === SERVICE);
  const fwd = [Math.sin(st.face), Math.cos(st.face)];   // direction the stall faces (toward centre)
  const front = [st.c.x + fwd[0] * .85, st.c.z + fwd[1] * .85];
  const PATH = [[-2.5, 2.7], [-1.7, 1.9], [-.6, 1.0], [-.75, -.6], front];
  const segL = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i][0], p[1] - PATH[i][1])), LEN = segL.reduce((a, b) => a + b, 0);
  const famT0 = T.walk - .6, famT1 = T.service - .4;
  ev(famT0, 'pop', { note: 79, v: .5, who: 1 });
  function pathAt(u) { let d = clamp(u) * LEN; for (let i = 0; i < segL.length; i++) { if (d <= segL[i] || i === segL.length - 1) { const k = clamp(d / segL[i]); const a = PATH[i], b = PATH[i + 1]; return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; } d -= segL[i]; } }
  // ease in/out over the whole walk, with a pause to look at the centre crate
  const famU = t => { const u = seg(t, famT0, famT1); return eio(u * .5) * 1 + 0 * u; };
  function famAt(t) {
    const u = seg(t, famT0, famT1), uu = u < .5 ? eio(u / .5) * .5 : .5 + eio((u - .5) / .5) * .5, p = pathAt(uu);
    return { ...p, moving: u > 0 && u < 1, u };
  }
  // the apple handover: keeper's hand → child's hand
  const appleM = M(new THREE.IcosahedronGeometry(.07, 0), mat('#c7372f')); const stem = M(new THREE.BoxGeometry(.012, .05, .012), mat(PAL.woodDark)); stem.position.y = .07; appleM.add(stem); S.add(appleM); appleM.visible = false;
  ev(T.apple, 'apple', { note: 86, v: .8 }); ev(T.hop, 'hop', { note: 79, v: .8 }); ev(T.hop + BEAT / 2, 'hop', { note: 83, v: .55 });
  // flowers bloom around the service stall and the centre: the mood lifts
  flowers.forEach((f, i) => { f.t0 = T.bloom + Math.floor(i / 5) * BEAT / 2 + (i % 5) * .03; });
  for (let k = 0; k < 6; k++) ev(T.bloom + k * BEAT / 2, 'sparkle', { note: [74, 79, 83, 86, 83, 91][k], v: .5 });

  // lanterns at dusk: stalls then lamp posts, one per beat
  const lanterns = [...stalls.map(s => ({ m: s.lanternM, pl: s.pl, g: s.lantern })), ...lampPosts.map(l => ({ m: l.lm, pl: l.pl }))];
  const LN = [74, 79, 81, 83, 86, 83, 81, 79, 86, 91];
  lanterns.forEach((l, i) => { l.t = T.lamps + i * BEAT * (i < 6 ? 1 : .5); ev(l.t, 'lantern', { note: LN[i], v: .55 }); });
  stalls.forEach(s => { s.tL = s.tA + .1; });
  ev(T.title, 'bell', { note: 79, v: .8, last: 1 });

  // birds circling by day
  const birds = [0, 1, 2].map(i => { const g = new THREE.Group(), wm = mat('#fbfbf6', { side: THREE.DoubleSide });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.05, 0, 0, .05, .26, 0, 0], 3)); wg.computeVertexNormals();
    const L = new THREE.Mesh(wg, wm), R = new THREE.Mesh(wg, wm); R.scale.x = -1; const body = M(new THREE.ConeGeometry(.035, .2, 4), mat('#f4f4ee')); body.rotation.x = Math.PI / 2;
    g.add(L, R, body); g.visible = false; S.add(g); return { g, L, R, ph: i * 2.1, rad: 4.5 + i * 1.3, hgt: 3.2 + i * .6, sp: .5 - i * .07 }; });

  // splashes
  const DROP_N = 12, dropMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.08, 0), new THREE.MeshBasicMaterial({ color: '#f4fdff' }), tiles.length * DROP_N + 60);
  dropMesh.castShadow = false; dropMesh.frustumCulled = false; dropMesh.count = 0; S.add(dropMesh);
  const splashRing = tiles.map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.2, 6, 1, Math.PI / 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .09; m.visible = false; S.add(m); return m; });

  const fruitMesh = {};
  for (const k in fruitList) { const L = fruitList[k]; if (!L.length) continue; const im = new THREE.InstancedMesh(geoFor(k), mat(FRUIT[k][0]), L.length); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; S.add(im); fruitMesh[k] = im; }

  // —— motion helpers ——
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  const dropY = (s, h0 = 2.4, dur = .22) => {
    if (s < -dur) return null;
    if (s < 0) { const u = 1 + s / dur; return { y: h0 * (1 - u * u), sy: 1 + .12 * u }; }
    return { y: Math.abs(Math.sin(s * 15)) * Math.exp(-s * 9) * .22, sy: 1 - .16 * Math.exp(-s * 12) * Math.cos(s * 26) };
  };
  const popS = s => s < 0 ? 0 : s > 1.2 ? 1 : 1 - Math.exp(-s * 9) * Math.cos(s * 17);
  const walkPose = (P, ph, amp) => { const sw = Math.sin(ph) * amp; P.legL.rotation.x = sw * .6; P.legR.rotation.x = -sw * .6; P.armL.rotation.x = -sw * .5; P.armR.rotation.x = sw * .5; P.body.position.y = Math.abs(Math.cos(ph)) * .025 * amp; };

  W.update = (t, ctx) => {
    const amp = ctx.amp; let di = 0; const blobs = [];
    tiles.forEach((T0, i) => {
      const s = t - T0.t0, c = T0.c;
      if (s < -.5) { T0.g.visible = false; T0.foam.visible = false; splashRing[i].visible = false; return; }
      T0.g.visible = true;
      const dep = c.h + 2.6; let y;
      if (s < 0) { const u = 1 + s / .5; y = -dep * (1 - u * u * u); } else y = Math.sin(s * 13) * Math.exp(-s * 7) * .18;
      T0.g.position.y = y;
      blobs.push([c.x, c.z, 2.4, clamp((s + .3) / .6)]);
      T0.foam.visible = s > -.1; T0.foam.material.opacity = .32 * clamp((s + .1) / .5) * (.7 + .3 * Math.sin(t * 1.7 + i));
      const ss_ = s + .12, rg = splashRing[i];
      if (ss_ > 0 && ss_ < .9) {
        rg.visible = true; rg.position.set(c.x, .09, c.z); rg.scale.setScalar(1 + ss_ * 1.3); rg.material.opacity = .6 * (1 - ss_ / .9);
        for (let k = 0; k < DROP_N; k++) {
          const a = k / DROP_N * TAU + hash(i * 31 + k), sp = 1.6 + hash(k * 7 + i) * 1.6, vy = 3 + hash(k * 3 + i * 5) * 2.2;
          const yy = vy * ss_ - 9.8 * ss_ * ss_ / 1.3; if (yy < -.1) continue;
          _v.set(c.x + Math.cos(a) * (.9 + sp * ss_), yy, c.z + Math.sin(a) * (.9 + sp * ss_)); _e.set(ss_ * 9 + k, ss_ * 7, 0); _q.setFromEuler(_e); _s.setScalar(1 - ss_ / 1.1);
          dropMesh.setMatrixAt(di++, _m.compose(_v, _q, _s));
        }
      } else rg.visible = false;
    });
    // the screen tips over backwards and sinks; splash
    { const s = t - T.phone; let rx = 0, y = .55, vis = true;
      if (s > -.35) { const u = clamp((s + .35) / .35); rx = -u * u * 1.45; }
      if (s > 0) { y = .55 - s * s * 9 - s * 1.5; vis = y > -2.5; }
      phone.visible = vis; phone.rotation.set(0, .75, 0); phone.rotateX(rx); phone.position.y = y;
      const sp = s + .02; if (sp > 0 && sp < .8) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, yy = 2.4 * sp - 7 * sp * sp; if (yy < 0) continue; _v.set(-1.6 + Math.cos(a) * (.3 + sp * 1.4), yy, -.5 + Math.sin(a) * (.3 + sp * 1.4)); _q.identity(); _s.setScalar(.9 - sp); dropMesh.setMatrixAt(di++, _m.compose(_v, _q, _s)); }
      drawScreen(t >= T.press); }
    dropMesh.count = di; dropMesh.instanceMatrix.needsUpdate = true;
    ctx.sea.drawShallow(blobs);
    // the box: heavy drop (no bounce, a dead thud), then the flaps open
    { const s = t - T.thud; const d = s < -.3 ? null : s < 0 ? { y: 4 * (1 - Math.pow(1 + s / .3, 2)), sy: 1.06 } : { y: 0, sy: 1 - .12 * Math.exp(-s * 18) };
      box.visible = !!d; if (d) { box.position.y = BX[1] + d.y; box.scale.set(1 / Math.sqrt(d.sy), d.sy, 1 / Math.sqrt(d.sy)); }
      const o = t - T.open; flaps.forEach((f, i) => { const k = o < 0 ? 0 : 1 - Math.exp(-o * 7) * Math.cos(o * 9 + i * .3); f.children[0].rotation.x = 0; f.rotation.x = 0; f.rotation.set(-k * 2.1 * 1, f.rotation.y, 0, 'YXZ'); f.rotation.y = i * Math.PI / 2; });
      const gl = o < 0 ? 0 : Math.exp(-o * .9) * 2.4 + .25; boxGlowM.emissiveIntensity = gl; boxLight.intensity = o < 0 ? 0 : 3 * Math.exp(-o * 1.2); }
    // stalls
    stalls.forEach(st => {
      const d = dropY(t - st.t0, 2.2), a = dropY(t - st.tA, 1.8);
      st.counter.visible = !!d; if (d) { st.counter.position.y = d.y; st.counter.scale.set(1 / Math.sqrt(d.sy), d.sy, 1 / Math.sqrt(d.sy)); }
      st.awnG.visible = !!a; if (a) { st.awnG.position.y = 1.08 + a.y; st.awnG.scale.set(1, a.sy, 1); }
      st.crates.forEach((cr, j) => { const s = popS(t - st.tC - j * .05); cr.cg.scale.setScalar(Math.max(.001, s)); });
      st.keeper.g.scale.setScalar(Math.max(.0001, popS(t - st.tK)) * 1.12);
      st.keeper.body.rotation.z = Math.sin(t * 1.3 + st.i) * .03; st.keeper.head.rotation.y = Math.sin(t * .8 + st.i * 2) * .3;
      st.lantern.scale.setScalar(Math.max(.0001, popS(t - st.tL)));
    });
    // fruit
    for (const k in fruitMesh) { const im = fruitMesh[k]; fruitList[k].forEach((f, i) => { const s = popS(t - f.t0); _v.set(...f.p); _e.set(f.r[0], f.r[1], 0); _q.setFromEuler(_e); _s.setScalar(Math.max(.0001, s)); im.setMatrixAt(i, _m.compose(_v, _q, _s)); }); im.instanceMatrix.needsUpdate = true; }
    trees.forEach(tr => { tr.g.scale.setScalar(Math.max(.0001, popS(t - tr.t0) * tr.s)); tr.g.visible = t > tr.t0; });
    lampPosts.forEach(l => { l.g.scale.setScalar(Math.max(.0001, popS(t - l.t0))); l.g.visible = t > l.t0; });
    benches.forEach(b => { const d = dropY(t - b.t0, 1.4); b.g.visible = !!d; if (d) { b.g.scale.set(1, d.sy, 1); b.g.position.y = byKey('1,1').h + d.y * 0; } });
    flowers.forEach(f => { const s = popS(t - f.t0); f.m.scale.setScalar(Math.max(.0001, s)); f.m.visible = s > 0; });
    // shoppers: pop in, then browse (sway, turn heads, small wander steps)
    shoppers.forEach(P => { const s = t - P.t0; P.g.visible = s > 0; if (s <= 0) return; P.g.scale.setScalar(popS(s));
      const w = P.p[3], ph = t * .6 + P.i * 1.7, x = P.p[0] + Math.sin(ph) * w, z = P.p[1] + Math.cos(ph * .8) * w * .6;
      P.g.position.set(x, groundH(x, z), z); P.g.rotation.y = P.p[2] + Math.sin(t * .5 + P.i) * .35; walkPose(P, t * 7 + P.i, w > 0 ? .6 : .0); P.head.rotation.y = Math.sin(t * .9 + P.i * 3) * .4; });
    // family
    const F = famAt(t);
    fam.forEach((P, k) => {
      const s = t - famT0; P.g.visible = s > 0; if (s <= 0) return;
      P.g.scale.setScalar((k === 2 ? .62 : 1) * popS(s + k * .0));
      const side = [-.2, .2, 0][k], back = [0, 0, -.28][k];
      const ny = F.yaw, px = F.x + Math.cos(ny) * side + Math.sin(ny) * back, pz = F.z - Math.sin(ny) * side + Math.cos(ny) * back;
      let y = 0; if (k === 2) { const h = t - T.hop; if (h > 0 && h < .9) y += Math.abs(Math.sin(h * Math.PI / .45)) * .18 * Math.exp(-h * 1.5); }
      let yaw = ny;
      if (!F.moving && F.u >= 1) { yaw = Math.atan2(-fwd[0], -fwd[1]); }
      const finalPos = F.u >= 1;
      const fx = finalPos ? front[0] + Math.cos(yaw) * [-.36, .36, 0][k] - Math.sin(yaw) * [.28, .28, -.04][k] : px;
      const fz = finalPos ? front[1] - Math.sin(yaw) * [-.36, .36, 0][k] - Math.cos(yaw) * [.28, .28, -.04][k] : pz;
      const blend = ss(seg(t, famT1 - .5, famT1 + .3));
      { const X = lerp(px, fx, blend), Z = lerp(pz, fz, blend); P.g.position.set(X, groundH(X, Z) + y, Z); } P.g.rotation.y = F.u >= 1 ? lerp(ny, yaw, 1) : ny;
      walkPose(P, (t - famT0) * 8.5 + k, F.moving ? (k === 2 ? 1.2 : 1) : 0);
      if (F.moving && k === 2) { P.armL.rotation.z = -.5; }   // the child reaches to hold a hand
      P.head.rotation.y = F.moving ? Math.sin(t * 1.1 + k) * .45 : 0;
    });
    // apple: keeper reaches (anticipation), apple arcs over the counter into the child's raised hands
    { const K = st.keeper, child = fam[2]; const a0 = T.apple - .55, a1 = T.apple;
      const reach = ss(seg(t, a0 - .2, a0 + .2)) * (1 - ss(seg(t, a1 + .2, a1 + .6)));
      K.armR.rotation.x = -reach * 1.5; K.body.rotation.x = reach * .12;
      const cr = ss(seg(t, a0, a1)) * (1 - ss(seg(t, T.hop + .9, T.hop + 1.4)));
      child.armL.rotation.x = -cr * 2.2; child.armR.rotation.x = -cr * 2.2;
      const vis = t > a0 - .1 && t < T.dusk;
      appleM.visible = vis;
      if (vis) { const h0 = new THREE.Vector3(0, -.22, 0); K.armR.updateWorldMatrix(true, false); K.armR.localToWorld(h0);
        const h1 = new THREE.Vector3(0, -.22, 0), h2 = new THREE.Vector3(0, -.22, 0); child.armL.updateWorldMatrix(true, false); child.armR.updateWorldMatrix(true, false); child.armL.localToWorld(h1); child.armR.localToWorld(h2); h1.add(h2).multiplyScalar(.5);
        const u = ss(seg(t, a0 + .15, a1)); appleM.position.lerpVectors(h0, h1, u); appleM.position.y += Math.sin(u * Math.PI) * .25 + .03; appleM.rotation.y = t * 2; }
    }
    // lanterns
    lanterns.forEach(l => { const k = ss(seg(t, l.t - .03, l.t + .1)); const fl = t > l.t ? Math.exp(-(t - l.t) * 4) * 1.5 : 0; l.m.emissiveIntensity = k * (1.6 + ctx.night * 1.2) + fl; l.pl.intensity = k * (.6 + ctx.night * 1.6) + fl * .8; });
    // birds
    birds.forEach(B => { const vis = t > T.ring2 + 2 && t < T.dusk + 4; B.g.visible = vis; if (!vis) return; const a = B.ph + t * B.sp; B.g.position.set(Math.cos(a) * B.rad, B.hgt + Math.sin(t * 1.3 + B.ph) * .3, Math.sin(a) * B.rad); B.g.rotation.set(0, -a, Math.sin(t * 1.1 + B.ph) * .25); const f = Math.sin(t * 9 + B.ph * 3) * .55; B.L.rotation.z = f; B.R.rotation.z = -f; });
  };

  Object.assign(W, { S, tiles, stalls, fam, famAt, front, st, EVS, box, BX, phone, PATH, shoppers, appleM });
  return W;
}
