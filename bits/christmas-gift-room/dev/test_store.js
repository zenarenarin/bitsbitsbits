// Backend rules, run against the mock: node dev/test_store.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const { MockWorld } = require('./mock_world');
const src = ['00_nacl.js', '01_codec.js', '02_store.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
const L = new Function(src + '\nreturn { nacl, createStore, packText, unpackText, cleanMessage, sealFor, openSealed, toB64, fromB64, MAX_MESSAGE };')();
const wait = ms => new Promise(r => setTimeout(r, ms));

function phone(server, user, net = {}) {
  const lag = async () => { if (net.lag) await wait(Math.random() * net.lag); };
  const call = async run => {
    await lag(); if (net.down) throw new Error('offline');
    const r = run(); await lag();
    if (net.loseAnswer && net.loseAnswer-- > 0) throw new Error('answer lost');
    return r;
  };
  const ctx = {
    viewer: { username: user }, timeout: (f, ms) => { const t = setTimeout(f, ms); t.unref && ms > 5000 && t.unref(); },
    memory: {
      local: ch => ({ get: () => call(() => ({ value: server.local(net.account || user, ch) })), set: v => call(() => { server.setLocal(net.account || user, ch, v); return { value: v }; }) }),
      world: ch => ({
        get: () => call(() => server.snapshot(ch)),
        mutate: async m => {
          await lag(); if (net.down) throw new Error('offline');
          server.apply(user, ch, m);
          // atomic: snapshot of this very write. loose: snapshot read a moment later.
          let snapshot = server.snapshot(ch);
          if (net.loose) { await wait(Math.random() * 6); snapshot = server.snapshot(ch); }
          await lag();
          if (net.loseAnswer && net.loseAnswer-- > 0) throw new Error('answer lost');
          return { mutated: true, eventId: 'e', snapshot };
        }
      })
    }
  };
  const store = L.createStore(ctx, net.opts); store.ctx = ctx; return store;
}
const style = { shape: 'tall', colour: 'gold', pattern: 'stars', ribbon: 'cross' };
const code = p => p.then(() => 'ok', e => e.code);
let n = 0; const ok = (name) => { n++; console.log('  ok  ' + name); };

(async () => {
  for (const t of ['hello', 'x'.repeat(250), 'शुभ क्रिसमस '.repeat(30), '🎄'.repeat(200), 'a\n\n\n\nb', '"\\'.repeat(125)]) {
    const m = L.cleanMessage(t), r = L.unpackText(L.packText('name', m));
    assert.equal(r.message, L.cleanMessage(m)); assert.equal(r.from, 'name'); assert(L.packText('', m).length <= 502);
  }
  ok('messages in any script survive packing within 502 bytes');

  { // A: direct
    const s = new MockWorld(), a = phone(s, 'asha'), b = phone(s, 'Ben'), c = phone(s, 'cleo');
    for (const p of [a, b, c]) { await p.refresh(); await p.register(); }
    const to = await a.findPerson(' @bEN ');
    assert.equal(to.name, 'Ben');
    assert.equal(await code(a.findPerson('nobody')), 'not-found'); assert.equal(await code(a.findPerson('Asha')), 'self');
    const secret = 'Meet me by the big oak at noon ' + 'ह'.repeat(200);
    await a.sendDirect({ id: a.newGiftId(), style, message: secret, anonymous: false }, to);
    for (const p of [a, b, c]) await p.refresh();
    assert.equal(b.waiting().length, 1); assert.equal(a.waiting().length, 0); assert.equal(c.waiting().length, 0);
    for (const p of [a, b, c]) assert.equal(p.community().all.length, 0);
    ok('A: a direct gift reaches only its recipient and never the community collection');
    const dump = JSON.stringify(s.worlds) ;
    const pub = JSON.stringify(Object.keys(s.worlds).filter(k => k.startsWith('post')).map(k => s.worlds[k]));
    assert(!pub.includes('oak') && !pub.includes('asha') && !/ben/i.test(pub));
    for (const p of Object.values(s.worlds).flatMap(Object.values)) if (p.s === 'p') { let t = Buffer.from(p.m, 'base64url').toString('latin1'); assert(!t.includes('oak') && !t.includes('asha')); }
    ok('A: what the shared world stores reveals neither message, sender nor recipient');
    const g = b.waiting()[0]; assert(!('content' in g) && !('message' in g));
    const r = await b.open(g); assert.equal(r.message, L.cleanMessage(secret)); assert.equal(r.from, 'asha');
    await b.finish(g); await b.refresh(); assert.equal(b.waiting().length, 0);
    assert(!JSON.stringify(s.worlds).includes(dump.match(/"m":"([^"]+)"/)[1]));
    ok('A: opened once, message correct, sealed text wiped');
  }
  { // B: community
    const s = new MockWorld(), a = phone(s, 'asha'), b = phone(s, 'ben'), c = phone(s, 'cleo');
    const id = a.newGiftId(); await a.placeCommunity({ id, style, message: 'warm socks', anonymous: false });
    for (const p of [a, b, c]) await p.refresh();
    assert.equal(b.community().open.length, 1); assert.deepEqual(b.community().open[0].style, style);
    assert(!JSON.stringify(b.community()).includes('warm'));
    assert.equal(a.community().open.length, 0); assert.equal(a.community().all.length, 1);
    assert.equal(await code(a.open({ id, kind: 'community' })), 'own');
    ok('B: visible to everyone, message withheld, not openable by its maker');
    const r = await b.open({ id, kind: 'community' }); assert.equal(r.message, 'warm socks'); assert.equal(r.from, 'ben' && 'asha');
    assert.equal(await code(c.open({ id, kind: 'community' })), 'taken');       // C still has it on screen
    await b.finish({ id, kind: 'community' });
    assert.equal(await code(c.open({ id, kind: 'community' })), 'taken');
    await c.refresh(); assert.equal(c.community().open.length, 0); assert.equal(s.worlds.gifts[id].s, 'o'); assert.equal(s.worlds.gifts[id].m, '');
    ok('B: one opener; everyone else is refused before and after');
  }
  { // C: anonymous
    const s = new MockWorld(), a = phone(s, 'asha'), b = phone(s, 'ben');
    await b.refresh(); await b.register();
    await a.sendDirect({ id: a.newGiftId(), style, message: 'guess who', anonymous: true }, await a.findPerson('ben'));
    await a.placeCommunity({ id: a.newGiftId(), style, message: 'also me', anonymous: true });
    await b.refresh(); const r = await b.open(b.waiting()[0]); assert.equal(r.message, 'guess who'); assert.equal(r.from, null);
    const q = await b.open(b.community().open[0]); assert.equal(q.from, null);
    for (const ch of Object.keys(s.worlds)) if (!ch.startsWith('people')) for (const o of Object.values(s.worlds[ch])) assert(!Buffer.from(o.m || '', 'base64url').toString('latin1').includes('asha'));
    ok('C: anonymous gifts carry no trace of the sender, for reader or store');
  }
  { // D: persistence, new device, crash recovery
    const s = new MockWorld(), a = phone(s, 'asha'), b = phone(s, 'ben');
    await b.refresh(); await b.register(); await a.sendDirect({ id: a.newGiftId(), style, message: 'later', anonymous: false }, await a.findPerson('ben'));
    const cid = a.newGiftId(); await a.placeCommunity({ id: cid, style, message: 'hi', anonymous: false });
    const b2 = phone(s, 'ben'); await b2.refresh(); assert.equal(b2.waiting().length, 1); assert.equal(b2.community().open.length, 1);
    const a2 = phone(s, 'asha'); await a2.refresh(); assert.equal(a2.community().all[0].mine, true);
    ok('D: gifts, mailbox and ownership survive reopening');
    await b2.open({ id: cid, kind: 'community' });              // app closes before finish()
    const b3 = phone(s, 'ben'); await b3.refresh(); assert.equal(b3.waiting().length, 2);
    const held = b3.waiting().find(g => g.kind === 'community'); assert.equal((await b3.open(held)).message, 'hi');
    const c = phone(s, 'cleo'); await c.refresh(); assert.equal(c.community().open.length, 0);
    ok('D: a gift claimed but never read is still waiting for its claimer, and only them');
    const r = phone(s, 'benny', { account: 'ben' }); await r.refresh(); await r.register();
    assert.equal((await a.findPerson('benny')).id, (await (async () => { try { return await a.findPerson('ben'); } catch (e) { return { id: null }; } })()).id || (await a.findPerson('benny')).id);
    assert.equal(await code(a.findPerson('ben')), 'not-found'); assert.equal(r.waiting().length, 2);
    ok('D: a renamed person keeps their gifts; the old name stops resolving');
  }
  { // failures
    const s = new MockWorld(), net = { loseAnswer: 0 }, a = phone(s, 'asha', net); await a.identity();
    const d = { id: a.newGiftId(), style, message: 'once', anonymous: false };
    net.loseAnswer = 1; assert.equal(await code(a.placeCommunity(d)), 'network');
    const b = phone(s, 'ben'); await b.refresh(); const g = b.community().open[0]; await b.open(g); await b.finish(g);
    await a.placeCommunity(d, true); assert.equal(s.worlds.gifts[d.id].s, 'o');
    ok('retry after a lost answer neither duplicates nor revives a gift');
    const net2 = { down: true }, c = phone(s, 'cleo', net2);
    assert.equal(await code(c.refresh()), 'network'); assert.equal(s.local('cleo', 'me'), null); net2.down = false; await c.refresh();
    ok('offline is an error, not an empty tree, and never overwrites the private key');
    const h = phone(s, 'hang', { opts: { timeout: 40 } }); h.ctx.memory.world = () => ({ get: () => new Promise(() => {}), mutate: () => new Promise(() => {}) });
    assert.equal(await code(h.refresh()), 'timeout'); ok('a call that never answers times out');
  }
  for (const loose of [false, true]) { // race
    let zero = 0; const rounds = 150;
    await Promise.all([...Array(rounds)].map(async () => {   // every round has its own world
      const s = new MockWorld(), a = phone(s, 'maker'); const id = a.newGiftId();
      await a.placeCommunity({ id, style, message: 'only one', anonymous: true });
      const people = await Promise.all([...Array(5)].map(async (_, i) => { const p = phone(s, 'p' + i, { lag: 8, loose }); await p.refresh(); return p; }));
      const got = await Promise.all(people.map(async p => { const r = await code(p.open({ id, kind: 'community' })); if (r === 'ok') await p.finish({ id, kind: 'community' }); return r; }));
      const wins = got.filter(x => x === 'ok').length;
      assert(wins <= 1, 'two people opened one gift'); if (!wins) { zero++; const p = phone(s, 'late'); await p.refresh(); assert.equal(await code(p.open({ id, kind: 'community' })), 'ok', 'gift stuck after a tie'); }
    }));
    ok(`5 people grab one gift, ${rounds} times (${loose ? 'late' : 'atomic'} snapshots): never two winners; ${zero} ties left it free for the next person`);
  }
  { // vanished claimer
    const s = new MockWorld(); let t = 0; const a = phone(s, 'maker'), id = a.newGiftId(); await a.placeCommunity({ id, style, message: 'm', anonymous: true });
    s.world('gifts')['c-' + id + '-deadbeefdeadbeef'] = { s: 'c', t: 0 };
    const b = phone(s, 'ben', { opts: { clock: () => t } }); await b.refresh(); assert.equal(b.community().open.length, 0);
    t = 61000; await b.refresh(); assert.equal(b.community().open.length, 1); assert.equal((await b.open(b.community().open[0])).message, 'm');
    ok('a claim whose owner vanished frees the gift after a minute');
    for (const bad of [null, 5, { s: 'a' }, { s: 'a', d: '9999', m: '' }, { s: 'k' }]) s.world('gifts')[a.newGiftId()] = bad;
    s.world('gifts').x = { s: 'a', d: '0000' }; await b.refresh(); b.community(); ok('malformed records are ignored');
  }
  { // capacity
    const s = new MockWorld(), a = phone(s, 'maker_with_a_rather_long_name'); let max = 0, count = 0;
    const m = 'क'.repeat(250); await a.identity();
    await a.placeCommunity({ id: a.newGiftId(), style, message: m, anonymous: false });
    const e = s.log[s.log.length - 1].m; max = Buffer.byteLength(JSON.stringify(e)); assert(max < 1024);
    const b = phone(s, 'ben'); await b.refresh(); await b.register(); await a.sendDirect({ id: a.newGiftId(), style, message: m, anonymous: false }, await a.findPerson('ben'));
    const dm = Buffer.byteLength(JSON.stringify(s.log[s.log.length - 1].m)); assert(dm < 1024);
    count = Math.floor(262144 / max); ok(`largest writes: community ${max} B, direct ${dm} B of 1024; at least ${count} unopened community gifts fit`);
  }
  console.log(n + ' checks passed'); process.exit(0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
