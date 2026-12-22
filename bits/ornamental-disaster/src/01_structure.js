// The structural model: loads, torque, stress, balance. Pure arithmetic, no drawing, no Matter, no randomness.
// Everything the player can win or lose by is decided here.
class Structure {
  constructor(cfg) {
    this.cfg = cfg;
    this.branches = cfg.branches.map(b => {
      const reach = [];
      for (let i = 0; i < b.slots; i++) reach.push(cfg.slot.first + cfg.slot.step * i);
      return { ...b, reach, length: reach[reach.length - 1] + cfg.slot.tip, hung: new Array(b.slots).fill(null), broken: false, shake: 0 };
    });
  }

  // Torque = weight x horizontal distance from the trunk.
  torque(b) {
    let t = 0;
    for (let i = 0; i < b.hung.length; i++) if (b.hung[i]) t += b.hung[i].weight * b.reach[i] / 10;
    return t;
  }
  stress(b) { return this.torque(b) / b.capacity; }
  liveStress(b) { return this.stress(b) + b.shake; }

  loads() {
    let M = 0, W = this.cfg.stand.treeWeight;
    for (const b of this.branches) for (let i = 0; i < b.hung.length; i++) {
      const o = b.hung[i];
      if (o) { M += o.weight * b.reach[i] * b.side; W += o.weight; }
    }
    return { M, W };
  }
  balanceOf(M, W) {
    const s = this.cfg.stand, give = Math.max(1, s.spring - W * s.comHeight);
    const lean = M / give, comX = M / W + s.comHeight * lean;
    return { lean, comX, ratio: Math.abs(comX) / s.halfWidth, side: Math.sign(M) };
  }
  balance() { const { M, W } = this.loads(); return this.balanceOf(M, W); }

  // Droop of the branch at a given reach, for a given stress (cantilever curve).
  droop(b, reach, stress) {
    const u = reach / b.length;
    return this.cfg.sagAtFail * b.length * Math.pow(Math.max(0, stress), 1.15) * u * u * (3 - u) / 2;
  }
  point(b, reach, stress) {
    const u = reach / b.length;
    return { x: b.side * reach, y: -b.height + 13 * u - 17 * u * u + this.droop(b, reach, stress) };
  }

  // Can this shape physically go here? Uses real footprints, so a feather fits where a bauble cannot.
  fits(b, slot, type) {
    if (b.broken || b.hung[slot]) return false;
    const o = this.cfg.ornaments[type], here = this.point(b, b.reach[slot], this.stress(b));
    for (const other of this.branches) for (let i = 0; i < other.hung.length; i++) {
      const p = other.hung[i];
      if (!p || other.side !== b.side) continue;
      const q = this.cfg.ornaments[p.type], at = this.point(other, other.reach[i], this.stress(other));
      const dx = Math.abs(at.x - here.x);
      if (other === b) { if (dx < (o.halfW + q.halfW) * 0.9) return false; continue; }
      const top = Math.max(at.y, here.y), bottom = Math.min(at.y + q.height, here.y + o.height);
      if (dx < (o.halfW + q.halfW) * 0.75 && bottom - top > 8) return false;
    }
    return true;
  }

  // What would happen if this were hung here. holds = the honest answer; band = all the player is shown.
  forecast(b, slot, type) {
    const o = this.cfg.ornaments[type], { M, W } = this.loads();
    const stress = this.stress(b) + o.weight * b.reach[slot] / 10 / b.capacity;
    const bal = this.balanceOf(M + o.weight * b.reach[slot] * b.side, W + o.weight);
    const B = this.cfg.bands, T = this.cfg.balanceBands;
    const branchBand = stress >= B.critical ? 2 : stress >= B.significant ? 1 : 0;
    const balanceBand = bal.ratio >= T.critical ? 2 : bal.ratio >= T.risky ? 1 : 0;
    return { stress, balance: bal, branchBand, balanceBand, band: Math.max(branchBand, balanceBand), holds: stress <= B.fail && bal.ratio < 1 };
  }

  shakeFrom(b, weight) {
    const s = this.cfg.shake;
    for (const o of this.branches) if (o !== b && !o.broken) o.shake += s.perWeight * weight * Math.exp(-Math.abs(o.height - b.height) / s.falloff);
  }
  hang(b, slot, item) { b.hung[slot] = item; item.branch = b; item.slot = slot; }
  unhang(item) { const b = item.branch; if (b && b.hung[item.slot] === item) b.hung[item.slot] = null; item.branch = null; }

  settle(dt) { const k = Math.exp(-dt / this.cfg.shake.decay); for (const b of this.branches) b.shake *= k; }

  places(type) {
    const out = [];
    for (const b of this.branches) for (let i = 0; i < b.slots; i++) if (this.fits(b, i, type)) out.push({ b, slot: i, f: this.forecast(b, i, type) });
    return out;
  }
}
