// =====================================================================
// Procedural sound. A pond at dusk (water, insects, the odd drop), a
// generative song underneath (see MUSIC below), and a voice for each
// subject. Each subject keeps one pitch so the ear can help the eye
// remember; the song only ever moves between keys that contain those
// five pitches, so taps always land in tune.
// =====================================================================
function createAudio() {
  const A = { ok: false, muted: false };
  let ac, master, bus, wet, nb, amb, bedGain, nextDrop = 0, nextChirp = 0, duck = 1;
  // D major pentatonic, one pitch per subject
  const PITCH = { frog: 146.83, lily: 220.0, heron: 329.63, dragonfly: 493.88, firefly: 739.99 };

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
        bedGain = ac.createGain(); bedGain.gain.value = 0; bedGain.connect(bus);
        try { musicInit(); } catch (e) { M.off = true; } // the song is optional; the voices are not
        amb.gain.setTargetAtTime(0.5, ac.currentTime, 1.5); // sits under the song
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
  A.tick = function (dtMs) {
    if (!A.ok) return;
    const now = ac.currentTime;
    if (A.muted) { M.next = Math.max(M.next, now + 0.05); return; }
    duck = Math.min(1, duck + dtMs / 1400);
    bedGain.gain.setTargetAtTime(PHASE_GAIN[M.phase] * (0.55 + 0.45 * duck), now, 0.12);
    if (!M.off) { try { schedule(now); } catch (e) { M.off = true; } }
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

  // =====================================================================
  // MUSIC. A small generative band: soft pad, bass, a marimba-like arp,
  // a hummable lead with a tempo-synced echo, and light percussion.
  // The song is built from 8-bar sections. Each section draws a new chord
  // progression, a new two-bar hook (rhythm + melodic contour) and its
  // answer, new arp/bass/drum patterns and a lead timbre, and may move to
  // a related key (D, G or A major: all three hold the subjects' D
  // pentatonic). Within a section the hook repeats, re-fitted to each
  // chord, so it sticks; across sections everything turns over, so it
  // never loops. Tempo and density climb with the level. During the
  // demonstration the band drops to pad, bass and pulse so the subjects'
  // voices stay clear; on the player's turn it comes back in full.
  // =====================================================================
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const KEYS = [0, 5, -5];                       // D, G, A major around D3
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const PROGS = [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 2, 5], [1, 4, 0, 5], [0, 3, 5, 4], [5, 4, 3, 4], [0, 2, 3, 4], [3, 0, 4, 5], [0, 4, 3, 3]];
  const HOOKS = [
    'x..x..x.x.x.....x..x..x.x.......', 'x.x.x...x..x....x.x.x...x.x.x...',
    '..x.x.x.x...x.....x.x.x.x...x...', 'x...x.x...x.x...x...x.x...x.....',
    'x..x..x...x.x.x.x..x..x...x.....', 'x.xx..x.x.xx....x.xx..x.x...x...',
    'x.....x.x.x.x...x.....x.x.......', '..x..x..x.x.x...x..x..x.x.x.....',
  ];
  const ARPS = [[0, 1, 2, 3], [0, 2, 1, 2], [3, 2, 1, 2], [0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 3, 2], [0, 1, 3, 1, 2, 1, 3, 1]];
  const BASSES = ['R..R..R...R.F...', 'R...R.F.R...O.F.', 'R.....RR..R.F.R.', 'R..O..R..F..R.F.', 'R.R...R.R...F.O.', 'R..R..O.R..R..F.'];
  const KICKS = ['x.......x.......', 'x.....x...x.....', 'x...x...x...x...', 'x..x....x.x.....'];
  const LEADS = ['triangle', 'square', 'bell', 'sawtooth'];
  // how loud the band sits in each phase of the game
  const PHASE_GAIN = { intro: 0.85, watch: 0.42, play: 0.9, win: 1, miss: 0.5, over: 0.6 };
  const M = { bpm: 92, target: 92, step: 0, bar: 0, next: 0, sec: null, phase: 'intro', level: 1, fresh: false };
  let mBus, echo, echoFb, keyIx = 0;

  function musicInit() {
    mBus = ac.createGain(); mBus.gain.value = 1.7; mBus.connect(bedGain);
    // a tempo-synced echo for the lead: dotted eighth, darkened each repeat
    echo = ac.createDelay(1.5); echoFb = ac.createGain(); echoFb.gain.value = 0.32;
    const tone_ = ac.createBiquadFilter(); tone_.type = 'lowpass'; tone_.frequency.value = 2400;
    const echoOut = ac.createGain(); echoOut.gain.value = 0.45;
    echo.connect(tone_); tone_.connect(echoFb); echoFb.connect(echo); tone_.connect(echoOut); echoOut.connect(mBus);
    M.next = ac.currentTime + 0.1; M.step = 0; M.bar = 0;
    newSection(true);
  }
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const sd = () => 60 / M.bpm / 4;                // one sixteenth, seconds
  function degMidi(d, oct) {                      // scale degree -> MIDI in the current key
    const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7;
    return 50 + M.sec.key + 12 * (oct + o) + SCALE[i];
  }
  // a hook: a two-bar rhythm and a contour. The contour moves in gestures:
  // runs of steps in one direction, the odd leap answered by a step back,
  // at most one repeated note, so it sings rather than wanders.
  function makeHook() {
    const rh = pick(HOOKS), on = [], steps = [];
    for (let i = 0; i < 32; i++) if (rh[i] === 'x') on.push(i);
    let dir = Math.random() < 0.5 ? 1 : -1, back = 0, rep = false;
    for (let i = 0; i < on.length; i++) {
      let st;
      if (i === 0) st = 0;
      else if (back) { st = back; back = 0; }
      else {
        const r = Math.random();
        if (r < 0.16) { st = dir * pick([2, 3]); back = -dir; }
        else if (r < 0.3 && !rep) st = 0;
        else st = dir * (Math.random() < 0.78 ? 1 : 2);
        if (Math.random() < 0.28) dir = -dir;
      }
      rep = st === 0 && i > 0; steps.push(st);
    }
    return { on, steps };
  }
  const isTone = (d, r) => { const k = (((d - r) % 7) + 7) % 7; return k === 0 || k === 2 || k === 4; };
  // fit a hook to two bars of chords: strong beats land on chord tones,
  // nudged in the direction the line was already moving
  function realize(h, chords, start, cadence) {
    let d = start; const out = [];
    h.on.forEach((st, i) => {
      const step = h.steps[i]; d += step;
      if (d > 13) d -= 2 * (d - 13); if (d < 5) d += 2 * (5 - d);
      const c = chords[st >> 4];
      if (st % 8 === 0 && !isTone(d, c)) d += (step < 0 ? -1 : 1);
      if (d > 13 || d < 5) d = nearestTone(d, [c]);
      const nx = i + 1 < h.on.length ? h.on[i + 1] : 32;
      out.push({ st, d, len: nx - st });
    });
    if (cadence && out.length) { const l = out[out.length - 1]; l.d = nearestTone(l.d, [chords[1]]); l.len = Math.max(l.len, 6); }
    return out;
  }
  function nearestTone(d, chordRoots) {
    let best = d, bd = 99;
    for (const r of chordRoots) for (let o = -14; o <= 21; o += 7) for (const k of [0, 2, 4]) {
      const t = r + k + o; if (Math.abs(t - d) < bd) { bd = Math.abs(t - d); best = t; }
    }
    return best;
  }
  function newSection(first) {
    if (!first && Math.random() < 0.4) keyIx = (keyIx + 1 + Math.floor(Math.random() * 2)) % KEYS.length;
    const sec = {
      key: first ? 0 : KEYS[keyIx], prog: pick(PROGS), arp: pick(ARPS), bass: pick(BASSES), kick: pick(KICKS),
      lead: pick(LEADS), arpOct: Math.random() < 0.5 ? 0 : 1, hookA: makeHook(), hookB: makeHook(), notes: [],
      swing: Math.random() < 0.5 ? 0.14 : 0.04, leadRest: Math.random() < 0.25,
    };
    M.sec = sec;
    // the 8-bar melody: A, A (on new chords), A, then the answer B
    const ch = b => sec.prog[b % 4];
    let start = 7 + sec.prog[0] % 7 + pick([0, 2, 4]); if (start > 12) start -= 7;
    for (let p = 0; p < 4; p++) {
      const chords = [ch(p * 2), ch(p * 2 + 1)];
      const ph = realize(p === 3 ? sec.hookB : sec.hookA, chords, start, p === 3);
      ph.forEach(n => sec.notes.push({ st: p * 32 + n.st, d: n.d, len: n.len }));
    }
  }
  // how full the band is: grows with the level, thins while watching
  function layers() {
    const L = M.level, ph = M.phase;
    const watch = ph === 'watch' || ph === 'miss';
    return {
      pad: true,
      bass: ph !== 'over' || M.bar % 2 === 0,
      kick: ph !== 'over',
      hat: L >= 2 || ph === 'intro',
      shaker: L >= 6 && !watch,
      clap: L >= 9 && !watch && ph !== 'over',
      arp: !watch,
      arp16: L >= 7 && !watch,
      lead: !watch && (ph === 'play' || ph === 'intro' || ph === 'win' || ph === 'over') && !M.sec.leadRest,
      double: L >= 10 && !watch,
    };
  }
  function schedule(now) {
    if (M.next < now - 0.3) M.next = now + 0.05;   // after a stall, rejoin rather than catch up
    while (M.next < now + 0.16) {
      playStep(M.step % 16, M.bar, M.next);
      M.next += sd(); M.step++;
      if (M.step % 16 === 0) onBar();
    }
  }
  function onBar() {
    M.bar++;
    M.bpm += (M.target - M.bpm) * 0.5;
    if (Math.abs(M.target - M.bpm) < 0.3) M.bpm = M.target;
    echo.delayTime.setTargetAtTime(Math.min(1.4, sd() * 3), ac.currentTime, 0.1);
    if (M.bar % 8 === 0 || (M.fresh && M.bar % 2 === 0)) { M.fresh = false; M.bar = 0; newSection(false); }
  }
  function playStep(st, bar, t) {
    const sec = M.sec, Ly = layers(), s16 = sd();
    const tt = t + (st % 2 ? s16 * sec.swing : 0);
    const root = sec.prog[bar % 4];
    if (st === 0 && Ly.pad) padChord(root, t, s16 * 16);
    if (Ly.kick && sec.kick[st] === 'x') kick(t, M.phase === 'watch' ? 0.7 : 1);
    if (Ly.hat && st % 4 === 2) hat(tt, 0.012, 7800);
    if (Ly.shaker && st % 2 === 1) hat(tt, st % 4 === 3 ? 0.006 : 0.004, 5200);
    if (Ly.clap && (st === 4 || st === 12)) clap(t);
    const b = sec.bass[st];
    if (Ly.bass && b !== '.') {
      const d = root + (b === 'F' ? 4 : b === 'O' ? 7 : 0);
      bassNote(mtof(degMidi(d, -1)), tt, s16 * (b === 'R' ? 2.6 : 1.8));
    }
    if (Ly.arp && (Ly.arp16 || st % 2 === 0)) {
      const i = Ly.arp16 ? st : st / 2, k = sec.arp[i % sec.arp.length];
      const d = root + [0, 2, 4, 7][k];
      arpNote(mtof(degMidi(d, sec.arpOct)), tt, Ly.arp16 ? 0.02 : 0.028, (i % 4 === 0) ? 1 : 0.7);
    }
    // fills: a rising run in the last half-bar before a new section
    if (st >= 8 && Ly.arp && ((M.fresh && bar % 2 === 1) || bar % 8 === 7)) arpNote(mtof(degMidi(root + (st - 8), 2)), tt, 0.02, 1);
    if (Ly.lead) {
      const n = sec.notes.find(n => n.st === (bar % 8) * 16 + st);
      if (n) {
        const f = mtof(degMidi(n.d, 1)), dur = Math.min(0.7, n.len * s16 * 0.92);
        leadNote(f, tt, dur, sec.lead, 0.045);
        if (Ly.double) leadNote(f * 2, tt, dur * 0.8, 'triangle', 0.009);
      }
    }
  }
  // ---- the band's instruments (all scheduled at an absolute time) ----
  function vca(t, a, peak, d, dest) {
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest || mBus); return g;
  }
  function osc(type, f, t, end, dest, detune) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end); return o;
  }
  function kick(t, v) {
    const g = vca(t, 0.004, 0.1 * v, 0.2);
    const o = osc('sine', 130, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  }
  function hat(t, v, f) {
    const s = ac.createBufferSource(); s.buffer = nb;
    const fl = ac.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = f;
    const g = vca(t, 0.002, v, 0.045); s.connect(fl); fl.connect(g); s.start(t, Math.random()); s.stop(t + 0.08);
  }
  function clap(t) {
    const s = ac.createBufferSource(); s.buffer = nb;
    const fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1700; fl.Q.value = 1.4;
    const g = vca(t, 0.003, 0.03, 0.12); s.connect(fl); fl.connect(g);
    const r = ac.createGain(); r.gain.value = 0.5; g.connect(r); r.connect(wet);
    s.start(t, Math.random()); s.stop(t + 0.2);
  }
  function bassNote(f, t, d) {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2;
    fl.frequency.setValueAtTime(900, t); fl.frequency.exponentialRampToValueAtTime(220, t + d);
    const g = vca(t, 0.006, 0.05, d); fl.connect(g);
    osc('triangle', f, t, t + d + 0.05, fl); osc('sine', f, t, t + d + 0.05, g);
  }
  function arpNote(f, t, v, acc) {
    const g = vca(t, 0.003, v * acc, 0.32);
    osc('triangle', f, t, t + 0.4, g);
    const g2 = vca(t, 0.002, v * 0.35 * acc, 0.07); osc('sine', f * 4, t, t + 0.1, g2);
    const r = ac.createGain(); r.gain.value = 0.35; g.connect(r); r.connect(wet);
  }
  function padChord(rootDeg, t, len) {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 850; fl.Q.value = 0.5;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.014, t + Math.min(0.5, len * 0.3));
    g.gain.setTargetAtTime(0.0001, t + len * 0.85, len * 0.12);
    fl.connect(g); g.connect(mBus);
    const r = ac.createGain(); r.gain.value = 0.6; g.connect(r); r.connect(wet);
    for (const k of [0, 2, 4]) {
      const f = mtof(degMidi(rootDeg + k, 0));
      osc('sawtooth', f, t, t + len * 1.3, fl, -7); osc('sawtooth', f, t, t + len * 1.3, fl, 7);
    }
  }
  function leadNote(f, t, d, type, v) {
    const g = vca(t, 0.012, v, d);
    const e = ac.createGain(); e.gain.value = 0.6; g.connect(e); e.connect(echo);
    if (type === 'bell') {
      osc('sine', f, t, t + d + 0.1, g);
      const g2 = vca(t, 0.004, v * 0.4, d * 0.5); osc('sine', f * 3, t, t + d, g2);
      return;
    }
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 1.2;
    fl.frequency.setValueAtTime(type === 'triangle' ? 3200 : 2000, t);
    fl.frequency.exponentialRampToValueAtTime(type === 'triangle' ? 1600 : 900, t + d);
    fl.connect(g);
    const o = osc(type, f, t, t + d + 0.1, fl);
    if (d > 0.25) {                                // a little vibrato on held notes
      const lf = ac.createOscillator(), lg = ac.createGain(); lf.frequency.value = 5.5;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + d);
      lf.connect(lg); lg.connect(o.frequency); lf.start(t); lf.stop(t + d + 0.1);
    }
    if (type !== 'triangle') {
      const v2 = ac.createGain(); v2.gain.value = type === 'square' ? 0.55 : 0.45; // tame the brighter waves
      fl.disconnect(); fl.connect(v2); v2.connect(g);
    }
  }
  A._music = M; A._amb = () => amb; A._newSection = () => newSection(false); // for the offline render in dev/music.js
  // the director tells the band where the game is
  A.setPhase = function (phase, level) {
    const prev = M.phase;
    M.phase = phase; M.level = level || M.level;
    const lv = M.level;
    if (phase === 'intro') M.target = 92;
    else if (phase === 'over') M.target = 84;
    else M.target = Math.min(132, 96 + (lv - 1) * 3);
    // a won round turns the song over at the next phrase, with a run into it
    if (phase === 'win') M.fresh = true;
    if (phase === 'over' && prev !== 'over') M.fresh = true;
  };
  return A;
}
