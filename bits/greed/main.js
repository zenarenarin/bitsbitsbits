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

// ---- 01_config.js ----
// =====================================================================
// Configuration and shared definitions. Every tuning number lives here.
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
  // oxygen: one tank lasts 40 s of diving and escaping together; vents give a fifth back
  O2: { max: 100, tankS: 40, graceS: 3, vent: 20, ventCool: 15, ventR: 0.8, refillS: 0.7, warnS: 3.5, critF: 0.25 },
  // persistent checkpoints: fixed air pockets down the shaft, further apart the deeper they lie.
  // gap(n) = min(max, first + step * n) units, +-jitter; long gaps always carry vents
  POCKET: { first: 26, step: 8, max: 88, jitter: 0.08, clearUp: 3.8, clearDown: 3.4, bankS: 0.9, falseStart: 3, noAttack: 3.4, ventGap: 44, ventEvery: 30 },
  // an expedition survives this many failed dives; the last one ends it
  LIVES: 3,
  GEN: { chunk: 6, look: 46, formLag: 12 },
  // formations: gaps between them in seconds of diving
  FORM: { gap: [1.15, 1.7], first: 2.4 },
  // depth bands; mult is the transparent depth bonus on treasure found there
  ZONES: [
    { name: 'SHALLOW', m: 0, mult: 1 }, { name: 'TWILIGHT', m: 150, mult: 1.25 }, { name: 'MIDNIGHT', m: 450, mult: 1.5 },
    { name: 'ABYSS', m: 900, mult: 2 }, { name: 'HADAL', m: 1500, mult: 2.5 }
  ],
  // collection streak: consecutive pieces within the window; multiplier tiers up to the cap
  STREAK: { window: 3.2, tiers: [[15, 3], [10, 2.5], [5, 2], [3, 1.5]] },
  // skill: fixed, explained bonuses (scaled by the depth multiplier where noted)
  SKILL: { precision: 10, precisionR: 0.55, dodge: 25, near: 15, nearMargin: 0.5, chain: 0.5, opening: 10, openingS: 2.5 },
  // escape bonus, as shares of the haul brought home
  ESCAPE: { clean: 0.1, cleanMinS: 1.5, pursuit: 0.15, held: 0.1, heldMax: 0.3 },
  // the rare trove: offered after 3-5 qualifying cycles (seeded), never on top of the diver
  RARE: { min: 3, max: 5 },
  // hidden caches glow only once the diver comes close
  CACHE: { reveal: 3.6 },
  // an ordinary jellyfish shocks: a short loss of control and a lot of air
  SHOCK: { stun: 0.5, o2: 22, invuln: 1.2, knock: 3.6, opening: 1.8 },
  LETHAL: { m: 600, p: 0.07 },
  STEAL: { frac: 0.3, minHaul: 50, r: 1.0 },
  // predator geometry in world units around its mouth (the group is drawn at 0.72 scale)
  M: {
    jaw: 2.35, jawLo: 3.3, jawHi: 0.4, dome: [5.4, 4.9], domeDy: 7.16, suckHalf: 1.15,
    firstEyeS: 2.5, sweepM: 150, suckM: 450, minGap: 7.5, guardGap: 3.4, restGap: 22,
    // deeper: shorter (still readable) telegraphs and shorter recoveries
    teleMin: 0.8, recMin: 0.7, deepM: 1500
  }
};
const TREASURE = {
  pearl: { score: [10, 20], interest: 3, r: 0.42 },
  relic: { score: [50, 100], interest: 10, r: 0.55 },
  abyssal: { score: [150, 300], interest: 26, r: 0.62 }
};
// game states. DOWN: a dive was lost but the expedition goes on; OVER: the expedition has ended
const GS = { READY: 'READY', POCKET: 'POCKET', DIVING: 'DIVING', ESCAPING: 'ESCAPING', BANKING: 'BANKING', DYING: 'DYING', DOWN: 'DOWN', OVER: 'GAME_OVER' };
const GS_NEXT = {
  READY: ['DIVING'], POCKET: ['DIVING'], DIVING: ['ESCAPING', 'DYING'],
  ESCAPING: ['BANKING', 'POCKET', 'DYING'], BANKING: ['POCKET'], DYING: ['DOWN', 'GAME_OVER'], DOWN: ['POCKET'], GAME_OVER: []
};
// the predator's behavioural states
const MS = {
  RESTING: 'RESTING', DORMANT: 'DORMANT', STALKING: 'STALKING', HUNTING: 'HUNTING', GUARDING: 'GUARDING',
  APPROACHING: 'APPROACHING', ATTACKING: 'ATTACKING', RECOVERING: 'RECOVERING', PURSUING: 'PURSUING'
};
const FORMS = ['SAFE', 'SPLIT', 'DANGER', 'CHAIN', 'DEEP', 'BAIT', 'CACHE', 'VENT', 'TROVE'];

const metresAt = y => Math.max(0, (CFG.START_Y - y) * CFG.M_PER_U);
const fallSpeed = m => lerp(CFG.DIVE.v0, CFG.DIVE.vMax, smooth(m / CFG.DIVE.rampM));
const zoneAt = m => { let z = 0; for (let i = 0; i < CFG.ZONES.length; i++) if (m >= CFG.ZONES[i].m) z = i; return z; };
const depthMult = m => CFG.ZONES[zoneAt(m)].mult;
const streakMult = n => { for (const [k, v] of CFG.STREAK.tiers) if (n >= k) return v; return 1; };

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
// a jellyfish's position at time t (shared by the sim, the renderer and the bots)
function jellyPosAt(j, t, out) {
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
}
// distance from a point to a jellyfish's live hitbox (negative = inside)
function jellyDist(j, p, x, y) {
  const s = j.s;
  const bell = Math.hypot(x - p.x, y - (p.y + JELLY.bellDy * s)) - JELLY.bellR * s;
  const cy = clamp(y, p.y + JELLY.tentBot * s, p.y + JELLY.tentTop * s);
  const tent = Math.hypot(x - p.x, y - cy) - JELLY.tentR * s;
  return Math.min(bell, tent);
}

// ---- 02_world.js ----
// =====================================================================
// WorldGenerator: the endless shaft. One seed fixes everything in it:
// the safe pockets (persistent checkpoints), rock, jellyfish, treasure
// formations and air vents. Generation runs chunk by chunk, always in the
// same order, so a seed always builds the same world however it is played,
// and an expedition can be rebuilt from its seed plus what was collected.
// =====================================================================
function createWorld(seed, collected) {
  const rng = makeRng(seed);                          // rock and jellyfish
  const frng = makeRng((seed ^ 0x51ED270B) >>> 0);    // treasure formations and vents
  const prng = makeRng((seed ^ 0x2545F491) >>> 0);    // pocket spacing
  const W = { seed, rocks: [], treasures: [], jellies: [], vents: [], pockets: [], nid: 1, collected: collected || new Set(), troveN: 0 };
  const G = { front: -2, nextRock: -12 - rng.range(0, 4), lastSide: rng.sign(), nextJelly: -20 - rng.range(0, 6), pocketY: CFG.START_Y };
  W.G = G;
  const id = () => W.nid++;
  W.id = id;

  // ---- safe pockets: the persistent checkpoints --------------------------------------
  W.pockets.push({ n: 0, y: CFG.START_Y, surface: true, gap: 0 });
  function genPockets(toY) {
    const P = CFG.POCKET;
    while (G.pocketY > toY) {
      const n = W.pockets.length;
      const gap = Math.min(P.max, P.first + P.step * (n - 1)) * (1 + prng.range(-P.jitter, P.jitter));
      G.pocketY -= gap;
      W.pockets.push({ n, y: G.pocketY, surface: false, gap });
    }
  }
  W.pocket = n => W.pockets[n];
  // the pocket above a point, and the next one below it
  W.pocketAbove = y => { let p = W.pockets[0]; for (const q of W.pockets) { if (q.y >= y) p = q; else break; } return p; };
  W.pocketBelow = y => { for (const q of W.pockets) if (q.y < y) return q; return null; };
  const inBand = (y, m) => W.pockets.some(p => !p.surface && y < p.y + CFG.POCKET.clearUp + (m || 0) && y > p.y - CFG.POCKET.clearDown - (m || 0));
  W.inPocketBand = inBand;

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
  // formations only ever see other formations (taken or not), so what was collected never changes the layout
  W.treasureClear = (x, y, m, all) => W.treasures.every(t => (t.trove && !all) || Math.hypot(t.x - x, t.y - y) > m);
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
  // a safe pocket is a clear chamber: nothing solid or stinging around it
  function clearPockets(yTop, yBot) {
    const P = CFG.POCKET;
    for (const p of W.pockets) {
      if (p.surface || p.y > yTop + 10 || p.y < yBot - 10) continue;
      const y = p.y;
      W.rocks = W.rocks.filter(b => { const hit = b.y - b.r < y + P.clearUp && b.y + b.r > y - (P.clearDown - 0.6); if (hit) b.dead = true; return !hit; });
      W.jellies = W.jellies.filter(j => { const c = j.cov; const hit = (c.yBot < y + P.clearUp && c.yTop > y - P.clearDown) || (j.cross && Math.abs(j.y0 - y) < 4); if (hit) j.dead = true; return !hit; });
    }
  }

  // ---- TreasureManager: deliberate formations, each a choice ------------------------
  const F = { nextY: CFG.START_Y - fallSpeed(0) * CFG.FORM.first, last: null, lastFirst: null, first: true, gapN: -1, baitDone: false, lastVentY: CFG.START_Y, chainN: 0 };
  W.F = F;
  function value(type) {
    const [lo, hi] = TREASURE[type].score;
    return Math.max(5, Math.round(lerp(lo, hi, frng()) / 5) * 5);
  }
  function inLayout(x, y) { return Math.abs(x) <= CFG.HALF_W - 0.35 && y < CFG.START_Y - 2 && !inBand(y, 0.4); }
  function addTreasure(type, x, y, extra) {
    const r = TREASURE[type].r;
    if (!inLayout(x, y)) return null;
    if (!W.rockClear(x, y, r + 0.25) || !W.jellyClear(x, y, r + 0.12) || !W.ventClear(x, y, r + 0.4) || !W.treasureClear(x, y, 0.78)) return null;
    const t = Object.assign({ id: id(), type, x, y, value: value(type), taken: false, ph: frng.range(0, TAU), zm: depthMult(metresAt(y)) }, extra || {});
    W.treasures.push(t);
    return t;
  }
  function addVent(x, y) {
    if (!inLayout(x, y) || !W.rockClear(x, y, CFG.O2.ventR + 0.4) || !W.jellyClear(x, y, CFG.O2.ventR + 0.3) || !W.treasureClear(x, y, CFG.O2.ventR + 0.5)) return null;
    const v = { id: id(), x, y, r: CFG.O2.ventR, cool: 0, uses: 0, passed: false };
    W.vents.push(v);
    return v;
  }
  // a shape is all-or-nothing: if it does not fit, nothing of it stays
  function undo(items) { for (const t of items) { const L = t.r === CFG.O2.ventR && t.cool != null ? W.vents : W.treasures; const i = L.indexOf(t); if (i >= 0) L.splice(i, 1); t.dead = true; } return null; }
  function tryShape(build, xs) {
    for (const x of xs) {
      const placed = build(x);
      if (placed) return placed;
    }
    return null;
  }
  const B = {
    // a tight cluster in open water: an easy, quick reward
    SAFE(y) {
      const cx0 = frng.range(-3, 3);
      const n = frng.int(3, 5), rad = frng.range(0.75, 0.95), a0 = frng.range(0, TAU);
      return tryShape(cx => {
        const pts = [];
        for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; pts.push([cx + Math.cos(a) * rad, y - rad + Math.sin(a) * rad]); }
        if (!pts.every(([x, yy]) => inLayout(x, yy) && W.rockClear(x, yy, 0.7) && W.jellyClear(x, yy, 0.55))) return null;
        const out = pts.map(([x, yy]) => addTreasure('pearl', x, yy)).filter(Boolean);
        return out.length >= 2 ? out : undo(out);
      }, [cx0, -cx0 * 0.5, cx0 + 1.5, cx0 - 1.5, 0]);
    },
    // two sides, only one can be taken: pearls one way, a relic the other
    SPLIT(y) {
      const s = frng.sign(), out = [];
      for (let i = 0; i < 3; i++) { const t = addTreasure('pearl', s * (2.7 + (i - 1) * 0.35), y - i * 0.75); if (t) out.push(t); }
      const r = addTreasure('relic', -s * 2.9, y - 0.9) || addTreasure('relic', -s * 2.3, y - 1.3);
      if (r) out.push(r);
      return out.length >= 2 && r ? out : undo(out);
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
    // a line of pearls leading down to a relic: take it all for the chain bonus
    CHAIN(y) {
      const n = frng.int(5, 7), x0 = frng.range(-3, 3), x1 = clamp(-x0 + frng.range(-1, 1), -3.4, 3.4), out = [];
      const gid = ++F.chainN;
      for (let i = 0; i < n; i++) { const t = addTreasure('pearl', lerp(x0, x1, i / (n - 1)) + Math.sin(i * 1.3) * 0.25, y - i * 1.05, { chain: gid }); if (t) out.push(t); }
      const last = out.length ? out[out.length - 1] : null;
      if (last) { const t = addTreasure('relic', clamp(last.x + frng.range(-0.6, 0.6), -3.6, 3.6), last.y - 1.4, { chain: gid }); if (t) out.push(t); }
      if (out.length < 4) return undo(out);
      for (const t of out) t.chainN = out.length;
      return out;
    },
    // the deep reward: an abyssal piece low in the gap, far from the air above
    DEEP(y) {
      return tryShape(x => {
        const t = addTreasure('abyssal', x, y - 1.2); if (!t) return null;
        const out = [t];
        for (const dx of [-0.9, 0.9]) { const p = addTreasure('pearl', x + dx, y); if (p) out.push(p); }
        return out;
      }, [frng.range(-3, 3), frng.range(-3, 3), 0, 2, -2]);
    },
    // bait: a prize at the edge of the creature's territory; it guards it
    BAIT(y, dep) {
      const s = frng.sign(), type = dep > 30 && frng.chance(0.6) ? 'abyssal' : 'relic';
      const t = addTreasure(type, s * 2.6, y - 0.6, { bait: true }) || addTreasure(type, s * 2.2, y - 1.4, { bait: true });
      if (!t) return null;
      F.baitDone = true;
      return [t];
    },
    // a hidden cache tucked under a ledge against the wall: dark until you come close
    CACHE(y) {
      const ledges = W.rocks.filter(b => b.ledge && b.y < y + 2 && b.y > y - 5 && Math.abs(b.x) > CFG.WALL - 0.2);
      for (const b of ledges) {
        const side = b.ledge, cy = b.y - b.r - 1.5, cx = side * (CFG.HALF_W - 0.55);
        const out = [];
        const r = addTreasure('relic', cx, cy, { hidden: true, revealed: false }); if (!r) continue;
        out.push(r);
        for (const [dx, dy] of [[-side * 0.85, 0.35], [-side * 0.6, -0.75]]) { const p = addTreasure('pearl', cx + dx, cy + dy, { hidden: true, revealed: false }); if (p) out.push(p); }
        return out;
      }
      return null;
    },
    // air: a vent of trapped bubbles, with a little bait around it
    VENT(y) {
      const xs = [frng.range(-3, 3), frng.range(-3, 3), 0, 2.5, -2.5, 1.2, -1.2, 3.4, -3.4];
      for (const dy of [0.6, 1.8, 3.0]) {
        const got = tryShape(x => {
          const v = addVent(x, y - dy); if (!v) return null;
          const out = [];
          for (const dx of [-1.1, 1.1]) { const p = addTreasure('pearl', x + dx, y - dy + 0.3); if (p) out.push(p); }
          F.lastVentY = v.y;
          return out.concat([v]);
        }, xs);
        if (got) return got;
      }
      return null;
    }
  };
  W.forms = [];
  function spawnFormation() {
    const y = F.nextY, v = fallSpeed(metresAt(y));
    const pA = W.pocketAbove(y), pB = W.pocketBelow(y);
    // the chamber of the next pocket is kept clear: carry on below it
    if (pB && y < pB.y + CFG.POCKET.clearUp + 1.2) { F.nextY = pB.y - CFG.POCKET.clearDown - v * CFG.FORM.first * 0.5; F.first = true; return; }
    if (pA.n !== F.gapN) { F.gapN = pA.n; F.baitDone = false; F.lastVentY = pA.y; }
    const dep = pA.y - y, gap = pB ? pA.y - pB.y : 60, frac = dep / gap;
    const w = {};
    if (F.first) {
      // the first find after a pocket; never the same opening twice running
      for (const k of ['SAFE', 'CHAIN', 'SPLIT']) if (k !== F.lastFirst && k !== F.last) w[k] = k === 'SAFE' ? 2 : 1;
    } else {
      w.SAFE = 1.6; w.SPLIT = 1.8; w.CHAIN = 1.8; w.DANGER = 2.2;
      if (frac >= 0.45 && dep >= 16) w.DEEP = 1.4 + Math.min(1.5, dep / 60);
      if (dep >= 9 && !F.baitDone && pA.n + (pB ? 1 : 0) > 1) w.BAIT = 1.8;
      if (W.rocks.some(b => b.ledge && b.y < y + 2 && b.y > y - 5 && Math.abs(b.x) > CFG.WALL - 0.2)) w.CACHE = 0.9;
      // long gaps always carry air
      if (gap >= CFG.POCKET.ventGap && F.lastVentY - y >= Math.min(CFG.POCKET.ventEvery, gap * 0.42) && (pB ? y - pB.y > 6 : true)) w.VENT = 40;
      if (F.last && w[F.last] && Object.keys(w).length > 1) delete w[F.last];
    }
    let bottom = null, type = null;
    const keys = Object.keys(w);
    while (keys.length && bottom == null) {
      let tot = 0; for (const k of keys) tot += w[k];
      let r = frng() * tot, pick = keys[0];
      for (const k of keys) { r -= w[k]; if (r <= 0) { pick = k; break; } }
      const items = B[pick](y, dep);
      if (items && items.length) { type = pick; bottom = Math.min.apply(null, items.map(t => t.y)); for (const t of items) if (t.type) t.form = pick; }
      else keys.splice(keys.indexOf(pick), 1);
    }
    if (type) {
      if (F.first) F.lastFirst = type;
      F.first = false; F.last = type;
      W.forms.push({ type, y });
      F.nextY = bottom - v * frng.range(CFG.FORM.gap[0], CFG.FORM.gap[1]);
    } else F.nextY -= 2.5; // nothing fits here: look a little further down
  }
  function applyCollected(from) {
    for (let i = from; i < W.treasures.length; i++) { const t = W.treasures[i]; if (W.collected.has(t.id)) { t.taken = true; t.gone = true; } }
  }

  W.gen = function (toY) {
    genPockets(toY - 140);
    while (G.front > toY) {
      const y0 = G.front, y1 = y0 - CFG.GEN.chunk;
      genRocks(y0, y1); genJellies(y0, y1);
      clearPockets(y0, y1);
      G.front = y1;
      const n0 = W.treasures.length;
      let guard = 0;
      while (F.nextY > G.front + CFG.GEN.formLag && guard++ < 40) spawnFormation();
      applyCollected(n0);
    }
  };

  // ---- the rare trove: placed by the reward schedule in water nobody has seen yet ----
  W.addTrove = function (yHint, rec) {
    // rec given: rebuild a saved trove exactly
    const tid = () => 10000000 + (W.troveN * 10) + (W._ti++);
    if (rec) {
      W._ti = 0;
      const out = rec.items.map(it => { const t = { id: it.id, type: it.type, x: it.x, y: it.y, value: it.value, taken: W.collected.has(it.id), gone: W.collected.has(it.id), ph: it.ph || 0, zm: depthMult(metresAt(it.y)), trove: true, bait: true, form: 'TROVE' }; W.treasures.push(t); return t; });
      W.troveN = Math.max(W.troveN, rec.k + 1);
      return out;
    }
    const k = W.troveN, tr = makeRng((seed ^ (0x7F4A7C15 + k * 0x9E3779B1)) >>> 0);
    for (let tries = 0, y = yHint; tries < 30; tries++, y -= 2.5) {
      W.gen(y - 26);
      if (inBand(y, 2)) continue;
      const cx = tr.range(-2.6, 2.6), pts = [['abyssal', cx, y - 0.8], ['relic', cx - 1.1, y], ['relic', cx + 1.1, y], ['abyssal', cx + tr.range(-0.4, 0.4), y - 2.1]];
      const ok = pts.every(([ty, x, yy]) => inLayout(x, yy) && W.rockClear(x, yy, TREASURE[ty].r + 0.35) && W.jellyClear(x, yy, TREASURE[ty].r + 0.3) && W.ventClear(x, yy, TREASURE[ty].r + 0.5) && W.treasureClear(x, yy, 0.9, true));
      if (!ok) continue;
      W._ti = 0;
      const items = pts.map(([ty, x, yy]) => { const [lo, hi] = TREASURE[ty].score; return { id: tid(), type: ty, x, y: yy, value: Math.max(5, Math.round(lerp(lo, hi, tr()) / 5) * 5), ph: tr.range(0, TAU) }; });
      const recOut = { k, items };
      W.addTrove(0, recOut);
      W.troveN = k + 1;
      return recOut;
    }
    return null;
  };

  // everything above this line is behind the expedition for good
  W.cull = function (aboveY) {
    for (const k of ['rocks', 'treasures', 'jellies', 'vents']) {
      const keep = [];
      for (const e of W[k]) { if (e.y0 != null ? e.y0 - 2 > aboveY : e.y > aboveY) e.dead = true; else keep.push(e); }
      W[k] = keep;
    }
  };
  W.isCollected = idv => W.collected.has(idv);
  return W;
}

