// The sleighs. Reindeer and sleigh are separate drawings that follow the route one behind the other,
// so a team bends through a turn the way a real one would. Drawn once to sprite sheets.
const SPR = { res: 6, frames: 12, deer: {}, sleigh: {}, marks: {} };
const curve = (g, pts, fill) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 6) g.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } };

// Everything here is two flat tones, light and shade, with one warm rim. At sixty pixels wide the outline does the work.
function drawDeer(g, ph, C) {
  const leg = (hx, hy, a, b, l1, l2, col, w) => { const kx = hx + Math.sin(a) * l1, ky = hy + Math.cos(a) * l1, fx = kx + Math.sin(b) * l2, fy = ky + Math.cos(b) * l2; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.stroke(); g.lineWidth = w * 0.7; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke(); g.strokeStyle = C.hoof; g.lineWidth = w * 0.85; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + Math.sin(b + 0.5) * 0.8, fy + Math.cos(b + 0.5) * 0.8); g.stroke(); };
  const fore = p => { const a = 0.35 + 0.85 * Math.sin(p); return [a, a - 0.25 - 1.25 * Math.max(0, Math.cos(p))]; }, hind = p => { const a = -0.25 + 0.75 * Math.sin(p); return [a + 0.25, a - 0.35 - 0.75 * Math.max(0, Math.cos(p))]; };
  g.save(); g.rotate(-0.07 + Math.sin(ph) * 0.05);
  // Antlers first, so the head sits in front of them: two clean branching strokes.
  g.lineCap = 'round'; g.lineJoin = 'round'; for (const [dx, c, w] of [[1.5, C.antlerFar, 1], [0, C.antler, 1.25]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(9 + dx, -9.6); g.bezierCurveTo(7.4 + dx, -12, 5.2 + dx, -13.4, 6.2 + dx, -17.4); g.moveTo(7.5 + dx, -12); g.quadraticCurveTo(9.4 + dx, -13.4, 9.6 + dx, -16); g.moveTo(5.9 + dx, -14); g.quadraticCurveTo(4 + dx, -14.4, 3 + dx, -16.4); g.stroke(); }
  let q = fore(ph + 0.5); leg(4.6, 1.4, q[0], q[1], 3.8, 4.2, C.shade, 2.2); q = hind(ph + Math.PI + 0.5); leg(-5.2, 0.8, q[0], q[1], 4.2, 4.4, C.shade, 2.6);
  curve(g, [-7, -1.4, -9.4, -3, -10.6, -4.6, -9.6, -5.6, -8.2, -5.4, -7, -4.4, -6, -3], C.pale);
  curve(g, [-8.2, -1.4, -8.4, -4.8, -4.6, -5, -1.6, -4.4, 1.2, -4, 2.8, -4.2, 4.4, -5, 6.2, -6, 7, -8.2, 8.3, -9.7, 9.4, -11, 11.6, -10.8, 12.6, -9.6, 14, -8.8, 15.2, -8.2, 15, -7.2, 14.8, -6.1, 12.9, -6.1, 11.8, -6.5, 10.8, -6.2, 10.2, -4.4, 9.2, -2.2, 8.4, -0.2, 7.6, 2.4, 5.2, 3, 2.8, 3.3, -0.6, 2.1, -2.8, 2.4, -5.4, 3.3, -8.2, 2, -8.2, -1.4], C.body);
  // Shade along the belly, a pale chest.
  g.save(); g.clip(); curve(g, [-9, 0.2, -5, 0.8, -1, -0.4, 3, 0.2, 5.6, 0.6, 8, -1.4, 9.6, -3.6, 9.6, 2, 9, 4.6, 3, 4.6, -2, 4.6, -9, 4.6, -9, 0.2], C.shade); curve(g, [6.4, -3, 7.4, -5.6, 8.4, -6.8, 10, -6.6, 11, -4, 9.6, -1, 8, 1.4, 6.6, 0.8, 5.6, -0.8, 6.4, -3], C.pale); g.restore();
  q = hind(ph + Math.PI); leg(-5.4, 0.8, q[0], q[1], 4.2, 4.5, C.body, 2.9); q = fore(ph); leg(5, 1.2, q[0], q[1], 3.8, 4.3, C.body, 2.4);
  g.strokeStyle = C.rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-7.2, -3.6); g.bezierCurveTo(-5.4, -5, -3, -4.6, -1.4, -4.2); g.bezierCurveTo(1.4, -3.8, 3, -4.2, 4.4, -4.9); g.bezierCurveTo(6.2, -6, 7, -8.2, 8.3, -9.6); g.stroke();
  curve(g, [9, -9.2, 7.6, -10.6, 6.2, -11, 5.4, -10.4, 6, -9, 7.6, -8, 9, -8.2], C.body); g.fillStyle = '#2a1a22'; g.beginPath(); g.arc(11.6, -8.9, 0.6, 0, TAU); g.arc(14.7, -7.6, 0.8, 0, TAU); g.fill();
  // One red collar and girth, one bell.
  g.strokeStyle = '#b8423a'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(5.4, -5); g.quadraticCurveTo(8, -2, 7.4, 1.6); g.moveTo(-0.4, -4.1); g.quadraticCurveTo(0.7, -0.8, -0.2, 2.2); g.stroke(); g.fillStyle = '#f4cf83'; g.beginPath(); g.arc(7.8, 0.6, 1.05, 0, TAU); g.fill();
  g.restore();
}

