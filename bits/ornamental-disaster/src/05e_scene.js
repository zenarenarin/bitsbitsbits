// Puts the picture together, back to front: room, tree shadow, tree, ornaments, foreground, hand.
// Reads the run, never changes it. Its own state (this.held, this.flecks, this.look) is only ever seen, never played with.
class Art {
  constructor(cfg, structure) { this.cfg = cfg; this.proto = structure; this.view = null; this.key = ''; this.deals = 0; this.look = new WeakMap(); this.flecks = []; this.held = 0; this.last = 0; this.lag = 16; this.beat = 0; this.calm = 0; this.fine = 0; this.r = seeded(9); }

  layout(W, H, area, dpr) {
    const wide = W >= 620, tall = H - area.top - area.bottom, trayH = clamp(tall * 0.16, 104, 112), foot = wide ? Math.max(area.bottom, 18) : area.bottom, trayTop = H - foot - trayH;
    const side = W >= 700 && tall < 560, headH = side ? 6 : tall > 620 ? 84 : 72, floorY = trayTop - 26, room = floorY - area.top - headH;
    const scale = Math.min(W / 392, room / 460, 1.7), trayW = wide ? 560 : W, trayX = (W - trayW) / 2;
    this.view = { W, H, area, wide, side, trayTop, trayH, trayX, trayW, gaugeH: 34, floorY, headH, scale, ox: W / 2, zoom: 1, pan: 0, jolt: 0, pad: 20 };
    this.view.home = { x: trayX + this.view.pad + 30, y: trayTop + this.view.gaugeH };
    this.paint(Math.min(2, dpr || 1)); return this.view;
  }
  paint(dpr) { // sprites are only repainted when their size on screen changes
    const v = this.view, far = 0.62, res = v.scale * dpr, key = [v.W, v.H, v.scale, v.trayH, dpr].join();
    if (key === this.key) return; this.key = key; this.dpr = dpr; this.pose = null;
    if (this.res !== res) { this.res = res; this.tree = new TreePaint(this.cfg, this.proto, res); this.painted = {}; for (const t in LOOKS) this.painted[t] = LOOKS[t].map((k, i) => { const o = this.cfg.ornaments[t]; return new Sprite(o.halfW * 2 + 10, o.height + 10, o.halfW + 5, 4, Math.max(v.scale, 1.2) * dpr * 1.1, 300 + i, (g, b) => PAINT[t](g, b, k)); }); }
    const pan = Math.min(v.W * 0.34, v.scale * 134), reach = { x: Math.ceil((v.W / 2 + pan + 14) / v.scale / far), top: Math.ceil((v.floorY + 14) / v.scale / far), bottom: Math.ceil(((v.wide ? v.H : v.trayTop + 6) - v.floorY + 14) / v.scale / far) };
    this.room = new RoomPaint(reach, Math.min(res, Math.sqrt(6.5e6 / (reach.x * 2 * (reach.top + reach.bottom)))));
    this.lid = paintLid(v.W, v.H - v.trayTop + 14, dpr, v); this.sprig = this.paintSprig(dpr); this.shown = null;
  }
  paintSprig(dpr) { return new Sprite(96, 40, 8, 28, dpr, 63, (g, b) => { b.line([[-6, 6], [30, -2], [66, -9]], 2.4, INK.wood); for (let d = 66; d > -6; d -= 3) for (let q = 0; q < 3; q++) b.needle(d, 5 - d * 0.21, -0.2 + b.n(1) , b.between(9, 19) * (1 - d / 150), 2.4, 1.5, b.pick([GREEN.ink, GREEN.deep, GREEN.pine, GREEN.mid])); for (const [x, y] of [[8, -1], [15, 3], [14, -6]]) { b.blob(x, y, 3.6, 3.6, '#a5432f'); b.blob(x - 1, y - 1.2, 1, 0.9, '#f0b58c'); } }); }

