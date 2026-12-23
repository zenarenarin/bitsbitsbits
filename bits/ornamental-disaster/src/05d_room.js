// The house around the tree, and the printed box lid under it. Both are painted once and only blitted after that.
const WALL = { base: '#cda681', shade: '#b48a69', deep: '#9a7059', lit: '#f2dcae', warm: '#e6c08c', blush: '#d69f78' };
const FLOOR = { y: -46, base: '#a5694a', lit: '#dc9f68', dark: '#7c4937', line: '#65392f' };

class RoomPaint {
  // reach: how far the room has to extend, in tree units, for the widest view a collapse asks for
  constructor(reach, res) {
    const { x, top, bottom } = reach;
    this.reach = reach;
    this.sprite = new Sprite(x * 2, top + bottom, x, top, res, 77, (g, b) => {
      this.wall(g, b, x, top); this.floor(g, b, x, bottom); this.sun(g, b);
      this.window(g, b, -372, 40); this.hearth(g, b, 372);
      this.picture(g, b, -156, -402); this.shelf(g, b, 160, -376);
      this.rug(g, b); this.presents(g, b);
      const v = g.createLinearGradient(0, -top, 0, -top + 200); v.addColorStop(0, fade(WALL.deep, 0.35)); v.addColorStop(1, fade(WALL.deep, 0)); g.fillStyle = v; g.fillRect(-x, -top, x * 2, 200);
      for (const k of [-1, 1]) { const e = g.createLinearGradient(k * 170, 0, k * Math.max(x, 420), 0); e.addColorStop(0, fade('#5f3a38', 0)); e.addColorStop(1, fade('#5f3a38', 0.42)); g.fillStyle = e; g.fillRect(k < 0 ? -x : 170, -top, x - 170, top + bottom); } // the room falls away into shade
    });
  }