function present(g, x, y, w, h, c, rib, tilt) { g.save(); g.translate(x, y); g.rotate(tilt || 0); g.fillStyle = c; g.fillRect(-w / 2, -h, w, h); g.fillStyle = 'rgba(38,24,60,.26)'; g.fillRect(-w / 2, -h, w * 0.34, h); g.fillStyle = rib; g.fillRect(-w * 0.11, -h, w * 0.22, h); g.beginPath(); g.ellipse(-w * 0.18, -h - 0.5, w * 0.2, 0.8, 0.4, 0, TAU); g.ellipse(w * 0.18, -h - 0.5, w * 0.2, 0.8, -0.4, 0, TAU); g.fill(); g.restore(); }
// The driver: a cloak in the sleigh's own colour, so each team carries its sign.
function driver(g, x, y, s, cloak, deep) {
  g.save(); g.translate(x, y); g.scale(s, s);
  curve(g, [-3.4, 0.6, -3.8, -3.6, -2.2, -6.4, 0.4, -6.6, 3, -6.4, 3.6, -3, 3.4, 0.6], cloak); curve(g, [-3.4, 0.6, -3.8, -3.6, -2.2, -6.4, -0.4, -6.6, -1.4, -4, -1.4, -2, -0.8, 0.6], deep);
  g.strokeStyle = cloak; g.lineWidth = 2.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(1.2, -4.2); g.lineTo(5, -2.6); g.stroke();
  g.fillStyle = '#efc49c'; g.beginPath(); g.arc(1.2, -8, 2, 0, TAU); g.fill(); g.fillStyle = '#f3ece0'; g.beginPath(); g.ellipse(1.9, -6.6, 1.9, 1.6, 0.3, 0, TAU); g.fill();
  curve(g, [-1.4, -8.4, -1.4, -11.4, 1, -12.4, 3.4, -9.8, 1.6, -10, 0, -9.4, -1.4, -8.4], cloak); curve(g, [0.4, -11.8, -2.4, -12.8, -4.4, -11.4, -5.2, -9.4, -3.6, -10, -2, -9.6, -0.8, -9.2], deep); g.fillStyle = '#f3ece0'; g.beginPath(); g.arc(-5.2, -9.1, 1.1, 0, TAU); g.fill(); g.strokeStyle = '#f3ece0'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-0.9, -8.9); g.quadraticCurveTo(0.8, -10.3, 3.3, -9.4); g.stroke();
  g.restore();
}
const WOOD = { standard: ['#b9493c', '#7f2f3b'], heavy: ['#a0683f', '#673f38'], express: ['#3c7680', '#264d60'], nimble: ['#cf9f62', '#94664a'] };
function drawSleigh(g, type, mark) {
  const [wood, under] = WOOD[type], gold = '#f1cf8d', cloak = rgb(mark.rgb), deep = rgb(mixc(mark.rgb, [52, 38, 84], 0.42)), L = { standard: 1, heavy: 1.22, express: 1.08, nimble: 0.84 }[type];
  g.save(); g.scale(L, L); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = gold; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-12, 7.4); g.quadraticCurveTo(-11, 8.6, -9, 8.6); g.lineTo(7.4, 8.6); g.bezierCurveTo(13.6, 8.6, 16, 3.6, 13.6, 0.6); g.bezierCurveTo(12, -1, 9.6, 0.6, 11, 2.2); g.stroke(); g.lineWidth = 1.3; g.strokeStyle = '#a97a4c'; for (const x of [-7.2, 4.6]) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 0.8, 4); g.stroke(); }
  if (type === 'heavy') { curve(g, [-12, -2, -14.6, -9, -10, -16.4, -4.6, -15.4, 1, -14.2, 1.8, -7, 0.4, -2], '#8c6656'); curve(g, [-12, -2, -14.6, -9, -10, -16.4, -7.4, -15.8, -10.6, -10, -9.4, -5, -8, -2], '#634452'); g.strokeStyle = gold; g.lineWidth = 1; g.beginPath(); g.moveTo(-9, -14.4); g.lineTo(-3, -14.4); g.stroke(); present(g, -3.4, -3, 6.4, 6.6, '#3c7680', gold, 0.08); }
  else if (type === 'express') present(g, -7.4, -1.6, 5.4, 5, '#c9603f', gold, -0.05);
  else if (type === 'nimble') present(g, -7, -1.6, 5.2, 5.2, '#3c7680', gold, -0.1);
  else { curve(g, [-11, -2, -12.8, -7.4, -9.8, -11.8, -6.4, -11.4, -2.6, -11, -1.8, -6, -2.6, -2], '#9a7058'); curve(g, [-11, -2, -12.8, -7.4, -9.8, -11.8, -8, -11.6, -10, -7.4, -9, -4, -8.4, -2], '#6d4a55'); present(g, -4.6, -1.6, 5.2, 5.2, '#3c7680', gold, 0.1); }
  driver(g, type === 'heavy' ? 4.4 : 3, -0.2, type === 'nimble' ? 1.02 : 0.96, cloak, deep);
  const hullPath = [-12.8, -7.4, -15, -7.8, -15.2, -11.2, -12.4, -10.8, -10, -10.2, -10.8, -5.2, -8.6, -3.6, -5, -1.4, 0, -1.4, 4.6, -1.8, 8, -2.2, 9.4, -4.8, 10.6, -6.4, 12.2, -7.8, 14.2, -6, 13, -4.4, 11.4, -1, 10.2, 5, 5.6, 5.4, 0, 5.8, -5, 5.8, -8.6, 5.2, -12.8, 4.4, -13.8, -2, -12.8, -7.4];
  curve(g, hullPath, wood); g.save(); g.clip(); curve(g, [-15, 0.6, -8, 3.2, 2, 2.6, 13, -0.6, 13, 3, 13, 6.6, 9, 6.6, 0, 6.6, -9, 6.6, -15, 6.6, -15, 5, -15, 3, -15, 0.6], under); g.restore();
  g.strokeStyle = gold; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-13, -9.9); g.bezierCurveTo(-10.6, -9.2, -11, -4.8, -8.6, -3.2); g.bezierCurveTo(-5, -0.9, 0, -0.9, 4.6, -1.3); g.bezierCurveTo(8.2, -1.7, 9.8, -4.2, 11.7, -6.2); g.stroke();
  // Lantern on its hook.
  g.strokeStyle = '#4a3040'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(10.4, -5); g.quadraticCurveTo(11, -10.6, 14, -10.2); g.stroke(); g.fillStyle = '#4a3040'; g.fillRect(12.4, -10.2, 3.2, 1.1); g.fillRect(12.4, -5.6, 3.2, 0.9); g.fillStyle = '#ffdf9a'; g.fillRect(12.7, -9.1, 2.6, 3.5);
  g.restore();
}
const LANTERN = { standard: [14, -7.4], heavy: [17, -9], express: [15.1, -8], nimble: [11.8, -6.2] };

