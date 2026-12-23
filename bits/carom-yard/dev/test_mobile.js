// Real touch input on five screen sizes: joystick, fire, both at once, interruptions, layout.
// Run: node dev/test_mobile.js [outdir]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), out = process.argv[2];
const sizes = { small: [320, 568], phone: [390, 844], tall: [430, 932], tablet: [820, 1180], landscape: [844, 390] };
(async () => {
  const relay = await require('./relay')(), browser = await chromium.launch();
  await Promise.all(Object.entries(sizes).map(async ([n, [w, h]]) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), see = (f, a) => p.evaluate(f, a), cdp = await c.newCDPSession(p);
    await p.addInitScript(() => { Math.random = () => 976 / 4294967296; });   // a known maze, so the script drives the same way every time
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }), sleep = ms => p.waitForTimeout(ms);
    await p.goto(`http://localhost:${relay.port}/dev/index.html${n === 'landscape' ? '' : '?notch=1'}`); await p.waitForFunction(() => window.__carom);
    assert(await see(() => document.querySelector('[data-play]').hidden && !document.querySelector('em').hidden), 'says so when online play is unavailable');
    assert(await see(() => [...document.querySelectorAll('.bar span, .bar em')].every(e => !e.offsetParent || (e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight < 30))), n + ': header text cut or wrapped');
    const { b, f, v, safe } = await see(() => ({ b: { ...__carom.controls.base, r: __carom.controls.radius }, f: __carom.controls.fire, v: __carom.view, safe: __ctx.contentSafeArea }));
    const clear = q => q.x - q.r >= 0 && q.x + q.r <= w && q.y + q.r <= h - safe.bottom + 1 && (q.y - q.r >= v.y + v.s * 8 || q.x + q.r <= v.x || q.x - q.r >= v.x + v.s * 6);
    assert(clear(b) && clear(f) && b.r >= 44 && f.r >= 38, n + ': controls overlap the maze or leave the safe area ' + JSON.stringify({ b, f, v }));

    // Every direction, read the way the game reads it.
    const at = async (dx, dy) => { await touch('touchMove', [b.x + dx * b.r, b.y + dy * b.r, 1]); return see(() => __carom.controls.analog()); };
    await touch('touchStart', [b.x, b.y, 1]); assert.deepStrictEqual(await at(0, 0), { drive: 0, turn: 0 });
    const s = Math.SQRT1_2, dirs = [[0, -1, 1, 0], [s, -s, 1, 1], [1, 0, 0, 1], [s, s, -1, 1], [0, 1, -1, 0], [-s, s, -1, -1], [-1, 0, 0, -1], [-s, -s, 1, -1]];
    for (const [x, y, d, t] of dirs) { const g = await at(x, y); assert(Math.abs(g.drive - d) < 0.02 && Math.abs(g.turn - t) < 0.02, `${n} direction ${x},${y}: ${JSON.stringify(g)}`); }
    const half = await at(0, -0.5), more = await at(0, -0.75); assert(half.drive > 0.2 && more.drive > half.drive && more.drive < 1, 'analog');
    const far = await at(0, -3); assert.strictEqual(far.drive, 1); assert(await see(() => Math.hypot(__carom.controls.thumb().x, __carom.controls.thumb().y) <= __carom.controls.radius + 1e-6), 'thumb stays on the base');

    // Drives while held, fires with the other thumb without letting go, stops at centre and on release.
    const pose = () => see(() => { const t = __carom.world.tanks[0]; return [t.x, t.y, t.a, t.speed]; }), stick = [b.x + b.r * 0.6, b.y - b.r * 0.6, 1];
    await see(() => { const w = __carom.world; Object.assign(w.tanks[0], w.maze.spawns[0]); });
    const p0 = await pose(); await touch('touchMove', stick); await sleep(120); await touch('touchStart', stick, [f.x, f.y, 2]); await sleep(500);
    const p1 = await pose(), shells = await see(() => __carom.world.shells.length); if (out) await p.screenshot({ path: path.join(out, 'size-' + n + '.png') });
    assert(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.abs(p1[2] - p0[2]) > 0.2 && shells >= 1, n + ': drive and fire together');
    await touch('touchEnd', [f.x, f.y, 2]); await sleep(60); await see(() => { __carom.world.shells.length = 0; });   // lifts only the fire thumb
    assert(await see(() => !!__carom.controls.stick && __carom.controls.fireId === null), 'stick survives releasing fire');
    await touch('touchMove', [b.x, b.y, 1]); await sleep(450); const q0 = await pose(); await sleep(150); const q1 = await pose(); assert(Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) < 0.003, 'centre stops the tank');
    await touch('touchMove', stick); await touch('touchCancel'); await sleep(60); assert(await see(() => !__carom.controls.stick), 'cancel releases'); assert.strictEqual(await see(() => scrollX + scrollY + visualViewport.scale), 1, 'no scroll or zoom');
    assert.deepStrictEqual(await see(() => __calls.errors), []); console.log('ok  ' + n + ` ${w}x${h}  stick ${(b.r * 2).toFixed(0)}px, fire ${(f.r * 2).toFixed(0)}px, maze ${(v.s * 6 / w * 100).toFixed(0)}% of width`);
  })).catch(e => { console.error('FAIL', e.message); process.exitCode = 1; });
  await browser.close(); relay.close();
})();
