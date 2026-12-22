// Drawing only. Reads state, never changes it.
const INK = {
  cream: '#f3e7cd', creamDeep: '#e6d4b0', creamLight: '#fbf4e2', forest: '#1f4a39', deep: '#12312a', mid: '#2f6149', sage: '#a7b596', sageDeep: '#8fa283',
  burgundy: '#5e1b28', burgundyDeep: '#42101a', burgundyLit: '#7c2a37', gold: '#c1953a', goldLit: '#ecd08a', goldDeep: '#8a6420',
  red: '#b0453a', ice: '#b7d3d9', iceLit: '#e6f3f4', iceDeep: '#6f9aa6', wood: '#5b3a28', woodLit: '#85583b', ink: '#2b1a16'
};
const RISK = ['#5d9a57', '#dc9a2c', '#c5372b'];

class Art {
  constructor(cfg, structure) {
    this.cfg = cfg; this.view = null;
    const r = seeded(41);
    this.needles = structure.branches.map(b => { // each: reach, side of twig, length, angle, shade
      const out = [[], [], []];
      for (let d = 7; d < b.length + 1; d += 2.5) for (const k of [-1, 1]) {
        const u = d / b.length, len = lerp(20, 9, u) * (0.75 + r() * 0.5) * (0.85 + b.capacity / 600);
        out[Math.floor(r() * 3)].push([Math.min(d, b.length), k, len, lerp(1.0, 0.5, u) + (r() - 0.5) * 0.35]);
      }
      for (let i = -2; i <= 2; i++) out[1].push([b.length, i < 0 ? -1 : 1, 11 - Math.abs(i), Math.abs(i) * 0.24]);
      return out;
    });
  }

  layout(W, H, area) {
    const trayH = clamp((H - area.top - area.bottom) * 0.15, 84, 104), trayTop = H - area.bottom - trayH;
    const headH = clamp(H * 0.095, 58, 84), floorY = trayTop - 30, room = floorY - area.top - headH;
    const scale = Math.min(W / 392, room / 452, 1.7);
    this.view = { W, H, area, trayTop, trayH, floorY, headH, scale, ox: W / 2, zoom: 1, pan: 0, jolt: 0 };
    const trayW = Math.min(W, 520);
    this.view.trayX = (W - trayW) / 2; this.view.trayW = trayW;
    this.view.home = { x: this.view.trayX + 58 + area.left, y: trayTop + 16 };
    return this.view;
  }
  toWorld(x, y) { const v = this.view; return { x: (x - v.ox) / v.scale, y: (y - v.floorY) / v.scale }; }
  toScreen(x, y) { const v = this.view, k = v.scale * v.zoom; return { x: v.ox + v.pan + x * k, y: v.floorY + y * k }; }

