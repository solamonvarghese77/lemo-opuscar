// The Market Feeling — timeline. 96 BPM, 4/4, bar 0 starts at t = 0. Every cut and growth event sits on this grid.
export const DUR = 50.0;
export const BPM = 96, BEAT = 60 / BPM, BAR = BEAT * 4;   // 0.625 / 2.5
export const bar = n => n * BAR;
export const beat = n => n * BEAT;

export const T = {
  press: 0.625,          // the BUY button is pressed
  thud: 1.25,            // the box lands
  wide: beat(7),         // 4.375 cut: zoom out, alone in the void
  hush: 7.0,             // music bus zero
  open: bar(3),          // 7.5  the box opens (bell)
  phone: bar(3) + BEAT,  // 8.125 the screen tips into the sea
  ring1: bar(3) + 2 * BEAT, // 8.75 first paving tiles
  ring2: bar(5),         // 12.5 the rest of the island, eighths
  stalls: bar(6),        // 15.0 stalls drop (sixteenths)
  crates: bar(6) + 12 * BEAT / 4, // 16.875 crates and fruit
  trees: bar(7) + 2 * BEAT,       // 18.75
  people: bar(8),        // 20.0 shoppers pop in
  walk: bar(8) + 2 * BEAT, // 21.25 the family sets off
  wideP: bar(10) + 2 * BEAT, // 26.25 wide: the market lives
  service: bar(13),      // 32.5 close on the counter
  apple: bar(13) + 3 * BEAT, // 34.375 apple handed over
  hop: bar(14),          // 35.0 the child hops
  bloom: bar(14) + 2 * BEAT, // 36.25 flowers pop around the stall
  dusk: bar(16),         // 40.0 wide, dusk
  lamps: bar(16) + 2 * BEAT, // 41.25 lanterns, one per beat
  title: bar(18),        // 45.0 title rises; final bell
  end: DUR,
};

export const VO = [
  { id: 'v1', t: 1.1, text: 'One click. A box at the door.' },
  { id: 'v2', t: 4.3, text: 'Fast, but silent. No one says hello.' },
  { id: 'v3', t: 8.4, text: 'Now step into a real market.' },
  { id: 'v4', t: 13.2, text: 'Colour, fresh fruit, a slower breath.' },
  { id: 'v5', t: 21.4, text: 'Families wander, choose and laugh together.' },
  { id: 'v6', t: 33.0, text: 'A kind word and a fresh pick lift the whole day.' },
  { id: 'v7', t: 41.0, text: 'Not just shopping. A feeling.' },
];

// harmony per bar (G major), shared with the score
export const CHORDS = ['Em', 'Em', 'Em', 'G', 'G', 'C', 'D', 'G', 'G', 'Em', 'C', 'D', 'G', 'C', 'G', 'D', 'C', 'D', 'G', 'G'];
const CT = { G: [55, 59, 62], Em: [52, 55, 59], C: [48, 52, 55], D: [50, 54, 57] };
export const chordAt = t => CHORDS[Math.max(0, Math.min(CHORDS.length - 1, Math.floor(t / BAR)))];
export function noteAt(t, k, lo = 60, hi = 84) {
  const pcs = CT[chordAt(t)], ns = [];
  for (let m = lo; m <= hi; m++) if (pcs.some(p => (m - p) % 12 === 0)) ns.push(m);
  return ns[Math.max(0, Math.min(ns.length - 1, Math.round(k * (ns.length - 1))))];
}

// sky keyframes: [t, zenith, horizon, deep sea, shallow sea, sun colour, sun I, hemi sky, hemi ground, hemi I, sun elev°, sun az°, night, saturation]
export const SKY = [
  [0.0, '#b4b8be', '#d8d9db', '#767c83', '#979ca1', '#f2f2f2', 1.7, '#e6e8ea', '#a9a9a9', 1.0, 40, 150, 0, .07],
  [7.9, '#b4b8be', '#d8d9db', '#767c83', '#979ca1', '#f2f2f2', 1.7, '#e6e8ea', '#a9a9a9', 1.0, 40, 150, 0, .07],
  [12.5, '#9cc7e4', '#f5e4d6', '#3fa0b6', '#8adbcf', '#fff0dc', 2.4, '#eef4f8', '#c2b39a', 1.12, 44, 155, 0, 1.04],
  [30.0, '#88c8e8', '#eaf5f2', '#38a5bc', '#86e2d4', '#fff6e8', 2.7, '#eef6fb', '#c6b89c', 1.15, 50, 170, 0, 1.06],
  [37.5, '#92bfe0', '#ffe6c8', '#3c9db8', '#8edccd', '#ffe2b8', 2.6, '#f6efe6', '#c9ac8e', 1.12, 34, 140, 0, 1.08],
  [42.0, '#7a78b4', '#ffb08a', '#56679c', '#a996b0', '#ff9a68', 1.6, '#e0c0c8', '#a07a80', .85, 10, 115, .3, 1.08],
  [50.0, '#4f4e8e', '#ff9f86', '#3f4a80', '#7f7ca6', '#ff8a66', .9, '#a99ac0', '#6a5a70', .7, 4, 112, .55, 1.08],
];

// camera segments: [start, end, name]
export const SHOTS = [
  [0, T.wide, 'click'],
  [T.wide, T.open, 'alone'],
  [T.open, T.ring2, 'bloom'],
  [T.ring2, T.people, 'grow'],
  [T.people, T.wideP, 'walk'],
  [T.wideP, T.service, 'live'],
  [T.service, T.dusk, 'counter'],
  [T.dusk, DUR, 'dusk'],
];
export const shotAt = t => SHOTS.find(s => t >= s[0] && t < s[1]) || SHOTS[SHOTS.length - 1];