// Symbols, drawn in a unit circle.
function markPath(g, id) {
  g.beginPath();
  if (id === 'star') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  else if (id === 'moon') { g.arc(0, 0, 0.92, 0.75, TAU - 1.0, false); g.arc(0.42, -0.1, 0.72, TAU - 1.25, 1.15, true); }
  else if (id === 'pine') { g.moveTo(0, -1); g.lineTo(0.46, -0.36); g.lineTo(0.24, -0.36); g.lineTo(0.68, 0.18); g.lineTo(0.4, 0.18); g.lineTo(0.88, 0.7); g.lineTo(0.16, 0.7); g.lineTo(0.16, 1); g.lineTo(-0.16, 1); g.lineTo(-0.16, 0.7); g.lineTo(-0.88, 0.7); g.lineTo(-0.4, 0.18); g.lineTo(-0.68, 0.18); g.lineTo(-0.24, -0.36); g.lineTo(-0.46, -0.36); g.closePath(); }
  else if (id === 'bell') { g.moveTo(-0.9, 0.55); g.bezierCurveTo(-0.5, 0.3, -0.72, -0.8, 0, -0.85); g.bezierCurveTo(0.72, -0.8, 0.5, 0.3, 0.9, 0.55); g.closePath(); g.moveTo(0.26, 0.78); g.arc(0, 0.78, 0.26, 0, TAU); }
  else { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), w = 0.13; g.moveTo(-s * w, c * w); g.lineTo(c - s * w, s + c * w); g.lineTo(c + s * w, s - c * w); g.lineTo(s * w, -c * w); for (const k of [-1, 1]) { const b = a + k * 0.85, x = c * 0.52, y = s * 0.52, p = Math.cos(b) * 0.4, q = Math.sin(b) * 0.4, n = 0.09; g.moveTo(x - Math.sin(b) * n, y + Math.cos(b) * n); g.lineTo(x + p - Math.sin(b) * n, y + q + Math.cos(b) * n); g.lineTo(x + p + Math.sin(b) * n, y + q - Math.cos(b) * n); g.lineTo(x + Math.sin(b) * n, y - Math.cos(b) * n); } } }
}
function drawMark(g, mark, x, y, r, color) { g.save(); g.translate(x, y); g.scale(r, r); markPath(g, mark.id); g.fillStyle = color || mark.color; g.fill(); g.restore(); }

