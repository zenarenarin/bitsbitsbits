# REPEAT AFTER ME

An illustrated memory game Bit for Plethora (`plethora-bit@2`, three.js 0.164.1). A pond at dusk, printed like a natural-history poster. Five subjects act one at a time: the frog hops to the next pad and back, the firefly flashes twice, the heron turns its head and lowers its beak, the dragonfly loops off its leaf and returns, and the water lily opens over a ripple. Then the player taps the illustration itself, in the same order.

## Play
- Level 1 is 3 actions, then one more each level. A fresh sequence each round. Up to 5 actions every subject appears at most once; after that no subject acts twice in a row and no pair alternates A B A B.
- The demonstration speeds up and its gaps shorten with level; from level 6 the gaps vary.
- Score: 100 per action, +50 for each earlier consecutive round, and up to +30% for quick repetition. A wrong tap ends the run; the right subject is then shown.
- Taps made while an action is still resolving are queued, never dropped.

## Code
- `src/01_logic.js`: states (INTRO, OBSERVING, PLAYER_TURN, CORRECT_FEEDBACK, WRONG_INPUT, ROUND_COMPLETE, GAME_OVER), sequence generation, tempo, scoring. No rendering.
- `src/02_art.js`: layout and procedural screen-print painters (no packaged images).
- `src/03_scene.js`: orthographic three.js scene, water and grain shaders, the five subjects.
- `src/04_audio.js`: procedural pond ambience and voices, one pentatonic pitch per subject.
- `src/05_ui.js`, `src/06_main.js`: typography and the director.

## Run and test
```sh
node build.js
mkdir -p dev/vendor && curl -sS -o dev/vendor/three.module.js https://libs.plethora.studio/three/0.164.1/three.module.js
node dev/shoot.js <outdir> [w h]   # title, demo, round, wrong, result screenshots
node dev/frames.js <outdir>        # each subject's action at six moments
node dev/long.js                   # six rounds through the real input path, failure, replay
```