  wall(g, b, x, top) { // trowelled plaster: big soft strokes, a few scuffs, no pattern
    g.fillStyle = WALL.base; g.fillRect(-x, -top, x * 2, top);
    const area = x * 2 * top;
    for (let i = 0; i < area / 1500; i++) { const px = b.n(x), py = -b.r() * top, far = Math.abs(px) / x; b.swipe(px, py, b.n(0.5) + (b.r() < 0.3 ? 1.5 : 0), b.between(34, 90), b.between(16, 34), b.pick([WALL.shade, WALL.blush, WALL.warm, WALL.base, far > 0.5 ? WALL.shade : WALL.warm]), 0.13); }
    for (let i = 0; i < area / 2600; i++) b.blob(b.n(x), -b.r() * top, b.between(0.4, 1.5), b.between(0.4, 1.1), b.r() < 0.6 ? fade(WALL.lit, 0.45) : fade(WALL.deep, 0.35), 0.2);
  }
  // Late sun through an arched window somewhere to the left. It is the only light, and the tree stands in it.
  sun(g, b) {
    const at = (u, v) => [-150 + u * 262 + v * 58, -520 + v * 452 + u * 40];
    const arch = grow => { const P = []; for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14; P.push(at(0.5 - (0.5 + grow) * Math.cos(t), 0.27 - (0.27 + grow * 0.6) * Math.sin(t))); } P.push(at(1 + grow, 1 + grow), at(-grow, 1 + grow)); return P; };
    g.save(); g.beginPath(); g.rect(-9999, -9999, 19998, 9999 + FLOOR.y - 15); g.clip();
    for (const [w, a] of [[0.09, 0.12], [0.05, 0.16], [0.02, 0.24]]) { g.globalAlpha = a; b.shape(arch(w), 1.6, WALL.lit); } g.globalAlpha = 1;
    b.shape(arch(0), 0.7); g.fillStyle = WALL.lit; g.fill(); g.clip();
    for (let i = 0; i < 190; i++) { const [x, y] = at(b.r(), b.r()); b.swipe(x, y, b.n(0.6), b.between(30, 70), b.between(12, 28), b.pick(['#f9e8c1', WALL.lit, WALL.warm, '#efcf9c', '#fbeecb']), 0.24); }
    for (let i = 0; i < 90; i++) { const [x, y] = at(b.r(), b.r()); b.blob(x, y, b.between(0.5, 1.6), b.between(0.4, 1.1), b.pick(['rgba(255,250,232,.7)', fade(WALL.shade, 0.4)]), 0.2); }
    g.globalAlpha = 0.8; const bar = (a, z, w) => { const P = at(...a), Q = at(...z), l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), nx = -(Q[1] - P[1]) / l * w / 2, ny = (Q[0] - P[0]) / l * w / 2; b.shape([[P[0] + nx, P[1] + ny], [Q[0] + nx, Q[1] + ny], [Q[0] - nx, Q[1] - ny], [P[0] - nx, P[1] - ny]], 0.5, '#d9b184'); }; // glazing bars
    bar([0.5, -0.1], [0.5, 1.1], 11); for (const v of [0.27, 0.53, 0.79]) bar([-0.05, v], [1.05, v], 9);
    g.restore();
    // the same light, spilled over the boards
    g.save(); g.beginPath(); g.rect(-9999, FLOOR.y, 19998, 9999); g.clip();
    for (const [u, w] of [[-74, 96], [40, 104]]) { const P = [[u, FLOOR.y], [u + w, FLOOR.y], [u + w * 1.32 + 74, 60], [u + 58, 60]]; g.globalAlpha = 0.5; b.shape(P, 1, FLOOR.lit); g.save(); g.clip(); for (let i = 0; i < 26; i++) b.swipe(b.between(u, u + w + 110), b.between(FLOOR.y, 50), b.n(0.05), 46, 5, b.pick(['#f0bd82', '#e8ab70']), 0.4); g.restore(); }
    g.restore();
  }
  floor(g, b, x, bottom) {
    const y0 = FLOOR.y; g.fillStyle = FLOOR.base; g.fillRect(-x, y0, x * 2, bottom - y0);
    for (let i = 0; i < x * (bottom - y0) / 190; i++) { const py = lerp(y0, bottom, Math.pow(b.r(), 0.8)); b.swipe(b.n(x), py, b.n(0.03), b.between(30, 90), lerp(2, 6, (py - y0) / (bottom - y0)), b.pick([FLOOR.dark, FLOOR.lit, '#b87a56', '#93583f', FLOOR.base]), 0.32); }
    for (let i = 0, y = y0 + 7; y < bottom; i++, y += 8 + i * 3.4) { b.line([[-x, y], [-x / 2, y + b.n(0.7)], [0, y], [x / 2, y + b.n(0.7)], [x, y]], 0.9, fade(FLOOR.line, 0.55)); for (let q = -x + b.r() * 120; q < x; q += b.between(90, 190)) b.line([[q, y], [q + (q > 0 ? 2 : -2), y + 8 + i * 3.4]], 0.9, fade(FLOOR.line, 0.5)); }
    g.fillStyle = '#e7cfa6'; g.fillRect(-x, y0 - 15, x * 2, 15); for (let i = 0; i < x / 7; i++) b.swipe(b.n(x), y0 - 8 + b.n(4), b.n(0.02), 60, 4, b.pick(['#f3e2bf', '#cfae82', '#dcc096']), 0.4);
    g.fillStyle = fade(FLOOR.line, 0.5); g.fillRect(-x, y0 - 1.4, x * 2, 1.8); g.fillStyle = fade(WALL.deep, 0.5); g.fillRect(-x, y0 - 15.8, x * 2, 1.2);
  }

  rug(g, b) {
    const ring = (rx, ry, col) => b.blob(0, 4, rx, ry, col, 0.006);
    b.blob(5, 7, 157, 20, fade(FLOOR.line, 0.5), 0.01); ring(154, 19, '#4f6b69'); ring(145, 17.4, INK.parchment); ring(139, 16.6, INK.teal); ring(116, 13.6, '#a9503c'); ring(108, 12.6, INK.parchment); ring(103, 12, '#587472');
    g.save(); g.beginPath(); g.ellipse(0, 4, 153, 18.8, 0, 0, 7); g.clip();
    for (let i = 0; i < 230; i++) { const t = b.r() * 6.283, q = Math.sqrt(b.r()); b.swipe(Math.cos(t) * q * 152, 4 + Math.sin(t) * q * 18.6, Math.atan2(Math.cos(t) * 18.6, -Math.sin(t) * 152), 13, 1.1, i % 2 ? '#dfe3d2' : '#33494a', 0.26); }
    for (let i = 0; i < 40; i++) { const t = i / 40 * 6.283; b.needle(Math.cos(t) * 128, 4 + Math.sin(t) * 15, t, 5, 2, 0, INK.antique); }
    g.restore();
    b.blob(6, 6, 78, 9.5, fade('#1d2a2c', 0.34), 0.03); b.blob(4, 4, 48, 6, fade('#1d2a2c', 0.4), 0.03);
  }

  parcel(g, b, x, y, w, h, col, tie, pattern) {
    const lit = mix(col, '#ffe9bd', 0.3), dim = mix(col, '#3a2030', 0.38), side = w * 0.2;
    b.blob(x + 5, y + 1, w * 0.62, 3.6, fade(FLOOR.line, 0.55), 0.03);
    b.shape([[x - w / 2, y - h], [x + w / 2 - side, y - h], [x + w / 2 - side, y], [x - w / 2, y]], 0.5, col); b.shape([[x + w / 2 - side, y - h], [x + w / 2, y - h - 1.5], [x + w / 2, y - 2], [x + w / 2 - side, y]], 0.4, dim);
    g.save(); g.beginPath(); g.rect(x - w / 2, y - h, w - side, h); g.clip();
    for (let i = 0; i < 9; i++) b.swipe(x + b.n(w / 2), y - b.r() * h, b.n(0.3), w * 0.5, 4.500, i % 2 ? lit : dim, 0.17);
    for (let i = 0; i < w * h / 70; i++) { const px = x + b.n(w / 2), py = y - b.r() * h; if (pattern === 'dot') b.blob(px, py, 1.3, 1.3, fade(tie, 0.75)); else if (pattern === 'sprig') { b.needle(px, py, -2, 4, 1.3, 0, fade(tie, 0.7)); b.needle(px, py, -1.1, 4, 1.3, 0, fade(tie, 0.7)); } }
    if (pattern === 'stripe') for (let q = x - w / 2 + 4; q < x + w / 2; q += 7) b.swipe(q, y - h / 2, 1.57, h, 2, tie, 0.55);
    g.restore();
    b.shape([[x - w / 2 - 1.5, y - h - 1], [x + w / 2 - side, y - h - 1], [x + w / 2 - side, y - h + 5], [x - w / 2 - 1.5, y - h + 5]], 0.3, lit); b.shape([[x + w / 2 - side, y - h - 1], [x + w / 2 + 1, y - h - 2.4], [x + w / 2 + 1, y - h + 3.6], [x + w / 2 - side, y - h + 5]], 0.3, dim);
    const c = x - side / 2; b.shape([[c - 2, y - h - 1], [c + 2, y - h - 1], [c + 2, y], [c - 2, y]], 0.2, tie);
    for (const s of [-1, 1]) { b.line([[c, y - h - 1], [c + s * 5, y - h - 10], [c + s * 12, y - h - 8], [c + s * 9, y - h - 2], [c, y - h - 1]], 2, tie); b.line([[c, y - h - 1], [c + s * 5, y - h + 3], [c + s * 8, y - h + 9]], 1.6, tie); } b.blob(c, y - h - 1.6, 2.2, 1.9, mix(tie, '#ffffff', 0.25));
  }
  presents(g, b) { // off to either side: the stand and the space under the branches stay clear
    const P = (...a) => this.parcel(g, b, ...a);
    P(-124, -14, 38, 44, '#5a7873', INK.antique, 'stripe'); P(-160, -12, 40, 30, '#a9503c', INK.parchment, 'sprig'); P(-96, -6, 32, 22, '#c99a55', INK.wine, 'dot');
    P(118, -14, 42, 34, INK.wine, INK.antique, 'sprig'); P(154, -13, 32, 47, '#c9824c', '#3f5f59', 'dot'); P(92, -5, 26, 19, '#86a09a', '#a9503c', 'stripe');
  }

  picture(g, b, x, y) {
    b.shape([[x - 24, y - 31], [x + 32, y - 28], [x + 33, y + 38], [x - 20, y + 38]], 1, fade(WALL.deep, 0.42));
    b.shape([[x - 27, y - 34], [x + 27, y - 34], [x + 27, y + 34], [x - 27, y + 34]], 0.5, '#6b4433'); b.shape([[x - 22, y - 29], [x + 22, y - 29], [x + 22, y + 29], [x - 22, y + 29]], 0.4, '#8aa09a');
    g.save(); g.beginPath(); g.rect(x - 22, y - 29, 44, 58); g.clip();
    for (let i = 0; i < 16; i++) b.swipe(x + b.n(22), y - 12 + b.n(18), b.n(0.2), 26, 6, b.pick(['#a5b7ab', '#7a928e', '#c6c9b0']), 0.4);
    b.blob(x + 8, y - 13, 5, 5, '#f0d9a4'); b.shape([[x - 24, y + 10], [x - 6, y + 4], [x + 12, y + 9], [x + 24, y + 5], [x + 24, y + 31], [x - 24, y + 31]], 0.6, '#efe6cf');
    for (const [tx, h] of [[-12, 20], [-3, 13], [13, 16]]) for (let q = 0; q < 14; q++) b.needle(x + tx, y + 12 - h * q / 14, 1.57 + (q % 2 ? 1 : -1) * 0.9, 3 + (14 - q) * 0.35, 1.5, 1, q % 3 ? '#38544c' : '#233832');
    g.restore(); for (const [x0, y0, a, l] of [[x, y - 31.5, 0, 52], [x - 24.5, y, 1.57, 62]]) b.swipe(x0, y0, a, l, 1.6, '#a87650', 0.8);
    b.line([[x - 14, y - 34], [x, y - 45], [x + 14, y - 34]], 0.9, '#6b4433');
  }
  shelf(g, b, x, y) {
    b.shape([[x - 32, y + 5], [x + 88, y + 5], [x + 84, y + 14], [x - 24, y + 14]], 0.8, fade(WALL.deep, 0.45));
    // three books, a candle, a sprig in a jar
    for (const [bx, w, h, c, a] of [[-29, 6, 27, '#a9503c', 0], [-22, 7, 31, '#5a7873', 0], [-14, 5.5, 25, '#c99a55', 0.09]]) { g.save(); g.translate(x + bx, y); g.rotate(a); b.shape([[0, -h], [w, -h], [w, 0], [0, 0]], 0.25, c); b.swipe(w * 0.3, -h / 2, 1.57, h * 0.9, 1.4, '#f3dcae', 0.35); g.fillStyle = INK.antique; g.fillRect(0.8, -h + 5, w - 1.6, 1); g.fillRect(0.8, -7, w - 1.6, 1); g.restore(); }
    b.shape([[x + 6, y - 15], [x + 11.500, y - 15], [x + 11.500, y], [x + 6, y]], 0.25, INK.parchment); b.needle(x + 8.7, y - 15, -1.57, 8, 3.4, 0, '#e9a94e'); b.blob(x + 8.7, y - 1, 6, 1.8, INK.gold);
    b.shape([[x + 20, y - 15], [x + 33, y - 15], [x + 31, y], [x + 22, y]], 0.4, '#7f9d98'); for (let i = 0; i < 26; i++) { const a = -1.57 + b.n(0.95); b.needle(x + 26.5, y - 14, a, b.between(14, 30), 2.6, 3, b.pick(['#38544c', '#5d7a5a', '#2b4038'])); } for (const [dx, dy] of [[-6, -27], [5, -31], [11, -22]]) b.blob(x + 26.5 + dx, y + dy, 2, 2, '#b8513a');
    b.shape([[x - 36, y], [x + 82, y], [x + 82, y + 6], [x - 36, y + 6]], 0.4, '#6d8b86'); b.swipe(x + 22, y + 1.4, 0, 108, 1.6, '#a9c0b4', 0.8); b.shape([[x - 22, y + 6], [x - 16, y + 6], [x - 16, y + 9], [x - 20, y + 16]], 0.2, '#4c6663');
  }
  window(g, b, x, dy) { // seen on wide screens, and when the view pulls back
    g.save(); g.translate(0, dy);
    const w = 62, base = -150, top = -420, arch = m => { const P = [[x - w - m, base + m]]; for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12; P.push([x - Math.cos(t) * (w + m), top + 40 - Math.sin(t) * (54 + m)]); } P.push([x + w + m, base + m]); return P; };
    b.shape(arch(16), 0.8, '#e3caa0'); b.shape(arch(9), 0.6, '#b98f69'); b.shape(arch(0), 0.4, '#b9c8bd');
    g.save(); b.shape(arch(0), 0.4); g.clip(); for (let i = 0; i < 60; i++) b.swipe(x + b.n(w), b.between(top - 20, base), b.n(0.3), 50, 16, b.pick(['#f6e6bd', '#dfe0c6', '#a7bcb4', '#fbf0cf']), 0.32);
    b.shape([[x - w, -205], [x - 10, -222], [x + w, -200], [x + w, base], [x - w, base]], 1, '#eee9d6'); for (let q = 0; q < 6; q++) for (let k = 0; k < 16; k++) b.needle(x - 52 + q * 21, -196 - k * (2.6 + q % 3), 1.57 + (k % 2 ? 0.9 : -0.9), 11 - k * 0.55, 2.4, 1, k % 3 ? '#5c7a73' : '#435f5a'); g.restore();
    b.line([[x, top - 14], [x, base]], 5, '#ead4ac'); for (const y of [-352, -285, -218]) b.line([[x - w, y], [x + w, y]], 4, '#ead4ac');
    b.shape([[x - w - 24, base + 8], [x + w + 24, base + 8], [x + w + 20, base + 20], [x - w - 20, base + 20]], 0.5, '#ead4ac'); b.shape([[x - w - 20, base + 20], [x + w + 20, base + 20], [x + w + 16, base + 26], [x - w - 16, base + 26]], 0.5, fade(WALL.deep, 0.6));
    for (const s of [-1, 1]) { b.shape([[x + s * 44, -482], [x + s * 104, -484], [x + s * 100, -98], [x + s * 78, -98], [x + s * 82, -250]], 1, '#8b4236'); g.save(); g.clip(); for (let i = 0; i < 26; i++) b.swipe(x + s * b.between(56, 102), b.between(-480, -70), 1.57 + s * 0.05, 130, 5, b.pick(['#b4614a', '#6c2f2c', '#a2503f']), 0.4); g.restore(); } b.line([[x - 116, -484], [x, -486], [x + 116, -484]], 5, INK.gold); g.restore();
  }
  hearth(g, b, x) {
    const y = FLOOR.y; b.shape([[x - 98, -238], [x + 98, -238], [x + 98, y], [x - 98, y]], 0.8, '#e2c79c'); for (let i = 0; i < 70; i++) b.swipe(x + b.n(96), b.between(-232, y), b.n(0.3), 34, 10, b.pick(['#f1ddb4', '#cda87c', '#d8b88a']), 0.35);
    const mouth = m => { const P = [[x - 56 - m, y]]; for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12; P.push([x - Math.cos(t) * (56 + m), -118 - Math.sin(t) * (52 + m)]); } P.push([x + 56 + m, y]); return P; };
    b.shape(mouth(15), 0.7, '#b98a68'); for (let i = 0; i <= 11; i++) { const t = Math.PI * i / 11; b.line([[x - Math.cos(t) * 57, -118 - Math.sin(t) * 53], [x - Math.cos(t) * 70, -118 - Math.sin(t) * 66]], 1.4, '#e9d3a8'); }
    b.shape(mouth(0), 0.5, '#33211f'); const glow = g.createRadialGradient(x, y - 12, 4, x, y - 12, 78); glow.addColorStop(0, 'rgba(238,150,72,.85)'); glow.addColorStop(1, 'rgba(238,150,72,0)'); g.save(); b.shape(mouth(0), 0.5); g.clip(); g.fillStyle = glow; g.fillRect(x - 80, y - 90, 160, 90);
    for (let i = 0; i < 26; i++) b.needle(x + b.n(26), y - 12, -1.57 + b.n(0.5), b.between(16, 42), 9, 0, b.pick(['#d9713a', '#eda04c', '#f6cf7c', '#b8472f'])); for (const [dx, a] of [[-8, 0.12], [10, -0.14]]) b.swipe(x + dx, y - 6, a, 62, 9, '#5b3a2b', 1); g.restore();
    b.shape([[x - 112, -250], [x + 112, -250], [x + 108, -234], [x - 108, -234]], 0.5, '#6d8b86'); b.swipe(x, -247, 0, 210, 2.4, '#a9c0b4', 0.8);
    for (let i = 0; i < 150; i++) { const u = b.n(1); b.needle(x + u * 104, -250 + (1 - u * u) * 10, 1.57 + b.n(1.4), b.between(8, 17), 2.6, 2, b.pick([GREEN.pine, GREEN.mid, GREEN.moss, GREEN.deep])); } for (let i = -4; i <= 4; i++) b.blob(x + i * 23, -243 + (1 - i * i / 16) * 8, 3.4, 3.4, i % 2 ? '#b54e37' : INK.antique);
    for (const [sx, c] of [[-66, '#a9503c'], [66, '#5a7873']]) { b.shape([[x + sx - 9, -232], [x + sx + 9, -232], [x + sx + 9, -198], [x + sx + 20, -186], [x + sx + 14, -178], [x + sx - 7, -188]], 0.6, c); b.shape([[x + sx - 11, -234], [x + sx + 11, -234], [x + sx + 11, -223], [x + sx - 11, -223]], 0.6, INK.parchment); }
  }
}

