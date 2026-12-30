import { DEFAULTS, Settings } from './config';
import { Game } from './game';
import { GameScene } from './scene';
import { Interface } from './ui';
import { Sound } from './audio';
import type { Ctx, Three } from './runtime';

/** True only in the build used by dev/*.mjs; removed from main.js. */
declare const DEV: boolean;

const KNOBS: Record<keyof Settings, string> = {
  startSpeed: 'start_speed', topSpeed: 'top_speed', openingStart: 'opening_start', openingEnd: 'opening_end',
  spacing: 'spacing', rampStages: 'ramp_stages', pointRadius: 'point_radius', touchLift: 'touch_lift',
  bank: 'bank', glow: 'glow'
};

function readSettings(ctx: Ctx): Settings {
  const out = { ...DEFAULTS };
  for (const k of Object.keys(KNOBS) as (keyof Settings)[]) {
    const v = ctx.tune?.number(KNOBS[k]);
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

async function init(ctx: Ctx): Promise<void> {
  const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'background' });
  canvas.style.background = '#000';
  const ui = new Interface(ctx);
  ctx.loadFont('Space Grotesk', 'space-grotesk', '1.0.0', { weight: '300 700', display: 'swap' })
    .catch((e) => console.warn('font', e));

  let THREE: Three;
  let scene: GameScene;
  const settings = readSettings(ctx);
  try {
    THREE = await ctx.importModule('three', '0.164.1');
    scene = new GameScene(THREE, canvas, settings);
  } catch (e) {
    ctx.platform.error({ stage: 'renderer', message: String((e as Error)?.message ?? e) });
    ui.root.querySelector('[data-e="cue"]')!.textContent = 'The 3D view could not load. Close and reopen to try again.';
    ctx.markVisualReady('error');
    ctx.platform.ready();
    throw e;
  }
  let gone = false;
  ctx.onDestroy(() => { gone = true; scene.dispose(); });

  const sound = new Sound(ctx);
  ctx.onResize(() => { scene.resize(ctx.width, ctx.height, ctx.nativeDpr); ui.layout(); scene.scrimPx = ui.hudBottom * 1.5; }, { immediate: true });
  const game = new Game(ctx, THREE, scene, ui, sound, settings);

  const local = (e: PointerEvent): [number, number, number] => {
    const r = canvas.getBoundingClientRect();
    return [e.pointerId, e.clientX - r.left, e.clientY - r.top];
  };
  const begin = (e: PointerEvent, target: Element) => {
    e.preventDefault();
    try { target.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    game.start();
    game.player.press(...local(e));
  };

  ctx.listen(canvas, 'pointerdown', (e: PointerEvent) => {
    if (e.button > 0) return;
    if (game.state === 'ready') begin(e, canvas);
    else if (game.state === 'playing') {
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      game.player.press(...local(e));
      ctx.platform.interact();
    }
  });
  // Retry starts on touch-down and the same finger keeps control, so a new run is one gesture.
  ctx.listen(ui.retry, 'pointerdown', (e: PointerEvent) => { if (e.button <= 0 && game.state === 'over') begin(e, ui.retry); });
  ctx.listen(ui.retry, 'click', () => { if (game.state === 'over') game.start(); });
  ctx.listen(ui.sound, 'click', () => { sound.toggle(); ui.setSound(sound.on); });

  for (const target of [canvas, ui.retry]) {
    ctx.listen(target, 'pointermove', (e: PointerEvent) => {
      // A mouse steers without a held button; a finger must be down.
      if (e.pointerType === 'mouse' && game.state === 'playing' && !game.player.touching) game.player.press(...local(e));
      game.player.drag(...local(e));
    });
    const end = (e: PointerEvent) => { if (e.pointerType !== 'mouse') game.player.release(e.pointerId); };
    ctx.listen(target, 'pointerup', end);
    ctx.listen(target, 'pointercancel', end);
  }

  game.frame(16);
  ctx.markVisualReady('first-frame');
  ctx.platform.ready();
  ctx.game.loop({
    maxDeltaMs: 80,
    update: (dt) => { if (!gone) game.frame(dt); },
    onResume: () => game.resumed()
  });
  if (DEV) (window as any).__game = game;
}

(window as any).plethoraBit = {
  meta: {
    title: 'Endless Dodge',
    runtime: 'plethora-bit@2',
    tags: ['arcade', 'dodge', 'endless', '3d'],
    permissions: ['haptics', 'backgroundMusic', 'storage']
  },
  init
};
