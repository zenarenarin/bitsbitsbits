// ---------- HUD: small, typographic, kept out of the artwork's way ----------
const ICON = {
  undo: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M5 3 1 7l4 4M1 7h9a4 4 0 0 1 0 8H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>',
  reset: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M13 8a5 5 0 1 1-2-4M11 1v3h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>',
  squint: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M1 8c2-3 4.5-4 7-4s5 1 7 4c-2 3-4.5 4-7 4s-5-1-7-4Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 8h8" stroke="currentColor" stroke-width="2.2"/></svg>',
  sound: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 6h3l4-3v10l-4-3H2Z" fill="currentColor"/><path d="M11 5c1.3 1.6 1.3 4.4 0 6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  mute: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 6h3l4-3v10l-4-3H2Z" fill="currentColor"/><path d="m11 6 4 4m0-4-4 4" stroke="currentColor" stroke-width="1.5"/></svg>',
};

function buildUI(ctx, H) {
  const root = ctx.createRoot({ className: 'kt-ui', layer: 'overlay', input: 'passthrough' });
  const css = `
  .kt-ui{font-family:"KT Grotesk",ui-sans-serif,system-ui,sans-serif;color:#f6c66a;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
  .kt-ui *{box-sizing:border-box}
  .kt-ui button{pointer-events:auto;font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation}
  .kt-top{position:absolute;left:16px;right:16px;top:calc(var(--plethora-content-safe-top,0px) + 12px);display:flex;justify-content:space-between;align-items:flex-start;transition:opacity .6s}
  .kt-brand .pl{display:block;font-size:8px;letter-spacing:.34em;color:#77718f;font-weight:700}
  .kt-brand .tt{display:block;font-family:"KT Serif",Georgia,serif;font-size:19px;letter-spacing:.07em;color:#f6c66a;line-height:1.15;text-shadow:0 0 12px rgba(233,138,67,.35)}
  .kt-chap{display:flex;gap:10px;align-items:flex-start}
  .kt-chap .c{text-align:right}
  .kt-chap .c .l{display:block;font-size:8px;letter-spacing:.3em;color:#77718f}
  .kt-chap .c .n{display:block;font-family:"KT Serif",Georgia,serif;font-size:15px;letter-spacing:.08em;color:#fbe3b0;line-height:1.3}
  .kt-ib{width:32px;height:32px;display:grid;place-items:center;background:rgba(20,19,42,.62);box-shadow:inset 0 0 0 1px #514767,0 2px 0 #0b0a18;color:#f6c66a}
  .kt-ib:active{transform:translateY(1px)}
  .kt-ib.on{background:#e98a43;color:#24243e;box-shadow:inset 0 0 0 1px #f6c66a,0 2px 0 #0b0a18}
  .kt-bot{position:absolute;left:0;right:0;bottom:calc(var(--plethora-content-safe-bottom,120px) + 8px);display:flex;flex-direction:column;align-items:center;gap:9px;padding:0 14px;transition:opacity .5s,transform .5s}
  .kt-cue{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;font-size:15px;color:#fbe3b0;text-align:center;min-height:20px;text-shadow:0 1px 0 #0b0a18,0 0 14px rgba(20,19,42,.9);transition:color .3s,opacity .3s;max-width:330px}
  .kt-cue.good{color:#f6c66a}.kt-cue.bad{color:#e98a43}.kt-cue.soft{color:#b4adc8}
  .kt-row{display:flex;gap:8px;align-items:center}
  .kt-btn{height:44px;min-width:48px;padding:0 14px;display:grid;place-items:center;background:rgba(20,19,42,.9);box-shadow:inset 0 0 0 1px #514767,0 3px 0 #0b0a18;font-size:16px;color:#f6c66a}
  .kt-btn:active{transform:translateY(2px);box-shadow:inset 0 0 0 1px #77718f,0 1px 0 #0b0a18}
  .kt-check{min-width:132px;font-size:11px;letter-spacing:.3em;font-weight:700;padding-left:18px}
  .kt-check .p{display:block;font-family:"KT Serif",Georgia,serif;letter-spacing:.12em;font-size:12px;font-weight:400;color:#b4adc8;margin-top:1px;line-height:1}
  .kt-check.ready{background:#e98a43;color:#24243e;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-check.ready .p{color:#24243e}
  .kt-meta{display:flex;align-items:center;gap:10px;width:100%;max-width:330px;justify-content:space-between}
  .kt-score{font-family:"KT Serif",Georgia,serif;font-size:17px;color:#fbe3b0;letter-spacing:.04em;min-width:64px;position:relative}
  .kt-score small{display:block;font-family:"KT Grotesk",sans-serif;font-size:7.5px;letter-spacing:.3em;color:#77718f}
  .kt-gain{position:absolute;left:0;top:-14px;font-size:11px;color:#f6c66a;opacity:0;transition:opacity .2s,transform .9s;font-family:"KT Grotesk",sans-serif;letter-spacing:.1em;white-space:nowrap}
  .kt-gain.show{opacity:1;transform:translateY(-8px)}
  .kt-pips{display:flex;gap:4px}
  .kt-pips i{width:6px;height:6px;background:#2c2a48;box-shadow:inset 0 0 0 1px #3a3654}
  .kt-pips i.d{background:#f6c66a;box-shadow:0 0 6px rgba(246,198,106,.6)}
  .kt-pips i.c{background:transparent;box-shadow:inset 0 0 0 1px #e98a43}
  .kt-tools{display:flex;gap:6px}
  .kt-banner{position:absolute;left:0;right:0;top:34%;text-align:center;font-family:"KT Serif",Georgia,serif;font-size:27px;color:#fff4d8;letter-spacing:.9em;opacity:0;transition:opacity .5s,letter-spacing 1.8s cubic-bezier(.2,.8,.2,1);text-shadow:0 0 18px rgba(233,138,67,.8),0 2px 0 #24243e}
  .kt-banner.show{opacity:1;letter-spacing:.22em}
  .kt-card{position:absolute;left:50%;transform:translate(-50%,12px);bottom:calc(var(--plethora-content-safe-bottom,120px) + 14px);width:min(320px,88%);padding:16px 18px 14px;background:rgba(20,19,42,.86);box-shadow:inset 0 0 0 1px #514767,0 4px 0 #0b0a18;opacity:0;transition:opacity .45s,transform .45s;pointer-events:none;text-align:center}
  .kt-card.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
  .kt-card .h{font-size:8.5px;letter-spacing:.32em;color:#77718f}
  .kt-card .t{font-family:"KT Serif",Georgia,serif;font-size:21px;color:#fbe3b0;letter-spacing:.06em;margin:6px 0 8px}
  .kt-card .s{font-size:11px;letter-spacing:.12em;color:#f6c66a;line-height:1.7}
  .kt-card .go{margin-top:12px;height:42px;width:100%;background:#e98a43;color:#24243e;font-size:11px;letter-spacing:.32em;font-weight:700;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-sum{position:absolute;left:50%;top:50%;transform:translate(-50%,-46%);width:min(330px,88%);padding:20px 20px 16px;background:rgba(20,19,42,.9);box-shadow:inset 0 0 0 1px #514767,0 4px 0 #0b0a18;opacity:0;transition:opacity .6s,transform .6s;pointer-events:none;text-align:center}
  .kt-sum.show{opacity:1;transform:translate(-50%,-50%);pointer-events:auto}
  .kt-sum .h{font-size:8.5px;letter-spacing:.32em;color:#77718f}
  .kt-sum .t{font-family:"KT Serif",Georgia,serif;font-size:24px;color:#fff4d8;letter-spacing:.08em;margin:8px 0 2px;line-height:1.15}
  .kt-sum .i{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;color:#b4adc8;font-size:13px;margin-bottom:12px}
  .kt-sum dl{display:grid;grid-template-columns:1fr auto;gap:5px 12px;margin:0 0 12px;text-align:left}
  .kt-sum dt{font-size:9px;letter-spacing:.26em;color:#77718f;align-self:center}
  .kt-sum dd{margin:0;font-family:"KT Serif",Georgia,serif;font-size:16px;color:#fbe3b0;text-align:right}
  .kt-sum .lb{font-size:10px;letter-spacing:.08em;color:#b4adc8;min-height:44px;line-height:1.6;border-top:1px solid #353452;padding-top:8px}
  .kt-sum .lb b{color:#f6c66a;font-weight:700}
  .kt-sum .go{margin-top:10px;height:44px;width:100%;background:#e98a43;color:#24243e;font-size:11px;letter-spacing:.32em;font-weight:700;box-shadow:inset 0 0 0 1px #f6c66a,0 3px 0 #6a3a2e}
  .kt-intro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;transition:opacity .9s;padding-bottom:12%}
  .kt-intro.gone{opacity:0}
  .kt-intro .pl{font-size:9px;letter-spacing:.42em;color:#b4adc8}
  .kt-intro .tt{font-family:"KT Serif",Georgia,serif;font-size:50px;color:#fff4d8;letter-spacing:.5em;margin:10px 0 4px -.1em;text-shadow:0 0 24px rgba(233,138,67,.65),0 3px 0 #24243e;transition:letter-spacing 2.6s cubic-bezier(.2,.8,.2,1);white-space:nowrap}
  .kt-intro.kern .tt{letter-spacing:.06em}
  .kt-intro .st{font-family:"KT Serif Italic","KT Serif",Georgia,serif;font-style:italic;font-size:16px;color:#fbe3b0}
  .kt-intro .go{margin-top:34px;font-size:10px;letter-spacing:.4em;color:#f6c66a;animation:ktp 2.2s ease-in-out infinite}
  .kt-intro .alt{display:none;margin-top:14px;font-size:9px;letter-spacing:.3em;color:#77718f;pointer-events:auto;padding:8px 12px}
  .kt-intro.resume .alt{display:block}
  @keyframes ktp{0%,100%{opacity:.35}50%{opacity:1}}
  .kt-hint{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border:1.5px solid #f6c66a;border-radius:50%;opacity:0;transition:opacity .4s;pointer-events:none;box-shadow:0 0 10px rgba(246,198,106,.6)}
  .kt-hint.show{opacity:1;animation:kth 1.4s ease-out infinite}
  @keyframes kth{0%{transform:scale(.6)}70%{transform:scale(1.1);opacity:.9}100%{transform:scale(1.2);opacity:0}}
  .kt-hide{opacity:0!important;pointer-events:none!important}
  .kt-hide *{pointer-events:none!important}
  `;
  const st = document.createElement('style'); st.textContent = css; root.appendChild(st);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  const top = el('div', 'kt-top');
  top.append(el('div', 'kt-brand', '<span class="pl">PLETHORA STUDIO</span><span class="tt">KERN THIS</span>'));
  const chap = el('div', 'kt-chap'); const chapTxt = el('div', 'c', '<span class="l">CHAPTER I</span><span class="n">01 / 10</span>');
  const muteB = el('button', 'kt-ib'); muteB.setAttribute('aria-label', 'Sound');
  chap.append(chapTxt, muteB); top.append(chap);

  const bot = el('div', 'kt-bot');
  const cue = el('div', 'kt-cue');
  const row = el('div', 'kt-row');
  const minus = el('button', 'kt-btn', '◀'), plus = el('button', 'kt-btn', '▶');
  minus.setAttribute('aria-label', 'Tighten'); plus.setAttribute('aria-label', 'Loosen');
  const check = el('button', 'kt-btn kt-check', 'CHECK<span class="p">select a gap</span>');
  row.append(minus, check, plus);
  const meta = el('div', 'kt-meta');
  const score = el('div', 'kt-score', '<small>SCORE</small><span class="v">0</span><span class="kt-gain"></span>');
  const pips = el('div', 'kt-pips'); for (let i = 0; i < 10; i++) pips.append(el('i'));
  const tools = el('div', 'kt-tools');
  const undoB = el('button', 'kt-ib', ICON.undo), resetB = el('button', 'kt-ib', ICON.reset), squintB = el('button', 'kt-ib', ICON.squint);
  undoB.setAttribute('aria-label', 'Undo'); resetB.setAttribute('aria-label', 'Reset word'); squintB.setAttribute('aria-label', 'Hold to squint');
  tools.append(squintB, undoB, resetB);
  meta.append(score, pips, tools);
  bot.append(cue, row, meta);

  const banner = el('div', 'kt-banner');
  const card = el('div', 'kt-card'); const sum = el('div', 'kt-sum');
  const intro = el('div', 'kt-intro', '<div class="pl">PLETHORA STUDIO</div><div class="tt">KERN THIS</div><div class="st">The City That Lost Its Spacing</div><div class="go">TAP TO ENTER</div><button class="alt">START OVER</button>');
  const hint = el('div', 'kt-hint');
  root.append(top, bot, banner, card, sum, hint, intro);

  // ---- wiring ----
  ctx.listen(check, 'click', () => H.onCheck());
  ctx.listen(undoB, 'click', () => H.onUndo());
  ctx.listen(resetB, 'click', () => H.onReset());
  ctx.listen(muteB, 'click', () => H.onMute());
  ctx.listen(intro.querySelector('.alt'), 'click', e => { e.stopPropagation(); H.onFresh(); });
  // nudge buttons repeat while held
  let rep = null;
  const stopRep = () => { rep = null; };
  for (const [b, d] of [[minus, -1], [plus, 1]]) {
    ctx.listen(b, 'pointerdown', e => { e.preventDefault(); H.onNudge(d); rep = { d, t: 0, acc: 0 }; });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) ctx.listen(b, ev, stopRep);
  }
  ctx.listen(squintB, 'pointerdown', e => { e.preventDefault(); squintB.classList.add('on'); H.onSquint(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) ctx.listen(squintB, ev, () => { squintB.classList.remove('on'); H.onSquint(false); });

  let cardGo = null;
  const api = {
    held() { return rep; },
    cue(t, tone) { cue.textContent = t || ''; cue.className = 'kt-cue' + (tone ? ' ' + tone : ''); },
    setMuted(m) { muteB.innerHTML = m ? ICON.mute : ICON.sound; muteB.classList.toggle('on', false); },
    setAxis(v) { minus.textContent = v ? '▲' : '◀'; plus.textContent = v ? '▼' : '▶'; },
    chapter(r) { chapTxt.querySelector('.n').textContent = String(r + 1).padStart(2, '0') + ' / 10'; [...pips.children].forEach((p, i) => { p.className = i < r ? 'd' : i === r ? 'c' : ''; }); },
    score(v, gain) {
      score.querySelector('.v').textContent = String(v);
      const g = score.querySelector('.kt-gain');
      if (gain) { g.textContent = gain; g.classList.remove('show'); void g.offsetWidth; g.classList.add('show'); ctx.timeout(() => g.classList.remove('show'), 1100); }
    },
    banner(t) { banner.textContent = t; banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show'); ctx.timeout(() => banner.classList.remove('show'), 2600); },
    hint(p) { if (!p) { hint.classList.remove('show'); return; } hint.style.left = p.x + 'px'; hint.style.top = p.y + 'px'; hint.classList.add('show'); },
    intro(resumeRound) {
      intro.classList.toggle('resume', resumeRound > 0);
      intro.querySelector('.go').textContent = resumeRound > 0 ? 'TAP TO CONTINUE · ' + String(resumeRound + 1).padStart(2, '0') + ' / 10' : 'TAP TO ENTER';
      ctx.timeout(() => intro.classList.add('kern'), 60);
    },
    levelCard(r, pts, acc, streak, pace, last) {
      card.innerHTML = `<div class="h">CHALLENGE ${String(r + 1).padStart(2, '0')} · RESTORED</div><div class="t">${pts} points</div><div class="s">accuracy ${acc}% · streak ${streak}${pace ? ' · pace +' + pace : ''}</div><button class="go">${last ? 'SEE THE CITY' : 'NEXT SIGN'}</button>`;
      if (cardGo) cardGo();
      cardGo = ctx.listen(card.querySelector('.go'), 'click', e => { e.stopPropagation(); H.onNext(); });
      card.classList.add('show');
    },
    summary(s) {
      sum.innerHTML = `<div class="h">CHAPTER I · COMPLETE</div><div class="t">The Old Cinema District<br>is lit again</div><div class="i">Every word back in rhythm.</div>
      <dl><dt>SCORE</dt><dd>${s.score}</dd><dt>ACCURACY</dt><dd>${s.accuracy}%</dd><dt>CHALLENGES</dt><dd>${s.completed} / 10</dd><dt>BEST STREAK</dt><dd>${s.bestStreak}</dd><dt>HIGHEST CHAPTER</dt><dd>I · ${String(s.highest).padStart(2, '0')}</dd></dl>
      <div class="lb"></div><button class="go">WALK AGAIN</button>`;
      ctx.listen(sum.querySelector('.go'), 'click', () => H.onAgain());
      sum.classList.add('show');
    },
    board(b) {
      const lb = sum.querySelector('.lb'); if (!lb) return;
      if (b.status === 'saving') lb.textContent = 'Saving your score…';
      else if (b.status === 'failed') lb.textContent = 'Score not saved this time. Your restoration still counts here.';
      else {
        let html = b.best ? '<b>New personal best.</b><br>' : 'Score saved.<br>';
        const rows = b.lb && (b.lb.rows || b.lb.entries) || [];
        if (rows.length) html += rows.slice(0, 3).map((r, i) => `${i + 1}. ${(r.username || r.displayName || r.name || 'restorer')} · ${r.value != null ? r.value : r.score}`).join('<br>');
        if (b.lb && b.lb.viewerRank) html += `<br>Your rank: <b>#${b.lb.viewerRank}</b>`;
        lb.innerHTML = html;
      }
    },
    state(s, gs) {
      const playing = s === 'PUZZLE_ACTIVE' || s === 'PAIR_SELECTED' || s === 'LETTER_ADJUSTMENT' || s === 'CHECKING' || s === 'FEEDBACK';
      bot.classList.toggle('kt-hide', !(playing || s === 'WORD_RESTORED' || s === 'ENVIRONMENT_REVEAL'));
      row.classList.toggle('kt-hide', !playing);
      tools.classList.toggle('kt-hide', !playing);
      top.classList.toggle('kt-hide', s === 'INTRO');
      if (s !== 'INTRO') intro.classList.add('gone');
      else intro.classList.remove('gone');
      if (s !== 'LEVEL_COMPLETE') card.classList.remove('show');
      if (s !== 'GAME_OVER') sum.classList.remove('show');
      const sel = gs.sel;
      check.classList.toggle('ready', !!sel && !sel.word.locked[sel.pair]);
      check.querySelector('.p').textContent = sel ? sel.word.text[sel.pair] + ' · ' + sel.word.text[sel.pair + 1] : 'select a gap';
      if (s === 'ENVIRONMENT_REVEAL') api.cue('');
    },
  };
  return api;
}