// The lid of the ornament box: one sheet of paper that carries everything the player reads and presses.
function paintLid(W, H, res, v) {
  return new Sprite(W, H, 0, 0, res, 31, (g, b) => {
    const { trayX: x, trayW: w, trayH: h, wide } = v, t = 14, r = wide ? 12 : 0, foot = wide ? t + h : H; // t: room above the lid for its shadow and the sprigs
    const sheet = () => { g.beginPath(); g.moveTo(x + r, t); g.arcTo(x + w, t, x + w, foot, r); g.arcTo(x + w, foot, x, foot, r); g.arcTo(x, foot, x, t, r); g.arcTo(x, t, x + w, t, r); g.closePath(); };
    const s = g.createLinearGradient(0, 0, 0, t); s.addColorStop(0, fade(INK.ink, 0)); s.addColorStop(1, fade(INK.ink, 0.34)); g.fillStyle = s; g.fillRect(x, 0, w, t);
    if (wide) { g.save(); g.shadowColor = fade(INK.ink, 0.45); g.shadowBlur = 18 * res; g.shadowOffsetY = 5 * res; g.fillStyle = INK.parchment; sheet(); g.fill(); g.restore(); }
    g.fillStyle = INK.parchment; sheet(); g.fill(); g.save(); sheet(); g.clip();
    for (let i = 0; i < w * h / 420; i++) b.swipe(x + b.r() * w, t + b.r() * h, b.n(0.12), b.between(30, 80), b.between(5, 14), b.pick([INK.paper, INK.paper, INK.paperDeep]), 0.13);
    if (!wide) { // the side of the box, in wrapping paper, runs on under the system controls
      const y = t + h; g.beginPath(); g.rect(x, y, w, H - y); g.clip(); g.fillStyle = INK.pine; g.fillRect(x, y, w, H - y); for (let i = 0; i < 50; i++) b.swipe(x + b.r() * w, y + b.r() * (H - y), b.n(0.1), 70, 16, i % 2 ? INK.pineDeep : '#31493d', 0.3);
      for (let row = 0, py = y + 22; py < H + 16; py += 25, row++) for (let px = v.ox % 50 - 50 + (row % 2) * 25; px < W + 30; px += 50) { for (const k of [-1, 1]) for (let q = 0; q < 4; q++) b.needle(px, py + 6 - q * 3.6, -Math.PI / 2 + k * 0.9, 6.5 - q, 1.7, 0, fade(GREEN.sage, 0.5)); b.line([[px, py + 9], [px, py - 7]], 0.9, fade(GREEN.sage, 0.5)); b.blob(px + 25, py, 1.5, 1.5, fade(INK.antique, 0.5)); }
      g.fillStyle = INK.vermilion; g.fillRect(x, y, w, 4); g.fillStyle = INK.gold; g.fillRect(x, y + 4, w, 1.2);
    }
    g.restore();
    // printed keyline with nipped corners
    const m = 7, n = 7, L = x + m, R = x + w - m, T = t + m, B = t + h - m; g.strokeStyle = INK.gold; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L + n, T); g.lineTo(R - n, T); g.arc(R, T, n, Math.PI, Math.PI / 2, true); g.lineTo(R, B - n); g.arc(R, B, n, -Math.PI / 2, Math.PI, true); g.lineTo(L + n, B); g.arc(L, B, n, 0, -Math.PI / 2, true); g.lineTo(L, T + n); g.arc(L, T, n, Math.PI / 2, 0, true); g.stroke();
    if (!wide) { g.fillStyle = INK.gold; g.fillRect(x, t, w, 1.6); }
  });
}
