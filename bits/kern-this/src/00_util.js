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
