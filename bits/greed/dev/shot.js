// Headless phone screenshots of GREED (endless). node dev/shot.js <outdir> [script]
// Uses the dev hooks (window.__greed) to jump between depths and provoke states.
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
  const shot = async n => { await p.screenshot({ path: path.join(out, n + '.png') }); console.log('shot', n, JSON.stringify(await S())); };
  const wait = ms => p.waitForTimeout(ms);
  const S = () => p.evaluate(() => { const s = window.__greed.sim; return { state: s.state, m: Math.round(s.depthM()), o2: Math.round(s.o2), ms: s.mon.state, att: s.mon.attack && s.mon.attack.type + ':' + s.mon.attack.phase, score: s.run.score, cause: s.run.cause, screen: window.__greed.screen }; });
  // keep the diver alive for the pictures: jellies near it are moved aside, the predator's bite is ignored
  const shield = () => p.evaluate(() => {
    const s = window.__greed.sim;
    if (window.__shield) return; window.__shield = setInterval(() => {
      const d = s.diver;
      for (const j of s.world.jellies) if (Math.abs(j.y0 - d.y) < 3 && Math.abs(j.x0 - d.x) < 1.6) j.y0 -= 0; // drawn as-is
      if (s.state === 'PLAYING') s.o2 = Math.max(s.o2, window.__o2floor || 0);
    }, 50);
  });
  const jump = (m, o) => p.evaluate(([m, o]) => {
    const s = window.__greed.sim, d = s.diver, y = 0.9 - m / 2 - 1.8;
    d.y = y; d.maxDepth = m; s.mon.y = y - 20; if (o && o.x != null) { d.x = o.x; d.tx = o.x; }
    // clear the water right around the diver so the frame stays alive
    s.world.gen(y - 42);
    s.world.jellies = s.world.jellies.filter(j => { const keep = Math.abs(j.y0 - y) > 5; if (!keep) j.dead = true; return keep; });
    window.__greed.R.snapCamera();
  }, [m, o || {}]);
  await wait(1800); await shot('01_title');
  if (script === 'basic') {
    await p.mouse.move(200, 600); await p.mouse.down();
    await wait(2200); await shot('02_shallow');
    await p.mouse.move(120, 600, { steps: 8 }); await p.mouse.up();
    await jump(110, { x: 0 }); await wait(1500); await shot('03_olive');
    await p.evaluate(() => { window.__greed.sim.o2 = 18; }); await wait(1200); await shot('04_low_o2');
    await jump(300, { x: 0 }); await p.evaluate(() => { window.__greed.sim.o2 = 80; }); await wait(1400); await shot('05_teal');
    await jump(600, { x: -1 }); await wait(1400); await shot('06_midnight');
    // provoke the predator and capture its telegraphs
    await p.evaluate(() => { const s = window.__greed.sim; s.mon.interest = 120; s.mon.state = 'STALKING'; s.mon.t = 0; s.mon.dur = 0.1; s.mon.hideT = 0; });
    // an in-page autopilot answers each attack, so all three can be seen
    await p.evaluate(() => { const s = window.__greed.sim; window.__auto = setInterval(() => {
      const a = s.mon.attack, d = s.diver; if (!a || s.state !== 'PLAYING') return;
      let tx = d.tx - d.nudge;
      if (a.type === 'lunge' && a.targetX != null) { const off = 3.55; tx = Math.abs(a.targetX - off) < 4.4 && (d.x < a.targetX || a.targetX + off > 4.4) ? a.targetX - off : a.targetX + off; }
      if (a.type === 'sweep') tx = a.reach - a.side * 1.6;
      if (a.type === 'suction') { const off = 2.95; tx = d.x < a.cx ? a.cx - off : a.cx + off; if (Math.abs(tx) > 4.4) tx = d.x < a.cx ? a.cx + off : a.cx - off; tx -= s.flow.x * 0.6; }
      s.steer(Math.max(-4.5, Math.min(4.5, tx)) - d.nudge);
    }, 16); });
    const seen = {};
    for (let i = 0; i < 260 && Object.keys(seen).length < 6; i++) {
      await wait(150);
      await p.evaluate(() => { const s = window.__greed.sim, y = s.diver.y; s.o2 = 90; s.world.jellies.forEach(j => { if (Math.abs(j.y0 - y) < 9) { j.dead = true; } }); s.world.jellies = s.world.jellies.filter(j => !j.dead); if (s.mon.state === 'RECOVERING' && s.mon.t > 0.8) { s.mon.t = s.mon.dur; } });
      const s = await S();
      if (s.state !== 'PLAYING') break;
      if (s.att && /telegraph/.test(s.att) && !seen[s.att]) { seen[s.att] = 1; await shot('07_' + s.att.replace(':', '_')); }
      if (s.att && /execute/.test(s.att) && !seen[s.att + 'x']) { seen[s.att + 'x'] = 1; await shot('08_' + s.att.replace(':', '_')); }
    }
    let s = await S();
    if (s.state === 'PLAYING') { await jump(1300, { x: 1 }); await wait(1400); await shot('09_abyss'); }
    // let it end: run out of air
    s = await S();
    if (s.state === 'PLAYING') { await p.evaluate(() => { const s = window.__greed.sim; s.o2 = 0.5; s.world.pockets.forEach(q => { q.used = true; }); }); }
    for (let i = 0; i < 30; i++) { await wait(300); s = await S(); if (s.screen === 'result') break; }
    await wait(900); await shot('10_result');
    // immediate retry
    await p.mouse.click(200, 600); await wait(1500); await shot('11_retry');
  }
  console.log(logs.filter(l => !/GPU stall|swiftshader|Automatic fallback/i.test(l)).slice(0, 30).join('\n'));
  await b.close(); srv.close();
})();
