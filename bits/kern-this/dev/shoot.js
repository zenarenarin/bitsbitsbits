// node dev/shoot.js <outdir> [scenario]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || 'dev/out'; const sc = process.argv[3] || 'intro';
  require('fs').mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, hasTouch: true });
  const errs = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8766/dev/index.html' + (process.argv[4] || ''));
  await page.waitForFunction(() => window.__kt, null, { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, sc + '-0.png') });
  if (sc !== 'intro') {
    await page.mouse.click(201, 500);
    await page.waitForTimeout(4200);
    await page.screenshot({ path: path.join(out, sc + '-1.png') });
  }
  console.log('errors:', errs.join('\n') || 'none');
  await browser.close();
})();
