// The painted tree. One sprite per bough, bent along the very points the physics uses, and a dark heart behind them.
const GREEN = { ink: '#17252a', navy: '#20353c', deep: '#24403a', pine: '#2c4a3d', mid: '#3f6753', teal: '#4c7772', sage: '#749089', moss: '#7c9360', sun: '#b9b577' };

class TreePaint {
  constructor(cfg, structure, res) {
    this.cfg = cfg; this.res = res;
    this.boughs = structure.branches.map((b, i) => { const xs = this.stations(b.length, Math.round(b.length / 15)), back = this.bough(b, i, 0, false), front = this.bough(b, i, 0, true); return { xs, back, front, backRows: back.extent(xs), frontRows: front.extent(xs), limb: null }; });
    this.heart = new Sprite(300, 452, 150, 446, res, 11, (g, b) => this.paintHeart(g, b)); this.cuts = Array.from({ length: 13 }, (_, q) => lerp(6, -446, q / 12)); this.heartCols = this.heart.extent(this.cuts, true);
    this.star = new Sprite(64, 64, 32, 32, res, 5, (g, b) => this.paintStar(g, b));
    this.stand = this.paintStand();
  }
  stations(L, n) { const out = []; for (let i = 0; i <= n; i++) out.push(lerp(-10, L + 14, i / n)); return out; }
  fallen(b, i) { const s = this.boughs[i]; return s.limb || (s.limb = this.bough(b, i, 0.2, false)); } // only painted if a branch ever breaks

  // A bough lies along +x from the trunk; needles hang below it in clumps that overlap like shingles.
  bough(br, i, from, front) {
    const L = br.length, stout = 0.8 + br.capacity / 420, sunny = br.side < 0 ? 1 : 0.45;
    return new Sprite(L + 26, 76, 11, 23, this.res, 100 + i * 7 + (front ? 3 : 0), (g, b) => {
      const span = u => lerp(39, 17, Math.pow(u, 0.8)) * stout, lean = u => lerp(1.22, 0.42, Math.pow(u, 0.85));
      if (front) { // sprays that cross over the wood, so it sits inside the needles
        for (let d = L - 6; d > 6; d -= 8 + b.r() * 7) for (let q = 0; q < 5; q++) { const u = d / L; b.needle(d + b.n(4), b.n(1.5) - 1, lean(u) + b.n(0.4) - (q > 2 ? 1.3 : 0), span(u) * b.between(0.35, 0.6), 2, 2, b.pick([GREEN.pine, GREEN.mid, GREEN.mid, GREEN.teal, b.r() < sunny * 0.6 ? GREEN.moss : GREEN.mid])); }
        return;
      }
      for (let q = -3; q <= 3; q++) b.needle(L - 4, 0, q * 0.17 + 0.1, 15 - Math.abs(q) * 1.6, 2.8, 1.5, b.pick([GREEN.pine, GREEN.mid, GREEN.deep]));
      let k = 0;
      for (let d = L - 5; d > L * from + 2; d -= 6.2 + b.r() * 4.6, k++) {
        const u = d / L, clump = 0.8 + 0.32 * Math.sin(k * 1.9 + i * 2.3) + b.n(0.12), len = span(u) * clump, a = lean(u);
        const spray = (n, cols, l, w, da, y0) => { for (let q = 0; q < n; q++) b.needle(d + b.n(5), y0 + b.n(2), a + b.n(0.5) + da, len * l * b.between(0.78, 1.12), w * b.between(0.8, 1.2), len * 0.12, b.pick(cols)); };
        spray(4, [GREEN.ink, GREEN.navy], 1.1, 5, 0.06, 1);
        spray(6, [GREEN.deep, GREEN.pine, GREEN.pine], 0.98, 4.8, 0, 0);
        spray(7, [GREEN.mid, GREEN.mid, GREEN.pine, GREEN.teal], 0.84, 3.8, -0.05, -1);
        for (let q = 0; q < 4; q++) b.needle(d + b.n(4), -0.5, -b.between(0.1, 0.95), b.between(7, 12) * lerp(1.15, 0.9, u) * stout, 2.4, 1.6, b.pick([GREEN.mid, GREEN.pine, GREEN.teal]));
        spray(sunny > 0.6 ? 4 : 3, sunny > 0.6 ? [GREEN.moss, GREEN.sage, GREEN.moss, GREEN.sun] : [GREEN.sage, GREEN.teal, GREEN.teal], 0.62, 2.1, -0.2, -2);
        for (let q = 0; q < 2; q++) if (b.r() < sunny * 0.8) b.needle(d + b.n(4), -2, -b.between(0.05, 0.7), b.between(7, 12), 1.9, 1, q ? GREEN.moss : GREEN.sun);
        if (b.r() < 0.5) { const s = d + b.n(4), e = len * 0.95; b.line([[s, 3], [s + Math.cos(a) * e * 0.6, 3 + Math.sin(a) * e * 0.6], [s + Math.cos(a) * e, 5 + Math.sin(a) * e]], 0.8, fade(GREEN.ink, 0.7)); } // loose pen line
      }
    });
  }

