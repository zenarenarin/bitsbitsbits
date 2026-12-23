// The painted world: one still picture per town, built in slices so the game never hitches.
// Light: warm windows and lamps low in the street, a cold high moon from the upper right.
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mixc = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const _glow = {};
function glowSprite(color) {
  if (_glow[color]) return _glow[color];
  const c = sheet(96, 96), g = c.getContext('2d'), r = g.createRadialGradient(48, 48, 0, 48, 48, 48), k = hex(color);
  r.addColorStop(0, rgba(k, 0.95)); r.addColorStop(0.12, rgba(k, 0.55)); r.addColorStop(0.35, rgba(k, 0.17)); r.addColorStop(0.7, rgba(k, 0.035)); r.addColorStop(1, rgba(k, 0));
  g.fillStyle = r; g.fillRect(0, 0, 96, 96); return (_glow[color] = c);
}
function glow(g, x, y, r, a, color) { g.globalAlpha = a; g.drawImage(glowSprite(color || '#ffb45a'), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }
function poly(g, p, fill) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
function stroke(g, pts, color, w) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
const vgrad = (g, y0, y1, stops) => { const r = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) r.addColorStop(t, c); return r; };
const wq = (w, u0, y0, u1, y1) => [w.at(u0, y0), w.at(u1, y0), w.at(u1, y1), w.at(u0, y1)];

function* paintSky(g, v, seed) {
  const w = 150, h = Math.round(w * (v.y1 - v.y0) / (v.x1 - v.x0) * 1) || 1, hh = clamp(h, 60, 420), c = sheet(w, hh), q = c.getContext('2d'), im = q.createImageData(w, hh), d = im.data;
  const stops = [[0, [4, 8, 15]], [0.3, [7, 19, 29]], [0.56, [17, 36, 46]], [0.76, [40, 50, 57]], [0.9, [92, 68, 54]], [1, [146, 86, 48]]];
  const sx = (seed % 97) * 3.1;
  for (let j = 0; j < hh; j++) {
    const y = lerp(v.y0, v.y1, j / hh), t = clamp((y + 110) / 610, 0, 1);
    let k = 0; while (k < stops.length - 2 && stops[k + 1][0] < t) k++;
    const m = clamp((t - stops[k][0]) / (stops[k + 1][0] - stops[k][0]), 0, 1), b = mixc(stops[k][1], stops[k + 1][1], m);
    for (let i = 0; i < w; i++) {
      const x = lerp(v.x0, v.x1, i / w), dx = (x - 205) / 230, core = Math.exp(-dx * dx);
      const n = fbm(x * 0.0075 + sx, y * 0.017 + 3, 5), n2 = fbm(x * 0.02 + sx, y * 0.05 + 40, 4);
      const low = smooth01((y - 170) / 300), cloud = smooth01((n - 0.44) / 0.3);
      // Clouds are slate above and catch the town's fire from beneath.
      const fire = core * low * (0.35 + 0.65 * smooth01((n2 - 0.38) / 0.35));
      let r = b[0] * (0.45 + 0.55 * core), gg = b[1] * (0.66 + 0.34 * core), bb = b[2] * (0.8 + 0.2 * core);
      r += cloud * (18 + 92 * fire); gg += cloud * (22 + 40 * fire); bb += cloud * (25 + 8 * fire);
      r += 46 * fire * low; gg += 20 * fire * low;
      const o = (j * w + i) * 4, gr = (hash2(i, j) - 0.5) * 3; d[o] = clamp(r + gr, 0, 255); d[o + 1] = clamp(gg + gr, 0, 255); d[o + 2] = clamp(bb + gr, 0, 255); d[o + 3] = 255;
    }
    if (j % 24 === 23) yield;
  }
  q.putImageData(im, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
  // Stars: a drift of gold dust from upper left to right, thinning towards the horizon.
  const r = makeRng(seed + 5), area = (v.x1 - v.x0) * (430 - v.y0), count = Math.round(area / 42);
  const cols = ['#fff3d6', '#ffdf9f', '#f7c06a', '#cfe0ea', '#ffe9bf'];
  for (let i = 0; i < count; i++) {
    if (i % 900 === 899) { g.getImageData(0, 0, 1, 1); yield; }
    const x = r.range(v.x0, v.x1), y = v.y0 + Math.pow(r(), 1.25) * (430 - v.y0), band = Math.exp(-Math.pow((y - 60 - (x - 100) * 0.42) / 70, 2));
    const den = 0.1 + 0.55 * smooth01((fbm(x * 0.014 + 7, y * 0.014, 3) - 0.42) / 0.26) + band * 0.6;
    if (r() > den) continue;
    const s = Math.pow(r(), 7), a = (0.28 + 0.6 * r()) * (1 - 0.72 * smooth01((y - 200) / 220)) * (0.75 + band * 0.4);
    g.globalAlpha = a; g.fillStyle = r.pick(cols); const z = 0.32 + s * 0.85; g.beginPath(); g.arc(x, y, z, 0, TAU); g.fill();
    if (s > 0.55) glow(g, x, y, 5 + s * 5, a * 0.5, '#ffd08a');
  }
  g.globalAlpha = 1;
}

// A hazy cathedral far beyond the end of the street. Scenery, and painted to look it.
function paintFarSpires(g, r) {
  const spire = (x, base, w, top, col, lit) => {
    const sh = lerp(base, top, 0.52), hw = w / 2;
    g.fillStyle = col; g.beginPath(); g.moveTo(x - hw, base); g.lineTo(x - hw, sh); g.lineTo(x - hw * 0.8, sh); g.lineTo(x - w * 0.05, top); g.lineTo(x, top - w * 0.5); g.lineTo(x + w * 0.05, top); g.lineTo(x + hw * 0.8, sh); g.lineTo(x + hw, sh); g.lineTo(x + hw, base); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * hw * 1.12, sh + 3); g.lineTo(x + s * hw * 0.92, sh - w * 0.95); g.lineTo(x + s * hw * 0.66, sh + 3); g.fill(); }
    if (lit) { g.fillStyle = 'rgba(255,190,110,.5)'; for (let y = sh + 8; y < base - 20; y += 13) for (const s of [-0.22, 0.22]) if (r.chance(0.5)) g.fillRect(x + s * w - 0.6, y, 1.2, 4.2); }
  };
  const layer = (col0, col1, list, lit) => { const c = vgrad(g, 310, 500, [[0, col0], [0.7, col1], [1, 'rgba(150,96,62,.0)']]); for (const s of list) spire(s[0], 505, s[1], s[2], c, lit); g.fillStyle = c; };
  layer('rgba(44,52,59,.75)', 'rgba(104,76,60,.7)', [[128, 9, 372], [146, 7, 392], [262, 10, 366], [281, 8, 384], [236, 6, 398]], false);
  layer('rgba(25,37,46,.93)', 'rgba(78,60,54,.9)', [[176, 17, 318], [197, 11, 364], [216, 15, 336], [160, 8, 382], [233, 8, 388]], true);
  g.fillStyle = vgrad(g, 380, 505, [[0, 'rgba(66,54,52,.55)'], [1, 'rgba(120,80,56,0)']]); poly(g, [[158, 505], [158, 412], [170, 398], [222, 398], [236, 412], [236, 505]]); g.fill();
}

