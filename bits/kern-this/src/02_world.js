// ---------- THE OLD CINEMA DISTRICT ----------
// World is W x H logical pixels. The main architecture is painted once as
// material+tone IDs, then resolved twice: a dead night palette and a restored,
// amber-lit palette. A light field built from the signs that have been
// restored decides, through a Bayer threshold, which palette each pixel takes,
// so light spreads across stone in deliberate dither steps.

const W = 380, H = 600;
const STREET = 446;     // building line / top of the pavement
const CURB = 454;       // pavement edge; road below

const MAT = { STONE: 1, BRICK: 2, HOTEL: 3, METAL: 4, GLASS: 5, ROAD: 6, PAVE: 7, DEEP: 8, DECO: 9, CREAM: 10, FILL: 11 };
const id = (m, t) => m * 4 + t;
// [dead night tones 0..3], [restored tones 0..3]
const MATPAL = {
  [MAT.STONE]: [['#1b1a31', '#26253f', '#322f4d', '#423c5d'], ['#2a2034', '#4d3040', '#8a4a3c', '#d8823f']],
  [MAT.BRICK]: [['#191830', '#22213b', '#2c2a47', '#383452'], ['#261d30', '#3f2a3a', '#6e3d38', '#b95739']],
  [MAT.HOTEL]: [['#171c2c', '#1e2637', '#283545', '#364857'], ['#211f33', '#353246', '#5a5058', '#b9784a']],
  [MAT.METAL]: [['#101022', '#18182c', '#24233b', '#34324f'], ['#1a1424', '#2e2230', '#6a3a2e', '#e98a43']],
  [MAT.GLASS]: [['#121226', '#191934', '#232345', '#33335b'], ['#1a1628', '#2a2236', '#45303e', '#7a4a44']],
  [MAT.ROAD]:  [['#121126', '#17162d', '#1d1c37', '#262544'], ['#18142a', '#221a30', '#33243a', '#5a3438']],
  [MAT.PAVE]:  [['#1a1932', '#21203b', '#2a2846', '#363352'], ['#241c30', '#36283a', '#5e3a3a', '#a65238']],
  [MAT.DEEP]:  [['#0c0b1c', '#0f0e21', '#131227', '#18172e'], ['#120e1c', '#171222', '#1e1628', '#261a2e']],
  [MAT.DECO]:  [['#2a2640', '#3a3452', '#4a4262', '#5a5070'], ['#6a3a2a', '#b95739', '#e98a43', '#f6c66a']],
  [MAT.CREAM]: [['#2c2a44', '#38354f', '#46425e', '#56506c'], ['#7a5a46', '#b98a5a', '#e8c48a', '#fbe3b0']],
  [MAT.FILL]:  [['#141327', '#1a1930', '#21203a', '#2a2845'], ['#1c1628', '#281e32', '#3a2a3a', '#5a3a3c']],
};

