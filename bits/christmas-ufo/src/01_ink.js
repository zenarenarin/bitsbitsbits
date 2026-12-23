// The print shop. Every picture in the game goes through these tools, so all
// of it shares one edge quality, one ink and one paper.
const INK = {
  sky: '#064F35', dark: '#092D24', beam: '#F4F0D9', snow: '#E7E8D9',
  glow: '#D8D66A', red: '#A94B3E', hill: '#0A5A3D', far: '#073E2C',
  frost: '#C3CDB8'              // snow on the set-back pines, held under the beam and the players
};

function seeded(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

// Looping one-dimensional noise, -1..1.
function loopNoise(cells, rand) {
  const n = Math.max(3, Math.round(cells)), v = Array.from({ length: n }, () => rand() * 2 - 1);
  return t => { const p = (((t % 1) + 1) % 1) * n, i = Math.floor(p); return mix(v[i % n], v[(i + 1) % n], ease(p - i)); };
}

// 'M x,y L Q C Z' (absolute) to a list of points.
function path(d) {
  const out = [], tok = d.match(/[MLQCZ]|-?[\d.]+/g);
  let i = 0, cmd = 'M', p = [0, 0];
  const num = () => +tok[i++], pt = () => [num(), num()];
  while (i < tok.length) {
    if (/[MLQCZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'Z') continue;
    if (cmd === 'M' || cmd === 'L') { p = pt(); out.push(p); continue; }
    const c = cmd === 'Q' ? [pt(), pt()] : [pt(), pt(), pt()], a = p, n = 14;
    for (let k = 1; k <= n; k++) {
      const t = k / n, r = 1 - t;
      out.push(c.length === 2
        ? [0, 1].map(j => r * r * a[j] + 2 * r * t * c[0][j] + t * t * c[1][j])
        : [0, 1].map(j => r * r * r * a[j] + 3 * r * r * t * c[0][j] + 3 * r * t * t * c[1][j] + t * t * t * c[2][j]));
    }
    p = c[c.length - 1];
  }
  return out;
}
const oval = (x, y, rx, ry, n) => Array.from({ length: n || 40 }, (_, i) => { const a = i / (n || 40) * Math.PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });

// A tapered cut along a smooth curve through the given points.
function cut(pts, w0, w1) {
  const c = [], P = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, a = P(i - 1), b = P(i), d = P(i + 1), e = P(i + 2);
    c.push([0, 1].map(j => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t)));
  }
  c.push(P(pts.length - 1));
  const L = [], R = [];
  c.forEach((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = mix(w0, w1, i / (c.length - 1)) / 2, nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w;
    L.push([p[0] + nx, p[1] + ny]); R.push([p[0] - nx, p[1] - ny]);
  });
  return L.concat(R.reverse());
}

