// =====================================================================
// Rules. No drawing, no sound, no clock of its own: step(dt) advances a
// fixed slice and reports what happened through emit(name, data).
//
// Fairness is by construction. Presents are planned by LANDING time, in
// strict order, and the next landing is never scheduled sooner than
//     previous landing + |dx| / reach
// where reach is always below the keyboard speed. So a player standing under
// one present as it lands can always be under the next: every wave, however
// late, has a perfect route. Difficulty only takes away spare time.
// =====================================================================
const TYPES = {
  red: { points: 10, speed: 1, halfW: 4.5, h: 11 },
  blue: { points: 25, speed: 1.25, halfW: 4, h: 12 },
  gold: { points: 50, speed: 1, halfW: 4.5, h: 11 }
};
const LIVES = 3, KEY_SPEED = 205, DRAG_SPEED = 1400;
const SLEIGH_HALF = 12, CATCH_HALF = 12.5, CATCH_H = 12;
const TELL = 0.38;                 // seconds a tree shakes before letting go
const FORMATIONS = [
  { rows: [6, 5, 4], bend: 0 }, { rows: [4, 5, 6], bend: 0 }, { rows: [6, 5, 4], bend: 6 },
  { rows: [5, 6, 4], bend: 0 }, { rows: [4, 5, 6], bend: -6 }, { rows: [6, 5, 4], bend: -6 }
];
const mix = (a, b, k) => a + (b - a) * k;
const clampTo = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// k climbs from 0 towards 1 for ever, so every wave is harder than the last.
function difficulty(wave, tune) {
  const n = (wave - 1) * tune.ramp, k = n / (n + 5);
  return {
    k, fall: mix(tune.fall, 0.72, k), gap: mix(tune.gap, 0.24, k), reach: mix(80, 190, k),
    quota: Math.min(8 + wave * 2, 30), sway: Math.min(5, wave - 1), swayPeriod: mix(7, 4, k),
    blue: Math.min(0.6, tune.blue * (wave === 1 ? 0.6 : 1 + 0.6 * k)), gold: tune.gold
  };
}

