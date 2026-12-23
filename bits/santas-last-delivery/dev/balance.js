// How long do people last? Reaction lag, limited hand speed, aiming error and lapses.   node dev/balance.js
const fs = require('fs'), path = require('path');
const { createSim } = new Function(fs.readFileSync(path.join(__dirname, '../src/01_sim.js'), 'utf8') + ';return {createSim}')();
const TUNE = { fall: 2.9, gap: 1.25, ramp: 1, blue: 0.2, gold: 0.06 }, GEO = { w: 172, rowY: [50, 79, 108], catchY: 314, groundAt: () => 332 };
const rngOf = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
for (const [name, lag, speed, err, lapse] of [['beginner', 0.5, 150, 9, 0.04], ['average', 0.34, 260, 6.5, 0.015], ['good', 0.24, 420, 4.5, 0.006], ['expert', 0.17, 650, 3, 0.002]]) {
  const R = [];
  for (let seed = 1; seed <= 60; seed++) {
    const r = rngOf(seed * 77), s = createSim(GEO, TUNE, rngOf(seed), () => {}), g = () => (r() + r() + r() + r() - 2) * 1.73; const seen = {}; let x = 86;
    while (!s.over && s.t < 1200) {
      const q = s.presents.filter(p => s.t - p.spawnT > lag && !(seen[p.id] && seen[p.id].skip)).sort((a, b) => a.landT - b.landT)[0];
      if (q) { if (!seen[q.id]) seen[q.id] = { e: g() * err, at: s.t + lag * 0.5, skip: r() < lapse }; if (!seen[q.id].skip && s.t > seen[q.id].at) { const d = q.x + seen[q.id].e - x; x += Math.sign(d) * Math.min(Math.abs(d), speed / 120); } }
      s.sleigh.target = x; s.step(1 / 120);
    }
    R.push([s.t, s.score, s.wave]);
  }
  const f = i => { const a = R.map(q => q[i]).sort((p, q) => p - q); return `${Math.round(a[6])} / ${Math.round(a[30])} / ${Math.round(a[54])}`; };
  console.log(name.padEnd(9), 'secs p10/50/90', f(0), '| score', f(1), '| wave', f(2));
}
