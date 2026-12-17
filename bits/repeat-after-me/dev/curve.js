// node dev/curve.js — prints the difficulty curve and checks sequence rules at every level
const fs = require('fs'), path = require('path');
const src = ['00_util.js', '01_logic.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
const { difficultyFor, generateSequence, sequenceLength, createGame, rng } = new Function(src + '\nreturn { difficultyFor, generateSequence, sequenceLength, createGame, rng };')();
let bad = 0;
console.log('lvl len speed gap  jit  patience doubles tag            | doubles seen / 400 seqs');
for (let L = 1; L <= 16; L++) {
  const d = difficultyFor(L), r = rng(L * 31), n = sequenceLength(L);
  let dbl = 0;
  for (let k = 0; k < 400; k++) {
    const s = generateSequence(n, r, d.doubles);
    if (s.length !== n) bad++;
    for (let i = 1; i < n; i++) {
      if (s[i] === s[i - 1]) { dbl++; if (!d.doubles) bad++; }
      if (i >= 2 && s[i] === s[i - 1] && s[i] === s[i - 2]) bad++;        // never three in a row
    }
    if (n <= 5 && new Set(s).size !== n) bad++;
  }
  console.log(String(L).padStart(3), String(n).padStart(3), d.speed.toFixed(2), String(d.gap).padStart(4), d.jitter.toFixed(2), String(d.patience).padStart(6), d.doubles.toFixed(2).padStart(7), (d.tag || '').padEnd(14), '|', dbl);
}
// a timeout during the player's turn ends the run like a wrong tap
const g = createGame(5); const seen = []; g.on(s => seen.push(s));
g.startRun(); g.beginPlayerTurn(0); g.input(g.sequence[0], 300); g.resolveFeedback();
const res = g.timeout(); g.finish();
if (!(res.timeout && res.expected === g.sequence[1] && g.state === 'GAME_OVER')) bad++;
console.log('timeout path', seen.join(' > '));
console.log(bad ? `FAIL ${bad}` : 'all rules hold');
process.exit(bad ? 1 : 0);
