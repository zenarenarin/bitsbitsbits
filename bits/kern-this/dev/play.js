// node dev/play.js <outdir> : drives every mode with real taps/drags, screenshots key beats
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2]; require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8777/dev/index.html?top=59&bottom=34&logo');
  await p.waitForFunction(() => window.__kt && __kt.lines.length, null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '/a_intro.png' });
  await p.tap('[data-mode=fix]');
  const wait = s => p.waitForFunction(s => __kt.state === s, s, { timeout: 8000 });
  await wait('SELECT_PAIR');
  // real input: drag on the wrong gap toward the reference
  const g = await p.evaluate(() => { const ln = __kt.lines[0], i = ln.errIdx[0]; const r = document.querySelector('.kt-svg').getBoundingClientRect();
    const xs = []; let x = 0; for (let j = 0; j <= i + 1; j++) { xs.push(x); x += ln.glyphs[j].adv + (ln.cur[j] || 0); }
    const cx = ln.ox + ((xs[i] + ln.glyphs[i].maxR) + (xs[i + 1] + ln.glyphs[i + 1].minL)) / 2 * ln.size;
    return { x: cx + r.left, y: ln.base - 0.35 * ln.size + r.top, dx: (ln.ref[i] - ln.cur[i]) * ln.size / 0.55 }; });
  await p.mouse.move(g.x, g.y); await p.mouse.down(); 
  for (let s = 1; s <= 12; s++) await p.mouse.move(g.x + (s === 1 ? Math.sign(g.dx) * 8 : 0) + g.dx * s / 12 + (s > 1 ? Math.sign(g.dx) * 8 : 0), g.y);
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + '/b_adjust.png' });
  await p.mouse.up();
  console.log('after drag', await p.evaluate(() => { const ln = __kt.lines[0]; return ln.errIdx.map(i => Math.round((ln.cur[i] - ln.ref[i]) * 1000)); }));
  await p.tap('.kt-go'); await wait('FEEDBACK'); await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/c_feedback.png' });
  console.log(await p.evaluate(() => document.querySelector('.kt-msg').textContent));
  // remaining rounds: solve with noise via API, screenshot some
  for (let r = 1; r < 12; r++) {
    await p.tap('.kt-go'); await wait('SELECT_PAIR');
    const info = await p.evaluate(r => { const R = __kt.round; for (const ln of __kt.lines) if (ln.interactive) ln.errIdx.forEach((i, j) => { if (r % 4 !== 3 || j) { __kt.select({ line: ln, i }); __kt.setK(ln.ref[i] + (r % 3) * 0.009, true); } }); return R.kind + ' L' + R.level + ' ' + __kt.lines.map(l => l.spec.text).join('/'); }, r);
    if (r === 6 || r === 9 || r === 11) await p.screenshot({ path: out + `/d_round${r + 1}.png` });
    await p.tap('.kt-go'); await wait('FEEDBACK'); await p.waitForTimeout(700);
    if (r === 6 || r === 11) await p.screenshot({ path: out + `/e_fb${r + 1}.png` });
    console.log(r + 1, info, await p.evaluate(() => document.querySelector('.kt-msg').textContent));
  }
  await p.tap('.kt-go'); await wait('GAME_OVER'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/f_over.png' });
  // quick mode
  await p.tap('.kt-menu'); await p.waitForTimeout(800); await p.tap('[data-mode=quick]'); await wait('SELECT_PAIR');
  await p.screenshot({ path: out + '/g_quick.png' });
  const box = await p.evaluate(() => { const ln = __kt.lines[0]; const r = document.querySelector('.kt-svg').getBoundingClientRect(); return { x: ln.cx + r.left, y: ln.base - 0.3 * ln.size + r.top }; });
  await p.tap('body', { position: box }); await wait('FEEDBACK'); await p.waitForTimeout(700);
  await p.screenshot({ path: out + '/h_quickfb.png' });
  for (let r = 1; r < 8; r++) { await p.tap('.kt-go'); await wait('SELECT_PAIR'); await p.evaluate(() => __kt.chooseAB(__kt.round.good)); await wait('FEEDBACK'); }
  await p.tap('.kt-go'); await wait('GAME_OVER');
  // specimen (unlocked now)
  await p.tap('.kt-menu'); await p.waitForTimeout(800); await p.tap('[data-mode=spec]'); await wait('SELECT_PAIR');
  await p.waitForTimeout(300); await p.screenshot({ path: out + '/i_spec.png' });
  console.log('errors', errs, await p.evaluate(() => window.__errors));
  await b.close();
})();
