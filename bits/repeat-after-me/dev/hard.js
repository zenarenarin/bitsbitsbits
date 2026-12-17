// node dev/hard.js — jumps to level 7 (doubles + patience), plays it correctly, then idles until TOO SLOW
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 402, height: 874 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://localhost:${srv.address().port}/dev/index.html`);
  await p.waitForFunction(() => window.__ready);
  await p.click('.ram-btn');
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 60000 });
  for (const id of await p.evaluate(() => window.__ram.game.sequence.slice())) { await p.evaluate(id => window.__ram.tap(id), id); await p.waitForTimeout(150); }
  await p.waitForFunction(() => window.__ram.game.state === 'ROUND_COMPLETE', null, { timeout: 20000 });
  await p.evaluate(() => { window.__ram.game.level = 6; });       // next round is level 7
  await p.waitForFunction(() => window.__ram.game.state === 'OBSERVING');
  const note = await p.textContent('.ram-note');
  // force a double into the sequence to exercise the lock
  const seq = await p.evaluate(() => { const g = window.__ram.game; g.sequence[2] = g.sequence[1]; if (g.sequence[3] === g.sequence[2]) g.sequence[3] = ['frog', 'lily'].find(x => x !== g.sequence[2]); return g.sequence.slice(); });
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 60000 });
  const turnNote = await p.textContent('.ram-note');
  for (const id of seq) { await p.evaluate(id => window.__ram.tap(id), id); await p.waitForTimeout(100); }
  await p.waitForFunction(() => window.__ram.game.state === 'ROUND_COMPLETE', null, { timeout: 30000 });
  console.log('level 7 cleared, len', seq.length, 'score', await p.evaluate(() => window.__ram.game.score));
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  const bar = await p.evaluate(() => { const e = document.querySelector('.ram-pat'); return { hidden: e.classList.contains('ram-hide'), t: e.firstChild.style.transform }; });
  await p.screenshot({ path: process.argv[2] || 'hard.png' });
  const t0 = Date.now();
  await p.waitForFunction(() => window.__ram.game.state === 'WRONG_INPUT', null, { timeout: 20000 });
  const phase = await p.textContent('.ram-phase');
  await p.waitForFunction(() => window.__ram.game.state === 'GAME_OVER', null, { timeout: 10000 });
  console.log({ note, turnNote, bar, phase, waitedMs: Date.now() - t0 + 2500, summary: await p.evaluate(() => window.__ram.game.summary()), errs });
  await b.close(); srv.close();
});
