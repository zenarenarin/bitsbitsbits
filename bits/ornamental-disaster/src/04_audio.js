// All sound is synthesised: celesta-like bells, glass partials, wood creaks, and one low string that rises with the danger.
class Sound {
  constructor() { this.ac = null; this.muted = false; this.last = {}; }
  unlock() {
    try {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const ac = this.ac = new AC();
        this.out = ac.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
        const comp = ac.createDynamicsCompressor(); this.out.connect(comp); comp.connect(ac.destination);
        const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0), r = seeded(9);
        for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
        this.noiseBuf = buf;
        // tension: two bowed strings a hair apart, through a filter that opens as things get worse
        this.string = ac.createGain(); this.string.gain.value = 0;
        this.stringTone = ac.createBiquadFilter(); this.stringTone.type = 'lowpass'; this.stringTone.frequency.value = 240;
        this.trem = ac.createOscillator(); this.trem.frequency.value = 3; const depth = ac.createGain(); depth.gain.value = 0.35;
        const body = ac.createGain(); body.gain.value = 0.65; this.trem.connect(depth); depth.connect(body.gain);
        for (const f of [73.4, 74.1, 110.3]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(this.stringTone); o.start(); }
        this.stringTone.connect(body); body.connect(this.string); this.string.connect(this.out); this.trem.start();
      }
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => { this.ac && (this.blocked = true); });
    } catch (e) { this.ac = null; }
  }
  setMuted(m) { this.muted = m; if (this.ac) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ac.currentTime, 0.02); }
  close() { if (this.ac) { try { this.ac.close(); } catch (e) { /* already closed */ } this.ac = null; } }
  ok(key, gap) { if (!this.ac || this.muted) return false; const t = this.ac.currentTime; if (key && t - (this.last[key] || -9) < gap) return false; if (key) this.last[key] = t; return true; }

  tone(f, vol, dur, type, at, glide) {
    const ac = this.ac, t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(vol, dur, freq, q, type, at, glide) {
    const ac = this.ac, t = ac.currentTime + (at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noiseBuf; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t); if (glide) f.frequency.exponentialRampToValueAtTime(glide, t + dur); f.Q.value = q || 1;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  bell(f, vol, at) { this.tone(f, vol, 1.1, 'sine', at); this.tone(f * 3.01, vol * 0.28, 0.5, 'sine', at); this.tone(f * 5.4, vol * 0.12, 0.22, 'sine', at); }

  pick(type) { if (!this.ok()) return; const f = { heavy: 262, long: 392, glass: 659, feather: 880 }[type]; this.tone(f, 0.12, 0.16, 'triangle'); this.noise(0.05, 0.05, 3200, 2); }
  attach(type, placed) {
    if (!this.ok()) return;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], f = 392 * Math.pow(2, scale[Math.min(placed, 10)] / 12);
    this.bell(f, 0.16);
    if (type === 'heavy') { this.tone(98, 0.4, 0.28, 'sine', 0, 60); this.noise(0.12, 0.1, 300, 1); }
    if (type === 'long') { this.tone(1244, 0.07, 0.3); this.tone(1480, 0.05, 0.3, 'sine', 0.05); }
    if (type === 'glass') this.tone(2637, 0.06, 0.4);
    if (type === 'feather') this.noise(0.05, 0.16, 5200, 0.8);
  }
  reward(mult, bonus) { if (!this.ok()) return; if (bonus) { this.bell(784, 0.12, 0); this.bell(1175, 0.12, 0.08); } if (mult) { this.bell(587, 0.14, 0.02); this.bell(740, 0.14, 0.1); this.bell(880, 0.16, 0.18); } }
  creak(stress) { // stick-slip: a run of small wooden ticks, slower and lower as the load grows
    if (!this.ok('creak', 0.25)) return;
    const n = 3 + Math.round(stress * 7);
    for (let i = 0; i < n; i++) { const t = i * (0.026 + 0.012 * stress) + (i % 3) * 0.006; this.noise(0.1 + 0.28 * stress, 0.035, 900 - 420 * stress + (i % 4) * 60, 9, 'bandpass', t); }
    this.tone(210 - 90 * stress, 0.07 * stress, 0.32, 'sawtooth', 0, 150 - 60 * stress);
  }
  clink(kind, v) {
    if (!this.ok('clink', 0.07)) return;
    const vol = clamp(v * 0.022, 0.01, 0.16);
    if (kind === 'glass') { this.tone(2093 + Math.random() * 500, vol, 0.28); this.tone(3951, vol * 0.5, 0.16); }
    else this.tone(700 + Math.random() * 200, vol, 0.09, 'triangle');
  }
  shatter() { if (!this.ok('shatter', 0.04)) return; this.noise(0.34, 0.22, 5200, 0.7, 'highpass'); for (let i = 0; i < 6; i++) this.tone(2200 + Math.random() * 3600, 0.07, 0.12 + Math.random() * 0.3, 'sine', i * 0.028); }
  snap() { if (!this.ok('snap', 0.05)) return; this.noise(0.9, 0.05, 1700, 0.6); this.noise(0.5, 0.16, 520, 0.8, 'bandpass', 0.012); this.tone(150, 0.5, 0.2, 'triangle', 0, 55); for (let i = 1; i < 5; i++) this.noise(0.22, 0.03, 1100 - i * 130, 3, 'bandpass', 0.04 * i); }
  rustle(v) { if (this.ok('rustle', 0.06)) this.noise(clamp(v * 0.25, 0.03, 0.2), 0.16, 2400, 0.7, 'bandpass', 0, 900); }
  thud(v) { if (this.ok('thud', 0.05)) this.tone(110, clamp(v * 0.05, 0.05, 0.4), 0.18, 'sine', 0, 50); }
  topple() { if (!this.ok()) return; this.noise(0.3, 1.3, 160, 0.8, 'lowpass', 0, 700); this.tone(130, 0.22, 1.2, 'sawtooth', 0, 42); }
  crash() { if (!this.ok()) return; this.tone(70, 0.9, 0.7, 'sine', 0, 28); this.noise(0.8, 0.5, 700, 0.4, 'lowpass', 0, 120); for (let i = 0; i < 12; i++) { this.tone(1400 + Math.random() * 3200, 0.06, 0.25, 'sine', 0.05 + i * 0.05 + Math.random() * 0.04); } }
  bank() { if (!this.ok()) return; [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(f, 0.17, i * 0.085)); this.bell(2093, 0.1, 0.5); this.noise(0.1, 0.05, 4000, 3); }
  tension(x) { // 0..1, called a few times a second
    if (!this.ac) return; const t = this.ac.currentTime, v = clamp((x - 0.45) / 0.55, 0, 1);
    this.string.gain.setTargetAtTime(v * v * 0.11, t, 0.25); this.stringTone.frequency.setTargetAtTime(180 + 700 * v, t, 0.3); this.trem.frequency.setTargetAtTime(2.5 + 6 * v, t, 0.3);
  }
}
