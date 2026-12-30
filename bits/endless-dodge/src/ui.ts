// Interface: plain white type. During play the scene itself darkens slightly behind the HUD.
import type { Ctx } from './runtime';

const CSS = `
.ed{position:absolute;inset:0;color:#fff;font-family:"Space Grotesk",Inter,system-ui,-apple-system,sans-serif;
  font-weight:400;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none;
  padding:var(--t) var(--r) var(--b) var(--l);box-sizing:border-box}
.ed *{box-sizing:border-box;margin:0}
.ed-hud{position:absolute;left:var(--l);right:var(--r);top:var(--t);display:flex;justify-content:space-between;
  align-items:flex-start;transition:opacity .3s}
.ed-score{font-size:34px;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ed-small{font-size:13px;line-height:1.3;letter-spacing:.01em;font-variant-numeric:tabular-nums;opacity:.72;margin-top:6px}
.ed-stage{text-align:right;font-size:13px;line-height:1.3;opacity:.72;padding-top:3px}
.ed-bar{width:64px;height:2px;background:rgba(255,255,255,.28);margin:7px 0 0 auto;overflow:hidden}
.ed-bar i{display:block;height:100%;background:#fff;transform-origin:0 50%;transform:scaleX(0);transition:transform .25s}
.ed-note{position:absolute;left:0;right:0;top:24%;text-align:center;font-size:22px;letter-spacing:.01em;opacity:0;
  transition:opacity .35s}
.ed-panel{position:absolute;left:var(--l);right:var(--r);bottom:var(--b);display:flex;flex-direction:column;
  transition:opacity .3s}
.ed-title{font-size:min(17vw,88px);line-height:.9;letter-spacing:-.045em;font-weight:500}
.ed-line{font-size:17px;line-height:1.4;margin-top:18px}
.ed-cue{font-size:17px;margin-top:34px;display:flex;align-items:center;gap:12px}
.ed-cue i{width:12px;height:12px;border-radius:50%;background:#fff;animation:ed-breathe 1.8s ease-in-out infinite}
@keyframes ed-breathe{50%{transform:scale(.55);opacity:.5}}
.ed-final{font-size:min(27vw,140px);line-height:.86;letter-spacing:-.055em;font-weight:500;margin-left:-.04em;
  font-variant-numeric:tabular-nums}
.ed-best{font-size:17px;margin-top:18px}
.ed-warn{font-size:13px;opacity:.7;margin-top:6px;min-height:17px}
.ed-retry{pointer-events:auto;appearance:none;border:0;border-radius:0;background:#fff;color:#000;font:inherit;font-weight:500;font-size:19px;
  height:60px;width:100%;max-width:420px;margin-top:22px;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
.ed-retry:active{background:#cfcfcf}
.ed-retry:focus-visible{outline:2px solid #fff;outline-offset:4px}
.ed-sound{pointer-events:auto;appearance:none;border:0;background:none;color:inherit;font:inherit;font-size:13px;padding:14px 0 14px 24px;
  margin:-14px 0 0;cursor:pointer;touch-action:none;opacity:.72;-webkit-tap-highlight-color:transparent}
.ed-off{opacity:0!important;visibility:hidden;pointer-events:none!important}
.ed-off *{pointer-events:none!important}
@media (max-height:520px){.ed-title{font-size:56px}.ed-final{font-size:72px}.ed-cue{margin-top:14px}}
`;

export class Interface {
  readonly root: HTMLElement;
  readonly retry: HTMLButtonElement;
  readonly sound: HTMLButtonElement;
  private readonly el: Record<string, HTMLElement> = {};
  private shown = { score: -1, best: -1, stage: -1, bar: -1 };
  private noteLeft = 0;

  constructor(private readonly ctx: Ctx) {
    this.root = ctx.createRoot({ layer: 'overlay', input: 'passthrough' });
    this.root.innerHTML = `<style>${CSS}</style>
      <div class="ed">
        <div class="ed-hud ed-off" data-e="hud">
          <div><div class="ed-score" data-e="score">0</div><div class="ed-small" data-e="best"></div></div>
          <div class="ed-stage"><span data-e="stage">Stage 1</span><div class="ed-bar"><i data-e="bar"></i></div></div>
        </div>
        <div class="ed-hud" data-e="top" style="justify-content:flex-end"><button class="ed-sound" type="button" data-e="sound"></button></div>
        <div class="ed-note" data-e="note" aria-live="polite"></div>
        <div class="ed-panel" data-e="start">
          <h1 class="ed-title">Endless<br>Dodge</h1>
          <p class="ed-line">Guide the light. Touch nothing.</p>
          <p class="ed-cue"><i></i><span data-e="cue">Touch and hold to start</span></p>
        </div>
        <div class="ed-panel ed-off" data-e="over">
          <div class="ed-final" data-e="final">0</div>
          <p class="ed-best" data-e="finalBest"></p>
          <p class="ed-warn" data-e="warn"></p>
          <button class="ed-retry" type="button" data-e="retry">Retry</button>
        </div>
      </div>`;
    this.root.querySelectorAll<HTMLElement>('[data-e]').forEach((n) => { this.el[n.dataset.e!] = n; });
    this.retry = this.el.retry as HTMLButtonElement;
    this.sound = this.el.sound as HTMLButtonElement;
    this.layout();
  }

  /** Lower edge of the HUD in CSS px. */
  get hudBottom(): number { return (this.ctx.contentSafeArea ?? this.ctx.safeArea).top + 90; }

  layout(): void {
    const a = this.ctx.contentSafeArea ?? this.ctx.safeArea, s = this.root.style;
    s.setProperty('--t', `${Math.max(a.top, 0) + 16}px`);
    s.setProperty('--b', `${Math.max(a.bottom, 0) + 20}px`);
    s.setProperty('--l', `${Math.max(a.left, 0) + 20}px`);
    s.setProperty('--r', `${Math.max(a.right, 0) + 20}px`);
  }

  private show(name: string, on: boolean): void { this.el[name].classList.toggle('ed-off', !on); }

  screen(which: 'start' | 'play' | 'over'): void {
    this.show('start', which === 'start');
    this.show('over', which === 'over');
    this.show('hud', which === 'play');
    this.show('top', which !== 'play');
    if (which !== 'play') this.hideNote();
  }

  setSound(on: boolean): void { this.sound.textContent = on ? 'Sound on' : 'Sound off'; }

  hud(score: number, best: number, stage: number, progress: number): void {
    const s = this.shown;
    if (s.score !== score) this.el.score.textContent = String((s.score = score));
    if (s.best !== best) this.el.best.textContent = (s.best = best) > 0 ? `Best ${best}` : '';
    if (s.stage !== stage) this.el.stage.textContent = `Stage ${(s.stage = stage)}`;
    if (s.bar !== progress) this.el.bar.style.transform = `scaleX(${(s.bar = progress).toFixed(3)})`;
  }

  note(text: string, seconds: number): void {
    this.el.note.textContent = text;
    this.el.note.style.opacity = '1';
    this.noteLeft = seconds;
  }
  private hideNote(): void { this.noteLeft = 0; this.el.note.style.opacity = '0'; }

  tick(dt: number): void {
    if (this.noteLeft > 0 && (this.noteLeft -= dt) <= 0) this.hideNote();
  }

  result(score: number, best: number, isBest: boolean): void {
    this.el.final.textContent = String(score);
    this.el.finalBest.textContent = isBest ? 'New best' : `Best ${best}`;
    this.el.warn.textContent = '';
  }
  warn(text: string): void { this.el.warn.textContent = text; }
}
