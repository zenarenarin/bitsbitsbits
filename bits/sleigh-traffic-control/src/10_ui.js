// The interface. One grid, two faces: a condensed one for words, a serif for figures. The controls stand on the painted snowbank.
const FACE = "'STC Label','Barlow Condensed','Arial Narrow',sans-serif", SERIF = "'STC Serif',Fraunces,Georgia,serif";
const CSS = `
.stc{--ivory:#f4ead6;--mist:#a9b6d4;--gold:#e8bb6c;--amber:#f0a856;--red:#ee7a5c;--slate:#40568f;--deep:#1b2750;--rest:#2f4275;--ink:#2a2146;position:absolute;inset:0;pointer-events:none;color:var(--ivory);font:400 13px/14px ${FACE};letter-spacing:.08em;text-transform:uppercase;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden}
.stc *{box-sizing:border-box}.stc button{font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit;background:none;border:0;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer}
.stc button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}.stc [hidden]{display:none!important}
.stc .num{font-family:${SERIF};letter-spacing:0}.stc .num em{font:400 .72em ${FACE};margin-right:.08em}.stc .num i{display:inline-block;width:.56em;text-align:center;font-style:normal}
.stc svg{display:block;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.stc .top{position:absolute;display:grid;grid-template:14px 38px 14px/1fr auto 1fr;row-gap:2px;color:var(--mist)}
.stc .top>*{white-space:nowrap}.stc .title{color:var(--ivory)}.stc .score{grid-area:2/1;font-size:36px;line-height:38px;color:var(--ivory);margin-left:-.04em}.stc .best{grid-area:3/1}.stc .best .num{font-size:14px;line-height:14px;color:var(--ivory)}
.stc .round{grid-area:1/3;text-align:right;padding-right:30px}.stc .mult{grid-area:2/3;text-align:right;font-size:28px;line-height:42px;transition:color .3s}.stc .mult.on{color:var(--gold)}
.stc .tries{grid-area:3/3;display:flex;justify-content:flex-end;align-items:flex-end;gap:5px}.stc .candle{width:4px;height:9px;border-radius:1px;background:var(--ivory);position:relative;margin-bottom:2px}.stc .candle:first-of-type{margin-left:2px}.stc .candle::before{content:'';position:absolute;left:0;top:-5px;width:4px;height:5px;border-radius:60% 60% 45% 45%;background:var(--gold)}.stc .candle.out{background:#5a6b98}.stc .candle.out::before{display:none}
.stc .clock{grid-area:2/2/4/3;text-align:center;display:grid;grid-template-rows:38px 14px;row-gap:2px}.stc .clock .num{font-size:28px;line-height:42px;color:var(--ivory)}.stc .clock.low .num{color:var(--amber)}
.stc .icon{width:44px;height:44px;display:grid;place-items:center}.stc .icon svg,.stc .tool svg{width:20px;height:20px}
.stc .mute{position:absolute;color:var(--mist)}
.stc .hint{position:absolute;text-align:center;font:italic 400 20px/25px ${SERIF};letter-spacing:0;text-transform:none;text-shadow:0 1px 6px rgba(24,32,70,.7);opacity:0;transition:opacity .5s;text-wrap:balance}.stc .hint.on{opacity:1}
.stc .panel{position:absolute;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;transition:opacity .25s}.stc .panel.off{opacity:0;visibility:hidden}
.stc .sel{display:flex;align-items:center;height:44px;gap:6px}
.stc .who{display:flex;align-items:center;gap:8px;flex:1 1 0;min-width:0;white-space:nowrap}.stc .who canvas{width:20px;height:20px;flex:none}.stc .who b{display:block;font-weight:400;font-size:17px;line-height:18px}.stc .who span{display:block;font-size:13px;line-height:15px;letter-spacing:.04em;color:var(--mist)}.stc .who span.bad{color:var(--red)}.stc .who span.late{color:var(--amber)}
.stc .delays{display:flex;position:relative}.stc .delays::before{content:'';position:absolute;inset:5px 0;border-radius:8px;background:var(--deep)}
.stc .delays button{position:relative;width:35px;height:44px;font-size:15px;letter-spacing:.03em;color:var(--mist)}.stc .delays button::before{content:'';position:absolute;inset:7px 2px;border-radius:6px;transition:background .12s}.stc .delays button span{position:relative}
.stc .delays button[aria-pressed=true]{color:var(--ink)}.stc .delays button[aria-pressed=true]::before{background:var(--ivory)}
.stc .clear{width:36px;color:var(--mist);margin-right:-9px}
.stc .act{display:flex;gap:8px;height:48px}
.stc .tool,.stc .plate{height:48px;border-radius:10px;background:var(--slate);transition:background .12s,transform .08s}
.stc .tool{width:48px;display:grid;place-items:center}
.stc .plate{flex:1;display:flex;align-items:center;justify-content:center;gap:12px;text-align:center}
.stc .plate b{display:block;font-weight:400;font-size:21px;line-height:21px;letter-spacing:.09em}.stc .plate span{display:block;font-size:13px;line-height:14px;letter-spacing:.05em;color:var(--mist)}
.stc .plate span::before{content:none}.stc .plate span[data-s]::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#6f9a78}.stc .plate span[data-s=caution]::before{background:#d9822b}.stc .plate span[data-s=danger]::before{background:#c2432f}
.stc .plate.main{background:var(--gold);color:var(--ink);box-shadow:inset 0 -3px 0 #c99750}.stc .plate.main span{color:#5a4350}
.stc .plate:disabled,.stc .plate.main:disabled{background:var(--rest);box-shadow:none;color:#cdd6ea;cursor:default}.stc .plate:disabled span{color:#a3b1d3}.stc .tool:disabled{background:var(--rest);color:#7285b4;cursor:default}
@media (hover:hover){.stc .tool:not(:disabled):hover,.stc .plate:not(.main):not(:disabled):hover{background:#4a629f}.stc .plate.main:not(:disabled):hover{background:#f0c67c}}
.stc .tool:not(:disabled):active,.stc .plate:not(:disabled):active{transform:translateY(2px);background:#34487d}.stc .plate.main:not(:disabled):active{background:#d3a357;box-shadow:none}
.stc .star svg{width:24px;height:24px;fill:var(--gold);stroke:none}.stc .star div{text-align:left}.stc .star:disabled svg{fill:#5a6b98}.stc .star.armed{background:var(--gold);color:var(--ink)}.stc .star.armed span{color:#5a4350}.stc .star.armed svg{fill:var(--ink)}
.stc .say{position:absolute;pointer-events:none;opacity:0;transition:opacity .2s;display:flex;flex-direction:column;justify-content:center;font-size:16px;line-height:20px;letter-spacing:.05em}.stc .say.on{opacity:1}.stc .say b{font-weight:400;font-size:27px;line-height:28px;letter-spacing:.07em;color:var(--gold);margin-bottom:4px}.stc .say.bad b{color:var(--red)}.stc .say span+span{color:var(--mist)}
.stc .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;opacity:0;transition:opacity .5s;background:linear-gradient(180deg,rgba(24,34,72,.72),rgba(28,40,80,.9) 30%,rgba(28,40,80,.9) 72%,rgba(28,40,80,.6))}.stc .end.on{opacity:1}
.stc .sheet{width:100%;max-width:348px;padding:0 24px;display:flex;flex-direction:column}
.stc .sheet h2{font:inherit;font-size:16px;line-height:18px;color:var(--gold);margin:0}.stc .sheet .big{font-size:68px;line-height:74px;margin-left:-.05em}.stc .sheet .was{font-size:15px;line-height:18px;color:var(--mist)}.stc .sheet .was.new{color:var(--gold)}
.stc dl{margin:20px 0 0;display:grid;grid-template-columns:1fr auto}.stc dt,.stc dd{margin:0;padding:7px 0;border-top:1px solid rgba(169,182,212,.2);font-size:15px;line-height:18px}.stc dt{color:var(--mist)}.stc dd{font-size:18px;text-align:right}
.stc .board{margin:14px 0 20px;min-height:60px;font-size:15px;line-height:20px;letter-spacing:.05em;color:var(--mist)}.stc .board div{display:flex;justify-content:space-between}.stc .board .me{color:var(--gold)}
.stc .sheet .plate{flex:none;width:100%}
.stc.small .sheet .big{font-size:52px;line-height:56px}.stc.small dl{margin-top:10px}.stc.small dt,.stc.small dd{padding:4px 0}.stc.small .board{margin:8px 0 12px}
@media (max-width:380px){.stc .delays button{width:32px}.stc .who{gap:6px}.stc .who canvas{width:17px;height:17px}.stc .who b{font-size:15px}.stc .who span{font-size:12px;letter-spacing:.02em}.stc .say{font-size:15px}}
`;
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-3"/></svg>', clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.500a8 8 0 010 11"/></svg>', mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 10l5 5M21 10l-5 5"/></svg>',
  star: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1l4 15 15 4-15 4-4 15-4-15-15-4 15-4z"/></svg>'
};

