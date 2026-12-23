// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// Santa's Last Delivery. Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_art.js ----
// =====================================================================
// Pixel art. Everything on screen is blitted into one low-resolution
// Uint32 framebuffer, so every sprite, glyph and particle shares exactly
// one pixel density and nothing can be smoothed.
// =====================================================================
const rgba = hex => { const n = parseInt(hex, 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
const C = {
  sky: rgba('120a20'), hud: rgba('1f1040'), hudLine: rgba('37206b'), far: rgba('1c0f38'), flake: rgba('2a1a55'),
  snow1: rgba('b3b8e6'), snow2: rgba('9aa2d6'), snow3: rgba('858dc4'), trail1: rgba('12304a'), trail2: rgba('141f38'),
  white: rgba('ffffff'), grey: rgba('8d86a8'), dim: rgba('5c5380'), pink: rgba('8a2b6b'), star: rgba('6f7796'),
  yellow: rgba('ffe93b'), gold: rgba('e8b80c'), red: rgba('f5303a'), blue: rgba('5b9bff'), lime: rgba('93d500')
};
const PAL = {
  K: rgba('120a20'), L: rgba('93d500'), G: rgba('55a806'), D: rgba('2c7a08'), Y: rgba('ffe93b'), y: rgba('dba90a'),
  W: rgba('ffffff'), w: rgba('c9cbe0'), R: rgba('f5303a'), r: rgba('b50f22'), P: rgba('ff7a78'), C: rgba('2ad0d8'),
  B: rgba('3a78f2'), b: rgba('2350bd'), A: rgba('86b6ff'), O: rgba('a8842a'), o: rgba('6b5112'), T: rgba('e2cb80'),
  S: rgba('f2b48c'), N: rgba('5b1420'), V: rgba('fff6a8')
};

function sprite(rows) {
  const h = rows.length, w = rows[0].length, px = new Uint32Array(w * h);
  rows.forEach((r, y) => { for (let x = 0; x < w; x++) px[y * w + x] = PAL[r[x]] || 0; });
  return { w, h, px };
}
function mirror(s) {
  const px = new Uint32Array(s.px.length);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) px[y * s.w + x] = s.px[y * s.w + s.w - 1 - x];
  return { w: s.w, h: s.h, px };
}

const TREE_TOP = [
  '......Y......',
  '.....YYY.....',
  '......Y......',
  '.....LLG.....',
  '....LLLGG....',
  '...LLRLLGG...',
  '.....LGG.....',
  '....LLGGG....',
  '...LWKGWKG...',
  '..LLLLGGGCG..',
  '....DDDDD....',
  '...LLLGGGG...',
  '..LYLLLGGGG..',
  '.LLLLLLGGRGG.',
  'DDLLLLLGGGGDD'
];
const TREE_SHUT = TREE_TOP.slice(); TREE_SHUT[8] = '...LDDGDDG...';
const ROOTS = [
  ['....O.O.o....', '...O..O..o...', '..o...O...o..', '..oO..o..Oo..', '......o......'],
  ['....O.O.o....', '....O.O.o....', '...o..O..o...', '..Oo..o..oO..', '.....o.......']
];

const DEER_BODY = [
  '......o..o.o...',
  '.......oo.oo...',
  '........ooO....',
  '.........OOOO..',
  '.........OKOOO.',
  '.........OOOOOR',
  'O.......OOOT...',
  '.OOOOOOOOOOT...',
  '.TOOOOOOOOO....',
  '.TOOOOOOOOO....'
];
const DEER_LEGS = [
  ['.OO.....OOO....', 'O.O.......OO...', 'O..o.....o..O..', '.o............o'],
  ['.OO......OO....', '..OO....OO.....', '...Oo..oO......', '....o..o.......']
];

const ART = {
  tree: ROOTS.map(r => sprite(TREE_TOP.concat(r))),
  treeShut: ROOTS.map(r => sprite(TREE_SHUT.concat(r))),
  deer: DEER_LEGS.map(l => sprite(DEER_BODY.concat(l))),
  sleigh: sprite([
    '..........RRRR...........',
    '.........RRRRRR..........',
    '........RrRRRRRR.........',
    '.......WWWWWWWWW.........',
    '.......WW.SSKSK..........',
    '.........WSSSSSS.........',
    '.........WWWWWWW.........',
    '.........wWWWWWw.........',
    'YY......RRwWWWwRR......YY',
    'YYYYYYYYYYYYYYYYYYYYYYYYy',
    '.RPPPPPPPPPPPPPPPPPPPPRr.',
    '.RRRRRRRRRRRRRRRRRRRRRRr.',
    '..RRRYRRRRYRRRRYRRRRYrr..',
    '...rrrrrrrrrrrrrrrrrrr...',
    '.....y....y....y....y...Y',
    '..YYYYYYYYYYYYYYYYYYYYYYY',
    '...yyyyyyyyyyyyyyyyyyyyy.'
  ]),
  red: sprite([
    '.YYY...YYY.',
    'Y..yY.Yy..Y',
    '.YYYYYYYYY.',
    'PPPPYYyPPPR',
    'PRRRYYyRRRR',
    'RRRRYYyRRRR',
    'YYYYYYyYYYY',
    'yyyyyyyyyyy',
    'RRRRYYyRRRr',
    'RRRrYYyRRrr',
    'rrrrYYyrrrr'
  ]),
  blue: sprite([
    '...WWWWW...',
    '..W.wWw.W..',
    '...WWWWW...',
    '.AAAAWWAAB.',
    '.ABBBWwBBB.',
    '.WWWWWWWWW.',
    '.ABBBWwBBB.',
    '.BBBBWwBBB.',
    '.WWWWWWWWW.',
    '.BBBBWwBBb.',
    '.BBBbWwBbb.',
    '.bbbbWwbbb.'
  ]),
  gold: sprite([
    '..RR.W.RR..',
    '.R..RWR..R.',
    '..RRRWRRR..',
    'VVVVYRYYYYY',
    'VVYYYRYYYYy',
    'VYYYYRYYYYy',
    'VYYYYRYYYYy',
    'RRRRRRRRRRR',
    'YYYYYRYYYyy',
    'YYYYYRYYyyy',
    'yyyyyRyyyyy'
  ]),
  heart: sprite(['.RR...RR.', 'RPRR.RRRR', 'RRRRRRRRR', 'RRRRRRRRR', '.RRRRRRR.', '..RRRRR..', '...RRR...', '....R....']),
  heartOff: sprite(['.WW...WW.', 'W..W.W..W', 'W...W...W', 'W.......W', '.W.....W.', '..W...W..', '...W.W...', '....W....']),
  hat: sprite(['.....WW....', '....RWW....', '...RRRR....', '..RRRRRR...', '.RRRRRRRR..', '.rRRRRRRR..', 'WWWWWWWWWWW', 'WWWWWWWWWWw']),
  coin: sprite(['..YYY..', '.YYYYy.', 'YYyyYYy', 'YYyYYYy', 'YYyYYYy', 'YYyyYYy', '.YYYYy.', '..yyy..']),
  pause: sprite(['WWW.WWW', 'WWW.WWW', 'WWW.WWW', 'WWW.WWW', 'WWW.WWW', 'WWW.WWW', 'WWW.WWW']),
  soundOn: sprite(['...W..W..', '..WW...W.', 'WWWW.W..W', 'WWWW..W.W', 'WWWW.W..W', '..WW...W.', '...W..W..']),
  soundOff: sprite(['...W.....', '..WW.R.R.', 'WWWW.R.R.', 'WWWW..R..', 'WWWW.R.R.', '..WW.R.R.', '...W.....']),
  flake: sprite(['...W...', '.W.W.W.', '..WWW..', 'WWW.WWW', '..WWW..', '.W.W.W.', '...W...'])
};
ART.deerL = ART.deer.map(mirror);
ART.sleighL = mirror(ART.sleigh);

// ---- 5x7 font; capitals, digits and the few marks the game prints ----
const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 17, 17, 17, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '+': [0, 4, 4, 31, 4, 4, 0], '-': [0, 0, 0, 14, 0, 0, 0], '.': [0, 0, 0, 0, 0, 0, 4], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4],
  "'": [4, 4, 8, 0, 0, 0, 0], ':': [0, 0, 4, 0, 4, 0, 0], '*': [0, 0, 17, 10, 4, 10, 17], '_': [0, 0, 0, 0, 0, 0, 31], '#': [10, 31, 10, 10, 10, 31, 10],
  '<': [1, 3, 7, 15, 7, 3, 1], '>': [16, 24, 28, 30, 28, 24, 16]
};
const GLYPH = {}, BIG = {};
for (const ch of Object.keys(FONT)) {
  const rows = FONT[ch], all = rows.reduce((a, b) => a | b, 0);
  let lo = 0, hi = 4;
  if (!/[0-9]/.test(ch)) { while (!(all & (16 >> lo))) lo++; while (!(all & (16 >> hi))) hi--; }
  const w = hi - lo + 1, bits = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < w; x++) bits.push(rows[y] & (16 >> (x + lo)) ? 1 : 0);
  GLYPH[ch] = { w, h: 7, bits };
  // Scale2x keeps large lettering at the same pixel density as the sprites.
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= 7 ? 0 : bits[y * w + x]), W2 = w * 2, big = new Array(W2 * 14).fill(0);
  for (let y = 0; y < 7; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), u = at(x, y - 1), l = at(x - 1, y), r = at(x + 1, y), d = at(x, y + 1), diff = u !== d && l !== r, i = y * 2 * W2 + x * 2;
    // Only fill in diagonals, never shave corners, so D stays a D.
    big[i] = p || (diff && u === l ? u : 0); big[i + 1] = p || (diff && u === r ? u : 0);
    big[i + W2] = p || (diff && d === l ? d : 0); big[i + W2 + 1] = p || (diff && d === r ? d : 0);
  }
  BIG[ch] = { w: W2, h: 14, bits: big };
}

