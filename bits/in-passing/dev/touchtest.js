// node dev/touchtest.js <route 0-11> — plays a route on an emulated phone using real
// touch events (finger down / finger up through CDP), frame by frame, and reports
// every ring caught, every fall and the delivery.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const plan = require('./autoplan'), S = require('./simload'), loadPlan = require('./plans_loader');
const root = path.join(__dirname, '..');
const ri = +(process.argv[2] || 3);
const { sched, t: solveT } = plan(S.ROUTES[ri], loadPlan(ri));
const srv = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(req.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d); }); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctxb = await b.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctxb.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const cdp = await ctxb.newCDPSession(pg);
  const touch = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 201, y: 330, id: 1 }] });
  await pg.goto(`http://localhost:${srv.address().port}/dev/index.html?unlock&manual`);
  await pg.waitForFunction(() => window.__step, null, { timeout: 60000 });
  await pg.evaluate(() => { for (let i = 0; i < 5; i++) window.__step(16); });
  await pg.evaluate(n => { for (let i = 0; i < 12; i++) document.querySelector('[data-a=prev]').click(); for (let i = 0; i < n; i++) document.querySelector('[data-a=next]').click(); }, ri);
  await pg.evaluate(() => { for (let i = 0; i < 10; i++) window.__step(16); });
  await touch('touchStart'); await touch('touchEnd');        // set off
  await pg.evaluate(() => window.__step(8.3334));
  const st0 = await pg.evaluate(() => window.__IP.mode);
  console.log('route', ri + 1, 'after tap:', st0, '| solver says', solveT.toFixed(2) + 's');
  const evs = []; let down = false;
  for (let i = 0; i < 120 * 140; i++) {
    const s = await pg.evaluate(() => { const S = window.__IP; return { t: S.t, mode: S.mode }; });
    if (s.mode === 'delivered') { evs.push('DELIVERED at ' + s.t.toFixed(2)); break; }
    const wantDown = sched.some(([a, r]) => s.t > a - 1e-6 && s.t < r - 1e-6);
    if (wantDown && !down) { await touch('touchStart'); down = true; }
    if (!wantDown && down) { await touch('touchEnd'); down = false; }
    const r = await pg.evaluate(() => { const S = window.__IP; const before = S.p.mode; window.__step(1000 / 120); return [before, S.p.mode, S.t, S.held]; });
    if (r[0] !== 'hang' && r[1] === 'hang') evs.push('caught a ring at ' + r[2].toFixed(2) + (r[3] ? ' (finger down)' : ''));
    if (r[0] === 'hang' && r[1] !== 'hang') evs.push('let go at ' + r[2].toFixed(2));
    if (r[1] === 'fall' && r[0] !== 'fall') evs.push('FELL at ' + r[2].toFixed(2));
  }
  console.log(evs.join('\n'));
  console.log('page errors:', errs.length ? errs : 'none');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
