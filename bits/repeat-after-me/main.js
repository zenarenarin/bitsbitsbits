// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// REPEAT AFTER ME — an illustrated memory game for Plethora.
// Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_util.js ----
// =====================================================================
// Small shared helpers: maths, easing, seeded randomness, palette.
// =====================================================================
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
// sub-progress of p inside [a, b], clamped to 0..1
const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const ease = {
  sine: t => 0.5 - 0.5 * Math.cos(Math.PI * t),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  quadOut: t => 1 - (1 - t) * (1 - t),
  // a restrained settle: overshoots by a few percent at most
  settle: t => { const c = 1.25; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
// 0 -> 1 -> 0 bump over [a, b]
const bump = (p, a, b) => { const t = seg(p, a, b); return Math.sin(Math.PI * t); };

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The controlled print palette. Dark greens dominate; pollen, coral and
// pale blue are kept for subjects and the few details that matter.
const C = {
  forest: '#163D32',
  jungle: '#245B4C',
  moss: '#83A66B',
  pollen: '#D2C66E',
  paper: '#E7DCC0',
  coral: '#D98B61',
  ink: '#0E2A22',
  deep: '#11342A',
  jungleLite: '#2F6A57',
  mossDark: '#5D8960',
  mossLite: '#A2BE86',
  haze: '#B4BE94',
  haze2: '#7E9F79',
  sky: '#DCD2A4',
  paper2: '#F2EAD3',
  paperDim: '#CFC3A3',
  coralDark: '#AE6845',
  blue: '#AFCBC7',
  blueMid: '#86A9A8',
  blueInk: '#4E7275',
  pollenDark: '#A99C4A',
};

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  const r = x.map((v, i) => Math.round(lerp(v, y[i], t)));
  return '#' + r.map(v => v.toString(16).padStart(2, '0')).join('');
}
function rgba(h, a) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }
function vec3(h) { const [r, g, b] = hexRgb(h); return [r / 255, g / 255, b / 255]; }

// ---- 01_logic.js ----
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

// The difficulty curve. Every level asks a little more, and new demands
// arrive one at a time, each announced on the round it first appears:
//   L1-3   learn the pond: short, distinct sequences, a comfortable pace
//   L4     QUICKER       the demonstration speeds up steadily from here
//   L5     ON THE CLOCK  a patience limit between taps, shrinking each level
//   L7     DOUBLES       a subject may act twice in a row
//   L10    OFF THE BEAT  the rests between actions stop being even
//   L13    FULL FLIGHT   top pace, the shortest patience, the most doubles
// speed scales each action's duration, gap is the rest between actions,
// patience is the longest pause allowed before each tap (0 = no limit).
const DIFFICULTY_TAGS = { 4: 'QUICKER', 5: 'ON THE CLOCK', 7: 'DOUBLES', 10: 'OFF THE BEAT', 13: 'FULL FLIGHT' };
function difficultyFor(level) {
  const k = clamp((level - 1) / 14, 0, 1);         // overall ramp, levels 1-15
  const q = clamp((level - 3) / 12, 0, 1);         // pace ramp: felt from level 4
  const pk = clamp((level - 5) / 9, 0, 1);         // patience ramp, levels 5-14
  return {
    speed: lerp(1, 1.8, Math.pow(q, 0.85)),
    gap: Math.round(lerp(600, 140, Math.pow(k, 0.8))),
    jitter: level >= 10 ? clamp(0.18 + (level - 10) * 0.07, 0, 0.5) : 0,
    lead: level <= 2 ? 650 : Math.round(lerp(500, 300, k)),
    patience: level >= 5 ? Math.round(lerp(6500, 2400, ease.sine(pk))) : 0,
    doubles: level >= 7 ? clamp(0.12 + (level - 7) * 0.035, 0, 0.32) : 0,
    tag: DIFFICULTY_TAGS[level] || null,
  };
}
const tempoFor = difficultyFor;

// A fresh sequence each round. Short sequences use each subject at most
// once. Longer ones avoid back-to-back repeats (until DOUBLES allows one,
// never three in a row) and never alternate the same pair four times
// running (A B A B blurs into a pattern, not a memory).
function generateSequence(len, rand, doubles) {
  const ids = SUBJECT_IDS;
  if (len <= ids.length) {
    const pool = ids.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, len);
  }
  const seq = [];
  const count = Object.fromEntries(ids.map(id => [id, 0]));
  for (let i = 0; i < len; i++) {
    if (doubles && i > 0 && seq[i - 1] !== seq[i - 2] && rand() < doubles) { seq.push(seq[i - 1]); count[seq[i - 1]]++; continue; }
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
    const diff = difficultyFor(g.level);
    g.sequence = generateSequence(sequenceLength(g.level), rand, diff.doubles);
    g.index = 0; g.intervals = []; g.failedAt = -1;
    g.levelReached = Math.max(g.levelReached, g.level);
    set(STATES.OBSERVING, { level: g.level, sequence: g.sequence.slice(), tempo: diff });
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
  // The patience limit ran out before the next tap.
  g.timeout = function () {
    if (g.state !== STATES.PLAYER_TURN) return { ignored: true };
    g.failedAt = g.index;
    const res = { correct: false, timeout: true, index: g.index, id: null, expected: g.sequence[g.index] };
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

// ---- 02_art.js ----
// =====================================================================
// Illustration. Everything is painted procedurally onto canvases in a
// screen-print manner: flat inks, a second offset ink for shading, a
// little speckle, hand-wobbled edges. No packaged images.
// Art coordinates are "art units"; a subject's group is scaled by s.
// =====================================================================

// ---------- layout ----------
// Positions are fractions of the stage: the part of the screen clear of
// the HUD at the top and the phase line at the bottom.
const LAYOUTS = {
  portrait: {
    horizon: 0.42,
    heron: [0.79, 0.71], firefly: [0.45, 0.27], dragon: [0.23, 0.335],
    frog: [0.25, 0.81], padB: [0.50, 0.685], lily: [0.64, 0.915], sun: [0.64, 0.17, 0.20],
  },
  landscape: {
    horizon: 0.44,
    heron: [0.79, 0.70], firefly: [0.52, 0.22], dragon: [0.21, 0.36],
    frog: [0.31, 0.83], padB: [0.47, 0.71], lily: [0.65, 0.88], sun: [0.62, 0.12, 0.11],
  },
};

function computeLayout(W, H, area) {
  const top = area.top + 58, bottom = H - area.bottom - 88;
  const stage = { x: area.left + 10, y: top, w: W - area.left - area.right - 20, h: Math.max(200, bottom - top) };
  const portrait = W / H < 0.8;
  const T = portrait ? LAYOUTS.portrait : LAYOUTS.landscape;
  const s = portrait ? Math.min(stage.w / 400, stage.h / 590) : Math.min(stage.w / 680, stage.h / 540);
  const P = ([u, v]) => [stage.x + u * stage.w, stage.y + v * stage.h];
  const L = {
    W, H, area, stage, s, portrait,
    horizon: stage.y + T.horizon * stage.h,
    heron: P(T.heron), firefly: P(T.firefly), dragon: P(T.dragon),
    frog: P(T.frog), padB: P(T.padB), lily: P(T.lily),
  };
  L.sun = [stage.x + T.sun[0] * stage.w, stage.y + T.sun[1] * stage.h, T.sun[2] * Math.min(stage.w, stage.h * 0.8)];
  return L;
}

// ---------- canvas primitives ----------
// Painting surfaces live off screen. OffscreenCanvas where the WebView has
// it; otherwise a hidden canvas from the SDK (set by the director).
let makeSurface = null;
function paint(w, h, k, draw) {
  const cw = Math.max(2, Math.ceil(w * k)), ch = Math.max(2, Math.ceil(h * k));
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : makeSurface(cw, ch);
  c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.scale(c.width / w, c.height / h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g, w, h);
  return c;
}

function curve(g, pts, closed) {
  const n = pts.length; if (n < 2) return;
  const P = i => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  g.moveTo(pts[0][0], pts[0][1]);
  const end = closed ? n : n - 1;
  for (let i = 0; i < end; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) g.closePath();
}
const jitter = (pts, a, R) => pts.map(([x, y]) => [x + (R() - 0.5) * a, y + (R() - 0.5) * a]);
function bbox(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function ellipsePts(cx, cy, rx, ry, n, a0 = 0, a1 = TAU, rot = 0) {
  const out = [], cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
  }
  return out;
}
function speckle(g, b, color, n, R, r0, r1, alpha) {
  g.save(); g.fillStyle = color; g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.arc(b.x + R() * b.w, b.y + R() * b.h, lerp(r0, r1, R()), 0, TAU); g.fill();
  }
  g.restore();
}
// A flat ink shape with a crescent of second ink (offset copy), speckle
// and an optional slightly misregistered underprint.
function blob(g, pts, fill, R, o = {}) {
  const P = o.wob ? jitter(pts, o.wob, R) : pts;
  if (o.under) {
    g.save(); g.translate(o.under.dx, o.under.dy); g.globalAlpha = o.under.a || 0.6;
    g.beginPath(); curve(g, P, true); g.fillStyle = o.under.color; g.fill(); g.restore();
  }
  g.beginPath(); curve(g, P, true); g.fillStyle = fill; g.fill();
  const b = bbox(P);
  g.save(); g.beginPath(); curve(g, P, true); g.clip();
  if (o.shade) {
    g.beginPath(); g.rect(b.x - 99, b.y - 99, b.w + 198, b.h + 198);
    g.save(); g.translate(o.shade.dx, o.shade.dy); curve(g, P, true); g.restore();
    g.fillStyle = o.shade.color; g.fill('evenodd');
  }
  if (o.light) {
    g.beginPath(); g.rect(b.x - 99, b.y - 99, b.w + 198, b.h + 198);
    g.save(); g.translate(o.light.dx, o.light.dy); curve(g, P, true); g.restore();
    g.fillStyle = o.light.color; g.fill('evenodd');
  }
  if (o.fn) o.fn(b);
  const d = o.grain === undefined ? 0.05 : o.grain;
  if (d > 0) {
    const n = Math.min(1600, Math.round(b.w * b.h * d));
    speckle(g, b, C.ink, n, R, 0.25, 0.75, 0.16);
    speckle(g, b, C.paper2, Math.round(n * 0.6), R, 0.2, 0.6, 0.12);
  }
  g.restore();
  return b;
}
// A tapered ribbon along a centreline (necks, stems, legs, reeds).
function ribbon(pts, w0, w1, wf) {
  const n = pts.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const t = i / (n - 1), w = (wf ? wf(t) : lerp(w0, w1, t)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); Rr.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return L.concat(Rr.reverse());
}
function line(g, pts, color, width, alpha) {
  g.save(); g.globalAlpha = alpha === undefined ? 1 : alpha; g.strokeStyle = color; g.lineWidth = width;
  g.beginPath(); curve(g, pts, false); g.stroke(); g.restore();
}
// sample a smooth open curve at fraction t (polyline approximation)
function along(pts, t) {
  const n = pts.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  return [lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)];
}

// ---------- foliage ----------
// All leaves are drawn with the base at (0, 0) pointing up (-y).
function leafOutline(L, W, curl, n, shapeFn) {
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -L * t, x = curl * t * t * L;
    const hw = W * (shapeFn ? shapeFn(t) : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85));
    left.push([x - hw, y]); right.push([x + hw, y]);
  }
  return { left, right, mid: left.map((p, i) => [(p[0] + right[i][0]) / 2, p[1]]) };
}
function drawBlade(g, R, o) {
  const { L, W } = o, curl = o.curl || 0;
  const s = leafOutline(L, W, curl, 16, o.shapeFn);
  const all = s.left.concat(s.right.slice().reverse());
  blob(g, all, o.a, R, { grain: 0.03, shade: { dx: -W * 0.12, dy: 0, color: o.b } });
  // the shadow half
  g.save(); g.beginPath(); curve(g, all, true); g.clip();
  g.beginPath(); curve(g, s.mid.concat([[s.right[16][0] + W * 2, -L], [W * 3, 0]]), true);
  g.fillStyle = rgba(o.b, 0.55); g.fill(); g.restore();
  line(g, s.mid, o.vein, Math.max(0.8, W * 0.06), 0.8);
  if (o.veins) {
    for (let i = 2; i < 15; i += 1.6) {
      const t = i / 16, m = along(s.mid, t);
      for (const side of [-1, 1]) {
        const e = along(side < 0 ? s.left : s.right, Math.min(1, t + 0.07));
        line(g, [m, [lerp(m[0], e[0], 0.55), lerp(m[1], e[1], 0.5) - 1], [lerp(m[0], e[0], 0.92), e[1] + 1]], o.vein, Math.max(0.5, W * 0.025), 0.55);
      }
    }
  }
  if (o.tears) {
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < o.tears; i++) {
      const t = 0.25 + R() * 0.65, side = R() < 0.5 ? s.left : s.right, e = along(side, t), m = along(s.mid, t - 0.04);
      g.beginPath(); g.moveTo(e[0] + (e[0] - m[0]) * 0.2, e[1] - 2);
      g.lineTo(lerp(e[0], m[0], 0.75 + R() * 0.15), lerp(e[1], m[1], 0.8)); g.lineTo(e[0] + (e[0] - m[0]) * 0.2, e[1] + 1.5);
      g.fill();
    }
    g.restore();
  }
}
function drawMonstera(g, R, o) {
  const { L } = o, W = L * 0.48;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = -Math.PI / 2 + (i / 28) * TAU;
    const r = 1 - 0.18 * Math.pow(Math.max(0, Math.cos((a + Math.PI / 2) * 0.5 + Math.PI / 2)), 6);
    pts.push([Math.cos(a) * W * r, -L * 0.5 + Math.sin(a) * L * 0.5 * r]);
  }
  pts.push([0, -L * 0.06]);
  blob(g, pts, o.a, R, { grain: 0.025, shade: { dx: W * 0.08, dy: -L * 0.05, color: o.b } });
  line(g, [[0, 0], [W * 0.02, -L * 0.5], [-W * 0.05, -L * 0.96]], o.vein, L * 0.018, 0.8);
  g.save(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const t = 0.18 + i * 0.12, side = i % 2 ? 1 : -1, y = -L * t;
    // slits from the edge
    g.beginPath(); g.moveTo(side * W * 1.1, y - 2); g.quadraticCurveTo(side * W * 0.55, y - 6, side * W * 0.18, y - 3);
    g.lineTo(side * W * 0.2, y + 1.6); g.quadraticCurveTo(side * W * 0.6, y - 1, side * W * 1.1, y + 4); g.fill();
    // windows near the midrib
    g.beginPath(); g.ellipse(-side * W * 0.32, y - L * 0.05, W * 0.06, L * 0.022, -side * 0.5, 0, TAU); g.fill();
  }
  g.restore();
}
function drawFrond(g, R, o) {
  const { L } = o, curl = o.curl || 0.35;
  const rach = []; for (let i = 0; i <= 12; i++) { const t = i / 12; rach.push([curl * t * t * L, -L * t]); }
  for (let i = 1; i < 30; i++) {
    const t = i / 30, p = along(rach, t), ll = L * 0.34 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.4);
    for (const side of [-1, 1]) {
      const a = side * (0.95 - t * 0.35) + (curl > 0 ? 0.25 : -0.25), tip = [p[0] + Math.sin(a) * ll, p[1] - Math.cos(a) * ll * 0.6 + ll * 0.35];
      const mid = [lerp(p[0], tip[0], 0.5), lerp(p[1], tip[1], 0.5) - ll * 0.12];
      g.beginPath(); curve(g, ribbon([p, mid, tip], 3.2 + L * 0.012, 0.3), true);
      g.fillStyle = (i + (side > 0 ? 1 : 0)) % 3 === 0 ? o.b : o.a; g.fill();
    }
  }
  g.beginPath(); curve(g, ribbon(rach, L * 0.022, L * 0.004), true); g.fillStyle = o.b; g.fill();
}
function drawFern(g, R, o) {
  const { L } = o, curl = o.curl || 0.2;
  const rach = []; for (let i = 0; i <= 14; i++) { const t = i / 14; rach.push([curl * Math.sin(t * 2.4) * L * 0.5, -L * t]); }
  for (let i = 1; i < 22; i++) {
    const t = i / 22, p = along(rach, t), ll = L * 0.2 * Math.sin(Math.PI * (0.1 + 0.9 * t)) * (1 - t * 0.5);
    for (const side of [-1, 1]) {
      const tip = [p[0] + side * ll, p[1] - ll * 0.45];
      const pts = [p, [lerp(p[0], tip[0], 0.3), p[1] - ll * 0.22], tip, [lerp(p[0], tip[0], 0.55), p[1] + ll * 0.05]];
      g.beginPath(); curve(g, pts, true); g.fillStyle = side > 0 ? o.b : o.a; g.fill();
    }
  }
  line(g, rach, o.b, L * 0.012);
}
function drawArrow(g, R, o) { // arrowhead / elephant-ear leaf on a stalk
  const { L } = o, W = L * 0.34, stalk = L * (o.stalk || 0.45), bl = L - stalk;
  line(g, [[0, 0], [W * 0.05, -stalk * 0.5], [0, -stalk]], o.b, L * 0.022);
  const top = -stalk;
  const pts = [[0, top + bl * 0.08], [-W * 0.5, top + bl * 0.25], [-W, top - bl * 0.05], [-W * 0.8, top - bl * 0.55], [-W * 0.2, top - bl * 0.92], [0, top - bl],
    [W * 0.25, top - bl * 0.9], [W * 0.85, top - bl * 0.5], [W, top - bl * 0.02], [W * 0.5, top + bl * 0.22]];
  blob(g, pts, o.a, R, { grain: 0.03, wob: 1.5, shade: { dx: -W * 0.12, dy: 0, color: o.b } });
  line(g, [[0, top], [0, top - bl * 0.95]], o.vein, L * 0.012, 0.8);
  for (let i = 1; i < 6; i++) {
    const y = top - bl * (0.1 + i * 0.15);
    line(g, [[0, y], [-W * 0.45, y - bl * 0.05], [-W * 0.75, y + bl * 0.02]], o.vein, L * 0.007, 0.5);
    line(g, [[0, y], [W * 0.45, y - bl * 0.05], [W * 0.75, y + bl * 0.02]], o.vein, L * 0.007, 0.5);
  }
}
function drawReeds(g, R, o) {
  const { L } = o, n = o.n || 7;
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * L * 0.03, h = L * (0.55 + R() * 0.45), bend = (R() - 0.5) * L * 0.35;
    const pts = [[x, 0], [x + bend * 0.2, -h * 0.4], [x + bend * 0.6, -h * 0.75], [x + bend, -h]];
    g.beginPath(); curve(g, ribbon(pts, L * 0.022, 0.4), true); g.fillStyle = i % 2 ? o.a : o.b; g.fill();
  }
}
function drawCattail(g, R, o) {
  const { L } = o;
  const st = [[0, 0], [L * 0.02, -L * 0.4], [L * 0.05, -L * 0.8], [L * 0.07, -L]];
  g.beginPath(); curve(g, ribbon(st, L * 0.018, L * 0.008), true); g.fillStyle = o.b; g.fill();
  const sp = [[L * 0.035, -L * 0.52], [L * 0.045, -L * 0.62], [L * 0.05, -L * 0.72]];
  g.beginPath(); curve(g, ribbon(sp, L * 0.05, L * 0.045, t => L * 0.05 * Math.sin(Math.PI * (0.15 + t * 0.7))), true);
  g.fillStyle = C.coralDark; g.fill();
  line(g, sp, mix(C.coralDark, C.ink, 0.35), L * 0.01, 0.5);
}
const LEAF_PAINTERS = { blade: drawBlade, monstera: drawMonstera, frond: drawFrond, fern: drawFern, arrow: drawArrow, reeds: drawReeds, cattail: drawCattail };

