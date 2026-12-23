// One round: a maze, its tanks and its shells. No drawing, no network.
// world.seats[i] is the player id of tank i. Warming up alone there is one seat.
function makeWorld({ seed, seats, me }) {
  const maze = makeMaze(seed), boxes = maze.rects.map(boxOf);
  const w = { seed, maze, boxes, seats, me, tanks: seats.map((_, i) => makeTank(maze.spawns[i])), shells: [], lastShot: seats.map(() => -Infinity) };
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
      if (judge) w.tanks.forEach((t, i) => {
        if (t.alive && !s.dead && shellHitsTank(s, t, s.owner === i)) { s.dead = true; hits.push({ seat: i, shell: s }); }
      });
    }
    if (s.bounces > before && onBounce) onBounce(s);
  }
  w.shells = w.shells.filter(s => !s.dead && !shellSpent(s, now));
  return hits;
}
