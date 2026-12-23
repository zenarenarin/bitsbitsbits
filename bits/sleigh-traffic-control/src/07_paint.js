// The painted town: one still picture per street, built in slices so the game never hitches.
// Everything solid is painted inside the outlines a sleigh can hit (02_town). The rest is scenery.
//
// Light: the street is lit from within, so walls that face it are warm and walls that face us are cool. Houses near us
// are dusk-dark and frame the sky; the far end of the street is the brightest. Colour is laid in flat, clean fields.
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mixc = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// Small pictures drawn once and reused come from the runtime's own sprite helper; STUDIO.sprite is set when the game starts.
const STUDIO = { sprite: null };
function sprite(w, h, frames, draw) { const s = STUDIO.sprite({ width: w, height: h, frames, maxSize: 512, anchor: 'topLeft', draw }), out = []; for (let f = 0; f < frames; f++) out.push(s.canvas(f)); return out; }
let _glow = {};
function glowSprite(color) {
  if (_glow[color]) return _glow[color];
  const k = hex(color); return (_glow[color] = sprite(96, 96, 1, g => { const r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  r.addColorStop(0, rgba(k, 0.8)); r.addColorStop(0.15, rgba(k, 0.42)); r.addColorStop(0.4, rgba(k, 0.14)); r.addColorStop(0.7, rgba(k, 0.035)); r.addColorStop(1, rgba(k, 0));
  g.fillStyle = r; g.fillRect(0, 0, 96, 96); })[0]);
}
function glow(g, x, y, r, a, color) { g.globalAlpha = a; g.drawImage(glowSprite(color || '#ffb45a'), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }
function poly(g, p, fill) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
function stroke(g, pts, color, w) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
const vgrad = (g, y0, y1, stops) => { const r = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) r.addColorStop(t, c); return r; };
const wq = (w, u0, y0, u1, y1) => [w.at(u0, y0), w.at(u1, y0), w.at(u1, y1), w.at(u0, y1)];
// A closed shape through points, with every corner rounded away.
function blob(g, p, fill) { const n = p.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(p[n - 1], p[0]); g.beginPath(); g.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const e = m(p[i], p[(i + 1) % n]); g.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); } g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }

// A dry brush: a handful of bristles that start and lift off at different moments.
function brush(g, a, b, th, color, r) { const n = 6, L = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; g.strokeStyle = color; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const o = (i / (n - 1) - 0.5) * th, t0 = r() * 0.22, t1 = 1 - r() * 0.32, bow = (r() - 0.5) * th * 0.3; g.lineWidth = th / n * r.range(0.8, 1.7); g.beginPath(); g.moveTo(lerp(a[0], b[0], t0) + nx * o, lerp(a[1], b[1], t0) + ny * o); g.quadraticCurveTo((a[0] + b[0]) / 2 + nx * (o + bow), (a[1] + b[1]) / 2 + ny * (o + bow), lerp(a[0], b[0], t1) + nx * o, lerp(a[1], b[1], t1) + ny * o); g.stroke(); } g.lineCap = 'butt'; }

const NIGHT = [36, 34, 74], LAMP = [246, 172, 96], INK = [26, 20, 40];
// How far down the street something stands decides how much night, lamplight and haze it takes.
function mood(z) { const t = clamp((z - 16) / 30, 0, 1); return { t, n: lerp(0.58, 0.18, t), haze: clamp((z - 40) / 70, 0, 0.6) }; }
const snowTone = n => ({ hi: mixc([240, 233, 228], [112, 134, 184], n), mid: mixc([192, 205, 228], [82, 103, 157], n), lo: mixc([139, 158, 198], [56, 73, 124], n) });

function* paintSky(g, v, seed, out) {
  const w = 120, hh = clamp(Math.round(w * (v.y1 - v.y0) / (v.x1 - v.x0)), 60, 360), c = sized(out.scratch, w, hh), q = c.getContext('2d'), im = q.createImageData(w, hh), d = im.data;
  const stops = [[0, [17, 25, 53]], [0.3, [24, 38, 76]], [0.55, [39, 62, 106]], [0.76, [74, 98, 140]], [0.9, [140, 132, 154]], [1, [206, 160, 138]]], sx = (seed % 97) * 3.1;
  for (let j = 0; j < hh; j++) {
    const y = lerp(v.y0, v.y1, j / hh), t = clamp((y + 100) / 600, 0, 1);
    let k = 0; while (k < stops.length - 2 && stops[k + 1][0] < t) k++;
    const b = mixc(stops[k][1], stops[k + 1][1], clamp((t - stops[k][0]) / (stops[k + 1][0] - stops[k][0]), 0, 1));
    for (let i = 0; i < w; i++) {
      // Two long, quiet banks of cloud with a definite edge, a shade lighter than the sky behind them.
      const x = lerp(v.x0, v.x1, i / w), n = fbm(x * 0.0032 + sx + y * 0.0012, y * 0.0125 + 3, 3), a = smooth01((n - 0.47) / 0.12) * 0.6 + smooth01((n - 0.58) / 0.1) * 0.4, e = a * (0.35 + 0.65 * smooth01((y + 60) / 330));
      const o = (j * w + i) * 4, gr = (hash2(i, j) - 0.5) * 1.6; d[o] = b[0] + e * 15 + gr; d[o + 1] = b[1] + e * 17 + gr; d[o + 2] = b[2] + e * 22 + gr; d[o + 3] = 255;
    }
    if (j % 40 === 39) yield;
  }
  q.putImageData(im, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
  // Stars, placed rather than scattered: none closer than its neighbours allow, a few loose clusters, a handful bright.
  const r = makeRng(seed + 5), W = v.x1 - v.x0, H0 = 372 - v.y0, want = Math.round(W * H0 / 1500), put = []; out.stars = [];
  // The sky behind the title and the score is left empty.
  const under = (x, y) => v.head && x > v.head[0] && x < v.head[2] && y > v.head[1] && y < v.head[3];
  const star = (x, y, s, a, col) => { if (under(x, y)) return; g.globalAlpha = a * (1 - 0.85 * smooth01((y - 150) / 220)); g.fillStyle = col; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); put.push([x, y]); };
  for (let i = 0, tries = 0; i < want && tries < want * 14; tries++) {
    const x = v.x0 + r() * W, y = v.y0 + Math.pow(r(), 1.15) * H0; if (under(x, y) || put.some(p => Math.abs(p[0] - x) < 15 && Math.abs(p[1] - y) < 15)) continue; i++;
    const big = i % 9 === 0; star(x, y, big ? 1.15 : r.range(0.42, 0.75), big ? 0.95 : r.range(0.45, 0.8), r.chance(0.3) ? '#ffe0ab' : '#e9edf7');
    if (big && y < 230 && out.stars.length < 9) out.stars.push([x, y]);
    if (i % 13 === 0) for (let k = 0; k < 4; k++) star(x + r.range(-12, 12), y + r.range(-9, 9), r.range(0.36, 0.55), 0.6, '#e9edf7');
  }
  g.globalAlpha = 1;
}

