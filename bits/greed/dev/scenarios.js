// The mandatory gameplay scenarios, run headless against the real simulation.
// node dev/scenarios.js        prints PASS/FAIL per check and exits non-zero on any failure
const G = require('./simload');
const { createSim, CFG, GS, MS, JELLY } = G;
const { play, ARCH, makeBot, applyInput } = require('./bots');
const DT = 1 / 60;
let fails = 0;
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) fails++; };
function fresh(seed) { const s = createSim(); s.reset(seed || 1001); return s; }
function run(s, secs, fn) { const ev = []; for (let t = 0; t < secs; t += DT) { if (fn) fn(s, t); s.step(DT); ev.push(...s.drain()); if (s.state === GS.OVER) break; } return ev; }
const untilState = (s, st, max, fn) => { const ev = []; for (let t = 0; t < max && s.state !== st; t += DT) { if (fn) fn(s, t); s.step(DT); ev.push(...s.drain()); } return ev; };
// keep the monster away: for checks that are not about it
const calm = s => { s.mon.attack = null; s.mon.state = MS.RESTING; s.mon.t = 0; s.mon.y = s.diver.y - 30; s.mon.pursuit = 0; };
const clearJellies = (s, y0, y1) => { s.world.jellies = s.world.jellies.filter(j => { const keep = j.y0 > y0 + 3 || j.y0 < y1 - 3; if (!keep) j.dead = true; return keep; }); };

