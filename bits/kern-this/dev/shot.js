// node dev/shot.js <outdir> : phone screenshots of intro and first round
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '/tmp/kt';
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const logs = [];
  p.on('console', m => logs.push(m.type() + ': ' + m.text()));
  p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://localhost:8777/dev/index.html?top=59&bottom=34&logo');
  await p.waitForFunction(() => window.__kt, null, { timeout: 15000 });
  await p.waitForTimeout(2600);
  await p.screenshot({ path: out + '/01_intro.png' });
  await p.tap('[data-mode=fix]');
  await p.waitForTimeout(2200);
  await p.screenshot({ path: out + '/02_round.png' });
  console.log(await p.evaluate(() => JSON.stringify({ st: __kt.state, kern: __kt.kernSupported(), err: window.__errors, init: window.__initError })));
  console.log(logs.join('\n'));
  await b.close();
})();
