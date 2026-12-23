# Santa's Last Delivery

An endless pixel-art arcade Bit for Plethora (`plethora-bit@2`, no dependencies). Presents fall from a formation of Christmas trees. Slide the sleigh to catch them; three misses end the run.

| | |
|---|---|
| Move | Drag anywhere (the sleigh sits under your finger), or ←/→ or A/D |
| Pause, resume | Pause icon, P or Esc; tap, Enter or Space to resume |
| Sound | Speaker icon on the title, pause and result screens, or M |

Red is worth 10. Blue is worth 25 and falls 25% faster. Gold is worth 50 and is rare. The gold rim of the sleigh is the catching area; the reindeer do not catch.

## How it works

- `src/00_art.js`: palette, sprites and font. Everything is blitted into one low-resolution framebuffer shown at a whole number of device pixels per art pixel, so all art shares one density and nothing can blur.
- `src/01_sim.js`: the rules, with no drawing or sound. Runs at a fixed 120 Hz.
  - Presents are planned in landing order. The next landing is never sooner than the previous one plus `|dx| / reach`, and `reach` stays below keyboard speed, so every wave has a perfect route however late it is.
  - Fall time, gap and reach tighten with `k = n / (n + 5)`, so each wave is strictly harder than the last.
  - Fall speed scales with the height of the field, so fall times match across screens.
- `src/02_audio.js`: a three-voice chip band playing public-domain carols. *Jingle Bells* and *Deck the Halls* alternate and speed up with the waves, *Carol of the Bells* plays on the last life, and *Silent Night* plays on the result screen.
- `src/03_game.js`: layout, input, drawing and the title, play, pause and result flow.

`main.js` is generated: edit `src/` and run `node build.js`.

## Tests

```sh
node dev/test_sim.js            # rules, fairness over 40 waves x 75 runs, collision edges, step-rate independence
node dev/balance.js             # how long simulated players of different skill last
node dev/play.js [folder]       # Chromium with real touch and keyboard events; optional screenshots
npx -y @plethora-studio/bit-preview .   # Plethora's own upload check and preview
```