// Paint a leaf onto its own canvas. Returns canvas, size and anchor.
function leafCanvas(type, L, k, seed, colors, extra) {
  const R = rng(seed);
  const o = Object.assign({ L, W: L * 0.18, a: colors[0], b: colors[1], vein: colors[2] || rgba(C.mossLite, 0.6) }, extra || {});
  const w = L * 1.3, h = L * 1.08, ax = 0.5, ay = 0.96;
  const c = paint(w, h, k, g => { g.translate(w * ax, h * ay); LEAF_PAINTERS[type](g, R, o); });
  return { canvas: c, w, h, ax, ay };
}

// ---------- the back plate: sky, sun, tree lines, far bank ----------
function treeLine(g, R, W, base, hMin, hMax, color, kinds, step, s) {
  g.fillStyle = color;
  g.beginPath(); g.moveTo(-20, base + 4);
  let x = -20;
  const crowns = [];
  while (x < W + 30) {
    const h = lerp(hMin, hMax, R()), kind = kinds[Math.floor(R() * kinds.length)];
    const w = step * (0.7 + R() * 0.7);
    if (kind === 'cypress') { // narrow, lumpy spire
      const n = 7; for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(x + w * t, base - h * Math.pow(Math.sin(Math.PI * t), 1.6) * (0.85 + R() * 0.3)); }
    } else if (kind === 'dome') { // hammock canopy, a few rounded lobes
      const n = 4; for (let i = 0; i < n; i++) { const cx = x + w * (i + 0.5) / n, r = w / n * 0.75; g.arc(cx, base - h * (0.6 + 0.4 * Math.sin(Math.PI * (i + 0.5) / n)) + r * 0.4, r * (1 + R() * 0.3), Math.PI, 0); }
    } else { // sabal palm: trunk and a fan of spikes
      g.lineTo(x + w * 0.5, base - 2);
      crowns.push([x + w * 0.5, base - h, h * 0.3]);
    }
    x += w * (kind === 'palm' ? 0.7 : 0.82);
  }
  g.lineTo(W + 30, base + 4); g.closePath(); g.fill();
  for (const [cx, cy, r] of crowns) {
    line(g, [[cx, base], [cx + r * 0.1, (base + cy) / 2], [cx + (R() - 0.5) * r * 0.2, cy]], color, Math.max(1.5, 2.2 * s));
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (1.05 + i / 10 * 0.9) + (R() - 0.5) * 0.15;
      const tip = [cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.9 + r * 0.25];
      g.beginPath(); curve(g, ribbon([[cx, cy], [lerp(cx, tip[0], 0.5), lerp(cy, tip[1], 0.5) - r * 0.15], tip], r * 0.16, 0.5), true); g.fill();
    }
  }
}

function paintBack(L, k) {
  const { W, H, s } = L, R = rng(7);
  const hz = L.horizon;
  return paint(W, H, k, g => {
    // sky
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, mix(C.sky, C.pollen, 0.18)); sky.addColorStop(0.55, C.paper); sky.addColorStop(1, mix(C.paper, C.pollen, 0.35));
    g.fillStyle = sky; g.fillRect(0, 0, W, hz + 10);
    // the low sun, as concentric printed rings with banded lower half
    const [sx, sy, sr] = L.sun;
    for (let i = 3; i >= 1; i--) { g.beginPath(); g.arc(sx, sy, sr * (1 + i * 0.22), 0, TAU); g.fillStyle = rgba(C.coral, 0.07); g.fill(); }
    g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.clip();
    g.fillStyle = C.coral; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    g.fillStyle = mix(C.coral, C.pollen, 0.35); g.beginPath(); g.arc(sx - sr * 0.25, sy - sr * 0.3, sr * 0.75, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { const y = sy + sr * (0.25 + i * 0.2); g.fillStyle = mix(C.paper, C.pollen, 0.3); g.fillRect(sx - sr, y, sr * 2, sr * (0.03 + i * 0.022)); }
    speckle(g, { x: sx - sr, y: sy - sr, w: sr * 2, h: sr * 2 }, C.ink, 220, R, 0.2, 0.6, 0.1);
    g.restore();
    // long thin clouds
    for (let i = 0; i < 4; i++) {
      const cy = hz * (0.18 + i * 0.13) + (R() - 0.5) * 12, cx = W * (0.15 + R() * 0.7), cw = W * (0.18 + R() * 0.25);
      g.fillStyle = rgba(C.paper2, 0.7);
      g.beginPath(); g.ellipse(cx, cy, cw, 2.2 * s + R() * 2, 0, 0, TAU); g.fill();
    }
    // a few distant birds
    g.strokeStyle = rgba(C.forest, 0.55); g.lineWidth = Math.max(1, 1.1 * s);
    for (let i = 0; i < 3; i++) {
      const bx = W * (0.25 + i * 0.09 + R() * 0.05), by = hz * (0.33 + R() * 0.12), bw = (4 + R() * 3) * s;
      g.beginPath(); g.moveTo(bx - bw, by - bw * 0.3); g.quadraticCurveTo(bx - bw * 0.4, by - bw * 0.6, bx, by); g.quadraticCurveTo(bx + bw * 0.4, by - bw * 0.6, bx + bw, by - bw * 0.3); g.stroke();
    }
    const sh = L.stage.h;
    // far haze line
    treeLine(g, R, W, hz - 4, sh * 0.05, sh * 0.13, C.haze, ['cypress', 'dome', 'palm'], 34 * s, s);
    // middle line: palms and cypress
    treeLine(g, R, W, hz - 2, sh * 0.07, sh * 0.18, C.haze2, ['cypress', 'palm', 'dome', 'palm'], 40 * s, s);
    // the hammock behind the pond: a dark, tall mass where the firefly lives
    const fx = L.firefly[0], fy = L.firefly[1];
    g.fillStyle = C.jungle;
    g.beginPath(); g.moveTo(fx - W * 0.42, hz + 2);
    const lobes = 9;
    for (let i = 0; i <= lobes; i++) {
      const t = i / lobes, x = fx - W * 0.4 + t * W * 0.7;
      const hh = (hz - fy) * (0.55 + 0.75 * Math.pow(Math.sin(Math.PI * clamp(t * 1.05, 0, 1)), 0.7)) * (0.92 + R() * 0.14);
      const r = W * 0.7 / lobes * 0.75;
      g.arc(x, hz - hh + r * 0.6, r * (1 + R() * 0.35), Math.PI * 1.05, Math.PI * 1.95);
    }
    g.lineTo(fx + W * 0.36, hz + 2); g.closePath(); g.fill();
    // inner shade of the hammock, printed as a second ink
    g.save(); g.clip();
    g.fillStyle = rgba(C.forest, 0.55);
    for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(fx - W * 0.35 + R() * W * 0.65, hz - (hz - fy) * (0.1 + R() * 0.8), W * 0.06, (hz - fy) * 0.08, 0, 0, Math.PI); g.fill(); }
    g.restore();
    // hanging moss threads
    g.strokeStyle = rgba(C.haze, 0.45); g.lineWidth = Math.max(0.8, 0.9 * s);
    for (let i = 0; i < 16; i++) {
      const x = fx - W * 0.33 + R() * W * 0.6, y = hz - (hz - fy) * (0.3 + R() * 0.5), l = (8 + R() * 16) * s;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2 * s, y + l * 0.5, x - s, y + l); g.stroke();
    }
    // right bank: darker, lower
    treeLine(g, R, W, hz + 1, sh * 0.03, sh * 0.09, C.jungle, ['dome', 'dome', 'cypress'], 26 * s, s);
    // shoreline and sawgrass
    g.fillStyle = C.forest; g.fillRect(0, hz - 2, W, 6 * s);
    for (let x = -4; x < W + 4; x += 3 * s + R() * 5 * s) {
      const h = (4 + R() * 10) * s, lean = (R() - 0.5) * 6 * s;
      g.beginPath(); g.moveTo(x - 1.2 * s, hz + 2); g.lineTo(x + lean, hz - h); g.lineTo(x + 1.2 * s, hz + 2); g.fill();
    }
  });
}

// Static water-level dressing: drifting pads, banks of reeds. Placed
// away from the subjects so nothing decorative competes for a tap.
function paintWaterDecor(L, k, avoid) {
  const { W, H, s } = L, R = rng(31);
  return paint(W, H, k, g => {
    const free = (x, y, r) => avoid.every(([ax, ay, ar]) => Math.hypot(x - ax, (y - ay) * 1.4) > ar + r);
    let placed = 0;
    for (let i = 0; i < 160 && placed < 11; i++) {
      const y = lerp(L.horizon + 14 * s, H - L.area.bottom - 30, Math.pow(R(), 0.8));
      const depth = (y - L.horizon) / (H - L.horizon);
      const rx = (8 + 22 * depth) * s * (0.7 + R() * 0.6), x = R() * W;
      if (!free(x, y, rx)) continue;
      placed++;
      g.save(); g.translate(x, y); drawPad(g, R, rx, rx * 0.32, R() < 0.5 ? C.mossDark : C.jungleLite, R() * TAU); g.restore();
    }
    // reeds at both banks just below the horizon
    for (const side of [0, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = side ? W - (10 + R() * 40) * s : (10 + R() * 50) * s, y = L.horizon + (6 + i * 10) * s;
        if (!free(x, y - 20 * s, 10 * s)) continue;
        g.save(); g.translate(x, y); drawReeds(g, R, { L: (40 + R() * 30) * s, a: C.forest, b: C.jungle, n: 6 }); g.restore();
      }
    }
  });
}

// a lily pad in perspective, with its notch, at the current origin
function drawPad(g, R, rx, ry, color, notchA) {
  const pts = [], n = 26, gap = 0.2;
  for (let i = 0; i <= n; i++) { const a = notchA + gap + (TAU - 2 * gap) * (i / n); pts.push([Math.cos(a) * rx, Math.sin(a) * ry]); }
  pts.push([0, 0]);
  blob(g, pts, color, R, { wob: Math.min(1.5, rx * 0.05), grain: 0.04, shade: { dx: 0, dy: -ry * 0.18, color: mix(color, C.ink, 0.35) } });
  g.save(); g.globalAlpha = 0.35; g.strokeStyle = C.mossLite; g.lineWidth = Math.max(0.5, rx * 0.025);
  for (let i = 1; i < 10; i++) {
    const a = notchA + gap + (TAU - 2 * gap) * (i / 10);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rx * 0.85, Math.sin(a) * ry * 0.85); g.stroke();
  }
  g.restore();
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = mix(color, C.paper, 0.35); g.lineWidth = Math.max(0.6, rx * 0.03);
  g.beginPath(); g.ellipse(0, 0, rx * 0.97, ry * 0.95, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.restore();
}

// ---------- subjects ----------
// Each painter returns { canvas, w, h, ax, ay } with the anchor in 0..1.
function sprite(w, h, ax, ay, k, seed, draw) {
  const R = rng(seed);
  return { canvas: paint(w, h, k, g => { g.translate(w * ax, h * ay); draw(g, R); }), w, h, ax, ay };
}

