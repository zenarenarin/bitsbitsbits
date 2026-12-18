// =====================================================================
// Simulation: dive-and-escape cycles in an endless shaft. Hold to dive,
// release to escape back up to the last safe air pocket, bank the haul,
// and start again from a deeper pocket. No rendering, no DOM: it runs
// headless in node for the playtest bots (dev/bots.js) and the checks in
// dev/scenarios.js and dev/fairness.js.
// World units: x across (-HALF_W..HALF_W), y up (0 = surface), 1 u = 2 m.
// =====================================================================
const CFG = {
  HALF_W: 4.6, WALL: 5.4, DIVER_R: 0.16, PICK_R: 0.34, M_PER_U: 2,
  START_Y: -0.9,
  // diving: full speed within half a second; a little faster in the deep
  DIVE: { v0: 4.4, vMax: 5.2, rampM: 1500, acc: 10 },
  // escaping: faster than the dive, so a dive of t seconds costs about 0.7 t to undo
  RISE: { v: 6.2, acc: 12 },
  STEER: { maxV: 9.5, accel: 70, k: 10 },
  // oxygen: one tank lasts 40 s of diving and escaping together
  O2: { max: 100, tankS: 40, graceS: 2, vent: 20, ventCool: 15, ventR: 0.8, refillS: 0.7, warnS: 3.5 },
  // checkpoints: how far each successful cycle moves the safe pocket down
  CP: { minAdv: 8, maxAdv: 36, frac: 0.55, bankS: 0.9, falseStart: 3 },
  GEN: { chunk: 6, look: 46 },
  FORM: { ahead: 21, gap: [1.15, 1.7], first: 2.7 },
  ZONES: [{ name: 'SHALLOW', m: 0 }, { name: 'TWILIGHT', m: 150 }, { name: 'MIDNIGHT', m: 450 }, { name: 'ABYSS', m: 900 }, { name: 'HADAL', m: 1500 }],
  STREAK: { window: 3.2, tiers: [[5, 2], [3, 1.5]] },
  NEAR_BONUS: 20, NEAR_MARGIN: 0.5,
  // an ordinary jellyfish shocks: a short loss of control and a lot of air
  SHOCK: { stun: 0.5, o2: 22, invuln: 1.2, knock: 3.6, opening: 1.8 },
  LETHAL: { m: 600, p: 0.07 },
  STEAL: { frac: 0.3, minHaul: 50, r: 1.0 },
  // predator geometry in world units around its mouth (the group is drawn at 0.72 scale)
  M: {
    jaw: 2.35, jawLo: 3.3, jawHi: 0.4, dome: [5.4, 4.9], domeDy: 7.16, suckHalf: 1.15,
    firstEyeS: 2.5, sweepM: 150, suckM: 450, minGap: 7.5, guardGap: 3.4, restGap: 22
  }
};
const TREASURE = {
  pearl: { score: [10, 20], interest: 3, r: 0.42 },
  relic: { score: [50, 100], interest: 10, r: 0.55 },
  abyssal: { score: [150, 300], interest: 26, r: 0.62 }
};
const GS = { READY: 'READY', POCKET: 'POCKET', DIVING: 'DIVING', ESCAPING: 'ESCAPING', BANKING: 'BANKING', DYING: 'DYING', OVER: 'GAME_OVER' };
const GS_NEXT = {
  READY: ['DIVING'], POCKET: ['DIVING'], DIVING: ['ESCAPING', 'DYING'],
  ESCAPING: ['BANKING', 'POCKET', 'DYING'], BANKING: ['POCKET'], DYING: ['GAME_OVER'], GAME_OVER: ['READY']
};
// the predator's behavioural states
const MS = {
  RESTING: 'RESTING', DORMANT: 'DORMANT', STALKING: 'STALKING', HUNTING: 'HUNTING', GUARDING: 'GUARDING',
  APPROACHING: 'APPROACHING', ATTACKING: 'ATTACKING', RECOVERING: 'RECOVERING', PURSUING: 'PURSUING'
};
const FORMS = ['SAFE', 'SPLIT', 'DANGER', 'DEEP', 'CHAIN', 'BAIT', 'VENT'];

const metresAt = y => Math.max(0, (CFG.START_Y - y) * CFG.M_PER_U);
const fallSpeed = m => lerp(CFG.DIVE.v0, CFG.DIVE.vMax, smooth(m / CFG.DIVE.rampM));
const zoneAt = m => { let z = 0; for (let i = 0; i < CFG.ZONES.length; i++) if (m >= CFG.ZONES[i].m) z = i; return z; };

// ---------------------------------------------------------------------
// Jellyfish geometry: one place defines the hitbox, the drawing follows it.
// Bell: circle above the centre. Tentacles: a capsule hanging below.
// ---------------------------------------------------------------------
const JELLY = { bellDy: 0.17, bellR: 0.25, tentTop: 0.02, tentBot: -0.42, tentR: 0.11, push: 0.45 };
function jellyCover(j) {
  // the static region a jelly can ever occupy (its whole drift), diver radius included
  const hw = j.ampX + (JELLY.bellR * j.s) + CFG.DIVER_R + JELLY.push + (j.deadly ? 0.2 : 0);
  return { x0: j.x0 - hw, x1: j.x0 + hw, yTop: j.y0 + j.ampY + (JELLY.bellDy + JELLY.bellR) * j.s + CFG.DIVER_R, yBot: j.y0 - j.ampY + JELLY.tentBot * j.s - CFG.DIVER_R };
}