// The rest of the town, seen through cold air: flat shapes, paler with distance, never solid.
function paintDistance(g, v, r) {
  const roofs = (y, col, lo, hi, w0, w1) => { g.fillStyle = col; g.beginPath(); g.moveTo(v.x0, 520); let x = v.x0; while (x < v.x1) { const w = r.range(w0, w1), t = y - r.range(lo, hi); g.lineTo(x, t + w * 0.55); g.lineTo(x + w / 2, t); g.lineTo(x + w, t + w * 0.55); x += w; } g.lineTo(v.x1, 520); g.fill(); };
  const spire = (x, w, top, col) => { const sh = lerp(505, top, 0.5); g.fillStyle = col; g.beginPath(); g.moveTo(x - w / 2, 510); g.lineTo(x - w / 2, sh); g.lineTo(x - w * 0.62, sh); g.lineTo(x, top); g.lineTo(x + w * 0.62, sh); g.lineTo(x + w / 2, sh); g.lineTo(x + w / 2, 510); g.fill(); };
  const a = vgrad(g, 350, 505, [[0, 'rgb(84,106,150)'], [0.55, 'rgb(112,122,158)'], [1, 'rgb(190,152,146)']]), b = vgrad(g, 370, 505, [[0, 'rgb(62,84,130)'], [0.5, 'rgb(84,98,142)'], [1, 'rgb(170,130,130)']]);
  roofs(452, a, 0, 16, 16, 30); spire(140, 11, 384, a); spire(262, 13, 372, a); spire(284, 8, 402, a);
  spire(168, 17, 352, b); spire(186, 9, 398, b); spire(152, 8, 404, b); roofs(476, b, 0, 16, 18, 32);
  const q = g.createRadialGradient(200, 500, 0, 200, 500, 170); q.addColorStop(0, 'rgba(255,196,128,.62)'); q.addColorStop(0.5, 'rgba(236,160,112,.2)'); q.addColorStop(1, 'rgba(220,140,110,0)'); g.fillStyle = q; g.fillRect(30, 330, 340, 190);
}

// Snow lying between two points: a low, soft-topped drift, lighter above than below.
function snowCap(g, p, q, h, r, S) {
  const L = hypot(q[0] - p[0], q[1] - p[1]) || 1, n = clamp(Math.round(L / (h * 3.2)), 2, 9), top = []; let nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L; if (ny > 0) { nx = -nx; ny = -ny; }
  for (let i = 0; i <= n; i++) { const t = i / n, k = (i === 0 || i === n ? 0.35 : r.range(0.72, 1.08)) * h; top.push([lerp(p[0], q[0], t) + nx * k, lerp(p[1], q[1], t) + ny * k]); }
  g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(top[0][0], top[0][1]);
  for (let i = 0; i < n; i++) g.quadraticCurveTo(top[i][0], top[i][1], (top[i][0] + top[i + 1][0]) / 2, (top[i][1] + top[i + 1][1]) / 2);
  g.lineTo(top[n][0], top[n][1]); g.lineTo(q[0], q[1]); g.closePath();
  const gr = g.createLinearGradient(p[0] + nx * h, p[1] + ny * h, p[0], p[1]); gr.addColorStop(0, rgb(S.hi)); gr.addColorStop(0.5, rgb(S.mid)); gr.addColorStop(1, rgb(S.lo)); g.fillStyle = gr; g.fill();
}

