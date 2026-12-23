// node dev/snippet.js <route> <tStart> <tEnd> <outdir> [speed=1] — renders only part of a run.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const plan = require('./autoplan'), S = require('./simload'), loadPlan = require('./plans_loader');
const root = path.join(__dirname, '..');
const [ri, t0, t1] = [+process.argv[2], +process.argv[3], +process.argv[4]];
const out = process.argv[5], speed = +(process.argv[6] || 1); fs.mkdirSync(out, { recursive: true });
const { sched } = plan(S.ROUTES[ri], loadPlan(ri));
const srv = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(req.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2 });
  await pg.goto(`http://localhost:${srv.address().port}/dev/index.html?unlock&manual`);
  await pg.waitForFunction(() => window.__step, null, { timeout: 60000 });
  await pg.evaluate(() => { for (let i = 0; i < 5; i++) window.__step(16); });
  await pg.evaluate(n => { for (let i = 0; i < 12; i++) document.querySelector('[data-a=prev]').click(); for (let i = 0; i < n; i++) document.querySelector('[data-a=next]').click(); }, ri);
  await pg.evaluate(sc => { window.__IP.auto = (S2) => { const t = S2.t; let held = false; for (const [a, r] of sc) { if (t > a + 1e-6 && t < r + 1e-6) held = true; if (t > a + 1e-6 && t <= a + 1 / 120 + 1e-6) S2.pressed = true; } S2.held = held; }; }, sched);
  await pg.mouse.click(201, 300);
  await pg.evaluate(t0 => { while (window.__IP.t < t0 - 0.6) window.__step(1000 / 30); }, t0);
  let f = 0;
  while (true) {
    await pg.evaluate(ms => window.__step(ms), 1000 / 30 * speed);
    await pg.screenshot({ path: `${out}/f${String(f++).padStart(5, '0')}.png` });
    if (await pg.evaluate(() => window.__IP.t) > t1) break;
  }
  console.log('frames', f);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