function paintGround(g, v, r) {
  const b = v.y1; g.fillStyle = vgrad(g, 500, b, [[0, '#6d5145'], [0.05, '#4e4a4e'], [0.2, '#34424f'], [0.6, '#1d2c39'], [1, '#101b26']]); g.fillRect(v.x0, 500, v.x1 - v.x0, b - 500);
  // Drifts, tracks and footprints, all in street perspective.
  const G = (X, Z) => project(X, 0, Z);
  for (let i = 0; i < 260; i++) { const Z = 5 + Math.pow(r(), 1.8) * 60, X = r.range(-9, 9), p = G(X, Z), s = 14 / Z; g.fillStyle = r.chance(0.5) ? `rgba(150,176,194,${0.05 + 0.08 * r()})` : `rgba(8,16,26,${0.07 + 0.1 * r()})`; g.beginPath(); g.ellipse(p[0], p[1], r.range(4, 20) * s, r.range(0.6, 2) * s, 0, 0, TAU); g.fill(); }
  g.lineCap = 'round';
  for (const X of [-1.7, -0.9, 0.7, 1.5]) for (let Z = 3.4; Z < 60; Z *= 1.07) { const a = G(X + Math.sin(Z * 0.35 + X) * 0.18, Z), c = G(X + Math.sin(Z * 1.07 * 0.35 + X) * 0.18, Z * 1.07); stroke(g, [a, c], 'rgba(9,17,27,.42)', 16 / Z); stroke(g, [[a[0] + 5 / Z, a[1] - 5 / Z], [c[0] + 5 / Z, c[1] - 5 / Z]], 'rgba(160,184,200,.10)', 5 / Z); }
}

// A lying drift of snow between two points: flat below, lumpy above, lit from the upper right.
function snowCap(g, p, q, h, r, dim) {
  const n = Math.max(3, Math.min(12, Math.round(hypot(q[0] - p[0], q[1] - p[1]) / (h * 1.6)))), top = [], L = hypot(q[0] - p[0], q[1] - p[1]) || 1;
  let nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L; if (ny > 0) { nx = -nx; ny = -ny; }
  for (let i = 0; i <= n; i++) { const t = i / n, k = (i === 0 || i === n ? 0.25 : 0.55 + 0.75 * r()) * h; top.push([lerp(p[0], q[0], t) + nx * k, lerp(p[1], q[1], t) + ny * k - k * 0.25]); }
  g.beginPath(); g.moveTo(p[0], p[1] + h * 0.15); g.lineTo(top[0][0], top[0][1]);
  for (let i = 0; i < n; i++) { const m = [(top[i][0] + top[i + 1][0]) / 2, (top[i][1] + top[i + 1][1]) / 2]; g.quadraticCurveTo(top[i][0], top[i][1], m[0], m[1]); }
  g.lineTo(top[n][0], top[n][1]); g.lineTo(q[0], q[1] + h * 0.15); g.closePath();
  const a = dim || 1, gr = g.createLinearGradient(p[0] + nx * h * 1.3, p[1] + ny * h * 1.3, p[0], p[1]); gr.addColorStop(0, rgb(mixc([20, 32, 44], [205, 220, 229], a))); gr.addColorStop(0.45, rgb(mixc([20, 32, 44], [138, 164, 181], a))); gr.addColorStop(1, rgb(mixc([16, 26, 36], [62, 84, 102], a)));
  g.fillStyle = gr; g.fill();
}

