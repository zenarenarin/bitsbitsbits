// node dev/rounds.js <outdir> r1,r2,...  — jump to rounds, select a broken pair, screenshot
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2]; const list = (process.argv[3] || '0').split(',').map(Number);
  require('fs').mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8766/dev/index.html');
  await page.waitForFunction(() => window.__kt && window.__kt.state && Object.keys(window.__kt.signs).length);
  await page.mouse.click(201, 500); await page.waitForTimeout(500);
  for (const r of list) {
    await page.evaluate(r => { const k = window.__kt; k.state.round = r; k.state.restore = r / 10; k.state.restoreShown = r / 10; k.setupRound(r); k.state.revealLen = 0.6; k.go('ENVIRONMENT_REVEAL'); }, r);
    await page.waitForTimeout(2600);
    await page.evaluate(() => { const k = window.__kt; for (const w of k.activeWords()) { const i = w.broken.findIndex(b => b); if (i >= 0) { k.select(w, i); k.go('PAIR_SELECTED'); break; } } });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/r${r + 1}.png` });
  }
  console.log('errors:', errs.join('\n') || 'none');
  await browser.close();
})();
