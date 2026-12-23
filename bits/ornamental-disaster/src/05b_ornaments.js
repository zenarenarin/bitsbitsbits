// The ornament family: four silhouettes, four materials, a few painted versions of each.
// Drawn from the hook down, inside the same outline the physics uses (CONFIG.ornaments halfW / height).
const LOOKS = {
  heavy: [
    { base: '#7a2f38', dark: '#3f1a24', lit: '#b9605a', band: '#e3bd76', mark: '#56202b' },
    { base: '#b54e37', dark: '#6a2620', lit: '#e08a63', band: '#f3e0b4', mark: '#7b2b24' },
    { base: '#c1903f', dark: '#75501f', lit: '#efd091', band: '#7a2f38', mark: '#f3dca6' }
  ],
  glass: [
    { tint: '#9cc0c1', deep: '#4b7378', rim: '#e4f3ee', star: '#f6ecd2' },
    { tint: '#d9a49a', deep: '#8d5253', rim: '#fbe6d8', star: '#fbf0d8' },
    { tint: '#d9c98c', deep: '#86783f', rim: '#fbf5d6', star: '#fdf6df' }
  ],
  long: [
    { base: '#efdfba', dark: '#a98a5c', lit: '#fdf7e4', a: '#b54e37', b: '#3d5e52' },
    { base: '#4f7f80', dark: '#28484c', lit: '#93b9b2', a: '#ebcb91', b: '#f3e6ca' },
    { base: '#d38a4c', dark: '#8a4d2c', lit: '#f3c287', a: '#56313a', b: '#f3e6ca' }
  ],
  feather: [
    { base: '#f1e4c8', shade: '#c4ad85', tip: '#cf9a4a', rib: '#8a6838' },
    { base: '#a9c0b8', shade: '#6f8f8b', tip: '#f3e6ca', rib: '#46605f' }
  ]
};

