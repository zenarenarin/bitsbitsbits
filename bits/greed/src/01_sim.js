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
