# Carom Yard

A two-player ricochet tank duel for Plethora (`plethora-bit@2`, SDK 1.12). Two toy tanks, one maze, unlimited shells that bounce off every wall, one hit ends the round. It is an original game: its own name, art, mazes and tuning.

- **Together:** tap *Play together*. Plethora's lobby kit handles rooms and invites. Each round ends in a win or a draw, and a rematch needs both players.
- **Before a match:** Plethora requires every room Bit to play alone, so you can drive and shoot in an empty arena until a match starts. There is no objective and there are no bots. Where rooms are off (drafts included) the header says so.

Controls: a fixed analog joystick under the left thumb (up drives, down reverses, sides steer, diagonals combine, distance sets speed) and a FIRE button under the right. The tank always moves along its heading. Your own shells can destroy you after they bounce, with a 0.45 s grace. On desktop: arrows or WASD, and space.

## Who decides what

| Thing | Owner | How it travels |
|---|---|---|
| Maze, round start, result, score | Host | `r/now`, a host-only key |
| Hits, draws, forfeits | Host | same key; other phones never judge |
| A tank's movement | Its driver | 20 Hz stream; other phones predict and reconcile |
| A shot | Shown at once by the shooter, ruled on by the host | `fire` event; `no` cancels, `fix` re-times |
| A shell's flight | Nobody | A pure function of launch + maze in fixed 1/120 s ticks, so every phone computes the same path |
| Rematch | Each player | `v/<id>`, an owner-only key |

Movement is owner-driven because Plethora's room rules ask for it. The host checks the position, cooldown and timing of every shot, but does not re-simulate the other player's driving, so a modified client could still move illegally.

If the host leaves, Plethora moves the role and the other phone, which already has the same shells and maze, carries on judging. A player gone for 3 s, or silent for 10 s, forfeits. Results with no rematch return to the lobby after 45 s.

## Source

`src/` is split by job: `00_config` (all tuning), `01_maze`, `02_collision`, `03_tank`, `04_shells`, `05_world` (one round), `06_net` (the only file that touches `ctx.room`), `07_controls`, `08_render`, `09_audio`, `10_main` (lifecycle). `node build.js` writes `main.js`.

## Tests

```sh
node dev/test_sim.js            # reflection, mazes, shells and tanks over hundreds of seeds
node dev/test_match.js "" 165   # two browser clients through a local relay; second number is one-way lag in ms
node dev/test_mobile.js         # real touch input on five screen sizes: joystick, fire, both, interruptions
node dev/relay.js               # then open two windows with ?name=Ana&room=1 and call __ctx.room.lobby.join() / .start()
```

`dev/relay.js` and `dev/fake_ctx.js` imitate the documented room rules. They are not Plethora: real rooms only open for a published Bit.