// ---------------------------------------------------------------------
// The shaft. One seed fixes the rock and the jellyfish; treasure and air
// vents are laid out per dive by the simulation (they answer the diver).
// ---------------------------------------------------------------------
function createWorld(seed) {
  const rng = makeRng(seed);
  const W = { seed, rocks: [], treasures: [], jellies: [], vents: [], nid: 1 };
  const G = { front: -2, nextRock: -12 - rng.range(0, 4), lastSide: rng.sign(), nextJelly: -20 - rng.range(0, 6) };
  W.G = G;
  const id = () => W.nid++;
  W.id = id;

  // ---- free lanes: where can a diver be, and can it get there in time? ----
  function blockedAt(y, extra) {
    const iv = [];
    const R = CFG.DIVER_R;
    for (const b of W.rocks) {
      const dy = y - b.y, rr = b.r + R;
      if (Math.abs(dy) >= rr) continue;
      const h = Math.sqrt(rr * rr - dy * dy);
      iv.push([b.x - h, b.x + h]);
    }
    const js = extra ? W.jellies.concat(extra) : W.jellies;
    for (const j of js) {
      if (j.dead || j.cross) continue;
      const c = j.cov;
      if (y <= c.yTop && y >= c.yBot) iv.push([c.x0, c.x1]);
    }
    return iv;
  }
  function freeAt(y, extra) {
    const iv = blockedAt(y, extra).sort((a, b) => a[0] - b[0]);
    const out = []; let x = -CFG.HALF_W;
    for (const [a, b] of iv) { if (a > x) out.push([x, Math.min(a, CFG.HALF_W)]); x = Math.max(x, b); if (x >= CFG.HALF_W) break; }
    if (x < CFG.HALF_W) out.push([x, CFG.HALF_W]);
    return out.filter(s => s[1] - s[0] > 0.05);
  }
  // a lane must exist through every band, at the escape's speed (less sideways room per metre than the dive)
  function reach(yTop, yBot, extra) {
    const step = 0.35, dx = 0.7 * CFG.STEER.maxV * step / CFG.RISE.v;
    let set = freeAt(yTop, extra);
    for (let y = yTop - step; y >= yBot; y -= step) {
      const free = freeAt(y, extra), nxt = [];
      for (const [a, b] of set) for (const [c, d] of free) { const lo = Math.max(a - dx, c), hi = Math.min(b + dx, d); if (hi - lo > 0.02) nxt.push([lo, hi]); }
      if (!nxt.length) return null;
      set = nxt;
    }
    return set;
  }
  W.reach = reach; W.freeAt = freeAt;

  // ---- placement checks -------------------------------------------------------
  W.rockClear = (x, y, m) => W.rocks.every(b => Math.hypot(b.x - x, b.y - y) > b.r + m);
  W.jellyClear = (x, y, m) => W.jellies.every(j => {
    if (j.dead) return true;
    if (j.cross) return Math.abs(y - j.y0) > 1.4 + m;
    const c = j.cov; return x < c.x0 - m || x > c.x1 + m || y > c.yTop + m || y < c.yBot - m;
  });
  W.treasureClear = (x, y, m) => W.treasures.every(t => t.taken || Math.hypot(t.x - x, t.y - y) > m);
  W.ventClear = (x, y, m) => W.vents.every(v => Math.hypot(v.x - x, v.y - y) > v.r + m);

  // ---- rock formations ---------------------------------------------------------
  const blobFree = (b) => W.jellies.every(j => { if (j.cross) return Math.abs(b.y - j.y0) > b.r + 1.4; const c = j.cov; return b.x + b.r < c.x0 || b.x - b.r > c.x1 || b.y - b.r > c.yTop || b.y + b.r < c.yBot; });
  function placeBlobs(blobs) {
    for (let k = 0; k < 8; k++) {
      const dy = -k * 0.8;
      if (blobs.every(b => blobFree({ x: b.x, y: b.y + dy, r: b.r }))) { for (const b of blobs) { b.y += dy; W.rocks.push(b); } return true; }
    }
    return false;
  }
  function addLedge(side, reachU, y) {
    const wall = CFG.WALL, inner = side * (wall - reachU);
    const len = Math.abs(side * wall - inner), n = Math.max(2, Math.round(len / 1.1) + 1), blobs = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = lerp(1.3, 0.72, t) * rng.range(0.88, 1.08);
      blobs.push({ id: id(), x: lerp(side * (wall + 0.4), inner + side * r, t), y: y + rng.range(-0.15, 0.15) + t * rng.range(0.25, 0.6), r, tip: -side, ledge: side });
    }
    placeBlobs(blobs);
    return inner;
  }
  function genRocks(y0, y1) {
    while (G.nextRock > y1 && G.nextRock <= y0) {
      const y = G.nextRock, m = metresAt(y), z = zoneAt(m);
      const roll = rng();
      if (z >= 2 && roll < 0.2) {
        // a pillar: two passages either side
        const x = rng.range(-0.8, 0.8), r = rng.range(0.8, 1.05);
        const blobs = [{ id: id(), x, y, r, tip: 0 }];
        if (z >= 4 && rng.chance(0.5)) blobs.push({ id: id(), x: x + rng.range(-0.3, 0.3), y: y - rng.range(0.9, 1.3), r: r * 0.7, tip: 0 });
        placeBlobs(blobs);
      } else if (z >= 1 && roll < 0.38) {
        // ledges from both walls, offset in height: a gentle slalom
        addLedge(-1, rng.range(1.2, 2.2), y);
        addLedge(1, rng.range(1.2, 2.2), y - rng.range(3, 4.5));
      } else {
        const s = rng.chance(0.7) ? -G.lastSide : G.lastSide; G.lastSide = s;
        addLedge(s, rng.range(1.2, 2.6), y);
      }
      G.nextRock -= rng.range(11, 17) - Math.min(3, z * 0.8);
    }
  }

  // ---- jellyfish: progressive behaviour, never an impossible combination ------
  function makeJelly(x0, y0, z, opt) {
    const m = metresAt(y0);
    const deadly = !opt.cross && m >= CFG.LETHAL.m && rng.chance(CFG.LETHAL.p * (1 + Math.min(1, (m - CFG.LETHAL.m) / 900)));
    const fast = !deadly && z >= 2 && rng.chance(z >= 3 ? 0.2 : 0.12);
    const sp = [0.45, 0.6, 0.78, 0.9, 1.0][z] * (fast ? 1.7 : 1) * (deadly ? 0.6 : 1) * rng.range(0.8, 1.2);
    const j = {
      id: id(), x0, y0, s: rng.range(0.85, 1.25) * (opt.small ? 0.85 : 1) * (deadly ? 1.1 : 1),
      ampX: opt.ampX != null ? opt.ampX : rng.range(0.3, [1.1, 1.3, 1.5, 1.6, 1.6][z]) * (deadly ? 0.5 : 1),
      fx: rng.range(0.35, 0.6) * sp, ph: rng.range(0, TAU),
      ampY: rng.range(0.15, 0.45), fy: rng.range(0.5, 0.9), ph2: rng.range(0, TAU),
      cross: !!opt.cross, vx: opt.cross ? rng.sign() * rng.range(0.8, 1.3) * sp : 0, fast, deadly,
      push: 0
    };
    j.cov = jellyCover(j);
    return j;
  }
  function jellyOK(j) {
    if (!W.rockClear(j.x0, j.y0, 1.3 * j.s + 0.3)) return false;
    if (j.cross) {
      // a crossing jelly sweeps the whole width: it travels alone, away from rock
      if (W.jellies.some(o => !o.dead && Math.abs(o.y0 - j.y0) < 4.5)) return false;
      if (W.rocks.some(b => Math.abs(b.y - j.y0) < b.r + 1.6)) return false;
      return true;
    }
    if (W.jellies.some(o => !o.dead && o.cross && Math.abs(o.y0 - j.y0) < 4.5)) return false;
    // a lane must always exist through the band, both ways
    if (!reach(j.cov.yTop + 6, j.cov.yBot - 2, [j])) return false;
    return true;
  }
  function genJellies(y0, y1) {
    while (G.nextJelly > y1 && G.nextJelly <= y0) {
      const y = G.nextJelly, m = metresAt(y), z = zoneAt(m);
      const spacing = [[7, 11], [6, 9.5], [5, 8], [4.6, 7.2], [4.2, 6.5]][z];
      const pairP = [0.15, 0.3, 0.4, 0.45, 0.5][z], tripleP = [0, 0.04, 0.1, 0.15, 0.25][z], crossP = [0, 0.06, 0.12, 0.16, 0.2][z];
      const roll = rng();
      let made = 0;
      if (roll < crossP) {
        const j = makeJelly(rng.range(-3.5, 3.5), y, z, { cross: true, ampX: 0 });
        if (jellyOK(j)) { W.jellies.push(j); made++; }
      } else {
        const n = roll < crossP + tripleP ? 3 : roll < crossP + tripleP + pairP ? 2 : 1;
        for (let k = 0; k < n; k++) {
          for (let tries = 0; tries < 10; tries++) {
            const j = makeJelly(rng.range(-3.8, 3.8), y + rng.range(-1.6, 1.6), z, n > 1 ? { ampX: rng.range(0.2, 0.75), small: n > 2 } : {});
            if (jellyOK(j)) { W.jellies.push(j); made++; break; }
          }
        }
      }
      G.nextJelly -= rng.range(spacing[0], spacing[1]) + (made === 0 ? -2 : 0);
    }
  }

  W.gen = function (toY) {
    while (G.front > toY) {
      const y0 = G.front, y1 = y0 - CFG.GEN.chunk;
      genRocks(y0, y1); genJellies(y0, y1);
      G.front = y1;
    }
  };
  // a safe pocket is a clear chamber: nothing solid or stinging around it
  W.clearAround = function (y) {
    const keepR = [], keepJ = [];
    for (const b of W.rocks) { if (b.y - b.r < y + 2.6 && b.y + b.r > y - 2.8) b.dead = true; else keepR.push(b); }
    for (const j of W.jellies) { const c = j.cov; if (c.yBot < y + 2.6 && c.yTop > y - 3.4 || j.cross && Math.abs(j.y0 - y) < 4) j.dead = true; else keepJ.push(j); }
    W.rocks = keepR; W.jellies = keepJ;
  };
  W.cull = function (aboveY) {
    for (const k of ['rocks', 'treasures', 'jellies', 'vents']) {
      const keep = [];
      for (const e of W[k]) { if (e.y0 != null ? e.y0 - 2 > aboveY : e.y > aboveY) e.dead = true; else keep.push(e); }
      W[k] = keep;
    }
  };
  return W;
}

