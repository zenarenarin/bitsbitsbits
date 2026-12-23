// Browser checks in Chromium with real input events.   node dev/play.js [folder for screenshots]
const path = require('path'), http = require('http'), fs = require('fs'), assert = require('assert');
const { chromium, devices } = require('playwright');
const root = path.join(__dirname, '..'), out = process.argv[2] || null; if (out) fs.mkdirSync(out, { recursive: true });
const IPHONE = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, ISLAND = '&top=62&bottom=108';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(b); }); }).listen(0);
  const port = srv.address().port, browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  let failed = 0;
  async function scene(name, view, query, fn) {
    const c = await browser.newContext(view), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon|404/.test(m.text()) && errs.push(m.text()));
    try {
      await p.goto(`http://127.0.0.1:${port}/dev/index.html?${query}`); await p.waitForFunction('window.__SLD');
      const T = {
        p, get: e => p.evaluate(e), shot: n => (out ? p.screenshot({ path: path.join(out, n + '.png') }) : null), until: (e, ms) => p.waitForFunction(e, null, { timeout: ms || 15000, polling: 30 }),
        cdp: await c.newCDPSession(p), async touch(type, x, y) { await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); }
      };
      await fn(T); assert.deepStrictEqual(errs, []); console.log('  ok  ' + name);
    } catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + (errs.length ? 'page: ' + [...new Set(errs)].slice(0, 3).join(' / ') + '\n      ' : '') + e.message.split('\n').slice(0, 6).join('\n      ')); await T_shot(p, name); }
    await c.close();
  }
  const T_shot = async (p, n) => { if (out) await p.screenshot({ path: path.join(out, 'FAIL-' + n.replace(/\W+/g, '-') + '.png') }).catch(() => {}); };
  const css = x => `(__SLD.L.fx + ${x}) * __SLD.L.css`;
  // follow the next present with a real finger until cond holds
  async function follow(T, cond, ms, y) { const end = Date.now() + ms; while (Date.now() < end) { const [done, x] = await T.get(`[!!(${cond}), (()=>{const s=__SLD.sim,n=s.next()||s.plans[0];return n?${css('n.x')}:null})()]`); if (done) return true; if (x !== null) await T.touch('touchMove', x, y); await T.p.waitForTimeout(16); } return false; }

  const jobs = [
    ['touch: first touch starts, sleigh tracks the finger, catches score, no vertical movement', IPHONE, 'best=100' + ISLAND, async T => {
      await T.p.waitForTimeout(2600); await T.shot('title');
      await T.touch('touchStart', 100, 700); await T.until("__SLD.mode==='play'"); await T.p.waitForTimeout(400);
      for (const x of [100, 300, 201, 60]) { await T.touch('touchMove', x, 640); await T.p.waitForTimeout(250); const sx = await T.get(css('__SLD.sim.sleigh.x')); assert(Math.abs(sx - x) < 3, `finger ${x} sleigh ${sx}`); }
      await T.touch('touchMove', 5, 640); await T.p.waitForTimeout(200); assert.strictEqual(await T.get('__SLD.sim.sleigh.x'), 12);
      await T.touch('touchMove', 399, 640); await T.p.waitForTimeout(200); assert.strictEqual(await T.get('__SLD.sim.sleigh.x'), await T.get('__SLD.L.fw-12')); await T.shot('right-edge');
      assert(await follow(T, '__SLD.sim.caught>=7', 40000, 760)); await T.shot('play');
      const s = await T.get('({score:__SLD.sim.score,lives:__SLD.sim.lives,mode:__SLD.mode})'); assert(s.score >= 70); assert.strictEqual(s.mode, 'play');
      const n = await T.get("__calls.filter(c=>c[0]==='start').length"); assert.strictEqual(n, 1);
      const pos = await T.get('[__SLD.L.sleighTop/__SLD.L.h,__SLD.L.base/(__SLD.L.h)]'); assert(pos[0] > 0.78 && pos[1] < 0.9, 'sleigh band ' + pos);
    }],
    ['losing: three misses, one life each, result, then a one-tap restart from zero', IPHONE, 'best=999999' + ISLAND, async T => {
      await T.touch('touchStart', 201, 760); await T.touch('touchEnd'); await T.until("__SLD.mode==='play'");
      await T.get("window.__iv=setInterval(()=>{const s=__SLD.sim,n=s.next();if(n)s.sleigh.target=n.x>s.trees[0].toX+70?12:__SLD.L.fw-12},10)");
      await T.until('__SLD.sim.lives===2', 20000); await T.p.waitForTimeout(120); await T.shot('miss');
      await T.until("__SLD.mode==='over'", 30000); await T.get('clearInterval(__iv)');
      await T.touch('touchStart', 201, 500); await T.touch('touchEnd'); assert.strictEqual(await T.get('__SLD.mode'), 'over', 'a stray tap must not skip the result');
      await T.until("__SLD.board.state==='ready'"); await T.p.waitForTimeout(1300); await T.shot('over');
      const c = await T.get("[__SLD.sim.missed,__calls.filter(c=>c[0]==='fail').length,__calls.filter(c=>c[0]==='submit').length]"); assert.deepStrictEqual(c, [3, 1, 1]);
      await T.touch('touchStart', 201, 500); await T.p.waitForTimeout(60); const s = await T.get('({m:__SLD.mode,l:__SLD.sim.lives,s:__SLD.sim.score,w:__SLD.sim.wave,n:__SLD.sim.presents.length,k:__SLD.sim.streak})'); assert.deepStrictEqual(s, { m: 'play', l: 3, s: 0, w: 1, n: 0, k: 0 });
    }],
    ['keyboard: arrows and A/D, straight stops, pause, resume, mute', { viewport: { width: 1280, height: 720 } }, 'best=0', async T => {
      const k = T.p.keyboard; await k.down('ArrowLeft'); await T.until("__SLD.mode==='play'"); await T.p.waitForTimeout(700); assert.strictEqual(await T.get('__SLD.sim.sleigh.x'), 12); await k.up('ArrowLeft');
      await k.down('d'); await T.p.waitForTimeout(300); await k.up('d'); await T.p.waitForTimeout(40); const x = await T.get('__SLD.sim.sleigh.x'); assert(x > 45 && x < 110, 'x ' + x); await T.p.waitForTimeout(200); assert.strictEqual(await T.get('__SLD.sim.sleigh.x'), x, 'drifts after release');
      await k.down('a'); await k.down('ArrowRight'); await T.p.waitForTimeout(100); assert(await T.get('__SLD.sim.sleigh.x') > x); await k.up('a'); await k.up('ArrowRight');
      await T.p.waitForTimeout(1800); await T.shot('desktop');
      await k.press('p'); const t = await T.get('__SLD.sim.t'); await T.p.waitForTimeout(400); assert.strictEqual(await T.get('__SLD.sim.t'), t); assert.strictEqual(await T.get('__SLD.mode'), 'paused'); await T.shot('paused');
      await k.press('Enter'); await T.until("__SLD.mode==='play'", 3000); await k.press('m'); assert.strictEqual(await T.get('__SLD.audio.muted'), true);
    }],
    ['pause button, sound button, focus loss, resize mid-run', IPHONE, 'x=1' + ISLAND, async T => {
      const [bx, by] = await T.get('[(__SLD.L.fx+__SLD.L.fw-9)*__SLD.L.css,(__SLD.L.top+9)*__SLD.L.css]');
      await T.touch('touchStart', bx, by); await T.touch('touchEnd'); assert.deepStrictEqual(await T.get('[__SLD.mode,__SLD.audio.muted]'), ['title', true]);
      await T.touch('touchStart', 201, 700); await T.touch('touchEnd'); await T.until('__SLD.sim.presents.length>0');
      await T.touch('touchStart', bx, by); await T.touch('touchEnd'); assert.strictEqual(await T.get('__SLD.mode'), 'paused');
      await T.touch('touchStart', 201, 600); await T.touch('touchEnd'); await T.until("__SLD.mode==='play'", 3000);
      await T.get("window.dispatchEvent(new Event('blur'))"); assert.strictEqual(await T.get('__SLD.mode'), 'paused');
      await T.touch('touchStart', 201, 600); await T.touch('touchEnd'); await T.until("__SLD.mode==='play'", 3000); const before = await T.get('[__SLD.sim.lives,__SLD.sim.score]');
      await T.p.setViewportSize({ width: 360, height: 640 }); await T.p.waitForTimeout(200); assert.strictEqual(await T.get('__SLD.mode'), 'paused'); assert.deepStrictEqual(await T.get('[__SLD.sim.lives,__SLD.sim.score]'), before);
      await T.touch('touchStart', 180, 400); await T.until("__SLD.mode==='play'", 3000); assert(await follow(T, '__SLD.sim.caught>=3', 25000, 520));
    }],
    ['small phone and offline leaderboard', { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'board=fail&bottom=120', async T => {
      await T.p.waitForTimeout(1500); await T.shot('small-title'); await T.touch('touchStart', 160, 400); await T.touch('touchEnd'); await T.until("__SLD.mode==='play'");
      await T.get("window.__iv=setInterval(()=>{const s=__SLD.sim,n=s.next();if(n)s.sleigh.target=n.x>s.trees[0].toX+70?12:__SLD.L.fw-12},10)"); await T.until("__SLD.mode==='over'&&__SLD.board.state==='failed'", 30000); await T.p.waitForTimeout(1200); await T.shot('small-over');
      await T.touch('touchStart', 160, 300); await T.p.waitForTimeout(60); assert.strictEqual(await T.get('__SLD.mode'), 'play');
    }],
    ['late result of an old run cannot touch the new one', IPHONE, 'board=slow' + ISLAND, async T => {
      await T.touch('touchStart', 201, 700); await T.touch('touchEnd'); await T.until("__SLD.mode==='play'"); await T.get('__SLD.sim.lives=1');
      await T.get("window.__iv=setInterval(()=>{const s=__SLD.sim,n=s.next();if(n)s.sleigh.target=n.x>s.trees[0].toX+70?12:__SLD.L.fw-12},10)"); await T.until("__SLD.mode==='over'", 20000); await T.get('clearInterval(__iv)'); await T.p.waitForTimeout(900);
      await T.touch('touchStart', 201, 700); await T.p.waitForTimeout(3000); assert.strictEqual(await T.get('__SLD.board'), null); assert.strictEqual(await T.get('__SLD.mode'), 'play');
    }],
    ['sound: starts from a gesture, is audible, never clips, mutes to silence', IPHONE, 'best=100' + ISLAND, async T => {
      await T.get(`(()=>{const c=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...r){if(d instanceof AudioDestinationNode){const a=this.context.createAnalyser();a.fftSize=2048;c.call(this,a);const b=new Float32Array(2048);window.__peak=0;setInterval(()=>{a.getFloatTimeDomainData(b);for(const v of b)__peak=Math.max(__peak,Math.abs(v))},20)}return c.call(this,d,...r)}})()`);
      await T.touch('touchStart', 201, 760); await T.touch('touchEnd'); await T.touch('touchStart', 201, 760); await T.until('window.__peak>0.02', 5000); await T.get('__peak=0');
      assert(await follow(T, '__SLD.sim.caught>=3', 20000, 760)); const pk = await T.get('__peak'); console.log('      peak level ' + pk.toFixed(2)); assert(pk > 0.05 && pk < 0.98, 'peak ' + pk);
      await T.get('__SLD.audio.setMuted(true)'); await T.p.waitForTimeout(400); await T.get('__peak=0'); await T.p.waitForTimeout(500); assert(await T.get('__peak') < 0.003);
    }],
    ['late waves: busy screen, danger music, steady frames, clean teardown', IPHONE, 'best=100' + ISLAND, async T => {
      await T.touch('touchStart', 201, 760); await T.until("__SLD.mode==='play'");
      await T.get("(()=>{const s=__SLD.sim;window.__song=new Set();for(let i=0;i<120*230;i++){const n=s.next();if(n)s.sleigh.target=n.x;s.step(1/120)}})()");
      await T.get("window.__ft=[];(()=>{let l=performance.now();const f=t=>{__ft.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()");
      await T.until('__SLD.sim.presents.length>=4', 20000); await T.shot('late'); await follow(T, 'false', 4000, 760);
      const w = await T.get('[__SLD.sim.wave,__SLD.sim.lives,__SLD.audio.song]'); assert(w[0] >= 8, 'wave ' + w); 
      await T.get('__SLD.sim.lives=1'); await T.p.waitForTimeout(150); assert.strictEqual(await T.get('__SLD.audio.song'), 'bells'); await T.shot('last-life');
      const ft = (await T.get('__ft')).slice(5).sort((a, b) => a - b); console.log(`      frame ms p50 ${ft[ft.length >> 1].toFixed(1)} p95 ${ft[Math.floor(ft.length * 0.95)].toFixed(1)}, wave ${w[0]}`);
      await T.get('__destroy()'); await T.p.waitForTimeout(200);
    }]
  ];
  const only = process.argv[3]; if (only) jobs.splice(0, jobs.length, ...jobs.filter(j => j[0].includes(only)));
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await scene(...jobs.shift()); }));
  await browser.close(); srv.close(); console.log(failed ? failed + ' FAILED' : 'all passed'); process.exitCode = failed ? 1 : 0;
})();
