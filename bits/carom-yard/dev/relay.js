// Local stand-in for Plethora rooms: static files + one room, over SSE and POST. Development only.
// Enforces the documented rules the Bit relies on. node dev/relay.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
function start(port = 0) {
  let people = [], state = {}, version = 0, locked = false, nextId = 1; const lag = {}, last = {};
  const log = { events: 0, refused: 0 };
  const push = (p, msg) => { const at = Math.max((last[p.id] || 0), Date.now() + (lag[p.name] || 0)); last[p.id] = at; setTimeout(() => p.res.write(`data: ${JSON.stringify(msg)}\n\n`), at - Date.now()); };
  const all = (msg, except) => people.forEach(p => p.id !== except && push(p, msg));
  const roster = () => people.map((p, i) => ({ id: p.id, name: p.name, isHost: i === 0 }));
  const isHost = id => people[0] && people[0].id === id;
  const drop = id => { const p = people.find(q => q.id === id); if (!p) return; people = people.filter(q => q !== p); try { p.res.end(); } catch (e) {} all({ k: 'roster', players: roster(), left: { id, name: p.name } }); if (!people.length) { state = {}; locked = false; } };
  const handle = (id, m) => {
    const me = people.find(p => p.id === id); if (!me && m.op !== 'time') return { ok: false, reason: 'not-ready' };
    if (m.op === 'time') return { t: Date.now() };
    if (m.op === 'stream') { if (JSON.stringify(m.v).length > 512) return { ok: false }; all({ k: 'stream', from: id, v: m.v, at: Date.now(), sent: m.sent }, id); return { ok: true }; }
    if (m.op === 'send') { log.events++; all({ k: 'event', from: id, type: m.type, data: m.data, sent: m.sent }, id); return { ok: true }; }
    if (m.op === 'set') {
      if (m.key.startsWith('r/') && !isHost(id)) { log.refused++; return { ok: false, reason: 'host-only' }; }
      if (m.key.startsWith('v/') && m.key.split('/')[1] !== id) { log.refused++; return { ok: false, reason: 'owner-only' }; }
      if (JSON.stringify(m.value).length > 4096) return { ok: false, reason: 'too-large' };
      state[m.key] = m.value; all({ k: 'state', key: m.key, value: m.value, version: ++version, by: id }); return { ok: true, version };
    }
    if (m.op === 'lock' || m.op === 'unlock') { if (!isHost(id)) return { ok: false, reason: 'host-only' }; locked = m.op === 'lock'; all({ k: 'lock', locked }); return { ok: true }; }
    if (m.op === 'leave') { setTimeout(() => drop(id), 5); return { ok: true }; }
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/join') {
      if (locked || people.length >= 2) { res.writeHead(409); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      const p = { id: 'p' + nextId++, name: u.searchParams.get('name'), res }; people.push(p); req.on('close', () => drop(p.id));
      push(p, { k: 'welcome', id: p.id, players: roster(), state, locked }); all({ k: 'roster', players: roster(), joined: p.id }, p.id); return;
    }
    if (u.pathname === '/op') { let b = ''; req.on('data', c => b += c).on('end', () => { const id = u.searchParams.get('id'), p = people.find(q => q.id === id), wait = p ? lag[p.name] || 0 : 0, m = JSON.parse(b); if (m.op === 'time') { res.end(JSON.stringify({ t: Date.now() })); return; } const oneWay = m.op === 'stream' || m.op === 'send'; if (oneWay) res.end('{"ok":true}'); setTimeout(() => { const r = handle(id, m); if (oneWay) return; setTimeout(() => res.end(JSON.stringify(r)), wait); }, wait); }); return; }
    const f = path.join(root, u.pathname === '/' ? 'dev/index.html' : path.normalize(u.pathname));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => server.listen(port, () => ok({ port: server.address().port, lag, log, state: () => state, people: () => people, close: () => { people.forEach(p => p.res.end()); server.close(); server.closeAllConnections(); } })));
}
module.exports = start;
if (require.main === module) start(+process.argv[2] || 8765).then(s => console.log(`http://localhost:${s.port}/  (add ?name=Ana&room=1 in two windows)`));