function buildWorld(seed) {
  const R = rng(seed);
  const ids = new Px(W, H);           // material ids for the main layer (0 = empty)
  const windows = [];                 // dynamic lit windows {layer, x,y,w,h, th, tint, seed}
  const P = (x, y, w, h, m, t) => ids.rect(x, y, w, h, id(m, t));
  const sky = paintSky(R), far = paintFar(R, windows), mid = paintMid(R, windows);

  // ---------- road & pavement ----------
  P(0, STREET, W, CURB - STREET, MAT.PAVE, 1);
  for (let x = 0; x < W; x += 14) P(x, STREET, 1, CURB - STREET, MAT.PAVE, 0);
  P(0, STREET, W, 1, MAT.PAVE, 2);
  P(0, CURB, W, 2, MAT.PAVE, 3); P(0, CURB + 2, W, 1, MAT.PAVE, 0);
  P(0, CURB + 3, W, H - CURB - 3, MAT.ROAD, 1);
  // tram rails and worn lane paint, very low contrast
  for (const ry of [500, 506, 548, 554]) P(0, ry, W, 1, MAT.ROAD, 2);
  for (let x = 6; x < W; x += 30) P(x, 527, 14, 1, MAT.ROAD, 3);
  // cobble texture: sparse ordered speckle
  for (let y = CURB + 4; y < H; y++) for (let x = 0; x < W; x++) if (((x * 7 + y * 13) % 23) === 0 && R() < 0.5) ids.set(x, y, id(MAT.ROAD, 0));

  // ---------- left filler and right filler ----------
  P(0, 150, 22, STREET - 150, MAT.FILL, 1); P(0, 150, 22, 3, MAT.FILL, 3);
  for (let y = 164; y < STREET - 20; y += 22) for (let x = 3; x < 20; x += 8) { P(x, y, 5, 12, MAT.GLASS, 1); windows.push({ layer: 'main', x, y, w: 5, h: 12, th: 0.55 + R() * 0.45, tint: R(), seed: R() * 100 }); }
  P(362, 190, 18, STREET - 190, MAT.FILL, 1); P(362, 190, 18, 2, MAT.FILL, 3);
  for (let y = 200; y < STREET - 20; y += 20) { P(367, y, 6, 11, MAT.GLASS, 1); windows.push({ layer: 'main', x: 367, y, w: 6, h: 11, th: 0.5 + R() * 0.5, tint: R(), seed: R() * 100 }); }

  paintStation(ids, P, R, windows);
  paintHotel(ids, P, R, windows);
  paintCinema(ids, P, R, windows);

  return { ids, sky, far, mid, fg: paintFg(R), windows };
}

