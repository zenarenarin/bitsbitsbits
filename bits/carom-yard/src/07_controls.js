// Left thumb: one fixed analog joystick. Right thumb: fire. Each finger is tracked on its own.
// Up drives forward, down reverses, left/right steers, diagonals do both at once; the further the
// thumb, the faster. The tank still moves only along its heading. Desktop: arrows or WASD, space.
function makeControls(ctx, canvas, onFirstTouch) {
  const c = { stick: null, fireId: null, tapped: false, keys: new Set(), base: { x: 0, y: 0 }, radius: 54, fire: { x: 0, y: 0, r: 44 } };
  const at = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const stop = e => { if (e.cancelable) e.preventDefault(); };

  ctx.listen(canvas, 'pointerdown', e => {
    stop(e); onFirstTouch();
    const p = at(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    if (p.x < ctx.width / 2) {
      // Generous catch area around the fixed base; a grab always counts from the base centre.
      if (!c.stick && Math.hypot(p.x - c.base.x, p.y - c.base.y) < c.radius * 2) c.stick = { id: e.pointerId, x: p.x, y: p.y };
    } else if (c.fireId === null) { c.fireId = e.pointerId; c.tapped = true; }
  });
  ctx.listen(canvas, 'pointermove', e => {
    if (!c.stick || c.stick.id !== e.pointerId) return;
    stop(e);
    const p = at(e); c.stick.x = p.x; c.stick.y = p.y;   // the finger may roam anywhere; the thumb clamps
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

  // Thumb offset from the base centre, clamped to the rim. This is what is drawn.
  c.thumb = () => {
    if (!c.stick) return { x: 0, y: 0 };
    const x = c.stick.x - c.base.x, y = c.stick.y - c.base.y, k = Math.min(1, c.radius / (Math.hypot(x, y) || 1));
    return { x: x * k, y: y * k };
  };
  // Analog: a small dead centre, then speed grows with distance. A diagonal gives full drive and full
  // steer together, and a few degrees around straight ahead stay straight.
  c.analog = () => {
    const t = c.thumb(), x = t.x / c.radius, y = -t.y / c.radius, d = Math.hypot(x, y), dead = 0.14;
    if (d < dead) return { drive: 0, turn: 0 };
    const power = Math.min(1, (d - dead) / (0.88 - dead)), top = Math.max(Math.abs(x), Math.abs(y));
    const axis = v => { const m = Math.abs(v) / top; return m < 0.14 ? 0 : Math.sign(v) * power * (m - 0.14) / 0.86; };
    return { drive: axis(y), turn: axis(x) };
  };
  const key = (...codes) => (codes.some(k => c.keys.has(k)) ? 1 : 0);
  // One read per frame. A tap shorter than a frame still fires; holding keeps firing at the cooldown.
  c.read = () => {
    let drive = key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS'), turn = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA');
    if (c.stick) ({ drive, turn } = c.analog());
    const fire = c.tapped || c.fireId !== null || c.keys.has('Space');
    c.tapped = false;
    return { drive, turn, fire };
  };
  return c;
}
