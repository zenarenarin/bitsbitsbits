import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
export function serve(port = 0) {
  return new Promise((done) => {
    const s = http.createServer(async (q, r) => {
      try {
        const f = join(root, normalize(new URL(q.url, 'http://x').pathname));
        const body = await readFile(f);
        r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(body);
      } catch { r.writeHead(404).end(); }
    }).listen(port, '127.0.0.1', () => done({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }));
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) serve(8765).then((s) => console.log(`${s.url}/dev/index.html`));
