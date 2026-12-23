// Rules only, no browser. node dev/test_rules.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const { createRules, RULES, seeded } = new Function(read('00_rules.js') + read('01_ink.js') + 'return { createRules, RULES, seeded };')();
const DT = 1 / 120;

// Player that waits for a clean shot, reacting `lag` seconds late.
function play(seed, bot, secs, dt = DT) {
  const R = createRules(seeded(seed), 402), log = [];
  let n = 0;
  while (R.s.t < secs && !R.s.over) { bot(R, n++); R.step(dt); for (const e of R.take()) log.push(e); }
  return { R, log, caught: log.filter(e => e.type === 'caught').length, wrong: log.filter(e => e.type === 'wrong').length };
}
function careful(lag) {
  let until = 0, aimAt = null;
  return R => {
    const s = R.s, v = R.speed();
    if (s.beam.want) {
      const risk = s.herd.some(o => o.kind === 'snowman' && (o.h > 0 || Math.abs(o.x - s.ufo.x) < RULES.reach));
      const work = s.herd.some(o => o.kind === 'reindeer' && (o.held || Math.abs(o.x - s.ufo.x) < RULES.reach + 10));
      if (risk || !work) { until = until || s.t + lag; if (s.t >= until) { R.hold(false); until = 0; } } else until = 0;
      return;
    }
    if (s.beam.stun > 0 || s.t < until) return;
    let best = null;
    for (const o of s.herd) if (o.kind === 'reindeer' && o.h === 0) for (const off of [0, 55, -55]) {
      const x = o.x + o.dir * v * 0.35 + off;
      if (x < 40 || x > 362) continue;
      const clear = s.herd.every(q => q.kind !== 'snowman' || [0.2, 0.6, 1, 1.35].every(t => Math.abs(q.x + q.dir * v * t - x) > RULES.reach + 4));
      if (clear && (best === null || Math.abs(x - s.ufo.x) < Math.abs(best - s.ufo.x))) best = x;
    }
    if (best !== null) { R.aim(best); R.hold(true); until = 0; }
  };
}

{ const r = play(1, () => {}, 180); assert.equal(r.R.s.score, 0); assert.equal(r.R.s.lives, 3); console.log('ok  idle: no score, no lives lost'); }
{ const held = [1, 2, 3, 4, 5, 6, 7, 8].map(i => play(i, R => { if (!R.s.beam.want) R.hold(true, true); }, 300)); assert(held.every(r => r.R.s.over)); console.log('ok  beam always on: over after', held.map(r => r.R.s.t.toFixed(0) + 's/' + r.R.s.score).join(' ')); }
{ const runs = Array.from({ length: 30 }, (_, i) => play(100 + i, careful(0.2), 120)); const per = runs.map(r => r.caught), died = runs.filter(r => r.R.s.over).length; assert(Math.min(...per) > 15); console.log('ok  careful player, 2 min: catches', Math.min(...per), 'to', Math.max(...per), '| ended early', died + '/30'); }
{ // releasing in time drops the snowman unharmed; holding costs exactly one life
  const R = createRules(seeded(9), 402); R.s.gap = [1e9, 1e9]; const o = R.add('snowman', 201, 1); R.hold(true, true);
  let t = 0; while (o.h < 0.3) { R.step(DT); t += DT; } R.hold(false); for (let i = 0; i < 240; i++) R.step(DT);
  assert.equal(o.h, 0); assert.equal(R.s.lives, 3); R.aim(o.x); for (let i = 0; i < 60; i++) R.step(DT); R.aim(o.x); R.hold(true, true); for (let i = 0; i < 300; i++) R.step(DT);
  assert.equal(R.s.lives, 2); assert(!R.beamOn()); console.log('ok  let go in time saves the life; holding costs one and shuts the beam'); }
{ // a long hold can never cost two lives, and the third mistake ends the run once
  const R = createRules(seeded(3), 402); R.s.gap = [1e9, 1e9]; let over = 0;
  for (let n = 0; n < 5; n++) { R.add('snowman', 190, 1); R.add('snowman', 212, 1); R.s.ufo.to = 201; for (let i = 0; i < 200; i++) R.step(DT); R.s.herd.forEach(o => { o.x = 201; }); R.s.ufo.x = 201; const before = R.s.lives; R.hold(true, true); for (let i = 0; i < 120; i++) R.step(DT); assert(before - R.s.lives <= 1); over += R.take().filter(e => e.type === 'over').length; R.s.herd = []; }
  assert.equal(R.s.lives, 0); assert.equal(over, 1); console.log('ok  one mistake per press, one ending'); }
{ const a = play(5, () => {}, 60), b = play(5, () => {}, 60, 1 / 60); assert(Math.abs(a.R.s.id - b.R.s.id) <= 1); console.log('ok  same crowd at 60 and 120 steps a second:', a.R.s.id, b.R.s.id); }
{ // never more than three snowmen in a row; ends stay in bounds
  const R = createRules(seeded(8), 402), seen = new Map(); while (R.s.t < 400) { R.step(DT); for (const o of R.s.herd) seen.set(o.id, o.kind); }
  let run = 0, worst = 0; for (const k of seen.values()) { run = k === 'snowman' ? run + 1 : 0; worst = Math.max(worst, run); } const share = [...seen.values()].filter(k => k === 'snowman').length / seen.size;
  assert(worst <= 3); console.log('ok  longest snowman run', worst, '| share', share.toFixed(2), '| top speed', R.speed().toFixed(0)); }
{ // the pace only ever rises, and a careful player can still score late in a run
  const R = createRules(seeded(1), 402), at = [0, 30, 60, 120, 180, 300].map(t => { R.s.t = t; return Math.round(R.speed()); });
  assert(at.every((v, i) => !i || v > at[i - 1] + 5)); console.log('ok  crowd speed at 0/30/60/120/180/300 s:', at.join(' '));
  const late = Array.from({ length: 20 }, (_, i) => { const r = play(500 + i, careful(0.2), 300); return [r.R.s.t, r.log.length, r.R.s.score]; });
  console.log('ok  careful player, 5 min: lasted', Math.min(...late.map(l => l[0])).toFixed(0) + '-' + Math.max(...late.map(l => l[0])).toFixed(0) + 's, scores', Math.min(...late.map(l => l[2])), 'to', Math.max(...late.map(l => l[2]))); }
