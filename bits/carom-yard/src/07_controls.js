// Left half: a stick that appears under the thumb. Right half: fire. Each finger is tracked on its own.
// The stick keeps tank steering: up/down drives, left/right rotates. Keyboard: arrows or WASD, space.
function makeControls(ctx, canvas, onFirstTouch) {
  const c = { stick: null, fireId: null, tapped: false, keys: new Set(), base: { x: 0, y: 0 }, radius: 54, fire: { x: 0, y: 0, r: 44 } };
  const at = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const stop = e => { if (e.cancelable) e.preventDefault(); };

  ctx.listen(canvas, 'pointerdown', e => {
    stop(e); onFirstTouch();
    const p = at(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    if (p.x < ctx.width / 2) {
      if (!c.stick) c.stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    } else if (c.fireId === null) { c.fireId = e.pointerId; c.tapped = true; }
  });
  ctx.listen(canvas, 'pointermove', e => {
    if (!c.stick || c.stick.id !== e.pointerId) return;
    stop(e);
    const p = at(e), s = c.stick; s.x = p.x; s.y = p.y;
    // Drag the base along once the thumb outruns it, so reversing direction is always immediate.
    const d = Math.hypot(s.x - s.ox, s.y - s.oy);
    if (d > c.radius) { s.ox += (s.x - s.ox) * (1 - c.radius / d); s.oy += (s.y - s.oy) * (1 - c.radius / d); }
  });
  const release = e => {
    if (c.stick && c.stick.id === e.pointerId) c.stick = null;
    if (c.fireId === e.pointerId) c.fireId = null;
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) ctx.listen(canvas, n, release);
  for (const n of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick']) ctx.listen(canvas, n, stop, { passive: false });

  const DRIVE = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space'];
  ctx.listen(window, 'keydown', e => { if (!DRIVE.includes(e.code)) return; stop(e); if (!e.repeat) { onFirstTouch(); c.keys.add(e.code); if (e.code === 'Space') c.tapped = true; } });
  ctx.listen(window, 'keyup', e => c.keys.delete(e.code));
  c.reset = () => { c.stick = null; c.fireId = null; c.tapped = false; c.keys.clear(); };
  ctx.listen(window, 'blur', c.reset);
  ctx.listen(document, 'visibilitychange', () => { if (document.hidden) c.reset(); });

  const shape = v => { const m = Math.abs(v), dead = 0.2; return m < dead ? 0 : Math.sign(v) * Math.min(1, (m - dead) / (0.85 - dead)); };
  const key = (...codes) => (codes.some(k => c.keys.has(k)) ? 1 : 0);
  // One read per frame. A tap shorter than a frame still fires; holding keeps firing at the cooldown.
  c.read = () => {
    let drive = key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS'), turn = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA');
    if (c.stick) { turn = shape((c.stick.x - c.stick.ox) / c.radius); drive = shape((c.stick.oy - c.stick.y) / c.radius); }
    const fire = c.tapped || c.fireId !== null || c.keys.has('Space');
    c.tapped = false;
    return { drive, turn, fire };
  };
  return c;
}
