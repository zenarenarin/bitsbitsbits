// =====================================================================
// Small shared helpers: maths, easing, seeded randomness, palette.
// =====================================================================
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
// sub-progress of p inside [a, b], clamped to 0..1
const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const ease = {
  sine: t => 0.5 - 0.5 * Math.cos(Math.PI * t),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  quadOut: t => 1 - (1 - t) * (1 - t),
  // a restrained settle: overshoots by a few percent at most
  settle: t => { const c = 1.25; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
// 0 -> 1 -> 0 bump over [a, b]
const bump = (p, a, b) => { const t = seg(p, a, b); return Math.sin(Math.PI * t); };

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The controlled print palette. Dark greens dominate; pollen, coral and
// pale blue are kept for subjects and the few details that matter.
const C = {
  forest: '#163D32',
  jungle: '#245B4C',
  moss: '#83A66B',
  pollen: '#D2C66E',
  paper: '#E7DCC0',
  coral: '#D98B61',
  ink: '#0E2A22',
  deep: '#11342A',
  jungleLite: '#2F6A57',
  mossDark: '#5D8960',
  mossLite: '#A2BE86',
  haze: '#B4BE94',
  haze2: '#7E9F79',
  sky: '#DCD2A4',
  paper2: '#F2EAD3',
  paperDim: '#CFC3A3',
  coralDark: '#AE6845',
  blue: '#AFCBC7',
  blueMid: '#86A9A8',
  blueInk: '#4E7275',
  pollenDark: '#A99C4A',
};

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  const r = x.map((v, i) => Math.round(lerp(v, y[i], t)));
  return '#' + r.map(v => v.toString(16).padStart(2, '0')).join('');
}
function rgba(h, a) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }
function vec3(h) { const [r, g, b] = hexRgb(h); return [r / 255, g / 255, b / 255]; }
