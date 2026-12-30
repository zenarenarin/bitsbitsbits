// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// Endless Dodge. Built from src/*.ts by build.mjs; edit the sources, not this file.
"use strict";
(() => {
  // src/config.ts
  var HALF = 5;
  var SLAB_HALF = HALF * 1.04;
  var BAR_REACH = HALF * 1.18;
  var CAMERA_Z = 9;
  var TUNNEL_SCREENS = 1.5;
  var RING_SPACING = 8.4;
  var FIRST_GATE = 36;
  var SPAWN_AHEAD = 128;
  var STAGE_BREATHER = 24;
  var DEFAULTS = {
    startSpeed: 18,
    topSpeed: 34,
    openingStart: 3.9,
    openingEnd: 2.3,
    spacing: 21,
    rampStages: 4.5,
    pointRadius: 0.42,
    touchLift: 0,
    bank: 1,
    glow: 1
  };
  var gatesInStage = (stage) => 8 + stage;
  function difficulty(settings, stage, gateInStage) {
    const p = stage - 1 + gateInStage / gatesInStage(stage);
    return 1 - Math.exp(-p / settings.rampStages);
  }
  var lerp = (a, b, t) => a + (b - a) * t;
  var clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  var ease = (dt, tau) => 1 - Math.exp(-dt / tau);
  function makeRng(seed2) {
    let a = seed2 >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // src/obstacles.ts
  var SLIDE_RANGE = 34;
  function poseAt(slab2, rel, out) {
    const slide = clamp(rel - slab2.settle, 0, SLIDE_RANGE);
    const a = slab2.a + slab2.spin * rel;
    out.x = slab2.x + slab2.sx * slide;
    out.y = slab2.y + slab2.sy * slide;
    out.c = Math.cos(a);
    out.s = Math.sin(a);
    return out;
  }
  function slab(x, y, hw, hh, extra = {}) {
    return { x, y, hw, hh, a: 0, z: 0, d: 1, spin: 0, sx: 0, sy: 0, settle: 0, ...extra };
  }
  function wallWithOpening(cx, cy, w, h, d = 1) {
    const S = SLAB_HALF;
    const l = cx - w / 2, r = cx + w / 2, b = cy - h / 2, t = cy + h / 2;
    const out = [];
    if (S - t > 0.02) out.push(slab(0, (t + S) / 2, S, (S - t) / 2, { d }));
    if (b + S > 0.02) out.push(slab(0, (b - S) / 2, S, (b + S) / 2, { d }));
    const join = h / 2 + 0.04, z = -0.02;
    if (l + S > 0.02) out.push(slab((l - S) / 2, cy, (l + S) / 2, join, { d, z }));
    if (S - r > 0.02) out.push(slab((r + S) / 2, cy, (S - r) / 2, join, { d, z }));
    return out;
  }
  var transpose = (slabs) => slabs.map((p) => ({
    ...p,
    x: p.y,
    y: p.x,
    hw: p.hh,
    hh: p.hw,
    sx: p.sy,
    sy: p.sx
  }));
  var between = (rng, lo, hi) => lo + (hi - lo) * rng();
  var sign = (rng) => rng() < 0.5 ? -1 : 1;
  var PATTERNS = {
    // A large wall with one square, usually off-centre, opening.
    window({ opening, rng }) {
      const lim = HALF - opening / 2 - 0.25;
      return wallWithOpening(between(rng, -lim, lim), between(rng, -lim, lim), opening, opening);
    },
    // The same wall, with a long low or tall narrow opening.
    letterbox({ opening, rng }) {
      const w = opening * 1.7, h = opening * 0.82;
      const lx = HALF - w / 2 - 0.2, ly = HALF - h / 2 - 0.2;
      const out = wallWithOpening(between(rng, -lx, lx), between(rng, -ly, ly), w, h);
      return rng() < 0.5 ? transpose(out) : out;
    },
    // Two broad parallel panels with a full-length passage between them.
    corridor({ opening, rng }) {
      const g = opening * 0.9, lim = HALF - g / 2 - 0.9;
      const c = between(rng, -lim, lim), S = SLAB_HALF;
      const l = c - g / 2, r = c + g / 2;
      const out = [
        slab((l - S) / 2, 0, (l + S) / 2, BAR_REACH),
        slab((r + S) / 2, 0, (S - r) / 2, BAR_REACH, { z: 0.5 })
      ];
      return rng() < 0.5 ? transpose(out) : out;
    },
    // Two or three tall parallel bars, later tied together by a crossing bar.
    bars({ t, rng }) {
      const n = t > 0.25 && rng() < 0.7 ? 3 : 2;
      const hw = lerp(0.5, 0.72, t);
      const pitch = n === 3 ? lerp(3.3, 2.9, t) : between(rng, 2.6, 3.6);
      const c = between(rng, -1.5, 1.5);
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push(slab(c + (i - (n - 1) / 2) * pitch, 0, hw, BAR_REACH, { d: 1.2, z: i % 2 ? 0.9 : 0 }));
      }
      if (rng() < 0.35 + t * 0.5) {
        out.push(slab(0, between(rng, -2.6, 2.6), BAR_REACH, hw * 0.9, { z: 1.2, d: 1.1 }));
      }
      return rng() < 0.4 ? transpose(out) : out;
    },
    // One heavy bar across the tunnel, off-centre.
    offsetBar({ t, rng }) {
      const h = lerp(1.1, 1.9, t);
      const out = [slab(0, between(rng, -1.6, 1.6), BAR_REACH, h)];
      return rng() < 0.35 ? transpose(out) : out;
    },
    // A panel that fills more than half of the tunnel, sliding into place in later stages.
    halfPanel({ t, opening, rng }) {
      const side = sign(rng);
      const edge = between(rng, 0, HALF - opening * 0.95);
      const hh = (edge + SLAB_HALF) / 2;
      const slide = t > 0.4 ? 0.12 : 0;
      const out = [slab(0, side * (edge - hh), BAR_REACH, hh, { sy: -side * slide, settle: 5 })];
      return rng() < 0.45 ? transpose(out) : out;
    },
    // One vertical and one horizontal bar crossing.
    cross({ t, rng }) {
      const w = lerp(0.8, 1.35, t);
      return [
        slab(between(rng, -2.2, 2.2), 0, w, BAR_REACH, { z: 0.9, d: 1.1 }),
        slab(0, between(rng, -2.2, 2.2), BAR_REACH, w * 0.85, { d: 1.1 })
      ];
    },
    // Two by two bars.
    lattice({ t, rng }) {
      const w = lerp(0.42, 0.6, t);
      const gx = between(rng, 1.5, 1.9), gy = between(rng, 1.5, 1.9);
      const cx = between(rng, -0.8, 0.8), cy = between(rng, -0.8, 0.8);
      return [
        slab(cx - gx, 0, w, BAR_REACH, { z: 1.4, d: 0.9 }),
        slab(cx + gx, 0, w, BAR_REACH, { z: 1.4, d: 0.9 }),
        slab(0, cy - gy, BAR_REACH, w, { d: 0.9 }),
        slab(0, cy + gy, BAR_REACH, w, { d: 0.9 })
      ];
    },
    // A single bar turning steadily about its centre.
    rotor({ t, rng }) {
      return [slab(between(rng, -0.9, 0.9), between(rng, -0.9, 0.9), BAR_REACH * 1.05, lerp(0.75, 1.15, t), {
        a: rng() * Math.PI,
        spin: sign(rng) * lerp(0.022, 0.034, t),
        d: 1.1
      })];
    },
    // Two bars turning together.
    doubleRotor({ t, rng }) {
      const a = rng() * Math.PI, spin = sign(rng) * lerp(0.016, 0.026, t);
      const w = lerp(0.6, 0.85, t), split = between(rng, 1.1, Math.PI / 2);
      return [
        slab(0, 0, BAR_REACH * 1.05, w, { a, spin, d: 0.9 }),
        slab(0, 0, BAR_REACH * 1.05, w, { a: a + split, spin, d: 0.9, z: 1.1 })
      ];
    },
    // Four panels that slide in from the walls and stop, leaving a square opening.
    iris({ opening, rng }) {
      const o = opening * 1.02, lim = HALF - o / 2 - 0.9;
      const cx = between(rng, -lim, lim), cy = between(rng, -lim, lim);
      return wallWithOpening(cx, cy, o, o).map((p, i) => ({
        ...p,
        z: i < 2 ? 0 : 1.05,
        d: 0.95,
        // The side panels run the full height so the closing iris reads as four solid blocks.
        y: i < 2 ? p.y : 0,
        hh: i < 2 ? p.hh : SLAB_HALF,
        sx: i === 2 ? -0.2 : i === 3 ? 0.2 : 0,
        sy: i === 0 ? 0.2 : i === 1 ? -0.2 : 0,
        settle: 7
      }));
    },
    // Blocks pushed out of opposite walls, leaving a stepped passage.
    pistons({ opening, rng }) {
      const out = [];
      const cols = 3, w = SLAB_HALF * 2 / cols;
      let c = between(rng, -2, 2);
      for (let i = 0; i < cols; i++) {
        const x = -SLAB_HALF + w * (i + 0.5);
        c = clamp(c + between(rng, -1.5, 1.5), -2.6, 2.6);
        const g = opening * 1.05, top = c + g / 2, bottom = c - g / 2;
        out.push(slab(x, (top + SLAB_HALF) / 2, w / 2, (SLAB_HALF - top) / 2, { sy: 0.11, settle: 6, z: i * 0.35 }));
        out.push(slab(x, (bottom - SLAB_HALF) / 2, w / 2, (bottom + SLAB_HALF) / 2, { sy: -0.11, settle: 6, z: i * 0.35 }));
      }
      return rng() < 0.5 ? transpose(out) : out;
    },
    // Two broad panels at an angle with a diagonal passage.
    diagonal({ t, opening, rng }) {
      const a = sign(rng) * between(rng, 0.35, 1.1);
      const g = opening * 0.95, off = between(rng, -1.6, 1.6);
      const hh = lerp(1.5, 2.1, t), nx = -Math.sin(a), ny = Math.cos(a);
      const up = off + g / 2 + hh, dn = off - g / 2 - hh;
      return [
        slab(nx * up, ny * up, BAR_REACH * 1.12, hh, { a }),
        slab(nx * dn, ny * dn, BAR_REACH * 1.12, hh, { a, z: 0.5 })
      ];
    }
  };
  var depthOf = (slabs) => slabs.reduce((m, p) => Math.max(m, p.z + p.d), 0);

  // src/collision.ts
  var pose = { x: 0, y: 0, c: 1, s: 0 };
  function crossSection(slab2, rel, px, py) {
    poseAt(slab2, rel, pose);
    const dx = px - pose.x, dy = py - pose.y;
    const qx = Math.abs(dx * pose.c + dy * pose.s) - slab2.hw;
    const qy = Math.abs(-dx * pose.s + dy * pose.c) - slab2.hh;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
  }
  function touches(gate, rel, px, py, r) {
    for (const slab2 of gate.slabs) {
      const front = rel + slab2.z;
      const dz = Math.max(front, -(front + slab2.d), 0);
      if (dz >= r) continue;
      const dxy = Math.max(crossSection(slab2, rel, px, py), 0);
      if (dxy * dxy + dz * dz < r * r) return true;
    }
    return false;
  }
  var STEP = 0.12;
  function sweep(gates, m, r) {
    const lateral = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
    const forward = m.travel1 - m.travel0;
    let steps = 0;
    for (const g of gates) {
      if (g.s - m.travel0 - forward > r || g.s + g.depth - m.travel0 < -r) continue;
      steps = Math.min(128, Math.max(1, Math.ceil(Math.max(lateral, forward) / STEP)));
      break;
    }
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const x = m.x0 + (m.x1 - m.x0) * k, y = m.y0 + (m.y1 - m.y0) * k;
      const travel = m.travel0 + forward * k;
      for (const g of gates) {
        const rel = g.s - travel;
        if (rel > r) break;
        if (rel + g.depth < -r) continue;
        if (touches(g, rel, x, y, r)) return k;
      }
    }
    return -1;
  }

  // src/player.ts
  var TRAIL = 22;
  var TRAIL_SECONDS = 0.18;
  var FOLLOW_TAU = 0.014;
  var POINT_VERT = (
    /* glsl */
    `
  varying vec2 vP;
  uniform float uScale;
  void main() {
    vP = position.xy * uScale;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position.xy * uScale, 0.0, 1.0);
  }
`
  );
  var POINT_FRAG = (
    /* glsl */
    `
  precision highp float;
  uniform float uRadius; uniform float uGlow; uniform float uLive;
  varying vec2 vP;
  void main() {
    float d = length(vP) / uRadius;
    float aa = fwidth(d);
    float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    float ring = (1.0 - disc) * exp(-pow(max(d - 1.0, 0.0) / 0.2, 2.0)) * 0.34;
    float edge = 1.0 - smoothstep(3.4, 5.0, d);
    float halo = (1.0 - disc) * uGlow * uLive * edge * (0.26 * exp(-(d - 1.0) * 1.5) + 0.05 * exp(-(d - 1.0) * 0.5));
    gl_FragColor = vec4(vec3(disc * mix(0.28, 1.5, uLive) + halo), max(disc, ring));
  }
`
  );
  var Player = class {
    constructor(THREE, scene, settings) {
      this.scene = scene;
      this.settings = settings;
      this.x = 0;
      this.y = 0;
      /** Position at the previous frame, for swept collision. */
      this.px = 0;
      this.py = 0;
      this.vx = 0;
      this.live = 1;
      /** Pointer in canvas CSS px while touching. */
      this.finger = null;
      this.goal = { x: 0, y: 0 };
      this.hist = [];
      this.clock = 0;
      this.radius = settings.pointRadius;
      this.uniforms = {
        uRadius: { value: this.radius },
        uGlow: { value: settings.glow },
        uLive: { value: 1 },
        uScale: { value: this.radius * 5 }
      };
      const premultiplied = {
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor
      };
      this.mesh = new THREE.Mesh(
        scene.own(new THREE.PlaneGeometry(2, 2)),
        scene.own(new THREE.ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: this.uniforms, ...premultiplied }))
      );
      this.mesh.renderOrder = 11;
      this.mesh.frustumCulled = false;
      const g = scene.own(new THREE.BufferGeometry());
      this.trailPos = new Float32Array(TRAIL * 2 * 3);
      const along = new Float32Array(TRAIL * 2);
      const index = [];
      for (let i = 0; i < TRAIL; i++) {
        along[i * 2] = along[i * 2 + 1] = i / (TRAIL - 1);
        if (i) {
          const a = i * 2;
          index.push(a - 2, a - 1, a, a - 1, a + 1, a);
        }
      }
      g.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute("along", new THREE.BufferAttribute(along, 1));
      g.setIndex(index);
      this.trail = new THREE.Mesh(g, scene.own(new THREE.ShaderMaterial({
        vertexShader: "attribute float along; varying float vK; void main(){ vK = along; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
        fragmentShader: "precision highp float; uniform float uLive; varying float vK; void main(){ float a = pow(1.0 - vK, 1.6) * 0.5 * uLive; gl_FragColor = vec4(vec3(a), a * 0.5); }",
        uniforms: { uLive: this.uniforms.uLive },
        side: THREE.DoubleSide,
        ...premultiplied
      })));
      this.trail.renderOrder = 10;
      this.trail.frustumCulled = false;
      scene.scene.add(this.trail, this.mesh);
    }
    get touching() {
      return this.finger !== null;
    }
    press(id, x, y) {
      this.finger = { id, x, y };
    }
    drag(id, x, y) {
      if (this.finger?.id === id) {
        this.finger.x = x;
        this.finger.y = y;
      }
    }
    release(id) {
      if (this.finger?.id === id) this.finger = null;
    }
    letGo() {
      this.finger = null;
    }
    reset() {
      this.live = 1;
      this.vx = 0;
      this.hist.length = 0;
    }
    /** Moves to the finger. With no finger down the point simply stays where it was left. */
    steer(dt) {
      this.px = this.x;
      this.py = this.y;
      if (this.finger) {
        this.scene.toPlane(this.finger.x, this.finger.y - this.settings.touchLift, this.goal);
        this.moveTowards(this.goal.x, this.goal.y, dt, FOLLOW_TAU);
      } else {
        this.vx += -this.vx * ease(dt, 0.08);
      }
    }
    moveTowards(x, y, dt, tau) {
      const lim = HALF - this.radius, k = ease(dt, tau);
      this.x += (clamp(x, -lim, lim) - this.x) * k;
      this.y += (clamp(y, -lim, lim) - this.y) * k;
      if (dt > 0) this.vx += ((this.x - this.px) / dt - this.vx) * ease(dt, 0.08);
    }
    draw(dt, travel) {
      this.clock += dt;
      this.mesh.position.set(this.x, this.y, 0);
      this.uniforms.uLive.value = this.live * this.scene.dim * this.scene.dim;
      const h = this.hist;
      h.unshift({ x: this.x, y: this.y, at: travel, time: this.clock });
      while (h.length > 2 && this.clock - h[h.length - 1].time > TRAIL_SECONDS) h.pop();
      const now = this.clock, cam = this.scene.camera.position;
      let j = 0, prevX = 0, prevY = 0;
      for (let i = 0; i < TRAIL; i++) {
        const when = now - i / (TRAIL - 1) * TRAIL_SECONDS;
        while (j < h.length - 2 && h[j + 1].time > when) j++;
        const a = h[j], b = h[Math.min(j + 1, h.length - 1)];
        const k = a.time > b.time ? clamp((a.time - when) / (a.time - b.time), 0, 1) : 0;
        const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k;
        const z = Math.min(travel - (a.at + (b.at - a.at) * k), CAMERA_Z * 0.7);
        const f = CAMERA_Z / (CAMERA_Z - z);
        const sx = (x - cam.x) * f, sy = (y - cam.y) * f;
        let nx = 0, ny = 0;
        if (i) {
          const dx = sx - prevX, dy = sy - prevY, l = Math.hypot(dx, dy) || 1;
          nx = -dy / l;
          ny = dx / l;
        }
        prevX = sx;
        prevY = sy;
        const w = this.radius * 0.2 * (1 - i / TRAIL) / f, o = i * 6;
        this.trailPos[o] = x + nx * w;
        this.trailPos[o + 1] = y + ny * w;
        this.trailPos[o + 2] = z;
        this.trailPos[o + 3] = x - nx * w;
        this.trailPos[o + 4] = y - ny * w;
        this.trailPos[o + 5] = z;
      }
      this.trail.geometry.attributes.position.needsUpdate = true;
    }
  };

  // src/progression.ts
  var BOARD = "score";
  var KEY = "best";
  var Progression = class {
    constructor(ctx, onBest, onSaveFailed) {
      this.ctx = ctx;
      this.onBest = onBest;
      this.onSaveFailed = onSaveFailed;
      this.score = 0;
      this.best = 0;
      this.isBest = false;
      this.stage = 1;
      this.passed = 0;
      this.attempt = 0;
      this.track = ctx.game.score();
      const stored = Number(ctx.storage.get(KEY));
      if (Number.isFinite(stored) && stored > 0) this.best = Math.floor(stored);
      Promise.resolve().then(() => this.track.rank(BOARD, { scope: "global", period: "all_time" })).then((r) => {
        const v = r?.viewerRank?.value;
        if (typeof v === "number" && v > this.best) {
          this.best = Math.floor(v);
          this.onBest();
        }
      }).catch((e) => console.warn("best score unavailable", e));
    }
    start() {
      this.attempt++;
      this.score = 0;
      this.isBest = false;
      this.stage = 1;
      this.passed = 0;
      this.track.reset();
    }
    travelled(distance) {
      const s = Math.max(0, Math.floor(distance));
      if (s === this.score) return;
      this.score = s;
      this.track.set(s);
    }
    /** Counts a cleared gate. Returns the stage just cleared, or 0. */
    gatePassed(last) {
      this.passed = Math.min(this.passed + 1, gatesInStage(this.stage));
      if (!last) return 0;
      this.passed = 0;
      return this.stage++;
    }
    get stageProgress() {
      return this.passed / gatesInStage(this.stage);
    }
    finish() {
      if (this.score > this.best) {
        this.best = this.score;
        this.isBest = true;
        this.ctx.storage.set(KEY, this.best);
      }
      if (this.score <= 0) return;
      const run = this.attempt;
      Promise.resolve().then(() => this.track.submit(BOARD, { metadata: { stage: this.stage } })).catch((e) => {
        console.warn("score not submitted", e);
        if (run === this.attempt) this.onSaveFailed();
      });
    }
  };

  // src/spawner.ts
  var POOL = [
    ["window", 1, 5],
    ["corridor", 1, 1.4],
    ["offsetBar", 1, 1.2],
    ["halfPanel", 1, 1.4],
    ["bars", 2, 3],
    ["cross", 2, 1.6],
    ["letterbox", 2, 1.6],
    ["rotor", 3, 2.4],
    ["lattice", 3, 1.8],
    ["diagonal", 3, 1.4],
    ["iris", 4, 2],
    ["pistons", 5, 1.8],
    ["doubleRotor", 6, 1.8]
  ];
  var N = 21;
  var CELLS = N * N;
  var HAND_SPEED = 22;
  var REACTION = 0.3;
  function speedAt(settings, t) {
    return lerp(settings.startSpeed, settings.topSpeed, t);
  }
  var Spawner = class {
    constructor(settings, rng) {
      this.settings = settings;
      this.rng = rng;
      this.gates = [];
      /** Fairness facts for the most recent gate; read by the tests. */
      this.report = { safeCells: 0, worstMove: 0, allowedMove: 0 };
      this.relaxed = 0;
      this.cursor = 0;
      this.stage = 1;
      this.inStage = 0;
      this.recent = [];
      /** Remaining steps of a tightening run of openings (pattern 08). */
      this.run = 0;
      this.runAt = { x: 0, y: 0 };
      this.gx = new Float32Array(CELLS);
      this.gy = new Float32Array(CELLS);
      this.prev = new Uint8Array(CELLS);
      this.next = new Uint8Array(CELLS);
      this.camp = new Uint8Array(CELLS);
      this.best = new Uint8Array(CELLS);
      const lim = HALF - settings.pointRadius;
      for (let i = 0; i < CELLS; i++) {
        this.gx[i] = lerp(-lim, lim, i % N / (N - 1));
        this.gy[i] = lerp(-lim, lim, Math.floor(i / N) / (N - 1));
      }
      this.reset(rng);
    }
    reset(rng) {
      this.rng = rng;
      this.gates.length = 0;
      this.cursor = FIRST_GATE;
      this.stage = 1;
      this.inStage = 0;
      this.recent.length = 0;
      this.run = 0;
      this.relaxed = 0;
      this.prev.fill(1);
      this.camp.fill(1);
    }
    /** Keeps the tunnel populated up to `until` and drops gates that end before `from`. */
    update(from, until) {
      while (this.gates.length && this.gates[0].s + this.gates[0].depth < from) this.gates.shift();
      while (this.cursor < until) this.spawn();
    }
    spawn() {
      const { settings, rng } = this;
      const t = difficulty(settings, this.stage, this.inStage);
      const speed = speedAt(settings, t);
      const opening = lerp(settings.openingStart, settings.openingEnd, t);
      const last = this.inStage + 1 === gatesInStage(this.stage);
      const inRun = this.run > 0;
      if (!inRun && this.stage >= 4 && this.inStage < gatesInStage(this.stage) - 4 && rng() < 0.12) {
        this.run = 3;
        this.runAt = { x: (rng() - 0.5) * 4, y: (rng() - 0.5) * 4 };
      }
      const first = this.gates.length === 0 && this.stage === 1 && this.inStage === 0;
      let gap = first ? 0 : settings.spacing * lerp(1, 0.92, t) * lerp(0.94, 1.08, rng());
      if (this.stage > 1 && this.inStage === 0) gap += STAGE_BREATHER;
      if (inRun) gap = Math.max(8, speed * 0.42);
      let chosen = null;
      let kind = "window";
      let bestScore = Infinity;
      for (let stretch = 0; !chosen && stretch < 4; stretch++) {
        const reach = first ? Infinity : HAND_SPEED * Math.max(0.06, gap / speed - REACTION);
        let found = 0;
        for (let attempt = 0; attempt < 24 && found < 4; attempt++) {
          const k = this.run > 0 || first ? "window" : this.pick();
          const slabs = this.run > 0 ? this.runStep(opening) : PATTERNS[k]({ t, opening, rng });
          const score = this.judge(slabs, t, reach);
          if (score < 0) continue;
          found++;
          if (score < bestScore) {
            bestScore = score;
            chosen = slabs;
            kind = k;
            [this.best, this.next] = [this.next, this.best];
          }
        }
        if (!chosen) {
          gap += 5;
          this.relaxed++;
        }
      }
      if (!chosen) {
        chosen = wallWithOpening(0, 0, settings.openingStart * 1.3, settings.openingStart * 1.3);
        gap += 10;
        this.judge(chosen, 0, Infinity);
        [this.best, this.next] = [this.next, this.best];
      }
      this.measure(gap, speed, first);
      let camping = 0;
      for (let i = 0; i < CELLS; i++) camping += this.camp[i] &= this.best[i];
      if (!camping) this.camp.set(this.best);
      [this.prev, this.best] = [this.best, this.prev];
      const depth = depthOf(chosen);
      const s = this.cursor + gap;
      this.gates.push({ kind, s, depth, slabs: chosen, stage: this.stage, last });
      this.cursor = s + depth;
      if (this.run > 0) {
        this.run--;
      }
      this.recent.push(kind);
      if (this.recent.length > 2) this.recent.shift();
      if (last) {
        this.stage++;
        this.inStage = 0;
        this.run = 0;
      } else this.inStage++;
    }
    pick() {
      let total = 0;
      const weight = (k, from, w) => {
        if (this.stage < from) return 0;
        const repeats = this.recent.filter((r) => r === k).length;
        return w * (this.stage === from && from > 1 ? 1.6 : 1) * (repeats === 2 ? 0 : repeats ? 0.35 : 1);
      };
      for (const [k, from, w] of POOL) total += weight(k, from, w);
      let at = this.rng() * total;
      for (const [k, from, w] of POOL) {
        at -= weight(k, from, w);
        if (at < 0) return k;
      }
      return "window";
    }
    runStep(opening) {
      const size = opening * lerp(1, 1.3, this.run / 3);
      const lim = HALF - size / 2 - 0.25;
      this.runAt.x = clamp(this.runAt.x + (this.rng() - 0.5) * 2.2, -lim, lim);
      this.runAt.y = clamp(this.runAt.y + (this.rng() - 0.5) * 2.2, -lim, lim);
      return wallWithOpening(this.runAt.x, this.runAt.y, size, size);
    }
    /**
     * Fills `next` with the positions where the point clears every slab for the whole time it takes
     * to cross. Returns -1 when the gate is unfair, else a score: lower asks more of the player.
     */
    judge(slabs, t, reach) {
      const r = this.settings.pointRadius;
      const need = r + lerp(0.34, 0.16, t);
      let safe = 0, camping = 0;
      for (let i = 0; i < CELLS; i++) {
        const ok = clears(slabs, this.gx[i], this.gy[i], r, need) ? 1 : 0;
        this.next[i] = ok;
        safe += ok;
        camping += ok & this.camp[i];
      }
      if (safe < 4) return -1;
      if (reach !== Infinity && this.worstMove(this.next, reach) > reach) return -1;
      return camping / safe + this.rng() * 0.35;
    }
    /** Largest, over all safe places in the previous gate, of the shortest move into this one. */
    worstMove(next, giveUp = Infinity) {
      let worst = 0;
      for (let i = 0; i < CELLS; i++) {
        if (!this.prev[i]) continue;
        let near = Infinity;
        for (let j = 0; j < CELLS; j++) {
          if (!next[j]) continue;
          const dx = this.gx[i] - this.gx[j], dy = this.gy[i] - this.gy[j];
          const d = dx * dx + dy * dy;
          if (d < near) near = d;
        }
        if (near > worst) worst = near;
        if (worst > giveUp * giveUp) break;
      }
      return Math.sqrt(worst);
    }
    measure(gap, speed, first) {
      let safe = 0;
      for (let i = 0; i < CELLS; i++) safe += this.best[i];
      this.report = {
        safeCells: safe,
        worstMove: first ? 0 : this.worstMove(this.best),
        allowedMove: HAND_SPEED * (gap / speed - REACTION)
      };
    }
  };
  function clears(slabs, x, y, r, need) {
    for (const slab2 of slabs) {
      const from = -slab2.z + r, to = -(slab2.z + slab2.d) - r;
      const samples = slab2.spin || slab2.sx || slab2.sy ? 5 : 1;
      for (let k = 0; k < samples; k++) {
        const rel = samples === 1 ? to : from + (to - from) * k / (samples - 1);
        if (crossSection(slab2, rel, x, y) < need) return false;
      }
    }
    return true;
  }

  // src/game.ts
  var RESULT_DELAY = 0.45;
  var Game = class {
    constructor(ctx, THREE, scene, ui, sound, settings) {
      this.ctx = ctx;
      this.scene = scene;
      this.ui = ui;
      this.sound = sound;
      this.settings = settings;
      this.state = "ready";
      this.travel = 0;
      this.speed = 0;
      this.cleared = 0;
      this.clock = 0;
      this.sinceHit = 0;
      /** Eases time back in after the app returns to the foreground. */
      this.wake = 1;
      this.slow = { frames: 0, ms: 0 };
      this.spawner = new Spawner(settings, makeRng(seed()));
      this.player = new Player(THREE, scene, settings);
      this.progress = new Progression(ctx, () => this.refreshHud(), () => ui.warn("This score has not reached the leaderboard."));
      this.arrange();
      ui.setSound(sound.on);
      ui.screen("start");
    }
    arrange() {
      this.spawner.reset(makeRng(seed()));
      this.travel = 0;
      this.cleared = 0;
      this.speed = 0;
      this.spawner.update(0, SPAWN_AHEAD);
    }
    /** Begins a run, first or repeated, from a real touch. Nothing is reloaded. */
    start() {
      if (this.state === "playing") return;
      if (this.state === "over") this.arrange();
      this.state = "playing";
      this.wake = 1;
      this.scene.flash = 0;
      this.scene.shake = 0;
      this.player.reset();
      this.progress.start();
      this.ctx.platform.start();
      this.sound.begin(1);
      this.refreshHud();
      this.ui.screen("play");
    }
    resumed() {
      this.wake = 0;
      this.player.letGo();
      this.slow = { frames: 0, ms: 0 };
    }
    refreshHud() {
      const p = this.progress;
      this.ui.hud(p.score, Math.max(p.best, p.score), p.stage, p.stageProgress);
    }
    frame(dtMs) {
      const dt = Math.min(dtMs, 80) / 1e3;
      this.clock += dt;
      this.scene.moveCamera(dt, this.player);
      if (this.state === "playing") this.play(dt);
      else this.idle(dt);
      this.scene.scrim += ((this.state === "playing" ? 0.72 : 0) - this.scene.scrim) * ease(dt, 0.25);
      this.scene.update(this.player, this.travel, this.spawner.gates);
      this.player.draw(dt, this.state === "ready" ? this.clock * 9 : this.travel);
      this.scene.render();
      this.ui.tick(dt);
      this.watchPace(dtMs);
    }
    play(dt) {
      const { settings, player, spawner, scene, progress } = this;
      this.wake = Math.min(1, this.wake + dt / 1.1);
      const t = difficulty(settings, progress.stage, progress.passed);
      const want = speedAt(settings, t) * lerp(0.62, 1, clamp(this.travel / 40, 0, 1));
      this.speed = this.speed ? this.speed + (want - this.speed) * ease(dt, 0.6) : want;
      const before = this.travel;
      this.travel += this.speed * this.wake * dt;
      player.steer(dt);
      scene.dim += (1 - scene.dim) * ease(dt, 0.12);
      const at = sweep(spawner.gates, {
        x0: player.px,
        y0: player.py,
        x1: player.x,
        y1: player.y,
        travel0: before,
        travel1: this.travel
      }, player.radius);
      if (at >= 0) {
        player.x = lerp(player.px, player.x, at);
        player.y = lerp(player.py, player.y, at);
        this.travel = lerp(before, this.travel, at);
        this.crash();
        return;
      }
      progress.travelled(this.travel);
      for (const g of spawner.gates) {
        const end = g.s + g.depth + player.radius;
        if (end > this.travel) break;
        if (end <= this.cleared) continue;
        this.cleared = end;
        const stage = progress.gatePassed(g.last);
        if (stage) {
          this.ui.note(`Stage ${stage} clear`, 1.5);
          this.sound.cleared();
          this.sound.stage(stage + 1);
          this.ctx.platform.milestone("stage_clear", { stage });
          if (this.ctx.capabilities.haptics) this.ctx.platform.haptic("light");
        }
      }
      spawner.update(this.travel - 9, this.travel + SPAWN_AHEAD);
      this.refreshHud();
    }
    crash() {
      this.state = "over";
      this.sinceHit = 0;
      this.speed = 0;
      this.scene.flash = 0.85;
      this.scene.shake = 0.16;
      this.player.letGo();
      this.progress.travelled(this.travel);
      this.progress.finish();
      const { score, best, isBest, stage } = this.progress;
      this.ui.result(score, best, isBest);
      this.sound.hit(isBest);
      if (this.ctx.capabilities.haptics) this.ctx.platform.haptic("heavy");
      this.ctx.platform.fail({ score, stage });
    }
    idle(dt) {
      const { scene, player } = this;
      if (this.state === "over") {
        const shown = this.sinceHit >= RESULT_DELAY;
        this.sinceHit += dt;
        if (!shown && this.sinceHit >= RESULT_DELAY) this.ui.screen("over");
        scene.flash *= 1 - ease(dt, 0.075);
        scene.shake *= 1 - ease(dt, 0.07);
        if (this.sinceHit > RESULT_DELAY * 0.6) scene.dim += (0.2 - scene.dim) * ease(dt, 0.18);
        player.px = player.x;
        player.py = player.y;
        player.vx = 0;
      } else {
        player.px = player.x;
        player.py = player.y;
        player.moveTowards(Math.sin(this.clock * 0.7) * 1.5, 1.1 + Math.sin(this.clock * 1.1) * 0.7, dt, 0.3);
      }
    }
    /** Steps rendering down, never the rules, if the device cannot hold the pace. */
    watchPace(dtMs) {
      const s = this.slow;
      if (dtMs > 200) return;
      s.ms += dtMs;
      if (++s.frames < 75) return;
      if (s.ms / s.frames > 21.5) this.scene.degrade(this.ctx.nativeDpr);
      this.slow = { frames: 0, ms: 0 };
    }
  };
  var seed = () => Math.random() * 4294967295 >>> 0;

  // src/scene.ts
  var MAX_SLABS = 128;
  var MAX_SHADOWS = 14;
  var RINGS = 14;
  var MOTES = 70;
  var LIGHTING = (
    /* glsl */
    `
  uniform vec3 uPoint;
  uniform float uPointPower;
  uniform float uDim;
  const vec3 EYE = vec3(0.0, 0.0, ${CAMERA_Z.toFixed(1)});
  float depthFade(float z) { return exp(-pow(max(-z, 0.0) / 50.0, 1.7)); }
`
  );
  var SLAB_VERT = (
    /* glsl */
    `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vLocal;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormal = normalize(mat3(instanceMatrix) * normal);
    vLocal = position;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
  );
  var SLAB_FRAG = (
    /* glsl */
    `
  precision highp float;
  ${LIGHTING}
  uniform vec3 uCam;
  uniform vec3 uCamAxis;
  uniform vec4 uBoxA[${MAX_SHADOWS}];
  uniform vec4 uBoxB[${MAX_SHADOWS}];
  uniform int uBoxes;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vLocal;

  // The point is the light: walk the ray from it to this fragment and test the slabs between.
  float shadow(vec3 p) {
    float lit = 1.0;
    for (int i = 0; i < ${MAX_SHADOWS}; i++) {
      if (i >= uBoxes) break;
      vec4 b = uBoxB[i];
      float back = b.z - b.w;
      if (p.z > back - 0.05 || uPoint.z < b.z) continue;
      // Test at the back face and widen the penumbra with the distance travelled after it.
      float k = (uPoint.z - back) / (uPoint.z - p.z);
      vec2 q = mix(uPoint.xy, p.xy, k) - uBoxA[i].xy;
      q = vec2(q.x * b.x + q.y * b.y, -q.x * b.y + q.y * b.x);
      vec2 e = abs(q) - uBoxA[i].zw;
      float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
      float w = 0.03 + 0.22 * (1.0 - k);
      lit *= smoothstep(-w, w, d);
    }
    return lit;
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 toEye = uCam - vWorld;
    float eye = length(toEye);

    // Broad soft light from the viewer, narrowing towards the frame edge as in the recording.
    float cone = clamp(dot(toEye / eye, uCamAxis), 0.0, 1.0);
    float key = max(dot(n, normalize(vec3(0.18, 0.42, 1.0))), 0.0);
    float sky = 0.5 + 0.5 * dot(n, vec3(0.25, 0.85, 0.0));
    float base = (0.14 * sky + 0.6 * key) * mix(0.3, 1.0, pow(cone, 3.2));

    // Side faces sink into shade towards the back of the slab.
    float side = 1.0 - smoothstep(0.2, 0.7, n.z);
    base *= mix(1.0, mix(0.55, 1.0, vLocal.z + 0.5), side);

    vec3 l = uPoint - vWorld;
    float d2 = dot(l, l);
    float facing = clamp(dot(n, l / sqrt(d2)) * 0.8 + 0.2, 0.0, 1.0);
    float reach = 0.30 / (1.0 + d2 * 0.12) + 0.26 / (1.0 + d2 * 0.004);
    float glow = uPointPower * facing * reach * (reach > 0.01 ? shadow(vWorld) : 0.0);

    float c = (base + glow) * depthFade(vWorld.z) * uDim;

    // Dissolve what has already passed, so it never hides the next opening.
    float a = 1.0 - smoothstep(${(CAMERA_Z * 0.14).toFixed(2)}, ${(CAMERA_Z * 0.62).toFixed(2)}, vWorld.z);
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(c), a);
  }
