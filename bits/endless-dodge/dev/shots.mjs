// Autopilot screenshots: node dev/shots.mjs <outdir> [query] [seconds between shots] [count]
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, query = '', from = '20', step = '12', count = '12'] = process.argv.slice(2);
const srv = await serve();
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); });
await p.goto(`${srv.url}/dev/index.html?${query}`);
await p.waitForFunction(() => window.__booted || window.__initError);
await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/start.png` });
await p.evaluate(() => { window.__manual = true; });
await p.mouse.move(200, 380); await p.mouse.down();
for (let i = 0; i < +count; i++) {
  const want = +from + i * +step;
  await p.evaluate(async (want) => {
    const { pilot } = await import('./pilot.mjs');
    await pilot(window.__game, want);
  }, want);
  await p.screenshot({ path: `${out}/${String(i).padStart(2, '0')}.png` });
}
console.log(await p.evaluate(() => JSON.stringify({ state: __game.state, travel: __game.travel, stage: __game.progress.stage })));
await b.close(); srv.close();
