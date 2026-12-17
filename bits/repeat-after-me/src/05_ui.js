// =====================================================================
// Typography and the few controls, set like a printed poster: an
// editorial serif for the title and numerals, a quiet sans for labels.
// =====================================================================
const SERIF = "'DM Serif Display', 'Iowan Old Style', Georgia, serif";
const SANS = "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif";

const UI_CSS = `
.ram{position:absolute;inset:0;font-family:${SANS};color:${C.forest};-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.ram *{box-sizing:border-box}
.ram button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.ram-top{position:absolute;left:0;right:0;display:flex;align-items:flex-start;justify-content:space-between;padding:0 16px;transition:opacity .6s}
.ram-brand b{display:block;font-weight:600;font-size:10px;letter-spacing:.34em}
.ram-brand i{display:block;font-family:${SERIF};font-style:italic;font-size:13px;margin-top:3px;opacity:.8}
.ram-stats{display:flex;align-items:flex-start;gap:18px}
.ram-st{text-align:right;transition:opacity .5s}
.ram-st span{display:block;font-weight:600;font-size:9px;letter-spacing:.28em;opacity:.75}
.ram-st em{display:block;font-family:${SERIF};font-style:normal;font-size:24px;line-height:1.05;font-variant-numeric:lining-nums}
.ram-mute{width:36px;height:36px;margin:-6px -8px 0 -4px;display:flex;align-items:center;justify-content:center;border-radius:50%}
.ram-mute svg{width:18px;height:18px}
.ram-mute:focus-visible,.ram-btn:focus-visible{outline:2px solid ${C.pollen};outline-offset:3px}
.ram-title{position:absolute;left:0;right:0;text-align:center;transition:opacity .8s,transform .9s cubic-bezier(.3,.7,.2,1)}
.ram-title .k{font-weight:600;font-size:10px;letter-spacing:.34em;margin-bottom:10px}
.ram-title h1{margin:0;font-family:${SERIF};font-weight:400;line-height:.92;letter-spacing:.02em;color:${C.forest}}
.ram-title h1 span{display:block}
.ram-title h1 .amp{font-style:italic;color:${C.coralDark}}
.ram-bottom{position:absolute;left:0;right:0;text-align:center;color:${C.paper};display:flex;flex-direction:column;align-items:center;gap:12px}
.ram-note{font-family:${SERIF};font-style:italic;font-size:18px;line-height:1.25;min-height:22px;transition:opacity .4s;text-shadow:0 1px 10px rgba(14,42,34,.6)}
.ram-note .tag{font-weight:700;color:${C.pollen};opacity:1}
.ram-pat{width:132px;height:2px;border-radius:2px;background:rgba(231,220,192,.18);overflow:hidden;transition:opacity .3s;margin-top:-4px}
.ram-pat i{display:block;height:100%;width:100%;background:${C.paper};transform-origin:left center}
.ram-pat.low i{background:${C.coral}}
.ram-note small{font-family:${SANS};font-style:normal;font-weight:600;font-size:10px;letter-spacing:.2em;opacity:.8}
.ram-phase{font-weight:600;font-size:12px;letter-spacing:.42em;padding-left:.42em;min-height:15px;text-shadow:0 1px 10px rgba(14,42,34,.7)}
.ram-phase.in{animation:ramIn .7s cubic-bezier(.2,.7,.2,1)}
@keyframes ramIn{from{opacity:0;transform:translateY(6px);letter-spacing:.6em}to{opacity:1;transform:none}}
.ram-dots{display:flex;gap:9px;min-height:12px;align-items:center;justify-content:center;flex-wrap:wrap;max-width:280px}
.ram-dot{width:9px;height:9px;border-radius:50%;border:1.4px solid rgba(231,220,192,.75);transition:background .2s,transform .25s,border-color .2s,box-shadow .3s}
.ram-dot.lit{background:${C.pollen};border-color:${C.pollen};transform:scale(1.35);box-shadow:0 0 10px rgba(210,198,110,.8)}
.ram-dot.seen{background:rgba(231,220,192,.35);border-color:rgba(231,220,192,.5)}
.ram-dot.on{background:${C.paper};border-color:${C.paper}}
.ram-dot.bad{background:${C.coral};border-color:${C.coral};transform:scale(1.35)}
.ram .ram-btn{height:48px;padding:0 30px;border-radius:999px;background:${C.paper};color:${C.forest};font-weight:600;font-size:12px;letter-spacing:.3em;text-indent:.3em;box-shadow:0 2px 0 ${C.ink};transition:transform .15s,opacity .4s}
.ram .ram-btn:active{transform:translateY(2px);box-shadow:none}
.ram-hide{opacity:0!important;pointer-events:none!important}
.ram-hide *{pointer-events:none!important}
.ram-scrim{position:absolute;left:0;right:0;bottom:0;height:72%;background:linear-gradient(to top,rgba(14,42,34,.94) 0%,rgba(14,42,34,.86) 45%,rgba(14,42,34,0) 100%);transition:opacity .8s}
.ram-result{position:absolute;left:0;right:0;color:${C.paper};text-align:center;padding:0 22px;transition:opacity .7s,transform .8s cubic-bezier(.2,.7,.2,1)}
.ram-result.ram-hide{transform:translateY(14px)}
.ram-result .k{font-weight:600;font-size:10px;letter-spacing:.34em;opacity:.8}
.ram-result .sc{font-family:${SERIF};font-size:72px;line-height:1;margin:6px 0 2px;font-variant-numeric:lining-nums}
.ram-result .nb{display:inline-block;font-weight:600;font-size:9px;letter-spacing:.28em;color:${C.ink};background:${C.coral};padding:4px 8px 4px 10px;border-radius:999px;margin-bottom:4px}
.ram-row{display:flex;justify-content:center;gap:0;margin:16px auto 0;max-width:360px;border-top:1px solid rgba(231,220,192,.25);border-bottom:1px solid rgba(231,220,192,.25)}
.ram-row div{flex:1;padding:10px 4px}
.ram-row div+div{border-left:1px solid rgba(231,220,192,.25)}
.ram-row span{display:block;font-weight:600;font-size:8.5px;letter-spacing:.2em;opacity:.7;line-height:1.3}
.ram-row em{display:block;font-family:${SERIF};font-style:normal;font-size:26px;margin-top:3px}
.ram-board{margin:12px auto 18px;max-width:300px;font-size:12px;min-height:58px}
.ram-board .h{font-family:${SERIF};font-style:italic;font-size:14px;opacity:.85;margin-bottom:4px}
.ram-board .r{display:flex;justify-content:space-between;padding:2px 0;opacity:.9}
.ram-board .r b{font-weight:600;font-variant-numeric:tabular-nums}
.ram-board .r.me{color:${C.pollen}}
.ram-board .m{opacity:.6;font-style:italic;font-family:${SERIF}}
`;

