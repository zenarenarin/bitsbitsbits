// Record a full playthrough to video on a virtual clock (smooth regardless of render speed).
// node dev/record.js <out.mp4> [seedEscape] [seedCaught]
// A bot plays through the real input path (press to dive, release to escape) and
// steers the way a relative drag would; a finger marker shows the hold.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '/tmp/greed.mp4';
const seeds = [+(process.argv[3] || 29), +(process.argv[4] || 6)];
const FPS = 30, W = 402, H = 874, DPR = 2;
const types = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);

// the bot, injected into the page; mirrors dev/bots.js (skilled, then aggressive)
const POLICY = `(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const B = { huntT: 0, seen: null, decided: null, arch: 'skilled' };
  window.__bot = B;
  const rockAhead = (s, x, dir, range) => { const d = s.diver; for (const b of s.world.rocks) { const dy = (b.y - d.y) * dir; if (dy < 0 || dy > range) continue; if (Math.abs(b.x - x) < b.r + 0.5) return b; } return null; };
  const freeX = (s, pref, dir, HW) => { for (let k = 0; k <= 46; k++) for (const sg of [1, -1]) { const x = clamp(pref + sg * k * 0.2, -HW, HW); if (!rockAhead(s, x, dir, 3.2)) return x; } return pref; };
  B.reset = arch => { B.arch = arch; B.huntT = 0; B.seen = null; B.decided = null; };
  // returns { tx, release }
  B.step = (dt) => {
    const s = window.__greed.sim, d = s.diver, c = s.creature, HW = 4.6, JAW = 1.9;
    let release = false;
    if (s.isDiving()) {
      if (B.arch === 'skilled') release = (c.state >= 3 && (B.huntT += dt) > 1.5) || -d.y > 125;
      else release = s.run.count.abyssal >= 1 || -d.y > 142;
    }
    let tx = d.x;
    if (s.isDiving()) {
      let best = null, bv = -1;
      for (const tr of s.world.treasures) {
        if (tr.taken) continue; const dy = d.y - tr.y;
        if (dy < 0.5 || dy > 14 || Math.abs(tr.x - d.x) > dy + 0.5) continue;
        const v = tr.value * (B.arch !== 'skilled' && tr.type === 'abyssal' ? 5 : 1) / (1 + dy * 0.1);
        if (v > bv) { bv = v; best = tr; }
      }
      tx = best ? best.x : d.x * 0.98;
      tx = freeX(s, tx, -1, HW);
    }
    if (s.isDiving() || s.state === 'ASCENDING') {
      if (s.state === 'ASCENDING') tx = d.x * 0.9;
      const a = c.attack;
      if (a && a !== B.seen) { B.seen = a; B.t0 = s.t; B.decided = null; }
      if (a && s.t - B.t0 > 0.14 && a.phase !== 'recover') {
        if (a.type === 'lunge' && a.targetX != null) {
          if (B.decided == null) { const L = a.targetX - JAW - 1, R = a.targetX + JAW + 1; let side = Math.abs(L - d.x) < Math.abs(R - d.x) ? -1 : 1; if (L < -HW) side = 1; if (R > HW) side = -1; B.decided = B.arch === 'reckless' ? d.x : side > 0 ? R : L; }
          tx = B.decided;
        } else if (a.type === 'sweep') tx = B.arch === 'reckless' ? d.x : a.reach - a.side * 1.6;
        else if (a.type === 'current') tx = -a.dir * 2;
      }
      for (const db of s.debris) if (Math.abs(db.x - tx) < 1.2 && db.y > d.y) tx = db.x + (tx >= db.x ? 1.5 : -1.5);
      for (const j of s.world.jellies) { const jx = s.jellyPos(j); if (Math.abs(j.y - d.y) < 3.5 && Math.abs(jx - tx) < 1.2) tx = jx + (tx > jx ? 1.6 : -1.6); }
      if (!(a && a.type === 'lunge' && a.phase !== 'recover')) tx = freeX(s, tx, s.isDiving() ? -1 : 1, HW);
      s.steer(tx - d.nudge);
    }
    return { tx, release, state: s.state, screen: window.__greed.screen };
  };
  // finger marker
  const f = document.createElement('div');
  f.style.cssText = 'position:fixed;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,246,220,0.22);border:2px solid rgba(255,246,220,0.55);pointer-events:none;z-index:99999;opacity:0;transition:opacity .15s,transform .15s;';
  document.body.appendChild(f);
  B.finger = (x, y, on) => { f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.opacity = on ? 1 : 0; f.style.transform = on ? 'scale(1)' : 'scale(1.6)'; };
})();`;

