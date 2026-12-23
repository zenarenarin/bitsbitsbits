// Sound: a quiet music bed from the host, and small synthesised sounds of bells, wind and wood.
function makeAudio(ctx) {
  const cap = ctx.capabilities || {}, S = { muted: false, ac: null, out: null, wind: null, music: null, last: {} };
  let noise = null;
  const now = () => S.ac.currentTime, live = () => S.ac && !S.muted && S.ac.state === 'running';
  function unlock() {
    if (cap.audio && !S.ac) try {
      const AC = window.AudioContext || window.webkitAudioContext; S.ac = new AC();
      S.out = S.ac.createGain(); S.out.gain.value = S.muted ? 0 : 0.8; const c = S.ac.createDynamicsCompressor(); S.out.connect(c); c.connect(S.ac.destination);
      noise = S.ac.createBuffer(1, S.ac.sampleRate * 2, S.ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.04 * w) / 1.04; d[i] = w * 0.35 + b * 2.2; }
      const n = S.ac.createBufferSource(); n.buffer = noise; n.loop = true; const f = S.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.6; const g = S.ac.createGain(); g.gain.value = 0.02; n.connect(f); f.connect(g); g.connect(S.out); n.start(); S.wind = { f, g };
    } catch (e) { S.ac = null; }
    if (S.ac && S.ac.state === 'suspended') { const p = S.ac.resume(); if (p && p.catch) p.catch(() => {}); }
    if (cap.backgroundMusic && !S.music) try {
      const p = ctx.music.unlock(); if (p && p.catch) p.catch(() => {});
      S.music = ctx.music.play({ preset: 'ambient', tempo: 58, volume: S.muted ? 0 : 0.26, fadeInMs: 2600, intensity: 0.25, density: 0.3, scale: 'dorian', root: 146.83, wave: 'sine', filterCutoff: 1800, drumGain: 0 });
    } catch (e) { S.music = null; }
  }
  const tone = (f, t, dur, vol, type, to) => { const o = S.ac.createOscillator(), g = S.ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(S.out); o.start(t); o.stop(t + dur + 0.05); };
  const bell = (f, t, dur, vol) => { tone(f, t, dur, vol); tone(f * 2.76, t, dur * 0.55, vol * 0.34); tone(f * 5.4, t, dur * 0.25, vol * 0.16); };
  const hiss = (t, dur, vol, f0, f1, q) => { const n = S.ac.createBufferSource(), f = S.ac.createBiquadFilter(), g = S.ac.createGain(); n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(f); f.connect(g); g.connect(S.out); n.start(t, Math.random()); n.stop(t + dur + 0.05); };
  const jingle = (t, n, vol) => { for (let i = 0; i < n; i++) { const f = 2600 + Math.random() * 1500; tone(f, t + i * 0.055 + Math.random() * 0.02, 0.16, vol, 'sine'); tone(f * 1.51, t + i * 0.055, 0.1, vol * 0.5, 'sine'); } };
  const every = (k, ms) => { const t = performance.now(); if (t - (S.last[k] == null ? -1e9 : S.last[k]) < ms) return false; S.last[k] = t; return true; };
  const PENT = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24], st = n => Math.pow(2, n / 12);
  const play = {
    pick() { bell(1174, now(), 0.35, 0.05); },
    draw(k) { if (every('draw', 85)) tone(587 * st(PENT[Math.floor(clamp(k, 0, 0.999) * PENT.length)]), now(), 0.12, 0.022, 'triangle'); },
    snap() { bell(880, now(), 0.8, 0.07); bell(1318, now() + 0.07, 0.9, 0.06); },
    notch(d) { tone(420 + d * 60, now(), 0.05, 0.06, 'square'); hiss(now(), 0.05, 0.1, 2400, 1600, 2); },
    warn() { if (every('warn', 500)) { tone(233, now(), 0.32, 0.075, 'triangle'); tone(220, now() + 0.14, 0.4, 0.075, 'triangle'); } },
    blocked() { if (every('block', 350)) tone(150, now(), 0.12, 0.08, 'triangle', 110); },
    erase() { hiss(now(), 0.16, 0.1, 1800, 500, 1); },
    dispatch() { bell(196, now(), 2.6, 0.15); bell(294, now() + 0.02, 1.8, 0.07); hiss(now(), 0.8, 0.22, 300, 1500, 0.8); },
    launch() { jingle(now(), 6, 0.022); hiss(now(), 0.5, 0.14, 500, 1800, 0.9); },
    trot(v) { if (every('trot', 270)) { jingle(now(), 2, 0.007 + 0.006 * v); tone(92, now(), 0.06, 0.05 * v, 'sine', 60); } },
    deliver(i) { const t = now(), k = [0, 4, 7, 11, 14, 16][Math.min(5, i)]; bell(659 * st(k), t, 1.3, 0.1); bell(988 * st(k), t + 0.09, 1.4, 0.07); hiss(t, 0.35, 0.05, 3000, 6000, 1); },
    near() { hiss(now(), 0.45, 0.24, 700, 2600, 1.4); bell(1760, now() + 0.08, 0.5, 0.05); },
    hold() { const t = now(); for (let i = 0; i < 7; i++) bell(784 * st(PENT[i]), t + i * 0.045, 1.5, 0.036); tone(98, t, 1.5, 0.06); },
    crash() { const t = now(); hiss(t, 0.5, 0.6, 900, 120, 0.7); tone(120, t, 0.5, 0.26, 'triangle', 42); jingle(t + 0.05, 12, 0.03); },
    tick() { tone(1050, now(), 0.04, 0.04, 'square'); },
    clear() { const t = now(); [0, 4, 7, 12, 16].forEach((n, i) => bell(392 * st(n), t + i * 0.085, 2, 0.07)); },
    end() { const t = now(); [0, -3, -7].forEach((n, i) => bell(293 * st(n), t + i * 0.5, 2.8, 0.1)); },
    best() { const t = now(); [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell(523 * st(n), t + 0.5 + i * 0.09, 1.8, 0.055)); }
  };
  return {
    unlock, get muted() { return S.muted; },
    play(name, x) { if (live()) try { play[name](x); } catch (e) { /* a missed sound never stops the game */ } },
    wind(v) { if (S.wind) { S.wind.g.gain.setTargetAtTime(0.02 + 0.085 * v, now(), 0.4); S.wind.f.frequency.setTargetAtTime(320 + 420 * v, now(), 0.5); } },
    mood(m) { if (S.music) try { const k = { plan: [0.25, 58], tense: [0.42, 64], flight: [0.62, 72], result: [0.18, 50], best: [0.5, 62] }[m]; S.music.setIntensity(k[0], { fadeMs: 900 }); S.music.setTempo(k[1]); } catch (e) { /* the bed simply stays as it is */ } },
    mute(v) { S.muted = v; if (S.out) S.out.gain.setTargetAtTime(v ? 0 : 0.8, now(), 0.05); if (S.music) try { S.music.setVolume(v ? 0 : 0.26, { fadeMs: 200 }); } catch (e) { /* host may be paused */ } },
    destroy() { if (S.ac) { const p = S.ac.close(); if (p && p.catch) p.catch(() => {}); S.ac = null; } }
  };
}