// Hand-cut edge: walk the outline and push it in and out along its normal.
function rough(pts, amp, rand) {
  const q = pts.concat([pts[0]]), at = [0];
  for (let i = 1; i < q.length; i++) at.push(at[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const len = at[at.length - 1], n = Math.max(8, Math.round(len / 1.3)), out = [];
  // A blade wanders, slips now and then, and runs clean in between.
  const a = loopNoise(len / 19, rand), b = loopNoise(len / 4.3, rand), c = loopNoise(len / 1.7, rand), slip = loopNoise(len / 27, rand);
  for (let k = 0, i = 0; k < n; k++) {
    const d = k / n * len;
    while (at[i + 1] < d) i++;
    const s = at[i + 1] - at[i] || 1, t = (d - at[i]) / s, dx = (q[i + 1][0] - q[i][0]) / s, dy = (q[i + 1][1] - q[i][1]) / s;
    const o = amp * (a(k / n) * 0.8 + (b(k / n) * 0.75 + c(k / n) * 0.45) * (0.55 + 0.6 * slip(k / n)));
    out.push([mix(q[i][0], q[i + 1][0], t) - dy * o, mix(q[i][1], q[i + 1][1], t) + dx * o]);
  }
  return out;
}

function createPress(newCanvas) {
  const N = 256;
  // Tiling value noise for the two ink textures.
  function field(cell, rand) {
    const n = Math.round(N / cell), v = new Float32Array(n * n).map(() => rand());
    return (x, y) => {
      const px = x / N * n, py = y / N * n, i = Math.floor(px), j = Math.floor(py), u = ease(px - i), w = ease(py - j);
      const g = (a, b) => v[(b % n) * n + (a % n)];
      return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), w);
    };
  }
  function tile(fn) {
    const c = newCanvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) im.data[(y * N + x) * 4 + 3] = 255 * Math.max(0, Math.min(1, fn(x, y)));
    g.putImageData(im, 0, 0);
    return c;
  }
  const r = seeded(41), broad = field(64, r), mid = field(16, r), fine = field(2, r);
  // Pinholes: small uneven chips, gathered where the ink ran thin.
  function chips(color) {
    const c = newCanvas(N * 2, N * 2), g = c.getContext('2d'), q = seeded(77);
    g.scale(2, 2); g.fillStyle = color;
    for (let i = 0; i < 2600; i++) {
      const x = q() * N, y = q() * N, thin = broad(x, y) * 0.55 + mid(x, y) * 0.45;
      if (q() > Math.pow(Math.max(0, thin - 0.3) * 1.75, 3)) continue;
      const size = 0.35 + Math.pow(q(), 5) * 2.1, turn = q() * 6.3, n = 5 + Math.floor(q() * 3), radii = Array.from({ length: n }, () => size * (0.5 + q() * 0.7));
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        if (x + ox < -4 || x + ox > N + 4 || y + oy < -4 || y + oy > N + 4) continue;
        g.beginPath(); radii.forEach((d, j) => { const t = turn + j / n * Math.PI * 2; g.lineTo(x + ox + Math.cos(t) * d * 1.25, y + oy + Math.sin(t) * d * 0.8); }); g.closePath(); g.fill();
      }
    }
    return c;
  }
  const holes = chips('#000');
  // The same chips with the paper showing through, for the painted backdrop.
  const flecks = chips(INK.snow);
  // Coverage: slow, faint changes in how much ink was laid down.
  const cover = tile((x, y) => (broad(x, y) * 0.5 + mid(x, y) * 0.3 + fine(x, y) * 0.35 - 0.45) * 1.5);

  function texture(g, src, k, alpha, op, w, h, dx, dy) {
    const s = N * k; g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = op;
    for (let y = -((dy || 0) % N) * k; y < h; y += s) for (let x = -((dx || 0) % N) * k; x < w; x += s) g.drawImage(src, x, y, s, s);
    g.restore();
  }

  // A sheet covers x0..x1, y0..y1 in game units at k pixels per unit.
  function sheet(x0, y0, x1, y1, k) {
    const w = Math.ceil((x1 - x0) * k), h = Math.ceil((y1 - y0) * k), c = newCanvas(w, h), g = c.getContext('2d');
    g.lineJoin = 'round'; g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    const trace = polys => { g.beginPath(); for (const p of polys) { p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } };
    const me = {
      c, g, x0, y0, w: x1 - x0, h: y1 - y0,
      fill(polys, color) { for (const p of polys) { trace([p]); g.fillStyle = color; g.fill(); } return me; },
      swell(polys, color, by) { me.fill(polys, color); trace(polys); g.strokeStyle = color; g.lineWidth = by * 2; g.stroke(); return me; },
      wear(amount, at) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); texture(g, holes, k * 0.62, amount, 'destination-out', w, h, at, at * 1.7); texture(g, cover, k * 1.1, amount * 0.16, 'destination-out', w, h, at * 2, at); g.restore(); return me; },
      over(o, dx, dy) { g.drawImage(o.c, o.x0 + (dx || 0), o.y0 + (dy || 0), o.w, o.h); return me; },
      tint(color) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; g.fillRect(0, 0, w, h); g.restore(); return me; }
    };
    return me;
  }
  return { sheet, texture, holes, cover, flecks };
}
