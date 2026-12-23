// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// ORNAMENTAL DISASTER. Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_config.js ----
// Every number that changes how the game plays lives here.
// World units: 1 unit is about 1 CSS px on a 400 px wide phone. x = 0 is the trunk, y = 0 the floor, up is negative.
const CONFIG = {
  ornaments: {
    // halfW / height: collision and spacing shape. air: drag when falling. hold: momentum needed to knock it off its hook.
    heavy:   { name: 'Heavy bauble', weight: 8, value: 100, halfW: 18, height: 40, air: 0.006, bounce: 0.18, hold: 26 },
    glass:   { name: 'Glass bauble', weight: 3, value: 40,  halfW: 13, height: 30, air: 0.010, bounce: 0.45, hold: 18, fragile: 13 },
    long:    { name: 'Long drop',    weight: 5, value: 65,  halfW: 9,  height: 56, air: 0.008, bounce: 0.25, hold: 21 },
    feather: { name: 'Feather',      weight: 1, value: 15,  halfW: 7,  height: 38, air: 0.075, bounce: 0.02, hold: 14 }
  },

  // capacity is in torque units: weight x horizontal reach / 10.
  // Strength is set per branch, not by height: L2 is a weak low limb, R4 a stout high one. Thickness is drawn from capacity.
  slot: { first: 28, step: 24, tip: 11 },
  branches: [
    { id: 'L1', side: -1, height: 132, slots: 6, capacity: 120 },
    { id: 'R1', side: 1,  height: 116, slots: 6, capacity: 88 },
    { id: 'L2', side: -1, height: 200, slots: 5, capacity: 56 },
    { id: 'R2', side: 1,  height: 184, slots: 5, capacity: 96 },
    { id: 'L3', side: -1, height: 266, slots: 4, capacity: 70 },
    { id: 'R3', side: 1,  height: 250, slots: 4, capacity: 46 },
    { id: 'L4', side: -1, height: 328, slots: 3, capacity: 29 },
    { id: 'R4', side: 1,  height: 312, slots: 3, capacity: 43 },
    { id: 'L5', side: -1, height: 380, slots: 2, capacity: 20 }
  ],
  topperHeight: 432,

  bands: { mild: 0.5, significant: 0.75, critical: 0.9, fail: 1 },
  sagAtFail: 0.27,            // tip droop at 100% stress, as a share of branch length

  // The trunk stands in a sprung stand. The lean settles where the spring balances the load:
  //   lean = M / (spring - W * comHeight)      comX = M / W + comHeight * lean
  // so more total weight makes every imbalance count for more. It topples when comX leaves the feet.
  stand: { treeWeight: 70, comHeight: 190, spring: 38500, halfWidth: 34 },
  balanceBands: { risky: 0.6, critical: 0.85 },

  shake: { perWeight: 0.007, falloff: 90, decay: 0.35, hit: 0.085, crackOwn: 0.6, crackShaken: 0.22 },

  // [placements needed, multiplier]
  multipliers: [[0, 1], [3, 1.5], [6, 2], [9, 3], [12, 4]],
  bonus: { nerve: 1, balance: 0.25, balanceGain: 0.2, fullTree: 1000 },
  settle: { safe: 0.32, risky: 0.6, critical: 1.15 },

  // Odds by number placed: [from, { type: odds }]
  mix: [
    [0,  { feather: 2,   glass: 4,   long: 1.5, heavy: 0 }],
    [3,  { feather: 2,   glass: 3,   long: 2.5, heavy: 2.2 }],
    [8,  { feather: 1.3, glass: 2.4, long: 3,   heavy: 3.4 }],
    [14, { feather: 1,   glass: 1.5, long: 3,   heavy: 4.5 }]
  ],
  opening: ['glass', 'long', 'feather', 'heavy']
};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- 01_structure.js ----
// The structural model: loads, torque, stress, balance. Pure arithmetic, no drawing, no Matter, no randomness.
// Everything the player can win or lose by is decided here.
class Structure {
  constructor(cfg) {
    this.cfg = cfg;
    this.branches = cfg.branches.map(b => {
      const reach = [];
      for (let i = 0; i < b.slots; i++) reach.push(cfg.slot.first + cfg.slot.step * i);
      return { ...b, reach, length: reach[reach.length - 1] + cfg.slot.tip, hung: new Array(b.slots).fill(null), broken: false, shake: 0 };
    });
  }

  // Torque = weight x horizontal distance from the trunk.
  torque(b) {
    let t = 0;
    for (let i = 0; i < b.hung.length; i++) if (b.hung[i]) t += b.hung[i].weight * b.reach[i] / 10;
    return t;
  }
  stress(b) { return this.torque(b) / b.capacity; }
  liveStress(b) { return this.stress(b) + b.shake; }

  loads() {
    let M = 0, W = this.cfg.stand.treeWeight;
    for (const b of this.branches) for (let i = 0; i < b.hung.length; i++) {
      const o = b.hung[i];
      if (o) { M += o.weight * b.reach[i] * b.side; W += o.weight; }
    }
    return { M, W };
  }
  balanceOf(M, W) {
    const s = this.cfg.stand, give = Math.max(1, s.spring - W * s.comHeight);
    const lean = M / give, comX = M / W + s.comHeight * lean;
    return { lean, comX, ratio: Math.abs(comX) / s.halfWidth, side: Math.sign(M) };
  }
  balance() { const { M, W } = this.loads(); return this.balanceOf(M, W); }

  // Droop of the branch at a given reach, for a given stress (cantilever curve).
  droop(b, reach, stress) {
    const u = reach / b.length;
    return this.cfg.sagAtFail * b.length * Math.pow(Math.max(0, stress), 1.15) * u * u * (3 - u) / 2;
  }
  point(b, reach, stress) {
    const u = reach / b.length;
    return { x: b.side * reach, y: -b.height + 13 * u - 17 * u * u + this.droop(b, reach, stress) };
  }

  // Can this shape physically go here? Uses real footprints, so a feather fits where a bauble cannot.
  fits(b, slot, type) {
    if (b.broken || b.hung[slot]) return false;
    const o = this.cfg.ornaments[type], here = this.point(b, b.reach[slot], this.stress(b));
    for (const other of this.branches) for (let i = 0; i < other.hung.length; i++) {
      const p = other.hung[i];
      if (!p || other.side !== b.side) continue;
      const q = this.cfg.ornaments[p.type], at = this.point(other, other.reach[i], this.stress(other));
      const dx = Math.abs(at.x - here.x);
      if (other === b) { if (dx < (o.halfW + q.halfW) * 0.9) return false; continue; }
      const top = Math.max(at.y, here.y), bottom = Math.min(at.y + q.height, here.y + o.height);
      if (dx < (o.halfW + q.halfW) * 0.75 && bottom - top > 8) return false;
    }
    return true;
  }

  // What would happen if this were hung here. holds = the honest answer; band = all the player is shown.
  forecast(b, slot, type) {
    const o = this.cfg.ornaments[type], { M, W } = this.loads();
    const stress = this.stress(b) + o.weight * b.reach[slot] / 10 / b.capacity;
    const bal = this.balanceOf(M + o.weight * b.reach[slot] * b.side, W + o.weight);
    const B = this.cfg.bands, T = this.cfg.balanceBands;
    const branchBand = stress >= B.critical ? 2 : stress >= B.significant ? 1 : 0;
    const balanceBand = bal.ratio >= T.critical ? 2 : bal.ratio >= T.risky ? 1 : 0;
    return { stress, balance: bal, branchBand, balanceBand, band: Math.max(branchBand, balanceBand), holds: stress <= B.fail && bal.ratio < 1 };
  }

  shakeFrom(b, weight) {
    const s = this.cfg.shake;
    for (const o of this.branches) if (o !== b && !o.broken) o.shake += s.perWeight * weight * Math.exp(-Math.abs(o.height - b.height) / s.falloff);
  }
  hang(b, slot, item) { b.hung[slot] = item; item.branch = b; item.slot = slot; }
  unhang(item) { const b = item.branch; if (b && b.hung[item.slot] === item) b.hung[item.slot] = null; item.branch = null; }

  settle(dt) { const k = Math.exp(-dt / this.cfg.shake.decay); for (const b of this.branches) b.shake *= k; }

  places(type) {
    const out = [];
    for (const b of this.branches) for (let i = 0; i < b.slots; i++) if (this.fits(b, i, type)) out.push({ b, slot: i, f: this.forecast(b, i, type) });
    return out;
  }
}

// ---- 02_rules.js ----
// Scoring and the ornament supply.
// The score is what is hanging on the tree: an ornament that falls takes its points with it,
// and the multiplier follows how many are up there now.
function multiplierFor(cfg, placed) {
  let m = 1;
  for (const [from, x] of cfg.multipliers) if (placed >= from) m = x;
  return m;
}
function nextStep(cfg, placed) { // progress towards the next multiplier: { done, need } or null at the top
  for (let i = 1; i < cfg.multipliers.length; i++) {
    const [from] = cfg.multipliers[i], prev = cfg.multipliers[i - 1][0];
    if (placed < from) return { done: placed - prev, need: from - prev };
  }
  return null;
}
// placed: ornaments on the tree before this one. before/after: balance ratios around the placement.
function scorePlacement(cfg, type, placed, band, before, after) {
  const mult = multiplierFor(cfg, placed), base = cfg.ornaments[type].value;
  const nerve = band === 2;
  const steady = !nerve && before - after >= cfg.bonus.balanceGain;
  const bonus = nerve ? cfg.bonus.nerve : steady ? cfg.bonus.balance : 0;
  return { mult, points: Math.round(base * mult), bonus: Math.round(base * mult * bonus), nerve, steady };
}

// Seeded, never impossible: the ornament handed over always has at least one spot that really holds,
// and for the first ten a spot the preview calls safe or risky. When not even a feather would hold, the tree is finished.
class Supply {
  constructor(cfg, seed) { this.cfg = cfg; this.rand = seeded(seed); this.recent = []; }
  odds(placed) { let o = this.cfg.mix[0][1]; for (const [from, m] of this.cfg.mix) if (placed >= from) o = m; return { ...o }; }
  playable(structure, type, placed) {
    return structure.places(type).some(p => p.f.holds && (placed >= 10 || p.f.band < 2));
  }
  next(structure, placed) {
    const odds = this.odds(placed), r = this.recent, n = r.length;
    if (n > 1 && r[n - 1] === r[n - 2]) odds[r[n - 1]] = 0;
    let pick = n < this.cfg.opening.length ? this.cfg.opening[n] : null;
    while (!pick || !this.playable(structure, pick, placed)) {
      if (pick) odds[pick] = 0;
      const types = Object.keys(odds).filter(t => odds[t] > 0);
      if (!types.length) { pick = ['feather', 'glass', 'long', 'heavy'].find(t => structure.places(t).some(p => p.f.holds)) || null; break; }
      let x = this.rand() * types.reduce((s, t) => s + odds[t], 0);
      pick = types.find(t => (x -= odds[t]) < 0) || types[types.length - 1];
    }
    if (pick) this.recent.push(pick);
    return pick;
  }
}

// ---- 03_bodies.js ----
// The moving world. Matter.js finds every collision and flies everything that has come loose.
// While on its hook an ornament is a damped pendulum driven by its branch (a Matter constraint gains energy here).
// Branch droop and trunk lean are damped springs that chase the values Structure computes.
// Nothing here decides stress or balance: it reports impacts, and the game feeds those back into Structure.
const G = 1200; // units / s^2
const CAT = { hung: 2, falling: 4, floor: 8, limb: 16 };

class Bodies {
  constructor(cfg, structure, on) {
    const M = Matter;
    this.cfg = cfg; this.s = structure; this.on = on;
    this.engine = M.Engine.create({ positionIterations: 8, velocityIterations: 8, constraintIterations: 4 });
    this.engine.gravity.y = 1; this.engine.gravity.scale = G / 1e6;
    const wall = (x, y, w, h) => M.Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.7, restitution: 0.1, collisionFilter: { category: CAT.floor } });
    M.Composite.add(this.engine.world, [wall(0, 60, 3000, 120), wall(-1100, -500, 60, 1400), wall(1100, -500, 60, 1400)]);
    this.items = []; this.limbs = []; this.shards = [];
    this.lean = 0; this.leanV = 0; this.falling = false; this.down = false; this.t = 0;
    this.sway = structure.branches.map(() => ({ sag: 0, v: 0, kick: 0 }));
    M.Events.on(this.engine, 'collisionStart', e => { for (const p of e.pairs) this.collide(p); });
    M.Events.on(this.engine, 'collisionActive', e => { for (const p of e.pairs) this.nudge(p); });
  }
  destroy() { Matter.Events.off(this.engine); Matter.Composite.clear(this.engine.world, false); Matter.Engine.clear(this.engine); }

  // ---- pose: tree space -> world. The trunk flexes a little: the top leans more than the foot, until it goes over.
  pose(x, y) {
    const h = clamp(-y / this.cfg.topperHeight, 0, 1), a = this.lean * (this.falling ? 1 : 0.7 + 0.45 * h);
    const c = Math.cos(a), s = Math.sin(a);
    const out = { x: x * c - y * s, y: x * s + y * c };
    if (this.falling && out.y > -1) out.y = -1 - Math.min(4, (out.y + 1) * 0.03); // limbs fold flat against the floor
    return out;
  }
  branchPoint(i, reach) { const p = this.s.point(this.s.branches[i], reach, this.sway[i].sag); return this.pose(p.x, p.y); }

  add(type, b, slot, at, vx, vy) {
    const o = this.cfg.ornaments[type], M = Matter, opts = {
      mass: o.weight, isSensor: true, frictionAir: 0, friction: 0.5, restitution: o.bounce, collisionFilter: { category: CAT.hung, mask: CAT.hung | CAT.falling }
    };
    const cx = at.x, cy = at.y + o.height / 2;
    let body;
    if (type === 'heavy' || type === 'glass') body = M.Bodies.circle(cx, cy, o.halfW * 0.96, opts);
    else body = M.Bodies.rectangle(cx, cy, o.halfW * 1.7, o.height * 0.96, { ...opts, chamfer: { radius: o.halfW * 0.8 } });
    M.Body.setMass(body, o.weight);
    const item = { type, weight: o.weight, body, branch: null, slot, state: 'hung', age: 0, crossed: {}, seed: (this.items.length * 0.618) % 1 };
    body.item = item;
    M.Composite.add(this.engine.world, body);
    this.s.hang(b, slot, item);
    // x, y: hook. a, w: swing angle and speed. The centre hangs at hook + arm * (-sin a, cos a).
    item.hook = { x: at.x, y: at.y, vx: 0, vy: 0, a: 0, w: clamp(-vx * 1.6, -5, 5), arm: o.height / 2 + 3, drag: type === 'feather' ? 4 : 1.5 };
    this.hold(item);
    this.items.push(item);
    return item;
  }

  drop(item, vx, vy) { // off its hook: now it is a falling body
    if (item.state !== 'hung') return;
    this.s.unhang(item); this.on.loose(item);
    const h = item.hook; item.hook = null; item.body.isSensor = false;
    Matter.Body.setVelocity(item.body, { x: (h.vx - h.w * h.arm * Math.cos(h.a)) / 60, y: (h.vy - h.w * h.arm * Math.sin(h.a)) / 60 }); Matter.Body.setAngularVelocity(item.body, h.w / 60);
    item.state = 'falling'; item.body.frictionAir = this.cfg.ornaments[item.type].air;
    item.body.collisionFilter.category = CAT.falling; item.body.collisionFilter.mask = CAT.hung | CAT.falling | CAT.floor;
    if (vx || vy) Matter.Body.setVelocity(item.body, { x: item.body.velocity.x + vx, y: item.body.velocity.y + vy });
    this.markAbove(item);
  }
  markAbove(f) { this.s.branches.forEach((b, i) => { f.crossed[i] = b.broken || f.body.position.y > this.surface(i, f.body.position.x) - 6; }); }
  shatter(item) {
    if (item.state === 'gone') return;
    if (item.state === 'hung') { this.s.unhang(item); item.hook = null; this.on.loose(item); }
    item.state = 'gone';
    const p = item.body.position, v = item.body.velocity;
    Matter.Composite.remove(this.engine.world, item.body);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + item.seed; this.shards.push({ x: p.x, y: p.y, vx: v.x * 0.4 + Math.cos(a) * (1.2 + (i % 3)), vy: v.y * 0.3 + Math.sin(a) * 1.8 - 1, a, w: (i % 5 - 2) * 0.12, r: 3 + (i * 7 % 5), life: 1 }); }
    this.on.shatter(item, p);
  }

  hold(it) { // put the Matter body exactly where the pendulum is
    const h = it.hook, B = Matter.Body, c = Math.cos(h.a), n = Math.sin(h.a);
    B.setPosition(it.body, { x: h.x - n * h.arm, y: h.y + c * h.arm }); B.setAngle(it.body, h.a);
    B.setVelocity(it.body, { x: (h.vx - h.w * h.arm * c) / 60, y: (h.vy - h.w * h.arm * n) / 60 }); B.setAngularVelocity(it.body, h.w / 60);
  }
  swing(it, dt) {
    const h = it.hook, p = this.branchPoint(this.s.branches.indexOf(it.branch), it.branch.reach[it.slot]);
    const vx = (p.x - h.x) / dt, vy = (p.y - h.y) / dt, ax = clamp((vx - h.vx) / dt, -2500, 2500), ay = clamp((vy - h.vy) / dt, -900, 900);
    h.x = p.x; h.y = p.y; h.vx = vx; h.vy = vy;
    h.w += (ax * Math.cos(h.a) - (G - ay) * Math.sin(h.a)) / h.arm * dt - h.w * h.drag * dt; h.w = clamp(h.w, -14, 14); h.a += h.w * dt;
    if (Math.abs(h.a) > 1.3) { h.a = Math.sign(h.a) * 1.3; h.w *= -0.3; }
    this.hold(it);
  }
  nudge(pair) { // neighbours touching on their hooks push each other apart
    const A = pair.bodyA.item, B = pair.bodyB.item; if (!A || !B || !A.hook || !B.hook) return;
    const dir = Math.sign(pair.bodyA.position.x - pair.bodyB.position.x) || 1, push = Math.min(pair.collision.depth, 6) * 0.10, m = A.weight + B.weight;
    A.hook.w -= dir * push * B.weight / m * 2; B.hook.w += dir * push * A.weight / m * 2;
  }

  snap(i) { // the limb parts near the trunk; everything on it comes down
    const b = this.s.branches[i], stub = 0.16 * b.length;
    const a = this.branchPoint(i, stub), z = this.branchPoint(i, b.length), len = Math.hypot(z.x - a.x, z.y - a.y);
    const lost = b.hung.filter(Boolean);
    b.broken = true;
    for (const it of lost) this.drop(it, b.side * 0.6, 0.6);
    const body = Matter.Bodies.rectangle((a.x + z.x) / 2, (a.y + z.y) / 2, len, 9, { frictionAir: 0.022, friction: 0.8, restitution: 0.05, angle: Math.atan2(z.y - a.y, z.x - a.x), collisionFilter: { category: CAT.limb, mask: CAT.floor } });
    Matter.Body.setMass(body, 2.5); Matter.Body.setAngularVelocity(body, b.side * 0.035);
    Matter.Composite.add(this.engine.world, body);
    const limb = { index: i, body, weight: 2.5, crossed: {}, len }; this.limbs.push(limb); this.markAbove(limb); limb.crossed[i] = true;
    return lost;
  }

  surface(i, x) { // height of branch i under world x, or Infinity
    const b = this.s.branches[i], reach = x * b.side;
    if (reach < 8 || reach > b.length) return Infinity;
    return this.branchPoint(i, reach).y;
  }
  crossings(f) { // a falling thing brushing through a branch loads it and is slowed by it
    const p = f.body.position, v = f.body.velocity;
    this.s.branches.forEach((b, i) => {
      if (b.broken || f.crossed[i]) return;
      const y = this.surface(i, p.x);
      if (y === Infinity || p.y < y) return;
      f.crossed[i] = true;
      if (v.y < 0.6) return;
      const add = this.cfg.shake.hit * f.weight * v.y * Math.abs(p.x) / 10 / b.capacity;
      b.shake += add; this.sway[i].v += clamp(add, 0, 1.2) * 5;
      Matter.Body.setVelocity(f.body, { x: v.x + b.side * 0.35, y: v.y * 0.62 });
      this.on.brush(i, add);
    });
  }

  collide(pair) {
    const A = pair.bodyA.item, B = pair.bodyB.item;
    const rel = Math.hypot(pair.bodyA.velocity.x - pair.bodyB.velocity.x, pair.bodyA.velocity.y - pair.bodyB.velocity.y);
    if (!A && !B) { if (rel > 2) this.on.thud(rel); return; }
    if (!A || !B) { // floor
      const it = A || B, o = this.cfg.ornaments[it.type];
      if (it.state === 'falling' && o.fragile && rel > 5) this.breakSoon(it); else if (rel > 1.5) this.on.land(it, rel);
      return;
    }
    this.on.clink(A, B, rel);
    if (A.hook && B.hook) { const w = A.hook.w; A.hook.w = lerp(w, B.hook.w, 0.6 * B.weight / (A.weight + B.weight)); B.hook.w = lerp(B.hook.w, w, 0.6 * A.weight / (A.weight + B.weight)); return; }
    for (const [hit, by] of [[A, B], [B, A]]) {
      if (by.state !== 'falling' || rel < 1.5) continue;
      const o = this.cfg.ornaments[hit.type], momentum = by.weight * rel;
      if (hit.hook) { // hooked ornaments are sensors, so the bounce is ours: share momentum, glance off sideways
        const v = by.body.velocity, side = Math.sign(by.body.position.x - hit.body.position.x) || 1, keep = 1 - 0.55 * hit.weight / (hit.weight + by.weight);
        Matter.Body.setVelocity(by.body, { x: v.x * keep + side * 0.7, y: v.y * keep }); hit.hook.w += side * clamp(momentum / hit.weight, 0, 9) * 0.8;
      }
      if (o.fragile && momentum > o.fragile) this.breakSoon(hit);
      else if (hit.state === 'hung' && momentum > o.hold) hit.knock = { x: by.body.velocity.x * 0.3, y: 0.5 };
      else if (hit.state === 'hung') { const b = hit.branch; b.shake += this.cfg.shake.hit * 0.5 * momentum * b.reach[hit.slot] / 10 / b.capacity; }
    }
  }
  breakSoon(it) { it.doomed = true; } // bodies are only removed between physics steps

  step(ms) {
    const dt = ms / 1000, cfg = this.cfg; this.t += dt;
    // branches
    this.s.branches.forEach((b, i) => {
      const w = this.sway[i], live = this.s.stress(b), k = 90 + b.capacity * 0.9;
      const over = clamp((live - cfg.bands.significant) / 0.25, 0, 1.4);
      const tremble = over * over * 0.028 * Math.sin(this.t * (24 + i));
      w.v += (k * (live + b.shake * 0.5 + (b.cracking ? 0.28 * b.cracking.t / b.cracking.of : 0) + tremble - w.sag) - 5.2 * w.v) * dt;
      w.sag += w.v * dt;
    });
    // trunk
    const bal = this.s.balance();
    if (!this.falling) {
      const near = clamp((bal.ratio - 0.6) / 0.4, 0, 1), idle = Math.sin(this.t * 1.1) * 0.0016 + Math.sin(this.t * (5 + 4 * near)) * 0.006 * near * near;
      this.leanV += (42 * (bal.lean * 1.3 + idle - this.lean) - 3.6 * this.leanV) * dt;
      this.lean += this.leanV * dt;
    } else if (!this.down) {
      const dir = this.fallSide;
      this.leanV += (dir * 0.25 + 4.6 * Math.sin(this.lean)) * dt;   // an inverted pendulum with nothing left to hold it
      this.lean += this.leanV * dt;
      for (const it of this.items) if (it.state === 'hung' && Math.abs(this.lean) > 0.35 + it.seed * 0.7) this.drop(it, 0, 0);
      if (Math.abs(this.lean) > 1.44) { this.lean = Math.sign(this.lean) * 1.44; this.down = true; for (const it of this.items) this.drop(it, dir * 2, -1.5); this.on.crash(); }
    }
    // hooks follow the branches, so every ornament feels every change
    for (const it of this.items) if (it.hook) this.swing(it, dt);
    Matter.Engine.update(this.engine, ms);
    for (const it of this.items) if (it.hook) this.hold(it);
    for (const it of this.items) {
      it.age += dt;
      if (it.doomed) { it.doomed = false; this.shatter(it); }
      else if (it.knock) { const k = it.knock; it.knock = null; if (it.state === 'hung') { this.on.knock(it); this.drop(it, k.x, k.y); } }
      if (it.state === 'falling' && !this.falling) this.crossings(it);
    }
    if (!this.falling) for (const l of this.limbs) this.crossings(l);
    this.items = this.items.filter(it => it.state !== 'gone');
    for (const s of this.shards) { s.vy += 0.3; s.x += s.vx; s.y += s.vy; s.a += s.w; if (s.y > -2) { s.y = -2; s.vy *= -0.25; s.vx *= 0.7; s.w *= 0.6; } s.life -= dt * 0.35; }
    this.shards = this.shards.filter(s => s.life > 0);
  }
  topple(side) { this.falling = true; this.fallSide = side || 1; }
  busy() { return this.items.some(it => it.state === 'falling' && (Math.abs(it.body.velocity.y) > 0.7 && it.body.position.y < -14)) || this.limbs.some(l => l.body.position.y < -20 && Math.abs(l.body.velocity.y) > 0.7); }
}

