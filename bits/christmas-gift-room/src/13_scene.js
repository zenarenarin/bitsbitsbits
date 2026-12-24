// The room: wall, snow, tree, presents, snowfall, and the camera that moves between screens.

const STAGE = [0, 0, 5.2];       // where a present is made, wrapped and opened
const FOV = 22;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const clamp01 = t => Math.max(0, Math.min(1, t));

// Places under the tree, filled in this order: [x, z, turn, scale]
const SLOTS = [
  [-1.52, 2.35, .42, .98], [1.12, 2.45, .30, .9], [-.42, 2.95, .22, .68], [2.12, 2.15, .52, .84], [-2.42, 1.75, .55, .86], [.36, 1.75, .16, .88],
  [1.86, 3.05, .24, .6], [-2.12, 3.15, .3, .58], [1.02, 3.55, .46, .5], [-.62, 1.65, .3, .8], [2.72, 1.35, .3, .8], [-1.22, 3.45, .12, .5]
];
const MAIL_SEAT = [.18, 3.95, -.38, .66];     // front and centre: a gift with your name on it
// The room's own presents, so the tree is never bare. Real gifts take their places.
const SCENERY = ['0201', '0110', '1200', '0020', '2310'].map(s => unpackStyle(s));

function createScene(THREE, canvas, opts) {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor('#7d7296', 1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120);
  const P = createPaint(THREE), kit = createGiftKit(THREE, P, opts.raster);
  let seed = 20261225; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const still = !!opts.still;

  // ---- room ---------------------------------------------------------------------------
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), P.material({}, `
    varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `
    uniform vec3 uHazeColour; uniform float uHaze; varying vec3 vW;
    void main(){
      float x = vW.x, y = vW.y; float n = fbm(vW.xy * .35);
      vec3 cool = mix(vec3(.560,.530,.690), vec3(.455,.415,.555), smoothstep(1., 9.5, y));
      vec3 warm = mix(vec3(.735,.585,.615), vec3(.470,.405,.505), smoothstep(.5, 8.5, y));
      vec3 c = mix(warm, cool, smoothstep(-5.5, 2.4, x + (n - .5) * 2.));
      float panel = smoothstep(.0, .02, x + .62);                    // the wall steps back here
      c *= mix(.93, 1.03, panel);
      c *= 1. - .10 * smoothstep(.05, .0, abs(x + 2.75)) ;           // a seam
      float rail = smoothstep(.0,.02, abs(y - 2.55) - .045);
      c = mix(c * vec3(1.07,1.06,1.05), c, max(rail, 1. - panel));
      // the tree's shadow falls to the right
      float edge = (6.3 - y) * .42 + (n - .5) * 1.0 + (noise(vec2(y * 3., 2.)) - .5) * .5;
      float sh = smoothstep(-.05, .10, edge - abs(x - 1.9)) * smoothstep(-.6, .6, x);
      c = mix(c, c * vec3(.80,.82,.95), sh * .55);
      c += (fbm(vW.xy * 1.7) - .5) * .022;
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze * .75), 1.);
    }`)); wall.position.set(0, 10, -4.4); scene.add(wall);

  const pool = { value: 0 };
  const groundGeo = new THREE.PlaneGeometry(44, 46, 110, 120).rotateX(-Math.PI / 2);
  { // a soft bank of snow against the wall, flat where presents stand
    const p = groundGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 18; p.setZ(i, z);
      const bank = Math.max(0, 1 - Math.abs(z + 3.4) / 1.9);
      p.setY(i, bank * bank * (.30 + .12 * Math.sin(x * 1.3) + .07 * Math.sin(x * 3.1 + 1)));
    }
  }
  const ground = new THREE.Mesh(groundGeo, P.material({ uPool: pool }, `
    varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`, `
    uniform float uPool, uHaze; uniform vec3 uHazeColour; varying vec3 vW;
    void main(){
      vec2 p = vW.xz; float streak = fbm(vec2(p.x * .55 + 4., p.y * 1.9)), fine = fbm(vec2(p.x * 1.6, p.y * 5.5) + 9.);
      float band = smoothstep(-4.6, -1.2, p.y) * (1. - smoothstep(2.6, 5.4, p.y));
      float d = length((p - vec2(${STAGE[0].toFixed(1)}, ${(STAGE[2] + .15).toFixed(2)})) * vec2(.62, 1.05));
      band = max(band, (1. - smoothstep(.7, 1.9, d)) * uPool);
      float v = band + (streak - .5) * .95 + (fine - .5) * .28;
      vec3 shade = mix(vec3(.715,.680,.830), vec3(.645,.655,.835), smoothstep(3.5, 12., p.y + (streak - .5) * 4.)) + (fine - .5) * .05;
      vec3 c = mix(shade, vec3(.880,.755,.740), smoothstep(.40, .47, v));
      c = mix(c, vec3(.965,.875,.765), smoothstep(.52, .56, v));
      c = mix(c, vec3(.992,.948,.835), smoothstep(.64, .70, v));
      // the tree's own shade on the snow, leaning away from the light
      vec2 q = (p - vec2(.75, .2)) / vec2(2.7, 1.5); float t = 1. - smoothstep(.80, .92, length(q) + (fine - .5) * .35);
      c = mix(c, vec3(.590,.555,.755), t * .80);
      c += (hash(floor(p * 60.)) - .5) * .012;
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze * .15 * smoothstep(3., -3., p.y)), 1.);
    }`)); scene.add(ground);

  const tree = createTree(THREE, P, rand, kit.glowTex); scene.add(tree.group);
  tree.sway.value = still ? 0 : 1;

  // ---- snowfall: few, slow ---------------------------------------------------------------
  const FLAKES = 80, fp = new Float32Array(FLAKES * 3), fs = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) { fp.set([(rand() - .5) * 11, rand() * 11, -3 + rand() * 11], i * 3); fs[i] = i < 7 ? .15 + rand() * .07 : .035 + rand() * .045; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('size', new THREE.BufferAttribute(fs, 1));
  const snowMat = P.material({ uMap: { value: kit.glowTex }, uPx: { value: 1 }, uFall: { value: 0 } }, `
    attribute float size; uniform float uPx, uFall; varying float vA;
    void main(){ vec3 p = position; float s = 1. + fract(p.x * 7.) * .8;
      p.y = mod(p.y - uFall * .26 * s, 11.) - .2; p.x += sin(uFall * .3 * s + p.z * 4.) * .28;
      vA = (size > .12 ? .42 : .85) * smoothstep(-.1, .5, p.y);
      vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * size * 2. / -v.z; }`, `
    uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(1., .97, .93, texture2D(uMap, gl_PointCoord).a * vA); }`,
    { transparent: true, depthWrite: false });
  const snow = new THREE.Points(fg, snowMat); snow.frustumCulled = false; snow.renderOrder = 6; scene.add(snow);

  // ---- tweens ------------------------------------------------------------------------------
  const tweens = new Set(); let hurry = false;
  function tween(ms, step, curve = ease) {
    return new Promise(resolve => {
      const t = { at: 0, ms: Math.max(1, hurry ? 1 : still ? Math.min(ms, 160) : ms), step, curve, resolve }; step(0); tweens.add(t);
    });
  }
  function runTweens(dt) {
    for (const t of [...tweens]) {
      t.at += dt; const k = clamp01(t.at / t.ms); t.step(t.curve(k), k);
      if (k >= 1) { tweens.delete(t); t.resolve(); }
    }
  }
  const finishTweens = () => { for (let i = 0; i < 40 && tweens.size; i++) runTweens(1e6); };

  // ---- camera: "show this box of world inside this rectangle of screen" -----------------------
  let W = 1, H = 1, dpr = 1, shot = null, from = null, blend = 1, blendMs = 900;
  const cam = { c: new THREE.Vector3(), upp: .02, dx: 0, dy: 0, pitch: 0, yaw: 0, haze: 0, pool: 0 };
  function solve(s) {
    const r = s.rect(W, H), upp = Math.max(s.w / Math.max(1, r.w), s.h / Math.max(1, r.h));
    let dy = r.y + r.h / 2 - H / 2;
    if (s.sit) dy += (r.h - s.h / upp) / 2;             // stand on the bottom edge of the rectangle
    return { c: new THREE.Vector3(...s.c), upp, dx: r.x + r.w / 2 - W / 2, dy, pitch: s.pitch, yaw: s.yaw || 0, haze: s.haze || 0, pool: s.pool || 0 };
  }
  function show(next, ms = 950) {
    from = shot ? Object.assign({}, cam, { c: cam.c.clone() }) : null; shot = next; blendMs = still ? 1 : ms; blend = from ? 0 : 1;
    placeCamera(0);
  }
  function placeCamera(dt) {
    if (!shot) return;
    if (blend < 1) blend = Math.min(1, blend + dt / blendMs);
    const to = solve(shot), k = ease(blend), f = from || to, mix = (a, b) => a + (b - a) * k;
    cam.c.lerpVectors(f.c, to.c, k); cam.upp = Math.exp(mix(Math.log(f.upp), Math.log(to.upp)));
    for (const n of ['dx', 'dy', 'pitch', 'yaw', 'haze', 'pool']) cam[n] = mix(f[n], to[n]);
    const dist = H * cam.upp / 2 / Math.tan(FOV * Math.PI / 360);
    const sway = still ? 0 : Math.sin(P.time.value * .16) * .012;
    camera.position.set(cam.c.x + Math.sin(cam.yaw + sway) * Math.cos(cam.pitch) * dist, cam.c.y + Math.sin(cam.pitch) * dist, cam.c.z + Math.cos(cam.yaw + sway) * Math.cos(cam.pitch) * dist);
    camera.lookAt(cam.c); camera.aspect = W / H; camera.near = Math.max(.5, dist * .3); camera.far = dist + 40;
    camera.setViewOffset(W, H, -cam.dx, -cam.dy, W, H); camera.updateMatrixWorld();
    P.haze.value = cam.haze; pool.value = cam.pool;
    const px = H * dpr / (2 * Math.tan(FOV * Math.PI / 360)); snowMat.uniforms.uPx.value = px; tree.lightMat.uniforms.uPx.value = px * 2;
  }
  const v3 = new THREE.Vector3(), b3 = new THREE.Box3();
  function toScreen(p) { v3.copy(p).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
  function screenBox(g) {
    const b = BOX[g.style.shape], hw = b.w / 2 + .06, hd = b.d / 2 + .06, top = b.h + b.lid + .3; g.group.updateMatrixWorld();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const q = new THREE.Vector3();
    for (const x of [-hw, hw]) for (const y of [0, top]) for (const z of [-hd, hd]) { const s = toScreen(q.set(x, y, z).applyMatrix4(g.group.matrixWorld)); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // ---- presents under the tree -----------------------------------------------------------------
  const pile = new Map();    // slot -> { id, gift, mine }
  function seat(gift, i) { const s = SLOTS[i]; gift.group.position.set(s[0], 0, s[1]); gift.group.rotation.y = s[2]; gift.group.scale.setScalar(s[3]); }
  // Gifts keep their place for as long as they exist; newcomers take the next free one.
  function syncPile(gifts) {
    const want = new Map(gifts.map(g => [g.id, g]));
    for (const [slot, e] of [...pile]) if (e.id && !want.has(e.id)) { e.gift.dispose(); pile.delete(slot); }
    const seated = new Set([...pile.values()].map(e => e.id));
    for (const g of gifts) {
      if (seated.has(g.id)) continue;
      const slot = freeSlot(); if (slot < 0) break;
      const gift = kit.build(g.style); seat(gift, slot); scene.add(gift.group); pile.set(slot, { id: g.id, gift });
    }
    SCENERY.forEach((style, i) => {
      if (pile.has(i)) return;
      const gift = kit.build(style); seat(gift, i); scene.add(gift.group); pile.set(i, { id: null, gift });
    });
  }
  // While the collection is laid out in front, the same presents leave their places under the tree.
  let tucked = 0;
  function tuck(on) {
    const from = tucked, to = on ? 1 : 0; if (from === to) return;
    tween(300, k => { tucked = from + (to - from) * k; for (const [slot, e] of pile) { const s = SLOTS[slot][3] * (1 - tucked); e.gift.group.visible = s > .01; e.gift.group.scale.setScalar(Math.max(.001, s)); } });
  }
  function freeSlot() {
    for (let i = 0; i < SLOTS.length; i++) {
      const e = pile.get(i);
      if (e && e.id) continue;
      if (e) { e.gift.dispose(); pile.delete(i); }
      return i;
    }
    return -1;
  }
  // The oldest gift addressed to this person.
  let mail = null;
  function setMail(g) {
    if (mail && g && mail.id === g.id) return;
    if (mail) { mail.gift.dispose(); mail = null; }
    if (!g) return;
    const gift = kit.build(g.style), s = MAIL_SEAT; gift.group.position.set(s[0], 0, s[1]); gift.group.rotation.y = s[2];
    scene.add(gift.group); mail = { id: g.id, gift }; tween(600, k => gift.group.scale.setScalar(Math.max(.001, s[3] * k)), easeOut);
  }
  async function mailToStage() {
    if (!mail) return; const g = mail.gift; mail = null; setHero(g);
    const a = g.group.position.clone(), s0 = g.group.scale.x, r0 = g.group.rotation.y;
    await tween(900, k => { g.group.position.set(a.x + (STAGE[0] - a.x) * k, Math.sin(Math.PI * k) * .25, a.z + (STAGE[2] - a.z) * k); g.group.scale.setScalar(s0 + (1 - s0) * k); g.group.rotation.y = r0 + (HERO_YAW - r0) * k; });
  }

  // ---- the present on stage ----------------------------------------------------------------------
  let hero = null; const nudge = { yaw: 0, v: 0, hop: 0, hv: 0, bow: 0, bv: 0 };
  const HERO_YAW = -.5;
  function setHero(gift) { if (hero && hero !== gift) hero.dispose(); hero = gift; gift.clear(true); }
  function makeHero(style) {
    const g = kit.build(style); setHero(g); g.group.position.set(...STAGE); g.group.rotation.y = HERO_YAW; scene.add(g.group);
    tween(520, k => g.group.scale.setScalar(.86 + .14 * k), easeOut);
    return g;
  }
  function restyle(style, what) {
    if (!hero) return; hero.set(style, still);
    if (still) return;
    nudge.v += what === 'ribbon' ? .5 : 1.1; if (what === 'shape') nudge.hv += .5; if (what === 'ribbon' || what === 'shape') nudge.bv += 2.4;
  }
  const spring = (x, v, dt, k, c) => { v += (-k * x - c * v) * dt; return [x + v * dt, v]; };

  function removeHero() { if (hero) { hero.dispose(); hero = null; } }

  // Community placement: from the stage, over the snow, down into its own place.
  async function heroToPile(id) {
    const g = hero; if (!g) return; hero = null;
    g.setTag(null);
    let slot = freeSlot(); if (slot < 0) { slot = 8; pile.get(slot).gift.dispose(); }   // full: it stands in front of an older one
    const a = g.group.position.clone(), ry = g.group.rotation.y, s0 = g.group.scale.x;
    pile.set(slot, { id, gift: g }); const s = SLOTS[slot];
    await tween(1500, k => {
      const lift = Math.sin(Math.PI * Math.min(1, k * 1.02)) * .55;
      g.group.position.set(a.x + (s[0] - a.x) * k, Math.max(0, lift), a.z + (s[1] - a.z) * k); g.group.rotation.y = ry + (s[2] - ry) * k; g.group.scale.setScalar(s0 + (s[3] - s0) * k);
      g.shadow.visible = lift < .06;
    });
    g.shadow.visible = true; g.clear(false);
  }
  // Direct gift: a small lift, then away up and to the right, past the tree.
  async function heroAway() {
    const g = hero; if (!g) return; hero = null; g.shadow.visible = false;
    const a = g.group.position.clone(), ry = g.group.rotation.y;
    await tween(420, k => { g.group.position.y = a.y + .28 * k; });
    await tween(1150, k => {
      g.group.position.set(a.x + 5.2 * k * k, a.y + .28 + 7.4 * k * (.35 + .65 * k), a.z - 7 * k); g.group.rotation.y = ry + .7 * k; g.group.scale.setScalar(1 - .5 * k);
    }, t => t * t * (3 - 2 * t));
    g.dispose();
  }

  // ---- the open collection --------------------------------------------------------------------------
  let shelf = [];
  function clearShelf() { for (const e of shelf) e.gift.dispose(); shelf = []; }
  // Three across, on the snow in front of the tree.
  function fillShelf(gifts) {
    clearShelf(); const n = gifts.length, cols = Math.min(3, n), rows = Math.ceil(n / 3);
    gifts.forEach((g, i) => {
      const row = Math.floor(i / 3), inRow = Math.min(3, n - row * 3), col = i % 3;
      const gift = kit.build(g.style); gift.clear(true); gift.group.position.set((col - (inRow - 1) / 2) * 1.62, 0, STAGE[2] + (row - (rows - 1) / 2) * 2.62);
      gift.group.rotation.y = -.42 + ((i * 7) % 5) * .05; scene.add(gift.group); shelf.push({ id: g.id, gift });
      tween(420 + i * 45, (k, t) => { const u = easeOut(clamp01((t * (420 + i * 45) - i * 45) / 420)); gift.group.scale.setScalar(Math.max(.001, .9 * u)); }, t => t);
    });
    return { cols, rows };
  }
  async function shelfToStage(id) {
    const e = shelf.find(x => x.id === id); if (!e) return;
    const rest = shelf.filter(x => x !== e); shelf = []; setHero(e.gift);
    const g = e.gift.group, a = g.position.clone(), s0 = g.scale.x, r0 = g.rotation.y;
    tween(260, k => { for (const x of rest) x.gift.group.scale.setScalar(Math.max(.001, .9 * (1 - k))); }).then(() => { for (const x of rest) x.gift.dispose(); });
    await tween(760, k => { g.position.set(a.x + (STAGE[0] - a.x) * k, Math.sin(Math.PI * k) * .22, a.z + (STAGE[2] - a.z) * k); g.scale.setScalar(s0 + (1 - s0) * k); g.rotation.y = r0 + (HERO_YAW - r0) * k; });
  }

  // Ribbon loosens, lid lifts, light comes up. About 1.3 s; resolves when the card may rise.
  async function unwrap(onRibbon, onLid) {
    const g = hero; if (!g) return; g.addGlow(); const b = BOX[g.style.shape];
    await tween(180, () => {});
    onRibbon && onRibbon();
    await tween(460, k => {
      g.bow.rotation.set(0, .5 * k, -.18 * k); g.bow.scale.set(1 + .28 * k, 1 - .55 * k, 1 + .28 * k); g.bow.position.set(.12 * k, b.lid, .1 * k);
      const loose = 1 + .07 * Math.sin(Math.PI * Math.min(1, k * 1.2)); g.wrap.scale.set(loose, 1, loose); g.lidBands.scale.set(loose, 1, loose);
    });
    onLid && onLid();
    tween(300, k => { g.bow.scale.setScalar(Math.max(.001, 1 - k)); g.wrap.scale.set(1.03 + .1 * k, 1 - k * .999, 1.03 + .1 * k); }).then(() => { g.wrap.visible = false; g.bow.visible = false; });
    await tween(760, k => {
      // up, back, and down to lean behind the box
      const back = ease(clamp01((k - .22) / .78)), rest = b.d * .5 - .06;
      g.lid.position.set(0, (b.h + .42 * easeOut(clamp01(k / .45))) * (1 - back) + rest * back, -(b.d * .5 + .34) * back); g.lid.rotation.set(-.16 * Math.sin(Math.PI * clamp01(k * 2)) - 1.32 * back, 0, 0);
      g.glow.set(clamp01(k * 1.4));
    }, t => t);
  }

  // ---- frame ---------------------------------------------------------------------------------------
  function frame(dtMs) {
    const dt = Math.min(dtMs, 60), s = dt / 1000;
    if (!still) { P.time.value += s; snowMat.uniforms.uFall.value += s; tree.glow.value = 1 + .06 * Math.sin(P.time.value * .5); }
    runTweens(dt); placeCamera(dt);
    if (hero) {
      hero.settle(1 - Math.exp(-s * 11));
      for (let i = 0; i < 2; i++) {
        [nudge.yaw, nudge.v] = spring(nudge.yaw, nudge.v, s / 2, 60, 13); [nudge.hop, nudge.hv] = spring(nudge.hop, nudge.hv, s / 2, 150, 21); [nudge.bow, nudge.bv] = spring(nudge.bow, nudge.bv, s / 2, 190, 19);
      }
      hero.box.rotation.y = nudge.yaw; hero.box.scale.set(1 - nudge.hop * .4, 1 + nudge.hop, 1 - nudge.hop * .4); hero.bow.rotation.y = hero.glow && hero.glow.holder.visible ? hero.bow.rotation.y : nudge.bow;
    }
    renderer.render(scene, camera);
  }
  function resize(w, h, ratio) { W = w; H = h; dpr = Math.min(2, ratio || 1); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); placeCamera(0); }
  function dispose() { tweens.clear(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); P.dispose(); kit.glowTex.dispose(); renderer.dispose(); }

  return {
    frame, resize, dispose, show, tween, finishTweens, syncPile, tuck, setMail, mailToStage, makeHero, restyle, removeHero, heroToPile, heroAway, fillShelf, clearShelf, shelfToStage, unwrap, screenBox,
    get hero() { return hero; }, get shelf() { return shelf; }, get mail() { return mail; }, set hurry(v) { hurry = v; if (v) finishTweens(); }, pile, treeTop: tree.top, renderer
  };
}
