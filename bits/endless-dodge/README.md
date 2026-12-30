# Endless Dodge

An endless obstacle-avoidance Bit for Plethora (`plethora-bit@2`, three.js 0.164.1). You hold a point of light under your finger while slabs, bars, rotors and irises come down a square tunnel. One touch ends the run. The score is the distance survived.

## Layout

| File | Responsibility |
|---|---|
| `src/scene.ts` | Camera, tunnel, obstacle rendering, light, bloom, quality tiers |
| `src/player.ts` | Touch mapping, the point and its trail |
| `src/obstacles.ts` | The 13 obstacle patterns and how they move |
| `src/spawner.ts` | Endless sequencing and the fairness check |
| `src/collision.ts` | Sphere against oriented box, swept over each frame |
| `src/progression.ts` | Score, best, stages |
| `src/game.ts` | Game state and the frame |
| `src/ui.ts`, `src/audio.ts` | Interface, music and stings |
| `src/config.ts` | World dimensions, defaults, difficulty curve |

The Plethora runtime loads one JavaScript file and has no React in its library registry, so the sources are plain TypeScript modules bundled by esbuild into `main.js`. Edit `src/`, not `main.js`.

## Rules worth knowing

- **The point is where the finger is.** The camera follows sideways because the tunnel is 1.5 screens wide at the player, as in the reference. The finger is mapped through the camera of the same frame, so the point does not drift from it.
- **Obstacle pose depends only on the distance left.** Rendering, collision and the fairness check all read the same function.
- **Every gate is checked before it is placed.** From every safe position in the previous gate there must be a safe position in the next one within reach of a hand moving 22 units/s after a 0.3 s reaction. Rejected candidates are redrawn.
- **Standing still fails.** The generator prefers gates that close off whichever spots have stayed safe so far.
- **Difficulty** rises towards a limit. Speed goes from 18 towards 34 units/s and openings from 3.9 towards 2.3 units. New patterns join up to stage 6.
- **Stages** have 8 + n gates. Clearing one shows a line of text and a short breather; the run never stops.

The main values are exposed as Plethora tuning knobs in `plethora.json`.

## Develop

```sh
npm install
npm run build
mkdir -p dev/vendor
curl -sSo dev/vendor/three.module.js https://libs.plethora.studio/three/0.164.1/three.module.js
curl -sSo dev/vendor/font.woff2 https://libs.plethora.studio/fonts/space-grotesk/1.0.0/variable.ttf
node dev/serve.mjs            # http://127.0.0.1:8765/dev/index.html
```

```sh
npm test                      # types, collision, generation, speed-limited bot
npm run e2e                   # real touch input in Chromium (needs playwright)
node dev/shots.mjs <outdir> "" <from> <step> <count>   # autopilot screenshots
```