// ---- 04_audio.js ----
// All sound is synthesised: celesta-like bells, glass partials, wood creaks, and one low string that rises with the danger.
class Sound {
  constructor() { this.ac = null; this.muted = false; this.last = {}; }
  unlock() {
    try {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const ac = this.ac = new AC();
        this.out = ac.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
        const comp = ac.createDynamicsCompressor(); this.out.connect(comp); comp.connect(ac.destination);
        const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0), r = seeded(9);
        for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
        this.noiseBuf = buf;
        // tension: two bowed strings a hair apart, through a filter that opens as things get worse
        this.string = ac.createGain(); this.string.gain.value = 0;
        this.stringTone = ac.createBiquadFilter(); this.stringTone.type = 'lowpass'; this.stringTone.frequency.value = 240;
        this.trem = ac.createOscillator(); this.trem.frequency.value = 3; const depth = ac.createGain(); depth.gain.value = 0.35;
        const body = ac.createGain(); body.gain.value = 0.65; this.trem.connect(depth); depth.connect(body.gain);
        for (const f of [73.4, 74.1, 110.3]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(this.stringTone); o.start(); }
        this.stringTone.connect(body); body.connect(this.string); this.string.connect(this.out); this.trem.start();
      }
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => { this.ac && (this.blocked = true); });
    } catch (e) { this.ac = null; }
  }
  setMuted(m) { this.muted = m; if (this.ac) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ac.currentTime, 0.02); }
  close() { if (this.ac) { try { this.ac.close(); } catch (e) { /* already closed */ } this.ac = null; } }
  ok(key, gap) { if (!this.ac || this.muted) return false; const t = this.ac.currentTime; if (key && t - (this.last[key] || -9) < gap) return false; if (key) this.last[key] = t; return true; }

  tone(f, vol, dur, type, at, glide) {
    const ac = this.ac, t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(vol, dur, freq, q, type, at, glide) {
    const ac = this.ac, t = ac.currentTime + (at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noiseBuf; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t); if (glide) f.frequency.exponentialRampToValueAtTime(glide, t + dur); f.Q.value = q || 1;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  bell(f, vol, at) { this.tone(f, vol, 1.1, 'sine', at); this.tone(f * 3.01, vol * 0.28, 0.5, 'sine', at); this.tone(f * 5.4, vol * 0.12, 0.22, 'sine', at); }

  pick(type) { if (!this.ok()) return; const f = { heavy: 262, long: 392, glass: 659, feather: 880 }[type]; this.tone(f, 0.12, 0.16, 'triangle'); this.noise(0.05, 0.05, 3200, 2); }
  attach(type, placed) {
    if (!this.ok()) return;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], f = 392 * Math.pow(2, scale[Math.min(placed, 10)] / 12);
    this.bell(f, 0.16);
    if (type === 'heavy') { this.tone(98, 0.4, 0.28, 'sine', 0, 60); this.noise(0.12, 0.1, 300, 1); }
    if (type === 'long') { this.tone(1244, 0.07, 0.3); this.tone(1480, 0.05, 0.3, 'sine', 0.05); }
    if (type === 'glass') this.tone(2637, 0.06, 0.4);
    if (type === 'feather') this.noise(0.05, 0.16, 5200, 0.8);
  }
  reward(mult, bonus) { if (!this.ok()) return; if (bonus) { this.bell(784, 0.12, 0); this.bell(1175, 0.12, 0.08); } if (mult) { this.bell(587, 0.14, 0.02); this.bell(740, 0.14, 0.1); this.bell(880, 0.16, 0.18); } }
  creak(stress) { // stick-slip: a run of small wooden ticks, slower and lower as the load grows
    if (!this.ok('creak', 0.25)) return;
    const n = 3 + Math.round(stress * 7);
    for (let i = 0; i < n; i++) { const t = i * (0.026 + 0.012 * stress) + (i % 3) * 0.006; this.noise(0.1 + 0.28 * stress, 0.035, 900 - 420 * stress + (i % 4) * 60, 9, 'bandpass', t); }
    this.tone(210 - 90 * stress, 0.07 * stress, 0.32, 'sawtooth', 0, 150 - 60 * stress);
  }
  clink(kind, v) {
    if (!this.ok('clink', 0.07)) return;
    const vol = clamp(v * 0.022, 0.01, 0.16);
    if (kind === 'glass') { this.tone(2093 + Math.random() * 500, vol, 0.28); this.tone(3951, vol * 0.5, 0.16); }
    else this.tone(700 + Math.random() * 200, vol, 0.09, 'triangle');
  }
  shatter() { if (!this.ok('shatter', 0.04)) return; this.noise(0.34, 0.22, 5200, 0.7, 'highpass'); for (let i = 0; i < 6; i++) this.tone(2200 + Math.random() * 3600, 0.07, 0.12 + Math.random() * 0.3, 'sine', i * 0.028); }
  snap() { if (!this.ok('snap', 0.05)) return; this.noise(0.9, 0.05, 1700, 0.6); this.noise(0.5, 0.16, 520, 0.8, 'bandpass', 0.012); this.tone(150, 0.5, 0.2, 'triangle', 0, 55); for (let i = 1; i < 5; i++) this.noise(0.22, 0.03, 1100 - i * 130, 3, 'bandpass', 0.04 * i); }
  rustle(v) { if (this.ok('rustle', 0.06)) this.noise(clamp(v * 0.25, 0.03, 0.2), 0.16, 2400, 0.7, 'bandpass', 0, 900); }
  thud(v) { if (this.ok('thud', 0.05)) this.tone(110, clamp(v * 0.05, 0.05, 0.4), 0.18, 'sine', 0, 50); }
  topple() { if (!this.ok()) return; this.noise(0.3, 1.3, 160, 0.8, 'lowpass', 0, 700); this.tone(130, 0.22, 1.2, 'sawtooth', 0, 42); }
  crash() { if (!this.ok()) return; this.tone(70, 0.9, 0.7, 'sine', 0, 28); this.noise(0.8, 0.5, 700, 0.4, 'lowpass', 0, 120); for (let i = 0; i < 12; i++) { this.tone(1400 + Math.random() * 3200, 0.06, 0.25, 'sine', 0.05 + i * 0.05 + Math.random() * 0.04); } }
  bank() { if (!this.ok()) return; [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(f, 0.17, i * 0.085)); this.bell(2093, 0.1, 0.5); this.noise(0.1, 0.05, 4000, 3); }
  tension(x) { // 0..1, called a few times a second
    if (!this.ac) return; const t = this.ac.currentTime, v = clamp((x - 0.45) / 0.55, 0, 1);
    this.string.gain.setTargetAtTime(v * v * 0.11, t, 0.25); this.stringTone.frequency.setTargetAtTime(180 + 700 * v, t, 0.3); this.trem.frequency.setTargetAtTime(2.5 + 6 * v, t, 0.3);
  }
}

// ---- 05a_brush.js ----
// Palette and brushes. Everything drawn on screen is painted with these.
const INK = {
  pine: '#263c32', parchment: '#f3e6ca', vermilion: '#b54e37', wine: '#56313a', teal: '#637c79', antique: '#ebcb91',
  paper: '#f8efd9', paperDeep: '#e2cfa8', ink: '#2c1c20', wineDeep: '#3b2028', wineLit: '#7b4650', pineDeep: '#1a2a26', gold: '#b98a3c', goldDeep: '#7d5a2a', brass: '#d6ad62',
  wood: '#54392c', woodLit: '#946b48', bark: '#36251f',
  burgundy: '#56313a', forest: '#263c32', iceDeep: '#4e6c72' // names the run uses for its floating notes
};
const RISK = ['#4d7a63', '#c4842d', '#b8432c'];

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(lerp(v, q[i], t)).toString(16).padStart(2, '0')).join(''); };
const fade = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

class Brush {
  constructor(g, seed) { this.g = g; this.r = seeded(seed); }
  n(a) { return (this.r() - 0.5) * 2 * a; }
  between(a, b) { return lerp(a, b, this.r()); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }

  // one pointed stroke, pulled down by its own weight: needles, fibres, petals
  needle(x, y, ang, len, w, droop, col) {
    const g = this.g, c = Math.cos(ang), s = Math.sin(ang), tx = x + c * len, ty = y + s * len + droop, mx = x + c * len * 0.55, my = y + s * len * 0.55 + droop * 0.18, nx = -s * w / 2, ny = c * w / 2;
    g.fillStyle = col; g.beginPath(); g.moveTo(x + nx * 0.5, y + ny * 0.5); g.quadraticCurveTo(mx + nx * 1.5, my + ny * 1.5, tx, ty); g.quadraticCurveTo(mx - nx * 1.5, my - ny * 1.5, x - nx * 0.5, y - ny * 0.5); g.fill();
  }
  // a flat, slightly dry brush: ragged ends, a few bristle lines left in it
  swipe(x, y, ang, len, w, col, alpha) {
    const g = this.g, k = 4; g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha *= alpha; g.fillStyle = col; g.beginPath();
    for (let i = 0; i <= k; i++) g.lineTo(-len / 2 + this.n(len * 0.07), -w / 2 + w * i / k);
    g.quadraticCurveTo(this.n(len * 0.2), w / 2 + this.n(w * 0.12), len / 2, w / 2);
    for (let i = k; i >= 0; i--) g.lineTo(len / 2 + this.n(len * 0.09), -w / 2 + w * i / k);
    g.fill(); g.globalAlpha *= 0.5; for (let i = 0; i < 3; i++) { const v = this.n(w * 0.46), e = len / 2 * this.between(0.9, 1.12); g.fillRect(-e, v, e * 2, w * 0.05); }
    g.restore();
  }
  // a cut-paper shape: straight sides that are never quite straight
  shape(pts, wob, col) {
    const g = this.g; g.beginPath();
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 14)); for (let k = 0; k < n; k++) g.lineTo(lerp(p[0], q[0], k / n) + this.n(wob), lerp(p[1], q[1], k / n) + this.n(wob)); });
    g.closePath(); if (col) { g.fillStyle = col; g.fill(); }
  }
  blob(x, y, rx, ry, col, wob) { const g = this.g; g.fillStyle = col; g.beginPath(); for (let i = 0; i < 18; i++) { const t = i / 18 * 6.283, k = 1 + this.n(wob === undefined ? 0.03 : wob); g.lineTo(x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k); } g.closePath(); g.fill(); }
  line(pts, w, col) { const g = this.g; g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => { if (!i) return g.moveTo(p[0], p[1]); const o = pts[i - 1]; g.quadraticCurveTo(o[0], o[1], (o[0] + p[0]) / 2, (o[1] + p[1]) / 2); if (i === pts.length - 1) g.lineTo(p[0], p[1]); }); g.stroke(); }
}

// Something painted once and stamped every frame. (ox, oy): where its own origin sits inside it. res: pixels per unit.
class Sprite {
  constructor(w, h, ox, oy, res, seed, paint) {
    const off = typeof OffscreenCanvas !== 'undefined'; if (!off) res = Math.min(res, 510 / Math.max(w, h)); // Plethora's own sprites stop at 512 px: softer on old phones, never missing
    Object.assign(this, { w, h, ox, oy, res });
    const width = Math.max(1, Math.ceil(w * res)), height = Math.max(1, Math.ceil(h * res)), draw = g => { g.save(); g.scale(res, res); g.translate(ox, oy); paint(g, new Brush(g, seed)); g.restore(); };
    if (off) { this.c = new OffscreenCanvas(width, height); draw(this.c.getContext('2d')); } else this.c = Sprite.host.visual.sprite.custom({ width, height, draw }, { maxSize: 512, maxDpr: 1 }).canvas();
  }
  // where the paint is, for each strip between the given edges: across (columns) or down (rows of a sprite bent the other way)
  extent(edges, down) {
    const { width: W, height: H } = this.c, px = this.c.getContext('2d').getImageData(0, 0, W, H).data, lim = down ? H : W, far = down ? W : H, off = down ? this.oy : this.ox, back = down ? this.ox : this.oy, out = [];
    for (let i = 0; i < edges.length - 1; i++) {
      const p = clamp(Math.floor((Math.min(edges[i], edges[i + 1]) + off) * this.res), 0, lim), q = clamp(Math.ceil((Math.max(edges[i], edges[i + 1]) + off + 1) * this.res), 0, lim); let a = far, z = 0;
      for (let u = p; u < q; u += 2) for (let v = 0; v < far; v += 2) if (px[(down ? u * W + v : v * W + u) * 4 + 3] > 8) { if (v < a) a = v; if (v > z) z = v; }
      out.push(a > z ? [0, 1 / this.res] : [Math.max(0, a - 3) / this.res - back, Math.min(far, z + 4) / this.res - back]);
    }
    return out;
  }
  draw(g, x, y) { g.drawImage(this.c, x - this.ox, y - this.oy, this.c.width / this.res, this.c.height / this.res); }
  // Bend it along a curve. pts[i] is where the sprite's x = xs[i] belongs; down is where its y axis points.
  // Each strip is sheared, not turned, so neighbours share an edge exactly and every point of the curve is hit.
  // rows(i): the part of strip i that has paint in it, [top, bottom] in the sprite's own units; the rest is not touched.
  bend(g, pts, xs, down, rows) {
    for (let i = 0; i < pts.length - 1; i++) {
      const P = pts[i], Q = pts[i + 1], dx = xs[i + 1] - xs[i], more = i < pts.length - 2 ? 0.8 : 0, [t, b] = rows[i];
      g.save(); g.transform((Q.x - P.x) / dx, (Q.y - P.y) / dx, down.x, down.y, P.x, P.y);
      g.drawImage(this.c, (xs[i] + this.ox) * this.res, (t + this.oy) * this.res, (dx + more) * this.res, (b - t) * this.res, 0, t, dx + more, b - t); g.restore();
    }
  }
}

