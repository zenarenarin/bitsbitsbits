// =====================================================================
// Gameplay logic. No rendering, no audio, no DOM: the director drives it
// and the view listens. Everything here is deterministic given a seed.
// =====================================================================
const SUBJECT_IDS = ['frog', 'firefly', 'heron', 'dragonfly', 'lily'];

const STATES = Object.freeze({
  INTRO: 'INTRO',
  OBSERVING: 'OBSERVING',
  PLAYER_TURN: 'PLAYER_TURN',
  CORRECT_FEEDBACK: 'CORRECT_FEEDBACK',
  WRONG_INPUT: 'WRONG_INPUT',
  ROUND_COMPLETE: 'ROUND_COMPLETE',
  GAME_OVER: 'GAME_OVER',
});

const TRANSITIONS = {
  INTRO: ['OBSERVING'],
  OBSERVING: ['PLAYER_TURN'],
  PLAYER_TURN: ['CORRECT_FEEDBACK', 'WRONG_INPUT'],
  CORRECT_FEEDBACK: ['PLAYER_TURN', 'ROUND_COMPLETE'],
  WRONG_INPUT: ['GAME_OVER'],
  ROUND_COMPLETE: ['OBSERVING'],
  GAME_OVER: ['OBSERVING'],
};

// Level 1: 3 actions, level 2: 4 ... and on, one more each level.
function sequenceLength(level) { return level + 2; }

// How the demonstration is paced. speed scales every action's duration
// (1 = comfortable), gap is the rest between actions, jitter (advanced
// levels only) varies that rest so the rhythm can't simply be counted.
function tempoFor(level) {
  const k = clamp((level - 1) / 9, 0, 1);
  return {
    speed: lerp(1, 1.4, ease.sine(k)),
    gap: Math.round(lerp(560, 200, k)),
    jitter: level >= 6 ? clamp((level - 5) * 0.08, 0, 0.4) : 0,
    lead: level <= 2 ? 650 : 450, // pause after the last action
  };
}

// A fresh sequence each round. Short sequences use each subject at most
// once. Longer ones never repeat a subject back to back (one action twice
// in a row reads as a single long action) and never alternate the same
// pair four times running (A B A B blurs into a pattern, not a memory).
function generateSequence(len, rand) {
  const ids = SUBJECT_IDS;
  if (len <= ids.length) {
    const pool = ids.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, len);
  }
  const seq = [];
  const count = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < len; i++) {
    let cands = ids.filter(id => id !== seq[i - 1]);
    cands = cands.filter(id => !(i >= 3 && seq[i - 2] === id && seq[i - 3] === seq[i - 1]));
    // gentle balance: subjects already used often are less likely
    const w = cands.map(id => 1 / (1 + count[id] * count[id] * 0.6));
    let r = rand() * w.reduce((a, b) => a + b, 0), pick = cands[cands.length - 1];
    for (let k = 0; k < cands.length; k++) { r -= w[k]; if (r <= 0) { pick = cands[k]; break; } }
    seq.push(pick); count[pick]++;
  }
  return seq;
}

// Points for one completed round.
//  base   100 per action in the sequence
//  streak 50 per earlier consecutive round in this run
//  swift  up to 30% of base when the repetition is quick and clean
function roundAward(len, consecutiveBefore, intervalsMs) {
  const base = 100 * len;
  const streak = 50 * consecutiveBefore;
  let swift = 0;
  if (intervalsMs.length) {
    const avg = intervalsMs.reduce((a, b) => a + b, 0) / intervalsMs.length;
    const f = clamp((1350 - avg) / 750, 0, 1); // 600 ms a tap or faster earns all of it
    swift = Math.round((base * 0.3 * f) / 5) * 5;
  }
  return { base, streak, swift, total: base + streak + swift };
}

function createGame(seed) {
  let rand = rng(seed || 1);
  const listeners = [];
  const g = {
    state: STATES.INTRO,
    level: 1,
    sequence: [],
    index: 0,
    score: 0,
    consecutive: 0,
    longest: 0,
    levelReached: 1,
    lastAward: null,
    turnStart: 0,
    lastTap: 0,
    intervals: [],
    failedAt: -1,
    on(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
    reseed(s) { rand = rng(s); },
  };
  function set(next, info) {
    if (!(TRANSITIONS[g.state] || []).includes(next)) throw new Error(`bad transition ${g.state} -> ${next}`);
    const prev = g.state; g.state = next;
    for (const fn of listeners.slice()) fn(next, prev, info || {});
  }
  g.startRun = function () {
    g.level = 1; g.score = 0; g.consecutive = 0; g.longest = 0; g.levelReached = 1; g.lastAward = null; g.failedAt = -1;
    newRound();
  };
  function newRound() {
    g.sequence = generateSequence(sequenceLength(g.level), rand);
    g.index = 0; g.intervals = []; g.failedAt = -1;
    g.levelReached = Math.max(g.levelReached, g.level);
    set(STATES.OBSERVING, { level: g.level, sequence: g.sequence.slice(), tempo: tempoFor(g.level) });
  }
  g.beginPlayerTurn = function (nowMs) {
    g.turnStart = g.lastTap = nowMs; g.index = 0; g.intervals = [];
    set(STATES.PLAYER_TURN, { length: g.sequence.length });
  };
  // A tap on a subject. Only meaningful during the player's turn.
  g.input = function (id, nowMs) {
    if (g.state !== STATES.PLAYER_TURN) return { ignored: true };
    const expected = g.sequence[g.index];
    // the first tap's reaction time is capped so thinking isn't punished much
    const dt = nowMs - g.lastTap; g.lastTap = nowMs;
    if (id === expected) {
      g.intervals.push(g.index === 0 ? Math.min(dt, 1200) : dt);
      g.index++;
      const complete = g.index >= g.sequence.length;
      const res = { correct: true, complete, index: g.index - 1, id };
      set(STATES.CORRECT_FEEDBACK, res);
      return res;
    }
    g.failedAt = g.index;
    const res = { correct: false, index: g.index, id, expected };
    set(STATES.WRONG_INPUT, res);
    return res;
  };
  // Called once the correct action has had its moment.
  g.resolveFeedback = function () {
    if (g.state !== STATES.CORRECT_FEEDBACK) return;
    if (g.index < g.sequence.length) { set(STATES.PLAYER_TURN, { length: g.sequence.length, resumed: true }); return; }
    const award = roundAward(g.sequence.length, g.consecutive, g.intervals);
    g.score += award.total; g.consecutive++; g.longest = Math.max(g.longest, g.sequence.length);
    g.lastAward = award;
    set(STATES.ROUND_COMPLETE, { award, score: g.score, level: g.level });
  };
  g.nextRound = function () {
    if (g.state !== STATES.ROUND_COMPLETE) return;
    g.level++;
    newRound();
  };
  g.finish = function () {
    if (g.state !== STATES.WRONG_INPUT) return;
    set(STATES.GAME_OVER, g.summary());
  };
  g.restart = function () {
    if (g.state !== STATES.GAME_OVER && g.state !== STATES.INTRO) return;
    g.startRun();
  };
  g.summary = function () {
    return { score: g.score, levelReached: g.levelReached, longest: g.longest, rounds: g.consecutive };
  };
  return g;
}
