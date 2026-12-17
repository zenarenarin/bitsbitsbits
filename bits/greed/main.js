// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// GREED — take what you can, leave before it notices.
// Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_util.js ----
// =====================================================================
// GREED — shared helpers. World units: x across (-5..5), y up (0 = surface).
// =====================================================================
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const sign = v => (v < 0 ? -1 : 1);

// mulberry32: one deterministic stream per seed
function makeRng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length) % arr.length];
  r.chance = p => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const dailySeed = d => { const t = d || new Date(); return hashStr('greed-' + t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate()); };

// ---- 01_sim.js ----
// =====================================================================
// Simulation: world generation, diver, creature AI, hazards, awareness,
// scoring and the run state machine. No rendering, no DOM: it runs headless
// in node for the balancing bots (dev/bots.js).
// =====================================================================
const CFG = {
  HALF_W: 4.6, WALL: 5.4, FLOOR: -150, LAIR_Y: -136, EXIT_Y: -0.7,
  DIVER_R: 0.26,
  DESC_V: 6.4, DESC_V_DEEP: 7.6, DESC_ACC: 14,
  ASC_V: 9.2, ASC_V_HEAVY: 7.8, ASC_ACC: 15,
  LAT_V: 9.5, LAT_V_HEAVY: 5.4, LAT_A: 48, LAT_A_HEAVY: 18,
  HEAVY_W: 34,
  JAW_HALF: 1.9, BITE_GAP: 8,
  UPPER: -35, MIDDLE: -80,
  AW: { curious: 20, curiousExit: 14, awake: 45, awakeExit: 38, hunting: 75 },
  M_PER_U: 2 // metres per world unit, for the depth readouts
};
const TREASURE = {
  pearl: { score: [10, 20], weight: 1, aware: 3, r: 0.42 },
  relic: { score: [50, 100], weight: 2.5, aware: 10, r: 0.55 },
  abyssal: { score: [200, 300], weight: 5, aware: 24, r: 0.62 }
};
const GS = { READY: 'READY', DIVING: 'DIVING', ALERT: 'CREATURE_ALERT', HUNTING: 'CREATURE_HUNTING', ASCENDING: 'ASCENDING', ESCAPED: 'ESCAPED', CAUGHT: 'CAUGHT', OVER: 'GAME_OVER' };
const GS_NEXT = {
  READY: ['DIVING'],
  DIVING: ['CREATURE_ALERT', 'CREATURE_HUNTING', 'ASCENDING', 'CAUGHT', 'READY'],
  CREATURE_ALERT: ['DIVING', 'CREATURE_HUNTING', 'ASCENDING', 'CAUGHT'],
  CREATURE_HUNTING: ['ASCENDING', 'CAUGHT'],
  ASCENDING: ['ESCAPED', 'CAUGHT'],
  ESCAPED: ['GAME_OVER'],
  CAUGHT: ['GAME_OVER'],
  GAME_OVER: ['READY']
};
const CS = { DORMANT: 0, CURIOUS: 1, AWAKE: 2, HUNTING: 3 };
const CS_NAME = ['dormant', 'curious', 'awake', 'hunting'];
const DIVE_STATES = { DIVING: 1, CREATURE_ALERT: 1, CREATURE_HUNTING: 1 };

// ---------------------------------------------------------------------
// World generation: one seed fixes rocks, treasure, organisms, currents and
// the creature's temperament, so a daily seed is the same abyss for everyone.
// ---------------------------------------------------------------------
function genWorld(seed) {
  const rng = makeRng(seed);
  const W = { seed, rocks: [], treasures: [], jellies: [], groups: [] };
  W.current = { amp: rng.range(1.6, 3.2), phase: rng.range(0, TAU), freq: rng.range(0.09, 0.15) };
  W.aggr = rng.range(0.97, 1.04);
  W.lairX = rng.range(-1.4, 1.4);
  W.lairSide = rng.sign();
  const wall = CFG.WALL;
  // rock groups, top to bottom. Each records the free span it leaves.
  let y = -12 - rng.range(0, 4);
  let lastSide = rng.sign();
  while (y > -126) {
    const deep = clamp(-y / 130, 0, 1);
    const roll = rng();
    const g = { y, kind: 'ledge', blobs: [] };
    if (deep > 0.3 && roll < 0.22) {
      // a pillar boulder in the middle: two narrow passages
      g.kind = 'pillar';
      const x = rng.range(-0.7, 0.7), r = rng.range(1.0, 1.35);
      g.blobs.push({ x, y, r, tip: 0 });
      g.blobs.push({ x: x + rng.range(-0.25, 0.25), y: y + rng.range(0.6, 0.9), r: r * 0.72, tip: 0 });
    } else if (deep > 0.25 && roll < 0.42) {
      // a pair of ledges: one squeeze
      g.kind = 'squeeze';
      const gap = rng.range(2.7, 3.4), cx = rng.range(-1.2, 1.2);
      for (const s of [-1, 1]) {
        const inner = cx + s * gap / 2;
        addLedge(g, s, inner, y + rng.range(-0.5, 0.5));
      }
    } else {
      const s = rng.chance(0.7) ? -lastSide : lastSide; lastSide = s;
      const reach = rng.range(1.4, 3.6 + deep * 0.8);
      addLedge(g, s, s * (wall - reach), y);
    }
    for (const b of g.blobs) W.rocks.push(b);
    W.groups.push(g);
    y -= rng.range(9, 14) - deep * 2;
  }
  function addLedge(g, s, innerX, yy) {
    // blobs from the wall to innerX; the innermost blob's edge sits at innerX
    const len = Math.abs(s * wall - innerX);
    const n = Math.max(2, Math.round(len / 1.1) + 1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const r = lerp(1.35, 0.75, t) * rng.range(0.85, 1.1);
      // the innermost blob's edge sits exactly at innerX
      const x = lerp(s * (wall + 0.4), innerX + s * r, t);
      // the underside rises toward the tip, so nothing can wedge an ascending diver
      g.blobs.push({ x, y: yy + rng.range(-0.15, 0.15) + t * rng.range(0.25, 0.6), r, tip: -s });
    }
  }
  const rockClear = (x, y, m) => W.rocks.every(b => Math.hypot(b.x - x, b.y - y) > b.r + m);
  // bioluminescent organisms: drift across a span, always visible
  for (let i = 0; i < 40 && W.jellies.length < 7; i++) {
    const jy = rng.range(-28, -126);
    if (!W.rocks.every(b => Math.abs(b.y - jy) > b.r + 1.6)) continue;
    if (!W.jellies.every(j => Math.abs(j.y - jy) > 9)) continue;
    W.jellies.push({ x0: rng.range(-2.2, 2.2), y: jy, amp: rng.range(1.0, 2.2), freq: rng.range(0.25, 0.45), ph: rng.range(0, TAU), r: 0.42 });
  }
  const jellyClear = (x, y, m) => W.jellies.every(j => Math.abs(j.y - y) > m || Math.abs(x - j.x0) > j.amp + m);
  // treasure: limited, depth-dependent, never inside rock
  function place(type, count, y0, y1, extra) {
    let tries = 0, made = 0;
    while (made < count && tries++ < 400) {
      const ty = rng.range(y0, y1), tx = rng.range(-3.9, 3.9);
      if (!rockClear(tx, ty, TREASURE[type].r + 0.5)) continue;
      if (!W.treasures.every(t => Math.hypot(t.x - tx, t.y - ty) > 2.4)) continue;
      if (extra && !extra(tx, ty)) continue;
      const depthT = clamp((-ty - 4) / 140, 0, 1);
      const [lo, hi] = TREASURE[type].score;
      const value = Math.round((lo + (hi - lo) * clamp(depthT * 1.15 + rng.range(-0.12, 0.12), 0, 1)) / 5) * 5;
      W.treasures.push({ id: W.treasures.length, type, x: tx, y: ty, value, taken: false, ph: rng.range(0, TAU) });
      made++;
    }
  }
  place('pearl', 6, -5, -30, (x, y) => jellyClear(x, y, 0.8));
  place('pearl', 9, -30, -78, (x, y) => jellyClear(x, y, 0.8));
  place('relic', 3, -38, -80);
  place('relic', 4, -80, -122);
  // abyssal objects sit in the creature's territory, in dangerous places
  place('abyssal', 3, -104, -140, (x, y) => Math.abs(x - W.lairX) > 1.2 || y > CFG.LAIR_Y + 6);
  W.treasures.sort((a, b) => b.y - a.y);
  W.treasures.forEach((t, i) => { t.id = i; });
  return W;
}

