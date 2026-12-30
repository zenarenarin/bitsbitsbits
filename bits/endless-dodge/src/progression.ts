// Score, best and stage progress. Score is simply the distance survived.
import { gatesInStage } from './config';
import type { Ctx } from './runtime';

const BOARD = 'score';
const KEY = 'best';

export class Progression {
  score = 0;
  best = 0;
  isBest = false;
  stage = 1;
  passed = 0;
  private attempt = 0;
  private readonly track;

  constructor(private readonly ctx: Ctx, private readonly onBest: () => void, private readonly onSaveFailed: () => void) {
    this.track = ctx.game.score();
    const stored = Number(ctx.storage.get(KEY));
    if (Number.isFinite(stored) && stored > 0) this.best = Math.floor(stored);
    // The account's accepted best survives a reinstall; the stored one covers offline play.
    Promise.resolve()
      .then(() => this.track.rank(BOARD, { scope: 'global', period: 'all_time' }))
      .then((r) => {
        const v = r?.viewerRank?.value;
        if (typeof v === 'number' && v > this.best) { this.best = Math.floor(v); this.onBest(); }
      })
      .catch((e) => console.warn('best score unavailable', e));
  }

  start(): void {
    this.attempt++;
    this.score = 0;
    this.isBest = false;
    this.stage = 1;
    this.passed = 0;
    this.track.reset();
  }

  travelled(distance: number): void {
    const s = Math.max(0, Math.floor(distance));
    if (s === this.score) return;
    this.score = s;
    this.track.set(s);
  }

  /** Counts a cleared gate. Returns the stage just cleared, or 0. */
  gatePassed(last: boolean): number {
    this.passed = Math.min(this.passed + 1, gatesInStage(this.stage));
    if (!last) return 0;
    this.passed = 0;
    return this.stage++;
  }

  get stageProgress(): number { return this.passed / gatesInStage(this.stage); }

  finish(): void {
    if (this.score > this.best) {
      this.best = this.score;
      this.isBest = true;
      this.ctx.storage.set(KEY, this.best);
    }
    if (this.score <= 0) return;
    const run = this.attempt;
    Promise.resolve()
      .then(() => this.track.submit(BOARD, { metadata: { stage: this.stage } }))
      .catch((e) => {
        console.warn('score not submitted', e);
        if (run === this.attempt) this.onSaveFailed();
      });
  }
}