// ---- 05b_ornaments.js ----
// The ornament family: four silhouettes, four materials, a few painted versions of each.
// Drawn from the hook down, inside the same outline the physics uses (CONFIG.ornaments halfW / height).
const LOOKS = {
  heavy: [
    { base: '#7a2f38', dark: '#3f1a24', lit: '#b9605a', band: '#e3bd76', mark: '#56202b' },
    { base: '#b54e37', dark: '#6a2620', lit: '#e08a63', band: '#f3e0b4', mark: '#7b2b24' },
    { base: '#c1903f', dark: '#75501f', lit: '#efd091', band: '#7a2f38', mark: '#f3dca6' }
  ],
  glass: [
    { tint: '#9cc0c1', deep: '#4b7378', rim: '#e4f3ee', star: '#f6ecd2' },
    { tint: '#d9a49a', deep: '#8d5253', rim: '#fbe6d8', star: '#fbf0d8' },
    { tint: '#d9c98c', deep: '#86783f', rim: '#fbf5d6', star: '#fdf6df' }
  ],
  long: [
    { base: '#efdfba', dark: '#a98a5c', lit: '#fdf7e4', a: '#b54e37', b: '#3d5e52' },
    { base: '#4f7f80', dark: '#28484c', lit: '#93b9b2', a: '#ebcb91', b: '#f3e6ca' },
    { base: '#d38a4c', dark: '#8a4d2c', lit: '#f3c287', a: '#56313a', b: '#f3e6ca' }
  ],
  feather: [
    { base: '#f1e4c8', shade: '#c4ad85', tip: '#cf9a4a', rib: '#8a6838' },
    { base: '#a9c0b8', shade: '#6f8f8b', tip: '#f3e6ca', rib: '#46605f' }
  ]
};

const PAINT = {
  cap(g, b, w) {
    b.shape([[-w, 0.8], [w, 0.8], [w * 1.12, 6], [-w * 1.12, 6]], 0.25, INK.gold);
    g.fillStyle = INK.antique; g.fillRect(-w * 0.7, 1, w * 0.5, 4.6); g.fillStyle = fade(INK.goldDeep, 0.8); g.fillRect(w * 0.45, 1, w * 0.5, 4.8);
    g.strokeStyle = fade(INK.goldDeep, 0.7); g.lineWidth = 0.6; g.beginPath(); for (let i = -2; i <= 2; i++) { g.moveTo(i * w * 0.36, 3.4); g.lineTo(i * w * 0.36, 6); } g.stroke();
    g.strokeStyle = INK.brass; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0.2, 1.9, Math.PI * 0.95, Math.PI * 2.05); g.stroke();
  },
  // strokes that follow a ball round from the lit side to the shaded side
  ball(g, b, y, r, k, n) {
    b.blob(0, y, r, r, k.base, 0.008); g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    for (let i = 0; i < n; i++) { const t = b.between(-0.5, 2.0), q = r * b.between(0.62, 1.02); b.swipe(Math.cos(t) * q, y + Math.sin(t) * q, t + Math.PI / 2, r * 0.75, r * 0.3, k.dark, 0.13 + 0.10 * (q / r)); }
    for (let i = 0; i < n * 0.6; i++) { const t = b.between(3.0, 4.9), q = r * b.between(0.3, 0.72); b.swipe(Math.cos(t) * q, y + Math.sin(t) * q, t + Math.PI / 2, r * 0.6, r * 0.22, k.lit, 0.15); }
    g.restore();
  },
  heavy(g, b, k) {
    const r = 18, y = 22; PAINT.cap(g, b, 5.4); PAINT.ball(g, b, y, r, k, 30);
    g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    const ring = (dy, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, y + dy, r + 1, 5.5, 0, 0, Math.PI); g.stroke(); };
    ring(-4.5, 7.5, fade(k.mark, 0.6)); ring(-4.5, 6, k.band); ring(-8.2, 0.9, k.band); ring(-0.6, 0.9, k.band);
    for (let i = -3; i <= 3; i++) { const x = i * 5, dy = 5.5 * Math.sqrt(1 - (x / (r + 1)) ** 2); b.needle(x - 2.3, y - 4.5 + dy, 0.7, 2.6, 1.8, 0, k.mark); b.needle(x + 2.3, y - 4.5 + dy, Math.PI - 0.7, 2.6, 1.8, 0, k.mark); }
    for (let i = -2; i <= 2; i++) b.blob(i * 6.2 + b.n(0.5), y + 9.5 - Math.abs(i) * 1.2, 1.1, 1.1, fade(k.band, 0.85));
    const sh = g.createLinearGradient(-r, y - r, r, y + r); sh.addColorStop(0.45, fade(k.dark, 0)); sh.addColorStop(1, fade(k.dark, 0.75)); g.fillStyle = sh; g.fillRect(-r, y - r, r * 2, r * 2);
    g.strokeStyle = fade(INK.antique, 0.4); g.lineWidth = 1.3; g.beginPath(); g.arc(0, y, r - 1.7, 0.5, 1.5); g.stroke(); // warm floor bounced into the shade
    g.restore();
    b.swipe(-7.6, y - 9.6, -0.72, 9, 3.6, '#fff6e2', 0.85); b.blob(-11.4, y - 4.2, 1.2, 1.7, 'rgba(255,246,226,.7)');
  },
  glass(g, b, k) {
    const r = 13, y = 17; PAINT.cap(g, b, 3.8);
    const m = g.createRadialGradient(-2, y - 3, 2, 0, y, r); m.addColorStop(0, fade(k.tint, 0.5)); m.addColorStop(0.62, fade(k.tint, 0.66)); m.addColorStop(0.88, fade(k.deep, 0.78)); m.addColorStop(1, fade(k.rim, 0.95));
    g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    for (let i = 0; i < 9; i++) { const t = b.between(0, 1.7); b.swipe(Math.cos(t) * 9.5, y + Math.sin(t) * 9.5, t + 1.57, 8, 3, k.deep, 0.2); }
    for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283 + 0.2; b.needle(0.6, y + 1.2, t, i % 2 ? 5 : 8, 1.5, 0, fade(k.star, 0.95)); } // a frost star, painted on the inside
    g.restore();
    g.strokeStyle = fade(k.rim, 0.95); g.lineWidth = 1; g.beginPath(); g.arc(0, y, r - 0.6, 0, 7); g.stroke();
    // the window, seen in the glass
    g.fillStyle = 'rgba(255,252,240,.92)'; g.beginPath(); g.moveTo(-9.4, y - 3.6); g.quadraticCurveTo(-8.4, y - 8, -4.6, y - 9.6); g.lineTo(-3.2, y - 6.2); g.quadraticCurveTo(-6, y - 5, -6.6, y - 2.2); g.fill();
    g.strokeStyle = fade(k.deep, 0.85); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-8, y - 6.8); g.lineTo(-4.8, y - 4.2); g.stroke();
    g.strokeStyle = 'rgba(255,252,240,.7)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); g.arc(0, y, r - 3, 0.5, 1.15); g.stroke();
  },
  long(g, b, k) {
    PAINT.cap(g, b, 3.4);
    const path = () => { g.beginPath(); g.moveTo(-3, 5.4); g.bezierCurveTo(-9, 8, -10.2, 17, -7.4, 22); g.bezierCurveTo(-5.2, 25, -5.4, 26, -6.4, 29); g.bezierCurveTo(-7, 39, -2.4, 46, -1, 52); g.lineTo(0, 56); g.lineTo(1, 52); g.bezierCurveTo(2.4, 46, 7, 39, 6.4, 29); g.bezierCurveTo(5.4, 26, 5.2, 25, 7.4, 22); g.bezierCurveTo(10.2, 17, 9, 8, 3, 5.4); g.closePath(); };
    g.fillStyle = k.base; path(); g.fill(); g.save(); path(); g.clip();
    for (let i = 0; i < 12; i++) b.swipe(b.between(3, 9), 6 + i * 4, 1.5, 9, 4, k.dark, 0.24);
    const ring = (y, w, col, d) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, y, 11, d || 2.6, 0, 0, Math.PI); g.stroke(); };
    ring(9.5, 1.3, k.b); ring(13.5, 4.4, k.a); ring(18, 1.3, k.b); ring(24, 2.6, k.b, 2);
    for (let i = 0; i < 4; i++) { const y = 31.5 + i * 4.6, w = 6.6 - i * 1.2; g.strokeStyle = i % 2 ? k.b : k.a; g.lineWidth = 2 - i * 0.2; g.beginPath(); g.moveTo(-w, y); g.lineTo(0, y + 3); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 6; i++) b.swipe(-4.2 + b.n(0.8), 9 + i * 6, 1.57, 7, 1.8, k.lit, 0.34);
    const sh = g.createLinearGradient(-8, 0, 9, 0); sh.addColorStop(0.5, fade(k.dark, 0)); sh.addColorStop(1, fade(k.dark, 0.7)); g.fillStyle = sh; g.fillRect(-11, 4, 22, 53);
    g.restore(); b.swipe(-5, 12, 1.35, 6, 1.7, '#fffaea', 0.9); b.swipe(-3.6, 33, 1.5, 6, 1.1, '#fffaea', 0.7);
    b.blob(0, 55.4, 1.3, 1.3, INK.brass);
  },
  feather(g, b, k) {
    const quill = t => [Math.sin(t * 2.5) * 2.9 - t * 1.4, 1 + t * 37];
    b.shape([[-1.6, 0.6], [1.6, 0.6], [1.3, 5], [-1.3, 5]], 0.1, INK.brass);
    for (const [pass, n, a] of [[0, 34, 0.95], [1, 26, 0.8], [2, 12, 0.85]]) for (let i = 0; i < n; i++) { // barbs, long and soft in the middle
      const t = 0.12 + 0.86 * (i / n), [x, y] = quill(t), side = i % 2 ? 1 : -1, len = 9.6 * Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.04) * Math.PI), 0.7) * (pass ? 0.8 : 1) * b.between(0.8, 1.05);
      const col = pass === 2 ? k.tip : pass ? (side > 0 ? k.shade : '#fffaf0') : side > 0 ? mix(k.base, k.shade, 0.45) : k.base;
      g.globalAlpha = a * (pass === 2 ? 0.3 + t * 0.6 : 1); b.needle(x, y, Math.PI / 2 - side * b.between(0.55, 0.85), len, pass ? 1 : 2.4, 1, col);
    }
    g.globalAlpha = 1; b.line([0, 0.2, 0.4, 0.6, 0.8, 1].map(t => quill(t * 0.97)), 1, k.rib);
  }
};

// ---- 05c_tree.js ----
// The painted tree. One sprite per bough, bent along the very points the physics uses, and a dark heart behind them.
const GREEN = { ink: '#17252a', navy: '#20353c', deep: '#24403a', pine: '#2c4a3d', mid: '#3f6753', teal: '#4c7772', sage: '#749089', moss: '#7c9360', sun: '#b9b577' };

class TreePaint {
  constructor(cfg, structure, res) {
    this.cfg = cfg; this.res = res;
    this.boughs = structure.branches.map((b, i) => { const xs = this.stations(b.length, Math.round(b.length / 15)), back = this.bough(b, i, 0, false), front = this.bough(b, i, 0, true); return { xs, back, front, backRows: back.extent(xs), frontRows: front.extent(xs), limb: null }; });
    this.heart = new Sprite(300, 452, 150, 446, res, 11, (g, b) => this.paintHeart(g, b)); this.cuts = Array.from({ length: 13 }, (_, q) => lerp(6, -446, q / 12)); this.heartCols = this.heart.extent(this.cuts, true);
    this.star = new Sprite(64, 64, 32, 32, res, 5, (g, b) => this.paintStar(g, b));
    this.stand = this.paintStand();
  }
  stations(L, n) { const out = []; for (let i = 0; i <= n; i++) out.push(lerp(-10, L + 14, i / n)); return out; }
  fallen(b, i) { const s = this.boughs[i]; return s.limb || (s.limb = this.bough(b, i, 0.2, false)); } // only painted if a branch ever breaks

  // A bough lies along +x from the trunk; needles hang below it in clumps that overlap like shingles.
  bough(br, i, from, front) {
    const L = br.length, stout = 0.8 + br.capacity / 420, sunny = br.side < 0 ? 1 : 0.45;
    return new Sprite(L + 26, 76, 11, 23, this.res, 100 + i * 7 + (front ? 3 : 0), (g, b) => {
      const span = u => lerp(39, 17, Math.pow(u, 0.8)) * stout, lean = u => lerp(1.22, 0.42, Math.pow(u, 0.85));
      if (front) { // sprays that cross over the wood, so it sits inside the needles
        for (let d = L - 6; d > 6; d -= 8 + b.r() * 7) for (let q = 0; q < 5; q++) { const u = d / L; b.needle(d + b.n(4), b.n(1.5) - 1, lean(u) + b.n(0.4) - (q > 2 ? 1.3 : 0), span(u) * b.between(0.35, 0.6), 2, 2, b.pick([GREEN.pine, GREEN.mid, GREEN.mid, GREEN.teal, b.r() < sunny * 0.6 ? GREEN.moss : GREEN.mid])); }
        return;
      }
      for (let q = -3; q <= 3; q++) b.needle(L - 4, 0, q * 0.17 + 0.1, 15 - Math.abs(q) * 1.6, 2.8, 1.5, b.pick([GREEN.pine, GREEN.mid, GREEN.deep]));
      let k = 0;
      for (let d = L - 5; d > L * from + 2; d -= 6.2 + b.r() * 4.6, k++) {
        const u = d / L, clump = 0.8 + 0.32 * Math.sin(k * 1.9 + i * 2.3) + b.n(0.12), len = span(u) * clump, a = lean(u);
        const spray = (n, cols, l, w, da, y0) => { for (let q = 0; q < n; q++) b.needle(d + b.n(5), y0 + b.n(2), a + b.n(0.5) + da, len * l * b.between(0.78, 1.12), w * b.between(0.8, 1.2), len * 0.12, b.pick(cols)); };
        spray(4, [GREEN.ink, GREEN.navy], 1.1, 5, 0.06, 1);
        spray(6, [GREEN.deep, GREEN.pine, GREEN.pine], 0.98, 4.8, 0, 0);
        spray(7, [GREEN.mid, GREEN.mid, GREEN.pine, GREEN.teal], 0.84, 3.8, -0.05, -1);
        for (let q = 0; q < 4; q++) b.needle(d + b.n(4), -0.5, -b.between(0.1, 0.95), b.between(7, 12) * lerp(1.15, 0.9, u) * stout, 2.4, 1.6, b.pick([GREEN.mid, GREEN.pine, GREEN.teal]));
        spray(sunny > 0.6 ? 4 : 3, sunny > 0.6 ? [GREEN.moss, GREEN.sage, GREEN.moss, GREEN.sun] : [GREEN.sage, GREEN.teal, GREEN.teal], 0.62, 2.1, -0.2, -2);
        for (let q = 0; q < 2; q++) if (b.r() < sunny * 0.8) b.needle(d + b.n(4), -2, -b.between(0.05, 0.7), b.between(7, 12), 1.9, 1, q ? GREEN.moss : GREEN.sun);
        if (b.r() < 0.5) { const s = d + b.n(4), e = len * 0.95; b.line([[s, 3], [s + Math.cos(a) * e * 0.6, 3 + Math.sin(a) * e * 0.6], [s + Math.cos(a) * e, 5 + Math.sin(a) * e]], 0.8, fade(GREEN.ink, 0.7)); } // loose pen line
      }
    });
  }

