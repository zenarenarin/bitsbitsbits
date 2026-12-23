// Headless checks of the rules. node dev/test.js [group]   groups: sim, routes, authored, generated
const L = require('./logic.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL', m); } };
const only = process.argv[2], from = +process.argv[3] || 1, to = +process.argv[4] || 40;
const group = (name, f) => { if (!only || only === name) { const t = Date.now(); f(); console.log(name, (Date.now() - t) + ' ms'); } };
const open = () => { const t = L.makeTown({ houses: [], towers: [] }); L.run(L.buildField(t)); return t; };
const line = (t, type, x0, y0, x1, y1) => ({ x: 0, type: L.TYPES[type], start: { x: x0, y: y0 }, rest: 0, delay: 0, route: L.buildRoute(t, [{ x: x0, y: y0 }, { x: x1, y: y1 }], L.TYPES[type], true) });
const fly = (plans, town, at) => { const f = L.makeFlight(plans, town), ev = []; for (let i = 0; i < 6000 && !f.over; i++) { if (at && f.step === at.step) ok(L.holdSleigh(f, at.i), 'hold accepted'); for (const e of L.stepFlight(f)) ev.push(Object.assign({ at: f.t }, e)); } return { f, ev }; };

group('sim', () => {
  const t = open();
  const A = () => line(t, 'standard', 50, 200, 350, 200), B = () => line(t, 'standard', 200, 50, 200, 350);
  let a = A(), b = B(), p = L.predict([a, b], t), r = fly([a, b], t);
  ok(p.conflicts.some(c => c.level === 'danger'), 'same moment at a crossing is danger');
  ok(r.ev.some(e => e.type === 'collide'), 'and it collides in flight');
  b = B(); b.delay = 3; p = L.predict([a, b], t); r = fly([a, b], t);
  ok(L.crossings([a, b]).length === 1, 'the lines still cross');
  ok(p.conflicts.length === 0, 'three seconds apart is safe'); ok(!r.ev.some(e => e.type === 'collide'), 'and it flies clean');
  ok(Math.abs(p.arrivals[1] - r.ev.find(e => e.type === 'deliver' && e.i === 1).t) < 1e-9, 'predicted arrival is the arrival');
  // Every delay from 0 to 4: forecast and flight agree, contact for contact.
  for (const ty of ['standard', 'heavy', 'express', 'nimble']) for (let d = 0; d <= 4; d++) for (let e = 0; e <= 4; e++) {
    const x = line(t, ty, 60, 120, 340, 260), y = line(t, 'standard', 330, 110, 70, 270); x.delay = d; y.delay = e;
    const q = L.predict([x, y], t), w = fly([x, y], t), c = w.ev.find(v => v.type === 'collide'), k = q.conflicts.filter(v => v.level === 'danger');
    ok(!!c === k.length > 0, `forecast matches flight ${ty} ${d}/${e}`); if (c && k.length) ok(k[0].from <= c.at + 1e-9 && k[0].to >= c.at - 1e-9, 'at the same moment');
    ok(JSON.stringify(fly([x, y], t).ev) === JSON.stringify(w.ev), 'deterministic');
  }
  // North Star Hold turns a certain collision into a pass, once, and costs 1.5 s and a little easing.
  a = A(); b = B(); r = fly([a, b], t, { step: 60, i: 1 });
  ok(!r.ev.some(e => e.type === 'collide'), 'hold avoids the collision'); ok(!L.holdSleigh(r.f, 0), 'hold works once');
  const late = r.ev.find(e => e.type === 'deliver' && e.i === 1).t - L.predict([a, b], t).arrivals[1]; ok(late > 1.3 && late < 1.9, 'hold delays the sleigh by about 1.5 s: ' + late.toFixed(2));
  // Head-on at top speed cannot tunnel.
  a = line(t, 'express', 30, 100, 370, 100); b = line(t, 'express', 370, 101, 30, 101); ok(fly([a, b], t).ev.some(e => e.type === 'collide'), 'no tunnelling head-on');
  // Close call: contact missed by a few units is rewarded, contact is not.
  let near = 0, hit = 0; for (let o = 0; o < 30; o++) { a = line(t, 'standard', 40, 100, 360, 100); b = line(t, 'standard', 360, 110 + o, 40, 110 + o); const v = fly([a, b], t).ev; const c = v.some(e => e.type === 'collide'), m = v.some(e => e.type === 'near'); ok(!(c && m), 'never both'); if (m) near++; if (c) hit++; }
  ok(near >= 4 && near <= 7 && hit > 5, `close-call band ${near}, contact ${hit}`);
  const pr = L.profile(L.TYPES.heavy, 300); let prev = 0, v = 0; for (let s = 0; s <= pr.T; s += 0.05) { const d = L.distanceAt(pr, s); ok(d >= prev - 1e-6, 'monotonic'); prev = d; } ok(Math.abs(L.distanceAt(pr, pr.T) - 300) < 1e-3, 'ends at the end');
  ok(L.multiplier(0) === 1 && L.multiplier(3) === 2 && L.multiplier(9) === 2.5, 'streak'); ok(L.deliveryPoints(5, 6, 100, 100).points === 180 && L.deliveryPoints(7, 6, 200, 100).points === 50, 'points');
  ok(L.predict([{ type: L.TYPES.standard, start: { x: 99, y: 99 }, rest: 0, delay: 0, route: null }], t).arrivals[0] === null, 'no route, no departure');
});
group('routes', () => {
  const t = open(), zig = [{ x: 40, y: 100 }, { x: 180, y: 100 }, { x: 180, y: 240 }, { x: 330, y: 240 }];
  const tight = {}; for (const k of ['nimble', 'standard', 'heavy']) { const r = L.buildRoute(t, zig, L.TYPES[k], true); ok(!r.problem, k + ' flies the corner'); ok(r.worst <= 1.12 / L.TYPES[k].turn, k + ' respects its radius'); let m = 1e9; for (const q of r.pts) m = Math.min(m, Math.hypot(q.x - 180, q.y - 100)); tight[k] = m; }
  ok(tight.heavy > tight.standard && tight.standard > tight.nimble, 'heavier sleighs cut wider ' + JSON.stringify(tight));
  const spec = L.streetSpec(L.makeRng(9), { towers: 1 }), town = L.makeTown(spec); L.run(L.buildField(town)); const T = town.towers[0].spec;
  const pts = [{ x: 60, y: 100 }]; L.extendDraft(town, pts, { x: T.sx, y: T.top + 80 }, L.TYPES.standard); L.extendDraft(town, pts, { x: 340, y: 110 }, L.TYPES.standard);
  const r = L.buildRoute(town, pts, L.TYPES.standard, true); ok(r && !r.problem && r.low >= 8, 'a line dragged through a spire goes round it');
  for (const o of town.solids) for (const p of o.polys) { const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); if (c[0] > 5 && c[0] < 395 && c[1] < 515 && L.inPoly(c[0], c[1], p)) ok(L.clearance(town, c[0], c[1]) < 1, 'painted outline is solid'); }
});
const check = (r, k) => {
  ok(!!r, k + ' exists'); if (!r) return; const D = L.difficulty(r.n);
  ok(r.sleighs.length === D.count, k + ' count'); ok(new Set(r.sleighs.map(s => s.house)).size === D.count, k + ' unique chimneys');
  const w = fly(r.solution, r.town), del = w.ev.filter(e => e.type === 'deliver');
  ok(del.length === D.count && !w.ev.some(e => e.type === 'collide' || e.type === 'building'), k + ' solution delivers everything cleanly');
  for (const e of del) ok(e.t <= r.sleighs[e.i].due, k + ' solution is on time');
  r.solution.forEach((p, i) => { ok(p.delay <= 4 && !p.route.problem, k + ' legal plan'); const e = p.route.pts[p.route.pts.length - 1], d = r.sleighs[i].drop; ok(Math.hypot(e.x - d.x, e.y - d.y) < 0.01, k + ' ends at its chimney'); });
};
group('authored', () => { for (let i = 1; i <= 6; i++) { const r = L.run(L.authoredRound(i)); check(r, 'round ' + i); if (r) console.log('  ', i, 'conflicts if flown naively:', r.naive, 'due', r.sleighs.map(s => s.due).join(' ')); } });
group('generated', () => {
  let worst = 0, naive = 0, c = 0; const end = Date.now() + 45000;
  for (let s = from; s <= to && Date.now() < end; s++) { const rng = L.makeRng(s * 7919), k = 7 + (s % 16), t = Date.now(), r = L.run(L.makeRound(k, rng)); worst = Math.max(worst, Date.now() - t); check(r, `seed ${s} round ${k}`); naive += r.naive; c++; }
  console.log('   rounds', c, 'mean naive conflicts', (naive / c).toFixed(1), 'slowest', worst + ' ms');
});
console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
