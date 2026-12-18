// Load the pure simulation sources (no three.js, no DOM) for headless tests.
const fs = require('fs'), path = require('path');
const src = ['00_util.js', '01_sim.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
module.exports = new Function(src + '\nreturn { createSim, createWorld, CFG, TREASURE, GS, MS, FORMS, JELLY, jellyCover, metresAt, fallSpeed, zoneAt, makeRng, dailySeed, clamp, lerp, sign };')();
