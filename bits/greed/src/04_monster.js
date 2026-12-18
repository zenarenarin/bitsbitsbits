// =====================================================================
// MonsterAI + MonsterAttackController: the predator. Hidden interest
// (never shown, never scores), learnable behaviour, and four attacks that
// each run anticipation -> telegraph -> execution -> recovery and can each
// be dodged by steering. It reads the diver's line, never future input.
// =====================================================================
function createMonster(S, emit) {
  const M = CFG.M;
  const W = () => S.world;
  const brng = { range: (a, b) => S.brng.range(a, b), int: (a, b) => S.brng.int(a, b), sign: () => S.brng.sign(), chance: p => S.brng.chance(p) };
  const rnd = () => S.brng();
  // deeper water: shorter (still readable) telegraphs, shorter recoveries
  const deepK = () => clamp(S.depthM() / M.deepM, 0, 1);
  const teleK = () => lerp(1, M.teleMin, deepK());
  const recK = () => lerp(1, M.recMin, deepK());
  // hidden interest: what you carry, what you just took, how deep, how long since the air, how often you met
  function aggression() {
    const m = S.mon, dv = S.dive, zm = depthMult(S.depthM());
    const depth = 0.25 * clamp(S.depthM() / 1200, 0, 1);
    const greed = 0.25 * clamp(dv.haul / (350 * zm), 0, 1) + 0.1 * clamp(dv.lastVal / 200, 0, 1) * Math.exp(-(S.runT - dv.lastValT) / 8) + 0.08 * clamp(dv.rare / 3, 0, 1);
    // time in dangerous territory: since the last bank, carried past pockets or not
    const time = 0.25 * clamp(dv.t / 40, 0, 1) + 0.09 * Math.min(3, dv.held);
    const enc = 0.06 * clamp(m.encounters / 8, 0, 1);
    return clamp(depth + greed + time + enc, 0, 1);
  }
  // carried too long or past too many pockets: it stops giving you room
  const frenzy = () => S.state === GS.DIVING && (S.dive.held >= 2 || S.dive.t > 50);
  function setMode(s, dur) {
    const m = S.mon; if (m.state === s && dur == null) return;
    const from = m.state; m.state = s; m.t = 0; m.dur = dur || 0;
    if (from !== s) emit('mstate', { from, to: s });
  }
  const dir = () => (S.state === GS.ESCAPING ? 1 : -1);
  function predictX(lead) {
    const d = S.diver, m = S.mon, A = m.aggr;
    // it reads your line, and remembers which way you like to slip away
    const x = d.x + d.vx * lead * (1 - Math.min(0.6, m.jitter * 0.25)) + m.dodgeBias * 0.6 * A;
    return clamp(x, -CFG.HALF_W + 0.3, CFG.HALF_W - 0.3);
  }
  const _q = {};
  // the whole way from here to there must be clear for the next few metres (ahead = the way the diver moves)
  function corridor(x0, x1) {
    const d = S.diver, up = dir() > 0, ahead = Math.max(5, Math.abs(d.vy) * 1.7);
    const yTop = up ? d.y + ahead : d.y + 0.5, yBot = up ? d.y - 0.5 : d.y - ahead;
    const lo = Math.min(x0, x1) - 0.1, hi = Math.max(x0, x1) + 0.1;
    if (lo < -CFG.HALF_W - 0.01 || hi > CFG.HALF_W + 0.01) return false;
    for (const j of W().jellies) {
      if (j.cross) { const p = S.jellyPos(j, _q); if (Math.abs(p.y - (yTop + yBot) / 2) < 3.5) return false; continue; }
      const c = j.cov; if (c.x1 > lo && c.x0 < hi && c.yBot < yTop && c.yTop > yBot) return false;
    }
    for (const b of W().rocks) if (Math.abs(b.y - (yTop + yBot) / 2) < b.r + 2.5 && b.x + b.r + CFG.DIVER_R > lo && b.x - b.r - CFG.DIVER_R < hi) return false;
    return true;
  }
  function planAttack(type) {
    const p = planRaw(type);
    if (p) { p.dur.telegraph *= teleK(); p.dur.recover *= recK(); }
    return p;
  }
  function planRaw(type) {
    const d = S.diver, m = S.mon, A = m.aggr, R = CFG.DIVER_R;
    const dur = { anticipate: 0.35, telegraph: 0.8, execute: 0.3, hold: 0, recover: 0.8 };
    if (type === 'lunge') {
      const tx = predictX(lerp(0.15, 0.38, A));
      const off = M.jaw + R + 0.45;
      // at least one side must be reachable without touching anything (judged again when the jaws part)
      if (!corridor(d.x, tx - off) && !corridor(d.x, tx + off)) return null;
      dur.telegraph = lerp(0.85, 0.65, A); dur.execute = 0.3; dur.recover = 0.9;
      return { type, targetX: tx, dur };
    }
    if (type === 'sweep') {
      // from the side the diver favours, reaching past it: cross to the far side
      const side = Math.abs(m.laneX) > 0.6 ? sign(m.laneX) : brng.sign();
      const reachX = clamp(d.x - side * brng.range(1.0, 1.8), -1.9, 1.9);
      const safeMid = reachX - side * (R + 1.3);
      const travel = Math.abs(safeMid - d.x);
      dur.telegraph = lerp(1.0, 0.78, A); dur.execute = 0.45; dur.hold = 0.2; dur.recover = 0.7;
      if (travel > 0.55 * CFG.STEER.maxV * (dur.anticipate + dur.telegraph)) return null;
      const room = side > 0 ? reachX - R + CFG.HALF_W : CFG.HALF_W - (reachX + R);
      if (room < 2.2 || !corridor(d.x, safeMid)) return null;
      return { type, side, reach: reachX, front: side * (CFG.HALF_W + 3), dur };
    }
    if (type === 'suction') {
      const cx = predictX(0.2);
      const off = M.suckHalf + R + 1.3;
      // the pull drags toward the mouth: nothing may lie between, and one way out must be clear
      if (!corridor(Math.min(d.x, cx), Math.max(d.x, cx))) return null;
      if (!corridor(d.x, cx - off) && !corridor(d.x, cx + off)) return null;
      dur.anticipate = 0.3; dur.telegraph = lerp(0.95, 0.75, A); dur.execute = 1.5; dur.recover = 0.6;
      return { type, cx, dur, minMargin: 99 };
    }
    if (type === 'steal') {
      if (S.dive.haul < CFG.STEAL.minHaul) return null;
      const gx = predictX(0.5), off = CFG.STEAL.r + R + 0.55;
      // the ring must close in open water, not at the mouth of the pocket
      const gyEst = d.y + d.vy * (dur.anticipate + lerp(0.95, 0.75, A) + 0.22);
      if (gyEst > S.cp.y - 2.5 || S.nearPocket(gyEst, 2.5)) return null;
      if (!corridor(d.x, gx - off) && !corridor(d.x, gx + off)) return null;
      dur.anticipate = 0.4; dur.telegraph = lerp(0.95, 0.75, A); dur.execute = 0.22; dur.recover = 0.8;
      return { type, gx, gy: d.y, side: gx > 0 ? 1 : -1, dur, tip: 0 };
    }
    return null;
  }
  function chooseAttack() {
    const m = S.mon, depth = S.depthM(), dv = S.dive;
    const w = { lunge: 3, sweep: depth > M.sweepM ? 2.2 : 0, suction: depth > M.suckM ? 1.8 : 0, steal: dv.haul >= CFG.STEAL.minHaul ? 1.2 + 2 * clamp(dv.haul / 300, 0, 1) : 0 };
    if (Math.abs(S.diver.x) > 2.4) w.sweep *= 1.5;
    if (m.jitter > 1.5) w.suction *= 1.4; // a weaving diver is easier to drag than to predict
    if (m.lastType && w[m.lastType]) w[m.lastType] *= m.lastType === m.prevType && S.runT - m.lastAtkT < 8 ? 0 : 0.25; // vary it; never three of a kind in quick succession
    const order = Object.keys(w).filter(k => w[k] > 0);
    for (let tries = 0; tries < 4 && order.length; tries++) {
      let tot = 0; for (const k of order) tot += w[k];
      let r = rnd() * tot, pick = order[0];
      for (const k of order) { r -= w[k]; if (r <= 0) { pick = k; break; } }
      const plan = planAttack(pick);
      if (plan) return plan;
      order.splice(order.indexOf(pick), 1);
    }
    return null;
  }
  function startAttack(plan) {
    const m = S.mon;
    m.attack = Object.assign({ phase: 'anticipate', t: 0, startGap: S.diver.y - m.y, threat: false }, plan);
    if (!plan.guard) { m.prevType = S.runT - m.lastAtkT < 8 ? m.lastType : null; m.lastType = plan.type; m.lastAtkT = S.runT; }
    S.run.attacks++;
    if (S.state === GS.ESCAPING) S.dive.escAttacks = (S.dive.escAttacks || 0) + 1;
    setMode(MS.ATTACKING);
    emit('attack', { kind: plan.type, phase: 'anticipate', guard: !!plan.guard });
  }
  function abortAttack(rest) {
    const m = S.mon;
    if (!m.attack) return;
    emit('attack', { kind: m.attack.type, phase: 'abort' });
    m.attack = null; S.flow.x = 0;
    setMode(rest || MS.RECOVERING, 1.2);
  }
  function endAttack(dodged) {
    const m = S.mon, a = m.attack;
    m.attack = null;
    if (S.state === GS.ESCAPING) { setMode(MS.PURSUING, brng.range(1.3, 2.1)); return a; }
    if (dodged && m.chain > 1) { m.chain--; m.retry = 0; setMode(MS.APPROACHING, 0.7); return a; }
    setMode(MS.RECOVERING, brng.range(2.2, 3.4) * lerp(1, 0.75, m.aggr) * recK());
    if (dodged) S.openWindow();
    return a;
  }
  function dodge(kind, margin, threat) { S.onDodge(kind, margin, threat); }
  function stepAttack(dt) {
    const m = S.mon, a = m.attack, d = S.diver, A = m.aggr, R = CFG.DIVER_R;
    a.t += dt;
    const k = a.t / Math.max(1e-3, a.dur[a.phase]);
    const next = ph => { a.phase = ph; a.t = 0; emit('attack', { kind: a.type, phase: ph }); };
    if (a.type === 'lunge') {
      // it aims while it winds up; once the jaws part, the target never moves (readable, dodgeable, foolable)
      if (a.phase === 'anticipate') {
        a.targetX = lerp(a.targetX, predictX(lerp(0.15, 0.38, A)), 1 - Math.exp(-8 * dt)); m.gapT = a.guard ? Math.min(m.gapT, 7) : 9.5; m.txT = a.targetX;
        if (k >= 1) {
          const off = M.jaw + R + 0.45;
          if (!corridor(d.x, a.targetX - off) && !corridor(d.x, a.targetX + off)) { abortAttack(); return; }
          next('telegraph');
        }
      }
      else if (a.phase === 'telegraph') {
        m.gapT = a.guard ? 6 : 8; m.txT = a.targetX; m.fastX = true;
        if (Math.abs(d.x - a.targetX) < M.jaw + R) a.threat = true;
        if (k >= 1) { next('execute'); a.g0 = d.y - m.y; }
      } else if (a.phase === 'execute') {
        m.x = a.targetX; m.lockY = d.y - lerp(a.g0, -1.0, smooth(k));
        if (k >= 1) { next('recover'); const dx = Math.abs(d.x - a.targetX); m.dodgeBias = sign(d.x - a.targetX); dodge('lunge', dx - (M.jaw + R), a.threat); }
      } else {
        m.gapT = 16; m.retreat = 11;
        if (k >= 1) endAttack(true);
      }
    } else if (a.type === 'sweep') {
      const edge = a.side * (CFG.HALF_W + 3);
      m.gapT = 10; m.txT = a.side * 5.5;
      if (a.phase === 'anticipate') { a.front = edge; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { a.front = lerp(edge, a.side * (CFG.HALF_W + 1.0), smooth(k)); if (a.side * (d.x - a.reach) > -R) a.threat = true; if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') { a.front = lerp(a.side * (CFG.HALF_W + 1.0), a.reach, smooth(k)); if (k >= 1) next('hold'); }
      else if (a.phase === 'hold') { a.front = a.reach; if (k >= 1) { next('recover'); m.dodgeBias = -a.side; dodge('sweep', a.side * (a.front - d.x) - R, a.threat); } }
      else { a.front = lerp(a.reach, edge, smooth(k)); m.gapT = 15; if (k >= 1) endAttack(true); }
    } else if (a.type === 'suction') {
      m.txT = a.cx; m.fastX = true;
      if (a.phase === 'anticipate') { m.gapT = 7; if (k >= 1) next('telegraph'); }
      else if (a.phase === 'telegraph') { m.gapT = lerp(7, 5, k); S.flow.pull = 0.4 * k; if (Math.abs(d.x - a.cx) < M.suckHalf + R + 0.4) a.threat = true; if (k >= 1) next('execute'); }
      else if (a.phase === 'execute') {
        m.gapT = 5; m.x = a.cx;
        const dx = a.cx - d.x, ad = Math.abs(dx);
        // the current drags the diver's line toward the mouth: weaker with distance, always beatable
        S.flow.x = sign(dx) * 2.9 / (1 + ad / 2.4) * smooth(Math.min(1, k * 3));
        S.flow.pull = 1;
        if (ad < M.suckHalf + R + 1.2) a.threat = true;
        a.minMargin = Math.min(a.minMargin, ad - (M.suckHalf + R));
        if (k >= 1) { next('recover'); S.flow.x = 0; m.dodgeBias = sign(d.x - a.cx); dodge('suction', a.minMargin, a.threat); }
      } else { S.flow.pull = Math.max(0, 1 - k); m.gapT = 15; m.retreat = 6; if (k >= 1) endAttack(true); }
    } else if (a.type === 'steal') {
      // a tendril reaches for where you will be and closes: dodge aside, or turn back
      const ST = CFG.STEAL;
      m.gapT = 6.5; m.txT = clamp(a.gx + a.side * 3, -6.5, 6.5);
      if (a.phase === 'anticipate') {
        a.gx = lerp(a.gx, predictX(0.5), 1 - Math.exp(-6 * dt));
        a.gy = d.y + d.vy * (a.dur.anticipate - a.t + a.dur.telegraph + a.dur.execute);
        a.tip = smooth(k) * 0.35;
        if (k >= 1) {
          const off = ST.r + R + 0.55;
          if (!corridor(d.x, a.gx - off) && !corridor(d.x, a.gx + off)) { abortAttack(); return; }
          a.gy = d.y + d.vy * (a.dur.telegraph + a.dur.execute); // fixed from here: the ring does not move
          next('telegraph');
        }
      } else if (a.phase === 'telegraph') {
        a.tip = lerp(0.35, 0.7, smooth(k));
        if (Math.hypot(d.x - a.gx, d.y - a.gy) < ST.r + R + 0.3 || Math.abs(d.x - a.gx) < ST.r + R) a.threat = true;
        if (k >= 1) next('execute');
      } else if (a.phase === 'execute') {
        a.tip = lerp(0.7, 1, smooth(k));
        if (k >= 1) {
          const dist = Math.hypot(d.x - a.gx, d.y - a.gy);
          next('recover');
          if (dist < ST.r + R && S.dive.haul > 0) {
            const took = S.onSteal(a);
            m.loot += took; a.stole = took;
          } else { m.dodgeBias = sign(d.x - a.gx); dodge('steal', dist - ST.r - R, a.threat); }
        }
      } else {
        a.tip = lerp(1, 0, smooth(k));
        if (a.stole) { m.gapT = 24; m.retreat = 12; m.hideT = Math.max(m.hideT, 2.5); } else m.gapT = 14;
        if (k >= 1) endAttack(!a.stole);
      }
    }
  }

  function stepMonster(dt) {
    const m = S.mon, d = S.diver, st = S.state, dv = S.dive;
    m.t += dt;
    m.aggr = aggression();
    if (!m.hunting && m.aggr > 0.55) { m.hunting = true; emit('hunting', { on: true }); }
    else if (m.hunting && m.aggr < 0.46) { m.hunting = false; emit('hunting', { on: false }); }
    // what it learns: how often the diver changes direction, where it likes to be
    const sv = Math.abs(d.vx) > 1.2 ? sign(d.vx) : 0;
    if (sv && sv !== m.lastVxSign) { if (m.lastVxSign) m.jitter += 1; m.lastVxSign = sv; }
    m.jitter = Math.max(0, m.jitter - m.jitter * 0.35 * dt);
    m.laneX = damp(m.laneX, d.x, 0.25, dt);
    m.dodgeBias *= Math.exp(-0.06 * dt);
    m.opening = Math.max(0, m.opening - dt);
    m.hideT = Math.max(0, m.hideT - dt);

    m.gapT = 18; m.txT = m.x; m.fastX = false; m.lockY = null; m.retreat = 0; m.minGap = M.minGap;
    S.flow.x = 0; if (!m.attack) S.flow.pull = Math.max(0, S.flow.pull - dt * 2);

    if (!S.active()) {
      // in the pocket it cannot reach you: it waits below, in the dark
      if (m.attack) abortAttack(MS.RESTING);
      if (m.state !== MS.RESTING) setMode(MS.RESTING);
      m.gapT = M.restGap; m.txT = clamp(-d.x * 0.4, -4, 4); m.eye = damp(m.eye, 0.12, 1.5, dt);
    } else {
      // no strike may begin, or be telegraphed, this close to the air
      const homeY = S.cp.y - d.y;
      const nearHome = (st === GS.ESCAPING && homeY < 3.2) || S.nearPocket(d.y, CFG.POCKET.noAttack);
      if (nearHome && m.attack && (m.attack.phase === 'anticipate' || m.attack.phase === 'telegraph')) abortAttack(MS.PURSUING);
      const canStart = !nearHome && (st === GS.DIVING ? (dv.t > 2.2 && (dv.haul >= 25 || dv.rare > 0 || S.depthM() > 140)) : (homeY > 7 && m.pursuit > 0));
      // a prize at the edge of its territory: it waits beside it
      if (st === GS.DIVING && !m.attack && !m.guard && (m.state === MS.STALKING || m.state === MS.HUNTING || m.state === MS.DORMANT)) {
        const bait = W().treasures.find(t => t.bait && !t.taken && !t.guarded && t.y < d.y - 6.5 && t.y > d.y - 22);
        if (bait) { bait.guarded = true; m.guard = bait; S.run.guards++; setMode(MS.GUARDING); emit('guard', { id: bait.id }); }
      }
      switch (m.state) {
        case MS.RESTING:
        case MS.DORMANT:
          m.gapT = 26; m.txT = 0; m.eye = damp(m.eye, 0.05, 2, dt);
          if (st === GS.ESCAPING) setMode(MS.PURSUING, 1);
          else if (dv.t > M.firstEyeS || dv.haul > 40 || dv.rare > 0) setMode(MS.STALKING, brng.range(3, 5));
          break;
        case MS.STALKING:
        case MS.HUNTING: {
          if (st === GS.ESCAPING) { setMode(MS.PURSUING, brng.range(0.8, 1.3)); break; }
          const hunting = m.hunting;
          if (hunting !== (m.state === MS.HUNTING)) setMode(hunting ? MS.HUNTING : MS.STALKING, Math.max(1.5, m.dur - m.t));
          m.wanderT -= dt;
          if (m.wanderT <= 0) {
            m.wanderT = brng.range(2.5, 5);
            m.wanderX = clamp(m.laneX + brng.sign() * brng.range(1.5, 5), -6.5, 6.5);
            if (brng.chance(hunting ? 0.08 : 0.22)) m.hideT = brng.range(1.6, 3); // slips away into the dark
          }
          m.gapT = m.hideT > 0 ? 28 : hunting ? lerp(13.5, 11.5, m.aggr) : lerp(18, 15, m.aggr) + Math.sin(S.t * 0.3) * 1.5;
          m.txT = m.wanderX;
          m.eye = damp(m.eye, m.hideT > 0 ? 0.15 : 0.35 + 0.45 * clamp(dv.haul / 200, 0, 1) + (hunting ? 0.15 : 0), 2, dt);
          if (canStart && m.opening > 0 && m.hideT <= 0) { m.encounters++; m.chain = 1; setMode(MS.APPROACHING, 0.35); break; }
          if (m.t > m.dur && canStart && m.hideT <= 0) {
            m.encounters++;
            m.chain = frenzy() ? brng.int(2, 3) : hunting ? (m.aggr > 0.8 || S.depthM() >= CFG.ZONES[4].m ? brng.int(2, 3) : brng.int(1, 2)) : 1;
            setMode(MS.APPROACHING, brng.range(1.6, 2.6) * lerp(1, 0.7, m.aggr) * (frenzy() ? 0.7 : 1));
          }
          break;
        }
        case MS.GUARDING: {
          const g = m.guard;
          if (!g || g.taken || st !== GS.DIVING || g.y > d.y + 0.5) { m.guard = null; setMode(MS.RECOVERING, 1.5); break; }
          // its mouth just under the prize, toward the wall; the eye on you
          const side = sign(g.x);
          m.txT = clamp(g.x + side * 1.0, -6.5, 6.5);
          m.gapT = d.y - (g.y - 3.2); m.minGap = M.guardGap;
          m.eye = damp(m.eye, 0.9, 3, dt);
          if (d.y - g.y < 6.5) {
            const plan = planAttack('lunge');
            m.guard = null;
            if (plan) { plan.guard = true; m.encounters++; m.chain = 1; startAttack(plan); }
            else { m.retreat = 8; setMode(MS.RECOVERING, 1.8); }
          }
          break;
        }
        case MS.APPROACHING: {
          m.gapT = lerp(10.5, 9, m.aggr);
          m.txT = predictX(0.6);
          m.eye = damp(m.eye, 0.9, 3, dt);
          // it drags the water with it
          S.flow.x = clamp((m.x - d.x) * 0.12, -0.6, 0.6);
          if (m.t > m.dur && Math.abs(d.y - m.y) < 12) {
            if (!canStart && st === GS.ESCAPING) { setMode(MS.PURSUING, 1); break; }
            const plan = chooseAttack();
            if (plan) { if (st === GS.ESCAPING) m.pursuit--; startAttack(plan); }
            else if ((m.retry += dt) > 2) { m.retry = 0; setMode(MS.RECOVERING, 1.5); }
            else m.dur = m.t + 0.4;
          }
          break;
        }
        case MS.ATTACKING:
          m.eye = damp(m.eye, 1, 6, dt);
          if (m.attack) stepAttack(dt); else setMode(MS.RECOVERING, 2);
          break;
        case MS.RECOVERING:
          m.gapT = 18; m.txT = clamp(-m.laneX * 0.5, -5, 5); m.eye = damp(m.eye, 0.35, 1.5, dt);
          if (m.t > m.dur) {
            if (st === GS.ESCAPING) setMode(MS.PURSUING, brng.range(0.6, 1.2));
            else { const base = m.hunting ? [3, 5] : [5, 9]; setMode(m.hunting ? MS.HUNTING : MS.STALKING, brng.range(base[0], base[1]) * lerp(1, 0.55, m.aggr) * (frenzy() ? 0.6 : 1)); }
          }
          break;
        case MS.PURSUING:
          if (st === GS.DIVING) { setMode(MS.STALKING, 3); break; }
          // it follows you up: closer while it still means to strike, then it gives up and sinks back
          m.gapT = m.pursuit > 0 ? lerp(11, 9.5, m.aggr) : 21;
          m.txT = predictX(0.5);
          m.eye = damp(m.eye, m.pursuit > 0 ? 0.85 : 0.3, 2.5, dt);
          if (m.pursuit > 0) S.flow.x = clamp((m.x - d.x) * 0.08, -0.4, 0.4);
          if (m.t > m.dur && canStart && Math.abs(d.y - m.y) < 13) {
            const plan = chooseAttack();
            if (plan) { m.pursuit--; startAttack(plan); }
            else m.dur = m.t + 0.4;
          }
          break;
      }
    }

    // movement: hold a gap below the diver, glide toward its chosen x
    if (m.lockY != null) m.y = m.lockY;
    else {
      const gap = d.y - m.y;
      const rel = clamp((gap - m.gapT) * 1.1, -6 - m.retreat, m.state === MS.APPROACHING || m.state === MS.ATTACKING || m.state === MS.PURSUING || m.state === MS.GUARDING ? 7 : 3.5);
      m.y += (d.vy + rel) * dt;
      // never drift into the diver outside an attack: eased back to its distance, never closer than its jaws allow
      if (!m.attack && d.y - m.y < m.minGap) m.y = Math.min(m.y, d.y - Math.min(m.minGap, (d.y - m.y) + 16 * dt));
      if (!m.attack && S.active() && d.y - m.y < M.guardGap) m.y = d.y - M.guardGap;
    }
    const vmax = m.fastX ? 12 : m.state === MS.APPROACHING || m.state === MS.PURSUING ? 5 : m.state === MS.GUARDING ? 4 : 2.4;
    m.vx = approach(m.vx, clamp((m.txT - m.x) * 1.6, -vmax, vmax), (m.fastX ? 30 : 6) * dt);
    if (!(m.attack && m.attack.type === 'lunge' && m.attack.phase === 'execute')) m.x = clamp(m.x + m.vx * dt, -7, 7);

    // it disturbs the world: jellies shy away from it
    for (const j of W().jellies) {
      const p = S.jellyPos(j, _q), dx = p.x - m.x, dy = p.y - (m.y - 3);
      const near = m.state !== MS.DORMANT && m.state !== MS.RESTING && Math.abs(dy) < 8 && Math.abs(dx) < 6;
      j.push = damp(j.push, near ? clamp(sign(dx) * (6 - Math.abs(dx)) * 0.12, -JELLY.push, JELLY.push) : 0, 1.5, dt);
    }
  }

  return {
    step: stepMonster, setMode, abort: abortAttack,
    reset() {
      S.mon = {
        x: 0, y: S.diver.y - 30, vx: 0, state: MS.RESTING, t: 0, dur: 0, aggr: 0, hunting: false,
        eye: 0, attack: null, lastType: null, chain: 0, wanderX: 0, wanderT: 0, hideT: 0,
        jitter: 0, lastVxSign: 0, laneX: 0, dodgeBias: 0, encounters: 0, retry: 0, opening: 0,
        pursuit: 0, guard: null, loot: 0, minGap: M.minGap, lastAtkT: -99, prevType: null, gapT: 18, txT: 0, retreat: 0, lockY: null, fastX: false
      };
      S.flow = { x: 0, pull: 0 };
    },
    // a new dive: nothing carries over but what it has learned about the diver
    beginDive(first) {
      const m = S.mon;
      m.attack = null; m.pursuit = 0; m.guard = null; m.chain = 0; m.retry = 0; m.opening = 0; m.hideT = 0; m.hunting = false; m.loot = 0;
      for (const t of W().treasures) t.guarded = false;
      S.flow.x = 0; S.flow.pull = 0;
      setMode(first ? MS.DORMANT : MS.STALKING, brng.range(4, 7));
    },
    beginEscape(haul) {
      const m = S.mon, A = m.aggr;
      m.pursuit = haul >= 30 ? 1 + (A > 0.45 ? 1 : 0) + (A > 0.72 ? 1 : 0) : (S.depthM() > 250 && haul > 0 ? 1 : 0);
      if (!m.attack) setMode(MS.PURSUING, brng.range(0.8, 1.3));
      return m.pursuit;
    },
    rest() { const m = S.mon; if (m.attack) { emit('attack', { kind: m.attack.type, phase: 'abort' }); m.attack = null; S.flow.x = 0; } setMode(MS.RESTING); },
    hits(d) {
      const m = S.mon, R = CFG.DIVER_R;
      const dx = d.x - m.x, dy = d.y - m.y;
      if (Math.abs(dx) < M.jaw + R && dy > -M.jawLo && dy < M.jawHi) return 'jaws';
      const ex = dx / (M.dome[0] + R), ey = (dy + M.domeDy) / (M.dome[1] + R);
      if (ex * ex + ey * ey < 1) return 'body';
      const a = m.attack;
      if (a && a.type === 'suction' && a.phase === 'execute' && Math.abs(dx) < M.suckHalf + R && dy > 0 && dy < 7) return 'suction';
      if (a && a.type === 'sweep' && (a.phase === 'execute' || a.phase === 'hold') && a.side * (d.x - a.front) > -R) return 'sweep';
      return null;
    }
  };
}
