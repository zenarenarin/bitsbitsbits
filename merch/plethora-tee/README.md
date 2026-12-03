# Plethora T-shirt back graphic

**Final:** Warrior 01 and Warrior 02 colour identities from study A (Relic) on the scenery system from study C (art print). Files are in `final/`.

**Separation rule:** Peacock Teal is reserved for Warrior 02 and never appears in the scenery. His shadows are plum, never petrol, and the stage under him is petrol. The scenery's shaded sides are petrol or bare garment, so the architecture recedes behind both warriors. Both warriors carry a slightly wider knockout contour where they overlap scenery.
Earlier work: `colour-studies/` holds the three direction studies and the colour map. `archive/v1-arcade-relic/` holds the first 6-ink pass.

## Final deliverables (`final/`)
| File | What it is |
|---|---|
| `plethora-tee_master.svg` | Editable layered master. 12 × 17.99 in. Includes a hidden white-underbase layer |
| `plethora-tee_master_AI-compatible.pdf` | Vector PDF. Opens in Illustrator |
| `plethora-tee_transparent_4096.png` | High-res preview. Outlines drawn dark for viewing |
| `plethora-tee_print-on-black.svg` / `_4096.png` | Artwork on the black garment |
| `plethora-tee_linework.svg` / `_2048.png` | Vector linework only |
| `separations/` + `plethora-tee_separations-sheet.png` | Film positives: white underbase + 9 inks, numbered in print order |
| `plethora-tee_swatches.png` | Inks with HEX, RGB, coverage and usage |

## Print spec
- 9 spot inks, printed light to dark: Aged Parchment #E8D9BD, Warm Stone #C2AD88, Antique Brass #B38B4D, Dusty Blue #6C838A, Oxidised Vermilion #B5452F, Peacock Teal #24847C, Smoked Plum #523F4B, Deep Rust #74332A, Midnight Petrol #173A3F.
- White underbase, choked 0.5 source px.
- **Outlines are a garment knockout.** No black ink is printed; the shirt forms the linework.
- Trapping: each ink spreads 0.5 source px under any darker adjacent ink. Nothing spreads into the outlines.

## Variant: mono scenery (`final-mono-scenery/`)
The warriors keep their colour, and all the scenery is re-inked in five neutral greys. The geometry, traps and knockouts are the same as the colour master. Only the fills and keylines in sublayers 03–07 are recoloured. Built by `pipeline/mono_scenery.py`.
- Grey ramp (CIE L*): Pale Ash #AEAEAE (71), Ash Grey #8B8B8B (58), Pewter #6D6D6D (46), Slate Grey #525252 (35), Charcoal #3B3B3B (25). It is capped below Aged Parchment, so the warriors stay the brightest thing on the shirt.
- Mapping: P→Pale Ash, S→Ash Grey, B/Y/R→Pewter, M→Slate Grey, U/D→Charcoal. Each isometric face triple keeps three distinct values.
- 14 inks + underbase (see `plethora-tee_mono-scenery_swatches.png` and `separations/`). For a lower screen count, print this one DTG.
- Warriors scaled to 106% (`pipeline/scale_warriors.py`, then `final_vector.py` / `final_assemble.py` / `mono_scenery.py`). Warrior 01 is anchored left of its torso so its ribbons stay on the canvas. Warrior 02 is anchored on the floor between its feet so it stays planted, and its front sandal (which had been grouped with the floor) is re-attached. The scenery is re-cut around the larger silhouettes. Vacated areas extend only large scenery surfaces; small islands become shirt black. The colour master in `final/` is still at 100%.
- Mockups: `mockups/plethora-tee_mono-scenery_back-mockup_14in.png` and `mockups/plethora-tee_colour-vs-mono-scenery_14in.png`.

## Layers (master SVG)
- `08 Ink fills` sits under `09 Outlines`. Each has sublayers 01 Warrior 01 (locked), 02 Warrior 02 (locked), 03 Architecture, 04 Gaming elements, 05 Chess, 06 Leaderboard/screens and 07 Decorative.
- Each sublayer holds one compound path per ink.
- `10 White underbase` is hidden.

## Pipeline (`pipeline/`)
v1: `step1 → align → features → colourise → build_colour → trace → assemble`.
Final: `colourise → build_colour → roles → final_render → final_vector → final_assemble`.
- `roles.py` assigns a material role to every region.
- `final_inks.py` maps each role to a base ink and a form-shadow ink. Retune colours there.
- `zones.json` holds the art-direction overrides.
