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
