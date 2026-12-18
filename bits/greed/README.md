# GREED

*Hold to dive. Let go to escape.*

GREED is an endless, one-finger, push-your-luck dive. It's a Plethora Bit built with three.js on `plethora-bit@2`.

## The loop

1. **Safe pocket.** You start at your checkpoint, an air pocket in the shaft.
2. **Dive.** Hold to descend and drag to steer. You collect treasure by touching it. Oxygen drains.
3. **Greed.** Valuable pieces draw the predator's interest. So does the time you spend down there.
4. **Checkpoints.** A pocket you reach on the way down becomes your new checkpoint:
   - your air refills;
   - the haul is still unbanked and still at risk.
5. **Escape.** Let go and you rise to your deepest checkpoint while the predator gives chase. You can still steer.
6. **Bank.** Reaching the pocket banks the haul with a short breakdown. The next dive starts from the same checkpoint.
7. **Lose a dive.** Caught, out of air, or stung by a death jelly:
   - you lose the unbanked haul and one of 3 lives;
   - you keep the banked score, the checkpoint and everything you collected.
8. **End.** The third lost dive ends the expedition. Its banked total is the score.

A successful retreat never resets anything. The game returns to the surface only when you start a new expedition: after one ends, or by tapping NEW EXPEDITION twice on the title.

## Scoring

The banked score adds up five parts, and the breakdown after each bank shows every one of them:

- **Treasure:** the base value of what you took.
  - Pearls are worth 10–20, relics 50–100 and abyssal pieces 150–300.
  - Values are fixed by the world seed.
- **Depth:** a transparent zone multiplier on each piece: Shallow ×1, Twilight ×1.25, Midnight ×1.5, Abyss ×2, Hadal ×2.5.
- **Combo:** consecutive pieces within 3.2 s.
  - The multiplier is ×1.5 from the 3rd piece, ×2 from the 5th, ×2.5 from the 10th and ×3 (the cap) from the 15th.
  - A jelly shock or a steal breaks it. A dodge keeps it alive.
- **Skill:** fixed bonuses, each scaled by depth:
  - precision: taking a piece right beside a hazard;
  - genuine dodges and near misses;
  - completing a whole greed chain;
  - taking a piece during the predator's recovery window.
- **Escape:** a share of the haul you bring home:
  - clean (no shock or steal on the way up): +10%;
  - chased home through an attack: +15%;
  - carried past a pocket: +10% each, up to +30%.

Nothing is random: no bonus comes from chance, and the predator never adds or removes banked points.

## Systems

- **Checkpoints.** The pockets sit at fixed depths. Each gap is longer than the last (26 units at first, then 8 more per gap, up to 88), and every gap of 44 units or more holds an air vent. Even the longest gap, dived and escaped in full, fits the 40 s tank with 4 s to spare.
- **Oxygen.**
  - Treasure gives no air. Vents give back 20% and then go dark for 15 s. Pockets refill the tank.
  - A notch on the gauge shows what the way home costs.
  - A warning sounds when it is time to turn back.
  - At zero you get a 3 s emergency window, and only real air clears it.
- **Formations.** Each one is built as a choice:
  - safe cluster, split choice, dangerous relic, greed chain, deep reward and monster bait;
  - hidden cache: tucked under a ledge, it stays a glint until you come close;
  - vent.
  - The same pattern never appears twice in a row.
- **Rare troves.** After 3–5 qualifying cycles (the number is seeded) a trove is placed in water you have not reached yet. You still have to go and take it.
- **Jellies.**
  - Ordinary jellies shock you: a moment without control, −22% air, the combo broken, and an opening for the predator.
  - Below 600 m a rare red death jelly kills.
  - Hitboxes match the art. No jelly ever blocks every lane.
- **Predator.**
  - **Behaviours:** it guards bait, stalks and intercepts, and pursues you on the way up.
  - **Attacks:** lunge, sweep (below 150 m), suction (below 450 m) and snatch. Each runs anticipation, a telegraph, execution and recovery, and each can be dodged.
  - **Depth:** in the deep, telegraphs get shorter (never under 0.5 s) and recoveries shorter too.
  - **Frenzy:** carry a haul past two pockets, or stay down longer than 50 s, and it chains its attacks.
  - **Pocket mouths:** it never strikes there.
- **Persistence.**
  - Each mode keeps one expedition in progress:
    - banked score and checkpoint;
    - lives;
    - the ids of every piece collected;
    - the troves placed so far.
  - It is saved at every checkpoint, bank and death, and restored exactly from the world seed.
  - A lifetime profile keeps the best score, the deepest checkpoint, totals, the longest clean-escape streak, discoveries and zone milestones.
- **Records.** `banked` holds the best expedition. `daily_banked` holds Today's Abyss, which uses one seed per UTC day. The score is submitted once, when an expedition ends or is abandoned.

## Layout

```
src/00_util.js        rng, maths, daily seed
src/01_config.js      every tuning number; zones, states, jelly geometry
src/02_world.js       WorldGenerator: pockets, rock, jellies, TreasureManager formations, vents, troves (deterministic per seed)
src/03_expedition.js  expedition data (persistent, validated on restore), ScoreManager ledger, per-dive data
src/04_monster.js     MonsterAI and MonsterAttackController
src/05_sim.js         GameStateManager: dive/escape, CheckpointManager, Oxygen, collisions, combo and skill scoring
src/06_art.js         canvas-painted textures
src/07_audio.js       procedural WebAudio
src/08_render.js      three.js: scrolling world, pockets, entity pools, predator and attack visuals
src/09_game.js        plethoraBit entry: input, HUD, PersistenceManager, title/down/results, records
build.js              concatenates src/ into main.js (the uploaded entry)
```

```bash
node build.js
```

## Dev and tests

- `node dev/scenarios.js`: the mandatory tests A–G, plus mechanics and global checks.
  - **A** retreat persistence; **B** death; **C** treasure farming and save round-trip; **D** mastery and determinism; **E** oxygen; **F** monster; **G** long-term progression.
  - **Mechanics:** the rare schedule, scoring transparency, input rules, farming rates, and clear pockets.
  - **Global checks:** no teleporting, no attack loops, no duplicate collects or banks, O2 never above the tank, escape interactions, and pacing gaps.
- `node dev/fairness.js 20`: static checks on generated worlds:
  - blocked lanes;
  - treasure inside rock or a jellyfish's reach;
  - bad vents and dirty pockets;
  - pieces whose round trip does not fit the tank.
- `node dev/bots.js 12`: plays the archetypes headless: skilled, human, humanGreedy, survivor, greedy, novice, noVents, lastGasp, farmer, never and still.
- `node dev/deaths.js <arch> [n]`: death causes by attack and state.
- `node dev/record.js <out.mp4> [seed]`: records a bot expedition through real mouse hold and release.
  - `SHOTS=<dir>` saves snapshots.
  - `RUNS=human:110` sets the bot and the length.
  - `DPR=1` is faster.
- `dev/index.html`: local harness with a mocked `ctx`. Its storage lives in localStorage, so reloads resume. It needs `dev/vendor/` (gitignored).
