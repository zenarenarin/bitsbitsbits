// Bundles src/*.ts into the single main.js that the Plethora runtime loads.
// Left unminified so the uploaded draft stays readable.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
for (const [outfile, DEV] of [['main.js', false], ['dev/vendor/main.dev.js', true]]) await build({
  entryPoints: [join(root, 'src/main.ts')],
  outfile: join(root, outfile),
  define: { DEV: String(DEV) },
  minifySyntax: false,
  bundle: true,
  format: 'iife',
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'none',
  banner: {
    js: '// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md\n' +
        '// Endless Dodge. Built from src/*.ts by build.mjs; edit the sources, not this file.'
  }
});
// The engine-free modules, for the headless rule tests.
await build({
  entryPoints: [join(root, 'dev/logic.entry.ts')],
  outfile: join(root, 'dev/vendor/logic.mjs'),
  bundle: true, format: 'esm', target: 'es2020'
});
