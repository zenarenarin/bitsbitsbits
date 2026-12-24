// Materials and geometry. Everything is painted by one light: low and warm from the upper
// left, cool lavender in the shade, after the reference postcard. Colours are plain sRGB.

const PAPER = { red: '#b3282d', green: '#3f7148', cream: '#f2e4cb', gold: '#c39443', blue: '#7f9dbd' };
const RIBBON_FOR = { red: '#f0dcb8', green: '#b52b2f', cream: '#b52b2f', gold: '#8e2329', blue: '#f3e6cd' };
const COLOUR_NAMES = { red: 'Christmas red', green: 'Forest green', cream: 'Warm cream', gold: 'Muted gold', blue: 'Dusty blue' };

const GLSL_COMMON = `
precision highp float;
const vec3 SUN = vec3(-0.532, 0.627, 0.569);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.3)*.28 + noise(p*4.3+1.7)*.17; }
vec3 shadeOf(vec3 c){ return c * vec3(.56,.50,.72) + vec3(.035,.025,.085); }
vec3 paint(vec3 c, float ndl){
  vec3 k = mix(shadeOf(c), c, smoothstep(-.12, .42, ndl));
  return mix(k, min(c * vec3(1.10,1.06,.98) + vec3(.045,.03,.0), 1.), smoothstep(.5, .95, ndl));
}
`;

