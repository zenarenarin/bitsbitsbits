// Whole runs with real physics, no screen. Checks: nothing gets stuck or non-finite, green and amber always hold,
// an ornament is always playable, the same seed replays identically, every loss has a physical cause.
const load = require('./load_run'), { CONFIG, Run, explain } = load(); const { seeded } = require('./load');
const RUNS = +(process.argv[2] || 120); let bad = 0; const fail = m => { bad++; if (bad < 12) console.log('FAIL', m); };
function play(seed, style) {
  const log = [], out = { chain: 0, smash: 0, knock: 0, snaps: 0, promise: 0 }; let last = null;
  const run = new Run(CONFIG, seed, load.events((n, ...a) => { if (n === 'snapped') { out.snaps++; if (last && last.f.band < 2 && a[0] === last.item.branch0 && a[2].kind === 'overload') fail(`seed ${seed}: own branch snapped after a non-red preview`); } if (n === 'shatter') out.smash++; if (n === 'knock') out.knock++; if (n === 'hung') { last = { item: a[0], f: a[1] }; a[0].branch0 = a[0].branch; } if (n === 'toppled' && last && last.f.band < 2 && !out.snaps) fail(`seed ${seed}: toppled after a non-red preview`); }));
  const r = seeded(seed + 5); let steps = 0, idle = 0;
  while (run.state !== 'banked' && run.state !== 'lost' && steps < 60 * 400) {
    run.step(1000 / 60); steps++;
    for (const it of run.bodies.items) if (!Number.isFinite(it.body.position.x + it.body.position.y + it.body.angle)) { fail(`seed ${seed}: non-finite body`); return out; }
    if (run.state === 'settling' && ++idle > 60 * 8) { fail(`seed ${seed}: stuck settling`); break; } if (run.state !== 'settling') idle = 0;
    if (run.state === 'ready' && steps % 20 === 0) {
      const ps = run.structure.places(run.current); if (!ps.some(p => p.f.holds)) fail(`seed ${seed}: dealt an impossible ${run.current}`);
      const soft = ps.filter(p => p.f.band < 2), pool = style === 'wild' || !soft.length ? ps : soft, c = pool[Math.floor(r() * pool.length)];
      load.place(run, run.structure.branches.indexOf(c.b), c.slot);
    }
  }
  if (run.state === 'lost' && !explain(run.cause)) fail(`seed ${seed}: lost with no explanation`);
  out.state = run.state; out.placed = run.placed; out.score = run.score; out.sig = [run.placed, run.score, steps, ...run.bodies.items.map(i => i.body.position.x.toFixed(6))].join(); run.destroy(); return out;
}
const t0 = Date.now(); let steps = 0;
for (const style of ['wild', 'careful-then-greedy']) {
  const all = []; for (let i = 0; i < RUNS; i++) all.push(play(500 + i, style));
  const sum = k => all.reduce((s, o) => s + (o[k] || 0), 0), med = k => all.map(o => o[k]).sort((a, b) => a - b)[RUNS >> 1];
  console.log(style.padEnd(20), 'median placed', med('placed'), 'score', med('score'), '| snaps', sum('snaps'), 'runs with 2+ snaps', all.filter(o => o.snaps > 1).length, 'smashed', sum('smash'), 'knocked loose', sum('knock'), '|', JSON.stringify(all.reduce((m, o) => (m[o.state] = (m[o.state] || 0) + 1, m), {})));
}
for (let i = 0; i < 8; i++) if (play(900 + i, 'wild').sig !== play(900 + i, 'wild').sig) fail('seed ' + (900 + i) + ' did not replay identically');
console.log(bad ? bad + ' failures' : 'all invariants hold', ((Date.now() - t0) / 1000).toFixed(1) + 's'); process.exit(bad ? 1 : 0);
