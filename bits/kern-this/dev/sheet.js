// node dev/sheet.js <out.png> : contact sheet of every word at its reference spacing (black)
// with its designed starting state (red) underneath, plus the numbers.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:8777/dev/index.html');
  await p.waitForFunction(() => window.__kt && __kt.state === 'INTRO' && __kt.lines.length, null, { timeout: 15000 });
  const rep = await p.evaluate(() => {
    const K = __kt, NS = 'http://www.w3.org/2000/svg';
    const items = [];
    const add = (w, tag) => items.push(Object.assign({ tag }, w));
    for (const k of ['l1', 'l2', 'l3a', 'l3b', 'l5serif', 'l5other', 'l6']) K.BANK[k].forEach(w => add(w, k));
    K.BANK.l4.forEach(t => items.push({ text: t, face: 'grotesk', tag: 'l4', optical: true }));
    K.SPECIMENS.forEach(sp => sp.lines.forEach(l => l.err && add(l, 'spec' + sp.no)));
    document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#F1EEE5;overflow:visible';
    const svg = document.createElementNS(NS, 'svg'); document.body.appendChild(svg);
    const cols = 3, cw = 460, size = 56, rowH = 170;
    svg.setAttribute('width', cols * cw); svg.setAttribute('height', Math.ceil(items.length / cols) * rowH + 20);
    const out = [];
    items.forEach((w, j) => {
      const ln = K.makeLine({ text: w.text, face: w.face, role: 'word' });
      if (w.optical) { const eq = K.equalInkStart(ln); ln.start = eq.start; ln.errIdx = eq.errIdx; } else K.applyErrors(ln, w.err);
      const x0 = (j % cols) * cw + 10, y0 = Math.floor(j / cols) * rowH + 70;
      const f = K.FACES[w.face];
      const draw = (ks, y, col) => {
        let x = 0;
        ln.chars.forEach((ch, i) => {
          const t = document.createElementNS(NS, 'text');
          t.setAttribute('x', x0 + x * size); t.setAttribute('y', y); t.setAttribute('font-size', size);
          t.setAttribute('font-family', '"' + f.fam + '"'); t.setAttribute('font-weight', f.w); t.setAttribute('fill', col);
          t.textContent = ch; svg.appendChild(t);
          if (i < ln.chars.length - 1) x += ln.glyphs[i].adv + ks[i];
        });
      };
      draw(ln.ref, y0, '#171717');
      draw(ln.start, y0 + 62, '#E84D35');
      const lab = document.createElementNS(NS, 'text');
      lab.setAttribute('x', x0); lab.setAttribute('y', y0 + 84); lab.setAttribute('font-size', 10); lab.setAttribute('font-family', 'monospace');
      lab.textContent = w.tag + ' ' + f.id + ' ' + ln.errIdx.map(i => ln.chars[i] + ln.chars[i + 1] + ':' + Math.round((ln.start[i] - ln.ref[i]) * 1000)).join(' ');
      svg.appendChild(lab);
      out.push(w.text + '/' + f.id + ' ref ' + ln.pairs.map((p, i) => ln.chars[i] + ln.chars[i + 1] + '=' + Math.round(p.kRef * 1000) + '(o' + Math.round(p.kOpt * 1000) + ',f' + Math.round(p.kFont * 1000) + ')').join(' ') + '  err ' + ln.errIdx.map(i => ln.chars[i] + ln.chars[i + 1] + ':' + Math.round((ln.start[i] - ln.ref[i]) * 1000)).join(' ') + (w.err && ln.errIdx.length !== w.err.length ? '  !! MISSING ERR' : ''));
    });
    return out;
  });
  console.log(rep.join('\n'));
  await p.screenshot({ path: process.argv[2] || '/tmp/sheet.png', fullPage: true });
  await b.close();
})();
