// node dev/music.js out.wav [seconds] — renders the sound engine offline through a
// scripted run (intro, then rounds of watch / play / win at rising levels, a miss,
// game over) and writes a WAV, so the song can be heard and its levels checked.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2] || 'music.wav', secs = +(process.argv[3] || 90), mode = process.argv[4] || 'all';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setContent('<html><body></body></html>');
  const src = ['00_util.js', '04_audio.js'].map(f => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n');
  await p.addScriptTag({ content: src + '\nwindow.createAudio = createAudio;' });
  const res = await p.evaluate(async ([secs, mode]) => {
    const SR = 44100, off = new OfflineAudioContext(2, SR * secs, SR);
    window.AudioContext = function () { return off; };
    const A = createAudio(); A.unlock(); if (!A.ok) throw new Error("audio not ok");
    if (mode === "nomusic") A._music.off = true;
    if (mode === "noamb") A._amb().disconnect();
    // the script: [time, fn]
    const ids = ['frog', 'firefly', 'heron', 'dragonfly', 'lily'];
    const ev = [];
    let t = 9; ev.push([0, () => A.setPhase('intro', 1)]);
    ev.push([4, () => A.subject('lily')]);
    for (let level = 1; t < secs - 16; level++) {
      const lv = level === 1 ? 1 : level * 2 - 1;         // skip ahead so the climb is audible
      const n = Math.min(lv + 2, 9), sp = 1 + Math.min(0.8, lv * 0.05);
      ev.push([t, () => A.setPhase('watch', lv)]);
      let u = t + 1;
      for (let i = 0; i < n; i++) { const id = ids[(i * 3 + level) % 5]; ev.push([u, () => A.subject(id, 900)]); u += 1.1 / sp + 0.4; }
      ev.push([u, () => A.setPhase('play', lv)]);
      u += 0.4;
      for (let i = 0; i < n; i++) { const id = ids[(i * 3 + level) % 5]; ev.push([u, () => { A.subject(id, 600); A.confirm(i); }]); u += 0.7; }
      ev.push([u, () => { A.round(); A.setPhase('win', lv); }]);
      t = u + 1.7;
    }
    ev.push([t, () => A.setPhase('watch', 9)]);
    ev.push([t + 2, () => A.setPhase('play', 9)]);
    ev.push([t + 4, () => { A.wrong(); A.setPhase('miss', 9); }]);
    ev.push([t + 6.3, () => { A.over(true); A.setPhase('over', 9); }]);
    ev.sort((a, b) => a[0] - b[0]);
    const step = 0.04; let k = 0;
    for (let x = step; x < secs - 0.1; x += step) {
      off.suspend(x).then(() => {
        while (k < ev.length && ev[k][0] <= off.currentTime) ev[k++][1]();
        A.tick(step * 1000); off.resume();
      });
    }
    const buf = await off.startRendering();
    // stats + 16-bit WAV
    const L = buf.getChannelData(0), R = buf.getChannelData(1), N = buf.length;
    let peak = 0, sum = 0; const rmsBy = [];
    for (let i = 0; i < N; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); peak = Math.max(peak, v); sum += L[i] * L[i]; if (i % SR === SR - 1) { rmsBy.push(+Math.sqrt(sum / SR).toFixed(3)); sum = 0; } }
    const bytes = new Uint8Array(44 + N * 4), dv = new DataView(bytes.buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + N * 4, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true);
    dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, N * 4, true);
    for (let i = 0; i < N; i++) { dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { wav: btoa(bin), peak, rmsBy, events: ev.length };
  }, [secs, mode]);
  fs.writeFileSync(out, Buffer.from(res.wav, 'base64'));
  console.log('peak', res.peak.toFixed(3), 'events', res.events, 'errors', errs);
  console.log('rms per second', res.rmsBy.join(' '));
  await b.close();
})();
