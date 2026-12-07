# KERN THIS

*Some spaces just feel wrong.* A Plethora Bit (`plethora-bit@2`) about optical kerning. Each round shows a word with one or more deliberately mis-spaced letter pairs. Tap a gap, drag it until the word sits right, then press CHECK.

## Modes

- **Fix the Word**: a 12-round campaign through seven levels. 1 The Obvious, 2 The Pairs, 3 Multiple Errors, 4 Optical Challenge (every pair starts with the same ink-to-ink gap), 5 Type Variation, 6 Speed Round (20 s per word), 7 Master Typographer (a full specimen composition). Its score goes to the `score` leaderboard.
- **Which Looks Better?**: 8 quick A/B rounds. The flaw gets smaller each round, and each answer explains which pair was wrong and why.
- **Perfect Specimen**: 3 compositions, each with a headline, a secondary line and a caption. Unlocks when Fix the Word reaches Level 5.

## Kerning engine

- Each glyph is its own SVG `<text>`. Its x position is the measured advance width of the glyph before it plus the kern value for that pair. Values are in em, and 1 unit = 1/1000 em.
- When the fonts load, every glyph is drawn once to a hidden canvas to record its left and right ink profile row by row.
- The **optical reference** for a pair comes from the white space between the two profiles across the rows both glyphs share. That space is capped at a depth (`DEPTH`), so open pockets count for less. Each pair's area is then matched to the face's own `HH` space, or `nn` for lowercase. That is the model's value.
- The final reference blends the model's value with the typeface's own kern table: 55% optical, 45% font. A `CURATE` table holds per-face corrections and is currently empty. The result is rounded to 1 unit and clamped so letters never touch.
- Designed errors (`BANK`, `SPECIMENS`) are applied to the reference and validated by `sanitizeError`. They never cause a collision, never land on the reference, and flip direction if there isn't enough room to tighten.
- Scoring per pair uses the distance from the reference in units, divided by the level's tolerance: ≤12 scores 100, ≤24 scores 80, ≤40 scores 60, and anything further falls off from 40 to 0. A pair that started correct and was then broken also counts against you.

States: `INTRO → OBSERVE → SELECT_PAIR ⇄ ADJUST → SUBMIT → FEEDBACK → ROUND_COMPLETE → … → GAME_OVER`. CHECK only works in `SELECT_PAIR` and `ADJUST`.

## Run locally

Serve this folder and open `dev/index.html`. The harness stubs the runtime and loads the fonts from `dev/fonts/`.

```sh
mkdir -p dev/fonts && cd dev/fonts && for p in space-grotesk/1.0.0/variable bebas-neue/1.0.0/400 dm-serif-display/1.0.0/400 inter/1.0.0/400 inter/1.0.0/600 inter/1.0.0/700 space-mono/1.0.0/400; do mkdir -p $(dirname $p); curl -sS -o $p.ttf https://libs.plethora.studio/fonts/$p.ttf; done; cd ../..
python3 -m http.server 8777
```

- `node dev/sheet.js out.png`: contact sheet of every challenge, showing the reference in black and the starting state in red, with the per-pair numbers.
- `node dev/play.js outdir`: drives every mode with real taps and drags and takes screenshots.
- `node dev/shot.js outdir`: the intro and the first round.
