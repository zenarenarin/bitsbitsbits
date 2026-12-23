// Palette and brushes. Everything drawn on screen is painted with these.
const INK = {
  pine: '#263c32', parchment: '#f3e6ca', vermilion: '#b54e37', wine: '#56313a', teal: '#637c79', antique: '#ebcb91',
  paper: '#f8efd9', paperDeep: '#e2cfa8', ink: '#2c1c20', wineDeep: '#3b2028', wineLit: '#7b4650', pineDeep: '#1a2a26', gold: '#b98a3c', goldDeep: '#7d5a2a', brass: '#d6ad62',
  wood: '#54392c', woodLit: '#946b48', bark: '#36251f',
  burgundy: '#56313a', forest: '#263c32', iceDeep: '#4e6c72' // names the run uses for its floating notes
};
const RISK = ['#4d7a63', '#c4842d', '#b8432c'];

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(lerp(v, q[i], t)).toString(16).padStart(2, '0')).join(''); };
const fade = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

class Brush {
  constructor(g, seed) { this.g = g; this.r = seeded(seed); }
  n(a) { return (this.r() - 0.5) * 2 * a; }
  between(a, b) { return lerp(a, b, this.r()); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }

  // one pointed stroke, pulled down by its own weight: needles, fibres, petals
  needle(x, y, ang, len, w, droop, col) {
    const g = this.g, c = Math.cos(ang), s = Math.sin(ang), tx = x + c * len, ty = y + s * len + droop, mx = x + c * len * 0.55, my = y + s * len * 0.55 + droop * 0.18, nx = -s * w / 2, ny = c * w / 2;
    g.fillStyle = col; g.beginPath(); g.moveTo(x + nx * 0.5, y + ny * 0.5); g.quadraticCurveTo(mx + nx * 1.5, my + ny * 1.5, tx, ty); g.quadraticCurveTo(mx - nx * 1.5, my - ny * 1.5, x - nx * 0.5, y - ny * 0.5); g.fill();
  }
  // a flat, slightly dry brush: ragged ends, a few bristle lines left in it
  swipe(x, y, ang, len, w, col, alpha) {
    const g = this.g, k = 4; g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha *= alpha; g.fillStyle = col; g.beginPath();
    for (let i = 0; i <= k; i++) g.lineTo(-len / 2 + this.n(len * 0.07), -w / 2 + w * i / k);
    g.quadraticCurveTo(this.n(len * 0.2), w / 2 + this.n(w * 0.12), len / 2, w / 2);
    for (let i = k; i >= 0; i--) g.lineTo(len / 2 + this.n(len * 0.09), -w / 2 + w * i / k);
    g.fill(); g.globalAlpha *= 0.5; for (let i = 0; i < 3; i++) { const v = this.n(w * 0.46), e = len / 2 * this.between(0.9, 1.12); g.fillRect(-e, v, e * 2, w * 0.05); }
    g.restore();
  }
  // a cut-paper shape: straight sides that are never quite straight
  shape(pts, wob, col) {
    const g = this.g; g.beginPath();
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 14)); for (let k = 0; k < n; k++) g.lineTo(lerp(p[0], q[0], k / n) + this.n(wob), lerp(p[1], q[1], k / n) + this.n(wob)); });
    g.closePath(); if (col) { g.fillStyle = col; g.fill(); }
  }
  blob(x, y, rx, ry, col, wob) { const g = this.g; g.fillStyle = col; g.beginPath(); for (let i = 0; i < 18; i++) { const t = i / 18 * 6.283, k = 1 + this.n(wob === undefined ? 0.03 : wob); g.lineTo(x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k); } g.closePath(); g.fill(); }
  line(pts, w, col) { const g = this.g; g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => { if (!i) return g.moveTo(p[0], p[1]); const o = pts[i - 1]; g.quadraticCurveTo(o[0], o[1], (o[0] + p[0]) / 2, (o[1] + p[1]) / 2); if (i === pts.length - 1) g.lineTo(p[0], p[1]); }); g.stroke(); }
}

// Something painted once and stamped every frame. (ox, oy): where its own origin sits inside it. res: pixels per unit.
class Sprite {
  constructor(w, h, ox, oy, res, seed, paint) {
    const off = typeof OffscreenCanvas !== 'undefined'; if (!off) res = Math.min(res, 510 / Math.max(w, h)); // Plethora's own sprites stop at 512 px: softer on old phones, never missing
    Object.assign(this, { w, h, ox, oy, res });
    const width = Math.max(1, Math.ceil(w * res)), height = Math.max(1, Math.ceil(h * res)), draw = g => { g.save(); g.scale(res, res); g.translate(ox, oy); paint(g, new Brush(g, seed)); g.restore(); };
    if (off) { this.c = new OffscreenCanvas(width, height); draw(this.c.getContext('2d')); } else this.c = Sprite.host.visual.sprite.custom({ width, height, draw }, { maxSize: 512, maxDpr: 1 }).canvas();
  }
  // where the paint is, for each strip between the given edges: across (columns) or down (rows of a sprite bent the other way)
  extent(edges, down) {
    const { width: W, height: H } = this.c, px = this.c.getContext('2d').getImageData(0, 0, W, H).data, lim = down ? H : W, far = down ? W : H, off = down ? this.oy : this.ox, back = down ? this.ox : this.oy, out = [];
    for (let i = 0; i < edges.length - 1; i++) {
      const p = clamp(Math.floor((Math.min(edges[i], edges[i + 1]) + off) * this.res), 0, lim), q = clamp(Math.ceil((Math.max(edges[i], edges[i + 1]) + off + 1) * this.res), 0, lim); let a = far, z = 0;
      for (let u = p; u < q; u += 2) for (let v = 0; v < far; v += 2) if (px[(down ? u * W + v : v * W + u) * 4 + 3] > 8) { if (v < a) a = v; if (v > z) z = v; }
      out.push(a > z ? [0, 1 / this.res] : [Math.max(0, a - 3) / this.res - back, Math.min(far, z + 4) / this.res - back]);
    }
    return out;
  }
  draw(g, x, y) { g.drawImage(this.c, x - this.ox, y - this.oy, this.c.width / this.res, this.c.height / this.res); }
  // Bend it along a curve. pts[i] is where the sprite's x = xs[i] belongs; down is where its y axis points.
  // Each strip is sheared, not turned, so neighbours share an edge exactly and every point of the curve is hit.
  // rows(i): the part of strip i that has paint in it, [top, bottom] in the sprite's own units; the rest is not touched.
  bend(g, pts, xs, down, rows) {
    for (let i = 0; i < pts.length - 1; i++) {
      const P = pts[i], Q = pts[i + 1], dx = xs[i + 1] - xs[i], more = i < pts.length - 2 ? 0.8 : 0, [t, b] = rows[i];
      g.save(); g.transform((Q.x - P.x) / dx, (Q.y - P.y) / dx, down.x, down.y, P.x, P.y);
      g.drawImage(this.c, (xs[i] + this.ox) * this.res, (t + this.oy) * this.res, (dx + more) * this.res, (b - t) * this.res, 0, t, dx + more, b - t); g.restore();
    }
  }
}
