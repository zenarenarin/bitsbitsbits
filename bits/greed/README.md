# GREED

*Take what you can. Leave before it notices.*

A portrait, one-touch risk-and-reward Plethora Bit (three.js, `plethora-bit@2`).

**Hold** to dive and drag to steer. **Let go** to escape. Letting go cannot be undone. Treasure stays unbanked until you reach the EXIT sign. Get caught and you lose all of it.

## The game

- **Treasure:**
  - Pearls (10–20) sit in shallow water.
  - Relics (50–100) sit in the middle depths.
  - Abyssal objects (200–300) sit near the lair.
  - Each item has a score, a weight and an awareness value.
  - Weight slows your steering.
- **The creature** is a fossil-skulled thing in the deep. It moves through DORMANT, CURIOUS, AWAKE and HUNTING. Its states have hysteresis, and once it is HUNTING it never calms down. Its awareness shows only on its body: the ring eye opens, the jaws part, and its light leaks up through the water.
- **The escape** is the game. The creature uses three attacks, each with anticipation, telegraph, execution and recovery:
  - **LUNGE:** a straight bite up the column. Dodge sideways or hide under a ledge.
  - **SWEEP:** a tendril that sweeps across the column from one side.
  - **CURRENT:** a push toward the wall.

  How fast and how hard it pursues comes from a threat profile built from your dive: awareness, depth, haul weight, time and abyssal items taken. Slow motion happens only on genuinely close dodges.
- **Modes:** *The Abyss* (a random seed) and *Today's Abyss* (a seed from the UTC date, with its own daily board).

## Layout

```
src/00_util.js    rng, maths, daily seed
src/01_sim.js     pure simulation (no three, no DOM): world gen, states, creature AI, attacks
src/02_art.js     canvas-painted textures
src/03_audio.js   procedural WebAudio cues and bed
src/04_render.js  three.js scene, water shader, creature, particles, camera
src/05_game.js    plethoraBit entry: HUD, input, persistence, scores, platform events
build.js          concatenates src/ into main.js (the uploaded entry)
```

```bash
node build.js
```

## Dev and tests

- `dev/index.html` is a local harness with a mocked `ctx`. Serve this folder and open it. It needs `dev/vendor/three.module.js` and the two font files, which are gitignored.
- `node dev/bots.js 200` runs seven player archetypes headless and prints escape rate, haul, escape length, and attacks and dodges per run.
- `node dev/stuck.js` checks ascents for wedged divers. `node dev/stillfinger.js` checks that a still finger never pins the diver on a rock.
- `node dev/shot.js <outdir>` takes headless phone screenshots of the title, the dive, the creature states and the result.
