// The sleighs. Reindeer and sleigh are separate drawings that follow the route one behind the other,
// so a team bends through a turn the way a real one would. Drawn once to sprite sheets.
const SPR = { res: 6, frames: 12, deer: {}, sleigh: {}, marks: {} };
const curve = (g, pts, fill) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 6) g.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } };

function drawDeer(g, ph, coat) {
  const C = coat, leg = (hx, hy, a, b, l1, l2, col, w) => {
    const kx = hx + Math.sin(a) * l1, ky = hy + Math.cos(a) * l1, fx = kx + Math.sin(b) * l2, fy = ky + Math.cos(b) * l2;
    g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.stroke(); g.lineWidth = w * 0.62; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke();
    g.strokeStyle = '#17100c'; g.lineWidth = w * 0.8; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + Math.sin(b + 0.5) * 0.9, fy + Math.cos(b + 0.5) * 0.9); g.stroke();
  };
  const fore = p => { const a = 0.35 + 0.85 * Math.sin(p); return [a, a - 0.25 - 1.25 * Math.max(0, Math.cos(p))]; };
  const hind = p => { const a = -0.25 + 0.75 * Math.sin(p); return [a + 0.25, a - 0.35 - 0.75 * Math.max(0, Math.cos(p))]; };
  g.save(); g.rotate(-0.07 + Math.sin(ph) * 0.05);
  // Far legs.
  let q = fore(ph + 0.5); leg(4.6, 1.4, q[0], q[1], 4, 4.4, C.dark, 1.7);
  q = hind(ph + Math.PI + 0.5); leg(-5.2, 0.8, q[0], q[1], 4.4, 4.6, C.dark, 2);
  // Tail, barrel, haunch, neck and head in one silhouette.
  curve(g, [-7.6, -1.6, -9.4, -3.4, -9.9, -4.4, -9.4, -5, -8.2, -4.6, -7.4, -3.6, -6.6, -3], C.ruff);
  const b = g.createLinearGradient(0, -5, 0, 4); b.addColorStop(0, C.top); b.addColorStop(0.45, C.mid); b.addColorStop(1, C.dark);
  curve(g, [-7.9, -1.4, -8, -4.4, -4.4, -4.4, -1.6, -3.9, 1.2, -3.5, 3, -3.9, 4.8, -4.6, 6.6, -5.6, 7.4, -7.8, 8.7, -9.4, 9.6, -10.6, 11.4, -10.4, 12.3, -9.3, 13.6, -8.5, 14.6, -8, 14.5, -7.2, 14.4, -6.4, 12.8, -6.5, 11.6, -6.9, 10.4, -6.6, 9.9, -4.6, 8.9, -2.4, 8.2, -0.4, 7.4, 1.8, 5.2, 2.5, 2.8, 2.9, -0.6, 1.6, -2.8, 1.9, -5.4, 2.9, -7.8, 1.6, -7.9, -1.4], b);
  curve(g, [6, -3.6, 7.2, -5.8, 8, -7.4, 9.4, -7.4, 9.9, -5.4, 9, -2.6, 7.6, 0.2, 6.6, 1.4, 5.4, -0.6, 6, -3.6], C.ruff);
  // Near legs.
  q = hind(ph + Math.PI); leg(-5.4, 0.8, q[0], q[1], 4.4, 4.7, C.mid, 2.2);
  q = fore(ph); leg(5, 1.2, q[0], q[1], 4, 4.5, C.mid, 1.8);
  // Moonlight along the back and the crown.
  g.strokeStyle = C.rim; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-7.4, -3); g.bezierCurveTo(-5.4, -4.6, -3, -4.2, -1.4, -3.9); g.bezierCurveTo(1.4, -3.6, 3.2, -3.9, 4.8, -4.7); g.bezierCurveTo(6.6, -5.8, 7.4, -7.8, 8.7, -9.4); g.stroke();
  // Ear, eye, nose.
  curve(g, [8.9, -9.4, 7.6, -10.2, 6.8, -10.4, 6.3, -10.2, 6.8, -9.2, 7.9, -8.6, 8.9, -8.6], C.mid);
  g.fillStyle = '#120b08'; g.beginPath(); g.arc(11.3, -8.9, 0.42, 0, TAU); g.arc(14.3, -7.4, 0.5, 0, TAU); g.fill();
  // Antlers.
  g.lineCap = 'round'; for (const [dx, c, w] of [[0.9, C.antlerFar, 0.55], [0, C.antler, 0.75]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(9.4 + dx, -10); g.bezierCurveTo(8.2 + dx, -12.4, 6.6 + dx, -13.4, 7.2 + dx, -16.6); g.moveTo(8.3 + dx, -12); g.quadraticCurveTo(9.6 + dx, -13.4, 9.8 + dx, -15.2); g.moveTo(7.2 + dx, -13.8); g.quadraticCurveTo(5.4 + dx, -14.4, 4.8 + dx, -16); g.moveTo(9.4 + dx, -10.2); g.quadraticCurveTo(11 + dx, -11.6, 11.6 + dx, -12.8); g.stroke(); }
  // Harness with bells.
  g.strokeStyle = '#7d2f22'; g.lineWidth = 1; g.beginPath(); g.moveTo(5.3, -4.8); g.quadraticCurveTo(7.4, -1.6, 6.6, 1.9); g.moveTo(-0.4, -3.9); g.quadraticCurveTo(0.6, -0.6, -0.2, 2.2); g.moveTo(-0.2, -1.4); g.lineTo(6.6, -1.2); g.stroke();
  g.fillStyle = '#f3cd79'; for (const [x, y] of [[5.9, -3.6], [6.8, -1.6], [6.9, 0.4], [0.2, -2.2], [0.2, 0.4]]) { g.beginPath(); g.arc(x, y, 0.55, 0, TAU); g.fill(); }
  g.restore();
}

