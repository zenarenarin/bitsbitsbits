// node dev/record.js <framesdir> — renders a played session frame by frame at 30 fps of game time
// (manual clock via ?manual), so slow software WebGL can't make it stutter. Assemble with ffmpeg.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2] || '/tmp/ram-frames';
fs.mkdirSync(out, { recursive: true });
const FPS = 30, DT = 1000 / FPS;
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2 });
  await p.goto(`http://localhost:${srv.address().port}/dev/index.html?manual`);
  await p.waitForFunction(() => window.__ready && window.__loopUpdate);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Animation.enable');
  await p.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '.tapmark{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:2px solid rgba(242,234,211,.9);pointer-events:none;z-index:99;animation:tm .5s ease-out forwards}@keyframes tm{from{transform:scale(.4);opacity:1}to{transform:scale(1.3);opacity:0}}';
    document.head.appendChild(st);
    addEventListener('pointerdown', e => { const d = document.createElement('div'); d.className = 'tapmark'; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; document.body.appendChild(d); }, true);
  });
  let n = 0, rate = 0.25;
  const t0 = Date.now();
  async function frames(count) {
    for (let i = 0; i < count; i++) {
      const s = Date.now();
      await p.evaluate(dt => window.__loopUpdate(dt), DT);
      await p.screenshot({ path: `${out}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 });
      // keep CSS fades in step with game time: wall ms per frame vs 33 ms of game time
      const wall = Date.now() - s; const want = clamp(DT / wall, 0.02, 1);
      if (Math.abs(want - rate) / rate > 0.25) { rate = want; await cdp.send('Animation.setPlaybackRate', { playbackRate: rate }); }
    }
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sec = s => frames(Math.round(s * FPS));
  const until = async (fn, max = 60) => { for (let i = 0; i < max * FPS; i++) { if (await p.evaluate(fn)) return; await frames(1); } throw new Error('timeout'); };
  const tap = async id => { const [x, y] = await p.evaluate(id => window.__ram.view.subjects[id].hits()[0], id); await p.mouse.click(x, y); };
  await cdp.send('Animation.setPlaybackRate', { playbackRate: rate });
  await sec(2.5);
  await tap('lily'); await sec(1.8);                 // the pond can be played with before starting
  await p.click('.ram-btn');
  for (let round = 1; round <= 3; round++) {
    await until(() => window.__ram.game.state === 'PLAYER_TURN');
    await sec(0.6);
    const seq = await p.evaluate(() => window.__ram.game.sequence.slice());
    for (const id of seq) { await tap(id); await sec(0.62); }
  }
  await until(() => window.__ram.game.state === 'PLAYER_TURN');
  await sec(0.7);
  const seq = await p.evaluate(() => window.__ram.game.sequence.slice());
  await tap(seq[0]); await sec(0.7);
  await tap(['frog', 'firefly', 'heron', 'dragonfly', 'lily'].find(x => x !== seq[1] && x !== seq[0]));
  await until(() => window.__ram.game.state === 'GAME_OVER', 10);
  await sec(5);
  console.log('frames', n, 'game seconds', (n / FPS).toFixed(1), 'wall s', ((Date.now() - t0) / 1000).toFixed(0));
  await b.close(); srv.close();
});
