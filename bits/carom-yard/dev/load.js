// Load the pure modules (no DOM, no ctx) for Node tests.
const fs = require('fs'), path = require('path');
const files = ['00_config.js', '01_maze.js', '02_collision.js', '03_tank.js', '04_shells.js', '05_world.js'];
module.exports = names => {
  const src = files.map(f => path.join(__dirname, '../src', f)).filter(fs.existsSync).map(f => fs.readFileSync(f, 'utf8')).join('\n');
  return new Function(`'use strict';${src}\nreturn {${names}};`)();
};