`
  );
  var LINE_VERT = (
    /* glsl */
    `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
  );
  var LINE_FRAG = (
    /* glsl */
    `
  precision highp float;
  ${LIGHTING}
  varying vec3 vWorld;
  void main() {
    vec3 l = uPoint - vWorld;
    float near = uPointPower * 0.42 / (1.0 + dot(l, l) * 0.14);
    float c = (0.115 + near) * depthFade(vWorld.z * 0.8) * uDim;
    float a = 1.0 - smoothstep(1.0, ${(CAMERA_Z * 0.9).toFixed(2)}, vWorld.z);
    gl_FragColor = vec4(vec3(c), a);
  }
`
  );
  var MOTE_VERT = (
    /* glsl */
    `
  uniform float uTravel;
  uniform float uPixels;
  varying float vA;
  void main() {
    vec3 p = position;
    p.z = mod(p.z + uTravel, 70.0) - 64.0;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uPixels * 0.035 / max(-mv.z, 0.5), 1.0, 9.0);
    vA = 0.34 * exp(-pow(max(-p.z, 0.0) / 34.0, 2.0)) * smoothstep(6.0, 2.0, p.z);
  }
`
  );
  var QUAD_VERT = (
    /* glsl */
    `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
  );
  var DOWN_FRAG = (
    /* glsl */
    `
  precision highp float;
  uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec3 c = vec3(0.0);
    c += min(texture2D(uMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb, 2.0);
    c += min(texture2D(uMap, vUv + uTexel * vec2( 1.0, -1.0)).rgb, 2.0);
    c += min(texture2D(uMap, vUv + uTexel * vec2(-1.0,  1.0)).rgb, 2.0);
    c += min(texture2D(uMap, vUv + uTexel * vec2( 1.0,  1.0)).rgb, 2.0);
    c *= 0.25;
    gl_FragColor = vec4(c * smoothstep(0.72, 1.15, c.r), 1.0);
  }
`
  );
  var BLUR_FRAG = (
    /* glsl */
    `
  precision highp float;
  uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uMap, vUv).rgb * 0.1964;
    c += (texture2D(uMap, vUv + uTexel * 1.41).rgb + texture2D(uMap, vUv - uTexel * 1.41).rgb) * 0.2969;
    c += (texture2D(uMap, vUv + uTexel * 3.29).rgb + texture2D(uMap, vUv - uTexel * 3.29).rgb) * 0.0945;
    c += (texture2D(uMap, vUv + uTexel * 5.18).rgb + texture2D(uMap, vUv - uTexel * 5.18).rgb) * 0.0104;
    gl_FragColor = vec4(c, 1.0);
  }
