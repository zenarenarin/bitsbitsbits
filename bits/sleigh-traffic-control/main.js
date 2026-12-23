// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// SLEIGH TRAFFIC CONTROL. Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_util.js ----
// Shared maths, seeded randomness and small geometry helpers.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const hypot = (x, y) => Math.sqrt(x * x + y * y);

function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.shuffle = arr => { const o = arr.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = o[i]; o[i] = o[j]; o[j] = t; } return o; };
  return r;
}

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, oct) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
  return s / n;
}

function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  const x = px - ax - dx * t, y = py - ay - dy * t;
  return x * x + y * y;
}
function inPoly(px, py, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

// ---- 01_types.js ----
// The gameplay plane, the simulation constants and the four kinds of sleigh.
// Every interactive coordinate in the game is in plane units: 400 wide, 520 high, y down.
const PLANE = { w: 400, h: 520, minX: 14, maxX: 386, minY: 16, maxY: 476 };
const DT = 1 / 60;               // one simulation step, for prediction and for live flight alike
const CAUTION_MARGIN = 9;        // separation above contact that still earns an amber marker
const NEAR_MARGIN = 6;           // separation above contact that counts as a close call
const HOLD_SECONDS = 1.5;
const MAX_DELAY = 4;
const DROP_HEIGHT = 19;          // sleighs release their present this far above the chimney mouth

// speed, accel: plane units per second. radius: collision radius of each body node.
// gap: distance along the route between the reindeer node and the sleigh node. turn: minimum turning radius.
const TYPES = {
  standard: { id: 'standard', name: 'Standard', speed: 60, accel: 62, radius: 9, gap: 25, turn: 24 },
  heavy:    { id: 'heavy',    name: 'Heavy',    speed: 46, accel: 22, radius: 12, gap: 31, turn: 46 },
  express:  { id: 'express',  name: 'Express',  speed: 94, accel: 110, radius: 9, gap: 25, turn: 34 },
  nimble:   { id: 'nimble',   name: 'Nimble',   speed: 52, accel: 90, radius: 6.5, gap: 20, turn: 12 }
};

// Identity is a colour and a symbol, so it never rests on colour alone.
const MARKS = [
  { id: 'star',  name: 'Star',  color: '#f0d79a', rgb: [240, 215, 154] },
  { id: 'moon',  name: 'Moon',  color: '#a9d3e6', rgb: [169, 211, 230] },
  { id: 'pine',  name: 'Pine',  color: '#b3cc9d', rgb: [179, 204, 157] },
  { id: 'bell',  name: 'Bell',  color: '#e6ad8a', rgb: [230, 173, 138] },
  { id: 'flake', name: 'Flake', color: '#cdbde2', rgb: [205, 189, 226] }
];

// ---- 02_town.js ----
// The town. Buildings are real boxes in a street seen through one fixed perspective; what is
// painted and what a sleigh can hit both come from the same projected outlines on the gameplay plane.
const VIEW = { vx: 200, vy: 500, f: 400, eye: 3.2 };
const project = (X, Y, Z) => [VIEW.vx + VIEW.f * X / Z, VIEW.vy - VIEW.f * (Y - VIEW.eye) / Z];
const worldX = (sx, z) => (sx - VIEW.vx) * z / VIEW.f;
const worldY = (sy, z) => (VIEW.vy - sy) * z / VIEW.f + VIEW.eye;
const units = (s, z) => s * z / VIEW.f;       // a length on the plane, as a length in the street at depth z

// A flat wall in the street: origin, a horizontal unit direction, height is always up. Old walls lean a little.
function wall(ox, oz, ex, ez, w, lean) { return { ox, oz, ex, ez, w, at(u, y) { return project(ox + ex * u + (lean || 0) * y, y, oz + ez * u); } }; }

// A house. sx: ridge position on the plane, top: ridge height on the plane, sw: front width on the plane.
// Roofs are drawn as seen from a little above the street, so their snow shows. `broad` turns the long slope to us.
function makeHouse(s) {
  const z = s.z, side = s.side, yaw = s.yaw, lean = s.lean || 0, near = -side;
  const w = units(s.sw, z), d = w * (s.depth || (s.broad ? 0.9 : 1.9));
  const ridge = worldY(s.top, z), rise = w * (s.pitch || 1.05), eave = ridge - rise, px = VIEW.f / z;
  const ex = Math.cos(yaw), ez = Math.sin(yaw) * side;           // along the front
  const bx = -Math.sin(yaw) * side, bz = Math.cos(yaw);          // away from the viewer
  const cx = worldX(s.sx, z) - lean * ridge, cz = z;
  const front = wall(cx - ex * w / 2, cz - ez * w / 2, ex, ez, w, lean);
  const flank = wall(cx + ex * near * w / 2, cz + ez * near * w / 2, bx, bz, d, lean);
  const F = (u, y) => front.at(u, y), eY = flank.at(0, eave)[1], drop = rise * px * 0.1;
  const flankTop = t => [flank.at(t, eave)[0], eY + drop * t / d];
  let ridgeAt, roofAt, frontPoly, flankPoly, roofPoly, perch;
  if (s.broad) {
    // Ridge runs along the front; the slope climbs back from the front eaves; the gable is on the flank.
    const back = d / 2, r0 = project(cx - ex * w / 2 + bx * back + lean * ridge, ridge, cz - ez * w / 2 + bz * back), r1 = project(cx + ex * w / 2 + bx * back + lean * ridge, ridge, cz + ez * w / 2 + bz * back);
    r0[1] = s.top - 1.5; r1[1] = s.top + 1.5;
    ridgeAt = t => [lerp(r0[0], r1[0], t / w), lerp(r0[1], r1[1], t / w)];
    roofAt = (t, q) => { const a = ridgeAt(t), b = F(t, eave); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    const apex = near < 0 ? r0 : r1;
    frontPoly = [F(0, 0), F(0, eave), F(w, eave), F(w, 0)];
    flankPoly = [flank.at(0, 0), flank.at(0, eave), apex, flankTop(d), flank.at(d, 0)];
    roofPoly = [r0, r1, F(w, eave), F(0, eave)];
    perch = ridgeAt(w * (near < 0 ? s.ct * 1.5 + 0.12 : 0.88 - s.ct * 1.5));
  } else {
    const apex = F(w / 2, ridge);
    ridgeAt = t => [project(cx + bx * t + lean * ridge, ridge, cz + bz * t)[0], apex[1] + drop * t / d];
    roofAt = (t, q) => { const a = ridgeAt(t), b = flankTop(t); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    frontPoly = [F(0, 0), F(0, eave), apex, F(w, eave), F(w, 0)];
    flankPoly = [flank.at(0, 0), flankTop(0), flankTop(d), flank.at(d, 0)];
    roofPoly = [ridgeAt(0), ridgeAt(d), flankTop(d), flankTop(0)];
    perch = ridgeAt(d * s.ct); perch[0] += near * 2.2;
  }
  // Chimney: a square stack through the ridge.
  const cw = units(s.cw || 11, z), ch = units(s.ch || 17, z), qx = worldX(perch[0], z), ry = worldY(perch[1], z), foot = ry - rise * 0.2, head = ry + ch;
  const cf = wall(qx - ex * cw / 2, z - ez * cw / 2, ex, ez, cw), cn = wall(qx + ex * near * cw / 2, z + ez * near * cw / 2, bx, bz, cw);
  const stack = hull([cf.at(0, foot), cf.at(cw, foot), cf.at(0, head), cf.at(cw, head), cn.at(cw, foot), cn.at(cw, head)]);
  const mouth = project(qx + bx * cw / 2, head, z + bz * cw / 2);
  return {
    kind: 'house', broad: !!s.broad, z, side, near, w, d, px, eave, ridge, rise, front, flank, flankTop, ridgeAt, roofAt, frontPoly, flankPoly, roofPoly, spec: s,
    chimney: { cf, cn, cw, foot, head, x: mouth[0], y: mouth[1], drop: { x: mouth[0], y: mouth[1] - DROP_HEIGHT } },
    polys: [frontPoly, flankPoly, roofPoly, stack]
  };
}

// A church or clock tower: shaft, belfry, spire and corner pinnacles.
function makeTower(s) {
  const z = s.z, w = units(s.sw, z), side = s.sx < 200 ? 1 : -1, yaw = s.yaw || 0.5;
  const ex = Math.cos(yaw), ez = Math.sin(yaw) * side, bx = -Math.sin(yaw) * side, bz = Math.cos(yaw);
  const cx = worldX(s.sx, z), near = -side;
  const shaft = worldY(s.shaft, z), tip = worldY(s.top, z);
  // Centre of the plan sits on (cx, z).
  const box = (hw, y0, y1) => {
    const p = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const y of [y0, y1]) p.push(project(cx + ex * a * hw + bx * b * hw, y, z + ez * a * hw + bz * b * hw));
    return hull(p);
  };
  const hw = w / 2;
  const front = wall(cx - ex * hw - bx * hw, z - ez * hw - bz * hw, ex, ez, w);
  const flank = wall(cx + ex * near * hw - bx * hw, z + ez * near * hw - bz * hw, bx, bz, w);
  const apex = project(cx, tip, z);
  const corner = (a, b, y, k) => project(cx + (ex * a + bx * b) * hw * (k || 1), y, z + (ez * a + bz * b) * hw * (k || 1));
  const spire = hull([corner(-1, -1, shaft, 0.86), corner(1, -1, shaft, 0.86), corner(-1, 1, shaft, 0.86), corner(1, 1, shaft, 0.86), apex]);
  const pin = units(s.sw * 0.62, z);
  const pins = [[-1, -1], [1, -1], [near, 1]].map(([a, b]) => ({ base: corner(a, b, shaft, 0.92), tip: corner(a, b, shaft + pin, 0.92), w: s.sw * 0.13 }));
  const polys = [box(hw, 0, shaft), spire];
  for (const p of pins) polys.push([[p.base[0] - p.w, p.base[1]], [p.tip[0], p.tip[1]], [p.base[0] + p.w, p.base[1]]]);
  return { kind: 'tower', z, w, hw, shaft, tip, front, flank, near, side, corner, apex, pins, spec: s, polys, spire };
}

// A stone bridge joining twin towers into a city gate. Sleighs cross above it, between the spires.
function makeBridge(a, b, deckTop, deckBottom) {
  const z = Math.max(a.z, b.z) + 0.01;
  const x0 = a.spec.sx, x1 = b.spec.sx, mid = (x0 + x1) / 2;
  const half = (x1 - x0) / 2 - Math.max(a.spec.sw, b.spec.sw) * 0.5, poly = [[x0, deckTop], [mid, deckTop - 5], [x1, deckTop], [x1, deckBottom + half * 0.62]];
  for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14; poly.push([mid + Math.cos(t) * half, deckBottom + half * 0.62 - Math.sin(t) * half * 0.62]); }
  poly.push([x0, deckBottom + half * 0.62]);
  return { kind: 'bridge', z, x0, x1, mid, half, deckTop, deckBottom, polys: [poly], poly };
}

function makeTown(spec) {
  const houses = spec.houses.map(makeHouse), towers = (spec.towers || []).map(makeTower), bridges = [];
  for (const b of spec.bridges || []) bridges.push(makeBridge(towers[b.a], towers[b.b], b.top, b.bottom));
  // The far end of the street: small roofs, solid like the rest, but never a destination.
  const far = (spec.far || []).map(makeHouse); for (const h of far) h.far = true;
  const solids = houses.concat(towers, bridges, far).sort((p, q) => q.z - p.z);
  return { spec, houses, towers, bridges, far, solids, field: null };
}

// Signed clearance to the nearest building, sampled on a grid over the plane. Negative is inside.
const FIELD = { cell: 4, nx: 101, ny: 131 };
function* buildField(town) {
  const { cell, nx, ny } = FIELD, g = new Float32Array(nx * ny);
  const polys = [];
  for (const s of town.solids) for (const p of s.polys) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    polys.push({ p, x0, y0, x1, y1 });
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = i * cell, y = j * cell;
      let best = 70, inside = false;
      for (const o of polys) {
        const ox = Math.max(o.x0 - x, 0, x - o.x1), oy = Math.max(o.y0 - y, 0, y - o.y1);
        const lim = inside ? 1e9 : best;
        if (ox * ox + oy * oy >= lim * lim) continue;
        let m = 1e9; const p = o.p;
        for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const e = segDist2(x, y, p[a][0], p[a][1], p[b][0], p[b][1]); if (e < m) m = e; }
        m = Math.sqrt(m);
        if (inPoly(x, y, p)) { best = inside ? Math.max(best, m) : m; inside = true; }
        else if (!inside && m < best) best = m;
      }
      g[j * nx + i] = inside ? -best : best;
    }
    if (j % 12 === 11) yield;
  }
  town.field = g;
  return g;
}
function clearance(town, x, y) {
  const { cell, nx, ny } = FIELD, g = town.field;
  const fx = clamp(x / cell, 0, nx - 1.001), fy = clamp(y / cell, 0, ny - 1.001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * nx + i;
  return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + nx] * (1 - u) + g[k + nx + 1] * u) * v;
}
function clearanceGrad(town, x, y) {
  const h = 3, gx = clearance(town, x + h, y) - clearance(town, x - h, y), gy = clearance(town, x, y + h) - clearance(town, x, y - h);
  const l = hypot(gx, gy);
  return l > 1e-4 ? [gx / l, gy / l] : [0, -1];
}

// ---- 03_route.js ----
// Routes: keep the drawn line out of buildings, smooth it, hold it to the sleigh's turning radius.
const inPlane = p => ({ x: clamp(p.x, PLANE.minX, PLANE.maxX), y: clamp(p.y, PLANE.minY, PLANE.maxY) });

function pushOut(town, p, need) {
  let q = inPlane(p);
  for (let i = 0; i < 14; i++) {
    const c = clearance(town, q.x, q.y);
    if (c >= need) return q;
    const g = clearanceGrad(town, q.x, q.y);
    q = inPlane({ x: q.x + g[0] * (need - c + 0.6), y: q.y + g[1] * (need - c + 0.6) });
  }
  return clearance(town, q.x, q.y) >= need - 1 ? q : null;
}
function lineClear(town, a, b, need) {
  const L = hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 3));
  for (let i = 1; i <= n; i++) if (clearance(town, lerp(a.x, b.x, i / n), lerp(a.y, b.y, i / n)) < need) return false;
  return true;
}

// Shortest way through open sky on an 8-unit grid. `extra(x, y)` adds cost, used to ask for alternatives.
const AS = { cell: 8, nx: 50, ny: 60 };
function findPath(town, a, b, need, extra, maxLen) {
  const { cell, nx, ny } = AS, N = nx * ny, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const id = p => clamp(Math.floor(p.y / cell), 0, ny - 1) * nx + clamp(Math.floor(p.x / cell), 0, nx - 1);
  const cx = i => (i % nx + 0.5) * cell, cy = i => (Math.floor(i / nx) + 0.5) * cell;
  const s = id(a), e = id(b), hx = cx(e), hy = cy(e), heap = [];
  const push = (k, v) => { let i = heap.length; heap.push([k, v]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; const t = heap[c]; heap[c] = heap[i]; heap[i] = t; i = c; } } return r; };
  g[s] = 0; push(0, s);
  while (heap.length) {
    const i = pop()[1];
    if (done[i]) continue; done[i] = 1;
    if (i === e) break;
    if (maxLen && g[i] > maxLen) return null;
    const ix = i % nx, iy = (i / nx) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const jx = ix + dx, jy = iy + dy; if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue;
      const j = jy * nx + jx; if (done[j]) continue;
      const x = cx(j), y = cy(j), c = clearance(town, x, y);
      if (j !== e && (c < need || y < PLANE.minY || y > PLANE.maxY || x < PLANE.minX || x > PLANE.maxX)) continue;
      const cost = g[i] + cell * (dx && dy ? 1.4142 : 1) * (1 + (c < need + 8 ? 0.25 : 0) + (extra ? extra(x, y) : 0));
      if (cost < g[j]) { g[j] = cost; from[j] = i; push(cost + hypot(x - hx, y - hy), j); }
    }
  }
  if (!done[e]) return null;
  const cells = []; for (let i = e; i !== -1; i = from[i]) cells.push({ x: cx(i), y: cy(i) });
  cells.reverse(); cells[0] = { x: a.x, y: a.y }; cells[cells.length - 1] = { x: b.x, y: b.y };
  if (extra) return cells;
  const out = [cells[0]]; let k = 0;
  while (k < cells.length - 1) { let j = cells.length - 1; while (j > k + 1 && !lineClear(town, cells[k], cells[j], need)) j--; out.push(cells[j]); k = j; }
  return out;
}