// ---------------------------------------------------------------------
function createSim() {
  const S = { state: GS.READY, events: [] };
  let W, brng, frng;
  const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
  S.drain = () => { const e = S.events; S.events = []; return e; };
  const O2RATE = CFG.O2.max / CFG.O2.tankS;
  S.O2RATE = O2RATE;

  S.reset = function (seed, mode) {
    W = S.world = createWorld(seed);
    brng = makeRng((seed ^ 0x9E3779B9) >>> 0);
    frng = makeRng((seed ^ 0x51ED270B) >>> 0);
    S.seed = seed; S.mode = mode || 'free';
    S.state = GS.READY; S.t = 0; S.runT = 0; S.events = []; S.dyingT = 0;
    S.cp = { y: CFG.START_Y, n: 0, surface: true };
    S.cpPrev = null;
    S.diver = { x: 0, y: CFG.START_Y, vx: 0, vy: 0, tx: 0, nudge: 0, facing: 1, maxDepth: 0, stun: 0, invuln: 0 };
    S.o2 = CFG.O2.max; S.grace = -1; S.breathT = 0;
    S.bank = null;
    S.run = {
      banked: 0, lost: 0, score: 0, depthM: 0, dives: 0, banks: 0, falseStarts: 0, bestHaul: 0,
      count: { pearl: 0, relic: 0, abyssal: 0 }, collected: 0, vents: 0, ventsMissed: 0,
      attacks: 0, dodges: 0, nearMisses: 0, steals: 0, stolen: 0, shocks: 0, guards: 0,
      cause: null, graceUsed: 0, graceSaves: 0, cycleS: [], diveS: [], escapeS: [], escAttacks: [], forms: []
    };
    S.mon = {
      x: 0, y: CFG.START_Y - 30, vx: 0, state: MS.RESTING, t: 0, dur: 0, aggr: 0, hunting: false,
      eye: 0, attack: null, lastType: null, chain: 0, wanderX: 0, wanderT: 0, hideT: 0,
      jitter: 0, lastVxSign: 0, laneX: 0, dodgeBias: 0, encounters: 0, retry: 0, opening: 0,
      pursuit: 0, guard: null, loot: 0, minGap: CFG.M.minGap, lastAtkT: -99, prevType: null
    };
    S.flow = { x: 0, pull: 0 };
    S.lastFirst = null;
    W.gen(S.cp.y - CFG.GEN.look);
    prepareDive();
  };
  function go(to) {
    if (S.state === to) return true;
    if (!(GS_NEXT[S.state] || []).includes(to)) return false;
    const from = S.state; S.state = to; emit('state', { from, to });
    return true;
  }
  S.active = () => S.state === GS.DIVING || S.state === GS.ESCAPING;
  S.isPlaying = () => S.state !== GS.READY && S.state !== GS.DYING && S.state !== GS.OVER;
  S.depthM = () => metresAt(S.diver.y);
  S.zone = () => zoneAt(S.depthM());
  S.o2s = () => S.o2 / O2RATE;
  // seconds of air the way home costs from here, and as a fraction of the tank (the gauge's notch)
  S.retS = () => Math.max(0, S.cp.y - S.diver.y) / CFG.RISE.v;
  S.retFrac = () => clamp(S.retS() * O2RATE / CFG.O2.max, 0, 1);
  S.haul = () => S.dive.haul;
  S.score = () => S.run.banked;
  S.steer = function (tx) { S.diver.tx = clamp(tx + S.diver.nudge, -CFG.HALF_W, CFG.HALF_W); };
  S.finish = function () { if (S.state === GS.DYING) go(GS.OVER); };

  // ---- the cycle: hold to dive, release to escape ---------------------------------
  S.start = S.beginDive = function () {
    if (S.state !== GS.READY && S.state !== GS.POCKET) return false;
    const d = S.diver, dv = S.dive;
    d.tx = d.x; d.nudge = 0; d.vy = 0;
    dv.started = true; dv.t = 0; dv.escT = 0; dv.startY = S.cp.y; dv.minY = S.cp.y; dv.runT0 = S.runT;
    S.o2 = CFG.O2.max; S.grace = -1;
    go(GS.DIVING);
    S.run.dives++;
    const m = S.mon;
    m.attack = null; m.pursuit = 0; m.guard = null;
    setMode(S.run.dives === 1 ? MS.DORMANT : MS.STALKING, brng.range(4, 7));
    emit('dive', { n: dv.n });
    return true;
  };
  S.escape = function () {
    if (S.state !== GS.DIVING) return false; // committed once per dive
    const dv = S.dive, m = S.mon;
    dv.escT = 0; dv.diveS = dv.t;
    go(GS.ESCAPING);
    // how hard the chase is: what you carry, how far down you are, how roused it is
    const A = m.aggr;
    m.pursuit = dv.haul >= 30 ? 1 + (A > 0.45 ? 1 : 0) + (A > 0.72 ? 1 : 0) : (S.depthM() > 250 && dv.haul > 0 ? 1 : 0);
    dv.pursuit0 = m.pursuit;
    if (!m.attack) setMode(MS.PURSUING, brng.range(0.8, 1.3));
    emit('escape', { haul: dv.haul, pursuit: m.pursuit });
    return true;
  };

  // ---- per-dive layout: treasure formations and air vents --------------------------
  function prepareDive() {
    for (const t of W.treasures) t.dead = true;
    for (const v of W.vents) v.dead = true;
    W.treasures = []; W.vents = [];
    const prev = S.dive;
    S.dive = {
      n: prev ? prev.n + 1 : 1, started: false, t: 0, escT: 0, startY: S.cp.y, minY: S.cp.y,
      haul: 0, streak: 0, mult: 1, lastCollectT: -99, rare: 0, lastVal: 0, lastValT: -99, warned: false,
      form: { nextY: S.cp.y - CFG.FORM.first, last: null, first: true, baitDone: false, lastVentY: S.cp.y, seq: [] }
    };
    genFormations(S.cp.y);
  }
  function value(type, m) {
    const [lo, hi] = TREASURE[type].score;
    const v = lerp(lo, hi, frng()) * (1 + Math.min(1, m / 1500) * 0.5);
    return Math.max(5, Math.round(v / 5) * 5);
  }
  function inLayout(x, y) { return Math.abs(x) <= CFG.HALF_W - 0.35 && y < S.cp.y - 2; }
  function addTreasure(type, x, y, extra) {
    const r = TREASURE[type].r;
    if (!inLayout(x, y)) return null;
    if (!W.rockClear(x, y, r + 0.25) || !W.jellyClear(x, y, r + 0.12) || !W.ventClear(x, y, r + 0.4) || !W.treasureClear(x, y, 0.78)) return null;
    const t = Object.assign({ id: W.id(), type, x, y, value: value(type, metresAt(y)), taken: false, ph: frng.range(0, TAU) }, extra || {});
    W.treasures.push(t);
    return t;
  }
  function addVent(x, y) {
    if (!inLayout(x, y) || !W.rockClear(x, y, CFG.O2.ventR + 0.4) || !W.jellyClear(x, y, CFG.O2.ventR + 0.3) || !W.treasureClear(x, y, CFG.O2.ventR + 0.5)) return null;
    const v = { id: W.id(), x, y, r: CFG.O2.ventR, cool: 0, uses: 0, passed: false };
    W.vents.push(v);
    return v;
  }
  // try a few horizontal positions for a shape; return the placed items
  function tryShape(build, xs) {
    for (const x of xs) {
      const placed = build(x);
      if (placed) return placed;
    }
    return null;
  }
  const B = {
    // a tight cluster in open water: an easy, quick reward
    SAFE(y, first) {
      const cx0 = first ? clamp(S.diver.x + frng.range(-1, 1), -3, 3) : frng.range(-3, 3);
      const n = frng.int(3, 5), rad = frng.range(0.75, 0.95), a0 = frng.range(0, TAU);
      return tryShape(cx => {
        const pts = [];
        for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; pts.push([cx + Math.cos(a) * rad, y - rad + Math.sin(a) * rad]); }
        if (!pts.every(([x, yy]) => inLayout(x, yy) && W.rockClear(x, yy, 0.7) && W.jellyClear(x, yy, 0.55))) return null;
        return pts.map(([x, yy]) => addTreasure('pearl', x, yy)).filter(Boolean);
      }, [cx0, -cx0 * 0.5, cx0 + 1.5, cx0 - 1.5, 0]);
    },
    // two sides, only one can be taken: pearls one way, a relic near danger the other
    SPLIT(y) {
      const s = frng.sign(), out = [];
      for (let i = 0; i < 3; i++) { const t = addTreasure('pearl', s * (2.7 + (i - 1) * 0.35), y - i * 0.75); if (t) out.push(t); }
      const r = addTreasure('relic', -s * 2.9, y - 0.9) || addTreasure('relic', -s * 2.3, y - 1.3);
      if (r) out.push(r);
      return out.length >= 2 ? out : (out.forEach(kill), null);
    },
    // a relic hard against a jellyfish's reach or a ledge's tip
    DANGER(y) {
      const near = W.jellies.filter(j => !j.dead && !j.cross && Math.abs(j.y0 - y) < 3.5);
      for (const j of near) {
        const c = j.cov;
        for (const x of frng.chance(0.5) ? [c.x0 - 0.72, c.x1 + 0.72] : [c.x1 + 0.72, c.x0 - 0.72]) { const t = addTreasure('relic', x, j.y0 + frng.range(-0.4, 0.4), { danger: 'jelly' }); if (t) return [t]; }
      }
      const ledges = W.rocks.filter(b => b.ledge && Math.abs(b.y - y) < 3.5 && Math.abs(b.x) < CFG.WALL - 1);
      for (const b of ledges) { const t = addTreasure('relic', b.x - b.ledge * (b.r + 0.72), b.y - b.r * 0.4, { danger: 'rock' }); if (t) return [t]; }
      return null;
    },
    // a line of pearls leading down to a relic: the chain pulls you deeper
    CHAIN(y) {
      const n = frng.int(5, 7), x0 = frng.range(-3, 3), x1 = clamp(-x0 + frng.range(-1, 1), -3.4, 3.4), out = [];
      for (let i = 0; i < n; i++) { const t = addTreasure('pearl', lerp(x0, x1, i / (n - 1)) + Math.sin(i * 1.3) * 0.25, y - i * 1.05); if (t) out.push(t); }
      const last = out.length ? out[out.length - 1] : null;
      if (last) { const t = addTreasure('relic', clamp(last.x + frng.range(-0.6, 0.6), -3.6, 3.6), last.y - 1.4); if (t) out.push(t); }
      return out.length >= 4 ? out : (out.forEach(kill), null);
    },
    // the deep reward: a rare piece, only where the way back is still affordable
    DEEP(y) {
      return tryShape(x => {
        const t = addTreasure('abyssal', x, y - 1.2); if (!t) return null;
        const out = [t];
        for (const dx of [-0.9, 0.9]) { const p = addTreasure('pearl', x + dx, y); if (p) out.push(p); }
        return out;
      }, [frng.range(-3, 3), frng.range(-3, 3), 0, 2, -2]);
    },
    // bait: a prize at the edge of the creature's territory; it guards it
    BAIT(y, _f, dep) {
      const s = frng.sign(), type = dep > 30 && frng.chance(0.6) ? 'abyssal' : 'relic';
      const t = addTreasure(type, s * 2.6, y - 0.6, { bait: true }) || addTreasure(type, s * 2.2, y - 1.4, { bait: true });
      if (!t) return null;
      S.dive.form.baitDone = true;
      return [t];
    },
    // air: a vent of trapped bubbles, with a little bait around it
    VENT(y) {
      return tryShape(x => {
        const v = addVent(x, y - 0.6); if (!v) return null;
        const out = [];
        for (const dx of [-1.1, 1.1]) { const p = addTreasure('pearl', x + dx, y - 0.3); if (p) out.push(p); }
        S.dive.form.lastVentY = v.y;
        return out.concat([v]);
      }, [frng.range(-3, 3), frng.range(-3, 3), 0]);
    }
  };
  function kill(t) { const i = W.treasures.indexOf(t); if (i >= 0) W.treasures.splice(i, 1); t.dead = true; }
  function spawnFormation(refY) {
    const F = S.dive.form, y = F.nextY;
    const v = fallSpeed(metresAt(y));
    const arriveS = Math.max(0, (refY - y) / v);
    const o2Arrive = (S.state === GS.DIVING ? S.o2s() : CFG.O2.tankS) - arriveS;
    const retS = (S.cp.y - y) / CFG.RISE.v;
    const spare = o2Arrive - retS; // air left on arrival after paying for the way home
    const dep = S.cp.y - y;
    const w = {};
    if (F.first) {
      // the first find, within a second of leaving the pocket; never the same opening twice running
      for (const k of ['SAFE', 'CHAIN', 'SPLIT']) if (k !== S.lastFirst) w[k] = k === 'SAFE' ? 2 : 1;
    } else {
      if (spare >= 2.5) { w.SAFE = 1.6; w.SPLIT = 1.8; w.CHAIN = 1.8; w.DANGER = 2.2; }
      if (spare >= 4 && dep >= 22) w.DEEP = 1.4 + Math.min(1.5, dep / 60);
      if (spare >= 4 && dep >= 9 && !F.baitDone && S.cp.n + S.dive.n > 1) w.BAIT = 1.8;
      if (spare < 14 && spare + CFG.O2.vent / O2RATE >= 3 && F.lastVentY - y > 16) w.VENT = spare < 6 ? 6 : 2.2;
      if (F.last && w[F.last] && Object.keys(w).length > 1) delete w[F.last];
    }
    let bottom = null, type = null;
    const keys = Object.keys(w);
    while (keys.length && bottom == null) {
      let tot = 0; for (const k of keys) tot += w[k];
      let r = frng() * tot, pick = keys[0];
      for (const k of keys) { r -= w[k]; if (r <= 0) { pick = k; break; } }
      const items = B[pick](y, F.first, dep);
      if (items && items.length) { type = pick; bottom = Math.min.apply(null, items.map(t => t.y)); }
      else keys.splice(keys.indexOf(pick), 1);
    }
    if (type) {
      if (F.first) S.lastFirst = type;
      F.first = false; F.last = type; F.seq.push(type);
      S.run.forms.push(type);
      F.nextY = bottom - v * frng.range(CFG.FORM.gap[0], CFG.FORM.gap[1]);
    } else F.nextY -= 2.5; // nothing fits here (or nothing is fair this deep): look a little further down
  }
  function genFormations(refY) {
    const F = S.dive.form;
    let guard = 0;
    while (F.nextY > refY - CFG.FORM.ahead && guard++ < 20) spawnFormation(refY);
  }

  // ---- jellyfish positions and hitboxes --------------------------------------
  S.jellyPosAt = function (j, t, out) {
    out = out || {};
    let x;
    if (j.cross) {
      // bounce across the column
      const span = 2 * (CFG.HALF_W - 0.5), u = ((j.x0 + CFG.HALF_W - 0.5) + j.vx * t) % (2 * span);
      const p = u < 0 ? u + 2 * span : u;
      x = -(CFG.HALF_W - 0.5) + (p < span ? p : 2 * span - p);
    } else x = j.x0 + j.ampX * Math.sin(j.fx * t + j.ph);
    out.x = x + j.push;
    out.y = j.y0 + j.ampY * Math.sin(j.fy * t + j.ph2);
    return out;
  };
  S.jellyPos = (j, out) => S.jellyPosAt(j, S.t, out);
  const _jp = {};
  function jellyHit(j, d) {
    const p = S.jellyPos(j, _jp), s = j.s, R = CFG.DIVER_R;
    const bx = p.x, by = p.y + JELLY.bellDy * s;
    if (Math.hypot(d.x - bx, d.y - by) < JELLY.bellR * s + R) return true;
    const t0 = p.y + JELLY.tentTop * s, t1 = p.y + JELLY.tentBot * s;
    const cy = clamp(d.y, t1, t0);
    return Math.hypot(d.x - p.x, d.y - cy) < JELLY.tentR * s + R;
  }
  function shock(j) {
    const d = S.diver, dv = S.dive, p = S.jellyPos(j, _jp), SH = CFG.SHOCK;
    if (j.deadly) { die('jelly', { id: j.id }); return; }
    if (d.invuln > 0) return;
    d.stun = SH.stun; d.invuln = SH.invuln;
    const before = S.o2;
    S.o2 = Math.max(0, S.o2 - SH.o2);
    d.vx = (sign(d.x - p.x) || 1) * SH.knock; d.vy *= 0.3;
    if (dv.mult > 1) emit('streakEnd');
    dv.streak = 0; dv.mult = 1;
    S.mon.opening = SH.opening; // a stunned diver is an opportunity
    S.run.shocks++;
    emit('shock', { id: j.id, x: d.x, y: d.y, from: before, to: S.o2 });
  }

  // ---- the predator's body: jaws and skull, always solid -----------------------
  function monsterHits(d) {
    const m = S.mon, M = CFG.M, R = CFG.DIVER_R;
    const dx = d.x - m.x, dy = d.y - m.y;
    if (Math.abs(dx) < M.jaw + R && dy > -M.jawLo && dy < M.jawHi) return 'jaws';
    const ex = dx / (M.dome[0] + R), ey = (dy + M.domeDy) / (M.dome[1] + R);
    if (ex * ex + ey * ey < 1) return 'body';
    const a = m.attack;
    if (a && a.type === 'suction' && a.phase === 'execute' && Math.abs(dx) < M.suckHalf + R && dy > 0 && dy < 7) return 'suction';
    if (a && a.type === 'sweep' && (a.phase === 'execute' || a.phase === 'hold') && a.side * (d.x - a.front) > -R) return 'sweep';
    return null;
  }

  // ---- death -------------------------------------------------------------------
  function die(cause, extra) {
    if (!S.active()) return;
    const dv = S.dive;
    S.run.cause = cause; S.run.lost = dv.haul;
    go(GS.DYING);
    S.dyingT = cause === 'jelly' ? 0.8 : cause === 'monster' ? 1.2 : 1.7;
    if (S.mon.attack) S.mon.attack.phase = 'recover';
    emit('death', Object.assign({ cause, x: S.diver.x, y: S.diver.y, lost: dv.haul }, extra || {}));
  }

  // ---- treasure, combos and the predator's interest ----------------------------
  function collect() {
    const d = S.diver, dv = S.dive, m = S.mon;
    for (const t of W.treasures) {
      if (t.taken || Math.abs(t.y - d.y) > 1.2) continue;
      const def = TREASURE[t.type];
      if (Math.hypot(t.x - d.x, t.y - d.y) > def.r + CFG.PICK_R) continue;
      t.taken = true; // atomic: each object is collected once
      dv.streak = S.runT - dv.lastCollectT <= CFG.STREAK.window ? dv.streak + 1 : 1;
      dv.lastCollectT = S.runT;
      let mult = 1;
      for (const [n, k] of CFG.STREAK.tiers) if (dv.streak >= n) { mult = k; break; }
      const pts = Math.round(t.value * mult);
      dv.mult = mult; dv.haul += pts;
      S.run.count[t.type]++; S.run.collected++;
      dv.lastVal = t.value; dv.lastValT = S.runT;
      if (t.type !== 'pearl') {
        dv.rare++;
        // a rare piece wakes it: the eye opens and it starts to close in
        if (S.state === GS.DIVING && (m.state === MS.DORMANT || m.state === MS.STALKING || m.state === MS.HUNTING)) {
          m.hideT = 0;
          if (m.state === MS.DORMANT) setMode(MS.STALKING);
          m.t = 0; m.dur = brng.range(1.2, 2.2);
        }
      }
      if (t.bait && m.guard === t) m.guard = null;
      emit('collect', { kind: t.type, value: t.value, pts, mult, streak: dv.streak, x: t.x, y: t.y, id: t.id, haul: dv.haul });
    }
    if (dv.streak > 0 && S.runT - dv.lastCollectT > CFG.STREAK.window) { if (dv.mult > 1) emit('streakEnd'); dv.streak = 0; dv.mult = 1; }
  }

  // ---- oxygen and vents -------------------------------------------------------------
  function breathe(dt) {
    const d = S.diver, dv = S.dive;
    S.o2 = Math.max(0, S.o2 - O2RATE * dt);
    for (const v of W.vents) {
      if (v.cool > 0) continue;
      if (!v.passed && S.state === GS.DIVING && v.y > d.y + v.r + 1.2) { v.passed = true; S.run.ventsMissed++; emit('ventMissed', { id: v.id }); }
      if (Math.hypot(v.x - d.x, v.y - d.y) < v.r + CFG.PICK_R) {
        const before = S.o2;
        S.o2 = Math.min(CFG.O2.max, S.o2 + CFG.O2.vent);
        if (S.grace >= 0) S.run.graceSaves++;
        S.grace = -1; S.breathT = 0.8;
        v.cool = CFG.O2.ventCool; v.uses++; v.passed = true;
        S.run.vents++;
        emit('vent', { id: v.id, x: v.x, y: v.y, from: before, to: S.o2 });
      }
    }
    // the turn-back moment: the air left is about what the way home costs
    if (!dv.warned && S.state === GS.DIVING && S.o2s() < S.retS() + CFG.O2.warnS) { dv.warned = true; emit('turnBack'); }
    if (S.o2 <= 0) {
      // a short emergency window; it can only be closed by real air
      if (S.grace < 0) { S.grace = CFG.O2.graceS; S.run.graceUsed++; emit('gasp'); }
      S.grace -= dt;
      if (S.grace <= 0) die('oxygen');
    }
    S.breathT = Math.max(0, S.breathT - dt);
  }

  // ---- the diver ----------------------------------------------------------------
  function stepDiver(dt) {
    const d = S.diver, ST = CFG.STEER, st = S.state;
    d.stun = Math.max(0, d.stun - dt); d.invuln = Math.max(0, d.invuln - dt);
    if (d.stun > 0) d.vx = approach(d.vx, 0, 6 * dt);
    else d.vx = approach(d.vx, clamp((d.tx - d.x) * ST.k, -ST.maxV, ST.maxV), ST.accel * dt);
    d.x += d.vx * dt;
    if (Math.abs(d.vx) > 0.4) d.facing = sign(d.vx);
    let vt = st === GS.DIVING ? -fallSpeed(S.depthM()) : st === GS.ESCAPING ? CFG.RISE.v : 0;
    if (d.stun > 0) vt *= 0.4;
    d.vy = approach(d.vy, vt, (st === GS.ESCAPING ? CFG.RISE.acc : CFG.DIVE.acc) * dt);
    d.y += d.vy * dt;
    // rocks: push out and slide toward open water, going down or coming up
    const R = CFG.DIVER_R;
    for (const b of W.rocks) {
      if (Math.abs(b.y - d.y) > b.r + 1) continue;
      const dx = d.x - b.x, dy = d.y - b.y, dist = Math.hypot(dx, dy), mm = b.r + R;
      if (dist < mm && dist > 1e-6) {
        const nx = dx / dist, ny = dy / dist;
        d.x = b.x + nx * mm; d.y = b.y + ny * mm;
        const vn = d.vx * nx + d.vy * ny;
        if (vn < 0) { d.vx -= vn * nx; d.vy -= vn * ny; }
        if (Math.abs(ny) > 0.2) {
          const out = b.tip || (Math.abs(nx) > 0.15 ? sign(nx) : sign(d.x - b.x + (d.x >= 0 ? -0.01 : 0.01)));
          d.vx += out * 14 * dt;
          const nd = out * 4.5 * dt; d.nudge += nd; d.tx = clamp(d.tx + nd, -CFG.HALF_W, CFG.HALF_W);
        }
      }
    }
    // currents from the predator drift the steering target; the player must answer them
    if (S.flow.x) { const nd = S.flow.x * dt; d.nudge += nd; d.tx = clamp(d.tx + nd, -CFG.HALF_W, CFG.HALF_W); }
    if (d.x < -CFG.HALF_W) { d.x = -CFG.HALF_W; if (d.vx < 0) d.vx = 0; }
    if (d.x > CFG.HALF_W) { d.x = CFG.HALF_W; if (d.vx > 0) d.vx = 0; }
    if (d.y > S.cp.y) { d.y = S.cp.y; if (d.vy > 0 && st !== GS.ESCAPING) d.vy = 0; }
    d.maxDepth = Math.max(d.maxDepth, S.depthM());
  }

  // ---- reaching the pocket: bank, breathe, move the checkpoint down ------------------
  function reachPocket() {
    const d = S.diver, dv = S.dive, m = S.mon;
    d.y = S.cp.y; d.vy = 0;
    if (m.attack) { emit('attack', { kind: m.attack.type, phase: 'abort' }); m.attack = null; S.flow.x = 0; }
    setMode(MS.RESTING);
    S.grace = -1;
    const dep = S.cp.y - dv.minY;
    if (dv.haul === 0 && dep < CFG.CP.falseStart) {
      // a false start: nothing to bank, no checkpoint earned
      S.run.falseStarts++;
      go(GS.POCKET);
      S.o2 = CFG.O2.max;
      prepareDive();
      return;
    }
    const amount = dv.haul;
    dv.haul = 0; // banked exactly once
    S.run.banked += amount; S.run.banks++; S.run.bestHaul = Math.max(S.run.bestHaul, amount);
    S.run.score = S.run.banked;
    S.run.diveS.push(dv.diveS || 0); S.run.escapeS.push(dv.escT); S.run.cycleS.push(S.runT - dv.runT0 + CFG.CP.bankS);
    S.run.escAttacks.push(dv.escAttacks || 0);
    if (dv.mult > 1) emit('streakEnd');
    dv.streak = 0; dv.mult = 1;
    go(GS.BANKING);
    // the next checkpoint: a share of the way you went, never less than a little
    const adv = clamp(dep * CFG.CP.frac, CFG.CP.minAdv, CFG.CP.maxAdv);
    const y1 = S.cp.y - adv;
    S.bank = { t: 0, phase: 'bank', amount, o2From: S.o2, y0: S.cp.y, y1, x0: d.x, path: null, dur: clamp(0.55 + adv / 34, 0.8, 1.6) };
    emit('bank', { haul: amount, total: S.run.banked, depthM: dep * CFG.M_PER_U, n: S.cp.n });
  }
  function buildPath(x0, y0, y1) {
    const pts = []; let x = x0;
    const n = Math.max(2, Math.ceil((y0 - y1) / 0.5));
    for (let i = 0; i <= n; i++) {
      const y = lerp(y0, y1, i / n);
      let best = null, bd = Infinity;
      for (const [a, b] of W.freeAt(y)) {
        if (b - a < 0.55) continue;
        const cx = clamp(x, a + 0.25, b - 0.25), dd = Math.abs(cx - x);
        if (dd < bd) { bd = dd; best = cx; }
      }
      if (best != null) x = best;
      pts.push(x);
    }
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < pts.length - 1; i++) pts[i] = (pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4;
    return pts;
  }
  function stepBank(dt) {
    const bk = S.bank, d = S.diver;
    bk.t += dt;
    if (bk.phase === 'bank') {
      S.o2 = lerp(bk.o2From, CFG.O2.max, smooth(bk.t / CFG.O2.refillS));
      d.vx *= Math.exp(-4 * dt); d.x += d.vx * dt;
      if (bk.t >= CFG.CP.bankS) {
        S.o2 = CFG.O2.max;
        // the new pocket: cleared, and the old dive's leftovers wash away
        W.gen(bk.y1 - CFG.GEN.look);
        W.clearAround(bk.y1);
        bk.path = buildPath(d.x, bk.y0, bk.y1);
        bk.phase = 'transfer'; bk.t = 0; bk.x0 = d.x;
        S.cpPrev = S.cp;
        S.cp = { y: bk.y1, n: S.cp.n + 1, surface: false };
        prepareDive();
        emit('checkpoint', { n: S.cp.n, y: S.cp.y, depthM: metresAt(S.cp.y) });
      }
    } else {
      const k = clamp(bk.t / bk.dur, 0, 1), e = k * k * (3 - 2 * k);
      const y = lerp(bk.y0, bk.y1, e);
      const pi = clamp((bk.y0 - y) / (bk.y0 - bk.y1) * (bk.path.length - 1), 0, bk.path.length - 1);
      const i0 = Math.floor(pi), i1 = Math.min(bk.path.length - 1, i0 + 1);
      const nx = lerp(bk.path[i0], bk.path[i1], pi - i0);
      d.vx = (nx - d.x) / Math.max(dt, 1e-3); d.vy = (y - d.y) / Math.max(dt, 1e-3);
      d.x = nx; d.y = y; d.tx = nx; d.nudge = 0;
      d.maxDepth = Math.max(d.maxDepth, S.depthM());
      if (k >= 1) { d.vx = 0; d.vy = 0; S.bank = null; S.cpPrev = null; W.cull(S.cp.y + 10); go(GS.POCKET); }
    }
  }

  // ---- the predator: hidden interest + behaviour -----------------------------------
  const M = CFG.M;
  function aggression() {
    const m = S.mon, dv = S.dive;
    const depth = 0.3 * clamp(S.depthM() / 1200, 0, 1);
    const greed = 0.3 * clamp(dv.haul / 350, 0, 1) + 0.12 * clamp(dv.lastVal / 200, 0, 1) * Math.exp(-(S.runT - dv.lastValT) / 8) + 0.1 * clamp(dv.rare / 3, 0, 1);
    const time = 0.1 * clamp(dv.t / 20, 0, 1), enc = 0.08 * clamp(m.encounters / 8, 0, 1);
    return clamp(depth + greed + time + enc, 0, 1);
  }
  function setMode(s, dur) {
    const m = S.mon; if (m.state === s && dur == null) return;
    const from = m.state; m.state = s; m.t = 0; m.dur = dur || 0;
    if (from !== s) emit('mstate', { from, to: s });
  }
  const dir = () => (S.state === GS.ESCAPING ? 1 : -1);
  function predictX(lead) {
    const d = S.diver, m = S.mon, A = m.aggr;
    // it reads your line, and remembers which way you like to slip away
    const x = d.x + d.vx * lead * (1 - Math.min(0.6, m.jitter * 0.25)) + m.dodgeBias * 0.6 * A;
    return clamp(x, -CFG.HALF_W + 0.3, CFG.HALF_W - 0.3);
  }
  const _q = {};
  // the whole way from here to there must be clear for the next few metres (ahead = the way the diver moves)
  function corridor(x0, x1) {
    const d = S.diver, up = dir() > 0, ahead = Math.max(5, Math.abs(d.vy) * 1.7);
    const yTop = up ? d.y + ahead : d.y + 0.5, yBot = up ? d.y - 0.5 : d.y - ahead;
    const lo = Math.min(x0, x1) - 0.1, hi = Math.max(x0, x1) + 0.1;
    if (lo < -CFG.HALF_W - 0.01 || hi > CFG.HALF_W + 0.01) return false;
    for (const j of W.jellies) {
      if (j.cross) { const p = S.jellyPos(j, _q); if (Math.abs(p.y - (yTop + yBot) / 2) < 3.5) return false; continue; }
      const c = j.cov; if (c.x1 > lo && c.x0 < hi && c.yBot < yTop && c.yTop > yBot) return false;
    }
    for (const b of W.rocks) if (Math.abs(b.y - (yTop + yBot) / 2) < b.r + 2.5 && b.x + b.r + CFG.DIVER_R > lo && b.x - b.r - CFG.DIVER_R < hi) return false;
    return true;
  }
  function planAttack(type) {
    const d = S.diver, m = S.mon, A = m.aggr, R = CFG.DIVER_R;
    const dur = { anticipate: 0.35, telegraph: 0.8, execute: 0.3, hold: 0, recover: 0.8 };
    if (type === 'lunge') {
      const tx = predictX(lerp(0.15, 0.38, A));
      const off = M.jaw + R + 0.45;
      // at least one side must be reachable without touching anything (judged again when the jaws part)
      if (!corridor(d.x, tx - off) && !corridor(d.x, tx + off)) return null;
      dur.telegraph = lerp(0.85, 0.65, A); dur.execute = 0.3; dur.recover = 0.9;
      return { type, targetX: tx, dur };
    }
    if (type === 'sweep') {
      // from the side the diver favours, reaching past it: cross to the far side
      const side = Math.abs(m.laneX) > 0.6 ? sign(m.laneX) : brng.sign();
      const reachX = clamp(d.x - side * brng.range(1.0, 1.8), -1.9, 1.9);
      const safeMid = reachX - side * (R + 1.3);
      const travel = Math.abs(safeMid - d.x);
      dur.telegraph = lerp(1.0, 0.78, A); dur.execute = 0.45; dur.hold = 0.2; dur.recover = 0.7;
      if (travel > 0.55 * CFG.STEER.maxV * (dur.anticipate + dur.telegraph)) return null;
      const room = side > 0 ? reachX - R + CFG.HALF_W : CFG.HALF_W - (reachX + R);
      if (room < 2.2 || !corridor(d.x, safeMid)) return null;
      return { type, side, reach: reachX, front: side * (CFG.HALF_W + 3), dur };
    }
    if (type === 'suction') {
      const cx = predictX(0.2);
      const off = M.suckHalf + R + 1.3;
      // the pull drags toward the mouth: nothing may lie between, and one way out must be clear
      if (!corridor(Math.min(d.x, cx), Math.max(d.x, cx))) return null;
      if (!corridor(d.x, cx - off) && !corridor(d.x, cx + off)) return null;
      dur.anticipate = 0.3; dur.telegraph = lerp(0.95, 0.75, A); dur.execute = 1.5; dur.recover = 0.6;
      return { type, cx, dur, minMargin: 99 };
    }
    if (type === 'steal') {
      if (S.dive.haul < CFG.STEAL.minHaul) return null;
      const gx = predictX(0.5), off = CFG.STEAL.r + R + 0.55;
      // the ring must close in open water, not at the mouth of the pocket
      const gyEst = d.y + d.vy * (dur.anticipate + lerp(0.95, 0.75, A) + 0.22);
      if (gyEst > S.cp.y - 2.5) return null;
      if (!corridor(d.x, gx - off) && !corridor(d.x, gx + off)) return null;
      dur.anticipate = 0.4; dur.telegraph = lerp(0.95, 0.75, A); dur.execute = 0.22; dur.recover = 0.8;
      return { type, gx, gy: d.y, side: gx > 0 ? 1 : -1, dur, tip: 0 };
    }
    return null;
  }
  function chooseAttack() {
    const m = S.mon, depth = S.depthM(), dv = S.dive;
    const w = { lunge: 3, sweep: depth > M.sweepM ? 2.2 : 0, suction: depth > M.suckM ? 1.8 : 0, steal: dv.haul >= CFG.STEAL.minHaul ? 1.2 + 2 * clamp(dv.haul / 300, 0, 1) : 0 };
    if (Math.abs(S.diver.x) > 2.4) w.sweep *= 1.5;
    if (m.jitter > 1.5) w.suction *= 1.4; // a weaving diver is easier to drag than to predict
    if (m.lastType && w[m.lastType]) w[m.lastType] *= m.lastType === m.prevType && S.runT - m.lastAtkT < 8 ? 0 : 0.25; // vary it; never three of a kind in quick succession
    const order = Object.keys(w).filter(k => w[k] > 0);
    for (let tries = 0; tries < 4 && order.length; tries++) {
      let tot = 0; for (const k of order) tot += w[k];
      let r = brng() * tot, pick = order[0];
      for (const k of order) { r -= w[k]; if (r <= 0) { pick = k; break; } }
      const plan = planAttack(pick);
      if (plan) return plan;
      order.splice(order.indexOf(pick), 1);
    }
    return null;
  }
  function startAttack(plan) {
    const m = S.mon;
    m.attack = Object.assign({ phase: 'anticipate', t: 0, startGap: S.diver.y - m.y, threat: false }, plan);
    if (!plan.guard) { m.prevType = S.runT - m.lastAtkT < 8 ? m.lastType : null; m.lastType = plan.type; m.lastAtkT = S.runT; }
    S.run.attacks++;
    if (S.state === GS.ESCAPING) S.dive.escAttacks = (S.dive.escAttacks || 0) + 1;
    setMode(MS.ATTACKING);
    emit('attack', { kind: plan.type, phase: 'anticipate', guard: !!plan.guard });
  }
  function abortAttack(rest) {
    const m = S.mon;
    if (!m.attack) return;
    emit('attack', { kind: m.attack.type, phase: 'abort' });
    m.attack = null; S.flow.x = 0;
    setMode(rest || MS.RECOVERING, 1.2);
  }
  function endAttack(dodged) {
    const m = S.mon, a = m.attack;
    m.attack = null;
    if (S.state === GS.ESCAPING) { setMode(MS.PURSUING, brng.range(1.3, 2.1)); return a; }
    if (dodged && m.chain > 1) { m.chain--; m.retry = 0; setMode(MS.APPROACHING, 0.7); return a; }
    setMode(MS.RECOVERING, brng.range(2.2, 3.4) * lerp(1, 0.75, m.aggr));
    return a;
  }
  function dodge(kind, margin, threat) {
    const r = S.run, dv = S.dive;
    // only a real dodge counts: the diver was in the strike's path at some point and got out
    if (!threat) { emit('dodge', { kind, margin, close: false, bonus: 0, genuine: false }); return; }
    r.dodges++;
    const close = margin < CFG.NEAR_MARGIN;
    let bonus = 0;
    if (close) { r.nearMisses++; bonus = Math.round(CFG.NEAR_BONUS * (1 + S.zone() * 0.5)); dv.haul += bonus; }
    if (dv.streak > 0) dv.lastCollectT = S.runT; // a dodge keeps the combo alive
    emit('dodge', { kind, margin, close, bonus, genuine: true });
  }
  function stepAttack(dt) {
    const m = S.mon, a = m.attack, d = S.diver, A = m.aggr, R = CFG.DIVER_R;
    a.t += dt;
    const k = a.t / Math.max(1e-3, a.dur[a.phase]);
    const next = ph => { a.phase = ph; a.t = 0; emit('attack', { kind: a.type, phase: ph }); };
    if (a.type === 'lunge') {
      // it aims while it winds up; once the jaws part, the target never moves (readable, dodgeable, foolable)
      if (a.phase === 'anticipate') {
        a.targetX = lerp(a.targetX, predictX(lerp(0.15, 0.38, A)), 1 - Math.exp(-8 * dt)); m.gapT = a.guard ? Math.min(m.gapT, 7) : 9.5; m.txT = a.targetX;
        if (k >= 1) {
          const off = M.jaw + R + 0.45;
          if (!corridor(d.x, a.targetX - off) && !corridor(d.x, a.targetX + off)) { abortAttack(); return; }
          next('telegraph');
        }
      }
      else if (a.phase === 'telegraph') {
        m.gapT = a.guard ? 6 : 8; m.txT = a.targetX; m.fastX = true;
        if (Math.abs(d.x - a.targetX) < M.jaw + R) a.threat = true;
        if (k >= 1) { next('execute'); a.g0 = d.y - m.y; }
      } else if (a.phase === 'execute') {
        m.x = a.targetX; m.lockY = d.y - lerp(a.g0, -1.0, smooth(k));
        if (k >= 1) { next('recover'); const dx = Math.abs(d.x - a.targetX); m.dodgeBias = sign(d.x - a.targetX); dodge('lunge', dx - (M.jaw + R), a.threat); }
      } else {
        m.gapT = 16; m.retreat = 11;
        if (k >= 1) endAttack(true);
      }
    } else if (a.type === 'sweep') {
      const edge = a.side * (CFG.HALF_W + 3);
      m.gapT = 10; m.txT = a.side * 5.5;
      if (a.phase === 'anticipate') { a.front = edge; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { a.front = lerp(edge, a.side * (CFG.HALF_W + 1.0), smooth(k)); if (a.side * (d.x - a.reach) > -R) a.threat = true; if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') { a.front = lerp(a.side * (CFG.HALF_W + 1.0), a.reach, smooth(k)); if (k >= 1) next('hold'); }
      else if (a.phase === 'hold') { a.front = a.reach; if (k >= 1) { next('recover'); m.dodgeBias = -a.side; dodge('sweep', a.side * (a.front - d.x) - R, a.threat); } }
      else { a.front = lerp(a.reach, edge, smooth(k)); m.gapT = 15; if (k >= 1) endAttack(true); }
    } else if (a.type === 'suction') {
      m.txT = a.cx; m.fastX = true;
      if (a.phase === 'anticipate') { m.gapT = 7; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { m.gapT = lerp(7, 5, k); S.flow.pull = 0.4 * k; if (Math.abs(d.x - a.cx) < M.suckHalf + R + 0.4) a.threat = true; if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') {
        m.gapT = 5; m.x = a.cx;
        const dx = a.cx - d.x, ad = Math.abs(dx);
        // the current drags the diver's line toward the mouth: weaker with distance, always beatable
        S.flow.x = sign(dx) * 2.9 / (1 + ad / 2.4) * smooth(Math.min(1, k * 3));
        S.flow.pull = 1;
        if (ad < M.suckHalf + R + 1.2) a.threat = true;
        a.minMargin = Math.min(a.minMargin, ad - (M.suckHalf + R));
        if (k >= 1) { next('recover'); S.flow.x = 0; m.dodgeBias = sign(d.x - a.cx); dodge('suction', a.minMargin, a.threat); }
      } else { S.flow.pull = Math.max(0, 1 - k); m.gapT = 15; m.retreat = 6; if (k >= 1) endAttack(true); }
    } else if (a.type === 'steal') {
      // a tendril reaches for where you will be and closes: dodge aside, or turn back
      const ST = CFG.STEAL;
      m.gapT = 6.5; m.txT = clamp(a.gx + a.side * 3, -6.5, 6.5);
      if (a.phase === 'anticipate') {
        a.gx = lerp(a.gx, predictX(0.5), 1 - Math.exp(-6 * dt));
        a.gy = d.y + d.vy * (a.dur.anticipate - a.t + a.dur.telegraph + a.dur.execute);
        a.tip = smooth(k) * 0.35;
        if (k >= 1) {
          const off = ST.r + R + 0.55;
          if (!corridor(d.x, a.gx - off) && !corridor(d.x, a.gx + off)) { abortAttack(); return; }
          a.gy = d.y + d.vy * (a.dur.telegraph + a.dur.execute); // fixed from here: the ring does not move
          next('telegraph');
        }
      } else if (a.phase === 'telegraph') {
        a.tip = lerp(0.35, 0.7, smooth(k));
        if (Math.hypot(d.x - a.gx, d.y - a.gy) < ST.r + R + 0.3 || Math.abs(d.x - a.gx) < ST.r + R) a.threat = true;
        if (k >= 1) next('execute');
      } else if (a.phase === 'execute') {
        a.tip = lerp(0.7, 1, smooth(k));
        if (k >= 1) {
          const dist = Math.hypot(d.x - a.gx, d.y - a.gy);
          next('recover');
          const dv = S.dive;
          if (dist < ST.r + R && dv.haul > 0) {
            const amount = Math.max(5, Math.round(dv.haul * ST.frac / 5) * 5);
            const took = Math.min(dv.haul, amount);
            dv.haul -= took; m.loot += took;
            S.run.steals++; S.run.stolen += took;
            if (dv.mult > 1) emit('streakEnd');
            dv.streak = 0; dv.mult = 1;
            a.stole = took;
            emit('steal', { amount: took, haul: dv.haul, x: a.gx, y: a.gy });
          } else { m.dodgeBias = sign(d.x - a.gx); dodge('steal', dist - ST.r - R, a.threat); }
        }
      } else {
        a.tip = lerp(1, 0, smooth(k));
        if (a.stole) { m.gapT = 24; m.retreat = 12; m.hideT = Math.max(m.hideT, 2.5); } else m.gapT = 14;
        if (k >= 1) endAttack(!a.stole);
      }
    }
  }

  function stepMonster(dt) {
    const m = S.mon, d = S.diver, st = S.state, dv = S.dive;
    m.t += dt;
    m.aggr = aggression();
    if (!m.hunting && m.aggr > 0.55) { m.hunting = true; emit('hunting', { on: true }); }
    else if (m.hunting && m.aggr < 0.46) { m.hunting = false; emit('hunting', { on: false }); }
    // what it learns: how often the diver changes direction, where it likes to be
    const sv = Math.abs(d.vx) > 1.2 ? sign(d.vx) : 0;
    if (sv && sv !== m.lastVxSign) { if (m.lastVxSign) m.jitter += 1; m.lastVxSign = sv; }
    m.jitter = Math.max(0, m.jitter - m.jitter * 0.35 * dt);
    m.laneX = damp(m.laneX, d.x, 0.25, dt);
    m.dodgeBias *= Math.exp(-0.06 * dt);
    m.opening = Math.max(0, m.opening - dt);
    m.hideT = Math.max(0, m.hideT - dt);

    m.gapT = 18; m.txT = m.x; m.fastX = false; m.lockY = null; m.retreat = 0; m.minGap = M.minGap;
    S.flow.x = 0; if (!m.attack) S.flow.pull = Math.max(0, S.flow.pull - dt * 2);

    if (!S.active()) {
      // in the pocket it cannot reach you: it waits below, in the dark
      if (m.attack) abortAttack(MS.RESTING);
      if (m.state !== MS.RESTING) setMode(MS.RESTING);
      m.gapT = M.restGap; m.txT = clamp(-d.x * 0.4, -4, 4); m.eye = damp(m.eye, 0.12, 1.5, dt);
    } else {
      // no strike may begin, or be telegraphed, this close to the air
      const homeY = S.cp.y - d.y;
      const nearHome = st === GS.ESCAPING && homeY < 3.2;
      if (nearHome && m.attack && (m.attack.phase === 'anticipate' || m.attack.phase === 'telegraph')) abortAttack(MS.PURSUING);
      const canStart = st === GS.DIVING ? (dv.t > 2.2 && (dv.haul >= 25 || dv.rare > 0 || S.depthM() > 140)) : (homeY > 7 && m.pursuit > 0);
      // a prize at the edge of its territory: it waits beside it
      if (st === GS.DIVING && !m.attack && !m.guard && (m.state === MS.STALKING || m.state === MS.HUNTING || m.state === MS.DORMANT)) {
        const bait = W.treasures.find(t => t.bait && !t.taken && !t.guarded && t.y < d.y - 6.5 && t.y > d.y - 22);
        if (bait) { bait.guarded = true; m.guard = bait; S.run.guards++; setMode(MS.GUARDING); emit('guard', { id: bait.id }); }
      }
      switch (m.state) {
        case MS.RESTING:
        case MS.DORMANT:
          m.gapT = 26; m.txT = 0; m.eye = damp(m.eye, 0.05, 2, dt);
          if (st === GS.ESCAPING) setMode(MS.PURSUING, 1);
          else if (dv.t > M.firstEyeS || dv.haul > 40 || dv.rare > 0) setMode(MS.STALKING, brng.range(3, 5));
          break;
        case MS.STALKING:
        case MS.HUNTING: {
          if (st === GS.ESCAPING) { setMode(MS.PURSUING, brng.range(0.8, 1.3)); break; }
          const hunting = m.hunting;
          if (hunting !== (m.state === MS.HUNTING)) setMode(hunting ? MS.HUNTING : MS.STALKING, Math.max(1.5, m.dur - m.t));
          m.wanderT -= dt;
          if (m.wanderT <= 0) {
            m.wanderT = brng.range(2.5, 5);
            m.wanderX = clamp(m.laneX + brng.sign() * brng.range(1.5, 5), -6.5, 6.5);
            if (brng.chance(hunting ? 0.08 : 0.22)) m.hideT = brng.range(1.6, 3); // slips away into the dark
          }
          m.gapT = m.hideT > 0 ? 28 : hunting ? lerp(13.5, 11.5, m.aggr) : lerp(18, 15, m.aggr) + Math.sin(S.t * 0.3) * 1.5;
          m.txT = m.wanderX;
          m.eye = damp(m.eye, m.hideT > 0 ? 0.15 : 0.35 + 0.45 * clamp(dv.haul / 200, 0, 1) + (hunting ? 0.15 : 0), 2, dt);
          if (canStart && m.opening > 0 && m.hideT <= 0) { m.encounters++; m.chain = 1; setMode(MS.APPROACHING, 0.35); break; }
          if (m.t > m.dur && canStart && m.hideT <= 0) {
            m.encounters++;
            m.chain = hunting ? (m.aggr > 0.8 ? brng.int(2, 3) : brng.int(1, 2)) : 1;
            setMode(MS.APPROACHING, brng.range(1.6, 2.6) * lerp(1, 0.7, m.aggr));
          }
          break;
        }
        case MS.GUARDING: {
          const g = m.guard;
          if (!g || g.taken || st !== GS.DIVING || g.y > d.y + 0.5) { m.guard = null; setMode(MS.RECOVERING, 1.5); break; }
          // its mouth just under the prize, toward the wall; the eye on you
          const side = sign(g.x);
          m.txT = clamp(g.x + side * 1.0, -6.5, 6.5);
          m.gapT = d.y - (g.y - 3.2); m.minGap = M.guardGap;
          m.eye = damp(m.eye, 0.9, 3, dt);
          if (d.y - g.y < 6.5) {
            const plan = planAttack('lunge');
            m.guard = null;
            if (plan) { plan.guard = true; m.encounters++; m.chain = 1; startAttack(plan); }
            else { m.retreat = 8; setMode(MS.RECOVERING, 1.8); }
          }
          break;
        }
        case MS.APPROACHING: {
          m.gapT = lerp(10.5, 9, m.aggr);
          m.txT = predictX(0.6);
          m.eye = damp(m.eye, 0.9, 3, dt);
          // it drags the water with it
          S.flow.x = clamp((m.x - d.x) * 0.12, -0.6, 0.6);
          if (m.t > m.dur && Math.abs(d.y - m.y) < 12) {
            if (!canStart && st === GS.ESCAPING) { setMode(MS.PURSUING, 1); break; }
            const plan = chooseAttack();
            if (plan) { if (st === GS.ESCAPING) m.pursuit--; startAttack(plan); }
            else if ((m.retry += dt) > 2) { m.retry = 0; setMode(MS.RECOVERING, 1.5); }
            else m.dur = m.t + 0.4;
          }
          break;
        }
        case MS.ATTACKING:
          m.eye = damp(m.eye, 1, 6, dt);
          if (m.attack) stepAttack(dt); else setMode(MS.RECOVERING, 2);
          break;
        case MS.RECOVERING:
          m.gapT = 18; m.txT = clamp(-m.laneX * 0.5, -5, 5); m.eye = damp(m.eye, 0.35, 1.5, dt);
          if (m.t > m.dur) {
            if (st === GS.ESCAPING) setMode(MS.PURSUING, brng.range(0.6, 1.2));
            else { const base = m.hunting ? [3, 5] : [5, 9]; setMode(m.hunting ? MS.HUNTING : MS.STALKING, brng.range(base[0], base[1]) * lerp(1, 0.75, m.aggr)); }
          }
          break;
        case MS.PURSUING:
          if (st === GS.DIVING) { setMode(MS.STALKING, 3); break; }
          // it follows you up: closer while it still means to strike, then it gives up and sinks back
          m.gapT = m.pursuit > 0 ? lerp(11, 9.5, m.aggr) : 21;
          m.txT = predictX(0.5);
          m.eye = damp(m.eye, m.pursuit > 0 ? 0.85 : 0.3, 2.5, dt);
          if (m.pursuit > 0) S.flow.x = clamp((m.x - d.x) * 0.08, -0.4, 0.4);
          if (m.t > m.dur && canStart && Math.abs(d.y - m.y) < 13) {
            const plan = chooseAttack();
            if (plan) { m.pursuit--; startAttack(plan); }
            else m.dur = m.t + 0.4;
          }
          break;
      }
    }

    // movement: hold a gap below the diver, glide toward its chosen x
    if (m.lockY != null) m.y = m.lockY;
    else {
      const gap = d.y - m.y;
      const rel = clamp((gap - m.gapT) * 1.1, -6 - m.retreat, m.state === MS.APPROACHING || m.state === MS.ATTACKING || m.state === MS.PURSUING || m.state === MS.GUARDING ? 7 : 3.5);
      m.y += (d.vy + rel) * dt;
      // never drift into the diver outside an attack: eased back to its distance, never closer than its jaws allow
      if (!m.attack && d.y - m.y < m.minGap) m.y = Math.min(m.y, d.y - Math.min(m.minGap, (d.y - m.y) + 16 * dt));
      if (!m.attack && S.active() && d.y - m.y < M.guardGap) m.y = d.y - M.guardGap;
    }
    const vmax = m.fastX ? 12 : m.state === MS.APPROACHING || m.state === MS.PURSUING ? 5 : m.state === MS.GUARDING ? 4 : 2.4;
    m.vx = approach(m.vx, clamp((m.txT - m.x) * 1.6, -vmax, vmax), (m.fastX ? 30 : 6) * dt);
    if (!(m.attack && m.attack.type === 'lunge' && m.attack.phase === 'execute')) m.x = clamp(m.x + m.vx * dt, -7, 7);

    // it disturbs the world: jellies shy away from it
    for (const j of W.jellies) {
      const p = S.jellyPos(j, _q), dx = p.x - m.x, dy = p.y - (m.y - 3);
      const near = m.state !== MS.DORMANT && m.state !== MS.RESTING && Math.abs(dy) < 8 && Math.abs(dx) < 6;
      j.push = damp(j.push, near ? clamp(sign(dx) * (6 - Math.abs(dx)) * 0.12, -JELLY.push, JELLY.push) : 0, 1.5, dt);
    }
  }

  // ---- the step -----------------------------------------------------------------
  S.step = function (dt) {
    dt = Math.min(dt, 1 / 20);
    S.t += dt;
    const d = S.diver;
    for (const v of W.vents) if (v.cool > 0) v.cool = Math.max(0, v.cool - dt);
    if (S.state === GS.READY) { d.y = S.cp.y; return; }
    if (S.state === GS.DYING) {
      S.dyingT -= dt;
      const c = S.run.cause, m = S.mon;
      if (c === 'monster') { d.x = damp(d.x, m.x, 6, dt); d.y = damp(d.y, m.y - 1, 6, dt); }
      else if (c === 'oxygen') { d.vy = approach(d.vy, -0.8, 3 * dt); d.y += d.vy * dt; d.vx *= Math.exp(-2 * dt); d.x += d.vx * dt; }
      else { d.vx *= Math.exp(-8 * dt); d.vy *= Math.exp(-6 * dt); d.y += d.vy * dt; }
      if (S.dyingT <= 0) go(GS.OVER);
      return;
    }
    if (S.state === GS.OVER) return;
    S.runT += dt;
    if (S.state === GS.POCKET) { stepDiver(dt); d.y = S.cp.y; d.vy = 0; S.o2 = CFG.O2.max; stepMonster(dt); return; }
    if (S.state === GS.BANKING) { stepBank(dt); stepMonster(dt); return; }
    const dv = S.dive;
    dv.t += dt;
    if (S.state === GS.ESCAPING) dv.escT += dt;
    stepDiver(dt);
    if (S.state === GS.ESCAPING && d.y >= S.cp.y - 0.02) { reachPocket(); stepMonster(dt); return; }
    stepMonster(dt);
    collect();
    breathe(dt);
    if (!S.active()) return;
    // contact: jellyfish shock (the rare deadly kind kills), then the predator
    for (const j of W.jellies) if (Math.abs(j.y0 - d.y) < 2.5 && jellyHit(j, d)) { shock(j); break; }
    // slipping past a jellyfish close: counted (it is a dodge too), never rewarded on its own
    for (const j of W.jellies) {
      if (j.cross || Math.abs(j.y0 - d.y) > 1.5) continue;
      const side = d.y > j.y0 ? 1 : -1;
      if (j.lastSide && j.lastSide !== side && d.invuln <= 0) {
        const p = S.jellyPos(j, _jp), gapX = Math.abs(d.x - p.x) - JELLY.bellR * j.s - CFG.DIVER_R;
        if (gapX < 0.9) emit('jellyPass', { id: j.id, margin: gapX });
      }
      j.lastSide = side;
    }
    if (S.active()) { const h = monsterHits(d); if (h) die('monster', { part: h }); }
    dv.minY = Math.min(dv.minY, d.y);
    if (S.state === GS.DIVING) genFormations(d.y);
    W.gen(d.y - CFG.GEN.look);
    S.run.depthM = d.maxDepth;
  };
  return S;
}
