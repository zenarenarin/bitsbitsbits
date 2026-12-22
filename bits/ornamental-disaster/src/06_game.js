// One run, as a state machine: ready -> (drag) -> settling -> ready ... -> toppling | banked | lost.
// It owns the rules and tells the outside world what happened through `on`.
class Run {
  constructor(cfg, seed, on, tune) {
    this.cfg = cfg; this.on = on; this.tune = tune || {};
    this.structure = new Structure(cfg);
    this.supply = new Supply(cfg, seed);
    this.bodies = new Bodies(cfg, this.structure, {
      clink: (a, b, v) => { if (v > 0.9) on.clink(a.type === 'glass' || b.type === 'glass' ? 'glass' : 'other', v); },
      shatter: (it, p) => { on.shatter(); this.note(p.x, p.y, 'SMASH', INK.iceDeep, 16); },
      loose: it => this.loosen(it),
      knock: it => on.knock(it), land: (it, v) => on.land(it, v), thud: v => on.thud(v),
      brush: (i, add) => on.brush(i, add), crash: () => { on.crash(); this.wait = 1.0; }
    });
    this.state = 'ready'; this.time = 0; this.score = 0; this.placed = 0; this.hungTotal = 0; this.drag = null; this.pending = null;
    this.notes = []; this.pointer = 0; this.pointerV = 0; this.glow = 0; this.arrive = 0; this.homeSwing = 0; this.home = { x: 0, y: 0, t: 0 };
    this.demo = 0; this.wantBank = false; this.wait = 0; this.cause = null; this.snaps = 0; this.lastCreak = 0; this.levels = this.structure.branches.map(() => 0);
    this.current = null; this.deal();
  }
  destroy() { this.bodies.destroy(); }

  get multiplier() { return multiplierFor(this.cfg, this.placed); }
  get live() { return this.state === 'ready' || this.state === 'settling'; }
  note(x, y, text, color, size, life) { this.notes.push({ x, y, text, color, size, age: 0, life: life || 1.5 }); }

  deal() {
    this.current = this.supply.next(this.structure, this.hungTotal); this.arrive = 0;
    if (!this.current) { // not even a feather would hold: the run ends itself, with a prize if the tree is whole
      if (!this.snaps) { this.score += this.cfg.bonus.fullTree; this.note(0, -300, 'FULL TREE +' + this.cfg.bonus.fullTree, INK.gold, 30, 3); }
      if (this.score > 0) this.finish('full'); else { this.cause = { bare: true }; this.state = 'lost'; this.on.lost(0, this.cause); }
      return;
    }
    this.on.dealt(this.current);
  }

  // ---- player intents
  pickUp(x, y) {
    if (this.state !== 'ready' || !this.current || this.drag) return false;
    const t = this.current;
    this.drag = { type: t, x, y, vx: 0, swing: 0, spot: null, open: this.structure.branches.map(b => b.reach.map((_, i) => this.structure.fits(b, i, t))) };
    this.demo = 0; this.on.picked(t); return true;
  }
  // hook: where the ornament's hook is, in world units
  dragTo(x, y, hook, dx) {
    const d = this.drag; if (!d) return;
    d.x = x; d.y = y; d.vx = lerp(d.vx, dx, 0.35);
    let best = null, near = 36;
    this.structure.branches.forEach((b, i) => { for (let q = 0; q < b.slots; q++) { if (!d.open[i][q]) continue; const p = this.bodies.branchPoint(i, b.reach[q]); let dist = Math.hypot(p.x - hook.x, (p.y - hook.y) * 0.9); if (d.spot && d.spot.i === i && d.spot.slot === q) dist -= 6; if (dist < near) { near = dist; best = { i, slot: q }; } } });
    if (best && !(d.spot && d.spot.i === best.i && d.spot.slot === best.slot)) { best.f = this.structure.forecast(this.structure.branches[best.i], best.slot, d.type); this.on.aimed(best.f); d.spot = best; }
    else if (!best) d.spot = null;
  }
  release() {
    const d = this.drag; if (!d) return; this.drag = null;
    if (!d.spot || this.state !== 'ready') { this.on.returned(); this.home.from = { x: d.x, y: d.y }; return; }
    const { i, slot, f } = d.spot, b = this.structure.branches[i], before = this.structure.balance().ratio;
    const item = this.bodies.add(d.type, b, slot, this.bodies.branchPoint(i, b.reach[slot]), d.vx * 0.12, 1);
    this.structure.shakeFrom(b, item.weight);
    this.current = null; this.state = 'settling';
    this.pending = { item, f, before, i, t: 0, need: [this.cfg.settle.safe, this.cfg.settle.risky, this.cfg.settle.critical][f.band] };
    this.on.hung(item, f, this.placed);
  }
  loosen(it) { if (this.state === 'toppling' || !it.points) return; this.score -= it.points; this.placed--; this.shed = (this.shed || 0) + it.points; it.points = 0; this.on.shed(this.score); }
  cancel() { if (this.drag) { this.home.from = { x: this.drag.x, y: this.drag.y }; this.drag = null; this.on.returned(); } }
  bank() { if (this.score <= 0 || !this.live) return; if (this.state === 'settling') { this.wantBank = true; return; } this.cancel(); this.finish('bank'); }
  finish(how) { this.drag = null; this.state = 'banked'; this.how = how; this.on.banked(this.score, how); }