  // Trunk and inner foliage: cooler, darker and narrower than the working branches, so those always read in front.
  paintHeart(g, b) {
    this.paintTrunk(g, b, 0, 130);
    const wide = h => 9 + 84 * Math.pow(clamp((432 - h) / 330, 0, 1), 0.92);
    b.shape([[-54, -104], [54, -104], [40, -210], [24, -320], [8, -410], [-8, -410], [-24, -320], [-40, -210]], 3, GREEN.navy);
    for (let h = 100; h < 424; h += lerp(21, 13, h / 424)) {
      const w = wide(h) * (1 + b.n(0.09)), n = Math.round(w / 3.1), len = lerp(39, 17, h / 424);
      for (const [cols, l, thick, lift] of [[[GREEN.ink, GREEN.navy], 1.12, 5.6, 0], [[GREEN.navy, GREEN.deep, GREEN.deep], 0.95, 5, 4], [[GREEN.deep, GREEN.pine, GREEN.pine], 0.72, 3.6, 9]]) {
        const order = Array.from({ length: n }, (_, q) => lerp(1, -1, q / (n - 1))).sort((p, q) => Math.abs(q) - Math.abs(p));
        for (const u of order) { const x = u * w * 0.8 + b.n(3), a = Math.PI / 2 - u * 0.98 + b.n(0.22), sc = 1 + 0.2 * Math.sin(u * 9 + h); b.needle(x, -h - lift - (1 - u * u) * 7 + b.n(3), a, len * l * sc, thick * b.between(0.8, 1.2), 3, b.pick(cols)); }
      }
      for (let q = 0; q < n * 0.55; q++) { const u = b.n(1) * 0.9 - 0.16; if (Math.abs(u) > 1) continue; b.needle(u * w * 0.82, -h - 10 + b.n(6), Math.PI / 2 - u * 0.95 + b.n(0.2), len * b.between(0.35, 0.6), 1.8, 2, u < 0.05 ? b.pick([GREEN.mid, GREEN.mid, GREEN.teal, GREEN.moss]) : b.pick([GREEN.pine, GREEN.mid, '#33535c'])); }
      for (let q = 0; q < 3; q++) { const u = b.n(0.85), x = u * w * 0.8, a = Math.PI / 2 - u * 0.95; b.line([[x, -h], [x + Math.cos(a) * len * 0.5, -h + Math.sin(a) * len * 0.5], [x + Math.cos(a) * len, -h + Math.sin(a) * len + 2]], 0.8, fade(GREEN.ink, 0.8)); }
    }
    // the trunk, glimpsed through the needles, so every bough can be seen to join it
    const tw = h => lerp(7, 1.6, (h - 110) / 300); b.shape([[-tw(110), -110], [tw(110), -110], [tw(260), -260], [tw(408), -408], [-tw(408), -408], [-tw(260), -260]], 0.6, INK.wood);
    for (let i = 0; i < 70; i++) { const h = b.between(112, 400), u = b.n(0.85); b.swipe(u * tw(h), -h, Math.PI / 2 + b.n(0.1), b.between(8, 18), tw(h) * 0.26, u < 0 ? b.pick([INK.woodLit, '#7a5840']) : INK.bark, 0.7); }
    for (let h = 404; h > 112; h -= 4.6) { const s = b.r() < 0.5 ? -1 : 1, gap = Math.sin(h * 0.075) > 0.1 ? 0.5 : 1; for (let q = 0; q < 3 * gap; q++) b.needle(s * b.between(5, 13), -h - 6 + b.n(3), Math.PI / 2 + s * b.between(0.1, 0.55), b.between(12, 21), 3.2, 2, b.pick([GREEN.deep, GREEN.pine, GREEN.pine, s < 0 ? GREEN.mid : GREEN.navy])); }
    for (let q = 0; q < 26; q++) b.needle(b.n(4), -402 - q, -Math.PI / 2 + b.n(1.0), b.between(9, 18), 2.4, 3, b.pick([GREEN.pine, GREEN.mid, GREEN.deep, GREEN.moss]));
    // a short thread of unlit lamps, the only decoration that is not the player's
    for (const [h, s] of [[160, 1], [232, -1], [300, 1], [356, -1]]) { const w = wide(h) * 0.72; for (let q = 0; q <= 7; q++) { const u = q / 7 * 2 - 1, x = u * w * s, y = -h + (1 - u * u) * 13 + u * 5; b.blob(x, y, 1.5, 1.9, q % 3 ? '#c99a4e' : INK.antique, 0.08); } }
  }
  paintTrunk(g, b, lo, hi) {
    const w = y => lerp(11.5, 7, y / 130) + (y < 40 ? (40 - y) * 0.05 : 0);
    b.shape([[-w(lo), -lo], [w(lo), -lo], [w(hi), -hi], [-w(hi), -hi]], 0.7, INK.wood);
    for (let i = 0; i < 46; i++) { const y = b.between(lo + 4, hi), u = b.n(0.92); b.swipe(u * w(y), -y, Math.PI / 2 + b.n(0.12), b.between(8, 20), b.between(1, 2.6), u < -0.2 ? b.pick([INK.woodLit, '#7a5840']) : u > 0.25 ? INK.bark : b.pick([INK.wood, '#6a4a38', INK.bark]), 0.75); }
  }
  paintStar(g, b) { // cut from gilt card, points not quite even
    const at = [24, 21, 23, 20, 23.5], P = [], I = []; for (let i = 0; i < 5; i++) { const t = -Math.PI / 2 + i * 1.2566 + (i === 2 ? 0.05 : i === 4 ? -0.05 : 0); P.push([Math.cos(t) * at[i], Math.sin(t) * at[i]]); I.push([Math.cos(t + 0.628) * 9.4, Math.sin(t + 0.628) * 9.4]); }
    b.shape(P.flatMap((p, i) => [p, I[i]]), 0.3, '#d59a43');
    P.forEach((p, i) => { const l = I[(i + 4) % 5], r = I[i]; g.fillStyle = i < 1 || i > 3 ? '#f0c878' : '#dba550'; g.beginPath(); g.moveTo(0, 0); g.lineTo(l[0], l[1]); g.lineTo(p[0], p[1]); g.fill(); g.fillStyle = i > 0 && i < 4 ? '#a96d2c' : '#c98b3b'; g.beginPath(); g.moveTo(0, 0); g.lineTo(r[0], r[1]); g.lineTo(p[0], p[1]); g.fill(); });
    for (let i = 0; i < 16; i++) { const t = b.r() * 6.283, q = b.between(2, 12); b.swipe(Math.cos(t) * q, Math.sin(t) * q, t, 7, 1.4, i % 2 ? '#fbe3a6' : '#a96d2c', 0.35); }
  }
  paintStand() { // the wooden cross is exactly as wide as the footprint the balance is judged against
    const half = this.cfg.stand.halfWidth;
    return new Sprite(half * 2 + 24, 56, half + 12, 48, this.res, 21, (g, b) => {
      b.shape([[-half, -9], [half, -9], [half, 1], [half - 11, 1], [half - 14, -3], [-half + 14, -3], [-half + 11, 1], [-half, 1]], 0.4, INK.wood);
      for (let i = 0; i < 16; i++) b.swipe(b.n(half - 8), -6.4 + b.n(1.6), b.n(0.04), 18, 1.1, i % 2 ? INK.woodLit : INK.bark, 0.6);
      b.shape([[-19, -42], [19, -42], [15, -7], [-15, -7]], 0.4, INK.wine);
      g.save(); g.beginPath(); g.moveTo(-19, -42); g.lineTo(19, -42); g.lineTo(15, -7); g.lineTo(-15, -7); g.clip();
      for (let i = 0; i < 14; i++) b.swipe(b.between(3, 19), -24 + b.n(15), 1.6, 20, 4, INK.wineDeep, 0.28); for (let i = 0; i < 8; i++) b.swipe(b.between(-15, -5), -24 + b.n(13), 1.5, 17, 3, INK.wineLit, 0.35);
      for (let i = -3; i <= 3; i++) { b.needle(i * 5.4, -17, -Math.PI / 2 - 0.5, 6, 2, 0, INK.antique); b.needle(i * 5.4, -17, -Math.PI / 2 + 0.5, 6, 2, 0, INK.antique); }
      g.restore();
      b.shape([[-20.5, -44], [20.5, -44], [20, -37.500], [-20, -37.5]], 0.3, INK.gold); b.swipe(-9, -41.4, 0, 16, 2, INK.antique, 0.9); b.shape([[-16.4, -12], [16.4, -12], [16, -8], [-16, -8]], 0.3, INK.gold);
    });
  }
}

// ---- 05d_room.js ----
// The house around the tree, and the printed box lid under it. Both are painted once and only blitted after that.
const WALL = { base: '#cda681', shade: '#b48a69', deep: '#9a7059', lit: '#f2dcae', warm: '#e6c08c', blush: '#d69f78' };
const FLOOR = { y: -46, base: '#a5694a', lit: '#dc9f68', dark: '#7c4937', line: '#65392f' };

class RoomPaint {
  // reach: how far the room has to extend, in tree units, for the widest view a collapse asks for
  constructor(reach, res) {
    const { x, top, bottom } = reach;
    this.reach = reach;
    this.sprite = new Sprite(x * 2, top + bottom, x, top, res, 77, (g, b) => {
      this.wall(g, b, x, top); this.floor(g, b, x, bottom); this.sun(g, b);
      this.window(g, b, -372, 40); this.hearth(g, b, 372);
      this.picture(g, b, -156, -402); this.shelf(g, b, 160, -376);
      this.rug(g, b); this.presents(g, b);
      const v = g.createLinearGradient(0, -top, 0, -top + 200); v.addColorStop(0, fade(WALL.deep, 0.35)); v.addColorStop(1, fade(WALL.deep, 0)); g.fillStyle = v; g.fillRect(-x, -top, x * 2, 200);
      for (const k of [-1, 1]) { const e = g.createLinearGradient(k * 170, 0, k * Math.max(x, 420), 0); e.addColorStop(0, fade('#5f3a38', 0)); e.addColorStop(1, fade('#5f3a38', 0.42)); g.fillStyle = e; g.fillRect(k < 0 ? -x : 170, -top, x - 170, top + bottom); } // the room falls away into shade
    });
  }

  wall(g, b, x, top) { // trowelled plaster: big soft strokes, a few scuffs, no pattern
    g.fillStyle = WALL.base; g.fillRect(-x, -top, x * 2, top);
    const area = x * 2 * top;
    for (let i = 0; i < area / 1500; i++) { const px = b.n(x), py = -b.r() * top, far = Math.abs(px) / x; b.swipe(px, py, b.n(0.5) + (b.r() < 0.3 ? 1.5 : 0), b.between(34, 90), b.between(16, 34), b.pick([WALL.shade, WALL.blush, WALL.warm, WALL.base, far > 0.5 ? WALL.shade : WALL.warm]), 0.13); }
    for (let i = 0; i < area / 2600; i++) b.blob(b.n(x), -b.r() * top, b.between(0.4, 1.5), b.between(0.4, 1.1), b.r() < 0.6 ? fade(WALL.lit, 0.45) : fade(WALL.deep, 0.35), 0.2);
  }
  // Late sun through an arched window somewhere to the left. It is the only light, and the tree stands in it.
  sun(g, b) {
    const at = (u, v) => [-150 + u * 262 + v * 58, -520 + v * 452 + u * 40];
    const arch = grow => { const P = []; for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14; P.push(at(0.5 - (0.5 + grow) * Math.cos(t), 0.27 - (0.27 + grow * 0.6) * Math.sin(t))); } P.push(at(1 + grow, 1 + grow), at(-grow, 1 + grow)); return P; };
    g.save(); g.beginPath(); g.rect(-9999, -9999, 19998, 9999 + FLOOR.y - 15); g.clip();
    for (const [w, a] of [[0.09, 0.12], [0.05, 0.16], [0.02, 0.24]]) { g.globalAlpha = a; b.shape(arch(w), 1.6, WALL.lit); } g.globalAlpha = 1;
    b.shape(arch(0), 0.7); g.fillStyle = WALL.lit; g.fill(); g.clip();
    for (let i = 0; i < 190; i++) { const [x, y] = at(b.r(), b.r()); b.swipe(x, y, b.n(0.6), b.between(30, 70), b.between(12, 28), b.pick(['#f9e8c1', WALL.lit, WALL.warm, '#efcf9c', '#fbeecb']), 0.24); }
    for (let i = 0; i < 90; i++) { const [x, y] = at(b.r(), b.r()); b.blob(x, y, b.between(0.5, 1.6), b.between(0.4, 1.1), b.pick(['rgba(255,250,232,.7)', fade(WALL.shade, 0.4)]), 0.2); }
    g.globalAlpha = 0.8; const bar = (a, z, w) => { const P = at(...a), Q = at(...z), l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), nx = -(Q[1] - P[1]) / l * w / 2, ny = (Q[0] - P[0]) / l * w / 2; b.shape([[P[0] + nx, P[1] + ny], [Q[0] + nx, Q[1] + ny], [Q[0] - nx, Q[1] - ny], [P[0] - nx, P[1] - ny]], 0.5, '#d9b184'); }; // glazing bars
    bar([0.5, -0.1], [0.5, 1.1], 11); for (const v of [0.27, 0.53, 0.79]) bar([-0.05, v], [1.05, v], 9);
    g.restore();
    // the same light, spilled over the boards
    g.save(); g.beginPath(); g.rect(-9999, FLOOR.y, 19998, 9999); g.clip();
    for (const [u, w] of [[-74, 96], [40, 104]]) { const P = [[u, FLOOR.y], [u + w, FLOOR.y], [u + w * 1.32 + 74, 60], [u + 58, 60]]; g.globalAlpha = 0.5; b.shape(P, 1, FLOOR.lit); g.save(); g.clip(); for (let i = 0; i < 26; i++) b.swipe(b.between(u, u + w + 110), b.between(FLOOR.y, 50), b.n(0.05), 46, 5, b.pick(['#f0bd82', '#e8ab70']), 0.4); g.restore(); }
    g.restore();
  }
  floor(g, b, x, bottom) {
    const y0 = FLOOR.y; g.fillStyle = FLOOR.base; g.fillRect(-x, y0, x * 2, bottom - y0);
    for (let i = 0; i < x * (bottom - y0) / 190; i++) { const py = lerp(y0, bottom, Math.pow(b.r(), 0.8)); b.swipe(b.n(x), py, b.n(0.03), b.between(30, 90), lerp(2, 6, (py - y0) / (bottom - y0)), b.pick([FLOOR.dark, FLOOR.lit, '#b87a56', '#93583f', FLOOR.base]), 0.32); }
    for (let i = 0, y = y0 + 7; y < bottom; i++, y += 8 + i * 3.4) { b.line([[-x, y], [-x / 2, y + b.n(0.7)], [0, y], [x / 2, y + b.n(0.7)], [x, y]], 0.9, fade(FLOOR.line, 0.55)); for (let q = -x + b.r() * 120; q < x; q += b.between(90, 190)) b.line([[q, y], [q + (q > 0 ? 2 : -2), y + 8 + i * 3.4]], 0.9, fade(FLOOR.line, 0.5)); }
    g.fillStyle = '#e7cfa6'; g.fillRect(-x, y0 - 15, x * 2, 15); for (let i = 0; i < x / 7; i++) b.swipe(b.n(x), y0 - 8 + b.n(4), b.n(0.02), 60, 4, b.pick(['#f3e2bf', '#cfae82', '#dcc096']), 0.4);
    g.fillStyle = fade(FLOOR.line, 0.5); g.fillRect(-x, y0 - 1.4, x * 2, 1.8); g.fillStyle = fade(WALL.deep, 0.5); g.fillRect(-x, y0 - 15.8, x * 2, 1.2);
  }

  rug(g, b) {
    const ring = (rx, ry, col) => b.blob(0, 4, rx, ry, col, 0.006);
    b.blob(5, 7, 157, 20, fade(FLOOR.line, 0.5), 0.01); ring(154, 19, '#4f6b69'); ring(145, 17.4, INK.parchment); ring(139, 16.6, INK.teal); ring(116, 13.6, '#a9503c'); ring(108, 12.6, INK.parchment); ring(103, 12, '#587472');
    g.save(); g.beginPath(); g.ellipse(0, 4, 153, 18.8, 0, 0, 7); g.clip();
    for (let i = 0; i < 230; i++) { const t = b.r() * 6.283, q = Math.sqrt(b.r()); b.swipe(Math.cos(t) * q * 152, 4 + Math.sin(t) * q * 18.6, Math.atan2(Math.cos(t) * 18.6, -Math.sin(t) * 152), 13, 1.1, i % 2 ? '#dfe3d2' : '#33494a', 0.26); }
    for (let i = 0; i < 40; i++) { const t = i / 40 * 6.283; b.needle(Math.cos(t) * 128, 4 + Math.sin(t) * 15, t, 5, 2, 0, INK.antique); }
    g.restore();
    b.blob(6, 6, 78, 9.5, fade('#1d2a2c', 0.34), 0.03); b.blob(4, 4, 48, 6, fade('#1d2a2c', 0.4), 0.03);
  }

  parcel(g, b, x, y, w, h, col, tie, pattern) {
    const lit = mix(col, '#ffe9bd', 0.3), dim = mix(col, '#3a2030', 0.38), side = w * 0.2;
    b.blob(x + 5, y + 1, w * 0.62, 3.6, fade(FLOOR.line, 0.55), 0.03);
    b.shape([[x - w / 2, y - h], [x + w / 2 - side, y - h], [x + w / 2 - side, y], [x - w / 2, y]], 0.5, col); b.shape([[x + w / 2 - side, y - h], [x + w / 2, y - h - 1.5], [x + w / 2, y - 2], [x + w / 2 - side, y]], 0.4, dim);
    g.save(); g.beginPath(); g.rect(x - w / 2, y - h, w - side, h); g.clip();
    for (let i = 0; i < 9; i++) b.swipe(x + b.n(w / 2), y - b.r() * h, b.n(0.3), w * 0.5, 4.500, i % 2 ? lit : dim, 0.17);
    for (let i = 0; i < w * h / 70; i++) { const px = x + b.n(w / 2), py = y - b.r() * h; if (pattern === 'dot') b.blob(px, py, 1.3, 1.3, fade(tie, 0.75)); else if (pattern === 'sprig') { b.needle(px, py, -2, 4, 1.3, 0, fade(tie, 0.7)); b.needle(px, py, -1.1, 4, 1.3, 0, fade(tie, 0.7)); } }
    if (pattern === 'stripe') for (let q = x - w / 2 + 4; q < x + w / 2; q += 7) b.swipe(q, y - h / 2, 1.57, h, 2, tie, 0.55);
    g.restore();
    b.shape([[x - w / 2 - 1.5, y - h - 1], [x + w / 2 - side, y - h - 1], [x + w / 2 - side, y - h + 5], [x - w / 2 - 1.5, y - h + 5]], 0.3, lit); b.shape([[x + w / 2 - side, y - h - 1], [x + w / 2 + 1, y - h - 2.4], [x + w / 2 + 1, y - h + 3.6], [x + w / 2 - side, y - h + 5]], 0.3, dim);
    const c = x - side / 2; b.shape([[c - 2, y - h - 1], [c + 2, y - h - 1], [c + 2, y], [c - 2, y]], 0.2, tie);
    for (const s of [-1, 1]) { b.line([[c, y - h - 1], [c + s * 5, y - h - 10], [c + s * 12, y - h - 8], [c + s * 9, y - h - 2], [c, y - h - 1]], 2, tie); b.line([[c, y - h - 1], [c + s * 5, y - h + 3], [c + s * 8, y - h + 9]], 1.6, tie); } b.blob(c, y - h - 1.6, 2.2, 1.9, mix(tie, '#ffffff', 0.25));
  }
  presents(g, b) { // off to either side: the stand and the space under the branches stay clear
    const P = (...a) => this.parcel(g, b, ...a);
    P(-124, -14, 38, 44, '#5a7873', INK.antique, 'stripe'); P(-160, -12, 40, 30, '#a9503c', INK.parchment, 'sprig'); P(-96, -6, 32, 22, '#c99a55', INK.wine, 'dot');
    P(118, -14, 42, 34, INK.wine, INK.antique, 'sprig'); P(154, -13, 32, 47, '#c9824c', '#3f5f59', 'dot'); P(92, -5, 26, 19, '#86a09a', '#a9503c', 'stripe');
  }

  picture(g, b, x, y) {
    b.shape([[x - 24, y - 31], [x + 32, y - 28], [x + 33, y + 38], [x - 20, y + 38]], 1, fade(WALL.deep, 0.42));
    b.shape([[x - 27, y - 34], [x + 27, y - 34], [x + 27, y + 34], [x - 27, y + 34]], 0.5, '#6b4433'); b.shape([[x - 22, y - 29], [x + 22, y - 29], [x + 22, y + 29], [x - 22, y + 29]], 0.4, '#8aa09a');
    g.save(); g.beginPath(); g.rect(x - 22, y - 29, 44, 58); g.clip();
    for (let i = 0; i < 16; i++) b.swipe(x + b.n(22), y - 12 + b.n(18), b.n(0.2), 26, 6, b.pick(['#a5b7ab', '#7a928e', '#c6c9b0']), 0.4);
    b.blob(x + 8, y - 13, 5, 5, '#f0d9a4'); b.shape([[x - 24, y + 10], [x - 6, y + 4], [x + 12, y + 9], [x + 24, y + 5], [x + 24, y + 31], [x - 24, y + 31]], 0.6, '#efe6cf');
    for (const [tx, h] of [[-12, 20], [-3, 13], [13, 16]]) for (let q = 0; q < 14; q++) b.needle(x + tx, y + 12 - h * q / 14, 1.57 + (q % 2 ? 1 : -1) * 0.9, 3 + (14 - q) * 0.35, 1.5, 1, q % 3 ? '#38544c' : '#233832');
    g.restore(); for (const [x0, y0, a, l] of [[x, y - 31.5, 0, 52], [x - 24.5, y, 1.57, 62]]) b.swipe(x0, y0, a, l, 1.6, '#a87650', 0.8);
    b.line([[x - 14, y - 34], [x, y - 45], [x + 14, y - 34]], 0.9, '#6b4433');
  }
  shelf(g, b, x, y) {
    b.shape([[x - 32, y + 5], [x + 88, y + 5], [x + 84, y + 14], [x - 24, y + 14]], 0.8, fade(WALL.deep, 0.45));
    // three books, a candle, a sprig in a jar
    for (const [bx, w, h, c, a] of [[-29, 6, 27, '#a9503c', 0], [-22, 7, 31, '#5a7873', 0], [-14, 5.5, 25, '#c99a55', 0.09]]) { g.save(); g.translate(x + bx, y); g.rotate(a); b.shape([[0, -h], [w, -h], [w, 0], [0, 0]], 0.25, c); b.swipe(w * 0.3, -h / 2, 1.57, h * 0.9, 1.4, '#f3dcae', 0.35); g.fillStyle = INK.antique; g.fillRect(0.8, -h + 5, w - 1.6, 1); g.fillRect(0.8, -7, w - 1.6, 1); g.restore(); }
    b.shape([[x + 6, y - 15], [x + 11.500, y - 15], [x + 11.500, y], [x + 6, y]], 0.25, INK.parchment); b.needle(x + 8.7, y - 15, -1.57, 8, 3.4, 0, '#e9a94e'); b.blob(x + 8.7, y - 1, 6, 1.8, INK.gold);
    b.shape([[x + 20, y - 15], [x + 33, y - 15], [x + 31, y], [x + 22, y]], 0.4, '#7f9d98'); for (let i = 0; i < 26; i++) { const a = -1.57 + b.n(0.95); b.needle(x + 26.5, y - 14, a, b.between(14, 30), 2.6, 3, b.pick(['#38544c', '#5d7a5a', '#2b4038'])); } for (const [dx, dy] of [[-6, -27], [5, -31], [11, -22]]) b.blob(x + 26.5 + dx, y + dy, 2, 2, '#b8513a');
    b.shape([[x - 36, y], [x + 82, y], [x + 82, y + 6], [x - 36, y + 6]], 0.4, '#6d8b86'); b.swipe(x + 22, y + 1.4, 0, 108, 1.6, '#a9c0b4', 0.8); b.shape([[x - 22, y + 6], [x - 16, y + 6], [x - 16, y + 9], [x - 20, y + 16]], 0.2, '#4c6663');
  }
  window(g, b, x, dy) { // seen on wide screens, and when the view pulls back
    g.save(); g.translate(0, dy);
    const w = 62, base = -150, top = -420, arch = m => { const P = [[x - w - m, base + m]]; for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12; P.push([x - Math.cos(t) * (w + m), top + 40 - Math.sin(t) * (54 + m)]); } P.push([x + w + m, base + m]); return P; };
    b.shape(arch(16), 0.8, '#e3caa0'); b.shape(arch(9), 0.6, '#b98f69'); b.shape(arch(0), 0.4, '#b9c8bd');
    g.save(); b.shape(arch(0), 0.4); g.clip(); for (let i = 0; i < 60; i++) b.swipe(x + b.n(w), b.between(top - 20, base), b.n(0.3), 50, 16, b.pick(['#f6e6bd', '#dfe0c6', '#a7bcb4', '#fbf0cf']), 0.32);
    b.shape([[x - w, -205], [x - 10, -222], [x + w, -200], [x + w, base], [x - w, base]], 1, '#eee9d6'); for (let q = 0; q < 6; q++) for (let k = 0; k < 16; k++) b.needle(x - 52 + q * 21, -196 - k * (2.6 + q % 3), 1.57 + (k % 2 ? 0.9 : -0.9), 11 - k * 0.55, 2.4, 1, k % 3 ? '#5c7a73' : '#435f5a'); g.restore();
    b.line([[x, top - 14], [x, base]], 5, '#ead4ac'); for (const y of [-352, -285, -218]) b.line([[x - w, y], [x + w, y]], 4, '#ead4ac');
    b.shape([[x - w - 24, base + 8], [x + w + 24, base + 8], [x + w + 20, base + 20], [x - w - 20, base + 20]], 0.5, '#ead4ac'); b.shape([[x - w - 20, base + 20], [x + w + 20, base + 20], [x + w + 16, base + 26], [x - w - 16, base + 26]], 0.5, fade(WALL.deep, 0.6));
    for (const s of [-1, 1]) { b.shape([[x + s * 44, -482], [x + s * 104, -484], [x + s * 100, -98], [x + s * 78, -98], [x + s * 82, -250]], 1, '#8b4236'); g.save(); g.clip(); for (let i = 0; i < 26; i++) b.swipe(x + s * b.between(56, 102), b.between(-480, -70), 1.57 + s * 0.05, 130, 5, b.pick(['#b4614a', '#6c2f2c', '#a2503f']), 0.4); g.restore(); } b.line([[x - 116, -484], [x, -486], [x + 116, -484]], 5, INK.gold); g.restore();
  }
  hearth(g, b, x) {
    const y = FLOOR.y; b.shape([[x - 98, -238], [x + 98, -238], [x + 98, y], [x - 98, y]], 0.8, '#e2c79c'); for (let i = 0; i < 70; i++) b.swipe(x + b.n(96), b.between(-232, y), b.n(0.3), 34, 10, b.pick(['#f1ddb4', '#cda87c', '#d8b88a']), 0.35);
    const mouth = m => { const P = [[x - 56 - m, y]]; for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12; P.push([x - Math.cos(t) * (56 + m), -118 - Math.sin(t) * (52 + m)]); } P.push([x + 56 + m, y]); return P; };
    b.shape(mouth(15), 0.7, '#b98a68'); for (let i = 0; i <= 11; i++) { const t = Math.PI * i / 11; b.line([[x - Math.cos(t) * 57, -118 - Math.sin(t) * 53], [x - Math.cos(t) * 70, -118 - Math.sin(t) * 66]], 1.4, '#e9d3a8'); }
    b.shape(mouth(0), 0.5, '#33211f'); const glow = g.createRadialGradient(x, y - 12, 4, x, y - 12, 78); glow.addColorStop(0, 'rgba(238,150,72,.85)'); glow.addColorStop(1, 'rgba(238,150,72,0)'); g.save(); b.shape(mouth(0), 0.5); g.clip(); g.fillStyle = glow; g.fillRect(x - 80, y - 90, 160, 90);
    for (let i = 0; i < 26; i++) b.needle(x + b.n(26), y - 12, -1.57 + b.n(0.5), b.between(16, 42), 9, 0, b.pick(['#d9713a', '#eda04c', '#f6cf7c', '#b8472f'])); for (const [dx, a] of [[-8, 0.12], [10, -0.14]]) b.swipe(x + dx, y - 6, a, 62, 9, '#5b3a2b', 1); g.restore();
    b.shape([[x - 112, -250], [x + 112, -250], [x + 108, -234], [x - 108, -234]], 0.5, '#6d8b86'); b.swipe(x, -247, 0, 210, 2.4, '#a9c0b4', 0.8);
    for (let i = 0; i < 150; i++) { const u = b.n(1); b.needle(x + u * 104, -250 + (1 - u * u) * 10, 1.57 + b.n(1.4), b.between(8, 17), 2.6, 2, b.pick([GREEN.pine, GREEN.mid, GREEN.moss, GREEN.deep])); } for (let i = -4; i <= 4; i++) b.blob(x + i * 23, -243 + (1 - i * i / 16) * 8, 3.4, 3.4, i % 2 ? '#b54e37' : INK.antique);
    for (const [sx, c] of [[-66, '#a9503c'], [66, '#5a7873']]) { b.shape([[x + sx - 9, -232], [x + sx + 9, -232], [x + sx + 9, -198], [x + sx + 20, -186], [x + sx + 14, -178], [x + sx - 7, -188]], 0.6, c); b.shape([[x + sx - 11, -234], [x + sx + 11, -234], [x + sx + 11, -223], [x + sx - 11, -223]], 0.6, INK.parchment); }
  }
}