// ---- Buildings ---------------------------------------------------------------------------------
const PLASTER = ['#37332f', '#3a3029', '#2c353a', '#40372a', '#332b28', '#2f3536'];
function paintWindow(g, L, w, u, y, uw, uh, lit, arch, r) {
  const o = 0.055 * uh, q = wq(w, u - uw / 2, y, u + uw / 2, y + uh), px = Math.abs(q[1][0] - q[0][0]), ph = Math.abs(q[0][1] - q[3][1]);
  const shape = (e) => { if (!arch) return wq(w, u - uw / 2 - e, y - e, u + uw / 2 + e, y + uh + e); const p = [w.at(u - uw / 2 - e, y - e), w.at(u + uw / 2 + e, y - e)]; for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; p.push(w.at(u + Math.cos(a) * (uw / 2 + e), y + uh * 0.72 + Math.sin(a) * (uh * 0.28 + e))); } return p; };
  poly(g, shape(o * 1.5), '#0c0b0c');
  const cx = (q[0][0] + q[1][0]) / 2, cy = (q[0][1] + q[3][1]) / 2;
  if (lit > 0) {
    const gr = g.createRadialGradient(cx, cy + ph * 0.18, 0, cx, cy, Math.max(px, ph) * 0.75); gr.addColorStop(0, lit > 0.7 ? '#ffdc94' : '#e9a24c'); gr.addColorStop(0.45, lit > 0.7 ? '#ee9f42' : '#b8692a'); gr.addColorStop(1, lit > 0.7 ? '#8c431a' : '#5c2c14');
    poly(g, shape(0), gr);
    L.push([cx, cy, Math.max(px, ph) * (1.5 + lit), 0.13 + 0.17 * lit]);
  } else { poly(g, shape(0), '#101b24'); g.globalAlpha = 0.5; poly(g, wq(w, u - uw * 0.4, y + uh * 0.5, u, y + uh * 0.9), '#2a4152'); g.globalAlpha = 1; }
  const lw = Math.max(0.28, px * 0.07);
  for (const k of [-0.17, 0.17]) stroke(g, [w.at(u + uw * k, y), w.at(u + uw * k, y + uh * (arch ? 0.95 : 1))], 'rgba(18,11,8,.85)', lw);
  for (const k of [0.33, 0.66]) stroke(g, [w.at(u - uw / 2, y + uh * k), w.at(u + uw / 2, y + uh * k)], 'rgba(18,11,8,.85)', lw);
  if (px > 2.4) snowCap(g, w.at(u - uw * 0.68, y - o * 2.6), w.at(u + uw * 0.68, y - o * 2.6), Math.max(0.7, ph * 0.11), r, 0.8);
}
function paintWall(g, L, w, h, r, o) {
  const top = o.top, face = wq(w, 0, 0, w.w, top), ys = w.at(0, top)[1], yb = w.at(0, 0)[1];
  const base = o.base, cool = mixc(base, [10, 18, 26], o.shade), warm = mixc(base, [122, 70, 34], 0.42);
  g.save(); poly(g, o.outline || face); g.clip();
  g.fillStyle = vgrad(g, ys - 40, yb, [[0, rgb(mixc(cool, [8, 14, 20], 0.25))], [0.6, rgb(cool)], [0.86, rgb(mixc(cool, warm, 0.6))], [1, rgb(warm)]]); poly(g, o.outline || face); g.fill();
  // Weather: mottling, runs of damp, a little brick showing through.
  for (let i = 0; i < 46; i++) { const u = r() * w.w, y = r() * top, q = wq(w, u, y, u + w.w * r.range(0.03, 0.2), y + r.range(0.08, 0.9)); poly(g, q, r.chance(0.55) ? `rgba(5,8,12,${0.05 + r() * 0.13})` : `rgba(170,170,160,${0.02 + r() * 0.045})`); }
  const storey = o.storey, floors = Math.max(1, Math.floor(top / storey)), tw = Math.max(0.35, units(1, 1) * 0 + Math.abs(w.at(0, 1)[1] - w.at(0, 0)[1]) * 0.1);
  const beam = '#120e0c', post = (u, y0, y1) => stroke(g, [w.at(u, y0), w.at(u, y1)], beam, tw * 1.15);
  if (o.timber) {
    for (let f = 1; f <= floors + 1; f++) { const y = f * storey; stroke(g, [w.at(0, y), w.at(w.w, y)], beam, tw * 1.5); stroke(g, [w.at(0, y + 0.1), w.at(w.w, y + 0.1)], 'rgba(130,156,172,.22)', tw * 0.4); }
    for (let c = 0; c <= o.cols; c++) post(w.w * c / o.cols, storey, top + 9);
    for (let f = 1; f < floors; f++) for (let c = 0; c < o.cols; c++) if (r.chance(0.55)) { const a = w.w * c / o.cols, b = w.w * (c + 1) / o.cols, y = f * storey, s = r.chance(0.5); stroke(g, [w.at(s ? a : b, y), w.at(s ? lerp(a, b, 0.32) : lerp(a, b, 0.68), y + storey * 0.36)], beam, tw * 0.9); stroke(g, [w.at(s ? b : a, y + storey), w.at(s ? lerp(a, b, 0.72) : lerp(a, b, 0.28), y + storey * 0.62)], beam, tw * 0.9); }
  } else for (let y = 0.3; y < top; y += 0.42) { const k = r.range(0.1, 0.4); stroke(g, [w.at(0, y), w.at(w.w, y)], `rgba(6,9,12,${k * 0.5})`, tw * 0.28); }
  g.restore();
  for (let f = 0; f < floors; f++) for (let c = 0; c < o.cols; c++) {
    const u = w.w * (c + 0.5) / o.cols, cw = w.w / o.cols, y = f * storey;
    if (f === 0) { if (o.shop) paintWindow(g, L, w, u, 0.45, cw * 0.62, storey * 0.62, 1, r.chance(0.6), r); continue; }
    if (y + storey * 0.85 > top) continue;
    const lit = r.chance(o.lit) ? r.range(0.45, 1) : 0;
    if (r.chance(0.94)) paintWindow(g, L, w, u, y + storey * 0.24, cw * r.range(0.4, 0.5), storey * 0.55, lit, o.arch && r.chance(0.5), r);
  }
}
function paintChimney(g, c, r) {
  for (const [w, k] of [[c.cn, 0.72], [c.cf, 1]]) {
    const y0 = c.foot, y1 = c.head, b = mixc([10, 9, 10], [74, 53, 44], k);
    poly(g, wq(w, 0, y0, w.w, y1), rgb(b)); const n = 9;
    for (let i = 1; i < n; i++) { const y = lerp(y0, y1, i / n); stroke(g, [w.at(0, y), w.at(w.w, y)], 'rgba(8,7,8,.55)', 0.35); const u = w.w * (i % 2 ? 0.33 : 0.66); stroke(g, [w.at(u, y), w.at(u, lerp(y0, y1, (i + 1) / n))], 'rgba(8,7,8,.5)', 0.3); }
    const e = w.w * 0.12, t = (y1 - y0) * 0.09;
    poly(g, wq(w, -e, y1 - t * 2.1, w.w + e, y1 - t), rgb(mixc(b, [120, 98, 84], 0.35)));
  }
  const a = c.cf.at(-c.cw * 0.1, c.head), b = c.cf.at(c.cw * 1.1, c.head), d = c.cn.at(c.cw, c.head);
  poly(g, [a, b, d, [c.x, c.y - 0.6]], '#0b0a0b');
  snowCap(g, c.cn.at(0, c.head), d, 2.2, r, 0.75); snowCap(g, a, b, 2.6, r, 1);
}
// A tiled slope under broken snow. R(t, q): t along the ridge 0..len, q from ridge 0 to eaves 1.
function paintRoof(g, R, len, r, tone) {
  poly(g, [R(0, 0), R(len, 0), R(len, 1.04), R(0, 1.04)], '#121a22');
  const a0 = R(0, 0), a1 = R(len, 0), b0 = R(0, 1), W = Math.max(hypot(a1[0] - a0[0], a1[1] - a0[1]), 4), Hh = hypot(b0[0] - a0[0], b0[1] - a0[1]), nq = clamp(Math.round(Hh / 2.7), 5, 24), nt = clamp(Math.round(W / 2.6), 5, 28), sd = r() * 90;
  for (let j = 0; j < nq; j++) for (let i = 0; i < nt; i++) {
    const n = fbm(i * 0.21 + sd, j * 0.3 + sd, 3), k = clamp((n - 0.4) * 5 + (j < 1 ? 0.6 : 0) + (j > nq - 3 ? 0.55 : 0) + 0.3, 0, 1), off = (j % 2) * 0.5;
    const u0 = clamp((i - off) / nt, 0, 1) * len, u1 = clamp((i + 0.94 - off) / nt, 0, 1) * len, j0 = j / nq, j1 = (j + 0.9) / nq;
    const tile = mixc([22, 31, 40], [46, 58, 68], hash2(i + 9, j)), snow = mixc([58, 82, 101], [158, 182, 197], clamp(tone + 0.25 - j0 * 0.4 + (n - 0.5) * 1.3, 0, 1));
    poly(g, [R(u0, j0), R(u1, j0), R(u1, j1), R(u0, j1)], rgb(mixc(tile, snow, k)));
  }
}
function paintHouse(g, L, h, seed) {
  const r = makeRng(seed + Math.round(h.spec.sx * 13)), base = hex(r.pick(PLASTER)), timber = r.chance(0.72), storey = r.range(1.95, 2.35), px = h.px, wide = h.w * px, F = (u, y) => h.front.at(u, y);
  // Flank wall, filled up to the roof line, then its windows.
  paintWall(g, L, h.flank, h, r, { top: h.eave, base, shade: 0.66, storey, cols: h.d * px * Math.sin(h.spec.yaw) > 22 ? 3 : 2, timber, lit: 0.42, shop: false, outline: h.flankPoly });
  const cols = wide > 40 ? 3 : wide > 24 ? 2 : 1, lit = h.far ? 0.5 : 0.6;
  if (h.broad) {
    paintWall(g, L, h.front, h, r, { top: h.eave, base, shade: 0.34, storey, cols, timber, lit, shop: true, arch: r.chance(0.5) });
    if (!h.far) paintChimney(g, h.chimney, r);
    paintRoof(g, h.roofAt, h.w, r, 0.55);
    // Dormers stand on the slope with their own small gables.
    if (!h.far) for (const u of cols > 2 ? [0.28, 0.72] : [0.5]) {
      const b = h.roofAt(h.w * u, 0.86), W = wide * 0.13, T = b[1] - (h.roofAt(0, 1)[1] - h.roofAt(0, 0)[1]) * 0.34, w = { w: 1, at: (q, y) => [b[0] + q, b[1] - y] };
      poly(g, [[b[0] - W, b[1]], [b[0] - W, T], [b[0], T - W * 1.15], [b[0] + W, T], [b[0] + W, b[1]]], '#1b1a1b'); paintWindow(g, L, w, 0, 1.4, W * 1.05, (b[1] - T) * 0.8, r.chance(0.7) ? 0.9 : 0, false, r);
      snowCap(g, [b[0] - W * 1.25, T + W * 0.2], [b[0], T - W * 1.2], W * 0.34, r, 0.8); snowCap(g, [b[0], T - W * 1.2], [b[0] + W * 1.25, T + W * 0.2], W * 0.34, r, 1);
    }
    snowCap(g, h.ridgeAt(0), h.ridgeAt(h.w), wide * 0.045 + 0.4, r, 1);
    const a = F(0, h.eave), c = F(h.w, h.eave); stroke(g, [[a[0] - 1, a[1] + 1.2], [c[0] + 1, c[1] + 1.2]], 'rgba(5,6,9,.75)', 1.8); snowCap(g, [a[0] - 1.2, a[1] + 0.6], [c[0] + 1.2, c[1] + 0.6], wide * 0.05 + 0.3, r, 0.95);
    for (let i = 0; i < wide / 4; i++) { const u = r(), x = lerp(a[0], c[0], u), y = lerp(a[1], c[1], u) + 0.8; stroke(g, [[x, y], [x, y + r.range(1, 4.5)]], 'rgba(176,200,214,.5)', 0.45); }
    const gable = h.near < 0 ? h.ridgeAt(0) : h.ridgeAt(h.w); snowCap(g, h.flankTop(h.d), gable, wide * 0.035 + 0.3, r, 0.65);
  } else {
    paintRoof(g, h.roofAt, h.d, r, h.side > 0 ? 0.3 : 0.55);
    if (!h.far) paintChimney(g, h.chimney, r);
    paintWall(g, L, h.front, h, r, { top: h.eave, base, shade: 0.34, storey, cols, timber, lit, shop: true, arch: r.chance(0.5), outline: h.frontPoly });
    g.save(); poly(g, h.frontPoly); g.clip();
    if (timber) { const t = Math.max(0.4, 0.13 * px); stroke(g, [F(h.w / 2, h.eave), F(h.w / 2, h.ridge)], '#120e0c', t); stroke(g, [F(0, h.eave), F(h.w, h.eave)], '#120e0c', t * 1.4); stroke(g, [F(0, h.eave + h.rise * 0.5), F(h.w, h.eave + h.rise * 0.5)], '#120e0c', t); for (const s of [0.2, 0.8]) stroke(g, [F(h.w * s, h.eave), F(h.w * 0.5, h.eave + h.rise * 0.5)], '#120e0c', t * 0.8); }
    const ap = F(h.w / 2, h.ridge), ev = F(0, h.eave); g.fillStyle = vgrad(g, ap[1], ev[1], [[0, 'rgba(3,6,10,.7)'], [1, 'rgba(3,6,10,.05)']]); poly(g, h.frontPoly); g.fill();
    g.restore();
    if (!h.far) paintWindow(g, L, h.front, h.w / 2, h.eave + h.rise * 0.14, h.w * 0.2, h.rise * 0.25, r.chance(0.75) ? 0.9 : 0, true, r);
    const e = h.w * 0.08, A = F(-e, h.eave - h.rise * 0.12), B = F(h.w / 2, h.ridge + h.rise * 0.03), C = F(h.w + e, h.eave - h.rise * 0.12), sw = Math.max(0.8, wide * 0.055);
    g.lineCap = 'round'; g.lineJoin = 'round'; stroke(g, [[A[0], A[1] + sw * 0.5], [B[0], B[1] + sw * 0.7], [C[0], C[1] + sw * 0.5]], '#0a090a', sw * 1.1);
    snowCap(g, B, h.ridgeAt(h.d), sw * 0.8, r, 0.8); snowCap(g, A, B, sw, r, 0.72); snowCap(g, B, C, sw * 1.05, r, 1);
  }
  // Snow banked against the walls, and lamp-light climbing them from the street.
  if (!h.far) { const p = F(-h.w * 0.1, 0), q = F(h.w * 1.1, 0), f = h.flank.at(h.d, 0); snowCap(g, f, h.near < 0 ? p : q, wide * 0.09, r, 0.4); snowCap(g, p, q, wide * 0.1, r, 0.62); const foot = F(h.w * 0.6, 0.6); L.push([foot[0], foot[1] - 6, wide * 1.1, 0.2]); }
  const fog = clamp((h.z - 24) / 95, 0, 0.62);
  if (fog > 0) { const c = vgrad(g, 330, 520, [[0, `rgba(46,56,64,${fog})`], [1, `rgba(128,80,52,${fog})`]]); for (const p of [h.flankPoly, h.roofPoly, h.frontPoly]) poly(g, p, c); }
}

