// The shipped main.js in Chromium with real touch input. node dev/e2e.mjs [outdir]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const srv = await serve();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const phone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true };

async function open(query, options = phone, context) {
  const c = context ?? await browser.newContext(options);
  const p = await c.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(`${srv.url}/dev/index.html?${query}`);
  await p.waitForFunction(() => window.__booted || window.__initError);
  await p.waitForTimeout(250);
  const cdp = await c.newCDPSession(p);
  p.touch = (type, x, y, id = 1) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  // Pointer moves are delivered on the next frame; wait for it.
  p.moveTo = async (x, y) => { await p.touch('touchMove', x, y); await p.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)))); };
  p.calls = () => p.evaluate(() => window.__calls);
  p.text = (e) => p.evaluate((e) => document.querySelector(`[data-e="${e}"]`).textContent, e);
  p.visible = (e) => p.evaluate((e) => !document.querySelector(`[data-e="${e}"]`).classList.contains('ed-off'), e);
  p.shot = (n) => out && p.screenshot({ path: `${out}/${n}.png` });
  return p;
}
const count = (calls, n) => calls.filter((c) => c[0] === n).length;

const tests = {
  async 'full loop on the shipped file: start, die, retry, best'() {
    const p = await open('real');
    let calls = await p.calls();
    assert.equal(count(calls, 'ready'), 1);
    assert.equal(count(calls, 'start'), 0, 'no run before a touch');
    await p.shot('start');
    await p.touch('touchStart', 60, 640);
    await p.waitForTimeout(150);
    assert.equal(count(await p.calls(), 'start'), 1);
    assert.ok(await p.visible('hud'));
    // Parked off-centre, a run must end by itself.
    await p.waitForFunction(() => window.__calls.some((c) => c[0] === 'fail'), null, { timeout: 60000 });
    const first = Number(await p.text('final'));
    assert.ok(first > 0);
    await p.shot('hit');
    await p.waitForFunction(() => !document.querySelector('[data-e="over"]').classList.contains('ed-off'));
    assert.equal(await p.text('finalBest'), 'New best');
    calls = await p.calls();
    assert.equal(calls.find((c) => c[0] === 'submit')[2], first, 'submitted score is the shown score');
    await p.shot('over-0');
    await p.waitForTimeout(1500);
    await p.shot('over-1');
    assert.equal(Number(await p.text('final')), first, 'score is frozen after the hit');
    assert.equal(count(await p.calls(), 'fail'), 1, 'one collision, one game over');
    await p.touch('touchEnd');
    await p.touch('touchStart', 200, 300);
    await p.waitForTimeout(100);
    assert.equal(count(await p.calls(), 'start'), 1, 'touching the scene does not skip the result');
    await p.touch('touchEnd');
    const box = await p.locator('.ed-retry').boundingBox();
    await p.evaluate(() => {
      const list = window.__calls, push = list.push;
      addEventListener('pointerdown', () => { window.__down = performance.now(); }, true);
      list.push = (c) => { if (c[0] === 'start') window.__restart = performance.now() - window.__down; return push.call(list, c); };
    });
    await p.touch('touchStart', box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForFunction(() => window.__calls.filter((c) => c[0] === 'start').length === 2);
    const restart = await p.evaluate(() => window.__restart);
    assert.ok(restart < 60, `restart is immediate (${restart} ms)`);
    console.log(`   restart ${restart.toFixed(1)} ms after touch-down`);
    assert.ok(await p.visible('hud'));
    assert.ok(Number(await p.text('score')) < 20, 'score reset');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('ed:best'))), first);
    await p.touch('touchEnd');
    assert.equal(count(await p.calls(), 'start'), 2, 'the click after the touch does not start twice');
    // Best survives a reload.
    const q = await open('real', null, p.context());
    await q.touch('touchStart', 200, 400);
    await q.waitForTimeout(200);
    assert.match(await q.text('best'), new RegExp(`Best ${first}`));
    assert.deepEqual([...p.errors, ...q.errors], []);
  },

  async 'the point sits exactly under the finger, across the whole field'() {
    const p = await open('');
    await p.evaluate(() => { window.__manual = true; window.__game.scene.render = () => {}; });
    await p.touch('touchStart', 196, 420);
    let worst = 0;
    for (const [x, y] of [[196, 420], [60, 300], [330, 300], [330, 600], [60, 600], [196, 250], [120, 500]]) {
      await p.moveTo(x, y);
      const s = await p.evaluate(() => {
        const g = window.__game; g.spawner.gates.length = 0; g.travel = 0;
        const one = () => { g.frame(1000 / 60); g.spawner.gates.length = 0; g.travel = 0; };
        const at = () => { const v = g.player, c = g.scene.camera; const q = c.position.clone().set(v.x, v.y, 0).project(c); return [(q.x + 1) * innerWidth / 2, (1 - q.y) * innerHeight / 2]; };
        for (let i = 0; i < 6; i++) one();
        const early = at();
        for (let i = 0; i < 40; i++) one();
        return { early, settled: at(), touch: g.player.touching };
      });
      assert.ok(s.touch);
      const e = Math.hypot(s.early[0] - x, s.early[1] - y), f = Math.hypot(s.settled[0] - x, s.settled[1] - y);
      worst = Math.max(worst, f);
      assert.ok(e < 14, `within 100 ms the point is under the finger (${e.toFixed(1)} px)`);
      assert.ok(f < 1.5, `settled offset ${f.toFixed(2)} px`);
    }
    // Extremes stop at the wall, still inside the tunnel.
    await p.moveTo(2, 2);
    const w = await p.evaluate(() => { const g = window.__game; for (let i = 0; i < 60; i++) { g.frame(16); g.spawner.gates.length = 0; g.travel = 0; } return [g.player.x, g.player.y, g.player.radius]; });
    assert.ok(Math.abs(w[0]) <= 5 - w[2] + 1e-6 && Math.abs(w[1]) <= 5 - w[2] + 1e-6 && w[0] < -4.5 && w[1] > 4.5, `corner reachable: ${w}`);
    // Letting go leaves the point where it is.
    await p.touch('touchEnd');
    const still = await p.evaluate(() => { const g = window.__game, a = g.player.x; for (let i = 0; i < 20; i++) { g.frame(16); g.spawner.gates.length = 0; g.travel = 0; } return Math.abs(g.player.x - a); });
    assert.ok(still < 1e-6);
    console.log(`   worst settled offset ${worst.toFixed(2)} px`);
  },

  async 'a visible contact is what ends the run'() {
    const p = await open('');
    await p.evaluate(() => { window.__manual = true; window.__game.scene.render = () => {}; });
    await p.touch('touchStart', 196, 420);
    const r = await p.evaluate(async () => {
      const { crossSection } = await import('./vendor/logic.mjs');
      const g = window.__game, gaps = [];
      for (let n = 0; n < 40; n++) {
        if (g.state === 'over') g.start();
        g.player.press(1, 20 + Math.random() * 350, 200 + Math.random() * 450);
        let guard = 0;
        while (g.state === 'playing' && guard++ < 4000) g.frame(1000 / 60);
        const r = g.player.radius; let near = Infinity;
        for (const q of g.spawner.gates) for (const s of q.slabs) {
          const rel = q.s - g.travel, f = rel + s.z, dz = Math.max(f, -(f + s.d), 0);
          near = Math.min(near, Math.hypot(Math.max(crossSection(s, rel, g.player.x, g.player.y), 0), dz));
        }
        gaps.push(near - r);
      }
      return { min: Math.min(...gaps), max: Math.max(...gaps) };
    });
    assert.ok(r.max <= 1e-6, `no phantom hits (${r.max})`);
    assert.ok(r.min > -0.42, 'no deep penetration');
    console.log(`   surface distance at impact ${r.min.toFixed(3)} to ${r.max.toFixed(3)} units over 40 deaths`);
  },

  async 'long run: stages roll on, memory stays bounded'() {
    const p = await open('');
    await p.evaluate(() => { window.__manual = true; window.__game.scene.render = () => {}; });
    await p.touch('touchStart', 196, 420);
    const r = await p.evaluate(async () => {
      const { pilot } = await import('./pilot.mjs');
      const g = window.__game, info = g.scene.renderer.info.memory, before = { ...info };
      let peak = 0;
      for (let d = 500; d <= 6000; d += 500) { await pilot(g, d); peak = Math.max(peak, g.spawner.gates.length); }
      return { state: g.state, stage: g.progress.stage, score: g.progress.score, peak, before, after: { ...info }, slabs: g.scene.slabs.count };
    });
    assert.equal(r.state, 'playing');
    assert.ok(r.stage > 12, `stage ${r.stage}`);
    assert.ok(r.peak < 20 && r.slabs < 128);
    assert.deepEqual(r.after, r.before);
    const calls = await p.calls();
    assert.equal(count(calls, 'milestone'), r.stage - 1);
    console.log(`   score ${r.score}, stage ${r.stage}, at most ${r.peak} gates alive`);
  },

  async 'background, resize, legacy frame, failures, teardown'() {
    const p = await open('safeframe&failsubmit&cloudbest=900');
    await p.touch('touchStart', 196, 420);
    await p.waitForTimeout(300);
    assert.match(await p.text('best'), /Best 900/);
    await p.evaluate(() => window.__pause(true));
    const a = await p.evaluate(() => window.__game.travel);
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => window.__game.travel), a, 'paused in the background');
    await p.evaluate(() => { window.__pause(false); });
    assert.ok(await p.evaluate(() => window.__game.wake) < 0.5, 'time eases back in');
    await p.setViewportSize({ width: 852, height: 393 });
    await p.waitForTimeout(200);
    assert.ok(Math.abs(await p.evaluate(() => window.__game.scene.camera.aspect) - 852 / 393) < 0.01);
    await p.shot('landscape');
    await p.setViewportSize({ width: 360, height: 640 });
    await p.waitForFunction(() => !document.querySelector('[data-e="over"]').classList.contains('ed-off'), null, { timeout: 60000 });
    await p.waitForTimeout(900);
    await p.shot('small-over');
    assert.match(await p.text('warn'), /leaderboard/);
    assert.equal(await p.text('finalBest'), 'Best 900');
    const box = await p.locator('.ed-retry').boundingBox();
    assert.ok(box.y + box.height <= 640 - 120, 'Retry clears the logo area');
    await p.evaluate(() => window.__destroy());
    assert.deepEqual(p.errors, []);
    const q = await open('real&failthree');
    assert.match(await q.text('cue'), /could not load/);
    assert.equal(count(await q.calls(), 'error'), 1);
  }
};

// Rendering is in software here, so the two tests that really draw run apart from the rest.
const only = process.argv[3];
const results = await Promise.all(Object.entries(tests).filter(([n]) => !only || n.includes(only)).map(async ([name, fn]) => {
  try { await fn(); console.log('ok  ', name); return true; } catch (e) { console.log('FAIL', name, '\n', e.stack.split('\n').slice(0, 4).join('\n')); return false; }
}));
await browser.close(); srv.close();
process.exit(results.every(Boolean) ? 0 : 1);