// ---- Houses --------------------------------------------------------------------------------------
// Local colours. wall, trim (frames, bargeboards), accent (shutters, doors).
const PAINTS = [
  { k: 'plaster', wall: '#c8924c', trim: '#6b3f2a', accent: '#3f6468' }, { k: 'brick', wall: '#a8553d', trim: '#e2cfae', accent: '#4a3040' },
  { k: 'timber', wall: '#d9b684', trim: '#54332a', accent: '#8c3b38' }, { k: 'plaster', wall: '#8a3b43', trim: '#e0c9a6', accent: '#33525f' },
  { k: 'timber', wall: '#b9744a', trim: '#452b2a', accent: '#40616a' }, { k: 'stone', wall: '#a58e78', trim: '#54444a', accent: '#8a4038' },
  { k: 'brick', wall: '#8f5a3c', trim: '#dcc49c', accent: '#7c3438' }, { k: 'timber', wall: '#c9a06a', trim: '#4e3128', accent: '#4c6b62' }
];
function paintWindow(g, w, u, y, uw, uh, lit, o) {
  const e = uh * 0.075, shape = m => { if (!o.arch) return wq(w, u - uw / 2 - m, y - m, u + uw / 2 + m, y + uh + m); const p = [w.at(u - uw / 2 - m, y - m), w.at(u + uw / 2 + m, y - m)]; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; p.push(w.at(u + Math.cos(a) * (uw / 2 + m), y + uh * 0.66 + Math.sin(a) * (uh * 0.34 + m))); } return p; };
  const a = w.at(u - uw / 2, y), b = w.at(u + uw / 2, y), c = w.at(u, y + uh), px = Math.abs(b[0] - a[0]), M = o.m;
  poly(g, shape(e), rgb(o.trim));
  if (lit) poly(g, shape(0), vgrad(g, c[1], a[1], [[0, rgb(mixc([226, 142, 66], NIGHT, M.n * 0.2))], [0.55, rgb(mixc([246, 184, 92], NIGHT, M.n * 0.12))], [1, rgb(mixc([252, 208, 124], NIGHT, M.n * 0.1))]]));
  else { poly(g, shape(0), rgb(mixc([44, 66, 104], NIGHT, M.n * 0.5))); poly(g, [w.at(u - uw * 0.42, y + uh * 0.36), w.at(u + uw * 0.06, y + uh * 0.92), w.at(u - uw * 0.42, y + uh * 0.92)], 'rgba(150,178,216,.2)'); }
  if (px > 2.2) { const bar = rgb(lit ? mixc(o.trim, [92, 48, 26], 0.55) : o.trim), t = Math.max(0.4, px * 0.075); stroke(g, [w.at(u, y), w.at(u, y + uh * 0.98)], bar, t); stroke(g, [w.at(u - uw / 2, y + uh * 0.6), w.at(u + uw / 2, y + uh * 0.6)], bar, t); }
  if (o.shutter && px > 3) for (const s of [-1, 1]) { const x0 = u + s * (uw / 2 + e * 1.2), x1 = u + s * (uw / 2 + uw * 0.42); poly(g, wq(w, x0, y - e, x1, y + uh + e), rgb(o.shutter)); stroke(g, [w.at(x0, y + uh * 0.5), w.at(x1, y + uh * 0.5)], rgba(INK, 0.28), 0.5); }
  if (px > 3 && !o.noSill) { const s0 = w.at(u - uw * 0.62, y - e * 1.5), s1 = w.at(u + uw * 0.62, y - e * 1.5); snowCap(g, s0, s1, Math.max(0.8, uh * w.px * 0.09), o.r, o.S); }
}
// One face of a building. `street` is true for the face that looks into the lamplit street.
function paintFace(g, w, o, r) {
  const { m: M, top, paint: P, street, outline } = o, wall = hex(P.wall), n = street ? M.n * 0.62 : M.n, ys = w.at(0, top)[1], yb = 505, lift = street ? 0.2 + 0.14 * M.t : 0.07 + 0.12 * M.t;
  const up = mixc(mixc(wall, NIGHT, Math.min(0.72, n + 0.13)), LAMP, 0), mid = mixc(mixc(wall, NIGHT, n), LAMP, lift * 0.4), low = mixc(mixc(wall, NIGHT, n * 0.7), LAMP, lift * 1.3), trim = mixc(hex(P.trim), NIGHT, n * 0.86), S = snowTone(n);
  g.save(); poly(g, outline); g.clip(); poly(g, outline, vgrad(g, ys - 20, yb, [[0, rgb(up)], [0.5, rgb(mid)], [1, rgb(low)]]));
  const storey = o.storey, floors = Math.floor(top / storey), cw = w.w / o.cols, px = w.px;
  // Each material has one quiet way of showing itself.
  const over = top + (o.gable || 0), cools = rgba([70, 52, 116], 0.17), warms = rgba(mixc(wall, [255, 214, 150], 0.55), 0.16), dabs = clamp(Math.round(w.w * over / storey / 1.1), 8, 34);
  for (let i = 0; i < dabs; i++) { const u = r.range(-0.1, 0.8) * w.w, y = r() * over, l = w.w * r.range(0.22, 0.6), hi = r() < 0.25 + 0.5 * (1 - y / over); brush(g, w.at(u, y), w.at(u + l, y + r.range(-0.12, 0.12)), px * r.range(0.35, 0.95), hi ? warms : cools, r); }
  if (P.k === 'plaster' || P.k === 'timber') { /* the brush alone */ }
  else { const rh = P.k === 'brick' ? 0.2 : 0.42, bw = P.k === 'brick' ? 0.42 : 0.8, ink = rgba(INK, P.k === 'brick' ? 0.2 : 0.17), lw = Math.max(0.35, px * 0.026); for (let i = 0; i < 9; i++) { const u0 = r() * w.w, y0 = Math.floor(r() * top / rh) * rh; for (let j = 0; j < 3; j++) for (let k = 0; k < 3 - (j % 2); k++) { const u = u0 + (k + (j % 2) * 0.5) * bw, y = y0 + j * rh; if (P.k === 'brick') stroke(g, [w.at(u, y), w.at(u + bw * 0.8, y)], ink, lw * 1.3); else { poly(g, wq(w, u, y, u + bw * 0.92, y + rh * 0.88), rgba(i % 2 ? INK : [255, 226, 190], i % 2 ? 0.1 : 0.07)); } } } }
  const beam = rgb(trim), bt = Math.max(0.7, px * 0.17);
  if (P.k === 'timber') {
    for (let f = 1; f <= floors + 1; f++) stroke(g, [w.at(0, f * storey), w.at(w.w, f * storey)], beam, bt);
    for (let c = 0; c <= o.cols; c++) stroke(g, [w.at(c * cw, storey), w.at(c * cw, top + 12)], beam, bt * (c === 0 || c === o.cols ? 1.5 : 0.9));
    for (let f = 2; f <= floors; f += 2) for (const c of o.cols > 1 ? [0, o.cols - 1] : [0]) { const s = c === 0, a = s ? c * cw : (c + 1) * cw, b = s ? (c + 0.26) * cw : (c + 0.74) * cw; stroke(g, [w.at(a, f * storey - storey * 0.62), w.at(b, f * storey)], beam, bt * 0.8); }
  } else {
    // A string course at every other floor, and dressed corners on brick and stone.
    for (let f = 2; f <= floors; f += 2) stroke(g, [w.at(0, f * storey), w.at(w.w, f * storey)], rgba(trim, 0.55), Math.max(0.6, px * 0.1));
    if (P.k !== 'plaster') for (let y = 0.2, i = 0; y < top; y += 0.42, i++) for (const s of [0, 1]) { const k = (i % 2 ? 0.34 : 0.2); poly(g, s ? wq(w, w.w - k, y, w.w, y + 0.34) : wq(w, 0, y, k, y + 0.34), rgba(P.k === 'brick' ? trim : mixc(wall, [255, 232, 200], 0.4), 0.42)); }
  }
  // Shade gathers under the eaves and on the side away from the street.
  const e0 = w.at(0, top), e1 = w.at(w.w, top), near = o.near, sh = g.createLinearGradient(near > 0 ? e0[0] : e1[0], 0, near > 0 ? e1[0] : e0[0], 0); sh.addColorStop(0, rgba(INK, street ? 0.1 : 0.3)); sh.addColorStop(0.75, rgba(INK, 0)); poly(g, outline, sh);
  if (!o.gable) poly(g, wq(w, -1, top - storey * 0.17, w.w + 1, top + 2), rgba(INK, 0.34));
  g.restore();
  const wo = { m: M, trim: P.k === 'timber' ? trim : mixc(trim, wall, 0.12), S, r, arch: o.arch, shutter: o.shutter ? mixc(hex(P.accent), NIGHT, n * 0.85) : null };
  for (let f = 1; f < floors + 1; f++) { const y = f * storey + storey * 0.22, uh = storey * 0.54; if (y + uh > top - storey * 0.08) break; for (let c = 0; c < o.cols; c++) paintWindow(g, w, (c + 0.5) * cw, y, Math.min(cw * (o.shutter ? 0.36 : 0.44), uh * 0.72), uh, r.chance(o.lit), wo); }
  if (o.balcony) { const f = Math.max(2, floors - 1), y = f * storey + storey * 0.1, u0 = w.w * 0.12, u1 = w.w * 0.88, h = storey * 0.32, ir = rgb(mixc([40, 34, 52], NIGHT, n * 0.5)); poly(g, wq(w, u0, y - 0.13, u1, y), ir); stroke(g, [w.at(u0, y + h), w.at(u1, y + h)], ir, Math.max(0.7, px * 0.07)); for (let i = 0; i <= 10; i++) { const u = lerp(u0, u1, i / 10); stroke(g, [w.at(u, y), w.at(u, y + h)], ir, Math.max(0.35, px * 0.03)); } snowCap(g, w.at(u0, y + h), w.at(u1, y + h), Math.max(0.8, px * 0.1), r, S); }
}
function paintChimney(g, c, r, M) {
  const S = snowTone(M.n * 0.6);
  for (const [w, k] of [[c.cn, 0], [c.cf, 1]]) {
    const n = k ? M.n * 0.7 : M.n * 0.45, b = mixc(mixc([164, 84, 62], NIGHT, n), LAMP, k ? 0 : 0.14), y0 = c.foot, y1 = c.head; poly(g, wq(w, 0, y0, w.w, y1), rgb(b));
    for (let i = 1; i < 6; i++) { const y = lerp(y0, y1, i / 6); stroke(g, [w.at(w.w * (i % 2 ? 0.08 : 0.4), y), w.at(w.w * (i % 2 ? 0.55 : 0.92), y)], rgba(INK, 0.3), 0.55); }
    const e = w.w * 0.13, t = (y1 - y0) * 0.1; poly(g, wq(w, -e, y1 - t * 1.4, w.w + e, y1), rgb(mixc(b, [236, 206, 170], 0.32)));
  }
  snowCap(g, c.cn.at(-c.cw * 0.1, c.head), c.cn.at(c.cw * 1.1, c.head), 2, r, S); snowCap(g, c.cf.at(-c.cw * 0.13, c.head), c.cf.at(c.cw * 1.13, c.head), 2.4, r, S);
}
// A whole slope under one sheet of snow. R(t, q): t along the ridge, q from ridge 0 to eaves 1. A patch or two of slate shows.
function paintRoof(g, R, len, r, M, warm, bare) {
  const n = M.n * (warm ? 0.7 : 0.95), S = snowTone(n), a = R(len / 2, 0), b = R(len / 2, 1), gr = g.createLinearGradient(a[0], a[1], b[0], b[1]);
  gr.addColorStop(0, rgb(S.hi)); gr.addColorStop(0.45, rgb(S.mid)); gr.addColorStop(1, rgb(mixc(S.lo, LAMP, warm ? 0.12 : 0))); const edge = [R(0, 0), R(len, 0), R(len, 1.02), R(0, 1.02)]; poly(g, edge, gr);
  g.save(); poly(g, edge); g.clip();
  // One long shadow where the drift has settled, and the brush drawn along the slope.
  blob(g, [R(-len * 0.1, 0.62), R(len * 0.3, 0.5), R(len * 0.62, 0.66), R(len * 1.1, 0.52), R(len * 1.1, 1.2), R(-len * 0.1, 1.2)], rgba(S.lo, 0.42));
  const depth = hypot(b[0] - a[0], b[1] - a[1]); for (let i = 0; i < bare; i++) { const q = r.range(0.06, 0.98), u = r.range(-0.1, 0.7) * len, l = len * r.range(0.25, 0.55); brush(g, R(u, q), R(u + l, q + r.range(-0.04, 0.05)), depth * r.range(0.05, 0.12), rgba(r() < 1 - q ? S.hi : S.lo, 0.2), r); }
  g.restore();
}
function paintHouse(g, L, h, seed) {
  const r = makeRng(seed + Math.round(h.spec.sx * 13)), P = PAINTS[(Math.abs(Math.round(h.spec.sx * 7)) + seed * 3) % PAINTS.length], M = mood(h.z), px = h.px, wide = h.w * px, F = (u, y) => h.front.at(u, y), storey = r.range(2.15, 2.5);
  h.front.px = px; h.flank.px = px; const S = snowTone(M.n), fw = Math.abs(h.flank.at(h.d, 0)[0] - h.flank.at(0, 0)[0]);
  const cols = wide > 46 ? 3 : wide > 25 ? 2 : 1, arch = P.k === 'stone' || r.chance(0.3), shutter = !arch && P.k !== 'timber' && r.chance(0.6), trim = mixc(hex(P.trim), NIGHT, M.n * 0.86), base = { m: M, paint: P, storey, arch };
  paintFace(g, h.flank, { ...base, top: h.eave, cols: fw > 26 ? 3 : fw > 13 ? 2 : 1, lit: 0.42, street: true, near: h.near, outline: h.flankPoly }, r);
  const front = { ...base, top: h.eave, cols, lit: h.far ? 0.5 : lerp(0.36, 0.52, M.t), near: h.near, shutter, balcony: !h.far && wide > 34 && r.chance(0.4) };
  if (h.broad) {
    paintFace(g, h.front, { ...front, outline: h.frontPoly }, r); if (!h.far) paintChimney(g, h.chimney, r, M);
    paintRoof(g, h.roofAt, h.w, r, M, false, h.far ? 3 : 12);
    if (!h.far) for (const u of cols > 2 ? [0.3, 0.7] : [0.5]) {
      const b = h.roofAt(h.w * u, 0.84), W = wide * 0.105, T = b[1] - (h.roofAt(0, 1)[1] - h.roofAt(0, 0)[1]) * 0.36, w = { w: 1, px: 1, at: (q, y) => [b[0] + q, b[1] - y] }, wl = mixc(hex(P.wall), NIGHT, M.n * 0.9);
      poly(g, [[b[0] + W, b[1]], [b[0] + W, T], [b[0] + W * 2, T + W * 0.5], [b[0] + W * 1.5, b[1]]], rgba(S.lo, 0.8)); poly(g, [[b[0] - W, b[1]], [b[0] - W, T], [b[0], T - W * 1.05], [b[0] + W, T], [b[0] + W, b[1]]], rgb(wl));
      paintWindow(g, w, 0, (b[1] - T) * 0.14, W * 1.05, (b[1] - T) * 0.74, r.chance(0.7), { m: M, trim, S, r, noSill: true });
      snowCap(g, [b[0] - W * 1.35, T + W * 0.36], [b[0], T - W * 1.12], W * 0.5, r, S); snowCap(g, [b[0], T - W * 1.12], [b[0] + W * 1.35, T + W * 0.36], W * 0.5, r, S);
    }
    const a = F(0, h.eave), c = F(h.w, h.eave), t = wide * 0.022 + 0.5; stroke(g, [[a[0] - 1, a[1] + t], [c[0] + 1, c[1] + t]], rgb(mixc(trim, NIGHT, 0.2)), t * 2); snowCap(g, [a[0] - 1.6, a[1] + 0.4], [c[0] + 1.6, c[1] + 0.4], wide * 0.045 + 0.6, r, { hi: S.mid, mid: S.mid, lo: S.lo });
  } else {
    paintRoof(g, h.roofAt, h.d, r, M, true, h.far ? 2 : 8); if (!h.far) paintChimney(g, h.chimney, r, M);
    paintFace(g, h.front, { ...front, gable: h.rise, outline: h.frontPoly }, r);
    const at = (u, k) => F(h.w * u, h.eave + h.rise * k), beam = rgb(trim), bt = Math.max(0.7, px * 0.17);
    g.save(); poly(g, h.frontPoly); g.clip(); { const a = F(0, h.eave), b = F(h.w / 2, h.ridge), c = F(h.w, h.eave), d = wide * 0.085; poly(g, [[a[0] - 4, a[1] - 8], [b[0], b[1] - 8], [c[0] + 4, c[1] - 8], [c[0] + 4, c[1] + d * 1.2], [b[0], b[1] + d * 2.3], [a[0] - 4, a[1] + d * 1.2]], rgba(INK, 0.32)); }
    if (P.k === 'timber') { stroke(g, [at(0, 0), at(1, 0)], beam, bt * 1.4); stroke(g, [at(0.1, 0.5), at(0.9, 0.5)], beam, bt); for (const s of [0.24, 0.76]) stroke(g, [at(s, 0), at(s, 0.5)], beam, bt); stroke(g, [at(0.5, 0.5), at(0.5, 1)], beam, bt); }
    else if (!h.far) stroke(g, [at(0, 0), at(1, 0)], rgba(trim, 0.6), bt * 0.9);
    g.restore();
    if (!h.far) paintWindow(g, h.front, h.w / 2, h.eave + h.rise * 0.12, h.w * 0.2, h.rise * 0.27, r.chance(0.7), { m: M, trim: P.k === 'timber' ? trim : mixc(trim, hex(P.wall), 0.12), S, r, arch: P.k !== 'timber' });
    // Bargeboards under a lip of snow; the slope turned from the street stays in shade.
    const e = h.w * 0.07, A = F(-e, h.eave - h.rise * 0.13), B = F(h.w / 2, h.ridge), C = F(h.w + e, h.eave - h.rise * 0.13), t = Math.max(0.9, wide * 0.042), lit = { hi: S.hi, mid: S.mid, lo: S.lo }, dim = { hi: S.mid, mid: mixc(S.mid, S.lo, 0.6), lo: S.lo };
    g.lineCap = 'butt'; g.lineJoin = 'miter'; stroke(g, [[A[0], A[1] + t * 0.4], [B[0], B[1] + t * 0.7], [C[0], C[1] + t * 0.4]], rgb(mixc(trim, NIGHT, 0.12)), t * 1.1);
    snowCap(g, B, h.ridgeAt(h.d), t * 0.8, r, dim); snowCap(g, A, B, t * 1.05, r, h.side > 0 ? dim : lit); snowCap(g, B, C, t * 1.05, r, h.side > 0 ? lit : dim);
  }
  // A lantern on the corner of some houses.
  if (!h.far && wide > 30 && r.chance(0.5)) { const y = worldY(452, h.z), p = F(h.near < 0 ? 0 : h.w, Math.max(1, y)), s = 1.5 + 1.5 * (1 - M.t), x = p[0] + h.near * s * 1.6; stroke(g, [[p[0], p[1] - s * 2], [x, p[1] - s * 2]], rgb([40, 32, 50]), 0.8); poly(g, [[x - s * 0.7, p[1]], [x + s * 0.7, p[1]], [x + s, p[1] - s * 1.7], [x - s, p[1] - s * 1.7]], '#fbd08a'); poly(g, [[x - s * 1.2, p[1] - s * 1.7], [x + s * 1.2, p[1] - s * 1.7], [x, p[1] - s * 2.6]], rgb([40, 32, 50])); L.push([x, p[1] - s, s * 8, 0.4, 1]); }
  if (M.haze > 0) { const c = vgrad(g, 380, 505, [[0, `rgba(104,114,150,${M.haze})`], [1, `rgba(226,170,130,${M.haze})`]]); for (const p of [h.flankPoly, h.roofPoly, h.frontPoly]) poly(g, p, c); }
}