function paintTower(g, L, t, seed) {
  const r = makeRng(seed + 77 + Math.round(t.spec.sx)), px = VIEW.f / t.z, W = t.w, st = t.spec.style || 0;
  const stone = hex(r.pick(['#39424a', '#3f3d3c', '#363f42'])), face = (w, k) => {
    const y0 = w.at(0, t.shaft)[1], c = mixc(stone, [8, 13, 19], k);
    poly(g, wq(w, 0, 0, W, t.shaft), vgrad(g, y0, 520, [[0, rgb(c)], [0.7, rgb(mixc(c, [12, 16, 20], 0.25))], [1, rgb(mixc(c, [120, 72, 38], 0.4))]]));
    for (let y = 0.3, i = 0; y < t.shaft; y += 0.46, i++) { stroke(g, [w.at(0, y), w.at(W, y)], 'rgba(6,10,14,.34)', 0.32); for (let u = (i % 2) * 0.12 + 0.1; u < 1; u += 0.24) if (r.chance(0.8)) { stroke(g, [w.at(W * u, y), w.at(W * u, y + 0.46)], 'rgba(6,10,14,.26)', 0.28); if (r.chance(0.28)) poly(g, wq(w, W * u, y, W * Math.min(1, u + 0.24), y + 0.46), r.chance(0.5) ? 'rgba(150,170,184,.07)' : 'rgba(4,8,12,.16)'); } }
  };
  face(t.flank, 0.62); face(t.front, 0.2);
  const H = t.shaft, band = 4.4;
  for (const [w, k] of [[t.flank, 0], [t.front, 1]]) {
    for (let y = H - band; y > 3; y -= band) { stroke(g, [w.at(-0.06 * W, y), w.at(1.06 * W, y)], '#1a2026', 1.7); stroke(g, [w.at(-0.06 * W, y + 0.14), w.at(1.06 * W, y + 0.14)], k ? '#9bb2c0' : '#5f7788', 0.8); }
    // Belfry openings, then lancets down the shaft.
    for (const u of [0.3, 0.7]) paintWindow(g, L, w, W * u, H - band * 0.86, W * 0.2, band * 0.66, k ? 0.8 : 0.5, true, r);
    for (let y = H - band * 2; y > 2; y -= band) if (!(k && st === 0 && y > H - band * 2.1)) paintWindow(g, L, w, W * 0.5, y + band * 0.2, W * 0.17, band * 0.55, r.chance(0.6) ? 0.6 : 0, true, r);
  }
  if (st === 0) {                                          // a lit clock
    const c = t.front.at(W / 2, H - band * 1.5), e = t.front.at(W * 0.86, H - band * 1.5), R = band * px * 0.33, sx = Math.abs(e[0] - c[0]) / (W * 0.36 * px);
    g.save(); g.translate(c[0], c[1]); g.scale(sx, 1); g.fillStyle = '#0d0c0d'; g.beginPath(); g.arc(0, 0, R * 1.14, 0, TAU); g.fill(); const q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, '#ffe9b8'); q.addColorStop(1, '#e09a45'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    for (let i = 0; i < 12; i++) { const a = TAU * i / 12; stroke(g, [[Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78], [Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94]], '#3a2212', 0.55); }
    stroke(g, [[0, 0], [-R * 0.16, -R * 0.52]], '#26150b', 1); stroke(g, [[0, 0], [-R * 0.3, -R * 0.72]], '#26150b', 0.65); g.restore(); L.push([c[0], c[1], R * 4, 0.3]);
  }
  // Pinnacles behind, spire facets, pinnacles in front.
  const pin = p => { const x = p.base[0], y = p.base[1], tx = p.tip[0], ty = p.tip[1]; poly(g, [[x - p.w, y], [tx, ty], [x, y]], '#202a33'); poly(g, [[x, y], [tx, ty], [x + p.w, y]], '#4a5c69'); stroke(g, [[tx, ty], [x + p.w * 0.9, y - 0.5]], 'rgba(190,210,220,.55)', 0.5); };
  pin(t.pins[2]);
  const n = t.near, c0 = t.corner(-n, -1, H, 0.9), c1 = t.corner(n, -1, H, 0.9), c2 = t.corner(n, 1, H, 0.9), ap = t.apex;
  const facet = (a, b, dark, light, snow) => {
    poly(g, [a, b, ap], vgrad(g, ap[1], a[1], [[0, dark], [1, light]]));
    for (let i = 1; i < 17; i++) { const k = 1 - Math.pow(i / 17, 0.9), p = [lerp(ap[0], a[0], k), lerp(ap[1], a[1], k)], q = [lerp(ap[0], b[0], k), lerp(ap[1], b[1], k)]; stroke(g, [p, q], 'rgba(5,9,14,.5)', 0.4); if (r.chance(snow)) { const u = r() * 0.6, v = u + r.range(0.2, 0.4); stroke(g, [[lerp(p[0], q[0], u), lerp(p[1], q[1], u) - 0.6], [lerp(p[0], q[0], v), lerp(p[1], q[1], v) - 0.6]], 'rgba(150,178,196,.6)', 1.3); } }
  };
  facet(c1, c2, '#16212a', '#1c2933', 0.6); facet(c0, c1, '#26353f', '#33454f', 0.85);
  g.lineCap = 'round'; stroke(g, [ap, c0], n > 0 ? '#5d7686' : '#a9c1ce', 0.8); stroke(g, [ap, c1], '#7c96a6', 0.7);
  snowCap(g, c1, c2, 1.8, r, 0.6); snowCap(g, c0, c1, 2.2, r, 0.95);
  pin(t.pins[0]); pin(t.pins[1]);
  stroke(g, [ap, [ap[0], ap[1] - 7]], '#5b4a30', 0.8); glow(g, ap[0], ap[1] - 7, 5, 0.7, '#ffcf80'); g.fillStyle = '#ffe2a6'; g.beginPath(); g.arc(ap[0], ap[1] - 7, 0.9, 0, TAU); g.fill();
}
function paintBridge(g, L, b, seed) {
  const r = makeRng(seed + 3);
  poly(g, b.poly, vgrad(g, b.deckTop, b.deckBottom + 30, [[0, '#333d44'], [1, '#1a2127']]));
  g.save(); g.clip(); for (let y = b.deckTop, i = 0; y < b.deckBottom + b.half; y += 4.4, i++) { stroke(g, [[b.x0, y], [b.x1, y]], 'rgba(6,10,14,.4)', 0.4); for (let x = b.x0 + (i % 2) * 4; x < b.x1; x += 8) stroke(g, [[x, y], [x, y + 4.4]], 'rgba(6,10,14,.3)', 0.35); } g.restore();
  g.beginPath(); for (let i = 0; i <= 20; i++) { const a = Math.PI * i / 20; g.lineTo(b.mid + Math.cos(a) * b.half, b.deckBottom + b.half * 0.62 - Math.sin(a) * b.half * 0.62); } g.strokeStyle = '#5a6a74'; g.lineWidth = 1.6; g.stroke();
  for (let i = -3; i <= 3; i++) { const x = b.mid + i * b.half * 0.24, w = { w: 1, at: (u, y) => [x + u, b.deckTop + 15 - y] }; paintWindow(g, L, w, 0, 2.5, 3.4, 8, r.chance(0.8) ? 0.8 : 0, true, r); }
  g.lineCap = 'round'; g.beginPath(); g.moveTo(b.x0 + 14, b.deckTop); g.quadraticCurveTo(b.mid, b.deckTop - 9, b.x1 - 14, b.deckTop); g.strokeStyle = '#8fa8b8'; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = '#cfdfe6'; g.lineWidth = 0.9; g.stroke();
}

