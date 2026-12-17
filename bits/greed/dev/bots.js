// Archetype playtests for the endless descent, driving the real simulation.
// node dev/bots.js [runs]            summary table per archetype
// node dev/bots.js 1 <arch> <seed>   trace one run
const G = require('./simload');
const { createSim, CFG, GS, MS, JELLY, clamp, sign } = G;
const RUNS = +process.argv[2] || 120;
const MAXT = 600;

// rd: reaction time; wrong: chance to misread an attack; greed: treasure appetite (0..1)
// air: oxygen % below which it goes for a pocket; skip: pockets it ignores on purpose
const ARCH = {
  survivor:     { rd: 0.15, wrong: 0.03, greed: 0, air: 101 },
  greedy:       { rd: 0.18, wrong: 0.06, greed: 1, air: 45 },
  skilled:      { rd: 0.12, wrong: 0.0, greed: 0.7, air: 80 },
  novice:       { rd: 0.35, wrong: 0.22, greed: 0.6, air: 60 },
  missFirst:    { rd: 0.15, wrong: 0.03, greed: 0.3, air: 101, skip: [1] },
  missTwo:      { rd: 0.15, wrong: 0.03, greed: 0.3, air: 101, skip: [1, 2] },
  lastGasp:     { rd: 0.15, wrong: 0.03, greed: 0.3, air: 6 },
  farmer:       { rd: 0.15, wrong: 0.03, greed: 1, air: 101, farm: true }
};

// The policy is self-contained (only s, A, rng and G = {CFG, JELLY, clamp}) so dev/record.js can
// run the very same bot inside the page.
function makeBot(s, A, rng, G) {
  const { CFG, JELLY, clamp } = G;
  const b = { seenAttack: null, decided: null, wrongPick: false, pocketsSeen: new Set(), skipIds: new Set(), lastDecide: -1, want: 0, breaths: 0, lastBreathId: null, farmIds: new Set(), wanderX: 0 };
  const jp = {};
  const W = () => s.world;
  function jellyRisk(x, d) {
    // straight-line approach to x; does any jelly or rock meet the diver on the way?
    const v = Math.max(1, -d.vy || CFG.FALL.v0), vl = CFG.STEER.maxV * 0.7;
    let risk = 0;
    for (const j of W().jellies) {
      const dy = d.y - j.y0; if (dy < -1.5 || dy > 10) continue;
      for (let k = -6; k <= 6; k++) {
        const tt = Math.max(0, dy / v + k * 0.06);
        const px = d.x + clamp(x - d.x, -vl * tt, vl * tt), yy = d.y - v * tt;
        const p = s.jellyPosAt(j, s.t + tt, jp);
        const by = p.y + JELLY.bellDy * j.s, ty = clamp(yy, p.y + JELLY.tentBot * j.s, p.y + JELLY.tentTop * j.s);
        const dist = Math.min(Math.hypot(px - p.x, yy - by) - JELLY.bellR * j.s, Math.hypot(px - p.x, yy - ty) - JELLY.tentR * j.s) - CFG.DIVER_R;
        if (dist < 0.4) risk += 10 + (0.4 - dist) * 20;
      }
    }
    for (const b of W().rocks) {
      const dy = d.y - b.y; if (dy < -1 || dy > 6) continue;
      const tt = dy / v, px = d.x + clamp(x - d.x, -vl * tt, vl * tt);
      if (Math.abs(px - b.x) < b.r + CFG.DIVER_R + 0.15) risk += 4;
    }
    return risk;
  }
  function decide() {
    const d = s.diver, m = s.mon, a = m.attack;
    // 1. answer the predator
    if (a && a.phase !== 'recover') {
      if (a !== b.seenAttack) { b.seenAttack = a; b.wrongPick = rng() < A.wrong; b.decided = null; }
      const R = CFG.DIVER_R;
      if (a.type === 'lunge') {
        if (b.decided == null || (a.phase === 'telegraph' && !b.lockedFor) || b.lockedFor !== a && a.phase === 'telegraph') {
          if (a.phase === 'telegraph') b.lockedFor = a;
          const off = CFG.M.jaw + R + 0.6;
          const L = a.targetX - off, Rr = a.targetX + off;
          const cands = [L, Rr].map(x => clamp(x, -CFG.HALF_W, CFG.HALF_W)).filter(x => Math.abs(x - a.targetX) >= off - 0.25).sort((p, q) => (Math.abs(p - d.x) + 3 * jellyRisk(p, d)) - (Math.abs(q - d.x) + 3 * jellyRisk(q, d)));
          b.decided = b.wrongPick ? d.x : (cands[0] != null ? cands[0] : d.x);
        }
        return b.decided;
      }
      if (a.type === 'sweep') return b.wrongPick ? d.x : clamp(a.reach - a.side * (R + 1.2), -CFG.HALF_W, CFG.HALF_W);
      if (a.type === 'suction') {
        const off = CFG.M.suckHalf + R + 1.6;
        const opts = [a.cx - off, a.cx + off].filter(x => Math.abs(x) < CFG.HALF_W);
        opts.sort((p, q) => Math.abs(p - d.x) - Math.abs(q - d.x));
        return b.wrongPick ? d.x : (opts[0] != null ? opts[0] - s.diver.nudge * 0 : d.x);
      }
    }
    // 2. air
    const pockets = W().pockets.filter(p => !p.used && !p.missed && p.y < d.y + 0.3 && d.y - p.y < 30).sort((p, q) => q.y - p.y);
    for (const p of pockets) if (!b.pocketsSeen.has(p.id)) { b.pocketsSeen.add(p.id); if (A.skip && A.skip.includes(b.pocketsSeen.size)) b.skipIds.add(p.id); }
    const pk = pockets.find(p => !b.skipIds.has(p.id));
    if (pk && (s.o2 < A.air || (A.air > 100))) return pk.x + pk.drift;
    // 3. treasure
    if (A.greed > 0) {
      let best = null, bv = 0;
      for (const tr of W().treasures) {
        if (tr.taken) continue;
        const dy = d.y - tr.y; if (dy < 0.4 || dy > 12) continue;
        const reachable = Math.abs(tr.x - d.x) < dy / 3.6 * CFG.STEER.maxV * 0.6;
        if (!reachable) continue;
        const v = tr.value / (1 + dy * 0.15) * (A.greed + (tr.type === 'abyssal' ? A.greed : 0));
        if (v > bv) { bv = v; best = tr; }
      }
      if (best) return best.x;
    }
    return d.x;
  }
  const bot = function (t) {
    if (t - b.lastDecide >= A.rd) { b.lastDecide = t; b.want = decide(); }
    // jelly avoidance on top of the goal: nearest safe line to the wanted x
    const d = s.diver;
    let tx = b.want, bestC = Infinity;
    const busy = s.mon.attack && s.mon.attack.phase !== 'recover';
    for (let k = busy ? -4 : -22; k <= (busy ? 4 : 22); k++) {
      const x = clamp(b.want + k * 0.2, -CFG.HALF_W, CFG.HALF_W);
      const c = Math.abs(k) * 0.2 + jellyRisk(x, d);
      if (c < bestC) { bestC = c; tx = x; }
    }
    return tx;
  };
  bot.state = b;
  return bot;
}

