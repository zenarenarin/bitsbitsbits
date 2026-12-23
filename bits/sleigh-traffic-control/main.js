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

// ---- 08_sprites.js ----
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
  for (const k of ['near', 'far']) { SPR.deer[k] = sprite(D.w * R, D.h * R, SPR.frames, (g, f) => { g.save(); g.scale(R, R); g.translate(D.x, D.y); drawDeer(g, TAU * f / SPR.frames, COATS[k]); g.restore(); }); yield; }
  SPR.D = D; const S = SPR.S = { w: 46, h: 40, x: 23, y: 26 };
  for (const t in TYPES) for (const m of MARKS) { SPR.sleigh[t + m.id] = sprite(S.w * R, S.h * R, 1, g => { g.save(); g.scale(R, R); g.translate(S.x, S.y); drawSleigh(g, t, m); g.restore(); })[0]; if (m.id === 'bell') yield; }
}

// One team in the sky. head and tail are {x, y, a}; flip eases between facing right (1) and left (-1).
function drawTeam(g, o) {
  const T = o.type, D = SPR.D, S = SPR.S, big = T.id === 'heavy' ? 1.12 : T.id === 'nimble' ? 0.86 : 1, f = o.flip, bob = Math.sin(o.time * 2.4 + o.seed) * (o.moving ? 0.7 : 1.2);
  g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
  // Teams lean into a climb or a dive a little less steeply than the line itself, so they stay upright and easy to read.
  const lean = a => a - 0.26 * Math.sin(2 * a), place = (n, dy, roll) => { g.save(); g.translate(n.x, n.y + dy); g.rotate(lean(n.a) + (roll || 0)); g.scale(1, f); };
  // Lantern light first, so everything stands against it.
  if (!o.ghost) { place(o.tail, bob); const l = LANTERN[T.id], fl = 0.85 + 0.15 * vnoise(o.time * 7, o.seed * 9); const A = g.globalAlpha; g.globalCompositeOperation = 'lighter'; glow(g, l[0], l[1], 17 * big, 0.62 * fl * A, '#f7b565'); g.restore(); g.globalAlpha = o.alpha == null ? 1 : o.alpha; }
  // Reins.
  const hx = o.head.x - Math.cos(o.head.a) * 0.5, hy = o.head.y - Math.sin(o.head.a) * 0.5 + bob * 0.4, k = Math.cos(lean(o.tail.a)), q = Math.sin(lean(o.tail.a));
  g.strokeStyle = '#b8423a'; g.lineWidth = 0.8; for (const [u, v] of [[8, -4]]) { const x = o.tail.x + k * u - q * v * f, y = o.tail.y + q * u + k * v * f + bob; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + hx) / 2, (y + hy) / 2 + 1.6, hx, hy); g.stroke(); }
  const fr = off => ((Math.floor(o.gait * SPR.frames + off) % SPR.frames) + SPR.frames) % SPR.frames;
  const deer = (sh, off, dx, dy, sc) => { place(o.head, bob * 0.6); g.scale(sc, sc); g.drawImage(SPR.deer[sh][fr(off)], dx - D.x, dy - D.y, D.w, D.h); g.restore(); };
  if (T.id !== 'nimble') deer('far', 4, 4.4, -3, 0.98 * big); deer('near', 0, 1.4, 0, 1.08 * big);
  if (T.id === 'heavy') { deer('near', 6, -7.4, 3.2, 1 * big); }
  place(o.tail, bob, (o.tilt || 0) * 0.4); const w = 1.24; g.translate(-3, -0.6); g.scale(w, w); g.drawImage(SPR.sleigh[T.id + o.mark.id], -S.x, -S.y, S.w, S.h); g.restore();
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
// The interface. One grid, two faces: a condensed one for words, a serif for figures. The controls stand on the painted snowbank.
const FACE = "'STC Label','Barlow Condensed','Arial Narrow',sans-serif", SERIF = "'STC Serif',Fraunces,Georgia,serif";
const CSS = `
.stc{--ivory:#f4ead6;--mist:#a9b6d4;--gold:#e8bb6c;--amber:#f0a856;--red:#ee7a5c;--slate:#40568f;--deep:#1b2750;--rest:#2f4275;--ink:#2a2146;position:absolute;inset:0;pointer-events:none;color:var(--ivory);font:400 13px/14px ${FACE};letter-spacing:.08em;text-transform:uppercase;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden}
.stc *{box-sizing:border-box}.stc button{font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit;background:none;border:0;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer}
.stc button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}.stc [hidden]{display:none!important}
.stc .num{font-family:${SERIF};letter-spacing:0}.stc .num em{font:400 .72em ${FACE};margin-right:.08em}.stc .num i{display:inline-block;width:.56em;text-align:center;font-style:normal}
.stc svg{display:block;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.stc .top{position:absolute;display:grid;grid-template:14px 38px 14px/1fr auto 1fr;row-gap:2px;color:var(--mist)}
.stc .top>*{white-space:nowrap}.stc .title{color:var(--ivory)}.stc .score{grid-area:2/1;font-size:36px;line-height:38px;color:var(--ivory);margin-left:-.04em}.stc .best{grid-area:3/1}.stc .best .num{font-size:14px;line-height:14px;color:var(--ivory)}
.stc .round{grid-area:1/3;text-align:right;padding-right:30px}.stc .mult{grid-area:2/3;text-align:right;font-size:28px;line-height:42px;transition:color .3s}.stc .mult.on{color:var(--gold)}
.stc .tries{grid-area:3/3;display:flex;justify-content:flex-end;align-items:flex-end;gap:5px}.stc .candle{width:4px;height:9px;border-radius:1px;background:var(--ivory);position:relative;margin-bottom:2px}.stc .candle:first-of-type{margin-left:2px}.stc .candle::before{content:'';position:absolute;left:0;top:-5px;width:4px;height:5px;border-radius:60% 60% 45% 45%;background:var(--gold)}.stc .candle.out{background:#5a6b98}.stc .candle.out::before{display:none}
.stc .clock{grid-area:2/2/4/3;text-align:center;display:grid;grid-template-rows:38px 14px;row-gap:2px}.stc .clock .num{font-size:28px;line-height:42px;color:var(--ivory)}.stc .clock.low .num{color:var(--amber)}
.stc .icon{width:44px;height:44px;display:grid;place-items:center}.stc .icon svg,.stc .tool svg{width:20px;height:20px}
.stc .mute{position:absolute;color:var(--mist)}
.stc .hint{position:absolute;text-align:center;font:italic 400 20px/25px ${SERIF};letter-spacing:0;text-transform:none;text-shadow:0 1px 6px rgba(24,32,70,.7);opacity:0;transition:opacity .5s;text-wrap:balance}.stc .hint.on{opacity:1}
.stc .panel{position:absolute;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;transition:opacity .25s}.stc .panel.off{opacity:0;visibility:hidden}
.stc .sel{display:flex;align-items:center;height:44px;gap:6px}
.stc .who{display:flex;align-items:center;gap:8px;flex:1 1 0;min-width:0;white-space:nowrap}.stc .sign{width:20px;height:20px;flex:none}.stc .who b{display:block;font-weight:400;font-size:17px;line-height:18px}.stc .who span{display:block;font-size:13px;line-height:15px;letter-spacing:.04em;color:var(--mist)}.stc .who span.bad{color:var(--red)}.stc .who span.late{color:var(--amber)}
.stc .delays{display:flex;position:relative}.stc .delays::before{content:'';position:absolute;inset:5px 0;border-radius:8px;background:var(--deep)}
.stc .delays button{position:relative;width:35px;height:44px;font-size:15px;letter-spacing:.03em;color:var(--mist)}.stc .delays button::before{content:'';position:absolute;inset:7px 2px;border-radius:6px;transition:background .12s}.stc .delays button span{position:relative}
.stc .delays button[aria-pressed=true]{color:var(--ink)}.stc .delays button[aria-pressed=true]::before{background:var(--ivory)}
.stc .clear{width:36px;color:var(--mist);margin-right:-9px}
.stc .act{display:flex;gap:8px;height:48px}
.stc .tool,.stc .plate{height:48px;border-radius:10px;background:var(--slate);transition:background .12s,transform .08s}
.stc .tool{width:48px;display:grid;place-items:center}
.stc .plate{flex:1;display:flex;align-items:center;justify-content:center;gap:12px;text-align:center}
.stc .plate b{display:block;font-weight:400;font-size:21px;line-height:21px;letter-spacing:.09em}.stc .plate span{display:block;font-size:13px;line-height:14px;letter-spacing:.05em;color:var(--mist)}
.stc .plate span::before{content:none}.stc .plate span[data-s]::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#6f9a78}.stc .plate span[data-s=caution]::before{background:#d9822b}.stc .plate span[data-s=danger]::before{background:#c2432f}
.stc .plate.main{background:var(--gold);color:var(--ink);box-shadow:inset 0 -3px 0 #c99750}.stc .plate.main span{color:#5a4350}
.stc .plate:disabled,.stc .plate.main:disabled{background:var(--rest);box-shadow:none;color:#cdd6ea;cursor:default}.stc .plate:disabled span{color:#a3b1d3}.stc .tool:disabled{background:var(--rest);color:#7285b4;cursor:default}
@media (hover:hover){.stc .tool:not(:disabled):hover,.stc .plate:not(.main):not(:disabled):hover{background:#4a629f}.stc .plate.main:not(:disabled):hover{background:#f0c67c}}
.stc .tool:not(:disabled):active,.stc .plate:not(:disabled):active{transform:translateY(2px);background:#34487d}.stc .plate.main:not(:disabled):active{background:#d3a357;box-shadow:none}
.stc .star svg{width:24px;height:24px;fill:var(--gold);stroke:none}.stc .star div{text-align:left}.stc .star:disabled svg{fill:#5a6b98}.stc .star.armed{background:var(--gold);color:var(--ink)}.stc .star.armed span{color:#5a4350}.stc .star.armed svg{fill:var(--ink)}
.stc .say{position:absolute;pointer-events:none;opacity:0;transition:opacity .2s;display:flex;flex-direction:column;justify-content:center;font-size:16px;line-height:20px;letter-spacing:.05em}.stc .say.on{opacity:1}.stc .say b{font-weight:400;font-size:27px;line-height:28px;letter-spacing:.07em;color:var(--gold);margin-bottom:4px}.stc .say.bad b{color:var(--red)}.stc .say span+span{color:var(--mist)}
.stc .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;opacity:0;transition:opacity .5s;background:linear-gradient(180deg,rgba(24,34,72,.72),rgba(28,40,80,.9) 30%,rgba(28,40,80,.9) 72%,rgba(28,40,80,.6))}.stc .end.on{opacity:1}
.stc .sheet{width:100%;max-width:348px;padding:0 24px;display:flex;flex-direction:column}
.stc .sheet h2{font:inherit;font-size:16px;line-height:18px;color:var(--gold);margin:0}.stc .sheet .big{font-size:68px;line-height:74px;margin-left:-.05em}.stc .sheet .was{font-size:15px;line-height:18px;color:var(--mist)}.stc .sheet .was.new{color:var(--gold)}
.stc dl{margin:20px 0 0;display:grid;grid-template-columns:1fr auto}.stc dt,.stc dd{margin:0;padding:7px 0;border-top:1px solid rgba(169,182,212,.2);font-size:15px;line-height:18px}.stc dt{color:var(--mist)}.stc dd{font-size:18px;text-align:right}
.stc .board{margin:14px 0 20px;min-height:60px;font-size:15px;line-height:20px;letter-spacing:.05em;color:var(--mist)}.stc .board div{display:flex;justify-content:space-between}.stc .board .me{color:var(--gold)}
.stc .sheet .plate{flex:none;width:100%}
.stc.small .sheet .big{font-size:52px;line-height:56px}.stc.small dl{margin-top:10px}.stc.small dt,.stc.small dd{padding:4px 0}.stc.small .board{margin:8px 0 12px}
@media (max-width:380px){.stc .delays button{width:32px}.stc .who{gap:6px}.stc .sign{width:17px}.stc .who b{font-size:15px}.stc .who span{font-size:12px;letter-spacing:.02em}.stc .say{font-size:15px}}
`;
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-3"/></svg>', clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.500a8 8 0 010 11"/></svg>', mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 10l5 5M21 10l-5 5"/></svg>',
  star: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1l4 15 15 4-15 4-4 15-4-15-15-4 15-4z"/></svg>'
};