function paintLamp(g, L, X, Z, big) {
  const p = project(X, 0, Z), s = VIEW.f / Z, hgt = 3.5 * s, x = p[0], y = p[1], ty = y - hgt;
  g.lineCap = 'round'; g.fillStyle = 'rgba(4,8,12,.5)'; g.beginPath(); g.ellipse(x, y, 0.4 * s, 0.09 * s, 0, 0, TAU); g.fill();
  stroke(g, [[x, y], [x, ty]], '#0a0a0c', 0.1 * s); stroke(g, [[x, y], [x, y - 0.6 * s]], '#0a0a0c', 0.2 * s); stroke(g, [[x - 0.26 * s, ty + 0.35 * s], [x + 0.26 * s, ty + 0.35 * s]], '#0a0a0c', 0.05 * s);
  const w = 0.2 * s; poly(g, [[x - w * 0.7, ty], [x + w * 0.7, ty], [x + w, ty - 0.55 * s], [x - w, ty - 0.55 * s]], '#ffd48a'); poly(g, [[x - w * 1.3, ty - 0.55 * s], [x + w * 1.3, ty - 0.55 * s], [x, ty - 0.86 * s]], '#0b0b0d');
  stroke(g, [[x - w * 1.2, ty - 0.6 * s], [x, ty - 0.86 * s], [x + w * 1.2, ty - 0.6 * s]], '#a9bfca', 0.07 * s); stroke(g, [[x, ty], [x, ty - 0.55 * s]], '#2a180c', 0.035 * s);
  L.push([x, ty - 0.28 * s, 2.7 * s, 0.62, 1]);
  g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.scale(1, 0.24); glow(g, 0, 0, 3.6 * s, 0.34, '#e08a3c'); g.restore();
}
function paintTree(g, L, X, Z, hM, r) {
  const p = project(X, 0, Z), s = VIEW.f / Z, H = hM * s, x = p[0], y = p[1];
  g.fillStyle = 'rgba(4,8,12,.55)'; g.beginPath(); g.ellipse(x, y, H * 0.26, H * 0.05, 0, 0, TAU); g.fill();
  for (let i = 0; i < 7; i++) { const t = i / 7, yb = y - H * 0.06 - H * 0.9 * t * 0.92, w = H * 0.27 * (1 - t * 0.86), top = yb - H * 0.25; g.beginPath(); g.moveTo(x, top); for (let k = -4; k <= 4; k++) g.lineTo(x - w * k / 4 * (k % 2 ? 0.92 : 1), yb + (k % 2 ? -H * 0.018 : H * 0.012)); g.closePath(); g.fillStyle = i % 2 ? '#0e1a18' : '#111f1c'; g.fill(); stroke(g, [[x - w * 0.9, yb - 0.3], [x - w * 0.35, yb - H * 0.06]], 'rgba(140,168,184,.4)', H * 0.014); stroke(g, [[x + w * 0.92, yb - 0.3], [x + w * 0.5, yb - H * 0.05]], 'rgba(168,194,208,.5)', H * 0.016); }
  for (let i = 0; i < H * 0.95; i++) { const t = Math.pow(r(), 0.8), w = H * 0.25 * t, bx = x + r.range(-1, 1) * w, by = y - H * 0.98 + t * H * 0.9; g.fillStyle = r.pick(['#ffdf9e', '#ffc870', '#fff0cc', '#f0a35a']); g.globalAlpha = 0.95; g.beginPath(); g.arc(bx, by, r.range(0.28, 0.62) * Math.max(0.7, s / 18), 0, TAU); g.fill(); if (i % 3 === 0) glow(g, bx, by, 2.4 + s * 0.05, 0.5); }
  g.globalAlpha = 1; glow(g, x, y - H, H * 0.12, 0.9, '#ffe0a0'); L.push([x, y - H * 0.4, H * 0.62, 0.22]);
}

