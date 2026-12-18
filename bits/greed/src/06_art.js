// =====================================================================
// Procedural painterly textures (Canvas2D). Rough organic edges, grain,
// dry-brush streaks; a palette of navy, olive, teal and aged yellow.
// =====================================================================
const PAL = {
  ink: '#070c16', navy: '#0d1624', midnight: '#13223a', teal: '#2c4a4f', olive: '#5d6a4c', moss: '#7d8660',
  bone: '#d8cf9e', parchment: '#efe2a8', gold: '#e9c35a', amber: '#f3d27a', bio: '#9fd3e0', bioDeep: '#4f8fae'
};
function mkCanvas(w, h) {
  // OffscreenCanvas where available; otherwise a hidden SDK canvas (Art.surface is set by the game from ctx)
  const c = typeof OffscreenCanvas !== 'undefined' && !Art.domCanvas ? new OffscreenCanvas(w, h) : Art.surface();
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const Art = { domCanvas: typeof OffscreenCanvas === 'undefined', surface: null };
Art.rng = makeRng(0xA17);
// soft noisy speckle grain, clipped to existing alpha
Art.grain = function (g, w, h, n, alpha, light) {
  const r = Art.rng;
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < n; i++) {
    const v = light ? 200 + r() * 55 : r() * 60;
    g.fillStyle = `rgba(${v},${v * 0.98},${v * 0.85},${alpha * r()})`;
    const s = r() < 0.9 ? 1 + r() * 1.6 : 2 + r() * 4;
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.restore();
};
// dry-brush strokes in a direction, clipped to alpha
Art.strokes = function (g, w, h, n, color, alpha, ang, len, width) {
  const r = Art.rng;
  g.save(); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, a = ang + (r() - 0.5) * 0.5, l = len * (0.4 + r());
    g.globalAlpha = alpha * (0.3 + r() * 0.7); g.lineWidth = width * (0.3 + r());
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * l * 0.2, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * l * 0.2, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();
};
// closed shape from polar noise: rough organic edge
Art.blobPath = function (g, cx, cy, rx, ry, rough, seed, steps) {
  const r = makeRng(seed), N = steps || 64, ph = [r() * TAU, r() * TAU, r() * TAU];
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const k = 1 + rough * (0.5 * Math.sin(a * 3 + ph[0]) + 0.3 * Math.sin(a * 7 + ph[1]) + 0.2 * Math.sin(a * 13 + ph[2])) + rough * 0.25 * (r() - 0.5);
    const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
};
Art.glow = function (size, rgb, core, falloff) {
  const [c, g] = mkCanvas(size, size), h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, `rgba(${rgb},${core})`);
  gr.addColorStop(falloff || 0.25, `rgba(${rgb},${core * 0.35})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
};
Art.rock = function (seed) {
  const S = 256, [c, g] = mkCanvas(S, S);
  Art.blobPath(g, S / 2, S / 2, S * 0.44, S * 0.44, 0.13, seed, 72);
  const gr = g.createLinearGradient(0, 0, 0, S);
  gr.addColorStop(0, '#2a3a44'); gr.addColorStop(0.35, '#16222f'); gr.addColorStop(1, '#080d17');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, S, S, 40, '#3c5058', 0.35, -0.4, 50, 5);
  Art.strokes(g, S, S, 30, '#05080f', 0.5, 0.6, 60, 6);
  // a pale rim of surface light along the top edge
  g.save(); g.globalCompositeOperation = 'source-atop';
  const rim = g.createLinearGradient(0, S * 0.05, 0, S * 0.3);
  rim.addColorStop(0, 'rgba(190,190,140,0.45)'); rim.addColorStop(1, 'rgba(190,190,140,0)');
  g.fillStyle = rim; g.fillRect(0, 0, S, S * 0.35); g.restore();
  Art.grain(g, S, S, 1400, 0.35);
  return c;
};
// tall strip of distant formations (silhouettes), for the parallax layers
Art.farStrip = function (seed, w, h, color, kind) {
  const [c, g] = mkCanvas(w, h), r = makeRng(seed);
  g.fillStyle = color;
  // rock columns from both sides, with ruin fragments
  for (const side of [0, 1]) {
    let y = 0;
    g.beginPath(); g.moveTo(side ? w : 0, 0);
    while (y < h) {
      const reach = (kind === 'ruins' ? 0.1 : 0.16) * w + r() * w * (kind === 'ruins' ? 0.1 : 0.14);
      const x = side ? w - reach : reach, ny = y + 40 + r() * 110;
      // rounded, eroded silhouettes rather than zig-zags
      g.quadraticCurveTo(x + (side ? -1 : 1) * r() * 40, y + (ny - y) * 0.5, x + (r() - 0.5) * 24, ny);
      y = ny;
    }
    g.lineTo(side ? w : 0, h); g.closePath(); g.fill();
  }
  if (kind === 'ruins') {
    // faint underwater structures: arches, columns, broken stairs
    for (let i = 0; i < 6; i++) {
      const x = w * (0.2 + r() * 0.6), y = r() * h, cw = 16 + r() * 26, ch = 120 + r() * 260;
      g.globalAlpha = 0.5 + r() * 0.4;
      g.fillRect(x - cw / 2, y, cw, ch);
      if (r() < 0.5) { g.beginPath(); g.arc(x + cw * 2.2, y + 6, cw * 2.2, Math.PI, 0); g.lineWidth = cw * 0.7; g.strokeStyle = color; g.stroke(); g.fillRect(x + cw * 3.8, y, cw, ch * 0.7); }
    }
    g.globalAlpha = 1;
  }
  Art.strokes(g, w, h, 90, 'rgba(0,0,0,0.5)', 0.4, 1.4, 120, 10);
  Art.grain(g, w, h, 2500, 0.25);
  return c;
};
// side walls framing the play column (inner edge rough), like the dark frame of the reference
Art.wall = function (seed) {
  const w = 256, h = 1024, [c, g] = mkCanvas(w, h), r = makeRng(seed);
  g.beginPath(); g.moveTo(0, 0);
  for (let y = 0; y <= h; y += 16) g.lineTo(w * (0.55 + 0.18 * Math.sin(y * 0.011 + seed) + 0.08 * Math.sin(y * 0.047) + (r() - 0.5) * 0.06), y);
  g.lineTo(0, h); g.closePath();
  const gr = g.createLinearGradient(w, 0, 0, 0);
  gr.addColorStop(0, '#1a2836'); gr.addColorStop(0.4, '#0e1724'); gr.addColorStop(1, '#060a12');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, w, h, 80, '#2e4048', 0.3, 1.5, 120, 6);
  Art.strokes(g, w, h, 60, '#04070d', 0.5, 1.3, 140, 9);
  Art.grain(g, w, h, 3000, 0.3);
  return c;
};

// --- treasure --------------------------------------------------------------
Art.pearl = function () {
  const S = 64, [c, g] = mkCanvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h - 5, h - 6, 1, h, h, 15);
  gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.5, '#f1dc96'); gr.addColorStop(1, '#a88d45');
  g.fillStyle = gr; g.beginPath(); g.arc(h, h, 14, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(h - 5, h - 6, 3, 0, TAU); g.fill();
  return c;
};
Art.relic = function (v) {
  const S = 128, [c, g] = mkCanvas(S, S), h = S / 2;
  g.translate(h, h);
  const gold = g.createLinearGradient(-40, -40, 40, 40);
  gold.addColorStop(0, '#fbe7a1'); gold.addColorStop(0.45, '#d9a842'); gold.addColorStop(1, '#6e4f19');
  g.fillStyle = gold; g.strokeStyle = '#4a3410'; g.lineWidth = 3;
  if (v === 0) {
    // broken gear of an old machine
    g.beginPath();
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU * 0.8 + 0.4, R = i % 2 ? 34 : 42; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
    g.lineTo(0, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3b2a0c'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill();
  } else if (v === 1) {
    // a ring artefact with an inset stone
    g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.arc(0, 0, 22, 0, TAU, true); g.fill('evenodd'); g.stroke();
    g.fillStyle = '#e7e0b8'; g.beginPath(); g.moveTo(0, -46); g.lineTo(10, -34); g.lineTo(0, -24); g.lineTo(-10, -34); g.closePath(); g.fill();
  } else {
    // a little idol: head, eye, cracked body
    g.beginPath(); g.ellipse(0, -18, 18, 20, 0, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-22, 2); g.lineTo(22, 2); g.lineTo(14, 44); g.lineTo(-14, 44); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3b2a0c'; g.beginPath(); g.arc(0, -20, 6, 0, TAU); g.fill();
    g.strokeStyle = '#3b2a0c'; g.beginPath(); g.moveTo(-6, 10); g.lineTo(4, 22); g.lineTo(-2, 34); g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  Art.grain(g, S, S, 500, 0.3);
  return c;
};
Art.abyssal = function (v) {
  const S = 160, [c, g] = mkCanvas(S, S), h = S / 2;
  g.translate(h, h);
  if (v === 0) {
    // a spiral shell that holds its own light
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const t = i / 90, a = t * TAU * 2.6, R = 6 + t * 46;
      g.strokeStyle = `rgba(${160 + 90 * t},${220 + 30 * t},255,${0.9 - t * 0.4})`; g.lineWidth = 3 + t * 7;
      g.beginPath(); g.arc(0, 0, R, a, a + 0.25); g.stroke();
    }
  } else if (v === 1) {
    // a lantern-like seed pod with an inner eye
    g.fillStyle = 'rgba(150,215,235,0.9)';
    g.beginPath(); g.moveTo(0, -56); g.bezierCurveTo(38, -40, 38, 40, 0, 56); g.bezierCurveTo(-38, 40, -38, -40, 0, -56); g.fill();
    g.fillStyle = 'rgba(16,40,58,0.85)'; g.beginPath(); g.ellipse(0, 0, 16, 24, 0, 0, TAU); g.fill();
    g.fillStyle = '#eaffff'; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
  } else {
    // a crown of bioluminescent spines
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.28, L = 40 + (i % 2) * 16;
      g.strokeStyle = 'rgba(170,230,250,0.95)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14 + 20); g.lineTo(Math.cos(a) * L, Math.sin(a) * L + 20); g.stroke();
      g.fillStyle = '#f4ffff'; g.beginPath(); g.arc(Math.cos(a) * L, Math.sin(a) * L + 20, 4, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(120,190,215,0.9)'; g.beginPath(); g.ellipse(0, 26, 26, 12, 0, 0, TAU); g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
};
// jellyfish: the bell and the tentacles are separate so the tentacles can move.
// Drawn to the hitbox in JELLY (01_sim.js): bell 0.5 wide, tentacles hang to -0.42.
Art.jellyBell = function () {
  const W = 128, H = 96, [c, g] = mkCanvas(W, H), h = W / 2;
  const gr = g.createRadialGradient(h, 40, 4, h, 48, 46);
  gr.addColorStop(0, 'rgba(228,248,250,0.98)'); gr.addColorStop(0.55, 'rgba(140,200,214,0.7)'); gr.addColorStop(1, 'rgba(80,140,170,0.1)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(h - 40, 70); g.bezierCurveTo(h - 42, 14, h + 42, 14, h + 40, 70);
  for (let i = 0; i <= 8; i++) { const x = h + 40 - i * 10; g.quadraticCurveTo(x - 5, 78, x - 10, 70); }
  g.fill();
  // a bright rim so the bell reads against any water
  g.strokeStyle = 'rgba(236,250,252,0.95)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(h - 40, 70); g.bezierCurveTo(h - 42, 14, h + 42, 14, h + 40, 70); g.stroke();
  // inner organs, faint
  g.strokeStyle = 'rgba(250,250,230,0.5)'; g.lineWidth = 2;
  for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(h + i * 12, 50, 7, Math.PI, 0); g.stroke(); }
  return c;
};
Art.jellyTent = function () {
  const W = 64, H = 128, [c, g] = mkCanvas(W, H), r = makeRng(31);
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = 10 + i * 7.3, a = 0.6 + r() * 0.35;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, `rgba(190,232,240,${a})`); gr.addColorStop(1, 'rgba(150,210,230,0.05)');
    g.strokeStyle = gr; g.lineWidth = i % 3 === 1 ? 3.6 : 2.2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x - 5, H * 0.3, x + 5, H * 0.6, x + (r() - 0.5) * 8, H * (0.8 + r() * 0.2)); g.stroke();
  }
  return c;
};
// a luminous air bubble (distinct from the diver's thin exhaust rings)
Art.airBubble = function () {
  const S = 64, [c, g] = mkCanvas(S, S), h = S / 2;
  const gr = g.createRadialGradient(h - 6, h - 6, 2, h, h, h - 4);
  gr.addColorStop(0, 'rgba(255,252,232,0.95)'); gr.addColorStop(0.45, 'rgba(240,236,200,0.32)'); gr.addColorStop(0.85, 'rgba(245,238,196,0.55)'); gr.addColorStop(1, 'rgba(245,238,196,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(h, h, h - 4, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,250,225,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(h, h, h - 7, 0, TAU); g.stroke();
  return c;
};

// --- the diver: a tiny silhouette with a warm lamp, four kick frames -------
Art.diver = function () {
  const F = 4, S = 128, [c, g] = mkCanvas(S * F, S);
  for (let f = 0; f < F; f++) {
    g.save(); g.translate(f * S + S / 2, S / 2);
    const k = Math.sin(f / F * TAU);
    g.fillStyle = '#0b111b'; g.strokeStyle = '#0b111b'; g.lineCap = 'round'; g.lineJoin = 'round';
    // body (head up, feet down)
    g.beginPath(); g.ellipse(0, 6, 11, 19, 0, 0, TAU); g.fill();
    // helmet
    g.beginPath(); g.arc(0, -22, 15, 0, TAU); g.fill();
    // legs kicking with fins
    g.lineWidth = 7;
    for (const s of [-1, 1]) {
      const a = s * (0.12 + 0.28 * k * s);
      g.beginPath(); g.moveTo(s * 5, 20); g.lineTo(s * 5 + Math.sin(a) * 22, 20 + Math.cos(a) * 22); g.stroke();
      g.beginPath(); g.moveTo(s * 5 + Math.sin(a) * 22, 20 + Math.cos(a) * 22); g.lineTo(s * 5 + Math.sin(a * 1.6) * 34, 20 + Math.cos(a) * 34); g.lineWidth = 9; g.stroke(); g.lineWidth = 7;
    }
    // arms
    g.lineWidth = 5;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 9, -4); g.quadraticCurveTo(s * 20, 4 + k * 6 * s, s * 16, 18); g.stroke(); }
    // a sliver of warm rim light and the faceplate
    g.strokeStyle = 'rgba(255,232,160,0.85)'; g.lineWidth = 3.2;
    g.beginPath(); g.arc(0, -22, 14, -2.2, -0.6); g.stroke();
    g.beginPath(); g.ellipse(0, 6, 10, 18, 0, -1.9, -0.9); g.stroke();
    g.fillStyle = 'rgba(255,226,140,0.95)'; g.beginPath(); g.ellipse(4, -23, 7, 6, 0.2, 0, TAU); g.fill();
    g.restore();
  }
  return c;
};

// --- the creature ------------------------------------------------------------
// Head: a vast fossil-like dome with a socket for the ring eye. Drawn mouth-up.
Art.head = function () {
  const W = 1024, H = 1024, [c, g] = mkCanvas(W, H), r = makeRng(31);
  g.beginPath();
  const pts = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, a = Math.PI + t * Math.PI; // upper half dome then down the sides
    const rx = 470, ry = 520;
    const k = 1 + 0.05 * Math.sin(a * 9) + 0.035 * Math.sin(a * 23 + 1) + (r() - 0.5) * 0.03;
    pts.push([W / 2 + Math.cos(a) * rx * k, 560 + Math.sin(a) * ry * k * 0.82]);
  }
  g.moveTo(40, H);
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(W - 40, H); g.closePath();
  const gr = g.createLinearGradient(0, 80, 0, H);
  gr.addColorStop(0, '#b3ab86'); gr.addColorStop(0.25, '#7d7f66'); gr.addColorStop(0.6, '#34433f'); gr.addColorStop(1, '#0a1019');
  g.fillStyle = gr; g.fill();
  // bony ridges, scars, sediment
  Art.strokes(g, W, H, 160, '#d6cfa6', 0.16, -0.2, 140, 8);
  Art.strokes(g, W, H, 140, '#0e151d', 0.35, 0.9, 160, 12);
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 7; i++) { // ridge arcs following the dome
    g.strokeStyle = `rgba(190,190,150,${0.08 + r() * 0.1})`; g.lineWidth = 6 + r() * 10;
    g.beginPath(); g.ellipse(W / 2, 600, 420 - i * 52, 470 - i * 58, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  }
  // the eye socket: a dark hollow, off to one side
  const sg = g.createRadialGradient(330, 430, 10, 330, 430, 150);
  sg.addColorStop(0, 'rgba(4,8,14,0.95)'); sg.addColorStop(0.7, 'rgba(8,14,22,0.7)'); sg.addColorStop(1, 'rgba(8,14,22,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(330, 430, 150, 0, TAU); g.fill();
  // nostril pits and cracks
  g.fillStyle = 'rgba(6,10,16,0.8)';
  g.beginPath(); g.ellipse(560, 210, 30, 14, -0.3, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(640, 240, 22, 10, -0.2, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(6,10,16,0.7)'; g.lineWidth = 4;
  for (let i = 0; i < 9; i++) { let x = 200 + r() * 600, y = 200 + r() * 400; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += r() * 40; g.lineTo(x, y); } g.stroke(); }
  g.restore();
  Art.grain(g, W, H, 26000, 0.35);
  Art.grain(g, W, H, 5000, 0.12, true);
  return c;
};
// One jaw (left); mirrored for the right. Base at bottom-left, tip at top-right, teeth on the inner (right) edge.
Art.jaw = function () {
  const W = 512, H = 1024, [c, g] = mkCanvas(W, H), r = makeRng(57);
  g.beginPath();
  g.moveTo(10, H);
  g.bezierCurveTo(0, 620, 120, 260, 470, 30);   // outer edge up to the tip
  g.bezierCurveTo(430, 300, 400, 620, 420, H);  // inner edge back down
  g.closePath();
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, '#c2b892'); gr.addColorStop(0.45, '#7a7a60'); gr.addColorStop(1, '#1a2429');
  g.fillStyle = gr; g.fill();
  // teeth along the inner edge
  g.fillStyle = '#efe6c2';
  for (let i = 0; i < 13; i++) {
    const t = 0.06 + i / 14 * 0.9;
    const y = 30 + t * (H - 100), x = 470 - (470 - 410) * Math.min(1, t * 1.6) + Math.sin(t * 9) * 6;
    const L = 46 + r() * 50 - t * 20, w = 16 + r() * 10;
    g.beginPath(); g.moveTo(x - 6, y - w); g.lineTo(x + L, y + w * 0.3 + r() * 10); g.lineTo(x - 6, y + w); g.closePath(); g.fill();
  }
  Art.strokes(g, W, H, 80, '#a7ad83', 0.2, -1.1, 140, 7);
  Art.strokes(g, W, H, 80, '#0c1218', 0.35, 1.2, 140, 9);
  Art.grain(g, W, H, 9000, 0.3);
  return c;
};
// the long trailing body: a dark mass vanishing downward
Art.body = function () {
  const W = 512, H = 1024, [c, g] = mkCanvas(W, H);
  g.beginPath(); g.moveTo(20, 0);
  for (let y = 0; y <= H; y += 32) g.lineTo(30 + y * 0.04 + Math.sin(y * 0.02) * 20, y);
  for (let y = H; y >= 0; y -= 32) g.lineTo(W - 30 - y * 0.06 + Math.sin(y * 0.017 + 2) * 24, y);
  g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1c2a31'); gr.addColorStop(0.4, '#0d161e'); gr.addColorStop(1, 'rgba(6,10,16,0)');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, W, H, 60, '#2d3e44', 0.3, 1.5, 200, 10);
  Art.grain(g, W, H, 6000, 0.3);
  return c;
};
// sweeping appendage: an eel-like black stroke with a small yellow ring near its tip
Art.tendril = function () {
  const W = 1024, H = 160, [c, g] = mkCanvas(W, H);
  g.beginPath(); g.moveTo(8, H / 2);
  g.bezierCurveTo(80, H * 0.18, 300, H * 0.12, W, H * 0.22);
  g.lineTo(W, H * 0.8);
  g.bezierCurveTo(300, H * 0.9, 80, H * 0.84, 8, H / 2);
  g.closePath();
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, '#0d141c'); gr.addColorStop(1, '#05080e');
  g.fillStyle = gr; g.fill();
  Art.strokes(g, W, H, 90, '#24333b', 0.35, 0.02, 160, 4);
  // ragged spines along its back
  g.fillStyle = '#05080e';
  for (let x = 60; x < W; x += 40 + Art.rng() * 50) { g.beginPath(); g.moveTo(x, H * 0.22); g.lineTo(x + 22, H * 0.02); g.lineTo(x + 30, H * 0.24); g.fill(); }
  g.strokeStyle = PAL.amber; g.lineWidth = 3; g.beginPath(); g.arc(70, H / 2 - 4, 9, 0, TAU); g.stroke();
  g.fillStyle = '#f7e39b'; g.beginPath(); g.arc(68, H / 2 - 4, 3, 0, TAU); g.fill();
  Art.grain(g, W, H, 3000, 0.3);
  return c;
};
// streak field for currents and lunge suction
Art.streaks = function () {
  const W = 512, H = 256, [c, g] = mkCanvas(W, H), r = makeRng(5);
  for (let i = 0; i < 140; i++) {
    const y = r() * H, x = r() * W, L = 30 + r() * 140;
    const gr = g.createLinearGradient(x, 0, x + L, 0);
    gr.addColorStop(0, 'rgba(230,225,180,0)'); gr.addColorStop(0.5, `rgba(230,225,180,${0.15 + r() * 0.35})`); gr.addColorStop(1, 'rgba(230,225,180,0)');
    g.strokeStyle = gr; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + (r() - 0.5) * 4); g.stroke();
  }
  return c;
};

// --- the surface: a dock and a single crooked sign pointing down -------------
Art.sign = function (font) {
  const W = 512, H = 512, [c, g] = mkCanvas(W, H);
  g.fillStyle = '#0a0f17';
  g.fillRect(232, 70, 22, 442);  // post
  g.save(); g.translate(250, 190); g.rotate(0.12);
  g.beginPath(); g.moveTo(-160, -50); g.lineTo(180, -50); g.lineTo(180, 50); g.lineTo(-160, 50); g.lineTo(-210, 0); g.closePath();
  g.fillStyle = '#131b26'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#2a3440'; g.stroke();
  g.font = `400 82px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(255,214,110,0.9)'; g.shadowBlur = 22;
  g.fillStyle = '#f2d27c'; g.fillText('DEEPER', 14, 5);
  g.restore();
  Art.grain(g, W, H, 4000, 0.3);
  return c;
};
Art.dock = function () {
  const W = 1024, H = 256, [c, g] = mkCanvas(W, H);
  g.fillStyle = '#0b1018';
  g.fillRect(0, 150, W, 40);              // deck
  for (let x = 20; x < W; x += 92) g.fillRect(x, 186, 14, 70); // piles into the water
  g.fillRect(0, 60, W, 7);                // top rail
  g.fillRect(0, 104, W, 4);
  for (let x = 6; x < W; x += 46) g.fillRect(x, 60, 6, 92); // balusters
  Art.strokes(g, W, H, 60, '#232d38', 0.4, 0, 120, 3);
  Art.grain(g, W, H, 3000, 0.3);
  return c;
};
