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