function createScreen() {
  const S = { w: 0, h: 0, px: null, bytes: null };
  S.resize = (w, h) => { S.w = w; S.h = h; S.px = new Uint32Array(w * h); S.bytes = new Uint8ClampedArray(S.px.buffer); };
  S.rect = (x, y, w, h, c) => {
    x = Math.round(x); y = Math.round(y);
    const x0 = Math.max(0, x), x1 = Math.min(S.w, x + w), y0 = Math.max(0, y), y1 = Math.min(S.h, y + h);
    if (x1 <= x0) return;
    for (let j = y0; j < y1; j++) S.px.fill(c, j * S.w + x0, j * S.w + x1);
  };
  S.dot = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < S.w && y < S.h) S.px[y * S.w + x] = c; };
  // from/to: only draw these sprite rows; tint: draw as a flat silhouette.
  S.blit = (s, x, y, tint, from, to) => {
    x = Math.round(x); y = Math.round(y);
    const a = from || 0, b = to === undefined ? s.h : to;
    for (let j = a; j < b; j++) {
      const Y = y + j; if (Y < 0 || Y >= S.h) continue;
      for (let i = 0; i < s.w; i++) { const c = s.px[j * s.w + i]; if (!c) continue; const X = x + i; if (X >= 0 && X < S.w) S.px[Y * S.w + X] = tint || c; }
    }
  };
  const width = (str, set, gap) => { let n = 0; for (const ch of str) { const g = set[ch]; n += (g ? g.w : 3 * gap) + gap; } return Math.max(0, n - gap); };
  S.textWidth = (str, big) => width(String(str), big ? BIG : GLYPH, big ? 2 : 1);
  function run(str, x, y, c, set, gap) {
    for (const ch of str) {
      const g = set[ch]; if (!g) { x += 4 * gap; continue; }
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.bits[j * g.w + i]) S.dot(x + i, y + j, c);
      x += g.w + gap;
    }
  }
  // align: 0 left, 0.5 centre, 1 right. edge: optional 1px outline colour.
  S.text = (str, x, y, c, align, big, edge) => {
    str = String(str).toUpperCase();
    const set = big ? BIG : GLYPH, gap = big ? 2 : 1;
    x = Math.round(x - width(str, set, gap) * (align || 0)); y = Math.round(y);
    if (edge) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) run(str, x + dx, y + dy, edge, set, gap);
    run(str, x, y, c, set, gap);
  };
  return S;
}

// ---- 01_sim.js ----
// =====================================================================
// Rules. No drawing, no sound, no clock of its own: step(dt) advances a
// fixed slice and reports what happened through emit(name, data).
//
// Fairness is by construction. Presents are planned by LANDING time, in
// strict order, and the next landing is never scheduled sooner than
//     previous landing + |dx| / reach
// where reach is always below the keyboard speed. So a player standing under
// one present as it lands can always be under the next: every wave, however
// late, has a perfect route. Difficulty only takes away spare time.
// =====================================================================
const TYPES = {
  red: { points: 10, speed: 1, halfW: 4.5, h: 11 },
  blue: { points: 25, speed: 1.25, halfW: 4, h: 12 },
  gold: { points: 50, speed: 1, halfW: 4.5, h: 11 }
};
const LIVES = 3, KEY_SPEED = 205, DRAG_SPEED = 1400;
const SLEIGH_HALF = 12, CATCH_HALF = 12.5, CATCH_H = 12;
const TELL = 0.38;                 // seconds a tree shakes before letting go
const FORMATIONS = [
  { rows: [6, 5, 4], bend: 0 }, { rows: [4, 5, 6], bend: 0 }, { rows: [6, 5, 4], bend: 6 },
  { rows: [5, 6, 4], bend: 0 }, { rows: [4, 5, 6], bend: -6 }, { rows: [6, 5, 4], bend: -6 }
];
const mix = (a, b, k) => a + (b - a) * k;
const clampTo = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// k climbs from 0 towards 1 for ever, so every wave is harder than the last.
function difficulty(wave, tune) {
  const n = (wave - 1) * tune.ramp, k = n / (n + 5);
  return {
    k, fall: mix(tune.fall, 0.72, k), gap: mix(tune.gap, 0.24, k), reach: mix(80, 190, k),
    quota: Math.min(8 + wave * 2, 30), sway: Math.min(5, wave - 1), swayPeriod: mix(7, 4, k),
    blue: Math.min(0.6, tune.blue * (wave === 1 ? 0.6 : 1 + 0.6 * k)), gold: tune.gold
  };
}