  // Trunk and inner foliage: cooler, darker and narrower than the working branches, so those always read in front.
  paintHeart(g, b) {
    this.paintTrunk(g, b, 0, 130);
    const wide = h => 9 + 84 * Math.pow(clamp((432 - h) / 330, 0, 1), 0.92);
    b.shape([[-54, -104], [54, -104], [40, -210], [24, -320], [8, -410], [-8, -410], [-24, -320], [-40, -210]], 3, GREEN.navy);
    for (let h = 100; h < 424; h += lerp(21, 13, h / 424)) {
      const w = wide(h) * (1 + b.n(0.09)), n = Math.round(w / 3.1), len = lerp(39, 17, h / 424);
      for (const [cols, l, thick, lift] of [[[GREEN.ink, GREEN.navy], 1.12, 5.6, 0], [[GREEN.navy, GREEN.deep, GREEN.deep], 0.95, 5, 4], [[GREEN.deep, GREEN.pine, GREEN.pine], 0.72, 3.6, 9]]) {
        const order = Array.from({ length: n }, (_, q) => lerp(1, -1, q / (n - 1))).sort((p, q) => Math.abs(q) - Math.abs(p));
        for (const u of order) { const x = u * w * 0.8 + b.n(3), a = Math.PI / 2 - u * 0.98 + b.n(0.22), sc = 1 + 0.2 * Math.sin(u * 9 + h); b.needle(x, -h - lift - (1 - u * u) * 7 + b.n(3), a, len * l * sc, thick * b.between(0.8, 1.2), 3, b.pick(cols)); }
      }
      for (let q = 0; q < n * 0.55; q++) { const u = b.n(1) * 0.9 - 0.16; if (Math.abs(u) > 1) continue; b.needle(u * w * 0.82, -h - 10 + b.n(6), Math.PI / 2 - u * 0.95 + b.n(0.2), len * b.between(0.35, 0.6), 1.8, 2, u < 0.05 ? b.pick([GREEN.mid, GREEN.mid, GREEN.teal, GREEN.moss]) : b.pick([GREEN.pine, GREEN.mid, '#33535c'])); }
      for (let q = 0; q < 3; q++) { const u = b.n(0.85), x = u * w * 0.8, a = Math.PI / 2 - u * 0.95; b.line([[x, -h], [x + Math.cos(a) * len * 0.5, -h + Math.sin(a) * len * 0.5], [x + Math.cos(a) * len, -h + Math.sin(a) * len + 2]], 0.8, fade(GREEN.ink, 0.8)); }
    }
    // the trunk, glimpsed through the needles, so every bough can be seen to join it
    const tw = h => lerp(7, 1.6, (h - 110) / 300); b.shape([[-tw(110), -110], [tw(110), -110], [tw(260), -260], [tw(408), -408], [-tw(408), -408], [-tw(260), -260]], 0.6, INK.wood);
    for (let i = 0; i < 70; i++) { const h = b.between(112, 400), u = b.n(0.85); b.swipe(u * tw(h), -h, Math.PI / 2 + b.n(0.1), b.between(8, 18), tw(h) * 0.26, u < 0 ? b.pick([INK.woodLit, '#7a5840']) : INK.bark, 0.7); }
    for (let h = 404; h > 112; h -= 4.6) { const s = b.r() < 0.5 ? -1 : 1, gap = Math.sin(h * 0.075) > 0.1 ? 0.5 : 1; for (let q = 0; q < 3 * gap; q++) b.needle(s * b.between(5, 13), -h - 6 + b.n(3), Math.PI / 2 + s * b.between(0.1, 0.55), b.between(12, 21), 3.2, 2, b.pick([GREEN.deep, GREEN.pine, GREEN.pine, s < 0 ? GREEN.mid : GREEN.navy])); }
    for (let q = 0; q < 26; q++) b.needle(b.n(4), -402 - q, -Math.PI / 2 + b.n(1.0), b.between(9, 18), 2.4, 3, b.pick([GREEN.pine, GREEN.mid, GREEN.deep, GREEN.moss]));
    // a short thread of unlit lamps, the only decoration that is not the player's
    for (const [h, s] of [[160, 1], [232, -1], [300, 1], [356, -1]]) { const w = wide(h) * 0.72; for (let q = 0; q <= 7; q++) { const u = q / 7 * 2 - 1, x = u * w * s, y = -h + (1 - u * u) * 13 + u * 5; b.blob(x, y, 1.5, 1.9, q % 3 ? '#c99a4e' : INK.antique, 0.08); } }
  }
  paintTrunk(g, b, lo, hi) {
    const w = y => lerp(11.5, 7, y / 130) + (y < 40 ? (40 - y) * 0.05 : 0);
    b.shape([[-w(lo), -lo], [w(lo), -lo], [w(hi), -hi], [-w(hi), -hi]], 0.7, INK.wood);
    for (let i = 0; i < 46; i++) { const y = b.between(lo + 4, hi), u = b.n(0.92); b.swipe(u * w(y), -y, Math.PI / 2 + b.n(0.12), b.between(8, 20), b.between(1, 2.6), u < -0.2 ? b.pick([INK.woodLit, '#7a5840']) : u > 0.25 ? INK.bark : b.pick([INK.wood, '#6a4a38', INK.bark]), 0.75); }
  }
  paintStar(g, b) { // cut from gilt card, points not quite even
    const at = [24, 21, 23, 20, 23.5], P = [], I = []; for (let i = 0; i < 5; i++) { const t = -Math.PI / 2 + i * 1.2566 + (i === 2 ? 0.05 : i === 4 ? -0.05 : 0); P.push([Math.cos(t) * at[i], Math.sin(t) * at[i]]); I.push([Math.cos(t + 0.628) * 9.4, Math.sin(t + 0.628) * 9.4]); }
    b.shape(P.flatMap((p, i) => [p, I[i]]), 0.3, '#d59a43');
    P.forEach((p, i) => { const l = I[(i + 4) % 5], r = I[i]; g.fillStyle = i < 1 || i > 3 ? '#f0c878' : '#dba550'; g.beginPath(); g.moveTo(0, 0); g.lineTo(l[0], l[1]); g.lineTo(p[0], p[1]); g.fill(); g.fillStyle = i > 0 && i < 4 ? '#a96d2c' : '#c98b3b'; g.beginPath(); g.moveTo(0, 0); g.lineTo(r[0], r[1]); g.lineTo(p[0], p[1]); g.fill(); });
    for (let i = 0; i < 16; i++) { const t = b.r() * 6.283, q = b.between(2, 12); b.swipe(Math.cos(t) * q, Math.sin(t) * q, t, 7, 1.4, i % 2 ? '#fbe3a6' : '#a96d2c', 0.35); }
  }
  paintStand() { // the wooden cross is exactly as wide as the footprint the balance is judged against
    const half = this.cfg.stand.halfWidth;
    return new Sprite(half * 2 + 24, 56, half + 12, 48, this.res, 21, (g, b) => {
      b.shape([[-half, -9], [half, -9], [half, 1], [half - 11, 1], [half - 14, -3], [-half + 14, -3], [-half + 11, 1], [-half, 1]], 0.4, INK.wood);
      for (let i = 0; i < 16; i++) b.swipe(b.n(half - 8), -6.4 + b.n(1.6), b.n(0.04), 18, 1.1, i % 2 ? INK.woodLit : INK.bark, 0.6);
      b.shape([[-19, -42], [19, -42], [15, -7], [-15, -7]], 0.4, INK.wine);
      g.save(); g.beginPath(); g.moveTo(-19, -42); g.lineTo(19, -42); g.lineTo(15, -7); g.lineTo(-15, -7); g.clip();
      for (let i = 0; i < 14; i++) b.swipe(b.between(3, 19), -24 + b.n(15), 1.6, 20, 4, INK.wineDeep, 0.28); for (let i = 0; i < 8; i++) b.swipe(b.between(-15, -5), -24 + b.n(13), 1.5, 17, 3, INK.wineLit, 0.35);
      for (let i = -3; i <= 3; i++) { b.needle(i * 5.4, -17, -Math.PI / 2 - 0.5, 6, 2, 0, INK.antique); b.needle(i * 5.4, -17, -Math.PI / 2 + 0.5, 6, 2, 0, INK.antique); }
      g.restore();
      b.shape([[-20.5, -44], [20.5, -44], [20, -37.500], [-20, -37.5]], 0.3, INK.gold); b.swipe(-9, -41.4, 0, 16, 2, INK.antique, 0.9); b.shape([[-16.4, -12], [16.4, -12], [16, -8], [-16, -8]], 0.3, INK.gold);
    });
  }
}
