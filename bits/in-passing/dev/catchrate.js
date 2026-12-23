// How often does "press and keep holding" from the pier lip catch the first ring,
// over every moment of the ring's cycle? (A novice presses at a random moment.)
const S = require('./simload');
let tot = 0, hit = 0;
for (let seed = 0; seed < 20; seed++) for (const kind of ['swing', 'swing2', 'trolley']) {
  const A = S.sysPier(-6, 0, 6, 'stone');
  const mod = S.GENS[kind](S.makeRng(500 + seed * 7), { x: 0, y: 0 }, 0.5);
  const W = S.makeWorld([A, ...mod.systems]);
  const per = mod.systems[0].params.period || (mod.systems[0].loop / mod.systems[0].params.speed);
  for (let t0 = 0; t0 < per; t0 += 0.1) {
    const p = S.makePlayer(A.surfaces[0], 5.7, t0); let t = t0; const dt = 1 / 120;
    t += dt; S.playerStep(p, W, t, dt, true, true);
    for (let i = 0; i < 240 && p.mode === 'air'; i++) { t += dt; S.playerStep(p, W, t, dt, true, false); }
    tot++; if (p.mode === 'hang') hit++;
  }
}
console.log('catch rate when pressing and holding at a random moment:', (100 * hit / tot).toFixed(1) + '%', `(${hit}/${tot})`);