  // ---- consequences
  step(ms) {
    const dt = ms / 1000; this.time += dt; this.arrive = Math.min(1, this.arrive + dt * 4.5); if (this.demo > 0) this.demo += dt;
    if (this.drag) this.drag.swing = lerp(this.drag.swing, clamp(-this.drag.vx * 0.03, -0.5, 0.5), 0.15), this.drag.vx *= 0.9;
    this.bodies.step(ms);
    const bal = this.structure.balance(), px = this.bodies.falling ? 99 * this.bodies.fallSide : bal.comX;
    this.pointerV += ((px - this.pointer) * 60 - this.pointerV * 7) * dt; this.pointer += this.pointerV * dt;
    for (const n of this.notes) n.age += dt; this.notes = this.notes.filter(n => n.age < n.life);
    if (this.state === 'banked') { this.glow = Math.min(1, this.glow + dt * 0.9); this.structure.settle(dt); return; }
    if (this.state === 'toppling') { if (this.bodies.down) { this.wait -= dt; if (this.wait <= 0) { this.state = 'lost'; this.on.lost(this.score, this.cause); } } return; }
    if (this.state === 'lost') return;
    this.watchBranches(dt);
    this.structure.settle(dt);
    if (this.structure.balance().ratio >= 1) return this.topple();
    if (this.structure.branches.every(b => b.broken)) { this.cause = this.cause || {}; this.cause.bare = true; this.state = 'toppling'; this.bodies.down = true; this.wait = 1.4; return; }
    if (this.state === 'settling') this.watchSettling(dt);
  }

  watchBranches(dt) {
    const S = this.structure, B = this.cfg.bands;
    S.branches.forEach((b, i) => {
      if (b.broken) return;
      const stress = S.stress(b), live = S.liveStress(b);
      const level = stress >= B.critical ? 3 : stress >= B.significant ? 2 : stress >= B.mild ? 1 : 0;
      if (level > this.levels[i]) this.on.strained(stress, level); this.levels[i] = level;
      if (!b.cracking && live > B.fail) {
        const own = stress > B.fail;
        b.cracking = { t: 0, of: own ? this.cfg.shake.crackOwn : this.cfg.shake.crackShaken, own, stress, live, struck: b.shake > 0.12 };
        this.on.cracking(b);
      }
      if (b.cracking && (b.cracking.t += dt) >= b.cracking.of) this.snap(i);
    });
  }
  snap(i) {
    const b = this.structure.branches[i], c = b.cracking, before = this.structure.balance().ratio, p = this.bodies.branchPoint(i, b.length * 0.45);
    b.cracking = null; this.snaps++;
    this.shed = 0; const lost = this.bodies.snap(i), cost = this.shed;
    const why = { kind: c.own ? 'overload' : c.struck ? 'struck' : 'shaken', percent: Math.round((c.own ? c.stress : c.live) * 100), side: b.side, fell: lost.length, before };
    this.cause = Object.assign(this.cause || { first: why }, { last: why });
    this.note(p.x, p.y - 8, why.percent + '% LOAD', RISK[2], 24, 1.9);
    if (why.kind !== 'overload') this.note(p.x, p.y + 12, why.kind === 'struck' ? 'HIT' : 'SHAKEN LOOSE', RISK[2], 15, 1.9);
    if (cost) this.note(p.x, p.y + (why.kind === 'overload' ? 14 : 30), '\u2212' + cost, INK.burgundy, 20, 1.9);
    this.on.snapped(b, lost.length, why);
  }
  topple() {
    const bal = this.structure.balance(); this.drag = null; this.current = null; this.state = 'toppling';
    const snap = this.cause && this.cause.last; this.cause = Object.assign(this.cause || {}, { topple: true, side: bal.side, afterSnap: !!snap && snap.fell > 0 && this.pending && this.structure.branches.some(b => b.broken) });
    this.bodies.topple(bal.side); this.on.toppled(bal.side);
  }
  watchSettling(dt) {
    const p = this.pending; p.t += dt;
    if (p.t < p.need || this.structure.branches.some(b => b.cracking)) return;
    if (this.bodies.busy() && p.t < 3.2) return;
    this.pending = null; this.state = 'ready';
    if (p.item.state === 'hung') {
      const r = scorePlacement(this.cfg, p.item.type, this.placed, p.f.band, p.before, p.f.balance.ratio), was = this.multiplier, at = p.item.hook;
      this.placed++; this.hungTotal++; p.item.points = r.points + r.bonus; this.score += p.item.points;
      this.note(at.x, at.y - 14, '+' + r.points, INK.burgundy, 22);
      if (r.bonus) this.note(at.x, at.y - 34, (r.nerve ? 'NERVE' : 'BALANCED') + ' +' + r.bonus, r.nerve ? RISK[2] : INK.forest, 19, 1.7);
      this.on.scored(r, this.multiplier > was ? this.multiplier : 0);
    }
    this.cause = null;
    if (this.wantBank && this.score > 0) { this.wantBank = false; this.finish('bank'); return; }
    this.wantBank = false; this.deal();
  }
  tension() {
    let x = this.structure.balance().ratio;
    for (const b of this.structure.branches) if (!b.broken) x = Math.max(x, Math.min(1, this.structure.liveStress(b)) * 0.94);
    return this.live ? x : 0;
  }
}

function explain(c) { // one plain sentence about the physical cause
  if (!c) return '';
  const side = s => s < 0 ? 'left' : 'right';
  if (c.topple) return c.afterSnap ? `A branch snapped, and what was left pulled the tree over to the ${side(c.side)}.` : `Too much weight on the ${side(c.side)}. The balance slid off the stand.`;
  if (c.bare) return 'Not a branch left to hang anything on.';
  return '';
}