function play(arch, seed, trace) {
  const A = ARCH[arch], s = createSim(), rng = G.makeRng(seed * 7 + 3);
  s.reset(seed); s.start();
  const bot = makeBot(s, A, rng, G), b = bot.state;
  let t = 0;
  while (t < MAXT && s.state === GS.PLAYING) {
    const d = s.diver;
    s.steer(bot(t) - d.nudge);
    s.step(1 / 60); t += 1 / 60;
    for (const e of s.drain()) {
      if (e.type === 'breath') { b.breaths++; }
      if (trace && !['collect', 'state'].includes(e.type)) console.log(t.toFixed(2), 'y', d.y.toFixed(1), 'o2', s.o2.toFixed(0), e.type, e.kind || e.cause || e.to || '', e.phase || '', e.margin != null ? e.margin.toFixed(2) : '');
    }
  }
  if (trace) { const d = s.diver; console.log('DIVER', d.x.toFixed(2), d.y.toFixed(2), 'want', b.want.toFixed(2), 'mon', s.mon.x.toFixed(2), s.mon.y.toFixed(2), s.mon.attack ? JSON.stringify({ t: s.mon.attack.type, ph: s.mon.attack.phase, tx: s.mon.attack.targetX }) : ''); for (const j of s.world.jellies) { const p = s.jellyPos(j); if (Math.abs(p.y - d.y) < 3) console.log('JELLY', p.x.toFixed(2), p.y.toFixed(2), 's', j.s.toFixed(2), 'x0', j.x0.toFixed(2), 'amp', j.ampX.toFixed(2), 'fx', j.fx.toFixed(2), 'cross', j.cross, 'push', j.push.toFixed(2)); } }
  return { arch, seed, t: s.runT, cause: s.run.cause || 'timeout', run: s.run, depth: s.run.depthM, score: s.run.score };
}
module.exports = { play, ARCH, makeBot };

if (require.main === module) {
  if (process.argv[3]) { const r = play(process.argv[3], +process.argv[4] || 1, true); console.log(r.cause, 'depth', r.depth.toFixed(0), 'score', r.score, 't', r.t.toFixed(1)); process.exit(0); }
  const rows = [];
  for (const arch of Object.keys(ARCH)) {
    const acc = { n: 0, t: 0, depth: 0, score: 0, treasure: 0, pockets: 0, missed: 0, jelly: 0, monster: 0, oxygen: 0, timeout: 0, attacks: 0, dodges: 0, near: 0, grace: 0, depths: [] };
    for (let i = 0; i < RUNS; i++) {
      const r = play(arch, 1000 + i);
      acc.n++; acc.t += r.t; acc.depth += r.depth; acc.score += r.score; acc.treasure += r.run.collected; acc.pockets += r.run.pockets; acc.missed += r.run.missed;
      acc[r.cause]++; acc.attacks += r.run.attacks; acc.dodges += r.run.dodges; acc.near += r.run.nearMisses; acc.grace += r.run.graceUsed; acc.depths.push(r.depth);
    }
    const f = v => (v / acc.n).toFixed(1);
    acc.depths.sort((a, b) => a - b);
    rows.push({ arch, runS: f(acc.t), depthM: f(acc.depth), medDepth: acc.depths[acc.n >> 1].toFixed(0), score: f(acc.score), items: f(acc.treasure), air: f(acc.pockets), missed: f(acc.missed), graceSaves: acc.grace, jelly: acc.jelly, monster: acc.monster, oxygen: acc.oxygen, timeout: acc.timeout, attacks: f(acc.attacks), dodged: f(acc.dodges), near: f(acc.near) });
  }
  console.table(rows);
}