// The lid of the ornament box: one sheet of paper that carries everything the player reads and presses.
function paintLid(W, H, res, v) {
  return new Sprite(W, H, 0, 0, res, 31, (g, b) => {
    const { trayX: x, trayW: w, trayH: h, wide } = v, t = 14, r = wide ? 12 : 0, foot = wide ? t + h : H; // t: room above the lid for its shadow and the sprigs
    const sheet = () => { g.beginPath(); g.moveTo(x + r, t); g.arcTo(x + w, t, x + w, foot, r); g.arcTo(x + w, foot, x, foot, r); g.arcTo(x, foot, x, t, r); g.arcTo(x, t, x + w, t, r); g.closePath(); };
    const s = g.createLinearGradient(0, 0, 0, t); s.addColorStop(0, fade(INK.ink, 0)); s.addColorStop(1, fade(INK.ink, 0.34)); g.fillStyle = s; g.fillRect(x, 0, w, t);
    if (wide) { g.save(); g.shadowColor = fade(INK.ink, 0.45); g.shadowBlur = 18 * res; g.shadowOffsetY = 5 * res; g.fillStyle = INK.parchment; sheet(); g.fill(); g.restore(); }
    g.fillStyle = INK.parchment; sheet(); g.fill(); g.save(); sheet(); g.clip();
    for (let i = 0; i < w * h / 420; i++) b.swipe(x + b.r() * w, t + b.r() * h, b.n(0.12), b.between(30, 80), b.between(5, 14), b.pick([INK.paper, INK.paper, INK.paperDeep]), 0.13);
    if (!wide) { // the side of the box, in wrapping paper, runs on under the system controls
      const y = t + h; g.beginPath(); g.rect(x, y, w, H - y); g.clip(); g.fillStyle = INK.pine; g.fillRect(x, y, w, H - y); for (let i = 0; i < 50; i++) b.swipe(x + b.r() * w, y + b.r() * (H - y), b.n(0.1), 70, 16, i % 2 ? INK.pineDeep : '#31493d', 0.3);
      for (let row = 0, py = y + 22; py < H + 16; py += 25, row++) for (let px = v.ox % 50 - 50 + (row % 2) * 25; px < W + 30; px += 50) { for (const k of [-1, 1]) for (let q = 0; q < 4; q++) b.needle(px, py + 6 - q * 3.6, -Math.PI / 2 + k * 0.9, 6.5 - q, 1.7, 0, fade(GREEN.sage, 0.5)); b.line([[px, py + 9], [px, py - 7]], 0.9, fade(GREEN.sage, 0.5)); b.blob(px + 25, py, 1.5, 1.5, fade(INK.antique, 0.5)); }
      g.fillStyle = INK.vermilion; g.fillRect(x, y, w, 4); g.fillStyle = INK.gold; g.fillRect(x, y + 4, w, 1.2);
    }
    g.restore();
    // printed keyline with nipped corners
    const m = 7, n = 7, L = x + m, R = x + w - m, T = t + m, B = t + h - m; g.strokeStyle = INK.gold; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L + n, T); g.lineTo(R - n, T); g.arc(R, T, n, Math.PI, Math.PI / 2, true); g.lineTo(R, B - n); g.arc(R, B, n, -Math.PI / 2, Math.PI, true); g.lineTo(L + n, B); g.arc(L, B, n, 0, -Math.PI / 2, true); g.lineTo(L, T + n); g.arc(L, T, n, Math.PI / 2, 0, true); g.stroke();
    if (!wide) { g.fillStyle = INK.gold; g.fillRect(x, t, w, 1.6); }
  });
}

// ---- 05e_scene.js ----
// Puts the picture together, back to front: room, tree shadow, tree, ornaments, foreground, hand.
// Reads the run, never changes it. Its own state (this.held, this.flecks, this.look) is only ever seen, never played with.
class Art {
  constructor(cfg, structure) { this.cfg = cfg; this.proto = structure; this.view = null; this.key = ''; this.deals = 0; this.look = new WeakMap(); this.flecks = []; this.held = 0; this.last = 0; this.lag = 16; this.beat = 0; this.calm = 0; this.fine = 0; this.r = seeded(9); }

  layout(W, H, area, dpr) {
    const wide = W >= 620, tall = H - area.top - area.bottom, trayH = clamp(tall * 0.16, 104, 112), foot = wide ? Math.max(area.bottom, 18) : area.bottom, trayTop = H - foot - trayH;
    const side = W >= 700 && tall < 560, headH = side ? 6 : tall > 620 ? 84 : 72, floorY = trayTop - 26, room = floorY - area.top - headH;
    const scale = Math.min(W / 392, room / 460, 1.7), trayW = wide ? 560 : W, trayX = (W - trayW) / 2;
    this.view = { W, H, area, wide, side, trayTop, trayH, trayX, trayW, gaugeH: 34, floorY, headH, scale, ox: W / 2, zoom: 1, pan: 0, jolt: 0, pad: 20 };
    this.view.home = { x: trayX + this.view.pad + 30, y: trayTop + this.view.gaugeH };
    this.paint(Math.min(2, dpr || 1)); return this.view;
  }
  paint(dpr) { // sprites are only repainted when their size on screen changes
    const v = this.view, far = 0.62, res = v.scale * dpr, key = [v.W, v.H, v.scale, v.trayH, dpr].join();
    if (key === this.key) return; this.key = key; this.dpr = dpr; this.pose = null;
    if (this.res !== res) { this.res = res; this.tree = new TreePaint(this.cfg, this.proto, res); this.painted = {}; for (const t in LOOKS) this.painted[t] = LOOKS[t].map((k, i) => { const o = this.cfg.ornaments[t]; return new Sprite(o.halfW * 2 + 10, o.height + 10, o.halfW + 5, 4, Math.max(v.scale, 1.2) * dpr * 1.1, 300 + i, (g, b) => PAINT[t](g, b, k)); }); }
    const pan = Math.min(v.W * 0.34, v.scale * 134), reach = { x: Math.ceil((v.W / 2 + pan + 14) / v.scale / far), top: Math.ceil((v.floorY + 14) / v.scale / far), bottom: Math.ceil(((v.wide ? v.H : v.trayTop + 6) - v.floorY + 14) / v.scale / far) };
    this.room = new RoomPaint(reach, Math.min(res, Math.sqrt(6.5e6 / (reach.x * 2 * (reach.top + reach.bottom)))));
    this.lid = paintLid(v.W, v.H - v.trayTop + 14, dpr, v); this.sprig = this.paintSprig(dpr); this.shown = null;
  }
  paintSprig(dpr) { return new Sprite(96, 40, 8, 28, dpr, 63, (g, b) => { b.line([[-6, 6], [30, -2], [66, -9]], 2.4, INK.wood); for (let d = 66; d > -6; d -= 3) for (let q = 0; q < 3; q++) b.needle(d, 5 - d * 0.21, -0.2 + b.n(1) , b.between(9, 19) * (1 - d / 150), 2.4, 1.5, b.pick([GREEN.ink, GREEN.deep, GREEN.pine, GREEN.mid])); for (const [x, y] of [[8, -1], [15, 3], [14, -6]]) { b.blob(x, y, 3.6, 3.6, '#a5432f'); b.blob(x - 1, y - 1.2, 1, 0.9, '#f0b58c'); } }); }

  toWorld(x, y) { const v = this.view; return { x: (x - v.ox) / v.scale, y: (y - v.floorY) / v.scale }; }
  toScreen(x, y) { const v = this.view, k = v.scale * v.zoom; return { x: v.ox + v.pan + x * k, y: v.floorY + y * k }; }
  stage(g, game) { const v = this.view, k = v.scale * v.zoom, j = v.jolt; g.translate(v.ox + v.pan + Math.sin(game.time * 71) * j, v.floorY + Math.cos(game.time * 59) * j * 0.6); g.scale(k, k); }

  // ---- the room, on its own canvas: redrawn only while the view pulls back or shakes
  backdrop(g, game) {
    const v = this.view, now = [v.zoom.toFixed(4), v.pan.toFixed(1), v.jolt > 0.05 ? game.time : 0, this.key].join(); if (now === this.shown) return; this.shown = now;
    g.save(); this.stage(g, game || { time: 0 }); this.room.sprite.draw(g, 0, 0); g.restore();
    g.drawImage(this.lid.c, 0, v.trayTop - 14, v.W, v.H - v.trayTop + 14);
  }

  dealt() { this.deals++; }
  kind(type, item) { const n = item ? this.look.get(item) || 0 : this.deals; return (n * 7 + (n >> 2)) % LOOKS[type].length; }
  hung(item) { this.look.set(item, this.deals); }
  shed(bodies, i, n) { // needles knocked loose where a bough gives way
    const b = this.proto.branches[i]; for (let q = 0; q < n; q++) { const u = 0.1 + this.r() * this.r() * 0.9, p = bodies.branchPoint(i, b.length * u); this.flecks.push({ x: p.x, y: p.y + this.r() * 14, vx: (this.r() - 0.4) * 1.5 * b.side, vy: this.r() * -1.2, a: this.r() * 6, w: (this.r() - 0.5) * 0.3, l: 5 + this.r() * 7, c: q % 5 ? [GREEN.pine, GREEN.mid, GREEN.moss][q % 3] : INK.woodLit, life: 1.5 + this.r() * 0.6 }); }
  }
  tick(game) {
    const t = performance.now(); this.lag = lerp(this.lag, clamp(t - this.beat, 4, 80), 0.12); this.beat = t;
    const dt = clamp(game.time - this.last, 0, 0.05); this.last = game.time;
    this.held = lerp(this.held, game.drag ? 1 : 0, 1 - Math.exp(-dt * 16));
    for (const f of this.flecks) { f.vy = Math.min(2.6, f.vy + 6 * dt); f.vx *= 0.985; if (f.y < -1) { f.x += f.vx * dt * 60; f.y = Math.min(-1, f.y + f.vy * dt * 60); f.a += f.w * dt * 60; } f.life -= dt; } this.flecks = this.flecks.filter(f => f.life > 0);
  }