// ---- 03_expedition.js ----
// =====================================================================
// Expedition data. The sim owns exactly one expedition object: it is the
// single source of truth for persistent progress (banked score, checkpoint,
// what was collected, lives) and the game only serialises it. Everything
// that belongs to one dive lives in the dive object (see createDive).
// =====================================================================
const EXP_V = 1;
function rareDue(seed, k) { const r = makeRng((seed ^ (0x3C6EF372 + k * 0x85EBCA6B)) >>> 0); return r.int(CFG.RARE.min, CFG.RARE.max); }
function newExpedition(seed, mode) {
  return {
    v: EXP_V, seed: seed >>> 0, mode: mode || 'free', day: '',
    banked: 0,            // banked score: only a successful escape adds to it
    cp: 0,                // deepest activated checkpoint (pocket index)
    cpM: 0,               // its depth in metres
    maxM: 0,              // deepest point reached on this expedition
    lives: CFG.LIVES,
    collected: [],        // ids of every piece taken on this expedition (never respawns)
    troves: [],           // rare troves placed so far, rebuilt exactly on restore
    cycles: 0, qualifying: 0, rareSince: 0, rareDue: rareDue(seed >>> 0, 0),
    dives: 0, deaths: 0, escapes: 0, cleanStreak: 0, bestClean: 0,
    treasures: 0, rare: 0, dodges: 0, bestHaul: 0, over: false
  };
}
// a saved expedition is only trusted when every field is sane
function restoreExpedition(o) {
  if (!o || typeof o !== 'object' || o.v !== EXP_V || !(o.seed >= 0)) return null;
  const e = newExpedition(o.seed, o.mode === 'daily' ? 'daily' : 'free');
  const num = k => { if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) e[k] = o[k]; };
  for (const k of ['banked', 'cp', 'cpM', 'maxM', 'lives', 'cycles', 'qualifying', 'rareSince', 'rareDue', 'dives', 'deaths', 'escapes', 'cleanStreak', 'bestClean', 'treasures', 'rare', 'dodges', 'bestHaul']) num(k);
  e.cp = Math.floor(e.cp); e.lives = Math.min(CFG.LIVES, Math.floor(e.lives));
  e.day = typeof o.day === 'string' ? o.day : '';
  e.over = !!o.over;
  if (Array.isArray(o.collected)) e.collected = o.collected.filter(v => typeof v === 'number' && isFinite(v));
  if (Array.isArray(o.troves)) e.troves = o.troves.filter(t => t && typeof t.k === 'number' && Array.isArray(t.items) && t.items.every(i => i && TREASURE[i.type] && isFinite(i.x) && isFinite(i.y) && isFinite(i.value) && isFinite(i.id)));
  if (e.lives <= 0) e.over = true;
  return e;
}

// ---------------------------------------------------------------------
// ScoreManager: the haul is a ledger of explained parts, never a lump.
// banked = treasure + depth bonus + combo bonus + skill bonus + escape bonus
// ---------------------------------------------------------------------
function createLedger() {
  const L = { treasure: 0, depth: 0, combo: 0, skill: 0, notes: { precision: 0, dodge: 0, near: 0, chain: 0, opening: 0 } };
  L.total = () => L.treasure + L.depth + L.combo + L.skill;
  // a theft takes the same share of every part, so the breakdown stays honest
  L.scale = k => {
    const before = L.total();
    for (const p of ['treasure', 'depth', 'combo', 'skill']) L[p] = Math.round(L[p] * k);
    for (const n in L.notes) L.notes[n] = Math.round(L.notes[n] * k);
    return before - L.total();
  };
  return L;
}

// TEMPORARY dive data: reset for every dive, never persisted
function createDive(n, cp) {
  return {
    n, started: false, t: 0, escT: 0, startY: cp.y, minY: cp.y, cpN: cp.n,
    ledger: createLedger(), haul: 0,
    streak: 0, mult: 1, lastCollectT: -99, rare: 0, lastVal: 0, lastValT: -99, warned: false,
    held: 0,            // pockets passed on this dive while carrying a haul
    shocked: false, escShocked: false, escStolen: false, escAttacks: 0, escDodges: 0,
    openingT: 0, chains: {}, collected: 0
  };
}

// ---- 04_monster.js ----
// =====================================================================
// MonsterAI + MonsterAttackController: the predator. Hidden interest
// (never shown, never scores), learnable behaviour, and four attacks that
// each run anticipation -> telegraph -> execution -> recovery and can each
// be dodged by steering. It reads the diver's line, never future input.
// =====================================================================
function createMonster(S, emit) {
  const M = CFG.M;
  const W = () => S.world;
  const brng = { range: (a, b) => S.brng.range(a, b), int: (a, b) => S.brng.int(a, b), sign: () => S.brng.sign(), chance: p => S.brng.chance(p) };
  const rnd = () => S.brng();
  // deeper water: shorter (still readable) telegraphs, shorter recoveries
  const deepK = () => clamp(S.depthM() / M.deepM, 0, 1);
  const teleK = () => lerp(1, M.teleMin, deepK());
  const recK = () => lerp(1, M.recMin, deepK());
  // hidden interest: what you carry, what you just took, how deep, how long since the air, how often you met
  function aggression() {
    const m = S.mon, dv = S.dive, zm = depthMult(S.depthM());
    const depth = 0.25 * clamp(S.depthM() / 1200, 0, 1);
    const greed = 0.25 * clamp(dv.haul / (350 * zm), 0, 1) + 0.1 * clamp(dv.lastVal / 200, 0, 1) * Math.exp(-(S.runT - dv.lastValT) / 8) + 0.08 * clamp(dv.rare / 3, 0, 1);
    // time in dangerous territory: since the last bank, carried past pockets or not
    const time = 0.25 * clamp(dv.t / 40, 0, 1) + 0.09 * Math.min(3, dv.held);
    const enc = 0.06 * clamp(m.encounters / 8, 0, 1);
    return clamp(depth + greed + time + enc, 0, 1);
  }
  // carried too long or past too many pockets: it stops giving you room
  const frenzy = () => S.state === GS.DIVING && (S.dive.held >= 2 || S.dive.t > 50);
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
    for (const j of W().jellies) {
      if (j.cross) { const p = S.jellyPos(j, _q); if (Math.abs(p.y - (yTop + yBot) / 2) < 3.5) return false; continue; }
      const c = j.cov; if (c.x1 > lo && c.x0 < hi && c.yBot < yTop && c.yTop > yBot) return false;
    }
    for (const b of W().rocks) if (Math.abs(b.y - (yTop + yBot) / 2) < b.r + 2.5 && b.x + b.r + CFG.DIVER_R > lo && b.x - b.r - CFG.DIVER_R < hi) return false;
    return true;
  }
  function planAttack(type) {
    const p = planRaw(type);
    if (p) { p.dur.telegraph *= teleK(); p.dur.recover *= recK(); }
    return p;
  }
  function planRaw(type) {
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
      if (gyEst > S.cp.y - 2.5 || S.nearPocket(gyEst, 2.5)) return null;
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
      let r = rnd() * tot, pick = order[0];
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
    setMode(MS.RECOVERING, brng.range(2.2, 3.4) * lerp(1, 0.75, m.aggr) * recK());
    if (dodged) S.openWindow();
    return a;
  }
  function dodge(kind, margin, threat) { S.onDodge(kind, margin, threat); }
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
          if (dist < ST.r + R && S.dive.haul > 0) {
            const took = S.onSteal(a);
            m.loot += took; a.stole = took;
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
      const nearHome = (st === GS.ESCAPING && homeY < 3.2) || S.nearPocket(d.y, CFG.POCKET.noAttack);
      if (nearHome && m.attack && (m.attack.phase === 'anticipate' || m.attack.phase === 'telegraph')) abortAttack(MS.PURSUING);
      const canStart = !nearHome && (st === GS.DIVING ? (dv.t > 2.2 && (dv.haul >= 25 || dv.rare > 0 || S.depthM() > 140)) : (homeY > 7 && m.pursuit > 0));
      // a prize at the edge of its territory: it waits beside it
      if (st === GS.DIVING && !m.attack && !m.guard && (m.state === MS.STALKING || m.state === MS.HUNTING || m.state === MS.DORMANT)) {
        const bait = W().treasures.find(t => t.bait && !t.taken && !t.guarded && t.y < d.y - 6.5 && t.y > d.y - 22);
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
            m.chain = frenzy() ? brng.int(2, 3) : hunting ? (m.aggr > 0.8 || S.depthM() >= CFG.ZONES[4].m ? brng.int(2, 3) : brng.int(1, 2)) : 1;
            setMode(MS.APPROACHING, brng.range(1.6, 2.6) * lerp(1, 0.7, m.aggr) * (frenzy() ? 0.7 : 1));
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
            else { const base = m.hunting ? [3, 5] : [5, 9]; setMode(m.hunting ? MS.HUNTING : MS.STALKING, brng.range(base[0], base[1]) * lerp(1, 0.55, m.aggr) * (frenzy() ? 0.6 : 1)); }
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
    for (const j of W().jellies) {
      const p = S.jellyPos(j, _q), dx = p.x - m.x, dy = p.y - (m.y - 3);
      const near = m.state !== MS.DORMANT && m.state !== MS.RESTING && Math.abs(dy) < 8 && Math.abs(dx) < 6;
      j.push = damp(j.push, near ? clamp(sign(dx) * (6 - Math.abs(dx)) * 0.12, -JELLY.push, JELLY.push) : 0, 1.5, dt);
    }
  }

  return {
    step: stepMonster, setMode, abort: abortAttack,
    reset() {
      S.mon = {
        x: 0, y: S.diver.y - 30, vx: 0, state: MS.RESTING, t: 0, dur: 0, aggr: 0, hunting: false,
        eye: 0, attack: null, lastType: null, chain: 0, wanderX: 0, wanderT: 0, hideT: 0,
        jitter: 0, lastVxSign: 0, laneX: 0, dodgeBias: 0, encounters: 0, retry: 0, opening: 0,
        pursuit: 0, guard: null, loot: 0, minGap: M.minGap, lastAtkT: -99, prevType: null, gapT: 18, txT: 0, retreat: 0, lockY: null, fastX: false
      };
      S.flow = { x: 0, pull: 0 };
    },
    // a new dive: nothing carries over but what it has learned about the diver
    beginDive(first) {
      const m = S.mon;
      m.attack = null; m.pursuit = 0; m.guard = null; m.chain = 0; m.retry = 0; m.opening = 0; m.hideT = 0; m.hunting = false; m.loot = 0;
      for (const t of W().treasures) t.guarded = false;
      S.flow.x = 0; S.flow.pull = 0;
      setMode(first ? MS.DORMANT : MS.STALKING, brng.range(4, 7));
    },
    beginEscape(haul) {
      const m = S.mon, A = m.aggr;
      m.pursuit = haul >= 30 ? 1 + (A > 0.45 ? 1 : 0) + (A > 0.72 ? 1 : 0) : (S.depthM() > 250 && haul > 0 ? 1 : 0);
      if (!m.attack) setMode(MS.PURSUING, brng.range(0.8, 1.3));
      return m.pursuit;
    },
    rest() { const m = S.mon; if (m.attack) { emit('attack', { kind: m.attack.type, phase: 'abort' }); m.attack = null; S.flow.x = 0; } setMode(MS.RESTING); },
    hits(d) {
      const m = S.mon, R = CFG.DIVER_R;
      const dx = d.x - m.x, dy = d.y - m.y;
      if (Math.abs(dx) < M.jaw + R && dy > -M.jawLo && dy < M.jawHi) return 'jaws';
      const ex = dx / (M.dome[0] + R), ey = (dy + M.domeDy) / (M.dome[1] + R);
      if (ex * ex + ey * ey < 1) return 'body';
      const a = m.attack;
      if (a && a.type === 'suction' && a.phase === 'execute' && Math.abs(dx) < M.suckHalf + R && dy > 0 && dy < 7) return 'suction';
      if (a && a.type === 'sweep' && (a.phase === 'execute' || a.phase === 'hold') && a.side * (d.x - a.front) > -R) return 'sweep';
      return null;
    }
  };
}