function paintTower(g, L, t, seed) {
  const r = makeRng(seed + 77 + Math.round(t.spec.sx)), W = t.w, st = t.spec.style || 0, H = t.shaft, band = 4.4, px = VIEW.f / t.z, M = mood(t.z), stone = hex(r.pick(['#8f8594', '#a08f86', '#87909a'])), S = snowTone(M.n * 0.9), trim = mixc([74, 62, 78], NIGHT, M.n * 0.6); t.front.px = t.flank.px = px;
  const face = (w, street) => {
    const n = street ? M.n * 0.66 : M.n * 1.02, y0 = w.at(0, H)[1]; poly(g, wq(w, 0, 0, W, H), vgrad(g, y0, 505, [[0, rgb(mixc(stone, NIGHT, n + 0.08))], [0.6, rgb(mixc(mixc(stone, NIGHT, n), LAMP, street ? 0.12 : 0.04))], [1, rgb(mixc(mixc(stone, NIGHT, n * 0.8), LAMP, street ? 0.36 : 0.2))]]));
    g.save(); poly(g, wq(w, 0, 0, W, H)); g.clip(); for (let i = 0; i < 34; i++) { const y = r() * H, u = r.range(-0.1, 0.7) * W; brush(g, w.at(u, y), w.at(u + W * r.range(0.25, 0.6), y), px * r.range(0.4, 1), r.chance(0.5) ? 'rgba(70,56,120,.15)' : 'rgba(255,226,200,.1)', r); }
    for (let i = 0; i < 14; i++) { const y = Math.floor(r() * H / 0.55) * 0.55, u = r() * 0.8; poly(g, wq(w, W * u, y, W * (u + 0.18), y + 0.5), i % 2 ? rgba(INK, 0.1) : 'rgba(255,232,210,.08)'); }
    const x0 = w.at(0, 0)[0], x1 = w.at(W, 0)[0], sh = g.createLinearGradient(t.near > 0 ? x0 : x1, 0, t.near > 0 ? x1 : x0, 0); sh.addColorStop(0, rgba(INK, street ? 0.08 : 0.32)); sh.addColorStop(0.8, rgba(INK, 0)); g.fillStyle = sh; g.fillRect(0, 0, 400, 520); g.restore();
    for (let y = H; y > 3; y -= band) { poly(g, wq(w, -0.05 * W, y - 0.42, 1.05 * W, y), rgb(mixc(mixc(stone, [255, 236, 214], 0.22), NIGHT, n))); if (y < H) { const a = w.at(-0.05 * W, y), b = w.at(1.05 * W, y); snowCap(g, a, b, 1.5, r, snowTone(n)); } }
  };
  face(t.flank, true); face(t.front, false);
  for (const [w, k] of [[t.flank, 0], [t.front, 1]]) { const o = { m: M, trim, S, r, arch: true, noSill: true }; for (const u of [0.3, 0.7]) paintWindow(g, w, W * u, H - band * 0.84, W * 0.23, band * 0.6, true, o); for (let y = H - band * 2; y > 2; y -= band) if (!(k && st === 0 && y > H - band * 2.1)) paintWindow(g, w, W * 0.5, y + band * 0.2, W * 0.2, band * 0.5, r.chance(0.5), o); }
  if (st === 0) {
    const c = t.front.at(W / 2, H - band * 1.52), e = t.front.at(W * 0.86, H - band * 1.5), R = band * px * 0.32, sx = Math.abs(e[0] - c[0]) / (W * 0.36 * px);
    g.save(); g.translate(c[0], c[1]); g.scale(sx, 1); g.fillStyle = rgb(trim); g.beginPath(); g.arc(0, 0, R * 1.16, 0, TAU); g.fill(); g.fillStyle = '#f6d79c'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.fillStyle = 'rgba(222,150,84,.35)'; g.beginPath(); g.arc(0, 0, R, 0.2, Math.PI - 0.2); g.fill();
    for (let i = 0; i < 12; i++) { const a = TAU * i / 12; stroke(g, [[Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78], [Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92]], '#5a3a30', 0.6); }
    g.lineCap = 'round'; stroke(g, [[0, 0], [-R * 0.18, -R * 0.5]], '#3c2630', 1.2); stroke(g, [[0, 0], [-R * 0.34, -R * 0.68]], '#3c2630', 0.8); g.restore();
  }
  const pin = p => { const x = p.base[0], y = p.base[1], tx = p.tip[0], ty = p.tip[1]; poly(g, [[x - p.w, y], [tx, ty], [x + p.w, y]], rgb(mixc([92, 100, 134], NIGHT, M.n * 0.7))); poly(g, [[x, y], [tx, ty], [x + p.w, y]], rgb(mixc(S.mid, NIGHT, 0.12))); };
  pin(t.pins[2]);
  // The spire: two clean copper facets, snow lying on the lee side.
  const n = t.near, c0 = t.corner(-n, -1, H, 0.9), c1 = t.corner(n, -1, H, 0.9), c2 = t.corner(n, 1, H, 0.9), ap = t.apex, cu = [84, 116, 134];
  const facet = (a, b, k) => { const col = mixc(cu, NIGHT, k); poly(g, [a, b, ap], vgrad(g, ap[1], a[1], [[0, rgb(mixc(col, NIGHT, 0.2))], [1, rgb(col)]])); g.save(); g.clip(); for (let i = 1; i < 7; i++) { const q = i / 7, p = [lerp(ap[0], a[0], q), lerp(ap[1], a[1], q)], e = [lerp(ap[0], b[0], q), lerp(ap[1], b[1], q)]; stroke(g, [p, e], rgba(INK, 0.22), 0.7); } g.restore(); };
  facet(c1, c2, M.n * 0.45); facet(c0, c1, M.n * 0.95);
  const on = (a, b, u, q) => [lerp(ap[0], lerp(a[0], b[0], u), q), lerp(ap[1], lerp(a[1], b[1], u), q)];
  blob(g, [on(c0, c1, 0.05, 1), on(c0, c1, 0.1, 0.62), on(c0, c1, 0.2, 0.2), on(c0, c1, 0.5, 0.12), on(c0, c1, 0.42, 0.42), on(c0, c1, 0.62, 0.66), on(c0, c1, 0.46, 0.84), on(c0, c1, 0.6, 1)], vgrad(g, ap[1], c0[1], [[0, rgb(S.hi)], [1, rgb(S.mid)]]));
  snowCap(g, c1, c2, 1.9, r, S); snowCap(g, c0, c1, 2.3, r, S); pin(t.pins[0]); pin(t.pins[1]);
  stroke(g, [ap, [ap[0], ap[1] - 6]], '#b08a52', 0.9); g.fillStyle = '#f0c987'; g.beginPath(); g.arc(ap[0], ap[1] - 6.4, 1.2, 0, TAU); g.fill();
}
function paintBridge(g, L, b, seed) {
  const r = makeRng(seed + 3), M = mood(b.z), S = snowTone(M.n * 0.9), stone = mixc([148, 134, 140], NIGHT, M.n);
  poly(g, b.poly, vgrad(g, b.deckTop, b.deckBottom + 34, [[0, rgb(stone)], [1, rgb(mixc(stone, LAMP, 0.2))]]));
  g.save(); g.clip(); for (let i = 0; i < 9; i++) { const x = r.range(b.x0, b.x1), y = b.deckTop + r.range(4, 34); poly(g, [[x, y], [x + 9, y], [x + 9, y + 4], [x, y + 4]], i % 2 ? rgba(INK, 0.1) : 'rgba(255,232,210,.08)'); } g.restore();
  g.beginPath(); for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; g.lineTo(b.mid + Math.cos(a) * b.half, b.deckBottom + b.half * 0.62 - Math.sin(a) * b.half * 0.62); } g.strokeStyle = rgb(mixc(stone, [255, 236, 214], 0.25)); g.lineWidth = 2; g.stroke();
  for (let i = -2; i <= 2; i++) { const x = b.mid + i * b.half * 0.32, w = { w: 1, px: 1, at: (u, y) => [x + u, b.deckTop + 15 - y] }; paintWindow(g, w, 0, 2.5, 4, 8, i % 2 === 0, { m: M, trim: mixc([74, 62, 78], NIGHT, 0.3), S, r, arch: true, noSill: true }); }
  const x0 = b.x0 + 13, x1 = b.x1 - 13; g.beginPath(); g.moveTo(x0, b.deckTop + 1); g.quadraticCurveTo(b.mid, b.deckTop - 8, x1, b.deckTop + 1); g.quadraticCurveTo(b.mid, b.deckTop - 1.5, x0, b.deckTop + 1); g.fillStyle = rgb(S.hi); g.fill();
}

