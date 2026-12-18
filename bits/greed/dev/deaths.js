// Print the situation at each death for an archetype: node dev/deaths.js <arch> [n]
const G = require('./simload');
const { ARCH, makeBot, applyInput } = require('./bots');
const arch = process.argv[2] || 'skilled', n = +process.argv[3] || 40;
const tally = {};
for (let i = 0; i < n; i++) {
  const seed = 1000 + i, A = ARCH[arch], s = G.createSim(), rng = G.makeRng(seed * 7 + 3);
  s.reset(seed);
  const bot = makeBot(s, A, rng, G);
  let t = 0, held = false, last = null, lastAtk = null;
  while (t < 420 && s.state !== G.GS.OVER) {
    held = applyInput(s, bot(t), held);
    s.step(1 / 60); t += 1 / 60;
    if (s.mon.attack) lastAtk = { type: s.mon.attack.type, phase: s.mon.attack.phase, guard: !!s.mon.attack.guard };
    for (const e of s.drain()) if (e.type === 'death') last = { e, st: s.state, atk: s.mon.attack ? { type: s.mon.attack.type, guard: !!s.mon.attack.guard } : lastAtk, m: { x: s.mon.x.toFixed(1), gap: (s.diver.y - s.mon.y).toFixed(1), st: s.mon.state }, d: { x: s.diver.x.toFixed(2), y: s.diver.y.toFixed(1), vy: s.diver.vy.toFixed(1) }, esc: s.dive.escT > 0 };
  }
  if (last) {
    const k = last.e.cause + (last.e.cause === 'monster' ? ':' + (last.atk ? last.atk.type + (last.atk.guard ? '(guard)' : '') : 'none') + ':' + last.e.part + (last.esc ? ':escaping' : ':diving') : '');
    tally[k] = (tally[k] || 0) + 1;
    if (process.argv[4]) console.log(seed, k, JSON.stringify(last.m), JSON.stringify(last.d), 't', t.toFixed(1));
  }
}
console.log(arch, tally);
