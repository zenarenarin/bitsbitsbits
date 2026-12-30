// Endless sequencing. Patterns are drawn from a pool that widens with the stage; each candidate
// is accepted only if it is provably navigable from wherever the player may legally be.
import {
  FIRST_GATE, HALF, Rng, STAGE_BREATHER, Settings, clamp, difficulty, gatesInStage, lerp
} from './config';
import { crossSection } from './collision';
import { Gate, Kind, PATTERNS, Slab, depthOf, wallWithOpening } from './obstacles';

/** [pattern, first stage it may appear in, weight] */
const POOL: ReadonlyArray<readonly [Kind, number, number]> = [
  ['window', 1, 5], ['corridor', 1, 1.4], ['offsetBar', 1, 1.2], ['halfPanel', 1, 1.4],
  ['bars', 2, 3], ['cross', 2, 1.6], ['letterbox', 2, 1.6],
  ['rotor', 3, 2.4], ['lattice', 3, 1.8], ['diagonal', 3, 1.4],
  ['iris', 4, 2], ['pistons', 5, 1.8], ['doubleRotor', 6, 1.8]
];

const N = 21;
const CELLS = N * N;
/** Assumed hand: how fast it crosses the tunnel, and how long before it starts. */
const HAND_SPEED = 22;
const REACTION = 0.3;

export function speedAt(settings: Settings, t: number): number {
  return lerp(settings.startSpeed, settings.topSpeed, t);
}

export interface FairnessReport { safeCells: number; worstMove: number; allowedMove: number }

export class Spawner {
  readonly gates: Gate[] = [];
  /** Fairness facts for the most recent gate; read by the tests. */
  report: FairnessReport = { safeCells: 0, worstMove: 0, allowedMove: 0 };
  relaxed = 0;

  private cursor = 0;
  private stage = 1;
  private inStage = 0;
  private recent: Kind[] = [];
  /** Remaining steps of a tightening run of openings (pattern 08). */
  private run = 0;
  private runAt = { x: 0, y: 0 };
  private readonly gx = new Float32Array(CELLS);
  private readonly gy = new Float32Array(CELLS);
  private prev = new Uint8Array(CELLS);
  private next = new Uint8Array(CELLS);
  private readonly camp = new Uint8Array(CELLS);
  private best = new Uint8Array(CELLS);

  constructor(private readonly settings: Settings, private rng: Rng) {
    const lim = HALF - settings.pointRadius;
    for (let i = 0; i < CELLS; i++) {
      this.gx[i] = lerp(-lim, lim, (i % N) / (N - 1));
      this.gy[i] = lerp(-lim, lim, Math.floor(i / N) / (N - 1));
    }
    this.reset(rng);
  }

  reset(rng: Rng): void {
    this.rng = rng;
    this.gates.length = 0;
    this.cursor = FIRST_GATE;
    this.stage = 1;
    this.inStage = 0;
    this.recent.length = 0;
    this.run = 0;
    this.relaxed = 0;
    this.prev.fill(1);
    this.camp.fill(1);
  }

  /** Keeps the tunnel populated up to `until` and drops gates that end before `from`. */
  update(from: number, until: number): void {
    while (this.gates.length && this.gates[0].s + this.gates[0].depth < from) this.gates.shift();
    while (this.cursor < until) this.spawn();
  }

  private spawn(): void {
    const { settings, rng } = this;
    const t = difficulty(settings, this.stage, this.inStage);
    const speed = speedAt(settings, t);
    const opening = lerp(settings.openingStart, settings.openingEnd, t);
    const last = this.inStage + 1 === gatesInStage(this.stage);

    const inRun = this.run > 0;
    if (!inRun && this.stage >= 4 && this.inStage < gatesInStage(this.stage) - 4 && rng() < 0.12) {
      this.run = 3;
      this.runAt = { x: (rng() - 0.5) * 4, y: (rng() - 0.5) * 4 };
    }
    const first = this.gates.length === 0 && this.stage === 1 && this.inStage === 0;
    let gap = first ? 0 : settings.spacing * lerp(1, 0.92, t) * lerp(0.94, 1.08, rng());
    if (this.stage > 1 && this.inStage === 0) gap += STAGE_BREATHER;
    if (inRun) gap = Math.max(8, speed * 0.42);

    let chosen: Slab[] | null = null;
    let kind: Kind = 'window';
    let bestScore = Infinity;
    for (let stretch = 0; !chosen && stretch < 4; stretch++) {
      const reach = first ? Infinity : HAND_SPEED * Math.max(0.06, gap / speed - REACTION);
      let found = 0;
      for (let attempt = 0; attempt < 24 && found < 4; attempt++) {
        const k = this.run > 0 || first ? 'window' : this.pick();
        const slabs = this.run > 0 ? this.runStep(opening) : PATTERNS[k]({ t, opening, rng });
        const score = this.judge(slabs, t, reach);
        if (score < 0) continue;
        found++;
        if (score < bestScore) {
          bestScore = score;
          chosen = slabs;
          kind = k;
          [this.best, this.next] = [this.next, this.best];
        }
      }
      if (!chosen) { gap += 5; this.relaxed++; }
    }
    if (!chosen) {
      // Never expected; a generous centred opening is always reachable from anywhere.
      chosen = wallWithOpening(0, 0, settings.openingStart * 1.3, settings.openingStart * 1.3);
      gap += 10;
      this.judge(chosen, 0, Infinity);
      [this.best, this.next] = [this.next, this.best];
    }

    this.measure(gap, speed, first);
    let camping = 0;
    for (let i = 0; i < CELLS; i++) camping += this.camp[i] &= this.best[i];
    if (!camping) this.camp.set(this.best);
    [this.prev, this.best] = [this.best, this.prev];

    const depth = depthOf(chosen);
    const s = this.cursor + gap;
    this.gates.push({ kind, s, depth, slabs: chosen, stage: this.stage, last });
    this.cursor = s + depth;
    if (this.run > 0) {
      this.run--;
    }
    this.recent.push(kind);
    if (this.recent.length > 2) this.recent.shift();
    if (last) { this.stage++; this.inStage = 0; this.run = 0; } else this.inStage++;
  }

