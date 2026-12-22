// One self-contained HTML file (library, fonts and a stand-in runtime inlined) for playing outside Plethora.
// usage: node dev/standalone.js out.html
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), b64 = f => fs.readFileSync(at('vendor/' + f)).toString('base64');
let h = fs.readFileSync(at('index.html'), 'utf8');
const put = (a, b) => { if (!h.includes(a)) throw new Error('harness changed: ' + a.slice(0, 50)); h = h.replace(a, () => b); };
put('<title>Ornamental Disaster (dev)</title>', '<title>Ornamental Disaster</title>\n<meta name="claude:search" content="Ornamental Disaster, a playable physics balancing game. Drag ornaments onto a Christmas tree whose branches bend by weight and reach, raise the multiplier, and bank the score before a branch snaps or the tree topples. Vintage toy-packaging look in forest green, cream and burgundy.">');
for (const f of ['bebas', 'serif', 'nunito']) put(`url(vendor/${f}.ttf)`, `url(data:font/ttf;base64,${b64(f + '.ttf')})`);
put('<script>window.__OD_DEV = true;</script><script src="../main.js"></script>', `<script>${fs.readFileSync(at('vendor/matter.min.js'), 'utf8')}</script>\n<script>\n${fs.readFileSync(at('../main.js'), 'utf8')}</script>`);
put(",viewport-fit=cover", '');
h = h.replace(/safeArea: phone \? .*?contentSafeArea: .*?undefined,/s, () => 'safeArea: { top: 4, right: 0, bottom: 14, left: 0 },');
h = h.replace(/loadScript: \(\) => .*?\}\),\n/s, () => 'loadScript: async () => {},\n');
put("if (q.has('offline')) throw new Error('offline');", "throw new Error('no leaderboard outside Plethora');");
h = h.replace(/storage: \{ get: .*?\},\n/s, () => "storage: { get(k) { try { return JSON.parse(localStorage.getItem('od_' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('od_' + k, JSON.stringify(v)); } catch (e) { /* private window */ } } },\n");
fs.writeFileSync(process.argv[2], h); console.log(process.argv[2], h.length);
