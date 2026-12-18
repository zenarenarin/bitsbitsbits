// The mandatory tests A-G plus mechanics and global checks, run headless against the real simulation.
// node dev/scenarios.js        prints PASS/FAIL per check and exits non-zero on any failure
const G = require('./simload');
const { createSim, CFG, GS, MS, restoreExpedition } = G;
const { play, ARCH, makeBot, applyInput } = require('./bots');
const DT = 1 / 60;
let fails = 0;
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) fails++; };
function fresh(seed, saved) { const s = createSim(); s.reset(seed || 1001, 'free', saved); return s; }
function run(s, secs, fn) { const ev = []; for (let t = 0; t < secs; t += DT) { if (fn) fn(s, t); s.step(DT); ev.push(...s.drain()); if (s.state === GS.OVER || s.state === GS.DOWN) break; } return ev; }
const untilState = (s, st, max, fn) => { const ev = []; for (let t = 0; t < max && s.state !== st; t += DT) { if (fn) fn(s, t); s.step(DT); ev.push(...s.drain()); } return ev; };
// keep the monster and the jellies away: for checks that are not about them
const calm = s => { const m = s.mon; m.attack = null; m.state = MS.RESTING; m.t = 0; m.y = s.diver.y - 30; m.pursuit = 0; s.flow.x = 0; s.world.jellies = s.world.jellies.filter(j => Math.abs(j.y0 - s.diver.y) > 8); };
// steer to the nearest piece below
const greedy = s => { const d = s.diver; const t = s.world.treasures.filter(t => !t.taken && t.y < d.y - 0.4 && t.y > d.y - 6).sort((a, b) => b.y - a.y)[0]; if (t) s.steer(t.x - d.nudge); };
const kill = s => { s.o2 = 0; s.grace = 0.001; };
const roundTrip = s => restoreExpedition(JSON.parse(JSON.stringify(s.exp)));

