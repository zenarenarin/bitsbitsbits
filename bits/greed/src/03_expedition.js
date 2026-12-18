// =====================================================================
// Expedition data. The sim owns exactly one expedition object: it is the
// single source of truth for persistent progress (banked score, checkpoint,
// what was collected, lives) and the game only serialises it. Everything
// that belongs to one dive lives in the dive object (see createDive).
// =====================================================================
const EXP_V = 1;
function rareDue(seed, k) { const r = makeRng((seed ^ (0x3C6EF372 + k * 0x85EBCA6B)) >>> 0); return r.int(CFG.RARE.min, CFG.RARE.max); }
function newExpedition(seed, mode) {
  return {
    v: EXP_V, seed: seed >>> 0, mode: mode || 'free', day: '',
    banked: 0,            // banked score: only a successful escape adds to it
    cp: 0,                // deepest activated checkpoint (pocket index)
    cpM: 0,               // its depth in metres
    maxM: 0,              // deepest point reached on this expedition
    lives: CFG.LIVES,
    collected: [],        // ids of every piece taken on this expedition (never respawns)
    troves: [],           // rare troves placed so far, rebuilt exactly on restore
    cycles: 0, qualifying: 0, rareSince: 0, rareDue: rareDue(seed >>> 0, 0),
    dives: 0, deaths: 0, escapes: 0, cleanStreak: 0, bestClean: 0,
    treasures: 0, rare: 0, dodges: 0, bestHaul: 0, over: false
  };
}
// a saved expedition is only trusted when every field is sane
function restoreExpedition(o) {
  if (!o || typeof o !== 'object' || o.v !== EXP_V || !(o.seed >= 0)) return null;
  const e = newExpedition(o.seed, o.mode === 'daily' ? 'daily' : 'free');
  const num = k => { if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) e[k] = o[k]; };
  for (const k of ['banked', 'cp', 'cpM', 'maxM', 'lives', 'cycles', 'qualifying', 'rareSince', 'rareDue', 'dives', 'deaths', 'escapes', 'cleanStreak', 'bestClean', 'treasures', 'rare', 'dodges', 'bestHaul']) num(k);
  e.cp = Math.floor(e.cp); e.lives = Math.min(CFG.LIVES, Math.floor(e.lives));
  e.day = typeof o.day === 'string' ? o.day : '';
  e.over = !!o.over;
  if (Array.isArray(o.collected)) e.collected = o.collected.filter(v => typeof v === 'number' && isFinite(v));
  if (Array.isArray(o.troves)) e.troves = o.troves.filter(t => t && typeof t.k === 'number' && Array.isArray(t.items) && t.items.every(i => i && TREASURE[i.type] && isFinite(i.x) && isFinite(i.y) && isFinite(i.value) && isFinite(i.id)));
  if (e.lives <= 0) e.over = true;
  return e;
}

// ---------------------------------------------------------------------
// ScoreManager: the haul is a ledger of explained parts, never a lump.
// banked = treasure + depth bonus + combo bonus + skill bonus + escape bonus
// ---------------------------------------------------------------------
function createLedger() {
  const L = { treasure: 0, depth: 0, combo: 0, skill: 0, notes: { precision: 0, dodge: 0, near: 0, chain: 0, opening: 0 } };
  L.total = () => L.treasure + L.depth + L.combo + L.skill;
  // a theft takes the same share of every part, so the breakdown stays honest
  L.scale = k => {
    const before = L.total();
    for (const p of ['treasure', 'depth', 'combo', 'skill']) L[p] = Math.round(L[p] * k);
    for (const n in L.notes) L.notes[n] = Math.round(L.notes[n] * k);
    return before - L.total();
  };
  return L;
}

// TEMPORARY dive data: reset for every dive, never persisted
function createDive(n, cp) {
  return {
    n, started: false, t: 0, escT: 0, startY: cp.y, minY: cp.y, cpN: cp.n,
    ledger: createLedger(), haul: 0,
    streak: 0, mult: 1, lastCollectT: -99, rare: 0, lastVal: 0, lastValT: -99, warned: false,
    held: 0,            // pockets passed on this dive while carrying a haul
    shocked: false, escShocked: false, escStolen: false, escAttacks: 0, escDodges: 0,
    openingT: 0, chains: {}, collected: 0
  };
}
