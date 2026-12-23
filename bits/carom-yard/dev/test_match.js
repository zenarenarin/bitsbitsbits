// Two separate browser contexts play through the relay. Run: node dev/test_match.js [outdir] [lagMs]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const out = process.argv[2], lagMs = +(process.argv[3] || 0);
const ok = (n, note) => console.log('ok  ' + n + (note ? '  (' + note + ')' : '')), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const relay = await require('./relay')(), browser = await chromium.launch(); relay.lag.Bo = lagMs;
  const open = async (name, w, h) => { const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const p = await c.newPage(); await p.goto(`http://localhost:${relay.port}/dev/index.html?name=${name}&room=1&notch=1`); await p.waitForFunction(() => window.__carom); return p; };
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const A = await open('Ana', 402, 874), B = await open('Bo', 360, 740), both = [A, B];
  const see = (p, f, a) => p.evaluate(f, a), until = (p, f, a, t = 15000) => p.waitForFunction(f, a, { timeout: t });
  try {
    assert.strictEqual(await see(A, () => __carom.mode), 'warmup'); await shot(A, 'warmup');
    await A.tap('[data-play]'); assert.strictEqual(await see(A, () => window.__kitOpened), 1); ok('plays alone first; play together opens the lobby kit');
    await see(A, () => __ctx.room.lobby.join()); await see(B, () => __ctx.room.lobby.join()); await until(A, () => __ctx.room.players.length === 2);
    assert.strictEqual(await see(B, () => __carom.mode), 'warmup'); // Round 1 uses a maze where shots from B's spawn do not come straight back, so the scripted checks finish.
    await see(A, seed => { const real = Math.random; Math.random = () => { Math.random = real; return seed / 4294967296; }; }, 976); await see(A, () => __ctx.room.lobby.start());
    for (const p of both) await until(p, () => __carom.mode === 'match');
    const maze = p => see(p, () => JSON.stringify(__carom.world.maze.rects)); const m1 = await maze(A);
    assert.strictEqual(m1, await maze(B)); assert.deepStrictEqual([await see(A, () => __carom.world.me), await see(B, () => __carom.world.me)], [0, 1]); ok('both see the same maze, each owns one tank');
    const s0 = await see(A, () => __carom.world.tanks[0].x + __carom.world.tanks[0].y); await see(A, () => { __carom.controls.keys.add('KeyW'); }); await sleep(600); await shot(A, 'countdown');
    assert.strictEqual(await see(A, () => __carom.world.tanks[0].x + __carom.world.tanks[0].y), s0); await see(A, () => __carom.controls.reset()); ok('locked during the countdown');
    for (const p of both) await until(p, () => __carom.now > __carom.round.t0 + 50);

    // Real touch on both phones at once: B drives and turns with one thumb while firing with the other.
    const cdp = await B.context().newCDPSession(B), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    const before = await see(B, () => ({ ...__carom.world.tanks[1] }));
    const pad = await see(B, () => ({ ...__carom.controls.base, r: __carom.controls.radius, f: __carom.controls.fire }));
    await touch('touchStart', [[pad.x, pad.y, 1]]); await touch('touchMove', [[pad.x + pad.r * 0.7, pad.y - pad.r * 0.7, 1]]); await touch('touchStart', [[pad.x + pad.r * 0.7, pad.y - pad.r * 0.7, 1], [pad.f.x, pad.f.y, 2]]); await sleep(300);   // inside the own-shell grace
    const during = await see(B, () => ({ t: { ...__carom.world.tanks[1] }, shells: __carom.world.shells.length, drive: !!__carom.controls.stick }));
    assert(during.shells >= 1 && during.drive && during.t.a !== before.a); await shot(B, 'touch'); ok('stick and fire work together', during.shells + ' shells while steering');
    await touch('touchCancel', []); await sleep(80); assert(await see(B, () => !__carom.controls.stick && __carom.controls.fireId === null)); assert.strictEqual(await see(B, () => scrollY + (visualViewport.scale - 1)), 0); ok('touch cancel releases both; no scroll or zoom');
    // One shot along a heading that simulation says never comes back to the shooter, so the round goes on.
    const clearShells = async () => { for (const p of both) await see(p, () => { __carom.world.shells.length = 0; }); };
    await clearShells(); await sleep(450 + lagMs * 2); await clearShells();
    const lib = require('./load')('makeMaze, launchFrom, makeShell, advanceShell'), arena = lib.makeMaze(await see(A, () => __carom.round.seed)), home = arena.spawns[1];
    const safe = Array.from({ length: 63 }, (_, i) => i / 10 - 3.1).find(a => { const t = { x: home.x, y: home.y, a }, q = lib.makeShell('q', 1, lib.launchFrom(t), 0, arena.rects); for (let i = 0; i < 840; i++) { lib.advanceShell(q, 1 / 120, arena.rects); if (arena.spawns.some((h, k) => (k === 0 || i > 12) && Math.hypot(q.x - h.x, q.y - h.y) < 0.5)) return false; } return true; });
    assert(safe !== undefined, 'no safe heading'); await see(B, t => Object.assign(__carom.world.tanks[1], t, { speed: 0, spin: 0 }), { x: home.x, y: home.y, a: safe }); await sleep(250 + lagMs); await B.touchscreen.tap(pad.f.x, pad.f.y); await sleep(350);
    // Snapshot the shells on both phones, advance the earlier snapshot to the later tick, and demand exact equality.
    await sleep(lagMs * 2); const sim = require('./load')('makeMaze, advanceShell, CFG'), rects = sim.makeMaze(await see(A, () => __carom.round.seed)).rects;
    const snap = p => see(p, () => __carom.world.shells.map(s => ({ ...s }))), sa = await snap(A), sb = await snap(B); let same = 0;
    for (const a of sa) { const b = sb.find(q => q.id === a.id && q.t0 === a.t0); if (!b) continue; const [lo, hi] = a.tick < b.tick ? [a, b] : [b, a]; while (lo.tick < hi.tick) { sim.advanceShell(lo, 1 / sim.CFG.shell.hz, rects); lo.tick++; } assert.deepStrictEqual([lo.x, lo.y, lo.vx, lo.vy, lo.bounces], [hi.x, hi.y, hi.vx, hi.vy, hi.bounces]); same++; }
    assert(same > 0, 'no shell in common'); ok('shells follow the same path to the last bit on both phones', same + ' shells');
    for (const p of both) await see(p, () => { __carom.world.shells.length = 0; }); const va = await see(A, () => ({ end: __carom.round.end })); assert(!va.end, 'round ended early');
    // B drives around while A watches: no visible jump, and both agree once B stops.
    const watch = see(A, () => new Promise(done => { let worst = 0, last = null, t0 = performance.now(); const f = () => { const t = __carom.world.tanks[1], d = t.drawn || [0, 0], x = t.x + d[0], y = t.y + d[1]; if (last) worst = Math.max(worst, Math.hypot(x - last[0], y - last[1])); last = [x, y]; performance.now() - t0 < 2600 ? requestAnimationFrame(f) : done(worst); }; f(); }));
    for (const k of ['KeyW', 'KeyS', 'KeyD', 'KeyW', 'KeyS']) { await see(B, c => { __carom.controls.keys.clear(); __carom.controls.keys.add(c); }, k); await sleep(450); } await see(B, () => __carom.controls.reset());
    const jump = await watch; await sleep(600 + lagMs * 2); const at = p => see(p, () => { const t = __carom.world.tanks[1]; return [t.x, t.y]; }), [xa, xb] = [await at(A), await at(B)], gap = Math.hypot(xa[0] - xb[0], xa[1] - xb[1]);
    assert(jump < 0.2, 'jump ' + jump); assert(gap < 0.03, 'gap ' + gap); ok('remote tank moves smoothly and ends in the same place', `largest frame step ${jump.toFixed(3)}, final gap ${gap.toFixed(4)} cells`);

    // Each phone moves only its own tank, on both screens.
    const poses = p => see(p, () => __carom.world.tanks.map(t => [t.x, t.y, t.a]));
    for (const [who, own] of [[A, 0], [B, 1]]) {
      const was = await poses(A); await see(who, () => { __carom.controls.keys.add('KeyD'); __carom.controls.keys.add('KeyW'); }); await sleep(350); await see(who, () => __carom.controls.reset()); await sleep(500 + lagMs * 2);
      for (const view of [A, B]) { const is = await poses(view), moved = is.map((t, i) => Math.hypot(t[0] - was[i][0], t[1] - was[i][1]) + Math.abs(t[2] - was[i][2])); assert(moved[own] > 0.1 && moved[1 - own] < 0.01, 'independent control ' + moved); }
    }
    ok('each player controls only their own tank');

    // A guest cannot decide anything: forged results are refused, forged shots ruled out.
    const forged = await see(B, () => __ctx.room.state.set('r/now', { ...__carom.round, end: { at: 1, out: [0], win: 1, why: 'hit', by: 1 } })); assert.deepStrictEqual(forged, { ok: false, reason: 'host-only' });
    if (!va.end) { await see(B, () => { const t = __carom.world.tanks[0]; __ctx.room.send('fire', { n: __carom.round.n, i: 'cheat', l: [t.x, t.y - 0.2, 0, 1], t: __ctx.room.now() }); }); await sleep(300 + lagMs * 2); assert(!(await see(A, () => __carom.world.shells.some(s => s.id === 'cheat')))); }
    ok('a guest cannot write results or shoot from elsewhere');

    // Elimination by a real shell: stand the guest in front of the host's barrel, then fire by touch.
    const finish = async () => {
      if (await see(A, () => !!__carom.round.end)) return;
      await see(A, () => { __carom.world.shells.length = 0; }); await see(B, () => { __carom.world.shells.length = 0; });
      const spot = await see(A, () => { const w = __carom.world, t = w.tanks[0]; let a = t.a; const c = { x: Math.floor(t.x) + .5, y: Math.floor(t.y) + .5 }, i = Math.floor(t.y) * 6 + Math.floor(t.x), j = w.maze.around(i).find(k => w.maze.isOpen(i, k)), d = w.maze.center(j); a = Math.atan2(d.y - c.y, d.x - c.x); Object.assign(t, { x: c.x, y: c.y, a }); return { x: d.x, y: d.y, a }; });
      await see(B, s => { const t = __carom.world.tanks[1]; Object.assign(t, s); }, spot); await sleep(700 + lagMs * 2);
      const f = await see(A, () => __carom.controls.fire); await A.touchscreen.tap(f.x, f.y);
    };
    await finish(); for (const p of both) await until(p, () => __carom.round.end && !document.querySelector('.panel').hidden);
    const ends = [await see(A, () => __carom.round.end), await see(B, () => __carom.round.end)]; assert.deepStrictEqual(ends[0], ends[1]);
    ok('one hit ends the round, same result on both', `${await A.innerText('h2')} / ${await B.innerText('h2')}`); await shot(A, 'result-a'); await shot(B, 'result-b');
    const dead = ends[0].out[0], loser = both[dead], pos = await see(loser, i => __carom.world.tanks[i].x, dead); await see(loser, () => { __carom.controls.keys.add('KeyW'); __carom.controls.keys.add('Space'); }); await sleep(500);
    assert.strictEqual(await see(loser, i => __carom.world.tanks[i].x, dead), pos); await see(loser, () => __carom.controls.reset()); ok('the eliminated tank cannot move or shoot');

    await A.tap('[data-go]'); await sleep(900 + lagMs * 2); assert.strictEqual(await see(A, () => __carom.round.n), 1); ok('no restart until both agree');
    await B.tap('[data-go]'); for (const p of both) await until(p, () => __carom.round.n === 2 && !__carom.round.end);
    const m2 = await maze(A); assert.notStrictEqual(m2, m1); assert.strictEqual(m2, await maze(B)); ok('rematch: new maze, same on both', 'score ' + JSON.stringify(await see(B, () => __carom.round.wins)));

    // Two hits in one authoritative step.
    for (const p of both) await until(p, () => __carom.now > __carom.round.t0 + 50);
    await see(A, () => { const w = __carom.world; w.tanks.forEach((t, i) => w.shells.push({ id: 'd' + i, owner: 1 - i, t0: Math.round(__carom.now) - 100, tick: 0, bounces: 1, left: true, x: t.x, y: t.y, vx: 0.01, vy: 0 })); });
    for (const p of both) await until(p, () => __carom.round.end && !document.querySelector('.panel').hidden); assert.strictEqual(await B.innerText('h2'), 'Draw'); assert.strictEqual(await A.innerText('h2'), 'Draw'); ok('both hit in the same step is a draw');

    // The host walks out mid-round: the guest inherits the room and wins; nobody is left frozen.
    await A.tap('[data-go]'); await B.tap('[data-go]'); for (const p of both) await until(p, () => __carom.round.n === 3 && __carom.now > __carom.round.t0);
    await A.context().close(); await until(B, () => __carom.round && __carom.round.end && __carom.round.end.why === 'left' && !document.querySelector('.panel').hidden); assert.strictEqual(await B.innerText('h2'), 'You win'); await shot(B, 'left');
    await until(B, () => __carom.mode === 'warmup' && !__ctx.room.locked); ok('host leaves mid-round: guest wins, room unlocks, warm-up resumes');
    assert.deepStrictEqual(await see(B, () => __calls.errors), []); ok('no page errors', JSON.stringify(relay.log));
  } catch (e) { console.error('FAIL', e.message.split('\n').slice(0, 6).join('\n')); for (const p of both) if (!p.isClosed()) console.error(await see(p, () => JSON.stringify({ mode: __carom.mode, round: __carom.round, errors: __calls.errors })).catch(() => '')); process.exitCode = 1; }
  await browser.close(); relay.close();
})();
