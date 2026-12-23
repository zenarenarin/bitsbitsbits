// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// CAROM YARD. Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_config.js ----
// Every gameplay number lives here. Lengths are in maze cells, times in seconds unless named Ms.
const CFG = {
  cols: 6, rows: 8, wall: 0.11,
  tank: { hl: 0.23, hw: 0.165, forward: 1.75, reverse: 1.3, turn: 3.2, ramp: 14, muzzle: 0.3 },
  shell: { r: 0.058, speed: 2.9, lifeMs: 7000, cooldownMs: 400, hz: 120 },
  pins: 5, pinR: 0.11,
  countdownMs: 3000,
  net: { maxLateMs: 300, goneMs: 3000, awayMs: 10000, resultMs: 45000, leftResultMs: 4000 }
};

// ---- 01_maze.js ----
// Seeded maze with half-turn symmetry: whatever one player faces, the other faces too.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMaze(seed) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const maze = tryMaze((seed + Math.imul(attempt, 0x9E3779B1)) >>> 0);
    if (maze) { maze.seed = seed; return maze; }
  }
  throw new Error('No playable maze for seed ' + seed);
}

function tryMaze(seed) {
  const { cols, rows } = CFG, N = cols * rows, rnd = seededRandom(seed);
  const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const key = (i, j) => Math.min(i, j) * N + Math.max(i, j);
  const twin = ([i, j]) => [N - 1 - i, N - 1 - j];

  const open = new Set(), edges = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c + 1 < cols) edges.push([i, i + 1]);
    if (r + 1 < rows) edges.push([i, i + cols]);
  }
  const openPair = e => { open.add(key(e[0], e[1])); const t = twin(e); open.add(key(t[0], t[1])); };

  // Spanning pass: open an edge and its twin whenever the edge joins two separate regions.
  const parent = Array.from({ length: N }, (_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (const e of shuffle(edges.slice())) {
    if (find(e[0]) === find(e[1])) continue;
    openPair(e);
    parent[find(e[0])] = find(e[1]);
    const t = twin(e); parent[find(t[0])] = find(t[1]);
  }

  // Loop pass: remove most dead ends and a few more walls, so there are several routes and angles.
  const isOpen = (i, j) => open.has(key(i, j));
  const around = i => {
    const c = i % cols, r = (i - c) / cols, out = [];
    if (c > 0) out.push(i - 1); if (c + 1 < cols) out.push(i + 1);
    if (r > 0) out.push(i - cols); if (r + 1 < rows) out.push(i + cols);
    return out;
  };
  for (let i = 0; i < N / 2; i++) {
    if (around(i).filter(j => isOpen(i, j)).length > 1 || rnd() > 0.65) continue;
    openPair([i, shuffle(around(i).filter(j => !isOpen(i, j)))[0]]);
  }
  for (const e of edges) if (!isOpen(e[0], e[1]) && rnd() < 0.02) openPair(e);

  const distances = from => {
    const d = new Array(N).fill(-1), queue = [from]; d[from] = 0;
    for (let q = 0; q < queue.length; q++) for (const j of around(queue[q])) if (d[j] < 0 && isOpen(queue[q], j)) { d[j] = d[queue[q]] + 1; queue.push(j); }
    return d;
  };
  if (distances(0).includes(-1)) return null;

  const maze = { cols, rows, isOpen, around, distances, rects: wallRects(cols, rows, isOpen), spawns: null };
  const center = i => ({ x: (i % cols) + 0.5, y: Math.floor(i / cols) + 0.5 });
  maze.center = center;

  // Spawns are twins of each other: far apart by road and out of each other's sight.
  for (const i of shuffle(Array.from({ length: N / 2 }, (_, k) => k))) {
    const a = center(i), b = center(N - 1 - i);
    if (distances(i)[N - 1 - i] < 7) continue;
    if (sweepCircle(a.x, a.y, b.x - a.x, b.y - a.y, 1, CFG.shell.r, maze.rects) === null) continue;
    const exit = center(around(i).find(j => isOpen(i, j)));
    const heading = Math.atan2(exit.y - a.y, exit.x - a.x);
    maze.spawnCells = [i, N - 1 - i];
    maze.spawns = [{ x: a.x, y: a.y, a: heading }, { x: b.x, y: b.y, a: wrapAngle(heading + Math.PI) }];
    return maze;
  }
  return null;
}

// Closed edges merged into the longest straight runs, so no seam exists mid-wall to catch on.
function wallRects(cols, rows, isOpen) {
  const h = CFG.wall / 2, rects = [];
  const vertical = (x, y0, y1) => rects.push({ x0: x - h, y0: y0 - h, x1: x + h, y1: y1 + h });
  const horizontal = (y, x0, x1) => rects.push({ x0: x0 - h, y0: y - h, x1: x1 + h, y1: y + h });
  vertical(0, 0, rows); vertical(cols, 0, rows); horizontal(0, 0, cols); horizontal(rows, 0, cols);
  const runs = (count, closed, add) => {
    for (let k = 0, from = -1; k <= count; k++) {
      const wall = k < count && closed(k);
      if (wall && from < 0) from = k;
      if (!wall && from >= 0) { add(from, k); from = -1; }
    }
  };
  for (let c = 1; c < cols; c++) runs(rows, r => !isOpen(r * cols + c - 1, r * cols + c), (a, b) => vertical(c, a, b));
  for (let r = 1; r < rows; r++) runs(cols, c => !isOpen((r - 1) * cols + c, r * cols + c), (a, b) => horizontal(r, a, b));
  return rects;
}

// ---- 02_collision.js ----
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

// ---- 03_tank.js ----
// A tank drives only along its heading. input = { drive: -1..1, turn: -1..1 }.
function makeTank(spawn) {
  return { x: spawn.x, y: spawn.y, a: spawn.a, hl: CFG.tank.hl, hw: CFG.tank.hw, speed: 0, spin: 0, vx: 0, vy: 0, w: 0, alive: true };
}

function pushOutOfWalls(t, boxes) {
  for (let pass = 0; pass < 8; pass++) {
    let worst = null;
    for (const b of boxes) { const p = boxPush(t, b); if (p && (!worst || p.depth > worst.depth)) worst = p; }
    if (!worst || worst.depth < 1e-7) return true;
    t.x += worst.x * 1.0001; t.y += worst.y * 1.0001;
  }
  return false;
}

function stepTank(t, input, dt, boxes, other) {
  const T = CFG.tank, k = 1 - Math.exp(-T.ramp * dt), from = { x: t.x, y: t.y, a: t.a };
  t.speed += (input.drive * (input.drive > 0 ? T.forward : T.reverse) - t.speed) * k;
  t.spin += (input.turn * T.turn - t.spin) * k;
  t.a = wrapAngle(t.a + t.spin * dt);
  t.x += Math.cos(t.a) * t.speed * dt;
  t.y += Math.sin(t.a) * t.speed * dt;
  if (other && other.alive) { const p = boxPush(t, other); if (p) { t.x += p.x; t.y += p.y; } }
  if (!pushOutOfWalls(t, boxes)) { t.x = from.x; t.y = from.y; t.a = from.a; t.speed = 0; t.spin = 0; }
  // True rates after collisions: this is what the other phone predicts from.
  t.vx = (t.x - from.x) / dt; t.vy = (t.y - from.y) / dt; t.w = wrapAngle(t.a - from.a) / dt;
}

// ---- 04_shells.js ----
// A shell is a pure function of its launch and the maze. It advances in fixed ticks counted from its
// launch time using only + - * / sqrt, so every phone computes the same path to the last bit.
const quant = v => Math.round(v * 1e4) / 1e4;

function launchFrom(tank) {
  return { x: quant(tank.x), y: quant(tank.y), dx: quant(Math.cos(tank.a)), dy: quant(Math.sin(tank.a)) };
}

function makeShell(id, owner, launch, t0, rects) {
  const n = Math.sqrt(launch.dx * launch.dx + launch.dy * launch.dy) || 1, S = CFG.shell;
  const s = { id, owner, t0, tick: 0, bounces: 0, left: false, x: launch.x, y: launch.y, vx: launch.dx / n * S.speed, vy: launch.dy / n * S.speed };
  // Travel the barrel from the hull centre, so a muzzle poking into a wall can never launch through it.
  advanceShell(s, CFG.tank.muzzle / S.speed, rects);
  return s;
}

function advanceShell(s, dt, rects) {
  for (let guard = 0; guard < 12 && dt > 0; guard++) {
    const hit = sweepCircle(s.x, s.y, s.vx, s.vy, dt, CFG.shell.r, rects);
    if (!hit) { s.x += s.vx * dt; s.y += s.vy * dt; return; }
    const d = 2 * (s.vx * hit.nx + s.vy * hit.ny);
    s.x += s.vx * hit.t + hit.nx * 1e-7; s.y += s.vy * hit.t + hit.ny * 1e-7;
    s.vx -= d * hit.nx; s.vy -= d * hit.ny;
    s.bounces++; dt -= hit.t;
  }
}

const shellTicksAt = (s, now) => Math.floor((Math.min(now, s.t0 + CFG.shell.lifeMs) - s.t0) * CFG.shell.hz / 1000);
const shellSpent = (s, now) => now >= s.t0 + CFG.shell.lifeMs;

// Your own shell can hit you only once it has left your hull and bounced.
function shellHitsTank(s, tank, isOwner) {
  const touching = circleTouchesBox(s.x, s.y, CFG.shell.r, tank);
  if (!isOwner) return touching;
  if (!touching) s.left = true;
  return touching && s.left && s.bounces > 0;
}

// ---- 05_world.js ----
// One round: a maze, its tanks, its shells and (alone) its pins. No drawing, no network.
// world.seats[i] is the player id of tank i. In solo there is one seat.
function makeWorld({ seed, seats, me, pins }) {
  const maze = makeMaze(seed), boxes = maze.rects.map(boxOf);
  const w = { seed, maze, boxes, seats, me, tanks: seats.map((_, i) => makeTank(maze.spawns[i])), shells: [], pins: [], lastShot: seats.map(() => -Infinity), marks: [] };
  if (pins) {
    // Pins stand far from the start and from each other, one per cell.
    const rnd = seededRandom(seed ^ 0x51ed), taken = [maze.spawnCells[0]];
    while (w.pins.length < CFG.pins) {
      let best = -1, score = -1;
      for (let k = 0; k < 6; k++) {
        const i = Math.floor(rnd() * maze.cols * maze.rows), d = maze.distances(i);
        const near = Math.min(...taken.map(j => d[j])); if (near > score) { score = near; best = i; }
      }
      if (score < 1) continue;
      taken.push(best); w.pins.push({ ...maze.center(best), up: true });
    }
  }
  return w;
}

const canShoot = (w, seat, t) => w.tanks[seat].alive && t - w.lastShot[seat] >= CFG.shell.cooldownMs;

function addShell(w, id, seat, launch, t0) {
  const s = makeShell(id, seat, launch, t0, w.maze.rects);
  w.shells.push(s); w.lastShot[seat] = Math.max(w.lastShot[seat], t0);
  return s;
}

// Advance every shell to `now`. With `judge`, also report which tanks were hit in this step; only the
// authority passes it. `onBounce` is for sound.
function stepShells(w, now, judge, onBounce) {
  const hits = [];
  for (const s of w.shells) {
    const target = shellTicksAt(s, now), before = s.bounces;
    while (s.tick < target && !s.dead) {
      advanceShell(s, 1 / CFG.shell.hz, w.maze.rects); s.tick++;
      for (const p of w.pins) if (p.up && Math.hypot(p.x - s.x, p.y - s.y) < CFG.pinR + CFG.shell.r) { p.up = false; s.dead = true; hits.push({ pin: p, shell: s }); break; }
      if (judge) w.tanks.forEach((t, i) => {
        if (t.alive && !s.dead && shellHitsTank(s, t, s.owner === i)) { s.dead = true; hits.push({ seat: i, shell: s }); }
      });
    }
    if (s.bounces > before && onBounce) onBounce(s);
  }
  w.shells = w.shells.filter(s => !s.dead && !shellSpent(s, now));
  return hits;
}

// ---- 06_net.js ----
// The only file that touches ctx.room. Plethora owns seating, chat, invites and reconnects.
//   r/now    host-only  { n, seed, t0, seats:[id,id], wins:[a,b], end:null | { at, out:[seat], win:seat|-1, why } }
//   v/<id>   owner      round number this player agrees to follow with a rematch
//   stream   { n, p:[x, y, a, vx, vy, w], k }   own tank; k keeps a parked tank's frames flowing
//   events   fire { n, i, l:[x,y,dx,dy], t }     fix { n, i, t }     no { n, i }
function makeNet(ctx) {
  const room = ctx.room || null;
  const live = () => !!room && room.status === 'live';
  const guard = async fn => { try { return await fn(); } catch (e) { return { ok: false, reason: 'error' }; } };
  return {
    room, live,
    locked: () => live() && !!room.locked,
    get me() { return live() && room.me ? room.me.id : null; },
    get host() { return live() && !!room.me && room.me.isHost; },
    get players() { return live() ? room.players : []; },
    now: () => (live() ? room.now() : performance.now()),
    round: () => (live() ? room.state.get('r/now') || null : null),
    putRound: value => guard(() => room.state.set('r/now', value)),
    vote: n => guard(() => room.state.set('v/' + room.me.id, n)),
    voted: id => (live() ? room.state.get('v/' + id) || 0 : 0),
    unlock: () => guard(() => room.unlock()),
    leave: () => guard(() => room.lobby ? room.lobby.leave() : { ok: false }),
    send: (type, data) => live() && room.send(type, data),
    on: (name, fn) => { if (room && typeof room.on === 'function') room.on(name, fn); },
    stream(n, t) {
      if (!live() || !room.me) return;
      const q = v => Math.round(v * 1000) / 1000;
      room.me.stream.set({ n, p: [q(t.x), q(t.y), q(t.a), q(t.vx), q(t.vy), q(t.w)], k: Math.floor(room.now() / 1000) % 1000 });
    },
    // How long since that player's phone was last heard from, in ms. Infinity before the first frame.
    silence(id) {
      const s = live() && room.player(id) && room.player(id).stream, f = s && s.latest ? s.latest() : null;
      return f ? f.age : Infinity;
    },
    // Predict the other tank with its last known rates, then ease it to the frames its owner sends.
    follow(id, n, t, boxes, dt) {
      const P = t.pose || (t.pose = [t.x, t.y, t.a, 0, 0, 0]), drawn = t.drawn || (t.drawn = [0, 0, 0]);
      const s = live() && room.player(id) && room.player(id).stream;
      const f = s ? (s.latest ? s.latest() : null) : null, v = f ? f.v : s ? s.sample() : null;
      const good = v && v.n === n && Array.isArray(v.p) && v.p.length === 6 && v.p.every(Number.isFinite);
      if (!good || (f && f.age > 600)) { P[3] = P[4] = P[5] = 0; }
      P[0] += P[3] * dt; P[1] += P[4] * dt; P[2] = wrapAngle(P[2] + P[5] * dt);
      if (good) {
        if (f && typeof room.reconcile === 'function') {
          const age = Math.max(0, Math.min(f.age, 1e6));
          const did = room.reconcile(P, v.p, age, dt, { rate: 14, maxLead: 220, stale: 600, angles: [2], snap: [1.2, 1.2, 2.5], drawn });
          if (!did) { const k = 1 - Math.exp(-10 * dt); P[0] += (v.p[0] - P[0]) * k; P[1] += (v.p[1] - P[1]) * k; P[2] = wrapAngle(P[2] + wrapAngle(v.p[2] - P[2]) * k); }
        } else { const k = 1 - Math.exp(-12 * dt); P[0] += (v.p[0] - P[0]) * k; P[1] += (v.p[1] - P[1]) * k; P[2] = wrapAngle(P[2] + wrapAngle(v.p[2] - P[2]) * k); }
      }
      if (typeof (room && room.slide) === 'function') room.slide(drawn, dt, { rate: 10 }); else drawn.fill(0);
      t.x = P[0]; t.y = P[1]; t.a = P[2];
      pushOutOfWalls(t, boxes);
      P[0] = t.x; P[1] = t.y;
    }
  };
}

// ---- 07_controls.js ----
// Left half: a stick that appears under the thumb. Right half: fire. Each finger is tracked on its own.
// The stick keeps tank steering: up/down drives, left/right rotates. Keyboard: arrows or WASD, space.
function makeControls(ctx, canvas, onFirstTouch) {
  const c = { stick: null, fireId: null, tapped: false, keys: new Set(), base: { x: 0, y: 0 }, radius: 54, fire: { x: 0, y: 0, r: 44 } };
  const at = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const stop = e => { if (e.cancelable) e.preventDefault(); };

  ctx.listen(canvas, 'pointerdown', e => {
    stop(e); onFirstTouch();
    const p = at(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    if (p.x < ctx.width / 2) {
      if (!c.stick) c.stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    } else if (c.fireId === null) { c.fireId = e.pointerId; c.tapped = true; }
  });
  ctx.listen(canvas, 'pointermove', e => {
    if (!c.stick || c.stick.id !== e.pointerId) return;
    stop(e);
    const p = at(e), s = c.stick; s.x = p.x; s.y = p.y;
    // Drag the base along once the thumb outruns it, so reversing direction is always immediate.
    const d = Math.hypot(s.x - s.ox, s.y - s.oy);
    if (d > c.radius) { s.ox += (s.x - s.ox) * (1 - c.radius / d); s.oy += (s.y - s.oy) * (1 - c.radius / d); }
  });
  const release = e => {
    if (c.stick && c.stick.id === e.pointerId) c.stick = null;
    if (c.fireId === e.pointerId) c.fireId = null;
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) ctx.listen(canvas, n, release);
  for (const n of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick']) ctx.listen(canvas, n, stop, { passive: false });

  const DRIVE = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space'];
  ctx.listen(window, 'keydown', e => { if (!DRIVE.includes(e.code)) return; stop(e); if (!e.repeat) { onFirstTouch(); c.keys.add(e.code); if (e.code === 'Space') c.tapped = true; } });
  ctx.listen(window, 'keyup', e => c.keys.delete(e.code));
  c.reset = () => { c.stick = null; c.fireId = null; c.tapped = false; c.keys.clear(); };
  ctx.listen(window, 'blur', c.reset);
  ctx.listen(document, 'visibilitychange', () => { if (document.hidden) c.reset(); });

  const shape = v => { const m = Math.abs(v), dead = 0.2; return m < dead ? 0 : Math.sign(v) * Math.min(1, (m - dead) / (0.85 - dead)); };
  const key = (...codes) => (codes.some(k => c.keys.has(k)) ? 1 : 0);
  // One read per frame. A tap shorter than a frame still fires; holding keeps firing at the cooldown.
  c.read = () => {
    let drive = key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS'), turn = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA');
    if (c.stick) { turn = shape((c.stick.x - c.stick.ox) / c.radius); drive = shape((c.stick.oy - c.stick.y) / c.radius); }
    const fire = c.tapped || c.fireId !== null || c.keys.has('Space');
    c.tapped = false;
    return { drive, turn, fire };
  };
  return c;
}

// ---- 08_render.js ----
// A felt table with walnut rails and turned-wood toy tanks, seen from straight above.
const INK = {
  room: '#241a14', felt: '#2c6655', feltEdge: '#245747', rail: '#6f452a', railTop: '#93623c', shade: 'rgba(10,28,22,.34)',
  cream: '#f3e7cf', muted: '#c2ac8c', dark: '#1c1410',
  side: [{ body: '#f1e4c8', deck: '#fff8e8', trim: '#a98c5f', shell: '#fff6df' }, { body: '#c8452f', deck: '#e2654c', trim: '#7d2417', shell: '#ff8a6b' }]
};

function makeRenderer(ctx) {
  const opts = { maxDpr: 2, coordinateSpace: 'css' };
  const table = ctx.createCanvas2D({ ...opts, layer: 'background', input: 'passthrough' });
  const canvas = ctx.createCanvas2D({ ...opts, layer: 'content', input: 'auto', touchAction: 'none' });
  const bg = table.getContext('2d'), g = canvas.getContext('2d');
  const R = { canvas, view: { x: 0, y: 0, s: 1 }, puffs: [] };
  const rounded = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

  // Portrait: maze above, thumbs below. Landscape: maze in the middle, thumbs either side.
  R.layout = controls => {
    const W = ctx.width, H = ctx.height, a = ctx.contentSafeArea ?? ctx.safeArea ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const top = a.top + 56, wide = W > H, pad = 10;
    const availW = wide ? W - a.left - a.right - 300 : W - a.left - a.right - pad * 2;
    const availH = H - a.bottom - top - (wide ? pad : 158);
    const s = Math.max(20, Math.min(availW / CFG.cols, availH / CFG.rows));
    const mw = s * CFG.cols, mh = s * CFG.rows;
    R.view = { s, x: (W - mw) / 2, y: wide ? top + (availH - mh) / 2 : top + Math.max(0, (availH - mh) * 0.35) };
    const low = R.view.y + mh, cy = wide ? H - a.bottom - 90 : (low + H - a.bottom) / 2 + 4;
    const inset = wide ? Math.max(80, (W - mw) / 4) : Math.max(88, W * 0.23);
    controls.radius = Math.max(44, Math.min(58, (H - a.bottom - low) * 0.34 || 54));
    controls.base = { x: a.left + inset, y: cy }; controls.fire = { x: W - a.right - inset, y: cy, r: controls.radius * 0.84 };
    return { left: Math.max(a.left + 12, wide ? a.left + 12 : R.view.x), right: Math.max(a.right + 12, wide ? a.right + 12 : W - R.view.x - mw), top: a.top };
  };

  R.table = maze => {
    const { x, y, s } = R.view, px = v => v * s;
    bg.fillStyle = INK.room; bg.fillRect(0, 0, ctx.width, ctx.height);
    bg.fillStyle = INK.feltEdge; bg.fillRect(x, y, px(maze.cols), px(maze.rows));
    bg.fillStyle = INK.felt; bg.fillRect(x + s * 0.12, y + s * 0.12, px(maze.cols) - s * 0.24, px(maze.rows) - s * 0.24);
    const each = fn => { for (const q of maze.rects) fn(x + px(q.x0), y + px(q.y0), px(q.x1 - q.x0), px(q.y1 - q.y0)); };
    const r = s * 0.02;
    bg.fillStyle = INK.shade; each((a, b, w, h) => { rounded(bg, a + s * 0.03, b + s * 0.05, w, h, r); bg.fill(); });
    bg.fillStyle = INK.rail; each((a, b, w, h) => { rounded(bg, a, b, w, h, r); bg.fill(); });
    const i = s * 0.028; bg.fillStyle = INK.railTop; each((a, b, w, h) => { rounded(bg, a + i, b + i, w - 2 * i, h - 2 * i, r); bg.fill(); });
  };

  const tank = (t, seat, mine, pulse) => {
    const c = INK.side[seat], { hl, hw, muzzle } = CFG.tank, d = t.drawn || [0, 0, 0];
    g.save(); g.translate(t.x + d[0], t.y + d[1]);
    if (mine && pulse > 0) { g.strokeStyle = INK.cream; g.globalAlpha = pulse; g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.38 + 0.05 * pulse, 0, 7); g.stroke(); g.globalAlpha = 1; }
    g.rotate(t.a + d[2]);
    g.fillStyle = INK.shade; rounded(g, -hl + 0.02, -hw + 0.035, hl * 2, hw * 2, 0.07); g.fill();
    g.fillStyle = INK.dark; for (const side of [-1, 1]) { rounded(g, -hl, side > 0 ? hw - 0.075 : -hw, hl * 2, 0.075, 0.03); g.fill(); }
    g.fillStyle = c.body; rounded(g, -hl + 0.015, -hw + 0.045, hl * 2 - 0.03, hw * 2 - 0.09, 0.085); g.fill();
    g.fillStyle = c.trim; rounded(g, 0.02, -0.042, muzzle - 0.02, 0.084, 0.02); g.fill();
    g.fillStyle = c.deck; rounded(g, 0.02, -0.026, muzzle - 0.05, 0.052, 0.015); g.fill();
    g.fillStyle = c.trim; g.beginPath(); g.arc(-0.03, 0, 0.108, 0, 7); g.fill();
    g.fillStyle = c.deck; g.beginPath(); g.arc(-0.03, 0, 0.086, 0, 7); g.fill();
    g.strokeStyle = c.trim; g.lineWidth = 0.012; g.beginPath(); g.arc(-0.03, 0, 0.045, 0, 7); g.stroke();
    g.restore();
  };

  R.burst = (x, y, seat, now) => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + (i % 3) * 0.2, v = 0.5 + (i * 7 % 5) * 0.16; R.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, c: seat < 0 ? INK.cream : i % 3 ? INK.side[seat].body : INK.side[seat].trim }); } };

  R.frame = (w, now, controls, { count, pulse, active }) => {
    const { x, y, s } = R.view;
    g.clearRect(0, 0, ctx.width, ctx.height);
    g.save(); g.translate(x, y); g.scale(s, s);
    for (const p of w.pins) if (p.up) {
      g.fillStyle = INK.shade; g.beginPath(); g.arc(p.x + 0.02, p.y + 0.035, CFG.pinR, 0, 7); g.fill();
      g.fillStyle = INK.cream; g.beginPath(); g.arc(p.x, p.y, CFG.pinR, 0, 7); g.fill();
      g.strokeStyle = '#c8452f'; g.lineWidth = 0.03; g.beginPath(); g.arc(p.x, p.y, CFG.pinR * 0.58, 0, 7); g.stroke();
    }
    w.tanks.forEach((t, i) => { if (t.alive) tank(t, i, i === w.me, pulse); });
    for (const q of w.shells) {
      const left = q.t0 + CFG.shell.lifeMs - now, r = CFG.shell.r * Math.max(0.35, Math.min(1, left / 500));
      g.fillStyle = INK.dark; g.beginPath(); g.arc(q.x, q.y, r + 0.016, 0, 7); g.fill();
      g.fillStyle = INK.side[q.owner].shell; g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fill();
    }
    R.puffs = R.puffs.filter(p => now - p.at < 600 && now >= p.at - 50);
    for (const p of R.puffs) { const k = Math.max(0, (now - p.at) / 600), e = 1 - (1 - k) * (1 - k); g.fillStyle = p.c; g.globalAlpha = 1 - k; g.beginPath(); g.arc(p.x + p.vx * e, p.y + p.vy * e, 0.06 * (1 - k * 0.6), 0, 7); g.fill(); g.globalAlpha = 1; }
    g.restore();

    if (count) {
      g.fillStyle = 'rgba(28,20,16,.72)'; g.beginPath(); g.arc(x + s * CFG.cols / 2, y + s * CFG.rows / 2, s * 0.95, 0, 7); g.fill();
      g.fillStyle = INK.cream; g.font = `400 ${s * 1.15}px 'DM Serif Display', Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(count, x + s * CFG.cols / 2, y + s * CFG.rows / 2 + s * 0.05);
    }

    const k = controls.stick, bx = k ? k.ox : controls.base.x, by = k ? k.oy : controls.base.y, r = controls.radius;
    g.globalAlpha = active ? 1 : 0.4;
    g.fillStyle = 'rgba(243,231,207,.07)'; g.strokeStyle = 'rgba(243,231,207,.4)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.stroke();
    if (!k) { g.fillStyle = 'rgba(243,231,207,.5)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(bx, by); g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(r - 7, 0); g.lineTo(r - 15, -5.5); g.lineTo(r - 15, 5.5); g.fill(); g.restore(); } }
    g.fillStyle = INK.cream; g.beginPath(); g.arc(k ? k.x : bx, k ? k.y : by, r * 0.4, 0, 7); g.fill();
    const f = controls.fire, down = controls.fireId !== null;
    g.fillStyle = down ? '#a5361f' : '#c8452f'; g.beginPath(); g.arc(f.x, f.y, f.r * (down ? 0.94 : 1), 0, 7); g.fill();
    g.fillStyle = INK.cream; g.beginPath(); g.arc(f.x, f.y, f.r * 0.24, 0, 7); g.fill();
    g.globalAlpha = 1;
  };
  return R;
}

// ---- 09_audio.js ----
// Small wooden clicks, synthesised. No music bed: hearing a shell bounce behind you is information.
function makeAudio(ctx) {
  let ac = null, lastClick = 0;
  const allowed = !!(ctx.capabilities && ctx.capabilities.audio), Ctor = window.AudioContext || window.webkitAudioContext;
  const knock = (freq, len, vol, type = 'triangle', to = freq * 0.5) => {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  };
  ctx.onDestroy(() => { if (ac) ac.close().catch(() => {}); });
  return {
    unlock() { if (!allowed || !Ctor) return; try { if (!ac) ac = new Ctor(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { ac = null; } },
    fire: seat => knock(seat ? 210 : 290, 0.11, 0.22),
    bounce: seat => { const n = performance.now(); if (n - lastClick < 28) return; lastClick = n; knock(seat ? 1150 : 1500, 0.035, 0.07, 'sine', 700); },
    pin: () => { knock(880, 0.09, 0.2, 'sine', 620); knock(1320, 0.05, 0.1, 'sine', 900); },
    boom: () => { knock(150, 0.4, 0.4, 'triangle', 38); knock(95, 0.3, 0.2, 'square', 30); },
    count: last => knock(last ? 740 : 494, 0.12, 0.14, 'sine', last ? 740 : 494)
  };
}

// ---- 10_main.js ----
// Lifecycle: a solo range that plays at once, and a two-player match run by the room's host.
// The host alone judges hits, ends rounds and starts them; everyone reads the result from r/now.
const CSS = `
.cy{font-family:'Nunito Sans',system-ui,sans-serif;color:${INK.cream};-webkit-user-select:none;user-select:none}
.cy .bar{position:absolute;display:flex;justify-content:space-between;align-items:center;height:44px;gap:12px}
.cy .who{display:flex;align-items:center;gap:8px;min-width:0;font-size:15px;font-weight:700}
.cy .who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cy .who i{flex:none;width:12px;height:12px;border-radius:50%}
.cy .who b{font:400 26px/1 'DM Serif Display',Georgia,serif;font-variant-numeric:tabular-nums}
.cy button{pointer-events:auto;min-height:44px;padding:0 18px;border:0;border-radius:8px;font:700 15px/1 'Nunito Sans',system-ui,sans-serif;background:${INK.cream};color:${INK.room};touch-action:manipulation}
.cy button.quiet{background:transparent;color:${INK.cream};box-shadow:inset 0 0 0 1.5px rgba(243,231,207,.45)}
.cy button:active{transform:translateY(1px)} .cy button:disabled{opacity:.55} .cy button:focus-visible{outline:3px solid #e8b45a;outline-offset:2px}
.cy .panel{position:absolute;transform:translate(-50%,-50%);width:min(290px,80%);box-sizing:border-box;padding:22px 20px 20px;border-radius:12px;background:${INK.room};box-shadow:0 0 0 2px ${INK.railTop},0 10px 30px rgba(0,0,0,.45);text-align:center;pointer-events:auto}
.cy .panel h2{margin:0;font:400 32px/1.1 'DM Serif Display',Georgia,serif;overflow-wrap:anywhere} .cy .panel p{margin:8px 0 18px;font-size:15px;line-height:1.4;color:${INK.muted}}
.cy .panel div{display:flex;gap:10px} .cy .panel button{flex:1;padding:0 8px}
.cy .toast{position:absolute;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:8px;background:${INK.room};font-size:15px;font-weight:700;white-space:nowrap}
.cy [hidden]{display:none!important}`;

window.plethoraBit = {
  meta: { title: 'Carom Yard', runtime: 'plethora-bit@2' },
  async init(ctx) {
    const net = makeNet(ctx), audio = makeAudio(ctx), R = makeRenderer(ctx);
    const caps = ctx.capabilities || {}, haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };
    for (const f of [['DM Serif Display', 'dm-serif-display', '400'], ['Nunito Sans', 'nunito-sans', '700']]) Promise.resolve(ctx.loadFont(f[0], f[1], '1.0.0', { weight: f[2] })).catch(() => {});

    const ui = ctx.createRoot({ className: 'cy', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `<style>${CSS}</style><div class="bar"><div class="who" data-l><i></i><b></b><span></span></div><button data-play hidden>Play together</button><div class="who" data-r><span></span><b></b><i></i></div></div>
      <div class="panel" role="dialog" hidden><h2></h2><p></p><div><button data-quit class="quiet">Leave</button><button data-go></button></div></div><div class="toast" role="status" hidden></div>`;
    const $ = q => ui.querySelector(q);
    const el = { bar: $('.bar'), left: $('[data-l]'), right: $('[data-r]'), play: $('[data-play]'), panel: $('.panel'), title: $('h2'), sub: $('p'), quit: $('[data-quit]'), go: $('[data-go]'), toast: $('.toast') };

    let mode = 'solo', world = null, solo = null, round = null, now = 0;
    let shots = 0, lastCount = '', toastUntil = 0, stickyToast = '';
    let pending = null, writing = false, retryAt = 0, dutyAt = 0, goneSince = 0, aloneSince = 0;

    const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    const toast = (text, ms = 3500) => { setText(el.toast, text); toastUntil = performance.now() + ms; };
    const nameOf = id => { const p = net.players.find(q => q.id === id); return (p && p.name) || 'Opponent'; };
    const controls = makeControls(ctx, R.canvas, () => {
      audio.unlock();
      if (mode === 'solo' && solo.state === 'ready') { solo.state = 'play'; ctx.platform.start({ mode: 'solo' }); }
      ctx.platform.interact({ type: 'touch' });
    });

    // ---- layout ----
    const layout = () => {
      const edge = R.layout(controls), v = R.view;
      Object.assign(el.bar.style, { left: edge.left + 'px', right: edge.right + 'px', top: edge.top + 6 + 'px' });
      Object.assign(el.panel.style, { left: v.x + v.s * CFG.cols / 2 + 'px', top: v.y + v.s * CFG.rows / 2 + 'px' });
      el.toast.style.top = v.y + 14 + 'px';
      if (world) R.table(world.maze);
    };
    const show = w => { world = w; R.puffs = []; controls.reset(); layout(); };

    const panel = (title, sub, go, quit) => { setText(el.title, title); setText(el.sub, sub); setText(el.go, go || ''); el.go.hidden = !go; el.go.disabled = false; el.quit.hidden = !quit; el.panel.hidden = false; };

    // ---- solo range ----
    const toSolo = () => {
      mode = 'solo'; round = null; pending = null; stickyToast = ''; el.panel.hidden = true;
      solo = { state: 'ready', ms: 0 };
      show(makeWorld({ seed: Math.floor(Math.random() * 4294967296), seats: ['solo'], me: 0, pins: true }));
    };
    const endSolo = won => {
      solo.state = 'over';
      const t = (solo.ms / 1000).toFixed(1) + ' s', down = world.pins.filter(p => !p.up).length;
      if (won) { panel('Cleared', `All ${CFG.pins} pins in ${t}.`, 'New maze'); haptic('success'); ctx.platform.complete({ timeMs: Math.round(solo.ms) }); }
      else { panel('Own goal', `Your shell came back. ${down} of ${CFG.pins} pins down.`, 'New maze'); ctx.platform.fail({ pins: down }); }
    };

    const knockOut = seat => {
      const t = world.tanks[seat]; if (!t.alive) return;
      t.alive = false; t.speed = t.spin = 0; R.burst(t.x, t.y, seat, now); audio.boom(); haptic(seat === world.me ? 'heavy' : 'medium');
    };

    // ---- match, every phone ----
    const showResult = () => {
      const e = round.end, mine = world.me, other = nameOf(round.seats[1 - mine]);
      const title = e.win < 0 ? 'Draw' : e.win === mine ? 'You win' : `${other} wins`;
      const sub = e.why === 'left' ? `${other} left the table.` : e.win < 0 ? 'Both tanks went down together.' : e.win === mine ? `${other} is out.` : e.by === mine ? 'Your own shell came back.' : 'You were hit.';
      panel(title, sub, e.why === 'left' ? '' : 'Rematch', true);
    };
    // Apply the round everyone shares. Safe to call twice with the same value.
    const applyRound = v => {
      if (!v || !Array.isArray(v.seats) || !v.seats.includes(net.me)) return;
      if (round && v.n < round.n) return;
      const before = round && v.n === round.n ? round.end : null;
      if (!round || v.n > round.n) {
        mode = 'match'; round = v; goneSince = 0; lastCount = ''; stickyToast = ''; el.panel.hidden = true;
        show(makeWorld({ seed: v.seed, seats: v.seats, me: v.seats.indexOf(net.me), pins: false }));
        ctx.platform.start({ mode: 'match', round: v.n });
      }
      round = v;
      if (!v.end || JSON.stringify(v.end) === JSON.stringify(before)) return;
      v.end.out.forEach(knockOut); controls.reset();
      if (!before) ctx.platform.complete({ result: v.end.win < 0 ? 'draw' : v.end.win === world.me ? 'win' : 'loss' });
      ctx.timeout(() => { if (mode === 'match' && round && round.n === v.n && round.end) showResult(); }, 700);
    };

    // ---- match, host only ----
    const publish = v => { pending = v; retryAt = 0; flush(); };
    const flush = async () => {
      if (!pending || writing || performance.now() < retryAt) return;
      const v = pending; writing = true;
      const res = await net.putRound(v); writing = false;
      if (res && res.ok) { if (pending === v) pending = null; return; }
      if (res && res.reason === 'host-only') { pending = null; applyRound(net.round()); return; }
      retryAt = performance.now() + 400;
    };
    const startRound = keepWins => {
      const last = net.round(), n = Math.max(last ? last.n : 0, round ? round.n : 0) + 1;
      const ids = net.players.slice(0, 2).map(p => p.id), seats = keepWins ? round.seats : ids;
      const v = { n, seed: Math.floor(Math.random() * 4294967296), t0: Math.round(net.now()) + CFG.countdownMs + 400, seats, wins: keepWins ? round.wins : [0, 0], end: null };
      applyRound(v); publish(v);
    };
    const endRound = (out, win, why, by = -1) => {
      const wins = round.wins.slice(); if (win >= 0) wins[win]++;
      const v = { ...round, wins, end: { at: Math.round(now), out, win, why, by } };
      applyRound(v); publish(v);
    };
    let unlocking = false;
    const unlock = () => { unlocking = true; net.unlock().then(() => ctx.timeout(() => { unlocking = false; }, 1000)); };
    const hostDuties = () => {
      if (!net.host || !net.locked() || pending || writing || unlocking) return;
      const here = net.players, t = net.now();
      if (!round) {
        if (here.length >= 2) { aloneSince = 0; startRound(false); return; }
        aloneSince = aloneSince || t;
        if (t - aloneSince > 1500) { aloneSince = 0; toast('A match needs two players'); unlock(); }
        return;
      }
      const missing = round.seats.findIndex(id => !here.some(p => p.id === id));
      if (!round.end) {
        goneSince = missing >= 0 ? goneSince || t : 0;
        const other = 1 - world.me, asleep = missing < 0 && t > round.t0 + CFG.net.awayMs && net.silence(round.seats[other]) > CFG.net.awayMs;
        if ((goneSince && t - goneSince > CFG.net.goneMs) || asleep) { goneSince = 0; endRound([], world.me, 'left'); }
        return;
      }
      const since = t - round.end.at;
      if (missing >= 0 || round.end.why === 'left') { if (since > CFG.net.leftResultMs) unlock(); }
      else if (round.seats.every(id => net.voted(id) === round.n)) startRound(true);
      else if (since > CFG.net.resultMs) unlock();
    };
    // A shot from the other phone: the host checks it against the rules, then every phone flies it.
    const onFire = (from, d) => {
      if (mode !== 'match' || !round || round.end || !d || d.n !== round.n) return;
      const seat = round.seats.indexOf(from), l = d.l;
      if (seat < 0 || seat === world.me || !Array.isArray(l) || l.length !== 4 || !l.every(Number.isFinite) || !Number.isFinite(d.t)) return;
      const launch = { x: quant(l[0]), y: quant(l[1]), dx: quant(l[2]), dy: quant(l[3]) }, t = world.tanks[seat], clock = net.now();
      let at = d.t;
      if (net.host) {
        at = Math.max(clock - CFG.net.maxLateMs, Math.min(at, clock));
        const probe = { x: launch.x, y: launch.y, a: 0, hl: 0.1, hw: 0.1 };
        const fair = t.alive && at >= round.t0 - 50 && at - world.lastShot[seat] >= CFG.shell.cooldownMs - 60
          && Math.hypot(launch.x - t.x, launch.y - t.y) < 0.9 && Math.abs(Math.hypot(launch.dx, launch.dy) - 1) < 0.01 && !world.boxes.some(b => boxPush(probe, b));
        if (!fair) { net.send('no', { n: round.n, i: d.i }); return; }
        if (Math.abs(at - d.t) > 1) net.send('fix', { n: round.n, i: d.i, t: at }); else at = d.t;
      }
      addShell(world, d.i, seat, launch, at); audio.fire(seat);
    };
    const onRuling = (type, from, d) => {
      const host = net.players.find(p => p.isHost);
      if (mode !== 'match' || !round || !d || d.n !== round.n || !host || host.id !== from) return;
      const k = world.shells.findIndex(s => s.id === d.i && s.owner === world.me); if (k < 0) return;
      if (type === 'no') world.shells.splice(k, 1);
      else if (Number.isFinite(d.t)) world.shells[k] = Object.assign(makeShell(d.i, world.me, world.shells[k].launch, d.t, world.maze.rects), { launch: world.shells[k].launch });
    };

    // ---- room wiring ----
    net.on('state', ({ key, value }) => { if (key === 'r/now' && value && net.locked()) applyRound(value); });
    net.on('event', ({ from, type, data }) => { if (type === 'fire') onFire(from, data); else if (type === 'fix' || type === 'no') onRuling(type, from, data); });
    net.on('lock', ({ locked }) => {
      if (locked) { const v = net.round(); if (v && !v.end) applyRound(v); return; }
      if (mode === 'match') { const left = round.end && round.end.why === 'left'; toSolo(); if (left) toast('Your opponent left'); }
    });
    net.on('status', ({ status }) => {
      if (status === 'live') { stickyToast = ''; if (net.locked()) applyRound(net.round()); else if (mode === 'match') toSolo(); return; }
      if (mode !== 'match') return;
      if (status === 'reconnecting') { stickyToast = 'Reconnecting…'; controls.reset(); }
      else { toSolo(); toast('Connection lost'); }
    });

    const lobby = net.room && net.room.lobby;
    let kit = null;
    if (lobby) {
      kit = lobby.kit({ accent: '#c8452f', onAccent: '#ffffff', surface: '#f3e7cf', onSurface: INK.room, muted: '#6d5842', font: "'Nunito Sans', system-ui", radius: 10, edge: 'hard', backdrop: 'dim' });
      ctx.listen(el.play, 'click', () => { audio.unlock(); if (kit) kit.open(); });
    }

    ctx.listen(el.go, 'click', () => {
      audio.unlock();
      if (mode === 'solo') { toSolo(); return; }
      if (!round || !round.end || el.go.disabled) return;
      el.go.disabled = true; const n = round.n;
      net.vote(n).then(res => {
        if (mode !== 'match' || round.n !== n) return;
        if (res && res.ok) setText(el.sub, `Waiting for ${nameOf(round.seats[1 - world.me])}…`); else el.go.disabled = false;
      });
    });
    ctx.listen(el.quit, 'click', async () => { await net.leave(); if (mode === 'match') toSolo(); });

    // ---- frame ----
    const steer = (t, input, dt, other) => { const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) stepTank(t, input, dt / n, world.boxes, other); };
    const bounce = s => audio.bounce(s.owner);

    const updateSolo = (dt, input) => {
      const playing = solo.state === 'play', t = world.tanks[0];
      now += dt * 1000;
      if (playing) {
        solo.ms += dt * 1000; steer(t, input, dt, null);
        if (input.fire && canShoot(world, 0, now)) { addShell(world, 's' + ++shots, 0, launchFrom(t), now); audio.fire(0); haptic('light'); }
      }
      let hit = false;
      for (const h of stepShells(world, now, playing, bounce)) { if (h.pin) { R.burst(h.pin.x, h.pin.y, -1, now); audio.pin(); haptic('light'); } else { knockOut(h.seat); hit = true; } }
      if (playing) { if (hit) endSolo(false); else if (world.pins.every(p => !p.up)) endSolo(true); }
    };

    const updateMatch = (dt, input) => {
      if (!net.live()) return;               // reconnecting: hold the picture, the clock is the room's
      now = net.now();
      const me = world.me, mine = world.tanks[me], theirs = world.tanks[1 - me], open = now >= round.t0 && !round.end;
      net.follow(round.seats[1 - me], round.n, theirs, world.boxes, dt);
      if (open && mine.alive) {
        steer(mine, input, dt, theirs);
        if (input.fire && canShoot(world, me, now)) {
          const l = launchFrom(mine), id = `${me}.${++shots}`, t = Math.round(now);
          if (net.send('fire', { n: round.n, i: id, l: [l.x, l.y, l.dx, l.dy], t })) { addShell(world, id, me, l, t).launch = l; audio.fire(me); haptic('light'); }
        }
      } else mine.vx = mine.vy = mine.w = 0;
      net.stream(round.n, mine);

      const hits = stepShells(world, now, net.host && open, bounce).filter(h => h.seat !== undefined);
      if (hits.length) {
        const out = [...new Set(hits.map(h => h.seat))].sort();
        endRound(out, out.length > 1 ? -1 : 1 - out[0], 'hit', out.length > 1 ? -1 : hits[0].shell.owner);
      }
      if (open && !net.host && now > round.t0 + 4000) stickyToast = net.silence(round.seats[1 - me]) > 4000 ? 'Waiting for your opponent…' : '';
    };

    const hud = () => {
      const match = mode === 'match', seat = match ? world.me : 0;
      const [li, lb, ls] = [el.left.children[0], el.left.children[1], el.left.children[2]], [rs, rb, ri] = el.right.children;
      li.style.background = INK.side[seat].body;
      setText(lb, match ? String(round.wins[seat]) : String(world.pins.filter(p => p.up).length));
      setText(ls, match ? 'You' : 'pins left');
      el.right.hidden = !match;
      if (match) { ri.style.background = INK.side[1 - seat].body; setText(rb, String(round.wins[1 - seat])); setText(rs, nameOf(round.seats[1 - seat])); }
      el.play.hidden = match || !kit || lobby.state !== 'idle';
      const temp = performance.now() < toastUntil; if (!temp && stickyToast) setText(el.toast, stickyToast);
      el.toast.hidden = !temp && !stickyToast;
    };

    const tick = dtMs => {
      const dt = Math.min(0.08, Math.max(0.001, dtMs / 1000)), input = controls.read();
      if (performance.now() >= dutyAt) { dutyAt = performance.now() + 200; hostDuties(); flush(); }
      if (mode === 'match') updateMatch(dt, input); else updateSolo(dt, input);
      const wait = mode === 'match' ? round.t0 - now : 0;
      const count = wait > 0 ? String(Math.min(3, Math.ceil(wait / 1000))) : '';
      if (count !== lastCount) { if (mode === 'match' && !round.end) audio.count(count === ''); lastCount = count; }
      const pulse = mode === 'match' ? (wait > 0 ? 0.55 + 0.45 * Math.sin(now / 160) : Math.max(0, 1 + wait / 900)) : 0;
      R.frame(world, now, controls, { count, pulse, active: mode === 'solo' ? solo.state !== 'over' : wait <= 0 && !round.end });
      hud();
    };

    toSolo();
    ctx.onResize(layout, { immediate: true });
    tick(16);
    ctx.markVisualReady('table'); ctx.platform.ready();
    ctx.game.loop({ update: tick });
    if (net.locked()) applyRound(net.round());
    if (window.__caromDev) window.__carom = { net, controls, applyRound, get world() { return world; }, get round() { return round; }, get mode() { return mode; }, get solo() { return solo; }, get now() { return now; } };
  }
};

})();