// ---------------------------------------------------------------------
function createSim() {
  const S = { state: GS.READY, events: [] };
  let rng, W;
  const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
  S.drain = () => { const e = S.events; S.events = []; return e; };

  S.reset = function (seed, mode) {
    W = S.world = genWorld(seed);
    rng = makeRng(seed ^ 0x9E3779B9);
    S.seed = seed; S.mode = mode || 'free';
    S.state = GS.READY; S.t = 0; S.runT = 0; S.events = [];
    S.diver = { x: 1.2, y: -0.9, vx: 0, vy: 0, stun: 0, pinned: 0, boost: 0, facing: 1, tx: 1.2, nudge: 0, maxDepth: 0, spin: 0 };
    S.run = { haul: 0, weight: 0, count: { pearl: 0, relic: 0, abyssal: 0 }, collected: 0, banked: false, lost: 0, result: null, profile: 0, attacks: 0, dodges: 0, hits: 0, escapeT: 0, releaseDepth: 0 };
    S.aware = 0;
    S.creature = {
      x: W.lairX, y: CFG.LAIR_Y, vx: 0, vy: 0, state: CS.DORMANT, eye: 0, attack: null, wake: 0,
      nextAttack: 2, surge: 0, stall: 0, stun: 0, pursuing: false, lookX: 0, lookY: 0,
      laneT: [0, 0, 0], dodgeBias: 0, lastType: null, finalDone: false, clipT: 0, gaveUp: false
    };
    S.debris = [];
    S.flow = { x: 0, t: 0 }; // creature-driven current, read by the renderer
    S.timeScale = 1;
    for (const j of W.jellies) j.cool = 0;
  };

  function go(to) {
    if (S.state === to) return true;
    if (!(GS_NEXT[S.state] || []).includes(to)) return false;
    const from = S.state; S.state = to;
    emit('state', { from, to });
    return true;
  }
  S.can = to => (GS_NEXT[S.state] || []).includes(to);
  S.isDiving = () => !!DIVE_STATES[S.state];
  S.heaviness = () => smooth(S.run.weight / CFG.HEAVY_W);

  // --- input surface used by the game layer and the bots ----------------
  S.begin = function () { if (S.state !== GS.READY) return false; S.diver.tx = S.diver.x; return go(GS.DIVING); };
  S.release = function () {
    if (!S.isDiving()) return false;
    const d = S.diver;
    if (d.y > -2.2 && S.run.collected === 0) { // let go at the surface: no run happened
      S.reset(S.seed, S.mode); emit('abort'); return true;
    }
    if (!go(GS.ASCENDING)) return false;
    commitEscape();
    return true;
  };
  S.steer = function (tx) { S.diver.tx = clamp(tx + S.diver.nudge, -CFG.HALF_W, CFG.HALF_W); };
  S.finish = function () { if (S.state === GS.ESCAPED || S.state === GS.CAUGHT) go(GS.OVER); };

  function threatProfile() {
    const d = S.diver, r = S.run;
    const depthFrac = clamp(-d.y / 140, 0, 1);
    return clamp(0.3 * clamp(S.aware / 90, 0, 1) + 0.25 * depthFrac + 0.2 * S.heaviness() + 0.1 * clamp(S.runT / 45, 0, 1) + 0.15 * clamp(r.count.abyssal / 2, 0, 1), 0, 1);
  }
  function commitEscape() {
    const c = S.creature, r = S.run;
    r.profile = threatProfile();
    r.releaseDepth = -S.diver.y;
    c.pursuing = true;
    if (c.state < CS.AWAKE) { setCState(Math.max(CS.CURIOUS, c.state + 1)); }
    // the creature recognises the escape: a beat of realisation before pursuit
    if (!c.attack) c.nextAttack = Math.max(c.nextAttack, 0.8);
    emit('commit', { profile: r.profile });
  }
  function setCState(s) {
    const c = S.creature;
    if (s === c.state) return;
    const from = c.state; c.state = s;
    if (s === CS.HUNTING) { c.wake = 1.2; c.nextAttack = Math.max(c.nextAttack, 1.4); }
    emit('cstate', { from, to: s });
  }

  // --- awareness: treasure strongest, then depth, time and proximity -----
  function updateAwareness(dt) {
    const d = S.diver, c = S.creature;
    if (!S.isDiving()) return;
    const depthFrac = clamp(-d.y / 140, 0, 1);
    let rate = 0.25 + 1.7 * depthFrac * depthFrac;
    if (S.runT > 15) rate += 0.03 * (S.runT - 15);
    const dist = Math.hypot(d.x - c.x, d.y - c.y);
    if (dist < 30) rate += (30 - dist) * 0.14;
    S.aware += rate * dt;
    evalCState();
    // touching its territory wakes it at once
    if (dist < 7 && c.state < CS.HUNTING) { S.aware = Math.max(S.aware, CFG.AW.hunting); emit('territory'); evalCState(); }
  }
  function evalCState() {
    const c = S.creature, A = S.aware, T = CFG.AW;
    if (c.state < CS.HUNTING) {
      // thresholds with hysteresis; hunting never relaxes within a run
      let s = c.state;
      if (A >= T.hunting) s = CS.HUNTING;
      else if (s === CS.AWAKE && A < T.awakeExit) s = CS.CURIOUS;
      else if (s === CS.CURIOUS && A < T.curiousExit) s = CS.DORMANT;
      else if (A >= T.awake) s = Math.max(s, CS.AWAKE);
      else if (A >= T.curious) s = Math.max(s, CS.CURIOUS);
      setCState(s);
    }
    if (S.isDiving()) {
      if (c.state === CS.HUNTING) go(GS.HUNTING);
      else if (c.state === CS.AWAKE) go(GS.ALERT);
      else if (S.state === GS.ALERT) go(GS.DIVING);
    }
  }

  // --- treasure: collection is atomic (taken flag flips once) -----------
  function collect() {
    const d = S.diver, r = S.run;
    if (!(S.isDiving() || S.state === GS.ASCENDING)) return;
    for (const t of W.treasures) {
      if (t.taken || Math.abs(t.y - d.y) > 1.2) continue;
      const def = TREASURE[t.type];
      if (Math.hypot(t.x - d.x, t.y - d.y) > def.r + CFG.DIVER_R) continue;
      t.taken = true;
      r.haul += t.value; r.weight += def.weight; r.count[t.type]++; r.collected++;
      if (S.isDiving()) {
        const mult = (1 + 0.06 * (r.collected - 1)) * (1 + 0.5 * clamp(-d.y / 140, 0, 1));
        S.aware += def.aware * mult;
        evalCState();
      }
      emit('collect', { kind: t.type, value: t.value, x: t.x, y: t.y, id: t.id });
    }
  }

  // --- diver -------------------------------------------------------------
  function stepDiver(dt) {
    const d = S.diver, h = S.heaviness();
    const asc = S.state === GS.ASCENDING;
    const maxV = lerp(CFG.LAT_V, CFG.LAT_V_HEAVY, h);
    let A = lerp(CFG.LAT_A, CFG.LAT_A_HEAVY, h);
    const desired = clamp((d.tx - d.x) * 7, -maxV, maxV);
    if (desired * d.vx < 0) A *= 1 - 0.35 * h;   // heavier hauls recover slower from reversals
    if (d.stun > 0) A *= 0.25;
    d.vx = approach(d.vx, desired, A * dt);
    // forces: ambient current (deep), creature current, stun knock already in vx
    const depthFrac = clamp(-d.y / 140, 0, 1);
    const amb = W.current.amp * Math.sin(d.y * W.current.freq + W.current.phase) * depthFrac * depthFrac;
    d.vx += (amb + S.flow.x) * dt;
    d.x += d.vx * dt;
    let vt;
    if (asc) {
      vt = lerp(CFG.ASC_V, CFG.ASC_V_HEAVY, h) * (d.pinned > 0 ? 0.55 : 1) * (d.stun > 0 ? 0.35 : 1) + d.boost;
    } else if (S.isDiving()) vt = -lerp(CFG.DESC_V, CFG.DESC_V_DEEP, depthFrac) * (d.stun > 0 ? 0.3 : 1);
    else vt = 0;
    d.vy = approach(d.vy, vt, (asc ? CFG.ASC_ACC : CFG.DESC_ACC) * dt);
    d.y += d.vy * dt;
    d.stun = Math.max(0, d.stun - dt); d.pinned = Math.max(0, d.pinned - dt); d.boost = Math.max(0, d.boost - 4 * dt);
    if (Math.abs(d.vx) > 0.4) d.facing = sign(d.vx);
    // rocks: push out along the normal and drop the velocity into it
    const R = CFG.DIVER_R;
    for (const b of W.rocks) {
      if (Math.abs(b.y - d.y) > b.r + 1) continue;
      const dx = d.x - b.x, dy = d.y - b.y, dist = Math.hypot(dx, dy), m = b.r + R;
      if (dist < m && dist > 1e-6) {
        const nx = dx / dist, ny = dy / dist;
        d.x = b.x + nx * m; d.y = b.y + ny * m;
        const vn = d.vx * nx + d.vy * ny;
        if (vn < 0) { d.vx -= vn * nx; d.vy -= vn * ny; }
        // water flows around rock: pressed against one, the diver slides toward open water
        if ((asc && ny < -0.2) || (!asc && ny > 0.2)) {
          const out = b.tip || (Math.abs(nx) > 0.15 ? sign(nx) : sign(d.x - b.x + (d.x >= 0 ? -0.01 : 0.01)));
          d.vx += out * 14 * dt;
          // and the steering target drifts with it, so a still finger never pins the diver
          const nd = out * 4.5 * dt;
          d.nudge += nd; d.tx = clamp(d.tx + nd, -CFG.HALF_W, CFG.HALF_W);
        }
      }
    }
    if (d.x < -CFG.HALF_W) { d.x = -CFG.HALF_W; if (d.vx < 0) d.vx = 0; }
    if (d.x > CFG.HALF_W) { d.x = CFG.HALF_W; if (d.vx > 0) d.vx = 0; }
    if (d.y < CFG.FLOOR + 1) { d.y = CFG.FLOOR + 1; if (d.vy < 0) d.vy = 0; }
    if (d.y > -0.5 && S.isDiving()) d.y = Math.min(d.y, -0.5);
    d.maxDepth = Math.max(d.maxDepth, -d.y);
    // lane history for the creature's predictions (decays over ~6 s)
    if (asc) {
      const c = S.creature, k = Math.exp(-dt / 6);
      for (let i = 0; i < 3; i++) c.laneT[i] *= k;
      c.laneT[d.x < -1.6 ? 0 : d.x > 1.6 ? 2 : 1] += dt;
    }
  }

  // --- hazards: drifting organisms, falling debris -----------------------
  S.jellyPos = j => j.x0 + j.amp * Math.sin(j.freq * S.t + j.ph);
  function stepHazards(dt) {
    const d = S.diver, c = S.creature;
    const playing = S.isDiving() || S.state === GS.ASCENDING;
    for (const j of W.jellies) {
      j.cool = Math.max(0, j.cool - dt);
      if (!playing || j.cool > 0) continue;
      const jx = S.jellyPos(j), jy = j.y + Math.sin(S.t * 0.8 + j.ph) * 0.25;
      if (Math.hypot(jx - d.x, jy - d.y) < j.r + CFG.DIVER_R) {
        j.cool = 1.2; knock(sign(d.x - jx) * 6, 0.45);
        if (S.isDiving()) { S.aware += 6; evalCState(); } else surge(0.35);
        emit('sting', { x: jx, y: jy });
      }
    }
    // debris loosened by the pursuit, with a dust warning before it falls
    if (S.state === GS.ASCENDING && c.state === CS.HUNTING && S.run.profile > 0.35 && d.y < -18) {
      c.debrisT = (c.debrisT == null ? 2.5 : c.debrisT) - dt;
      // debris only falls in a quiet window: it must land before the next attack winds up
      const quiet = !c.attack && c.nextAttack > 1.9;
      if (c.debrisT <= 0 && quiet && S.debris.length < 2) {
        c.debrisT = rng.range(3.2, 5.2) * lerp(1.3, 0.8, S.run.profile);
        const x = clamp(d.x + rng.range(-1.8, 1.8), -4.2, 4.2);
        S.debris.push({ x, y: d.y + 14, vy: -4.5, r: rng.range(0.38, 0.55), warn: 1.0, hit: false });
        emit('debris', { x });
      }
    }
    for (let i = S.debris.length - 1; i >= 0; i--) {
      const b = S.debris[i];
      if (b.warn > 0) { b.warn -= dt; b.y += d.vy * dt; continue; } // the warning rides with the view
      b.y += b.vy * dt;
      if (!b.hit && playing && Math.hypot(b.x - d.x, b.y - d.y) < b.r + CFG.DIVER_R) {
        b.hit = true; knock(sign(d.x - b.x) * 5, 0.5); surge(0.35); emit('struck', { x: b.x, y: b.y });
      }
      if (b.y < d.y - 16) S.debris.splice(i, 1);
    }
  }
  function knock(vx, stun) { const d = S.diver; d.vx = vx; d.stun = Math.max(d.stun, stun); d.spin = 1; }
  function surge(t) { S.creature.surge = Math.max(S.creature.surge, t); }

  // --- creature ------------------------------------------------------------
  const gapNow = () => S.diver.y - S.creature.y;
  function rockBetween(x, yLow, yHigh, half) {
    for (const b of W.rocks) {
      if (b.y < yLow - b.r || b.y > yHigh + b.r) continue;
      if (Math.abs(b.x - x) < b.r + half * 0.55) return b;
    }
    return null;
  }
  function stepCreature(dt) {
    const c = S.creature, d = S.diver, r = S.run, P = r.profile;
    const asc = S.state === GS.ASCENDING;
    c.wake = Math.max(0, c.wake - dt); c.surge = Math.max(0, c.surge - dt); c.stall = Math.max(0, c.stall - dt); c.stun = Math.max(0, c.stun - dt); c.clipT = Math.max(0, c.clipT - dt);
    const eyeT = [0.04, 0.55, 0.9, 1][c.state];
    c.eye = approach(c.eye, eyeT, dt * (c.state >= CS.AWAKE ? 1.2 : 0.35));
    c.lookX = damp(c.lookX, d.x, 3, dt); c.lookY = damp(c.lookY, d.y, 3, dt);
    if (c.attack) { stepAttack(dt); return; }
    const gap = gapNow();
    let ty = c.y, tx = c.x, vmax = 1;
    if (S.state === GS.ESCAPED || c.gaveUp) { ty = CFG.LAIR_Y; vmax = 4; tx = W.lairX; }
    else if (asc || S.state === GS.CAUGHT) {
      c.vy = approach(c.vy, pursuitVy(), 7 * dt);
      c.y += c.vy * dt;
      // drift under the diver's predicted route
      const pred = d.x + d.vx * 0.4;
      c.vx = approach(c.vx, clamp((pred - c.x) * 1.5, -3, 3), 6 * dt);
      c.x += c.vx * dt;
      if (c.y > -10) { c.y = -10; c.vy = Math.min(c.vy, 0); }
      if (d.y > -12 && !c.gaveUp && gap > 6) { c.gaveUp = true; emit('giveup'); }
    } else if (S.isDiving() || S.state === GS.READY) {
      if (c.state === CS.DORMANT) { tx = W.lairX; ty = CFG.LAIR_Y; vmax = 0.6; }
      else if (c.state === CS.CURIOUS) { tx = lerp(W.lairX, d.x, 0.4); ty = Math.max(CFG.LAIR_Y, d.y - 50); vmax = 1.6; }
      else if (c.state === CS.AWAKE) { tx = d.x * 0.8; ty = d.y - 22; vmax = 6; }
      else { tx = d.x; ty = d.y - lerp(12, 7, threatProfile()); vmax = c.wake > 0 ? 4 : 10 + (c.surge > 0 ? 5 : 0); }
      c.vy = approach(c.vy, clamp((ty - c.y) * 0.8, -vmax, vmax), 5 * dt);
      c.vx = approach(c.vx, clamp((tx - c.x) * 0.8, -vmax * 0.6, vmax * 0.6), 4 * dt);
      c.y += c.vy * dt; c.x += c.vx * dt;
      c.y = Math.min(c.y, -10);
    }
    c.x = clamp(c.x, -4.2, 4.2);
    // it never presses into the diver without an attack
    if (S.state !== GS.ESCAPED && c.y > d.y - 1.4) { c.y = d.y - 1.4; c.vy = Math.min(c.vy, d.vy); }
    // attack scheduling
    const hunting = c.state === CS.HUNTING && c.wake <= 0;
    const canAttack = (asc && c.state >= CS.AWAKE && !c.gaveUp && d.y < -12) || (S.isDiving() && hunting);
    if (canAttack) {
      c.nextAttack -= dt;
      const debrisNear = S.debris.some(b => !b.hit && b.y - d.y > -2 && b.y - d.y < 15);
      if (c.nextAttack <= 0 && d.stun <= 0.05 && !debrisNear) selectAttack();
    }
  }

  // Pursuit during the escape: base speed from the threat profile, a closing
  // burst while far behind (visible as a surge), slower while stalled or stunned.
  function pursuitVy(k) {
    const c = S.creature, P = S.run.profile, gap = gapNow();
    const vc = CFG.ASC_V * lerp(0.72, 1.04, P) * W.aggr;
    const G0 = lerp(11, 3.5, P);
    const boost = clamp((gap - G0) * 0.6, 0, 3 + 8 * P) + (c.surge > 0 ? 6 : 0);
    let vy = c.state >= CS.AWAKE ? vc + boost : vc * 0.6;
    if (c.stall > 0) vy *= 0.4;
    if (c.stun > 0) vy = -2;
    if (c.wake > 0) vy *= 0.5;
    return vy * (k == null ? 1 : k);
  }
  // Attack selection: distance, state, diver position and history, previous attack.
  function selectAttack() {
    const c = S.creature, d = S.diver, P = S.state === GS.ASCENDING ? S.run.profile : threatProfile();
    const gap = gapNow();
    const asc = S.state === GS.ASCENDING;
    const lungeRange = lerp(8.5, 10.5, P);
    const final = asc && d.y > -26 && !c.finalDone && gap < 16;
    const opts = [];
    if (gap <= lungeRange || final || gap < 3) {
      const tgt = lungeTarget();
      const blocked = rockBetween(tgt, c.y, d.y + 1, CFG.JAW_HALF);
      opts.push(['lunge', (gap < 5 || c.followUp ? 8 : 4) * (blocked ? 0.15 : 1) * (final ? 4 : 1)]);
    }
    if (asc && !final && !c.followUp && gap >= 3 && gap <= 17 && sweepPlan()) opts.push(['sweep', 2.2]);
    if (asc && !final && !c.followUp && gap >= 5 && gap <= 45) {
      const lane = c.laneT, tot = lane[0] + lane[1] + lane[2] + 1e-6;
      const dom = Math.max(lane[0], lane[1], lane[2]) / tot;
      opts.push(['current', 1.4 + (dom > 0.6 ? 1.6 : 0)]);
    }
    if (c.followUp && opts.some(o => o[0] === 'lunge')) for (const o of opts) if (o[0] !== 'lunge') o[1] = 0;
    for (const o of opts) if (o[0] === c.lastType) o[1] *= o[0] === 'lunge' && gap < 5 ? 0.8 : 0.25;
    const tot = opts.reduce((s, o) => s + o[1], 0);
    if (tot <= 0) { c.nextAttack = 0.4; return; }
    let pick = rng() * tot, type = opts[0][0];
    for (const o of opts) { pick -= o[1]; if (pick <= 0) { type = o[0]; break; } }
    c.followUp = false;
    startAttack(type, final && type === 'lunge');
  }
  function lungeTarget() {
    const c = S.creature, d = S.diver;
    // anticipate the route, and lean into the side this diver usually dodges to
    return clamp(d.x + d.vx * 0.25 + c.dodgeBias * 0.9, -4.1, 4.1);
  }
  function maxTravel(v0, toward, A, vmax, T) {
    // distance reachable in T moving in direction `toward`, starting at velocity v0 along it
    let v = v0 * toward, x = 0, t = 0;
    const st = 1 / 60;
    while (t < T) { v = Math.min(vmax, v + A * st); x += v * st; t += st; }
    return x;
  }
  function sweepPlan() {
    const d = S.diver, c = S.creature, h = S.heaviness();
    const tele = 0.85 + 0.3 * h + 0.3;
    const A = lerp(CFG.LAT_A, CFG.LAT_A_HEAVY, h) * (1 - 0.35 * h), vmax = lerp(CFG.LAT_V, CFG.LAT_V_HEAVY, h);
    const lane = c.laneT;
    const prefer = d.x > 0.3 ? 1 : d.x < -0.3 ? -1 : (lane[2] > lane[0] ? 1 : -1);
    for (const side of [prefer, -prefer]) {
      // side = where the tendril comes from; it covers x*side >= reach*side
      const avail = maxTravel(d.vx, -side, A, vmax, tele + 0.2) * 0.75;
      let reach = side * -1.0;
      const need = x => Math.max(0, (x - (reach - side * (CFG.DIVER_R + 0.2))) * side);
      while (need(d.x) > avail && reach * side < 1.8) reach += side * 0.2;
      if (need(d.x) > avail) continue;
      const bandY = d.y + lerp(CFG.ASC_V, CFG.ASC_V_HEAVY, h) * (tele + 0.2);
      // a rock in the band stops the tendril (cover); never sweep when the safe side is walled off
      const safeX = reach - side * 1.4;
      const wall = W.rocks.some(b => Math.abs(b.y - bandY) < b.r + 1.2 && Math.abs(b.x - safeX) < b.r + 0.6);
      if (wall) continue;
      return { side, reach, bandY, tele: tele - 0.3 };
    }
    return null;
  }
  function startAttack(type, final) {
    const c = S.creature, d = S.diver, h = S.heaviness();
    const a = { type, phase: 'anticipate', t: 0, final: !!final, gap0: gapNow(), dodgeX0: d.x };
    if (type === 'lunge') {
      a.dur = { anticipate: 0.3, telegraph: 0.55 + 0.25 * h + (final ? 0.15 : 0), execute: 0.3, recover: 0.9 };
      if (final) c.finalDone = true;
    } else if (type === 'sweep') {
      const p = sweepPlan();
      if (!p) { c.nextAttack = 0.5; return; }
      Object.assign(a, p);
      a.front = p.side * 6.2;
      a.dur = { anticipate: 0.3, telegraph: p.tele, execute: 0.42, hold: 0.15, recover: 0.7 };
    } else {
      a.dir = Math.abs(d.x) > 0.8 ? sign(d.x) : rng.sign();
      // strong, but always weaker than the diver's own counter-steer at this haul
      const Aeff = lerp(CFG.LAT_A, CFG.LAT_A_HEAVY, h) * (1 - 0.35 * h);
      a.force = Aeff * (0.55 + 0.25 * S.run.profile);
      a.dur = { anticipate: 0.25, telegraph: 0.9, execute: 1.5, recover: 0.4 };
    }
    c.attack = a; c.lastType = type; S.run.attacks++;
    emit('attack', { kind: type, phase: 'anticipate', final: a.final });
  }
  const PHASES = { lunge: ['anticipate', 'telegraph', 'execute', 'recover'], sweep: ['anticipate', 'telegraph', 'execute', 'hold', 'recover'], current: ['anticipate', 'telegraph', 'execute', 'recover'] };
  function nextPhase(a) {
    const list = PHASES[a.type], i = list.indexOf(a.phase);
    a.t = 0;
    if (i + 1 >= list.length) return false;
    a.phase = list[i + 1];
    emit('attack', { kind: a.type, phase: a.phase });
    return true;
  }
  function endAttack() {
    const c = S.creature, P = S.state === GS.ASCENDING ? S.run.profile : threatProfile();
    c.attack = null;
    c.nextAttack = c.followUp ? 0.35 : lerp(1.4, 0.5, P) * (S.state === GS.ASCENDING ? 1 : 1.3);
    S.flow.x = 0;
  }
  function stepAttack(dt) {
    const c = S.creature, d = S.diver, a = c.attack;
    a.t += dt;
    // fairness: if something else stunned the diver mid-warning, the warning waits
    if (d.stun > 0 && (a.phase === 'anticipate' || a.phase === 'telegraph')) { a.t -= dt; a.held = (a.held || 0) + dt; }
    const asc = S.state === GS.ASCENDING;
    // keep pace while winding up; it never closes on the diver without striking
    const follow = (k) => {
      const vy = asc ? pursuitVy(k) : clamp((d.y - 8 - c.y) * 0.8, -3, 3);
      c.vy = approach(c.vy, vy, 8 * dt); c.y += c.vy * dt;
      if (c.y > d.y - 1.4) c.y = d.y - 1.4;
    };
    if (S.state === GS.CAUGHT || S.state === GS.ESCAPED || S.state === GS.OVER) { c.attack = null; return; }
    if (a.type === 'lunge') {
      if (a.phase === 'anticipate') { follow(0.97); if (a.t >= a.dur.anticipate) { a.targetX = lungeTarget(); nextPhase(a); a.dodgeX0 = d.x; } }
      else if (a.phase === 'telegraph') {
        follow(0.95);
        c.x = approach(c.x, a.targetX, 7 * dt);
        if (a.t >= a.dur.telegraph) { a.fromY = c.y; a.toY = d.y + 1.6; a.blocked = rockBetween(a.targetX, c.y, d.y + 1, CFG.JAW_HALF); nextPhase(a); a.hitDone = false; }
      } else if (a.phase === 'execute') {
        const k = smooth(a.t / a.dur.execute);
        // the jaws commit to the diver's height (or stop under the rock that covers them)
        const toY = a.blocked ? Math.max(a.fromY, Math.min(d.y + 1.6, a.blocked.y - a.blocked.r - 0.8)) : d.y + 1.6;
        const stop = toY;
        c.y = lerp(a.fromY, toY, k);
        c.x = approach(c.x, a.targetX, 4 * dt);
        if (a.blocked && k >= 1 && !a.hitDone) { a.hitDone = true; c.stun = 1.0; emit('blocked', { x: a.targetX, y: stop }); }
        if (!a.blocked && !a.hitDone && c.y >= d.y - 0.4) {
          a.hitDone = true;
          const dx = Math.abs(d.x - a.targetX), m = CFG.JAW_HALF + CFG.DIVER_R;
          const moved = d.x - a.dodgeX0;
          if (Math.abs(moved) > 0.6) c.dodgeBias = clamp(c.dodgeBias * 0.6 + sign(moved) * 0.4, -1, 1);
          if (dx < m) {
            if (a.gap0 <= CFG.BITE_GAP || c.clipT > 0) { caught('lunge'); return; }
            knock(sign(d.x - a.targetX) * 6, 0.6); c.clipT = 4; S.run.hits++; a.clipped = true;
            emit('hit', { kind: 'lunge' });
          } else {
            S.run.dodges++; d.boost = 3.5; c.stall = 0.9;
            emit('dodge', { kind: 'lunge', close: dx - m < 0.7, margin: dx - m });
          }
        }
        if (a.t >= a.dur.execute) nextPhase(a);
      } else if (a.phase === 'recover') {
        // overshoot, then sink back under the diver
        if (a.clipped) {
          // it has the diver's scent: it stays right underneath
          c.y = damp(c.y, d.y - 3, 4, dt); c.vy = d.vy;
        } else {
          const vy = Math.min(-3, d.vy - 5);
          c.vy = approach(c.vy, vy, 10 * dt); c.y += c.vy * dt;
        }
        if (a.t >= a.dur.recover) { endAttack(); if (a.clipped) c.nextAttack = 0.8; }
      }
    } else if (a.type === 'sweep') {
      follow(0.95);
      if (a.phase === 'anticipate' && a.t >= a.dur.anticipate) nextPhase(a);
      else if (a.phase === 'telegraph') {
        S.flow.t = a.side; // particles begin to lean away from the incoming side
        if (a.t >= a.dur.telegraph) { nextPhase(a); a.stopAt = sweepStop(a); }
      } else if (a.phase === 'execute' || a.phase === 'hold') {
        if (a.phase === 'execute') { const k = smooth(a.t / a.dur.execute); a.front = lerp(a.side * 6.2, a.stopAt, k); }
        sweepHit(a);
        if (a.t >= a.dur[a.phase]) {
          if (a.phase === 'hold' && !a.hitDone) { a.hitDone = true; S.run.dodges++; c.stall = 0.8; emit('dodge', { kind: 'sweep', close: Math.abs(d.x - a.front) < 0.9 }); }
          nextPhase(a);
        }
      } else if (a.phase === 'recover') {
        a.front = lerp(a.stopAt, a.side * 6.2, smooth(a.t / a.dur.recover));
        S.flow.t = 0;
        if (a.t >= a.dur.recover) endAttack();
      }
    } else if (a.type === 'current') {
      follow(0.95);
      if (a.phase === 'anticipate' && a.t >= a.dur.anticipate) nextPhase(a);
      else if (a.phase === 'telegraph') { S.flow.t = a.dir; if (a.t >= a.dur.telegraph) nextPhase(a); }
      else if (a.phase === 'execute') {
        const k = Math.min(1, a.t / 0.3) * Math.min(1, (a.dur.execute - a.t) / 0.3);
        S.flow.x = a.dir * a.force * k;
        c.x = approach(c.x, a.dir * 3, 2.5 * dt);
        if (d.x * a.dir > 4.0 && d.pinned <= 0) { d.pinned = a.dur.execute - a.t + 0.5; a.pinned = true; emit('pinned', { dir: a.dir }); surge(0.6); }
        if (a.t >= a.dur.execute) {
          S.flow.x = 0;
          if (!a.pinned) { S.run.dodges++; d.boost = 2.5; emit('dodge', { kind: 'current', close: false }); }
          else { S.run.hits++; c.followUp = true; }
          nextPhase(a);
        }
      } else if (a.phase === 'recover') { S.flow.t = 0; if (a.t >= a.dur.recover) { endAttack(); if (a.pinned) c.nextAttack = 0.6; } }
    }
  }
  function sweepStop(a) {
    // the tendril stops at the first rock on its path inside the band
    let stop = a.reach;
    for (const b of W.rocks) {
      if (Math.abs(b.y - a.bandY) > b.r + 1.2) continue;
      const edge = b.x + a.side * b.r;
      if ((edge - stop) * a.side > 0 && (edge * a.side) < 6) stop = edge;
    }
    return stop;
  }
  function sweepHit(a) {
    const d = S.diver;
    if (a.hitDone) return;
    if (Math.abs(d.y - a.bandY) > 1.5) return;
    if ((d.x - a.front) * a.side >= -CFG.DIVER_R) {
      a.hitDone = true; S.run.hits++;
      knock(-a.side * 7, 0.5); surge(0.45);
      S.creature.followUp = true; // a struck diver is followed by a strike
      emit('hit', { kind: 'sweep' });
    }
  }
  function caught(by) {
    const r = S.run;
    if (!go(GS.CAUGHT)) return;
    r.lost = r.haul; r.result = 'caught';
    S.creature.attack = null; S.flow.x = 0;
    emit('caught', { by, lost: r.haul });
  }

  // --- main step ---------------------------------------------------------
  S.step = function (dt) {
    dt = Math.min(dt, 1 / 20);
    S.t += dt;
    const playing = S.isDiving() || S.state === GS.ASCENDING;
    if (playing) S.runT += dt;
    if (S.state === GS.ASCENDING) S.run.escapeT += dt;
    if (playing) stepDiver(dt);
    if (playing) collect();
    updateAwareness(dt);
    stepHazards(dt);
    stepCreature(dt);
    if (S.state === GS.ASCENDING && S.diver.y >= CFG.EXIT_Y) escaped();
  };
  function escaped() {
    const r = S.run;
    if (r.banked) return;
    if (!go(GS.ESCAPED)) return;
    r.banked = true; r.result = 'escaped';
    S.creature.attack = null; S.flow.x = 0; S.creature.gaveUp = true;
    emit('escaped', { banked: r.haul });
  }
  S.reset(1);
  return S;
}

