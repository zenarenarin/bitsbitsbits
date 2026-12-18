// =====================================================================
// Rendering (three.js). An endless vertical column on the z = 0 plane: the
// camera follows the diver down; layers and walls scroll their textures so
// they never end; world objects are drawn from pools that follow the chunks
// the simulation streams in and forgets. Reads the simulation, never writes it.
// =====================================================================
// water by depth (world y; 1 u = 2 m): warm light, muted olive, deep teal, navy, black
const WATER = [[14, '#efe3b6'], [0, '#ddcb92'], [-8, '#b4a974'], [-30, '#868a64'], [-60, '#5f735f'], [-90, '#467062'],
  [-150, '#30585c'], [-225, '#1c3a4c'], [-330, '#12253d'], [-460, '#0b1529'], [-760, '#04070f']];
const VIEW_W = 11.6;
const MON_SCALE = 0.72, MON_DY = 1.62; // the sim's predator geometry assumes this drawing

function createRenderer(THREE, canvas, ctx, sim) {
  const R = {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const small = Math.min(ctx.width, ctx.height) < 600;
  renderer.setPixelRatio(Math.min(ctx.nativeDpr || ctx.dpr || 1, small ? 2 : 1.5));
  renderer.setSize(ctx.width, ctx.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x060b14, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, ctx.width / ctx.height, 1, 400);
  scene.add(camera);
  const fog = new THREE.Fog(0x000000, 50, 120);
  scene.fog = fog;
  R.renderer = renderer; R.scene = scene; R.camera = camera;

  const disposables = [];
  const tex = (c, o) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (o && o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.needsUpdate = true; disposables.push(t); return t; };
  const basic = (map, o) => { const m = new THREE.MeshBasicMaterial(Object.assign({ map, transparent: true, depthWrite: false }, o || {})); disposables.push(m); return m; };
  const spriteMat = (map, o) => { const m = new THREE.SpriteMaterial(Object.assign({ map, transparent: true, depthWrite: false, fog: false }, o || {})); disposables.push(m); return m; };
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); disposables.push(g); return g; };
  const col = (hex) => new THREE.Color(hex);
  const ADD = THREE.AdditiveBlending;

  // ---- water colour (shared by the background shader and the fog) ----------
  const WC = WATER.map(s => [s[0], col(s[1])]);
  const _wc = new THREE.Color();
  function waterColor(y, out) {
    out = out || _wc;
    if (y >= WC[0][0]) return out.copy(WC[0][1]);
    for (let i = 0; i < WC.length - 1; i++) {
      const a = WC[i], b = WC[i + 1];
      if (y <= a[0] && y >= b[0]) return out.copy(a[1]).lerp(b[1], (a[0] - y) / (a[0] - b[0]));
    }
    return out.copy(WC[WC.length - 1][1]);
  }
  R.waterColor = waterColor;

  // ---- background: painted water ---------------------------------------------
  const NOISE_GLSL = `
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p*=2.03; a*=0.5; } return v; }`;
  const NW = WC.length;
  const bgU = {
    cols: { value: WC.map(s => new THREE.Vector3(s[1].r, s[1].g, s[1].b)) }, ys: { value: WC.map(s => s[0]) },
    camY: { value: 0 }, viewH: { value: 20 }, aspect: { value: 0.5 }, time: { value: 0 },
    eyeUv: { value: new THREE.Vector2(0.5, -1) }, eyeGlow: { value: 0 }, dread: { value: 0 }, bio: { value: 0 }
  };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cols[${NW}]; uniform float ys[${NW}];
      uniform float camY, viewH, aspect, time, eyeGlow, dread, bio; uniform vec2 eyeUv;
      varying vec2 vUv;
      ${NOISE_GLSL}
      vec3 water(float y){
        vec3 c = cols[0];
        for(int i=0;i<${NW - 1};i++){ if(y <= ys[i]){ float t = clamp((ys[i]-y)/(ys[i]-ys[i+1]),0.0,1.0); c = mix(cols[i], cols[i+1], t); } }
        return c;
      }
      void main(){
        float wy = camY + (vUv.y-0.5)*viewH*0.8;
        vec2 p = vec2((vUv.x-0.5)*aspect*viewH*0.8, wy);
        float n = fbm(p*0.07 + vec2(0.0, time*0.004));
        float streak = fbm(vec2(p.x*0.05 + p.y*0.02, p.y*0.45) + vec2(time*0.01, 0.0));
        vec3 c = water(wy + (n-0.5)*14.0);
        c *= 0.86 + 0.26*n;
        c += (streak-0.5)*0.07*(0.4 + 0.6*clamp(1.0 + wy/200.0, 0.0, 1.0));
        // slanted shafts of light from the surface, fading with depth
        float sx = p.x + p.y*0.45;
        float sh = smoothstep(0.55, 0.9, vnoise(vec2(sx*0.35 + time*0.02, 1.7))) * smoothstep(0.2, 0.8, fbm(vec2(sx*0.2, p.y*0.03 - time*0.01)));
        c += vec3(0.95,0.9,0.6) * sh * exp(min(wy, 0.0)/38.0) * 0.2;
        // far bioluminescent haze in the midnight water
        float bh = smoothstep(0.62, 0.9, fbm(p*0.18 + vec2(time*0.01, -time*0.006)));
        c += vec3(0.3, 0.55, 0.62) * bh * bio * 0.06;
        // the eye's light leaking up from the dark
        vec2 d = (vUv - eyeUv) * vec2(aspect, 1.0);
        c += vec3(0.95, 0.78, 0.38) * eyeGlow * (0.55*exp(-length(d)*4.0) + 0.12*exp(-length(d)*1.2));
        c = mix(c, c*vec3(0.7,0.76,0.9), dread);
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  const bgQuad = new THREE.Mesh(plane(2, 2), bgMat); bgQuad.frustumCulled = false; bgQuad.renderOrder = -100;
  scene.add(bgQuad); disposables.push(bgMat);

  // ---- endless backdrop: layers and walls ride with the camera, their textures stay put ----
  const scrollers = [];
  function addScroller(mesh, t, tileH, z, extra) {
    mesh.position.z = z; mesh.frustumCulled = false; scene.add(mesh);
    scrollers.push({ mesh, t, tileH, z, extra: extra || 1.35 });
  }
  function addLayer(z, w, kind, colorHex, seed, opacity) {
    const t = tex(Art.farStrip(seed, 512, 2048, colorHex, kind), { repeat: true });
    addScroller(new THREE.Mesh(plane(w, 1), basic(t, { fog: true, opacity })), t, w * 4, z);
  }
  addLayer(-70, 84, 'rocks', '#22303a', 11, 0.65);
  addLayer(-38, 52, 'ruins', '#1a2632', 23, 0.45);
  addLayer(-16, 36, 'rocks', '#0e1620', 37, 0.85);
  const wallT = tex(Art.wall(3), { repeat: true });
  const wallT2 = tex(Art.wall(9), { repeat: true });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(5, 1), basic(wallT, { fog: true })); m.position.x = s * (CFG.WALL + 1.9); if (s > 0) m.scale.x = -1;
    addScroller(m, wallT, 16, 0.3);
    const m2 = new THREE.Mesh(plane(7, 1), basic(wallT2, { fog: true, color: 0x9aa0a8 })); m2.position.x = s * (CFG.WALL + 3.2); if (s > 0) m2.scale.x = -1;
    addScroller(m2, wallT2, 20, -5);
  }

  // ---- surface: waterline, dock and a sign that only points down --------------------
  const surfGroup = new THREE.Group(); scene.add(surfGroup);
  const dock = new THREE.Mesh(plane(9, 2.25), basic(tex(Art.dock()), { fog: false }));
  dock.position.set(-5.6, 0.75, 0.4); surfGroup.add(dock);
  const FONT = "'Bebas Neue', 'Oswald', 'Impact', sans-serif";
  const signT = tex(Art.sign(FONT));
  const signMesh = new THREE.Mesh(plane(4.2, 4.2), basic(signT, { fog: false }));
  signMesh.position.set(-2.9, 2.3, 0.5); surfGroup.add(signMesh);
  const glowWarm = tex(Art.glow(128, '255,220,140', 0.9, 0.2));
  const glowBio = tex(Art.glow(128, '150,215,240', 0.9, 0.2));
  const glowAir = tex(Art.glow(128, '250,244,210', 0.8, 0.3));
  const signGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.35 }));
  signGlow.scale.set(4.4, 2.4, 1); signGlow.position.set(-2.7, 2.7, 0.45); surfGroup.add(signGlow);
  const lineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,250,215,0)'); gr.addColorStop(0.5, 'rgba(255,250,215,0.9)'); gr.addColorStop(1, 'rgba(255,250,215,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const waterline = new THREE.Mesh(plane(40, 0.5), basic(tex(lineC), { fog: false, opacity: 0.8 }));
  waterline.position.set(0, -0.05, 0.6); surfGroup.add(waterline);
  R.redrawSign = () => { signT.image = Art.sign(FONT); signT.needsUpdate = true; };

  // ---- pools: render objects follow the entities the sim streams in -------------------
  let frame = 0;
  function makePool(make, init, update) {
    const P = { free: [], active: [] };
    P.sync = function (list, S) {
      for (const e of list) {
        let o = e._m;
        if (!o) { o = P.free.pop() || make(); o.e = e; e._m = o; o.root.visible = true; P.active.push(o); init(o, e); }
        o.frame = frame;
      }
      for (let i = P.active.length - 1; i >= 0; i--) {
        const o = P.active[i];
        if (o.frame !== frame || o.e.dead) { o.root.visible = false; if (o.e._m === o) o.e._m = null; o.e = null; P.active.splice(i, 1); P.free.push(o); continue; }
        update(o, o.e, S);
      }
    };
    return P;
  }
  const near = y => Math.abs(y - camY) < viewH * 0.75;

  // rocks
  const rockMats = [1, 2, 3, 4, 5, 6].map(s => basic(tex(Art.rock(s * 97)), { fog: true }));
  const rockGeo = plane(1, 1);
  const rocks = makePool(
    () => { const m = new THREE.Mesh(rockGeo, rockMats[0]); scene.add(m); return { root: m }; },
    (o, b) => {
      const h = hashStr('r' + b.id), s = b.r * 2.25;
      o.root.material = rockMats[h % rockMats.length];
      o.root.scale.set(s * (0.95 + (h >> 4 & 15) / 75), s * (0.95 + (h >> 8 & 15) / 100), 1);
      o.root.rotation.z = ((h >> 12 & 63) / 63 - 0.5) * 0.6;
      o.root.position.set(b.x, b.y, 0.1 + (h >> 18 & 7) / 70);
    },
    (o, b) => { o.root.visible = near(b.y); });

  // treasure
  const T_TEX = { pearl: [tex(Art.pearl())], relic: [0, 1, 2].map(v => tex(Art.relic(v))), abyssal: [0, 1, 2].map(v => tex(Art.abyssal(v))) };
  const T_SIZE = { pearl: [0.55, 1.5], relic: [1.0, 2.4], abyssal: [1.35, 4.2] };
  const treasures = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g);
      const glow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.6 })); glow.position.z = 0.45; g.add(glow);
      const s = new THREE.Sprite(spriteMat(T_TEX.pearl[0])); s.position.z = 0.5; g.add(s);
      return { root: g, s, glow, anim: -1 };
    },
    (o, t) => {
      o.rev = null; o.s.material.opacity = 1;
      const list = T_TEX[t.type];
      o.s.material.map = list[t.id % list.length];
      o.glow.material.map = t.type === 'abyssal' ? glowBio : glowWarm;
      o.sz = T_SIZE[t.type]; o.anim = t.taken ? 2 : -1;
      o.s.scale.setScalar(o.sz[0]); o.glow.scale.setScalar(o.sz[1]);
      o.root.position.set(0, 0, 0); o.s.position.set(t.x, t.y, 0.5); o.glow.position.set(t.x, t.y, 0.45);
      o.s.visible = o.glow.visible = !t.taken;
    },
    (o, t, S) => {
      const d = S.diver;
      if (t.taken && o.anim === -1) o.anim = 0;
      if (o.anim >= 0 && o.anim < 2) {
        // drawn into the diver's hands
        o.anim = Math.min(2, o.anim + time_dt / 0.32);
        const k = Math.min(1, o.anim);
        if (k >= 1) { o.s.visible = o.glow.visible = false; o.anim = 2; return; }
        o.s.position.x = lerp(t.x, d.x, smooth(k)); o.s.position.y = lerp(t.y, d.y, smooth(k));
        o.s.scale.setScalar(o.sz[0] * (1 + 0.6 * Math.sin(k * Math.PI)) * (1 - k * 0.8));
        o.glow.position.copy(o.s.position); o.glow.material.opacity = 1 - k; o.glow.scale.setScalar(o.sz[1] * (1 + k * 1.5));
        return;
      }
      if (o.anim === 2) return;
      const vis = near(t.y);
      o.s.visible = o.glow.visible = vis;
      if (!vis) return;
      const bob = Math.sin(time * 1.3 + t.ph) * 0.1;
      o.s.position.y = t.y + bob; o.glow.position.y = t.y + bob;
      o.glow.material.opacity = t.type === 'abyssal' ? 0.55 + 0.35 * Math.sin(time * 2.2 + t.ph) : 0.45 + 0.15 * Math.sin(time * 1.7 + t.ph);
      // a hidden cache is only a glint in the dark until the diver comes close; it brightens as it is found
      o.rev = t.hidden ? damp(o.rev == null ? 0 : o.rev, t.revealed ? 1 : 0, 3, time_dt) : 1;
      if (t.hidden) {
        const glint = Math.max(0, Math.sin(time * 1.9 + t.ph * 3)) ** 8;
        o.s.material.opacity = lerp(0.12 + 0.3 * glint, 1, o.rev);
        o.glow.material.opacity *= lerp(0.15 + 0.6 * glint, 1, o.rev);
      } else o.s.material.opacity = 1;
      // a trove: a slow, wide halo
      if (t.trove) { const k = 1 + 0.18 * Math.sin(time * 1.4 + t.ph); o.glow.scale.setScalar(o.sz[1] * 1.45 * k); }
      o.s.material.rotation = t.type === 'pearl' ? 0 : Math.sin(time * (t.type === 'abyssal' ? 0.7 : 0.5) + t.ph) * (t.type === 'abyssal' ? 0.2 : 0.15);
    });

  // jellyfish: bell, swaying tentacles (shader), a faint glow. Sizes follow JELLY.
  const bellT = tex(Art.jellyBell()), tentT = tex(Art.jellyTent());
  const bellGeo = plane(0.8, 0.6), tentGeo = plane(0.32, 0.6);
  tentGeo.translate(0, -0.3, 0); // hangs from its top edge
  const tentVS = `uniform float time, ph, sway; varying vec2 vUv;
    void main(){ vUv = uv; vec3 p = position; float k = 1.0 - uv.y;
      p.x += (sin(time*2.1 + ph + k*5.0)*0.05 + sin(time*3.3 + ph*1.7 + k*9.0)*0.02 + sway*0.12) * k;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
  const tentFS = `uniform sampler2D map; uniform float alpha; uniform vec3 tint; varying vec2 vUv;
    void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * tint, c.a * alpha);
      #include <colorspace_fragment>
    }`;
  const jellies = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g); g.position.z = 0.55;
      const glow = new THREE.Sprite(spriteMat(glowBio, { blending: ADD, opacity: 0.3 })); glow.position.z = -0.05; g.add(glow);
      const tu = { time: { value: 0 }, ph: { value: 0 }, sway: { value: 0 }, map: { value: tentT }, alpha: { value: 0.9 }, tint: { value: new THREE.Vector3(1, 1, 1) } };
      const tm = new THREE.ShaderMaterial({ uniforms: tu, vertexShader: tentVS, fragmentShader: tentFS, transparent: true, depthWrite: false });
      disposables.push(tm);
      const tent = new THREE.Mesh(tentGeo, tm); g.add(tent);
      const bell = new THREE.Mesh(bellGeo, basic(bellT, { fog: false })); bell.position.z = 0.01; g.add(bell);
      return { root: g, glow, tent, tu, bell, lastX: 0 };
    },
    (o, j) => {
      o.root.scale.setScalar(j.s);
      // the deadly kind: blood-red, slow, with a hard warm halo; it is meant to look wrong
      if (j.deadly) { o.bell.material.color.setRGB(1, 0.42, 0.36); o.tu.tint.value.set(1, 0.38, 0.32); o.glow.material.map = glowWarm; o.glow.material.color.setRGB(1, 0.35, 0.25); }
      else { o.bell.material.color.setRGB(1, 1, 1); o.tu.tint.value.set(1, 1, 1); o.glow.material.map = glowBio; o.glow.material.color.setRGB(1, 1, 1); }
      o.bell.position.y = 0.195; o.tent.position.y = 0.07;
      o.tu.ph.value = (j.id * 2.39) % TAU;
      o.glow.scale.setScalar(1.7); o.glow.position.y = 0.12;
      o.lastX = j.x0;
    },
    (o, j, S) => {
      const p = S.jellyPos(j, _jp);
      const vis = near(p.y);
      o.root.visible = vis; if (!vis) return;
      o.root.position.x = p.x; o.root.position.y = p.y;
      // the bell contracts and the body lifts on each pulse; tentacles trail the motion
      const ph = o.tu.ph.value, pulse = Math.sin(time * (j.fast ? 4.2 : 2.6) + ph);
      o.bell.scale.set(1 + 0.07 * pulse, 1 - 0.09 * pulse, 1);
      const vx = (p.x - o.lastX) / Math.max(1e-3, time_dt); o.lastX = p.x;
      o.tu.time.value = time; o.tu.sway.value = damp(o.tu.sway.value, clamp(-vx * 0.5, -1, 1), 4, time_dt);
      o.glow.material.opacity = j.deadly ? 0.55 + 0.2 * pulse : (0.4 + 0.12 * pulse) * (0.8 + bgU.bio.value * 0.5);
      o.glow.scale.setScalar(j.deadly ? 2.3 : 1.7);
    });
  const _jp = {};

  // air vents: a luminous cluster of trapped bubbles; breathed out, it forms again slowly
  const airT = tex(Art.airBubble());
  const NAB = 9;
  const ventPool = makePool(
    () => {
      const g = new THREE.Group(); scene.add(g); g.position.z = 0.6;
      const glow = new THREE.Sprite(spriteMat(glowAir, { blending: ADD, opacity: 0.5 })); g.add(glow);
      const bubs = [];
      for (let i = 0; i < NAB; i++) { const b = new THREE.Sprite(spriteMat(airT, { opacity: 0.9 })); g.add(b); bubs.push(b); }
      return { root: g, glow, bubs, gone: 0 };
    },
    (o, v) => {
      o.gone = v.cool > 0 ? 1 : 0;
      o.seed = (v.id * 7.13) % 1;
      o.root.scale.setScalar(v.r / 1.0);
    },
    (o, v) => {
      // used: it bursts away; in the last second of its cooldown it gathers again
      const want = v.cool > 1.2 ? 1 : v.cool > 0 ? v.cool / 1.2 : 0;
      o.gone = want > o.gone ? Math.min(want, o.gone + time_dt / 0.45) : Math.max(want, o.gone - time_dt / 1.2);
      const vis = near(v.y) && o.gone < 0.999;
      o.root.visible = vis; if (!vis) return;
      const g = o.gone;
      o.root.position.set(v.x, v.y, 0.6);
      o.glow.scale.setScalar((2.9 + 0.25 * Math.sin(time * 1.8 + o.seed * 7)) * (1 + g * 0.8));
      o.glow.material.opacity = (0.46 + 0.14 * Math.sin(time * 2.2 + o.seed * 5)) * (1 - g);
      for (let i = 0; i < NAB; i++) {
        const b = o.bubs[i], u = i / NAB, an = u * TAU + o.seed * 6;
        // each bubble rises through the cluster and slips back in at the bottom
        const rise = (time * (0.22 + u * 0.12) + u * 3.7 + o.seed) % 1;
        const rr = (0.25 + 0.45 * ((i * 0.37) % 1)) * (1 + g * 2.5);
        b.position.set(Math.cos(an + time * 0.4) * rr * 0.9, lerp(-0.55, 0.55, rise) + g * (1.2 + u), 0.02);
        b.scale.setScalar((0.16 + 0.2 * ((i * 0.61) % 1)) * (1 - g * 0.6));
        b.material.opacity = Math.sin(rise * Math.PI) * 0.95 * (1 - g);
      }
    });

  // safe pockets: trapped air under a rock ceiling, glowing; the surface is the first
  const domeLineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,248,214,0)'); gr.addColorStop(0.55, 'rgba(255,248,214,0.95)'); gr.addColorStop(1, 'rgba(255,248,214,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const domeAirC = (() => { const [c, g] = mkCanvas(128, 64); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(252,246,222,0.75)'); gr.addColorStop(0.6, 'rgba(240,232,200,0.35)'); gr.addColorStop(1, 'rgba(240,232,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64); return c; })();
  const domeLineT = tex(domeLineC), domeAirT = tex(domeAirC);
  function makeDome() {
    const g = new THREE.Group(); scene.add(g); g.visible = false;
    const air = new THREE.Mesh(plane(12, 3.2), basic(domeAirT, { fog: false, opacity: 0.8 })); air.position.set(0, 0.95, 0.3); g.add(air);
    const glow = new THREE.Sprite(spriteMat(glowAir, { blending: ADD, opacity: 0.5 })); glow.scale.set(12, 5, 1); glow.position.set(0, 0.6, 0.35); g.add(glow);
    const line = new THREE.Mesh(plane(11.5, 0.45), basic(domeLineT, { fog: false, opacity: 0.9, blending: ADD })); line.position.set(0, 0.42, 0.62); g.add(line);
    const ceil = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(rockGeo, rockMats[i % rockMats.length]);
      // overhangs from both walls; the shaft runs on through the middle
      const side = i < 3 ? -1 : 1, k = i % 3, x = side * (7.2 - k * 1.55), sc = 3.0 + k * 0.45;
      m.position.set(x, 2.35 + k * 0.3 - (k === 2 ? 0.25 : 0), 0.4 + i * 0.01); m.scale.set(sc * 1.25, sc, 1); m.rotation.z = (i % 2 ? 0.2 : -0.15);
      g.add(m); ceil.push(m);
    }
    const bubs = [];
    for (let i = 0; i < 14; i++) { const b = new THREE.Sprite(spriteMat(airT, { opacity: 0.8 })); b.position.z = 0.64; g.add(b); bubs.push(b); }
    return { g, air, glow, line, bubs, pulse: 0 };
  }
  const domes = [makeDome(), makeDome(), makeDome()];
  function drawDome(o, cp, alpha) {
    if (!cp || cp.surface || alpha <= 0.01 || !near(cp.y)) { o.g.visible = false; o.n = -1; return; }
    if (o.n !== cp.n) { o.n = cp.n; o.pulse = 0; }
    o.g.visible = true;
    o.g.position.set(0, cp.y, 0);
    o.pulse = Math.max(0, o.pulse - time_dt * 1.2);
    const sh = 0.5 + 0.5 * Math.sin(time * 1.7 + cp.n);
    o.glow.material.opacity = (0.38 + 0.1 * sh + o.pulse * 0.5) * alpha;
    o.air.material.opacity = (0.55 + 0.1 * sh + o.pulse * 0.3) * alpha;
    o.line.material.opacity = (0.65 + 0.25 * Math.sin(time * 3.1)) * alpha;
    o.line.scale.y = 1 + 0.15 * Math.sin(time * 2.3);
    for (let i = 0; i < o.bubs.length; i++) {
      const b = o.bubs[i], u = i / o.bubs.length;
      const rise = (time * (0.3 + u * 0.2) + u * 5.3) % 1;
      b.position.x = -5 + u * 10 + Math.sin(time + i) * 0.2;
      b.position.y = lerp(-1.4, 0.42, rise);
      b.scale.setScalar(0.1 + 0.12 * ((i * 0.61) % 1));
      b.material.opacity = Math.sin(rise * Math.PI) * 0.8 * alpha;
    }
  }

  // ---- the diver ----------------------------------------------------------------
  const diverT = tex(Art.diver()); diverT.repeat.set(0.25, 1);
  const diverMat = basic(diverT, { fog: false });
  const diver = new THREE.Group(); scene.add(diver);
  const lamp = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0.35 }));
  lamp.scale.set(2.6, 2.6, 1); diver.add(lamp);
  const diverMesh = new THREE.Mesh(plane(1.15, 1.15), diverMat); diver.add(diverMesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), basic(null, { color: 0xf3e3a8, opacity: 0, fog: false }));
  ring.position.z = -0.01; diver.add(ring);
  diver.position.z = 0.8;

  // ---- the predator ---------------------------------------------------------------
  const C = new THREE.Group(); scene.add(C);
  C.position.z = -0.6;
  const CI = new THREE.Group(); CI.scale.setScalar(MON_SCALE); C.add(CI);
  const headMat = basic(tex(Art.head()), { fog: false });
  const jawT = tex(Art.jaw());
  const jawMatL = basic(jawT, { fog: false }), jawMatR = basic(jawT, { fog: false });
  const bodyMat = basic(tex(Art.body()), { fog: false });
  const body = new THREE.Mesh(plane(15, 34), bodyMat); body.position.set(0, -30, -0.3); CI.add(body);
  const head = new THREE.Mesh(plane(17, 17), headMat); head.position.set(0, -12.2, 0); CI.add(head);
  const JW = 3.4, JH = 5.0;
  function makeJaw(mat, s) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(plane(JW, JH), mat);
    m.position.set(0.48 * JW, 0.5 * JH, 0);
    pivot.add(m);
    pivot.position.set(s * 3.1, -7.6, -0.1);
    if (s > 0) pivot.scale.x = -1;
    CI.add(pivot);
    return pivot;
  }
  const jawL = makeJaw(jawMatL, -1), jawR = makeJaw(jawMatR, 1);
  const eye = new THREE.Group(); eye.position.set(-3.0, -10.84, 0.05); eye.scale.setScalar(1.35); CI.add(eye);
  const eyeRingMat = basic(null, { color: 0xf4d47c, opacity: 0.0, fog: false });
  const eyeRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.06, 64), eyeRingMat); eye.add(eyeRing);
  const eyeInner = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), basic(null, { color: 0x3c4a3c, opacity: 0.85, fog: false })); eyeInner.position.z = -0.01; eye.add(eyeInner);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), basic(null, { color: 0x0a0f14, opacity: 1, fog: false })); pupil.position.z = 0.01; eye.add(pupil);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(1.14, 48), basic(null, { color: 0x1b2620, opacity: 1, fog: false })); lid.position.z = 0.02; eye.add(lid);
  const lidLine = new THREE.Mesh(plane(2.1, 0.07), basic(null, { color: 0xb9b38a, opacity: 0.5, fog: false })); lidLine.position.z = 0.03; eye.add(lidLine);
  const eyeGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 }));
  eyeGlow.scale.set(6, 6, 1); eyeGlow.position.z = 0.04; eye.add(eyeGlow);
  const tearC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,215,110,0.95)'); gr.addColorStop(1, 'rgba(255,215,110,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.lineTo(17, 256); g.lineTo(15, 256); g.fill(); return c; })();
  const tear = new THREE.Mesh(plane(0.35, 2.6), basic(tex(tearC), { blending: ADD, opacity: 0, fog: false }));
  tear.position.set(0.75, -1.9, 0.03); eye.add(tear);
  const creatureMats = [headMat, jawMatL, jawMatR, bodyMat];

  // attack readability: the sweep's appendage and danger band, the lunge's strike column,
  // the suction's column and inflowing streams
  const tendril = new THREE.Mesh(plane(16, 1.9), basic(tex(Art.tendril()), { fog: false }));
  tendril.geometry.translate(8, 0, 0); tendril.visible = false; tendril.position.z = 0.7; scene.add(tendril);
  const bandC = (() => { const [c, g] = mkCanvas(64, 64); const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(4,8,14,0.0)'); gr.addColorStop(0.25, 'rgba(4,8,14,0.85)'); gr.addColorStop(1, 'rgba(4,8,14,0.95)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  const band = new THREE.Mesh(plane(1, 1), basic(tex(bandC), { opacity: 0, fog: false })); band.position.z = 0.65; scene.add(band);
  // the line it will reach: a faint warm seam in the water
  const edgeC = (() => { const [c, g] = mkCanvas(16, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(246,214,140,0)'); gr.addColorStop(0.5, 'rgba(246,214,140,0.9)'); gr.addColorStop(1, 'rgba(246,214,140,0)'); g.fillStyle = gr; g.fillRect(6, 0, 4, 256); return c; })();
  const reachLine = new THREE.Mesh(plane(0.22, 1), basic(tex(edgeC), { opacity: 0, blending: ADD, fog: false })); reachLine.position.z = 0.66; scene.add(reachLine);
  const tipGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 })); tipGlow.scale.setScalar(2.2); tipGlow.position.z = 0.72; scene.add(tipGlow);
  // the steal: a ring where the tendril will close
  const grabRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), basic(null, { color: 0xf6d690, opacity: 0, fog: false, blending: ADD }));
  grabRing.position.z = 0.74; scene.add(grabRing);
  const grabGlow = new THREE.Sprite(spriteMat(glowWarm, { blending: ADD, opacity: 0 })); grabGlow.position.z = 0.73; scene.add(grabGlow);
  const streakT = tex(Art.streaks(), { repeat: true });
  const strikeT = tex(Art.streaks(), { repeat: true });
  const strike = new THREE.Mesh(plane(1, 1), basic(strikeT, { opacity: 0, blending: ADD, fog: false }));
  strike.rotation.z = Math.PI / 2; strike.position.z = 0.2; scene.add(strike);
  const flowL = new THREE.Mesh(plane(1, 1), basic(streakT, { opacity: 0, blending: ADD, fog: false }));
  const flowR = new THREE.Mesh(plane(1, 1), basic(streakT, { opacity: 0, blending: ADD, fog: false }));
  flowL.position.z = flowR.position.z = 1.2; scene.add(flowL); scene.add(flowR);
  streakT.repeat.set(2, 3);

  // ---- marine snow ---------------------------------------------------------------
  const NP = 700;
  const pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP), pVel = new Float32Array(NP * 2);
  const pr = makeRng(99);
  for (let i = 0; i < NP; i++) { pPos[i * 3] = pr.range(-9, 9); pPos[i * 3 + 1] = pr.range(-20, 10); pPos[i * 3 + 2] = pr.range(-8, 4); pSeed[i] = pr(); }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('seed', new THREE.BufferAttribute(pSeed, 1));
  disposables.push(pGeo);
  const pU = { time: { value: 0 }, scale: { value: 1 }, warm: { value: 1 }, bio: { value: 0 } };
  const pMat = new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: ADD,
    vertexShader: `attribute float seed; uniform float time, scale, bio; varying float vA; varying float vS;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.55 + 0.45*sin(time*(0.6+seed*1.7) + seed*40.0);
        // a few motes are living lights, brighter the deeper it gets
        float lit = step(0.93, fract(seed*13.7)) * bio;
        vA = tw * (0.35 + 0.65*seed) * (1.0 + lit*1.8); vS = lit;
        gl_PointSize = scale * (1.0 + seed*2.2) * (1.0 + lit*0.6) * (36.0 / -mv.z); }`,
    fragmentShader: `uniform float warm; varying float vA; varying float vS;
      void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); if(r>0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vA;
        vec3 c = mix(mix(vec3(0.7,0.85,0.9), vec3(1.0,0.92,0.6), warm), vec3(0.55,0.95,1.0), vS);
        gl_FragColor = vec4(c * a, a); }`
  });
  disposables.push(pMat);
  const snow = new THREE.Points(pGeo, pMat); snow.frustumCulled = false; scene.add(snow);

  // ---- bursts (collection, breaths, deaths) ----------------------------------------
  const NB = 320;
  const bPos = new Float32Array(NB * 3), bCol = new Float32Array(NB * 3), bLife = new Float32Array(NB), bVel = new Float32Array(NB * 2), bSize = new Float32Array(NB), bRise = new Float32Array(NB);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  bGeo.setAttribute('life', new THREE.BufferAttribute(bLife, 1));
  bGeo.setAttribute('size', new THREE.BufferAttribute(bSize, 1));
  disposables.push(bGeo);
  const bMat = new THREE.ShaderMaterial({
    uniforms: { scale: pU.scale }, transparent: true, depthWrite: false, blending: ADD,
    vertexShader: `attribute vec3 color; attribute float life, size; uniform float scale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = life; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = life > 0.0 ? scale * size * (30.0 / -mv.z) * (0.4 + life) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5 || vL<=0.0) discard; float a = smoothstep(0.5,0.0,r)*min(1.0,vL*1.5); gl_FragColor = vec4(vC*a, a); }`
  });
  disposables.push(bMat);
  const bursts = new THREE.Points(bGeo, bMat); bursts.frustumCulled = false; bursts.position.z = 0.9; scene.add(bursts);
  let bNext = 0;
  R.burst = function (x, y, rgb, n, speed, size, rise) {
    for (let i = 0; i < n; i++) {
      const k = bNext; bNext = (bNext + 1) % NB;
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.9);
      bPos[k * 3] = x; bPos[k * 3 + 1] = y; bPos[k * 3 + 2] = 0;
      bVel[k * 2] = Math.cos(a) * v; bVel[k * 2 + 1] = Math.sin(a) * v;
      bCol[k * 3] = rgb[0]; bCol[k * 3 + 1] = rgb[1]; bCol[k * 3 + 2] = rgb[2];
      bLife[k] = 0.6 + Math.random() * 0.6; bSize[k] = (size || 1) * (0.6 + Math.random() * 0.8); bRise[k] = rise || 0.4;
    }
  };

  // ---- the diver's exhaust bubbles ---------------------------------------------------
  const bubT = tex((() => { const [c, g] = mkCanvas(32, 32); g.strokeStyle = 'rgba(240,240,220,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,240,0.7)'; g.beginPath(); g.arc(12, 12, 3, 0, TAU); g.fill(); return c; })());
  const bubbles = [];
  for (let i = 0; i < 32; i++) { const s = new THREE.Sprite(spriteMat(bubT, { opacity: 0 })); s.visible = false; scene.add(s); bubbles.push({ s, life: 0, vx: 0 }); }
  let bubNext = 0, bubT0 = 0;
  function bubble(x, y, size) { const b = bubbles[bubNext]; bubNext = (bubNext + 1) % bubbles.length; b.s.position.set(x, y, 0.85); b.life = 1.6; b.vx = (Math.random() - 0.5) * 0.4; b.s.scale.setScalar(size); b.s.visible = true; }

  // ---- fish schools ---------------------------------------------------------------
  const fishT = tex((() => { const [c, g] = mkCanvas(64, 16); g.fillStyle = '#081019'; g.beginPath(); g.ellipse(26, 8, 22, 5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(46, 8); g.lineTo(62, 2); g.lineTo(62, 14); g.fill(); g.fillStyle = 'rgba(240,210,120,0.9)'; g.beginPath(); g.arc(12, 7, 2, 0, TAU); g.fill(); return c; })());
  const NF = 36;
  const fishMesh = new THREE.InstancedMesh(plane(0.5, 0.13), basic(fishT, { fog: true, side: THREE.DoubleSide }), NF);
  fishMesh.position.z = -1.5; fishMesh.frustumCulled = false; scene.add(fishMesh);
  const schools = [0, 1, 2].map(i => ({ x: (i - 1) * 6, y: -10 - i * 12, dir: i % 2 ? 1 : -1, speed: 1.2 + i * 0.3, flee: 0 }));
  const fishOff = []; for (let i = 0; i < NF; i++) fishOff.push([pr.range(-1.6, 1.6), pr.range(-0.7, 0.7), pr.range(0, TAU)]);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

  // ---- grain, vignette, fades and the death closes (in front of everything) ---------
  const ovU = {
    time: { value: 0 }, fade: { value: 0 }, vign: { value: 0.5 }, danger: { value: 0 }, low: { value: 0 }, close: { value: 0 },
    res: { value: new THREE.Vector2(400, 800) }, flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 0.95, 0.8) }, focus: { value: new THREE.Vector2(0.5, 0.65) }
  };
  const ovMat = new THREE.ShaderMaterial({
    uniforms: ovU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform float time, fade, vign, danger, low, close, flash; uniform vec2 res, focus; uniform vec3 flashCol; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p*vec2(443.897, 441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec2 q = (vUv-0.5)*vec2(1.0, 1.2);
        float v = smoothstep(0.3, 0.95, length(q)) * (vign + danger*0.4 + low*0.55);
        // a shadow closing in around the diver
        vec2 f = (vUv-focus)*vec2(res.x/res.y, 1.0);
        float shut = close > 0.0 ? smoothstep(1.2*(1.0-close) - 0.05, 1.2*(1.0-close) + 0.25, length(f)) : 0.0;
        float g = hash(floor(vUv*res/1.5) + fract(time*13.0)*17.0);
        float dark = clamp(v + fade + shut, 0.0, 1.0);
        float a = clamp(dark + 0.055, 0.0, 1.0);
        vec3 c = mix(vec3(g), vec3(0.008,0.012,0.02), dark / a);
        c = mix(c, flashCol, flash);
        a = max(a, flash);
        gl_FragColor = vec4(c, a);
      }`
  });
  const ovQuad = new THREE.Mesh(plane(2, 2), ovMat); ovQuad.frustumCulled = false; ovQuad.renderOrder = 1000;
  scene.add(ovQuad); disposables.push(ovMat);

  // ---- camera and layout ---------------------------------------------------------
  let viewH = 20, dist = 30, camY = -2, aspect = 0.5;
  R.layout = function (w, h) {
    aspect = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    const tanH = Math.tan((camera.fov * Math.PI / 180) / 2);
    dist = Math.max(VIEW_W / aspect, 15) / (2 * tanH);
    viewH = 2 * dist * tanH;
    camera.position.z = dist; camera.near = 1; camera.far = dist + 120;
    camera.updateProjectionMatrix();
    fog.near = dist + 3; fog.far = dist + 75;
    bgU.viewH.value = viewH; bgU.aspect.value = aspect;
    ovU.res.value.set(w, h);
    pU.scale.value = Math.min(2, renderer.getPixelRatio()) * (h / 800) * 1.6;
  };
  R.viewH = () => viewH;
  R.camY = () => camY;
  R.worldToScreen = function (x, y, out) {
    _v.set(x, y, 0).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * ctx.width; out.y = (-_v.y * 0.5 + 0.5) * ctx.height;
    return out;
  };
  R.unitsPerPx = () => (viewH * aspect) / ctx.width;

  // ---- per-run state and event hooks -------------------------------------------------
  let time = 0, time_dt = 0.016, jawOpen = 0.04, vis = 0.3, kick = 0, camPush = 0, flipRot = 0, flash = 0;
  let death = null; // { cause, t }
  let shockT = 0;
  const st = { fade: 0 };
  R.flash = (v, rgb) => { flash = Math.max(flash, v); if (rgb) ovU.flashCol.value.set(rgb[0], rgb[1], rgb[2]); else ovU.flashCol.value.set(1, 0.95, 0.8); };
  R.push = v => { camPush = Math.max(camPush, v); };
  R.setFade = v => { st.fade = v; };
  R.onDeath = cause => {
    death = { cause, t: 0 };
    if (cause === 'jelly') { R.flash(0.85, [0.75, 0.95, 1]); R.burst(sim.diver.x, sim.diver.y, [0.6, 0.95, 1], 26, 4, 0.9, 0); }
  };
  R.onBreath = (x, y, big) => { R.burst(x, y, [1, 0.97, 0.85], big ? 34 : 24, 2.6, 1.1, 2.2); R.flash(0.08); };
  // letting go: a kick of bubbles, and the camera turns to look up the shaft
  R.onEscape = () => { for (let i = 0; i < 5; i++) bubble(sim.diver.x + (Math.random() - 0.5) * 0.5, sim.diver.y - 0.2 - i * 0.12, 0.12 + Math.random() * 0.14); R.burst(sim.diver.x, sim.diver.y - 0.3, [0.95, 0.95, 0.9], 10, 2.2, 0.7, 1.5); };
  R.onBank = () => { domes[0].pulse = 1; R.flash(0.16, [1, 0.92, 0.7]); };
  // a pocket claimed on the way down: it lights up as the diver passes through
  R.onCheckpoint = () => { for (const o of domes) if (o.n === sim.cp.n) o.pulse = 1.2; R.flash(0.12, [1, 0.95, 0.8]); R.burst(sim.diver.x, sim.diver.y + 0.3, [1, 0.96, 0.8], 24, 3, 1, 1.6); };
  R.onReveal = (x, y) => { R.burst(x, y, [1, 0.9, 0.6], 12, 1.8, 0.8, 0.4); };
  R.onShock = (x, y) => { R.flash(0.45, [0.7, 0.92, 1]); R.burst(x, y, [0.6, 0.95, 1], 22, 4, 0.9, 0); shockT = 0.5; };
  R.onSteal = (x, y) => { R.burst(x, y, [1, 0.8, 0.4], 26, 3.5, 1.1, -0.6); R.flash(0.18, [1, 0.7, 0.5]); };
  R.resetRun = () => { death = null; st.fade = 0; diver.visible = true; ovU.close.value = 0; camPush = 0; };
  R.snapCamera = () => { camY = cameraTarget(sim); };
  const _eye = new THREE.Vector3();
  function cameraTarget(S) {
    const d = S.diver;
    if (S.state === GS.READY && S.cp.surface) return d.y + viewH * 0.1; // the surface sits below the title
    if (S.state === GS.READY) return d.y - viewH * 0.16; // a saved checkpoint: the diver between the title and the hint
    if (S.state === GS.POCKET || S.state === GS.BANKING) return d.y - viewH * 0.14; // the next dive's treasure in view
    if (S.state === GS.ESCAPING) return d.y + viewH * 0.06; // home is up there; the chase stays in view below
    return d.y - viewH * 0.2; // diving: the diver rides in the upper third, you see what is coming
  }

  R.render = function (dt, S) {
    time += dt; time_dt = Math.max(1e-3, dt); frame++;
    const d = S.diver, m = S.mon, a = m.attack, state = S.state, playing = S.active();
    const idle = state === GS.READY || state === GS.POCKET || state === GS.BANKING;
    const o2 = clamp(S.o2 / CFG.O2.max, 0, 1), grace = S.grace >= 0;
    const depthM = S.depthM();
    if (death) death.t += dt;

    // camera
    camY = damp(camY, cameraTarget(S), state === GS.READY ? 2.5 : state === GS.ESCAPING ? 4 : 6, dt);
    camPush = Math.max(0, camPush - dt * 1.5);
    camera.position.set(0, camY, dist * (1 - camPush * 0.04));
    bgU.camY.value = camY; bgU.time.value = time;
    waterColor(camY, fog.color);
    renderer.setClearColor(fog.color, 1);
    const bio = clamp((depthM - 300) / 400, 0, 1);
    bgU.bio.value = bio; pU.bio.value = bio;

    // endless backdrop
    for (const s of scrollers) {
      const h = viewH * (dist - s.z) / dist * s.extra;
      s.mesh.scale.y = h; s.mesh.position.y = camY;
      s.t.repeat.y = h / s.tileH; s.t.offset.y = (camY - h / 2) / s.tileH;
    }
    surfGroup.visible = camY > -viewH;

    // the world, from pools
    const W = S.world;
    rocks.sync(W.rocks, S); treasures.sync(W.treasures, S); jellies.sync(W.jellies, S); ventPool.sync(W.vents, S);
    // the claimed checkpoint glows; the next pocket below waits, dim, until it is reached
    const P = W.pockets, n0 = S.cp.n;
    drawDome(domes[0], P[n0], 1);
    drawDome(domes[1], P[n0 + 1], 0.45);
    drawDome(domes[2], n0 > 0 ? P[n0 - 1] : null, 0.55);

    // ---- diver
    diver.position.x = d.x; diver.position.y = d.y + (idle ? Math.sin(time * 1.6) * 0.08 : 0);
    // head down while diving (and gliding to the next pocket), head up while escaping or resting
    const down = state === GS.DIVING || (death && death.cause !== 'oxygen' && d.vy < 0);
    let wantRot = (down ? Math.PI : 0) + (down ? -1 : 1) * d.vx * 0.05;
    shockT = Math.max(0, shockT - dt);
    if (d.stun > 0) wantRot += Math.sin(time * 38) * 0.3 * (d.stun / CFG.SHOCK.stun);
    if (death && death.cause === 'jelly') wantRot += Math.sin(time * 40) * 0.25 * Math.max(0, 1 - death.t * 1.5);
    if (death && death.cause === 'oxygen') wantRot = Math.PI * 0.55 + Math.sin(time * 0.8) * 0.1;
    flipRot = damp(flipRot, wantRot, 9, dt);
    diverMesh.rotation.z = flipRot;
    const breathK = S.breathT > 0 ? Math.sin((0.9 - S.breathT) / 0.9 * Math.PI) : 0;
    diverMesh.scale.setScalar(1 + breathK * 0.14);
    const kickRate = idle ? 2.5 : death ? (death.cause === 'oxygen' ? 0.6 : 0) : d.stun > 0 ? 0 : state === GS.ESCAPING ? lerp(6, 9, o2) : lerp(4.5, 7, o2);
    kick += dt * kickRate;
    diverT.offset.x = (Math.floor(kick) % 4) * 0.25;
    // the lamp dims with the air; it flickers when the tank is empty
    let lampA = idle ? 0.42 : lerp(0.14, 0.46, Math.pow(o2, 0.7)) + 0.05 * Math.sin(time * 3);
    if (shockT > 0) lampA *= 0.5 + 0.5 * (Math.sin(time * 47) > 0 ? 1 : 0.1);
    if (grace) lampA *= 0.55 + 0.45 * (Math.sin(time * 23) > -0.3 ? 1 : 0.2);
    lampA += breathK * 0.25;
    if (death) lampA *= death.cause === 'oxygen' ? Math.max(0, 1 - death.t / 1.2) : Math.max(0, 1 - death.t * 2);
    lamp.material.opacity = lampA;
    lamp.scale.setScalar(lerp(2.0, 2.7, o2) + breathK * 0.6);
    ring.material.opacity = state === GS.READY || state === GS.POCKET ? 0.25 + 0.25 * Math.sin(time * 3) : Math.max(0, ring.material.opacity - dt * 2);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
    // exhaust: fewer bubbles as the air thins
    bubT0 -= dt;
    if (bubT0 <= 0 && (playing || idle)) {
      bubT0 = idle ? 0.7 : grace ? 1.6 : lerp(1.3, 0.3, o2);
      bubble(d.x + (Math.random() - 0.5) * 0.2, d.y + 0.3, 0.12 + Math.random() * 0.12 * (0.5 + o2));
    }
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt; b.s.position.y += dt * 1.8; b.s.position.x += Math.sin(time * 4 + b.life * 5) * dt * 0.3 + b.vx * dt;
      b.s.material.opacity = Math.min(1, b.life) * 0.7;
      if (b.life <= 0) b.s.visible = false;
    }
    if (death && death.cause === 'monster' && death.t > 0.25) diver.visible = false;

    // ---- the predator
    const hidden = m.hideT > 0 && (m.state === MS.STALKING || m.state === MS.HUNTING || m.state === MS.RECOVERING);
    const baseVis = { RESTING: 0.15, DORMANT: 0.22, STALKING: 0.5, HUNTING: 0.7, GUARDING: 0.75, APPROACHING: 0.8, ATTACKING: 1, RECOVERING: 0.55, PURSUING: m.pursuit > 0 ? 0.8 : 0.45 }[m.state] || 0.5;
    vis = damp(vis, hidden ? 0.12 : baseVis, hidden ? 0.8 : 1.5, dt);
    C.position.x = m.x; C.position.y = m.y + MON_DY;
    const breathe = Math.sin(time * (m.hunting ? 1.1 : 0.6));
    CI.scale.set(MON_SCALE * (1 + breathe * 0.012), MON_SCALE * (1 + breathe * 0.02), MON_SCALE);
    let tilt = clamp((d.x - m.x) * 0.025, -0.1, 0.1) * vis + clamp(-m.vx * 0.012, -0.08, 0.08);
    let jaw = (m.state === MS.APPROACHING || m.state === MS.GUARDING ? 0.3 : m.hunting ? 0.26 : 0.2) + breathe * 0.02;
    let glowBoost = 0;
    if (a) {
      const k = a.t / (a.dur[a.phase] || 1);
      if (a.type === 'lunge') {
        if (a.phase === 'anticipate') { jaw = 0.14; glowBoost = 0.4 * k; }
        else if (a.phase === 'telegraph') { jaw = lerp(0.2, 0.64, smooth(Math.min(1, k * 1.4))); glowBoost = 0.7 + 0.3 * Math.sin(time * 26); }
        else if (a.phase === 'execute') { jaw = k < 0.65 ? 0.66 : lerp(0.66, 0.0, (k - 0.65) / 0.35); glowBoost = 1; }
        else jaw = lerp(0.02, 0.3, k);
      } else if (a.type === 'sweep') { tilt += a.side * 0.12 * (a.phase === 'recover' ? 1 - k : 1); jaw = 0.32; glowBoost = a.phase === 'telegraph' ? 0.5 : 0.25; }
      else if (a.type === 'suction') {
        jaw = a.phase === 'anticipate' ? 0.2 : a.phase === 'telegraph' ? lerp(0.25, 0.55, k) : a.phase === 'execute' ? 0.58 + 0.05 * Math.sin(time * 14) : lerp(0.5, 0.25, k);
        glowBoost = a.phase === 'execute' ? 0.6 : 0.35;
      } else if (a.type === 'steal') { tilt += a.side * 0.1; jaw = 0.22; glowBoost = a.phase === 'telegraph' ? 0.5 : 0.25; }
    }
    if (death && death.cause === 'monster') jaw = death.t < 0.12 ? 0.6 : 0;
    jawOpen = damp(jawOpen, jaw, (a && a.type === 'lunge' && a.phase === 'execute') || death ? 30 : 8, dt);
    jawL.rotation.z = jawOpen; jawR.rotation.z = -jawOpen;
    C.rotation.z = damp(C.rotation.z, tilt, 3, dt);
    const bright = lerp(0.38, 1.0, vis);
    for (const mm of creatureMats) mm.color.setScalar(bright);
    bodyMat.color.setScalar(bright * 0.9);
    // the eye: opens with interest, follows the diver
    const open = m.eye;
    lid.scale.set(1, clamp(1 - open * 1.08, 0, 1), 1);
    lidLine.material.opacity = open < 0.15 ? 0.5 : 0;
    eyeRingMat.opacity = clamp(open * 1.5, 0, 1) * (0.75 + 0.25 * glowBoost);
    _eye.set(eye.position.x, eye.position.y, 0); CI.localToWorld(_eye);
    const ex = d.x - _eye.x, ey = d.y - _eye.y, el = Math.hypot(ex, ey) || 1;
    pupil.position.x = damp(pupil.position.x, (ex / el) * 0.42 * open, 6, dt);
    pupil.position.y = damp(pupil.position.y, (ey / el) * 0.42 * open, 6, dt);
    pupil.scale.setScalar((1 - glowBoost * 0.35) * (m.hunting ? 0.8 : 1));
    eyeGlow.material.opacity = clamp(open * 0.45 + glowBoost * 0.5, 0, 1);
    eyeGlow.scale.setScalar(5 + glowBoost * 3);
    tear.material.opacity = m.hunting ? 0.55 + 0.25 * Math.sin(time * 2) : 0;
    // its light reaches up even when it is out of view
    const eyeScr = _v.copy(_eye).project(camera);
    bgU.eyeUv.value.set(eyeScr.x * 0.5 + 0.5, eyeScr.y * 0.5 + 0.5);
    bgU.eyeGlow.value = damp(bgU.eyeGlow.value, hidden ? 0.05 : open * (0.35 + 0.65 * vis) + glowBoost * 0.6, 3, dt);
    const gap = d.y - m.y;
    const threat = m.state === MS.DORMANT || m.state === MS.RESTING ? 0 : clamp(1 - (gap - 3) / 18, 0, 1) * (a ? 1 : m.state === MS.APPROACHING ? 0.85 : m.hunting ? 0.7 : 0.45);
    R.threat = threat;
    bgU.dread.value = damp(bgU.dread.value, (m.hunting ? 0.35 : 0) + (a ? 0.2 : 0), 1, dt);
    ovU.danger.value = damp(ovU.danger.value, threat, 3, dt);

    // attack visuals
    if (a && a.type === 'sweep') {
      const edge = a.side * (CFG.HALF_W + 3);
      tendril.visible = true;
      tendril.position.set(a.front, d.y + Math.sin(time * 6) * 0.08, 0.7);
      tendril.scale.x = a.side;
      // the band marks the water it will take, from the reach to its wall
      const x0 = a.reach, L = Math.abs(edge - x0);
      band.position.set((edge + x0) / 2, camY, 0.65); band.scale.set(L * a.side, viewH * 1.1, 1);
      const bt = a.phase === 'telegraph' ? smooth(a.t / a.dur.telegraph) * 0.42 : a.phase === 'execute' || a.phase === 'hold' ? 0.42 : a.phase === 'recover' ? 0.42 * (1 - a.t / a.dur.recover) : 0.1 * (a.t / a.dur.anticipate);
      band.material.opacity = bt;
      reachLine.position.set(x0, d.y, 0.66); reachLine.scale.y = viewH * 0.7;
      reachLine.material.opacity = a.phase === 'recover' ? Math.max(0, 0.7 * (1 - a.t / a.dur.recover)) : a.phase === 'anticipate' ? 0.3 * (a.t / a.dur.anticipate) : 0.55 + 0.25 * Math.sin(time * 14);
      tipGlow.position.set(a.front + a.side * 0.5, d.y, 0.72); tipGlow.material.opacity = 0.55;
    } else if (a && a.type === 'steal') {
      // a tendril snakes in from its side toward the ring; the ring is where it will close
      const base = a.side * (CFG.HALF_W + 2.5), tipX = lerp(base, a.gx + a.side * 0.2, a.tip);
      tendril.visible = a.tip > 0.02;
      tendril.position.set(tipX, a.gy + Math.sin(time * 7) * 0.1, 0.7);
      tendril.scale.x = a.side;
      tipGlow.position.set(tipX - a.side * 0.3, a.gy, 0.72); tipGlow.material.opacity = 0.35 + 0.3 * a.tip;
      band.material.opacity = Math.max(0, band.material.opacity - dt * 3); reachLine.material.opacity = Math.max(0, reachLine.material.opacity - dt * 3);
    } else {
      tendril.visible = false; band.material.opacity = Math.max(0, band.material.opacity - dt * 3);
      reachLine.material.opacity = Math.max(0, reachLine.material.opacity - dt * 3); tipGlow.material.opacity = Math.max(0, tipGlow.material.opacity - dt * 3);
    }
    if (a && a.type === 'lunge' && (a.phase === 'telegraph' || a.phase === 'execute') && a.targetX != null) {
      const top = d.y + 2.2, bot = m.y;
      strike.position.set(a.targetX, (top + bot) / 2, 0.2);
      strike.scale.set(Math.max(1, top - bot), CFG.M.jaw * 2, 1);
      strikeT.offset.x -= dt * 1.6;
      strike.material.opacity = a.phase === 'telegraph' ? 0.16 + 0.3 * smooth(a.t / a.dur.telegraph) : 0.34;
    } else if (a && a.type === 'suction' && a.phase !== 'anticipate') {
      const top = m.y + 7, bot = m.y;
      strike.position.set(a.cx, (top + bot) / 2, 0.2);
      strike.scale.set(7, CFG.M.suckHalf * 2, 1);
      strikeT.offset.x += dt * (a.phase === 'execute' ? 2.4 : 0.8);
      strike.material.opacity = a.phase === 'telegraph' ? 0.12 + 0.2 * smooth(a.t / a.dur.telegraph) : a.phase === 'execute' ? 0.36 : Math.max(0, 0.36 * (1 - a.t / a.dur.recover));
    } else strike.material.opacity = Math.max(0, strike.material.opacity - dt * 3);
    if (a && a.type === 'steal' && a.phase !== 'recover') {
      const k = a.t / (a.dur[a.phase] || 1);
      grabRing.position.set(a.gx, a.gy, 0.74);
      const rs = CFG.STEAL.r / 0.95 * (a.phase === 'anticipate' ? 1.4 - 0.4 * k : a.phase === 'execute' ? 1 - 0.35 * k : 1);
      grabRing.scale.setScalar(rs);
      grabRing.material.opacity = a.phase === 'anticipate' ? 0.25 * k : a.phase === 'telegraph' ? 0.5 + 0.3 * Math.sin(time * 16) : 0.9;
      grabGlow.position.set(a.gx, a.gy, 0.73); grabGlow.scale.setScalar(2.6 * rs); grabGlow.material.opacity = grabRing.material.opacity * 0.5;
    } else { grabRing.material.opacity = Math.max(0, grabRing.material.opacity - dt * 4); grabGlow.material.opacity = Math.max(0, grabGlow.material.opacity - dt * 4); }
    // the inflow toward the mouth, from both sides
    const pull = a && a.type === 'suction' ? S.flow.pull : 0;
    const cxF = a && a.type === 'suction' ? a.cx : 0;
    for (const [mesh, side] of [[flowL, -1], [flowR, 1]]) {
      const x1 = side * 8, w = Math.abs(x1 - cxF);
      mesh.position.set((x1 + cxF) / 2, d.y, 1.2); mesh.scale.set(w, viewH * 0.6, 1);
      mesh.material.opacity = damp(mesh.material.opacity, pull * 0.32, 6, dt);
    }
    streakT.offset.x += dt * 0.6 * pull;

    // marine snow: drift, lean with currents, flee the predator, pulled by its mouth
    const fx = S.flow.x * 0.5;
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      let x = pPos[k], y = pPos[k + 1];
      const sd = pSeed[i];
      let vx = Math.sin(time * 0.3 + sd * 20) * 0.12 + fx * (0.6 + sd * 0.6);
      let vy = 0.06 + Math.cos(time * 0.25 + sd * 13) * 0.08;
      if (m.state !== MS.DORMANT && m.state !== MS.RESTING && !hidden) {
        const dx = x - m.x, dy = y - (m.y - 5), r2 = dx * dx + dy * dy;
        if (r2 < 90) { const f = (1 - r2 / 90) * 2.0 * vis; const r = Math.sqrt(r2) || 1; vx += dx / r * f; vy += dy / r * f; }
      }
      if (a && a.type === 'lunge' && a.phase === 'telegraph' && a.targetX != null && y < d.y + 2 && y > m.y) {
        const dx = a.targetX - x; if (Math.abs(dx) < 4) { vx += dx * 1.2; vy += 1.5; }
      }
      if (pull > 0 && Math.abs(y - d.y) < viewH * 0.35) { const dx = cxF - x; vx += sign(dx) * pull * 3.2 / (1 + Math.abs(dx) * 0.3); vy -= pull * 0.6 * (y > m.y ? 1 : 0); }
      pVel[i * 2] = damp(pVel[i * 2], vx, 2, dt); pVel[i * 2 + 1] = damp(pVel[i * 2 + 1], vy, 2, dt);
      x += pVel[i * 2] * dt; y += pVel[i * 2 + 1] * dt;
      const half = viewH * 0.7;
      if (y > camY + half) y -= half * 2; else if (y < camY - half) y += half * 2;
      if (x > 9) x -= 18; else if (x < -9) x += 18;
      pPos[k] = x; pPos[k + 1] = y;
    }
    pGeo.attributes.position.needsUpdate = true;
    pU.time.value = time;
    pU.warm.value = clamp(1 + camY / 140, 0.15, 1);

    for (let i = 0; i < NB; i++) {
      if (bLife[i] <= 0) continue;
      bLife[i] -= dt;
      bPos[i * 3] += bVel[i * 2] * dt; bPos[i * 3 + 1] += bVel[i * 2 + 1] * dt;
      bVel[i * 2] *= Math.exp(-3 * dt); bVel[i * 2 + 1] = bVel[i * 2 + 1] * Math.exp(-3 * dt) + bRise[i] * dt;
    }
    bGeo.attributes.position.needsUpdate = true; bGeo.attributes.life.needsUpdate = true; bGeo.attributes.color.needsUpdate = true; bGeo.attributes.size.needsUpdate = true;

    // fish: schools cross the column and scatter from the predator
    for (let si = 0; si < schools.length; si++) {
      const sc = schools[si];
      const dcx = sc.x - m.x, dcy = sc.y - (m.y - 4);
      const close = m.state !== MS.DORMANT && m.state !== MS.RESTING && !hidden && Math.hypot(dcx, dcy) < 14;
      sc.flee = damp(sc.flee, close ? 1 : 0, 2, dt);
      sc.x += sc.dir * sc.speed * dt * (1 + sc.flee * 3);
      sc.y += sc.flee * sign(dcy || 1) * dt * 2.5;
      if (Math.abs(sc.x) > 14 || Math.abs(sc.y - camY) > viewH * 1.2) { sc.dir = Math.random() < 0.5 ? 1 : -1; sc.x = -sc.dir * 12; sc.y = camY + (Math.random() - 0.2) * viewH * 0.8; sc.speed = 0.9 + Math.random() * 1.2; }
      const thin = depthM > 900 ? 0.4 : 1; // fewer fish in the abyss
      for (let f = 0; f < 12; f++) {
        const i = si * 12 + f, o = fishOff[i];
        _v.set(sc.x + o[0] * (1 + sc.flee), sc.y + o[1] * (1 + sc.flee) + Math.sin(time * 3 + o[2]) * 0.08, 0);
        if (f / 12 > thin) _v.y += 1000;
        _e.set(0, sc.dir > 0 ? Math.PI : 0, Math.sin(time * 6 + o[2]) * 0.1);
        _q.setFromEuler(_e);
        _m4.compose(_v, _q, _s);
        fishMesh.setMatrixAt(i, _m4);
      }
    }
    fishMesh.instanceMatrix.needsUpdate = true;

    signGlow.material.opacity = 0.3 + 0.08 * Math.sin(time * 2.1);

    // oxygen: the vignette tightens a little as the tank empties
    ovU.low.value = damp(ovU.low.value, playing ? clamp((0.3 - o2) / 0.3, 0, 1) * (grace ? 1.3 : 0.8) : 0, 2, dt);
    // deaths: short and distinct
    let fadeT = st.fade;
    if (death) {
      const t = death.t;
      if (death.cause === 'jelly') fadeT = Math.max(fadeT, clamp((t - 0.18) / 0.4, 0, 1) * 0.88);
      else if (death.cause === 'monster') { ovU.close.value = clamp(t / 0.8, 0, 1); fadeT = Math.max(fadeT, clamp((t - 0.7) / 0.5, 0, 1) * 0.8); }
      else fadeT = Math.max(fadeT, clamp(t / 1.5, 0, 1) * 0.9);
      const sc = R.worldToScreen(d.x, d.y, {});
      ovU.focus.value.set(sc.x / ctx.width, 1 - sc.y / ctx.height);
    }
    flash = Math.max(0, flash - dt * 2.5);
    ovU.flash.value = flash * 0.55;
    ovU.time.value = time;
    ovU.fade.value = damp(ovU.fade.value, fadeT, death && death.cause === 'jelly' ? 9 : 4, dt);
    renderer.render(scene, camera);
  };

  R.dispose = function () {
    for (const x of disposables) { try { x.dispose(); } catch (e) { } }
    try { renderer.dispose(); } catch (e) { }
  };
  return R;
}
