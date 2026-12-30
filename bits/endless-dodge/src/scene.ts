// Camera, tunnel, obstacle rendering, light and post-processing.
import type * as T from 'three';
import {
  CAMERA_Z, HALF, RING_SPACING, Settings, TUNNEL_SCREENS, clamp, ease
} from './config';
import { Gate, Pose, poseAt } from './obstacles';
import type { Three } from './runtime';

const MAX_SLABS = 128;
const MAX_SHADOWS = 14;
const RINGS = 14;
const MOTES = 70;

const LIGHTING = /* glsl */ `
  uniform vec3 uPoint;
  uniform float uPointPower;
  uniform float uDim;
  const vec3 EYE = vec3(0.0, 0.0, ${CAMERA_Z.toFixed(1)});
  float depthFade(float z) { return exp(-pow(max(-z, 0.0) / 50.0, 1.7)); }
`;

const SLAB_VERT = /* glsl */ `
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
`;

const SLAB_FRAG = /* glsl */ `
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
`;

const LINE_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const LINE_FRAG = /* glsl */ `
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
`;

const MOTE_VERT = /* glsl */ `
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
`;

const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const DOWN_FRAG = /* glsl */ `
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
`;

const BLUR_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uMap, vUv).rgb * 0.1964;
    c += (texture2D(uMap, vUv + uTexel * 1.41).rgb + texture2D(uMap, vUv - uTexel * 1.41).rgb) * 0.2969;
    c += (texture2D(uMap, vUv + uTexel * 3.29).rgb + texture2D(uMap, vUv - uTexel * 3.29).rgb) * 0.0945;
    c += (texture2D(uMap, vUv + uTexel * 5.18).rgb + texture2D(uMap, vUv - uTexel * 5.18).rgb) * 0.0104;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const FINAL_FRAG = /* glsl */ `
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
`;

interface Tier { dpr: number; samples: number; bloom: boolean }
const TIERS: readonly Tier[] = [
  { dpr: 2, samples: 4, bloom: true },
  { dpr: 1.5, samples: 4, bloom: true },
  { dpr: 1.25, samples: 2, bloom: false },
  { dpr: 1, samples: 0, bloom: false }
];

export class GameScene {
  readonly scene: T.Scene;
  readonly camera: T.PerspectiveCamera;
  readonly renderer: T.WebGLRenderer;
  /** Half-size of the visible area on the player plane. */
  readonly view = { hw: 1, hh: 1 };
  /** Share of the player's offset that the camera follows on each axis. */
  readonly follow = { x: 0.4, y: 0.15 };

  dim = 1;
  flash = 0;
  shake = 0;
  /** Strength of the shade behind the HUD, and its lower edge in CSS px. */
  scrim = 0;
  scrimPx = 160;
  tier = 0;

  private roll = 0;
  private time = 0;
  private readonly lighting: Record<string, T.IUniform>;
  private readonly slabUniforms: Record<string, T.IUniform>;
  private readonly slabs: T.InstancedMesh;
  private readonly rings: T.InstancedMesh;
  private readonly motes: { travel: T.IUniform; pixels: T.IUniform };
  private readonly pose: Pose = { x: 0, y: 0, c: 1, s: 0 };

  private target!: T.WebGLRenderTarget;
  private bloomA!: T.WebGLRenderTarget;
  private bloomB!: T.WebGLRenderTarget;
  private readonly quadScene: T.Scene;
  private readonly quadCamera: T.Camera;
  private readonly quad: T.Mesh;
  private readonly down: T.ShaderMaterial;
  private readonly blur: T.ShaderMaterial;
  private readonly final: T.ShaderMaterial;
  private readonly disposables: { dispose(): void }[] = [];
  private size = { w: 1, h: 1, dpr: 1 };