function makeUI(ctx, on) {
  const root = ctx.createRoot({ layer: 'overlay', input: 'passthrough' }); root.classList.add('stc');
  root.innerHTML = `<style>${CSS}</style>
<div class="top"><div class="title">Sleigh Traffic Control</div><div class="score num"></div><div class="best">Best <span class="num"></span></div>
<div class="clock" hidden><div class="num"></div><small></small></div><div class="round"></div><div class="mult num"></div><div class="tries"></div></div>
<button class="icon mute" aria-label="Sound"></button>
<div class="hint" aria-live="polite"></div>
<div class="panel plan"><div class="sel"><div class="who"><i class="sign"></i><div><b></b><span></span></div></div><div class="delays" role="group" aria-label="Departure delay"></div><button class="icon clear" aria-label="Clear this route">${ICON.clear}</button></div>
<div class="act"><button class="tool preview" aria-label="Preview flight">${ICON.play}</button><button class="plate main go"><div><b></b><span></span></div></button><button class="tool undo" aria-label="Undo">${ICON.undo}</button></div></div>
<div class="panel fly off"><div class="act"><button class="plate star">${ICON.star}<div><b>North Star Hold</b><span></span></div></button></div></div>
<div class="say" aria-live="polite"><b></b><span></span><span></span></div>
<div class="end" hidden><div class="sheet"><h2>The last sleigh is in</h2><div class="big num"></div><div class="was"></div><dl></dl><div class="board"></div><button class="plate main again"><b>Play again</b></button></div></div>`;
  const $ = q => root.querySelector(q), E = { top: $('.top'), score: $('.score'), best: $('.best .num'), round: $('.round'), mult: $('.mult'), tries: $('.tries'), mute: $('.mute'), clock: $('.clock'), clockN: $('.clock .num'), clockL: $('.clock small'), hint: $('.hint'), say: $('.say'), plan: $('.plan'), fly: $('.fly'), who: $('.who b'), info: $('.who span'), delays: $('.delays'), clear: $('.clear'), preview: $('.preview'), go: $('.go'), goB: $('.go b'), goS: $('.go span'), undo: $('.undo'), star: $('.star'), starS: $('.star span'), end: $('.end'), endH: $('.sheet h2'), big: $('.big'), was: $('.was'), dl: $('dl'), board: $('.board'), again: $('.again') };
  for (let d = 0; d <= MAX_DELAY; d++) { const b = document.createElement('button'), t = b.appendChild(document.createElement('span')); t.textContent = d ? '+' + d : 'Now'; b.setAttribute('aria-label', d ? `Depart ${d} seconds later` : 'Depart immediately'); E.delays.appendChild(b); ctx.listen(b, 'click', () => on.delay(d)); }
  for (const [k, f] of [['mute', 'mute'], ['clear', 'clear'], ['preview', 'preview'], ['go', 'dispatch'], ['undo', 'undo'], ['star', 'arm'], ['again', 'again']]) ctx.listen(E[k], 'click', () => on[f]());
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  // Figures sit in cells of one width, so a running score or clock never shifts.
  const num = (el, t) => { t = String(t); if (el._t === t) return; el._t = t; el.innerHTML = t.replace('×', '<em>x</em>').replace(/\d/g, d => `<i>${d}</i>`); el.setAttribute('aria-label', t); };
  return {
    E, root, set, num,
    layout(L) {
      root.classList.toggle('small', L.small); const px = (el, o) => { for (const k in o) el.style[k] = o[k] + 'px'; };
      px(E.top, { left: L.x, top: L.top, width: L.w }); px(E.mute, { left: L.x + L.w - 32, top: L.top - 15 }); px(E.hint, { left: L.x + 20, width: L.w - 40, top: L.hintY });
      for (const p of [E.plan, E.fly, E.say]) px(p, { left: L.x, width: L.w, bottom: L.bottom, height: 98 }); E.end.style.padding = `${L.safe.top + 8}px 0 ${L.safe.bottom + 4}px`;
    },
    hint(t) { if (t) E.hint.textContent = t; E.hint.classList.toggle('on', !!t); },
    hintAt(y) { E.hint.style.top = y + 'px'; },
    say(b, one, two, bad) { E.say.classList.toggle('on', !!b); if (!b) return; E.say.classList.toggle('bad', !!bad); const c = E.say.children; c[0].textContent = b; c[1].textContent = one; c[2].textContent = two || ''; },
    sound(m) { E.mute.innerHTML = m ? ICON.mute : ICON.sound; E.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); },
    tries(n) { if (E.tries._n === n) return; E.tries._n = n; E.tries.innerHTML = 'Tries' + [0, 1, 2].map(i => `<i class="candle ${i < n ? '' : 'out'}"></i>`).join(''); E.tries.setAttribute('aria-label', n + ' tries left'); },
    end(show) { if (show) { E.end.hidden = false; void E.end.offsetWidth; E.end.classList.add('on'); } else { E.end.classList.remove('on'); E.end.hidden = true; } }
  };
}