const ART = {
  pad: (k, rx, ry, color, seed) => sprite(rx * 2 + 6, ry * 2 + 6, 0.5, 0.5, k, seed, (g, R) => drawPad(g, R, rx, ry, color, Math.PI * 0.35)),

  // ---- heron (faces left; origin at the feet, at the waterline) ----
  heronBody: k => sprite(160, 180, 0.47, 0.98, k, 11, (g, R) => {
    const leg = mix(C.pollenDark, C.forest, 0.35);
    for (const [hx, kx, fx] of [[8, 14, 12], [-4, -9, -10]]) {
      g.beginPath(); curve(g, ribbon([[hx, -118], [kx, -64], [fx, 0]], 4.6, 3.2), true); g.fillStyle = leg; g.fill();
      g.beginPath(); g.arc(kx, -64, 2.8, 0, TAU); g.fill();
    }
    // thigh feathering
    blob(g, [[-10, -126], [14, -126], [10, -110], [-6, -108]], C.blueInk, R, { grain: 0 });
    // body
    const body = [[-32, -150], [-16, -162], [10, -160], [38, -148], [60, -128], [80, -106], [62, -104], [40, -106], [16, -108], [-6, -112], [-24, -122], [-36, -136]];
    blob(g, body, C.blueMid, R, { wob: 1.2, grain: 0.06, shade: { dx: 3, dy: -4, color: C.blueInk } });
    // wing, layered coverts
    const wing = [[-12, -154], [20, -156], [48, -140], [78, -112], [86, -106], [58, -112], [30, -120], [4, -132], [-10, -142]];
    blob(g, wing, mix(C.blueMid, C.blueInk, 0.45), R, { grain: 0.05, light: { dx: 0, dy: 3, color: rgba(C.blue, 0.8) } });
    g.save(); g.strokeStyle = rgba(C.blue, 0.8); g.lineWidth = 1;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      const x = -4 + i * 11 + r * 6, y = -148 + r * 9 + i * 3.5;
      g.beginPath(); g.arc(x, y, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    }
    g.restore();
    // long primaries trailing off the back
    for (let i = 0; i < 5; i++) line(g, [[40 + i * 4, -122 + i], [64 + i * 5, -110 + i * 1.5], [82 + i * 4, -100 + i * 2]], C.ink, 1.4, 0.85);
    // breast plumes
    for (let i = 0; i < 6; i++) line(g, [[-30 + i * 2.5, -142], [-33 + i * 3, -126], [-28 + i * 3.5, -108 + R() * 6]], i % 2 ? C.paper : C.blue, 1.6, 0.9);
    // a touch of chestnut at the bend of the wing
    blob(g, [[-16, -150], [-8, -152], [-6, -144], [-14, -142]], C.coralDark, R, { grain: 0 });
  }),
  heronNeck: k => sprite(60, 140, 0.62, 0.96, k, 12, (g, R) => {
    const cl = [[0, 0], [-6, -18], [-14, -40], [-8, -64], [2, -86], [-1, -106], [-8, -122]];
    const outer = ribbon(cl, 16, 8.5);
    blob(g, outer, C.blueMid, R, { grain: 0.06 });
    g.save(); g.beginPath(); curve(g, outer, true); g.clip();
    g.beginPath(); curve(g, ribbon(cl.map(([x, y]) => [x - 5, y]), 9, 5), true); g.fillStyle = C.paper; g.fill();
    for (let i = 1; i < 12; i++) { const p = along(cl, i / 12); line(g, [[p[0] - 6, p[1] - 1.5], [p[0] - 4.5, p[1] + 2]], C.ink, 1.1, 0.7); }
    g.restore();
  }),
  heronHead: k => sprite(120, 46, 0.66, 0.62, k, 13, (g, R) => {
    // beak
    blob(g, [[-12, -9], [-40, -6], [-70, -1.5], [-40, 0], [-12, 2]], C.pollen, R, { grain: 0.03 });
    blob(g, [[-12, -2.5], [-42, -1.2], [-69, -1.2], [-40, 0.8], [-12, 2]], C.pollenDark, R, { grain: 0 });
    // head
    blob(g, ellipsePts(-3, -4, 13, 9.5, 18), C.paper, R, { grain: 0.04, shade: { dx: 0, dy: -3, color: C.blue } });
    blob(g, [[-14, -9], [-6, -14], [6, -13], [14, -8], [4, -7], [-8, -8]], C.ink, R, { grain: 0 });
    // plume
    g.beginPath(); curve(g, ribbon([[4, -10], [22, -8], [40, -2], [50, 3]], 3.6, 0.4), true); g.fillStyle = C.ink; g.fill();
    // eye and lore
    g.fillStyle = C.pollen; g.beginPath(); g.arc(-8, -5, 2.6, 0, TAU); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.arc(-8.4, -5, 1.25, 0, TAU); g.fill();
    line(g, [[-12, -6], [-6, -4.5], [6, -5]], C.ink, 1.2, 0.7);
  }),

  // ---- frog (faces right; origin under its belly, on the pad) ----
  frogSit: k => sprite(84, 64, 0.5, 0.94, k, 21, (g, R) => {
    const skin = C.moss, back = C.mossDark;
    // hind thigh and folded shin
    blob(g, ellipsePts(-12, -17, 15, 10, 16, 0, TAU, -0.35), skin, R, { grain: 0.05, shade: { dx: 2, dy: 3, color: back } });
    g.beginPath(); curve(g, ribbon([[-24, -7], [-8, -4], [10, -3]], 7, 4.5), true); g.fillStyle = skin; g.fill();
    // body
    const body = [[-24, -15], [-27, -26], [-19, -38], [-5, -44], [9, -46], [21, -43], [28, -36], [30, -29], [25, -21], [13, -15], [0, -11], [-14, -10]];
    blob(g, body, skin, R, { wob: 0.8, grain: 0.05, shade: { dx: 2, dy: 3.5, color: back } });
    // belly and jaw, and the flank stripe
    blob(g, [[-18, -13], [0, -10], [16, -14], [27, -22], [20, -23], [4, -19], [-14, -17]], C.paper, R, { grain: 0.03 });
    line(g, [[-23, -22], [-8, -27], [10, -26]], C.paper2, 1.4, 0.85);
    line(g, [[-22, -20.5], [-8, -25], [8, -24.5]], C.blue, 1, 0.8);
    for (let i = 0; i < 5; i++) { g.fillStyle = rgba(C.jungle, 0.55); g.beginPath(); g.arc(-16 + i * 7 + R() * 3, -33 + R() * 4, 1.2 + R(), 0, TAU); g.fill(); }
    // foot and arm with toe pads
    g.beginPath(); curve(g, ribbon([[8, -3], [16, -2], [24, -1.5]], 4, 2.2), true); g.fillStyle = skin; g.fill();
    g.beginPath(); curve(g, ribbon([[13, -22], [17, -12], [19, -3]], 5.5, 3.2), true); g.fill();
    g.fillStyle = C.coral;
    for (const [x, y] of [[24, -2], [27, -1.2], [20, -1.5], [16, -1], [22, -0.6]]) { g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); }
    // eye
    g.fillStyle = skin; g.beginPath(); g.arc(17, -43, 9, 0, TAU); g.fill();
    g.fillStyle = C.coral; g.beginPath(); g.arc(17.5, -43.5, 7, 0, TAU); g.fill();
    g.fillStyle = C.coralDark; g.beginPath(); g.arc(18.5, -42, 5, 0.2, Math.PI * 1.1); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(17.5, -43.5, 1.6, 5, 0, 0, TAU); g.fill();
    g.fillStyle = C.paper2; g.beginPath(); g.arc(15, -46.5, 1.4, 0, TAU); g.fill();
    line(g, [[29, -30], [24, -28.5], [17, -28]], C.ink, 1, 0.75);
    g.fillStyle = C.ink; g.beginPath(); g.arc(28, -36, 0.8, 0, TAU); g.fill();
  }),
  frogLeap: k => sprite(124, 44, 0.52, 0.6, k, 22, (g, R) => {
    const skin = C.moss, back = C.mossDark;
    for (const off of [3, 0]) {
      const c = off ? back : skin;
      g.beginPath(); curve(g, ribbon([[-14, -2 + off], [-34, 3 + off], [-52, 1 + off], [-60, -2 + off]], 9, 3.5), true); g.fillStyle = c; g.fill();
    }
    g.fillStyle = C.coral;
    for (const [x, y] of [[-61, -3], [-62, 0], [-60, 2.5]]) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    const body = [[-22, -4], [-16, -12], [0, -16], [16, -16], [27, -11], [31, -5], [25, 1], [8, 4], [-10, 4], [-20, 1]];
    blob(g, body, skin, R, { grain: 0.05, shade: { dx: 0, dy: 3, color: back } });
    blob(g, [[-14, 2], [6, 3.5], [24, 0], [16, -2], [-4, -1]], C.paper, R, { grain: 0 });
    line(g, [[-18, -4], [0, -7], [14, -7]], C.blue, 1, 0.8);
    g.beginPath(); curve(g, ribbon([[16, 1], [26, 7], [34, 10]], 4.5, 2.4), true); g.fillStyle = skin; g.fill();
    g.fillStyle = C.coral; for (const [x, y] of [[35, 10], [33, 12], [36, 8]]) { g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    g.fillStyle = skin; g.beginPath(); g.arc(18, -14, 7.5, 0, TAU); g.fill();
    g.fillStyle = C.coral; g.beginPath(); g.arc(18.5, -14.5, 5.8, 0, TAU); g.fill();
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(18.5, -14.5, 1.4, 4.2, 0, 0, TAU); g.fill();
  }),
  frogLid: k => sprite(22, 20, 0.5, 0.02, k, 23, (g, R) => {
    blob(g, ellipsePts(0, 9, 9.4, 9.4, 20, Math.PI, TAU).concat([[9.4, 9], [-9.4, 9]]), C.moss, R, { grain: 0 });
    blob(g, ellipsePts(0, 9, 9.4, 9.4, 20, 0, Math.PI), C.moss, R, { grain: 0 });
    line(g, [[-8, 17], [0, 18.6], [8, 17]], C.mossDark, 1.2);
  }),
  frogThroat: k => sprite(22, 14, 0.5, 0.5, k, 24, (g, R) => { blob(g, ellipsePts(0, 0, 8.5, 5, 16), C.paper2, R, { grain: 0, shade: { dx: 0, dy: -1.5, color: C.paperDim } }); }),

  // ---- water lily ----
  petal: (k, front, seed) => sprite(26, 60, 0.5, 0.95, k, seed, (g, R) => {
    const pts = [[0, 0], [-7.5, -12], [-10, -28], [-6.5, -45], [0, -55], [6.5, -45], [10, -28], [7.5, -12]];
    blob(g, pts, front ? C.paper2 : C.paperDim, R, {
      grain: 0.03, shade: { dx: 2, dy: 0, color: front ? C.paperDim : mix(C.paperDim, C.blueMid, 0.3) },
      fn: b => { const gr = g.createLinearGradient(0, -56, 0, -30); gr.addColorStop(0, rgba(C.coral, 0.55)); gr.addColorStop(1, rgba(C.coral, 0)); g.fillStyle = gr; g.fillRect(b.x, b.y, b.w, b.h); },
    });
    line(g, [[0, -3], [0.5, -28], [0, -50]], rgba(C.paperDim, 1), 0.9, 0.8);
  }),
  lilyHeart: k => sprite(34, 26, 0.5, 0.62, k, 31, (g, R) => {
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (1.08 + i / 14 * 0.84), x = Math.cos(a) * 9, y = Math.sin(a) * 9;
      line(g, [[x * 0.4, -1], [x, y - 1]], i % 2 ? C.pollen : C.pollenDark, 1.6);
    }
    blob(g, ellipsePts(0, 0, 8.5, 4.2, 16), C.pollen, R, { grain: 0.06, shade: { dx: 0, dy: -1.4, color: C.pollenDark } });
  }),

  // ---- dragonfly (seen from above, facing left; origin at the thorax) ----
  dragonBody: k => sprite(90, 22, 0.3, 0.5, k, 41, (g, R) => {
    const ab = []; for (let i = 0; i <= 10; i++) ab.push([6 + i * 5.2, Math.sin(i * 0.4) * 0.6]);
    blob(g, ribbon(ab, 5, 2.4), C.coral, R, { grain: 0.04, shade: { dx: 0, dy: -1.2, color: C.coralDark } });
    for (let i = 1; i < 10; i++) { const p = along(ab, i / 10); line(g, [[p[0], p[1] - 2.6], [p[0], p[1] + 2.6]], C.ink, 1, 0.75); }
    line(g, [[57, 0], [61, -1.8]], C.ink, 0.9); line(g, [[57, 0], [61, 1.8]], C.ink, 0.9);
    blob(g, ellipsePts(0, 0, 8, 5.2, 16), C.jungle, R, { grain: 0.04, light: { dx: 0, dy: 1.4, color: C.jungleLite } });
    line(g, [[-5, -2], [5, -2.5]], C.pollen, 1, 0.9); line(g, [[-5, 2], [5, 2.5]], C.pollen, 1, 0.9);
    g.fillStyle = C.blueInk; g.beginPath(); g.ellipse(-11, -3, 4, 3.4, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-11, 3, 4, 3.4, 0, 0, TAU); g.fill();
    g.fillStyle = C.blue; g.beginPath(); g.arc(-12, -4, 1.3, 0, TAU); g.fill(); g.beginPath(); g.arc(-12, 2, 1.3, 0, TAU); g.fill();
  }),
  wing: (k, hind) => sprite(18, 52, 0.5, 0.97, k, hind ? 43 : 42, (g, R) => {
    const wd = hind ? 6.5 : 5.2;
    const pts = [[-1.6, 0], [-wd * 0.8, -10], [-wd, -30], [-wd * 0.6, -45], [0, -48], [wd * 0.6, -43], [wd * 0.8, -26], [wd * 0.5, -8], [1.6, 0]];
    g.beginPath(); curve(g, pts, true); g.fillStyle = rgba(C.blue, 0.42); g.fill();
    g.save(); g.clip();
    g.fillStyle = rgba(C.paper2, 0.25); g.fillRect(-wd, -48, wd, 48);
    g.strokeStyle = rgba(C.ink, 0.28); g.lineWidth = 0.45;
    for (let y = -4; y > -46; y -= 3.2) { g.beginPath(); g.moveTo(-wd, y + 1); g.lineTo(wd, y - 1); g.stroke(); }
    g.restore();
    line(g, [[-wd * 0.55, -2], [-wd * 0.75, -26], [-wd * 0.3, -46]], rgba(C.ink, 0.6), 0.7);
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(-wd * 0.5, -40, 1, 2.4, 0.2, 0, TAU); g.fill();
    g.beginPath(); curve(g, pts, true); g.strokeStyle = rgba(C.blueInk, 0.6); g.lineWidth = 0.6; g.stroke();
  }),

  // ---- firefly ----
  fireflyBody: k => sprite(18, 28, 0.5, 0.45, k, 51, (g, R) => {
    blob(g, ellipsePts(0, 7, 4.2, 6, 14), C.pollen, R, { grain: 0 });
    g.fillStyle = C.paper2; g.beginPath(); g.ellipse(0, 9, 2.4, 3.4, 0, 0, TAU); g.fill();
    blob(g, [[-4.6, -3], [0, -4], [4.6, -3], [4, 6], [0, 4], [-4, 6]], C.ink, R, { grain: 0 });
    line(g, [[0, -3.5], [0, 5]], C.jungleLite, 0.6);
    blob(g, ellipsePts(0, -6, 4, 2.8, 14), C.coral, R, { grain: 0 });
    g.fillStyle = C.ink; g.beginPath(); g.arc(0, -6, 1.2, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -9.2, 1.6, 0, TAU); g.fill();
    line(g, [[-1, -10], [-4, -13]], C.ink, 0.6); line(g, [[1, -10], [4, -13]], C.ink, 0.6);
  }),
  glow: k => {
    const c = paint(64, 64, Math.min(k, 2), g => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,246,190,1)'); gr.addColorStop(0.12, 'rgba(240,228,140,0.85)');
      gr.addColorStop(0.4, 'rgba(210,198,110,0.28)'); gr.addColorStop(1, 'rgba(210,198,110,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    return { canvas: c, w: 64, h: 64, ax: 0.5, ay: 0.5 };
  },
  rays: k => {
    const c = paint(64, 64, Math.min(k, 2), g => {
      g.translate(32, 32);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, r0 = 9, r1 = i % 2 ? 22 : 29;
        g.strokeStyle = 'rgba(240,228,150,0.8)'; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
    });
    return { canvas: c, w: 64, h: 64, ax: 0.5, ay: 0.5 };
  },
  ring: k => sprite(60, 22, 0.5, 0.5, k, 61, (g) => {
    g.strokeStyle = rgba(C.paper, 0.75); g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(0, 0, 27, 8.5, 0, 0, TAU); g.stroke();
  }),
};

// ---- 03_scene.js ----
// =====================================================================
// The layered pond in three.js: an orthographic camera in screen pixels,
// painted planes in depth order, a water shader, a paper grain overlay,
// and the five subjects with idle, action, failure and hint animation.
// =====================================================================
let THREE = null;

const SPRITE_VERT = `
uniform float uTime, uSway, uSwayF, uSwayP, uSwayH;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float w = clamp(length(p.xy) / uSwayH, 0.0, 1.0); w *= w;
  p.x += sin(uTime * uSwayF + uSwayP) * uSway * w;
  p.y += sin(uTime * uSwayF * 0.7 + uSwayP + 1.3) * uSway * 0.3 * w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SPRITE_FRAG = `
uniform sampler2D map;
uniform float uOpacity, uTintAmt, uBright, uWave, uTime;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  uv.x += sin(uv.y * 38.0 + uTime * 2.2) * uWave;
  vec4 c = texture2D(map, uv);
  c.rgb = mix(c.rgb, uTint * c.a, uTintAmt);
  c.rgb *= uBright;
  gl_FragColor = c * uOpacity;
}`;

const WATER_VERT = `
varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = vec2(w.x, -w.y);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FRAG = `
uniform float uTime, uHz, uH, uS;
uniform vec3 uSun;
uniform vec4 uRip[8];
uniform vec3 cTop, cBot, cLine, cSun, cRing, cDark;
varying vec2 vP;
void main() {
  float x = vP.x, y = vP.y;
  float d = clamp((y - uHz) / max(1.0, uH - uHz), 0.0, 1.0);
  vec3 col = mix(cTop, cBot, smoothstep(0.0, 0.75, d));
  // the tree line's reflection, a dark band under the horizon
  col = mix(col, cDark, (1.0 - smoothstep(0.0, 0.16, d)) * 0.55);
  // drifting ripple lines, spaced by perspective
  float z = 1.0 / (d + 0.09);
  float wob = sin(x * 0.02 / (0.25 + d) / uS + uTime * 0.55 + z * 1.7) * 0.22;
  float band = fract(z * 1.35 + wob + uTime * 0.04);
  float ln = smoothstep(0.0, 0.03, band) * (1.0 - smoothstep(0.06, 0.12, band));
  col = mix(col, cLine, ln * 0.24 * (1.0 - d * 0.5));
  // the sun's broken reflection
  float sx = abs(x - uSun.x) / (uSun.y * (0.7 + d * 1.2));
  float dash = step(0.55, fract(z * 2.6 + sin(x * 0.06 / uS + uTime * 0.7) * 0.25));
  float sunR = (1.0 - smoothstep(0.35, 1.0, sx)) * dash * (1.0 - smoothstep(0.0, 0.42, d));
  col = mix(col, cSun, sunR * 0.45);
  // rings from things touching the water
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 2.4) continue;
    vec2 q = vec2(x - r.x, (y - r.y) * 3.1);
    float dist = length(q);
    float rad = (age * 46.0 + 8.0) * uS;
    float w1 = 1.0 - smoothstep(0.0, 1.7 * uS, abs(dist - rad));
    float w2 = 1.0 - smoothstep(0.0, 1.3 * uS, abs(dist - rad * 0.6));
    float f = 1.0 - age / 2.4;
    col = mix(col, cRing, clamp((w1 + w2 * 0.6) * f * f * r.w * 0.75, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const GRAIN_FRAG = `
