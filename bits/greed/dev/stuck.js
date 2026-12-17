// Find runs where the bot never finishes, and show where it is stuck.
const G = require('./simload');
const { GS } = G;
const src = require('fs').readFileSync(__dirname + '/bots.js', 'utf8');
const play = new Function('require', '__dirname', 'process', src.replace(/if \(process\.argv\[3\]\)[\s\S]*$/, 'return play;'))(require, __dirname, { argv: [] });
for (const arch of ['greedy', 'skilled', 'aggressive']) for (let i = 0; i < 150; i++) {
  const r = play(arch, 1000 + i);
  if (r.state !== GS.ESCAPED && r.state !== GS.CAUGHT) console.log(arch, 1000 + i, r.state, JSON.stringify(r.where));
}