// ---------- STATION (left): giant arched window, departure board, inscription ----------
const STATION = { x: 22, w: 112, top: 118 };
const BIGWIN = { x: 38, y: 132, w: 80, h: 112 };
function paintStation(ids, P, R, windows) {
  const { x, w, top } = STATION;
  P(x, top, w, STREET - top, MAT.BRICK, 1);
  // gable with clock
  for (let j = 0; j < 18; j++) P(x + 30 + j, top - j, w - 60 - j * 2, 1, MAT.BRICK, 1);
  P(x, top, w, 3, MAT.BRICK, 3); P(x, top + 3, w, 1, MAT.BRICK, 0);
  P(x - 2, top - 1, w + 4, 2, MAT.METAL, 2);
  ids.ellipse(x + w / 2, top - 6, 7, 7, id(MAT.METAL, 1));
  ids.ellipse(x + w / 2, top - 6, 5, 5, id(MAT.CREAM, 1));
  P(x + w / 2, top - 10, 1, 4, MAT.METAL, 0); P(x + w / 2, top - 6, 3, 1, MAT.METAL, 0);
  // brick coursing, very quiet
  for (let y = top + 6; y < STREET; y += 4) for (let xx = x + ((y >> 2) & 1) * 3; xx < x + w; xx += 6) ids.set(xx, y, id(MAT.BRICK, 0));
  // pilasters
  for (const px of [x + 2, x + w - 8]) { P(px, top + 4, 6, STREET - top - 4, MAT.BRICK, 2); P(px, top + 4, 1, STREET - top - 4, MAT.BRICK, 3); }
  // the giant window: deep reveal, glass, tracery
  const B = BIGWIN;
  ids.arch(B.x - 4, B.y - 4, B.w + 8, B.h + 8, id(MAT.BRICK, 3));
  ids.arch(B.x - 2, B.y - 2, B.w + 4, B.h + 4, id(MAT.BRICK, 0));
  ids.arch(B.x, B.y, B.w, B.h, id(MAT.GLASS, 1));
  for (let j = 0; j < B.h; j += 1) for (let i = 0; i < B.w; i++) if (ids.get(B.x + i, B.y + j) === id(MAT.GLASS, 1) && ((i + j) % 9 === 0)) ids.set(B.x + i, B.y + j, id(MAT.GLASS, 2));
  // mullions & transoms
  for (const mx of [B.x + 19, B.x + 39, B.x + 59]) P(mx, B.y + 14, 2, B.h - 14, MAT.METAL, 1);
  for (let ty = B.y + 52; ty < B.y + B.h; ty += 20) P(B.x, ty, B.w, 1, MAT.METAL, 1);
  // tracery rose in the arch
  ids.ellipse(B.x + 40, B.y + 24, 13, 13, id(MAT.METAL, 1));
  ids.ellipse(B.x + 40, B.y + 24, 11, 11, id(MAT.GLASS, 1));
  ids.ellipse(B.x + 40, B.y + 24, 3, 3, id(MAT.METAL, 1));
  for (let a = 0; a < 8; a++) { const ca = Math.cos(a * Math.PI / 4), sa = Math.sin(a * Math.PI / 4); ids.line(B.x + 40 + ca * 3, B.y + 24 + sa * 3, B.x + 40 + ca * 11, B.y + 24 + sa * 11, id(MAT.METAL, 1)); }
  P(B.x - 6, B.y + B.h, B.w + 12, 3, MAT.BRICK, 3); P(B.x - 6, B.y + B.h + 3, B.w + 12, 1, MAT.BRICK, 0);
  // the giant window glows as a block (dynamic): registered as a big window
  windows.push({ layer: 'main', big: true, x: B.x, y: B.y, w: B.w, h: B.h, th: 0, tint: 0.5, seed: 1 });
  // platform girder: departure board hangs from it
  P(x - 4, 252, w + 8, 6, MAT.METAL, 1); P(x - 4, 252, w + 8, 1, MAT.METAL, 3); P(x - 4, 257, w + 8, 1, MAT.METAL, 0);
  for (let gx = x - 2; gx < x + w + 2; gx += 6) { ids.line(gx, 258, gx + 3, 262, id(MAT.METAL, 2)); ids.line(gx + 3, 262, gx + 6, 258, id(MAT.METAL, 2)); }
  P(x - 4, 262, w + 8, 2, MAT.METAL, 1);
  // hanger rods for the board
  P(42, 264, 1, 8, MAT.METAL, 2); P(114, 264, 1, 8, MAT.METAL, 2);
  // inscription band (dynamic carving drawn by the sign)
  P(x + 8, 332, w - 16, 22, MAT.BRICK, 2); P(x + 8, 332, w - 16, 1, MAT.BRICK, 3); P(x + 8, 353, w - 16, 1, MAT.BRICK, 0);
  // arcade: three arches at street level
  for (let k = 0; k < 3; k++) {
    const ax = x + 12 + k * 31;
    ids.arch(ax - 2, 362, 28, STREET - 362, id(MAT.BRICK, 3));
    ids.arch(ax, 364, 24, STREET - 364, id(MAT.DEEP, 1));
    P(ax + 2, 392, 20, STREET - 392, MAT.GLASS, 1);
    P(ax + 11, 392, 2, STREET - 392, MAT.METAL, 1);
    windows.push({ layer: 'main', x: ax + 2, y: 392, w: 20, h: STREET - 392, th: 0.62, tint: 0.8, seed: k * 7, door: true });
  }
}

