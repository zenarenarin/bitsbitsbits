// Load the pure simulation sources (no three.js, no DOM) for headless tests.
const fs = require('fs'), path = require('path');
const files = ['00_util.js', '01_config.js', '02_world.js', '03_expedition.js', '04_monster.js', '05_sim.js'];
const src = files.map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
module.exports = new Function(src + '\nreturn { createSim, createWorld, newExpedition, restoreExpedition, createLedger, CFG, TREASURE, GS, MS, FORMS, JELLY, jellyCover, jellyPosAt, jellyDist, metresAt, fallSpeed, zoneAt, depthMult, streakMult, makeRng, dailySeed, clamp, lerp, sign };')();
