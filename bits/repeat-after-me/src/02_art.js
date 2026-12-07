// =====================================================================
// Illustration. Everything is painted procedurally onto canvases in a
// screen-print manner: flat inks, a second offset ink for shading, a
// little speckle, hand-wobbled edges. No packaged images.
// Art coordinates are "art units"; a subject's group is scaled by s.
// =====================================================================

// ---------- layout ----------
// Positions are fractions of the stage: the part of the screen clear of
// the HUD at the top and the phase line at the bottom.
const LAYOUTS = {
  portrait: {
    horizon: 0.42,
    heron: [0.79, 0.71], firefly: [0.45, 0.27], dragon: [0.23, 0.335],
    frog: [0.25, 0.81], padB: [0.50, 0.685], lily: [0.64, 0.915], sun: [0.64, 0.17, 0.20],
  },
  landscape: {
    horizon: 0.44,
    heron: [0.79, 0.70], firefly: [0.52, 0.22], dragon: [0.21, 0.36],
    frog: [0.31, 0.83], padB: [0.47, 0.71], lily: [0.65, 0.88], sun: [0.62, 0.12, 0.11],
  },
};

function computeLayout(W, H, area) {
  const top = area.top + 58, bottom = H - area.bottom - 88;
  const stage = { x: area.left + 10, y: top, w: W - area.left - area.right - 20, h: Math.max(200, bottom - top) };
  const portrait = W / H < 0.8;
  const T = portrait ? LAYOUTS.portrait : LAYOUTS.landscape;
  const s = portrait ? Math.min(stage.w / 400, stage.h / 590) : Math.min(stage.w / 680, stage.h / 540);
  const P = ([u, v]) => [stage.x + u * stage.w, stage.y + v * stage.h];
  const L = {
    W, H, area, stage, s, portrait,
    horizon: stage.y + T.horizon * stage.h,
    heron: P(T.heron), firefly: P(T.firefly), dragon: P(T.dragon),
    frog: P(T.frog), padB: P(T.padB), lily: P(T.lily),
  };
  L.sun = [stage.x + T.sun[0] * stage.w, stage.y + T.sun[1] * stage.h, T.sun[2] * Math.min(stage.w, stage.h * 0.8)];
  return L;
}

// ---------- canvas primitives ----------
// Painting surfaces live off screen. OffscreenCanvas where the WebView has
// it; otherwise a hidden canvas from the SDK (set by the director).
let makeSurface = null;
function paint(w, h, k, draw) {
  const cw = Math.max(2, Math.ceil(w * k)), ch = Math.max(2, Math.ceil(h * k));
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : makeSurface(cw, ch);
  c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.scale(c.width / w, c.height / h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g, w, h);
  return c;
}

function curve(g, pts, closed) {
  const n = pts.length; if (n < 2) return;
  const P = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  g.moveTo(pts[0][0], pts[0][1]);
  const end = closed ? n : n - 1;
  for (let i = 0; i < end; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) g.closePath();
}
const jitter = (pts, a, R) => pts.map(([x, y]) => [x + (R() - 0.5) * a, y + (R() - 0.5) * a]);
function bbox(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function ellipsePts(cx, cy, rx, ry, n, a0 = 0, a1 = TAU, rot = 0) {
  const out = [], cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
  }
  return out;
}
function speckle(g, b, color, n, R, r0, r1, alpha) {
  g.save(); g.fillStyle = color; g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.arc(b.x + R() * b.w, b.y + R() * b.h, lerp(r0, r1, R()), 0, TAU); g.fill();
  }
  g.restore();
}
// A flat ink shape with a crescent of second ink (offset copy), speckle
// and an optional slightly misregistered underprint.
function blob(g, pts, fill, R, o = {}) {
  const P = o.wob ? jitter(pts, o.wob, R) : pts;
  if (o.under) {
    g.save(); g.translate(o.under.dx, o.under.dy); g.globalAlpha = o.under.a || 0.6;
    g.beginPath(); curve(g, P, true); g.fillStyle = o.under.color; g.fill(); g.restore();
  }
  g.beginPath(); curve(g, P, true); g.fillStyle = fill; g.fill();
  const b = bbox(P);
  g.save(); g.beginPath(); curve(g, P, true); g.clip();
  if (o.shade) {
    g.beginPath(); g.rect(b.x - 99, b.y - 99, b.w + 198, b.h + 198);
    g.save(); g.translate(o.shade.dx, o.shade.dy); curve(g, P, true); g.restore();
    g.fillStyle = o.shade.color; g.fill('evenodd');
  }
  if (o.light) {
    g.beginPath(); g.rect(b.x - 99, b.y - 99, b.w + 198, b.h + 198);
    g.save(); g.translate(o.light.dx, o.light.dy); curve(g, P, true); g.restore();
    g.fillStyle = o.light.color; g.fill('evenodd');
  }
  if (o.fn) o.fn(b);
  const d = o.grain === undefined ? 0.05 : o.grain;
  if (d > 0) {
    const n = Math.min(1600, Math.round(b.w * b.h * d));
    speckle(g, b, C.ink, n, R, 0.25, 0.75, 0.16);
    speckle(g, b, C.paper2, Math.round(n * 0.6), R, 0.2, 0.6, 0.12);
  }
  g.restore();
  return b;
}
// A tapered ribbon along a centreline (necks, stems, legs, reeds).
function ribbon(pts, w0, w1, wf) {
  const n = pts.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const t = i / (n - 1), w = (wf ? wf(t) : lerp(w0, w1, t)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); Rr.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return L.concat(Rr.reverse());
}
function line(g, pts, color, width, alpha) {
  g.save(); g.globalAlpha = alpha === undefined ? 1 : alpha; g.strokeStyle = color; g.lineWidth = width;
  g.beginPath(); curve(g, pts, false); g.stroke(); g.restore();
}
// sample a smooth open curve at fraction t (polyline approximation)
function along(pts, t) {
  const n = pts.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  return [lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)];
}

