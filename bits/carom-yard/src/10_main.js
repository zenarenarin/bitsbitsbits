// Lifecycle: a solo range that plays at once, and a two-player match run by the room's host.
// The host alone judges hits, ends rounds and starts them; everyone reads the result from r/now.
const CSS = `
.cy{font-family:'Nunito Sans',system-ui,sans-serif;color:${INK.cream};-webkit-user-select:none;user-select:none}
.cy .bar{position:absolute;display:flex;justify-content:space-between;align-items:center;height:44px;gap:12px}
.cy .who{display:flex;align-items:center;gap:8px;min-width:0;font-size:15px;font-weight:700}
.cy .who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cy .who i{flex:none;width:12px;height:12px;border-radius:50%}
.cy .who b{font:400 26px/1 'DM Serif Display',Georgia,serif;font-variant-numeric:tabular-nums}
.cy button{pointer-events:auto;min-height:44px;padding:0 18px;border:0;border-radius:8px;font:700 15px/1 'Nunito Sans',system-ui,sans-serif;background:${INK.cream};color:${INK.room};touch-action:manipulation}
.cy button.quiet{background:transparent;color:${INK.cream};box-shadow:inset 0 0 0 1.5px rgba(243,231,207,.45)}
.cy button:active{transform:translateY(1px)} .cy button:disabled{opacity:.55} .cy button:focus-visible{outline:3px solid #e8b45a;outline-offset:2px}
.cy .panel{position:absolute;transform:translate(-50%,-50%);width:min(290px,80%);box-sizing:border-box;padding:22px 20px 20px;border-radius:12px;background:${INK.room};box-shadow:0 0 0 2px ${INK.railTop},0 10px 30px rgba(0,0,0,.45);text-align:center;pointer-events:auto}
.cy .panel h2{margin:0;font:400 32px/1.1 'DM Serif Display',Georgia,serif;overflow-wrap:anywhere} .cy .panel p{margin:8px 0 18px;font-size:15px;line-height:1.4;color:${INK.muted}}
.cy .panel div{display:flex;gap:10px} .cy .panel button{flex:1;padding:0 8px}
.cy .toast{position:absolute;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:8px;background:${INK.room};font-size:15px;font-weight:700;white-space:nowrap}
.cy [hidden]{display:none!important}`;