uniform vec2 uRes;
uniform float uDpr, uWash;
uniform vec3 cInk, cPaper, cWash;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = floor(gl_FragCoord.xy / uDpr);
  float n = hash(p), m = hash(floor(p / 4.0) + 17.0);
  vec2 uv = gl_FragCoord.xy / uRes;
  float vig = smoothstep(0.55, 1.15, length((uv - 0.5) * vec2(1.0, 1.1)) * 1.45);
  float aInk = vig * 0.32 + step(0.993, n) * 0.22 + max(0.0, n - 0.6) * 0.07 + (m - 0.5) * 0.02;
  aInk = clamp(aInk, 0.0, 1.0);
  float aPap = step(n, 0.012) * 0.22 + max(0.0, 0.3 - n) * 0.09;
  vec3 rgb = cInk * aInk;
  float a = aInk;
  rgb = cPaper * aPap + rgb * (1.0 - aPap); a = aPap + a * (1.0 - aPap);
  rgb = cWash * uWash + rgb * (1.0 - uWash); a = uWash + a * (1.0 - uWash);
  gl_FragColor = vec4(rgb, a);
}`;

const at = (o, x, y) => { o.position.x = x; o.position.y = -y; };
const rotCW = (o, a) => { o.rotation.z = -a; };

function createView(renderer, time) {
  const V = { subjects: {}, disposables: [], ripples: [], ripIdx: 0 };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100);
  const world = new THREE.Group(); scene.add(world);
  V.scene = scene; V.camera = camera; V.world = world;
  const rip = []; for (let i = 0; i < 8; i++) rip.push(new THREE.Vector4(0, 0, -99, 0));
  V.rip = rip;

  function texture(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.premultiplyAlpha = true; t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    V.disposables.push(t);
    return t;
  }
  function spriteMesh(art, o) {
    o = o || {};
    const geo = new THREE.PlaneGeometry(art.w, art.h);
    geo.translate(art.w * (0.5 - art.ax), art.h * (art.ay - 0.5), 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: o.tex || texture(art.canvas) }, uTime: time,
        uOpacity: { value: o.opacity === undefined ? 1 : o.opacity }, uTint: { value: new THREE.Vector3(0, 0, 0) }, uTintAmt: { value: 0 },
        uBright: { value: 1 }, uWave: { value: o.wave || 0 },
        uSway: { value: o.sway || 0 }, uSwayF: { value: o.swayF || 0.9 }, uSwayP: { value: o.swayP || 0 }, uSwayH: { value: Math.max(art.w, art.h) },
      },
      vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG,
      transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
      blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = o.order || 0; m.frustumCulled = false;
    V.disposables.push(geo, mat);
    return m;
  }
  V.texture = texture; V.spriteMesh = spriteMesh;

  // ripple in the water shader at screen point (x, y)
  V.ripple = function (x, y, strength) {
    const r = rip[V.ripIdx++ % rip.length];
    r.set(x, y, time.value, strength === undefined ? 1 : strength);
  };

  V.build = function (L, dpr) {
    V.clear();
    V.L = L;
    const { W, H, s } = L;
    camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H; camera.updateProjectionMatrix();
    const kBg = Math.min(dpr, 1.6), kArt = clamp(s * dpr, 1, 3);
    V.k = kArt;
    // back plate
    const back = spriteMesh({ canvas: paintBack(L, kBg), w: W, h: H, ax: 0, ay: 0 }, { order: 0 });
    world.add(back);
    // water
    const wh = H - L.horizon + 4;
    const wgeo = new THREE.PlaneGeometry(W, wh); wgeo.translate(W / 2, -wh / 2, 0);
    const v3 = h => new THREE.Vector3(...vec3(h));
    const wmat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: time, uHz: { value: L.horizon }, uH: { value: H }, uS: { value: s }, uRip: { value: rip },
        uSun: { value: new THREE.Vector3(L.sun[0], L.sun[2] * 0.75, 0) },
        cTop: { value: v3(mix(C.jungleLite, C.jungle, 0.4)) }, cBot: { value: v3(mix(C.forest, C.ink, 0.35)) },
        cLine: { value: v3(C.mossDark) }, cSun: { value: v3(mix(C.pollen, C.coral, 0.3)) },
        cRing: { value: v3(C.paper) }, cDark: { value: v3(C.forest) },
      },
      vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthTest: false, depthWrite: false,
    });
    const water = new THREE.Mesh(wgeo, wmat); water.renderOrder = 5; water.frustumCulled = false;
    at(water, 0, L.horizon - 2); world.add(water);
    V.disposables.push(wgeo, wmat);

    // subjects
    const env = V.env;
    V.subjects = {
      frog: makeFrog(V, L, kArt, env),
      firefly: makeFirefly(V, L, kArt, env),
      heron: makeHeron(V, L, kArt, env),
      dragonfly: makeDragonfly(V, L, kArt, env),
      lily: makeLily(V, L, kArt, env),
    };
    const avoid = [];
    for (const id of SUBJECT_IDS) for (const c of V.subjects[id].hits()) avoid.push(c);
    avoid.push([L.padB[0], L.padB[1], 40 * s]);
    const decor = spriteMesh({ canvas: paintWaterDecor(L, kBg, avoid), w: W, h: H, ax: 0, ay: 0 }, { order: 8 });
    world.add(decor);
    // foreground foliage, shortened wherever it would cover a subject
    addFoliage(V, L, dpr, avoid);

    // grain and wash
    const ggeo = new THREE.PlaneGeometry(W, H); ggeo.translate(W / 2, -H / 2, 0);
    V.grainU = {
      uRes: { value: new THREE.Vector2(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()) },
      uDpr: { value: renderer.getPixelRatio() }, uWash: { value: V.washValue || 0 },
      cInk: { value: v3(C.ink) }, cPaper: { value: v3(C.paper2) }, cWash: { value: v3(C.ink) },
    };
    const gmat = new THREE.ShaderMaterial({
      uniforms: V.grainU, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: GRAIN_FRAG, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    });
    const grain = new THREE.Mesh(ggeo, gmat); grain.renderOrder = 100; grain.frustumCulled = false;
    scene.add(grain);
    V.grain = grain;
    V.disposables.push(ggeo, gmat);
  };
  V.setWash = function (a, color) {
    V.washValue = a;
    if (V.grainU) { V.grainU.uWash.value = a; if (color) V.grainU.cWash.value.set(...vec3(color)); }
  };
  V.clear = function () {
    for (const d of V.disposables) { try { d.dispose(); } catch (e) { } }
    V.disposables = [];
    while (world.children.length) world.remove(world.children[0]);
    if (V.grain) { scene.remove(V.grain); V.grain = null; }
    V.subjects = {};
  };
  V.update = function (dt) {
    for (const id of SUBJECT_IDS) if (V.subjects[id]) V.subjects[id].update(dt, time.value);
  };
  // the subject under a screen point, preferring the closest edge
  V.pick = function (x, y, slack) {
    let best = null, bd = 1e9;
    for (const id of SUBJECT_IDS) {
      const sub = V.subjects[id]; if (!sub) continue;
      for (const [cx, cy, r] of sub.hits()) {
        const d = Math.hypot(x - cx, y - cy) - r;
        if (d < bd) { bd = d; best = id; }
      }
    }
    return bd <= (slack || 0) ? best : null;
  };
  V.render = function () { renderer.render(scene, camera); };
  return V;
}

const FOLIAGE = L => {
  const { W, H, s, area, stage } = L, B = H - area.bottom * 0.3;
  return [
    { type: 'frond', x: -14, y: stage.y + 6, rot: 2.05, len: 180, col: [C.jungle, C.forest], sway: 4 },
    { type: 'frond', x: -8, y: stage.y - 34, rot: 2.55, len: 140, col: [C.forest, C.ink], sway: 3 },
    { type: 'blade', x: W + 14, y: stage.y + 34, rot: -1.62, len: 140, col: [C.jungle, C.forest], extra: { W: 27, curl: -0.12, veins: true, tears: 6 }, sway: 3 },
    { type: 'monstera', x: W + 20, y: stage.y + 80, rot: -1.2, len: 100, col: [C.forest, C.ink], sway: 2 },
    { type: 'arrow', x: -12, y: L.horizon + 64 * s, rot: 0.85, len: 84, col: [C.jungleLite, C.jungle], sway: 2 },
    { type: 'fern', x: -10, y: B, rot: 0.6, len: 160, col: [C.jungle, C.forest], sway: 3 },
    { type: 'fern', x: 28 * s, y: B + 14, rot: 0.18, len: 120, col: [C.jungleLite, C.jungle], sway: 3 },
    { type: 'arrow', x: 62 * s, y: B + 24, rot: -0.25, len: 110, col: [C.forest, C.ink], sway: 2 },
    { type: 'reeds', x: W - 20 * s, y: B + 14, rot: -0.08, len: 175, col: [C.forest, C.jungle], sway: 3 },
    { type: 'cattail', x: W - 36 * s, y: B + 24, rot: -0.16, len: 200, col: [C.forest, C.jungle], sway: 3 },
    { type: 'blade', x: W + 10, y: B - 12, rot: -0.78, len: 150, col: [C.jungle, C.forest], extra: { W: 22, curl: 0.12, veins: true }, sway: 3 },
    { type: 'fern', x: W + 8, y: B + 34, rot: -0.62, len: 125, col: [C.forest, C.ink], sway: 3 },
  ];
};
function addFoliage(V, L, dpr, avoid) {
  const s = L.s;
  FOLIAGE(L).forEach((f, i) => {
    let len = f.len * s;
    // shorten until the leaf's axis clears every tap area (with a margin)
    const dirx = Math.sin(f.rot), diry = -Math.cos(f.rot);
    for (let tries = 0; tries < 12; tries++) {
      let ok = true;
      for (let t = 0.2; t <= 1.001 && ok; t += 0.1) {
        const px = f.x + dirx * len * t, py = f.y + diry * len * t, half = len * 0.16 * Math.sin(Math.PI * t);
        for (const [cx, cy, r] of avoid) if (Math.hypot(px - cx, py - cy) < r + half + 6) { ok = false; break; }
      }
      if (ok) break;
      len *= 0.85;
    }
    if (len < 24 * s) return;
    const art = leafCanvas(f.type, f.len, clamp(Math.min(dpr, 2) * len / f.len, 0.4, 3), 100 + i, f.col, f.extra);
    const m = V.spriteMesh(art, { order: 70 + i, sway: f.sway, swayF: 0.6 + (i % 4) * 0.12, swayP: i * 1.7 });
    m.scale.setScalar(len / f.len);
    at(m, f.x, f.y); rotCW(m, f.rot);
    V.world.add(m);
  });
}

// ---------------------------------------------------------------------
// Subjects. Each returns { root, update(dt, t), activate(speed),
// fail(), hint(), reset(), hits(), hover(v) }. Durations are at speed 1.
// ---------------------------------------------------------------------
function subjectBase(V, mats) {
  const S = { act: null, fx: { fail: 0, hint: 0, hover: 0, failT: 0, hintT: 0 }, mats };
  S.collect = (...meshes) => { for (const m of meshes) S.mats.push(m.material); };
  S.start = function (dur, speed) {
    S.act = { p: 0, dur: dur / speed, fired: {} };
    return { dur: S.act.dur, lock: S.act.dur * 0.55 };
  };
  S.once = (key, p, at_, fn) => { if (p >= at_ && !S.act.fired[key]) { S.act.fired[key] = true; fn(); } };
  S.step = function (dt) {
    if (S.act && S.act.p >= 1) S.act = null;
    if (!S.act) return -1;
    S.act.p = Math.min(1, S.act.p + dt / S.act.dur);
    return S.act.p;
  };
  S.fail = () => { S.fx.failT = 0.55; };
  S.hint = () => { S.fx.hintT = 1.8; };
  S.hover = v => { S.fx.hover = v ? 1 : 0; };
  // shared effects: shake offset, tint, brightness
  S.effects = function (dt, t) {
    S.fx.failT = Math.max(0, S.fx.failT - dt / 1000);
    S.fx.hintT = Math.max(0, S.fx.hintT - dt / 1000);
    S.fx.hoverS = lerp(S.fx.hoverS || 0, S.fx.hover, 1 - Math.exp(-dt / 90));
    const f = S.fx.failT / 0.55;
    const hintP = S.fx.hintT > 0 ? 0.5 - 0.5 * Math.cos((1.8 - S.fx.hintT) / 0.6 * TAU) : 0;
    const bright = 1 + S.fx.hoverS * 0.1 + hintP * 0.4;
    const tintAmt = f * 0.45 + hintP * 0.18;
    const tint = f > 0 ? C.coral : C.paper2;
    for (const m of S.mats) {
      m.uniforms.uBright.value = bright;
      m.uniforms.uTintAmt.value = tintAmt;
      m.uniforms.uTint.value.set(...vec3(tint));
    }
    return f > 0 ? Math.sin(t * 52) * 4.5 * f : 0;
  };
  return S;
}

// ---- frog: jumps to the next pad and back ----
function makeFrog(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []);
  const home = L.frog, padB = L.padB;
  const padH = V.spriteMesh(ART.pad(k, 34, 11.5, C.mossDark, 71), { order: 20 });
  const padBm = V.spriteMesh(ART.pad(k, 30, 10, C.jungleLite, 72), { order: 20 });
  for (const [m, p] of [[padH, home], [padBm, padB]]) { m.scale.setScalar(s); at(m, p[0], p[1] + 2 * s); V.world.add(m); }
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const sit = V.spriteMesh(ART.frogSit(k), { order: 40 });
  const leap = V.spriteMesh(ART.frogLeap(k), { order: 40 });
  const throat = V.spriteMesh(ART.frogThroat(k), { order: 41 });
  const lid = V.spriteMesh(ART.frogLid(k), { order: 42 });
  at(leap, 0, -22); at(throat, 19, -19.5); at(lid, 17.5, -52.4);
  leap.visible = false; lid.scale.y = 0.001;
  g.add(sit, leap, throat, lid);
  S.collect(sit, leap, throat, lid, padH, padBm);
  let blinkAt = 2000, blinkT = 0, dipH = 0, dipB = 0;
  S.root = g;
  S.hits = () => [[home[0], home[1] - 18 * s, Math.max(40, 44 * s)]];
  S.activate = speed => {
    const r = S.start(1050, speed);
    env.sound('frog');
    return r;
  };
  S.reset = () => { S.act = null; place(0); };
  function place(p) {
    let x = home[0], y = home[1], rot = 0, face = 1, sx = 1, sy = 1, flying = false;
    const crouch = ease.out(seg(p, 0, 0.09)) * (1 - seg(p, 0.09, 0.14));
    sx += crouch * 0.06; sy -= crouch * 0.1;
    const hop = (a, b, t) => {
      const h = 46 * s + Math.abs(b[0] - a[0]) * 0.12;
      x = lerp(a[0], b[0], t); y = lerp(a[1], b[1], t) - h * 4 * t * (1 - t);
      const vx = b[0] - a[0], vy = (b[1] - a[1]) - h * 4 * (1 - 2 * t);
      flying = t > 0.04 && t < 0.96;
      return [vx, vy];
    };
    const j1 = seg(p, 0.09, 0.42), j2 = seg(p, 0.55, 0.88);
    if (p > 0.09 && p <= 0.42) { const [vx, vy] = hop(home, padB, ease.sine(j1) * 0.3 + j1 * 0.7); rot = clamp(Math.atan2(vy, vx), -0.6, 0.6); }
    else if (p > 0.42 && p <= 0.55) { x = padB[0]; y = padB[1]; const q = bump(p, 0.42, 0.52); sx += q * 0.07; sy -= q * 0.1; }
    else if (p > 0.55 && p <= 0.88) { face = -1; const [vx, vy] = hop(padB, home, ease.sine(j2) * 0.3 + j2 * 0.7); rot = -clamp(Math.atan2(vy, -vx), -0.6, 0.6); }
    else if (p > 0.88) { const q = bump(p, 0.88, 0.98); sx += q * 0.07; sy -= q * 0.1; face = p > 0.95 ? 1 : -1; }
    at(g, x, y); rotCW(g, rot);
    g.scale.set(s * sx * face, s * sy, 1);
    sit.visible = !flying; leap.visible = flying; throat.visible = !flying; lid.visible = !flying && lid.scale.y > 0.02;
    if (p > 0) {
      S.once('land1', p, 0.42, () => { env.ripple(padB[0], padB[1] + 3 * s, 0.9); env.sound('splash'); dipB = 1; });
      S.once('land2', p, 0.88, () => { env.ripple(home[0], home[1] + 3 * s, 0.9); env.sound('splash'); dipH = 1; });
    }
  }
  S.update = (dt, t) => {
    const p = S.step(dt);
    place(p < 0 ? 0 : p);
    // breathing and blinking
    const br = Math.max(0, Math.sin(t * 2.6));
    throat.scale.set(1 + br * 0.22, 1 + br * 0.32, 1);
    sit.scale.y = 1 + Math.sin(t * 2.6) * 0.012;
    blinkAt -= dt;
    if (blinkAt <= 0) { blinkT = 170; blinkAt = 2200 + Math.random() * 3200; }
    blinkT = Math.max(0, blinkT - dt);
    lid.scale.y = Math.max(0.001, Math.sin(Math.PI * (1 - blinkT / 170)) * (blinkT > 0 ? 1 : 0));
    lid.visible = sit.visible && lid.scale.y > 0.02;
    // pads dip when landed on, and drift a little
    dipH *= Math.exp(-dt / 260); dipB *= Math.exp(-dt / 260);
    at(padH, home[0], home[1] + 2 * s + dipH * 3 * s + Math.sin(t * 1.1) * 0.6 * s);
    at(padBm, padB[0], padB[1] + 2 * s + dipB * 3 * s + Math.sin(t * 1.3 + 1) * 0.6 * s);
    const shake = S.effects(dt, t);
    g.position.x += shake;
  };
  S.reset();
  return S;
}

// ---- firefly: drifts and glows; flashes twice ----
function makeFirefly(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), A = L.firefly;
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const glow = V.spriteMesh(ART.glow(k), { order: 60, add: true });
  const rays = V.spriteMesh(ART.rays(k), { order: 62, add: true, opacity: 0 });
  const body = V.spriteMesh(ART.fireflyBody(k), { order: 61 });
  g.add(glow, body, rays);
  S.collect(body);
  S.root = g;
  S.hits = () => [[A[0], A[1], Math.max(42, 48 * s)]];
  S.activate = speed => S.start(950, speed);
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    const ox = 9 * Math.sin(t * 0.7) + 3 * Math.sin(t * 1.9), oy = 6 * Math.sin(t * 0.9 + 1) + 2 * Math.sin(t * 2.3);
    const f1 = bump(q, 0.05, 0.38), f2 = bump(q, 0.46, 0.8), I = Math.max(f1, f2);
    if (p >= 0) { S.once('c1', p, 0.1, () => env.sound('firefly', 0)); S.once('c2', p, 0.5, () => env.sound('firefly', 1)); }
    const hop = q > 0 ? Math.sin(Math.PI * q) * 9 : 0;
    const shake = S.effects(dt, t);
    at(g, A[0] + ox * s + shake, A[1] + (oy - hop) * s);
    rotCW(body, Math.cos(t * 0.7) * 0.35 - 0.2);
    const idle = 0.5 + 0.18 * Math.sin(t * 1.7);
    glow.material.uniforms.uOpacity.value = idle + I * 0.9;
    glow.scale.setScalar(1.3 + idle * 0.3 + I * 1.5);
    rays.material.uniforms.uOpacity.value = I * 0.95;
    rays.scale.setScalar(1 + I * 0.7); rotCW(rays, t * 0.4);
    body.material.uniforms.uBright.value += I * 0.5;
  };
  return S;
}

// ---- heron: turns its head and lowers its beak ----
function makeHeron(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), F = L.heron;
  function rig(order, opts) {
    const root = new THREE.Group();
    const body = V.spriteMesh(ART.heronBody(k), Object.assign({ order }, opts));
    const neckP = new THREE.Group(), headP = new THREE.Group();
    const neck = V.spriteMesh(ART.heronNeck(k), Object.assign({ order: order + 1 }, opts));
    const head = V.spriteMesh(ART.heronHead(k), Object.assign({ order: order + 2 }, opts));
    at(neckP, -27, -150); at(headP, -8, -122);
    neckP.add(neck, headP); headP.add(head);
    root.add(neckP, body);
    return { root, body, neckP, headP, neck, head };
  }
  // the heron, and its reflection drawn upside down under the waterline
  const R0 = rig(30, {});
  const R1 = rig(10, { opacity: 0.2, wave: 0.012 });
  R0.root.scale.setScalar(s); R1.root.scale.set(s, -s * 0.55, 1);
  for (const m of [R1.body, R1.neck, R1.head]) { m.material.uniforms.uTint.value.set(...vec3(C.ink)); m.material.uniforms.uTintAmt.value = 0.55; }
  const ring = V.spriteMesh(ART.ring(k), { order: 21, opacity: 0.6 });
  ring.scale.setScalar(s); at(ring, F[0] + 1 * s, F[1]);
  V.world.add(R1.root, ring, R0.root);
  S.collect(R0.body, R0.neck, R0.head);
  S.root = R0.root;
  const hc = (x, y, r) => [F[0] + x * s, F[1] + y * s, Math.max(26, r * s)];
  S.hits = () => [hc(16, -132, 50), hc(-28, -205, 30), hc(-48, -270, 32), hc(2, -60, 22)];
  S.activate = speed => { const r = S.start(1150, speed); return r; };
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    if (p >= 0) S.once('call', p, 0.14, () => env.sound('heron'));
    const rise = ease.sine(seg(q, 0, 0.15)) * (1 - ease.sine(seg(q, 0.85, 1)));
    const turn = ease.inOut(seg(q, 0.12, 0.27)) * (1 - ease.inOut(seg(q, 0.78, 0.92)));
    const dip = ease.out(seg(q, 0.3, 0.52)) * (1 - ease.inOut(seg(q, 0.66, 0.84)));
    const shake = S.effects(dt, t);
    const nr = Math.sin(t * 0.6) * 0.03 + dip * 0.16 - rise * 0.03;
    const hr = Math.sin(t * 0.9 + 1) * 0.04 + dip * 0.62 - rise * 0.12;
    for (const R of [R0, R1]) {
      rotCW(R.neckP, nr); R.neckP.scale.set(1, 1 + rise * 0.07 - dip * 0.05, 1);
      rotCW(R.headP, hr); R.head.scale.x = 1 - 2 * turn;
      R.body.scale.y = 1 + Math.sin(t * 1.4) * 0.006;
    }
    at(R0.root, F[0] + shake, F[1]);
    at(R1.root, F[0] + shake, F[1] + 1);
  };
  return S;
}

// ---- dragonfly: takes off, loops, comes back to its leaf ----
function makeDragonfly(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), P = L.dragon;
  // the leaf it rests on grows from the left bank toward the perch
  const base0 = [L.area.left - 6, Math.max(L.horizon + 26 * s, P[1] + 70 * s)];
  const d0 = Math.hypot(P[0] - base0[0], P[1] - base0[1]);
  const leafLen = Math.min(d0 / 0.86, 190 * s), dist = leafLen * 0.86;
  const base = [P[0] - (P[0] - base0[0]) / d0 * dist, P[1] - (P[1] - base0[1]) / d0 * dist];
  const dx = P[0] - base[0], dy = P[1] - base[1], leafRot = Math.atan2(dx, -dy);
  const leafArt = leafCanvas('blade', 160, clamp((k / s) * leafLen / 160, 0.5, 3), 81, [C.moss, C.mossDark, rgba(C.paper, 0.45)], { W: 30, curl: 0.05, veins: true });
  const leaf = V.spriteMesh(leafArt, { order: 34 });
  leaf.scale.setScalar(leafLen / 160); at(leaf, base[0], base[1]); rotCW(leaf, leafRot);
  V.world.add(leaf);
  const g = new THREE.Group(); V.world.add(g);
  const body = V.spriteMesh(ART.dragonBody(k), { order: 51 });
  const wings = [];
  for (const [hind, x, up, a] of [[0, -2, 1, -0.16], [1, 4, 1, 0.22], [0, -2, -1, 0.16], [1, 4, -1, -0.22]]) {
    const piv = new THREE.Group(); at(piv, x, 0);
    const w = V.spriteMesh(ART.wing(k, hind), { order: 52 });
    w.scale.y = up; piv.add(w); rotCW(piv, a);
    g.add(piv); wings.push({ w, up, a, piv });
  }
  g.add(body);
  S.collect(body, ...wings.map(x => x.w), leaf);
  S.root = g;
  const restRot = leafRot - Math.PI / 2 + 0.1;
  let leafV = 0, leafA = 0, shiverAt = 2500, shiver = 0;
  const path = [[0, 0], [30, -30], [96, -40], [134, -6], [102, 30], [44, 34], [12, 14], [0, 0]];
  function pt(t) { // Catmull-Rom along the loop
    const n = path.length - 1, f = clamp(t, 0, 0.9999) * n, i = Math.floor(f), u = f - i;
    const p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(n, i + 2)];
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
    return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
  }
  S.hits = () => [[P[0] + 6 * s, P[1], Math.max(42, 46 * s)]];
  S.activate = speed => { const r = S.start(1200, speed); env.sound('dragonfly', r.dur); return r; };
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    // the leaf is a damped spring, kicked at take-off and landing
    for (let r = dt; r > 0; r -= 8) { const h = Math.min(8, r); leafV += (-leafA * 0.0009 - leafV * 0.012) * h; leafA += leafV * h; }
    leafA = clamp(leafA, -0.25, 0.25);
    rotCW(leaf, leafRot + leafA);
    if (p >= 0) { S.once('off', p, 0.08, () => { leafV += 0.0012; }); S.once('on', p, 0.86, () => { leafV += 0.001; }); }
    const fl = seg(q, 0.08, 0.86);
    let x = P[0], y = P[1], rot = restRot, flap = 0;
    // perch follows the leaf's bend
    const lb = leafA * dist; x += Math.cos(leafRot) * lb; y += Math.sin(leafRot) * lb;
    if (q > 0.08 && q < 0.86) {
      const e = ease.inOut(fl), a = pt(e), b = pt(Math.min(1, e + 0.02));
      x += a[0] * s; y += a[1] * s;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI;
      const blend = Math.min(seg(fl, 0, 0.08), 1 - seg(fl, 0.92, 1));
      rot = lerp(restRot, ang, blend);
      flap = 1;
    } else if (q > 0 && q <= 0.08) flap = seg(q, 0, 0.08);
    else if (q >= 0.86 && q < 1) flap = 1 - seg(q, 0.86, 1);
    shiverAt -= dt;
    if (shiverAt <= 0 && !S.act) { shiver = 320; shiverAt = 2500 + Math.random() * 3500; }
    shiver = Math.max(0, shiver - dt);
    const amp = Math.max(flap, shiver > 0 ? 0.35 : 0);
    for (const w of wings) {
      w.w.scale.y = w.up * (1 - amp * 0.72 * Math.abs(Math.sin(t * 48 + (w.a > 0 ? 0.6 : 0))));
      rotCW(w.piv, w.a + Math.sin(t * 30) * 0.08 * amp);
    }
    const shake = S.effects(dt, t);
    at(g, x + shake, y - flap * 2 * s); rotCW(g, rot);
    g.scale.setScalar(s * (1 + flap * 0.06));
  };
  return S;
}

// ---- water lily: opens, ripples, closes ----
function makeLily(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), F = L.lily;
  const pad = V.spriteMesh(ART.pad(k, 42, 14, C.jungleLite, 91), { order: 20 });
  pad.scale.setScalar(s); V.world.add(pad);
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const petals = [];
  const add = (spread, front, i) => {
    const piv = new THREE.Group();
    const m = V.spriteMesh(ART.petal(k, front, 200 + i), { order: front ? 33 : 31 });
    piv.add(m); at(piv, spread * 2, front ? 3 : 0); g.add(piv);
    petals.push({ piv, m, spread, front }); S.collect(m);
  };
  [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].forEach((sp, i) => add(sp, false, i));
  const heart = V.spriteMesh(ART.lilyHeart(k), { order: 32 }); g.add(heart); S.collect(heart, pad);
  [-0.8, -0.4, 0, 0.4, 0.8].forEach((sp, i) => add(sp, true, 10 + i));
  S.root = g;
  S.hits = () => [[F[0], F[1] - 14 * s, Math.max(42, 46 * s)]];
  S.activate = speed => { const r = S.start(1100, speed); env.sound('lily'); return r; };
  S.reset = () => { S.act = null; };
  const REST = 0.16;
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    if (p >= 0) { S.once('r1', p, 0.12, () => env.ripple(F[0], F[1] + 4 * s, 1)); S.once('r2', p, 0.34, () => env.ripple(F[0], F[1] + 4 * s, 0.6)); }
    const openA = ease.out(seg(q, 0, 0.42)) * (1 - ease.inOut(seg(q, 0.6, 1)));
    const open = REST + 0.015 * Math.sin(t * 1.3) + (1 - REST) * openA;
    for (const P of petals) {
      const a = P.spread * lerp(0.3, 1.62, open) * (P.front ? 0.92 : 1);
      rotCW(P.piv, a);
      const flat = lerp(1, P.front ? 0.6 : 0.72, open * (0.5 + 0.5 * Math.abs(P.spread)));
      P.piv.scale.set(P.front ? 0.92 : 1, (P.front ? 0.82 : 1) * flat, 1);
    }
    heart.scale.setScalar(lerp(0.55, 1.15, open)); at(heart, 0, -2 - open * 2);
    const shake = S.effects(dt, t);
    const bob = Math.sin(t * 1.1) * 1.1 * s;
    at(g, F[0] + shake, F[1] + bob); rotCW(g, Math.sin(t * 0.8) * 0.02);
    at(pad, F[0] + shake * 0.5, F[1] + 5 * s + bob * 0.6);
  };
  return S;
}

// ---- 04_audio.js ----
// =====================================================================
// Procedural sound. A pond at dusk (water, insects, the odd drop), a
// generative song underneath (see MUSIC below), and a voice for each
// subject. Each subject keeps one pitch so the ear can help the eye
// remember; the song only ever moves between keys that contain those
// five pitches, so taps always land in tune.
// =====================================================================
function createAudio() {
  const A = { ok: false, muted: false };
  let ac, master, bus, wet, nb, amb, bedGain, nextDrop = 0, nextChirp = 0, duck = 1;
  // D major pentatonic, one pitch per subject
  const PITCH = { frog: 146.83, lily: 220.0, heron: 329.63, dragonfly: 493.88, firefly: 739.99 };

  A.unlock = function () {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = A.muted ? 0 : 0.75;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
        master.connect(comp); comp.connect(ac.destination);
        bus = ac.createGain(); bus.connect(master);
        const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const conv = ac.createConvolver(); conv.buffer = ir;
        wet = ac.createGain(); wet.gain.value = 0.32; wet.connect(conv); conv.connect(master);
        nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const nd = nb.getChannelData(0); let last = 0;
        for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; nd[i] = w * 0.6 + last * 6; }
        // ambience: low water wash with a slow swell, and a faint insect shimmer
        amb = ac.createGain(); amb.gain.value = 0; amb.connect(master);
        const water = loopNoise('lowpass', 380, 0.7, 0.16, amb);
        const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.07; lfo.connect(lg); lg.connect(water.g.gain); lfo.start();
        const ins = loopNoise('bandpass', 6200, 9, 0.012, amb);
        const am = ac.createOscillator(), ag = ac.createGain(); am.frequency.value = 23; ag.gain.value = 0.01; am.connect(ag); ag.connect(ins.g.gain); am.start();
        bedGain = ac.createGain(); bedGain.gain.value = 0; bedGain.connect(bus);
        try { musicInit(); } catch (e) { M.off = true; } // the song is optional; the voices are not
        amb.gain.setTargetAtTime(0.5, ac.currentTime, 1.5); // sits under the song
        A.ok = true;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { A.ok = false; }
  };
  function loopNoise(type, f, q, gain, dest) {
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ac.createGain(); g.gain.value = gain;
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(0, Math.random());
    return { s, fl, g };
  }
  A.setMuted = function (m) {
    A.muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.75, ac.currentTime, 0.05);
  };
  A.close = function () { try { if (ac) ac.close(); } catch (e) { } };

  // ---- building blocks ----
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function out(node, dry, rev, pan, dest) {
    let n = node;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
    const g = ac.createGain(); g.gain.value = dry; n.connect(g); g.connect(dest || bus);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r); r.connect(wet); }
  }
  function tone(f, dur, o) {
    o = o || {};
    if (!A.ok) return;
    const t = ac.currentTime + (o.delay || 0);
    const osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.vib) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = o.vib; vg.gain.value = o.vibAmt || f * 0.02; v.connect(vg); vg.connect(osc.frequency); v.start(t); v.stop(t + dur + 0.1); }
    let n = osc;
    if (o.filter) { const fl = ac.createBiquadFilter(); fl.type = o.filter; fl.frequency.value = o.ff || 1200; fl.Q.value = o.fq || 1; osc.connect(fl); n = fl; }
    const g = ac.createGain(); env(g, t, o.a || 0.008, o.vol || 0.1, dur); n.connect(g);
    out(g, 1, o.rev === undefined ? 0.35 : o.rev, o.pan, o.dest);
    osc.start(t); osc.stop(t + (o.a || 0.008) + dur + 0.05);
  }
  function noise(dur, o) {
    if (!A.ok) return;
    const t = ac.currentTime + (o.delay || 0);
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f, t); fl.Q.value = o.q || 1;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const g = ac.createGain(); env(g, t, o.a || 0.006, o.vol || 0.05, dur);
    s.connect(fl); fl.connect(g); out(g, 1, o.rev === undefined ? 0.25 : o.rev, o.pan);
    if (o.am) { const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.value = o.am; mg.gain.value = (o.vol || 0.05) * 0.9; m.connect(mg); mg.connect(g.gain); m.start(t); m.stop(t + dur + 0.1); }
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  // a soft plucked bar: the subject's pitch, quietly under its voice
  function pluck(f, vol, delay, dest) {
    tone(f, 0.9, { type: 'sine', vol, delay, rev: 0.5, dest });
    tone(f * 2.76, 0.18, { type: 'sine', vol: vol * 0.25, delay, rev: 0.3, dest });
  }

  // ---- subject voices ----
  A.subject = function (id, arg) {
    if (!A.ok) return;
    duck = 0.35;
    const P = PITCH[id];
    if (id === 'frog') {
      // a short throaty "rrrup": a buzzy low note through a nasal formant, pulsed
      tone(P * 0.75, 0.26, { type: 'sawtooth', f2: P * 0.92, vol: 0.07, filter: 'bandpass', ff: 640, fq: 3, rev: 0.15, pan: -0.4 });
      noise(0.24, { f: 520, q: 4, vol: 0.035, am: 34, pan: -0.4 });
      pluck(P, 0.06, 0.02);
    } else if (id === 'splash') {
      noise(0.18, { type: 'bandpass', f: 1800, f2: 500, q: 1.2, vol: 0.06, rev: 0.4 });
      tone(380, 0.12, { f2: 900, vol: 0.03, glide: 0.08, rev: 0.4 });
    } else if (id === 'firefly') {
      const f = P * (arg ? 1.335 : 1);
      tone(f, 0.7, { vol: 0.05, rev: 0.6, pan: 0.05 });
      tone(f * 2.01, 0.35, { vol: 0.018, rev: 0.6 });
      tone(f * 3.98, 0.15, { vol: 0.008, rev: 0.6 });
    } else if (id === 'heron') {
      // a soft, hoarse two-note call
      tone(P * 1.6, 0.18, { type: 'triangle', f2: P * 1.25, vol: 0.05, filter: 'bandpass', ff: 900, fq: 2, vib: 32, vibAmt: 25, rev: 0.45, pan: 0.4 });
      tone(P * 1.45, 0.22, { type: 'triangle', f2: P * 1.1, vol: 0.04, filter: 'bandpass', ff: 820, fq: 2, vib: 30, vibAmt: 22, delay: 0.2, rev: 0.5, pan: 0.4 });
      pluck(P, 0.05, 0.05);
    } else if (id === 'dragonfly') {
      const d = clamp((arg || 900) / 1000, 0.3, 1.2);
      noise(d * 0.85, { f: 2600, q: 2.5, vol: 0.028, am: 42, a: 0.05, pan: -0.3 });
      noise(d * 0.6, { f: 900, q: 1.4, vol: 0.02, am: 42, a: 0.05, pan: -0.3 });
      pluck(P, 0.045, 0.02);
    } else if (id === 'lily') {
      tone(P * 1.4, 0.3, { f2: P * 2.2, glide: 0.2, vol: 0.05, rev: 0.5 });
      noise(0.5, { type: 'lowpass', f: 900, f2: 300, vol: 0.04, a: 0.05, rev: 0.5 });
      pluck(P, 0.06, 0.04);
    }
  };
  A.confirm = function (step) { if (A.ok) tone(1318.5 + step * 30, 0.08, { vol: 0.02, rev: 0.25, delay: 0.05 }); };
  A.wrong = function () {
    if (!A.ok) return;
    tone(155, 0.5, { type: 'triangle', vol: 0.08, f2: 120, rev: 0.4 });
    tone(164, 0.5, { type: 'triangle', vol: 0.06, f2: 126, rev: 0.4 });
    noise(0.35, { type: 'lowpass', f: 700, f2: 200, vol: 0.06, rev: 0.4 });
  };
  A.round = function () {
    if (!A.ok) return;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => pluck(f, 0.045, i * 0.09));
  };
  A.start = function () { if (A.ok) [293.66, 440, 587.33].forEach((f, i) => pluck(f, 0.05, i * 0.12)); };
  A.over = function (best) {
    if (!A.ok) return;
    const seq = best ? [440, 587.33, 739.99, 880, 1174.66] : [587.33, 493.88, 440, 369.99];
    seq.forEach((f, i) => pluck(f, 0.05, 0.1 + i * 0.16));
  };
  A.tap = function () { if (A.ok) tone(990, 0.05, { vol: 0.02, rev: 0.2 }); };

  // ---- the living pond: called every frame ----
  A.tick = function (dtMs) {
    if (!A.ok) return;
    const now = ac.currentTime;
    if (A.muted) { M.next = Math.max(M.next, now + 0.05); return; }
    duck = Math.min(1, duck + dtMs / 1400);
    bedGain.gain.setTargetAtTime(PHASE_GAIN[M.phase] * (0.55 + 0.45 * duck), now, 0.12);
    if (!M.off) { try { schedule(now); } catch (e) { M.off = true; } }
    if (now >= nextDrop) {
      const f = 700 + Math.random() * 900;
      tone(f, 0.09, { f2: f * 1.9, glide: 0.06, vol: 0.012 + Math.random() * 0.01, rev: 0.5, pan: Math.random() * 2 - 1 });
      nextDrop = now + 2.5 + Math.random() * 5;
    }
    if (now >= nextChirp) {
      const pan = Math.random() * 1.6 - 0.8, n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) tone(4300 + Math.random() * 200, 0.03, { vol: 0.005, delay: i * 0.07, rev: 0.3, pan });
      nextChirp = now + 3 + Math.random() * 6;
    }
  };

  // =====================================================================
  // MUSIC. A small generative band: soft pad, bass, a marimba-like arp,
  // a hummable lead with a tempo-synced echo, and light percussion.
  // The song is built from 8-bar sections. Each section draws a new chord
  // progression, a new two-bar hook (rhythm + melodic contour) and its
  // answer, new arp/bass/drum patterns and a lead timbre, and may move to
  // a related key (D, G or A major: all three hold the subjects' D
  // pentatonic). Within a section the hook repeats, re-fitted to each
  // chord, so it sticks; across sections everything turns over, so it
  // never loops. Tempo and density climb with the level. During the
  // demonstration the band drops to pad, bass and pulse so the subjects'
  // voices stay clear; on the player's turn it comes back in full.
  // =====================================================================
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const KEYS = [0, 5, -5];                       // D, G, A major around D3
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const PROGS = [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 2, 5], [1, 4, 0, 5], [0, 3, 5, 4], [5, 4, 3, 4], [0, 2, 3, 4], [3, 0, 4, 5], [0, 4, 3, 3]];
  const HOOKS = [
    'x..x..x.x.x.....x..x..x.x.......', 'x.x.x...x..x....x.x.x...x.x.x...',
    '..x.x.x.x...x.....x.x.x.x...x...', 'x...x.x...x.x...x...x.x...x.....',
    'x..x..x...x.x.x.x..x..x...x.....', 'x.xx..x.x.xx....x.xx..x.x...x...',
    'x.....x.x.x.x...x.....x.x.......', '..x..x..x.x.x...x..x..x.x.x.....',
  ];
  const ARPS = [[0, 1, 2, 3], [0, 2, 1, 2], [3, 2, 1, 2], [0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 3, 2], [0, 1, 3, 1, 2, 1, 3, 1]];
  const BASSES = ['R..R..R...R.F...', 'R...R.F.R...O.F.', 'R.....RR..R.F.R.', 'R..O..R..F..R.F.', 'R.R...R.R...F.O.', 'R..R..O.R..R..F.'];
  const KICKS = ['x.......x.......', 'x.....x...x.....', 'x...x...x...x...', 'x..x....x.x.....'];
  const LEADS = ['triangle', 'square', 'bell', 'sawtooth'];
  // how loud the band sits in each phase of the game
  const PHASE_GAIN = { intro: 0.85, watch: 0.42, play: 0.9, win: 1, miss: 0.5, over: 0.6 };
  const M = { bpm: 92, target: 92, step: 0, bar: 0, next: 0, sec: null, phase: 'intro', level: 1, fresh: false };
  let mBus, echo, echoFb, keyIx = 0;

  function musicInit() {
    mBus = ac.createGain(); mBus.gain.value = 1.7; mBus.connect(bedGain);
    // a tempo-synced echo for the lead: dotted eighth, darkened each repeat
    echo = ac.createDelay(1.5); echoFb = ac.createGain(); echoFb.gain.value = 0.32;
    const tone_ = ac.createBiquadFilter(); tone_.type = 'lowpass'; tone_.frequency.value = 2400;
    const echoOut = ac.createGain(); echoOut.gain.value = 0.45;
    echo.connect(tone_); tone_.connect(echoFb); echoFb.connect(echo); tone_.connect(echoOut); echoOut.connect(mBus);
    M.next = ac.currentTime + 0.1; M.step = 0; M.bar = 0;
    newSection(true);
  }
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const sd = () => 60 / M.bpm / 4;                // one sixteenth, seconds
  function degMidi(d, oct) {                      // scale degree -> MIDI in the current key
    const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7;
    return 50 + M.sec.key + 12 * (oct + o) + SCALE[i];
  }
  // a hook: a two-bar rhythm and a contour. The contour moves in gestures:
  // runs of steps in one direction, the odd leap answered by a step back,
  // at most one repeated note, so it sings rather than wanders.
  function makeHook() {
    const rh = pick(HOOKS), on = [], steps = [];
    for (let i = 0; i < 32; i++) if (rh[i] === 'x') on.push(i);
    let dir = Math.random() < 0.5 ? 1 : -1, back = 0, rep = false;
    for (let i = 0; i < on.length; i++) {
      let st;
      if (i === 0) st = 0;
      else if (back) { st = back; back = 0; }
      else {
        const r = Math.random();
        if (r < 0.16) { st = dir * pick([2, 3]); back = -dir; }
        else if (r < 0.3 && !rep) st = 0;
        else st = dir * (Math.random() < 0.78 ? 1 : 2);
        if (Math.random() < 0.28) dir = -dir;
      }
      rep = st === 0 && i > 0; steps.push(st);
    }
    return { on, steps };
  }
  const isTone = (d, r) => { const k = (((d - r) % 7) + 7) % 7; return k === 0 || k === 2 || k === 4; };
  // fit a hook to two bars of chords: strong beats land on chord tones,
  // nudged in the direction the line was already moving
  function realize(h, chords, start, cadence) {
    let d = start; const out = [];
    h.on.forEach((st, i) => {
      const step = h.steps[i]; d += step;
      if (d > 13) d -= 2 * (d - 13); if (d < 5) d += 2 * (5 - d);
      const c = chords[st >> 4];
      if (st % 8 === 0 && !isTone(d, c)) d += (step < 0 ? -1 : 1);
      if (d > 13 || d < 5) d = nearestTone(d, [c]);
      const nx = i + 1 < h.on.length ? h.on[i + 1] : 32;
      out.push({ st, d, len: nx - st });
    });
    if (cadence && out.length) { const l = out[out.length - 1]; l.d = nearestTone(l.d, [chords[1]]); l.len = Math.max(l.len, 6); }
    return out;
  }
  function nearestTone(d, chordRoots) {
    let best = d, bd = 99;
    for (const r of chordRoots) for (let o = -14; o <= 21; o += 7) for (const k of [0, 2, 4]) {
      const t = r + k + o; if (Math.abs(t - d) < bd) { bd = Math.abs(t - d); best = t; }
    }
    return best;
  }
  function newSection(first) {
    if (!first && Math.random() < 0.4) keyIx = (keyIx + 1 + Math.floor(Math.random() * 2)) % KEYS.length;
    const sec = {
      key: first ? 0 : KEYS[keyIx], prog: pick(PROGS), arp: pick(ARPS), bass: pick(BASSES), kick: pick(KICKS),
      lead: pick(LEADS), arpOct: Math.random() < 0.5 ? 0 : 1, hookA: makeHook(), hookB: makeHook(), notes: [],
      swing: Math.random() < 0.5 ? 0.14 : 0.04, leadRest: Math.random() < 0.25,
    };
    M.sec = sec;
    // the 8-bar melody: A, A (on new chords), A, then the answer B
    const ch = b => sec.prog[b % 4];
    let start = 7 + sec.prog[0] % 7 + pick([0, 2, 4]); if (start > 12) start -= 7;
    for (let p = 0; p < 4; p++) {
      const chords = [ch(p * 2), ch(p * 2 + 1)];
      const ph = realize(p === 3 ? sec.hookB : sec.hookA, chords, start, p === 3);
      ph.forEach(n => sec.notes.push({ st: p * 32 + n.st, d: n.d, len: n.len }));
    }
  }
  // how full the band is: grows with the level, thins while watching
  function layers() {
    const L = M.level, ph = M.phase;
    const watch = ph === 'watch' || ph === 'miss';
    return {
      pad: true,
      bass: ph !== 'over' || M.bar % 2 === 0,
      kick: ph !== 'over',
      hat: L >= 2 || ph === 'intro',
      shaker: L >= 6 && !watch,
      clap: L >= 9 && !watch && ph !== 'over',
      arp: !watch,
      arp16: L >= 7 && !watch,
      lead: !watch && (ph === 'play' || ph === 'intro' || ph === 'win' || ph === 'over') && !M.sec.leadRest,
      double: L >= 10 && !watch,
    };
  }
  function schedule(now) {
    if (M.next < now - 0.3) M.next = now + 0.05;   // after a stall, rejoin rather than catch up
    while (M.next < now + 0.16) {
      playStep(M.step % 16, M.bar, M.next);
      M.next += sd(); M.step++;
      if (M.step % 16 === 0) onBar();
    }
  }
  function onBar() {
    M.bar++;
    M.bpm += (M.target - M.bpm) * 0.5;
    if (Math.abs(M.target - M.bpm) < 0.3) M.bpm = M.target;
    echo.delayTime.setTargetAtTime(Math.min(1.4, sd() * 3), ac.currentTime, 0.1);
    if (M.bar % 8 === 0 || (M.fresh && M.bar % 2 === 0)) { M.fresh = false; M.bar = 0; newSection(false); }
  }
  function playStep(st, bar, t) {
    const sec = M.sec, Ly = layers(), s16 = sd();
    const tt = t + (st % 2 ? s16 * sec.swing : 0);
    const root = sec.prog[bar % 4];
    if (st === 0 && Ly.pad) padChord(root, t, s16 * 16);
    if (Ly.kick && sec.kick[st] === 'x') kick(t, M.phase === 'watch' ? 0.7 : 1);
    if (Ly.hat && st % 4 === 2) hat(tt, 0.012, 7800);
    if (Ly.shaker && st % 2 === 1) hat(tt, st % 4 === 3 ? 0.006 : 0.004, 5200);
    if (Ly.clap && (st === 4 || st === 12)) clap(t);
    const b = sec.bass[st];
    if (Ly.bass && b !== '.') {
      const d = root + (b === 'F' ? 4 : b === 'O' ? 7 : 0);
      bassNote(mtof(degMidi(d, -1)), tt, s16 * (b === 'R' ? 2.6 : 1.8));
    }
    if (Ly.arp && (Ly.arp16 || st % 2 === 0)) {
      const i = Ly.arp16 ? st : st / 2, k = sec.arp[i % sec.arp.length];
      const d = root + [0, 2, 4, 7][k];
      arpNote(mtof(degMidi(d, sec.arpOct)), tt, Ly.arp16 ? 0.02 : 0.028, (i % 4 === 0) ? 1 : 0.7);
    }
    // fills: a rising run in the last half-bar before a new section
    if (st >= 8 && Ly.arp && ((M.fresh && bar % 2 === 1) || bar % 8 === 7)) arpNote(mtof(degMidi(root + (st - 8), 2)), tt, 0.02, 1);
    if (Ly.lead) {
      const n = sec.notes.find(n => n.st === (bar % 8) * 16 + st);
      if (n) {
        const f = mtof(degMidi(n.d, 1)), dur = Math.min(0.7, n.len * s16 * 0.92);
        leadNote(f, tt, dur, sec.lead, 0.045);
        if (Ly.double) leadNote(f * 2, tt, dur * 0.8, 'triangle', 0.009);
      }
    }
  }
  // ---- the band's instruments (all scheduled at an absolute time) ----
  function vca(t, a, peak, d, dest) {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest || mBus); return g;
  }
  function osc(type, f, t, end, dest, detune) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end); return o;
  }
  function kick(t, v) {
    const g = vca(t, 0.004, 0.1 * v, 0.2);
    const o = osc('sine', 130, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  }
  function hat(t, v, f) {
    const s = ac.createBufferSource(); s.buffer = nb;
    const fl = ac.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = f;
    const g = vca(t, 0.002, v, 0.045); s.connect(fl); fl.connect(g); s.start(t, Math.random()); s.stop(t + 0.08);
  }
  function clap(t) {
    const s = ac.createBufferSource(); s.buffer = nb;
    const fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1700; fl.Q.value = 1.4;
    const g = vca(t, 0.003, 0.03, 0.12); s.connect(fl); fl.connect(g);
    const r = ac.createGain(); r.gain.value = 0.5; g.connect(r); r.connect(wet);
    s.start(t, Math.random()); s.stop(t + 0.2);
  }
  function bassNote(f, t, d) {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2;
    fl.frequency.setValueAtTime(900, t); fl.frequency.exponentialRampToValueAtTime(220, t + d);
    const g = vca(t, 0.006, 0.05, d); fl.connect(g);
    osc('triangle', f, t, t + d + 0.05, fl); osc('sine', f, t, t + d + 0.05, g);
  }
  function arpNote(f, t, v, acc) {
    const g = vca(t, 0.003, v * acc, 0.32);
    osc('triangle', f, t, t + 0.4, g);
    const g2 = vca(t, 0.002, v * 0.35 * acc, 0.07); osc('sine', f * 4, t, t + 0.1, g2);
    const r = ac.createGain(); r.gain.value = 0.35; g.connect(r); r.connect(wet);
  }
  function padChord(rootDeg, t, len) {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 850; fl.Q.value = 0.5;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.014, t + Math.min(0.5, len * 0.3));
    g.gain.setTargetAtTime(0.0001, t + len * 0.85, len * 0.12);
    fl.connect(g); g.connect(mBus);
    const r = ac.createGain(); r.gain.value = 0.6; g.connect(r); r.connect(wet);
    for (const k of [0, 2, 4]) {
      const f = mtof(degMidi(rootDeg + k, 0));
      osc('sawtooth', f, t, t + len * 1.3, fl, -7); osc('sawtooth', f, t, t + len * 1.3, fl, 7);
    }
  }
  function leadNote(f, t, d, type, v) {
    const g = vca(t, 0.012, v, d);
    const e = ac.createGain(); e.gain.value = 0.6; g.connect(e); e.connect(echo);
    if (type === 'bell') {
      osc('sine', f, t, t + d + 0.1, g);
      const g2 = vca(t, 0.004, v * 0.4, d * 0.5); osc('sine', f * 3, t, t + d, g2);
      return;
    }
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 1.2;
    fl.frequency.setValueAtTime(type === 'triangle' ? 3200 : 2000, t);
    fl.frequency.exponentialRampToValueAtTime(type === 'triangle' ? 1600 : 900, t + d);
    fl.connect(g);
    const o = osc(type, f, t, t + d + 0.1, fl);
    if (d > 0.25) {                                // a little vibrato on held notes
      const lf = ac.createOscillator(), lg = ac.createGain(); lf.frequency.value = 5.5;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + d);
      lf.connect(lg); lg.connect(o.frequency); lf.start(t); lf.stop(t + d + 0.1);
    }
    if (type !== 'triangle') {
      const v2 = ac.createGain(); v2.gain.value = type === 'square' ? 0.55 : 0.45; // tame the brighter waves
      fl.disconnect(); fl.connect(v2); v2.connect(g);
    }
  }
  A._music = M; A._amb = () => amb; A._newSection = () => newSection(false); // for the offline render in dev/music.js
  // the director tells the band where the game is
  A.setPhase = function (phase, level) {
    const prev = M.phase;
    M.phase = phase; M.level = level || M.level;
    const lv = M.level;
    if (phase === 'intro') M.target = 92;
    else if (phase === 'over') M.target = 84;
    else M.target = Math.min(132, 96 + (lv - 1) * 3);
    // a won round turns the song over at the next phrase, with a run into it
    if (phase === 'win') M.fresh = true;
    if (phase === 'over' && prev !== 'over') M.fresh = true;
  };
  return A;
}

// ---- 05_ui.js ----
// =====================================================================
// Typography and the few controls, set like a printed poster: an
// editorial serif for the title and numerals, a quiet sans for labels.
// =====================================================================
const SERIF = "'DM Serif Display', 'Iowan Old Style', Georgia, serif";
const SANS = "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif";

const UI_CSS = `
.ram{position:absolute;inset:0;font-family:${SANS};color:${C.forest};-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.ram *{box-sizing:border-box}
.ram button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.ram-top{position:absolute;left:0;right:0;display:flex;align-items:flex-start;justify-content:space-between;padding:0 16px;transition:opacity .6s}
.ram-brand b{display:block;font-weight:600;font-size:10px;letter-spacing:.34em}
.ram-brand i{display:block;font-family:${SERIF};font-style:italic;font-size:13px;margin-top:3px;opacity:.8}
.ram-stats{display:flex;align-items:flex-start;gap:18px}
.ram-st{text-align:right;transition:opacity .5s}
.ram-st span{display:block;font-weight:600;font-size:9px;letter-spacing:.28em;opacity:.75}
.ram-st em{display:block;font-family:${SERIF};font-style:normal;font-size:24px;line-height:1.05;font-variant-numeric:lining-nums}
.ram-mute{width:36px;height:36px;margin:-6px -8px 0 -4px;display:flex;align-items:center;justify-content:center;border-radius:50%}
.ram-mute svg{width:18px;height:18px}
.ram-mute:focus-visible,.ram-btn:focus-visible{outline:2px solid ${C.pollen};outline-offset:3px}
.ram-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .8s,transform .9s cubic-bezier(.3,.7,.2,1)}
.ram-title .k{font-weight:600;font-size:10px;letter-spacing:.34em;margin-bottom:10px}
.ram-title h1{margin:0;font-family:${SERIF};font-weight:400;line-height:.92;letter-spacing:.02em;color:${C.forest}}
.ram-title h1 span{display:block}
.ram-title h1 .amp{font-style:italic;color:${C.coralDark}}
.ram-bottom{position:absolute;left:0;right:0;text-align:center;color:${C.paper};display:flex;flex-direction:column;align-items:center;gap:12px}
.ram-note{font-family:${SERIF};font-style:italic;font-size:18px;line-height:1.25;min-height:22px;transition:opacity .4s;text-shadow:0 1px 10px rgba(14,42,34,.6)}
.ram-note .tag{font-weight:700;color:${C.pollen};opacity:1}
.ram-pat{width:132px;height:2px;border-radius:2px;background:rgba(231,220,192,.18);overflow:hidden;transition:opacity .3s;margin-top:-4px}
.ram-pat i{display:block;height:100%;width:100%;background:${C.paper};transform-origin:left center}
.ram-pat.low i{background:${C.coral}}
.ram-note small{font-family:${SANS};font-style:normal;font-weight:600;font-size:10px;letter-spacing:.2em;opacity:.8}
.ram-phase{font-weight:600;font-size:12px;letter-spacing:.42em;padding-left:.42em;min-height:15px;text-shadow:0 1px 10px rgba(14,42,34,.7)}
.ram-phase.in{animation:ramIn .7s cubic-bezier(.2,.7,.2,1)}
@keyframes ramIn{from{opacity:0;transform:translateY(6px);letter-spacing:.6em}to{opacity:1;transform:none}}
.ram-dots{display:flex;gap:9px;min-height:12px;align-items:center;justify-content:center;flex-wrap:wrap;max-width:280px}
.ram-dot{width:9px;height:9px;border-radius:50%;border:1.4px solid rgba(231,220,192,.75);transition:background .2s,transform .25s,border-color .2s,box-shadow .3s}
.ram-dot.lit{background:${C.pollen};border-color:${C.pollen};transform:scale(1.35);box-shadow:0 0 10px rgba(210,198,110,.8)}
.ram-dot.seen{background:rgba(231,220,192,.35);border-color:rgba(231,220,192,.5)}
.ram-dot.on{background:${C.paper};border-color:${C.paper}}
.ram-dot.bad{background:${C.coral};border-color:${C.coral};transform:scale(1.35)}
.ram .ram-btn{height:48px;padding:0 30px;border-radius:999px;background:${C.paper};color:${C.forest};font-weight:600;font-size:12px;letter-spacing:.3em;text-indent:.3em;box-shadow:0 2px 0 ${C.ink};transition:transform .15s,opacity .4s}
.ram .ram-btn:active{transform:translateY(2px);box-shadow:none}
.ram-hide{opacity:0!important;pointer-events:none!important}
.ram-hide *{pointer-events:none!important}
.ram-scrim{position:absolute;left:0;right:0;bottom:0;height:72%;background:linear-gradient(to top,rgba(14,42,34,.94) 0%,rgba(14,42,34,.86) 45%,rgba(14,42,34,0) 100%);transition:opacity .8s}
.ram-result{position:absolute;left:0;right:0;color:${C.paper};text-align:center;padding:0 22px;transition:opacity .7s,transform .8s cubic-bezier(.2,.7,.2,1)}
.ram-result.ram-hide{transform:translateY(14px)}
.ram-result .k{font-weight:600;font-size:10px;letter-spacing:.34em;opacity:.8}
.ram-result .sc{font-family:${SERIF};font-size:72px;line-height:1;margin:6px 0 2px;font-variant-numeric:lining-nums}
.ram-result .nb{display:inline-block;font-weight:600;font-size:9px;letter-spacing:.28em;color:${C.ink};background:${C.coral};padding:4px 8px 4px 10px;border-radius:999px;margin-bottom:4px}
.ram-row{display:flex;justify-content:center;gap:0;margin:16px auto 0;max-width:360px;border-top:1px solid rgba(231,220,192,.25);border-bottom:1px solid rgba(231,220,192,.25)}
.ram-row div{flex:1;padding:10px 4px}
.ram-row div+div{border-left:1px solid rgba(231,220,192,.25)}
.ram-row span{display:block;font-weight:600;font-size:8.5px;letter-spacing:.2em;opacity:.7;line-height:1.3}
.ram-row em{display:block;font-family:${SERIF};font-style:normal;font-size:26px;margin-top:3px}
.ram-board{margin:12px auto 18px;max-width:300px;font-size:12px;min-height:58px}
.ram-board .h{font-family:${SERIF};font-style:italic;font-size:14px;opacity:.85;margin-bottom:4px}
.ram-board .r{display:flex;justify-content:space-between;padding:2px 0;opacity:.9}
.ram-board .r b{font-weight:600;font-variant-numeric:tabular-nums}
.ram-board .r.me{color:${C.pollen}}
.ram-board .m{opacity:.6;font-style:italic;font-family:${SERIF}}
`;

const ICON_SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>';
const ICON_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

const fmt = n => Math.round(n).toLocaleString('en-US');
const pad2 = n => String(n).padStart(2, '0');
// names only ever land in text, so &, < and > are all that need escaping
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function createUI(root) {
  const U = {};
  const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; (parent || wrap).appendChild(e); return e; };
  const st = document.createElement('style'); st.textContent = UI_CSS; root.appendChild(st);
  const wrap = document.createElement('div'); wrap.className = 'ram'; root.appendChild(wrap);

  const scrim = el('div', 'ram-scrim ram-hide');
  const top = el('div', 'ram-top');
  el('div', 'ram-brand', '<b>PLETHORA</b><i>Plate I &middot; The Pond</i>', top);
  const stats = el('div', 'ram-stats', '', top);
  const lv = el('div', 'ram-st ram-hide', '<span>LEVEL</span><em>01</em>', stats);
  const sc = el('div', 'ram-st ram-hide', '<span>SCORE</span><em>0</em>', stats);
  U.mute = el('button', 'ram-mute', ICON_SOUND, stats);
  U.mute.setAttribute('aria-label', 'Sound on');

  const title = el('div', 'ram-title', '<div class="k">A MEMORY GAME</div><h1><span>REPEAT</span><span><i class="amp">After</i> ME</span></h1>');
  const bottom = el('div', 'ram-bottom');
  const phase = el('div', 'ram-phase', '', bottom);
  const dots = el('div', 'ram-dots', '', bottom);
  const pat = el('div', 'ram-pat ram-hide', '<i></i>', bottom), patBar = pat.firstChild;
  const note = el('div', 'ram-note', 'Watch closely. Then repeat.', bottom);
  U.start = el('button', 'ram-btn', 'START', bottom);

  const result = el('div', 'ram-result ram-hide');
  result.innerHTML = '<div class="k">THE POND REMEMBERS</div><div class="sc">0</div><div class="nbw"></div>' +
    '<div class="ram-row"><div><span>LEVEL<br>REACHED</span><em class="lv">1</em></div><div><span>LONGEST<br>SEQUENCE</span><em class="ln">0</em></div><div><span>BEST THIS<br>SESSION</span><em class="bs">0</em></div></div>' +
    '<div class="ram-board"></div>';
  U.again = el('button', 'ram-btn', 'PLAY AGAIN', result);
  const q = s => result.querySelector(s);
  U.board = q('.ram-board');

  let shown = 0, target = 0, dotEls = [];
  U.layout = function (L) {
    const a = L.area;
    top.style.top = (a.top + 12) + 'px';
    top.style.paddingLeft = (a.left + 16) + 'px'; top.style.paddingRight = (a.right + 16) + 'px';
    const tsize = clamp(Math.min(L.W * 0.115, (L.horizon - a.top) * 0.2), 32, 84);
    title.querySelector('h1').style.fontSize = tsize + 'px';
    title.style.top = (a.top + 44) + 'px';
    bottom.style.bottom = (a.bottom + 14) + 'px';
    result.style.bottom = (a.bottom + 10) + 'px';
    const small = L.H - a.top - a.bottom < 620;
    q('.sc').style.fontSize = (small ? 54 : 72) + 'px';
  };
  U.setLevel = n => { lv.querySelector('em').textContent = pad2(n); };
  U.setScore = (n, instant) => { target = n; if (instant) { shown = n; sc.querySelector('em').textContent = fmt(n); } };
  U.tick = function (dt) {
    if (shown !== target) {
      shown = Math.abs(target - shown) < 1 ? target : lerp(shown, target, 1 - Math.exp(-dt / 110));
      sc.querySelector('em').textContent = fmt(shown);
    }
  };
  U.setMuted = m => { U.mute.innerHTML = m ? ICON_MUTE : ICON_SOUND; U.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); };
  U.showTitle = v => {
    title.classList.toggle('ram-hide', !v); title.style.transform = v ? '' : 'translateY(-16px)';
    U.start.classList.toggle('ram-hide', !v); U.start.style.display = v ? '' : 'none';
    lv.classList.toggle('ram-hide', v); sc.classList.toggle('ram-hide', v);
    if (v) { note.innerHTML = 'Watch closely. Then repeat.'; phase.textContent = ''; dots.innerHTML = ''; }
  };
  U.phase = text => { phase.textContent = text; phase.classList.remove('in'); void phase.offsetWidth; phase.classList.add('in'); };
  U.note = html => { note.innerHTML = html; };
  U.dots = n => { dots.innerHTML = ''; dotEls = []; for (let i = 0; i < n; i++) dotEls.push(el('span', 'ram-dot', '', dots)); };
  U.dot = (i, state) => { const d = dotEls[i]; if (d) d.className = 'ram-dot' + (state ? ' ' + state : ''); };
  U.dotsAll = state => dotEls.forEach(d => { d.className = 'ram-dot' + (state ? ' ' + state : ''); });
  // the patience bar drains toward the next tap's limit; null hides it
  U.patience = f => {
    if (f === null) { if (!pat.classList.contains('ram-hide')) pat.classList.add('ram-hide'); return; }
    pat.classList.remove('ram-hide');
    patBar.style.transform = `scaleX(${clamp(f, 0, 1).toFixed(3)})`;
    pat.classList.toggle('low', f < 0.3);
  };
  U.showBottom = v => bottom.classList.toggle('ram-hide', !v);
  U.showResult = function (sum, sessionBest, isBest) {
    q('.sc').textContent = fmt(sum.score);
    q('.nbw').innerHTML = isBest && sum.score > 0 ? '<span class="nb">NEW BEST</span>' : '';
    q('.lv').textContent = sum.levelReached;
    q('.ln').textContent = sum.longest;
    q('.bs').textContent = fmt(sessionBest);
    U.board.innerHTML = '';
    scrim.classList.remove('ram-hide'); result.classList.remove('ram-hide');
    top.style.opacity = 0.0;
  };
  U.hideResult = () => { scrim.classList.add('ram-hide'); result.classList.add('ram-hide'); top.style.opacity = 1; };
  U.boardState = function (st) {
    if (st.loading) { U.board.innerHTML = '<div class="h">This week</div><div class="m">Updating&hellip;</div>'; return; }
    if (st.error) { U.board.innerHTML = '<div class="h">This week</div><div class="m">Leaderboard unavailable just now.</div>'; return; }
    const rows = (st.rows || []).slice(0, 3).map((r, i) => `<div class="r${r.me ? ' me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${fmt(r.value)}</b></div>`).join('');
    const me = st.rank ? `<div class="r me"><span>You &middot; #${st.rank}${st.total ? ' of ' + st.total : ''}</span><b>${st.mine !== undefined ? fmt(st.mine) : ''}</b></div>` : '';
    U.board.innerHTML = '<div class="h">This week</div>' + (rows || '<div class="m">No scores yet.</div>') + me;
  };
  return U;
}