// Add one pointer sample to a line being drawn. Returns false when a building stops it.
function extendDraft(town, pts, raw, type) {
  const need = type.radius + 1.5, last = pts[pts.length - 1];
  const p = pushOut(town, raw, need);
  if (!p) return false;
  const n = pts.length;
  // Drawing back over the line rubs it out.
  while (pts.length > 1) {
    const a = pts[pts.length - 1], b = pts[pts.length - 2], ux = a.x - b.x, uy = a.y - b.y, vx = p.x - a.x, vy = p.y - a.y;
    const l = hypot(ux, uy) * hypot(vx, vy);
    if (l > 0.01 && (ux * vx + uy * vy) / l < -0.8 && segDist2(p.x, p.y, a.x, a.y, b.x, b.y) < 60) pts.pop(); else break;
  }
  if (pts.length !== n) { const a = pts[pts.length - 1]; if (hypot(p.x - a.x, p.y - a.y) > 2 && lineClear(town, a, p, need - 1)) pts.push(p); return true; }
  const L = hypot(p.x - last.x, p.y - last.y);
  if (L < 3) return true;
  if (lineClear(town, last, p, need - 1)) { pts.push(p); return true; }
  const way = findPath(town, last, p, need, null, L * 2.2 + 50);
  if (!way) return false;
  for (let i = 1; i < way.length; i++) pts.push(way[i]);
  return true;
}

function resample(pts, step) {
  let L = 0; for (let i = 1; i < pts.length; i++) L += hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const n = Math.max(2, Math.round(L / step)), out = [{ x: pts[0].x, y: pts[0].y }], d = L / n;
  let i = 1, acc = 0;
  for (let k = 1; k < n; k++) {
    const want = k * d;
    for (;;) {
      const s = hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (acc + s >= want || i === pts.length - 1) { const t = s ? clamp((want - acc) / s, 0, 1) : 0; out.push({ x: lerp(pts[i - 1].x, pts[i].x, t), y: lerp(pts[i - 1].y, pts[i].y, t) }); break; }
      acc += s; i++;
    }
  }
  const e = pts[pts.length - 1]; out.push({ x: e.x, y: e.y });
  return out;
}
// Curvature from the circle through three points two samples apart.
function curvature(p, i) {
  const a = p[Math.max(0, i - 2)], b = p[i], c = p[Math.min(p.length - 1, i + 2)];
  const A = hypot(b.x - a.x, b.y - a.y), B = hypot(c.x - b.x, c.y - b.y), C = hypot(c.x - a.x, c.y - a.y), m = A * B * C;
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  if (dot < 0) return 1;                        // folded back on itself
  return m < 1e-6 ? 0 : 2 * Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / m;
}

// Turn a drawn line into a flyable route. The returned `problem` names the first thing wrong with it.
function buildRoute(town, drawn, type, complete) {
  if (!drawn || drawn.length < 2) return null;
  const need = type.radius + 0.6, kMax = 1 / type.turn;
  let p = resample(drawn, 4);
  const relax = (i, f) => { p[i].x += ((p[i - 1].x + p[i + 1].x) / 2 - p[i].x) * f; p[i].y += ((p[i - 1].y + p[i + 1].y) / 2 - p[i].y) * f; };
  // Extra berth, sample by sample. A line pressed against a spire bends as sharply as the spire does, so wherever a turn
  // stays too tight beside something solid, the line is lifted further off it until the curve is one the sleigh can fly.
  let berth = new Float32Array(p.length);
  const lift = () => { const n = p.length, add = new Float32Array(n); for (let i = 1; i < n - 1; i++) if (curvature(p, i) > kMax * 0.97 && clearance(town, p[i].x, p[i].y) < need + berth[i] + 4) for (let j = Math.max(3, i - 14); j <= Math.min(n - 4, i + 14); j++) { const q = (j - i) / 14; add[j] = Math.max(add[j], 5 * (1 - q * q) * Math.min(1, (j - 2) / 8, (n - 3 - j) / 8)); } for (let i = 0; i < n; i++) berth[i] = Math.min(type.turn, berth[i] + add[i]); };
  const guard = i => { const c = clearance(town, p[i].x, p[i].y), need = type.radius + 0.6 + berth[i]; if (c < need) { const g = clearanceGrad(town, p[i].x, p[i].y); p[i].x += g[0] * (need - c); p[i].y += g[1] * (need - c); } };
  for (let k = 0; k < 6; k++) for (let i = 1; i < p.length - 1; i++) { relax(i, 0.5); guard(i); }
  for (let round = 0; round < 14; round++) {
    let bad = false;
    for (let k = 0; k < 60; k++) {
      const n = p.length, mark = new Uint8Array(n); bad = false;
      for (let i = 1; i < n - 1; i++) if (curvature(p, i) > kMax * 0.97) { bad = true; for (let j = Math.max(1, i - 3); j <= Math.min(n - 2, i + 3); j++) mark[j] = 1; }
      if (!bad) break;
      for (let i = 1; i < n - 1; i++) if (mark[i]) { relax(i, 0.6); guard(i); }
      for (let i = n - 2; i > 0; i--) if (mark[i]) relax(i, 0.6);
    }
    const m = p.length; if (bad) lift(); const was = berth; p = resample(p, 4); berth = Float32Array.from(p, (q, i) => was[Math.round(i * (m - 1) / Math.max(1, p.length - 1))]);
    if (!bad) break;
  }
  const n = p.length, s = new Float32Array(n), ang = new Float32Array(n);
  let problem = null, worst = 0, low = 1e9, spot = null;
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
    let t = Math.atan2(b.y - a.y, b.x - a.x);
    if (i) { while (t - ang[i - 1] > Math.PI) t -= TAU; while (t - ang[i - 1] < -Math.PI) t += TAU; }
    ang[i] = t;
    const c = clearance(town, p[i].x, p[i].y); if (c < low) { low = c; if (c < type.radius - 0.8) { problem = 'building'; spot = p[i]; } }
    if (i > 0 && i < n - 1) { const k = curvature(p, i); if (k > worst) { worst = k; if (k > kMax * 1.12 && problem !== 'building') { problem = 'tight'; spot = p[i]; } } }
  }
  if (!problem && !complete) problem = 'unfinished';
  return { pts: p, s, ang, length: s[n - 1], problem, spot, complete: !!complete, low, worst };
}

// A finished line that still cannot be flown is redrawn only around the trouble, wider each time. The plain way there, which
// every round is checked to have, is the last resort: reaching the right chimney always gives a route.
function finishRoute(town, drawn, type) {
  const first = buildRoute(town, drawn, type, true); if (!first || !first.problem) return first;
  const line = resample(drawn, 6), n = line.length; let spot = first.spot || line[n >> 1];
  for (const w of [28, 52, 90]) {
    let at = 0; for (let i = 1; i < n; i++) if (hypot(line[i].x - spot.x, line[i].y - spot.y) < hypot(line[at].x - spot.x, line[at].y - spot.y)) at = i;
    const i0 = Math.max(0, at - Math.round(w / 6)), i1 = Math.min(n - 1, at + Math.round(w / 6)), way = findPath(town, line[i0], line[i1], type.radius + 3.5); if (!way) continue;
    const r = buildRoute(town, line.slice(0, i0).concat(way, line.slice(i1 + 1)), type, true); if (r && !r.problem) return r;
  }
  const way = findPath(town, drawn[0], drawn[drawn.length - 1], type.radius + 3.5), r = way && buildRoute(town, way, type, true);
  return r && !r.problem ? r : first;
}

// Position and heading at a distance along the route. Behind the start it runs straight back.
function routeAt(r, d, out) {
  const n = r.pts.length; out = out || {};
  if (d <= 0) { const a = r.ang[0]; out.x = r.pts[0].x + Math.cos(a) * d; out.y = r.pts[0].y + Math.sin(a) * d; out.a = a; return out; }
  if (d >= r.length) { const e = r.pts[n - 1]; out.x = e.x; out.y = e.y; out.a = r.ang[n - 1]; return out; }
  let i = Math.min(n - 2, Math.floor(d / r.length * (n - 1)));
  while (i > 0 && r.s[i] > d) i--; while (i < n - 2 && r.s[i + 1] < d) i++;
  const t = (d - r.s[i]) / (r.s[i + 1] - r.s[i] || 1);
  out.x = lerp(r.pts[i].x, r.pts[i + 1].x, t); out.y = lerp(r.pts[i].y, r.pts[i + 1].y, t); out.a = lerp(r.ang[i], r.ang[i + 1], t);
  return out;
}

// ---- 04_sim.js ----
// Flight. One stepper drives the traffic check and the live dispatch, so they cannot disagree.
//
// A flight plan is { type, start:{x,y}, rest: heading, route, delay }. A sleigh flies its route on its own
// clock: speed up at `accel`, cruise at `speed`, ease off over the chimney.
function profile(type, L) {
  const a = type.accel, v1 = type.speed * 0.4;
  let v = type.speed;
  const d1 = v * v / (2 * a), d3 = (v * v - v1 * v1) / (2 * a);
  if (d1 + d3 > L) v = Math.sqrt(Math.max(1, (2 * a * L + v1 * v1) / 2));
  const ve = Math.min(v1, v), t1 = v / a, t3 = (v - ve) / a, l1 = v * v / (2 * a), l3 = (v * v - ve * ve) / (2 * a), t2 = Math.max(0, L - l1 - l3) / v;
  return { a, v, ve, t1, t2, t3, l1, l3, L, T: t1 + t2 + t3 };
}
function distanceAt(p, t) {
  if (t <= 0) return 0;
  if (t < p.t1) return 0.5 * p.a * t * t;
  if (t < p.t1 + p.t2) return p.l1 + p.v * (t - p.t1);
  if (t < p.T) { const u = t - p.t1 - p.t2; return p.L - p.l3 + p.v * u - 0.5 * p.a * u * u; }
  return p.L;
}
function speedAt(p, t) {
  if (t <= 0 || t >= p.T) return 0;
  return t < p.t1 ? p.a * t : t < p.t1 + p.t2 ? p.v : p.v - p.a * (t - p.t1 - p.t2);
}
// Time on the sleigh's own clock at which it passes a distance along its route.
function timeAtDistance(p, d) {
  let lo = 0, hi = p.T;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (distanceAt(p, m) < d) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function placeNodes(b) {
  const pl = b.plan;
  if (!pl.route) { b.head.x = pl.start.x; b.head.y = pl.start.y; b.head.a = pl.rest; b.tail.x = pl.start.x - Math.cos(pl.rest) * pl.type.gap; b.tail.y = pl.start.y - Math.sin(pl.rest) * pl.type.gap; b.tail.a = pl.rest; return; }
  routeAt(pl.route, b.s, b.head); routeAt(pl.route, b.s - pl.type.gap, b.tail);
}
function makeFlight(plans, town) {
  const bodies = plans.map((plan, i) => {
    const flies = !!(plan.route && !plan.route.problem);
    const b = { i, plan, prof: plan.route ? profile(plan.type, plan.route.length) : null, clock: 0, rate: 1, hold: 0, s: 0, v: 0, state: flies ? 'waiting' : 'grounded', head: {}, tail: {}, arrived: 0 };
    placeNodes(b); return b;
  });
  const pairs = [];
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) pairs.push({ a: bodies[i], b: bodies[j], min: 1e9, at: 0, x: 0, y: 0, near: false, sep: 1e9 });
  return { town, bodies, pairs, step: 0, t: 0, over: false, events: [], holdUsed: false };
}
// Gap between the hulls of two sleighs; zero or less is contact. Fills p with the midpoint of the closest pair of nodes.
function separation(A, B, p) {
  let m = 1e9;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const a = i ? A.tail : A.head, b = j ? B.tail : B.head, d = hypot(a.x - b.x, a.y - b.y);
    if (d < m) { m = d; p.x = (a.x + b.x) / 2; p.y = (a.y + b.y) / 2; }
  }
  return m - A.plan.type.radius - B.plan.type.radius;
}
const _mid = { x: 0, y: 0 };
function stepFlight(f) {
  f.events.length = 0;
  if (f.over) return f.events;
  f.step++; f.t = f.step * DT;
  let left = 0;
  for (const b of f.bodies) {
    if (b.state === 'waiting') { if (f.step > Math.round(b.plan.delay / DT)) { b.state = 'flying'; f.events.push({ type: 'depart', i: b.i }); } }
    if (b.state === 'flying') {
      if (b.hold > 0) { b.hold -= DT; b.rate = Math.max(0, b.rate - DT / 0.12); if (b.hold <= 0) f.events.push({ type: 'release', i: b.i }); }
      else if (b.rate < 1) b.rate = Math.min(1, b.rate + DT / 0.3);
      b.clock += DT * b.rate; b.s = distanceAt(b.prof, b.clock); b.v = speedAt(b.prof, b.clock) * b.rate;
      placeNodes(b);
      if (b.clock >= b.prof.T) { b.state = 'done'; b.arrived = f.t; f.events.push({ type: 'deliver', i: b.i, t: f.t }); }
      else if (f.town && b.s > b.plan.type.gap && clearance(f.town, b.head.x, b.head.y) < b.plan.type.radius - 2.5) { b.state = 'crashed'; f.events.push({ type: 'building', i: b.i, x: b.head.x, y: b.head.y }); }
    }
    if (b.state === 'waiting' || b.state === 'flying') left++;
  }
  for (const p of f.pairs) {
    const A = p.a, B = p.b;
    if ((A.state !== 'flying' && B.state !== 'flying') || A.state === 'done' || B.state === 'done') {
      if (p.min > 0 && p.min < NEAR_MARGIN && !p.near && p.moved) { p.near = true; f.events.push({ type: 'near', a: A.i, b: B.i, x: p.x, y: p.y, gap: p.min }); }
      p.sep = 1e9; continue;
    }
    const d = p.sep = separation(A, B, _mid);
    if (d < p.min) { p.min = d; p.at = f.t; p.x = _mid.x; p.y = _mid.y; p.moved = A.state === 'flying' && B.state === 'flying'; }
    if (d <= 0) { f.events.push({ type: 'collide', a: A.i, b: B.i, x: _mid.x, y: _mid.y }); if (!f.ghost) { A.state = B.state = 'crashed'; } }
    else if (!p.near && p.moved && p.min > 0 && p.min < NEAR_MARGIN && d > p.min + 9) { p.near = true; f.events.push({ type: 'near', a: A.i, b: B.i, x: p.x, y: p.y, gap: p.min }); }
  }
  if (!left) f.over = true;
  return f.events;
}
function holdSleigh(f, i) {
  const b = f.bodies[i];
  if (f.holdUsed || !b || b.state !== 'flying') return false;
  f.holdUsed = true; b.hold = HOLD_SECONDS; return true;
}

// Fly the whole plan in advance. Conflicts keep their closest moment; arrivals are exact.
function predict(plans, town) {
  const f = makeFlight(plans, town); f.ghost = true;
  const open = new Map(), conflicts = [], arrivals = plans.map(() => null);
  const close = (k) => { const c = open.get(k); if (c) { conflicts.push(c); open.delete(k); } };
  for (let guard = 0; !f.over && guard < 60 * 90; guard++) {
    for (const e of stepFlight(f)) if (e.type === 'deliver') arrivals[e.i] = e.t;
    f.pairs.forEach((p, k) => {
      if (p.sep < CAUTION_MARGIN) {
        let c = open.get(k);
        if (!c) { c = { a: p.a.i, b: p.b.i, gap: 1e9, t: 0, x: 0, y: 0, from: f.t, to: f.t }; open.set(k, c); }
        c.to = f.t;
        // A collision is reported where and when the sleighs first touch, which is what the live flight will do.
        if (p.sep <= 0 && c.gap > 0 || c.gap > 0 && p.sep < c.gap) { separation(p.a, p.b, _mid); c.gap = p.sep; c.t = f.t; c.x = _mid.x; c.y = _mid.y; }
      } else if (open.has(k) && p.sep > CAUTION_MARGIN + 3) close(k);
    });
  }
  for (const k of Array.from(open.keys())) close(k);
  for (const c of conflicts) c.level = c.gap <= 0 ? 'danger' : 'caution';
  return { conflicts, arrivals, end: f.t };
}

