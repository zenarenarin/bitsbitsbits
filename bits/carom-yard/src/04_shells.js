// A shell is a pure function of its launch and the maze. It advances in fixed ticks counted from its
// launch time using only + - * / sqrt, so every phone computes the same path to the last bit.
const quant = v => Math.round(v * 1e4) / 1e4;

function launchFrom(tank) {
  return { x: quant(tank.x), y: quant(tank.y), dx: quant(Math.cos(tank.a)), dy: quant(Math.sin(tank.a)) };
}

function makeShell(id, owner, launch, t0, rects) {
  const n = Math.sqrt(launch.dx * launch.dx + launch.dy * launch.dy) || 1, S = CFG.shell;
  const s = { id, owner, t0, tick: 0, bounces: 0, left: false, x: launch.x, y: launch.y, vx: launch.dx / n * S.speed, vy: launch.dy / n * S.speed };
  // Travel the barrel from the hull centre, so a muzzle poking into a wall can never launch through it.
  advanceShell(s, CFG.tank.muzzle / S.speed, rects);
  return s;
}

function advanceShell(s, dt, rects) {
  for (let guard = 0; guard < 12 && dt > 0; guard++) {
    const hit = sweepCircle(s.x, s.y, s.vx, s.vy, dt, CFG.shell.r, rects);
    if (!hit) { s.x += s.vx * dt; s.y += s.vy * dt; return; }
    const d = 2 * (s.vx * hit.nx + s.vy * hit.ny);
    s.x += s.vx * hit.t + hit.nx * 1e-7; s.y += s.vy * hit.t + hit.ny * 1e-7;
    s.vx -= d * hit.nx; s.vy -= d * hit.ny;
    s.bounces++; dt -= hit.t;
  }
}

const shellTicksAt = (s, now) => Math.floor((Math.min(now, s.t0 + CFG.shell.lifeMs) - s.t0) * CFG.shell.hz / 1000);
const shellSpent = (s, now) => now >= s.t0 + CFG.shell.lifeMs;

// Your own shell can hit you once it has left your hull, bounced, and flown for a moment, so firing
// beside a wall is not instant self-destruction. The opponent has no such grace.
function shellHitsTank(s, tank, isOwner) {
  const touching = circleTouchesBox(s.x, s.y, CFG.shell.r, tank);
  if (!isOwner) return touching;
  if (!touching) s.left = true;
  return touching && s.left && s.bounces > 0 && s.tick * 1000 >= CFG.shell.ownGraceMs * CFG.shell.hz;
}
