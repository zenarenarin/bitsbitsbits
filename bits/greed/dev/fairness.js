// Fairness checks for the endless generator.
// 1) static: over thousands of metres, a path always exists through every band and to every air pocket
// 2) oracle: a perfect-information diver (predator and oxygen off) plans through the real jelly motion;
//    any jelly death means the generator made something unavoidable.
// node dev/fairness.js [seeds] [depthUnits]
const G = require('./simload');
const { createSim, createWorld, CFG, JELLY, clamp } = G;
const SEEDS = +process.argv[2] || 30, DEPTH = +process.argv[3] || 1500;
const MARG = +(process.env.MARG || 0.25), LEAD = +(process.env.LEAD || 2);

let staticFail = 0, pocketFail = 0, pocketGapMax = 0, overTreasure = 0, inRock = 0;
for (let sd = 1; sd <= SEEDS; sd++) {
  const W = createWorld(sd * 101);
  W.gen(-DEPTH);
  for (let y = -10; y > -DEPTH + 20; y -= 8) if (!W.reach(y, y - 10)) { staticFail++; break; }
  const ps = W.pockets.slice().sort((a, b) => b.y - a.y);
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const set = W.reach(p.y + 7, p.y);
    if (!set || !set.some(s => s[1] > p.x - p.r * 0.75 && s[0] < p.x + p.r * 0.75)) pocketFail++;
    if (i) { const dt = (ps[i - 1].y - p.y) / G.fallSpeed(G.metresAt(p.y)); pocketGapMax = Math.max(pocketGapMax, dt); }
    if (W.rocks.some(b => Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r)) inRock++;
  }
  for (const t of W.treasures) {
    for (const j of W.jellies) { const c = j.cov; if (!j.cross && t.x > c.x0 && t.x < c.x1 && t.y < c.yTop && t.y > c.yBot) overTreasure++; }
    if (W.rocks.some(b => Math.hypot(b.x - t.x, b.y - t.y) < b.r)) inRock++;
  }
}
console.log(`static: ${SEEDS} worlds x ${DEPTH * 2} m  blockedBands=${staticFail} unreachablePockets=${pocketFail} maxScheduledPocketGap=${pocketGapMax.toFixed(1)}s jellyOverTreasure=${overTreasure} insideRock=${inRock}`);

// ---- oracle ----
CFG.M.firstEyeS = 1e9; // predator never wakes
let deaths = 0, metres = 0;
for (let sd = 1; sd <= SEEDS; sd++) {
  const s = createSim(); s.reset(sd * 977); s.start();
  const jp = {};
  const DT = 0.05, H = 60, NX = 93, X0 = -CFG.HALF_W, DX = (2 * CFG.HALF_W) / (NX - 1);
  let plan = null, planT = 0;
  while (s.state === 'PLAYING' && s.diver.y > -DEPTH) {
    s.o2 = 100;
    if (!plan || s.t - planT > 0.1) {
      // DP over (time, x) through predicted jelly positions and rocks; pick a surviving path
      const d = s.diver, v = Math.max(1, -d.vy || CFG.FALL.v0), stepX = 1;
      let alive = new Array(NX).fill(false); const start = Math.round((d.x - X0) / DX); alive[clamp(start, 0, NX - 1)] = true;
      const parents = [];
      let ok = true;
      for (let k = 1; k <= H; k++) {
        const tt = k * DT, yy = d.y - v * tt, nxt = new Array(NX).fill(false), par = new Int16Array(NX).fill(-1);
        const hazards = [];
        for (const j of s.world.jellies) { if (Math.abs(j.y0 - yy) > 2.5) continue; const p = s.jellyPosAt(j, s.t + tt, jp); hazards.push([p.x, p.y, j.s]); }
        for (let i = 0; i < NX; i++) {
          const x = X0 + i * DX;
          let bad = false;
          for (const [hx, hy, hs] of hazards) {
            const by = hy + JELLY.bellDy * hs, ty = clamp(yy, hy + JELLY.tentBot * hs, hy + JELLY.tentTop * hs);
            if (Math.hypot(x - hx, yy - by) < JELLY.bellR * hs + CFG.DIVER_R + MARG || Math.hypot(x - hx, yy - ty) < JELLY.tentR * hs + CFG.DIVER_R + MARG) { bad = true; break; }
          }
          if (!bad) for (const b of s.world.rocks) if (Math.hypot(x - b.x, yy - b.y) < b.r + CFG.DIVER_R) { bad = true; break; }
          if (bad) continue;
          for (let q = Math.max(0, i - stepX); q <= Math.min(NX - 1, i + stepX); q++) if (alive[q]) { nxt[i] = true; par[i] = q; break; }
        }
        parents.push(par); alive = nxt;
        if (!alive.some(Boolean)) { ok = false; break; }
      }
      if (ok) {
        // walk back from the surviving cell nearest the centre
        let i = -1, best = 1e9; for (let q = 0; q < NX; q++) if (alive[q] && Math.abs(X0 + q * DX) < best) { best = Math.abs(X0 + q * DX); i = q; }
        const path = [i]; for (let k = parents.length - 1; k > 0; k--) { i = parents[k][i]; path.push(i); }
        path.reverse(); plan = path.map(q => X0 + q * DX); planT = s.t;
      } else plan = null;
    }
    const idx = Math.min(plan ? plan.length - 1 : 0, Math.round((s.t - planT) / DT) + 1);
    if (plan) s.steer(plan[Math.min(idx + LEAD, plan.length - 1)] - s.diver.nudge);
    s.step(1 / 120);
    for (const e of s.drain()) if (e.type === 'death' && process.env.DBG) { const j = s.world.jellies.find(q => q.id === e.id); const p = s.jellyPos(j); console.log('  KILLER', JSON.stringify({ px: p.x, py: p.y, s: j.s, x0: j.x0, y0: j.y0, ampX: j.ampX, cross: j.cross, dx: s.diver.x, dy: s.diver.y })); }
  }
  metres += s.run.depthM;
  if (s.run.cause === 'jelly' && process.env.DBG) { const d = s.diver; console.log('  diver', d.x.toFixed(2), d.y.toFixed(2), 'vx', d.vx.toFixed(2), 'tx', d.tx.toFixed(2), 'plan', plan ? plan.slice(0, 6).map(v => v.toFixed(2)).join(',') : null, 'age', (s.t - planT).toFixed(2)); for (const j of s.world.jellies) { const p = s.jellyPos(j); if (Math.abs(p.y - d.y) < 2) for (const b of s.world.rocks) if (Math.abs(b.y - d.y) < 2.5) console.log('  rock', b.x.toFixed(2), b.y.toFixed(2), 'r', b.r.toFixed(2)); console.log('  jelly', p.x.toFixed(2), p.y.toFixed(2), 's', j.s.toFixed(2), 'cross', j.cross, 'push', j.push); } }
  if (s.run.cause === 'jelly') { deaths++; console.log('oracle jelly death seed', sd * 977, 'at', s.run.depthM.toFixed(0), 'm'); }
}
console.log(`oracle: ${SEEDS} runs, ${(metres / SEEDS).toFixed(0)} m avg, jelly deaths=${deaths}`);
