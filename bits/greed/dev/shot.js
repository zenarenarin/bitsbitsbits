// Headless phone screenshots of GREED. node dev/shot.js <outdir> [script]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '/tmp/greed-shots';
fs.mkdirSync(out, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
(async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); if (process.env.NO_OFFSCREEN) await p.addInitScript(() => { delete window.OffscreenCanvas; });
  const logs = [];
  p.on('console', m => logs.push(m.type() + ': ' + m.text()));
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await p.goto(`http://localhost:${port}/dev/index.html`);
  await p.waitForFunction(() => window.__greed || window.__initError, null, { timeout: 30000 });
  const err = await p.evaluate(() => window.__initError);
  if (err) { console.log('INIT ERROR', err); }
  const script = process.argv[3] || 'basic';
  const shot = async n => { await p.screenshot({ path: path.join(out, n + '.png') }); console.log('shot', n); };
  const wait = ms => p.waitForTimeout(ms);
  const S = () => p.evaluate(() => { const s = window.__greed.sim; return { state: s.state, y: s.diver.y, cy: s.creature.y, cs: s.creature.state, haul: s.run.haul, att: s.creature.attack && s.creature.attack.type + ':' + s.creature.attack.phase }; });
  await wait(600); await shot('00_intro');
  await wait(3600); await shot('01_title');
  if (script === 'basic') {
    await p.mouse.move(250, 500); await p.mouse.down();
    await wait(2500); await shot('02_dive'); console.log(await S());
    await p.mouse.move(150, 500, { steps: 8 });
    await wait(4000); await shot('03_dive_deeper'); console.log(await S());
    // force awareness to show the creature states
    await p.evaluate(() => { window.__greed.sim.aware = 50; });
    await wait(3500); await shot('04_awake'); console.log(await S());
    await p.evaluate(() => { window.__greed.sim.aware = 80; });
    await wait(3000); await shot('05_hunting'); console.log(await S());
    await p.mouse.up();
    for (let i = 0; i < 24; i++) { await wait(500); const s = await S(); if (s.att && /telegraph/.test(s.att)) { await shot('06_' + i + '_' + s.att.replace(':', '_')); } if (s.state !== 'ASCENDING') break; }
    await wait(2500); await shot('07_result'); console.log(await S());
  }
  console.log(logs.filter(l => !/GPU stall|swiftshader/i.test(l)).slice(0, 30).join('\n'));
  await b.close(); srv.close();
})();