// ---- 05_sim.js ----
// =====================================================================
// The simulation: GameStateManager, dive controller, checkpoints, oxygen,
// collisions and scoring. Hold to dive, release to escape to the deepest
// activated pocket and bank the haul. Pockets passed on the way down become
// the new checkpoint (air refilled, haul still at risk). A lost dive costs
// only the unbanked haul and one life; checkpoint and banked score stay.
// No rendering, no DOM: it runs headless for dev/bots.js and the checks.
// =====================================================================
function createSim() {
  const S = { state: GS.READY, events: [] };
  let W, E;
  const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
  S.drain = () => { const e = S.events; S.events = []; return e; };
  const O2RATE = CFG.O2.max / CFG.O2.tankS;
  S.O2RATE = O2RATE;
  const mon = createMonster(S, emit);
  S.monster = mon;

  // ---- ExpeditionManager: start fresh, or rebuild a saved expedition exactly ----------
  S.reset = function (seed, mode, saved) {
    E = S.exp = saved && !saved.over ? saved : newExpedition(seed, mode);
    S.seed = E.seed; S.mode = E.mode;
    W = S.world = createWorld(E.seed, new Set(E.collected));
    S.brng = makeRng((E.seed ^ 0x9E3779B9) >>> 0);
    S.t = 0; S.runT = 0; S.events = []; S.dyingT = 0; S.bank = null; S.refill = null;
    // the world is regenerated chunk by chunk down to the checkpoint, dropping what lies behind
    let y = -10;
    for (;;) {
      W.gen(y);
      const p = W.pockets[E.cp];
      if (p && y <= p.y - CFG.GEN.look) break;
      y -= 30; W.cull(y + 90);
    }
    for (const rec of E.troves) { W.gen(Math.min.apply(null, rec.items.map(i => i.y)) - 26); W.addTrove(0, rec); }
    S.cp = W.pockets[E.cp];
    W.cull(S.cp.y + 16);
    S.diver = { x: 0, y: S.cp.y, vx: 0, vy: 0, tx: 0, nudge: 0, facing: 1, maxDepth: E.maxM, stun: 0, invuln: 0 };
    S.o2 = CFG.O2.max; S.grace = -1; S.breathT = 0;
    S.run = {
      lost: 0, dives: 0, banks: 0, falseStarts: 0, checkpoints: 0, deaths: 0, cause: null, depthM: E.maxM,
      count: { pearl: 0, relic: 0, abyssal: 0 }, collected: 0, vents: 0, ventsMissed: 0, troves: 0, caches: 0,
      attacks: 0, dodges: 0, nearMisses: 0, steals: 0, stolen: 0, shocks: 0, guards: 0,
      graceUsed: 0, graceSaves: 0, cycleS: [], diveS: [], escapeS: [], escAttacks: [], banked: [], bonus: { depth: 0, combo: 0, skill: 0, escape: 0 }
    };
    mon.reset();
    S.dive = createDive(E.dives, S.cp);
    S.state = E.over ? GS.OVER : GS.READY;
  };
  function go(to) {
    if (S.state === to) return true;
    if (!(GS_NEXT[S.state] || []).includes(to)) return false;
    const from = S.state; S.state = to; emit('state', { from, to });
    return true;
  }
  S.active = () => S.state === GS.DIVING || S.state === GS.ESCAPING;
  S.isPlaying = () => S.state !== GS.READY && S.state !== GS.DYING && S.state !== GS.DOWN && S.state !== GS.OVER;
  S.depthM = () => metresAt(S.diver.y);
  S.zone = () => zoneAt(S.depthM());
  S.o2s = () => S.o2 / O2RATE;
  // seconds of air the way home costs from here, and as a fraction of the tank (the gauge's notch)
  S.retS = () => Math.max(0, S.cp.y - S.diver.y) / CFG.RISE.v;
  S.retFrac = () => clamp(S.retS() * O2RATE / CFG.O2.max, 0, 1);
  S.haul = () => S.dive.haul;
  S.score = () => E.banked;
  S.nextPocket = () => W.pockets[S.cp.n + 1] || null;
  S.nearPocket = (y, m) => { for (const p of W.pockets) if (Math.abs(y - p.y) < m) return true; return false; };
  S.steer = function (tx) { S.diver.tx = clamp(tx + S.diver.nudge, -CFG.HALF_W, CFG.HALF_W); };
  S.jellyPosAt = (j, t, out) => jellyPosAt(j, t, out);
  S.jellyPos = (j, out) => jellyPosAt(j, S.t, out);

  // ---- DiveController: hold to dive, release to escape ------------------------------
  S.start = S.beginDive = function () {
    if (S.state !== GS.READY && S.state !== GS.POCKET) return false;
    const d = S.diver;
    d.x = clamp(d.x, -CFG.HALF_W, CFG.HALF_W); d.tx = d.x; d.nudge = 0; d.vy = 0; d.y = S.cp.y; d.stun = 0; d.invuln = 0;
    E.dives++;
    S.dive = createDive(E.dives, S.cp);
    const dv = S.dive;
    dv.started = true; dv.runT0 = S.runT;
    S.o2 = CFG.O2.max; S.grace = -1; S.refill = null;
    go(GS.DIVING);
    S.run.dives++;
    mon.beginDive(E.dives === 1);
    emit('dive', { n: dv.n, cp: S.cp.n });
    return true;
  };
  S.escape = function () {
    if (S.state !== GS.DIVING) return false; // committed once per dive
    const dv = S.dive;
    dv.escT = 0; dv.diveS = dv.t;
    go(GS.ESCAPING);
    // how hard the chase is: what you carry, how far down you are, how roused it is
    dv.pursuit0 = mon.beginEscape(dv.haul);
    emit('escape', { haul: dv.haul, pursuit: dv.pursuit0 });
    return true;
  };
  // a lost dive: back to the checkpoint with a full tank, if the expedition goes on
  S.respawn = function () {
    if (S.state !== GS.DOWN) return false;
    const d = S.diver;
    Object.assign(d, { x: 0, y: S.cp.y, vx: 0, vy: 0, tx: 0, nudge: 0, stun: 0, invuln: 0 });
    S.o2 = CFG.O2.max; S.grace = -1; S.refill = null;
    S.dive = createDive(E.dives, S.cp);
    mon.reset();
    go(GS.POCKET);
    return true;
  };

  // ---- CheckpointManager: a pocket reached on the way down is the new safe place ------
  function activate(p) {
    const dv = S.dive, prev = S.cp;
    S.cp = p; E.cp = p.n; E.cpM = metresAt(p.y);
    if (dv.haul > 0) dv.held++;
    S.refill = { from: S.o2, t: 0 };
    if (S.grace >= 0) S.run.graceSaves++;
    S.grace = -1; S.breathT = 0.8;
    S.run.checkpoints++;
    // what lies behind the new checkpoint is never visited again
    W.cull(p.y + 16);
    const keep = new Set(); for (const t of W.treasures) if (t.taken) keep.add(t.id);
    E.collected = E.collected.filter(id => keep.has(id));
    emit('checkpoint', { n: p.n, y: p.y, depthM: E.cpM, held: dv.held, from: prev.n });
    emit('persist');
  }

  // ---- jellyfish ---------------------------------------------------------------------
  const _jp = {};
  function jellyHit(j, d) { return jellyDist(j, S.jellyPos(j, _jp), d.x, d.y) < CFG.DIVER_R; }
  function shock(j) {
    const d = S.diver, dv = S.dive, p = S.jellyPos(j, _jp), SH = CFG.SHOCK;
    if (j.deadly) { die('jelly', { id: j.id }); return; }
    if (d.invuln > 0) return;
    d.stun = SH.stun; d.invuln = SH.invuln;
    const before = S.o2;
    S.o2 = Math.max(0, S.o2 - SH.o2);
    if (S.refill) S.refill = null;
    d.vx = (sign(d.x - p.x) || 1) * SH.knock; d.vy *= 0.3;
    endStreak();
    dv.shocked = true; if (S.state === GS.ESCAPING) dv.escShocked = true;
    S.mon.opening = SH.opening; // a stunned diver is an opportunity
    S.run.shocks++;
    emit('shock', { id: j.id, x: d.x, y: d.y, from: before, to: S.o2 });
  }

  // ---- death ---------------------------------------------------------------------------
  function die(cause, extra) {
    if (!S.active()) return;
    const dv = S.dive;
    S.run.cause = cause; S.run.lost = dv.haul; S.run.deaths++;
    E.lives = Math.max(0, E.lives - 1); E.deaths++; E.cleanStreak = 0;
    if (E.lives <= 0) E.over = true;
    go(GS.DYING);
    S.dyingT = cause === 'jelly' ? 0.8 : cause === 'monster' ? 1.2 : 1.7;
    if (S.mon.attack) S.mon.attack.phase = 'recover';
    emit('death', Object.assign({ cause, x: S.diver.x, y: S.diver.y, lost: dv.haul, lives: E.lives, over: E.over }, extra || {}));
    emit('persist');
  }

  // ---- ScoreManager + ComboManager ------------------------------------------------------
  function endStreak() { const dv = S.dive; if (dv.mult > 1) emit('streakEnd'); dv.streak = 0; dv.mult = 1; }
  function nearestHazard(x, y) {
    let best = 9;
    for (const j of W.jellies) { if (Math.abs(j.y0 - y) > 3) continue; best = Math.min(best, jellyDist(j, S.jellyPos(j, _jp), x, y) - CFG.DIVER_R); }
    for (const b of W.rocks) { if (Math.abs(b.y - y) > b.r + 2) continue; best = Math.min(best, Math.hypot(b.x - x, b.y - y) - b.r - CFG.DIVER_R); }
    return best;
  }
  function collect() {
    const d = S.diver, dv = S.dive, m = S.mon, L = dv.ledger, K = CFG.SKILL;
    for (const t of W.treasures) {
      if (t.taken || Math.abs(t.y - d.y) > 1.2) continue;
      const def = TREASURE[t.type];
      if (Math.hypot(t.x - d.x, t.y - d.y) > def.r + CFG.PICK_R) continue;
      t.taken = true; // atomic: each object is collected once, for the whole expedition
      E.collected.push(t.id); W.collected.add(t.id);
      dv.streak = S.runT - dv.lastCollectT <= CFG.STREAK.window ? dv.streak + 1 : 1;
      dv.lastCollectT = S.runT;
      const mult = streakMult(dv.streak);
      const base = t.value, depthB = Math.round(base * (t.zm - 1)), comboB = Math.round((base + depthB) * (mult - 1));
      // skill: a piece taken right beside a hazard, inside the predator's recovery, or the last of a chain
      let skill = 0; const why = [];
      if (nearestHazard(t.x, t.y) < K.precisionR || nearestHazard(d.x, d.y) < K.precisionR * 0.6) { const b = Math.round(K.precision * t.zm); skill += b; L.notes.precision += b; why.push('precision'); }
      if (dv.openingT > 0) { const b = Math.round(K.opening * t.zm); skill += b; L.notes.opening += b; why.push('opening'); }
      if (t.chain) {
        const c = dv.chains[t.chain] || (dv.chains[t.chain] = { n: 0, v: 0 });
        c.n++; c.v += base;
        if (c.n === t.chainN) { const b = Math.round(c.v * K.chain); skill += b; L.notes.chain += b; why.push('chain'); }
      }
      L.treasure += base; L.depth += depthB; L.combo += comboB; L.skill += skill;
      dv.haul = L.total();
      dv.mult = mult; dv.collected++;
      const pts = base + depthB + comboB + skill;
      S.run.count[t.type]++; S.run.collected++; E.treasures++;
      if (t.trove) S.run.troves++;
      if (t.hidden) S.run.caches++;
      if (t.type === 'abyssal' || t.trove || t.hidden) E.rare++;
      dv.lastVal = base; dv.lastValT = S.runT;
      if (t.type !== 'pearl') {
        dv.rare++;
        // a rare piece wakes it: the eye opens and it starts to close in
        if (S.state === GS.DIVING && (m.state === MS.DORMANT || m.state === MS.STALKING || m.state === MS.HUNTING)) {
          m.hideT = 0;
          if (m.state === MS.DORMANT) mon.setMode(MS.STALKING);
          m.t = 0; m.dur = S.brng.range(1.2, 2.2);
        }
      }
      if (t.bait && m.guard === t) m.guard = null;
      emit('collect', { kind: t.type, value: base, pts, mult, streak: dv.streak, x: t.x, y: t.y, id: t.id, haul: dv.haul, why, trove: !!t.trove, hidden: !!t.hidden, form: t.form });
    }
    if (dv.streak > 0 && S.runT - dv.lastCollectT > CFG.STREAK.window) endStreak();
  }
  // a genuine dodge: a fixed, explained skill bonus; it keeps the streak alive
  S.onDodge = function (kind, margin, threat) {
    const r = S.run, dv = S.dive, L = dv.ledger, K = CFG.SKILL;
    if (!threat || !S.active()) { emit('dodge', { kind, margin, close: false, bonus: 0, genuine: false }); return; }
    r.dodges++; E.dodges++;
    if (S.state === GS.ESCAPING) dv.escDodges++;
    const zm = depthMult(S.depthM()), close = margin < K.nearMargin;
    let bonus = Math.round(K.dodge * zm);
    L.notes.dodge += bonus;
    if (close) { const nb = Math.round(K.near * zm); bonus += nb; L.notes.near += nb; r.nearMisses++; }
    L.skill += bonus; dv.haul = L.total();
    if (dv.streak > 0) dv.lastCollectT = S.runT;
    emit('dodge', { kind, margin, close, bonus, genuine: true });
  };
  // the snatch: a share of every part of the unbanked haul
  S.onSteal = function (a) {
    const dv = S.dive;
    const took = dv.ledger.scale(1 - CFG.STEAL.frac);
    dv.haul = dv.ledger.total();
    S.run.steals++; S.run.stolen += took;
    if (S.state === GS.ESCAPING) dv.escStolen = true;
    endStreak();
    emit('steal', { amount: took, haul: dv.haul, x: a.gx, y: a.gy });
    return took;
  };
  // a missed strike leaves it open for a moment
  S.openWindow = function () { if (!S.active()) return; S.dive.openingT = CFG.SKILL.openingS; emit('opening'); };

  // ---- OxygenManager + AirPocketManager ----------------------------------------------
  function breathe(dt) {
    const d = S.diver, dv = S.dive;
    if (S.refill) {
      S.refill.t += dt;
      S.o2 = lerp(S.refill.from, CFG.O2.max, smooth(S.refill.t / CFG.O2.refillS));
      if (S.refill.t >= CFG.O2.refillS) { S.o2 = CFG.O2.max; S.refill = null; }
    } else S.o2 = Math.max(0, S.o2 - O2RATE * dt);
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
      // a short emergency window; only real air closes it
      if (S.grace < 0) { S.grace = CFG.O2.graceS; S.run.graceUsed++; emit('gasp'); }
      S.grace -= dt;
      if (S.grace <= 0) die('oxygen');
    }
    S.breathT = Math.max(0, S.breathT - dt);
  }

  // ---- PlayerController ---------------------------------------------------------------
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
    // CollisionManager: rocks push out and slide toward open water, going down or coming up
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

  // ---- reaching the checkpoint on the way up: bank exactly once ----------------------
  function reachPocket() {
    const d = S.diver, dv = S.dive, X = CFG.ESCAPE;
    d.y = S.cp.y; d.vy = 0;
    mon.rest();
    S.grace = -1; S.refill = null;
    const dep = S.cp.y - dv.minY;
    if (dv.haul === 0 && dep < CFG.POCKET.falseStart && dv.held === 0) {
      // a false start: nothing to bank
      S.run.falseStarts++;
      go(GS.POCKET);
      S.o2 = CFG.O2.max;
      return;
    }
    const L = dv.ledger, haul = L.total();
    // the escape bonus: carried past pockets, brought home through a chase, brought home clean
    const parts = { held: 0, pursuit: 0, clean: 0 };
    let clean = false;
    if (haul > 0) {
      parts.held = Math.round(haul * Math.min(X.heldMax, dv.held * X.held));
      if (dv.escAttacks > 0 && !dv.escStolen) parts.pursuit = Math.round(haul * X.pursuit);
      clean = dv.escT >= X.cleanMinS && !dv.escShocked && !dv.escStolen;
      if (clean) parts.clean = Math.round(haul * X.clean);
    }
    const escape = parts.held + parts.pursuit + parts.clean;
    const amount = haul + escape;
    dv.haul = 0; // banked exactly once
    E.banked += amount; E.cycles++; E.escapes++; E.bestHaul = Math.max(E.bestHaul, amount);
    if (haul > 0) { E.qualifying++; E.rareSince++; E.cleanStreak = clean ? E.cleanStreak + 1 : 0; E.bestClean = Math.max(E.bestClean, E.cleanStreak); }
    const r = S.run;
    r.banks++; r.banked.push(amount);
    r.bonus.depth += L.depth; r.bonus.combo += L.combo; r.bonus.skill += L.skill; r.bonus.escape += escape;
    r.diveS.push(dv.diveS || 0); r.escapeS.push(dv.escT); r.cycleS.push(S.runT - dv.runT0 + CFG.POCKET.bankS);
    r.escAttacks.push(dv.escAttacks || 0);
    endStreak();
    go(GS.BANKING);
    S.bank = { t: 0, amount, o2From: S.o2 };
    emit('bank', { haul: amount, total: E.banked, treasure: L.treasure, depth: L.depth, combo: L.combo, skill: L.skill, escape, parts, notes: Object.assign({}, L.notes), clean, cleanStreak: E.cleanStreak, cp: S.cp.n });
    // the reward schedule: after 3-5 qualifying cycles, a rare trove waits in water not yet seen
    if (haul > 0 && E.rareSince >= E.rareDue) {
      const yHint = Math.min(CFG.START_Y - E.maxM / CFG.M_PER_U, S.cp.y) - 18;
      const rec = W.addTrove(yHint);
      if (rec) { E.troves.push(rec); E.rareSince = 0; E.rareDue = rareDue(E.seed, rec.k + 1); emit('trove', { k: rec.k, y: rec.items[0].y }); }
    }
    emit('persist');
  }
  function stepBank(dt) {
    const bk = S.bank;
    bk.t += dt;
    S.o2 = lerp(bk.o2From, CFG.O2.max, smooth(bk.t / CFG.O2.refillS));
    const d = S.diver; d.vx *= Math.exp(-4 * dt); d.x += d.vx * dt;
    if (bk.t >= CFG.POCKET.bankS) { S.o2 = CFG.O2.max; S.bank = null; go(GS.POCKET); }
  }

  // ---- the step -----------------------------------------------------------------------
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
      if (S.dyingT <= 0) { go(E.over ? GS.OVER : GS.DOWN); if (E.over) emit('over', { banked: E.banked }); }
      return;
    }
    if (S.state === GS.OVER || S.state === GS.DOWN) return;
    S.runT += dt;
    if (S.state === GS.POCKET) { stepDiver(dt); d.y = S.cp.y; d.vy = 0; S.o2 = CFG.O2.max; mon.step(dt); return; }
    if (S.state === GS.BANKING) { stepBank(dt); mon.step(dt); return; }
    const dv = S.dive;
    dv.t += dt;
    if (S.state === GS.ESCAPING) dv.escT += dt;
    dv.openingT = Math.max(0, dv.openingT - dt);
    stepDiver(dt);
    if (S.state === GS.ESCAPING && d.y >= S.cp.y - 0.02) { reachPocket(); mon.step(dt); return; }
    if (S.state === GS.DIVING) { const p = S.nextPocket(); if (p && d.y <= p.y) activate(p); }
    mon.step(dt);
    collect();
    for (const t of W.treasures) if (t.hidden && !t.revealed && Math.abs(t.y - d.y) < CFG.CACHE.reveal && Math.hypot(t.x - d.x, t.y - d.y) < CFG.CACHE.reveal) { t.revealed = true; emit('reveal', { id: t.id, x: t.x, y: t.y }); }
    breathe(dt);
    if (!S.active()) return;
    // contact: jellyfish shock (the rare deadly kind kills), then the predator
    for (const j of W.jellies) if (Math.abs(j.y0 - d.y) < 2.5 && jellyHit(j, d)) { shock(j); break; }
    // slipping past a jellyfish close: counted, never rewarded on its own
    for (const j of W.jellies) {
      if (j.cross || Math.abs(j.y0 - d.y) > 1.5) continue;
      const side = d.y > j.y0 ? 1 : -1;
      if (j.lastSide && j.lastSide !== side && d.invuln <= 0) {
        const p = S.jellyPos(j, _jp), gapX = Math.abs(d.x - p.x) - JELLY.bellR * j.s - CFG.DIVER_R;
        if (gapX < 0.9) emit('jellyPass', { id: j.id, margin: gapX });
      }
      j.lastSide = side;
    }
    if (S.active()) { const h = mon.hits(d); if (h) die('monster', { part: h }); }
    dv.minY = Math.min(dv.minY, d.y);
    E.maxM = Math.max(E.maxM, S.depthM());
    W.gen(d.y - CFG.GEN.look);
    S.run.depthM = Math.max(S.run.depthM, d.maxDepth);
  };
  return S;
}

