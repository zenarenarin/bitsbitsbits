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
// Simulation: endless descent. Chunked world generation, oxygen and air
// pockets, lethal jellyfish, the predator's encounter director, treasure,
// streaks and score. No rendering, no DOM: it runs headless in node for the
// playtest bots (dev/bots.js) and the fairness checks (dev/fairness.js).
// World units: x across (-HALF_W..HALF_W), y up (0 = surface), 1 u = 2 m.
// =====================================================================
const CFG = {
  HALF_W: 4.6, WALL: 5.4, DIVER_R: 0.16, PICK_R: 0.34, M_PER_U: 2,
  START_Y: -0.9,
  // descent: steady, a little faster in the deep, never uncontrollable
  FALL: { v0: 3.4, vMax: 4.4, rampM: 1600, acc: 5 },
  STEER: { maxV: 9.5, accel: 70, k: 10 },
  // oxygen: the clock of the run. Seconds are seconds of descent.
  O2: {
    max: 100, tankS: 60, graceS: 3,
    pocket: 30, bigPocket: 45, bigChance: 0.25, floor: 40, // a breath never leaves less than `floor`
    everyS: [18, 22], minGapS: 8, backupGapS: 5, rescueMargin: 4, pocketR: 1.15
  },
  GEN: { chunk: 6, look: 42, cullAbove: 26 },
  ZONES: [{ name: 'SHALLOW', m: 0 }, { name: 'TWILIGHT', m: 150 }, { name: 'MIDNIGHT', m: 450 }, { name: 'ABYSS', m: 900 }, { name: 'HADAL', m: 1500 }],
  STREAK: { window: 3.2, tiers: [[5, 2], [3, 1.5]] },
  DEPTH_PTS: 1, NEAR_BONUS: 20, NEAR_MARGIN: 0.9,
  // predator geometry in world units around its mouth (the group is drawn at 0.72 scale)
  M: {
    jaw: 2.35, jawLo: 3.3, jawHi: 0.4, dome: [5.4, 4.9], domeDy: 7.16, suckHalf: 1.15,
    firstEyeS: 7, firstAttackM: 110, sweepM: 220, suckM: 380,
    interestDecay: 0.35
  }
};
const TREASURE = {
  pearl: { score: [10, 20], interest: 3, r: 0.42 },
  relic: { score: [50, 100], interest: 10, r: 0.55 },
  abyssal: { score: [200, 300], interest: 26, r: 0.62 }
};
const GS = { READY: 'READY', PLAYING: 'PLAYING', DYING: 'DYING', OVER: 'GAME_OVER' };
const GS_NEXT = { READY: ['PLAYING'], PLAYING: ['DYING'], DYING: ['GAME_OVER'], GAME_OVER: ['READY'] };
// the predator's behavioural states
const MS = { DORMANT: 'DORMANT', STALKING: 'STALKING', APPROACHING: 'APPROACHING', ATTACKING: 'ATTACKING', RECOVERING: 'RECOVERING', HUNTING: 'HUNTING' };

const metresAt = y => Math.max(0, (CFG.START_Y - y) * CFG.M_PER_U);
const fallSpeed = m => lerp(CFG.FALL.v0, CFG.FALL.vMax, smooth(m / CFG.FALL.rampM));
const zoneAt = m => { let z = 0; for (let i = 0; i < CFG.ZONES.length; i++) if (m >= CFG.ZONES[i].m) z = i; return z; };

// ---------------------------------------------------------------------
// Jellyfish geometry: one place defines the hitbox, the drawing follows it.
// Bell: circle above the centre. Tentacles: a capsule hanging below.
// ---------------------------------------------------------------------
const JELLY = { bellDy: 0.17, bellR: 0.25, tentTop: 0.02, tentBot: -0.42, tentR: 0.11, push: 0.45 };
function jellyCover(j) {
  // the static region a jelly can ever occupy (its whole drift), diver radius included
  const hw = j.ampX + (JELLY.bellR * j.s) + CFG.DIVER_R + JELLY.push;
  return { x0: j.x0 - hw, x1: j.x0 + hw, yTop: j.y0 + j.ampY + (JELLY.bellDy + JELLY.bellR) * j.s + CFG.DIVER_R, yBot: j.y0 - j.ampY + JELLY.tentBot * j.s - CFG.DIVER_R };
}