function present(g, x, y, w, h, c, rib, tilt) { g.save(); g.translate(x, y); g.rotate(tilt || 0); g.fillStyle = c; g.fillRect(-w / 2, -h, w, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-w / 2, -h, w * 0.32, h); g.fillStyle = rib; g.fillRect(-w * 0.1, -h, w * 0.2, h); g.fillRect(-w / 2, -h * 0.6, w, h * 0.17); g.strokeStyle = rib; g.lineWidth = 0.5; g.beginPath(); g.ellipse(-w * 0.17, -h - 0.5, w * 0.19, 0.6, 0.4, 0, TAU); g.ellipse(w * 0.17, -h - 0.5, w * 0.19, 0.6, -0.4, 0, TAU); g.stroke(); g.restore(); }
// A small hooded driver, cloak in the sleigh's own colour.
function driver(g, x, y, s, cloak) {
  g.save(); g.translate(x, y); g.scale(s, s);
  curve(g, [-2.6, 0, -2.9, -3.6, -1.8, -6, 0.4, -6.2, 2.6, -6, 3, -3, 2.8, 0], cloak); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-2.7, -4.4, 1.8, 4.4);
  g.strokeStyle = cloak; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(1.2, -4.2); g.lineTo(4.6, -2.9); g.stroke();
  g.fillStyle = '#e3b893'; g.beginPath(); g.arc(1.1, -7.2, 1.55, 0, TAU); g.fill(); g.fillStyle = '#e9e2d4'; g.beginPath(); g.ellipse(1.7, -6, 1.5, 1.2, 0.3, 0, TAU); g.fill();
  curve(g, [-1.2, -7, -1.4, -9.6, 0.6, -10.6, 2.8, -8.6, 1.2, -8.9, -0.2, -8.2, -0.5, -6], cloak); curve(g, [-0.6, -9.6, -2.4, -10.4, -3.8, -9.4, -4.4, -7.8, -3.6, -8.6, -2, -8.6, -1, -8.2], cloak); g.fillStyle = '#efe7d8'; g.beginPath(); g.arc(-4.4, -7.6, 0.8, 0, TAU); g.fill(); g.strokeStyle = '#efe7d8'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-0.5, -7.6); g.quadraticCurveTo(0.8, -9.1, 2.8, -8.4); g.stroke();
  g.restore();
}
function drawSleigh(g, type, mark) {
  const wood = { standard: ['#8c4a2c', '#4c2415'], heavy: ['#5d4632', '#2c1f16'], express: ['#7e2f28', '#3d1413'], nimble: ['#466270', '#1f313b'] }[type], gold = '#e2b566', deep = mixc(mark.rgb, [30, 24, 34], 0.42), cloak = rgb(deep), L = { standard: 1, heavy: 1.22, express: 1.08, nimble: 0.8 }[type];
  g.save(); g.scale(L, L); g.lineCap = 'round'; g.lineJoin = 'round';
  // Runner: one long iron stroke that curls back over itself in front.
  g.strokeStyle = '#b98f4c'; g.lineWidth = 1.05; g.beginPath(); g.moveTo(-12, 7.2); g.quadraticCurveTo(-11, 8.4, -9, 8.4); g.lineTo(7.4, 8.4); g.bezierCurveTo(13.4, 8.4, 15.4, 3.4, 13.2, 0.6); g.bezierCurveTo(11.8, -1.1, 9.4, 0.4, 10.7, 2); g.stroke();
  g.strokeStyle = 'rgba(255,238,200,.75)'; g.lineWidth = 0.35; g.beginPath(); g.moveTo(-9, 8.05); g.lineTo(7.4, 8.05); g.stroke();
  g.strokeStyle = '#7d5c30'; g.lineWidth = 0.8; for (const x of [-7.6, -1, 5]) { g.beginPath(); g.moveTo(x, 8.2); g.lineTo(x + 0.8, 4); g.stroke(); }
  // Load behind the driver.
  if (type === 'heavy') { curve(g, [-12, -2, -14, -9, -10, -15.5, -4.6, -14.6, 0.6, -13.6, 1.6, -7, 0.4, -2], '#6b4a34'); curve(g, [-7, -14, -8, -16.4, -5.4, -17.6, -3.2, -16.4, -3.4, -15, -4, -14.4, -4.8, -13.8], '#7d5a40'); g.strokeStyle = gold; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-8.4, -13.8); g.lineTo(-3, -14); g.stroke(); present(g, -9.6, -6, 5.4, 5.6, '#2f5a5c', '#ecd9a8', -0.1); present(g, -3.4, -4, 5.6, 6.4, '#8d3a2e', '#f0d9a0', 0.08); }
  else if (type === 'express') { present(g, -8.8, -2.6, 4.4, 3.8, '#c79a4e', '#6d2520', -0.05); }
  else if (type === 'nimble') { present(g, -7.4, -2, 4.4, 4.4, '#9a4a3a', '#f0dfb4', -0.1); }
  else { curve(g, [-10.6, -2, -12, -7, -9.6, -11, -6.4, -10.8, -3, -10.6, -2, -6, -2.6, -2], '#6d4a33'); g.strokeStyle = gold; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-8.4, -10.2); g.lineTo(-4.6, -10); g.stroke(); present(g, -4.2, -2.4, 4.8, 5, '#2f5a5c', '#ecd9a8', 0.1); present(g, -9.4, -2.6, 4, 3.8, '#9b3f30', '#f0d9a0', -0.14); }
  driver(g, type === 'heavy' ? 4 : 2.6, -0.4, type === 'nimble' ? 1.05 : 0.95, cloak);
  // Body: high curled back, swept waist, scrolled dash.
  const b = g.createLinearGradient(0, -7, 0, 6); b.addColorStop(0, wood[0]); b.addColorStop(1, wood[1]);
  curve(g, [-12.6, -7.4, -14.6, -7.6, -14.8, -10.6, -12.4, -10.2, -10.4, -9.6, -10.8, -5, -8.6, -3.4, -5, -1.2, 0, -1.2, 4.6, -1.6, 8, -2, 9.4, -4.4, 10.4, -5.8, 11.8, -7, 13.4, -5.6, 12.4, -4.2, 11.2, -1, 10, 4.6, 5.6, 5, 0, 5.4, -5, 5.4, -8.6, 4.8, -12.4, 4, -13.4, -2, -12.6, -7.4], b);
  g.strokeStyle = gold; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-12.9, -9.4); g.bezierCurveTo(-10.6, -9, -11, -4.6, -8.6, -3); g.bezierCurveTo(-5, -0.7, 0, -0.7, 4.6, -1.1); g.bezierCurveTo(8.2, -1.5, 9.8, -4, 11.4, -5.6); g.stroke();
  g.lineWidth = 0.4; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(-10.6, 3.4); g.quadraticCurveTo(-2, 4.6, 6.6, 3.5); g.moveTo(-6.4, 2); g.bezierCurveTo(-4.4, -1, -2, 0.6, -3.4, 1.8); g.moveTo(-1.6, 2); g.bezierCurveTo(0.6, -1, 3, 0.4, 1.6, 1.8); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mark.color; g.beginPath(); g.moveTo(-9.6, -3.6); g.bezierCurveTo(-7.6, -1.6, -5.6, -1.2, -3.6, -1); g.lineTo(-4, 2.1); g.quadraticCurveTo(-7.4, 2, -9.9, 0.4); g.closePath(); g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
  // Snow on the dash, lantern on its hook.
  g.strokeStyle = '#d9e6ec'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-14, -10.1); g.lineTo(-12.2, -10.3); g.moveTo(10.9, -6.1); g.lineTo(12.8, -6); g.stroke();
  g.strokeStyle = '#2a1c12'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(10, -4.6); g.quadraticCurveTo(10.6, -9.6, 13.4, -9.4); g.stroke(); g.fillStyle = '#1c1410'; g.fillRect(12.2, -9.3, 2.6, 0.8); g.fillRect(12.2, -5.7, 2.6, 0.7); g.fillStyle = '#ffdc93'; g.fillRect(12.5, -8.5, 2, 2.9);
  g.restore();
}
const LANTERN = { standard: [13.5, -7], heavy: [16.5, -8.6], express: [14.6, -7.6], nimble: [10.8, -5.6] };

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
  near: { top: '#c79a69', mid: '#8f623c', dark: '#4b2f1c', ruff: '#dcc7a3', rim: '#ffe6bb', antler: '#dcc296', antlerFar: '#8d7452' },
  far: { top: '#8b6a4a', mid: '#5f4229', dark: '#332013', ruff: '#a08d70', rim: '#c9b18a', antler: '#9c8662', antlerFar: '#6b573c' }
};
function* buildSprites() {
  const R = SPR.res, D = { w: 34, h: 38, x: 14, y: 22 };
  for (const k of ['near', 'far']) { const s = sheet(D.w * R * SPR.frames, D.h * R), g = s.getContext('2d'); for (let f = 0; f < SPR.frames; f++) { g.setTransform(R, 0, 0, R, (f * D.w + D.x) * R, D.y * R); drawDeer(g, TAU * f / SPR.frames, COATS[k]); } SPR.deer[k] = s; yield; }
  SPR.D = D; const S = SPR.S = { w: 46, h: 40, x: 23, y: 26 };
  for (const t in TYPES) for (const m of MARKS) { const s = sheet(S.w * R, S.h * R), g = s.getContext('2d'); g.setTransform(R, 0, 0, R, S.x * R, S.y * R); drawSleigh(g, t, m); SPR.sleigh[t + m.id] = s; if (m.id === 'bell') yield; }
}

