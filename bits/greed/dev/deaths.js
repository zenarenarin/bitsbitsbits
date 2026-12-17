// Print the situation at each death for an archetype: node dev/deaths.js <arch> [n]
const G = require('./simload');
const { play } = require('./bots');
const arch = process.argv[2] || 'survivor', n = +process.argv[3] || 20;
const orig = G.createSim;
for (let i = 0; i < n; i++) {
  const r = play(arch, 1000 + i);
  console.log(arch, 1000 + i, r.cause, 'depth', r.depth.toFixed(0), 't', r.t.toFixed(1), 'pockets', r.run.pockets, 'missed', r.run.missed);
}
