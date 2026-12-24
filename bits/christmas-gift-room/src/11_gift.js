// A present: box, lid, ribbon, bow, and the little paper tag. Unit scale: about one box wide.

const BOX = {
  square: { w: .96, h: .74, d: .96, lid: .2 },
  rectangle: { w: 1.42, h: .5, d: .92, lid: .17 },
  tall: { w: .76, h: 1.16, d: .76, lid: .2 }
};
const giftHeight = shape => BOX[shape].h + BOX[shape].lid;

// `raster(key, w, h, draw)` gives back { canvas, dispose }: the host makes every canvas.
function createGiftKit(THREE, P, raster) {
  const cache = {};
  const geo = (key, make) => cache[key] || (cache[key] = make());
  const glowTex = (() => {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2), a = Math.max(0, 1 - r), i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
    const t = new THREE.DataTexture(data, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  })();
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#4d4379', transparent: true, opacity: .62, depthWrite: false });

  function build(style) {
    const group = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group(), wrap = new THREE.Group(), bowPivot = new THREE.Group();
    group.add(box); box.add(lid, wrap); lid.add(bowPivot);
    const bodyPaper = P.paper(PAPER[style.colour]), lidPaper = P.paper(PAPER[style.colour]), ribbon = P.solid(RIBBON_FOR[style.colour], { ribbon: true });
    bodyPaper.uniforms.uUnder.value = 1;
    const body = new THREE.Mesh(undefined, bodyPaper), top = new THREE.Mesh(undefined, lidPaper);
    const bands = new THREE.Mesh(undefined, ribbon), lidBands = new THREE.Mesh(undefined, ribbon), bow = new THREE.Mesh(undefined, ribbon);
    box.add(body); lid.add(top, lidBands); wrap.add(bands); bowPivot.add(bow);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat); shadow.position.y = .012; shadow.renderOrder = 1; group.add(shadow);

    const g = { group, box, lid, wrap, bow: bowPivot, bands, lidBands, style: null, ribbon, bodyPaper, lidPaper, tag: null, glow: null, shadow };
    const target = { colour: new THREE.Color(PAPER[style.colour]), ribbon: new THREE.Color(RIBBON_FOR[style.colour]), stripes: 0, stars: 0 };

    g.set = (next, instant) => {
      const old = g.style || {}; g.style = Object.assign({}, next);
      const b = BOX[next.shape], r = .028, bw = .15, over = .035;
      if (old.shape !== next.shape || old.ribbon !== next.ribbon) {
        const k = next.shape + next.ribbon;
        body.geometry = geo('body' + next.shape, () => P.softBox(b.w, b.h, b.d, r));
        top.geometry = geo('lid' + next.shape, () => P.softBox(b.w + over * 2, b.lid, b.d + over * 2, r));
        const none = next.ribbon === 'bow', cross = next.ribbon === 'cross';
        bands.visible = lidBands.visible = !none;
        if (!none) {
          const band = (h, dw) => {
            const list = [P.softBox(bw, h, b.d + dw, .008)];
            if (cross) list.push(P.softBox(b.w + dw, h, bw, .008));
            return P.merge(list);
          };
          bands.geometry = geo('bands' + k, () => band(b.h - .004, .022));
          lidBands.geometry = geo('lidbands' + k, () => band(b.lid + .012, over * 2 + .022));
        }
        bow.geometry = geo('bow' + next.ribbon, () => P.bow(next.ribbon));
        lid.position.y = b.h; bowPivot.position.y = b.lid; bodyPaper.uniforms.uHeight.value = b.h;
        const s = next.shape === 'tall' ? .86 : 1; bow.scale.setScalar(s);
        shadow.scale.set(b.w * 1.95, 1, b.d * 1.75); shadow.position.x = .16;
        if (g.tag) placeTag();
      }
      target.colour.set(PAPER[next.colour]); target.ribbon.set(RIBBON_FOR[next.colour]);
      target.stripes = next.pattern === 'stripes' ? 1 : 0; target.stars = next.pattern === 'stars' ? 1 : 0;
      if (instant) g.settle(1);
    };
    g.settle = k => {
      for (const m of [bodyPaper, lidPaper]) {
        m.uniforms.uColour.value.lerp(target.colour, k);
        m.uniforms.uStripes.value += (target.stripes - m.uniforms.uStripes.value) * k;
        m.uniforms.uStars.value += (target.stars - m.uniforms.uStars.value) * k;
      }
      ribbon.uniforms.uColour.value.lerp(target.ribbon, k);
    };

    // Haze belongs to the background: the present on stage stays crisp.
    const near = { value: 0 };
    g.clear = on => { for (const m of [bodyPaper, lidPaper, ribbon]) m.uniforms.uHaze = on ? near : P.haze; };

    // The tag hangs from the bow over the front left edge.
    function placeTag() {
      const b = BOX[g.style.shape];
      g.tag.position.set(-b.w * .5 - .0, b.h - .02, b.d * .5 + .075);
    }
    g.setTag = text => {
      if (!text) { if (g.tag) g.tag.visible = false; return; }
      if (!g.tag) {
        const t = new THREE.Texture(); t.anisotropy = 4;
        const holder = new THREE.Group(), swing = new THREE.Group();
        const m = new THREE.Mesh(new THREE.PlaneGeometry(.68, .34), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
        m.position.set(.33, -.1, 0); swing.rotation.z = -.16; swing.add(m); holder.add(swing); holder.userData = { t, art: null, text: null }; g.tag = holder; lid.parent.add(holder); placeTag();
      }
      const d = g.tag.userData; g.tag.visible = !d.art || !!d.art.canvas; if (d.text === text) return; d.text = text;
      const old = d.art; d.art = raster(text, 384, 192, q => {
        q.fillStyle = 'rgba(60,40,80,.28)'; tagPath(q, 7, 9); q.fill();
        q.fillStyle = '#fbf1dc'; tagPath(q, 0, 0); q.fill();
        q.fillStyle = '#8a7f97'; q.beginPath(); q.arc(42, 92, 9, 0, 7); q.fill();
        q.fillStyle = '#4a2a33'; q.textBaseline = 'middle'; let size = 52;
        do { q.font = `${size}px "DM Serif Display", Georgia, serif`; size -= 3; } while (q.measureText(text).width > 278 && size > 20);
        q.fillText(text, 72, 94, 282);
      });
      if (old) old.dispose();
      d.t.image = d.art.canvas; g.tag.visible = !!d.art.canvas; d.t.needsUpdate = !!d.art.canvas;
    };
    function tagPath(q, x, y) { q.beginPath(); q.moveTo(x + 48, y + 24); q.lineTo(x + 366, y + 24); q.lineTo(x + 366, y + 160); q.lineTo(x + 48, y + 160); q.lineTo(x + 12, y + 118); q.lineTo(x + 12, y + 66); q.closePath(); }

    // Light inside the box, only needed while one is being opened.
    g.addGlow = () => {
      if (g.glow) return;
      const b = BOX[g.style.shape], holder = new THREE.Group(), add = { map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
      const well = new THREE.Mesh(new THREE.PlaneGeometry(b.w - .07, b.d - .07).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe9ae' }));
      well.position.y = b.h + .004;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ color: '#ff9d3c', opacity: 0 }, add))); halo.position.y = b.h + .25; halo.scale.set(3.7, 3.1, 1); halo.renderOrder = 8;
      const core = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ color: '#ffcf78', opacity: 0 }, add))); core.position.y = b.h + .12; core.scale.set(b.w * 1.7, 1.0, 1); core.renderOrder = 9;
      holder.add(well, halo, core); box.add(holder); holder.visible = false;
      const soft = g.style.colour === 'cream' ? .5 : 1;    // pale paper needs less light to look lit
      g.glow = { holder, set(v) { holder.visible = v > 0; halo.material.opacity = .30 * soft * v; core.material.opacity = .42 * soft * v; } };
    };
    g.reset = () => {
      const b = BOX[g.style.shape];
      lid.position.set(0, b.h, 0); lid.rotation.set(0, 0, 0); lid.visible = true; lid.scale.setScalar(1);
      wrap.scale.set(1, 1, 1); wrap.visible = true; lidBands.scale.set(1, 1, 1); lidBands.visible = bands.visible;
      bowPivot.scale.set(1, 1, 1); bowPivot.rotation.set(0, 0, 0); bowPivot.position.set(0, b.lid, 0); bowPivot.visible = true;
      box.scale.set(1, 1, 1); box.rotation.set(0, 0, 0); box.position.set(0, 0, 0);
      if (g.glow) g.glow.set(0);
    };
    g.dispose = () => {
      group.removeFromParent(); for (const m of [bodyPaper, lidPaper, ribbon]) m.dispose();
      if (g.tag) { g.tag.userData.t.dispose(); if (g.tag.userData.art) g.tag.userData.art.dispose(); }
    };
    g.set(style, true);
    return g;
  }
  return { build, glowTex };
}
