// Interface. One root, five screens. Every screen is a column with an empty .space in it:
// the scene frames its subject inside that space, so controls and present never overlap.

const CSS = `
.gr{--cream:#fff3dc;--ink:#33213b;--soft:#46365a;--red:#a5262b;--green:#2c5639;font-family:'Nunito Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--ink);-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;overflow:hidden}
.gr *{box-sizing:border-box;margin:0}
.gr button,.gr input,.gr textarea{font:inherit;color:inherit;background:none;border:0;border-radius:0;padding:0;outline:none;-webkit-appearance:none;appearance:none}
.gr button{cursor:pointer;touch-action:manipulation}
.gr button:focus-visible,.gr input:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.gr-s{position:absolute;inset:0;display:flex;flex-direction:column;padding:calc(var(--t) + 8px) 24px calc(var(--b) + 8px);opacity:0;visibility:hidden;transition:opacity .28s ease,visibility 0s .28s;pointer-events:none}
.gr-s.on{opacity:1;visibility:visible;transition:opacity .42s ease .18s,visibility 0s}
.gr-s.on button,.gr-s.on input,.gr-s.on textarea,.gr-s.on .card{pointer-events:auto}
.gr:before{content:'';position:absolute;inset:0 0 auto;height:46%;background:linear-gradient(rgba(62,50,88,.86),rgba(62,50,88,.62) 45%,rgba(62,50,88,0));opacity:0;transition:opacity .6s ease}
.gr.near:before{opacity:1}
.gr-s>*{width:100%;max-width:440px;margin-left:auto;margin-right:auto;flex:none}
.gr .space{flex:1 1 0;min-height:0}
.gr h1,.gr h2{font-family:'DM Serif Display',Georgia,serif;font-weight:400;color:var(--cream);text-align:center;text-wrap:balance;letter-spacing:.002em}
.gr h1{font-size:clamp(29px,9.2vw,42px);line-height:1.08}
.gr h2{font-size:clamp(23px,7vw,31px);line-height:1.12}
.gr p{font-size:16px;line-height:1.4}
.gr .sub{color:var(--cream);text-align:center;margin-top:8px;text-wrap:balance}
.gr .bar{height:44px;display:flex;align-items:center;justify-content:space-between}
.gr .back{height:44px;padding:0 14px 0 0;color:var(--cream);font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px}
.gr .back svg{width:20px;height:20px}
.gr .btn{height:52px;border-radius:6px;font-weight:700;font-size:14px;letter-spacing:.07em;text-transform:uppercase;color:var(--cream);background:var(--red);transition:background .15s,transform .1s,opacity .2s}
.gr .btn.g{background:var(--green)}
.gr .btn:active{transform:translateY(2px);background:#84191f}
.gr .btn.g:active{background:#1e4029}
.gr .btn:disabled{opacity:.5;transform:none}
.gr .btn+.btn{margin-top:10px}
.gr .link{height:46px;font-weight:700;font-size:16px;color:var(--ink);display:flex;align-items:center;justify-content:center;gap:10px}
.gr .link span{font-weight:400;color:var(--soft)}
.gr .link:active{opacity:.6}
.gr .mute{position:absolute;right:14px;top:calc(var(--t) + 8px);width:44px;height:44px;display:grid;place-items:center;color:var(--cream);z-index:3;pointer-events:auto}
.gr .mute svg{width:22px;height:22px}
.gr .land h1{margin-top:36px}
.gr .land h1.said{font-size:clamp(25px,7.6vw,34px);line-height:1.14}
.gr .land .sub{min-height:24px}
.gr .share{height:44px;margin-top:0;color:var(--cream);font-weight:700;font-size:16px;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.gr .rows{margin-bottom:14px}
.gr .row{display:flex;align-items:center;height:50px}
.gr .row+.row{border-top:1px solid rgba(51,33,59,.16)}
.gr .row b{width:clamp(60px,19vw,74px);flex:none;font-size:14px;font-weight:400;color:var(--soft)}
.gr .opts{flex:1;display:flex;justify-content:space-between}
.gr .opt{flex:1;height:48px;font-size:15px;font-weight:400;position:relative;text-align:center;white-space:nowrap}
.gr .opt[aria-checked=true]{font-weight:700}
.gr .opt[aria-checked=true]:after{content:'';position:absolute;left:50%;bottom:7px;width:20px;height:2px;margin-left:-10px;background:var(--red)}
.gr .opt:active{opacity:.6}
.gr .sw{flex:1;height:48px;display:grid;place-items:center}
.gr .sw i{width:30px;height:30px;border-radius:50%;box-shadow:0 0 0 2px transparent;transition:box-shadow .15s,transform .15s}
.gr .sw[aria-checked=true] i{box-shadow:0 0 0 3px #b6b0d6,0 0 0 5px var(--ink)}
.gr .sw:active i{transform:scale(.9)}
.gr .note{position:relative;background:#fdf4e1;border-radius:4px;padding:14px 16px 24px}
.gr textarea{display:block;width:100%;height:104px;resize:none;font-family:'DM Serif Display',Georgia,serif;font-size:20px;line-height:26px;user-select:text;-webkit-user-select:text;touch-action:pan-y}
.gr textarea::placeholder,.gr input::placeholder{color:#776579;opacity:1}
.gr .count{position:absolute;right:14px;bottom:6px;font-size:13px;color:#6b5a70;font-variant-numeric:tabular-nums}
.gr .field{display:flex;align-items:center;height:50px;border-bottom:1px solid rgba(51,33,59,.28)}
.gr .field label,.gr .field b{width:56px;font-size:15px;font-weight:400;color:var(--soft);flex:none}
.gr .field input{flex:1;min-width:0;height:48px;font-size:17px;font-weight:700;user-select:text;-webkit-user-select:text;touch-action:manipulation}
.gr .field:focus-within{border-color:var(--ink)}
.gr .field input:focus-visible{outline:none}
.gr .who{flex:1;min-width:0;font-size:17px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gr .tog{height:48px;display:flex;align-items:center;gap:10px;font-size:15px;color:var(--ink)}
.gr .tog i{width:42px;height:24px;border-radius:12px;background:rgba(51,33,59,.30);position:relative;transition:background .18s}
.gr .tog i:after{content:'';position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff8ea;transition:transform .18s}
.gr .tog[aria-checked=true] i{background:var(--green)}
.gr .tog[aria-checked=true] i:after{transform:translateX(18px)}
.gr .err{overflow-wrap:anywhere;min-height:22px;font-size:15px;line-height:21px;font-weight:700;color:#7d1420;margin:6px 0 8px}
.gr .err button{font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:8px 2px;margin:-8px 0}
.gr .err:empty{min-height:14px;margin:0 0 4px}
.gr .to{text-align:center;overflow-wrap:anywhere;font-size:17px;font-weight:700;margin-bottom:14px;min-height:24px}
.gr .hits{position:absolute;inset:0;pointer-events:none;max-width:none!important}
.gr .hit{position:absolute;pointer-events:auto;border-radius:6px}
.gr .foryou{position:absolute;pointer-events:auto;display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .3s}
.gr .foryou.on{opacity:1}
.gr .foryou span{position:absolute;top:-22px;left:50%;transform:translateX(-50%);background:var(--cream);color:var(--red);font-weight:700;font-size:14px;line-height:28px;padding:0 12px;border-radius:4px;white-space:nowrap}
.gr .foryou span:after{content:'';position:absolute;left:50%;bottom:-5px;margin-left:-6px;border:6px solid transparent;border-top-color:var(--cream);border-bottom:0}
.gr .read .box{min-height:76px}
.gr .card{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;background:#fdf4e1;border-radius:3px;padding:34px 28px 28px;font-family:'DM Serif Display',Georgia,serif;color:#33213b;box-shadow:0 14px 34px rgba(52,34,74,.28);opacity:0;transform:translateY(46vh) scale(.42);transition:none}
.gr .card.up{opacity:1;transform:none;transition:transform .72s cubic-bezier(.2,.8,.25,1),opacity .22s ease}
.gr .card p{font-size:26px;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;min-height:0;overflow-y:auto;touch-action:pan-y}
.gr .card.m p{font-size:22px}.gr .card.l p{font-size:19px;line-height:1.36}
.gr .card cite{flex:none;font-style:normal;font-size:17px;margin-top:20px;color:#8b2a30}
.gr .late{opacity:0;transition:none}.gr .late.on{opacity:1;transition:opacity .4s ease .5s}
.gr .skip{position:absolute;left:0;right:0;margin:0 auto;bottom:calc(var(--b) + 8px);height:52px;width:120px;font-weight:700;font-size:16px;color:var(--ink);transition:opacity .2s}
.gr .fatal{align-items:center;justify-content:center;text-align:center}
.gr .fatal .btn{max-width:220px;margin-top:22px}
.gr.short .land h1{margin-top:6px;padding:0 30px;font-size:clamp(23px,7.4vw,30px)}.gr.short .land h1.said{font-size:clamp(20px,6.2vw,26px)}.gr.short h2{font-size:25px}.gr.short textarea{height:78px}.gr.short .row{height:46px}.gr.short .btn{height:48px}.gr.short .card{padding:22px 22px 18px}.gr.short .card cite{margin-top:14px}
.gr.mid .msg .sub{display:none}.gr.mid .card.l p{font-size:17px}
.gr.tiny .card.l p{font-size:15px}.gr.tiny .msg h2{display:none}.gr.tiny textarea{height:52px}.gr.tiny .opt,.gr.tiny .sw{height:40px}.gr.tiny .row{height:42px}
.gr.kbd .msg.on{overflow-y:auto;touch-action:pan-y;pointer-events:auto}
@media (prefers-reduced-motion:reduce){.gr *{transition-duration:.01s!important;transition-delay:0s!important}}
`;
const ICON = {
  back: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg>',
  sound: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3.5 8.5v5h3.2l4.3 3.6V4.9L6.7 8.5zM14.2 8.2a4 4 0 0 1 0 5.6M16.6 5.6a7.5 7.5 0 0 1 0 10.8"/></svg>',
  mute: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3.5 8.5v5h3.2l4.3 3.6V4.900L6.7 8.500zM14.500 8.700l4.600 4.600M19.100 8.700l-4.600 4.600"/></svg>'
};