window.plethoraBit = {
  meta: { title: 'Carom Yard', runtime: 'plethora-bit@2' },
  async init(ctx) {
    const net = makeNet(ctx), audio = makeAudio(ctx), R = makeRenderer(ctx);
    const caps = ctx.capabilities || {}, haptic = k => { if (caps.haptics) ctx.platform.haptic(k); };
    for (const f of [['DM Serif Display', 'dm-serif-display', '400'], ['Nunito Sans', 'nunito-sans', '700']]) Promise.resolve(ctx.loadFont(f[0], f[1], '1.0.0', { weight: f[2] })).catch(() => {});

    const ui = ctx.createRoot({ className: 'cy', layer: 'overlay', input: 'passthrough' });
    ui.innerHTML = `<style>${CSS}</style><div class="bar"><div class="who" data-l><i></i><b></b><span></span></div><button data-play hidden>Play together</button><div class="who" data-r><span></span><b></b><i></i></div></div>
      <div class="panel" role="dialog" hidden><h2></h2><p></p><div><button data-quit class="quiet">Leave</button><button data-go></button></div></div><div class="toast" role="status" hidden></div>`;
    const $ = q => ui.querySelector(q);
    const el = { bar: $('.bar'), left: $('[data-l]'), right: $('[data-r]'), play: $('[data-play]'), panel: $('.panel'), title: $('h2'), sub: $('p'), quit: $('[data-quit]'), go: $('[data-go]'), toast: $('.toast') };

    let mode = 'solo', world = null, solo = null, round = null, now = 0;
    let shots = 0, lastCount = '', toastUntil = 0, stickyToast = '';
    let pending = null, writing = false, retryAt = 0, dutyAt = 0, goneSince = 0, aloneSince = 0;

    const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    const toast = (text, ms = 3500) => { setText(el.toast, text); toastUntil = performance.now() + ms; };
    const nameOf = id => { const p = net.players.find(q => q.id === id); return (p && p.name) || 'Opponent'; };
    const controls = makeControls(ctx, R.canvas, () => {
      audio.unlock();
      if (mode === 'solo' && solo.state === 'ready') { solo.state = 'play'; ctx.platform.start({ mode: 'solo' }); }
      ctx.platform.interact({ type: 'touch' });
    });

    // ---- layout ----
    const layout = () => {
      const edge = R.layout(controls), v = R.view;
      Object.assign(el.bar.style, { left: edge.left + 'px', right: edge.right + 'px', top: edge.top + 6 + 'px' });
      Object.assign(el.panel.style, { left: v.x + v.s * CFG.cols / 2 + 'px', top: v.y + v.s * CFG.rows / 2 + 'px' });
      el.toast.style.top = v.y + 14 + 'px';
      if (world) R.table(world.maze);
    };
    const show = w => { world = w; R.puffs = []; controls.reset(); layout(); };

    const panel = (title, sub, go, quit) => { setText(el.title, title); setText(el.sub, sub); setText(el.go, go || ''); el.go.hidden = !go; el.go.disabled = false; el.quit.hidden = !quit; el.panel.hidden = false; };

    // ---- solo range ----
    const toSolo = () => {
      mode = 'solo'; round = null; pending = null; stickyToast = ''; el.panel.hidden = true;
      solo = { state: 'ready', ms: 0 };
      show(makeWorld({ seed: Math.floor(Math.random() * 4294967296), seats: ['solo'], me: 0, pins: true }));
    };
    const endSolo = won => {
      solo.state = 'over';
      const t = (solo.ms / 1000).toFixed(1) + ' s', down = world.pins.filter(p => !p.up).length;
      if (won) { panel('Cleared', `All ${CFG.pins} pins in ${t}.`, 'New maze'); haptic('success'); ctx.platform.complete({ timeMs: Math.round(solo.ms) }); }
      else { panel('Own goal', `Your shell came back. ${down} of ${CFG.pins} pins down.`, 'New maze'); ctx.platform.fail({ pins: down }); }
    };

    const knockOut = seat => {
      const t = world.tanks[seat]; if (!t.alive) return;
      t.alive = false; t.speed = t.spin = 0; R.burst(t.x, t.y, seat, now); audio.boom(); haptic(seat === world.me ? 'heavy' : 'medium');
    };

    // ---- match, every phone ----
    const showResult = () => {
      const e = round.end, mine = world.me, other = nameOf(round.seats[1 - mine]);
      const title = e.win < 0 ? 'Draw' : e.win === mine ? 'You win' : `${other} wins`;
      const sub = e.why === 'left' ? `${other} left the table.` : e.win < 0 ? 'Both tanks went down together.' : e.win === mine ? `${other} is out.` : e.by === mine ? 'Your own shell came back.' : 'You were hit.';
      panel(title, sub, e.why === 'left' ? '' : 'Rematch', true);
    };
    // Apply the round everyone shares. Safe to call twice with the same value.
    const applyRound = v => {
      if (!v || !Array.isArray(v.seats) || !v.seats.includes(net.me)) return;
      if (round && v.n < round.n) return;
      const before = round && v.n === round.n ? round.end : null;
      if (!round || v.n > round.n) {
        mode = 'match'; round = v; goneSince = 0; lastCount = ''; stickyToast = ''; el.panel.hidden = true;
        show(makeWorld({ seed: v.seed, seats: v.seats, me: v.seats.indexOf(net.me), pins: false }));
        ctx.platform.start({ mode: 'match', round: v.n });
      }
      round = v;
      if (!v.end || JSON.stringify(v.end) === JSON.stringify(before)) return;
      v.end.out.forEach(knockOut); controls.reset();
      if (!before) ctx.platform.complete({ result: v.end.win < 0 ? 'draw' : v.end.win === world.me ? 'win' : 'loss' });
      ctx.timeout(() => { if (mode === 'match' && round && round.n === v.n && round.end) showResult(); }, 700);
    };

    // ---- match, host only ----
    const publish = v => { pending = v; retryAt = 0; flush(); };
    const flush = async () => {
      if (!pending || writing || performance.now() < retryAt) return;
      const v = pending; writing = true;
      const res = await net.putRound(v); writing = false;
      if (res && res.ok) { if (pending === v) pending = null; return; }
      if (res && res.reason === 'host-only') { pending = null; applyRound(net.round()); return; }
      retryAt = performance.now() + 400;
    };
    const startRound = keepWins => {
      const last = net.round(), n = Math.max(last ? last.n : 0, round ? round.n : 0) + 1;
      const ids = net.players.slice(0, 2).map(p => p.id), seats = keepWins ? round.seats : ids;
      const v = { n, seed: Math.floor(Math.random() * 4294967296), t0: Math.round(net.now()) + CFG.countdownMs + 400, seats, wins: keepWins ? round.wins : [0, 0], end: null };
      applyRound(v); publish(v);
    };
    const endRound = (out, win, why, by = -1) => {
      const wins = round.wins.slice(); if (win >= 0) wins[win]++;
      const v = { ...round, wins, end: { at: Math.round(now), out, win, why, by } };
      applyRound(v); publish(v);
    };
    let unlocking = false;
    const unlock = () => { unlocking = true; net.unlock().then(() => ctx.timeout(() => { unlocking = false; }, 1000)); };
    const hostDuties = () => {
      if (!net.host || !net.locked() || pending || writing || unlocking) return;
      const here = net.players, t = net.now();
      if (!round) {
        if (here.length >= 2) { aloneSince = 0; startRound(false); return; }
        aloneSince = aloneSince || t;
        if (t - aloneSince > 1500) { aloneSince = 0; toast('A match needs two players'); unlock(); }
        return;
      }
      const missing = round.seats.findIndex(id => !here.some(p => p.id === id));
      if (!round.end) {
        goneSince = missing >= 0 ? goneSince || t : 0;
        const other = 1 - world.me, asleep = missing < 0 && t > round.t0 + CFG.net.awayMs && net.silence(round.seats[other]) > CFG.net.awayMs;
        if ((goneSince && t - goneSince > CFG.net.goneMs) || asleep) { goneSince = 0; endRound([], world.me, 'left'); }
        return;
      }
      const since = t - round.end.at;
      if (missing >= 0 || round.end.why === 'left') { if (since > CFG.net.leftResultMs) unlock(); }
      else if (round.seats.every(id => net.voted(id) === round.n)) startRound(true);
      else if (since > CFG.net.resultMs) unlock();
    };
    // A shot from the other phone: the host checks it against the rules, then every phone flies it.
    const onFire = (from, d) => {
      if (mode !== 'match' || !round || round.end || !d || d.n !== round.n) return;
      const seat = round.seats.indexOf(from), l = d.l;
      if (seat < 0 || seat === world.me || !Array.isArray(l) || l.length !== 4 || !l.every(Number.isFinite) || !Number.isFinite(d.t)) return;
      const launch = { x: quant(l[0]), y: quant(l[1]), dx: quant(l[2]), dy: quant(l[3]) }, t = world.tanks[seat], clock = net.now();
      let at = d.t;
      if (net.host) {
        at = Math.max(clock - CFG.net.maxLateMs, Math.min(at, clock));
        const probe = { x: launch.x, y: launch.y, a: 0, hl: 0.1, hw: 0.1 };
        const fair = t.alive && at >= round.t0 - 50 && at - world.lastShot[seat] >= CFG.shell.cooldownMs - 60
          && Math.hypot(launch.x - t.x, launch.y - t.y) < 0.9 && Math.abs(Math.hypot(launch.dx, launch.dy) - 1) < 0.01 && !world.boxes.some(b => boxPush(probe, b));
        if (!fair) { net.send('no', { n: round.n, i: d.i }); return; }
        if (Math.abs(at - d.t) > 1) net.send('fix', { n: round.n, i: d.i, t: at }); else at = d.t;
      }
      addShell(world, d.i, seat, launch, at); audio.fire(seat);
    };
    const onRuling = (type, from, d) => {
      const host = net.players.find(p => p.isHost);
      if (mode !== 'match' || !round || !d || d.n !== round.n || !host || host.id !== from) return;
      const k = world.shells.findIndex(s => s.id === d.i && s.owner === world.me); if (k < 0) return;
      if (type === 'no') world.shells.splice(k, 1);
      else if (Number.isFinite(d.t)) world.shells[k] = Object.assign(makeShell(d.i, world.me, world.shells[k].launch, d.t, world.maze.rects), { launch: world.shells[k].launch });
    };

    // ---- room wiring ----
    net.on('state', ({ key, value }) => { if (key === 'r/now' && value && net.locked()) applyRound(value); });
    net.on('event', ({ from, type, data }) => { if (type === 'fire') onFire(from, data); else if (type === 'fix' || type === 'no') onRuling(type, from, data); });
    net.on('lock', ({ locked }) => {
      if (locked) { const v = net.round(); if (v && !v.end) applyRound(v); return; }
      if (mode === 'match') { const left = round.end && round.end.why === 'left'; toSolo(); if (left) toast('Your opponent left'); }
    });
    net.on('status', ({ status }) => {
      if (status === 'live') { stickyToast = ''; if (net.locked()) applyRound(net.round()); else if (mode === 'match') toSolo(); return; }
      if (mode !== 'match') return;
      if (status === 'reconnecting') { stickyToast = 'Reconnecting…'; controls.reset(); }
      else { toSolo(); toast('Connection lost'); }
    });

    const lobby = net.room && net.room.lobby;
    let kit = null;
    if (lobby) {
      kit = lobby.kit({ accent: '#c8452f', onAccent: '#ffffff', surface: '#f3e7cf', onSurface: INK.room, muted: '#6d5842', font: "'Nunito Sans', system-ui", radius: 10, edge: 'hard', backdrop: 'dim' });
      ctx.listen(el.play, 'click', () => { audio.unlock(); if (kit) kit.open(); });
    }

    ctx.listen(el.go, 'click', () => {
      audio.unlock();
      if (mode === 'solo') { toSolo(); return; }
      if (!round || !round.end || el.go.disabled) return;
      el.go.disabled = true; const n = round.n;
      net.vote(n).then(res => {
        if (mode !== 'match' || round.n !== n) return;
        if (res && res.ok) setText(el.sub, `Waiting for ${nameOf(round.seats[1 - world.me])}…`); else el.go.disabled = false;
      });
    });
    ctx.listen(el.quit, 'click', async () => { await net.leave(); if (mode === 'match') toSolo(); });

    // ---- frame ----
    const steer = (t, input, dt, other) => { const n = Math.max(1, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) stepTank(t, input, dt / n, world.boxes, other); };
    const bounce = s => audio.bounce(s.owner);

    const updateSolo = (dt, input) => {
      const playing = solo.state === 'play', t = world.tanks[0];
      now += dt * 1000;
      if (playing) {
        solo.ms += dt * 1000; steer(t, input, dt, null);
        if (input.fire && canShoot(world, 0, now)) { addShell(world, 's' + ++shots, 0, launchFrom(t), now); audio.fire(0); haptic('light'); }
      }
      let hit = false;
      for (const h of stepShells(world, now, playing, bounce)) { if (h.pin) { R.burst(h.pin.x, h.pin.y, -1, now); audio.pin(); haptic('light'); } else { knockOut(h.seat); hit = true; } }
      if (playing) { if (hit) endSolo(false); else if (world.pins.every(p => !p.up)) endSolo(true); }
    };

    const updateMatch = (dt, input) => {
      if (!net.live()) return;               // reconnecting: hold the picture, the clock is the room's
      now = net.now();
      const me = world.me, mine = world.tanks[me], theirs = world.tanks[1 - me], open = now >= round.t0 && !round.end;
      net.follow(round.seats[1 - me], round.n, theirs, world.boxes, dt);
      if (open && mine.alive) {
        steer(mine, input, dt, theirs);
        if (input.fire && canShoot(world, me, now)) {
          const l = launchFrom(mine), id = `${me}.${++shots}`, t = Math.round(now);
          if (net.send('fire', { n: round.n, i: id, l: [l.x, l.y, l.dx, l.dy], t })) { addShell(world, id, me, l, t).launch = l; audio.fire(me); haptic('light'); }
        }
      } else mine.vx = mine.vy = mine.w = 0;
      net.stream(round.n, mine);

      const hits = stepShells(world, now, net.host && open, bounce).filter(h => h.seat !== undefined);
      if (hits.length) {
        const out = [...new Set(hits.map(h => h.seat))].sort();
        endRound(out, out.length > 1 ? -1 : 1 - out[0], 'hit', out.length > 1 ? -1 : hits[0].shell.owner);
      }
      if (open && !net.host && now > round.t0 + 4000) stickyToast = net.silence(round.seats[1 - me]) > 4000 ? 'Waiting for your opponent…' : '';
    };

    const hud = () => {
      const match = mode === 'match', seat = match ? world.me : 0;
      const [li, lb, ls] = [el.left.children[0], el.left.children[1], el.left.children[2]], [rs, rb, ri] = el.right.children;
      li.style.background = INK.side[seat].body;
      setText(lb, match ? String(round.wins[seat]) : String(world.pins.filter(p => p.up).length));
      setText(ls, match ? 'You' : 'pins left');
      el.right.hidden = !match;
      if (match) { ri.style.background = INK.side[1 - seat].body; setText(rb, String(round.wins[1 - seat])); setText(rs, nameOf(round.seats[1 - seat])); }
      el.play.hidden = match || !kit || lobby.state !== 'idle';
      const temp = performance.now() < toastUntil; if (!temp && stickyToast) setText(el.toast, stickyToast);
      el.toast.hidden = !temp && !stickyToast;
    };

    const tick = dtMs => {
      const dt = Math.min(0.08, Math.max(0.001, dtMs / 1000)), input = controls.read();
      if (performance.now() >= dutyAt) { dutyAt = performance.now() + 200; hostDuties(); flush(); }
      if (mode === 'match') updateMatch(dt, input); else updateSolo(dt, input);
      const wait = mode === 'match' ? round.t0 - now : 0;
      const count = wait > 0 ? String(Math.min(3, Math.ceil(wait / 1000))) : '';
      if (count !== lastCount) { if (mode === 'match' && !round.end) audio.count(count === ''); lastCount = count; }
      const pulse = mode === 'match' ? (wait > 0 ? 0.55 + 0.45 * Math.sin(now / 160) : Math.max(0, 1 + wait / 900)) : 0;
      R.frame(world, now, controls, { count, pulse, active: mode === 'solo' ? solo.state !== 'over' : wait <= 0 && !round.end });
      hud();
    };

    toSolo();
    ctx.onResize(layout, { immediate: true });
    tick(16);
    ctx.markVisualReady('table'); ctx.platform.ready();
    ctx.game.loop({ update: tick });
    if (net.locked()) applyRound(net.round());
    if (window.__caromDev) window.__carom = { net, controls, applyRound, get world() { return world; }, get round() { return round; }, get mode() { return mode; }, get solo() { return solo; }, get now() { return now; } };
  }
};
