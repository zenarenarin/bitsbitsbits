// Game state and the frame. States: ready -> playing -> over -> playing ...
import { Settings, SPAWN_AHEAD, clamp, difficulty, ease, lerp, makeRng } from './config';
import { sweep } from './collision';
import { Player } from './player';
import { Progression } from './progression';
import type { Ctx, Three } from './runtime';
import { GameScene } from './scene';
import { Spawner, speedAt } from './spawner';
import { Sound } from './audio';
import { Interface } from './ui';

/** Seconds the moment of contact stays on screen before the result. */
const RESULT_DELAY = 0.45;

type State = 'ready' | 'playing' | 'over';

export class Game {
  state: State = 'ready';
  travel = 0;
  speed = 0;
  readonly spawner: Spawner;
  readonly player: Player;
  readonly progress: Progression;

  private cleared = 0;
  private clock = 0;
  private sinceHit = 0;
  /** Eases time back in after the app returns to the foreground. */
  private wake = 1;
  private slow = { frames: 0, ms: 0 };

  constructor(
    private readonly ctx: Ctx, THREE: Three, readonly scene: GameScene,
    private readonly ui: Interface, private readonly sound: Sound, private readonly settings: Settings
  ) {
    this.spawner = new Spawner(settings, makeRng(seed()));
    this.player = new Player(THREE, scene, settings);
    this.progress = new Progression(ctx, () => this.refreshHud(), () => ui.warn('This score has not reached the leaderboard.'));
    this.arrange();
    ui.setSound(sound.on);
    ui.screen('start');
  }

  private arrange(): void {
    this.spawner.reset(makeRng(seed()));
    this.travel = 0;
    this.cleared = 0;
    this.speed = 0;
    this.spawner.update(0, SPAWN_AHEAD);
  }

  /** Begins a run, first or repeated, from a real touch. Nothing is reloaded. */
  start(): void {
    if (this.state === 'playing') return;
    if (this.state === 'over') this.arrange();
    this.state = 'playing';
    this.wake = 1;
    this.scene.flash = 0;
    this.scene.shake = 0;
    this.player.reset();
    this.progress.start();
    this.ctx.platform.start();
    this.sound.begin(1);
    this.refreshHud();
    this.ui.screen('play');
  }

  resumed(): void {
    this.wake = 0;
    this.player.letGo();
    this.slow = { frames: 0, ms: 0 };
  }

  private refreshHud(): void {
    const p = this.progress;
    this.ui.hud(p.score, Math.max(p.best, p.score), p.stage, p.stageProgress);
  }

  frame(dtMs: number): void {
    const dt = Math.min(dtMs, 80) / 1000;
    this.clock += dt;
    this.scene.moveCamera(dt, this.player);
    if (this.state === 'playing') this.play(dt); else this.idle(dt);

    this.scene.scrim += ((this.state === 'playing' ? 0.72 : 0) - this.scene.scrim) * ease(dt, 0.25);
    this.scene.update(this.player, this.travel, this.spawner.gates);
    this.player.draw(dt, this.state === 'ready' ? this.clock * 9 : this.travel);
    this.scene.render();
    this.ui.tick(dt);
    this.watchPace(dtMs);
  }

  private play(dt: number): void {
    const { settings, player, spawner, scene, progress } = this;
    this.wake = Math.min(1, this.wake + dt / 1.1);

    const t = difficulty(settings, progress.stage, progress.passed);
    // Runs open gently, then hold the speed the difficulty asks for.
    const want = speedAt(settings, t) * lerp(0.62, 1, clamp(this.travel / 40, 0, 1));
    this.speed = this.speed ? this.speed + (want - this.speed) * ease(dt, 0.6) : want;

    const before = this.travel;
    this.travel += this.speed * this.wake * dt;
    player.steer(dt);
    scene.dim += (1 - scene.dim) * ease(dt, 0.12);

    const at = sweep(spawner.gates, {
      x0: player.px, y0: player.py, x1: player.x, y1: player.y, travel0: before, travel1: this.travel
    }, player.radius);
    if (at >= 0) {
      // Hold everything at the exact moment of contact.
      player.x = lerp(player.px, player.x, at);
      player.y = lerp(player.py, player.y, at);
      this.travel = lerp(before, this.travel, at);
      this.crash();
      return;
    }

    progress.travelled(this.travel);
    for (const g of spawner.gates) {
      const end = g.s + g.depth + player.radius;
      if (end > this.travel) break;
      if (end <= this.cleared) continue;
      this.cleared = end;
      const stage = progress.gatePassed(g.last);
      if (stage) {
        this.ui.note(`Stage ${stage} clear`, 1.5);
        this.sound.cleared();
        this.sound.stage(stage + 1);
        this.ctx.platform.milestone('stage_clear', { stage });
        if (this.ctx.capabilities.haptics) this.ctx.platform.haptic('light');
      }
    }
    spawner.update(this.travel - 9, this.travel + SPAWN_AHEAD);
    this.refreshHud();
  }

  private crash(): void {
    this.state = 'over';
    this.sinceHit = 0;
    this.speed = 0;
    this.scene.flash = 0.85;
    this.scene.shake = 0.16;
    this.player.letGo();
    this.progress.travelled(this.travel);
    this.progress.finish();
    const { score, best, isBest, stage } = this.progress;
    this.ui.result(score, best, isBest);
    this.sound.hit(isBest);
    if (this.ctx.capabilities.haptics) this.ctx.platform.haptic('heavy');
    this.ctx.platform.fail({ score, stage });
  }

  private idle(dt: number): void {
    const { scene, player } = this;
    if (this.state === 'over') {
      const shown = this.sinceHit >= RESULT_DELAY;
      this.sinceHit += dt;
      if (!shown && this.sinceHit >= RESULT_DELAY) this.ui.screen('over');
      scene.flash *= 1 - ease(dt, 0.075);
      scene.shake *= 1 - ease(dt, 0.07);
      // Leave the moment of contact visible for a beat, then step back behind the result.
      if (this.sinceHit > RESULT_DELAY * 0.6) scene.dim += (0.2 - scene.dim) * ease(dt, 0.18);
      player.px = player.x;
      player.py = player.y;
      player.vx = 0;
    } else {
      player.px = player.x;
      player.py = player.y;
      player.moveTowards(Math.sin(this.clock * 0.7) * 1.5, 1.1 + Math.sin(this.clock * 1.1) * 0.7, dt, 0.3);
    }
  }

  /** Steps rendering down, never the rules, if the device cannot hold the pace. */
  private watchPace(dtMs: number): void {
    const s = this.slow;
    if (dtMs > 200) return;
    s.ms += dtMs;
    if (++s.frames < 75) return;
    if (s.ms / s.frames > 21.5) this.scene.degrade(this.ctx.nativeDpr);
    this.slow = { frames: 0, ms: 0 };
  }
}

const seed = (): number => (Math.random() * 0xffffffff) >>> 0;
