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

    const sizeAt = h => 1.14 * (1 - 0.8 * Math.pow(h, 2.2));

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
