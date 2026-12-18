// =====================================================================
// Configuration and shared definitions. Every tuning number lives here.
// World units: x across (-HALF_W..HALF_W), y up (0 = surface), 1 u = 2 m.
// =====================================================================
const CFG = {
  HALF_W: 4.6, WALL: 5.4, DIVER_R: 0.16, PICK_R: 0.34, M_PER_U: 2,
  START_Y: -0.9,
  // diving: full speed within half a second; a little faster in the deep
  DIVE: { v0: 4.4, vMax: 5.2, rampM: 1500, acc: 10 },
  // escaping: faster than the dive, so a dive of t seconds costs about 0.7 t to undo
  RISE: { v: 6.2, acc: 12 },
  STEER: { maxV: 9.5, accel: 70, k: 10 },
  // oxygen: one tank lasts 40 s of diving and escaping together; vents give a fifth back
  O2: { max: 100, tankS: 40, graceS: 3, vent: 20, ventCool: 15, ventR: 0.8, refillS: 0.7, warnS: 3.5, critF: 0.25 },
  // persistent checkpoints: fixed air pockets down the shaft, further apart the deeper they lie.
  // gap(n) = min(max, first + step * n) units, +-jitter; long gaps always carry vents
  POCKET: { first: 26, step: 8, max: 88, jitter: 0.08, clearUp: 3.8, clearDown: 3.4, bankS: 0.9, falseStart: 3, noAttack: 3.4, ventGap: 44, ventEvery: 30 },
  // an expedition survives this many failed dives; the last one ends it
  LIVES: 3,
  GEN: { chunk: 6, look: 46, formLag: 12 },
  // formations: gaps between them in seconds of diving
  FORM: { gap: [1.15, 1.7], first: 2.4 },
  // depth bands; mult is the transparent depth bonus on treasure found there
  ZONES: [
    { name: 'SHALLOW', m: 0, mult: 1 }, { name: 'TWILIGHT', m: 150, mult: 1.25 }, { name: 'MIDNIGHT', m: 450, mult: 1.5 },
    { name: 'ABYSS', m: 900, mult: 2 }, { name: 'HADAL', m: 1500, mult: 2.5 }
  ],
  // collection streak: consecutive pieces within the window; multiplier tiers up to the cap
  STREAK: { window: 3.2, tiers: [[15, 3], [10, 2.5], [5, 2], [3, 1.5]] },
  // skill: fixed, explained bonuses (scaled by the depth multiplier where noted)
  SKILL: { precision: 10, precisionR: 0.55, dodge: 25, near: 15, nearMargin: 0.5, chain: 0.5, opening: 10, openingS: 2.5 },
  // escape bonus, as shares of the haul brought home
  ESCAPE: { clean: 0.1, cleanMinS: 1.5, pursuit: 0.15, held: 0.1, heldMax: 0.3 },
  // the rare trove: offered after 3-5 qualifying cycles (seeded), never on top of the diver
  RARE: { min: 3, max: 5 },
  // hidden caches glow only once the diver comes close
  CACHE: { reveal: 3.6 },
  // an ordinary jellyfish shocks: a short loss of control and a lot of air
  SHOCK: { stun: 0.5, o2: 22, invuln: 1.2, knock: 3.6, opening: 1.8 },
  LETHAL: { m: 600, p: 0.07 },
  STEAL: { frac: 0.3, minHaul: 50, r: 1.0 },
  // predator geometry in world units around its mouth (the group is drawn at 0.72 scale)
  M: {
    jaw: 2.35, jawLo: 3.3, jawHi: 0.4, dome: [5.4, 4.9], domeDy: 7.16, suckHalf: 1.15,
    firstEyeS: 2.5, sweepM: 150, suckM: 450, minGap: 7.5, guardGap: 3.4, restGap: 22,
    // deeper: shorter (still readable) telegraphs and shorter recoveries
    teleMin: 0.8, recMin: 0.7, deepM: 1500
  }
};
const TREASURE = {
  pearl: { score: [10, 20], interest: 3, r: 0.42 },
  relic: { score: [50, 100], interest: 10, r: 0.55 },
  abyssal: { score: [150, 300], interest: 26, r: 0.62 }
};
// game states. DOWN: a dive was lost but the expedition goes on; OVER: the expedition has ended
const GS = { READY: 'READY', POCKET: 'POCKET', DIVING: 'DIVING', ESCAPING: 'ESCAPING', BANKING: 'BANKING', DYING: 'DYING', DOWN: 'DOWN', OVER: 'GAME_OVER' };
const GS_NEXT = {
  READY: ['DIVING'], POCKET: ['DIVING'], DIVING: ['ESCAPING', 'DYING'],
  ESCAPING: ['BANKING', 'POCKET', 'DYING'], BANKING: ['POCKET'], DYING: ['DOWN', 'GAME_OVER'], DOWN: ['POCKET'], GAME_OVER: []
};
// the predator's behavioural states
const MS = {
  RESTING: 'RESTING', DORMANT: 'DORMANT', STALKING: 'STALKING', HUNTING: 'HUNTING', GUARDING: 'GUARDING',
  APPROACHING: 'APPROACHING', ATTACKING: 'ATTACKING', RECOVERING: 'RECOVERING', PURSUING: 'PURSUING'
};
const FORMS = ['SAFE', 'SPLIT', 'DANGER', 'CHAIN', 'DEEP', 'BAIT', 'CACHE', 'VENT', 'TROVE'];

