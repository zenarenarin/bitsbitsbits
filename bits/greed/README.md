# GREED

*The more you want, the deeper you go. The deeper you go, the more you risk.*

An endless, one-finger descent Plethora Bit (three.js, `plethora-bit@2`).

The diver sinks on its own. **Drag sideways** to steer; let go and it holds its line. A run ends one of three ways: a jellyfish touches you, the predator catches you, or you run out of air (after 3 seconds of grace). Score = treasure + 1 point per metre + small near-miss bonuses.

## The game

- **Oxygen.** A full tank lasts about 60 s and the descent drains it. Luminous air pockets come every 18–22 s and restore 30% (sometimes 45%). A breath never leaves you below 40%. One missed pocket is survivable; two is serious. The generator guarantees a reachable pocket before you can drown, and adds a backup pocket when missing one would be fatal. Low air shows only through the world: strained breathing, fewer bubbles, a dimmer lamp, a vignette and muffled sound. The only gauge is a thin segmented line at the edge.
- **Jellyfish.** One touch kills. They drift on both axes with moving tentacles; the drawing and the hitbox share one definition (`JELLY` in `01_sim.js`). They start isolated and slow, then come in pairs, then groups with rare fast ones and crossers. They never spawn on the diver, over treasure or over a pocket, and they never close every path.
- **The predator.** A state machine (DORMANT → STALKING ⇄ HUNTING → APPROACHING → ATTACKING → RECOVERING) run by an encounter director that alternates distance, tension, threat and recovery, with no fixed attack interval. It reads your position, direction changes, favourite lane, last dodge side, depth, treasure taken and air need, but it does not know where you will go. It has three attacks, each with anticipation, a readable telegraph, execution and recovery, and each dodgeable by steering:
  - **LUNGE:** a bite up a marked column.
  - **SWEEP:** an appendage that takes one side of the water up to a marked line.
  - **SUCTION:** a current that drags you toward its mouth.

  Every attack checks that a clear path exists before it commits. Contact is fatal.
- **Treasure.** Pearls, relics and abyssal objects, each worth more and drawing more predator interest than the last. Streaks of 3 and 5 pay ×1.5 and ×2. Interest is never shown as a number: you see it in the eye and the behaviour.
- **Zones.** Shallow (olive), twilight (teal), midnight (navy, bioluminescence), abyss and hadal. Transitions are gradual and never announced.
- **Modes.** *The Abyss* uses a random seed; *Today's Abyss* uses a seed from the UTC date and has its own daily board. Records: `score`, `daily_score`.

## Layout

```
src/00_util.js    rng, maths, daily seed
src/01_sim.js     pure simulation (no three, no DOM): endless world gen, oxygen, jellies, predator AI, score
src/02_art.js     canvas-painted textures
src/03_audio.js   procedural WebAudio: bed, predator voice, breath, low-oxygen muffling, cues
src/04_render.js  three.js: endless scrolling backdrop, entity pools, predator, attack visuals, deaths
src/05_game.js    plethoraBit entry: input, HUD, results, persistence, local metrics, records
build.js          concatenates src/ into main.js (the uploaded entry)
```

```bash
node build.js
```

## Dev and tests

- `dev/index.html` is a local harness with a mocked `ctx`. Serve this folder and open it. It needs `dev/vendor/three.module.js` and the two font files, which are gitignored.
- `node dev/bots.js 40` plays eight archetypes headless (survivor, greedy, skilled, novice, miss-first, miss-two, last-gasp, farmer) and prints survival time, depth, score, air use, causes of death and dodges. `node dev/bots.js 1 <arch> <seed>` traces one run.
- `node dev/fairness.js 30 1500` runs two checks:
  - A static check of generated worlds: blocked bands, unreachable pockets, the longest gap between pockets, jellies over treasure, and items inside rock.
  - A perfect-information oracle that plans through the real jelly motion with the predator off. A jelly death here would mean the generator made something unavoidable.
- `node dev/deaths.js <arch> [n]` lists where and how an archetype dies.
- `node dev/shot.js <outdir>` takes headless phone screenshots: title, each zone, low oxygen, every attack's telegraph and execution, the result and the retry.
- `node dev/record.js <out.mp4> [seed1] [seed2]` records runs to video. The bot plays them through the real drag input.
