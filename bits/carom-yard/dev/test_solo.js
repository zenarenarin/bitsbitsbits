// Solo range, screen sizes and the no-room fallback. Run: node dev/test_solo.js [outdir]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), out = process.argv[2];
const sizes = { small: [320, 568], phone: [390, 844], tall: [430, 932], tablet: [820, 1180], landscape: [844, 390] };
(async () => {
  const relay = await require('./relay')(), browser = await chromium.launch();
  await Promise.all(Object.entries(sizes).map(async ([n, [w, h]]) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), see = (f, a) => p.evaluate(f, a);
    await p.goto(`http://localhost:${relay.port}/dev/index.html${n === 'landscape' ? '' : '?notch=1'}`); await p.waitForFunction(() => window.__carom);
    assert(await see(() => !__ctx.room && document.querySelector('[data-play]').hidden), 'play together must hide without rooms');
    const f = await see(() => __carom.controls.fire), b = await see(() => ({ ...__carom.controls.base, r: __carom.controls.radius })), safe = await see(() => __ctx.contentSafeArea);
    assert(f.x + f.r <= w && f.y + f.r <= h - safe.bottom + 1 && b.x - b.r >= 0 && b.y + b.r <= h - safe.bottom + 1, n + ': control outside the safe area ' + JSON.stringify({ f, b }));
    await p.touchscreen.tap(f.x, f.y); await p.waitForTimeout(250);
    assert(await see(() => __carom.solo.state === 'play' && __carom.world.shells.length === 1), n + ': first touch plays');
    if (out) await p.screenshot({ path: path.join(out, 'size-' + n + '.png') });
    await see(() => { __carom.world.shells.length = 0; const w = __carom.world, k = w.pins.length; w.pins.forEach((q, i) => { w.shells.push({ id: 'z' + i, owner: 0, t0: __carom.now, tick: 0, bounces: 0, x: q.x - 0.2, y: q.y, vx: 2.9, vy: 0 }); }); });
    await p.waitForFunction(() => __carom.solo.state === 'over'); assert.strictEqual(await p.innerText('h2'), 'Cleared');
    if (out && n === 'phone') await p.screenshot({ path: path.join(out, 'cleared.png') });
    const seed = await see(() => __carom.world.seed); await p.tap('[data-go]'); assert(await see(s => __carom.world.seed !== s && __carom.solo.state === 'ready', seed));
    assert.deepStrictEqual(await see(() => __calls.errors), []); console.log('ok  ' + n + ` ${w}x${h}`);
  })).catch(e => { console.error('FAIL', e.message); process.exitCode = 1; });
  await browser.close(); relay.close();
})();
