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

// ---- 05_art.js ----
// Drawing only. Reads state, never changes it.
const INK = {
  cream: '#f3e7cd', creamDeep: '#e6d4b0', creamLight: '#fbf4e2', forest: '#1f4a39', deep: '#12312a', mid: '#2f6149', sage: '#a7b596', sageDeep: '#8fa283',
  burgundy: '#5e1b28', burgundyDeep: '#42101a', burgundyLit: '#7c2a37', gold: '#c1953a', goldLit: '#ecd08a', goldDeep: '#8a6420',
  red: '#b0453a', ice: '#b7d3d9', iceLit: '#e6f3f4', iceDeep: '#6f9aa6', wood: '#5b3a28', woodLit: '#85583b', ink: '#2b1a16'
};
const RISK = ['#5d9a57', '#dc9a2c', '#c5372b'];

class Art {
  constructor(cfg, structure) {
    this.cfg = cfg; this.view = null;
    const r = seeded(41);
    this.needles = structure.branches.map(b => { // each: reach, side of twig, length, angle, shade
      const out = [[], [], []];
      for (let d = 7; d < b.length + 1; d += 2.5) for (const k of [-1, 1]) {
        const u = d / b.length, len = lerp(20, 9, u) * (0.75 + r() * 0.5) * (0.85 + b.capacity / 600);
        out[Math.floor(r() * 3)].push([Math.min(d, b.length), k, len, lerp(1.0, 0.5, u) + (r() - 0.5) * 0.35]);
      }
      for (let i = -2; i <= 2; i++) out[1].push([b.length, i < 0 ? -1 : 1, 11 - Math.abs(i), Math.abs(i) * 0.24]);
      return out;
    });
  }

  layout(W, H, area) {
    const trayH = clamp((H - area.top - area.bottom) * 0.15, 84, 104), trayTop = H - area.bottom - trayH;
    const headH = clamp(H * 0.095, 58, 84), floorY = trayTop - 30, room = floorY - area.top - headH;
    const scale = Math.min(W / 392, room / 452, 1.7);
    this.view = { W, H, area, trayTop, trayH, floorY, headH, scale, ox: W / 2, zoom: 1, pan: 0, jolt: 0 };
    const trayW = Math.min(W, 520);
    this.view.trayX = (W - trayW) / 2; this.view.trayW = trayW;
    this.view.home = { x: this.view.trayX + 58 + area.left, y: trayTop + 16 };
    return this.view;
  }
  toWorld(x, y) { const v = this.view; return { x: (x - v.ox) / v.scale, y: (y - v.floorY) / v.scale }; }
  toScreen(x, y) { const v = this.view, k = v.scale * v.zoom; return { x: v.ox + v.pan + x * k, y: v.floorY + y * k }; }

