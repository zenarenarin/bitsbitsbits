# Plethora T-shirt back graphic: Arcade Relic

Vector production of the approved final line drawing (`source/final-line-drawing.webp`).
The colour reference was used only for colour direction. All geometry comes from the line drawing.

## Deliverables (`deliverables/`)
| File | What it is |
|---|---|
| `plethora-tee_master.svg` | Editable layered master. Transparent, 12 × 17.99 in |
| `plethora-tee_master_AI-compatible.pdf` | Vector PDF. Opens in Illustrator |
| `plethora-tee_transparent_4096.png` | High-res transparent preview |
| `plethora-tee_print-on-black.svg` / `_4096.png` | Artwork on black garment (the garment layer is locked and marked DO NOT PRINT) |
| `plethora-tee_linework.svg` / `_2048.png` | Vector linework only, no colour |
| `plethora-tee_separations-sheet.png` + `../separations/` | One film-positive SVG/PNG per ink |
| `plethora-tee_swatches.svg` / `.png` | Ink swatches with HEX, RGB and coverage |

## Inks (6, outline included)
Deep Petrol #092E2B · Aged Ivory #F2DFC0 · Vermilion #E65332 · Jade Green #397D68 · Antique Mustard #D9A83E · Ink Black #171817.
Unfilled areas are the garment.

## Layer structure (master SVG)
`08 Colour fills` sits under `09 Outlines`. Each contains the same sublayers:
01 Warrior 01 (locked) · 02 Warrior 02 (locked) · 03 Primary architecture · 04 Secondary gaming elements · 05 Chess · 06 Leaderboard and screens · 07 Decorative details.
Each sublayer holds one compound Bézier path per ink. Fills stop under the centre of each outline, which gives a built-in trap.

## Pipeline (`pipeline/`, run in order next to the two source images)
`step1.py` → `align.py` → `features.py` → `colourise.py` → `build_colour.py` → `trace.py` → `assemble.py`.
Needs potrace and rsvg-convert. Art-direction overrides (warrior hulls, zones, forced colours) live in `zones.json`.
