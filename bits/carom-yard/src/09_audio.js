// Small wooden clicks, synthesised. No music bed: hearing a shell bounce behind you is information.
function makeAudio(ctx) {
  let ac = null, lastClick = 0;
  const allowed = !!(ctx.capabilities && ctx.capabilities.audio), Ctor = window.AudioContext || window.webkitAudioContext;
  const knock = (freq, len, vol, type = 'triangle', to = freq * 0.5) => {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  };
  ctx.onDestroy(() => { if (ac) ac.close().catch(() => {}); });
  return {
    unlock() { if (!allowed || !Ctor) return; try { if (!ac) ac = new Ctor(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { ac = null; } },
    fire: seat => knock(seat ? 210 : 290, 0.11, 0.22),
    bounce: seat => { const n = performance.now(); if (n - lastClick < 28) return; lastClick = n; knock(seat ? 1150 : 1500, 0.035, 0.07, 'sine', 700); },
    pin: () => { knock(880, 0.09, 0.2, 'sine', 620); knock(1320, 0.05, 0.1, 'sine', 900); },
    boom: () => { knock(150, 0.4, 0.4, 'triangle', 38); knock(95, 0.3, 0.2, 'square', 30); },
    count: last => knock(last ? 740 : 494, 0.12, 0.14, 'sine', last ? 740 : 494)
  };
}