// ---- TEST A: retreat persistence --------------------------------------------------
{
  const s = fresh(1101);
  s.beginDive();
  const ev = run(s, 30, (s) => { calm(s); greedy(s); if (s.state === GS.DIVING && s.cp.n >= 1 && s.cp.y - s.diver.y > 6) s.escape(); });
  const ev2 = untilState(s, GS.POCKET, 15, calm);
  const all = ev.concat(ev2), banks = all.filter(e => e.type === 'bank');
  const cp1 = s.world.pockets[1];
  check('A retreat: the checkpoint passed on the way down is active', s.cp.n === 1 && s.exp.cp === 1);
  check('A retreat: banked score increases by the bank (once)', banks.length === 1 && s.exp.banked === banks[0].haul && banks[0].haul > 0, `banked ${s.exp.banked}`);
  check('A retreat: returned to the deeper checkpoint, not the surface', Math.abs(s.diver.y - cp1.y) < 1e-6);
  const taken = s.world.treasures.filter(t => t.taken).map(t => t.id), world = s.world;
  s.beginDive(); s.step(DT);
  check('A retreat: next dive starts at the same checkpoint', s.state === GS.DIVING && s.diver.y <= cp1.y && s.diver.y > cp1.y - 0.2 && s.dive.startY === cp1.y);
  check('A retreat: world progress is not reset', s.world === world && taken.length > 0 && taken.every(id => s.world.treasures.find(t => t.id === id && t.taken)) && s.exp.dives === 2);
}
// ---- TEST B: death ------------------------------------------------------------------
{
  const s = fresh(1102);
  s.beginDive(); run(s, 30, (s) => { calm(s); greedy(s); if (s.state === GS.DIVING && s.cp.n >= 1 && s.dive.haul > 0 && s.cp.y - s.diver.y > 4) s.escape(); });
  untilState(s, GS.POCKET, 15, calm);
  const banked = s.exp.banked, cp = s.exp.cp;
  s.beginDive(); run(s, 3, (s) => { calm(s); greedy(s); });
  const haul = s.dive.haul;
  kill(s);
  const ev = untilState(s, GS.DOWN, 5);
  const d = ev.find(e => e.type === 'death');
  check('B death: unbanked treasure is lost', haul > 0 && d && d.lost === haul && s.run.lost === haul, `lost ${haul}`);
  check('B death: banked score remains, no bank event', banked > 0 && s.exp.banked === banked && !ev.some(e => e.type === 'bank'));
  check('B death: checkpoint remains, one life gone', s.exp.cp === cp && cp >= 1 && s.exp.lives === CFG.LIVES - 1 && s.state === GS.DOWN);
  s.respawn();
  check('B death: respawn at the checkpoint with a full tank', s.state === GS.POCKET && s.diver.y === s.world.pockets[cp].y && s.o2 === CFG.O2.max && s.dive.haul === 0);
  // the rest of the lives: the expedition ends once, with the banked score intact
  let overs = 0;
  for (let k = 0; k < CFG.LIVES; k++) {
    if (s.state === GS.DOWN) s.respawn();
    if (!s.beginDive()) break;
    run(s, 1, calm); kill(s);
    for (const e of untilState(s, GS.DYING, 1).concat(run(s, 3))) if (e.type === 'over') overs++;
  }
  check('B death: the last life ends the expedition exactly once', s.state === GS.OVER && overs === 1 && s.exp.over && s.exp.banked === banked);
  check('B death: no dive can start once the expedition is over', !s.beginDive() && !s.respawn());
}
// ---- TEST C: treasure farming ---------------------------------------------------------
{
  const s = fresh(1103);
  s.beginDive();
  const seen = new Map(); let dup = 0;
  const watch = ev => { for (const e of ev) if (e.type === 'collect') { if (seen.has(e.id)) dup++; seen.set(e.id, e.value); } };
  watch(run(s, 4.5, (s) => { calm(s); greedy(s); }));
  const firstIds = [...seen.keys()];
  s.escape(); watch(untilState(s, GS.POCKET, 10, calm));
  const banked1 = s.exp.banked;
  // dive the same water again, steering for everything taken before
  for (let k = 0; k < 4; k++) {
    s.beginDive(); watch(run(s, 5, (s) => { calm(s); for (const t of s.world.treasures) if (firstIds.includes(t.id) && Math.abs(t.y - s.diver.y) < 3) s.steer(t.x - s.diver.nudge); }));
    s.escape(); watch(untilState(s, GS.POCKET, 10, calm));
  }
  check('C farming: collected pieces never respawn after a retreat', firstIds.length > 0 && firstIds.every(id => s.world.treasures.find(t => t.id === id).taken) && dup === 0, `${firstIds.length} taken first, ${dup} duplicates`);
  const untaken = s.world.treasures.filter(t => !t.taken && !t.trove);
  check('C farming: uncollected treasure remains available', untaken.length > 0);
  // a save round trip rebuilds the same world with the same pieces gone
  const r = fresh(0, roundTrip(s));
  const same = s.world.treasures.filter(t => t.y < s.cp.y + 10).every(t => { const u = r.world.treasures.find(q => q.id === t.id); return u && u.x === t.x && u.y === t.y && u.value === t.value && u.taken === t.taken; });
  check('C farming: a restored expedition has the same pieces, the same taken', same && r.exp.banked === s.exp.banked && r.cp.n === s.cp.n);
  check('C farming: the score was earned once per piece', s.exp.banked >= banked1 && dup === 0);
}
// ---- TEST D: mastery (determinism, consistent rules, skill shows) ---------------------
{
  const sig = W => W.treasures.filter(t => t.y > -400).map(t => [t.id, t.type, t.x.toFixed(3), t.y.toFixed(3), t.value].join(':')).join('|');
  const a = createSim(); a.reset(2024); a.world.gen(-420);
  const b = createSim(); b.reset(2024);
  // b is played first (a different history), then compared over the water it generated
  const bot = makeBot(b, ARCH.skilled, G.makeRng(5), G);
  let t = 0, held = false; while (t < 60 && b.state !== GS.OVER) { held = applyInput(b, bot(t), held); b.step(DT); b.drain(); t += DT; }
  const c = createSim(); c.reset(2024); c.world.gen(-420);
  check('D mastery: the same seed builds the same formations and values', sig(a.world) === sig(c.world) && sig(a.world).length > 100);
  const lo = Math.max(b.world.G.front + 15, -400), hi = b.cp.y + 10;
  const gen = W => W.treasures.filter(t => !t.trove && t.y < hi && t.y > lo).map(t => t.id + ':' + t.x.toFixed(3) + ':' + t.y.toFixed(3) + ':' + t.value).join('|');
  check('D mastery: play history never changes the layout', gen(b.world) === gen(a.world) && gen(a.world).length > 50);
  const pa = a.world.pockets.slice(0, 6).map(p => p.y.toFixed(3)).join(','), pb = b.world.pockets.slice(0, 6).map(p => p.y.toFixed(3)).join(',');
  check('D mastery: pockets sit at fixed depths per seed', pa === pb);
  // the same inputs give the same run (attack rules are seeded, not random per frame)
  const tr = seed => { const r = play('skilled', seed); return [r.score, r.run.attacks, r.run.dodges, r.depth.toFixed(2)].join(','); };
  check('D mastery: identical inputs replay identically', tr(2100) === tr(2100));
  // skill shows: a skilled player banks clearly more than a novice on the same worlds
  const sk = [], nv = [];
  for (let i = 0; i < 10; i++) { sk.push(play('skilled', 2200 + i).score); nv.push(play('novice', 2200 + i).score); }
  const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
  check('D mastery: skilled play out-scores novice play', med(sk) > med(nv) * 1.3, `median ${med(sk)} vs ${med(nv)}`);
}
// ---- TEST E: oxygen -------------------------------------------------------------------
{
  // every gap between pockets fits the tank, with margin, dived and escaped at full length
  let worst = 0, ventless = 0, gaps = 0;
  for (let seed = 7000; seed < 7020; seed++) {
    const s = fresh(seed); s.world.gen(-1600);
    const P = s.world.pockets;
    for (let i = 0; i + 1 < P.length && P[i + 1].y > -1500; i++) {
      const gap = P[i].y - P[i + 1].y, m = G.metresAt(P[i + 1].y);
      const cost = gap / G.fallSpeed(m) + gap / CFG.RISE.v;
      worst = Math.max(worst, cost); gaps++;
      if (gap >= CFG.POCKET.ventGap && !s.world.vents.some(v => v.y < P[i].y && v.y > P[i + 1].y)) ventless++;
    }
  }
  check('E oxygen: the worst full gap (down and back) fits the tank with 4 s to spare', worst <= CFG.O2.tankS - 4, `${worst.toFixed(1)} s of ${CFG.O2.tankS}`);
  check('E oxygen: every long gap carries an air vent', ventless === 0, `${gaps} gaps`);
  // turning back at the warning always gets home, from anywhere in a gap
  let home = 0, trials = 0, minLeft = 100;
  for (let k = 0; k < 30; k++) {
    const ex = G.newExpedition(7100 + k, 'free'); ex.cp = 1 + (k % 7); ex.dives = 1;
    const s = fresh(0, ex); s.world.gen(s.cp.y - 200); s.world.pockets.length = s.cp.n + 1; s.beginDive();
    // start a little short of air, as after a shock or two
    s.o2 -= (k % 6) * 6;
    let warned = false;
    const noAir = s => { calm(s); s.world.vents.length = 0; };
    for (let tt = 0; tt < 60 && s.state === GS.DIVING; tt += DT) { noAir(s); s.step(DT); for (const e of s.drain()) if (e.type === 'turnBack') warned = true; if (warned) s.escape(); }
    if (s.state === GS.ESCAPING) untilState(s, GS.BANKING, 30, noAir);
    trials++;
    if (s.state === GS.BANKING || s.state === GS.POCKET) { home++; minLeft = Math.min(minLeft, s.bank ? s.bank.o2From : s.o2); }
  }
  check('E oxygen: leaving at the turn-back warning always makes it home', home === trials, `${home}/${trials}, least air on arrival ${minLeft.toFixed(1)}%`);
  // vents are useful: diving with them reaches deeper on the same tank
  const reachWith = useVents => { let tot = 0; for (let k = 0; k < 12; k++) { const ex = G.newExpedition(7200 + k, 'free'); ex.cp = 5; ex.dives = 1; const s = fresh(0, ex); s.world.gen(s.cp.y - 200); s.world.pockets.length = s.cp.n + 1; s.beginDive(); tot -= s.cp.y; run(s, 90, (s) => { calm(s); if (!useVents) s.world.vents.length = 0; else { const v = s.world.vents.filter(v => v.cool <= 0 && v.y < s.diver.y && v.y > s.diver.y - 8)[0]; if (v) s.steer(v.x - s.diver.nudge); } if (s.state === GS.DIVING && s.o2s() < s.retS() + 1) s.escape(); }); tot += s.dive.minY; } return -tot / 12; };
  const rw = reachWith(true), rn = reachWith(false);
  check('E oxygen: air vents extend a dive', rw > rn + 3, `${(rw * 2).toFixed(0)} m vs ${(rn * 2).toFixed(0)} m deepest point`);
  // the emergency window needs real air
  const s = fresh(7300); s.beginDive(); run(s, 1, calm); s.o2 = 0; run(s, 0.5, calm);
  check('E oxygen: zero air opens a short emergency window, not instant death', s.grace > 0 && s.active());
  s.o2 = 0; run(s, 0.2, calm);
  check('E oxygen: the window cannot be reset without air', s.grace < CFG.O2.graceS - 0.5);
  run(s, CFG.O2.graceS + 3, calm);
  check('E oxygen: an unanswered window ends the dive', s.state === GS.DOWN && s.run.cause === 'oxygen');
}
// ---- TEST F: the monster -----------------------------------------------------------------
{
  const kinds = {}, teles = {}; let phasesOK = true, bankedByMonster = 0, aggrUp = 0, aggrN = 0;
  const dodge = { n: 0, bites: 0 }, still = { hits: 0, n: 0 };
  for (let seed = 8000; seed < 8012; seed++) {
    const s = fresh(seed);
    const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
    let t = 0, held = false, lastBanked = 0, prevAggr = 0;
    const seq = new Map();
    while (t < 300 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held);
      prevAggr = s.mon.aggr;
      s.step(DT); t += DT;
      for (const e of s.drain()) {
        if (e.type === 'attack') {
          const a = s.mon.attack;
          if (e.phase === 'anticipate') { kinds[e.kind] = (kinds[e.kind] || 0) + 1; seq.set(a, ['anticipate']); }
          else if (a && seq.has(a)) seq.get(a).push(e.phase);
          if (e.phase === 'telegraph' && a) teles[e.kind] = Math.min(teles[e.kind] || 9, a.dur.telegraph);
        }
        if (e.type === 'dodge' && e.genuine) dodge.n++;
        if (e.type === 'death' && e.cause === 'monster') dodge.bites++;
        if (e.type === 'collect' && e.kind !== 'pearl' && s.state === GS.DIVING) { aggrN++; if (s.mon.aggr > prevAggr) aggrUp++; }
      }
      if (s.exp.banked !== lastBanked && s.state !== GS.BANKING) bankedByMonster++;
      lastBanked = s.exp.banked;
    }
    for (const [, ph] of seq) { const want = ['anticipate', 'telegraph', 'execute']; for (let i = 0; i < ph.length && i < 3; i++) if (ph[i] === 'abort') break; else if (ph[i] !== want[i]) phasesOK = false; }
  }
  for (let seed = 8100; seed < 8112; seed++) { const r = play('still', seed); still.n += r.run.attacks; still.hits += r.counts.deaths.monster; }
  check('F monster: all four attacks appear', ['lunge', 'sweep', 'suction', 'steal'].every(k => kinds[k] > 0), JSON.stringify(kinds));
  check('F monster: every attack runs anticipate -> telegraph -> execute', phasesOK);
  check('F monster: telegraphs stay readable at every depth (>= 0.5 s)', Object.values(teles).every(v => v >= 0.5), JSON.stringify(Object.fromEntries(Object.entries(teles).map(([k, v]) => [k, +v.toFixed(2)]))));
  check('F monster: attacks are avoidable with skill (dodges far outnumber bites)', dodge.n > 10 * Math.max(1, dodge.bites), `${dodge.n} dodges, ${dodge.bites} bites`);
  check('F monster: a diver who never steers gets caught (it matters)', still.hits >= 6, `${still.hits} bites over ${still.n} attacks`);
  check('F monster: rare collections raise its interest', aggrN > 0 && aggrUp >= aggrN * 0.9, `${aggrUp}/${aggrN}`);
  check('F monster: it never changes the banked score', bankedByMonster === 0);
}
// ---- TEST G: long-term progression ----------------------------------------------------------
{
  let okBank = true, regress = 0, cycles = 0, resets = 0, minCycles = 99, sameRun = 0, zoneMax = 0;
  const forms = new Set();
  for (let seed = 9000; seed < 9008; seed++) {
    const s = fresh(seed), exp0 = s.exp;
    const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
    let t = 0, held = false, sum = 0, lastCp = 0, banks = 0;
    while (t < 420 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      if (s.exp !== exp0) resets++;
      if (s.exp.cp < lastCp) regress++;
      lastCp = s.exp.cp;
      for (const e of s.drain()) if (e.type === 'bank' && e.haul > 0) { sum += e.haul; banks++; }
    }
    if (sum !== s.exp.banked) okBank = false;
    cycles += banks; minCycles = Math.min(minCycles, banks);
    zoneMax = Math.max(zoneMax, G.zoneAt(s.exp.cpM));
    const f = s.world.forms.map(x => x.type);
    f.forEach(x => forms.add(x));
    for (let i = 1; i < f.length; i++) if (f[i] === f[i - 1] && f[i] !== 'VENT') sameRun++;
  }
  check('G long-term: ten or more successful cycles per expedition', minCycles >= 10, `min ${minCycles}, total ${cycles}`);
  check('G long-term: banked equals the sum of banks; never reset by a retreat', okBank && resets === 0);
  check('G long-term: checkpoints never regress', regress === 0);
  check('G long-term: the world keeps going deeper', zoneMax >= 2, `deepest band ${CFG.ZONES[zoneMax].name}`);
  check('G long-term: treasure is not repetitive (all formation kinds, never twice in a row)', ['SAFE', 'SPLIT', 'DANGER', 'CHAIN', 'DEEP', 'BAIT', 'CACHE', 'VENT'].every(k => forms.has(k)) && sameRun === 0, [...forms].join(','));
}
// ---- mechanics --------------------------------------------------------------------------
{
  // the reward schedule: a trove after 3-5 qualifying cycles, never on top of the diver
  let troves = 0, early = 0, late = 0, onDiver = 0, got = 0;
  for (let seed = 9100; seed < 9106; seed++) {
    const s = fresh(seed); const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
    let t = 0, held = false, since = 0;
    while (t < 300 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      for (const e of s.drain()) {
        if (e.type === 'bank' && e.haul > 0) since++;
        if (e.type === 'trove') { troves++; if (since < CFG.RARE.min) early++; if (since > CFG.RARE.max) late++; if (Math.abs(e.y - s.diver.y) < 15) onDiver++; since = 0; }
        if (e.type === 'collect' && e.trove) got++;
      }
    }
  }
  check('rare: troves arrive after 3-5 qualifying cycles, away from the diver', troves > 0 && early === 0 && late === 0 && onDiver === 0, `${troves} troves, ${got} trove pieces taken`);
  // scoring is transparent: the haul is exactly its ledger
  const s = fresh(9200); s.beginDive(); let okL = true;
  run(s, 8, (s) => { calm(s); greedy(s); const L = s.dive.ledger; if (s.dive.haul !== L.treasure + L.depth + L.combo + L.skill) okL = false; });
  s.escape(); const ev = untilState(s, GS.POCKET, 20, calm); const b = ev.find(e => e.type === 'bank');
  check('score: haul = treasure + depth + combo + skill; bank adds the escape bonus', okL && b && b.haul === b.treasure + b.depth + b.combo + b.skill + b.escape, b && JSON.stringify({ t: b.treasure, d: b.depth, c: b.combo, s: b.skill, e: b.escape }));
  // a second escape in one dive is impossible
  const e2 = fresh(9201); e2.beginDive(); run(e2, 1, calm);
  check('input: one escape per dive', e2.escape() && !e2.escape() && !e2.beginDive());
  // false starts earn nothing and claim nothing
  const f = fresh(9202); f.beginDive(); f.step(DT); f.escape(); untilState(f, GS.POCKET, 3);
  check('input: a false start banks nothing', f.exp.banked === 0 && f.run.falseStarts === 1 && f.exp.cp === 0);
  // farming the first pocket: tiny dives pay far less than real ones
  const fa = [], sk = [];
  for (let i = 0; i < 8; i++) { const a = play('farmer', 4000 + i), k = play('skilled', 4000 + i); fa.push(a.score / a.t); sk.push(k.score / k.t); }
  const avg = a => a.reduce((p, q) => p + q, 0) / a.length;
  check('farming: tiny dives earn under a fifth of real dives', avg(fa) < avg(sk) * 0.2, `${avg(fa).toFixed(1)}/s vs ${avg(sk).toFixed(1)}/s`);
  // deadly jellies only deep
  let deadlyShallow = 0, deadlyDeep = 0;
  for (let seed = 5000; seed < 5006; seed++) { const w = fresh(seed); w.world.gen(-1200); for (const j of w.world.jellies) if (j.deadly) { if (G.metresAt(j.y0) < CFG.LETHAL.m) deadlyShallow++; else deadlyDeep++; } }
  check('depth: deadly jellies only below ' + CFG.LETHAL.m + ' m', deadlyShallow === 0 && deadlyDeep > 0, `deep ${deadlyDeep}`);
  // pockets are clear chambers
  let dirty = 0;
  for (let seed = 5100; seed < 5110; seed++) {
    const w = fresh(seed); w.world.gen(-900);
    const P = CFG.POCKET;
    for (const p of w.world.pockets) {
      if (p.surface || p.y < w.world.G.front + 12) continue;
      if (w.world.rocks.some(b => b.y - b.r < p.y + P.clearUp - 0.01 && b.y + b.r > p.y - P.clearDown + 0.6) || w.world.jellies.some(j => j.cov.yBot < p.y + P.clearUp && j.cov.yTop > p.y - P.clearDown) || w.world.treasures.some(t => !t.trove && t.y < p.y + P.clearUp && t.y > p.y - P.clearDown)) dirty++;
    }
  }
  check('pockets: every checkpoint chamber is clear', dirty === 0);
}

