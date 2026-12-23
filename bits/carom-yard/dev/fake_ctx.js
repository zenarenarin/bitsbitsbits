// Development stand-in for the parts of ctx (and ctx.room) that this Bit uses. Not shipped.
(() => {
  const q = new URLSearchParams(location.search), host = document.getElementById('bit'), name = q.get('name') || 'You';
  const insets = q.has('notch') ? { top: 62, right: 0, bottom: 108, left: 0 } : { top: 0, right: 0, bottom: 76, left: 0 };
  const calls = window.__calls = { ready: 0, start: 0, complete: [], fail: [], interact: 0, haptic: 0, errors: [] };
  addEventListener('error', e => calls.errors.push(String(e.message))); addEventListener('unhandledrejection', e => calls.errors.push(String(e.reason)));
  const place = (el, o = {}) => { el.style.cssText = `position:absolute;inset:0;width:100%;height:100%;z-index:${{ background: 0, content: 10, overlay: 20 }[o.layer] || 10};pointer-events:${o.input === 'passthrough' ? 'none' : 'auto'};touch-action:${o.touchAction || 'auto'}`; if (o.className) el.className = o.className; host.appendChild(el); return el; };
  const resizers = [];
  const ctx = {
    get width() { return host.clientWidth; }, get height() { return host.clientHeight; }, safeArea: insets, contentSafeArea: insets,
    capabilities: { audio: true, haptics: true, room: q.has('room') },
    createRoot: o => place(document.createElement('div'), o),
    createCanvas2D(o) { const c = place(document.createElement('canvas'), o), size = () => { const d = Math.min(o.maxDpr || 1, devicePixelRatio); c.width = host.clientWidth * d; c.height = host.clientHeight * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); }; size(); resizers.push(size); return c; },
    listen(t, n, f, o) { t.addEventListener(n, f, o); return () => t.removeEventListener(n, f, o); },
    onResize(f, o) { addEventListener('resize', () => { resizers.forEach(r => r()); f({}); }); if (o && o.immediate) f({}); },
    timeout: (f, ms) => { setTimeout(f, ms); }, onDestroy() {}, markVisualReady() {}, loadFont: async () => null,
    platform: { ready: () => calls.ready++, start: () => calls.start++, interact: () => calls.interact++, complete: p => calls.complete.push(p), fail: p => calls.fail.push(p), haptic: () => calls.haptic++, error: e => calls.errors.push(JSON.stringify(e)) },
    game: { loop(o) { let last = performance.now(); const f = t => { const d = t - last; last = t; if (!window.__frozen) o.update(Math.min(80, d)); requestAnimationFrame(f); }; requestAnimationFrame(f); return {}; } }
  };

  if (q.has('room')) {
    const on = {}, fire = (n, v) => (on[n] || []).forEach(f => f(v)), lon = {}; let es = null, myId = null, players = [], state = {}, offset = 0, latest = {}, sentAt = 0, queued = null, burst = [];
    const op = m => fetch('/op?id=' + myId, { method: 'POST', body: JSON.stringify(m) }).then(r => r.json()).catch(() => ({ ok: false, reason: 'not-ready' }));
    const room = ctx.room = {
      status: 'solo', locked: false, seed: '00', ping: 20,
      get me() { const p = players.find(x => x.id === myId); return p ? { ...p, stream } : null; }, get players() { return players.map(p => ({ ...p, isYou: p.id === myId })); },
      now: () => Date.now() + offset, on(n, f) { (on[n] = on[n] || []).push(f); return () => {}; },
      send(type, data) { const t = Date.now(); burst = burst.filter(b => t - b < 1000); if (room.status !== 'live' || burst.length >= 20) return false; burst.push(t); op({ op: 'send', type, data, sent: room.now() }); return true; },
      state: { get: k => state[k], set: (key, value) => op({ op: 'set', key, value: JSON.parse(JSON.stringify(value)) }) },
      lock: () => op({ op: 'lock' }), unlock: () => op({ op: 'unlock' }),
      player: id => ({ stream: { latest() { const f = latest[id]; return f ? { v: f.v, at: f.at, sent: f.sent, age: Math.max(0, room.now() - f.sent) } : null; }, sample: () => (latest[id] ? latest[id].v : null) } }),
      // Written from the documented behaviour: project by age, ease by 1-exp(-rate dt), jump past snap.
      reconcile(p, t, age, dt, o) {
        const n = p.length / 2; if (age > o.stale) return 0; const lead = Math.min(age, o.maxLead) / 1000, k = 1 - Math.exp(-o.rate * Math.min(dt, 0.05)); let r = 1;
        for (let i = 0; i < n; i++) { const want = t[i] + t[i + n] * lead; let d = want - p[i]; if (o.angles.includes(i)) d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > o.snap[i]) { r = 2; p[i] += d; if (o.drawn) o.drawn[i] -= d; } else p[i] += d * k; p[i + n] += (t[i + n] - p[i + n]) * k; }
        return r;
      },
      slide(d, dt, o) { const k = Math.exp(-o.rate * dt); for (let i = 0; i < d.length; i++) d[i] *= k; }
    };
    const stream = { set(v) { if (window.__mute) return; queued = v; const t = Date.now(); if (t - sentAt >= 50) { sentAt = t; op({ op: 'stream', v: queued, sent: room.now() }); } } };
    const setLobby = s => { lobby.state = s; (lon.state || []).forEach(f => f(s)); };
    const setStatus = s => { room.status = s; fire('status', { status: s }); };
    const lobby = room.lobby = {
      state: 'idle', started: false, rooms: [], on(n, f) { (lon[n] = lon[n] || []).push(f); }, kit: () => ({ open: () => { window.__kitOpened = (window.__kitOpened || 0) + 1; return true; }, close() {}, on() {} }),
      start: () => op({ op: 'lock' }), async leave() { await op({ op: 'leave' }); es.close(); players = []; setLobby('idle'); setStatus('solo'); return { ok: true }; },
      join: () => new Promise(ok => {
        setLobby('joining'); es = new EventSource('/join?name=' + encodeURIComponent(name));
        es.onerror = () => { es.close(); if (room.status === 'live') { players = []; setLobby('idle'); setStatus('solo'); } else setLobby('idle'); ok({ ok: false, reason: 'full' }); };
        es.onmessage = e => {
          const m = JSON.parse(e.data);
          if (m.k === 'welcome') { myId = m.id; players = m.players; state = m.state; room.locked = m.locked; setLobby('seated'); setStatus('live'); ok({ ok: true }); }
          if (m.k === 'roster') { const was = room.me && room.me.isHost; players = m.players; if (m.left) fire('leave', { player: m.left, reason: 'left' }); if (!was && room.me && room.me.isHost) fire('host', { id: myId }); }
          if (m.k === 'stream') latest[m.from] = m;
          if (m.k === 'event') fire('event', { from: m.from, type: m.type, data: m.data, sent: m.sent, age: room.now() - m.sent });
          if (m.k === 'state') { state[m.key] = m.value; fire('state', m); }
          if (m.k === 'lock') { room.locked = m.locked; fire('lock', { locked: m.locked }); }
        };
      })
    };
  }
  window.__ctx = ctx;
  window.plethoraBit.init(ctx).catch(e => calls.errors.push(String(e && e.stack || e)));
})();
