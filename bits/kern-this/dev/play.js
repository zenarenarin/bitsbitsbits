// node dev/play.js <outdir> : full playthrough; real touch drag on round 1, then solves every round
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || 'dev/out'; require('fs').mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8766/dev/index.html');
  await page.waitForFunction(() => window.__kt && Object.keys(window.__kt.signs).length);
  await page.mouse.click(201, 600);
  await page.waitForFunction(() => window.__kt.state.s === 'PUZZLE_ACTIVE', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  // css position of a gap
  const gapCss = (wi, i) => page.evaluate(([wi, i]) => { const k = window.__kt; const w = k.activeWords()[wi]; const c = w.gapCenter(i); const s = (window.__ctx.width / k.view.dw) * k.view.scale; return { x: (c.x - Math.round(k.cam.x)) * s, y: (c.y - Math.round(k.cam.y)) * s, ref: w.ref[i], gap: w.gaps[i], s }; }, [wi, i]);
  // round 1: wrong check first, then drag M|A closed with a real mouse drag
  let g = await gapCss(0, 4);
  console.log('R1 gap', g);
  await page.mouse.move(g.x + 3, g.y); await page.mouse.down(); await page.mouse.move(g.x + 3 - (g.gap - g.ref - 4) * g.s, g.y, { steps: 8 }); await page.mouse.up();
  await page.click('.kt-check'); await page.waitForTimeout(1600);
  console.log('after first check:', await page.evaluate(() => [window.__kt.state.s, document.querySelector('.kt-cue').textContent]));
  g = await gapCss(0, 4);
  await page.mouse.move(g.x + 3, g.y); await page.mouse.down(); await page.mouse.move(g.x + 3 - (g.gap - g.ref) * g.s, g.y, { steps: 8 }); await page.mouse.up();
  console.log('gap now', (await gapCss(0, 4)).gap, 'ref', g.ref);
  await page.screenshot({ path: out + '/p-drag.png' });
  await page.click('.kt-check'); await page.waitForTimeout(1500);
  console.log('after second check:', await page.evaluate(() => [window.__kt.state.s, window.__kt.state.score]));
  await page.waitForTimeout(2600); await page.screenshot({ path: out + '/p-restored.png' });
  for (let r = 0; r < 10; r++) {
    await page.waitForFunction(() => ['LEVEL_COMPLETE', 'PUZZLE_ACTIVE', 'PAIR_SELECTED'].includes(window.__kt.state.s), null, { timeout: 12000 });
    let s = await page.evaluate(() => window.__kt.state.s);
    if (s === 'LEVEL_COMPLETE') {
      if (r === 9) break;
      await page.click('.kt-card .go');
      await page.waitForFunction(() => window.__kt.state.s === 'PUZZLE_ACTIVE', null, { timeout: 8000 });
    }
    const rr = await page.evaluate(() => window.__kt.state.round);
    // solve: for each broken pair select, nudge to ref (+1 off for variety), check
    for (;;) {
      const todo = await page.evaluate(() => { const k = window.__kt; const ws = k.activeWords(); for (let a = 0; a < ws.length; a++) for (let i = 0; i < ws[a].pairs; i++) if (ws[a].broken[i] && !ws[a].locked[i]) return { a, i, d: ws[a].ref[i] - ws[a].gaps[i] }; return null; });
      if (!todo) break;
      await page.evaluate(t => { const k = window.__kt; const w = k.activeWords()[t.a]; k.select(w, t.i); k.go('PAIR_SELECTED'); for (let n = 0; n < Math.abs(t.d); n++) k.nudge(Math.sign(t.d)); }, todo);
      await page.click('.kt-check'); await page.waitForTimeout(1500);
    }
    await page.waitForFunction(() => ['LEVEL_COMPLETE', 'GAME_OVER'].includes(window.__kt.state.s), null, { timeout: 12000 });
    console.log('round', rr + 1, 'done; score', await page.evaluate(() => window.__kt.state.score), 'progress', JSON.stringify(await page.evaluate(() => window.__progress && window.__progress.state.round)));
    if (rr === 9) { await page.screenshot({ path: out + '/p-last.png' }); await page.click('.kt-card .go'); break; }
  }
  await page.waitForFunction(() => window.__kt.state.s === 'GAME_OVER', null, { timeout: 8000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out + '/p-over.png' });
  console.log('pulse', JSON.stringify(await page.evaluate(() => window.__pulse)));
  await page.click('.kt-sum .go'); await page.waitForTimeout(4500);
  console.log('replay state', await page.evaluate(() => [window.__kt.state.s, window.__kt.state.round, window.__kt.state.score, window.__started]));
  console.log('errors:', errs.join('\n') || 'none');
  await browser.close();
})();
