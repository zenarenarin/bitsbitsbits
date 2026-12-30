// Headless checks of the rules: exact collision, fair generation, and a hand-speed-limited bot.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as G from './vendor/logic.mjs';

// The parts are independent; with no argument they run side by side.
const PARTS = ['collision', 'generation', 'bot30', 'bot120'];
const part = process.argv[2];
if (!part) {
  const codes = await Promise.all(PARTS.map((p) => new Promise((done) =>
    spawn(process.execPath, [fileURLToPath(import.meta.url), p], { stdio: 'inherit' }).on('close', done))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}

const S = G.DEFAULTS, r = S.pointRadius;
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

// 1. Collision against brute force: nearest point on densely sampled prisms, every angle.
if (part === 'collision') {
  const rng = G.makeRng(1);
  let hits = 0, worst = 0;
  for (let i = 0; i < 4000; i++) {
    const slab = { x: rng() * 4 - 2, y: rng() * 4 - 2, hw: 0.3 + rng() * 3, hh: 0.3 + rng(), a: rng() * Math.PI * 2, z: rng(), d: 0.5 + rng(), spin: 0, sx: 0, sy: 0, settle: 0 };
    const gate = { slabs: [slab], depth: slab.z + slab.d, s: 0 };
    const px = rng() * 10 - 5, py = rng() * 10 - 5, rel = rng() * 4 - 3;
    const c = Math.cos(slab.a), s = Math.sin(slab.a);
    let near = Infinity;
    const n = 48;
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) {
      const lx = -slab.hw + (2 * slab.hw * a) / n, ly = -slab.hh + (2 * slab.hh * b) / n;
      const wx = slab.x + lx * c - ly * s, wy = slab.y + lx * s + ly * c;
      const front = rel + slab.z, wz = Math.min(Math.max(0, front), front + slab.d);
      near = Math.min(near, Math.hypot(wx - px, wy - py, wz));
    }
    const hit = G.touches(gate, rel, px, py, r);
    // The sampled distance is never below the true one, and at most half a cell above it.
    const slack = Math.hypot(slab.hw, slab.hh) / n;
    if (near < r) ok(hit, `missed contact: ${near}`);
    if (near > r + slack) ok(!hit, `phantom contact: ${near}`);
    if (hit) { hits++; worst = Math.max(worst, near - r); }
  }
  ok(hits > 100, 'collision sample is meaningful');
  console.log(`collision: ${hits} contacts, earliest registered ${worst.toFixed(3)} units outside a coarse sample`);
}

// 2. No tunnelling: a thin bar crossed in one very slow frame.
if (part === 'collision') {
  const gate = { slabs: [{ x: 0, y: 0, hw: 0.4, hh: 6, a: 0, z: 0, d: 1, spin: 0, sx: 0, sy: 0, settle: 0 }], depth: 1, s: 10 };
  ok(G.sweep([gate], { x0: -4, y0: 0, x1: 4, y1: 0, travel0: 10.2, travel1: 10.8 }, r) > 0, 'flick through a bar');
  ok(G.sweep([gate], { x0: 0, y0: 0, x1: 0, y1: 0, travel0: 8, travel1: 13 }, r) > 0, 'slow frame through a bar');
  ok(G.sweep([gate], { x0: -4, y0: 0, x1: -4, y1: 0, travel0: 8, travel1: 13 }, r) === -1, 'clear pass beside a bar');
}

// 3. Generation: fairness bounds, difficulty trend, variety and how long standing still survives.
if (part === 'generation') {
  const seeds = 60, gates = 200, kinds = {}, bands = {};
  let stretched = 0, still = [], smallest = Infinity, tight = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const sp = new G.Spawner(S, G.makeRng(seed));
    const all = [];
    let until = 0, prevEnd = 0;
    while (all.length < gates) {
      until += 4;
      const before = sp.gates.length;
      sp.update(-1, until);
      if (sp.gates.length > before) {
        const g = sp.gates[sp.gates.length - 1], q = sp.report;
        all.push(g);
        if (all.length > 1) ok(q.worstMove <= q.allowedMove + 1e-6, `seed ${seed} gate ${all.length}: ${q.worstMove} > ${q.allowedMove}`);
        ok(q.safeCells >= 4, 'has room');
        ok(g.slabs.length <= 14, 'fits the shadow budget');
        kinds[g.kind] = (kinds[g.kind] || 0) + 1;
        const b = (bands[g.stage] ||= { n: 0, safe: 0, gap: 0 });
        b.n++; b.safe += q.safeCells / 441; b.gap += g.s - prevEnd;
        smallest = Math.min(smallest, q.safeCells);
        tight = Math.max(tight, q.worstMove / q.allowedMove);
        prevEnd = g.s + g.depth;
      }
    }
    stretched += sp.relaxed;
    // Best single spot to park in, over a coarse grid.
    let best = 0;
    for (let x = -4.5; x <= 4.5; x += 0.45) for (let y = -4.5; y <= 4.5; y += 0.45) {
      let k = 0;
      while (k < all.length && G.clears(all[k].slabs, x, y, r, r)) k++;
      best = Math.max(best, k);
    }
    still.push(best);
  }
  still.sort((a, b) => a - b);
  console.log('patterns:', kinds);
  for (const [k, b] of Object.entries(bands)) {
    const t = G.difficulty(S, +k, 0);
    console.log(`stage ${k}: free area ${(100 * b.safe / b.n).toFixed(0)}%  gap ${(b.gap / b.n).toFixed(1)}  speed ${G.speedAt(S, t).toFixed(1)}/s  interval ${(b.gap / b.n / G.speedAt(S, t)).toFixed(2)}s`);
  }
  console.log(`stretched gaps ${stretched} of ${seeds * gates}; hardest move uses ${(tight * 100).toFixed(0)}% of the allowance; best parked spot survives median ${still[seeds >> 1]}, max ${still[seeds - 1]} gates`);
  ok(Object.keys(kinds).length === Object.keys(G.PATTERNS).length, 'every pattern is used');
  ok(still[seeds - 1] < 12, 'standing still does not work');
}

