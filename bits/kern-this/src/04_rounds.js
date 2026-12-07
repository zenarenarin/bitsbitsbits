// ---------- CHAPTER I: THE OLD CINEMA DISTRICT — ten curated challenges ----------
// errors: { pairIndex: pixels } (+ too loose, − too tight) applied to the
// optical reference. curate: per-pair corrections to the model where the eye
// disagrees with the arithmetic. Pair i sits between letters i and i+1.
const ROUNDS = [
  { // 1: one obvious error
    cue: 'Something feels wrong.',
    signs: [{ id: 'crown', words: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198, errors: { 4: 9 } }] }],
  },
  { // 2: subtler
    cue: 'The readerboard has drifted too.',
    signs: [{ id: 'reader', caption: 'NOW SHOWING', words: [{ text: 'PALACE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 2: 4 } }] }],
  },
  { // 3: two pairs in one word
    cue: 'Two gaps are off in this one.',
    signs: [{ id: 'reader', caption: 'TONIGHT', words: [{ text: 'VOYAGE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 0: 4, 3: -3 } }] }],
  },
  { // 4: a different face, lower case
    cue: 'Neon has its own rhythm.',
    signs: [{ id: 'neon', words: [{ text: 'Records', font: 'italic', H: 16, cx: 307, base: 372, errors: { 3: 4 } }] }],
  },
  { // 5: vertical
    cue: 'Read it top to bottom. Drag up and down.',
    signs: [{ id: 'blade', words: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true, errors: { 1: 6 } }] }],
  },
  { // 6: several pairs, different corrections
    cue: 'Some gaps want opening, some closing.',
    signs: [{ id: 'reader', caption: 'LATE SHOW', words: [{ text: 'AVALON', font: 'serif', H: 14, cx: 192, base: 367, errors: { 0: 5, 3: 3, 4: -2 } }] }],
  },
  { // 7: departure board — find the broken destination
    cue: 'One destination is wrong. Find it.',
    signs: [{
      id: 'board', rows: [{ time: '21:40', plat: '2' }, { time: '21:52', plat: '4' }, { time: '22:05', plat: '1' }],
      words: [
        { text: 'LANTERN', font: 'grotesk', H: 9, left: 32, base: 293 },
        { text: 'WAVERLY', font: 'grotesk', H: 9, left: 32, base: 308, errors: { 0: 3, 5: -2 } },
        { text: 'ASHFORD', font: 'grotesk', H: 9, left: 32, base: 323 },
      ],
    }],
  },
  { // 8: subtle optical differences
    cue: 'Subtle now. Look at the white, not the letters.',
    speed: true,
    signs: [{ id: 'carve', words: [{ text: 'CENTRAL', font: 'serif', H: 12, cx: 78, base: 349, errors: { 0: -2, 4: 2, 5: 2 } }] }],
  },
  { // 9: a larger composition
    cue: 'Two lines. Every pair counts.',
    speed: true,
    signs: [{ id: 'bill', words: [
      { text: 'STAY', font: 'serif', H: 18, cx: 305, base: 98, errors: { 0: 3, 2: -3 } },
      { text: 'AWAKE', font: 'serif', H: 18, cx: 305, base: 124, errors: { 0: 4, 3: 3 } },
    ] }],
  },
  { // 10: master — the whole facade loses its rhythm at once
    cue: 'The whole facade slipped. Restore all of it.',
    speed: true, master: true,
    signs: [
      { id: 'crown', words: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198, errors: { 1: 4, 3: -3 } }] },
      { id: 'reader', caption: 'FINAL SHOW', words: [{ text: 'FINALE', font: 'serif', H: 14, cx: 192, base: 367, errors: { 2: 4, 4: -2 } }] },
      { id: 'blade', words: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true, errors: { 0: 4, 2: -3 } }] },
    ],
  },
];

// Words restored in earlier rounds stay up on their signs between challenges.
const RESTING = {
  crown: [{ text: 'CINEMA', font: 'bebas', H: 28, cx: 192, base: 198 }],
  reader: [{ text: 'PALACE', font: 'serif', H: 14, cx: 192, base: 367 }],
  blade: [{ text: 'HOTEL', font: 'bebas', H: 15, cx: 270, base: 258, vertical: true }],
  board: [
    { text: 'LANTERN', font: 'grotesk', H: 9, left: 32, base: 293 },
    { text: 'WAVERLY', font: 'grotesk', H: 9, left: 32, base: 308 },
    { text: 'ASHFORD', font: 'grotesk', H: 9, left: 32, base: 323 },
  ],
  carve: [{ text: 'CENTRAL', font: 'serif', H: 12, cx: 78, base: 349 }],
  neon: [{ text: 'Records', font: 'italic', H: 16, cx: 307, base: 372 }],
  bill: [
    { text: 'STAY', font: 'serif', H: 18, cx: 305, base: 98 },
    { text: 'AWAKE', font: 'serif', H: 18, cx: 305, base: 124 },
  ],
};
// Which round restores each sign for good (for lighting and resting words)
const RESTORED_AT = { crown: 0, reader: 1, neon: 3, blade: 4, board: 6, carve: 7, bill: 8 };
