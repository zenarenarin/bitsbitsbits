// =====================================================================
// Procedural sound: underwater bed, the predator's breath and voice,
// treasure tones, attack cues, the diver's own breathing and the muffling
// of a failing tank.
// =====================================================================
function createAudio(enabled) {
  const A = { ok: false, muted: false };
  let ac, master, muffle, wet, nb, bed = {}, breath, lungs, heart = 0;
  A.unlock = function () {
    if (!enabled) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = 0.7;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
        // a failing tank closes the world in: everything passes through this
        muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.5;
        master.connect(muffle); muffle.connect(comp); comp.connect(ac.destination);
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
        // the diver's own breathing: strained when the tank runs low
        lungs = loopNoise('bandpass', 700, 1.1, 0.0);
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
  // depth 0..1, threat 0..1 (predator proximity and intent), aware 0..1 (its attention),
  // tension 0/1 (an attack in progress), o2 0..1, playing: whether a run is live
  A.update = function (dt, depth, threat, aware, tension, o2, playing) {
    if (!A.ok) return;
    const t = now(), low = playing ? clamp((0.35 - o2) / 0.35, 0, 1) : 0;
    bed.rumble.gg.gain.setTargetAtTime(0.18 + depth * 0.18 + threat * 0.25, t, 0.4);
    bed.rumble.fl.frequency.setTargetAtTime(90 + threat * 90, t, 0.4);
    // the surroundings fall quiet as it notices you
    bed.hiss.gg.gain.setTargetAtTime(0.014 * (1 - aware * 0.8) * (1 - depth * 0.5), t, 0.6);
    bed.droneG.gain.setTargetAtTime(0.035 + depth * 0.05 + tension * 0.05, t, 0.8);
    const br = 0.5 + 0.5 * Math.sin(t * (0.9 + aware * 1.8));
    breath.gg.gain.setTargetAtTime(aware * (0.04 + threat * 0.08) * br, t, 0.15);
    breath.fl.frequency.setTargetAtTime(150 + threat * 120, t, 0.3);
    // the diver's breathing: quiet and slow, then short and rasping as the air runs out
    const rate = lerp(0.55, 1.6, low), lb = Math.max(0, Math.sin(t * TAU * rate));
    lungs.gg.gain.setTargetAtTime(playing ? (0.006 + low * 0.05) * lb * lb : 0, t, 0.06);
    lungs.fl.frequency.setTargetAtTime(lerp(700, 1100, low), t, 0.3);
    muffle.frequency.setTargetAtTime(lerp(18000, 900, Math.pow(low, 1.4)), t, 0.4);
    // a heartbeat-like thud when it is close
    if (threat > 0.45) {
      heart -= dt;
      if (heart <= 0) { heart = lerp(0.9, 0.42, (threat - 0.45) / 0.55); tone(52, 0.18, 'sine', 0.16 * threat, 38, 0, 0.1); tone(48, 0.16, 'sine', 0.1 * threat, 36, 0.16, 0.1); }
    }
    if (Math.random() < dt * 0.25 * (1 - depth) * (1 - low)) tone(500 + Math.random() * 600, 0.08, 'sine', 0.012, 900 + Math.random() * 500, 0, 0.6, (Math.random() - 0.5)); // bubbles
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
  A.dodge = close => { noise(0.4, 'highpass', 2500, 0.7, close ? 0.08 : 0.04, 6000, 0, 0.6, 0, 0.15); if (close) { tone(1760, 0.6, 'sine', 0.035, 1750, 0.1, 0.9); tone(2637, 0.5, 'sine', 0.02, 0, 0.14, 0.9); } };
  A.suctionTele = pan => { noise(1.0, 'lowpass', 200, 1, 0.12, 900, 0, 0.6, pan, 0.6); tone(44, 1.0, 'sine', 0.12, 58, 0, 0.5, pan, 0.4); };
  A.suctionGo = pan => { noise(1.6, 'lowpass', 700, 0.8, 0.16, 300, 0, 0.6, pan, 0.2); };
  A.settle = () => { noise(2.2, 'lowpass', 260, 1, 0.05, 90, 0, 0.9, 0, 0.6); };
  // a breath from an air pocket: a deep inhale, bubbles rushing past the helmet
  A.breath = (pan, big) => {
    noise(0.7, 'bandpass', 500, 1.4, big ? 0.16 : 0.12, 1400, 0, 0.3, pan, 0.25);
    for (let i = 0; i < 7; i++) tone(420 + Math.random() * 700, 0.09, 'sine', 0.03, 900 + Math.random() * 900, 0.05 + i * 0.05, 0.5, pan + (Math.random() - 0.5) * 0.4);
    tone(220, 0.9, 'sine', 0.035, 262, 0.25, 0.7, 0, 0.2);
  };
  A.gasp = () => { noise(0.35, 'bandpass', 900, 2, 0.12, 400, 0, 0.2, 0, 0.02); noise(0.3, 'bandpass', 800, 2, 0.09, 360, 0.5, 0.2, 0, 0.02); };
  A.disturb = pan => { noise(0.9, 'bandpass', 900, 1.5, 0.05, 400, 0, 0.6, pan, 0.2); };
  // deaths: an electric snap, the jaws, the last of the air
  A.zap = () => {
    tone(2400, 0.3, 'square', 0.05, 300, 0, 0.3); noise(0.25, 'highpass', 3500, 0.8, 0.14, 0, 0, 0.2);
    tone(110, 0.25, 'sawtooth', 0.08, 55, 0.02, 0.3);
    duck(0.25, 1.0);
  };
  A.caught = () => {
    tone(48, 1.4, 'sawtooth', 0.3, 24, 0, 0.5); noise(0.9, 'lowpass', 1200, 0.7, 0.45, 60, 0, 0.6);
    duck(0.5, 1.2);
  };
  A.drown = () => {
    for (let i = 0; i < 5; i++) tone(300 + Math.random() * 300, 0.12, 'sine', 0.025, 600, i * 0.18, 0.6);
    tone(60, 2.0, 'sine', 0.08, 40, 0.2, 0.8, 0, 0.6);
    duck(1.0, 1.4);
  };
  function duck(after, len) {
    if (!master) return;
    const t = now(); master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t + after);
    master.gain.linearRampToValueAtTime(0.0, t + after + 0.4);
    master.gain.linearRampToValueAtTime(A.muted ? 0 : 0.7, t + after + 0.4 + len);
  }
  // the cycle: letting go and kicking for the air, the haul made safe, a new pocket below
  A.escape = () => { noise(0.5, 'bandpass', 600, 1, 0.1, 1800, 0, 0.4, 0, 0.05); tone(196, 0.35, 'sine', 0.05, 330, 0, 0.5); };
  A.bank = big => {
    [392, 494, 587, 784].forEach((f, i) => tone(f, 0.9, 'triangle', 0.06 - i * 0.008, f, i * 0.07, 0.7));
    if (big) tone(98, 1.4, 'sine', 0.08, 98, 0.1, 0.8, 0, 0.1);
    noise(0.8, 'bandpass', 500, 1.2, 0.08, 1500, 0.05, 0.5, 0, 0.2);
  };
  A.checkpoint = () => { tone(147, 1.2, 'sine', 0.04, 110, 0, 0.9, 0, 0.3); noise(1.0, 'lowpass', 700, 1, 0.05, 200, 0, 0.7, 0, 0.3); };
  // an ordinary jellyfish: a sharp electric sting that leaves you dazed
  A.shock = pan => {
    tone(1800, 0.22, 'square', 0.045, 400, 0, 0.3, pan); noise(0.3, 'highpass', 3000, 0.8, 0.12, 0, 0, 0.2, pan);
    tone(90, 0.35, 'sawtooth', 0.06, 60, 0.03, 0.3);
    for (let i = 0; i < 4; i++) tone(2600 + Math.random() * 800, 0.05, 'square', 0.015, 1200, 0.06 + i * 0.07, 0.2, pan);
  };
  A.stealTele = pan => { noise(0.9, 'bandpass', 700, 2, 0.07, 1500, 0, 0.6, pan, 0.4); tone(330, 0.8, 'triangle', 0.02, 220, 0, 0.6, pan, 0.4); };
  A.stealGo = pan => { noise(0.25, 'bandpass', 1800, 1, 0.14, 500, 0, 0.3, pan); };
  A.stolen = pan => { [784, 659, 523, 392].forEach((f, i) => tone(f, 0.25, 'triangle', 0.05, f * 0.97, i * 0.06, 0.5, pan)); };
  A.turnBack = () => { tone(440, 0.18, 'sine', 0.05, 440, 0, 0.4); tone(440, 0.18, 'sine', 0.05, 440, 0.26, 0.4); };
  A.start = () => { noise(0.7, 'lowpass', 1400, 0.8, 0.08, 300, 0, 0.6); tone(220, 0.4, 'sine', 0.03, 180, 0, 0.6); };
  return A;
}
