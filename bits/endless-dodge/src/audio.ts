// A low drone that tightens with the stages, and two stings. All of it is host-managed.
import type { Ctx } from './runtime';

export class Sound {
  on: boolean;
  private playing = false;

  constructor(private readonly ctx: Ctx) { this.on = ctx.storage.get('sound') !== false; }

  private run(fn: () => unknown): void {
    if (!this.ctx.capabilities.backgroundMusic) return;
    try {
      const r = fn();
      if (r instanceof Promise) r.catch((e) => console.warn('sound', e));
    } catch (e) { console.warn('sound', e); }
  }

  toggle(): void {
    this.on = !this.on;
    this.ctx.storage.set('sound', this.on);
    if (this.on) this.begin(1); else this.stop();
  }

  /** Call from a touch, so the audio context may unlock. */
  begin(stage: number): void {
    if (!this.on) return;
    this.run(() => this.ctx.music.unlock());
    if (!this.playing) {
      this.playing = true;
      this.run(() => this.ctx.music.play({
        preset: 'drone', id: 'tunnel', volume: 0.32, tempo: 76, intensity: 0.2, density: 0.25,
        scale: 'minorPentatonic', root: 55, filterCutoff: 900, fadeInMs: 900
      }));
    }
    this.run(() => this.ctx.music.setVolume(0.32, { fadeMs: 400 }));
    this.stage(stage);
  }

  stage(stage: number): void {
    if (this.on) this.run(() => this.ctx.music.setIntensity(Math.min(0.85, 0.2 + stage * 0.09), { fadeMs: 1200 }));
  }

  cleared(): void {
    if (this.on) this.run(() => this.ctx.music.sting('success', { volume: 0.14, root: 220 }));
  }

  hit(isBest: boolean): void {
    if (!this.on) return;
    this.run(() => this.ctx.music.setVolume(0.12, { fadeMs: 500 }));
    this.run(() => this.ctx.music.sting(isBest ? 'win' : 'danger', { volume: 0.22, root: isBest ? 220 : 82 }));
  }

  stop(): void {
    this.playing = false;
    this.run(() => this.ctx.music.stop({ fadeOutMs: 300 }));
  }
}