// geo: { w, rowY:[y,y,y], catchY, groundAt(x) } in field pixels.
function createSim(geo, tune, rng, emit) {
  const s = {
    t: 0, score: 0, lives: LIVES, streak: 0, bestStreak: 0, caught: 0, missed: 0, wave: 0, over: false,
    phase: 'rest', phaseT: 0, presents: [], trees: [], plans: [], diff: null,
    sleigh: { x: geo.w / 2, target: null, dir: 0, moved: 0 }
  };
  let spacing = Math.floor((geo.w - 2 * 17) / 5);
  let planned = 0, lastLand = 0, lastX = geo.w / 2, pattern = [], waveStart = 0, nextId = 1, sinceGold = 0;

  function slots(f) {
    const out = [];
    f.rows.forEach((n, r) => { for (let i = 0; i < n; i++) { const u = i - (n - 1) / 2; out.push({ x: geo.w / 2 + u * spacing, y: geo.rowY[r] + Math.round(f.bend * (Math.abs(u) / 2.5 - 0.5)) }); } });
    return out;
  }
  function beginWave() {
    s.wave++; s.diff = difficulty(s.wave, tune);
    const f = slots(FORMATIONS[(s.wave - 1) % FORMATIONS.length]);
    f.forEach((p, i) => {
      const now = s.trees[i];
      s.trees[i] = { fromX: now ? now.x : p.x, fromY: now ? now.y : p.y, toX: p.x, toY: p.y, x: now ? now.x : p.x, y: now ? now.y : p.y, used: -99, tell: 0 };
    });
    planned = 0; pattern = []; s.phase = 'rest'; s.phaseT = s.wave === 1 ? 0.7 : 1.6;
    emit('wave', { wave: s.wave });
  }
  const swayAt = t => s.diff.sway * Math.sin((t - waveStart) / s.diff.swayPeriod * Math.PI * 2);
  const releaseY = tree => tree.toY + 15;
  const speedOf = type => (geo.catchY - TYPES.red.h - (geo.rowY[2] + 15)) / s.diff.fall * TYPES[type].speed;
  const fallTime = (tree, type) => (geo.catchY - TYPES[type].h - releaseY(tree)) / speedOf(type);

  // ---- which tree next ----
  const byX = () => s.trees.slice().sort((a, b) => a.toX - b.toX);
  function pick(list) { // prefer trees that have rested longest
    let best = null, bv = -1;
    for (const tr of list) { const v = Math.min(8, s.t - tr.used + 0.5) * (0.35 + rng()); if (v > bv) { bv = v; best = tr; } }
    return best;
  }
  function refill() {
    const all = byX(), n = all.length, roll = rng(), w = s.wave;
    const zone = (a, b) => all.slice(Math.floor(n * a), Math.ceil(n * b));
    if (w >= 2 && roll < 0.24) {                       // sweep across neighbours
      const flip = rng() < 0.5, from = rng() * 0.35, k = 5;
      for (let i = 0; i < k; i++) { const u = from + i * 0.13; pattern.push({ list: zone(flip ? 1 - u - 0.14 : u, flip ? 1 - u : u + 0.14), pace: i ? 0.62 : 1.1 }); }
    } else if (w >= 3 && roll < 0.46) {                // side to side
      const flip = rng() < 0.5 ? 1 : 0;
      for (let i = 0; i < 4; i++) pattern.push({ list: (i + flip) % 2 ? zone(0, 0.36) : zone(0.64, 1), pace: 1 });
    } else if (w >= 4 && roll < 0.68) {                // a tight flurry, then a breath
      const c = 0.12 + rng() * 0.6;
      for (let i = 0; i < 4; i++) pattern.push({ list: zone(c, c + 0.2), pace: i ? 0.46 : 1.3 });
    } else for (let i = 0; i < 4; i++) pattern.push({ list: all, pace: 0.8 + rng() * 0.4 });
  }
  function pickType() {
    sinceGold++;
    if (s.caught + s.missed + planned > 4 && sinceGold > 5 && rng() < s.diff.gold * 1.35) { sinceGold = 0; return 'gold'; }
    return rng() < s.diff.blue ? 'blue' : 'red';
  }
  // The earlier landing must also be the lower present for the whole descent.
  function crowded(p) {
    const others = s.plans.concat(s.presents.filter(q => q.state === 'falling'));
    for (const q of others) {
      if (Math.abs(q.x - p.x) > 13) continue;
      const t = Math.max(q.spawnT, p.spawnT), qy = q.y0 + q.v * (t - q.spawnT), py = p.y0 + p.v * (t - p.spawnT);
      if (qy - py < TYPES[p.type].h + 5) return true;
    }
    return false;
  }
  function plan() {
    if (!pattern.length) refill();
    const slot = pattern.shift(), type = pickType(), tree = pick(slot.list.length ? slot.list : s.trees), d = s.diff;
    const p = { id: nextId++, type, tree, x: 0, y0: releaseY(tree), v: speedOf(type), spawnT: 0, landT: 0 };
    const ft = fallTime(tree, type);
    p.landT = Math.max(lastLand + d.gap * slot.pace, s.t + TELL + ft);
    for (let i = 0; i < 400; i++) {
      p.spawnT = p.landT - ft; p.x = Math.round(tree.toX + swayAt(p.spawnT));
      if (p.landT >= lastLand + Math.abs(p.x - lastX) / d.reach + 0.03 && !crowded(p)) break;
      p.landT += 0.03;
    }
    tree.used = p.spawnT; lastLand = p.landT; lastX = p.x; planned++; s.plans.push(p);
  }

  function moveSleigh(dt) {
    const k = s.sleigh, before = k.x;
    if (k.dir) { k.target = null; k.x += k.dir * KEY_SPEED * dt; }
    else if (k.target !== null) { const d = k.target - k.x, m = DRAG_SPEED * dt; k.x = Math.abs(d) <= m ? k.target : k.x + Math.sign(d) * m; }
    k.x = clampTo(k.x, SLEIGH_HALF, geo.w - SLEIGH_HALF);
    k.moved = k.x - before;
  }
  // Rectangle against rectangle, swept down the last step.
  function inCatch(p, prevY) {
    const q = TYPES[p.type];
    return Math.abs(p.x - s.sleigh.x) < q.halfW + CATCH_HALF && p.y + q.h >= geo.catchY && prevY < geo.catchY + CATCH_H;
  }

  s.step = dt => {
    if (s.over) return;
    s.t += dt;
    moveSleigh(dt);
    if (s.phase === 'rest') {
      s.phaseT -= dt;
      const k = clampTo(1 - s.phaseT / 1.2, 0, 1), e = k * k * (3 - 2 * k);
      for (const tr of s.trees) { tr.x = mix(tr.fromX, tr.toX, e); tr.y = mix(tr.fromY, tr.toY, e); }
      if (s.phaseT <= 0) { s.phase = 'drop'; waveStart = s.t; lastLand = Math.max(lastLand, s.t); lastX = s.sleigh.x; }
    } else {
      const off = swayAt(s.t);
      for (const tr of s.trees) { tr.x = tr.toX + off; tr.y = tr.toY; tr.tell = 0; }
      while (planned < s.diff.quota && lastLand - s.t < s.diff.fall * 1.6 + 1) plan();
    }
    for (let i = 0; i < s.plans.length; i++) {
      const p = s.plans[i];
      if (p.spawnT - s.t < TELL) p.tree.tell = Math.max(p.tree.tell, 1 - (p.spawnT - s.t) / TELL);
      if (s.t < p.spawnT) continue;
      s.plans.splice(i--, 1);
      p.state = 'falling'; p.y = p.y0 + p.v * (s.t - dt - p.spawnT > 0 ? s.t - dt - p.spawnT : 0);
      s.presents.push(p); emit('release', p);
    }
    for (const p of s.presents) {
      const prevY = p.y; p.y = p.y0 + p.v * (s.t - p.spawnT);
      if (inCatch(p, prevY)) {
        p.state = 'caught'; s.caught++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.score += TYPES[p.type].points; emit('catch', p);
      } else if (p.y + TYPES[p.type].h >= geo.groundAt(p.x) + 2) {
        p.state = 'missed'; s.missed++; s.streak = 0; s.lives--; emit('miss', p);
        if (s.lives <= 0) { s.lives = 0; s.over = true; break; }
      }
    }
    s.presents = s.presents.filter(p => p.state === 'falling');
    if (s.over) { emit('over', {}); return; }
    if (s.phase === 'drop' && planned >= s.diff.quota && !s.plans.length && !s.presents.length) beginWave();
  };
  // The field changed shape: put the current wave on it and drop its unfinished
  // presents again from scratch, with no life or point gained or lost.
  s.refit = next => {
    const k = next.w / geo.w; geo = next; spacing = Math.floor((geo.w - 2 * 17) / 5);
    planned = Math.max(0, planned - s.plans.length - s.presents.length); s.plans = []; s.presents = []; pattern = [];
    s.sleigh.x = clampTo(s.sleigh.x * k, SLEIGH_HALF, geo.w - SLEIGH_HALF); s.sleigh.target = null;
    slots(FORMATIONS[(s.wave - 1) % FORMATIONS.length]).forEach((p, i) => { const t = s.trees[i]; t.fromX = t.toX = t.x = p.x; t.fromY = t.toY = t.y = p.y; t.tell = 0; });
    s.phase = 'rest'; s.phaseT = 0.7; lastLand = s.t;
  };
  // The next present to reach the sleigh: used by the title-screen demo and tests.
  s.next = () => { let b = null; for (const p of s.presents) if (!b || p.landT < b.landT) b = p; return b; };
  beginWave();
  return s;
}