  scene(g, game) {
    const v = this.view, bodies = game.bodies, s = game.structure; this.tick(game);
    g.clearRect(0, 0, v.W, v.H); g.save(); g.beginPath(); g.rect(0, 0, v.W, v.trayTop); if (v.wide) { g.rect(0, v.trayTop, v.trayX, v.H); g.rect(v.trayX + v.trayW, v.trayTop, v.W, v.H); } g.clip(); this.stage(g, game);
    if (this.still(game)) { const k = v.scale * this.fine; g.drawImage(this.layer, -v.ox / v.scale, -v.floorY / v.scale, this.layer.width / k, this.layer.height / k); } else this.growing(g, game);
    for (const l of bodies.limbs) this.limb(g, l);
    const low = it => it.body.position.y > -30;
    for (const it of bodies.items) if (it.state === 'falling' && low(it)) this.body(g, it);
    this.tree.stand.draw(g, 0, 0);
    for (const it of bodies.items) if (it.state === 'hung') this.hook(g, it);
    if (game.glow > 0) this.lamps(g, game);
    if (game.drag) this.preview(g, game);
    for (const it of bodies.items) if (it.state === 'falling' && !low(it)) this.body(g, it);
    for (const h of bodies.shards) { g.globalAlpha = clamp(h.life * 2, 0, 1); g.fillStyle = h.r > 5 ? '#eef4ea' : '#86a9ab'; g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(h.x + Math.cos(h.a + i * 2.2) * h.r, h.y + Math.sin(h.a + i * 2.2) * h.r * 0.8); g.fill(); }
    g.lineCap = 'round'; g.lineWidth = 1.5; for (const f of this.flecks) { g.globalAlpha = clamp(f.life * 2.5, 0, 1); g.strokeStyle = f.c; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + Math.cos(f.a) * f.l, Math.min(-0.5, f.y + Math.sin(f.a) * f.l)); g.stroke(); }
    g.globalAlpha = 1; this.notes(g, game); g.restore();
    if (!v.wide) { this.sprig.draw(g, -4, v.trayTop - 4); g.save(); g.translate(v.W + 4, v.trayTop - 4); g.scale(-1, 1); this.sprig.draw(g, 0, 0); g.restore(); }
    this.hand(g, game);
  }

  // ---- tree
  growing(g, game) { this.shadow(g, game); this.heart(g, game.bodies); this.star(g, game.bodies, game.glow); for (let i = game.structure.branches.length - 1; i >= 0; i--) this.branch(g, game, i); }
  // Bending the whole tree is the dear part of a frame, and most of the time it hardly stirs. Keep the last painting of it,
  // and make a new one once any bough, hook or colour has shifted by more than a quarter of a unit. False while it falls.
  // On a phone that cannot keep up, paintings made mid-swing are coarser, and a sharp one follows as soon as it settles.
  still(game) {
    const v = this.view, { bodies, structure: s } = game; if (v.zoom < 0.999 || bodies.falling || typeof OffscreenCanvas === 'undefined') { this.pose = null; return false; }
    const now = [bodies.pose(0, -430).x, game.glow * 12]; s.branches.forEach((b, i) => { const p = bodies.branchPoint(i, b.length), m = bodies.branchPoint(i, b.length / 2), hot = Math.max(0, s.liveStress(b) - this.cfg.bands.significant); now.push(p.x, p.y, m.y, b.broken ? 99 : hot * 12, b.cracking ? b.cracking.t * 40 : 0); });
    for (const it of bodies.items) if (it.state === 'hung') now.push(it.body.position.x / 3, it.body.position.y / 3); // only their shadows are in here
    const moved = !this.pose || this.pose.length !== now.length || now.some((x, i) => Math.abs(x - this.pose[i]) > 0.25); this.calm = moved ? 0 : this.calm + 1;
    if (moved || (this.fine < this.dpr && this.calm > 6)) {
      const busy = moved && this.pose && this.lag > 24, d = this.fine = busy ? Math.min(this.dpr, 1.1) : this.dpr; this.pose = now; const w = Math.ceil(v.W * d), h = Math.ceil((v.floorY + 24) * d); if (!this.layer) this.layer = new OffscreenCanvas(w, h); if (this.layer.width !== w || this.layer.height !== h) { this.layer.width = w; this.layer.height = h; }
      const g = this.layer.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(d * v.scale, 0, 0, d * v.scale, d * v.ox, d * v.floorY); this.growing(g, game);
    }
    return true;
  }
  points(bodies, i, xs) { return xs.map(x => bodies.branchPoint(i, x)); }
  down(bodies, h) { const a = bodies.pose(0, -h - 1), b = bodies.pose(0, -h + 1), l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; }
  // what the sun throws on the wall behind: one silhouette taken from the same points, so it sways, sags and falls with the tree
  shadow(g, game) {
    const { bodies, structure: s } = game, up = 1 - clamp((Math.abs(bodies.lean) - 0.5) / 0.6, 0, 1); if (!up) return;
    const blob = pts => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }); if (a < 0) pts.reverse(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); };
    g.save(); g.translate(30, 17); g.fillStyle = fade('#7d4f4a', 0.26 * up); g.beginPath();
    const L = [], R = []; for (let h = 92; h <= 440; h += 12) { const w = (9 + 80 * clamp((432 - h) / 330, 0, 1)) * (h / 12 % 2 ? 0.86 : 1.06); L.push(bodies.pose(-w, -h)); R.push(bodies.pose(w, -h)); } blob(L.concat(R.reverse()));
    s.branches.forEach((b, i) => { if (b.broken) return; const T = [], B = []; for (let q = 0; q <= 11; q++) { const p = bodies.branchPoint(i, b.length * q / 11 + 3), u = q / 11; T.push({ x: p.x, y: p.y - 7 * (1 - u * u) }); B.push({ x: p.x, y: p.y + 30 * Math.pow(1 - u * u, 0.7) * (q % 2 ? 1.1 : 0.82) + 0.5 }); } blob(T.concat(B.reverse())); });
    for (const it of bodies.items) if (it.state === 'hung') { const p = it.body.position, o = this.cfg.ornaments[it.type]; g.moveTo(p.x + o.halfW, p.y); g.ellipse(p.x, p.y, o.halfW, o.height * 0.46, 0, 0, 6.283); }
    g.fill(); g.restore();
  }
  heart(g, bodies) { // the dark middle, bent up the trunk in short lengths, each half on its own so a felled tree lies flat
    const s = this.tree.heart, cuts = this.tree.cuts, W = 150, more = 0.7;
    for (let q = 0; q < cuts.length - 1; q++) {
      const y0 = cuts[q], y1 = cuts[q + 1], P = bodies.pose(0, y0), Q = bodies.pose(0, y1), dy = y0 - y1, ym = (y0 + y1) / 2, C = bodies.pose(0, ym), [from, to] = this.tree.heartCols[q];
      for (const k of [-1, 1]) {
        const E = bodies.pose(k * W, ym), l = k < 0 ? from : -more, w = (k < 0 ? 0 : to) - l; g.save(); g.transform((E.x - C.x) / W * k, (E.y - C.y) / W * k, (P.x - Q.x) / dy, (P.y - Q.y) / dy, Q.x, Q.y);
        g.drawImage(s.c, (l + s.ox) * s.res, (y1 + s.oy) * s.res, w * s.res, (dy + more) * s.res, l, 0, w, dy + more); g.restore();
      }
    }
  }
  taper(g, pts, w0, w1) {
    const n = pts.length, up = [], dn = [];
    for (let q = 0; q < n; q++) { const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = lerp(w0, w1, q / (n - 1)) / 2, nx = -(b.y - a.y) / l * w, ny = (b.x - a.x) / l * w; up.push([pts[q].x + nx, pts[q].y + ny]); dn.push([pts[q].x - nx, pts[q].y - ny]); }
    g.beginPath(); for (const p of up) g.lineTo(p[0], p[1]); for (const p of dn.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  }
  branch(g, game, i) {
    const b = game.structure.branches[i], { bodies } = game, thick = 3.4 + b.capacity / 13, S = this.tree.boughs[i], end = b.broken ? b.length * 0.16 : b.length;
    const wood = []; for (let q = 0; q <= 10; q++) wood.push(bodies.branchPoint(i, end * q / 10));
    // the nearer it is to failing, the redder the wood: the same live stress that breaks it
    const heat = b.broken ? 0 : clamp((game.structure.liveStress(b) - this.cfg.bands.significant) / (this.cfg.bands.fail - this.cfg.bands.significant), 0, 1);
    const down = this.down(bodies, b.height), pts = b.broken ? null : this.points(bodies, i, S.xs);
    if (pts) S.back.bend(g, pts, S.xs, down, S.backRows);
    g.fillStyle = INK.bark; this.taper(g, wood, thick + 1.6, b.broken ? thick : 2.6); g.beginPath(); g.arc(wood[0].x, wood[0].y, thick * 0.62, 0, 7); g.fill();
    g.fillStyle = mix(INK.wood, '#b0412c', heat * 0.85); this.taper(g, wood, thick, b.broken ? thick * 0.9 : 1.8);
    g.fillStyle = mix(INK.woodLit, '#e58a5e', heat); this.taper(g, wood.map(p => ({ x: p.x, y: p.y - thick * 0.2 })), thick * 0.34, 0.7);
    if (pts) S.front.bend(g, pts, S.xs, down, S.frontRows);
    if (b.broken) { const p = wood[10]; this.splinter(g, p.x, p.y, b.side, thick); }
    else if (heat > 0.15) this.strain(g, game, i, thick, heat);
  }
  strain(g, game, i, w, heat) { // pale fibres opening along the top of the wood, then the crack itself
    const b = game.structure.branches[i], open = b.cracking ? b.cracking.t / b.cracking.of : 0; g.strokeStyle = '#f6dcae'; g.lineCap = 'round';
    for (let q = 0; q < 1 + Math.floor(heat * 3.99); q++) { const a = game.bodies.branchPoint(i, b.length * (0.16 + q * 0.075)), k = (q ? 0.55 : 1) * (0.5 + heat * 0.5); g.lineWidth = 1.1 + (q ? 0 : open * 3.4); g.beginPath(); g.moveTo(a.x - 1.6, a.y - w * 0.56); g.lineTo(a.x + 2 * k, a.y - w * 0.12); g.lineTo(a.x - 1.4 * k, a.y + w * (0.1 + (q ? 0 : open * 0.5)) * k); g.stroke(); }
  }
  splinter(g, x, y, side, w) { for (const [c, k] of [['#b98554', 1.15], ['#edcf9c', 0.85]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - side, y - w * 0.5); g.lineTo(x + side * 9 * k, y - w * 0.36); g.lineTo(x + side * 3 * k, y - w * 0.12); g.lineTo(x + side * 12 * k, y + w * 0.08); g.lineTo(x + side * 3.5 * k, y + w * 0.2); g.lineTo(x + side * 7 * k, y + w * 0.42); g.lineTo(x - side, y + w * 0.5); g.fill(); } }
  limb(g, l) {
    const b = this.proto.branches[l.index], p = l.body.position, s = this.tree.fallen(b, l.index), from = b.length * 0.16, k = l.len / (b.length - from), w = 3.4 + b.capacity / 13;
    g.save(); g.translate(p.x, p.y); g.rotate(l.body.angle); if (b.side < 0) g.scale(1, -1); g.translate(-l.len / 2, 0);
    g.save(); g.scale(k, 1); s.draw(g, -from, 0); g.restore();
    g.fillStyle = INK.wood; this.taper(g, [{ x: 0, y: 0 }, { x: l.len / 2, y: 1 }, { x: l.len, y: 0 }], w, 1.8); g.fillStyle = INK.woodLit; this.taper(g, [{ x: 0, y: -w * 0.2 }, { x: l.len, y: 0 }], w * 0.34, 0.6);
    this.splinter(g, 0, 0, -1, w); g.restore();
  }
  star(g, bodies, glow) {
    const p = bodies.pose(0, -this.cfg.topperHeight + 2), a = Math.atan2(p.x, -p.y); g.save(); g.translate(p.x, p.y); g.rotate(a * 1.3 + 0.05);
    if (glow > 0) { const h = g.createRadialGradient(0, 0, 4, 0, 0, 62); h.addColorStop(0, `rgba(255,232,166,${0.7 * glow})`); h.addColorStop(1, 'rgba(255,232,166,0)'); g.fillStyle = h; g.fillRect(-62, -62, 124, 124); }
    this.tree.star.draw(g, 0, 0); g.restore();
  }
  lamps(g, game) { // banked: lamps come on up the tree
    game.structure.branches.forEach((b, i) => { if (b.broken) return; for (let d = 14, q = 0; d < b.length; d += 17, q++) { const on = clamp(game.glow * 3 - b.height / 200 - q * 0.06, 0, 1); if (!on) continue; const p = game.bodies.branchPoint(i, d), y = p.y + 4 + (q % 2) * 7; g.globalAlpha = on * 0.3; g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(p.x, y, 7.5, 0, 7); g.fill(); g.globalAlpha = on; g.fillStyle = '#fff1c4'; g.beginPath(); g.ellipse(p.x, y, 1.9, 2.5, 0, 0, 7); g.fill(); } });
    g.globalAlpha = 1;
  }

  // ---- ornaments
  ornament(g, type, kind) { this.painted[type][kind].draw(g, 0, 0); }
  hook(g, it) {
    const a = it.hook, o = this.cfg.ornaments[it.type], p = it.body.position, t = it.body.angle, tx = p.x + Math.sin(t) * o.height / 2, ty = p.y - Math.cos(t) * o.height / 2;
    g.fillStyle = 'rgba(14,24,26,.34)'; g.beginPath(); g.ellipse(p.x + 5, p.y + 6, o.halfW * 0.98, o.height * 0.44, t, 0, 7); g.fill();
    g.strokeStyle = INK.antique; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a.x, a.y - 3); g.lineTo(tx, ty + 1); g.stroke();
    this.body(g, it);
  }
  body(g, it) { const p = it.body.position, o = this.cfg.ornaments[it.type], k = 1 + 0.08 * (1 - clamp(it.age / 0.18, 0, 1)); g.save(); g.translate(p.x, p.y); g.rotate(it.body.angle); g.translate(0, -o.height / 2); g.scale(k, k); this.ornament(g, it.type, this.kind(it.type, it)); g.restore(); }

  // ---- dragging: open hooks, then the chosen one with its branch drawn where it will come to rest
  preview(g, game) {
    const d = game.drag, st = game.structure, kind = this.kind(d.type);
    st.branches.forEach((b, i) => { if (!b.broken) for (let q = 0; q < b.slots; q++) if (d.open[i][q]) { const p = game.bodies.branchPoint(i, b.reach[q]); g.fillStyle = INK.paper; g.strokeStyle = GREEN.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 3.5, 0, 7); g.fill(); g.stroke(); } });
    if (!d.spot) return;
    const { i, slot, f } = d.spot, b = st.branches[i], col = RISK[f.band], shown = Math.min(f.stress, this.cfg.bands.critical + 0.04);
    // Past 90% it always draws the same: red means "work it out yourself".
    const ghost = []; for (let q = 0; q <= 14; q++) { const w = st.point(b, b.length * q / 14, shown); ghost.push(game.bodies.pose(w.x, w.y)); }
    const trace = () => { g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke(); };
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = fade(INK.paper, 0.94); g.lineWidth = 7.5; trace();
    g.strokeStyle = RISK[f.branchBand]; g.lineWidth = 4; g.setLineDash(f.branchBand === 2 ? [3, 6] : f.branchBand === 1 ? [10, 6] : []); trace(); g.setLineDash([]);
    const w = st.point(b, b.reach[slot], shown), p = game.bodies.pose(w.x, w.y), k = 1 + this.held * 0.08, o = this.cfg.ornaments[d.type];
    g.fillStyle = 'rgba(14,24,26,.28)'; g.beginPath(); g.ellipse(p.x + 9, p.y + 13 + o.height / 2, o.halfW, o.height * 0.45, 0, 0, 7); g.fill();
    g.save(); g.translate(p.x, p.y + 3); g.rotate(Math.sin(game.time * 5) * 0.05 + (f.band === 2 ? Math.sin(game.time * 38) * 0.05 : 0)); g.scale(k, k); this.ornament(g, d.type, kind); g.restore();
    // load dial
    const arc = (r, lw, c, a) => { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + a); g.stroke(); };
    g.fillStyle = INK.paper; g.beginPath(); g.arc(p.x, p.y, 13.5, 0, 7); g.fill(); arc(10, 4.5, fade(INK.ink, 0.16), 6.283); arc(10, 4.5, col, 6.283 * (f.band === 2 ? 1 : clamp(Math.max(f.stress, f.balance.ratio), 0.06, 0.9)));
    if (f.band === 2) { g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, 7.2, 0, 7); g.fill(); g.fillStyle = INK.paper; g.fillRect(p.x - 1.2, p.y - 4.5, 2.4, 5.5); g.fillRect(p.x - 1.2, p.y + 2.4, 2.4, 2.2); }
  }
  hand(g, game) { // the ornament waiting on the box lid, or under the finger
    const v = this.view, type = game.current; if (!type || !game.live) return;
    const d = game.drag, o = this.cfg.ornaments[type], kind = this.kind(type);
    if (d) {
      if (d.spot) return; const k = v.scale * (1 + this.held * 0.08);
      g.save(); g.translate(d.x, d.y); g.rotate(d.swing); g.scale(k, k); g.fillStyle = `rgba(44,28,32,${0.2 * this.held})`; g.beginPath(); g.ellipse(4 + 7 * this.held, o.height * 0.55 + 12 * this.held, o.halfW, o.height * 0.42, 0, 0, 7); g.fill(); this.ornament(g, type, kind); g.restore(); return;
    }
    const h = game.home, box = v.trayH - v.gaugeH - 15, fit = Math.min(1.3, box / (o.height + 3)), k = lerp(fit, v.scale, h.t), sit = (box - o.height * fit) / 2 * (1 - h.t);
    g.save(); g.translate(h.x, h.y + sit + (1 - game.arrive) * -12); g.globalAlpha = clamp(game.arrive * 1.5, 0, 1); g.rotate(Math.sin(game.time * 2.1) * 0.045 + game.homeSwing); g.scale(k, k);
    g.fillStyle = 'rgba(86,49,58,.16)'; g.beginPath(); g.ellipse(4, o.height * 0.55 + 3, o.halfW, o.height * 0.42, 0, 0, 7); g.fill(); this.ornament(g, type, kind); g.restore(); g.globalAlpha = 1;
    if (game.demo > 0) this.demo(g, game, type, kind);
  }
  demo(g, game, type, kind) { // first run only: the ornament shows the gesture itself
    const v = this.view, u = (game.demo % 2.6) / 2.6, t = clamp((u - 0.12) / 0.55, 0, 1), e = t * t * (3 - 2 * t), to = game.bodies.branchPoint(3, 52), q = this.toScreen(to.x, to.y), h = v.home, mx = (h.x + q.x) / 2 - 60, my = (h.y + q.y) / 2;
    const at = s => [(1 - s) * (1 - s) * h.x + 2 * (1 - s) * s * mx + s * s * q.x, (1 - s) * (1 - s) * h.y + 2 * (1 - s) * s * my + s * s * q.y], p = at(e), k = v.scale;
    g.lineCap = 'round'; g.setLineDash([1, 9]); for (const [w, c] of [[5, INK.wineDeep], [2.6, INK.paper]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20)); g.stroke(); } g.setLineDash([]);
    g.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1; g.save(); g.translate(p[0], p[1]); g.scale(k, k); this.ornament(g, type, kind); g.restore();
    g.fillStyle = fade(INK.paper, 0.4); g.strokeStyle = INK.paper; g.lineWidth = 2.2; g.beginPath(); g.arc(p[0], p[1] + 44 * k, t > 0 && t < 1 ? 12 : 16, 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  notes(g, game) { // figures in the serif, words in the caps; every outline goes down before any letter
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = INK.paper; g.lineWidth = 5.5;
    const half = this.view.W / 2 / (this.view.scale * this.view.zoom), CAPS = '"Bebas Neue", Impact, sans-serif', SERIF = '"DM Serif Display", Georgia, serif';
    const laid = game.notes.map(n => {
      const size = n.size || 19, runs = /^[+\u2212]/.test(n.text) ? [[n.text[0], `${size + 3}px ${CAPS}`], [n.text.slice(1), `${size + 1}px ${SERIF}`]] : [[n.text, `${size}px ${CAPS}`]];
      let w = 0; const at = runs.map(([t, f]) => { g.font = f; const x = w; w += g.measureText(t).width + 1; return [t, f, x]; }), x0 = clamp(n.x, -half + w / 2 + 8, half - w / 2 - 8) - w / 2;
      return { n, at, x0, y: n.y - 26 * (1 - Math.pow(1 - clamp(n.age / 0.5, 0, 1), 3)), a: clamp((n.life - n.age) * 3, 0, 1) };
    });
    for (const pass of ['strokeText', 'fillText']) for (const { n, at, x0, y, a } of laid) { g.globalAlpha = a; g.fillStyle = n.color; for (const [t, f, x] of at) { g.font = f; g[pass](t, x0 + x, y); } }
    g.globalAlpha = 1;
  }
}

// ---- 06_game.js ----
// One run, as a state machine: ready -> (drag) -> settling -> ready ... -> toppling | banked | lost.
// It owns the rules and tells the outside world what happened through `on`.
class Run {
  constructor(cfg, seed, on, tune) {
    this.cfg = cfg; this.on = on; this.tune = tune || {};
    this.structure = new Structure(cfg);
    this.supply = new Supply(cfg, seed);
    this.bodies = new Bodies(cfg, this.structure, {
      clink: (a, b, v) => { if (v > 0.9) on.clink(a.type === 'glass' || b.type === 'glass' ? 'glass' : 'other', v); },
      shatter: (it, p) => { on.shatter(); this.note(p.x, p.y, 'SMASH', INK.iceDeep, 16); },
      loose: it => this.loosen(it),
      knock: it => on.knock(it), land: (it, v) => on.land(it, v), thud: v => on.thud(v),
      brush: (i, add) => on.brush(i, add), crash: () => { on.crash(); this.wait = 1.0; }
    });
    this.state = 'ready'; this.time = 0; this.score = 0; this.placed = 0; this.hungTotal = 0; this.drag = null; this.pending = null;
    this.notes = []; this.pointer = 0; this.pointerV = 0; this.glow = 0; this.arrive = 0; this.homeSwing = 0; this.home = { x: 0, y: 0, t: 0 };
    this.demo = 0; this.wantBank = false; this.wait = 0; this.cause = null; this.snaps = 0; this.lastCreak = 0; this.levels = this.structure.branches.map(() => 0);
    this.current = null; this.deal();
  }
  destroy() { this.bodies.destroy(); }