// Finish: bloom from the lights only, then a brush pass that breaks every ruled edge and mottles every flat fill.
function* finishPicture(c, g, scale) {
  const W = c.width, Hh = c.height, s = sheet(W / 8, Hh / 8), q = s.getContext('2d');
  q.imageSmoothingQuality = 'high'; for (let i = 0; i < 6; i++) { const u = Math.floor(s.height * i / 6), n = Math.floor(s.height * (i + 1) / 6) - u; q.drawImage(c, 0, u * Hh / s.height, W, n * Hh / s.height, 0, u, s.width, n); q.getImageData(0, 0, 1, 1); yield; } q.globalCompositeOperation = 'multiply'; q.drawImage(s, 0, 0); q.drawImage(s, 0, 0);
  const s2 = sheet(W / 24, Hh / 24), q2 = s2.getContext('2d'); q2.imageSmoothingQuality = 'high'; q2.drawImage(s, 0, 0, s2.width, s2.height);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(s, 0, 0, W, Hh); g.getImageData(0, 0, 1, 1); yield; g.globalAlpha = 0.5; g.drawImage(s2, 0, 0, W, Hh); g.restore(); g.getImageData(0, 0, 1, 1); yield;
  const N = 256; if (!finishPicture.tile) { const tile = new Float32Array(N * N), fine = new Float32Array(N * N);
  const wrapN = (x, y, p, o) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { const xi = Math.floor(x), yi = Math.floor(y), fx = smooth01(x - xi), fy = smooth01(y - yi), h = (i2, j2) => hash2(((i2 % p) + p) % p + i * 131, ((j2 % p) + p) % p); v += a * lerp(lerp(h(xi, yi), h(xi + 1, yi), fx), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), fx), fy); t += a; a *= 0.55; x *= 2; y *= 2; p *= 2; } return v / t - 0.5; };
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { tile[j * N + i] = wrapN(i / 21.33, j / 21.33, 12, 3); fine[j * N + i] = wrapN(i / 5.12, j / 8.53, 50, 1) * 0.6 + (hash2(i, j) - 0.5) * 0.5; } if (j % 8 === 7) yield; }
  finishPicture.tile = tile; finishPicture.fine = fine; }
  const tile = finishPicture.tile, fine = finishPicture.fine;
  const amp = 1.05 * scale, rows = 48, pad = 6;
  for (let y0 = 0; y0 < Hh; y0 += rows) {
    const h = Math.min(rows, Hh - y0), top = Math.max(0, y0 - pad), bot = Math.min(Hh, y0 + h + pad);
    const A = g.getImageData(0, top, W, bot - top), a = A.data, B = g.createImageData(W, h), b = B.data, H1 = bot - top;
    if (y0) { const keep = finishPicture.tail; if (keep) a.set(keep.subarray(0, Math.min(keep.length, a.length)), 0); }
    // The strip above has already been repainted, so hold its original rows for the next strip.
    finishPicture.tail = a.slice((y0 + h - pad - top) * W * 4, (y0 + h - top) * W * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      const yy = y + y0, k = ((yy & 255) << 8) | (x & 255), k2 = (((yy + 91) & 255) << 8) | ((x + 47) & 255);
      const sx = clamp(x + Math.round(tile[k] * amp * 2), 0, W - 1), sy = clamp(yy - top + Math.round(tile[k2] * amp * 2), 0, H1 - 1), o = (sy * W + sx) * 4, d = (y * W + x) * 4;
      const big = (((yy >> 2) & 255) << 8) | ((x >> 2) & 255), m = 1 + tile[big] * 0.42 + fine[k] * 0.16;
      b[d] = a[o] * m; b[d + 1] = a[o + 1] * m; b[d + 2] = a[o + 2] * m; b[d + 3] = 255;
    }
    g.putImageData(B, 0, y0); yield;
  }
  finishPicture.tail = null;
}