  toWorld(x, y) { const v = this.view; return { x: (x - v.ox) / v.scale, y: (y - v.floorY) / v.scale }; }
  toScreen(x, y) { const v = this.view, k = v.scale * v.zoom; return { x: v.ox + v.pan + x * k, y: v.floorY + y * k }; }
  stage(g, game) { const v = this.view, k = v.scale * v.zoom, j = v.jolt; g.translate(v.ox + v.pan + Math.sin(game.time * 71) * j, v.floorY + Math.cos(game.time * 59) * j * 0.6); g.scale(k, k); }

  // ---- the room, on its own canvas: redrawn only while the view pulls back or shakes
  backdrop(g, game) {
    const v = this.view, now = [v.zoom.toFixed(4), v.pan.toFixed(1), v.jolt > 0.05 ? game.time : 0, this.key].join(); if (now === this.shown) return; this.shown = now;
    g.save(); this.stage(g, game || { time: 0 }); this.room.sprite.draw(g, 0, 0); g.restore();
    g.drawImage(this.lid.c, 0, v.trayTop - 14, v.W, v.H - v.trayTop + 14);
  }

  dealt() { this.deals++; }
  kind(type, item) { const n = item ? this.look.get(item) || 0 : this.deals; return (n * 7 + (n >> 2)) % LOOKS[type].length; }
  hung(item) { this.look.set(item, this.deals); }
  shed(bodies, i, n) { // needles knocked loose where a bough gives way
    const b = this.proto.branches[i]; for (let q = 0; q < n; q++) { const u = 0.1 + this.r() * this.r() * 0.9, p = bodies.branchPoint(i, b.length * u); this.flecks.push({ x: p.x, y: p.y + this.r() * 14, vx: (this.r() - 0.4) * 1.5 * b.side, vy: this.r() * -1.2, a: this.r() * 6, w: (this.r() - 0.5) * 0.3, l: 5 + this.r() * 7, c: q % 5 ? [GREEN.pine, GREEN.mid, GREEN.moss][q % 3] : INK.woodLit, life: 1.5 + this.r() * 0.6 }); }
  }
  tick(game) {
    const t = performance.now(); this.lag = lerp(this.lag, clamp(t - this.beat, 4, 80), 0.12); this.beat = t;
    const dt = clamp(game.time - this.last, 0, 0.05); this.last = game.time;
    this.held = lerp(this.held, game.drag ? 1 : 0, 1 - Math.exp(-dt * 16));
    for (const f of this.flecks) { f.vy = Math.min(2.6, f.vy + 6 * dt); f.vx *= 0.985; if (f.y < -1) { f.x += f.vx * dt * 60; f.y = Math.min(-1, f.y + f.vy * dt * 60); f.a += f.w * dt * 60; } f.life -= dt; } this.flecks = this.flecks.filter(f => f.life > 0);
  }

