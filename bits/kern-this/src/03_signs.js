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
