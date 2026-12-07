// ---------- KERN THIS: the game ----------
const STATES = ['INTRO', 'ENVIRONMENT_REVEAL', 'PUZZLE_ACTIVE', 'PAIR_SELECTED', 'LETTER_ADJUSTMENT', 'CHECKING', 'FEEDBACK', 'WORD_RESTORED', 'LEVEL_COMPLETE', 'GAME_OVER'];
const INPUT_STATES = { PUZZLE_ACTIVE: 1, PAIR_SELECTED: 1, LETTER_ADJUSTMENT: 1, FEEDBACK: 1 };

async function startGame(ctx) {
  RT = ctx;
  const DEV = !!window.__KT_DEV;
  const has = p => { try { return !!(ctx.capabilities && ctx.capabilities[p]); } catch (e) { return false; } };
  const store = {
    get(k) { try { return has('storage') && ctx.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } },
    set(k, v) { try { if (has('storage') && ctx.storage) ctx.storage.set(k, v); } catch (e) { } },
  };
  const haptic = k => { try { if (has('haptics')) ctx.platform.haptic(k); } catch (e) { } };
  const plat = (fn, p) => { try { ctx.platform[fn] && ctx.platform[fn](p); } catch (e) { } };

  // ---------- surfaces ----------
  const canvas = ctx.createCanvas2D({ maxDpr: 3, alpha: false, touchAction: 'none', layer: 'content' });
  canvas.style.imageRendering = 'pixelated';
  const g0 = canvas.getContext('2d');
  let buf = makeCanvas(200, 400), bg = buf.getContext('2d');
  let view = { scale: 2, bw: 200, bh: 400, dw: 0, dh: 0 };
  let vignette = null;
  function expectDpr() { return Math.min(3, ctx.dpr || window.devicePixelRatio || 1); }
  function fitView() {
    // make sure the backing store follows the container (the runtime normally does this)
    const want = Math.round(ctx.width * expectDpr());
    if (!canvas.width || Math.abs(canvas.width - want) > Math.max(4, want * 0.5)) { canvas.width = want; canvas.height = Math.round(ctx.height * expectDpr()); }
    const dw = canvas.width, dh = canvas.height;
    if (dw === view.dw && dh === view.dh) return;
    // one integer scale for every pixel on screen
    const s = Math.max(1, Math.floor(Math.min(dw / 196, dh / 330)));
    view = { scale: s, bw: Math.ceil(dw / s), bh: Math.ceil(dh / s), dw, dh };
    buf.width = view.bw; buf.height = view.bh; bg = buf.getContext('2d'); bg.imageSmoothingEnabled = false;
    vignette = makeVignette(view.bw, view.bh);
    camSnap = true;
  }
  const cssPerBuf = () => (ctx.width / view.dw) * view.scale;

  // ---------- world ----------
  const world = buildWorld(20261207);
  const mainCanvas = makeCanvas(W, H), mainG = mainCanvas.getContext('2d');
  const mainImg = mainG.createImageData(W, H), main32 = new Uint32Array(mainImg.data.buffer);
  const field = new Float32Array(W * H);
  // per-window lit sprites built from the glass pixels, so mullions stay dark
  const winSprites = new Map();
  function windowSprite(w) {
    if (winSprites.has(w)) return winSprites.get(w);
    const px = new Px(w.w, w.h);
    const big = w.big, arch = w.arch;
    for (let j = 0; j < w.h; j++) for (let i = 0; i < w.w; i++) {
      const v = world.ids.get(w.x + i, w.y + j); if ((v >> 2) !== MAT.GLASS) continue;
      const fy = j / w.h, fx = Math.abs(i / w.w - 0.5) * 2;
      let c;
      if (big) {
        // a blaze of evening light, brightest high in the arch
        const heat = 1 - fy * 0.85 - fx * 0.35 + (v & 3) * 0.06;
        c = heat > 0.78 ? '#fff4d8' : heat > 0.6 ? (bayer(i, j) < (heat - 0.6) * 5 ? '#fff4d8' : '#f6c66a') : heat > 0.4 ? (bayer(i, j) < (heat - 0.4) * 5 ? '#f6c66a' : '#e98a43') : heat > 0.2 ? (bayer(i, j) < (heat - 0.2) * 5 ? '#e98a43' : '#b95739') : '#b95739';
      } else if (arch) {
        const heat = 0.85 - fy * 0.6 - fx * 0.2;
        c = bayer(i, j) < heat ? (heat > 0.6 ? '#f6c66a' : '#e98a43') : '#b95739';
      } else if (w.poster) {
        c = j < w.h * 0.55 ? (bayer(i, j) < 0.5 ? '#f6c66a' : '#e98a43') : (j < w.h * 0.62 ? '#24243e' : '#fbe3b0');
        if (j > w.h * 0.68 && j < w.h * 0.72 && i > 2 && i < w.w - 3) c = '#b95739';
      } else if (w.shop) {
        c = bayer(i, j) < 0.8 - fy * 0.5 ? '#e98a43' : '#7a3a35';
        // record sleeves in the window
        if (j > w.h * 0.45 && j < w.h * 0.8 && (i % 14) > 3 && (i % 14) < 13) c = ['#24243e', '#526e79', '#b95739', '#f6c66a'][((i / 14) | 0) % 4];
      } else {
        const t = w.tint;
        const base = t < 0.35 ? '#e98a43' : t < 0.7 ? '#f6c66a' : '#b95739';
        c = bayer(i, j) < 0.85 - fy * 0.5 ? base : mix(base, '#3a2030', 0.5);
        if (w.door) c = bayer(i, j) < 0.9 - fy * 0.3 ? '#f6c66a' : '#e98a43';
      }
      px.set(i, j, rgba32(c));
    }
    if (w.figure) { const fx0 = (w.w >> 1) - 1; for (let j = 6; j < w.h; j++) for (let i = 0; i < 3; i++) if (j > 8 || i === 1) px.set(fx0 + i, j, rgba32('#24172a')); }
    const c = px.toCanvas(); winSprites.set(w, c); return c;
  }

  // ---------- glow and atmosphere sprites ----------
  function glowSprite(r, cIn, cOut, dens) {
    const px = new Px(r * 2 + 1, r * 2 + 1);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + y * y) / r; if (d >= 1) continue;
      const a = dens * (1 - d) * (1 - d);
      if (bayer(x + r, y + r) < a) px.set(x + r, y + r, rgba32(d < 0.35 ? cIn : cOut));
    }
    return px.toCanvas();
  }
  const GLOW = { s: glowSprite(10, '#fff4d8', '#f6c66a', 0.9), m: glowSprite(22, '#f6c66a', '#e98a43', 0.55), l: glowSprite(44, '#e98a43', '#b95739', 0.32) };
  function coneSprite() {
    const w = 46, h = 90, px = new Px(w, h);
    for (let y = 0; y < h; y++) { const half = 3 + y * 0.22; for (let x = 0; x < w; x++) { const dx = Math.abs(x - w / 2); if (dx > half) continue; const a = 0.22 * (1 - y / h) * (1 - dx / half * 0.6); if (bayer(x, y) < a) px.set(x, y, rgba32(y < 10 ? '#fff4d8' : '#f6c66a')); } }
    return px.toCanvas();
  }
  const CONE = coneSprite();
  function makeVignette(w, h) {
    const px = new Px(w, h), k = rgba32('#0b0a18');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ex = Math.min(x, w - 1 - x) / (w * 0.08), ey = Math.min(y, h - 1 - y) / (h * 0.07);
      const e = Math.min(ex, ey); if (e < 1 && bayer(x, y) > e * 0.7 + 0.45) px.set(x, y, k);
    }
    return px.toCanvas();
  }
  const HAZE = (() => {
    const w = W, h = 70, px = new Px(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = Math.sin(x * 0.045) * 0.5 + Math.sin(x * 0.11 + 2) * 0.3 + 0.6;
      const v = 0.16 * band * Math.sin(Math.PI * y / h);
      if (bayer(x, y) < v) px.set(x, y, rgba32('#77718f'));
    }
    return px.toCanvas();
  })();

  // ---------- the restorer: a small figure on the pavement ----------
  const FIG = [
    '..hhh..', '.hhhhh.', '.hhsss.', '..hss..', '...s...', '.cAAc..', 'cccAcc.', 'cccccc.', 'ccbccc.', 'cc.ccc.', '.cccc..', '.cccc..', '.cc.c..', '.cc.cc.', '.c..c..', '.k..k..',
  ];
  const FIG2 = FIG.slice(0, 12).concat(['.cc.c..', '.c..cc.', '.c...c.', 'kk...k.']);
  function figSprite(rows, lit) {
    const px = new Px(7, rows.length);
    const C = { h: '#1a1426', s: lit ? '#b95739' : '#5a3a40', c: '#24243e', A: lit ? '#e98a43' : '#7a3a35', b: '#3a2a30', k: '#0b0a18' };
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (C[ch]) px.set(x, y, rgba32(C[ch])); }));
    // rim light on the side facing the signs
    if (lit) rows.forEach((r, y) => { const x = r.lastIndexOf('c'); if (x > 0) px.set(x, y, rgba32('#7a4a50')); });
    return px.toCanvas();
  }
  const FIGS = { a: figSprite(FIG, false), b: figSprite(FIG2, false), al: figSprite(FIG, true), bl: figSprite(FIG2, true) };
  const figure = { x: 168, tx: 168, walk: 0 };

  // ---------- particles: slow light motes ----------
  const motes = [];
  for (let i = 0; i < 46; i++) motes.push({ x: 0, y: 0, vy: 0, life: 0, max: 1, c: 0 });

  // ---------- fonts, then signs ----------
  // First frame: the city with no lettering yet, so the host never shows blank.
  let fontsReady = false;
  const state = {
    s: 'INTRO', t: 0, round: 0, time: 0,
    restore: 0, restoreShown: 0,
    score: 0, streak: 0, bestStreak: 0, checks: 0, accSum: 0, accN: 0, completed: 0, highest: 1,
    sel: null, drag: null, undo: [], roundStart: 0, roundScore: 0, roundT: 0,
    squint: false, muted: !!store.get('muted'), hinted: !!store.get('hinted'),
  };
  const audio = new CityAudio(); audio.muted = state.muted;
  const signs = {};
  const spriteCache = new Map();
  function spritesFor(style, font, H, gl) {
    const key = style + '|' + font + '|' + H + '|' + gl.ch + '|' + (FONTS[font].loaded ? 1 : 0);
    if (!spriteCache.has(key)) spriteCache.set(key, buildLetterSprites(gl, style));
    return spriteCache.get(key);
  }
  function makeWord(spec, style) {
    const w = new Word(spec);
    w.spr = w.glyphs.map(gl => spritesFor(style, spec.font, spec.H, gl));
    w.jolt = w.glyphs.map(() => 0);
    return w;
  }

  // Decide what every sign shows for round r.
  function setupRound(r, opts) {
    opts = opts || {};
    const R = ROUNDS[r];
    const active = new Set(R.signs.map(s => s.id));
    for (const id in SIGNS) {
      const def = SIGNS[id];
      let spec = null, restored = false, used = null;
      if (active.has(id)) spec = R.signs.find(s => s.id === id);
      else {
        for (let k = r - 1; k >= 0; k--) { const f = ROUNDS[k].signs.find(s => s.id === id); if (f) { spec = f; restored = true; break; } }
        if (!spec) for (let k = r + 1; k < ROUNDS.length; k++) { const f = ROUNDS[k].signs.find(s => s.id === id); if (f) { spec = f; break; } }
      }
      const prev = signs[id];
      const S = signs[id] = {
        id, def, active: active.has(id), restored, power: prev ? prev.power : 0, powerTarget: 0,
        flicker: 0, caption: spec && spec.caption, rows: spec && spec.rows, rowLit: [], cache: new Map(),
        words: spec ? spec.words.map(ws => makeWord(restored ? Object.assign({}, ws, { errors: null }) : ws, def.style)) : [],
      };
      for (const w of S.words) {
        if (restored) { for (let i = 0; i < w.pairs; i++) w.locked[i] = true; w.lit.fill(1); }
        else if (S.active) {
          // letters start where they should be and drift apart during the reveal
          w.drift = w.init.slice(); w.gaps = w.ref.slice(); w.layout();
          w.lit = w.glyphs.map(() => 0.85);
          const dark = Math.floor(Math.random() * w.glyphs.length); w.lit[dark] = 0.15;
        } else w.lit.fill(0);
      }
      if (S.rows) S.rowLit = S.rows.map(() => restored);
      S.powerTarget = restored ? 1 : S.active ? 0.12 : 0;
      if (restored) S.power = 1;
      if (!prev && !restored) S.power = 0;
    }
    state.sel = null; state.drag = null; state.undo = [];
    state.roundScore = 0;
    if (!opts.silent) setCue(R.cue);
  }
  const activeWords = () => { const out = []; for (const id in signs) if (signs[id].active) for (const w of signs[id].words) out.push(w); return out; };
  function signOf(word) { for (const id in signs) if (signs[id].words.includes(word)) return signs[id]; return null; }

  // ---------- camera ----------
  const HOME = { x: 92, y: 120 };
  const cam = { x: 92, y: 0 }; let camSnap = true;
  function uiInsets() {
    const area = ctx.contentSafeArea || ctx.safeArea || { top: 0, bottom: 120 };
    const k = cssPerBuf();
    return { top: (area.top + 64) / k, bottom: (area.bottom + 132) / k };
  }
  function focusFor(r) {
    const R = ROUNDS[r];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of R.signs) { const f = SIGNS[s.id].frame; x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); }
    if (R.signs.length === 1) { const fc = SIGNS[R.signs[0].id].focus; return { x: fc.x, y: (y0 + y1) / 2, fx: fc.x }; }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }
  function camTarget() {
    const ins = uiInsets();
    let fx, fy, screenY;
    if (state.s === 'INTRO') { fx = 200; fy = 60; screenY = view.bh * 0.3; }
    else {
      const f = focusFor(state.round);
      fx = f.x; fy = f.y;
      const free0 = ins.top, free1 = view.bh - ins.bottom;
      screenY = free0 + (free1 - free0) * 0.42;
      if (state.s === 'WORD_RESTORED' || state.s === 'LEVEL_COMPLETE' || state.s === 'GAME_OVER') { fx = lerp(fx, 192, 0.5); screenY += 22; }
    }
    let x = fx - view.bw / 2, y = fy - screenY;
    x = view.bw >= W ? (W - view.bw) / 2 : clamp(x, 0, W - view.bw);
    y = view.bh >= H ? (H - view.bh) / 2 : clamp(y, 0, H - view.bh);
    return { x, y };
  }

  // ---------- lighting ----------
  let lightKey = '';
  const lampLevel = L => clamp((state.restoreShown - L.th) * 8, 0, 1);
  function lightSources() {
    const S = [];
    for (const id in signs) { const s = signs[id]; if (s.power > 0.02) S.push({ x: s.def.light.x, y: s.def.light.y, r: s.def.light.r, I: Math.min(1, s.power) * 0.8 }); }
    for (const L of LAMPS) { const v = lampLevel(L); if (v > 0) S.push({ x: L.x, y: STREET - 2, r: 64, I: v * 0.85 }, { x: L.x, y: L.y, r: 30, I: v * 0.6 }); }
    const big = clamp((state.restoreShown - 0.65) * 6, 0, 1); if (big > 0) S.push({ x: 78, y: 200, r: 120, I: big * 0.7 });
    const door = clamp((state.restoreShown - 0.12) * 6, 0, 1); if (door > 0) S.push({ x: 192, y: 430, r: 100, I: door * 0.75 });
    const shop = clamp((state.restoreShown - 0.36) * 6, 0, 1); if (shop > 0) S.push({ x: 296, y: 428, r: 80, I: shop * 0.7 });
    return S;
  }
  function updateLight(force) {
    const S = lightSources();
    const amb = 0.04 + state.restoreShown * 0.16;
    const key = Math.round(amb * 40) + '|' + S.map(s => s.x + ',' + Math.round(s.I * 24)).join(';');
    if (key === lightKey && !force) return;
    lightKey = key;
    field.fill(amb);
    for (const s of S) {
      const x0 = Math.max(0, Math.floor(s.x - s.r)), x1 = Math.min(W - 1, Math.ceil(s.x + s.r)), y0 = Math.max(0, Math.floor(s.y - s.r)), y1 = Math.min(H - 1, Math.ceil(s.y + s.r));
      const I = Math.round(s.I * 24) / 24, ir = 1 / s.r;
      for (let y = y0; y <= y1; y++) { const dy = (y - s.y) * ir; const o = y * W; for (let x = x0; x <= x1; x++) { const dx = (x - s.x) * ir; const d = dx * dx + dy * dy; if (d < 1) { const f = 1 - Math.sqrt(d); field[o + x] += I * f * f; } } }
    }
    resolveMain(world.ids, field, main32);
    mainG.putImageData(mainImg, 0, 0);
  }

  // ---------- UI (DOM, layered over the canvas, input-transparent shell) ----------
  const ui = buildUI(ctx, {
    onCheck: () => doCheck(), onNudge: d => nudge(d), onUndo: () => undo(), onReset: () => resetWord(),
    onMute: () => { state.muted = !state.muted; audio.setMuted(state.muted); store.set('muted', state.muted); ui.setMuted(state.muted); },
    onSquint: v => { state.squint = v; if (v) audio.tap(); },
    onEnter: () => enter(false), onFresh: () => enter(true), onNext: () => nextRound(), onAgain: () => again(),
  });
  ui.setMuted(state.muted);
  function setCue(t, tone) { ui.cue(t, tone); }

  // ---------- state machine ----------
  function go(s) {
    if (!STATES.includes(s)) return;
    state.s = s; state.t = 0;
    ui.state(s, state);
  }

  // ---------- puzzle actions ----------
  function pinDelta(w, dg, sideRight) {
    const centred = w.left == null;
    if (sideRight) return centred ? dg / 2 : 0;
    return centred ? -dg / 2 : -dg;
  }
  function setGap(w, i, v, sideRight) {
    const max = w.ref[i] + Math.round(w.H * 1.2) + 6;
    v = clamp(Math.round(v), w.minGap[i], max);
    const dg = v - w.gaps[i]; if (!dg) return 0;
    w.gaps[i] = v; w.pin += pinDelta(w, dg, sideRight); w.layout();
    return dg;
  }
  function select(w, i) {
    if (state.sel && state.sel.word === w && state.sel.pair === i) return;
    state.sel = { word: w, pair: i };
    audio.select(); haptic('light');
    ui.setAxis(w.vertical);
    if (w.locked[i]) setCue('That pair is already restored.', 'soft');
    else if (state.round === 0 && !state.hinted) { state.hinted = true; store.set('hinted', true); setCue('Drag to move the letter. Then check.'); }
  }
  function nudge(d) {
    if (!INPUT_STATES[state.s]) return;
    const sl = state.sel; if (!sl) { setCue('Tap between two letters first.', 'soft'); return; }
    const w = sl.word, i = sl.pair;
    if (w.locked[i]) { setCue('That pair is already restored.', 'soft'); return; }
    const before = w.gaps[i];
    const dg = setGap(w, i, before + d, true);
    if (dg) { state.undo.push({ w, i, from: before, to: w.gaps[i] }); audio.slide(w.gaps[i]); plat('interact', { kind: 'nudge' }); }
    else { audio.stop(); haptic('light'); }
    if (state.s === 'FEEDBACK') go('PAIR_SELECTED');
  }
  function undo() {
    if (!INPUT_STATES[state.s]) return;
    let u = state.undo.pop();
    while (u && u.w.locked[u.i]) u = state.undo.pop();
    if (!u) { setCue('Nothing to undo.', 'soft'); return; }
    const right = true;
    setGap(u.w, u.i, u.from, right);
    state.sel = { word: u.w, pair: u.i }; ui.setAxis(u.w.vertical);
    audio.slide(u.w.gaps[u.i]);
    go('PAIR_SELECTED');
  }
  function resetWord() {
    if (!INPUT_STATES[state.s]) return;
    for (const w of activeWords()) { for (let i = 0; i < w.pairs; i++) if (!w.locked[i]) w.gaps[i] = w.init[i]; w.layout(); }
    state.undo = []; audio.buzz(0.3);
    setCue('Back to how you found it.', 'soft');
  }
  function doCheck() {
    if (!INPUT_STATES[state.s] || state.s === 'LETTER_ADJUSTMENT') return;
    const sl = state.sel; if (!sl) { setCue('Tap between two letters first.', 'soft'); return; }
    if (sl.word.locked[sl.pair]) { setCue('That pair is already restored.', 'soft'); return; }
    plat('interact', { kind: 'check' });
    state.checkFor = sl; sl.word.sweep = 0;
    audio.check();
    go('CHECKING');
  }
  function resolveCheck() {
    const { word: w, pair: i } = state.checkFor;
    w.sweep = null;
    const e = w.error(i), gr = grade(e, w.H);
    state.checks++;
    if (gr) {
      const wasBroken = w.broken[i] || Math.abs(w.init[i] - w.ref[i]) > 0;
      w.locked[i] = true;
      // settle exactly onto the reference: the sign takes the last pixel itself
      const diff = w.ref[i] - w.gaps[i]; if (diff) setGap(w, i, w.ref[i], true);
      w.lit[i] = 1; w.lit[i + 1] = 1;
      w.jolt[i] = -2; w.jolt[i + 1] = -2;
      if (w.broken[i] || w.init[i] !== w.ref[i]) {
        state.streak++; state.bestStreak = Math.max(state.bestStreak, state.streak);
        const bonus = Math.min(50, 10 * (state.streak - 1));
        const pts = gr.pts + bonus;
        state.score += pts; state.roundScore += pts; state.accSum += gr.pts; state.accN++;
        ui.score(state.score, '+' + pts);
        setCue(gr.tier === 'excellent' ? 'Exactly right.' : gr.tier === 'very close' ? 'Very close. The sign settles the rest.' : 'Acceptable. It settles into place.', 'good');
      } else {
        setCue('That pair was already in rhythm.', 'soft');
      }
      audio.correct(gr.tier); haptic('success');
      const S = signOf(w); S.flash = 0.5;
      // the sign brightens with every restored pair
      let tot = 0, done = 0; for (const ww of S.words) for (let k = 0; k < ww.pairs; k++) { if (ww.broken[k] || ww.init[k] !== ww.ref[k]) { tot++; if (ww.locked[k]) done++; } }
      S.powerTarget = 0.12 + 0.5 * (tot ? done / tot : 1);
      if (S.rows) S.words.forEach((ww, k) => { if (ww.remaining() === 0 && !ww.broken.some((b, j) => b && !ww.locked[j])) S.rowLit[k] = true; });
      state.sel = null;
      if (puzzleDone()) { go('FEEDBACK'); state.afterFeedback = 'WORD_RESTORED'; }
      else { go('FEEDBACK'); state.afterFeedback = 'PUZZLE_ACTIVE'; }
    } else {
      state.streak = 0;
      w.broken[i] = true;
      const loose = e > 0, big = Math.abs(e) > tolerance(w.H).acc + 3;
      setCue(loose ? (big ? 'Too loose. Close it up.' : 'A little loose.') : (big ? 'Too tight. Open it up.' : 'A little tight.'), 'bad');
      audio.wrong(loose); haptic('warning');
      w.jolt[i] = loose ? 1 : -1; w.jolt[i + 1] = loose ? -1 : 1;
      w.wrongFlash = { pair: i, t: 0.6 };
      go('FEEDBACK'); state.afterFeedback = 'PAIR_SELECTED';
    }
  }
  function puzzleDone() {
    for (const w of activeWords()) for (let i = 0; i < w.pairs; i++) {
      if (w.locked[i]) continue;
      if (w.broken[i] || !grade(w.error(i), w.H)) return false;
    }
    return true;
  }
  function wordRestored() {
    const R = ROUNDS[state.round];
    for (const id in signs) {
      const S = signs[id]; if (!S.active) continue;
      S.restored = true; S.powerTarget = 1;
      for (const w of S.words) { for (let i = 0; i < w.pairs; i++) w.locked[i] = true; w.lit.fill(1); w.sweep = 0; }
      if (S.rows) S.rowLit = S.rows.map(() => true);
    }
    let bonus = 0;
    if (R.speed) { const sec = state.roundT; bonus = Math.max(0, Math.round(150 - sec * 2)); }
    if (bonus) { state.score += bonus; state.roundScore += bonus; }
    state.speedBonus = bonus;
    state.completed = state.round + 1;
    state.highest = Math.max(state.highest, Math.min(10, state.round + 2));
    state.restore = (state.round + 1) / ROUNDS.length;
    audio.powerUp(); audio.setLevel(state.restore); haptic('heavy');
    ui.score(state.score, bonus ? '+' + bonus + ' pace' : '');
    ui.banner('WORD RESTORED.');
    plat('milestone', { name: 'word_restored', round: state.round + 1 });
    try { scoreTrack && scoreTrack.set(state.score); } catch (e) { }
    go('WORD_RESTORED');
  }
  function enter(fresh) {
    if (state.s !== 'INTRO') return;
    audio.start(); audio.setLevel(state.restore);
    plat('start', { round: state.round + 1 });
    if (fresh && resumed) {
      resumed = null; state.round = 0; state.score = 0; state.restore = 0; state.restoreShown = 0; resetStats();
      try { ctx.game.progress.abandon('main').catch(() => { }); } catch (e) { }
      setupRound(0, { silent: true });
    }
    go('ENVIRONMENT_REVEAL');
    state.revealLen = 3.4;
  }
  function nextRound() {
    if (state.s !== 'LEVEL_COMPLETE') return;
    audio.tap();
    if (state.round >= ROUNDS.length - 1) { gameOver(); return; }
    state.round++;
    setupRound(state.round, { silent: true });
    state.revealLen = 2.2;
    go('ENVIRONMENT_REVEAL');
  }
  function resetStats() { Object.assign(state, { streak: 0, bestStreak: 0, checks: 0, accSum: 0, accN: 0, completed: 0, highest: 1 }); ui.score(0, ''); }
  function again() {
    if (state.s !== 'GAME_OVER') return;
    plat('start', { round: 1, replay: true });
    attempt++;
    state.round = 0; state.score = 0; state.restore = 0; resetStats();
    try { scoreTrack && scoreTrack.reset(); } catch (e) { }
    // the city dims again; the restorer starts over
    for (const id in signs) signs[id].power = 0;
    setupRound(0, { silent: true });
    audio.setLevel(0);
    state.revealLen = 3.4;
    go('ENVIRONMENT_REVEAL');
  }
  async function gameOver() {
    go('GAME_OVER');
    const acc = state.accN ? Math.round(state.accSum / state.accN) : 0;
    const summary = { score: state.score, accuracy: acc, completed: state.completed, bestStreak: state.bestStreak, highest: state.highest };
    ui.summary(summary);
    plat('complete', { score: state.score, accuracy: acc });
    try { ctx.game.progress.complete('main', { state: { v: 1, round: ROUNDS.length, score: state.score } }).catch(() => { }); } catch (e) { }
    const myAttempt = attempt;
    // capture the restored city as the pulse image, once the card has painted
    ctx.timeout(() => { if (myAttempt !== attempt || state.s !== 'GAME_OVER') return; try { ctx.pulse && ctx.pulse.complete && ctx.pulse.complete({ score: state.score, result: 'restored', text: 'Restored the Old Cinema District · ' + state.score + ' pts · ' + acc + '% accuracy' }); } catch (e) { } }, 1400);
    if (scoreTrack) {
      ui.board({ status: 'saving' });
      try {
        scoreTrack.set(state.score);
        const res = await scoreTrack.submit('score', { label: state.score + ' pts', metadata: { accuracy: acc } });
        if (myAttempt !== attempt || destroyed) return;
        let lb = null; try { lb = await scoreTrack.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 }); } catch (e) { }
        if (myAttempt !== attempt || destroyed) return;
        ui.board({ status: 'ok', best: res && res.isPersonalBest, lb });
      } catch (e) { if (myAttempt === attempt && !destroyed) ui.board({ status: 'failed' }); }
    }
  }

  // ---------- input ----------
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    const dx = (e.clientX - r.left) * (view.dw / Math.max(1, r.width)), dy = (e.clientY - r.top) * (view.dh / Math.max(1, r.height));
    return { x: dx / view.scale + Math.round(cam.x), y: dy / view.scale + Math.round(cam.y) };
  }
  function hitGap(p) {
    let best = null, bd = 1e9;
    for (const w of activeWords()) {
      const b = w.bounds();
      const k = cssPerBuf(), slop = Math.max(6, 16 / k);
      if (p.x < b.x - slop || p.x > b.x + b.w + slop || p.y < b.y - slop || p.y > b.y + b.h + slop) continue;
      for (let i = 0; i < w.pairs; i++) {
        const c = w.gapCenter(i);
        const d = w.vertical ? Math.abs(p.y - c.y) + Math.abs(p.x - c.x) * 0.2 : Math.abs(p.x - c.x) + Math.abs(p.y - c.y) * 0.2;
        if (d < bd) { bd = d; best = { word: w, pair: i, side: w.vertical ? (p.y > c.y) : (p.x > c.x) }; }
      }
    }
    return best;
  }
  let pointerId = null;
  ctx.listen(canvas, 'pointerdown', e => {
    if (state.s === 'INTRO') { enter(false); return; }
    if (state.s === 'LEVEL_COMPLETE') { nextRound(); return; }
    if (!INPUT_STATES[state.s] || pointerId !== null) return;
    const p = toWorld(e), h = hitGap(p);
    if (!h) { if (state.sel) { state.sel = null; go('PUZZLE_ACTIVE'); } return; }
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    select(h.word, h.pair);
    go('PAIR_SELECTED');
    if (h.word.locked[h.pair]) { pointerId = null; return; }
    state.drag = { w: h.word, i: h.pair, side: h.side, start: p, g0: h.word.gaps[h.pair], moved: false, last: h.word.gaps[h.pair] };
    e.preventDefault();
  });
  ctx.listen(canvas, 'pointermove', e => {
    const d = state.drag; if (!d || e.pointerId !== pointerId) return;
    const p = toWorld(e);
    const delta = d.w.vertical ? p.y - d.start.y : p.x - d.start.x;
    if (!d.moved && Math.abs(delta) < 1.2) return;
    if (!d.moved) { d.moved = true; go('LETTER_ADJUSTMENT'); }
    const want = d.g0 + (d.side ? Math.round(delta) : -Math.round(delta));
    const before = d.w.gaps[d.i];
    setGap(d.w, d.i, want, d.side);
    const now = d.w.gaps[d.i];
    if (now !== before) { audio.slide(now); d.last = now; }
    else if (want < d.w.minGap[d.i] && !d.bumped) { d.bumped = true; audio.stop(); haptic('light'); }
    if (want >= d.w.minGap[d.i]) d.bumped = false;
  });
  const endDrag = e => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    const d = state.drag; state.drag = null;
    if (d && d.moved) {
      if (d.w.gaps[d.i] !== d.g0) state.undo.push({ w: d.w, i: d.i, from: d.g0, to: d.w.gaps[d.i] });
      plat('interact', { kind: 'drag' });
      go('PAIR_SELECTED');
    }
  };
  ctx.listen(canvas, 'pointerup', endDrag);
  ctx.listen(canvas, 'pointercancel', e => { if (e.pointerId === pointerId) { const d = state.drag; if (d) { setGap(d.w, d.i, d.g0, d.side); } state.drag = null; pointerId = null; if (state.s === 'LETTER_ADJUSTMENT') go('PAIR_SELECTED'); } });
  ctx.listen(window, 'keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { if (state.s === 'INTRO') enter(false); else if (state.s === 'LEVEL_COMPLETE') nextRound(); else doCheck(); e.preventDefault(); return; }
    const sl = state.sel, v = sl && sl.word.vertical;
    if (e.key === 'ArrowLeft' && !v || e.key === 'ArrowUp' && v) { nudge(-1); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && !v || e.key === 'ArrowDown' && v) { nudge(1); e.preventDefault(); }
    else if (e.key === 'Tab') {
      if (!INPUT_STATES[state.s]) return;
      const list = []; for (const w of activeWords()) for (let i = 0; i < w.pairs; i++) list.push({ w, i });
      let k = sl ? list.findIndex(o => o.w === sl.word && o.i === sl.pair) : -1;
      k = (k + (e.shiftKey ? -1 : 1) + list.length) % list.length;
      select(list[k].w, list[k].i); go('PAIR_SELECTED'); e.preventDefault();
    }
    else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo();
    else if (e.key === 's' || e.key === 'S') { state.squint = true; }
  });
  ctx.listen(window, 'keyup', e => { if (e.key === 's' || e.key === 'S') state.squint = false; });

  // ---------- frame ----------
  let destroyed = false, attempt = 0, resumed = null, scoreTrack = null;
  try { scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null; } catch (e) { scoreTrack = null; }
  ctx.onDestroy(() => { destroyed = true; try { audio.ac && audio.ac.close(); } catch (e) { } });
  ctx.listen(document, 'visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });

  function update(dt) {
    dt = Math.min(dt, 0.05);
    state.time += dt; state.t += dt;
    const T = state.time;
    // restore level shown in the world eases toward the real one
    state.restoreShown = approach(state.restoreShown, state.restore, 0.9, dt);
    if (Math.abs(state.restoreShown - state.restore) < 0.002) state.restoreShown = state.restore;

    switch (state.s) {
      case 'ENVIRONMENT_REVEAL': {
        const L = state.revealLen || 2.2, k = state.t / L;
        // letters drift apart in the last part of the reveal: the city losing its spacing
        if (k > 0.45) for (const w of activeWords()) if (w.drift) {
          const e = ease((k - 0.45) / 0.45);
          for (let i = 0; i < w.pairs; i++) w.gaps[i] = Math.round(lerp(w.ref[i], w.drift[i], e));
          w.layout();
          if (Math.random() < dt * 6) audio.ready && audio.slide(4);
        }
        if (k >= 1) {
          for (const w of activeWords()) if (w.drift) { w.gaps = w.drift.slice(); w.drift = null; w.layout(); }
          state.roundT = 0;
          setCue(ROUNDS[state.round].cue);
          ui.chapter(state.round);
          go('PUZZLE_ACTIVE');
          audio.buzz(0.4);
        }
        break;
      }
      case 'CHECKING': {
        const w = state.checkFor.word; w.sweep = state.t / 0.5;
        if (state.t >= 0.5) resolveCheck();
        break;
      }
      case 'FEEDBACK': {
        if (state.t >= (state.afterFeedback === 'WORD_RESTORED' ? 0.7 : 0.9)) {
          const nx = state.afterFeedback; state.afterFeedback = null;
          if (nx === 'WORD_RESTORED') wordRestored(); else go(state.sel ? 'PAIR_SELECTED' : nx || 'PUZZLE_ACTIVE');
        }
        break;
      }
      case 'WORD_RESTORED': {
        for (const w of activeWords()) if (w.sweep != null) { w.sweep += dt * 0.9; if (w.sweep > 1.2) w.sweep = null; }
        if (state.t > 3.4) {
          go('LEVEL_COMPLETE');
          const acc = state.accN ? Math.round(state.accSum / state.accN) : 0;
          ui.levelCard(state.round, state.roundScore, acc, state.streak, state.speedBonus, state.round >= ROUNDS.length - 1);
          saveProgress();
        }
        break;
      }
    }
    if (state.s === 'PUZZLE_ACTIVE' || state.s === 'PAIR_SELECTED' || state.s === 'LETTER_ADJUSTMENT' || state.s === 'FEEDBACK' || state.s === 'CHECKING') state.roundT += dt;
    // first-run pointer: if nothing selected for a while in round one
    ui.hint(state.s === 'PUZZLE_ACTIVE' && state.round === 0 && !state.sel && state.t > 3.5 && !state.hinted ? hintPos() : null);

    // signs: power, flicker, glide
    for (const id in signs) {
      const S = signs[id];
      S.power = approach(S.power, S.powerTarget, S.restored ? 1.6 : 3, dt);
      S.flicker = Math.random();
      if (S.flash) S.flash = Math.max(0, S.flash - dt);
      for (const w of S.words) {
        if (!(state.drag && state.drag.w === w)) { if (Math.abs(w.pin) > 0.02) { w.pin = approach(w.pin, 0, 6, dt); w.layout(); } else if (w.pin) { w.pin = 0; w.layout(); } }
        for (let i = 0; i < w.jolt.length; i++) w.jolt[i] = approach(w.jolt[i], 0, 14, dt);
        if (S.active && !S.restored) for (let i = 0; i < w.lit.length; i++) {
          const locked = (i > 0 && w.locked[i - 1]) || (i < w.pairs && w.locked[i]);
          if (locked) w.lit[i] = 1;
          else if (state.s !== 'ENVIRONMENT_REVEAL' || state.t > 1) w.lit[i] = clamp(w.lit[i] + (Math.random() - 0.5) * dt * 2, 0.08, 0.92);
        }
        if (w.wrongFlash) { w.wrongFlash.t -= dt; if (w.wrongFlash.t <= 0) w.wrongFlash = null; }
      }
    }
    // camera
    const tg = camTarget();
    if (camSnap) { cam.x = tg.x; cam.y = tg.y; camSnap = false; }
    else {
      const rate = state.s === 'ENVIRONMENT_REVEAL' ? (state.round === 0 && state.revealLen > 3 ? 1.1 : 2.0) : 2.4;
      if (state.s !== 'LETTER_ADJUSTMENT') { cam.x = approach(cam.x, tg.x, rate, dt); cam.y = approach(cam.y, tg.y, rate, dt); }
    }
    // the restorer walks to stand under the current sign
    const f = focusFor(state.round);
    figure.tx = clamp((state.s === 'INTRO' ? 168 : f.x) - 18, 20, W - 30);
    if (Math.abs(figure.tx - figure.x) > 0.5) { figure.x += Math.sign(figure.tx - figure.x) * Math.min(Math.abs(figure.tx - figure.x), 22 * dt); figure.walk += dt * 6; }
    else figure.walk = 0;
    // motes rise from restored light
    const lit = Object.values(signs).filter(s => s.power > 0.5);
    for (const m of motes) {
      m.life -= dt;
      if (m.life <= 0) {
        if (!lit.length || Math.random() > 0.3 + state.restoreShown) { m.life = 0.5 + Math.random(); m.max = 0; continue; }
        const s = lit[Math.floor(Math.random() * lit.length)], L = s.def.light;
        m.x = L.x + (Math.random() - 0.5) * L.r; m.y = L.y + (Math.random() - 0.2) * L.r * 0.5; m.vy = -2 - Math.random() * 4; m.vx = (Math.random() - 0.5) * 2;
        m.max = m.life = 3 + Math.random() * 4; m.c = Math.random() < 0.3 ? 1 : 0;
      }
      m.y += m.vy * dt; m.x += (m.vx + Math.sin(T + m.y * 0.1) * 1.5) * dt;
    }
    // held nudge buttons repeat, driven by the loop (no raw timers)
    const hd = ui.held();
    if (hd) { hd.t += dt; if (hd.t > 0.38) { hd.acc += dt; while (hd.acc > 0.085) { hd.acc -= 0.085; nudge(hd.d); } } }
    audio.tick();
    updateLight(false);
  }

  function hintPos() {
    const w = activeWords()[0]; if (!w) return null;
    const c = w.gapCenter(Math.min(w.pairs - 1, 2));
    const k = cssPerBuf();
    return { x: (c.x - Math.round(cam.x)) * k, y: (c.y - Math.round(cam.y)) * k };
  }

  function render() {
    fitView();
    const T = state.time, bw = view.bw, bh = view.bh;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    const g = bg;
    g.fillStyle = '#14132a'; g.fillRect(0, 0, bw, bh);
    const lay = (img, p, dx = 0) => {
      const sx = Math.round(-(HOME.x + (cx - HOME.x) * p)) + dx, sy = Math.round(-(HOME.y + (cy - HOME.y) * p));
      g.drawImage(img, sx, sy); return { sx, sy };
    };
    const rs = state.restoreShown;
    lay(world.sky, 0.08);
    const farO = lay(world.far, 0.3);
    const midO = lay(world.mid, 0.6);
    // window lights on far and mid layers
    for (const w of world.windows) {
      if (w.layer === 'main') continue;
      const on = winOn(w, rs, T); if (!on) continue;
      const o = w.layer === 'far' ? farO : midO;
      g.fillStyle = w.layer === 'far' ? (w.tint < 0.5 ? '#b95739' : '#e98a43') : (w.tint < 0.3 ? '#f6c66a' : w.tint < 0.7 ? '#e98a43' : '#b95739');
      g.fillRect(w.x + o.sx, w.y + o.sy, w.w, w.h);
    }
    // a night train on the viaduct once the departures are back
    if (signs.board && signs.board.restored) {
      const period = 26, ph = (T % period) / period;
      const tx = Math.round(-140 + ph * (W + 300)), ty = 289;
      g.fillStyle = '#1b1a30'; g.fillRect(tx + midO.sx, ty + midO.sy, 130, 11);
      g.fillStyle = '#0e0d1d'; g.fillRect(tx + midO.sx, ty + 10 + midO.sy, 130, 1);
      for (let k = 4; k < 126; k += 6) { g.fillStyle = (k * 7) % 5 ? '#f6c66a' : '#e98a43'; g.fillRect(tx + k + midO.sx, ty + 3 + midO.sy, 4, 3); }
    }
    // main architecture (lit by the light field)
    g.drawImage(mainCanvas, -cx, -cy);
    // main windows
    for (const w of world.windows) {
      if (w.layer !== 'main') continue;
      const on = winOn(w, rs, T); if (!on) continue;
      g.drawImage(windowSprite(w), w.x - cx, w.y - cy);
    }
    // light cones under the street lamps
    for (const L of LAMPS) { const v = lampLevel(L); if (v > 0.5 || (v > 0 && Math.random() < v)) g.drawImage(CONE, L.x - 23 - cx, L.y + 2 - cy); }
    // signs and their glow
    for (const id in signs) {
      const S = signs[id];
      if (S.power > 0.3) { const L = S.def.light; const sp = S.restored ? GLOW.l : GLOW.m; if (S.power > 0.6 || Math.random() < S.power) g.drawImage(sp, L.x - (sp.width >> 1) - cx, L.y - (sp.height >> 1) - cy); }
      drawSign(g, S, -cx, -cy, T, state.sel && S.words.includes(state.sel.word) ? state.sel : null);
      for (const w of S.words) if (w.wrongFlash) {
        const i = w.wrongFlash.pair, a = w.pos[i], b = w.pos[i + 1];
        g.fillStyle = '#b95739';
        if (!w.vertical) { const mx = Math.round((a.x + a.w + b.x) / 2); for (let y = w.base - w.H; y <= w.base; y += 2) g.fillRect(mx - cx, y - cy, 1, 1); }
        else { const my = Math.round((a.y + a.h + b.y) / 2); for (let x = w.cx - 9; x <= w.cx + 9; x += 2) g.fillRect(x - cx, my - cy, 1, 1); }
      }
    }
    // squint: blur the active words to judge the rhythm of their greys
    if (state.squint && INPUT_STATES[state.s]) squintPass(g, cx, cy);
    // the restorer
    const fl = figure.walk > 0 && (Math.floor(figure.walk) & 1);
    const fig = rs > 0.05 ? (fl ? FIGS.bl : FIGS.al) : (fl ? FIGS.b : FIGS.a);
    g.drawImage(fig, Math.round(figure.x) - cx, STREET + 5 - 16 - cy);
    // the wet street: a broken, rippled reflection of everything above the kerb
    const axis = CURB + 1 - cy;
    if (axis < bh) {
      const rows = Math.min(bh - axis, axis);
      for (let r = 1; r < rows; r++) {
        const sy = axis - r, dy = axis + r;
        if (sy < 0) break;
        const wy = CURB + 1 + r;
        const streak = (Math.sin(wy * 1.7) + Math.sin(wy * 0.53 + 1.3)) > -0.2;
        const amp = Math.min(3, 0.4 + r * 0.025);
        const dx = Math.round(Math.sin(wy * 0.9 + T * 1.6) * amp);
        g.globalAlpha = (streak ? 0.42 : 0.16) * (0.35 + 0.65 * Math.min(1, rs * 1.6 + 0.25)) * Math.max(0, 1 - r / 170);
        g.drawImage(buf, 0, sy, bw, 1, dx, dy, bw, 1);
      }
      g.globalAlpha = 1;
    }
    // haze along the street
    const hx = Math.round((T * 3) % W);
    g.drawImage(HAZE, -cx - hx, 392 - cy); g.drawImage(HAZE, -cx - hx + W, 392 - cy);
    // foreground silhouettes
    const fgO = lay(world.fg, 1.1);
    for (const L of LAMPS) {
      const v = lampLevel(L);
      if (v > 0) { const x = L.x + fgO.sx, y = L.y + fgO.sy; if (v > 0.6 || Math.random() < v) { g.drawImage(GLOW.s, x - 10, y - 9); g.fillStyle = '#fff4d8'; g.fillRect(x - 2, y + 1, 5, 2); } }
    }
    // motes
    for (const m of motes) {
      if (m.life <= 0 || !m.max) continue;
      const a = Math.min(1, m.life / 0.8, (m.max - m.life) / 0.8);
      if (a < bayer(Math.round(m.x), Math.round(m.y))) continue;
      g.fillStyle = m.c ? '#fff4d8' : '#f6c66a'; g.fillRect(Math.round(m.x) - cx, Math.round(m.y) - cy, 1, 1);
    }
    if (vignette) g.drawImage(vignette, 0, 0);
    // blit at one integer scale
    g0.imageSmoothingEnabled = false;
    g0.drawImage(buf, 0, 0, bw, bh, 0, 0, bw * view.scale, bh * view.scale);
  }
  function winOn(w, rs, T) {
    let th = w.th;
    if (w.big) th = 0.66; else if (w.cinema != null) th = 0.06 + w.cinema * 0.012; else if (w.cinemaDoor || w.poster) th = 0.14;
    if (rs < th) return false;
    // switch-on flicker in the first moments after crossing the threshold
    const since = (rs - th) * 30;
    if (since < 1) return Math.sin(T * 40 + w.seed * 7) > 0.2 - since;
    return true;
  }
  let squintC = null;
  function squintPass(g, cx, cy) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const w of activeWords()) { const b = w.bounds(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    x0 -= 6; y0 -= 6; x1 += 6; y1 += 6;
    const w = x1 - x0, h = y1 - y0, sw = Math.max(1, Math.round(w / 3)), sh = Math.max(1, Math.round(h / 3));
    if (!squintC || squintC.width !== sw || squintC.height !== sh) squintC = makeCanvas(sw, sh);
    const sg = squintC.getContext('2d'); sg.imageSmoothingEnabled = true; sg.clearRect(0, 0, sw, sh);
    sg.drawImage(buf, x0 - cx, y0 - cy, w, h, 0, 0, sw, sh);
    g.save(); g.imageSmoothingEnabled = true;
    g.fillStyle = 'rgba(20,19,42,0.55)'; g.fillRect(x0 - cx, y0 - cy, w, h);
    g.globalAlpha = 0.95; g.drawImage(squintC, 0, 0, sw, sh, x0 - cx, y0 - cy, w, h);
    g.restore(); g.imageSmoothingEnabled = false;
  }

  // ---------- persistence: Continue Playing ----------
  function saveProgress() {
    const next = state.round + 1;
    if (next >= ROUNDS.length) return;
    try {
      ctx.game.progress.save('main', { state: { v: 1, round: next, score: state.score, stats: { s: state.streak, b: state.bestStreak, a: state.accSum, n: state.accN } }, label: 'Challenge ' + (next + 1) + ' of 10', percent: next / ROUNDS.length, stateSchemaVersion: 1 }).catch(() => { });
    } catch (e) { }
  }
  async function loadProgress() {
    try {
      if (!ctx.game || !ctx.game.progress) return null;
      const p = await Promise.race([ctx.game.progress.load('main'), new Promise(r => ctx.timeout(() => r(null), 2500))]);
      if (!p || p.resumeEligible !== true) return null;
      const s = p.state;
      if (!s || s.v !== 1 || !(s.round >= 1 && s.round < ROUNDS.length) || typeof s.score !== 'number') return null;
      return s;
    } catch (e) { return null; }
  }

  // ---------- boot ----------
  fitView();
  updateLight(true);
  // first frame: the city before the lettering arrives
  setupRoundsPlaceholder();
  function setupRoundsPlaceholder() { /* signs are built once fonts settle */ }
  render();
  ctx.markVisualReady && ctx.markVisualReady('city painted');
  plat('ready');

  await loadFonts(ctx);
  if (destroyed) return;
  fontsReady = true;
  const saved = await loadProgress();
  if (destroyed) return;
  if (saved) {
    resumed = saved;
    state.round = saved.round; state.score = saved.score; state.restore = saved.round / ROUNDS.length; state.restoreShown = state.restore;
    state.completed = saved.round; state.highest = saved.round + 1;
    if (saved.stats) { state.streak = saved.stats.s | 0; state.bestStreak = saved.stats.b | 0; state.accSum = +saved.stats.a || 0; state.accN = saved.stats.n | 0; }
    try { scoreTrack && scoreTrack.set(state.score); } catch (e) { }
    ui.score(state.score, '');
  }
  setupRound(state.round, { silent: true });
  ui.intro(resumed ? state.round : 0);
  ui.chapter(state.round);
  updateLight(true);

  if (DEV) window.__kt = { state, signs, setupRound, go, activeWords, cam, view, world, ROUNDS, enter, doCheck, nudge, select, nextRound, wordRestored, again, gameOver };

  const loopFn = dtMs => { if (destroyed) return; try { update(dtMs / 1000); render(); } catch (e) { if (!loopFn.err) { loopFn.err = 1; console.error(e); plat('error', { message: String(e && e.message || e) }); } } };
  if (ctx.game && ctx.game.loop) ctx.game.loop({ update: loopFn });
  else ctx.onFrame(loopFn);
}
