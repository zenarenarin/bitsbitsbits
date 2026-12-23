// Every gameplay number lives here. Lengths are in maze cells, times in seconds unless named Ms.
const CFG = {
  cols: 6, rows: 8, wall: 0.11,
  tank: { hl: 0.23, hw: 0.165, forward: 1.75, reverse: 1.3, turn: 3.2, ramp: 14, muzzle: 0.3 },
  shell: { r: 0.058, speed: 2.9, lifeMs: 7000, cooldownMs: 400, hz: 120 },
  pins: 5, pinR: 0.11,
  countdownMs: 3000,
  net: { maxLateMs: 300, goneMs: 3000, awayMs: 10000, resultMs: 45000, leftResultMs: 4000 }
};