const ICON_SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>';
const ICON_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

const fmt = n => Math.round(n).toLocaleString('en-US');
const pad2 = n => String(n).padStart(2, '0');
// names only ever land in text, so &, < and > are all that need escaping
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function createUI(root) {
  const U = {};
  const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; (parent || wrap).appendChild(e); return e; };
  const st = document.createElement('style'); st.textContent = UI_CSS; root.appendChild(st);
  const wrap = document.createElement('div'); wrap.className = 'ram'; root.appendChild(wrap);

  const scrim = el('div', 'ram-scrim ram-hide');
  const top = el('div', 'ram-top');
  el('div', 'ram-brand', '<b>PLETHORA</b><i>Plate I &middot; The Pond</i>', top);
  const stats = el('div', 'ram-stats', '', top);
  const lv = el('div', 'ram-st ram-hide', '<span>LEVEL</span><em>01</em>', stats);
  const sc = el('div', 'ram-st ram-hide', '<span>SCORE</span><em>0</em>', stats);
  U.mute = el('button', 'ram-mute', ICON_SOUND, stats);
  U.mute.setAttribute('aria-label', 'Sound on');

  const title = el('div', 'ram-title', '<div class="k">A MEMORY GAME</div><h1><span>REPEAT</span><span><i class="amp">After</i> ME</span></h1>');
  const bottom = el('div', 'ram-bottom');
  const phase = el('div', 'ram-phase', '', bottom);
  const dots = el('div', 'ram-dots', '', bottom);
  const pat = el('div', 'ram-pat ram-hide', '<i></i>', bottom), patBar = pat.firstChild;
  const note = el('div', 'ram-note', 'Watch closely. Then repeat.', bottom);
  U.start = el('button', 'ram-btn', 'START', bottom);

  const result = el('div', 'ram-result ram-hide');
  result.innerHTML = '<div class="k">THE POND REMEMBERS</div><div class="sc">0</div><div class="nbw"></div>' +
    '<div class="ram-row"><div><span>LEVEL<br>REACHED</span><em class="lv">1</em></div><div><span>LONGEST<br>SEQUENCE</span><em class="ln">0</em></div><div><span>BEST THIS<br>SESSION</span><em class="bs">0</em></div></div>' +
    '<div class="ram-board"></div>';
  U.again = el('button', 'ram-btn', 'PLAY AGAIN', result);
  const q = s => result.querySelector(s);
  U.board = q('.ram-board');

  let shown = 0, target = 0, dotEls = [];
  U.layout = function (L) {
    const a = L.area;
    top.style.top = (a.top + 12) + 'px';
    top.style.paddingLeft = (a.left + 16) + 'px'; top.style.paddingRight = (a.right + 16) + 'px';
    const tsize = clamp(Math.min(L.W * 0.115, (L.horizon - a.top) * 0.2), 32, 84);
    title.querySelector('h1').style.fontSize = tsize + 'px';
    title.style.top = (a.top + 44) + 'px';
    bottom.style.bottom = (a.bottom + 14) + 'px';
    result.style.bottom = (a.bottom + 10) + 'px';
    const small = L.H - a.top - a.bottom < 620;
    q('.sc').style.fontSize = (small ? 54 : 72) + 'px';
  };
  U.setLevel = n => { lv.querySelector('em').textContent = pad2(n); };
  U.setScore = (n, instant) => { target = n; if (instant) { shown = n; sc.querySelector('em').textContent = fmt(n); } };
  U.tick = function (dt) {
    if (shown !== target) {
      shown = Math.abs(target - shown) < 1 ? target : lerp(shown, target, 1 - Math.exp(-dt / 110));
      sc.querySelector('em').textContent = fmt(shown);
    }
  };
  U.setMuted = m => { U.mute.innerHTML = m ? ICON_MUTE : ICON_SOUND; U.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); };
  U.showTitle = v => {
    title.classList.toggle('ram-hide', !v); title.style.transform = v ? '' : 'translateY(-16px)';
    U.start.classList.toggle('ram-hide', !v); U.start.style.display = v ? '' : 'none';
    lv.classList.toggle('ram-hide', v); sc.classList.toggle('ram-hide', v);
    if (v) { note.innerHTML = 'Watch closely. Then repeat.'; phase.textContent = ''; dots.innerHTML = ''; }
  };
  U.phase = text => { phase.textContent = text; phase.classList.remove('in'); void phase.offsetWidth; phase.classList.add('in'); };
  U.note = html => { note.innerHTML = html; };
  U.dots = n => { dots.innerHTML = ''; dotEls = []; for (let i = 0; i < n; i++) dotEls.push(el('span', 'ram-dot', '', dots)); };
  U.dot = (i, state) => { const d = dotEls[i]; if (d) d.className = 'ram-dot' + (state ? ' ' + state : ''); };
  U.dotsAll = state => dotEls.forEach(d => { d.className = 'ram-dot' + (state ? ' ' + state : ''); });
  // the patience bar drains toward the next tap's limit; null hides it
  U.patience = f => {
    if (f === null) { if (!pat.classList.contains('ram-hide')) pat.classList.add('ram-hide'); return; }
    pat.classList.remove('ram-hide');
    patBar.style.transform = `scaleX(${clamp(f, 0, 1).toFixed(3)})`;
    pat.classList.toggle('low', f < 0.3);
  };
  U.showBottom = v => bottom.classList.toggle('ram-hide', !v);
  U.showResult = function (sum, sessionBest, isBest) {
    q('.sc').textContent = fmt(sum.score);
    q('.nbw').innerHTML = isBest && sum.score > 0 ? '<span class="nb">NEW BEST</span>' : '';
    q('.lv').textContent = sum.levelReached;
    q('.ln').textContent = sum.longest;
    q('.bs').textContent = fmt(sessionBest);
    U.board.innerHTML = '';
    scrim.classList.remove('ram-hide'); result.classList.remove('ram-hide');
    top.style.opacity = 0.0;
  };
  U.hideResult = () => { scrim.classList.add('ram-hide'); result.classList.add('ram-hide'); top.style.opacity = 1; };
  U.boardState = function (st) {
    if (st.loading) { U.board.innerHTML = '<div class="h">This week</div><div class="m">Updating&hellip;</div>'; return; }
    if (st.error) { U.board.innerHTML = '<div class="h">This week</div><div class="m">Leaderboard unavailable just now.</div>'; return; }
    const rows = (st.rows || []).slice(0, 3).map((r, i) => `<div class="r${r.me ? ' me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${fmt(r.value)}</b></div>`).join('');
    const me = st.rank ? `<div class="r me"><span>You &middot; #${st.rank}${st.total ? ' of ' + st.total : ''}</span><b>${st.mine !== undefined ? fmt(st.mine) : ''}</b></div>` : '';
    U.board.innerHTML = '<div class="h">This week</div>' + (rows || '<div class="m">No scores yet.</div>') + me;
  };
  return U;
}
