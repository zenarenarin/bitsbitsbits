// =====================================================================
// Sound. A small three-voice chip band playing public-domain carols, plus
// effects tuned to the same key. Notes are queued a moment ahead from the
// game loop, so the music stops by itself whenever the loop is suspended.
// =====================================================================
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = n => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * Math.pow(2, (SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
// "E5:2" is E5 for two half-beats; "-" rests. bass: one root per bar.
function song(bpm, barSteps, lead, bass, style) {
  const steps = []; let at = 0;
  for (const tok of lead.trim().split(/\s+/)) { if (tok === '|') continue; const [n, d] = tok.split(':'), len = +(d || 2); if (n !== '-') steps[at] = [pitch(n), len]; at += len; }
  return { bpm, barSteps, lead: steps, len: at, bass: bass.trim().split(/\s+/).map(pitch), style };
}
const SONGS = {
  jingle: song(156, 8,
    'E5 E5 E5:4 | E5 E5 E5:4 | E5 G5 C5:3 D5:1 | E5:8 | F5 F5 F5:3 F5:1 | F5 E5 E5 E5:1 E5:1 | E5 D5 D5 E5 | D5:4 G5:4 |' +
    ' E5 E5 E5:4 | E5 E5 E5:4 | E5 G5 C5:3 D5:1 | E5:8 | F5 F5 F5:3 F5:1 | F5 E5 E5 E5:1 E5:1 | G5 G5 F5 D5 | C5:8',
    'C3 C3 C3 C3 F3 C3 D3 G2 C3 C3 C3 C3 F3 C3 G2 C3', 'bounce'),
  deck: song(150, 8,
    'G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 | C5 B4 C5:4 | G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 | C5 B4 C5:4 |' +
    ' D5:3 E5:1 F5 D5 | E5:3 F5:1 G5 D5 | E5:1 F#5:1 G5 A5:1 B5:1 C6 | B5 A5 G5:4 | G5:3 F5:1 E5 D5 | C5 D5 E5 C5 | A5:1 A5:1 A5:1 A5:1 G5:3 F5:1 | E5 D5 C5:4',
    'C3 A2 G2 C3 C3 A2 G2 C3 G2 C3 C3 G2 C3 A2 F2 C3', 'bounce'),
  bells: song(186, 6, // Carol of the Bells: the last life
    'Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | Bb5 A5:1 Bb5:1 G5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5 | D6 C6:1 D6:1 Bb5',
    'G2 F2 Eb3 D3 G2 F2 Eb3 D3', 'drive'),
  silent: song(92, 6, // Silent Night: the result screen
    'G4:3 A4:1 G4 | E4:6 | G4:3 A4:1 G4 | E4:6 | D5:4 D5 | B4:6 | C5:4 C5 | G4:6 | A4:4 A4 | C5:3 B4:1 A4 | G4:3 A4:1 G4 | E4:6',
    'C3 C3 C3 C3 G2 G2 C3 C3 F3 F3 C3 C3', 'soft')
};

function createAudio(allowed, musicLevel) {
  const A = { muted: false, song: null };
  let ac = null, master, bed, fx, noiseBuf, cur = null, step = 0, nextT = 0, lift = 0, dead = false;
  A.unlock = () => {
    if (!allowed || dead) return;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC();
        const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
        master = ac.createGain(); master.gain.value = A.muted ? 0 : 0.9; master.connect(comp);
        const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200; soft.connect(master);
        bed = ac.createGain(); bed.gain.value = musicLevel; bed.connect(soft);
        fx = ac.createGain(); fx.gain.value = 0.75; fx.connect(soft);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    } catch (e) { ac = null; }
  };
  A.setMuted = m => { A.muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.02); };
  A.setMusicLevel = v => { musicLevel = v; if (ac) bed.gain.setTargetAtTime(v, ac.currentTime, 0.1); };
  A.close = () => { dead = true; if (ac) { try { ac.close(); } catch (e) { /* already closed */ } ac = null; } };

  function tone(bus, f, t, dur, type, vol, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(bus, t, dur, type, f, vol, to) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // speed: 1 is the written tempo. Changing song starts it on the next step.
  A.play = (name, speed) => { if (cur !== SONGS[name]) { cur = SONGS[name] || null; step = 0; A.song = name; if (ac) nextT = Math.max(nextT, ac.currentTime + 0.05); } lift = speed || 1; };
  A.stop = () => { cur = null; A.song = null; };
  A.tick = () => {
    if (!ac || !cur || ac.state !== 'running') return;
    if (nextT < ac.currentTime - 0.05) nextT = ac.currentTime + 0.03;
    while (nextT < ac.currentTime + 0.14) {
      const s = cur, dt = 30 / (s.bpm * lift), i = step % s.len, bar = Math.floor(i / s.barSteps) % s.bass.length, k = i % s.barSteps, n = s.lead[i], root = s.bass[bar];
      if (n) {
        if (s.style === 'soft') { tone(bed, n[0], nextT, n[1] * dt * 0.95, 'triangle', 0.5); tone(bed, n[0] * 0.75, nextT, n[1] * dt * 0.95, 'triangle', 0.14); }
        else tone(bed, n[0], nextT, Math.min(n[1] * dt * 0.8, 0.5), 'square', 0.2);
      }
      if (s.style === 'soft') { if (k === 0) tone(bed, root, nextT, dt * s.barSteps * 0.9, 'triangle', 0.4); }
      else {
        if (k % 2 === 0) tone(bed, k % 4 === 0 || s.style === 'drive' ? root : root * 1.5, nextT, dt * 1.5, 'triangle', 0.55);
        hiss(bed, nextT, k % 2 ? 0.035 : 0.06, 'highpass', 7200, k % 2 ? 0.1 : 0.2);                    // sleigh bells
        if (s.style === 'drive' ? k === 0 : k % 4 === 2) hiss(bed, nextT, 0.09, 'bandpass', 1900, 0.28); // snare
      }
      nextT += dt; step++;
    }
  };

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const fxAt = fn => { if (ac && ac.state === 'running') fn(ac.currentTime + 0.002); };
  A.fx = {
    catchRed: streak => fxAt(t => { const f = 523.25 * Math.pow(2, SCALE[Math.min(streak - 1, 10)] / 12); tone(fx, f, t, 0.07, 'square', 0.22); tone(fx, f * 1.5, t + 0.055, 0.12, 'square', 0.2); }),
    catchBlue: () => fxAt(t => [783.99, 987.77, 1174.66].forEach((f, i) => tone(fx, f, t + i * 0.05, 0.11, 'square', 0.2))),
    catchGold: () => fxAt(t => { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { tone(fx, f, t + i * 0.06, 0.32, 'triangle', 0.42); tone(fx, f * 2, t + i * 0.06, 0.16, 'square', 0.05); }); hiss(fx, t, 0.3, 'highpass', 8000, 0.16); }),
    miss: () => fxAt(t => { hiss(fx, t, 0.26, 'lowpass', 1600, 0.8, 180); tone(fx, 233, t, 0.12, 'square', 0.2, 175); tone(fx, 165, t + 0.11, 0.26, 'square', 0.22, 98); }),
    wave: () => fxAt(t => [659.25, 783.99, 1046.5].forEach((f, i) => tone(fx, f, t + i * 0.09, 0.2, 'triangle', 0.4))),
    streak: () => fxAt(t => [1046.5, 1318.5, 1568, 1318.5, 1568].forEach((f, i) => tone(fx, f, t + i * 0.06, 0.1, 'square', 0.15))),
    over: () => fxAt(t => [523.25, 466.16, 392, 311.13, 261.63].forEach((f, i) => tone(fx, f, t + i * 0.15, i === 4 ? 0.6 : 0.2, 'square', 0.22))),
    best: () => fxAt(t => [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => { tone(fx, f, t + i * 0.1, i === 5 ? 0.6 : 0.14, 'square', 0.2); tone(fx, f / 2, t + i * 0.1, i === 5 ? 0.6 : 0.14, 'triangle', 0.4); })),
    tick: () => fxAt(t => tone(fx, 880, t, 0.05, 'square', 0.14))
  };
  return A;
}
