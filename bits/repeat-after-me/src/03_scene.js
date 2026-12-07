// =====================================================================
// The layered pond in three.js: an orthographic camera in screen pixels,
// painted planes in depth order, a water shader, a paper grain overlay,
// and the five subjects with idle, action, failure and hint animation.
// =====================================================================
let THREE = null;

const SPRITE_VERT = `
uniform float uTime, uSway, uSwayF, uSwayP, uSwayH;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float w = clamp(length(p.xy) / uSwayH, 0.0, 1.0); w *= w;
  p.x += sin(uTime * uSwayF + uSwayP) * uSway * w;
  p.y += sin(uTime * uSwayF * 0.7 + uSwayP + 1.3) * uSway * 0.3 * w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SPRITE_FRAG = `
uniform sampler2D map;
uniform float uOpacity, uTintAmt, uBright, uWave, uTime;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  uv.x += sin(uv.y * 38.0 + uTime * 2.2) * uWave;
  vec4 c = texture2D(map, uv);
  c.rgb = mix(c.rgb, uTint * c.a, uTintAmt);
  c.rgb *= uBright;
  gl_FragColor = c * uOpacity;
}`;

const WATER_VERT = `
varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = vec2(w.x, -w.y);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FRAG = `
uniform float uTime, uHz, uH, uS;
uniform vec3 uSun;
uniform vec4 uRip[8];
uniform vec3 cTop, cBot, cLine, cSun, cRing, cDark;
varying vec2 vP;
void main() {
  float x = vP.x, y = vP.y;
  float d = clamp((y - uHz) / max(1.0, uH - uHz), 0.0, 1.0);
  vec3 col = mix(cTop, cBot, smoothstep(0.0, 0.75, d));
  // the tree line's reflection, a dark band under the horizon
  col = mix(col, cDark, (1.0 - smoothstep(0.0, 0.16, d)) * 0.55);
  // drifting ripple lines, spaced by perspective
  float z = 1.0 / (d + 0.09);
  float wob = sin(x * 0.02 / (0.25 + d) / uS + uTime * 0.55 + z * 1.7) * 0.22;
  float band = fract(z * 1.35 + wob + uTime * 0.04);
  float ln = smoothstep(0.0, 0.03, band) * (1.0 - smoothstep(0.06, 0.12, band));
  col = mix(col, cLine, ln * 0.24 * (1.0 - d * 0.5));
  // the sun's broken reflection
  float sx = abs(x - uSun.x) / (uSun.y * (0.7 + d * 1.2));
  float dash = step(0.55, fract(z * 2.6 + sin(x * 0.06 / uS + uTime * 0.7) * 0.25));
  float sunR = (1.0 - smoothstep(0.35, 1.0, sx)) * dash * (1.0 - smoothstep(0.0, 0.42, d));
  col = mix(col, cSun, sunR * 0.45);
  // rings from things touching the water
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 2.4) continue;
    vec2 q = vec2(x - r.x, (y - r.y) * 3.1);
    float dist = length(q);
    float rad = (age * 46.0 + 8.0) * uS;
    float w1 = 1.0 - smoothstep(0.0, 1.7 * uS, abs(dist - rad));
    float w2 = 1.0 - smoothstep(0.0, 1.3 * uS, abs(dist - rad * 0.6));
    float f = 1.0 - age / 2.4;
    col = mix(col, cRing, clamp((w1 + w2 * 0.6) * f * f * r.w * 0.75, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const GRAIN_FRAG = `
