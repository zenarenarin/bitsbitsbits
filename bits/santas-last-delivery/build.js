// Concatenate src/*.js into the single-file Plethora entry (main.js).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'src'), files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
const body = files.map(f => `// ---- ${f} ----\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
fs.writeFileSync(path.join(__dirname, 'main.js'), `// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md\n// Santa's Last Delivery. Built from src/ by build.js; edit the sources, not this file.\n(function () {\n'use strict';\n${body}\n})();\n`);
console.log('main.js', fs.statSync(path.join(__dirname, 'main.js')).size, 'bytes');
