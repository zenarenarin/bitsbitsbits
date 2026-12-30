// The player: a bright point held exactly where the finger is, plus its short trail.
import type * as T from 'three';
import { CAMERA_Z, HALF, Settings, clamp, ease } from './config';
import type { GameScene } from './scene';
import type { Three } from './runtime';

const TRAIL = 22;
const TRAIL_SECONDS = 0.18;
/** Just enough to hide touch sampling steps; about one frame of lag. */
const FOLLOW_TAU = 0.014;

const POINT_VERT = /* glsl */ `
  varying vec2 vP;
  uniform float uScale;
  void main() {
    vP = position.xy * uScale;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position.xy * uScale, 0.0, 1.0);
  }
`;
// Premultiplied output: the glow adds light, the thin contact ring takes it away, so the point
// keeps its silhouette on black and on white alike.
const POINT_FRAG = /* glsl */ `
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
`;

export class Player {
  x = 0;
  y = 0;
  /** Position at the previous frame, for swept collision. */
  px = 0;
  py = 0;
  vx = 0;
  live = 1;
  readonly radius: number;

  /** Pointer in canvas CSS px while touching. */
  private finger: { id: number; x: number; y: number } | null = null;
  private readonly goal = { x: 0, y: 0 };
  private readonly mesh: T.Mesh;
  private readonly uniforms: Record<string, T.IUniform>;
  private readonly trail: T.Mesh;
  private readonly trailPos: Float32Array;
  private readonly hist: { x: number; y: number; at: number; time: number }[] = [];
  private clock = 0;

  constructor(THREE: Three, private readonly scene: GameScene, private readonly settings: Settings) {
    this.radius = settings.pointRadius;
    this.uniforms = {
      uRadius: { value: this.radius }, uGlow: { value: settings.glow }, uLive: { value: 1 },
      uScale: { value: this.radius * 5 }
    };
    const premultiplied = {
      transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    } as const;
    this.mesh = new THREE.Mesh(
      scene.own(new THREE.PlaneGeometry(2, 2)),
      scene.own(new THREE.ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: this.uniforms, ...premultiplied }))
    );
    this.mesh.renderOrder = 11;
    this.mesh.frustumCulled = false;

    const g = scene.own(new THREE.BufferGeometry());
    this.trailPos = new Float32Array(TRAIL * 2 * 3);
    const along = new Float32Array(TRAIL * 2);
    const index: number[] = [];
    for (let i = 0; i < TRAIL; i++) {
      along[i * 2] = along[i * 2 + 1] = i / (TRAIL - 1);
      if (i) { const a = i * 2; index.push(a - 2, a - 1, a, a - 1, a + 1, a); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('along', new THREE.BufferAttribute(along, 1));
    g.setIndex(index);
    this.trail = new THREE.Mesh(g, scene.own(new THREE.ShaderMaterial({
      vertexShader: 'attribute float along; varying float vK; void main(){ vK = along; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'precision highp float; uniform float uLive; varying float vK; void main(){ float a = pow(1.0 - vK, 1.6) * 0.5 * uLive; gl_FragColor = vec4(vec3(a), a * 0.5); }',
      uniforms: { uLive: this.uniforms.uLive }, side: THREE.DoubleSide, ...premultiplied
    })));
    this.trail.renderOrder = 10;
    this.trail.frustumCulled = false;
    scene.scene.add(this.trail, this.mesh);
  }

  get touching(): boolean { return this.finger !== null; }

  press(id: number, x: number, y: number): void { this.finger = { id, x, y }; }
  drag(id: number, x: number, y: number): void {
    if (this.finger?.id === id) { this.finger.x = x; this.finger.y = y; }
  }
  release(id: number): void { if (this.finger?.id === id) this.finger = null; }
  letGo(): void { this.finger = null; }

  reset(): void {
    this.live = 1;
    this.vx = 0;
    this.hist.length = 0;
  }

  /** Moves to the finger. With no finger down the point simply stays where it was left. */
  steer(dt: number): void {
    this.px = this.x;
    this.py = this.y;
    if (this.finger) {
      this.scene.toPlane(this.finger.x, this.finger.y - this.settings.touchLift, this.goal);
      this.moveTowards(this.goal.x, this.goal.y, dt, FOLLOW_TAU);
    } else {
      this.vx += -this.vx * ease(dt, 0.08);
    }
  }

  moveTowards(x: number, y: number, dt: number, tau: number): void {
    const lim = HALF - this.radius, k = ease(dt, tau);
    this.x += (clamp(x, -lim, lim) - this.x) * k;
    this.y += (clamp(y, -lim, lim) - this.y) * k;
    if (dt > 0) this.vx += ((this.x - this.px) / dt - this.vx) * ease(dt, 0.08);
  }

  draw(dt: number, travel: number): void {
    this.clock += dt;
    this.mesh.position.set(this.x, this.y, 0);
    this.uniforms.uLive.value = this.live * this.scene.dim * this.scene.dim;

    const h = this.hist;
    h.unshift({ x: this.x, y: this.y, at: travel, time: this.clock });
    while (h.length > 2 && this.clock - h[h.length - 1].time > TRAIL_SECONDS) h.pop();

    // Past positions stay where they were in the tunnel, so the ribbon streams past the camera.
    const now = this.clock, cam = this.scene.camera.position;
    let j = 0, prevX = 0, prevY = 0;
    for (let i = 0; i < TRAIL; i++) {
      const when = now - (i / (TRAIL - 1)) * TRAIL_SECONDS;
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
        nx = -dy / l; ny = dx / l;
      }
      prevX = sx; prevY = sy;
      const w = (this.radius * 0.2 * (1 - i / TRAIL)) / f, o = i * 6;
      this.trailPos[o] = x + nx * w; this.trailPos[o + 1] = y + ny * w; this.trailPos[o + 2] = z;
      this.trailPos[o + 3] = x - nx * w; this.trailPos[o + 4] = y - ny * w; this.trailPos[o + 5] = z;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }
}
