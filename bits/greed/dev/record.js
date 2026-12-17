// Record full endless runs to video on a virtual clock (smooth regardless of render speed).
// node dev/record.js <out.mp4> [seed1] [seed2]
// The playtest bot from dev/bots.js plays inside the page through the real input path:
// one finger, relative drag. A marker shows the finger.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { makeBot, ARCH } = require('./bots');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '/tmp/greed.mp4';
const seeds = [+(process.argv[3] || 1003), +(process.argv[4] || 1001)];
const FPS = 30, W = 402, H = 874, DPR = 2;
const RUNS = (process.env.RUNS || 'skilled:70,greedy:50').split(',').map(r => r.split(':'));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);

const POLICY = `(() => {
  const makeBot = ${makeBot.toString()};
  const ARCH = ${JSON.stringify(ARCH)};
  const B = window.__bot = {};
  B.reset = (arch, seed) => { const g = window.__greed; B.t = 0; B.fn = makeBot(g.sim, ARCH[arch], g.G.makeRng(seed * 7 + 3), g.G); };
  B.want = dt => { const g = window.__greed, s = g.sim; B.t += dt; return s.isPlaying() ? B.fn(B.t) : s.diver.x; };
  const f = document.createElement('div');
  f.style.cssText = 'position:fixed;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,246,220,0.2);border:2px solid rgba(255,246,220,0.5);pointer-events:none;z-index:99999;opacity:0;transition:opacity .15s,transform .15s;';
  document.body.appendChild(f);
  B.finger = (x, y, on) => { f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.opacity = on ? 1 : 0; f.style.transform = on ? 'scale(1)' : 'scale(1.6)'; };
})();`;

(async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const logs = []; p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.addInitScript(s => { window.__GREED_SEEDS = s.slice(); }, [seeds[0], seeds[1]]);
  await p.clock.install({ time: 1700000000000 });
  await p.clock.pauseAt(1700000001000);
  await p.goto(`http://localhost:${port}/dev/index.html`);
  for (let i = 0; i < 400; i++) { await p.clock.runFor(50); if (await p.evaluate(() => !!(window.__greed || window.__initError))) break; }
  const ie = await p.evaluate(() => window.__initError && String(window.__initError)); if (ie) throw new Error(ie);
  await p.evaluate(POLICY);

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=804:1748:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  let frame = 0, acc = 0;
  const tick = async () => {
    acc += 1000 / FPS; const ms = Math.floor(acc); acc -= ms; await p.clock.runFor(ms);
    const buf = await p.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    frame++; if (process.env.DBG && frame % 150 === 0) console.log('frame', frame);
  };
  const secs = async s => { const n = Math.round(s * FPS); for (let i = 0; i < n; i++) await tick(); };
  const fy = H * 0.74;
  for (let ri = 0; ri < RUNS.length; ri++) {
    const [arch, capS] = RUNS[ri];
    // touch: starts (or restarts) the dive; the finger then drags relative to where it landed
    let fx = W / 2;
    await p.mouse.move(fx, fy); await p.mouse.down();
    await p.evaluate(([a, sd]) => window.__bot.reset(a, sd), [arch, seeds[ri] || 1]);
    let st;
    for (let i = 0; i < FPS * +capS; i++) {
      const want = await p.evaluate(() => window.__bot.want(1 / 30));
      st = await p.evaluate(() => { const g = window.__greed, s = g.sim; return { tx: s.diver.tx - s.diver.nudge, upp: g.unitsPerPx(), playing: s.isPlaying(), screen: g.screen }; });
      if (!st.playing) break;
      // move the finger by the change the bot wants, through the game's own drag gain (1.35)
      const dxPx = (want - st.tx) / (st.upp * 1.35);
      if (Math.abs(dxPx) > 0.2) { fx = Math.max(4, Math.min(W - 4, fx + dxPx)); await p.mouse.move(fx, fy); }
      await p.evaluate(([x, y]) => window.__bot.finger(x, y, true), [fx, fy]);
      await tick();
    }
    await p.mouse.up(); await p.evaluate(() => window.__bot.finger(0, 0, false));
    // if the cap ended the run first, let it end the honest way: the air runs out
    if ((await p.evaluate(() => window.__greed.sim.isPlaying()))) await p.evaluate(() => { const s = window.__greed.sim; s.world.pockets.forEach(q => { q.used = true; }); s.o2 = 0.4; });
    for (let i = 0; i < FPS * 8; i++) { await tick(); if (await p.evaluate(() => window.__greed.screen === 'result')) break; }
    const r = await p.evaluate(() => { const s = window.__greed.sim; return { cause: s.run.cause, score: s.run.score, depthM: Math.round(s.run.depthM), attacks: s.run.attacks, dodges: s.run.dodges, pockets: s.run.pockets }; });
    console.log(arch, JSON.stringify(r), 'at', (frame / FPS).toFixed(1) + 's');
    await secs(3.5);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('frames', frame, 'seconds', (frame / FPS).toFixed(1), logs.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
