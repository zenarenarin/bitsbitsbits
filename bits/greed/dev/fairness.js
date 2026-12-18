// Static fairness checks on generated worlds and per-dive layouts.
// node dev/fairness.js [worlds]
// - every band of the shaft has a lane at escape speed (rocks and jellyfish together)
// - no treasure or vent inside rock or a jellyfish's reach (danger relics sit just outside it)
// - every checkpoint chamber is clear of rock and jellyfish
// - every piece sits where the round trip from the pocket above fits the tank
const G = require('./simload');
const { createSim, CFG, GS, JELLY } = G;
const { makeBot, ARCH, applyInput } = require('./bots');
const N = +process.argv[2] || 20;
const tot = { blockedBands: 0, treasureInRock: 0, treasureInJelly: 0, ventBad: 0, cpDirty: 0, unaffordable: 0, layouts: 0, items: 0, cps: 0 };
for (let i = 0; i < N; i++) {
  const seed = 7000 + i;
  const s = createSim(); s.reset(seed);
  const W = s.world;
  // the bot plays so the layouts are the ones a real run sees
  const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
  let t = 0, held = false;
  const seen = new Set();
  const audit = () => {
    for (const tr of W.treasures) {
      if (seen.has(tr.id)) continue; seen.add(tr.id); tot.items++;
      const r = G.TREASURE[tr.type].r;
      if (W.rocks.some(b => Math.hypot(b.x - tr.x, b.y - tr.y) < b.r + r * 0.6)) tot.treasureInRock++;
      if (W.jellies.some(j => !j.dead && !j.cross && tr.x > j.cov.x0 + 0.05 && tr.x < j.cov.x1 - 0.05 && tr.y < j.cov.yTop && tr.y > j.cov.yBot)) tot.treasureInJelly++;
      { const top = W.pocketAbove(tr.y).y; if ((top - tr.y) / G.fallSpeed(G.metresAt(tr.y)) + (top - tr.y) / CFG.RISE.v > CFG.O2.tankS - 4) tot.unaffordable++; }
    }
    for (const v of W.vents) {
      if (seen.has('v' + v.id)) continue; seen.add('v' + v.id);
      if (W.rocks.some(b => Math.hypot(b.x - v.x, b.y - v.y) < b.r + v.r) || W.jellies.some(j => !j.dead && !j.cross && v.x > j.cov.x0 && v.x < j.cov.x1 && v.y < j.cov.yTop && v.y > j.cov.yBot)) tot.ventBad++;
    }
  };
  audit();
  while (t < 300 && s.state !== GS.OVER) {
    held = applyInput(s, bot(t), held); s.step(1 / 60); t += 1 / 60;
    for (const e of s.drain()) {
      if (e.type === 'checkpoint') {
        tot.cps++;
        const y = e.y;
        if (W.rocks.some(b => b.y - b.r < y + CFG.POCKET.clearUp - 0.01 && b.y + b.r > y - CFG.POCKET.clearDown + 0.6) || W.jellies.some(j => !j.dead && j.cov.yBot < y + CFG.POCKET.clearUp && j.cov.yTop > y - CFG.POCKET.clearDown)) tot.cpDirty++;
        tot.layouts++;
      }
    }
    if ((Math.round(t * 60) % 30) === 0) audit();
  }
  // lanes at escape speed through everything this run generated
  for (let y = -6; y > W.G.front + 8; y -= 4) if (!W.reach(y, y - 4)) tot.blockedBands++;
}
console.log(JSON.stringify(tot, null, 1));
const bad = tot.blockedBands + tot.treasureInRock + tot.treasureInJelly + tot.ventBad + tot.cpDirty + tot.unaffordable;
console.log(bad ? 'FAIL' : 'PASS');
process.exit(bad ? 1 : 0);