// ---- global properties over many bot runs ---------------------------------------
{
  const gapWhere = {}, escCounts = [], escSecs = [], gaps = [];
  let escN = 0, teleport = 0, repeats = 0, pocketAttacks = 0, longGap = 0, maxGap = 0, o2Over = 0, dup = 0, banksPerEscape = 0;
  for (const arch of ['skilled', 'novice', 'greedy']) for (let seed = 6000; seed < 6012; seed++) {
    const s = fresh(seed);
    const bot = makeBot(s, ARCH[arch], G.makeRng(seed), G);
    let t = 0, held = false, lastMy = s.mon.y, lastDy = s.diver.y, run3 = [], lastA = -99, lastInteract = 0, bankThisEscape = 0;
    const seenT = new Set();
    while (t < 240 && s.state !== GS.OVER) {
      const st0 = s.state;
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      // the predator never jumps: its step follows the diver's own movement plus its own limited speed
      const dm = Math.abs((s.mon.y - lastMy) - (s.diver.y - lastDy));
      if (dm > 40 * DT && !(s.mon.attack && s.mon.attack.phase === 'execute') && s.state !== GS.DYING && st0 === s.state) teleport++;
      lastMy = s.mon.y; lastDy = s.diver.y;
      if (s.o2 > CFG.O2.max + 1e-9) o2Over++;
      for (const e of s.drain()) {
        if (e.type === 'attack' && e.phase === 'anticipate') { if (e.guard) continue; if (s.runT - lastA > 8) run3 = []; lastA = s.runT; run3.push(e.kind); if (run3.length > 3) run3.shift(); if (run3.length === 3 && run3.every(k => k === run3[0])) repeats++; if (s.state !== GS.DIVING && s.state !== GS.ESCAPING) pocketAttacks++; }
        if (e.type === 'collect') { if (seenT.has(e.id)) dup++; seenT.add(e.id); }
        if (e.type === 'escape') { escN = 0; bankThisEscape = 0; }
        if (s.state === GS.ESCAPING && ['collect', 'shock', 'vent', 'jellyPass'].includes(e.type) || (e.type === 'attack' && e.phase === 'anticipate' && s.state === GS.ESCAPING)) escN++;
        if (e.type === 'bank') { if (e.haul > 0) escCounts.push(escN); if (++bankThisEscape > 1) banksPerEscape++; }
        if (['collect', 'attack', 'shock', 'vent', 'dodge', 'steal', 'escape', 'bank', 'guard', 'jellyPass', 'checkpoint', 'reveal'].includes(e.type)) {
          if (s.state === GS.DIVING || s.state === GS.ESCAPING) { const g = s.runT - lastInteract; if (g > 0) { gaps.push(g); maxGap = Math.max(maxGap, g); if (g > 4) { longGap++; gapWhere[s.state] = (gapWhere[s.state] || 0) + 1; } } }
          lastInteract = s.runT;
        }
        if (e.type === 'dive') lastInteract = s.runT;
      }
    }
    escSecs.push(...s.run.escapeS.filter(v => v > 1));
  }
  gaps.sort((a, b) => a - b);
  const p = q => gaps[Math.floor(gaps.length * q)].toFixed(2);
  check('no monster teleporting', teleport === 0, `${teleport} jumps`);
  check('no attack loops (3 of one kind in a row)', repeats === 0, `${repeats}`);
  check('no attack started outside a dive or escape', pocketAttacks === 0);
  check('no duplicate collection', dup === 0);
  check('no duplicate bank per escape', banksPerEscape === 0);
  check('no O2 above the tank', o2Over === 0);
  escCounts.sort((a, b) => a - b); escSecs.sort((a, b) => a - b);
  const eq = q => escCounts[Math.floor(escCounts.length * q)];
  check('escape: 2-5 interactions on a typical way up', eq(0.5) >= 2 && eq(0.5) <= 5, `median ${eq(0.5)}, 25% ${eq(0.25)}, 75% ${eq(0.75)} over ${escCounts.length} escapes; escapes over 1 s last a median ${escSecs[escSecs.length >> 1].toFixed(1)} s`);
  check('pacing: an interaction every 1-3 s', gaps[Math.floor(gaps.length * 0.9)] <= 3, `median ${p(0.5)} s, 90% ${p(0.9)} s, 99% ${p(0.99)} s, max ${maxGap.toFixed(1)} s, >4 s ${longGap}/${gaps.length} ${JSON.stringify(gapWhere)}`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