// ---------- foliage ----------
// All leaves are drawn with the base at (0, 0) pointing up (-y).
function leafOutline(L, W, curl, n, shapeFn) {
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -L * t, x = curl * t * t * L;
    const hw = W * (shapeFn ? shapeFn(t) : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85));
    left.push([x - hw, y]); right.push([x + hw, y]);
  }
  return { left, right, mid: left.map((p, i) => [(p[0] + right[i][0]) / 2, p[1]]) };
}
function drawBlade(g, R, o) {
  const { L, W } = o, curl = o.curl || 0;
  const s = leafOutline(L, W, curl, 16, o.shapeFn);
  const all = s.left.concat(s.right.slice().reverse());
  blob(g, all, o.a, R, { grain: 0.03, shade: { dx: -W * 0.12, dy: 0, color: o.b } });
  // the shadow half
  g.save(); g.beginPath(); curve(g, all, true); g.clip();
  g.beginPath(); curve(g, s.mid.concat([[s.right[16][0] + W * 2, -L], [W * 3, 0]]), true);
  g.fillStyle = rgba(o.b, 0.55); g.fill(); g.restore();
  line(g, s.mid, o.vein, Math.max(0.8, W * 0.06), 0.8);
  if (o.veins) {
    for (let i = 2; i < 15; i += 1.6) {
      const t = i / 16, m = along(s.mid, t);
      for (const side of [-1, 1]) {
        const e = along(side < 0 ? s.left : s.right, Math.min(1, t + 0.07));
        line(g, [m, [lerp(m[0], e[0], 0.55), lerp(m[1], e[1], 0.5) - 1], [lerp(m[0], e[0], 0.92), e[1] + 1]], o.vein, Math.max(0.5, W * 0.025), 0.55);
      }
    }
  }
  if (o.tears) {
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < o.tears; i++) {
      const t = 0.25 + R() * 0.65, side = R() < 0.5 ? s.left : s.right, e = along(side, t), m = along(s.mid, t - 0.04);
      g.beginPath(); g.moveTo(e[0] + (e[0] - m[0]) * 0.2, e[1] - 2);
      g.lineTo(lerp(e[0], m[0], 0.75 + R() * 0.15), lerp(e[1], m[1], 0.8)); g.lineTo(e[0] + (e[0] - m[0]) * 0.2, e[1] + 1.5);
      g.fill();
    }
    g.restore();
  }
}
function drawMonstera(g, R, o) {
  const { L } = o, W = L * 0.48;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = -Math.PI / 2 + (i / 28) * TAU;
    const r = 1 - 0.18 * Math.pow(Math.max(0, Math.cos((a + Math.PI / 2) * 0.5 + Math.PI / 2)), 6);
    pts.push([Math.cos(a) * W * r, -L * 0.5 + Math.sin(a) * L * 0.5 * r]);
  }
  pts.push([0, -L * 0.06]);
  blob(g, pts, o.a, R, { grain: 0.025, shade: { dx: W * 0.08, dy: -L * 0.05, color: o.b } });
  line(g, [[0, 0], [W * 0.02, -L * 0.5], [-W * 0.05, -L * 0.96]], o.vein, L * 0.018, 0.8);
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const t = 0.18 + i * 0.12, side = i % 2 ? 1 : -1, y = -L * t;
    // slits from the edge
    g.beginPath(); g.moveTo(side * W * 1.1, y - 2); g.quadraticCurveTo(side * W * 0.55, y - 6, side * W * 0.18, y - 3);
    g.lineTo(side * W * 0.2, y + 1.6); g.quadraticCurveTo(side * W * 0.6, y - 1, side * W * 1.1, y + 4); g.fill();
    // windows near the midrib
    g.beginPath(); g.ellipse(-side * W * 0.32, y - L * 0.05, W * 0.06, L * 0.022, -side * 0.5, 0, TAU); g.fill();
  }
  g.restore();
}
function drawFrond(g, R, o) {
  const { L } = o, curl = o.curl || 0.35;
  const rach = []; for (let i = 0; i <= 12; i++) { const t = i / 12; rach.push([curl * t * t * L, -L * t]); }
  for (let i = 1; i < 30; i++) {
    const t = i / 30, p = along(rach, t), ll = L * 0.34 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.4);
    for (const side of [-1, 1]) {
      const a = side * (0.95 - t * 0.35) + (curl > 0 ? 0.25 : -0.25), tip = [p[0] + Math.sin(a) * ll, p[1] - Math.cos(a) * ll * 0.6 + ll * 0.35];
      const mid = [lerp(p[0], tip[0], 0.5), lerp(p[1], tip[1], 0.5) - ll * 0.12];
      g.beginPath(); curve(g, ribbon([p, mid, tip], 3.2 + L * 0.012, 0.3), true);
      g.fillStyle = (i + (side > 0 ? 1 : 0)) % 3 === 0 ? o.b : o.a; g.fill();
    }
  }
  g.beginPath(); curve(g, ribbon(rach, L * 0.022, L * 0.004), true); g.fillStyle = o.b; g.fill();
}
function drawFern(g, R, o) {
  const { L } = o, curl = o.curl || 0.2;
  const rach = []; for (let i = 0; i <= 14; i++) { const t = i / 14; rach.push([curl * Math.sin(t * 2.4) * L * 0.5, -L * t]); }
  for (let i = 1; i < 22; i++) {
    const t = i / 22, p = along(rach, t), ll = L * 0.2 * Math.sin(Math.PI * (0.1 + 0.9 * t)) * (1 - t * 0.5);
    for (const side of [-1, 1]) {
      const tip = [p[0] + side * ll, p[1] - ll * 0.45];
      const pts = [p, [lerp(p[0], tip[0], 0.3), p[1] - ll * 0.22], tip, [lerp(p[0], tip[0], 0.55), p[1] + ll * 0.05]];
      g.beginPath(); curve(g, pts, true); g.fillStyle = side > 0 ? o.b : o.a; g.fill();
    }
  }
  line(g, rach, o.b, L * 0.012);
}
function drawArrow(g, R, o) { // arrowhead / elephant-ear leaf on a stalk
  const { L } = o, W = L * 0.34, stalk = L * (o.stalk || 0.45), bl = L - stalk;
  line(g, [[0, 0], [W * 0.05, -stalk * 0.5], [0, -stalk]], o.b, L * 0.022);
  const top = -stalk;
  const pts = [[0, top + bl * 0.08], [-W * 0.5, top + bl * 0.25], [-W, top - bl * 0.05], [-W * 0.8, top - bl * 0.55], [-W * 0.2, top - bl * 0.92], [0, top - bl],
    [W * 0.25, top - bl * 0.9], [W * 0.85, top - bl * 0.5], [W, top - bl * 0.02], [W * 0.5, top + bl * 0.22]];
  blob(g, pts, o.a, R, { grain: 0.03, wob: 1.5, shade: { dx: -W * 0.12, dy: 0, color: o.b } });
  line(g, [[0, top], [0, top - bl * 0.95]], o.vein, L * 0.012, 0.8);
  for (let i = 1; i < 6; i++) {
    const y = top - bl * (0.1 + i * 0.15);
    line(g, [[0, y], [-W * 0.45, y - bl * 0.05], [-W * 0.75, y + bl * 0.02]], o.vein, L * 0.007, 0.5);
    line(g, [[0, y], [W * 0.45, y - bl * 0.05], [W * 0.75, y + bl * 0.02]], o.vein, L * 0.007, 0.5);
  }
}
function drawReeds(g, R, o) {
  const { L } = o, n = o.n || 7;
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * L * 0.03, h = L * (0.55 + R() * 0.45), bend = (R() - 0.5) * L * 0.35;
    const pts = [[x, 0], [x + bend * 0.2, -h * 0.4], [x + bend * 0.6, -h * 0.75], [x + bend, -h]];
    g.beginPath(); curve(g, ribbon(pts, L * 0.022, 0.4), true); g.fillStyle = i % 2 ? o.a : o.b; g.fill();
  }
}
function drawCattail(g, R, o) {
  const { L } = o;
  const st = [[0, 0], [L * 0.02, -L * 0.4], [L * 0.05, -L * 0.8], [L * 0.07, -L]];
  g.beginPath(); curve(g, ribbon(st, L * 0.018, L * 0.008), true); g.fillStyle = o.b; g.fill();
  const sp = [[L * 0.035, -L * 0.52], [L * 0.045, -L * 0.62], [L * 0.05, -L * 0.72]];
  g.beginPath(); curve(g, ribbon(sp, L * 0.05, L * 0.045, t => L * 0.05 * Math.sin(Math.PI * (0.15 + t * 0.7))), true);
  g.fillStyle = C.coralDark; g.fill();
  line(g, sp, mix(C.coralDark, C.ink, 0.35), L * 0.01, 0.5);
}
const LEAF_PAINTERS = { blade: drawBlade, monstera: drawMonstera, frond: drawFrond, fern: drawFern, arrow: drawArrow, reeds: drawReeds, cattail: drawCattail };