// 1. a short dive and escape
{
  const s = fresh(); s.beginDive(); clearJellies(s, 0, -40);
  run(s, 2, calm);
  const yRel = s.diver.y; s.escape();
  const ev = untilState(s, GS.POCKET, 12, calm);
  check('1 short dive and escape: banks and moves the checkpoint down', s.state === GS.POCKET && s.cp.n === 1 && s.cp.y <= CFG.START_Y - CFG.CP.minAdv + 1e-6, `cp ${s.cp.y.toFixed(1)} from release at ${yRel.toFixed(1)}`);
  check('1 short dive and escape: tank full again in the pocket', s.o2 === CFG.O2.max);
  check('1 short dive and escape: exactly one bank event', ev.filter(e => e.type === 'bank').length === 1);
}
// 2. collect pearls, then escape: the haul banks exactly once
{
  const s = fresh(1002); s.beginDive(); clearJellies(s, 0, -60);
  const first = s.world.treasures.filter(t => t.y > s.cp.y - 8).sort((a, b) => b.y - a.y);
  let got = 0;
  const ev = run(s, 4, (s) => { calm(s); const t = first.find(t => !t.taken); if (t) s.steer(t.x); });
  got = s.dive.haul;
  s.escape();
  const ev2 = untilState(s, GS.POCKET, 15, calm);
  const banks = ev2.filter(e => e.type === 'bank');
  check('2 pearls then escape: haul collected', got > 0, `haul ${got}`);
  check('2 pearls then escape: banked total equals the haul', banks.length === 1 && banks[0].haul === got && s.run.banked === got, `banked ${s.run.banked}`);
  check('2 pearls then escape: unbanked haul is zero after banking', s.dive.haul === 0);
  // a second visit to the pocket banks nothing more
  run(s, 1, calm);
  check('2 no duplicate banking while resting in the pocket', s.run.banked === got && s.run.banks === 1);
}
// 3. a rare relic: the predator notices
{
  const s = fresh(1003); s.beginDive(); clearJellies(s, 0, -60);
  run(s, 0.5);
  const d = s.diver;
  s.world.treasures.push({ id: 99999, type: 'relic', x: d.x, y: d.y - 0.6, value: 80, taken: false, ph: 0 });
  const before = s.mon.aggr, st0 = s.mon.state;
  const ev = run(s, 0.4);
  const col = ev.find(e => e.type === 'collect' && e.kind === 'relic');
  run(s, 0.2);
  check('3 rare relic: collected once', !!col && s.world.treasures.filter(t => t.id === 99999 && t.taken).length === 1);
  check('3 rare relic: interest rises and the eye opens', s.mon.aggr > before && s.mon.state !== MS.DORMANT, `${st0} -> ${s.mon.state}, aggr ${before.toFixed(2)} -> ${s.mon.aggr.toFixed(2)}`);
  // it moves in soon after
  const ev2 = run(s, 6);
  check('3 rare relic: an approach or attack follows within 6 s', ev2.some(e => e.type === 'mstate' && (e.to === MS.APPROACHING || e.to === MS.GUARDING)) || ev2.some(e => e.type === 'attack'));
}
// 4. the steal: standing still loses part of the haul, once; dodging keeps it
{
  const trial = (dodgeIt) => {
    const s = fresh(1004); s.beginDive(); clearJellies(s, 0, -80);
    run(s, 3, calm);
    s.world.treasures.forEach(t => { t.taken = true; }); // nothing else to pick up on the way
    s.dive.haul = 200; s.mon.aggr = 0.5;
    s.mon.state = MS.APPROACHING; s.mon.t = 99; s.mon.dur = 0; s.mon.y = s.diver.y - 9; s.mon.lastType = null;
    // force the steal: only it is allowed
    let started = false, ev = [];
    for (let t = 0; t < 4; t += DT) {
      if (!started && !s.mon.attack) { s.mon.state = MS.APPROACHING; s.mon.t = 99; s.mon.dur = 0; s.mon.y = s.diver.y - 9; }
      if (s.mon.attack && s.mon.attack.type !== 'steal') { s.mon.attack = null; s.mon.state = MS.APPROACHING; }
      if (s.mon.attack) started = true;
      const a = s.mon.attack;
      if (dodgeIt && a && a.type === 'steal' && a.phase === 'telegraph') s.steer(a.gx + (a.gx > 0 ? -2.2 : 2.2));
      else if (!dodgeIt) s.steer(s.diver.x);
      s.step(DT); ev.push(...s.drain());
      if (ev.some(e => e.type === 'attack' && e.kind === 'steal' && e.phase === 'recover')) break;
      if (!s.active()) break;
    }
    return { s, ev };
  };
  const a = trial(false), b = trial(true);
  const st = a.ev.filter(e => e.type === 'steal');
  check('4 steal: telegraphed before it takes', a.ev.some(e => e.type === 'attack' && e.kind === 'steal' && e.phase === 'telegraph'));
  check('4 steal: standing still loses 30% once', st.length === 1 && st[0].amount === 60 && a.s.dive.haul === 140, `haul ${a.s.dive.haul}`);
  check('4 steal: diver survives a steal', a.s.active());
  check('4 steal: stepping aside keeps the haul', b.ev.filter(e => e.type === 'steal').length === 0 && b.s.dive.haul >= 200 && b.ev.some(e => e.type === 'dodge' && e.kind === 'steal'), `haul ${b.s.dive.haul}`);
}
// 5. a dodge: genuine, keeps the combo alive
{
  const s = fresh(1005); s.beginDive(); clearJellies(s, 0, -80);
  run(s, 3, calm);
  s.dive.streak = 3; s.dive.mult = 1.5; s.dive.lastCollectT = s.runT;
  s.mon.state = MS.APPROACHING; s.mon.t = 99; s.mon.dur = 0; s.mon.y = s.diver.y - 9; s.dive.haul = 10;
  let ev = [];
  for (let t = 0; t < 4; t += DT) {
    if (s.mon.attack && s.mon.attack.type !== 'lunge') { s.mon.attack = null; s.mon.state = MS.APPROACHING; s.mon.t = 99; }
    const a = s.mon.attack;
    if (a && a.type === 'lunge' && a.phase === 'anticipate') s.steer(a.targetX);
    if (a && a.type === 'lunge' && a.phase === 'telegraph') s.steer(a.targetX + (a.targetX > 0 ? -3.3 : 3.3));
    s.dive.lastCollectT = Math.max(s.dive.lastCollectT, s.runT - 2.5); // keep the combo window open for the test
    s.step(DT); ev.push(...s.drain());
    if (ev.some(e => e.type === 'dodge')) break;
    if (!s.active()) break;
  }
  const dg = ev.find(e => e.type === 'dodge');
  check('5 dodge: lunge dodged and alive', !!dg && s.active(), dg ? `margin ${dg.margin.toFixed(2)}` : 'no dodge');
  check('5 dodge: counted as genuine, combo kept', dg && dg.genuine && s.dive.mult === 1.5);
}
// 6. a jellyfish hit: shock, not death; no repeat hits while dazed
{
  const s = fresh(1006); s.beginDive(); clearJellies(s, 0, -80);
  run(s, 2, calm);
  const d = s.diver;
  s.dive.streak = 4; s.dive.mult = 1.5; s.dive.lastCollectT = s.runT;
  const j = { id: 88888, x0: d.x, y0: d.y - 1.0, s: 1, ampX: 0, fx: 0, ph: 0, ampY: 0, fy: 0, ph2: 0, cross: false, vx: 0, fast: false, deadly: false, push: 0 };
  j.cov = G.jellyCover(j); s.world.jellies.push(j);
  const o2 = s.o2;
  const ev = run(s, 1.0, (s) => { calm(s); s.steer(d.x); });
  const sh = ev.filter(e => e.type === 'shock');
  check('6 jelly hit: one shock, still alive', sh.length === 1 && s.active(), `shocks ${sh.length}`);
  check('6 jelly hit: costs about 22% air', Math.abs((o2 - sh[0].to) - CFG.SHOCK.o2) < 1, `${o2.toFixed(1)} -> ${sh[0] && sh[0].to.toFixed(1)}`);
  check('6 jelly hit: streak reset and a monster opening', s.dive.mult === 1 && s.dive.streak === 0);
  // the deadly variant kills
  const s2 = fresh(1006); s2.beginDive(); clearJellies(s2, 0, -80); run(s2, 2, calm);
  const k = Object.assign({}, j, { id: 88889, deadly: true, x0: s2.diver.x, y0: s2.diver.y - 1 }); k.cov = G.jellyCover(k); s2.world.jellies.push(k);
  const ev2 = run(s2, 1.0, (s) => { calm(s); s.steer(s.diver.x); });
  check('6 deadly jelly kills', ev2.some(e => e.type === 'death' && e.cause === 'jelly'));
}
// 7. a missed vent stays usable on the way back
{
  const s = fresh(1007); s.beginDive(); clearJellies(s, 0, -80);
  run(s, 1, calm);
  const d = s.diver;
  const v = { id: 77777, x: d.x > 0 ? -3 : 3, y: d.y - 6, r: CFG.O2.ventR, cool: 0, uses: 0, passed: false };
  s.world.vents.push(v);
  const ev = run(s, 3, (s) => { calm(s); s.steer(d.x > 0 ? 3 : -3); });
  check('7 missed vent: reported once', ev.filter(e => e.type === 'ventMissed' && e.id === 77777).length === 1);
  s.o2 = 50; s.escape();
  const ev2 = run(s, 3, (s) => { calm(s); s.steer(v.x); });
  check('7 missed vent: breathed on the escape', ev2.some(e => e.type === 'vent' && e.id === 77777) && v.cool > 0);
  check('7 vent refills 20%, capped', ev2.filter(e => e.type === 'vent').every(e => e.to - e.from <= CFG.O2.vent + 1e-6));
}
// 8. low oxygen on the escape: leaving when the notch says so is enough
{
  let ok = 0, n = 0, worst = 99;
  for (let seed = 2000; seed < 2030; seed++) {
    const s = fresh(seed); s.beginDive();
    let rel = false;
    for (let t = 0; t < 60 && s.active(); t += DT) {
      calm(s);
      // dive straight down, steering away from jellies only by staying clear in a cleared shaft
      if (!rel && s.o2s() <= s.retS() + 1.0) { s.escape(); rel = true; }
      s.step(DT); s.drain();
      if (s.state === GS.DIVING) clearJellies(s, s.diver.y + 2, s.diver.y - 4);
      if (s.state === GS.ESCAPING) clearJellies(s, s.diver.y + 4, s.diver.y - 2);
    }
    n++; if (s.state === GS.BANKING || s.state === GS.POCKET) { ok++; worst = Math.min(worst, s.bank ? s.bank.o2From : s.o2); }
  }
  check('8 low O2 on escape: leaving at the notch always makes it home', ok === n, `${ok}/${n}, least air on arrival ${worst.toFixed(1)}%`);
}
// 9. reaching the pocket with almost no oxygen: the emergency window, then a real refill
{
  const s = fresh(1009); s.beginDive(); clearJellies(s, 0, -80);
  run(s, 2, calm);
  s.escape();
  s.o2 = 0.2;
  const ev = untilState(s, GS.BANKING, 5, calm);
  check('9 empty tank: emergency window opens', ev.some(e => e.type === 'gasp'));
  check('9 reaching the pocket inside the window saves the diver', s.state === GS.BANKING && s.grace < 0);
  run(s, 1.2, calm);
  check('9 the pocket refills the tank', s.o2 === CFG.O2.max);
  // the window can't be reset without real air
  const s2 = fresh(1009); s2.beginDive(); clearJellies(s2, 0, -80); run(s2, 3, calm);
  s2.o2 = 0; const ev2 = run(s2, 3, calm);
  check('9 window is not renewed without air: out of air', ev2.filter(e => e.type === 'gasp').length === 1 && ev2.some(e => e.type === 'death' && e.cause === 'oxygen'));
}
// 10. dying with unbanked treasure
{
  const s = fresh(1010); s.beginDive(); clearJellies(s, 0, -80);
  run(s, 2, calm); s.escape(); untilState(s, GS.POCKET, 15, calm);
  const banked = s.run.banked;
  s.beginDive(); run(s, 2, calm);
  s.dive.haul = 345; s.o2 = 0;
  run(s, 4, calm);
  check('10 death with haul: unbanked haul is lost', s.run.lost === 345 && s.run.cause === 'oxygen');
  check('10 death with haul: banked score kept as the final score', s.run.banked === banked && s.score() === banked, `banked ${banked}`);
}
// 11. restart: everything back to the start
{
  const s = fresh(1011); s.beginDive(); run(s, 2, calm); s.escape(); untilState(s, GS.POCKET, 15, calm);
  s.beginDive(); s.o2 = 0; run(s, 6, calm);
  const over = s.state === GS.OVER;
  s.reset(1012);
  check('11 restart: clean state', over && s.state === GS.READY && s.run.banked === 0 && s.cp.n === 0 && s.cp.y === CFG.START_Y && s.o2 === CFG.O2.max && s.events.length === 0 && s.dive.haul === 0);
  check('11 restart: first formation within a second of the pocket', s.world.treasures.some(t => s.cp.y - t.y < fallSpeed0() * 1.2));
  check('11 restart: dives again', s.beginDive() && s.state === GS.DIVING);
}
function fallSpeed0() { return CFG.DIVE.v0; }
// 12. several cycles: banking adds up; each checkpoint is deeper
{
  let okSum = true, okDeeper = true, cyc = 0;
  for (let seed = 3000; seed < 3010; seed++) {
    const s = createSim(); s.reset(seed);
    const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
    let t = 0, held = false, sum = 0, lastCp = s.cp.y;
    while (t < 200 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      for (const e of s.drain()) {
        if (e.type === 'bank') sum += e.haul;
        if (e.type === 'checkpoint') { if (!(e.y < lastCp)) okDeeper = false; lastCp = e.y; cyc++; }
      }
    }
    if (sum !== s.run.banked) okSum = false;
  }
  check('12 several cycles: banked equals the sum of banks', okSum);
  check('12 several cycles: every checkpoint is deeper than the last', okDeeper, `${cyc} checkpoints over 10 runs`);
}
// 13. farming: tiny dives pay far less than real ones; false starts earn nothing
{
  const f = [], k = [];
  for (let i = 0; i < 12; i++) { const a = play('farmer', 4000 + i), b = play('skilled', 4000 + i); f.push(a.score / a.t); k.push(b.score / b.t); }
  const avg = a => a.reduce((p, q) => p + q, 0) / a.length;
  check('13 farming: short dives earn under half the rate of real dives', avg(f) < avg(k) * 0.5, `${avg(f).toFixed(1)}/s vs ${avg(k).toFixed(1)}/s`);
  const s = fresh(1013); s.beginDive(); s.step(DT); s.escape(); untilState(s, GS.POCKET, 3);
  check('13 false start: no bank, no checkpoint', s.run.banks === 0 && s.cp.n === 0 && s.run.falseStarts === 1);
  check('13 air can never exceed the tank', s.o2 <= CFG.O2.max);
}
// 14. depth: the full repertoire, deadly jellies only deep
{
  const kinds = {}; let deadlyShallow = 0, deadlyDeep = 0;
  for (let seed = 5000; seed < 5006; seed++) {
    const s = createSim(); s.reset(seed);
    const bot = makeBot(s, ARCH.skilled, G.makeRng(seed), G);
    let t = 0, held = false;
    while (t < 300 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      for (const e of s.drain()) if (e.type === 'attack' && e.phase === 'anticipate') { const m = s.depthM(), k = e.kind + (m >= CFG.M.suckM ? '@deep' : m >= CFG.M.sweepM ? '@twilight' : '@shallow'); kinds[k] = (kinds[k] || 0) + 1; }
    }
    const w = createSim(); w.reset(seed); w.world.gen(-1200);
    for (const j of w.world.jellies) { if (j.deadly) { if (G.metresAt(j.y0) < CFG.LETHAL.m) deadlyShallow++; else deadlyDeep++; } }
  }
  check('14 depth: sweep and suction appear in the deep, steal too', (kinds['sweep@deep'] || 0) > 0 && (kinds['suction@deep'] || 0) > 0 && ((kinds['steal@deep'] || 0) + (kinds['steal@shallow'] || 0)) > 0, JSON.stringify(kinds));
  check('14 depth: one new attack per band (no sweep above ' + CFG.M.sweepM + ' m, no suction above ' + CFG.M.suckM + ' m)', !(kinds['sweep@shallow']) && !(kinds['suction@shallow']) && !(kinds['suction@twilight']));
  check('14 depth: deadly jellies only below ' + CFG.LETHAL.m + ' m', deadlyShallow === 0 && deadlyDeep > 0, `deep ${deadlyDeep}`);
}