function* paintScene(town, v, scale, out) {
  const c = sheet((v.x1 - v.x0) * scale, (v.y1 - v.y0) * scale), g = c.getContext('2d', { alpha: false, willReadFrequently: true }), seed = town.spec.seed, r = makeRng(seed + 1), L = [];
  g.setTransform(scale, 0, 0, scale, -v.x0 * scale, -v.y0 * scale);
  yield* paintSky(g, v, seed); g.getImageData(0, 0, 1, 1); yield; paintFarSpires(g, r); yield; paintGround(g, v, r); g.getImageData(0, 0, 1, 1); yield;
  const items = town.solids.map(s => ({ z: s.z, paint: () => (s.kind === 'house' ? paintHouse(g, L, s, seed) : s.kind === 'tower' ? paintTower(g, L, s, seed) : paintBridge(g, L, s, seed)) }));
  // Houses beyond the edges of the plane, for wide screens.
  for (const side of [1, -1]) { let x = -34, i = 0; const rr = makeRng(seed + 40 + side); while (x > v.x0 - 60 && -x < 1400) { const X = side > 0 ? x : 400 - x, h = makeHouse(H(side, X, rr.range(110, 250) - i * 8, rr.range(66, 86), 17.5 - Math.min(2, i * 0.3), { yaw: rr.range(0.45, 0.6), pitch: rr.range(1, 1.35), ct: 0.2 })); items.push({ z: h.z, paint: () => paintHouse(g, L, h, seed + i) }); x -= rr.range(58, 74); i++; } }
  for (const Z of [62, 47, 36, 28, 21.5]) for (const s of [-1, 1]) items.push({ z: Z - 6, paint: () => paintLamp(g, L, s * (4.4 + (Z < 30 ? 0.5 : 0)), Z - 6) });
  for (const [X, Z, hM] of [[-5.6, 38, 4.2], [5.9, 33, 4.6], [-6.1, 25, 4.4], [6.4, 19.5, 4.4], [-6.6, 17.5, 4]]) items.push({ z: Z, paint: () => paintTree(g, L, X + r.range(-0.3, 0.3), Z, hM * r.range(0.9, 1.1), r) });
  items.sort((a, b) => b.z - a.z);
  let hazed = false;
  for (const it of items) {
    if (!hazed && it.z < 50) { hazed = true; const q = g.createRadialGradient(200, 486, 0, 200, 486, 190); q.addColorStop(0, 'rgba(214,132,72,.42)'); q.addColorStop(0.45, 'rgba(150,96,66,.2)'); q.addColorStop(1, 'rgba(90,70,60,0)'); g.fillStyle = q; g.fillRect(0, 290, 400, 240); }
    it.paint(); g.getImageData(0, 0, 1, 1); yield;            // reading a pixel makes the browser draw now, not all at once later
  }
  // A string of lamps across the street, below the lowest flight level.
  const rope = (x0, x1, y, sag, n) => { g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); g.strokeStyle = 'rgba(8,8,10,.8)'; g.lineWidth = 0.5; g.stroke(); for (let i = 1; i < n; i++) { const t = i / n, X = lerp(x0, x1, t), Y = y + 4 * sag * t * (1 - t) + 1.2; glow(g, X, Y, 7, 0.62); g.fillStyle = '#ffe6b0'; g.beginPath(); g.arc(X, Y, 0.95, 0, TAU); g.fill(); } };
  rope(112, 292, 484, 9, 17); rope(60, 344, 486, 17, 23);
  g.globalCompositeOperation = 'lighter'; for (const l of L) glow(g, l[0], l[1], l[2], l[3] * 0.62, '#f0963c'); g.globalCompositeOperation = 'source-over';
  // Night closes in at the corners and under the controls.
  const cx = (v.x0 + v.x1) / 2, q = g.createRadialGradient(cx, 300, 150, cx, 300, Math.max(v.y1 - v.y0, v.x1 - v.x0) * 0.72); q.addColorStop(0, 'rgba(2,5,10,0)'); q.addColorStop(1, 'rgba(2,5,10,.6)'); g.fillStyle = q; g.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
  g.fillStyle = vgrad(g, 505, v.y1, [[0, 'rgba(5,11,18,0)'], [0.2, 'rgba(5,11,18,.5)'], [0.62, 'rgba(5,11,18,.52)'], [1, 'rgba(5,11,18,.2)']]); g.fillRect(v.x0, 505, v.x1 - v.x0, v.y1 - 505);
  yield* finishPicture(c, g, scale);
  out.canvas = c; out.lamps = L.filter(l => l[4]); out.view = v; return out;
}