// Paint a leaf onto its own canvas. Returns canvas, size and anchor.
function leafCanvas(type, L, k, seed, colors, extra) {
  const R = rng(seed);
  const o = Object.assign({ L, W: L * 0.18, a: colors[0], b: colors[1], vein: colors[2] || rgba(C.mossLite, 0.6) }, extra || {});
  const w = L * 1.3, h = L * 1.08, ax = 0.5, ay = 0.96;
  const c = paint(w, h, k, g => { g.translate(w * ax, h * ay); LEAF_PAINTERS[type](g, R, o); });
  return { canvas: c, w, h, ax, ay };
}

// ---------- the back plate: sky, sun, tree lines, far bank ----------
function treeLine(g, R, W, base, hMin, hMax, color, kinds, step, s) {
  g.fillStyle = color;
  g.beginPath(); g.moveTo(-20, base + 4);
  let x = -20;
  const crowns = [];
  while (x < W + 30) {
    const h = lerp(hMin, hMax, R()), kind = kinds[Math.floor(R() * kinds.length)];
    const w = step * (0.7 + R() * 0.7);
    if (kind === 'cypress') { // narrow, lumpy spire
      const n = 7; for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(x + w * t, base - h * Math.pow(Math.sin(Math.PI * t), 1.6) * (0.85 + R() * 0.3)); }
    } else if (kind === 'dome') { // hammock canopy, a few rounded lobes
      const n = 4; for (let i = 0; i < n; i++) { const cx = x + w * (i + 0.5) / n, r = w / n * 0.75; g.arc(cx, base - h * (0.6 + 0.4 * Math.sin(Math.PI * (i + 0.5) / n)) + r * 0.4, r * (1 + R() * 0.3), Math.PI, 0); }
    } else { // sabal palm: trunk and a fan of spikes
      g.lineTo(x + w * 0.5, base - 2);
      crowns.push([x + w * 0.5, base - h, h * 0.3]);
    }
    x += w * (kind === 'palm' ? 0.7 : 0.82);
  }
  g.lineTo(W + 30, base + 4); g.closePath(); g.fill();
  for (const [cx, cy, r] of crowns) {
    line(g, [[cx, base], [cx + r * 0.1, (base + cy) / 2], [cx + (R() - 0.5) * r * 0.2, cy]], color, Math.max(1.5, 2.2 * s));
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (1.05 + i / 10 * 0.9) + (R() - 0.5) * 0.15;
      const tip = [cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.9 + r * 0.25];
      g.beginPath(); curve(g, ribbon([[cx, cy], [lerp(cx, tip[0], 0.5), lerp(cy, tip[1], 0.5) - r * 0.15], tip], r * 0.16, 0.5), true); g.fill();
    }
  }
}

