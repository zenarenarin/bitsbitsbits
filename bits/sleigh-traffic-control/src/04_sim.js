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
