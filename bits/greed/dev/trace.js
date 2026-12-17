// Trace one bot run: node dev/trace.js arch seed
const G = require('./simload');
const { createSim, GS, CS_NAME } = G;
const s = createSim(); const seed = +process.argv[3] || 1000; s.reset(seed);
s.begin(); let t = 0, k = 0;
const arch = process.argv[2] || 'greedy';
let huntT = 0;
while (t < 90 && s.state !== GS.ESCAPED && s.state !== GS.CAUGHT) {
  const d = s.diver, c = s.creature;
  if (s.isDiving()) { if (arch === 'greedy' ? (c.state === 3 && (huntT += 1 / 60) > 1.2) || -d.y > 125 : -d.y > +arch) s.release(); }
  s.steer(d.x * 0.95);
  s.step(1 / 60); t += 1 / 60;
  for (const e of s.drain()) if (e.type !== 'collect') console.log(t.toFixed(2), e.type, JSON.stringify(e).slice(0, 120));
  if (++k % 30 === 0) console.log(t.toFixed(2), s.state, 'y', d.y.toFixed(1), 'cy', c.y.toFixed(1), 'gap', (d.y - c.y).toFixed(1), CS_NAME[c.state], 'A', s.aware.toFixed(0), 'P', s.run.profile.toFixed(2), 'att', c.attack ? c.attack.type + ':' + c.attack.phase : '-', 'haul', s.run.haul);
}