// ---- 11_game.js ----
// The game: rounds, input, flight, drawing. One plane of coordinates for everything the player touches.
const WARN = { safe: '#f0e2c0', caution: '#f0a856', danger: '#ee7a5c' }, SHADE = '#1c2850';
const CANDLES = 3;

async function startGame(ctx) {
  const canvas = ctx.createCanvas2D({ coordinateSpace: 'css', maxDpr: 2, alpha: false, layer: 'content' });
  const g = canvas.getContext('2d'), dpr = Math.min(2, ctx.nativeDpr || ctx.dpr || 1), audio = makeAudio(ctx), scoreTrack = ctx.game.score();
  let gone = false, attempt = 0; ctx.onDestroy(() => { gone = true; audio.destroy(); });
  const store = { get(k) { try { return ctx.capabilities.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } }, set(k, v) { try { if (ctx.capabilities.storage) ctx.storage.set(k, v); } catch (e) { /* convenience only */ } } };
  const buzz = k => { if (ctx.capabilities.haptics) ctx.platform.haptic(k); };

  // ---- State. `run` lasts one night, `R` one round; both are rebuilt whole, never patched.
  let best = Number(store.get('best')) || 0, run = null, R = null, next = null, mode = 'plan', time = 0, L = {}, scene = null, fading = null, painting = null, freshStart = true, sized = '', healing = 0;
  const newRun = () => ({ rng: makeRng((Math.random() * 4294967296) >>> 0), score: 0, streak: 0, candles: CANDLES, round: 1, delivered: 0, onTime: 0, collisions: 0, near: 0, cleared: 0, bestMult: 1 });
  const mult = () => multiplier(run.streak);

  // ---- Layout
  function layout() {
    const W = ctx.width, Hh = ctx.height, a = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 }, small = Hh - a.top - a.bottom < 600;
    const w = Math.min(W - a.left - a.right - 32, 440), x = a.left + (W - a.left - a.right - w) / 2, top = a.top + (a.top < 20 ? 14 : 8), lines = small ? 48 : 56, bottom = a.bottom + 6, lineY = Hh - bottom - 98 - 4 - lines;
    const skyTop = top + (small ? 62 : 74), skyBottom = lineY - 12, k = clamp(Math.min(W / 400, (skyBottom - skyTop + 14) / 488), 0.4, 1.7);
    const spare = skyBottom + 14 - skyTop - 488 * k, oy = skyTop + Math.max(0, spare), ox = (W - 400 * k) / 2;
    L = { W, H: Hh, small, x, w, top, safe: a, k, ox, oy, hintY: skyTop + 6, bottom, line: { x, w, y: lineY, h: lines } };
    ui.layout(L);
  }
  // Painted streets rest on a few hidden surfaces, passed from round to round: one shown, one fading, one being painted.
  const surfaces = [], hidden = () => { const c = ctx.createCanvas({ layer: 'background', input: 'passthrough' }); c.style.visibility = 'hidden'; return c; }, scratch = hidden();
  function* paintTown(round) {
    const used = [scene, fading, R && R.scene, next && next.round && next.round.scene, painting && painting.out].map(o => o && o.canvas); let c = surfaces.find(q => !used.includes(q)); if (!c) surfaces.push(c = hidden());
    const out = { canvas: c, scratch }; if (painting && painting.round === round) painting.out = out; return yield* paintScene(round.town, viewOf(), paintScale(), out);
  }
  // A resize may wipe a surface; a painted one is never clear in its corner.
  const intact = s => !s || s.canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3] > 0;
  function heal() { if (!R || !scene) return; if (next && next.round && !intact(next.round.scene)) { next.round.scene = null; next.painted = false; } if (!intact(scene)) repaint(); }
  function repaint() { painting = null; fading = null; if (next && next.round) { next.round.scene = null; next.painted = false; } R.scene = scene = null; scene = R.scene = finish(paintTown(R)); }
  const toPlane = (x, y) => ({ x: (x - L.ox) / L.k, y: (y - L.oy) / L.k });
  const viewOf = () => ({ x0: -L.ox / L.k, x1: (L.W - L.ox) / L.k, y0: -L.oy / L.k, y1: (L.H - L.oy) / L.k, bank: (L.line.y - L.oy) / L.k - 19, head: [(L.x - 8 - L.ox) / L.k, (L.top - 10 - L.oy) / L.k, (L.x + L.w + 8 - L.ox) / L.k, (L.top + 72 - L.oy) / L.k] });
  const paintScale = () => { const s = L.k * dpr, px = L.W * L.H * dpr * dpr; return px > 3.2e6 ? s * Math.sqrt(3.2e6 / px) : s; };

  // ---- Work done in slices between frames: painting the town, planning the round after this one
  function pump(ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (painting) { const r = painting.gen.next(); if (r.done) { const p = painting; painting = null; if (p.round === R) { fading = scene ? { canvas: scene.canvas, t: 0 } : null; scene = r.value; } else p.round.scene = r.value; } continue; }
      if (next && !next.round) { const r = next.gen.next(); if (r.done) next.round = r.value; continue; }
      if (next && next.round && !next.round.scene && !next.painted) { next.painted = true; painting = { gen: paintTown(next.round), round: next.round }; continue; }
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
  // The hint goes in the highest clear band of sky, or failing that the clearest.
  function placeHint() {
    const h = ((R.hint || '').length > 36 ? 52 : 28) / L.k, roof = Math.min(330, ...R.town.towers.map(t => t.apex[1])); let y = 14, most = -1e9;
    for (let q = 12; q + h < roof - 6 || q === 12; q += 4) { const c = Math.min(99, ...R.sleighs.filter(s => Math.abs(s.start.x - 200) < 110 / L.k + 28).map(s => Math.max(s.start.y - 38 - q - h, q - s.start.y - 24))); if (c > most) { most = c; y = q; } if (c >= 2) break; }
    ui.hintAt(L.oy + y * L.k);
  }
  function openRound(n) {
    const old = scene; R = takeRound(n);
    R.plans = R.sleighs.map(s => ({ type: s.type, start: s.start, rest: s.rest, route: null, delay: 0 }));
    R.vis = R.sleighs.map((s, i) => ({ flip: s.rest ? -1 : 1, a: s.rest, gait: i * 0.31, tilt: 0, seed: i + 1, alpha: 1, head: { x: s.start.x, y: s.start.y, a: s.rest }, tail: { x: s.start.x - Math.cos(s.rest) * s.type.gap, y: s.start.y, a: s.rest }, trail: [], leave: 0, glow: 0, spin: 0 }));
    Object.assign(R, { active: 0, history: [], drag: null, check: null, cross: [], tries: 0, clockLeft: R.clock, base: run.score, flight: null, preview: null, scrub: false, dirty: true, lastTick: 0 });
    if (!R.scene) R.scene = finish(paintTown(R));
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
    ui.set(E.who, s.type.id === 'standard' ? s.mark.name : `${s.mark.name} · ${s.type.name}`);
    let info = `DUE ${s.due.toFixed(1)} s`, cls = '';
    if (p.route && p.route.problem) { info = { tight: 'TURN TOO TIGHT', building: 'TOO NEAR A ROOF', unfinished: 'LINE UNFINISHED' }[p.route.problem]; cls = 'bad'; }
    else if (arr != null) { const late = arr > s.due; info = `LANDS ${arr.toFixed(1)} · DUE ${s.due.toFixed(1)}`; if (late) cls = 'late'; }
    ui.set(E.info, info); E.info.className = cls;
    Array.from(E.delays.children).forEach((b, d) => b.setAttribute('aria-pressed', String(p.delay === d)));
    E.clear.style.visibility = p.route ? 'visible' : 'hidden'; E.undo.disabled = !R.history.length;
    const left = R.plans.filter(q => !ready(q)).length, dang = R.check ? R.check.conflicts.filter(c => c.level === 'danger').length : 0, caut = R.check ? R.check.conflicts.length - dang : 0, lates = R.check ? R.check.arrivals.filter((a, i) => a != null && a > R.sleighs[i].due).length : 0;
    E.go.disabled = left > 0; E.preview.disabled = left === R.plans.length;
    ui.set(E.goB, left ? (left === 1 ? '1 ROUTE TO DRAW' : left + ' ROUTES TO DRAW') : 'DISPATCH ALL');
    if (left === R.plans.length) delete E.goS.dataset.s; else E.goS.dataset.s = dang ? 'danger' : caut ? 'caution' : 'safe'; ui.set(E.goS, dang ? (dang === 1 ? '1 COLLISION AHEAD' : dang + ' COLLISIONS AHEAD') : caut ? 'CLOSE PASSING' : left ? (left === R.plans.length ? 'DRAG FROM A SLEIGH' : 'TRAFFIC CLEAR SO FAR') : lates ? lates + ' WILL BE LATE' : 'TRAFFIC CLEAR');
    E.preview.innerHTML = R.preview && !R.scrub ? ICON.stop : ICON.play;
  }
  function hud() {
    const E = ui.E, m = mult(), us = v => v.toLocaleString('en-US'); ui.num(E.score, us(run.score)); ui.num(E.best, us(Math.max(best, run.score))); ui.set(E.round, 'Round ' + run.round); ui.num(E.mult, '×' + m); E.mult.classList.toggle('on', m > 1); ui.tries(run.candles);
    E.plan.classList.toggle('off', mode !== 'plan'); E.fly.classList.toggle('off', mode !== 'flight');
    const used = R.flight && R.flight.holdUsed; E.star.disabled = !!used; E.star.classList.toggle('armed', !!R.armed); ui.set(E.starS, used ? 'Used this round' : R.armed ? 'Now tap a sleigh' : 'Stops one sleigh, once');
    // The middle of the top line counts down while planning, and counts presents in while flying.
    E.clock.hidden = mode === 'plan' && !R.clock; ui.set(E.clockL, mode === 'plan' ? 'To dispatch' : 'Delivered');
    if (mode !== 'plan') { E.clock.classList.remove('low'); ui.num(E.clockN, `${R.flight ? R.flight.bodies.filter(b => b.state === 'done').length : 0}/${R.sleighs.length}`); }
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
  const lineX0 = () => L.line.x + 24, lineW = () => L.line.w - 28, lineX = t => lineX0() + lineW() * t / R.span;
  function scrubTo(x) { if (mode !== 'plan' || !R.plans.some(ready)) return; R.preview = { t: clamp((x - lineX0()) / lineW(), 0, 1) * R.span }; panel(); }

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
      for (const i of who) { const v = R.vis[i]; v.spin = (i % 2 ? 1 : -1) * 0.7; v.vx = Math.cos(v.head.a) * 26; v.vy = -30; }
      for (let k = 0; k < 30; k++) { const a = Math.random() * TAU, q = 16 + Math.random() * 62; spark(e.x, e.y, Math.cos(a) * q, Math.sin(a) * q, k % 3 ? [226, 234, 250] : [246, 196, 110], 0.7 + Math.random() * 0.7, 1 + Math.random()); }
      fx.push({ k: 'ring', x: e.x, y: e.y, t: 0 });
      fail('COLLISION', e.type === 'collide' ? `${R.sleighs[e.a].mark.name} and ${R.sleighs[e.b].mark.name} met at ${R.flight.t.toFixed(1)} seconds` : 'A sleigh struck a rooftop', { x: e.x, y: e.y });
    }
  }
  function fail(head, text, at) {
    if (mode !== 'flight') return; mode = 'fail'; R.pause = 0; R.skip = false; run.streak = 0; run.candles--; R.armed = 0; audio.wind(0);
    R.hit = at || null; ui.say(head, text + '.', run.candles > 0 ? `Routes preserved. ${run.candles === 1 ? '1 try' : run.candles + ' tries'} left.` : 'No tries left.', true); hud(); ctx.platform.milestone('round_failed', { round: run.round });
  }
  function roundOver() {
    const lost = R.flight.bodies.filter(b => b.state !== 'done').length;
    if (lost) { fail('UNDELIVERED', lost === 1 ? 'One sleigh never left' : lost + ' sleighs never left'); audio.play('crash'); return; }
    run.bestMult = Math.max(run.bestMult, mult()); const bonus = Math.round(POINTS.perfect * mult()); run.score += bonus; scoreTrack.set(run.score); run.cleared++; const was = mult(); run.streak++; const m = mult();
    mode = 'clear'; R.pause = 0; R.skip = false; audio.play('clear'); audio.wind(0); audio.mood('plan'); { const n = R.sleighs.length, ok = R.flight.bodies.filter((b, i) => R.flight.arrivals ? R.flight.arrivals[i] <= R.sleighs[i].due : b.arrived <= R.sleighs[i].due).length; ui.say(`Round ${run.round} complete`, `${n} delivered, ${ok === n ? (n === 1 ? 'on time' : 'all on time') : ok + ' on time'}.`, `Bonus +${bonus}.${m > was ? ` Streak ×${m}.` : ''}`); } hud(); if (run.score > best) { best = run.score; store.set('best', best); }
    ctx.platform.milestone('round_clear', { round: run.round, score: run.score });
    // A cleared round is safe, so a new best is sent now in case the player leaves before the night ends.
    if (run.score > run.previousBest) submitScore().catch(e => ctx.platform.error({ stage: 'checkpoint', message: String(e && e.message || e) }));
  }
  const submitScore = () => scoreTrack.submit('score', { label: run.score.toLocaleString('en-US') + ' pts' });
  function endRun() {
    mode = 'end'; ui.say(null); hud(); const owner = attempt, prev = run.previousBest, isBest = run.score > prev; if (run.score > best) best = run.score; store.set('best', best);
    const E = ui.E; ui.num(E.big, run.score.toLocaleString('en-US')); ui.set(E.was, isBest ? 'YOUR BEST NIGHT YET' : 'BEST ' + best.toLocaleString('en-US')); E.was.classList.toggle('new', isBest);
    E.dl.innerHTML = [['Presents delivered', run.delivered], ['On time', run.onTime], ['Rounds cleared', run.cleared], ['Collisions', run.collisions], ['Best streak', '×' + run.bestMult]].map(r => `<dt>${r[0]}</dt><dd class="num">${String(r[1]).replace('×', '<em>x</em>')}</dd>`).join('');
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
  const flakes = []; { const r = makeRng(3); for (let i = 0; i < 84; i++) { const d = i < 48 ? 0 : i < 77 ? 1 : 2; flakes.push({ d, x: r(), y: r(), v: [11, 24, 52][d] * r.range(0.8, 1.2), s: [0.5, 0.95, 1.5][d] * r.range(0.75, 1.25), w: r() * TAU }); } }

  // ---- Step
  function update(ms) {
    const dt = Math.min(0.08, ms / 1000); time += dt; pump(mode === 'flight' ? 3 : 5); if (!R) return;
    if (healing && --healing % 5 === 0) heal();
    if (R.drag && R.drag.dirty) { drawRoute(); panel(); }
    if (fading) { fading.t += dt / 0.7; if (fading.t >= 1) fading = null; }
    if (mode === 'plan') {
      if (R.clock && !(run.round === 3 && !R.plans.some(p => p.route))) {
        R.clockLeft -= dt; const s = Math.max(0, Math.ceil(R.clockLeft)); ui.num(ui.E.clockN, s); ui.E.clock.classList.toggle('low', s <= 10); if (s <= 10 && s !== R.lastTick) { R.lastTick = s; audio.play('tick'); }
        if (R.clockLeft <= 0) { if (R.drag) endDrag(); dispatch(true); }
      } else if (R.clock) ui.num(ui.E.clockN, Math.ceil(R.clockLeft));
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
      if (flying) { v.trail.push(v.tail.x, v.tail.y); if (v.trail.length > 150) v.trail.splice(0, 2); if (b.v > 8 && Math.random() < dt * 14) spark(v.tail.x - Math.cos(v.tail.a) * 12, v.tail.y - Math.sin(v.tail.a) * 12 + 5, -Math.cos(v.tail.a) * 8 + (Math.random() - 0.5) * 12, 4 + Math.random() * 10, Math.random() < 0.4 ? s.mark.rgb : [255, 226, 170], 0.7 + Math.random() * 0.6, 0.5 + Math.random() * 0.5); } else if (v.trail.length) v.trail.splice(0, 4);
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
    // Fine dots over a soft shade, so a route reads as well across a lit wall as across the sky.
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; trace(r.pts, 0, n); g.strokeStyle = SHADE; g.lineWidth = active ? 4 : 3; g.globalAlpha = (active ? 0.42 : 0.3) * dim; g.stroke();
    g.setLineDash([0.01, active ? 5 : 6]); g.lineDashOffset = -time * (active ? 5 : 0); g.strokeStyle = col; g.lineWidth = active ? 2.3 : 1.6; g.globalAlpha = (active ? 1 : 0.75) * dim; g.stroke(); g.setLineDash([]);
    if (r.problem === 'unfinished' && !(R.drag && R.drag.i === i)) { const e = r.pts[n]; g.globalAlpha = 1; g.lineWidth = 1.2; g.beginPath(); g.arc(e.x, e.y, 5.5 + Math.sin(time * 3) * 0.8, 0, TAU); g.stroke(); }
    if (bad && r.spot) { g.globalAlpha = 1; g.lineWidth = 1.4; g.beginPath(); g.arc(r.spot.x, r.spot.y, 9, 0, TAU); g.stroke(); }
    g.restore();
  }
  // The sign over a chimney, and over the sleigh that is looking for it: the same small disc.
  function disc(x, y, r, mark, on) { g.fillStyle = SHADE; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); if (on) { g.strokeStyle = mark.color; g.lineWidth = 1.3; g.stroke(); } drawMark(g, mark, x, y, r * 0.62); }
  function drawDrop(i, active) {
    const s = R.sleighs[i], d = s.drop, v = R.vis[i], done = v.leave > 0, set = ready(R.plans[i]);
    if (done || v.glow > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, s.chimney.x, s.chimney.y - 2, 16 + 20 * v.glow, clamp(0.3 + v.glow * 0.5, 0, 0.9), '#ffb867'); g.restore(); }
    if (done) return;
    if (active && !set && mode === 'plan') { const q = (time * 0.7) % 1; g.strokeStyle = s.mark.color; g.lineWidth = 1.2; g.globalAlpha = 0.7 * (1 - q); g.beginPath(); g.arc(d.x, d.y, 10 + q * 8, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    disc(d.x, d.y, 9.5, s.mark, true);
  }
  function label(t, x, y, size, col, al) { g.font = `${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = al; g.lineJoin = 'round'; g.strokeStyle = SHADE; g.lineWidth = 3.2; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.globalAlpha = 1; }
  const cross = (x, y, q) => { g.beginPath(); g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); g.stroke(); };
  function drawWarnings() {
    const busy = c => R.check.conflicts.some(k => Math.abs(k.x - c.x) < 62 && Math.abs(k.y - c.y) < 26);
    const mineOf = c => c.a === R.active || c.b === R.active;
    for (const c of R.cross) { if (R.sleighs.some(s => hypot(s.drop.x - c.x, s.drop.y - c.y) < 17) || R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; const m = mineOf(c); g.globalAlpha = m ? 1 : 0.7; g.fillStyle = SHADE; g.strokeStyle = WARN.safe; g.lineWidth = 1; g.beginPath(); g.arc(c.x, c.y, 3, 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 1; if (m && !R.preview && !busy(c)) label(c.dt.toFixed(1) + ' s apart', c.x, c.y - 11, 13, WARN.safe, 1); }
    const said = []; for (const c of R.check.conflicts.slice().sort((a, b) => (b.level === 'danger') - (a.level === 'danger') || mineOf(b) - mineOf(a) || a.t - b.t)) {
      if (R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; const bad = c.level === 'danger', col = WARN[c.level], r = bad ? 9 : 7;
      g.save(); g.strokeStyle = col; g.lineCap = 'round'; g.fillStyle = SHADE; g.globalAlpha = 0.8; g.beginPath(); g.arc(c.x, c.y, r, 0, TAU); g.fill(); g.globalAlpha = 1; g.lineWidth = 1.5; if (!bad) g.setLineDash([3, 3.3]); g.stroke(); g.setLineDash([]);
      if (bad) { g.lineWidth = 1.9; cross(c.x, c.y, 3); const q = (time * 0.8) % 1; g.lineWidth = 1; g.globalAlpha = 0.6 * (1 - q); g.beginPath(); g.arc(c.x, c.y, r + q * 7, 0, TAU); g.stroke(); } else { g.fillStyle = col; g.beginPath(); g.arc(c.x, c.y, 1.7, 0, TAU); g.fill(); } g.restore();
      if (!R.preview && !said.some(q => Math.abs(q.x - c.x) < 74 && Math.abs(q.y - c.y) < 17) && said.push(c)) label((bad ? 'collide at ' : 'close at ') + c.t.toFixed(1) + ' s', c.x, c.y - r - 9, 14, bad ? '#ffb39c' : '#f8cb8d', 1);
    }
  }
  const ghost = { h: {}, t: {} };
  function drawGhosts() {
    const t = R.preview.t; R.plans.forEach((p, i) => { if (!ready(p)) return; const pr = profile(p.type, p.route.length), c = t - p.delay; if (c >= pr.T) return; const s = distanceAt(pr, c); routeAt(p.route, s, ghost.h); routeAt(p.route, s - p.type.gap, ghost.t); drawTeam(g, { type: p.type, mark: R.sleighs[i].mark, head: ghost.h, tail: ghost.t, flip: Math.cos(ghost.h.a) >= 0 ? 1 : -1, time, seed: i, gait: t * 1.7 + i * 0.3, moving: true, alpha: 0.95 }); });
  }
  // The flight schedule: one row to a sleigh, one scale of seconds. It lies straight on the snow.
  function drawTimeline() {
    if (mode === 'plan') drawMark(g, R.sleighs[R.active].mark, L.x + 10, L.H - L.bottom - 76, 9);
    const l = L.line, n = R.sleighs.length, axis = 13, rh = Math.min(13, (l.h - axis) / n), y0 = l.y + (l.h - axis - rh * n) + rh / 2, foot = l.y + l.h - axis + 1, base = span(), X = lineX; R.span = R.span ? R.span + (base - R.span) * 0.2 : base;
    const t = R.flight && mode !== 'plan' ? R.flight.t : R.preview ? R.preview.t : null, now = t == null ? null : X(Math.min(t, R.span)), step = R.span > 13 ? 5 : 2;
    g.save(); g.lineCap = 'butt'; g.font = `13px ${FACE}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineWidth = 1;
    for (let k = 0; k <= R.span; k += step) { const x = X(k); g.strokeStyle = 'rgba(169,182,212,.16)'; g.beginPath(); g.moveTo(x, y0 - rh / 2); g.lineTo(x, foot); g.stroke(); if (now == null || Math.abs(now - x) > 30) { g.fillStyle = '#a9b6d4'; g.fillText(k + (k ? '' : ' s'), x, foot + 8); } }
    R.sleighs.forEach((s, i) => {
      const y = y0 + i * rh, p = R.plans[i], arr = R.check && R.check.arrivals[i], on = i === R.active && mode === 'plan'; drawMark(g, s.mark, l.x + 6, y, Math.min(5, rh * 0.46));
      g.strokeStyle = 'rgba(169,182,212,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(s.due), y); g.stroke();
      if (ready(p) && arr != null) { g.strokeStyle = s.mark.color; g.lineWidth = on ? 4 : 3; g.globalAlpha = on || mode !== 'plan' ? 1 : 0.72; g.beginPath(); g.moveTo(X(p.delay), y); g.lineTo(X(Math.min(arr, s.due)), y); g.stroke(); if (arr > s.due) { g.strokeStyle = WARN.caution; g.beginPath(); g.moveTo(X(s.due) + 2.5, y); g.lineTo(X(arr), y); g.stroke(); } g.globalAlpha = 1; }
      g.strokeStyle = '#f4ead6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(s.due), y - rh * 0.38); g.lineTo(X(s.due), y + rh * 0.38); g.stroke();
    });
    if (mode === 'plan') for (const c of R.check.conflicts) { const x = X(c.t), a = y0 + c.a * rh, b = y0 + c.b * rh; g.strokeStyle = g.fillStyle = WARN[c.level]; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); for (const y of [a, b]) { g.beginPath(); g.arc(x, y, 2.8, 0, TAU); g.fill(); } }
    if (now != null) { g.strokeStyle = '#f4ead6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(now, y0 - rh / 2 - 1); g.lineTo(now, foot + 1); g.stroke(); g.fillStyle = '#f4ead6'; g.fillText(t.toFixed(1) + ' s', clamp(now, l.x + 14, l.x + l.w - 14), foot + 8); }
    g.restore();
  }
  function drawCue() {                                       // first round only: a light runs the line to draw
    if (run.round !== 1 || R.drag || R.plans[0].route || mode !== 'plan') return; const way = R.solution[0].route, t = (time * 0.42) % 1.35, d = clamp(t, 0, 1) * way.length, q = routeAt(way, d, {});
    g.save(); g.globalAlpha = t > 1 ? 1 - (t - 1) / 0.35 : 0.9; g.strokeStyle = '#fff0c8'; g.lineCap = 'round'; g.setLineDash([0.01, 6]); g.lineWidth = 1.8; g.beginPath(); for (let s = 0; s <= d; s += 5) { const c = routeAt(way, s, {}); s ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y); } g.stroke(); g.setLineDash([]); g.globalCompositeOperation = 'lighter'; glow(g, q.x, q.y, 14, 0.7, '#ffd58a'); g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(q.x, q.y, 2.8, 0, TAU); g.fill(); g.restore();
  }
  function snow(d) { g.fillStyle = ['rgba(176,194,228,.4)', 'rgba(222,230,246,.6)', 'rgba(244,240,238,.5)'][d]; g.beginPath(); for (const f of flakes) if (f.d === d) { const x = f.x * L.W, y = f.y * L.H; g.moveTo(x + f.s, y); g.arc(x, y, f.s, 0, TAU); } g.fill(); }
  function render() {
    if (!R || !scene) return; const { W, H: Hh, k, ox, oy } = L;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(scene.canvas, 0, 0, W, Hh); if (fading) { g.globalAlpha = 1 - smooth01(fading.t); g.drawImage(fading.canvas, 0, 0, W, Hh); g.globalAlpha = 1; }
    snow(0);
    g.save(); g.translate(ox, oy); g.scale(k, k);
    g.globalCompositeOperation = 'lighter'; scene.stars.forEach((q, i) => glow(g, q[0], q[1], 7, 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * (0.5 + (i % 4) * 0.2) + i * 2.1), 2), '#dfe6ff')); scene.lamps.forEach((l, i) => glow(g, l[0], l[1], l[2] * 0.8, 0.1 + 0.16 * vnoise(time * 3.2, i * 7), '#ffbe74')); g.globalCompositeOperation = 'source-over';
    for (const s of smoke) { const t = s.t / 4.4, sway = Math.sin(s.t * 1.1 + s.s) * 3; glow(g, s.x + s.t * 3.4 + sway * t, s.y - 4 - s.t * 8.5, 4 + s.t * 4.2, 0.22 * Math.min(1, s.t * 2) * (1 - t), '#b9c4de'); }
    const plan = mode === 'plan';
    const drops = () => { for (let i = 0; i < R.sleighs.length; i++) drawDrop(i, plan && i === R.active); };
    if (plan) { for (let i = 0; i < R.plans.length; i++) if (i !== R.active) drawRouteLine(i, false, 1); drawRouteLine(R.active, true, 1); drops(); drawCue(); }
    else if (R.flight) R.plans.forEach((p, i) => { const b = R.flight.bodies[i]; if (!p.route || b.state === 'done' || b.state === 'crashed') return; const n = p.route.pts.length - 1, at = clamp(Math.floor(b.s / p.route.length * n), 0, n - 1); g.save(); g.lineCap = 'round'; g.strokeStyle = R.sleighs[i].mark.color; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.setLineDash([0.01, 6]); trace(p.route.pts, at, n); g.stroke(); g.restore(); });
    if (!plan) drops();
    // Trails behind the teams.
    g.save(); g.lineCap = 'butt'; R.vis.forEach((v, i) => { const t = v.trail, n = t.length / 2; if (n < 4) return; const c = mixc(R.sleighs[i].mark.rgb, [255, 236, 196], 0.45); for (let j = 1; j < n; j++) { const a = j / n; g.strokeStyle = rgba(c, a * a * 0.85 * v.alpha); g.lineWidth = 0.6 + a * 1.5; g.beginPath(); g.moveTo(t[(j - 1) * 2], t[(j - 1) * 2 + 1] + 6); g.lineTo(t[j * 2], t[j * 2 + 1] + 6); g.stroke(); } }); g.restore();
    const show = plan && R.preview;
    R.vis.forEach((v, i) => { if (v.alpha <= 0.01) return; const s = R.sleighs[i], b = R.flight && R.flight.bodies[i];
      if (plan && i === R.active && !show) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, (v.head.x + v.tail.x) / 2, v.head.y, 40, 0.2, s.mark.color); g.restore(); }
      if (R.armed && b && b.state === 'flying') { g.strokeStyle = '#ffe2a0'; g.globalAlpha = 0.8; g.lineWidth = 1; g.beginPath(); g.arc((v.head.x + v.tail.x) / 2, (v.head.y + v.tail.y) / 2, 27 + Math.sin(time * 9) * 2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      drawTeam(g, { type: s.type, mark: s.mark, head: v.head, tail: v.tail, flip: Math.abs(v.flip) < 0.08 ? 0.08 : v.flip, time, seed: v.seed, gait: v.gait, moving: !!(b && b.state === 'flying'), alpha: v.alpha * (show ? 0.22 : 1), tilt: v.tilt });
      if (v.star > 0) { const mx = (v.head.x + v.tail.x) / 2, my = (v.head.y + v.tail.y) / 2; g.save(); g.globalCompositeOperation = 'lighter'; glow(g, mx, my, 44, v.star * 0.45, '#ffd98c'); g.restore(); g.strokeStyle = '#ffe9b4'; g.lineWidth = 1.4; g.globalAlpha = 0.9; g.beginPath(); g.arc(mx, my, 29, -Math.PI / 2, -Math.PI / 2 + TAU * v.star); g.stroke(); g.globalAlpha = 1; }
      if (!v.leave && !show && v.alpha > 0.5 && !(b && b.state === 'crashed')) { const up = v.tail.y - (s.type.id === 'heavy' ? 34 : 27); disc(up < 9 ? v.tail.x - (Math.cos(v.tail.a) < 0 ? -30 : 30) : v.tail.x, up < 9 ? Math.max(10, v.tail.y - 6) : up, 7.2, s.mark, plan && i === R.active); }
    });
    if (show) drawGhosts(); if (plan) drawWarnings();
    if (R.drag && R.drag.blocked > 0) { const p = pushOut(R.town, R.drag.at, 3) || R.drag.at; g.strokeStyle = WARN.danger; g.lineWidth = 1.4; g.globalAlpha = R.drag.blocked; g.beginPath(); g.arc(p.x, p.y, 10, 0, TAU); g.moveTo(p.x - 6.8, p.y + 6.8); g.lineTo(p.x + 6.8, p.y - 6.8); g.stroke(); g.globalAlpha = 1; }
    for (const f of fx) { if (f.k === 'gift') { const t = f.t / 0.34, x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t * t); g.save(); g.translate(x, y); g.scale(1 - t * 0.35, 1 - t * 0.35); present(g, 0, 3, 7, 6.5, '#b9493c', '#f1cf8d', t * 0.6); g.restore(); } else { g.strokeStyle = '#f4ead6'; g.globalAlpha = Math.max(0, 0.7 - f.t * 1.3); g.lineWidth = 1.2; g.beginPath(); g.arc(f.x, f.y, 10 + easeOut(Math.min(1, f.t * 1.4)) * 20, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
    g.save(); for (const s of sparks) { g.fillStyle = rgba(s.rgb, clamp(s.life / s.max, 0, 1)); g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); } g.restore();
    // Where they met stays marked until the round begins again.
    if (mode === 'fail' && R.hit) { const q = R.hit; g.fillStyle = SHADE; g.globalAlpha = 0.8; g.beginPath(); g.arc(q.x, q.y, 9, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = WARN.danger; g.lineCap = 'round'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 2; cross(q.x, q.y, 3.2); }
    for (const f of floats) label(f.s, clamp(f.x, 44, 356), Math.max(14, f.y - easeOut(f.t / 1.5) * 20), 15, f.c, clamp((1.5 - f.t) * 2.5, 0, 1));
    g.restore(); snow(1); if (mode !== 'end') drawTimeline(); snow(2);
  }

  // ---- Go
  const ui = makeUI(ctx, { delay: setDelay, clear: clearRoute, undo, dispatch: () => dispatch(false), arm, preview() { if (mode !== 'plan') return; gesture(); R.preview = R.preview ? null : { t: 0 }; panel(); }, mute() { audio.unlock(); const m = !audio.muted; audio.mute(m); store.set('muted', m); ui.sound(m); }, again() { if (mode !== 'end') return; audio.unlock(); startRun(); } });
  const muted = store.get('muted') === true; audio.mute(muted); ui.sound(muted);
  STUDIO.sprite = ctx.visual.sprite.custom; _glow = {}; layout(); finish(buildSprites()); startRun(); render(); ctx.markVisualReady('first round painted'); ctx.platform.ready();
  sized = [ctx.width, ctx.height].join();
  ctx.onResize(() => {
    const s = [ctx.width, ctx.height].join(); layout(); healing = 10; if (!R) return; const v = viewOf(), same = s === sized && scene && Math.abs(v.y0 - scene.view.y0) < 0.5; sized = s;
    if (!same) { placeHint(); repaint(); } render();
  });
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
