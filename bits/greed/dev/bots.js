// Archetype playtests for the dive-and-escape cycle, driving the real simulation.
// node dev/bots.js [runs]            summary table per archetype
// node dev/bots.js 1 <arch> <seed>   trace one run
const G = require('./simload');
const { createSim, CFG, GS } = G;
const RUNS = +process.argv[2] || 60;
const MAXT = 420;

// rd: reaction time; wrong: chance to misread an attack; greed: treasure appetite (0..1)
// margin: seconds of spare air it keeps before turning back; target: haul it is happy to bank
// carry: pockets it carries a haul past before banking at the next one (0 = banks at the first)
// vents: uses air vents; wait: pause in the pocket; farm: escapes after `farm` seconds every dive
// still: never steers; never: never lets go
const ARCH = {
  survivor:  { rd: 0.15, wrong: 0.03, greed: 0.4, margin: 9, target: 120, vents: true, wait: 0.3, carry: 0 },
  skilled:   { rd: 0.12, wrong: 0.0, greed: 0.8, margin: 4, target: 600, vents: true, wait: 0.25, carry: 1 },
  greedy:    { rd: 0.16, wrong: 0.05, greed: 1, margin: 1.2, target: 1e9, vents: true, wait: 0.2, carry: 9 },
  human:     { rd: 0.24, wrong: 0.1, greed: 0.7, margin: 5, target: 500, vents: true, wait: 0.4, misjudge: 2, carry: 1 },
  humanGreedy: { rd: 0.24, wrong: 0.1, greed: 1, margin: 2, target: 1e9, vents: true, wait: 0.3, misjudge: 2, carry: 9 },
  novice:    { rd: 0.32, wrong: 0.2, greed: 0.6, margin: 6, target: 250, vents: true, wait: 0.6, misjudge: 4, carry: 0 },
  noVents:   { rd: 0.15, wrong: 0.03, greed: 0.7, margin: 3, target: 1e9, vents: false, wait: 0.3 },
  lastGasp:  { rd: 0.12, wrong: 0.0, greed: 0.7, margin: -1.5, target: 1e9, vents: true, wait: 0.2 },
  farmer:    { rd: 0.15, wrong: 0.03, greed: 1, margin: 9, target: 1e9, vents: true, wait: 0.15, farm: 1.4 },
  never:     { rd: 0.15, wrong: 0.03, greed: 1, margin: -99, target: 1e9, vents: false, wait: 0.2, never: true },
  still:     { rd: 0.15, wrong: 0, greed: 0, margin: 6, target: 1e9, vents: false, wait: 0.2, still: true }
};