function paintBack(L, k) {
  const { W, H, s } = L, R = rng(7);
  const hz = L.horizon;
  return paint(W, H, k, g => {
    // sky
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, mix(C.sky, C.pollen, 0.18)); sky.addColorStop(0.55, C.paper); sky.addColorStop(1, mix(C.paper, C.pollen, 0.35));
    g.fillStyle = sky; g.fillRect(0, 0, W, hz + 10);
    // the low sun, as concentric printed rings with banded lower half
    const [sx, sy, sr] = L.sun;
    for (let i = 3; i >= 1; i--) { g.beginPath(); g.arc(sx, sy, sr * (1 + i * 0.22), 0, TAU); g.fillStyle = rgba(C.coral, 0.07); g.fill(); }
    g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.clip();
    g.fillStyle = C.coral; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    g.fillStyle = mix(C.coral, C.pollen, 0.35); g.beginPath(); g.arc(sx - sr * 0.25, sy - sr * 0.3, sr * 0.75, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { const y = sy + sr * (0.25 + i * 0.2); g.fillStyle = mix(C.paper, C.pollen, 0.3); g.fillRect(sx - sr, y, sr * 2, sr * (0.03 + i * 0.022)); }
    speckle(g, { x: sx - sr, y: sy - sr, w: sr * 2, h: sr * 2 }, C.ink, 220, R, 0.2, 0.6, 0.1);
    g.restore();
    // long thin clouds
    for (let i = 0; i < 4; i++) {
      const cy = hz * (0.18 + i * 0.13) + (R() - 0.5) * 12, cx = W * (0.15 + R() * 0.7), cw = W * (0.18 + R() * 0.25);
      g.fillStyle = rgba(C.paper2, 0.7);
      g.beginPath(); g.ellipse(cx, cy, cw, 2.2 * s + R() * 2, 0, 0, TAU); g.fill();
    }
    // a few distant birds
    g.strokeStyle = rgba(C.forest, 0.55); g.lineWidth = Math.max(1, 1.1 * s);
    for (let i = 0; i < 3; i++) {
      const bx = W * (0.25 + i * 0.09 + R() * 0.05), by = hz * (0.33 + R() * 0.12), bw = (4 + R() * 3) * s;
      g.beginPath(); g.moveTo(bx - bw, by - bw * 0.3); g.quadraticCurveTo(bx - bw * 0.4, by - bw * 0.6, bx, by); g.quadraticCurveTo(bx + bw * 0.4, by - bw * 0.6, bx + bw, by - bw * 0.3); g.stroke();
    }
    const sh = L.stage.h;
    // far haze line
    treeLine(g, R, W, hz - 4, sh * 0.05, sh * 0.13, C.haze, ['cypress', 'dome', 'palm'], 34 * s, s);
    // middle line: palms and cypress
    treeLine(g, R, W, hz - 2, sh * 0.07, sh * 0.18, C.haze2, ['cypress', 'palm', 'dome', 'palm'], 40 * s, s);
    // the hammock behind the pond: a dark, tall mass where the firefly lives
    const fx = L.firefly[0], fy = L.firefly[1];
    g.fillStyle = C.jungle;
    g.beginPath(); g.moveTo(fx - W * 0.42, hz + 2);
    const lobes = 9;
    for (let i = 0; i <= lobes; i++) {
      const t = i / lobes, x = fx - W * 0.4 + t * W * 0.7;
      const hh = (hz - fy) * (0.55 + 0.75 * Math.pow(Math.sin(Math.PI * clamp(t * 1.05, 0, 1)), 0.7)) * (0.92 + R() * 0.14);
      const r = W * 0.7 / lobes * 0.75;
      g.arc(x, hz - hh + r * 0.6, r * (1 + R() * 0.35), Math.PI * 1.05, Math.PI * 1.95);
    }
    g.lineTo(fx + W * 0.36, hz + 2); g.closePath(); g.fill();
    // inner shade of the hammock, printed as a second ink
    g.save(); g.clip();
    g.fillStyle = rgba(C.forest, 0.55);
    for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(fx - W * 0.35 + R() * W * 0.65, hz - (hz - fy) * (0.1 + R() * 0.8), W * 0.06, (hz - fy) * 0.08, 0, 0, Math.PI); g.fill(); }
    g.restore();
    // hanging moss threads
    g.strokeStyle = rgba(C.haze, 0.45); g.lineWidth = Math.max(0.8, 0.9 * s);
    for (let i = 0; i < 16; i++) {
      const x = fx - W * 0.33 + R() * W * 0.6, y = hz - (hz - fy) * (0.3 + R() * 0.5), l = (8 + R() * 16) * s;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2 * s, y + l * 0.5, x - s, y + l); g.stroke();
    }
    // right bank: darker, lower
    treeLine(g, R, W, hz + 1, sh * 0.03, sh * 0.09, C.jungle, ['dome', 'dome', 'cypress'], 26 * s, s);
    // shoreline and sawgrass
    g.fillStyle = C.forest; g.fillRect(0, hz - 2, W, 6 * s);
    for (let x = -4; x < W + 4; x += 3 * s + R() * 5 * s) {
      const h = (4 + R() * 10) * s, lean = (R() - 0.5) * 6 * s;
      g.beginPath(); g.moveTo(x - 1.2 * s, hz + 2); g.lineTo(x + lean, hz - h); g.lineTo(x + 1.2 * s, hz + 2); g.fill();
    }
  });
}