function makeUI(ctx, on) {
  const root = ctx.createRoot({ layer: 'overlay', input: 'passthrough' }); root.classList.add('stc');
  root.innerHTML = `<style>${CSS}</style>
<div class="top"><div class="title">Sleigh Traffic Control</div><div class="score num"></div><div class="best">Best <span class="num"></span></div>
<div class="clock" hidden><div class="num"></div><small></small></div><div class="round"></div><div class="mult num"></div><div class="tries"></div></div>
<button class="icon mute" aria-label="Sound"></button>
<div class="hint" aria-live="polite"></div>
<div class="panel plan"><div class="sel"><div class="who"><canvas width="66" height="66"></canvas><div><b></b><span></span></div></div><div class="delays" role="group" aria-label="Departure delay"></div><button class="icon clear" aria-label="Clear this route">${ICON.clear}</button></div>
<div class="act"><button class="tool preview" aria-label="Preview flight">${ICON.play}</button><button class="plate main go"><div><b></b><span></span></div></button><button class="tool undo" aria-label="Undo">${ICON.undo}</button></div></div>
<div class="panel fly off"><div class="act"><button class="plate star">${ICON.star}<div><b>North Star Hold</b><span></span></div></button></div></div>
<div class="say" aria-live="polite"><b></b><span></span><span></span></div>
<div class="end" hidden><div class="sheet"><h2>The last sleigh is in</h2><div class="big num"></div><div class="was"></div><dl></dl><div class="board"></div><button class="plate main again"><b>Play again</b></button></div></div>`;
  const $ = q => root.querySelector(q), E = { top: $('.top'), score: $('.score'), best: $('.best .num'), round: $('.round'), mult: $('.mult'), tries: $('.tries'), mute: $('.mute'), clock: $('.clock'), clockN: $('.clock .num'), clockL: $('.clock small'), hint: $('.hint'), say: $('.say'), plan: $('.plan'), fly: $('.fly'), whoC: $('.who canvas'), who: $('.who b'), info: $('.who span'), delays: $('.delays'), clear: $('.clear'), preview: $('.preview'), go: $('.go'), goB: $('.go b'), goS: $('.go span'), undo: $('.undo'), star: $('.star'), starS: $('.star span'), end: $('.end'), endH: $('.sheet h2'), big: $('.big'), was: $('.was'), dl: $('dl'), board: $('.board'), again: $('.again') };
  for (let d = 0; d <= MAX_DELAY; d++) { const b = document.createElement('button'), t = b.appendChild(document.createElement('span')); t.textContent = d ? '+' + d : 'Now'; b.setAttribute('aria-label', d ? `Depart ${d} seconds later` : 'Depart immediately'); E.delays.appendChild(b); ctx.listen(b, 'click', () => on.delay(d)); }
  for (const [k, f] of [['mute', 'mute'], ['clear', 'clear'], ['preview', 'preview'], ['go', 'dispatch'], ['undo', 'undo'], ['star', 'arm'], ['again', 'again']]) ctx.listen(E[k], 'click', () => on[f]());
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  // Figures sit in cells of one width, so a running score or clock never shifts.
  const num = (el, t) => { t = String(t); if (el._t === t) return; el._t = t; el.innerHTML = t.replace('×', '<em>x</em>').replace(/\d/g, d => `<i>${d}</i>`); el.setAttribute('aria-label', t); };
  let shownMark = null;
  return {
    E, root, set, num,
    layout(L) {
      root.classList.toggle('small', L.small); const px = (el, o) => { for (const k in o) el.style[k] = o[k] + 'px'; };
      px(E.top, { left: L.x, top: L.top, width: L.w }); px(E.mute, { left: L.x + L.w - 32, top: L.top - 15 }); px(E.hint, { left: L.x + 20, width: L.w - 40, top: L.hintY });
      for (const p of [E.plan, E.fly, E.say]) px(p, { left: L.x, width: L.w, bottom: L.bottom, height: 98 }); E.end.style.padding = `${L.safe.top + 8}px 0 ${L.safe.bottom + 4}px`;
    },
    hint(t) { if (t) E.hint.textContent = t; E.hint.classList.toggle('on', !!t); },
    hintAt(y) { E.hint.style.top = y + 'px'; },
    say(b, one, two, bad) { E.say.classList.toggle('on', !!b); if (!b) return; E.say.classList.toggle('bad', !!bad); const c = E.say.children; c[0].textContent = b; c[1].textContent = one; c[2].textContent = two || ''; },
    sound(m) { E.mute.innerHTML = m ? ICON.mute : ICON.sound; E.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); },
    tries(n) { if (E.tries._n === n) return; E.tries._n = n; E.tries.innerHTML = 'Tries' + [0, 1, 2].map(i => `<i class="candle ${i < n ? '' : 'out'}"></i>`).join(''); E.tries.setAttribute('aria-label', n + ' tries left'); },
    mark(m) { if (shownMark === m) return; shownMark = m; const g = E.whoC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 66, 66); drawMark(g, m, 33, 33, 27); },
    end(show) { if (show) { E.end.hidden = false; void E.end.offsetWidth; E.end.classList.add('on'); } else { E.end.classList.remove('on'); E.end.hidden = true; } }
  };
}
