// Looks at the scene alone, without interface: node dev/look.js <outdir>
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2], root = path.join(__dirname, '..');
  const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('console', m => m.type() !== 'log' && console.log(m.text().slice(0, 900))); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${srv.address().port}/dev/look.html`); await p.waitForFunction('window.ready');
  const snap = async (name, fn) => { await p.evaluate(fn); await p.waitForTimeout(80); await p.screenshot({ path: `${out}/${name}.png` }); };
  await snap('tree', () => { S.syncPile([]); S.show({ c: [0, 3.05, 0], w: 5.6, h: 7.1, pitch: .10, rect: (W, H) => ({ x: 0, y: 176, w: W, h: H - 176 - 262 }) }); S.frame(16); });
  await snap('hero', () => { S.makeHero(L.unpackStyle('0000')); S.finishTweens(); S.show({ c: [0, .62, 5.2], w: 2.1, h: 1.7, pitch: .26, haze: .5, pool: 1, rect: (W, H) => ({ x: 20, y: 130, w: W - 40, h: 300 }) }, 1); S.frame(16); S.frame(16); });
  await snap('hero2', () => { S.makeHero(L.unpackStyle('1221')); S.finishTweens(); S.hero.setTag('for @ben'); S.frame(16); });
  await snap('hero3', () => { S.makeHero(L.unpackStyle('2312')); S.finishTweens(); S.frame(16); });
  await b.close(); srv.close();
})();