// ---- 06_main.js ----
// =====================================================================
// The director: owns the clock and the schedule, turns game states into
// scene, sound and type, and turns taps on the illustration into input.
// =====================================================================
const PLAYER_SPEED = 1.55; // repetition plays actions quicker than the demo
const SAVE_KEY = 'ram.v1';

window.plethoraBit = {
  meta: {
    title: 'Repeat After Me',
    runtime: 'plethora-bit@2',
    tags: ['memory', 'puzzle', 'illustration', 'nature'],
    permissions: ['audio', 'haptics', 'storage'],
  },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    let save = { muted: false };
    try { const v = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null; if (v && typeof v === 'object') save = Object.assign(save, v); } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const haptic = k => { try { if (caps.haptics) ctx.platform.haptic(k); } catch (e) { } };
    const areaNow = () => {
      const a = ctx.contentSafeArea || ctx.safeArea || {};
      return { top: a.top || 0, bottom: a.bottom === undefined ? 0 : a.bottom, left: a.left || 0, right: a.right || 0 };
    };

    // ---- surfaces: the painted pond underneath, type on top ----
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.background = C.forest;
    makeSurface = () => {
      const c = ctx.createCanvas2D({ layer: 'background', input: 'passthrough' });
      c.style.display = 'none';
      return c;
    };
    const uiRoot = ctx.createRoot({ layer: 'overlay', input: 'passthrough' });
    const ui = createUI(uiRoot);
    ui.setMuted(save.muted);
    try { ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400', style: 'normal' }).catch(() => { }); } catch (e) { }
    try { ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400', style: 'italic' }).catch(() => { }); } catch (e) { }
    try { ctx.loadFont('Inter', 'inter', '1.0.0', { weight: '600', style: 'normal' }).catch(() => { }); } catch (e) { }

    try { THREE = await ctx.importModule('three', '0.164.1'); } catch (err) {
      try { ctx.platform.error({ stage: 'library', message: String((err && err.message) || err) }); } catch (e) { }
      ui.note('The pond could not load. Please reopen this Bit.'); ui.start.style.display = 'none';
      if (ctx.markVisualReady) ctx.markVisualReady('error'); try { ctx.platform.ready(); } catch (e) { }
      return;
    }
    if (destroyed) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (err) {
      try { ctx.platform.error({ stage: 'renderer', message: String((err && err.message) || err) }); } catch (e) { }
      ui.note('This device could not draw the pond.'); ui.start.style.display = 'none';
      if (ctx.markVisualReady) ctx.markVisualReady('error'); try { ctx.platform.ready(); } catch (e) { }
      return;
    }
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(new THREE.Color().setRGB(...vec3(C.forest), THREE.LinearSRGBColorSpace));
    const dpr = Math.min(ctx.nativeDpr || ctx.dpr || 1, 2);
    renderer.setPixelRatio(dpr);
    ctx.onDestroy(() => { try { view.clear(); renderer.dispose(); } catch (e) { } });

    const TIME = { value: 0 };
    const audio = createAudio();
    audio.muted = save.muted;
    ctx.onDestroy(() => audio.close());
    const view = createView(renderer, TIME);
    view.env = {
      ripple: (x, y, s) => view.ripple(x, y, s),
      sound: (id, arg) => audio.subject(id, arg),
    };

    // ---- layout ----
    let L = null, buildToken = 0, built = false;
    function layout(immediate) {
      const W = Math.max(1, ctx.width), H = Math.max(1, ctx.height);
      renderer.setSize(W, H, false);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      L = computeLayout(W, H, areaNow());
      ui.layout(L);
      const tok = ++buildToken;
      const go = () => { if (tok !== buildToken || destroyed) return; view.build(L, dpr); built = true; };
      if (immediate) go(); else ctx.timeout(go, 180);
    }
    layout(true);
    ctx.onResize(() => layout(false));

    // ---- the schedule: cancellable steps on the game clock ----
    let clock = 0, runId = 0;
    const tasks = [];
    const after = (ms, fn) => { tasks.push({ at: clock + ms, fn, run: runId }); };
    function runTasks() {
      for (let i = 0; i < tasks.length;) {
        const t = tasks[i];
        if (t.run !== runId) { tasks.splice(i, 1); continue; }
        if (t.at <= clock) { tasks.splice(i, 1); t.fn(); continue; }
        i++;
      }
    }

    // ---- game ----
    const game = createGame((Date.now() ^ 0x5bd1e995) >>> 0);
    const scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null;
    let sessionBest = 0, queue = [], lockedUntil = 0, attempt = 0, wash = 0, washTarget = 0, washColor = C.ink;
    let calm = true, patience = 0, waitFrom = 0;
    const subj = id => view.subjects[id];

    function play(id, speed) {
      const s = subj(id); if (!s) return { dur: 800, lock: 400 };
      return s.activate(speed);
    }

    game.on((state, prev, info) => {
      if (state === STATES.OBSERVING) {
        calm = false;
        for (const id of SUBJECT_IDS) if (subj(id)) subj(id).reset();
        ui.setLevel(info.level);
        ui.dots(info.sequence.length);
        const tempo = info.tempo, R = rng(info.level * 977 + clock);
        patience = tempo.patience; ui.patience(null);
        ui.note(`<small>ROUND ${pad2(info.level)} &middot; ${info.sequence.length} ACTIONS` + (tempo.tag ? ` &middot; <b class="tag">NEW: ${tempo.tag}</b>` : '') + '</small>');
        audio.setPhase('watch', info.level);
        let t = prev === STATES.ROUND_COMPLETE ? 500 : 1100;
        after(t - 450, () => ui.phase('WATCH CLOSELY'));
        info.sequence.forEach((id, i) => {
          after(t, () => { const r = play(id, tempo.speed); ui.dot(i, 'lit'); after(Math.min(r.dur, 700), () => ui.dot(i, 'seen')); });
          const dur = { frog: 1050, firefly: 950, heron: 1150, dragonfly: 1200, lily: 1100 }[id] / tempo.speed;
          t += dur + tempo.gap * (1 + tempo.jitter * (R() * 2 - 1));
        });
        after(t + tempo.lead - tempo.gap, () => game.beginPlayerTurn(clock));
      } else if (state === STATES.PLAYER_TURN) {
        waitFrom = clock;
        if (!info.resumed) {
          ui.dotsAll(''); ui.phase('YOUR TURN'); ui.note(patience ? `<small>TAP THEM IN ORDER &middot; ${(patience / 1000).toFixed(1)}s A TAP</small>` : '<small>TAP THEM IN ORDER</small>');
          haptic('light'); audio.setPhase('play', game.level);
        }
        if (queue.length) tap(queue.shift(), true);
      } else if (state === STATES.ROUND_COMPLETE) {
        const a = info.award;
        ui.phase('WELL REMEMBERED');
        ui.note(`+${fmt(a.base)}` + (a.streak ? ` <small>&middot; STREAK +${a.streak}</small>` : '') + (a.swift ? ` <small>&middot; SWIFT +${a.swift}</small>` : ''));
        ui.dotsAll('on');
        ui.setScore(info.score);
        if (scoreTrack) scoreTrack.set(info.score, { reason: 'round' });
        audio.round(); audio.setPhase('win', info.level); haptic('success'); ui.patience(null);
        try { ctx.platform.milestone('level_' + info.level, { score: info.score }); } catch (e) { }
        // the pond answers: rings across the water
        const W = L.W;
        [0.2, 0.5, 0.8].forEach((u, i) => after(120 + i * 160, () => view.ripple(W * u, lerp(L.horizon, L.H, 0.55 + 0.1 * i), 0.7)));
        after(1700, () => game.nextRound());
      } else if (state === STATES.GAME_OVER) {
        finishRun(info);
      }
    });

    // Taps that land while an action is still resolving wait their turn
    // rather than being lost, so quick players are never punished.
    function tap(id, fromQueue) {
      if (!fromQueue && (game.state === STATES.CORRECT_FEEDBACK || clock < lockedUntil || queue.length)) { if (queue.length < 8) queue.push(id); return; }
      const res = game.input(id, clock);
      if (res.ignored) return;
      try { ctx.platform.interact({ type: 'tap', subject: id, correct: !!res.correct }); } catch (e) { }
      ui.patience(null);
      if (res.correct) {
        const r = play(id, PLAYER_SPEED);
        // a double lets the first action finish before the second begins
        lockedUntil = clock + (game.sequence[res.index + 1] === id ? r.dur : r.lock);
        ui.dot(res.index, 'on'); audio.confirm(res.index); haptic('light');
        after(lockedUntil - clock, () => game.resolveFeedback());
      } else wrongTap(res);
    }
    function wrongTap(res) {
      const s = res.id && subj(res.id);
      if (s) { s.fail(); const h = s.hits()[0]; view.ripple(h[0], Math.max(L.horizon + 10, h[1] + 20), 1.2); }
      ui.dot(res.index, 'bad'); ui.phase(res.timeout ? 'TOO SLOW' : 'NOT QUITE'); ui.note(res.timeout ? '<small>THIS ONE WAS NEXT</small>' : '<small>IT WAS THIS ONE</small>');
      audio.wrong(); audio.setPhase('miss', game.level); haptic('error'); ui.patience(null);
      washColor = C.coralDark; washTarget = 0.16; after(260, () => { washTarget = 0; });
      after(650, () => { const e = subj(res.expected); if (e) { e.hint(); play(res.expected, 1.2); } });
      after(2300, () => game.finish());
    }

    function finishRun(sum) {
      calm = true;
      const isBest = sum.score > sessionBest;
      sessionBest = Math.max(sessionBest, sum.score);
      ui.showBottom(false);
      ui.showResult(sum, sessionBest, isBest);
      audio.over(isBest); audio.setPhase('over', sum.levelReached);
      try { ctx.platform.fail({ score: sum.score, level: sum.levelReached, longest: sum.longest }); } catch (e) { }
      // record the run, then show the board. Replay never waits on this.
      const owner = attempt;
      ui.boardState({ loading: true });
      const rec = 'score';
      const submit = scoreTrack && scoreTrack.submit ? scoreTrack.submit(rec, { label: fmt(sum.score) + ' pts', metadata: { level: sum.levelReached, longest: sum.longest } })
        : (ctx.memory && ctx.memory.record ? ctx.memory.record(rec).submit(sum.score, { label: fmt(sum.score) + ' pts' }) : Promise.reject(new Error('no records')));
      Promise.resolve(submit).catch(() => null).then(() => {
        if (destroyed || owner !== attempt) return null;
        const board = scoreTrack && scoreTrack.leaderboard ? scoreTrack.leaderboard(rec, { scope: 'global', period: 'weekly', limit: 3 })
          : ctx.memory.record(rec).leaderboard({ scope: 'global', period: 'weekly', limit: 3 });
        return board;
      }).then(b => {
        if (!b || destroyed || owner !== attempt) return;
        const vr = b.viewerRank;
        const rows = (b.rows || []).map(r => ({
          name: r.username || r.displayName || r.name || (r.standing && r.standing.username) || 'Player',
          value: Number(r.value) || 0, me: !!(vr && r.userId && vr.userId === r.userId),
        }));
        ui.boardState({ rows, rank: vr ? vr.rank : null, total: b.totalRanked, mine: vr ? vr.value : undefined });
      }).catch(() => { if (!destroyed && owner === attempt) ui.boardState({ error: true }); });
    }

    function startRun(first) {
      attempt++; runId++; tasks.length = 0; queue = []; lockedUntil = 0;
      try { ctx.platform.start({ attempt }); } catch (e) { }
      audio.unlock(); audio.start();
      ui.hideResult(); ui.showTitle(false); ui.showBottom(true);
      ui.setScore(0, true); ui.setLevel(1);
      if (scoreTrack) { try { scoreTrack.reset(); } catch (e) { } }
      washColor = C.ink; wash = Math.max(wash, first ? 0.32 : 0.2); washTarget = 0;
      ui.phase(''); ui.note('');
      if (first) after(500, () => game.restart()); else game.restart();
    }

    // ---- input: taps on the illustration itself ----
    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    let hoverId = null;
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (!built) return;
      const [x, y] = local(e);
      const id = view.pick(x, y, e.pointerType === 'mouse' ? 0 : 14);
      if (!id) return;
      if (game.state === STATES.INTRO || game.state === STATES.GAME_OVER) {
        // before a run, the pond can simply be played with
        const s = subj(id);
        if (s && !s.act) { play(id, 1.2); haptic('light'); try { ctx.platform.interact({ type: 'touch', subject: id }); } catch (er) { } }
        return;
      }
      tap(id);
    });
    ctx.listen(canvas, 'pointermove', e => {
      if (e.pointerType !== 'mouse' || !built) return;
      const [x, y] = local(e);
      const id = view.pick(x, y, 0);
      if (id === hoverId) return;
      if (hoverId && subj(hoverId)) subj(hoverId).hover(false);
      hoverId = id;
      if (id && subj(id)) subj(id).hover(true);
      canvas.style.cursor = id ? 'pointer' : 'default';
    });
    ctx.listen(canvas, 'pointerleave', () => { if (hoverId && subj(hoverId)) subj(hoverId).hover(false); hoverId = null; });
    ctx.listen(ui.start, 'click', e => { e.stopPropagation(); startRun(true); });
    ctx.listen(ui.again, 'click', e => { e.stopPropagation(); startRun(false); });
    ctx.listen(ui.mute, 'click', e => {
      e.stopPropagation();
      save.muted = !save.muted; persist();
      audio.unlock(); audio.setMuted(save.muted); ui.setMuted(save.muted);
    });

    // ---- the loop ----
    function tick(dtMs) {
      if (destroyed || window.__RAM_FREEZE) return;
      const dt = Math.min(dtMs, 80);
      clock += dt; TIME.value += dt / 1000;
      runTasks();
      if (built) view.update(dt);
      wash = lerp(wash, washTarget, 1 - Math.exp(-dt / (washTarget > wash ? 60 : 380)));
      view.setWash(wash, washColor);
      ui.tick(dt);
      // the patience limit: measured from the moment a tap could be made
      if (patience && game.state === STATES.PLAYER_TURN && !queue.length && clock >= lockedUntil) {
        const left = 1 - (clock - waitFrom) / patience;
        if (left <= 0) { const res = game.timeout(); if (!res.ignored) wrongTap(res); }
        else ui.patience(left);
      }
      audio.tick(dt, calm);
      if (built) view.render();
    }
    // first visible frame, then hand over to the loop
    wash = 0.5; washTarget = 0;
    tick(16);
    if (ctx.markVisualReady) ctx.markVisualReady('pond');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: tick });
    else ctx.onFrame(tick);

    if (window.__RAM_DEV) window.__ram = { game, view, tap, startRun, get clock() { return clock; }, get L() { return L; }, STATES };
  },
};

})();