  get multiplier() { return multiplierFor(this.cfg, this.placed); }
  get live() { return this.state === 'ready' || this.state === 'settling'; }
  note(x, y, text, color, size, life) { this.notes.push({ x, y, text, color, size, age: 0, life: life || 1.5 }); }

  deal() {
    this.current = this.supply.next(this.structure, this.hungTotal); this.arrive = 0;
    if (!this.current) { // not even a feather would hold: the run ends itself, with a prize if the tree is whole
      if (!this.snaps) { this.score += this.cfg.bonus.fullTree; this.note(0, -300, 'FULL TREE +' + this.cfg.bonus.fullTree, INK.gold, 30, 3); }
      if (this.score > 0) this.finish('full'); else { this.cause = { bare: true }; this.state = 'lost'; this.on.lost(0, this.cause); }
      return;
    }
    this.on.dealt(this.current);
  }

  // ---- player intents
  pickUp(x, y) {
    if (this.state !== 'ready' || !this.current || this.drag) return false;
    const t = this.current;
    this.drag = { type: t, x, y, vx: 0, swing: 0, spot: null, open: this.structure.branches.map(b => b.reach.map((_, i) => this.structure.fits(b, i, t))) };
    this.demo = 0; this.on.picked(t); return true;
  }
  // hook: where the ornament's hook is, in world units
  dragTo(x, y, hook, dx) {
    const d = this.drag; if (!d) return;
    d.x = x; d.y = y; d.vx = lerp(d.vx, dx, 0.35);
    let best = null, near = 36;
    this.structure.branches.forEach((b, i) => { for (let q = 0; q < b.slots; q++) { if (!d.open[i][q]) continue; const p = this.bodies.branchPoint(i, b.reach[q]); let dist = Math.hypot(p.x - hook.x, (p.y - hook.y) * 0.9); if (d.spot && d.spot.i === i && d.spot.slot === q) dist -= 6; if (dist < near) { near = dist; best = { i, slot: q }; } } });
    if (best && !(d.spot && d.spot.i === best.i && d.spot.slot === best.slot)) { best.f = this.structure.forecast(this.structure.branches[best.i], best.slot, d.type); this.on.aimed(best.f); d.spot = best; }
    else if (!best) d.spot = null;
  }
  release() {
    const d = this.drag; if (!d) return; this.drag = null;
    if (!d.spot || this.state !== 'ready') { this.on.returned(); this.home.from = { x: d.x, y: d.y }; return; }
    const { i, slot, f } = d.spot, b = this.structure.branches[i], before = this.structure.balance().ratio;
    const item = this.bodies.add(d.type, b, slot, this.bodies.branchPoint(i, b.reach[slot]), d.vx * 0.12, 1);
    this.structure.shakeFrom(b, item.weight);
    this.current = null; this.state = 'settling';
    this.pending = { item, f, before, i, t: 0, need: [this.cfg.settle.safe, this.cfg.settle.risky, this.cfg.settle.critical][f.band] };
    this.on.hung(item, f, this.placed);
  }
  loosen(it) { if (this.state === 'toppling' || !it.points) return; this.score -= it.points; this.placed--; this.shed = (this.shed || 0) + it.points; it.points = 0; this.on.shed(this.score); }
  cancel() { if (this.drag) { this.home.from = { x: this.drag.x, y: this.drag.y }; this.drag = null; this.on.returned(); } }
  bank() { if (this.score <= 0 || !this.live) return; if (this.state === 'settling') { this.wantBank = true; return; } this.cancel(); this.finish('bank'); }
  finish(how) { this.drag = null; this.state = 'banked'; this.how = how; this.on.banked(this.score, how); }

  // ---- consequences
  step(ms) {
    const dt = ms / 1000; this.time += dt; this.arrive = Math.min(1, this.arrive + dt * 4.5); if (this.demo > 0) this.demo += dt;
    if (this.drag) this.drag.swing = lerp(this.drag.swing, clamp(-this.drag.vx * 0.03, -0.5, 0.5), 0.15), this.drag.vx *= 0.9;
    this.bodies.step(ms);
    const bal = this.structure.balance(), px = this.bodies.falling ? 99 * this.bodies.fallSide : bal.comX;
    this.pointerV += ((px - this.pointer) * 60 - this.pointerV * 7) * dt; this.pointer += this.pointerV * dt;
    for (const n of this.notes) n.age += dt; this.notes = this.notes.filter(n => n.age < n.life);
    if (this.state === 'banked') { this.glow = Math.min(1, this.glow + dt * 0.9); this.structure.settle(dt); return; }
    if (this.state === 'toppling') { if (this.bodies.down) { this.wait -= dt; if (this.wait <= 0) { this.state = 'lost'; this.on.lost(this.score, this.cause); } } return; }
    if (this.state === 'lost') return;
    this.watchBranches(dt);
    this.structure.settle(dt);
    if (this.structure.balance().ratio >= 1) return this.topple();
    if (this.structure.branches.every(b => b.broken)) { this.cause = this.cause || {}; this.cause.bare = true; this.state = 'toppling'; this.bodies.down = true; this.wait = 1.4; return; }
    if (this.state === 'settling') this.watchSettling(dt);
  }

  watchBranches(dt) {
    const S = this.structure, B = this.cfg.bands;
    S.branches.forEach((b, i) => {
      if (b.broken) return;
      const stress = S.stress(b), live = S.liveStress(b);
      const level = stress >= B.critical ? 3 : stress >= B.significant ? 2 : stress >= B.mild ? 1 : 0;
      if (level > this.levels[i]) this.on.strained(stress, level); this.levels[i] = level;
      if (!b.cracking && live > B.fail) {
        const own = stress > B.fail;
        b.cracking = { t: 0, of: own ? this.cfg.shake.crackOwn : this.cfg.shake.crackShaken, own, stress, live, struck: b.shake > 0.12 };
        this.on.cracking(b);
      }
      if (b.cracking && (b.cracking.t += dt) >= b.cracking.of) this.snap(i);
    });
  }
  snap(i) {
    const b = this.structure.branches[i], c = b.cracking, before = this.structure.balance().ratio, p = this.bodies.branchPoint(i, b.length * 0.45);
    b.cracking = null; this.snaps++;
    this.shed = 0; const lost = this.bodies.snap(i), cost = this.shed;
    const why = { kind: c.own ? 'overload' : c.struck ? 'struck' : 'shaken', percent: Math.round((c.own ? c.stress : c.live) * 100), side: b.side, fell: lost.length, before };
    this.cause = Object.assign(this.cause || { first: why }, { last: why });
    this.note(p.x, p.y - 8, why.percent + '% LOAD', RISK[2], 24, 1.9);
    if (why.kind !== 'overload') this.note(p.x, p.y + 12, why.kind === 'struck' ? 'HIT' : 'SHAKEN LOOSE', RISK[2], 15, 1.9);
    if (cost) this.note(p.x, p.y + (why.kind === 'overload' ? 14 : 30), '\u2212' + cost, INK.burgundy, 20, 1.9);
    this.on.snapped(b, lost.length, why);
  }
  topple() {
    const bal = this.structure.balance(); this.drag = null; this.current = null; this.state = 'toppling';
    const snap = this.cause && this.cause.last; this.cause = Object.assign(this.cause || {}, { topple: true, side: bal.side, afterSnap: !!snap && snap.fell > 0 && this.pending && this.structure.branches.some(b => b.broken) });
    this.bodies.topple(bal.side); this.on.toppled(bal.side);
  }
  watchSettling(dt) {
    const p = this.pending; p.t += dt;
    if (p.t < p.need || this.structure.branches.some(b => b.cracking)) return;
    if (this.bodies.busy() && p.t < 3.2) return;
    this.pending = null; this.state = 'ready';
    if (p.item.state === 'hung') {
      const r = scorePlacement(this.cfg, p.item.type, this.placed, p.f.band, p.before, p.f.balance.ratio), was = this.multiplier, at = p.item.hook;
      this.placed++; this.hungTotal++; p.item.points = r.points + r.bonus; this.score += p.item.points;
      this.note(at.x, at.y - 14, '+' + r.points, INK.burgundy, 22);
      if (r.bonus) this.note(at.x, at.y - 34, (r.nerve ? 'NERVE' : 'BALANCED') + ' +' + r.bonus, r.nerve ? RISK[2] : INK.forest, 19, 1.7);
      this.on.scored(r, this.multiplier > was ? this.multiplier : 0);
    }
    this.cause = null;
    if (this.wantBank && this.score > 0) { this.wantBank = false; this.finish('bank'); return; }
    this.wantBank = false; this.deal();
  }
  tension() {
    let x = this.structure.balance().ratio;
    for (const b of this.structure.branches) if (!b.broken) x = Math.max(x, Math.min(1, this.structure.liveStress(b)) * 0.94);
    return this.live ? x : 0;
  }
}

function explain(c) { // one plain sentence about the physical cause
  if (!c) return '';
  const side = s => s < 0 ? 'left' : 'right';
  if (c.topple) return c.afterSnap ? `A branch snapped, and what was left pulled the tree over to the ${side(c.side)}.` : `Too much weight on the ${side(c.side)}. The balance slid off the stand.`;
  if (c.bare) return 'Not a branch left to hang anything on.';
  return '';
}

// ---- 07_hud.js ----
// The printed interface. Two faces: Bebas Neue names things, DM Serif Display counts them.
// Sizes: label 14, name 23, figures 19 / 28 / 44. Space comes in steps of 4, side margin 20.
const HUD_CSS = `
.od{font-family:"DM Serif Display",Georgia,serif;font-weight:400;color:${INK.wineDeep};-webkit-user-select:none;user-select:none;overflow:hidden}
.od *{box-sizing:border-box;margin:0}
.od b,.od h2{font-weight:400}
.od button{font:inherit;color:inherit;border:0;background:none;padding:0;pointer-events:auto;touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
.od button:focus-visible{outline:2.5px solid ${INK.vermilion};outline-offset:3px}
.od .cap{font-family:"Bebas Neue",Impact,sans-serif;font-size:15px;line-height:16px;letter-spacing:.06em;text-transform:uppercase}
.od .fig{display:inline-flex;justify-content:center;font-family:"DM Serif Display",Georgia,serif;letter-spacing:0;text-transform:none}
.od .fig i{font-style:normal;width:.545em;text-align:center}.od .fig i.s{width:.3em}
.od-top{position:absolute}
.od-mast{display:flex;align-items:center;justify-content:space-between;height:24px;border-bottom:1.5px solid ${fade(INK.wineDeep, 0.38)};padding-bottom:3px}
.od-mast .cap{font-size:17px;line-height:20px;letter-spacing:.1em}
.od-mute{width:44px;height:44px;margin-right:-10px!important;display:flex;align-items:center;justify-content:center}
.od-row{display:flex;align-items:center;height:52px;margin-top:4px}
.od-score{font-size:44px;line-height:52px;min-width:.55em}
.od-seal{position:relative;width:48px;height:48px;margin-left:12px;flex:none}
.od-seal svg{position:absolute;inset:0;width:100%;height:100%}
.od-seal b s{font-family:"Bebas Neue",Impact,sans-serif;text-decoration:none;font-size:.86em;margin-right:1px}
.od-seal b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:18px;color:${INK.paper};padding-right:1px}
.od-best{margin-left:auto;text-align:right}.od-best .cap{display:block}.od-best b{font-size:24px;line-height:26px}
.od-press{animation:odp .32s cubic-bezier(.3,.1,.2,1)}@keyframes odp{0%{transform:none}30%{transform:scale(1.13) rotate(-5deg)}100%{transform:none}}
.od-lid{position:absolute}
.od-steady{position:absolute;left:20px;right:20px;top:9px;height:22px;display:flex;align-items:center;justify-content:space-between}
.od-steady .cap{width:calc(50% - 92px);font-size:14px;white-space:nowrap}.od-steady .cap+.cap{text-align:right}
.od-steady [data-k=state]{transition:color .25s}
.od-level{position:absolute;left:50%;top:0;width:176px;height:22px;margin-left:-88px;overflow:visible}
.od-what{position:absolute;left:92px;right:160px;bottom:14px;display:flex;flex-direction:column;justify-content:center}
.od-what .n{font-size:23px;line-height:24px;letter-spacing:.03em}
.od-w{display:flex;align-items:center;gap:6px;height:22px;margin-top:3px;white-space:nowrap}.od-w b{font-size:20px;line-height:22px}
.od-w .cap{font-size:14px;color:${mix(INK.wine, INK.ink, 0.2)}}
.od-beads{display:flex;gap:2.5px;margin-left:3px}.od-beads i{width:5px;height:5px;border-radius:50%;background:${fade(INK.wine, 0.2)}}.od-beads i.on{background:${INK.vermilion}}
.od-bank{position:absolute!important;right:20px;bottom:17px;width:128px;border-radius:6px!important;background:${INK.wine}!important;color:${INK.antique}!important;box-shadow:inset 0 0 0 3px ${INK.wine},inset 0 0 0 4px ${fade(INK.antique, 0.7)},0 3px 0 ${INK.wineDeep};transition:transform .07s,box-shadow .07s,background-color .18s,color .18s}
.od-bank .cap{display:block;letter-spacing:.12em}.od-bank b{display:block;font-size:28px;line-height:28px;color:${INK.paper}}
@media (hover:hover){.od-bank:hover{background:${INK.wineLit}!important}.od-again:hover{background:${INK.wineLit}!important}}
.od-bank:active{transform:translateY(3px);box-shadow:inset 0 0 0 3px ${INK.wine},inset 0 0 0 4px ${INK.antique},0 0 0 ${INK.wineDeep}}
.od-bank[disabled]{pointer-events:none;background:transparent!important;color:${fade(INK.wine, 0.78)}!important;box-shadow:inset 0 0 0 1.5px ${fade(INK.wine, 0.4)}}.od-bank[disabled] b{color:inherit}
.od-bank.wait{background:${INK.wineLit}!important}
.od-bank.done{background:${INK.antique}!important;color:${INK.wineDeep}!important;box-shadow:inset 0 0 0 3px ${INK.antique},inset 0 0 0 4px ${INK.wine};transform:translateY(3px)}.od-bank.done b{color:inherit}
.od-card{position:absolute;pointer-events:auto;background:${INK.parchment};border-radius:10px;box-shadow:inset 0 0 0 6px ${INK.parchment},inset 0 0 0 7px ${INK.gold},0 12px 34px ${fade(INK.ink, 0.45)};padding:20px 22px;transform:translateY(130%);transition:transform .42s cubic-bezier(.2,.9,.25,1),visibility 0s .42s;visibility:hidden}
.od-card.on{transform:none;visibility:visible;transition:transform .42s cubic-bezier(.2,.9,.25,1)}
.od-card h2{font-size:21px;line-height:24px;letter-spacing:.06em}
.od-card .big{font-size:52px;line-height:56px}.od-card.lost .big{color:${INK.vermilion};text-decoration:line-through;text-decoration-thickness:2.5px}
.od-card p{margin-top:4px;font-size:16px;line-height:21px}
.od-cols{display:flex;gap:16px;align-items:center;justify-content:space-between}
.od-board{margin-top:12px;padding-top:8px;border-top:1.5px solid ${fade(INK.gold, 0.6)};font-size:16px;line-height:23px;min-height:32px}
.od-board div{display:flex;gap:10px}.od-board .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.od-again{flex:none;height:54px;padding:0 26px!important;background:${INK.wine}!important;color:${INK.paper}!important;font-size:22px!important;border-radius:6px!important;box-shadow:0 3px 0 ${INK.wineDeep};transition:transform .07s,box-shadow .07s,background-color .18s}
.od-again:active{transform:translateY(3px);box-shadow:none}
.od.side .od-mast{border-color:transparent}
.od.low .od-score{font-size:38px}.od.low .od-row{height:44px;margin-top:2px}.od.low .od-seal{width:42px;height:42px}.od.low .od-seal b{font-size:16px}
.od.low .od-card{padding:16px 20px}.od.low .od-card .big{font-size:42px;line-height:46px}.od.low .od-again{height:48px}.od.low .od-board{margin-top:8px;padding-top:6px}
.od.slim .od-what{left:84px;right:142px}.od.slim .od-what .n{font-size:20px;line-height:21px}.od.slim .od-bank{width:114px}.od.slim .od-beads{display:none}.od.slim .od-level{width:136px;margin-left:-68px}.od.slim .od-steady .cap{width:calc(50% - 72px)}.od.tight .od-bank .cap{font-size:14px;line-height:15px}.od.tight .od-bank b{font-size:25px;line-height:25px}
.od.tiny .od-what{left:78px}.od.tiny .od-what .n{font-size:17px;letter-spacing:.01em;white-space:nowrap}.od.tiny .od-bank{width:106px}
@media (prefers-reduced-motion:reduce){.od-press{animation:none}.od-card{transition:none!important}}`;

const figures = n => [...n.toLocaleString('en-US')].map(c => `<i${c === ',' ? ' class="s"' : ''}>${c}</i>`).join('');
const seg = (r, a, z) => { const p = t => `${(24 + r * Math.sin(t)).toFixed(2)} ${(24 - r * Math.cos(t)).toFixed(2)}`; return `M${p(a)}A${r} ${r} 0 ${z - a > Math.PI ? 1 : 0} 1 ${p(z)}`; };

