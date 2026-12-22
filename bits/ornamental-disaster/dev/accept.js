// The brief's acceptance criteria, exercised in Chromium with real pointer events. usage: node dev/accept.js touch|mouse|faults
const { open } = require('./drive'), mode = process.argv[2] || 'touch'; let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(ok ? '  ok  ' : ' FAIL ', mode, what); };
const tip = (d, i) => d.page.evaluate(i => { const r = __od.run, b = r.structure.branches[i]; return r.bodies.branchPoint(i, b.length).y - r.bodies.branchPoint(i, 0).y; }, i);
const logs = (d, n) => d.page.evaluate(n => __log.filter(l => l[0] === n), n);
const until = (d, s) => d.page.waitForFunction(s => __od.run.state === s, s, { timeout: 15000 });
(async () => {
  if (mode === 'faults') {
    const a = await open({ query: '?nolib' }); check((await logs(a, 'error')).length === 1 && (await logs(a, 'ready')).length === 1, 'a failed library load is reported and shown, not a blank screen'); check(/reopen/i.test(await a.page.textContent('[data-k=name]')), 'and the player is told'); await a.close();
    const b = await open({ query: '?offline' }); await b.ready(); await b.drag('R2', 1); await b.ready(); await b.page.tap('[data-k=bank]'); await b.page.waitForTimeout(1700); check(/could not be reached/.test(await b.page.textContent('[data-k=board]')), 'offline bank says so honestly'); await b.page.tap('[data-k=again]'); await b.ready(); check((await b.state()).state === 'ready', 'and replay still works'); check(!b.errors.length, 'no errors ' + b.errors); await b.close();
    const c = await open(); await c.ready(); await c.page.setViewportSize({ width: 390, height: 700 }); await c.page.waitForTimeout(200); await c.drag('L1', 2); await c.ready(); check((await c.state()).hung === 1, 'dragging still lands after a resize'); await c.close();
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