// The policy is self-contained (only s, A, rng and G = {CFG, JELLY, GS, clamp}) so dev/record.js can
// run the very same bot inside the page. bot(t) returns { tx, hold }.
function makeBot(s, A, rng, G) {
  const { CFG, JELLY, GS, clamp } = G;
  const b = { tx: 0, lastWant: null, seenAttack: null, decided: null, wrongPick: false, lastDecide: -1, want: 0, hold: false, pocketT: 0, lockedFor: null, misj: 0 };
  const jp = {};
  const W = () => s.world;
  const vyNow = () => (s.state === GS.ESCAPING ? CFG.RISE.v : -Math.max(3, -s.diver.vy || CFG.DIVE.v0));
  function risk(x, d, busy) {
    // straight-line approach to x along the way the diver is moving; does a jelly or rock meet it?
    const vy = vyNow(), vl = CFG.STEER.maxV * 0.7;
    let r = 0;
    for (const j of W().jellies) {
      const tt0 = (j.y0 - d.y) / vy; if (tt0 < -0.4 || tt0 > 2.4) continue;
      for (let k = -6; k <= 6; k++) {
        const tt = Math.max(0, tt0 + k * 0.06);
        const px = d.x + clamp(x - d.x, -vl * tt, vl * tt), yy = d.y + vy * tt;
        const p = s.jellyPosAt(j, s.t + tt, jp);
        const by = p.y + JELLY.bellDy * j.s, ty = clamp(yy, p.y + JELLY.tentBot * j.s, p.y + JELLY.tentTop * j.s);
        const dist = Math.min(Math.hypot(px - p.x, yy - by) - JELLY.bellR * j.s, Math.hypot(px - p.x, yy - ty) - JELLY.tentR * j.s) - CFG.DIVER_R;
        if (dist < 0.4) r += ((j.deadly ? 30 : 10) + (0.4 - dist) * 20) * (busy && !j.deadly ? 0.02 : 1); // a shock beats a bite
      }
    }
    for (const rk of W().rocks) {
      const tt = (rk.y - d.y) / vy; if (tt < -0.15 || tt > 1.3) continue;
      const px = d.x + clamp(x - d.x, -vl * tt, vl * tt);
      if (Math.abs(px - rk.x) < rk.r + CFG.DIVER_R + 0.15) r += busy ? 15 : 4;
    }
    return r;
  }
  function decideHold() {
    const d = s.diver, dv = s.dive;
    if (A.never) return true;
    if (A.farm != null) return dv.t < A.farm;
    const spare = s.o2s() + (s.grace >= 0 ? s.grace : 0) - s.retS() - b.misj;
    if (spare < A.margin) return false;
    if (dv.haul >= A.target) return false;
    // bank at a pocket just crossed once it has carried the haul far enough
    if (A.carry != null && dv.haul > 0 && dv.held > A.carry && s.cp.y - d.y < 1.5) return false;
    return true;
  }
  function decide() {
    const d = s.diver, m = s.mon, a = m.attack, R = CFG.DIVER_R;
    if (A.still) return d.x;
    // 1. answer the predator
    if (a && a.phase !== 'recover') {
      if (a !== b.seenAttack) { b.seenAttack = a; b.wrongPick = rng() < A.wrong; b.decided = null; b.lockedFor = null; }
      if (a.type === 'lunge') {
        if (b.decided == null || (a.phase === 'telegraph' && b.lockedFor !== a)) {
          if (a.phase === 'telegraph') b.lockedFor = a;
          const off = CFG.M.jaw + R + 0.6;
          const cands = [a.targetX - off, a.targetX + off].map(x => clamp(x, -CFG.HALF_W, CFG.HALF_W)).filter(x => Math.abs(x - a.targetX) >= off - 0.25).sort((p, q) => (Math.abs(p - d.x) + 3 * risk(p, d, true)) - (Math.abs(q - d.x) + 3 * risk(q, d, true)));
          b.decided = b.wrongPick ? d.x : (cands[0] != null ? cands[0] : d.x);
        }
        return b.decided;
      }
      if (a.type === 'sweep') return b.wrongPick ? d.x : clamp(a.reach - a.side * (R + 1.2), -CFG.HALF_W, CFG.HALF_W);
      if (a.type === 'suction') {
        const off = CFG.M.suckHalf + R + 1.6;
        const opts = [a.cx - off, a.cx + off].filter(x => Math.abs(x) < CFG.HALF_W).sort((p, q) => Math.abs(p - d.x) - Math.abs(q - d.x));
        return b.wrongPick ? d.x : (opts[0] != null ? opts[0] : d.x);
      }
      if (a.type === 'steal') {
        if (a.phase === 'anticipate') return b.decided != null ? b.decided : d.x;
        if (b.decided == null) {
          const off = CFG.STEAL.r + R + 0.6;
          const opts = [a.gx - off, a.gx + off].filter(x => Math.abs(x) < CFG.HALF_W).sort((p, q) => (Math.abs(p - d.x) + 3 * risk(p, d, true)) - (Math.abs(q - d.x) + 3 * risk(q, d, true)));
          b.decided = b.wrongPick ? d.x : (opts[0] != null ? opts[0] : d.x);
        }
        return b.decided;
      }
    }
    // 2. air: a vent on the way when the tank is getting short
    const goingDown = s.state === GS.DIVING;
    if (A.vents) {
      const need = s.o2 < 75;
      let best = null, bd = Infinity;
      for (const v of W().vents) {
        if (v.cool > 0) continue;
        const dy = goingDown ? d.y - v.y : v.y - d.y; if (dy < 0.3 || dy > 12) continue;
        const tt = dy / Math.abs(vyNow());
        if (Math.abs(v.x - d.x) > tt * CFG.STEER.maxV * 0.6) continue;
        if (need && dy < bd) { bd = dy; best = v; }
      }
      if (best) return best.x;
    }
    // 3. treasure on the way down
    if (A.greed > 0 && goingDown) {
      let best = null, bv = 0;
      for (const tr of W().treasures) {
        if (tr.taken) continue;
        const dy = d.y - tr.y; if (dy < 0.4 || dy > 12) continue;
        const tt = dy / Math.abs(vyNow());
        if (Math.abs(tr.x - d.x) > tt * CFG.STEER.maxV * 0.6) continue;
        const v = tr.value / (1 + dy * 0.15) * (A.greed + (tr.type !== 'pearl' ? A.greed : 0)) - (tr.danger ? (1 - A.greed) * 40 : 0);
        if (v > bv) { bv = v; best = tr; }
      }
      if (best) return best.x;
    }
    return d.x;
  }
  const bot = function (t) {
    const d = s.diver;
    if (s.state === GS.READY || s.state === GS.POCKET || s.state === GS.DOWN) {
      if (s.state !== b.lastState) { b.pocketT = t; b.misj = A.misjudge ? (rng() * 2 - 1) * A.misjudge : 0; }
      b.lastState = s.state;
      return { tx: d.x, hold: t - b.pocketT >= A.wait };
    }
    b.lastState = s.state;
    if (s.state === GS.DIVING) b.hold = decideHold();
    else b.hold = false;
    const busy = s.mon.attack && s.mon.attack.phase !== 'recover';
    if (t - b.lastDecide < Math.min(A.rd, busy ? 0.05 : 0.1)) return { tx: b.tx, hold: b.hold };
    if (t - b.lastWant >= A.rd || b.lastWant == null) { b.lastWant = t; b.want = decide(); }
    b.lastDecide = t;
    // jelly avoidance on top of the goal: nearest safe line to the wanted x
    let tx = b.want, bestC = Infinity;
    if (!A.still) {
      for (let k = busy ? -4 : -22; k <= (busy ? 4 : 22); k++) {
        const x = clamp(b.want + k * 0.2, -CFG.HALF_W, CFG.HALF_W);
        const c = Math.abs(k) * 0.2 + risk(x, d, busy);
        if (c < bestC) { bestC = c; tx = x; }
      }
    }
    b.tx = tx;
    return { tx, hold: b.hold };
  };
  bot.state = b;
  return bot;
}