uniform vec2 uRes;
uniform float uDpr, uWash;
uniform vec3 cInk, cPaper, cWash;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = floor(gl_FragCoord.xy / uDpr);
  float n = hash(p), m = hash(floor(p / 4.0) + 17.0);
  vec2 uv = gl_FragCoord.xy / uRes;
  float vig = smoothstep(0.55, 1.15, length((uv - 0.5) * vec2(1.0, 1.1)) * 1.45);
  float aInk = vig * 0.32 + step(0.993, n) * 0.22 + max(0.0, n - 0.6) * 0.07 + (m - 0.5) * 0.02;
  aInk = clamp(aInk, 0.0, 1.0);
  float aPap = step(n, 0.012) * 0.22 + max(0.0, 0.3 - n) * 0.09;
  vec3 rgb = cInk * aInk;
  float a = aInk;
  rgb = cPaper * aPap + rgb * (1.0 - aPap); a = aPap + a * (1.0 - aPap);
  rgb = cWash * uWash + rgb * (1.0 - uWash); a = uWash + a * (1.0 - uWash);
  gl_FragColor = vec4(rgb, a);
}`;

const at = (o, x, y) => { o.position.x = x; o.position.y = -y; };
const rotCW = (o, a) => { o.rotation.z = -a; };

function createView(renderer, time) {
  const V = { subjects: {}, disposables: [], ripples: [], ripIdx: 0 };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100);
  const world = new THREE.Group(); scene.add(world);
  V.scene = scene; V.camera = camera; V.world = world;
  const rip = []; for (let i = 0; i < 8; i++) rip.push(new THREE.Vector4(0, 0, -99, 0));
  V.rip = rip;

  function texture(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.premultiplyAlpha = true; t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    V.disposables.push(t);
    return t;
  }
  function spriteMesh(art, o) {
    o = o || {};
    const geo = new THREE.PlaneGeometry(art.w, art.h);
    geo.translate(art.w * (0.5 - art.ax), art.h * (art.ay - 0.5), 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: o.tex || texture(art.canvas) }, uTime: time,
        uOpacity: { value: o.opacity === undefined ? 1 : o.opacity }, uTint: { value: new THREE.Vector3(0, 0, 0) }, uTintAmt: { value: 0 },
        uBright: { value: 1 }, uWave: { value: o.wave || 0 },
        uSway: { value: o.sway || 0 }, uSwayF: { value: o.swayF || 0.9 }, uSwayP: { value: o.swayP || 0 }, uSwayH: { value: Math.max(art.w, art.h) },
      },
      vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG,
      transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
      blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = o.order || 0; m.frustumCulled = false;
    V.disposables.push(geo, mat);
    return m;
  }
  V.texture = texture; V.spriteMesh = spriteMesh;

  // ripple in the water shader at screen point (x, y)
  V.ripple = function (x, y, strength) {
    const r = rip[V.ripIdx++ % rip.length];
    r.set(x, y, time.value, strength === undefined ? 1 : strength);
  };

  V.build = function (L, dpr) {
    V.clear();
    V.L = L;
    const { W, H, s } = L;
    camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H; camera.updateProjectionMatrix();
    const kBg = Math.min(dpr, 1.6), kArt = clamp(s * dpr, 1, 3);
    V.k = kArt;
    // back plate
    const back = spriteMesh({ canvas: paintBack(L, kBg), w: W, h: H, ax: 0, ay: 0 }, { order: 0 });
    world.add(back);
    // water
    const wh = H - L.horizon + 4;
    const wgeo = new THREE.PlaneGeometry(W, wh); wgeo.translate(W / 2, -wh / 2, 0);
    const v3 = h => new THREE.Vector3(...vec3(h));
    const wmat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: time, uHz: { value: L.horizon }, uH: { value: H }, uS: { value: s }, uRip: { value: rip },
        uSun: { value: new THREE.Vector3(L.sun[0], L.sun[2] * 0.75, 0) },
        cTop: { value: v3(mix(C.jungleLite, C.jungle, 0.4)) }, cBot: { value: v3(mix(C.forest, C.ink, 0.35)) },
        cLine: { value: v3(C.mossDark) }, cSun: { value: v3(mix(C.pollen, C.coral, 0.3)) },
        cRing: { value: v3(C.paper) }, cDark: { value: v3(C.forest) },
      },
      vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthTest: false, depthWrite: false,
    });
    const water = new THREE.Mesh(wgeo, wmat); water.renderOrder = 5; water.frustumCulled = false;
    at(water, 0, L.horizon - 2); world.add(water);
    V.disposables.push(wgeo, wmat);

    // subjects
    const env = V.env;
    V.subjects = {
      frog: makeFrog(V, L, kArt, env),
      firefly: makeFirefly(V, L, kArt, env),
      heron: makeHeron(V, L, kArt, env),
      dragonfly: makeDragonfly(V, L, kArt, env),
      lily: makeLily(V, L, kArt, env),
    };
    const avoid = [];
    for (const id of SUBJECT_IDS) for (const c of V.subjects[id].hits()) avoid.push(c);
    avoid.push([L.padB[0], L.padB[1], 40 * s]);
    const decor = spriteMesh({ canvas: paintWaterDecor(L, kBg, avoid), w: W, h: H, ax: 0, ay: 0 }, { order: 8 });
    world.add(decor);
    // foreground foliage, shortened wherever it would cover a subject
    addFoliage(V, L, dpr, avoid);

    // grain and wash
    const ggeo = new THREE.PlaneGeometry(W, H); ggeo.translate(W / 2, -H / 2, 0);
    V.grainU = {
      uRes: { value: new THREE.Vector2(W * renderer.getPixelRatio(), H * renderer.getPixelRatio()) },
      uDpr: { value: renderer.getPixelRatio() }, uWash: { value: V.washValue || 0 },
      cInk: { value: v3(C.ink) }, cPaper: { value: v3(C.paper2) }, cWash: { value: v3(C.ink) },
    };
    const gmat = new THREE.ShaderMaterial({
      uniforms: V.grainU, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: GRAIN_FRAG, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    });
    const grain = new THREE.Mesh(ggeo, gmat); grain.renderOrder = 100; grain.frustumCulled = false;
    scene.add(grain);
    V.grain = grain;
    V.disposables.push(ggeo, gmat);
  };
  V.setWash = function (a, color) {
    V.washValue = a;
    if (V.grainU) { V.grainU.uWash.value = a; if (color) V.grainU.cWash.value.set(...vec3(color)); }
  };
  V.clear = function () {
    for (const d of V.disposables) { try { d.dispose(); } catch (e) { } }
    V.disposables = [];
    while (world.children.length) world.remove(world.children[0]);
    if (V.grain) { scene.remove(V.grain); V.grain = null; }
    V.subjects = {};
  };
  V.update = function (dt) {
    for (const id of SUBJECT_IDS) if (V.subjects[id]) V.subjects[id].update(dt, time.value);
  };
  // the subject under a screen point, preferring the closest edge
  V.pick = function (x, y, slack) {
    let best = null, bd = 1e9;
    for (const id of SUBJECT_IDS) {
      const sub = V.subjects[id]; if (!sub) continue;
      for (const [cx, cy, r] of sub.hits()) {
        const d = Math.hypot(x - cx, y - cy) - r;
        if (d < bd) { bd = d; best = id; }
      }
    }
    return bd <= (slack || 0) ? best : null;
  };
  V.render = function () { renderer.render(scene, camera); };
  return V;
}

const FOLIAGE = L => {
  const { W, H, s, area, stage } = L, B = H - area.bottom * 0.3;
  return [
    { type: 'frond', x: -14, y: stage.y + 6, rot: 2.05, len: 180, col: [C.jungle, C.forest], sway: 4 },
    { type: 'frond', x: -8, y: stage.y - 34, rot: 2.55, len: 140, col: [C.forest, C.ink], sway: 3 },
    { type: 'blade', x: W + 14, y: stage.y + 34, rot: -1.62, len: 140, col: [C.jungle, C.forest], extra: { W: 27, curl: -0.12, veins: true, tears: 6 }, sway: 3 },
    { type: 'monstera', x: W + 20, y: stage.y + 80, rot: -1.2, len: 100, col: [C.forest, C.ink], sway: 2 },
    { type: 'arrow', x: -12, y: L.horizon + 64 * s, rot: 0.85, len: 84, col: [C.jungleLite, C.jungle], sway: 2 },
    { type: 'fern', x: -10, y: B, rot: 0.6, len: 160, col: [C.jungle, C.forest], sway: 3 },
    { type: 'fern', x: 28 * s, y: B + 14, rot: 0.18, len: 120, col: [C.jungleLite, C.jungle], sway: 3 },
    { type: 'arrow', x: 62 * s, y: B + 24, rot: -0.25, len: 110, col: [C.forest, C.ink], sway: 2 },
    { type: 'reeds', x: W - 20 * s, y: B + 14, rot: -0.08, len: 175, col: [C.forest, C.jungle], sway: 3 },
    { type: 'cattail', x: W - 36 * s, y: B + 24, rot: -0.16, len: 200, col: [C.forest, C.jungle], sway: 3 },
    { type: 'blade', x: W + 10, y: B - 12, rot: -0.78, len: 150, col: [C.jungle, C.forest], extra: { W: 22, curl: 0.12, veins: true }, sway: 3 },
    { type: 'fern', x: W + 8, y: B + 34, rot: -0.62, len: 125, col: [C.forest, C.ink], sway: 3 },
  ];
};
function addFoliage(V, L, dpr, avoid) {
  const s = L.s;
  FOLIAGE(L).forEach((f, i) => {
    let len = f.len * s;
    // shorten until the leaf's axis clears every tap area (with a margin)
    const dirx = Math.sin(f.rot), diry = -Math.cos(f.rot);
    for (let tries = 0; tries < 12; tries++) {
      let ok = true;
      for (let t = 0.2; t <= 1.001 && ok; t += 0.1) {
        const px = f.x + dirx * len * t, py = f.y + diry * len * t, half = len * 0.16 * Math.sin(Math.PI * t);
        for (const [cx, cy, r] of avoid) if (Math.hypot(px - cx, py - cy) < r + half + 6) { ok = false; break; }
      }
      if (ok) break;
      len *= 0.85;
    }
    if (len < 24 * s) return;
    const art = leafCanvas(f.type, f.len, clamp(Math.min(dpr, 2) * len / f.len, 0.4, 3), 100 + i, f.col, f.extra);
    const m = V.spriteMesh(art, { order: 70 + i, sway: f.sway, swayF: 0.6 + (i % 4) * 0.12, swayP: i * 1.7 });
    m.scale.setScalar(len / f.len);
    at(m, f.x, f.y); rotCW(m, f.rot);
    V.world.add(m);
  });
}

// ---------------------------------------------------------------------
// Subjects. Each returns { root, update(dt, t), activate(speed),
// fail(), hint(), reset(), hits(), hover(v) }. Durations are at speed 1.
// ---------------------------------------------------------------------
function subjectBase(V, mats) {
  const S = { act: null, fx: { fail: 0, hint: 0, hover: 0, failT: 0, hintT: 0 }, mats };
  S.collect = (...meshes) => { for (const m of meshes) S.mats.push(m.material); };
  S.start = function (dur, speed) {
    S.act = { p: 0, dur: dur / speed, fired: {} };
    return { dur: S.act.dur, lock: S.act.dur * 0.55 };
  };
  S.once = (key, p, at_, fn) => { if (p >= at_ && !S.act.fired[key]) { S.act.fired[key] = true; fn(); } };
  S.step = function (dt) {
    if (S.act && S.act.p >= 1) S.act = null;
    if (!S.act) return -1;
    S.act.p = Math.min(1, S.act.p + dt / S.act.dur);
    return S.act.p;
  };
  S.fail = () => { S.fx.failT = 0.55; };
  S.hint = () => { S.fx.hintT = 1.8; };
  S.hover = v => { S.fx.hover = v ? 1 : 0; };
  // shared effects: shake offset, tint, brightness
  S.effects = function (dt, t) {
    S.fx.failT = Math.max(0, S.fx.failT - dt / 1000);
    S.fx.hintT = Math.max(0, S.fx.hintT - dt / 1000);
    S.fx.hoverS = lerp(S.fx.hoverS || 0, S.fx.hover, 1 - Math.exp(-dt / 90));
    const f = S.fx.failT / 0.55;
    const hintP = S.fx.hintT > 0 ? 0.5 - 0.5 * Math.cos((1.8 - S.fx.hintT) / 0.6 * TAU) : 0;
    const bright = 1 + S.fx.hoverS * 0.1 + hintP * 0.4;
    const tintAmt = f * 0.45 + hintP * 0.18;
    const tint = f > 0 ? C.coral : C.paper2;
    for (const m of S.mats) {
      m.uniforms.uBright.value = bright;
      m.uniforms.uTintAmt.value = tintAmt;
      m.uniforms.uTint.value.set(...vec3(tint));
    }
    return f > 0 ? Math.sin(t * 52) * 4.5 * f : 0;
  };
  return S;
}

// ---- frog: jumps to the next pad and back ----
function makeFrog(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []);
  const home = L.frog, padB = L.padB;
  const padH = V.spriteMesh(ART.pad(k, 34, 11.5, C.mossDark, 71), { order: 20 });
  const padBm = V.spriteMesh(ART.pad(k, 30, 10, C.jungleLite, 72), { order: 20 });
  for (const [m, p] of [[padH, home], [padBm, padB]]) { m.scale.setScalar(s); at(m, p[0], p[1] + 2 * s); V.world.add(m); }
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const sit = V.spriteMesh(ART.frogSit(k), { order: 40 });
  const leap = V.spriteMesh(ART.frogLeap(k), { order: 40 });
  const throat = V.spriteMesh(ART.frogThroat(k), { order: 41 });
  const lid = V.spriteMesh(ART.frogLid(k), { order: 42 });
  at(leap, 0, -22); at(throat, 19, -19.5); at(lid, 17.5, -52.4);
  leap.visible = false; lid.scale.y = 0.001;
  g.add(sit, leap, throat, lid);
  S.collect(sit, leap, throat, lid, padH, padBm);
  let blinkAt = 2000, blinkT = 0, dipH = 0, dipB = 0;
  S.root = g;
  S.hits = () => [[home[0], home[1] - 18 * s, Math.max(40, 44 * s)]];
  S.activate = speed => {
    const r = S.start(1050, speed);
    env.sound('frog');
    return r;
  };
  S.reset = () => { S.act = null; place(0); };
  function place(p) {
    let x = home[0], y = home[1], rot = 0, face = 1, sx = 1, sy = 1, flying = false;
    const crouch = ease.out(seg(p, 0, 0.09)) * (1 - seg(p, 0.09, 0.14));
    sx += crouch * 0.06; sy -= crouch * 0.1;
    const hop = (a, b, t) => {
      const h = 46 * s + Math.abs(b[0] - a[0]) * 0.12;
      x = lerp(a[0], b[0], t); y = lerp(a[1], b[1], t) - h * 4 * t * (1 - t);
      const vx = b[0] - a[0], vy = (b[1] - a[1]) - h * 4 * (1 - 2 * t);
      flying = t > 0.04 && t < 0.96;
      return [vx, vy];
    };
    const j1 = seg(p, 0.09, 0.42), j2 = seg(p, 0.55, 0.88);
    if (p > 0.09 && p <= 0.42) { const [vx, vy] = hop(home, padB, ease.sine(j1) * 0.3 + j1 * 0.7); rot = clamp(Math.atan2(vy, vx), -0.6, 0.6); }
    else if (p > 0.42 && p <= 0.55) { x = padB[0]; y = padB[1]; const q = bump(p, 0.42, 0.52); sx += q * 0.07; sy -= q * 0.1; }
    else if (p > 0.55 && p <= 0.88) { face = -1; const [vx, vy] = hop(padB, home, ease.sine(j2) * 0.3 + j2 * 0.7); rot = -clamp(Math.atan2(vy, -vx), -0.6, 0.6); }
    else if (p > 0.88) { const q = bump(p, 0.88, 0.98); sx += q * 0.07; sy -= q * 0.1; face = p > 0.95 ? 1 : -1; }
    at(g, x, y); rotCW(g, rot);
    g.scale.set(s * sx * face, s * sy, 1);
    sit.visible = !flying; leap.visible = flying; throat.visible = !flying; lid.visible = !flying && lid.scale.y > 0.02;
    if (p > 0) {
      S.once('land1', p, 0.42, () => { env.ripple(padB[0], padB[1] + 3 * s, 0.9); env.sound('splash'); dipB = 1; });
      S.once('land2', p, 0.88, () => { env.ripple(home[0], home[1] + 3 * s, 0.9); env.sound('splash'); dipH = 1; });
    }
  }
  S.update = (dt, t) => {
    const p = S.step(dt);
    place(p < 0 ? 0 : p);
    // breathing and blinking
    const br = Math.max(0, Math.sin(t * 2.6));
    throat.scale.set(1 + br * 0.22, 1 + br * 0.32, 1);
    sit.scale.y = 1 + Math.sin(t * 2.6) * 0.012;
    blinkAt -= dt;
    if (blinkAt <= 0) { blinkT = 170; blinkAt = 2200 + Math.random() * 3200; }
    blinkT = Math.max(0, blinkT - dt);
    lid.scale.y = Math.max(0.001, Math.sin(Math.PI * (1 - blinkT / 170)) * (blinkT > 0 ? 1 : 0));
    lid.visible = sit.visible && lid.scale.y > 0.02;
    // pads dip when landed on, and drift a little
    dipH *= Math.exp(-dt / 260); dipB *= Math.exp(-dt / 260);
    at(padH, home[0], home[1] + 2 * s + dipH * 3 * s + Math.sin(t * 1.1) * 0.6 * s);
    at(padBm, padB[0], padB[1] + 2 * s + dipB * 3 * s + Math.sin(t * 1.3 + 1) * 0.6 * s);
    const shake = S.effects(dt, t);
    g.position.x += shake;
  };
  S.reset();
  return S;
}

// ---- firefly: drifts and glows; flashes twice ----
function makeFirefly(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), A = L.firefly;
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const glow = V.spriteMesh(ART.glow(k), { order: 60, add: true });
  const rays = V.spriteMesh(ART.rays(k), { order: 62, add: true, opacity: 0 });
  const body = V.spriteMesh(ART.fireflyBody(k), { order: 61 });
  g.add(glow, body, rays);
  S.collect(body);
  S.root = g;
  S.hits = () => [[A[0], A[1], Math.max(42, 48 * s)]];
  S.activate = speed => S.start(950, speed);
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    const ox = 9 * Math.sin(t * 0.7) + 3 * Math.sin(t * 1.9), oy = 6 * Math.sin(t * 0.9 + 1) + 2 * Math.sin(t * 2.3);
    const f1 = bump(q, 0.05, 0.38), f2 = bump(q, 0.46, 0.8), I = Math.max(f1, f2);
    if (p >= 0) { S.once('c1', p, 0.1, () => env.sound('firefly', 0)); S.once('c2', p, 0.5, () => env.sound('firefly', 1)); }
    const hop = q > 0 ? Math.sin(Math.PI * q) * 9 : 0;
    const shake = S.effects(dt, t);
    at(g, A[0] + ox * s + shake, A[1] + (oy - hop) * s);
    rotCW(body, Math.cos(t * 0.7) * 0.35 - 0.2);
    const idle = 0.5 + 0.18 * Math.sin(t * 1.7);
    glow.material.uniforms.uOpacity.value = idle + I * 0.9;
    glow.scale.setScalar(1.3 + idle * 0.3 + I * 1.5);
    rays.material.uniforms.uOpacity.value = I * 0.95;
    rays.scale.setScalar(1 + I * 0.7); rotCW(rays, t * 0.4);
    body.material.uniforms.uBright.value += I * 0.5;
  };
  return S;
}

// ---- heron: turns its head and lowers its beak ----
function makeHeron(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), F = L.heron;
  function rig(order, opts) {
    const root = new THREE.Group();
    const body = V.spriteMesh(ART.heronBody(k), Object.assign({ order }, opts));
    const neckP = new THREE.Group(), headP = new THREE.Group();
    const neck = V.spriteMesh(ART.heronNeck(k), Object.assign({ order: order + 1 }, opts));
    const head = V.spriteMesh(ART.heronHead(k), Object.assign({ order: order + 2 }, opts));
    at(neckP, -27, -150); at(headP, -8, -122);
    neckP.add(neck, headP); headP.add(head);
    root.add(neckP, body);
    return { root, body, neckP, headP, neck, head };
  }
  // the heron, and its reflection drawn upside down under the waterline
  const R0 = rig(30, {});
  const R1 = rig(10, { opacity: 0.2, wave: 0.012 });
  R0.root.scale.setScalar(s); R1.root.scale.set(s, -s * 0.55, 1);
  for (const m of [R1.body, R1.neck, R1.head]) { m.material.uniforms.uTint.value.set(...vec3(C.ink)); m.material.uniforms.uTintAmt.value = 0.55; }
  const ring = V.spriteMesh(ART.ring(k), { order: 21, opacity: 0.6 });
  ring.scale.setScalar(s); at(ring, F[0] + 1 * s, F[1]);
  V.world.add(R1.root, ring, R0.root);
  S.collect(R0.body, R0.neck, R0.head);
  S.root = R0.root;
  const hc = (x, y, r) => [F[0] + x * s, F[1] + y * s, Math.max(26, r * s)];
  S.hits = () => [hc(16, -132, 50), hc(-28, -205, 30), hc(-48, -270, 32), hc(2, -60, 22)];
  S.activate = speed => { const r = S.start(1150, speed); return r; };
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    if (p >= 0) S.once('call', p, 0.14, () => env.sound('heron'));
    const rise = ease.sine(seg(q, 0, 0.15)) * (1 - ease.sine(seg(q, 0.85, 1)));
    const turn = ease.inOut(seg(q, 0.12, 0.27)) * (1 - ease.inOut(seg(q, 0.78, 0.92)));
    const dip = ease.out(seg(q, 0.3, 0.52)) * (1 - ease.inOut(seg(q, 0.66, 0.84)));
    const shake = S.effects(dt, t);
    const nr = Math.sin(t * 0.6) * 0.03 + dip * 0.16 - rise * 0.03;
    const hr = Math.sin(t * 0.9 + 1) * 0.04 + dip * 0.62 - rise * 0.12;
    for (const R of [R0, R1]) {
      rotCW(R.neckP, nr); R.neckP.scale.set(1, 1 + rise * 0.07 - dip * 0.05, 1);
      rotCW(R.headP, hr); R.head.scale.x = 1 - 2 * turn;
      R.body.scale.y = 1 + Math.sin(t * 1.4) * 0.006;
    }
    at(R0.root, F[0] + shake, F[1]);
    at(R1.root, F[0] + shake, F[1] + 1);
  };
  return S;
}

// ---- dragonfly: takes off, loops, comes back to its leaf ----
function makeDragonfly(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), P = L.dragon;
  // the leaf it rests on grows from the left bank toward the perch
  const base0 = [L.area.left - 6, Math.max(L.horizon + 26 * s, P[1] + 70 * s)];
  const d0 = Math.hypot(P[0] - base0[0], P[1] - base0[1]);
  const leafLen = Math.min(d0 / 0.86, 190 * s), dist = leafLen * 0.86;
  const base = [P[0] - (P[0] - base0[0]) / d0 * dist, P[1] - (P[1] - base0[1]) / d0 * dist];
  const dx = P[0] - base[0], dy = P[1] - base[1], leafRot = Math.atan2(dx, -dy);
  const leafArt = leafCanvas('blade', 160, clamp((k / s) * leafLen / 160, 0.5, 3), 81, [C.moss, C.mossDark, rgba(C.paper, 0.45)], { W: 30, curl: 0.05, veins: true });
  const leaf = V.spriteMesh(leafArt, { order: 34 });
  leaf.scale.setScalar(leafLen / 160); at(leaf, base[0], base[1]); rotCW(leaf, leafRot);
  V.world.add(leaf);
  const g = new THREE.Group(); V.world.add(g);
  const body = V.spriteMesh(ART.dragonBody(k), { order: 51 });
  const wings = [];
  for (const [hind, x, up, a] of [[0, -2, 1, -0.16], [1, 4, 1, 0.22], [0, -2, -1, 0.16], [1, 4, -1, -0.22]]) {
    const piv = new THREE.Group(); at(piv, x, 0);
    const w = V.spriteMesh(ART.wing(k, hind), { order: 52 });
    w.scale.y = up; piv.add(w); rotCW(piv, a);
    g.add(piv); wings.push({ w, up, a, piv });
  }
  g.add(body);
  S.collect(body, ...wings.map(x => x.w), leaf);
  S.root = g;
  const restRot = leafRot - Math.PI / 2 + 0.1;
  let leafV = 0, leafA = 0, shiverAt = 2500, shiver = 0;
  const path = [[0, 0], [30, -30], [96, -40], [134, -6], [102, 30], [44, 34], [12, 14], [0, 0]];
  function pt(t) { // Catmull-Rom along the loop
    const n = path.length - 1, f = clamp(t, 0, 0.9999) * n, i = Math.floor(f), u = f - i;
    const p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(n, i + 2)];
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
    return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
  }
  S.hits = () => [[P[0] + 6 * s, P[1], Math.max(42, 46 * s)]];
  S.activate = speed => { const r = S.start(1200, speed); env.sound('dragonfly', r.dur); return r; };
  S.reset = () => { S.act = null; };
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    // the leaf is a damped spring, kicked at take-off and landing
    for (let r = dt; r > 0; r -= 8) { const h = Math.min(8, r); leafV += (-leafA * 0.0009 - leafV * 0.012) * h; leafA += leafV * h; }
    leafA = clamp(leafA, -0.25, 0.25);
    rotCW(leaf, leafRot + leafA);
    if (p >= 0) { S.once('off', p, 0.08, () => { leafV += 0.0012; }); S.once('on', p, 0.86, () => { leafV += 0.001; }); }
    const fl = seg(q, 0.08, 0.86);
    let x = P[0], y = P[1], rot = restRot, flap = 0;
    // perch follows the leaf's bend
    const lb = leafA * dist; x += Math.cos(leafRot) * lb; y += Math.sin(leafRot) * lb;
    if (q > 0.08 && q < 0.86) {
      const e = ease.inOut(fl), a = pt(e), b = pt(Math.min(1, e + 0.02));
      x += a[0] * s; y += a[1] * s;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI;
      const blend = Math.min(seg(fl, 0, 0.08), 1 - seg(fl, 0.92, 1));
      rot = lerp(restRot, ang, blend);
      flap = 1;
    } else if (q > 0 && q <= 0.08) flap = seg(q, 0, 0.08);
    else if (q >= 0.86 && q < 1) flap = 1 - seg(q, 0.86, 1);
    shiverAt -= dt;
    if (shiverAt <= 0 && !S.act) { shiver = 320; shiverAt = 2500 + Math.random() * 3500; }
    shiver = Math.max(0, shiver - dt);
    const amp = Math.max(flap, shiver > 0 ? 0.35 : 0);
    for (const w of wings) {
      w.w.scale.y = w.up * (1 - amp * 0.72 * Math.abs(Math.sin(t * 48 + (w.a > 0 ? 0.6 : 0))));
      rotCW(w.piv, w.a + Math.sin(t * 30) * 0.08 * amp);
    }
    const shake = S.effects(dt, t);
    at(g, x + shake, y - flap * 2 * s); rotCW(g, rot);
    g.scale.setScalar(s * (1 + flap * 0.06));
  };
  return S;
}

// ---- water lily: opens, ripples, closes ----
function makeLily(V, L, k, env) {
  const s = L.s, S = subjectBase(V, []), F = L.lily;
  const pad = V.spriteMesh(ART.pad(k, 42, 14, C.jungleLite, 91), { order: 20 });
  pad.scale.setScalar(s); V.world.add(pad);
  const g = new THREE.Group(); g.scale.setScalar(s); V.world.add(g);
  const petals = [];
  const add = (spread, front, i) => {
    const piv = new THREE.Group();
    const m = V.spriteMesh(ART.petal(k, front, 200 + i), { order: front ? 33 : 31 });
    piv.add(m); at(piv, spread * 2, front ? 3 : 0); g.add(piv);
    petals.push({ piv, m, spread, front }); S.collect(m);
  };
  [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].forEach((sp, i) => add(sp, false, i));
  const heart = V.spriteMesh(ART.lilyHeart(k), { order: 32 }); g.add(heart); S.collect(heart, pad);
  [-0.8, -0.4, 0, 0.4, 0.8].forEach((sp, i) => add(sp, true, 10 + i));
  S.root = g;
  S.hits = () => [[F[0], F[1] - 14 * s, Math.max(42, 46 * s)]];
  S.activate = speed => { const r = S.start(1100, speed); env.sound('lily'); return r; };
  S.reset = () => { S.act = null; };
  const REST = 0.16;
  S.update = (dt, t) => {
    const p = S.step(dt), q = p < 0 ? 0 : p;
    if (p >= 0) { S.once('r1', p, 0.12, () => env.ripple(F[0], F[1] + 4 * s, 1)); S.once('r2', p, 0.34, () => env.ripple(F[0], F[1] + 4 * s, 0.6)); }
    const openA = ease.out(seg(q, 0, 0.42)) * (1 - ease.inOut(seg(q, 0.6, 1)));
    const open = REST + 0.015 * Math.sin(t * 1.3) + (1 - REST) * openA;
    for (const P of petals) {
      const a = P.spread * lerp(0.3, 1.62, open) * (P.front ? 0.92 : 1);
      rotCW(P.piv, a);
      const flat = lerp(1, P.front ? 0.6 : 0.72, open * (0.5 + 0.5 * Math.abs(P.spread)));
      P.piv.scale.set(P.front ? 0.92 : 1, (P.front ? 0.82 : 1) * flat, 1);
    }
    heart.scale.setScalar(lerp(0.55, 1.15, open)); at(heart, 0, -2 - open * 2);
    const shake = S.effects(dt, t);
    const bob = Math.sin(t * 1.1) * 1.1 * s;
    at(g, F[0] + shake, F[1] + bob); rotCW(g, Math.sin(t * 0.8) * 0.02);
    at(pad, F[0] + shake * 0.5, F[1] + 5 * s + bob * 0.6);
  };
  return S;
}
