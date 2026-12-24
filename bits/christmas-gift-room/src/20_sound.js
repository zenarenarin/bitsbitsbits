// Four small sounds, synthesised: paper, ribbon, a chime when a gift is sent, a reveal.
function createSound(ctx) {
  let ac = null, out = null, muted = false;
  try { muted = !!(ctx.storage && ctx.storage.get('muted')); } catch (e) { /* preference only */ }
  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .5; out.connect(ac.destination);
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      ctx.onDestroy(() => { try { ac.close(); } catch (e) { /* already closed */ } });
    } catch (e) { ac = null; }
  }
  let noiseBuf = null;
  function noise(at, len, f0, f1, q, gain) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i * .011) * Math.sin(i * .0037)); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + len * .18); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .4, len + .02);
  }
  function bell(at, freq, len, gain) {
    const t = ac.currentTime + at;
    for (const [m, a, l] of [[1, 1, 1], [2.76, .22, .45], [5.4, .07, .22]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + len * l);
      o.connect(g).connect(out); o.start(t); o.stop(t + len * l + .02);
    }
  }
  const play = fn => { if (ac && !muted && ac.state !== 'closed') { try { fn(); } catch (e) { /* silence is fine */ } } };
  return {
    unlock,
    paper: () => play(() => { noise(0, .13, 2400, 1500, .8, .16); noise(.05, .09, 3600, 2600, 1.2, .07); }),
    ribbon: () => play(() => noise(0, .30, 1800, 5200, 2.4, .10)),
    lid: () => play(() => { noise(0, .34, 700, 1500, .9, .16); }),
    chime: () => play(() => { bell(0, 1046.5, 1.5, .10); bell(.13, 1568, 1.8, .08); }),
    reveal: () => play(() => { bell(0, 523.25, 2.2, .09); bell(.11, 783.99, 2.2, .07); bell(.24, 1318.5, 2.4, .055); }),
    get muted() { return muted; },
    toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : .5; try { ctx.storage.set('muted', muted); } catch (e) { /* preference only */ } return muted; }
  };
}