// One input frame for the sim: the same rules the game's pointer handler follows.
function applyInput(s, out, held) {
  if (out.hold && !held && s.state === GS.DOWN) s.respawn();
  if (out.hold && !held && (s.state === GS.READY || s.state === GS.POCKET)) s.beginDive();
  if (!out.hold && s.state === GS.DIVING) s.escape();
  if (s.state !== GS.BANKING) s.steer(out.tx - s.diver.nudge);
  return out.hold;
}

function play(arch, seed, trace) {
  const A = ARCH[arch], s = createSim(), rng = G.makeRng(seed * 7 + 3);
  s.reset(seed);
  const bot = makeBot(s, A, rng, G);
  let t = 0, held = false, minO2Bank = 101, o2AtRelease = [];
  const counts = { deaths: { monster: 0, oxygen: 0, jelly: 0 }, shocks: 0, steals: 0, dodges: 0, near: 0, vents: 0, banks: 0, turnBack: 0, gasp: 0 };
  while (t < MAXT && s.state !== GS.OVER) {
    const out = bot(t);
    const wasDiving = s.state === GS.DIVING;
    held = applyInput(s, out, held);
    if (wasDiving && s.state === GS.ESCAPING) o2AtRelease.push(s.o2);
    s.step(1 / 60); t += 1 / 60;
    for (const e of s.drain()) {
      if (e.type === 'bank') { counts.banks++; minO2Bank = Math.min(minO2Bank, s.o2); }
      if (e.type === 'shock') counts.shocks++;
      if (e.type === 'death') counts.deaths[e.cause]++;
      if (e.type === 'steal') counts.steals++;
      if (e.type === 'vent') counts.vents++;
      if (e.type === 'turnBack') counts.turnBack++;
      if (e.type === 'gasp') counts.gasp++;
      if (trace && !['collect', 'mstate', 'hunting'].includes(e.type)) console.log(t.toFixed(2), s.state.padEnd(8), 'y', s.diver.y.toFixed(1), 'o2', s.o2.toFixed(0), 'haul', s.dive.haul, e.type, e.kind || e.cause || e.to || '', e.phase || '', e.margin != null ? e.margin.toFixed(2) : '', e.amount || e.haul || '');
    }
    if (s.state === GS.BANKING && s.bank && s.bank.t < 0.02) minO2Bank = Math.min(minO2Bank, s.bank.o2From);
  }
  return { arch, seed, t: s.runT, cause: s.state === GS.OVER ? s.run.cause : 'timeout', run: s.run, exp: s.exp, depth: s.run.depthM, score: s.exp.banked, cpM: s.exp.cpM, counts, minO2Bank, o2AtRelease };
}
module.exports = { play, ARCH, makeBot, applyInput };

