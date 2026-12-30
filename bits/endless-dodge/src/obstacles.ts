// Obstacle vocabulary. Every obstacle in the game is a "gate": a handful of rectangular prisms
// that share one place in the tunnel. Their pose is a pure function of the distance left to the
// player, so what you see approaching, what you collide with and what the fairness check
// inspects are the same thing.
import { BAR_REACH, HALF, SLAB_HALF, Rng, clamp, lerp } from './config';

export interface Slab {
  /** Centre, half-extents and angle at the moment the gate reaches the player. */
  x: number; y: number; hw: number; hh: number; a: number;
  /** Front face offset behind the gate's leading plane, and thickness. */
  z: number; d: number;
  /** Rotation in radians per unit of distance. */
  spin: number;
  /** Slide per unit of distance; the slab is at rest once `settle` units away. */
  sx: number; sy: number; settle: number;
}

export interface Gate {
  kind: Kind;
  /** Position of the leading plane along the tunnel. */
  s: number;
  depth: number;
  slabs: Slab[];
  stage: number;
  /** Last gate of its stage: passing it is the milestone. */
  last: boolean;
}

export interface Pose { x: number; y: number; c: number; s: number }

const SLIDE_RANGE = 34;

export function poseAt(slab: Slab, rel: number, out: Pose): Pose {
  const slide = clamp(rel - slab.settle, 0, SLIDE_RANGE);
  const a = slab.a + slab.spin * rel;
  out.x = slab.x + slab.sx * slide;
  out.y = slab.y + slab.sy * slide;
  out.c = Math.cos(a);
  out.s = Math.sin(a);
  return out;
}

function slab(x: number, y: number, hw: number, hh: number, extra: Partial<Slab> = {}): Slab {
  return { x, y, hw, hh, a: 0, z: 0, d: 1, spin: 0, sx: 0, sy: 0, settle: 0, ...extra };
}

/** A solid square wall with a w × h opening centred on (cx, cy). */
export function wallWithOpening(cx: number, cy: number, w: number, h: number, d = 1): Slab[] {
  const S = SLAB_HALF;
  const l = cx - w / 2, r = cx + w / 2, b = cy - h / 2, t = cy + h / 2;
  const out: Slab[] = [];
  if (S - t > 0.02) out.push(slab(0, (t + S) / 2, S, (S - t) / 2, { d }));
  if (b + S > 0.02) out.push(slab(0, (b - S) / 2, S, (b + S) / 2, { d }));
  // The side pieces run a little into the top and bottom ones and sit a hair proud, so no
  // line shows at the joint.
  const join = h / 2 + 0.04, z = -0.02;
  if (l + S > 0.02) out.push(slab((l - S) / 2, cy, (l + S) / 2, join, { d, z }));
  if (S - r > 0.02) out.push(slab((r + S) / 2, cy, (S - r) / 2, join, { d, z }));
  return out;
}

const transpose = (slabs: Slab[]): Slab[] => slabs.map((p) => ({
  ...p, x: p.y, y: p.x, hw: p.hh, hh: p.hw, sx: p.sy, sy: p.sx
}));

const between = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng();
const sign = (rng: Rng) => (rng() < 0.5 ? -1 : 1);

export type Kind =
  | 'window' | 'letterbox' | 'corridor' | 'bars' | 'offsetBar' | 'halfPanel'
  | 'cross' | 'lattice' | 'rotor' | 'doubleRotor' | 'iris' | 'pistons' | 'diagonal';

export interface Shape { t: number; opening: number; rng: Rng }

