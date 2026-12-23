// The town. Buildings are real boxes in a street seen through one fixed perspective; what is
// painted and what a sleigh can hit both come from the same projected outlines on the gameplay plane.
const VIEW = { vx: 200, vy: 500, f: 400, eye: 3.2 };
const project = (X, Y, Z) => [VIEW.vx + VIEW.f * X / Z, VIEW.vy - VIEW.f * (Y - VIEW.eye) / Z];
const worldX = (sx, z) => (sx - VIEW.vx) * z / VIEW.f;
const worldY = (sy, z) => (VIEW.vy - sy) * z / VIEW.f + VIEW.eye;
const units = (s, z) => s * z / VIEW.f;       // a length on the plane, as a length in the street at depth z

// A flat wall in the street: origin, a horizontal unit direction, height is always up. Old walls lean a little.
function wall(ox, oz, ex, ez, w, lean) { return { ox, oz, ex, ez, w, at(u, y) { return project(ox + ex * u + (lean || 0) * y, y, oz + ez * u); } }; }

// A house. sx: ridge position on the plane, top: ridge height on the plane, sw: front width on the plane.
// Roofs are drawn as seen from a little above the street, so their snow shows. `broad` turns the long slope to us.
function makeHouse(s) {
  const z = s.z, side = s.side, yaw = s.yaw, lean = s.lean || 0, near = -side;
  const w = units(s.sw, z), d = w * (s.depth || (s.broad ? 0.9 : 1.9));
  const ridge = worldY(s.top, z), rise = w * (s.pitch || 1.05), eave = ridge - rise, px = VIEW.f / z;
  const ex = Math.cos(yaw), ez = Math.sin(yaw) * side;           // along the front
  const bx = -Math.sin(yaw) * side, bz = Math.cos(yaw);          // away from the viewer
  const cx = worldX(s.sx, z) - lean * ridge, cz = z;
  const front = wall(cx - ex * w / 2, cz - ez * w / 2, ex, ez, w, lean);
  const flank = wall(cx + ex * near * w / 2, cz + ez * near * w / 2, bx, bz, d, lean);
  const F = (u, y) => front.at(u, y), eY = flank.at(0, eave)[1], drop = rise * px * 0.1;
  const flankTop = t => [flank.at(t, eave)[0], eY + drop * t / d];
  let ridgeAt, roofAt, frontPoly, flankPoly, roofPoly, perch;
  if (s.broad) {
    // Ridge runs along the front; the slope climbs back from the front eaves; the gable is on the flank.
    const back = d / 2, r0 = project(cx - ex * w / 2 + bx * back + lean * ridge, ridge, cz - ez * w / 2 + bz * back), r1 = project(cx + ex * w / 2 + bx * back + lean * ridge, ridge, cz + ez * w / 2 + bz * back);
    r0[1] = s.top - 1.5; r1[1] = s.top + 1.5;
    ridgeAt = t => [lerp(r0[0], r1[0], t / w), lerp(r0[1], r1[1], t / w)];
    roofAt = (t, q) => { const a = ridgeAt(t), b = F(t, eave); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    const apex = near < 0 ? r0 : r1;
    frontPoly = [F(0, 0), F(0, eave), F(w, eave), F(w, 0)];
    flankPoly = [flank.at(0, 0), flank.at(0, eave), apex, flankTop(d), flank.at(d, 0)];
    roofPoly = [r0, r1, F(w, eave), F(0, eave)];
    perch = ridgeAt(w * (near < 0 ? s.ct * 1.5 + 0.12 : 0.88 - s.ct * 1.5));
  } else {
    const apex = F(w / 2, ridge);
    ridgeAt = t => [project(cx + bx * t + lean * ridge, ridge, cz + bz * t)[0], apex[1] + drop * t / d];
    roofAt = (t, q) => { const a = ridgeAt(t), b = flankTop(t); return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    frontPoly = [F(0, 0), F(0, eave), apex, F(w, eave), F(w, 0)];
    flankPoly = [flank.at(0, 0), flankTop(0), flankTop(d), flank.at(d, 0)];
    roofPoly = [ridgeAt(0), ridgeAt(d), flankTop(d), flankTop(0)];
    perch = ridgeAt(d * s.ct); perch[0] += near * 2.2;
  }
  // Chimney: a square stack through the ridge.
  const cw = units(s.cw || 11, z), ch = units(s.ch || 17, z), qx = worldX(perch[0], z), ry = worldY(perch[1], z), foot = ry - rise * 0.2, head = ry + ch;
  const cf = wall(qx - ex * cw / 2, z - ez * cw / 2, ex, ez, cw), cn = wall(qx + ex * near * cw / 2, z + ez * near * cw / 2, bx, bz, cw);
  const stack = hull([cf.at(0, foot), cf.at(cw, foot), cf.at(0, head), cf.at(cw, head), cn.at(cw, foot), cn.at(cw, head)]);
  const mouth = project(qx + bx * cw / 2, head, z + bz * cw / 2);
  return {
    kind: 'house', broad: !!s.broad, z, side, near, w, d, px, eave, ridge, rise, front, flank, flankTop, ridgeAt, roofAt, frontPoly, flankPoly, roofPoly, spec: s,
    chimney: { cf, cn, cw, foot, head, x: mouth[0], y: mouth[1], drop: { x: mouth[0], y: mouth[1] - DROP_HEIGHT } },
    polys: [frontPoly, flankPoly, roofPoly, stack]
  };
}

// A church or clock tower: shaft, belfry, spire and corner pinnacles.
function makeTower(s) {
  const z = s.z, w = units(s.sw, z), side = s.sx < 200 ? 1 : -1, yaw = s.yaw || 0.5;
  const ex = Math.cos(yaw), ez = Math.sin(yaw) * side, bx = -Math.sin(yaw) * side, bz = Math.cos(yaw);
  const cx = worldX(s.sx, z), near = -side;
  const shaft = worldY(s.shaft, z), tip = worldY(s.top, z);
  // Centre of the plan sits on (cx, z).
  const box = (hw, y0, y1) => {
    const p = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const y of [y0, y1]) p.push(project(cx + ex * a * hw + bx * b * hw, y, z + ez * a * hw + bz * b * hw));
    return hull(p);
  };
  const hw = w / 2;
  const front = wall(cx - ex * hw - bx * hw, z - ez * hw - bz * hw, ex, ez, w);
  const flank = wall(cx + ex * near * hw - bx * hw, z + ez * near * hw - bz * hw, bx, bz, w);
  const apex = project(cx, tip, z);
  const corner = (a, b, y, k) => project(cx + (ex * a + bx * b) * hw * (k || 1), y, z + (ez * a + bz * b) * hw * (k || 1));
  const spire = hull([corner(-1, -1, shaft, 0.86), corner(1, -1, shaft, 0.86), corner(-1, 1, shaft, 0.86), corner(1, 1, shaft, 0.86), apex]);
  const pin = units(s.sw * 0.62, z);
  const pins = [[-1, -1], [1, -1], [near, 1]].map(([a, b]) => ({ base: corner(a, b, shaft, 0.92), tip: corner(a, b, shaft + pin, 0.92), w: s.sw * 0.13 }));
  const polys = [box(hw, 0, shaft), spire];
  for (const p of pins) polys.push([[p.base[0] - p.w, p.base[1]], [p.tip[0], p.tip[1]], [p.base[0] + p.w, p.base[1]]]);
  return { kind: 'tower', z, w, hw, shaft, tip, front, flank, near, side, corner, apex, pins, spec: s, polys, spire };
}

// A stone bridge joining twin towers into a city gate. Sleighs cross above it, between the spires.
function makeBridge(a, b, deckTop, deckBottom) {
  const z = Math.max(a.z, b.z) + 0.01;
  const x0 = a.spec.sx, x1 = b.spec.sx, mid = (x0 + x1) / 2;
  const half = (x1 - x0) / 2 - Math.max(a.spec.sw, b.spec.sw) * 0.5, poly = [[x0, deckTop], [mid, deckTop - 5], [x1, deckTop], [x1, deckBottom + half * 0.62]];
  for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14; poly.push([mid + Math.cos(t) * half, deckBottom + half * 0.62 - Math.sin(t) * half * 0.62]); }
  poly.push([x0, deckBottom + half * 0.62]);
  return { kind: 'bridge', z, x0, x1, mid, half, deckTop, deckBottom, polys: [poly], poly };
}

