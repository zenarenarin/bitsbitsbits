// The real store (src/02_store.js) running in Node as any number of people, for seeding tests.
const fs = require('fs'), path = require('path');
const src = ['00_nacl.js', '01_codec.js', '02_store.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
const { createStore } = new Function(src + '\nreturn { createStore };')();
exports.person = async (world, user) => {
  const store = createStore({ viewer: { username: user }, timeout: (f, ms) => { const t = setTimeout(f, ms); if (ms > 5000) t.unref(); }, memory: {
    local: ch => ({ get: async () => ({ value: world.local(user, ch) }), set: async v => { world.setLocal(user, ch, v); return { value: v }; } }),
    world: ch => ({ get: async () => world.snapshot(ch), mutate: async m => { world.apply(user, ch, m); return { snapshot: world.snapshot(ch) }; } })
  } });
  await store.refresh(); await store.register(); return store;
};
const LONG = 'Take the long way home tonight. Look in the windows. Somebody out there has the good lights up already, and you deserve ten quiet minutes with nowhere to be. Merry Christmas from a stranger who is rooting for you.';
const MSG = ['May your days be a little brighter and your breaks a little happier.', LONG, 'Eat the good chocolate first.'];
exports.gifts = async (store, n, anonymous = false) => {
  for (let i = 0; i < n; i++) await store.placeCommunity({ id: store.newGiftId(), anonymous, message: MSG[i % 3], style: { shape: ['square', 'rectangle', 'tall'][i % 3], colour: ['blue', 'green', 'red', 'cream', 'gold'][(i * 3) % 5], pattern: ['stars', 'solid', 'stripes'][(i >> 1) % 3], ribbon: ['classic', 'bow', 'cross'][(i * 2 + (i >> 2)) % 3] } });
};
exports.mail = async (store, to, message, anonymous = false) => store.sendDirect({ id: store.newGiftId(), anonymous, message, style: { shape: 'tall', colour: 'gold', pattern: 'stars', ribbon: 'cross' } }, await store.findPerson(to));
exports.LONG = LONG;
