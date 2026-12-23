// Loads the pure-logic sources for headless tests.
const fs = require('fs'), path = require('path');
const files = ['00_util.js', '01_types.js', '02_town.js', '03_route.js', '04_sim.js', '05_score.js', '06_rounds.js'];
const src = files.map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
const names = Array.from(src.matchAll(/^(?:const|function\*?) ([A-Za-z_][\w]*)/gm)).map(m => m[1]);
module.exports = new Function(src + '\nreturn {' + Array.from(new Set(names)).join(',') + '};')();
module.exports.run = g => { let r; while (!(r = g.next()).done); return r.value; };
