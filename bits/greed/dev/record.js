// Record full runs to video on a virtual clock (smooth regardless of render speed).
// node dev/record.js <out.mp4> [seed1] [seed2]       SHOTS=<dir> also saves a PNG at the first
// occurrence of each kind of moment (attack telegraphs, steal, shock, escape, bank, ...).
// The playtest bot from dev/bots.js plays inside the page through the real input path:
// hold to dive, let go to escape, one finger dragging relative to where it landed.
// A marker shows the finger.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { makeBot, ARCH } = require('./bots');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '/tmp/greed.mp4';
const seeds = [+(process.argv[3] || 1003), +(process.argv[4] || 1001)];
const FPS = 30, W = 402, H = 874, DPR = +(process.env.DPR || 2);
const RUNS = (process.env.RUNS || 'human:110').split(',').map(r => r.split(':'));
const SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);

const POLICY = `(() => {
  const makeBot = ${makeBot.toString()};
  const ARCH = ${JSON.stringify(ARCH)};
  const B = window.__bot = {};
  B.reset = (arch, seed) => { const g = window.__greed; B.t = 0; B.fn = makeBot(g.sim, ARCH[arch], g.G.makeRng(seed * 7 + 3), g.G); };
  B.want = dt => { const g = window.__greed, s = g.sim; B.t += dt; return s.isPlaying() || s.state === 'READY' ? B.fn(B.t) : { tx: s.diver.x, hold: false }; };
  // copy the simulation's events as the game drains them, for picking moments to snapshot
  const sim = window.__greed.sim, drain = sim.drain; B.ev = [];
  sim.drain = () => { const e = drain(); for (const x of e) B.ev.push(x.type + (x.kind ? ':' + x.kind : '') + (x.phase ? ':' + x.phase : '') + (x.to && x.type === 'state' ? ':' + x.to : '')); return e; };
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
  const fy = H * 0.5;
  const seenShot = {};
  const KEYS = /^(collect:relic|collect:abyssal|attack:\w+:telegraph|attack:\w+:execute|steal|shock|escape|bank|vent|turnBack|gasp|guard|checkpoint|reveal|trove|state:POCKET|state:DOWN|death)/;
  for (let ri = 0; ri < RUNS.length; ri++) {
    const [arch, capS] = RUNS[ri];
    let fx = W / 2, held = false;
    await p.evaluate(([a, sd]) => window.__bot.reset(a, sd), [arch, seeds[ri] || 1]);
    let st, pend = [];
    if (ri > 0) { await p.mouse.move(fx, fy); await p.mouse.down(); held = true; } // a touch on the results screen dives again
    for (let i = 0; i < FPS * +capS; i++) {
      const want = await p.evaluate(() => window.__bot.want(1 / 30));
      st = await p.evaluate(() => { const g = window.__greed, s = g.sim; return { tx: s.diver.tx - s.diver.nudge, upp: g.unitsPerPx(), state: s.state, screen: g.screen }; });
      if (st.state === 'DYING' || st.state === 'DOWN' || st.state === 'GAME_OVER') {
        // a lost dive: the card, then a hold dives again from the checkpoint (the expedition goes on)
        if (held) { await p.mouse.up(); held = false; await p.evaluate(() => window.__bot.finger(0, 0, false)); }
        for (let k = 0; k < FPS * 6; k++) { await tick(); const sc = await p.evaluate(() => window.__greed.screen); if (sc === 'down' || sc === 'result') break; }
        if (await p.evaluate(() => window.__greed.screen === 'result')) break;
        await secs(1.6);
        await p.mouse.move(fx, fy); await p.mouse.down(); held = true;
        await p.evaluate(([x, y]) => window.__bot.finger(x, y, true), [fx, fy]);
        await tick();
        continue;
      }
      // hold to dive, release to escape: the finger goes down and up for real
      if (want.hold && !held) { await p.mouse.move(fx, fy); await p.mouse.down(); held = true; }
      else if (!want.hold && held && st.state === 'DIVING') { await p.mouse.up(); held = false; }
      // during the escape the bot steers with a fresh touch (which never dives)
      if (!held && st.state === 'ESCAPING' && Math.abs(want.tx - st.tx) > 0.25) { await p.mouse.move(fx, fy); await p.mouse.down(); held = true; }
      if (held && (st.state === 'BANKING' || st.state === 'POCKET') && !want.hold) { await p.mouse.up(); held = false; }
      if (held && st.state !== 'BANKING') {
        // move the finger by the change the bot wants, through the game's own drag gain (1.35)
        const dxPx = (want.tx - st.tx) / (st.upp * 1.35);
        if (Math.abs(dxPx) > 0.2) { fx = Math.max(4, Math.min(W - 4, fx + dxPx)); await p.mouse.move(fx, fy); }
      }
      await p.evaluate(([x, y, on]) => window.__bot.finger(x, y, on), [fx, fy, held]);
      await tick();
      if (SHOTS) {
        const ev = await p.evaluate(() => window.__bot.ev.splice(0));
        for (const k of ev) { const m = k.match(KEYS); if (m && !seenShot[m[1]]) { seenShot[m[1]] = 1; pend.push([m[1], 4]); } }
        for (const q of pend) if (--q[1] === 0) await p.screenshot({ path: path.join(SHOTS, String(frame).padStart(5, '0') + '_' + q[0].replace(/:/g, '_') + '.png') });
        pend = pend.filter(q => q[1] > 0);
      }
    }
    if (held) { await p.mouse.up(); held = false; }
    await p.evaluate(() => window.__bot.finger(0, 0, false));
    // if the cap came first, the last dive ends the honest way: let go and bank it
    for (let i = 0; i < FPS * 14; i++) { await tick(); const s = await p.evaluate(() => { const g = window.__greed; return g.screen + ':' + g.sim.state; }); if (s.startsWith('result') || s.endsWith('POCKET') || s.startsWith('down')) break; }
    const r = await p.evaluate(() => { const s = window.__greed.sim, e = s.exp; return { banked: e.banked, cpM: Math.round(e.cpM), lives: e.lives, depthM: Math.round(s.run.depthM), dives: s.run.dives, banks: s.run.banks, deaths: s.run.deaths, attacks: s.run.attacks, dodges: s.run.dodges }; });
    console.log(arch, JSON.stringify(r), 'at', (frame / FPS).toFixed(1) + 's');
    await secs(2.5);
    // the next run is a new expedition
    if (ri < RUNS.length - 1) { await p.evaluate(() => { const g = window.__greed; if (g.screen !== 'result') { g.loadExpedition(true); } }); await p.mouse.move(W / 2, fy); }
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('frames', frame, 'seconds', (frame / FPS).toFixed(1), logs.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
