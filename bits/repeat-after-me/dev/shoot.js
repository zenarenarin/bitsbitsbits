// node dev/shoot.js <outdir> [w h]  — serves this folder, opens the harness, screenshots title, demo, turn, result
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2] || '/tmp/ram';
const W = +(process.argv[3] || 402), H = +(process.argv[4] || 874);
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(d); }); }).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto(`http://localhost:${port}/dev/index.html`);
  await p.waitForFunction(() => window.__ready || window.__initError, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/1-title.png' });
  await p.click('.ram-btn');
  await p.waitForTimeout(2200);
  await p.screenshot({ path: out + '/2-demo.png' });
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 20000 });
  const seq = await p.evaluate(() => window.__ram.game.sequence.slice());
  // tap each subject at its hit centre, like a player
  for (const id of seq) {
    const [x, y] = await p.evaluate(id => window.__ram.view.subjects[id].hits()[0], id);
    await p.mouse.click(x, y); await p.waitForTimeout(450);
  }
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + '/3-round.png' });
  await p.waitForFunction(() => window.__ram.game.state === 'PLAYER_TURN', null, { timeout: 25000 });
  const exp = await p.evaluate(() => window.__ram.game.sequence[0]);
  const wrong = ['frog', 'firefly', 'heron', 'dragonfly', 'lily'].find(i => i !== exp);
  const [x, y] = await p.evaluate(id => window.__ram.view.subjects[id].hits()[0], wrong);
  await p.mouse.click(x, y); await p.waitForTimeout(250);
  await p.screenshot({ path: out + '/4-wrong.png' });
  await p.waitForTimeout(3200);
  await p.screenshot({ path: out + '/5-result.png' });
  console.log('state', await p.evaluate(() => window.__ram.game.state), 'score', await p.evaluate(() => window.__ram.game.score));
  console.log('errors', errs.slice(0, 10));
  await b.close(); srv.close();
});
