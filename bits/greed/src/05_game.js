// =====================================================================
// GREED — the Bit: input, HUD, run flow, feedback, persistence, records.
// =====================================================================
const SAVE_KEY = 'greed.v1';
const RECORD = { free: 'haul', daily: 'daily_haul' };
const fmt = n => Math.round(n).toLocaleString('en-US');
const metres = u => Math.round(u * CFG.M_PER_U);

window.plethoraBit = {
  meta: { title: 'GREED', runtime: 'plethora-bit@2', tags: ['arcade', 'survival', 'risk', 'underwater', '3d'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    const area = () => ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };

    // ---- persistence (device convenience; the leaderboard holds the durable best) ----
    const defaults = () => ({ v: 1, vault: 0, bestHaul: 0, deepest: 0, escapes: 0, runs: 0, daily: { day: '', best: 0 } });
    let save = defaults();
    try { const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null; if (s && typeof s === 'object' && s.v === 1) save = Object.assign(defaults(), s, { daily: Object.assign(defaults().daily, s.daily || {}) }); } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const todayKey = () => { const t = new Date(); return t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(); };

    // ---- surfaces ------------------------------------------------------------------
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
    const ui = ctx.createRoot({ className: 'greed', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `
<style>
.greed{font-family:'Bebas Neue','Oswald','Arial Narrow',sans-serif;color:#efe6c0;-webkit-user-select:none;user-select:none;pointer-events:none}
.greed .g-score{position:absolute;left:0;right:0;text-align:center;font-size:30px;letter-spacing:.14em;line-height:1;transition:opacity .4s;text-shadow:0 1px 12px rgba(0,0,0,.35)}
.greed .g-score.pulse{animation:gpulse .32s ease-out}
@keyframes gpulse{0%{transform:scale(1)}35%{transform:scale(1.18);color:#fff2c4}100%{transform:scale(1)}}
.greed .g-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .6s}
.greed .g-title h1{margin:0;font-weight:400;font-size:84px;letter-spacing:.32em;text-indent:.32em;line-height:.9;color:#f2e7b8;text-shadow:0 2px 30px rgba(40,30,0,.25)}
.greed .g-tag{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:19px;letter-spacing:.02em;color:#2b3326;margin-top:6px}
.greed .g-hint{position:absolute;left:0;right:0;text-align:center;font-size:15px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.82);transition:opacity .5s}
.greed .g-stats{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.22em;color:rgba(239,230,192,.55);transition:opacity .5s}
.greed .g-mode{pointer-events:auto;cursor:pointer;display:inline-block;padding:10px 14px;margin:0 2px;font-size:13px;letter-spacing:.26em;color:rgba(239,230,192,.45);background:none;border:0;font-family:inherit;-webkit-tap-highlight-color:transparent}
.greed .g-mode[aria-pressed=true]{color:#f2e0a0;text-decoration:underline;text-underline-offset:5px}
.greed .g-result{position:absolute;left:0;right:0;text-align:center;transition:opacity .5s}
.greed .g-r1{font-size:44px;letter-spacing:.2em;text-indent:.2em;color:#f2e7b8}
.greed .g-r2{font-size:30px;letter-spacing:.16em;text-indent:.16em;margin-top:4px}
.greed .g-r2.lost{color:#b9b39a;text-decoration:line-through;text-decoration-thickness:2px}
.greed .g-r3{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:19px;color:rgba(239,230,192,.8);margin-top:12px}
.greed .g-r4{font-size:13px;letter-spacing:.24em;color:rgba(239,230,192,.55);margin-top:18px;line-height:1.9}
.greed .g-r4 b{font-weight:400;color:#f2e0a0}
.greed .g-sub{position:absolute;left:0;right:0;text-align:center;font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:17px;color:rgba(239,230,192,.75);transition:opacity .6s}
.greed .hide{opacity:0}
.greed .gone{display:none}
</style>
<div class="g-score hide" aria-live="off">0</div>
<div class="g-title"><h1>GREED</h1><div class="g-tag">Take what you can. Leave before it notices.</div></div>
<div class="g-hint hide">HOLD TO DIVE &nbsp;·&nbsp; LET GO TO ESCAPE</div>
<div class="g-stats hide"><div class="g-statline"></div><div class="g-modes"><button class="g-mode" data-mode="free" aria-pressed="true">THE ABYSS</button><button class="g-mode" data-mode="daily" aria-pressed="false">TODAY'S ABYSS</button></div></div>
<div class="g-result hide gone"><div class="g-r1"></div><div class="g-r2"></div><div class="g-r3"></div><div class="g-r4"></div></div>
<div class="g-sub hide"></div>`;
    const $ = s => ui.querySelector(s);
    const H = { score: $('.g-score'), title: $('.g-title'), hint: $('.g-hint'), stats: $('.g-stats'), statline: $('.g-statline'), result: $('.g-result'), r1: $('.g-r1'), r2: $('.g-r2'), r3: $('.g-r3'), r4: $('.g-r4'), sub: $('.g-sub'), modes: ui.querySelectorAll('.g-mode') };

    // ---- boot: library, renderer --------------------------------------------------
    let THREE;
    const bootFail = (stage, err) => {
      try { ctx.platform.error({ stage, message: String((err && err.message) || err) }); } catch (e) { }
      H.title.querySelector('.g-tag').textContent = stage === 'library' ? 'The abyss could not load. Check your connection and reopen.' : 'This device could not draw the abyss.';
      try { ctx.platform.ready(); } catch (e) { }
    };
    try { THREE = await ctx.importModule('three', '0.164.1'); } catch (e) { bootFail('library', e); return; }
    if (destroyed) return;
    const sim = createSim();
    let R;
    Art.surface = () => { const c = ctx.createCanvas2D({ input: 'passthrough' }); c.style.display = 'none'; return c; };
    try { R = createRenderer(THREE, canvas, ctx, sim); } catch (e) { bootFail('renderer', e); return; }
    ctx.onDestroy(() => R.dispose());
    const audio = createAudio(!!caps.audio);
    ctx.onDestroy(() => audio.close());
    const fontsReady = [];
    try { fontsReady.push(ctx.loadFont('Bebas Neue', 'bebas-neue', '1.0.0', { weight: '400', style: 'normal' })); } catch (e) { }
    try { fontsReady.push(ctx.loadFont('Cormorant Garamond', 'cormorant-garamond', '1.0.0', { weight: '300', style: 'italic' })); } catch (e) { }
    Promise.allSettled(fontsReady).then(() => { if (!destroyed) R.redrawSign(); });

    const haptic = k => { try { if (caps.haptics) ctx.platform.haptic(k); } catch (e) { } };
    const scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null;
    let music = null;
    const startMusic = () => {
      if (music || !caps.backgroundMusic || !ctx.music) return;
      try { ctx.music.unlock(); music = ctx.music.play({ preset: 'drone', volume: 0.16, intensity: 0.15, fadeInMs: 3000, scale: 'minor' }); } catch (e) { music = null; }
    };

    // ---- run setup ---------------------------------------------------------------
    let mode = 'free', attempt = 0;
    const seedFor = m => (window.__GREED_DEV && window.__GREED_SEEDS && window.__GREED_SEEDS.length ? window.__GREED_SEEDS.shift() : m === 'daily' ? dailySeed() : (Math.random() * 4294967296) >>> 0);
    function newRun() {
      sim.reset(seedFor(mode), mode);
      R.buildWorld(sim.world);
      R.resetRun();
      run = { minGap: 99, slow: 0, resultShownAt: 0, lockUntil: 0, endT: 0, submitted: false, newBest: false, prevBest: save.bestHaul };
      if (scoreTrack) try { scoreTrack.reset(); } catch (e) { }
      shownHaul = 0; H.score.textContent = '0';
    }
    let run = {};
    let shownHaul = 0;
    let screen = 'title'; // title | play | result
    newRun();
    R.intro = 1;

    // ---- layout --------------------------------------------------------------------
    function layout() {
      const a = area(), h = ctx.height;
      R.layout(ctx.width, ctx.height);
      H.score.style.top = (a.top + 14) + 'px';
      H.title.style.top = Math.max(a.top + 40, h * 0.13) + 'px';
      H.title.querySelector('h1').style.fontSize = Math.min(84, ctx.width * 0.2) + 'px';
      H.hint.style.top = (h * 0.6) + 'px';
      H.stats.style.bottom = (a.bottom + 10) + 'px';
      H.result.style.top = Math.max(a.top + 60, h * 0.3) + 'px';
      H.sub.style.bottom = (a.bottom + 22) + 'px';
    }
    ctx.onResize(layout, { immediate: true });

    function showTitle(on) {
      H.title.classList.toggle('hide', !on);
      H.hint.classList.toggle('hide', !on);
      H.stats.classList.toggle('hide', !on);
      if (on) {
        const parts = [];
        if (save.vault > 0) parts.push('VAULT ' + fmt(save.vault));
        if (save.bestHaul > 0) parts.push('BEST ' + fmt(save.bestHaul));
        if (save.deepest > 0) parts.push(metres(save.deepest) + ' M');
        if (save.escapes > 0) parts.push(save.escapes + (save.escapes === 1 ? ' ESCAPE' : ' ESCAPES'));
        H.statline.textContent = parts.join('  ·  ');
      }
    }
    function setMode(m) {
      if (screen === 'play' || mode === m) return;
      mode = m;
      H.modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'));
      newRun();
      screen = 'title'; showResult(false); showTitle(true);
    }
    H.modes.forEach(b => ctx.listen(b, 'click', e => { e.stopPropagation(); audio.unlock(); setMode(b.dataset.mode); }));
    H.modes.forEach(b => ctx.listen(b, 'pointerdown', e => e.stopPropagation()));

    // ---- input: hold to dive, release to escape, drag to steer --------------------------
    let divePtr = null, steerPtr = null, anchorX = 0, anchorTx = 0, keyAxis = 0, keyDive = false;
    const GAIN = 1.35;
    function beginRun(fromKey) {
      if (screen === 'result') { if (performance.now() < run.lockUntil) return false; newRun(); showResult(false); }
      if (sim.state !== GS.READY) return false;
      if (!sim.begin()) return false;
      audio.unlock(); startMusic(); audio.start();
      screen = 'play'; R.intro = 0;
      showTitle(false); H.score.classList.remove('hide'); H.sub.classList.add('hide');
      attempt++;
      try { ctx.platform.start({ mode, attempt }); } catch (e) { }
      try { ctx.platform.interact({ type: 'dive' }); } catch (e) { }
      haptic('light');
      return true;
    }
    function anchor(clientX) { anchorX = clientX; anchorTx = sim.diver.tx - sim.diver.nudge; }
    function steerTo(clientX) {
      const upp = R.unitsPerPx() * GAIN;
      let tx = anchorTx + (clientX - anchorX) * upp;
      // re-anchor at the walls so reversing responds at once
      if (tx > CFG.HALF_W) { tx = CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      if (tx < -CFG.HALF_W) { tx = -CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      sim.steer(tx);
    }
    const local = e => { const r = canvas.getBoundingClientRect(); return e.clientX - r.left; };
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (sim.state === GS.READY || screen === 'result') {
        if (divePtr != null) return;          // a second finger never starts anything
        if (beginRun()) { divePtr = e.pointerId; anchor(local(e)); try { canvas.setPointerCapture(e.pointerId); } catch (er) { } }
        return;
      }
      if (sim.state === GS.ASCENDING) {
        // a new touch during the escape steers; it can never resume the dive
        steerPtr = e.pointerId; anchor(local(e)); try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
        return;
      }
      if (sim.isDiving() && divePtr == null) { divePtr = e.pointerId; anchor(local(e)); } // recovered pointer
    }, { passive: false });
    ctx.listen(canvas, 'pointermove', e => {
      if (e.pointerId === divePtr && sim.isDiving()) steerTo(local(e));
      else if (e.pointerId === steerPtr && sim.state === GS.ASCENDING) steerTo(local(e));
    });
    const up = e => {
      if (e.pointerId === divePtr) {
        divePtr = null;
        if (sim.isDiving()) commit();
      }
      if (e.pointerId === steerPtr) steerPtr = null;
    };
    ctx.listen(canvas, 'pointerup', up);
    ctx.listen(canvas, 'pointercancel', up);
    ctx.listen(canvas, 'lostpointercapture', up);
    ctx.listen(canvas, 'contextmenu', e => e.preventDefault());
    ctx.listen(window, 'keydown', e => {
      if (e.repeat) return;
      const k = e.key;
      if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault?.();
        if ((sim.state === GS.READY || screen === 'result') && !keyDive) { if (beginRun(true)) keyDive = true; }
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyAxis = -1;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keyAxis = 1;
      if (k === 'm' || k === 'M') { audio.setMuted(!audio.muted); try { if (music) music.setVolume(audio.muted ? 0 : 0.16); } catch (er) { } }
    });
    ctx.listen(window, 'keyup', e => {
      const k = e.key;
      if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') { if (keyDive) { keyDive = false; if (sim.isDiving()) commit(); } }
      if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyAxis < 0) keyAxis = 0;
      if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyAxis > 0) keyAxis = 0;
    });
    function commit() {
      if (!sim.isDiving()) return;
      const wasRun = sim.run.collected > 0 || sim.diver.y < -2.2;
      sim.release();
      if (!wasRun) { // let go at the surface: nothing happened, back to the title
        R.buildWorld(sim.world); R.resetRun();
        screen = 'title'; showTitle(true); H.score.classList.add('hide');
        return;
      }
      audio.release(); haptic('medium');
      try { ctx.platform.interact({ type: 'escape' }); } catch (e) { }
    }

    // ---- results -------------------------------------------------------------------
    function showResult(on) {
      H.result.classList.toggle('gone', !on);
      if (on) { void H.result.offsetWidth; H.result.classList.remove('hide'); } else H.result.classList.add('hide');
    }
    function contextLine(escaped) {
      const r = sim.run, c = sim.run.count;
      if (escaped) {
        if (r.haul === 0) return 'Nothing taken. Nothing noticed.';
        if (run.minGap < 2.5) return 'Its teeth closed on the water behind you.';
        if (c.abyssal > 0) return 'You carried a piece of the abyss into the light.';
        if (sim.creature.state < CS.AWAKE) return 'It never woke. Next time, go deeper.';
        return 'It sinks back into the dark, and waits.';
      }
      if (c.abyssal > 0) return 'Some things should stay below.';
      if (sim.state === GS.CAUGHT && sim.run.escapeT === 0) return 'You never turned back.';
      if (sim.diver.y > -20) return 'So close. The light was right there.';
      return 'One more was one too many.';
    }
    function finishRun() {
      const r = sim.run, escaped = r.result === 'escaped';
      save.runs++;
      save.deepest = Math.max(save.deepest, sim.diver.maxDepth);
      if (escaped) {
        save.vault += r.haul; save.escapes++;
        if (r.haul > save.bestHaul) { save.bestHaul = r.haul; run.newBest = r.haul > 0; }
        if (mode === 'daily') { const day = todayKey(); if (save.daily.day !== day) save.daily = { day, best: 0 }; save.daily.best = Math.max(save.daily.best, r.haul); }
      }
      persist();
      H.r1.textContent = escaped ? 'YOU GOT AWAY.' : 'TOO GREEDY.';
      H.r2.textContent = escaped ? fmt(r.haul) + ' BANKED.' : fmt(r.lost) + ' LOST.';
      H.r2.classList.toggle('lost', !escaped && r.lost > 0);
      if (!escaped && r.lost === 0) H.r2.textContent = 'NOTHING LOST.';
      H.r3.textContent = contextLine(escaped);
      const lines = [];
      if (escaped && run.newBest) lines.push('<b>NEW BEST HAUL</b>');
      lines.push(metres(sim.diver.maxDepth) + ' M DEEP  ·  VAULT ' + fmt(save.vault));
      lines.push('<span class="g-board"></span>');
      lines.push('HOLD TO DIVE AGAIN');
      H.r4.innerHTML = lines.join('<br>');
      showResult(true);
      screen = 'result';
      run.lockUntil = performance.now() + 650;
      H.score.classList.add('hide');
      // record: one submit per run, fenced to this attempt; replay never waits on it
      const myAttempt = attempt, banked = escaped ? r.haul : 0;
      if (scoreTrack && !run.submitted) {
        run.submitted = true;
        try { scoreTrack.set(banked); } catch (e) { }
        const ch = RECORD[mode];
        const board = H.r4.querySelector('.g-board');
        if (board) board.textContent = '';
        Promise.resolve().then(() => scoreTrack.submit(ch, { label: fmt(banked), metadata: { mode, depth: metres(sim.diver.maxDepth) } }))
          .then(() => scoreTrack.leaderboard(ch, { scope: 'global', period: mode === 'daily' ? 'daily' : 'all_time', limit: 3 }))
          .then(lb => {
            if (destroyed || myAttempt !== attempt || screen !== 'result') return;
            const el = H.r4.querySelector('.g-board'); if (!el || !lb) return;
            const rows = (lb.rows || lb.entries || []).slice(0, 3).map((x, i) => (i + 1) + '. ' + String(x.username || x.displayName || x.name || '—').slice(0, 14).toUpperCase() + ' ' + fmt(x.value != null ? x.value : x.score || 0));
            const me = lb.viewerRank && lb.viewerRank.rank != null ? '  ·  YOU #' + lb.viewerRank.rank : '';
            el.textContent = rows.length ? rows.join('   ') + me : '';
          })
          .catch(err => {
            if (destroyed || myAttempt !== attempt) return;
            const el = H.r4.querySelector('.g-board'); if (el) el.textContent = 'BOARD UNAVAILABLE';
            try { ctx.platform.error({ stage: 'record', message: String((err && (err.code || err.message)) || err) }); } catch (e) { }
          });
      }
      try { if (escaped) ctx.platform.complete({ score: r.haul, mode, depth: metres(sim.diver.maxDepth) }); else ctx.platform.fail({ score: 0, lost: r.lost, mode }); } catch (e) { }
      if (escaped && run.newBest && r.haul >= 300) { try { ctx.pulse.complete({ score: r.haul, result: 'escaped', mode, implicitText: 'Got away with ' + fmt(r.haul) + ' from ' + metres(sim.diver.maxDepth) + ' m' }); } catch (e) { } }
    }

    // ---- events from the simulation -> feedback -----------------------------------------
    const panOf = x => clamp(x / CFG.HALF_W, -1, 1) * 0.6;
    const RGB = { pearl: [1, 0.9, 0.6], relic: [1, 0.78, 0.35], abyssal: [0.6, 0.9, 1] };
    function onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'collect':
            R.collected(e.id);
            R.burst(e.x, e.y, RGB[e.kind], e.kind === 'abyssal' ? 40 : e.kind === 'relic' ? 22 : 10, e.kind === 'abyssal' ? 4 : 2.5, e.kind === 'pearl' ? 0.8 : 1.2);
            if (e.kind === 'pearl') { audio.pearl(panOf(e.x)); haptic('light'); }
            else if (e.kind === 'relic') { audio.relic(panOf(e.x)); haptic('medium'); }
            else { audio.abyssal(panOf(e.x)); haptic('success'); R.flash(0.35); try { ctx.platform.milestone('abyssal'); } catch (er) { } }
            H.score.classList.remove('pulse'); void H.score.offsetWidth; H.score.classList.add('pulse');
            try { ctx.platform.interact({ type: 'collect', kind: e.kind }); } catch (er) { }
            break;
          case 'cstate':
            if (e.to === CS.CURIOUS && e.from === CS.DORMANT) audio.eyeOpen();
            if (e.to === CS.AWAKE && e.from < CS.AWAKE) audio.awake();
            if (e.to === CS.HUNTING) { audio.hunting(); haptic('warning'); try { ctx.platform.milestone('hunted'); } catch (er) { } if (music) try { music.duck(0.6, 1200); } catch (er) { } }
            break;
          case 'attack':
            if (e.kind === 'lunge' && e.phase === 'telegraph') { audio.lungeTele(); haptic('warning'); }
            if (e.kind === 'lunge' && e.phase === 'execute') audio.lungeGo();
            if (e.kind === 'sweep' && e.phase === 'telegraph') audio.sweepTele(sim.creature.attack ? sim.creature.attack.side * 0.7 : 0);
            if (e.kind === 'sweep' && e.phase === 'execute') audio.sweepGo(sim.creature.attack ? -sim.creature.attack.side * 0.5 : 0);
            if (e.kind === 'current' && e.phase === 'telegraph') audio.currentTele(sim.creature.attack ? -sim.creature.attack.dir * 0.6 : 0);
            if (e.kind === 'current' && e.phase === 'execute') audio.currentGo(sim.creature.attack ? sim.creature.attack.dir * 0.6 : 0);
            break;
          case 'dodge':
            audio.dodge(e.close);
            if (e.close) { run.slow = 0.32; R.push(1); R.burst(sim.diver.x, sim.diver.y, [1, 0.95, 0.75], 14, 3, 0.8); haptic('light'); }
            break;
          case 'hit': audio.hit(); haptic('heavy'); R.burst(sim.diver.x, sim.diver.y, [0.8, 0.85, 0.8], 16, 3, 1); break;
          case 'struck': audio.hit(); haptic('medium'); break;
          case 'sting': audio.sting(); haptic('light'); R.burst(e.x, e.y, [0.6, 0.9, 1], 10, 2, 0.8); break;
          case 'blocked': audio.blocked(); haptic('medium'); R.burst(e.x, e.y, [0.7, 0.7, 0.6], 24, 3.5, 1.2); break;
          case 'debris': audio.debris(panOf(e.x)); break;
          case 'pinned': haptic('warning'); break;
          case 'caught':
            audio.caught(); haptic('error'); R.onCaught(); run.endT = 1.5;
            if (music) try { music.duck(0.9, 2500); } catch (er) { }
            break;
          case 'escaped':
            audio.escaped(); haptic('success'); R.onEscaped(); R.flash(0.5); run.endT = 1.1;
            R.burst(sim.diver.x, sim.diver.y + 0.4, [1, 0.95, 0.75], 30, 3, 1);
            break;
        }
      }
    }

    // ---- loop -----------------------------------------------------------------------
    const STEP = 1 / 120;
    let acc = 0, lastThreat = 0;
    function tick(dtMs) {
      if (destroyed) return;
      let dt = Math.min(0.1, dtMs / 1000);
      // a brief slow moment after a genuinely close escape from the jaws
      let scale = 1;
      if (run.slow > 0) { run.slow -= dt; scale = 0.35; }
      if (keyAxis !== 0 && (sim.isDiving() || sim.state === GS.ASCENDING)) sim.steer(sim.diver.tx + keyAxis * 9 * dt);
      acc += dt * scale;
      let n = 0;
      while (acc >= STEP && n++ < 16) {
        sim.step(STEP);
        acc -= STEP;
        const ev = sim.drain();
        if (ev.length) onEvents(ev);
      }
      if (sim.state === GS.ASCENDING) run.minGap = Math.min(run.minGap, sim.diver.y - sim.creature.y);
      // score display follows the haul quickly
      const haul = sim.run.haul;
      if (shownHaul !== haul) { shownHaul = haul > shownHaul ? Math.min(haul, shownHaul + Math.max(1, (haul - shownHaul) * dt * 14)) : haul; H.score.textContent = fmt(shownHaul); }
      if (scoreTrack && (sim.isDiving() || sim.state === GS.ASCENDING)) { try { if (scoreTrack.value !== haul) scoreTrack.set(haul); } catch (e) { } }
      // end-of-run sequence: impact, darkness, then the result
      if (run.endT > 0) {
        run.endT -= dt;
        if (sim.state === GS.CAUGHT) R.setFade(run.endT < 1.1 ? 0.92 : 0);
        if (run.endT <= 0) { sim.finish(); if (sim.state === GS.OVER) { if (sim.run.result === 'caught') R.setFade(0.6); finishRun(); } }
      }
      const depth = clamp(-sim.diver.y / 140, 0, 1);
      const threat = R.threat || 0;
      audio.update(dt, depth, threat, clamp(sim.aware / 75, 0, 1), sim.creature.attack ? 1 : 0);
      if (music && Math.abs(threat - lastThreat) > 0.08) { lastThreat = threat; try { music.setIntensity(0.15 + threat * 0.6, { fadeMs: 600 }); } catch (e) { } }
      R.render(dt, sim);
    }
    // first frame, then ready
    R.render(0.016, sim);
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: dtMs => tick(dtMs) });
    else ctx.onFrame(dtMs => tick(dtMs));
    ctx.timeout(() => { if (screen === 'title') { H.hint.classList.remove('hide'); H.stats.classList.remove('hide'); showTitle(true); } }, 1800);
    showTitle(true); H.hint.classList.add('hide'); H.stats.classList.add('hide');

    // dev hooks for the headless tests
    if (window.__GREED_DEV) window.__greed = { sim, R, get screen() { return screen; }, setMode, save: () => save, toScreen: (x, y) => R.worldToScreen(x, y, {}) };
  }
};