const metresAt = y => Math.max(0, (CFG.START_Y - y) * CFG.M_PER_U);
const fallSpeed = m => lerp(CFG.DIVE.v0, CFG.DIVE.vMax, smooth(m / CFG.DIVE.rampM));
const zoneAt = m => { let z = 0; for (let i = 0; i < CFG.ZONES.length; i++) if (m >= CFG.ZONES[i].m) z = i; return z; };
const depthMult = m => CFG.ZONES[zoneAt(m)].mult;
const streakMult = n => { for (const [k, v] of CFG.STREAK.tiers) if (n >= k) return v; return 1; };

// ---------------------------------------------------------------------
// Jellyfish geometry: one place defines the hitbox, the drawing follows it.
// Bell: circle above the centre. Tentacles: a capsule hanging below.
// ---------------------------------------------------------------------
const JELLY = { bellDy: 0.17, bellR: 0.25, tentTop: 0.02, tentBot: -0.42, tentR: 0.11, push: 0.45 };
function jellyCover(j) {
  // the static region a jelly can ever occupy (its whole drift), diver radius included
  const hw = j.ampX + (JELLY.bellR * j.s) + CFG.DIVER_R + JELLY.push + (j.deadly ? 0.2 : 0);
  return { x0: j.x0 - hw, x1: j.x0 + hw, yTop: j.y0 + j.ampY + (JELLY.bellDy + JELLY.bellR) * j.s + CFG.DIVER_R, yBot: j.y0 - j.ampY + JELLY.tentBot * j.s - CFG.DIVER_R };
}
// a jellyfish's position at time t (shared by the sim, the renderer and the bots)
function jellyPosAt(j, t, out) {
  out = out || {};
  let x;
  if (j.cross) {
    // bounce across the column
    const span = 2 * (CFG.HALF_W - 0.5), u = ((j.x0 + CFG.HALF_W - 0.5) + j.vx * t) % (2 * span);
    const p = u < 0 ? u + 2 * span : u;
    x = -(CFG.HALF_W - 0.5) + (p < span ? p : 2 * span - p);
  } else x = j.x0 + j.ampX * Math.sin(j.fx * t + j.ph);
  out.x = x + j.push;
  out.y = j.y0 + j.ampY * Math.sin(j.fy * t + j.ph2);
  return out;
}
// distance from a point to a jellyfish's live hitbox (negative = inside)
function jellyDist(j, p, x, y) {
  const s = j.s;
  const bell = Math.hypot(x - p.x, y - (p.y + JELLY.bellDy * s)) - JELLY.bellR * s;
  const cy = clamp(y, p.y + JELLY.tentBot * s, p.y + JELLY.tentTop * s);
  const tent = Math.hypot(x - p.x, y - cy) - JELLY.tentR * s;
  return Math.min(bell, tent);
}
