// Photographs every screen at a given phone size: node dev/shots.js <outdir> [w] [h] [query] [prefix]
const { chromium } = require('playwright'), { serve } = require('./server'), seed = require('./seed');
(async () => {
  const [out, w = 390, h = 844, query = '', pre = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const person = async (port, user) => {
    const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const p = await c.newPage(); p.setDefaultTimeout(40000); p.on('pageerror', e => console.log(user, 'ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(user, m.text()));
    await p.goto(`http://localhost:${port}/dev/index.html?user=${user}&${query}`); await p.waitForFunction('window.__calls.some(c=>c[0]==="ready")'); return p;
  };
  const snap = async (p, n, ms = 1500) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/${pre}${n}.png` }); };
  const act = (p, a) => p.locator(`.on [data-act=${a}]`).tap();
  const giving = async () => {
    const { srv, port, world } = await serve(0); await seed.person(world, 'ben'); const p = await person(port, 'asha');
    await snap(p, '1-land', 900); await act(p, 'direct'); await snap(p, '2-make');
    for (const [k, v] of [['shape', 'tall'], ['colour', 'gold'], ['pattern', 'stars'], ['ribbon', 'cross']]) await p.locator(`.on [data-${k}=${v}]`).tap();
    await act(p, 'continue'); await p.locator('.on textarea').fill('You were right about the lighthouse. Next year, let’s go when it’s snowing.'); await p.locator('#gr-to').fill('nobody_yet');
    await act(p, 'wrap'); await snap(p, '3b-unknown', 1200); await p.locator('#gr-to').fill('@ben'); await snap(p, '3-message', 700); await act(p, 'wrap'); await snap(p, '4-send'); await act(p, 'deliver'); await p.waitForSelector('.land.on'); await snap(p, '5b-sent', 700);
    await act(p, 'community'); await act(p, 'continue'); await p.locator('.on textarea').fill('hello'); await act(p, 'wrap'); await snap(p, '4c-place', 1300); await act(p, 'deliver'); await snap(p, '5c-placing', 900); await p.waitForSelector('.land.on'); await snap(p, '5d-placed', 700); srv.close();
  };
  const getting = async () => {
    const { srv, port, world } = await serve(0); const a = await seed.person(world, 'asha'); await seed.person(world, 'ben'); await seed.gifts(a, 11); await seed.mail(a, 'ben', 'You were right about the lighthouse. Next year, let’s go when it’s snowing.');
    const p = await person(port, 'ben'); await p.waitForSelector('.foryou.on'); await snap(p, '7-land-mail', 1000);
    await act(p, 'mail'); await snap(p, '8a-centre', 1050); await snap(p, '8b-ribbon', 500); await snap(p, '8c-lid', 300); await p.waitForSelector('.read.on'); await snap(p, '8d-read', 1400); await act(p, 'done'); await p.waitForTimeout(700); await act(p, 'discover'); await p.waitForSelector('.hit'); await snap(p, '9-discover', 1800); srv.close();
  };
  const empty = async () => {
    const { srv, port, world } = await serve(0); const p = await person(port, 'ben'); await act(p, 'discover'); await snap(p, '6-empty', 2000); await act(p, 'back');
    const a = await seed.person(world, 'asha'); await seed.gifts(a, 2, true); await p.waitForTimeout(4200); await act(p, 'discover'); await p.waitForSelector('.hit'); await snap(p, '9c-two', 1500);
    for (let i = 0; i < 2; i++) { await p.locator('.hit').first().tap(); await p.waitForTimeout(150); await act(p, 'skip'); await p.waitForSelector('.read.on'); if ((await p.locator('.card p').textContent()) === seed.LONG) await snap(p, '9b-long', 1300); await act(p, 'done'); if (!i) await p.waitForSelector('.hit'); } srv.close();
  };
  await Promise.all([giving(), getting(), empty()]); await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
