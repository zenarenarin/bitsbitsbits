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
