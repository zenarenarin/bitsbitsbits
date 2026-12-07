// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// KERN THIS — The City That Lost Its Spacing. A Plethora Studio typography game.
// Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_util.js ----
// ---------- palette, random, pixel painter ----------
// Every colour in the world comes from this table. Dark blues and violets
// build the city; amber and orange are the only light; gold is reserved for
// selection and restoration.
const HEX = {
  ink:      '#14132a', // deepest shadow, below the brief's midnight
  midnight: '#24243E',
  indigo:   '#353452',
  violet:   '#514767',
  lavender: '#77718F',
  teal:     '#526E79',
  tealDk:   '#3a4f5c',
  amber:    '#E98A43',
  gold:     '#F6C66A',
  burnt:    '#B95739',
  ember:    '#7a3a35',
  cream:    '#FBE3B0',
  white:    '#FFF4D8',
  plum:     '#2c2742',
  dusk:     '#433a5c',
};
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b) { return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1); }
function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
function rgba32(hex) { const c = hexRgb(hex); return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; }

// 4x4 Bayer matrix, normalised to (0,1). Used for every dither so that all
// gradients share the same deliberate pattern.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
function bayer(x, y) { return BAYER[((y & 3) << 2) | (x & 3)]; }

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); }
function approach(v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); }

// Offscreen pixel buffers. OffscreenCanvas where available; otherwise a
// runtime-made canvas, detached from the page, used only as a buffer.
let RT = null;
function makeCanvas(w, h) {
  w = Math.max(1, w | 0); h = Math.max(1, h | 0);
  let c;
  if (typeof OffscreenCanvas === 'function') c = new OffscreenCanvas(w, h);
  else { c = RT.createCanvas2D({ input: 'passthrough' }); c.style.display = 'none'; if (c.parentNode) c.parentNode.removeChild(c); }
  c.width = w; c.height = h; return c;
}

// Pixel painter: writes into a Uint32 RGBA buffer, then onto a canvas.
// All world art is painted with it, so every edge is a hard pixel edge.
class Px {
  constructor(w, h) { this.w = w; this.h = h; this.data = new Uint32Array(w * h); }
  set(x, y, col) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.data[y * this.w + x] = col; }
  get(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.data[(y | 0) * this.w + (x | 0)]; }
  rect(x, y, w, h, col) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    for (let j = y0; j < y1; j++) { const o = j * this.w; for (let i = x0; i < x1; i++) this.data[o + i] = col; }
  }
  // dithered rect: pixel gets col where density(x,y) > bayer threshold
  drect(x, y, w, h, col, density) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const d = typeof density === 'function' ? density(i, j) : density;
      if (d > bayer(i, j)) this.data[j * this.w + i] = col;
    }
  }
  hline(x0, x1, y, col) { if (x1 < x0) [x0, x1] = [x1, x0]; this.rect(x0, y, x1 - x0 + 1, 1, col); }
  vline(x, y0, y1, col) { if (y1 < y0) [y0, y1] = [y1, y0]; this.rect(x, y0, 1, y1 - y0 + 1, col); }
  // integer Bresenham line
  line(x0, y0, x1, y1, col) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1; let err = dx + dy;
    for (;;) { this.set(x0, y0, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  }
  // arch-topped rect: semicircle of radius w/2 on top of a rect
  arch(x, y, w, h, col) {
    const r = w / 2;
    for (let j = 0; j < h; j++) {
      let inset = 0;
      if (j < r) { const dy = r - j - 0.5; inset = Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy))); }
      this.rect(x + inset, y + j, w - inset * 2, 1, col);
    }
  }
  ellipse(cx, cy, rx, ry, col, density) {
    for (let j = -ry; j <= ry; j++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry))));
      if (density == null) this.rect(cx - hw, cy + j, hw * 2 + 1, 1, col);
      else this.drect(cx - hw, cy + j, hw * 2 + 1, 1, col, density);
    }
  }
  toCanvas(c) {
    c = c || makeCanvas(this.w, this.h);
    const g = c.getContext('2d'); const img = g.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data); g.putImageData(img, 0, 0); return c;
  }
}

// Tiny 3x5 pixel face for diegetic small print (times, platform numbers,
// "NOW SHOWING"). Never used for the puzzle words, which are real typefaces.
const MICRO = {
  'A': '010101111101101', 'B': '110101110101110', 'C': '011100100100011', 'D': '110101101101110', 'E': '111100110100111',
  'F': '111100110100100', 'G': '011100101101011', 'H': '101101111101101', 'I': '111010010010111', 'J': '001001001101010',
  'K': '101101110101101', 'L': '100100100100111', 'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010',
  'P': '110101110100100', 'Q': '010101101110011', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
  'U': '101101101101111', 'V': '101101101101010', 'W': '101101111111101', 'X': '101101010101101', 'Y': '101101010010010',
  'Z': '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001110', ':': '000010000010000', '.': '000000000000010', '-': '000000111000000', ' ': '000000000000000',
  '/': '001001010100100', '·': '000000010000000', '&': '010101010101011', "'": '010010000000000',
};
function microWidth(s) { return s.length * 4 - 1; }
function microText(px, s, x, y, col) {
  for (let k = 0; k < s.length; k++) {
    const m = MICRO[s[k]] || MICRO[' '];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (m[j * 3 + i] === '1') px.set(x + k * 4 + i, y + j, col);
  }
}
// same, onto a 2D context (for dynamic boards)
function microTextG(g, s, x, y) {
  for (let k = 0; k < s.length; k++) {
    const m = MICRO[s[k]] || MICRO[' '];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (m[j * 3 + i] === '1') g.fillRect(x + k * 4 + i, y + j, 1, 1);
  }
}

// ---- 01_type.js ----
// ---------- typefaces, glyph masks and the optical spacing model ----------
// Each puzzle word is built from separately positioned glyph masks rasterised
// from a real typeface at an exact cap height, so the signage keeps one pixel
// scale with the rest of the city. Spacing is measured between ink, not boxes.

const FONTS = {
  // tall condensed caps: crown sign, blade sign, billboard
  bebas:  { family: 'KT Bebas', reg: ['bebas-neue', '1.0.0'], weight: '400', style: 'normal', fallback: 'Impact, "Arial Narrow", "Helvetica Neue", sans-serif', fbWeight: '700', stem: 0.24, depth: 0.32, vstem: 0.26, clear: 2 },
  // high-contrast display serif: readerboard, inscription
  serif:  { family: 'KT Serif', reg: ['dm-serif-display', '1.0.0'], weight: '400', style: 'normal', fallback: 'Georgia, "Times New Roman", serif', fbWeight: '700', stem: 0.17, depth: 0.30, vstem: 0.2, clear: 1 },
  // its italic: neon script on the record shop
  italic: { family: 'KT Serif Italic', reg: ['dm-serif-display', '1.0.0'], weight: '400', style: 'italic', fallback: 'Georgia, "Times New Roman", serif', fbWeight: '700', fbStyle: 'italic', stem: 0.15, depth: 0.28, vstem: 0.2, clear: 2 },
  // sturdy grotesque: departure board lamps
  grotesk: { family: 'KT Grotesk', reg: ['inter', '1.0.0'], weight: '700', style: 'normal', fallback: '"Arial Black", Arial, sans-serif', fbWeight: '800', stem: 0.24, depth: 0.32, vstem: 0.24, clear: 1 },
};

async function loadFonts(ctx) {
  const jobs = Object.values(FONTS).map(f => {
    f.loaded = false;
    let p;
    try { p = ctx.loadFont(f.family, f.reg[0], f.reg[1], { weight: f.weight, style: f.style }); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(face => {
      try { if (face && document.fonts && !document.fonts.has(face)) document.fonts.add(face); } catch (e) { }
      f.loaded = true;
    }).catch(() => { f.loaded = false; });
  });
  // never hold the city hostage to a font download
  await Promise.race([Promise.all(jobs), new Promise(r => ctx.timeout(r, 4500))]);
  try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => ctx.timeout(r, 800))]); } catch (e) { }
}

function cssFont(f, px) {
  if (f.loaded) return `${f.style} ${f.weight} ${px}px "${f.family}"`;
  return `${f.fbStyle || 'normal'} ${f.fbWeight || '400'} ${px}px ${f.fallback}`;
}

const _rc = { c: null, g: null };
function rasterCtx(w, h) {
  if (!_rc.c) { _rc.c = makeCanvas(w, h); _rc.g = _rc.c.getContext('2d', { willReadFrequently: true }); }
  if (_rc.c.width < w || _rc.c.height < h) { _rc.c.width = Math.max(_rc.c.width, w); _rc.c.height = Math.max(_rc.c.height, h); _rc.g = _rc.c.getContext('2d', { willReadFrequently: true }); }
  return _rc.g;
}

// cap-height / font-size ratio for a face, measured from a large 'H'
function capRatio(f) {
  const key = f.loaded ? 'cr' : 'crFb';
  if (f[key]) return f[key];
  const S = 200, g = rasterCtx(S * 2, S * 2);
  g.clearRect(0, 0, S * 2, S * 2); g.font = cssFont(f, S); g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  g.fillText('H', 20, S * 1.5);
  const d = g.getImageData(0, 0, S * 2, S * 2).data; let top = S * 2;
  for (let y = 0; y < S * 2 && top === S * 2; y++) for (let x = 0; x < S * 2; x++) if (d[(y * S * 2 + x) * 4 + 3] > 127) { top = y; break; }
  f[key] = (S * 1.5 - top) / S;
  return f[key];
}

// Rasterise one glyph to a 1-bit mask at cap height H (pixels).
// Returns { ch, w, h, asc, m } where asc = rows above the baseline.
const _glyphCache = new Map();
function glyphMask(fontKey, ch, H) {
  const f = FONTS[fontKey];
  const key = fontKey + (f.loaded ? '' : '~') + '|' + ch + '|' + H;
  if (_glyphCache.has(key)) return _glyphCache.get(key);
  const size = H / capRatio(f);
  const W = Math.ceil(size * 2.2) + 8, Hh = Math.ceil(size * 2.2) + 8, bx = Math.round(size * 0.5), by = Math.round(size * 1.5);
  const g = rasterCtx(W, Hh);
  g.clearRect(0, 0, W, Hh); g.font = cssFont(f, size); g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  g.fillText(ch, bx, by);
  const d = g.getImageData(0, 0, W, Hh).data;
  let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 120) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  let out;
  if (x1 < 0) out = { ch, w: Math.round(H * 0.3), h: 1, asc: 0, m: new Uint8Array(Math.round(H * 0.3)) };
  else {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = d[((y + y0) * W + x + x0) * 4 + 3] > 120 ? 1 : 0;
    out = { ch, w, h, asc: by - y0, m };
  }
  _glyphCache.set(key, out);
  return out;
}

// --- the optical spacing model ---
// For a pair, look at the white that lies between the two letters row by row
// (column by column for stacked letters). Each letter's contribution is how
// far its ink sits back from its own edge, capped at a depth D so open counters
// (C, L, T's arm) do not pull the pair together without limit. The gap is set
// so the mean white across the zone equals G, the gap two straight stems would
// have. That is area-based spacing: equal-looking volumes of white between
// letters, not equal numbers. Rows where one letter has no ink contribute the
// full depth D. Finally the pair is kept from touching (physical letters can't).
function sideProfiles(a, b, vertical) {
  // returns arrays distA, distB over the shared zone, plus all-span minimum
  const A = [], B = [];
  if (!vertical) {
    const top = -Math.max(a.asc, b.asc), bot = Math.max(a.h - a.asc, b.h - b.asc) - 1;
    for (let r = top; r <= bot; r++) {
      const ra = r + a.asc, rb = r + b.asc;
      let da = Infinity, db = Infinity;
      if (ra >= 0 && ra < a.h) for (let x = a.w - 1; x >= 0; x--) if (a.m[ra * a.w + x]) { da = a.w - 1 - x; break; }
      if (rb >= 0 && rb < b.h) for (let x = 0; x < b.w; x++) if (b.m[rb * b.w + x]) { db = x; break; }
      A.push({ r, d: da }); B.push({ r, d: db });
    }
  } else {
    // letters centred on a shared axis: a above b
    const ax = -Math.floor(a.w / 2), bx = -Math.floor(b.w / 2);
    const left = Math.min(ax, bx), right = Math.max(ax + a.w, bx + b.w) - 1;
    for (let c = left; c <= right; c++) {
      const ca = c - ax, cb = c - bx;
      let da = Infinity, db = Infinity;
      if (ca >= 0 && ca < a.w) for (let y = a.h - 1; y >= 0; y--) if (a.m[y * a.w + ca]) { da = a.h - 1 - y; break; }
      if (cb >= 0 && cb < b.w) for (let y = 0; y < b.h; y++) if (b.m[y * b.w + cb]) { db = y; break; }
      A.push({ r: c, d: da }); B.push({ r: c, d: db });
    }
  }
  return { A, B };
}
function opticalGap(a, b, spec, H, vertical) {
  const G = (vertical ? spec.vstem : spec.stem) * H, D = spec.depth * H;
  const { A, B } = sideProfiles(a, b, vertical);
  let sum = 0, n = 0, minTouch = Infinity;
  for (let i = 0; i < A.length; i++) {
    const da = A[i].d, db = B[i].d;
    if (da !== Infinity && db !== Infinity) minTouch = Math.min(minTouch, da + db);
    // zone: rows above the baseline only (descenders don't set rhythm)
    if (!vertical && A[i].r >= 0) continue;
    if (da === Infinity && db === Infinity) continue;
    sum += Math.min(da, D) + Math.min(db, D); n++;
  }
  let g = G - (n ? sum / n : 0);
  const clear = spec.clear;
  if (minTouch !== Infinity) g = Math.max(g, clear - minTouch);
  else g = Math.max(g, clear);
  return { gap: Math.round(g), minGap: minTouch === Infinity ? clear : clear - minTouch };
}

// A word made of separately positioned glyphs.
class Word {
  constructor(o) {
    this.text = o.text; this.font = o.font; this.H = o.H; this.vertical = !!o.vertical;
    this.cx = o.cx; this.base = o.base;        // horizontal: centre x, baseline y. vertical: axis x, centre y
    this.left = o.left == null ? null : o.left; // left-aligned words (departure board)
    this.glyphs = [...o.text].map(ch => glyphMask(o.font, ch, o.H));
    const spec = FONTS[o.font];
    const n = this.glyphs.length - 1;
    this.ref = []; this.minGap = []; this.gaps = []; this.init = []; this.broken = []; this.locked = [];
    for (let i = 0; i < n; i++) {
      const og = opticalGap(this.glyphs[i], this.glyphs[i + 1], spec, o.H, this.vertical);
      let ref = og.gap + ((o.curate && o.curate[i]) || 0);   // curated per-pair correction
      ref = Math.max(ref, og.minGap);
      this.ref[i] = ref; this.minGap[i] = og.minGap;
      const off = (o.errors && o.errors[i]) || 0;
      const g0 = Math.max(og.minGap, ref + off);
      this.init[i] = g0; this.gaps[i] = g0;
      this.broken[i] = g0 !== ref && Math.abs(g0 - ref) > tolerance(o.H).acc;
      this.locked[i] = false;
    }
    this.pin = 0;          // float offset that keeps one block still while dragging; glides back to 0
    this.lit = [];         // per letter light 0..1
    this.flick = [];       // per letter flicker phase
    for (let i = 0; i <= n; i++) { this.lit[i] = 0; this.flick[i] = Math.random() * 10; }
    this.layout();
  }
  get pairs() { return this.glyphs.length - 1; }
  total() { let t = 0; for (const g of this.glyphs) t += this.vertical ? g.h : g.w; for (const g of this.gaps) t += g; return t; }
  // integer positions for every glyph's ink box
  layout() {
    const tot = this.total();
    const P = [];
    if (!this.vertical) {
      let x = Math.round((this.left != null ? this.left : this.cx - tot / 2) + this.pin);
      for (let i = 0; i < this.glyphs.length; i++) { const g = this.glyphs[i]; P.push({ x, y: this.base - g.asc, w: g.w, h: g.h }); x += g.w + (this.gaps[i] || 0); }
    } else {
      let y = Math.round(this.base - tot / 2 + this.pin);
      for (let i = 0; i < this.glyphs.length; i++) { const g = this.glyphs[i]; P.push({ x: this.cx - Math.floor(g.w / 2), y, w: g.w, h: g.h }); y += g.h + (this.gaps[i] || 0); }
    }
    this.pos = P; return P;
  }
  // centre of gap i in world coords
  gapCenter(i) {
    const a = this.pos[i], b = this.pos[i + 1];
    if (!this.vertical) return { x: (a.x + a.w + b.x) / 2, y: this.base - this.H / 2 };
    return { x: this.cx, y: (a.y + a.h + b.y) / 2 };
  }
  bounds() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of this.pos) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  error(i) { return this.gaps[i] - this.ref[i]; }
  remaining() { let k = 0; for (let i = 0; i < this.pairs; i++) if (this.broken[i] && !this.locked[i]) k++; return k; }
}

// Tolerances scale with cap height; a pixel means more on a small letter.
function tolerance(H) {
  // exact = excellent; one pixel = very close; on large letters two pixels still reads as acceptable
  return { exc: 0, close: 1, acc: H >= 18 ? 2 : 1 };
}
function grade(err, H) {
  const t = tolerance(H), a = Math.abs(err);
  if (a <= t.exc) return { tier: 'excellent', pts: 100 };
  if (a <= t.close) return { tier: 'very close', pts: 80 };
  if (a <= t.acc) return { tier: 'acceptable', pts: 60 };
  return null;
}

// ---- 02_world.js ----
// ---------- THE OLD CINEMA DISTRICT ----------
// World is W x H logical pixels. The main architecture is painted once as
// material+tone IDs, then resolved twice: a dead night palette and a restored,
// amber-lit palette. A light field built from the signs that have been
// restored decides, through a Bayer threshold, which palette each pixel takes,
// so light spreads across stone in deliberate dither steps.

const W = 380, H = 600;
const STREET = 446;     // building line / top of the pavement
const CURB = 454;       // pavement edge; road below

