// Scoring and the ornament supply.
// The score is what is hanging on the tree: an ornament that falls takes its points with it,
// and the multiplier follows how many are up there now.
function multiplierFor(cfg, placed) {
  let m = 1;
  for (const [from, x] of cfg.multipliers) if (placed >= from) m = x;
  return m;
}
function nextStep(cfg, placed) { // progress towards the next multiplier: { done, need } or null at the top
  for (let i = 1; i < cfg.multipliers.length; i++) {
    const [from] = cfg.multipliers[i], prev = cfg.multipliers[i - 1][0];
    if (placed < from) return { done: placed - prev, need: from - prev };
  }
  return null;
}
// placed: ornaments on the tree before this one. before/after: balance ratios around the placement.
function scorePlacement(cfg, type, placed, band, before, after) {
  const mult = multiplierFor(cfg, placed), base = cfg.ornaments[type].value;
  const nerve = band === 2;
  const steady = !nerve && before - after >= cfg.bonus.balanceGain;
  const bonus = nerve ? cfg.bonus.nerve : steady ? cfg.bonus.balance : 0;
  return { mult, points: Math.round(base * mult), bonus: Math.round(base * mult * bonus), nerve, steady };
}

// Seeded, never impossible: the ornament handed over always has at least one spot that really holds,
// and for the first ten a spot the preview calls safe or risky. When not even a feather would hold, the tree is finished.
class Supply {
  constructor(cfg, seed) { this.cfg = cfg; this.rand = seeded(seed); this.recent = []; }
  odds(placed) { let o = this.cfg.mix[0][1]; for (const [from, m] of this.cfg.mix) if (placed >= from) o = m; return { ...o }; }
  playable(structure, type, placed) {
    return structure.places(type).some(p => p.f.holds && (placed >= 10 || p.f.band < 2));
  }
  next(structure, placed) {
    const odds = this.odds(placed), r = this.recent, n = r.length;
    if (n > 1 && r[n - 1] === r[n - 2]) odds[r[n - 1]] = 0;
    let pick = n < this.cfg.opening.length ? this.cfg.opening[n] : null;
    while (!pick || !this.playable(structure, pick, placed)) {
      if (pick) odds[pick] = 0;
      const types = Object.keys(odds).filter(t => odds[t] > 0);
      if (!types.length) { pick = ['feather', 'glass', 'long', 'heavy'].find(t => structure.places(t).some(p => p.f.holds)) || null; break; }
      let x = this.rand() * types.reduce((s, t) => s + odds[t], 0);
      pick = types.find(t => (x -= odds[t]) < 0) || types[types.length - 1];
    }
    if (pick) this.recent.push(pick);
    return pick;
  }
}
