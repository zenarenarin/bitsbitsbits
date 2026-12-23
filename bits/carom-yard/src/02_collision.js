// Pure geometry. A wall is an axis-aligned rect; a tank is an oriented box; a shell is a circle.
function wrapAngle(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

// First contact of a circle moving by v * t, t in [0, tMax], with any rect.
// Exact against the rounded offset of the rect, so corners return the true corner normal.
function sweepCircle(px, py, vx, vy, tMax, r, rects) {
  let best = null, bestT = tMax;
  for (const q of rects) {
    let t0 = -Infinity, t1 = Infinity, nx = 0, ny = 0;
    if (vx !== 0) {
      const a = (q.x0 - r - px) / vx, b = (q.x1 + r - px) / vx;
      t0 = Math.min(a, b); t1 = Math.max(a, b); nx = vx > 0 ? -1 : 1;
    } else if (px <= q.x0 - r || px >= q.x1 + r) continue;
    if (vy !== 0) {
      const a = (q.y0 - r - py) / vy, b = (q.y1 + r - py) / vy, lo = Math.min(a, b);
      if (lo > t0) { t0 = lo; nx = 0; ny = vy > 0 ? -1 : 1; }
      t1 = Math.min(t1, Math.max(a, b));
    } else if (py <= q.y0 - r || py >= q.y1 + r) continue;
    if (t0 > t1 || t1 <= 0 || t0 > bestT) continue;

    // Where the offset box is entered (or where we already are) decides face or corner.
    const te = Math.max(t0, 0), hx = px + vx * te, hy = py + vy * te;
    const cx = hx < q.x0 ? q.x0 : hx > q.x1 ? q.x1 : null, cy = hy < q.y0 ? q.y0 : hy > q.y1 ? q.y1 : null;
    let t = t0;
    if (cx !== null && cy !== null) {
      const ox = px - cx, oy = py - cy, A = vx * vx + vy * vy, B = ox * vx + oy * vy, C = ox * ox + oy * oy - r * r;
      const disc = B * B - A * C;
      if (disc <= 0) continue;
      t = (-B - Math.sqrt(disc)) / A;
      nx = (ox + vx * t) / r; ny = (oy + vy * t) / r;
    }
    if (t < -1e-6 || t > bestT || vx * nx + vy * ny >= 0) continue;
    bestT = t; best = { t: Math.max(0, t), nx, ny };
  }
  return best;
}

const boxOf = q => ({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2, a: 0, hl: (q.x1 - q.x0) / 2, hw: (q.y1 - q.y0) / 2 });

// Smallest move that takes box p out of box q, or null when they are apart (separating axes).
function boxPush(p, q) {
  const dx = p.x - q.x, dy = p.y - q.y;
  const pc = Math.cos(p.a), ps = Math.sin(p.a), qc = Math.cos(q.a), qs = Math.sin(q.a);
  let depth = Infinity, nx = 0, ny = 0;
  for (const [ax, ay] of [[pc, ps], [-ps, pc], [qc, qs], [-qs, qc]]) {
    const reach = p.hl * Math.abs(ax * pc + ay * ps) + p.hw * Math.abs(ay * pc - ax * ps)
      + q.hl * Math.abs(ax * qc + ay * qs) + q.hw * Math.abs(ay * qc - ax * qs);
    const d = dx * ax + dy * ay, overlap = reach - Math.abs(d);
    if (overlap <= 0) return null;
    if (overlap < depth) { depth = overlap; const s = d < 0 ? -1 : 1; nx = ax * s; ny = ay * s; }
  }
  return { x: nx * depth, y: ny * depth, depth };
}

function circleTouchesBox(x, y, r, b) {
  const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y;
  const u = dx * c + dy * s, v = dy * c - dx * s;
  const ou = u - Math.max(-b.hl, Math.min(b.hl, u)), ov = v - Math.max(-b.hw, Math.min(b.hw, v));
  return ou * ou + ov * ov <= r * r;
}
