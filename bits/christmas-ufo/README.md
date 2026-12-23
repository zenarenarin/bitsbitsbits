# Christmas UFO

An endless one-touch arcade Bit for Plethora (`plethora-bit@2`, no dependencies), drawn as a vintage Christmas screenprint. Lift reindeer into the saucer; leave the snowmen on the ground.

| | |
|---|---|
| Touch | Hold anywhere: the UFO goes there and opens its beam. Drag to steer, let go to shut the beam |
| Mouse | Move to steer, hold to beam |
| Keyboard | ←/→ or A/D to steer, hold Space to beam |

A reindeer is worth 10. A snowman held in the beam for about half a second breaks and costs a life; let go sooner and it drops back unharmed. Three mistakes end the run. The crowd, the UFO and the beam all speed up steadily as the run goes on. A reindeer that walks past costs nothing.

## Where these rules come from

The redesign brief describes an existing game whose source was not available, so `src/00_rules.js` is a new implementation of the mechanics the brief names. It contains no drawing. To use the original mechanics, replace that file and keep the same state shape (`ufo`, `beam`, `herd`) and events (`caught`, `wrong`, `over`).

## Source

- `src/00_rules.js`: rules, pacing and spawning.
- `src/01_ink.js`: the palette and the print tools: hand-cut edges, ink wear, paper flecks.
- `src/02_prints.js`: UFO, beam, reindeer, snowman, shards, hearts and landscape. Everything is printed once per screen size; play only moves finished sheets.
- `src/03_game.js`: layout, states, feedback, score, lives and input.

Characters use an ivory under-plate, slightly off register, below a dark key plate. The ivory rim shows them against the night and disappears inside the beam, leaving the dark print.

`main.js` is generated: edit `src/` and run `node build.js`.

## Test

```sh
node dev/test_rules.js                          # rules, fairness, pacing
npx -y @plethora-studio/bit-preview .           # Plethora's upload check and preview
python3 -m http.server 8765                     # then open /dev/index.html
```