const MAT = { STONE: 1, BRICK: 2, HOTEL: 3, METAL: 4, GLASS: 5, ROAD: 6, PAVE: 7, DEEP: 8, DECO: 9, CREAM: 10, FILL: 11 };
const id = (m, t) => m * 4 + t;
// [dead night tones 0..3], [restored tones 0..3]
const MATPAL = {
  [MAT.STONE]: [['#1b1a31', '#26253f', '#322f4d', '#423c5d'], ['#2a2034', '#4d3040', '#8a4a3c', '#d8823f']],
  [MAT.BRICK]: [['#191830', '#22213b', '#2c2a47', '#383452'], ['#261d30', '#3f2a3a', '#6e3d38', '#b95739']],
  [MAT.HOTEL]: [['#171c2c', '#1e2637', '#283545', '#364857'], ['#211f33', '#353246', '#5a5058', '#b9784a']],
  [MAT.METAL]: [['#101022', '#18182c', '#24233b', '#34324f'], ['#1a1424', '#2e2230', '#6a3a2e', '#e98a43']],
  [MAT.GLASS]: [['#121226', '#191934', '#232345', '#33335b'], ['#1a1628', '#2a2236', '#45303e', '#7a4a44']],
  [MAT.ROAD]:  [['#121126', '#17162d', '#1d1c37', '#262544'], ['#18142a', '#221a30', '#33243a', '#5a3438']],
  [MAT.PAVE]:  [['#1a1932', '#21203b', '#2a2846', '#363352'], ['#241c30', '#36283a', '#5e3a3a', '#a65238']],
  [MAT.DEEP]:  [['#0c0b1c', '#0f0e21', '#131227', '#18172e'], ['#120e1c', '#171222', '#1e1628', '#261a2e']],
  [MAT.DECO]:  [['#2a2640', '#3a3452', '#4a4262', '#5a5070'], ['#6a3a2a', '#b95739', '#e98a43', '#f6c66a']],
  [MAT.CREAM]: [['#2c2a44', '#38354f', '#46425e', '#56506c'], ['#7a5a46', '#b98a5a', '#e8c48a', '#fbe3b0']],
  [MAT.FILL]:  [['#141327', '#1a1930', '#21203a', '#2a2845'], ['#1c1628', '#281e32', '#3a2a3a', '#5a3a3c']],
};

function buildWorld(seed) {
  const R = rng(seed);
  const ids = new Px(W, H);           // material ids for the main layer (0 = empty)
  const windows = [];                 // dynamic lit windows {layer, x,y,w,h, th, tint, seed}
  const P = (x, y, w, h, m, t) => ids.rect(x, y, w, h, id(m, t));
  const sky = paintSky(R), far = paintFar(R, windows), mid = paintMid(R, windows);

  // ---------- road & pavement ----------
  P(0, STREET, W, CURB - STREET, MAT.PAVE, 1);
  for (let x = 0; x < W; x += 14) P(x, STREET, 1, CURB - STREET, MAT.PAVE, 0);
  P(0, STREET, W, 1, MAT.PAVE, 2);
  P(0, CURB, W, 2, MAT.PAVE, 3); P(0, CURB + 2, W, 1, MAT.PAVE, 0);
  P(0, CURB + 3, W, H - CURB - 3, MAT.ROAD, 1);
  // tram rails and worn lane paint, very low contrast
  for (const ry of [500, 506, 548, 554]) P(0, ry, W, 1, MAT.ROAD, 2);
  for (let x = 6; x < W; x += 30) P(x, 527, 14, 1, MAT.ROAD, 3);
  // cobble texture: sparse ordered speckle
  for (let y = CURB + 4; y < H; y++) for (let x = 0; x < W; x++) if (((x * 7 + y * 13) % 23) === 0 && R() < 0.5) ids.set(x, y, id(MAT.ROAD, 0));

  // ---------- left filler and right filler ----------
  P(0, 150, 22, STREET - 150, MAT.FILL, 1); P(0, 150, 22, 3, MAT.FILL, 3);
  for (let y = 164; y < STREET - 20; y += 22) for (let x = 3; x < 20; x += 8) { P(x, y, 5, 12, MAT.GLASS, 1); windows.push({ layer: 'main', x, y, w: 5, h: 12, th: 0.55 + R() * 0.45, tint: R(), seed: R() * 100 }); }
  P(362, 190, 18, STREET - 190, MAT.FILL, 1); P(362, 190, 18, 2, MAT.FILL, 3);
  for (let y = 200; y < STREET - 20; y += 20) { P(367, y, 6, 11, MAT.GLASS, 1); windows.push({ layer: 'main', x: 367, y, w: 6, h: 11, th: 0.5 + R() * 0.5, tint: R(), seed: R() * 100 }); }

  paintStation(ids, P, R, windows);
  paintHotel(ids, P, R, windows);
  paintCinema(ids, P, R, windows);

  return { ids, sky, far, mid, fg: paintFg(R), windows };
}

// ---------- STATION (left): giant arched window, departure board, inscription ----------
const STATION = { x: 22, w: 112, top: 118 };
const BIGWIN = { x: 38, y: 132, w: 80, h: 112 };
function paintStation(ids, P, R, windows) {
  const { x, w, top } = STATION;
  P(x, top, w, STREET - top, MAT.BRICK, 1);
  // gable with clock
  for (let j = 0; j < 18; j++) P(x + 30 + j, top - j, w - 60 - j * 2, 1, MAT.BRICK, 1);
  P(x, top, w, 3, MAT.BRICK, 3); P(x, top + 3, w, 1, MAT.BRICK, 0);
  P(x - 2, top - 1, w + 4, 2, MAT.METAL, 2);
  ids.ellipse(x + w / 2, top - 6, 7, 7, id(MAT.METAL, 1));
  ids.ellipse(x + w / 2, top - 6, 5, 5, id(MAT.CREAM, 1));
  P(x + w / 2, top - 10, 1, 4, MAT.METAL, 0); P(x + w / 2, top - 6, 3, 1, MAT.METAL, 0);
  // brick coursing, very quiet
  for (let y = top + 6; y < STREET; y += 4) for (let xx = x + ((y >> 2) & 1) * 3; xx < x + w; xx += 6) ids.set(xx, y, id(MAT.BRICK, 0));
  // pilasters
  for (const px of [x + 2, x + w - 8]) { P(px, top + 4, 6, STREET - top - 4, MAT.BRICK, 2); P(px, top + 4, 1, STREET - top - 4, MAT.BRICK, 3); }
  // the giant window: deep reveal, glass, tracery
  const B = BIGWIN;
  ids.arch(B.x - 4, B.y - 4, B.w + 8, B.h + 8, id(MAT.BRICK, 3));
  ids.arch(B.x - 2, B.y - 2, B.w + 4, B.h + 4, id(MAT.BRICK, 0));
  ids.arch(B.x, B.y, B.w, B.h, id(MAT.GLASS, 1));
  for (let j = 0; j < B.h; j += 1) for (let i = 0; i < B.w; i++) if (ids.get(B.x + i, B.y + j) === id(MAT.GLASS, 1) && ((i + j) % 9 === 0)) ids.set(B.x + i, B.y + j, id(MAT.GLASS, 2));
  // mullions & transoms
  for (const mx of [B.x + 19, B.x + 39, B.x + 59]) P(mx, B.y + 14, 2, B.h - 14, MAT.METAL, 1);
  for (let ty = B.y + 52; ty < B.y + B.h; ty += 20) P(B.x, ty, B.w, 1, MAT.METAL, 1);
  // tracery rose in the arch
  ids.ellipse(B.x + 40, B.y + 24, 13, 13, id(MAT.METAL, 1));
  ids.ellipse(B.x + 40, B.y + 24, 11, 11, id(MAT.GLASS, 1));
  ids.ellipse(B.x + 40, B.y + 24, 3, 3, id(MAT.METAL, 1));
  for (let a = 0; a < 8; a++) { const ca = Math.cos(a * Math.PI / 4), sa = Math.sin(a * Math.PI / 4); ids.line(B.x + 40 + ca * 3, B.y + 24 + sa * 3, B.x + 40 + ca * 11, B.y + 24 + sa * 11, id(MAT.METAL, 1)); }
  P(B.x - 6, B.y + B.h, B.w + 12, 3, MAT.BRICK, 3); P(B.x - 6, B.y + B.h + 3, B.w + 12, 1, MAT.BRICK, 0);
  // the giant window glows as a block (dynamic): registered as a big window
  windows.push({ layer: 'main', big: true, x: B.x, y: B.y, w: B.w, h: B.h, th: 0, tint: 0.5, seed: 1 });
  // platform girder: departure board hangs from it
  P(x - 4, 252, w + 8, 6, MAT.METAL, 1); P(x - 4, 252, w + 8, 1, MAT.METAL, 3); P(x - 4, 257, w + 8, 1, MAT.METAL, 0);
  for (let gx = x - 2; gx < x + w + 2; gx += 6) { ids.line(gx, 258, gx + 3, 262, id(MAT.METAL, 2)); ids.line(gx + 3, 262, gx + 6, 258, id(MAT.METAL, 2)); }
  P(x - 4, 262, w + 8, 2, MAT.METAL, 1);
  // hanger rods for the board
  P(42, 264, 1, 8, MAT.METAL, 2); P(114, 264, 1, 8, MAT.METAL, 2);
  // inscription band (dynamic carving drawn by the sign)
  P(x + 8, 332, w - 16, 22, MAT.BRICK, 2); P(x + 8, 332, w - 16, 1, MAT.BRICK, 3); P(x + 8, 353, w - 16, 1, MAT.BRICK, 0);
  // arcade: three arches at street level
  for (let k = 0; k < 3; k++) {
    const ax = x + 12 + k * 31;
    ids.arch(ax - 2, 362, 28, STREET - 362, id(MAT.BRICK, 3));
    ids.arch(ax, 364, 24, STREET - 364, id(MAT.DEEP, 1));
    P(ax + 2, 392, 20, STREET - 392, MAT.GLASS, 1);
    P(ax + 11, 392, 2, STREET - 392, MAT.METAL, 1);
    windows.push({ layer: 'main', x: ax + 2, y: 392, w: 20, h: STREET - 392, th: 0.62, tint: 0.8, seed: k * 7, door: true });
  }
}

// ---------- HOTEL (right): billboard on the roof, blade sign, record shop ----------
const HOTEL = { x: 252, w: 110, top: 160 };
function paintHotel(ids, P, R, windows) {
  const { x, w, top } = HOTEL;
  P(x, top, w, STREET - top, MAT.HOTEL, 1);
  P(x - 2, top - 3, w + 4, 3, MAT.HOTEL, 3); P(x - 2, top, w + 4, 1, MAT.HOTEL, 0);
  // storey bands
  for (let y = top + 34; y < 340; y += 36) { P(x, y, w, 2, MAT.HOTEL, 2); P(x, y + 2, w, 1, MAT.HOTEL, 0); }
  // windows (skip the blade column)
  for (let y = top + 10; y < 330; y += 36) for (let c = 0; c < 4; c++) {
    const wx = x + 34 + c * 19; if (wx > x + w - 12) continue;
    P(wx - 1, y - 1, 12, 22, MAT.HOTEL, 0); P(wx, y, 10, 20, MAT.GLASS, 1); P(wx, y + 9, 10, 1, MAT.METAL, 1); P(wx + 5, y, 1, 20, MAT.METAL, 1);
    P(wx - 2, y + 20, 14, 2, MAT.HOTEL, 3);
    windows.push({ layer: 'main', x: wx, y, w: 10, h: 20, th: 0.2 + R() * 0.75, tint: R(), seed: R() * 100, figure: R() < 0.18 });
  }
  // fire escape on the far right
  for (let y = top + 30; y < 340; y += 36) { P(x + w - 14, y, 14, 1, MAT.METAL, 2); for (let i = 0; i < 14; i += 3) P(x + w - 14 + i, y - 6, 1, 6, MAT.METAL, 1); ids.line(x + w - 13, y + 1, x + w - 2, y + 35, id(MAT.METAL, 1)); }
  // roof: water tank silhouette and billboard scaffold
  P(330, 128, 22, 30, MAT.METAL, 1); P(330, 128, 22, 2, MAT.METAL, 2); for (let i = 0; i < 22; i += 5) P(330 + i, 130, 1, 28, MAT.METAL, 0);
  for (let j = 0; j < 8; j++) P(331 + j, 120 + j, 20 - j * 2, 1, MAT.METAL, 1);
  for (const lx of [262, 300, 338]) { P(lx, 140, 2, top - 140, MAT.METAL, 1); ids.line(lx, 150, lx + 18, 140, id(MAT.METAL, 1)); }
  // blade sign brackets on the wall
  P(x + 2, 192, 26, 2, MAT.METAL, 2); P(x + 2, 320, 26, 2, MAT.METAL, 2);
  // shop fascia, awning, window
  P(x + 4, 352, w - 8, 26, MAT.DEEP, 2); P(x + 4, 352, w - 8, 1, MAT.METAL, 3); P(x + 4, 377, w - 8, 1, MAT.METAL, 0);
  for (let i = 0; i < w - 8; i++) { const stripe = ((i >> 3) & 1) ? MAT.DECO : MAT.HOTEL; P(x + 4 + i, 380, 1, 7, stripe, 1); }
  for (let i = 0; i < w - 8; i += 2) ids.set(x + 4 + i, 387, id(MAT.METAL, 1));
  P(x + 10, 392, 62, STREET - 394, MAT.GLASS, 1); P(x + 8, 390, 66, 2, MAT.METAL, 2); P(x + 8, STREET - 4, 66, 4, MAT.HOTEL, 3);
  windows.push({ layer: 'main', x: x + 10, y: 392, w: 62, h: STREET - 396, th: 0.36, tint: 0.9, seed: 3, shop: true });
  P(x + 78, 394, 20, STREET - 394, MAT.METAL, 1); P(x + 80, 396, 16, STREET - 396, MAT.GLASS, 1);
  windows.push({ layer: 'main', x: x + 80, y: 396, w: 16, h: STREET - 396, th: 0.36, tint: 0.7, seed: 5, door: true });
}

// ---------- CINEMA (centre) ----------
const CIN = { x: 132, w: 120, top: 150 };
function paintCinema(ids, P, R, windows) {
  const { x, w, top } = CIN, cx = x + w / 2;
  // stepped deco tower
  P(cx - 22, 96, 44, top - 96, MAT.STONE, 1);
  P(cx - 16, 80, 32, 16, MAT.STONE, 1); P(cx - 10, 66, 20, 14, MAT.STONE, 1); P(cx - 4, 56, 8, 10, MAT.STONE, 2);
  P(cx - 23, 96, 46, 2, MAT.STONE, 3); P(cx - 17, 80, 34, 2, MAT.STONE, 3); P(cx - 11, 66, 22, 2, MAT.STONE, 3);
  P(cx - 1, 26, 2, 30, MAT.METAL, 2);
  for (let fx = cx - 18; fx <= cx + 16; fx += 6) { P(fx, 100, 2, top - 100, MAT.STONE, 2); P(fx + 2, 100, 1, top - 100, MAT.STONE, 0); }
  for (let fx = cx - 12; fx <= cx + 10; fx += 6) { P(fx, 84, 2, 12, MAT.STONE, 2); }
  // sunburst plaque on the tower
  ids.ellipse(cx, 122, 10, 10, id(MAT.DECO, 0));
  for (let a = 0; a < 12; a++) { const an = Math.PI + a * Math.PI / 11; ids.line(cx, 122, cx + Math.cos(an) * 10, 122 + Math.sin(an) * 10, id(MAT.DECO, 2)); }
  P(cx - 10, 122, 21, 10, MAT.STONE, 1);
  // main block
  P(x, top, w, STREET - top, MAT.STONE, 1);
  P(x - 3, top, w + 6, 4, MAT.STONE, 3); P(x - 3, top + 4, w + 6, 1, MAT.STONE, 0);
  for (let i = 0; i < w + 6; i += 4) P(x - 3 + i, top + 5, 2, 2, MAT.STONE, 2);
  // side piers
  for (const px of [x, x + w - 8]) { P(px, top + 7, 8, STREET - top - 7, MAT.STONE, 2); P(px, top + 7, 1, STREET - top - 7, MAT.STONE, 3); P(px + 7, top + 7, 1, STREET - top - 7, MAT.STONE, 0); }
  // crown sign housing (letters drawn live)
  P(x + 4, 160, w - 8, 48, MAT.METAL, 0);
  P(x + 4, 160, w - 8, 1, MAT.METAL, 2); P(x + 4, 207, w - 8, 1, MAT.METAL, 0);
  for (const bx of [x + 12, x + w - 14]) P(bx, 156, 2, 4, MAT.METAL, 2);
  // deco zig-zag band
  for (let i = 0; i < w - 16; i++) { const zz = Math.abs(((i % 8) - 4)); ids.set(x + 8 + i, 213 + (zz >> 1), id(MAT.DECO, 1)); }
  P(x + 8, 210, w - 16, 1, MAT.STONE, 3); P(x + 8, 218, w - 16, 1, MAT.STONE, 0);
  // three tall arched windows
  for (let k = 0; k < 3; k++) {
    const wx = x + 14 + k * 34;
    ids.arch(wx - 2, 224, 26, 106, id(MAT.STONE, 3));
    ids.arch(wx, 226, 22, 104, id(MAT.GLASS, 1));
    for (let ty = 250; ty < 330; ty += 14) P(wx, ty, 22, 1, MAT.METAL, 1);
    P(wx + 7, 236, 1, 94, MAT.METAL, 1); P(wx + 14, 236, 1, 94, MAT.METAL, 1);
    P(wx - 2, 330, 26, 2, MAT.STONE, 3);
    windows.push({ layer: 'main', arch: true, x: wx, y: 226, w: 22, h: 104, th: 0, tint: 0.4, seed: k, cinema: k });
  }
  // canopy support rods
  ids.line(x + 10, 300, x - 8, 334, id(MAT.METAL, 2)); ids.line(x + w - 10, 300, x + w + 8, 334, id(MAT.METAL, 2));
  // canopy box (readerboard face drawn live)
  P(x - 14, 334, w + 28, 44, MAT.METAL, 0);
  P(x - 14, 334, w + 28, 3, MAT.METAL, 2); P(x - 14, 375, w + 28, 3, MAT.METAL, 2);
  P(x - 16, 378, w + 32, 4, MAT.METAL, 1); P(x - 16, 381, w + 32, 1, MAT.METAL, 0);
  // entrance: doors, poster light boxes, steps
  P(x + 8, 386, w - 16, STREET - 386, MAT.DEEP, 1);
  for (let k = 0; k < 4; k++) {
    const dx = x + 32 + k * 15;
    P(dx, 392, 13, STREET - 392, MAT.METAL, 1); P(dx + 2, 394, 9, STREET - 398, MAT.GLASS, 1); P(dx + 6, 410, 1, 6, MAT.DECO, 1);
    windows.push({ layer: 'main', x: dx + 2, y: 394, w: 9, h: STREET - 398, th: 0, tint: 0.85, seed: k, door: true, cinemaDoor: true });
  }
  for (const px of [x + 12, x + w - 28]) {
    P(px - 1, 390, 18, 40, MAT.DECO, 0); P(px, 391, 16, 38, MAT.CREAM, 0);
    windows.push({ layer: 'main', x: px, y: 391, w: 16, h: 38, th: 0, tint: 0.95, seed: px, poster: true });
  }
  P(x + 4, STREET - 4, w - 8, 2, MAT.STONE, 2); P(x + 2, STREET - 2, w - 4, 2, MAT.STONE, 3);
}

