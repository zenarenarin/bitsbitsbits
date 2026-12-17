// Archetype playtest bots driving the real simulation. node dev/bots.js [runs]
const G = require('./simload');
const { createSim, CFG, GS, CS, clamp } = G;
const RUNS = +process.argv[2] || 200;

const ARCH = {
  conservative: { rd: 0.2, wrong: 0.05, release: (s) => -s.diver.y > 24 || s.run.collected >= 4 },
  moderate: { rd: 0.22, wrong: 0.08, release: (s, b) => -s.diver.y > 62 || (s.creature.state >= CS.AWAKE && (b.huntT += 1 / 60) > 2) },
  greedy: { rd: 0.2, wrong: 0.08, release: (s, b) => (s.creature.state >= CS.HUNTING && (b.huntT += 1 / 60) > 1.2) || -s.diver.y > 125 },
  aggressive: { rd: 0.2, wrong: 0.1, seekAbyssal: true, release: (s) => s.run.count.abyssal >= 1 || -s.diver.y > 142 },
  skilled: { rd: 0.12, wrong: 0.0, release: (s, b) => (s.creature.state >= CS.HUNTING && (b.huntT += 1 / 60) > 1.5) || -s.diver.y > 125 },
  greedyNovice: { rd: 0.5, wrong: 0.25, release: (s, b) => (s.creature.state >= CS.HUNTING && (b.huntT += 1 / 60) > 1.2) || -s.diver.y > 125 },
  unskilled: { rd: 0.55, wrong: 0.3, release: (s, b) => -s.diver.y > 62 || (s.creature.state >= CS.AWAKE && (b.huntT += 1 / 60) > 2) }
};

function rockAhead(s, x, dir, range) {
  const d = s.diver;
  for (const b of s.world.rocks) {
    const dy = (b.y - d.y) * dir;
    if (dy < 0 || dy > range) continue;
    if (Math.abs(b.x - x) < b.r + 0.5) return b;
  }
  return null;
}
function freeX(s, pref, dir) {
  // nearest x to pref with no rock ahead
  for (let k = 0; k <= 46; k++) {
    for (const sg of [1, -1]) {
      const x = clamp(pref + sg * k * 0.2, -CFG.HALF_W, CFG.HALF_W);
      if (!rockAhead(s, x, dir, 3.2)) return x;
    }
  }
  return pref;
}

