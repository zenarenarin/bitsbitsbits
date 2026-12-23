// Joins src/*.js into main.js, the single file Plethora runs.
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'src');
const body = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort().map(f => `// ---- ${f} ----\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const out = `// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md\n// Christmas UFO. Built from src/ by build.js; edit the sources, not this file.\n(function () {\n'use strict';\n${body}\n})();\n`;
fs.writeFileSync(path.join(__dirname, 'main.js'), out);
console.log('main.js', out.length, 'bytes');
