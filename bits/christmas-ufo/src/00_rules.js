// The rules, with no drawing. Units: the field is 402 wide on a phone; x runs
// left to right, h is height in the beam from 0 (snow) to 1 (inside the UFO).
const RULES = {
  lives: 3, points: 10,
  cruise: 760, tow: 330,        // UFO top speed, beam off and on
  reach: 72,                    // half-width of the collecting area at the snow
  openS: 0.13,                  // beam opening time
  liftS: 0.95,                  // sets the climb rate; a reindeer needs about 0.87 s at first, 0.6 s late on
  breakH: 0.42,                 // a snowman held to this height breaks (0.48 s at first, 0.33 s late on)
  stunS: [0.7, 1.15],           // beam lost after the first and second mistake
  edge: 46
};

function createRules(rand, width) {
  const s = {
    width, t: 0, score: 0, lives: RULES.lives, over: false,
    ufo: { x: width / 2, v: 0, to: width / 2, drive: 0 },
    beam: { want: false, armed: false, open: 0, stun: 0 },
    herd: [], events: [], sinceDeer: 0, gap: [0, 260], id: 0
  };

  // Everything quickens together: the crowd from 60 to 150 units a second after
  // one minute, 200 after two and 270 at most; the UFO and beam up to 1.5 times.
  const rush = () => 1 - Math.exp(-s.t / 110);
  const speed = () => 60 + 210 * rush();
  const quick = () => 1 + 0.5 * rush();
  const snowmen = () => 0.34 + 0.26 * (1 - Math.exp(-s.t / 80));
  const spacing = () => 128 + 74 * Math.exp(-s.t / 60);
  const twoWay = () => s.t > 22;

  function add(kind, x, dir, h) {
    const o = { id: ++s.id, kind, x, dir, h: h || 0, vh: 0, off: 0, held: false, stride: rand() };
    s.herd.push(o);
    return o;
  }
  function spawn(dir) {
    const deer = s.sinceDeer >= 3 || rand() > snowmen();
    s.sinceDeer = deer ? 0 : s.sinceDeer + 1;
    add(deer ? 'reindeer' : 'snowman', dir > 0 ? -RULES.edge : s.width + RULES.edge, dir);
  }

  // The beam narrows to a tenth of its width at the UFO.
  const beamHalf = h => RULES.reach * (1 - 0.9 * h);
  const beamOn = () => s.beam.want && s.beam.armed && s.beam.stun <= 0 && !s.over;

  function step(dt) {
    s.t += dt;
    const u = s.ufo, b = s.beam;

    if (!s.over) {
      if (u.drive) u.to = u.x + u.drive * 120;
      u.to = Math.max(30, Math.min(s.width - 30, u.to));
      const top = (beamOn() ? RULES.tow : RULES.cruise) * quick();
      const want = Math.max(-top, Math.min(top, (u.to - u.x) * 11));
      u.v += (want - u.v) * Math.min(1, dt * 16);
      u.x += u.v * dt;
      if (b.want && Math.abs(u.to - u.x) < 30) b.armed = true;
    }
    b.stun = Math.max(0, b.stun - dt);
    b.open = beamOn() ? Math.min(1, b.open + dt / RULES.openS) : Math.max(0, b.open - dt / 0.09);

    const v = speed(), live = beamOn() && b.open >= 1;
    let broke = null;
    for (const o of s.herd) {
      if (live && !o.held && Math.abs(o.x - u.x) <= beamHalf(o.h)) { o.held = true; o.off = (o.x - u.x) / beamHalf(o.h); o.vh = 0; }
      if (!beamOn()) o.held = false;
      if (o.held) {
        o.h += dt * quick() * (0.6 + 1.2 * o.h) / RULES.liftS;
        o.x = u.x + o.off * beamHalf(o.h);
        if (o.kind === 'snowman' && o.h >= RULES.breakH) broke = broke || o;
      } else if (o.h > 0) {
        o.vh -= 5.2 * dt; o.h = Math.max(0, o.h + o.vh * dt);
        if (o.h === 0) { o.vh = 0; s.events.push({ type: 'land', o }); }
      } else {
        o.x += o.dir * v * dt; o.stride += v * dt / 50;
      }
    }

    if (broke) {
      s.lives--; b.want = false; b.armed = false;
      for (const o of s.herd) o.held = false;
      if (s.lives <= 0) s.over = true; else b.stun = RULES.stunS[RULES.lives - 1 - s.lives];
      broke.gone = true;
      s.events.push({ type: 'wrong', o: broke, lives: s.lives });
      if (s.over) s.events.push({ type: 'over' });
    }
    for (const o of s.herd) {
      if (o.held && o.h >= 1 && o.kind === 'reindeer') { o.gone = true; s.score += RULES.points; s.events.push({ type: 'caught', o }); }
      if (o.x < -RULES.edge - 10 || o.x > s.width + RULES.edge + 10) o.gone = true;
    }
    s.herd = s.herd.filter(o => !o.gone);

    if (!s.over) for (let lane = 0; lane < 2; lane++) {
      if (lane && !twoWay()) continue;
      s.gap[lane] -= v * dt;
      if (s.gap[lane] <= 0) {
        spawn(lane ? -1 : 1);
        s.gap[lane] = spacing() * (0.86 + 0.5 * rand()) * (twoWay() ? 1.45 : 1);
      }
    }
  }

  return {
    s, step, add, beamHalf, beamOn, speed,
    aim(x) { s.ufo.to = x; s.ufo.drive = 0; },
    drive(d) { if (s.ufo.drive && !d) s.ufo.to = s.ufo.x; s.ufo.drive = d; },
    hold(on, now) { s.beam.want = !!on && s.beam.stun <= 0 && !s.over; s.beam.armed = s.beam.want && !!now; },
    resize(w) { const k = w / s.width; for (const o of s.herd) o.x *= k; s.ufo.x *= k; s.ufo.to *= k; s.width = w; },
    take() { const e = s.events; s.events = []; return e; }
  };
}
