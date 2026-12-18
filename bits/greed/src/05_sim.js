// =====================================================================
// The simulation: GameStateManager, dive controller, checkpoints, oxygen,
// collisions and scoring. Hold to dive, release to escape to the deepest
// activated pocket and bank the haul. Pockets passed on the way down become
// the new checkpoint (air refilled, haul still at risk). A lost dive costs
// only the unbanked haul and one life; checkpoint and banked score stay.
// No rendering, no DOM: it runs headless for dev/bots.js and the checks.
// =====================================================================
function createSim() {
  const S = { state: GS.READY, events: [] };
  let W, E;
  const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
  S.drain = () => { const e = S.events; S.events = []; return e; };
  const O2RATE = CFG.O2.max / CFG.O2.tankS;
  S.O2RATE = O2RATE;
  const mon = createMonster(S, emit);
  S.monster = mon;

  // ---- ExpeditionManager: start fresh, or rebuild a saved expedition exactly ----------
  S.reset = function (seed, mode, saved) {
    E = S.exp = saved && !saved.over ? saved : newExpedition(seed, mode);
    S.seed = E.seed; S.mode = E.mode;
    W = S.world = createWorld(E.seed, new Set(E.collected));
    S.brng = makeRng((E.seed ^ 0x9E3779B9) >>> 0);
    S.t = 0; S.runT = 0; S.events = []; S.dyingT = 0; S.bank = null; S.refill = null;
    // the world is regenerated chunk by chunk down to the checkpoint, dropping what lies behind
    let y = -10;
    for (;;) {
      W.gen(y);
      const p = W.pockets[E.cp];
      if (p && y <= p.y - CFG.GEN.look) break;
      y -= 30; W.cull(y + 90);
    }
    for (const rec of E.troves) { W.gen(Math.min.apply(null, rec.items.map(i => i.y)) - 26); W.addTrove(0, rec); }
    S.cp = W.pockets[E.cp];
    W.cull(S.cp.y + 16);
    S.diver = { x: 0, y: S.cp.y, vx: 0, vy: 0, tx: 0, nudge: 0, facing: 1, maxDepth: E.maxM, stun: 0, invuln: 0 };
    S.o2 = CFG.O2.max; S.grace = -1; S.breathT = 0;
    S.run = {
      lost: 0, dives: 0, banks: 0, falseStarts: 0, checkpoints: 0, deaths: 0, cause: null, depthM: E.maxM,
      count: { pearl: 0, relic: 0, abyssal: 0 }, collected: 0, vents: 0, ventsMissed: 0, troves: 0, caches: 0,
      attacks: 0, dodges: 0, nearMisses: 0, steals: 0, stolen: 0, shocks: 0, guards: 0,
      graceUsed: 0, graceSaves: 0, cycleS: [], diveS: [], escapeS: [], escAttacks: [], banked: [], bonus: { depth: 0, combo: 0, skill: 0, escape: 0 }
    };
    mon.reset();
    S.dive = createDive(E.dives, S.cp);
    S.state = E.over ? GS.OVER : GS.READY;
  };
  function go(to) {
    if (S.state === to) return true;
    if (!(GS_NEXT[S.state] || []).includes(to)) return false;
    const from = S.state; S.state = to; emit('state', { from, to });
    return true;
  }
  S.active = () => S.state === GS.DIVING || S.state === GS.ESCAPING;
  S.isPlaying = () => S.state !== GS.READY && S.state !== GS.DYING && S.state !== GS.DOWN && S.state !== GS.OVER;
  S.depthM = () => metresAt(S.diver.y);
  S.zone = () => zoneAt(S.depthM());
  S.o2s = () => S.o2 / O2RATE;
  // seconds of air the way home costs from here, and as a fraction of the tank (the gauge's notch)
  S.retS = () => Math.max(0, S.cp.y - S.diver.y) / CFG.RISE.v;
  S.retFrac = () => clamp(S.retS() * O2RATE / CFG.O2.max, 0, 1);
  S.haul = () => S.dive.haul;
  S.score = () => E.banked;
  S.nextPocket = () => W.pockets[S.cp.n + 1] || null;
  S.nearPocket = (y, m) => { for (const p of W.pockets) if (Math.abs(y - p.y) < m) return true; return false; };
  S.steer = function (tx) { S.diver.tx = clamp(tx + S.diver.nudge, -CFG.HALF_W, CFG.HALF_W); };
  S.jellyPosAt = (j, t, out) => jellyPosAt(j, t, out);
  S.jellyPos = (j, out) => jellyPosAt(j, S.t, out);

  // ---- DiveController: hold to dive, release to escape ------------------------------
  S.start = S.beginDive = function () {
    if (S.state !== GS.READY && S.state !== GS.POCKET) return false;
    const d = S.diver;
    d.x = clamp(d.x, -CFG.HALF_W, CFG.HALF_W); d.tx = d.x; d.nudge = 0; d.vy = 0; d.y = S.cp.y; d.stun = 0; d.invuln = 0;
    E.dives++;
    S.dive = createDive(E.dives, S.cp);
    const dv = S.dive;
    dv.started = true; dv.runT0 = S.runT;
    S.o2 = CFG.O2.max; S.grace = -1; S.refill = null;
    go(GS.DIVING);
    S.run.dives++;
    mon.beginDive(E.dives === 1);
    emit('dive', { n: dv.n, cp: S.cp.n });
    return true;
  };
  S.escape = function () {
    if (S.state !== GS.DIVING) return false; // committed once per dive
    const dv = S.dive;
    dv.escT = 0; dv.diveS = dv.t;
    go(GS.ESCAPING);
    // how hard the chase is: what you carry, how far down you are, how roused it is
    dv.pursuit0 = mon.beginEscape(dv.haul);
    emit('escape', { haul: dv.haul, pursuit: dv.pursuit0 });
    return true;
  };
  // a lost dive: back to the checkpoint with a full tank, if the expedition goes on
  S.respawn = function () {
    if (S.state !== GS.DOWN) return false;
    const d = S.diver;
    Object.assign(d, { x: 0, y: S.cp.y, vx: 0, vy: 0, tx: 0, nudge: 0, stun: 0, invuln: 0 });
    S.o2 = CFG.O2.max; S.grace = -1; S.refill = null;
    S.dive = createDive(E.dives, S.cp);
    mon.reset();
    go(GS.POCKET);
    return true;
  };

  // ---- CheckpointManager: a pocket reached on the way down is the new safe place ------
  function activate(p) {
    const dv = S.dive, prev = S.cp;
    S.cp = p; E.cp = p.n; E.cpM = metresAt(p.y);
    if (dv.haul > 0) dv.held++;
    S.refill = { from: S.o2, t: 0 };
    if (S.grace >= 0) S.run.graceSaves++;
    S.grace = -1; S.breathT = 0.8;
    S.run.checkpoints++;
    // what lies behind the new checkpoint is never visited again
    W.cull(p.y + 16);
    const keep = new Set(); for (const t of W.treasures) if (t.taken) keep.add(t.id);
    E.collected = E.collected.filter(id => keep.has(id));
    emit('checkpoint', { n: p.n, y: p.y, depthM: E.cpM, held: dv.held, from: prev.n });
    emit('persist');
  }

  // ---- jellyfish ---------------------------------------------------------------------
  const _jp = {};
  function jellyHit(j, d) { return jellyDist(j, S.jellyPos(j, _jp), d.x, d.y) < CFG.DIVER_R; }
  function shock(j) {
    const d = S.diver, dv = S.dive, p = S.jellyPos(j, _jp), SH = CFG.SHOCK;
    if (j.deadly) { die('jelly', { id: j.id }); return; }
    if (d.invuln > 0) return;
    d.stun = SH.stun; d.invuln = SH.invuln;
    const before = S.o2;
    S.o2 = Math.max(0, S.o2 - SH.o2);
    if (S.refill) S.refill = null;
    d.vx = (sign(d.x - p.x) || 1) * SH.knock; d.vy *= 0.3;
    endStreak();
    dv.shocked = true; if (S.state === GS.ESCAPING) dv.escShocked = true;
    S.mon.opening = SH.opening; // a stunned diver is an opportunity
    S.run.shocks++;
    emit('shock', { id: j.id, x: d.x, y: d.y, from: before, to: S.o2 });
  }

  // ---- death ---------------------------------------------------------------------------
  function die(cause, extra) {
    if (!S.active()) return;
    const dv = S.dive;
    S.run.cause = cause; S.run.lost = dv.haul; S.run.deaths++;
    E.lives = Math.max(0, E.lives - 1); E.deaths++; E.cleanStreak = 0;
    if (E.lives <= 0) E.over = true;
    go(GS.DYING);
    S.dyingT = cause === 'jelly' ? 0.8 : cause === 'monster' ? 1.2 : 1.7;
    if (S.mon.attack) S.mon.attack.phase = 'recover';
    emit('death', Object.assign({ cause, x: S.diver.x, y: S.diver.y, lost: dv.haul, lives: E.lives, over: E.over }, extra || {}));
    emit('persist');
  }

  // ---- ScoreManager + ComboManager ------------------------------------------------------
  function endStreak() { const dv = S.dive; if (dv.mult > 1) emit('streakEnd'); dv.streak = 0; dv.mult = 1; }
  function nearestHazard(x, y) {
    let best = 9;
    for (const j of W.jellies) { if (Math.abs(j.y0 - y) > 3) continue; best = Math.min(best, jellyDist(j, S.jellyPos(j, _jp), x, y) - CFG.DIVER_R); }
    for (const b of W.rocks) { if (Math.abs(b.y - y) > b.r + 2) continue; best = Math.min(best, Math.hypot(b.x - x, b.y - y) - b.r - CFG.DIVER_R); }
    return best;
  }
  function collect() {
    const d = S.diver, dv = S.dive, m = S.mon, L = dv.ledger, K = CFG.SKILL;
    for (const t of W.treasures) {
      if (t.taken || Math.abs(t.y - d.y) > 1.2) continue;
      const def = TREASURE[t.type];
      if (Math.hypot(t.x - d.x, t.y - d.y) > def.r + CFG.PICK_R) continue;
      t.taken = true; // atomic: each object is collected once, for the whole expedition
      E.collected.push(t.id); W.collected.add(t.id);
      dv.streak = S.runT - dv.lastCollectT <= CFG.STREAK.window ? dv.streak + 1 : 1;
      dv.lastCollectT = S.runT;
      const mult = streakMult(dv.streak);
      const base = t.value, depthB = Math.round(base * (t.zm - 1)), comboB = Math.round((base + depthB) * (mult - 1));
      // skill: a piece taken right beside a hazard, inside the predator's recovery, or the last of a chain
      let skill = 0; const why = [];
      if (nearestHazard(t.x, t.y) < K.precisionR || nearestHazard(d.x, d.y) < K.precisionR * 0.6) { const b = Math.round(K.precision * t.zm); skill += b; L.notes.precision += b; why.push('precision'); }
      if (dv.openingT > 0) { const b = Math.round(K.opening * t.zm); skill += b; L.notes.opening += b; why.push('opening'); }
      if (t.chain) {
        const c = dv.chains[t.chain] || (dv.chains[t.chain] = { n: 0, v: 0 });
        c.n++; c.v += base;
        if (c.n === t.chainN) { const b = Math.round(c.v * K.chain); skill += b; L.notes.chain += b; why.push('chain'); }
      }
      L.treasure += base; L.depth += depthB; L.combo += comboB; L.skill += skill;
      dv.haul = L.total();
      dv.mult = mult; dv.collected++;
      const pts = base + depthB + comboB + skill;
      S.run.count[t.type]++; S.run.collected++; E.treasures++;
      if (t.trove) S.run.troves++;
      if (t.hidden) S.run.caches++;
      if (t.type === 'abyssal' || t.trove || t.hidden) E.rare++;
      dv.lastVal = base; dv.lastValT = S.runT;
      if (t.type !== 'pearl') {
        dv.rare++;
        // a rare piece wakes it: the eye opens and it starts to close in
        if (S.state === GS.DIVING && (m.state === MS.DORMANT || m.state === MS.STALKING || m.state === MS.HUNTING)) {
          m.hideT = 0;
          if (m.state === MS.DORMANT) mon.setMode(MS.STALKING);
          m.t = 0; m.dur = S.brng.range(1.2, 2.2);
        }
      }
      if (t.bait && m.guard === t) m.guard = null;
      emit('collect', { kind: t.type, value: base, pts, mult, streak: dv.streak, x: t.x, y: t.y, id: t.id, haul: dv.haul, why, trove: !!t.trove, hidden: !!t.hidden, form: t.form });
    }
    if (dv.streak > 0 && S.runT - dv.lastCollectT > CFG.STREAK.window) endStreak();
  }
  // a genuine dodge: a fixed, explained skill bonus; it keeps the streak alive
  S.onDodge = function (kind, margin, threat) {
    const r = S.run, dv = S.dive, L = dv.ledger, K = CFG.SKILL;
    if (!threat || !S.active()) { emit('dodge', { kind, margin, close: false, bonus: 0, genuine: false }); return; }
    r.dodges++; E.dodges++;
    if (S.state === GS.ESCAPING) dv.escDodges++;
    const zm = depthMult(S.depthM()), close = margin < K.nearMargin;
    let bonus = Math.round(K.dodge * zm);
    L.notes.dodge += bonus;
    if (close) { const nb = Math.round(K.near * zm); bonus += nb; L.notes.near += nb; r.nearMisses++; }
    L.skill += bonus; dv.haul = L.total();
    if (dv.streak > 0) dv.lastCollectT = S.runT;
    emit('dodge', { kind, margin, close, bonus, genuine: true });
  };
  // the snatch: a share of every part of the unbanked haul
  S.onSteal = function (a) {
    const dv = S.dive;
    const took = dv.ledger.scale(1 - CFG.STEAL.frac);
    dv.haul = dv.ledger.total();
    S.run.steals++; S.run.stolen += took;
    if (S.state === GS.ESCAPING) dv.escStolen = true;
    endStreak();
    emit('steal', { amount: took, haul: dv.haul, x: a.gx, y: a.gy });
    return took;
  };
  // a missed strike leaves it open for a moment
  S.openWindow = function () { if (!S.active()) return; S.dive.openingT = CFG.SKILL.openingS; emit('opening'); };

  // ---- OxygenManager + AirPocketManager ----------------------------------------------
  function breathe(dt) {
    const d = S.diver, dv = S.dive;
    if (S.refill) {
      S.refill.t += dt;
      S.o2 = lerp(S.refill.from, CFG.O2.max, smooth(S.refill.t / CFG.O2.refillS));
      if (S.refill.t >= CFG.O2.refillS) { S.o2 = CFG.O2.max; S.refill = null; }
    } else S.o2 = Math.max(0, S.o2 - O2RATE * dt);
    for (const v of W.vents) {
      if (v.cool > 0) continue;
      if (!v.passed && S.state === GS.DIVING && v.y > d.y + v.r + 1.2) { v.passed = true; S.run.ventsMissed++; emit('ventMissed', { id: v.id }); }
      if (Math.hypot(v.x - d.x, v.y - d.y) < v.r + CFG.PICK_R) {
        const before = S.o2;
        S.o2 = Math.min(CFG.O2.max, S.o2 + CFG.O2.vent);
        if (S.grace >= 0) S.run.graceSaves++;
        S.grace = -1; S.breathT = 0.8;
        v.cool = CFG.O2.ventCool; v.uses++; v.passed = true;
        S.run.vents++;
        emit('vent', { id: v.id, x: v.x, y: v.y, from: before, to: S.o2 });
      }
    }
    // the turn-back moment: the air left is about what the way home costs
    if (!dv.warned && S.state === GS.DIVING && S.o2s() < S.retS() + CFG.O2.warnS) { dv.warned = true; emit('turnBack'); }
    if (S.o2 <= 0) {
      // a short emergency window; only real air closes it
      if (S.grace < 0) { S.grace = CFG.O2.graceS; S.run.graceUsed++; emit('gasp'); }
      S.grace -= dt;
      if (S.grace <= 0) die('oxygen');
    }
    S.breathT = Math.max(0, S.breathT - dt);
  }

  // ---- PlayerController ---------------------------------------------------------------
  function stepDiver(dt) {
    const d = S.diver, ST = CFG.STEER, st = S.state;
    d.stun = Math.max(0, d.stun - dt); d.invuln = Math.max(0, d.invuln - dt);
    if (d.stun > 0) d.vx = approach(d.vx, 0, 6 * dt);
    else d.vx = approach(d.vx, clamp((d.tx - d.x) * ST.k, -ST.maxV, ST.maxV), ST.accel * dt);
    d.x += d.vx * dt;
    if (Math.abs(d.vx) > 0.4) d.facing = sign(d.vx);
    let vt = st === GS.DIVING ? -fallSpeed(S.depthM()) : st === GS.ESCAPING ? CFG.RISE.v : 0;
    if (d.stun > 0) vt *= 0.4;
    d.vy = approach(d.vy, vt, (st === GS.ESCAPING ? CFG.RISE.acc : CFG.DIVE.acc) * dt);
    d.y += d.vy * dt;
    // CollisionManager: rocks push out and slide toward open water, going down or coming up
    const R = CFG.DIVER_R;
    for (const b of W.rocks) {
      if (Math.abs(b.y - d.y) > b.r + 1) continue;
      const dx = d.x - b.x, dy = d.y - b.y, dist = Math.hypot(dx, dy), mm = b.r + R;
      if (dist < mm && dist > 1e-6) {
        const nx = dx / dist, ny = dy / dist;
        d.x = b.x + nx * mm; d.y = b.y + ny * mm;
        const vn = d.vx * nx + d.vy * ny;
        if (vn < 0) { d.vx -= vn * nx; d.vy -= vn * ny; }
        if (Math.abs(ny) > 0.2) {
          const out = b.tip || (Math.abs(nx) > 0.15 ? sign(nx) : sign(d.x - b.x + (d.x >= 0 ? -0.01 : 0.01)));
          d.vx += out * 14 * dt;
          const nd = out * 4.5 * dt; d.nudge += nd; d.tx = clamp(d.tx + nd, -CFG.HALF_W, CFG.HALF_W);
        }
      }
    }
    // currents from the predator drift the steering target; the player must answer them
    if (S.flow.x) { const nd = S.flow.x * dt; d.nudge += nd; d.tx = clamp(d.tx + nd, -CFG.HALF_W, CFG.HALF_W); }
    if (d.x < -CFG.HALF_W) { d.x = -CFG.HALF_W; if (d.vx < 0) d.vx = 0; }
    if (d.x > CFG.HALF_W) { d.x = CFG.HALF_W; if (d.vx > 0) d.vx = 0; }
    if (d.y > S.cp.y) { d.y = S.cp.y; if (d.vy > 0 && st !== GS.ESCAPING) d.vy = 0; }
    d.maxDepth = Math.max(d.maxDepth, S.depthM());
  }

  // ---- reaching the checkpoint on the way up: bank exactly once ----------------------
  function reachPocket() {
    const d = S.diver, dv = S.dive, X = CFG.ESCAPE;
    d.y = S.cp.y; d.vy = 0;
    mon.rest();
    S.grace = -1; S.refill = null;
    const dep = S.cp.y - dv.minY;
    if (dv.haul === 0 && dep < CFG.POCKET.falseStart && dv.held === 0) {
      // a false start: nothing to bank
      S.run.falseStarts++;
      go(GS.POCKET);
      S.o2 = CFG.O2.max;
      return;
    }
    const L = dv.ledger, haul = L.total();
    // the escape bonus: carried past pockets, brought home through a chase, brought home clean
    const parts = { held: 0, pursuit: 0, clean: 0 };
    let clean = false;
    if (haul > 0) {
      parts.held = Math.round(haul * Math.min(X.heldMax, dv.held * X.held));
      if (dv.escAttacks > 0 && !dv.escStolen) parts.pursuit = Math.round(haul * X.pursuit);
      clean = dv.escT >= X.cleanMinS && !dv.escShocked && !dv.escStolen;
      if (clean) parts.clean = Math.round(haul * X.clean);
    }
    const escape = parts.held + parts.pursuit + parts.clean;
    const amount = haul + escape;
    dv.haul = 0; // banked exactly once
    E.banked += amount; E.cycles++; E.escapes++; E.bestHaul = Math.max(E.bestHaul, amount);
    if (haul > 0) { E.qualifying++; E.rareSince++; E.cleanStreak = clean ? E.cleanStreak + 1 : 0; E.bestClean = Math.max(E.bestClean, E.cleanStreak); }
    const r = S.run;
    r.banks++; r.banked.push(amount);
    r.bonus.depth += L.depth; r.bonus.combo += L.combo; r.bonus.skill += L.skill; r.bonus.escape += escape;
    r.diveS.push(dv.diveS || 0); r.escapeS.push(dv.escT); r.cycleS.push(S.runT - dv.runT0 + CFG.POCKET.bankS);
    r.escAttacks.push(dv.escAttacks || 0);
    endStreak();
    go(GS.BANKING);
    S.bank = { t: 0, amount, o2From: S.o2 };
    emit('bank', { haul: amount, total: E.banked, treasure: L.treasure, depth: L.depth, combo: L.combo, skill: L.skill, escape, parts, notes: Object.assign({}, L.notes), clean, cleanStreak: E.cleanStreak, cp: S.cp.n });
    // the reward schedule: after 3-5 qualifying cycles, a rare trove waits in water not yet seen
    if (haul > 0 && E.rareSince >= E.rareDue) {
      const yHint = Math.min(CFG.START_Y - E.maxM / CFG.M_PER_U, S.cp.y) - 18;
      const rec = W.addTrove(yHint);
      if (rec) { E.troves.push(rec); E.rareSince = 0; E.rareDue = rareDue(E.seed, rec.k + 1); emit('trove', { k: rec.k, y: rec.items[0].y }); }
    }
    emit('persist');
  }
  function stepBank(dt) {
    const bk = S.bank;
    bk.t += dt;
    S.o2 = lerp(bk.o2From, CFG.O2.max, smooth(bk.t / CFG.O2.refillS));
    const d = S.diver; d.vx *= Math.exp(-4 * dt); d.x += d.vx * dt;
    if (bk.t >= CFG.POCKET.bankS) { S.o2 = CFG.O2.max; S.bank = null; go(GS.POCKET); }
  }

  // ---- the step -----------------------------------------------------------------------
  S.step = function (dt) {
    dt = Math.min(dt, 1 / 20);
    S.t += dt;
    const d = S.diver;
    for (const v of W.vents) if (v.cool > 0) v.cool = Math.max(0, v.cool - dt);
    if (S.state === GS.READY) { d.y = S.cp.y; return; }
    if (S.state === GS.DYING) {
      S.dyingT -= dt;
      const c = S.run.cause, m = S.mon;
      if (c === 'monster') { d.x = damp(d.x, m.x, 6, dt); d.y = damp(d.y, m.y - 1, 6, dt); }
      else if (c === 'oxygen') { d.vy = approach(d.vy, -0.8, 3 * dt); d.y += d.vy * dt; d.vx *= Math.exp(-2 * dt); d.x += d.vx * dt; }
      else { d.vx *= Math.exp(-8 * dt); d.vy *= Math.exp(-6 * dt); d.y += d.vy * dt; }
      if (S.dyingT <= 0) { go(E.over ? GS.OVER : GS.DOWN); if (E.over) emit('over', { banked: E.banked }); }
      return;
    }
    if (S.state === GS.OVER || S.state === GS.DOWN) return;
    S.runT += dt;
    if (S.state === GS.POCKET) { stepDiver(dt); d.y = S.cp.y; d.vy = 0; S.o2 = CFG.O2.max; mon.step(dt); return; }
    if (S.state === GS.BANKING) { stepBank(dt); mon.step(dt); return; }
    const dv = S.dive;
    dv.t += dt;
    if (S.state === GS.ESCAPING) dv.escT += dt;
    dv.openingT = Math.max(0, dv.openingT - dt);
    stepDiver(dt);
    if (S.state === GS.ESCAPING && d.y >= S.cp.y - 0.02) { reachPocket(); mon.step(dt); return; }
    if (S.state === GS.DIVING) { const p = S.nextPocket(); if (p && d.y <= p.y) activate(p); }
    mon.step(dt);
    collect();
    for (const t of W.treasures) if (t.hidden && !t.revealed && Math.abs(t.y - d.y) < CFG.CACHE.reveal && Math.hypot(t.x - d.x, t.y - d.y) < CFG.CACHE.reveal) { t.revealed = true; emit('reveal', { id: t.id, x: t.x, y: t.y }); }
    breathe(dt);
    if (!S.active()) return;
    // contact: jellyfish shock (the rare deadly kind kills), then the predator
    for (const j of W.jellies) if (Math.abs(j.y0 - d.y) < 2.5 && jellyHit(j, d)) { shock(j); break; }
    // slipping past a jellyfish close: counted, never rewarded on its own
    for (const j of W.jellies) {
      if (j.cross || Math.abs(j.y0 - d.y) > 1.5) continue;
      const side = d.y > j.y0 ? 1 : -1;
      if (j.lastSide && j.lastSide !== side && d.invuln <= 0) {
        const p = S.jellyPos(j, _jp), gapX = Math.abs(d.x - p.x) - JELLY.bellR * j.s - CFG.DIVER_R;
        if (gapX < 0.9) emit('jellyPass', { id: j.id, margin: gapX });
      }
      j.lastSide = side;
    }
    if (S.active()) { const h = mon.hits(d); if (h) die('monster', { part: h }); }
    dv.minY = Math.min(dv.minY, d.y);
    E.maxM = Math.max(E.maxM, S.depthM());
    W.gen(d.y - CFG.GEN.look);
    S.run.depthM = Math.max(S.run.depthM, d.maxDepth);
  };
  return S;
}