// ---- 02_art.js ----
// =====================================================================
// Procedural painterly textures (Canvas2D). Rough organic edges, grain,
// dry-brush streaks; a palette of navy, olive, teal and aged yellow.
// =====================================================================
const PAL = {
  ink: '#070c16', navy: '#0d1624', midnight: '#13223a', teal: '#2c4a4f', olive: '#5d6a4c', moss: '#7d8660',
  bone: '#d8cf9e', parchment: '#efe2a8', gold: '#e9c35a', amber: '#f3d27a', bio: '#9fd3e0', bioDeep: '#4f8fae'
};
function mkCanvas(w, h) {
  // OffscreenCanvas where available; otherwise a hidden SDK canvas (Art.surface is set by the game from ctx)
  const c = typeof OffscreenCanvas !== 'undefined' && !Art.domCanvas ? new OffscreenCanvas(w, h) : Art.surface();
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const Art = { domCanvas: typeof OffscreenCanvas === 'undefined', surface: null };
Art.rng = makeRng(0xA17);
// soft noisy speckle grain, clipped to existing alpha
Art.grain = function (g, w, h, n, alpha, light) {
  const r = Art.rng;
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < n; i++) {
    const v = light ? 200 + r() * 55 : r() * 60;
    g.fillStyle = `rgba(${v},${v * 0.98},${v * 0.85},${alpha * r()})`;
    const s = r() < 0.9 ? 1 + r() * 1.6 : 2 + r() * 4;
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.restore();
};
// dry-brush strokes in a direction, clipped to alpha
Art.strokes = function (g, w, h, n, color, alpha, ang, len, width) {
  const r = Art.rng;
  g.save(); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, a = ang + (r() - 0.5) * 0.5, l = len * (0.4 + r());
    g.globalAlpha = alpha * (0.3 + r() * 0.7); g.lineWidth = width * (0.3 + r());
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * l * 0.2, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * l * 0.2, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();
};
// closed shape from polar noise: rough organic edge
Art.blobPath = function (g, cx, cy, rx, ry, rough, seed, steps) {
  const r = makeRng(seed), N = steps || 64, ph = [r() * TAU, r() * TAU, r() * TAU];
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const k = 1 + rough * (0.5 * Math.sin(a * 3 + ph[0]) + 0.3 * Math.sin(a * 7 + ph[1]) + 0.2 * Math.sin(a * 13 + ph[2])) + rough * 0.25 * (r() - 0.5);
    const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
};
Art.glow = function (size, rgb, core, falloff) {
  const [c, g] = mkCanvas(size, size), h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, `rgba(${rgb},${core})`);
  gr.addColorStop(falloff || 0.25, `rgba(${rgb},${core * 0.35})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
};
Art.rock = function (seed) {
  const S = 256, [c, g] = mkCanvas(S, S);
  Art.blobPath(g, S / 2, S / 2, S * 0.44, S * 0.44, 0.13, seed, 72);
  const gr = g.createLinearGradient(0, 0, 0, S);
  gr.addColorStop(0, '#2a3a44'); gr.addColorStop(0.35, '#16222f'); gr.addColorStop(1, '#080d17');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, S, S, 40, '#3c5058', 0.35, -0.4, 50, 5);
  Art.strokes(g, S, S, 30, '#05080f', 0.5, 0.6, 60, 6);
  // a pale rim of surface light along the top edge
  g.save(); g.globalCompositeOperation = 'source-atop';
  const rim = g.createLinearGradient(0, S * 0.05, 0, S * 0.3);
  rim.addColorStop(0, 'rgba(190,190,140,0.45)'); rim.addColorStop(1, 'rgba(190,190,140,0)');
  g.fillStyle = rim; g.fillRect(0, 0, S, S * 0.35); g.restore();
  Art.grain(g, S, S, 1400, 0.35);
  return c;
};
// tall strip of distant formations (silhouettes), for the parallax layers
Art.farStrip = function (seed, w, h, color, kind) {
  const [c, g] = mkCanvas(w, h), r = makeRng(seed);
  g.fillStyle = color;
  // rock columns from both sides, with ruin fragments
  for (const side of [0, 1]) {
    let y = 0;
    g.beginPath(); g.moveTo(side ? w : 0, 0);
    while (y < h) {
      const reach = (kind === 'ruins' ? 0.1 : 0.16) * w + r() * w * (kind === 'ruins' ? 0.1 : 0.14);
      const x = side ? w - reach : reach, ny = y + 40 + r() * 110;
      // rounded, eroded silhouettes rather than zig-zags
      g.quadraticCurveTo(x + (side ? -1 : 1) * r() * 40, y + (ny - y) * 0.5, x + (r() - 0.5) * 24, ny);
      y = ny;
    }
    g.lineTo(side ? w : 0, h); g.closePath(); g.fill();
  }
  if (kind === 'ruins') {
    // faint underwater structures: arches, columns, broken stairs
    for (let i = 0; i < 6; i++) {
      const x = w * (0.2 + r() * 0.6), y = r() * h, cw = 16 + r() * 26, ch = 120 + r() * 260;
      g.globalAlpha = 0.5 + r() * 0.4;
      g.fillRect(x - cw / 2, y, cw, ch);
      if (r() < 0.5) { g.beginPath(); g.arc(x + cw * 2.2, y + 6, cw * 2.2, Math.PI, 0); g.lineWidth = cw * 0.7; g.strokeStyle = color; g.stroke(); g.fillRect(x + cw * 3.8, y, cw, ch * 0.7); }
    }
    g.globalAlpha = 1;
  }
  Art.strokes(g, w, h, 90, 'rgba(0,0,0,0.5)', 0.4, 1.4, 120, 10);
  Art.grain(g, w, h, 2500, 0.25);
  return c;
};
// side walls framing the play column (inner edge rough), like the dark frame of the reference
Art.wall = function (seed) {
  const w = 256, h = 1024, [c, g] = mkCanvas(w, h), r = makeRng(seed);
  g.beginPath(); g.moveTo(0, 0);
  for (let y = 0; y <= h; y += 16) g.lineTo(w * (0.55 + 0.18 * Math.sin(y * 0.011 + seed) + 0.08 * Math.sin(y * 0.047) + (r() - 0.5) * 0.06), y);
  g.lineTo(0, h); g.closePath();
  const gr = g.createLinearGradient(w, 0, 0, 0);
  gr.addColorStop(0, '#1a2836'); gr.addColorStop(0.4, '#0e1724'); gr.addColorStop(1, '#060a12');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, w, h, 80, '#2e4048', 0.3, 1.5, 120, 6);
  Art.strokes(g, w, h, 60, '#04070d', 0.5, 1.3, 140, 9);
  Art.grain(g, w, h, 3000, 0.3);
  return c;
};

// --- treasure --------------------------------------------------------------
Art.pearl = function () {
  const S = 64, [c, g] = mkCanvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h - 5, h - 6, 1, h, h, 15);
  gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.5, '#f1dc96'); gr.addColorStop(1, '#a88d45');
  g.fillStyle = gr; g.beginPath(); g.arc(h, h, 14, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(h - 5, h - 6, 3, 0, TAU); g.fill();
  return c;
};
Art.relic = function (v) {
  const S = 128, [c, g] = mkCanvas(S, S), h = S / 2;
  g.translate(h, h);
  const gold = g.createLinearGradient(-40, -40, 40, 40);
  gold.addColorStop(0, '#fbe7a1'); gold.addColorStop(0.45, '#d9a842'); gold.addColorStop(1, '#6e4f19');
  g.fillStyle = gold; g.strokeStyle = '#4a3410'; g.lineWidth = 3;
  if (v === 0) {
    // broken gear of an old machine
    g.beginPath();
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU * 0.8 + 0.4, R = i % 2 ? 34 : 42; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
    g.lineTo(0, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3b2a0c'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill();
  } else if (v === 1) {
    // a ring artefact with an inset stone
    g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.arc(0, 0, 22, 0, TAU, true); g.fill('evenodd'); g.stroke();
    g.fillStyle = '#e7e0b8'; g.beginPath(); g.moveTo(0, -46); g.lineTo(10, -34); g.lineTo(0, -24); g.lineTo(-10, -34); g.closePath(); g.fill();
  } else {
    // a little idol: head, eye, cracked body
    g.beginPath(); g.ellipse(0, -18, 18, 20, 0, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-22, 2); g.lineTo(22, 2); g.lineTo(14, 44); g.lineTo(-14, 44); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3b2a0c'; g.beginPath(); g.arc(0, -20, 6, 0, TAU); g.fill();
    g.strokeStyle = '#3b2a0c'; g.beginPath(); g.moveTo(-6, 10); g.lineTo(4, 22); g.lineTo(-2, 34); g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  Art.grain(g, S, S, 500, 0.3);
  return c;
};
Art.abyssal = function (v) {
  const S = 160, [c, g] = mkCanvas(S, S), h = S / 2;
  g.translate(h, h);
  if (v === 0) {
    // a spiral shell that holds its own light
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const t = i / 90, a = t * TAU * 2.6, R = 6 + t * 46;
      g.strokeStyle = `rgba(${160 + 90 * t},${220 + 30 * t},255,${0.9 - t * 0.4})`; g.lineWidth = 3 + t * 7;
      g.beginPath(); g.arc(0, 0, R, a, a + 0.25); g.stroke();
    }
  } else if (v === 1) {
    // a lantern-like seed pod with an inner eye
    g.fillStyle = 'rgba(150,215,235,0.9)';
    g.beginPath(); g.moveTo(0, -56); g.bezierCurveTo(38, -40, 38, 40, 0, 56); g.bezierCurveTo(-38, 40, -38, -40, 0, -56); g.fill();
    g.fillStyle = 'rgba(16,40,58,0.85)'; g.beginPath(); g.ellipse(0, 0, 16, 24, 0, 0, TAU); g.fill();
    g.fillStyle = '#eaffff'; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
  } else {
    // a crown of bioluminescent spines
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.28, L = 40 + (i % 2) * 16;
      g.strokeStyle = 'rgba(170,230,250,0.95)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14 + 20); g.lineTo(Math.cos(a) * L, Math.sin(a) * L + 20); g.stroke();
      g.fillStyle = '#f4ffff'; g.beginPath(); g.arc(Math.cos(a) * L, Math.sin(a) * L + 20, 4, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(120,190,215,0.9)'; g.beginPath(); g.ellipse(0, 26, 26, 12, 0, 0, TAU); g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
};
Art.jelly = function () {
  const S = 128, [c, g] = mkCanvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h, 44, 4, h, 50, 34);
  gr.addColorStop(0, 'rgba(210,245,255,0.95)'); gr.addColorStop(0.6, 'rgba(120,190,220,0.55)'); gr.addColorStop(1, 'rgba(80,140,180,0)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(h - 30, 58); g.bezierCurveTo(h - 30, 20, h + 30, 20, h + 30, 58); g.quadraticCurveTo(h, 50, h - 30, 58); g.fill();
  g.strokeStyle = 'rgba(160,220,240,0.6)'; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const x = h - 22 + i * 9; g.beginPath(); g.moveTo(x, 56); g.bezierCurveTo(x - 6, 76, x + 6, 92, x - 2, 120); g.stroke(); }
  return c;
};
Art.debris = function () {
  const S = 96, [c, g] = mkCanvas(S, S);
  Art.blobPath(g, S / 2, S / 2, 36, 30, 0.22, 77, 20);
  g.fillStyle = '#1a2530'; g.fill();
  Art.strokes(g, S, S, 12, '#3c4f58', 0.5, -0.5, 30, 4);
  Art.grain(g, S, S, 300, 0.4);
  return c;
};

// --- the diver: a tiny silhouette with a warm lamp, four kick frames -------
Art.diver = function () {
  const F = 4, S = 128, [c, g] = mkCanvas(S * F, S);
  for (let f = 0; f < F; f++) {
    g.save(); g.translate(f * S + S / 2, S / 2);
    const k = Math.sin(f / F * TAU);
    g.fillStyle = '#0b111b'; g.strokeStyle = '#0b111b'; g.lineCap = 'round'; g.lineJoin = 'round';
    // body (head up, feet down)
    g.beginPath(); g.ellipse(0, 6, 11, 19, 0, 0, TAU); g.fill();
    // helmet
    g.beginPath(); g.arc(0, -22, 15, 0, TAU); g.fill();
    // legs kicking with fins
    g.lineWidth = 7;
    for (const s of [-1, 1]) {
      const a = s * (0.12 + 0.28 * k * s);
      g.beginPath(); g.moveTo(s * 5, 20); g.lineTo(s * 5 + Math.sin(a) * 22, 20 + Math.cos(a) * 22); g.stroke();
      g.beginPath(); g.moveTo(s * 5 + Math.sin(a) * 22, 20 + Math.cos(a) * 22); g.lineTo(s * 5 + Math.sin(a * 1.6) * 34, 20 + Math.cos(a) * 34); g.lineWidth = 9; g.stroke(); g.lineWidth = 7;
    }
    // arms
    g.lineWidth = 5;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 9, -4); g.quadraticCurveTo(s * 20, 4 + k * 6 * s, s * 16, 18); g.stroke(); }
    // a sliver of warm rim light and the faceplate
    g.strokeStyle = 'rgba(255,232,160,0.85)'; g.lineWidth = 3.2;
    g.beginPath(); g.arc(0, -22, 14, -2.2, -0.6); g.stroke();
    g.beginPath(); g.ellipse(0, 6, 10, 18, 0, -1.9, -0.9); g.stroke();
    g.fillStyle = 'rgba(255,226,140,0.95)'; g.beginPath(); g.ellipse(4, -23, 7, 6, 0.2, 0, TAU); g.fill();
    g.restore();
  }
  return c;
};

// --- the creature ------------------------------------------------------------
// Head: a vast fossil-like dome with a socket for the ring eye. Drawn mouth-up.
Art.head = function () {
  const W = 1024, H = 1024, [c, g] = mkCanvas(W, H), r = makeRng(31);
  g.beginPath();
  const pts = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, a = Math.PI + t * Math.PI; // upper half dome then down the sides
    const rx = 470, ry = 520;
    const k = 1 + 0.05 * Math.sin(a * 9) + 0.035 * Math.sin(a * 23 + 1) + (r() - 0.5) * 0.03;
    pts.push([W / 2 + Math.cos(a) * rx * k, 560 + Math.sin(a) * ry * k * 0.82]);
  }
  g.moveTo(40, H);
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(W - 40, H); g.closePath();
  const gr = g.createLinearGradient(0, 80, 0, H);
  gr.addColorStop(0, '#b3ab86'); gr.addColorStop(0.25, '#7d7f66'); gr.addColorStop(0.6, '#34433f'); gr.addColorStop(1, '#0a1019');
  g.fillStyle = gr; g.fill();
  // bony ridges, scars, sediment
  Art.strokes(g, W, H, 160, '#d6cfa6', 0.16, -0.2, 140, 8);
  Art.strokes(g, W, H, 140, '#0e151d', 0.35, 0.9, 160, 12);
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 7; i++) { // ridge arcs following the dome
    g.strokeStyle = `rgba(190,190,150,${0.08 + r() * 0.1})`; g.lineWidth = 6 + r() * 10;
    g.beginPath(); g.ellipse(W / 2, 600, 420 - i * 52, 470 - i * 58, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  }
  // the eye socket: a dark hollow, off to one side
  const sg = g.createRadialGradient(330, 430, 10, 330, 430, 150);
  sg.addColorStop(0, 'rgba(4,8,14,0.95)'); sg.addColorStop(0.7, 'rgba(8,14,22,0.7)'); sg.addColorStop(1, 'rgba(8,14,22,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(330, 430, 150, 0, TAU); g.fill();
  // nostril pits and cracks
  g.fillStyle = 'rgba(6,10,16,0.8)';
  g.beginPath(); g.ellipse(560, 210, 30, 14, -0.3, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(640, 240, 22, 10, -0.2, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(6,10,16,0.7)'; g.lineWidth = 4;
  for (let i = 0; i < 9; i++) { let x = 200 + r() * 600, y = 200 + r() * 400; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += r() * 40; g.lineTo(x, y); } g.stroke(); }
  g.restore();
  Art.grain(g, W, H, 26000, 0.35);
  Art.grain(g, W, H, 5000, 0.12, true);
  return c;
};
// One jaw (left); mirrored for the right. Base at bottom-left, tip at top-right, teeth on the inner (right) edge.
Art.jaw = function () {
  const W = 512, H = 1024, [c, g] = mkCanvas(W, H), r = makeRng(57);
  g.beginPath();
  g.moveTo(10, H);
  g.bezierCurveTo(0, 620, 120, 260, 470, 30);   // outer edge up to the tip
  g.bezierCurveTo(430, 300, 400, 620, 420, H);  // inner edge back down
  g.closePath();
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, '#c2b892'); gr.addColorStop(0.45, '#7a7a60'); gr.addColorStop(1, '#1a2429');
  g.fillStyle = gr; g.fill();
  // teeth along the inner edge
  g.fillStyle = '#efe6c2';
  for (let i = 0; i < 13; i++) {
    const t = 0.06 + i / 14 * 0.9;
    const y = 30 + t * (H - 100), x = 470 - (470 - 410) * Math.min(1, t * 1.6) + Math.sin(t * 9) * 6;
    const L = 46 + r() * 50 - t * 20, w = 16 + r() * 10;
    g.beginPath(); g.moveTo(x - 6, y - w); g.lineTo(x + L, y + w * 0.3 + r() * 10); g.lineTo(x - 6, y + w); g.closePath(); g.fill();
  }
  Art.strokes(g, W, H, 80, '#a7ad83', 0.2, -1.1, 140, 7);
  Art.strokes(g, W, H, 80, '#0c1218', 0.35, 1.2, 140, 9);
  Art.grain(g, W, H, 9000, 0.3);
  return c;
};
// the long trailing body: a dark mass vanishing downward
Art.body = function () {
  const W = 512, H = 1024, [c, g] = mkCanvas(W, H);
  g.beginPath(); g.moveTo(20, 0);
  for (let y = 0; y <= H; y += 32) g.lineTo(30 + y * 0.04 + Math.sin(y * 0.02) * 20, y);
  for (let y = H; y >= 0; y -= 32) g.lineTo(W - 30 - y * 0.06 + Math.sin(y * 0.017 + 2) * 24, y);
  g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1c2a31'); gr.addColorStop(0.4, '#0d161e'); gr.addColorStop(1, 'rgba(6,10,16,0)');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, W, H, 60, '#2d3e44', 0.3, 1.5, 200, 10);
  Art.grain(g, W, H, 6000, 0.3);
  return c;
};
// sweeping appendage: an eel-like black stroke with a small yellow ring near its tip
Art.tendril = function () {
  const W = 1024, H = 160, [c, g] = mkCanvas(W, H);
  g.beginPath(); g.moveTo(8, H / 2);
  g.bezierCurveTo(80, H * 0.18, 300, H * 0.12, W, H * 0.22);
  g.lineTo(W, H * 0.8);
  g.bezierCurveTo(300, H * 0.9, 80, H * 0.84, 8, H / 2);
  g.closePath();
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, '#0d141c'); gr.addColorStop(1, '#05080e');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, W, H, 90, '#24333b', 0.35, 0.02, 160, 4);
  // ragged spines along its back
  g.fillStyle = '#05080e';
  for (let x = 60; x < W; x += 40 + Art.rng() * 50) { g.beginPath(); g.moveTo(x, H * 0.22); g.lineTo(x + 22, H * 0.02); g.lineTo(x + 30, H * 0.24); g.fill(); }
  g.strokeStyle = PAL.amber; g.lineWidth = 3; g.beginPath(); g.arc(70, H / 2 - 4, 9, 0, TAU); g.stroke();
  g.fillStyle = '#f7e39b'; g.beginPath(); g.arc(68, H / 2 - 4, 3, 0, TAU); g.fill();
  Art.grain(g, W, H, 3000, 0.3);
  return c;
};
// streak field for currents and lunge suction
Art.streaks = function () {
  const W = 512, H = 256, [c, g] = mkCanvas(W, H), r = makeRng(5);
  for (let i = 0; i < 140; i++) {
    const y = r() * H, x = r() * W, L = 30 + r() * 140;
    const gr = g.createLinearGradient(x, 0, x + L, 0);
    gr.addColorStop(0, 'rgba(230,225,180,0)'); gr.addColorStop(0.5, `rgba(230,225,180,${0.15 + r() * 0.35})`); gr.addColorStop(1, 'rgba(230,225,180,0)');
    g.strokeStyle = gr; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + (r() - 0.5) * 4); g.stroke();
  }
  return c;
};

// --- the surface: a dock with a rail and the EXIT sign ------------------------
Art.sign = function (font) {
  const W = 512, H = 512, [c, g] = mkCanvas(W, H);
  g.fillStyle = '#0a0f17';
  g.fillRect(232, 70, 22, 442);  // post
  // upper board: EXIT, an arrow pointing up and out
  g.save(); g.translate(250, 150); g.rotate(-0.08);
  g.beginPath(); g.moveTo(-200, -46); g.lineTo(150, -46); g.lineTo(200, 0); g.lineTo(150, 46); g.lineTo(-200, 46); g.closePath();
  g.fillStyle = '#131b26'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#2a3440'; g.stroke();
  g.font = `400 80px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(255,214,110,0.95)'; g.shadowBlur = 26;
  g.fillStyle = '#f6d57a'; g.fillText('EXIT', -18, 4);
  g.restore();
  // lower board: DEEPER, dim and crooked, pointing down
  g.save(); g.translate(250, 300); g.rotate(0.16);
  g.beginPath(); g.moveTo(-150, -36); g.lineTo(170, -36); g.lineTo(170, 36); g.lineTo(-150, 36); g.lineTo(-196, 0); g.closePath();
  g.fillStyle = '#10161f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#222b36'; g.stroke();
  g.font = `400 58px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(255,190,90,0.5)'; g.shadowBlur = 10;
  g.fillStyle = 'rgba(214,160,74,0.55)'; g.fillText('DEEPER', 10, 4);
  g.restore();
  Art.grain(g, W, H, 4000, 0.3);
  return c;
};
Art.dock = function () {
  const W = 1024, H = 256, [c, g] = mkCanvas(W, H);
  g.fillStyle = '#0b1018';
  g.fillRect(0, 150, W, 40);              // deck
  for (let x = 20; x < W; x += 92) g.fillRect(x, 186, 14, 70); // piles into the water
  g.fillRect(0, 60, W, 7);                // top rail
  g.fillRect(0, 104, W, 4);
  for (let x = 6; x < W; x += 46) g.fillRect(x, 60, 6, 92); // balusters
  Art.strokes(g, W, H, 60, '#232d38', 0.4, 0, 120, 3);
  Art.grain(g, W, H, 3000, 0.3);
  return c;
};

// ---- 03_audio.js ----
// =====================================================================
// Procedural sound: underwater bed, creature breath and voice, treasure
// tones, attack cues, and the release of tension at the surface.
// =====================================================================
function createAudio(enabled) {
  const A = { ok: false, muted: false };
  let ac, master, wet, nb, bed = {}, breath, heart = 0;
  A.unlock = function () {
    if (!enabled) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.7;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
        master.connect(comp); comp.connect(ac.destination);
        // a long dark reverb: the abyss
        const len = Math.floor(ac.sampleRate * 3.2), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const conv = ac.createConvolver(); conv.buffer = ir;
        const wlp = ac.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 2400;
        wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(wlp); wlp.connect(master);
        nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        // bed: rumble + slow drone + distant movement
        const loopNoise = (type, f, q, g) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = ac.createGain(); gg.gain.value = g; s.connect(fl); fl.connect(gg); gg.connect(master); s.start(); return { gg, fl }; };
        bed.rumble = loopNoise('lowpass', 110, 0.7, 0.22);
        bed.hiss = loopNoise('bandpass', 900, 0.6, 0.012);
        const drone = ac.createOscillator(); drone.type = 'sine'; drone.frequency.value = 49;
        const drone2 = ac.createOscillator(); drone2.type = 'sine'; drone2.frequency.value = 73.4;
        bed.droneG = ac.createGain(); bed.droneG.gain.value = 0.05;
        drone.connect(bed.droneG); drone2.connect(bed.droneG); bed.droneG.connect(master); bed.droneG.connect(wet);
        drone.start(); drone2.start();
        // the creature's breathing: filtered noise, swelling slowly
        breath = loopNoise('bandpass', 180, 1.4, 0.0);
        A.ok = true;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { A.ok = false; }
  };
  A.close = () => { try { if (ac) ac.close(); } catch (e) { } ac = null; A.ok = false; };
  A.setMuted = m => { A.muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ac.currentTime, 0.05); };
  const now = () => ac.currentTime;
  function out(node, dry, rev, pan) {
    let n = node;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
    const g = ac.createGain(); g.gain.value = dry; n.connect(g); g.connect(master);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r); r.connect(wet); }
  }
  function tone(f, dur, type, vol, f2, delay, rev, pan, attack) {
    if (!A.ok || vol < 0.002) return;
    const t = now() + (delay || 0);
    const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); out(g, 1, rev == null ? 0.4 : rev, pan); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, type, f, q, vol, f2, delay, rev, pan, attack) {
    if (!A.ok || vol < 0.002) return;
    const t = now() + (delay || 0);
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q || 1;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); out(g, 1, rev == null ? 0.3 : rev, pan); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // --- continuous layers, driven every frame ---------------------------------
  // depth 0..1, threat 0..1 (creature proximity/state), breathe 0..1 (awareness)
  A.update = function (dt, depth, threat, aware, tension) {
    if (!A.ok) return;
    const t = now();
    bed.rumble.gg.gain.setTargetAtTime(0.18 + depth * 0.18 + threat * 0.25, t, 0.4);
    bed.rumble.fl.frequency.setTargetAtTime(90 + threat * 90, t, 0.4);
    // the surroundings fall quiet as it notices you
    bed.hiss.gg.gain.setTargetAtTime(0.014 * (1 - aware * 0.8) * (1 - depth * 0.5), t, 0.6);
    bed.droneG.gain.setTargetAtTime(0.035 + depth * 0.05 + tension * 0.05, t, 0.8);
    const br = 0.5 + 0.5 * Math.sin(t * (0.9 + aware * 1.8));
    breath.gg.gain.setTargetAtTime(aware * (0.04 + threat * 0.08) * br, t, 0.15);
    breath.fl.frequency.setTargetAtTime(150 + threat * 120, t, 0.3);
    // a heartbeat-like thud when it is close
    if (threat > 0.45) {
      heart -= dt;
      if (heart <= 0) { heart = lerp(0.9, 0.42, (threat - 0.45) / 0.55); tone(52, 0.18, 'sine', 0.16 * threat, 38, 0, 0.1); tone(48, 0.16, 'sine', 0.1 * threat, 36, 0.16, 0.1); }
    }
    if (Math.random() < dt * 0.25 * (1 - depth)) tone(500 + Math.random() * 600, 0.08, 'sine', 0.012, 900 + Math.random() * 500, 0, 0.6, (Math.random() - 0.5)); // bubbles
    if (Math.random() < dt * 0.05) noise(2.4, 'bandpass', 120 + Math.random() * 80, 3, 0.03 + depth * 0.03, 60, 0, 0.8, (Math.random() - 0.5) * 1.6, 0.8); // distant movement
  };
  // --- events -------------------------------------------------------------------
  A.pearl = pan => { tone(1480, 0.18, 'sine', 0.08, 1500, 0, 0.5, pan); tone(2220, 0.12, 'sine', 0.035, 0, 0.015, 0.5, pan); };
  A.relic = pan => { [392, 587, 784].forEach((f, i) => tone(f, 0.9, 'triangle', 0.07 - i * 0.015, f * 0.995, i * 0.04, 0.7, pan)); tone(196, 0.5, 'sine', 0.06, 0, 0, 0.3, pan); };
  A.abyssal = pan => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 2.2, 'sine', 0.05, f * 1.003, i * 0.07, 0.9, pan, 0.05));
    tone(65, 1.6, 'sawtooth', 0.05, 45, 0.25, 0.6); noise(1.8, 'lowpass', 300, 1, 0.08, 80, 0.2, 0.7);
  };
  A.eyeOpen = () => { tone(55, 2.2, 'sawtooth', 0.05, 70, 0, 0.8, 0, 0.5); noise(2.0, 'lowpass', 220, 2, 0.05, 120, 0, 0.8, 0, 0.6); };
  A.awake = () => { tone(41, 2.8, 'sawtooth', 0.07, 58, 0, 0.9, 0, 0.6); tone(82, 2.6, 'sine', 0.05, 110, 0.2, 0.8, 0, 0.5); };
  A.hunting = () => {
    tone(36, 2.4, 'sawtooth', 0.14, 62, 0, 0.9, 0, 0.12);
    tone(73, 2.0, 'square', 0.03, 96, 0.08, 0.9, 0, 0.2);
    noise(2.2, 'lowpass', 400, 1, 0.16, 90, 0, 0.9, 0, 0.1);
  };
  A.lungeTele = () => { tone(38, 1.0, 'sine', 0.22, 64, 0, 0.3, 0, 0.3); tone(76, 0.9, 'sawtooth', 0.04, 128, 0, 0.4, 0, 0.35); };
  A.lungeGo = () => { noise(0.5, 'lowpass', 1600, 0.8, 0.25, 200, 0, 0.4); tone(60, 0.4, 'sine', 0.2, 30, 0, 0.2); };
  A.sweepTele = pan => { noise(1.1, 'bandpass', 300, 1.5, 0.09, 900, 0, 0.6, pan, 0.6); };
  A.sweepGo = pan => { noise(0.55, 'bandpass', 1200, 1.2, 0.22, 240, 0, 0.5, pan); };
  A.currentTele = pan => { noise(1.0, 'lowpass', 200, 1, 0.12, 900, 0, 0.6, pan, 0.6); };
  A.currentGo = pan => { noise(1.6, 'lowpass', 700, 0.8, 0.14, 300, 0, 0.6, pan, 0.2); };
  A.dodge = close => { noise(0.4, 'highpass', 2500, 0.7, close ? 0.08 : 0.04, 6000, 0, 0.6, 0, 0.15); if (close) { tone(1760, 0.6, 'sine', 0.035, 1750, 0.1, 0.9); tone(2637, 0.5, 'sine', 0.02, 0, 0.14, 0.9); } };
  A.hit = () => { tone(70, 0.4, 'sine', 0.28, 35, 0, 0.2); noise(0.3, 'lowpass', 900, 1, 0.25, 120, 0, 0.3); };
  A.sting = () => { tone(1900, 0.25, 'square', 0.03, 600, 0, 0.4); noise(0.2, 'highpass', 3000, 1, 0.05, 0, 0, 0.3); };
  A.blocked = () => { noise(0.7, 'lowpass', 500, 1, 0.3, 60, 0, 0.6); tone(45, 0.8, 'sine', 0.2, 30, 0, 0.4); };
  A.debris = pan => { noise(1.2, 'bandpass', 600, 2, 0.04, 200, 0, 0.6, pan, 0.4); };
  A.caught = () => {
    tone(48, 1.4, 'sawtooth', 0.3, 24, 0, 0.5); noise(0.9, 'lowpass', 1200, 0.7, 0.45, 60, 0, 0.6);
    if (master) { const t = now(); master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t + 0.5); master.gain.linearRampToValueAtTime(0.0, t + 0.9); master.gain.linearRampToValueAtTime(A.muted ? 0 : 0.7, t + 2.6); }
  };
  A.escaped = () => {
    noise(1.4, 'highpass', 600, 0.6, 0.12, 3000, 0, 0.5); // breaking the surface
    [261.6, 329.6, 392, 523.3].forEach((f, i) => tone(f, 3.2, 'sine', 0.06, f, 0.1 + i * 0.09, 0.9, 0, 0.3));
  };
  A.start = () => { noise(0.7, 'lowpass', 1400, 0.8, 0.08, 300, 0, 0.6); tone(220, 0.4, 'sine', 0.03, 180, 0, 0.6); };
  A.release = () => { tone(330, 0.5, 'triangle', 0.04, 440, 0, 0.6); noise(0.5, 'bandpass', 800, 1, 0.05, 2000, 0, 0.5); };
  return A;
}

// ---- 04_render.js ----
// =====================================================================
// Rendering (three.js). The world is a vertical column on the z = 0 plane;
// parallax layers behind it, a painted water shader behind everything and
// a grain/vignette pass in front. Reads the simulation, never writes it.
// =====================================================================
const WATER = [[14, '#f7eccb'], [0, '#ecd79c'], [-6, '#d2b673'], [-20, '#9a8a62'], [-40, '#56605e'], [-65, '#2b3d4c'], [-95, '#16263a'], [-125, '#0b1524'], [-160, '#060b14']];
const VIEW_W = 11.6;

function createRenderer(THREE, canvas, ctx, sim) {
  const R = { intro: 0 };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const small = Math.min(ctx.width, ctx.height) < 600;
  renderer.setPixelRatio(Math.min(ctx.nativeDpr || ctx.dpr || 1, small ? 2 : 1.5));
  renderer.setSize(ctx.width, ctx.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x060b14, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, ctx.width / ctx.height, 1, 400);
  scene.add(camera);
  const fog = new THREE.Fog(0x000000, 50, 120);
  scene.fog = fog;
  R.renderer = renderer; R.scene = scene; R.camera = camera;

  const disposables = [];
  const tex = (c, o) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (o && o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.needsUpdate = true; disposables.push(t); return t; };
  const basic = (map, o) => { const m = new THREE.MeshBasicMaterial(Object.assign({ map, transparent: true, depthWrite: false }, o || {})); disposables.push(m); return m; };
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); disposables.push(g); return g; };
  const col = (hex) => new THREE.Color(hex);

  // ---- water colour (shared by the background shader and the fog) ----------
  const WC = WATER.map(s => [s[0], col(s[1])]);
  const _wc = new THREE.Color();
  function waterColor(y, out) {
    out = out || _wc;
    if (y >= WC[0][0]) return out.copy(WC[0][1]);
    for (let i = 0; i < WC.length - 1; i++) {
      const a = WC[i], b = WC[i + 1];
      if (y <= a[0] && y >= b[0]) return out.copy(a[1]).lerp(b[1], (a[0] - y) / (a[0] - b[0]));
    }
    return out.copy(WC[WC.length - 1][1]);
  }
  R.waterColor = waterColor;

  // ---- background: painted water ---------------------------------------------
  const NOISE_GLSL = `
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p*=2.03; a*=0.5; } return v; }`;
  const bgU = {
    cols: { value: WC.map(s => new THREE.Vector3(s[1].r, s[1].g, s[1].b)) }, ys: { value: WC.map(s => s[0]) },
    camY: { value: 0 }, viewH: { value: 20 }, aspect: { value: 0.5 }, time: { value: 0 },
    eyeUv: { value: new THREE.Vector2(0.5, -1) }, eyeGlow: { value: 0 }, dread: { value: 0 }
  };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cols[9]; uniform float ys[9];
      uniform float camY, viewH, aspect, time, eyeGlow, dread; uniform vec2 eyeUv;
      varying vec2 vUv;
      ${NOISE_GLSL}
      vec3 water(float y){
        vec3 c = cols[0];
        for(int i=0;i<8;i++){ if(y <= ys[i]){ float t = clamp((ys[i]-y)/(ys[i]-ys[i+1]),0.0,1.0); c = mix(cols[i], cols[i+1], t); } }
        return c;
      }
      void main(){
        float wy = camY + (vUv.y-0.5)*viewH*0.8;
        vec2 p = vec2((vUv.x-0.5)*aspect*viewH*0.8, wy);
        float n = fbm(p*0.07 + vec2(0.0, time*0.004));
        float streak = fbm(vec2(p.x*0.05 + p.y*0.02, p.y*0.45) + vec2(time*0.01, 0.0));
        vec3 c = water(wy + (n-0.5)*14.0);
        c *= 0.86 + 0.26*n;
        c += (streak-0.5)*0.07;
        // slanted shafts of light from the surface, fading with depth
        float sx = p.x + p.y*0.45;
        float sh = smoothstep(0.55, 0.9, vnoise(vec2(sx*0.35 + time*0.02, 1.7))) * smoothstep(0.2, 0.8, fbm(vec2(sx*0.2, p.y*0.03 - time*0.01)));
        c += vec3(0.95,0.9,0.6) * sh * exp(min(wy, 0.0)/16.0) * 0.22;
        // the eye's light leaking up from the dark
        vec2 d = (vUv - eyeUv) * vec2(aspect, 1.0);
        c += vec3(0.95, 0.78, 0.38) * eyeGlow * (0.55*exp(-length(d)*4.0) + 0.12*exp(-length(d)*1.2));
        c = mix(c, c*vec3(0.7,0.76,0.9), dread);
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  const bgQuad = new THREE.Mesh(plane(2, 2), bgMat); bgQuad.frustumCulled = false; bgQuad.renderOrder = -100;
  scene.add(bgQuad); disposables.push(bgMat);

  // ---- parallax layers: distant formations and ruins ---------------------------
  const layers = [];
  function addLayer(z, w, kind, colorHex, seed, opacity) {
    const c = Art.farStrip(seed, 512, 2048, colorHex, kind);
    const t = tex(c, { repeat: true });
    const H = 220;
    t.repeat.set(1, H / (w * 4));
    const m = new THREE.Mesh(plane(w, H), basic(t, { fog: true, opacity }));
    m.position.set(0, -H / 2 + 20, z);
    scene.add(m); layers.push(m);
  }
  addLayer(-70, 84, 'rocks', '#22303a', 11, 0.7);
  addLayer(-38, 52, 'ruins', '#1a2632', 23, 0.5);
  addLayer(-16, 36, 'rocks', '#0e1620', 37, 0.9);

  // ---- the walls that frame the column ---------------------------------------
  const wallT = tex(Art.wall(3), { repeat: true });
  wallT.repeat.set(1, 220 / 16);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(5, 220), basic(wallT, { fog: true }));
    m.position.set(s * (CFG.WALL + 1.9), -90, 0.3);
    if (s > 0) m.scale.x = -1;
    scene.add(m);
  }
  // a second, darker wall a little behind, for depth
  const wallT2 = tex(Art.wall(9), { repeat: true });
  wallT2.repeat.set(1, 220 / 20);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(7, 220), basic(wallT2, { fog: true, color: 0x9aa0a8 }));
    m.position.set(s * (CFG.WALL + 3.2), -90, -5);
    if (s > 0) m.scale.x = -1;
    scene.add(m);
  }

  // ---- surface: waterline, dock and the EXIT sign ------------------------------
  const surfGroup = new THREE.Group(); scene.add(surfGroup);
  const dock = new THREE.Mesh(plane(9, 2.25), basic(tex(Art.dock()), { fog: false }));
  dock.position.set(-5.6, 0.75, 0.4); surfGroup.add(dock);
  const signT = tex(Art.sign("'Bebas Neue', 'Oswald', 'Impact', sans-serif"));
  R.signTexture = signT;
  const signMesh = new THREE.Mesh(plane(4.6, 4.6), basic(signT, { fog: false }));
  signMesh.position.set(-2.8, 3.15, 0.5); surfGroup.add(signMesh);
  const signGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(Art.glow(128, '255,214,120', 0.9)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
  signGlow.scale.set(5, 2.6, 1); signGlow.position.set(-3.2, 4.2, 0.45); surfGroup.add(signGlow);
  const lineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,250,215,0)'); gr.addColorStop(0.5, 'rgba(255,250,215,0.9)'); gr.addColorStop(1, 'rgba(255,250,215,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const waterline = new THREE.Mesh(plane(40, 0.5), basic(tex(lineC), { fog: false, opacity: 0.8 }));
  waterline.position.set(0, -0.05, 0.6); surfGroup.add(waterline);
  R.redrawSign = () => { const c = Art.sign("'Bebas Neue', 'Oswald', 'Impact', sans-serif"); signT.image = c; signT.needsUpdate = true; };

  // ---- rocks -------------------------------------------------------------------
  const rockTex = [1, 2, 3, 4, 5, 6].map(s => tex(Art.rock(s * 97)));
  const rockMats = rockTex.map(t => basic(t, { fog: true }));
  const rockGeo = plane(1, 1);
  let rockMeshes = [];

  // ---- treasure, organisms, debris ---------------------------------------------
  const T_TEX = { pearl: [tex(Art.pearl())], relic: [0, 1, 2].map(v => tex(Art.relic(v))), abyssal: [0, 1, 2].map(v => tex(Art.abyssal(v))) };
  const glowWarm = tex(Art.glow(128, '255,220,140', 0.9, 0.2));
  const glowBio = tex(Art.glow(128, '150,215,240', 0.9, 0.2));
  const glowSoft = tex(Art.glow(128, '255,235,190', 0.6, 0.4));
  const T_SIZE = { pearl: [0.55, 1.5], relic: [1.0, 2.4], abyssal: [1.35, 4.2] };
  let tItems = [];
  const jellyT = tex(Art.jelly());
  let jMeshes = [];
  const debrisT = tex(Art.debris());
  const dustC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(220,210,170,0.0)'); gr.addColorStop(0.3, 'rgba(220,210,170,0.5)'); gr.addColorStop(1, 'rgba(220,210,170,0)'); g.fillStyle = gr; g.fillRect(10, 0, 12, 256); return c; })();
  const dustT = tex(dustC);
  const debrisPool = [0, 1].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: debrisT, transparent: true, depthWrite: false, fog: false }));
    const dust = new THREE.Mesh(plane(0.5, 12), basic(dustT, { fog: false, opacity: 0 }));
    scene.add(s); scene.add(dust); s.visible = false; dust.visible = false;
    return { s, dust };
  });

  // ---- the diver ----------------------------------------------------------------
  const diverT = tex(Art.diver()); diverT.repeat.set(0.25, 1);
  const diverMat = basic(diverT, { fog: false });
  const diver = new THREE.Group(); scene.add(diver);
  const diverMesh = new THREE.Mesh(plane(1.15, 1.15), diverMat); diver.add(diverMesh);
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35, fog: false }));
  lamp.scale.set(2.6, 2.6, 1); diver.add(lamp);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), basic(null, { color: 0xf3e3a8, opacity: 0, fog: false }));
  ring.position.z = -0.01; diver.add(ring);
  diver.position.z = 0.8;

  // ---- the creature ------------------------------------------------------------
  const C = new THREE.Group(); scene.add(C);
  C.position.z = -0.6;
  const headMat = basic(tex(Art.head()), { fog: false });
  const jawT = tex(Art.jaw());
  const jawMatL = basic(jawT, { fog: false }), jawMatR = basic(jawT, { fog: false });
  const bodyMat = basic(tex(Art.body()), { fog: false });
  const body = new THREE.Mesh(plane(15, 34), bodyMat); body.position.set(0, -30, -0.3); C.add(body);
  const head = new THREE.Mesh(plane(17, 17), headMat); head.position.set(0, -12.2, 0); C.add(head);
  const JW = 3.4, JH = 5.0;
  function makeJaw(mat, s) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(plane(JW, JH), mat);
    m.position.set(0.48 * JW, 0.5 * JH, 0);
    pivot.add(m);
    pivot.position.set(s * 3.1, -7.6, -0.1);
    if (s > 0) pivot.scale.x = -1;
    C.add(pivot);
    return pivot;
  }
  const jawL = makeJaw(jawMatL, -1), jawR = makeJaw(jawMatR, 1);
  const eye = new THREE.Group(); eye.position.set(-3.0, -10.84, 0.05); eye.scale.setScalar(1.35); C.add(eye);
  const eyeRingMat = basic(null, { color: 0xf4d47c, opacity: 0.0, fog: false });
  const eyeRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.06, 64), eyeRingMat); eye.add(eyeRing);
  const eyeInner = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), basic(null, { color: 0x3c4a3c, opacity: 0.85, fog: false })); eyeInner.position.z = -0.01; eye.add(eyeInner);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), basic(null, { color: 0x0a0f14, opacity: 1, fog: false })); pupil.position.z = 0.01; eye.add(pupil);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(1.14, 48), basic(null, { color: 0x1b2620, opacity: 1, fog: false })); lid.position.z = 0.02; eye.add(lid);
  const lidLine = new THREE.Mesh(plane(2.1, 0.07), basic(null, { color: 0xb9b38a, opacity: 0.5, fog: false })); lidLine.position.z = 0.03; eye.add(lidLine);
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
  eyeGlow.scale.set(6, 6, 1); eyeGlow.position.z = 0.04; eye.add(eyeGlow);
  const tearC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,215,110,0.95)'); gr.addColorStop(1, 'rgba(255,215,110,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.lineTo(17, 256); g.lineTo(15, 256); g.fill(); return c; })();
  const tear = new THREE.Mesh(plane(0.35, 2.6), basic(tex(tearC), { blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  tear.position.set(0.75, -1.9, 0.03); eye.add(tear);
  const creatureMats = [headMat, jawMatL, jawMatR, bodyMat];
  // the sweeping appendage, its warning band and the lunge's suction column
  const tendril = new THREE.Mesh(plane(16, 1.9), basic(tex(Art.tendril()), { fog: false }));
  tendril.geometry.translate(8, 0, 0); tendril.visible = false; tendril.position.z = 0.7; scene.add(tendril);
  const bandC = (() => { const [c, g] = mkCanvas(64, 64); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(4,8,14,0)'); gr.addColorStop(0.5, 'rgba(4,8,14,0.9)'); gr.addColorStop(1, 'rgba(4,8,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  const band = new THREE.Mesh(plane(1, 2.8), basic(tex(bandC), { opacity: 0, fog: false })); band.position.z = 0.65; scene.add(band);
  const streakT = tex(Art.streaks(), { repeat: true });
  const suckT = tex(Art.streaks(), { repeat: true });
  const suck = new THREE.Mesh(plane(1, 1), basic(suckT, { opacity: 0, blending: THREE.AdditiveBlending, fog: false }));
  suck.rotation.z = Math.PI / 2; suck.position.z = 0.2; scene.add(suck);
  const flowSheet = new THREE.Mesh(plane(30, 30), basic(streakT, { opacity: 0, blending: THREE.AdditiveBlending, fog: false }));
  flowSheet.position.z = 1.2; scene.add(flowSheet);
  streakT.repeat.set(3, 6);

  // ---- marine snow ---------------------------------------------------------------
  const NP = 700;
  const pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP), pVel = new Float32Array(NP * 2);
  const pr = makeRng(99);
  for (let i = 0; i < NP; i++) { pPos[i * 3] = pr.range(-9, 9); pPos[i * 3 + 1] = pr.range(-20, 10); pPos[i * 3 + 2] = pr.range(-8, 4); pSeed[i] = pr(); }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('seed', new THREE.BufferAttribute(pSeed, 1));
  disposables.push(pGeo);
  const pU = { time: { value: 0 }, scale: { value: 1 }, warm: { value: 1 } };
  const pMat = new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float time, scale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.55 + 0.45*sin(time*(0.6+seed*1.7) + seed*40.0);
        vA = tw * (0.35 + 0.65*seed);
        gl_PointSize = scale * (1.0 + seed*2.2) * (36.0 / -mv.z); }`,
    fragmentShader: `uniform float warm; varying float vA;
      void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); if(r>0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vA;
        gl_FragColor = vec4(mix(vec3(0.7,0.85,0.9), vec3(1.0,0.92,0.6), warm) * a, a); }`
  });
  disposables.push(pMat);
  const snow = new THREE.Points(pGeo, pMat); snow.frustumCulled = false; scene.add(snow);

  // ---- bursts (collection, hits) ------------------------------------------------
  const NB = 260;
  const bPos = new Float32Array(NB * 3), bCol = new Float32Array(NB * 3), bLife = new Float32Array(NB), bVel = new Float32Array(NB * 2), bSize = new Float32Array(NB);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  bGeo.setAttribute('life', new THREE.BufferAttribute(bLife, 1));
  bGeo.setAttribute('size', new THREE.BufferAttribute(bSize, 1));
  disposables.push(bGeo);
  const bMat = new THREE.ShaderMaterial({
    uniforms: { scale: pU.scale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float life, size; uniform float scale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = life; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = life > 0.0 ? scale * size * (30.0 / -mv.z) * (0.4 + life) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5 || vL<=0.0) discard; float a = smoothstep(0.5,0.0,r)*min(1.0,vL*1.5); gl_FragColor = vec4(vC*a, a); }`
  });
  disposables.push(bMat);
  const bursts = new THREE.Points(bGeo, bMat); bursts.frustumCulled = false; bursts.position.z = 0.9; scene.add(bursts);
  let bNext = 0;
  R.burst = function (x, y, rgb, n, speed, size) {
    for (let i = 0; i < n; i++) {
      const k = bNext; bNext = (bNext + 1) % NB;
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.9);
      bPos[k * 3] = x; bPos[k * 3 + 1] = y; bPos[k * 3 + 2] = 0;
      bVel[k * 2] = Math.cos(a) * v; bVel[k * 2 + 1] = Math.sin(a) * v;
      bCol[k * 3] = rgb[0]; bCol[k * 3 + 1] = rgb[1]; bCol[k * 3 + 2] = rgb[2];
      bLife[k] = 0.6 + Math.random() * 0.6; bSize[k] = (size || 1) * (0.6 + Math.random() * 0.8);
    }
  };

  // ---- bubbles -------------------------------------------------------------------
  const bubT = tex((() => { const [c, g] = mkCanvas(32, 32); g.strokeStyle = 'rgba(240,240,220,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,240,0.7)'; g.beginPath(); g.arc(12, 12, 3, 0, TAU); g.fill(); return c; })());
  const bubbles = [];
  for (let i = 0; i < 28; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubT, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.visible = false; scene.add(s); bubbles.push({ s, life: 0, vx: 0 }); }
  let bubNext = 0, bubT0 = 0;
  function bubble(x, y, size) { const b = bubbles[bubNext]; bubNext = (bubNext + 1) % bubbles.length; b.s.position.set(x, y, 0.85); b.life = 1.6; b.vx = (Math.random() - 0.5) * 0.4; b.s.scale.setScalar(size); b.s.visible = true; }

  // ---- fish schools ---------------------------------------------------------------
  const fishT = tex((() => { const [c, g] = mkCanvas(64, 16); g.fillStyle = '#081019'; g.beginPath(); g.ellipse(26, 8, 22, 5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(46, 8); g.lineTo(62, 2); g.lineTo(62, 14); g.fill(); g.fillStyle = 'rgba(240,210,120,0.9)'; g.beginPath(); g.arc(12, 7, 2, 0, TAU); g.fill(); return c; })());
  const NF = 36;
  const fishMesh = new THREE.InstancedMesh(plane(0.5, 0.13), basic(fishT, { fog: true, side: THREE.DoubleSide }), NF);
  fishMesh.position.z = -1.5; scene.add(fishMesh);
  const schools = [0, 1, 2].map(i => ({ x: (i - 1) * 6, y: -10 - i * 30, dir: i % 2 ? 1 : -1, speed: 1.2 + i * 0.3, flee: 0 }));
  const fishOff = []; for (let i = 0; i < NF; i++) fishOff.push([pr.range(-1.6, 1.6), pr.range(-0.7, 0.7), pr.range(0, TAU)]);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

  // ---- grain, vignette and fades (in front of everything) ---------------------
  const ovU = { time: { value: 0 }, fade: { value: 0 }, vign: { value: 0.55 }, danger: { value: 0 }, res: { value: new THREE.Vector2(400, 800) }, flash: { value: 0 } };
  const ovMat = new THREE.ShaderMaterial({
    uniforms: ovU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform float time, fade, vign, danger, flash; uniform vec2 res; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p*vec2(443.897, 441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec2 q = (vUv-0.5)*vec2(1.0, 1.2);
        float v = smoothstep(0.3, 0.95, length(q)) * (vign + danger*0.45);
        float g = hash(floor(vUv*res/1.5) + fract(time*13.0)*17.0);
        float dark = clamp(v + fade, 0.0, 1.0);
        vec3 c = mix(vec3(g), vec3(0.008,0.012,0.02), dark > 0.0 ? 1.0 : 0.0);
        float a = clamp(dark + 0.055, 0.0, 1.0);
        c = mix(vec3(g), vec3(0.008,0.012,0.02), dark / a);
        c = mix(c, vec3(1.0,0.95,0.8), flash);
        a = max(a, flash);
        gl_FragColor = vec4(c, a);
      }`
  });
  const ovQuad = new THREE.Mesh(plane(2, 2), ovMat); ovQuad.frustumCulled = false; ovQuad.renderOrder = 1000;
  scene.add(ovQuad); disposables.push(ovMat);

  // ---- world build (per run seed) -----------------------------------------------
  R.buildWorld = function (W) {
    for (const m of rockMeshes) scene.remove(m);
    rockMeshes = [];
    const r = makeRng(W.seed ^ 0x51);
    for (const b of W.rocks) {
      const m = new THREE.Mesh(rockGeo, rockMats[r.int(0, rockMats.length - 1)]);
      const s = b.r * 2.25;
      m.scale.set(s * r.range(0.95, 1.15), s * r.range(0.95, 1.1), 1);
      m.rotation.z = r.range(-0.3, 0.3);
      m.position.set(b.x, b.y, 0.1 + r.range(0, 0.1));
      scene.add(m); rockMeshes.push(m);
    }
    for (const it of tItems) { scene.remove(it.s); scene.remove(it.g); }
    tItems = W.treasures.map(t => {
      const list = T_TEX[t.type], map = list[t.id % list.length], sz = T_SIZE[t.type];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
      s.scale.setScalar(sz[0]); s.position.set(t.x, t.y, 0.5);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.type === 'abyssal' ? glowBio : glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6, fog: false }));
      g.scale.setScalar(sz[1]); g.position.set(t.x, t.y, 0.45);
      scene.add(g); scene.add(s);
      return { t, s, g, sz, anim: -1 };
    });
    for (const j of jMeshes) { scene.remove(j.s); scene.remove(j.g); }
    jMeshes = W.jellies.map(j => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: jellyT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
      s.scale.set(1.1, 1.1, 1);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowBio, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35, fog: false }));
      g.scale.setScalar(2.6);
      scene.add(g); scene.add(s);
      return { j, s, g };
    });
  };
  R.collected = function (id) { const it = tItems[id]; if (it) it.anim = 0; };

  // ---- camera and layout ---------------------------------------------------------
  let viewH = 20, dist = 30, camY = -2, aspect = 0.5;
  R.layout = function (w, h) {
    aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    const tanH = Math.tan((camera.fov * Math.PI / 180) / 2);
    dist = Math.max(VIEW_W / aspect, 15) / (2 * tanH);
    viewH = 2 * dist * tanH;
    camera.position.z = dist; camera.near = 1; camera.far = dist + 120;
    camera.updateProjectionMatrix();
    fog.near = dist + 3; fog.far = dist + 75;
    bgU.viewH.value = viewH; bgU.aspect.value = aspect;
    ovU.res.value.set(w, h);
    pU.scale.value = Math.min(2, renderer.getPixelRatio()) * (h / 800) * 1.6;
  };
  R.viewH = () => viewH;
  R.camY = () => camY;
  R.worldToScreen = function (x, y, out) {
    _v.set(x, y, 0).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * ctx.width; out.y = (-_v.y * 0.5 + 0.5) * ctx.height;
    return out;
  };
  R.unitsPerPx = () => (viewH * aspect) / ctx.width;

  // ---- per-frame -------------------------------------------------------------------
  let time = 0, jawOpen = 0.04, vis = 0.3, kick = 0, camPush = 0, flipRot = 0, flash = 0, caughtT = -1, escapeT = -1;
  const st = { fade: 0 };
  R.flash = v => { flash = Math.max(flash, v); };
  R.push = v => { camPush = Math.max(camPush, v); };
  R.setFade = v => { st.fade = v; };
  R.onCaught = () => { caughtT = 0; };
  R.onEscaped = () => { escapeT = 0; };
  R.resetRun = () => { caughtT = -1; escapeT = -1; st.fade = 0; diver.visible = true; flipRot = 0; };
  const _eye = new THREE.Vector3();

  R.render = function (dt, S) {
    time += dt;
    const d = S.diver, c = S.creature, a = c.attack, state = S.state;
    const asc = state === GS.ASCENDING || state === GS.ESCAPED;
    // camera: look ahead in the direction of travel; the title glides down from the deep
    let target;
    if (state === GS.READY || (state === GS.OVER && S.run.result === 'escaped')) target = -viewH * 0.1;
    else if (S.isDiving()) target = d.y - viewH * 0.2;
    else target = Math.min(d.y + viewH * 0.18, -viewH * 0.1 + 0.0);
    if (state === GS.CAUGHT || (state === GS.OVER && S.run.result === 'caught')) target = d.y;
    if (R.intro > 0) { R.intro = Math.max(0, R.intro - dt / 3.6); target = lerp(target, CFG.LAIR_Y + 9, smooth(R.intro)); camY = target; }
    else camY = damp(camY, target, S.isDiving() ? 5 : 3.5, dt);
    camPush = Math.max(0, camPush - dt * 1.5);
    camera.position.set(0, camY, dist * (1 - camPush * 0.04));
    bgU.camY.value = camY; bgU.time.value = time;
    waterColor(camY, fog.color);
    renderer.setClearColor(fog.color, 1);

    // rocks & layers: nothing to animate. Treasure:
    for (const it of tItems) {
      const t = it.t;
      if (it.anim >= 0) {
        it.anim += dt;
        const k = it.anim / 0.32;
        if (k >= 1) { it.s.visible = false; it.g.visible = false; it.anim = -2; continue; }
        it.s.position.x = lerp(t.x, d.x, smooth(k)); it.s.position.y = lerp(t.y, d.y, smooth(k));
        it.s.scale.setScalar(it.sz[0] * (1 + 0.6 * Math.sin(k * Math.PI)) * (1 - k * 0.8));
        it.g.position.copy(it.s.position); it.g.material.opacity = 1 - k; it.g.scale.setScalar(it.sz[1] * (1 + k * 1.5));
        continue;
      }
      if (it.anim === -2 || t.taken && it.anim < 0) { it.s.visible = false; it.g.visible = false; continue; }
      it.s.visible = it.g.visible = Math.abs(t.y - camY) < viewH;
      if (!it.s.visible) continue;
      const bob = Math.sin(time * 1.3 + t.ph) * 0.12;
      it.s.position.y = t.y + bob; it.g.position.y = t.y + bob;
      const pulse = t.type === 'abyssal' ? 0.55 + 0.35 * Math.sin(time * 2.2 + t.ph) : 0.45 + 0.15 * Math.sin(time * 1.7 + t.ph);
      it.g.material.opacity = pulse;
      if (t.type === 'abyssal') it.s.material.rotation = Math.sin(time * 0.7 + t.ph) * 0.2;
      if (t.type === 'relic') it.s.material.rotation = Math.sin(time * 0.5 + t.ph) * 0.15;
    }
    for (const m of jMeshes) {
      const j = m.j, x = S.jellyPos(j), y = j.y + Math.sin(S.t * 0.8 + j.ph) * 0.25;
      m.s.position.set(x, y, 0.55); m.g.position.set(x, y + 0.15, 0.5);
      const p = 1 + 0.08 * Math.sin(time * 2.4 + j.ph);
      m.s.scale.set(1.1 * p, 1.1 / p, 1);
      m.g.material.opacity = j.cool > 0 ? 0.8 : 0.3 + 0.1 * Math.sin(time * 1.6 + j.ph);
    }
    for (let i = 0; i < debrisPool.length; i++) {
      const p = debrisPool[i], b = S.debris[i];
      if (!b) { p.s.visible = p.dust.visible = false; continue; }
      p.dust.visible = true;
      p.dust.position.set(b.x, d.y + viewH * 0.32, 0.6);
      p.dust.material.opacity = b.warn > 0 ? 0.25 + 0.25 * Math.sin(time * 18) * 0.5 : Math.max(0, p.dust.material.opacity - dt * 2);
      p.s.visible = b.warn <= 0;
      p.s.position.set(b.x, b.y, 0.75); p.s.scale.setScalar(b.r * 2.4); p.s.material.rotation += dt * 2;
    }

    // diver
    const diving = S.isDiving();
    diver.position.x = d.x; diver.position.y = d.y + (state === GS.READY ? Math.sin(time * 1.6) * 0.08 : 0);
    const wantRot = (diving ? Math.PI : 0) - d.vx * 0.05 + (d.spin > 0 ? Math.sin(time * 30) * 0.3 * d.stun : 0);
    flipRot = damp(flipRot, wantRot, 9, dt);
    diverMesh.rotation.z = flipRot;
    const kickRate = diving ? 7 : asc ? 10 + S.heaviness() * -3 : 2.5;
    kick += dt * kickRate;
    diverT.offset.x = (Math.floor(kick) % 4) * 0.25;
    lamp.material.opacity = 0.42 + 0.06 * Math.sin(time * 3);
    ring.material.opacity = state === GS.READY ? 0.25 + 0.25 * Math.sin(time * 3) : Math.max(0, ring.material.opacity - dt * 2);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
    bubT0 -= dt;
    if (bubT0 <= 0 && (diving || state === GS.ASCENDING || state === GS.READY)) { bubT0 = state === GS.ASCENDING ? 0.12 : diving ? 0.3 : 0.7; bubble(d.x + (Math.random() - 0.5) * 0.2, d.y + 0.3, 0.12 + Math.random() * 0.12); }
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt; b.s.position.y += dt * 1.8; b.s.position.x += Math.sin(time * 4 + b.life * 5) * dt * 0.3 + b.vx * dt;
      b.s.material.opacity = Math.min(1, b.life) * 0.7;
      if (b.life <= 0) b.s.visible = false;
    }
    if (caughtT >= 0) { caughtT += dt; if (caughtT > 0.22) diver.visible = false; }

    // creature
    const P = state === GS.ASCENDING ? S.run.profile : 0.5;
    const stateVis = [0.3, 0.55, 0.85, 1][c.state];
    vis = damp(vis, stateVis, 1.5, dt);
    C.position.x = c.x; C.position.y = c.y + 2.2;
    const breathe = Math.sin(time * (0.5 + c.state * 0.25));
    C.scale.set(1 + breathe * 0.012, 1 + breathe * 0.02, 1);
    let tilt = clamp((d.x - c.x) * 0.025, -0.1, 0.1) * vis;
    let jaw = [0.2, 0.24, 0.3, 0.36][c.state] + breathe * 0.02;
    let glowBoost = 0;
    if (a) {
      const k = a.t / (a.dur[a.phase] || 1);
      if (a.type === 'lunge') {
        if (a.phase === 'anticipate') { jaw = 0.16; glowBoost = 0.4 * k; }
        else if (a.phase === 'telegraph') { jaw = lerp(0.2, 0.62, smooth(k * 1.4)); glowBoost = 0.7 + 0.3 * Math.sin(time * 26); }
        else if (a.phase === 'execute') { jaw = k < 0.65 ? 0.66 : lerp(0.66, 0.0, (k - 0.65) / 0.35); glowBoost = 1; }
        else jaw = lerp(0.02, 0.3, k);
      } else if (a.type === 'sweep') { tilt += a.side * 0.12 * (a.phase === 'recover' ? 1 - k : 1); jaw = 0.32; glowBoost = a.phase === 'telegraph' ? 0.4 : 0.2; }
      else if (a.type === 'current') { tilt += -a.dir * 0.08; jaw = a.phase === 'execute' ? 0.44 + 0.05 * Math.sin(time * 12) : 0.32; glowBoost = 0.3; }
    }
    if (state === GS.CAUGHT || (state === GS.OVER && S.run.result === 'caught')) jaw = 0;
    jawOpen = damp(jawOpen, jaw, a && a.type === 'lunge' && a.phase === 'execute' ? 30 : 8, dt);
    jawL.rotation.z = jawOpen; jawR.rotation.z = -jawOpen;
    C.rotation.z = damp(C.rotation.z, tilt, 3, dt);
    const bright = lerp(0.42, 1.0, vis);
    for (const m of creatureMats) m.color.setScalar(bright);
    bodyMat.color.setScalar(bright * 0.9);
    // the eye: opens with awareness, the pupil follows the diver
    const open = c.eye;
    lid.scale.set(1, clamp(1 - open * 1.08, 0, 1), 1);
    lidLine.material.opacity = open < 0.15 ? 0.5 : 0;
    eyeRingMat.opacity = clamp(open * 1.5, 0, 1) * (0.75 + 0.25 * glowBoost);
    _eye.set(eye.position.x, eye.position.y, 0); C.localToWorld(_eye);
    const ex = d.x - _eye.x, ey = d.y - _eye.y, el = Math.hypot(ex, ey) || 1;
    pupil.position.x = damp(pupil.position.x, (ex / el) * 0.42 * open, 6, dt);
    pupil.position.y = damp(pupil.position.y, (ey / el) * 0.42 * open, 6, dt);
    pupil.scale.setScalar(1 - glowBoost * 0.35);
    eyeGlow.material.opacity = clamp(open * 0.45 + glowBoost * 0.5, 0, 1);
    eyeGlow.scale.setScalar(5 + glowBoost * 3);
    tear.material.opacity = c.state >= CS.AWAKE ? 0.55 + 0.25 * Math.sin(time * 2) : 0;
    // its light reaches up even when it is out of view
    const eyeScr = _v.copy(_eye).project(camera);
    bgU.eyeUv.value.set(eyeScr.x * 0.5 + 0.5, eyeScr.y * 0.5 + 0.5);
    bgU.eyeGlow.value = damp(bgU.eyeGlow.value, open * (0.35 + 0.65 * vis) + glowBoost * 0.6, 3, dt);
    const gap = d.y - c.y;
    const threat = c.state >= CS.AWAKE ? clamp(1 - (gap - 3) / 20, 0, 1) * (c.state >= CS.HUNTING ? 1 : 0.6) : 0;
    R.threat = threat;
    bgU.dread.value = damp(bgU.dread.value, c.state / 3 * 0.6, 1, dt);
    ovU.danger.value = damp(ovU.danger.value, threat, 3, dt);

    // attack readability: the sweep's band and tendril, the lunge's suction column, the current's flow
    if (a && a.type === 'sweep') {
      tendril.visible = true;
      const peek = a.phase === 'anticipate' ? a.side * (CFG.HALF_W + 2.4) : a.phase === 'telegraph' ? a.side * (CFG.HALF_W + lerp(2.2, 0.6, a.t / a.dur.telegraph)) : a.front;
      tendril.position.set(peek, a.bandY + Math.sin(time * 6) * 0.08, 0.7);
      tendril.scale.x = a.side;
      const L = Math.abs(a.side * 6.2 - a.reach);
      band.position.set((a.side * 6.2 + a.reach) / 2, a.bandY, 0.65); band.scale.x = L;
      const bt = a.phase === 'telegraph' ? smooth(a.t / a.dur.telegraph) * 0.55 : a.phase === 'execute' || a.phase === 'hold' ? 0.4 : a.phase === 'recover' ? 0.4 * (1 - a.t / a.dur.recover) : 0;
      band.material.opacity = bt;
    } else { tendril.visible = false; band.material.opacity = Math.max(0, band.material.opacity - dt * 3); }
    if (a && a.type === 'lunge' && (a.phase === 'telegraph' || a.phase === 'execute') && a.targetX != null) {
      const top = d.y + 2, bot = c.y;
      suck.position.set(a.targetX, (top + bot) / 2, 0.2);
      suck.scale.set(Math.max(1, top - bot), CFG.JAW_HALF * 2, 1);
      suckT.offset.x -= dt * 1.6;
      suck.material.opacity = a.phase === 'telegraph' ? 0.18 + 0.32 * smooth(a.t / a.dur.telegraph) : 0.35;
    } else suck.material.opacity = Math.max(0, suck.material.opacity - dt * 3);
    const flowT = a && a.type === 'current' ? (a.phase === 'telegraph' ? 0.25 * smooth(a.t / a.dur.telegraph) : a.phase === 'execute' ? 0.4 : 0) : 0;
    flowSheet.material.opacity = damp(flowSheet.material.opacity, flowT, 6, dt);
    if (a && a.type === 'current') streakT.offset.x -= a.dir * dt * (a.phase === 'execute' ? 1.2 : 0.4) * 0.2;
    flowSheet.position.set(0, camY, 1.2);

    // marine snow: drift, lean with currents, flee the creature, get pulled by the lunge
    const fx = S.flow.x * 0.35 + S.flow.t * 1.6;
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      let x = pPos[k], y = pPos[k + 1];
      const sd = pSeed[i];
      let vx = Math.sin(time * 0.3 + sd * 20) * 0.12 + fx * (0.6 + sd * 0.6);
      let vy = 0.06 + Math.cos(time * 0.25 + sd * 13) * 0.08;
      if (c.state >= CS.AWAKE) {
        const dx = x - c.x, dy = y - (c.y - 6), r2 = dx * dx + dy * dy;
        if (r2 < 120) { const f = (1 - r2 / 120) * 2.2 * vis; const r = Math.sqrt(r2) || 1; vx += dx / r * f; vy += dy / r * f; }
      }
      if (a && a.type === 'lunge' && a.phase === 'telegraph' && a.targetX != null && y < d.y + 2 && y > c.y) {
        const dx = a.targetX - x; if (Math.abs(dx) < 4) { vx += dx * 1.2; vy += 1.5; }
      }
      pVel[i * 2] = damp(pVel[i * 2], vx, 2, dt); pVel[i * 2 + 1] = damp(pVel[i * 2 + 1], vy, 2, dt);
      x += pVel[i * 2] * dt; y += pVel[i * 2 + 1] * dt;
      const half = viewH * 0.7;
      if (y > camY + half) y -= half * 2; else if (y < camY - half) y += half * 2;
      if (x > 9) x -= 18; else if (x < -9) x += 18;
      pPos[k] = x; pPos[k + 1] = y;
    }
    pGeo.attributes.position.needsUpdate = true;
    pU.time.value = time;
    pU.warm.value = clamp(1 + camY / 110, 0.2, 1);

    for (let i = 0; i < NB; i++) {
      if (bLife[i] <= 0) continue;
      bLife[i] -= dt;
      bPos[i * 3] += bVel[i * 2] * dt; bPos[i * 3 + 1] += bVel[i * 2 + 1] * dt;
      bVel[i * 2] *= Math.exp(-3 * dt); bVel[i * 2 + 1] = bVel[i * 2 + 1] * Math.exp(-3 * dt) + 0.4 * dt;
    }
    bGeo.attributes.position.needsUpdate = true; bGeo.attributes.life.needsUpdate = true; bGeo.attributes.color.needsUpdate = true; bGeo.attributes.size.needsUpdate = true;

    // fish: schools cross the column and scatter from the creature
    for (let si = 0; si < schools.length; si++) {
      const sc = schools[si];
      const dcx = sc.x - c.x, dcy = sc.y - c.y;
      const near = c.state >= CS.CURIOUS && Math.hypot(dcx, dcy) < 16;
      sc.flee = damp(sc.flee, near ? 1 : 0, 2, dt);
      sc.x += sc.dir * sc.speed * dt * (1 + sc.flee * 3);
      sc.y += sc.flee * sign(dcy) * dt * 2;
      if (Math.abs(sc.x) > 14 || Math.abs(sc.y - camY) > viewH * 1.2) { sc.dir = Math.random() < 0.5 ? 1 : -1; sc.x = -sc.dir * 12; sc.y = camY + (Math.random() - 0.5) * viewH; sc.speed = 0.9 + Math.random() * 1.2; }
      for (let f = 0; f < 12; f++) {
        const i = si * 12 + f, o = fishOff[i];
        _v.set(sc.x + o[0] * (1 + sc.flee) + Math.sin(time * 2 + o[2]) * 0.15, sc.y + o[1] * (1 + sc.flee) + Math.sin(time * 3 + o[2]) * 0.08, 0);
        _e.set(0, sc.dir > 0 ? Math.PI : 0, Math.sin(time * 6 + o[2]) * 0.1);
        _q.setFromEuler(_e);
        _m4.compose(_v, _q, _s);
        fishMesh.setMatrixAt(i, _m4);
      }
    }
    fishMesh.instanceMatrix.needsUpdate = true;

    // surface glow brightens on escape
    signGlow.material.opacity = 0.45 + 0.1 * Math.sin(time * 2.1) + (escapeT >= 0 ? Math.max(0, 0.6 - escapeT * 0.3) : 0) + (asc ? 0.15 : 0);
    if (escapeT >= 0) escapeT += dt;

    flash = Math.max(0, flash - dt * 2.5);
    ovU.flash.value = flash * 0.5;
    ovU.time.value = time;
    ovU.fade.value = damp(ovU.fade.value, st.fade, 4, dt);
    renderer.render(scene, camera);
  };

  R.dispose = function () {
    for (const x of disposables) { try { x.dispose(); } catch (e) { } }
    try { renderer.dispose(); } catch (e) { }
  };
  return R;
}