function createPaint(THREE) {
  const mats = new Set();
  const time = { value: 0 }, haze = { value: 0 }, hazeColour = { value: new THREE.Color('#6f668c') };
  function material(uniforms, vertexShader, fragmentShader, extra) {
    const m = new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({ uTime: time, uHaze: haze, uHazeColour: hazeColour }, uniforms),
      vertexShader: 'precision highp float;\n' + vertexShader, fragmentShader: GLSL_COMMON + fragmentShader
    }, extra));
    mats.add(m); return m;
  }

  // Solid painted object: ribbons, trunk, star, baubles.
  const solidVert = `
    varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vTint;
    void main(){
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = modelMatrix * instanceMatrix;
      #endif
      vTint = vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #endif
      vec4 w = m * vec4(position, 1.); vP = position;
      vN = normalize(mat3(m) * normal); vV = normalize(cameraPosition - w.xyz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  function solid(colour, opts = {}) {
    return material({ uColour: { value: new THREE.Color(colour) }, uGloss: { value: opts.gloss || 0 }, uFacing: { value: opts.ribbon ? 1 : 0 } }, solidVert, `
      uniform vec3 uColour, uHazeColour; uniform float uGloss, uFacing, uHaze;
      varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vTint;
      void main(){
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        vec3 c = uColour * vTint;
        float ndl = dot(n, SUN) + (fbm(vP.xy * 5. + vP.z * 3.) - .5) * .16;
        vec3 k = paint(c, ndl);
        if (uFacing > .5 && !gl_FrontFacing) k = mix(k, shadeOf(c), .55);
        if (uGloss > 0.) {
          float r = max(dot(reflect(-SUN, n), vV), 0.);
          k = mix(k, vec3(1.,.965,.88), smoothstep(.90, .95, r) * uGloss);
          k += vec3(.16,.13,.20) * smoothstep(.55, 1., 1. - max(dot(n, vV), 0.)) * smoothstep(.1, -.6, ndl) * uGloss;
        }
        gl_FragColor = vec4(mix(k, uHazeColour, uHaze), 1.);
      }`, { side: opts.ribbon ? THREE.DoubleSide : THREE.FrontSide });
  }

  // Wrapping paper. The pattern is drawn in object units, so it stays the same size on every box.
  function paper(colour) {
    const c = new THREE.Color(colour);
    return material({ uColour: { value: c }, uStripes: { value: 0 }, uStars: { value: 0 }, uHeight: { value: 1 }, uUnder: { value: 0 } }, `
      varying vec3 vP; varying vec3 vL; varying vec3 vN;
      void main(){ vP = position; vL = normal; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, `
      uniform vec3 uColour, uHazeColour; uniform float uStripes, uStars, uHeight, uUnder, uHaze;
      varying vec3 vP; varying vec3 vL; varying vec3 vN;
      float star(vec2 p, float r){ const vec2 k1 = vec2(.809017,-.587785), k2 = vec2(-k1.x,k1.y);
        p.x = abs(p.x); p -= 2.*max(dot(k1,p),0.)*k1; p -= 2.*max(dot(k2,p),0.)*k2; p.x = abs(p.x); p.y -= r;
        vec2 ba = .42*vec2(-k1.y,k1.x) - vec2(0,1); float h = clamp(dot(p,ba)/dot(ba,ba),0.,r);
        return length(p-ba*h) * sign(p.y*ba.x-p.x*ba.y); }
      void main(){
        vec3 a = abs(vL);
        vec2 uv = a.y > a.x && a.y > a.z ? vP.xz : (a.x > a.z ? vP.zy : vP.xy);
        float lum = dot(uColour, vec3(.3,.59,.11));
        vec3 mark = lum > .75 ? mix(uColour, vec3(.76,.55,.28), .55) : mix(uColour, vec3(1.,.93,.78), .62);
        float px = fwidth(uv.x) + fwidth(uv.y);
        float s = abs(fract(uv.x / .15) - .5) * .15;
        float stripes = 1. - smoothstep(-px*.5, px*.5, s - .021);
        vec2 q = uv / .23; float row = floor(q.y); q.x += mod(row, 2.) * .5; q = (fract(q) - .5) * .23;
        float stars = 1. - smoothstep(-px*.5, px*.5, star(q, .047));
        vec3 c = mix(uColour, mark, stripes * uStripes * .62);
        c = mix(c, mark, stars * uStars * .92);
        float n = fbm(uv * 3.1 + 3.);
        float ndl = dot(normalize(vN), SUN) + (n - .5) * .14;
        vec3 k = paint(c, ndl);
        // snow light bounces up from the ground; the lid shades the paper just below it
        float low = smoothstep(.34, 0., vP.y) * (1. - a.y);
        k = mix(k, k * vec3(.86,.84,1.) + vec3(.03,.03,.07), low * uUnder);
        k = mix(k, shadeOf(c) * .92, smoothstep(uHeight - .11, uHeight, vP.y) * uUnder * (1. - a.y) * .6);
        gl_FragColor = vec4(mix(k, uHazeColour, uHaze), 1.);
      }`);
  }

  // Box with softened edges; origin at the centre of its base.
  function softBox(w, h, d, r) {
    const seg = 3, g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
    const p = g.attributes.position, nrm = g.attributes.normal, half = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const v = new THREE.Vector3(), core = new THREE.Vector3(), n = seg * 2 + 1;
    const place = t => { const i = Math.round((t + .5) * n); return i <= seg ? -1 : 1; };
    const ang = t => { const i = Math.round((t + .5) * n); return i <= seg ? -1 + i / seg : (i - seg - 1) / seg; };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      core.set(place(v.x) * half.x, place(v.y) * half.y, place(v.z) * half.z);
      v.set(ang(v.x), ang(v.y), ang(v.z)).normalize();
      nrm.setXYZ(i, v.x, v.y, v.z);
      p.setXYZ(i, core.x + v.x * r, core.y + v.y * r + h / 2, core.z + v.z * r);
    }
    return g;
  }

  function merge(list) {
    const pos = [], nor = [];
    for (const g0 of list) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }

  // A strip of ribbon following a curve in XY, `width(t)` wide along Z.
  function strip(points, width, segs, notch) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)));
    const pos = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, c = curve.getPoint(t), w = width(t) / 2;
      const end = notch && i === segs ? .05 : 0, tan = curve.getTangent(t);
      pos.push(c.x + tan.x * end, c.y, c.z - w, c.x - tan.x * end, c.y + .004, c.z, c.x + tan.x * end, c.y, c.z + w);
      if (i < segs) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function bow(kind) {
    const parts = [], puff = t => .07 + .17 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), .8);
    const loop = (yaw, s, lift) => {
      const g = strip([[0, .05], [.13, .2 + lift], [.33, .33 + lift], [.5, .27 + lift * .6], [.5, .12], [.31, .045], [.12, .04], [0, .05]], puff, 26);
      g.scale(s, s, s); g.rotateY(yaw); return g;
    };
    const tail = (yaw, s) => { const g = strip([[0, .05], [.15, .07], [.32, .035], [.52, .018]], t => .1 + .06 * t, 10, true); g.scale(s, 1, s); g.rotateY(yaw); return g; };
    if (kind === 'classic') parts.push(loop(.28, 1, 0), loop(Math.PI - .28, 1, 0), tail(-.75, .95), tail(Math.PI + .75, .95));
    if (kind === 'cross') for (let i = 0; i < 4; i++) parts.push(loop(Math.PI / 4 + i * Math.PI / 2, .72, .03));
    if (kind === 'bow') parts.push(loop(.24, 1.32, .02), loop(Math.PI - .24, 1.32, .02), tail(-.6, 1.25), tail(Math.PI + .6, 1.25));
    const s = kind === 'bow' ? 1.3 : kind === 'cross' ? .85 : 1;
    const knot = softBox(.13 * s, .12 * s, .15 * s, .04 * s); knot.translate(0, .015, 0); parts.push(knot);
    return merge(parts);
  }

  return { material, solid, paper, softBox, strip, bow, merge, time, haze, hazeColour, dispose() { for (const m of mats) m.dispose(); } };
}