`
  );
  var FINAL_FRAG = (
    /* glsl */
    `
  precision highp float;
  uniform sampler2D uMap; uniform sampler2D uBloom;
  uniform float uBloomPower; uniform float uFlash; uniform float uTime; uniform vec2 uScrim;
  varying vec2 vUv;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    float c = texture2D(uMap, vUv).r + texture2D(uBloom, vUv).r * uBloomPower;
    // Soft shoulder: highlights roll off instead of clipping into a flat white shape.
    c = c < 0.8 ? c : 0.8 + 0.2 * (1.0 - exp(-(c - 0.8) / 0.2));
    // Shade behind the HUD, so white text holds over a white slab.
    c *= 1.0 - uScrim.y * smoothstep(uScrim.x, uScrim.x * 0.45, 1.0 - vUv.y);
    c = mix(c, 1.0, uFlash);
    // Dither: the tunnel is nearly all dark gradients, which band badly in 8 bits.
    c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.013;
    gl_FragColor = vec4(vec3(c), 1.0);
  }
`
  );
  var TIERS = [
    { dpr: 2, samples: 4, bloom: true },
    { dpr: 1.5, samples: 4, bloom: true },
    { dpr: 1.25, samples: 2, bloom: false },
    { dpr: 1, samples: 0, bloom: false }
  ];
  var GameScene = class {
    constructor(THREE, canvas, settings) {
      this.THREE = THREE;
      this.settings = settings;
      /** Half-size of the visible area on the player plane. */
      this.view = { hw: 1, hh: 1 };
      /** Share of the player's offset that the camera follows on each axis. */
      this.follow = { x: 0.4, y: 0.15 };
      this.dim = 1;
      this.flash = 0;
      this.shake = 0;
      /** Strength of the shade behind the HUD, and its lower edge in CSS px. */
      this.scrim = 0;
      this.scrimPx = 160;
      this.tier = 0;
      this.roll = 0;
      this.time = 0;
      this.pose = { x: 0, y: 0, c: 1, s: 0 };
      this.disposables = [];
      this.size = { w: 1, h: 1, dpr: 1 };
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: "high-performance" });
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      this.renderer.setClearColor(0, 1);
      this.renderer.autoClear = true;
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(75, 1, 0.8, 160);
      this.camera.position.z = CAMERA_Z;
      this.lighting = {
        uPoint: { value: new THREE.Vector3() },
        uPointPower: { value: 1 },
        uDim: { value: 1 }
      };
      this.slabUniforms = {
        ...this.lighting,
        uCam: { value: this.camera.position },
        uCamAxis: { value: new THREE.Vector3(0, 0, 1) },
        uBoxA: { value: Array.from({ length: MAX_SHADOWS }, () => new THREE.Vector4()) },
        uBoxB: { value: Array.from({ length: MAX_SHADOWS }, () => new THREE.Vector4()) },
        uBoxes: { value: 0 }
      };
      const box = this.own(new THREE.BoxGeometry(1, 1, 1));
      const slabMaterial = this.own(new THREE.ShaderMaterial({
        vertexShader: SLAB_VERT,
        fragmentShader: SLAB_FRAG,
        uniforms: this.slabUniforms,
        transparent: true
      }));
      this.slabs = this.instanced(box, slabMaterial, MAX_SLABS);
      this.slabs.renderOrder = 2;
      const lineMaterial = this.own(new THREE.ShaderMaterial({
        vertexShader: LINE_VERT,
        fragmentShader: LINE_FRAG,
        uniforms: this.lighting,
        transparent: true
      }));
      this.rings = this.instanced(box, lineMaterial, RINGS * 4);
      this.rings.renderOrder = 3;
      const rails = this.instanced(box, lineMaterial, 4);
      rails.renderOrder = 3;
      const t = 0.055, length = 150;
      for (let i = 0; i < 4; i++) {
        const x = i & 1 ? HALF : -HALF, y = i & 2 ? HALF : -HALF;
        write(rails, i, x, y, CAMERA_Z - 1 - length / 2, 1, 0, t, t, length);
      }
      const pos = new Float32Array(MOTES * 3);
      let h = 7;
      const rnd = () => (h = h * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < MOTES; i++) {
        pos[i * 3] = (rnd() - 0.5) * 2 * HALF;
        pos[i * 3 + 1] = (rnd() - 0.5) * 2 * HALF;
        pos[i * 3 + 2] = rnd() * 70;
      }
      const moteGeometry = this.own(new THREE.BufferGeometry());
      moteGeometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.motes = { travel: { value: 0 }, pixels: { value: 1 } };
      const motes = new THREE.Points(moteGeometry, this.own(new THREE.ShaderMaterial({
        vertexShader: MOTE_VERT,
        fragmentShader: "uniform float uDim; varying float vA; void main(){ gl_FragColor = vec4(vec3(vA * uDim), 1.0); }",
        uniforms: { uTravel: this.motes.travel, uPixels: this.motes.pixels, uDim: this.lighting.uDim },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })));
      motes.frustumCulled = false;
      motes.renderOrder = 4;
      this.scene.add(motes);
      this.quadScene = new THREE.Scene();
      this.quadCamera = new THREE.Camera();
      const pass = (fragmentShader, uniforms) => this.own(new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
      this.down = pass(DOWN_FRAG, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
      this.blur = pass(BLUR_FRAG, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
      this.final = pass(FINAL_FRAG, {
        uMap: { value: null },
        uBloom: { value: null },
        uBloomPower: { value: 0 },
        uFlash: { value: 0 },
        uTime: { value: 0 },
        uScrim: { value: new THREE.Vector2(0.2, 0) }
      });
      this.quad = new THREE.Mesh(this.own(new THREE.PlaneGeometry(2, 2)), this.final);
      this.quad.frustumCulled = false;
      this.quadScene.add(this.quad);
    }
    own(d) {
      this.disposables.push(d);
      return d;
    }
    instanced(g, m, n) {
      const mesh = new this.THREE.InstancedMesh(g, m, n);
      mesh.instanceMatrix.setUsage(this.THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.disposables.push(mesh);
      return mesh;
    }
    resize(width, height, nativeDpr) {
      const { THREE } = this, tier = TIERS[this.tier];
      const dpr = Math.min(nativeDpr || 1, tier.dpr);
      this.size = { w: width, h: height, dpr };
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
      const aspect = width / height;
      this.view.hh = Math.max(HALF / TUNNEL_SCREENS / aspect, HALF * 1.12);
      this.view.hw = this.view.hh * aspect;
      this.camera.fov = 2 * Math.atan(this.view.hh / CAMERA_Z) * 180 / Math.PI;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      const reach = HALF - this.settings.pointRadius;
      this.follow.x = clamp(1 - 0.84 * this.view.hw / reach, 0.12, 0.6);
      this.follow.y = clamp(1 - 0.56 * this.view.hh / reach, 0.12, 0.6);
      const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
      this.releaseTargets();
      const type = this.renderer.extensions.has("EXT_color_buffer_float") || this.renderer.extensions.has("EXT_color_buffer_half_float") ? THREE.HalfFloatType : THREE.UnsignedByteType;
      this.target = new THREE.WebGLRenderTarget(w, h, { type, samples: tier.samples });
      const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
      this.bloomA = new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false });
      this.bloomB = new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false });
      this.motes.pixels.value = h / 2 / Math.tan(this.camera.fov * Math.PI / 360);
    }
    /** Drops one quality tier. Returns false when already at the lowest. */
    degrade(nativeDpr) {
      if (this.tier >= TIERS.length - 1) return false;
      this.tier++;
      this.resize(this.size.w, this.size.h, nativeDpr);
      return true;
    }
    /** Where a screen position (CSS px) lands on the player plane, through the current camera. */
    toPlane(px, py, out) {
      const ox = (px / this.size.w * 2 - 1) * this.view.hw;
      const oy = (1 - py / this.size.h * 2) * this.view.hh;
      const c = Math.cos(this.roll), s = Math.sin(this.roll);
      out.x = this.camera.position.x + ox * c - oy * s;
      out.y = this.camera.position.y + ox * s + oy * c;
    }
    /** Runs before the finger is read, so the mapping uses the camera this frame is drawn with. */
    moveCamera(dt, player) {
      this.time += dt;
      const cam = this.camera.position;
      cam.x += (player.x * this.follow.x - cam.x) * ease(dt, 0.13);
      cam.y += (player.y * this.follow.y - cam.y) * ease(dt, 0.13);
      const bank = clamp(player.vx * 6e-3, -0.1, 0.1) * this.settings.bank;
      this.roll += (bank - this.roll) * ease(dt, 0.2);
      this.camera.rotation.z = this.roll;
      this.camera.updateMatrixWorld();
    }
    update(player, travel, gates) {
      this.lighting.uPoint.value.set(player.x, player.y, 0.35);
      this.lighting.uPointPower.value = player.live * this.settings.glow;
      this.lighting.uDim.value = this.dim;
      this.motes.travel.value = travel;
      this.placeRings(travel);
      this.placeSlabs(travel, gates);
    }
    placeRings(travel) {
      const t = 0.055, first = Math.floor((travel - CAMERA_Z) / RING_SPACING);
      for (let i = 0; i < RINGS; i++) {
        const z = -((first + i) * RING_SPACING - travel);
        write(this.rings, i * 4, 0, HALF, z, 1, 0, HALF * 2, t, t);
        write(this.rings, i * 4 + 1, 0, -HALF, z, 1, 0, HALF * 2, t, t);
        write(this.rings, i * 4 + 2, HALF, 0, z, 1, 0, t, HALF * 2, t);
        write(this.rings, i * 4 + 3, -HALF, 0, z, 1, 0, t, HALF * 2, t);
      }
      this.rings.instanceMatrix.needsUpdate = true;
    }
    placeSlabs(travel, gates) {
      const boxA = this.slabUniforms.uBoxA.value;
      const boxB = this.slabUniforms.uBoxB.value;
      let n = 0, shadows = 0;
      for (let g = gates.length - 1; g >= 0; g--) {
        const gate = gates[g], rel = gate.s - travel;
        for (let i = gate.slabs.length - 1; i >= 0 && n < MAX_SLABS; i--) {
          const p = gate.slabs[i];
          poseAt(p, rel, this.pose);
          const front = -(rel + p.z);
          write(this.slabs, n++, this.pose.x, this.pose.y, front - p.d / 2, this.pose.c, this.pose.s, p.hw * 2, p.hh * 2, p.d);
        }
      }
      for (const gate of gates) {
        const rel = gate.s - travel;
        if (rel + gate.depth < 0) continue;
        if (rel > 45 || shadows + gate.slabs.length > MAX_SHADOWS) break;
        for (const p of gate.slabs) {
          poseAt(p, rel, this.pose);
          boxA[shadows].set(this.pose.x, this.pose.y, p.hw, p.hh);
          boxB[shadows].set(this.pose.c, this.pose.s, -(rel + p.z), p.d);
          shadows++;
        }
      }
      this.slabUniforms.uBoxes.value = shadows;
      this.slabs.count = n;
      this.slabs.instanceMatrix.needsUpdate = true;
    }
    render() {
      const { renderer, camera } = this, tier = TIERS[this.tier];
      const cam = camera.position, kx = cam.x, ky = cam.y;
      if (this.shake > 0) {
        cam.x += Math.sin(this.time * 71) * this.shake;
        cam.y += Math.cos(this.time * 83) * this.shake;
      }
      camera.updateMatrixWorld();
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, camera);
      cam.x = kx;
      cam.y = ky;
      if (tier.bloom) {
        this.pass(this.down, this.target.texture, 1 / this.target.width, 1 / this.target.height, this.bloomA);
        const tx = 1 / this.bloomA.width, ty = 1 / this.bloomA.height;
        this.pass(this.blur, this.bloomA.texture, tx, 0, this.bloomB);
        this.pass(this.blur, this.bloomB.texture, 0, ty, this.bloomA);
        this.pass(this.blur, this.bloomA.texture, tx * 2.4, 0, this.bloomB);
        this.pass(this.blur, this.bloomB.texture, 0, ty * 2.4, this.bloomA);
      }
      const u = this.final.uniforms;
      u.uMap.value = this.target.texture;
      u.uBloom.value = this.bloomA.texture;
      u.uBloomPower.value = tier.bloom ? 0.34 * this.settings.glow : 0;
      u.uFlash.value = this.flash;
      u.uTime.value = this.time;
      u.uScrim.value.set(this.scrimPx / this.size.h, this.scrim);
      this.quad.material = this.final;
      renderer.setRenderTarget(null);
      renderer.render(this.quadScene, this.quadCamera);
    }
    pass(m, map, x, y, to) {
      m.uniforms.uMap.value = map;
      m.uniforms.uTexel.value.set(x, y);
      this.quad.material = m;
      this.renderer.setRenderTarget(to);
      this.renderer.render(this.quadScene, this.quadCamera);
    }
    releaseTargets() {
      this.target?.dispose();
      this.bloomA?.dispose();
      this.bloomB?.dispose();
    }
    dispose() {
      this.releaseTargets();
      for (const d of this.disposables) d.dispose();
      this.renderer.dispose();
    }
  };
  function write(m, i, x, y, z, c, s, w, h, d) {
    const e = m.instanceMatrix.array, o = i * 16;
    e[o] = c * w;
    e[o + 1] = s * w;
    e[o + 2] = 0;
    e[o + 3] = 0;
    e[o + 4] = -s * h;
    e[o + 5] = c * h;
    e[o + 6] = 0;
    e[o + 7] = 0;
    e[o + 8] = 0;
    e[o + 9] = 0;
    e[o + 10] = d;
    e[o + 11] = 0;
    e[o + 12] = x;
    e[o + 13] = y;
    e[o + 14] = z;
    e[o + 15] = 1;
  }

  // src/ui.ts
  var CSS = `
