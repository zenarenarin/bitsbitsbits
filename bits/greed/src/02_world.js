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
