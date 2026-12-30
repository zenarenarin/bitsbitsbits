// Exact sphere-versus-oriented-box tests. No padding: a hit is registered when the visible disc
// touches the visible prism, at any angle.
import { Gate, Pose, Slab, poseAt } from './obstacles';

const pose: Pose = { x: 0, y: 0, c: 1, s: 0 };

/** Signed distance in the tunnel cross-section from (px, py) to a slab posed at `rel`. */
export function crossSection(slab: Slab, rel: number, px: number, py: number): number {
  poseAt(slab, rel, pose);
  const dx = px - pose.x, dy = py - pose.y;
  const qx = Math.abs(dx * pose.c + dy * pose.s) - slab.hw;
  const qy = Math.abs(-dx * pose.s + dy * pose.c) - slab.hh;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}

/** rel is the distance from the player plane to the gate's leading plane (positive = ahead). */
export function touches(gate: Gate, rel: number, px: number, py: number, r: number): boolean {
  for (const slab of gate.slabs) {
    const front = rel + slab.z;
    const dz = Math.max(front, -(front + slab.d), 0);
    if (dz >= r) continue;
    const dxy = Math.max(crossSection(slab, rel, px, py), 0);
    if (dxy * dxy + dz * dz < r * r) return true;
  }
  return false;
}

export interface Sweep {
  x0: number; y0: number; x1: number; y1: number;
  travel0: number; travel1: number;
}

const STEP = 0.12;

/**
 * Tests the whole path covered this frame, so neither a fast flick nor a slow frame can carry
 * the point through solid geometry. Returns the fraction of the frame at first contact, or -1.
 */
export function sweep(gates: readonly Gate[], m: Sweep, r: number): number {
  const lateral = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
  const forward = m.travel1 - m.travel0;
  let steps = 0;
  for (const g of gates) {
    if (g.s - m.travel0 - forward > r || g.s + g.depth - m.travel0 < -r) continue;
    steps = Math.min(128, Math.max(1, Math.ceil(Math.max(lateral, forward) / STEP)));
    break;
  }
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const x = m.x0 + (m.x1 - m.x0) * k, y = m.y0 + (m.y1 - m.y0) * k;
    const travel = m.travel0 + forward * k;
    for (const g of gates) {
      const rel = g.s - travel;
      if (rel > r) break; // gates are ordered by distance
      if (rel + g.depth < -r) continue;
      if (touches(g, rel, x, y, r)) return k;
    }
  }
  return -1;
}
