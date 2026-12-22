// Shared helpers: open the harness on an emulated phone and play with real pointer events.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
exports.open = async ({ w = 402, h = 874, touch = true, scale = 1, query = '' } = {}) => {
  const server = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(d); } }); });
  await new Promise(ok => server.listen(0, ok));
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/dev/index.html${query}`);
  await page.waitForFunction(() => window.__od || window.__initError || window.__log.some(l => l[0] === 'error'));
  const cdp = await context.newCDPSession(page);
  const press = { down: (x, y) => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : page.mouse.move(x, y).then(() => page.mouse.down()),
    move: (x, y) => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y),
    up: () => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up() };
  const ready = () => page.waitForFunction(() => { const r = window.__od.run; return r.state !== 'settling' && (r.state !== 'ready' || r.arrive >= 1); }, null, { timeout: 15000 });
  // finger position that puts the current ornament's hook on a slot
  const aim = (id, slot) => page.evaluate(([id, slot, touch]) => { const o = window.__od, i = o.cfg.branches.findIndex(b => b.id === id), b = o.run.structure.branches[i], p = o.run.bodies.branchPoint(i, b.reach[slot]), s = o.art.toScreen(p.x, p.y), h = o.cfg.ornaments[o.run.current || o.run.drag.type].height * o.view.scale; return { x: s.x, y: s.y + (touch ? h + 26 : h / 2), home: o.view.home }; }, [id, slot, touch]);
  const drag = async (id, slot, { release = true, steps = 14 } = {}) => {
    const t = await aim(id, slot), a = { x: t.home.x, y: t.home.y + 30 }; await press.down(a.x, a.y);
    for (let i = 1; i <= steps; i++) { await press.move(a.x + (t.x - a.x) * i / steps, a.y + (t.y - a.y) * i / steps); await page.waitForTimeout(12); }
    const spot = await page.evaluate(() => { const d = window.__od.run.drag; return d && d.spot && { i: d.spot.i, slot: d.spot.slot, band: d.spot.f.band, stress: d.spot.f.stress }; });
    if (release) await press.up(); return spot;
  };
  const give = type => page.evaluate(t => { window.__od.run.current = t; window.__od.hud.ornament(window.__od.cfg.ornaments[t]); }, type);
  const state = () => page.evaluate(() => { const r = window.__od.run; return { state: r.state, score: r.score, placed: r.placed, mult: r.multiplier, current: r.current, ratio: r.structure.balance().ratio, lean: r.bodies.lean, stress: r.structure.branches.map(b => +r.structure.stress(b).toFixed(3)), broken: r.structure.branches.filter(b => b.broken).map(b => b.id), hung: r.bodies.items.filter(i => i.state === 'hung').length, bodies: r.bodies.items.length }; });
  return { page, press, ready, drag, give, state, aim, errors, close: async () => { await browser.close(); server.close(); } };
};
