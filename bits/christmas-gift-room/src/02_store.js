// Backend integration. This is the only file that touches ctx.memory / ctx.viewer.
//
// Platform facts this is built on (Plethora SDK 1.12):
//  - ctx.memory.world is one snapshot shared by everybody. Writes are per object, there is no
//    compare-and-swap, and mutate() resolves with the snapshot that results from it.
//  - ctx.memory.local is private to the signed-in account and follows it across devices.
//  - ctx.viewer.username is display context. There is no account id, user search or push.
//
// Gift states: draft (never leaves the phone) -> 'p' pending delivery (direct) or 'a' available
// (community) -> 'c' claimed -> 'o' opened. A claim is its own object, see claimCommunity().

const POST_SHARDS = 6, PEOPLE_SHARDS = 6;
const CALL_TIMEOUT = 12000, CLAIM_WINDOW = 20000, STALE_CLAIM = 60000, KEEP_OPENED = 60;

class GiftError extends Error {
  constructor(code, cause) { super(code); this.code = code; this.cause = cause; }
}

function createStore(ctx, opts) {
  const o = Object.assign({
    clock: () => performance.now(), now: () => Date.now(),
    sleep: ms => new Promise(r => ctx.timeout(r, ms)), timeout: CALL_TIMEOUT
  }, opts);
  let me = null, meLoading = null;
  const snaps = {};               // last good objects map per channel
  const mail = new Map();         // direct gifts addressed to me: id -> { id, style, at, content }
  const notMine = new Set();      // direct gifts already checked and not openable by me
  const rivalSeen = new Map();    // tentative claims by others: claim id -> first time seen here

  const username = () => cleanName(ctx.viewer && ctx.viewer.username);
  const shard = (key, n) => nacl.hash(utf8(key))[0] % n;

  function call(run) {
    return new Promise((resolve, reject) => {
      let done = false;
      const end = (f, v) => { if (!done) { done = true; f(v); } };
      Promise.resolve().then(run).then(v => end(resolve, v), e => end(reject, new GiftError('network', e)));
      o.sleep(o.timeout).then(() => end(reject, new GiftError('timeout')));
    });
  }
  function objectsOf(snapshot) {
    const list = snapshot && ((snapshot.state && snapshot.state.objects) || snapshot.objects);
    if (Array.isArray(list)) { const m = {}; for (const x of list) if (x && x.id) m[x.id] = x.object || x; return m; }
    return list && typeof list === 'object' ? list : {};
  }
  async function read(channel) {
    snaps[channel] = objectsOf(await call(() => ctx.memory.world(channel).get()));
    return snaps[channel];
  }
  async function write(channel, mutation) {
    const res = await call(() => ctx.memory.world(channel).mutate(mutation));
    if (res && res.snapshot) return (snaps[channel] = objectsOf(res.snapshot));
    return read(channel);
  }
  const put = (channel, id, object) => write(channel, { id, object });
  const drop = (channel, id) => write(channel, { id, op: 'delete' });
  const later = p => { p.catch(() => {}); };

  // ---- identity -------------------------------------------------------------------------
  // A private key created on first use and kept in the account's own cloud memory. A failed
  // read must never be mistaken for "no key yet": that would orphan gifts sealed to the old one.
  function identity() {
    if (me) return Promise.resolve(me);
    if (!meLoading) meLoading = (async () => {
      const local = ctx.memory.local('me');
      const valid = v => v && v.v === 1 && typeof v.sk === 'string' && v.sk.length === 43;
      let saved = (await call(() => local.get()));
      saved = saved && saved.value;
      if (!valid(saved)) {
        await call(() => local.set({ v: 1, sk: toB64(nacl.box.keyPair().secretKey) }));
        // Read back, so two devices opening for the first time settle on one key.
        saved = (await call(() => local.get())).value;
        if (!valid(saved)) throw new GiftError('identity');
      }
      const secret = fromB64(saved.sk);
      const keys = nacl.box.keyPair.fromSecretKey(secret);
      me = { keys, secret, id: toHex(nacl.hash(keys.publicKey).slice(0, 8)), listed: saved.listed || null, sk: saved.sk };
      return me;
    })().finally(() => { meLoading = null; });
    return meLoading;
  }
  // Stands in for a user id on a gift. Only the account that made it can recognise it, and two
  // gifts by one person cannot be linked, so anonymous gifts stay anonymous.
  const tagFor = giftId => toHex(nacl.hash(concat(me.secret, utf8(giftId))).slice(0, 8));

  // Puts this account in the directory so others can address gifts to it by username.
  async function register() {
    await identity();
    const name = username();
    if (!name) return false;
    const channel = 'people_' + shard(nameKey(name), PEOPLE_SHARDS);
    if (me.listed === name) return true;
    await put(channel, me.id, { n: name, k: toB64(me.keys.publicKey), t: o.now() });
    const before = me.listed;
    if (before) {
      const old = 'people_' + shard(nameKey(before), PEOPLE_SHARDS);
      if (old !== channel) await drop(old, me.id);
    }
    await call(() => ctx.memory.local('me').set({ v: 1, sk: me.sk, listed: name }));
    me.listed = name;
    return true;
  }
  async function findPerson(input) {
    const key = nameKey(input);
    if (!key) throw new GiftError('no-name');
    if (key === nameKey(username())) throw new GiftError('self');
    const people = await read('people_' + shard(key, PEOPLE_SHARDS));
    let best = null;
    for (const id of Object.keys(people)) {
      const p = people[id];
      if (p && typeof p.k === 'string' && p.k.length === 43 && nameKey(p.n) === key && (!best || (p.t || 0) > best.t)) best = { id, name: cleanName(p.n), key: p.k, t: p.t || 0 };
    }
    if (!best) throw new GiftError('not-found');
    return best;
  }

  // ---- giving ---------------------------------------------------------------------------
  const newGiftId = () => toHex(nacl.randomBytes(8));

  // Opened gifts shrink to a stub. Old stubs are cleared as new gifts arrive.
  async function prune(channel) {
    const objs = snaps[channel] || {};
    const opened = Object.keys(objs).filter(id => objs[id] && objs[id].s === 'o').sort((a, b) => (objs[a].u || 0) - (objs[b].u || 0));
    for (const id of opened.slice(0, Math.min(2, opened.length - KEEP_OPENED))) await drop(channel, id);
  }
  // The gift keeps one id for its whole life, so pressing twice or retrying after a lost answer
  // cannot create a second one, and cannot bring back one that was already opened.
  async function deliver(channel, id, object, retry) {
    if (retry && (await read(channel))[id]) return;
    const objs = await put(channel, id, object);
    if (!objs[id]) throw new GiftError('network');
    later(prune(channel));
  }
  function content(draft) {
    const message = cleanMessage(draft.message);
    if (!message) throw new GiftError('empty');
    return packText(draft.anonymous ? '' : username(), message);
  }
  async function placeCommunity(draft, retry) {
    await identity();
    await deliver('gifts', draft.id, {
      s: 'a', d: packStyle(draft.style), m: toB64(content(draft)), o: tagFor(draft.id), t: o.now()
    }, retry);
  }
  async function sendDirect(draft, person, retry) {
    await identity();
    const sealed = sealFor(fromB64(person.key), content(draft));
    await deliver('post_' + shard(person.id, POST_SHARDS), draft.id, {
      s: 'p', d: packStyle(draft.style), m: toB64(sealed), o: tagFor(draft.id), t: o.now()
    }, retry);
  }

  // ---- community gifts ------------------------------------------------------------------
  const claimId = giftId => 'c-' + giftId + '-' + tagFor(giftId);
  function claimsOn(objs, giftId, mine) {
    const out = { rivals: [], stale: [], confirmed: false };
    for (const id of Object.keys(objs)) {
      if (id === mine || !id.startsWith('c-' + giftId + '-')) continue;
      if (!rivalSeen.has(id)) rivalSeen.set(id, o.clock());
      if (objs[id].s === 'k') { out.confirmed = true; out.rivals.push(id); }
      else if (o.clock() - rivalSeen.get(id) > STALE_CLAIM) out.stale.push(id);
      else out.rivals.push(id);
    }
    return out;
  }
  // What the interface may know about the shared collection. Messages stay in this file.
  function community() {
    const objs = snaps.gifts || {};
    const all = [], held = [];
    for (const id of Object.keys(objs)) {
      const g = objs[id];
      if (!g || g.s !== 'a' || !/^[0-9a-f]{16}$/.test(id)) continue;
      const style = unpackStyle(g.d);
      if (!style) continue;
      const mine = !!me && g.o === tagFor(id);
      const own = me && objs[claimId(id)];
      if (own && own.s === 'k') { held.push({ id, style, at: g.t || 0, kind: 'community' }); continue; }
      const claims = claimsOn(objs, id, me ? claimId(id) : '');
      if (!claims.rivals.length) all.push({ id, style, at: g.t || 0, mine, kind: 'community' });
    }
    // Everybody sees the same gifts, each in their own stable order, so people rarely reach
    // for the same one at the same moment.
    const order = g => me ? tagFor(g.id) : g.id;
    all.sort((a, b) => order(a) < order(b) ? -1 : 1);
    return { all, open: all.filter(g => !g.mine), held };
  }

  // One gift, one person. Without compare-and-swap, a claim is made in two writes:
  //   1. add my own tentative claim object and look at the snapshot that write produced.
  //      Whoever landed second sees the first claim and backs off.
  //   2. confirm it and look again. The message is only handed over if no confirmed rival
  //      exists and the gift is still there.
  // A tentative claim whose owner vanished stops counting after a minute.
  async function claimCommunity(id) {
    await identity();
    const mine = claimId(id);
    for (let attempt = 0; ; attempt++) {
      const started = o.clock();
      const before = snaps.gifts || {};
      if (before[id] && before[id].o === tagFor(id)) throw new GiftError('own');
      let objs = before[mine] && before[mine].s === 'k' ? await read('gifts') : null;
      if (!(objs && objs[mine] && objs[mine].s === 'k')) {
        for (const stale of claimsOn(before, id, mine).stale) await drop('gifts', stale);
        objs = await put('gifts', mine, { s: 'c', t: o.now() });
      }
      const giveUp = async code => { later(drop('gifts', mine)); throw new GiftError(code); };
      let gift = objs[id];
      if (!gift || gift.s !== 'a') return giveUp('taken');
      if (gift.o === tagFor(id)) return giveUp('own');
      let claims = claimsOn(objs, id, mine);
      if (claims.rivals.length) {
        if (claims.confirmed || attempt >= 2) return giveUp('taken');
        await drop('gifts', mine);           // a photo finish: step back and try again
        await o.sleep(300 + Math.random() * 900);
        const again = await read('gifts');
        if (!again[id] || again[id].s !== 'a' || claimsOn(again, id, mine).rivals.length) throw new GiftError('taken');
        continue;
      }
      if (o.clock() - started > CLAIM_WINDOW) return giveUp('timeout');
      objs = await put('gifts', mine, { s: 'k', t: o.now() });
      gift = objs[id];
      claims = claimsOn(objs, id, mine);
      if (!gift || gift.s !== 'a' || claims.confirmed) return giveUp('taken');
      return Object.assign({ id, kind: 'community' }, unpackText(fromB64(gift.m)));
    }
  }

  // ---- direct gifts ---------------------------------------------------------------------
  const mailChannel = () => 'post_' + shard(me.id, POST_SHARDS);
  async function checkMail() {
    await identity();
    const objs = await read(mailChannel());
    for (const id of [...mail.keys()]) if (!objs[id] || objs[id].s !== 'p') mail.delete(id);
    let n = 0;
    for (const id of Object.keys(objs)) {
      const g = objs[id];
      if (!g || g.s !== 'p' || mail.has(id) || notMine.has(id) || !unpackStyle(g.d)) continue;
      let text = null;
      try { const raw = openSealed(me.keys, fromB64(g.m)); text = raw && unpackText(raw); } catch (e) { text = null; }
      if (text && text.message) mail.set(id, { id, kind: 'direct', style: unpackStyle(g.d), at: g.t || 0, content: text });
      else notMine.add(id);
      if (++n % 8 === 0) await o.sleep(0);   // key work is a few ms each: let frames through
    }
  }
  // Everything waiting for me personally: direct gifts, plus a community gift I claimed but
  // never got to read (the app closed mid-unwrap).
  function waiting() {
    return [...mail.values()].map(({ id, kind, style, at }) => ({ id, kind, style, at })).concat(community().held).sort((a, b) => a.at - b.at);
  }

  async function open(gift) {
    if (gift.kind === 'direct') {
      const g = mail.get(gift.id);
      if (!g) throw new GiftError('taken');
      const objs = await read(mailChannel());
      if (!objs[gift.id] || objs[gift.id].s !== 'p') { mail.delete(gift.id); throw new GiftError('taken'); }
      return Object.assign({ id: g.id, kind: 'direct' }, g.content);
    }
    return claimCommunity(gift.id);
  }
  // Called once the message is on screen. The text leaves the shared world for good.
  async function finish(gift) {
    const channel = gift.kind === 'direct' ? mailChannel() : 'gifts';
    const old = (snaps[channel] || {})[gift.id] || {};
    const stub = { s: 'o', d: '', m: '', o: '', t: old.t || 0, u: o.now(), by: gift.kind === 'direct' ? '' : tagFor(gift.id) };
    for (let i = 0; ; i++) {
      try { await put(channel, gift.id, stub); break; } catch (e) { if (i >= 3) throw e; await o.sleep(800 * (i + 1)); }
    }
    if (gift.kind === 'direct') mail.delete(gift.id);
    else await drop('gifts', claimId(gift.id));
  }

  async function refresh() {
    await identity().catch(() => {});        // the tree can be shown without an account
    const jobs = [read('gifts')];
    if (me) jobs.push(checkMail());
    const res = await Promise.allSettled(jobs);
    if (res[0].status === 'rejected') throw res[0].reason;
  }

  return { username, identity, register, findPerson, newGiftId, placeCommunity, sendDirect, community, waiting, open, finish, refresh };
}