// ---------- HOTEL (right): billboard on the roof, blade sign, record shop ----------
const HOTEL = { x: 252, w: 110, top: 160 };
function paintHotel(ids, P, R, windows) {
  const { x, w, top } = HOTEL;
  P(x, top, w, STREET - top, MAT.HOTEL, 1);
  P(x - 2, top - 3, w + 4, 3, MAT.HOTEL, 3); P(x - 2, top, w + 4, 1, MAT.HOTEL, 0);
  // storey bands
  for (let y = top + 34; y < 340; y += 36) { P(x, y, w, 2, MAT.HOTEL, 2); P(x, y + 2, w, 1, MAT.HOTEL, 0); }
  // windows (skip the blade column)
  for (let y = top + 10; y < 330; y += 36) for (let c = 0; c < 4; c++) {
    const wx = x + 34 + c * 19; if (wx > x + w - 12) continue;
    P(wx - 1, y - 1, 12, 22, MAT.HOTEL, 0); P(wx, y, 10, 20, MAT.GLASS, 1); P(wx, y + 9, 10, 1, MAT.METAL, 1); P(wx + 5, y, 1, 20, MAT.METAL, 1);
    P(wx - 2, y + 20, 14, 2, MAT.HOTEL, 3);
    windows.push({ layer: 'main', x: wx, y, w: 10, h: 20, th: 0.2 + R() * 0.75, tint: R(), seed: R() * 100, figure: R() < 0.18 });
  }
  // fire escape on the far right
  for (let y = top + 30; y < 340; y += 36) { P(x + w - 14, y, 14, 1, MAT.METAL, 2); for (let i = 0; i < 14; i += 3) P(x + w - 14 + i, y - 6, 1, 6, MAT.METAL, 1); ids.line(x + w - 13, y + 1, x + w - 2, y + 35, id(MAT.METAL, 1)); }
  // roof: water tank silhouette and billboard scaffold
  P(330, 128, 22, 30, MAT.METAL, 1); P(330, 128, 22, 2, MAT.METAL, 2); for (let i = 0; i < 22; i += 5) P(330 + i, 130, 1, 28, MAT.METAL, 0);
  for (let j = 0; j < 8; j++) P(331 + j, 120 + j, 20 - j * 2, 1, MAT.METAL, 1);
  for (const lx of [262, 300, 338]) { P(lx, 140, 2, top - 140, MAT.METAL, 1); ids.line(lx, 150, lx + 18, 140, id(MAT.METAL, 1)); }
  // blade sign brackets on the wall
  P(x + 2, 192, 26, 2, MAT.METAL, 2); P(x + 2, 320, 26, 2, MAT.METAL, 2);
  // shop fascia, awning, window
  P(x + 4, 352, w - 8, 26, MAT.DEEP, 2); P(x + 4, 352, w - 8, 1, MAT.METAL, 3); P(x + 4, 377, w - 8, 1, MAT.METAL, 0);
  for (let i = 0; i < w - 8; i++) { const stripe = ((i >> 3) & 1) ? MAT.DECO : MAT.HOTEL; P(x + 4 + i, 380, 1, 7, stripe, 1); }
  for (let i = 0; i < w - 8; i += 2) ids.set(x + 4 + i, 387, id(MAT.METAL, 1));
  P(x + 10, 392, 62, STREET - 394, MAT.GLASS, 1); P(x + 8, 390, 66, 2, MAT.METAL, 2); P(x + 8, STREET - 4, 66, 4, MAT.HOTEL, 3);
  windows.push({ layer: 'main', x: x + 10, y: 392, w: 62, h: STREET - 396, th: 0.36, tint: 0.9, seed: 3, shop: true });
  P(x + 78, 394, 20, STREET - 394, MAT.METAL, 1); P(x + 80, 396, 16, STREET - 396, MAT.GLASS, 1);
  windows.push({ layer: 'main', x: x + 80, y: 396, w: 16, h: STREET - 396, th: 0.36, tint: 0.7, seed: 5, door: true });
}

