// Drives the running dev build at a fixed step until `until` units travelled, steering with the
// same finger input a player uses.
import { HALF, clears } from './vendor/logic.mjs';
export async function pilot(game, until, { render = false } = {}) {
  const { player, scene, spawner } = game, r = player.radius;
  let aim = null, target = [player.x, player.y];
  const real = scene.render;
  if (!render) scene.render = () => {};
  while (game.state === 'playing' && game.travel < until) {
    const g = spawner.gates.find((q) => q.s + q.depth + r > game.travel);
    if (g !== aim) {
      aim = g;
      let best = Infinity;
      for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) {
        const lim = HALF - r, x = -lim + (2 * lim * i) / 30, y = -lim + (2 * lim * j) / 30;
        const d = Math.hypot(x - player.x, y - player.y);
        if (d < best && clears(g.slabs, x, y, r, r + 0.16)) { best = d; target = [x, y]; }
      }
    }
    // Invert the camera mapping, stepping towards the target at a human pace.
    const dx = target[0] - player.x, dy = target[1] - player.y, d = Math.hypot(dx, dy), m = Math.min(1, (22 / 60) / (d || 1));
    const wx = player.x + dx * m, wy = player.y + dy * m, cam = scene.camera.position;
    const size = scene.size, roll = scene.roll, c = Math.cos(roll), s = Math.sin(roll);
    const ox = wx - cam.x, oy = wy - cam.y;
    player.press(1, ((ox * c + oy * s) / scene.view.hw + 1) * size.w / 2, (1 - (-ox * s + oy * c) / scene.view.hh) * size.h / 2);
    game.frame(1000 / 60);
  }
  scene.render = real;
  scene.render();
}