// Where drawn routes cross, and how far apart in time the two sleighs are when they get there.
function crossings(plans) {
  const out = [];
  for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length; j++) {
    const A = plans[i], B = plans[j]; if (!A.route || !B.route || A.route.problem || B.route.problem) continue;
    const p = A.route.pts, q = B.route.pts, pa = profile(A.type, A.route.length), pb = profile(B.type, B.route.length);
    let found = 0;
    for (let a = 0; a < p.length - 1 && found < 4; a += 2) {
      const a2 = Math.min(p.length - 1, a + 2), p0 = p[a], p1 = p[a2];
      for (let b = 0; b < q.length - 1; b += 2) {
        const b2 = Math.min(q.length - 1, b + 2), q0 = q[b], q1 = q[b2];
        if (Math.abs(p0.x - q0.x) > 17 || Math.abs(p0.y - q0.y) > 17) continue;
        const rx = p1.x - p0.x, ry = p1.y - p0.y, sx = q1.x - q0.x, sy = q1.y - q0.y, den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((q0.x - p0.x) * sy - (q0.y - p0.y) * sx) / den, u = ((q0.x - p0.x) * ry - (q0.y - p0.y) * rx) / den;
        if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        const ta = A.delay + timeAtDistance(pa, lerp(A.route.s[a], A.route.s[a2], t)), tb = B.delay + timeAtDistance(pb, lerp(B.route.s[b], B.route.s[b2], u));
        out.push({ a: i, b: j, x: p0.x + rx * t, y: p0.y + ry * t, ta, tb, dt: Math.abs(ta - tb) }); found++;
      }
    }
  }
  return out;
}

// ---- 05_score.js ----
// Scoring: good planning is worth more than survival.
const POINTS = { delivery: 100, late: 50, onTime: 50, efficient: 30, perfect: 100, near: 20 };
const STREAK = [1, 1.25, 1.5, 2, 2.5];
const multiplier = streak => STREAK[clamp(streak, 0, STREAK.length - 1)];
// Full marks up to 4% longer than the best open route, nothing from 45% longer.
const efficiency = (length, reference) => Math.round(POINTS.efficient * clamp(1 - (length / reference - 1.04) / 0.41, 0, 1));
function deliveryPoints(t, due, length, reference) {
  const onTime = t <= due + 1e-6;
  return { onTime, points: (onTime ? POINTS.delivery + POINTS.onTime : POINTS.late) + efficiency(length, reference) };
}

// ---- 06_rounds.js ----
// Rounds: six authored evenings, then generated ones. Nothing reaches the player until the solver has
// found a collision-free plan for it, flown through the same simulator, and set the delivery windows from it.
const H = (side, sx, top, sw, z, o) => Object.assign({ side, sx, top, sw, z, yaw: 0.62 }, o);

// A street front: tall houses at the edges stepping down towards the far end of the street.
function streetSpec(rng, o) {
  o = o || {};
  const houses = [], row = (side) => {
    const X = x => (side > 0 ? x : 400 - x), tall = rng.chance(0.55);
    const tops = tall ? [rng.range(190, 226), rng.range(292, 318), rng.range(352, 372), rng.range(410, 424)]
                      : [rng.range(262, 292), rng.range(214, 246), rng.range(340, 362), rng.range(404, 420)];
    houses.push(H(side, X(rng.range(27, 33)), tops[0], rng.range(56, 62), 20, { yaw: rng.range(0.5, 0.66), pitch: rng.range(1.1, 1.35), ct: rng.range(0.06, 0.16) }));
    houses.push(H(side, X(rng.range(72, 77)), tops[1], rng.range(41, 46), 27, { yaw: rng.range(0.52, 0.7), pitch: rng.range(1.15, 1.45), ct: rng.range(0.04, 0.12) }));
    houses.push(H(side, X(rng.range(108, 113)), tops[2], rng.range(32, 36), 36, { yaw: rng.range(0.55, 0.7), pitch: rng.range(1.1, 1.35), cw: 10, ch: 15, ct: rng.range(0.04, 0.1) }));
    houses.push(H(side, X(rng.range(140, 144)), tops[3], rng.range(24, 27), 48, { yaw: 0.66, pitch: 1.2, cw: 8, ch: 11, ct: 0.08 }));
  };
  row(1); row(-1);
  // Some houses turn their long roof to the street, and nothing here was ever built quite straight.
  for (const h of houses) { h.lean = rng.range(-0.016, 0.016); if (rng.chance(0.38)) { h.broad = true; h.sw *= 1.02; h.pitch *= 0.8; h.top += 14; } }
  const towers = [], bridges = [], kind = o.towers || 0;
  const T = (sx, shaft, top, sw, z, yaw, style) => ({ sx, shaft, top, sw, z, yaw, style });
  if (kind === 1) { const x = rng.range(168, 232), top = rng.range(150, 205); towers.push(T(x, top + rng.range(92, 112), top, rng.range(33, 38), 42, 0.5, rng.int(0, 2))); }
  if (kind === 2) {
    const a = rng.range(126, 146), b = rng.range(238, 262), hi = rng.chance(0.5), t0 = rng.range(150, 180), t1 = rng.range(212, 240);
    towers.push(T(a, (hi ? t0 : t1) + 98, hi ? t0 : t1, 33, 34, 0.5, rng.int(0, 2)), T(b, (hi ? t1 : t0) + 98, hi ? t1 : t0, 34, 33, 0.5, rng.int(0, 2)));
  }
  if (kind === 3) {                                       // twin towers joined by a bridge
    const m = rng.range(186, 214), h = rng.range(54, 60), top = rng.range(150, 178), y = top + 98;
    towers.push(T(m - h, y, top, 30, 38, 0.45, 1), T(m + h, y, top, 30, 38, 0.45, 1));
    bridges.push({ a: 0, b: 1, top: y + rng.range(8, 16), bottom: y + rng.range(34, 40) });
  }
  if (kind === 4) {                                       // three staggered towers
    towers.push(T(rng.range(118, 134), 330, rng.range(226, 240), 30, 34, 0.5, 2), T(rng.range(192, 208), 268, rng.range(148, 172), 34, 40, 0.5, 0), T(rng.range(266, 282), 330, rng.range(220, 236), 30, 34, 0.5, 1));
  }
  const seed = Math.floor(rng() * 1e9), r2 = makeRng(seed), far = [];
  for (const side of [1, -1]) [[158, 432, 17, 64], [171, 444, 13, 84], [181, 453, 10, 112]].forEach(([x, top, sw, z]) => far.push(H(side, side > 0 ? x : 400 - x, top + r2.range(-5, 5), sw, z, { yaw: 0.66, pitch: 1.2, cw: 4, ch: 6, ct: 0.1 })));
  return { houses, towers, bridges, far, seed };
}

// town: [seed, tower arrangement]; sleighs: [type, start x, start y, house index].
// House index: 0..3 are the left row from the edge inwards, 4..7 the right row.
const AUTHORED = [
  { town: [7, 0], sleighs: [['standard', 300, 96, 2]], hint: 'Draw the sleigh’s way to its chimney.' },
  { town: [4, 0], sleighs: [['standard', 196, 62, 1], ['standard', 330, 96, 6]], hint: 'Two sleighs, two chimneys. Match the signs.' },
  { town: [37, 0], sleighs: [['standard', 62, 92, 6], ['standard', 338, 92, 2], ['standard', 204, 56, 0]], hint: 'Lines may cross. Sleighs may not meet. Delay one.' },
  { town: [20, 1], sleighs: [['standard', 60, 84, 5], ['standard', 340, 84, 1], ['standard', 64, 152, 4]], hint: 'Mind the spire.' },
  { town: [2551, 2], sleighs: [['standard', 60, 66, 5], ['standard', 340, 76, 1], ['standard', 196, 56, 2], ['standard', 204, 300, 4]], hint: 'One of them is down between the towers.' },
  { town: [24, 3], sleighs: [['standard', 60, 74, 5], ['standard', 340, 74, 1], ['standard', 200, 190, 4], ['standard', 206, 60, 2]], hint: 'Thread the twin spires.' }
];
const ARRIVALS = { heavy: 'The heavy sleigh is slow to start and swings wide.', express: 'The express flies fast and is due soon.', nimble: 'The nimble sleigh turns on a coin.' };

function difficulty(n) {
  if (n <= 2) return { count: n, slack: 6, conflicts: 0, clock: 0, towers: [0], kinds: ['standard'] };
  if (n <= 4) return { count: 3, slack: 4.5, conflicts: 1, clock: 90, towers: [0, 1], kinds: ['standard'] };
  if (n <= 6) return { count: 4, slack: 4, conflicts: 1, clock: 90, towers: [2, 3], kinds: ['standard'] };
  if (n <= 8) return { count: 4, slack: 3, conflicts: 1, clock: 85, towers: [1, 2, 3], kinds: ['heavy', 'standard', 'standard', 'standard'] };
  if (n <= 10) return { count: n === 9 ? 4 : 5, slack: 2.6, conflicts: 2, clock: 85, towers: [1, 2, 3], kinds: ['express', n === 10 ? 'heavy' : 'standard', 'standard', 'standard', 'standard'] };
  const k = Math.min(1, (n - 10) / 12);
  return { count: 5, slack: lerp(2.2, 1.2, k), conflicts: n < 14 ? 2 : 3, clock: Math.round(lerp(80, 58, k)), towers: [2, 3, 4], kinds: n % 3 === 2 ? ['nimble', 'heavy', 'express', 'standard', 'standard'] : n % 3 === 0 ? ['nimble', 'express', 'express', 'heavy', 'standard'] : ['heavy', 'heavy', 'express', 'nimble', 'standard'] };
}

// Up to three genuinely different routes from a start to a chimney.
function* candidates(town, type, start, drop) {
  const out = [], used = [];
  for (let k = 0; k < 3; k++) {
    const extra = k ? (x, y) => { let c = 0; for (const r of used) for (let i = 4; i < r.pts.length - 4; i += 4) { const q = r.pts[i], d = Math.abs(q.x - x) + Math.abs(q.y - y); if (d < 44) { c = Math.max(c, 1.7 * (1 - d / 44)); } } return c; } : null;
    let way = findPath(town, start, drop, type.radius + 3.5, extra);
    if (!way) break;
    if (k) { const t = []; for (let i = 0; i < way.length; i += 4) t.push(way[i]); if (t[t.length - 1] !== way[way.length - 1]) t.push(way[way.length - 1]); way = t; }
    const r = buildRoute(town, way, type, true);
    if (r && !r.problem && (!k || r.length < used[0].length * 1.7)) { out.push(r); used.push(r); }
    else if (!k) break;
    yield;
  }
  return out;
}

// Choose a route and a departure for every sleigh so that no pair comes close. Pair clashes depend only
// on the difference between two departures, so they are tabulated once and then searched.
function* solve(town, sleighs) {
  const opts = [];
  for (const s of sleighs) { const c = yield* candidates(town, s.type, s.start, s.drop); if (!c.length) return null; opts.push(c.map(route => ({ route, prof: profile(s.type, route.length) }))); }
  const n = sleighs.length, table = new Map(), margin = 5, dt = 1 / 24;
  const h1 = {}, h2 = {}, t1 = {}, t2 = {};
  const clash = (i, a, j, b, diff) => {                    // j departs `diff` seconds after i
    const key = ((i * 5 + a) * 25 + (j * 5 + b)) * 9 + diff + 4;
    if (table.has(key)) return table.get(key);
    const A = opts[i][a], B = opts[j][b], Ta = sleighs[i].type, Tb = sleighs[j].type, need = Ta.radius + Tb.radius + margin;
    const end = Math.min(A.prof.T, B.prof.T + diff), from = Math.min(0, diff);
    let hit = false;
    for (let t = from; t <= end && !hit; t += dt) {
      const sa = distanceAt(A.prof, t), sb = distanceAt(B.prof, t - diff);
      routeAt(A.route, sa, h1); routeAt(B.route, sb, h2);
      if (hypot(h1.x - h2.x, h1.y - h2.y) > need + 75) { t += dt * 3; continue; }
      routeAt(A.route, sa - Ta.gap, t1); routeAt(B.route, sb - Tb.gap, t2);
      hit = hypot(h1.x - h2.x, h1.y - h2.y) < need || hypot(h1.x - t2.x, h1.y - t2.y) < need || hypot(t1.x - h2.x, t1.y - h2.y) < need || hypot(t1.x - t2.x, t1.y - t2.y) < need;
    }
    table.set(key, hit); return hit;
  };
  const pickR = new Array(n), pickD = new Array(n); let best = null, bestCost = 1e9, tries = 0;
  const order = []; for (let a = 0; a < 3; a++) for (let d = 0; d <= MAX_DELAY; d++) order.push({ a, d, c: a * 1.6 + d });
  order.sort((p, q) => p.c - q.c);
  function* dfs(i, cost) {
    if (cost >= bestCost) return;
    if (i === n) { best = { routes: pickR.slice(), delays: pickD.slice() }; bestCost = cost; return; }
    for (const o of order) {
      if (cost + o.c >= bestCost) break;
      if (o.a >= opts[i].length) continue;
      if ((++tries & 31) === 0) yield;
      if (tries > 1600) return;
      let ok = true;
      for (let j = 0; j < i && ok; j++) ok = !clash(j, pickR[j], i, o.a, o.d - pickD[j]);
      if (!ok) continue;
      pickR[i] = o.a; pickD[i] = o.d; yield* dfs(i + 1, cost + o.c);
    }
  }
  yield* dfs(0, 0);
  let naive = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (clash(i, 0, j, 0, 0)) naive++;
  if (!best) return null;
  return { naive, plans: sleighs.map((s, i) => ({ type: s.type, start: s.start, rest: s.rest, route: opts[i][best.routes[i]].route, delay: best.delays[i] })), refs: opts.map(o => Math.min(...o.map(c => c.route.length))) };
}

function* finishRound(n, spec, town, picks) {
  const marks = picks.map((p, i) => MARKS[i]);
  const sleighs = picks.map((p, i) => {
    const h = town.houses[p.house];
    return { i, type: TYPES[p.type], mark: marks[i], start: { x: p.x, y: p.y }, rest: p.x < 200 ? 0 : Math.PI, house: p.house, chimney: h.chimney, drop: h.chimney.drop };
  });
  const sol = yield* solve(town, sleighs);
  if (!sol) return null;
  // Proof by flying it: the solver's plan goes through the real simulator.
  const check = predict(sol.plans, town);
  if (check.conflicts.some(c => c.level === 'danger') || check.arrivals.some(a => a === null)) return null;
  const D = difficulty(n);
  sleighs.forEach((s, i) => { const slack = s.type.id === 'express' ? D.slack * 0.6 : D.slack; s.due = Math.ceil((check.arrivals[i] + slack) * 2) / 2; s.ref = sol.refs[i]; });
  return { n, town, spec, sleighs, solution: sol.plans, naive: sol.naive, clock: D.clock };
}

function* authoredRound(n) {
  const A = AUTHORED[n - 1], spec = streetSpec(makeRng(A.town[0]), { towers: A.town[1] }), town = makeTown(spec);
  yield* buildField(town);
  const r = yield* finishRound(n, spec, town, A.sleighs.map(s => ({ type: s[0], x: s[1], y: s[2], house: s[3] })));
  if (r) r.hint = A.hint;
  return r;
}

