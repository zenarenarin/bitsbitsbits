// =====================================================================
// The director: owns the clock and the schedule, turns game states into
// scene, sound and type, and turns taps on the illustration into input.
// =====================================================================
const PLAYER_SPEED = 1.55; // repetition plays actions quicker than the demo
const SAVE_KEY = 'ram.v1';

window.plethoraBit = {
  meta: {
    title: 'Repeat After Me',
    runtime: 'plethora-bit@2',
    tags: ['memory', 'puzzle', 'illustration', 'nature'],
    permissions: ['audio', 'haptics', 'storage'],
  },

  async init(ctx) {
    const caps = ctx.capabilities || {};
    let destroyed = false;
    ctx.onDestroy(() => { destroyed = true; });
    let save = { muted: false };
    try { const v = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null; if (v && typeof v === 'object') save = Object.assign(save, v); } catch (e) { }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };
    const haptic = k => { try { if (caps.haptics) ctx.platform.haptic(k); } catch (e) { } };
    const areaNow = () => {
      const a = ctx.contentSafeArea || ctx.safeArea || {};
      return { top: a.top || 0, bottom: a.bottom === undefined ? 0 : a.bottom, left: a.left || 0, right: a.right || 0 };
    };

    // ---- surfaces: the painted pond underneath, type on top ----
    const canvas = ctx.createCanvas({ touchAction: 'none', layer: 'content' });
    canvas.style.background = C.forest;
    makeSurface = () => {
      const c = ctx.createCanvas2D({ layer: 'background', input: 'passthrough' });
      c.style.display = 'none';
      return c;
    };
    const uiRoot = ctx.createRoot({ layer: 'overlay', input: 'passthrough' });
    const ui = createUI(uiRoot);
    ui.setMuted(save.muted);
    try { ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400', style: 'normal' }).catch(() => { }); } catch (e) { }
    try { ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400', style: 'italic' }).catch(() => { }); } catch (e) { }
    try { ctx.loadFont('Inter', 'inter', '1.0.0', { weight: '600', style: 'normal' }).catch(() => { }); } catch (e) { }

    try { THREE = await ctx.importModule('three', '0.164.1'); } catch (err) {
      try { ctx.platform.error({ stage: 'library', message: String((err && err.message) || err) }); } catch (e) { }
      ui.note('The pond could not load. Please reopen this Bit.'); ui.start.style.display = 'none';
      if (ctx.markVisualReady) ctx.markVisualReady('error'); try { ctx.platform.ready(); } catch (e) { }
      return;
    }
    if (destroyed) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (err) {
      try { ctx.platform.error({ stage: 'renderer', message: String((err && err.message) || err) }); } catch (e) { }
      ui.note('This device could not draw the pond.'); ui.start.style.display = 'none';
      if (ctx.markVisualReady) ctx.markVisualReady('error'); try { ctx.platform.ready(); } catch (e) { }
      return;
    }
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(new THREE.Color().setRGB(...vec3(C.forest), THREE.LinearSRGBColorSpace));
    const dpr = Math.min(ctx.nativeDpr || ctx.dpr || 1, 2);
    renderer.setPixelRatio(dpr);
    ctx.onDestroy(() => { try { view.clear(); renderer.dispose(); } catch (e) { } });

    const TIME = { value: 0 };
    const audio = createAudio();
    audio.muted = save.muted;
    ctx.onDestroy(() => audio.close());
    const view = createView(renderer, TIME);
    view.env = {
      ripple: (x, y, s) => view.ripple(x, y, s),
      sound: (id, arg) => audio.subject(id, arg),
    };

    // ---- layout ----
    let L = null, buildToken = 0, built = false;
    function layout(immediate) {
      const W = Math.max(1, ctx.width), H = Math.max(1, ctx.height);
      renderer.setSize(W, H, false);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      L = computeLayout(W, H, areaNow());
      ui.layout(L);
      const tok = ++buildToken;
      const go = () => { if (tok !== buildToken || destroyed) return; view.build(L, dpr); built = true; };
      if (immediate) go(); else ctx.timeout(go, 180);
    }
    layout(true);
    ctx.onResize(() => layout(false));

    // ---- the schedule: cancellable steps on the game clock ----
    let clock = 0, runId = 0;
    const tasks = [];
    const after = (ms, fn) => { tasks.push({ at: clock + ms, fn, run: runId }); };
    function runTasks() {
      for (let i = 0; i < tasks.length;) {
        const t = tasks[i];
        if (t.run !== runId) { tasks.splice(i, 1); continue; }
        if (t.at <= clock) { tasks.splice(i, 1); t.fn(); continue; }
        i++;
      }
    }

    // ---- game ----
    const game = createGame((Date.now() ^ 0x5bd1e995) >>> 0);
    const scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null;
    let sessionBest = 0, queue = [], lockedUntil = 0, attempt = 0, wash = 0, washTarget = 0, washColor = C.ink;
    let calm = true, patience = 0, waitFrom = 0;
    const subj = id => view.subjects[id];

    function play(id, speed) {
      const s = subj(id); if (!s) return { dur: 800, lock: 400 };
      return s.activate(speed);
    }

    game.on((state, prev, info) => {
      if (state === STATES.OBSERVING) {
        calm = false;
        for (const id of SUBJECT_IDS) if (subj(id)) subj(id).reset();
        ui.setLevel(info.level);
        ui.dots(info.sequence.length);
        const tempo = info.tempo, R = rng(info.level * 977 + clock);
        patience = tempo.patience; ui.patience(null);
        ui.note(`<small>ROUND ${pad2(info.level)} &middot; ${info.sequence.length} ACTIONS` + (tempo.tag ? ` &middot; <b class="tag">NEW: ${tempo.tag}</b>` : '') + '</small>');
        audio.setPhase('watch', info.level);
        let t = prev === STATES.ROUND_COMPLETE ? 500 : 1100;
        after(t - 450, () => ui.phase('WATCH CLOSELY'));
        info.sequence.forEach((id, i) => {
          after(t, () => { const r = play(id, tempo.speed); ui.dot(i, 'lit'); after(Math.min(r.dur, 700), () => ui.dot(i, 'seen')); });
          const dur = { frog: 1050, firefly: 950, heron: 1150, dragonfly: 1200, lily: 1100 }[id] / tempo.speed;
          t += dur + tempo.gap * (1 + tempo.jitter * (R() * 2 - 1));
        });
        after(t + tempo.lead - tempo.gap, () => game.beginPlayerTurn(clock));
      } else if (state === STATES.PLAYER_TURN) {
        waitFrom = clock;
        if (!info.resumed) {
          ui.dotsAll(''); ui.phase('YOUR TURN'); ui.note(patience ? `<small>TAP THEM IN ORDER &middot; ${(patience / 1000).toFixed(1)}s A TAP</small>` : '<small>TAP THEM IN ORDER</small>');
          haptic('light'); audio.setPhase('play', game.level);
        }
        if (queue.length) tap(queue.shift(), true);
      } else if (state === STATES.ROUND_COMPLETE) {
        const a = info.award;
        ui.phase('WELL REMEMBERED');
        ui.note(`+${fmt(a.base)}` + (a.streak ? ` <small>&middot; STREAK +${a.streak}</small>` : '') + (a.swift ? ` <small>&middot; SWIFT +${a.swift}</small>` : ''));
        ui.dotsAll('on');
        ui.setScore(info.score);
        if (scoreTrack) scoreTrack.set(info.score, { reason: 'round' });
        audio.round(); audio.setPhase('win', info.level); haptic('success'); ui.patience(null);
        try { ctx.platform.milestone('level_' + info.level, { score: info.score }); } catch (e) { }
        // the pond answers: rings across the water
        const W = L.W;
        [0.2, 0.5, 0.8].forEach((u, i) => after(120 + i * 160, () => view.ripple(W * u, lerp(L.horizon, L.H, 0.55 + 0.1 * i), 0.7)));
        after(1700, () => game.nextRound());
      } else if (state === STATES.GAME_OVER) {
        finishRun(info);
      }
    });

    // Taps that land while an action is still resolving wait their turn
    // rather than being lost, so quick players are never punished.
    function tap(id, fromQueue) {
      if (!fromQueue && (game.state === STATES.CORRECT_FEEDBACK || clock < lockedUntil || queue.length)) { if (queue.length < 8) queue.push(id); return; }
      const res = game.input(id, clock);
      if (res.ignored) return;
      try { ctx.platform.interact({ type: 'tap', subject: id, correct: !!res.correct }); } catch (e) { }
      ui.patience(null);
      if (res.correct) {
        const r = play(id, PLAYER_SPEED);
        // a double lets the first action finish before the second begins
        lockedUntil = clock + (game.sequence[res.index + 1] === id ? r.dur : r.lock);
        ui.dot(res.index, 'on'); audio.confirm(res.index); haptic('light');
        after(lockedUntil - clock, () => game.resolveFeedback());
      } else wrongTap(res);
    }
    function wrongTap(res) {
      const s = res.id && subj(res.id);
      if (s) { s.fail(); const h = s.hits()[0]; view.ripple(h[0], Math.max(L.horizon + 10, h[1] + 20), 1.2); }
      ui.dot(res.index, 'bad'); ui.phase(res.timeout ? 'TOO SLOW' : 'NOT QUITE'); ui.note(res.timeout ? '<small>THIS ONE WAS NEXT</small>' : '<small>IT WAS THIS ONE</small>');
      audio.wrong(); audio.setPhase('miss', game.level); haptic('error'); ui.patience(null);
      washColor = C.coralDark; washTarget = 0.16; after(260, () => { washTarget = 0; });
      after(650, () => { const e = subj(res.expected); if (e) { e.hint(); play(res.expected, 1.2); } });
      after(2300, () => game.finish());
    }

    function finishRun(sum) {
      calm = true;
      const isBest = sum.score > sessionBest;
      sessionBest = Math.max(sessionBest, sum.score);
      ui.showBottom(false);
      ui.showResult(sum, sessionBest, isBest);
      audio.over(isBest); audio.setPhase('over', sum.levelReached);
      try { ctx.platform.fail({ score: sum.score, level: sum.levelReached, longest: sum.longest }); } catch (e) { }
      // record the run, then show the board. Replay never waits on this.
      const owner = attempt;
      ui.boardState({ loading: true });
      const rec = 'score';
      const submit = scoreTrack && scoreTrack.submit ? scoreTrack.submit(rec, { label: fmt(sum.score) + ' pts', metadata: { level: sum.levelReached, longest: sum.longest } })
        : (ctx.memory && ctx.memory.record ? ctx.memory.record(rec).submit(sum.score, { label: fmt(sum.score) + ' pts' }) : Promise.reject(new Error('no records')));
      Promise.resolve(submit).catch(() => null).then(() => {
        if (destroyed || owner !== attempt) return null;
        const board = scoreTrack && scoreTrack.leaderboard ? scoreTrack.leaderboard(rec, { scope: 'global', period: 'weekly', limit: 3 })
          : ctx.memory.record(rec).leaderboard({ scope: 'global', period: 'weekly', limit: 3 });
        return board;
      }).then(b => {
        if (!b || destroyed || owner !== attempt) return;
        const vr = b.viewerRank;
        const rows = (b.rows || []).map(r => ({
          name: r.username || r.displayName || r.name || (r.standing && r.standing.username) || 'Player',
          value: Number(r.value) || 0, me: !!(vr && r.userId && vr.userId === r.userId),
        }));
        ui.boardState({ rows, rank: vr ? vr.rank : null, total: b.totalRanked, mine: vr ? vr.value : undefined });
      }).catch(() => { if (!destroyed && owner === attempt) ui.boardState({ error: true }); });
    }

    function startRun(first) {
      attempt++; runId++; tasks.length = 0; queue = []; lockedUntil = 0;
      try { ctx.platform.start({ attempt }); } catch (e) { }
      audio.unlock(); audio.start();
      ui.hideResult(); ui.showTitle(false); ui.showBottom(true);
      ui.setScore(0, true); ui.setLevel(1);
      if (scoreTrack) { try { scoreTrack.reset(); } catch (e) { } }
      washColor = C.ink; wash = Math.max(wash, first ? 0.32 : 0.2); washTarget = 0;
      ui.phase(''); ui.note('');
      if (first) after(500, () => game.restart()); else game.restart();
    }

    // ---- input: taps on the illustration itself ----
    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    let hoverId = null;
    ctx.listen(canvas, 'pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      audio.unlock();
      if (!built) return;
      const [x, y] = local(e);
      const id = view.pick(x, y, e.pointerType === 'mouse' ? 0 : 14);
      if (!id) return;
      if (game.state === STATES.INTRO || game.state === STATES.GAME_OVER) {
        // before a run, the pond can simply be played with
        const s = subj(id);
        if (s && !s.act) { play(id, 1.2); haptic('light'); try { ctx.platform.interact({ type: 'touch', subject: id }); } catch (er) { } }
        return;
      }
      tap(id);
    });
    ctx.listen(canvas, 'pointermove', e => {
      if (e.pointerType !== 'mouse' || !built) return;
      const [x, y] = local(e);
      const id = view.pick(x, y, 0);
      if (id === hoverId) return;
      if (hoverId && subj(hoverId)) subj(hoverId).hover(false);
      hoverId = id;
      if (id && subj(id)) subj(id).hover(true);
      canvas.style.cursor = id ? 'pointer' : 'default';
    });
    ctx.listen(canvas, 'pointerleave', () => { if (hoverId && subj(hoverId)) subj(hoverId).hover(false); hoverId = null; });
    ctx.listen(ui.start, 'click', e => { e.stopPropagation(); startRun(true); });
    ctx.listen(ui.again, 'click', e => { e.stopPropagation(); startRun(false); });
    ctx.listen(ui.mute, 'click', e => {
      e.stopPropagation();
      save.muted = !save.muted; persist();
      audio.unlock(); audio.setMuted(save.muted); ui.setMuted(save.muted);
    });

    // ---- the loop ----
    function tick(dtMs) {
      if (destroyed || window.__RAM_FREEZE) return;
      const dt = Math.min(dtMs, 80);
      clock += dt; TIME.value += dt / 1000;
      runTasks();
      if (built) view.update(dt);
      wash = lerp(wash, washTarget, 1 - Math.exp(-dt / (washTarget > wash ? 60 : 380)));
      view.setWash(wash, washColor);
      ui.tick(dt);
      // the patience limit: measured from the moment a tap could be made
      if (patience && game.state === STATES.PLAYER_TURN && !queue.length && clock >= lockedUntil) {
        const left = 1 - (clock - waitFrom) / patience;
        if (left <= 0) { const res = game.timeout(); if (!res.ignored) wrongTap(res); }
        else ui.patience(left);
      }
      audio.tick(dt, calm);
      if (built) view.render();
    }
    // first visible frame, then hand over to the loop
    wash = 0.5; washTarget = 0;
    tick(16);
    if (ctx.markVisualReady) ctx.markVisualReady('pond');
    try { ctx.platform.ready(); } catch (e) { }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: tick });
    else ctx.onFrame(tick);

    if (window.__RAM_DEV) window.__ram = { game, view, tap, startRun, get clock() { return clock; }, get L() { return L; }, STATES };
  },
};
