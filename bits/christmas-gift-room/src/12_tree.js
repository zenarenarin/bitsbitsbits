// The tree: about four hundred cut-paper fronds in overlapping tiers, each one a jagged
// silhouette painted in five flat tones, plus garland, baubles, lights and the star.

const TREE = { foot: .78, top: 5.55, radius: 2.5 };
const treeRadius = t => TREE.radius * Math.pow(1 - t, .86) + .05;   // t: 0 at the lowest boughs, 1 at the tip

function createTree(THREE, P, rand, glowTex) {
  const group = new THREE.Group();
  const sway = { value: 1 }, glowAmount = { value: 1 };

  // One frond: spine along +X, four torn spikes a side, folded along the spine and drooping.
  const frond = (() => {
    const pos = [], along = [], n = 4;
    const y = (x, z) => -.26 * x * x - Math.abs(z) * .34 + .03;
    const push = (...pts) => { for (const [x, z] of pts) { pos.push(x, y(x, z), z); along.push(x); } };
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const a = i / n * .84, b = a + .34, reach = .17 + .25 * Math.sin(Math.PI * Math.min(1, (i + .9) / (n + .5)));
      const tip = [a + .32 + .04 * i / n, s * reach], root1 = [Math.max(0, a - .03), 0], root2 = [Math.min(b, .97), 0], mid = [a + .30, s * reach * .52];
      if (s > 0) push(root1, mid, root2, root1, tip, mid); else push(root1, root2, mid, root1, mid, tip);
    }
    push([.70, .075], [1.05, 0], [.70, -.075]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
    g.computeVertexNormals(); return g;
  })();

  const fronds = [];
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m = new THREE.Matrix4();
  const TIERS = 9;
  for (let k = 0; k < TIERS; k++) {
    const t = Math.pow(k / (TIERS - 1), .94) * .95, R = treeRadius(t), y = TREE.foot + (TREE.top - TREE.foot) * t, big = R / TREE.radius;
    for (let layer = 0; layer < 3; layer++) {
      const count = Math.round((7 + 21 * big) * [1, .9, .75][layer]);
      for (let i = 0; i < count; i++) {
        const a = (i + rand() * .7 + layer * .37) / count * Math.PI * 2;
        if (Math.sin(a) < -.45) continue;                       // the camera never goes round the back
        const len = (.52 + .66 * big) * (.84 + rand() * .40);
        const stray = !layer && rand() < .28;                   // a few boughs break the outline
        const tipR = R * [1.03, .86, .66][layer] * (.88 + rand() * .27) + (stray ? .10 : 0);
        const drop = (.34 + .50 * t + (rand() - .5) * .44) * (stray ? .35 : 1) - (k === 0 ? .10 : 0);
        X.set(Math.cos(a), -drop, Math.sin(a)).normalize();
        Z.set(-Math.sin(a), (rand() - .5) * .6, Math.cos(a)).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
        if (Y.y < 0) { Y.negate(); Z.negate(); }
        const wide = len * (1.05 + rand() * .4);
        m.makeBasis(X.clone().multiplyScalar(len), Y.clone().multiplyScalar(len), Z.clone().multiplyScalar(wide));
        const inner = Math.max(.02, tipR - len * Math.hypot(X.x, X.z));
        m.setPosition(Math.cos(a) * inner, y + [.0, .19, .36][layer] * (.55 + .45 * big) + (rand() - .5) * .10 + len * .26, Math.sin(a) * inner);
        fronds.push({ m: m.clone(), a, t, r: rand(), layer: layer / 2 });
      }
    }
  }
  const mat = P.material({ uSway: sway }, `
    attribute float along; attribute vec4 info; uniform float uTime, uSway;
    varying float vX, vRand, vT, vLayer; varying vec3 vN, vOut, vW;
    void main(){
      vX = along; vRand = info.z; vT = info.y; vLayer = info.w;
      vOut = normalize(vec3(cos(info.x), .42, sin(info.x)));
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
      // only a quarter of the boughs move, and only at their tips
      float mv = step(.75, info.z) * along * along * uSway;
      w.y += sin(uTime * .9 + info.x * 3. + info.y * 9.) * .022 * mv; w.x += sin(uTime * .7 + info.y * 7.) * .014 * mv;
      vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`, `
    uniform vec3 uHazeColour; uniform float uHaze;
    varying float vX, vRand, vT, vLayer; varying vec3 vN, vOut, vW;
    void main(){
      vec3 n = normalize(vN); if (n.y < 0.) n = -n;
      float v = dot(vOut, SUN) * .62 + dot(n, SUN) * .30 + (vRand - .5) * .52 + vX * .30 - .20 - vLayer * .26;
      v += (noise(vW.xy * 2.6 + vRand * 9.) - .5) * .20;
      v -= smoothstep(.70, .05, vX) * .40;
      v -= smoothstep(.0, 1., vT) * .04;
      vec3 c = vec3(.070,.165,.150);
      c = mix(c, vec3(.120,.262,.200), smoothstep(.05,.075,v));
      c = mix(c, vec3(.190,.350,.195), smoothstep(.22,.245,v));
      c = mix(c, vec3(.340,.445,.170), smoothstep(.44,.465,v));
      c = mix(c, vec3(.545,.590,.225), smoothstep(.69,.715,v));
      // cool air on the shaded side
      c = mix(c, vec3(.215,.330,.420), smoothstep(.25, 1., vOut.x) * smoothstep(.45, .0, v) * .34);
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze), 1.);
    }`, { side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(frond, mat, fronds.length), info = new Float32Array(fronds.length * 4);
  fronds.forEach((f, i) => { mesh.setMatrixAt(i, f.m); info.set([f.a, f.t, f.r, f.layer], i * 4); });
  frond.setAttribute('info', new THREE.InstancedBufferAttribute(info, 4));
  mesh.frustumCulled = false; group.add(mesh);

  // Dark core so no daylight shows through, and a trunk.
  const coreMat = P.solid('#1b3a33');
  const core = new THREE.Mesh(P.merge([0, 1, 2, 3, 4].map(i => {
    const t = i / 5, h = 1.5 - i * .12; const g = new THREE.ConeGeometry(treeRadius(t) * .60, h, 20, 1, true);
    g.translate(0, TREE.foot + (TREE.top - TREE.foot) * t + h / 2 - .02, 0); return g;
  })), coreMat); group.add(core);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, 1.1, 10), P.solid('#5b3a31')); trunk.position.y = .5; group.add(trunk);

  // Where things hang: a point on the front of the tree. x across, y height.
  const spot = (x, y, out = 1) => {
    const t = (y - TREE.foot) / (TREE.top - TREE.foot), R = treeRadius(Math.max(0, Math.min(1, t))) * out;
    const cx = Math.max(-R * .97, Math.min(R * .97, x));
    return new THREE.Vector3(cx, y, Math.sqrt(Math.max(0, R * R - cx * cx)) + .02);
  };

  // Garland: four hand-placed swags of small gold beads.
  const beads = [];
  const swag = (x0, y0, x1, y1, sag, n) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - sag * 4 * u * (1 - u) * (1 - .25 * (u - .5));
      beads.push({ p: spot(x, y, 1.04), s: .042 + .020 * (.5 + .5 * Math.sin(i * 2.1)) + rand() * .008 });
    }
  };
  swag(-.52, 4.52, .56, 4.62, .26, 19); swag(-1.12, 3.52, 1.05, 3.80, .42, 36); swag(-1.42, 2.42, 1.62, 2.92, .52, 50); swag(-1.75, 1.92, 2.2, 1.95, .74, 66);
  const beadMat = P.solid('#dba94e', { gloss: .55 });
  const beadMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), beadMat, beads.length);
  beads.forEach((b, i) => beadMesh.setMatrixAt(i, m.makeScale(b.s, b.s * .82, b.s).setPosition(b.p)));
  beadMesh.frustumCulled = false; group.add(beadMesh);

  // Baubles, placed by eye: [x, y, radius, colour]
  const RED = '#b8292c', GOLD = '#d3963b', CREAM = '#efe0cb', BLUE = '#6f9fc4', ROSE = '#c9717a';
  const balls = [
    [-.36, 3.98, .19, GOLD], [.42, 3.86, .125, ROSE], [.92, 4.02, .13, GOLD], [-1.0, 3.72, .15, RED], [.10, 4.98, .09, BLUE],
    [-.12, 3.02, .17, CREAM], [.98, 3.12, .125, BLUE], [-1.38, 2.62, .19, RED], [1.12, 2.30, .24, GOLD], [.02, 2.34, .145, CREAM],
    [-1.92, 1.74, .16, GOLD], [.66, 1.90, .11, BLUE], [2.02, 1.92, .15, ROSE], [-.78, 1.40, .18, GOLD], [.74, 1.02, .23, CREAM], [-.26, 1.04, .15, RED], [1.70, 1.22, .15, GOLD], [2.32, 1.14, .15, RED], [-1.62, 1.12, .12, CREAM]
  ];
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 18), P.solid('#ffffff', { gloss: 1 }), balls.length);
  const capMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.30, .34, .34, 10), P.solid('#c99a4a', { gloss: .5 }), balls.length);
  const colour = new THREE.Color();
  balls.forEach(([x, y, r, c], i) => {
    const p = spot(x, y, 1.05); p.z += r * .5;
    ballMesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p)); ballMesh.setColorAt(i, colour.set(c));
    capMesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p.x, p.y + r * 1.08, p.z));
  });
  ballMesh.frustumCulled = capMesh.frustumCulled = false; group.add(ballMesh, capMesh);

  // Warm lights: steady, with a few that breathe slowly.
  const lights = [];
  for (let i = 0; i < 18; i++) {
    const t = .04 + .88 * ((i + .5) / 18), y = TREE.foot + (TREE.top - TREE.foot) * t, R = treeRadius(t);
    lights.push(spot(Math.sin(i * 2.4) * R * .84, y, 1.08));
  }
  const lg = new THREE.BufferGeometry().setFromPoints(lights);
  lg.setAttribute('seed', new THREE.Float32BufferAttribute(lights.map((_, i) => i), 1));
  const lightMat = P.material({ uMap: { value: glowTex }, uPx: { value: 1 }, uGlow: glowAmount }, `
    attribute float seed; uniform float uTime, uPx; varying float vA;
    void main(){ vA = mod(seed, 4.) < 1. ? .72 + .28 * sin(uTime * (.8 + mod(seed, 3.) * .2) + seed * 2.) : .8;
      vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * .26 / -v.z; }`, `
    uniform sampler2D uMap; uniform float uHaze, uGlow; varying float vA;
    void main(){ float a = texture2D(uMap, gl_PointCoord).a; float d = length(gl_PointCoord - .5);
      vec3 c = mix(vec3(1.,.70,.32), vec3(1.,.93,.70), smoothstep(.12, .05, d));
      float k = max(a * .40, smoothstep(.095, .06, d)) * vA * uGlow * (1. - uHaze); gl_FragColor = vec4(c * k, k * .75); }`,
    { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const lightPts = new THREE.Points(lg, lightMat); lightPts.frustumCulled = false; lightPts.renderOrder = 4; group.add(lightPts);

  // Star: ten folded facets, each lit or in shade.
  const star = (() => {
    const pos = [], pts = [];
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .175 : .43; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (const s of [1, -1]) for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10], tri = [[0, 0, .13 * s], [a[0], a[1], 0], [b[0], b[1], 0]]; if (s < 0) tri.reverse();
      for (const p of tri) pos.push(...p);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, P.solid('#e2ab52')); mesh.position.set(0, TREE.top + .46, .1); mesh.rotation.z = .04; return mesh;
  })();
  group.add(star);
  return { group, sway, glow: glowAmount, lightMat, top: TREE.top + .9 };
}
