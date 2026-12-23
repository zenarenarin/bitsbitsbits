// The printed interface. Two faces: Bebas Neue names things, DM Serif Display counts them.
// Sizes: label 14, name 23, figures 19 / 28 / 44. Space comes in steps of 4, side margin 20.
const HUD_CSS = `
.od{font-family:"DM Serif Display",Georgia,serif;font-weight:400;color:${INK.wineDeep};-webkit-user-select:none;user-select:none;overflow:hidden}
.od *{box-sizing:border-box;margin:0}
.od b,.od h2{font-weight:400}
.od button{font:inherit;color:inherit;border:0;background:none;padding:0;pointer-events:auto;touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
.od button:focus-visible{outline:2.5px solid ${INK.vermilion};outline-offset:3px}
.od .cap{font-family:"Bebas Neue",Impact,sans-serif;font-size:15px;line-height:16px;letter-spacing:.06em;text-transform:uppercase}
.od .fig{display:inline-flex;justify-content:center;font-family:"DM Serif Display",Georgia,serif;letter-spacing:0;text-transform:none}
.od .fig i{font-style:normal;width:.545em;text-align:center}.od .fig i.s{width:.3em}
.od-top{position:absolute}
.od-mast{display:flex;align-items:center;justify-content:space-between;height:24px;border-bottom:1.5px solid ${fade(INK.wineDeep, 0.38)};padding-bottom:3px}
.od-mast .cap{font-size:17px;line-height:20px;letter-spacing:.1em}
.od-mute{width:44px;height:44px;margin-right:-10px!important;display:flex;align-items:center;justify-content:center}
.od-row{display:flex;align-items:center;height:52px;margin-top:4px}
.od-score{font-size:44px;line-height:52px;min-width:.55em}
.od-seal{position:relative;width:48px;height:48px;margin-left:12px;flex:none}
.od-seal svg{position:absolute;inset:0;width:100%;height:100%}
.od-seal b s{font-family:"Bebas Neue",Impact,sans-serif;text-decoration:none;font-size:.86em;margin-right:1px}
.od-seal b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:18px;color:${INK.paper};padding-right:1px}
.od-best{margin-left:auto;text-align:right}.od-best .cap{display:block}.od-best b{font-size:24px;line-height:26px}
.od-press{animation:odp .32s cubic-bezier(.3,.1,.2,1)}@keyframes odp{0%{transform:none}30%{transform:scale(1.13) rotate(-5deg)}100%{transform:none}}
.od-lid{position:absolute}
.od-steady{position:absolute;left:20px;right:20px;top:9px;height:22px;display:flex;align-items:center;justify-content:space-between}
.od-steady .cap{width:calc(50% - 92px);font-size:14px;white-space:nowrap}.od-steady .cap+.cap{text-align:right}
.od-steady [data-k=state]{transition:color .25s}
.od-level{position:absolute;left:50%;top:0;width:176px;height:22px;margin-left:-88px;overflow:visible}
.od-what{position:absolute;left:92px;right:160px;bottom:14px;display:flex;flex-direction:column;justify-content:center}
.od-what .n{font-size:23px;line-height:24px;letter-spacing:.03em}
.od-w{display:flex;align-items:center;gap:6px;height:22px;margin-top:3px;white-space:nowrap}.od-w b{font-size:20px;line-height:22px}
.od-w .cap{font-size:14px;color:${mix(INK.wine, INK.ink, 0.2)}}
.od-beads{display:flex;gap:2.5px;margin-left:3px}.od-beads i{width:5px;height:5px;border-radius:50%;background:${fade(INK.wine, 0.2)}}.od-beads i.on{background:${INK.vermilion}}
.od-bank{position:absolute!important;right:20px;bottom:17px;width:128px;border-radius:6px!important;background:${INK.wine}!important;color:${INK.antique}!important;box-shadow:inset 0 0 0 3px ${INK.wine},inset 0 0 0 4px ${fade(INK.antique, 0.7)},0 3px 0 ${INK.wineDeep};transition:transform .07s,box-shadow .07s,background-color .18s,color .18s}
.od-bank .cap{display:block;letter-spacing:.12em}.od-bank b{display:block;font-size:28px;line-height:28px;color:${INK.paper}}
@media (hover:hover){.od-bank:hover{background:${INK.wineLit}!important}.od-again:hover{background:${INK.wineLit}!important}}
.od-bank:active{transform:translateY(3px);box-shadow:inset 0 0 0 3px ${INK.wine},inset 0 0 0 4px ${INK.antique},0 0 0 ${INK.wineDeep}}
.od-bank[disabled]{pointer-events:none;background:transparent!important;color:${fade(INK.wine, 0.78)}!important;box-shadow:inset 0 0 0 1.5px ${fade(INK.wine, 0.4)}}.od-bank[disabled] b{color:inherit}
.od-bank.wait{background:${INK.wineLit}!important}
.od-bank.done{background:${INK.antique}!important;color:${INK.wineDeep}!important;box-shadow:inset 0 0 0 3px ${INK.antique},inset 0 0 0 4px ${INK.wine};transform:translateY(3px)}.od-bank.done b{color:inherit}
.od-card{position:absolute;pointer-events:auto;background:${INK.parchment};border-radius:10px;box-shadow:inset 0 0 0 6px ${INK.parchment},inset 0 0 0 7px ${INK.gold},0 12px 34px ${fade(INK.ink, 0.45)};padding:20px 22px;transform:translateY(130%);transition:transform .42s cubic-bezier(.2,.9,.25,1),visibility 0s .42s;visibility:hidden}
.od-card.on{transform:none;visibility:visible;transition:transform .42s cubic-bezier(.2,.9,.25,1)}
.od-card h2{font-size:21px;line-height:24px;letter-spacing:.06em}
.od-card .big{font-size:52px;line-height:56px}.od-card.lost .big{color:${INK.vermilion};text-decoration:line-through;text-decoration-thickness:2.5px}
.od-card p{margin-top:4px;font-size:16px;line-height:21px}
.od-cols{display:flex;gap:16px;align-items:center;justify-content:space-between}
.od-board{margin-top:12px;padding-top:8px;border-top:1.5px solid ${fade(INK.gold, 0.6)};font-size:16px;line-height:23px;min-height:32px}
.od-board div{display:flex;gap:10px}.od-board .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.od-again{flex:none;height:54px;padding:0 26px!important;background:${INK.wine}!important;color:${INK.paper}!important;font-size:22px!important;border-radius:6px!important;box-shadow:0 3px 0 ${INK.wineDeep};transition:transform .07s,box-shadow .07s,background-color .18s}
.od-again:active{transform:translateY(3px);box-shadow:none}
.od.side .od-mast{border-color:transparent}
.od.low .od-score{font-size:38px}.od.low .od-row{height:44px;margin-top:2px}.od.low .od-seal{width:42px;height:42px}.od.low .od-seal b{font-size:16px}
.od.low .od-card{padding:16px 20px}.od.low .od-card .big{font-size:42px;line-height:46px}.od.low .od-again{height:48px}.od.low .od-board{margin-top:8px;padding-top:6px}
.od.slim .od-what{left:84px;right:142px}.od.slim .od-what .n{font-size:20px;line-height:21px}.od.slim .od-bank{width:114px}.od.slim .od-beads{display:none}.od.slim .od-level{width:136px;margin-left:-68px}.od.slim .od-steady .cap{width:calc(50% - 72px)}.od.tight .od-bank .cap{font-size:14px;line-height:15px}.od.tight .od-bank b{font-size:25px;line-height:25px}
.od.tiny .od-what{left:78px}.od.tiny .od-what .n{font-size:17px;letter-spacing:.01em;white-space:nowrap}.od.tiny .od-bank{width:106px}
@media (prefers-reduced-motion:reduce){.od-press{animation:none}.od-card{transition:none!important}}`;