// ---- global properties over many bot runs ---------------------------------------
{
  const gapWhere = {}, escCounts = []; let escN = 0, teleport = 0, repeats = 0, pocketAttacks = 0, longGap = 0, gaps = [], maxGap = 0, o2Over = 0, dup = 0;
  for (const arch of ['skilled', 'novice', 'greedy']) for (let seed = 6000; seed < 6015; seed++) {
    const s = createSim(); s.reset(seed);
    const bot = makeBot(s, ARCH[arch], G.makeRng(seed), G);
    let t = 0, held = false, lastMy = s.mon.y, lastDy = s.diver.y, run3 = [], lastA = -99, lastInteract = 0, seenT = new Set();
    while (t < 240 && s.state !== GS.OVER) {
      held = applyInput(s, bot(t), held); s.step(DT); t += DT;
      // the predator never jumps: its step follows the diver's own movement plus its own limited speed
      const dm = Math.abs((s.mon.y - lastMy) - (s.diver.y - lastDy));
      if (dm > 40 * DT && !(s.mon.attack && s.mon.attack.phase === 'execute') && s.state !== GS.DYING) teleport++;
      lastMy = s.mon.y; lastDy = s.diver.y;
      if (s.o2 > CFG.O2.max + 1e-9) o2Over++;
      for (const e of s.drain()) {
        if (e.type === 'attack' && e.phase === 'anticipate') { if (e.guard) continue; if (s.runT - lastA > 8) run3 = []; lastA = s.runT; run3.push(e.kind); if (run3.length > 3) run3.shift(); if (run3.length === 3 && run3.every(k => k === run3[0])) repeats++; if (s.state !== GS.DIVING && s.state !== GS.ESCAPING) pocketAttacks++; }
        if (e.type === 'collect') { if (seenT.has(e.id)) dup++; seenT.add(e.id); }
        if (e.type === 'escape') escN = 0;
        if (s.state === GS.ESCAPING && ['collect', 'shock', 'vent', 'jellyPass'].includes(e.type) || (e.type === 'attack' && e.phase === 'anticipate' && s.state === GS.ESCAPING)) escN++;
        if (e.type === 'bank') escCounts.push(escN);
        if (['collect', 'attack', 'shock', 'vent', 'dodge', 'steal', 'escape', 'bank', 'guard', 'jellyPass'].includes(e.type)) {
          if (s.state === GS.DIVING || s.state === GS.ESCAPING) { const g = s.runT - lastInteract; if (g > 0) { gaps.push(g); maxGap = Math.max(maxGap, g); if (g > 4) { longGap++; gapWhere[s.state] = (gapWhere[s.state] || 0) + 1; } } }
          lastInteract = s.runT;
        }
        if (e.type === 'dive') lastInteract = s.runT;
      }
    }
  }
  gaps.sort((a, b) => a - b);
  const p = q => gaps[Math.floor(gaps.length * q)].toFixed(2);
  check('no monster teleporting', teleport === 0, `${teleport} jumps`);
  check('no attack loops (3 of one kind in a row)', repeats === 0, `${repeats}`);
  check('no attack started outside a dive or escape', pocketAttacks === 0);
  check('no duplicate collection', dup === 0);
  check('no O2 above the tank', o2Over === 0);
  escCounts.sort((a, b) => a - b);
  const eq = q => escCounts[Math.floor(escCounts.length * q)];
  check('escape: 2-5 interactions on a typical way up', eq(0.5) >= 2 && eq(0.5) <= 5, `median ${eq(0.5)}, 25% ${eq(0.25)}, 75% ${eq(0.75)} over ${escCounts.length} escapes`);
  check('pacing: an interaction every 1-3 s', gaps[Math.floor(gaps.length * 0.9)] <= 3, `median ${p(0.5)} s, 90% ${p(0.9)} s, 99% ${p(0.99)} s, max ${maxGap.toFixed(1)} s, >4 s ${longGap}/${gaps.length} ${JSON.stringify(gapWhere)}`);
}
{
  // printed for the record; checked above via the pacing line
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