function* generatedRound(n, rng) {
  const D = difficulty(n); let spare = null;
  for (let attempt = 0; ; attempt++) {
    const spec = streetSpec(rng, { towers: rng.pick(D.towers) }), town = makeTown(spec);
    yield* buildField(town);
    const open = town.houses.map((h, i) => i).filter(i => { const d = town.houses[i].chimney.drop; return i % 4 !== 3 && d.y > 40 && d.x > PLANE.minX + 4 && d.x < PLANE.maxX - 4 && clearance(town, d.x, d.y) > 13.2; });
    if (open.length < D.count) continue;
    for (let set = 0; set < 3; set++) {
      const homes = rng.shuffle(open).slice(0, D.count), kinds = rng.shuffle(D.kinds.slice(0, D.count)), picks = [];
      for (let i = 0; i < D.count; i++) {
        const drop = town.houses[homes[i]].chimney.drop, T = TYPES[kinds[i]];
        for (let k = 0; k < 40; k++) {
          const low = rng.chance(0.25), x = rng.range(46, 354), y = low ? rng.range(230, 380) : rng.range(44, 190);
          const back = x < 200 ? x - T.gap : x + T.gap;
          if (clearance(town, x, y) < 26 || clearance(town, back, y) < 20) continue;
          if (hypot(x - drop.x, y - drop.y) < 150) continue;
          if (picks.some(p => hypot(p.x - x, p.y - y) < 66) || homes.some(h => hypot(town.houses[h].chimney.drop.x - x, town.houses[h].chimney.drop.y - y) < 52)) continue;
          picks.push({ type: kinds[i], x: Math.round(x), y: Math.round(y), house: homes[i] }); break;
        }
        if (picks.length !== i + 1) break;
      }
      if (picks.length < D.count) continue;
      const r = yield* finishRound(n, spec, town, picks);
      if (r && r.naive >= D.conflicts) return r;
      if (r && (!spare || r.naive > spare.naive)) spare = r;
      yield;
    }
    if (attempt >= 7 && spare) return spare;
  }
}
function* makeRound(n, rng) {
  let r = n <= AUTHORED.length ? yield* authoredRound(n) : null;
  if (!r) r = yield* generatedRound(n, rng);
  if (n > 6) { if (n === 7) r.hint = ARRIVALS.heavy; if (n === 9) r.hint = ARRIVALS.express; if (n === 11) r.hint = ARRIVALS.nimble; }
  return r;
}

// ---- 07_paint.js ----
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

// ---- 08_sprites.js ----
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

// ---- 09_audio.js ----
// Sound: a quiet music bed from the host, and small synthesised sounds of bells, wind and wood.
function makeAudio(ctx) {
  const cap = ctx.capabilities || {}, S = { muted: false, ac: null, out: null, wind: null, music: null, last: {} };
  let noise = null;
  const now = () => S.ac.currentTime, live = () => S.ac && !S.muted && S.ac.state === 'running';
  function unlock() {
    if (cap.audio && !S.ac) try {
      const AC = window.AudioContext || window.webkitAudioContext; S.ac = new AC();
      S.out = S.ac.createGain(); S.out.gain.value = S.muted ? 0 : 0.8; const c = S.ac.createDynamicsCompressor(); S.out.connect(c); c.connect(S.ac.destination);
      noise = S.ac.createBuffer(1, S.ac.sampleRate * 2, S.ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.04 * w) / 1.04; d[i] = w * 0.35 + b * 2.2; }
      const n = S.ac.createBufferSource(); n.buffer = noise; n.loop = true; const f = S.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.6; const g = S.ac.createGain(); g.gain.value = 0.02; n.connect(f); f.connect(g); g.connect(S.out); n.start(); S.wind = { f, g };
    } catch (e) { S.ac = null; }
    if (S.ac && S.ac.state === 'suspended') { const p = S.ac.resume(); if (p && p.catch) p.catch(() => {}); }
    if (cap.backgroundMusic && !S.music) try {
      const p = ctx.music.unlock(); if (p && p.catch) p.catch(() => {});
      S.music = ctx.music.play({ preset: 'ambient', tempo: 58, volume: S.muted ? 0 : 0.26, fadeInMs: 2600, intensity: 0.25, density: 0.3, scale: 'dorian', root: 146.83, wave: 'sine', filterCutoff: 1800, drumGain: 0 });
    } catch (e) { S.music = null; }
  }
  const tone = (f, t, dur, vol, type, to) => { const o = S.ac.createOscillator(), g = S.ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(S.out); o.start(t); o.stop(t + dur + 0.05); };
  const bell = (f, t, dur, vol) => { tone(f, t, dur, vol); tone(f * 2.76, t, dur * 0.55, vol * 0.34); tone(f * 5.4, t, dur * 0.25, vol * 0.16); };
  const hiss = (t, dur, vol, f0, f1, q) => { const n = S.ac.createBufferSource(), f = S.ac.createBiquadFilter(), g = S.ac.createGain(); n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(f); f.connect(g); g.connect(S.out); n.start(t, Math.random()); n.stop(t + dur + 0.05); };
  const jingle = (t, n, vol) => { for (let i = 0; i < n; i++) { const f = 2600 + Math.random() * 1500; tone(f, t + i * 0.055 + Math.random() * 0.02, 0.16, vol, 'sine'); tone(f * 1.51, t + i * 0.055, 0.1, vol * 0.5, 'sine'); } };
  const every = (k, ms) => { const t = performance.now(); if (t - (S.last[k] == null ? -1e9 : S.last[k]) < ms) return false; S.last[k] = t; return true; };
  const PENT = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24], st = n => Math.pow(2, n / 12);
  const play = {
    pick() { bell(1174, now(), 0.35, 0.05); },
    draw(k) { if (every('draw', 85)) tone(587 * st(PENT[Math.floor(clamp(k, 0, 0.999) * PENT.length)]), now(), 0.12, 0.022, 'triangle'); },
    snap() { bell(880, now(), 0.8, 0.07); bell(1318, now() + 0.07, 0.9, 0.06); },
    notch(d) { tone(420 + d * 60, now(), 0.05, 0.06, 'square'); hiss(now(), 0.05, 0.1, 2400, 1600, 2); },
    warn() { if (every('warn', 500)) { tone(233, now(), 0.32, 0.075, 'triangle'); tone(220, now() + 0.14, 0.4, 0.075, 'triangle'); } },
    blocked() { if (every('block', 350)) tone(150, now(), 0.12, 0.08, 'triangle', 110); },
    erase() { hiss(now(), 0.16, 0.1, 1800, 500, 1); },
    dispatch() { bell(196, now(), 2.6, 0.15); bell(294, now() + 0.02, 1.8, 0.07); hiss(now(), 0.8, 0.22, 300, 1500, 0.8); },
    launch() { jingle(now(), 6, 0.022); hiss(now(), 0.5, 0.14, 500, 1800, 0.9); },
    trot(v) { if (every('trot', 270)) { jingle(now(), 2, 0.007 + 0.006 * v); tone(92, now(), 0.06, 0.05 * v, 'sine', 60); } },
    deliver(i) { const t = now(), k = [0, 4, 7, 11, 14, 16][Math.min(5, i)]; bell(659 * st(k), t, 1.3, 0.1); bell(988 * st(k), t + 0.09, 1.4, 0.07); hiss(t, 0.35, 0.05, 3000, 6000, 1); },
    near() { hiss(now(), 0.45, 0.24, 700, 2600, 1.4); bell(1760, now() + 0.08, 0.5, 0.05); },
    hold() { const t = now(); for (let i = 0; i < 7; i++) bell(784 * st(PENT[i]), t + i * 0.045, 1.5, 0.036); tone(98, t, 1.5, 0.06); },
    crash() { const t = now(); hiss(t, 0.5, 0.6, 900, 120, 0.7); tone(120, t, 0.5, 0.26, 'triangle', 42); jingle(t + 0.05, 12, 0.03); },
    tick() { tone(1050, now(), 0.04, 0.04, 'square'); },
    clear() { const t = now(); [0, 4, 7, 12, 16].forEach((n, i) => bell(392 * st(n), t + i * 0.085, 2, 0.07)); },
    end() { const t = now(); [0, -3, -7].forEach((n, i) => bell(293 * st(n), t + i * 0.5, 2.8, 0.1)); },
    best() { const t = now(); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell(523 * st(n), t + 0.5 + i * 0.09, 1.8, 0.055)); }
  };
  return {
    unlock, get muted() { return S.muted; },
    play(name, x) { if (live()) try { play[name](x); } catch (e) { /* a missed sound never stops the game */ } },
    wind(v) { if (S.wind) { S.wind.g.gain.setTargetAtTime(0.02 + 0.085 * v, now(), 0.4); S.wind.f.frequency.setTargetAtTime(320 + 420 * v, now(), 0.5); } },
    mood(m) { if (S.music) try { const k = { plan: [0.25, 58], tense: [0.42, 64], flight: [0.62, 72], result: [0.18, 50], best: [0.5, 62] }[m]; S.music.setIntensity(k[0], { fadeMs: 900 }); S.music.setTempo(k[1]); } catch (e) { /* the bed simply stays as it is */ } },
    mute(v) { S.muted = v; if (S.out) S.out.gain.setTargetAtTime(v ? 0 : 0.8, now(), 0.05); if (S.music) try { S.music.setVolume(v ? 0 : 0.26, { fadeMs: 200 }); } catch (e) { /* host may be paused */ } },
    destroy() { if (S.ac) { const p = S.ac.close(); if (p && p.catch) p.catch(() => {}); S.ac = null; } }
  };
}

// ---- 10_ui.js ----
// The interface: type and brass over the scene, no boxes. Two families: a condensed face for labels, a serif for figures.
const FACE = "'STC Label','Barlow Condensed','Arial Narrow',sans-serif", SERIF = "'STC Serif',Fraunces,Georgia,serif";
const CSS = `
.stc{position:absolute;inset:0;pointer-events:none;color:#eadfc8;font-family:${FACE};letter-spacing:.09em;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden}
.stc *{box-sizing:border-box}.stc button{font:inherit;letter-spacing:inherit;color:inherit;background:none;border:0;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer}
.stc button:focus-visible{outline:1.5px solid #f0d79a;outline-offset:3px}
.stc [hidden]{display:none!important}
.stc .num{font-family:${SERIF};letter-spacing:0;font-variant-numeric:lining-nums tabular-nums}
.stc .top{position:absolute;display:flex;justify-content:space-between;align-items:flex-start;text-shadow:0 1px 8px rgba(3,8,14,.9)}
.stc .title{font-size:12px;line-height:14px;color:#d9b36a;letter-spacing:.14em;white-space:nowrap}
.stc .score{font-size:32px;line-height:34px;color:#f6ecd6}
.stc .best{font-size:12px;line-height:14px;color:#a9b4b8}.stc .best .num{font-size:13px;color:#cbd0cd}
.stc .right{display:flex;flex-direction:column;align-items:flex-end}
.stc .round{font-size:12px;line-height:14px;color:#a9b4b8;display:flex;gap:8px;align-items:center}
.stc .mult{font-size:28px;line-height:34px;color:#7f8a8f;transition:color .3s}.stc .mult.on{color:#f0c877}
.stc .pips{display:flex;gap:5px;align-items:flex-end;height:16px}
.stc .pip{width:9px;height:9px;border:1px solid #b89a63;position:relative;opacity:.65;transition:all .25s}.stc .pip.in{background:#e9bd6b;opacity:1;box-shadow:0 0 8px rgba(240,180,90,.7)}.stc .pip.late{background:#8a6a3c;opacity:1}
.stc .candle{width:4px;height:12px;background:linear-gradient(#efe3c6,#b9a987);position:relative;margin-left:3px;border-radius:1px}.stc .candle::before{content:'';position:absolute;left:0;top:-6px;width:4px;height:6px;border-radius:50% 50% 45% 45%;background:#ffc765;box-shadow:0 0 7px 2px rgba(255,170,70,.75)}.stc .candle.out{background:#545a5c}.stc .candle.out::before{display:none}
.stc .sep{width:5px}
.stc .icon{width:44px;height:44px;display:grid;place-items:center}.stc .icon svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.stc .mute{position:absolute;color:#a9b4b8;pointer-events:auto}
.stc .clock{position:absolute;text-align:center;transform:translateX(-50%);text-shadow:0 1px 8px rgba(3,8,14,.9)}.stc .clock .num{font-size:24px;line-height:26px;color:#e6dcc6}.stc .clock small{display:block;font-size:11px;line-height:12px;color:#a9b4b8}.stc .clock.low .num{color:#f0a24a}
.stc .hint{position:absolute;text-align:center;font:italic 400 19px/24px ${SERIF};letter-spacing:.005em;color:#f3e6cb;text-shadow:0 1px 3px #050b13,0 0 16px rgba(3,8,14,.95);opacity:0;transition:opacity .5s;text-wrap:balance}.stc .hint.on{opacity:1}
.stc .panel{position:absolute;display:flex;flex-direction:column;gap:6px;transition:opacity .25s}
.stc .panel.off{opacity:0;visibility:hidden}
.stc .sel{display:flex;align-items:center;height:44px;gap:8px;text-shadow:0 1px 5px rgba(3,8,14,.95)}
.stc .who{display:flex;align-items:center;gap:7px;flex:1 1 0;min-width:0}.stc .who canvas{width:22px;height:22px;flex:none}
.stc .who b{display:block;font-weight:400;font-size:16px;line-height:17px;color:#f3e8d0;white-space:nowrap}.stc .who span{display:block;font-size:12.5px;line-height:15px;color:#b9c2c3;letter-spacing:.05em;white-space:nowrap}.stc .who span.bad{color:#f08a6c}.stc .who span.late{color:#f2b45c}
.stc .delays{display:flex;align-items:stretch;height:44px;position:relative}
.stc .delays button{width:37px;height:44px;font-size:16px;color:#b9c2c3;position:relative;padding-top:2px}
.stc .delays button::after{content:'';position:absolute;left:50%;bottom:6px;width:1px;height:6px;background:#8b7a58;transform:translateX(-50%)}
.stc .delays::after{content:'';position:absolute;left:18px;right:18px;bottom:5px;height:1px;background:#8b7a58}
.stc .delays button[aria-pressed=true]{color:#ffe6ae}.stc .delays button[aria-pressed=true]::after{width:7px;height:7px;bottom:2px;background:#f0c877;transform:translateX(-50%) rotate(45deg);box-shadow:0 0 9px rgba(240,190,100,.9);z-index:1}
.stc .act{display:flex;gap:8px;height:50px}
.stc .tool{width:46px;height:50px;color:#e0cfa8;display:grid;place-items:center;border-radius:4px;background:rgba(9,19,30,.72);box-shadow:inset 0 0 0 1px rgba(197,163,99,.42)}.stc .tool:active{background:rgba(40,46,50,.9)}.stc .tool:disabled{opacity:.38;cursor:default}
.stc .tool svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.stc .plate{flex:1;position:relative;height:50px;border-radius:4px;display:flex;align-items:center;gap:11px;padding:0 14px 0 8px;color:#241a0d;text-align:left;
 background:linear-gradient(180deg,#f4dfae 0%,#dcb772 38%,#c39a55 72%,#a97f41 100%);box-shadow:inset 0 0 0 1px #6d4e22,inset 0 0 0 3px rgba(255,238,196,.38),inset 0 0 0 4px rgba(86,58,22,.55),0 3px 0 #4a3315,0 8px 22px rgba(0,0,0,.5);transition:filter .15s,transform .08s,box-shadow .08s}
.stc .plate b{font-weight:400;font-size:22px;line-height:22px;display:block;letter-spacing:.1em;text-shadow:0 1px 0 rgba(255,244,214,.55)}.stc .plate span{display:block;font-size:12.5px;line-height:13px;letter-spacing:.07em;color:#4c3513}
.stc .plate svg{width:38px;height:38px;flex:none}
@media (hover:hover){.stc .plate:not(:disabled):hover{filter:brightness(1.09)}.stc .tool:not(:disabled):hover{box-shadow:inset 0 0 0 1px rgba(240,205,130,.8)}}
.stc .plate:not(:disabled):active{transform:translateY(3px);box-shadow:inset 0 0 0 1px #6d4e22,inset 0 0 0 3px rgba(255,238,196,.25),inset 0 0 0 4px rgba(86,58,22,.55),0 0 0 #4a3315,0 3px 10px rgba(0,0,0,.5)}
.stc .plate:disabled{cursor:default;color:#c9bd9f;background:linear-gradient(180deg,#1f303d,#122130);box-shadow:inset 0 0 0 1px rgba(197,163,99,.5),0 3px 0 #0a131c}.stc .plate:disabled b{text-shadow:none;font-size:18px}.stc .plate:disabled span{color:#97a3a6}
.stc .star{background:linear-gradient(180deg,#22384a,#10202f);color:#f2e4c2;box-shadow:inset 0 0 0 1px #c7a464,inset 0 0 0 4px rgba(9,18,28,.8),inset 0 0 0 5px rgba(199,164,100,.35),0 3px 0 #08111a,0 8px 22px rgba(0,0,0,.5)}.stc .star b{text-shadow:none}.stc .star span{color:#b7c2c4}.stc .star svg path{fill:#ffdf96}.stc .star.armed{filter:brightness(1.35)}.stc .star:disabled{opacity:.72}.stc .star:disabled svg path{fill:#54636c}
.stc .say{position:absolute;left:0;right:0;text-align:center;pointer-events:none;opacity:0;transition:opacity .25s;text-shadow:0 2px 18px rgba(3,8,14,1),0 0 4px rgba(3,8,14,.9)}.stc .say.on{opacity:1}.stc .say b{display:block;font:400 38px/42px ${SERIF};letter-spacing:0;color:#fff0cf}.stc .say.bad b{color:#f6a68b}.stc .say span{display:block;font-size:17px;line-height:22px;color:#e3d3ae;margin-top:4px;padding:0 24px}
.stc .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;opacity:0;transition:opacity .5s;background:linear-gradient(180deg,rgba(4,10,18,.5),rgba(5,13,22,.72) 32%,rgba(5,12,20,.72) 66%,rgba(5,12,20,.4))}.stc .end.on{opacity:1}
.stc .sheet{width:100%;max-width:340px;padding:0 20px;display:flex;flex-direction:column;align-items:center}
.stc .sheet h2{font:400 15px/18px ${FACE};letter-spacing:.14em;color:#d9b36a;margin:0}
.stc .sheet .big{font-size:76px;line-height:80px;color:#fff2d4;text-shadow:0 0 40px rgba(240,170,80,.45)}
.stc .sheet .was{font-size:15px;line-height:18px;color:#b9c2c3;letter-spacing:.06em}.stc .sheet .was.new{color:#f7cf83}
.stc dl{width:100%;margin:18px 0 0;display:grid;grid-template-columns:1fr auto;row-gap:0}.stc dt,.stc dd{margin:0;padding:6px 0;border-bottom:1px solid rgba(197,163,99,.24)}.stc dt{font-size:15px;line-height:18px;color:#c3cbca;letter-spacing:.06em}.stc dd{font-size:19px;line-height:18px;color:#f3e6cb;text-align:right}
.stc .board{width:100%;margin:12px 0 18px;min-height:64px;font-size:14px;line-height:20px;letter-spacing:.05em;color:#aab6b8}.stc .board div{display:flex;justify-content:space-between}.stc .board .me{color:#f7cf83}
.stc .sheet .plate{flex:none;width:100%;height:54px;justify-content:center;padding:0 14px}
.stc.small .sheet .big{font-size:56px;line-height:58px}.stc.small dl{margin-top:8px}.stc.small dt,.stc.small dd{padding:4px 0}.stc.small .board{margin:8px 0 10px}
.stc.small .panel{gap:3px}.stc.small .plate,.stc.small .act,.stc.small .tool{height:46px}
@media (max-width:380px){.stc .delays button{width:34px}.stc .who{gap:5px}.stc .who span{letter-spacing:.02em}.stc .who canvas{width:18px;height:18px}.stc .who b{font-size:14px}.stc .who span{font-size:11.5px}}
`;
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-3"/></svg>', clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.500a8 8 0 010 11"/></svg>', mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 10l5 5M21 10l-5 5"/></svg>',
  dial: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.500" fill="#152534" stroke="#5a3f1a" stroke-width="1.500"/><g fill="none" stroke-width="3.200"><path d="M7.500 23A13 13 0 0112 10" stroke="#ecd49a"/><path d="M14 8.500A13 13 0 0126 8.500" stroke="#e09a3c"/><path d="M28 10A13 13 0 0132.500 23" stroke="#c9503a"/></g><g class="needle" style="transform-origin:20px 22px;transition:transform .45s cubic-bezier(.3,1.500,.5,1)"><path d="M20 9l1.500 13h-3z" fill="#f7ecd2"/></g><circle cx="20" cy="22" r="2.600" fill="#d9b36a"/></svg>',
  star: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l3 13.500L36 20l-13 4.500L20 38l-3-13.500L4 20l13-4.500z"/></svg>'
};