// Static water-level dressing: drifting pads, banks of reeds. Placed
// away from the subjects so nothing decorative competes for a tap.
function paintWaterDecor(L, k, avoid) {
  const { W, H, s } = L, R = rng(31);
  return paint(W, H, k, g => {
    const free = (x, y, r) => avoid.every(([ax, ay, ar]) => Math.hypot(x - ax, (y - ay) * 1.4) > ar + r);
    let placed = 0;
    for (let i = 0; i < 160 && placed < 11; i++) {
      const y = lerp(L.horizon + 14 * s, H - L.area.bottom - 30, Math.pow(R(), 0.8));
      const depth = (y - L.horizon) / (H - L.horizon);
      const rx = (8 + 22 * depth) * s * (0.7 + R() * 0.6), x = R() * W;
      if (!free(x, y, rx)) continue;
      placed++;
      g.save(); g.translate(x, y); drawPad(g, R, rx, rx * 0.32, R() < 0.5 ? C.mossDark : C.jungleLite, R() * TAU); g.restore();
    }
    // reeds at both banks just below the horizon
    for (const side of [0, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = side ? W - (10 + R() * 40) * s : (10 + R() * 50) * s, y = L.horizon + (6 + i * 10) * s;
        if (!free(x, y - 20 * s, 10 * s)) continue;
        g.save(); g.translate(x, y); drawReeds(g, R, { L: (40 + R() * 30) * s, a: C.forest, b: C.jungle, n: 6 }); g.restore();
      }
    }
  });
}

// a lily pad in perspective, with its notch, at the current origin
function drawPad(g, R, rx, ry, color, notchA) {
  const pts = [], n = 26, gap = 0.2;
  for (let i = 0; i <= n; i++) { const a = notchA + gap + (TAU - 2 * gap) * (i / n); pts.push([Math.cos(a) * rx, Math.sin(a) * ry]); }
  pts.push([0, 0]);
  blob(g, pts, color, R, { wob: Math.min(1.5, rx * 0.05), grain: 0.04, shade: { dx: 0, dy: -ry * 0.18, color: mix(color, C.ink, 0.35) } });
  g.save(); g.globalAlpha = 0.35; g.strokeStyle = C.mossLite; g.lineWidth = Math.max(0.5, rx * 0.025);
  for (let i = 1; i < 10; i++) {
    const a = notchA + gap + (TAU - 2 * gap) * (i / 10);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rx * 0.85, Math.sin(a) * ry * 0.85); g.stroke();
  }
  g.restore();
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = mix(color, C.paper, 0.35); g.lineWidth = Math.max(0.6, rx * 0.03);
  g.beginPath(); g.ellipse(0, 0, rx * 0.97, ry * 0.95, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.restore();
}

// ---------- subjects ----------
// Each painter returns { canvas, w, h, ax, ay } with the anchor in 0..1.
function sprite(w, h, ax, ay, k, seed, draw) {
  const R = rng(seed);
  return { canvas: paint(w, h, k, g => { g.translate(w * ax, h * ay); draw(g, R); }), w, h, ax, ay };
}