  // ---- the room (own canvas, drawn on resize only)
  room(g) {
    const v = this.view, { W, H, floorY } = v, s = v.scale;
    g.fillStyle = INK.cream; g.fillRect(0, 0, W, H);
    const horizon = floorY - 34 * s;
    // a big paper disc behind the tree
    const cy = floorY - 235 * s;
    g.fillStyle = INK.creamLight; g.beginPath(); g.arc(v.ox, cy, 212 * s, 0, 7); g.fill();
    g.strokeStyle = INK.ice; g.lineWidth = 5 * s; g.beginPath(); g.arc(v.ox, cy, 200 * s, 0, 7); g.stroke();
    // atomic-age stars, printed slightly off register
    const r = seeded(7), step = 74;
    for (let y = v.area.top - 20, row = 0; y < horizon; y += step * 0.8, row++) for (let x = (row % 2) * step / 2 - 10; x < W + step; x += step) {
      const near = Math.hypot(x - v.ox, y - cy) < 222 * s; const big = r() > 0.55, a = r();
      if (near) continue;
      this.spark(g, x, y, big ? 11 : 6, big ? 8 : 4, a > 0.7 ? 'rgba(176,69,58,.30)' : a > 0.35 ? 'rgba(193,149,58,.42)' : 'rgba(111,154,166,.42)');
    }
    // floor
    g.fillStyle = INK.burgundyLit; g.fillRect(0, horizon, W, H - horizon);
    g.fillStyle = INK.creamLight; g.fillRect(0, horizon - 13 * s, W, 13 * s);
    g.fillStyle = 'rgba(43,26,22,.16)'; g.fillRect(0, horizon - 1.5, W, 1.5); g.fillRect(0, horizon - 13 * s, W, 1);
    g.strokeStyle = 'rgba(66,16,26,.55)'; g.lineWidth = 1.2; g.beginPath();
    for (let i = -9; i <= 9; i++) { g.moveTo(v.ox + i * 34 * s, horizon); g.lineTo(v.ox + i * 78 * s, v.trayTop + 40); }
    g.stroke();
    // the ornament carton
    const t = v.trayTop;
    g.fillStyle = 'rgba(30,6,12,.35)'; g.fillRect(0, t - 6, W, 6);
    g.fillStyle = INK.forest; g.fillRect(0, t, W, H - t);
    g.fillStyle = INK.deep; g.fillRect(0, t + v.trayH + 4, W, H - t - v.trayH - 4);
    g.fillStyle = INK.gold; g.fillRect(0, t, W, 2.5); g.fillRect(0, t + v.trayH + 2, W, 1.2);
    for (let x = v.ox % 46 - 23, i = 0; x < W + 20; x += 46, i++) this.spark(g, x, t + v.trayH + 26 + (i % 2) * 22, 8, 4, 'rgba(193,149,58,.35)');
    // cut-out window for the ornament in hand
    const wx = v.trayX + 12 + v.area.left, wy = t + 11, ww = 92, wh = v.trayH - 19;
    g.fillStyle = INK.creamDeep; this.box(g, wx, wy, ww, wh, 6); g.fill();
    g.fillStyle = INK.cream; this.box(g, wx + 2, wy + 5, ww - 4, wh - 7, 5); g.fill();
    g.strokeStyle = INK.gold; g.lineWidth = 1.5; this.box(g, wx, wy, ww, wh, 6); g.stroke();
    g.strokeStyle = INK.goldDeep; g.lineWidth = 2; g.beginPath(); g.moveTo(wx + 14, wy + 5); g.lineTo(wx + ww - 14, wy + 5); g.stroke();
  }
  spark(g, x, y, a, n, col) {
    g.strokeStyle = col; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, q = i % 2 ? 0.55 : 1; g.moveTo(x + Math.cos(t) * a * 0.22, y + Math.sin(t) * a * 0.22); g.lineTo(x + Math.cos(t) * a * q, y + Math.sin(t) * a * q); }
    g.stroke();
  }
  box(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---- everything that moves
  scene(g, game) {
    const v = this.view, bodies = game.bodies, s = game.structure, k = v.scale * v.zoom;
    g.clearRect(0, 0, v.W, v.H);
    g.save();
    g.beginPath(); g.rect(0, 0, v.W, v.trayTop - 3); g.clip();
    const j = v.jolt; g.translate(v.ox + v.pan + Math.sin(game.time * 71) * j, v.floorY + Math.cos(game.time * 59) * j * 0.6); g.scale(k, k);
    this.rug(g, bodies);
    this.backTiers(g, bodies);
    this.trunk(g, bodies);
    for (let i = s.branches.length - 1; i >= 0; i--) this.branch(g, game, i);
    this.topper(g, bodies, game.glow);
    for (const l of bodies.limbs) this.limb(g, l);
    const low = it => it.body.position.y > -30; // rubble never hides the balance gauge
    for (const it of bodies.items) if (it.state === 'falling' && low(it)) this.body(g, it);
    this.stand(g, game);
    for (const it of bodies.items) if (it.state === 'hung') this.hung(g, it, game);
    if (game.glow > 0) this.lights(g, game);
    if (game.drag) this.preview(g, game);
    for (const it of bodies.items) if (it.state === 'falling' && !low(it)) this.body(g, it);
    for (const h of bodies.shards) { g.globalAlpha = clamp(h.life * 2, 0, 1); g.fillStyle = h.r > 5 ? INK.iceLit : INK.iceDeep; g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(h.x + Math.cos(h.a + i * 2.2) * h.r, h.y + Math.sin(h.a + i * 2.2) * h.r * 0.8); g.fill(); }
    g.globalAlpha = 1;
    this.notes(g, game);
    g.restore();
    this.hand(g, game);
  }

  rug(g, bodies) {
    g.fillStyle = INK.burgundyDeep; g.beginPath(); g.ellipse(0, 6, 150, 15, 0, 0, 7); g.fill();
    g.strokeStyle = INK.gold; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, 5, 140, 12, 0, 0, 7); g.stroke();
    g.fillStyle = 'rgba(20,4,8,.4)'; g.beginPath(); g.ellipse(bodies.lean * 180, 5, 96, 8, 0, 0, 7); g.fill();
  }
  backTiers(g, bodies) { // the heart of the tree: paler, flatter, so branches and ornaments read in front of it
    const tiers = [[72, 205, 104], [150, 278, 88], [226, 344, 68], [296, 402, 46], [356, 434, 27]];
    tiers.forEach(([lo, hi, w], i) => {
      g.fillStyle = i % 2 ? INK.sage : INK.sageDeep; g.beginPath();
      const top = bodies.pose(0, -hi); g.moveTo(top.x, top.y);
      const n = 7;
      for (let q = 0; q <= n; q++) { const x = lerp(w, -w, q / n), p = bodies.pose(x, -lo - (1 - Math.abs(x) / w) * -5); if (!q) g.lineTo(p.x, p.y); else { const m = bodies.pose(x + w / n, -lo - 9); g.quadraticCurveTo(m.x, m.y, p.x, p.y); } }
      g.closePath(); g.fill();
    });
  }
  trunk(g, bodies) {
    const L = [], R = [];
    for (let y = 26; y <= 420; y += 30) { const w = lerp(9.5, 2, y / 420); L.push(bodies.pose(-w, -y)); R.push(bodies.pose(w, -y)); }
    g.fillStyle = INK.wood; g.beginPath(); for (const p of L) g.lineTo(p.x, p.y); for (const p of R.reverse()) g.lineTo(p.x, p.y); g.fill();
    g.strokeStyle = INK.woodLit; g.lineWidth = 2; g.beginPath(); for (let y = 30; y < 400; y += 30) { const p = bodies.pose(-lerp(5, 0.5, y / 420), -y); g.lineTo(p.x, p.y); } g.stroke();
  }

  spine(bodies, i, from, to, n) { const out = []; for (let q = 0; q <= n; q++) out.push(bodies.branchPoint(i, lerp(from, to, q / n))); return out; }
  taper(g, pts, w0, w1) {
    const n = pts.length, up = [], dn = [];
    for (let q = 0; q < n; q++) { const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = lerp(w0, w1, q / (n - 1)) / 2, nx = -(b.y - a.y) / l * w, ny = (b.x - a.x) / l * w; up.push([pts[q].x + nx, pts[q].y + ny]); dn.push([pts[q].x - nx, pts[q].y - ny]); }
    g.beginPath(); for (const p of up) g.lineTo(p[0], p[1]); for (const p of dn.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  }
  branch(g, game, i) {
    const b = game.structure.branches[i], bodies = game.bodies, thick = 3 + b.capacity / 13;
    const end = b.broken ? b.length * 0.16 : b.length, pts = this.spine(bodies, i, 0, end, b.broken ? 3 : 12);
    // soft shade on the foliage behind
    if (!b.broken) { g.strokeStyle = 'rgba(18,49,42,.20)'; g.lineWidth = 19; g.lineCap = 'round'; g.beginPath(); for (const p of pts) g.lineTo(p.x, p.y + 6); g.stroke(); }
    const at = d => { const f = clamp(d / end, 0, 1) * (pts.length - 1), q = Math.min(pts.length - 2, Math.floor(f)), t = f - q; const a = pts[q], z = pts[q + 1]; return [lerp(a.x, z.x, t), lerp(a.y, z.y, t), Math.atan2(z.y - a.y, z.x - a.x)]; };
    this.foliage(g, this.needles[i], at, b.side, end, false);
    g.fillStyle = INK.wood; this.taper(g, pts, thick, b.broken ? thick * 0.85 : 1.8);
    g.fillStyle = INK.woodLit; this.taper(g, pts.map(p => ({ x: p.x, y: p.y - thick * 0.14 })), thick * 0.3, 0.6);
    this.foliage(g, this.needles[i], at, b.side, end, true);
    if (b.broken) { const p = pts[pts.length - 1]; this.splinter(g, p.x, p.y, b.side, thick); }
    else if (b.cracking || game.structure.liveStress(b) > this.cfg.bands.critical) this.crack(g, game, i, thick);
  }
  foliage(g, sets, at, side, end, front) { // front pass: fewer, lighter needles over the wood
    g.lineCap = 'round';
    const col = front ? [INK.mid, INK.forest, '#3c7357'] : [INK.deep, INK.forest, INK.mid];
    for (let c = 0; c < 3; c++) {
      g.strokeStyle = col[c]; g.lineWidth = front ? 1.6 : 2.6; g.beginPath();
      const set = sets[c];
      for (let q = front ? 1 : 0; q < set.length; q += front ? 4 : 1) {
        const [d, k, len, ang] = set[q]; if (d > end) continue;
        const [x, y, a] = at(d), dir = a + k * ang * (side > 0 ? 1 : 1), l = front ? len * 0.6 : len;
        g.moveTo(x, y); g.lineTo(x + Math.cos(dir) * l, y + Math.sin(dir) * l + 1);
      }
      g.stroke();
    }
  }
  splinter(g, x, y, side, w) { g.fillStyle = '#d9b27c'; g.beginPath(); g.moveTo(x, y - w * 0.5); g.lineTo(x + side * 7, y - w * 0.2); g.lineTo(x + side * 2, y); g.lineTo(x + side * 9, y + w * 0.25); g.lineTo(x, y + w * 0.5); g.fill(); }
  crack(g, game, i, w) { // pale wood opening up near the trunk
    const b = game.structure.branches[i], a = game.bodies.branchPoint(i, b.length * 0.16), open = b.cracking ? b.cracking.t / b.cracking.of : 0;
    g.strokeStyle = '#f0cf98'; g.lineWidth = 1.4 + open * 3; g.beginPath(); g.moveTo(a.x - 2, a.y - w * 0.55); g.lineTo(a.x + 2.5, a.y - w * 0.1); g.lineTo(a.x - 1.5, a.y + w * (0.15 + open * 0.5)); g.stroke();
  }
  limb(g, l) {
    const p = l.body.position; g.save(); g.translate(p.x, p.y); g.rotate(l.body.angle);
    const b = this.cfg.branches[l.index], from = l.len * 0.19;
    const at = d => [clamp(d - from, 0, l.len) - l.len / 2, 0, 0];
    this.foliage(g, this.needles[l.index], at, 1, 999, false);
    g.fillStyle = INK.wood; this.taper(g, [{ x: -l.len / 2, y: 0 }, { x: 0, y: 1 }, { x: l.len / 2, y: 0 }], 3 + b.capacity / 13, 1.8);
    this.splinter(g, -l.len / 2, 0, -1, 3 + b.capacity / 13);
    g.restore();
  }

  stand(g, game) { // the feet are the support footprint; the brass pointer is the centre of mass
    const S = this.cfg.stand, zoom = 2.05, half = S.halfWidth * zoom;
    g.fillStyle = INK.goldDeep; g.beginPath(); g.moveTo(-15, -40); g.lineTo(15, -40); g.lineTo(11, -20); g.lineTo(-11, -20); g.fill();
    g.fillStyle = INK.gold; g.fillRect(-17, -43, 34, 6);
    g.fillStyle = INK.goldLit; g.fillRect(-15, -42, 12, 1.6);
    g.fillStyle = INK.burgundyDeep; g.beginPath(); g.moveTo(-half - 9, 2); g.lineTo(-half + 7, -22); g.lineTo(half - 7, -22); g.lineTo(half + 9, 2); g.fill();
    const y = -18, h = 12;
    const zone = (a, b, c) => { g.fillStyle = c; g.fillRect(a * half, y, (b - a) * half, h); };
    const T = this.cfg.balanceBands;
    zone(-1, 1, RISK[2]); zone(-T.critical, T.critical, INK.goldLit); zone(-T.risky, T.risky, INK.cream);
    g.fillStyle = INK.ink; for (let q = -4; q <= 4; q++) g.fillRect(q * half / 4 - 0.4, y + h - (q % 4 ? 3 : 6), 0.9, q % 4 ? 3 : 6);
    const mark = (x, col, line) => { x = clamp(x * zoom, -half - 8, half + 8); g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x - 7, y - 9); g.lineTo(x + 7, y - 9); g.closePath(); if (line) { g.strokeStyle = col; g.lineWidth = 1.8; g.stroke(); } else { g.fillStyle = col; g.fill(); g.strokeStyle = INK.creamLight; g.lineWidth = 0.9; g.stroke(); } };
    const f = game.drag && game.drag.spot ? game.drag.spot.f : null;
    if (f) mark(f.balance.comX, RISK[f.balanceBand], true);
    mark(game.pointer, INK.ink, false);
  }
  topper(g, bodies, glow) {
    const p = bodies.pose(0, -this.cfg.topperHeight + 4), a = Math.atan2(p.x, -p.y);
    g.save(); g.translate(p.x, p.y); g.rotate(a * 1.6);
    if (glow > 0) { const h = g.createRadialGradient(0, 0, 4, 0, 0, 60); h.addColorStop(0, `rgba(255,226,140,${0.65 * glow})`); h.addColorStop(1, 'rgba(255,226,140,0)'); g.fillStyle = h; g.fillRect(-60, -60, 120, 120); }
    for (let i = 0; i < 12; i++) { const t = i / 12 * 6.2832 - Math.PI / 2, l = i % 3 === 0 ? 23 : i % 3 === 1 ? 13 : 11, w = i % 3 === 0 ? 0.17 : 0.13; g.fillStyle = i % 3 === 0 ? INK.gold : INK.goldDeep; g.beginPath(); g.moveTo(Math.cos(t) * l, Math.sin(t) * l); g.lineTo(Math.cos(t + w * 3) * 5, Math.sin(t + w * 3) * 5); g.lineTo(Math.cos(t - w * 3) * 5, Math.sin(t - w * 3) * 5); g.fill(); if (i % 3 === 0) { g.fillStyle = INK.goldLit; g.beginPath(); g.moveTo(Math.cos(t) * l, Math.sin(t) * l); g.lineTo(Math.cos(t + w * 3) * 5, Math.sin(t + w * 3) * 5); g.lineTo(0, 0); g.fill(); } }
    g.fillStyle = INK.burgundy; g.beginPath(); g.arc(0, 0, 4.6, 0, 7); g.fill(); g.fillStyle = INK.creamLight; g.beginPath(); g.arc(-1.4, -1.4, 1.4, 0, 7); g.fill();
    g.restore();
  }
  lights(g, game) {
    game.structure.branches.forEach((b, i) => { if (b.broken) return; for (let d = 14, q = 0; d < b.length; d += 17, q++) { const on = clamp(game.glow * 3 - (b.height / 200) - q * 0.06, 0, 1); if (!on) continue; const p = game.bodies.branchPoint(i, d); g.globalAlpha = on * 0.35; g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(p.x, p.y - 2, 7, 0, 7); g.fill(); g.globalAlpha = on; g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(p.x, p.y - 2, 2.2, 0, 7); g.fill(); } });
    g.globalAlpha = 1;
  }

  hung(g, it) {
    const a = it.hook, o = this.cfg.ornaments[it.type], p = it.body.position, t = it.body.angle;
    const tx = p.x + Math.sin(t) * o.height / 2, ty = p.y - Math.cos(t) * o.height / 2;
    g.fillStyle = 'rgba(18,49,42,.22)'; g.beginPath(); g.ellipse(p.x + 5, p.y + 6, o.halfW, o.height * 0.42, t, 0, 7); g.fill();
    g.strokeStyle = INK.goldLit; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a.x, a.y - 2); g.lineTo(tx, ty + 1); g.stroke();
    this.body(g, it);
  }
  body(g, it) { const p = it.body.position, o = this.cfg.ornaments[it.type]; g.save(); g.translate(p.x, p.y); g.rotate(it.body.angle); g.translate(0, -o.height / 2); this.ornament(g, it.type); g.restore(); }

  // Drawn from the hook down. Four silhouettes, four materials.
  ornament(g, type) {
    const cap = w => { g.fillStyle = INK.gold; g.fillRect(-w, 0.5, w * 2, 5); g.fillStyle = INK.goldLit; g.fillRect(-w * 0.55, 0.5, w * 0.5, 5); };
    if (type === 'heavy') { // cast metal, banded, matt burgundy: looks like it could dent a floor
      const r = 18, y = 22; cap(5);
      const m = g.createRadialGradient(-6, y - 8, 2, 0, y, r); m.addColorStop(0, '#b65a5f'); m.addColorStop(0.35, '#84303b'); m.addColorStop(0.8, '#4c121d'); m.addColorStop(1, '#6d2632');
      g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(0, y, r, 0, 7); g.clip();
      const b = g.createLinearGradient(-r, 0, r, 0); b.addColorStop(0, INK.goldDeep); b.addColorStop(0.32, INK.goldLit); b.addColorStop(0.6, INK.gold); b.addColorStop(1, '#6b4c16');
      g.strokeStyle = b; g.lineWidth = 6; g.beginPath(); g.ellipse(0, y - 3, r + 1, 5, 0, 0, Math.PI); g.stroke();
      g.strokeStyle = 'rgba(43,16,20,.55)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, y - 6, r + 1, 5, 0, 0, Math.PI); g.stroke(); g.beginPath(); g.ellipse(0, y, r + 1, 5, 0, 0, Math.PI); g.stroke();
      g.fillStyle = INK.burgundyDeep; for (let i = -2; i <= 2; i++) { const x = i * 6.6; g.beginPath(); g.arc(x, y - 3 + 5 * Math.sqrt(1 - (x / (r + 1)) ** 2), 1.3, 0, 7); g.fill(); }
      g.restore();
      g.fillStyle = 'rgba(255,235,215,.5)'; g.beginPath(); g.ellipse(-7, y - 10, 4.2, 2.3, -0.7, 0, 7); g.fill();
    } else if (type === 'glass') { // thin blown glass with a pressed reflector
      const r = 13, y = 17; cap(3.6);
      const m = g.createRadialGradient(-4, y - 5, 1, 0, y, r); m.addColorStop(0, '#f4fbfb'); m.addColorStop(0.45, INK.ice); m.addColorStop(0.85, '#7fabb7'); m.addColorStop(1, '#d3e8eb');
      g.globalAlpha *= 0.94; g.fillStyle = m; g.beginPath(); g.arc(0, y, r, 0, 7); g.fill();
      g.fillStyle = '#4d7986'; g.beginPath(); g.arc(1, y + 1, 6.4, 0, 7); g.fill();
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? INK.iceLit : '#8fb8c2'; g.beginPath(); const t = i / 10 * 6.283; g.moveTo(1, y + 1); g.arc(1, y + 1, 6, t, t + 0.628); g.fill(); }
      g.fillStyle = INK.red; g.beginPath(); g.arc(1, y + 1, 1.7, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.arc(0, y, r - 2.8, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
    } else if (type === 'long') { // turned ceramic drop
      cap(3.2);
      const m = g.createLinearGradient(-9, 0, 9, 0); m.addColorStop(0, '#d9c49b'); m.addColorStop(0.35, '#fff8e6'); m.addColorStop(0.7, '#ecdcb8'); m.addColorStop(1, '#a98f62');
      const path = () => { g.beginPath(); g.moveTo(-3, 5); g.bezierCurveTo(-9, 8, -10.5, 16, -8, 21); g.bezierCurveTo(-5.5, 24, -5.5, 25, -6.5, 28); g.bezierCurveTo(-7, 38, -2.5, 48, 0, 56); g.bezierCurveTo(2.5, 48, 7, 38, 6.5, 28); g.bezierCurveTo(5.5, 25, 5.5, 24, 8, 21); g.bezierCurveTo(10.5, 16, 9, 8, 3, 5); g.closePath(); };
      g.fillStyle = m; path(); g.fill(); g.save(); path(); g.clip();
      g.strokeStyle = INK.red; g.lineWidth = 3.4; g.beginPath(); g.ellipse(0, 12, 11, 2.6, 0, 0, Math.PI); g.stroke(); g.lineWidth = 2; g.beginPath(); g.ellipse(0, 17.5, 11, 2.4, 0, 0, Math.PI); g.stroke();
      g.strokeStyle = INK.forest; g.lineWidth = 2.6; g.beginPath(); g.ellipse(0, 31, 9, 2, 0, 0, Math.PI); g.stroke(); g.strokeStyle = INK.gold; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, 37, 8, 1.6, 0, 0, Math.PI); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(106,82,45,.55)'; g.lineWidth = 0.8; path(); g.stroke();
    } else { // feather
      g.strokeStyle = INK.goldDeep; g.lineWidth = 1.6; g.lineCap = 'round';
      const quill = t => [Math.sin(t * 2.4) * 3.2, t * 38];
      for (const k of [-1, 1]) {
        g.fillStyle = k < 0 ? '#e9c46c' : '#cf9f43'; g.beginPath(); g.moveTo(0, 6);
        for (let i = 1; i <= 9; i++) { const t = 0.14 + i / 9 * 0.86, [x, y] = quill(t), w = Math.sin(Math.min(1, (t - 0.1) * 1.12) * Math.PI) * 8.2; g.lineTo(x + k * w, y + 1.5); if (i < 9) g.lineTo(x + k * w * 0.78, y + 0.6); }
        const e = quill(1); g.lineTo(e[0], e[1]); for (let i = 8; i >= 0; i--) { const q = quill(i / 8); g.lineTo(q[0], q[1]); } g.fill();
      }
      g.strokeStyle = INK.creamLight; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 8; i++) { const q = quill(i / 8 * 0.95); g.lineTo(q[0], q[1]); } g.stroke();
      g.strokeStyle = 'rgba(94,27,40,.6)'; g.lineWidth = 0.7; g.beginPath(); for (let i = 2; i < 8; i++) { const [x, y] = quill(i / 9), w = 5.5; g.moveTo(x, y); g.lineTo(x - w, y + 4); g.moveTo(x, y); g.lineTo(x + w, y + 4); } g.stroke();
    }
  }

  // ---- dragging: open hooks, then the chosen one with its branch lit in the risk colour
  preview(g, game) {
    const d = game.drag, st = game.structure;
    st.branches.forEach((b, i) => {
      if (b.broken) return;
      for (let q = 0; q < b.slots; q++) {
        if (!d.open[i][q]) continue;
        const p = game.bodies.branchPoint(i, b.reach[q]); g.fillStyle = INK.creamLight; g.strokeStyle = INK.deep; g.lineWidth = 1.4; g.beginPath(); g.arc(p.x, p.y, 3.4, 0, 7); g.fill(); g.stroke();
      }
    });
    if (!d.spot) return;
    const { i, slot, f } = d.spot, b = st.branches[i], col = RISK[f.band], shown = Math.min(f.stress, this.cfg.bands.critical + 0.04);
    // where the branch will come to rest. Past 90% it always draws the same: red means "work it out yourself".
    const ghost = []; for (let q = 0; q <= 14; q++) { const w = st.point(b, b.length * q / 14, shown); ghost.push(game.bodies.pose(w.x, w.y)); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(251,244,226,.9)'; g.lineWidth = 7; g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke();
    g.strokeStyle = RISK[f.branchBand]; g.lineWidth = 4; g.setLineDash(f.branchBand === 2 ? [3, 6] : f.branchBand === 1 ? [10, 6] : []); g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke(); g.setLineDash([]);
    const w = st.point(b, b.reach[slot], shown), p = game.bodies.pose(w.x, w.y);
    g.save(); g.translate(p.x, p.y + 3); g.rotate(Math.sin(game.time * 5) * 0.05 + (f.band === 2 ? Math.sin(game.time * 38) * 0.05 : 0)); this.ornament(g, d.type); g.restore();
    // load ring
    g.lineWidth = 8; g.strokeStyle = INK.creamLight; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.stroke();
    g.lineWidth = 4.5; g.strokeStyle = 'rgba(43,26,22,.18)'; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(p.x, p.y, 10, -Math.PI / 2, -Math.PI / 2 + 6.283 * (f.band === 2 ? 1 : clamp(Math.max(f.stress, f.balance.ratio), 0.06, 0.9))); g.stroke();
    if (f.band === 2) { g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fill(); g.fillStyle = INK.creamLight; g.fillRect(p.x - 1.2, p.y - 4.5, 2.4, 5.5); g.fillRect(p.x - 1.2, p.y + 2.4, 2.4, 2.2); }
  }
  hand(g, game) { // the ornament waiting in the carton, or under the finger
    const v = this.view, type = game.current; if (!type) return;
    const d = game.drag, o = this.cfg.ornaments[type];
    if (d) {
      if (d.spot) return;
      g.save(); g.translate(d.x, d.y); g.rotate(d.swing); g.scale(v.scale, v.scale); g.fillStyle = 'rgba(18,49,42,.18)'; g.beginPath(); g.ellipse(6, o.height * 0.6 + 6, o.halfW, o.height * 0.4, 0, 0, 7); g.fill(); this.ornament(g, type); g.restore();
      return;
    }
    const h = game.home, fit = Math.min(1.15, (v.trayH - 38) / o.height), k = lerp(fit, v.scale, h.t);
    g.save(); g.translate(h.x, h.y + (1 - game.arrive) * -14); g.globalAlpha = clamp(game.arrive * 1.5, 0, 1); g.rotate(Math.sin(game.time * 2.1) * 0.05 + game.homeSwing); g.scale(k, k);
    g.strokeStyle = INK.goldDeep; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 2); g.stroke();
    this.ornament(g, type); g.restore(); g.globalAlpha = 1;
    if (game.demo > 0) this.demo(g, game, type);
  }
  demo(g, game, type) { // first run only: the ornament shows the gesture itself
    const v = this.view, u = (game.demo % 2.6) / 2.6, t = clamp((u - 0.12) / 0.55, 0, 1), e = t * t * (3 - 2 * t);
    const to = game.bodies.branchPoint(3, 52), q = this.toScreen(to.x, to.y), h = v.home, mx = (h.x + q.x) / 2 - 60, my = (h.y + q.y) / 2;
    const at = s => [(1 - s) * (1 - s) * h.x + 2 * (1 - s) * s * mx + s * s * q.x, (1 - s) * (1 - s) * h.y + 2 * (1 - s) * s * my + s * s * q.y];
    g.strokeStyle = INK.burgundy; g.globalAlpha = 0.5; g.lineWidth = 2.2; g.lineCap = 'round'; g.setLineDash([1, 8]); g.beginPath(); for (let i = 0; i <= 20; i++) { const p = at(i / 20); g.lineTo(p[0], p[1]); } g.stroke(); g.setLineDash([]);
    const p = at(e), fade = u > 0.85 ? (1 - u) / 0.15 : 1, k = v.scale;
    g.globalAlpha = 0.85 * fade; g.save(); g.translate(p[0], p[1]); g.scale(k, k); this.ornament(g, type); g.restore();
    g.fillStyle = 'rgba(94,27,40,.28)'; g.strokeStyle = INK.burgundy; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1] + 44 * k, (t > 0 && t < 1 ? 12 : 16), 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  notes(g, game) {
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const n of game.notes) {
      const a = clamp((n.life - n.age) * 3, 0, 1), up = 26 * (1 - Math.pow(1 - clamp(n.age / 0.5, 0, 1), 3));
      g.globalAlpha = a; g.font = `${n.size || 19}px "Bebas Neue", Impact, sans-serif`; const half = this.view.W / 2 / (this.view.scale * this.view.zoom), w = g.measureText(n.text).width / 2 + 8, x = clamp(n.x, -half + w, half - w);
      g.strokeStyle = INK.creamLight; g.lineWidth = 5; g.strokeText(n.text, x, n.y - up); g.fillStyle = n.color; g.fillText(n.text, x, n.y - up);
    }
    g.globalAlpha = 1;
  }
}