// geo: { w, rowY:[y,y,y], catchY, groundAt(x) } in field pixels.
function createSim(geo, tune, rng, emit) {
  const s = {
    t: 0, score: 0, lives: LIVES, streak: 0, bestStreak: 0, caught: 0, missed: 0, wave: 0, over: false,
    phase: 'rest', phaseT: 0, presents: [], trees: [], plans: [], diff: null,
    sleigh: { x: geo.w / 2, target: null, dir: 0, moved: 0 }
  };
  let spacing = Math.floor((geo.w - 2 * 17) / 5);
  let planned = 0, lastLand = 0, lastX = geo.w / 2, pattern = [], waveStart = 0, nextId = 1, sinceGold = 0;

  function slots(f) {
    const out = [];
    f.rows.forEach((n, r) => { for (let i = 0; i < n; i++) { const u = i - (n - 1) / 2; out.push({ x: geo.w / 2 + u * spacing, y: geo.rowY[r] + Math.round(f.bend * (Math.abs(u) / 2.5 - 0.5)) }); } });
    return out;
  }
  function beginWave() {
    s.wave++; s.diff = difficulty(s.wave, tune);
    const f = slots(FORMATIONS[(s.wave - 1) % FORMATIONS.length]);
    f.forEach((p, i) => {
      const now = s.trees[i];
      s.trees[i] = { fromX: now ? now.x : p.x, fromY: now ? now.y : p.y, toX: p.x, toY: p.y, x: now ? now.x : p.x, y: now ? now.y : p.y, used: -99, tell: 0 };
    });
    planned = 0; pattern = []; s.phase = 'rest'; s.phaseT = s.wave === 1 ? 0.7 : 1.6;
    emit('wave', { wave: s.wave });
  }
  const swayAt = t => s.diff.sway * Math.sin((t - waveStart) / s.diff.swayPeriod * Math.PI * 2);
  const releaseY = tree => tree.toY + 15;
  const speedOf = type => (geo.catchY - TYPES.red.h - (geo.rowY[2] + 15)) / s.diff.fall * TYPES[type].speed;
  const fallTime = (tree, type) => (geo.catchY - TYPES[type].h - releaseY(tree)) / speedOf(type);

  // ---- which tree next ----
  const byX = () => s.trees.slice().sort((a, b) => a.toX - b.toX);
  function pick(list) { // prefer trees that have rested longest
    let best = null, bv = -1;
    for (const tr of list) { const v = Math.min(8, s.t - tr.used + 0.5) * (0.35 + rng()); if (v > bv) { bv = v; best = tr; } }
    return best;
  }
  function refill() {
    const all = byX(), n = all.length, roll = rng(), w = s.wave;
    const zone = (a, b) => all.slice(Math.floor(n * a), Math.ceil(n * b));
    if (w >= 2 && roll < 0.24) {                       // sweep across neighbours
      const flip = rng() < 0.5, from = rng() * 0.35, k = 5;
      for (let i = 0; i < k; i++) { const u = from + i * 0.13; pattern.push({ list: zone(flip ? 1 - u - 0.14 : u, flip ? 1 - u : u + 0.14), pace: i ? 0.62 : 1.1 }); }
    } else if (w >= 3 && roll < 0.46) {                // side to side
      const flip = rng() < 0.5 ? 1 : 0;
      for (let i = 0; i < 4; i++) pattern.push({ list: (i + flip) % 2 ? zone(0, 0.36) : zone(0.64, 1), pace: 1 });
    } else if (w >= 4 && roll < 0.68) {                // a tight flurry, then a breath
      const c = 0.12 + rng() * 0.6;
      for (let i = 0; i < 4; i++) pattern.push({ list: zone(c, c + 0.2), pace: i ? 0.46 : 1.3 });
    } else for (let i = 0; i < 4; i++) pattern.push({ list: all, pace: 0.8 + rng() * 0.4 });
  }
  function pickType() {
    sinceGold++;
    if (s.caught + s.missed + planned > 4 && sinceGold > 5 && rng() < s.diff.gold * 1.35) { sinceGold = 0; return 'gold'; }
    return rng() < s.diff.blue ? 'blue' : 'red';
  }
  // The earlier landing must also be the lower present for the whole descent.
  function crowded(p) {
    const others = s.plans.concat(s.presents.filter(q => q.state === 'falling'));
    for (const q of others) {
      if (Math.abs(q.x - p.x) > 13) continue;
      const t = Math.max(q.spawnT, p.spawnT), qy = q.y0 + q.v * (t - q.spawnT), py = p.y0 + p.v * (t - p.spawnT);
      if (qy - py < TYPES[p.type].h + 5) return true;
    }
    return false;
  }
  function plan() {
    if (!pattern.length) refill();
    const slot = pattern.shift(), type = pickType(), tree = pick(slot.list.length ? slot.list : s.trees), d = s.diff;
    const p = { id: nextId++, type, tree, x: 0, y0: releaseY(tree), v: speedOf(type), spawnT: 0, landT: 0 };
    const ft = fallTime(tree, type);
    p.landT = Math.max(lastLand + d.gap * slot.pace, s.t + TELL + ft);
    for (let i = 0; i < 400; i++) {
      p.spawnT = p.landT - ft; p.x = Math.round(tree.toX + swayAt(p.spawnT));
      if (p.landT >= lastLand + Math.abs(p.x - lastX) / d.reach + 0.03 && !crowded(p)) break;
      p.landT += 0.03;
    }
    tree.used = p.spawnT; lastLand = p.landT; lastX = p.x; planned++; s.plans.push(p);
  }

  function moveSleigh(dt) {
    const k = s.sleigh, before = k.x;
    if (k.dir) { k.target = null; k.x += k.dir * KEY_SPEED * dt; }
    else if (k.target !== null) { const d = k.target - k.x, m = DRAG_SPEED * dt; k.x = Math.abs(d) <= m ? k.target : k.x + Math.sign(d) * m; }
    k.x = clampTo(k.x, SLEIGH_HALF, geo.w - SLEIGH_HALF);
    k.moved = k.x - before;
  }
  // Rectangle against rectangle, swept down the last step.
  function inCatch(p, prevY) {
    const q = TYPES[p.type];
    return Math.abs(p.x - s.sleigh.x) < q.halfW + CATCH_HALF && p.y + q.h >= geo.catchY && prevY < geo.catchY + CATCH_H;
  }

  s.step = dt => {
    if (s.over) return;
    s.t += dt;
    moveSleigh(dt);
    if (s.phase === 'rest') {
      s.phaseT -= dt;
      const k = clampTo(1 - s.phaseT / 1.2, 0, 1), e = k * k * (3 - 2 * k);
      for (const tr of s.trees) { tr.x = mix(tr.fromX, tr.toX, e); tr.y = mix(tr.fromY, tr.toY, e); }
      if (s.phaseT <= 0) { s.phase = 'drop'; waveStart = s.t; lastLand = Math.max(lastLand, s.t); lastX = s.sleigh.x; }
    } else {
      const off = swayAt(s.t);
      for (const tr of s.trees) { tr.x = tr.toX + off; tr.y = tr.toY; tr.tell = 0; }
      while (planned < s.diff.quota && lastLand - s.t < s.diff.fall * 1.6 + 1) plan();
    }
    for (let i = 0; i < s.plans.length; i++) {
      const p = s.plans[i];
      if (p.spawnT - s.t < TELL) p.tree.tell = Math.max(p.tree.tell, 1 - (p.spawnT - s.t) / TELL);
      if (s.t < p.spawnT) continue;
      s.plans.splice(i--, 1);
      p.state = 'falling'; p.y = p.y0 + p.v * (s.t - dt - p.spawnT > 0 ? s.t - dt - p.spawnT : 0);
      s.presents.push(p); emit('release', p);
    }
    for (const p of s.presents) {
      const prevY = p.y; p.y = p.y0 + p.v * (s.t - p.spawnT);
      if (inCatch(p, prevY)) {
        p.state = 'caught'; s.caught++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.score += TYPES[p.type].points; emit('catch', p);
      } else if (p.y + TYPES[p.type].h >= geo.groundAt(p.x) + 2) {
        p.state = 'missed'; s.missed++; s.streak = 0; s.lives--; emit('miss', p);
        if (s.lives <= 0) { s.lives = 0; s.over = true; break; }
      }
    }
    s.presents = s.presents.filter(p => p.state === 'falling');
    if (s.over) { emit('over', {}); return; }
    if (s.phase === 'drop' && planned >= s.diff.quota && !s.plans.length && !s.presents.length) beginWave();
  };
  // The field changed shape: put the current wave on it and drop its unfinished
  // presents again from scratch, with no life or point gained or lost.
  s.refit = next => {
    const k = next.w / geo.w; geo = next; spacing = Math.floor((geo.w - 2 * 17) / 5);
    planned = Math.max(0, planned - s.plans.length - s.presents.length); s.plans = []; s.presents = []; pattern = [];
    s.sleigh.x = clampTo(s.sleigh.x * k, SLEIGH_HALF, geo.w - SLEIGH_HALF); s.sleigh.target = null;
    slots(FORMATIONS[(s.wave - 1) % FORMATIONS.length]).forEach((p, i) => { const t = s.trees[i]; t.fromX = t.toX = t.x = p.x; t.fromY = t.toY = t.y = p.y; t.tell = 0; });
    s.phase = 'rest'; s.phaseT = 0.7; lastLand = s.t;
  };
  // The next present to reach the sleigh: used by the title-screen demo and tests.
  s.next = () => { let b = null; for (const p of s.presents) if (!b || p.landT < b.landT) b = p; return b; };
  beginWave();
  return s;
}

