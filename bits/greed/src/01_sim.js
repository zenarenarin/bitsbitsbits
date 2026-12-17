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
