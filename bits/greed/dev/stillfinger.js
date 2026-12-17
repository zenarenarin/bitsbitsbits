// Hold a still finger at a fixed x and dive: count runs where descent stalls > 1.5 s.
const { createSim } = require('./simload');
let stalls = 0, runs = 0;
for (let seed = 1; seed <= 120; seed++) for (const x of [-4, -2.5, -1, 0, 1, 2.5, 4]) {
  const s = createSim(); s.reset(seed, 'free'); s.begin(); s.steer(x); s.drain();
  let still = 0, worst = 0;
  for (let i = 0; i < 120 * 30 && s.diver.y > -130 && s.isDiving(); i++) {
    s.step(1 / 120); s.drain();
    if (s.diver.vy > -0.5) still += 1 / 120; else still = 0;
    worst = Math.max(worst, still);
  }
  runs++; if (worst > 1.5) { stalls++; if (stalls < 6) console.log('stall seed', seed, 'x', x, 'y', s.diver.y.toFixed(1), worst.toFixed(1)); }
}
console.log('stalls', stalls, '/', runs);