// ---------- CINEMA (centre) ----------
const CIN = { x: 132, w: 120, top: 150 };
function paintCinema(ids, P, R, windows) {
  const { x, w, top } = CIN, cx = x + w / 2;
  // stepped deco tower
  P(cx - 22, 96, 44, top - 96, MAT.STONE, 1);
  P(cx - 16, 80, 32, 16, MAT.STONE, 1); P(cx - 10, 66, 20, 14, MAT.STONE, 1); P(cx - 4, 56, 8, 10, MAT.STONE, 2);
  P(cx - 23, 96, 46, 2, MAT.STONE, 3); P(cx - 17, 80, 34, 2, MAT.STONE, 3); P(cx - 11, 66, 22, 2, MAT.STONE, 3);
  P(cx - 1, 26, 2, 30, MAT.METAL, 2);
  for (let fx = cx - 18; fx <= cx + 16; fx += 6) { P(fx, 100, 2, top - 100, MAT.STONE, 2); P(fx + 2, 100, 1, top - 100, MAT.STONE, 0); }
  for (let fx = cx - 12; fx <= cx + 10; fx += 6) { P(fx, 84, 2, 12, MAT.STONE, 2); }
  // sunburst plaque on the tower
  ids.ellipse(cx, 122, 10, 10, id(MAT.DECO, 0));
  for (let a = 0; a < 12; a++) { const an = Math.PI + a * Math.PI / 11; ids.line(cx, 122, cx + Math.cos(an) * 10, 122 + Math.sin(an) * 10, id(MAT.DECO, 2)); }
  P(cx - 10, 122, 21, 10, MAT.STONE, 1);
  // main block
  P(x, top, w, STREET - top, MAT.STONE, 1);
  P(x - 3, top, w + 6, 4, MAT.STONE, 3); P(x - 3, top + 4, w + 6, 1, MAT.STONE, 0);
  for (let i = 0; i < w + 6; i += 4) P(x - 3 + i, top + 5, 2, 2, MAT.STONE, 2);
  // side piers
  for (const px of [x, x + w - 8]) { P(px, top + 7, 8, STREET - top - 7, MAT.STONE, 2); P(px, top + 7, 1, STREET - top - 7, MAT.STONE, 3); P(px + 7, top + 7, 1, STREET - top - 7, MAT.STONE, 0); }
  // crown sign housing (letters drawn live)
  P(x + 4, 160, w - 8, 48, MAT.METAL, 0);
  P(x + 4, 160, w - 8, 1, MAT.METAL, 2); P(x + 4, 207, w - 8, 1, MAT.METAL, 0);
  for (const bx of [x + 12, x + w - 14]) P(bx, 156, 2, 4, MAT.METAL, 2);
  // deco zig-zag band
  for (let i = 0; i < w - 16; i++) { const zz = Math.abs(((i % 8) - 4)); ids.set(x + 8 + i, 213 + (zz >> 1), id(MAT.DECO, 1)); }
  P(x + 8, 210, w - 16, 1, MAT.STONE, 3); P(x + 8, 218, w - 16, 1, MAT.STONE, 0);
  // three tall arched windows
  for (let k = 0; k < 3; k++) {
    const wx = x + 14 + k * 34;
    ids.arch(wx - 2, 224, 26, 106, id(MAT.STONE, 3));
    ids.arch(wx, 226, 22, 104, id(MAT.GLASS, 1));
    for (let ty = 250; ty < 330; ty += 14) P(wx, ty, 22, 1, MAT.METAL, 1);
    P(wx + 7, 236, 1, 94, MAT.METAL, 1); P(wx + 14, 236, 1, 94, MAT.METAL, 1);
    P(wx - 2, 330, 26, 2, MAT.STONE, 3);
    windows.push({ layer: 'main', arch: true, x: wx, y: 226, w: 22, h: 104, th: 0, tint: 0.4, seed: k, cinema: k });
  }
  // canopy support rods
  ids.line(x + 10, 300, x - 8, 334, id(MAT.METAL, 2)); ids.line(x + w - 10, 300, x + w + 8, 334, id(MAT.METAL, 2));
  // canopy box (readerboard face drawn live)
  P(x - 14, 334, w + 28, 44, MAT.METAL, 0);
  P(x - 14, 334, w + 28, 3, MAT.METAL, 2); P(x - 14, 375, w + 28, 3, MAT.METAL, 2);
  P(x - 16, 378, w + 32, 4, MAT.METAL, 1); P(x - 16, 381, w + 32, 1, MAT.METAL, 0);
  // entrance: doors, poster light boxes, steps
  P(x + 8, 386, w - 16, STREET - 386, MAT.DEEP, 1);
  for (let k = 0; k < 4; k++) {
    const dx = x + 32 + k * 15;
    P(dx, 392, 13, STREET - 392, MAT.METAL, 1); P(dx + 2, 394, 9, STREET - 398, MAT.GLASS, 1); P(dx + 6, 410, 1, 6, MAT.DECO, 1);
    windows.push({ layer: 'main', x: dx + 2, y: 394, w: 9, h: STREET - 398, th: 0, tint: 0.85, seed: k, door: true, cinemaDoor: true });
  }
  for (const px of [x + 12, x + w - 28]) {
    P(px - 1, 390, 18, 40, MAT.DECO, 0); P(px, 391, 16, 38, MAT.CREAM, 0);
    windows.push({ layer: 'main', x: px, y: 391, w: 16, h: 38, th: 0, tint: 0.95, seed: px, poster: true });
  }
  P(x + 4, STREET - 4, w - 8, 2, MAT.STONE, 2); P(x + 2, STREET - 2, w - 4, 2, MAT.STONE, 3);
}

