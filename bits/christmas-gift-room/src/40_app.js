// The experience: which screen, which present, and what happens when something goes wrong.

window.plethoraBit = {
  meta: { title: 'The Christmas Gift Room', runtime: 'plethora-bit@2' },

  async init(ctx) {
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const raster = (key, width, height, draw) => { const s = ctx.visual.sprite.custom({ seed: key, width, height, maxSize: 512, maxDpr: 1, draw }); return { canvas: s.canvas(0, { key }), dispose: () => s.dispose() }; };
    const haptic = k => { try { ctx.platform.haptic(k); } catch (e) { /* optional */ } };
    const canvas = ctx.createCanvas({ layer: 'background', input: 'auto' });
    canvas.style.background = 'linear-gradient(#6b6082 0%,#857aa0 62%,#fbeed2 66%,#aaa5d2 74%)';
    const sound = createSound(ctx), store = createStore(ctx);
    let scene = null, dead = false, started = false, busy = false, loaded = false, loadFailed = false, page = 0, noticeAt = 0, lastRefresh = 0;
    let draft = null, opening = null, notice = null;
    const freshStyle = () => ({ shape: 'square', colour: 'red', pattern: 'solid', ribbon: 'classic' });
    const PER_PAGE = 9;

    const V = createView(ctx, {
      gesture() {
        sound.unlock();
        if (!started) { started = true; ctx.platform.start(); store.register().catch(() => { registerLater = true; }); }
      },
      act: name => { const f = acts[name]; if (f) f(); },
      style: setStyle, pick: pickCommunity,
      message(v) { draft.message = v; paintMessage(); },
      to(v) { if (v !== draft.to) { draft.to = v; draft.person = null; error('msg', ''); } paintMessage(); paintTag(); }
    });
    let registerLater = false;
    ctx.onDestroy(() => { dead = true; if (scene) scene.dispose(); });

    // ---- framing ---------------------------------------------------------------------------
    const shots = {
      land: { c: [0, 2.98, 0], w: 5.75, h: 7.5, pitch: .10, haze: 0, rect: () => V.space('land') },
      make: { c: [0, .66, STAGE[2]], w: 2.0, h: 1.92, pitch: .27, haze: .42, pool: 1, rect: () => V.space('make') },
      msg: { c: [0, .66, STAGE[2]], w: 2.0, h: 1.92, pitch: .27, haze: .42, pool: 1, rect: () => V.space('msg') },
      send: { c: [0, .66, STAGE[2]], w: 2.3, h: 2.2, pitch: .24, haze: .45, pool: 1, rect: () => V.space('send') },
      open: { c: [0, .72, STAGE[2]], w: 2.5, h: 2.7, pitch: .30, haze: .55, pool: 1, rect: () => V.space('open') },
      read: { c: [0, .52, STAGE[2]], w: 2.4, h: 1.75, pitch: .34, haze: .55, pool: 1, rect: () => V.space('read', '.box') }
    };
    const findShot = (cols, rows) => ({ c: [0, .5, STAGE[2]], w: 1.62 * Math.max(2, cols) - .1, h: 2.62 * Math.max(1, rows) * Math.sin(.62) + .95, pitch: .62, haze: .45, pool: 1, rect: () => V.space('find') });
    const bareShot = Object.assign({}, shots.land, { rect: () => V.space('find') });
    function go(name, shot, ms) { V.show(name); if (scene) scene.show(shot || shots[name], ms); }

    // ---- landing ---------------------------------------------------------------------------
    function paintLanding() {
      const L = V.screens.land, open = store.community().open.length, mail = store.waiting();
      const quiet = notice && (notice.keep || Date.now() - noticeAt < 7000);
      if (notice && !quiet) notice = null;
      V.text(V.$('h1', L), notice ? notice.text : 'A little something for someone.'); V.$('h1', L).classList.toggle('said', !!notice);
      const sub = V.$('.sub', L);
      if (notice && notice.share) {
        if (!sub.firstElementChild) sub.innerHTML = '<button class="share" data-act="share"></button>';
        V.text(sub.firstElementChild, `Let @${notice.share} know`);
      } else V.text(sub, notice ? '' : mail.length > 1 ? `There are ${mail.length} gifts here for you.` : mail.length ? 'There’s a gift here for you.' : 'Make a gift. Share a little joy.');
      const link = V.$('.link', L);
      const text = loadFailed && !loaded ? 'Gifts couldn’t load|Try again' : 'Discover gifts|' + (loaded && open ? `${open} waiting` : '');
      if (link.dataset.t !== text) { link.dataset.t = text; const [a, b] = text.split('|'); link.textContent = a; if (b) { const s = document.createElement('span'); s.textContent = b; link.append(s); } }
    }
    function paintMailLabel() {
      const el = V.$('.foryou'), show = V.current === 'land' && scene && scene.mail && !busy;
      el.classList.toggle('on', !!show); el.style.pointerEvents = show ? '' : 'none'; el.tabIndex = show ? 0 : -1;
      if (!show) return;
      const b = scene.screenBox(scene.mail.gift), w = Math.max(56, b.w), h = Math.max(56, b.h);
      el.style.cssText = `left:${b.x + b.w / 2 - w / 2}px;top:${b.y + b.h / 2 - h / 2}px;width:${w}px;height:${h}px`;
      V.text(V.$('span', el), 'For you');
    }
    function syncScene() {
      if (!scene) return;
      scene.syncPile(store.community().all);
      scene.setMail(store.waiting()[0] || null);
    }
    let refreshing = null;
    function refresh() {
      if (refreshing) return refreshing;
      lastRefresh = Date.now();
      refreshing = store.refresh().then(() => { loaded = true; loadFailed = false; }, () => { loadFailed = true; }).then(() => {
        refreshing = null; if (dead) return;
        if (registerLater) { registerLater = false; store.register().catch(() => { registerLater = true; }); }
        if (!busy) syncScene();
        if (V.current === 'land') paintLanding();
        if (V.current === 'find' && !busy) paintFind();
      });
      return refreshing;
    }
    function toLanding(ms) {
      page = 0; opening = null; V.$('.card').classList.remove('up');
      if (scene) { scene.removeHero(); scene.clearShelf(); scene.hurry = false; }
      syncScene(); scene.tuck(false); paintLanding(); go('land', null, ms); refresh();
    }
    const say = (text, extra) => { notice = Object.assign({ text }, extra); noticeAt = Date.now(); };

    // ---- making ----------------------------------------------------------------------------
    function begin(mode) {
      if (busy) return; notice = null;
      if (!draft || draft.mode !== mode) draft = { mode, id: store.newGiftId(), status: 'draft', style: draft ? draft.style : freshStyle(), message: draft ? draft.message : '', to: '', person: null, anonymous: !store.username(), tried: false };
      scene.makeHero(draft.style); sound.paper(); V.style(draft.style); go('make');
    }
    function setStyle(k, v) {
      if (!draft || draft.style[k] === v) return;
      draft.style = Object.assign({}, draft.style, { [k]: v }); V.style(draft.style); scene.restyle(draft.style, k);
      if (k === 'ribbon') sound.ribbon(); else sound.paper(); haptic('light'); ctx.platform.interact({ type: 'customise', part: k });
    }
    const direct = () => draft.mode === 'direct';
    function toMessage() {
      const S = V.screens.msg; V.area.value = draft.message; V.to.value = draft.to; V.area.placeholder = direct() ? 'Something only they will read' : 'A wish for whoever finds this';
      V.$('.only-direct', S).style.display = direct() ? '' : 'none';
      error('msg', ''); paintMessage(); paintTag(); go('msg');
    }
    function paintMessage() {
      const S = V.screens.msg, name = store.username();
      V.text(V.$('.count', S), `${draft.message.length}/${MAX_MESSAGE}`);
      V.text(V.$('.who', S), draft.anonymous || !name ? 'Someone from Plethora' : '@' + name);
      const t = V.$('.tog', S); t.style.display = name ? '' : 'none'; t.setAttribute('aria-checked', String(draft.anonymous));
      V.$('.btn', S).disabled = busy || !cleanMessage(draft.message) || (direct() && !cleanName(draft.to));
    }
    function paintTag() { if (scene && scene.hero) scene.hero.setTag(direct() ? (cleanName(draft.to) ? '@' + (draft.person ? draft.person.name : cleanName(draft.to)) : 'for you') : 'for someone'); }
    function error(where, text, action, label) {
      const el = V.$('.err', V.screens[where]); el.textContent = text;
      if (action) { const b = document.createElement('button'); b.dataset.act = action; b.textContent = label; el.append(' ', b); }
    }
    async function wrapUp() {
      if (busy) return; error('msg', '');
      if (direct() && !draft.person) {
        const b = V.$('.btn', V.screens.msg), asked = draft; busy = true; b.disabled = true; V.text(b, 'Finding them');
        try { const p = await store.findPerson(draft.to); if (dead || draft !== asked) return; draft.person = p; draft.to = '@' + p.name; }
        catch (e) {
          if (dead) return; const who = '@' + cleanName(draft.to);
          if (e.code === 'self') error('msg', 'That’s you. Pick someone else to surprise.');
          else if (e.code === 'not-found') error('msg', `${who} hasn’t visited this room yet, so we can’t deliver it.`, 'invite', 'Invite them');
          else error('msg', 'We couldn’t look them up. Try again in a moment.');
          return;
        } finally { busy = false; V.text(b, 'Wrap it up'); if (!dead) paintMessage(); }
      }
      sound.ribbon(); haptic('light'); paintTag();
      const S = V.screens.send;
      V.text(V.$('h2', S), direct() ? 'Ready to make someone’s day?' : 'Leave a little joy for someone.');
      V.text(V.$('.to', S), direct() ? 'To @' + draft.person.name : ''); V.$('.to', S).style.display = direct() ? '' : 'none';
      V.text(V.$('.btn', S), direct() ? 'Send gift' : 'Place gift'); V.$('.btn', S).classList.toggle('g', !direct());
      error('send', ''); go('send');
    }
    async function deliver() {
      if (busy || !draft) return; busy = true;
      const S = V.screens.send, b = V.$('.btn', S), back = V.$('.back', S), d = draft; b.disabled = back.disabled = true; V.text(b, direct() ? 'Sending' : 'Placing'); error('send', '');
      try { await (direct() ? store.sendDirect(d, d.person, d.tried) : store.placeCommunity(d, d.tried)); }
      catch (e) {
        d.tried = true; busy = false; if (dead) return;
        b.disabled = back.disabled = false; V.text(b, 'Try again');
        error('send', 'That didn’t go through. Your gift is still here.'); haptic('warning'); return;
      }
      if (dead) return;
      const wasDirect = direct(); draft = null;
      haptic('success'); ctx.platform.interact({ type: wasDirect ? 'gift_sent' : 'gift_placed' }); ctx.platform.milestone(wasDirect ? 'gift_sent' : 'gift_placed');
      if (wasDirect) say('Your little something is on its way.', { keep: true, share: d.anonymous ? null : d.person.name });
      else say('Your gift is now part of the Christmas collection.');
      paintLanding(); V.show(null); scene.show(shots.land, wasDirect ? 1500 : 1700);   // the words wait for the gift to arrive
      await (wasDirect ? scene.heroAway() : scene.heroToPile(d.id)); sound.chime();
      b.disabled = back.disabled = false; busy = false; if (dead) return;
      noticeAt = Date.now(); syncScene(); paintLanding(); V.show('land');
    }

    // ---- discovering -------------------------------------------------------------------------
    async function toFind(message) {
      if (busy) return; notice = null;
      go('find', findShot(3, 3)); V.$('.hits').innerHTML = ''; scene.clearShelf(); V.$('[data-act=more]').style.display = 'none';
      if (!loaded || Date.now() - lastRefresh > 4000) {
        V.text(V.$('h2', V.screens.find), 'Someone left these.'); V.text(V.$('.sub', V.screens.find), 'Looking under the tree');
        await refresh(); if (dead || V.current !== 'find') return;
      }
      paintFind(message, true);
    }
    let shelfKey = '';
    function paintFind(message, force) {
      const S = V.screens.find, all = store.community(), open = all.open, more = V.$('[data-act=more]');
      const pages = Math.max(1, Math.ceil(open.length / PER_PAGE)); page %= pages;
      const now = open.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE), key = now.map(g => g.id).join();
      if (!force && key === shelfKey && !message) return;
      shelfKey = key;
      const mine = all.all.length - open.length;
      if (!loaded) { V.text(V.$('h2', S), 'We can’t reach the tree.'); V.text(V.$('.sub', S), 'Check your connection and try again.'); more.style.display = ''; V.text(more, 'Try again'); }
      else if (!open.length) {
        V.text(V.$('h2', S), mine ? 'Just yours, for now.' : 'Nothing to open yet.');
        V.text(V.$('.sub', S), message || (mine ? 'It’s waiting for someone else to find it.' : 'Be the first to leave something under the tree.'));
        more.style.display = mine ? 'none' : ''; V.text(more, 'Leave a community gift');
      } else {
        V.text(V.$('h2', S), 'Someone left these.'); V.text(V.$('.sub', S), message || 'Pick one. Once it’s opened, it’s yours alone.');
        more.style.display = pages > 1 ? '' : 'none'; V.text(more, 'Show others');
      }
      const { cols, rows } = scene.fillShelf(now); V.near(now.length > 0); scene.tuck(now.length > 0); scene.show(now.length ? findShot(cols, rows) : bareShot, now.length ? 500 : 800);
      V.$('.hits').innerHTML = now.map((g, i) => `<button class="hit" data-gift="${g.id}" aria-label="Open gift ${i + 1}: ${g.style.shape} box in ${COLOUR_NAMES[g.style.colour].toLowerCase()}"></button>`).join('');
    }
    function placeHits() {
      if (V.current !== 'find' || !scene.shelf.length) return;
      const els = V.$('.hits').children;
      scene.shelf.forEach((e, i) => { const b = scene.screenBox(e.gift), el = els[i], w = Math.max(56, b.w); if (el) el.style.cssText = `left:${b.x + (b.w - w) / 2}px;top:${b.y}px;width:${w}px;height:${b.h}px`; });   // slim presents still get a full fingertip
    }
    function more() {
      if (!loaded) { loadFailed = false; return toFind(); }
      if (!store.community().open.length) return begin('community');
      page++; sound.paper(); paintFind(null, true);
    }
    function pickCommunity(id) { const e = scene.shelf.find(x => x.id === id); if (e && !busy) unwrap({ id, kind: 'community' }, () => scene.shelfToStage(id), 'find'); }
    function openMail() { const g = store.waiting()[0]; if (g && !busy && scene.mail && scene.mail.id === g.id) unwrap(g, () => scene.mailToStage(), 'land'); }

    async function unwrap(gift, move, origin) {
      busy = true; notice = null; const me = opening = { gift, origin, skip: false };
      const skip = V.$('.skip'); skip.disabled = false; skip.style.opacity = 1;
      sound.paper(); haptic('light'); V.$('.hits').innerHTML = ''; go('open', null, 760);
      const asked = store.open(gift).then(r => ({ r }), e => ({ e }));
      const moved = move();
      const [{ r, e }] = await Promise.all([asked, moved]);
      if (dead) return;
      if (e) {
        busy = false; scene.hurry = false; haptic('warning'); scene.removeHero();
        if (origin === 'land') { say(e.code === 'taken' ? 'That one’s already open.' : 'We couldn’t open it just now.'); return toLanding(); }
        loaded = loaded && e.code === 'taken';
        go('find', findShot(3, 3)); await refresh(); if (dead || V.current !== 'find') return;
        return paintFind(e.code === 'taken' ? 'Someone got to that one first. Try another.' : 'We couldn’t open that one. Try again.', true);
      }
      await scene.unwrap(() => { if (!me.skip) sound.ribbon(); }, () => { if (!me.skip) sound.lid(); });
      if (dead) return;
      skip.disabled = true; skip.style.opacity = 0; scene.hurry = false;
      const S = V.screens.read, card = V.$('.card', S), n = r.message.length + (r.message.match(/\n/g) || []).length * 26;
      card.className = 'card' + (n > 170 ? ' l' : n > 80 ? ' m' : '');
      V.text(V.$('p', card), r.message); V.text(V.$('cite', card), r.from ? '— @' + r.from : '— Someone from Plethora');
      const done = V.$('.btn', S); V.text(done, origin === 'find' ? 'Back to the gifts' : 'Back to the tree'); done.classList.remove('on');
      go('read', null, 720); void card.offsetWidth; card.classList.add('up'); done.classList.add('on');
      sound.reveal(); haptic('success'); card.focus({ preventScroll: true });
      ctx.platform.interact({ type: 'gift_opened' }); ctx.platform.milestone('gift_opened');
      busy = false;
      store.finish(gift).catch(err => ctx.platform.error({ stage: 'finish', message: String(err && err.code) }));
    }
    function doneReading() {
      const origin = opening && opening.origin; opening = null; V.$('.card').classList.remove('up'); scene.removeHero(); sound.paper();
      if (origin === 'find') toFind(); else toLanding();
    }

    const share = (title, text) => { try { ctx.share({ sceneId: 'gift-room', title, text, captureMode: 'none' }); } catch (e) { /* host without sharing */ } };
    const acts = {
      mute() { V.mute(sound.toggle()); },
      direct() { begin('direct'); }, community() { begin('community'); },
      discover() { if (loadFailed && !loaded) { loadFailed = false; V.$('.land .link').textContent = 'Discover gifts'; V.$('.land .link').dataset.t = ''; refresh(); } else { sound.paper(); toFind(); } },
      mail: openMail, more, skip() { if (opening) { opening.skip = true; scene.hurry = true; } }, done: doneReading,
      continue() { sound.paper(); toMessage(); }, wrap: wrapUp, deliver,
      anon() { draft.anonymous = !draft.anonymous; paintMessage(); haptic('light'); },
      share() { if (notice && notice.share) share('A gift is waiting', `@${notice.share}, there’s a little something for you in The Christmas Gift Room.`); },
      invite() { share('The Christmas Gift Room', `@${cleanName(draft.to)}, step into The Christmas Gift Room so I can leave a gift for you.`); },
      back() {
        if (busy) return; sound.paper();
        if (V.current === 'make' || V.current === 'find') toLanding();
        else if (V.current === 'msg') { if (scene.hero) scene.hero.setTag(null); go('make'); }
        else if (V.current === 'send') { paintMessage(); go('msg'); }
      },
      reload() { load(); }
    };

    // ---- start ---------------------------------------------------------------------------------
    const insets = () => V.insets(ctx.contentSafeArea ?? ctx.safeArea ?? { top: 0, bottom: 120 }, ctx.height);
    V.mute(sound.muted); insets(); paintLanding(); V.show('land');
    const fonts = Promise.allSettled([
      ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400' }), ctx.loadFont('Nunito Sans', 'nunito-sans', '1.0.0', { weight: '400' }), ctx.loadFont('Nunito Sans', 'nunito-sans', '1.0.0', { weight: '700' })
    ]);
    let ready = false, looping = false;
    async function load() {
      V.show('land'); let stage = 'library'; for (const b of V.screens.land.querySelectorAll('button')) b.disabled = true;
      try {
        const THREE = await ctx.importModule('three', '0.164.1'); if (dead) return;
        await fonts; if (dead) return;
        stage = 'renderer'; scene = createScene(THREE, canvas, { still, raster });
        scene.resize(ctx.width, ctx.height, ctx.nativeDpr || ctx.dpr); scene.syncPile([]); scene.show(shots.land);
        stage = 'first frame'; scene.frame(16);
      } catch (e) {
        ctx.platform.error({ stage, message: String(e && e.message || e) }); scene = null; V.show('fatal');
        if (!ready) { ready = true; ctx.markVisualReady('error'); ctx.platform.ready(); } return;
      }
      for (const b of V.screens.land.querySelectorAll('button')) b.disabled = false;
      if (!ready) { ready = true; ctx.markVisualReady('tree'); ctx.platform.ready(); }
      if (!looping) { looping = true; ctx.game.loop({ update(dt) { if (!scene || dead) return; scene.frame(dt); paintMailLabel(); placeHits(); } }); }
      refresh();
    }
    ctx.onResize(({ width, height, nativeDpr }) => { insets(); if (scene) scene.resize(width, height, nativeDpr); });
    // Tapping the presents themselves opens the collection too.
    ctx.input.on(canvas, 'tap', p => { if (V.current === 'land' && !busy && scene) { const r = V.space('land'); if (p.y > r.y + r.h * .72 && p.y < r.y + r.h) { V.root && sound.unlock(); acts.discover(); } } });
    ctx.interval(() => {
      if (dead || !scene) return;
      if (V.current === 'land') paintLanding();
      if (!busy && (V.current === 'land' || V.current === 'find') && Date.now() - lastRefresh > 30000) refresh();
    }, 2000);
    await load();
  }
};