(async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const logs = []; p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.addInitScript(s => { window.__GREED_SEEDS = s; }, seeds);
  await p.clock.install({ time: 1700000000000 });
  await p.clock.pauseAt(1700000001000);
  const L = m => process.env.DBG && console.error('[rec]', m, Date.now() % 100000);
  L('goto'); await p.goto(`http://localhost:${port}/dev/index.html`); L('loaded');
  for (let i = 0; i < 400; i++) { await p.clock.runFor(50); if (await p.evaluate(() => !!(window.__greed || window.__initError))) break; }
  const ie = await p.evaluate(() => window.__initError && String(window.__initError)); if (ie) throw new Error(ie);
  L('booted'); await p.evaluate(POLICY); L('policy');

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=804:1748:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  let frame = 0, acc = 0;
  const tick = async () => {
    // one render per video frame (the sim substeps at 120 Hz inside the game)
    acc += 1000 / FPS; const ms = Math.floor(acc); acc -= ms; await p.clock.runFor(ms);
    const buf = await p.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    frame++; if (process.env.DBG && frame % 30 === 0) console.log('frame', frame, Date.now() % 100000);
  };
  const secs = async s => { const n = Math.round(s * FPS); for (let i = 0; i < n; i++) await tick(); };
  const fingerY = H * 0.78;
  const fingerX = tx => W / 2 + tx * 26;
  const playRun = async arch => {
    await p.evaluate(a => window.__bot.reset(a), arch);
    await p.mouse.move(W / 2, fingerY); await p.mouse.down();
    let held = true, st;
    for (let i = 0; i < FPS * 90; i++) {
      st = await p.evaluate(() => window.__bot.step(1 / 30));
      if (process.env.DBG && i % 30 === 0) console.log(i, JSON.stringify(st), await p.evaluate(() => { const s = window.__greed.sim; return [s.diver.y.toFixed(1), s.creature.state, s.run.haul]; }));
      await p.evaluate(([x, y, on]) => window.__bot.finger(x, y, on), [fingerX(st.tx), fingerY, held]);
      if (held && st.release) { await p.mouse.up(); held = false; }
      if (st.screen === 'result') break;
      await tick();
    }
    const r = await p.evaluate(() => { const s = window.__greed.sim; return { result: s.run.result, haul: s.run.haul, attacks: s.run.attacks, dodges: s.run.dodges, depthM: Math.round(s.diver.maxDepth * 2) }; });
    console.log(arch, JSON.stringify(r), 'at', (frame / FPS).toFixed(1) + 's');
    return r;
  };

  // RUNS=skilled,aggressive (default). 'reckless' takes the abyssal and misreads the attacks.
  const runs = (process.env.RUNS || 'skilled,aggressive').split(',');
  await secs(+(process.env.TITLE_S || 5.5)); // title: glide up from the deep
  for (const arch of runs) {
    await playRun(arch);                    // a tap on the result starts the next dive at once
    await p.evaluate(() => window.__bot.finger(0, 0, false));
    await secs(4);                          // YOU GOT AWAY. / TOO GREEDY.
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('frames', frame, 'seconds', (frame / FPS).toFixed(1), logs.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
