// One round: a maze, its tanks, its shells and (alone) its pins. No drawing, no network.
// world.seats[i] is the player id of tank i. In solo there is one seat.
function makeWorld({ seed, seats, me, pins }) {
  const maze = makeMaze(seed), boxes = maze.rects.map(boxOf);
  const w = { seed, maze, boxes, seats, me, tanks: seats.map((_, i) => makeTank(maze.spawns[i])), shells: [], pins: [], lastShot: seats.map(() => -Infinity), marks: [] };
  if (pins) {
    // Pins stand far from the start and from each other, one per cell.
    const rnd = seededRandom(seed ^ 0x51ed), taken = [maze.spawnCells[0]];
    while (w.pins.length < CFG.pins) {
      let best = -1, score = -1;
      for (let k = 0; k < 6; k++) {
        const i = Math.floor(rnd() * maze.cols * maze.rows), d = maze.distances(i);
        const near = Math.min(...taken.map(j => d[j])); if (near > score) { score = near; best = i; }
      }
      if (score < 1) continue;
      taken.push(best); w.pins.push({ ...maze.center(best), up: true });
    }
  }
  return w;
}

const canShoot = (w, seat, t) => w.tanks[seat].alive && t - w.lastShot[seat] >= CFG.shell.cooldownMs;

function addShell(w, id, seat, launch, t0) {
  const s = makeShell(id, seat, launch, t0, w.maze.rects);
  w.shells.push(s); w.lastShot[seat] = Math.max(w.lastShot[seat], t0);
  return s;
}

// Advance every shell to `now`. With `judge`, also report which tanks were hit in this step; only the
// authority passes it. `onBounce` is for sound.
function stepShells(w, now, judge, onBounce) {
  const hits = [];
  for (const s of w.shells) {
    const target = shellTicksAt(s, now), before = s.bounces;
    while (s.tick < target && !s.dead) {
      advanceShell(s, 1 / CFG.shell.hz, w.maze.rects); s.tick++;
      for (const p of w.pins) if (p.up && Math.hypot(p.x - s.x, p.y - s.y) < CFG.pinR + CFG.shell.r) { p.up = false; s.dead = true; hits.push({ pin: p, shell: s }); break; }
      if (judge) w.tanks.forEach((t, i) => {
        if (t.alive && !s.dead && shellHitsTank(s, t, s.owner === i)) { s.dead = true; hits.push({ seat: i, shell: s }); }
      });
    }
    if (s.bounces > before && onBounce) onBounce(s);
  }
  w.shells = w.shells.filter(s => !s.dead && !shellSpent(s, now));
  return hits;
}
