// Headless checks of the rules in src/01_sim.js.   node dev/test_sim.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/01_sim.js'), 'utf8');
const { createSim, difficulty, TYPES, KEY_SPEED, CATCH_HALF, SLEIGH_HALF } = new Function(src + ';return {createSim,difficulty,TYPES,KEY_SPEED,CATCH_HALF,SLEIGH_HALF}')();
const TUNE = { fall: 2.9, gap: 1.25, ramp: 1, blue: 0.2, gold: 0.06 };
const rngOf = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const GEOS = {
  phone: { w: 172, rowY: [50, 79, 108], catchY: 314, groundAt: () => 332 },
  narrow: { w: 160, rowY: [40, 64, 88], catchY: 240, groundAt: () => 258 },
  desktop: { w: 180, rowY: [24, 47, 70], catchY: 190, groundAt: () => 208 }
};
let passed = 0;
const check = (name, fn) => { try { fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };
function make(geo, seed, tune) { const log = [], s = createSim(GEOS[geo], tune || TUNE, rngOf(seed), (n, d) => log.push([n, d])); return { s, log }; }

check('three misses end the run: exactly one life each, one event each', () => {
  for (let seed = 1; seed < 60; seed++) {
    const { s, log } = make('phone', seed); s.sleigh.target = null;
    const seen = new Set(); let lives = 3, n = 0;
    while (!s.over && n++ < 1e6) {
      const at = log.length; s.sleigh.x = -500; s.step(1 / 120); // parked out of reach is clamped, so push it aside each step
      s.sleigh.x = s.next() && s.next().x > 86 ? 12 : 160;
      for (const [k, p] of log.slice(at)) if (k === 'miss') { assert(!seen.has(p.id), 'double miss'); seen.add(p.id); lives--; }
      assert.strictEqual(s.lives, lives);
    }
    assert(s.over); assert.strictEqual(s.missed, 3); assert.strictEqual(s.lives, 0);
    assert.strictEqual(log.filter(e => e[0] === 'over').length, 1);
    const before = JSON.stringify([s.score, s.t]); for (let i = 0; i < 500; i++) s.step(1 / 120); assert.strictEqual(JSON.stringify([s.score, s.t]), before);
  }
});
check('score is the sum of 10 / 25 / 50, streak resets on a miss', () => {
  const { s, log } = make('phone', 7); let sum = 0, streak = 0, i = 0;
  for (let n = 0; n < 120 * 150 && !s.over; n++) {
    const p = s.next(); s.sleigh.target = p ? (p.id % 23 === 0 ? (p.x > 86 ? 12 : 160) : p.x) : null; s.step(1 / 120);
    for (; i < log.length; i++) { if (log[i][0] === 'catch') { sum += { red: 10, blue: 25, gold: 50 }[log[i][1].type]; streak++; } if (log[i][0] === 'miss') streak = 0; }
    assert.strictEqual(s.score, sum); assert.strictEqual(s.streak, streak);
  }
  assert(sum > 0 && s.missed > 0);
});
check('perfect keyboard-speed play never loses a life in 40 waves (every seed, every screen)', () => {
  for (const g of Object.keys(GEOS)) for (let seed = 1; seed <= 25; seed++) {
    const { s } = make(g, seed); let n = 0;
    while (s.wave <= 40 && !s.over && n++ < 3e6) {
      const p = s.next() || (s.plans[0] ? s.plans[0] : null);
      // look at whichever is due first, released or not
      const q = s.plans.concat(s.presents).sort((a, b) => a.landT - b.landT)[0] || p;
      const d = q ? q.x - s.sleigh.x : 0; s.sleigh.target = null; s.sleigh.dir = Math.abs(d) < 1.8 ? 0 : Math.sign(d);
      s.step(1 / 120);
    }
    assert.strictEqual(s.missed, 0, `${g} seed ${seed} wave ${s.wave} missed ${s.missed}`);
  }
});
check('presents never overlap in the air, and always start under a real tree', () => {
  for (const g of Object.keys(GEOS)) for (let seed = 1; seed <= 12; seed++) {
    const { s, log } = make(g, seed); let i = 0, most = 0;
    for (let n = 0; n < 120 * 240; n++) {
      const q = s.plans.concat(s.presents).sort((a, b) => a.landT - b.landT)[0]; if (q) s.sleigh.target = q.x; s.step(1 / 120);
      for (; i < log.length; i++) if (log[i][0] === 'release') { const p = log[i][1]; assert(Math.abs(p.x - p.tree.x) <= 1, 'spawned ' + (p.x - p.tree.x) + ' from its tree'); }
      const a = s.presents; most = Math.max(most, a.length);
      for (let x = 0; x < a.length; x++) for (let y = x + 1; y < a.length; y++) assert(Math.abs(a[x].x - a[y].x) >= 11 || Math.abs(a[x].y - a[y].y) >= 11, 'overlap');
      for (const p of a) assert(p.x > SLEIGH_HALF - 6 && p.x < GEOS[g].w - SLEIGH_HALF + 6);
    }
    assert(most >= 3, 'never more than ' + most + ' at once');
  }
});
check('every tree gets used', () => {
  const { s, log } = make('phone', 3); for (let n = 0; n < 120 * 200; n++) { const p = s.next(); if (p) s.sleigh.target = p.x; s.step(1 / 120); }
  const xs = {}; let i = 0; for (const [k, p] of log) if (k === 'release') { const key = p.tree.toX + ',' + p.tree.toY; xs[key] = (xs[key] || 0) + 1; i++; }
  assert(Object.keys(xs).length >= 15);
});
check('same outcome at any step rate from 20 to 240 Hz, no tunnelling', () => {
  for (const hz of [20, 30, 60, 240]) { const { s } = make('phone', 11); for (let n = 0; n < hz * 200; n++) { const q = s.next(); if (q) s.sleigh.target = q.x; s.step(1 / hz); } assert.strictEqual(s.missed, 0, hz + 'Hz missed ' + s.missed); assert(s.caught > 100); }
});
check('collision edges: touching the rim zone catches, one pixel outside does not', () => {
  for (const type of ['red', 'blue', 'gold']) for (const [off, want] of [[TYPES[type].halfW + CATCH_HALF - 0.5, 'caught'], [TYPES[type].halfW + CATCH_HALF + 0.5, 'missed']]) {
    const { s } = make('phone', 5); s.sleigh.x = 86; s.phase = 'drop'; s.diff.quota = 0;
    const p = { id: 999, type, tree: s.trees[0], x: 86 + off, y0: 200, y: 200, v: 90, spawnT: s.t, landT: 9, state: 'falling' }; s.presents.push(p);
    for (let n = 0; n < 400 && p.state === 'falling'; n++) s.step(1 / 120); assert.strictEqual(p.state, want, type + ' ' + off);
  }
});
check('sleigh stays inside the field', () => {
  const { s } = make('phone', 1); for (const [d, t] of [[1, null], [-1, null], [0, 9999], [0, -9999]]) { s.sleigh.dir = d; s.sleigh.target = t; for (let n = 0; n < 200; n++) { s.step(1 / 120); assert(s.sleigh.x >= 12 && s.sleigh.x <= 160); } }
});
check('difficulty rises strictly for 200 waves and stays below keyboard reach', () => {
  for (let w = 1; w < 200; w++) { const a = difficulty(w, TUNE), b = difficulty(w + 1, TUNE); assert(b.fall < a.fall && b.gap < a.gap && b.reach > a.reach && b.reach < KEY_SPEED); }
});
check('songs: every melody fills its bars exactly', () => {
  const S = new Function(fs.readFileSync(path.join(__dirname, '../src/02_audio.js'), 'utf8') + ';return SONGS')();
  for (const k of Object.keys(S)) { assert.strictEqual(S[k].len, S[k].bass.length * S[k].barSteps, k + ' ' + S[k].len); S[k].lead.forEach(n => assert(n[0] > 100 && n[0] < 2500)); }
});
console.log(passed + ' passed');
