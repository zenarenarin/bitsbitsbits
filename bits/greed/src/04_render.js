// =====================================================================
// Rendering (three.js). The world is a vertical column on the z = 0 plane;
// parallax layers behind it, a painted water shader behind everything and
// a grain/vignette pass in front. Reads the simulation, never writes it.
// =====================================================================
const WATER = [[14, '#f7eccb'], [0, '#ecd79c'], [-6, '#d2b673'], [-20, '#9a8a62'], [-40, '#56605e'], [-65, '#2b3d4c'], [-95, '#16263a'], [-125, '#0b1524'], [-160, '#060b14']];
const VIEW_W = 11.6;

function createRenderer(THREE, canvas, ctx, sim) {
  const R = { intro: 0 };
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
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); disposables.push(g); return g; };
  const col = (hex) => new THREE.Color(hex);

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
  const bgU = {
    cols: { value: WC.map(s => new THREE.Vector3(s[1].r, s[1].g, s[1].b)) }, ys: { value: WC.map(s => s[0]) },
    camY: { value: 0 }, viewH: { value: 20 }, aspect: { value: 0.5 }, time: { value: 0 },
    eyeUv: { value: new THREE.Vector2(0.5, -1) }, eyeGlow: { value: 0 }, dread: { value: 0 }
  };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 cols[9]; uniform float ys[9];
      uniform float camY, viewH, aspect, time, eyeGlow, dread; uniform vec2 eyeUv;
      varying vec2 vUv;
      ${NOISE_GLSL}
      vec3 water(float y){
        vec3 c = cols[0];
        for(int i=0;i<8;i++){ if(y <= ys[i]){ float t = clamp((ys[i]-y)/(ys[i]-ys[i+1]),0.0,1.0); c = mix(cols[i], cols[i+1], t); } }
        return c;
      }
      void main(){
        float wy = camY + (vUv.y-0.5)*viewH*0.8;
        vec2 p = vec2((vUv.x-0.5)*aspect*viewH*0.8, wy);
        float n = fbm(p*0.07 + vec2(0.0, time*0.004));
        float streak = fbm(vec2(p.x*0.05 + p.y*0.02, p.y*0.45) + vec2(time*0.01, 0.0));
        vec3 c = water(wy + (n-0.5)*14.0);
        c *= 0.86 + 0.26*n;
        c += (streak-0.5)*0.07;
        // slanted shafts of light from the surface, fading with depth
        float sx = p.x + p.y*0.45;
        float sh = smoothstep(0.55, 0.9, vnoise(vec2(sx*0.35 + time*0.02, 1.7))) * smoothstep(0.2, 0.8, fbm(vec2(sx*0.2, p.y*0.03 - time*0.01)));
        c += vec3(0.95,0.9,0.6) * sh * exp(min(wy, 0.0)/16.0) * 0.22;
        // the eye's light leaking up from the dark
        vec2 d = (vUv - eyeUv) * vec2(aspect, 1.0);
        c += vec3(0.95, 0.78, 0.38) * eyeGlow * (0.55*exp(-length(d)*4.0) + 0.12*exp(-length(d)*1.2));
        c = mix(c, c*vec3(0.7,0.76,0.9), dread);
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  const bgQuad = new THREE.Mesh(plane(2, 2), bgMat); bgQuad.frustumCulled = false; bgQuad.renderOrder = -100;
  scene.add(bgQuad); disposables.push(bgMat);

  // ---- parallax layers: distant formations and ruins ---------------------------
  const layers = [];
  function addLayer(z, w, kind, colorHex, seed, opacity) {
    const c = Art.farStrip(seed, 512, 2048, colorHex, kind);
    const t = tex(c, { repeat: true });
    const H = 220;
    t.repeat.set(1, H / (w * 4));
    const m = new THREE.Mesh(plane(w, H), basic(t, { fog: true, opacity }));
    m.position.set(0, -H / 2 + 20, z);
    scene.add(m); layers.push(m);
  }
  addLayer(-70, 84, 'rocks', '#22303a', 11, 0.7);
  addLayer(-38, 52, 'ruins', '#1a2632', 23, 0.5);
  addLayer(-16, 36, 'rocks', '#0e1620', 37, 0.9);

  // ---- the walls that frame the column ---------------------------------------
  const wallT = tex(Art.wall(3), { repeat: true });
  wallT.repeat.set(1, 220 / 16);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(5, 220), basic(wallT, { fog: true }));
    m.position.set(s * (CFG.WALL + 1.9), -90, 0.3);
    if (s > 0) m.scale.x = -1;
    scene.add(m);
  }
  // a second, darker wall a little behind, for depth
  const wallT2 = tex(Art.wall(9), { repeat: true });
  wallT2.repeat.set(1, 220 / 20);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(plane(7, 220), basic(wallT2, { fog: true, color: 0x9aa0a8 }));
    m.position.set(s * (CFG.WALL + 3.2), -90, -5);
    if (s > 0) m.scale.x = -1;
    scene.add(m);
  }

  // ---- surface: waterline, dock and the EXIT sign ------------------------------
  const surfGroup = new THREE.Group(); scene.add(surfGroup);
  const dock = new THREE.Mesh(plane(9, 2.25), basic(tex(Art.dock()), { fog: false }));
  dock.position.set(-5.6, 0.75, 0.4); surfGroup.add(dock);
  const signT = tex(Art.sign("'Bebas Neue', 'Oswald', 'Impact', sans-serif"));
  R.signTexture = signT;
  const signMesh = new THREE.Mesh(plane(4.6, 4.6), basic(signT, { fog: false }));
  signMesh.position.set(-2.8, 3.15, 0.5); surfGroup.add(signMesh);
  const signGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(Art.glow(128, '255,214,120', 0.9)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
  signGlow.scale.set(5, 2.6, 1); signGlow.position.set(-3.2, 4.2, 0.45); surfGroup.add(signGlow);
  const lineC = (() => { const [c, g] = mkCanvas(256, 32); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,250,215,0)'); gr.addColorStop(0.5, 'rgba(255,250,215,0.9)'); gr.addColorStop(1, 'rgba(255,250,215,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); return c; })();
  const waterline = new THREE.Mesh(plane(40, 0.5), basic(tex(lineC), { fog: false, opacity: 0.8 }));
  waterline.position.set(0, -0.05, 0.6); surfGroup.add(waterline);
  R.redrawSign = () => { const c = Art.sign("'Bebas Neue', 'Oswald', 'Impact', sans-serif"); signT.image = c; signT.needsUpdate = true; };

  // ---- rocks -------------------------------------------------------------------
  const rockTex = [1, 2, 3, 4, 5, 6].map(s => tex(Art.rock(s * 97)));
  const rockMats = rockTex.map(t => basic(t, { fog: true }));
  const rockGeo = plane(1, 1);
  let rockMeshes = [];

  // ---- treasure, organisms, debris ---------------------------------------------
  const T_TEX = { pearl: [tex(Art.pearl())], relic: [0, 1, 2].map(v => tex(Art.relic(v))), abyssal: [0, 1, 2].map(v => tex(Art.abyssal(v))) };
  const glowWarm = tex(Art.glow(128, '255,220,140', 0.9, 0.2));
  const glowBio = tex(Art.glow(128, '150,215,240', 0.9, 0.2));
  const glowSoft = tex(Art.glow(128, '255,235,190', 0.6, 0.4));
  const T_SIZE = { pearl: [0.55, 1.5], relic: [1.0, 2.4], abyssal: [1.35, 4.2] };
  let tItems = [];
  const jellyT = tex(Art.jelly());
  let jMeshes = [];
  const debrisT = tex(Art.debris());
  const dustC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(220,210,170,0.0)'); gr.addColorStop(0.3, 'rgba(220,210,170,0.5)'); gr.addColorStop(1, 'rgba(220,210,170,0)'); g.fillStyle = gr; g.fillRect(10, 0, 12, 256); return c; })();
  const dustT = tex(dustC);
  const debrisPool = [0, 1].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: debrisT, transparent: true, depthWrite: false, fog: false }));
    const dust = new THREE.Mesh(plane(0.5, 12), basic(dustT, { fog: false, opacity: 0 }));
    scene.add(s); scene.add(dust); s.visible = false; dust.visible = false;
    return { s, dust };
  });

  // ---- the diver ----------------------------------------------------------------
  const diverT = tex(Art.diver()); diverT.repeat.set(0.25, 1);
  const diverMat = basic(diverT, { fog: false });
  const diver = new THREE.Group(); scene.add(diver);
  const diverMesh = new THREE.Mesh(plane(1.15, 1.15), diverMat); diver.add(diverMesh);
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35, fog: false }));
  lamp.scale.set(2.6, 2.6, 1); diver.add(lamp);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), basic(null, { color: 0xf3e3a8, opacity: 0, fog: false }));
  ring.position.z = -0.01; diver.add(ring);
  diver.position.z = 0.8;

  // ---- the creature ------------------------------------------------------------
  const C = new THREE.Group(); scene.add(C);
  C.position.z = -0.6;
  const headMat = basic(tex(Art.head()), { fog: false });
  const jawT = tex(Art.jaw());
  const jawMatL = basic(jawT, { fog: false }), jawMatR = basic(jawT, { fog: false });
  const bodyMat = basic(tex(Art.body()), { fog: false });
  const body = new THREE.Mesh(plane(15, 34), bodyMat); body.position.set(0, -30, -0.3); C.add(body);
  const head = new THREE.Mesh(plane(17, 17), headMat); head.position.set(0, -12.2, 0); C.add(head);
  const JW = 3.4, JH = 5.0;
  function makeJaw(mat, s) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(plane(JW, JH), mat);
    m.position.set(0.48 * JW, 0.5 * JH, 0);
    pivot.add(m);
    pivot.position.set(s * 3.1, -7.6, -0.1);
    if (s > 0) pivot.scale.x = -1;
    C.add(pivot);
    return pivot;
  }
  const jawL = makeJaw(jawMatL, -1), jawR = makeJaw(jawMatR, 1);
  const eye = new THREE.Group(); eye.position.set(-3.0, -10.84, 0.05); eye.scale.setScalar(1.35); C.add(eye);
  const eyeRingMat = basic(null, { color: 0xf4d47c, opacity: 0.0, fog: false });
  const eyeRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.06, 64), eyeRingMat); eye.add(eyeRing);
  const eyeInner = new THREE.Mesh(new THREE.CircleGeometry(0.86, 48), basic(null, { color: 0x3c4a3c, opacity: 0.85, fog: false })); eyeInner.position.z = -0.01; eye.add(eyeInner);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), basic(null, { color: 0x0a0f14, opacity: 1, fog: false })); pupil.position.z = 0.01; eye.add(pupil);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(1.14, 48), basic(null, { color: 0x1b2620, opacity: 1, fog: false })); lid.position.z = 0.02; eye.add(lid);
  const lidLine = new THREE.Mesh(plane(2.1, 0.07), basic(null, { color: 0xb9b38a, opacity: 0.5, fog: false })); lidLine.position.z = 0.03; eye.add(lidLine);
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
  eyeGlow.scale.set(6, 6, 1); eyeGlow.position.z = 0.04; eye.add(eyeGlow);
  const tearC = (() => { const [c, g] = mkCanvas(32, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,215,110,0.95)'); gr.addColorStop(1, 'rgba(255,215,110,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 0); g.lineTo(22, 0); g.lineTo(17, 256); g.lineTo(15, 256); g.fill(); return c; })();
  const tear = new THREE.Mesh(plane(0.35, 2.6), basic(tex(tearC), { blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  tear.position.set(0.75, -1.9, 0.03); eye.add(tear);
  const creatureMats = [headMat, jawMatL, jawMatR, bodyMat];
  // the sweeping appendage, its warning band and the lunge's suction column
  const tendril = new THREE.Mesh(plane(16, 1.9), basic(tex(Art.tendril()), { fog: false }));
  tendril.geometry.translate(8, 0, 0); tendril.visible = false; tendril.position.z = 0.7; scene.add(tendril);
  const bandC = (() => { const [c, g] = mkCanvas(64, 64); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(4,8,14,0)'); gr.addColorStop(0.5, 'rgba(4,8,14,0.9)'); gr.addColorStop(1, 'rgba(4,8,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  const band = new THREE.Mesh(plane(1, 2.8), basic(tex(bandC), { opacity: 0, fog: false })); band.position.z = 0.65; scene.add(band);
  const streakT = tex(Art.streaks(), { repeat: true });
  const suckT = tex(Art.streaks(), { repeat: true });
  const suck = new THREE.Mesh(plane(1, 1), basic(suckT, { opacity: 0, blending: THREE.AdditiveBlending, fog: false }));
  suck.rotation.z = Math.PI / 2; suck.position.z = 0.2; scene.add(suck);
  const flowSheet = new THREE.Mesh(plane(30, 30), basic(streakT, { opacity: 0, blending: THREE.AdditiveBlending, fog: false }));
  flowSheet.position.z = 1.2; scene.add(flowSheet);
  streakT.repeat.set(3, 6);

  // ---- marine snow ---------------------------------------------------------------
  const NP = 700;
  const pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP), pVel = new Float32Array(NP * 2);
  const pr = makeRng(99);
  for (let i = 0; i < NP; i++) { pPos[i * 3] = pr.range(-9, 9); pPos[i * 3 + 1] = pr.range(-20, 10); pPos[i * 3 + 2] = pr.range(-8, 4); pSeed[i] = pr(); }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('seed', new THREE.BufferAttribute(pSeed, 1));
  disposables.push(pGeo);
  const pU = { time: { value: 0 }, scale: { value: 1 }, warm: { value: 1 } };
  const pMat = new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float time, scale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.55 + 0.45*sin(time*(0.6+seed*1.7) + seed*40.0);
        vA = tw * (0.35 + 0.65*seed);
        gl_PointSize = scale * (1.0 + seed*2.2) * (36.0 / -mv.z); }`,
    fragmentShader: `uniform float warm; varying float vA;
      void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); if(r>0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vA;
        gl_FragColor = vec4(mix(vec3(0.7,0.85,0.9), vec3(1.0,0.92,0.6), warm) * a, a); }`
  });
  disposables.push(pMat);
  const snow = new THREE.Points(pGeo, pMat); snow.frustumCulled = false; scene.add(snow);

  // ---- bursts (collection, hits) ------------------------------------------------
  const NB = 260;
  const bPos = new Float32Array(NB * 3), bCol = new Float32Array(NB * 3), bLife = new Float32Array(NB), bVel = new Float32Array(NB * 2), bSize = new Float32Array(NB);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  bGeo.setAttribute('life', new THREE.BufferAttribute(bLife, 1));
  bGeo.setAttribute('size', new THREE.BufferAttribute(bSize, 1));
  disposables.push(bGeo);
  const bMat = new THREE.ShaderMaterial({
    uniforms: { scale: pU.scale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float life, size; uniform float scale; varying vec3 vC; varying float vL;
      void main(){ vC = color; vL = life; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = life > 0.0 ? scale * size * (30.0 / -mv.z) * (0.4 + life) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5 || vL<=0.0) discard; float a = smoothstep(0.5,0.0,r)*min(1.0,vL*1.5); gl_FragColor = vec4(vC*a, a); }`
  });
  disposables.push(bMat);
  const bursts = new THREE.Points(bGeo, bMat); bursts.frustumCulled = false; bursts.position.z = 0.9; scene.add(bursts);
  let bNext = 0;
  R.burst = function (x, y, rgb, n, speed, size) {
    for (let i = 0; i < n; i++) {
      const k = bNext; bNext = (bNext + 1) % NB;
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.9);
      bPos[k * 3] = x; bPos[k * 3 + 1] = y; bPos[k * 3 + 2] = 0;
      bVel[k * 2] = Math.cos(a) * v; bVel[k * 2 + 1] = Math.sin(a) * v;
      bCol[k * 3] = rgb[0]; bCol[k * 3 + 1] = rgb[1]; bCol[k * 3 + 2] = rgb[2];
      bLife[k] = 0.6 + Math.random() * 0.6; bSize[k] = (size || 1) * (0.6 + Math.random() * 0.8);
    }
  };

  // ---- bubbles -------------------------------------------------------------------
  const bubT = tex((() => { const [c, g] = mkCanvas(32, 32); g.strokeStyle = 'rgba(240,240,220,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(16, 16, 11, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,240,0.7)'; g.beginPath(); g.arc(12, 12, 3, 0, TAU); g.fill(); return c; })());
  const bubbles = [];
  for (let i = 0; i < 28; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubT, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.visible = false; scene.add(s); bubbles.push({ s, life: 0, vx: 0 }); }
  let bubNext = 0, bubT0 = 0;
  function bubble(x, y, size) { const b = bubbles[bubNext]; bubNext = (bubNext + 1) % bubbles.length; b.s.position.set(x, y, 0.85); b.life = 1.6; b.vx = (Math.random() - 0.5) * 0.4; b.s.scale.setScalar(size); b.s.visible = true; }

  // ---- fish schools ---------------------------------------------------------------
  const fishT = tex((() => { const [c, g] = mkCanvas(64, 16); g.fillStyle = '#081019'; g.beginPath(); g.ellipse(26, 8, 22, 5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(46, 8); g.lineTo(62, 2); g.lineTo(62, 14); g.fill(); g.fillStyle = 'rgba(240,210,120,0.9)'; g.beginPath(); g.arc(12, 7, 2, 0, TAU); g.fill(); return c; })());
  const NF = 36;
  const fishMesh = new THREE.InstancedMesh(plane(0.5, 0.13), basic(fishT, { fog: true, side: THREE.DoubleSide }), NF);
  fishMesh.position.z = -1.5; scene.add(fishMesh);
  const schools = [0, 1, 2].map(i => ({ x: (i - 1) * 6, y: -10 - i * 30, dir: i % 2 ? 1 : -1, speed: 1.2 + i * 0.3, flee: 0 }));
  const fishOff = []; for (let i = 0; i < NF; i++) fishOff.push([pr.range(-1.6, 1.6), pr.range(-0.7, 0.7), pr.range(0, TAU)]);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();

  // ---- grain, vignette and fades (in front of everything) ---------------------
  const ovU = { time: { value: 0 }, fade: { value: 0 }, vign: { value: 0.55 }, danger: { value: 0 }, res: { value: new THREE.Vector2(400, 800) }, flash: { value: 0 } };
  const ovMat = new THREE.ShaderMaterial({
    uniforms: ovU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform float time, fade, vign, danger, flash; uniform vec2 res; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p*vec2(443.897, 441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){
        vec2 q = (vUv-0.5)*vec2(1.0, 1.2);
        float v = smoothstep(0.3, 0.95, length(q)) * (vign + danger*0.45);
        float g = hash(floor(vUv*res/1.5) + fract(time*13.0)*17.0);
        float dark = clamp(v + fade, 0.0, 1.0);
        vec3 c = mix(vec3(g), vec3(0.008,0.012,0.02), dark > 0.0 ? 1.0 : 0.0);
        float a = clamp(dark + 0.055, 0.0, 1.0);
        c = mix(vec3(g), vec3(0.008,0.012,0.02), dark / a);
        c = mix(c, vec3(1.0,0.95,0.8), flash);
        a = max(a, flash);
        gl_FragColor = vec4(c, a);
      }`
  });
  const ovQuad = new THREE.Mesh(plane(2, 2), ovMat); ovQuad.frustumCulled = false; ovQuad.renderOrder = 1000;
  scene.add(ovQuad); disposables.push(ovMat);

  // ---- world build (per run seed) -----------------------------------------------
  R.buildWorld = function (W) {
    for (const m of rockMeshes) scene.remove(m);
    rockMeshes = [];
    const r = makeRng(W.seed ^ 0x51);
    for (const b of W.rocks) {
      const m = new THREE.Mesh(rockGeo, rockMats[r.int(0, rockMats.length - 1)]);
      const s = b.r * 2.25;
      m.scale.set(s * r.range(0.95, 1.15), s * r.range(0.95, 1.1), 1);
      m.rotation.z = r.range(-0.3, 0.3);
      m.position.set(b.x, b.y, 0.1 + r.range(0, 0.1));
      scene.add(m); rockMeshes.push(m);
    }
    for (const it of tItems) { scene.remove(it.s); scene.remove(it.g); }
    tItems = W.treasures.map(t => {
      const list = T_TEX[t.type], map = list[t.id % list.length], sz = T_SIZE[t.type];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
      s.scale.setScalar(sz[0]); s.position.set(t.x, t.y, 0.5);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.type === 'abyssal' ? glowBio : glowWarm, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6, fog: false }));
      g.scale.setScalar(sz[1]); g.position.set(t.x, t.y, 0.45);
      scene.add(g); scene.add(s);
      return { t, s, g, sz, anim: -1 };
    });
    for (const j of jMeshes) { scene.remove(j.s); scene.remove(j.g); }
    jMeshes = W.jellies.map(j => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: jellyT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
      s.scale.set(1.1, 1.1, 1);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowBio, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35, fog: false }));
      g.scale.setScalar(2.6);
      scene.add(g); scene.add(s);
      return { j, s, g };
    });
  };
  R.collected = function (id) { const it = tItems[id]; if (it) it.anim = 0; };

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

  // ---- per-frame -------------------------------------------------------------------
  let time = 0, jawOpen = 0.04, vis = 0.3, kick = 0, camPush = 0, flipRot = 0, flash = 0, caughtT = -1, escapeT = -1;
  const st = { fade: 0 };
  R.flash = v => { flash = Math.max(flash, v); };
  R.push = v => { camPush = Math.max(camPush, v); };
  R.setFade = v => { st.fade = v; };
  R.onCaught = () => { caughtT = 0; };
  R.onEscaped = () => { escapeT = 0; };
  R.resetRun = () => { caughtT = -1; escapeT = -1; st.fade = 0; diver.visible = true; flipRot = 0; };
  const _eye = new THREE.Vector3();

  R.render = function (dt, S) {
    time += dt;
    const d = S.diver, c = S.creature, a = c.attack, state = S.state;
    const asc = state === GS.ASCENDING || state === GS.ESCAPED;
    // camera: look ahead in the direction of travel; the title glides down from the deep
    let target;
    if (state === GS.READY || (state === GS.OVER && S.run.result === 'escaped')) target = -viewH * 0.1;
    else if (S.isDiving()) target = d.y - viewH * 0.2;
    else target = Math.min(d.y + viewH * 0.18, -viewH * 0.1 + 0.0);
    if (state === GS.CAUGHT || (state === GS.OVER && S.run.result === 'caught')) target = d.y;
    if (R.intro > 0) { R.intro = Math.max(0, R.intro - dt / 3.6); target = lerp(target, CFG.LAIR_Y + 9, smooth(R.intro)); camY = target; }
    else camY = damp(camY, target, S.isDiving() ? 5 : 3.5, dt);
    camPush = Math.max(0, camPush - dt * 1.5);
    camera.position.set(0, camY, dist * (1 - camPush * 0.04));
    bgU.camY.value = camY; bgU.time.value = time;
    waterColor(camY, fog.color);
    renderer.setClearColor(fog.color, 1);

    // rocks & layers: nothing to animate. Treasure:
    for (const it of tItems) {
      const t = it.t;
      if (it.anim >= 0) {
        it.anim += dt;
        const k = it.anim / 0.32;
        if (k >= 1) { it.s.visible = false; it.g.visible = false; it.anim = -2; continue; }
        it.s.position.x = lerp(t.x, d.x, smooth(k)); it.s.position.y = lerp(t.y, d.y, smooth(k));
        it.s.scale.setScalar(it.sz[0] * (1 + 0.6 * Math.sin(k * Math.PI)) * (1 - k * 0.8));
        it.g.position.copy(it.s.position); it.g.material.opacity = 1 - k; it.g.scale.setScalar(it.sz[1] * (1 + k * 1.5));
        continue;
      }
      if (it.anim === -2 || t.taken && it.anim < 0) { it.s.visible = false; it.g.visible = false; continue; }
      it.s.visible = it.g.visible = Math.abs(t.y - camY) < viewH;
      if (!it.s.visible) continue;
      const bob = Math.sin(time * 1.3 + t.ph) * 0.12;
      it.s.position.y = t.y + bob; it.g.position.y = t.y + bob;
      const pulse = t.type === 'abyssal' ? 0.55 + 0.35 * Math.sin(time * 2.2 + t.ph) : 0.45 + 0.15 * Math.sin(time * 1.7 + t.ph);
      it.g.material.opacity = pulse;
      if (t.type === 'abyssal') it.s.material.rotation = Math.sin(time * 0.7 + t.ph) * 0.2;
      if (t.type === 'relic') it.s.material.rotation = Math.sin(time * 0.5 + t.ph) * 0.15;
    }
    for (const m of jMeshes) {
      const j = m.j, x = S.jellyPos(j), y = j.y + Math.sin(S.t * 0.8 + j.ph) * 0.25;
      m.s.position.set(x, y, 0.55); m.g.position.set(x, y + 0.15, 0.5);
      const p = 1 + 0.08 * Math.sin(time * 2.4 + j.ph);
      m.s.scale.set(1.1 * p, 1.1 / p, 1);
      m.g.material.opacity = j.cool > 0 ? 0.8 : 0.3 + 0.1 * Math.sin(time * 1.6 + j.ph);
    }
    for (let i = 0; i < debrisPool.length; i++) {
      const p = debrisPool[i], b = S.debris[i];
      if (!b) { p.s.visible = p.dust.visible = false; continue; }
      p.dust.visible = true;
      p.dust.position.set(b.x, d.y + viewH * 0.32, 0.6);
      p.dust.material.opacity = b.warn > 0 ? 0.25 + 0.25 * Math.sin(time * 18) * 0.5 : Math.max(0, p.dust.material.opacity - dt * 2);
      p.s.visible = b.warn <= 0;
      p.s.position.set(b.x, b.y, 0.75); p.s.scale.setScalar(b.r * 2.4); p.s.material.rotation += dt * 2;
    }

    // diver
    const diving = S.isDiving();
    diver.position.x = d.x; diver.position.y = d.y + (state === GS.READY ? Math.sin(time * 1.6) * 0.08 : 0);
    const wantRot = (diving ? Math.PI : 0) - d.vx * 0.05 + (d.spin > 0 ? Math.sin(time * 30) * 0.3 * d.stun : 0);
    flipRot = damp(flipRot, wantRot, 9, dt);
    diverMesh.rotation.z = flipRot;
    const kickRate = diving ? 7 : asc ? 10 + S.heaviness() * -3 : 2.5;
    kick += dt * kickRate;
    diverT.offset.x = (Math.floor(kick) % 4) * 0.25;
    lamp.material.opacity = 0.42 + 0.06 * Math.sin(time * 3);
    ring.material.opacity = state === GS.READY ? 0.25 + 0.25 * Math.sin(time * 3) : Math.max(0, ring.material.opacity - dt * 2);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
    bubT0 -= dt;
    if (bubT0 <= 0 && (diving || state === GS.ASCENDING || state === GS.READY)) { bubT0 = state === GS.ASCENDING ? 0.12 : diving ? 0.3 : 0.7; bubble(d.x + (Math.random() - 0.5) * 0.2, d.y + 0.3, 0.12 + Math.random() * 0.12); }
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt; b.s.position.y += dt * 1.8; b.s.position.x += Math.sin(time * 4 + b.life * 5) * dt * 0.3 + b.vx * dt;
      b.s.material.opacity = Math.min(1, b.life) * 0.7;
      if (b.life <= 0) b.s.visible = false;
    }
    if (caughtT >= 0) { caughtT += dt; if (caughtT > 0.22) diver.visible = false; }

    // creature
    const P = state === GS.ASCENDING ? S.run.profile : 0.5;
    const stateVis = [0.3, 0.55, 0.85, 1][c.state];
    vis = damp(vis, stateVis, 1.5, dt);
    C.position.x = c.x; C.position.y = c.y + 2.2;
    const breathe = Math.sin(time * (0.5 + c.state * 0.25));
    C.scale.set(1 + breathe * 0.012, 1 + breathe * 0.02, 1);
    let tilt = clamp((d.x - c.x) * 0.025, -0.1, 0.1) * vis;
    let jaw = [0.2, 0.24, 0.3, 0.36][c.state] + breathe * 0.02;
    let glowBoost = 0;
    if (a) {
      const k = a.t / (a.dur[a.phase] || 1);
      if (a.type === 'lunge') {
        if (a.phase === 'anticipate') { jaw = 0.16; glowBoost = 0.4 * k; }
        else if (a.phase === 'telegraph') { jaw = lerp(0.2, 0.62, smooth(k * 1.4)); glowBoost = 0.7 + 0.3 * Math.sin(time * 26); }
        else if (a.phase === 'execute') { jaw = k < 0.65 ? 0.66 : lerp(0.66, 0.0, (k - 0.65) / 0.35); glowBoost = 1; }
        else jaw = lerp(0.02, 0.3, k);
      } else if (a.type === 'sweep') { tilt += a.side * 0.12 * (a.phase === 'recover' ? 1 - k : 1); jaw = 0.32; glowBoost = a.phase === 'telegraph' ? 0.4 : 0.2; }
      else if (a.type === 'current') { tilt += -a.dir * 0.08; jaw = a.phase === 'execute' ? 0.44 + 0.05 * Math.sin(time * 12) : 0.32; glowBoost = 0.3; }
    }
    if (state === GS.CAUGHT || (state === GS.OVER && S.run.result === 'caught')) jaw = 0;
    jawOpen = damp(jawOpen, jaw, a && a.type === 'lunge' && a.phase === 'execute' ? 30 : 8, dt);
    jawL.rotation.z = jawOpen; jawR.rotation.z = -jawOpen;
    C.rotation.z = damp(C.rotation.z, tilt, 3, dt);
    const bright = lerp(0.42, 1.0, vis);
    for (const m of creatureMats) m.color.setScalar(bright);
    bodyMat.color.setScalar(bright * 0.9);
    // the eye: opens with awareness, the pupil follows the diver
    const open = c.eye;
    lid.scale.set(1, clamp(1 - open * 1.08, 0, 1), 1);
    lidLine.material.opacity = open < 0.15 ? 0.5 : 0;
    eyeRingMat.opacity = clamp(open * 1.5, 0, 1) * (0.75 + 0.25 * glowBoost);
    _eye.set(eye.position.x, eye.position.y, 0); C.localToWorld(_eye);
    const ex = d.x - _eye.x, ey = d.y - _eye.y, el = Math.hypot(ex, ey) || 1;
    pupil.position.x = damp(pupil.position.x, (ex / el) * 0.42 * open, 6, dt);
    pupil.position.y = damp(pupil.position.y, (ey / el) * 0.42 * open, 6, dt);
    pupil.scale.setScalar(1 - glowBoost * 0.35);
    eyeGlow.material.opacity = clamp(open * 0.45 + glowBoost * 0.5, 0, 1);
    eyeGlow.scale.setScalar(5 + glowBoost * 3);
    tear.material.opacity = c.state >= CS.AWAKE ? 0.55 + 0.25 * Math.sin(time * 2) : 0;
    // its light reaches up even when it is out of view
    const eyeScr = _v.copy(_eye).project(camera);
    bgU.eyeUv.value.set(eyeScr.x * 0.5 + 0.5, eyeScr.y * 0.5 + 0.5);
    bgU.eyeGlow.value = damp(bgU.eyeGlow.value, open * (0.35 + 0.65 * vis) + glowBoost * 0.6, 3, dt);
    const gap = d.y - c.y;
    const threat = c.state >= CS.AWAKE ? clamp(1 - (gap - 3) / 20, 0, 1) * (c.state >= CS.HUNTING ? 1 : 0.6) : 0;
    R.threat = threat;
    bgU.dread.value = damp(bgU.dread.value, c.state / 3 * 0.6, 1, dt);
    ovU.danger.value = damp(ovU.danger.value, threat, 3, dt);

    // attack readability: the sweep's band and tendril, the lunge's suction column, the current's flow
    if (a && a.type === 'sweep') {
      tendril.visible = true;
      const peek = a.phase === 'anticipate' ? a.side * (CFG.HALF_W + 2.4) : a.phase === 'telegraph' ? a.side * (CFG.HALF_W + lerp(2.2, 0.6, a.t / a.dur.telegraph)) : a.front;
      tendril.position.set(peek, a.bandY + Math.sin(time * 6) * 0.08, 0.7);
      tendril.scale.x = a.side;
      const L = Math.abs(a.side * 6.2 - a.reach);
      band.position.set((a.side * 6.2 + a.reach) / 2, a.bandY, 0.65); band.scale.x = L;
      const bt = a.phase === 'telegraph' ? smooth(a.t / a.dur.telegraph) * 0.55 : a.phase === 'execute' || a.phase === 'hold' ? 0.4 : a.phase === 'recover' ? 0.4 * (1 - a.t / a.dur.recover) : 0;
      band.material.opacity = bt;
    } else { tendril.visible = false; band.material.opacity = Math.max(0, band.material.opacity - dt * 3); }
    if (a && a.type === 'lunge' && (a.phase === 'telegraph' || a.phase === 'execute') && a.targetX != null) {
      const top = d.y + 2, bot = c.y;
      suck.position.set(a.targetX, (top + bot) / 2, 0.2);
      suck.scale.set(Math.max(1, top - bot), CFG.JAW_HALF * 2, 1);
      suckT.offset.x -= dt * 1.6;
      suck.material.opacity = a.phase === 'telegraph' ? 0.18 + 0.32 * smooth(a.t / a.dur.telegraph) : 0.35;
    } else suck.material.opacity = Math.max(0, suck.material.opacity - dt * 3);
    const flowT = a && a.type === 'current' ? (a.phase === 'telegraph' ? 0.25 * smooth(a.t / a.dur.telegraph) : a.phase === 'execute' ? 0.4 : 0) : 0;
    flowSheet.material.opacity = damp(flowSheet.material.opacity, flowT, 6, dt);
    if (a && a.type === 'current') streakT.offset.x -= a.dir * dt * (a.phase === 'execute' ? 1.2 : 0.4) * 0.2;
    flowSheet.position.set(0, camY, 1.2);

    // marine snow: drift, lean with currents, flee the creature, get pulled by the lunge
    const fx = S.flow.x * 0.35 + S.flow.t * 1.6;
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      let x = pPos[k], y = pPos[k + 1];
      const sd = pSeed[i];
      let vx = Math.sin(time * 0.3 + sd * 20) * 0.12 + fx * (0.6 + sd * 0.6);
      let vy = 0.06 + Math.cos(time * 0.25 + sd * 13) * 0.08;
      if (c.state >= CS.AWAKE) {
        const dx = x - c.x, dy = y - (c.y - 6), r2 = dx * dx + dy * dy;
        if (r2 < 120) { const f = (1 - r2 / 120) * 2.2 * vis; const r = Math.sqrt(r2) || 1; vx += dx / r * f; vy += dy / r * f; }
      }
      if (a && a.type === 'lunge' && a.phase === 'telegraph' && a.targetX != null && y < d.y + 2 && y > c.y) {
        const dx = a.targetX - x; if (Math.abs(dx) < 4) { vx += dx * 1.2; vy += 1.5; }
      }
      pVel[i * 2] = damp(pVel[i * 2], vx, 2, dt); pVel[i * 2 + 1] = damp(pVel[i * 2 + 1], vy, 2, dt);
      x += pVel[i * 2] * dt; y += pVel[i * 2 + 1] * dt;
      const half = viewH * 0.7;
      if (y > camY + half) y -= half * 2; else if (y < camY - half) y += half * 2;
      if (x > 9) x -= 18; else if (x < -9) x += 18;
      pPos[k] = x; pPos[k + 1] = y;
    }
    pGeo.attributes.position.needsUpdate = true;
    pU.time.value = time;
    pU.warm.value = clamp(1 + camY / 110, 0.2, 1);

    for (let i = 0; i < NB; i++) {
      if (bLife[i] <= 0) continue;
      bLife[i] -= dt;
      bPos[i * 3] += bVel[i * 2] * dt; bPos[i * 3 + 1] += bVel[i * 2 + 1] * dt;
      bVel[i * 2] *= Math.exp(-3 * dt); bVel[i * 2 + 1] = bVel[i * 2 + 1] * Math.exp(-3 * dt) + 0.4 * dt;
    }
    bGeo.attributes.position.needsUpdate = true; bGeo.attributes.life.needsUpdate = true; bGeo.attributes.color.needsUpdate = true; bGeo.attributes.size.needsUpdate = true;

    // fish: schools cross the column and scatter from the creature
    for (let si = 0; si < schools.length; si++) {
      const sc = schools[si];
      const dcx = sc.x - c.x, dcy = sc.y - c.y;
      const near = c.state >= CS.CURIOUS && Math.hypot(dcx, dcy) < 16;
      sc.flee = damp(sc.flee, near ? 1 : 0, 2, dt);
      sc.x += sc.dir * sc.speed * dt * (1 + sc.flee * 3);
      sc.y += sc.flee * sign(dcy) * dt * 2;
      if (Math.abs(sc.x) > 14 || Math.abs(sc.y - camY) > viewH * 1.2) { sc.dir = Math.random() < 0.5 ? 1 : -1; sc.x = -sc.dir * 12; sc.y = camY + (Math.random() - 0.5) * viewH; sc.speed = 0.9 + Math.random() * 1.2; }
      for (let f = 0; f < 12; f++) {
        const i = si * 12 + f, o = fishOff[i];
        _v.set(sc.x + o[0] * (1 + sc.flee) + Math.sin(time * 2 + o[2]) * 0.15, sc.y + o[1] * (1 + sc.flee) + Math.sin(time * 3 + o[2]) * 0.08, 0);
        _e.set(0, sc.dir > 0 ? Math.PI : 0, Math.sin(time * 6 + o[2]) * 0.1);
        _q.setFromEuler(_e);
        _m4.compose(_v, _q, _s);
        fishMesh.setMatrixAt(i, _m4);
      }
    }
    fishMesh.instanceMatrix.needsUpdate = true;

    // surface glow brightens on escape
    signGlow.material.opacity = 0.45 + 0.1 * Math.sin(time * 2.1) + (escapeT >= 0 ? Math.max(0, 0.6 - escapeT * 0.3) : 0) + (asc ? 0.15 : 0);
    if (escapeT >= 0) escapeT += dt;

    flash = Math.max(0, flash - dt * 2.5);
    ovU.flash.value = flash * 0.5;
    ovU.time.value = time;
    ovU.fade.value = damp(ovU.fade.value, st.fade, 4, dt);
    renderer.render(scene, camera);
  };

  R.dispose = function () {
    for (const x of disposables) { try { x.dispose(); } catch (e) { } }
    try { renderer.dispose(); } catch (e) { }
  };
  return R;
}