function makeUI(ctx, on) {
  const root = ctx.createRoot({ layer: 'overlay', input: 'passthrough' }); root.classList.add('stc');
  root.innerHTML = `<style>${CSS}</style>
<div class="top"><div><div class="title">SLEIGH TRAFFIC CONTROL</div><div class="score num">0</div><div class="best">BEST <span class="num">0</span></div></div>
<div class="right"><div class="round"><span>ROUND 1</span></div><div class="mult num">×1</div><div class="pips"></div></div></div>
<button class="icon mute" aria-label="Sound"></button><div class="clock" hidden><div class="num"></div><small>TO DISPATCH</small></div>
<div class="hint" aria-live="polite"></div><div class="say" aria-live="polite"><b></b><span></span></div>
<div class="panel plan"><div class="sel"><div class="who"><canvas width="66" height="66"></canvas><div><b></b><span></span></div></div><div class="delays" role="group" aria-label="Departure delay"></div><button class="icon clear" aria-label="Clear this route">${ICON.clear}</button></div>
<div class="act"><button class="tool preview" aria-label="Preview flight">${ICON.play}</button><button class="plate go">${ICON.dial}<div><b></b><span></span></div></button><button class="tool undo" aria-label="Undo">${ICON.undo}</button></div></div>
<div class="panel fly off"><div class="act"><button class="plate star">${ICON.star}<div><b>NORTH STAR HOLD</b><span></span></div></button></div></div>
<div class="end" hidden><div class="sheet"><h2>THE LAST SLEIGH IS IN</h2><div class="big num"></div><div class="was"></div><dl></dl><div class="board"></div><button class="plate again"><div><b>PLAY AGAIN</b></div></button></div></div>`;
  const $ = q => root.querySelector(q), E = { top: $('.top'), score: $('.score'), best: $('.best .num'), round: $('.round span'), mult: $('.mult'), pips: $('.pips'), mute: $('.mute'), clock: $('.clock'), clockN: $('.clock .num'), hint: $('.hint'), say: $('.say'), plan: $('.plan'), fly: $('.fly'), whoC: $('.who canvas'), who: $('.who b'), info: $('.who span'), delays: $('.delays'), clear: $('.clear'), preview: $('.preview'), go: $('.go'), goB: $('.go b'), goS: $('.go span'), needle: $('.needle'), undo: $('.undo'), star: $('.star'), starS: $('.star span'), end: $('.end'), endH: $('.sheet h2'), big: $('.big'), was: $('.was'), dl: $('dl'), board: $('.board'), again: $('.again') };
  for (let d = 0; d <= MAX_DELAY; d++) { const b = document.createElement('button'); b.textContent = d ? '+' + d : 'NOW'; b.setAttribute('aria-label', d ? `Depart ${d} seconds later` : 'Depart immediately'); E.delays.appendChild(b); ctx.listen(b, 'click', () => on.delay(d)); }
  for (const [k, f] of [['mute', 'mute'], ['clear', 'clear'], ['preview', 'preview'], ['go', 'dispatch'], ['undo', 'undo'], ['star', 'arm'], ['again', 'again']]) ctx.listen(E[k], 'click', () => on[f]());
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  let shownMark = null;
  return {
    E, root, set,
    layout(L) { root.classList.toggle('small', L.small); const px = (el, o) => { for (const k in o) el.style[k] = o[k] == null ? '' : o[k] + 'px'; }; px(E.top, { left: L.x, top: L.top, width: L.w }); px(E.clock, { left: L.x + L.w / 2 + 14, top: L.top + 14 }); px(E.mute, { left: L.x + L.w - 44 + 11, top: L.top + 56 }); px(E.hint, { left: L.x + 24, width: L.w - 48, top: L.hintY }); px(E.say, { top: L.sayY }); for (const p of [E.plan, E.fly]) px(p, { left: L.x, width: L.w, bottom: L.bottom }); E.end.style.padding = `${L.safe.top + 8}px 0 ${L.safe.bottom + 4}px`; },
    hint(t) { if (t) E.hint.textContent = t; E.hint.classList.toggle('on', !!t); },
    hintAt(y) { E.hint.style.top = y + 'px'; },
    sayAt(y) { E.say.style.top = y + 'px'; },
    say(b, s, bad) { E.say.classList.toggle('on', !!b); E.say.classList.toggle('bad', !!bad); if (b) { E.say.firstChild.textContent = b; E.say.lastChild.textContent = s || ''; } },
    sound(m) { E.mute.innerHTML = m ? ICON.mute : ICON.sound; E.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); },
    pips(list, lives) { E.pips.innerHTML = list.map(p => `<i class="pip ${p}"></i>`).join('') + '<i class="sep"></i>' + [0, 1, 2].map(i => `<i class="candle ${i < lives ? '' : 'out'}"></i>`).join(''); },
    mark(m) { if (shownMark === m) return; shownMark = m; const g = E.whoC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 66, 66); drawMark(g, m, 33, 33, 27); },
    end(show) { if (show) { E.end.hidden = false; void E.end.offsetWidth; E.end.classList.add('on'); } else { E.end.classList.remove('on'); E.end.hidden = true; } }
  };
}

// ---- 11_game.js ----
// The game: rounds, input, flight, drawing. One plane of coordinates for everything the player touches.
const WARN = { safe: '#ecd49a', caution: '#eda043', danger: '#dc5b41' };
const CANDLES = 3;