  // ---- the room (own canvas, drawn on resize only)
  room(g) {
    const v = this.view, { W, H, floorY } = v, s = v.scale;
    g.fillStyle = INK.cream; g.fillRect(0, 0, W, H);
    const horizon = floorY - 34 * s;
    // a big paper disc behind the tree
    const cy = floorY - 235 * s;
    g.fillStyle = INK.creamLight; g.beginPath(); g.arc(v.ox, cy, 212 * s, 0, 7); g.fill();
    g.strokeStyle = INK.ice; g.lineWidth = 5 * s; g.beginPath(); g.arc(v.ox, cy, 200 * s, 0, 7); g.stroke();
    // atomic-age stars, printed slightly off register
    const r = seeded(7), step = 74;
    for (let y = v.area.top - 20, row = 0; y < horizon; y += step * 0.8, row++) for (let x = (row % 2) * step / 2 - 10; x < W + step; x += step) {
      const near = Math.hypot(x - v.ox, y - cy) < 222 * s; const big = r() > 0.55, a = r();
      if (near) continue;
      this.spark(g, x, y, big ? 11 : 6, big ? 8 : 4, a > 0.7 ? 'rgba(176,69,58,.30)' : a > 0.35 ? 'rgba(193,149,58,.42)' : 'rgba(111,154,166,.42)');
    }
    // floor
    g.fillStyle = INK.burgundyLit; g.fillRect(0, horizon, W, H - horizon);
    g.fillStyle = INK.creamLight; g.fillRect(0, horizon - 13 * s, W, 13 * s);
    g.fillStyle = 'rgba(43,26,22,.16)'; g.fillRect(0, horizon - 1.5, W, 1.5); g.fillRect(0, horizon - 13 * s, W, 1);
    g.strokeStyle = 'rgba(66,16,26,.55)'; g.lineWidth = 1.2; g.beginPath();
    for (let i = -9; i <= 9; i++) { g.moveTo(v.ox + i * 34 * s, horizon); g.lineTo(v.ox + i * 78 * s, v.trayTop + 40); }
    g.stroke();
    // the ornament carton
    const t = v.trayTop;
    g.fillStyle = 'rgba(30,6,12,.35)'; g.fillRect(0, t - 6, W, 6);
    g.fillStyle = INK.forest; g.fillRect(0, t, W, H - t);
    g.fillStyle = INK.deep; g.fillRect(0, t + v.trayH + 4, W, H - t - v.trayH - 4);
    g.fillStyle = INK.gold; g.fillRect(0, t, W, 2.5); g.fillRect(0, t + v.trayH + 2, W, 1.2);
    for (let x = v.ox % 46 - 23, i = 0; x < W + 20; x += 46, i++) this.spark(g, x, t + v.trayH + 26 + (i % 2) * 22, 8, 4, 'rgba(193,149,58,.35)');
    // cut-out window for the ornament in hand
    const wx = v.trayX + 12 + v.area.left, wy = t + 11, ww = 92, wh = v.trayH - 19;
    g.fillStyle = INK.creamDeep; this.box(g, wx, wy, ww, wh, 6); g.fill();
    g.fillStyle = INK.cream; this.box(g, wx + 2, wy + 5, ww - 4, wh - 7, 5); g.fill();
    g.strokeStyle = INK.gold; g.lineWidth = 1.5; this.box(g, wx, wy, ww, wh, 6); g.stroke();
    g.strokeStyle = INK.goldDeep; g.lineWidth = 2; g.beginPath(); g.moveTo(wx + 14, wy + 5); g.lineTo(wx + ww - 14, wy + 5); g.stroke();
  }
  spark(g, x, y, a, n, col) {
    g.strokeStyle = col; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, q = i % 2 ? 0.55 : 1; g.moveTo(x + Math.cos(t) * a * 0.22, y + Math.sin(t) * a * 0.22); g.lineTo(x + Math.cos(t) * a * q, y + Math.sin(t) * a * q); }
    g.stroke();
  }
  box(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---- everything that moves
  scene(g, game) {
    const v = this.view, bodies = game.bodies, s = game.structure, k = v.scale * v.zoom;
    g.clearRect(0, 0, v.W, v.H);
    g.save();
    g.beginPath(); g.rect(0, 0, v.W, v.trayTop - 3); g.clip();
    const j = v.jolt; g.translate(v.ox + v.pan + Math.sin(game.time * 71) * j, v.floorY + Math.cos(game.time * 59) * j * 0.6); g.scale(k, k);
    this.rug(g, bodies);
    this.backTiers(g, bodies);
    this.trunk(g, bodies);
    for (let i = s.branches.length - 1; i >= 0; i--) this.branch(g, game, i);
    this.topper(g, bodies, game.glow);
    for (const l of bodies.limbs) this.limb(g, l);
    const low = it => it.body.position.y > -30; // rubble never hides the balance gauge
    for (const it of bodies.items) if (it.state === 'falling' && low(it)) this.body(g, it);
    this.stand(g, game);
    for (const it of bodies.items) if (it.state === 'hung') this.hung(g, it, game);
    if (game.glow > 0) this.lights(g, game);
    if (game.drag) this.preview(g, game);
    for (const it of bodies.items) if (it.state === 'falling' && !low(it)) this.body(g, it);
    for (const h of bodies.shards) { g.globalAlpha = clamp(h.life * 2, 0, 1); g.fillStyle = h.r > 5 ? INK.iceLit : INK.iceDeep; g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(h.x + Math.cos(h.a + i * 2.2) * h.r, h.y + Math.sin(h.a + i * 2.2) * h.r * 0.8); g.fill(); }
    g.globalAlpha = 1;
    this.notes(g, game);
    g.restore();
    this.hand(g, game);
  }

  rug(g, bodies) {
    g.fillStyle = INK.burgundyDeep; g.beginPath(); g.ellipse(0, 6, 150, 15, 0, 0, 7); g.fill();
    g.strokeStyle = INK.gold; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, 5, 140, 12, 0, 0, 7); g.stroke();
    g.fillStyle = 'rgba(20,4,8,.4)'; g.beginPath(); g.ellipse(bodies.lean * 180, 5, 96, 8, 0, 0, 7); g.fill();
  }
  backTiers(g, bodies) { // the heart of the tree: paler, flatter, so branches and ornaments read in front of it
    const tiers = [[72, 205, 104], [150, 278, 88], [226, 344, 68], [296, 402, 46], [356, 434, 27]];
    tiers.forEach(([lo, hi, w], i) => {
      g.fillStyle = i % 2 ? INK.sage : INK.sageDeep; g.beginPath();
      const top = bodies.pose(0, -hi); g.moveTo(top.x, top.y);
      const n = 7;
      for (let q = 0; q <= n; q++) { const x = lerp(w, -w, q / n), p = bodies.pose(x, -lo - (1 - Math.abs(x) / w) * -5); if (!q) g.lineTo(p.x, p.y); else { const m = bodies.pose(x + w / n, -lo - 9); g.quadraticCurveTo(m.x, m.y, p.x, p.y); } }
      g.closePath(); g.fill();
    });
  }
  trunk(g, bodies) {
    const L = [], R = [];
    for (let y = 26; y <= 420; y += 30) { const w = lerp(9.5, 2, y / 420); L.push(bodies.pose(-w, -y)); R.push(bodies.pose(w, -y)); }
    g.fillStyle = INK.wood; g.beginPath(); for (const p of L) g.lineTo(p.x, p.y); for (const p of R.reverse()) g.lineTo(p.x, p.y); g.fill();
    g.strokeStyle = INK.woodLit; g.lineWidth = 2; g.beginPath(); for (let y = 30; y < 400; y += 30) { const p = bodies.pose(-lerp(5, 0.5, y / 420), -y); g.lineTo(p.x, p.y); } g.stroke();
  }

  spine(bodies, i, from, to, n) { const out = []; for (let q = 0; q <= n; q++) out.push(bodies.branchPoint(i, lerp(from, to, q / n))); return out; }
  taper(g, pts, w0, w1) {
    const n = pts.length, up = [], dn = [];
    for (let q = 0; q < n; q++) { const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = lerp(w0, w1, q / (n - 1)) / 2, nx = -(b.y - a.y) / l * w, ny = (b.x - a.x) / l * w; up.push([pts[q].x + nx, pts[q].y + ny]); dn.push([pts[q].x - nx, pts[q].y - ny]); }
    g.beginPath(); for (const p of up) g.lineTo(p[0], p[1]); for (const p of dn.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  }
  branch(g, game, i) {
    const b = game.structure.branches[i], bodies = game.bodies, thick = 3 + b.capacity / 13;
    const end = b.broken ? b.length * 0.16 : b.length, pts = this.spine(bodies, i, 0, end, b.broken ? 3 : 12);
    // soft shade on the foliage behind
    if (!b.broken) { g.strokeStyle = 'rgba(18,49,42,.20)'; g.lineWidth = 19; g.lineCap = 'round'; g.beginPath(); for (const p of pts) g.lineTo(p.x, p.y + 6); g.stroke(); }
    const at = d => { const f = clamp(d / end, 0, 1) * (pts.length - 1), q = Math.min(pts.length - 2, Math.floor(f)), t = f - q; const a = pts[q], z = pts[q + 1]; return [lerp(a.x, z.x, t), lerp(a.y, z.y, t), Math.atan2(z.y - a.y, z.x - a.x)]; };
    this.foliage(g, this.needles[i], at, b.side, end, false);
    g.fillStyle = INK.wood; this.taper(g, pts, thick, b.broken ? thick * 0.85 : 1.8);
    g.fillStyle = INK.woodLit; this.taper(g, pts.map(p => ({ x: p.x, y: p.y - thick * 0.14 })), thick * 0.3, 0.6);
    this.foliage(g, this.needles[i], at, b.side, end, true);
    if (b.broken) { const p = pts[pts.length - 1]; this.splinter(g, p.x, p.y, b.side, thick); }
    else if (b.cracking || game.structure.liveStress(b) > this.cfg.bands.critical) this.crack(g, game, i, thick);
  }
  foliage(g, sets, at, side, end, front) { // front pass: fewer, lighter needles over the wood
    g.lineCap = 'round';
    const col = front ? [INK.mid, INK.forest, '#3c7357'] : [INK.deep, INK.forest, INK.mid];
    for (let c = 0; c < 3; c++) {
      g.strokeStyle = col[c]; g.lineWidth = front ? 1.6 : 2.6; g.beginPath();
      const set = sets[c];
      for (let q = front ? 1 : 0; q < set.length; q += front ? 4 : 1) {
        const [d, k, len, ang] = set[q]; if (d > end) continue;
        const [x, y, a] = at(d), dir = a + k * ang * (side > 0 ? 1 : 1), l = front ? len * 0.6 : len;
        g.moveTo(x, y); g.lineTo(x + Math.cos(dir) * l, y + Math.sin(dir) * l + 1);
      }
      g.stroke();
    }
  }
  splinter(g, x, y, side, w) { g.fillStyle = '#d9b27c'; g.beginPath(); g.moveTo(x, y - w * 0.5); g.lineTo(x + side * 7, y - w * 0.2); g.lineTo(x + side * 2, y); g.lineTo(x + side * 9, y + w * 0.25); g.lineTo(x, y + w * 0.5); g.fill(); }
  crack(g, game, i, w) { // pale wood opening up near the trunk
    const b = game.structure.branches[i], a = game.bodies.branchPoint(i, b.length * 0.16), open = b.cracking ? b.cracking.t / b.cracking.of : 0;
    g.strokeStyle = '#f0cf98'; g.lineWidth = 1.4 + open * 3; g.beginPath(); g.moveTo(a.x - 2, a.y - w * 0.55); g.lineTo(a.x + 2.5, a.y - w * 0.1); g.lineTo(a.x - 1.5, a.y + w * (0.15 + open * 0.5)); g.stroke();
  }
  limb(g, l) {
    const p = l.body.position; g.save(); g.translate(p.x, p.y); g.rotate(l.body.angle);
    const b = this.cfg.branches[l.index], from = l.len * 0.19;
    const at = d => [clamp(d - from, 0, l.len) - l.len / 2, 0, 0];
    this.foliage(g, this.needles[l.index], at, 1, 999, false);
    g.fillStyle = INK.wood; this.taper(g, [{ x: -l.len / 2, y: 0 }, { x: 0, y: 1 }, { x: l.len / 2, y: 0 }], 3 + b.capacity / 13, 1.8);
    this.splinter(g, -l.len / 2, 0, -1, 3 + b.capacity / 13);
    g.restore();
  }

  stand(g, game) { // the feet are the support footprint; the brass pointer is the centre of mass
    const S = this.cfg.stand, zoom = 2.05, half = S.halfWidth * zoom;
    g.fillStyle = INK.goldDeep; g.beginPath(); g.moveTo(-15, -40); g.lineTo(15, -40); g.lineTo(11, -20); g.lineTo(-11, -20); g.fill();
    g.fillStyle = INK.gold; g.fillRect(-17, -43, 34, 6);
    g.fillStyle = INK.goldLit; g.fillRect(-15, -42, 12, 1.6);
    g.fillStyle = INK.burgundyDeep; g.beginPath(); g.moveTo(-half - 9, 2); g.lineTo(-half + 7, -22); g.lineTo(half - 7, -22); g.lineTo(half + 9, 2); g.fill();
    const y = -18, h = 12;
    const zone = (a, b, c) => { g.fillStyle = c; g.fillRect(a * half, y, (b - a) * half, h); };
    const T = this.cfg.balanceBands;
    zone(-1, 1, RISK[2]); zone(-T.critical, T.critical, INK.goldLit); zone(-T.risky, T.risky, INK.cream);
    g.fillStyle = INK.ink; for (let q = -4; q <= 4; q++) g.fillRect(q * half / 4 - 0.4, y + h - (q % 4 ? 3 : 6), 0.9, q % 4 ? 3 : 6);
    const mark = (x, col, line) => { x = clamp(x * zoom, -half - 8, half + 8); g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x - 7, y - 9); g.lineTo(x + 7, y - 9); g.closePath(); if (line) { g.strokeStyle = col; g.lineWidth = 1.8; g.stroke(); } else { g.fillStyle = col; g.fill(); g.strokeStyle = INK.creamLight; g.lineWidth = 0.9; g.stroke(); } };
    const f = game.drag && game.drag.spot ? game.drag.spot.f : null;
    if (f) mark(f.balance.comX, RISK[f.balanceBand], true);
    mark(game.pointer, INK.ink, false);
  }
  topper(g, bodies, glow) {
    const p = bodies.pose(0, -this.cfg.topperHeight + 4), a = Math.atan2(p.x, -p.y);
    g.save(); g.translate(p.x, p.y); g.rotate(a * 1.6);
    if (glow > 0) { const h = g.createRadialGradient(0, 0, 4, 0, 0, 60); h.addColorStop(0, `rgba(255,226,140,${0.65 * glow})`); h.addColorStop(1, 'rgba(255,226,140,0)'); g.fillStyle = h; g.fillRect(-60, -60, 120, 120); }
    for (let i = 0; i < 12; i++) { const t = i / 12 * 6.2832 - Math.PI / 2, l = i % 3 === 0 ? 23 : i % 3 === 1 ? 13 : 11, w = i % 3 === 0 ? 0.17 : 0.13; g.fillStyle = i % 3 === 0 ? INK.gold : INK.goldDeep; g.beginPath(); g.moveTo(Math.cos(t) * l, Math.sin(t) * l); g.lineTo(Math.cos(t + w * 3) * 5, Math.sin(t + w * 3) * 5); g.lineTo(Math.cos(t - w * 3) * 5, Math.sin(t - w * 3) * 5); g.fill(); if (i % 3 === 0) { g.fillStyle = INK.goldLit; g.beginPath(); g.moveTo(Math.cos(t) * l, Math.sin(t) * l); g.lineTo(Math.cos(t + w * 3) * 5, Math.sin(t + w * 3) * 5); g.lineTo(0, 0); g.fill(); } }
    g.fillStyle = INK.burgundy; g.beginPath(); g.arc(0, 0, 4.6, 0, 7); g.fill(); g.fillStyle = INK.creamLight; g.beginPath(); g.arc(-1.4, -1.4, 1.4, 0, 7); g.fill();
    g.restore();
  }
  lights(g, game) {
    game.structure.branches.forEach((b, i) => { if (b.broken) return; for (let d = 14, q = 0; d < b.length; d += 17, q++) { const on = clamp(game.glow * 3 - (b.height / 200) - q * 0.06, 0, 1); if (!on) continue; const p = game.bodies.branchPoint(i, d); g.globalAlpha = on * 0.35; g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(p.x, p.y - 2, 7, 0, 7); g.fill(); g.globalAlpha = on; g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(p.x, p.y - 2, 2.2, 0, 7); g.fill(); } });
    g.globalAlpha = 1;
  }

  hung(g, it) {
    const a = it.hook, o = this.cfg.ornaments[it.type], p = it.body.position, t = it.body.angle;
    const tx = p.x + Math.sin(t) * o.height / 2, ty = p.y - Math.cos(t) * o.height / 2;
    g.fillStyle = 'rgba(18,49,42,.22)'; g.beginPath(); g.ellipse(p.x + 5, p.y + 6, o.halfW, o.height * 0.42, t, 0, 7); g.fill();
    g.strokeStyle = INK.goldLit; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a.x, a.y - 2); g.lineTo(tx, ty + 1); g.stroke();
    this.body(g, it);
  }
  body(g, it) { const p = it.body.position, o = this.cfg.ornaments[it.type]; g.save(); g.translate(p.x, p.y); g.rotate(it.body.angle); g.translate(0, -o.height / 2); this.ornament(g, it.type); g.restore(); }

  // Drawn from the hook down. Four silhouettes, four materials.
  ornament(g, type) {
    const cap = w => { g.fillStyle = INK.gold; g.fillRect(-w, 0.5, w * 2, 5); g.fillStyle = INK.goldLit; g.fillRect(-w * 0.55, 0.5, w * 0.5, 5); };
    if (type === 'heavy') { // cast metal, banded, matt burgundy: looks like it could dent a floor
      const r = 18, y = 22; cap(5);
      const m = g.createRadialGradient(-6, y - 8, 2, 0, y, r); m.addColorStop(0, '#b65a5f'); m.addColorStop(0.35, '#84303b'); m.addColorStop(0.8, '#4c121d'); m.addColorStop(1, '#6d2632');
      g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
      const b = g.createLinearGradient(-r, 0, r, 0); b.addColorStop(0, INK.goldDeep); b.addColorStop(0.32, INK.goldLit); b.addColorStop(0.6, INK.gold); b.addColorStop(1, '#6b4c16');
      g.strokeStyle = b; g.lineWidth = 6; g.beginPath(); g.ellipse(0, y - 3, r + 1, 5, 0, 0, Math.PI); g.stroke();
      g.strokeStyle = 'rgba(43,16,20,.55)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, y - 6, r + 1, 5, 0, 0, Math.PI); g.stroke(); g.beginPath(); g.ellipse(0, y, r + 1, 5, 0, 0, Math.PI); g.stroke();
      g.fillStyle = INK.burgundyDeep; for (let i = -2; i <= 2; i++) { const x = i * 6.6; g.beginPath(); g.arc(x, y - 3 + 5 * Math.sqrt(1 - (x / (r + 1)) ** 2), 1.3, 0, 7); g.fill(); }
      g.restore();
      g.fillStyle = 'rgba(255,235,215,.5)'; g.beginPath(); g.ellipse(-7, y - 10, 4.2, 2.3, -0.7, 0, 7); g.fill();
    } else if (type === 'glass') { // thin blown glass with a pressed reflector
      const r = 13, y = 17; cap(3.6);
      const m = g.createRadialGradient(-4, y - 5, 1, 0, y, r); m.addColorStop(0, '#f4fbfb'); m.addColorStop(0.45, INK.ice); m.addColorStop(0.85, '#7fabb7'); m.addColorStop(1, '#d3e8eb');
      g.globalAlpha *= 0.94; g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
      g.fillStyle = '#4d7986'; g.beginPath(); g.arc(1, y + 1, 6.4, 0, 7); g.fill();
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? INK.iceLit : '#8fb8c2'; g.beginPath(); const t = i / 10 * 6.283; g.moveTo(1, y + 1); g.arc(1, y + 1, 6, t, t + 0.628); g.fill(); }
      g.fillStyle = INK.red; g.beginPath(); g.arc(1, y + 1, 1.7, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.arc(0, y, r - 2.8, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
    } else if (type === 'long') { // turned ceramic drop
      cap(3.2);
      const m = g.createLinearGradient(-9, 0, 9, 0); m.addColorStop(0, '#d9c49b'); m.addColorStop(0.35, '#fff8e6'); m.addColorStop(0.7, '#ecdcb8'); m.addColorStop(1, '#a98f62');
      const path = () => { g.beginPath(); g.moveTo(-3, 5); g.bezierCurveTo(-9, 8, -10.5, 16, -8, 21); g.bezierCurveTo(-5.5, 24, -5.5, 25, -6.5, 28); g.bezierCurveTo(-7, 38, -2.5, 48, 0, 56); g.bezierCurveTo(2.5, 48, 7, 38, 6.5, 28); g.bezierCurveTo(5.5, 25, 5.5, 24, 8, 21); g.bezierCurveTo(10.5, 16, 9, 8, 3, 5); g.closePath(); };
      g.fillStyle = m; path(); g.fill(); g.save(); path(); g.clip();
      g.strokeStyle = INK.red; g.lineWidth = 3.4; g.beginPath(); g.ellipse(0, 12, 11, 2.6, 0, 0, Math.PI); g.stroke(); g.lineWidth = 2; g.beginPath(); g.ellipse(0, 17.5, 11, 2.4, 0, 0, Math.PI); g.stroke();
      g.strokeStyle = INK.forest; g.lineWidth = 2.6; g.beginPath(); g.ellipse(0, 31, 9, 2, 0, 0, Math.PI); g.stroke(); g.strokeStyle = INK.gold; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, 37, 8, 1.6, 0, 0, Math.PI); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(106,82,45,.55)'; g.lineWidth = 0.8; path(); g.stroke();
    } else { // feather
      g.strokeStyle = INK.goldDeep; g.lineWidth = 1.6; g.lineCap = 'round';
      const quill = t => [Math.sin(t * 2.4) * 3.2, t * 38];
      for (const k of [-1, 1]) {
        g.fillStyle = k < 0 ? '#e9c46c' : '#cf9f43'; g.beginPath(); g.moveTo(0, 6);
        for (let i = 1; i <= 9; i++) { const t = 0.14 + i / 9 * 0.86, [x, y] = quill(t), w = Math.sin(Math.min(1, (t - 0.1) * 1.12) * Math.PI) * 8.2; g.lineTo(x + k * w, y + 1.5); if (i < 9) g.lineTo(x + k * w * 0.78, y + 0.6); }
        const e = quill(1); g.lineTo(e[0], e[1]); for (let i = 8; i >= 0; i--) { const q = quill(i / 8); g.lineTo(q[0], q[1]); } g.fill();
      }
      g.strokeStyle = INK.creamLight; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 8; i++) { const q = quill(i / 8 * 0.95); g.lineTo(q[0], q[1]); } g.stroke();
      g.strokeStyle = 'rgba(94,27,40,.6)'; g.lineWidth = 0.7; g.beginPath(); for (let i = 2; i < 8; i++) { const [x, y] = quill(i / 9), w = 5.5; g.moveTo(x, y); g.lineTo(x - w, y + 4); g.moveTo(x, y); g.lineTo(x + w, y + 4); } g.stroke();
    }
  }

  // ---- dragging: open hooks, then the chosen one with its branch lit in the risk colour
  preview(g, game) {
    const d = game.drag, st = game.structure;
    st.branches.forEach((b, i) => {
      if (b.broken) return;
      for (let q = 0; q < b.slots; q++) {
        if (!d.open[i][q]) continue;
        const p = game.bodies.branchPoint(i, b.reach[q]); g.fillStyle = INK.creamLight; g.strokeStyle = INK.deep; g.lineWidth = 1.4; g.beginPath(); g.arc(p.x, p.y, 3.4, 0, 7); g.fill(); g.stroke();
      }
    });
    if (!d.spot) return;
    const { i, slot, f } = d.spot, b = st.branches[i], col = RISK[f.band], shown = Math.min(f.stress, this.cfg.bands.critical + 0.04);
    // where the branch will come to rest. Past 90% it always draws the same: red means "work it out yourself".
    const ghost = []; for (let q = 0; q <= 14; q++) { const w = st.point(b, b.length * q / 14, shown); ghost.push(game.bodies.pose(w.x, w.y)); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(251,244,226,.9)'; g.lineWidth = 7; g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke();
    g.strokeStyle = RISK[f.branchBand]; g.lineWidth = 4; g.setLineDash(f.branchBand === 2 ? [3, 6] : f.branchBand === 1 ? [10, 6] : []); g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke(); g.setLineDash([]);
    const w = st.point(b, b.reach[slot], shown), p = game.bodies.pose(w.x, w.y);
    g.save(); g.translate(p.x, p.y + 3); g.rotate(Math.sin(game.time * 5) * 0.05 + (f.band === 2 ? Math.sin(game.time * 38) * 0.05 : 0)); this.ornament(g, d.type); g.restore();
    // load ring
    g.lineWidth = 8; g.strokeStyle = INK.creamLight; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.stroke();
    g.lineWidth = 4.5; g.strokeStyle = 'rgba(43,26,22,.18)'; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(p.x, p.y, 10, -Math.PI / 2, -Math.PI / 2 + 6.283 * (f.band === 2 ? 1 : clamp(Math.max(f.stress, f.balance.ratio), 0.06, 0.9))); g.stroke();
    if (f.band === 2) { g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fill(); g.fillStyle = INK.creamLight; g.fillRect(p.x - 1.2, p.y - 4.5, 2.4, 5.5); g.fillRect(p.x - 1.2, p.y + 2.4, 2.4, 2.2); }
  }
  hand(g, game) { // the ornament waiting in the carton, or under the finger
    const v = this.view, type = game.current; if (!type) return;
    const d = game.drag, o = this.cfg.ornaments[type];
    if (d) {
      if (d.spot) return;
      g.save(); g.translate(d.x, d.y); g.rotate(d.swing); g.scale(v.scale, v.scale); g.fillStyle = 'rgba(18,49,42,.18)'; g.beginPath(); g.ellipse(6, o.height * 0.6 + 6, o.halfW, o.height * 0.4, 0, 0, 7); g.fill(); this.ornament(g, type); g.restore();
      return;
    }
    const h = game.home, fit = Math.min(1.15, (v.trayH - 38) / o.height), k = lerp(fit, v.scale, h.t);
    g.save(); g.translate(h.x, h.y + (1 - game.arrive) * -14); g.globalAlpha = clamp(game.arrive * 1.5, 0, 1); g.rotate(Math.sin(game.time * 2.1) * 0.05 + game.homeSwing); g.scale(k, k);
    g.strokeStyle = INK.goldDeep; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 2); g.stroke();
    this.ornament(g, type); g.restore(); g.globalAlpha = 1;
    if (game.demo > 0) this.demo(g, game, type);
  }
  demo(g, game, type) { // first run only: the ornament shows the gesture itself
    const v = this.view, u = (game.demo % 2.6) / 2.6, t = clamp((u - 0.12) / 0.55, 0, 1), e = t * t * (3 - 2 * t);
    const to = game.bodies.branchPoint(3, 52), q = this.toScreen(to.x, to.y), h = v.home, mx = (h.x + q.x) / 2 - 60, my = (h.y + q.y) / 2;
    const at = s => [(1 - s) * (1 - s) * h.x + 2 * (1 - s) * s * mx + s * s * q.x, (1 - s) * (1 - s) * h.y + 2 * (1 - s) * s * my + s * s * q.y];
    g.strokeStyle = INK.burgundy; g.globalAlpha = 0.5; g.lineWidth = 2.2; g.lineCap = 'round'; g.setLineDash([1, 8]); g.beginPath(); for (let i = 0; i <= 20; i++) { const p = at(i / 20); g.lineTo(p[0], p[1]); } g.stroke(); g.setLineDash([]);
    const p = at(e), fade = u > 0.85 ? (1 - u) / 0.15 : 1, k = v.scale;
    g.globalAlpha = 0.85 * fade; g.save(); g.translate(p[0], p[1]); g.scale(k, k); this.ornament(g, type); g.restore();
    g.fillStyle = 'rgba(94,27,40,.28)'; g.strokeStyle = INK.burgundy; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1] + 44 * k, (t > 0 && t < 1 ? 12 : 16), 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  notes(g, game) {
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const n of game.notes) {
      const a = clamp((n.life - n.age) * 3, 0, 1), up = 26 * (1 - Math.pow(1 - clamp(n.age / 0.5, 0, 1), 3));
      g.globalAlpha = a; g.font = `${n.size || 19}px "Bebas Neue", Impact, sans-serif`; const half = this.view.W / 2 / (this.view.scale * this.view.zoom), w = g.measureText(n.text).width / 2 + 8, x = clamp(n.x, -half + w, half - w);
      g.strokeStyle = INK.creamLight; g.lineWidth = 5; g.strokeText(n.text, x, n.y - up); g.fillStyle = n.color; g.fillText(n.text, x, n.y - up);
    }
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
// The printed parts of the interface: score, multiplier, carton label, bank button, result card.
class Hud {
  constructor(ctx, handlers) {
    const root = this.root = ctx.createRoot({ className: 'od', layer: 'overlay', input: 'passthrough' });
    root.innerHTML = `<style>
.od{font-family:"Nunito Sans",system-ui,sans-serif;color:${INK.ink};-webkit-user-select:none;user-select:none;overflow:hidden}
.od *{box-sizing:border-box}
.od button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
.od button:focus-visible{outline:3px solid ${INK.goldLit};outline-offset:2px}
.od .bebas{font-family:"Bebas Neue",Impact,sans-serif;letter-spacing:.06em;font-weight:400}
.od .serif{font-family:"DM Serif Display",Georgia,serif;font-weight:400}
.od-top{position:absolute;left:0;right:0;padding:6px 16px 0}
.od-title{text-align:center;font-size:17px;letter-spacing:.2em;color:${INK.burgundy};line-height:20px;white-space:nowrap}
.od-row{display:flex;justify-content:space-between;align-items:flex-start;margin-top:1px}
.od-score{font-size:38px;line-height:38px;color:${INK.burgundy};font-variant-numeric:lining-nums}
.od-mult{display:flex;align-items:center;gap:7px;margin-top:2px}
.od-x{font-size:20px;line-height:23px;background:${INK.burgundy};color:${INK.goldLit};padding:1px 8px 0;border-radius:3px;letter-spacing:.03em}
.od-pips{display:flex;gap:4px}.od-pips i{width:8px;height:8px;border-radius:50%;border:1.5px solid ${INK.burgundy}}.od-pips i.on{background:${INK.burgundy}}
.od-best{text-align:right}.od-best small{display:block;font-size:13px;line-height:15px;color:${INK.forest}}.od-best b{font-size:21px;line-height:23px;color:${INK.forest};font-weight:400}
.od-mute{width:44px;height:36px;margin:0 -10px 0 0!important;display:inline-flex;align-items:center;justify-content:flex-end;padding-right:10px!important}
.od-bump{animation:odb .34s ease-out}@keyframes odb{0%{transform:scale(1)}35%{transform:scale(1.16)}100%{transform:scale(1)}}
.od-tray{position:absolute;display:flex;align-items:center;padding:0 12px 0 116px;gap:10px;color:${INK.cream}}
.od-what{flex:1;min-width:0}.od-what .n{font-size:21px;line-height:22px;letter-spacing:.04em;white-space:nowrap}
.od-w{display:flex;align-items:center;gap:7px;margin-top:4px;font-size:13px;white-space:nowrap;font-weight:700;color:${INK.goldLit}}
.od-bars{display:flex;gap:2px}.od-bars i{width:5px;height:12px;background:rgba(236,208,138,.24)}.od-bars i.on{background:${INK.goldLit}}
.od-bank{flex:none;width:132px;height:64px;background:${INK.cream}!important;color:${INK.burgundy}!important;border-radius:5px;box-shadow:inset 0 0 0 2px ${INK.cream},inset 0 0 0 3.5px ${INK.gold},0 4px 0 ${INK.goldDeep};transition:transform .06s,opacity .2s}
.od-bank span{display:block;font-size:16px;line-height:18px;letter-spacing:.1em}.od-bank b{display:block;font-size:27px;line-height:29px;font-weight:400}
.od-bank:active{transform:translateY(3px);box-shadow:inset 0 0 0 2px ${INK.cream},inset 0 0 0 3.5px ${INK.gold},0 1px 0 ${INK.goldDeep}}
.od-bank[disabled]{opacity:.34;pointer-events:none}.od-bank.wait{opacity:.7}
.od-card{position:absolute;pointer-events:auto;background:${INK.cream};border-radius:8px;box-shadow:inset 0 0 0 5px ${INK.cream},inset 0 0 0 6.5px ${INK.gold},0 10px 30px rgba(30,6,12,.45);padding:18px 20px 18px;transform:translateY(130%);transition:transform .42s cubic-bezier(.2,.9,.25,1);visibility:hidden}
.od-card.on{transform:none;visibility:visible}
.od-card h2{margin:0;font-size:30px;line-height:32px;color:${INK.burgundy};letter-spacing:.05em}
.od-card .big{font-size:50px;line-height:52px;color:${INK.burgundy}}.od-card.lost .big{color:${INK.red};text-decoration:line-through;text-decoration-thickness:3px}
.od-card p{margin:2px 0 0;font-size:15px;line-height:20px;color:${INK.ink}}
.od-cols{display:flex;gap:16px;align-items:flex-end;justify-content:space-between}
.od-board{margin:10px 0 0;padding:8px 0 0;border-top:1.5px solid ${INK.creamDeep};font-size:14px;line-height:21px;min-height:30px;color:${INK.forest}}
.od-board div{display:flex;gap:8px}.od-board .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.od-board b{font-variant-numeric:tabular-nums}
.od-again{flex:none;height:56px;padding:0 24px!important;background:${INK.burgundy}!important;color:${INK.cream}!important;font-size:24px!important;border-radius:5px;box-shadow:0 4px 0 ${INK.burgundyDeep}}
.od-again:active{transform:translateY(3px);box-shadow:0 1px 0 ${INK.burgundyDeep}}
@media (max-width:385px){.od-bank{width:108px}.od-tray{gap:6px}.od-title{letter-spacing:.14em}}
@media (max-height:700px){.od-card{padding:13px 18px 12px}.od-card h2{font-size:25px;line-height:26px}.od-card .big{font-size:40px;line-height:42px}.od-again{height:48px}.od-board{margin-top:6px;padding-top:5px}}
</style>
<div class="od-top"><div class="od-title bebas">Ornamental Disaster</div><div class="od-row">
<div><div class="od-score serif" data-k="score" aria-live="off">0</div><div class="od-mult"><span class="od-x bebas" data-k="mult"></span><span class="od-pips" data-k="pips"></span></div></div>
<div class="od-best"><small class="bebas">Best</small><b class="serif" data-k="best">0</b><br><button class="od-mute" data-k="mute" aria-label="Sound"></button></div></div></div>
<div class="od-tray" data-k="tray"><div class="od-what"><div class="n bebas" data-k="name"></div><div class="od-w"><span class="od-bars" data-k="bars"></span><span data-k="weight"></span></div></div>
<button class="od-bank bebas" data-k="bank" disabled><span>Bank</span><b class="serif" data-k="bankv">0</b></button></div>
<div class="od-card" data-k="card"><h2 class="bebas" data-k="head"></h2><div class="od-cols"><div><div class="big serif" data-k="final"></div></div><button class="od-again bebas" data-k="again">Again</button></div><p data-k="why"></p><div class="od-board" data-k="board"></div></div>`;
    this.k = {}; root.querySelectorAll('[data-k]').forEach(e => { this.k[e.dataset.k] = e; });
    ctx.input.activate(this.k.bank, handlers.bank); ctx.input.activate(this.k.again, handlers.again); ctx.input.activate(this.k.mute, handlers.mute);
    this.shownScore = 0;
  }
  layout(v) {
    const k = this.k, t = k.tray.style, c = k.card.style;
    this.root.querySelector('.od-top').style.paddingTop = v.area.top + 6 + 'px';
    this.root.querySelector('.od-row').style.cssText = `max-width:560px;margin-left:auto;margin-right:auto`;
    t.left = v.trayX + v.area.left + 'px'; t.width = v.trayW - v.area.left - v.area.right + 'px'; t.top = v.trayTop + 2 + 'px'; t.height = v.trayH + 'px';
    const cw = Math.min(v.W - 24, 400); c.width = cw + 'px'; c.left = (v.W - cw) / 2 + 'px'; c.bottom = v.area.bottom + 6 + 'px';
  }
  bump(e) { e.classList.remove('od-bump'); void e.offsetWidth; e.classList.add('od-bump'); }
  score(n, bump) { this.k.score.textContent = this.k.bankv.textContent = n.toLocaleString('en-US'); this.k.bank.disabled = n <= 0; if (bump) this.bump(this.k.score); }
  best(n) { this.k.best.textContent = n.toLocaleString('en-US'); }
  mult(m, step, bump) {
    this.k.mult.textContent = '×' + m; this.k.pips.innerHTML = step ? Array.from({ length: step.need }, (_, i) => `<i class="${i < step.done ? 'on' : ''}"></i>`).join('') : '';
    if (bump) this.bump(this.k.mult);
  }
  ornament(o) { this.k.name.textContent = o ? o.name : ''; this.k.weight.textContent = o ? 'Weight ' + o.weight : ''; this.k.bars.innerHTML = o ? Array.from({ length: 8 }, (_, i) => `<i class="${i < o.weight ? 'on' : ''}"></i>`).join('') : ''; }
  hint(text) { this.k.name.textContent = text; }
  waiting(on) { this.k.bank.classList.toggle('wait', on); }
  bankable(on) { this.k.bank.disabled = !on; }
  muted(m) { this.k.mute.setAttribute('aria-pressed', String(!m)); this.k.mute.innerHTML = `<svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="${INK.forest}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.5h3.6L11 3v14l-5.4-4.500H2z" fill="${INK.forest}"/>${m ? '<path d="M15 7l5 6M20 7l-5 6"/>' : '<path d="M14.500 7a4 4 0 010 6M17.500 4.500a8 8 0 010 11"/>'}</svg>`; }
  card(o) {
    const k = this.k; if (!o) { k.card.classList.remove('on'); return; }
    k.card.classList.toggle('lost', !!o.lost); k.head.textContent = o.head; k.final.textContent = o.score.toLocaleString('en-US'); k.why.textContent = o.why; k.why.style.display = o.why ? '' : 'none'; k.card.classList.add('on');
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
    const cfg = CONFIG, caps = ctx.capabilities || {};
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
    const hud = new Hud(ctx, { bank: () => { sound.unlock(); if (!run || run.score <= 0 || !run.live) return; run.bank(); hud.waiting(run.wantBank); }, again: () => { sound.unlock(); newRun(); begin(); }, mute: () => { sound.unlock(); sound.setMuted(!sound.muted); store.set('muted', sound.muted); hud.muted(sound.muted); } });
    hud.muted(sound.muted); hud.best(best); hud.score(0); hud.mult(1, nextStep(cfg, 0));

    function layout() {
      const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };
      const keep = view; view = art.layout(ctx.width, ctx.height, area); if (keep) { view.zoom = keep.zoom; view.pan = keep.pan; }
      art.room(bg); hud.layout(view);
      if (run) { run.cancel(); run.home.x = view.home.x; run.home.y = view.home.y; run.home.t = 0; art.scene(g, run); }
    }
    ctx.onResize(layout, { immediate: true });
    ctx.markVisualReady('room');

