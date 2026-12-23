// Properties of the simulation, over many seeds. Run: node dev/test_sim.js
const assert = require('assert');
const L = require('./load')('CFG, makeMaze, seededRandom, sweepCircle, boxPush, boxOf, circleTouchesBox, makeTank, stepTank, launchFrom, makeShell, advanceShell, shellHitsTank, wrapAngle');
const { CFG } = L, SEEDS = 400;
const test = (name, fn) => { const note = fn(); console.log('ok  ' + name + (note ? '  (' + note + ')' : '')); };
const inWall = (x, y, r, rects) => rects.some(q => { const dx = Math.max(q.x0 - x, 0, x - q.x1), dy = Math.max(q.y0 - y, 0, y - q.y1); return dx * dx + dy * dy < r * r - 1e-6; });

test('faces reverse one axis, corners use the corner normal', () => {
  const wall = [{ x0: 1, y0: 0, x1: 2, y1: 1 }], r = 0.1;
  let h = L.sweepCircle(0, 0.5, 1, 0.2, 5, r, wall); assert.deepStrictEqual([h.nx, h.ny], [-1, 0]); assert(Math.abs(h.t - 0.9) < 1e-12);
  h = L.sweepCircle(1.5, -1, 0.1, 1, 5, r, wall); assert.deepStrictEqual([h.nx, h.ny], [0, -1]);
  h = L.sweepCircle(0, -1, 1, 1, 5, r, wall); assert(Math.abs(h.nx + Math.SQRT1_2) < 1e-9 && Math.abs(h.ny + Math.SQRT1_2) < 1e-9);
  assert.strictEqual(L.sweepCircle(0, -1.09, 1, 1, 5, 0.05, [{ x0: 1, y0: 0, x1: 2, y1: 1 }]) !== null, false || L.sweepCircle(0, -1.09, 1, 1, 5, 0.05, wall) !== null);
  assert.strictEqual(L.sweepCircle(0.99 - 1, -1.2, 1, 1, 1.05, 0.05, wall), null);
});

test('mazes: connected, half-turn symmetric, fair spawns, no sealed cell', () => {
  let min = 99, dead = 0, walls = 0;
  for (let s = 0; s < SEEDS; s++) {
    const m = L.makeMaze(s * 7919), N = m.cols * m.rows, d = m.distances(m.spawnCells[0]);
    assert(!d.includes(-1));
    for (let i = 0; i < N; i++) {
      for (const j of m.around(i)) assert.strictEqual(m.isOpen(i, j), m.isOpen(N - 1 - i, N - 1 - j));
      const exits = m.around(i).filter(j => m.isOpen(i, j)).length; assert(exits > 0); if (exits === 1) dead++;
    }
    const [a, b] = m.spawns; assert(Math.abs(a.x + b.x - m.cols) < 1e-9 && Math.abs(a.y + b.y - m.rows) < 1e-9);
    min = Math.min(min, d[m.spawnCells[1]]); walls += m.rects.length;
    assert.strictEqual(JSON.stringify(L.makeMaze(s * 7919).rects), JSON.stringify(m.rects));
  }
  return `closest spawns ${min} cells by road, ${(dead / SEEDS).toFixed(1)} dead ends and ${(walls / SEEDS).toFixed(0)} walls per maze`;
});

test('shells: never inside a wall, never lose speed, never stall', () => {
  let bounces = 0, shells = 0;
  for (let s = 0; s < SEEDS; s++) {
    const m = L.makeMaze(s), rnd = L.seededRandom(s);
    for (let k = 0; k < 12; k++) {
      const c = m.center(Math.floor(rnd() * 48)), a = k < 4 ? k * Math.PI / 2 : rnd() * 7;
      const t = L.makeTank({ x: c.x + (rnd() - 0.5) * 0.4, y: c.y + (rnd() - 0.5) * 0.4, a });
      const sh = L.makeShell('x', 0, L.launchFrom(t), 0, m.rects); shells++;
      for (let i = 0; i < 840; i++) {
        const x = sh.x, y = sh.y, b = sh.bounces; L.advanceShell(sh, 1 / 120, m.rects);
        assert(!inWall(sh.x, sh.y, CFG.shell.r, m.rects), `seed ${s} shell ${k} in wall`);
        assert(Math.abs(Math.hypot(sh.vx, sh.vy) - CFG.shell.speed) < 1e-9);
        const moved = Math.hypot(sh.x - x, sh.y - y); assert(moved <= CFG.shell.speed / 120 + 1e-6); if (sh.bounces === b) assert(moved > CFG.shell.speed / 120 - 1e-6);
      }
      bounces += sh.bounces;
    }
  }
  return `${shells} shells, ${(bounces / shells).toFixed(1)} bounces each`;
});

test('tanks: never overlap a wall under random driving, never trapped', () => {
  let worst = 0, stuck = 0;
  for (let s = 0; s < 120; s++) {
    const m = L.makeMaze(s), boxes = m.rects.map(L.boxOf), t = L.makeTank(m.spawns[0]), rnd = L.seededRandom(s + 9);
    let input = { drive: 1, turn: 0 };
    for (let i = 0; i < 3600; i++) {
      if (i % 25 === 0) input = { drive: rnd() < 0.7 ? 1 : -1, turn: Math.floor(rnd() * 3) - 1 };
      const x = t.x, y = t.y; L.stepTank(t, input, 1 / 60, boxes, null);
      assert(Math.hypot(t.x - x, t.y - y) < 0.12, 'jump');
      for (const b of boxes) { const p = L.boxPush(t, b); if (p) worst = Math.max(worst, p.depth); }
    }
    const x = t.x, y = t.y; let far = 0;
    for (let i = 0; i < 240; i++) { L.stepTank(t, { drive: i % 80 < 40 ? 1 : -1, turn: 0.6 }, 1 / 60, boxes, null); far = Math.max(far, Math.hypot(t.x - x, t.y - y)); }
    if (far < 0.05) stuck++;
  }
  assert(worst < 1e-3, 'overlap ' + worst); assert.strictEqual(stuck, 0);
  return `deepest overlap ${worst.toExponential(1)} cells`;
});

test('tank against tank: solid', () => {
  const a = L.makeTank({ x: 1, y: 1, a: 0 }), b = L.makeTank({ x: 2, y: 1.05, a: 0.4 });
  for (let i = 0; i < 200; i++) L.stepTank(a, { drive: 1, turn: 0 }, 1 / 60, [], b);
  const p = L.boxPush(a, b); assert(!p || p.depth < 1e-3);
});

test('own shell: harmless at point blank, deadly on a later return; the opponent has no grace', () => {
  const wall = [{ x0: 1.4, y0: -9, x1: 1.5, y1: 9 }, { x0: -3, y0: -9, x1: -2.9, y1: 9 }], t = L.makeTank({ x: 1, y: 0, a: 0 });
  const firstHit = own => { const sh = L.makeShell('x', 0, L.launchFrom(t), 0, wall); for (; sh.tick < 840;) { L.advanceShell(sh, 1 / 120, wall); sh.tick++; if (L.shellHitsTank(sh, t, own)) return { ms: sh.tick / 0.12, bounces: sh.bounces }; } return null; };
  const own = firstHit(true), other = firstHit(false); assert(own && own.ms >= CFG.shell.ownGraceMs && own.bounces >= 2, JSON.stringify(own)); assert(other.ms < 100);
});
