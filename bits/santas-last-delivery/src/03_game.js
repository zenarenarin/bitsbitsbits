// =====================================================================
// The Bit: layout, input, drawing and the title / play / pause / over flow.
// =====================================================================
const STEP = 1 / 120, FIELD_MAX = 180, BASE_W = 160, BASE_H = 232;
window.plethoraBit = {
  meta: { title: "Santa's Last Delivery", runtime: 'plethora-bit@2', tags: ['arcade', 'pixel-art', 'christmas', 'endless'], permissions: ['audio', 'haptics', 'storage'] },
  async init(ctx) {
    const caps = ctx.capabilities || {};
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    const g = canvas.getContext('2d');
    canvas.style.imageRendering = 'pixelated';
    const S = createScreen();
    const knob = (id, d) => { const v = ctx.tune && ctx.tune.number ? ctx.tune.number(id) : undefined; return typeof v === 'number' && isFinite(v) ? v : d; };
    const readTune = () => ({ fall: knob('first_fall_seconds', 2.9), gap: knob('first_gap_seconds', 1.25), ramp: knob('difficulty_ramp', 1), blue: knob('blue_share', 0.2), gold: knob('gold_share', 0.06) });

    let disposed = false, attempt = 0;
    ctx.onDestroy(() => { disposed = true; audio.close(); });
    const audio = createAudio(!!caps.audio, knob('music_volume', 0.2));
    if (ctx.tune && ctx.tune.onChange) ctx.tune.onChange('music_volume', v => audio.setMusicLevel(v));
    try { if (caps.storage) audio.muted = ctx.storage.get('muted') === true; } catch (e) { /* a preference only */ }
    const haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };

    // ---- layout: whole device pixels per art pixel, so nothing blurs ----
    const L = { scale: 1, css: 1, w: 0, h: 0, fw: 0, fx: 0, top: 0, hud: 0, geo: null, hill: null, bg: null };
    function layout() {
      const dpr = Math.max(1, Math.min(4, ctx.nativeDpr || ctx.dpr || 1)), W = Math.max(1, ctx.width), H = Math.max(1, ctx.height);
      L.scale = Math.max(1, Math.floor(Math.min(W * dpr / BASE_W, H * dpr / BASE_H)));
      L.css = L.scale / dpr; L.w = Math.ceil(W / L.css); L.h = Math.ceil(H / L.css);
      const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, bottom: 0, left: 0, right: 0 };
      const old = L.geo;
      L.top = Math.ceil((area.top || 0) / L.css); L.hud = L.top + 17;
      L.fw = Math.min(L.w - Math.ceil(((area.left || 0) + (area.right || 0)) / L.css), FIELD_MAX); L.fx = Math.floor((L.w - L.fw) / 2);
      const base = L.h - Math.max(26, Math.ceil((area.bottom || 0) / L.css) + 3); // underside of the runners
      const rowGap = clampTo(Math.floor((base - L.hud) * 0.108), 22, 31), top = L.hud + clampTo(Math.floor((base - L.hud) * 0.045), 6, 14);
      L.base = base; L.sleighTop = base - 17;
      L.hill = new Int16Array(L.w); const mid = L.w / 2;
      for (let x = 0; x < L.w; x++) { const u = x - mid; L.hill[x] = base + 8 - Math.round(3.2 * Math.sin(u / 23 + 0.9) + 2.2 * Math.sin(u / 11.5 + 2.4)); }
      L.geo = { w: L.fw, rowY: [top, top + rowGap, top + rowGap * 2], catchY: base - 12, groundAt: x => L.hill[clampTo(Math.round(x + L.fx), 0, L.w - 1)] };
      S.resize(L.w, L.h); paintBackdrop();
      return !old || old.w !== L.geo.w || old.catchY !== L.geo.catchY || old.rowY[2] !== L.geo.rowY[2] || old.rowY[0] !== L.geo.rowY[0];
    }
    function fitCanvas() {
      if (canvas.width !== L.w || canvas.height !== L.h) { canvas.width = L.w; canvas.height = L.h; }
      const w = L.w * L.css + 'px', h = L.h * L.css + 'px';
      if (canvas.style.width !== w || canvas.style.height !== h) { canvas.style.width = w; canvas.style.height = h; canvas.style.right = canvas.style.bottom = 'auto'; }
    }
    const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
    function paintBackdrop() {
      S.px.fill(C.sky);
      const area = L.w * L.h, stars = [C.star, C.star, C.dim, C.pink, C.dim];
      for (let i = 0; i < area / 1500; i++) S.dot(hash(i) * L.w, L.hud + hash(i + 500) * (L.base - L.hud), stars[i % 5]);
      for (let i = 0; i < area / 9000; i++) S.blit(ART.flake, hash(i + 40) * L.w - 3, L.hud + 6 + hash(i + 940) * (L.base - L.hud - 40), C.flake);
      for (let i = 0, x = -4; x < L.w; i++) { // distant pines
        const h = 14 + Math.floor(hash(i + 70) * 17), foot = L.base + 12;
        for (let y = 0; y < h; y++) { const half = Math.floor((y % 7) * 0.55 + y * 0.22); S.rect(x - half, foot - h + y, half * 2 + 1, 1, C.far); }
        x += 9 + Math.floor(hash(i + 90) * 19);
      }
      for (let x = 0; x < L.w; x++) {
        const y = L.hill[x], u = x - L.w / 2, a = 7 + Math.round(3 * Math.sin(u / 17 + 1) + 2 * Math.sin(u / 7)), b = a + 13 + Math.round(4 * Math.sin(u / 29 + 3));
        S.rect(x, y, 1, a, C.snow1); S.rect(x, y + a, 1, b - a, C.snow2); S.rect(x, y + b, 1, L.h, C.snow3);
      }
      S.rect(0, 0, L.w, L.hud, C.hud); S.rect(0, L.hud, L.w, 1, C.hudLine);
      L.bg = S.px.slice();
    }

    // ---- run state ----
    let sim = null, mode = 'title', modeT = 0, clock = 0, acc = 0, demo = true, best = null, newBest = false, board = null, resumeT = 0;
    const V = { floats: [], bits: [], sunk: [], stow: [], heartT: 0, bump: 0, streakT: 0, banner: 0, pose: 1, facing: 1, scoreT: 0, last: null };
    const snow = Array.from({ length: 26 }, (_, i) => ({ x: hash(i + 200), y: hash(i + 300), v: 7 + hash(i + 400) * 9, p: hash(i + 600) * 7 }));
    const track = ctx.game.score();
    const setMode = m => { mode = m; modeT = 0; };

    function burst(x, y, n, colours, up, spread) {
      for (let i = 0; i < n && V.bits.length < 70; i++) V.bits.push({ x, y, vx: (Math.random() - 0.5) * spread, vy: -up * (0.4 + Math.random() * 0.8), t: 0, life: 0.3 + Math.random() * 0.25, c: colours[i % colours.length] });
    }
    const TINT = { red: [PAL.R, PAL.Y], blue: [PAL.A, PAL.W], gold: [PAL.V, PAL.Y, PAL.W] };
    function onSim(name, p) {
      if (name === 'catch') {
        V.stow.push({ type: p.type, x: p.x, y: p.y, t: 0 }); V.bump = 0.14;
        burst(p.x, L.geo.catchY, p.type === 'gold' ? 12 : 6, TINT[p.type], 46, 70);
        if (demo) return;
        V.floats.push({ x: clampTo(p.x, 12, L.fw - 12), y: L.sleighTop - 9, t: 0, text: '+' + TYPES[p.type].points, c: p.type === 'red' ? C.white : p.type === 'blue' ? PAL.A : C.yellow });
        track.set(sim.score); V.scoreT = 0.16; V.streakT = 0.16;
        if (p.type === 'gold') audio.fx.catchGold(); else if (p.type === 'blue') audio.fx.catchBlue(); else audio.fx.catchRed(((sim.streak - 1) % 11) + 1);
        haptic(p.type === 'gold' ? 'medium' : 'light');
        ctx.platform.interact({ type: 'catch', present: p.type });
        if (sim.streak % 25 === 0) { audio.fx.streak(); V.floats.push({ x: L.fw / 2, y: L.sleighTop - 30, t: -0.4, text: sim.streak + ' IN A ROW!', c: C.yellow }); ctx.platform.milestone('streak', { count: sim.streak }); }
      } else if (name === 'miss') {
        const gy = L.geo.groundAt(p.x);
        V.sunk.push({ type: p.type, x: p.x, y: gy + 2 - TYPES[p.type].h + 4, ground: gy, t: 0 });
        burst(p.x, gy, 12, [C.snow1, C.white, C.snow2], 62, 92);
        if (demo) return;
        V.heartT = 0.9; audio.fx.miss(); haptic('warning');
      } else if (name === 'wave' && !demo) {
        V.banner = 1.7; if (p.wave > 1) { audio.fx.wave(); ctx.platform.milestone('wave', { wave: p.wave }); }
      } else if (name === 'over' && !demo) finish();
    }
    function newSim(isDemo) {
      demo = isDemo; V.floats.length = V.bits.length = V.sunk.length = V.stow.length = 0; V.heartT = 0; V.banner = 0; acc = 0; V.pose = V.facing = 1; V.last = null;
      const tune = readTune(); if (isDemo) { tune.ramp = 0; tune.gap = 1.9; }
      sim = null; sim = createSim(L.geo, tune, Math.random, (n, d) => onSim(n, d));
      if (!isDemo) V.banner = 1.7;
    }
    function startRun(x) {
      attempt++; newBest = false; board = null; track.reset();
      const from = sim ? sim.sleigh.x : null; newSim(false); if (from !== null) sim.sleigh.x = from;
      ctx.platform.start(); setMode('play'); if (x !== undefined) aim(x);
      audio.unlock(); readBest();
    }
    function finish() {
      const owner = attempt, score = sim.score;
      setMode('over'); audio.stop(); keys.left = keys.right = false;
      newBest = score > 0 && best !== null && score > best; if (best === null || score > best) best = score;
      if (newBest) { audio.fx.best(); haptic('success'); } else { audio.fx.over(); haptic('error'); }
      ctx.platform.fail({ score, wave: sim.wave });
      board = { state: 'loading', rows: [], mine: null };
      const live = () => !disposed && owner === attempt;
      track.submit('score', { label: score + ' pts', metadata: { wave: sim.wave, streak: sim.bestStreak } })
        .then(() => track.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }))
        .then(r => { if (live()) board = { state: 'ready', rows: (r && r.rows || []).slice(0, 3), mine: r && r.viewerRank || null }; })
        .catch(e => { if (live()) board = { state: 'failed', rows: [], mine: null }; ctx.platform.emit('score_unavailable', { message: String(e && e.message || e) }); });
    }
    function readBest() {
      const owner = attempt;
      track.rank('score', { scope: 'global', period: 'all_time' })
        .then(r => { if (disposed || owner !== attempt) return; const v = r && r.viewerRank ? Number(r.viewerRank.value) : 0; best = Math.max(best || 0, isFinite(v) ? v : 0); })
        .catch(() => { if (!disposed && owner === attempt && best === null) best = null; }); // unknown stays unknown: no false "new best"
    }
    const pause = () => { if (mode === 'play') { setMode('paused'); resumeT = 0; keys.left = keys.right = false; audio.stop(); } };
    const resume = () => { if (mode === 'paused' && !resumeT) { resumeT = 1.2; audio.fx.tick(); } };
    const toggleMute = () => { audio.setMuted(!audio.muted); try { if (caps.storage) ctx.storage.set('muted', audio.muted); } catch (e) { /* a preference only */ } };

    // ---- input ----
    const keys = { left: false, right: false };
    let finger = null;
    const field = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / L.css, y: (e.clientY - r.top) / L.css }; };
    const aim = x => { sim.sleigh.target = clampTo(x - L.fx, SLEIGH_HALF, L.fw - SLEIGH_HALF); };
    const corner = p => p.x > L.fx + L.fw - 24 && p.x < L.fx + L.fw + 6 && p.y > L.top - 6 && p.y < L.hud + 8;
    const restartReady = () => mode === 'over' && modeT > 0.8;
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock(); const p = field(e);
      if (corner(p)) { if (mode === 'play') pause(); else toggleMute(); return; }
      finger = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
      if (mode === 'title' || restartReady()) startRun(p.x); else if (mode === 'play') aim(p.x); else if (mode === 'paused') { resume(); aim(p.x); }
    });
    ctx.listen(canvas, 'pointermove', e => { if (e.pointerId === finger && (mode === 'play' || resumeT)) aim(field(e).x); });
    const lift = e => { audio.unlock(); if (e.pointerId === finger) finger = null; }; // some phones only allow sound from the lift
    ctx.listen(canvas, 'pointerup', lift); ctx.listen(canvas, 'pointercancel', e => { if (e.pointerId === finger) finger = null; });
    ctx.listen(window, 'keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, side = k === 'ArrowLeft' || k === 'a' ? 'left' : k === 'ArrowRight' || k === 'd' ? 'right' : null;
      const go = k === ' ' || k === 'Enter';
      if (side || go) { if (e.cancelable) e.preventDefault(); audio.unlock(); }
      if (e.repeat) return;
      if (side) { if (mode === 'title' || restartReady()) startRun(); keys[side] = true; keys.last = side; }
      else if (go) { if (mode === 'title' || restartReady()) startRun(); else resume(); }
      else if (k === 'Escape' || k === 'p') { if (mode === 'play') pause(); else resume(); }
      else if (k === 'm') toggleMute();
    });
    ctx.listen(window, 'keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === 'ArrowLeft' || k === 'a') keys.left = false; if (k === 'ArrowRight' || k === 'd') keys.right = false; });
    ctx.listen(window, 'blur', () => { keys.left = keys.right = false; finger = null; pause(); });

    // ---- time ----
    const cool = (o, k, dt) => { if (o[k] > 0) o[k] = Math.max(0, o[k] - dt); };
    function update(ms) {
      const dt = clampTo(ms, 0, 100) / 1000; clock += dt; modeT += dt;
      if (resumeT) { const was = Math.ceil(resumeT / 0.4); resumeT = Math.max(0, resumeT - dt); if (!resumeT) setMode('play'); else if (Math.ceil(resumeT / 0.4) !== was) audio.fx.tick(); }
      if (mode === 'play' || mode === 'title') {
        if (mode === 'title') { const n = sim.next(); if (n) { const d = n.x - sim.sleigh.x; sim.sleigh.target = sim.sleigh.x + clampTo(d, -70 * dt, 70 * dt); } }
        else sim.sleigh.dir = keys.left && keys.right ? (keys.last === 'left' ? -1 : 1) : keys.left ? -1 : keys.right ? 1 : 0;
        acc += dt; while (acc >= STEP && (mode === 'play' || mode === 'title')) { acc -= STEP; sim.step(STEP); }
      }
      if (mode === 'title' && sim.over) newSim(true);
      if (mode !== 'paused') {
        for (const k of ['bump', 'streakT', 'scoreT', 'banner', 'heartT']) cool(V, k, dt);
        for (const f of V.floats) f.t += dt; V.floats = V.floats.filter(f => f.t < 0.8);
        for (const b of V.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 210 * dt; } V.bits = V.bits.filter(b => b.t < b.life);
        for (const q of V.sunk) q.t += dt; V.sunk = V.sunk.filter(q => q.t < 1.1);
        for (const q of V.stow) q.t += dt; V.stow = V.stow.filter(q => q.t < 0.13);
        for (const f of snow) { f.y += f.v * dt / L.h; if (f.y > 1) f.y -= 1; }
      }
      // The team swings round only when it would otherwise leave the field.
      const x = sim.sleigh.x, reach = 12 + 3 * 16;
      if (V.facing > 0 && x + reach > L.fw + 1) V.facing = -1; else if (V.facing < 0 && x - reach < -1) V.facing = 1;
      V.pose += clampTo(V.facing - V.pose, -dt * 9, dt * 9);
      if (mode === 'play') { const k = sim.diff.k; if (sim.lives === 1) audio.play('bells', 1 + 0.25 * k); else audio.play(Math.floor((sim.wave - 1) / 2) % 2 ? 'deck' : 'jingle', 1 + 0.35 * k); }
      else if (mode === 'over' && modeT > 1.6) audio.play('silent', 1);
      audio.tick();
    }

    // ---- drawing ----
    const type = p => ART[p.type];
    function drawPresent(p, x) {
      const s = type(p), left = Math.round(x) - 5, y = Math.round(p.y);
      if (p.v) { const n = Math.min(9, Math.floor((p.y - p.y0) / 3)); S.rect(left + 2, y - n - n, 7, n, C.trail2); S.rect(left + 2, y - n, 7, n + 2, C.trail1); }
      S.blit(s, left, y);
      if (p.type === 'gold') { const k = Math.floor(clock * 7 + p.id) % 6, q = [[0, 2], [9, 6], [4, 9], [11, 1], [-1, 7], [7, 3]][k]; S.dot(left + q[0], y + q[1], C.white); S.dot(left + q[0], y + q[1] - 1, C.white); S.dot(left + q[0], y + q[1] + 1, C.white); S.dot(left + q[0] - 1, y + q[1], C.white); S.dot(left + q[0] + 1, y + q[1], C.white); }
    }
    function drawTrees() {
      const beat = Math.floor(clock * 2) % 2;
      sim.trees.forEach((t, i) => {
        const tell = mode === 'over' ? 0 : t.tell, x = Math.round(t.x + L.fx) - 6 + (tell > 0 ? (Math.floor(clock * 22) % 2 ? 1 : -1) : 0), y = Math.round(t.y);
        const blink = tell > 0 || Math.floor(clock * 6 + i * 3.7) % 29 === 0;
        S.blit((blink ? ART.treeShut : ART.tree)[(beat + i) % 2], x, y);
      });
      for (const p of sim.plans) { const left = p.spawnT - sim.t; if (left < TELL * 0.7 && mode !== 'over') { const s = type(p), n = Math.ceil(s.h * (1 - left / (TELL * 0.7))); S.blit(s, Math.round(p.tree.x + L.fx) - 5, p.y0, 0, s.h - n); } }
    }
    function drawSleigh() {
      const x = Math.round(sim.sleigh.x + L.fx), sad = mode === 'over', bob = sad ? 0 : Math.round(Math.sin(clock * 5) * 0.7), y = L.sleighTop + bob + (V.bump > 0.05 ? 1 : 0), left = V.pose < 0;
      const deer = left ? ART.deerL : ART.deer;
      for (let i = 3; i >= 1; i--) {
        const cx = clampTo(x + V.pose * (6 + i * 16), L.fx + 7, L.fx + L.fw - 7), f = sad ? 0 : Math.floor(clock * 9 + i * 0.7) % 2;
        if (Math.abs(V.pose) > 0.5) S.rect(left ? cx + 6 : cx - 10, L.base - 7, 5, 1, PAL.r);
        S.blit(deer[f], Math.round(cx) - 7, L.base - 14 + (sad ? 0 : f));
      }
      for (const q of V.stow) if (q.t < 0.13) { const k = q.t / 0.13; S.blit(ART[q.type], Math.round(mix(q.x + L.fx, x, k)) - 5, Math.round(mix(q.y, y + 5, k)), 0, 0, Math.ceil(12 * (1 - k * 0.5))); }
      S.blit(left ? ART.sleighL : ART.sleigh, x - 12, y);
      const n = mode === 'play' || mode === 'title' ? sim.next() : null; // mittens up for one about to land
      if (n && Math.abs(n.x - sim.sleigh.x) < 17 && L.geo.catchY - n.y < 46) { S.rect(x - 7, y + 4, 2, 4, PAL.R); S.rect(x + 6, y + 4, 2, 4, PAL.R); S.rect(x - 8, y + 2, 3, 2, C.white); S.rect(x + 6, y + 2, 3, 2, C.white); }
    }
    function drawHud() {
      const y = L.top + 4, x0 = L.fx + 4, right = L.fx + L.fw;
      const lives = demo ? LIVES : sim.lives;
      for (let i = 0; i < LIVES; i++) {
        const lost = i >= lives, fresh = i === lives && V.heartT > 0, x = x0 + i * 11;
        if (fresh && V.heartT > 0.72) S.blit(ART.heart, x, y + 1, C.white); else if (fresh && Math.floor(V.heartT * 10) % 2) S.blit(ART.heart, x, y + 1); else S.blit(lost ? ART.heartOff : ART.heart, x, y + 1);
      }
      if (mode === 'play') S.blit(ART.pause, right - 12, y + 1); else S.blit(audio.muted ? ART.soundOff : ART.soundOn, right - 13, y + 1);
      if (demo) return;
      const score = String(sim.score), sx = right - 19;
      S.text(score, sx, y + 1 - (V.scoreT > 0.08 ? 1 : 0), V.scoreT > 0 ? C.yellow : C.white, 1);
      S.blit(ART.coin, sx - S.textWidth(score) - 10, y + 1);
      const st = '*' + sim.streak, w = 13 + S.textWidth(st), mid = Math.round((x0 + 33 + sx - S.textWidth(score) - 10) / 2 - w / 2);
      S.blit(ART.hat, mid, y); S.text(st, mid + 13, y + 1 - (V.streakT > 0.08 ? 1 : 0), sim.streak ? C.white : C.grey);
    }
    const mid = () => L.fx + L.fw / 2;
    const blinkOn = () => Math.floor(modeT * 2.2) % 3 !== 2;
    function drawTitle() {
      const top = L.geo.rowY[2] + 20, room = L.sleighTop - top, y = top + Math.max(2, Math.floor((room - 92) * 0.36));
      S.text("SANTA'S LAST", mid(), y, C.white, 0.5, true, C.sky); S.text('DELIVERY', mid(), y + 18, C.red, 0.5, true, C.sky);
      const ly = y + 42; ['red', 'blue', 'gold'].forEach((t, i) => { const x = Math.round(mid() + (i - 1) * 44) - 13; S.rect(x - 1, ly - 1, 28, 14, C.sky); S.blit(ART[t], x, ly); S.text(TYPES[t].points, x + 14, ly + 3, C.white); });
      S.text('CATCH EVERY PRESENT', mid(), ly + 19, C.white, 0.5, false, C.sky);
      const hy = L.sleighTop - 12, sway = Math.round(Math.sin(clock * 3.4) * 2), half = S.textWidth('DRAG TO START') / 2 + 8;
      S.text('DRAG TO START', mid(), hy, C.yellow, 0.5, false, C.sky); S.text('<', mid() - half - sway, hy, C.yellow, 0.5, false, C.sky); S.text('>', mid() + half + sway, hy, C.yellow, 0.5, false, C.sky);
    }
    function panel(h, y) { const w = Math.min(148, L.fw - 8), x = Math.round(mid() - w / 2); S.rect(x - 1, y - 1, w + 2, h + 2, C.hudLine); S.rect(x, y, w, h, C.hud); return { x, w }; }
    function drawOver() {
      if (modeT < 0.55) return;
      const h = 132, y = Math.round(clampTo(L.hud + (L.sleighTop - L.hud - h) * 0.45, L.hud + 4, L.h)), p = panel(h, y), m = mid();
      S.text('GAME OVER', m, y + 7, C.white, 0.5, true);
      S.text(sim.score, m, y + 27, C.yellow, 0.5, true);
      if (newBest) S.text('NEW BEST!', m, y + 46, Math.floor(clock * 5) % 2 ? C.yellow : C.white, 0.5); else S.text(best === null ? 'WAVE ' + sim.wave : 'BEST ' + best, m, y + 46, C.white, 0.5);
      S.text('WAVE ' + sim.wave, p.x + 8, y + 59, C.grey); S.text('STREAK ' + sim.bestStreak, p.x + p.w - 8, y + 59, C.grey, 1);
      S.rect(p.x + 8, y + 70, p.w - 16, 1, C.hudLine);
      if (!board || board.state === 'loading') S.text('LOADING TOP 3', m, y + 88, C.grey, 0.5);
      else if (board.state === 'failed') S.text('TOP 3 UNAVAILABLE', m, y + 88, C.grey, 0.5);
      else if (!board.rows.length) S.text('NO SCORES YET', m, y + 88, C.grey, 0.5);
      else {
        board.rows.forEach((r, i) => {
          const me = board.mine && board.mine.rank === r.rank && board.mine.userId === r.userId, c = me ? C.yellow : C.white, ry = y + 75 + i * 10, v = String(Math.round(Number(r.value) || 0));
          let name = String(r.username || r.displayName || r.name || (me ? 'YOU' : '')).toUpperCase().replace(/[^A-Z0-9_.\-]/g, '');
          const max = p.w - 34 - S.textWidth(v); while (name && S.textWidth(name) > max) name = name.slice(0, -1);
          S.text(r.rank || i + 1, p.x + 8, ry, c); S.text(name, p.x + 18, ry, c); S.text(v, p.x + p.w - 8, ry, c, 1);
        });
        if (board.mine && board.mine.rank > 3) S.text('YOUR RANK #' + board.mine.rank, m, y + 106, C.yellow, 0.5);
      }
      if (restartReady() && blinkOn()) S.text('TAP TO PLAY AGAIN', m, y + 119, C.white, 0.5);
    }
    function render() {
      if (disposed) return;
      fitCanvas(); S.px.set(L.bg);
      for (const f of snow) { const x = f.x * L.w + Math.sin(clock * 0.7 + f.p) * 3, y = L.hud + 2 + f.y * (L.base + 14 - L.hud); if (y < L.hill[clampTo(Math.round(x), 0, L.w - 1)]) S.dot(x, y, C.grey); }
      drawTrees();
      drawSleigh();
      for (const p of sim.presents) drawPresent(p, p.x + L.fx);
      for (const q of V.sunk) { const s = ART[q.type], y = Math.round(q.y + Math.max(0, q.t - 0.5) * 14); S.blit(s, Math.round(q.x + L.fx) - 5, y, q.t < 0.07 ? C.white : 0, 0, clampTo(q.ground + 1 - y, 0, s.h)); }
      for (const b of V.bits) S.dot(b.x + L.fx, b.y, b.c);
      for (const f of V.floats) S.text(f.text, f.x + L.fx, f.y - Math.max(0, f.t) * 22, f.c, 0.5, false, C.sky);
      drawHud();
      if (mode === 'title') drawTitle();
      if (mode === 'play' && V.banner > 0) S.text('WAVE ' + sim.wave, mid(), Math.round(mix(L.geo.rowY[2] + 22, L.sleighTop, 0.35)), C.white, 0.5, true, C.sky);
      if (mode === 'paused') { const y = Math.round(mix(L.hud, L.sleighTop, 0.5)) - 20; panel(40, y); if (resumeT) S.text(Math.ceil(resumeT / 0.4), mid(), y + 13, C.yellow, 0.5, true); else { S.text('PAUSED', mid(), y + 7, C.white, 0.5, true); S.text('TAP TO RESUME', mid(), y + 27, C.yellow, 0.5); } }
      if (mode === 'over') drawOver();
      g.putImageData(new ImageData(S.bytes, L.w, L.h), 0, 0);
    }

    // A resize or inset change that moves the field cannot keep a run fair, so
    // presents in the air are re-planned on the new field and nothing is lost.
    ctx.onResize(() => {
      if (!layout() || !sim) return;
      if (mode === 'title') { newSim(true); return; }
      sim.refit(L.geo); if (mode === 'play') pause();
    });
    layout(); newSim(true); render();
    ctx.game.loop({ update, render, onResume: () => { if (mode === 'play') pause(); } });
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    ctx.platform.ready();
    readBest();
    if (window.__SLD_DEV) window.__SLD = { get sim() { return sim; }, get mode() { return mode; }, get best() { return best; }, get board() { return board; }, L, V, S, audio, keys };
  }
};