    try { await ctx.loadScript('matter-js', '0.20.0'); }
    catch (e) { ctx.platform.error({ stage: 'matter-js', message: String(e && e.message || e) }); hud.hint('Could not load. Reopen to retry.'); ctx.platform.ready(); return; }
    if (disposed) return;
    for (const f of [['Bebas Neue', 'bebas-neue', '400'], ['DM Serif Display', 'dm-serif-display', '400'], ['Nunito Sans', 'nunito-sans', '700']]) ctx.loadFont(f[0], f[1], '1.0.0', { weight: f[2], style: 'normal' }).catch(e => ctx.platform.error({ stage: 'font', message: String(e && e.message || e) }));

    // ---- what each game event looks, sounds and feels like
    const events = {
      dealt: t => { hud.ornament(cfg.ornaments[t]); hud.waiting(false); },
      picked: t => { sound.pick(t); haptic('light'); },
      aimed: f => { if (f.band === 2) haptic('light'); },
      returned: () => {},
      hung: (it, f, placed) => { sound.attach(it.type, placed); haptic(it.weight > 4 ? 'medium' : 'light'); if (f.stress > 0.4) sound.creak(Math.min(1, f.stress)); hud.ornament(null); if (f.band === 2) hud.hint('Hold\u2026'); ctx.platform.interact({ type: 'hang', ornament: it.type }); },
      strained: (s, level) => { sound.creak(Math.min(1, s)); if (level === 3) haptic('warning'); },
      cracking: () => { sound.creak(1); haptic('warning'); },
      snapped: () => { sound.snap(); haptic('heavy'); shake = Math.max(shake, 5); hud.hint(''); },
      clink: (k, v) => sound.clink(k, v), knock: () => { sound.clink('glass', 5); haptic('medium'); },
      shatter: () => { sound.shatter(); haptic('light'); }, land: (it, v) => { if (it.type === 'glass') sound.clink('glass', v); else sound.thud(v * it.weight / 4); }, thud: v => sound.thud(v), brush: (i, a) => sound.rustle(a),
      shed: score => { track.set(score); hud.score(score, true); hud.mult(run.multiplier, nextStep(cfg, run.placed)); },
      toppled: () => { sound.topple(); haptic('error'); hud.hint(''); hud.ornament(null); hud.bankable(false); },
      crash: () => { sound.crash(); haptic('heavy'); shake = 13; },
      scored: (r, up) => {
        track.set(run.score); hud.score(run.score, true); hud.mult(run.multiplier, nextStep(cfg, run.placed), !!up); sound.reward(up, r.bonus); if (r.nerve || up) haptic('success');
        if (up) ctx.platform.milestone('multiplier_' + String(up).replace('.', '_'));
        if (!taught) { taught = true; store.set('taught', 1); }
      },
      banked: (score, how) => { track.set(score); hud.score(score); hud.bankable(false); hud.ornament(null); sound.bank(); haptic('success'); finish(score, how); },
      lost: (score, cause) => {
        hud.score(0); track.reset(); hud.mult(1, null); ctx.platform.fail({ lost: score, placed: run.placed });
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
      hud.card(null); track.reset(); hud.score(0); hud.mult(1, nextStep(cfg, 0)); hud.waiting(false); view.zoom = 1; view.pan = 0; shake = 0;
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
      render: () => { if (run) { view.jolt = shake * joltScale; art.scene(g, run); } }
    });
    ctx.onDestroy(() => { disposed = true; sound.close(); if (run) run.destroy(); });

    newRun(); art.scene(g, run);
    if (window.__OD_DEV) window.__od = { get run() { return run; }, get view() { return view; }, art, cfg, sound, hud, newRun };
    ctx.platform.ready();
  }
};

})();
