// Every death of the skilled bot, with the events of its last seconds.
const G = require('./simload');
const src = require('fs').readFileSync(__dirname + '/bots.js', 'utf8');
const arch = process.argv[2] || 'skilled';
for (let i = 0; i < (+process.argv[3] || 150); i++) {
  const lines = [];
  const log = console.log; console.log = (...a) => lines.push(a.join(' '));
  const play = new Function('require', '__dirname', 'process', src.replace(/if \(process\.argv\[3\]\)[\s\S]*$/, 'return play;'))(require, __dirname, { argv: [] });
  const r = play(arch, 1000 + i, true);
  console.log = log;
  if (r.state === G.GS.CAUGHT) { console.log('== seed', 1000 + i); console.log(lines.filter(l => !/^\d+\.\d+ {2}y/.test(l)).slice(-9).join('\n')); }
}