// ---------- SKY ----------
function paintSky(R) {
  const px = new Px(W, H);
  // band colours from zenith to horizon glow; dithered transitions
  const bands = ['#14132a', '#1b1a35', '#24243E', '#2c2a48', '#353452', '#423d5e', '#514767', '#5e5070', '#77718F'];
  const top = 0, bot = 470;
  for (let y = 0; y < H; y++) {
    const t = clamp((y - top) / (bot - top), 0, 1) * (bands.length - 1);
    const i = Math.floor(t), f = t - i;
    const a = rgba32(bands[i]), b = rgba32(bands[Math.min(bands.length - 1, i + 1)]);
    for (let x = 0; x < W; x++) px.data[y * W + x] = f > bayer(x, y) ? b : a;
  }
  // long thin cloud bars, lit from below by the city
  for (let k = 0; k < 9; k++) {
    const cy = 40 + R() * 260, cx = R() * W, len = 40 + R() * 120;
    for (let j = 0; j < 3; j++) px.drect(cx - len / 2 + j * 6, cy + j, len - j * 12, 1, rgba32(j === 2 ? '#6a5a78' : '#3e3858'), 0.85 - j * 0.2);
  }
  // stars, sparse, only high up
  for (let k = 0; k < 70; k++) { const y = R() * 200; px.set(R() * W, y, rgba32(R() < 0.2 ? '#F6C66A' : '#9a94b4')); }
  // moon, low contrast
  px.ellipse(310, 46, 9, 9, rgba32('#cfc3c8'));
  px.ellipse(314, 43, 8, 8, rgba32('#1b1a35'));
  return px.toCanvas();
}

// ---------- FAR skyline (atmospheric, lighter violet) ----------
function paintFar(R, windows) {
  const px = new Px(W, H);
  const c0 = rgba32('#3c3658'), c1 = rgba32('#453e62'), c2 = rgba32('#4d4569');
  let x = -10;
  while (x < W + 10) {
    const w = 14 + Math.floor(R() * 26), top = 170 + Math.floor(R() * 150);
    px.rect(x, top, w, STREET - top, c0);
    px.rect(x, top, w, 1, c2);
    if (R() < 0.3) { px.rect(x + (w >> 1) - 1, top - 18, 2, 18, c0); }
    if (R() < 0.25) { for (let j = 0; j < 10; j++) px.rect(x + j, top - 10 + j, w - j * 2, 1, c1); }
    for (let yy = top + 6; yy < STREET - 10; yy += 7) for (let xx = x + 3; xx < x + w - 3; xx += 5)
      if (R() < 0.5) windows.push({ layer: 'far', x: xx, y: yy, w: 2, h: 3, th: R(), tint: R(), seed: R() * 100 });
    x += w + Math.floor(R() * 4);
  }
  // a far clock tower, centred a little left
  px.rect(76, 120, 18, 200, c1); px.rect(80, 100, 10, 20, c1); px.rect(84, 80, 2, 20, c1);
  px.ellipse(85, 132, 5, 5, rgba32('#5a5070'));
  windows.push({ layer: 'far', x: 81, y: 128, w: 9, h: 9, th: 0.15, tint: 0.2, seed: 11, clock: true });
  // gasometer frame on the right
  for (let i = 0; i < 5; i++) px.rect(300 + i * 12, 230, 1, 90, c2);
  px.rect(298, 230, 50, 1, c2); px.rect(298, 270, 50, 1, c2);
  return px.toCanvas();
}

// ---------- MID: closer, darker; the elevated railway viaduct ----------
function paintMid(R, windows) {
  const px = new Px(W, H);
  const c0 = rgba32('#24233f'), c1 = rgba32('#2b2948'), c2 = rgba32('#3a3656');
  const blocks = [[-6, 150, 40], [36, 196, 30], [118, 120, 34], [160, 170, 40], [214, 104, 44], [270, 150, 34], [312, 90, 40], [350, 176, 40]];
  for (const [bx, top, w] of blocks) {
    px.rect(bx, top, w, STREET - top, c0); px.rect(bx, top, w, 2, c2);
    for (let yy = top + 8; yy < STREET - 8; yy += 11) for (let xx = bx + 4; xx < bx + w - 4; xx += 7)
      if (R() < 0.55) { px.rect(xx, yy, 3, 5, c1); windows.push({ layer: 'mid', x: xx, y: yy, w: 3, h: 5, th: R(), tint: R(), seed: R() * 100 }); }
  }
  // a spire and a radio mast
  px.rect(232, 60, 6, 44, c0); px.rect(234, 36, 2, 24, c0);
  px.rect(330, 50, 2, 40, c2);
  // the elevated railway, crossing behind everything at mid height
  const vy = 300;
  px.rect(0, vy, W, 5, c2); px.rect(0, vy + 5, W, 2, c0);
  for (let x = 0; x < W; x += 34) { px.rect(x, vy + 7, 5, STREET - vy - 7, c0); px.rect(x + 1, vy + 7, 1, STREET - vy - 7, c1); }
  for (let x = 0; x < W; x += 8) { px.line(x, vy + 7, x + 4, vy + 14, c1); px.line(x + 4, vy + 14, x + 8, vy + 7, c1); }
  return px.toCanvas();
}

// ---------- FOREGROUND: lamp posts, kiosk, wires, bollards ----------
const LAMPS = [
  { x: 14, y: 364, th: 0.25 }, { x: 128, y: 364, th: 0.12 }, { x: 258, y: 364, th: 0.42 }, { x: 368, y: 364, th: 0.75 },
];
function paintFg(R) {
  const px = new Px(W, H);
  const k = rgba32('#0b0a18'), k2 = rgba32('#171628'), k3 = rgba32('#23213a');
  for (const L of LAMPS) {
    px.rect(L.x - 1, L.y + 4, 3, STREET + 6 - L.y - 4, k); px.rect(L.x - 3, STREET + 3, 7, 4, k);
    px.rect(L.x - 4, L.y - 2, 9, 3, k); px.rect(L.x - 3, L.y + 1, 7, 3, k2); px.rect(L.x, L.y - 5, 1, 3, k);
    px.rect(L.x - 2, L.y + 20, 5, 1, k3);
  }
  // kiosk silhouette by the station
  px.rect(80, 416, 28, STREET + 6 - 416, k); px.rect(76, 412, 36, 4, k); px.rect(82, 420, 24, 10, k2);
  // bollards
  for (const bx of [150, 172, 208, 230]) { px.rect(bx, STREET - 2, 4, 10, k); px.rect(bx, STREET - 3, 4, 1, k3); }
  // overhead tram wires, sagging catenaries high across the street
  for (const [y0, sag] of [[40, 16], [52, 12]]) {
    for (let x = 0; x < W; x++) { const t = x / W; const y = Math.round(y0 + sag * 4 * t * (1 - t) + Math.sin(x * 0.02) * 1.2); px.set(x, y, k2); }
  }
  for (const hx of [70, 200, 320]) px.rect(hx, 46, 1, 18, k2);
  return px.toCanvas();
}

// Resolve the id buffer through a light field into the composite main layer.
function resolveMain(ids, field, out) {
  const N = W * H, d = ids.data;
  const pal = {};
  for (const m in MATPAL) for (let t = 0; t < 4; t++) {
    const dk = MATPAL[m][0][t], lt = MATPAL[m][1][t];
    pal[m * 4 + t] = [rgba32(dk), rgba32(mix(dk, lt, 0.5)), rgba32(lt)];
  }
  for (let i = 0; i < N; i++) {
    const v = d[i]; if (!v) { out[i] = 0; continue; }
    const p = pal[v]; if (!p) { out[i] = 0; continue; }
    const x = i % W, y = (i / W) | 0;
    const L = field[i] * 2.2 + (bayer(x, y) - 0.5) * 0.8;
    out[i] = L < 0.5 ? p[0] : L < 1.5 ? p[1] : p[2];
  }
}

// ---- 03_signs.js ----
// ---------- SIGNS: physical typography ----------
// A letter is a mask; a sign style turns the mask into an object: a bulb-lit
// marquee can with depth, a readerboard letter, a lamp-matrix character, a
// neon tube, a carved and gilded inscription, a painted billboard letter.
const PAD = 4;

function maskAt(m, w, h, x, y) { return x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1; }
// dilate into the padded frame
function padded(g) {
  const W2 = g.w + PAD * 2, H2 = g.h + PAD * 2, out = new Uint8Array(W2 * H2);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.m[y * g.w + x]) out[(y + PAD) * W2 + x + PAD] = 1;
  return { w: W2, h: H2, m: out };
}
function dilate(M, r) {
  const out = new Uint8Array(M.w * M.h);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    if (!M.m[y * M.w + x]) continue;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (i * i + j * j > r * r + r) continue;
      const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < M.w && yy < M.h) out[yy * M.w + xx] = 1;
    }
  }
  return { w: M.w, h: M.h, m: out };
}
function erode(M) {
  const out = new Uint8Array(M.w * M.h);
  for (let y = 1; y < M.h - 1; y++) for (let x = 1; x < M.w - 1; x++) {
    const k = y * M.w + x;
    if (M.m[k] && M.m[k - 1] && M.m[k + 1] && M.m[k - M.w] && M.m[k + M.w]) out[k] = 1;
  }
  return { w: M.w, h: M.h, m: out };
}
const on = (M, x, y) => x >= 0 && y >= 0 && x < M.w && y < M.h && M.m[y * M.w + x] === 1;

function spriteFrom(M, paint) {
  const c = makeCanvas(M.w, M.h), g = c.getContext('2d');
  const px = new Px(M.w, M.h);
  paint(px);
  px.toCanvas(c);
  return c;
}

// Palettes per style: dead (unpowered), lit
const STYLE = {
  crown: { can: ['#1d1b33', '#3a1f28'], canHi: ['#3c3756', '#b95739'], canLo: ['#0e0d1e', '#140c16'], face: ['#352f4c', '#e98a43'], faceHi: ['#453e5e', '#f6c66a'], bulb: ['#4b4262', '#fff4d8'], bulbDim: ['#3e3756', '#f6c66a'] },
  blade: { can: ['#18202e', '#2a1a26'], canHi: ['#344658', '#526e79'], canLo: ['#0d0f1c', '#120b16'], face: ['#2c3446', '#f6c66a'], faceHi: ['#3a4456', '#fbe3b0'], bulb: ['#43506a', '#fff4d8'], bulbDim: ['#36425a', '#e98a43'] },
};

// Build every sprite a glyph needs for a given style.
function buildLetterSprites(gl, style) {
  const M = padded(gl);
  const S = {};
  if (style === 'crown' || style === 'blade') {
    const P = STYLE[style];
    const can = dilate(M, 1), inner = erode(M);
    const mk = (lit, chase) => spriteFrom(M, px => {
      const L = lit ? 1 : 0;
      // depth: the can extruded down-right
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(can, x - 1, y - 2) && !on(can, x, y)) px.set(x, y, rgba32('#0b0a18'));
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(can, x, y)) {
        let c = P.can[L];
        if (!on(can, x - 1, y) || !on(can, x, y - 1)) c = P.canHi[L];
        else if (!on(can, x + 1, y) || !on(can, x, y + 1)) c = P.canLo[L];
        px.set(x, y, rgba32(c));
      }
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) {
        let c = P.face[L];
        // upper third of each stroke catches more light
        let up = 0; for (let k = 1; k <= 3; k++) if (on(M, x, y - k)) up++;
        if (up < 2) c = P.faceHi[L];
        px.set(x, y, rgba32(c));
        if (on(inner, x, y) && (x % 3 === 1) && (y % 3 === 1)) {
          const phase = ((x + y) / 3 | 0) % 3;
          const bright = !lit ? false : chase < 0 ? true : phase !== chase;
          px.set(x, y, rgba32(bright ? P.bulb[L] : P.bulbDim[L]));
        }
      }
    });
    S.dead = mk(false, -1); S.lit = mk(true, -1); S.chase = [mk(true, 0), mk(true, 1), mk(true, 2)];
  } else if (style === 'reader') {
    // black changeable letters on a backlit panel; a soft shadow below each
    const mk = (lit) => spriteFrom(M, px => {
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y - 1) && !on(M, x, y)) px.set(x, y, rgba32(lit ? '#c99a62' : '#2e2b44'));
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) px.set(x, y, rgba32(lit ? '#1f1d33' : '#1a1930'));
    });
    S.dead = mk(false); S.lit = mk(true); S.chase = [S.lit, S.lit, S.lit];
  } else if (style === 'board') {
    const mk = (lit) => spriteFrom(M, px => {
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) {
        const lamp = ((x + y) & 1) === 0;
        px.set(x, y, rgba32(lit ? (lamp ? '#f6c66a' : '#b95739') : (lamp ? '#3e3346' : '#2a2436')));
      }
    });
    S.dead = mk(false); S.lit = mk(true); S.chase = [S.lit, S.lit, S.lit];
  } else if (style === 'neon') {
    const inner = erode(M), g1 = dilate(M, 1), g2 = dilate(M, 3);
    const mk = (lit) => spriteFrom(M, px => {
      if (lit) {
        for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
          if (on(g2, x, y) && !on(g1, x, y) && bayer(x, y) < 0.22) px.set(x, y, rgba32('#7a3a35'));
          if (on(g1, x, y) && !on(M, x, y) && bayer(x, y) < 0.55) px.set(x, y, rgba32('#b95739'));
        }
      }
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) {
        const core = on(inner, x, y);
        px.set(x, y, rgba32(lit ? (core ? '#fff4d8' : '#f6c66a') : (core ? '#4a4460' : '#3a3450')));
      }
    });
    S.dead = mk(false); S.lit = mk(true); S.chase = [S.lit, S.lit, S.lit];
  } else if (style === 'carve') {
    const mk = (lit) => spriteFrom(M, px => {
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) {
        let c;
        if (!lit) c = !on(M, x, y - 1) ? '#0f0e21' : !on(M, x, y + 1) ? '#3a3654' : '#1a1830';
        else c = !on(M, x, y - 1) ? '#b95739' : !on(M, x - 1, y) ? '#e98a43' : '#f6c66a';
        px.set(x, y, rgba32(c));
      }
    });
    S.dead = mk(false); S.lit = mk(true); S.chase = [S.lit, S.lit, S.lit];
  } else if (style === 'paint') {
    const mk = (lit) => spriteFrom(M, px => {
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x - 1, y - 1) && !on(M, x, y)) px.set(x, y, rgba32(lit ? '#e98a43' : '#2e2b44'));
      for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(M, x, y)) px.set(x, y, rgba32(lit ? '#24243e' : '#1c1b31'));
    });
    S.dead = mk(false); S.lit = mk(true); S.chase = [S.lit, S.lit, S.lit];
  }
  // selection glow: a dithered warm halo around the letter
  const halo = dilate(M, 3);
  S.glow = spriteFrom(M, px => {
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (on(halo, x, y) && !on(M, x, y)) {
      const near = on(dilate(M, 1), x, y);
      if (bayer(x, y) < (near ? 0.6 : 0.3)) px.set(x, y, rgba32(near ? '#f6c66a' : '#e98a43'));
    }
  });
  return S;
}

// ---------- sign definitions ----------
// Each sign: a style, a frame drawn live, a light it casts, and a camera focus.
const SIGNS = {
  crown:  { style: 'crown',  name: 'the marquee',        frame: { x: 136, y: 160, w: 112, h: 48 }, light: { x: 192, y: 184, r: 150 }, focus: { x: 192, y: 236 } },
  reader: { style: 'reader', name: 'the readerboard',    frame: { x: 120, y: 338, w: 144, h: 36 }, light: { x: 192, y: 372, r: 130 }, focus: { x: 192, y: 330 } },
  blade:  { style: 'blade',  name: 'the hotel sign',     frame: { x: 258, y: 196, w: 25, h: 124 }, light: { x: 270, y: 258, r: 90 },  focus: { x: 250, y: 262 } },
  board:  { style: 'board',  name: 'the departures',     frame: { x: 28, y: 270, w: 100, h: 60 },  light: { x: 78, y: 300, r: 90 },   focus: { x: 92, y: 300 } },
  carve:  { style: 'carve',  name: 'the inscription',    frame: { x: 30, y: 332, w: 96, h: 22 },   light: { x: 78, y: 343, r: 80 },   focus: { x: 92, y: 330 } },
  neon:   { style: 'neon',   name: 'the record shop',    frame: { x: 256, y: 352, w: 102, h: 26 }, light: { x: 307, y: 368, r: 90 },  focus: { x: 286, y: 340 } },
  bill:   { style: 'paint',  name: 'the billboard',      frame: { x: 256, y: 72, w: 98, h: 68 },   light: { x: 305, y: 106, r: 110 }, focus: { x: 280, y: 200 } },
};

