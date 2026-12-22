// The moving world. Matter.js finds every collision and flies everything that has come loose.
// While on its hook an ornament is a damped pendulum driven by its branch (a Matter constraint gains energy here).
// Branch droop and trunk lean are damped springs that chase the values Structure computes.
// Nothing here decides stress or balance: it reports impacts, and the game feeds those back into Structure.
const G = 1200; // units / s^2
const CAT = { hung: 2, falling: 4, floor: 8, limb: 16 };

class Bodies {
  constructor(cfg, structure, on) {
    const M = Matter;
    this.cfg = cfg; this.s = structure; this.on = on;
    this.engine = M.Engine.create({ positionIterations: 8, velocityIterations: 8, constraintIterations: 4 });
    this.engine.gravity.y = 1; this.engine.gravity.scale = G / 1e6;
    const wall = (x, y, w, h) => M.Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.7, restitution: 0.1, collisionFilter: { category: CAT.floor } });
    M.Composite.add(this.engine.world, [wall(0, 60, 3000, 120), wall(-1100, -500, 60, 1400), wall(1100, -500, 60, 1400)]);
    this.items = []; this.limbs = []; this.shards = [];
    this.lean = 0; this.leanV = 0; this.falling = false; this.down = false; this.t = 0;
    this.sway = structure.branches.map(() => ({ sag: 0, v: 0, kick: 0 }));
    M.Events.on(this.engine, 'collisionStart', e => { for (const p of e.pairs) this.collide(p); });
    M.Events.on(this.engine, 'collisionActive', e => { for (const p of e.pairs) this.nudge(p); });
  }
  destroy() { Matter.Events.off(this.engine); Matter.Composite.clear(this.engine.world, false); Matter.Engine.clear(this.engine); }

  // ---- pose: tree space -> world. The trunk flexes a little: the top leans more than the foot, until it goes over.
  pose(x, y) {
    const h = clamp(-y / this.cfg.topperHeight, 0, 1), a = this.lean * (this.falling ? 1 : 0.7 + 0.45 * h);
    const c = Math.cos(a), s = Math.sin(a);
    const out = { x: x * c - y * s, y: x * s + y * c };
    if (this.falling && out.y > -1) out.y = -1 - Math.min(4, (out.y + 1) * 0.03); // limbs fold flat against the floor
    return out;
  }
  branchPoint(i, reach) { const p = this.s.point(this.s.branches[i], reach, this.sway[i].sag); return this.pose(p.x, p.y); }

  add(type, b, slot, at, vx, vy) {
    const o = this.cfg.ornaments[type], M = Matter, opts = {
      mass: o.weight, isSensor: true, frictionAir: 0, friction: 0.5, restitution: o.bounce, collisionFilter: { category: CAT.hung, mask: CAT.hung | CAT.falling }
    };
    const cx = at.x, cy = at.y + o.height / 2;
    let body;
    if (type === 'heavy' || type === 'glass') body = M.Bodies.circle(cx, cy, o.halfW * 0.96, opts);
    else body = M.Bodies.rectangle(cx, cy, o.halfW * 1.7, o.height * 0.96, { ...opts, chamfer: { radius: o.halfW * 0.8 } });
    M.Body.setMass(body, o.weight);
    const item = { type, weight: o.weight, body, branch: null, slot, state: 'hung', age: 0, crossed: {}, seed: (this.items.length * 0.618) % 1 };
    body.item = item;
    M.Composite.add(this.engine.world, body);
    this.s.hang(b, slot, item);
    // x, y: hook. a, w: swing angle and speed. The centre hangs at hook + arm * (-sin a, cos a).
    item.hook = { x: at.x, y: at.y, vx: 0, vy: 0, a: 0, w: clamp(-vx * 1.6, -5, 5), arm: o.height / 2 + 3, drag: type === 'feather' ? 4 : 1.5 };
    this.hold(item);
    this.items.push(item);
    return item;
  }

  drop(item, vx, vy) { // off its hook: now it is a falling body
    if (item.state !== 'hung') return;
    this.s.unhang(item); this.on.loose(item);
    const h = item.hook; item.hook = null; item.body.isSensor = false;
    Matter.Body.setVelocity(item.body, { x: (h.vx - h.w * h.arm * Math.cos(h.a)) / 60, y: (h.vy - h.w * h.arm * Math.sin(h.a)) / 60 }); Matter.Body.setAngularVelocity(item.body, h.w / 60);
    item.state = 'falling'; item.body.frictionAir = this.cfg.ornaments[item.type].air;
    item.body.collisionFilter.category = CAT.falling; item.body.collisionFilter.mask = CAT.hung | CAT.falling | CAT.floor;
    if (vx || vy) Matter.Body.setVelocity(item.body, { x: item.body.velocity.x + vx, y: item.body.velocity.y + vy });
    this.markAbove(item);
  }
  markAbove(f) { this.s.branches.forEach((b, i) => { f.crossed[i] = b.broken || f.body.position.y > this.surface(i, f.body.position.x) - 6; }); }
  shatter(item) {
    if (item.state === 'gone') return;
    if (item.state === 'hung') { this.s.unhang(item); item.hook = null; this.on.loose(item); }
    item.state = 'gone';
    const p = item.body.position, v = item.body.velocity;
    Matter.Composite.remove(this.engine.world, item.body);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + item.seed; this.shards.push({ x: p.x, y: p.y, vx: v.x * 0.4 + Math.cos(a) * (1.2 + (i % 3)), vy: v.y * 0.3 + Math.sin(a) * 1.8 - 1, a, w: (i % 5 - 2) * 0.12, r: 3 + (i * 7 % 5), life: 1 }); }
    this.on.shatter(item, p);
  }

  hold(it) { // put the Matter body exactly where the pendulum is
    const h = it.hook, B = Matter.Body, c = Math.cos(h.a), n = Math.sin(h.a);
    B.setPosition(it.body, { x: h.x - n * h.arm, y: h.y + c * h.arm }); B.setAngle(it.body, h.a);
    B.setVelocity(it.body, { x: (h.vx - h.w * h.arm * c) / 60, y: (h.vy - h.w * h.arm * n) / 60 }); B.setAngularVelocity(it.body, h.w / 60);
  }
  swing(it, dt) {
    const h = it.hook, p = this.branchPoint(this.s.branches.indexOf(it.branch), it.branch.reach[it.slot]);
    const vx = (p.x - h.x) / dt, vy = (p.y - h.y) / dt, ax = clamp((vx - h.vx) / dt, -2500, 2500), ay = clamp((vy - h.vy) / dt, -900, 900);
    h.x = p.x; h.y = p.y; h.vx = vx; h.vy = vy;
    h.w += (ax * Math.cos(h.a) - (G - ay) * Math.sin(h.a)) / h.arm * dt - h.w * h.drag * dt; h.w = clamp(h.w, -14, 14); h.a += h.w * dt;
    if (Math.abs(h.a) > 1.3) { h.a = Math.sign(h.a) * 1.3; h.w *= -0.3; }
    this.hold(it);
  }
  nudge(pair) { // neighbours touching on their hooks push each other apart
    const A = pair.bodyA.item, B = pair.bodyB.item; if (!A || !B || !A.hook || !B.hook) return;
    const dir = Math.sign(pair.bodyA.position.x - pair.bodyB.position.x) || 1, push = Math.min(pair.collision.depth, 6) * 0.10, m = A.weight + B.weight;
    A.hook.w -= dir * push * B.weight / m * 2; B.hook.w += dir * push * A.weight / m * 2;
  }

  snap(i) { // the limb parts near the trunk; everything on it comes down
    const b = this.s.branches[i], stub = 0.16 * b.length;
    const a = this.branchPoint(i, stub), z = this.branchPoint(i, b.length), len = Math.hypot(z.x - a.x, z.y - a.y);
    const lost = b.hung.filter(Boolean);
    b.broken = true;
    for (const it of lost) this.drop(it, b.side * 0.6, 0.6);
    const body = Matter.Bodies.rectangle((a.x + z.x) / 2, (a.y + z.y) / 2, len, 9, { frictionAir: 0.022, friction: 0.8, restitution: 0.05, angle: Math.atan2(z.y - a.y, z.x - a.x), collisionFilter: { category: CAT.limb, mask: CAT.floor } });
    Matter.Body.setMass(body, 2.5); Matter.Body.setAngularVelocity(body, b.side * 0.035);
    Matter.Composite.add(this.engine.world, body);
    const limb = { index: i, body, weight: 2.5, crossed: {}, len }; this.limbs.push(limb); this.markAbove(limb); limb.crossed[i] = true;
    return lost;
  }

  surface(i, x) { // height of branch i under world x, or Infinity
    const b = this.s.branches[i], reach = x * b.side;
    if (reach < 8 || reach > b.length) return Infinity;
    return this.branchPoint(i, reach).y;
  }
  crossings(f) { // a falling thing brushing through a branch loads it and is slowed by it
    const p = f.body.position, v = f.body.velocity;
    this.s.branches.forEach((b, i) => {
      if (b.broken || f.crossed[i]) return;
      const y = this.surface(i, p.x);
      if (y === Infinity || p.y < y) return;
      f.crossed[i] = true;
      if (v.y < 0.6) return;
      const add = this.cfg.shake.hit * f.weight * v.y * Math.abs(p.x) / 10 / b.capacity;
      b.shake += add; this.sway[i].v += clamp(add, 0, 1.2) * 5;
      Matter.Body.setVelocity(f.body, { x: v.x + b.side * 0.35, y: v.y * 0.62 });
      this.on.brush(i, add);
    });
  }

  collide(pair) {
    const A = pair.bodyA.item, B = pair.bodyB.item;
    const rel = Math.hypot(pair.bodyA.velocity.x - pair.bodyB.velocity.x, pair.bodyA.velocity.y - pair.bodyB.velocity.y);
    if (!A && !B) { if (rel > 2) this.on.thud(rel); return; }
    if (!A || !B) { // floor
      const it = A || B, o = this.cfg.ornaments[it.type];
      if (it.state === 'falling' && o.fragile && rel > 5) this.breakSoon(it); else if (rel > 1.5) this.on.land(it, rel);
      return;
    }
    this.on.clink(A, B, rel);
    if (A.hook && B.hook) { const w = A.hook.w; A.hook.w = lerp(w, B.hook.w, 0.6 * B.weight / (A.weight + B.weight)); B.hook.w = lerp(B.hook.w, w, 0.6 * A.weight / (A.weight + B.weight)); return; }
    for (const [hit, by] of [[A, B], [B, A]]) {
      if (by.state !== 'falling' || rel < 1.5) continue;
      const o = this.cfg.ornaments[hit.type], momentum = by.weight * rel;
      if (hit.hook) { // hooked ornaments are sensors, so the bounce is ours: share momentum, glance off sideways
        const v = by.body.velocity, side = Math.sign(by.body.position.x - hit.body.position.x) || 1, keep = 1 - 0.55 * hit.weight / (hit.weight + by.weight);
        Matter.Body.setVelocity(by.body, { x: v.x * keep + side * 0.7, y: v.y * keep }); hit.hook.w += side * clamp(momentum / hit.weight, 0, 9) * 0.8;
      }
      if (o.fragile && momentum > o.fragile) this.breakSoon(hit);
      else if (hit.state === 'hung' && momentum > o.hold) hit.knock = { x: by.body.velocity.x * 0.3, y: 0.5 };
      else if (hit.state === 'hung') { const b = hit.branch; b.shake += this.cfg.shake.hit * 0.5 * momentum * b.reach[hit.slot] / 10 / b.capacity; }
    }
  }
  breakSoon(it) { it.doomed = true; } // bodies are only removed between physics steps

  step(ms) {
    const dt = ms / 1000, cfg = this.cfg; this.t += dt;
    // branches
    this.s.branches.forEach((b, i) => {
      const w = this.sway[i], live = this.s.stress(b), k = 90 + b.capacity * 0.9;
      const over = clamp((live - cfg.bands.significant) / 0.25, 0, 1.4);
      const tremble = over * over * 0.028 * Math.sin(this.t * (24 + i));
      w.v += (k * (live + b.shake * 0.5 + (b.cracking ? 0.28 * b.cracking.t / b.cracking.of : 0) + tremble - w.sag) - 5.2 * w.v) * dt;
      w.sag += w.v * dt;
    });
    // trunk
    const bal = this.s.balance();
    if (!this.falling) {
      const near = clamp((bal.ratio - 0.6) / 0.4, 0, 1), idle = Math.sin(this.t * 1.1) * 0.0016 + Math.sin(this.t * (5 + 4 * near)) * 0.006 * near * near;
      this.leanV += (42 * (bal.lean * 1.3 + idle - this.lean) - 3.6 * this.leanV) * dt;
      this.lean += this.leanV * dt;
    } else if (!this.down) {
      const dir = this.fallSide;
      this.leanV += (dir * 0.25 + 4.6 * Math.sin(this.lean)) * dt;   // an inverted pendulum with nothing left to hold it
      this.lean += this.leanV * dt;
      for (const it of this.items) if (it.state === 'hung' && Math.abs(this.lean) > 0.35 + it.seed * 0.7) this.drop(it, 0, 0);
      if (Math.abs(this.lean) > 1.44) { this.lean = Math.sign(this.lean) * 1.44; this.down = true; for (const it of this.items) this.drop(it, dir * 2, -1.5); this.on.crash(); }
    }
    // hooks follow the branches, so every ornament feels every change
    for (const it of this.items) if (it.hook) this.swing(it, dt);
    Matter.Engine.update(this.engine, ms);
    for (const it of this.items) if (it.hook) this.hold(it);
    for (const it of this.items) {
      it.age += dt;
      if (it.doomed) { it.doomed = false; this.shatter(it); }
      else if (it.knock) { const k = it.knock; it.knock = null; if (it.state === 'hung') { this.on.knock(it); this.drop(it, k.x, k.y); } }
      if (it.state === 'falling' && !this.falling) this.crossings(it);
    }
    if (!this.falling) for (const l of this.limbs) this.crossings(l);
    this.items = this.items.filter(it => it.state !== 'gone');
    for (const s of this.shards) { s.vy += 0.3; s.x += s.vx; s.y += s.vy; s.a += s.w; if (s.y > -2) { s.y = -2; s.vy *= -0.25; s.vx *= 0.7; s.w *= 0.6; } s.life -= dt * 0.35; }
    this.shards = this.shards.filter(s => s.life > 0);
  }
  topple(side) { this.falling = true; this.fallSide = side || 1; }
  busy() { return this.items.some(it => it.state === 'falling' && (Math.abs(it.body.velocity.y) > 0.7 && it.body.position.y < -14)) || this.limbs.some(l => l.body.position.y < -20 && Math.abs(l.body.velocity.y) > 0.7); }
}