// ---------------------------------------------------------------------
// The endless world. One seed fixes everything that is not a response to
// the player; air pockets also answer the diver's oxygen so the abyss can
// never sentence a run to death.
// ---------------------------------------------------------------------
function createWorld(seed) {
  const rng = makeRng(seed);
  const W = { seed, rocks: [], treasures: [], jellies: [], pockets: [], nid: 1 };
  const G = {
    front: -2,
    nextRock: -12 - rng.range(0, 4), lastSide: rng.sign(),
    nextJelly: -26 - rng.range(0, 6),
    nextPearl: -5, nextRelic: -42 - rng.range(0, 10), nextAbyssal: -150 - rng.range(0, 40),
    nextPocket: CFG.START_Y - CFG.FALL.v0 * rng.range(15, 18), lastPocket: CFG.START_Y
  };
  W.G = G;
  const id = () => W.nid++;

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
  // reachable set from anywhere free at yTop down to yBot, steering at a human pace
  function reach(yTop, yBot, extra) {
    const step = 0.35, v = fallSpeed(metresAt(yTop)), dx = 0.7 * CFG.STEER.maxV * step / v;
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
  const overlaps = (set, a, b) => !!set && set.some(s => s[1] > a && s[0] < b);
  function pocketReachable(p, extra) {
    const set = reach(p.y + 7, p.y, extra);
    return overlaps(set, p.x - p.r * 0.75, p.x + p.r * 0.75);
  }

  // ---- placement checks -------------------------------------------------------
  const rockClear = (x, y, m) => W.rocks.every(b => Math.hypot(b.x - x, b.y - y) > b.r + m);
  const jellyClear = (x, y, m) => W.jellies.every(j => {
    if (j.dead) return true;
    if (j.cross) return Math.abs(y - j.y0) > 1.4 + m;
    const c = j.cov; return x < c.x0 - m || x > c.x1 + m || y > c.yTop + m || y < c.yBot - m;
  });
  const pocketClear = (x, y, m) => W.pockets.every(p => Math.hypot(p.x - x, p.y - y) > p.r + m);
  const treasureClear = (x, y, m) => W.treasures.every(t => Math.hypot(t.x - x, t.y - y) > m);

  // ---- formations -----------------------------------------------------------
  // a formation may not swallow anything generated earlier (ledge blobs rise into the previous chunk)
  const blobFree = (b) => W.pockets.every(p => Math.hypot(p.x - b.x, p.y - b.y) > p.r + b.r + 0.25)
    && W.treasures.every(t => Math.hypot(t.x - b.x, t.y - b.y) > b.r + 0.45)
    && W.jellies.every(j => { if (j.cross) return Math.abs(b.y - j.y0) > b.r + 1.4; const c = j.cov; return b.x + b.r < c.x0 || b.x - b.r > c.x1 || b.y - b.r > c.yTop || b.y + b.r < c.yBot; });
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
      G.nextRock -= rng.range(10, 16) - Math.min(3, z * 0.8);
    }
  }

  // ---- air pockets ------------------------------------------------------------
  function pocketX(y) {
    // along a formation when one is near, otherwise left, centre or right
    const ledge = W.rocks.find(b => b.ledge && Math.abs(b.y - y) < 1.6 && Math.abs(b.x) < CFG.WALL - 1.2);
    const opts = [];
    if (ledge) { const tipX = ledge.x - ledge.ledge * (ledge.r + 1.45); opts.push(tipX); }
    opts.push(rng.range(-3.3, -1.4), rng.range(-1.1, 1.1), rng.range(1.4, 3.3));
    return opts;
  }
  function placePocket(y, rescue) {
    const big = !rescue && rng.chance(CFG.O2.bigChance);
    for (let tries = 0; tries < 24; tries++) {
      const yy = y - Math.floor(tries / 6) * 1.2;
      const opts = pocketX(yy);
      const x = clamp(tries < 4 ? opts[tries % opts.length] : rng.range(-3.4, 3.4), -3.4, 3.4);
      const p = { id: id(), x, y: yy, r: CFG.O2.pocketR * (big ? 1.12 : 1), restore: big ? CFG.O2.bigPocket : CFG.O2.pocket, used: false, missed: false, unstable: 0, drift: 0, rescue: !!rescue, big };
      if (!rockClear(x, yy, p.r + 0.35)) continue;
      if (!jellyClear(x, yy, p.r + 0.2)) continue;
      if (!pocketReachable(p)) continue;
      W.pockets.push(p);
      G.lastPocket = yy;
      return p;
    }
    return null;
  }
  // regular pockets: every 18-22 s of descent, varied in position
  function genPockets(y0, y1) {
    while (G.nextPocket > y1 && G.nextPocket <= y0) {
      const p = placePocket(G.nextPocket, false);
      const base = p ? p.y : G.nextPocket;
      G.nextPocket = base - fallSpeed(metresAt(base)) * rng.range(CFG.O2.everyS[0], CFG.O2.everyS[1]);
    }
  }
  // the guarantee: whenever the diver could not reach any breath ahead in time,
  // a pocket forms at the edge of the generated world (still off screen)
  W.ensureAir = function (d, o2s) {
    const v = fallSpeed(metresAt(d.y));
    const budget = o2s + CFG.O2.graceS - 0.5;
    const tFront = (d.y - G.front) / v;
    const ahead = W.pockets.filter(p => !p.used && !p.missed && p.y < d.y - 0.5).sort((a, b) => b.y - a.y);
    const inTime = ahead.filter(p => (d.y - p.y) / v <= budget);
    if (!inTime.length) {
      // nothing reachable in time: a breath forms at the edge of the world, still off screen
      if (o2s + CFG.O2.graceS >= tFront + CFG.O2.rescueMargin) return null;
      if (ahead.length && (G.lastPocket - G.front) < v * CFG.O2.minGapS * 0.5) return null;
      const p = placePocket(G.front + 1.5, true);
      if (p) G.nextPocket = Math.min(G.nextPocket, p.y - v * rng.range(CFG.O2.everyS[0], CFG.O2.everyS[1]));
      return p;
    }
    // exactly one breath in reach: if missing it would be fatal, a second chance forms behind it
    if (inTime.length === 1 && ahead.length === 1) {
      const p1 = inTime[0];
      const tNext = (d.y - G.nextPocket) / v;
      if (tNext <= budget || p1.backup) return null;
      if ((p1.y - G.front) < v * CFG.O2.backupGapS) return null; // let the world grow a little further first
      if (tFront > budget - 1) return null;
      const p = placePocket(G.front + 1.5, true);
      p1.backup = true;
      if (p) { p.isBackup = true; G.nextPocket = Math.min(G.nextPocket, p.y - v * rng.range(CFG.O2.everyS[0], CFG.O2.everyS[1])); }
      return p;
    }
    return null;
  };

  // ---- jellyfish: progressive behaviour, never an impossible combination ------
  function makeJelly(x0, y0, z, opt) {
    const fast = z >= 3 && rng.chance(0.15);
    const sp = [0.45, 0.6, 0.75, 0.9, 1.0][z] * (fast ? 1.7 : 1) * rng.range(0.8, 1.2);
    const j = {
      id: id(), x0, y0, s: rng.range(0.85, 1.25) * (opt.small ? 0.85 : 1),
      ampX: opt.ampX != null ? opt.ampX : rng.range(0.3, [1.1, 1.3, 1.5, 1.6, 1.6][z]),
      fx: rng.range(0.35, 0.6) * sp, ph: rng.range(0, TAU),
      ampY: rng.range(0.15, 0.45), fy: rng.range(0.5, 0.9), ph2: rng.range(0, TAU),
      cross: !!opt.cross, vx: opt.cross ? rng.sign() * rng.range(0.8, 1.3) * sp : 0, fast,
      push: 0
    };
    j.cov = jellyCover(j);
    return j;
  }
  function jellyOK(j) {
    const c = j.cov;
    if (!rockClear(j.x0, j.y0, 1.3 * j.s + 0.3)) return false;
    if (j.cross) {
      // a crossing jelly sweeps the whole width: it travels alone, away from rock and air
      if (W.jellies.some(o => !o.dead && Math.abs(o.y0 - j.y0) < 4.5)) return false;
      if (W.rocks.some(b => Math.abs(b.y - j.y0) < b.r + 1.6)) return false;
      if (W.pockets.some(p => Math.abs(p.y - j.y0) < p.r + 4)) return false;
      return true;
    }
    if (W.jellies.some(o => !o.dead && o.cross && Math.abs(o.y0 - j.y0) < 4.5)) return false;
    // never over an air pocket, never over treasure
    for (const p of W.pockets) {
      const dx = Math.max(c.x0 - p.x, 0, p.x - c.x1), dy = Math.max(c.yBot - p.y, 0, p.y - c.yTop);
      if (Math.hypot(dx, dy) < p.r + 0.3) return false;
    }
    for (const t of W.treasures) if (!t.taken && t.x > c.x0 - 0.3 && t.x < c.x1 + 0.3 && t.y < c.yTop + 0.3 && t.y > c.yBot - 0.3) return false;
    // a path must always exist through the band, and to every nearby pocket
    if (!reach(c.yTop + 6, c.yBot - 2, [j])) return false;
    for (const p of W.pockets) if (Math.abs(p.y - j.y0) < 9 && !pocketReachable(p, [j])) return false;
    return true;
  }
  function genJellies(y0, y1) {
    while (G.nextJelly > y1 && G.nextJelly <= y0) {
      const y = G.nextJelly, m = metresAt(y), z = zoneAt(m);
      const spacing = [[9, 14], [7, 11], [5.5, 9], [5, 8], [4.5, 7]][z];
      const pairP = [0, 0.25, 0.4, 0.45, 0.5][z], tripleP = [0, 0, 0.08, 0.15, 0.25][z], crossP = [0, 0.06, 0.15, 0.2, 0.22][z];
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

  // ---- treasure: temptation, placed with an understandable risk --------------
  function value(type, m) {
    const [lo, hi] = TREASURE[type].score;
    const v = lerp(lo, hi, rng()) * (1 + Math.min(1, m / 2000) * 0.6);
    return Math.max(5, Math.round(v / 5) * 5);
  }
  function addTreasure(type, x, y) {
    const r = TREASURE[type].r;
    if (Math.abs(x) > CFG.HALF_W - 0.3) return false;
    if (!rockClear(x, y, r + 0.25) || !jellyClear(x, y, r + 0.15) || !pocketClear(x, y, r + 0.5) || !treasureClear(x, y, 1.0)) return false;
    W.treasures.push({ id: id(), type, x, y, value: value(type, metresAt(y)), taken: false, ph: rng.range(0, TAU) });
    return true;
  }
  function genTreasure(y0, y1) {
    while (G.nextPearl > y1 && G.nextPearl <= y0) {
      // pearls come in short arcs: a streak if you commit to the line
      const y = G.nextPearl, z = zoneAt(metresAt(y));
      const n = rng.int(3, 5), cx = rng.range(-3, 3), amp = rng.range(0.6, 1.8), ph = rng.range(0, TAU);
      for (let i = 0; i < n; i++) addTreasure('pearl', clamp(cx + Math.sin(ph + i * 0.9) * amp, -3.9, 3.9), y - i * 1.25);
      G.nextPearl -= rng.range(6, 10) + z * 0.8;
    }
    while (G.nextRelic > y1 && G.nextRelic <= y0) {
      const y = G.nextRelic, z = zoneAt(metresAt(y));
      // relics sit a little off the safe line: near a jelly's reach or a ledge tip
      let ok = false;
      const near = W.jellies.filter(j => !j.dead && !j.cross && Math.abs(j.y0 - y) < 6);
      for (let tries = 0; tries < 12 && !ok; tries++) {
        let x, yy = y - rng.range(0, 3);
        if (near.length && tries < 6) { const j = rng.pick(near), c = j.cov; x = rng.chance(0.5) ? c.x0 - 0.75 : c.x1 + 0.75; yy = j.y0 + rng.range(-0.8, 0.8); }
        else x = rng.range(-3.8, 3.8);
        ok = addTreasure('relic', x, yy);
      }
      G.nextRelic -= rng.range([26, 20, 16, 14, 13][z], [36, 30, 24, 22, 20][z]);
    }
    while (G.nextAbyssal > y1 && G.nextAbyssal <= y0) {
      const y = G.nextAbyssal, z = zoneAt(metresAt(y));
      let ok = false;
      const near = W.jellies.filter(j => !j.dead && Math.abs(j.y0 - y) < 7 && !j.cross);
      const ledges = W.rocks.filter(b => b.ledge && Math.abs(b.y - y) < 7 && Math.abs(b.x) < CFG.WALL - 1);
      for (let tries = 0; tries < 16 && !ok; tries++) {
        const kind = rng();
        let x, yy;
        if (kind < 0.5 && near.length) { const j = rng.pick(near), c = j.cov; x = rng.chance(0.5) ? c.x0 - 0.8 : c.x1 + 0.8; yy = j.y0 + rng.range(-0.5, 0.5); }
        else if (kind < 0.8 && ledges.length) { const b = rng.pick(ledges); x = b.x - b.ledge * (b.r + 0.95); yy = b.y - b.r - 0.5; }
        else { x = rng.range(-3.6, 3.6); yy = y - rng.range(0, 4); }
        ok = addTreasure('abyssal', x, yy);
      }
      G.nextAbyssal -= rng.range([120, 90, 70, 55, 45][z], [170, 130, 100, 80, 70][z]);
    }
  }

  W.gen = function (toY) {
    while (G.front > toY) {
      const y0 = G.front, y1 = y0 - CFG.GEN.chunk;
      genRocks(y0, y1); genPockets(y0, y1); genJellies(y0, y1); genTreasure(y0, y1);
      G.front = y1;
    }
  };
  W.cull = function (aboveY) {
    for (const k of ['rocks', 'treasures', 'jellies', 'pockets']) {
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
  let W, brng;
  const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
  S.drain = () => { const e = S.events; S.events = []; return e; };
  const O2RATE = CFG.O2.max / CFG.O2.tankS;

  S.reset = function (seed, mode) {
    W = S.world = createWorld(seed);
    brng = makeRng((seed ^ 0x9E3779B9) >>> 0);
    S.seed = seed; S.mode = mode || 'free';
    S.state = GS.READY; S.t = 0; S.runT = 0; S.events = []; S.dyingT = 0;
    S.diver = { x: 0, y: CFG.START_Y, vx: 0, vy: 0, tx: 0, nudge: 0, facing: 1, maxDepth: 0 };
    S.o2 = CFG.O2.max; S.grace = -1; S.breathT = 0;
    S.run = {
      treasure: 0, bonus: 0, depthM: 0, score: 0, streak: 0, mult: 1, lastCollectT: -99,
      count: { pearl: 0, relic: 0, abyssal: 0 }, collected: 0, pockets: 0, missed: 0, consecutiveMissed: 0,
      attacks: 0, dodges: 0, nearMisses: 0, cause: null, graceUsed: 0
    };
    S.mon = {
      x: 0, y: CFG.START_Y - 34, vx: 0, state: MS.DORMANT, t: 0, dur: 0, interest: 0, aggr: 0, hunting: false,
      eye: 0, attack: null, lastType: null, chain: 0, wanderX: 0, wanderT: 0, hideT: 0,
      jitter: 0, lastVxSign: 0, laneX: 0, dodgeBias: 0, encounters: 0, retry: 0
    };
    S.flow = { x: 0, pull: 0 };
    W.gen(S.diver.y - CFG.GEN.look);
  };
  function go(to) {
    if (S.state === to) return true;
    if (!(GS_NEXT[S.state] || []).includes(to)) return false;
    const from = S.state; S.state = to; emit('state', { from, to });
    return true;
  }
  S.isPlaying = () => S.state === GS.PLAYING;
  S.depthM = () => metresAt(S.diver.y);
  S.zone = () => zoneAt(S.depthM());
  S.o2s = () => S.o2 / O2RATE;
  S.start = function () { if (S.state !== GS.READY) return false; S.diver.tx = S.diver.x; return go(GS.PLAYING); };
  S.steer = function (tx) { S.diver.tx = clamp(tx + S.diver.nudge, -CFG.HALF_W, CFG.HALF_W); };
  S.finish = function () { if (S.state === GS.DYING) go(GS.OVER); };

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
    if (S.state !== GS.PLAYING) return;
    S.run.cause = cause;
    go(GS.DYING);
    S.dyingT = cause === 'jelly' ? 0.7 : cause === 'monster' ? 1.2 : 1.7;
    emit('death', Object.assign({ cause, x: S.diver.x, y: S.diver.y }, extra || {}));
  }

  // ---- treasure, streaks and the predator's interest ---------------------------
  function collect() {
    const d = S.diver, r = S.run, m = S.mon;
    for (const t of W.treasures) {
      if (t.taken || Math.abs(t.y - d.y) > 1.2) continue;
      const def = TREASURE[t.type];
      if (Math.hypot(t.x - d.x, t.y - d.y) > def.r + CFG.PICK_R) continue;
      t.taken = true; // atomic: each object is collected once
      r.streak = S.runT - r.lastCollectT <= CFG.STREAK.window ? r.streak + 1 : 1;
      r.lastCollectT = S.runT;
      let mult = 1;
      for (const [n, k] of CFG.STREAK.tiers) if (r.streak >= n) { mult = k; break; }
      const pts = Math.round(t.value * mult);
      r.mult = mult; r.treasure += pts; r.count[t.type]++; r.collected++;
      m.interest += def.interest * (1 + 0.5 * clamp(S.depthM() / 1000, 0, 1));
      emit('collect', { kind: t.type, value: t.value, pts, mult, streak: r.streak, x: t.x, y: t.y, id: t.id });
    }
    if (r.streak > 0 && S.runT - r.lastCollectT > CFG.STREAK.window) { if (r.mult > 1) emit('streakEnd'); r.streak = 0; r.mult = 1; }
  }

  // ---- oxygen and air pockets ------------------------------------------------------
  function breathe(dt) {
    const d = S.diver, r = S.run;
    S.o2 = Math.max(0, S.o2 - O2RATE * dt);
    for (const p of W.pockets) {
      if (p.used) continue;
      if (!p.missed && p.y > d.y + p.r + 1.0) { p.missed = true; r.missed++; r.consecutiveMissed++; emit('missed', { id: p.id }); continue; }
      if (Math.hypot(p.x + p.drift - d.x, p.y - d.y) < p.r + CFG.PICK_R) {
        p.used = true;
        const before = S.o2;
        S.o2 = Math.min(CFG.O2.max, Math.max(before + p.restore, CFG.O2.floor));
        if (S.grace >= 0) r.graceUsed++;
        S.grace = -1; S.breathT = 0.9;
        r.pockets++; r.consecutiveMissed = 0;
        emit('breath', { id: p.id, x: p.x + p.drift, y: p.y, from: before, to: S.o2, big: p.big });
      }
    }
    if (S.o2 <= 0) {
      if (S.grace < 0) { S.grace = CFG.O2.graceS; emit('gasp'); }
      S.grace -= dt;
      if (S.grace <= 0) die('oxygen');
    }
    S.breathT = Math.max(0, S.breathT - dt);
  }

  // ---- the diver ----------------------------------------------------------------
  function stepDiver(dt) {
    const d = S.diver, ST = CFG.STEER;
    const desired = clamp((d.tx - d.x) * ST.k, -ST.maxV, ST.maxV);
    d.vx = approach(d.vx, desired, ST.accel * dt);
    d.x += d.vx * dt;
    if (Math.abs(d.vx) > 0.4) d.facing = sign(d.vx);
    const vt = S.state === GS.PLAYING ? -fallSpeed(S.depthM()) : 0;
    d.vy = approach(d.vy, vt, CFG.FALL.acc * dt);
    d.y += d.vy * dt;
    // rocks: push out and slide toward open water; the steering target drifts with it
    const R = CFG.DIVER_R;
    for (const b of W.rocks) {
      if (Math.abs(b.y - d.y) > b.r + 1) continue;
      const dx = d.x - b.x, dy = d.y - b.y, dist = Math.hypot(dx, dy), mm = b.r + R;
      if (dist < mm && dist > 1e-6) {
        const nx = dx / dist, ny = dy / dist;
        d.x = b.x + nx * mm; d.y = b.y + ny * mm;
        const vn = d.vx * nx + d.vy * ny;
        if (vn < 0) { d.vx -= vn * nx; d.vy -= vn * ny; }
        if (ny > 0.2) {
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
    d.maxDepth = Math.max(d.maxDepth, S.depthM());
  }

  // ---- the predator: encounter director + behaviour -------------------------------
  const M = CFG.M;
  function aggression() {
    const m = S.mon;
    return clamp(0.38 * clamp(S.depthM() / 1200, 0, 1) + 0.42 * clamp(m.interest / 90, 0, 1) + 0.2 * clamp(S.runT / 200, 0, 1), 0, 1);
  }
  function setMode(s, dur) {
    const m = S.mon; if (m.state === s && dur == null) return;
    const from = m.state; m.state = s; m.t = 0; m.dur = dur || 0;
    emit('mstate', { from, to: s });
  }
  function aheadPocket(maxDist) {
    const d = S.diver; let best = null;
    for (const p of W.pockets) if (!p.used && !p.missed && p.y < d.y && d.y - p.y < maxDist && (!best || p.y > best.y)) best = p;
    return best;
  }
  function predictX(lead) {
    const d = S.diver, m = S.mon, A = m.aggr;
    let x = d.x + d.vx * lead * (1 - Math.min(0.6, m.jitter * 0.25)) + m.dodgeBias * 0.6 * A;
    const p = aheadPocket(9);
    if (p && S.o2 < 50) x = lerp(x, p.x, 0.3); // it knows where you need to go
    return clamp(x, -CFG.HALF_W + 0.3, CFG.HALF_W - 0.3);
  }
  const _q = {};
  // the whole way from here to there must be clear for the next few metres
  function corridor(x0, x1, yTop, yBot) {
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
    const yTop = d.y + 0.5, yBot = d.y - 5;
    const dur = { anticipate: 0.35, telegraph: 0.8, execute: 0.3, hold: 0, recover: 0.8 };
    if (type === 'lunge') {
      const tx = predictX(lerp(0.15, 0.38, A));
      const off = M.jaw + R + 0.45;
      // at least one side must be reachable without touching anything (judged again when the jaws part)
      if (!corridor(d.x, tx - off, yTop, yBot) && !corridor(d.x, tx + off, yTop, yBot)) return null;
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
      if (room < 2.2 || !corridor(d.x, safeMid, yTop, yBot)) return null;
      return { type, side, reach: reachX, front: side * (CFG.HALF_W + 3), dur };
    }
    if (type === 'suction') {
      const cx = predictX(0.2);
      const off = M.suckHalf + R + 1.3;
      // the pull drags toward the mouth: nothing may lie between, and one way out must be clear
      if (!corridor(Math.min(d.x, cx), Math.max(d.x, cx), yTop, yBot)) return null;
      if (!corridor(d.x, cx - off, yTop, yBot) && !corridor(d.x, cx + off, yTop, yBot)) return null;
      dur.anticipate = 0.3; dur.telegraph = lerp(0.95, 0.75, A); dur.execute = 1.5; dur.recover = 0.6;
      return { type, cx, dur, minMargin: 99 };
    }
    return null;
  }
  function chooseAttack() {
    const m = S.mon, depth = S.depthM();
    const w = { lunge: 3, sweep: depth > M.sweepM ? 2.4 : 0, suction: depth > M.suckM ? 2.0 : 0 };
    if (Math.abs(S.diver.x) > 2.4) w.sweep *= 1.5;
    if (m.jitter > 1.5) w.suction *= 1.4; // a weaving diver is easier to drag than to predict
    if (m.lastType && w[m.lastType]) w[m.lastType] *= 0.25; // avoid repeating
    const order = Object.keys(w).filter(k => w[k] > 0);
    for (let tries = 0; tries < 3 && order.length; tries++) {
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
    m.attack = Object.assign({ phase: 'anticipate', t: 0, startGap: S.diver.y - m.y }, plan);
    m.lastType = plan.type; S.run.attacks++;
    setMode(MS.ATTACKING);
    emit('attack', { kind: plan.type, phase: 'anticipate' });
  }
  function endAttack(dodged) {
    const m = S.mon, a = m.attack;
    m.attack = null;
    if (dodged && m.chain > 1) { m.chain--; m.retry = 0; setMode(MS.APPROACHING, 0.7); return; }
    setMode(MS.RECOVERING, brng.range(2.4, 3.6) * lerp(1, 0.75, m.aggr));
    return a;
  }
  function dodge(kind, margin) {
    const r = S.run;
    r.dodges++;
    const close = margin < CFG.NEAR_MARGIN;
    let bonus = 0;
    if (close) { r.nearMisses++; bonus = Math.round(CFG.NEAR_BONUS * (1 + S.zone() * 0.5)); r.bonus += bonus; }
    emit('dodge', { kind, margin, close, bonus });
  }
  function stepAttack(dt) {
    const m = S.mon, a = m.attack, d = S.diver, A = m.aggr;
    a.t += dt;
    const k = a.t / Math.max(1e-3, a.dur[a.phase]);
    const next = ph => { a.phase = ph; a.t = 0; emit('attack', { kind: a.type, phase: ph }); };
    if (a.type === 'lunge') {
      // it aims while it winds up; once the jaws part, the target never moves (readable, dodgeable, foolable)
      if (a.phase === 'anticipate') {
        a.targetX = lerp(a.targetX, predictX(lerp(0.15, 0.38, A)), 1 - Math.exp(-8 * dt)); m.gapT = 9.5; m.txT = a.targetX;
        if (k >= 1) {
          const off = M.jaw + CFG.DIVER_R + 0.45;
          if (!corridor(d.x, a.targetX - off, d.y + 0.5, d.y - 5) && !corridor(d.x, a.targetX + off, d.y + 0.5, d.y - 5)) { emit('attack', { kind: a.type, phase: 'abort' }); m.attack = null; setMode(MS.RECOVERING, 1.2); return; }
          next('telegraph');
        }
      }
      else if (a.phase === 'telegraph') {
        m.gapT = 8; m.txT = a.targetX; m.fastX = true;
        if (k >= 1) { next('execute'); a.g0 = d.y - m.y; }
      } else if (a.phase === 'execute') {
        m.x = a.targetX; m.lockY = d.y - lerp(a.g0, -1.0, smooth(k));
        if (k >= 1) { next('recover'); const dx = Math.abs(d.x - a.targetX); m.dodgeBias = sign(d.x - a.targetX); dodge('lunge', dx - (M.jaw + CFG.DIVER_R)); }
      } else {
        m.gapT = 16; m.retreat = 11;
        if (k >= 1) endAttack(true);
      }
    } else if (a.type === 'sweep') {
      const edge = a.side * (CFG.HALF_W + 3);
      m.gapT = 10; m.txT = a.side * 5.5;
      if (a.phase === 'anticipate') { a.front = edge; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { a.front = lerp(edge, a.side * (CFG.HALF_W + 1.0), smooth(k)); if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') { a.front = lerp(a.side * (CFG.HALF_W + 1.0), a.reach, smooth(k)); if (k >= 1) next('hold'); }
      else if (a.phase === 'hold') { a.front = a.reach; if (k >= 1) { next('recover'); m.dodgeBias = -a.side; dodge('sweep', a.side * (a.front - d.x) - CFG.DIVER_R); } }
      else { a.front = lerp(a.reach, edge, smooth(k)); m.gapT = 15; if (k >= 1) endAttack(true); }
    } else if (a.type === 'suction') {
      m.txT = a.cx; m.fastX = true;
      if (a.phase === 'anticipate') { m.gapT = 7; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { m.gapT = lerp(7, 5, k); S.flow.pull = 0.4 * k; if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') {
        m.gapT = 5; m.x = a.cx;
        const dx = a.cx - d.x, ad = Math.abs(dx);
        // the current drags the diver's line toward the mouth: weaker with distance, always beatable
        S.flow.x = sign(dx) * 2.9 / (1 + ad / 2.4) * smooth(Math.min(1, k * 3));
        S.flow.pull = 1;
        a.minMargin = Math.min(a.minMargin, ad - (M.suckHalf + CFG.DIVER_R));
        if (k >= 1) { next('recover'); S.flow.x = 0; m.dodgeBias = sign(d.x - a.cx); dodge('suction', a.minMargin); }
      } else { S.flow.pull = Math.max(0, 1 - k); m.gapT = 15; m.retreat = 6; if (k >= 1) endAttack(true); }
    }
  }

  function stepMonster(dt) {
    const m = S.mon, d = S.diver;
    m.t += dt;
    // interest: treasure (added on collect) plus depth and time; it cools slowly
    m.interest = Math.max(0, m.interest + (0.06 + 0.3 * clamp(S.depthM() / 1000, 0, 1) - M.interestDecay * (m.interest > 40 ? 1 : 0.4)) * dt);
    m.aggr = aggression();
    if (!m.hunting && m.aggr > 0.55) { m.hunting = true; emit('hunting', { on: true }); }
    else if (m.hunting && m.aggr < 0.46 && S.depthM() < 700) { m.hunting = false; emit('hunting', { on: false }); }
    // what it learns: how often the diver changes direction, where it likes to be
    const sv = Math.abs(d.vx) > 1.2 ? sign(d.vx) : 0;
    if (sv && sv !== m.lastVxSign) { if (m.lastVxSign) m.jitter += 1; m.lastVxSign = sv; }
    m.jitter = Math.max(0, m.jitter - m.jitter * 0.35 * dt);
    m.laneX = damp(m.laneX, d.x, 0.25, dt);
    m.dodgeBias *= Math.exp(-0.08 * dt);

    m.gapT = 18; m.txT = m.x; m.fastX = false; m.lockY = null; m.retreat = 0;
    S.flow.x = 0; if (!m.attack) S.flow.pull = Math.max(0, S.flow.pull - dt * 2);
    const canAttack = S.state === GS.PLAYING && (S.depthM() > M.firstAttackM || m.interest > 25);
    const pocket = aheadPocket(24);

    switch (m.state) {
      case MS.DORMANT:
        m.gapT = 34; m.txT = 0; m.eye = damp(m.eye, 0, 2, dt);
        if (S.state === GS.PLAYING && S.runT > M.firstEyeS) setMode(MS.STALKING, brng.range(5, 8));
        break;
      case MS.STALKING:
      case MS.HUNTING: {
        const hunting = m.hunting;
        if (hunting !== (m.state === MS.HUNTING)) setMode(hunting ? MS.HUNTING : MS.STALKING, Math.max(1.5, m.dur - m.t));
        m.wanderT -= dt;
        if (m.wanderT <= 0) {
          m.wanderT = brng.range(2.5, 5);
          m.wanderX = clamp(m.laneX + brng.sign() * brng.range(1.5, 5), -6.5, 6.5);
          if (brng.chance(hunting ? 0.08 : 0.2)) m.hideT = brng.range(1.8, 3.2); // slips away into the dark
        }
        if (pocket && S.o2 < 40) m.wanderX = pocket.x; // it waits where you have to go
        m.hideT = Math.max(0, m.hideT - dt);
        m.gapT = m.hideT > 0 ? 30 : hunting ? lerp(13.5, 11.5, m.aggr) : lerp(19, 15.5, m.aggr) + Math.sin(S.t * 0.3) * 1.5;
        m.txT = m.wanderX;
        m.eye = damp(m.eye, m.hideT > 0 ? 0.15 : 0.35 + 0.45 * clamp(m.interest / 60, 0, 1) + (hunting ? 0.15 : 0), 2, dt);
        if (m.t > m.dur && canAttack && m.hideT <= 0) {
          m.encounters++;
          m.chain = hunting ? (m.aggr > 0.8 ? brng.int(2, 3) : brng.int(1, 2)) : 1;
          setMode(MS.APPROACHING, brng.range(2.2, 3.4) * lerp(1, 0.7, m.aggr));
        }
        break;
      }
      case MS.APPROACHING: {
        m.gapT = lerp(10.5, 9, m.aggr);
        m.txT = predictX(0.6);
        m.eye = damp(m.eye, 0.9, 3, dt);
        // it drags the water with it
        S.flow.x = clamp((m.x - d.x) * 0.12, -0.6, 0.6);
        if (m.t > m.dur && d.y - m.y < 12) {
          const plan = chooseAttack();
          if (plan) startAttack(plan);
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
          const base = m.hunting ? [3.5, 6] : [7, 12];
          setMode(m.hunting ? MS.HUNTING : MS.STALKING, brng.range(base[0], base[1]) * lerp(1, 0.75, m.aggr) * (pocket && S.o2 < 25 ? 1.6 : 1));
        }
        break;
    }

    // movement: hold a gap below the diver, glide toward its chosen x
    if (m.lockY != null) m.y = m.lockY;
    else {
      const gap = d.y - m.y;
      let rel = clamp((gap - m.gapT) * 1.1, -6 - m.retreat, m.state === MS.APPROACHING || m.state === MS.ATTACKING ? 7 : 3.5);
      m.y += (d.vy + rel) * dt;
      // never drift into the diver outside an attack
      if (!m.attack && d.y - m.y < 7.5) m.y = d.y - 7.5;
    }
    const vmax = m.fastX ? 12 : m.state === MS.APPROACHING ? 5 : 2.4;
    m.vx = approach(m.vx, clamp((m.txT - m.x) * 1.6, -vmax, vmax), (m.fastX ? 30 : 6) * dt);
    if (!(m.attack && m.attack.type === 'lunge' && m.attack.phase === 'execute')) m.x = clamp(m.x + m.vx * dt, -7, 7);

    // it disturbs the world: jellies shy away, an air pocket may waver
    for (const j of W.jellies) {
      const p = S.jellyPos(j, _q), dx = p.x - m.x, dy = p.y - (m.y - 3);
      const near = m.state !== MS.DORMANT && Math.abs(dy) < 8 && Math.abs(dx) < 6;
      j.push = damp(j.push, near ? clamp(sign(dx) * (6 - Math.abs(dx)) * 0.12, -JELLY.push, JELLY.push) : 0, 1.5, dt);
    }
    if (m.state === MS.APPROACHING || m.state === MS.ATTACKING) {
      for (const p of W.pockets) {
        if (p.used || p.unstable || Math.hypot(p.x - m.x, p.y - m.y) > 6) continue;
        p.unstable = 1; // decided once per pocket
        if (brng.chance(0.25)) { p.unstable = 2; p.driftTo = sign(m.x - p.x) * -0.8; emit('disturb', { id: p.id }); }
      }
    }
    for (const p of W.pockets) if (p.unstable === 2) { const t = clamp(p.x + p.driftTo, -3.6, 3.6) - p.x; p.drift = damp(p.drift, t, 1.2, dt); }
  }

  // ---- the step -----------------------------------------------------------------
  S.step = function (dt) {
    dt = Math.min(dt, 1 / 20);
    S.t += dt;
    const d = S.diver;
    if (S.state === GS.READY) { d.y = CFG.START_Y; return; }
    if (S.state === GS.DYING) {
      S.dyingT -= dt;
      const c = S.run.cause, m = S.mon;
      if (c === 'monster') { d.x = damp(d.x, m.x, 6, dt); d.y = damp(d.y, m.y - 1, 6, dt); m.y += d.vy * dt * 0.2; }
      else if (c === 'oxygen') { d.vy = approach(d.vy, -0.8, 3 * dt); d.y += d.vy * dt; d.vx *= Math.exp(-2 * dt); d.x += d.vx * dt; }
      else { d.vx *= Math.exp(-8 * dt); d.vy *= Math.exp(-6 * dt); d.y += d.vy * dt; }
      if (S.dyingT <= 0) go(GS.OVER);
      return;
    }
    if (S.state !== GS.PLAYING) return;
    S.runT += dt;
    stepDiver(dt);
    stepMonster(dt);
    collect();
    breathe(dt);
    // lethal contact: jellyfish, then the predator
    for (const j of W.jellies) if (Math.abs(j.y0 - d.y) < 2.5 && jellyHit(j, d)) { die('jelly', { id: j.id }); break; }
    if (S.state === GS.PLAYING) { const h = monsterHits(d); if (h) die('monster', { part: h }); }
    // the world streams on ahead and is forgotten behind
    W.gen(d.y - CFG.GEN.look);
    W.ensureAir(d, S.o2s());
    if ((S.cullT = (S.cullT || 0) + dt) > 0.5) { S.cullT = 0; W.cull(d.y + CFG.GEN.cullAbove); }
    const r = S.run;
    r.depthM = d.maxDepth;
    r.score = r.treasure + r.bonus + Math.floor(r.depthM * CFG.DEPTH_PTS);
  };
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

// ---- 03_audio.js ----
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
  A.start = () => { noise(0.7, 'lowpass', 1400, 0.8, 0.08, 300, 0, 0.6); tone(220, 0.4, 'sine', 0.03, 180, 0, 0.6); };
  return A;
}

// ---- 04_render.js ----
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
      o.glow.material.opacity = (0.4 + 0.12 * pulse) * (0.8 + bgU.bio.value * 0.5);
    });
  const _jp = {};

  // air pockets: a luminous cluster of bubbles, single use, dissipates when breathed
  const airT = tex(Art.airBubble());
  const NAB = 9;
  const pockets = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g); g.position.z = 0.6;
      const glow = new THREE.Sprite(spriteMat(glowAir, { blending: ADD, opacity: 0.5 })); g.add(glow);
      const bubs = [];
      for (let i = 0; i < NAB; i++) { const b = new THREE.Sprite(spriteMat(airT, { opacity: 0.9 })); g.add(b); bubs.push(b); }
      return { root: g, glow, bubs, gone: 0 };
    },
    (o, p) => {
      o.gone = p.used ? 1 : 0;
      o.seed = (p.id * 7.13) % 1;
      o.root.scale.setScalar(p.r / 1.15);
    },
    (o, p) => {
      const vis = near(p.y) && o.gone < 1;
      o.root.visible = vis; if (!vis) return;
      if (p.used) o.gone = Math.min(1, o.gone + time_dt / 0.45);
      const g = o.gone, wob = p.unstable === 2 ? Math.sin(time * 9 + o.seed * 9) * 0.06 : 0;
      o.root.position.set(p.x + p.drift + wob, p.y, 0.6);
      o.glow.scale.setScalar((2.9 + 0.25 * Math.sin(time * 1.8 + o.seed * 7)) * (1 + g * 0.8));
      o.glow.material.opacity = (0.42 + 0.12 * Math.sin(time * 2.2 + o.seed * 5)) * (1 - g) * (p.missed ? 0.6 : 1);
      for (let i = 0; i < NAB; i++) {
        const b = o.bubs[i], u = i / NAB, a = u * TAU + o.seed * 6;
        // each bubble rises through the cluster and slips back in at the bottom
        const rise = (time * (0.22 + u * 0.12) + u * 3.7 + o.seed) % 1;
        const rr = (0.25 + 0.45 * ((i * 0.37) % 1)) * (1 + g * 2.5);
        b.position.set(Math.cos(a + time * 0.4) * rr * 0.9, lerp(-0.55, 0.55, rise) + g * (1.2 + u), 0.02);
        const sz = (0.16 + 0.2 * ((i * 0.61) % 1)) * (1 - g * 0.6);
        b.scale.setScalar(sz);
        b.material.opacity = Math.sin(rise * Math.PI) * 0.95 * (1 - g);
      }
    });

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
  const st = { fade: 0 };
  R.flash = (v, rgb) => { flash = Math.max(flash, v); if (rgb) ovU.flashCol.value.set(rgb[0], rgb[1], rgb[2]); else ovU.flashCol.value.set(1, 0.95, 0.8); };
  R.push = v => { camPush = Math.max(camPush, v); };
  R.setFade = v => { st.fade = v; };
  R.onDeath = cause => {
    death = { cause, t: 0 };
    if (cause === 'jelly') { R.flash(0.85, [0.75, 0.95, 1]); R.burst(sim.diver.x, sim.diver.y, [0.6, 0.95, 1], 26, 4, 0.9, 0); }
  };
  R.onBreath = (x, y, big) => { R.burst(x, y, [1, 0.97, 0.85], big ? 34 : 24, 2.6, 1.1, 2.2); R.flash(0.08); };
  R.resetRun = () => { death = null; st.fade = 0; diver.visible = true; ovU.close.value = 0; camPush = 0; };
  R.snapCamera = () => { camY = cameraTarget(sim); };
  const _eye = new THREE.Vector3();
  function cameraTarget(S) {
    const d = S.diver;
    if (S.state === GS.READY) return d.y - viewH * 0.06;
    return d.y - viewH * 0.2; // the diver rides in the upper third: you see what is coming
  }

  R.render = function (dt, S) {
    time += dt; time_dt = Math.max(1e-3, dt); frame++;
    const d = S.diver, m = S.mon, a = m.attack, state = S.state, playing = state === GS.PLAYING;
    const o2 = clamp(S.o2 / CFG.O2.max, 0, 1), grace = S.grace >= 0;
    const depthM = S.depthM();
    if (death) death.t += dt;

    // camera
    camY = damp(camY, cameraTarget(S), state === GS.READY ? 2.5 : 6, dt);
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
    rocks.sync(W.rocks, S); treasures.sync(W.treasures, S); jellies.sync(W.jellies, S); pockets.sync(W.pockets, S);

    // ---- diver
    diver.position.x = d.x; diver.position.y = d.y + (state === GS.READY ? Math.sin(time * 1.6) * 0.08 : 0);
    let wantRot = (state === GS.READY ? 0 : Math.PI) - d.vx * 0.05;
    if (death && death.cause === 'jelly') wantRot += Math.sin(time * 40) * 0.25 * Math.max(0, 1 - death.t * 1.5);
    if (death && death.cause === 'oxygen') wantRot = Math.PI * 0.55 + Math.sin(time * 0.8) * 0.1;
    flipRot = damp(flipRot, wantRot, 9, dt);
    diverMesh.rotation.z = flipRot;
    const breathK = S.breathT > 0 ? Math.sin((0.9 - S.breathT) / 0.9 * Math.PI) : 0;
    diverMesh.scale.setScalar(1 + breathK * 0.14);
    const kickRate = state === GS.READY ? 2.5 : death ? (death.cause === 'oxygen' ? 0.6 : 0) : lerp(4.5, 7, o2);
    kick += dt * kickRate;
    diverT.offset.x = (Math.floor(kick) % 4) * 0.25;
    // the lamp dims with the air; it flickers when the tank is empty
    let lampA = state === GS.READY ? 0.42 : lerp(0.14, 0.46, Math.pow(o2, 0.7)) + 0.05 * Math.sin(time * 3);
    if (grace) lampA *= 0.55 + 0.45 * (Math.sin(time * 23) > -0.3 ? 1 : 0.2);
    lampA += breathK * 0.25;
    if (death) lampA *= death.cause === 'oxygen' ? Math.max(0, 1 - death.t / 1.2) : Math.max(0, 1 - death.t * 2);
    lamp.material.opacity = lampA;
    lamp.scale.setScalar(lerp(2.0, 2.7, o2) + breathK * 0.6);
    ring.material.opacity = state === GS.READY ? 0.25 + 0.25 * Math.sin(time * 3) : Math.max(0, ring.material.opacity - dt * 2);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
    // exhaust: fewer bubbles as the air thins
    bubT0 -= dt;
    if (bubT0 <= 0 && (playing || state === GS.READY)) {
      bubT0 = state === GS.READY ? 0.7 : grace ? 1.6 : lerp(1.3, 0.3, o2);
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
    const hidden = m.hideT > 0 && (m.state === MS.STALKING || m.state === MS.HUNTING);
    const baseVis = { DORMANT: 0.22, STALKING: 0.5, HUNTING: 0.7, APPROACHING: 0.8, ATTACKING: 1, RECOVERING: 0.55 }[m.state] || 0.5;
    vis = damp(vis, hidden ? 0.12 : baseVis, hidden ? 0.8 : 1.5, dt);
    C.position.x = m.x; C.position.y = m.y + MON_DY;
    const breathe = Math.sin(time * (m.hunting ? 1.1 : 0.6));
    CI.scale.set(MON_SCALE * (1 + breathe * 0.012), MON_SCALE * (1 + breathe * 0.02), MON_SCALE);
    let tilt = clamp((d.x - m.x) * 0.025, -0.1, 0.1) * vis + clamp(-m.vx * 0.012, -0.08, 0.08);
    let jaw = (m.state === MS.APPROACHING ? 0.3 : m.hunting ? 0.26 : 0.2) + breathe * 0.02;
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
      }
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
    const threat = m.state === MS.DORMANT ? 0 : clamp(1 - (gap - 3) / 18, 0, 1) * (a ? 1 : m.state === MS.APPROACHING ? 0.85 : m.hunting ? 0.7 : 0.45);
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
      if (m.state !== MS.DORMANT && !hidden) {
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
      const close = m.state !== MS.DORMANT && !hidden && Math.hypot(dcx, dcy) < 14;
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

// ---- 05_game.js ----
// =====================================================================
// GREED — the Bit: input, minimal HUD, run flow, feedback, persistence,
// records and local playtest metrics.
// =====================================================================
const SAVE_KEY = 'greed.v2';
const RECORD = { free: 'score', daily: 'daily_score' };
const fmt = n => Math.round(n).toLocaleString('en-US');
const CAUSE_TEXT = { jelly: 'STUNG BY A JELLYFISH', monster: 'TAKEN BY THE DEEP', oxygen: 'OUT OF AIR' };
const O2_SEGS = 10;

window.plethoraBit = {
  meta: { title: 'GREED', runtime: 'plethora-bit@2', tags: ['arcade', 'endless', 'survival', 'risk', 'underwater', '3d'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    const area = () => ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };

    // ---- persistence: one record per device; written once per finished run ----------
    const blankMetrics = () => ({ runs: 0, timeS: 0, depthM: 0, deaths: { jelly: 0, monster: 0, oxygen: 0 }, pockets: 0, missed: 0, graceSaves: 0, attacks: 0, dodges: 0, nearMisses: 0, treasure: { pearl: 0, relic: 0, abyssal: 0 }, earlyDeaths: 0 });
    const defaults = () => ({ v: 2, best: 0, deepest: 0, runs: 0, daily: { day: '', best: 0 }, metrics: blankMetrics() });
    let save = defaults();
    try {
      const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null;
      if (s && typeof s === 'object' && s.v === 2) {
        const d = defaults();
        save = Object.assign(d, s, { daily: Object.assign(d.daily, s.daily || {}), metrics: Object.assign(blankMetrics(), s.metrics || {}) });
        const bm = blankMetrics();
        save.metrics.deaths = Object.assign(bm.deaths, (s.metrics || {}).deaths || {});
        save.metrics.treasure = Object.assign(bm.treasure, (s.metrics || {}).treasure || {});
        for (const k of ['best', 'deepest', 'runs']) if (!(save[k] >= 0)) save[k] = 0;
      }
    } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const todayKey = () => { const t = new Date(); return t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(); };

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
@keyframes gcrit{50%{opacity:.25}}
.greed .g-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .6s}
.greed .g-title h1{margin:0;font-weight:400;font-size:84px;letter-spacing:.32em;text-indent:.32em;line-height:.9;color:#f2e7b8;text-shadow:0 2px 30px rgba(40,30,0,.25)}
.greed .g-tag{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:19px;letter-spacing:.02em;color:#2b3326;margin-top:6px}
.greed .g-hint{position:absolute;left:0;right:0;text-align:center;font-size:15px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.82);transition:opacity .5s}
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
.greed .g-board{font-size:11px;letter-spacing:.2em;color:rgba(239,230,192,.4);margin-top:14px;min-height:1em}
.greed .hide{opacity:0}
.greed .gone{display:none}
</style>
<div class="g-score hide" aria-live="off">0</div>
<div class="g-mult hide"></div>
<div class="g-o2 hide" aria-hidden="true">${'<i></i>'.repeat(O2_SEGS)}</div>
<div class="g-title"><h1>GREED</h1><div class="g-tag">The more you want, the deeper you go.</div></div>
<div class="g-hint hide">TOUCH TO DIVE</div>
<div class="g-stats hide"><div class="g-statline"></div><div class="g-modes"><button class="g-mode" data-mode="free" aria-pressed="true">THE ABYSS</button><button class="g-mode" data-mode="daily" aria-pressed="false">TODAY'S ABYSS</button></div></div>
<div class="g-result hide gone">
  <div class="g-k" style="margin-top:0">FINAL SCORE</div><div class="g-v big g-rs"></div>
  <div class="g-k">DEPTH REACHED</div><div class="g-v g-rd"></div>
  <div class="g-k">PERSONAL BEST</div><div class="g-v g-rb"></div>
  <div class="g-cause"></div>
  <div class="g-board"></div>
  <div class="g-again">TOUCH TO DIVE AGAIN</div>
</div>`;
    const $ = s => ui.querySelector(s);
    const H = {
      score: $('.g-score'), mult: $('.g-mult'), o2: $('.g-o2'), segs: ui.querySelectorAll('.g-o2 i'), title: $('.g-title'), hint: $('.g-hint'), stats: $('.g-stats'), statline: $('.g-statline'),
      result: $('.g-result'), rs: $('.g-rs'), rd: $('.g-rd'), rb: $('.g-rb'), cause: $('.g-cause'), board: $('.g-board'), again: $('.g-again'), modes: ui.querySelectorAll('.g-mode')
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
    const localBest = m => m === 'daily' ? (save.daily.day === todayKey() ? save.daily.best : 0) : save.best;
    const bestFor = m => cloudBest[m] != null ? cloudBest[m] : localBest(m);
    let music = null;
    const startMusic = () => {
      if (music || !caps.backgroundMusic || !ctx.music) return;
      try { ctx.music.unlock(); music = ctx.music.play({ preset: 'drone', volume: 0.16, intensity: 0.15, fadeInMs: 3000, scale: 'minor' }); } catch (e) { music = null; }
    };

    // ---- run setup ---------------------------------------------------------------
    let mode = 'free', attempt = 0;
    const seedFor = m => (window.__GREED_DEV && window.__GREED_SEEDS && window.__GREED_SEEDS.length ? window.__GREED_SEEDS.shift() : m === 'daily' ? dailySeed() : (Math.random() * 4294967296) >>> 0);
    let run = {}, shownScore = -1, screen = 'title'; // title | play | result
    function newRun() {
      sim.reset(seedFor(mode), mode);
      R.resetRun(); R.snapCamera();
      run = { lockUntil: 0, submitted: false, finished: false, slow: 0, newBest: false, prevBest: save.best, multT: 0 };
      if (scoreTrack) try { scoreTrack.reset(); } catch (e) { }
      shownScore = -1; setScore(0);
    }
    newRun();

    // ---- layout --------------------------------------------------------------------
    function layout() {
      const a = area(), h = ctx.height;
      R.layout(ctx.width, ctx.height);
      H.score.style.top = (a.top + 14) + 'px';
      H.mult.style.top = (a.top + 44) + 'px';
      const gh = Math.round(h * 0.26);
      H.o2.style.left = (a.left + 12) + 'px';
      H.o2.style.top = Math.round(a.top + (h - a.top - a.bottom) * 0.5 - gh / 2) + 'px';
      H.o2.style.height = gh + 'px';
      H.title.style.top = Math.max(a.top + 40, h * 0.13) + 'px';
      H.title.querySelector('h1').style.fontSize = Math.min(84, ctx.width * 0.2) + 'px';
      H.hint.style.top = (h * 0.62) + 'px';
      H.stats.style.bottom = (a.bottom + 10) + 'px';
      H.result.style.top = Math.max(a.top + 50, h * 0.22) + 'px';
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
        if (save.deepest > 0) parts.push(Math.round(save.deepest) + ' M');
        H.statline.textContent = parts.join('  ·  ');
      }
    }
    function showHud(on) { H.score.classList.toggle('hide', !on); H.o2.classList.toggle('hide', !on); if (!on) H.mult.classList.add('hide'); }
    function setMode(m) {
      if (screen === 'play' || mode === m) return;
      mode = m;
      H.modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'));
      newRun();
      screen = 'title'; showResult(false); showTitle(true);
      readStanding(m);
    }
    H.modes.forEach(b => ctx.listen(b, 'click', e => { e.stopPropagation(); audio.unlock(); setMode(b.dataset.mode); }));
    H.modes.forEach(b => ctx.listen(b, 'pointerdown', e => e.stopPropagation()));

    // ---- start / retry -------------------------------------------------------------
    function beginRun() {
      if (screen === 'result') { if (performance.now() < run.lockUntil) return false; newRun(); showResult(false); }
      if (sim.state !== GS.READY) return false;
      if (!sim.start()) return false;
      audio.unlock(); startMusic(); audio.start();
      screen = 'play';
      showTitle(false); showHud(true);
      attempt++;
      try { ctx.platform.start({ mode, attempt }); } catch (e) { }
      try { ctx.platform.interact({ type: 'dive' }); } catch (e) { }
      haptic('light');
      return true;
    }

    // ---- input: one finger drags the diver sideways; it holds its line when you let go ----
    let ptr = null, anchorX = 0, anchorTx = 0, keyAxis = 0;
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
    const local = e => { const r = canvas.getBoundingClientRect(); return e.clientX - r.left; };
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (ptr != null) return; // a second finger never does anything
      if (screen !== 'play') { if (!beginRun()) return; }
      if (!sim.isPlaying()) return;
      ptr = e.pointerId; anchor(local(e));
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    }, { passive: false });
    ctx.listen(canvas, 'pointermove', e => { if (e.pointerId === ptr && sim.isPlaying()) steerTo(local(e)); });
    const up = e => { if (e.pointerId === ptr) ptr = null; }; // the diver keeps its x
    ctx.listen(canvas, 'pointerup', up);
    ctx.listen(canvas, 'pointercancel', up);
    ctx.listen(canvas, 'lostpointercapture', up);
    ctx.listen(canvas, 'contextmenu', e => e.preventDefault());
    ctx.listen(window, 'keydown', e => {
      if (e.repeat) return;
      const k = e.key;
      if (k === ' ' || k === 'Enter') { if (e.preventDefault) e.preventDefault(); if (screen !== 'play') beginRun(); }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyAxis = -1; if (screen !== 'play') beginRun(); }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyAxis = 1; if (screen !== 'play') beginRun(); }
      if (k === 'm' || k === 'M') { audio.setMuted(!audio.muted); try { if (music) music.setVolume(audio.muted ? 0 : 0.16); } catch (er) { } }
    });
    ctx.listen(window, 'keyup', e => {
      const k = e.key;
      if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyAxis < 0) keyAxis = 0;
      if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyAxis > 0) keyAxis = 0;
    });

    // ---- HUD -------------------------------------------------------------------------
    function setScore(v) { v = Math.floor(v); if (v !== shownScore) { shownScore = v; H.score.textContent = fmt(v); } }
    let o2Shown = -1, o2Cls = '';
    function hudO2() {
      const f = clamp(sim.o2 / CFG.O2.max, 0, 1), on = Math.ceil(f * O2_SEGS - 1e-6);
      if (on !== o2Shown) { o2Shown = on; H.segs.forEach((s, i) => s.classList.toggle('off', i >= on)); }
      const cls = sim.grace >= 0 ? 'crit' : f < 0.25 ? 'low' : '';
      if (cls !== o2Cls) { H.o2.classList.remove('low', 'crit'); if (cls) H.o2.classList.add(cls); o2Cls = cls; }
    }

    // ---- results -------------------------------------------------------------------
    function showResult(on) {
      H.result.classList.toggle('gone', !on);
      if (on) { void H.result.offsetWidth; H.result.classList.remove('hide'); } else H.result.classList.add('hide');
    }
    function finishRun() {
      if (run.finished) return;
      run.finished = true;
      const r = sim.run, score = r.score, depth = Math.round(r.depthM);
      // persistence: personal best, deepest, local metrics
      save.runs++;
      const prevBest = bestFor(mode);
      run.newBest = score > prevBest && score > 0;
      if (score > save.best) save.best = score;
      if (cloudBest[mode] != null) cloudBest[mode] = Math.max(cloudBest[mode], score);
      save.deepest = Math.max(save.deepest, depth);
      if (mode === 'daily') { const day = todayKey(); if (save.daily.day !== day) save.daily = { day, best: 0 }; save.daily.best = Math.max(save.daily.best, score); }
      const M = save.metrics;
      M.runs++; M.timeS += sim.runT; M.depthM += r.depthM; M.deaths[r.cause] = (M.deaths[r.cause] || 0) + 1;
      M.pockets += r.pockets; M.missed += r.missed; M.graceSaves += r.graceUsed; M.attacks += r.attacks; M.dodges += r.dodges; M.nearMisses += r.nearMisses;
      for (const k of ['pearl', 'relic', 'abyssal']) M.treasure[k] += r.count[k];
      if (sim.runT < 20) M.earlyDeaths++;
      persist();

      H.rs.textContent = fmt(score);
      H.rd.textContent = depth + ' M';
      const best = Math.max(prevBest, score);
      H.rb.textContent = fmt(best) + (run.newBest ? '  NEW' : '');
      H.rb.classList.toggle('new', run.newBest);
      H.cause.textContent = CAUSE_TEXT[r.cause] || '';
      H.board.textContent = '';
      H.again.classList.add('hide');
      showResult(true); showHud(false);
      screen = 'result';
      run.lockUntil = performance.now() + 700;
      ctx.timeout(() => { if (screen === 'result') H.again.classList.remove('hide'); }, 700);
      R.setFade(0.82);

      // record: one submit per run, fenced to this attempt; replay never waits on it
      const myAttempt = attempt;
      if (scoreTrack && !run.submitted) {
        run.submitted = true;
        try { scoreTrack.set(score); } catch (e) { }
        const ch = RECORD[mode];
        Promise.resolve().then(() => scoreTrack.submit(ch, { label: fmt(score), metadata: { mode, depth, cause: r.cause } }))
          .then(res => { if (res && res.isPersonalBest && !destroyed && mode === 'free') cloudBest.free = Math.max(cloudBest.free || 0, score); })
          .then(() => scoreTrack.leaderboard(ch, { scope: 'global', period: mode === 'daily' ? 'daily' : 'all_time', limit: 3 }))
          .then(lb => {
            if (destroyed || myAttempt !== attempt || screen !== 'result' || !lb) return;
            const rows = (lb.rows || lb.entries || []).slice(0, 3).map((x, i) => (i + 1) + '. ' + String(x.username || x.displayName || x.name || '—').slice(0, 14).toUpperCase() + ' ' + fmt(x.value != null ? x.value : x.score || 0));
            const me = lb.viewerRank && lb.viewerRank.rank != null ? '  ·  YOU #' + lb.viewerRank.rank : '';
            H.board.textContent = rows.length ? rows.join('   ') + me : '';
          })
          .catch(err => {
            if (destroyed || myAttempt !== attempt) return;
            try { ctx.platform.error({ stage: 'record', message: String((err && (err.code || err.message)) || err) }); } catch (e) { }
          });
      }
      try { ctx.platform.complete({ score, mode, depth, cause: r.cause }); } catch (e) { }
      if (run.newBest && score >= 1500) { try { ctx.pulse.complete({ score, mode, depth, implicitText: fmt(score) + ' from ' + depth + ' m down' }); } catch (e) { } }
    }

    // ---- events from the simulation -> feedback -----------------------------------------
    const panOf = x => clamp(x / CFG.HALF_W, -1, 1) * 0.6;
    const RGB = { pearl: [1, 0.9, 0.6], relic: [1, 0.78, 0.35], abyssal: [0.6, 0.9, 1] };
    function onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'collect':
            R.burst(e.x, e.y, RGB[e.kind], e.kind === 'abyssal' ? 40 : e.kind === 'relic' ? 22 : 10, e.kind === 'abyssal' ? 4 : 2.5, e.kind === 'pearl' ? 0.8 : 1.2);
            if (e.kind === 'pearl') { audio.pearl(panOf(e.x)); haptic('light'); }
            else if (e.kind === 'relic') { audio.relic(panOf(e.x)); haptic('medium'); }
            else { audio.abyssal(panOf(e.x)); haptic('success'); R.flash(0.3); try { ctx.platform.milestone('abyssal'); } catch (er) { } }
            H.score.classList.remove('pulse'); void H.score.offsetWidth; H.score.classList.add('pulse');
            if (e.mult > 1) { H.mult.textContent = '×' + e.mult; H.mult.classList.remove('hide'); }
            try { ctx.platform.interact({ type: 'collect', kind: e.kind }); } catch (er) { }
            break;
          case 'streakEnd': H.mult.classList.add('hide'); break;
          case 'breath':
            R.onBreath(e.x, e.y, e.big); audio.breath(panOf(e.x), e.big); haptic('light');
            try { ctx.platform.interact({ type: 'breath' }); } catch (er) { }
            break;
          case 'gasp': audio.gasp(); haptic('warning'); break;
          case 'disturb': audio.disturb(0); break;
          case 'mstate':
            if (e.from === MS.DORMANT) audio.eyeOpen();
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
            break;
          }
          case 'dodge':
            audio.dodge(e.close);
            if (e.close) { run.slow = 0.3; R.push(1); R.burst(sim.diver.x, sim.diver.y, [1, 0.95, 0.75], 14, 3, 0.8); haptic('light'); }
            break;
          case 'death':
            R.onDeath(e.cause);
            if (e.cause === 'jelly') { audio.zap(); haptic('error'); }
            else if (e.cause === 'monster') { audio.caught(); haptic('error'); }
            else { audio.drown(); haptic('heavy'); }
            if (music) try { music.duck(0.9, 2500); } catch (er) { }
            ptr = null;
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
      if (screen === 'play') {
        setScore(sim.run.score); hudO2();
        if (scoreTrack) { try { if (scoreTrack.value !== sim.run.score) scoreTrack.set(sim.run.score); } catch (e) { } }
      }
      const threat = R.threat || 0;
      audio.update(dt, clamp(sim.depthM() / 1200, 0, 1), threat, clamp(sim.mon.eye, 0, 1), sim.mon.attack ? 1 : 0, clamp(sim.o2 / CFG.O2.max, 0, 1), sim.isPlaying());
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
    if (window.__GREED_DEV) window.__greed = { sim, R, get screen() { return screen; }, setMode, save: () => save, toScreen: (x, y) => R.worldToScreen(x, y, {}), unitsPerPx: () => R.unitsPerPx(), G: { CFG, JELLY, clamp, makeRng } };
  }
};

})();
