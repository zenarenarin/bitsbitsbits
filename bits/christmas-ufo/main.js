// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// Christmas UFO. Built from src/ by build.js; edit the sources, not this file.
(function () {
'use strict';
// ---- 00_rules.js ----
// The rules, with no drawing. Units: the field is 402 wide on a phone; x runs
// left to right, h is height in the beam from 0 (snow) to 1 (inside the UFO).
const RULES = {
  lives: 3, points: 10,
  cruise: 760, tow: 330,        // UFO top speed, beam off and on
  reach: 72,                    // half-width of the collecting area at the snow
  openS: 0.13,                  // beam opening time
  liftS: 0.95,                  // sets the climb rate; a reindeer needs about 0.87 s at first, 0.6 s late on
  breakH: 0.42,                 // a snowman held to this height breaks (0.48 s at first, 0.33 s late on)
  stunS: [0.7, 1.15],           // beam lost after the first and second mistake
  edge: 46
};

function createRules(rand, width) {
  const s = {
    width, t: 0, score: 0, lives: RULES.lives, over: false,
    ufo: { x: width / 2, v: 0, to: width / 2, drive: 0 },
    beam: { want: false, armed: false, open: 0, stun: 0 },
    herd: [], events: [], sinceDeer: 0, gap: [0, 260], id: 0
  };

  // Everything quickens together: the crowd from 60 to 150 units a second after
  // one minute, 200 after two and 270 at most; the UFO and beam up to 1.5 times.
  const rush = () => 1 - Math.exp(-s.t / 110);
  const speed = () => 60 + 210 * rush();
  const quick = () => 1 + 0.5 * rush();
  const snowmen = () => 0.34 + 0.26 * (1 - Math.exp(-s.t / 80));
  const spacing = () => 128 + 74 * Math.exp(-s.t / 60);
  const twoWay = () => s.t > 22;

  function add(kind, x, dir, h) {
    const o = { id: ++s.id, kind, x, dir, h: h || 0, vh: 0, off: 0, held: false, stride: rand() };
    s.herd.push(o);
    return o;
  }
  function spawn(dir) {
    const deer = s.sinceDeer >= 3 || rand() > snowmen();
    s.sinceDeer = deer ? 0 : s.sinceDeer + 1;
    add(deer ? 'reindeer' : 'snowman', dir > 0 ? -RULES.edge : s.width + RULES.edge, dir);
  }

  // The beam narrows to a tenth of its width at the UFO.
  const beamHalf = h => RULES.reach * (1 - 0.9 * h);
  const beamOn = () => s.beam.want && s.beam.armed && s.beam.stun <= 0 && !s.over;

  function step(dt) {
    s.t += dt;
    const u = s.ufo, b = s.beam;

    if (!s.over) {
      if (u.drive) u.to = u.x + u.drive * 120;
      u.to = Math.max(30, Math.min(s.width - 30, u.to));
      const top = (beamOn() ? RULES.tow : RULES.cruise) * quick();
      const want = Math.max(-top, Math.min(top, (u.to - u.x) * 11));
      u.v += (want - u.v) * Math.min(1, dt * 16);
      u.x += u.v * dt;
      if (b.want && Math.abs(u.to - u.x) < 30) b.armed = true;
    }
    b.stun = Math.max(0, b.stun - dt);
    b.open = beamOn() ? Math.min(1, b.open + dt / RULES.openS) : Math.max(0, b.open - dt / 0.09);

    const v = speed(), live = beamOn() && b.open >= 1;
    let broke = null;
    for (const o of s.herd) {
      if (live && !o.held && Math.abs(o.x - u.x) <= beamHalf(o.h)) { o.held = true; o.off = (o.x - u.x) / beamHalf(o.h); o.vh = 0; }
      if (!beamOn()) o.held = false;
      if (o.held) {
        o.h += dt * quick() * (0.6 + 1.2 * o.h) / RULES.liftS;
        o.x = u.x + o.off * beamHalf(o.h);
        if (o.kind === 'snowman' && o.h >= RULES.breakH) broke = broke || o;
      } else if (o.h > 0) {
        o.vh -= 5.2 * dt; o.h = Math.max(0, o.h + o.vh * dt);
        if (o.h === 0) { o.vh = 0; s.events.push({ type: 'land', o }); }
      } else {
        o.x += o.dir * v * dt; o.stride += v * dt / 50;
      }
    }

    if (broke) {
      s.lives--; b.want = false; b.armed = false;
      for (const o of s.herd) o.held = false;
      if (s.lives <= 0) s.over = true; else b.stun = RULES.stunS[RULES.lives - 1 - s.lives];
      broke.gone = true;
      s.events.push({ type: 'wrong', o: broke, lives: s.lives });
      if (s.over) s.events.push({ type: 'over' });
    }
    for (const o of s.herd) {
      if (o.held && o.h >= 1 && o.kind === 'reindeer') { o.gone = true; s.score += RULES.points; s.events.push({ type: 'caught', o }); }
      if (o.x < -RULES.edge - 10 || o.x > s.width + RULES.edge + 10) o.gone = true;
    }
    s.herd = s.herd.filter(o => !o.gone);

    if (!s.over) for (let lane = 0; lane < 2; lane++) {
      if (lane && !twoWay()) continue;
      s.gap[lane] -= v * dt;
      if (s.gap[lane] <= 0) {
        spawn(lane ? -1 : 1);
        s.gap[lane] = spacing() * (0.86 + 0.5 * rand()) * (twoWay() ? 1.45 : 1);
      }
    }
  }

  return {
    s, step, add, beamHalf, beamOn, speed,
    aim(x) { s.ufo.to = x; s.ufo.drive = 0; },
    drive(d) { if (s.ufo.drive && !d) s.ufo.to = s.ufo.x; s.ufo.drive = d; },
    hold(on, now) { s.beam.want = !!on && s.beam.stun <= 0 && !s.over; s.beam.armed = s.beam.want && !!now; },
    resize(w) { const k = w / s.width; for (const o of s.herd) o.x *= k; s.ufo.x *= k; s.ufo.to *= k; s.width = w; },
    take() { const e = s.events; s.events = []; return e; }
  };
}

// ---- 01_ink.js ----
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

// ---- 02_prints.js ----
// The pictures. Each returns finished sheets; nothing is redrawn during play.
// Reindeer and snowman are printed the same way: an ivory under-plate, slightly
// off register, then a dark key plate. On the green night the ivory rim shows
// them; inside the beam the rim sinks into the ivory and the dark plate stays.
function createPrints(press, k) {
  const { sheet } = press;
  const inked = (polys, amp, seed) => { const r = seeded(seed); return polys.map(p => rough(p, amp, r)); };

  function character(box, seed, parts) {
    const key = sheet(...box, k).fill(inked(parts.key, 0.55, seed), INK.dark);
    if (parts.light) key.fill(inked(parts.light, 0.5, seed + 1), INK.beam);
    if (parts.cut) key.fill(inked(parts.cut, 0.35, seed + 2), INK.beam);
    if (parts.red) key.fill(inked(parts.red, 0.35, seed + 3), INK.red);
    if (parts.dots) key.fill(inked(parts.dots, 0.25, seed + 4), INK.dark);
    key.wear(0.5, seed * 13);
    const under = sheet(...box, k).swell(inked(parts.key, 0.8, seed + 5), INK.beam, 2.1);
    return sheet(...box, k).over(under, 0.5, 0.4).over(key);
  }

  // ---- reindeer, facing right, hooves on y = 0 ----
  function leg(hx, hy, fx, fy, bend, w) {
    const L = 17.2, dx = fx - hx, dy = fy - hy, d = Math.min(L * 1.98, Math.hypot(dx, dy)), a = Math.atan2(dy, dx), o = Math.acos(d / (2 * L)) * bend;
    const kx = hx + Math.cos(a - o) * L, ky = hy + Math.sin(a - o) * L;
    return [cut([[hx, hy], [mix(hx, kx, 0.55), mix(hy, ky, 0.55)], [kx, ky]], w, 3.7), cut([[kx, ky], [mix(kx, fx, 0.5), mix(ky, fy, 0.5)], [fx, fy]], 3.5, 2.7), oval(kx, ky, 2, 2, 10), path(`M${fx - 1.9},${fy - 3.2} L${fx + 1.7},${fy - 3.4} L${fx + 3.4},${fy + 0.2} L${fx - 2},${fy + 0.2} Z`)];
  }
  function reindeer(phase, seed, aloft) {
    const hoof = (hx, p, lead) => {
      if (aloft) return [hx + lead, -7 - p * 5];
      p = ((p % 1) + 1) % 1;
      return p < 0.5 ? [hx + mix(10, -10, p * 2), 0] : [hx + mix(-10, 10, ease((p - 0.5) * 2)), -Math.sin((p - 0.5) * 2 * Math.PI) * 8.5];
    };
    const b = aloft ? 0 : Math.abs(Math.sin(phase * Math.PI * 2)) * 1.3, y = v => v - b;
    const legs = [
      ...leg(12, y(-33), ...hoof(14, aloft ? 0.3 : phase + 0.5, 7), 1, 7.5), ...leg(-16, y(-33), ...hoof(-17, aloft ? 0.1 : phase, -6), -1, 9),
      ...leg(14, y(-33), ...hoof(16, aloft ? 0.8 : phase, 12), 1, 8), ...leg(-18, y(-33), ...hoof(-19, aloft ? 0.6 : phase + 0.5, -11), -1, 10)
    ];
    const body = path(`M-25,${y(-40)} C-21,${y(-48)} -10,${y(-46)} -1,${y(-45)} C6,${y(-45)} 11,${y(-49)} 15,${y(-55)} C17,${y(-60)} 19,${y(-65)} 24,${y(-67)} C29,${y(-68)} 32,${y(-64)} 38,${y(-60)} C41,${y(-58)} 40,${y(-54)} 36,${y(-54)} C32,${y(-54)} 29,${y(-55)} 27,${y(-54)} C26,${y(-48)} 26,${y(-42)} 22,${y(-34)} C19,${y(-28)} 10,${y(-29)} 2,${y(-29)} C-6,${y(-29)} -12,${y(-30)} -18,${y(-27)} C-25,${y(-26)} -28,${y(-33)} -25,${y(-40)} Z`);
    const antler = (x, s, t) => [
      cut([[x, y(-66)], [x - 6 * s, y(-74)], [x - 6 * s + t, y(-83)], [x + 1 + t, y(-93)]], 3.5, 1.7),
      cut([[x - 4.5 * s, y(-73)], [x + 3, y(-76)], [x + 7, y(-82)]], 2.8, 1.5),
      cut([[x - 6 * s + t, y(-82)], [x - 11 * s + t, y(-86)], [x - 12 * s + t, y(-93)]], 2.7, 1.5)
    ];
    return character([-40, -104, 50, 6], seed, {
      key: [...legs, body, ...antler(21, 1, 0), ...antler(26, -0.5, 4),
        path(`M20,${y(-64)} L10,${y(-68)} L16,${y(-60)} Z`), path(`M-24,${y(-42)} L-31,${y(-45)} L-28,${y(-36)} Z`)],
      cut: [oval(29.6, y(-61.6), 1.1, 1.1, 12),
        cut([[-20, y(-41)], [-13, y(-42.5)], [-6, y(-41.5)]], 0.5, 1.5), cut([[-21, y(-36.5)], [-15, y(-37.5)], [-10, y(-37)]], 0.5, 1.4)],
      red: [cut([[15.5, y(-51.5)], [20, y(-48.5)], [26.4, y(-49.5)]], 3.4, 3.2)]
    });
  }

  // ---- snowman, base on y = 0 ----
  const ballA = [0, -16.5, 19.5, 17.3], ballB = [0, -42, 14.2, 13], ballC = [0.5, -62, 10.6, 10];
  function snowman(seed) {
    const grow = (b, d) => oval(b[0], b[1], b[2] + d, b[3] + d, 44);
    const arm = m => [cut([[11 * m, -44], [20 * m, -49], [29 * m, -58]], 3.2, 1.9), cut([[23.5 * m, -52], [30 * m, -51.5]], 2.2, 1.5), cut([[25 * m, -54], [25 * m, -61]], 2.2, 1.4)];
    return character([-40, -98, 40, 6], seed, {
      key: [grow(ballA, 1.6), grow(ballB, 1.6), grow(ballC, 1.6), ...arm(1), ...arm(-1),
        path('M-15.5,-69.5 Q0,-73 16.5,-69 L16,-72.6 Q0,-76 -15.5,-73 Z'), path('M-9.4,-72 L-8.2,-89 Q1,-91.5 10.4,-88.4 L10.8,-72 Z')],
      light: [grow(ballA, -0.9), grow(ballB, -0.9), grow(ballC, -0.9)],
      red: [cut([[-9.2, -76], [0, -77.2], [10.4, -75.8]], 3.4, 3.2)],
      dots: [oval(-3, -63.5, 1.5, 1.6, 12), oval(4.6, -63.5, 1.5, 1.6, 12), oval(0.6, -46, 1.6, 1.6, 12), oval(0.6, -39, 1.6, 1.6, 12),
        path('M0.6,-60.6 L8.6,-57.9 L0.8,-57.4 Z'),
        cut([[14.5, -24], [16, -15], [11.5, -6]], 0.7, 1.7), cut([[10.4, -47], [11.4, -41], [8.6, -35]], 0.6, 1.4)]
    });
  }

  // ---- the UFO; the beam leaves it at 0,0 ----
  function ufo(lit, seed) {
    const box = [-112, -92, 112, 14];
    const hull = path('M-97,-31 C-70,-14 -40,-3 0,-2 C40,-3 70,-14 97,-31 C60,-26 -60,-26 -97,-31 Z');
    const lip = path('M-17,-6 L17,-6 L11.5,3.4 L-11.5,3.4 Z');
    const disc = path('M-105,-33 C-76,-48 -40,-56 0,-56 C40,-56 76,-48 105,-33 C76,-24 40,-19.5 0,-19.5 C-40,-19.5 -76,-24 -105,-33 Z');
    const dome = path('M-33,-52 C-32,-85 32,-85 33,-52 C18,-46.5 -18,-46.5 -33,-52 Z');
    const under = sheet(...box, k).swell(inked([hull, disc, dome, lip], 0.8, seed + 9), INK.beam, 2);
    const key = sheet(...box, k)
      .fill(inked([hull, lip], 0.6, seed), INK.dark)
      .fill(inked([disc], 0.9, seed + 1), INK.beam)
      .fill(inked([dome], 0.7, seed + 2), INK.dark)
      .fill(inked([
        // turned shadow on the disc, cut as a few long strokes
        cut([[-78, -31.2], [-40, -26.4], [4, -25], [52, -27.4], [88, -32.6]], 0.7, 2.5),
        cut([[6, -30.4], [46, -32.2], [80, -36.4]], 0.6, 2.2),
        cut([[38, -37.4], [58, -38.8], [74, -41]], 0.5, 1.7),
        cut([[-41, -49.4], [-20, -44.2], [2, -43], [24, -44.4], [42, -49.4]], 1.2, 1.7)
      ], 0.35, seed + 3), INK.dark)
      .fill(inked([cut([[-23, -55.5], [-19, -66], [-8, -72]], 3.8, 1.3)], 0.4, seed + 4), INK.beam)
      .fill(inked([[-52, -14.6], [-27, -10.6], [0, -11.6], [27, -10.6], [52, -14.6]].map(p => oval(p[0], p[1] - (p[0] ? 0 : 0), 5, 2.7, 20)), 0.35, seed + 5), lit ? INK.glow : INK.sky)
      .wear(0.45, seed * 7);
    return sheet(...box, k).over(under, 0.5, 0.5).over(key);
  }

  // ---- the beam: one solid printed shape ----
  function beam(height, half, seed) {
    const d = path(`M-8,0 L8,0 L${half},${height} Q0,${height + 9} ${-half},${height} Z`);
    return sheet(-half - 5, -2, half + 5, height + 12, k).fill([rough(d, 1.3, seeded(seed))], INK.beam).wear(0.4, seed * 31);
  }

  // ---- pieces a broken snowman falls into ----
  function shard(i) {
    const r = seeded(700 + i), rad = [9, 7.5, 8, 6, 5.5, 6.5][i % 6];
    const p = Array.from({ length: 9 }, (_, j) => { const a = j / 9 * Math.PI * 2, q = rad * (0.72 + r() * 0.4); return [Math.cos(a) * q, Math.sin(a) * q * 0.85]; });
    const grow = p.map(q => [q[0] * 1.22, q[1] * 1.22]);
    return sheet(-14, -14, 14, 14, k).fill([rough(grow, 0.5, r)], INK.dark).fill([rough(p, 0.5, r)], INK.snow).wear(0.4, i * 19);
  }

  function heart(color, hollow) {
    const h = path('M0,8 C-4,4.2 -9.6,0.6 -9.4,-4.4 C-9.2,-9 -3,-9.8 0,-4.6 C3,-9.8 9.2,-9 9.4,-4.4 C9.6,0.6 4,4.2 0,8 Z');
    const s = sheet(-12, -12, 12, 11, k).fill(inked([h], 0.4, 3), color);
    if (hollow) { s.g.globalCompositeOperation = 'destination-out'; s.fill(inked([h.map(p => [p[0] * 0.74, p[1] * 0.74 - 0.3])], 0.3, 4), '#000'); s.g.globalCompositeOperation = 'source-over'; }
    return s.wear(0.3, 5);
  }

  // ---- landscape ----
  function pine(height, seed, snowy, color) {
    const r = seeded(seed), n = snowy ? 6 : 4, half = height * 0.31, dark = [], snow = [], nick = [];
    for (let i = n - 1; i >= 0; i--) {
      const f = (i + 1) / n, w = half * Math.pow(f, 0.86) * (0.94 + r() * 0.12), top = -height * (1 - i / n * 0.84), low = -height * (1 - f * 0.9) + height * 0.012;
      const lean = (r() - 0.5) * height * 0.012, teeth = Math.max(4, Math.round(w / (height * 0.043))), under = [];
      for (let j = 0; j <= teeth * 2; j++) { const t = j / (teeth * 2), x = mix(w, -w, t); under.push([x, low + (j % 2 ? -height * 0.036 : 0) * (0.7 + r() * 0.6) - Math.pow(Math.abs(x) / w, 2) * height * 0.018]); }
      dark.push([[lean, top], [w * 0.36, mix(top, low, 0.52)], ...under, [-w * 0.36, mix(top, low, 0.52)]]);
      if (!snowy) continue;
      // Snow lies on the upper face of every bough and hangs in uneven tongues.
      const lap = [], m = Math.max(3, Math.round(w / (height * 0.06)));
      for (let j = 0; j <= m * 2; j++) { const t = j / (m * 2), x = mix(w * 0.9, -w * 0.97, t); lap.push([x, mix(top, low, 0.68 - (j % 2 ? 0.02 : 0.27) * (0.6 + r() * 0.7)) + Math.pow(Math.abs(x) / w, 1.6) * (low - top) * 0.13]); }
      snow.push([[lean, top - 1.5], [w * 0.34, mix(top, low, 0.47)], ...lap, [-w * 0.38, mix(top, low, 0.47)]]);
      for (let j = 0; j < 2 + i; j++) { const x = (r() * 1.5 - 0.75) * w, y = mix(top, low, 0.86); if (r() < 0.6) nick.push(cut([[x, y], [x + 1.5, y + height * 0.02]], 0.6, 1.5)); }
    }
    dark.push(path(`M${-height * 0.024},${-height * 0.13} L${height * 0.024},${-height * 0.13} L${height * 0.03},4 L${-height * 0.03},4 Z`));
    return { dark, snow, nick, seed, color: color || INK.dark };
  }

  // Everything that never moves, painted once into the back layer.
  function landscape(g, W, H, ground) {
    const put = (polys, amp, seed, color, x, y) => { const r = seeded(seed); g.fillStyle = color; for (const p of polys) { g.beginPath(); rough(p, amp, r).forEach((q, i) => i ? g.lineTo(q[0] + x, q[1] + y) : g.moveTo(q[0] + x, q[1] + y)); g.closePath(); g.fill(); } };
    const ridge = (base, amp, wave, seed) => { const f = loopNoise(W / wave + 3, seeded(seed)), p = []; for (let x = -12; x <= W + 12; x += 6) p.push([x, base + f((x + 12) / (W + 40)) * amp]); return p; };
    g.fillStyle = INK.sky; g.fillRect(0, 0, W, H);

    const rs = seeded(90), stars = [[0.12, 0.2], [0.2, 0.09], [0.72, 0.07], [0.92, 0.3], [0.07, 0.43], [0.86, 0.47], [0.3, 0.36], [0.7, 0.335]];
    for (const [x, y] of stars) { const s = 0.9 + rs() * 1; put([oval(0, 0, s, s * (0.8 + rs() * 0.4), 9)], 0.35, 1 + Math.floor(rs() * 999), INK.snow, x * W, y * ground * 1.1); }
    put([path('M9,-17.5 C-5,-19 -15.5,-9.5 -15,1.5 C-14,13 -2,20 12,14.5 C2,13.5 -5,7 -5,-1.5 C-5,-9.5 1,-15.5 9,-17.5 Z')], 0.6, 12, INK.glow, W * 0.83, ground * 0.225);

    const far = ridge(ground - 40, 15, 120, 21);
    put([[...far, [W + 12, ground + 20], [-12, ground + 20]]], 0.7, 22, INK.hill, 0, 0);
    const at = x => far[Math.max(0, Math.min(far.length - 1, Math.round((x + 12) / 6)))][1];
    for (const [x, h, s] of [[0.3, 40, 1], [0.355, 28, 2], [0.62, 30, 3], [0.68, 46, 4], [0.735, 34, 5], [0.8, 52, 6]]) { const p = pine(h, 300 + s, false, INK.far); put(p.dark, 0.5, s, p.color, x * W, at(x * W) + 7); }
    for (const [x, h, s] of [[0.205, 104, 13], [0.055, 172, 11], [0.95, 138, 17]]) {
      const p = pine(h, s, true);
      put(p.dark, 0.8, s, p.color, x * W, ground + 8); put(p.snow, 0.8, s + 1, INK.frost, x * W, ground + 8); put(p.nick, 0.3, s + 2, INK.frost, x * W, ground + 8);
      if (h > 150) put([oval(0, 0, 3.1, 3.3, 16)], 0.35, 5, INK.red, x * W + h * 0.115, ground + 8 - h * 0.325);
    }

    // Near ground: dark earth, a thin uneven bank of snow, a few knife cuts.
    const top = ridge(ground - 2, 3.4, 70, 31), low = ridge(ground + 25, 6, 58, 33);
    put([[...top.map(p => [p[0], p[1] + 6]), [W + 12, H + 12], [-12, H + 12]]], 0.6, 34, INK.dark, 0, 0);
    put([[...top, ...low.reverse()]], 0.9, 35, INK.snow, 0, 0);
    const r = seeded(37), cuts = [], shade = [];
    for (let i = 0; i < W / 58; i++) { const x = (i + r() * 0.5) * 58, y = ground + 35 + r() * 5, l = 14 + r() * 36; cuts.push(cut([[x, y], [x + l * 0.5, y + 1.2], [x + l, y - 0.6]], 0.5, 2.1)); }
    for (let i = 0; i < W / 52; i++) { const x = (i + r() * 0.5) * 52, y = ground + 11 + r() * 8, l = 10 + r() * 24; shade.push(cut([[x, y], [x + l * 0.5, y + 1], [x + l, y]], 0.5, 1.7)); }
    put(cuts, 0.35, 38, INK.snow, 0, 0); put(shade, 0.35, 39, INK.far, 0, 0);
  }

  return { reindeer, snowman, ufo, beam, shard, heart, landscape };
}

// ---- 03_game.js ----
window.plethoraBit = {
  meta: { title: 'Christmas UFO', runtime: 'plethora-bit@2', tags: ['arcade', 'christmas', 'endless'], permissions: ['haptics'] },

  async init(ctx) {
    const backCanvas = ctx.createCanvas2D({ coordinateSpace: 'css', maxDpr: 2.5, layer: 'background', input: 'passthrough' });
    const canvas = ctx.createCanvas2D({ coordinateSpace: 'css', maxDpr: 2.5, layer: 'content', touchAction: 'none' });
    const g = canvas.getContext('2d'), bg = backCanvas.getContext('2d');
    function newCanvas(w, h) {
      if (typeof OffscreenCanvas !== 'undefined') { const c = new OffscreenCanvas(w, h); if (c.getContext('2d')) return c; }
      const c = ctx.createCanvas2D({ input: 'passthrough' }); c.width = w; c.height = h; c.style.display = 'none'; return c;
    }
    const press = createPress(newCanvas);
    const score = ctx.game.score();
    const buzz = kind => { if (ctx.capabilities && ctx.capabilities.haptics) ctx.platform.haptic(kind); };

    let face = 'Georgia, "Times New Roman", serif';
    try { await ctx.loadFont('Print Serif', 'dm-serif-display', '1.0.0'); face = '"Print Serif", ' + face; } catch (e) { ctx.platform.error({ stage: 'font', message: String(e && e.message || e) }); }

    // ---- layout, in units: the field is 402 wide on a phone ----
    const L = {};
    let art = null, artKey = '';
    function layout() {
      const W = ctx.width, H = ctx.height;
      if (!(W > 0 && H > 0)) return false;
      const area = ctx.contentSafeArea ?? ctx.safeArea ?? { top: 0, right: 0, bottom: 0, left: 0 };
      const u = Math.max(0.5, Math.min(W / 402, H / 640));
      L.u = u; L.w = W / u; L.h = H / u;
      L.top = area.top / u; L.left = area.left / u; L.right = L.w - area.right / u;
      const floor = L.h - Math.max(area.bottom / u, 60);
      L.ground = Math.min(floor - 72, L.h * 0.82);
      L.ufo = Math.max(L.top + 150, L.h * 0.285);
      if (L.ground - L.ufo < 230) L.ufo = Math.max(L.top + 88, L.ground - 230);
      L.span = L.ground + 6 - L.ufo;
      const k = Math.min(2.5, ctx.dpr || 1) * u, key = [W, H, k.toFixed(3), L.ground | 0, L.ufo | 0].join();
      if (key !== artKey) { artKey = key; paint(k); }
      return true;
    }

    function paint(k) {
      const P = createPrints(press, k);
      art = {
        deer: Array.from({ length: 12 }, (_, i) => P.reindeer(i / 12, 100 + i % 3)), aloft: P.reindeer(0, 104, true),
        snowman: [P.snowman(200), P.snowman(210)], hurt: P.snowman(200).tint(INK.red),
        ufo: P.ufo(true, 300), dim: P.ufo(false, 300),
        beam: [0, 1, 2].map(i => P.beam(L.span, 86, 400 + i)),
        shards: [0, 1, 2, 3, 4, 5].map(P.shard),
        heart: P.heart(INK.snow), lost: P.heart(INK.snow, true), last: P.heart(INK.red)
      };
      const u = L.u;
      bg.save(); bg.scale(u, u); P.landscape(bg, L.w, L.h, L.ground); bg.restore();
      press.texture(bg, press.cover, u * 2.6, 0.13, 'source-over', ctx.width, ctx.height);
      press.texture(bg, press.flecks, u * 0.62, 0.11, 'source-over', ctx.width, ctx.height, 40, 90);
    }

    // ---- state ----
    let rules, mode = 'title', clock = 0, run = 0, seed = (Date.now() ^ 0x5bd1e995) | 0;
    const view = { hit: 0, hitLen: 1, pop: [], bits: [], ghost: null, fall: null, tilt: 0, overAt: 0 };

    function reset() {
      run++; rules = createRules(seeded(seed = (seed * 1664525 + 1013904223) | 0), L.w);
      Object.assign(view, { hit: 0, pop: [], bits: [], ghost: null, fall: null, tilt: 0, overAt: 0 });
    }
    // The opening print is the game's own first moment: a reindeer already in the beam.
    function title() { reset(); mode = 'title'; rules.add('reindeer', L.w / 2, 1, 0.34); }
    function begin() { mode = 'play'; score.reset(); ctx.platform.start(); }

    function finish() {
      mode = 'over'; view.overAt = clock; view.fall = { y: 0, v: -40, r: view.tilt, down: false };
      ctx.platform.fail({ score: rules.s.score });
      const mine = run;
      if (rules.s.score > 0) score.submit('score').catch(e => { if (mine === run) ctx.platform.error({ stage: 'score', message: String(e && e.message || e) }); });
    }

    // ---- where things are drawn ----
    const hover = () => Math.sin(clock * 1.6) * 3;
    const heightY = h => mix(L.ground + 4, L.ufo - 6, h);

    const sizeAt = h => 0.94 * (1 - 0.8 * Math.pow(h, 2.2));

    function update(dtMs) {
      const dt = Math.min(0.05, dtMs / 1000);
      clock += dt;
      if (mode !== 'title') for (let left = dt; left > 1e-6; left -= 1 / 120) rules.step(Math.min(left, 1 / 120));
      else for (const o of rules.s.herd) o.h = 0.34 + Math.sin(clock * 1.1) * 0.02;
      for (const e of rules.take()) {
        if (e.type === 'caught') { score.set(rules.s.score); view.pop.push({ x: rules.s.ufo.x, t: 0 }); buzz('light'); }
        if (e.type === 'wrong') {
          view.hitLen = view.hit = e.lives === 2 ? 0.6 : e.lives === 1 ? 1.1 : 0.5;
          view.ghost = { x: e.o.x, y: heightY(e.o.h), z: sizeAt(e.o.h), t: 0 };
          buzz(e.lives ? 'warning' : 'error');
        }
        if (e.type === 'over') finish();
      }
      view.hit = Math.max(0, view.hit - dt);
      for (const p of view.pop) p.t += dt;
      view.pop = view.pop.filter(p => p.t < 0.8);
      if (view.ghost && (view.ghost.t += dt) > 0.26) {
        const { x, y } = view.ghost, at = [[-9, -18, -46], [10, -16, 52], [-6, -42, -70], [8, -44, 66], [0, -64, -18], [2, -30, 14]];
        view.bits = at.map((a, i) => ({ x: x + a[0], y: y + a[1], vx: a[2], vy: -70 - i * 9, r: 0, vr: a[2] / 22, i, t: 0 }));
        view.ghost = null;
      }
      for (const b of view.bits) { b.t += dt; b.vy += 560 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
      view.bits = view.bits.filter(b => b.y < L.ground + 8);

      const lean = rules.s.lives === 1 && mode === 'play' ? 0.05 + Math.sin(clock * 2.3) * 0.025 : 0;
      view.tilt += (rules.s.ufo.v / 760 * 0.12 + lean - view.tilt) * Math.min(1, dt * 9);
      const f = view.fall;
      if (f && !f.down && clock - view.overAt > 0.4) {
        f.v += 1000 * dt; f.y += f.v * dt; f.r = Math.min(0.24, f.r + dt * 0.3);
        if (L.ufo + f.y >= L.ground + 2) { f.y = L.ground + 2 - L.ufo; f.down = true; buzz('medium'); }
      }
    }

    // ---- drawing ----
    function stamp(s, x, y, r, z, a) {
      g.save(); g.translate(x, y); if (r) g.rotate(r); if (z != null && z !== 1) g.scale(z, z); if (a != null) g.globalAlpha = a;
      g.drawImage(s.c, s.x0, s.y0, s.w, s.h); g.restore();
    }
    function write(t, x, y, size, align, a, color) {
      g.font = size + 'px ' + face; g.textAlign = align || 'left'; g.textBaseline = 'alphabetic';
      g.globalAlpha = a == null ? 1 : a; g.fillStyle = color || INK.snow; g.fillText(t, x, y); g.globalAlpha = 1;
    }

    function drawBeam(open, x, y, r) {
      if (open <= 0) return;
      const s = art.beam[Math.floor(clock * 5) % 3], wide = open < 1 ? 0.12 + 0.96 * ease(open) : 1;
      g.save(); g.translate(x, y); g.transform(1, 0, -Math.tan(r) * 0.25, 1, 0, 0); g.scale(wide, (L.ground + 6 - y) / L.span);
      g.drawImage(s.c, s.x0, s.y0, s.w, s.h); g.restore();
    }
    function drawOne(o) {
      const near = o.dir < 0 ? 9 : 0, y = o.h > 0 ? heightY(o.h) + near * (1 - Math.min(1, o.h * 5)) : L.ground + 4 + near;
      const z = sizeAt(o.h);
      if (o.kind === 'reindeer') {
        const s = o.h > 0 ? art.aloft : art.deer[Math.floor((((o.stride % 1) + 1) % 1) * 12)];
        g.save(); g.translate(o.x, y); g.scale(z * o.dir, z); if (o.h > 0) g.rotate(-0.1 * Math.min(1, o.h * 4) + Math.sin(clock * 3 + o.id) * 0.03);
        g.drawImage(s.c, s.x0, s.y0, s.w, s.h); g.restore();
      } else stamp(art.snowman[Math.floor(clock * 3 + o.id) % 2], o.x, y, o.h > 0 ? Math.sin(clock * 5 + o.id) * 0.06 : Math.sin(o.stride * Math.PI * 2) * 0.025, z);
    }

    function render() {
      if (!art) return;
      const s = rules.s, u = L.u;
      g.clearRect(0, 0, ctx.width, ctx.height);
      g.save(); g.scale(u, u);

      const f = view.fall, shake = view.hit > 0 ? view.hit / view.hitLen : 0, hard = s.lives <= 1 ? 1.7 : 1;
      const x = s.ufo.x + Math.sin(clock * 71) * 4 * hard * shake, y = L.ufo + (f ? f.y : hover()) + Math.cos(clock * 57) * 2 * hard * shake;
      const r = (f ? f.r : view.tilt) + Math.sin(clock * 49) * 0.035 * hard * shake;

      if (mode === 'title') drawBeam(1, x, y, r); else if (!f) drawBeam(s.beam.open, x, y, r);
      for (const o of s.herd) if (o.dir > 0 || o.h > 0) drawOne(o);
      const craft = () => {
        const out = f ? clock - view.overAt > 0.4 || Math.sin(clock * 60) > 0 : shake > 0 ? Math.sin(clock * 42) > -0.2 : s.lives === 1 && Math.sin(clock * 3.1) + Math.sin(clock * 7.7) > 1.25;
        stamp(out ? art.dim : art.ufo, x, y, r);
      };
      craft();
      for (const o of s.herd) if (o.dir < 0 && !(o.h > 0)) drawOne(o);

      if (view.ghost) stamp(Math.floor(view.ghost.t / 0.065) % 2 ? art.snowman[0] : art.hurt, view.ghost.x, view.ghost.y, 0, view.ghost.z);
      for (const b of view.bits) stamp(art.shards[b.i], b.x, b.y, b.r, 1.5);
      for (const p of view.pop) write('+' + RULES.points, p.x, L.ufo - 92 - ease(Math.min(1, p.t / 0.5)) * 14, 22, 'center', Math.min(1, (0.8 - p.t) / 0.25), INK.beam);

      if (mode === 'title') {
        write('Christmas UFO', L.w / 2, Math.max(L.top + 42, L.ufo - 122), 36, 'center', 1, INK.beam);
        write('Hold to lift reindeer. Let go for snowmen.', L.w / 2, L.ground + 67, 17, 'center');
      } else {
        if (mode === 'play') write(String(s.score), L.left + 22, L.top + 34, 28);
        for (let i = 0; i < RULES.lives; i++) {
          const one = s.lives === 1 && i === 0;
          stamp(i < s.lives ? (one ? art.last : art.heart) : art.lost, L.right - 82 + i * 26, L.top + 25, 0, one ? 1.24 + 0.1 * Math.sin(clock * 5) : 1);
        }
      }
      if (mode === 'over') {
        const a = Math.max(0, Math.min(1, (clock - view.overAt - 1.35) / 0.25)), m = mix(L.top, L.ground, 0.4);
        write('Game over', L.w / 2, m, 42, 'center', a, INK.beam);
        write(String(s.score), L.w / 2, m + 60, 46, 'center', a, INK.beam);
        write('Tap to play again', L.w / 2, m + 102, 18, 'center', a);
      }
      g.restore();
    }

    // ---- controls: hold anywhere, the UFO comes to the finger with its beam on ----
    const keys = new Set();
    let finger = null;
    const at = e => (e.clientX - canvas.getBoundingClientRect().left) / L.u;
    const ready = () => mode === 'over' && clock - view.overAt > 1.35;
    function press1(x, now) {
      if (mode === 'over') { if (!ready()) return false; reset(); begin(); ctx.platform.interact(); if (x != null) rules.aim(x); return false; }
      if (mode === 'title') begin();
      ctx.platform.interact();
      if (x != null) rules.aim(x);
      rules.hold(true, now); buzz('light');
      return true;
    }
    ctx.listen(canvas, 'pointerdown', e => {
      if (finger !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); finger = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
      press1(at(e), false);
    });
    ctx.listen(canvas, 'pointermove', e => { if (mode === 'play' && (e.pointerId === finger || (finger === null && e.pointerType === 'mouse'))) rules.aim(at(e)); });
    const lift = e => { if (e.pointerId === finger) { finger = null; rules.hold(false); } };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) ctx.listen(canvas, n, lift);
    const steer = () => rules.drive((keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0));
    ctx.listen(window, 'keydown', e => {
      if (!/^(Arrow(Left|Right|Down)|Key[AD]|Space|Enter)$/.test(e.code)) return;
      e.preventDefault(); if (e.repeat) return;
      keys.add(e.code);
      if (/Arrow(Left|Right)|Key/.test(e.code)) { if (mode === 'play') steer(); } else press1(null, true);
    });
    ctx.listen(window, 'keyup', e => { if (!keys.delete(e.code)) return; if (/Arrow(Left|Right)|Key/.test(e.code)) { if (mode === 'play') steer(); } else rules.hold(false); });
    const letGo = () => { finger = null; keys.clear(); if (rules) { rules.drive(0); rules.hold(false); } };
    ctx.listen(window, 'blur', letGo);

    ctx.onResize(() => { if (!layout() || !rules) return; if (mode === 'title') title(); else rules.resize(L.w); render(); });
    if (!layout()) throw new Error('No screen size');
    title(); render();
    ctx.game.loop({ update, render, onPause: letGo });
    ctx.platform.ready();
    if (window.__UFO_DEV) window.__UFO = { get rules() { return rules; }, get mode() { return mode; }, L, view, update, render, press, paint, createPrints };
  }
};

})();