// Draw a sign's housing and its words. `S` is runtime sign state.
function drawSign(g, S, ox, oy, t, sel) {
  const f = S.def.frame, X = f.x + ox, Y = f.y + oy, pw = S.power;
  const style = S.def.style;
  const fill = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (style === 'crown') {
    // bulb border, chasing once restored
    const step = Math.floor(t * 6);
    for (let x = 2; x < f.w - 2; x += 4) for (const yy of [2, f.h - 3]) {
      const litB = S.restored ? ((x / 4 + step) % 3 !== 0) : (S.flicker > 0.5 && ((x * 13 + step) % 7 === 0));
      fill(X + x, Y + yy, 1, 1, litB ? '#fff4d8' : pw > 0.3 ? '#7a4a3a' : '#3a3350');
    }
    for (let y = 6; y < f.h - 4; y += 4) for (const xx of [2, f.w - 3]) {
      const litB = S.restored ? ((y / 4 + step) % 3 !== 0) : false;
      fill(X + xx, Y + y, 1, 1, litB ? '#fff4d8' : '#3a3350');
    }
    // the rail the letters ride on
    fill(X + 6, Y + f.h - 8, f.w - 12, 1, pw > 0.5 ? '#6a3a2e' : '#2a2842');
  } else if (style === 'reader') {
    const L = clamp(pw, 0, 1);
    const panel = L > 0.5 ? '#f3d9a4' : L > 0.05 ? '#8a7a7a' : '#3a3654';
    fill(X, Y, f.w, f.h, panel);
    // dither the panel's light falloff toward the edges
    g.fillStyle = L > 0.5 ? '#e0b880' : '#2e2b48';
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const e = Math.min(x, f.w - 1 - x, y * 3, (f.h - 1 - y) * 3) / 14;
      if (e < 1 && bayer(x, y) > e) g.fillRect(X + x, Y + y, 1, 1);
    }
    // letter tracks
    g.fillStyle = L > 0.5 ? '#d2ad74' : '#34314e';
    for (const yy of [11, 33]) g.fillRect(X + 3, Y + yy, f.w - 6, 1);
    g.fillStyle = L > 0.5 ? '#3a2a30' : '#24223a';
    microTextG(g, S.caption || 'NOW SHOWING', X + Math.round(f.w / 2 - microWidth(S.caption || 'NOW SHOWING') / 2), Y + 4);
    // bulbs along the canopy top and soffit
    const step = Math.floor(t * 5);
    for (let x = -14; x < f.w + 14; x += 4) {
      const a = S.restored ? ((x / 4 + step) & 1) : (S.flicker > 0.6 && x % 12 === 0);
      fill(X + x, Y - 3, 1, 1, a ? '#fff4d8' : '#3a3350');
      fill(X + x + 2, Y + f.h + 5, 1, 1, S.restored ? '#f6c66a' : '#3a3350');
    }
  } else if (style === 'blade') {
    fill(X, Y, f.w, f.h, '#141426');
    fill(X, Y, f.w, 1, pw > 0.5 ? '#526e79' : '#2a3446'); fill(X, Y + f.h - 1, f.w, 1, '#0b0a18');
    fill(X, Y, 1, f.h, pw > 0.5 ? '#526e79' : '#2a3446'); fill(X + f.w - 1, Y, 1, f.h, '#0b0a18');
    // tube border, teal, flickering until restored
    const tube = S.restored ? '#8fb4b8' : (S.flicker > 0.7 ? '#526e79' : '#2a3446');
    g.fillStyle = tube;
    for (let y = 3; y < f.h - 3; y++) { if ((y & 1) || S.restored) { g.fillRect(X + 2, Y + y, 1, 1); g.fillRect(X + f.w - 3, Y + y, 1, 1); } }
    g.fillRect(X + 2, Y + 2, f.w - 4, 1); g.fillRect(X + 2, Y + f.h - 3, f.w - 4, 1);
    // hanging chains
    fill(X + 3, Y - 4, 1, 4, '#3a3756'); fill(X + f.w - 4, Y - 4, 1, 4, '#3a3756');
  } else if (style === 'board') {
    fill(X, Y, f.w, f.h, '#0e0d1d');
    fill(X - 1, Y - 1, f.w + 2, 1, '#3a3756'); fill(X - 1, Y + f.h, f.w + 2, 1, '#0b0a18');
    fill(X - 1, Y, 1, f.h, '#3a3756'); fill(X + f.w, Y, 1, f.h, '#24233b');
    fill(X + 2, Y + 10, f.w - 4, 1, '#24233b');
    g.fillStyle = pw > 0.5 ? '#e98a43' : '#5a4a50';
    microTextG(g, 'DEPARTURES', X + 4, Y + 3);
    // clock: real minutes of the evening, frozen until restored
    const hh = 21, mm = S.restored ? (34 + Math.floor(t / 60)) % 60 : 17;
    microTextG(g, hh + ':' + String(mm).padStart(2, '0'), X + f.w - 23, Y + 3);
    // per-row times and platforms
    const rows = S.rows || [];
    for (let r = 0; r < rows.length; r++) {
      const ry = Y + 14 + r * 15;
      fill(X + 2, ry + 12, f.w - 4, 1, '#1a1930');
      g.fillStyle = pw > 0.5 || S.rowLit[r] ? '#f6c66a' : '#4a3a44';
      microTextG(g, rows[r].time, X + f.w - 31, ry + 3);
      microTextG(g, rows[r].plat, X + f.w - 7, ry + 3);
    }
  } else if (style === 'carve') {
    // inscription band is painted into the facade; nothing extra
  } else if (style === 'neon') {
    // brackets and the transformer box
    fill(X + 4, Y + 2, 1, f.h - 4, '#24233b'); fill(X + f.w - 5, Y + 2, 1, f.h - 4, '#24233b');
    fill(X + f.w - 14, Y + f.h - 6, 8, 4, '#1a1930');
  } else if (style === 'paint') {
    // billboard: poster, frame, gooseneck lamps
    const L = clamp(pw, 0, 1);
    fill(X - 2, Y - 2, f.w + 4, f.h + 4, '#1b1a2e');
    fill(X, Y, f.w, f.h, L > 0.5 ? '#f0d6a0' : '#403b58');
    // painted bands
    fill(X, Y + f.h - 10, f.w, 10, L > 0.5 ? '#b95739' : '#2e2a46');
    fill(X, Y + f.h - 11, f.w, 1, L > 0.5 ? '#e98a43' : '#36324e');
    g.fillStyle = L > 0.5 ? '#f0d6a0' : '#4a4562';
    microTextG(g, 'THE ODEUM · NIGHTLY', X + Math.round(f.w / 2 - microWidth('THE ODEUM · NIGHTLY') / 2), Y + f.h - 8);
    // lamp light pools on the paper: dithered cones from the top
    if (L > 0.05) {
      g.fillStyle = L > 0.5 ? '#fbe8c0' : '#4a4562';
      for (let k = 0; k < 3; k++) {
        const lx = X + 16 + k * 33;
        for (let y = 0; y < 30; y++) for (let x = -14; x <= 14; x++) {
          const dd = Math.sqrt(x * x + y * y * 0.8) / 30; if (dd < 1 && bayer(lx + x, Y + y) > dd + 0.35) g.fillRect(lx + x, Y + y, 1, 1);
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const lx = X + 16 + k * 33;
      fill(lx, Y - 8, 1, 6, '#24233b'); fill(lx - 2, Y - 9, 5, 2, '#24233b');
      fill(lx - 1, Y - 7, 3, 1, L > 0.3 ? '#fff4d8' : '#3a3350');
    }
  }
  // the words
  for (let wi = 0; wi < S.words.length; wi++) {
    const w = S.words[wi];
    const P = w.pos;
    // selection: dithered column in the gap and warm glow on its neighbours
    if (sel && sel.word === w) {
      const i = sel.pair;
      for (const k of [i, i + 1]) g.drawImage(w.spr[k].glow, P[k].x - PAD + ox, P[k].y - PAD + oy);
    }
    for (let i = 0; i < w.glyphs.length; i++) {
      const p = w.pos[i], spr = w.spr[i];
      const lv = w.lit[i];
      let img;
      if (lv >= 0.999) img = (S.restored && spr.chase) ? spr.chase[Math.floor(t * 4 + i) % 3] : spr.lit;
      else if (lv <= 0.001) img = spr.dead;
      else img = (Math.sin(t * 37 + w.flick[i] * 9) * 0.5 + 0.5 + (Math.sin(t * 3.1 + w.flick[i]) * 0.3)) < lv ? spr.lit : spr.dead;
      const jy = w.jolt ? Math.round(w.jolt[i] || 0) : 0;
      if (w.vertical) g.drawImage(img, p.x - PAD + ox + jy, p.y - PAD + oy);
      else g.drawImage(img, p.x - PAD + ox, p.y - PAD + oy + jy);
    }
    if (sel && sel.word === w) {
      const i = sel.pair, a = P[i], b = P[i + 1];
      g.fillStyle = '#f6c66a';
      if (!w.vertical) {
        const gx0 = a.x + a.w, gx1 = b.x, top = w.base - w.H - 3, bot = w.base + 2;
        const mx = Math.round((gx0 + gx1) / 2);
        // carets above and below the gap
        g.fillRect(mx + ox, top - 3 + oy, 1, 1); g.fillRect(mx - 1 + ox, top - 4 + oy, 3, 1);
        g.fillRect(mx + ox, bot + 2 + oy, 1, 1); g.fillRect(mx - 1 + ox, bot + 3 + oy, 3, 1);
        // dotted measuring line through the gap
        for (let y = top; y <= bot; y += 2) if (gx1 - gx0 > 0) g.fillRect(mx + ox, y + oy, 1, 1);
      } else {
        const gy0 = a.y + a.h, gy1 = b.y, my = Math.round((gy0 + gy1) / 2), lx = w.cx - 10, rx = w.cx + 10;
        g.fillRect(lx - 1 + ox, my + oy, 1, 1); g.fillRect(lx - 2 + ox, my - 1 + oy, 1, 3);
        g.fillRect(rx + 1 + ox, my + oy, 1, 1); g.fillRect(rx + 2 + ox, my - 1 + oy, 1, 3);
        for (let x = lx; x <= rx; x += 2) if (gy1 - gy0 > 0) g.fillRect(x + ox, my + oy, 1, 1);
      }
    }
    // a sweep of light travelling across the letters (check / restore)
    if (w.sweep != null && w.sweep >= 0 && w.sweep <= 1) {
      const bb = w.bounds();
      g.fillStyle = '#fff4d8';
      if (!w.vertical) {
        const sx = Math.round(bb.x - 6 + (bb.w + 12) * w.sweep);
        for (let y = bb.y - 2; y < bb.y + bb.h + 2; y++) for (let k = 0; k < 3; k++) if (bayer(sx + k, y) < 0.5 - k * 0.15) g.fillRect(sx + k + ox, y + oy, 1, 1);
      } else {
        const sy = Math.round(bb.y - 6 + (bb.h + 12) * w.sweep);
        for (let x = bb.x - 2; x < bb.x + bb.w + 2; x++) for (let k = 0; k < 3; k++) if (bayer(x, sy + k) < 0.5 - k * 0.15) g.fillRect(x + ox, sy + k + oy, 1, 1);
      }
    }
  }
}

// ---- 04_rounds.js ----
// ---------- CHAPTER I: THE OLD CINEMA DISTRICT — ten curated challenges ----------
// errors: { pairIndex: pixels } (+ too loose, − too tight) applied to the
// optical reference. curate: per-pair corrections to the model where the eye
// disagrees with the arithmetic. Pair i sits between letters i and i+1.
const ROUNDS = [
  { // 1: one obvious error
    cue: 'Something feels wrong.',
    signs: [{ id: 'crown', words: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198, errors: { 4: 9 } }] }],
  },
  { // 2: subtler
    cue: 'The readerboard has drifted too.',
    signs: [{ id: 'reader', caption: 'NOW SHOWING', words: [{ text: 'PALACE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 2: 4 } }] }],
  },
  { // 3: two pairs in one word
    cue: 'Two gaps are off in this one.',
    signs: [{ id: 'reader', caption: 'TONIGHT', words: [{ text: 'VOYAGE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 0: 4, 3: -3 } }] }],
  },
  { // 4: a different face, lower case
    cue: 'Neon has its own rhythm.',
    signs: [{ id: 'neon', words: [{ text: 'Records', font: 'italic', H: 16, cx: 307, base: 372, errors: { 3: 4 } }] }],
  },
  { // 5: vertical
    cue: 'Read it top to bottom. Drag up and down.',
    signs: [{ id: 'blade', words: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true, errors: { 1: 6 } }] }],
  },
  { // 6: several pairs, different corrections
    cue: 'Some gaps want opening, some closing.',
    signs: [{ id: 'reader', caption: 'LATE SHOW', words: [{ text: 'AVALON', font: 'serif', H: 14, cx: 192, base: 367, errors: { 0: 5, 3: 3, 4: -2 } }] }],
  },
  { // 7: departure board — find the broken destination
    cue: 'One destination is wrong. Find it.',
    signs: [{
      id: 'board', rows: [{ time: '21:40', plat: '2' }, { time: '21:52', plat: '4' }, { time: '22:05', plat: '1' }],
      words: [
        { text: 'LANTERN', font: 'grotesk', H: 9, left: 32, base: 293 },
        { text: 'WAVERLY', font: 'grotesk', H: 9, left: 32, base: 308, errors: { 0: 3, 5: -2 } },
        { text: 'ASHFORD', font: 'grotesk', H: 9, left: 32, base: 323 },
      ],
    }],
  },
  { // 8: subtle optical differences
    cue: 'Subtle now. Look at the white, not the letters.',
    speed: true,
    signs: [{ id: 'carve', words: [{ text: 'CENTRAL', font: 'serif', H: 12, cx: 78, base: 349, errors: { 0: -2, 4: 2, 5: 2 } }] }],
  },
  { // 9: a larger composition
    cue: 'Two lines. Every pair counts.',
    speed: true,
    signs: [{ id: 'bill', words: [
      { text: 'STAY', font: 'serif', H: 18, cx: 305, base: 98, errors: { 0: 3, 2: -3 } },
      { text: 'AWAKE', font: 'serif', H: 18, cx: 305, base: 124, errors: { 0: 4, 3: 3 } },
    ] }],
  },
  { // 10: master — the whole facade loses its rhythm at once
    cue: 'The whole facade slipped. Restore all of it.',
    speed: true, master: true,
    signs: [
      { id: 'crown', words: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198, errors: { 1: 4, 3: -3 } }] },
      { id: 'reader', caption: 'FINAL SHOW', words: [{ text: 'FINALE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 2: 4, 4: -2 } }] },
      { id: 'blade', words: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true, errors: { 0: 4, 2: -3 } }] },
    ],
  },
];

// Words restored in earlier rounds stay up on their signs between challenges.
const RESTING = {
  crown: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198 }],
  reader: [{ text: 'PALACE', font: 'serif', H: 14, cx: 192, base: 367 }],
  blade: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true }],
  board: [
    { text: 'LANTERN', font: 'grotesk', H: 9, left: 32, base: 293 },
    { text: 'WAVERLY', font: 'grotesk', H: 9, left: 32, base: 308 },
    { text: 'ASHFORD', font: 'grotesk', H: 9, left: 32, base: 323 },
  ],
  carve: [{ text: 'CENTRAL', font: 'serif', H: 12, cx: 78, base: 349 }],
  neon: [{ text: 'Records', font: 'italic', H: 16, cx: 307, base: 372 }],
  bill: [
    { text: 'STAY', font: 'serif', H: 18, cx: 305, base: 98 },
    { text: 'AWAKE', font: 'serif', H: 18, cx: 305, base: 124 },
  ],
};
// Which round restores each sign for good (for lighting and resting words)
const RESTORED_AT = { crown: 0, reader: 1, neon: 3, blade: 4, board: 6, carve: 7, bill: 8 };