// ---------- SKY ----------
function paintSky(R) {
  const px = new Px(W, H);
  // band colours from zenith to horizon glow; dithered transitions
  const bands = ['#14132a', '#1b1a35', '#24243E', '#2c2a48', '#353452', '#423d5e', '#514767', '#5e5070', '#77718F'];
  const top = 0, bot = 470;
  for (let y = 0; y < H; y++) {
    const t = clamp((y - top) / (bot - top), 0, 1) * (bands.length - 1);
    const i = Math.floor(t), f = t - i;
    const a = rgba32(bands[i]), b = rgba32(bands[Math.min(bands.length - 1, i + 1)]);
    for (let x = 0; x < W; x++) px.data[y * W + x] = f > bayer(x, y) ? b : a;
  }
  // long thin cloud bars, lit from below by the city
  for (let k = 0; k < 9; k++) {
    const cy = 40 + R() * 260, cx = R() * W, len = 40 + R() * 120;
    for (let j = 0; j < 3; j++) px.drect(cx - len / 2 + j * 6, cy + j, len - j * 12, 1, rgba32(j === 2 ? '#6a5a78' : '#3e3858'), 0.85 - j * 0.2);
  }
  // stars, sparse, only high up
  for (let k = 0; k < 70; k++) { const y = R() * 200; px.set(R() * W, y, rgba32(R() < 0.2 ? '#F6C66A' : '#9a94b4')); }
  // moon, low contrast
  px.ellipse(310, 46, 9, 9, rgba32('#cfc3c8'));
  px.ellipse(314, 43, 8, 8, rgba32('#1b1a35'));
  return px.toCanvas();
}

// ---------- FAR skyline (atmospheric, lighter violet) ----------
function paintFar(R, windows) {
  const px = new Px(W, H);
  const c0 = rgba32('#3c3658'), c1 = rgba32('#453e62'), c2 = rgba32('#4d4569');
  let x = -10;
  while (x < W + 10) {
    const w = 14 + Math.floor(R() * 26), top = 170 + Math.floor(R() * 150);
    px.rect(x, top, w, STREET - top, c0);
    px.rect(x, top, w, 1, c2);
    if (R() < 0.3) { px.rect(x + (w >> 1) - 1, top - 18, 2, 18, c0); }
    if (R() < 0.25) { for (let j = 0; j < 10; j++) px.rect(x + j, top - 10 + j, w - j * 2, 1, c1); }
    for (let yy = top + 6; yy < STREET - 10; yy += 7) for (let xx = x + 3; xx < x + w - 3; xx += 5)
      if (R() < 0.5) windows.push({ layer: 'far', x: xx, y: yy, w: 2, h: 3, th: R(), tint: R(), seed: R() * 100 });
    x += w + Math.floor(R() * 4);
  }
  // a far clock tower, centred a little left
  px.rect(76, 120, 18, 200, c1); px.rect(80, 100, 10, 20, c1); px.rect(84, 80, 2, 20, c1);
  px.ellipse(85, 132, 5, 5, rgba32('#5a5070'));
  windows.push({ layer: 'far', x: 81, y: 128, w: 9, h: 9, th: 0.15, tint: 0.2, seed: 11, clock: true });
  // gasometer frame on the right
  for (let i = 0; i < 5; i++) px.rect(300 + i * 12, 230, 1, 90, c2);
  px.rect(298, 230, 50, 1, c2); px.rect(298, 270, 50, 1, c2);
  return px.toCanvas();
}

