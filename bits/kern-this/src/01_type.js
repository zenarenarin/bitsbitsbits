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