  private pick(): Kind {
    let total = 0;
    const weight = (k: Kind, from: number, w: number) => {
      if (this.stage < from) return 0;
      const repeats = this.recent.filter((r) => r === k).length;
      // Newly introduced patterns get a little extra presence in their first stage.
      return w * (this.stage === from && from > 1 ? 1.6 : 1) * (repeats === 2 ? 0 : repeats ? 0.35 : 1);
    };
    for (const [k, from, w] of POOL) total += weight(k, from, w);
    // Stage 1 may legitimately exhaust its small pool only if every weight is zero.
    let at = this.rng() * total;
    for (const [k, from, w] of POOL) {
      at -= weight(k, from, w);
      if (at < 0) return k;
    }
    return 'window';
  }

  private runStep(opening: number): Slab[] {
    const size = opening * lerp(1, 1.3, this.run / 3);
    const lim = HALF - size / 2 - 0.25;
    this.runAt.x = clamp(this.runAt.x + (this.rng() - 0.5) * 2.2, -lim, lim);
    this.runAt.y = clamp(this.runAt.y + (this.rng() - 0.5) * 2.2, -lim, lim);
    return wallWithOpening(this.runAt.x, this.runAt.y, size, size);
  }

  /**
   * Fills `next` with the positions where the point clears every slab for the whole time it takes
   * to cross. Returns -1 when the gate is unfair, else a score: lower asks more of the player.
   */
  private judge(slabs: Slab[], t: number, reach: number): number {
    const r = this.settings.pointRadius;
    const need = r + lerp(0.34, 0.16, t);
    let safe = 0, camping = 0;
    for (let i = 0; i < CELLS; i++) {
      const ok = clears(slabs, this.gx[i], this.gy[i], r, need) ? 1 : 0;
      this.next[i] = ok;
      safe += ok;
      camping += ok & this.camp[i];
    }
    if (safe < 4) return -1;
    if (reach !== Infinity && this.worstMove(this.next, reach) > reach) return -1;
    return camping / safe + this.rng() * 0.35;
  }

  /** Largest, over all safe places in the previous gate, of the shortest move into this one. */
  private worstMove(next: Uint8Array, giveUp = Infinity): number {
    let worst = 0;
    for (let i = 0; i < CELLS; i++) {
      if (!this.prev[i]) continue;
      let near = Infinity;
      for (let j = 0; j < CELLS; j++) {
        if (!next[j]) continue;
        const dx = this.gx[i] - this.gx[j], dy = this.gy[i] - this.gy[j];
        const d = dx * dx + dy * dy;
        if (d < near) near = d;
      }
      if (near > worst) worst = near;
      if (worst > giveUp * giveUp) break;
    }
    return Math.sqrt(worst);
  }

  private measure(gap: number, speed: number, first: boolean): void {
    let safe = 0;
    for (let i = 0; i < CELLS; i++) safe += this.best[i];
    this.report = {
      safeCells: safe,
      worstMove: first ? 0 : this.worstMove(this.best),
      allowedMove: HAND_SPEED * (gap / speed - REACTION)
    };
  }
}

/** True if a point standing still at (x, y) keeps `need` of clearance through the crossing. */
export function clears(slabs: readonly Slab[], x: number, y: number, r: number, need: number): boolean {
  for (const slab of slabs) {
    const from = -slab.z + r, to = -(slab.z + slab.d) - r;
    const samples = slab.spin || slab.sx || slab.sy ? 5 : 1;
    for (let k = 0; k < samples; k++) {
      const rel = samples === 1 ? to : from + ((to - from) * k) / (samples - 1);
      if (crossSection(slab, rel, x, y) < need) return false;
    }
  }
  return true;
}