// A fir: tiers of drooping boughs, each with its own shade, snow resting on some of them.
function paintFir(g, x, y, H, r, o) {
  const n = o.tiers || 6, lean = r.range(-0.03, 0.03), dark = o.dark, light = o.light, snow = o.snow;
  poly(g, [[x - H * 0.022, y], [x + H * 0.022, y], [x + H * 0.012, y - H * 0.2], [x - H * 0.012, y - H * 0.2]], rgb(mixc([74, 48, 48], NIGHT, 0.4)));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), yb = y - H * (0.1 + 0.68 * t), top = Math.max(y - H, yb - H * 0.32), w = H * lerp(0.29, 0.085, Math.pow(t, 0.85)), cx = x + lean * H * t, m = 6, under = [];
    for (let k = 0; k <= m; k++) { const u = k / m * 2 - 1, tip = k % 2 === 0; under.push([cx + u * w * (tip ? 1.02 : 0.86), yb + (tip ? H * 0.03 * r.range(0.6, 1.3) : -H * 0.025) - Math.abs(u) * -H * 0.022]); }
    const path = () => { g.beginPath(); g.moveTo(cx, top); g.quadraticCurveTo(cx - w * 0.3, lerp(top, yb, 0.62), under[0][0], under[0][1]); for (let k = 1; k <= m; k++) { const a = under[k - 1], b = under[k]; g.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) + H * 0.012, b[0], b[1]); } g.quadraticCurveTo(cx + w * 0.3, lerp(top, yb, 0.62), cx, top); g.closePath(); };
    path(); g.fillStyle = rgb(mixc(dark, light, 0.12 + 0.5 * t)); g.fill();
    g.save(); path(); g.clip();
    poly(g, [[cx + o.lit * w * 0.15, top], [cx + o.lit * w * 1.3, yb + H * 0.06], [cx + o.lit * w * 0.3, yb + H * 0.06]], rgba(light, 0.5));
    for (let k = 0; k < 4; k++) { const u = -0.7 + k * 0.45 + r.range(-0.08, 0.08); stroke(g, [[cx + u * w * 0.35, lerp(top, yb, 0.5)], [cx + u * w * 0.86, yb]], rgba(mixc(dark, INK, 0.4), 0.35), H * 0.008); }
    if (snow && r.chance(0.86)) for (const s of [-1, 1]) if (r.chance(0.8)) { const a = r.range(0.42, 0.62); blob(g, [[cx, top], [cx + s * w * 0.42, lerp(top, yb, 0.62)], [cx + s * w * 1.05, yb + H * 0.012], [cx + s * w * 0.72, yb - H * 0.012], [cx + s * w * a, yb - H * 0.05], [cx + s * w * 0.12, lerp(top, yb, 0.66)]], rgb(s === o.lit ? snow.hi : snow.mid)); }
    g.restore();
  }
}
// The town's tree, standing where the street ends: the one bright thing low in the picture.
function paintTownTree(g, L, r) {
  const x = 200, y = 512, H = 112; const q = g.createRadialGradient(x, y - H * 0.42, 0, x, y - H * 0.42, H * 0.75); q.addColorStop(0, 'rgba(255,204,132,.36)'); q.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = q; g.fillRect(x - H, y - H * 1.3, H * 2, H * 1.6);
  paintFir(g, x, y, H, r, { tiers: 7, dark: [38, 76, 88], light: [98, 142, 138], snow: null, lit: 1 });
  // Lights hung in swags, tier by tier.
  for (let i = 0; i < 7; i++) { const t = (i + 0.7) / 7.4, w = H * 0.255 * t, cy = y - H + H * 0.9 * t, m = 2 + i; for (let k = 0; k <= m; k++) { const u = k / m * 2 - 1 + (i % 2 ? 0 : 0.5 / m); if (Math.abs(u) > 1) continue; g.fillStyle = (k + i) % 4 === 0 ? '#f2a07a' : '#ffe3a4'; g.beginPath(); g.arc(x + u * w * 0.9, cy + (1 - u * u) * H * 0.022, 0.85, 0, TAU); g.fill(); } }
  const s = y - H - 2; g.fillStyle = '#ffe7b0'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, k = i % 2 ? 1.2 : i % 4 === 0 ? 6.4 : 3.4; g.lineTo(x + Math.cos(a) * k, s + Math.sin(a) * k); } g.fill(); L.push([x, s, 17, 0.55, 1]);
}
// The snowbank in front of the town. The controls sit on it, so it is broad, dark and quiet.
function paintBank(g, v, r) {
  const y = v.bank, crest = x => y + Math.sin(x * 0.011 + 0.9) * 3.4 + Math.sin(x * 0.027) * 1.6 + 5 * Math.exp(-Math.pow((x - 200) / 70, 2)) - 7 * smooth01((Math.abs(x - 200) - 120) / 90), S = { hi: [150, 170, 210], mid: [104, 126, 174], lo: [66, 86, 134] };
  const firs = [[-6, 104, 1], [30, 62, 1], [408, 112, -1], [371, 66, -1]]; if (v.x0 < -60) for (let x = -64, i = 0; x > v.x0 - 30; x -= r.range(48, 92), i++) firs.push([x, r.range(74, 128), 1]); if (v.x1 > 460) for (let x = 466; x < v.x1 + 30; x += r.range(48, 92)) firs.push([x, r.range(74, 128), -1]);
  firs.sort((a, b) => b[1] - a[1]); for (const [x, H, lit] of firs) paintFir(g, x, crest(x) + 7, H, r, { tiers: H > 80 ? 7 : 5, dark: [24, 50, 72], light: [58, 98, 116], snow: S, lit });
  const path = d => { g.beginPath(); g.moveTo(v.x0, v.y1); for (let x = v.x0; x <= v.x1 + 6; x += 6) g.lineTo(x, crest(x) + d); g.lineTo(v.x1, v.y1); g.closePath(); };
  path(0); g.fillStyle = vgrad(g, y - 8, v.y1, [[0, '#93a9d6'], [0.05, '#6f88bd'], [1, '#6f88bd']]); g.fill();
  // The lit crest, then the bank's own shadow, with an edge you could trace.
  g.beginPath(); g.moveTo(v.x0, v.y1); for (let x = v.x0; x <= v.x1 + 6; x += 6) g.lineTo(x, crest(x) + 6.5 + Math.sin(x * 0.031 + 2) * 2.6 + Math.sin(x * 0.012) * 2.4); g.lineTo(v.x1, v.y1); g.closePath(); g.fillStyle = vgrad(g, y, v.y1, [[0, '#33477c'], [0.12, '#283968'], [0.4, '#21305a'], [1, '#1b274b']]); g.fill();
  g.save(); path(0); g.clip(); const q = g.createRadialGradient(200, y - 6, 0, 200, y - 6, 130); q.addColorStop(0, 'rgba(255,190,128,.5)'); q.addColorStop(1, 'rgba(255,180,120,0)'); g.save(); g.translate(0, y); g.scale(1, 0.13); g.translate(0, -y); g.fillStyle = q; g.fillRect(0, y - 200, 400, 420); g.restore();
  // Two long drifts lower down, barely lighter than the bank.
  const low = v.y1 - y; for (const [k, a] of [[0.66, 0.16], [0.84, 0.13]]) { g.beginPath(); g.moveTo(v.x0, v.y1); for (let x = v.x0; x <= v.x1 + 8; x += 8) g.lineTo(x, y + low * k + Math.sin(x * 0.009 + k * 9) * low * 0.035); g.lineTo(v.x1, v.y1); g.fillStyle = `rgba(92,118,172,${a})`; g.fill(); }
  g.restore();
}