// ---- 02_audio.js ----
// =====================================================================
// Sound. A small three-voice chip band playing public-domain carols, plus
// effects tuned to the same key. Notes are queued a moment ahead from the
// game loop, so the music stops by itself whenever the loop is suspended.
// =====================================================================
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = n => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * Math.pow(2, (SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
// "E5:2" is E5 for two half-beats; "-" rests. bass: one root per bar.
function song(bpm, barSteps, lead, bass, style) {
  const steps = []; let at = 0;
  for (const tok of lead.trim().split(/\s+/)) { if (tok === '|') continue; const [n, d] = tok.split(':'), len = +(d || 2); if (n !== '-') steps[at] = [pitch(n), len]; at += len; }
  return { bpm, barSteps, lead: steps, len: at, bass: bass.trim().split(/\s+/).map(pitch), style };
}
const SONGS = {
  jingle: song(156, 8,
    'E5 E5 E5:4 | E5 E5 E5:4 | E5 G5 C5:3 D5:1 | E5:8 | F5 F5 F5:3 F5:1 | F5 E5 E5 E5:1 E5:1 | E5 D5 D5 E5 | D5:4 G5:4 |' +
    ' E5 E5 E5:4 | E5 E5 E5:4 | E5 G5 C5:3 D5:1 | E5:8 | F5 F5 F5:3 F5:1 | F5 E5 E5 E5:1 E5:1 | G5 G5 F5 D5 | C5:8',
    'C3 C3 C3 C3 F3 C3 D3 G2 C3 C3 C3 C3 F3 C3 G2 C3', 'bounce'),
  deck: song(150, 8,
    'G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 | C5 B4 C5:4 | G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 | C5 B4 C5:4 |' +
    ' D5:3 E5:1 F5 D5 | E5:3 F5:1 G5 D5 | E5:1 F#5:1 G5 A5:1 B5:1 C6 | B5 A5 G5:4 | G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | A5:1 A5:1 A5:1 A5:1 G5:3 F5:1 | E5 D5 C5:4',
    'C3 A2 G2 C3 C3 A2 G2 C3 G2 C3 C3 G2 C3 A2 F2 C3', 'bounce'),
  bells: song(186, 6, // Carol of the Bells: the last life
    'Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5',
    'G2 F2 Eb3 D3 G2 F2 Eb3 D3', 'drive'),
  silent: song(92, 6, // Silent Night: the result screen
    'G4:3 A4:1 G4 | E4:6 | G4:3 A4:1 G4 | E4:6 | D5:4 D5 | B4:6 | C5:4 C5 | G4:6 | A4:4 A4 | C5:3 B4:1 A4 | G4:3 A4:1 G4 | E4:6',
    'C3 C3 C3 C3 G2 G2 C3 C3 F3 F3 C3 C3', 'soft')
};

function createAudio(allowed, musicLevel) {
  const A = { muted: false, song: null };
  let ac = null, master, bed, fx, noiseBuf, cur = null, step = 0, nextT = 0, lift = 0, dead = false;
  A.unlock = () => {
    if (!allowed || dead) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC();
        const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
        master = ac.createGain(); master.gain.value = A.muted ? 0 : 0.9; master.connect(comp);
        const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200; soft.connect(master);
        bed = ac.createGain(); bed.gain.value = musicLevel; bed.connect(soft);
        fx = ac.createGain(); fx.gain.value = 0.75; fx.connect(soft);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    } catch (e) { ac = null; }
  };
  A.setMuted = m => { A.muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.02); };
  A.setMusicLevel = v => { musicLevel = v; if (ac) bed.gain.setTargetAtTime(v, ac.currentTime, 0.1); };
  A.close = () => { dead = true; if (ac) { try { ac.close(); } catch (e) { /* already closed */ } ac = null; } };

  function tone(bus, f, t, dur, type, vol, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(bus, t, dur, type, f, vol, to) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // speed: 1 is the written tempo. Changing song starts it on the next step.
  A.play = (name, speed) => { if (cur !== SONGS[name]) { cur = SONGS[name] || null; step = 0; A.song = name; if (ac) nextT = Math.max(nextT, ac.currentTime + 0.05); } lift = speed || 1; };
  A.stop = () => { cur = null; A.song = null; };
  A.tick = () => {
    if (!ac || !cur || ac.state !== 'running') return;
    if (nextT < ac.currentTime - 0.05) nextT = ac.currentTime + 0.03;
    while (nextT < ac.currentTime + 0.14) {
      const s = cur, dt = 30 / (s.bpm * lift), i = step % s.len, bar = Math.floor(i / s.barSteps) % s.bass.length, k = i % s.barSteps, n = s.lead[i], root = s.bass[bar];
      if (n) {
        if (s.style === 'soft') { tone(bed, n[0], nextT, n[1] * dt * 0.95, 'triangle', 0.5); tone(bed, n[0] * 0.75, nextT, n[1] * dt * 0.95, 'triangle', 0.14); }
        else tone(bed, n[0], nextT, Math.min(n[1] * dt * 0.8, 0.5), 'square', 0.2);
      }
      if (s.style === 'soft') { if (k === 0) tone(bed, root, nextT, dt * s.barSteps * 0.9, 'triangle', 0.4); }
      else {
        if (k % 2 === 0) tone(bed, k % 4 === 0 || s.style === 'drive' ? root : root * 1.5, nextT, dt * 1.5, 'triangle', 0.55);
        hiss(bed, nextT, k % 2 ? 0.035 : 0.06, 'highpass', 7200, k % 2 ? 0.1 : 0.2);                    // sleigh bells
        if (s.style === 'drive' ? k === 0 : k % 4 === 2) hiss(bed, nextT, 0.09, 'bandpass', 1900, 0.28); // snare
      }
      nextT += dt; step++;
    }
  };

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const fxAt = fn => { if (ac && ac.state === 'running') fn(ac.currentTime + 0.002); };
  A.fx = {
    catchRed: streak => fxAt(t => { const f = 523.25 * Math.pow(2, SCALE[Math.min(streak - 1, 10)] / 12); tone(fx, f, t, 0.07, 'square', 0.22); tone(fx, f * 1.5, t + 0.055, 0.12, 'square', 0.2); }),
    catchBlue: () => fxAt(t => [783.99, 987.77, 1174.66].forEach((f, i) => tone(fx, f, t + i * 0.05, 0.11, 'square', 0.2))),
    catchGold: () => fxAt(t => { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { tone(fx, f, t + i * 0.06, 0.32, 'triangle', 0.42); tone(fx, f * 2, t + i * 0.06, 0.16, 'square', 0.05); }); hiss(fx, t, 0.3, 'highpass', 8000, 0.16); }),
    miss: () => fxAt(t => { hiss(fx, t, 0.26, 'lowpass', 1600, 0.8, 180); tone(fx, 233, t, 0.12, 'square', 0.2, 175); tone(fx, 165, t + 0.11, 0.26, 'square', 0.22, 98); }),
    wave: () => fxAt(t => [659.25, 783.99, 1046.5].forEach((f, i) => tone(fx, f, t + i * 0.09, 0.2, 'triangle', 0.4))),
    streak: () => fxAt(t => [1046.5, 1318.5, 1568, 1318.5, 1568].forEach((f, i) => tone(fx, f, t + i * 0.06, 0.1, 'square', 0.15))),
    over: () => fxAt(t => [523.25, 466.16, 392, 311.13, 261.63].forEach((f, i) => tone(fx, f, t + i * 0.15, i === 4 ? 0.6 : 0.2, 'square', 0.22))),
    best: () => fxAt(t => [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => { tone(fx, f, t + i * 0.1, i === 5 ? 0.6 : 0.14, 'square', 0.2); tone(fx, f / 2, t + i * 0.1, i === 5 ? 0.6 : 0.14, 'triangle', 0.4); })),
    tick: () => fxAt(t => tone(fx, 880, t, 0.05, 'square', 0.14))
  };
  return A;
}