// ---- 05_game.js ----
// =====================================================================
// GREED — the Bit: input, HUD, run flow, feedback, persistence, records.
// =====================================================================
const SAVE_KEY = 'greed.v1';
const RECORD = { free: 'haul', daily: 'daily_haul' };
const fmt = n => Math.round(n).toLocaleString('en-US');
const metres = u => Math.round(u * CFG.M_PER_U);

window.plethoraBit = {
  meta: { title: 'GREED', runtime: 'plethora-bit@2', tags: ['arcade', 'survival', 'risk', 'underwater', '3d'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    const area = () => ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };

    // ---- persistence (device convenience; the leaderboard holds the durable best) ----
    const defaults = () => ({ v: 1, vault: 0, bestHaul: 0, deepest: 0, escapes: 0, runs: 0, daily: { day: '', best: 0 } });
    let save = defaults();
    try { const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null; if (s && typeof s === 'object' && s.v === 1) save = Object.assign(defaults(), s, { daily: Object.assign(defaults().daily, s.daily || {}) }); } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const todayKey = () => { const t = new Date(); return t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(); };

    // ---- surfaces ------------------------------------------------------------------
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
    const ui = ctx.createRoot({ className: 'greed', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `
<style>
.greed{font-family:'Bebas Neue','Oswald','Arial Narrow',sans-serif;color:#efe6c0;-webkit-user-select:none;user-select:none;pointer-events:none}
.greed .g-score{position:absolute;left:0;right:0;text-align:center;font-size:30px;letter-spacing:.14em;line-height:1;transition:opacity .4s;text-shadow:0 1px 12px rgba(0,0,0,.35)}
.greed .g-score.pulse{animation:gpulse .32s ease-out}
@keyframes gpulse{0%{transform:scale(1)}35%{transform:scale(1.18);color:#fff2c4}100%{transform:scale(1)}}
.greed .g-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .6s}
.greed .g-title h1{margin:0;font-weight:400;font-size:84px;letter-spacing:.32em;text-indent:.32em;line-height:.9;color:#f2e7b8;text-shadow:0 2px 30px rgba(40,30,0,.25)}
.greed .g-tag{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:19px;letter-spacing:.02em;color:#2b3326;margin-top:6px}
.greed .g-hint{position:absolute;left:0;right:0;text-align:center;font-size:15px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.82);transition:opacity .5s}
.greed .g-stats{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.22em;color:rgba(239,230,192,.55);transition:opacity .5s}
.greed .g-mode{pointer-events:auto;cursor:pointer;display:inline-block;padding:10px 14px;margin:0 2px;font-size:13px;letter-spacing:.26em;color:rgba(239,230,192,.45);background:none;border:0;font-family:inherit;-webkit-tap-highlight-color:transparent}
.greed .g-mode[aria-pressed=true]{color:#f2e0a0;text-decoration:underline;text-underline-offset:5px}
.greed .g-result{position:absolute;left:0;right:0;text-align:center;transition:opacity .5s}
.greed .g-r1{font-size:44px;letter-spacing:.2em;text-indent:.2em;color:#f2e7b8}
.greed .g-r2{font-size:30px;letter-spacing:.16em;text-indent:.16em;margin-top:4px}
.greed .g-r2.lost{color:#b9b39a;text-decoration:line-through;text-decoration-thickness:2px}
.greed .g-r3{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:19px;color:rgba(239,230,192,.8);margin-top:12px}
.greed .g-r4{font-size:13px;letter-spacing:.24em;color:rgba(239,230,192,.55);margin-top:18px;line-height:1.9}
.greed .g-r4 b{font-weight:400;color:#f2e0a0}
.greed .g-sub{position:absolute;left:0;right:0;text-align:center;font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:17px;color:rgba(239,230,192,.75);transition:opacity .6s}
.greed .hide{opacity:0}
.greed .gone{display:none}
</style>
<div class="g-score hide" aria-live="off">0</div>
<div class="g-title"><h1>GREED</h1><div class="g-tag">Take what you can. Leave before it notices.</div></div>
<div class="g-hint hide">HOLD TO DIVE &nbsp;·&nbsp; LET GO TO ESCAPE</div>
<div class="g-stats hide"><div class="g-statline"></div><div class="g-modes"><button class="g-mode" data-mode="free" aria-pressed="true">THE ABYSS</button><button class="g-mode" data-mode="daily" aria-pressed="false">TODAY'S ABYSS</button></div></div>
<div class="g-result hide gone"><div class="g-r1"></div><div class="g-r2"></div><div class="g-r3"></div><div class="g-r4"></div></div>
<div class="g-sub hide"></div>`;
    const $ = s => ui.querySelector(s);
    const H = { score: $('.g-score'), title: $('.g-title'), hint: $('.g-hint'), stats: $('.g-stats'), statline: $('.g-statline'), result: $('.g-result'), r1: $('.g-r1'), r2: $('.g-r2'), r3: $('.g-r3'), r4: $('.g-r4'), sub: $('.g-sub'), modes: ui.querySelectorAll('.g-mode') };

    // ---- boot: library, renderer --------------------------------------------------
    let THREE;
    const bootFail = (stage, err) => {
      try { ctx.platform.error({ stage, message: String((err && err.message) || err) }); } catch (e) { }
      H.title.querySelector('.g-tag').textContent = stage === 'library' ? 'The abyss could not load. Check your connection and reopen.' : 'This device could not draw the abyss.';
      try { ctx.platform.ready(); } catch (e) { }
    };
    try { THREE = await ctx.importModule('three', '0.164.1'); } catch (e) { bootFail('library', e); return; }
    if (destroyed) return;
    const sim = createSim();
    let R;
    Art.surface = () => { const c = ctx.createCanvas2D({ input: 'passthrough' }); c.style.display = 'none'; return c; };
    try { R = createRenderer(THREE, canvas, ctx, sim); } catch (e) { bootFail('renderer', e); return; }
    ctx.onDestroy(() => R.dispose());
    const audio = createAudio(!!caps.audio);
    ctx.onDestroy(() => audio.close());
    const fontsReady = [];
    try { fontsReady.push(ctx.loadFont('Bebas Neue', 'bebas-neue', '1.0.0', { weight: '400', style: 'normal' })); } catch (e) { }
    try { fontsReady.push(ctx.loadFont('Cormorant Garamond', 'cormorant-garamond', '1.0.0', { weight: '300', style: 'italic' })); } catch (e) { }
    Promise.allSettled(fontsReady).then(() => { if (!destroyed) R.redrawSign(); });

    const haptic = k => { try { if (caps.haptics) ctx.platform.haptic(k); } catch (e) { } };
    const scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null;
    let music = null;
    const startMusic = () => {
      if (music || !caps.backgroundMusic || !ctx.music) return;
      try { ctx.music.unlock(); music = ctx.music.play({ preset: 'drone', volume: 0.16, intensity: 0.15, fadeInMs: 3000, scale: 'minor' }); } catch (e) { music = null; }
    };

    // ---- run setup ---------------------------------------------------------------
    let mode = 'free', attempt = 0;
    const seedFor = m => (window.__GREED_DEV && window.__GREED_SEEDS && window.__GREED_SEEDS.length ? window.__GREED_SEEDS.shift() : m === 'daily' ? dailySeed() : (Math.random() * 4294967296) >>> 0);
    function newRun() {
      sim.reset(seedFor(mode), mode);
      R.buildWorld(sim.world);
      R.resetRun();
      run = { minGap: 99, slow: 0, resultShownAt: 0, lockUntil: 0, endT: 0, submitted: false, newBest: false, prevBest: save.bestHaul };
      if (scoreTrack) try { scoreTrack.reset(); } catch (e) { }
      shownHaul = 0; H.score.textContent = '0';
    }
    let run = {};
    let shownHaul = 0;
    let screen = 'title'; // title | play | result
    newRun();
    R.intro = 1;

    // ---- layout --------------------------------------------------------------------
    function layout() {
      const a = area(), h = ctx.height;
      R.layout(ctx.width, ctx.height);
      H.score.style.top = (a.top + 14) + 'px';
      H.title.style.top = Math.max(a.top + 40, h * 0.13) + 'px';
      H.title.querySelector('h1').style.fontSize = Math.min(84, ctx.width * 0.2) + 'px';
      H.hint.style.top = (h * 0.6) + 'px';
      H.stats.style.bottom = (a.bottom + 10) + 'px';
      H.result.style.top = Math.max(a.top + 60, h * 0.3) + 'px';
      H.sub.style.bottom = (a.bottom + 22) + 'px';
    }
    ctx.onResize(layout, { immediate: true });

    function showTitle(on) {
      H.title.classList.toggle('hide', !on);
      H.hint.classList.toggle('hide', !on);
      H.stats.classList.toggle('hide', !on);
      if (on) {
        const parts = [];
        if (save.vault > 0) parts.push('VAULT ' + fmt(save.vault));
        if (save.bestHaul > 0) parts.push('BEST ' + fmt(save.bestHaul));
        if (save.deepest > 0) parts.push(metres(save.deepest) + ' M');
        if (save.escapes > 0) parts.push(save.escapes + (save.escapes === 1 ? ' ESCAPE' : ' ESCAPES'));
        H.statline.textContent = parts.join('  ·  ');
      }
    }
    function setMode(m) {
      if (screen === 'play' || mode === m) return;
      mode = m;
      H.modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'));
      newRun();
      screen = 'title'; showResult(false); showTitle(true);
    }
    H.modes.forEach(b => ctx.listen(b, 'click', e => { e.stopPropagation(); audio.unlock(); setMode(b.dataset.mode); }));
    H.modes.forEach(b => ctx.listen(b, 'pointerdown', e => e.stopPropagation()));

    // ---- input: hold to dive, release to escape, drag to steer --------------------------
    let divePtr = null, steerPtr = null, anchorX = 0, anchorTx = 0, keyAxis = 0, keyDive = false;
    const GAIN = 1.35;
    function beginRun(fromKey) {
      if (screen === 'result') { if (performance.now() < run.lockUntil) return false; newRun(); showResult(false); }
      if (sim.state !== GS.READY) return false;
      if (!sim.begin()) return false;
      audio.unlock(); startMusic(); audio.start();
      screen = 'play'; R.intro = 0;
      showTitle(false); H.score.classList.remove('hide'); H.sub.classList.add('hide');
      attempt++;
      try { ctx.platform.start({ mode, attempt }); } catch (e) { }
      try { ctx.platform.interact({ type: 'dive' }); } catch (e) { }
      haptic('light');
      return true;
    }
    function anchor(clientX) { anchorX = clientX; anchorTx = sim.diver.tx - sim.diver.nudge; }
    function steerTo(clientX) {
      const upp = R.unitsPerPx() * GAIN;
      let tx = anchorTx + (clientX - anchorX) * upp;
      // re-anchor at the walls so reversing responds at once
      if (tx > CFG.HALF_W) { tx = CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      if (tx < -CFG.HALF_W) { tx = -CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      sim.steer(tx);
    }
    const local = e => { const r = canvas.getBoundingClientRect(); return e.clientX - r.left; };
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (sim.state === GS.READY || screen === 'result') {
        if (divePtr != null) return;          // a second finger never starts anything
        if (beginRun()) { divePtr = e.pointerId; anchor(local(e)); try { canvas.setPointerCapture(e.pointerId); } catch (er) { } }
        return;
      }
      if (sim.state === GS.ASCENDING) {
        // a new touch during the escape steers; it can never resume the dive
        steerPtr = e.pointerId; anchor(local(e)); try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
        return;
      }
      if (sim.isDiving() && divePtr == null) { divePtr = e.pointerId; anchor(local(e)); } // recovered pointer
    }, { passive: false });
    ctx.listen(canvas, 'pointermove', e => {
      if (e.pointerId === divePtr && sim.isDiving()) steerTo(local(e));
      else if (e.pointerId === steerPtr && sim.state === GS.ASCENDING) steerTo(local(e));
    });
    const up = e => {
      if (e.pointerId === divePtr) {
        divePtr = null;
        if (sim.isDiving()) commit();
      }
      if (e.pointerId === steerPtr) steerPtr = null;
    };
    ctx.listen(canvas, 'pointerup', up);
    ctx.listen(canvas, 'pointercancel', up);
    ctx.listen(canvas, 'lostpointercapture', up);
    ctx.listen(canvas, 'contextmenu', e => e.preventDefault());
    ctx.listen(window, 'keydown', e => {
      if (e.repeat) return;
      const k = e.key;
      if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault?.();
        if ((sim.state === GS.READY || screen === 'result') && !keyDive) { if (beginRun(true)) keyDive = true; }
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyAxis = -1;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keyAxis = 1;
      if (k === 'm' || k === 'M') { audio.setMuted(!audio.muted); try { if (music) music.setVolume(audio.muted ? 0 : 0.16); } catch (er) { } }
    });
    ctx.listen(window, 'keyup', e => {
      const k = e.key;
      if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') { if (keyDive) { keyDive = false; if (sim.isDiving()) commit(); } }
      if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyAxis < 0) keyAxis = 0;
      if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyAxis > 0) keyAxis = 0;
    });
    function commit() {
      if (!sim.isDiving()) return;
      const wasRun = sim.run.collected > 0 || sim.diver.y < -2.2;
      sim.release();
      if (!wasRun) { // let go at the surface: nothing happened, back to the title
        R.buildWorld(sim.world); R.resetRun();
        screen = 'title'; showTitle(true); H.score.classList.add('hide');
        return;
      }
      audio.release(); haptic('medium');
      try { ctx.platform.interact({ type: 'escape' }); } catch (e) { }
    }

    // ---- results -------------------------------------------------------------------
    function showResult(on) {
      H.result.classList.toggle('gone', !on);
      if (on) { void H.result.offsetWidth; H.result.classList.remove('hide'); } else H.result.classList.add('hide');
    }
    function contextLine(escaped) {
      const r = sim.run, c = sim.run.count;
      if (escaped) {
        if (r.haul === 0) return 'Nothing taken. Nothing noticed.';
        if (run.minGap < 2.5) return 'Its teeth closed on the water behind you.';
        if (c.abyssal > 0) return 'You carried a piece of the abyss into the light.';
        if (sim.creature.state < CS.AWAKE) return 'It never woke. Next time, go deeper.';
        return 'It sinks back into the dark, and waits.';
      }
      if (c.abyssal > 0) return 'Some things should stay below.';
      if (sim.state === GS.CAUGHT && sim.run.escapeT === 0) return 'You never turned back.';
      if (sim.diver.y > -20) return 'So close. The light was right there.';
      return 'One more was one too many.';
    }
    function finishRun() {
      const r = sim.run, escaped = r.result === 'escaped';
      save.runs++;
      save.deepest = Math.max(save.deepest, sim.diver.maxDepth);
      if (escaped) {
        save.vault += r.haul; save.escapes++;
        if (r.haul > save.bestHaul) { save.bestHaul = r.haul; run.newBest = r.haul > 0; }
        if (mode === 'daily') { const day = todayKey(); if (save.daily.day !== day) save.daily = { day, best: 0 }; save.daily.best = Math.max(save.daily.best, r.haul); }
      }
      persist();
      H.r1.textContent = escaped ? 'YOU GOT AWAY.' : 'TOO GREEDY.';
      H.r2.textContent = escaped ? fmt(r.haul) + ' BANKED.' : fmt(r.lost) + ' LOST.';
      H.r2.classList.toggle('lost', !escaped && r.lost > 0);
      if (!escaped && r.lost === 0) H.r2.textContent = 'NOTHING LOST.';
      H.r3.textContent = contextLine(escaped);
      const lines = [];
      if (escaped && run.newBest) lines.push('<b>NEW BEST HAUL</b>');
      lines.push(metres(sim.diver.maxDepth) + ' M DEEP  ·  VAULT ' + fmt(save.vault));
      lines.push('<span class="g-board"></span>');
      lines.push('HOLD TO DIVE AGAIN');
      H.r4.innerHTML = lines.join('<br>');
      showResult(true);
      screen = 'result';
      run.lockUntil = performance.now() + 650;
      H.score.classList.add('hide');
      // record: one submit per run, fenced to this attempt; replay never waits on it
      const myAttempt = attempt, banked = escaped ? r.haul : 0;
      if (scoreTrack && !run.submitted) {
        run.submitted = true;
        try { scoreTrack.set(banked); } catch (e) { }
        const ch = RECORD[mode];
        const board = H.r4.querySelector('.g-board');
        if (board) board.textContent = '';
        Promise.resolve().then(() => scoreTrack.submit(ch, { label: fmt(banked), metadata: { mode, depth: metres(sim.diver.maxDepth) } }))
          .then(() => scoreTrack.leaderboard(ch, { scope: 'global', period: mode === 'daily' ? 'daily' : 'all_time', limit: 3 }))
          .then(lb => {
            if (destroyed || myAttempt !== attempt || screen !== 'result') return;
            const el = H.r4.querySelector('.g-board'); if (!el || !lb) return;
            const rows = (lb.rows || lb.entries || []).slice(0, 3).map((x, i) => (i + 1) + '. ' + String(x.username || x.displayName || x.name || '—').slice(0, 14).toUpperCase() + ' ' + fmt(x.value != null ? x.value : x.score || 0));
            const me = lb.viewerRank && lb.viewerRank.rank != null ? '  ·  YOU #' + lb.viewerRank.rank : '';
            el.textContent = rows.length ? rows.join('   ') + me : '';
          })
          .catch(err => {
            if (destroyed || myAttempt !== attempt) return;
            const el = H.r4.querySelector('.g-board'); if (el) el.textContent = 'BOARD UNAVAILABLE';
            try { ctx.platform.error({ stage: 'record', message: String((err && (err.code || err.message)) || err) }); } catch (e) { }
          });
      }
      try { if (escaped) ctx.platform.complete({ score: r.haul, mode, depth: metres(sim.diver.maxDepth) }); else ctx.platform.fail({ score: 0, lost: r.lost, mode }); } catch (e) { }
      if (escaped && run.newBest && r.haul >= 300) { try { ctx.pulse.complete({ score: r.haul, result: 'escaped', mode, implicitText: 'Got away with ' + fmt(r.haul) + ' from ' + metres(sim.diver.maxDepth) + ' m' }); } catch (e) { } }
    }

    // ---- events from the simulation -> feedback -----------------------------------------
    const panOf = x => clamp(x / CFG.HALF_W, -1, 1) * 0.6;
    const RGB = { pearl: [1, 0.9, 0.6], relic: [1, 0.78, 0.35], abyssal: [0.6, 0.9, 1] };
    function onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'collect':
            R.collected(e.id);
            R.burst(e.x, e.y, RGB[e.kind], e.kind === 'abyssal' ? 40 : e.kind === 'relic' ? 22 : 10, e.kind === 'abyssal' ? 4 : 2.5, e.kind === 'pearl' ? 0.8 : 1.2);
            if (e.kind === 'pearl') { audio.pearl(panOf(e.x)); haptic('light'); }
            else if (e.kind === 'relic') { audio.relic(panOf(e.x)); haptic('medium'); }
            else { audio.abyssal(panOf(e.x)); haptic('success'); R.flash(0.35); try { ctx.platform.milestone('abyssal'); } catch (er) { } }
            H.score.classList.remove('pulse'); void H.score.offsetWidth; H.score.classList.add('pulse');
            try { ctx.platform.interact({ type: 'collect', kind: e.kind }); } catch (er) { }
            break;
          case 'cstate':
            if (e.to === CS.CURIOUS && e.from === CS.DORMANT) audio.eyeOpen();
            if (e.to === CS.AWAKE && e.from < CS.AWAKE) audio.awake();
            if (e.to === CS.HUNTING) { audio.hunting(); haptic('warning'); try { ctx.platform.milestone('hunted'); } catch (er) { } if (music) try { music.duck(0.6, 1200); } catch (er) { } }
            break;
          case 'attack':
            if (e.kind === 'lunge' && e.phase === 'telegraph') { audio.lungeTele(); haptic('warning'); }
            if (e.kind === 'lunge' && e.phase === 'execute') audio.lungeGo();
            if (e.kind === 'sweep' && e.phase === 'telegraph') audio.sweepTele(sim.creature.attack ? sim.creature.attack.side * 0.7 : 0);
            if (e.kind === 'sweep' && e.phase === 'execute') audio.sweepGo(sim.creature.attack ? -sim.creature.attack.side * 0.5 : 0);
            if (e.kind === 'current' && e.phase === 'telegraph') audio.currentTele(sim.creature.attack ? -sim.creature.attack.dir * 0.6 : 0);
            if (e.kind === 'current' && e.phase === 'execute') audio.currentGo(sim.creature.attack ? sim.creature.attack.dir * 0.6 : 0);
            break;
          case 'dodge':
            audio.dodge(e.close);
            if (e.close) { run.slow = 0.32; R.push(1); R.burst(sim.diver.x, sim.diver.y, [1, 0.95, 0.75], 14, 3, 0.8); haptic('light'); }
            break;
          case 'hit': audio.hit(); haptic('heavy'); R.burst(sim.diver.x, sim.diver.y, [0.8, 0.85, 0.8], 16, 3, 1); break;
          case 'struck': audio.hit(); haptic('medium'); break;
          case 'sting': audio.sting(); haptic('light'); R.burst(e.x, e.y, [0.6, 0.9, 1], 10, 2, 0.8); break;
          case 'blocked': audio.blocked(); haptic('medium'); R.burst(e.x, e.y, [0.7, 0.7, 0.6], 24, 3.5, 1.2); break;
          case 'debris': audio.debris(panOf(e.x)); break;
          case 'pinned': haptic('warning'); break;
          case 'caught':
            audio.caught(); haptic('error'); R.onCaught(); run.endT = 1.5;
            if (music) try { music.duck(0.9, 2500); } catch (er) { }
            break;
          case 'escaped':
            audio.escaped(); haptic('success'); R.onEscaped(); R.flash(0.5); run.endT = 1.1;
            R.burst(sim.diver.x, sim.diver.y + 0.4, [1, 0.95, 0.75], 30, 3, 1);
            break;
        }
      }
    }

    // ---- loop -----------------------------------------------------------------------
    const STEP = 1 / 120;
    let acc = 0, lastThreat = 0;
    function tick(dtMs) {
      if (destroyed) return;
      let dt = Math.min(0.1, dtMs / 1000);
      // a brief slow moment after a genuinely close escape from the jaws
      let scale = 1;
      if (run.slow > 0) { run.slow -= dt; scale = 0.35; }
      if (keyAxis !== 0 && (sim.isDiving() || sim.state === GS.ASCENDING)) sim.steer(sim.diver.tx + keyAxis * 9 * dt);
      acc += dt * scale;
      let n = 0;
      while (acc >= STEP && n++ < 16) {
        sim.step(STEP);
        acc -= STEP;
        const ev = sim.drain();
        if (ev.length) onEvents(ev);
      }
      if (sim.state === GS.ASCENDING) run.minGap = Math.min(run.minGap, sim.diver.y - sim.creature.y);
      // score display follows the haul quickly
      const haul = sim.run.haul;
      if (shownHaul !== haul) { shownHaul = haul > shownHaul ? Math.min(haul, shownHaul + Math.max(1, (haul - shownHaul) * dt * 14)) : haul; H.score.textContent = fmt(shownHaul); }
      if (scoreTrack && (sim.isDiving() || sim.state === GS.ASCENDING)) { try { if (scoreTrack.value !== haul) scoreTrack.set(haul); } catch (e) { } }
      // end-of-run sequence: impact, darkness, then the result
      if (run.endT > 0) {
        run.endT -= dt;
        if (sim.state === GS.CAUGHT) R.setFade(run.endT < 1.1 ? 0.92 : 0);
        if (run.endT <= 0) { sim.finish(); if (sim.state === GS.OVER) { if (sim.run.result === 'caught') R.setFade(0.6); finishRun(); } }
      }
      const depth = clamp(-sim.diver.y / 140, 0, 1);
      const threat = R.threat || 0;
      audio.update(dt, depth, threat, clamp(sim.aware / 75, 0, 1), sim.creature.attack ? 1 : 0);
      if (music && Math.abs(threat - lastThreat) > 0.08) { lastThreat = threat; try { music.setIntensity(0.15 + threat * 0.6, { fadeMs: 600 }); } catch (e) { } }
      R.render(dt, sim);
    }
    // first frame, then ready
    R.render(0.016, sim);
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: dtMs => tick(dtMs) });
    else ctx.onFrame(dtMs => tick(dtMs));
    ctx.timeout(() => { if (screen === 'title') { H.hint.classList.remove('hide'); H.stats.classList.remove('hide'); showTitle(true); } }, 1800);
    showTitle(true); H.hint.classList.add('hide'); H.stats.classList.add('hide');

    // dev hooks for the headless tests
    if (window.__GREED_DEV) window.__greed = { sim, R, get screen() { return screen; }, setMode, save: () => save, toScreen: (x, y) => R.worldToScreen(x, y, {}) };
  }
};

})();