function play(arch, seed, trace) {
  const A = ARCH[arch], s = createSim(), rng = G.makeRng(seed * 7 + 1);
  s.reset(seed);
  const b = { types: {}, huntT: 0, seen: null, decided: null, wrongPick: false };
  s.begin();
  let t = 0;
  const log = { firstAttackT: null };
  while (t < 120) {
    const d = s.diver, c = s.creature;
    if (s.isDiving() && A.release(s, b)) s.release();
    let tx = d.x;
    if (s.isDiving()) {
      // seek treasure below
      let best = null, bv = -1;
      for (const tr of s.world.treasures) {
        if (tr.taken) continue;
        const dy = d.y - tr.y;
        if (dy < 0.5 || dy > 14) continue;
        if (Math.abs(tr.x - d.x) > dy * 1.0 + 0.5) continue;
        const v = tr.value * (A.seekAbyssal && tr.type === 'abyssal' ? 5 : 1) / (1 + dy * 0.1);
        if (v > bv) { bv = v; best = tr; }
      }
      tx = best ? best.x : d.x * 0.98;
      for (const j of s.world.jellies) { const jx = s.jellyPos(j); if (d.y - j.y > 0 && d.y - j.y < 3 && Math.abs(jx - tx) < 1.2) tx = jx + (tx > jx ? 1.6 : -1.6); }
      tx = freeX(s, tx, -1);
    }
    if (s.isDiving() || s.state === GS.ASCENDING) {
      if (s.state === GS.ASCENDING) tx = d.x * 0.9;
      const a = c.attack;
      if (a && a !== b.seen) { b.seen = a; b.t0 = s.t; b.wrongPick = rng() < A.wrong; b.decided = null; }
      if (a && s.t - b.t0 > A.rd && (a.phase === 'anticipate' || a.phase === 'telegraph' || a.phase === 'execute' || a.phase === 'hold')) {
        if (a.type === 'lunge' && a.targetX != null) {
          if (b.decided == null) {
            const L = a.targetX - CFG.JAW_HALF - 1.0, R = a.targetX + CFG.JAW_HALF + 1.0;
            let side = (Math.abs(L - d.x) < Math.abs(R - d.x)) ? -1 : 1;
            if (L < -CFG.HALF_W) side = 1; if (R > CFG.HALF_W) side = -1;
            b.decided = b.wrongPick ? d.x : side > 0 ? R : L; // a misread: freezes in place
          }
          tx = b.decided;
        } else if (a.type === 'sweep') tx = b.wrongPick ? a.side * 3 : a.reach - a.side * 1.6;
        else if (a.type === 'current') tx = b.wrongPick ? d.x : -a.dir * 2.0;
      }
      for (const db of s.debris) if (Math.abs(db.x - tx) < 1.2 && db.y > d.y) tx = db.x + (tx >= db.x ? 1.5 : -1.5);
      for (const j of s.world.jellies) { const jx = s.jellyPos(j); if (j.y - d.y > 0 && j.y - d.y < 3.5 && Math.abs(jx - tx) < 1.2) tx = jx + (tx > jx ? 1.6 : -1.6); }
      if (!(a && a.type === 'lunge' && a.phase !== 'recover')) tx = freeX(s, tx, s.isDiving() ? -1 : 1);
    }
    s.steer(tx);
    s.step(1 / 60);
    for (const e of s.events) if (e.type === 'attack' && e.phase === 'anticipate') b.types[e.kind] = (b.types[e.kind] || 0) + 1;
    for (const e of s.drain()) { if (trace && e.type !== "collect") console.log(t.toFixed(2), s.state, "y", d.y.toFixed(1), "gap", (d.y - c.y).toFixed(1), "P", s.run.profile.toFixed(2), "h", s.heaviness().toFixed(2), e.type, e.kind || "", e.phase || "", e.to != null ? e.to : ""); }
    if (trace && s.state === GS.ASCENDING && Math.round(t * 60) % 30 === 0) console.log(t.toFixed(2), "  y", d.y.toFixed(1), "gap", (d.y - c.y).toFixed(1), "cvy", c.vy.toFixed(1), "dvy", d.vy.toFixed(1), c.attack ? c.attack.type + ":" + c.attack.phase : "", "next", c.nextAttack.toFixed(2));
    t += 1 / 60;
    if (s.state === GS.ESCAPED || s.state === GS.CAUGHT) break;
  }
  return { where: { x: +s.diver.x.toFixed(2), y: +s.diver.y.toFixed(2), rocks: s.world.rocks.filter(q => Math.abs(q.y - s.diver.y) < 3).map(q => [+q.x.toFixed(2), +q.y.toFixed(2), +q.r.toFixed(2)]) }, types: b.types, state: s.state, run: s.run, depth: s.diver.maxDepth, t: s.runT, caughtAsc: s.state === GS.CAUGHT && s.run.escapeT > 0, log };
}

if (process.argv[3]) { play(process.argv[3], +process.argv[4] || 1000, true); process.exit(0); }
const rows = [];
for (const arch of Object.keys(ARCH)) {
  const acc = { lunge: 0, sweep: 0, current: 0, n: 0, esc: 0, haul: 0, banked: 0, lost: 0, escT: 0, runT: 0, att: 0, dodge: 0, hit: 0, depth: 0, caughtDesc: 0, stuck: 0 };
  for (let i = 0; i < RUNS; i++) {
    const r = play(arch, 1000 + i);
    for (const k of ['lunge','sweep','current']) acc[k] += r.types[k] || 0;
    acc.n++; acc.haul += r.run.haul; acc.runT += r.t; acc.depth += r.depth; acc.att += r.run.attacks; acc.dodge += r.run.dodges; acc.hit += r.run.hits; acc.escT += r.run.escapeT;
    if (r.state === GS.ESCAPED) { acc.esc++; acc.banked += r.run.haul; } else if (r.state === GS.CAUGHT) { acc.lost += r.run.haul; if (!r.caughtAsc) acc.caughtDesc++; } else acc.stuck++;
  }
  const f = v => (v / acc.n).toFixed(1);
  rows.push({ arch, escape: (100 * acc.esc / acc.n).toFixed(0) + '%', haul: f(acc.haul), bankedPerRun: f(acc.banked), depthM: (acc.depth / acc.n * CFG.M_PER_U).toFixed(0), runS: f(acc.runT), escapeS: f(acc.escT), attacks: f(acc.att), dodges: f(acc.dodge), hits: f(acc.hit), L_S_C: [acc.lunge, acc.sweep, acc.current].map(v => (v / acc.n).toFixed(1)).join('/'), caughtDiving: acc.caughtDesc, timeouts: acc.stuck });
}
console.table(rows);
