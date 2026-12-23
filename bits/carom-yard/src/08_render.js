// A felt table with walnut rails and turned-wood toy tanks, seen from straight above.
const INK = {
  room: '#241a14', felt: '#2c6655', feltEdge: '#245747', rail: '#6f452a', railTop: '#93623c', shade: 'rgba(10,28,22,.34)',
  cream: '#f3e7cf', muted: '#c2ac8c', dark: '#1c1410',
  side: [{ body: '#f1e4c8', deck: '#fff8e8', trim: '#a98c5f', shell: '#fff6df' }, { body: '#c8452f', deck: '#e2654c', trim: '#7d2417', shell: '#ff8a6b' }]
};

function makeRenderer(ctx) {
  const opts = { maxDpr: 2, coordinateSpace: 'css' };
  const table = ctx.createCanvas2D({ ...opts, layer: 'background', input: 'passthrough' });
  const canvas = ctx.createCanvas2D({ ...opts, layer: 'content', input: 'auto', touchAction: 'none' });
  const bg = table.getContext('2d'), g = canvas.getContext('2d');
  const R = { canvas, view: { x: 0, y: 0, s: 1 }, puffs: [] };
  const rounded = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

  // Portrait: maze above, thumbs below. Landscape: maze in the middle, thumbs either side.
  R.layout = controls => {
    const W = ctx.width, H = ctx.height, a = ctx.contentSafeArea ?? ctx.safeArea ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const top = a.top + 56, wide = W > H, pad = 10;
    const availW = wide ? W - a.left - a.right - 300 : W - a.left - a.right - pad * 2;
    const availH = H - a.bottom - top - (wide ? pad : 158);
    const s = Math.max(20, Math.min(availW / CFG.cols, availH / CFG.rows));
    const mw = s * CFG.cols, mh = s * CFG.rows;
    R.view = { s, x: (W - mw) / 2, y: wide ? top + (availH - mh) / 2 : top + Math.max(0, (availH - mh) * 0.35) };
    const low = R.view.y + mh, cy = wide ? H - a.bottom - 90 : (low + H - a.bottom) / 2 + 4;
    const inset = wide ? Math.max(80, (W - mw) / 4) : Math.max(88, W * 0.23);
    controls.radius = Math.max(44, Math.min(58, (H - a.bottom - low) * 0.34 || 54));
    controls.base = { x: a.left + inset, y: cy }; controls.fire = { x: W - a.right - inset, y: cy, r: controls.radius * 0.84 };
    return { left: Math.max(a.left + 12, wide ? a.left + 12 : R.view.x), right: Math.max(a.right + 12, wide ? a.right + 12 : W - R.view.x - mw), top: a.top };
  };

  R.table = maze => {
    const { x, y, s } = R.view, px = v => v * s;
    bg.fillStyle = INK.room; bg.fillRect(0, 0, ctx.width, ctx.height);
    bg.fillStyle = INK.feltEdge; bg.fillRect(x, y, px(maze.cols), px(maze.rows));
    bg.fillStyle = INK.felt; bg.fillRect(x + s * 0.12, y + s * 0.12, px(maze.cols) - s * 0.24, px(maze.rows) - s * 0.24);
    const each = fn => { for (const q of maze.rects) fn(x + px(q.x0), y + px(q.y0), px(q.x1 - q.x0), px(q.y1 - q.y0)); };
    const r = s * 0.02;
    bg.fillStyle = INK.shade; each((a, b, w, h) => { rounded(bg, a + s * 0.03, b + s * 0.05, w, h, r); bg.fill(); });
    bg.fillStyle = INK.rail; each((a, b, w, h) => { rounded(bg, a, b, w, h, r); bg.fill(); });
    const i = s * 0.028; bg.fillStyle = INK.railTop; each((a, b, w, h) => { rounded(bg, a + i, b + i, w - 2 * i, h - 2 * i, r); bg.fill(); });
  };

  const tank = (t, seat, mine, pulse) => {
    const c = INK.side[seat], { hl, hw, muzzle } = CFG.tank, d = t.drawn || [0, 0, 0];
    g.save(); g.translate(t.x + d[0], t.y + d[1]);
    if (mine && pulse > 0) { g.strokeStyle = INK.cream; g.globalAlpha = pulse; g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.38 + 0.05 * pulse, 0, 7); g.stroke(); g.globalAlpha = 1; }
    g.rotate(t.a + d[2]);
    g.fillStyle = INK.shade; rounded(g, -hl + 0.02, -hw + 0.035, hl * 2, hw * 2, 0.07); g.fill();
    g.fillStyle = INK.dark; for (const side of [-1, 1]) { rounded(g, -hl, side > 0 ? hw - 0.075 : -hw, hl * 2, 0.075, 0.03); g.fill(); }
    g.fillStyle = c.body; rounded(g, -hl + 0.015, -hw + 0.045, hl * 2 - 0.03, hw * 2 - 0.09, 0.085); g.fill();
    g.fillStyle = c.trim; rounded(g, 0.02, -0.042, muzzle - 0.02, 0.084, 0.02); g.fill();
    g.fillStyle = c.deck; rounded(g, 0.02, -0.026, muzzle - 0.05, 0.052, 0.015); g.fill();
    g.fillStyle = c.trim; g.beginPath(); g.arc(-0.03, 0, 0.108, 0, 7); g.fill();
    g.fillStyle = c.deck; g.beginPath(); g.arc(-0.03, 0, 0.086, 0, 7); g.fill();
    g.strokeStyle = c.trim; g.lineWidth = 0.012; g.beginPath(); g.arc(-0.03, 0, 0.045, 0, 7); g.stroke();
    g.restore();
  };

  R.burst = (x, y, seat, now) => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + (i % 3) * 0.2, v = 0.5 + (i * 7 % 5) * 0.16; R.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, c: seat < 0 ? INK.cream : i % 3 ? INK.side[seat].body : INK.side[seat].trim }); } };

  R.frame = (w, now, controls, { count, pulse, active }) => {
    const { x, y, s } = R.view;
    g.clearRect(0, 0, ctx.width, ctx.height);
    g.save(); g.translate(x, y); g.scale(s, s);
    for (const p of w.pins) if (p.up) {
      g.fillStyle = INK.shade; g.beginPath(); g.arc(p.x + 0.02, p.y + 0.035, CFG.pinR, 0, 7); g.fill();
      g.fillStyle = INK.cream; g.beginPath(); g.arc(p.x, p.y, CFG.pinR, 0, 7); g.fill();
      g.strokeStyle = '#c8452f'; g.lineWidth = 0.03; g.beginPath(); g.arc(p.x, p.y, CFG.pinR * 0.58, 0, 7); g.stroke();
    }
    w.tanks.forEach((t, i) => { if (t.alive) tank(t, i, i === w.me, pulse); });
    for (const q of w.shells) {
      const left = q.t0 + CFG.shell.lifeMs - now, r = CFG.shell.r * Math.max(0.35, Math.min(1, left / 500));
      g.fillStyle = INK.dark; g.beginPath(); g.arc(q.x, q.y, r + 0.016, 0, 7); g.fill();
      g.fillStyle = INK.side[q.owner].shell; g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fill();
    }
    R.puffs = R.puffs.filter(p => now - p.at < 600 && now >= p.at - 50);
    for (const p of R.puffs) { const k = Math.max(0, (now - p.at) / 600), e = 1 - (1 - k) * (1 - k); g.fillStyle = p.c; g.globalAlpha = 1 - k; g.beginPath(); g.arc(p.x + p.vx * e, p.y + p.vy * e, 0.06 * (1 - k * 0.6), 0, 7); g.fill(); g.globalAlpha = 1; }
    g.restore();

    if (count) {
      g.fillStyle = 'rgba(28,20,16,.72)'; g.beginPath(); g.arc(x + s * CFG.cols / 2, y + s * CFG.rows / 2, s * 0.95, 0, 7); g.fill();
      g.fillStyle = INK.cream; g.font = `400 ${s * 1.15}px 'DM Serif Display', Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(count, x + s * CFG.cols / 2, y + s * CFG.rows / 2 + s * 0.05);
    }

    const k = controls.stick, bx = k ? k.ox : controls.base.x, by = k ? k.oy : controls.base.y, r = controls.radius;
    g.globalAlpha = active ? 1 : 0.4;
    g.fillStyle = 'rgba(243,231,207,.07)'; g.strokeStyle = 'rgba(243,231,207,.4)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.stroke();
    if (!k) { g.fillStyle = 'rgba(243,231,207,.5)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(bx, by); g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(r - 7, 0); g.lineTo(r - 15, -5.5); g.lineTo(r - 15, 5.5); g.fill(); g.restore(); } }
    g.fillStyle = INK.cream; g.beginPath(); g.arc(k ? k.x : bx, k ? k.y : by, r * 0.4, 0, 7); g.fill();
    const f = controls.fire, down = controls.fireId !== null;
    g.fillStyle = down ? '#a5361f' : '#c8452f'; g.beginPath(); g.arc(f.x, f.y, f.r * (down ? 0.94 : 1), 0, 7); g.fill();
    g.fillStyle = INK.cream; g.beginPath(); g.arc(f.x, f.y, f.r * 0.24, 0, 7); g.fill();
    g.globalAlpha = 1;
  };
  return R;
}
