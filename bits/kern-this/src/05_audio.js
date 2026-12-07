// ---------- SOUND: a restrained city ----------
// Wind, a distant electrical hum, occasional far traffic; a slow warm pad that
// grows as the city relights. Letters make soft mechanical sounds; correct
// spacing rings a warm tone; restoration powers up the street.
class CityAudio {
  constructor() { this.ac = null; this.muted = false; this.level = 0; this.ready = false; }
  start() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    let ac; try { ac = new AC(); } catch (e) { return; }
    this.ac = ac;
    const master = ac.createGain(); master.gain.value = this.muted ? 0 : 0.9;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    this.master = master;
    // shared space: a soft feedback delay
    const dl = ac.createDelay(1.2); dl.delayTime.value = 0.42; const fb = ac.createGain(); fb.gain.value = 0.32; const dlf = ac.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2200;
    dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(master);
    this.space = dl;
    // noise source
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // wind
    const wind = ac.createBufferSource(); wind.buffer = nb; wind.loop = true;
    const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.7;
    const wg = ac.createGain(); wg.gain.value = 0.05;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(wf.frequency);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.11; const lg2 = ac.createGain(); lg2.gain.value = 0.025; lfo2.connect(lg2); lg2.connect(wg.gain);
    wind.connect(wf); wf.connect(wg); wg.connect(master); wind.start(); lfo.start(); lfo2.start();
    // electrical hum
    const hum = ac.createGain(); hum.gain.value = 0.0;
    for (const [f, a] of [[50, 0.5], [100, 0.35], [150, 0.12]]) { const o = ac.createOscillator(); o.frequency.value = f; const g = ac.createGain(); g.gain.value = a; o.connect(g); g.connect(hum); o.start(); }
    hum.connect(master); this.hum = hum;
    // pad bus
    const pad = ac.createGain(); pad.gain.value = 0.0; const pf = ac.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900;
    pad.connect(pf); pf.connect(master); pf.connect(this.space);
    this.pad = pad; this.padFilter = pf;
    this.ready = true;
    this.nextChord = ac.currentTime + 0.5; this.chordIx = 0; this.nextCar = ac.currentTime + 4; this.nextBell = ac.currentTime + 6;
    this.setLevel(this.level);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ac.currentTime, 0.05); }
  suspend() { if (this.ac && this.ac.state === 'running') this.ac.suspend().catch(() => { }); }
  resume() { if (this.ac && this.ac.state === 'suspended') this.ac.resume().catch(() => { }); }
  setLevel(v) {
    this.level = v; if (!this.ready) return;
    const t = this.ac.currentTime;
    this.hum.gain.setTargetAtTime(0.006 + v * 0.012, t, 1.5);
    this.pad.gain.setTargetAtTime(0.035 + v * 0.06, t, 2.5);
    this.padFilter.frequency.setTargetAtTime(700 + v * 1600, t, 2.5);
  }
  // called every frame; schedules the slow score and the city's small noises
  tick() {
    if (!this.ready || this.ac.state !== 'running') return;
    const ac = this.ac, now = ac.currentTime;
    if (now > this.nextChord - 0.1) {
      // Dm9 – Bbmaj7 – Fmaj7(add9) – C6/9 over D pedal-ish; slow, warm
      const CH = [[50, 57, 62, 65, 69, 76], [46, 53, 58, 62, 65, 69], [41, 48, 57, 60, 64, 67], [48, 55, 59, 62, 64, 69]];
      const notes = CH[this.chordIx % CH.length]; this.chordIx++;
      const t0 = Math.max(now, this.nextChord), dur = 9;
      notes.forEach((n, k) => {
        if (k > 3 + Math.round(this.level * 2)) return;
        const o = ac.createOscillator(); o.type = k < 2 ? 'sine' : 'triangle';
        o.frequency.value = 440 * Math.pow(2, (n - 69) / 12) * (1 + (Math.random() - 0.5) * 0.003);
        const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(k < 2 ? 0.5 : 0.22, t0 + 2.6); g.gain.setTargetAtTime(0, t0 + dur - 2, 1.2);
        o.connect(g); g.connect(this.pad); o.start(t0); o.stop(t0 + dur + 4);
      });
      this.nextChord = t0 + dur - 1;
    }
    if (now > this.nextCar) { this.car(); this.nextCar = now + 7 + Math.random() * 12; }
    if (this.level > 0.25 && now > this.nextBell) { this.glass(); this.nextBell = now + 5 + Math.random() * 9 - this.level * 3; }
  }
  car() {
    const ac = this.ac, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(420, t + 2.2); f.frequency.linearRampToValueAtTime(120, t + 4.5);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 4.6);
    let node = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); const d = Math.random() < 0.5 ? -1 : 1; p.pan.setValueAtTime(-0.8 * d, t); p.pan.linearRampToValueAtTime(0.8 * d, t + 4.5); g.connect(p); node = p; }
    s.connect(f); f.connect(g); node.connect(this.master); s.start(t); s.stop(t + 4.8);
  }
  glass() {
    const ac = this.ac, t = ac.currentTime, sc = [62, 65, 69, 72, 74, 77, 81];
    const n = sc[Math.floor(Math.random() * sc.length)];
    this.tone(440 * Math.pow(2, (n - 69) / 12), 0.018, 2.4, 'sine', t, true);
  }
  tone(freq, vol, dur, type, t, wet) {
    if (!this.ready) return;
    const ac = this.ac; t = t || ac.currentTime;
    const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); if (wet) g.connect(this.space); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(vol, dur, ftype, freq, q, t) {
    if (!this.ready) return;
    const ac = this.ac; t = t || ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  select() { this.noise(0.12, 0.03, 'highpass', 2400, 0.8); this.tone(1320, 0.03, 0.06, 'square'); }
  slide(gap) { this.noise(0.05, 0.035, 'bandpass', 900 + gap * 25, 4); this.tone(180 + gap * 6, 0.012, 0.03, 'triangle'); }
  stop() { this.noise(0.18, 0.08, 'lowpass', 300, 1); this.tone(70, 0.05, 0.1, 'sine'); }
  buzz(d) {
    if (!this.ready) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t);
    const dur = d || 0.25;
    for (let k = 0; k < 6; k++) g.gain.setValueAtTime(Math.random() < 0.6 ? 0.03 : 0, t + k * dur / 6);
    g.gain.setValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  check() { const t = this.ac && this.ac.currentTime; this.tone(660, 0.02, 0.08, 'triangle', t); this.tone(880, 0.02, 0.08, 'triangle', t + 0.09); }
  correct(tier) {
    if (!this.ready) return;
    const t = this.ac.currentTime, base = tier === 'excellent' ? 72 : tier === 'very close' ? 69 : 67;
    [0, 4, 7, 12].forEach((iv, k) => this.tone(440 * Math.pow(2, (base + iv - 69) / 12), 0.05, 1.8, 'sine', t + k * 0.06, true));
    this.buzz(0.2);
  }
  wrong(loose) {
    if (!this.ready) return;
    const t = this.ac.currentTime;
    this.tone(loose ? 196 : 233, 0.04, 0.25, 'triangle', t); this.tone(loose ? 174 : 262, 0.035, 0.3, 'triangle', t + 0.13);
  }
  powerUp() {
    if (!this.ready) return;
    const ac = this.ac, t = ac.currentTime;
    // relays clacking in, then a rising electrical swell and a warm chord
    for (let k = 0; k < 5; k++) this.noise(0.16, 0.05, 'bandpass', 600 + k * 300, 3, t + k * 0.11);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(40, t + 0.4); o.frequency.exponentialRampToValueAtTime(120, t + 1.8);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(200, t); f.frequency.linearRampToValueAtTime(1400, t + 1.8);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t + 0.4); g.gain.linearRampToValueAtTime(0.05, t + 1.4); g.gain.linearRampToValueAtTime(0, t + 2.4);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t + 0.4); o.stop(t + 2.5);
    [50, 57, 62, 66, 69, 74, 78].forEach((n, k) => this.tone(440 * Math.pow(2, (n - 69) / 12), k < 3 ? 0.06 : 0.035, 4.5, k < 3 ? 'sine' : 'triangle', t + 1.2 + k * 0.09, true));
  }
  tap() { this.tone(520, 0.025, 0.08, 'triangle'); }
}