class Hud {
  constructor(ctx, cfg, handlers) {
    const T = cfg.balanceBands, HALF = this.half = 78, X = u => 88 + u * HALF, zone = (a, b, c) => [-1, 1].map(s => `<rect x="${Math.min(X(s * a), X(s * b))}" y="12" width="${(b - a) * HALF}" height="5" fill="${c}"/>`).join('');
    const root = this.root = ctx.createRoot({ className: 'od', layer: 'overlay', input: 'passthrough' });
    root.innerHTML = `<style>${HUD_CSS}</style>
<div class="od-top" data-k="top"><div class="od-mast"><span class="cap">Ornamental Disaster</span><button class="od-mute" data-k="mute" aria-label="Sound"></button></div>
<div class="od-row"><div class="od-score fig" data-k="score" aria-label="Score"></div><div class="od-seal" data-k="seal"><svg viewBox="0 0 48 48" data-k="ring" aria-hidden="true"></svg><b data-k="mult"></b></div>
<div class="od-best"><span class="cap">Best</span><b class="fig" data-k="best"></b></div></div></div>
<div class="od-lid" data-k="lid"><div class="od-steady"><span class="cap">Stability</span><span class="cap" data-k="state"></span>
<svg class="od-level" viewBox="0 0 176 22" aria-hidden="true">${zone(0, T.risky, '#7f9f8f')}${zone(T.risky, T.critical, '#d9a24a')}${zone(T.critical, 1, '#b8432c')}<path d="M${X(-1)} 9v11M${X(1)} 9v11" stroke="${INK.wineDeep}" stroke-width="1.5"/><path d="M88 12v8" stroke="${INK.wineDeep}" stroke-width="1.2"/><path data-k="ghost" d="M0 11.500l-5.500-9.500h11z" fill="${INK.parchment}" stroke-width="1.8" stroke-linejoin="round"/><path data-k="plumb" d="M0 13l-6.500-11.500h13z" fill="${INK.wineDeep}" stroke="${INK.parchment}" stroke-width="1"/></svg></div>
<div class="od-what"><div class="n cap" data-k="name"></div><div class="od-w" data-k="wrow"><span class="cap">Weight</span><b data-k="weight"></b><span class="od-beads" data-k="beads"></span></div></div>
<button class="od-bank" data-k="bank" disabled><span class="cap" data-k="bankl">Bank</span><b class="fig" data-k="bankv"></b></button></div>
<div class="od-card" data-k="card"><h2 class="cap" data-k="head"></h2><div class="od-cols"><div class="big fig" data-k="final"></div><button class="od-again cap" data-k="again">Again</button></div><p data-k="why"></p><div class="od-board" data-k="board"></div></div>`;
    this.k = {}; root.querySelectorAll('[data-k]').forEach(e => { this.k[e.dataset.k] = e; });
    ctx.input.activate(this.k.bank, handlers.bank); ctx.input.activate(this.k.again, handlers.again); ctx.input.activate(this.k.mute, handlers.mute);
    this.goal = 0; this.shown = 0; this.k.score.innerHTML = this.k.bankv.innerHTML = this.k.best.innerHTML = figures(0); this.k.ghost.style.display = 'none'; this.ornament(null);
  }
  layout(v) {
    const px = (e, o) => { for (const k in o) this.k[e].style[k] = o[k] + 'px'; }, topW = Math.min(v.W - v.area.left - v.area.right, v.side ? 900 : 600), cw = Math.min(v.W - 24, 400);
    this.root.classList.toggle('low', v.headH < 84); this.root.classList.toggle('side', v.side); this.root.classList.toggle('tight', v.trayH < 110); this.root.classList.toggle('slim', v.trayW < 385); this.root.classList.toggle('tiny', v.trayW < 350);
    px('top', { top: v.area.top + 2, left: (v.W - topW) / 2 + v.pad, width: topW - v.pad * 2 }); px('lid', { left: v.trayX, width: v.trayW, top: v.trayTop, height: v.trayH });
    px('card', { width: cw, left: (v.W - cw) / 2, bottom: v.area.bottom + 6 }); this.k.lid.querySelector('.od-what').style.height = v.trayH - v.gaugeH - 14 + 'px'; this.k.bank.style.height = v.trayH - v.gaugeH - 20 + 'px';
  }
  press(e) { e.classList.remove('od-press'); void e.offsetWidth; e.classList.add('od-press'); }

  // The level under the tree. pointer is the run's own centre of mass; at either post it leaves the stand and the tree goes over.
  level(run, halfWidth) {
    const at = x => `translate(${(88 + clamp(x / halfWidth, -1.1, 1.1) * this.half).toFixed(1)} 0)`, k = this.k, s = run.structure, T = run.cfg.balanceBands, B = run.cfg.bands, f = run.drag && run.drag.spot && run.drag.spot.f;
    k.plumb.setAttribute('transform', at(run.pointer)); k.ghost.style.display = f ? '' : 'none'; if (f) { k.ghost.setAttribute('transform', at(f.balance.comX)); k.ghost.setAttribute('stroke', RISK[f.balanceBand]); }
    let word = 'Steady', band = 0; const bal = s.balance(), side = bal.comX < 0 ? 'left' : 'right';
    if (run.state === 'banked') word = 'Safe'; else if (run.bodies.falling || run.state === 'lost') { word = 'Down'; band = 2; }
    else if (s.branches.some(b => b.cracking)) { word = 'Cracking'; band = 2; }
    else if (bal.ratio >= T.critical) { word = 'Tipping ' + side; band = 2; }
    else { const worst = Math.max(...s.branches.map(b => b.broken ? 0 : s.stress(b))); if (worst >= B.critical) { word = 'Branch at limit'; band = 2; } else if (bal.ratio >= T.risky) { word = 'Leaning ' + side; band = 1; } else if (worst >= B.significant) { word = 'Branch strained'; band = 1; } }
    if (word !== this.word) { this.word = word; k.state.textContent = word; k.state.style.color = ['#2f5846', '#85500f', '#a03322'][band]; }
  }
  tick() { // figures roll to the new score
    if (this.shown === this.goal) return; const d = this.goal - this.shown, step = Math.ceil(Math.abs(d) * 0.16); this.shown += Math.sign(d) * Math.min(Math.abs(d), Math.max(1, step)); this.k.score.innerHTML = figures(this.shown);
  }
  score(n, instant) { this.goal = n; if (instant) { this.shown = n; this.k.score.innerHTML = figures(n); } this.k.bankv.innerHTML = figures(n); this.k.bank.disabled = n <= 0; this.k.bank.classList.remove('done'); this.k.bankl.textContent = 'Bank'; }
  best(n) { this.k.best.innerHTML = figures(n); }
  mult(m, step, up) { // a wax seal; its rim fills as the next step gets closer
    const n = step ? step.need : 1, done = step ? step.done : 1, gap = n > 1 ? 0.2 : 0, A = 6.2832 / n;
    this.k.mult.innerHTML = `<s>\u00d7</s>${m}`;
    this.k.ring.innerHTML = `<circle cx="24" cy="24" r="18.500" fill="${INK.vermilion}"/><circle cx="24" cy="24" r="15.700" fill="none" stroke="${fade('#7a2b20', 0.5)}" stroke-width="1"/>` + Array.from({ length: n }, (_, i) => `<path d="${seg(21.8, i * A + gap, (i + 1) * A - gap - 0.001)}" fill="none" stroke="${i < done ? INK.vermilion : fade(INK.wineDeep, 0.28)}" stroke-width="3" stroke-linecap="round"/>`).join('');
    if (up) this.press(this.k.seal);
  }
  ornament(o) { const k = this.k; k.name.textContent = o ? o.name : ''; k.wrow.style.visibility = o ? '' : 'hidden'; if (o) { k.weight.textContent = o.weight; k.beads.innerHTML = Array.from({ length: 8 }, (_, i) => `<i class="${i < o.weight ? 'on' : ''}"></i>`).join(''); } }
  hint(text) { this.k.name.textContent = text; }
  waiting(on) { this.k.bank.classList.toggle('wait', on); if (!this.k.bank.classList.contains('done')) this.k.bankl.textContent = on ? 'Banking\u2026' : 'Bank'; }
  bankable(on) { this.k.bank.disabled = !on; }
  banked() { this.k.bankl.textContent = 'Banked'; this.k.bank.classList.remove('wait'); this.k.bank.classList.add('done'); this.press(this.k.bankv); }
  muted(m) { this.k.mute.setAttribute('aria-pressed', String(!m)); this.k.mute.innerHTML = `<svg width="20" height="18" viewBox="0 0 22 20" fill="none" stroke="${INK.wineDeep}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.5h3.600L11 3v14l-5.400-4.500H2z" fill="${INK.wineDeep}"/>${m ? '<path d="M15 7l5 6M20 7l-5 6"/>' : '<path d="M14.500 7a4 4 0 010 6M17.500 4.500a8 8 0 010 11"/>'}</svg>`; }
  card(o) {
    const k = this.k; if (!o) { k.card.classList.remove('on'); return; }
    k.card.classList.toggle('lost', !!o.lost); k.head.textContent = o.head; k.final.innerHTML = figures(o.score); k.why.textContent = o.why; k.why.style.display = o.why ? '' : 'none'; k.card.classList.add('on');
  }
  board(rows, me, message) {
    const b = this.k.board; b.textContent = ''; b.style.display = rows ? '' : 'none'; if (!rows) return;
    if (message) { b.textContent = message; return; }
    const line = (rank, name, val) => { const d = document.createElement('div'); for (const [t, c] of [[rank, ''], [name, 'nm'], [val, '']]) { const s = document.createElement(c ? 'span' : 'b'); s.className = c; s.textContent = t; d.appendChild(s); } b.appendChild(d); };
    for (const r of rows) line(r.rank, r.name, r.value.toLocaleString('en-US'));
    if (me && !rows.some(r => r.rank === me.rank && r.value === me.value)) line(me.rank, 'You', me.value.toLocaleString('en-US'));
  }
}

// ---- 08_main.js ----
// Wiring: Plethora runtime <-> run, hands, sound, screen.
window.plethoraBit = {
  meta: { title: 'Ornamental Disaster', runtime: 'plethora-bit@2', tags: ['arcade', 'physics', 'christmas'], permissions: ['audio', 'haptics', 'storage'] },
  async init(ctx) {
    Sprite.host = ctx; const cfg = CONFIG, caps = ctx.capabilities || {};
    const tune = (id, dflt) => { try { const v = ctx.tune && ctx.tune.number(id); return Number.isFinite(v) ? v : dflt; } catch (e) { return dflt; } };
    const strength = tune('branch_strength', 1); cfg.branches.forEach(b => { b.capacity *= strength; });
    cfg.stand.halfWidth = tune('stand_width', cfg.stand.halfWidth);
    const heavyRate = tune('heavy_rate', 1); for (const [, m] of cfg.mix) m.heavy *= heavyRate;
    const joltScale = tune('collapse_jolt', 1);

    const back = ctx.createCanvas2D({ layer: 'background', input: 'passthrough', coordinateSpace: 'css', maxDpr: 2 });
    const canvas = ctx.createCanvas2D({ layer: 'content', touchAction: 'none', coordinateSpace: 'css', maxDpr: 2 });
    const bg = back.getContext('2d'), g = canvas.getContext('2d');
    const store = { get(k) { try { return caps.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } }, set(k, v) { try { if (caps.storage) ctx.storage.set(k, v); } catch (e) { /* device-only convenience */ } } };
    const haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };
    const sound = new Sound(); sound.setMuted(!!store.get('muted'));
    const track = ctx.game.score();

    let run = null, view = null, attempt = 0, started = false, disposed = false, shake = 0, best = +store.get('best') || 0, taught = !!store.get('taught');
    const proto = new Structure(cfg), art = new Art(cfg, proto);
    const hud = new Hud(ctx, cfg, { bank: () => { sound.unlock(); if (!run || run.score <= 0 || !run.live) return; run.bank(); hud.waiting(run.wantBank); }, again: () => { sound.unlock(); newRun(); begin(); }, mute: () => { sound.unlock(); sound.setMuted(!sound.muted); store.set('muted', sound.muted); hud.muted(sound.muted); } });
    hud.muted(sound.muted); hud.best(best); hud.score(0, true); hud.mult(1, nextStep(cfg, 0));

    function layout() {
      const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };
      const keep = view; view = art.layout(ctx.width, ctx.height, area, back.width / Math.max(1, ctx.width)); if (keep) { view.zoom = keep.zoom; view.pan = keep.pan; }
      art.backdrop(bg, run); hud.layout(view);
      if (run) { run.cancel(); run.home.x = view.home.x; run.home.y = view.home.y; run.home.t = 0; art.scene(g, run); }
    }
    ctx.onResize(layout, { immediate: true });
    ctx.markVisualReady('room');

    try { await ctx.loadScript('matter-js', '0.20.0'); }
    catch (e) { ctx.platform.error({ stage: 'matter-js', message: String(e && e.message || e) }); hud.hint('Could not load. Reopen to retry.'); ctx.platform.ready(); return; }
    if (disposed) return;
    for (const f of [['Bebas Neue', 'bebas-neue', '400'], ['DM Serif Display', 'dm-serif-display', '400']]) ctx.loadFont(f[0], f[1], '1.0.0', { weight: f[2], style: 'normal' }).catch(e => ctx.platform.error({ stage: 'font', message: String(e && e.message || e) }));

    // ---- what each game event looks, sounds and feels like
    const events = {
      dealt: t => { art.dealt(); hud.ornament(cfg.ornaments[t]); hud.waiting(false); },
      picked: t => { sound.pick(t); haptic('light'); },
      aimed: f => { if (f.band === 2) haptic('light'); },
      returned: () => {},
      hung: (it, f, placed) => { art.hung(it); sound.attach(it.type, placed); haptic(it.weight > 4 ? 'medium' : 'light'); if (f.stress > 0.4) sound.creak(Math.min(1, f.stress)); hud.ornament(null); if (f.band === 2) hud.hint('Hold\u2026'); ctx.platform.interact({ type: 'hang', ornament: it.type }); },
      strained: (s, level) => { sound.creak(Math.min(1, s)); if (level === 3) haptic('warning'); },
      cracking: () => { sound.creak(1); haptic('warning'); },
      snapped: b => { art.shed(run.bodies, cfg.branches.findIndex(x => x.id === b.id), 16); sound.snap(); haptic('heavy'); shake = Math.max(shake, 5); hud.hint(''); },
      clink: (k, v) => sound.clink(k, v), knock: () => { sound.clink('glass', 5); haptic('medium'); },
      shatter: () => { sound.shatter(); haptic('light'); }, land: (it, v) => { if (it.type === 'glass') sound.clink('glass', v); else sound.thud(v * it.weight / 4); }, thud: v => sound.thud(v), brush: (i, a) => sound.rustle(a),
      shed: score => { track.set(score); hud.score(score); hud.mult(run.multiplier, nextStep(cfg, run.placed)); },
      toppled: () => { sound.topple(); haptic('error'); hud.hint(''); hud.ornament(null); hud.bankable(false); },
      crash: () => { sound.crash(); haptic('heavy'); shake = 13; },
      scored: (r, up) => {
        track.set(run.score); hud.score(run.score); hud.mult(run.multiplier, nextStep(cfg, run.placed), !!up); sound.reward(up, r.bonus); if (r.nerve || up) haptic('success');
        if (up) ctx.platform.milestone('multiplier_' + String(up).replace('.', '_'));
        if (!taught) { taught = true; store.set('taught', 1); }
      },
      banked: (score, how) => { track.set(score); hud.score(score, true); hud.bankable(false); hud.banked(); hud.ornament(null); sound.bank(); haptic('success'); finish(score, how); },
      lost: (score, cause) => {
        hud.score(0); track.reset(); hud.mult(1, nextStep(cfg, 0)); ctx.platform.fail({ lost: score, placed: run.placed });
        hud.card({ lost: true, head: 'It all came down', score, why: explain(cause) }); hud.board(null);
      }
    };

    // ---- banked scores only
    const NAME = r => String(r.username || r.displayName || r.name || (r.user && (r.user.username || r.user.name)) || 'Player');
    async function finish(score, how) {
      const mine = attempt, isBest = score > best; if (isBest) { best = score; store.set('best', best); hud.best(best); }
      ctx.platform.complete({ score, how });
      ctx.timeout(() => { if (mine === attempt && !disposed) hud.card({ head: how === 'full' ? (run.snaps ? 'Nothing more will hold' : 'The tree is full') : isBest ? 'New best, banked' : 'Safely banked', score, why: `${run.placed} ornament${run.placed === 1 ? '' : 's'}, still hanging.` }); }, 1100);
      hud.board([], null, 'Saving score\u2026');
      const current = () => mine === attempt && !disposed;
      try { await track.submit('score', { label: score.toLocaleString('en-US') + ' pts' }); }
      catch (e) { if (current()) hud.board([], null, 'Score kept on this phone. The leaderboard could not be reached.'); return; }
      try {
        const b = await track.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }); if (!current()) return;
        const row = r => ({ rank: r.rank, name: NAME(r), value: +r.value || 0 }), rows = (b.rows || []).slice(0, 3).map(row);
        hud.board(rows, b.viewerRank ? row(b.viewerRank) : null, rows.length ? '' : 'Score saved.');
      } catch (e) { if (current()) hud.board([], null, 'Score saved. Leaderboard unavailable.'); }
    }
    (async () => { try { const s = await track.rank('score', { scope: 'global', period: 'all_time' }); if (!disposed && s && s.viewerRank && s.viewerRank.value > best) { best = +s.viewerRank.value; hud.best(best); } } catch (e) { /* no accepted standing yet: keep what this phone knows */ } })();

    function newRun() {
      attempt++; started = false; if (run) run.destroy();
      hud.card(null); track.reset(); hud.score(0, true); hud.mult(1, nextStep(cfg, 0)); hud.waiting(false); view.zoom = 1; view.pan = 0; shake = 0;
      run = new Run(cfg, (Date.now() ^ (attempt * 2654435761)) >>> 0, events);
      run.home.x = view.home.x; run.home.y = view.home.y; if (!taught) run.demo = 0.01;
    }
    function begin() { if (!started) { started = true; ctx.platform.start({ run: attempt }); } }

    // ---- hands: press the carton (or anywhere in the lower part of the screen), drag, let go
    let finger = null;
    const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function follow(p) {
      const o = cfg.ornaments[run.drag.type], h = o.height * view.scale, touch = finger.touch;
      // under a finger the ornament rides above it, easing up so it does not jump
      finger.lift = Math.min(1, finger.lift + 0.12);
      const y = p.y - (touch ? (h + 26) * finger.lift + h * 0.5 * (1 - finger.lift) : h * 0.5), dx = p.x - (finger.px === undefined ? p.x : finger.px); finger.px = p.x;
      const w = art.toWorld(p.x, y); run.dragTo(p.x, y, w, dx);
    }
    ctx.listen(canvas, 'pointerdown', e => {
      if (finger || !run) return; sound.unlock(); const p = local(e);
      if (p.y < view.trayTop - 70 || p.x > view.trayX + view.trayW - 150 && p.y > view.trayTop) return;
      if (e.cancelable) e.preventDefault();
      if (!run.pickUp(p.x, p.y)) return; begin();
      finger = { id: e.pointerId, touch: e.pointerType !== 'mouse', lift: 0, p }; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* already released */ } follow(p);
    });
    ctx.listen(canvas, 'pointermove', e => { if (!finger || e.pointerId !== finger.id) return; if (!run.drag) { finger = null; return; } finger.p = local(e); follow(finger.p); });
    const drop = ok => e => { if (!finger || e.pointerId !== finger.id) return; if (run.drag) { if (ok) { finger.p = local(e); finger.lift = 1; follow(finger.p); run.release(); } else run.cancel(); } finger = null; };
    ctx.listen(canvas, 'pointerup', drop(true)); ctx.listen(canvas, 'pointercancel', drop(false));

    // ---- clock
    let beat = 0;
    ctx.game.loop({
      fixedHz: 60,
      fixedUpdate: ms => {
        if (!run) return;
        run.step(ms); if (finger && run.drag) follow(finger.p);
        shake *= 0.9; const h = run.home; if (h.from) { h.x = lerp(h.from.x, view.home.x, 0.3); h.y = lerp(h.from.y, view.home.y, 0.3); h.from = Math.hypot(h.x - view.home.x, h.y - view.home.y) < 1 ? null : { x: h.x, y: h.y }; h.t = h.from ? clamp((view.trayTop - h.y) / 200, 0, 1) : 0; }
        const wide = run.bodies.falling ? 1 : 0; view.zoom = lerp(view.zoom, wide ? 0.62 : 1, 0.045); view.pan = lerp(view.pan, wide ? -run.bodies.fallSide * Math.min(view.W * 0.34, view.scale * 134) : 0, 0.045);
        if ((beat = (beat + 1) % 12) === 0) sound.tension(run.tension());
      },
      render: () => { if (run) { view.jolt = shake * joltScale; art.backdrop(bg, run); art.scene(g, run); hud.level(run, cfg.stand.halfWidth); hud.tick(); } }
    });
    ctx.onDestroy(() => { disposed = true; sound.close(); if (run) run.destroy(); });

    newRun(); art.scene(g, run); hud.level(run, cfg.stand.halfWidth);
    if (window.__OD_DEV) window.__od = { get run() { return run; }, get view() { return view; }, art, cfg, sound, hud, newRun };
    ctx.platform.ready();
  }
};

})();
