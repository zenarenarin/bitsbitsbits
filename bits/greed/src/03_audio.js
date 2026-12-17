// =====================================================================
// Procedural sound: underwater bed, creature breath and voice, treasure
// tones, attack cues, and the release of tension at the surface.
// =====================================================================
function createAudio(enabled) {
  const A = { ok: false, muted: false };
  let ac, master, wet, nb, bed = {}, breath, heart = 0;
  A.unlock = function () {
    if (!enabled) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.7;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
        master.connect(comp); comp.connect(ac.destination);
        // a long dark reverb: the abyss
        const len = Math.floor(ac.sampleRate * 3.2), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const conv = ac.createConvolver(); conv.buffer = ir;
        const wlp = ac.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 2400;
        wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(wlp); wlp.connect(master);
        nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        // bed: rumble + slow drone + distant movement
        const loopNoise = (type, f, q, g) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = ac.createGain(); gg.gain.value = g; s.connect(fl); fl.connect(gg); gg.connect(master); s.start(); return { gg, fl }; };
        bed.rumble = loopNoise('lowpass', 110, 0.7, 0.22);
        bed.hiss = loopNoise('bandpass', 900, 0.6, 0.012);
        const drone = ac.createOscillator(); drone.type = 'sine'; drone.frequency.value = 49;
        const drone2 = ac.createOscillator(); drone2.type = 'sine'; drone2.frequency.value = 73.4;
        bed.droneG = ac.createGain(); bed.droneG.gain.value = 0.05;
        drone.connect(bed.droneG); drone2.connect(bed.droneG); bed.droneG.connect(master); bed.droneG.connect(wet);
        drone.start(); drone2.start();
        // the creature's breathing: filtered noise, swelling slowly
        breath = loopNoise('bandpass', 180, 1.4, 0.0);
        A.ok = true;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { A.ok = false; }
  };
  A.close = () => { try { if (ac) ac.close(); } catch (e) { } ac = null; A.ok = false; };
  A.setMuted = m => { A.muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ac.currentTime, 0.05); };
  const now = () => ac.currentTime;
  function out(node, dry, rev, pan) {
    let n = node;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
    const g = ac.createGain(); g.gain.value = dry; n.connect(g); g.connect(master);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r); r.connect(wet); }
  }
  function tone(f, dur, type, vol, f2, delay, rev, pan, attack) {
    if (!A.ok || vol < 0.002) return;
    const t = now() + (delay || 0);
    const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); out(g, 1, rev == null ? 0.4 : rev, pan); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, type, f, q, vol, f2, delay, rev, pan, attack) {
    if (!A.ok || vol < 0.002) return;
    const t = now() + (delay || 0);
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q || 1;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); out(g, 1, rev == null ? 0.3 : rev, pan); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // --- continuous layers, driven every frame ---------------------------------
  // depth 0..1, threat 0..1 (creature proximity/state), breathe 0..1 (awareness)
  A.update = function (dt, depth, threat, aware, tension) {
    if (!A.ok) return;
    const t = now();
    bed.rumble.gg.gain.setTargetAtTime(0.18 + depth * 0.18 + threat * 0.25, t, 0.4);
    bed.rumble.fl.frequency.setTargetAtTime(90 + threat * 90, t, 0.4);
    // the surroundings fall quiet as it notices you
    bed.hiss.gg.gain.setTargetAtTime(0.014 * (1 - aware * 0.8) * (1 - depth * 0.5), t, 0.6);
    bed.droneG.gain.setTargetAtTime(0.035 + depth * 0.05 + tension * 0.05, t, 0.8);
    const br = 0.5 + 0.5 * Math.sin(t * (0.9 + aware * 1.8));
    breath.gg.gain.setTargetAtTime(aware * (0.04 + threat * 0.08) * br, t, 0.15);
    breath.fl.frequency.setTargetAtTime(150 + threat * 120, t, 0.3);
    // a heartbeat-like thud when it is close
    if (threat > 0.45) {
      heart -= dt;
      if (heart <= 0) { heart = lerp(0.9, 0.42, (threat - 0.45) / 0.55); tone(52, 0.18, 'sine', 0.16 * threat, 38, 0, 0.1); tone(48, 0.16, 'sine', 0.1 * threat, 36, 0.16, 0.1); }
    }
    if (Math.random() < dt * 0.25 * (1 - depth)) tone(500 + Math.random() * 600, 0.08, 'sine', 0.012, 900 + Math.random() * 500, 0, 0.6, (Math.random() - 0.5)); // bubbles
    if (Math.random() < dt * 0.05) noise(2.4, 'bandpass', 120 + Math.random() * 80, 3, 0.03 + depth * 0.03, 60, 0, 0.8, (Math.random() - 0.5) * 1.6, 0.8); // distant movement
  };
  // --- events -------------------------------------------------------------------
  A.pearl = pan => { tone(1480, 0.18, 'sine', 0.08, 1500, 0, 0.5, pan); tone(2220, 0.12, 'sine', 0.035, 0, 0.015, 0.5, pan); };
  A.relic = pan => { [392, 587, 784].forEach((f, i) => tone(f, 0.9, 'triangle', 0.07 - i * 0.015, f * 0.995, i * 0.04, 0.7, pan)); tone(196, 0.5, 'sine', 0.06, 0, 0, 0.3, pan); };
  A.abyssal = pan => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 2.2, 'sine', 0.05, f * 1.003, i * 0.07, 0.9, pan, 0.05));
    tone(65, 1.6, 'sawtooth', 0.05, 45, 0.25, 0.6); noise(1.8, 'lowpass', 300, 1, 0.08, 80, 0.2, 0.7);
  };
  A.eyeOpen = () => { tone(55, 2.2, 'sawtooth', 0.05, 70, 0, 0.8, 0, 0.5); noise(2.0, 'lowpass', 220, 2, 0.05, 120, 0, 0.8, 0, 0.6); };
  A.awake = () => { tone(41, 2.8, 'sawtooth', 0.07, 58, 0, 0.9, 0, 0.6); tone(82, 2.6, 'sine', 0.05, 110, 0.2, 0.8, 0, 0.5); };
  A.hunting = () => {
    tone(36, 2.4, 'sawtooth', 0.14, 62, 0, 0.9, 0, 0.12);
    tone(73, 2.0, 'square', 0.03, 96, 0.08, 0.9, 0, 0.2);
    noise(2.2, 'lowpass', 400, 1, 0.16, 90, 0, 0.9, 0, 0.1);
  };
  A.lungeTele = () => { tone(38, 1.0, 'sine', 0.22, 64, 0, 0.3, 0, 0.3); tone(76, 0.9, 'sawtooth', 0.04, 128, 0, 0.4, 0, 0.35); };
  A.lungeGo = () => { noise(0.5, 'lowpass', 1600, 0.8, 0.25, 200, 0, 0.4); tone(60, 0.4, 'sine', 0.2, 30, 0, 0.2); };
  A.sweepTele = pan => { noise(1.1, 'bandpass', 300, 1.5, 0.09, 900, 0, 0.6, pan, 0.6); };
  A.sweepGo = pan => { noise(0.55, 'bandpass', 1200, 1.2, 0.22, 240, 0, 0.5, pan); };
  A.currentTele = pan => { noise(1.0, 'lowpass', 200, 1, 0.12, 900, 0, 0.6, pan, 0.6); };
  A.currentGo = pan => { noise(1.6, 'lowpass', 700, 0.8, 0.14, 300, 0, 0.6, pan, 0.2); };
  A.dodge = close => { noise(0.4, 'highpass', 2500, 0.7, close ? 0.08 : 0.04, 6000, 0, 0.6, 0, 0.15); if (close) { tone(1760, 0.6, 'sine', 0.035, 1750, 0.1, 0.9); tone(2637, 0.5, 'sine', 0.02, 0, 0.14, 0.9); } };
  A.hit = () => { tone(70, 0.4, 'sine', 0.28, 35, 0, 0.2); noise(0.3, 'lowpass', 900, 1, 0.25, 120, 0, 0.3); };
  A.sting = () => { tone(1900, 0.25, 'square', 0.03, 600, 0, 0.4); noise(0.2, 'highpass', 3000, 1, 0.05, 0, 0, 0.3); };
  A.blocked = () => { noise(0.7, 'lowpass', 500, 1, 0.3, 60, 0, 0.6); tone(45, 0.8, 'sine', 0.2, 30, 0, 0.4); };
  A.debris = pan => { noise(1.2, 'bandpass', 600, 2, 0.04, 200, 0, 0.6, pan, 0.4); };
  A.caught = () => {
    tone(48, 1.4, 'sawtooth', 0.3, 24, 0, 0.5); noise(0.9, 'lowpass', 1200, 0.7, 0.45, 60, 0, 0.6);
    if (master) { const t = now(); master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t + 0.5); master.gain.linearRampToValueAtTime(0.0, t + 0.9); master.gain.linearRampToValueAtTime(A.muted ? 0 : 0.7, t + 2.6); }
  };
  A.escaped = () => {
    noise(1.4, 'highpass', 600, 0.6, 0.12, 3000, 0, 0.5); // breaking the surface
    [261.6, 329.6, 392, 523.3].forEach((f, i) => tone(f, 3.2, 'sine', 0.06, f, 0.1 + i * 0.09, 0.9, 0, 0.3));
  };
  A.start = () => { noise(0.7, 'lowpass', 1400, 0.8, 0.08, 300, 0, 0.6); tone(220, 0.4, 'sine', 0.03, 180, 0, 0.6); };
  A.release = () => { tone(330, 0.5, 'triangle', 0.04, 440, 0, 0.6); noise(0.5, 'bandpass', 800, 1, 0.05, 2000, 0, 0.5); };
  return A;
}
