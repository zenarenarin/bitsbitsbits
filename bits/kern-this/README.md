# KERN THIS — The City That Lost Its Spacing

A Plethora Studio Bit (`plethora-bit@2`, Canvas2D, no libraries). Pixel-art typography game: restore the optical spacing of signage in the Old Cinema District; each corrected pair relights the city.

## How it works
- **World** (`src/02_world.js`): painted as material+tone IDs, resolved into a dead and a restored palette. A light field from restored signs, lamps and windows picks the palette per pixel through a 4×4 Bayer threshold, so light spreads in deliberate dither steps. Parallax layers: sky, far skyline, mid (viaduct + train), main, foreground. The wet street reflects everything above the kerb.
- **Type** (`src/01_type.js`): glyphs rasterised from registry fonts (Bebas Neue, DM Serif Display + italic, Inter) to 1-bit masks at an exact cap height; each letter is positioned independently.
- **Reference spacing**: area-based optical model. Per row, each letter's white is how far its ink sits back from its edge, capped at depth D; the gap is chosen so mean white equals the stem-to-stem gap G. Pairs are kept from touching. Per-pair `curate` overrides exist in round data.
- **Signs** (`src/03_signs.js`): bulb-lit marquee cans, readerboard, vertical blade, lamp-matrix departure board, carved/gilded inscription, neon, painted billboard.
- **Rounds** (`src/04_rounds.js`): ten curated challenges, ending in a three-sign master round.
- **Scoring**: exact = 100, ±1 px = 80, ±2 px on large letters = 60; streak bonus; pace bonus in rounds 8–10. Record `score` (best per user). Continue Playing via `game.progress.main`.

## Run / test
```sh
node build.js
mkdir -p dev/vendor/fonts   # put the registry TTFs here (see dev/index.html)
python3 -m http.server 8766
node dev/play.js dev/out     # full playthrough incl. real drag on round 1
node dev/rounds.js dev/out 0,1,4,6
```