function makeTown(spec) {
  const houses = spec.houses.map(makeHouse), towers = (spec.towers || []).map(makeTower), bridges = [];
  for (const b of spec.bridges || []) bridges.push(makeBridge(towers[b.a], towers[b.b], b.top, b.bottom));
  // The far end of the street: small roofs, solid like the rest, but never a destination.
  const far = (spec.far || []).map(makeHouse); for (const h of far) h.far = true;
  const solids = houses.concat(towers, bridges, far).sort((p, q) => q.z - p.z);
  return { spec, houses, towers, bridges, far, solids, field: null };
}

// Signed clearance to the nearest building, sampled on a grid over the plane. Negative is inside.
const FIELD = { cell: 4, nx: 101, ny: 131 };
function* buildField(town) {
  const { cell, nx, ny } = FIELD, g = new Float32Array(nx * ny);
  const polys = [];
  for (const s of town.solids) for (const p of s.polys) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    polys.push({ p, x0, y0, x1, y1 });
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = i * cell, y = j * cell;
      let best = 70, inside = false;
      for (const o of polys) {
        const ox = Math.max(o.x0 - x, 0, x - o.x1), oy = Math.max(o.y0 - y, 0, y - o.y1);
        const lim = inside ? 1e9 : best;
        if (ox * ox + oy * oy >= lim * lim) continue;
        let m = 1e9; const p = o.p;
        for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const e = segDist2(x, y, p[a][0], p[a][1], p[b][0], p[b][1]); if (e < m) m = e; }
        m = Math.sqrt(m);
        if (inPoly(x, y, p)) { best = inside ? Math.max(best, m) : m; inside = true; }
        else if (!inside && m < best) best = m;
      }
      g[j * nx + i] = inside ? -best : best;
    }
    if (j % 12 === 11) yield;
  }
  town.field = g;
  return g;
}
function clearance(town, x, y) {
  const { cell, nx, ny } = FIELD, g = town.field;
  const fx = clamp(x / cell, 0, nx - 1.001), fy = clamp(y / cell, 0, ny - 1.001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * nx + i;
  return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + nx] * (1 - u) + g[k + nx + 1] * u) * v;
}
function clearanceGrad(town, x, y) {
  const h = 3, gx = clearance(town, x + h, y) - clearance(town, x - h, y), gy = clearance(town, x, y + h) - clearance(town, x, y - h);
  const l = hypot(gx, gy);
  return l > 1e-4 ? [gx / l, gy / l] : [0, -1];
}
