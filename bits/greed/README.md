# GREED

*Hold to dive. Let go to escape.*

A one-finger push-your-luck dive Plethora Bit (three.js, `plethora-bit@2`).

## The loop

1. **Safe pocket.** An air dome in the rock. Oxygen refills, your haul is banked, and the predator cannot attack you here.
2. **Dive.** Hold anywhere to dive. Drag to steer. Touch treasure to collect it. Oxygen drains.
3. **Greed.** Treasure formations get richer the deeper you go, and so does the predator's interest.
4. **Escape.** Let go and the diver rises to the pocket it left. The predator pursues. You can still steer.
5. **Bank or lose.** Reach the pocket and the haul is banked, the tank refills and the next dive starts from a new pocket deeper down. If you are caught, run out of air or touch a death jelly, the unbanked haul is lost and the banked total is your score. Tap to dive again.

A dive lasts about 10–25 s and a full cycle about 20–40 s. Something happens every 1–3 s.

## Systems

- **Oxygen.** A full tank lasts 40 s. Treasure gives no air. Vents restore 20% and then go dark for 15 s. A notch on the O2 line marks the air it costs to get home. Every formation must leave enough air to return before it spawns. At zero you get a 2 s gasp, which only a real refill clears.
- **Formations.** Safe cluster, split choice, dangerous relic, deep reward, greed chain and monster bait. Two dives in a row never open with the same pattern. Pearls are worth 10–20, relics 50–100 and abyssal pieces 150–300, with moderate depth scaling.
- **Jellies.** Ordinary jellies shock: brief loss of control, −22% O2, the streak resets, and the predator gets an opening. Below 600 m a rare, red *death jelly* kills. Hitbox and drawing share one definition (`JELLY` in `01_sim.js`). Jellies never spawn on the diver or close the route home.
- **Predator.**
  - It guards bait, stalks and intercepts. It learns your habits but never your future input.
  - Its attacks are LUNGE, SWEEP (from 150 m) and SUCTION (from 450 m). Each has anticipation, a telegraph, execution and recovery, and each can be dodged by steering.
  - It pursues during an escape.
  - STEAL is telegraphed by a ring and takes 30% of the unbanked haul unless you dodge or get home first.
  - Hidden interest grows with haul, last value, depth, time, rare pieces and encounters.
  - It never attacks at the pocket mouth and never uses the same attack three times in a row.
- **Combo.** 3 in a row pays ×1.5 and 5 in a row pays ×2, within a 3.2 s window. A genuine dodge keeps the streak and pays a near-miss bonus. A shock resets it.
- **Depth bands.** Shallow, twilight, midnight, abyss and hadal. Each band adds one difficulty variable.
- **HUD.** Unbanked haul and O2 only. The banked total appears in the pocket.
- **Records.** `banked` / `daily_banked` (Today's Abyss uses a seed from the UTC date). The old endless records stay in the manifest.

## Layout

```
src/00_util.js    rng, maths, daily seed
src/01_sim.js     pure simulation: world gen, checkpoints, formations, oxygen, jellies, predator, banking
src/02_art.js     canvas-painted textures
src/03_audio.js   procedural WebAudio
src/04_render.js  three.js: scrolling world, domes, vents, entity pools, predator and attack visuals
src/05_game.js    plethoraBit entry: hold/release input, HUD, results, persistence, records
build.js          concatenates src/ into main.js (the uploaded entry)
```

```bash
node build.js
```

## Dev and tests

- `dev/index.html`: local harness with a mocked `ctx`. It needs `dev/vendor/three.module.js` and fonts, which are gitignored.
- `node dev/scenarios.js`: the 14 mandatory scenarios plus global checks: teleporting, attack loops, attacks outside dive or escape, duplicate collect or bank, O2 over max, escape interactions and pacing gaps.
- `node dev/fairness.js 20`: static world checks: blocked bands, treasure in rock or jellies, bad vents, dirty checkpoints and unaffordable formations.
- `node dev/bots.js 40`: plays the archetypes headless (survivor, skilled, greedy, novice, noVents, lastGasp, farmer, never, still).
- `node dev/deaths.js <arch> [n]`: death causes by attack type and state.
- `node dev/record.js <out.mp4> [seeds…]`: records bot runs through real mouse hold and release. Optional settings: `SHOTS=<dir>` for snapshots, `RUNS=skilled:90,novice:60`, `DPR=1`.