if (require.main === module) {
  if (process.argv[3]) { const r = play(process.argv[3], +process.argv[4] || 1, true); console.log(r.cause, 'depth', r.depth.toFixed(0), 'cp', r.cpM.toFixed(0), 'banked', r.score, 'deaths', r.run.deaths, 't', r.t.toFixed(1), 'cycles', r.run.banks); process.exit(0); }
  const rows = [];
  for (const arch of Object.keys(ARCH)) {
    const acc = { n: 0, t: 0, depth: 0, cp: 0, score: 0, lost: 0, banks: 0, dives: 0, deaths: { monster: 0, oxygen: 0, jelly: 0 }, over: 0, timeout: 0, shocks: 0, steals: 0, dodges: 0, near: 0, vents: 0, cyc: [], dive: [], esc: [], escAtk: [], minBank: 101 };
    for (let i = 0; i < RUNS; i++) {
      const r = play(arch, 1000 + i);
      acc.n++; acc.t += r.t; acc.depth += r.depth; acc.cp += r.cpM; acc.score += r.score; acc.lost += r.run.lost; acc.banks += r.run.banks; acc.dives += r.run.dives;
      if (r.cause === 'timeout') acc.timeout++; else acc.over++;
      for (const k in r.counts.deaths) acc.deaths[k] += r.counts.deaths[k]; acc.shocks += r.run.shocks; acc.steals += r.run.steals; acc.dodges += r.run.dodges; acc.near += r.run.nearMisses; acc.vents += r.run.vents;
      acc.cyc.push(...r.run.cycleS); acc.dive.push(...r.run.diveS); acc.esc.push(...r.run.escapeS); acc.escAtk.push(...r.run.escAttacks);
      acc.minBank = Math.min(acc.minBank, r.minO2Bank);
    }
    const f = v => (v / acc.n).toFixed(1), avg = a => a.length ? (a.reduce((p, q) => p + q, 0) / a.length).toFixed(1) : '-';
    rows.push({ arch, runS: f(acc.t), depthM: f(acc.depth), cpM: f(acc.cp), banked: f(acc.score), banks: f(acc.banks), dives: f(acc.dives), over: acc.over, timeout: acc.timeout, mon: acc.deaths.monster, o2: acc.deaths.oxygen, jel: acc.deaths.jelly, shocks: f(acc.shocks), steals: f(acc.steals), dodges: f(acc.dodges), near: f(acc.near), vents: f(acc.vents), diveS: avg(acc.dive), escS: avg(acc.esc), cycleS: avg(acc.cyc), escAtk: avg(acc.escAtk), minO2Bank: acc.minBank.toFixed(0) });
  }
  console.table(rows);
}