// ---------- MID: closer, darker; the elevated railway viaduct ----------
function paintMid(R, windows) {
  const px = new Px(W, H);
  const c0 = rgba32('#24233f'), c1 = rgba32('#2b2948'), c2 = rgba32('#3a3656');
  const blocks = [[-6, 150, 40], [36, 196, 30], [118, 120, 34], [160, 170, 40], [214, 104, 44], [270, 150, 34], [312, 90, 40], [350, 176, 40]];
  for (const [bx, top, w] of blocks) {
    px.rect(bx, top, w, STREET - top, c0); px.rect(bx, top, w, 2, c2);
    for (let yy = top + 8; yy < STREET - 8; yy += 11) for (let xx = bx + 4; xx < bx + w - 4; xx += 7)
      if (R() < 0.55) { px.rect(xx, yy, 3, 5, c1); windows.push({ layer: 'mid', x: xx, y: yy, w: 3, h: 5, th: R(), tint: R(), seed: R() * 100 }); }
  }
  // a spire and a radio mast
  px.rect(232, 60, 6, 44, c0); px.rect(234, 36, 2, 24, c0);
  px.rect(330, 50, 2, 40, c2);
  // the elevated railway, crossing behind everything at mid height
  const vy = 300;
  px.rect(0, vy, W, 5, c2); px.rect(0, vy + 5, W, 2, c0);
  for (let x = 0; x < W; x += 34) { px.rect(x, vy + 7, 5, STREET - vy - 7, c0); px.rect(x + 1, vy + 7, 1, STREET - vy - 7, c1); }
  for (let x = 0; x < W; x += 8) { px.line(x, vy + 7, x + 4, vy + 14, c1); px.line(x + 4, vy + 14, x + 8, vy + 7, c1); }
  return px.toCanvas();
}

// ---------- FOREGROUND: lamp posts, kiosk, wires, bollards ----------
const LAMPS = [
  { x: 14, y: 364, th: 0.25 }, { x: 128, y: 364, th: 0.12 }, { x: 258, y: 364, th: 0.42 }, { x: 368, y: 364, th: 0.75 },
];
function paintFg(R) {
  const px = new Px(W, H);
  const k = rgba32('#0b0a18'), k2 = rgba32('#171628'), k3 = rgba32('#23213a');
  for (const L of LAMPS) {
    px.rect(L.x - 1, L.y + 4, 3, STREET + 6 - L.y - 4, k); px.rect(L.x - 3, STREET + 3, 7, 4, k);
    px.rect(L.x - 4, L.y - 2, 9, 3, k); px.rect(L.x - 3, L.y + 1, 7, 3, k2); px.rect(L.x, L.y - 5, 1, 3, k);
    px.rect(L.x - 2, L.y + 20, 5, 1, k3);
  }
  // kiosk silhouette by the station
  px.rect(80, 416, 28, STREET + 6 - 416, k); px.rect(76, 412, 36, 4, k); px.rect(82, 420, 24, 10, k2);
  // bollards
  for (const bx of [150, 172, 208, 230]) { px.rect(bx, STREET - 2, 4, 10, k); px.rect(bx, STREET - 3, 4, 1, k3); }
  // overhead tram wires, sagging catenaries high across the street
  for (const [y0, sag] of [[40, 16], [52, 12]]) {
    for (let x = 0; x < W; x++) { const t = x / W; const y = Math.round(y0 + sag * 4 * t * (1 - t) + Math.sin(x * 0.02) * 1.2); px.set(x, y, k2); }
  }
  for (const hx of [70, 200, 320]) px.rect(hx, 46, 1, 18, k2);
  return px.toCanvas();
}

// Resolve the id buffer through a light field into the composite main layer.
function resolveMain(ids, field, out) {
  const N = W * H, d = ids.data;
  const pal = {};
  for (const m in MATPAL) for (let t = 0; t < 4; t++) {
    const dk = MATPAL[m][0][t], lt = MATPAL[m][1][t];
    pal[m * 4 + t] = [rgba32(dk), rgba32(mix(dk, lt, 0.5)), rgba32(lt)];
  }
  for (let i = 0; i < N; i++) {
    const v = d[i]; if (!v) { out[i] = 0; continue; }
    const p = pal[v]; if (!p) { out[i] = 0; continue; }
    const x = i % W, y = (i / W) | 0;
    const L = field[i] * 2.2 + (bayer(x, y) - 0.5) * 0.8;
    out[i] = L < 0.5 ? p[0] : L < 1.5 ? p[1] : p[2];
  }
}