// One team in the sky. head and tail are {x, y, a}; flip eases between facing right (1) and left (-1).
function drawTeam(g, o) {
  const T = o.type, D = SPR.D, S = SPR.S, R = SPR.res, big = T.id === 'heavy' ? 1.12 : T.id === 'nimble' ? 0.86 : 1, f = o.flip, bob = Math.sin(o.time * 2.4 + o.seed) * (o.moving ? 0.6 : 1.3);
  g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
  const place = (n, dy, roll) => { g.save(); g.translate(n.x, n.y + dy); g.rotate(n.a + (roll || 0)); g.scale(1, f); };
  // Lantern light first, so everything stands against it.
  if (!o.ghost) { place(o.tail, bob); const l = LANTERN[T.id], fl = 0.85 + 0.15 * vnoise(o.time * 7, o.seed * 9); g.globalCompositeOperation = 'lighter'; glow(g, 4, -2, 34 * big, 0.3 * fl * g.globalAlpha, '#f3a850'); g.globalAlpha = o.alpha == null ? 1 : o.alpha; glow(g, l[0], l[1], 13, 0.75 * fl, '#ffc46c'); g.restore(); g.globalAlpha = o.alpha == null ? 1 : o.alpha; }
  // Reins.
  const hx = o.head.x - Math.cos(o.head.a) * 0.5, hy = o.head.y - Math.sin(o.head.a) * 0.5 + bob * 0.4, k = Math.cos(o.tail.a), q = Math.sin(o.tail.a);
  g.strokeStyle = 'rgba(214,170,104,.8)'; g.lineWidth = 0.55; for (const [u, v] of [[7, -3.6], [11, 3]]) { const x = o.tail.x + k * u - q * v * f, y = o.tail.y + q * u + k * v * f + bob; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + hx) / 2, (y + hy) / 2 + 1.6, hx, hy); g.stroke(); }
  const fr = off => ((Math.floor(o.gait * SPR.frames + off) % SPR.frames) + SPR.frames) % SPR.frames;
  const deer = (sh, off, dx, dy, sc) => { place(o.head, bob * 0.6); g.scale(sc, sc); g.drawImage(SPR.deer[sh], fr(off) * D.w * R, 0, D.w * R, D.h * R, dx - D.x, dy - D.y, D.w, D.h); g.restore(); };
  if (T.id !== 'nimble') deer('far', 3, 3.4, -2.4, 0.82 * big); deer('near', 0, 0, 0, 0.86 * big);
  if (T.id === 'heavy') { deer('near', 6, -7, 2.6, 0.84 * big); }
  place(o.tail, bob, o.tilt || 0); const w = 0.98; g.scale(w, w); g.drawImage(SPR.sleigh[T.id + o.mark.id], -S.x, -S.y, S.w, S.h); g.restore();
  g.restore();
}