async function startGame(ctx) {
  const canvas = ctx.createCanvas2D({ coordinateSpace: 'css', maxDpr: 2, alpha: false, layer: 'content' });
  const g = canvas.getContext('2d'), dpr = Math.min(2, ctx.nativeDpr || ctx.dpr || 1), audio = makeAudio(ctx), scoreTrack = ctx.game.score();
  let gone = false, attempt = 0; ctx.onDestroy(() => { gone = true; audio.destroy(); });
  const store = { get(k) { try { return ctx.capabilities.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } }, set(k, v) { try { if (ctx.capabilities.storage) ctx.storage.set(k, v); } catch (e) { /* convenience only */ } } };
  const buzz = k => { if (ctx.capabilities.haptics) ctx.platform.haptic(k); };

  // ---- State. `run` lasts one night, `R` one round; both are rebuilt whole, never patched.
  let best = Number(store.get('best')) || 0, run = null, R = null, next = null, mode = 'plan', time = 0, L = {}, scene = null, fading = null, painting = null, freshStart = true;
  const newRun = () => ({ rng: makeRng((Math.random() * 4294967296) >>> 0), score: 0, streak: 0, candles: CANDLES, round: 1, delivered: 0, onTime: 0, collisions: 0, near: 0, cleared: 0, bestMult: 1 });
  const mult = () => multiplier(run.streak);

  // ---- Layout
  function layout() {
    const W = ctx.width, Hh = ctx.height, a = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 }, small = Hh - a.top - a.bottom < 600;
    const w = Math.min(W - a.left - a.right - 24, 460), x = a.left + (W - a.left - a.right - w) / 2, top = a.top + 8, lines = small ? 34 : 40, panel = (small ? 93 : 100) + lines + 12;
    const skyTop = top + (small ? 58 : 70), skyBottom = Hh - a.bottom - panel, k = clamp(Math.min(W / 400, (skyBottom - skyTop + 14) / 488), 0.4, 1.7);
    const spare = skyBottom + 14 - skyTop - 488 * k, oy = skyTop + Math.max(0, spare) * 0.75 - 6, ox = (W - 400 * k) / 2;
    L = { W, H: Hh, small, x, w, top, safe: a, k, ox, oy, hintY: oy + 8 * k, sayY: oy + 190 * k, bottom: a.bottom + 6, line: { x: x + 6, w: w - 12, y: skyBottom + 6, h: lines } };
    ui.layout(L);
  }
  const toPlane = (x, y) => ({ x: (x - L.ox) / L.k, y: (y - L.oy) / L.k });
  const viewOf = () => ({ x0: -L.ox / L.k, x1: (L.W - L.ox) / L.k, y0: -L.oy / L.k, y1: (L.H - L.oy) / L.k });
  const paintScale = () => { const s = L.k * dpr, px = L.W * L.H * dpr * dpr; return px > 3.2e6 ? s * Math.sqrt(3.2e6 / px) : s; };

  // ---- Work done in slices between frames: painting the town, planning the round after this one
  function pump(ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (painting) { const r = painting.gen.next(); if (r.done) { const p = painting; painting = null; if (p.round === R) { fading = scene ? { canvas: scene.canvas, t: 0 } : null; scene = r.value; } else p.round.scene = r.value; } continue; }
      if (next && !next.round) { const r = next.gen.next(); if (r.done) next.round = r.value; continue; }
      if (next && next.round && !next.round.scene && !next.painted) { next.painted = true; painting = { gen: paintScene(next.round.town, viewOf(), paintScale(), {}), round: next.round }; continue; }
      break;
    }
  }
  const finish = gen => { let r; while (!(r = gen.next()).done); return r.value; };
  function takeRound(n) {
    let r;
    if (next && next.n === n) { r = next.round || finish(next.gen); if (!r.scene && painting && painting.round === r) { r.scene = finish(painting.gen); painting = null; } } else r = finish(makeRound(n, run.rng));
    next = { n: n + 1, gen: makeRound(n + 1, run.rng), round: null };
    return r;
  }

  // ---- Rounds
  const placeHint = () => ui.hintAt(R.sleighs.some(s => s.start.y < 62) ? L.line.y - (L.small ? 38 : 46) : L.hintY);
  function openRound(n) {
    const old = scene; R = takeRound(n);
    R.plans = R.sleighs.map(s => ({ type: s.type, start: s.start, rest: s.rest, route: null, delay: 0 }));
    R.vis = R.sleighs.map((s, i) => ({ flip: s.rest ? -1 : 1, a: s.rest, gait: i * 0.31, tilt: 0, seed: i + 1, alpha: 1, head: { x: s.start.x, y: s.start.y, a: s.rest }, tail: { x: s.start.x - Math.cos(s.rest) * s.type.gap, y: s.start.y, a: s.rest }, trail: [], leave: 0, glow: 0, spin: 0 }));
    Object.assign(R, { active: 0, history: [], drag: null, check: null, cross: [], tries: 0, clockLeft: R.clock, base: run.score, flight: null, preview: null, scrub: false, dirty: true, lastTick: 0 });
    if (!R.scene) R.scene = finish(paintScene(R.town, viewOf(), paintScale(), {}));
    scene = R.scene; fading = old ? { canvas: old.canvas, t: 0 } : null;
    mode = 'plan'; fx.length = 0; smoke.length = 0; placeHint(); ui.hint(R.hint || ''); ui.say(null); audio.mood('plan'); audio.wind(0); recheck(); hud();
  }
  function retryRound() {
    run.score = R.base; scoreTrack.set(run.score); R.tries++; R.clockLeft = R.clock ? Math.max(30, R.clock * 0.6) : 0; R.flight = null; R.preview = null; R.drag = null;
    R.sleighs.forEach((s, i) => { const v = R.vis[i]; v.alpha = 1; v.leave = 0; v.spin = 0; v.trail.length = 0; v.glow = 0; v.settle = true; });
    mode = 'plan'; ui.say(null); audio.mood('plan'); audio.wind(0); recheck(); hud();
  }
  function startRun() {
    attempt++; run = newRun(); run.previousBest = best; next = null; painting = null; scoreTrack.set(0); ui.end(false); openRound(1);
    if (!freshStart) ctx.platform.start(); else freshStart = 'waiting';
  }
  const gesture = () => { audio.unlock(); if (freshStart === 'waiting') { freshStart = false; ctx.platform.start(); } ctx.platform.interact(); };

  // ---- Planning
  const ready = p => !!(p.route && !p.route.problem);
  function recheck() {
    const old = R.check ? R.check.conflicts.filter(c => c.level === 'danger').length : 0;
    R.check = predict(R.plans, R.town); R.cross = crossings(R.plans).filter(c => !R.check.conflicts.some(k => k.a === c.a && k.b === c.b && hypot(k.x - c.x, k.y - c.y) < 46));
    const n = R.check.conflicts.filter(c => c.level === 'danger').length; if (n > old) { audio.play('warn'); buzz('warning'); }
    audio.mood(n ? 'tense' : 'plan'); panel();
  }
  const snapshot = () => { R.history.push(R.plans.map(p => ({ route: p.route, delay: p.delay }))); if (R.history.length > 40) R.history.shift(); };
  function setDelay(d) { if (mode !== 'plan') return; gesture(); const p = R.plans[R.active]; if (p.delay === d) return; snapshot(); p.delay = d; audio.play('notch', d); buzz('light'); recheck(); }
  function undo() { if (mode !== 'plan' || !R.history.length) return; gesture(); const h = R.history.pop(); h.forEach((s, i) => { R.plans[i].route = s.route; R.plans[i].delay = s.delay; }); audio.play('erase'); recheck(); }
  function clearRoute() { if (mode !== 'plan' || !R.plans[R.active].route) return; gesture(); snapshot(); R.plans[R.active].route = null; audio.play('erase'); recheck(); }
  function select(i) { if (R.active !== i) { R.active = i; audio.play('pick'); buzz('light'); } panel(); }

  function panel() {
    if (!R || !ui) return; const E = ui.E, p = R.plans[R.active], s = R.sleighs[R.active], arr = R.check && R.check.arrivals[R.active];
    ui.mark(s.mark); ui.set(E.who, s.type.id === 'standard' ? s.mark.name.toUpperCase() : `${s.mark.name.toUpperCase()} · ${s.type.name.toUpperCase()}`);
    let info = `DUE ${s.due.toFixed(1)} s`, cls = '';
    if (p.route && p.route.problem) { info = { tight: 'TURN TOO TIGHT', building: 'TOO NEAR A ROOF', unfinished: 'LINE UNFINISHED' }[p.route.problem]; cls = 'bad'; }
    else if (arr != null) { const late = arr > s.due; info = `LANDS ${arr.toFixed(1)} · DUE ${s.due.toFixed(1)}`; if (late) cls = 'late'; }
    ui.set(E.info, info); E.info.className = cls;
    Array.from(E.delays.children).forEach((b, d) => b.setAttribute('aria-pressed', String(p.delay === d)));
    E.clear.style.visibility = p.route ? 'visible' : 'hidden'; E.undo.disabled = !R.history.length;
    const left = R.plans.filter(q => !ready(q)).length, dang = R.check ? R.check.conflicts.filter(c => c.level === 'danger').length : 0, caut = R.check ? R.check.conflicts.length - dang : 0, lates = R.check ? R.check.arrivals.filter((a, i) => a != null && a > R.sleighs[i].due).length : 0;
    E.go.disabled = left > 0; E.preview.disabled = left === R.plans.length;
    ui.set(E.goB, left ? (left === 1 ? '1 ROUTE TO DRAW' : left + ' ROUTES TO DRAW') : 'DISPATCH ALL');
    ui.set(E.goS, dang ? (dang === 1 ? '1 COLLISION AHEAD' : dang + ' COLLISIONS AHEAD') : caut ? 'CLOSE PASSING' : left ? (left === R.plans.length ? 'DRAG FROM A SLEIGH' : 'TRAFFIC CLEAR SO FAR') : lates ? lates + ' WILL BE LATE' : 'TRAFFIC CLEAR');
    E.needle.style.transform = `rotate(${dang ? 62 : caut ? 0 : -62}deg)`;
    E.preview.innerHTML = R.preview && !R.scrub ? ICON.stop : ICON.play;
  }
  function hud() {
    const E = ui.E, m = mult(); ui.set(E.score, run.score.toLocaleString('en-US')); ui.set(E.best, Math.max(best, run.score).toLocaleString('en-US')); ui.set(E.round, 'ROUND ' + run.round); ui.set(E.mult, '×' + m); E.mult.classList.toggle('on', m > 1);
    ui.pips(R.sleighs.map((s, i) => { const b = R.flight && R.flight.bodies[i]; return b && b.state === 'done' ? (b.arrived <= s.due ? 'in' : 'late') : ''; }), run.candles);
    E.plan.classList.toggle('off', mode !== 'plan'); E.fly.classList.toggle('off', mode !== 'flight');
    const used = R.flight && R.flight.holdUsed; E.star.disabled = !!used; E.star.classList.toggle('armed', !!R.armed); ui.set(E.starS, used ? 'USED THIS ROUND' : R.armed ? 'NOW TAP A SLEIGH' : 'TAP A SLEIGH TO STOP IT, ONCE');
    E.clock.hidden = !(mode === 'plan' && R.clock);
  }

  // ---- Pointer
  const pos = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const onLine = q => q.y >= L.line.y - 6 && q.y <= L.line.y + L.line.h + 6 && q.x >= L.x - 6 && q.x <= L.x + L.w + 6;
  let pointer = null;
  function nearestSleigh(p, reach) { let b = -1, m = reach; R.sleighs.forEach((s, i) => { const v = R.vis[i]; if (v.leave || v.alpha < 0.5) return; const d = Math.min(hypot(p.x - v.head.x, p.y - v.head.y), hypot(p.x - v.tail.x, p.y - v.tail.y), hypot(p.x - (v.head.x + v.tail.x) / 2, p.y - (v.head.y + v.tail.y) / 2)) - (i === R.active ? 4 : 0); if (d < m) { m = d; b = i; } }); return b; }
  ctx.listen(canvas, 'pointerdown', e => {
    if (pointer !== null || !R) return; const q = pos(e), p = toPlane(q.x, q.y), reach = Math.max(30, 26 / L.k); e.preventDefault(); gesture();
    if (mode === 'fail' || mode === 'clear') { if (R.pause > 0.5) R.skip = true; return; }
    if (mode === 'flight') { const i = nearestSleigh(p, reach + 10); if (i >= 0) hold(i); return; }
    if (mode !== 'plan') return;
    const grab = () => { pointer = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* the drag still works inside the canvas */ } };
    if (onLine(q)) { grab(); R.scrub = true; scrubTo(q.x); return; }
    if (R.preview) { R.preview = null; panel(); }
    // Take up an unfinished line at its end, or start from a sleigh.
    const cur = R.plans[R.active].route; let i = -1, resume = false;
    if (cur && cur.problem === 'unfinished') { const t = cur.pts[cur.pts.length - 1]; if (hypot(p.x - t.x, p.y - t.y) < reach) { i = R.active; resume = true; } }
    if (i < 0) i = nearestSleigh(p, reach);
    if (i < 0) { const c = R.sleighs.findIndex(s => hypot(p.x - s.drop.x, p.y - s.drop.y - 8) < 24); if (c >= 0) select(c); return; }
    grab(); select(i); const s = R.sleighs[i];
    R.drag = { i, from: p, pts: resume ? R.drafts[i].slice() : [{ x: s.start.x, y: s.start.y }], live: resume, blocked: 0, at: p, saved: false };
  });
  ctx.listen(canvas, 'pointermove', e => {
    if (e.pointerId !== pointer || !R) return; const q = pos(e); if (R.scrub) { scrubTo(q.x); return; }
    const d = R.drag; if (!d || mode !== 'plan') return; const p = d.at = toPlane(q.x, q.y); if (!d.live && hypot(p.x - d.from.x, p.y - d.from.y) < 9) return;
    if (!d.saved) { d.saved = true; d.live = true; snapshot(); ui.hint(null); }
    const s = R.sleighs[d.i], T = s.type; let hit = !extendDraft(R.town, d.pts, p, T); d.blocked = hit ? Math.min(1, d.blocked + 0.25) : 0; if (hit) audio.play('blocked');
    const near = hypot(p.x - s.drop.x, p.y - s.drop.y) < 21 || (Math.abs(p.x - s.drop.x) < 16 && p.y > s.drop.y && p.y < s.drop.y + 40);
    let done = false;
    if (near) { const t = d.pts[d.pts.length - 1]; if (hypot(t.x - s.drop.x, t.y - s.drop.y) >= 34 && !lineClear(R.town, t, s.drop, T.radius)) { const way = findPath(R.town, t, s.drop, T.radius + 1.5); if (way) for (let i = 1; i < way.length; i++) d.pts.push(way[i]); } }
    if (near) { const t = d.pts[d.pts.length - 1]; if (hypot(t.x - s.drop.x, t.y - s.drop.y) < 34 || lineClear(R.town, t, s.drop, T.radius)) { while (d.pts.length > 2 && hypot(d.pts[d.pts.length - 1].x - s.drop.x, d.pts[d.pts.length - 1].y - s.drop.y) < 13) d.pts.pop(); if (hypot(d.pts[d.pts.length - 1].x - s.drop.x, d.pts[d.pts.length - 1].y - s.drop.y) > 1) d.pts.push({ x: s.drop.x, y: s.drop.y }); done = true; } }
    d.dirty = true; d.done = done; if (done) endDrag();
    else audio.play('draw', d.pts.length / 60);
  });
  function drawRoute() { const d = R.drag; if (!d || !d.live) return; const p = R.plans[d.i]; p.route = d.done ? finishRoute(R.town, d.pts, p.type) : buildRoute(R.town, d.pts, p.type, false); d.dirty = false; }
  function endDrag() {
    const d = R.drag; R.drag = null; if (!d || !d.live || d.pts.length < 2) { return; }
    R.drag = d; drawRoute(); R.drag = null; (R.drafts = R.drafts || [])[d.i] = d.pts.slice();
    const r = R.plans[d.i].route, s = R.sleighs[d.i];
    if (d.done && r && !r.problem) {
      audio.play('snap'); buzz('medium'); R.vis[d.i].glow = 1; pop(s.drop.x, s.drop.y, s.mark.rgb, 9);
      const j = R.plans.findIndex(q => !ready(q)); recheck(); if (j >= 0) { R.active = j; panel(); }
    } else {
      buzz('light'); recheck();
      const other = d.done ? null : R.sleighs.find((o, k) => k !== d.i && hypot(d.at.x - o.drop.x, d.at.y - o.drop.y) < 24);
      if (other) { floats.push({ x: other.drop.x, y: other.drop.y - 14, t: 0, s: 'WRONG CHIMNEY', c: WARN.danger }); audio.play('blocked'); }
    }
  }
  const release = e => { if (e.pointerId !== pointer) return; pointer = null; if (!R) return; if (R.scrub) { R.scrub = false; if (mode === 'plan') R.preview = null; panel(); return; } if (mode === 'plan') endDrag(); else R.drag = null; };
  ctx.listen(canvas, 'pointerup', release); ctx.listen(canvas, 'pointercancel', release);
  const span = () => Math.max(6, R.flight ? R.flight.t : 0, R.check ? R.check.end : 0, ...R.sleighs.map(s => s.due)) + 0.6;
  const lineX0 = () => L.line.x + 16, lineX = t => lineX0() + (L.line.w - 22) * t / R.span;
  function scrubTo(x) { if (mode !== 'plan' || !R.plans.some(ready)) return; R.preview = { t: clamp((x - lineX0()) / (L.line.w - 22), 0, 1) * R.span }; panel(); }

  // ---- Flight
  function dispatch(auto) {
    if (mode !== 'plan' || (!auto && !R.plans.every(ready))) return; if (!auto) gesture();
    R.drag = null; R.preview = null; pointer = null; R.scrub = false; R.plans.forEach(p => { if (!ready(p)) p.route = null; });
    R.flight = makeFlight(R.plans, R.town); R.acc = 0; R.armed = 0; R.slow = 1; R.landed = 0; R.vis.forEach(v => { v.trail.length = 0; }); mode = 'flight'; ui.hint(null); audio.play('dispatch'); audio.mood('flight'); audio.wind(1); buzz('medium'); hud();
  }
  function arm() { if (mode !== 'flight' || R.flight.holdUsed) return; gesture(); R.armed = R.armed ? 0 : 2.4; hud(); }
  function hold(i) {
    if (!holdSleigh(R.flight, i)) return; R.armed = 0; const v = R.vis[i]; v.star = 1; audio.play('hold'); buzz('success');
    for (let k = 0; k < 22; k++) { const a = TAU * k / 22; spark(v.head.x, v.head.y, Math.cos(a) * 42, Math.sin(a) * 42, [255, 224, 150], 0.9, 1.1); } hud();
  }
  function gain(points, x, y, label) { const n = Math.round(points * mult()); run.score += n; scoreTrack.set(run.score); floats.push({ x, y, t: 0, s: (label ? label + '  ' : '') + '+' + n, c: label === 'LATE' ? '#c9a878' : '#ffe2a2' }); hud(); }
  function onEvent(e) {
    const s = e.i != null ? R.sleighs[e.i] : null;
    if (e.type === 'depart') audio.play('launch');
    else if (e.type === 'deliver') {
      const v = R.vis[e.i], p = deliveryPoints(e.t, s.due, R.plans[e.i].route.length, s.ref); v.leave = 0.001; v.glow = 1.6; run.delivered++; if (p.onTime) run.onTime++;
      fx.push({ k: 'gift', x: v.tail.x, y: v.tail.y, tx: s.chimney.x, ty: s.chimney.y + 2, t: 0, rgb: s.mark.rgb }); audio.play('deliver', R.landed++); buzz('success'); gain(p.points, s.drop.x, s.drop.y - 16, p.onTime ? '' : 'LATE');
    } else if (e.type === 'near') { run.near++; audio.play('near'); buzz('light'); gain(POINTS.near, e.x, e.y - 12, 'CLOSE CALL'); }
    else if (e.type === 'collide' || e.type === 'building') {
      run.collisions++; audio.play('crash'); buzz('error'); R.slow = 0.3; const who = e.type === 'collide' ? [e.a, e.b] : [e.i];
      for (const i of who) { const v = R.vis[i]; v.spin = (i % 2 ? 1 : -1) * 3.2; v.vx = Math.cos(v.head.a) * 26; v.vy = -30; }
      for (let k = 0; k < 46; k++) { const a = Math.random() * TAU, q = 20 + Math.random() * 90; spark(e.x, e.y, Math.cos(a) * q, Math.sin(a) * q, k % 3 ? [235, 242, 248] : [255, 190, 100], 0.7 + Math.random() * 0.7, 1 + Math.random()); }
      fx.push({ k: 'ring', x: e.x, y: e.y, t: 0 });
      fail('COLLISION', e.type === 'collide' ? `${R.sleighs[e.a].mark.name} and ${R.sleighs[e.b].mark.name} met at ${R.flight.t.toFixed(1)} seconds` : 'A sleigh struck a rooftop', e.y);
    }
  }
  function fail(head, text, y) {
    if (mode !== 'flight') return; mode = 'fail'; R.pause = 0; R.skip = false; run.streak = 0; run.candles--; R.armed = 0; audio.wind(0);
    ui.sayAt(L.oy + (y != null && y < 150 ? 215 : 34) * L.k); ui.say(head, text + (run.candles > 0 ? '. Same round, your routes are kept.' : '.'), true); hud(); ctx.platform.milestone('round_failed', { round: run.round });
  }
  function roundOver() {
    const lost = R.flight.bodies.filter(b => b.state !== 'done').length;
    if (lost) { fail('UNDELIVERED', lost === 1 ? 'One sleigh never left' : lost + ' sleighs never left'); audio.play('crash'); return; }
    run.bestMult = Math.max(run.bestMult, mult()); const bonus = Math.round(POINTS.perfect * mult()); run.score += bonus; scoreTrack.set(run.score); run.cleared++; const was = mult(); run.streak++; const m = mult();
    mode = 'clear'; R.pause = 0; R.skip = false; audio.play('clear'); audio.wind(0); audio.mood('plan'); ui.sayAt(L.sayY); ui.say('All delivered', `ROUND BONUS +${bonus}${m > was ? '   ·   STREAK ×' + m : ''}`); hud(); if (run.score > best) { best = run.score; store.set('best', best); }
    ctx.platform.milestone('round_clear', { round: run.round, score: run.score });
    // A cleared round is safe, so a new best is sent now in case the player leaves before the night ends.
    if (run.score > run.previousBest) submitScore().catch(e => ctx.platform.error({ stage: 'checkpoint', message: String(e && e.message || e) }));
  }
  const submitScore = () => scoreTrack.submit('score', { label: run.score.toLocaleString('en-US') + ' pts' });
  function endRun() {
    mode = 'end'; ui.say(null); hud(); const owner = attempt, prev = run.previousBest, isBest = run.score > prev; if (run.score > best) best = run.score; store.set('best', best);
    const E = ui.E; ui.set(E.big, run.score.toLocaleString('en-US')); ui.set(E.was, isBest ? 'YOUR BEST NIGHT YET' : 'BEST ' + best.toLocaleString('en-US')); E.was.classList.toggle('new', isBest);
    E.dl.innerHTML = [['PRESENTS DELIVERED', run.delivered], ['ON TIME', run.onTime], ['ROUNDS CLEARED', run.cleared], ['COLLISIONS', run.collisions], ['BEST STREAK', '×' + run.bestMult]].map(r => `<dt>${r[0]}</dt><dd class="num">${r[1]}</dd>`).join('');
    ui.set(E.board, 'Reading the leaderboard…'); ui.end(true); audio.mood(isBest ? 'best' : 'result'); audio.play(isBest ? 'best' : 'end'); ctx.platform.fail({ score: run.score, round: run.round });
    const mine = () => !gone && owner === attempt && mode === 'end';
    submitScore().then(() => scoreTrack.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 })).then(b => {
      if (!mine()) return; E.board.textContent = ''; const me = b && b.viewerRank, rows = ((b && b.rows) || []).slice(0, 3);
      const add = (rank, name, value, c) => { const d = document.createElement('div'); if (c) d.className = 'me'; const l = document.createElement('span'), r = document.createElement('span'); l.textContent = `${rank}  ${name}`; r.textContent = Number(value).toLocaleString('en-US'); d.appendChild(l); d.appendChild(r); E.board.appendChild(d); };
      rows.forEach((r, i) => { const self = me && r.rank === me.rank; add(r.rank || i + 1, self ? 'You' : r.username || r.displayName || 'Dispatcher', r.value, self); });
      if (me && me.rank != null && !rows.some(r => r.rank === me.rank)) add(me.rank, 'You', me.value, true);
      if (!rows.length && !me) E.board.textContent = 'No scores on the board yet.';
    }).catch(() => { if (mine()) ui.set(E.board, 'Leaderboard unavailable. Your best is kept on this device.'); });
  }

  // ---- Particles and floating figures
  const fx = [], floats = [], sparks = [], smoke = [];
  const spark = (x, y, vx, vy, rgb, life, r) => { if (sparks.length < 260) sparks.push({ x, y, vx, vy, rgb, life, max: life, r }); };
  const pop = (x, y, rgb, n) => { for (let i = 0; i < n; i++) { const a = TAU * i / n + Math.random() * 0.3; spark(x, y, Math.cos(a) * 26, Math.sin(a) * 26, rgb, 0.55, 0.8); } };
  const flakes = []; { const r = makeRng(3); for (let i = 0; i < 118; i++) { const d = i < 64 ? 0 : i < 106 ? 1 : 2; flakes.push({ d, x: r(), y: r(), v: [11, 24, 52][d] * r.range(0.8, 1.2), s: [0.55, 1, 1.9][d] * r.range(0.75, 1.25), w: r() * TAU }); } }
  const twinkles = []; { const r = makeRng(9); for (let i = 0; i < 26; i++) twinkles.push({ x: r(), y: Math.pow(r(), 1.3) * 0.42, s: r.range(3, 7), p: r() * TAU, v: r.range(0.6, 1.8) }); }

  // ---- Step
  function update(ms) {
    const dt = Math.min(0.08, ms / 1000); time += dt; pump(mode === 'flight' ? 3 : 5); if (!R) return;
    if (R.drag && R.drag.dirty) { drawRoute(); panel(); }
    if (fading) { fading.t += dt / 0.7; if (fading.t >= 1) fading = null; }
    if (mode === 'plan') {
      if (R.clock && !(run.round === 3 && !R.plans.some(p => p.route))) {
        R.clockLeft -= dt; const s = Math.max(0, Math.ceil(R.clockLeft)); ui.set(ui.E.clockN, String(s)); ui.E.clock.classList.toggle('low', s <= 10); if (s <= 10 && s !== R.lastTick) { R.lastTick = s; audio.play('tick'); }
        if (R.clockLeft <= 0) { if (R.drag) endDrag(); dispatch(true); }
      } else if (R.clock) ui.set(ui.E.clockN, String(Math.ceil(R.clockLeft)));
      if (R.preview && !R.scrub) { R.preview.t += dt * 2.4; if (R.preview.t > R.check.end + 0.3) { R.preview = null; panel(); } }
    }
    if (R.flight && (mode === 'flight' || mode === 'fail')) {
      if (R.armed) { R.armed -= dt; if (R.armed <= 0) { R.armed = 0; hud(); } }
      const want = mode === 'fail' ? 0.3 : R.armed ? 0.3 : 1; R.slow += (want - R.slow) * Math.min(1, dt * 12); R.acc += dt * R.slow;
      while (R.acc >= DT) { R.acc -= DT; if (R.flight.over) break; for (const e of stepFlight(R.flight).slice()) if (mode === 'flight' || e.type === 'collide') onEvent(e); if (mode === 'fail') { R.acc = 0; break; } }
      const f = R.flight.bodies.filter(b => b.state === 'flying').length; if (f && mode === 'flight') audio.play('trot', f / R.sleighs.length);
      if (mode === 'flight' && R.flight.over) { R.tailOff = (R.tailOff || 0) + dt; if (R.tailOff > 0.45) { R.tailOff = 0; roundOver(); } }
    }
    if (mode === 'fail' || mode === 'clear') { R.pause += dt; if (R.skip || R.pause > (mode === 'fail' ? 2.6 : 1.9)) { if (mode === 'clear') { run.round++; openRound(run.round); } else if (run.candles > 0) retryRound(); else endRun(); } }
    // Figures in the sky follow the simulation; they never lead it.
    R.vis.forEach((v, i) => {
      const s = R.sleighs[i], p = R.plans[i], b = R.flight && R.flight.bodies[i], flying = b && b.state === 'flying'; v.star = Math.max(0, (v.star || 0) - dt / HOLD_SECONDS); v.glow = Math.max(0, v.glow - dt * 0.8);
      if (v.spin && mode === 'fail') { v.vy += 90 * dt; v.head.x += v.vx * dt; v.head.y += v.vy * dt; v.tail.x += v.vx * 0.7 * dt; v.tail.y += v.vy * 0.8 * dt; v.head.a += v.spin * dt; v.tail.a -= v.spin * 0.7 * dt; v.alpha = Math.max(0, v.alpha - dt * 0.5); return; }
      if (v.leave) { v.leave += dt; const k = v.leave; v.head.x += Math.cos(v.face) * 34 * dt * (1 + k * 2); v.tail.x += Math.cos(v.face) * 34 * dt * (1 + k * 2); v.head.y -= 62 * dt * (1 + k); v.tail.y -= 48 * dt * (1 + k); const a = Math.atan2(v.head.y - v.tail.y, v.head.x - v.tail.x); v.head.a = v.tail.a = a; v.alpha = clamp(1.15 - k * 0.9, 0, 1); v.gait += dt * 2.2; return; }
      if (b && b.state !== 'grounded') { v.head.x = b.head.x; v.head.y = b.head.y; v.tail.x = b.tail.x; v.tail.y = b.tail.y; const da = b.tail.a - v.tail.a; v.tilt += (clamp(da / Math.max(dt, 0.001) * 0.05, -0.22, 0.22) - v.tilt) * Math.min(1, dt * 6); v.head.a = b.head.a; v.tail.a = b.tail.a; v.face = Math.cos(b.head.a) >= 0 ? 0 : Math.PI; }
      else {
        let a = p.route && p.route.pts.length > 3 ? p.route.ang[0] : s.rest, d = a - v.a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; v.a += d * Math.min(1, dt * 9); v.tilt *= 0.9; v.face = 0;
        const e = v.settle ? Math.min(1, dt * 7) : 1; v.head.x += (s.start.x - v.head.x) * e; v.head.y += (s.start.y - v.head.y) * e; if (v.settle && hypot(s.start.x - v.head.x, s.start.y - v.head.y) < 0.5) v.settle = false; v.head.a = v.tail.a = v.a; v.tail.x = v.head.x - Math.cos(v.a) * s.type.gap; v.tail.y = v.head.y - Math.sin(v.a) * s.type.gap;
      }
      const c = Math.cos(v.head.a), side = c > 0.12 ? 1 : c < -0.12 ? -1 : v.side || 1; v.side = side; v.flip += (side - v.flip) * Math.min(1, dt * 11);
      v.gait += dt * (flying ? 0.5 + b.v / 42 : 0.25);
      if (flying) { v.trail.push(v.tail.x, v.tail.y); if (v.trail.length > 150) v.trail.splice(0, 2); if (b.v > 8 && Math.random() < dt * 34) spark(v.tail.x - Math.cos(v.tail.a) * 12, v.tail.y - Math.sin(v.tail.a) * 12 + 5, -Math.cos(v.tail.a) * 8 + (Math.random() - 0.5) * 12, 4 + Math.random() * 10, Math.random() < 0.4 ? s.mark.rgb : [255, 226, 170], 0.7 + Math.random() * 0.6, 0.5 + Math.random() * 0.5); } else if (v.trail.length) v.trail.splice(0, 4);
    });
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 16 * dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) if ((floats[i].t += dt) > 1.5) floats.splice(i, 1);
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.k === 'gift' && f.t > 0.34) { fx.splice(i, 1); for (let k = 0; k < 20; k++) spark(f.tx, f.ty, (Math.random() - 0.5) * 50, -20 - Math.random() * 62, k % 3 ? [255, 208, 120] : f.rgb, 0.6 + Math.random() * 0.7, 0.7 + Math.random() * 0.6); } else if (f.t > 1.4) fx.splice(i, 1); }
    // Chimney smoke, thin and slow.
    R.puff = (R.puff || 0) - dt; if (R.puff <= 0) { R.puff = 0.24; R.stack = ((R.stack || 0) + 1) % 8; const h = R.town.houses[R.stack]; if (!R.sleighs.some(s => s.house === R.stack) && h.chimney.x > viewOf().x0) smoke.push({ x: h.chimney.x, y: h.chimney.y, t: 0, s: R.stack }); }
    for (let i = smoke.length - 1; i >= 0; i--) { const s = smoke[i]; s.t += dt; if (s.t > 4.4) smoke.splice(i, 1); }
    for (const f of flakes) { f.y += f.v * dt / L.H; f.x += (Math.sin(time * 0.6 + f.w) * 7 + 4) * (0.5 + f.d * 0.5) * dt / L.W; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); } if (f.x > 1.02) f.x -= 1.04; }
  }

  // ---- Draw
  function trace(p, from, to) { g.beginPath(); for (let i = from; i <= to; i++) i === from ? g.moveTo(p[i].x, p[i].y) : g.lineTo(p[i].x, p[i].y); }
  function drawRouteLine(i, active, dim) {
    const p = R.plans[i], r = p.route; if (!r) return; const s = R.sleighs[i], bad = r.problem === 'tight' || r.problem === 'building', col = bad ? WARN.danger : s.mark.color, n = r.pts.length - 1;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; trace(r.pts, 0, n);
    g.strokeStyle = 'rgba(4,10,18,.55)'; g.lineWidth = 4.4; g.globalAlpha = dim; g.stroke();
    g.strokeStyle = col; g.lineWidth = active ? 7 : 4; g.globalAlpha = (active ? 0.17 : 0.09) * dim; g.stroke();
    g.setLineDash([0.01, active ? 5.2 : 6.4]); g.lineDashOffset = -time * (active ? 7 : 3); g.lineWidth = active ? 2.3 : 1.7; g.globalAlpha = (active ? 1 : 0.72) * dim; g.stroke(); g.setLineDash([]);
    if (r.problem === 'unfinished' && !(R.drag && R.drag.i === i)) { const e = r.pts[n]; g.globalAlpha = 0.9; g.lineWidth = 1; g.beginPath(); g.arc(e.x, e.y, 6 + Math.sin(time * 4) * 1.2, 0, TAU); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(e.x, e.y, 2, 0, TAU); g.fill(); }
    if (bad && r.spot) { g.globalAlpha = 1; g.lineWidth = 1.3; g.beginPath(); g.arc(r.spot.x, r.spot.y, 9, 0, TAU); g.stroke(); }
    g.restore();
  }
  function drawDrop(i, active) {
    const s = R.sleighs[i], d = s.drop, v = R.vis[i], done = v.leave > 0, set = ready(R.plans[i]), pulse = active && !set && mode === 'plan' ? 0.5 + 0.5 * Math.sin(time * 4) : 0;
    g.save(); g.globalCompositeOperation = 'lighter'; glow(g, s.chimney.x, s.chimney.y, 20 + 26 * v.glow, clamp(0.4 + v.glow * 0.6, 0, 1), done || v.glow > 0.1 ? '#ffb650' : s.mark.color); g.restore();
    if (done) return;
    g.save(); g.fillStyle = 'rgba(7,16,26,.82)'; g.beginPath(); g.arc(d.x, d.y, 10, 0, TAU); g.fill(); g.strokeStyle = s.mark.color; g.lineWidth = active ? 1.6 : 1.1; g.globalAlpha = active ? 1 : 0.8; g.stroke();
    if (pulse) { g.globalAlpha = 0.55 * (1 - pulse); g.beginPath(); g.arc(d.x, d.y, 11 + pulse * 9, 0, TAU); g.stroke(); } g.globalAlpha = 1; drawMark(g, s.mark, d.x, d.y, 5.8);
    if (set) { g.fillStyle = s.mark.color; g.beginPath(); g.moveTo(d.x - 2.6, d.y + 11.5); g.lineTo(d.x + 2.6, d.y + 11.5); g.lineTo(d.x, d.y + 15); g.fill(); } g.restore();
  }
  function label(t, x, y, size, col, al) { g.font = `${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = al; g.lineJoin = 'round'; g.strokeStyle = 'rgba(4,9,16,.85)'; g.lineWidth = 3; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.globalAlpha = 1; }
  function drawWarnings() {
    const busy = c => R.check.conflicts.some(k => Math.abs(k.x - c.x) < 62 && Math.abs(k.y - c.y) < 26);
    const mineOf = c => c.a === R.active || c.b === R.active;
    for (const c of R.cross) { if (R.sleighs.some(s => hypot(s.drop.x - c.x, s.drop.y - c.y) < 17) || R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; g.strokeStyle = WARN.safe; g.globalAlpha = mineOf(c) ? 0.95 : 0.5; g.lineWidth = 0.9; g.fillStyle = 'rgba(6,14,22,.75)'; g.beginPath(); g.arc(c.x, c.y, 3.6, 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 1; if (mineOf(c) && !R.preview && !busy(c)) label(c.dt.toFixed(1) + ' s apart', c.x, c.y - 11, 11.5, '#ecdcb4', 0.95); }
    const said = []; for (const c of R.check.conflicts.slice().sort((a, b) => (b.level === 'danger') - (a.level === 'danger') || mineOf(b) - mineOf(a) || a.t - b.t)) {
      if (R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; const bad = c.level === 'danger', col = WARN[c.level], p = 0.5 + 0.5 * Math.sin(time * (bad ? 5 : 3)), r = bad ? 11 : 8.5;
      g.save(); g.translate(c.x, c.y); g.fillStyle = col; g.globalAlpha = bad ? 0.16 + 0.1 * p : 0.12; g.beginPath(); g.arc(0, 0, r + 3 + p * 2, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = bad ? 1.6 : 1.2; if (!bad) g.setLineDash([3, 2.4]); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.setLineDash([]);
      if (bad) { g.lineCap = 'round'; g.lineWidth = 1.9; g.beginPath(); g.moveTo(-3.4, -3.4); g.lineTo(3.4, 3.4); g.moveTo(3.4, -3.4); g.lineTo(-3.4, 3.4); g.stroke(); } else { g.beginPath(); g.arc(0, 0, 1.7, 0, TAU); g.fill(); } g.restore();
      if (!R.preview && !said.some(q => Math.abs(q.x - c.x) < 74 && Math.abs(q.y - c.y) < 17) && said.push(c)) label((bad ? 'collide at ' : 'close at ') + c.t.toFixed(1) + ' s', c.x, c.y - r - 8, 12.5, bad ? '#ffa58d' : '#f6c27c', 1);
    }
  }
  const ghost = { h: {}, t: {} };
  function drawGhosts() {
    const t = R.preview.t; R.plans.forEach((p, i) => { if (!ready(p)) return; const pr = profile(p.type, p.route.length), c = t - p.delay; if (c >= pr.T) return; const s = distanceAt(pr, c); routeAt(p.route, s, ghost.h); routeAt(p.route, s - p.type.gap, ghost.t); drawTeam(g, { type: p.type, mark: R.sleighs[i].mark, head: ghost.h, tail: ghost.t, flip: Math.cos(ghost.h.a) >= 0 ? 1 : -1, time, seed: i, gait: t * 1.7 + i * 0.3, moving: true, alpha: 0.95 }); });
  }
  function drawTimeline() {
    const l = L.line, n = R.sleighs.length, rh = Math.min(9, l.h / n), y0 = l.y + (l.h - rh * n) / 2 + rh / 2, base = span(); R.span = R.span ? R.span + (base - R.span) * 0.2 : base;
    // A dark glass strip, so the schedule reads over lit windows.
    const bx = L.x, by = l.y - 5, bw = L.w, bh = l.h + 10; if (mode === 'plan') { g.fillStyle = vgrad(g, by + bh, by + bh + 54, [[0, 'rgba(5,12,20,.5)'], [1, 'rgba(5,12,20,.62)']]); g.beginPath(); g.roundRect(bx, by + bh + 3, bw, 46, 4); g.fill(); }
    g.fillStyle = 'rgba(5,12,20,.74)'; g.strokeStyle = 'rgba(214,176,106,.34)'; g.lineWidth = 1; g.beginPath(); g.roundRect(bx + 0.5, by, bw - 1, bh, 4); g.fill(); g.stroke();
    g.lineCap = 'round'; const X = lineX;
    R.sleighs.forEach((s, i) => {
      const y = y0 + i * rh, p = R.plans[i], arr = R.check && R.check.arrivals[i], on = i === R.active && mode === 'plan'; drawMark(g, s.mark, l.x + 3, y, 3.6); g.globalAlpha = 0.28; g.strokeStyle = '#9fb0b8'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(R.span), y); g.stroke(); g.globalAlpha = 1;
      if (ready(p) && arr != null) { g.strokeStyle = s.mark.color; g.lineWidth = on ? 3.8 : 2.6; g.globalAlpha = on ? 1 : 0.7; g.beginPath(); g.moveTo(X(p.delay), y); g.lineTo(X(Math.min(arr, s.due)), y); g.stroke(); if (arr > s.due) { g.strokeStyle = WARN.caution; g.setLineDash([1, 4]); g.beginPath(); g.moveTo(X(s.due) + 3, y); g.lineTo(X(arr), y); g.stroke(); g.setLineDash([]); } g.globalAlpha = 1; }
      g.strokeStyle = '#f2e6c8'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(s.due), y - rh * 0.4); g.lineTo(X(s.due), y + rh * 0.4); g.stroke();
    });
    if (mode === 'plan') for (const c of R.check.conflicts) { const x = X(c.t), a = y0 + c.a * rh, b = y0 + c.b * rh; g.strokeStyle = g.fillStyle = WARN[c.level]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); for (const y of [a, b]) { g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); } }
    const t = R.flight && mode !== 'plan' ? R.flight.t : R.preview ? R.preview.t : null;
    if (t != null) { const x = X(Math.min(t, R.span)); g.strokeStyle = '#fff1cc'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, l.y - 1); g.lineTo(x, l.y + l.h + 1); g.stroke(); label(t.toFixed(1) + ' s', clamp(x, l.x + 16, l.x + l.w - 16), l.y - 13, 12, '#fff1cc', 1); }
  }
  function drawCue() {                                       // first round only: a light runs the line to draw
    if (run.round !== 1 || R.drag || R.plans[0].route || mode !== 'plan') return; const way = R.solution[0].route, t = (time * 0.42) % 1.35, d = clamp(t, 0, 1) * way.length, q = routeAt(way, d, {});
    g.save(); g.globalAlpha = t > 1 ? 1 - (t - 1) / 0.35 : 0.9; g.strokeStyle = '#fff0c8'; g.lineCap = 'round'; g.setLineDash([0.01, 6]); g.lineWidth = 1.8; g.beginPath(); for (let s = 0; s <= d; s += 5) { const c = routeAt(way, s, {}); s ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y); } g.stroke(); g.setLineDash([]); g.globalCompositeOperation = 'lighter'; glow(g, q.x, q.y, 20, 0.9, '#ffd58a'); g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(q.x, q.y, 3.4, 0, TAU); g.fill(); g.restore();
  }
  function snow(d) { g.fillStyle = ['rgba(200,218,230,.42)', 'rgba(222,234,242,.55)', 'rgba(236,243,248,.42)'][d]; g.beginPath(); for (const f of flakes) if (f.d === d) { const x = f.x * L.W, y = f.y * L.H; g.moveTo(x + f.s, y); g.arc(x, y, f.s, 0, TAU); } g.fill(); }
  function render() {
    if (!R || !scene) return; const { W, H: Hh, k, ox, oy } = L;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(scene.canvas, 0, 0, W, Hh); if (fading) { g.globalAlpha = 1 - smooth01(fading.t); g.drawImage(fading.canvas, 0, 0, W, Hh); g.globalAlpha = 1; }
    g.globalCompositeOperation = 'lighter'; for (const t of twinkles) { const a = Math.pow(0.5 + 0.5 * Math.sin(time * t.v + t.p), 3); if (a > 0.04) glow(g, t.x * W, t.y * Hh, t.s * (0.6 + a * 0.6), a * 0.8, '#ffe0a6'); } g.globalCompositeOperation = 'source-over';
    snow(0);
    g.save(); g.translate(ox, oy); g.scale(k, k);
    g.globalCompositeOperation = 'lighter'; scene.lamps.forEach((l, i) => glow(g, l[0], l[1], l[2] * 0.8, 0.1 + 0.16 * vnoise(time * 3.2, i * 7), '#ffae52')); g.globalCompositeOperation = 'source-over';
    for (const s of smoke) { const t = s.t / 4.4, sway = Math.sin(s.t * 1.1 + s.s) * 3; glow(g, s.x + s.t * 3.4 + sway * t, s.y - 4 - s.t * 8.5, 4 + s.t * 4.2, 0.24 * Math.min(1, s.t * 2) * (1 - t), '#a9bac6'); }
    const plan = mode === 'plan';
    const drops = () => { for (let i = 0; i < R.sleighs.length; i++) drawDrop(i, plan && i === R.active); };
    if (plan) { for (let i = 0; i < R.plans.length; i++) if (i !== R.active) drawRouteLine(i, false, 1); drawRouteLine(R.active, true, 1); drops(); drawCue(); drawWarnings(); }
    else if (R.flight) R.plans.forEach((p, i) => { const b = R.flight.bodies[i]; if (!p.route || b.state === 'done' || b.state === 'crashed') return; const n = p.route.pts.length - 1, at = clamp(Math.floor(b.s / p.route.length * n), 0, n - 1); g.save(); g.lineCap = 'round'; g.strokeStyle = R.sleighs[i].mark.color; g.globalAlpha = 0.6; g.lineWidth = 1.6; g.setLineDash([0.01, 6.5]); trace(p.route.pts, at, n); g.stroke(); g.restore(); });
    if (!plan) drops();
    // Trails behind the teams.
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; R.vis.forEach((v, i) => { const t = v.trail, n = t.length / 2; if (n < 4) return; const c = R.sleighs[i].mark.rgb; for (let j = 3; j < n; j += 3) { const a = j / n; g.strokeStyle = rgba(c, a * a * 0.5); g.lineWidth = 0.8 + a * 3; g.beginPath(); g.moveTo(t[(j - 3) * 2], t[(j - 3) * 2 + 1]); g.lineTo(t[j * 2], t[j * 2 + 1]); g.stroke(); } }); g.restore();
    const show = plan && R.preview;
    R.vis.forEach((v, i) => { if (v.alpha <= 0.01) return; const s = R.sleighs[i], b = R.flight && R.flight.bodies[i];
      if (plan && i === R.active && !show) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, (v.head.x + v.tail.x) / 2, v.head.y, 40, 0.34, s.mark.color); g.restore(); }
      if (R.armed && b && b.state === 'flying') { g.strokeStyle = '#ffe2a0'; g.globalAlpha = 0.8; g.lineWidth = 1; g.beginPath(); g.arc((v.head.x + v.tail.x) / 2, (v.head.y + v.tail.y) / 2, 27 + Math.sin(time * 9) * 2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      drawTeam(g, { type: s.type, mark: s.mark, head: v.head, tail: v.tail, flip: Math.abs(v.flip) < 0.08 ? 0.08 : v.flip, time, seed: v.seed, gait: v.gait, moving: !!(b && b.state === 'flying'), alpha: v.alpha * (show ? 0.22 : 1), tilt: v.tilt });
      if (v.star > 0) { const mx = (v.head.x + v.tail.x) / 2, my = (v.head.y + v.tail.y) / 2; g.save(); g.globalCompositeOperation = 'lighter'; glow(g, mx, my, 52, v.star * 0.75, '#ffd98c'); g.restore(); g.strokeStyle = '#ffe9b4'; g.lineWidth = 1.4; g.globalAlpha = 0.9; g.beginPath(); g.arc(mx, my, 29, -Math.PI / 2, -Math.PI / 2 + TAU * v.star); g.stroke(); g.globalAlpha = 1; }
      if (!v.leave && !show && v.alpha > 0.5 && !(b && b.state === 'crashed')) { const mx = v.tail.x, my = v.tail.y - (s.type.id === 'heavy' ? 30 : 23); g.fillStyle = 'rgba(7,16,26,.72)'; g.beginPath(); g.arc(mx, my, 6.6, 0, TAU); g.fill(); drawMark(g, s.mark, mx, my, 4.3); }
    });
    if (show) drawGhosts();
    if (R.drag && R.drag.blocked > 0) { const p = pushOut(R.town, R.drag.at, 3) || R.drag.at; g.strokeStyle = WARN.danger; g.lineWidth = 1.4; g.globalAlpha = R.drag.blocked; g.beginPath(); g.arc(p.x, p.y, 10, 0, TAU); g.moveTo(p.x - 6.8, p.y + 6.8); g.lineTo(p.x + 6.8, p.y - 6.8); g.stroke(); g.globalAlpha = 1; }
    for (const f of fx) { if (f.k === 'gift') { const t = f.t / 0.34, x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t * t); g.save(); g.translate(x, y); g.scale(1 - t * 0.35, 1 - t * 0.35); present(g, 0, 3, 7, 6.5, '#a5402f', '#f6deA6', t * 2); g.restore(); } else { g.strokeStyle = '#ffd9b0'; g.globalAlpha = Math.max(0, 0.8 - f.t * 1.2); g.lineWidth = 1.5; g.beginPath(); g.arc(f.x, f.y, 10 + easeOut(f.t) * 46, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
    g.save(); g.globalCompositeOperation = 'lighter'; for (const s of sparks) { g.fillStyle = rgba(s.rgb, clamp(s.life / s.max, 0, 1)); g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); } g.restore();
    for (const f of floats) label(f.s, clamp(f.x, 44, 356), Math.max(14, f.y - easeOut(f.t / 1.5) * 20), 15, f.c, clamp((1.5 - f.t) * 2.5, 0, 1));
    g.restore(); snow(1); if (mode !== 'end') drawTimeline(); snow(2);
  }

  // ---- Go
  const ui = makeUI(ctx, { delay: setDelay, clear: clearRoute, undo, dispatch: () => dispatch(false), arm, preview() { if (mode !== 'plan') return; gesture(); R.preview = R.preview ? null : { t: 0 }; panel(); }, mute() { audio.unlock(); const m = !audio.muted; audio.mute(m); store.set('muted', m); ui.sound(m); }, again() { if (mode !== 'end') return; audio.unlock(); startRun(); } });
  const muted = store.get('muted') === true; audio.mute(muted); ui.sound(muted);
  layout(); finish(buildSprites()); startRun(); render(); ctx.markVisualReady('first round painted'); ctx.platform.ready();
  let sized = [ctx.width, ctx.height].join();
  ctx.onResize(() => { const s = [ctx.width, ctx.height].join(); layout(); if (s === sized && scene) { const v = viewOf(); if (Math.abs(v.y0 - scene.view.y0) < 0.5) { render(); return; } } sized = s; if (R) { placeHint(); R.scene = null; scene = R.scene = finish(paintScene(R.town, viewOf(), paintScale(), {})); if (next && next.round) { next.round.scene = null; next.painted = false; } if (painting) painting = null; fading = null; } render(); });
  ctx.listen(window, 'keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !R) return; const k = e.key;
    if (mode === 'plan') { if (k >= '1' && k <= '5' && R.sleighs[k - 1]) select(k - 1); else if (k === '[' || k === '-') setDelay(Math.max(0, R.plans[R.active].delay - 1)); else if (k === ']' || k === '=') setDelay(Math.min(MAX_DELAY, R.plans[R.active].delay + 1)); else if (k === 'z' || k === 'Z') undo(); else if (k === 'Enter' && e.target.tagName !== 'BUTTON') dispatch(false); }
    else if (mode === 'flight') { if (k === 'h' || k === 'H') arm(); else if (k >= '1' && k <= '5') hold(k - 1); }
  });
  ctx.game.loop({ update, render });
  // Text faces arrive when they arrive; the layout does not wait for them.
  for (const [fam, name] of [['STC Label', 'bebas-neue'], ['STC Serif', 'dm-serif-display']]) ctx.loadFont(fam, name, '1.0.0', { weight: '400', style: 'normal' }).catch(e => ctx.platform.error({ stage: 'font', name, message: String(e && e.message || e) }));
  ctx.loadFont('STC Serif', 'dm-serif-display', '1.0.0', { weight: '400', style: 'italic' }).catch(e => ctx.platform.error({ stage: 'font', name: 'dm-serif-display italic', message: String(e && e.message || e) }));
  // The account's accepted best, when there is one, outranks this device's memory of it.
  ctx.memory.record('score').rank({ scope: 'global', period: 'all_time' }).then(r => { const v = r && r.viewerRank && Number(r.viewerRank.value); if (!gone && v > best) { best = v; run.previousBest = Math.max(run.previousBest || 0, v); hud(); } }).catch(() => {});
  if (window.__STC_DEV) window.__stc = { get R() { return R; }, get run() { return run; }, get mode() { return mode; }, get L() { return L; }, jump(n) { run.round = n; next = null; painting = null; openRound(n); }, solve() { R.plans.forEach((p, i) => { p.route = R.solution[i].route; p.delay = R.solution[i].delay; }); recheck(); }, recheck, dispatch, hud, update, render };
}

window.plethoraBit = {
  meta: { title: 'Sleigh Traffic Control', runtime: 'plethora-bit@2', tags: ['strategy', 'puzzle', 'christmas', 'arcade'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },
  async init(ctx) {
    try { await startGame(ctx); } catch (e) { ctx.platform.error({ stage: 'start', message: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 600) }); throw e; }
  }
};

})();
