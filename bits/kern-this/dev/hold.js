const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 402, height: 874 } });
  await page.goto('http://localhost:8766/dev/index.html');
  await page.waitForFunction(() => window.__kt && Object.keys(window.__kt.signs).length);
  await page.mouse.click(201, 600);
  await page.waitForFunction(() => window.__kt.state.s === 'PUZZLE_ACTIVE', null, { timeout: 8000 });
  await page.evaluate(() => { const k = window.__kt; k.select(k.activeWords()[0], 0); k.go('PAIR_SELECTED'); });
  const g0 = await page.evaluate(() => window.__kt.activeWords()[0].gaps[0]);
  const bx = await page.locator('.kt-btn').last().boundingBox();
  await page.mouse.move(bx.x + 10, bx.y + 10); await page.mouse.down(); await page.waitForTimeout(1000); await page.mouse.up();
  await page.waitForTimeout(300);
  console.log('gap', g0, '->', await page.evaluate(() => window.__kt.activeWords()[0].gaps[0]));
  await b.close();
})();
