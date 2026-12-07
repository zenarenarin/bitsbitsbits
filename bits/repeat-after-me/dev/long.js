// node dev/long.js — plays six rounds correctly through the real input path, then fails; checks lengths and score
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 402, height: 874 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/dev/index.html`);
  await p.waitForFunction(() => window.__ready);
  await p.click('.ram-btn');
  for (let round = 1; round <= 6; round++) {
    await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 60000 });
    const seq = await p.evaluate(() => window.__ram.game.sequence.slice());
    const repeats = seq.some((id, i) => i && seq[i - 1] === id);
    // tap quickly: taps during the action lock must be buffered, not lost
    for (const id of seq) { await p.evaluate(id => window.__ram.tap(id), id); await p.waitForTimeout(120); }
    await p.waitForFunction(() => window.__ram.game.state === 'ROUND_COMPLETE' || window.__ram.game.state === 'OBSERVING', null, { timeout: 20000 });
    console.log('round', round, 'len', seq.length, 'repeats', repeats, 'score', await p.evaluate(() => window.__ram.game.score));
  }
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 60000 });
  const exp = await p.evaluate(() => window.__ram.game.sequence[0]);
  await p.evaluate(id => window.__ram.tap(['frog', 'lily'].find(x => x !== id)), exp);
  await p.waitForFunction(() => window.__ram.game.state === 'GAME_OVER', null, { timeout: 10000 });
  console.log('summary', await p.evaluate(() => window.__ram.game.summary()), 'errors', errs);
  await p.click('text=PLAY AGAIN');
  await p.waitForFunction(() => window.__ram.game.state === 'OBSERVING');
  console.log('replay ok, level', await p.evaluate(() => window.__ram.game.level), 'score', await p.evaluate(() => window.__ram.game.score));
  await b.close(); srv.close();
});