function createView(ctx, on) {
  const root = ctx.createRoot({ className: 'gr', layer: 'content', input: 'passthrough' });
  const opt = (group, v, label) => `<button class="opt" role="radio" data-${group}="${v}">${label}</button>`;
  root.innerHTML = `<style>${CSS}</style>
  <button class="mute" data-act="mute"></button>
  <section class="gr-s land" data-s="land">
    <h1></h1><p class="sub" aria-live="polite"></p>
    <div class="space"></div>
    <button class="btn" data-act="direct">Send a gift</button>
    <button class="btn g" data-act="community">Leave a community gift</button>
    <button class="link" data-act="discover"></button>
    <button class="foryou" data-act="mail"><span></span></button>
  </section>
  <section class="gr-s make" data-s="make">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2>Create your gift</h2>
    <div class="space"></div>
    <div class="rows">
      <div class="row"><b id="gr-a">Shape</b><div class="opts" role="radiogroup" aria-labelledby="gr-a">${opt('shape', 'square', 'Square')}${opt('shape', 'rectangle', 'Wide')}${opt('shape', 'tall', 'Tall')}</div></div>
      <div class="row"><b id="gr-b">Colour</b><div class="opts" role="radiogroup" aria-labelledby="gr-b">${COLOURS.map(c => `<button class="sw" role="radio" data-colour="${c}" aria-label="${COLOUR_NAMES[c]}"><i style="background:${PAPER[c]}"></i></button>`).join('')}</div></div>
      <div class="row"><b id="gr-c">Pattern</b><div class="opts" role="radiogroup" aria-labelledby="gr-c">${opt('pattern', 'solid', 'Solid')}${opt('pattern', 'stripes', 'Stripes')}${opt('pattern', 'stars', 'Stars')}</div></div>
      <div class="row"><b id="gr-d">Ribbon</b><div class="opts" role="radiogroup" aria-labelledby="gr-d">${opt('ribbon', 'classic', 'Classic')}${opt('ribbon', 'cross', 'Cross')}${opt('ribbon', 'bow', 'Bow')}</div></div>
    </div>
    <button class="btn" data-act="continue">Continue</button>
  </section>
  <section class="gr-s msg" data-s="msg">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2>There’s something inside...</h2><p class="sub">Add a little message to your gift.</p>
    <div class="space"></div>
    <div class="note"><textarea maxlength="${MAX_MESSAGE}" aria-label="Your message" enterkeyhint="done"></textarea><span class="count"></span></div>
    <div class="field only-direct"><label for="gr-to">To</label><input id="gr-to" type="text" placeholder="@username" maxlength="41" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done"></div>
    <div class="field"><b>From</b><span class="who"></span><button class="tog" role="switch" data-act="anon">Anonymous<i></i></button></div>
    <div class="err" role="alert"></div>
    <button class="btn" data-act="wrap">Wrap it up</button>
  </section>
  <section class="gr-s send" data-s="send">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2></h2>
    <div class="space"></div>
    <p class="to"></p>
    <div class="err" role="alert"></div>
    <button class="btn" data-act="deliver"></button>
  </section>
  <section class="gr-s find" data-s="find">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2></h2><p class="sub" aria-live="polite"></p>
    <div class="space"></div>
    <button class="btn g" data-act="more">Show others</button>
    <div class="hits"></div>
  </section>
  <section class="gr-s open" data-s="open">
    <div class="space"></div>
    <button class="skip" data-act="skip">Skip</button>
  </section>
  <section class="gr-s read" data-s="read">
    <div class="space" style="flex:0 0 52px"></div>
    <div class="card" tabindex="-1"><p></p><cite></cite></div>
    <div class="space box"></div>
    <button class="btn late" data-act="done"></button>
  </section>
  <section class="gr-s fatal" data-s="fatal"><h2>The room didn’t load</h2><p class="sub">Check your connection and try again.</p><button class="btn" data-act="reload">Try again</button></section>`;

  const $ = (s, r = root) => r.querySelector(s), screens = {};
  for (const s of root.querySelectorAll('.gr-s')) screens[s.dataset.s] = s;
  let current = null;
  ctx.listen(root, 'click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    on.gesture();
    if (b.dataset.gift) return on.pick(b.dataset.gift);
    for (const k of ['shape', 'colour', 'pattern', 'ribbon']) if (b.dataset[k]) return on.style(k, b.dataset[k]);
    if (b.dataset.act) on.act(b.dataset.act);
  });
  const area = $('textarea'), to = $('#gr-to');
  ctx.listen(area, 'input', () => on.message(area.value));
  ctx.listen(to, 'input', () => on.to(to.value));
  ctx.listen(to, 'keydown', e => { if (e.key === 'Enter') to.blur(); });

  return {
    root, $, screens, area, to,
    get current() { return current; },
    show(name) {
      if (current === name) return; current = name;
      if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
      for (const k of Object.keys(screens)) { screens[k].classList.toggle('on', k === name); screens[k].toggleAttribute('inert', k !== name); }
      root.classList.toggle('near', !!name && name !== 'land' && name !== 'fatal');
      $('.mute').style.display = name === 'fatal' ? 'none' : '';
    },
    near(v) { root.classList.toggle('near', v); },
    space(name, sel = '.space') {
      let r = $(sel, screens[name]).getBoundingClientRect(); const b = root.getBoundingClientRect(), bar = r.height < 44 && $('.bar', screens[name]);
      if (bar) r = bar.getBoundingClientRect();          // keyboard open: the present waits beside Back
      return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
    },
    insets(a, height) {
      const free = height - (a.top || 0) - (a.bottom || 0);   // what the host really leaves us, keyboard included
      for (const [k, max] of [['short', 610], ['mid', 540], ['tiny', 480], ['kbd', 400]]) root.classList.toggle(k, free <= max);
      root.style.setProperty('--t', (a.top || 0) + 'px'); root.style.setProperty('--b', (a.bottom || 0) + 'px');
    },
    text(el, t) { if (el.textContent !== t) el.textContent = t; },
    mute(m) { const b = $('.mute'); b.innerHTML = m ? ICON.mute : ICON.sound; b.setAttribute('aria-label', m ? 'Turn sound on' : 'Turn sound off'); },
    style(s) { for (const k of ['shape', 'colour', 'pattern', 'ribbon']) for (const b of root.querySelectorAll(`[data-${k}]`)) b.setAttribute('aria-checked', String(b.dataset[k] === s[k])); }
  };
}