// ---- 06_art.js ----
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
// jellyfish: the bell and the tentacles are separate so the tentacles can move.
// Drawn to the hitbox in JELLY (01_sim.js): bell 0.5 wide, tentacles hang to -0.42.
Art.jellyBell = function () {
  const W = 128, H = 96, [c, g] = mkCanvas(W, H), h = W / 2;
  const gr = g.createRadialGradient(h, 40, 4, h, 48, 46);
  gr.addColorStop(0, 'rgba(228,248,250,0.98)'); gr.addColorStop(0.55, 'rgba(140,200,214,0.7)'); gr.addColorStop(1, 'rgba(80,140,170,0.1)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(h - 40, 70); g.bezierCurveTo(h - 42, 14, h + 42, 14, h + 40, 70);
  for (let i = 0; i <= 8; i++) { const x = h + 40 - i * 10; g.quadraticCurveTo(x - 5, 78, x - 10, 70); }
  g.fill();
  // a bright rim so the bell reads against any water
  g.strokeStyle = 'rgba(236,250,252,0.95)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(h - 40, 70); g.bezierCurveTo(h - 42, 14, h + 42, 14, h + 40, 70); g.stroke();
  // inner organs, faint
  g.strokeStyle = 'rgba(250,250,230,0.5)'; g.lineWidth = 2;
  for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(h + i * 12, 50, 7, Math.PI, 0); g.stroke(); }
  return c;
};
Art.jellyTent = function () {
  const W = 64, H = 128, [c, g] = mkCanvas(W, H), r = makeRng(31);
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = 10 + i * 7.3, a = 0.6 + r() * 0.35;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, `rgba(190,232,240,${a})`); gr.addColorStop(1, 'rgba(150,210,230,0.05)');
    g.strokeStyle = gr; g.lineWidth = i % 3 === 1 ? 3.6 : 2.2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x - 5, H * 0.3, x + 5, H * 0.6, x + (r() - 0.5) * 8, H * (0.8 + r() * 0.2)); g.stroke();
  }
  return c;
};
// a luminous air bubble (distinct from the diver's thin exhaust rings)
Art.airBubble = function () {
  const S = 64, [c, g] = mkCanvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h - 6, h - 6, 2, h, h, h - 4);
  gr.addColorStop(0, 'rgba(255,252,232,0.95)'); gr.addColorStop(0.45, 'rgba(240,236,200,0.32)'); gr.addColorStop(0.85, 'rgba(245,238,196,0.55)'); gr.addColorStop(1, 'rgba(245,238,196,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(h, h, h - 4, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,250,225,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(h, h, h - 7, 0, TAU); g.stroke();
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

// --- the surface: a dock and a single crooked sign pointing down -------------
Art.sign = function (font) {
  const W = 512, H = 512, [c, g] = mkCanvas(W, H);
  g.fillStyle = '#0a0f17';
  g.fillRect(232, 70, 22, 442);  // post
  g.save(); g.translate(250, 190); g.rotate(0.12);
  g.beginPath(); g.moveTo(-160, -50); g.lineTo(180, -50); g.lineTo(180, 50); g.lineTo(-160, 50); g.lineTo(-210, 0); g.closePath();
  g.fillStyle = '#131b26'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#2a3440'; g.stroke();
  g.font = `400 82px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(255,214,110,0.9)'; g.shadowBlur = 22;
  g.fillStyle = '#f2d27c'; g.fillText('DEEPER', 14, 5);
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

// ---- 07_audio.js ----
// =====================================================================
// Procedural sound: underwater bed, the predator's breath and voice,
// treasure tones, attack cues, the diver's own breathing and the muffling
// of a failing tank.
// =====================================================================
function createAudio(enabled) {
  const A = { ok: false, muted: false };
  let ac, master, muffle, wet, nb, bed = {}, breath, lungs, heart = 0;
  A.unlock = function () {
    if (!enabled) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.7;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
        // a failing tank closes the world in: everything passes through this
        muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.5;
        master.connect(muffle); muffle.connect(comp); comp.connect(ac.destination);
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
        // the diver's own breathing: strained when the tank runs low
        lungs = loopNoise('bandpass', 700, 1.1, 0.0);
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
  // depth 0..1, threat 0..1 (predator proximity and intent), aware 0..1 (its attention),
  // tension 0/1 (an attack in progress), o2 0..1, playing: whether a run is live
  A.update = function (dt, depth, threat, aware, tension, o2, playing) {
    if (!A.ok) return;
    const t = now(), low = playing ? clamp((0.35 - o2) / 0.35, 0, 1) : 0;
    bed.rumble.gg.gain.setTargetAtTime(0.18 + depth * 0.18 + threat * 0.25, t, 0.4);
    bed.rumble.fl.frequency.setTargetAtTime(90 + threat * 90, t, 0.4);
    // the surroundings fall quiet as it notices you
    bed.hiss.gg.gain.setTargetAtTime(0.014 * (1 - aware * 0.8) * (1 - depth * 0.5), t, 0.6);
    bed.droneG.gain.setTargetAtTime(0.035 + depth * 0.05 + tension * 0.05, t, 0.8);
    const br = 0.5 + 0.5 * Math.sin(t * (0.9 + aware * 1.8));
    breath.gg.gain.setTargetAtTime(aware * (0.04 + threat * 0.08) * br, t, 0.15);
    breath.fl.frequency.setTargetAtTime(150 + threat * 120, t, 0.3);
    // the diver's breathing: quiet and slow, then short and rasping as the air runs out
    const rate = lerp(0.55, 1.6, low), lb = Math.max(0, Math.sin(t * TAU * rate));
    lungs.gg.gain.setTargetAtTime(playing ? (0.006 + low * 0.05) * lb * lb : 0, t, 0.06);
    lungs.fl.frequency.setTargetAtTime(lerp(700, 1100, low), t, 0.3);
    muffle.frequency.setTargetAtTime(lerp(18000, 900, Math.pow(low, 1.4)), t, 0.4);
    // a heartbeat-like thud when it is close
    if (threat > 0.45) {
      heart -= dt;
      if (heart <= 0) { heart = lerp(0.9, 0.42, (threat - 0.45) / 0.55); tone(52, 0.18, 'sine', 0.16 * threat, 38, 0, 0.1); tone(48, 0.16, 'sine', 0.1 * threat, 36, 0.16, 0.1); }
    }
    if (Math.random() < dt * 0.25 * (1 - depth) * (1 - low)) tone(500 + Math.random() * 600, 0.08, 'sine', 0.012, 900 + Math.random() * 500, 0, 0.6, (Math.random() - 0.5)); // bubbles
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
  A.dodge = close => { noise(0.4, 'highpass', 2500, 0.7, close ? 0.08 : 0.04, 6000, 0, 0.6, 0, 0.15); if (close) { tone(1760, 0.6, 'sine', 0.035, 1750, 0.1, 0.9); tone(2637, 0.5, 'sine', 0.02, 0, 0.14, 0.9); } };
  A.suctionTele = pan => { noise(1.0, 'lowpass', 200, 1, 0.12, 900, 0, 0.6, pan, 0.6); tone(44, 1.0, 'sine', 0.12, 58, 0, 0.5, pan, 0.4); };
  A.suctionGo = pan => { noise(1.6, 'lowpass', 700, 0.8, 0.16, 300, 0, 0.6, pan, 0.2); };
  A.settle = () => { noise(2.2, 'lowpass', 260, 1, 0.05, 90, 0, 0.9, 0, 0.6); };
  // a breath from an air pocket: a deep inhale, bubbles rushing past the helmet
  A.breath = (pan, big) => {
    noise(0.7, 'bandpass', 500, 1.4, big ? 0.16 : 0.12, 1400, 0, 0.3, pan, 0.25);
    for (let i = 0; i < 7; i++) tone(420 + Math.random() * 700, 0.09, 'sine', 0.03, 900 + Math.random() * 900, 0.05 + i * 0.05, 0.5, pan + (Math.random() - 0.5) * 0.4);
    tone(220, 0.9, 'sine', 0.035, 262, 0.25, 0.7, 0, 0.2);
  };
  A.gasp = () => { noise(0.35, 'bandpass', 900, 2, 0.12, 400, 0, 0.2, 0, 0.02); noise(0.3, 'bandpass', 800, 2, 0.09, 360, 0.5, 0.2, 0, 0.02); };
  A.disturb = pan => { noise(0.9, 'bandpass', 900, 1.5, 0.05, 400, 0, 0.6, pan, 0.2); };
  // deaths: an electric snap, the jaws, the last of the air
  A.zap = () => {
    tone(2400, 0.3, 'square', 0.05, 300, 0, 0.3); noise(0.25, 'highpass', 3500, 0.8, 0.14, 0, 0, 0.2);
    tone(110, 0.25, 'sawtooth', 0.08, 55, 0.02, 0.3);
    duck(0.25, 1.0);
  };
  A.caught = () => {
    tone(48, 1.4, 'sawtooth', 0.3, 24, 0, 0.5); noise(0.9, 'lowpass', 1200, 0.7, 0.45, 60, 0, 0.6);
    duck(0.5, 1.2);
  };
  A.drown = () => {
    for (let i = 0; i < 5; i++) tone(300 + Math.random() * 300, 0.12, 'sine', 0.025, 600, i * 0.18, 0.6);
    tone(60, 2.0, 'sine', 0.08, 40, 0.2, 0.8, 0, 0.6);
    duck(1.0, 1.4);
  };
  function duck(after, len) {
    if (!master) return;
    const t = now(); master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t + after);
    master.gain.linearRampToValueAtTime(0.0, t + after + 0.4);
    master.gain.linearRampToValueAtTime(A.muted ? 0 : 0.7, t + after + 0.4 + len);
  }
  // the cycle: letting go and kicking for the air, the haul made safe, a new pocket below
  A.escape = () => { noise(0.5, 'bandpass', 600, 1, 0.1, 1800, 0, 0.4, 0, 0.05); tone(196, 0.35, 'sine', 0.05, 330, 0, 0.5); };
  A.bank = big => {
    [392, 494, 587, 784].forEach((f, i) => tone(f, 0.9, 'triangle', 0.06 - i * 0.008, f, i * 0.07, 0.7));
    if (big) tone(98, 1.4, 'sine', 0.08, 98, 0.1, 0.8, 0, 0.1);
    noise(0.8, 'bandpass', 500, 1.2, 0.08, 1500, 0.05, 0.5, 0, 0.2);
  };
  A.checkpoint = () => { tone(147, 1.2, 'sine', 0.04, 110, 0, 0.9, 0, 0.3); noise(1.0, 'lowpass', 700, 1, 0.05, 200, 0, 0.7, 0, 0.3); };
  // an ordinary jellyfish: a sharp electric sting that leaves you dazed
  A.shock = pan => {
    tone(1800, 0.22, 'square', 0.045, 400, 0, 0.3, pan); noise(0.3, 'highpass', 3000, 0.8, 0.12, 0, 0, 0.2, pan);
    tone(90, 0.35, 'sawtooth', 0.06, 60, 0.03, 0.3);
    for (let i = 0; i < 4; i++) tone(2600 + Math.random() * 800, 0.05, 'square', 0.015, 1200, 0.06 + i * 0.07, 0.2, pan);
  };
  A.stealTele = pan => { noise(0.9, 'bandpass', 700, 2, 0.07, 1500, 0, 0.6, pan, 0.4); tone(330, 0.8, 'triangle', 0.02, 220, 0, 0.6, pan, 0.4); };
  A.stealGo = pan => { noise(0.25, 'bandpass', 1800, 1, 0.14, 500, 0, 0.3, pan); };
  A.stolen = pan => { [784, 659, 523, 392].forEach((f, i) => tone(f, 0.25, 'triangle', 0.05, f * 0.97, i * 0.06, 0.5, pan)); };
  A.turnBack = () => { tone(440, 0.18, 'sine', 0.05, 440, 0, 0.4); tone(440, 0.18, 'sine', 0.05, 440, 0.26, 0.4); };
  A.start = () => { noise(0.7, 'lowpass', 1400, 0.8, 0.08, 300, 0, 0.6); tone(220, 0.4, 'sine', 0.03, 180, 0, 0.6); };
  return A;
}

// ---- 08_render.js ----
// =====================================================================
// Rendering (three.js). An endless vertical column on the z = 0 plane: the
// camera follows the diver down; layers and walls scroll their textures so
// they never end; world objects are drawn from pools that follow the chunks
// the simulation streams in and forgets. Reads the simulation, never writes it.
// =====================================================================
// water by depth (world y; 1 u = 2 m): warm light, muted olive, deep teal, navy, black
const WATER = [[14, '#efe3b6'], [0, '#ddcb92'], [-8, '#b4a974'], [-30, '#868a64'], [-60, '#5f735f'], [-90, '#467062'],
  [-150, '#30585c'], [-225, '#1c3a4c'], [-330, '#12253d'], [-460, '#0b1529'], [-760, '#04070f']];
const VIEW_W = 11.6;
const MON_SCALE = 0.72, MON_DY = 1.62; // the sim's predator geometry assumes this drawing

function createRenderer(THREE, canvas, ctx, sim) {
  const R = {};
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
  const spriteMat = (map, o) => { const m = new THREE.SpriteMaterial(Object.assign({ map, transparent: true, depthWrite: false, fog: false }, o || {})); disposables.push(m); return m; };
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); disposables.push(g); return g; };
  const col = (hex) => new THREE.Color(hex);
  const ADD = THREE.AdditiveBlending;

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
  const NW = WC.length;
  const bgU = {
    cols: { value: WC.map(s => new THREE.Vector3(s[1].r, s[1].g, s[1].b)) }, ys: { value: WC.map(s => s[0]) },
    camY: { value: 0 }, viewH: { value: 20 }, aspect: { value: 0.5 }, time: { value: 0 },
    eyeUv: { value: new THREE.Vector2(0.5, -1) }, eyeGlow: { value: 0 }, dread: { value: 0 }, bio: { value: 0 }
  };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cols[${NW}]; uniform float ys[${NW}];
      uniform float camY, viewH, aspect, time, eyeGlow, dread, bio; uniform vec2 eyeUv;
      varying vec2 vUv;
      ${NOISE_GLSL}
      vec3 water(float y){
        vec3 c = cols[0];
        for(int i=0;i<${NW - 1};i++){ if(y <= ys[i]){ float t = clamp((ys[i]-y)/(ys[i]-ys[i+1]),0.0,1.0); c = mix(cols[i], cols[i+1], t); } }
        return c;
      }
      void main(){
        float wy = camY + (vUv.y-0.5)*viewH*0.8;
        vec2 p = vec2((vUv.x-0.5)*aspect*viewH*0.8, wy);
        float n = fbm(p*0.07 + vec2(0.0, time*0.004));
        float streak = fbm(vec2(p.x*0.05 + p.y*0.02, p.y*0.45) + vec2(time*0.01, 0.0));
        vec3 c = water(wy + (n-0.5)*14.0);
        c *= 0.86 + 0.26*n;
        c += (streak-0.5)*0.07*(0.4 + 0.6*clamp(1.0 + wy/200.0, 0.0, 1.0));
        // slanted shafts of light from the surface, fading with depth
        float sx = p.x + p.y*0.45;
        float sh = smoothstep(0.55, 0.9, vnoise(vec2(sx*0.35 + time*0.02, 1.7))) * smoothstep(0.2, 0.8, fbm(vec2(sx*0.2, p.y*0.03 - time*0.01)));
        c += vec3(0.95,0.9,0.6) * sh * exp(min(wy, 0.0)/38.0) * 0.2;
        // far bioluminescent haze in the midnight water
        float bh = smoothstep(0.62, 0.9, fbm(p*0.18 + vec2(time*0.01, -time*0.006)));
        c += vec3(0.3, 0.55, 0.62) * bh * bio * 0.06;
        // the eye's light leaking up from the dark
        vec2 d = (vUv - eyeUv) * vec2(aspect, 1.0);
        c += vec3(0.95, 0.78, 0.38) * eyeGlow * (0.55*exp(-length(d)*4.0) + 0.12*exp(-length(d)*1.2));
        c = mix(c, c*vec3(0.7,0.76,0.9), dread);
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  const bgQuad = new THREE.Mesh(plane(2, 2), bgMat); bgQuad.frustumCulled = false; bgQuad.renderOrder = -100;
  scene.add(bgQuad); disposables.push(bgMat);

  // ---- endless backdrop: layers and walls ride with the camera, their textures stay put ----
  const scrollers = [];
  function addScroller(mesh, t, tileH, z, extra) {
    mesh.position.z = z; mesh.frustumCulled = false; scene.add(mesh);
    scrollers.push({ mesh, t, tileH, z, extra: extra || 1.35 });
  }
  function addLayer(z, w, kind, colorHex, seed, opacity) {
    const t = tex(Art.farStrip(seed, 512, 2048, colorHex, kind), { repeat: true });
    addScroller(new THREE.Mesh(plane(w, 1), basic(t, { fog: true, opacity })), t, w * 4, z);
  }
  addLayer(-70, 84, 'rocks', '#22303a', 11, 0.65);
  addLayer(-38, 52, 'ruins', '#1a2632', 23, 0.45);
  addLayer(-16, 36, 'rocks', '#0e1620', 37, 0.85);
  const wallT = tex(Art.wall(3), { repeat: true });
  const wallT2 = tex(Art.wall(9), { repeat: true });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(5, 1), basic(wallT, { fog: true })); m.position.x = s * (CFG.WALL + 1.9); if (s > 0) m.scale.x = -1;
    addScroller(m, wallT, 16, 0.3);
    const m2 = new THREE.Mesh(plane(7, 1), basic(wallT2, { fog: true, color: 0x9aa0a8 })); m2.position.x = s * (CFG.WALL + 3.2); if (s > 0) m2.scale.x = -1;
    addScroller(m2, wallT2, 20, -5);
  }

  // ---- surface: waterline, dock and a sign that only points down --------------------
  const surfGroup = new THREE.Group(); scene.add(surfGroup);
  const dock = new THREE.Mesh(plane(9, 2.25), basic(tex(Art.dock()), { fog: false }));
  dock.position.set(-5.6, 0.75, 0.4); surfGroup.add(dock);
  const FONT = "'Bebas Neue', 'Oswald', 'Impact', sans-serif";
  const signT = tex(Art.sign(FONT));
  const signMesh = new THREE.Mesh(plane(4.2, 4.2), basic(signT, { fog: false }));
  signMesh.position.set(-2.9, 2.3, 0.5); surfGroup.add(signMesh);
  const glowWarm = tex(Art.glow(128, '255,220,140', 0.9, 0.2));
  const glowBio = tex(Art.glow(128, '150,215,240', 0.9, 0.2));
  const glowAir = tex(Art.glow(128, '250,244,210', 0.8, 0.3));
  const signGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.35 }));
  signGlow.scale.set(4.4, 2.4, 1); signGlow.position.set(-2.7, 2.7, 0.45); surfGroup.add(signGlow);
  const lineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,250,215,0)'); gr.addColorStop(0.5, 'rgba(255,250,215,0.9)'); gr.addColorStop(1, 'rgba(255,250,215,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const waterline = new THREE.Mesh(plane(40, 0.5), basic(tex(lineC), { fog: false, opacity: 0.8 }));
  waterline.position.set(0, -0.05, 0.6); surfGroup.add(waterline);
  R.redrawSign = () => { signT.image = Art.sign(FONT); signT.needsUpdate = true; };

  // ---- pools: render objects follow the entities the sim streams in -------------------
  let frame = 0;
  function makePool(make, init, update) {
    const P = { free: [], active: [] };
    P.sync = function (list, S) {
      for (const e of list) {
        let o = e._m;
        if (!o) { o = P.free.pop() || make(); o.e = e; e._m = o; o.root.visible = true; P.active.push(o); init(o, e); }
        o.frame = frame;
      }
      for (let i = P.active.length - 1; i >= 0; i--) {
        const o = P.active[i];
        if (o.frame !== frame || o.e.dead) { o.root.visible = false; if (o.e._m === o) o.e._m = null; o.e = null; P.active.splice(i, 1); P.free.push(o); continue; }
        update(o, o.e, S);
      }
    };
    return P;
  }
  const near = y => Math.abs(y - camY) < viewH * 0.75;

  // rocks
  const rockMats = [1, 2, 3, 4, 5, 6].map(s => basic(tex(Art.rock(s * 97)), { fog: true }));
  const rockGeo = plane(1, 1);
  const rocks = makePool(
    () => { const m = new THREE.Mesh(rockGeo, rockMats[0]); scene.add(m); return { root: m }; },
    (o, b) => {
      const h = hashStr('r' + b.id), s = b.r * 2.25;
      o.root.material = rockMats[h % rockMats.length];
      o.root.scale.set(s * (0.95 + (h >> 4 & 15) / 75), s * (0.95 + (h >> 8 & 15) / 100), 1);
      o.root.rotation.z = ((h >> 12 & 63) / 63 - 0.5) * 0.6;
      o.root.position.set(b.x, b.y, 0.1 + (h >> 18 & 7) / 70);
    },
    (o, b) => { o.root.visible = near(b.y); });

  // treasure
  const T_TEX = { pearl: [tex(Art.pearl())], relic: [0, 1, 2].map(v => tex(Art.relic(v))), abyssal: [0, 1, 2].map(v => tex(Art.abyssal(v))) };
  const T_SIZE = { pearl: [0.55, 1.5], relic: [1.0, 2.4], abyssal: [1.35, 4.2] };
  const treasures = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g);
      const glow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.6 })); glow.position.z = 0.45; g.add(glow);
      const s = new THREE.Sprite(spriteMat(T_TEX.pearl[0])); s.position.z = 0.5; g.add(s);
      return { root: g, s, glow, anim: -1 };
    },
    (o, t) => {
      o.rev = null; o.s.material.opacity = 1;
      const list = T_TEX[t.type];
      o.s.material.map = list[t.id % list.length];
      o.glow.material.map = t.type === 'abyssal' ? glowBio : glowWarm;
      o.sz = T_SIZE[t.type]; o.anim = t.taken ? 2 : -1;
      o.s.scale.setScalar(o.sz[0]); o.glow.scale.setScalar(o.sz[1]);
      o.root.position.set(0, 0, 0); o.s.position.set(t.x, t.y, 0.5); o.glow.position.set(t.x, t.y, 0.45);
      o.s.visible = o.glow.visible = !t.taken;
    },
    (o, t, S) => {
      const d = S.diver;
      if (t.taken && o.anim === -1) o.anim = 0;
      if (o.anim >= 0 && o.anim < 2) {
        // drawn into the diver's hands
        o.anim = Math.min(2, o.anim + time_dt / 0.32);
        const k = Math.min(1, o.anim);
        if (k >= 1) { o.s.visible = o.glow.visible = false; o.anim = 2; return; }
        o.s.position.x = lerp(t.x, d.x, smooth(k)); o.s.position.y = lerp(t.y, d.y, smooth(k));
        o.s.scale.setScalar(o.sz[0] * (1 + 0.6 * Math.sin(k * Math.PI)) * (1 - k * 0.8));
        o.glow.position.copy(o.s.position); o.glow.material.opacity = 1 - k; o.glow.scale.setScalar(o.sz[1] * (1 + k * 1.5));
        return;
      }
      if (o.anim === 2) return;
      const vis = near(t.y);
      o.s.visible = o.glow.visible = vis;
      if (!vis) return;
      const bob = Math.sin(time * 1.3 + t.ph) * 0.1;
      o.s.position.y = t.y + bob; o.glow.position.y = t.y + bob;
      o.glow.material.opacity = t.type === 'abyssal' ? 0.55 + 0.35 * Math.sin(time * 2.2 + t.ph) : 0.45 + 0.15 * Math.sin(time * 1.7 + t.ph);
      // a hidden cache is only a glint in the dark until the diver comes close; it brightens as it is found
      o.rev = t.hidden ? damp(o.rev == null ? 0 : o.rev, t.revealed ? 1 : 0, 3, time_dt) : 1;
      if (t.hidden) {
        const glint = Math.max(0, Math.sin(time * 1.9 + t.ph * 3)) ** 8;
        o.s.material.opacity = lerp(0.12 + 0.3 * glint, 1, o.rev);
        o.glow.material.opacity *= lerp(0.15 + 0.6 * glint, 1, o.rev);
      } else o.s.material.opacity = 1;
      // a trove: a slow, wide halo
      if (t.trove) { const k = 1 + 0.18 * Math.sin(time * 1.4 + t.ph); o.glow.scale.setScalar(o.sz[1] * 1.45 * k); }
      o.s.material.rotation = t.type === 'pearl' ? 0 : Math.sin(time * (t.type === 'abyssal' ? 0.7 : 0.5) + t.ph) * (t.type === 'abyssal' ? 0.2 : 0.15);
    });

  // jellyfish: bell, swaying tentacles (shader), a faint glow. Sizes follow JELLY.
  const bellT = tex(Art.jellyBell()), tentT = tex(Art.jellyTent());
  const bellGeo = plane(0.8, 0.6), tentGeo = plane(0.32, 0.6);
  tentGeo.translate(0, -0.3, 0); // hangs from its top edge
  const tentVS = `uniform float time, ph, sway; varying vec2 vUv;
    void main(){ vUv = uv; vec3 p = position; float k = 1.0 - uv.y;
      p.x += (sin(time*2.1 + ph + k*5.0)*0.05 + sin(time*3.3 + ph*1.7 + k*9.0)*0.02 + sway*0.12) * k;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
  const tentFS = `uniform sampler2D map; uniform float alpha; uniform vec3 tint; varying vec2 vUv;
    void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * tint, c.a * alpha);
      #include <colorspace_fragment>
    }`;
  const jellies = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g); g.position.z = 0.55;
      const glow = new THREE.Sprite(spriteMat(glowBio, { blending: ADD, opacity: 0.3 })); glow.position.z = -0.05; g.add(glow);
      const tu = { time: { value: 0 }, ph: { value: 0 }, sway: { value: 0 }, map: { value: tentT }, alpha: { value: 0.9 }, tint: { value: new THREE.Vector3(1, 1, 1) } };
      const tm = new THREE.ShaderMaterial({ uniforms: tu, vertexShader: tentVS, fragmentShader: tentFS, transparent: true, depthWrite: false });
      disposables.push(tm);
      const tent = new THREE.Mesh(tentGeo, tm); g.add(tent);
      const bell = new THREE.Mesh(bellGeo, basic(bellT, { fog: false })); bell.position.z = 0.01; g.add(bell);
      return { root: g, glow, tent, tu, bell, lastX: 0 };
    },
    (o, j) => {
      o.root.scale.setScalar(j.s);
      // the deadly kind: blood-red, slow, with a hard warm halo; it is meant to look wrong
      if (j.deadly) { o.bell.material.color.setRGB(1, 0.42, 0.36); o.tu.tint.value.set(1, 0.38, 0.32); o.glow.material.map = glowWarm; o.glow.material.color.setRGB(1, 0.35, 0.25); }
      else { o.bell.material.color.setRGB(1, 1, 1); o.tu.tint.value.set(1, 1, 1); o.glow.material.map = glowBio; o.glow.material.color.setRGB(1, 1, 1); }
      o.bell.position.y = 0.195; o.tent.position.y = 0.07;
      o.tu.ph.value = (j.id * 2.39) % TAU;
      o.glow.scale.setScalar(1.7); o.glow.position.y = 0.12;
      o.lastX = j.x0;
    },
    (o, j, S) => {
      const p = S.jellyPos(j, _jp);
      const vis = near(p.y);
      o.root.visible = vis; if (!vis) return;
      o.root.position.x = p.x; o.root.position.y = p.y;
      // the bell contracts and the body lifts on each pulse; tentacles trail the motion
      const ph = o.tu.ph.value, pulse = Math.sin(time * (j.fast ? 4.2 : 2.6) + ph);
      o.bell.scale.set(1 + 0.07 * pulse, 1 - 0.09 * pulse, 1);
      const vx = (p.x - o.lastX) / Math.max(1e-3, time_dt); o.lastX = p.x;
      o.tu.time.value = time; o.tu.sway.value = damp(o.tu.sway.value, clamp(-vx * 0.5, -1, 1), 4, time_dt);
      o.glow.material.opacity = j.deadly ? 0.55 + 0.2 * pulse : (0.4 + 0.12 * pulse) * (0.8 + bgU.bio.value * 0.5);
      o.glow.scale.setScalar(j.deadly ? 2.3 : 1.7);
    });
  const _jp = {};

  // air vents: a luminous cluster of trapped bubbles; breathed out, it forms again slowly
  const airT = tex(Art.airBubble());
  const NAB = 9;
  const ventPool = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g); g.position.z = 0.6;
      const glow = new THREE.Sprite(spriteMat(glowAir, { blending: ADD, opacity: 0.5 })); g.add(glow);
      const bubs = [];
      for (let i = 0; i < NAB; i++) { const b = new THREE.Sprite(spriteMat(airT, { opacity: 0.9 })); g.add(b); bubs.push(b); }
      return { root: g, glow, bubs, gone: 0 };
    },
    (o, v) => {
      o.gone = v.cool > 0 ? 1 : 0;
      o.seed = (v.id * 7.13) % 1;
      o.root.scale.setScalar(v.r / 1.0);
    },
    (o, v) => {
      // used: it bursts away; in the last second of its cooldown it gathers again
      const want = v.cool > 1.2 ? 1 : v.cool > 0 ? v.cool / 1.2 : 0;
      o.gone = want > o.gone ? Math.min(want, o.gone + time_dt / 0.45) : Math.max(want, o.gone - time_dt / 1.2);
      const vis = near(v.y) && o.gone < 0.999;
      o.root.visible = vis; if (!vis) return;
      const g = o.gone;
      o.root.position.set(v.x, v.y, 0.6);
      o.glow.scale.setScalar((2.9 + 0.25 * Math.sin(time * 1.8 + o.seed * 7)) * (1 + g * 0.8));
      o.glow.material.opacity = (0.46 + 0.14 * Math.sin(time * 2.2 + o.seed * 5)) * (1 - g);
      for (let i = 0; i < NAB; i++) {
        const b = o.bubs[i], u = i / NAB, an = u * TAU + o.seed * 6;
        // each bubble rises through the cluster and slips back in at the bottom
        const rise = (time * (0.22 + u * 0.12) + u * 3.7 + o.seed) % 1;
        const rr = (0.25 + 0.45 * ((i * 0.37) % 1)) * (1 + g * 2.5);
        b.position.set(Math.cos(an + time * 0.4) * rr * 0.9, lerp(-0.55, 0.55, rise) + g * (1.2 + u), 0.02);
        b.scale.setScalar((0.16 + 0.2 * ((i * 0.61) % 1)) * (1 - g * 0.6));
        b.material.opacity = Math.sin(rise * Math.PI) * 0.95 * (1 - g);
      }
    });

  // safe pockets: trapped air under a rock ceiling, glowing; the surface is the first
  const domeLineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,248,214,0)'); gr.addColorStop(0.55, 'rgba(255,248,214,0.95)'); gr.addColorStop(1, 'rgba(255,248,214,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const domeAirC = (() => { const [c, g] = mkCanvas(128, 64); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(252,246,222,0.75)'); gr.addColorStop(0.6, 'rgba(240,232,200,0.35)'); gr.addColorStop(1, 'rgba(240,232,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); return c; })();
  const domeLineT = tex(domeLineC), domeAirT = tex(domeAirC);
  function makeDome() {
    const g = new THREE.Group(); scene.add(g); g.visible = false;
    const air = new THREE.Mesh(plane(12, 3.2), basic(domeAirT, { fog: false, opacity: 0.8 })); air.position.set(0, 0.95, 0.3); g.add(air);
    const glow = new THREE.Sprite(spriteMat(glowAir, { blending: ADD, opacity: 0.5 })); glow.scale.set(12, 5, 1); glow.position.set(0, 0.6, 0.35); g.add(glow);
    const line = new THREE.Mesh(plane(11.5, 0.45), basic(domeLineT, { fog: false, opacity: 0.9, blending: ADD })); line.position.set(0, 0.42, 0.62); g.add(line);
    const ceil = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(rockGeo, rockMats[i % rockMats.length]);
      // overhangs from both walls; the shaft runs on through the middle
      const side = i < 3 ? -1 : 1, k = i % 3, x = side * (7.2 - k * 1.55), sc = 3.0 + k * 0.45;
      m.position.set(x, 2.35 + k * 0.3 - (k === 2 ? 0.25 : 0), 0.4 + i * 0.01); m.scale.set(sc * 1.25, sc, 1); m.rotation.z = (i % 2 ? 0.2 : -0.15);
      g.add(m); ceil.push(m);
    }
    const bubs = [];
    for (let i = 0; i < 14; i++) { const b = new THREE.Sprite(spriteMat(airT, { opacity: 0.8 })); b.position.z = 0.64; g.add(b); bubs.push(b); }
    return { g, air, glow, line, bubs, pulse: 0 };
  }
  const domes = [makeDome(), makeDome(), makeDome()];
  function drawDome(o, cp, alpha) {
    if (!cp || cp.surface || alpha <= 0.01 || !near(cp.y)) { o.g.visible = false; o.n = -1; return; }
    if (o.n !== cp.n) { o.n = cp.n; o.pulse = 0; }
    o.g.visible = true;
    o.g.position.set(0, cp.y, 0);
    o.pulse = Math.max(0, o.pulse - time_dt * 1.2);
    const sh = 0.5 + 0.5 * Math.sin(time * 1.7 + cp.n);
    o.glow.material.opacity = (0.38 + 0.1 * sh + o.pulse * 0.5) * alpha;
    o.air.material.opacity = (0.55 + 0.1 * sh + o.pulse * 0.3) * alpha;
    o.line.material.opacity = (0.65 + 0.25 * Math.sin(time * 3.1)) * alpha;
    o.line.scale.y = 1 + 0.15 * Math.sin(time * 2.3);
    for (let i = 0; i < o.bubs.length; i++) {
      const b = o.bubs[i], u = i / o.bubs.length;
      const rise = (time * (0.3 + u * 0.2) + u * 5.3) % 1;
      b.position.x = -5 + u * 10 + Math.sin(time + i) * 0.2;
      b.position.y = lerp(-1.4, 0.42, rise);
      b.scale.setScalar(0.1 + 0.12 * ((i * 0.61) % 1));
      b.material.opacity = Math.sin(rise * Math.PI) * 0.8 * alpha;
    }
  }

  // ---- the diver ----------------------------------------------------------------
  const diverT = tex(Art.diver()); diverT.repeat.set(0.25, 1);
  const diverMat = basic(diverT, { fog: false });
  const diver = new THREE.Group(); scene.add(diver);
  const lamp = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.35 }));
  lamp.scale.set(2.6, 2.6, 1); diver.add(lamp);
  const diverMesh = new THREE.Mesh(plane(1.15, 1.15), diverMat); diver.add(diverMesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), basic(null, { color: 0xf3e3a8, opacity: 0, fog: false }));
  ring.position.z = -0.01; diver.add(ring);
  diver.position.z = 0.8;

  // ---- the predator ---------------------------------------------------------------
  const C = new THREE.Group(); scene.add(C);
  C.position.z = -0.6;
  const CI = new THREE.Group(); CI.scale.setScalar(MON_SCALE); C.add(CI);
  const headMat = basic(tex(Art.head()), { fog: false });
  const jawT = tex(Art.jaw());
  const jawMatL = basic(jawT, { fog: false }), jawMatR = basic(jawT, { fog: false });
  const bodyMat = basic(tex(Art.body()), { fog: false });
  const body = new THREE.Mesh(plane(15, 34), bodyMat); body.position.set(0, -30, -0.3); CI.add(body);
  const head = new THREE.Mesh(plane(17, 17), headMat); head.position.set(0, -12.2, 0); CI.add(head);
  const JW = 3.4, JH = 5.0;
  function makeJaw(mat, s) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(plane(JW, JH), mat);
    m.position.set(0.48 * JW, 0.5 * JH, 0);
    pivot.add(m);
    pivot.position.set(s * 3.1, -7.6, -0.1);
    if (s > 0) pivot.scale.x = -1;
    CI.add(pivot);
    return pivot;
  }
  const jawL = makeJaw(jawMatL, -1), jawR = makeJaw(jawMatR, 1);
  const eye = new THREE.Group(); eye.position.set(-3.0, -10.84, 0.05); eye.scale.setScalar(1.35); CI.add(eye);
  const eyeRingMat = basic(null, { color: 0xf4d47c, opacity: 0.0, fog: false });
  const eyeRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.06, 64), eyeRingMat); eye.add(eyeRing);
  const eyeInner = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), basic(null, { color: 0x3c4a3c, opacity: 0.85, fog: false })); eyeInner.position.z = -0.01; eye.add(eyeInner);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), basic(null, { color: 0x0a0f14, opacity: 1, fog: false })); pupil.position.z = 0.01; eye.add(pupil);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(1.14, 48), basic(null, { color: 0x1b2620, opacity: 1, fog: false })); lid.position.z = 0.02; eye.add(lid);
  const lidLine = new THREE.Mesh(plane(2.1, 0.07), basic(null, { color: 0xb9b38a, opacity: 0.5, fog: false })); lidLine.position.z = 0.03; eye.add(lidLine);
  const eyeGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 }));
  eyeGlow.scale.set(6, 6, 1); eyeGlow.position.z = 0.04; eye.add(eyeGlow);
  const tearC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,215,110,0.95)'); gr.addColorStop(1, 'rgba(255,215,110,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.lineTo(17, 256); g.lineTo(15, 256); g.fill(); return c; })();
  const tear = new THREE.Mesh(plane(0.35, 2.6), basic(tex(tearC), { blending: ADD, opacity: 0, fog: false }));
  tear.position.set(0.75, -1.9, 0.03); eye.add(tear);
  const creatureMats = [headMat, jawMatL, jawMatR, bodyMat];

  // attack readability: the sweep's appendage and danger band, the lunge's strike column,
  // the suction's column and inflowing streams
  const tendril = new THREE.Mesh(plane(16, 1.9), basic(tex(Art.tendril()), { fog: false }));
  tendril.geometry.translate(8, 0, 0); tendril.visible = false; tendril.position.z = 0.7; scene.add(tendril);
  const bandC = (() => { const [c, g] = mkCanvas(64, 64); const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(4,8,14,0.0)'); gr.addColorStop(0.25, 'rgba(4,8,14,0.85)'); gr.addColorStop(1, 'rgba(4,8,14,0.95)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  const band = new THREE.Mesh(plane(1, 1), basic(tex(bandC), { opacity: 0, fog: false })); band.position.z = 0.65; scene.add(band);
  // the line it will reach: a faint warm seam in the water
  const edgeC = (() => { const [c, g] = mkCanvas(16, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(246,214,140,0)'); gr.addColorStop(0.5, 'rgba(246,214,140,0.9)'); gr.addColorStop(1, 'rgba(246,214,140,0)'); g.fillStyle = gr; g.fillRect(6, 0, 4, 256); return c; })();
  const reachLine = new THREE.Mesh(plane(0.22, 1), basic(tex(edgeC), { opacity: 0, blending: ADD, fog: false })); reachLine.position.z = 0.66; scene.add(reachLine);
  const tipGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 })); tipGlow.scale.setScalar(2.2); tipGlow.position.z = 0.72; scene.add(tipGlow);
  // the steal: a ring where the tendril will close
  const grabRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), basic(null, { color: 0xf6d690, opacity: 0, fog: false, blending: ADD }));
  grabRing.position.z = 0.74; scene.add(grabRing);
  const grabGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 })); grabGlow.position.z = 0.73; scene.add(grabGlow);
  const streakT = tex(Art.streaks(), { repeat: true });
  const strikeT = tex(Art.streaks(), { repeat: true });
  const strike = new THREE.Mesh(plane(1, 1), basic(strikeT, { opacity: 0, blending: ADD, fog: false }));
  strike.rotation.z = Math.PI / 2; strike.position.z = 0.2; scene.add(strike);
  const flowL = new THREE.Mesh(plane(1, 1), basic(streakT, { opacity: 0, blending: ADD, fog: false }));
  const flowR = new THREE.Mesh(plane(1, 1), basic(streakT, { opacity: 0, blending: ADD, fog: false }));
  flowL.position.z = flowR.position.z = 1.2; scene.add(flowL); scene.add(flowR);
  streakT.repeat.set(2, 3);

  // ---- marine snow ---------------------------------------------------------------
  const NP = 700;
  const pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP), pVel = new Float32Array(NP * 2);
  const pr = makeRng(99);
  for (let i = 0; i < NP; i++) { pPos[i * 3] = pr.range(-9, 9); pPos[i * 3 + 1] = pr.range(-20, 10); pPos[i * 3 + 2] = pr.range(-8, 4); pSeed[i] = pr(); }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('seed', new THREE.BufferAttribute(pSeed, 1));
  disposables.push(pGeo);
  const pU = { time: { value: 0 }, scale: { value: 1 }, warm: { value: 1 }, bio: { value: 0 } };
  const pMat = new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: ADD,
    vertexShader: `attribute float seed; uniform float time, scale, bio; varying float vA; varying float vS;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.55 + 0.45*sin(time*(0.6+seed*1.7) + seed*40.0);
        // a few motes are living lights, brighter the deeper it gets
        float lit = step(0.93, fract(seed*13.7)) * bio;
        vA = tw * (0.35 + 0.65*seed) * (1.0 + lit*1.8); vS = lit;
        gl_PointSize = scale * (1.0 + seed*2.2) * (1.0 + lit*0.6) * (36.0 / -mv.z); }`,
    fragmentShader: `uniform float warm; varying float vA; varying float vS;
      void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); if(r>0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vA;
        vec3 c = mix(mix(vec3(0.7,0.85,0.9), vec3(1.0,0.92,0.6), warm), vec3(0.55,0.95,1.0), vS);
        gl_FragColor = vec4(c * a, a); }`
  });
  disposables.push(pMat);
  const snow = new THREE.Points(pGeo, pMat); snow.frustumCulled = false; scene.add(snow);

  // ---- bursts (collection, breaths, deaths) ----------------------------------------
  const NB = 320;
  const bPos = new Float32Array(NB * 3), bCol = new Float32Array(NB * 3), bLife = new Float32Array(NB), bVel = new Float32Array(NB * 2), bSize = new Float32Array(NB), bRise = new Float32Array(NB);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  bGeo.setAttribute('life', new THREE.BufferAttribute(bLife, 1));
  bGeo.setAttribute('size', new THREE.BufferAttribute(bSize, 1));
  disposables.push(bGeo);
  const bMat = new THREE.ShaderMaterial({
    uniforms: { scale: pU.scale }, transparent: true, depthWrite: false, blending: ADD,
    vertexShader: `attribute vec3 color; attribute float life, size; uniform float scale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = life; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = life > 0.0 ? scale * size * (30.0 / -mv.z) * (0.4 + life) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5 || vL<=0.0) discard; float a = smoothstep(0.5,0.0,r)*min(1.0,vL*1.5); gl_FragColor = vec4(vC*a, a); }`
  });
  disposables.push(bMat);
  const bursts = new THREE.Points(bGeo, bMat); bursts.frustumCulled = false; bursts.position.z = 0.9; scene.add(bursts);
  let bNext = 0;
  R.burst = function (x, y, rgb, n, speed, size, rise) {
    for (let i = 0; i < n; i++) {
      const k = bNext; bNext = (bNext + 1) % NB;
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.9);
      bPos[k * 3] = x; bPos[k * 3 + 1] = y; bPos[k * 3 + 2] = 0;
      bVel[k * 2] = Math.cos(a) * v; bVel[k * 2 + 1] = Math.sin(a) * v;
      bCol[k * 3] = rgb[0]; bCol[k * 3 + 1] = rgb[1]; bCol[k * 3 + 2] = rgb[2];
      bLife[k] = 0.6 + Math.random() * 0.6; bSize[k] = (size || 1) * (0.6 + Math.random() * 0.8); bRise[k] = rise || 0.4;
    }
  };

  // ---- the diver's exhaust bubbles ---------------------------------------------------
  const bubT = tex((() => { const [c, g] = mkCanvas(32, 32); g.strokeStyle = 'rgba(240,240,220,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,240,0.7)'; g.beginPath(); g.arc(12, 12, 3, 0, TAU); g.fill(); return c; })());
  const bubbles = [];
  for (let i = 0; i < 32; i++) { const s = new THREE.Sprite(spriteMat(bubT, { opacity: 0 })); s.visible = false; scene.add(s); bubbles.push({ s, life: 0, vx: 0 }); }
  let bubNext = 0, bubT0 = 0;
  function bubble(x, y, size) { const b = bubbles[bubNext]; bubNext = (bubNext + 1) % bubbles.length; b.s.position.set(x, y, 0.85); b.life = 1.6; b.vx = (Math.random() - 0.5) * 0.4; b.s.scale.setScalar(size); b.s.visible = true; }

  // ---- fish schools ---------------------------------------------------------------
  const fishT = tex((() => { const [c, g] = mkCanvas(64, 16); g.fillStyle = '#081019'; g.beginPath(); g.ellipse(26, 8, 22, 5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(46, 8); g.lineTo(62, 2); g.lineTo(62, 14); g.fill(); g.fillStyle = 'rgba(240,210,120,0.9)'; g.beginPath(); g.arc(12, 7, 2, 0, TAU); g.fill(); return c; })());
  const NF = 36;
  const fishMesh = new THREE.InstancedMesh(plane(0.5, 0.13), basic(fishT, { fog: true, side: THREE.DoubleSide }), NF);
  fishMesh.position.z = -1.5; fishMesh.frustumCulled = false; scene.add(fishMesh);
  const schools = [0, 1, 2].map(i => ({ x: (i - 1) * 6, y: -10 - i * 12, dir: i % 2 ? 1 : -1, speed: 1.2 + i * 0.3, flee: 0 }));
  const fishOff = []; for (let i = 0; i < NF; i++) fishOff.push([pr.range(-1.6, 1.6), pr.range(-0.7, 0.7), pr.range(0, TAU)]);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

  // ---- grain, vignette, fades and the death closes (in front of everything) ---------
  const ovU = {
    time: { value: 0 }, fade: { value: 0 }, vign: { value: 0.5 }, danger: { value: 0 }, low: { value: 0 }, close: { value: 0 },
    res: { value: new THREE.Vector2(400, 800) }, flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 0.95, 0.8) }, focus: { value: new THREE.Vector2(0.5, 0.65) }
  };
  const ovMat = new THREE.ShaderMaterial({
    uniforms: ovU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform float time, fade, vign, danger, low, close, flash; uniform vec2 res, focus; uniform vec3 flashCol; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p*vec2(443.897, 441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec2 q = (vUv-0.5)*vec2(1.0, 1.2);
        float v = smoothstep(0.3, 0.95, length(q)) * (vign + danger*0.4 + low*0.55);
        // a shadow closing in around the diver
        vec2 f = (vUv-focus)*vec2(res.x/res.y, 1.0);
        float shut = close > 0.0 ? smoothstep(1.2*(1.0-close) - 0.05, 1.2*(1.0-close) + 0.25, length(f)) : 0.0;
        float g = hash(floor(vUv*res/1.5) + fract(time*13.0)*17.0);
        float dark = clamp(v + fade + shut, 0.0, 1.0);
        float a = clamp(dark + 0.055, 0.0, 1.0);
        vec3 c = mix(vec3(g), vec3(0.008,0.012,0.02), dark / a);
        c = mix(c, flashCol, flash);
        a = max(a, flash);
        gl_FragColor = vec4(c, a);
      }`
  });
  const ovQuad = new THREE.Mesh(plane(2, 2), ovMat); ovQuad.frustumCulled = false; ovQuad.renderOrder = 1000;
  scene.add(ovQuad); disposables.push(ovMat);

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

  // ---- per-run state and event hooks -------------------------------------------------
  let time = 0, time_dt = 0.016, jawOpen = 0.04, vis = 0.3, kick = 0, camPush = 0, flipRot = 0, flash = 0;
  let death = null; // { cause, t }
  let shockT = 0;
  const st = { fade: 0 };
  R.flash = (v, rgb) => { flash = Math.max(flash, v); if (rgb) ovU.flashCol.value.set(rgb[0], rgb[1], rgb[2]); else ovU.flashCol.value.set(1, 0.95, 0.8); };
  R.push = v => { camPush = Math.max(camPush, v); };
  R.setFade = v => { st.fade = v; };
  R.onDeath = cause => {
    death = { cause, t: 0 };
    if (cause === 'jelly') { R.flash(0.85, [0.75, 0.95, 1]); R.burst(sim.diver.x, sim.diver.y, [0.6, 0.95, 1], 26, 4, 0.9, 0); }
  };
  R.onBreath = (x, y, big) => { R.burst(x, y, [1, 0.97, 0.85], big ? 34 : 24, 2.6, 1.1, 2.2); R.flash(0.08); };
  // letting go: a kick of bubbles, and the camera turns to look up the shaft
  R.onEscape = () => { for (let i = 0; i < 5; i++) bubble(sim.diver.x + (Math.random() - 0.5) * 0.5, sim.diver.y - 0.2 - i * 0.12, 0.12 + Math.random() * 0.14); R.burst(sim.diver.x, sim.diver.y - 0.3, [0.95, 0.95, 0.9], 10, 2.2, 0.7, 1.5); };
  R.onBank = () => { domes[0].pulse = 1; R.flash(0.16, [1, 0.92, 0.7]); };
  // a pocket claimed on the way down: it lights up as the diver passes through
  R.onCheckpoint = () => { for (const o of domes) if (o.n === sim.cp.n) o.pulse = 1.2; R.flash(0.12, [1, 0.95, 0.8]); R.burst(sim.diver.x, sim.diver.y + 0.3, [1, 0.96, 0.8], 24, 3, 1, 1.6); };
  R.onReveal = (x, y) => { R.burst(x, y, [1, 0.9, 0.6], 12, 1.8, 0.8, 0.4); };
  R.onShock = (x, y) => { R.flash(0.45, [0.7, 0.92, 1]); R.burst(x, y, [0.6, 0.95, 1], 22, 4, 0.9, 0); shockT = 0.5; };
  R.onSteal = (x, y) => { R.burst(x, y, [1, 0.8, 0.4], 26, 3.5, 1.1, -0.6); R.flash(0.18, [1, 0.7, 0.5]); };
  R.resetRun = () => { death = null; st.fade = 0; diver.visible = true; ovU.close.value = 0; camPush = 0; };
  R.snapCamera = () => { camY = cameraTarget(sim); };
  const _eye = new THREE.Vector3();
  function cameraTarget(S) {
    const d = S.diver;
    if (S.state === GS.READY && S.cp.surface) return d.y + viewH * 0.1; // the surface sits below the title
    if (S.state === GS.READY) return d.y - viewH * 0.16; // a saved checkpoint: the diver between the title and the hint
    if (S.state === GS.POCKET || S.state === GS.BANKING) return d.y - viewH * 0.14; // the next dive's treasure in view
    if (S.state === GS.ESCAPING) return d.y + viewH * 0.06; // home is up there; the chase stays in view below
    return d.y - viewH * 0.2; // diving: the diver rides in the upper third, you see what is coming
  }

  R.render = function (dt, S) {
    time += dt; time_dt = Math.max(1e-3, dt); frame++;
    const d = S.diver, m = S.mon, a = m.attack, state = S.state, playing = S.active();
    const idle = state === GS.READY || state === GS.POCKET || state === GS.BANKING;
    const o2 = clamp(S.o2 / CFG.O2.max, 0, 1), grace = S.grace >= 0;
    const depthM = S.depthM();
    if (death) death.t += dt;

    // camera
    camY = damp(camY, cameraTarget(S), state === GS.READY ? 2.5 : state === GS.ESCAPING ? 4 : 6, dt);
    camPush = Math.max(0, camPush - dt * 1.5);
    camera.position.set(0, camY, dist * (1 - camPush * 0.04));
    bgU.camY.value = camY; bgU.time.value = time;
    waterColor(camY, fog.color);
    renderer.setClearColor(fog.color, 1);
    const bio = clamp((depthM - 300) / 400, 0, 1);
    bgU.bio.value = bio; pU.bio.value = bio;

    // endless backdrop
    for (const s of scrollers) {
      const h = viewH * (dist - s.z) / dist * s.extra;
      s.mesh.scale.y = h; s.mesh.position.y = camY;
      s.t.repeat.y = h / s.tileH; s.t.offset.y = (camY - h / 2) / s.tileH;
    }
    surfGroup.visible = camY > -viewH;

    // the world, from pools
    const W = S.world;
    rocks.sync(W.rocks, S); treasures.sync(W.treasures, S); jellies.sync(W.jellies, S); ventPool.sync(W.vents, S);
    // the claimed checkpoint glows; the next pocket below waits, dim, until it is reached
    const P = W.pockets, n0 = S.cp.n;
    drawDome(domes[0], P[n0], 1);
    drawDome(domes[1], P[n0 + 1], 0.45);
    drawDome(domes[2], n0 > 0 ? P[n0 - 1] : null, 0.55);

    // ---- diver
    diver.position.x = d.x; diver.position.y = d.y + (idle ? Math.sin(time * 1.6) * 0.08 : 0);
    // head down while diving (and gliding to the next pocket), head up while escaping or resting
    const down = state === GS.DIVING || (death && death.cause !== 'oxygen' && d.vy < 0);
    let wantRot = (down ? Math.PI : 0) + (down ? -1 : 1) * d.vx * 0.05;
    shockT = Math.max(0, shockT - dt);
    if (d.stun > 0) wantRot += Math.sin(time * 38) * 0.3 * (d.stun / CFG.SHOCK.stun);
    if (death && death.cause === 'jelly') wantRot += Math.sin(time * 40) * 0.25 * Math.max(0, 1 - death.t * 1.5);
    if (death && death.cause === 'oxygen') wantRot = Math.PI * 0.55 + Math.sin(time * 0.8) * 0.1;
    flipRot = damp(flipRot, wantRot, 9, dt);
    diverMesh.rotation.z = flipRot;
    const breathK = S.breathT > 0 ? Math.sin((0.9 - S.breathT) / 0.9 * Math.PI) : 0;
    diverMesh.scale.setScalar(1 + breathK * 0.14);
    const kickRate = idle ? 2.5 : death ? (death.cause === 'oxygen' ? 0.6 : 0) : d.stun > 0 ? 0 : state === GS.ESCAPING ? lerp(6, 9, o2) : lerp(4.5, 7, o2);
    kick += dt * kickRate;
    diverT.offset.x = (Math.floor(kick) % 4) * 0.25;
    // the lamp dims with the air; it flickers when the tank is empty
    let lampA = idle ? 0.42 : lerp(0.14, 0.46, Math.pow(o2, 0.7)) + 0.05 * Math.sin(time * 3);
    if (shockT > 0) lampA *= 0.5 + 0.5 * (Math.sin(time * 47) > 0 ? 1 : 0.1);
    if (grace) lampA *= 0.55 + 0.45 * (Math.sin(time * 23) > -0.3 ? 1 : 0.2);
    lampA += breathK * 0.25;
    if (death) lampA *= death.cause === 'oxygen' ? Math.max(0, 1 - death.t / 1.2) : Math.max(0, 1 - death.t * 2);
    lamp.material.opacity = lampA;
    lamp.scale.setScalar(lerp(2.0, 2.7, o2) + breathK * 0.6);
    ring.material.opacity = state === GS.READY || state === GS.POCKET ? 0.25 + 0.25 * Math.sin(time * 3) : Math.max(0, ring.material.opacity - dt * 2);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
    // exhaust: fewer bubbles as the air thins
    bubT0 -= dt;
    if (bubT0 <= 0 && (playing || idle)) {
      bubT0 = idle ? 0.7 : grace ? 1.6 : lerp(1.3, 0.3, o2);
      bubble(d.x + (Math.random() - 0.5) * 0.2, d.y + 0.3, 0.12 + Math.random() * 0.12 * (0.5 + o2));
    }
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt; b.s.position.y += dt * 1.8; b.s.position.x += Math.sin(time * 4 + b.life * 5) * dt * 0.3 + b.vx * dt;
      b.s.material.opacity = Math.min(1, b.life) * 0.7;
      if (b.life <= 0) b.s.visible = false;
    }
    if (death && death.cause === 'monster' && death.t > 0.25) diver.visible = false;

    // ---- the predator
    const hidden = m.hideT > 0 && (m.state === MS.STALKING || m.state === MS.HUNTING || m.state === MS.RECOVERING);
    const baseVis = { RESTING: 0.15, DORMANT: 0.22, STALKING: 0.5, HUNTING: 0.7, GUARDING: 0.75, APPROACHING: 0.8, ATTACKING: 1, RECOVERING: 0.55, PURSUING: m.pursuit > 0 ? 0.8 : 0.45 }[m.state] || 0.5;
    vis = damp(vis, hidden ? 0.12 : baseVis, hidden ? 0.8 : 1.5, dt);
    C.position.x = m.x; C.position.y = m.y + MON_DY;
    const breathe = Math.sin(time * (m.hunting ? 1.1 : 0.6));
    CI.scale.set(MON_SCALE * (1 + breathe * 0.012), MON_SCALE * (1 + breathe * 0.02), MON_SCALE);
    let tilt = clamp((d.x - m.x) * 0.025, -0.1, 0.1) * vis + clamp(-m.vx * 0.012, -0.08, 0.08);
    let jaw = (m.state === MS.APPROACHING || m.state === MS.GUARDING ? 0.3 : m.hunting ? 0.26 : 0.2) + breathe * 0.02;
    let glowBoost = 0;
    if (a) {
      const k = a.t / (a.dur[a.phase] || 1);
      if (a.type === 'lunge') {
        if (a.phase === 'anticipate') { jaw = 0.14; glowBoost = 0.4 * k; }
        else if (a.phase === 'telegraph') { jaw = lerp(0.2, 0.64, smooth(Math.min(1, k * 1.4))); glowBoost = 0.7 + 0.3 * Math.sin(time * 26); }
        else if (a.phase === 'execute') { jaw = k < 0.65 ? 0.66 : lerp(0.66, 0.0, (k - 0.65) / 0.35); glowBoost = 1; }
        else jaw = lerp(0.02, 0.3, k);
      } else if (a.type === 'sweep') { tilt += a.side * 0.12 * (a.phase === 'recover' ? 1 - k : 1); jaw = 0.32; glowBoost = a.phase === 'telegraph' ? 0.5 : 0.25; }
      else if (a.type === 'suction') {
        jaw = a.phase === 'anticipate' ? 0.2 : a.phase === 'telegraph' ? lerp(0.25, 0.55, k) : a.phase === 'execute' ? 0.58 + 0.05 * Math.sin(time * 14) : lerp(0.5, 0.25, k);
        glowBoost = a.phase === 'execute' ? 0.6 : 0.35;
      } else if (a.type === 'steal') { tilt += a.side * 0.1; jaw = 0.22; glowBoost = a.phase === 'telegraph' ? 0.5 : 0.25; }
    }
    if (death && death.cause === 'monster') jaw = death.t < 0.12 ? 0.6 : 0;
    jawOpen = damp(jawOpen, jaw, (a && a.type === 'lunge' && a.phase === 'execute') || death ? 30 : 8, dt);
    jawL.rotation.z = jawOpen; jawR.rotation.z = -jawOpen;
    C.rotation.z = damp(C.rotation.z, tilt, 3, dt);
    const bright = lerp(0.38, 1.0, vis);
    for (const mm of creatureMats) mm.color.setScalar(bright);
    bodyMat.color.setScalar(bright * 0.9);
    // the eye: opens with interest, follows the diver
    const open = m.eye;
    lid.scale.set(1, clamp(1 - open * 1.08, 0, 1), 1);
    lidLine.material.opacity = open < 0.15 ? 0.5 : 0;
    eyeRingMat.opacity = clamp(open * 1.5, 0, 1) * (0.75 + 0.25 * glowBoost);
    _eye.set(eye.position.x, eye.position.y, 0); CI.localToWorld(_eye);
    const ex = d.x - _eye.x, ey = d.y - _eye.y, el = Math.hypot(ex, ey) || 1;
    pupil.position.x = damp(pupil.position.x, (ex / el) * 0.42 * open, 6, dt);
    pupil.position.y = damp(pupil.position.y, (ey / el) * 0.42 * open, 6, dt);
    pupil.scale.setScalar((1 - glowBoost * 0.35) * (m.hunting ? 0.8 : 1));
    eyeGlow.material.opacity = clamp(open * 0.45 + glowBoost * 0.5, 0, 1);
    eyeGlow.scale.setScalar(5 + glowBoost * 3);
    tear.material.opacity = m.hunting ? 0.55 + 0.25 * Math.sin(time * 2) : 0;
    // its light reaches up even when it is out of view
    const eyeScr = _v.copy(_eye).project(camera);
    bgU.eyeUv.value.set(eyeScr.x * 0.5 + 0.5, eyeScr.y * 0.5 + 0.5);
    bgU.eyeGlow.value = damp(bgU.eyeGlow.value, hidden ? 0.05 : open * (0.35 + 0.65 * vis) + glowBoost * 0.6, 3, dt);
    const gap = d.y - m.y;
    const threat = m.state === MS.DORMANT || m.state === MS.RESTING ? 0 : clamp(1 - (gap - 3) / 18, 0, 1) * (a ? 1 : m.state === MS.APPROACHING ? 0.85 : m.hunting ? 0.7 : 0.45);
    R.threat = threat;
    bgU.dread.value = damp(bgU.dread.value, (m.hunting ? 0.35 : 0) + (a ? 0.2 : 0), 1, dt);
    ovU.danger.value = damp(ovU.danger.value, threat, 3, dt);

    // attack visuals
    if (a && a.type === 'sweep') {
      const edge = a.side * (CFG.HALF_W + 3);
      tendril.visible = true;
      tendril.position.set(a.front, d.y + Math.sin(time * 6) * 0.08, 0.7);
      tendril.scale.x = a.side;
      // the band marks the water it will take, from the reach to its wall
      const x0 = a.reach, L = Math.abs(edge - x0);
      band.position.set((edge + x0) / 2, camY, 0.65); band.scale.set(L * a.side, viewH * 1.1, 1);
      const bt = a.phase === 'telegraph' ? smooth(a.t / a.dur.telegraph) * 0.42 : a.phase === 'execute' || a.phase === 'hold' ? 0.42 : a.phase === 'recover' ? 0.42 * (1 - a.t / a.dur.recover) : 0.1 * (a.t / a.dur.anticipate);
      band.material.opacity = bt;
      reachLine.position.set(x0, d.y, 0.66); reachLine.scale.y = viewH * 0.7;
      reachLine.material.opacity = a.phase === 'recover' ? Math.max(0, 0.7 * (1 - a.t / a.dur.recover)) : a.phase === 'anticipate' ? 0.3 * (a.t / a.dur.anticipate) : 0.55 + 0.25 * Math.sin(time * 14);
      tipGlow.position.set(a.front + a.side * 0.5, d.y, 0.72); tipGlow.material.opacity = 0.55;
    } else if (a && a.type === 'steal') {
      // a tendril snakes in from its side toward the ring; the ring is where it will close
      const base = a.side * (CFG.HALF_W + 2.5), tipX = lerp(base, a.gx + a.side * 0.2, a.tip);
      tendril.visible = a.tip > 0.02;
      tendril.position.set(tipX, a.gy + Math.sin(time * 7) * 0.1, 0.7);
      tendril.scale.x = a.side;
      tipGlow.position.set(tipX - a.side * 0.3, a.gy, 0.72); tipGlow.material.opacity = 0.35 + 0.3 * a.tip;
      band.material.opacity = Math.max(0, band.material.opacity - dt * 3); reachLine.material.opacity = Math.max(0, reachLine.material.opacity - dt * 3);
    } else {
      tendril.visible = false; band.material.opacity = Math.max(0, band.material.opacity - dt * 3);
      reachLine.material.opacity = Math.max(0, reachLine.material.opacity - dt * 3); tipGlow.material.opacity = Math.max(0, tipGlow.material.opacity - dt * 3);
    }
    if (a && a.type === 'lunge' && (a.phase === 'telegraph' || a.phase === 'execute') && a.targetX != null) {
      const top = d.y + 2.2, bot = m.y;
      strike.position.set(a.targetX, (top + bot) / 2, 0.2);
      strike.scale.set(Math.max(1, top - bot), CFG.M.jaw * 2, 1);
      strikeT.offset.x -= dt * 1.6;
      strike.material.opacity = a.phase === 'telegraph' ? 0.16 + 0.3 * smooth(a.t / a.dur.telegraph) : 0.34;
    } else if (a && a.type === 'suction' && a.phase !== 'anticipate') {
      const top = m.y + 7, bot = m.y;
      strike.position.set(a.cx, (top + bot) / 2, 0.2);
      strike.scale.set(7, CFG.M.suckHalf * 2, 1);
      strikeT.offset.x += dt * (a.phase === 'execute' ? 2.4 : 0.8);
      strike.material.opacity = a.phase === 'telegraph' ? 0.12 + 0.2 * smooth(a.t / a.dur.telegraph) : a.phase === 'execute' ? 0.36 : Math.max(0, 0.36 * (1 - a.t / a.dur.recover));
    } else strike.material.opacity = Math.max(0, strike.material.opacity - dt * 3);
    if (a && a.type === 'steal' && a.phase !== 'recover') {
      const k = a.t / (a.dur[a.phase] || 1);
      grabRing.position.set(a.gx, a.gy, 0.74);
      const rs = CFG.STEAL.r / 0.95 * (a.phase === 'anticipate' ? 1.4 - 0.4 * k : a.phase === 'execute' ? 1 - 0.35 * k : 1);
      grabRing.scale.setScalar(rs);
      grabRing.material.opacity = a.phase === 'anticipate' ? 0.25 * k : a.phase === 'telegraph' ? 0.5 + 0.3 * Math.sin(time * 16) : 0.9;
      grabGlow.position.set(a.gx, a.gy, 0.73); grabGlow.scale.setScalar(2.6 * rs); grabGlow.material.opacity = grabRing.material.opacity * 0.5;
    } else { grabRing.material.opacity = Math.max(0, grabRing.material.opacity - dt * 4); grabGlow.material.opacity = Math.max(0, grabGlow.material.opacity - dt * 4); }
    // the inflow toward the mouth, from both sides
    const pull = a && a.type === 'suction' ? S.flow.pull : 0;
    const cxF = a && a.type === 'suction' ? a.cx : 0;
    for (const [mesh, side] of [[flowL, -1], [flowR, 1]]) {
      const x1 = side * 8, w = Math.abs(x1 - cxF);
      mesh.position.set((x1 + cxF) / 2, d.y, 1.2); mesh.scale.set(w, viewH * 0.6, 1);
      mesh.material.opacity = damp(mesh.material.opacity, pull * 0.32, 6, dt);
    }
    streakT.offset.x += dt * 0.6 * pull;

    // marine snow: drift, lean with currents, flee the predator, pulled by its mouth
    const fx = S.flow.x * 0.5;
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      let x = pPos[k], y = pPos[k + 1];
      const sd = pSeed[i];
      let vx = Math.sin(time * 0.3 + sd * 20) * 0.12 + fx * (0.6 + sd * 0.6);
      let vy = 0.06 + Math.cos(time * 0.25 + sd * 13) * 0.08;
      if (m.state !== MS.DORMANT && m.state !== MS.RESTING && !hidden) {
        const dx = x - m.x, dy = y - (m.y - 5), r2 = dx * dx + dy * dy;
        if (r2 < 90) { const f = (1 - r2 / 90) * 2.0 * vis; const r = Math.sqrt(r2) || 1; vx += dx / r * f; vy += dy / r * f; }
      }
      if (a && a.type === 'lunge' && a.phase === 'telegraph' && a.targetX != null && y < d.y + 2 && y > m.y) {
        const dx = a.targetX - x; if (Math.abs(dx) < 4) { vx += dx * 1.2; vy += 1.5; }
      }
      if (pull > 0 && Math.abs(y - d.y) < viewH * 0.35) { const dx = cxF - x; vx += sign(dx) * pull * 3.2 / (1 + Math.abs(dx) * 0.3); vy -= pull * 0.6 * (y > m.y ? 1 : 0); }
      pVel[i * 2] = damp(pVel[i * 2], vx, 2, dt); pVel[i * 2 + 1] = damp(pVel[i * 2 + 1], vy, 2, dt);
      x += pVel[i * 2] * dt; y += pVel[i * 2 + 1] * dt;
      const half = viewH * 0.7;
      if (y > camY + half) y -= half * 2; else if (y < camY - half) y += half * 2;
      if (x > 9) x -= 18; else if (x < -9) x += 18;
      pPos[k] = x; pPos[k + 1] = y;
    }
    pGeo.attributes.position.needsUpdate = true;
    pU.time.value = time;
    pU.warm.value = clamp(1 + camY / 140, 0.15, 1);

    for (let i = 0; i < NB; i++) {
      if (bLife[i] <= 0) continue;
      bLife[i] -= dt;
      bPos[i * 3] += bVel[i * 2] * dt; bPos[i * 3 + 1] += bVel[i * 2 + 1] * dt;
      bVel[i * 2] *= Math.exp(-3 * dt); bVel[i * 2 + 1] = bVel[i * 2 + 1] * Math.exp(-3 * dt) + bRise[i] * dt;
    }
    bGeo.attributes.position.needsUpdate = true; bGeo.attributes.life.needsUpdate = true; bGeo.attributes.color.needsUpdate = true; bGeo.attributes.size.needsUpdate = true;

    // fish: schools cross the column and scatter from the predator
    for (let si = 0; si < schools.length; si++) {
      const sc = schools[si];
      const dcx = sc.x - m.x, dcy = sc.y - (m.y - 4);
      const close = m.state !== MS.DORMANT && m.state !== MS.RESTING && !hidden && Math.hypot(dcx, dcy) < 14;
      sc.flee = damp(sc.flee, close ? 1 : 0, 2, dt);
      sc.x += sc.dir * sc.speed * dt * (1 + sc.flee * 3);
      sc.y += sc.flee * sign(dcy || 1) * dt * 2.5;
      if (Math.abs(sc.x) > 14 || Math.abs(sc.y - camY) > viewH * 1.2) { sc.dir = Math.random() < 0.5 ? 1 : -1; sc.x = -sc.dir * 12; sc.y = camY + (Math.random() - 0.2) * viewH * 0.8; sc.speed = 0.9 + Math.random() * 1.2; }
      const thin = depthM > 900 ? 0.4 : 1; // fewer fish in the abyss
      for (let f = 0; f < 12; f++) {
        const i = si * 12 + f, o = fishOff[i];
        _v.set(sc.x + o[0] * (1 + sc.flee), sc.y + o[1] * (1 + sc.flee) + Math.sin(time * 3 + o[2]) * 0.08, 0);
        if (f / 12 > thin) _v.y += 1000;
        _e.set(0, sc.dir > 0 ? Math.PI : 0, Math.sin(time * 6 + o[2]) * 0.1);
        _q.setFromEuler(_e);
        _m4.compose(_v, _q, _s);
        fishMesh.setMatrixAt(i, _m4);
      }
    }
    fishMesh.instanceMatrix.needsUpdate = true;

    signGlow.material.opacity = 0.3 + 0.08 * Math.sin(time * 2.1);

    // oxygen: the vignette tightens a little as the tank empties
    ovU.low.value = damp(ovU.low.value, playing ? clamp((0.3 - o2) / 0.3, 0, 1) * (grace ? 1.3 : 0.8) : 0, 2, dt);
    // deaths: short and distinct
    let fadeT = st.fade;
    if (death) {
      const t = death.t;
      if (death.cause === 'jelly') fadeT = Math.max(fadeT, clamp((t - 0.18) / 0.4, 0, 1) * 0.88);
      else if (death.cause === 'monster') { ovU.close.value = clamp(t / 0.8, 0, 1); fadeT = Math.max(fadeT, clamp((t - 0.7) / 0.5, 0, 1) * 0.8); }
      else fadeT = Math.max(fadeT, clamp(t / 1.5, 0, 1) * 0.9);
      const sc = R.worldToScreen(d.x, d.y, {});
      ovU.focus.value.set(sc.x / ctx.width, 1 - sc.y / ctx.height);
    }
    flash = Math.max(0, flash - dt * 2.5);
    ovU.flash.value = flash * 0.55;
    ovU.time.value = time;
    ovU.fade.value = damp(ovU.fade.value, fadeT, death && death.cause === 'jelly' ? 9 : 4, dt);
    renderer.render(scene, camera);
  };

  R.dispose = function () {
    for (const x of disposables) { try { x.dispose(); } catch (e) { } }
    try { renderer.dispose(); } catch (e) { }
  };
  return R;
}

// ---- 09_game.js ----
// =====================================================================
// GREED — the Bit: input, minimal HUD, run flow, feedback, persistence,
// records and local playtest metrics.
// =====================================================================
const SAVE_KEY = 'greed.v4';
const RECORD = { free: 'banked', daily: 'daily_banked' };
const fmt = n => Math.round(n).toLocaleString('en-US');
const CAUSE_TEXT = { jelly: 'STUNG BY A DEATH JELLY', monster: 'TAKEN BY THE DEEP', oxygen: 'OUT OF AIR' };
const O2_SEGS = 10;
const LIFE_ON = '◆', LIFE_OFF = '◇';
const lifeMarks = n => LIFE_ON.repeat(Math.max(0, n)) + LIFE_OFF.repeat(Math.max(0, CFG.LIVES - n));

window.plethoraBit = {
  meta: { title: 'GREED', runtime: 'plethora-bit@2', tags: ['arcade', 'one-touch', 'risk', 'push-your-luck', 'underwater', '3d'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    const area = () => ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };

    // ---- PersistenceManager: profile (lifetime), the expedition in progress per mode, metrics ----
    const blankMetrics = () => ({ expeditions: 0, timeS: 0, deaths: { jelly: 0, monster: 0, oxygen: 0 }, dives: 0, banks: 0, lost: 0, vents: 0, shocks: 0, steals: 0, attacks: 0, dodges: 0, abandons: 0, restarts: 0, quickRestarts: 0, gapS: 0 });
    const blankProfile = () => ({ best: 0, deepest: 0, deepestCp: 0, totalBanked: 0, treasures: 0, dodges: 0, rare: 0, bestClean: 0, expeditions: 0, milestones: [], found: { pearl: 0, relic: 0, abyssal: 0, trove: 0, cache: 0 } });
    const defaults = () => ({ v: 4, profile: blankProfile(), exp: { free: null, daily: null }, daily: { day: '', best: 0 }, metrics: blankMetrics() });
    let save = defaults();
    const num0 = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0);
    try {
      const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null;
      const old = !s && caps.storage && ctx.storage ? ctx.storage.get('greed.v3') : null;
      if (s && typeof s === 'object' && s.v === 4) {
        const d = defaults(), p = s.profile || {};
        for (const k of Object.keys(d.profile)) if (typeof d.profile[k] === 'number') d.profile[k] = num0(p[k]);
        if (Array.isArray(p.milestones)) d.profile.milestones = p.milestones.filter(z => z >= 0 && z < CFG.ZONES.length);
        if (p.found) for (const k of Object.keys(d.profile.found)) d.profile.found[k] = num0(p.found[k]);
        if (s.exp) { d.exp.free = restoreExpedition(s.exp.free); d.exp.daily = restoreExpedition(s.exp.daily); }
        if (s.daily && typeof s.daily.day === 'string') d.daily = { day: s.daily.day, best: num0(s.daily.best) };
        d.metrics = Object.assign(blankMetrics(), s.metrics || {}); d.metrics.deaths = Object.assign(blankMetrics().deaths, (s.metrics || {}).deaths || {});
        save = d;
      } else if (old && typeof old === 'object') {
        // from the single-run version: keep the records
        save.profile.best = num0(old.best); save.profile.deepest = num0(old.deepest);
      }
    } catch (e) { save = defaults(); }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const todayKey = () => { const t = new Date(); return t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(); };
    // a daily expedition belongs to its day
    if (save.exp.daily && save.exp.daily.day !== todayKey()) save.exp.daily = null;
    for (const m of ['free', 'daily']) if (save.exp[m] && save.exp[m].over) save.exp[m] = null;

    // ---- surfaces ------------------------------------------------------------------
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
    const ui = ctx.createRoot({ className: 'greed', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `
<style>
.greed{font-family:'Bebas Neue','Oswald','Arial Narrow',sans-serif;color:#efe6c0;-webkit-user-select:none;user-select:none;pointer-events:none}
.greed .g-score{position:absolute;left:0;right:0;text-align:center;font-size:26px;letter-spacing:.16em;text-indent:.16em;line-height:1;transition:opacity .4s;text-shadow:0 1px 10px rgba(0,0,0,.35);font-variant-numeric:tabular-nums}
.greed .g-score.pulse{animation:gpulse .32s ease-out}
@keyframes gpulse{0%{transform:scale(1)}35%{transform:scale(1.14);color:#fff2c4}100%{transform:scale(1)}}
.greed .g-mult{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.3em;text-indent:.3em;color:rgba(242,224,160,.8);transition:opacity .35s}
.greed .g-o2{position:absolute;width:3px;display:flex;flex-direction:column-reverse;gap:3px;transition:opacity .5s}
.greed .g-o2 i{flex:1;border-radius:1px;background:rgba(239,226,176,.78);transition:background .25s,opacity .25s}
.greed .g-o2 i.off{background:rgba(239,226,176,.12)}
.greed .g-o2.low i:not(.off){background:rgba(214,164,110,.85)}
.greed .g-o2.crit{animation:gcrit .5s steps(2) infinite}
.greed .g-o2 b{position:absolute;left:-4px;width:11px;height:2px;background:rgba(250,214,150,.9);border-radius:1px;transition:bottom .2s linear,opacity .3s;opacity:0}
.greed .g-o2.warn b{background:#ffb48a;box-shadow:0 0 6px rgba(255,160,110,.8)}
.greed .g-up{position:absolute;width:20px;text-align:center;font-size:13px;color:#ffc79a;letter-spacing:0;transition:opacity .3s}
.greed .g-sub{position:absolute;left:0;right:0;text-align:center;font-size:12px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.55);transition:opacity .4s}
.greed .g-score.bank{color:#f6d57a}
.greed .g-fly{position:absolute;left:0;right:0;text-align:center;font-size:20px;letter-spacing:.14em;color:#f6d57a;opacity:0;pointer-events:none}
.greed .g-fly.go{animation:gfly 1.1s ease-out}
@keyframes gfly{0%{opacity:0;transform:translateY(8px)}20%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}
.greed .g-fly.lost{color:#e79b7d}
@keyframes gcrit{50%{opacity:.25}}
.greed .g-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .6s}
.greed .g-title h1{margin:0;font-weight:400;font-size:84px;letter-spacing:.32em;text-indent:.32em;line-height:.9;color:#f2e7b8;text-shadow:0 2px 30px rgba(40,30,0,.25)}
.greed .g-tag{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:19px;letter-spacing:.02em;color:#2b3326;margin-top:6px}
.greed .g-hint{position:absolute;left:0;right:0;text-align:center;font-size:15px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.9);text-shadow:0 0 8px rgba(30,28,10,.55),0 1px 2px rgba(30,28,10,.5);transition:opacity .5s}
.greed .g-stats{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.22em;color:rgba(239,230,192,.55);transition:opacity .5s}
.greed .g-mode{pointer-events:auto;cursor:pointer;display:inline-block;padding:10px 14px;margin:0 2px;font-size:13px;letter-spacing:.26em;color:rgba(239,230,192,.45);background:none;border:0;font-family:inherit;-webkit-tap-highlight-color:transparent}
.greed .g-mode[aria-pressed=true]{color:#f2e0a0;text-decoration:underline;text-underline-offset:5px}
.greed .g-result{position:absolute;left:0;right:0;text-align:center;transition:opacity .5s}
.greed .g-k{font-size:12px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.5);margin-top:18px}
.greed .g-v{font-size:28px;letter-spacing:.14em;text-indent:.14em;color:#f2e7b8;line-height:1.1}
.greed .g-v.big{font-size:54px;letter-spacing:.1em;text-indent:.1em}
.greed .g-v.new{color:#f6d57a}
.greed .g-cause{font-size:15px;letter-spacing:.3em;text-indent:.3em;color:rgba(222,196,150,.85);margin-top:22px}
.greed .g-again{font-size:14px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.7);margin-top:34px;transition:opacity .3s}
.greed .g-break{position:absolute;left:0;right:0;text-align:center;font-size:12px;letter-spacing:.28em;text-indent:.28em;line-height:1.75;color:rgba(239,230,192,.72);transition:opacity .5s;text-shadow:0 1px 6px rgba(0,0,0,.4)}
.greed .g-break b{font-weight:400;color:#f6d57a}
.greed .g-break i{font-style:normal;color:rgba(239,230,192,.42);letter-spacing:.2em}
.greed .g-mile{position:absolute;left:0;right:0;text-align:center;transition:opacity .8s;text-shadow:0 1px 10px rgba(0,0,0,.45)}
.greed .g-mile div:first-child{font-size:30px;letter-spacing:.42em;text-indent:.42em;color:rgba(242,231,184,.92)}
.greed .g-mile div:last-child{font-size:12px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.6);margin-top:4px}
.greed .g-cp{position:absolute;left:0;right:0;text-align:center;font-size:12px;letter-spacing:.36em;text-indent:.36em;color:rgba(250,236,196,.8);transition:opacity .6s}
.greed .g-exp{font-size:13px;letter-spacing:.24em;text-indent:.24em;color:rgba(239,230,192,.72);margin-bottom:6px}
.greed .g-lives{font-size:13px;letter-spacing:.5em;text-indent:.5em;color:#f2e0a0;margin-top:10px}
.greed .g-new{pointer-events:auto;cursor:pointer;display:inline-block;padding:10px 14px;font-size:12px;letter-spacing:.3em;color:rgba(239,230,192,.45);background:none;border:0;font-family:inherit;-webkit-tap-highlight-color:transparent}
.greed .g-new.armed{color:#e7a98a}
.greed .g-sl2{font-size:12px;letter-spacing:.24em;text-indent:.24em;color:rgba(239,230,192,.5);margin-top:12px}
.greed .hide{opacity:0}
.greed .gone{display:none}
</style>
<div class="g-score hide" aria-live="off">0</div>
<div class="g-mult hide"></div>
<div class="g-sub hide">BANKED</div>
<div class="g-break hide"></div>
<div class="g-cp hide"></div>
<div class="g-mile hide"><div></div><div></div></div>
<div class="g-fly"></div>
<div class="g-o2 hide" aria-hidden="true">${'<i></i>'.repeat(O2_SEGS)}<b></b></div>
<div class="g-up hide" aria-hidden="true">▲</div>
<div class="g-title"><h1>GREED</h1><div class="g-tag">The more you want, the deeper you go.</div></div>
<div class="g-hint hide">HOLD TO DIVE · LET GO TO ESCAPE</div>
<div class="g-stats hide"><div class="g-exp"></div><div class="g-statline"></div><div><button class="g-new gone">NEW EXPEDITION</button></div><div class="g-modes"><button class="g-mode" data-mode="free" aria-pressed="true">THE ABYSS</button><button class="g-mode" data-mode="daily" aria-pressed="false">TODAY'S ABYSS</button></div></div>
<div class="g-result hide gone">
  <div class="g-k g-rh" style="margin-top:0">EXPEDITION OVER</div><div class="g-v big g-rs"></div>
  <div class="g-k">DEEPEST CHECKPOINT</div><div class="g-v g-rd"></div>
  <div class="g-k">PERSONAL BEST</div><div class="g-v g-rb"></div>
  <div class="g-sl2 g-rx"></div>
  <div class="g-cause"></div>
  <div class="g-again">HOLD FOR A NEW EXPEDITION</div>
</div>
<div class="g-result g-down hide gone">
  <div class="g-cause g-dc" style="margin-top:0"></div>
  <div class="g-v g-dl" style="margin-top:12px;color:#e79b7d"></div>
  <div class="g-lives g-dv"></div>
  <div class="g-sl2 g-db"></div>
  <div class="g-again g-da"></div>
</div>`;
    const $ = s => ui.querySelector(s);
    const H = {
      score: $('.g-score'), mult: $('.g-mult'), o2: $('.g-o2'), segs: ui.querySelectorAll('.g-o2 i'), notch: $('.g-o2 b'), up: $('.g-up'), sub: $('.g-sub'), fly: $('.g-fly'), title: $('.g-title'), hint: $('.g-hint'), stats: $('.g-stats'), statline: $('.g-statline'),
      result: $('.g-result'), rs: $('.g-rs'), rd: $('.g-rd'), rb: $('.g-rb'), rx: $('.g-rx'), cause: $('.g-cause'), again: $('.g-again'), modes: ui.querySelectorAll('.g-mode'),
      brk: $('.g-break'), cp: $('.g-cp'), mile: $('.g-mile'), exp: $('.g-exp'), newBtn: $('.g-new'),
      down: $('.g-down'), dc: $('.g-dc'), dl: $('.g-dl'), dv: $('.g-dv'), db: $('.g-db'), da: $('.g-da')
    };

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
    // the durable best is the accepted record standing; the device save is only a fallback
    const cloudBest = { free: null, daily: null };
    const PERIOD = { free: 'all_time', daily: 'daily' };
    function readStanding(m) {
      if (!scoreTrack || !scoreTrack.rank) return;
      Promise.resolve().then(() => scoreTrack.rank(RECORD[m], { scope: 'global', period: PERIOD[m] }))
        .then(st => { if (destroyed || !st) return; const v = st.viewerRank && st.viewerRank.value; if (v != null && isFinite(v)) { cloudBest[m] = Math.max(cloudBest[m] || 0, +v); if (screen === 'title') showTitle(true); } })
        .catch(() => { }); // a failed read is not an empty board: keep what we have
    }
    const localBest = m => m === 'daily' ? (save.daily.day === todayKey() ? save.daily.best : 0) : save.profile.best;
    const bestFor = m => cloudBest[m] != null ? cloudBest[m] : localBest(m);
    let music = null;
    const startMusic = () => {
      if (music || !caps.backgroundMusic || !ctx.music) return;
      try { ctx.music.unlock(); music = ctx.music.play({ preset: 'drone', volume: 0.16, intensity: 0.15, fadeInMs: 3000, scale: 'minor' }); } catch (e) { music = null; }
    };

    // ---- ExpeditionManager (game side): load, start, continue, finish -----------------
    let mode = 'free', attempt = 0, lastEndAt = 0;
    const seedFor = m => (window.__GREED_DEV && window.__GREED_SEEDS && window.__GREED_SEEDS.length ? window.__GREED_SEEDS.shift() : m === 'daily' ? dailySeed() : (Math.random() * 4294967296) >>> 0);
    let run = {}, shownScore = -1, hudMode = '', screen = 'title'; // title | play | down | result
    // the sim is the source of truth; the save holds a copy written at each checkpoint, bank and death
    function storeExpedition() {
      const e = sim.exp;
      save.exp[mode] = e.over ? null : JSON.parse(JSON.stringify(e));
      persist();
    }
    function loadExpedition(fresh) {
      const saved = !fresh && save.exp[mode] ? restoreExpedition(JSON.parse(JSON.stringify(save.exp[mode]))) : null;
      sim.reset(saved ? saved.seed : seedFor(mode), mode, saved);
      if (!saved) { sim.exp.day = mode === 'daily' ? todayKey() : ''; }
      R.resetRun(); R.snapCamera();
      run = { lockUntil: 0, submitted: false, finished: false, slow: 0, newBest: false, multT: 0, brkT: 0, mileT: 0, cpT: 0 };
      if (scoreTrack) try { scoreTrack.reset(); if (sim.exp.banked > 0) scoreTrack.set(sim.exp.banked); } catch (e) { }
      shownScore = -1; hudMode = ''; setScore(0);
    }
    const inProgress = () => sim.exp.dives > 0 && !sim.exp.over;
    loadExpedition(false);

    // ---- layout --------------------------------------------------------------------
    function layout() {
      const a = area(), h = ctx.height;
      R.layout(ctx.width, ctx.height);
      H.score.style.top = (a.top + 14) + 'px';
      H.mult.style.top = (a.top + 44) + 'px';
      H.sub.style.top = (a.top + 44) + 'px';
      H.fly.style.top = (a.top + 40) + 'px';
      H.brk.style.top = Math.round(Math.max(a.top + 96, h * 0.52)) + 'px';
      H.cp.style.top = (a.top + 64) + 'px';
      H.mile.style.top = Math.round(h * 0.3) + 'px';
      const gh = Math.round(h * 0.26);
      H.o2.style.left = (a.left + 12) + 'px';
      H.o2.style.top = Math.round(a.top + (h - a.top - a.bottom) * 0.5 - gh / 2) + 'px';
      H.o2.style.height = gh + 'px';
      H.up.style.left = (a.left + 2) + 'px';
      H.up.style.top = Math.round(a.top + (h - a.top - a.bottom) * 0.5 - gh / 2 - 24) + 'px';
      H.title.style.top = Math.max(a.top + 40, h * 0.13) + 'px';
      H.title.querySelector('h1').style.fontSize = Math.min(84, ctx.width * 0.2) + 'px';
      H.hint.style.top = Math.min(h * 0.74, h - a.bottom - 92) + 'px';
      if (screen === 'title') placeHint();
      H.hint.style.fontSize = (ctx.width < 360 ? 13 : 15) + 'px';
      H.stats.style.bottom = (a.bottom + 10) + 'px';
      H.result.style.top = Math.max(a.top + 50, h * 0.22) + 'px';
      H.down.style.top = Math.max(a.top + 60, h * 0.3) + 'px';
      R.snapCamera();
    }
    ctx.onResize(layout, { immediate: true });

    function showTitle(on) {
      H.title.classList.toggle('hide', !on);
      H.hint.classList.toggle('hide', !on);
      H.stats.classList.toggle('hide', !on);
      if (on) {
        const parts = [];
        const best = bestFor(mode);
        if (best > 0) parts.push((mode === 'daily' ? 'TODAY ' : 'BEST ') + fmt(best));
        if (save.profile.deepestCp > 0) parts.push('DEEPEST ' + Math.round(save.profile.deepestCp) + ' M');
        H.statline.textContent = parts.join('  ·  ');
        const e = sim.exp, cont = inProgress();
        H.exp.textContent = cont ? 'EXPEDITION  ' + fmt(e.banked) + '  ·  ' + Math.round(e.cpM) + ' M  ·  ' + lifeMarks(e.lives) : '';
        H.exp.classList.toggle('gone', !cont);
        H.newBtn.classList.toggle('gone', !cont);
        H.newBtn.classList.remove('armed'); H.newBtn.textContent = 'NEW EXPEDITION'; newArmed = 0;
        H.hint.textContent = cont ? 'HOLD TO CONTINUE · LET GO TO ESCAPE' : 'HOLD TO DIVE · LET GO TO ESCAPE';
        placeHint();
      }
    }
    // the hint sits just above the stats block, however tall it is
    function placeHint() {
      const st = H.stats.getBoundingClientRect(), r = ui.getBoundingClientRect ? ui.getBoundingClientRect() : { top: 0 };
      if (st.height > 0) H.hint.style.top = Math.round(Math.min(ctx.height * 0.74, st.top - r.top - 44)) + 'px';
    }
    // abandoning an expedition takes two deliberate taps; its banked score still counts
    let newArmed = 0;
    ctx.listen(H.newBtn, 'pointerdown', e => e.stopPropagation());
    ctx.listen(H.newBtn, 'click', e => {
      e.stopPropagation(); audio.unlock();
      if (screen !== 'title' || !inProgress()) return;
      const now = performance.now();
      if (!newArmed || now - newArmed > 3000) { newArmed = now; H.newBtn.classList.add('armed'); H.newBtn.textContent = 'TAP AGAIN TO END IT'; return; }
      newArmed = 0;
      finalize('abandon');
      save.metrics.abandons++;
      loadExpedition(true); showTitle(true);
    });
    function showHud(on) { H.score.classList.toggle('hide', !on); H.o2.classList.toggle('hide', !on); if (!on) { H.mult.classList.add('hide'); H.sub.classList.add('hide'); H.up.classList.add('hide'); H.brk.classList.add('hide'); H.cp.classList.add('hide'); } }
    function setMode(m) {
      if (screen === 'play' || mode === m) return;
      mode = m;
      H.modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'));
      if (save.exp.daily && save.exp.daily.day !== todayKey()) save.exp.daily = null;
      loadExpedition(false);
      screen = 'title'; showResult(false); showTitle(true);
      readStanding(m);
    }
    H.modes.forEach(b => ctx.listen(b, 'click', e => { e.stopPropagation(); audio.unlock(); setMode(b.dataset.mode); }));
    H.modes.forEach(b => ctx.listen(b, 'pointerdown', e => e.stopPropagation()));

    // ---- start / continue / retry ---------------------------------------------------------
    function enterPlay() {
      audio.unlock(); startMusic(); audio.start();
      screen = 'play';
      showTitle(false); showResult(false); showDown(false); showHud(true);
      attempt++;
      if (lastEndAt) { const gap = (performance.now() - lastEndAt) / 1000; save.metrics.restarts++; save.metrics.gapS += gap; if (gap < 4) save.metrics.quickRestarts++; lastEndAt = 0; }
      try { ctx.platform.start({ mode, attempt }); } catch (e) { }
    }
    function dive() {
      if (!sim.beginDive()) return false;
      haptic('light');
      try { ctx.platform.interact({ type: 'dive' }); } catch (e) { }
      return true;
    }
    function beginRun() {
      if (screen === 'result') { if (performance.now() < run.lockUntil) return false; loadExpedition(true); }
      if (screen === 'down') {
        if (performance.now() < run.lockUntil) return false;
        if (!sim.respawn()) return false;
        R.resetRun(); R.snapCamera();
        enterPlay();
        return dive();
      }
      if (sim.state !== GS.READY) return false;
      enterPlay();
      return dive();
    }

    // ---- input: hold anywhere to dive, let go to escape; drag sideways to steer -------
    // A press only ever starts a dive from the pocket: one made during the escape steers
    // and never dives on its own when the pocket is reached (no stuck input).
    let ptr = null, armed = false, anchorX = 0, anchorTx = 0, keyAxis = 0, keyHold = false;
    const GAIN = 1.35;
    function anchor(clientX) { anchorX = clientX; anchorTx = sim.diver.tx - sim.diver.nudge; }
    function steerTo(clientX) {
      const upp = R.unitsPerPx() * GAIN;
      let tx = anchorTx + (clientX - anchorX) * upp;
      // re-anchor at the walls so reversing responds at once
      if (tx > CFG.HALF_W) { tx = CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      if (tx < -CFG.HALF_W) { tx = -CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      sim.steer(tx);
    }
    function press() {
      // the first touch of a run, or a dive from a safe pocket
      if (screen !== 'play') return beginRun();
      if (sim.state === GS.POCKET) { dive(); return true; }
      return false;
    }
    function letGo() { if (sim.state === GS.DIVING) sim.escape(); }
    const local = e => { const r = canvas.getBoundingClientRect(); return e.clientX - r.left; };
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (ptr != null) return; // a second finger never does anything
      if ((screen === 'result' || screen === 'down') && performance.now() < run.lockUntil) return;
      ptr = e.pointerId;
      // pressed in the pocket (or while banking): this hold is a dive
      armed = screen !== 'play' || sim.state === GS.POCKET || sim.state === GS.BANKING;
      if (screen === 'title' && sim.state !== GS.READY) armed = false;
      if (armed && (screen !== 'play' || sim.state === GS.POCKET)) { press(); armed = false; }
      anchor(local(e));
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    }, { passive: false });
    ctx.listen(canvas, 'pointermove', e => { if (e.pointerId === ptr && sim.isPlaying()) steerTo(local(e)); });
    // lifting the finger (or losing it to the system) is always a release
    const up = e => { if (e.pointerId !== ptr) return; ptr = null; armed = false; letGo(); };
    ctx.listen(canvas, 'pointerup', up);
    ctx.listen(canvas, 'pointercancel', up);
    ctx.listen(canvas, 'lostpointercapture', up);
    ctx.listen(window, 'blur', () => { if (ptr != null) { ptr = null; armed = false; letGo(); } keyHold = false; keyAxis = 0; });
    ctx.listen(canvas, 'contextmenu', e => e.preventDefault());
    ctx.listen(window, 'keydown', e => {
      const k = e.key;
      if (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') {
        if (e.preventDefault) e.preventDefault();
        if (e.repeat || keyHold) return;
        keyHold = true;
        if (screen === 'play' && sim.state === GS.BANKING) armed = true; else press();
        return;
      }
      if (e.repeat) return;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyAxis = -1;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keyAxis = 1;
      if (k === 'm' || k === 'M') { audio.setMuted(!audio.muted); try { if (music) music.setVolume(audio.muted ? 0 : 0.16); } catch (er) { } }
    });
    ctx.listen(window, 'keyup', e => {
      const k = e.key;
      if (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') { keyHold = false; if (ptr == null) { armed = false; letGo(); } }
      if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyAxis < 0) keyAxis = 0;
      if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyAxis > 0) keyAxis = 0;
    });

    // ---- HUD: the unbanked haul (or the banked total in the pocket) and the air ---------

    function setScore(v) { v = Math.floor(v); if (v !== shownScore) { shownScore = v; H.score.textContent = fmt(v); } }
    function hudScore() {
      const inPocket = sim.state === GS.POCKET || sim.state === GS.BANKING;
      const m = inPocket ? 'bank' : 'haul';
      if (m !== hudMode) { hudMode = m; H.score.classList.toggle('bank', inPocket); H.sub.classList.toggle('hide', !inPocket || sim.exp.banked <= 0); if (inPocket) H.mult.classList.add('hide'); }
      if (inPocket && sim.exp.banked > 0) H.sub.classList.remove('hide');
      setScore(inPocket ? sim.exp.banked : sim.dive.haul);
    }
    let o2Shown = -1, o2Cls = '', notchShown = -1, upShown = false;
    function hudO2() {
      const f = clamp(sim.o2 / CFG.O2.max, 0, 1), on = Math.ceil(f * O2_SEGS - 1e-6);
      if (on !== o2Shown) { o2Shown = on; H.segs.forEach((s, i) => s.classList.toggle('off', i >= on)); }
      // the notch: what the way back to the pocket costs from here
      const active = sim.active(), rf = active ? sim.retFrac() : 0;
      const warn = active && sim.o2s() < sim.retS() + CFG.O2.warnS;
      const cls = sim.grace >= 0 ? 'crit' : f < 0.25 || warn ? 'low' : '';
      if (cls !== o2Cls) { H.o2.classList.remove('low', 'crit'); if (cls) H.o2.classList.add(cls); o2Cls = cls; }
      const np = Math.round(rf * 1000);
      if (np !== notchShown) { notchShown = np; H.notch.style.bottom = (rf * 100).toFixed(1) + '%'; H.notch.style.opacity = rf > 0.04 ? '1' : '0'; }
      H.o2.classList.toggle('warn', warn);
      const showUp = warn && sim.state === GS.DIVING;
      if (showUp !== upShown) { upShown = showUp; H.up.classList.toggle('hide', !showUp); }
    }
    function fly(text, lost) {
      H.fly.textContent = text; H.fly.classList.toggle('lost', !!lost);
      H.fly.classList.remove('go'); void H.fly.offsetWidth; H.fly.classList.add('go');
    }

    // ---- results ----------------------------------------------------------------------
    function showResult(on) {
      H.result.classList.toggle('gone', !on);
      if (on) { void H.result.offsetWidth; H.result.classList.remove('hide'); } else H.result.classList.add('hide');
    }
    function showDown(on) {
      H.down.classList.toggle('gone', !on);
      if (on) { void H.down.offsetWidth; H.down.classList.remove('hide'); } else H.down.classList.add('hide');
    }
    // the profile follows the expedition as it goes
    function profileUpdate() {
      const P = save.profile, e = sim.exp;
      P.deepest = Math.max(P.deepest, Math.round(e.maxM));
      P.deepestCp = Math.max(P.deepestCp, Math.round(e.cpM));
      P.bestClean = Math.max(P.bestClean, e.bestClean);
    }
    // an expedition ends (all lives lost, or abandoned): its banked score is submitted once
    function finalize(why) {
      const e = sim.exp;
      if (e._final) return;
      e._final = true;
      const score = e.banked, depth = Math.round(e.cpM);
      const P = save.profile;
      const prevBest = bestFor(mode);
      run.newBest = score > prevBest && score > 0;
      P.best = Math.max(P.best, score); P.expeditions++;
      if (cloudBest[mode] != null) cloudBest[mode] = Math.max(cloudBest[mode], score);
      if (mode === 'daily') { const day = todayKey(); if (save.daily.day !== day) save.daily = { day, best: 0 }; save.daily.best = Math.max(save.daily.best, score); }
      profileUpdate();
      save.exp[mode] = null;
      save.metrics.expeditions++; save.metrics.timeS += sim.runT;
      lastEndAt = performance.now();
      persist();
      if (scoreTrack && score > 0) {
        try { scoreTrack.set(score); } catch (er) { }
        const ch = RECORD[mode], myAttempt = attempt;
        Promise.resolve().then(() => scoreTrack.submit(ch, { label: fmt(score), metadata: { mode, depth, dives: e.dives, escapes: e.escapes, why } }))
          .then(res => { if (res && res.isPersonalBest && !destroyed && mode === 'free') cloudBest.free = Math.max(cloudBest.free || 0, score); })
          .catch(err => {
            if (destroyed || myAttempt !== attempt) return;
            try { ctx.platform.error({ stage: 'record', message: String((err && (err.code || err.message)) || err) }); } catch (er) { }
          });
      }
      try { ctx.platform.complete({ score, mode, depth, dives: e.dives, why }); } catch (er) { }
      if (run.newBest && score >= 1500) { try { ctx.pulse.complete({ score, mode, depth, implicitText: fmt(score) + ' banked, ' + depth + ' m down' }); } catch (er) { } }
      return prevBest;
    }
    function finishRun() {
      if (run.finished) return;
      run.finished = true;
      const e = sim.exp, r = sim.run;
      const prevBest = finalize('over');
      H.rs.textContent = fmt(e.banked);
      H.rd.textContent = Math.round(e.cpM) + ' M';
      const best = Math.max(prevBest, e.banked);
      H.rb.textContent = fmt(best) + (run.newBest ? '  NEW' : '');
      H.rb.classList.toggle('new', run.newBest);
      H.rx.textContent = [e.escapes + ' ESCAPES', e.rare + ' RARE', e.dodges + ' DODGES', e.bestClean > 1 ? e.bestClean + ' CLEAN IN A ROW' : ''].filter(Boolean).join('  ·  ');
      H.cause.textContent = (CAUSE_TEXT[r.cause] || '') + (r.lost > 0 ? '  ·  ' + fmt(r.lost) + ' LOST' : '');
      H.again.classList.add('hide');
      showDown(false); showResult(true); showHud(false);
      screen = 'result';
      run.lockUntil = performance.now() + 900;
      ctx.timeout(() => { if (screen === 'result') H.again.classList.remove('hide'); }, 900);
      R.setFade(0.82);
    }
    // a lost dive: what was carried is gone, the checkpoint and the bank are not
    function downCard() {
      const e = sim.exp, r = sim.run;
      H.dc.textContent = CAUSE_TEXT[r.cause] || '';
      H.dl.textContent = r.lost > 0 ? '−' + fmt(r.lost) : 'NOTHING LOST';
      H.dv.textContent = lifeMarks(e.lives);
      H.db.textContent = 'BANKED ' + fmt(e.banked) + ' IS SAFE';
      H.da.textContent = 'HOLD TO DIVE AGAIN FROM ' + Math.round(e.cpM) + ' M';
      H.da.classList.add('hide');
      showDown(true); showHud(false);
      screen = 'down';
      run.lockUntil = performance.now() + 700;
      ctx.timeout(() => { if (screen === 'down') H.da.classList.remove('hide'); }, 700);
      R.setFade(0.6);
      lastEndAt = performance.now();
    }
    // the short, quiet breakdown after a bank: why the number is what it is
    function showBreakdown(e) {
      const rows = [];
      const row = (k, v, extra) => { if (v > 0) rows.push(k + ' <b>' + (rows.length ? '+' : '') + fmt(v) + '</b>' + (extra ? ' <i>' + extra + '</i>' : '')); };
      row('TREASURE', e.treasure);
      row('DEPTH', e.depth);
      row('COMBO', e.combo);
      const sk = []; if (e.notes.dodge) sk.push('DODGE'); if (e.notes.near) sk.push('NEAR MISS'); if (e.notes.precision) sk.push('PRECISION'); if (e.notes.chain) sk.push('CHAIN'); if (e.notes.opening) sk.push('OPENING');
      row('SKILL', e.skill, sk.slice(0, 2).join(' · '));
      const ex = []; if (e.parts.clean) ex.push('CLEAN'); if (e.parts.pursuit) ex.push('CHASED'); if (e.parts.held) ex.push('HELD');
      row('ESCAPE', e.escape, ex.join(' · '));
      if (rows.length < 2) return;
      H.brk.innerHTML = rows.join('<br>');
      H.brk.classList.remove('hide'); run.brkT = 2.8;
    }
    function milestone(z) {
      const P = save.profile;
      if (P.milestones.includes(z)) return;
      P.milestones.push(z); persist();
      if (z === 0) return;
      H.mile.children[0].textContent = CFG.ZONES[z].name;
      H.mile.children[1].textContent = CFG.ZONES[z].m + ' M  ·  ×' + CFG.ZONES[z].mult + ' DEPTH';
      H.mile.classList.remove('hide'); run.mileT = 2.6;
      try { ctx.platform.milestone('zone-' + CFG.ZONES[z].name.toLowerCase()); } catch (er) { }
    }

    // ---- events from the simulation -> feedback -----------------------------------------
    const panOf = x => clamp(x / CFG.HALF_W, -1, 1) * 0.6;
    const RGB = { pearl: [1, 0.9, 0.6], relic: [1, 0.78, 0.35], abyssal: [0.6, 0.9, 1] };
    function pulseScore() { H.score.classList.remove('pulse'); void H.score.offsetWidth; H.score.classList.add('pulse'); }
    function onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'collect':
            R.burst(e.x, e.y, RGB[e.kind], e.kind === 'abyssal' ? 40 : e.kind === 'relic' ? 22 : 10, e.kind === 'abyssal' ? 4 : 2.5, e.kind === 'pearl' ? 0.8 : 1.2);
            if (e.kind === 'pearl') { audio.pearl(panOf(e.x)); haptic('light'); }
            else if (e.kind === 'relic') { audio.relic(panOf(e.x)); haptic('medium'); }
            else { audio.abyssal(panOf(e.x)); haptic('success'); R.flash(0.3); try { ctx.platform.milestone('abyssal'); } catch (er) { } }
            pulseScore();
            if (e.mult > 1) { H.mult.textContent = '×' + e.mult; H.mult.classList.remove('hide'); }
            if (e.trove) save.profile.found.trove++; else if (e.hidden) save.profile.found.cache++; else save.profile.found[e.kind]++;
            save.profile.treasures++;
            if (e.kind === 'abyssal' || e.trove || e.hidden) save.profile.rare++;
            if (e.why && e.why.indexOf('chain') >= 0) { haptic('success'); R.flash(0.1, [1, 0.9, 0.6]); }
            try { ctx.platform.interact({ type: 'collect', kind: e.kind }); } catch (er) { }
            break;
          case 'streakEnd': H.mult.classList.add('hide'); break;
          case 'dive': run.brkT = Math.min(run.brkT, 0.9); if (music) try { music.setIntensity(0.2, { fadeMs: 800 }); } catch (er) { } break;
          case 'escape':
            audio.escape(); haptic('medium');
            R.onEscape();
            try { ctx.platform.interact({ type: 'escape', haul: e.haul }); } catch (er) { }
            break;
          case 'bank':
            audio.bank(e.haul >= 300); haptic('success');
            R.onBank(); R.burst(sim.diver.x, sim.diver.y + 0.4, [1, 0.88, 0.55], Math.min(60, 12 + e.haul / 15), 3.5, 1.2);
            if (e.haul > 0) fly('+' + fmt(e.haul));
            showBreakdown(e);
            save.profile.totalBanked += e.haul;
            pulseScore();
            try { ctx.platform.interact({ type: 'bank', haul: e.haul }); } catch (er) { }
            if (e.haul >= 500) { try { ctx.platform.milestone('big-haul'); } catch (er) { } }
            break;
          case 'checkpoint':
            audio.checkpoint(); haptic('medium'); R.onCheckpoint();
            H.cp.textContent = Math.round(e.depthM) + ' M' + (e.held > 0 ? '  ·  HAUL HELD' : '');
            H.cp.classList.remove('hide'); run.cpT = 1.6;
            try { ctx.platform.interact({ type: 'checkpoint', n: e.n }); } catch (er) { }
            break;
          case 'persist': profileUpdate(); storeExpedition(); break;
          case 'reveal': R.onReveal(e.x, e.y); audio.pearl(panOf(e.x)); break;
          case 'vent':
            R.onBreath(e.x, e.y, false); audio.breath(panOf(e.x), false); haptic('light');
            try { ctx.platform.interact({ type: 'vent' }); } catch (er) { }
            break;
          case 'turnBack': audio.turnBack(); haptic('warning'); break;
          case 'gasp': audio.gasp(); haptic('warning'); break;
          case 'shock':
            audio.shock(panOf(e.x)); haptic('error');
            R.onShock(e.x, e.y);
            H.mult.classList.add('hide');
            break;
          case 'steal':
            audio.stolen(panOf(e.x)); haptic('error');
            R.onSteal(e.x, e.y);
            fly('−' + fmt(e.amount), true);
            break;
          case 'guard': audio.eyeOpen(); break;
          case 'mstate':
            if (e.from === MS.DORMANT && e.to !== MS.RESTING) audio.eyeOpen();
            if (e.to === MS.APPROACHING) audio.awake();
            if (e.to === MS.RECOVERING) audio.settle();
            break;
          case 'hunting':
            if (e.on) { audio.hunting(); haptic('warning'); try { ctx.platform.milestone('hunted'); } catch (er) { } if (music) try { music.duck(0.6, 1200); } catch (er) { } }
            break;
          case 'attack': {
            const a = sim.mon.attack;
            if (e.kind === 'lunge' && e.phase === 'telegraph') { audio.lungeTele(); haptic('warning'); }
            if (e.kind === 'lunge' && e.phase === 'execute') audio.lungeGo();
            if (e.kind === 'sweep' && e.phase === 'telegraph') { audio.sweepTele(a ? a.side * 0.7 : 0); haptic('warning'); }
            if (e.kind === 'sweep' && e.phase === 'execute') audio.sweepGo(a ? -a.side * 0.5 : 0);
            if (e.kind === 'suction' && e.phase === 'telegraph') { audio.suctionTele(a ? panOf(a.cx) : 0); haptic('warning'); }
            if (e.kind === 'suction' && e.phase === 'execute') audio.suctionGo(a ? panOf(a.cx) : 0);
            if (e.kind === 'steal' && e.phase === 'telegraph') { audio.stealTele(a ? panOf(a.gx) : 0); haptic('warning'); }
            if (e.kind === 'steal' && e.phase === 'execute') audio.stealGo(a ? panOf(a.gx) : 0);
            break;
          }
          case 'dodge':
            if (!e.genuine) break;
            audio.dodge(e.close);
            save.profile.dodges++;
            if (e.close) { run.slow = 0.3; R.push(1); R.burst(sim.diver.x, sim.diver.y, [1, 0.95, 0.75], 14, 3, 0.8); haptic('light'); }
            pulseScore();
            break;
          case 'death':
            R.onDeath(e.cause);
            if (e.cause === 'jelly') { audio.zap(); haptic('error'); }
            else if (e.cause === 'monster') { audio.caught(); haptic('error'); }
            else { audio.drown(); haptic('heavy'); }
            if (e.lost > 0) fly('−' + fmt(e.lost), true);
            if (music) try { music.duck(0.9, 2500); } catch (er) { }
            ptr = null; armed = false;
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
      if (run.slow > 0) { run.slow -= dt; scale = 0.4; }
      if (keyAxis !== 0 && sim.isPlaying()) sim.steer(sim.diver.tx - sim.diver.nudge + keyAxis * 9 * dt);
      // a hold that began while banking becomes the next dive the moment the pocket is ready
      if (armed && sim.state === GS.POCKET && (ptr != null || keyHold)) { armed = false; press(); }
      acc += dt * scale;
      let n = 0;
      while (acc >= STEP && n++ < 16) {
        sim.step(STEP);
        acc -= STEP;
        const ev = sim.drain();
        if (ev.length) onEvents(ev);
      }
      if (acc > STEP * 4) acc = 0;
      if (sim.state === GS.OVER && screen === 'play') finishRun();
      if (sim.state === GS.DOWN && screen === 'play') downCard();
      if (screen === 'play') {
        hudScore(); hudO2();
        if (sim.active()) milestone(sim.zone());
        if (scoreTrack) { try { if (scoreTrack.value !== sim.exp.banked) scoreTrack.set(sim.exp.banked); } catch (e) { } }
      }
      if (run.brkT > 0 && (run.brkT -= dt) <= 0) H.brk.classList.add('hide');
      if (run.cpT > 0 && (run.cpT -= dt) <= 0) H.cp.classList.add('hide');
      if (run.mileT > 0 && (run.mileT -= dt) <= 0) H.mile.classList.add('hide');
      const threat = R.threat || 0;
      audio.update(dt, clamp(sim.depthM() / 1200, 0, 1), threat, clamp(sim.mon.eye, 0, 1), sim.mon.attack ? 1 : 0, clamp(sim.o2 / CFG.O2.max, 0, 1), sim.active());
      if (music && Math.abs(threat - lastThreat) > 0.08) { lastThreat = threat; try { music.setIntensity(0.15 + threat * 0.6, { fadeMs: 600 }); } catch (e) { } }
      R.render(dt, sim);
    }
    readStanding('free');
    // first frame, then ready
    R.render(0.016, sim);
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: dtMs => tick(dtMs) });
    else ctx.onFrame(dtMs => tick(dtMs));
    showTitle(true); H.hint.classList.add('hide'); H.stats.classList.add('hide');
    ctx.timeout(() => { if (screen === 'title') showTitle(true); }, 1200);

    // dev hooks for the headless tests
    if (window.__GREED_DEV) window.__greed = { sim, R, get screen() { return screen; }, setMode, save: () => save, toScreen: (x, y) => R.worldToScreen(x, y, {}), unitsPerPx: () => R.unitsPerPx(), G: { CFG, JELLY, GS, clamp, makeRng }, input: () => ({ ptr, armed, keyHold }), loadExpedition, storeExpedition };
  }
};

})();