const figures = n => [...n.toLocaleString('en-US')].map(c => `<i${c === ',' ? ' class="s"' : ''}>${c}</i>`).join('');
const seg = (r, a, z) => { const p = t => `${(24 + r * Math.sin(t)).toFixed(2)} ${(24 - r * Math.cos(t)).toFixed(2)}`; return `M${p(a)}A${r} ${r} 0 ${z - a > Math.PI ? 1 : 0} 1 ${p(z)}`; };

class Hud {
  constructor(ctx, cfg, handlers) {
    const T = cfg.balanceBands, HALF = this.half = 78, X = u => 88 + u * HALF, zone = (a, b, c) => [-1, 1].map(s => `<rect x="${Math.min(X(s * a), X(s * b))}" y="12" width="${(b - a) * HALF}" height="5" fill="${c}"/>`).join('');
    const root = this.root = ctx.createRoot({ className: 'od', layer: 'overlay', input: 'passthrough' });
    root.innerHTML = `<style>${HUD_CSS}</style>
<div class="od-top" data-k="top"><div class="od-mast"><span class="cap">Ornamental Disaster</span><button class="od-mute" data-k="mute" aria-label="Sound"></button></div>
<div class="od-row"><div class="od-score fig" data-k="score" aria-label="Score"></div><div class="od-seal" data-k="seal"><svg viewBox="0 0 48 48" data-k="ring" aria-hidden="true"></svg><b data-k="mult"></b></div>
<div class="od-best"><span class="cap">Best</span><b class="fig" data-k="best"></b></div></div></div>
<div class="od-lid" data-k="lid"><div class="od-steady"><span class="cap">Stability</span><span class="cap" data-k="state"></span>
<svg class="od-level" viewBox="0 0 176 22" aria-hidden="true">${zone(0, T.risky, '#7f9f8f')}${zone(T.risky, T.critical, '#d9a24a')}${zone(T.critical, 1, '#b8432c')}<path d="M${X(-1)} 9v11M${X(1)} 9v11" stroke="${INK.wineDeep}" stroke-width="1.5"/><path d="M88 12v8" stroke="${INK.wineDeep}" stroke-width="1.2"/><path data-k="ghost" d="M0 11.500l-5.500-9.500h11z" fill="${INK.parchment}" stroke-width="1.8" stroke-linejoin="round"/><path data-k="plumb" d="M0 13l-6.500-11.500h13z" fill="${INK.wineDeep}" stroke="${INK.parchment}" stroke-width="1"/></svg></div>
<div class="od-what"><div class="n cap" data-k="name"></div><div class="od-w" data-k="wrow"><span class="cap">Weight</span><b data-k="weight"></b><span class="od-beads" data-k="beads"></span></div></div>
<button class="od-bank" data-k="bank" disabled><span class="cap" data-k="bankl">Bank</span><b class="fig" data-k="bankv"></b></button></div>
<div class="od-card" data-k="card"><h2 class="cap" data-k="head"></h2><div class="od-cols"><div class="big fig" data-k="final"></div><button class="od-again cap" data-k="again">Again</button></div><p data-k="why"></p><div class="od-board" data-k="board"></div></div>`;
    this.k = {}; root.querySelectorAll('[data-k]').forEach(e => { this.k[e.dataset.k] = e; });
    ctx.input.activate(this.k.bank, handlers.bank); ctx.input.activate(this.k.again, handlers.again); ctx.input.activate(this.k.mute, handlers.mute);
    this.goal = 0; this.shown = 0; this.k.score.innerHTML = this.k.bankv.innerHTML = this.k.best.innerHTML = figures(0); this.k.ghost.style.display = 'none'; this.ornament(null);
  }
  layout(v) {
    const px = (e, o) => { for (const k in o) this.k[e].style[k] = o[k] + 'px'; }, topW = Math.min(v.W - v.area.left - v.area.right, v.side ? 900 : 600), cw = Math.min(v.W - 24, 400);
    this.root.classList.toggle('low', v.headH < 84); this.root.classList.toggle('side', v.side); this.root.classList.toggle('tight', v.trayH < 110); this.root.classList.toggle('slim', v.trayW < 385); this.root.classList.toggle('tiny', v.trayW < 350);
    px('top', { top: v.area.top + 2, left: (v.W - topW) / 2 + v.pad, width: topW - v.pad * 2 }); px('lid', { left: v.trayX, width: v.trayW, top: v.trayTop, height: v.trayH });
    px('card', { width: cw, left: (v.W - cw) / 2, bottom: v.area.bottom + 6 }); this.k.lid.querySelector('.od-what').style.height = v.trayH - v.gaugeH - 14 + 'px'; this.k.bank.style.height = v.trayH - v.gaugeH - 20 + 'px';
  }
  press(e) { e.classList.remove('od-press'); void e.offsetWidth; e.classList.add('od-press'); }

