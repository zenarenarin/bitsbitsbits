// World units: the tunnel is a square of half-size HALF. The player lives on the plane z = 0,
// the camera sits at z = +CAMERA_Z looking down -z, and obstacles travel from -z towards it.
// Proportions were measured from the reference recording.

export const HALF = 5;
export const SLAB_HALF = HALF * 1.04;
export const BAR_REACH = HALF * 1.18;
export const CAMERA_Z = 9;
/** How many screen widths the tunnel spans at the player plane on a phone. */
export const TUNNEL_SCREENS = 1.5;
export const RING_SPACING = 8.4;

export const FIRST_GATE = 36;
export const SPAWN_AHEAD = 128;
/** Extra clear distance after a stage milestone. */
export const STAGE_BREATHER = 24;

export interface Settings {
  startSpeed: number;
  topSpeed: number;
  openingStart: number;
  openingEnd: number;
  spacing: number;
  /** Stages needed to cover ~63% of the ramp from easy to hardest. */
  rampStages: number;
  pointRadius: number;
  /** Raises the point above the finger, in CSS px. 0 = exactly under the finger. */
  touchLift: number;
  bank: number;
  glow: number;
}

export const DEFAULTS: Settings = {
  startSpeed: 18,
  topSpeed: 34,
  openingStart: 3.9,
  openingEnd: 2.3,
  spacing: 21,
  rampStages: 4.5,
  pointRadius: 0.42,
  touchLift: 0,
  bank: 1,
  glow: 1
};

export const gatesInStage = (stage: number): number => 8 + stage;

/** 0 at the first gate, approaching (never reaching) 1. */
export function difficulty(settings: Settings, stage: number, gateInStage: number): number {
  const p = stage - 1 + gateInStage / gatesInStage(stage);
  return 1 - Math.exp(-p / settings.rampStages);
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Frame-rate independent smoothing factor. */
export const ease = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);

export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
