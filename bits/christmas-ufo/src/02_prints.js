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