.ed{position:absolute;inset:0;color:#fff;font-family:"Space Grotesk",Inter,system-ui,-apple-system,sans-serif;
  font-weight:400;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none;
  padding:var(--t) var(--r) var(--b) var(--l);box-sizing:border-box}
.ed *{box-sizing:border-box;margin:0}
.ed-hud{position:absolute;left:var(--l);right:var(--r);top:var(--t);display:flex;justify-content:space-between;
  align-items:flex-start;transition:opacity .3s}
.ed-score{font-size:34px;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ed-small{font-size:13px;line-height:1.3;letter-spacing:.01em;font-variant-numeric:tabular-nums;opacity:.72;margin-top:6px}
.ed-stage{text-align:right;font-size:13px;line-height:1.3;opacity:.72;padding-top:3px}
.ed-bar{width:64px;height:2px;background:rgba(255,255,255,.28);margin:7px 0 0 auto;overflow:hidden}
.ed-bar i{display:block;height:100%;background:#fff;transform-origin:0 50%;transform:scaleX(0);transition:transform .25s}
.ed-note{position:absolute;left:0;right:0;top:24%;text-align:center;font-size:22px;letter-spacing:.01em;opacity:0;
  transition:opacity .35s}
.ed-panel{position:absolute;left:var(--l);right:var(--r);bottom:var(--b);display:flex;flex-direction:column;
  transition:opacity .3s}
.ed-title{font-size:min(17vw,88px);line-height:.9;letter-spacing:-.045em;font-weight:500}
.ed-line{font-size:17px;line-height:1.4;margin-top:18px}
.ed-cue{font-size:17px;margin-top:34px;display:flex;align-items:center;gap:12px}
.ed-cue i{width:12px;height:12px;border-radius:50%;background:#fff;animation:ed-breathe 1.8s ease-in-out infinite}
@keyframes ed-breathe{50%{transform:scale(.55);opacity:.5}}
.ed-final{font-size:min(27vw,140px);line-height:.86;letter-spacing:-.055em;font-weight:500;margin-left:-.04em;
  font-variant-numeric:tabular-nums}
.ed-best{font-size:17px;margin-top:18px}
.ed-warn{font-size:13px;opacity:.7;margin-top:6px;min-height:17px}
.ed-retry{pointer-events:auto;appearance:none;border:0;border-radius:0;background:#fff;color:#000;font:inherit;font-weight:500;font-size:19px;
  height:60px;width:100%;max-width:420px;margin-top:22px;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
.ed-retry:active{background:#cfcfcf}
.ed-retry:focus-visible{outline:2px solid #fff;outline-offset:4px}
.ed-sound{pointer-events:auto;appearance:none;border:0;background:none;color:inherit;font:inherit;font-size:13px;padding:14px 0 14px 24px;
  margin:-14px 0 0;cursor:pointer;touch-action:none;opacity:.72;-webkit-tap-highlight-color:transparent}
.ed-off{opacity:0!important;visibility:hidden;pointer-events:none!important}
.ed-off *{pointer-events:none!important}
@media (max-height:520px){.ed-title{font-size:56px}.ed-final{font-size:72px}.ed-cue{margin-top:14px}}
`;
  var Interface = class {
    constructor(ctx) {
      this.ctx = ctx;
      this.el = {};
      this.shown = { score: -1, best: -1, stage: -1, bar: -1 };
      this.noteLeft = 0;
      this.root = ctx.createRoot({ layer: "overlay", input: "passthrough" });
      this.root.innerHTML = `<style>${CSS}</style>
      <div class="ed">
        <div class="ed-hud ed-off" data-e="hud">
          <div><div class="ed-score" data-e="score">0</div><div class="ed-small" data-e="best"></div></div>
          <div class="ed-stage"><span data-e="stage">Stage 1</span><div class="ed-bar"><i data-e="bar"></i></div></div>
        </div>
        <div class="ed-hud" data-e="top" style="justify-content:flex-end"><button class="ed-sound" type="button" data-e="sound"></button></div>
        <div class="ed-note" data-e="note" aria-live="polite"></div>
        <div class="ed-panel" data-e="start">
          <h1 class="ed-title">Endless<br>Dodge</h1>
          <p class="ed-line">Guide the light. Touch nothing.</p>
          <p class="ed-cue"><i></i><span data-e="cue">Touch and hold to start</span></p>
        </div>
        <div class="ed-panel ed-off" data-e="over">
          <div class="ed-final" data-e="final">0</div>
          <p class="ed-best" data-e="finalBest"></p>
          <p class="ed-warn" data-e="warn"></p>
          <button class="ed-retry" type="button" data-e="retry">Retry</button>
        </div>
      </div>`;
      this.root.querySelectorAll("[data-e]").forEach((n) => {
        this.el[n.dataset.e] = n;
      });
      this.retry = this.el.retry;
      this.sound = this.el.sound;
      this.layout();
    }
    /** Lower edge of the HUD in CSS px. */
    get hudBottom() {
      return (this.ctx.contentSafeArea ?? this.ctx.safeArea).top + 90;
    }
    layout() {
      const a = this.ctx.contentSafeArea ?? this.ctx.safeArea, s = this.root.style;
      s.setProperty("--t", `${Math.max(a.top, 0) + 16}px`);
      s.setProperty("--b", `${Math.max(a.bottom, 0) + 20}px`);
      s.setProperty("--l", `${Math.max(a.left, 0) + 20}px`);
      s.setProperty("--r", `${Math.max(a.right, 0) + 20}px`);
    }
    show(name, on) {
      this.el[name].classList.toggle("ed-off", !on);
    }
    screen(which) {
      this.show("start", which === "start");
      this.show("over", which === "over");
      this.show("hud", which === "play");
      this.show("top", which !== "play");
      if (which !== "play") this.hideNote();
    }
    setSound(on) {
      this.sound.textContent = on ? "Sound on" : "Sound off";
    }
    hud(score, best, stage, progress) {
      const s = this.shown;
      if (s.score !== score) this.el.score.textContent = String(s.score = score);
      if (s.best !== best) this.el.best.textContent = (s.best = best) > 0 ? `Best ${best}` : "";
      if (s.stage !== stage) this.el.stage.textContent = `Stage ${s.stage = stage}`;
      if (s.bar !== progress) this.el.bar.style.transform = `scaleX(${(s.bar = progress).toFixed(3)})`;
    }
    note(text, seconds) {
      this.el.note.textContent = text;
      this.el.note.style.opacity = "1";
      this.noteLeft = seconds;
    }
    hideNote() {
      this.noteLeft = 0;
      this.el.note.style.opacity = "0";
    }
    tick(dt) {
      if (this.noteLeft > 0 && (this.noteLeft -= dt) <= 0) this.hideNote();
    }
    result(score, best, isBest) {
      this.el.final.textContent = String(score);
      this.el.finalBest.textContent = isBest ? "New best" : `Best ${best}`;
      this.el.warn.textContent = "";
    }
    warn(text) {
      this.el.warn.textContent = text;
    }
  };

  // src/audio.ts
  var Sound = class {
    constructor(ctx) {
      this.ctx = ctx;
      this.playing = false;
      this.on = ctx.storage.get("sound") !== false;
    }
    run(fn) {
      if (!this.ctx.capabilities.backgroundMusic) return;
      try {
        const r = fn();
        if (r instanceof Promise) r.catch((e) => console.warn("sound", e));
      } catch (e) {
        console.warn("sound", e);
      }
    }
    toggle() {
      this.on = !this.on;
      this.ctx.storage.set("sound", this.on);
      if (this.on) this.begin(1);
      else this.stop();
    }
    /** Call from a touch, so the audio context may unlock. */
    begin(stage) {
      if (!this.on) return;
      this.run(() => this.ctx.music.unlock());
      if (!this.playing) {
        this.playing = true;
        this.run(() => this.ctx.music.play({
          preset: "drone",
          id: "tunnel",
          volume: 0.32,
          tempo: 76,
          intensity: 0.2,
          density: 0.25,
          scale: "minorPentatonic",
          root: 55,
          filterCutoff: 900,
          fadeInMs: 900
        }));
      }
      this.run(() => this.ctx.music.setVolume(0.32, { fadeMs: 400 }));
      this.stage(stage);
    }
    stage(stage) {
      if (this.on) this.run(() => this.ctx.music.setIntensity(Math.min(0.85, 0.2 + stage * 0.09), { fadeMs: 1200 }));
    }
    cleared() {
      if (this.on) this.run(() => this.ctx.music.sting("success", { volume: 0.14, root: 220 }));
    }
    hit(isBest) {
      if (!this.on) return;
      this.run(() => this.ctx.music.setVolume(0.12, { fadeMs: 500 }));
      this.run(() => this.ctx.music.sting(isBest ? "win" : "danger", { volume: 0.22, root: isBest ? 220 : 82 }));
    }
    stop() {
      this.playing = false;
      this.run(() => this.ctx.music.stop({ fadeOutMs: 300 }));
    }
  };

  // src/main.ts
  var KNOBS = {
    startSpeed: "start_speed",
    topSpeed: "top_speed",
    openingStart: "opening_start",
    openingEnd: "opening_end",
    spacing: "spacing",
    rampStages: "ramp_stages",
    pointRadius: "point_radius",
    touchLift: "touch_lift",
    bank: "bank",
    glow: "glow"
  };
  function readSettings(ctx) {
    const out = { ...DEFAULTS };
    for (const k of Object.keys(KNOBS)) {
      const v = ctx.tune?.number(KNOBS[k]);
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  }
  async function init(ctx) {
    const canvas = ctx.createCanvas({ touchAction: "none", layer: "background" });
    canvas.style.background = "#000";
    const ui = new Interface(ctx);
    ctx.loadFont("Space Grotesk", "space-grotesk", "1.0.0", { weight: "300 700", display: "swap" }).catch((e) => console.warn("font", e));
    let THREE;
    let scene;
    const settings = readSettings(ctx);
    try {
      THREE = await ctx.importModule("three", "0.164.1");
      scene = new GameScene(THREE, canvas, settings);
    } catch (e) {
      ctx.platform.error({ stage: "renderer", message: String(e?.message ?? e) });
      ui.root.querySelector('[data-e="cue"]').textContent = "The 3D view could not load. Close and reopen to try again.";
      ctx.markVisualReady("error");
      ctx.platform.ready();
      throw e;
    }
    let gone = false;
    ctx.onDestroy(() => {
      gone = true;
      scene.dispose();
    });
    const sound = new Sound(ctx);
    ctx.onResize(() => {
      scene.resize(ctx.width, ctx.height, ctx.nativeDpr);
      ui.layout();
      scene.scrimPx = ui.hudBottom * 1.5;
    }, { immediate: true });
    const game = new Game(ctx, THREE, scene, ui, sound, settings);
    const local = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.pointerId, e.clientX - r.left, e.clientY - r.top];
    };
    const begin = (e, target) => {
      e.preventDefault();
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
      }
      game.start();
      game.player.press(...local(e));
    };
    ctx.listen(canvas, "pointerdown", (e) => {
      if (e.button > 0) return;
      if (game.state === "ready") begin(e, canvas);
      else if (game.state === "playing") {
        e.preventDefault();
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
        }
        game.player.press(...local(e));
        ctx.platform.interact();
      }
    });
    ctx.listen(ui.retry, "pointerdown", (e) => {
      if (e.button <= 0 && game.state === "over") begin(e, ui.retry);
    });
    ctx.listen(ui.retry, "click", () => {
      if (game.state === "over") game.start();
    });
    ctx.listen(ui.sound, "click", () => {
      sound.toggle();
      ui.setSound(sound.on);
    });
    for (const target of [canvas, ui.retry]) {
      ctx.listen(target, "pointermove", (e) => {
        if (e.pointerType === "mouse" && game.state === "playing" && !game.player.touching) game.player.press(...local(e));
        game.player.drag(...local(e));
      });
      const end = (e) => {
        if (e.pointerType !== "mouse") game.player.release(e.pointerId);
      };
      ctx.listen(target, "pointerup", end);
      ctx.listen(target, "pointercancel", end);
    }
    game.frame(16);
    ctx.markVisualReady("first-frame");
    ctx.platform.ready();
    ctx.game.loop({
      maxDeltaMs: 80,
      update: (dt) => {
        if (!gone) game.frame(dt);
      },
      onResume: () => game.resumed()
    });
    if (false) window.__game = game;
  }
  window.plethoraBit = {
    meta: {
      title: "Endless Dodge",
      runtime: "plethora-bit@2",
      tags: ["arcade", "dodge", "endless", "3d"],
      permissions: ["haptics", "backgroundMusic", "storage"]
    },
    init
  };
})();
