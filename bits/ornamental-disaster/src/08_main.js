// Wiring: Plethora runtime <-> run, hands, sound, screen.
window.plethoraBit = {
  meta: { title: 'Ornamental Disaster', runtime: 'plethora-bit@2', tags: ['arcade', 'physics', 'christmas'], permissions: ['audio', 'haptics', 'storage'] },
  async init(ctx) {
    Sprite.host = ctx; const cfg = CONFIG, caps = ctx.capabilities || {};
    const tune = (id, dflt) => { try { const v = ctx.tune && ctx.tune.number(id); return Number.isFinite(v) ? v : dflt; } catch (e) { return dflt; } };
    const strength = tune('branch_strength', 1); cfg.branches.forEach(b => { b.capacity *= strength; });
    cfg.stand.halfWidth = tune('stand_width', cfg.stand.halfWidth);
    const heavyRate = tune('heavy_rate', 1); for (const [, m] of cfg.mix) m.heavy *= heavyRate;
    const joltScale = tune('collapse_jolt', 1);

    const back = ctx.createCanvas2D({ layer: 'background', input: 'passthrough', coordinateSpace: 'css', maxDpr: 2 });
    const canvas = ctx.createCanvas2D({ layer: 'content', touchAction: 'none', coordinateSpace: 'css', maxDpr: 2 });
    const bg = back.getContext('2d'), g = canvas.getContext('2d');
    const store = { get(k) { try { return caps.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } }, set(k, v) { try { if (caps.storage) ctx.storage.set(k, v); } catch (e) { /* device-only convenience */ } } };
    const haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };
    const sound = new Sound(); sound.setMuted(!!store.get('muted'));
    const track = ctx.game.score();

    let run = null, view = null, attempt = 0, started = false, disposed = false, shake = 0, best = +store.get('best') || 0, taught = !!store.get('taught');
    const proto = new Structure(cfg), art = new Art(cfg, proto);
    const hud = new Hud(ctx, cfg, { bank: () => { sound.unlock(); if (!run || run.score <= 0 || !run.live) return; run.bank(); hud.waiting(run.wantBank); }, again: () => { sound.unlock(); newRun(); begin(); }, mute: () => { sound.unlock(); sound.setMuted(!sound.muted); store.set('muted', sound.muted); hud.muted(sound.muted); } });
    hud.muted(sound.muted); hud.best(best); hud.score(0, true); hud.mult(1, nextStep(cfg, 0));

    function layout() {
      const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };
      const keep = view; view = art.layout(ctx.width, ctx.height, area, back.width / Math.max(1, ctx.width)); if (keep) { view.zoom = keep.zoom; view.pan = keep.pan; }
      art.backdrop(bg, run); hud.layout(view);
      if (run) { run.cancel(); run.home.x = view.home.x; run.home.y = view.home.y; run.home.t = 0; art.scene(g, run); }
    }
    ctx.onResize(layout, { immediate: true });
    ctx.markVisualReady('room');

    try { await ctx.loadScript('matter-js', '0.20.0'); }
    catch (e) { ctx.platform.error({ stage: 'matter-js', message: String(e && e.message || e) }); hud.hint('Could not load. Reopen to retry.'); ctx.platform.ready(); return; }
    if (disposed) return;
    for (const f of [['Bebas Neue', 'bebas-neue', '400'], ['DM Serif Display', 'dm-serif-display', '400']]) ctx.loadFont(f[0], f[1], '1.0.0', { weight: f[2], style: 'normal' }).catch(e => ctx.platform.error({ stage: 'font', message: String(e && e.message || e) }));

    // ---- what each game event looks, sounds and feels like
    const events = {
      dealt: t => { art.dealt(); hud.ornament(cfg.ornaments[t]); hud.waiting(false); },
      picked: t => { sound.pick(t); haptic('light'); },
      aimed: f => { if (f.band === 2) haptic('light'); },
      returned: () => {},
      hung: (it, f, placed) => { art.hung(it); sound.attach(it.type, placed); haptic(it.weight > 4 ? 'medium' : 'light'); if (f.stress > 0.4) sound.creak(Math.min(1, f.stress)); hud.ornament(null); if (f.band === 2) hud.hint('Hold\u2026'); ctx.platform.interact({ type: 'hang', ornament: it.type }); },
      strained: (s, level) => { sound.creak(Math.min(1, s)); if (level === 3) haptic('warning'); },
      cracking: () => { sound.creak(1); haptic('warning'); },
      snapped: b => { art.shed(run.bodies, cfg.branches.findIndex(x => x.id === b.id), 16); sound.snap(); haptic('heavy'); shake = Math.max(shake, 5); hud.hint(''); },
      clink: (k, v) => sound.clink(k, v), knock: () => { sound.clink('glass', 5); haptic('medium'); },
      shatter: () => { sound.shatter(); haptic('light'); }, land: (it, v) => { if (it.type === 'glass') sound.clink('glass', v); else sound.thud(v * it.weight / 4); }, thud: v => sound.thud(v), brush: (i, a) => sound.rustle(a),
      shed: score => { track.set(score); hud.score(score); hud.mult(run.multiplier, nextStep(cfg, run.placed)); },
      toppled: () => { sound.topple(); haptic('error'); hud.hint(''); hud.ornament(null); hud.bankable(false); },
      crash: () => { sound.crash(); haptic('heavy'); shake = 13; },
      scored: (r, up) => {
        track.set(run.score); hud.score(run.score); hud.mult(run.multiplier, nextStep(cfg, run.placed), !!up); sound.reward(up, r.bonus); if (r.nerve || up) haptic('success');
        if (up) ctx.platform.milestone('multiplier_' + String(up).replace('.', '_'));
        if (!taught) { taught = true; store.set('taught', 1); }
      },
      banked: (score, how) => { track.set(score); hud.score(score, true); hud.bankable(false); hud.banked(); hud.ornament(null); sound.bank(); haptic('success'); finish(score, how); },
      lost: (score, cause) => {
        hud.score(0); track.reset(); hud.mult(1, nextStep(cfg, 0)); ctx.platform.fail({ lost: score, placed: run.placed });
        hud.card({ lost: true, head: 'It all came down', score, why: explain(cause) }); hud.board(null);
      }
    };

    // ---- banked scores only
    const NAME = r => String(r.username || r.displayName || r.name || (r.user && (r.user.username || r.user.name)) || 'Player');
    async function finish(score, how) {
      const mine = attempt, isBest = score > best; if (isBest) { best = score; store.set('best', best); hud.best(best); }
      ctx.platform.complete({ score, how });
      ctx.timeout(() => { if (mine === attempt && !disposed) hud.card({ head: how === 'full' ? (run.snaps ? 'Nothing more will hold' : 'The tree is full') : isBest ? 'New best, banked' : 'Safely banked', score, why: `${run.placed} ornament${run.placed === 1 ? '' : 's'}, still hanging.` }); }, 1100);
      hud.board([], null, 'Saving score\u2026');
      const current = () => mine === attempt && !disposed;
      try { await track.submit('score', { label: score.toLocaleString('en-US') + ' pts' }); }
      catch (e) { if (current()) hud.board([], null, 'Score kept on this phone. The leaderboard could not be reached.'); return; }
      try {
        const b = await track.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }); if (!current()) return;
        const row = r => ({ rank: r.rank, name: NAME(r), value: +r.value || 0 }), rows = (b.rows || []).slice(0, 3).map(row);
        hud.board(rows, b.viewerRank ? row(b.viewerRank) : null, rows.length ? '' : 'Score saved.');
      } catch (e) { if (current()) hud.board([], null, 'Score saved. Leaderboard unavailable.'); }
    }
    (async () => { try { const s = await track.rank('score', { scope: 'global', period: 'all_time' }); if (!disposed && s && s.viewerRank && s.viewerRank.value > best) { best = +s.viewerRank.value; hud.best(best); } } catch (e) { /* no accepted standing yet: keep what this phone knows */ } })();

    function newRun() {
      attempt++; started = false; if (run) run.destroy();
      hud.card(null); track.reset(); hud.score(0, true); hud.mult(1, nextStep(cfg, 0)); hud.waiting(false); view.zoom = 1; view.pan = 0; shake = 0;
      run = new Run(cfg, (Date.now() ^ (attempt * 2654435761)) >>> 0, events);
      run.home.x = view.home.x; run.home.y = view.home.y; if (!taught) run.demo = 0.01;
    }
    function begin() { if (!started) { started = true; ctx.platform.start({ run: attempt }); } }

    // ---- hands: press the carton (or anywhere in the lower part of the screen), drag, let go
    let finger = null;
    const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function follow(p) {
      const o = cfg.ornaments[run.drag.type], h = o.height * view.scale, touch = finger.touch;
      // under a finger the ornament rides above it, easing up so it does not jump
      finger.lift = Math.min(1, finger.lift + 0.12);
      const y = p.y - (touch ? (h + 26) * finger.lift + h * 0.5 * (1 - finger.lift) : h * 0.5), dx = p.x - (finger.px === undefined ? p.x : finger.px); finger.px = p.x;
      const w = art.toWorld(p.x, y); run.dragTo(p.x, y, w, dx);
    }
    ctx.listen(canvas, 'pointerdown', e => {
      if (finger || !run) return; sound.unlock(); const p = local(e);
      if (p.y < view.trayTop - 70 || p.x > view.trayX + view.trayW - 150 && p.y > view.trayTop) return;
      if (e.cancelable) e.preventDefault();
      if (!run.pickUp(p.x, p.y)) return; begin();
      finger = { id: e.pointerId, touch: e.pointerType !== 'mouse', lift: 0, p }; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* already released */ } follow(p);
    });
    ctx.listen(canvas, 'pointermove', e => { if (!finger || e.pointerId !== finger.id) return; if (!run.drag) { finger = null; return; } finger.p = local(e); follow(finger.p); });
    const drop = ok => e => { if (!finger || e.pointerId !== finger.id) return; if (run.drag) { if (ok) { finger.p = local(e); finger.lift = 1; follow(finger.p); run.release(); } else run.cancel(); } finger = null; };
    ctx.listen(canvas, 'pointerup', drop(true)); ctx.listen(canvas, 'pointercancel', drop(false));

    // ---- clock
    let beat = 0;
    ctx.game.loop({
      fixedHz: 60,
      fixedUpdate: ms => {
        if (!run) return;
        run.step(ms); if (finger && run.drag) follow(finger.p);
        shake *= 0.9; const h = run.home; if (h.from) { h.x = lerp(h.from.x, view.home.x, 0.3); h.y = lerp(h.from.y, view.home.y, 0.3); h.from = Math.hypot(h.x - view.home.x, h.y - view.home.y) < 1 ? null : { x: h.x, y: h.y }; h.t = h.from ? clamp((view.trayTop - h.y) / 200, 0, 1) : 0; }
        const wide = run.bodies.falling ? 1 : 0; view.zoom = lerp(view.zoom, wide ? 0.62 : 1, 0.045); view.pan = lerp(view.pan, wide ? -run.bodies.fallSide * Math.min(view.W * 0.34, view.scale * 134) : 0, 0.045);
        if ((beat = (beat + 1) % 12) === 0) sound.tension(run.tension());
      },
      render: () => { if (run) { view.jolt = shake * joltScale; art.backdrop(bg, run); art.scene(g, run); hud.level(run, cfg.stand.halfWidth); hud.tick(); } }
    });
    ctx.onDestroy(() => { disposed = true; sound.close(); if (run) run.destroy(); });

    newRun(); art.scene(g, run); hud.level(run, cfg.stand.halfWidth);
    if (window.__OD_DEV) window.__od = { get run() { return run; }, get view() { return view; }, art, cfg, sound, hud, newRun };
    ctx.platform.ready();
  }
};
