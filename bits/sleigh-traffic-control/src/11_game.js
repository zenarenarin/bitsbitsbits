// The game: rounds, input, flight, drawing. One plane of coordinates for everything the player touches.
const WARN = { safe: '#f0e2c0', caution: '#f0a856', danger: '#ee7a5c' }, SHADE = '#1c2850';
const CANDLES = 3;

async function startGame(ctx) {
  const canvas = ctx.createCanvas2D({ coordinateSpace: 'css', maxDpr: 2, alpha: false, layer: 'content' });
  const g = canvas.getContext('2d'), dpr = Math.min(2, ctx.nativeDpr || ctx.dpr || 1), audio = makeAudio(ctx), scoreTrack = ctx.game.score();
  let gone = false, attempt = 0; ctx.onDestroy(() => { gone = true; audio.destroy(); });
  const store = { get(k) { try { return ctx.capabilities.storage ? ctx.storage.get(k) : null; } catch (e) { return null; } }, set(k, v) { try { if (ctx.capabilities.storage) ctx.storage.set(k, v); } catch (e) { /* convenience only */ } } };
  const buzz = k => { if (ctx.capabilities.haptics) ctx.platform.haptic(k); };

  // ---- State. `run` lasts one night, `R` one round; both are rebuilt whole, never patched.
  let best = Number(store.get('best')) || 0, run = null, R = null, next = null, mode = 'plan', time = 0, L = {}, scene = null, fading = null, painting = null, freshStart = true, sized = '', healing = 0;
  const newRun = () => ({ rng: makeRng((Math.random() * 4294967296) >>> 0), score: 0, streak: 0, candles: CANDLES, round: 1, delivered: 0, onTime: 0, collisions: 0, near: 0, cleared: 0, bestMult: 1 });
  const mult = () => multiplier(run.streak);

  // ---- Layout
  function layout() {
    const W = ctx.width, Hh = ctx.height, a = ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 120, left: 0 }, small = Hh - a.top - a.bottom < 600;
    const w = Math.min(W - a.left - a.right - 32, 440), x = a.left + (W - a.left - a.right - w) / 2, top = a.top + (a.top < 20 ? 14 : 8), lines = small ? 48 : 56, bottom = a.bottom + 6, lineY = Hh - bottom - 98 - 4 - lines;
    const skyTop = top + (small ? 62 : 74), skyBottom = lineY - 12, k = clamp(Math.min(W / 400, (skyBottom - skyTop + 14) / 488), 0.4, 1.7);
    const spare = skyBottom + 14 - skyTop - 488 * k, oy = skyTop + Math.max(0, spare), ox = (W - 400 * k) / 2;
    L = { W, H: Hh, small, x, w, top, safe: a, k, ox, oy, hintY: skyTop + 6, bottom, line: { x, w, y: lineY, h: lines } };
    ui.layout(L);
  }
  // Painted streets rest on a few hidden surfaces, passed from round to round: one shown, one fading, one being painted.
  const surfaces = [], hidden = () => { const c = ctx.createCanvas({ layer: 'background', input: 'passthrough' }); c.style.visibility = 'hidden'; return c; }, scratch = hidden();
  function* paintTown(round) {
    const used = [scene, fading, R && R.scene, next && next.round && next.round.scene, painting && painting.out].map(o => o && o.canvas); let c = surfaces.find(q => !used.includes(q)); if (!c) surfaces.push(c = hidden());
    const out = { canvas: c, scratch }; if (painting && painting.round === round) painting.out = out; return yield* paintScene(round.town, viewOf(), paintScale(), out);
  }
  // A resize may wipe a surface; a painted one is never clear in its corner.
  const intact = s => !s || s.canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3] > 0;
  function heal() { if (!R || !scene) return; if (next && next.round && !intact(next.round.scene)) { next.round.scene = null; next.painted = false; } if (!intact(scene)) repaint(); }
  function repaint() { painting = null; fading = null; if (next && next.round) { next.round.scene = null; next.painted = false; } R.scene = scene = null; scene = R.scene = finish(paintTown(R)); }
  const toPlane = (x, y) => ({ x: (x - L.ox) / L.k, y: (y - L.oy) / L.k });
  const viewOf = () => ({ x0: -L.ox / L.k, x1: (L.W - L.ox) / L.k, y0: -L.oy / L.k, y1: (L.H - L.oy) / L.k, bank: (L.line.y - L.oy) / L.k - 19, head: [(L.x - 8 - L.ox) / L.k, (L.top - 10 - L.oy) / L.k, (L.x + L.w + 8 - L.ox) / L.k, (L.top + 72 - L.oy) / L.k] });
  const paintScale = () => { const s = L.k * dpr, px = L.W * L.H * dpr * dpr; return px > 3.2e6 ? s * Math.sqrt(3.2e6 / px) : s; };

  // ---- Work done in slices between frames: painting the town, planning the round after this one
  function pump(ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (painting) { const r = painting.gen.next(); if (r.done) { const p = painting; painting = null; if (p.round === R) { fading = scene ? { canvas: scene.canvas, t: 0 } : null; scene = r.value; } else p.round.scene = r.value; } continue; }
      if (next && !next.round) { const r = next.gen.next(); if (r.done) next.round = r.value; continue; }
      if (next && next.round && !next.round.scene && !next.painted) { next.painted = true; painting = { gen: paintTown(next.round), round: next.round }; continue; }
      break;
    }
  }
  const finish = gen => { let r; while (!(r = gen.next()).done); return r.value; };
  function takeRound(n) {
    let r;
    if (next && next.n === n) { r = next.round || finish(next.gen); if (!r.scene && painting && painting.round === r) { r.scene = finish(painting.gen); painting = null; } } else r = finish(makeRound(n, run.rng));
    next = { n: n + 1, gen: makeRound(n + 1, run.rng), round: null };
    return r;
  }

  // ---- Rounds
  // The hint goes in the highest clear band of sky, or failing that the clearest.
  function placeHint() {
    const h = ((R.hint || '').length > 36 ? 52 : 28) / L.k, roof = Math.min(330, ...R.town.towers.map(t => t.apex[1])); let y = 14, most = -1e9;
    for (let q = 12; q + h < roof - 6 || q === 12; q += 4) { const c = Math.min(99, ...R.sleighs.filter(s => Math.abs(s.start.x - 200) < 110 / L.k + 28).map(s => Math.max(s.start.y - 38 - q - h, q - s.start.y - 24))); if (c > most) { most = c; y = q; } if (c >= 2) break; }
    ui.hintAt(L.oy + y * L.k);
  }
  function openRound(n) {
    const old = scene; R = takeRound(n);
    R.plans = R.sleighs.map(s => ({ type: s.type, start: s.start, rest: s.rest, route: null, delay: 0 }));
    R.vis = R.sleighs.map((s, i) => ({ flip: s.rest ? -1 : 1, a: s.rest, gait: i * 0.31, tilt: 0, seed: i + 1, alpha: 1, head: { x: s.start.x, y: s.start.y, a: s.rest }, tail: { x: s.start.x - Math.cos(s.rest) * s.type.gap, y: s.start.y, a: s.rest }, trail: [], leave: 0, glow: 0, spin: 0 }));
    Object.assign(R, { active: 0, history: [], drag: null, check: null, cross: [], tries: 0, clockLeft: R.clock, base: run.score, flight: null, preview: null, scrub: false, dirty: true, lastTick: 0 });
    if (!R.scene) R.scene = finish(paintTown(R));
    scene = R.scene; fading = old ? { canvas: old.canvas, t: 0 } : null;
    mode = 'plan'; fx.length = 0; smoke.length = 0; placeHint(); ui.hint(R.hint || ''); ui.say(null); audio.mood('plan'); audio.wind(0); recheck(); hud();
  }
  function retryRound() {
    run.score = R.base; scoreTrack.set(run.score); R.tries++; R.clockLeft = R.clock ? Math.max(30, R.clock * 0.6) : 0; R.flight = null; R.preview = null; R.drag = null;
    R.sleighs.forEach((s, i) => { const v = R.vis[i]; v.alpha = 1; v.leave = 0; v.spin = 0; v.trail.length = 0; v.glow = 0; v.settle = true; });
    mode = 'plan'; ui.say(null); audio.mood('plan'); audio.wind(0); recheck(); hud();
  }
  function startRun() {
    attempt++; run = newRun(); run.previousBest = best; next = null; painting = null; scoreTrack.set(0); ui.end(false); openRound(1);
    if (!freshStart) ctx.platform.start(); else freshStart = 'waiting';
  }
  const gesture = () => { audio.unlock(); if (freshStart === 'waiting') { freshStart = false; ctx.platform.start(); } ctx.platform.interact(); };

  // ---- Planning
  const ready = p => !!(p.route && !p.route.problem);
  function recheck() {
    const old = R.check ? R.check.conflicts.filter(c => c.level === 'danger').length : 0;
    R.check = predict(R.plans, R.town); R.cross = crossings(R.plans).filter(c => !R.check.conflicts.some(k => k.a === c.a && k.b === c.b && hypot(k.x - c.x, k.y - c.y) < 46));
    const n = R.check.conflicts.filter(c => c.level === 'danger').length; if (n > old) { audio.play('warn'); buzz('warning'); }
    audio.mood(n ? 'tense' : 'plan'); panel();
  }
  const snapshot = () => { R.history.push(R.plans.map(p => ({ route: p.route, delay: p.delay }))); if (R.history.length > 40) R.history.shift(); };
  function setDelay(d) { if (mode !== 'plan') return; gesture(); const p = R.plans[R.active]; if (p.delay === d) return; snapshot(); p.delay = d; audio.play('notch', d); buzz('light'); recheck(); }
  function undo() { if (mode !== 'plan' || !R.history.length) return; gesture(); const h = R.history.pop(); h.forEach((s, i) => { R.plans[i].route = s.route; R.plans[i].delay = s.delay; }); audio.play('erase'); recheck(); }
  function clearRoute() { if (mode !== 'plan' || !R.plans[R.active].route) return; gesture(); snapshot(); R.plans[R.active].route = null; audio.play('erase'); recheck(); }
  function select(i) { if (R.active !== i) { R.active = i; audio.play('pick'); buzz('light'); } panel(); }

  function panel() {
    if (!R || !ui) return; const E = ui.E, p = R.plans[R.active], s = R.sleighs[R.active], arr = R.check && R.check.arrivals[R.active];
    ui.set(E.who, s.type.id === 'standard' ? s.mark.name : `${s.mark.name} · ${s.type.name}`);
    let info = `DUE ${s.due.toFixed(1)} s`, cls = '';
    if (p.route && p.route.problem) { info = { tight: 'TURN TOO TIGHT', building: 'TOO NEAR A ROOF', unfinished: 'LINE UNFINISHED' }[p.route.problem]; cls = 'bad'; }
    else if (arr != null) { const late = arr > s.due; info = `LANDS ${arr.toFixed(1)} · DUE ${s.due.toFixed(1)}`; if (late) cls = 'late'; }
    ui.set(E.info, info); E.info.className = cls;
    Array.from(E.delays.children).forEach((b, d) => b.setAttribute('aria-pressed', String(p.delay === d)));
    E.clear.style.visibility = p.route ? 'visible' : 'hidden'; E.undo.disabled = !R.history.length;
    const left = R.plans.filter(q => !ready(q)).length, dang = R.check ? R.check.conflicts.filter(c => c.level === 'danger').length : 0, caut = R.check ? R.check.conflicts.length - dang : 0, lates = R.check ? R.check.arrivals.filter((a, i) => a != null && a > R.sleighs[i].due).length : 0;
    E.go.disabled = left > 0; E.preview.disabled = left === R.plans.length;
    ui.set(E.goB, left ? (left === 1 ? '1 ROUTE TO DRAW' : left + ' ROUTES TO DRAW') : 'DISPATCH ALL');
    if (left === R.plans.length) delete E.goS.dataset.s; else E.goS.dataset.s = dang ? 'danger' : caut ? 'caution' : 'safe'; ui.set(E.goS, dang ? (dang === 1 ? '1 COLLISION AHEAD' : dang + ' COLLISIONS AHEAD') : caut ? 'CLOSE PASSING' : left ? (left === R.plans.length ? 'DRAG FROM A SLEIGH' : 'TRAFFIC CLEAR SO FAR') : lates ? lates + ' WILL BE LATE' : 'TRAFFIC CLEAR');
    E.preview.innerHTML = R.preview && !R.scrub ? ICON.stop : ICON.play;
  }
  function hud() {
    const E = ui.E, m = mult(), us = v => v.toLocaleString('en-US'); ui.num(E.score, us(run.score)); ui.num(E.best, us(Math.max(best, run.score))); ui.set(E.round, 'Round ' + run.round); ui.num(E.mult, '×' + m); E.mult.classList.toggle('on', m > 1); ui.tries(run.candles);
    E.plan.classList.toggle('off', mode !== 'plan'); E.fly.classList.toggle('off', mode !== 'flight');
    const used = R.flight && R.flight.holdUsed; E.star.disabled = !!used; E.star.classList.toggle('armed', !!R.armed); ui.set(E.starS, used ? 'Used this round' : R.armed ? 'Now tap a sleigh' : 'Stops one sleigh, once');
    // The middle of the top line counts down while planning, and counts presents in while flying.
    E.clock.hidden = mode === 'plan' && !R.clock; ui.set(E.clockL, mode === 'plan' ? 'To dispatch' : 'Delivered');
    if (mode !== 'plan') { E.clock.classList.remove('low'); ui.num(E.clockN, `${R.flight ? R.flight.bodies.filter(b => b.state === 'done').length : 0}/${R.sleighs.length}`); }
  }

  // ---- Pointer
  const pos = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const onLine = q => q.y >= L.line.y - 6 && q.y <= L.line.y + L.line.h + 6 && q.x >= L.x - 6 && q.x <= L.x + L.w + 6;
  let pointer = null;
  function nearestSleigh(p, reach) { let b = -1, m = reach; R.sleighs.forEach((s, i) => { const v = R.vis[i]; if (v.leave || v.alpha < 0.5) return; const d = Math.min(hypot(p.x - v.head.x, p.y - v.head.y), hypot(p.x - v.tail.x, p.y - v.tail.y), hypot(p.x - (v.head.x + v.tail.x) / 2, p.y - (v.head.y + v.tail.y) / 2)) - (i === R.active ? 4 : 0); if (d < m) { m = d; b = i; } }); return b; }
  ctx.listen(canvas, 'pointerdown', e => {
    if (pointer !== null || !R) return; const q = pos(e), p = toPlane(q.x, q.y), reach = Math.max(30, 26 / L.k); e.preventDefault(); gesture();
    if (mode === 'fail' || mode === 'clear') { if (R.pause > 0.5) R.skip = true; return; }
    if (mode === 'flight') { const i = nearestSleigh(p, reach + 10); if (i >= 0) hold(i); return; }
    if (mode !== 'plan') return;
    const grab = () => { pointer = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* the drag still works inside the canvas */ } };
    if (onLine(q)) { grab(); R.scrub = true; scrubTo(q.x); return; }
    if (R.preview) { R.preview = null; panel(); }
    // Take up an unfinished line at its end, or start from a sleigh.
    const cur = R.plans[R.active].route; let i = -1, resume = false;
    if (cur && cur.problem === 'unfinished') { const t = cur.pts[cur.pts.length - 1]; if (hypot(p.x - t.x, p.y - t.y) < reach) { i = R.active; resume = true; } }
    if (i < 0) i = nearestSleigh(p, reach);
    if (i < 0) { const c = R.sleighs.findIndex(s => hypot(p.x - s.drop.x, p.y - s.drop.y - 8) < 24); if (c >= 0) select(c); return; }
    grab(); select(i); const s = R.sleighs[i];
    R.drag = { i, from: p, pts: resume ? R.drafts[i].slice() : [{ x: s.start.x, y: s.start.y }], live: resume, blocked: 0, at: p, saved: false };
  });
  ctx.listen(canvas, 'pointermove', e => {
    if (e.pointerId !== pointer || !R) return; const q = pos(e); if (R.scrub) { scrubTo(q.x); return; }
    const d = R.drag; if (!d || mode !== 'plan') return; const p = d.at = toPlane(q.x, q.y); if (!d.live && hypot(p.x - d.from.x, p.y - d.from.y) < 9) return;
    if (!d.saved) { d.saved = true; d.live = true; snapshot(); ui.hint(null); }
    const s = R.sleighs[d.i], T = s.type; let hit = !extendDraft(R.town, d.pts, p, T); d.blocked = hit ? Math.min(1, d.blocked + 0.25) : 0; if (hit) audio.play('blocked');
    const near = hypot(p.x - s.drop.x, p.y - s.drop.y) < 21 || (Math.abs(p.x - s.drop.x) < 16 && p.y > s.drop.y && p.y < s.drop.y + 40);
    let done = false;
    if (near) { const t = d.pts[d.pts.length - 1]; if (hypot(t.x - s.drop.x, t.y - s.drop.y) >= 34 && !lineClear(R.town, t, s.drop, T.radius)) { const way = findPath(R.town, t, s.drop, T.radius + 1.5); if (way) for (let i = 1; i < way.length; i++) d.pts.push(way[i]); } }
    if (near) { const t = d.pts[d.pts.length - 1]; if (hypot(t.x - s.drop.x, t.y - s.drop.y) < 34 || lineClear(R.town, t, s.drop, T.radius)) { while (d.pts.length > 2 && hypot(d.pts[d.pts.length - 1].x - s.drop.x, d.pts[d.pts.length - 1].y - s.drop.y) < 13) d.pts.pop(); if (hypot(d.pts[d.pts.length - 1].x - s.drop.x, d.pts[d.pts.length - 1].y - s.drop.y) > 1) d.pts.push({ x: s.drop.x, y: s.drop.y }); done = true; } }
    d.dirty = true; d.done = done; if (done) endDrag();
    else audio.play('draw', d.pts.length / 60);
  });
  function drawRoute() { const d = R.drag; if (!d || !d.live) return; const p = R.plans[d.i]; p.route = d.done ? finishRoute(R.town, d.pts, p.type) : buildRoute(R.town, d.pts, p.type, false); d.dirty = false; }
  function endDrag() {
    const d = R.drag; R.drag = null; if (!d || !d.live || d.pts.length < 2) { return; }
    R.drag = d; drawRoute(); R.drag = null; (R.drafts = R.drafts || [])[d.i] = d.pts.slice();
    const r = R.plans[d.i].route, s = R.sleighs[d.i];
    if (d.done && r && !r.problem) {
      audio.play('snap'); buzz('medium'); R.vis[d.i].glow = 1; pop(s.drop.x, s.drop.y, s.mark.rgb, 9);
      const j = R.plans.findIndex(q => !ready(q)); recheck(); if (j >= 0) { R.active = j; panel(); }
    } else {
      buzz('light'); recheck();
      const other = d.done ? null : R.sleighs.find((o, k) => k !== d.i && hypot(d.at.x - o.drop.x, d.at.y - o.drop.y) < 24);
      if (other) { floats.push({ x: other.drop.x, y: other.drop.y - 14, t: 0, s: 'WRONG CHIMNEY', c: WARN.danger }); audio.play('blocked'); }
    }
  }
  const release = e => { if (e.pointerId !== pointer) return; pointer = null; if (!R) return; if (R.scrub) { R.scrub = false; if (mode === 'plan') R.preview = null; panel(); return; } if (mode === 'plan') endDrag(); else R.drag = null; };
  ctx.listen(canvas, 'pointerup', release); ctx.listen(canvas, 'pointercancel', release);
  const span = () => Math.max(6, R.flight ? R.flight.t : 0, R.check ? R.check.end : 0, ...R.sleighs.map(s => s.due)) + 0.6;
  const lineX0 = () => L.line.x + 24, lineW = () => L.line.w - 28, lineX = t => lineX0() + lineW() * t / R.span;
  function scrubTo(x) { if (mode !== 'plan' || !R.plans.some(ready)) return; R.preview = { t: clamp((x - lineX0()) / lineW(), 0, 1) * R.span }; panel(); }

  // ---- Flight
  function dispatch(auto) {
    if (mode !== 'plan' || (!auto && !R.plans.every(ready))) return; if (!auto) gesture();
    R.drag = null; R.preview = null; pointer = null; R.scrub = false; R.plans.forEach(p => { if (!ready(p)) p.route = null; });
    R.flight = makeFlight(R.plans, R.town); R.acc = 0; R.armed = 0; R.slow = 1; R.landed = 0; R.vis.forEach(v => { v.trail.length = 0; }); mode = 'flight'; ui.hint(null); audio.play('dispatch'); audio.mood('flight'); audio.wind(1); buzz('medium'); hud();
  }
  function arm() { if (mode !== 'flight' || R.flight.holdUsed) return; gesture(); R.armed = R.armed ? 0 : 2.4; hud(); }
  function hold(i) {
    if (!holdSleigh(R.flight, i)) return; R.armed = 0; const v = R.vis[i]; v.star = 1; audio.play('hold'); buzz('success');
    for (let k = 0; k < 22; k++) { const a = TAU * k / 22; spark(v.head.x, v.head.y, Math.cos(a) * 42, Math.sin(a) * 42, [255, 224, 150], 0.9, 1.1); } hud();
  }
  function gain(points, x, y, label) { const n = Math.round(points * mult()); run.score += n; scoreTrack.set(run.score); floats.push({ x, y, t: 0, s: (label ? label + '  ' : '') + '+' + n, c: label === 'LATE' ? '#c9a878' : '#ffe2a2' }); hud(); }
  function onEvent(e) {
    const s = e.i != null ? R.sleighs[e.i] : null;
    if (e.type === 'depart') audio.play('launch');
    else if (e.type === 'deliver') {
      const v = R.vis[e.i], p = deliveryPoints(e.t, s.due, R.plans[e.i].route.length, s.ref); v.leave = 0.001; v.glow = 1.6; run.delivered++; if (p.onTime) run.onTime++;
      fx.push({ k: 'gift', x: v.tail.x, y: v.tail.y, tx: s.chimney.x, ty: s.chimney.y + 2, t: 0, rgb: s.mark.rgb }); audio.play('deliver', R.landed++); buzz('success'); gain(p.points, s.drop.x, s.drop.y - 16, p.onTime ? '' : 'LATE');
    } else if (e.type === 'near') { run.near++; audio.play('near'); buzz('light'); gain(POINTS.near, e.x, e.y - 12, 'CLOSE CALL'); }
    else if (e.type === 'collide' || e.type === 'building') {
      run.collisions++; audio.play('crash'); buzz('error'); R.slow = 0.3; const who = e.type === 'collide' ? [e.a, e.b] : [e.i];
      for (const i of who) { const v = R.vis[i]; v.spin = (i % 2 ? 1 : -1) * 0.7; v.vx = Math.cos(v.head.a) * 26; v.vy = -30; }
      for (let k = 0; k < 30; k++) { const a = Math.random() * TAU, q = 16 + Math.random() * 62; spark(e.x, e.y, Math.cos(a) * q, Math.sin(a) * q, k % 3 ? [226, 234, 250] : [246, 196, 110], 0.7 + Math.random() * 0.7, 1 + Math.random()); }
      fx.push({ k: 'ring', x: e.x, y: e.y, t: 0 });
      fail('COLLISION', e.type === 'collide' ? `${R.sleighs[e.a].mark.name} and ${R.sleighs[e.b].mark.name} met at ${R.flight.t.toFixed(1)} seconds` : 'A sleigh struck a rooftop', { x: e.x, y: e.y });
    }
  }
  function fail(head, text, at) {
    if (mode !== 'flight') return; mode = 'fail'; R.pause = 0; R.skip = false; run.streak = 0; run.candles--; R.armed = 0; audio.wind(0);
    R.hit = at || null; ui.say(head, text + '.', run.candles > 0 ? `Routes preserved. ${run.candles === 1 ? '1 try' : run.candles + ' tries'} left.` : 'No tries left.', true); hud(); ctx.platform.milestone('round_failed', { round: run.round });
  }
  function roundOver() {
    const lost = R.flight.bodies.filter(b => b.state !== 'done').length;
    if (lost) { fail('UNDELIVERED', lost === 1 ? 'One sleigh never left' : lost + ' sleighs never left'); audio.play('crash'); return; }
    run.bestMult = Math.max(run.bestMult, mult()); const bonus = Math.round(POINTS.perfect * mult()); run.score += bonus; scoreTrack.set(run.score); run.cleared++; const was = mult(); run.streak++; const m = mult();
    mode = 'clear'; R.pause = 0; R.skip = false; audio.play('clear'); audio.wind(0); audio.mood('plan'); { const n = R.sleighs.length, ok = R.flight.bodies.filter((b, i) => R.flight.arrivals ? R.flight.arrivals[i] <= R.sleighs[i].due : b.arrived <= R.sleighs[i].due).length; ui.say(`Round ${run.round} complete`, `${n} delivered, ${ok === n ? (n === 1 ? 'on time' : 'all on time') : ok + ' on time'}.`, `Bonus +${bonus}.${m > was ? ` Streak ×${m}.` : ''}`); } hud(); if (run.score > best) { best = run.score; store.set('best', best); }
    ctx.platform.milestone('round_clear', { round: run.round, score: run.score });
    // A cleared round is safe, so a new best is sent now in case the player leaves before the night ends.
    if (run.score > run.previousBest) submitScore().catch(e => ctx.platform.error({ stage: 'checkpoint', message: String(e && e.message || e) }));
  }
  const submitScore = () => scoreTrack.submit('score', { label: run.score.toLocaleString('en-US') + ' pts' });
  function endRun() {
    mode = 'end'; ui.say(null); hud(); const owner = attempt, prev = run.previousBest, isBest = run.score > prev; if (run.score > best) best = run.score; store.set('best', best);
    const E = ui.E; ui.num(E.big, run.score.toLocaleString('en-US')); ui.set(E.was, isBest ? 'YOUR BEST NIGHT YET' : 'BEST ' + best.toLocaleString('en-US')); E.was.classList.toggle('new', isBest);
    E.dl.innerHTML = [['Presents delivered', run.delivered], ['On time', run.onTime], ['Rounds cleared', run.cleared], ['Collisions', run.collisions], ['Best streak', '×' + run.bestMult]].map(r => `<dt>${r[0]}</dt><dd class="num">${String(r[1]).replace('×', '<em>x</em>')}</dd>`).join('');
    ui.set(E.board, 'Reading the leaderboard…'); ui.end(true); audio.mood(isBest ? 'best' : 'result'); audio.play(isBest ? 'best' : 'end'); ctx.platform.fail({ score: run.score, round: run.round });
    const mine = () => !gone && owner === attempt && mode === 'end';
    submitScore().then(() => scoreTrack.leaderboard('score', { scope: 'global', period: 'all_time', limit: 3 })).then(b => {
      if (!mine()) return; E.board.textContent = ''; const me = b && b.viewerRank, rows = ((b && b.rows) || []).slice(0, 3);
      const add = (rank, name, value, c) => { const d = document.createElement('div'); if (c) d.className = 'me'; const l = document.createElement('span'), r = document.createElement('span'); l.textContent = `${rank}  ${name}`; r.textContent = Number(value).toLocaleString('en-US'); d.appendChild(l); d.appendChild(r); E.board.appendChild(d); };
      rows.forEach((r, i) => { const self = me && r.rank === me.rank; add(r.rank || i + 1, self ? 'You' : r.username || r.displayName || 'Dispatcher', r.value, self); });
      if (me && me.rank != null && !rows.some(r => r.rank === me.rank)) add(me.rank, 'You', me.value, true);
      if (!rows.length && !me) E.board.textContent = 'No scores on the board yet.';
    }).catch(() => { if (mine()) ui.set(E.board, 'Leaderboard unavailable. Your best is kept on this device.'); });
  }

  // ---- Particles and floating figures
  const fx = [], floats = [], sparks = [], smoke = [];
  const spark = (x, y, vx, vy, rgb, life, r) => { if (sparks.length < 260) sparks.push({ x, y, vx, vy, rgb, life, max: life, r }); };
  const pop = (x, y, rgb, n) => { for (let i = 0; i < n; i++) { const a = TAU * i / n + Math.random() * 0.3; spark(x, y, Math.cos(a) * 26, Math.sin(a) * 26, rgb, 0.55, 0.8); } };
  const flakes = []; { const r = makeRng(3); for (let i = 0; i < 84; i++) { const d = i < 48 ? 0 : i < 77 ? 1 : 2; flakes.push({ d, x: r(), y: r(), v: [11, 24, 52][d] * r.range(0.8, 1.2), s: [0.5, 0.95, 1.5][d] * r.range(0.75, 1.25), w: r() * TAU }); } }

  // ---- Step
  function update(ms) {
    const dt = Math.min(0.08, ms / 1000); time += dt; pump(mode === 'flight' ? 3 : 5); if (!R) return;
    if (healing && --healing % 5 === 0) heal();
    if (R.drag && R.drag.dirty) { drawRoute(); panel(); }
    if (fading) { fading.t += dt / 0.7; if (fading.t >= 1) fading = null; }
    if (mode === 'plan') {
      if (R.clock && !(run.round === 3 && !R.plans.some(p => p.route))) {
        R.clockLeft -= dt; const s = Math.max(0, Math.ceil(R.clockLeft)); ui.num(ui.E.clockN, s); ui.E.clock.classList.toggle('low', s <= 10); if (s <= 10 && s !== R.lastTick) { R.lastTick = s; audio.play('tick'); }
        if (R.clockLeft <= 0) { if (R.drag) endDrag(); dispatch(true); }
      } else if (R.clock) ui.num(ui.E.clockN, Math.ceil(R.clockLeft));
      if (R.preview && !R.scrub) { R.preview.t += dt * 2.4; if (R.preview.t > R.check.end + 0.3) { R.preview = null; panel(); } }
    }
    if (R.flight && (mode === 'flight' || mode === 'fail')) {
      if (R.armed) { R.armed -= dt; if (R.armed <= 0) { R.armed = 0; hud(); } }
      const want = mode === 'fail' ? 0.3 : R.armed ? 0.3 : 1; R.slow += (want - R.slow) * Math.min(1, dt * 12); R.acc += dt * R.slow;
      while (R.acc >= DT) { R.acc -= DT; if (R.flight.over) break; for (const e of stepFlight(R.flight).slice()) if (mode === 'flight' || e.type === 'collide') onEvent(e); if (mode === 'fail') { R.acc = 0; break; } }
      const f = R.flight.bodies.filter(b => b.state === 'flying').length; if (f && mode === 'flight') audio.play('trot', f / R.sleighs.length);
      if (mode === 'flight' && R.flight.over) { R.tailOff = (R.tailOff || 0) + dt; if (R.tailOff > 0.45) { R.tailOff = 0; roundOver(); } }
    }
    if (mode === 'fail' || mode === 'clear') { R.pause += dt; if (R.skip || R.pause > (mode === 'fail' ? 2.6 : 1.9)) { if (mode === 'clear') { run.round++; openRound(run.round); } else if (run.candles > 0) retryRound(); else endRun(); } }
    // Figures in the sky follow the simulation; they never lead it.
    R.vis.forEach((v, i) => {
      const s = R.sleighs[i], p = R.plans[i], b = R.flight && R.flight.bodies[i], flying = b && b.state === 'flying'; v.star = Math.max(0, (v.star || 0) - dt / HOLD_SECONDS); v.glow = Math.max(0, v.glow - dt * 0.8);
      if (v.spin && mode === 'fail') { v.vy += 90 * dt; v.head.x += v.vx * dt; v.head.y += v.vy * dt; v.tail.x += v.vx * 0.7 * dt; v.tail.y += v.vy * 0.8 * dt; v.head.a += v.spin * dt; v.tail.a -= v.spin * 0.7 * dt; v.alpha = Math.max(0, v.alpha - dt * 0.5); return; }
      if (v.leave) { v.leave += dt; const k = v.leave; v.head.x += Math.cos(v.face) * 34 * dt * (1 + k * 2); v.tail.x += Math.cos(v.face) * 34 * dt * (1 + k * 2); v.head.y -= 62 * dt * (1 + k); v.tail.y -= 48 * dt * (1 + k); const a = Math.atan2(v.head.y - v.tail.y, v.head.x - v.tail.x); v.head.a = v.tail.a = a; v.alpha = clamp(1.15 - k * 0.9, 0, 1); v.gait += dt * 2.2; return; }
      if (b && b.state !== 'grounded') { v.head.x = b.head.x; v.head.y = b.head.y; v.tail.x = b.tail.x; v.tail.y = b.tail.y; const da = b.tail.a - v.tail.a; v.tilt += (clamp(da / Math.max(dt, 0.001) * 0.05, -0.22, 0.22) - v.tilt) * Math.min(1, dt * 6); v.head.a = b.head.a; v.tail.a = b.tail.a; v.face = Math.cos(b.head.a) >= 0 ? 0 : Math.PI; }
      else {
        let a = p.route && p.route.pts.length > 3 ? p.route.ang[0] : s.rest, d = a - v.a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; v.a += d * Math.min(1, dt * 9); v.tilt *= 0.9; v.face = 0;
        const e = v.settle ? Math.min(1, dt * 7) : 1; v.head.x += (s.start.x - v.head.x) * e; v.head.y += (s.start.y - v.head.y) * e; if (v.settle && hypot(s.start.x - v.head.x, s.start.y - v.head.y) < 0.5) v.settle = false; v.head.a = v.tail.a = v.a; v.tail.x = v.head.x - Math.cos(v.a) * s.type.gap; v.tail.y = v.head.y - Math.sin(v.a) * s.type.gap;
      }
      const c = Math.cos(v.head.a), side = c > 0.12 ? 1 : c < -0.12 ? -1 : v.side || 1; v.side = side; v.flip += (side - v.flip) * Math.min(1, dt * 11);
      v.gait += dt * (flying ? 0.5 + b.v / 42 : 0.25);
      if (flying) { v.trail.push(v.tail.x, v.tail.y); if (v.trail.length > 150) v.trail.splice(0, 2); if (b.v > 8 && Math.random() < dt * 14) spark(v.tail.x - Math.cos(v.tail.a) * 12, v.tail.y - Math.sin(v.tail.a) * 12 + 5, -Math.cos(v.tail.a) * 8 + (Math.random() - 0.5) * 12, 4 + Math.random() * 10, Math.random() < 0.4 ? s.mark.rgb : [255, 226, 170], 0.7 + Math.random() * 0.6, 0.5 + Math.random() * 0.5); } else if (v.trail.length) v.trail.splice(0, 4);
    });
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 16 * dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) if ((floats[i].t += dt) > 1.5) floats.splice(i, 1);
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.k === 'gift' && f.t > 0.34) { fx.splice(i, 1); for (let k = 0; k < 20; k++) spark(f.tx, f.ty, (Math.random() - 0.5) * 50, -20 - Math.random() * 62, k % 3 ? [255, 208, 120] : f.rgb, 0.6 + Math.random() * 0.7, 0.7 + Math.random() * 0.6); } else if (f.t > 1.4) fx.splice(i, 1); }
    // Chimney smoke, thin and slow.
    R.puff = (R.puff || 0) - dt; if (R.puff <= 0) { R.puff = 0.24; R.stack = ((R.stack || 0) + 1) % 8; const h = R.town.houses[R.stack]; if (!R.sleighs.some(s => s.house === R.stack) && h.chimney.x > viewOf().x0) smoke.push({ x: h.chimney.x, y: h.chimney.y, t: 0, s: R.stack }); }
    for (let i = smoke.length - 1; i >= 0; i--) { const s = smoke[i]; s.t += dt; if (s.t > 4.4) smoke.splice(i, 1); }
    for (const f of flakes) { f.y += f.v * dt / L.H; f.x += (Math.sin(time * 0.6 + f.w) * 7 + 4) * (0.5 + f.d * 0.5) * dt / L.W; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); } if (f.x > 1.02) f.x -= 1.04; }
  }

  // ---- Draw
  function trace(p, from, to) { g.beginPath(); for (let i = from; i <= to; i++) i === from ? g.moveTo(p[i].x, p[i].y) : g.lineTo(p[i].x, p[i].y); }
  function drawRouteLine(i, active, dim) {
    const p = R.plans[i], r = p.route; if (!r) return; const s = R.sleighs[i], bad = r.problem === 'tight' || r.problem === 'building', col = bad ? WARN.danger : s.mark.color, n = r.pts.length - 1;
    // Fine dots over a soft shade, so a route reads as well across a lit wall as across the sky.
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; trace(r.pts, 0, n); g.strokeStyle = SHADE; g.lineWidth = active ? 4 : 3; g.globalAlpha = (active ? 0.42 : 0.3) * dim; g.stroke();
    g.setLineDash([0.01, active ? 5 : 6]); g.lineDashOffset = -time * (active ? 5 : 0); g.strokeStyle = col; g.lineWidth = active ? 2.3 : 1.6; g.globalAlpha = (active ? 1 : 0.75) * dim; g.stroke(); g.setLineDash([]);
    if (r.problem === 'unfinished' && !(R.drag && R.drag.i === i)) { const e = r.pts[n]; g.globalAlpha = 1; g.lineWidth = 1.2; g.beginPath(); g.arc(e.x, e.y, 5.5 + Math.sin(time * 3) * 0.8, 0, TAU); g.stroke(); }
    if (bad && r.spot) { g.globalAlpha = 1; g.lineWidth = 1.4; g.beginPath(); g.arc(r.spot.x, r.spot.y, 9, 0, TAU); g.stroke(); }
    g.restore();
  }
  // The sign over a chimney, and over the sleigh that is looking for it: the same small disc.
  function disc(x, y, r, mark, on) { g.fillStyle = SHADE; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); if (on) { g.strokeStyle = mark.color; g.lineWidth = 1.3; g.stroke(); } drawMark(g, mark, x, y, r * 0.62); }
  function drawDrop(i, active) {
    const s = R.sleighs[i], d = s.drop, v = R.vis[i], done = v.leave > 0, set = ready(R.plans[i]);
    if (done || v.glow > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, s.chimney.x, s.chimney.y - 2, 16 + 20 * v.glow, clamp(0.3 + v.glow * 0.5, 0, 0.9), '#ffb867'); g.restore(); }
    if (done) return;
    if (active && !set && mode === 'plan') { const q = (time * 0.7) % 1; g.strokeStyle = s.mark.color; g.lineWidth = 1.2; g.globalAlpha = 0.7 * (1 - q); g.beginPath(); g.arc(d.x, d.y, 10 + q * 8, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    disc(d.x, d.y, 9.5, s.mark, true);
  }
  function label(t, x, y, size, col, al) { g.font = `${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = al; g.lineJoin = 'round'; g.strokeStyle = SHADE; g.lineWidth = 3.2; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); g.globalAlpha = 1; }
  const cross = (x, y, q) => { g.beginPath(); g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); g.stroke(); };
  function drawWarnings() {
    const busy = c => R.check.conflicts.some(k => Math.abs(k.x - c.x) < 62 && Math.abs(k.y - c.y) < 26);
    const mineOf = c => c.a === R.active || c.b === R.active;
    for (const c of R.cross) { if (R.sleighs.some(s => hypot(s.drop.x - c.x, s.drop.y - c.y) < 17) || R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; const m = mineOf(c); g.globalAlpha = m ? 1 : 0.7; g.fillStyle = SHADE; g.strokeStyle = WARN.safe; g.lineWidth = 1; g.beginPath(); g.arc(c.x, c.y, 3, 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 1; if (m && !R.preview && !busy(c)) label(c.dt.toFixed(1) + ' s apart', c.x, c.y - 11, 13, WARN.safe, 1); }
    const said = []; for (const c of R.check.conflicts.slice().sort((a, b) => (b.level === 'danger') - (a.level === 'danger') || mineOf(b) - mineOf(a) || a.t - b.t)) {
      if (R.drag && (c.a === R.drag.i || c.b === R.drag.i)) continue; const bad = c.level === 'danger', col = WARN[c.level], r = bad ? 9 : 7;
      g.save(); g.strokeStyle = col; g.lineCap = 'round'; g.fillStyle = SHADE; g.globalAlpha = 0.8; g.beginPath(); g.arc(c.x, c.y, r, 0, TAU); g.fill(); g.globalAlpha = 1; g.lineWidth = 1.5; if (!bad) g.setLineDash([3, 3.3]); g.stroke(); g.setLineDash([]);
      if (bad) { g.lineWidth = 1.9; cross(c.x, c.y, 3); const q = (time * 0.8) % 1; g.lineWidth = 1; g.globalAlpha = 0.6 * (1 - q); g.beginPath(); g.arc(c.x, c.y, r + q * 7, 0, TAU); g.stroke(); } else { g.fillStyle = col; g.beginPath(); g.arc(c.x, c.y, 1.7, 0, TAU); g.fill(); } g.restore();
      if (!R.preview && !said.some(q => Math.abs(q.x - c.x) < 74 && Math.abs(q.y - c.y) < 17) && said.push(c)) label((bad ? 'collide at ' : 'close at ') + c.t.toFixed(1) + ' s', c.x, c.y - r - 9, 14, bad ? '#ffb39c' : '#f8cb8d', 1);
    }
  }
  const ghost = { h: {}, t: {} };
  function drawGhosts() {
    const t = R.preview.t; R.plans.forEach((p, i) => { if (!ready(p)) return; const pr = profile(p.type, p.route.length), c = t - p.delay; if (c >= pr.T) return; const s = distanceAt(pr, c); routeAt(p.route, s, ghost.h); routeAt(p.route, s - p.type.gap, ghost.t); drawTeam(g, { type: p.type, mark: R.sleighs[i].mark, head: ghost.h, tail: ghost.t, flip: Math.cos(ghost.h.a) >= 0 ? 1 : -1, time, seed: i, gait: t * 1.7 + i * 0.3, moving: true, alpha: 0.95 }); });
  }
  // The flight schedule: one row to a sleigh, one scale of seconds. It lies straight on the snow.
  function drawTimeline() {
    if (mode === 'plan') drawMark(g, R.sleighs[R.active].mark, L.x + 10, L.H - L.bottom - 76, 9);
    const l = L.line, n = R.sleighs.length, axis = 13, rh = Math.min(13, (l.h - axis) / n), y0 = l.y + (l.h - axis - rh * n) + rh / 2, foot = l.y + l.h - axis + 1, base = span(), X = lineX; R.span = R.span ? R.span + (base - R.span) * 0.2 : base;
    const t = R.flight && mode !== 'plan' ? R.flight.t : R.preview ? R.preview.t : null, now = t == null ? null : X(Math.min(t, R.span)), step = R.span > 13 ? 5 : 2;
    g.save(); g.lineCap = 'butt'; g.font = `13px ${FACE}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineWidth = 1;
    for (let k = 0; k <= R.span; k += step) { const x = X(k); g.strokeStyle = 'rgba(169,182,212,.16)'; g.beginPath(); g.moveTo(x, y0 - rh / 2); g.lineTo(x, foot); g.stroke(); if (now == null || Math.abs(now - x) > 30) { g.fillStyle = '#a9b6d4'; g.fillText(k + (k ? '' : ' s'), x, foot + 8); } }
    R.sleighs.forEach((s, i) => {
      const y = y0 + i * rh, p = R.plans[i], arr = R.check && R.check.arrivals[i], on = i === R.active && mode === 'plan'; drawMark(g, s.mark, l.x + 6, y, Math.min(5, rh * 0.46));
      g.strokeStyle = 'rgba(169,182,212,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(s.due), y); g.stroke();
      if (ready(p) && arr != null) { g.strokeStyle = s.mark.color; g.lineWidth = on ? 4 : 3; g.globalAlpha = on || mode !== 'plan' ? 1 : 0.72; g.beginPath(); g.moveTo(X(p.delay), y); g.lineTo(X(Math.min(arr, s.due)), y); g.stroke(); if (arr > s.due) { g.strokeStyle = WARN.caution; g.beginPath(); g.moveTo(X(s.due) + 2.5, y); g.lineTo(X(arr), y); g.stroke(); } g.globalAlpha = 1; }
      g.strokeStyle = '#f4ead6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(s.due), y - rh * 0.38); g.lineTo(X(s.due), y + rh * 0.38); g.stroke();
    });
    if (mode === 'plan') for (const c of R.check.conflicts) { const x = X(c.t), a = y0 + c.a * rh, b = y0 + c.b * rh; g.strokeStyle = g.fillStyle = WARN[c.level]; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); for (const y of [a, b]) { g.beginPath(); g.arc(x, y, 2.8, 0, TAU); g.fill(); } }
    if (now != null) { g.strokeStyle = '#f4ead6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(now, y0 - rh / 2 - 1); g.lineTo(now, foot + 1); g.stroke(); g.fillStyle = '#f4ead6'; g.fillText(t.toFixed(1) + ' s', clamp(now, l.x + 14, l.x + l.w - 14), foot + 8); }
    g.restore();
  }
  function drawCue() {                                       // first round only: a light runs the line to draw
    if (run.round !== 1 || R.drag || R.plans[0].route || mode !== 'plan') return; const way = R.solution[0].route, t = (time * 0.42) % 1.35, d = clamp(t, 0, 1) * way.length, q = routeAt(way, d, {});
    g.save(); g.globalAlpha = t > 1 ? 1 - (t - 1) / 0.35 : 0.9; g.strokeStyle = '#fff0c8'; g.lineCap = 'round'; g.setLineDash([0.01, 6]); g.lineWidth = 1.8; g.beginPath(); for (let s = 0; s <= d; s += 5) { const c = routeAt(way, s, {}); s ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y); } g.stroke(); g.setLineDash([]); g.globalCompositeOperation = 'lighter'; glow(g, q.x, q.y, 14, 0.7, '#ffd58a'); g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(q.x, q.y, 2.8, 0, TAU); g.fill(); g.restore();
  }
  function snow(d) { g.fillStyle = ['rgba(176,194,228,.4)', 'rgba(222,230,246,.6)', 'rgba(244,240,238,.5)'][d]; g.beginPath(); for (const f of flakes) if (f.d === d) { const x = f.x * L.W, y = f.y * L.H; g.moveTo(x + f.s, y); g.arc(x, y, f.s, 0, TAU); } g.fill(); }
  function render() {
    if (!R || !scene) return; const { W, H: Hh, k, ox, oy } = L;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(scene.canvas, 0, 0, W, Hh); if (fading) { g.globalAlpha = 1 - smooth01(fading.t); g.drawImage(fading.canvas, 0, 0, W, Hh); g.globalAlpha = 1; }
    snow(0);
    g.save(); g.translate(ox, oy); g.scale(k, k);
    g.globalCompositeOperation = 'lighter'; scene.stars.forEach((q, i) => glow(g, q[0], q[1], 7, 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * (0.5 + (i % 4) * 0.2) + i * 2.1), 2), '#dfe6ff')); scene.lamps.forEach((l, i) => glow(g, l[0], l[1], l[2] * 0.8, 0.1 + 0.16 * vnoise(time * 3.2, i * 7), '#ffbe74')); g.globalCompositeOperation = 'source-over';
    for (const s of smoke) { const t = s.t / 4.4, sway = Math.sin(s.t * 1.1 + s.s) * 3; glow(g, s.x + s.t * 3.4 + sway * t, s.y - 4 - s.t * 8.5, 4 + s.t * 4.2, 0.22 * Math.min(1, s.t * 2) * (1 - t), '#b9c4de'); }
    const plan = mode === 'plan';
    const drops = () => { for (let i = 0; i < R.sleighs.length; i++) drawDrop(i, plan && i === R.active); };
    if (plan) { for (let i = 0; i < R.plans.length; i++) if (i !== R.active) drawRouteLine(i, false, 1); drawRouteLine(R.active, true, 1); drops(); drawCue(); }
    else if (R.flight) R.plans.forEach((p, i) => { const b = R.flight.bodies[i]; if (!p.route || b.state === 'done' || b.state === 'crashed') return; const n = p.route.pts.length - 1, at = clamp(Math.floor(b.s / p.route.length * n), 0, n - 1); g.save(); g.lineCap = 'round'; g.strokeStyle = R.sleighs[i].mark.color; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.setLineDash([0.01, 6]); trace(p.route.pts, at, n); g.stroke(); g.restore(); });
    if (!plan) drops();
    // Trails behind the teams.
    g.save(); g.lineCap = 'butt'; R.vis.forEach((v, i) => { const t = v.trail, n = t.length / 2; if (n < 4) return; const c = mixc(R.sleighs[i].mark.rgb, [255, 236, 196], 0.45); for (let j = 1; j < n; j++) { const a = j / n; g.strokeStyle = rgba(c, a * a * 0.85 * v.alpha); g.lineWidth = 0.6 + a * 1.5; g.beginPath(); g.moveTo(t[(j - 1) * 2], t[(j - 1) * 2 + 1] + 6); g.lineTo(t[j * 2], t[j * 2 + 1] + 6); g.stroke(); } }); g.restore();
    const show = plan && R.preview;
    R.vis.forEach((v, i) => { if (v.alpha <= 0.01) return; const s = R.sleighs[i], b = R.flight && R.flight.bodies[i];
      if (plan && i === R.active && !show) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, (v.head.x + v.tail.x) / 2, v.head.y, 40, 0.2, s.mark.color); g.restore(); }
      if (R.armed && b && b.state === 'flying') { g.strokeStyle = '#ffe2a0'; g.globalAlpha = 0.8; g.lineWidth = 1; g.beginPath(); g.arc((v.head.x + v.tail.x) / 2, (v.head.y + v.tail.y) / 2, 27 + Math.sin(time * 9) * 2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      drawTeam(g, { type: s.type, mark: s.mark, head: v.head, tail: v.tail, flip: Math.abs(v.flip) < 0.08 ? 0.08 : v.flip, time, seed: v.seed, gait: v.gait, moving: !!(b && b.state === 'flying'), alpha: v.alpha * (show ? 0.22 : 1), tilt: v.tilt });
      if (v.star > 0) { const mx = (v.head.x + v.tail.x) / 2, my = (v.head.y + v.tail.y) / 2; g.save(); g.globalCompositeOperation = 'lighter'; glow(g, mx, my, 44, v.star * 0.45, '#ffd98c'); g.restore(); g.strokeStyle = '#ffe9b4'; g.lineWidth = 1.4; g.globalAlpha = 0.9; g.beginPath(); g.arc(mx, my, 29, -Math.PI / 2, -Math.PI / 2 + TAU * v.star); g.stroke(); g.globalAlpha = 1; }
      if (!v.leave && !show && v.alpha > 0.5 && !(b && b.state === 'crashed')) { const up = v.tail.y - (s.type.id === 'heavy' ? 34 : 27); disc(up < 9 ? v.tail.x - (Math.cos(v.tail.a) < 0 ? -30 : 30) : v.tail.x, up < 9 ? Math.max(10, v.tail.y - 6) : up, 7.2, s.mark, plan && i === R.active); }
    });
    if (show) drawGhosts(); if (plan) drawWarnings();
    if (R.drag && R.drag.blocked > 0) { const p = pushOut(R.town, R.drag.at, 3) || R.drag.at; g.strokeStyle = WARN.danger; g.lineWidth = 1.4; g.globalAlpha = R.drag.blocked; g.beginPath(); g.arc(p.x, p.y, 10, 0, TAU); g.moveTo(p.x - 6.8, p.y + 6.8); g.lineTo(p.x + 6.8, p.y - 6.8); g.stroke(); g.globalAlpha = 1; }
    for (const f of fx) { if (f.k === 'gift') { const t = f.t / 0.34, x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t * t); g.save(); g.translate(x, y); g.scale(1 - t * 0.35, 1 - t * 0.35); present(g, 0, 3, 7, 6.5, '#b9493c', '#f1cf8d', t * 0.6); g.restore(); } else { g.strokeStyle = '#f4ead6'; g.globalAlpha = Math.max(0, 0.7 - f.t * 1.3); g.lineWidth = 1.2; g.beginPath(); g.arc(f.x, f.y, 10 + easeOut(Math.min(1, f.t * 1.4)) * 20, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
    g.save(); for (const s of sparks) { g.fillStyle = rgba(s.rgb, clamp(s.life / s.max, 0, 1)); g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); } g.restore();
    // Where they met stays marked until the round begins again.
    if (mode === 'fail' && R.hit) { const q = R.hit; g.fillStyle = SHADE; g.globalAlpha = 0.8; g.beginPath(); g.arc(q.x, q.y, 9, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = WARN.danger; g.lineCap = 'round'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 2; cross(q.x, q.y, 3.2); }
    for (const f of floats) label(f.s, clamp(f.x, 44, 356), Math.max(14, f.y - easeOut(f.t / 1.5) * 20), 15, f.c, clamp((1.5 - f.t) * 2.5, 0, 1));
    g.restore(); snow(1); if (mode !== 'end') drawTimeline(); snow(2);
  }

  // ---- Go
  const ui = makeUI(ctx, { delay: setDelay, clear: clearRoute, undo, dispatch: () => dispatch(false), arm, preview() { if (mode !== 'plan') return; gesture(); R.preview = R.preview ? null : { t: 0 }; panel(); }, mute() { audio.unlock(); const m = !audio.muted; audio.mute(m); store.set('muted', m); ui.sound(m); }, again() { if (mode !== 'end') return; audio.unlock(); startRun(); } });
  const muted = store.get('muted') === true; audio.mute(muted); ui.sound(muted);
  STUDIO.sprite = ctx.visual.sprite.custom; _glow = {}; layout(); finish(buildSprites()); startRun(); render(); ctx.markVisualReady('first round painted'); ctx.platform.ready();
  sized = [ctx.width, ctx.height].join();
  ctx.onResize(() => {
    const s = [ctx.width, ctx.height].join(); layout(); healing = 10; if (!R) return; const v = viewOf(), same = s === sized && scene && Math.abs(v.y0 - scene.view.y0) < 0.5; sized = s;
    if (!same) { placeHint(); repaint(); } render();
  });
  ctx.listen(window, 'keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !R) return; const k = e.key;
    if (mode === 'plan') { if (k >= '1' && k <= '5' && R.sleighs[k - 1]) select(k - 1); else if (k === '[' || k === '-') setDelay(Math.max(0, R.plans[R.active].delay - 1)); else if (k === ']' || k === '=') setDelay(Math.min(MAX_DELAY, R.plans[R.active].delay + 1)); else if (k === 'z' || k === 'Z') undo(); else if (k === 'Enter' && e.target.tagName !== 'BUTTON') dispatch(false); }
    else if (mode === 'flight') { if (k === 'h' || k === 'H') arm(); else if (k >= '1' && k <= '5') hold(k - 1); }
  });
  ctx.game.loop({ update, render });
  // Text faces arrive when they arrive; the layout does not wait for them.
  for (const [fam, name] of [['STC Label', 'bebas-neue'], ['STC Serif', 'dm-serif-display']]) ctx.loadFont(fam, name, '1.0.0', { weight: '400', style: 'normal' }).catch(e => ctx.platform.error({ stage: 'font', name, message: String(e && e.message || e) }));
  ctx.loadFont('STC Serif', 'dm-serif-display', '1.0.0', { weight: '400', style: 'italic' }).catch(e => ctx.platform.error({ stage: 'font', name: 'dm-serif-display italic', message: String(e && e.message || e) }));
  // The account's accepted best, when there is one, outranks this device's memory of it.
  ctx.memory.record('score').rank({ scope: 'global', period: 'all_time' }).then(r => { const v = r && r.viewerRank && Number(r.viewerRank.value); if (!gone && v > best) { best = v; run.previousBest = Math.max(run.previousBest || 0, v); hud(); } }).catch(() => {});
  if (window.__STC_DEV) window.__stc = { get R() { return R; }, get run() { return run; }, get mode() { return mode; }, get L() { return L; }, jump(n) { run.round = n; next = null; painting = null; openRound(n); }, solve() { R.plans.forEach((p, i) => { p.route = R.solution[i].route; p.delay = R.solution[i].delay; }); recheck(); }, recheck, dispatch, hud, update, render };
}

window.plethoraBit = {
  meta: { title: 'Sleigh Traffic Control', runtime: 'plethora-bit@2', tags: ['strategy', 'puzzle', 'christmas', 'arcade'], permissions: ['haptics', 'audio', 'backgroundMusic', 'storage'] },
  async init(ctx) {
    try { await startGame(ctx); } catch (e) { ctx.platform.error({ stage: 'start', message: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 600) }); throw e; }
  }
};
