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
- 9 spot inks, printed light to dark: Aged Parchment #E8D9BD, Warm Stone #C2AD88, Antique Brass #B38B4D, Dusty Blue #6C838A, Oxidised Vermilion #B5452F, Peacock Teal #2E6664, Smoked Plum #523F4B, Deep Rust #74332A, Midnight Petrol #173A3F.
- White underbase, choked 0.5 source px.
- **Outlines are a garment knockout.** No black ink is printed; the shirt forms the linework.
- Trapping: each ink spreads 0.5 source px under any darker adjacent ink. Nothing spreads into the outlines.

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
