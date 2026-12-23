# Sleigh Traffic Control

A route-planning Bit for Plethora (`plethora-bit@2`, Canvas 2D, no assets). Christmas Eve, and several sleighs want the same sky. Draw each one a route to its chimney, stagger the departures so that crossings stay safe, then dispatch them all.

## How it plays

1. **Plan.** Drag from a sleigh to the chimney with its mark. Lines are smoothed to what that sleigh can fly, go round roofs and spires by themselves, and can be rubbed out by drawing back over them. Set a departure of NOW to +4 seconds, undo, clear one route, or redraw it.
2. **Check.** Crossing lines are not collisions. Pale gold rings are safe crossings, amber dashes are close, a vermilion cross is a collision with its time. The schedule strip shows departures, arrivals, deadlines and conflicts; drag along it to scrub, or press play.
3. **Dispatch.** Watch. Once a round, North Star Hold stops one sleigh for 1.5 seconds: tap the control and then a sleigh, or just tap the sleigh.

A collision or an undelivered present costs one of three candles and the streak, and the same round starts again with your routes kept. Three lost candles end the night. A planning clock starts in round 3.

Keys: 1 to 5 select, `[` and `]` change the departure, Z undoes, Enter dispatches, H arms the hold.

| | Speed | Turning | Size | From |
|---|---|---|---|---|
| Standard | 60 | 24 | 9 | round 1 |
| Heavy | 46, slow to start | 46 | 12 | round 7 |
| Express | 94, tight deadline | 34 | 9 | round 9 |
| Nimble | 52 | 12 | 6.5 | round 11 |

Scoring: 100 a delivery, 50 more on time, up to 30 for a short route, 100 for the round, 20 for a close call, all times the streak (x1, 1.25, 1.5, 2, 2.5).

## Source

`src/` holds plain scripts, joined in name order into `main.js` by `node build.js`. Edit the sources, not `main.js`.

| File | Job |
|---|---|
| `00_util` `01_types` | Maths, sleigh types, constants |
| `02_town` | Street perspective, houses, spires, the clearance field |
| `03_route` | Path finding, drawing, smoothing, turn limits |
| `04_sim` | Movement, collisions, prediction |
| `05_score` `06_rounds` | Points; authored rounds 1 to 6, generated rounds, difficulty, solver |
| `07_paint` `08_sprites` | The painted town, reindeer and sleighs |
| `09_audio` `10_ui` `11_game` | Sound, controls, the game itself |

Prediction runs the same `stepFlight` as the live flight, so the two cannot disagree. A generated round is only used once the solver has found a full safe, on-time plan for it.

## Tests

- `node dev/test.js sim|routes|authored` and `node dev/test.js generated 1 25`: rules, routes, authored rounds, solvable generation.
- `node dev/play.js <outdir> [first crash edit late rough sizes sloppy pace]`: plays the built Bit in Chromium with real touch events and saves screenshots.
- `dev/index.html` is a small stand-in for the Plethora runtime (`?legacy`, `?desk`, `?offline`). It needs the two fonts in `dev/vendor/` (git-ignored): `bebas-neue` 400 and `dm-serif-display` 400 and 400 italic, from `https://libs.plethora.studio/fonts/<name>/1.0.0/<file>.ttf`, saved as `<name>_1.0.0_<file>.ttf`.

## How it looks

A Christmas town at night, painted in flat fields of colour with a dry brush. The street is lit from within: houses near the viewer are dark and frame the sky, the far end is warm, and one lit tree marks the centre. The snowbank in the foreground carries the flight schedule and the controls.

- `07_paint.js` paints the town once per round. Solid buildings stay inside the outlines in `02_town.js`, which are also what sleighs hit; distant roofs, spires and firs are scenery.
- `08_sprites.js` draws the teams, `10_ui.js` the interface, and the second half of `11_game.js` the routes, warnings, schedule and particles.
- Two typefaces: Bebas Neue for words, DM Serif Display for figures. Figures sit in cells of one width.
- `00` to `06` hold the rules and never draw.
