// =====================================================================
// Procedural sound. A pond at dusk (water, insects, the odd drop), a
// sparse pentatonic thumb-piano bed, and a voice for each subject. Each
// subject keeps one pitch so the ear can help the eye remember.
// =====================================================================
function createAudio() {
  const A = { ok: false, muted: false };
  let ac, master, bus, wet, nb, amb, bedGain, nextNote = 0, nextDrop = 0, nextChirp = 0, duck = 1;
  // D major pentatonic, one pitch per subject
  const PITCH = { frog: 146.83, lily: 220.0, heron: 329.63, dragonfly: 493.88, firefly: 739.99 };
  const BED = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25];

  A.unlock = function () {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = A.muted ? 0 : 0.75;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
        master.connect(comp); comp.connect(ac.destination);
        bus = ac.createGain(); bus.connect(master);
        const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const conv = ac.createConvolver(); conv.buffer = ir;
        wet = ac.createGain(); wet.gain.value = 0.32; wet.connect(conv); conv.connect(master);
        nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const nd = nb.getChannelData(0); let last = 0;
        for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; nd[i] = w * 0.6 + last * 6; }
        // ambience: low water wash with a slow swell, and a faint insect shimmer
        amb = ac.createGain(); amb.gain.value = 0; amb.connect(master);
        const water = loopNoise('lowpass', 380, 0.7, 0.16, amb);
        const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.07; lfo.connect(lg); lg.connect(water.g.gain); lfo.start();
        const ins = loopNoise('bandpass', 6200, 9, 0.012, amb);
        const am = ac.createOscillator(), ag = ac.createGain(); am.frequency.value = 23; ag.gain.value = 0.01; am.connect(ag); ag.connect(ins.g.gain); am.start();
        bedGain = ac.createGain(); bedGain.gain.value = 0.55; bedGain.connect(bus);
        amb.gain.setTargetAtTime(1, ac.currentTime, 1.5);
        A.ok = true;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { A.ok = false; }
  };
  function loopNoise(type, f, q, gain, dest) {
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ac.createGain(); g.gain.value = gain;
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(0, Math.random());
    return { s, fl, g };
  }
  A.setMuted = function (m) {
    A.muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.75, ac.currentTime, 0.05);
  };
  A.close = function () { try { if (ac) ac.close(); } catch (e) { } };

  // ---- building blocks ----
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function out(node, dry, rev, pan, dest) {
    let n = node;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
    const g = ac.createGain(); g.gain.value = dry; n.connect(g); g.connect(dest || bus);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r); r.connect(wet); }
  }
  function tone(f, dur, o) {
    o = o || {};
    if (!A.ok) return;
    const t = ac.currentTime + (o.delay || 0);
    const osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.vib) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = o.vib; vg.gain.value = o.vibAmt || f * 0.02; v.connect(vg); vg.connect(osc.frequency); v.start(t); v.stop(t + dur + 0.1); }
    let n = osc;
    if (o.filter) { const fl = ac.createBiquadFilter(); fl.type = o.filter; fl.frequency.value = o.ff || 1200; fl.Q.value = o.fq || 1; osc.connect(fl); n = fl; }
    const g = ac.createGain(); env(g, t, o.a || 0.008, o.vol || 0.1, dur); n.connect(g);
    out(g, 1, o.rev === undefined ? 0.35 : o.rev, o.pan, o.dest);
    osc.start(t); osc.stop(t + (o.a || 0.008) + dur + 0.05);
  }
  function noise(dur, o) {
    if (!A.ok) return;
    const t = ac.currentTime + (o.delay || 0);
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f, t); fl.Q.value = o.q || 1;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const g = ac.createGain(); env(g, t, o.a || 0.006, o.vol || 0.05, dur);
    s.connect(fl); fl.connect(g); out(g, 1, o.rev === undefined ? 0.25 : o.rev, o.pan);
    if (o.am) { const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.value = o.am; mg.gain.value = (o.vol || 0.05) * 0.9; m.connect(mg); mg.connect(g.gain); m.start(t); m.stop(t + dur + 0.1); }
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  // a soft plucked bar: the subject's pitch, quietly under its voice
  function pluck(f, vol, delay, dest) {
    tone(f, 0.9, { type: 'sine', vol, delay, rev: 0.5, dest });
    tone(f * 2.76, 0.18, { type: 'sine', vol: vol * 0.25, delay, rev: 0.3, dest });
  }

  // ---- subject voices ----
  A.subject = function (id, arg) {
    if (!A.ok) return;
    duck = 0.35;
    const P = PITCH[id];
    if (id === 'frog') {
      // a short throaty "rrrup": a buzzy low note through a nasal formant, pulsed
      tone(P * 0.75, 0.26, { type: 'sawtooth', f2: P * 0.92, vol: 0.07, filter: 'bandpass', ff: 640, fq: 3, rev: 0.15, pan: -0.4 });
      noise(0.24, { f: 520, q: 4, vol: 0.035, am: 34, pan: -0.4 });
      pluck(P, 0.06, 0.02);
    } else if (id === 'splash') {
      noise(0.18, { type: 'bandpass', f: 1800, f2: 500, q: 1.2, vol: 0.06, rev: 0.4 });
      tone(380, 0.12, { f2: 900, vol: 0.03, glide: 0.08, rev: 0.4 });
    } else if (id === 'firefly') {
      const f = P * (arg ? 1.335 : 1);
      tone(f, 0.7, { vol: 0.05, rev: 0.6, pan: 0.05 });
      tone(f * 2.01, 0.35, { vol: 0.018, rev: 0.6 });
      tone(f * 3.98, 0.15, { vol: 0.008, rev: 0.6 });
    } else if (id === 'heron') {
      // a soft, hoarse two-note call
      tone(P * 1.6, 0.18, { type: 'triangle', f2: P * 1.25, vol: 0.05, filter: 'bandpass', ff: 900, fq: 2, vib: 32, vibAmt: 25, rev: 0.45, pan: 0.4 });
      tone(P * 1.45, 0.22, { type: 'triangle', f2: P * 1.1, vol: 0.04, filter: 'bandpass', ff: 820, fq: 2, vib: 30, vibAmt: 22, delay: 0.2, rev: 0.5, pan: 0.4 });
      pluck(P, 0.05, 0.05);
    } else if (id === 'dragonfly') {
      const d = clamp((arg || 900) / 1000, 0.3, 1.2);
      noise(d * 0.85, { f: 2600, q: 2.5, vol: 0.028, am: 42, a: 0.05, pan: -0.3 });
      noise(d * 0.6, { f: 900, q: 1.4, vol: 0.02, am: 42, a: 0.05, pan: -0.3 });
      pluck(P, 0.045, 0.02);
    } else if (id === 'lily') {
      tone(P * 1.4, 0.3, { f2: P * 2.2, glide: 0.2, vol: 0.05, rev: 0.5 });
      noise(0.5, { type: 'lowpass', f: 900, f2: 300, vol: 0.04, a: 0.05, rev: 0.5 });
      pluck(P, 0.06, 0.04);
    }
  };
  A.confirm = function (step) { if (A.ok) tone(1318.5 + step * 30, 0.08, { vol: 0.02, rev: 0.25, delay: 0.05 }); };
  A.wrong = function () {
    if (!A.ok) return;
    tone(155, 0.5, { type: 'triangle', vol: 0.08, f2: 120, rev: 0.4 });
    tone(164, 0.5, { type: 'triangle', vol: 0.06, f2: 126, rev: 0.4 });
    noise(0.35, { type: 'lowpass', f: 700, f2: 200, vol: 0.06, rev: 0.4 });
  };
  A.round = function () {
    if (!A.ok) return;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => pluck(f, 0.045, i * 0.09));
  };
  A.start = function () { if (A.ok) [293.66, 440, 587.33].forEach((f, i) => pluck(f, 0.05, i * 0.12)); };
  A.over = function (best) {
    if (!A.ok) return;
    const seq = best ? [440, 587.33, 739.99, 880, 1174.66] : [587.33, 493.88, 440, 369.99];
    seq.forEach((f, i) => pluck(f, 0.05, 0.1 + i * 0.16));
  };
  A.tap = function () { if (A.ok) tone(990, 0.05, { vol: 0.02, rev: 0.2 }); };

  // ---- the living pond: called every frame ----
  A.tick = function (dtMs, calm) {
    if (!A.ok || A.muted) return;
    const now = ac.currentTime;
    duck = Math.min(1, duck + dtMs / 2600);
    bedGain.gain.setTargetAtTime((calm ? 0.55 : 0.32) * duck, now, 0.2);
    if (now >= nextNote) {
      const f = BED[Math.floor(Math.random() * BED.length)] * (Math.random() < 0.3 ? 0.5 : 1);
      pluck(f, 0.02 + Math.random() * 0.015, 0, bedGain);
      if (Math.random() < 0.3) pluck(f * 1.5, 0.012, 0.35, bedGain);
      nextNote = now + 1.4 + Math.random() * 2.4;
    }
    if (now >= nextDrop) {
      const f = 700 + Math.random() * 900;
      tone(f, 0.09, { f2: f * 1.9, glide: 0.06, vol: 0.012 + Math.random() * 0.01, rev: 0.5, pan: Math.random() * 2 - 1 });
      nextDrop = now + 2.5 + Math.random() * 5;
    }
    if (now >= nextChirp) {
      const pan = Math.random() * 1.6 - 0.8, n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) tone(4300 + Math.random() * 200, 0.03, { vol: 0.005, delay: i * 0.07, rev: 0.3, pan });
      nextChirp = now + 3 + Math.random() * 6;
    }
  };
  return A;
}
