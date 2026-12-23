// Seeded maze with half-turn symmetry: whatever one player faces, the other faces too.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMaze(seed) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const maze = tryMaze((seed + Math.imul(attempt, 0x9E3779B1)) >>> 0);
    if (maze) { maze.seed = seed; return maze; }
  }
  throw new Error('No playable maze for seed ' + seed);
}

function tryMaze(seed) {
  const { cols, rows } = CFG, N = cols * rows, rnd = seededRandom(seed);
  const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const key = (i, j) => Math.min(i, j) * N + Math.max(i, j);
  const twin = ([i, j]) => [N - 1 - i, N - 1 - j];

  const open = new Set(), edges = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c + 1 < cols) edges.push([i, i + 1]);
    if (r + 1 < rows) edges.push([i, i + cols]);
  }
  const openPair = e => { open.add(key(e[0], e[1])); const t = twin(e); open.add(key(t[0], t[1])); };

  // Spanning pass: open an edge and its twin whenever the edge joins two separate regions.
  const parent = Array.from({ length: N }, (_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (const e of shuffle(edges.slice())) {
    if (find(e[0]) === find(e[1])) continue;
    openPair(e);
    parent[find(e[0])] = find(e[1]);
    const t = twin(e); parent[find(t[0])] = find(t[1]);
  }

  // Loop pass: remove most dead ends and a few more walls, so there are several routes and angles.
  const isOpen = (i, j) => open.has(key(i, j));
  const around = i => {
    const c = i % cols, r = (i - c) / cols, out = [];
    if (c > 0) out.push(i - 1); if (c + 1 < cols) out.push(i + 1);
    if (r > 0) out.push(i - cols); if (r + 1 < rows) out.push(i + cols);
    return out;
  };
  for (let i = 0; i < N / 2; i++) {
    if (around(i).filter(j => isOpen(i, j)).length > 1 || rnd() > 0.65) continue;
    openPair([i, shuffle(around(i).filter(j => !isOpen(i, j)))[0]]);
  }
  for (const e of edges) if (!isOpen(e[0], e[1]) && rnd() < 0.02) openPair(e);

  const distances = from => {
    const d = new Array(N).fill(-1), queue = [from]; d[from] = 0;
    for (let q = 0; q < queue.length; q++) for (const j of around(queue[q])) if (d[j] < 0 && isOpen(queue[q], j)) { d[j] = d[queue[q]] + 1; queue.push(j); }
    return d;
  };
  if (distances(0).includes(-1)) return null;

  const maze = { cols, rows, isOpen, around, distances, rects: wallRects(cols, rows, isOpen), spawns: null };
  const center = i => ({ x: (i % cols) + 0.5, y: Math.floor(i / cols) + 0.5 });
  maze.center = center;

  // Spawns are twins of each other: far apart by road and out of each other's sight.
  for (const i of shuffle(Array.from({ length: N / 2 }, (_, k) => k))) {
    const a = center(i), b = center(N - 1 - i);
    if (distances(i)[N - 1 - i] < 7) continue;
    if (sweepCircle(a.x, a.y, b.x - a.x, b.y - a.y, 1, CFG.shell.r, maze.rects) === null) continue;
    const exit = center(around(i).find(j => isOpen(i, j)));
    const heading = Math.atan2(exit.y - a.y, exit.x - a.x);
    maze.spawnCells = [i, N - 1 - i];
    maze.spawns = [{ x: a.x, y: a.y, a: heading }, { x: b.x, y: b.y, a: wrapAngle(heading + Math.PI) }];
    return maze;
  }
  return null;
}

// Closed edges merged into the longest straight runs, so no seam exists mid-wall to catch on.
function wallRects(cols, rows, isOpen) {
  const h = CFG.wall / 2, rects = [];
  const vertical = (x, y0, y1) => rects.push({ x0: x - h, y0: y0 - h, x1: x + h, y1: y1 + h });
  const horizontal = (y, x0, x1) => rects.push({ x0: x0 - h, y0: y - h, x1: x1 + h, y1: y + h });
  vertical(0, 0, rows); vertical(cols, 0, rows); horizontal(0, 0, cols); horizontal(rows, 0, cols);
  const runs = (count, closed, add) => {
    for (let k = 0, from = -1; k <= count; k++) {
      const wall = k < count && closed(k);
      if (wall && from < 0) from = k;
      if (!wall && from >= 0) { add(from, k); from = -1; }
    }
  };
  for (let c = 1; c < cols; c++) runs(rows, r => !isOpen(r * cols + c - 1, r * cols + c), (a, b) => vertical(c, a, b));
  for (let r = 1; r < rows; r++) runs(cols, c => !isOpen((r - 1) * cols + c, r * cols + c), (a, b) => horizontal(r, a, b));
  return rects;
}
