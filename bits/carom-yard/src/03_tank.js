// A tank drives only along its heading. input = { drive: -1..1, turn: -1..1 }.
function makeTank(spawn) {
  return { x: spawn.x, y: spawn.y, a: spawn.a, hl: CFG.tank.hl, hw: CFG.tank.hw, speed: 0, spin: 0, vx: 0, vy: 0, w: 0, alive: true };
}

function pushOutOfWalls(t, boxes) {
  for (let pass = 0; pass < 8; pass++) {
    let worst = null;
    for (const b of boxes) { const p = boxPush(t, b); if (p && (!worst || p.depth > worst.depth)) worst = p; }
    if (!worst || worst.depth < 1e-7) return true;
    t.x += worst.x * 1.0001; t.y += worst.y * 1.0001;
  }
  return false;
}

function stepTank(t, input, dt, boxes, other) {
  const T = CFG.tank, k = 1 - Math.exp(-T.ramp * dt), from = { x: t.x, y: t.y, a: t.a };
  t.speed += (input.drive * (input.drive > 0 ? T.forward : T.reverse) - t.speed) * k;
  t.spin += (input.turn * T.turn - t.spin) * k;
  t.a = wrapAngle(t.a + t.spin * dt);
  t.x += Math.cos(t.a) * t.speed * dt;
  t.y += Math.sin(t.a) * t.speed * dt;
  if (other && other.alive) { const p = boxPush(t, other); if (p) { t.x += p.x; t.y += p.y; } }
  if (!pushOutOfWalls(t, boxes)) { t.x = from.x; t.y = from.y; t.a = from.a; t.speed = 0; t.spin = 0; }
  // True rates after collisions: this is what the other phone predicts from.
  t.vx = (t.x - from.x) / dt; t.vy = (t.y - from.y) / dt; t.w = wrapAngle(t.a - from.a) / dt;
}