/** t is difficulty in 0..1, opening the current passage size in world units. */
export const PATTERNS: Record<Kind, (s: Shape) => Slab[]> = {
  // A large wall with one square, usually off-centre, opening.
  window({ opening, rng }) {
    const lim = HALF - opening / 2 - 0.25;
    return wallWithOpening(between(rng, -lim, lim), between(rng, -lim, lim), opening, opening);
  },
  // The same wall, with a long low or tall narrow opening.
  letterbox({ opening, rng }) {
    const w = opening * 1.7, h = opening * 0.82;
    const lx = HALF - w / 2 - 0.2, ly = HALF - h / 2 - 0.2;
    const out = wallWithOpening(between(rng, -lx, lx), between(rng, -ly, ly), w, h);
    return rng() < 0.5 ? transpose(out) : out;
  },
  // Two broad parallel panels with a full-length passage between them.
  corridor({ opening, rng }) {
    const g = opening * 0.9, lim = HALF - g / 2 - 0.9;
    const c = between(rng, -lim, lim), S = SLAB_HALF;
    const l = c - g / 2, r = c + g / 2;
    const out = [
      slab((l - S) / 2, 0, (l + S) / 2, BAR_REACH),
      slab((r + S) / 2, 0, (S - r) / 2, BAR_REACH, { z: 0.5 })
    ];
    return rng() < 0.5 ? transpose(out) : out;
  },
  // Two or three tall parallel bars, later tied together by a crossing bar.
  bars({ t, rng }) {
    const n = t > 0.25 && rng() < 0.7 ? 3 : 2;
    const hw = lerp(0.5, 0.72, t);
    const pitch = n === 3 ? lerp(3.3, 2.9, t) : between(rng, 2.6, 3.6);
    const c = between(rng, -1.5, 1.5);
    const out: Slab[] = [];
    for (let i = 0; i < n; i++) {
      out.push(slab(c + (i - (n - 1) / 2) * pitch, 0, hw, BAR_REACH, { d: 1.2, z: i % 2 ? 0.9 : 0 }));
    }
    if (rng() < 0.35 + t * 0.5) {
      out.push(slab(0, between(rng, -2.6, 2.6), BAR_REACH, hw * 0.9, { z: 1.2, d: 1.1 }));
    }
    return rng() < 0.4 ? transpose(out) : out;
  },
  // One heavy bar across the tunnel, off-centre.
  offsetBar({ t, rng }) {
    const h = lerp(1.1, 1.9, t);
    const out = [slab(0, between(rng, -1.6, 1.6), BAR_REACH, h)];
    return rng() < 0.35 ? transpose(out) : out;
  },
  // A panel that fills more than half of the tunnel, sliding into place in later stages.
  halfPanel({ t, opening, rng }) {
    const side = sign(rng);
    const edge = between(rng, 0, HALF - opening * 0.95);
    const hh = (edge + SLAB_HALF) / 2;
    const slide = t > 0.4 ? 0.12 : 0;
    const out = [slab(0, side * (edge - hh), BAR_REACH, hh, { sy: -side * slide, settle: 5 })];
    return rng() < 0.45 ? transpose(out) : out;
  },
  // One vertical and one horizontal bar crossing.
  cross({ t, rng }) {
    const w = lerp(0.8, 1.35, t);
    return [
      slab(between(rng, -2.2, 2.2), 0, w, BAR_REACH, { z: 0.9, d: 1.1 }),
      slab(0, between(rng, -2.2, 2.2), BAR_REACH, w * 0.85, { d: 1.1 })
    ];
  },
  // Two by two bars.
  lattice({ t, rng }) {
    const w = lerp(0.42, 0.6, t);
    const gx = between(rng, 1.5, 1.9), gy = between(rng, 1.5, 1.9);
    const cx = between(rng, -0.8, 0.8), cy = between(rng, -0.8, 0.8);
    return [
      slab(cx - gx, 0, w, BAR_REACH, { z: 1.4, d: 0.9 }),
      slab(cx + gx, 0, w, BAR_REACH, { z: 1.4, d: 0.9 }),
      slab(0, cy - gy, BAR_REACH, w, { d: 0.9 }),
      slab(0, cy + gy, BAR_REACH, w, { d: 0.9 })
    ];
  },
  // A single bar turning steadily about its centre.
  rotor({ t, rng }) {
    return [slab(between(rng, -0.9, 0.9), between(rng, -0.9, 0.9), BAR_REACH * 1.05, lerp(0.75, 1.15, t), {
      a: rng() * Math.PI, spin: sign(rng) * lerp(0.022, 0.034, t), d: 1.1
    })];
  },
  // Two bars turning together.
  doubleRotor({ t, rng }) {
    const a = rng() * Math.PI, spin = sign(rng) * lerp(0.016, 0.026, t);
    const w = lerp(0.6, 0.85, t), split = between(rng, 1.1, Math.PI / 2);
    return [
      slab(0, 0, BAR_REACH * 1.05, w, { a, spin, d: 0.9 }),
      slab(0, 0, BAR_REACH * 1.05, w, { a: a + split, spin, d: 0.9, z: 1.1 })
    ];
  },
  // Four panels that slide in from the walls and stop, leaving a square opening.
  iris({ opening, rng }) {
    const o = opening * 1.02, lim = HALF - o / 2 - 0.9;
    const cx = between(rng, -lim, lim), cy = between(rng, -lim, lim);
    return wallWithOpening(cx, cy, o, o).map((p, i) => ({
      ...p,
      z: i < 2 ? 0 : 1.05,
      d: 0.95,
      // The side panels run the full height so the closing iris reads as four solid blocks.
      y: i < 2 ? p.y : 0,
      hh: i < 2 ? p.hh : SLAB_HALF,
      sx: i === 2 ? -0.2 : i === 3 ? 0.2 : 0,
      sy: i === 0 ? 0.2 : i === 1 ? -0.2 : 0,
      settle: 7
    }));
  },
  // Blocks pushed out of opposite walls, leaving a stepped passage.
  pistons({ opening, rng }) {
    const out: Slab[] = [];
    const cols = 3, w = (SLAB_HALF * 2) / cols;
    let c = between(rng, -2, 2);
    for (let i = 0; i < cols; i++) {
      const x = -SLAB_HALF + w * (i + 0.5);
      c = clamp(c + between(rng, -1.5, 1.5), -2.6, 2.6);
      const g = opening * 1.05, top = c + g / 2, bottom = c - g / 2;
      out.push(slab(x, (top + SLAB_HALF) / 2, w / 2, (SLAB_HALF - top) / 2, { sy: 0.11, settle: 6, z: i * 0.35 }));
      out.push(slab(x, (bottom - SLAB_HALF) / 2, w / 2, (bottom + SLAB_HALF) / 2, { sy: -0.11, settle: 6, z: i * 0.35 }));
    }
    return rng() < 0.5 ? transpose(out) : out;
  },
  // Two broad panels at an angle with a diagonal passage.
  diagonal({ t, opening, rng }) {
    const a = sign(rng) * between(rng, 0.35, 1.1);
    const g = opening * 0.95, off = between(rng, -1.6, 1.6);
    const hh = lerp(1.5, 2.1, t), nx = -Math.sin(a), ny = Math.cos(a);
    const up = off + g / 2 + hh, dn = off - g / 2 - hh;
    return [
      slab(nx * up, ny * up, BAR_REACH * 1.12, hh, { a }),
      slab(nx * dn, ny * dn, BAR_REACH * 1.12, hh, { a, z: 0.5 })
    ];
  }
};

export const depthOf = (slabs: Slab[]): number => slabs.reduce((m, p) => Math.max(m, p.z + p.d), 0);