// ---- 05_audio.js ----
// ---------- SOUND: a restrained city ----------
// Wind, a distant electrical hum, occasional far traffic; a slow warm pad that
// grows as the city relights. Letters make soft mechanical sounds; correct
// spacing rings a warm tone; restoration powers up the street.
class CityAudio {
  constructor() { this.ac = null; this.muted = false; this.level = 0; this.ready = false; }
  start() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    let ac; try { ac = new AC(); } catch (e) { return; }
    this.ac = ac;
    const master = ac.createGain(); master.gain.value = this.muted ? 0 : 0.9;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    this.master = master;
    // shared space: a soft feedback delay
    const dl = ac.createDelay(1.2); dl.delayTime.value = 0.42; const fb = ac.createGain(); fb.gain.value = 0.32; const dlf = ac.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2200;
    dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(master);
    this.space = dl;
    // noise source
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // wind
    const wind = ac.createBufferSource(); wind.buffer = nb; wind.loop = true;
    const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.7;
    const wg = ac.createGain(); wg.gain.value = 0.05;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(wf.frequency);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.11; const lg2 = ac.createGain(); lg2.gain.value = 0.025; lfo2.connect(lg2); lg2.connect(wg.gain);
    wind.connect(wf); wf.connect(wg); wg.connect(master); wind.start(); lfo.start(); lfo2.start();
    // electrical hum
    const hum = ac.createGain(); hum.gain.value = 0.0;
    for (const [f, a] of [[50, 0.5], [100, 0.35], [150, 0.12]]) { const o = ac.createOscillator(); o.frequency.value = f; const g = ac.createGain(); g.gain.value = a; o.connect(g); g.connect(hum); o.start(); }
    hum.connect(master); this.hum = hum;
    // pad bus
    const pad = ac.createGain(); pad.gain.value = 0.0; const pf = ac.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900;
    pad.connect(pf); pf.connect(master); pf.connect(this.space);
    this.pad = pad; this.padFilter = pf;
    this.ready = true;
    this.nextChord = ac.currentTime + 0.5; this.chordIx = 0; this.nextCar = ac.currentTime + 4; this.nextBell = ac.currentTime + 6;
    this.setLevel(this.level);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ac.currentTime, 0.05); }
  suspend() { if (this.ac && this.ac.state === 'running') this.ac.suspend().catch(() => { }); }
  resume() { if (this.ac && this.ac.state === 'suspended') this.ac.resume().catch(() => { }); }
  setLevel(v) {
    this.level = v; if (!this.ready) return;
    const t = this.ac.currentTime;
    this.hum.gain.setTargetAtTime(0.006 + v * 0.012, t, 1.5);
    this.pad.gain.setTargetAtTime(0.035 + v * 0.06, t, 2.5);
    this.padFilter.frequency.setTargetAtTime(700 + v * 1600, t, 2.5);
  }
  // called every frame; schedules the slow score and the city's small noises
  tick() {
    if (!this.ready || this.ac.state !== 'running') return;
    const ac = this.ac, now = ac.currentTime;
    if (now > this.nextChord - 0.1) {
      // Dm9 – Bbmaj7 – Fmaj7(add9) – C6/9 over D pedal-ish; slow, warm
      const CH = [[50, 57, 62, 65, 69, 76], [46, 53, 58, 62, 65, 69], [41, 48, 57, 60, 64, 67], [48, 55, 59, 62, 64, 69]];
      const notes = CH[this.chordIx % CH.length]; this.chordIx++;
      const t0 = Math.max(now, this.nextChord), dur = 9;
      notes.forEach((n, k) => {
        if (k > 3 + Math.round(this.level * 2)) return;
        const o = ac.createOscillator(); o.type = k < 2 ? 'sine' : 'triangle';
        o.frequency.value = 440 * Math.pow(2, (n - 69) / 12) * (1 + (Math.random() - 0.5) * 0.003);
        const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(k < 2 ? 0.5 : 0.22, t0 + 2.6); g.gain.setTargetAtTime(0, t0 + dur - 2, 1.2);
        o.connect(g); g.connect(this.pad); o.start(t0); o.stop(t0 + dur + 4);
      });
      this.nextChord = t0 + dur - 1;
    }
    if (now > this.nextCar) { this.car(); this.nextCar = now + 7 + Math.random() * 12; }
    if (this.level > 0.25 && now > this.nextBell) { this.glass(); this.nextBell = now + 5 + Math.random() * 9 - this.level * 3; }
  }
  car() {
    const ac = this.ac, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(420, t + 2.2); f.frequency.linearRampToValueAtTime(120, t + 4.5);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 4.6);
    let node = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); const d = Math.random() < 0.5 ? -1 : 1; p.pan.setValueAtTime(-0.8 * d, t); p.pan.linearRampToValueAtTime(0.8 * d, t + 4.5); g.connect(p); node = p; }
    s.connect(f); f.connect(g); node.connect(this.master); s.start(t); s.stop(t + 4.8);
  }
  glass() {
    const ac = this.ac, t = ac.currentTime, sc = [62, 65, 69, 72, 74, 77, 81];
    const n = sc[Math.floor(Math.random() * sc.length)];
    this.tone(440 * Math.pow(2, (n - 69) / 12), 0.018, 2.4, 'sine', t, true);
  }
  tone(freq, vol, dur, type, t, wet) {
    if (!this.ready) return;
    const ac = this.ac; t = t || ac.currentTime;
    const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); if (wet) g.connect(this.space); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(vol, dur, ftype, freq, q, t) {
    if (!this.ready) return;
    const ac = this.ac; t = t || ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  select() { this.noise(0.12, 0.03, 'highpass', 2400, 0.8); this.tone(1320, 0.03, 0.06, 'square'); }
  slide(gap) { this.noise(0.05, 0.035, 'bandpass', 900 + gap * 25, 4); this.tone(180 + gap * 6, 0.012, 0.03, 'triangle'); }
  stop() { this.noise(0.18, 0.08, 'lowpass', 300, 1); this.tone(70, 0.05, 0.1, 'sine'); }
  buzz(d) {
    if (!this.ready) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t);
    const dur = d || 0.25;
    for (let k = 0; k < 6; k++) g.gain.setValueAtTime(Math.random() < 0.6 ? 0.03 : 0, t + k * dur / 6);
    g.gain.setValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  check() { const t = this.ac && this.ac.currentTime; this.tone(660, 0.02, 0.08, 'triangle', t); this.tone(880, 0.02, 0.08, 'triangle', t + 0.09); }
  correct(tier) {
    if (!this.ready) return;
    const t = this.ac.currentTime, base = tier === 'excellent' ? 72 : tier === 'very close' ? 69 : 67;
    [0, 4, 7, 12].forEach((iv, k) => this.tone(440 * Math.pow(2, (base + iv - 69) / 12), 0.05, 1.8, 'sine', t + k * 0.06, true));
    this.buzz(0.2);
  }
  wrong(loose) {
    if (!this.ready) return;
    const t = this.ac.currentTime;
    this.tone(loose ? 196 : 233, 0.04, 0.25, 'triangle', t); this.tone(loose ? 174 : 262, 0.035, 0.3, 'triangle', t + 0.13);
  }
  powerUp() {
    if (!this.ready) return;
    const ac = this.ac, t = ac.currentTime;
    // relays clacking in, then a rising electrical swell and a warm chord
    for (let k = 0; k < 5; k++) this.noise(0.16, 0.05, 'bandpass', 600 + k * 300, 3, t + k * 0.11);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(40, t + 0.4); o.frequency.exponentialRampToValueAtTime(120, t + 1.8);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(200, t); f.frequency.linearRampToValueAtTime(1400, t + 1.8);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t + 0.4); g.gain.linearRampToValueAtTime(0.05, t + 1.4); g.gain.linearRampToValueAtTime(0, t + 2.4);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t + 0.4); o.stop(t + 2.5);
    [50, 57, 62, 66, 69, 74, 78].forEach((n, k) => this.tone(440 * Math.pow(2, (n - 69) / 12), k < 3 ? 0.06 : 0.035, 4.5, k < 3 ? 'sine' : 'triangle', t + 1.2 + k * 0.09, true));
  }
  tap() { this.tone(520, 0.025, 0.08, 'triangle'); }
}

// ---- 06_game.js ----
// ---------- KERN THIS: the game ----------
const STATES = ['INTRO', 'ENVIRONMENT_REVEAL', 'PUZZLE_ACTIVE', 'PAIR_SELECTED', 'LETTER_ADJUSTMENT', 'CHECKING', 'FEEDBACK', 'WORD_RESTORED', 'LEVEL_COMPLETE', 'GAME_OVER'];
const INPUT_STATES = { PUZZLE_ACTIVE: 1, PAIR_SELECTED: 1, LETTER_ADJUSTMENT: 1, FEEDBACK: 1 };

