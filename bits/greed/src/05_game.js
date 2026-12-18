// =====================================================================
// GREED — the Bit: input, minimal HUD, run flow, feedback, persistence,
// records and local playtest metrics.
// =====================================================================
const SAVE_KEY = 'greed.v3';
const RECORD = { free: 'banked', daily: 'daily_banked' };
const fmt = n => Math.round(n).toLocaleString('en-US');
const CAUSE_TEXT = { jelly: 'STUNG BY A DEATH JELLY', monster: 'TAKEN BY THE DEEP', oxygen: 'OUT OF AIR' };
const O2_SEGS = 10;

window.plethoraBit = {
  meta: { title: 'GREED', runtime: 'plethora-bit@2', tags: ['arcade', 'one-touch', 'risk', 'push-your-luck', 'underwater', '3d'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    const area = () => ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 };

    // ---- persistence: one record per device; written once per finished run ----------
    const blankMetrics = () => ({ runs: 0, timeS: 0, depthM: 0, deaths: { jelly: 0, monster: 0, oxygen: 0 }, dives: 0, banks: 0, lost: 0, vents: 0, ventsMissed: 0, shocks: 0, steals: 0, graceSaves: 0, attacks: 0, dodges: 0, nearMisses: 0, treasure: { pearl: 0, relic: 0, abyssal: 0 }, diveS: 0, escapeS: 0, earlyDeaths: 0, restarts: 0, quickRestarts: 0, gapS: 0, bests: 0, bestGain: 0 });
    const defaults = () => ({ v: 3, best: 0, deepest: 0, runs: 0, daily: { day: '', best: 0 }, metrics: blankMetrics() });
    let save = defaults();
    try {
      const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null;
      if (s && typeof s === 'object' && s.v === 3) {
        const d = defaults();
        save = Object.assign(d, s, { daily: Object.assign(d.daily, s.daily || {}), metrics: Object.assign(blankMetrics(), s.metrics || {}) });
        const bm = blankMetrics();
        save.metrics.deaths = Object.assign(bm.deaths, (s.metrics || {}).deaths || {});
        save.metrics.treasure = Object.assign(bm.treasure, (s.metrics || {}).treasure || {});
        for (const k of ['best', 'deepest', 'runs']) if (!(save[k] >= 0)) save[k] = 0;
      }
    } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const todayKey = () => { const t = new Date(); return t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(); };

    // ---- surfaces ------------------------------------------------------------------
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
    const ui = ctx.createRoot({ className: 'greed', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `
<style>
.greed{font-family:'Bebas Neue','Oswald','Arial Narrow',sans-serif;color:#efe6c0;-webkit-user-select:none;user-select:none;pointer-events:none}
.greed .g-score{position:absolute;left:0;right:0;text-align:center;font-size:26px;letter-spacing:.16em;text-indent:.16em;line-height:1;transition:opacity .4s;text-shadow:0 1px 10px rgba(0,0,0,.35);font-variant-numeric:tabular-nums}
.greed .g-score.pulse{animation:gpulse .32s ease-out}
@keyframes gpulse{0%{transform:scale(1)}35%{transform:scale(1.14);color:#fff2c4}100%{transform:scale(1)}}
.greed .g-mult{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.3em;text-indent:.3em;color:rgba(242,224,160,.8);transition:opacity .35s}
.greed .g-o2{position:absolute;width:3px;display:flex;flex-direction:column-reverse;gap:3px;transition:opacity .5s}
.greed .g-o2 i{flex:1;border-radius:1px;background:rgba(239,226,176,.78);transition:background .25s,opacity .25s}
.greed .g-o2 i.off{background:rgba(239,226,176,.12)}
.greed .g-o2.low i:not(.off){background:rgba(214,164,110,.85)}
.greed .g-o2.crit{animation:gcrit .5s steps(2) infinite}
.greed .g-o2 b{position:absolute;left:-4px;width:11px;height:2px;background:rgba(250,214,150,.9);border-radius:1px;transition:bottom .2s linear,opacity .3s;opacity:0}
.greed .g-o2.warn b{background:#ffb48a;box-shadow:0 0 6px rgba(255,160,110,.8)}
.greed .g-up{position:absolute;width:20px;text-align:center;font-size:13px;color:#ffc79a;letter-spacing:0;transition:opacity .3s}
.greed .g-sub{position:absolute;left:0;right:0;text-align:center;font-size:12px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.55);transition:opacity .4s}
.greed .g-score.bank{color:#f6d57a}
.greed .g-fly{position:absolute;left:0;right:0;text-align:center;font-size:20px;letter-spacing:.14em;color:#f6d57a;opacity:0;pointer-events:none}
.greed .g-fly.go{animation:gfly 1.1s ease-out}
@keyframes gfly{0%{opacity:0;transform:translateY(8px)}20%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}
.greed .g-fly.lost{color:#e79b7d}
@keyframes gcrit{50%{opacity:.25}}
.greed .g-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .6s}
.greed .g-title h1{margin:0;font-weight:400;font-size:84px;letter-spacing:.32em;text-indent:.32em;line-height:.9;color:#f2e7b8;text-shadow:0 2px 30px rgba(40,30,0,.25)}
.greed .g-tag{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:19px;letter-spacing:.02em;color:#2b3326;margin-top:6px}
.greed .g-hint{position:absolute;left:0;right:0;text-align:center;font-size:15px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.9);text-shadow:0 0 8px rgba(30,28,10,.55),0 1px 2px rgba(30,28,10,.5);transition:opacity .5s}
.greed .g-stats{position:absolute;left:0;right:0;text-align:center;font-size:13px;letter-spacing:.22em;color:rgba(239,230,192,.55);transition:opacity .5s}
.greed .g-mode{pointer-events:auto;cursor:pointer;display:inline-block;padding:10px 14px;margin:0 2px;font-size:13px;letter-spacing:.26em;color:rgba(239,230,192,.45);background:none;border:0;font-family:inherit;-webkit-tap-highlight-color:transparent}
.greed .g-mode[aria-pressed=true]{color:#f2e0a0;text-decoration:underline;text-underline-offset:5px}
.greed .g-result{position:absolute;left:0;right:0;text-align:center;transition:opacity .5s}
.greed .g-k{font-size:12px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.5);margin-top:18px}
.greed .g-v{font-size:28px;letter-spacing:.14em;text-indent:.14em;color:#f2e7b8;line-height:1.1}
.greed .g-v.big{font-size:54px;letter-spacing:.1em;text-indent:.1em}
.greed .g-v.new{color:#f6d57a}
.greed .g-cause{font-size:15px;letter-spacing:.3em;text-indent:.3em;color:rgba(222,196,150,.85);margin-top:22px}
.greed .g-again{font-size:14px;letter-spacing:.34em;text-indent:.34em;color:rgba(239,230,192,.7);margin-top:34px;transition:opacity .3s}
.greed .hide{opacity:0}
.greed .gone{display:none}
</style>
<div class="g-score hide" aria-live="off">0</div>
<div class="g-mult hide"></div>
<div class="g-sub hide">BANKED</div>
<div class="g-fly"></div>
<div class="g-o2 hide" aria-hidden="true">${'<i></i>'.repeat(O2_SEGS)}<b></b></div>
<div class="g-up hide" aria-hidden="true">▲</div>
<div class="g-title"><h1>GREED</h1><div class="g-tag">The more you want, the deeper you go.</div></div>
<div class="g-hint hide">HOLD TO DIVE · LET GO TO ESCAPE</div>
<div class="g-stats hide"><div class="g-statline"></div><div class="g-modes"><button class="g-mode" data-mode="free" aria-pressed="true">THE ABYSS</button><button class="g-mode" data-mode="daily" aria-pressed="false">TODAY'S ABYSS</button></div></div>
<div class="g-result hide gone">
  <div class="g-k" style="margin-top:0">FINAL SCORE</div><div class="g-v big g-rs"></div>
  <div class="g-k">DEPTH REACHED</div><div class="g-v g-rd"></div>
  <div class="g-k">PERSONAL BEST</div><div class="g-v g-rb"></div>
  <div class="g-cause"></div>
  <div class="g-again">HOLD TO DIVE AGAIN</div>
</div>`;
    const $ = s => ui.querySelector(s);
    const H = {
      score: $('.g-score'), mult: $('.g-mult'), o2: $('.g-o2'), segs: ui.querySelectorAll('.g-o2 i'), notch: $('.g-o2 b'), up: $('.g-up'), sub: $('.g-sub'), fly: $('.g-fly'), title: $('.g-title'), hint: $('.g-hint'), stats: $('.g-stats'), statline: $('.g-statline'),
      result: $('.g-result'), rs: $('.g-rs'), rd: $('.g-rd'), rb: $('.g-rb'), cause: $('.g-cause'), again: $('.g-again'), modes: ui.querySelectorAll('.g-mode')
    };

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
    // the durable best is the accepted record standing; the device save is only a fallback
    const cloudBest = { free: null, daily: null };
    const PERIOD = { free: 'all_time', daily: 'daily' };
    function readStanding(m) {
      if (!scoreTrack || !scoreTrack.rank) return;
      Promise.resolve().then(() => scoreTrack.rank(RECORD[m], { scope: 'global', period: PERIOD[m] }))
        .then(st => { if (destroyed || !st) return; const v = st.viewerRank && st.viewerRank.value; if (v != null && isFinite(v)) { cloudBest[m] = Math.max(cloudBest[m] || 0, +v); if (screen === 'title') showTitle(true); } })
        .catch(() => { }); // a failed read is not an empty board: keep what we have
    }
    const localBest = m => m === 'daily' ? (save.daily.day === todayKey() ? save.daily.best : 0) : save.best;
    const bestFor = m => cloudBest[m] != null ? cloudBest[m] : localBest(m);
    let music = null;
    const startMusic = () => {
      if (music || !caps.backgroundMusic || !ctx.music) return;
      try { ctx.music.unlock(); music = ctx.music.play({ preset: 'drone', volume: 0.16, intensity: 0.15, fadeInMs: 3000, scale: 'minor' }); } catch (e) { music = null; }
    };

    // ---- run setup ---------------------------------------------------------------
    let mode = 'free', attempt = 0, lastEndAt = 0;
    const seedFor = m => (window.__GREED_DEV && window.__GREED_SEEDS && window.__GREED_SEEDS.length ? window.__GREED_SEEDS.shift() : m === 'daily' ? dailySeed() : (Math.random() * 4294967296) >>> 0);
    let run = {}, shownScore = -1, hudMode = '', screen = 'title'; // title | play | result
    function newRun() {
      sim.reset(seedFor(mode), mode);
      R.resetRun(); R.snapCamera();
      run = { lockUntil: 0, submitted: false, finished: false, slow: 0, newBest: false, prevBest: save.best, multT: 0 };
      if (scoreTrack) try { scoreTrack.reset(); } catch (e) { }
      shownScore = -1; hudMode = ''; setScore(0);
    }
    newRun();

    // ---- layout --------------------------------------------------------------------
    function layout() {
      const a = area(), h = ctx.height;
      R.layout(ctx.width, ctx.height);
      H.score.style.top = (a.top + 14) + 'px';
      H.mult.style.top = (a.top + 44) + 'px';
      H.sub.style.top = (a.top + 44) + 'px';
      H.fly.style.top = (a.top + 40) + 'px';
      const gh = Math.round(h * 0.26);
      H.o2.style.left = (a.left + 12) + 'px';
      H.o2.style.top = Math.round(a.top + (h - a.top - a.bottom) * 0.5 - gh / 2) + 'px';
      H.o2.style.height = gh + 'px';
      H.up.style.left = (a.left + 2) + 'px';
      H.up.style.top = Math.round(a.top + (h - a.top - a.bottom) * 0.5 - gh / 2 - 24) + 'px';
      H.title.style.top = Math.max(a.top + 40, h * 0.13) + 'px';
      H.title.querySelector('h1').style.fontSize = Math.min(84, ctx.width * 0.2) + 'px';
      H.hint.style.top = Math.min(h * 0.74, h - a.bottom - 92) + 'px';
      H.hint.style.fontSize = (ctx.width < 360 ? 13 : 15) + 'px';
      H.stats.style.bottom = (a.bottom + 10) + 'px';
      H.result.style.top = Math.max(a.top + 50, h * 0.22) + 'px';
      R.snapCamera();
    }
    ctx.onResize(layout, { immediate: true });

    function showTitle(on) {
      H.title.classList.toggle('hide', !on);
      H.hint.classList.toggle('hide', !on);
      H.stats.classList.toggle('hide', !on);
      if (on) {
        const parts = [];
        const best = bestFor(mode);
        if (best > 0) parts.push((mode === 'daily' ? 'TODAY ' : 'BEST ') + fmt(best));
        if (save.deepest > 0) parts.push(Math.round(save.deepest) + ' M');
        H.statline.textContent = parts.join('  ·  ');
      }
    }
    function showHud(on) { H.score.classList.toggle('hide', !on); H.o2.classList.toggle('hide', !on); if (!on) { H.mult.classList.add('hide'); H.sub.classList.add('hide'); H.up.classList.add('hide'); } }
    function setMode(m) {
      if (screen === 'play' || mode === m) return;
      mode = m;
      H.modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'));
      newRun();
      screen = 'title'; showResult(false); showTitle(true);
      readStanding(m);
    }
    H.modes.forEach(b => ctx.listen(b, 'click', e => { e.stopPropagation(); audio.unlock(); setMode(b.dataset.mode); }));
    H.modes.forEach(b => ctx.listen(b, 'pointerdown', e => e.stopPropagation()));

    // ---- start / retry -------------------------------------------------------------
    function beginRun() {
      if (screen === 'result') { if (performance.now() < run.lockUntil) return false; newRun(); showResult(false); }
      if (sim.state !== GS.READY) return false;
      if (!sim.beginDive()) return false;
      audio.unlock(); startMusic(); audio.start();
      screen = 'play';
      showTitle(false); showHud(true);
      attempt++;
      // time between runs and immediate restarts (local playtest metrics only)
      if (lastEndAt) { const gap = (performance.now() - lastEndAt) / 1000; save.metrics.restarts++; save.metrics.gapS += gap; if (gap < 4) save.metrics.quickRestarts++; lastEndAt = 0; persist(); }
      try { ctx.platform.start({ mode, attempt }); } catch (e) { }
      try { ctx.platform.interact({ type: 'dive' }); } catch (e) { }
      haptic('light');
      return true;
    }

    // ---- input: hold anywhere to dive, let go to escape; drag sideways to steer -------
    // A press only ever starts a dive from the pocket: one made during the escape steers
    // and never dives on its own when the pocket is reached (no stuck input).
    let ptr = null, armed = false, anchorX = 0, anchorTx = 0, keyAxis = 0, keyHold = false;
    const GAIN = 1.35;
    function anchor(clientX) { anchorX = clientX; anchorTx = sim.diver.tx - sim.diver.nudge; }
    function steerTo(clientX) {
      const upp = R.unitsPerPx() * GAIN;
      let tx = anchorTx + (clientX - anchorX) * upp;
      // re-anchor at the walls so reversing responds at once
      if (tx > CFG.HALF_W) { tx = CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      if (tx < -CFG.HALF_W) { tx = -CFG.HALF_W; anchorTx = tx; anchorX = clientX; }
      sim.steer(tx);
    }
    function press() {
      // the first touch of a run, or a dive from a safe pocket
      if (screen !== 'play') return beginRun();
      if (sim.state === GS.POCKET) { if (sim.beginDive()) { haptic('light'); try { ctx.platform.interact({ type: 'dive' }); } catch (e) { } } return true; }
      return false;
    }
    function letGo() { if (sim.state === GS.DIVING) sim.escape(); }
    const local = e => { const r = canvas.getBoundingClientRect(); return e.clientX - r.left; };
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (ptr != null) return; // a second finger never does anything
      if (screen === 'result' && performance.now() < run.lockUntil) return;
      ptr = e.pointerId;
      // pressed in the pocket (or while banking): this hold is a dive
      armed = screen !== 'play' || sim.state === GS.POCKET || sim.state === GS.BANKING;
      if (armed && (screen !== 'play' || sim.state === GS.POCKET)) { press(); armed = false; }
      anchor(local(e));
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    }, { passive: false });
    ctx.listen(canvas, 'pointermove', e => { if (e.pointerId === ptr && sim.isPlaying() && sim.state !== GS.BANKING) steerTo(local(e)); });
    // lifting the finger (or losing it to the system) is always a release
    const up = e => { if (e.pointerId !== ptr) return; ptr = null; armed = false; letGo(); };
    ctx.listen(canvas, 'pointerup', up);
    ctx.listen(canvas, 'pointercancel', up);
    ctx.listen(canvas, 'lostpointercapture', up);
    ctx.listen(window, 'blur', () => { if (ptr != null) { ptr = null; armed = false; letGo(); } keyHold = false; keyAxis = 0; });
    ctx.listen(canvas, 'contextmenu', e => e.preventDefault());
    ctx.listen(window, 'keydown', e => {
      const k = e.key;
      if (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') {
        if (e.preventDefault) e.preventDefault();
        if (e.repeat || keyHold) return;
        keyHold = true;
        if (screen === 'play' && sim.state === GS.BANKING) armed = true; else press();
        return;
      }
      if (e.repeat) return;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyAxis = -1;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keyAxis = 1;
      if (k === 'm' || k === 'M') { audio.setMuted(!audio.muted); try { if (music) music.setVolume(audio.muted ? 0 : 0.16); } catch (er) { } }
    });
    ctx.listen(window, 'keyup', e => {
      const k = e.key;
      if (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') { keyHold = false; if (ptr == null) { armed = false; letGo(); } }
      if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyAxis < 0) keyAxis = 0;
      if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyAxis > 0) keyAxis = 0;
    });

    // ---- HUD: the unbanked haul (or the banked total in the pocket) and the air ---------

    function setScore(v) { v = Math.floor(v); if (v !== shownScore) { shownScore = v; H.score.textContent = fmt(v); } }
    function hudScore() {
      const inPocket = sim.state === GS.POCKET || sim.state === GS.BANKING;
      const m = inPocket ? 'bank' : 'haul';
      if (m !== hudMode) { hudMode = m; H.score.classList.toggle('bank', inPocket); H.sub.classList.toggle('hide', !inPocket || sim.run.banked <= 0); if (inPocket) H.mult.classList.add('hide'); }
      if (inPocket && sim.run.banked > 0) H.sub.classList.remove('hide');
      setScore(inPocket ? sim.run.banked : sim.dive.haul);
    }
    let o2Shown = -1, o2Cls = '', notchShown = -1, upShown = false;
    function hudO2() {
      const f = clamp(sim.o2 / CFG.O2.max, 0, 1), on = Math.ceil(f * O2_SEGS - 1e-6);
      if (on !== o2Shown) { o2Shown = on; H.segs.forEach((s, i) => s.classList.toggle('off', i >= on)); }
      // the notch: what the way back to the pocket costs from here
      const active = sim.active(), rf = active ? sim.retFrac() : 0;
      const warn = active && sim.o2s() < sim.retS() + CFG.O2.warnS;
      const cls = sim.grace >= 0 ? 'crit' : f < 0.25 || warn ? 'low' : '';
      if (cls !== o2Cls) { H.o2.classList.remove('low', 'crit'); if (cls) H.o2.classList.add(cls); o2Cls = cls; }
      const np = Math.round(rf * 1000);
      if (np !== notchShown) { notchShown = np; H.notch.style.bottom = (rf * 100).toFixed(1) + '%'; H.notch.style.opacity = rf > 0.04 ? '1' : '0'; }
      H.o2.classList.toggle('warn', warn);
      const showUp = warn && sim.state === GS.DIVING;
      if (showUp !== upShown) { upShown = showUp; H.up.classList.toggle('hide', !showUp); }
    }
    function fly(text, lost) {
      H.fly.textContent = text; H.fly.classList.toggle('lost', !!lost);
      H.fly.classList.remove('go'); void H.fly.offsetWidth; H.fly.classList.add('go');
    }

    // ---- results -------------------------------------------------------------------
    function showResult(on) {
      H.result.classList.toggle('gone', !on);
      if (on) { void H.result.offsetWidth; H.result.classList.remove('hide'); } else H.result.classList.add('hide');
    }
    function finishRun() {
      if (run.finished) return;
      run.finished = true;
      const r = sim.run, score = r.banked, depth = Math.round(r.depthM);
      // persistence: personal best, deepest, local metrics
      save.runs++;
      const prevBest = bestFor(mode);
      run.newBest = score > prevBest && score > 0;
      if (score > save.best) save.best = score;
      if (cloudBest[mode] != null) cloudBest[mode] = Math.max(cloudBest[mode], score);
      save.deepest = Math.max(save.deepest, depth);
      if (mode === 'daily') { const day = todayKey(); if (save.daily.day !== day) save.daily = { day, best: 0 }; save.daily.best = Math.max(save.daily.best, score); }
      const M = save.metrics;
      M.runs++; M.timeS += sim.runT; M.depthM += r.depthM; M.deaths[r.cause] = (M.deaths[r.cause] || 0) + 1;
      M.dives += r.dives; M.banks += r.banks; M.lost += r.lost; M.vents += r.vents; M.ventsMissed += r.ventsMissed; M.shocks += r.shocks; M.steals += r.steals;
      M.graceSaves += r.graceSaves; M.attacks += r.attacks; M.dodges += r.dodges; M.nearMisses += r.nearMisses;
      for (const v of r.diveS) M.diveS += v; for (const v of r.escapeS) M.escapeS += v;
      for (const k of ['pearl', 'relic', 'abyssal']) M.treasure[k] += r.count[k];
      if (sim.runT < 20) M.earlyDeaths++;
      if (run.newBest) { M.bests++; M.bestGain += score - prevBest; }
      lastEndAt = performance.now();
      persist();

      H.rs.textContent = fmt(score);
      H.rd.textContent = depth + ' M';
      const best = Math.max(prevBest, score);
      H.rb.textContent = fmt(best) + (run.newBest ? '  NEW' : '');
      H.rb.classList.toggle('new', run.newBest);
      H.cause.textContent = (CAUSE_TEXT[r.cause] || '') + (r.lost > 0 ? '  ·  ' + fmt(r.lost) + ' LOST' : '');
      H.again.classList.add('hide');
      showResult(true); showHud(false);
      screen = 'result';
      run.lockUntil = performance.now() + 700;
      ctx.timeout(() => { if (screen === 'result') H.again.classList.remove('hide'); }, 700);
      R.setFade(0.82);

      // record: one submit per run, fenced to this attempt; replay never waits on it
      const myAttempt = attempt;
      if (scoreTrack && !run.submitted) {
        run.submitted = true;
        try { scoreTrack.set(score); } catch (e) { }
        const ch = RECORD[mode];
        Promise.resolve().then(() => scoreTrack.submit(ch, { label: fmt(score), metadata: { mode, depth, cause: r.cause, dives: r.dives } }))
          .then(res => { if (res && res.isPersonalBest && !destroyed && mode === 'free') cloudBest.free = Math.max(cloudBest.free || 0, score); })
          .catch(err => {
            if (destroyed || myAttempt !== attempt) return;
            try { ctx.platform.error({ stage: 'record', message: String((err && (err.code || err.message)) || err) }); } catch (e) { }
          });
      }
      try { ctx.platform.complete({ score, mode, depth, cause: r.cause, dives: r.dives }); } catch (e) { }
      if (run.newBest && score >= 1500) { try { ctx.pulse.complete({ score, mode, depth, implicitText: fmt(score) + ' from ' + depth + ' m down' }); } catch (e) { } }
    }

    // ---- events from the simulation -> feedback -----------------------------------------
    const panOf = x => clamp(x / CFG.HALF_W, -1, 1) * 0.6;
    const RGB = { pearl: [1, 0.9, 0.6], relic: [1, 0.78, 0.35], abyssal: [0.6, 0.9, 1] };
    function pulseScore() { H.score.classList.remove('pulse'); void H.score.offsetWidth; H.score.classList.add('pulse'); }
    function onEvents(events) {
      for (const e of events) {
        switch (e.type) {
          case 'collect':
            R.burst(e.x, e.y, RGB[e.kind], e.kind === 'abyssal' ? 40 : e.kind === 'relic' ? 22 : 10, e.kind === 'abyssal' ? 4 : 2.5, e.kind === 'pearl' ? 0.8 : 1.2);
            if (e.kind === 'pearl') { audio.pearl(panOf(e.x)); haptic('light'); }
            else if (e.kind === 'relic') { audio.relic(panOf(e.x)); haptic('medium'); }
            else { audio.abyssal(panOf(e.x)); haptic('success'); R.flash(0.3); try { ctx.platform.milestone('abyssal'); } catch (er) { } }
            pulseScore();
            if (e.mult > 1) { H.mult.textContent = '×' + e.mult; H.mult.classList.remove('hide'); }
            try { ctx.platform.interact({ type: 'collect', kind: e.kind }); } catch (er) { }
            break;
          case 'streakEnd': H.mult.classList.add('hide'); break;
          case 'dive': if (music) try { music.setIntensity(0.2, { fadeMs: 800 }); } catch (er) { } break;
          case 'escape':
            audio.escape(); haptic('medium');
            R.onEscape();
            try { ctx.platform.interact({ type: 'escape', haul: e.haul }); } catch (er) { }
            break;
          case 'bank':
            audio.bank(e.haul >= 300); haptic('success');
            R.onBank(); R.burst(sim.diver.x, sim.diver.y + 0.4, [1, 0.88, 0.55], Math.min(60, 12 + e.haul / 15), 3.5, 1.2);
            if (e.haul > 0) fly('+' + fmt(e.haul));
            pulseScore();
            try { ctx.platform.interact({ type: 'bank', haul: e.haul }); } catch (er) { }
            if (e.haul >= 500) { try { ctx.platform.milestone('big-haul'); } catch (er) { } }
            break;
          case 'checkpoint': audio.checkpoint(); break;
          case 'vent':
            R.onBreath(e.x, e.y, false); audio.breath(panOf(e.x), false); haptic('light');
            try { ctx.platform.interact({ type: 'vent' }); } catch (er) { }
            break;
          case 'turnBack': audio.turnBack(); haptic('warning'); break;
          case 'gasp': audio.gasp(); haptic('warning'); break;
          case 'shock':
            audio.shock(panOf(e.x)); haptic('error');
            R.onShock(e.x, e.y);
            H.mult.classList.add('hide');
            break;
          case 'steal':
            audio.stolen(panOf(e.x)); haptic('error');
            R.onSteal(e.x, e.y);
            fly('−' + fmt(e.amount), true);
            break;
          case 'guard': audio.eyeOpen(); break;
          case 'mstate':
            if (e.from === MS.DORMANT && e.to !== MS.RESTING) audio.eyeOpen();
            if (e.to === MS.APPROACHING) audio.awake();
            if (e.to === MS.RECOVERING) audio.settle();
            break;
          case 'hunting':
            if (e.on) { audio.hunting(); haptic('warning'); try { ctx.platform.milestone('hunted'); } catch (er) { } if (music) try { music.duck(0.6, 1200); } catch (er) { } }
            break;
          case 'attack': {
            const a = sim.mon.attack;
            if (e.kind === 'lunge' && e.phase === 'telegraph') { audio.lungeTele(); haptic('warning'); }
            if (e.kind === 'lunge' && e.phase === 'execute') audio.lungeGo();
            if (e.kind === 'sweep' && e.phase === 'telegraph') { audio.sweepTele(a ? a.side * 0.7 : 0); haptic('warning'); }
            if (e.kind === 'sweep' && e.phase === 'execute') audio.sweepGo(a ? -a.side * 0.5 : 0);
            if (e.kind === 'suction' && e.phase === 'telegraph') { audio.suctionTele(a ? panOf(a.cx) : 0); haptic('warning'); }
            if (e.kind === 'suction' && e.phase === 'execute') audio.suctionGo(a ? panOf(a.cx) : 0);
            if (e.kind === 'steal' && e.phase === 'telegraph') { audio.stealTele(a ? panOf(a.gx) : 0); haptic('warning'); }
            if (e.kind === 'steal' && e.phase === 'execute') audio.stealGo(a ? panOf(a.gx) : 0);
            break;
          }
          case 'dodge':
            if (!e.genuine) break;
            audio.dodge(e.close);
            if (e.close) { run.slow = 0.3; R.push(1); R.burst(sim.diver.x, sim.diver.y, [1, 0.95, 0.75], 14, 3, 0.8); haptic('light'); pulseScore(); }
            break;
          case 'death':
            R.onDeath(e.cause);
            if (e.cause === 'jelly') { audio.zap(); haptic('error'); }
            else if (e.cause === 'monster') { audio.caught(); haptic('error'); }
            else { audio.drown(); haptic('heavy'); }
            if (e.lost > 0) fly('−' + fmt(e.lost), true);
            if (music) try { music.duck(0.9, 2500); } catch (er) { }
            ptr = null; armed = false;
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
      if (run.slow > 0) { run.slow -= dt; scale = 0.4; }
      if (keyAxis !== 0 && sim.isPlaying() && sim.state !== GS.BANKING) sim.steer(sim.diver.tx - sim.diver.nudge + keyAxis * 9 * dt);
      // a hold that began while banking becomes the next dive the moment the pocket is ready
      if (armed && sim.state === GS.POCKET && (ptr != null || keyHold)) { armed = false; press(); }
      acc += dt * scale;
      let n = 0;
      while (acc >= STEP && n++ < 16) {
        sim.step(STEP);
        acc -= STEP;
        const ev = sim.drain();
        if (ev.length) onEvents(ev);
      }
      if (acc > STEP * 4) acc = 0;
      if (sim.state === GS.OVER && screen === 'play') finishRun();
      if (screen === 'play') {
        hudScore(); hudO2();
        if (scoreTrack) { try { if (scoreTrack.value !== sim.run.banked) scoreTrack.set(sim.run.banked); } catch (e) { } }
      }
      const threat = R.threat || 0;
      audio.update(dt, clamp(sim.depthM() / 1200, 0, 1), threat, clamp(sim.mon.eye, 0, 1), sim.mon.attack ? 1 : 0, clamp(sim.o2 / CFG.O2.max, 0, 1), sim.active());
      if (music && Math.abs(threat - lastThreat) > 0.08) { lastThreat = threat; try { music.setIntensity(0.15 + threat * 0.6, { fadeMs: 600 }); } catch (e) { } }
      R.render(dt, sim);
    }
    readStanding('free');
    // first frame, then ready
    R.render(0.016, sim);
    if (ctx.markVisualReady) ctx.markVisualReady('title');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: dtMs => tick(dtMs) });
    else ctx.onFrame(dtMs => tick(dtMs));
    showTitle(true); H.hint.classList.add('hide'); H.stats.classList.add('hide');
    ctx.timeout(() => { if (screen === 'title') showTitle(true); }, 1200);

    // dev hooks for the headless tests
    if (window.__GREED_DEV) window.__greed = { sim, R, get screen() { return screen; }, setMode, save: () => save, toScreen: (x, y) => R.worldToScreen(x, y, {}), unitsPerPx: () => R.unitsPerPx(), G: { CFG, JELLY, GS, clamp, makeRng }, input: () => ({ ptr, armed, keyHold }) };
  }
};
