// LOCAL MOCK of Plethora's shared memory, for development only. Nothing here reaches Plethora
// and it is never part of main.js. It copies the documented behaviour: per-object writes, no
// compare-and-swap, 1024-byte mutations, 256 KB snapshots, private per-account local memory.
class MockWorld {
  constructor() { this.worlds = {}; this.locals = {}; this.log = []; this.version = 0; }
  world(ch) { return (this.worlds[ch] = this.worlds[ch] || {}); }
  snapshot(ch) { return { channel: ch, state: { objects: JSON.parse(JSON.stringify(this.world(ch))) }, version: this.version, updatedAt: new Date().toISOString() }; }
  apply(user, ch, m) {
    if (Buffer.byteLength(JSON.stringify(m)) > 1024) throw Object.assign(new Error('payload_limit'), { code: 'payload_limit' });
    const w = this.world(ch);
    if (m.op === 'delete') delete w[m.id]; else w[m.id] = JSON.parse(JSON.stringify(m.object));
    if (Buffer.byteLength(JSON.stringify(w)) > 262144) { delete w[m.id]; throw Object.assign(new Error('snapshot_limit'), { code: 'snapshot_limit' }); }
    this.version++; this.log.push({ user, ch, m });
  }
  local(user, ch) { return this.locals[user + '/' + ch] || null; }
  setLocal(user, ch, value) { this.locals[user + '/' + ch] = JSON.parse(JSON.stringify(value)); }
}
module.exports = { MockWorld };