  scene(g, game) {
    const v = this.view, bodies = game.bodies, s = game.structure; this.tick(game);
    g.clearRect(0, 0, v.W, v.H); g.save(); g.beginPath(); g.rect(0, 0, v.W, v.trayTop); if (v.wide) { g.rect(0, v.trayTop, v.trayX, v.H); g.rect(v.trayX + v.trayW, v.trayTop, v.W, v.H); } g.clip(); this.stage(g, game);
    if (this.still(game)) { const k = v.scale * this.fine; g.drawImage(this.layer, -v.ox / v.scale, -v.floorY / v.scale, this.layer.width / k, this.layer.height / k); } else this.growing(g, game);
    for (const l of bodies.limbs) this.limb(g, l);
    const low = it => it.body.position.y > -30;
    for (const it of bodies.items) if (it.state === 'falling' && low(it)) this.body(g, it);
    this.tree.stand.draw(g, 0, 0);
    for (const it of bodies.items) if (it.state === 'hung') this.hook(g, it);
    if (game.glow > 0) this.lamps(g, game);
    if (game.drag) this.preview(g, game);
    for (const it of bodies.items) if (it.state === 'falling' && !low(it)) this.body(g, it);
    for (const h of bodies.shards) { g.globalAlpha = clamp(h.life * 2, 0, 1); g.fillStyle = h.r > 5 ? '#eef4ea' : '#86a9ab'; g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(h.x + Math.cos(h.a + i * 2.2) * h.r, h.y + Math.sin(h.a + i * 2.2) * h.r * 0.8); g.fill(); }
    g.lineCap = 'round'; g.lineWidth = 1.5; for (const f of this.flecks) { g.globalAlpha = clamp(f.life * 2.5, 0, 1); g.strokeStyle = f.c; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + Math.cos(f.a) * f.l, Math.min(-0.5, f.y + Math.sin(f.a) * f.l)); g.stroke(); }
    g.globalAlpha = 1; this.notes(g, game); g.restore();
    if (!v.wide) { this.sprig.draw(g, -4, v.trayTop - 4); g.save(); g.translate(v.W + 4, v.trayTop - 4); g.scale(-1, 1); this.sprig.draw(g, 0, 0); g.restore(); }
    this.hand(g, game);
  }

  // ---- tree
  growing(g, game) { this.shadow(g, game); this.heart(g, game.bodies); this.star(g, game.bodies, game.glow); for (let i = game.structure.branches.length - 1; i >= 0; i--) this.branch(g, game, i); }
  // Bending the whole tree is the dear part of a frame, and most of the time it hardly stirs. Keep the last painting of it,
  // and make a new one once any bough, hook or colour has shifted by more than a quarter of a unit. False while it falls.
  // On a phone that cannot keep up, paintings made mid-swing are coarser, and a sharp one follows as soon as it settles.
  still(game) {
    const v = this.view, { bodies, structure: s } = game; if (v.zoom < 0.999 || bodies.falling || typeof OffscreenCanvas === 'undefined') { this.pose = null; return false; }
    const now = [bodies.pose(0, -430).x, game.glow * 12]; s.branches.forEach((b, i) => { const p = bodies.branchPoint(i, b.length), m = bodies.branchPoint(i, b.length / 2), hot = Math.max(0, s.liveStress(b) - this.cfg.bands.significant); now.push(p.x, p.y, m.y, b.broken ? 99 : hot * 12, b.cracking ? b.cracking.t * 40 : 0); });
    for (const it of bodies.items) if (it.state === 'hung') now.push(it.body.position.x / 3, it.body.position.y / 3); // only their shadows are in here
    const moved = !this.pose || this.pose.length !== now.length || now.some((x, i) => Math.abs(x - this.pose[i]) > 0.25); this.calm = moved ? 0 : this.calm + 1;
    if (moved || (this.fine < this.dpr && this.calm > 6)) {
      const busy = moved && this.pose && this.lag > 24, d = this.fine = busy ? Math.min(this.dpr, 1.1) : this.dpr; this.pose = now; const w = Math.ceil(v.W * d), h = Math.ceil((v.floorY + 24) * d); if (!this.layer) this.layer = new OffscreenCanvas(w, h); if (this.layer.width !== w || this.layer.height !== h) { this.layer.width = w; this.layer.height = h; }
      const g = this.layer.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(d * v.scale, 0, 0, d * v.scale, d * v.ox, d * v.floorY); this.growing(g, game);
    }
    return true;
  }
  points(bodies, i, xs) { return xs.map(x => bodies.branchPoint(i, x)); }
  down(bodies, h) { const a = bodies.pose(0, -h - 1), b = bodies.pose(0, -h + 1), l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; }
  // what the sun throws on the wall behind: one silhouette taken from the same points, so it sways, sags and falls with the tree
  shadow(g, game) {
    const { bodies, structure: s } = game, up = 1 - clamp((Math.abs(bodies.lean) - 0.5) / 0.6, 0, 1); if (!up) return;
    const blob = pts => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }); if (a < 0) pts.reverse(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); };
    g.save(); g.translate(30, 17); g.fillStyle = fade('#7d4f4a', 0.26 * up); g.beginPath();
    const L = [], R = []; for (let h = 92; h <= 440; h += 12) { const w = (9 + 80 * clamp((432 - h) / 330, 0, 1)) * (h / 12 % 2 ? 0.86 : 1.06); L.push(bodies.pose(-w, -h)); R.push(bodies.pose(w, -h)); } blob(L.concat(R.reverse()));
    s.branches.forEach((b, i) => { if (b.broken) return; const T = [], B = []; for (let q = 0; q <= 11; q++) { const p = bodies.branchPoint(i, b.length * q / 11 + 3), u = q / 11; T.push({ x: p.x, y: p.y - 7 * (1 - u * u) }); B.push({ x: p.x, y: p.y + 30 * Math.pow(1 - u * u, 0.7) * (q % 2 ? 1.1 : 0.82) + 0.5 }); } blob(T.concat(B.reverse())); });
    for (const it of bodies.items) if (it.state === 'hung') { const p = it.body.position, o = this.cfg.ornaments[it.type]; g.moveTo(p.x + o.halfW, p.y); g.ellipse(p.x, p.y, o.halfW, o.height * 0.46, 0, 0, 6.283); }
    g.fill(); g.restore();
  }
  heart(g, bodies) { // the dark middle, bent up the trunk in short lengths, each half on its own so a felled tree lies flat
    const s = this.tree.heart, cuts = this.tree.cuts, W = 150, more = 0.7;
    for (let q = 0; q < cuts.length - 1; q++) {
      const y0 = cuts[q], y1 = cuts[q + 1], P = bodies.pose(0, y0), Q = bodies.pose(0, y1), dy = y0 - y1, ym = (y0 + y1) / 2, C = bodies.pose(0, ym), [from, to] = this.tree.heartCols[q];
      for (const k of [-1, 1]) {
        const E = bodies.pose(k * W, ym), l = k < 0 ? from : -more, w = (k < 0 ? 0 : to) - l; g.save(); g.transform((E.x - C.x) / W * k, (E.y - C.y) / W * k, (P.x - Q.x) / dy, (P.y - Q.y) / dy, Q.x, Q.y);
        g.drawImage(s.c, (l + s.ox) * s.res, (y1 + s.oy) * s.res, w * s.res, (dy + more) * s.res, l, 0, w, dy + more); g.restore();
      }
    }
  }
  taper(g, pts, w0, w1) {
    const n = pts.length, up = [], dn = [];
    for (let q = 0; q < n; q++) { const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = lerp(w0, w1, q / (n - 1)) / 2, nx = -(b.y - a.y) / l * w, ny = (b.x - a.x) / l * w; up.push([pts[q].x + nx, pts[q].y + ny]); dn.push([pts[q].x - nx, pts[q].y - ny]); }
    g.beginPath(); for (const p of up) g.lineTo(p[0], p[1]); for (const p of dn.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  }
  branch(g, game, i) {
    const b = game.structure.branches[i], { bodies } = game, thick = 3.4 + b.capacity / 13, S = this.tree.boughs[i], end = b.broken ? b.length * 0.16 : b.length;
    const wood = []; for (let q = 0; q <= 10; q++) wood.push(bodies.branchPoint(i, end * q / 10));
    // the nearer it is to failing, the redder the wood: the same live stress that breaks it
    const heat = b.broken ? 0 : clamp((game.structure.liveStress(b) - this.cfg.bands.significant) / (this.cfg.bands.fail - this.cfg.bands.significant), 0, 1);
    const down = this.down(bodies, b.height), pts = b.broken ? null : this.points(bodies, i, S.xs);
    if (pts) S.back.bend(g, pts, S.xs, down, S.backRows);
    g.fillStyle = INK.bark; this.taper(g, wood, thick + 1.6, b.broken ? thick : 2.6); g.beginPath(); g.arc(wood[0].x, wood[0].y, thick * 0.62, 0, 7); g.fill();
    g.fillStyle = mix(INK.wood, '#b0412c', heat * 0.85); this.taper(g, wood, thick, b.broken ? thick * 0.9 : 1.8);
    g.fillStyle = mix(INK.woodLit, '#e58a5e', heat); this.taper(g, wood.map(p => ({ x: p.x, y: p.y - thick * 0.2 })), thick * 0.34, 0.7);
    if (pts) S.front.bend(g, pts, S.xs, down, S.frontRows);
    if (b.broken) { const p = wood[10]; this.splinter(g, p.x, p.y, b.side, thick); }
    else if (heat > 0.15) this.strain(g, game, i, thick, heat);
  }
  strain(g, game, i, w, heat) { // pale fibres opening along the top of the wood, then the crack itself
    const b = game.structure.branches[i], open = b.cracking ? b.cracking.t / b.cracking.of : 0; g.strokeStyle = '#f6dcae'; g.lineCap = 'round';
    for (let q = 0; q < 1 + Math.floor(heat * 3.99); q++) { const a = game.bodies.branchPoint(i, b.length * (0.16 + q * 0.075)), k = (q ? 0.55 : 1) * (0.5 + heat * 0.5); g.lineWidth = 1.1 + (q ? 0 : open * 3.4); g.beginPath(); g.moveTo(a.x - 1.6, a.y - w * 0.56); g.lineTo(a.x + 2 * k, a.y - w * 0.12); g.lineTo(a.x - 1.4 * k, a.y + w * (0.1 + (q ? 0 : open * 0.5)) * k); g.stroke(); }
  }
  splinter(g, x, y, side, w) { for (const [c, k] of [['#b98554', 1.15], ['#edcf9c', 0.85]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - side, y - w * 0.5); g.lineTo(x + side * 9 * k, y - w * 0.36); g.lineTo(x + side * 3 * k, y - w * 0.12); g.lineTo(x + side * 12 * k, y + w * 0.08); g.lineTo(x + side * 3.5 * k, y + w * 0.2); g.lineTo(x + side * 7 * k, y + w * 0.42); g.lineTo(x - side, y + w * 0.5); g.fill(); } }
  limb(g, l) {
    const b = this.proto.branches[l.index], p = l.body.position, s = this.tree.fallen(b, l.index), from = b.length * 0.16, k = l.len / (b.length - from), w = 3.4 + b.capacity / 13;
    g.save(); g.translate(p.x, p.y); g.rotate(l.body.angle); if (b.side < 0) g.scale(1, -1); g.translate(-l.len / 2, 0);
    g.save(); g.scale(k, 1); s.draw(g, -from, 0); g.restore();
    g.fillStyle = INK.wood; this.taper(g, [{ x: 0, y: 0 }, { x: l.len / 2, y: 1 }, { x: l.len, y: 0 }], w, 1.8); g.fillStyle = INK.woodLit; this.taper(g, [{ x: 0, y: -w * 0.2 }, { x: l.len, y: 0 }], w * 0.34, 0.6);
    this.splinter(g, 0, 0, -1, w); g.restore();
  }
  star(g, bodies, glow) {
    const p = bodies.pose(0, -this.cfg.topperHeight + 2), a = Math.atan2(p.x, -p.y); g.save(); g.translate(p.x, p.y); g.rotate(a * 1.3 + 0.05);
    if (glow > 0) { const h = g.createRadialGradient(0, 0, 4, 0, 0, 62); h.addColorStop(0, `rgba(255,232,166,${0.7 * glow})`); h.addColorStop(1, 'rgba(255,232,166,0)'); g.fillStyle = h; g.fillRect(-62, -62, 124, 124); }
    this.tree.star.draw(g, 0, 0); g.restore();
  }
  lamps(g, game) { // banked: lamps come on up the tree
    game.structure.branches.forEach((b, i) => { if (b.broken) return; for (let d = 14, q = 0; d < b.length; d += 17, q++) { const on = clamp(game.glow * 3 - b.height / 200 - q * 0.06, 0, 1); if (!on) continue; const p = game.bodies.branchPoint(i, d), y = p.y + 4 + (q % 2) * 7; g.globalAlpha = on * 0.3; g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(p.x, y, 7.5, 0, 7); g.fill(); g.globalAlpha = on; g.fillStyle = '#fff1c4'; g.beginPath(); g.ellipse(p.x, y, 1.9, 2.5, 0, 0, 7); g.fill(); } });
    g.globalAlpha = 1;
  }

  // ---- ornaments
  ornament(g, type, kind) { this.painted[type][kind].draw(g, 0, 0); }
  hook(g, it) {
    const a = it.hook, o = this.cfg.ornaments[it.type], p = it.body.position, t = it.body.angle, tx = p.x + Math.sin(t) * o.height / 2, ty = p.y - Math.cos(t) * o.height / 2;
    g.fillStyle = 'rgba(14,24,26,.34)'; g.beginPath(); g.ellipse(p.x + 5, p.y + 6, o.halfW * 0.98, o.height * 0.44, t, 0, 7); g.fill();
    g.strokeStyle = INK.antique; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a.x, a.y - 3); g.lineTo(tx, ty + 1); g.stroke();
    this.body(g, it);
  }
  body(g, it) { const p = it.body.position, o = this.cfg.ornaments[it.type], k = 1 + 0.08 * (1 - clamp(it.age / 0.18, 0, 1)); g.save(); g.translate(p.x, p.y); g.rotate(it.body.angle); g.translate(0, -o.height / 2); g.scale(k, k); this.ornament(g, it.type, this.kind(it.type, it)); g.restore(); }

  // ---- dragging: open hooks, then the chosen one with its branch drawn where it will come to rest
  preview(g, game) {
    const d = game.drag, st = game.structure, kind = this.kind(d.type);
    st.branches.forEach((b, i) => { if (!b.broken) for (let q = 0; q < b.slots; q++) if (d.open[i][q]) { const p = game.bodies.branchPoint(i, b.reach[q]); g.fillStyle = INK.paper; g.strokeStyle = GREEN.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 3.5, 0, 7); g.fill(); g.stroke(); } });
    if (!d.spot) return;
    const { i, slot, f } = d.spot, b = st.branches[i], col = RISK[f.band], shown = Math.min(f.stress, this.cfg.bands.critical + 0.04);
    // Past 90% it always draws the same: red means "work it out yourself".
    const ghost = []; for (let q = 0; q <= 14; q++) { const w = st.point(b, b.length * q / 14, shown); ghost.push(game.bodies.pose(w.x, w.y)); }
    const trace = () => { g.beginPath(); for (const p of ghost) g.lineTo(p.x, p.y); g.stroke(); };
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = fade(INK.paper, 0.94); g.lineWidth = 7.5; trace();
    g.strokeStyle = RISK[f.branchBand]; g.lineWidth = 4; g.setLineDash(f.branchBand === 2 ? [3, 6] : f.branchBand === 1 ? [10, 6] : []); trace(); g.setLineDash([]);
    const w = st.point(b, b.reach[slot], shown), p = game.bodies.pose(w.x, w.y), k = 1 + this.held * 0.08, o = this.cfg.ornaments[d.type];
    g.fillStyle = 'rgba(14,24,26,.28)'; g.beginPath(); g.ellipse(p.x + 9, p.y + 13 + o.height / 2, o.halfW, o.height * 0.45, 0, 0, 7); g.fill();
    g.save(); g.translate(p.x, p.y + 3); g.rotate(Math.sin(game.time * 5) * 0.05 + (f.band === 2 ? Math.sin(game.time * 38) * 0.05 : 0)); g.scale(k, k); this.ornament(g, d.type, kind); g.restore();
    // load dial
    const arc = (r, lw, c, a) => { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + a); g.stroke(); };
    g.fillStyle = INK.paper; g.beginPath(); g.arc(p.x, p.y, 13.5, 0, 7); g.fill(); arc(10, 4.5, fade(INK.ink, 0.16), 6.283); arc(10, 4.5, col, 6.283 * (f.band === 2 ? 1 : clamp(Math.max(f.stress, f.balance.ratio), 0.06, 0.9)));
    if (f.band === 2) { g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, 7.2, 0, 7); g.fill(); g.fillStyle = INK.paper; g.fillRect(p.x - 1.2, p.y - 4.5, 2.4, 5.5); g.fillRect(p.x - 1.2, p.y + 2.4, 2.4, 2.2); }
  }
  hand(g, game) { // the ornament waiting on the box lid, or under the finger
    const v = this.view, type = game.current; if (!type || !game.live) return;
    const d = game.drag, o = this.cfg.ornaments[type], kind = this.kind(type);
    if (d) {
      if (d.spot) return; const k = v.scale * (1 + this.held * 0.08);
      g.save(); g.translate(d.x, d.y); g.rotate(d.swing); g.scale(k, k); g.fillStyle = `rgba(44,28,32,${0.2 * this.held})`; g.beginPath(); g.ellipse(4 + 7 * this.held, o.height * 0.55 + 12 * this.held, o.halfW, o.height * 0.42, 0, 0, 7); g.fill(); this.ornament(g, type, kind); g.restore(); return;
    }
    const h = game.home, box = v.trayH - v.gaugeH - 15, fit = Math.min(1.3, box / (o.height + 3)), k = lerp(fit, v.scale, h.t), sit = (box - o.height * fit) / 2 * (1 - h.t);
    g.save(); g.translate(h.x, h.y + sit + (1 - game.arrive) * -12); g.globalAlpha = clamp(game.arrive * 1.5, 0, 1); g.rotate(Math.sin(game.time * 2.1) * 0.045 + game.homeSwing); g.scale(k, k);
    g.fillStyle = 'rgba(86,49,58,.16)'; g.beginPath(); g.ellipse(4, o.height * 0.55 + 3, o.halfW, o.height * 0.42, 0, 0, 7); g.fill(); this.ornament(g, type, kind); g.restore(); g.globalAlpha = 1;
    if (game.demo > 0) this.demo(g, game, type, kind);
  }
  demo(g, game, type, kind) { // first run only: the ornament shows the gesture itself
    const v = this.view, u = (game.demo % 2.6) / 2.6, t = clamp((u - 0.12) / 0.55, 0, 1), e = t * t * (3 - 2 * t), to = game.bodies.branchPoint(3, 52), q = this.toScreen(to.x, to.y), h = v.home, mx = (h.x + q.x) / 2 - 60, my = (h.y + q.y) / 2;
    const at = s => [(1 - s) * (1 - s) * h.x + 2 * (1 - s) * s * mx + s * s * q.x, (1 - s) * (1 - s) * h.y + 2 * (1 - s) * s * my + s * s * q.y], p = at(e), k = v.scale;
    g.lineCap = 'round'; g.setLineDash([1, 9]); for (const [w, c] of [[5, INK.wineDeep], [2.6, INK.paper]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20)); g.stroke(); } g.setLineDash([]);
    g.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1; g.save(); g.translate(p[0], p[1]); g.scale(k, k); this.ornament(g, type, kind); g.restore();
    g.fillStyle = fade(INK.paper, 0.4); g.strokeStyle = INK.paper; g.lineWidth = 2.2; g.beginPath(); g.arc(p[0], p[1] + 44 * k, t > 0 && t < 1 ? 12 : 16, 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  notes(g, game) { // figures in the serif, words in the caps; every outline goes down before any letter
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = INK.paper; g.lineWidth = 5.5;
    const half = this.view.W / 2 / (this.view.scale * this.view.zoom), CAPS = '"Bebas Neue", Impact, sans-serif', SERIF = '"DM Serif Display", Georgia, serif';
    const laid = game.notes.map(n => {
      const size = n.size || 19, runs = /^[+\u2212]/.test(n.text) ? [[n.text[0], `${size + 3}px ${CAPS}`], [n.text.slice(1), `${size + 1}px ${SERIF}`]] : [[n.text, `${size}px ${CAPS}`]];
      let w = 0; const at = runs.map(([t, f]) => { g.font = f; const x = w; w += g.measureText(t).width + 1; return [t, f, x]; }), x0 = clamp(n.x, -half + w / 2 + 8, half - w / 2 - 8) - w / 2;
      return { n, at, x0, y: n.y - 26 * (1 - Math.pow(1 - clamp(n.age / 0.5, 0, 1), 3)), a: clamp((n.life - n.age) * 3, 0, 1) };
    });
    for (const pass of ['strokeText', 'fillText']) for (const { n, at, x0, y, a } of laid) { g.globalAlpha = a; g.fillStyle = n.color; for (const [t, f, x] of at) { g.font = f; g[pass](t, x0 + x, y); } }
    g.globalAlpha = 1;
  }
}