const COATS = {
  near: { body: '#c08655', shade: '#8a5644', pale: '#f0d9b5', rim: '#f7d9a4', hoof: '#46303a', antler: '#f0dcb8', antlerFar: '#a98f7e' },
  far: { body: '#8d6350', shade: '#66454a', pale: '#b89c88', rim: '#b98f72', hoof: '#3a2934', antler: '#b39b89', antlerFar: '#806c6c' }
};
function* buildSprites() {
  const R = SPR.res, D = { w: 34, h: 38, x: 14, y: 22 };
  for (const k of ['near', 'far']) { const s = sheet(D.w * R * SPR.frames, D.h * R), g = s.getContext('2d'); for (let f = 0; f < SPR.frames; f++) { g.setTransform(R, 0, 0, R, (f * D.w + D.x) * R, D.y * R); drawDeer(g, TAU * f / SPR.frames, COATS[k]); } SPR.deer[k] = s; yield; }
  SPR.D = D; const S = SPR.S = { w: 46, h: 40, x: 23, y: 26 };
  for (const t in TYPES) for (const m of MARKS) { const s = sheet(S.w * R, S.h * R), g = s.getContext('2d'); g.setTransform(R, 0, 0, R, S.x * R, S.y * R); drawSleigh(g, t, m); SPR.sleigh[t + m.id] = s; if (m.id === 'bell') yield; }
}

// One team in the sky. head and tail are {x, y, a}; flip eases between facing right (1) and left (-1).
function drawTeam(g, o) {
  const T = o.type, D = SPR.D, S = SPR.S, R = SPR.res, big = T.id === 'heavy' ? 1.12 : T.id === 'nimble' ? 0.86 : 1, f = o.flip, bob = Math.sin(o.time * 2.4 + o.seed) * (o.moving ? 0.7 : 1.2);
  g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
  // Teams lean into a climb or a dive a little less steeply than the line itself, so they stay upright and easy to read.
  const lean = a => a - 0.26 * Math.sin(2 * a), place = (n, dy, roll) => { g.save(); g.translate(n.x, n.y + dy); g.rotate(lean(n.a) + (roll || 0)); g.scale(1, f); };
  // Lantern light first, so everything stands against it.
  if (!o.ghost) { place(o.tail, bob); const l = LANTERN[T.id], fl = 0.85 + 0.15 * vnoise(o.time * 7, o.seed * 9); const A = g.globalAlpha; g.globalCompositeOperation = 'lighter'; glow(g, l[0], l[1], 17 * big, 0.62 * fl * A, '#f7b565'); g.restore(); g.globalAlpha = o.alpha == null ? 1 : o.alpha; }
  // Reins.
  const hx = o.head.x - Math.cos(o.head.a) * 0.5, hy = o.head.y - Math.sin(o.head.a) * 0.5 + bob * 0.4, k = Math.cos(lean(o.tail.a)), q = Math.sin(lean(o.tail.a));
  g.strokeStyle = '#b8423a'; g.lineWidth = 0.8; for (const [u, v] of [[8, -4]]) { const x = o.tail.x + k * u - q * v * f, y = o.tail.y + q * u + k * v * f + bob; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + hx) / 2, (y + hy) / 2 + 1.6, hx, hy); g.stroke(); }
  const fr = off => ((Math.floor(o.gait * SPR.frames + off) % SPR.frames) + SPR.frames) % SPR.frames;
  const deer = (sh, off, dx, dy, sc) => { place(o.head, bob * 0.6); g.scale(sc, sc); g.drawImage(SPR.deer[sh], fr(off) * D.w * R, 0, D.w * R, D.h * R, dx - D.x, dy - D.y, D.w, D.h); g.restore(); };
  if (T.id !== 'nimble') deer('far', 4, 4.4, -3, 0.98 * big); deer('near', 0, 1.4, 0, 1.08 * big);
  if (T.id === 'heavy') { deer('near', 6, -7.4, 3.2, 1 * big); }
  place(o.tail, bob, (o.tilt || 0) * 0.4); const w = 1.24; g.translate(-3, -0.6); g.scale(w, w); g.drawImage(SPR.sleigh[T.id + o.mark.id], -S.x, -S.y, S.w, S.h); g.restore();
  g.restore();
}
