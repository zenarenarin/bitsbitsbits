// LOCAL MOCK SERVER, development only: one shared MockWorld behind HTTP, so several browsers can
// play different people at once. node dev/server.js [port], then open /?user=asha and /?user=ben
const http = require('http'), fs = require('fs'), path = require('path'), { MockWorld } = require('./mock_world');
const root = path.join(__dirname, '..');
function serve(port, world = new MockWorld()) {
  const faults = { lag: 0, fail: 0, lose: 0 };
  const srv = http.createServer(async (q, r) => {
    const url = new URL(q.url, 'http://x');
    if (url.pathname.startsWith('/mock/')) {
      let body = ''; for await (const c of q) body += c; const a = JSON.parse(body || '{}'), op = url.pathname.slice(6);
      const send = (code, v) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); };
      if (op === 'faults') { Object.assign(faults, a); return send(200, faults); }
      if (faults.lag) await new Promise(f => setTimeout(f, faults.lag));
      if (faults.fail > 0) { faults.fail--; return send(503, { error: 'unavailable' }); }
      try {
        let out;
        if (op === 'get') out = world.snapshot(a.ch);
        if (op === 'mutate') { world.apply(a.user, a.ch, a.m); out = { mutated: true, eventId: 'mock', snapshot: world.snapshot(a.ch) }; }
        if (op === 'local-get') out = { value: world.local(a.user, a.ch), updatedAt: null };
        if (op === 'local-set') { world.setLocal(a.user, a.ch, a.value); out = { value: a.value, updatedAt: null }; }
        if (faults.lose > 0) { faults.lose--; return send(503, { error: 'answer lost' }); }
        return send(200, out);
      } catch (e) { return send(400, { error: e.code || e.message }); }
    }
    const f = path.join(root, url.pathname === '/' ? 'dev/index.html' : url.pathname);
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.ttf') ? 'font/ttf' : 'text/html', 'cache-control': 'no-store' }); r.end(e ? '' : d); });
  });
  return new Promise(res => srv.listen(port, () => res({ srv, world, faults, port: srv.address().port })));
}
module.exports = { serve };
if (require.main === module) serve(+process.argv[2] || 8765).then(s => console.log(`LOCAL MOCK on http://localhost:${s.port}/?user=asha`));
