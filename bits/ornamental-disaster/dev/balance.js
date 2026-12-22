// Bots of different temperament play many runs, to check difficulty, run length and what greed pays.
const { CONFIG, Structure, Supply, scorePlacement, multiplierFor, seeded } = require('./load');
const RUNS = +(process.argv[2] || 400);
const pickRandom = (list, r) => list[Math.floor(r() * list.length)];
const bots = {
  // hangs on anything not red; banks when only red is left
  careful: (ps, r) => pickRandom(ps.filter(p => p.f.band < 2), r) || 'bank',
  // same, but gambles on red spots blindly, never banks
  greedy: (ps, r) => pickRandom(ps.filter(p => p.f.band < 2), r) || pickRandom(ps, r) || 'bank',
  // no idea what they are doing
  random: (ps, r) => pickRandom(ps, r) || 'bank',
  // balances, prefers snug fits, banks before a red
  skilled: ps => { const s = ps.filter(p => p.f.band < 2).sort((a, b) => cost(a) - cost(b)); return s[0] || 'bank'; },
  // never counterbalances: everything goes on the left, safe branches only
  lopsided: ps => { const s = ps.filter(p => p.f.branchBand < 2 && p.b.side < 0).sort((a, b) => a.f.stress - b.f.stress); return s[0] || 'bank'; },
  // reads weight x reach well enough to take reds that hold
  expert: ps => { const s = ps.filter(p => p.f.holds).sort((a, b) => cost(a) - cost(b)); return s[0] || 'bank'; }
};
const cost = p => p.f.balance.ratio * 1.2 + p.f.stress * 0.8;
for (const [name, bot] of Object.entries(bots)) {
  const n = [], score = [], end = {}; let lost = 0;
  for (let i = 0; i < RUNS; i++) {
    const s = new Structure(CONFIG), sup = new Supply(CONFIG, 1000 + i), r = seeded(77 + i);
    let placed = 0, pts = 0, why = '';
    for (;;) {
      const t = sup.next(s, placed); if (!t) { why = 'full'; break; }
      const c = bot(s.places(t), r); if (c === 'bank') { why = 'bank'; break; }
      const before = s.balance().ratio;
      if (!c.f.holds) { why = c.f.stress > 1 ? 'snap' : 'topple'; lost++; break; }
      s.hang(c.b, c.slot, { type: t, weight: CONFIG.ornaments[t].weight });
      const q = scorePlacement(CONFIG, t, placed, c.f.band, before, c.f.balance.ratio);
      pts += q.points + q.bonus; placed++;
    }
    n.push(placed); score.push(pts); end[why] = (end[why] || 0) + 1;
  }
  n.sort((a, b) => a - b); score.sort((a, b) => a - b);
  const q = (a, p) => a[Math.floor(p * (a.length - 1))];
  console.log(name.padEnd(8), 'placed p10/50/90', q(n, .1), q(n, .5), q(n, .9), '| score', q(score, .1), q(score, .5), q(score, .9), '|', JSON.stringify(end));
}
