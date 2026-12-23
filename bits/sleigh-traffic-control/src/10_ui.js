// The interface: type and brass over the scene, no boxes. Two families: a condensed face for labels, a serif for figures.
const FACE = "'STC Label','Barlow Condensed','Arial Narrow',sans-serif", SERIF = "'STC Serif',Fraunces,Georgia,serif";
const CSS = `
.stc{position:absolute;inset:0;pointer-events:none;color:#eadfc8;font-family:${FACE};letter-spacing:.09em;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden}
.stc *{box-sizing:border-box}.stc button{font:inherit;letter-spacing:inherit;color:inherit;background:none;border:0;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer}
.stc button:focus-visible{outline:1.5px solid #f0d79a;outline-offset:3px}
.stc [hidden]{display:none!important}
.stc .num{font-family:${SERIF};letter-spacing:0;font-variant-numeric:lining-nums tabular-nums}
.stc .top{position:absolute;display:flex;justify-content:space-between;align-items:flex-start;text-shadow:0 1px 8px rgba(3,8,14,.9)}
.stc .title{font-size:12px;line-height:14px;color:#d9b36a;letter-spacing:.14em;white-space:nowrap}
.stc .score{font-size:32px;line-height:34px;color:#f6ecd6}
.stc .best{font-size:12px;line-height:14px;color:#a9b4b8}.stc .best .num{font-size:13px;color:#cbd0cd}
.stc .right{display:flex;flex-direction:column;align-items:flex-end}
.stc .round{font-size:12px;line-height:14px;color:#a9b4b8;display:flex;gap:8px;align-items:center}
.stc .mult{font-size:28px;line-height:34px;color:#7f8a8f;transition:color .3s}.stc .mult.on{color:#f0c877}
.stc .pips{display:flex;gap:5px;align-items:flex-end;height:16px}
.stc .pip{width:9px;height:9px;border:1px solid #b89a63;position:relative;opacity:.65;transition:all .25s}.stc .pip.in{background:#e9bd6b;opacity:1;box-shadow:0 0 8px rgba(240,180,90,.7)}.stc .pip.late{background:#8a6a3c;opacity:1}
.stc .candle{width:4px;height:12px;background:linear-gradient(#efe3c6,#b9a987);position:relative;margin-left:3px;border-radius:1px}.stc .candle::before{content:'';position:absolute;left:0;top:-6px;width:4px;height:6px;border-radius:50% 50% 45% 45%;background:#ffc765;box-shadow:0 0 7px 2px rgba(255,170,70,.75)}.stc .candle.out{background:#545a5c}.stc .candle.out::before{display:none}
.stc .sep{width:5px}
.stc .icon{width:44px;height:44px;display:grid;place-items:center}.stc .icon svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.stc .mute{position:absolute;color:#a9b4b8;pointer-events:auto}
.stc .clock{position:absolute;text-align:center;transform:translateX(-50%);text-shadow:0 1px 8px rgba(3,8,14,.9)}.stc .clock .num{font-size:24px;line-height:26px;color:#e6dcc6}.stc .clock small{display:block;font-size:11px;line-height:12px;color:#a9b4b8}.stc .clock.low .num{color:#f0a24a}
.stc .hint{position:absolute;text-align:center;font:italic 400 19px/24px ${SERIF};letter-spacing:.005em;color:#f3e6cb;text-shadow:0 1px 3px #050b13,0 0 16px rgba(3,8,14,.95);opacity:0;transition:opacity .5s;text-wrap:balance}.stc .hint.on{opacity:1}
.stc .panel{position:absolute;display:flex;flex-direction:column;gap:6px;transition:opacity .25s}
.stc .panel.off{opacity:0;visibility:hidden}
.stc .sel{display:flex;align-items:center;height:44px;gap:8px;text-shadow:0 1px 5px rgba(3,8,14,.95)}
.stc .who{display:flex;align-items:center;gap:7px;flex:1 1 0;min-width:0}.stc .who canvas{width:22px;height:22px;flex:none}
.stc .who b{display:block;font-weight:400;font-size:16px;line-height:17px;color:#f3e8d0;white-space:nowrap}.stc .who span{display:block;font-size:12.5px;line-height:15px;color:#b9c2c3;letter-spacing:.05em;white-space:nowrap}.stc .who span.bad{color:#f08a6c}.stc .who span.late{color:#f2b45c}
.stc .delays{display:flex;align-items:stretch;height:44px;position:relative}
.stc .delays button{width:37px;height:44px;font-size:16px;color:#b9c2c3;position:relative;padding-top:2px}
.stc .delays button::after{content:'';position:absolute;left:50%;bottom:6px;width:1px;height:6px;background:#8b7a58;transform:translateX(-50%)}
.stc .delays::after{content:'';position:absolute;left:18px;right:18px;bottom:5px;height:1px;background:#8b7a58}
.stc .delays button[aria-pressed=true]{color:#ffe6ae}.stc .delays button[aria-pressed=true]::after{width:7px;height:7px;bottom:2px;background:#f0c877;transform:translateX(-50%) rotate(45deg);box-shadow:0 0 9px rgba(240,190,100,.9);z-index:1}
.stc .act{display:flex;gap:8px;height:50px}
.stc .tool{width:46px;height:50px;color:#e0cfa8;display:grid;place-items:center;border-radius:4px;background:rgba(9,19,30,.72);box-shadow:inset 0 0 0 1px rgba(197,163,99,.42)}.stc .tool:active{background:rgba(40,46,50,.9)}.stc .tool:disabled{opacity:.38;cursor:default}
.stc .tool svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.stc .plate{flex:1;position:relative;height:50px;border-radius:4px;display:flex;align-items:center;gap:11px;padding:0 14px 0 8px;color:#241a0d;text-align:left;
 background:linear-gradient(180deg,#f4dfae 0%,#dcb772 38%,#c39a55 72%,#a97f41 100%);box-shadow:inset 0 0 0 1px #6d4e22,inset 0 0 0 3px rgba(255,238,196,.38),inset 0 0 0 4px rgba(86,58,22,.55),0 3px 0 #4a3315,0 8px 22px rgba(0,0,0,.5);transition:filter .15s,transform .08s,box-shadow .08s}
.stc .plate b{font-weight:400;font-size:22px;line-height:22px;display:block;letter-spacing:.1em;text-shadow:0 1px 0 rgba(255,244,214,.55)}.stc .plate span{display:block;font-size:12.5px;line-height:13px;letter-spacing:.07em;color:#4c3513}
.stc .plate svg{width:38px;height:38px;flex:none}
@media (hover:hover){.stc .plate:not(:disabled):hover{filter:brightness(1.09)}.stc .tool:not(:disabled):hover{box-shadow:inset 0 0 0 1px rgba(240,205,130,.8)}}
.stc .plate:not(:disabled):active{transform:translateY(3px);box-shadow:inset 0 0 0 1px #6d4e22,inset 0 0 0 3px rgba(255,238,196,.25),inset 0 0 0 4px rgba(86,58,22,.55),0 0 0 #4a3315,0 3px 10px rgba(0,0,0,.5)}
.stc .plate:disabled{cursor:default;color:#c9bd9f;background:linear-gradient(180deg,#1f303d,#122130);box-shadow:inset 0 0 0 1px rgba(197,163,99,.5),0 3px 0 #0a131c}.stc .plate:disabled b{text-shadow:none;font-size:18px}.stc .plate:disabled span{color:#97a3a6}
.stc .star{background:linear-gradient(180deg,#22384a,#10202f);color:#f2e4c2;box-shadow:inset 0 0 0 1px #c7a464,inset 0 0 0 4px rgba(9,18,28,.8),inset 0 0 0 5px rgba(199,164,100,.35),0 3px 0 #08111a,0 8px 22px rgba(0,0,0,.5)}.stc .star b{text-shadow:none}.stc .star span{color:#b7c2c4}.stc .star svg path{fill:#ffdf96}.stc .star.armed{filter:brightness(1.35)}.stc .star:disabled{opacity:.72}.stc .star:disabled svg path{fill:#54636c}
.stc .say{position:absolute;left:0;right:0;text-align:center;pointer-events:none;opacity:0;transition:opacity .25s;text-shadow:0 2px 18px rgba(3,8,14,1),0 0 4px rgba(3,8,14,.9)}.stc .say.on{opacity:1}.stc .say b{display:block;font:400 38px/42px ${SERIF};letter-spacing:0;color:#fff0cf}.stc .say.bad b{color:#f6a68b}.stc .say span{display:block;font-size:17px;line-height:22px;color:#e3d3ae;margin-top:4px;padding:0 24px}
.stc .end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;opacity:0;transition:opacity .5s;background:linear-gradient(180deg,rgba(4,10,18,.5),rgba(5,13,22,.72) 32%,rgba(5,12,20,.72) 66%,rgba(5,12,20,.4))}.stc .end.on{opacity:1}
.stc .sheet{width:100%;max-width:340px;padding:0 20px;display:flex;flex-direction:column;align-items:center}
.stc .sheet h2{font:400 15px/18px ${FACE};letter-spacing:.14em;color:#d9b36a;margin:0}
.stc .sheet .big{font-size:76px;line-height:80px;color:#fff2d4;text-shadow:0 0 40px rgba(240,170,80,.45)}
.stc .sheet .was{font-size:15px;line-height:18px;color:#b9c2c3;letter-spacing:.06em}.stc .sheet .was.new{color:#f7cf83}
.stc dl{width:100%;margin:18px 0 0;display:grid;grid-template-columns:1fr auto;row-gap:0}.stc dt,.stc dd{margin:0;padding:6px 0;border-bottom:1px solid rgba(197,163,99,.24)}.stc dt{font-size:15px;line-height:18px;color:#c3cbca;letter-spacing:.06em}.stc dd{font-size:19px;line-height:18px;color:#f3e6cb;text-align:right}
.stc .board{width:100%;margin:12px 0 18px;min-height:64px;font-size:14px;line-height:20px;letter-spacing:.05em;color:#aab6b8}.stc .board div{display:flex;justify-content:space-between}.stc .board .me{color:#f7cf83}
.stc .sheet .plate{flex:none;width:100%;height:54px;justify-content:center;padding:0 14px}
.stc.small .sheet .big{font-size:56px;line-height:58px}.stc.small dl{margin-top:8px}.stc.small dt,.stc.small dd{padding:4px 0}.stc.small .board{margin:8px 0 10px}
.stc.small .panel{gap:3px}.stc.small .plate,.stc.small .act,.stc.small .tool{height:46px}
@media (max-width:380px){.stc .delays button{width:34px}.stc .who{gap:5px}.stc .who span{letter-spacing:.02em}.stc .who canvas{width:18px;height:18px}.stc .who b{font-size:14px}.stc .who span{font-size:11.5px}}
`;
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-3"/></svg>', clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.500a8 8 0 010 11"/></svg>', mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 4V6L8 10zM16 10l5 5M21 10l-5 5"/></svg>',
  dial: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.500" fill="#152534" stroke="#5a3f1a" stroke-width="1.500"/><g fill="none" stroke-width="3.200"><path d="M7.500 23A13 13 0 0112 10" stroke="#ecd49a"/><path d="M14 8.500A13 13 0 0126 8.500" stroke="#e09a3c"/><path d="M28 10A13 13 0 0132.500 23" stroke="#c9503a"/></g><g class="needle" style="transform-origin:20px 22px;transition:transform .45s cubic-bezier(.3,1.500,.5,1)"><path d="M20 9l1.500 13h-3z" fill="#f7ecd2"/></g><circle cx="20" cy="22" r="2.600" fill="#d9b36a"/></svg>',
  star: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l3 13.500L36 20l-13 4.500L20 38l-3-13.500L4 20l13-4.500z"/></svg>'
};