// ---- 03_game.js ----
// =====================================================================
// The Bit: layout, input, drawing and the title / play / pause / over flow.
// =====================================================================
const STEP = 1 / 120, FIELD_MAX = 180, BASE_W = 160, BASE_H = 232;
window.plethoraBit = {
  meta: { title: "Santa's Last Delivery", runtime: 'plethora-bit@2', tags: ['arcade', 'pixel-art', 'christmas', 'endless'], permissions: ['audio', 'haptics', 'storage'] },
  async init(ctx) {
    const caps = ctx.capabilities || {};
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    const g = canvas.getContext('2d');
    canvas.style.imageRendering = 'pixelated';
    const S = createScreen();
    const knob = (id, d) => { const v = ctx.tune && ctx.tune.number ? ctx.tune.number(id) : undefined; return typeof v === 'number' && isFinite(v) ? v : d; };
    const readTune = () => ({ fall: knob('first_fall_seconds', 2.9), gap: knob('first_gap_seconds', 1.25), ramp: knob('difficulty_ramp', 1), blue: knob('blue_share', 0.2), gold: knob('gold_share', 0.06) });

    let disposed = false, attempt = 0;
    ctx.onDestroy(() => { disposed = true; audio.close(); });
    const audio = createAudio(!!caps.audio, knob('music_volume', 0.2));
    if (ctx.tune && ctx.tune.onChange) ctx.tune.onChange('music_volume', v => audio.setMusicLevel(v));
    try { if (caps.storage) audio.muted = ctx.storage.get('muted') === true; } catch (e) { /* a preference only */ }
    const haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };

    // ---- layout: whole device pixels per art pixel, so nothing blurs ----
    const L = { scale: 1, css: 1, w: 0, h: 0, fw: 0, fx: 0, top: 0, hud: 0, geo: null, hill: null, bg: null };
    function layout() {
      const dpr = Math.max(1, Math.min(4, ctx.nativeDpr || ctx.dpr || 1)), W = Math.max(1, ctx.width), H = Math.max(1, ctx.height);
      L.scale = Math.max(1, Math.floor(Math.min(W * dpr / BASE_W, H * dpr / BASE_H)));
      L.css = L.scale / dpr; L.w = Math.ceil(W / L.css); L.h = Math.ceil(H / L.css);
      const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, bottom: 0, left: 0, right: 0 };
      const old = L.geo;
      L.top = Math.ceil((area.top || 0) / L.css); L.hud = L.top + 17;
      L.fw = Math.min(L.w - Math.ceil(((area.left || 0) + (area.right || 0)) / L.css), FIELD_MAX); L.fx = Math.floor((L.w - L.fw) / 2);
      const base = L.h - Math.max(26, Math.ceil((area.bottom || 0) / L.css) + 3); // underside of the runners
      const rowGap = clampTo(Math.floor((base - L.hud) * 0.108), 22, 31), top = L.hud + clampTo(Math.floor((base - L.hud) * 0.045), 6, 14);
      L.base = base; L.sleighTop = base - 17;
      L.hill = new Int16Array(L.w); const mid = L.w / 2;
      for (let x = 0; x < L.w; x++) { const u = x - mid; L.hill[x] = base + 8 - Math.round(3.2 * Math.sin(u / 23 + 0.9) + 2.2 * Math.sin(u / 11.5 + 2.4)); }
      L.geo = { w: L.fw, rowY: [top, top + rowGap, top + rowGap * 2], catchY: base - 12, groundAt: x => L.hill[clampTo(Math.round(x + L.fx), 0, L.w - 1)] };
      S.resize(L.w, L.h); paintBackdrop();
      return !old || old.w !== L.geo.w || old.catchY !== L.geo.catchY || old.rowY[2] !== L.geo.rowY[2] || old.rowY[0] !== L.geo.rowY[0];
    }
    function fitCanvas() {
      if (canvas.width !== L.w || canvas.height !== L.h) { canvas.width = L.w; canvas.height = L.h; }
      const w = L.w * L.css + 'px', h = L.h * L.css + 'px';
      if (canvas.style.width !== w || canvas.style.height !== h) { canvas.style.width = w; canvas.style.height = h; canvas.style.right = canvas.style.bottom = 'auto'; }
    }
    const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
    function paintBackdrop() {
      S.px.fill(C.sky);
      const area = L.w * L.h, stars = [C.star, C.star, C.dim, C.pink, C.dim];
      for (let i = 0; i < area / 1500; i++) S.dot(hash(i) * L.w, L.hud + hash(i + 500) * (L.base - L.hud), stars[i % 5]);
      for (let i = 0; i < area / 9000; i++) S.blit(ART.flake, hash(i + 40) * L.w - 3, L.hud + 6 + hash(i + 940) * (L.base - L.hud - 40), C.flake);
      for (let i = 0, x = -4; x < L.w; i++) { // distant pines
        const h = 14 + Math.floor(hash(i + 70) * 17), foot = L.base + 12;
        for (let y = 0; y < h; y++) { const half = Math.floor((y % 7) * 0.55 + y * 0.22); S.rect(x - half, foot - h + y, half * 2 + 1, 1, C.far); }
        x += 9 + Math.floor(hash(i + 90) * 19);
      }
      for (let x = 0; x < L.w; x++) {
        const y = L.hill[x], u = x - L.w / 2, a = 7 + Math.round(3 * Math.sin(u / 17 + 1) + 2 * Math.sin(u / 7)), b = a + 13 + Math.round(4 * Math.sin(u / 29 + 3));
        S.rect(x, y, 1, a, C.snow1); S.rect(x, y + a, 1, b - a, C.snow2); S.rect(x, y + b, 1, L.h, C.snow3);
      }
      S.rect(0, 0, L.w, L.hud, C.hud); S.rect(0, L.hud, L.w, 1, C.hudLine);
      L.bg = S.px.slice();
    }

    // ---- run state ----
    let sim = null, mode = 'title', modeT = 0, clock = 0, acc = 0, demo = true, best = null, newBest = false, board = null, resumeT = 0;
    const V = { floats: [], bits: [], sunk: [], stow: [], heartT: 0, bump: 0, streakT: 0, banner: 0, pose: 1, facing: 1, scoreT: 0, last: null };
    const snow = Array.from({ length: 26 }, (_, i) => ({ x: hash(i + 200), y: hash(i + 300), v: 7 + hash(i + 400) * 9, p: hash(i + 600) * 7 }));
    const track = ctx.game.score();
    const setMode = m => { mode = m; modeT = 0; };

    function burst(x, y, n, colours, up, spread) {
      for (let i = 0; i < n && V.bits.length < 70; i++) V.bits.push({ x, y, vx: (Math.random() - 0.5) * spread, vy: -up * (0.4 + Math.random() * 0.8), t: 0, life: 0.3 + Math.random() * 0.25, c: colours[i % colours.length] });
    }
    const TINT = { red: [PAL.R, PAL.Y], blue: [PAL.A, PAL.W], gold: [PAL.V, PAL.Y, PAL.W] };
    function onSim(name, p) {
      if (name === 'catch') {
        V.stow.push({ type: p.type, x: p.x, y: p.y, t: 0 }); V.bump = 0.14;
        burst(p.x, L.geo.catchY, p.type === 'gold' ? 12 : 6, TINT[p.type], 46, 70);
        if (demo) return;
        V.floats.push({ x: clampTo(p.x, 12, L.fw - 12), y: L.sleighTop - 9, t: 0, text: '+' + TYPES[p.type].points, c: p.type === 'red' ? C.white : p.type === 'blue' ? PAL.A : C.yellow });
        track.set(sim.score); V.scoreT = 0.16; V.streakT = 0.16;
        if (p.type === 'gold') audio.fx.catchGold(); else if (p.type === 'blue') audio.fx.catchBlue(); else audio.fx.catchRed(((sim.streak - 1) % 11) + 1);
        haptic(p.type === 'gold' ? 'medium' : 'light');
        ctx.platform.interact({ type: 'catch', present: p.type });
        if (sim.streak % 25 === 0) { audio.fx.streak(); V.floats.push({ x: L.fw / 2, y: L.sleighTop - 30, t: -0.4, text: sim.streak + ' IN A ROW!', c: C.yellow }); ctx.platform.milestone('streak', { count: sim.streak }); }
      } else if (name === 'miss') {
        const gy = L.geo.groundAt(p.x);
        V.sunk.push({ type: p.type, x: p.x, y: gy + 2 - TYPES[p.type].h + 4, ground: gy, t: 0 });
        burst(p.x, gy, 12, [C.snow1, C.white, C.snow2], 62, 92);
        if (demo) return;
        V.heartT = 0.9; audio.fx.miss(); haptic('warning');
      } else if (name === 'wave' && !demo) {
        V.banner = 1.7; if (p.wave > 1) { audio.fx.wave(); ctx.platform.milestone('wave', { wave: p.wave }); }
      } else if (name === 'over' && !demo) finish();
    }
    function newSim(isDemo) {
      demo = isDemo; V.floats.length = V.bits.length = V.sunk.length = V.stow.length = 0; V.heartT = 0; V.banner = 0; acc = 0; V.pose = V.facing = 1; V.last = null;
      const tune = readTune(); if (isDemo) { tune.ramp = 0; tune.gap = 1.9; }
      sim = null; sim = createSim(L.geo, tune, Math.random, (n, d) => onSim(n, d));
      if (!isDemo) V.banner = 1.7;
    }
    function startRun(x) {
      attempt++; newBest = false; board = null; track.reset();
      const from = sim ? sim.sleigh.x : null; newSim(false); if (from !== null) sim.sleigh.x = from;
      ctx.platform.start(); setMode('play'); if (x !== undefined) aim(x);
      audio.unlock(); readBest();
    }
    function finish() {
      const owner = attempt, score = sim.score;
      setMode('over'); audio.stop(); keys.left = keys.right = false;
      newBest = score > 0 && best !== null && score > best; if (best === null || score > best) best = score;
      if (newBest) { audio.fx.best(); haptic('success'); } else { audio.fx.over(); haptic('error'); }
      ctx.platform.fail({ score, wave: sim.wave });
      board = { state: 'loading', rows: [], mine: null };
      const live = () => !disposed && owner === attempt;
      track.submit('score', { label: score + ' pts', metadata: { wave: sim.wave, streak: sim.bestStreak } })
        .then(() => track.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }))
        .then(r => { if (live()) board = { state: 'ready', rows: (r && r.rows || []).slice(0, 3), mine: r && r.viewerRank || null }; })
        .catch(e => { if (live()) board = { state: 'failed', rows: [], mine: null }; ctx.platform.emit('score_unavailable', { message: String(e && e.message || e) }); });
    }
    function readBest() {
      const owner = attempt;
      track.rank('score', { scope: 'global', period: 'all_time' })
        .then(r => { if (disposed || owner !== attempt) return; const v = r && r.viewerRank ? Number(r.viewerRank.value) : 0; best = Math.max(best || 0, isFinite(v) ? v : 0); })
        .catch(() => { if (!disposed && owner === attempt && best === null) best = null; }); // unknown stays unknown: no false "new best"
    }
    const pause = () => { if (mode === 'play') { setMode('paused'); resumeT = 0; keys.left = keys.right = false; audio.stop(); } };
    const resume = () => { if (mode === 'paused' && !resumeT) { resumeT = 1.2; audio.fx.tick(); } };
    const toggleMute = () => { audio.setMuted(!audio.muted); try { if (caps.storage) ctx.storage.set('muted', audio.muted); } catch (e) { /* a preference only */ } };

    // ---- input ----
    const keys = { left: false, right: false };
    let finger = null;
    const field = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / L.css, y: (e.clientY - r.top) / L.css }; };
    const aim = x => { sim.sleigh.target = clampTo(x - L.fx, SLEIGH_HALF, L.fw - SLEIGH_HALF); };
    const corner = p => p.x > L.fx + L.fw - 24 && p.x < L.fx + L.fw + 6 && p.y > L.top - 6 && p.y < L.hud + 8;
    const restartReady = () => mode === 'over' && modeT > 0.8;
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock(); const p = field(e);
      if (corner(p)) { if (mode === 'play') pause(); else toggleMute(); return; }
      finger = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
      if (mode === 'title' || restartReady()) startRun(p.x); else if (mode === 'play') aim(p.x); else if (mode === 'paused') { resume(); aim(p.x); }
    });
    ctx.listen(canvas, 'pointermove', e => { if (e.pointerId === finger && (mode === 'play' || resumeT)) aim(field(e).x); });
    const lift = e => { audio.unlock(); if (e.pointerId === finger) finger = null; }; // some phones only allow sound from the lift
    ctx.listen(canvas, 'pointerup', lift); ctx.listen(canvas, 'pointercancel', e => { if (e.pointerId === finger) finger = null; });
    ctx.listen(window, 'keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, side = k === 'ArrowLeft' || k === 'a' ? 'left' : k === 'ArrowRight' || k === 'd' ? 'right' : null;
      const go = k === ' ' || k === 'Enter';
      if (side || go) { if (e.cancelable) e.preventDefault(); audio.unlock(); }
      if (e.repeat) return;
      if (side) { if (mode === 'title' || restartReady()) startRun(); keys[side] = true; keys.last = side; }
      else if (go) { if (mode === 'title' || restartReady()) startRun(); else resume(); }
      else if (k === 'Escape' || k === 'p') { if (mode === 'play') pause(); else resume(); }
      else if (k === 'm') toggleMute();
    });
    ctx.listen(window, 'keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === 'ArrowLeft' || k === 'a') keys.left = false; if (k === 'ArrowRight' || k === 'd') keys.right = false; });
    ctx.listen(window, 'blur', () => { keys.left = keys.right = false; finger = null; pause(); });

    // ---- time ----
    const cool = (o, k, dt) => { if (o[k] > 0) o[k] = Math.max(0, o[k] - dt); };
    function update(ms) {
      const dt = clampTo(ms, 0, 100) / 1000; clock += dt; modeT += dt;
      if (resumeT) { const was = Math.ceil(resumeT / 0.4); resumeT = Math.max(0, resumeT - dt); if (!resumeT) setMode('play'); else if (Math.ceil(resumeT / 0.4) !== was) audio.fx.tick(); }
      if (mode === 'play' || mode === 'title') {
        if (mode === 'title') { const n = sim.next(); if (n) { const d = n.x - sim.sleigh.x; sim.sleigh.target = sim.sleigh.x + clampTo(d, -70 * dt, 70 * dt); } }
        else sim.sleigh.dir = keys.left && keys.right ? (keys.last === 'left' ? -1 : 1) : keys.left ? -1 : keys.right ? 1 : 0;
        acc += dt; while (acc >= STEP && (mode === 'play' || mode === 'title')) { acc -= STEP; sim.step(STEP); }
      }
      if (mode === 'title' && sim.over) newSim(true);
      if (mode !== 'paused') {
        for (const k of ['bump', 'streakT', 'scoreT', 'banner', 'heartT']) cool(V, k, dt);
        for (const f of V.floats) f.t += dt; V.floats = V.floats.filter(f => f.t < 0.8);
        for (const b of V.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 210 * dt; } V.bits = V.bits.filter(b => b.t < b.life);
        for (const q of V.sunk) q.t += dt; V.sunk = V.sunk.filter(q => q.t < 1.1);
        for (const q of V.stow) q.t += dt; V.stow = V.stow.filter(q => q.t < 0.13);
        for (const f of snow) { f.y += f.v * dt / L.h; if (f.y > 1) f.y -= 1; }
      }
      // The team swings round only when it would otherwise leave the field.
      const x = sim.sleigh.x, reach = 12 + 3 * 16;
      if (V.facing > 0 && x + reach > L.fw + 1) V.facing = -1; else if (V.facing < 0 && x - reach < -1) V.facing = 1;
      V.pose += clampTo(V.facing - V.pose, -dt * 9, dt * 9);
      if (mode === 'play') { const k = sim.diff.k; if (sim.lives === 1) audio.play('bells', 1 + 0.25 * k); else audio.play(Math.floor((sim.wave - 1) / 2) % 2 ? 'deck' : 'jingle', 1 + 0.35 * k); }
      else if (mode === 'over' && modeT > 1.6) audio.play('silent', 1);
      audio.tick();
    }

    // ---- drawing ----
    const type = p => ART[p.type];
    function drawPresent(p, x) {
      const s = type(p), left = Math.round(x) - 5, y = Math.round(p.y);
      if (p.v) { const n = Math.min(9, Math.floor((p.y - p.y0) / 3)); S.rect(left + 2, y - n - n, 7, n, C.trail2); S.rect(left + 2, y - n, 7, n + 2, C.trail1); }
      S.blit(s, left, y);
      if (p.type === 'gold') { const k = Math.floor(clock * 7 + p.id) % 6, q = [[0, 2], [9, 6], [4, 9], [11, 1], [-1, 7], [7, 3]][k]; S.dot(left + q[0], y + q[1], C.white); S.dot(left + q[0], y + q[1] - 1, C.white); S.dot(left + q[0], y + q[1] + 1, C.white); S.dot(left + q[0] - 1, y + q[1], C.white); S.dot(left + q[0] + 1, y + q[1], C.white); }
    }
    function drawTrees() {
      const beat = Math.floor(clock * 2) % 2;
      sim.trees.forEach((t, i) => {
        const tell = mode === 'over' ? 0 : t.tell, x = Math.round(t.x + L.fx) - 6 + (tell > 0 ? (Math.floor(clock * 22) % 2 ? 1 : -1) : 0), y = Math.round(t.y);
        const blink = tell > 0 || Math.floor(clock * 6 + i * 3.7) % 29 === 0;
        S.blit((blink ? ART.treeShut : ART.tree)[(beat + i) % 2], x, y);
      });
      for (const p of sim.plans) { const left = p.spawnT - sim.t; if (left < TELL * 0.7 && mode !== 'over') { const s = type(p), n = Math.ceil(s.h * (1 - left / (TELL * 0.7))); S.blit(s, Math.round(p.tree.x + L.fx) - 5, p.y0, 0, s.h - n); } }
    }
    function drawSleigh() {
      const x = Math.round(sim.sleigh.x + L.fx), sad = mode === 'over', bob = sad ? 0 : Math.round(Math.sin(clock * 5) * 0.7), y = L.sleighTop + bob + (V.bump > 0.05 ? 1 : 0), left = V.pose < 0;
      const deer = left ? ART.deerL : ART.deer;
      for (let i = 3; i >= 1; i--) {
        const cx = clampTo(x + V.pose * (6 + i * 16), L.fx + 7, L.fx + L.fw - 7), f = sad ? 0 : Math.floor(clock * 9 + i * 0.7) % 2;
        if (Math.abs(V.pose) > 0.5) S.rect(left ? cx + 6 : cx - 10, L.base - 7, 5, 1, PAL.r);
        S.blit(deer[f], Math.round(cx) - 7, L.base - 14 + (sad ? 0 : f));
      }
      for (const q of V.stow) if (q.t < 0.13) { const k = q.t / 0.13; S.blit(ART[q.type], Math.round(mix(q.x + L.fx, x, k)) - 5, Math.round(mix(q.y, y + 5, k)), 0, 0, Math.ceil(12 * (1 - k * 0.5))); }
      S.blit(left ? ART.sleighL : ART.sleigh, x - 12, y);
      const n = mode === 'play' || mode === 'title' ? sim.next() : null; // mittens up for one about to land
      if (n && Math.abs(n.x - sim.sleigh.x) < 17 && L.geo.catchY - n.y < 46) { S.rect(x - 7, y + 4, 2, 4, PAL.R); S.rect(x + 6, y + 4, 2, 4, PAL.R); S.rect(x - 8, y + 2, 3, 2, C.white); S.rect(x + 6, y + 2, 3, 2, C.white); }
    }
    function drawHud() {
      const y = L.top + 4, x0 = L.fx + 4, right = L.fx + L.fw;
      const lives = demo ? LIVES : sim.lives;
      for (let i = 0; i < LIVES; i++) {
        const lost = i >= lives, fresh = i === lives && V.heartT > 0, x = x0 + i * 11;
        if (fresh && V.heartT > 0.72) S.blit(ART.heart, x, y + 1, C.white); else if (fresh && Math.floor(V.heartT * 10) % 2) S.blit(ART.heart, x, y + 1); else S.blit(lost ? ART.heartOff : ART.heart, x, y + 1);
      }
      if (mode === 'play') S.blit(ART.pause, right - 12, y + 1); else S.blit(audio.muted ? ART.soundOff : ART.soundOn, right - 13, y + 1);
      if (demo) return;
      const score = String(sim.score), sx = right - 19;
      S.text(score, sx, y + 1 - (V.scoreT > 0.08 ? 1 : 0), V.scoreT > 0 ? C.yellow : C.white, 1);
      S.blit(ART.coin, sx - S.textWidth(score) - 10, y + 1);
      const st = '*' + sim.streak, w = 13 + S.textWidth(st), mid = Math.round((x0 + 33 + sx - S.textWidth(score) - 10) / 2 - w / 2);
      S.blit(ART.hat, mid, y); S.text(st, mid + 13, y + 1 - (V.streakT > 0.08 ? 1 : 0), sim.streak ? C.white : C.grey);
    }
    const mid = () => L.fx + L.fw / 2;
    const blinkOn = () => Math.floor(modeT * 2.2) % 3 !== 2;
    function drawTitle() {
      const top = L.geo.rowY[2] + 20, room = L.sleighTop - top, y = top + Math.max(2, Math.floor((room - 92) * 0.36));
      S.text("SANTA'S LAST", mid(), y, C.white, 0.5, true, C.sky); S.text('DELIVERY', mid(), y + 18, C.red, 0.5, true, C.sky);
      const ly = y + 42; ['red', 'blue', 'gold'].forEach((t, i) => { const x = Math.round(mid() + (i - 1) * 44) - 13; S.rect(x - 1, ly - 1, 28, 14, C.sky); S.blit(ART[t], x, ly); S.text(TYPES[t].points, x + 14, ly + 3, C.white); });
      S.text('CATCH EVERY PRESENT', mid(), ly + 19, C.white, 0.5, false, C.sky);
      const hy = L.sleighTop - 12, sway = Math.round(Math.sin(clock * 3.4) * 2), half = S.textWidth('DRAG TO START') / 2 + 8;
      S.text('DRAG TO START', mid(), hy, C.yellow, 0.5, false, C.sky); S.text('<', mid() - half - sway, hy, C.yellow, 0.5, false, C.sky); S.text('>', mid() + half + sway, hy, C.yellow, 0.5, false, C.sky);
    }
    function panel(h, y) { const w = Math.min(148, L.fw - 8), x = Math.round(mid() - w / 2); S.rect(x - 1, y - 1, w + 2, h + 2, C.hudLine); S.rect(x, y, w, h, C.hud); return { x, w }; }
    function drawOver() {
      if (modeT < 0.55) return;
      const h = 132, y = Math.round(clampTo(L.hud + (L.sleighTop - L.hud - h) * 0.45, L.hud + 4, L.h)), p = panel(h, y), m = mid();
      S.text('GAME OVER', m, y + 7, C.white, 0.5, true);
      S.text(sim.score, m, y + 27, C.yellow, 0.5, true);
      if (newBest) S.text('NEW BEST!', m, y + 46, Math.floor(clock * 5) % 2 ? C.yellow : C.white, 0.5); else S.text(best === null ? 'WAVE ' + sim.wave : 'BEST ' + best, m, y + 46, C.white, 0.5);
      S.text('WAVE ' + sim.wave, p.x + 8, y + 59, C.grey); S.text('STREAK ' + sim.bestStreak, p.x + p.w - 8, y + 59, C.grey, 1);
      S.rect(p.x + 8, y + 70, p.w - 16, 1, C.hudLine);
      if (!board || board.state === 'loading') S.text('LOADING TOP 3', m, y + 88, C.grey, 0.5);
      else if (board.state === 'failed') S.text('TOP 3 UNAVAILABLE', m, y + 88, C.grey, 0.5);
      else if (!board.rows.length) S.text('NO SCORES YET', m, y + 88, C.grey, 0.5);
      else {
        board.rows.forEach((r, i) => {
          const me = board.mine && board.mine.rank === r.rank && board.mine.userId === r.userId, c = me ? C.yellow : C.white, ry = y + 75 + i * 10, v = String(Math.round(Number(r.value) || 0));
          let name = String(r.username || r.displayName || r.name || (me ? 'YOU' : '')).toUpperCase().replace(/[^A-Z0-9_.\-]/g, '');
          const max = p.w - 34 - S.textWidth(v); while (name && S.textWidth(name) > max) name = name.slice(0, -1);
          S.text(r.rank || i + 1, p.x + 8, ry, c); S.text(name, p.x + 18, ry, c); S.text(v, p.x + p.w - 8, ry, c, 1);
        });
        if (board.mine && board.mine.rank > 3) S.text('YOUR RANK #' + board.mine.rank, m, y + 106, C.yellow, 0.5);
      }
      if (restartReady() && blinkOn()) S.text('TAP TO PLAY AGAIN', m, y + 119, C.white, 0.5);
    }
    function render() {
      if (disposed) return;
      fitCanvas(); S.px.set(L.bg);
      for (const f of snow) { const x = f.x * L.w + Math.sin(clock * 0.7 + f.p) * 3, y = L.hud + 2 + f.y * (L.base + 14 - L.hud); if (y < L.hill[clampTo(Math.round(x), 0, L.w - 1)]) S.dot(x, y, C.grey); }
      drawTrees();
      drawSleigh();
      for (const p of sim.presents) drawPresent(p, p.x + L.fx);
      for (const q of V.sunk) { const s = ART[q.type], y = Math.round(q.y + Math.max(0, q.t - 0.5) * 14); S.blit(s, Math.round(q.x + L.fx) - 5, y, q.t < 0.07 ? C.white : 0, 0, clampTo(q.ground + 1 - y, 0, s.h)); }
      for (const b of V.bits) S.dot(b.x + L.fx, b.y, b.c);
      for (const f of V.floats) S.text(f.text, f.x + L.fx, f.y - Math.max(0, f.t) * 22, f.c, 0.5, false, C.sky);
      drawHud();
      if (mode === 'title') drawTitle();
      if (mode === 'play' && V.banner > 0) S.text('WAVE ' + sim.wave, mid(), Math.round(mix(L.geo.rowY[2] + 22, L.sleighTop, 0.35)), C.white, 0.5, true, C.sky);
      if (mode === 'paused') { const y = Math.round(mix(L.hud, L.sleighTop, 0.5)) - 20; panel(40, y); if (resumeT) S.text(Math.ceil(resumeT / 0.4), mid(), y + 13, C.yellow, 0.5, true); else { S.text('PAUSED', mid(), y + 7, C.white, 0.5, true); S.text('TAP TO RESUME', mid(), y + 27, C.yellow, 0.5); } }
      if (mode === 'over') drawOver();
      g.putImageData(new ImageData(S.bytes, L.w, L.h), 0, 0);
    }

    // A resize or inset change that moves the field cannot keep a run fair, so
    // presents in the air are re-planned on the new field and nothing is lost.
    ctx.onResize(() => {
      if (!layout() || !sim) return;
      if (mode === 'title') { newSim(true); return; }
      sim.refit(L.geo); if (mode === 'play') pause();
    });
    layout(); newSim(true); render();
    ctx.game.loop({ update, render, onResume: () => { if (mode === 'play') pause(); } });
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    ctx.platform.ready();
    readBest();
    if (window.__SLD_DEV) window.__SLD = { get sim() { return sim; }, get mode() { return mode; }, get best() { return best; }, get board() { return board; }, L, V, S, audio, keys };
  }
};

})();
