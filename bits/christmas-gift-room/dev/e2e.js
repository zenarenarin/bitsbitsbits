// Whole-experience tests in real browsers, one per person, against the local mock.
// node dev/e2e.js [direct|community|anonymous|persistence|faults|layout|layout1|layout2|lifecycle]   (several: a,b; no argument: all, one after another)
const { chromium } = require('playwright'), assert = require('assert'), { serve } = require('./server'), seed = require('./seed');
const small = { w: 360, h: 640 };
const ok = t => console.log('  ok  ' + t);
let browser;
async function open(port, user, o = {}) {
  const c = o.context || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: o.calm === false ? 'no-preference' : 'reduce' });
  const p = await c.newPage(); p.setDefaultTimeout(30000); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(`http://localhost:${port}/dev/index.html?user=${user}&${o.q || ''}`); if (!o.raw) await p.waitForFunction('window.__calls.some(c=>c[0]==="ready")');
  return p;
}
const act = (p, a) => p.locator(`.on [data-act=${a}]`).tap(), on = (p, s) => p.waitForSelector(`.${s}.on`);
const textOf = (p, s) => p.locator(s).first().textContent();
async function wrap(p, mode, msg, { to, anon } = {}) {
  await act(p, mode); await on(p, 'make'); await act(p, 'continue'); await on(p, 'msg'); await p.locator('.on textarea').fill(msg);
  if (to) await p.locator('#gr-to').fill(to); if (anon) await act(p, 'anon'); await act(p, 'wrap'); await on(p, 'send');
}
async function deliver(p) { await act(p, 'deliver'); await on(p, 'land'); }
const reopen = async p => { await p.reload(); await p.waitForFunction('window.__calls.some(c=>c[0]==="ready")'); };
const shelf = async p => { await act(p, 'discover'); await p.waitForFunction(`document.querySelector('.find.on .hit') || /yet|yours/.test(document.querySelector('.find.on h2')?.textContent||'')`); await p.waitForTimeout(400); return p.locator('.hit').count(); };

