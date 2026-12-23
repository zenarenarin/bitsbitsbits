// The brief's acceptance criteria, exercised in Chromium with real pointer events. usage: node dev/accept.js touch|mouse|faults|layout
const { open } = require('./drive'), mode = process.argv[2] || 'touch'; let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(ok ? '  ok  ' : ' FAIL ', mode, what); };
const tip = (d, i) => d.page.evaluate(i => { const r = __od.run, b = r.structure.branches[i]; return r.bodies.branchPoint(i, b.length).y - r.bodies.branchPoint(i, 0).y; }, i);
const logs = (d, n) => d.page.evaluate(n => __log.filter(l => l[0] === n), n);
const until = (d, s) => d.page.waitForFunction(s => __od.run.state === s, s, { timeout: 15000 });
(async () => {
  if (mode === 'layout') { // the picture must tell the truth, and nothing printed may collide, on every screen shape
    await Promise.all([[402, 874], [360, 640], [320, 640], [430, 932], [820, 1180], [900, 500], [1440, 900]].map(async ([w, h]) => {
      const d = await open({ w, h, touch: w < 700 }), at = `${w}x${h} `; await d.ready(); await d.give('heavy'); await d.drag('R1', 1); await d.ready(); await d.give('glass'); await d.drag('L2', 1); await d.ready(); await d.page.waitForTimeout(700);
      const r = await d.page.evaluate(() => {
        const o = __od, v = o.view, R = o.run, S = R.structure, half = o.cfg.stand.halfWidth, box = e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), f = parseFloat(getComputedStyle(e).fontSize) * 0.4, y = (b.top + b.bottom) / 2; return [b.left, y - f, b.right, y + f]; }; // letters, not the font's line box
        o.hud.goal = 98765; o.hud.shown = 98764; o.hud.tick(); o.hud.best(98765); o.hud.k.bankv.innerHTML = figures0(98765); function figures0(n) { return o.hud.k.score.innerHTML; }
        o.hud.k.state.textContent = 'Branch at limit'; o.hud.ornament(o.cfg.ornaments.heavy);
        const q = s => document.querySelector(s), names = { title: '.od-mast .cap', score: '[data-k=score]', seal: '[data-k=ring]', best: '.od-best', mute: '[data-k=mute] svg', gauge: '.od-level', stab: '.od-steady .cap', state: '[data-k=state]', name: '[data-k=name]', weight: '[data-k=weight]', bank: '[data-k=bank]' }, B = {};
        for (const n in names) { const e = q(names[n]); if (['seal', 'mute', 'gauge', 'bank'].includes(n)) { const b = e.getBoundingClientRect(); B[n] = [b.left, b.top, b.right, b.bottom]; } else B[n] = box(e); }
        const hits = [], N = Object.keys(B); N.forEach((a, i) => N.slice(i + 1).forEach(b => { const p = B[a], z = B[b]; if (Math.min(p[2], z[2]) - Math.max(p[0], z[0]) > 1 && Math.min(p[3], z[3]) - Math.max(p[1], z[1]) > 1) hits.push(a + '/' + b); }));
        const off = N.filter(n => B[n][0] < 0 || B[n][2] > innerWidth || B[n][1] < v.area.top - 12);
        const star = o.art.toScreen(0, -456), tips = S.branches.map((b, i) => { const p = R.bodies.branchPoint(i, b.length + 10); return o.art.toScreen(p.x, p.y); }), tree = [Math.min(...tips.map(p => p.x)), star.y, Math.max(...tips.map(p => p.x)), v.trayTop];
        const over = N.filter(n => { const p = B[n]; return p[1] < v.trayTop && Math.min(p[2], tree[2]) - Math.max(p[0], tree[0]) > 1 && Math.min(p[3], tree[3]) - Math.max(p[1], tree[1]) > 1; });
        const tap = ['bank', 'mute'].map(k => o.hud.k[k].getBoundingClientRect()).map(b => Math.round(Math.min(b.width, b.height)));
        const gauge = (+/\(([-\d.]+)/.exec(o.hud.k.plumb.getAttribute('transform'))[1] - 88) / o.hud.half, hooks = Math.max(...R.bodies.items.filter(i => i.hook).map(i => { const p = R.bodies.branchPoint(S.branches.indexOf(i.branch), i.branch.reach[i.slot]); return Math.hypot(p.x - i.hook.x, p.y - i.hook.y); }));
        return { hits, off, over, tap, gauge, truth: S.balance().comX / half, hooks, share: (tree[2] - tree[0]) / innerWidth, tall: (tree[3] - tree[1]) / (innerHeight - v.area.top - v.area.bottom) };
      });
      check(!r.hits.length && !r.off.length, at + 'no printed thing touches another or the edge, even at 98,765 ' + r.hits + r.off); check(!r.over.length, at + 'nothing printed lies over the tree ' + r.over); check(Math.min(...r.tap) >= 44, at + 'buttons are at least 44 px ' + r.tap);
      check(Math.abs(r.gauge - r.truth) < 0.03, at + `gauge shows the real balance (${r.gauge.toFixed(3)} / ${r.truth.toFixed(3)})`); check(r.hooks < 0.01, at + 'hooks sit on the boughs'); console.log('        ', at, 'tree takes', (r.share * 100).toFixed(0) + '% of the width,', (r.tall * 100).toFixed(0) + '% of the height'); check(!d.errors.length, at + 'no errors ' + d.errors); await d.close();
    }));
    process.exit(bad ? 1 : 0);
  }
  if (mode === 'faults') {
    const a = await open({ query: '?nolib' }); check((await logs(a, 'error')).length === 1 && (await logs(a, 'ready')).length === 1, 'a failed library load is reported and shown, not a blank screen'); check(/reopen/i.test(await a.page.textContent('[data-k=name]')), 'and the player is told'); await a.close();
    const b = await open({ query: '?offline' }); await b.ready(); await b.drag('R2', 1); await b.ready(); await b.page.tap('[data-k=bank]'); await b.page.waitForTimeout(1700); check(/could not be reached/.test(await b.page.textContent('[data-k=board]')), 'offline bank says so honestly'); await b.page.tap('[data-k=again]'); await b.ready(); check((await b.state()).state === 'ready', 'and replay still works'); check(!b.errors.length, 'no errors ' + b.errors); await b.close();
    const c = await open(); await c.ready(); await c.page.setViewportSize({ width: 390, height: 700 }); await c.page.waitForTimeout(200); await c.drag('L1', 2); await c.ready(); check((await c.state()).hung === 1, 'dragging still lands after a resize'); await c.close();
    const e = await open({ query: '?old' }); await e.ready(); await e.drag('R1', 5); await e.ready(); check((await e.state()).score === 40 && !e.errors.length, 'plays on a phone without OffscreenCanvas ' + e.errors); await e.close();
    process.exit(bad ? 1 : 0);
  }
  const touch = mode === 'touch', d = await open({ touch, w: touch ? 402 : 900, h: touch ? 874 : 760 });
  const hang = async (t, b, s) => { await d.ready(); await d.give(t); await d.drag(b, s); await d.ready(); return d.state(); };
  const click = k => touch ? d.page.tap(`[data-k=${k}]`) : d.page.click(`[data-k=${k}]`);
  // cancel
  await d.ready(); check(await d.page.isDisabled('[data-k=bank]'), 'nothing to bank at zero');
  const home = (await d.aim('L1', 0)).home; await d.press.down(home.x, home.y + 30); for (let i = 1; i < 8; i++) await d.press.move(home.x, home.y + 30 - i * 3); await d.page.waitForTimeout(60); await d.press.up(); await d.page.waitForTimeout(200);
  let s = await d.state(); check(s.state === 'ready' && s.hung === 0 && s.current, 'letting go away from the tree cancels');
  // torque and preview
  await d.give('glass'); const rest = await tip(d, 1);
  const f = await d.page.evaluate(() => { const S = __od.run.structure; return [0, 3, 5].map(i => S.forecast(S.branches[1], i, 'glass').stress); });
  check(f[0] < f[1] && f[1] < f[2], 'further from the trunk is more torque: ' + f.map(x => (x * 100).toFixed(0) + '%'));
  s = await hang('glass', 'R1', 5); check(s.hung === 1 && s.score === 40, 'hangs, scores 40'); const one = await tip(d, 1);
  s = await hang('feather', 'R1', 4); const two = await tip(d, 1); check(one > rest + 8 && two > one, `branch droops with load: ${rest.toFixed(0)} -> ${one.toFixed(0)} -> ${two.toFixed(0)}`);
  check(s.ratio > 0.1 && s.lean > 0, 'tree leans right'); const r0 = s.ratio; s = await hang('glass', 'L1', 5); check(s.ratio < r0, 'counterweight steadies it'); check(s.mult === 1.5, 'three hung: x1.5');
  // occupied
  const blocked = await d.page.evaluate(() => { const S = __od.run.structure; return [S.fits(S.branches[0], 5, 'feather'), S.fits(S.branches[0], 4, 'heavy'), S.fits(S.branches[0], 4, 'feather')]; }); check(!blocked[0] && !blocked[1] && blocked[2], 'taken and too-tight spots refuse, a feather squeezes in');
  // snap, release, chain
  s = await hang('heavy', 'L3', 0); s = await hang('glass', 'L2', 1); const before = s;
  await d.give('heavy'); const p = await d.drag('L3', 3); await d.page.waitForTimeout(80);
  check(await d.page.evaluate(() => __od.run.state === 'settling'), 'a red hang holds its breath'); await d.ready(); s = await d.state();
  check(p === null || p.band === 2, 'overload previews red'); check(s.broken.includes('L3'), 'overloaded branch snaps'); check(s.hung < before.hung, `it drops what it held (${before.hung} -> ${s.hung})`); check(s.score < before.score, `points fall with them (${before.score} -> ${s.score})`);
  check(await d.page.evaluate(() => __od.run.structure.branches.every(b => b.hung.every(o => !o || o.state === 'hung'))), 'no ghosts left on hooks');
  // bank
  await click('bank'); await d.page.waitForTimeout(1700); let sub = await logs(d, 'submit'); check(sub.length === 1 && sub[0][2] === s.score, 'banking submits exactly the score on the tree'); const best = await d.page.textContent('[data-k=best]'); check(best === s.score.toLocaleString('en-US'), 'best updates');
  await click('again'); await d.ready(); s = await d.state(); check(s.bodies === 0 && s.score === 0 && s.mult === 1 && !s.broken.length && s.ratio === 0, 'Again gives a clean tree');
  // topple by lopsided loading, no cheating with strengths
  const load = [['heavy', 'L1', 2], ['glass', 'L1', 4], ['heavy', 'L2', 0], ['glass', 'L2', 2], ['heavy', 'L3', 1], ['glass', 'L3', 3], ['glass', 'L4', 1], ['feather', 'L4', 2], ['long', 'L1', 5], ['feather', 'L5', 1], ['feather', 'L2', 3], ['feather', 'L1', 3], ['feather', 'L5', 0], ['long', 'L4', 0]];
  let peak = 0; for (const [t, b, q] of load) { await d.ready(); s = await d.state(); if (s.state !== 'ready') break; peak = Math.max(peak, s.ratio); const fits = await d.page.evaluate(([t, b, q]) => { const S = __od.run.structure, B = S.branches.find(x => x.id === b); return S.fits(B, q, t) && S.forecast(B, q, t).stress < 0.9; }, [t, b, q]); if (fits) { await d.give(t); await d.drag(b, q, { steps: 9 }); } }
  await until(d, 'lost').catch(() => {}); s = await d.state(); check(s.state === 'lost' && Math.abs(s.lean) > 1.3, `all on one side topples it (last balance ${peak.toFixed(2)})`);
  await d.page.waitForTimeout(500); const why = await d.page.textContent('[data-k=why]'); check(/left/.test(why), 'and says why: ' + why);
  check((await logs(d, 'submit')).length === 1, 'an unbanked score is never submitted'); check(await d.page.textContent('[data-k=best]') === best, 'best is untouched');
  // rapid restarts
  await d.page.waitForTimeout(400); await click('again'); await d.page.evaluate(() => { for (let i = 0; i < 25; i++) __od.newRun(); }); await d.ready(); s = await hang('glass', 'R2', 1); check(s.hung === 1 && s.bodies === 1 && s.score === 40, 'still correct after 25 restarts');
  await d.page.reload(); await d.page.waitForFunction(() => window.__od); check(await d.page.textContent('[data-k=best]') === best, 'best survives a reload');
  check(!d.errors.length, 'no page errors ' + d.errors.join(' | ').slice(0, 300)); await d.close(); console.log(bad ? `${mode}: ${bad} failed` : `${mode}: all passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(mode, e); process.exit(1); });