function makeUI(ctx, on) {
  const root = ctx.createRoot({ layer: 'overlay', input: 'passthrough' }); root.classList.add('stc');
  root.innerHTML = `<style>${CSS}</style>
<div class="top"><div><div class="title">SLEIGH TRAFFIC CONTROL</div><div class="score num">0</div><div class="best">BEST <span class="num">0</span></div></div>
<div class="right"><div class="round"><span>ROUND 1</span></div><div class="mult num">×1</div><div class="pips"></div></div></div>
<button class="icon mute" aria-label="Sound"></button><div class="clock" hidden><div class="num"></div><small>TO DISPATCH</small></div>
<div class="hint" aria-live="polite"></div><div class="say" aria-live="polite"><b></b><span></span></div>
<div class="panel plan"><div class="sel"><div class="who"><canvas width="66" height="66"></canvas><div><b></b><span></span></div></div><div class="delays" role="group" aria-label="Departure delay"></div><button class="icon clear" aria-label="Clear this route">${ICON.clear}</button></div>
<div class="act"><button class="tool preview" aria-label="Preview flight">${ICON.play}</button><button class="plate go">${ICON.dial}<div><b></b><span></span></div></button><button class="tool undo" aria-label="Undo">${ICON.undo}</button></div></div>
<div class="panel fly off"><div class="act"><button class="plate star">${ICON.star}<div><b>NORTH STAR HOLD</b><span></span></div></button></div></div>
<div class="end" hidden><div class="sheet"><h2>THE LAST SLEIGH IS IN</h2><div class="big num"></div><div class="was"></div><dl></dl><div class="board"></div><button class="plate again"><div><b>PLAY AGAIN</b></div></button></div></div>`;
  const $ = q => root.querySelector(q), E = { top: $('.top'), score: $('.score'), best: $('.best .num'), round: $('.round span'), mult: $('.mult'), pips: $('.pips'), mute: $('.mute'), clock: $('.clock'), clockN: $('.clock .num'), hint: $('.hint'), say: $('.say'), plan: $('.plan'), fly: $('.fly'), whoC: $('.who canvas'), who: $('.who b'), info: $('.who span'), delays: $('.delays'), clear: $('.clear'), preview: $('.preview'), go: $('.go'), goB: $('.go b'), goS: $('.go span'), needle: $('.needle'), undo: $('.undo'), star: $('.star'), starS: $('.star span'), end: $('.end'), endH: $('.sheet h2'), big: $('.big'), was: $('.was'), dl: $('dl'), board: $('.board'), again: $('.again') };
  for (let d = 0; d <= MAX_DELAY; d++) { const b = document.createElement('button'); b.textContent = d ? '+' + d : 'NOW'; b.setAttribute('aria-label', d ? `Depart ${d} seconds later` : 'Depart immediately'); E.delays.appendChild(b); ctx.listen(b, 'click', () => on.delay(d)); }
  for (const [k, f] of [['mute', 'mute'], ['clear', 'clear'], ['preview', 'preview'], ['go', 'dispatch'], ['undo', 'undo'], ['star', 'arm'], ['again', 'again']]) ctx.listen(E[k], 'click', () => on[f]());
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  let shownMark = null;
  return {
    E, root, set,
    layout(L) { root.classList.toggle('small', L.small); const px = (el, o) => { for (const k in o) el.style[k] = o[k] == null ? '' : o[k] + 'px'; }; px(E.top, { left: L.x, top: L.top, width: L.w }); px(E.clock, { left: L.x + L.w / 2 + 14, top: L.top + 14 }); px(E.mute, { left: L.x + L.w - 44 + 11, top: L.top + 56 }); px(E.hint, { left: L.x + 24, width: L.w - 48, top: L.hintY }); px(E.say, { top: L.sayY }); for (const p of [E.plan, E.fly]) px(p, { left: L.x, width: L.w, bottom: L.bottom }); E.end.style.padding = `${L.safe.top + 8}px 0 ${L.safe.bottom + 4}px`; },
    hint(t) { if (t) E.hint.textContent = t; E.hint.classList.toggle('on', !!t); },
    hintAt(y) { E.hint.style.top = y + 'px'; },
    sayAt(y) { E.say.style.top = y + 'px'; },
    say(b, s, bad) { E.say.classList.toggle('on', !!b); E.say.classList.toggle('bad', !!bad); if (b) { E.say.firstChild.textContent = b; E.say.lastChild.textContent = s || ''; } },
    sound(m) { E.mute.innerHTML = m ? ICON.mute : ICON.sound; E.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); },
    pips(list, lives) { E.pips.innerHTML = list.map(p => `<i class="pip ${p}"></i>`).join('') + '<i class="sep"></i>' + [0, 1, 2].map(i => `<i class="candle ${i < lives ? '' : 'out'}"></i>`).join(''); },
    mark(m) { if (shownMark === m) return; shownMark = m; const g = E.whoC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 66, 66); drawMark(g, m, 33, 33, 27); },
    end(show) { if (show) { E.end.hidden = false; void E.end.offsetWidth; E.end.classList.add('on'); } else { E.end.classList.remove('on'); E.end.hidden = true; } }
  };
}