  constructor(private readonly THREE: Three, canvas: HTMLCanvasElement, private readonly settings: Settings) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
    // Shading is authored directly in display values, like the flat greys of the original.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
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
      vertexShader: SLAB_VERT, fragmentShader: SLAB_FRAG, uniforms: this.slabUniforms, transparent: true
    }));
    this.slabs = this.instanced(box, slabMaterial, MAX_SLABS);
    this.slabs.renderOrder = 2;

    const lineMaterial = this.own(new THREE.ShaderMaterial({
      vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: this.lighting, transparent: true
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
    const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < MOTES; i++) {
      pos[i * 3] = (rnd() - 0.5) * 2 * HALF;
      pos[i * 3 + 1] = (rnd() - 0.5) * 2 * HALF;
      pos[i * 3 + 2] = rnd() * 70;
    }
    const moteGeometry = this.own(new THREE.BufferGeometry());
    moteGeometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = { travel: { value: 0 }, pixels: { value: 1 } };
    const motes = new THREE.Points(moteGeometry, this.own(new THREE.ShaderMaterial({
      vertexShader: MOTE_VERT,
      fragmentShader: 'uniform float uDim; varying float vA; void main(){ gl_FragColor = vec4(vec3(vA * uDim), 1.0); }',
      uniforms: { uTravel: this.motes.travel, uPixels: this.motes.pixels, uDim: this.lighting.uDim },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })));
    motes.frustumCulled = false;
    motes.renderOrder = 4;
    this.scene.add(motes);

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.Camera();
    const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) =>
      this.own(new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
    this.down = pass(DOWN_FRAG, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = pass(BLUR_FRAG, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.final = pass(FINAL_FRAG, {
      uMap: { value: null }, uBloom: { value: null }, uBloomPower: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 },
      uScrim: { value: new THREE.Vector2(0.2, 0) }
    });
    this.quad = new THREE.Mesh(this.own(new THREE.PlaneGeometry(2, 2)), this.final);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  own<D extends { dispose(): void }>(d: D): D { this.disposables.push(d); return d; }

  private instanced(g: T.BufferGeometry, m: T.Material, n: number): T.InstancedMesh {
    const mesh = new this.THREE.InstancedMesh(g, m, n);
    mesh.instanceMatrix.setUsage(this.THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.disposables.push(mesh);
    return mesh;
  }

  resize(width: number, height: number, nativeDpr: number): void {
    const { THREE } = this, tier = TIERS[this.tier];
    const dpr = Math.min(nativeDpr || 1, tier.dpr);
    this.size = { w: width, h: height, dpr };
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    this.view.hh = Math.max(HALF / TUNNEL_SCREENS / aspect, HALF * 1.12);
    this.view.hw = this.view.hh * aspect;
    this.camera.fov = (2 * Math.atan(this.view.hh / CAMERA_Z) * 180) / Math.PI;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    // Enough follow that the walls stay within a comfortable thumb range on narrow screens.
    const reach = HALF - this.settings.pointRadius;
    this.follow.x = clamp(1 - (0.84 * this.view.hw) / reach, 0.12, 0.6);
    this.follow.y = clamp(1 - (0.56 * this.view.hh) / reach, 0.12, 0.6);

    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    this.releaseTargets();
    const type = this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float')
      ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.target = new THREE.WebGLRenderTarget(w, h, { type, samples: tier.samples });
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
    this.bloomA = new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false });
    this.bloomB = new THREE.WebGLRenderTarget(bw, bh, { type, depthBuffer: false });
    this.motes.pixels.value = (h / 2) / Math.tan((this.camera.fov * Math.PI) / 360);
  }

  /** Drops one quality tier. Returns false when already at the lowest. */
  degrade(nativeDpr: number): boolean {
    if (this.tier >= TIERS.length - 1) return false;
    this.tier++;
    this.resize(this.size.w, this.size.h, nativeDpr);
    return true;
  }

  /** Where a screen position (CSS px) lands on the player plane, through the current camera. */
  toPlane(px: number, py: number, out: { x: number; y: number }): void {
    const ox = ((px / this.size.w) * 2 - 1) * this.view.hw;
    const oy = (1 - (py / this.size.h) * 2) * this.view.hh;
    const c = Math.cos(this.roll), s = Math.sin(this.roll);
    out.x = this.camera.position.x + ox * c - oy * s;
    out.y = this.camera.position.y + ox * s + oy * c;
  }

  /** Runs before the finger is read, so the mapping uses the camera this frame is drawn with. */
  moveCamera(dt: number, player: { x: number; y: number; vx: number }): void {
    this.time += dt;
    const cam = this.camera.position;
    cam.x += (player.x * this.follow.x - cam.x) * ease(dt, 0.13);
    cam.y += (player.y * this.follow.y - cam.y) * ease(dt, 0.13);
    const bank = clamp(player.vx * 0.006, -0.1, 0.1) * this.settings.bank;
    this.roll += (bank - this.roll) * ease(dt, 0.2);
    this.camera.rotation.z = this.roll;
    this.camera.updateMatrixWorld();
  }

  update(player: { x: number; y: number; live: number }, travel: number, gates: readonly Gate[]): void {
    (this.lighting.uPoint.value as T.Vector3).set(player.x, player.y, 0.35);
    this.lighting.uPointPower.value = player.live * this.settings.glow;
    this.lighting.uDim.value = this.dim;
    this.motes.travel.value = travel;

    this.placeRings(travel);
    this.placeSlabs(travel, gates);
  }

  private placeRings(travel: number): void {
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

  private placeSlabs(travel: number, gates: readonly Gate[]): void {
    const boxA = this.slabUniforms.uBoxA.value as T.Vector4[];
    const boxB = this.slabUniforms.uBoxB.value as T.Vector4[];
    let n = 0, shadows = 0;
    // Far to near, so the dissolving slabs blend over what is behind them.
    for (let g = gates.length - 1; g >= 0; g--) {
      const gate = gates[g], rel = gate.s - travel;
      for (let i = gate.slabs.length - 1; i >= 0 && n < MAX_SLABS; i--) {
        const p = gate.slabs[i];
        poseAt(p, rel, this.pose);
        const front = -(rel + p.z);
        write(this.slabs, n++, this.pose.x, this.pose.y, front - p.d / 2, this.pose.c, this.pose.s, p.hw * 2, p.hh * 2, p.d);
      }
    }
    // Only the next couple of gates can throw a visible shadow.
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

  render(): void {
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
    (u.uScrim.value as T.Vector2).set(this.scrimPx / this.size.h, this.scrim);
    this.quad.material = this.final;
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  private pass(m: T.ShaderMaterial, map: T.Texture, x: number, y: number, to: T.WebGLRenderTarget): void {
    m.uniforms.uMap.value = map;
    (m.uniforms.uTexel.value as T.Vector2).set(x, y);
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private releaseTargets(): void {
    this.target?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
  }

  dispose(): void {
    this.releaseTargets();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
  }
}

/** Writes a z-rotated, scaled box straight into the instance buffer. */
function write(m: T.InstancedMesh, i: number, x: number, y: number, z: number, c: number, s: number, w: number, h: number, d: number): void {
  const e = m.instanceMatrix.array as Float32Array, o = i * 16;
  e[o] = c * w; e[o + 1] = s * w; e[o + 2] = 0; e[o + 3] = 0;
  e[o + 4] = -s * h; e[o + 5] = c * h; e[o + 6] = 0; e[o + 7] = 0;
  e[o + 8] = 0; e[o + 9] = 0; e[o + 10] = d; e[o + 11] = 0;
  e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
}
