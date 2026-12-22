// Load a complete Run (rules + Matter) in Node, with no screen or sound.
const fs = require('fs'), path = require('path'), Matter = require('./vendor/matter.min.js');
const src = ['00_config', '01_structure', '02_rules', '03_bodies', '06_game'].map(f => fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8')).join('\n');
module.exports = () => new Function('Matter', `const INK={},RISK=[];${src};return { CONFIG, Run, Structure, Bodies, explain };`)(Matter);
const names = ['dealt', 'picked', 'aimed', 'returned', 'hung', 'strained', 'cracking', 'snapped', 'clink', 'knock', 'shatter', 'land', 'thud', 'brush', 'toppled', 'shed', 'crash', 'scored', 'banked', 'lost'];
module.exports.events = log => Object.fromEntries(names.map(n => [n, (...a) => log && log(n, ...a)]));
module.exports.place = (run, i, slot) => { // through the same intents the finger uses
  if (!run.pickUp(0, 0)) return false; const b = run.structure.branches[i]; if (!run.drag.open[i][slot]) { run.cancel(); return false; }
  const p = run.bodies.branchPoint(i, b.reach[slot]); run.dragTo(0, 0, p, 0); const s = run.drag.spot; if (!s || s.i !== i || s.slot !== slot) { run.cancel(); return false; }
  run.release(); return true;
};
