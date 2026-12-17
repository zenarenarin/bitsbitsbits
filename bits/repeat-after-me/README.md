# REPEAT AFTER ME

An illustrated memory game Bit for Plethora (`plethora-bit@2`, three.js 0.164.1). A pond at dusk, printed like a natural-history poster. Five subjects act one at a time: the frog hops to the next pad and back, the firefly flashes twice, the heron turns its head and lowers its beak, the dragonfly loops off its leaf and returns, and the water lily opens over a ripple. Then the player taps the illustration itself, in the same order.

## Play
- Level 1 is 3 actions, then one more each level. A fresh sequence each round. Up to 5 actions every subject appears at most once; after that no pair alternates A B A B.
- Difficulty climbs gradually, and each new demand is announced on the round it arrives (`difficultyFor` in `src/01_logic.js`; `node dev/curve.js` prints the table):
  - L1-3: learn the pond at a comfortable pace.
  - L4 QUICKER: the demonstration speeds up (1.0x to 1.8x by L15) and its gaps shorten (600 to 140 ms).
  - L5 ON THE CLOCK: a patience limit before each tap, 6.5 s shrinking to 2.4 s by L14, shown as a draining line. Running out ends the run (TOO SLOW).
  - L7 DOUBLES: a subject may act twice in a row (never three times), 12% rising to 32%.
  - L10 OFF THE BEAT: the rests between actions vary, more each level.
  - L13 FULL FLIGHT: everything near its limit.
- Score: 100 per action, +50 for each earlier consecutive round, and up to +30% for quick repetition. A wrong tap ends the run; the right subject is then shown.
- Taps made while an action is still resolving are queued, never dropped.

## Code
- `src/01_logic.js`: states (INTRO, OBSERVING, PLAYER_TURN, CORRECT_FEEDBACK, WRONG_INPUT, ROUND_COMPLETE, GAME_OVER), sequence generation, tempo, scoring. No rendering.
- `src/02_art.js`: layout and procedural screen-print painters (no packaged images).
- `src/03_scene.js`: orthographic three.js scene, water and grain shaders, the five subjects.
- `src/04_audio.js`: procedural pond ambience and voices, one pentatonic pitch per subject, and a generative song. The song runs in 8-bar sections: each draws a new progression, a two-bar hook and its answer, arp, bass and drum patterns, a lead timbre, and sometimes a new key (D, G or A major, which all contain the subjects' pitches). Tempo (92 to 132 BPM) and layers grow with the level. It thins to pad, bass and pulse while the sequence is shown, comes back in full on the player's turn, and turns over to a new section after each cleared round.
- `src/05_ui.js`, `src/06_main.js`: typography and the director.

## Run and test
```sh
node build.js
mkdir -p dev/vendor && curl -sS -o dev/vendor/three.module.js https://libs.plethora.studio/three/0.164.1/three.module.js
node dev/shoot.js <outdir> [w h]   # title, demo, round, wrong, result screenshots
node dev/frames.js <outdir>        # each subject's action at six moments
node dev/long.js                   # six rounds through the real input path, failure, replay
node dev/hard.js [png]             # level 7: doubles, the patience bar, TOO SLOW
node dev/curve.js                  # difficulty table and sequence rules at every level
node dev/music.js out.wav [secs]   # renders the sound engine offline through a scripted run
```