// Setting a canvas's size also wipes it.
function sized(c, w, h) { c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
// out.canvas takes the picture; out.scratch is a small working surface for the clouds.
function* paintScene(town, v, scale, out) {
  const c = sized(out.canvas, (v.x1 - v.x0) * scale, (v.y1 - v.y0) * scale), g = c.getContext('2d'), seed = town.spec.seed, r = makeRng(seed + 1), L = [];
  g.setTransform(scale, 0, 0, scale, -v.x0 * scale, -v.y0 * scale); g.lineJoin = 'round';
  yield* paintSky(g, v, seed, out); yield; paintDistance(g, v, r); yield;
  const items = town.solids.map(s => ({ z: s.z, paint: () => (s.kind === 'house' ? paintHouse(g, L, s, seed) : s.kind === 'tower' ? paintTower(g, L, s, seed) : paintBridge(g, L, s, seed)) }));
  // Houses beyond the edges of the plane, for wide screens.
  for (const side of [1, -1]) { let x = -34, i = 0; const rr = makeRng(seed + 40 + side); while (x > v.x0 - 8 && -x < 1400) { const X = side > 0 ? x : 400 - x, h = makeHouse(H(side, X, rr.range(110, 250) - i * 8, rr.range(66, 86), 17.5 - Math.min(2, i * 0.3), { yaw: 0.5, pitch: rr.range(0.8, 1.05), ct: 0.2, broad: true })); items.push({ z: h.z, paint: () => paintHouse(g, L, h, seed + i) }); x -= rr.range(58, 74); i++; } }
  items.push({ z: 44, paint: () => paintTownTree(g, L, r) });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) { it.paint(); yield; }
  paintBank(g, v, r); yield;
  out.lamps = L.filter(l => l[4]); out.view = v; return out;
}