// 4. A bot that reacts late and moves at a human speed, through the real sweep, at two frame rates.
for (const hz of [30, 120].filter((h) => part === `bot${h}`)) {
  let cleared = 0, deaths = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const sp = new G.Spawner(S, G.makeRng(seed * 977));
    let x = 0, y = 0, travel = 0, waited = 0, target = null, aim = null, n = 0;
    let stage = 1, inStage = 0;
    while (n < 120) {
      sp.update(travel - 9, travel + G.SPAWN_AHEAD);
      const g = sp.gates.find((q) => q.s + q.depth + r > travel);
      if (g !== aim) {
        if (aim) { n++; cleared++; if (aim.last) { stage++; inStage = 0; } else inStage++; }
        aim = g; waited = 0; target = null;
        let best = Infinity;
        for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
          const lim = G.HALF - r, tx = -lim + (2 * lim * i) / 40, ty = -lim + (2 * lim * j) / 40;
          const d = Math.hypot(tx - x, ty - y);
          if (d < best && G.clears(g.slabs, tx, ty, r, r + 0.16)) { best = d; target = [tx, ty]; }
        }
        ok(target, 'gate has an opening');
      }
      const dt = 1 / hz, speed = G.speedAt(S, G.difficulty(S, stage, inStage));
      waited += dt;
      const x0 = x, y0 = y;
      if (waited > 0.28) {
        const d = Math.hypot(target[0] - x, target[1] - y), m = Math.min(d, 22 * dt);
        if (d > 1e-6) { x += ((target[0] - x) * m) / d; y += ((target[1] - y) * m) / d; }
      }
      const t0 = travel;
      travel += speed * dt;
      if (G.sweep(sp.gates, { x0, y0, x1: x, y1: y, travel0: t0, travel1: travel }, r) >= 0) { deaths++; break; }
    }
  }
  console.log(`bot at ${hz} Hz: ${cleared} gates cleared, ${deaths} deaths in 25 runs`);
  ok(deaths === 0, 'every generated gate is passable at human speed');
}
console.log(`${part}: ${checks} checks passed`);
