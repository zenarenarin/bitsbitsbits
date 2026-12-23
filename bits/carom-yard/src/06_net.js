// The only file that touches ctx.room. Plethora owns seating, chat, invites and reconnects.
//   r/now    host-only  { n, seed, t0, seats:[id,id], wins:[a,b], end:null | { at, out:[seat], win:seat|-1, why } }
//   v/<id>   owner      round number this player agrees to follow with a rematch
//   stream   { n, p:[x, y, a, vx, vy, w], k }   own tank; k keeps a parked tank's frames flowing
//   events   fire { n, i, l:[x,y,dx,dy], t }     fix { n, i, t }     no { n, i }
function makeNet(ctx) {
  const room = ctx.room || null;
  const live = () => !!room && room.status === 'live';
  const guard = async fn => { try { return await fn(); } catch (e) { return { ok: false, reason: 'error' }; } };
  return {
    room, live,
    locked: () => live() && !!room.locked,
    get me() { return live() && room.me ? room.me.id : null; },
    get host() { return live() && !!room.me && room.me.isHost; },
    get players() { return live() ? room.players : []; },
    now: () => (live() ? room.now() : performance.now()),
    round: () => (live() ? room.state.get('r/now') || null : null),
    putRound: value => guard(() => room.state.set('r/now', value)),
    vote: n => guard(() => room.state.set('v/' + room.me.id, n)),
    voted: id => (live() ? room.state.get('v/' + id) || 0 : 0),
    unlock: () => guard(() => room.unlock()),
    leave: () => guard(() => room.lobby ? room.lobby.leave() : { ok: false }),
    send: (type, data) => live() && room.send(type, data),
    on: (name, fn) => { if (room && typeof room.on === 'function') room.on(name, fn); },
    stream(n, t) {
      if (!live() || !room.me) return;
      const q = v => Math.round(v * 1000) / 1000;
      room.me.stream.set({ n, p: [q(t.x), q(t.y), q(t.a), q(t.vx), q(t.vy), q(t.w)], k: Math.floor(room.now() / 1000) % 1000 });
    },
    // How long since that player's phone was last heard from, in ms. Infinity before the first frame.
    silence(id) {
      const s = live() && room.player(id) && room.player(id).stream, f = s && s.latest ? s.latest() : null;
      return f ? f.age : Infinity;
    },
    // Predict the other tank with its last known rates, then ease it to the frames its owner sends.
    follow(id, n, t, boxes, dt) {
      const P = t.pose || (t.pose = [t.x, t.y, t.a, 0, 0, 0]), drawn = t.drawn || (t.drawn = [0, 0, 0]);
      const s = live() && room.player(id) && room.player(id).stream;
      const f = s ? (s.latest ? s.latest() : null) : null, v = f ? f.v : s ? s.sample() : null;
      const good = v && v.n === n && Array.isArray(v.p) && v.p.length === 6 && v.p.every(Number.isFinite);
      if (!good || (f && f.age > 600)) { P[3] = P[4] = P[5] = 0; }
      P[0] += P[3] * dt; P[1] += P[4] * dt; P[2] = wrapAngle(P[2] + P[5] * dt);
      if (good) {
        if (f && typeof room.reconcile === 'function') {
          const age = Math.max(0, Math.min(f.age, 1e6));
          const did = room.reconcile(P, v.p, age, dt, { rate: 14, maxLead: 220, stale: 600, angles: [2], snap: [1.2, 1.2, 2.5], drawn });
          if (!did) { const k = 1 - Math.exp(-10 * dt); P[0] += (v.p[0] - P[0]) * k; P[1] += (v.p[1] - P[1]) * k; P[2] = wrapAngle(P[2] + wrapAngle(v.p[2] - P[2]) * k); }
        } else { const k = 1 - Math.exp(-12 * dt); P[0] += (v.p[0] - P[0]) * k; P[1] += (v.p[1] - P[1]) * k; P[2] = wrapAngle(P[2] + wrapAngle(v.p[2] - P[2]) * k); }
      }
      if (typeof (room && room.slide) === 'function') room.slide(drawn, dt, { rate: 10 }); else drawn.fill(0);
      t.x = P[0]; t.y = P[1]; t.a = P[2];
      pushOutOfWalls(t, boxes);
      P[0] = t.x; P[1] = t.y;
    }
  };
}
