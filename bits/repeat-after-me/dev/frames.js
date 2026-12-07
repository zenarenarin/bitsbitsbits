// node dev/frames.js <outdir>  — each subject's action sampled at six moments, as a contact sheet per subject
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2] || '/tmp/ram';
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 402, height: 874 } });
  await p.goto(`http://localhost:${srv.address().port}/dev/index.html`);
  await p.waitForFunction(() => window.__ready); await p.waitForTimeout(400); await p.evaluate(() => { window.__RAM_FREEZE = true; });
  for (const id of ['frog', 'firefly', 'heron', 'dragonfly', 'lily']) {
    const durs = { frog: 1050, firefly: 950, heron: 1150, dragonfly: 1200, lily: 1100 };
    await p.evaluate(id => { window.__ram.view.subjects[id].activate(1); }, id);
    let t = 0;
    for (const f of [0.1, 0.25, 0.4, 0.5, 0.7, 0.9]) {
      const target = f * durs[id];
      // freeze time by stepping the scene directly
      await p.evaluate(ms => { const V = window.__ram.view; for (let r = ms; r > 0; r -= 16) V.update(Math.min(16, r)); V.render(); }, target - t); t = target;
      await p.screenshot({ path: `${out}/${id}-${Math.round(f * 100)}.png` });
    }
    await p.evaluate(ms => { window.__ram.view.update(ms); }, 2000);
  }
  await b.close(); srv.close();
});
