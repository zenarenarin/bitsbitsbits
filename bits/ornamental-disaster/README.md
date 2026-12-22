# Ornamental Disaster

A Plethora Bit (`plethora-bit@2`, matter-js 0.20.0, Canvas2D). Hang ornaments on a tree that really carries them. Bank before it doesn't.

## Rules

- **Branch stress** = sum of (weight × horizontal reach) ÷ that branch's own capacity. Over 100% it cracks, then snaps.
- **Balance**: the trunk stands in a sprung stand, so `lean = M / (spring − W·h)` and `comX = M / W + h·lean`. When `comX` leaves the feet, the tree goes over. Extra total weight makes every imbalance count for more, which is why an endless game ends.
- **Shake**: hanging something heavy, or something falling through a branch, adds a short-lived load. A branch already at 97% may not survive it.
- **Preview**: green and amber are promises. Red covers everything from 90% up and always looks the same, so 94% and 106% are yours to tell apart. Without that, an always-available bank and an exact preview would remove all risk.
- **Score is what hangs on the tree**: ornaments that fall take their points with them, and the multiplier follows how many are still up. Only a banked score is submitted.
- **Supply** is seeded and never deals an ornament with no spot that would hold. When not even a feather would, the run banks itself (+1000 if no branch was lost).

## Source

`src/00_config.js` holds every tuning number. `01_structure` (loads, stress, balance) and `02_rules` (score, supply) are pure. `03_bodies` is movement: Matter.js finds collisions and flies loose things, hooks are driven pendulums, branches and trunk are damped springs chasing the structural values. `04_audio`, `05_art`, `07_hud` only present. `06_game` is the run's state machine, `08_main` wires it to Plethora.

## Run and test

```sh
node build.js                       # src/ -> main.js
mkdir -p dev/vendor && curl -sS -o dev/vendor/matter.min.js https://libs.plethora.studio/matter-js/0.20.0/matter.min.js
python3 -m http.server 8765         # then open http://localhost:8765/dev/index.html
node dev/balance.js                 # bots of different temperament: run length and what greed pays
node dev/fuzz.js 60                 # whole runs with real physics: invariants, determinism, chain reactions
node dev/accept.js touch            # acceptance criteria with real pointer events (also: mouse, faults)
```
