// The printed parts of the interface: score, multiplier, carton label, bank button, result card.
class Hud {
  constructor(ctx, handlers) {
    const root = this.root = ctx.createRoot({ className: 'od', layer: 'overlay', input: 'passthrough' });
    root.innerHTML = `<style>
.od{font-family:"Nunito Sans",system-ui,sans-serif;color:${INK.ink};-webkit-user-select:none;user-select:none;overflow:hidden}
.od *{box-sizing:border-box}
.od button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;pointer-events:auto;touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
.od button:focus-visible{outline:3px solid ${INK.goldLit};outline-offset:2px}
.od .bebas{font-family:"Bebas Neue",Impact,sans-serif;letter-spacing:.06em;font-weight:400}
.od .serif{font-family:"DM Serif Display",Georgia,serif;font-weight:400}
.od-top{position:absolute;left:0;right:0;padding:6px 16px 0}
.od-title{text-align:center;font-size:17px;letter-spacing:.2em;color:${INK.burgundy};line-height:20px;white-space:nowrap}
.od-row{display:flex;justify-content:space-between;align-items:flex-start;margin-top:1px}
.od-score{font-size:38px;line-height:38px;color:${INK.burgundy};font-variant-numeric:lining-nums}
.od-mult{display:flex;align-items:center;gap:7px;margin-top:2px}
.od-x{font-size:20px;line-height:23px;background:${INK.burgundy};color:${INK.goldLit};padding:1px 8px 0;border-radius:3px;letter-spacing:.03em}
.od-pips{display:flex;gap:4px}.od-pips i{width:8px;height:8px;border-radius:50%;border:1.5px solid ${INK.burgundy}}.od-pips i.on{background:${INK.burgundy}}
.od-best{text-align:right}.od-best small{display:block;font-size:13px;line-height:15px;color:${INK.forest}}.od-best b{font-size:21px;line-height:23px;color:${INK.forest};font-weight:400}
.od-mute{width:44px;height:36px;margin:0 -10px 0 0!important;display:inline-flex;align-items:center;justify-content:flex-end;padding-right:10px!important}
.od-bump{animation:odb .34s ease-out}@keyframes odb{0%{transform:scale(1)}35%{transform:scale(1.16)}100%{transform:scale(1)}}
.od-tray{position:absolute;display:flex;align-items:center;padding:0 12px 0 116px;gap:10px;color:${INK.cream}}
.od-what{flex:1;min-width:0}.od-what .n{font-size:21px;line-height:22px;letter-spacing:.04em;white-space:nowrap}
.od-w{display:flex;align-items:center;gap:7px;margin-top:4px;font-size:13px;white-space:nowrap;font-weight:700;color:${INK.goldLit}}
.od-bars{display:flex;gap:2px}.od-bars i{width:5px;height:12px;background:rgba(236,208,138,.24)}.od-bars i.on{background:${INK.goldLit}}
.od-bank{flex:none;width:132px;height:64px;background:${INK.cream}!important;color:${INK.burgundy}!important;border-radius:5px;box-shadow:inset 0 0 0 2px ${INK.cream},inset 0 0 0 3.5px ${INK.gold},0 4px 0 ${INK.goldDeep};transition:transform .06s,opacity .2s}
.od-bank span{display:block;font-size:16px;line-height:18px;letter-spacing:.1em}.od-bank b{display:block;font-size:27px;line-height:29px;font-weight:400}
.od-bank:active{transform:translateY(3px);box-shadow:inset 0 0 0 2px ${INK.cream},inset 0 0 0 3.5px ${INK.gold},0 1px 0 ${INK.goldDeep}}
.od-bank[disabled]{opacity:.34;pointer-events:none}.od-bank.wait{opacity:.7}
.od-card{position:absolute;pointer-events:auto;background:${INK.cream};border-radius:8px;box-shadow:inset 0 0 0 5px ${INK.cream},inset 0 0 0 6.5px ${INK.gold},0 10px 30px rgba(30,6,12,.45);padding:18px 20px 18px;transform:translateY(130%);transition:transform .42s cubic-bezier(.2,.9,.25,1);visibility:hidden}
.od-card.on{transform:none;visibility:visible}
.od-card h2{margin:0;font-size:30px;line-height:32px;color:${INK.burgundy};letter-spacing:.05em}
.od-card .big{font-size:50px;line-height:52px;color:${INK.burgundy}}.od-card.lost .big{color:${INK.red};text-decoration:line-through;text-decoration-thickness:3px}
.od-card p{margin:2px 0 0;font-size:15px;line-height:20px;color:${INK.ink}}
.od-cols{display:flex;gap:16px;align-items:flex-end;justify-content:space-between}
.od-board{margin:10px 0 0;padding:8px 0 0;border-top:1.5px solid ${INK.creamDeep};font-size:14px;line-height:21px;min-height:30px;color:${INK.forest}}
.od-board div{display:flex;gap:8px}.od-board .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.od-board b{font-variant-numeric:tabular-nums}
.od-again{flex:none;height:56px;padding:0 24px!important;background:${INK.burgundy}!important;color:${INK.cream}!important;font-size:24px!important;border-radius:5px;box-shadow:0 4px 0 ${INK.burgundyDeep}}
.od-again:active{transform:translateY(3px);box-shadow:0 1px 0 ${INK.burgundyDeep}}
@media (max-width:385px){.od-bank{width:108px}.od-tray{gap:6px}.od-title{letter-spacing:.14em}}
@media (max-height:700px){.od-card{padding:13px 18px 12px}.od-card h2{font-size:25px;line-height:26px}.od-card .big{font-size:40px;line-height:42px}.od-again{height:48px}.od-board{margin-top:6px;padding-top:5px}}
</style>
<div class="od-top"><div class="od-title bebas">Ornamental Disaster</div><div class="od-row">
<div><div class="od-score serif" data-k="score" aria-live="off">0</div><div class="od-mult"><span class="od-x bebas" data-k="mult"></span><span class="od-pips" data-k="pips"></span></div></div>
<div class="od-best"><small class="bebas">Best</small><b class="serif" data-k="best">0</b><br><button class="od-mute" data-k="mute" aria-label="Sound"></button></div></div></div>
<div class="od-tray" data-k="tray"><div class="od-what"><div class="n bebas" data-k="name"></div><div class="od-w"><span class="od-bars" data-k="bars"></span><span data-k="weight"></span></div></div>
<button class="od-bank bebas" data-k="bank" disabled><span>Bank</span><b class="serif" data-k="bankv">0</b></button></div>
<div class="od-card" data-k="card"><h2 class="bebas" data-k="head"></h2><div class="od-cols"><div><div class="big serif" data-k="final"></div></div><button class="od-again bebas" data-k="again">Again</button></div><p data-k="why"></p><div class="od-board" data-k="board"></div></div>`;
    this.k = {}; root.querySelectorAll('[data-k]').forEach(e => { this.k[e.dataset.k] = e; });
    ctx.input.activate(this.k.bank, handlers.bank); ctx.input.activate(this.k.again, handlers.again); ctx.input.activate(this.k.mute, handlers.mute);
    this.shownScore = 0;
  }
  layout(v) {
    const k = this.k, t = k.tray.style, c = k.card.style;
    this.root.querySelector('.od-top').style.paddingTop = v.area.top + 6 + 'px';
    this.root.querySelector('.od-row').style.cssText = `max-width:560px;margin-left:auto;margin-right:auto`;
    t.left = v.trayX + v.area.left + 'px'; t.width = v.trayW - v.area.left - v.area.right + 'px'; t.top = v.trayTop + 2 + 'px'; t.height = v.trayH + 'px';
    const cw = Math.min(v.W - 24, 400); c.width = cw + 'px'; c.left = (v.W - cw) / 2 + 'px'; c.bottom = v.area.bottom + 6 + 'px';
  }
  bump(e) { e.classList.remove('od-bump'); void e.offsetWidth; e.classList.add('od-bump'); }
  score(n, bump) { this.k.score.textContent = this.k.bankv.textContent = n.toLocaleString('en-US'); this.k.bank.disabled = n <= 0; if (bump) this.bump(this.k.score); }
  best(n) { this.k.best.textContent = n.toLocaleString('en-US'); }
  mult(m, step, bump) {
    this.k.mult.textContent = '×' + m; this.k.pips.innerHTML = step ? Array.from({ length: step.need }, (_, i) => `<i class="${i < step.done ? 'on' : ''}"></i>`).join('') : '';
    if (bump) this.bump(this.k.mult);
  }
  ornament(o) { this.k.name.textContent = o ? o.name : ''; this.k.weight.textContent = o ? 'Weight ' + o.weight : ''; this.k.bars.innerHTML = o ? Array.from({ length: 8 }, (_, i) => `<i class="${i < o.weight ? 'on' : ''}"></i>`).join('') : ''; }
  hint(text) { this.k.name.textContent = text; }
  waiting(on) { this.k.bank.classList.toggle('wait', on); }
  bankable(on) { this.k.bank.disabled = !on; }
  muted(m) { this.k.mute.setAttribute('aria-pressed', String(!m)); this.k.mute.innerHTML = `<svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="${INK.forest}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.5h3.6L11 3v14l-5.4-4.500H2z" fill="${INK.forest}"/>${m ? '<path d="M15 7l5 6M20 7l-5 6"/>' : '<path d="M14.500 7a4 4 0 010 6M17.500 4.500a8 8 0 010 11"/>'}</svg>`; }
  card(o) {
    const k = this.k; if (!o) { k.card.classList.remove('on'); return; }
    k.card.classList.toggle('lost', !!o.lost); k.head.textContent = o.head; k.final.textContent = o.score.toLocaleString('en-US'); k.why.textContent = o.why; k.why.style.display = o.why ? '' : 'none'; k.card.classList.add('on');
  }
  board(rows, me, message) {
    const b = this.k.board; b.textContent = ''; b.style.display = rows ? '' : 'none'; if (!rows) return;
    if (message) { b.textContent = message; return; }
    const line = (rank, name, val) => { const d = document.createElement('div'); for (const [t, c] of [[rank, ''], [name, 'nm'], [val, '']]) { const s = document.createElement(c ? 'span' : 'b'); s.className = c; s.textContent = t; d.appendChild(s); } b.appendChild(d); };
    for (const r of rows) line(r.rank, r.name, r.value.toLocaleString('en-US'));
    if (me && !rows.some(r => r.rank === me.rank && r.value === me.value)) line(me.rank, 'You', me.value.toLocaleString('en-US'));
  }
}