async function startGame(ctx) {
  RT = ctx;
  const DEV = !!window.__KT_DEV;
  const has = p => { try { return !!(ctx.capabilities && ctx.capabilities[p]); } catch (e) { return false; } };
  const store = {
    get(k) { try { return has('storage') && ctx.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } },
    set(k, v) { try { if (has('storage') && ctx.storage) ctx.storage.set(k, v); } catch (e) { } },
  };
  const haptic = k => { try { if (has('haptics')) ctx.platform.haptic(k); } catch (e) { } };
  const plat = (fn, p) => { try { ctx.platform[fn] && ctx.platform[fn](p); } catch (e) { } };

  // ---------- surfaces ----------
  const canvas = ctx.createCanvas2D({ maxDpr: 3, alpha: false, touchAction: 'none', layer: 'content' });
  canvas.style.imageRendering = 'pixelated';
  const g0 = canvas.getContext('2d');
  let buf = makeCanvas(200, 400), bg = buf.getContext('2d');
  let view = { scale: 2, bw: 200, bh: 400, dw: 0, dh: 0 };
  let vignette = null;
  function expectDpr() { return Math.min(3, ctx.dpr || window.devicePixelRatio || 1); }
  function fitView() {
    // make sure the backing store follows the container (the runtime normally does this)
    const want = Math.round(ctx.width * expectDpr());
    if (!canvas.width || Math.abs(canvas.width - want) > Math.max(4, want * 0.5)) { canvas.width = want; canvas.height = Math.round(ctx.height * expectDpr()); }
    const dw = canvas.width, dh = canvas.height;
    if (dw === view.dw && dh === view.dh) return;
    // one integer scale for every pixel on screen
    const s = Math.max(1, Math.floor(Math.min(dw / 196, dh / 330)));
    view = { scale: s, bw: Math.ceil(dw / s), bh: Math.ceil(dh / s), dw, dh };
    buf.width = view.bw; buf.height = view.bh; bg = buf.getContext('2d'); bg.imageSmoothingEnabled = false;
    vignette = makeVignette(view.bw, view.bh);
    camSnap = true;
  }
  const cssPerBuf = () => (ctx.width / view.dw) * view.scale;

  // ---------- world ----------
  const world = buildWorld(20261207);
  const mainCanvas = makeCanvas(W, H), mainG = mainCanvas.getContext('2d');
  const mainImg = mainG.createImageData(W, H), main32 = new Uint32Array(mainImg.data.buffer);
  const field = new Float32Array(W * H);
  // per-window lit sprites built from the glass pixels, so mullions stay dark
  const winSprites = new Map();
  function windowSprite(w) {
    if (winSprites.has(w)) return winSprites.get(w);
    const px = new Px(w.w, w.h);
    const big = w.big, arch = w.arch;
    for (let j = 0; j < w.h; j++) for (let i = 0; i < w.w; i++) {
      const v = world.ids.get(w.x + i, w.y + j); if ((v >> 2) !== MAT.GLASS) continue;
      const fy = j / w.h, fx = Math.abs(i / w.w - 0.5) * 2;
      let c;
      if (big) {
        // a blaze of evening light, brightest high in the arch
        const heat = 1 - fy * 0.85 - fx * 0.35 + (v & 3) * 0.06;
        c = heat > 0.78 ? '#fff4d8' : heat > 0.6 ? (bayer(i, j) < (heat - 0.6) * 5 ? '#fff4d8' : '#f6c66a') : heat > 0.4 ? (bayer(i, j) < (heat - 0.4) * 5 ? '#f6c66a' : '#e98a43') : heat > 0.2 ? (bayer(i, j) < (heat - 0.2) * 5 ? '#e98a43' : '#b95739') : '#b95739';
      } else if (arch) {
        const heat = 0.85 - fy * 0.6 - fx * 0.2;
        c = bayer(i, j) < heat ? (heat > 0.6 ? '#f6c66a' : '#e98a43') : '#b95739';
      } else if (w.poster) {
        c = j < w.h * 0.55 ? (bayer(i, j) < 0.5 ? '#f6c66a' : '#e98a43') : (j < w.h * 0.62 ? '#24243e' : '#fbe3b0');
        if (j > w.h * 0.68 && j < w.h * 0.72 && i > 2 && i < w.w - 3) c = '#b95739';
      } else if (w.shop) {
        c = bayer(i, j) < 0.8 - fy * 0.5 ? '#e98a43' : '#7a3a35';
        // record sleeves in the window
        if (j > w.h * 0.45 && j < w.h * 0.8 && (i % 14) > 3 && (i % 14) < 13) c = ['#24243e', '#526e79', '#b95739', '#f6c66a'][((i / 14) | 0) % 4];
      } else {
        const t = w.tint;
        const base = t < 0.35 ? '#e98a43' : t < 0.7 ? '#f6c66a' : '#b95739';
        c = bayer(i, j) < 0.85 - fy * 0.5 ? base : mix(base, '#3a2030', 0.5);
        if (w.door) c = bayer(i, j) < 0.9 - fy * 0.3 ? '#f6c66a' : '#e98a43';
      }
      px.set(i, j, rgba32(c));
    }
    if (w.figure) { const fx0 = (w.w >> 1) - 1; for (let j = 6; j < w.h; j++) for (let i = 0; i < 3; i++) if (j > 8 || i === 1) px.set(fx0 + i, j, rgba32('#24172a')); }
    const c = px.toCanvas(); winSprites.set(w, c); return c;
  }

  // ---------- glow and atmosphere sprites ----------
  function glowSprite(r, cIn, cOut, dens) {
    const px = new Px(r * 2 + 1, r * 2 + 1);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + y * y) / r; if (d >= 1) continue;
      const a = dens * (1 - d) * (1 - d);
      if (bayer(x + r, y + r) < a) px.set(x + r, y + r, rgba32(d < 0.35 ? cIn : cOut));
    }
    return px.toCanvas();
  }
  const GLOW = { s: glowSprite(10, '#fff4d8', '#f6c66a', 0.9), m: glowSprite(22, '#f6c66a', '#e98a43', 0.55), l: glowSprite(44, '#e98a43', '#b95739', 0.32) };
  function coneSprite() {
    const w = 46, h = 90, px = new Px(w, h);
    for (let y = 0; y < h; y++) { const half = 3 + y * 0.22; for (let x = 0; x < w; x++) { const dx = Math.abs(x - w / 2); if (dx > half) continue; const a = 0.22 * (1 - y / h) * (1 - dx / half * 0.6); if (bayer(x, y) < a) px.set(x, y, rgba32(y < 10 ? '#fff4d8' : '#f6c66a')); } }
    return px.toCanvas();
  }
  const CONE = coneSprite();
  function makeVignette(w, h) {
    const px = new Px(w, h), k = rgba32('#0b0a18');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ex = Math.min(x, w - 1 - x) / (w * 0.08), ey = Math.min(y, h - 1 - y) / (h * 0.07);
      const e = Math.min(ex, ey); if (e < 1 && bayer(x, y) > e * 0.7 + 0.45) px.set(x, y, k);
    }
    return px.toCanvas();
  }
  const HAZE = (() => {
    const w = W, h = 70, px = new Px(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = Math.sin(x * 0.045) * 0.5 + Math.sin(x * 0.11 + 2) * 0.3 + 0.6;
      const v = 0.16 * band * Math.sin(Math.PI * y / h);
      if (bayer(x, y) < v) px.set(x, y, rgba32('#77718f'));
    }
    return px.toCanvas();
  })();

  // ---------- the restorer: a small figure on the pavement ----------
  const FIG = [
    '..hhh..', '.hhhhh.', '.hhsss.', '..hss..', '...s...', '.cAAc..', 'cccAcc.', 'cccccc.', 'ccbccc.', 'cc.ccc.', '.cccc..', '.cccc..', '.cc.c..', '.cc.cc.', '.c..c..', '.k..k..',
  ];
  const FIG2 = FIG.slice(0, 12).concat(['.cc.c..', '.c..cc.', '.c...c.', 'kk...k.']);
  function figSprite(rows, lit) {
    const px = new Px(7, rows.length);
    const C = { h: '#1a1426', s: lit ? '#b95739' : '#5a3a40', c: '#24243e', A: lit ? '#e98a43' : '#7a3a35', b: '#3a2a30', k: '#0b0a18' };
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (C[ch]) px.set(x, y, rgba32(C[ch])); }));
    // rim light on the side facing the signs
    if (lit) rows.forEach((r, y) => { const x = r.lastIndexOf('c'); if (x > 0) px.set(x, y, rgba32('#7a4a50')); });
    return px.toCanvas();
  }
  const FIGS = { a: figSprite(FIG, false), b: figSprite(FIG2, false), al: figSprite(FIG, true), bl: figSprite(FIG2, true) };
  const figure = { x: 168, tx: 168, walk: 0 };

  // ---------- particles: slow light motes ----------
  const motes = [];
  for (let i = 0; i < 46; i++) motes.push({ x: 0, y: 0, vy: 0, life: 0, max: 1, c: 0 });

  // ---------- fonts, then signs ----------
  // First frame: the city with no lettering yet, so the host never shows blank.
  let fontsReady = false;
  const state = {
    s: 'INTRO', t: 0, round: 0, time: 0,
    restore: 0, restoreShown: 0,
    score: 0, streak: 0, bestStreak: 0, checks: 0, accSum: 0, accN: 0, completed: 0, highest: 1,
    sel: null, drag: null, undo: [], roundStart: 0, roundScore: 0, roundT: 0,
    squint: false, muted: !!store.get('muted'), hinted: !!store.get('hinted'),
  };
  const audio = new CityAudio(); audio.muted = state.muted;
  const signs = {};
  const spriteCache = new Map();
  function spritesFor(style, font, H, gl) {
    const key = style + '|' + font + '|' + H + '|' + gl.ch + '|' + (FONTS[font].loaded ? 1 : 0);
    if (!spriteCache.has(key)) spriteCache.set(key, buildLetterSprites(gl, style));
    return spriteCache.get(key);
  }
  function makeWord(spec, style) {
    const w = new Word(spec);
    w.spr = w.glyphs.map(gl => spritesFor(style, spec.font, spec.H, gl));
    w.jolt = w.glyphs.map(() => 0);
    return w;
  }

  // Decide what every sign shows for round r.
  function setupRound(r, opts) {
    opts = opts || {};
    const R = ROUNDS[r];
    const active = new Set(R.signs.map(s => s.id));
    for (const id in SIGNS) {
      const def = SIGNS[id];
      let spec = null, restored = false, used = null;
      if (active.has(id)) spec = R.signs.find(s => s.id === id);
      else {
        for (let k = r - 1; k >= 0; k--) { const f = ROUNDS[k].signs.find(s => s.id === id); if (f) { spec = f; restored = true; break; } }
        if (!spec) for (let k = r + 1; k < ROUNDS.length; k++) { const f = ROUNDS[k].signs.find(s => s.id === id); if (f) { spec = f; break; } }
      }
      const prev = signs[id];
      const S = signs[id] = {
        id, def, active: active.has(id), restored, power: prev ? prev.power : 0, powerTarget: 0,
        flicker: 0, caption: spec && spec.caption, rows: spec && spec.rows, rowLit: [], cache: new Map(),
        words: spec ? spec.words.map(ws => makeWord(restored ? Object.assign({}, ws, { errors: null }) : ws, def.style)) : [],
      };
      for (const w of S.words) {
        if (restored) { for (let i = 0; i < w.pairs; i++) w.locked[i] = true; w.lit.fill(1); }
        else if (S.active) {
          // letters start where they should be and drift apart during the reveal
          w.drift = w.init.slice(); w.gaps = w.ref.slice(); w.layout();
          w.lit = w.glyphs.map(() => 0.85);
          const dark = Math.floor(Math.random() * w.glyphs.length); w.lit[dark] = 0.15;
        } else w.lit.fill(0);
      }
      if (S.rows) S.rowLit = S.rows.map(() => restored);
      S.powerTarget = restored ? 1 : S.active ? 0.12 : 0;
      if (restored) S.power = 1;
      if (!prev && !restored) S.power = 0;
    }
    state.sel = null; state.drag = null; state.undo = [];
    state.roundScore = 0;
    if (!opts.silent) setCue(R.cue);
  }
  const activeWords = () => { const out = []; for (const id in signs) if (signs[id].active) for (const w of signs[id].words) out.push(w); return out; };
  function signOf(word) { for (const id in signs) if (signs[id].words.includes(word)) return signs[id]; return null; }

  // ---------- camera ----------
  const HOME = { x: 92, y: 120 };
  const cam = { x: 92, y: 0 }; let camSnap = true;
  function uiInsets() {
    const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, bottom: 120 };
    const k = cssPerBuf();
    return { top: (area.top + 64) / k, bottom: (area.bottom + 132) / k };
  }
  function focusFor(r) {
    const R = ROUNDS[r];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of R.signs) { const f = SIGNS[s.id].frame; x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); }
    if (R.signs.length === 1) { const fc = SIGNS[R.signs[0].id].focus; return { x: fc.x, y: (y0 + y1) / 2, fx: fc.x }; }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }
  function camTarget() {
    const ins = uiInsets();
    let fx, fy, screenY;
    if (state.s === 'INTRO') { fx = 200; fy = 60; screenY = view.bh * 0.3; }
    else {
      const f = focusFor(state.round);
      fx = f.x; fy = f.y;
      const free0 = ins.top, free1 = view.bh - ins.bottom;
      screenY = free0 + (free1 - free0) * 0.42;
      if (state.s === 'WORD_RESTORED' || state.s === 'LEVEL_COMPLETE' || state.s === 'GAME_OVER') { fx = lerp(fx, 192, 0.5); screenY += 22; }
    }
    let x = fx - view.bw / 2, y = fy - screenY;
    x = view.bw >= W ? (W - view.bw) / 2 : clamp(x, 0, W - view.bw);
    y = view.bh >= H ? (H - view.bh) / 2 : clamp(y, 0, H - view.bh);
    return { x, y };
  }

  // ---------- lighting ----------
  let lightKey = '';
  const lampLevel = L => clamp((state.restoreShown - L.th) * 8, 0, 1);
  function lightSources() {
    const S = [];
    for (const id in signs) { const s = signs[id]; if (s.power > 0.02) S.push({ x: s.def.light.x, y: s.def.light.y, r: s.def.light.r, I: Math.min(1, s.power) * 0.8 }); }
    for (const L of LAMPS) { const v = lampLevel(L); if (v > 0) S.push({ x: L.x, y: STREET - 2, r: 64, I: v * 0.85 }, { x: L.x, y: L.y, r: 30, I: v * 0.6 }); }
    const big = clamp((state.restoreShown - 0.65) * 6, 0, 1); if (big > 0) S.push({ x: 78, y: 200, r: 120, I: big * 0.7 });
    const door = clamp((state.restoreShown - 0.12) * 6, 0, 1); if (door > 0) S.push({ x: 192, y: 430, r: 100, I: door * 0.75 });
    const shop = clamp((state.restoreShown - 0.36) * 6, 0, 1); if (shop > 0) S.push({ x: 296, y: 428, r: 80, I: shop * 0.7 });
    return S;
  }
  function updateLight(force) {
    const S = lightSources();
    const amb = 0.04 + state.restoreShown * 0.16;
    const key = Math.round(amb * 40) + '|' + S.map(s => s.x + ',' + Math.round(s.I * 24)).join(';');
    if (key === lightKey && !force) return;
    lightKey = key;
    field.fill(amb);
    for (const s of S) {
      const x0 = Math.max(0, Math.floor(s.x - s.r)), x1 = Math.min(W - 1, Math.ceil(s.x + s.r)), y0 = Math.max(0, Math.floor(s.y - s.r)), y1 = Math.min(H - 1, Math.ceil(s.y + s.r));
      const I = Math.round(s.I * 24) / 24, ir = 1 / s.r;
      for (let y = y0; y <= y1; y++) { const dy = (y - s.y) * ir; const o = y * W; for (let x = x0; x <= x1; x++) { const dx = (x - s.x) * ir; const d = dx * dx + dy * dy; if (d < 1) { const f = 1 - Math.sqrt(d); field[o + x] += I * f * f; } } }
    }
    resolveMain(world.ids, field, main32);
    mainG.putImageData(mainImg, 0, 0);
  }

  // ---------- UI (DOM, layered over the canvas, input-transparent shell) ----------
  const ui = buildUI(ctx, {
    onCheck: () => doCheck(), onNudge: d => nudge(d), onUndo: () => undo(), onReset: () => resetWord(),
    onMute: () => { state.muted = !state.muted; audio.setMuted(state.muted); store.set('muted', state.muted); ui.setMuted(state.muted); },
    onSquint: v => { state.squint = v; if (v) audio.tap(); },
    onEnter: () => enter(false), onFresh: () => enter(true), onNext: () => nextRound(), onAgain: () => again(),
  });
  ui.setMuted(state.muted);
  function setCue(t, tone) { ui.cue(t, tone); }

  // ---------- state machine ----------
  function go(s) {
    if (!STATES.includes(s)) return;
    state.s = s; state.t = 0;
    ui.state(s, state);
  }

  // ---------- puzzle actions ----------
  function pinDelta(w, dg, sideRight) {
    const centred = w.left == null;
    if (sideRight) return centred ? dg / 2 : 0;
    return centred ? -dg / 2 : -dg;
  }
  function setGap(w, i, v, sideRight) {
    const max = w.ref[i] + Math.round(w.H * 1.2) + 6;
    v = clamp(Math.round(v), w.minGap[i], max);
    const dg = v - w.gaps[i]; if (!dg) return 0;
    w.gaps[i] = v; w.pin += pinDelta(w, dg, sideRight); w.layout();
    return dg;
  }
  function select(w, i) {
    if (state.sel && state.sel.word === w && state.sel.pair === i) return;
    state.sel = { word: w, pair: i };
    audio.select(); haptic('light');
    ui.setAxis(w.vertical);
    if (w.locked[i]) setCue('That pair is already restored.', 'soft');
    else if (state.round === 0 && !state.hinted) { state.hinted = true; store.set('hinted', true); setCue('Drag to move the letter. Then check.'); }
  }
  function nudge(d) {
    if (!INPUT_STATES[state.s]) return;
    const sl = state.sel; if (!sl) { setCue('Tap between two letters first.', 'soft'); return; }
    const w = sl.word, i = sl.pair;
    if (w.locked[i]) { setCue('That pair is already restored.', 'soft'); return; }
    const before = w.gaps[i];
    const dg = setGap(w, i, before + d, true);
    if (dg) { state.undo.push({ w, i, from: before, to: w.gaps[i] }); audio.slide(w.gaps[i]); plat('interact', { kind: 'nudge' }); }
    else { audio.stop(); haptic('light'); }
    if (state.s === 'FEEDBACK') go('PAIR_SELECTED');
  }
  function undo() {
    if (!INPUT_STATES[state.s]) return;
    let u = state.undo.pop();
    while (u && u.w.locked[u.i]) u = state.undo.pop();
    if (!u) { setCue('Nothing to undo.', 'soft'); return; }
    const right = true;
    setGap(u.w, u.i, u.from, right);
    state.sel = { word: u.w, pair: u.i }; ui.setAxis(u.w.vertical);
    audio.slide(u.w.gaps[u.i]);
    go('PAIR_SELECTED');
  }
  function resetWord() {
    if (!INPUT_STATES[state.s]) return;
    for (const w of activeWords()) { for (let i = 0; i < w.pairs; i++) if (!w.locked[i]) w.gaps[i] = w.init[i]; w.layout(); }
    state.undo = []; audio.buzz(0.3);
    setCue('Back to how you found it.', 'soft');
  }
  function doCheck() {
    if (!INPUT_STATES[state.s] || state.s === 'LETTER_ADJUSTMENT') return;
    const sl = state.sel; if (!sl) { setCue('Tap between two letters first.', 'soft'); return; }
    if (sl.word.locked[sl.pair]) { setCue('That pair is already restored.', 'soft'); return; }
    plat('interact', { kind: 'check' });
    state.checkFor = sl; sl.word.sweep = 0;
    audio.check();
    go('CHECKING');
  }
  function resolveCheck() {
    const { word: w, pair: i } = state.checkFor;
    w.sweep = null;
    const e = w.error(i), gr = grade(e, w.H);
    state.checks++;
    if (gr) {
      const wasBroken = w.broken[i] || Math.abs(w.init[i] - w.ref[i]) > 0;
      w.locked[i] = true;
      // settle exactly onto the reference: the sign takes the last pixel itself
      const diff = w.ref[i] - w.gaps[i]; if (diff) setGap(w, i, w.ref[i], true);
      w.lit[i] = 1; w.lit[i + 1] = 1;
      w.jolt[i] = -2; w.jolt[i + 1] = -2;
      if (w.broken[i] || w.init[i] !== w.ref[i]) {
        state.streak++; state.bestStreak = Math.max(state.bestStreak, state.streak);
        const bonus = Math.min(50, 10 * (state.streak - 1));
        const pts = gr.pts + bonus;
        state.score += pts; state.roundScore += pts; state.accSum += gr.pts; state.accN++;
        ui.score(state.score, '+' + pts);
        setCue(gr.tier === 'excellent' ? 'Exactly right.' : gr.tier === 'very close' ? 'Very close. The sign settles the rest.' : 'Acceptable. It settles into place.', 'good');
      } else {
        setCue('That pair was already in rhythm.', 'soft');
      }
      audio.correct(gr.tier); haptic('success');
      const S = signOf(w); S.flash = 0.5;
      // the sign brightens with every restored pair
      let tot = 0, done = 0; for (const ww of S.words) for (let k = 0; k < ww.pairs; k++) { if (ww.broken[k] || ww.init[k] !== ww.ref[k]) { tot++; if (ww.locked[k]) done++; } }
      S.powerTarget = 0.12 + 0.5 * (tot ? done / tot : 1);
      if (S.rows) S.words.forEach((ww, k) => { if (ww.remaining() === 0 && !ww.broken.some((b, j) => b && !ww.locked[j])) S.rowLit[k] = true; });
      state.sel = null;
      if (puzzleDone()) { go('FEEDBACK'); state.afterFeedback = 'WORD_RESTORED'; }
      else { go('FEEDBACK'); state.afterFeedback = 'PUZZLE_ACTIVE'; }
    } else {
      state.streak = 0;
      w.broken[i] = true;
      const loose = e > 0, big = Math.abs(e) > tolerance(w.H).acc + 3;
      setCue(loose ? (big ? 'Too loose. Close it up.' : 'A little loose.') : (big ? 'Too tight. Open it up.' : 'A little tight.'), 'bad');
      audio.wrong(loose); haptic('warning');
      w.jolt[i] = loose ? 1 : -1; w.jolt[i + 1] = loose ? -1 : 1;
      w.wrongFlash = { pair: i, t: 0.6 };
      go('FEEDBACK'); state.afterFeedback = 'PAIR_SELECTED';
    }
  }
  function puzzleDone() {
    for (const w of activeWords()) for (let i = 0; i < w.pairs; i++) {
      if (w.locked[i]) continue;
      if (w.broken[i] || !grade(w.error(i), w.H)) return false;
    }
    return true;
  }
  function wordRestored() {
    const R = ROUNDS[state.round];
    for (const id in signs) {
      const S = signs[id]; if (!S.active) continue;
      S.restored = true; S.powerTarget = 1;
      for (const w of S.words) { for (let i = 0; i < w.pairs; i++) w.locked[i] = true; w.lit.fill(1); w.sweep = 0; }
      if (S.rows) S.rowLit = S.rows.map(() => true);
    }
    let bonus = 0;
    if (R.speed) { const sec = state.roundT; bonus = Math.max(0, Math.round(150 - sec * 2)); }
    if (bonus) { state.score += bonus; state.roundScore += bonus; }
    state.speedBonus = bonus;
    state.completed = state.round + 1;
    state.highest = Math.max(state.highest, Math.min(10, state.round + 2));
    state.restore = (state.round + 1) / ROUNDS.length;
    audio.powerUp(); audio.setLevel(state.restore); haptic('heavy');
    ui.score(state.score, bonus ? '+' + bonus + ' pace' : '');
    ui.banner('WORD RESTORED.');
    plat('milestone', { name: 'word_restored', round: state.round + 1 });
    try { scoreTrack && scoreTrack.set(state.score); } catch (e) { }
    go('WORD_RESTORED');
  }
  function enter(fresh) {
    if (state.s !== 'INTRO') return;
    audio.start(); audio.setLevel(state.restore);
    plat('start', { round: state.round + 1 });
    if (fresh && resumed) {
      resumed = null; state.round = 0; state.score = 0; state.restore = 0; state.restoreShown = 0; resetStats();
      try { ctx.game.progress.abandon('main').catch(() => { }); } catch (e) { }
      setupRound(0, { silent: true });
    }
    go('ENVIRONMENT_REVEAL');
    state.revealLen = 3.4;
  }
  function nextRound() {
    if (state.s !== 'LEVEL_COMPLETE') return;
    audio.tap();
    if (state.round >= ROUNDS.length - 1) { gameOver(); return; }
    state.round++;
    setupRound(state.round, { silent: true });
    state.revealLen = 2.2;
    go('ENVIRONMENT_REVEAL');
  }
  function resetStats() { Object.assign(state, { streak: 0, bestStreak: 0, checks: 0, accSum: 0, accN: 0, completed: 0, highest: 1 }); ui.score(0, ''); }
  function again() {
    if (state.s !== 'GAME_OVER') return;
    plat('start', { round: 1, replay: true });
    attempt++;
    state.round = 0; state.score = 0; state.restore = 0; resetStats();
    try { scoreTrack && scoreTrack.reset(); } catch (e) { }
    // the city dims again; the restorer starts over
    for (const id in signs) signs[id].power = 0;
    setupRound(0, { silent: true });
    audio.setLevel(0);
    state.revealLen = 3.4;
    go('ENVIRONMENT_REVEAL');
  }
  async function gameOver() {
    go('GAME_OVER');
    const acc = state.accN ? Math.round(state.accSum / state.accN) : 0;
    const summary = { score: state.score, accuracy: acc, completed: state.completed, bestStreak: state.bestStreak, highest: state.highest };
    ui.summary(summary);
    plat('complete', { score: state.score, accuracy: acc });
    try { ctx.game.progress.complete('main', { state: { v: 1, round: ROUNDS.length, score: state.score } }).catch(() => { }); } catch (e) { }
    const myAttempt = attempt;
    // capture the restored city as the pulse image, once the card has painted
    ctx.timeout(() => { if (myAttempt !== attempt || state.s !== 'GAME_OVER') return; try { ctx.pulse && ctx.pulse.complete && ctx.pulse.complete({ score: state.score, result: 'restored', text: 'Restored the Old Cinema District · ' + state.score + ' pts · ' + acc + '% accuracy' }); } catch (e) { } }, 1400);
    if (scoreTrack) {
      ui.board({ status: 'saving' });
      try {
        scoreTrack.set(state.score);
        const res = await scoreTrack.submit('score', { label: state.score + ' pts', metadata: { accuracy: acc } });
        if (myAttempt !== attempt || destroyed) return;
        let lb = null; try { lb = await scoreTrack.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }); } catch (e) { }
        if (myAttempt !== attempt || destroyed) return;
        ui.board({ status: 'ok', best: res && res.isPersonalBest, lb });
      } catch (e) { if (myAttempt === attempt && !destroyed) ui.board({ status: 'failed' }); }
    }
  }

  // ---------- input ----------
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    const dx = (e.clientX - r.left) * (view.dw / Math.max(1, r.width)), dy = (e.clientY - r.top) * (view.dh / Math.max(1, r.height));
    return { x: dx / view.scale + Math.round(cam.x), y: dy / view.scale + Math.round(cam.y) };
  }
  function hitGap(p) {
    let best = null, bd = 1e9;
    for (const w of activeWords()) {
      const b = w.bounds();
      const k = cssPerBuf(), slop = Math.max(6, 16 / k);
      if (p.x < b.x - slop || p.x > b.x + b.w + slop || p.y < b.y - slop || p.y > b.y + b.h + slop) continue;
      for (let i = 0; i < w.pairs; i++) {
        const c = w.gapCenter(i);
        const d = w.vertical ? Math.abs(p.y - c.y) + Math.abs(p.x - c.x) * 0.2 : Math.abs(p.x - c.x) + Math.abs(p.y - c.y) * 0.2;
        if (d < bd) { bd = d; best = { word: w, pair: i, side: w.vertical ? (p.y > c.y) : (p.x > c.x) }; }
      }
    }
    return best;
  }
  let pointerId = null;
  ctx.listen(canvas, 'pointerdown', e => {
    if (state.s === 'INTRO') { enter(false); return; }
    if (state.s === 'LEVEL_COMPLETE') { nextRound(); return; }
    if (!INPUT_STATES[state.s] || pointerId !== null) return;
    const p = toWorld(e), h = hitGap(p);
    if (!h) { if (state.sel) { state.sel = null; go('PUZZLE_ACTIVE'); } return; }
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    select(h.word, h.pair);
    go('PAIR_SELECTED');
    if (h.word.locked[h.pair]) { pointerId = null; return; }
    state.drag = { w: h.word, i: h.pair, side: h.side, start: p, g0: h.word.gaps[h.pair], moved: false, last: h.word.gaps[h.pair] };
    e.preventDefault();
  });
  ctx.listen(canvas, 'pointermove', e => {
    const d = state.drag; if (!d || e.pointerId !== pointerId) return;
    const p = toWorld(e);
    const delta = d.w.vertical ? p.y - d.start.y : p.x - d.start.x;
    if (!d.moved && Math.abs(delta) < 1.2) return;
    if (!d.moved) { d.moved = true; go('LETTER_ADJUSTMENT'); }
    const want = d.g0 + (d.side ? Math.round(delta) : -Math.round(delta));
    const before = d.w.gaps[d.i];
    setGap(d.w, d.i, want, d.side);
    const now = d.w.gaps[d.i];
    if (now !== before) { audio.slide(now); d.last = now; }
    else if (want < d.w.minGap[d.i] && !d.bumped) { d.bumped = true; audio.stop(); haptic('light'); }
    if (want >= d.w.minGap[d.i]) d.bumped = false;
  });
  const endDrag = e => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    const d = state.drag; state.drag = null;
    if (d && d.moved) {
      if (d.w.gaps[d.i] !== d.g0) state.undo.push({ w: d.w, i: d.i, from: d.g0, to: d.w.gaps[d.i] });
      plat('interact', { kind: 'drag' });
      go('PAIR_SELECTED');
    }
  };
  ctx.listen(canvas, 'pointerup', endDrag);
  ctx.listen(canvas, 'pointercancel', e => { if (e.pointerId === pointerId) { const d = state.drag; if (d) { setGap(d.w, d.i, d.g0, d.side); } state.drag = null; pointerId = null; if (state.s === 'LETTER_ADJUSTMENT') go('PAIR_SELECTED'); } });
  ctx.listen(window, 'keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { if (state.s === 'INTRO') enter(false); else if (state.s === 'LEVEL_COMPLETE') nextRound(); else doCheck(); e.preventDefault(); return; }
    const sl = state.sel, v = sl && sl.word.vertical;
    if (e.key === 'ArrowLeft' && !v || e.key === 'ArrowUp' && v) { nudge(-1); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && !v || e.key === 'ArrowDown' && v) { nudge(1); e.preventDefault(); }
    else if (e.key === 'Tab') {
      if (!INPUT_STATES[state.s]) return;
      const list = []; for (const w of activeWords()) for (let i = 0; i < w.pairs; i++) list.push({ w, i });
      let k = sl ? list.findIndex(o => o.w === sl.word && o.i === sl.pair) : -1;
      k = (k + (e.shiftKey ? -1 : 1) + list.length) % list.length;
      select(list[k].w, list[k].i); go('PAIR_SELECTED'); e.preventDefault();
    }
    else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo();
    else if (e.key === 's' || e.key === 'S') { state.squint = true; }
  });
  ctx.listen(window, 'keyup', e => { if (e.key === 's' || e.key === 'S') state.squint = false; });

  // ---------- frame ----------
  let destroyed = false, attempt = 0, resumed = null, scoreTrack = null;
  try { scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null; } catch (e) { scoreTrack = null; }
  ctx.onDestroy(() => { destroyed = true; try { audio.ac && audio.ac.close(); } catch (e) { } });
  ctx.listen(document, 'visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });

  function update(dt) {
    dt = Math.min(dt, 0.05);
    state.time += dt; state.t += dt;
    const T = state.time;
    // restore level shown in the world eases toward the real one
    state.restoreShown = approach(state.restoreShown, state.restore, 0.9, dt);
    if (Math.abs(state.restoreShown - state.restore) < 0.002) state.restoreShown = state.restore;

    switch (state.s) {
      case 'ENVIRONMENT_REVEAL': {
        const L = state.revealLen || 2.2, k = state.t / L;
        // letters drift apart in the last part of the reveal: the city losing its spacing
        if (k > 0.45) for (const w of activeWords()) if (w.drift) {
          const e = ease((k - 0.45) / 0.45);
          for (let i = 0; i < w.pairs; i++) w.gaps[i] = Math.round(lerp(w.ref[i], w.drift[i], e));
          w.layout();
          if (Math.random() < dt * 6) audio.ready && audio.slide(4);
        }
        if (k >= 1) {
          for (const w of activeWords()) if (w.drift) { w.gaps = w.drift.slice(); w.drift = null; w.layout(); }
          state.roundT = 0;
          setCue(ROUNDS[state.round].cue);
          ui.chapter(state.round);
          go('PUZZLE_ACTIVE');
          audio.buzz(0.4);
        }
        break;
      }
      case 'CHECKING': {
        const w = state.checkFor.word; w.sweep = state.t / 0.5;
        if (state.t >= 0.5) resolveCheck();
        break;
      }
      case 'FEEDBACK': {
        if (state.t >= (state.afterFeedback === 'WORD_RESTORED' ? 0.7 : 0.9)) {
          const nx = state.afterFeedback; state.afterFeedback = null;
          if (nx === 'WORD_RESTORED') wordRestored(); else go(state.sel ? 'PAIR_SELECTED' : nx || 'PUZZLE_ACTIVE');
        }
        break;
      }
      case 'WORD_RESTORED': {
        for (const w of activeWords()) if (w.sweep != null) { w.sweep += dt * 0.9; if (w.sweep > 1.2) w.sweep = null; }
        if (state.t > 3.4) {
          go('LEVEL_COMPLETE');
          const acc = state.accN ? Math.round(state.accSum / state.accN) : 0;
          ui.levelCard(state.round, state.roundScore, acc, state.streak, state.speedBonus, state.round >= ROUNDS.length - 1);
          saveProgress();
        }
        break;
      }
    }
    if (state.s === 'PUZZLE_ACTIVE' || state.s === 'PAIR_SELECTED' || state.s === 'LETTER_ADJUSTMENT' || state.s === 'FEEDBACK' || state.s === 'CHECKING') state.roundT += dt;
    // first-run pointer: if nothing selected for a while in round one
    ui.hint(state.s === 'PUZZLE_ACTIVE' && state.round === 0 && !state.sel && state.t > 3.5 && !state.hinted ? hintPos() : null);

    // signs: power, flicker, glide
    for (const id in signs) {
      const S = signs[id];
      S.power = approach(S.power, S.powerTarget, S.restored ? 1.6 : 3, dt);
      S.flicker = Math.random();
      if (S.flash) S.flash = Math.max(0, S.flash - dt);
      for (const w of S.words) {
        if (!(state.drag && state.drag.w === w)) { if (Math.abs(w.pin) > 0.02) { w.pin = approach(w.pin, 0, 6, dt); w.layout(); } else if (w.pin) { w.pin = 0; w.layout(); } }
        for (let i = 0; i < w.jolt.length; i++) w.jolt[i] = approach(w.jolt[i], 0, 14, dt);
        if (S.active && !S.restored) for (let i = 0; i < w.lit.length; i++) {
          const locked = (i > 0 && w.locked[i - 1]) || (i < w.pairs && w.locked[i]);
          if (locked) w.lit[i] = 1;
          else if (state.s !== 'ENVIRONMENT_REVEAL' || state.t > 1) w.lit[i] = clamp(w.lit[i] + (Math.random() - 0.5) * dt * 2, 0.08, 0.92);
        }
        if (w.wrongFlash) { w.wrongFlash.t -= dt; if (w.wrongFlash.t <= 0) w.wrongFlash = null; }
      }
    }
    // camera
    const tg = camTarget();
    if (camSnap) { cam.x = tg.x; cam.y = tg.y; camSnap = false; }
    else {
      const rate = state.s === 'ENVIRONMENT_REVEAL' ? (state.round === 0 && state.revealLen > 3 ? 1.1 : 2.0) : 2.4;
      if (state.s !== 'LETTER_ADJUSTMENT') { cam.x = approach(cam.x, tg.x, rate, dt); cam.y = approach(cam.y, tg.y, rate, dt); }
    }
    // the restorer walks to stand under the current sign
    const f = focusFor(state.round);
    figure.tx = clamp((state.s === 'INTRO' ? 168 : f.x) - 18, 20, W - 30);
    if (Math.abs(figure.tx - figure.x) > 0.5) { figure.x += Math.sign(figure.tx - figure.x) * Math.min(Math.abs(figure.tx - figure.x), 22 * dt); figure.walk += dt * 6; }
    else figure.walk = 0;
    // motes rise from restored light
    const lit = Object.values(signs).filter(s => s.power > 0.5);
    for (const m of motes) {
      m.life -= dt;
      if (m.life <= 0) {
        if (!lit.length || Math.random() > 0.3 + state.restoreShown) { m.life = 0.5 + Math.random(); m.max = 0; continue; }
        const s = lit[Math.floor(Math.random() * lit.length)], L = s.def.light;
        m.x = L.x + (Math.random() - 0.5) * L.r; m.y = L.y + (Math.random() - 0.2) * L.r * 0.5; m.vy = -2 - Math.random() * 4; m.vx = (Math.random() - 0.5) * 2;
        m.max = m.life = 3 + Math.random() * 4; m.c = Math.random() < 0.3 ? 1 : 0;
      }
      m.y += m.vy * dt; m.x += (m.vx + Math.sin(T + m.y * 0.1) * 1.5) * dt;
    }
    // held nudge buttons repeat, driven by the loop (no raw timers)
    const hd = ui.held();
    if (hd) { hd.t += dt; if (hd.t > 0.38) { hd.acc += dt; while (hd.acc > 0.085) { hd.acc -= 0.085; nudge(hd.d); } } }
    audio.tick();
    updateLight(false);
  }

  function hintPos() {
    const w = activeWords()[0]; if (!w) return null;
    const c = w.gapCenter(Math.min(w.pairs - 1, 2));
    const k = cssPerBuf();
    return { x: (c.x - Math.round(cam.x)) * k, y: (c.y - Math.round(cam.y)) * k };
  }

  function render() {
    fitView();
    const T = state.time, bw = view.bw, bh = view.bh;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    const g = bg;
    g.fillStyle = '#14132a'; g.fillRect(0, 0, bw, bh);
    const lay = (img, p, dx = 0) => {
      const sx = Math.round(-(HOME.x + (cx - HOME.x) * p)) + dx, sy = Math.round(-(HOME.y + (cy - HOME.y) * p));
      g.drawImage(img, sx, sy); return { sx, sy };
    };
    const rs = state.restoreShown;
    lay(world.sky, 0.08);
    const farO = lay(world.far, 0.3);
    const midO = lay(world.mid, 0.6);
    // window lights on far and mid layers
    for (const w of world.windows) {
      if (w.layer === 'main') continue;
      const on = winOn(w, rs, T); if (!on) continue;
      const o = w.layer === 'far' ? farO : midO;
      g.fillStyle = w.layer === 'far' ? (w.tint < 0.5 ? '#b95739' : '#e98a43') : (w.tint < 0.3 ? '#f6c66a' : w.tint < 0.7 ? '#e98a43' : '#b95739');
      g.fillRect(w.x + o.sx, w.y + o.sy, w.w, w.h);
    }
    // a night train on the viaduct once the departures are back
    if (signs.board && signs.board.restored) {
      const period = 26, ph = (T % period) / period;
      const tx = Math.round(-140 + ph * (W + 300)), ty = 289;
      g.fillStyle = '#1b1a30'; g.fillRect(tx + midO.sx, ty + midO.sy, 130, 11);
      g.fillStyle = '#0e0d1d'; g.fillRect(tx + midO.sx, ty + 10 + midO.sy, 130, 1);
      for (let k = 4; k < 126; k += 6) { g.fillStyle = (k * 7) % 5 ? '#f6c66a' : '#e98a43'; g.fillRect(tx + k + midO.sx, ty + 3 + midO.sy, 4, 3); }
    }
    // main architecture (lit by the light field)
    g.drawImage(mainCanvas, -cx, -cy);
    // main windows
    for (const w of world.windows) {
      if (w.layer !== 'main') continue;
      const on = winOn(w, rs, T); if (!on) continue;
      g.drawImage(windowSprite(w), w.x - cx, w.y - cy);
    }
    // light cones under the street lamps
    for (const L of LAMPS) { const v = lampLevel(L); if (v > 0.5 || (v > 0 && Math.random() < v)) g.drawImage(CONE, L.x - 23 - cx, L.y + 2 - cy); }
    // signs and their glow
    for (const id in signs) {
      const S = signs[id];
      if (S.power > 0.3) { const L = S.def.light; const sp = S.restored ? GLOW.l : GLOW.m; if (S.power > 0.6 || Math.random() < S.power) g.drawImage(sp, L.x - (sp.width >> 1) - cx, L.y - (sp.height >> 1) - cy); }
      drawSign(g, S, -cx, -cy, T, state.sel && S.words.includes(state.sel.word) ? state.sel : null);
      for (const w of S.words) if (w.wrongFlash) {
        const i = w.wrongFlash.pair, a = w.pos[i], b = w.pos[i + 1];
        g.fillStyle = '#b95739';
        if (!w.vertical) { const mx = Math.round((a.x + a.w + b.x) / 2); for (let y = w.base - w.H; y <= w.base; y += 2) g.fillRect(mx - cx, y - cy, 1, 1); }
        else { const my = Math.round((a.y + a.h + b.y) / 2); for (let x = w.cx - 9; x <= w.cx + 9; x += 2) g.fillRect(x - cx, my - cy, 1, 1); }
      }
    }
    // squint: blur the active words to judge the rhythm of their greys
    if (state.squint && INPUT_STATES[state.s]) squintPass(g, cx, cy);
    // the restorer
    const fl = figure.walk > 0 && (Math.floor(figure.walk) & 1);
    const fig = rs > 0.05 ? (fl ? FIGS.bl : FIGS.al) : (fl ? FIGS.b : FIGS.a);
    g.drawImage(fig, Math.round(figure.x) - cx, STREET + 5 - 16 - cy);
    // the wet street: a broken, rippled reflection of everything above the kerb
    const axis = CURB + 1 - cy;
    if (axis < bh) {
      const rows = Math.min(bh - axis, axis);
      for (let r = 1; r < rows; r++) {
        const sy = axis - r, dy = axis + r;
        if (sy < 0) break;
        const wy = CURB + 1 + r;
        const streak = (Math.sin(wy * 1.7) + Math.sin(wy * 0.53 + 1.3)) > -0.2;
        const amp = Math.min(3, 0.4 + r * 0.025);
        const dx = Math.round(Math.sin(wy * 0.9 + T * 1.6) * amp);
        g.globalAlpha = (streak ? 0.42 : 0.16) * (0.35 + 0.65 * Math.min(1, rs * 1.6 + 0.25)) * Math.max(0, 1 - r / 170);
        g.drawImage(buf, 0, sy, bw, 1, dx, dy, bw, 1);
      }
      g.globalAlpha = 1;
    }
    // haze along the street
    const hx = Math.round((T * 3) % W);
    g.drawImage(HAZE, -cx - hx, 392 - cy); g.drawImage(HAZE, -cx - hx + W, 392 - cy);
    // foreground silhouettes
    const fgO = lay(world.fg, 1.1);
    for (const L of LAMPS) {
      const v = lampLevel(L);
      if (v > 0) { const x = L.x + fgO.sx, y = L.y + fgO.sy; if (v > 0.6 || Math.random() < v) { g.drawImage(GLOW.s, x - 10, y - 9); g.fillStyle = '#fff4d8'; g.fillRect(x - 2, y + 1, 5, 2); } }
    }
    // motes
    for (const m of motes) {
      if (m.life <= 0 || !m.max) continue;
      const a = Math.min(1, m.life / 0.8, (m.max - m.life) / 0.8);
      if (a < bayer(Math.round(m.x), Math.round(m.y))) continue;
      g.fillStyle = m.c ? '#fff4d8' : '#f6c66a'; g.fillRect(Math.round(m.x) - cx, Math.round(m.y) - cy, 1, 1);
    }
    if (vignette) g.drawImage(vignette, 0, 0);
    // blit at one integer scale
    g0.imageSmoothingEnabled = false;
    g0.drawImage(buf, 0, 0, bw, bh, 0, 0, bw * view.scale, bh * view.scale);
  }
  function winOn(w, rs, T) {
    let th = w.th;
    if (w.big) th = 0.66; else if (w.cinema != null) th = 0.06 + w.cinema * 0.012; else if (w.cinemaDoor || w.poster) th = 0.14;
    if (rs < th) return false;
    // switch-on flicker in the first moments after crossing the threshold
    const since = (rs - th) * 30;
    if (since < 1) return Math.sin(T * 40 + w.seed * 7) > 0.2 - since;
    return true;
  }
  let squintC = null;
  function squintPass(g, cx, cy) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const w of activeWords()) { const b = w.bounds(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    x0 -= 6; y0 -= 6; x1 += 6; y1 += 6;
    const w = x1 - x0, h = y1 - y0, sw = Math.max(1, Math.round(w / 3)), sh = Math.max(1, Math.round(h / 3));
    if (!squintC || squintC.width !== sw || squintC.height !== sh) squintC = makeCanvas(sw, sh);
    const sg = squintC.getContext('2d'); sg.imageSmoothingEnabled = true; sg.clearRect(0, 0, sw, sh);
    sg.drawImage(buf, x0 - cx, y0 - cy, w, h, 0, 0, sw, sh);
    g.save(); g.imageSmoothingEnabled = true;
    g.fillStyle = 'rgba(20,19,42,0.55)'; g.fillRect(x0 - cx, y0 - cy, w, h);
    g.globalAlpha = 0.95; g.drawImage(squintC, 0, 0, sw, sh, x0 - cx, y0 - cy, w, h);
    g.restore(); g.imageSmoothingEnabled = false;
  }

  // ---------- persistence: Continue Playing ----------
  function saveProgress() {
    const next = state.round + 1;
    if (next >= ROUNDS.length) return;
    try {
      ctx.game.progress.save('main', { state: { v: 1, round: next, score: state.score, stats: { s: state.streak, b: state.bestStreak, a: state.accSum, n: state.accN } }, label: 'Challenge ' + (next + 1) + ' of 10', percent: next / ROUNDS.length, stateSchemaVersion: 1 }).catch(() => { });
    } catch (e) { }
  }
  async function loadProgress() {
    try {
      if (!ctx.game || !ctx.game.progress) return null;
      const p = await Promise.race([ctx.game.progress.load('main'), new Promise(r => ctx.timeout(() => r(null), 2500))]);
      if (!p || p.resumeEligible !== true) return null;
      const s = p.state;
      if (!s || s.v !== 1 || !(s.round >= 1 && s.round < ROUNDS.length) || typeof s.score !== 'number') return null;
      return s;
    } catch (e) { return null; }
  }

  // ---------- boot ----------
  fitView();
  updateLight(true);
  // first frame: the city before the lettering arrives
  setupRoundsPlaceholder();
  function setupRoundsPlaceholder() { /* signs are built once fonts settle */ }
  render();
  ctx.markVisualReady && ctx.markVisualReady('city painted');
  plat('ready');

  await loadFonts(ctx);
  if (destroyed) return;
  fontsReady = true;
  const saved = await loadProgress();
  if (destroyed) return;
  if (saved) {
    resumed = saved;
    state.round = saved.round; state.score = saved.score; state.restore = saved.round / ROUNDS.length; state.restoreShown = state.restore;
    state.completed = saved.round; state.highest = saved.round + 1;
    if (saved.stats) { state.streak = saved.stats.s | 0; state.bestStreak = saved.stats.b | 0; state.accSum = +saved.stats.a || 0; state.accN = saved.stats.n | 0; }
    try { scoreTrack && scoreTrack.set(state.score); } catch (e) { }
    ui.score(state.score, '');
  }
  setupRound(state.round, { silent: true });
  ui.intro(resumed ? state.round : 0);
  ui.chapter(state.round);
  updateLight(true);

  if (DEV) window.__kt = { state, signs, setupRound, go, activeWords, cam, view, world, ROUNDS, enter, doCheck, nudge, select, nextRound, wordRestored, again, gameOver };

  const loopFn = dtMs => { if (destroyed) return; try { update(dtMs / 1000); render(); } catch (e) { if (!loopFn.err) { loopFn.err = 1; console.error(e); plat('error', { message: String(e && e.message || e) }); } } };
  if (ctx.game && ctx.game.loop) ctx.game.loop({ update: loopFn });
  else ctx.onFrame(loopFn);
}