  // The level under the tree. pointer is the run's own centre of mass; at either post it leaves the stand and the tree goes over.
  level(run, halfWidth) {
    const at = x => `translate(${(88 + clamp(x / halfWidth, -1.1, 1.1) * this.half).toFixed(1)} 0)`, k = this.k, s = run.structure, T = run.cfg.balanceBands, B = run.cfg.bands, f = run.drag && run.drag.spot && run.drag.spot.f;
    k.plumb.setAttribute('transform', at(run.pointer)); k.ghost.style.display = f ? '' : 'none'; if (f) { k.ghost.setAttribute('transform', at(f.balance.comX)); k.ghost.setAttribute('stroke', RISK[f.balanceBand]); }
    let word = 'Steady', band = 0; const bal = s.balance(), side = bal.comX < 0 ? 'left' : 'right';
    if (run.state === 'banked') word = 'Safe'; else if (run.bodies.falling || run.state === 'lost') { word = 'Down'; band = 2; }
    else if (s.branches.some(b => b.cracking)) { word = 'Cracking'; band = 2; }
    else if (bal.ratio >= T.critical) { word = 'Tipping ' + side; band = 2; }
    else { const worst = Math.max(...s.branches.map(b => b.broken ? 0 : s.stress(b))); if (worst >= B.critical) { word = 'Branch at limit'; band = 2; } else if (bal.ratio >= T.risky) { word = 'Leaning ' + side; band = 1; } else if (worst >= B.significant) { word = 'Branch strained'; band = 1; } }
    if (word !== this.word) { this.word = word; k.state.textContent = word; k.state.style.color = ['#2f5846', '#85500f', '#a03322'][band]; }
  }
  tick() { // figures roll to the new score
    if (this.shown === this.goal) return; const d = this.goal - this.shown, step = Math.ceil(Math.abs(d) * 0.16); this.shown += Math.sign(d) * Math.min(Math.abs(d), Math.max(1, step)); this.k.score.innerHTML = figures(this.shown);
  }
  score(n, instant) { this.goal = n; if (instant) { this.shown = n; this.k.score.innerHTML = figures(n); } this.k.bankv.innerHTML = figures(n); this.k.bank.disabled = n <= 0; this.k.bank.classList.remove('done'); this.k.bankl.textContent = 'Bank'; }
  best(n) { this.k.best.innerHTML = figures(n); }
  mult(m, step, up) { // a wax seal; its rim fills as the next step gets closer
    const n = step ? step.need : 1, done = step ? step.done : 1, gap = n > 1 ? 0.2 : 0, A = 6.2832 / n;
    this.k.mult.innerHTML = `<s>\u00d7</s>${m}`;
    this.k.ring.innerHTML = `<circle cx="24" cy="24" r="18.500" fill="${INK.vermilion}"/><circle cx="24" cy="24" r="15.700" fill="none" stroke="${fade('#7a2b20', 0.5)}" stroke-width="1"/>` + Array.from({ length: n }, (_, i) => `<path d="${seg(21.8, i * A + gap, (i + 1) * A - gap - 0.001)}" fill="none" stroke="${i < done ? INK.vermilion : fade(INK.wineDeep, 0.28)}" stroke-width="3" stroke-linecap="round"/>`).join('');
    if (up) this.press(this.k.seal);
  }
  ornament(o) { const k = this.k; k.name.textContent = o ? o.name : ''; k.wrow.style.visibility = o ? '' : 'hidden'; if (o) { k.weight.textContent = o.weight; k.beads.innerHTML = Array.from({ length: 8 }, (_, i) => `<i class="${i < o.weight ? 'on' : ''}"></i>`).join(''); } }
  hint(text) { this.k.name.textContent = text; }
  waiting(on) { this.k.bank.classList.toggle('wait', on); if (!this.k.bank.classList.contains('done')) this.k.bankl.textContent = on ? 'Banking\u2026' : 'Bank'; }
  bankable(on) { this.k.bank.disabled = !on; }
  banked() { this.k.bankl.textContent = 'Banked'; this.k.bank.classList.remove('wait'); this.k.bank.classList.add('done'); this.press(this.k.bankv); }
  muted(m) { this.k.mute.setAttribute('aria-pressed', String(!m)); this.k.mute.innerHTML = `<svg width="20" height="18" viewBox="0 0 22 20" fill="none" stroke="${INK.wineDeep}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7.5h3.600L11 3v14l-5.400-4.500H2z" fill="${INK.wineDeep}"/>${m ? '<path d="M15 7l5 6M20 7l-5 6"/>' : '<path d="M14.500 7a4 4 0 010 6M17.500 4.500a8 8 0 010 11"/>'}</svg>`; }
  card(o) {
    const k = this.k; if (!o) { k.card.classList.remove('on'); return; }
    k.card.classList.toggle('lost', !!o.lost); k.head.textContent = o.head; k.final.innerHTML = figures(o.score); k.why.textContent = o.why; k.why.style.display = o.why ? '' : 'none'; k.card.classList.add('on');
  }
  board(rows, me, message) {
    const b = this.k.board; b.textContent = ''; b.style.display = rows ? '' : 'none'; if (!rows) return;
    if (message) { b.textContent = message; return; }
    const line = (rank, name, val) => { const d = document.createElement('div'); for (const [t, c] of [[rank, ''], [name, 'nm'], [val, '']]) { const s = document.createElement(c ? 'span' : 'b'); s.className = c; s.textContent = t; d.appendChild(s); } b.appendChild(d); };
    for (const r of rows) line(r.rank, r.name, r.value.toLocaleString('en-US'));
    if (me && !rows.some(r => r.rank === me.rank && r.value === me.value)) line(me.rank, 'You', me.value.toLocaleString('en-US'));
  }
}