const PAINT = {
  cap(g, b, w) {
    b.shape([[-w, 0.8], [w, 0.8], [w * 1.12, 6], [-w * 1.12, 6]], 0.25, INK.gold);
    g.fillStyle = INK.antique; g.fillRect(-w * 0.7, 1, w * 0.5, 4.6); g.fillStyle = fade(INK.goldDeep, 0.8); g.fillRect(w * 0.45, 1, w * 0.5, 4.8);
    g.strokeStyle = fade(INK.goldDeep, 0.7); g.lineWidth = 0.6; g.beginPath(); for (let i = -2; i <= 2; i++) { g.moveTo(i * w * 0.36, 3.4); g.lineTo(i * w * 0.36, 6); } g.stroke();
    g.strokeStyle = INK.brass; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0.2, 1.9, Math.PI * 0.95, Math.PI * 2.05); g.stroke();
  },
  // strokes that follow a ball round from the lit side to the shaded side
  ball(g, b, y, r, k, n) {
    b.blob(0, y, r, r, k.base, 0.008); g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    for (let i = 0; i < n; i++) { const t = b.between(-0.5, 2.0), q = r * b.between(0.62, 1.02); b.swipe(Math.cos(t) * q, y + Math.sin(t) * q, t + Math.PI / 2, r * 0.75, r * 0.3, k.dark, 0.13 + 0.10 * (q / r)); }
    for (let i = 0; i < n * 0.6; i++) { const t = b.between(3.0, 4.9), q = r * b.between(0.3, 0.72); b.swipe(Math.cos(t) * q, y + Math.sin(t) * q, t + Math.PI / 2, r * 0.6, r * 0.22, k.lit, 0.15); }
    g.restore();
  },
  heavy(g, b, k) {
    const r = 18, y = 22; PAINT.cap(g, b, 5.4); PAINT.ball(g, b, y, r, k, 30);
    g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    const ring = (dy, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, y + dy, r + 1, 5.5, 0, 0, Math.PI); g.stroke(); };
    ring(-4.5, 7.5, fade(k.mark, 0.6)); ring(-4.5, 6, k.band); ring(-8.2, 0.9, k.band); ring(-0.6, 0.9, k.band);
    for (let i = -3; i <= 3; i++) { const x = i * 5, dy = 5.5 * Math.sqrt(1 - (x / (r + 1)) ** 2); b.needle(x - 2.3, y - 4.5 + dy, 0.7, 2.6, 1.8, 0, k.mark); b.needle(x + 2.3, y - 4.5 + dy, Math.PI - 0.7, 2.6, 1.8, 0, k.mark); }
    for (let i = -2; i <= 2; i++) b.blob(i * 6.2 + b.n(0.5), y + 9.5 - Math.abs(i) * 1.2, 1.1, 1.1, fade(k.band, 0.85));
    const sh = g.createLinearGradient(-r, y - r, r, y + r); sh.addColorStop(0.45, fade(k.dark, 0)); sh.addColorStop(1, fade(k.dark, 0.75)); g.fillStyle = sh; g.fillRect(-r, y - r, r * 2, r * 2);
    g.strokeStyle = fade(INK.antique, 0.4); g.lineWidth = 1.3; g.beginPath(); g.arc(0, y, r - 1.7, 0.5, 1.5); g.stroke(); // warm floor bounced into the shade
    g.restore();
    b.swipe(-7.6, y - 9.6, -0.72, 9, 3.6, '#fff6e2', 0.85); b.blob(-11.4, y - 4.2, 1.2, 1.7, 'rgba(255,246,226,.7)');
  },
  glass(g, b, k) {
    const r = 13, y = 17; PAINT.cap(g, b, 3.8);
    const m = g.createRadialGradient(-2, y - 3, 2, 0, y, r); m.addColorStop(0, fade(k.tint, 0.5)); m.addColorStop(0.62, fade(k.tint, 0.66)); m.addColorStop(0.88, fade(k.deep, 0.78)); m.addColorStop(1, fade(k.rim, 0.95));
    g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
    for (let i = 0; i < 9; i++) { const t = b.between(0, 1.7); b.swipe(Math.cos(t) * 9.5, y + Math.sin(t) * 9.5, t + 1.57, 8, 3, k.deep, 0.2); }
    for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283 + 0.2; b.needle(0.6, y + 1.2, t, i % 2 ? 5 : 8, 1.5, 0, fade(k.star, 0.95)); } // a frost star, painted on the inside
    g.restore();
    g.strokeStyle = fade(k.rim, 0.95); g.lineWidth = 1; g.beginPath(); g.arc(0, y, r - 0.6, 0, 7); g.stroke();
    // the window, seen in the glass
    g.fillStyle = 'rgba(255,252,240,.92)'; g.beginPath(); g.moveTo(-9.4, y - 3.6); g.quadraticCurveTo(-8.4, y - 8, -4.6, y - 9.6); g.lineTo(-3.2, y - 6.2); g.quadraticCurveTo(-6, y - 5, -6.6, y - 2.2); g.fill();
    g.strokeStyle = fade(k.deep, 0.85); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-8, y - 6.8); g.lineTo(-4.8, y - 4.2); g.stroke();
    g.strokeStyle = 'rgba(255,252,240,.7)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); g.arc(0, y, r - 3, 0.5, 1.15); g.stroke();
  },
  long(g, b, k) {
    PAINT.cap(g, b, 3.4);
    const path = () => { g.beginPath(); g.moveTo(-3, 5.4); g.bezierCurveTo(-9, 8, -10.2, 17, -7.4, 22); g.bezierCurveTo(-5.2, 25, -5.4, 26, -6.4, 29); g.bezierCurveTo(-7, 39, -2.4, 46, -1, 52); g.lineTo(0, 56); g.lineTo(1, 52); g.bezierCurveTo(2.4, 46, 7, 39, 6.4, 29); g.bezierCurveTo(5.4, 26, 5.2, 25, 7.4, 22); g.bezierCurveTo(10.2, 17, 9, 8, 3, 5.4); g.closePath(); };
    g.fillStyle = k.base; path(); g.fill(); g.save(); path(); g.clip();
    for (let i = 0; i < 12; i++) b.swipe(b.between(3, 9), 6 + i * 4, 1.5, 9, 4, k.dark, 0.24);
    const ring = (y, w, col, d) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, y, 11, d || 2.6, 0, 0, Math.PI); g.stroke(); };
    ring(9.5, 1.3, k.b); ring(13.5, 4.4, k.a); ring(18, 1.3, k.b); ring(24, 2.6, k.b, 2);
    for (let i = 0; i < 4; i++) { const y = 31.5 + i * 4.6, w = 6.6 - i * 1.2; g.strokeStyle = i % 2 ? k.b : k.a; g.lineWidth = 2 - i * 0.2; g.beginPath(); g.moveTo(-w, y); g.lineTo(0, y + 3); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 6; i++) b.swipe(-4.2 + b.n(0.8), 9 + i * 6, 1.57, 7, 1.8, k.lit, 0.34);
    const sh = g.createLinearGradient(-8, 0, 9, 0); sh.addColorStop(0.5, fade(k.dark, 0)); sh.addColorStop(1, fade(k.dark, 0.7)); g.fillStyle = sh; g.fillRect(-11, 4, 22, 53);
    g.restore(); b.swipe(-5, 12, 1.35, 6, 1.7, '#fffaea', 0.9); b.swipe(-3.6, 33, 1.5, 6, 1.1, '#fffaea', 0.7);
    b.blob(0, 55.4, 1.3, 1.3, INK.brass);
  },
  feather(g, b, k) {
    const quill = t => [Math.sin(t * 2.5) * 2.9 - t * 1.4, 1 + t * 37];
    b.shape([[-1.6, 0.6], [1.6, 0.6], [1.3, 5], [-1.3, 5]], 0.1, INK.brass);
    for (const [pass, n, a] of [[0, 34, 0.95], [1, 26, 0.8], [2, 12, 0.85]]) for (let i = 0; i < n; i++) { // barbs, long and soft in the middle
      const t = 0.12 + 0.86 * (i / n), [x, y] = quill(t), side = i % 2 ? 1 : -1, len = 9.6 * Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.04) * Math.PI), 0.7) * (pass ? 0.8 : 1) * b.between(0.8, 1.05);
      const col = pass === 2 ? k.tip : pass ? (side > 0 ? k.shade : '#fffaf0') : side > 0 ? mix(k.base, k.shade, 0.45) : k.base;
      g.globalAlpha = a * (pass === 2 ? 0.3 + t * 0.6 : 1); b.needle(x, y, Math.PI / 2 - side * b.between(0.55, 0.85), len, pass ? 1 : 2.4, 1, col);
    }
    g.globalAlpha = 1; b.line([0, 0.2, 0.4, 0.6, 0.8, 1].map(t => quill(t * 0.97)), 1, k.rib);
  }
};