// ---- 07_ui.js ----
// ---------- HUD: small, typographic, kept out of the artwork's way ----------
const ICON = {
  undo: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M5 3 1 7l4 4M1 7h9a4 4 0 0 1 0 8H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>',
  reset: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M13 8a5 5 0 1 1-2-4M11 1v3h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>',
  squint: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M1 8c2-3 4.5-4 7-4s5 1 7 4c-2 3-4.5 4-7 4s-5-1-7-4Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 8h8" stroke="currentColor" stroke-width="2.2"/></svg>',
  sound: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 6h3l4-3v10l-4-3H2Z" fill="currentColor"/><path d="M11 5c1.3 1.6 1.3 4.4 0 6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  mute: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 6h3l4-3v10l-4-3H2Z" fill="currentColor"/><path d="m11 6 4 4m0-4-4 4" stroke="currentColor" stroke-width="1.5"/></svg>',
};

function buildUI(ctx, H) {
  const root = ctx.createRoot({ className: 'kt-ui', layer: 'overlay', input: 'passthrough' });
  const css = `
  .kt-ui{font-family:"KT Grotesk",ui-sans-serif,system-ui,sans-serif;color:#f6c66a;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
  .kt-ui *{box-sizing:border-box}
  .kt-ui button{pointer-events:auto;font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation}
  .kt-top{position:absolute;left:16px;right:16px;top:calc(var(--plethora-content-safe-top,0px) + 12px);display:flex;justify-content:space-between;align-items:flex-start;transition:opacity .6s}
  .kt-brand .pl{display:block;font-size:8px;letter-spacing:.34em;color:#77718f;font-weight:700}
  .kt-brand .tt{display:block;font-family:"KT Serif",Georgia,serif;font-size:19px;letter-spacing:.07em;color:#f6c66a;line-height:1.15;text-shadow:0 0 12px rgba(233,138,67,.35)}
  .kt-chap{display:flex;gap:10px;align-items:flex-start}
  .kt-chap .c{text-align:right}
  .kt-chap .c .l{display:block;font-size:8px;letter-spacing:.3em;color:#77718f}
  .kt-chap .c .n{display:block;font-family:"KT Serif",Georgia,serif;font-size:15px;letter-spacing:.08em;color:#fbe3b0;line-height:1.3}
  .kt-ib{width:32px;height:32px;display:grid;place-items:center;background:rgba(20,19,42,.62);box-shadow:inset 0 0 0 1px #514767,0 2px 0 #0b0a18;color:#f6c66a}
  .kt-ib:active{transform:translateY(1px)}
  .kt-ib.on{background:#e98a43;color:#24243e;box-shadow:inset 0 0 0 1px #f6c66a,0 2px 0 #0b0a18}
  .kt-bot{position:absolute;left:0;right:0;bottom:calc(var(--plethora-content-safe-bottom,120px) + 8px);display:flex;flex-direction:column;align-items:center;gap:9px;padding:0 14px;transition:opacity .5s,transform .5s}
  .kt-cue{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;font-size:15px;color:#fbe3b0;text-align:center;min-height:20px;text-shadow:0 1px 0 #0b0a18,0 0 14px rgba(20,19,42,.9);transition:color .3s,opacity .3s;max-width:330px}
  .kt-cue.good{color:#f6c66a}.kt-cue.bad{color:#e98a43}.kt-cue.soft{color:#b4adc8}
  .kt-row{display:flex;gap:8px;align-items:center}
  .kt-btn{height:44px;min-width:48px;padding:0 14px;display:grid;place-items:center;background:rgba(20,19,42,.9);box-shadow:inset 0 0 0 1px #514767,0 3px 0 #0b0a18;font-size:16px;color:#f6c66a}
  .kt-btn:active{transform:translateY(2px);box-shadow:inset 0 0 0 1px #77718f,0 1px 0 #0b0a18}
  .kt-check{min-width:132px;font-size:11px;letter-spacing:.3em;font-weight:700;padding-left:18px}
  .kt-check .p{display:block;font-family:"KT Serif",Georgia,serif;letter-spacing:.12em;font-size:12px;font-weight:400;color:#b4adc8;margin-top:1px;line-height:1}
  .kt-check.ready{background:#e98a43;color:#24243e;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-check.ready .p{color:#24243e}
  .kt-meta{display:flex;align-items:center;gap:10px;width:100%;max-width:330px;justify-content:space-between}
  .kt-score{font-family:"KT Serif",Georgia,serif;font-size:17px;color:#fbe3b0;letter-spacing:.04em;min-width:64px;position:relative}
  .kt-score small{display:block;font-family:"KT Grotesk",sans-serif;font-size:7.5px;letter-spacing:.3em;color:#77718f}
  .kt-gain{position:absolute;left:0;top:-14px;font-size:11px;color:#f6c66a;opacity:0;transition:opacity .2s,transform .9s;font-family:"KT Grotesk",sans-serif;letter-spacing:.1em;white-space:nowrap}
  .kt-gain.show{opacity:1;transform:translateY(-8px)}
  .kt-pips{display:flex;gap:4px}
  .kt-pips i{width:6px;height:6px;background:#2c2a48;box-shadow:inset 0 0 0 1px #3a3654}
  .kt-pips i.d{background:#f6c66a;box-shadow:0 0 6px rgba(246,198,106,.6)}
  .kt-pips i.c{background:transparent;box-shadow:inset 0 0 0 1px #e98a43}
  .kt-tools{display:flex;gap:6px}
  .kt-banner{position:absolute;left:0;right:0;top:34%;text-align:center;font-family:"KT Serif",Georgia,serif;font-size:27px;color:#fff4d8;letter-spacing:.9em;opacity:0;transition:opacity .5s,letter-spacing 1.8s cubic-bezier(.2,.8,.2,1);text-shadow:0 0 18px rgba(233,138,67,.8),0 2px 0 #24243e}
  .kt-banner.show{opacity:1;letter-spacing:.22em}
  .kt-card{position:absolute;left:50%;transform:translate(-50%,12px);bottom:calc(var(--plethora-content-safe-bottom,120px) + 14px);width:min(320px,88%);padding:16px 18px 14px;background:rgba(20,19,42,.86);box-shadow:inset 0 0 0 1px #514767,0 4px 0 #0b0a18;opacity:0;transition:opacity .45s,transform .45s;pointer-events:none;text-align:center}
  .kt-card.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
  .kt-card .h{font-size:8.5px;letter-spacing:.32em;color:#77718f}
  .kt-card .t{font-family:"KT Serif",Georgia,serif;font-size:21px;color:#fbe3b0;letter-spacing:.06em;margin:6px 0 8px}
  .kt-card .s{font-size:11px;letter-spacing:.12em;color:#f6c66a;line-height:1.7}
  .kt-card .go{margin-top:12px;height:42px;width:100%;background:#e98a43;color:#24243e;font-size:11px;letter-spacing:.32em;font-weight:700;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-sum{position:absolute;left:50%;top:50%;transform:translate(-50%,-46%);width:min(330px,88%);padding:20px 20px 16px;background:rgba(20,19,42,.9);box-shadow:inset 0 0 0 1px #514767,0 4px 0 #0b0a18;opacity:0;transition:opacity .6s,transform .6s;pointer-events:none;text-align:center}
  .kt-sum.show{opacity:1;transform:translate(-50%,-50%);pointer-events:auto}
  .kt-sum .h{font-size:8.5px;letter-spacing:.32em;color:#77718f}
  .kt-sum .t{font-family:"KT Serif",Georgia,serif;font-size:24px;color:#fff4d8;letter-spacing:.08em;margin:8px 0 2px;line-height:1.15}
  .kt-sum .i{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;color:#b4adc8;font-size:13px;margin-bottom:12px}
  .kt-sum dl{display:grid;grid-template-columns:1fr auto;gap:5px 12px;margin:0 0 12px;text-align:left}
  .kt-sum dt{font-size:9px;letter-spacing:.26em;color:#77718f;align-self:center}
  .kt-sum dd{margin:0;font-family:"KT Serif",Georgia,serif;font-size:16px;color:#fbe3b0;text-align:right}
  .kt-sum .lb{font-size:10px;letter-spacing:.08em;color:#b4adc8;min-height:44px;line-height:1.6;border-top:1px solid #353452;padding-top:8px}
  .kt-sum .lb b{color:#f6c66a;font-weight:700}
  .kt-sum .go{margin-top:10px;height:44px;width:100%;background:#e98a43;color:#24243e;font-size:11px;letter-spacing:.32em;font-weight:700;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-intro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;transition:opacity .9s;padding-bottom:12%}
  .kt-intro.gone{opacity:0}
  .kt-intro .pl{font-size:9px;letter-spacing:.42em;color:#b4adc8}
  .kt-intro .tt{font-family:"KT Serif",Georgia,serif;font-size:50px;color:#fff4d8;letter-spacing:.5em;margin:10px 0 4px -.1em;text-shadow:0 0 24px rgba(233,138,67,.65),0 3px 0 #24243e;transition:letter-spacing 2.6s cubic-bezier(.2,.8,.2,1);white-space:nowrap}
  .kt-intro.kern .tt{letter-spacing:.06em}
  .kt-intro .st{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;font-size:16px;color:#fbe3b0}
  .kt-intro .go{margin-top:34px;font-size:10px;letter-spacing:.4em;color:#f6c66a;animation:ktp 2.2s ease-in-out infinite}
  .kt-intro .alt{display:none;margin-top:14px;font-size:9px;letter-spacing:.3em;color:#77718f;pointer-events:auto;padding:8px 12px}
  .kt-intro.resume .alt{display:block}
  @keyframes ktp{0%,100%{opacity:.35}50%{opacity:1}}
  .kt-hint{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border:1.5px solid #f6c66a;border-radius:50%;opacity:0;transition:opacity .4s;pointer-events:none;box-shadow:0 0 10px rgba(246,198,106,.6)}
  .kt-hint.show{opacity:1;animation:kth 1.4s ease-out infinite}
  @keyframes kth{0%{transform:scale(.6)}70%{transform:scale(1.1);opacity:.9}100%{transform:scale(1.2);opacity:0}}
  .kt-hide{opacity:0!important;pointer-events:none!important}
  .kt-hide *{pointer-events:none!important}
  `;
  const st = document.createElement('style'); st.textContent = css; root.appendChild(st);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  const top = el('div', 'kt-top');
  top.append(el('div', 'kt-brand', '<span class="pl">PLETHORA STUDIO</span><span class="tt">KERN THIS</span>'));
  const chap = el('div', 'kt-chap'); const chapTxt = el('div', 'c', '<span class="l">CHAPTER I</span><span class="n">01 / 10</span>');
  const muteB = el('button', 'kt-ib'); muteB.setAttribute('aria-label', 'Sound');
  chap.append(chapTxt, muteB); top.append(chap);

  const bot = el('div', 'kt-bot');
  const cue = el('div', 'kt-cue');
  const row = el('div', 'kt-row');
  const minus = el('button', 'kt-btn', '◀'), plus = el('button', 'kt-btn', '▶');
  minus.setAttribute('aria-label', 'Tighten'); plus.setAttribute('aria-label', 'Loosen');
  const check = el('button', 'kt-btn kt-check', 'CHECK<span class="p">select a gap</span>');
  row.append(minus, check, plus);
  const meta = el('div', 'kt-meta');
  const score = el('div', 'kt-score', '<small>SCORE</small><span class="v">0</span><span class="kt-gain"></span>');
  const pips = el('div', 'kt-pips'); for (let i = 0; i < 10; i++) pips.append(el('i'));
  const tools = el('div', 'kt-tools');
  const undoB = el('button', 'kt-ib', ICON.undo), resetB = el('button', 'kt-ib', ICON.reset), squintB = el('button', 'kt-ib', ICON.squint);
  undoB.setAttribute('aria-label', 'Undo'); resetB.setAttribute('aria-label', 'Reset word'); squintB.setAttribute('aria-label', 'Hold to squint');
  tools.append(squintB, undoB, resetB);
  meta.append(score, pips, tools);
  bot.append(cue, row, meta);

  const banner = el('div', 'kt-banner');
  const card = el('div', 'kt-card'); const sum = el('div', 'kt-sum');
  const intro = el('div', 'kt-intro', '<div class="pl">PLETHORA STUDIO</div><div class="tt">KERN THIS</div><div class="st">The City That Lost Its Spacing</div><div class="go">TAP TO ENTER</div><button class="alt">START OVER</button>');
  const hint = el('div', 'kt-hint');
  root.append(top, bot, banner, card, sum, hint, intro);

  // ---- wiring ----
  ctx.listen(check, 'click', () => H.onCheck());
  ctx.listen(undoB, 'click', () => H.onUndo());
  ctx.listen(resetB, 'click', () => H.onReset());
  ctx.listen(muteB, 'click', () => H.onMute());
  ctx.listen(intro.querySelector('.alt'), 'click', e => { e.stopPropagation(); H.onFresh(); });
  // nudge buttons repeat while held
  let rep = null;
  const stopRep = () => { rep = null; };
  for (const [b, d] of [[minus, -1], [plus, 1]]) {
    ctx.listen(b, 'pointerdown', e => { e.preventDefault(); H.onNudge(d); rep = { d, t: 0, acc: 0 }; });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) ctx.listen(b, ev, stopRep);
  }
  ctx.listen(squintB, 'pointerdown', e => { e.preventDefault(); squintB.classList.add('on'); H.onSquint(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) ctx.listen(squintB, ev, () => { squintB.classList.remove('on'); H.onSquint(false); });

  let cardGo = null;
  const api = {
    held() { return rep; },
    cue(t, tone) { cue.textContent = t || ''; cue.className = 'kt-cue' + (tone ? ' ' + tone : ''); },
    setMuted(m) { muteB.innerHTML = m ? ICON.mute : ICON.sound; muteB.classList.toggle('on', false); },
    setAxis(v) { minus.textContent = v ? '▲' : '◀'; plus.textContent = v ? '▼' : '▶'; },
    chapter(r) { chapTxt.querySelector('.n').textContent = String(r + 1).padStart(2, '0') + ' / 10'; [...pips.children].forEach((p, i) => { p.className = i < r ? 'd' : i === r ? 'c' : ''; }); },
    score(v, gain) {
      score.querySelector('.v').textContent = String(v);
      const g = score.querySelector('.kt-gain');
      if (gain) { g.textContent = gain; g.classList.remove('show'); void g.offsetWidth; g.classList.add('show'); ctx.timeout(() => g.classList.remove('show'), 1100); }
    },
    banner(t) { banner.textContent = t; banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show'); ctx.timeout(() => banner.classList.remove('show'), 2600); },
    hint(p) { if (!p) { hint.classList.remove('show'); return; } hint.style.left = p.x + 'px'; hint.style.top = p.y + 'px'; hint.classList.add('show'); },
    intro(resumeRound) {
      intro.classList.toggle('resume', resumeRound > 0);
      intro.querySelector('.go').textContent = resumeRound > 0 ? 'TAP TO CONTINUE · ' + String(resumeRound + 1).padStart(2, '0') + ' / 10' : 'TAP TO ENTER';
      ctx.timeout(() => intro.classList.add('kern'), 60);
    },
    levelCard(r, pts, acc, streak, pace, last) {
      card.innerHTML = `<div class="h">CHALLENGE ${String(r + 1).padStart(2, '0')} · RESTORED</div><div class="t">${pts} points</div><div class="s">accuracy ${acc}% · streak ${streak}${pace ? ' · pace +' + pace : ''}</div><button class="go">${last ? 'SEE THE CITY' : 'NEXT SIGN'}</button>`;
      if (cardGo) cardGo();
      cardGo = ctx.listen(card.querySelector('.go'), 'click', e => { e.stopPropagation(); H.onNext(); });
      card.classList.add('show');
    },
    summary(s) {
      sum.innerHTML = `<div class="h">CHAPTER I · COMPLETE</div><div class="t">The Old Cinema District<br>is lit again</div><div class="i">Every word back in rhythm.</div>
      <dl><dt>SCORE</dt><dd>${s.score}</dd><dt>ACCURACY</dt><dd>${s.accuracy}%</dd><dt>CHALLENGES</dt><dd>${s.completed} / 10</dd><dt>BEST STREAK</dt><dd>${s.bestStreak}</dd><dt>HIGHEST CHAPTER</dt><dd>I · ${String(s.highest).padStart(2, '0')}</dd></dl>
      <div class="lb"></div><button class="go">WALK AGAIN</button>`;
      ctx.listen(sum.querySelector('.go'), 'click', () => H.onAgain());
      sum.classList.add('show');
    },
    board(b) {
      const lb = sum.querySelector('.lb'); if (!lb) return;
      if (b.status === 'saving') lb.textContent = 'Saving your score…';
      else if (b.status === 'failed') lb.textContent = 'Score not saved this time. Your restoration still counts here.';
      else {
        let html = b.best ? '<b>New personal best.</b><br>' : 'Score saved.<br>';
        const rows = b.lb && (b.lb.rows || b.lb.entries) || [];
        if (rows.length) html += rows.slice(0, 3).map((r, i) => `${i + 1}. ${(r.username || r.displayName || r.name || 'restorer')} · ${r.value != null ? r.value : r.score}`).join('<br>');
        if (b.lb && b.lb.viewerRank) html += `<br>Your rank: <b>#${b.lb.viewerRank}</b>`;
        lb.innerHTML = html;
      }
    },
    state(s, gs) {
      const playing = s === 'PUZZLE_ACTIVE' || s === 'PAIR_SELECTED' || s === 'LETTER_ADJUSTMENT' || s === 'CHECKING' || s === 'FEEDBACK';
      bot.classList.toggle('kt-hide', !(playing || s === 'WORD_RESTORED' || s === 'ENVIRONMENT_REVEAL'));
      row.classList.toggle('kt-hide', !playing);
      tools.classList.toggle('kt-hide', !playing);
      top.classList.toggle('kt-hide', s === 'INTRO');
      if (s !== 'INTRO') intro.classList.add('gone');
      else intro.classList.remove('gone');
      if (s !== 'LEVEL_COMPLETE') card.classList.remove('show');
      if (s !== 'GAME_OVER') sum.classList.remove('show');
      const sel = gs.sel;
      check.classList.toggle('ready', !!sel && !sel.word.locked[sel.pair]);
      check.querySelector('.p').textContent = sel ? sel.word.text[sel.pair] + ' · ' + sel.word.text[sel.pair + 1] : 'select a gap';
      if (s === 'ENVIRONMENT_REVEAL') api.cue('');
    },
  };
  return api;
}

// ---- 08_entry.js ----
// ---------- entry ----------
window.plethoraBit = {
  meta: { title: 'KERN THIS', runtime: 'plethora-bit@2', tags: ['puzzle', 'typography', 'pixel-art'], permissions: ['audio', 'haptics', 'storage'] },
  async init(ctx) { await startGame(ctx); },
};

})();