const suites = {
  async direct() {
    const { port, world } = await serve(0); const [a, b, c] = await Promise.all(['asha', 'ben', 'cleo'].map(u => open(port, u, small)));
    for (const p of [b, c]) { await act(p, 'discover'); await p.waitForTimeout(500); await act(p, 'back'); }   // a first tap opens their mailbox
    await wrap(a, 'direct', 'The key is under the blue pot.', { to: '@BEN' }); assert.equal(await textOf(a, '.send .to'), 'To @ben'); await deliver(a);
    assert.match(await textOf(a, '.land h1'), /on its way/); await act(a, 'share'); assert((await a.evaluate('JSON.stringify(window.__calls)')).includes('"share"'));
    await Promise.all([b, c].map(reopen)); await b.waitForSelector('.foryou.on'); ok('A  Ben sees "For you"');
    assert.equal(await c.locator('.foryou.on').count(), 0); await reopen(a); assert.equal(await shelf(a), 0); assert.equal(await shelf(c), 0); ok('A  it is in nobody’s community collection, and Cleo sees nothing');
    await act(b, 'mail'); await on(b, 'read'); assert.equal(await textOf(b, '.card p'), 'The key is under the blue pot.'); assert.equal(await textOf(b, '.card cite'), '— @asha'); ok('A  Ben opens it and reads the right message, signed');
    await b.waitForTimeout(500); await reopen(b); await b.waitForTimeout(1200); assert.equal(await b.locator('.foryou.on').count(), 0); assert(!Object.values(world.worlds).some(w => Object.values(w).some(g => g.s === 'p'))); ok('A  once read, it is gone for good');
    for (const p of [a, b, c]) assert.deepEqual(p.errors, []);
  },
  async community() {
    const { port, world } = await serve(0); const [a, b, c] = await Promise.all(['asha', 'ben', 'cleo'].map(u => open(port, u, small)));
    await act(a, 'community'); await on(a, 'make'); for (const [k, v] of [['shape', 'tall'], ['colour', 'blue'], ['pattern', 'stripes'], ['ribbon', 'bow']]) { await a.locator(`[data-${k}=${v}]`).tap(); assert.equal(await a.locator(`[data-${k}=${v}]`).getAttribute('aria-checked'), 'true'); }
    await act(a, 'continue'); await a.locator('.on textarea').fill('Warm socks forever.'); await act(a, 'wrap'); await on(a, 'send');
    await a.evaluate(() => { const x = document.querySelector('.send [data-act=deliver]'); for (let i = 0; i < 6; i++) x.click(); }); await on(a, 'land');
    const live = () => Object.values(world.worlds.gifts).filter(g => g.s === 'a'); assert.equal(live().length, 1); assert.equal(live()[0].d, '2412'); ok('B  six frantic taps still place one gift, exactly as designed');
    assert.match(await textOf(a, '.land h1'), /Christmas collection/); assert.equal(await shelf(a), 0); assert.match(await textOf(a, '.find h2'), /Just yours/); ok('B  Asha cannot open her own');
    await Promise.all([b, c].map(reopen)); assert.equal(await shelf(b), 1); assert.equal(await shelf(c), 1); assert(!(await b.content()).includes('socks')); ok('B  Ben and Cleo both find it, message hidden');
    await Promise.all([b, c].map(p => p.locator('.hit').tap()));                                    // the same instant
    const end = p => p.waitForFunction(`document.querySelector('.read.on') ? 'read' : /first|yet/.test(document.querySelector('.find.on')?.textContent||'') && 'lost'`).then(h => h.jsonValue());
    const res = await Promise.all([end(b), end(c)]); assert.deepEqual([...res].sort(), ['lost', 'read']); const win = res[0] === 'read' ? b : c, lose = win === b ? c : b;
    assert.equal(await textOf(win, '.card p'), 'Warm socks forever.'); assert(!(await lose.content()).includes('socks')); ok(`B  they tap together: ${win === b ? 'Ben' : 'Cleo'} opens it, the other is told kindly and never gets the text`);
    await win.waitForTimeout(500); assert.equal(live().length, 0); await reopen(lose); assert.equal(await shelf(lose), 0); ok('B  it is marked opened for everyone');
    for (const p of [a, b, c]) assert.deepEqual(p.errors, []);
  },
  async anonymous() {
    const { port, world } = await serve(0); await seed.person(world, 'cleo'); const b = await open(port, 'ben', small);
    await wrap(b, 'direct', 'Guess who.', { to: 'cleo', anon: true }); await deliver(b); assert.equal(await b.locator('.land .share').count(), 0);
    await wrap(b, 'community', 'Guess again.', { anon: true }); await deliver(b); assert.deepEqual(b.errors, []); await b.close(); assert(!JSON.stringify(Object.entries(world.worlds).filter(([k]) => !/people/.test(k))).includes('ben'));
    const c = await open(port, 'cleo', small); await c.waitForSelector('.foryou.on'); await act(c, 'mail'); await on(c, 'read'); assert.equal(await textOf(c, '.card p'), 'Guess who.'); assert.equal(await textOf(c, '.card cite'), '— Someone from Plethora'); await act(c, 'done'); ok('C  an anonymous direct gift is readable and unsigned');
    await c.waitForTimeout(500); if (!await c.locator('.find.on').count()) await shelf(c); await c.locator('.hit').first().tap(); await c.waitForFunction(`document.querySelector('.read.on .card p')?.textContent === 'Guess again.'`); assert.equal(await textOf(c, '.card cite'), '— Someone from Plethora'); assert(!/\bben\b/.test(await c.locator('.gr').textContent())); ok('C  an anonymous community gift too, and the sender’s name is stored nowhere'); assert.deepEqual(c.errors, []);
  },
  async persistence() {
    const { port } = await serve(0); const b = await open(port, 'ben', small); await wrap(b, 'community', 'Still here tomorrow'); await deliver(b); await b.context().close();
    const a = await open(port, 'asha', small); assert.equal(await shelf(a), 1); await a.locator('.hit').tap(); await on(a, 'read'); assert.equal(await textOf(a, '.card p'), 'Still here tomorrow'); await a.waitForTimeout(500); await a.context().close();
    const again = await open(port, 'cleo', small); assert.equal(await shelf(again), 0); ok('D  a gift outlives the session that made it, and so does its opening'); assert.deepEqual(again.errors, []);
  },
  async faults() {
    const { port, world, faults } = await serve(0); await seed.person(world, 'ben'); const p = await open(port, 'asha');
    await wrap(p, 'community', 'Persistent').catch(e => { throw e; }); faults.lose = 1; await act(p, 'deliver'); await p.waitForFunction(`/didn’t go through/.test(document.querySelector('.send .err').textContent)`); assert.equal(await textOf(p, '.send [data-act=deliver]'), 'Try again');
    await deliver(p); assert.equal(Object.values(world.worlds.gifts).filter(g => g.s === 'a').length, 1); ok('a lost answer shows an error; trying again leaves one gift, not two');
    await act(p, 'direct'); await act(p, 'continue'); await on(p, 'msg'); assert(await p.locator('.on [data-act=wrap]').isDisabled()); await p.locator('.on textarea').fill('   '); await p.locator('#gr-to').fill('ben'); assert(await p.locator('.on [data-act=wrap]').isDisabled()); ok('an empty message cannot be wrapped');
    await p.locator('.on textarea').fill('x'.repeat(400)); assert.equal((await p.locator('.on textarea').inputValue()).length, 250); assert.equal(await textOf(p, '.msg .count'), '250/250'); ok('250 characters, no more');
    for (const [name, re] of [['ghost', /hasn’t visited/], ['@Asha', /That’s you/]]) { await p.locator('#gr-to').fill(name); await act(p, 'wrap'); await p.waitForFunction(r => new RegExp(r).test(document.querySelector('.msg .err').textContent), re.source); } ok('unknown usernames and your own are refused, with a reason');
    faults.fail = 1; await p.locator('#gr-to').fill('ben'); await act(p, 'wrap'); await p.waitForFunction(`/couldn’t look/.test(document.querySelector('.msg .err').textContent)`); await act(p, 'wrap'); await on(p, 'send'); ok('a failed lookup can be retried and keeps the message');
    faults.fail = 1e9; const q = await open(port, 'cleo'); await q.waitForFunction(`/couldn’t load/.test(document.querySelector('.land .link').textContent)`); assert.equal(world.local('cleo', 'me'), null); faults.fail = 0; await act(q, 'discover'); await q.waitForFunction(`/1 waiting/.test(document.querySelector('.land .link').textContent)`); ok('offline: says so, then recovers on tap');
    await shelf(q); faults.fail = 1e9; await q.locator('.hit').first().tap(); await q.waitForFunction(`/can’t reach/.test(document.querySelector('.find.on h2')?.textContent||'')`); faults.fail = 0; await act(q, 'more'); await q.waitForSelector('.hit'); await q.locator('.hit').first().tap(); await on(q, 'read'); ok('opening while offline loses nothing');
    assert.deepEqual(p.errors.concat(q.errors), []);
  },
  async lifecycle() {
    const { port, world } = await serve(0); const a = await seed.person(world, 'asha'); await seed.gifts(a, 3, true);
    const f = await open(port, 'ben', { q: 'nothree', raw: 1 }); await on(f, 'fatal'); await act(f, 'reload'); await on(f, 'land'); await f.waitForFunction('window.__frames > 1'); ok('a failed 3D download explains itself and recovers on retry');
    const g = await open(port, '', { q: 'x' }); await act(g, 'community'); await act(g, 'continue'); await on(g, 'msg'); assert.equal(await textOf(g, '.msg .who'), 'Someone from Plethora'); assert.equal(await g.locator('.msg .tog').isVisible(), false); ok('without a username, gifts are simply anonymous');
    await f.evaluate('window.__destroy()'); await f.waitForTimeout(700); assert.deepEqual(f.errors, []); ok('closing cleans up without errors');
    const p = await open(port, 'cleo', { calm: false }); await shelf(p); await p.locator('.hit').first().tap(); await p.waitForTimeout(300); await act(p, 'skip'); await on(p, 'read'); await act(p, 'done'); await p.waitForSelector('.hit'); assert.equal(await p.locator('.hit').count(), 2);
    await p.locator('.mute').tap(); assert.equal(await p.locator('.mute').getAttribute('aria-label'), 'Turn sound on'); await reopen(p); assert.equal(await p.locator('.mute').getAttribute('aria-label'), 'Turn sound on'); ok('skip works, sound choice is remembered'); assert.deepEqual(p.errors, []);
    assert(await p.evaluate(`!window.__calls.some(c => c[0]==='start')`)); ok('nothing starts before a touch');
  },
  async layout(half) {                                                                    // layout1 + layout2 are its two halves
    const { port, world } = await serve(0); const s = await seed.person(world, 'maker'); await seed.gifts(s, 12); const long = 'a_very_long_username_indeed_1234567890'; await seed.person(world, long); await seed.person(world, 'ben'); await seed.mail(s, 'ben', 'W'.repeat(250));
    const all = [[320, 568, 'frame'], [360, 640, 'frame'], [375, 667, 'top=20&bottom=74'], [360, 800, 'top=32&bottom=130'], [430, 932, ''], [820, 1180, 'top=24&bottom=94']], sizes = half ? all.filter((_, i) => i % 2 === half - 1) : all;
    const check = (p, tag, typing) => p.evaluate(([tag, typing]) => {
      const out = [], S = document.querySelector('.gr-s.on'), R = S.getBoundingClientRect(), g = document.querySelector('.gr'), t = parseFloat(getComputedStyle(g).getPropertyValue('--t')), b = parseFloat(getComputedStyle(g).getPropertyValue('--b'));
      if (document.documentElement.scrollWidth > innerWidth) out.push('horizontal overflow');
      const vis = e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).display !== 'none'; };
      for (const e of S.querySelectorAll('button,h1,h2,p,input,textarea,.card,.who,.err')) { if (!vis(e) || e.closest('.foryou') || e.classList.contains('hit')) continue; const r = e.getBoundingClientRect(), n = e.className || e.tagName;
        const end = typing ? S.scrollHeight - S.scrollTop - b : innerHeight - b;    // while typing, the form may scroll
        if (r.left < -.5 || r.right > innerWidth + .5 || r.top < t - .5 || r.bottom > end + .5) out.push(`${n} outside safe area (${r.top | 0}..${r.bottom | 0} of ${t}..${innerHeight - b})`);
        if (e.tagName === 'BUTTON' && (r.height < 38 || r.width < 40) && !e.closest('.err')) out.push(`${n} too small ${r.width | 0}x${r.height | 0}`);
        if (e.scrollWidth > e.clientWidth + 1 && !/who/.test(n) && e.tagName !== 'INPUT') out.push(n + ' clipped');
        if (tag.endsWith(' land') && e.tagName === 'H1' && r.height > 2.5 * parseFloat(getComputedStyle(e).lineHeight)) out.push('headline over two lines'); }
      const kids = [...S.children].filter(e => vis(e) && !/hits|skip|foryou/.test(e.className)); for (let i = 1; i < kids.length; i++) if (kids[i].getBoundingClientRect().top < kids[i - 1].getBoundingClientRect().bottom - 1) out.push(`${kids[i].className} overlaps ${kids[i - 1].className}`);
      const sp = S.querySelector('.space:not([style])'); if (!typing && sp && sp.getBoundingClientRect().height < 72) out.push('no room for the present: ' + (sp.getBoundingClientRect().height | 0));
      for (const h of S.querySelectorAll('.hit')) { const r = h.getBoundingClientRect(); if (r.width < 44 || r.height < 44 || r.left < 0 || r.right > innerWidth) out.push(`gift target ${r.left | 0}+${r.width | 0}x${r.height | 0}`); }
      return out.map(x => tag + ': ' + x);
    }, [tag, typing]);
    const bad = [];
    const one = async ([w, h, q]) => {
      const p = await open(port, 'ben' , { w, h, q }), T = n => `${w}x${h} ${n}`; await p.waitForSelector('.foryou.on'); const c = async (n, typing) => { await p.waitForTimeout(250); bad.push(...await check(p, T(n), typing)); };
      await c('land'); await act(p, 'direct'); await c('make'); await act(p, 'continue'); await p.locator('.on textarea').fill('W'.repeat(250)); await p.locator('#gr-to').fill('nobody_with_a_long_name_at_all_1234567'); await act(p, 'wrap'); await p.waitForFunction(`document.querySelector('.msg .err').textContent`); await c('message+error');
      await p.setViewportSize({ width: w, height: Math.round(h * .62) }); await c('message, keyboard open', true); if (process.env.SHOT && w < 400) await p.screenshot({ path: `${process.env.SHOT}/kbd-${w}x${h}.png` }); await p.locator('.on [data-act=wrap]').tap(); await p.waitForTimeout(200); await p.evaluate(() => { document.querySelector('.msg').scrollTop = 0; }); await p.setViewportSize({ width: w, height: h });
      await p.locator('#gr-to').fill(long); await act(p, 'wrap'); await on(p, 'send'); await c('send'); await act(p, 'back'); await on(p, 'msg'); await act(p, 'back'); await on(p, 'make'); await act(p, 'back'); await on(p, 'land');
      await shelf(p); for (let i = 0; i < 3; i++) { await p.waitForTimeout(500); await c('discover'); if (i < 2) await act(p, 'more'); } assert.deepEqual(p.errors, []); await p.context().close();
    };
    for (const z of sizes) await one(z);
    const m = await open(port, 'ben', { w: 320, h: 568, q: 'frame' }); await m.waitForSelector('.foryou.on'); await act(m, 'mail'); await on(m, 'read'); await m.waitForTimeout(400); bad.push(...await check(m, '320x568 longest message')); if (process.env.SHOT) await m.screenshot({ path: process.env.SHOT + '/longest.png' });
    if (bad.length) throw new Error('layout\n' + [...new Set(bad)].join('\n')); ok(`E  ${sizes.length} screen sizes: nothing clipped, overlapping, undersized or outside the safe area`);
  },
  layout1: () => suites.layout(1),
  layout2: () => suites.layout(2)
};
(async () => {
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const names = process.argv[2] ? process.argv[2].split(',') : Object.keys(suites).filter(n => !/\d/.test(n)); let failed = 0;
  for (const n of names) { const t = Date.now(); await suites[n]().catch(e => { failed++; console.log(`FAILED ${n}: ${String(e.stack || e).slice(0, 2200)}`); }); for (const c of browser.contexts()) await c.close(); console.log(`${n} ${((Date.now() - t) / 1000).toFixed(0)}s`); }
  await browser.close(); console.log(failed ? failed + ' suites failed' : 'all suites passed'); process.exit(failed ? 1 : 0);
})();