const ART = {
  pad: (k, rx, ry, color, seed) => sprite(rx * 2 + 6, ry * 2 + 6, 0.5, 0.5, k, seed, (g, R) => drawPad(g, R, rx, ry, color, Math.PI * 0.35)),

  // ---- heron (faces left; origin at the feet, at the waterline) ----
  heronBody: k => sprite(160, 180, 0.47, 0.98, k, 11, (g, R) => {
    const leg = mix(C.pollenDark, C.forest, 0.35);
    for (const [hx, kx, fx] of [[8, 14, 12], [-4, -9, -10]]) {
      g.beginPath(); curve(g, ribbon([[hx, -118], [kx, -64], [fx, 0]], 4.6, 3.2), true); g.fillStyle = leg; g.fill();
      g.beginPath(); g.arc(kx, -64, 2.8, 0, TAU); g.fill();
    }
    // thigh feathering
    blob(g, [[-10, -126], [14, -126], [10, -110], [-6, -108]], C.blueInk, R, { grain: 0 });
    // body
    const body = [[-32, -150], [-16, -162], [10, -160], [38, -148], [60, -128], [80, -106], [62, -104], [40, -106], [16, -108], [-6, -112], [-24, -122], [-36, -136]];
    blob(g, body, C.blueMid, R, { wob: 1.2, grain: 0.06, shade: { dx: 3, dy: -4, color: C.blueInk } });
    // wing, layered coverts
    const wing = [[-12, -154], [20, -156], [48, -140], [78, -112], [86, -106], [58, -112], [30, -120], [4, -132], [-10, -142]];
    blob(g, wing, mix(C.blueMid, C.blueInk, 0.45), R, { grain: 0.05, light: { dx: 0, dy: 3, color: rgba(C.blue, 0.8) } });
    g.save(); g.strokeStyle = rgba(C.blue, 0.8); g.lineWidth = 1;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      const x = -4 + i * 11 + r * 6, y = -148 + r * 9 + i * 3.5;
      g.beginPath(); g.arc(x, y, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    }
    g.restore();
    // long primaries trailing off the back
    for (let i = 0; i < 5; i++) line(g, [[40 + i * 4, -122 + i], [64 + i * 5, -110 + i * 1.5], [82 + i * 4, -100 + i * 2]], C.ink, 1.4, 0.85);
    // breast plumes
    for (let i = 0; i < 6; i++) line(g, [[-30 + i * 2.5, -142], [-33 + i * 3, -126], [-28 + i * 3.5, -108 + R() * 6]], i % 2 ? C.paper : C.blue, 1.6, 0.9);
    // a touch of chestnut at the bend of the wing
    blob(g, [[-16, -150], [-8, -152], [-6, -144], [-14, -142]], C.coralDark, R, { grain: 0 });
  }),
  heronNeck: k => sprite(60, 140, 0.62, 0.96, k, 12, (g, R) => {
    const cl = [[0, 0], [-6, -18], [-14, -40], [-8, -64], [2, -86], [-1, -106], [-8, -122]];
    const outer = ribbon(cl, 16, 8.5);
    blob(g, outer, C.blueMid, R, { grain: 0.06 });
    g.save(); g.beginPath(); curve(g, outer, true); g.clip();
    g.beginPath(); curve(g, ribbon(cl.map(([x, y]) => [x - 5, y]), 9, 5), true); g.fillStyle = C.paper; g.fill();
    for (let i = 1; i < 12; i++) { const p = along(cl, i / 12); line(g, [[p[0] - 6, p[1] - 1.5], [p[0] - 4.5, p[1] + 2]], C.ink, 1.1, 0.7); }
    g.restore();
  }),
  heronHead: k => sprite(120, 46, 0.66, 0.62, k, 13, (g, R) => {
    // beak
    blob(g, [[-12, -9], [-40, -6], [-70, -1.5], [-40, 0], [-12, 2]], C.pollen, R, { grain: 0.03 });
    blob(g, [[-12, -2.5], [-42, -1.2], [-69, -1.2], [-40, 0.8], [-12, 2]], C.pollenDark, R, { grain: 0 });
    // head
    blob(g, ellipsePts(-3, -4, 13, 9.5, 18), C.paper, R, { grain: 0.04, shade: { dx: 0, dy: -3, color: C.blue } });
    blob(g, [[-14, -9], [-6, -14], [6, -13], [14, -8], [4, -7], [-8, -8]], C.ink, R, { grain: 0 });
    // plume
    g.beginPath(); curve(g, ribbon([[4, -10], [22, -8], [40, -2], [50, 3]], 3.6, 0.4), true); g.fillStyle = C.ink; g.fill();
    // eye and lore
    g.fillStyle = C.pollen; g.beginPath(); g.arc(-8, -5, 2.6, 0, TAU); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.arc(-8.4, -5, 1.25, 0, TAU); g.fill();
    line(g, [[-12, -6], [-6, -4.5], [6, -5]], C.ink, 1.2, 0.7);
  }),

  // ---- frog (faces right; origin under its belly, on the pad) ----
  frogSit: k => sprite(84, 64, 0.5, 0.94, k, 21, (g, R) => {
    const skin = C.moss, back = C.mossDark;
    // hind thigh and folded shin
    blob(g, ellipsePts(-12, -17, 15, 10, 16, 0, TAU, -0.35), skin, R, { grain: 0.05, shade: { dx: 2, dy: 3, color: back } });
    g.beginPath(); curve(g, ribbon([[-24, -7], [-8, -4], [10, -3]], 7, 4.5), true); g.fillStyle = skin; g.fill();
    // body
    const body = [[-24, -15], [-27, -26], [-19, -38], [-5, -44], [9, -46], [21, -43], [28, -36], [30, -29], [25, -21], [13, -15], [0, -11], [-14, -10]];
    blob(g, body, skin, R, { wob: 0.8, grain: 0.05, shade: { dx: 2, dy: 3.5, color: back } });
    // belly and jaw, and the flank stripe
    blob(g, [[-18, -13], [0, -10], [16, -14], [27, -22], [20, -23], [4, -19], [-14, -17]], C.paper, R, { grain: 0.03 });
    line(g, [[-23, -22], [-8, -27], [10, -26]], C.paper2, 1.4, 0.85);
    line(g, [[-22, -20.5], [-8, -25], [8, -24.5]], C.blue, 1, 0.8);
    for (let i = 0; i < 5; i++) { g.fillStyle = rgba(C.jungle, 0.55); g.beginPath(); g.arc(-16 + i * 7 + R() * 3, -33 + R() * 4, 1.2 + R(), 0, TAU); g.fill(); }
    // foot and arm with toe pads
    g.beginPath(); curve(g, ribbon([[8, -3], [16, -2], [24, -1.5]], 4, 2.2), true); g.fillStyle = skin; g.fill();
    g.beginPath(); curve(g, ribbon([[13, -22], [17, -12], [19, -3]], 5.5, 3.2), true); g.fill();
    g.fillStyle = C.coral;
    for (const [x, y] of [[24, -2], [27, -1.2], [20, -1.5], [16, -1], [22, -0.6]]) { g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); }
    // eye
    g.fillStyle = skin; g.beginPath(); g.arc(17, -43, 9, 0, TAU); g.fill();
    g.fillStyle = C.coral; g.beginPath(); g.arc(17.5, -43.5, 7, 0, TAU); g.fill();
    g.fillStyle = C.coralDark; g.beginPath(); g.arc(18.5, -42, 5, 0.2, Math.PI * 1.1); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(17.5, -43.5, 1.6, 5, 0, 0, TAU); g.fill();
    g.fillStyle = C.paper2; g.beginPath(); g.arc(15, -46.5, 1.4, 0, TAU); g.fill();
    line(g, [[29, -30], [24, -28.5], [17, -28]], C.ink, 1, 0.75);
    g.fillStyle = C.ink; g.beginPath(); g.arc(28, -36, 0.8, 0, TAU); g.fill();
  }),
  frogLeap: k => sprite(124, 44, 0.52, 0.6, k, 22, (g, R) => {
    const skin = C.moss, back = C.mossDark;
    for (const off of [3, 0]) {
      const c = off ? back : skin;
      g.beginPath(); curve(g, ribbon([[-14, -2 + off], [-34, 3 + off], [-52, 1 + off], [-60, -2 + off]], 9, 3.5), true); g.fillStyle = c; g.fill();
    }
    g.fillStyle = C.coral;
    for (const [x, y] of [[-61, -3], [-62, 0], [-60, 2.5]]) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    const body = [[-22, -4], [-16, -12], [0, -16], [16, -16], [27, -11], [31, -5], [25, 1], [8, 4], [-10, 4], [-20, 1]];
    blob(g, body, skin, R, { grain: 0.05, shade: { dx: 0, dy: 3, color: back } });
    blob(g, [[-14, 2], [6, 3.5], [24, 0], [16, -2], [-4, -1]], C.paper, R, { grain: 0 });
    line(g, [[-18, -4], [0, -7], [14, -7]], C.blue, 1, 0.8);
    g.beginPath(); curve(g, ribbon([[16, 1], [26, 7], [34, 10]], 4.5, 2.4), true); g.fillStyle = skin; g.fill();
    g.fillStyle = C.coral; for (const [x, y] of [[35, 10], [33, 12], [36, 8]]) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    g.fillStyle = skin; g.beginPath(); g.arc(18, -14, 7.5, 0, TAU); g.fill();
    g.fillStyle = C.coral; g.beginPath(); g.arc(18.5, -14.5, 5.8, 0, TAU); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(18.5, -14.5, 1.4, 4.2, 0, 0, TAU); g.fill();
  }),
  frogLid: k => sprite(22, 20, 0.5, 0.02, k, 23, (g, R) => {
    blob(g, ellipsePts(0, 9, 9.4, 9.4, 20, Math.PI, TAU).concat([[9.4, 9], [-9.4, 9]]), C.moss, R, { grain: 0 });
    blob(g, ellipsePts(0, 9, 9.4, 9.4, 20, 0, Math.PI), C.moss, R, { grain: 0 });
    line(g, [[-8, 17], [0, 18.6], [8, 17]], C.mossDark, 1.2);
  }),
  frogThroat: k => sprite(22, 14, 0.5, 0.5, k, 24, (g, R) => { blob(g, ellipsePts(0, 0, 8.5, 5, 16), C.paper2, R, { grain: 0, shade: { dx: 0, dy: -1.5, color: C.paperDim } }); }),

  // ---- water lily ----
  petal: (k, front, seed) => sprite(26, 60, 0.5, 0.95, k, seed, (g, R) => {
    const pts = [[0, 0], [-7.5, -12], [-10, -28], [-6.5, -45], [0, -55], [6.5, -45], [10, -28], [7.5, -12]];
    blob(g, pts, front ? C.paper2 : C.paperDim, R, {
      grain: 0.03, shade: { dx: 2, dy: 0, color: front ? C.paperDim : mix(C.paperDim, C.blueMid, 0.3) },
      fn: b => { const gr = g.createLinearGradient(0, -56, 0, -30); gr.addColorStop(0, rgba(C.coral, 0.55)); gr.addColorStop(1, rgba(C.coral, 0)); g.fillStyle = gr; g.fillRect(b.x, b.y, b.w, b.h); },
    });
    line(g, [[0, -3], [0.5, -28], [0, -50]], rgba(C.paperDim, 1), 0.9, 0.8);
  }),
  lilyHeart: k => sprite(34, 26, 0.5, 0.62, k, 31, (g, R) => {
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (1.08 + i / 14 * 0.84), x = Math.cos(a) * 9, y = Math.sin(a) * 9;
      line(g, [[x * 0.4, -1], [x, y - 1]], i % 2 ? C.pollen : C.pollenDark, 1.6);
    }
    blob(g, ellipsePts(0, 0, 8.5, 4.2, 16), C.pollen, R, { grain: 0.06, shade: { dx: 0, dy: -1.4, color: C.pollenDark } });
  }),

  // ---- dragonfly (seen from above, facing left; origin at the thorax) ----
  dragonBody: k => sprite(90, 22, 0.3, 0.5, k, 41, (g, R) => {
    const ab = []; for (let i = 0; i <= 10; i++) ab.push([6 + i * 5.2, Math.sin(i * 0.4) * 0.6]);
    blob(g, ribbon(ab, 5, 2.4), C.coral, R, { grain: 0.04, shade: { dx: 0, dy: -1.2, color: C.coralDark } });
    for (let i = 1; i < 10; i++) { const p = along(ab, i / 10); line(g, [[p[0], p[1] - 2.6], [p[0], p[1] + 2.6]], C.ink, 1, 0.75); }
    line(g, [[57, 0], [61, -1.8]], C.ink, 0.9); line(g, [[57, 0], [61, 1.8]], C.ink, 0.9);
    blob(g, ellipsePts(0, 0, 8, 5.2, 16), C.jungle, R, { grain: 0.04, light: { dx: 0, dy: 1.4, color: C.jungleLite } });
    line(g, [[-5, -2], [5, -2.5]], C.pollen, 1, 0.9); line(g, [[-5, 2], [5, 2.5]], C.pollen, 1, 0.9);
    g.fillStyle = C.blueInk; g.beginPath(); g.ellipse(-11, -3, 4, 3.4, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-11, 3, 4, 3.4, 0, 0, TAU); g.fill();
    g.fillStyle = C.blue; g.beginPath(); g.arc(-12, -4, 1.3, 0, TAU); g.fill(); g.beginPath(); g.arc(-12, 2, 1.3, 0, TAU); g.fill();
  }),
  wing: (k, hind) => sprite(18, 52, 0.5, 0.97, k, hind ? 43 : 42, (g, R) => {
    const wd = hind ? 6.5 : 5.2;
    const pts = [[-1.6, 0], [-wd * 0.8, -10], [-wd, -30], [-wd * 0.6, -45], [0, -48], [wd * 0.6, -43], [wd * 0.8, -26], [wd * 0.5, -8], [1.6, 0]];
    g.beginPath(); curve(g, pts, true); g.fillStyle = rgba(C.blue, 0.42); g.fill();
    g.save(); g.clip();
    g.fillStyle = rgba(C.paper2, 0.25); g.fillRect(-wd, -48, wd, 48);
    g.strokeStyle = rgba(C.ink, 0.28); g.lineWidth = 0.45;
    for (let y = -4; y > -46; y -= 3.2) { g.beginPath(); g.moveTo(-wd, y + 1); g.lineTo(wd, y - 1); g.stroke(); }
    g.restore();
    line(g, [[-wd * 0.55, -2], [-wd * 0.75, -26], [-wd * 0.3, -46]], rgba(C.ink, 0.6), 0.7);
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(-wd * 0.5, -40, 1, 2.4, 0.2, 0, TAU); g.fill();
    g.beginPath(); curve(g, pts, true); g.strokeStyle = rgba(C.blueInk, 0.6); g.lineWidth = 0.6; g.stroke();
  }),

  // ---- firefly ----
  fireflyBody: k => sprite(18, 28, 0.5, 0.45, k, 51, (g, R) => {
    blob(g, ellipsePts(0, 7, 4.2, 6, 14), C.pollen, R, { grain: 0 });
    g.fillStyle = C.paper2; g.beginPath(); g.ellipse(0, 9, 2.4, 3.4, 0, 0, TAU); g.fill();
    blob(g, [[-4.6, -3], [0, -4], [4.6, -3], [4, 6], [0, 4], [-4, 6]], C.ink, R, { grain: 0 });
    line(g, [[0, -3.5], [0, 5]], C.jungleLite, 0.6);
    blob(g, ellipsePts(0, -6, 4, 2.8, 14), C.coral, R, { grain: 0 });
    g.fillStyle = C.ink; g.beginPath(); g.arc(0, -6, 1.2, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -9.2, 1.6, 0, TAU); g.fill();
    line(g, [[-1, -10], [-4, -13]], C.ink, 0.6); line(g, [[1, -10], [4, -13]], C.ink, 0.6);
  }),
  glow: k => {
    const c = paint(64, 64, Math.min(k, 2), g => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,246,190,1)'); gr.addColorStop(0.12, 'rgba(240,228,140,0.85)');
      gr.addColorStop(0.4, 'rgba(210,198,110,0.28)'); gr.addColorStop(1, 'rgba(210,198,110,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    return { canvas: c, w: 64, h: 64, ax: 0.5, ay: 0.5 };
  },
  rays: k => {
    const c = paint(64, 64, Math.min(k, 2), g => {
      g.translate(32, 32);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, r0 = 9, r1 = i % 2 ? 22 : 29;
        g.strokeStyle = 'rgba(240,228,150,0.8)'; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
    });
    return { canvas: c, w: 64, h: 64, ax: 0.5, ay: 0.5 };
  },
  ring: k => sprite(60, 22, 0.5, 0.5, k, 61, (g) => {
    g.strokeStyle = rgba(C.paper, 0.75); g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(0, 0, 27, 8.5, 0, 0, TAU); g.stroke();
  }),
};
