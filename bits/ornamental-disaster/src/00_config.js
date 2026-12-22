// Every number that changes how the game plays lives here.
// World units: 1 unit is about 1 CSS px on a 400 px wide phone. x = 0 is the trunk, y = 0 the floor, up is negative.
const CONFIG = {
  ornaments: {
    // halfW / height: collision and spacing shape. air: drag when falling. hold: momentum needed to knock it off its hook.
    heavy:   { name: 'Heavy bauble', weight: 8, value: 100, halfW: 18, height: 40, air: 0.006, bounce: 0.18, hold: 26 },
    glass:   { name: 'Glass bauble', weight: 3, value: 40,  halfW: 13, height: 30, air: 0.010, bounce: 0.45, hold: 18, fragile: 13 },
    long:    { name: 'Long drop',    weight: 5, value: 65,  halfW: 9,  height: 56, air: 0.008, bounce: 0.25, hold: 21 },
    feather: { name: 'Feather',      weight: 1, value: 15,  halfW: 7,  height: 38, air: 0.075, bounce: 0.02, hold: 14 }
  },

  // capacity is in torque units: weight x horizontal reach / 10.
  // Strength is set per branch, not by height: L2 is a weak low limb, R4 a stout high one. Thickness is drawn from capacity.
  slot: { first: 28, step: 24, tip: 11 },
  branches: [
    { id: 'L1', side: -1, height: 132, slots: 6, capacity: 120 },
    { id: 'R1', side: 1,  height: 116, slots: 6, capacity: 88 },
    { id: 'L2', side: -1, height: 200, slots: 5, capacity: 56 },
    { id: 'R2', side: 1,  height: 184, slots: 5, capacity: 96 },
    { id: 'L3', side: -1, height: 266, slots: 4, capacity: 70 },
    { id: 'R3', side: 1,  height: 250, slots: 4, capacity: 46 },
    { id: 'L4', side: -1, height: 328, slots: 3, capacity: 29 },
    { id: 'R4', side: 1,  height: 312, slots: 3, capacity: 43 },
    { id: 'L5', side: -1, height: 380, slots: 2, capacity: 20 }
  ],
  topperHeight: 432,

  bands: { mild: 0.5, significant: 0.75, critical: 0.9, fail: 1 },
  sagAtFail: 0.27,            // tip droop at 100% stress, as a share of branch length

  // The trunk stands in a sprung stand. The lean settles where the spring balances the load:
  //   lean = M / (spring - W * comHeight)      comX = M / W + comHeight * lean
  // so more total weight makes every imbalance count for more. It topples when comX leaves the feet.
  stand: { treeWeight: 70, comHeight: 190, spring: 38500, halfWidth: 34 },
  balanceBands: { risky: 0.6, critical: 0.85 },

  shake: { perWeight: 0.007, falloff: 90, decay: 0.35, hit: 0.085, crackOwn: 0.6, crackShaken: 0.22 },

  // [placements needed, multiplier]
  multipliers: [[0, 1], [3, 1.5], [6, 2], [9, 3], [12, 4]],
  bonus: { nerve: 1, balance: 0.25, balanceGain: 0.2, fullTree: 1000 },
  settle: { safe: 0.32, risky: 0.6, critical: 1.15 },

  // Odds by number placed: [from, { type: odds }]
  mix: [
    [0,  { feather: 2,   glass: 4,   long: 1.5, heavy: 0 }],
    [3,  { feather: 2,   glass: 3,   long: 2.5, heavy: 2.2 }],
    [8,  { feather: 1.3, glass: 2.4, long: 3,   heavy: 3.4 }],
    [14, { feather: 1,   glass: 1.5, long: 3,   heavy: 4.5 }]
  ],
  opening: ['glass', 'long', 'feather', 'heavy']
};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
