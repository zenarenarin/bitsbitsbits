// Load the pure modules (no DOM, no Matter) for headless tests.
const fs = require('fs'), path = require('path');
const src = ['00_config.js', '01_structure.js', '02_rules.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
module.exports = new Function(src + '\nreturn { CONFIG, Structure, Supply, scorePlacement, multiplierFor, nextStep, seeded };')();
