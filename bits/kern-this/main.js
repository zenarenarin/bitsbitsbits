// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// KERN THIS — a Plethora Studio original. Some spaces just feel wrong.
//
// Typography engine: every glyph is rendered on its own and positioned from its
// measured advance width plus the kerning value of the pair before it. Reference
// kerning is derived per typeface from the real glyph outlines (an optical
// white-space model), blended with the typeface's own kern table, then curated.
window.plethoraBit = {
  meta: {
    title: 'KERN THIS',
    runtime: 'plethora-bit@2',
    tags: ['puzzle', 'typography', 'design', 'observation'],
    permissions: ['audio', 'haptics', 'storage']
  },

  async init(ctx) {
    'use strict';

    // ------------------------------------------------------------------
    // 00 · Constants
    // ------------------------------------------------------------------
    const C = { paper: '#F1EEE5', ink: '#171717', red: '#E84D35', grey: '#85847E', green: '#A5B4A0', greenInk: '#5E7358' };
    const NS = 'http://www.w3.org/2000/svg';
    const caps = ctx.capabilities || {};
    let disposed = false;
    ctx.onDestroy(() => { disposed = true; });

    const FACES = {
      grotesk: { id: 'grotesk', fam: 'KT Grotesk', w: 700, name: 'Space Grotesk', style: 'Bold', fb: '"Helvetica Neue", Arial, sans-serif' },
      light: { id: 'light', fam: 'KT Grotesk', w: 300, name: 'Space Grotesk', style: 'Light', fb: '"Helvetica Neue", Arial, sans-serif' },
      bebas: { id: 'bebas', fam: 'KT Bebas', w: 400, name: 'Bebas Neue', style: 'Regular', fb: 'Impact, "Arial Narrow", sans-serif' },
      serif: { id: 'serif', fam: 'KT Serif', w: 400, name: 'DM Serif Display', style: 'Regular', fb: 'Georgia, serif' },
      inter: { id: 'inter', fam: 'KT Inter', w: 700, name: 'Inter', style: 'Bold', fb: 'Arial, sans-serif' },
      mono: { id: 'mono', fam: 'KT Mono', w: 400, name: 'Space Mono', style: 'Regular', fb: 'ui-monospace, monospace' }
    };
    const cssFam = f => `"${f.fam}", ${f.fb}`;

    const LEVELS = [null,
      { n: 1, name: 'THE OBVIOUS', tol: 1.5 },
      { n: 2, name: 'THE PAIRS', tol: 1.25 },
      { n: 3, name: 'MULTIPLE ERRORS', tol: 1.1 },
      { n: 4, name: 'OPTICAL CHALLENGE', tol: 1.2 },
      { n: 5, name: 'TYPE VARIATION', tol: 1.0 },
      { n: 6, name: 'SPEED ROUND', tol: 1.1 },
      { n: 7, name: 'MASTER TYPOGRAPHER', tol: 1.0 }
    ];

    // Curated challenges. err: [pair, units], 1 unit = 1/1000 em, + opens the gap, − closes it.
    // Every error is applied against the measured reference and validated (see sanitizeError).
    const BANK = {
      l1: [
        { text: 'AVOID', face: 'grotesk', err: [['AV', 130]] },
        { text: 'WAVE', face: 'grotesk', err: [['WA', 125]] },
        { text: 'TACO', face: 'grotesk', err: [['TA', 130]] },
        { text: 'TOFU', face: 'grotesk', err: [['TO', 130]] },
        { text: 'VAULT', face: 'grotesk', err: [['LT', 125]] },
        { text: 'TYPE', face: 'grotesk', err: [['TY', 125]] }
      ],
      l2: [
        { text: 'AVOCADO', face: 'grotesk', err: [['CA', 75]] },
        { text: 'WATER', face: 'grotesk', err: [['TE', 70]] },
        { text: 'TREAT', face: 'grotesk', err: [['RE', -55]] },
        { text: 'AWESOME', face: 'grotesk', err: [['ME', -55]] },
        { text: 'KERNING', face: 'grotesk', err: [['RN', 65]] },
        { text: 'LAYOUT', face: 'grotesk', err: [['LA', 75]] }
      ],
      l3a: [
        { text: 'TYPOGRAPHY', face: 'grotesk', err: [['TY', 65], ['PH', -45]] },
        { text: 'KERNING', face: 'grotesk', err: [['KE', 60], ['NI', -45]] },
        { text: 'MINIMUM', face: 'grotesk', err: [['MI', 60], ['UM', -45]] },
        { text: 'AWESOME', face: 'grotesk', err: [['AW', 65], ['SO', -40]] }
      ],
      l3b: [
        { text: 'MOVEMENT', face: 'grotesk', err: [['MO', 55], ['VE', 60], ['NT', -40]] },
        { text: 'EXPERIMENT', face: 'grotesk', err: [['EX', 50], ['PE', -40], ['NT', 55]] },
        { text: 'COMPOSITION', face: 'grotesk', err: [['CO', 50], ['PO', -40], ['IT', 50]] },
        { text: 'VISUAL', face: 'grotesk', err: [['VI', 55], ['SU', -40], ['AL', 50]] }
      ],
      l4: ['ILLUSION', 'MOTION', 'VOLUME', 'HOLLOW', 'COLONY', 'BOTTOM'],
      l5serif: [
        { text: 'Typeface', face: 'serif', err: [['Ty', 60], ['ce', -30]] },
        { text: 'Forty', face: 'serif', err: [['Fo', 60], ['ty', 35]] },
        { text: 'Yoga', face: 'serif', err: [['Yo', 60], ['ga', 35]] },
        { text: 'Wavy', face: 'serif', err: [['Wa', 55], ['vy', 35]] }
      ],
      l5other: [
        { text: 'VISUAL', face: 'bebas', err: [['VI', 50], ['AL', 40]] },
        { text: 'EXPERIMENT', face: 'bebas', err: [['XP', 45], ['ME', -30]] },
        { text: 'ILLUSION', face: 'inter', err: [['LL', -35], ['US', 45]] },
        { text: 'AWESOME', face: 'light', err: [['AW', 55], ['ES', -25]] },
        { text: 'TYPOGRAPHY', face: 'inter', err: [['YP', 50], ['RA', 40]] }
      ],
      l6: [
        { text: 'WATER', face: 'bebas', err: [['WA', 60]] },
        { text: 'TACO', face: 'inter', err: [['AC', 60]] },
        { text: 'Volta', face: 'serif', err: [['Vo', 60]] },
        { text: 'VAULT', face: 'light', err: [['VA', 60]] },
        { text: 'TREAT', face: 'grotesk', err: [['TR', 55]] },
        { text: 'TOFU', face: 'bebas', err: [['TO', 60]] }
      ]
    };
    const SPECIMENS = [
      { no: '07', lines: [
        { text: 'AVANT', face: 'grotesk', role: 'head', err: [['AV', 80], ['NT', -40]] },
        { text: 'Type in Motion', face: 'serif', role: 'sub', err: [['Ty', 60], ['ot', 40]] },
        { text: 'SPECIMEN Nº 07 — A STUDY OF OPTICAL SPACE', face: 'mono', role: 'cap' }] },
      { no: '12', lines: [
        { text: 'TOKYO', face: 'bebas', role: 'head', err: [['TO', 60], ['KY', 45]] },
        { text: 'Away from Form', face: 'serif', role: 'sub', err: [['Aw', 55], ['Fo', 50]] },
        { text: 'VOLUME 03 — FIELD NOTES ON VISUAL WEIGHT', face: 'mono', role: 'cap' }] },
      { no: '21', lines: [
        { text: 'VOLTA', face: 'inter', role: 'head', err: [['VO', 55], ['LT', 60]] },
        { text: 'Waves of Yellow', face: 'serif', role: 'sub', err: [['Wa', 50], ['Ye', 45]] },
        { text: 'AN EXHIBITION OF KINETIC TYPE, 2026', face: 'mono', role: 'cap' }] },
      { no: '33', lines: [
        { text: 'FLOAT', face: 'light', role: 'head', err: [['FL', -35], ['AT', 55]] },
        { text: 'Very Tidy Type', face: 'serif', role: 'sub', err: [['Ve', 50], ['Ti', 40], ['Ty', 40]] },
        { text: 'QUARTERLY OF SPACE, RHYTHM AND RESTRAINT', face: 'mono', role: 'cap' }] }
    ];

    // ------------------------------------------------------------------
    // 01 · Persistence (device-local convenience; records go through ctx.memory)
    // ------------------------------------------------------------------
    const SAVE_KEY = 'kernthis.v1';
    const save = { v: 1, best: 0, quickBest: 0, muted: false, maxLevel: 0 };
    try {
      const s = caps.storage && ctx.storage ? ctx.storage.get(SAVE_KEY) : null;
      if (s && typeof s === 'object' && s.v === 1) {
        if (isFinite(s.best)) save.best = s.best;
        if (isFinite(s.quickBest)) save.quickBest = s.quickBest;
        if (isFinite(s.maxLevel)) save.maxLevel = s.maxLevel;
        save.muted = !!s.muted;
      }
    } catch (e) { /* storage unavailable: play on with defaults */ }
    const persist = () => { try { if (caps.storage && ctx.storage) ctx.storage.set(SAVE_KEY, save); } catch (e) { } };

    // ------------------------------------------------------------------
    // 02 · DOM
    // ------------------------------------------------------------------
    const root = ctx.createRoot({ className: 'kt', layer: 'content' });
    const css = `
.kt{background:${C.paper};color:${C.ink};font-family:"KT Inter",Arial,sans-serif;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.kt *{box-sizing:border-box}
.kt button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.kt button:focus{outline:none}
.kt button.kt-mono{font-family:"KT Mono",ui-monospace,monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.kt button:focus-visible{outline:1px solid ${C.red};outline-offset:3px}
.kt-svg{position:absolute;left:0;top:0;overflow:visible;touch-action:none}
.kt-svg text{font-kerning:none;font-feature-settings:"kern" 0,"liga" 0;text-rendering:geometricPrecision}
.kt-top{position:absolute;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none}
.kt-mono{font-family:"KT Mono",ui-monospace,monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase}
.kt-brand{color:${C.grey}}
.kt-name{font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;font-size:17px;letter-spacing:-.01em;line-height:1;margin-top:4px}
.kt-right{text-align:right;display:flex;gap:14px;align-items:flex-start}
.kt-round{color:${C.grey}}
.kt-score{font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;font-size:22px;line-height:1;margin-top:3px;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.kt-mute{pointer-events:auto;width:34px;height:34px;margin:-8px -8px 0 0;display:flex;align-items:center;justify-content:center;color:${C.ink}}
.kt-mute svg{width:18px;height:18px}
.kt-rule{position:absolute;height:1px;background:${C.ink};opacity:.9;transform-origin:left;transition:transform .7s cubic-bezier(.2,.7,.1,1)}
.kt-level{position:absolute;color:${C.red};display:flex;justify-content:space-between;pointer-events:none}
.kt-level span:last-child{color:${C.grey}}
.kt-msg{position:absolute;text-align:center;font-size:15px;line-height:1.35;color:${C.ink};pointer-events:none;transition:opacity .25s}
.kt-msg b{font-weight:600}
.kt-msg .kt-sub{display:block;color:${C.grey};font-size:13px;margin-top:4px}
.kt-adj{position:absolute;transition:opacity .25s,transform .35s cubic-bezier(.2,.7,.1,1)}
.kt-adj.off{opacity:0;transform:translateY(10px);pointer-events:none}
.kt-adj-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
.kt-pair{font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;font-size:15px;letter-spacing:.02em}
.kt-pair i{font-style:normal;color:${C.red};padding:0 5px;font-weight:300}
.kt-val{color:${C.grey};font-variant-numeric:tabular-nums}
.kt-adj-row{display:flex;align-items:stretch;gap:8px;height:48px}
.kt-nudge{width:48px;flex:0 0 48px;border:1px solid ${C.ink}!important;display:flex;align-items:center;justify-content:center;font-family:"KT Grotesk",Arial,sans-serif;font-size:22px;font-weight:300;touch-action:manipulation}
.kt-nudge:active{background:${C.ink}!important;color:${C.paper}!important}
.kt-track{position:relative;flex:1;border-top:1px solid ${C.ink};border-bottom:1px solid ${C.ink};overflow:hidden;touch-action:none;cursor:ew-resize}
.kt-ruler{position:absolute;left:-50%;right:-50%;top:0;bottom:0;background-image:repeating-linear-gradient(90deg,${C.ink} 0 1px,transparent 1px 8px),repeating-linear-gradient(90deg,${C.ink} 0 1px,transparent 1px 40px);background-size:100% 30%,100% 62%;background-repeat:repeat-x;background-position:0 100%,0 100%;opacity:.55}
.kt-needle{position:absolute;left:50%;top:-1px;bottom:-1px;width:2px;margin-left:-1px;background:${C.red}}
.kt-hint{position:absolute;left:0;right:0;top:3px;text-align:center;color:${C.grey};font-size:9px}
.kt-foot{position:absolute}
.kt-ticks{display:flex;gap:4px;margin-bottom:10px;height:3px}
.kt-ticks i{flex:1;background:${C.ink};opacity:.13;transition:opacity .3s,background .3s}
.kt-ticks i.done{opacity:.85}
.kt-ticks i.miss{background:${C.red};opacity:.8}
.kt-ticks i.now{background:${C.red};opacity:1}
.kt-timer{height:2px;background:rgba(23,23,23,.1);margin:-6px 0 10px;overflow:hidden;display:none}
.kt-timer i{display:block;height:100%;background:${C.red};transform-origin:left}
.kt-actions{display:flex;gap:10px;align-items:stretch;height:54px}
.kt-ghost{flex:0 0 auto;padding:0 6px;color:${C.ink}}
.kt-ghost[disabled]{opacity:.25;cursor:default}
.kt-cmp{flex:0 0 auto;padding:0 14px;border:1px solid ${C.ink}!important;display:none;align-items:center}
.kt-cmp.on{background:${C.ink}!important;color:${C.paper}!important}
.kt-go{flex:1;background:${C.ink}!important;color:${C.paper}!important;font-family:"KT Grotesk",Arial,sans-serif!important;font-weight:700;font-size:16px;letter-spacing:.14em;display:flex;align-items:center;justify-content:space-between;padding:0 20px!important;transition:opacity .2s,background .2s}
.kt-go[disabled]{opacity:.2;cursor:default}
.kt-go.red{background:${C.red}!important}
.kt-go svg{width:22px;height:12px}
.kt-screen{position:absolute;inset:0;transition:opacity .4s}
.kt-screen.off{opacity:0;pointer-events:none}
.kt-ibox{position:absolute;display:flex;flex-direction:column;justify-content:flex-end}
.kt-intro .kt-tag{margin-bottom:22px;font-family:"KT Serif",Georgia,serif;font-size:21px;line-height:1.15;letter-spacing:-.005em}
.kt-modes{border-top:1px solid ${C.ink}}
.kt-mode{display:grid!important;grid-template-columns:34px 1fr auto;align-items:baseline;width:100%;text-align:left;padding:15px 0 14px!important;border-bottom:1px solid ${C.ink}!important;transition:background .2s,padding .25s}
.kt-mode:active{background:rgba(23,23,23,.06)!important}
.kt-mode .n{grid-column:1;grid-row:1}
.kt-mode .t{grid-column:2;grid-row:1;font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;font-size:19px;letter-spacing:-.01em}
.kt-mode .d{grid-column:2;grid-row:2;color:${C.grey};font-size:12.5px;margin-top:3px}
.kt-mode .n{color:${C.red}}
.kt-mode .a{grid-column:3;grid-row:1/span 2;align-self:center;font-size:18px}
.kt-mode[disabled]{cursor:default}
.kt-mode[disabled] .t{color:${C.grey}}
.kt-mode[disabled] .n{color:${C.grey}}
.kt-introfoot{margin-top:14px;display:flex;justify-content:space-between;color:${C.grey}}
.kt-over{background:${C.paper}}
.kt-card{position:absolute;display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;scrollbar-width:none}
.kt-card>*{flex-shrink:0}
.kt-card .lbl{color:${C.red}}
.kt-big{font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;letter-spacing:-.045em;line-height:.86;margin:6px 0 4px;font-variant-numeric:tabular-nums}
.kt-rows{border-top:1px solid ${C.ink};margin-top:12px}
.kt-row{display:flex;justify-content:space-between;align-items:baseline;padding:7px 0 6px;border-bottom:1px solid rgba(23,23,23,.18)}
.kt-row .v{font-family:"KT Grotesk",Arial,sans-serif;font-weight:700;font-size:16px;font-variant-numeric:tabular-nums}
.kt-ba{margin-top:16px}
.kt-ba svg{display:block;width:100%;overflow:visible}
.kt-board{margin-top:14px}
.kt-board .kt-row .v{font-size:14px}
.kt-board .me .v,.kt-board .me span{color:${C.red}}
.kt-overbtns{position:absolute;display:flex;gap:10px;height:54px}
.kt-overbtns .kt-ghost{border:1px solid ${C.ink}!important;padding:0 16px!important}
.kt-load{position:absolute;color:${C.grey}}
`;
    const styleEl = document.createElement('style');
    styleEl.textContent = css;
    root.appendChild(styleEl);

    const el = (tag, cls, html, parent) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (html != null) n.innerHTML = html;
      (parent || root).appendChild(n);
      return n;
    };
    const svgEl = (tag, attrs, parent) => {
      const n = document.createElementNS(NS, tag);
      if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    };

    const ARROW = '<svg viewBox="0 0 22 12" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M0 6h20M15 1l5 5-5 5"/></svg>';
    const SOUND_ON = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z"/><path d="M12 6c1 .8 1.5 1.8 1.5 3s-.5 2.2-1.5 3M14.5 3.8c1.6 1.4 2.4 3.1 2.4 5.2s-.8 3.8-2.4 5.2"/></svg>';
    const SOUND_OFF = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z"/><path d="M12.5 6.5l5 5M17.5 6.5l-5 5"/></svg>';

    // Stage SVG (all type lives here)
    const svg = svgEl('svg', { class: 'kt-svg' });
    root.appendChild(svg);
    const gGhost = svgEl('g', { 'pointer-events': 'none' }, svg);
    const gAir = svgEl('g', { 'pointer-events': 'none' }, svg);
    const gType = svgEl('g', { 'pointer-events': 'none' }, svg);
    const gMarks = svgEl('g', { 'pointer-events': 'none' }, svg);
    const airPath = svgEl('path', { fill: C.red, 'fill-opacity': '0.16', d: '' }, gAir);
    const selLine = svgEl('line', { stroke: C.red, 'stroke-width': '1.5', opacity: '0' }, gAir);
    const selCapT = svgEl('path', { fill: C.red, opacity: '0' }, gAir);
    const selCapB = svgEl('path', { fill: C.red, opacity: '0' }, gAir);
    const hoverLine = svgEl('line', { stroke: C.grey, 'stroke-width': '1', 'stroke-dasharray': '2 3', opacity: '0' }, gAir);

    // HUD
    const top = el('div', 'kt-top');
    top.innerHTML = '<div><div class="kt-mono kt-brand">Plethora Studio</div><div class="kt-name">KERN THIS</div></div>' +
      '<div class="kt-right"><div class="kt-play-meta" style="text-align:right"><div class="kt-mono kt-round">&nbsp;</div><div class="kt-score">0</div></div><button class="kt-mute" aria-label="Sound"></button></div>';
    const H = {
      round: top.querySelector('.kt-round'), score: top.querySelector('.kt-score'), meta: top.querySelector('.kt-play-meta'),
      mute: top.querySelector('.kt-mute')
    };
    const rule = el('div', 'kt-rule');
    const levelBar = el('div', 'kt-level kt-mono', '<span></span><span></span>');
    const msg = el('div', 'kt-msg');
    const adj = el('div', 'kt-adj off');
    adj.innerHTML = '<div class="kt-adj-head"><div class="kt-pair"></div><div class="kt-mono kt-val"></div></div>' +
      '<div class="kt-adj-row"><button class="kt-nudge" data-d="-1" aria-label="Tighter">−</button>' +
      '<div class="kt-track"><div class="kt-ruler"></div><div class="kt-needle"></div><div class="kt-hint kt-mono">◂ tighter · looser ▸</div></div>' +
      '<button class="kt-nudge" data-d="1" aria-label="Looser">+</button></div>';
    const A = { pair: adj.querySelector('.kt-pair'), val: adj.querySelector('.kt-val'), track: adj.querySelector('.kt-track'), ruler: adj.querySelector('.kt-ruler'), hint: adj.querySelector('.kt-hint'), nudges: adj.querySelectorAll('.kt-nudge') };
    const foot = el('div', 'kt-foot');
    foot.innerHTML = '<div class="kt-ticks"></div><div class="kt-timer"><i></i></div>' +
      '<div class="kt-actions"><button class="kt-ghost kt-mono kt-reset">Reset</button><button class="kt-cmp kt-mono">Yours</button><button class="kt-go"><span>CHECK</span>' + ARROW + '</button></div>';
    const F = { ticks: foot.querySelector('.kt-ticks'), timer: foot.querySelector('.kt-timer'), timerBar: foot.querySelector('.kt-timer i'), reset: foot.querySelector('.kt-reset'), cmp: foot.querySelector('.kt-cmp'), go: foot.querySelector('.kt-go'), goLabel: foot.querySelector('.kt-go span') };

    // Intro screen
    const intro = el('div', 'kt-screen kt-intro');
    intro.innerHTML = '<div class="kt-ibox"><div class="kt-tag">Some spaces<br>just feel wrong.</div>' +
      '<div class="kt-modes">' +
      '<button class="kt-mode" data-mode="fix"><span class="kt-mono n">01</span><span class="t">Fix the Word</span><span class="a">→</span><span class="d">Find the gaps that feel off. Drag them right. 12 rounds.</span></button>' +
      '<button class="kt-mode" data-mode="quick"><span class="kt-mono n">02</span><span class="t">Which Looks Better?</span><span class="a">→</span><span class="d">Two settings, one eye. Quick, 8 rounds.</span></button>' +
      '<button class="kt-mode" data-mode="spec"><span class="kt-mono n">03</span><span class="t">Perfect Specimen</span><span class="a">→</span><span class="d"></span></button>' +
      '</div><div class="kt-introfoot kt-mono"><span class="kt-bestline"></span><span>A Plethora original</span></div></div>';
    const I = { box: intro.querySelector('.kt-ibox'), tag: intro.querySelector('.kt-tag'), modes: intro.querySelector('.kt-modes'), spec: intro.querySelector('[data-mode=spec]'), specD: intro.querySelector('[data-mode=spec] .d'), foot: intro.querySelector('.kt-introfoot'), best: intro.querySelector('.kt-bestline'), buttons: intro.querySelectorAll('.kt-mode') };
    const loading = el('div', 'kt-load kt-mono', 'Setting type…');

    // Result screen
    const over = el('div', 'kt-screen kt-over off');
    over.innerHTML = '<div class="kt-card">' +
      '<div class="kt-mono lbl">Kerning Score</div><div class="kt-big">0</div><div class="kt-mono kt-pb" style="color:#85847E">&nbsp;</div>' +
      '<div class="kt-rows"></div><div class="kt-ba"></div><div class="kt-board"></div>' +
      '</div><div class="kt-overbtns"><button class="kt-ghost kt-mono kt-menu">Menu</button><button class="kt-go kt-again"><span>PLAY AGAIN</span>' + ARROW + '</button></div>';
    const O = { btns: over.querySelector('.kt-overbtns'), card: over.querySelector('.kt-card'), big: over.querySelector('.kt-big'), pb: over.querySelector('.kt-pb'), rows: over.querySelector('.kt-rows'), ba: over.querySelector('.kt-ba'), board: over.querySelector('.kt-board'), menu: over.querySelector('.kt-menu'), again: over.querySelector('.kt-again') };

    // ------------------------------------------------------------------
    // 03 · Fonts
    // ------------------------------------------------------------------
    const withTimeout = (p, ms) => new Promise((res, rej) => {
      let done = false;
      ctx.timeout(() => { if (!done) { done = true; rej(new Error('font timeout')); } }, ms);
      Promise.resolve(p).then(v => { if (!done) { done = true; res(v); } }, e => { if (!done) { done = true; rej(e); } });
    });
    const FONT_LOADS = [
      ['KT Grotesk', 'space-grotesk', { weight: '300 700', style: 'normal' }],
      ['KT Bebas', 'bebas-neue', { weight: '400', style: 'normal' }],
      ['KT Serif', 'dm-serif-display', { weight: '400', style: 'normal' }],
      ['KT Inter', 'inter', { weight: '400', style: 'normal' }],
      ['KT Inter', 'inter', { weight: '600', style: 'normal' }],
      ['KT Inter', 'inter', { weight: '700', style: 'normal' }],
      ['KT Mono', 'space-mono', { weight: '400', style: 'normal' }]
    ];
    const fontsReady = Promise.all(FONT_LOADS.map(([fam, name, opt]) =>
      withTimeout(ctx.loadFont(fam, name, '1.0.0', opt), 9000).then(face => {
        try { const fs = root.ownerDocument && root.ownerDocument.fonts; if (face && fs && fs.add && !fs.has(face)) fs.add(face); } catch (e) { }
        return true;
      }).catch(err => {
        try { ctx.platform.error({ kind: 'font', font: name, message: String(err && err.message || err) }); } catch (e) { }
        return false;
      })));

    // ------------------------------------------------------------------
    // 04 · Glyph metrics & optical spacing model
    // ------------------------------------------------------------------
    const MS = 160, MW = 420, MH = 280, BASE = 200, ORX = 130;
    const meter = ctx.createCanvas2D({ layer: 'background', order: -5, input: 'passthrough' });
    meter.style.visibility = 'hidden';
    const mg = meter.getContext('2d', { willReadFrequently: true });
    const DEPTH = 0.13;      // how deep (em) open white space still counts toward a gap
    const CMIN = 0.012;      // letters may never come closer than this (em)
    const W_OPT = 0.55;      // optical model weight vs the typeface's own kern table
    const glyphCache = new Map(), pairCache = new Map();
    let kernSupported = false;

    function setMeterFont(face) {
      if (meter.width !== MW) meter.width = MW;
      if (meter.height !== MH) meter.height = MH;
      mg.setTransform(1, 0, 0, 1, 0, 0);
      mg.font = `${face.w} ${MS}px ${cssFam(face)}`;
      mg.textBaseline = 'alphabetic';
      mg.textAlign = 'left';
    }
    function glyph(fid, ch) {
      const key = fid + '\u0000' + ch;
      let g = glyphCache.get(key);
      if (g) return g;
      const face = FACES[fid];
      setMeterFont(face);
      try { mg.fontKerning = 'none'; } catch (e) { }
      const adv = mg.measureText(ch).width / MS;
      mg.clearRect(0, 0, MW, MH);
      mg.fillStyle = '#000';
      mg.fillText(ch, ORX, BASE);
      const data = mg.getImageData(0, 0, MW, MH).data;
      const L = new Float32Array(MH).fill(NaN), R = new Float32Array(MH).fill(NaN);
      let top = -1, bot = -1, minL = Infinity, maxR = -Infinity;
      for (let y = 0; y < MH; y++) {
        const row = y * MW * 4;
        let xl = -1, xr = -1;
        for (let x = 0; x < MW; x++) { if (data[row + x * 4 + 3] >= 96) { xl = x; break; } }
        if (xl < 0) continue;
        for (let x = MW - 1; x >= xl; x--) { if (data[row + x * 4 + 3] >= 96) { xr = x; break; } }
        const al = data[row + xl * 4 + 3] / 255, ar = data[row + xr * 4 + 3] / 255;
        L[y] = (xl + 1 - al - ORX) / MS;
        R[y] = (xr + ar - ORX) / MS;
        if (top < 0) top = y;
        bot = y;
        if (L[y] < minL) minL = L[y];
        if (R[y] > maxR) maxR = R[y];
      }
      if (top < 0) { minL = 0; maxR = adv; }
      g = { ch, adv, L, R, top, bot, minL, maxR, ink: top >= 0 };
      glyphCache.set(key, g);
      return g;
    }
    function fontKern(fid, a, b) {
      if (!kernSupported) return 0;
      setMeterFont(FACES[fid]);
      mg.fontKerning = 'normal';
      const wk = mg.measureText(a + b).width;
      mg.fontKerning = 'none';
      const wn = mg.measureText(a + b).width;
      return (wk - wn) / MS;
    }
    // Horizontal white between two glyphs, row by row, at kern 0.
    function rawPair(fid, a, b) {
      const A = glyph(fid, a), B = glyph(fid, b);
      const d = [], rows = [];
      if (A.ink && B.ink) {
        const y0 = Math.max(A.top, B.top), y1 = Math.min(A.bot, B.bot);
        for (let y = y0; y <= y1; y++) {
          if (isNaN(A.R[y]) || isNaN(B.L[y])) continue;
          d.push(A.adv - A.R[y] + B.L[y]);
          rows.push(y);
        }
      }
      if (d.length < 4) {
        const dm = A.adv - A.maxR + B.minL;
        return { dmin: dm, area: dm, rows: [], d: [], overlap: false };
      }
      let dmin = Infinity;
      for (const v of d) if (v < dmin) dmin = v;
      let s = 0;
      for (const v of d) s += Math.min(v, dmin + DEPTH);
      return { dmin, area: s / d.length, rows, d, overlap: true };
    }
    const isLower = ch => ch !== ch.toUpperCase() && ch === ch.toLowerCase();
    function targetArea(fid, ch) { return isLower(ch) ? rawPair(fid, 'n', 'n').area : rawPair(fid, 'H', 'H').area; }
    // Curated corrections after visual review (units, per face + pair).
    const CURATE = {
      grotesk: {}, light: {}, bebas: {}, serif: {}, inter: {}
    };
    function pairInfo(fid, a, b) {
      const key = fid + '\u0000' + a + b;
      let p = pairCache.get(key);
      if (p) return p;
      if (a === ' ' || b === ' ') {
        p = { fixed: true, kRef: 0, kmin: 0, kmax: 0, dmin0: 0, raw: null, kOpt: 0, kFont: 0 };
      } else {
        const raw = rawPair(fid, a, b);
        const kOpt = raw.overlap ? (targetArea(fid, a) + targetArea(fid, b)) / 2 - raw.area : 0;
        const kFont = fontKern(fid, a, b);
        const cur = ((CURATE[fid] || {})[a + b] || 0) / 1000;
        const kmin = Math.max(-0.45, CMIN - raw.dmin);
        let kRef = W_OPT * kOpt + (1 - W_OPT) * kFont + cur;
        kRef = Math.max(kRef, kmin + 0.01);
        kRef = Math.round(kRef * 1000) / 1000;
        p = { fixed: false, kRef, kmin, kmax: kRef + 0.3, dmin0: raw.dmin, raw, kOpt, kFont };
      }
      pairCache.set(key, p);
      return p;
    }
    function shapeOf(fid, ch, side) {
      // classify a glyph side as straight, round or open (diagonal / overhang)
      const g = glyph(fid, ch);
      if (!g.ink) return 'open';
      const xs = [];
      const span = g.bot - g.top;
      for (let y = g.top + Math.round(span * 0.08); y <= g.bot - Math.round(span * 0.08); y++) {
        const v = side === 'R' ? g.R[y] : g.L[y];
        if (!isNaN(v)) xs.push(side === 'R' ? -v : v);
      }
      if (xs.length < 4) return 'open';
      const lo = Math.min(...xs), hi = Math.max(...xs);
      if (hi - lo < 0.03) return 'straight';
      const mid = xs[Math.floor(xs.length / 2)];
      const ends = (xs[0] + xs[xs.length - 1]) / 2;
      if (mid - lo < 0.02 && ends - mid > 0.04) return 'round';
      return 'open';
    }

    // ------------------------------------------------------------------
    // 05 · Lines (a run of individually positioned glyphs)
    // ------------------------------------------------------------------
    function makeLine(spec) {
      const fid = spec.face;
      const chars = Array.from(spec.text);
      const glyphs = chars.map(ch => glyph(fid, ch));
      const pairs = [];
      for (let i = 0; i < chars.length - 1; i++) {
        const p = pairInfo(fid, chars[i], chars[i + 1]);
        pairs.push(spec.role === 'cap' ? Object.assign({}, p, { fixed: true, kRef: fontKern(fid, chars[i], chars[i + 1]) }) : p);
      }
      const ref = pairs.map(p => p.kRef);
      const line = {
        spec, fid, face: FACES[fid], role: spec.role || 'word', chars, glyphs, pairs, ref,
        start: ref.slice(), cur: ref.slice(), anim: ref.slice(), errIdx: [],
        size: 100, ox: 0, base: 0, cx: 0, nodes: [], ghost: [], show: 'cur', appear: [], fade: 1,
        interactive: spec.role !== 'cap'
      };
      return line;
    }
    function findPair(line, ps) {
      for (let i = 0; i < line.chars.length - 1; i++) if (line.chars[i] + line.chars[i + 1] === ps && !line.pairs[i].fixed) return i;
      return -1;
    }
    // Keep each designed error visible and legal: never collide, never land on the reference.
    function sanitizeError(line, i, units) {
      const p = line.pairs[i];
      let e = units / 1000;
      if (line.ref[i] + e < p.kmin + 0.012) {
        const room = (p.kmin + 0.014) - line.ref[i];       // most we can close (negative)
        if (room < 0 && Math.abs(room) >= Math.abs(e) * 0.6 && Math.abs(room) >= 0.022) e = room;
        else e = Math.abs(e);
      }
      return e;
    }
    function applyErrors(line, errs) {
      for (const [ps, u] of errs || []) {
        const i = findPair(line, ps);
        if (i < 0 || line.errIdx.includes(i)) continue;
        const e = sanitizeError(line, i, u);
        line.start[i] = Math.round((line.ref[i] + e) * 1000) / 1000;
        line.errIdx.push(i);
      }
      line.cur = line.start.slice();
      line.anim = line.start.slice();
    }
    // "Equal numbers": every pair gets the same distance at its narrowest point.
    function equalInkStart(line) {
      const cl = line.pairs.map((p, i) => line.ref[i] + p.dmin0);
      const sorted = cl.slice().sort((a, b) => a - b);
      const ceq = sorted[Math.floor(sorted.length / 2)];
      const start = line.pairs.map((p, i) => {
        if (p.fixed) return line.ref[i];
        let k = ceq - p.dmin0;
        const dev = Math.max(-0.11, Math.min(0.11, k - line.ref[i]));
        return Math.round((line.ref[i] + dev) * 1000) / 1000;
      });
      const errIdx = [];
      start.forEach((k, i) => { if (Math.abs(k - line.ref[i]) >= 0.022) errIdx.push(i); else start[i] = line.ref[i]; });
      return { start, errIdx };
    }
    function positions(line, ks) {
      const xs = [0];
      for (let i = 1; i < line.chars.length; i++) xs.push(xs[i - 1] + line.glyphs[i - 1].adv + ks[i - 1]);
      return xs;
    }
    function widthEm(line, ks) {
      const xs = positions(line, ks);
      const n = line.chars.length - 1;
      return xs[n] + line.glyphs[n].adv;
    }
    function inkBand(line) {
      let t = Infinity, b = -Infinity;
      for (const g of line.glyphs) { if (!g.ink) continue; t = Math.min(t, g.top); b = Math.max(b, g.bot); }
      if (!isFinite(t)) { t = BASE - MS * 0.7; b = BASE; }
      return { top: (t - BASE) / MS, bot: (b - BASE) / MS };   // em, relative to baseline
    }

    // ------------------------------------------------------------------
    // 06 · Scene rendering
    // ------------------------------------------------------------------
    let lines = [];
    let sel = null;            // { line, i }
    let hover = null;
    let marks = [];            // feedback markers
    function clearScene() {
      while (gType.firstChild) gType.removeChild(gType.firstChild);
      while (gGhost.firstChild) gGhost.removeChild(gGhost.firstChild);
      clearMarks();
      lines = [];
      sel = null; hover = null;
      showSel(false);
    }
    function mountLine(line, delay0) {
      line.nodes = line.chars.map((ch, i) => {
        const t = svgEl('text', { 'font-family': cssFam(line.face), 'font-weight': line.face.w, fill: C.ink }, gType);
        t.textContent = ch;
        return t;
      });
      line.appear = line.chars.map((ch, i) => ({ t: 0, delay: delay0 + i * 38 }));
      line.leaving = false;
      line.last = [];
    }
    function mountGhost(line, ks, color) {
      line.ghost.forEach(n => n.remove());
      line.ghostK = ks.slice();
      line.ghost = line.chars.map(ch => {
        const t = svgEl('text', { 'font-family': cssFam(line.face), 'font-weight': line.face.w, fill: color || C.grey, 'fill-opacity': '0.0' }, gGhost);
        t.textContent = ch;
        return t;
      });
      line.ghostAlpha = 0;
    }
    function lineX(line, i) {
      const xs = positions(line, line.anim);
      return line.ox + xs[i] * line.size;
    }
    function layoutLineX(line) {
      // centred on the measured advance width; centring makes every change open symmetrically
      line.ox = line.cx - widthEm(line, line.anim) * line.size / 2;
    }
    function gapCenter(line, i) {
      const xs = positions(line, line.anim);
      const a = line.glyphs[i], b = line.glyphs[i + 1];
      const l = xs[i] + (a.ink ? a.maxR : a.adv), r = xs[i + 1] + (b.ink ? b.minL : 0);
      return line.ox + (l + r) / 2 * line.size;
    }
    function airShape(line, i) {
      const p = line.pairs[i];
      if (!p.raw || !p.raw.overlap) return '';
      const xs = positions(line, line.anim);
      const s = line.size, A = line.glyphs[i], B = line.glyphs[i + 1];
      const xa0 = line.ox + xs[i] * s, xb0 = line.ox + xs[i + 1] * s;
      const k = line.anim[i];
      const dminNow = (p.dmin0 + k);
      const cap = (dminNow + DEPTH) * s;
      const left = [], right = [];
      const rows = p.raw.rows;
      const step = Math.max(1, Math.round(rows.length / 60));
      for (let j = 0; j < rows.length; j += step) {
        const y = rows[j];
        const xa = xa0 + A.R[y] * s;
        const xb = xb0 + B.L[y] * s;
        const w = Math.max(0, Math.min(xb - xa, cap));
        const yy = line.base + (y - BASE) / MS * s;
        left.push([xa, yy]); right.push([xa + w, yy]);
      }
      const yEnd = rows[rows.length - 1];
      if ((rows.length - 1) % step) {
        const xa = xa0 + A.R[yEnd] * s, xb = xb0 + B.L[yEnd] * s;
        const yy = line.base + (yEnd - BASE) / MS * s;
        left.push([xa, yy]); right.push([xa + Math.max(0, Math.min(xb - xa, cap)), yy]);
      }
      if (left.length < 2) return '';
      const pts = left.concat(right.reverse());
      return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
    }
    function showSel(on) {
      const o = on ? '1' : '0';
      selLine.setAttribute('opacity', o); selCapT.setAttribute('opacity', o); selCapB.setAttribute('opacity', o);
      if (!on) airPath.setAttribute('d', '');
    }
    function drawSel() {
      if (!sel) { showSel(false); return; }
      const { line, i } = sel;
      const x = gapCenter(line, i);
      const band = inkBand(line);
      const y0 = line.base + band.top * line.size - 10, y1 = line.base + band.bot * line.size + 10;
      selLine.setAttribute('x1', x); selLine.setAttribute('x2', x);
      selLine.setAttribute('y1', y0); selLine.setAttribute('y2', y1);
      selCapT.setAttribute('d', `M${x - 5} ${y0 - 7}L${x + 5} ${y0 - 7}L${x} ${y0}Z`);
      selCapB.setAttribute('d', `M${x - 5} ${y1 + 7}L${x + 5} ${y1 + 7}L${x} ${y1}Z`);
      airPath.setAttribute('d', airShape(line, i));
      showSel(true);
    }
    function drawHover() {
      if (!hover || (sel && sel.line === hover.line && sel.i === hover.i) || !inputOpen()) { hoverLine.setAttribute('opacity', '0'); return; }
      const { line, i } = hover;
      const x = gapCenter(line, i), band = inkBand(line);
      hoverLine.setAttribute('x1', x); hoverLine.setAttribute('x2', x);
      hoverLine.setAttribute('y1', line.base + band.top * line.size - 6);
      hoverLine.setAttribute('y2', line.base + band.bot * line.size + 6);
      hoverLine.setAttribute('opacity', '0.9');
    }
    function clearMarks() { while (gMarks.firstChild) gMarks.removeChild(gMarks.firstChild); marks = []; }
    function addMark(line, i, label, good) {
      const g = svgEl('g', {}, gMarks);
      const t = svgEl('text', {
        'font-family': cssFam(FACES.mono), 'font-size': '11', 'text-anchor': 'middle', fill: good ? C.greenInk : C.red, 'letter-spacing': '0.5'
      }, g);
      t.textContent = label;
      const tick = svgEl('line', { stroke: good ? C.greenInk : C.red, 'stroke-width': '1.2' }, g);
      marks.push({ line, i, g, t, tick, a: 0 });
    }
    function drawMarks(dt) {
      for (let j = 0; j < marks.length; j++) {
        const m = marks[j];
        m.a = Math.min(1, m.a + dt / 300);
        const x = gapCenter(m.line, m.i);
        const band = inkBand(m.line);
        const y = m.line.base + Math.max(band.bot, 0.02) * m.line.size;
        const off = m.line.role === 'head' || m.line.role === 'word' ? 26 : 18;
        // stagger labels that would collide
        let lift = 0;
        for (let q = 0; q < j; q++) if (marks[q].line === m.line && Math.abs(gapCenter(m.line, marks[q].i) - x) < 34) lift += 14;
        m.t.setAttribute('x', x.toFixed(1)); m.t.setAttribute('y', (y + off + lift).toFixed(1));
        m.tick.setAttribute('x1', x); m.tick.setAttribute('x2', x);
        m.tick.setAttribute('y1', y + 5); m.tick.setAttribute('y2', y + off - 12 + lift);
        m.g.setAttribute('opacity', m.a.toFixed(2));
      }
    }

    function renderLines(dt) {
      const rate = 1 - Math.exp(-dt / (dragging ? 28 : 75));
      for (const line of lines) {
        const target = line.show === 'ref' ? line.ref : line.cur;
        for (let i = 0; i < line.anim.length; i++) {
          const d = target[i] - line.anim[i];
          line.anim[i] = Math.abs(d) < 0.00005 ? target[i] : line.anim[i] + d * rate;
        }
        layoutLineX(line);
        const xs = positions(line, line.anim);
        const s = line.size;
        for (let i = 0; i < line.nodes.length; i++) {
          const n = line.nodes[i], ap = line.appear[i];
          if (ap.t < 1) {
            if (ap.delay > 0) ap.delay -= dt;
            else ap.t = Math.min(1, ap.t + dt / 520);
          }
          const e = 1 - Math.pow(1 - Math.max(0, ap.t), 3);
          let x = line.ox + xs[i] * s;
          let y = line.base + (1 - e) * s * 0.14;
          let op = e;
          if (line.leaving) {
            const lt = Math.max(0, Math.min(1, (line.leaveT - i * 26) / 380));
            const le = lt * lt;
            x -= le * s * 0.35; op *= 1 - lt;
          }
          const key = x.toFixed(2) + '|' + y.toFixed(2) + '|' + op.toFixed(3) + '|' + s;
          if (line.last[i] !== key) {
            line.last[i] = key;
            n.setAttribute('x', x.toFixed(2)); n.setAttribute('y', y.toFixed(2));
            n.setAttribute('font-size', s.toFixed(2));
            n.setAttribute('fill-opacity', op.toFixed(3));
          }
        }
        if (line.leaving) line.leaveT += dt;
        if (line.ghost.length) {
          const gw = widthEm(line, line.ghostK);
          const gox = line.cx - gw * s / 2;
          const gxs = positions(line, line.ghostK);
          line.ghostAlpha = Math.min(line.ghostTarget || 0, line.ghostAlpha + dt / 500);
          for (let i = 0; i < line.ghost.length; i++) {
            const n = line.ghost[i];
            n.setAttribute('x', (gox + gxs[i] * s).toFixed(2));
            n.setAttribute('y', line.base.toFixed(2));
            n.setAttribute('font-size', s.toFixed(2));
            n.setAttribute('fill-opacity', (line.leaving ? 0 : line.ghostAlpha).toFixed(3));
          }
        }
      }
      drawSel(); drawHover(); drawMarks(dt);
    }

    // ------------------------------------------------------------------
    // 07 · Audio (tiny synthesized ticks; the game is complete in silence)
    // ------------------------------------------------------------------
    let ac = null, master = null, lastTick = 0;
    function audio() {
      if (save.muted || !caps.audio) return null;
      if (!ac) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ac = new AC();
          master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
        } catch (e) { ac = null; return null; }
      }
      if (ac.state === 'suspended') ac.resume().catch(() => { });
      return ac;
    }
    ctx.onDestroy(() => { try { if (ac) ac.close(); } catch (e) { } });
    function tone(freq, dur, opt) {
      const a = audio(); if (!a) return;
      const o = opt || {};
      const t0 = a.currentTime + (o.at || 0);
      const osc = a.createOscillator(), g = a.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.12, t0 + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    function click(vol, hp) {
      const a = audio(); if (!a) return;
      const len = Math.floor(a.sampleRate * 0.012);
      const buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp || 2400; g.gain.value = vol || 0.3;
      src.connect(f); f.connect(g); g.connect(master); src.start();
    }
    const sfx = {
      select() { click(0.35, 3000); tone(2100, 0.035, { vol: 0.05 }); },
      adjust() { const now = performance.now(); if (now - lastTick < 34) return; lastTick = now; click(0.16, 4200); },
      submit() { tone(150, 0.16, { to: 80, vol: 0.22 }); click(0.2, 1500); },
      excellent() { tone(784, 0.5, { vol: 0.09 }); tone(1175, 0.6, { vol: 0.07, at: 0.08 }); tone(1568, 0.7, { vol: 0.04, at: 0.16 }); },
      good() { tone(659, 0.35, { vol: 0.08 }); tone(988, 0.4, { vol: 0.05, at: 0.07 }); },
      miss() { tone(330, 0.25, { type: 'triangle', to: 247, vol: 0.07 }); },
      next() { click(0.12, 900); },
      over() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, { vol: 0.06, at: i * 0.09 })); }
    };
    function haptic(kind) { if (caps.haptics) { try { ctx.platform.haptic(kind); } catch (e) { } } }
    function paintMute() { H.mute.innerHTML = save.muted ? SOUND_OFF : SOUND_ON; H.mute.setAttribute('aria-label', save.muted ? 'Sound off' : 'Sound on'); }
    paintMute();
    if (!caps.audio) H.mute.style.display = 'none';

    // ------------------------------------------------------------------
    // 08 · Layout
    // ------------------------------------------------------------------
    let L = {};   // layout rects
    function area() { return ctx.contentSafeArea || ctx.safeArea || { top: 0, right: 0, bottom: 0, left: 0 }; }
    function layout() {
      const W = ctx.width, Hh = ctx.height, a = area();
      const g = W < 420 ? 18 : 24;
      const colW = Math.min(W - 2 * g - a.left - a.right, 640);
      const x0 = Math.round((W - colW) / 2 + (a.left - a.right) / 2);
      const top0 = a.top + 14;
      const bottom0 = Hh - a.bottom - 10;
      L = { W, H: Hh, g, colW, x0, top0, bottom0 };
      svg.setAttribute('width', W); svg.setAttribute('height', Hh);
      svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
      Object.assign(top.style, { left: x0 + 'px', width: colW + 'px', top: top0 + 'px' });
      Object.assign(rule.style, { left: x0 + 'px', width: colW + 'px', top: (top0 + 44) + 'px' });
      Object.assign(levelBar.style, { left: x0 + 'px', width: colW + 'px', top: (top0 + 54) + 'px' });
      const footH = 54 + 13;
      Object.assign(foot.style, { left: x0 + 'px', width: colW + 'px', top: (bottom0 - footH) + 'px' });
      const adjH = 74;
      L.adjTop = bottom0 - footH - 18 - adjH;
      Object.assign(adj.style, { left: x0 + 'px', width: colW + 'px', top: L.adjTop + 'px' });
      L.stageTop = top0 + 78;
      L.msgH = 46;
      L.stageBot = L.adjTop - L.msgH - 14;
      Object.assign(msg.style, { left: x0 + 'px', width: colW + 'px', top: (L.stageBot + 6) + 'px' });
      // intro
      L.introTitleTop = top0 + 66;
      Object.assign(I.box.style, { left: x0 + 'px', width: colW + 'px', top: top0 + 'px', height: (bottom0 - top0) + 'px' });
      const tagTop = I.tag.getBoundingClientRect().top - root.getBoundingClientRect().top;
      L.introStageBot = (tagTop > 0 ? tagTop : bottom0 - 330) - 28;
      Object.assign(loading.style, { left: x0 + 'px', top: (L.introStageBot + 4) + 'px' });
      // result card
      Object.assign(O.card.style, { left: x0 + 'px', width: colW + 'px', top: (top0 + 50) + 'px', height: (bottom0 - top0 - 50 - 70) + 'px' });
      Object.assign(O.btns.style, { left: x0 + 'px', width: colW + 'px', top: (bottom0 - 54) + 'px' });
      O.big.style.fontSize = Math.min(120, colW * 0.26, (bottom0 - top0) * 0.12) + 'px';
      placeLines();
    }

    // Fit lines into the current stage area.
    function placeLines() {
      if (!lines.length || !L.W) return;
      const sc = scene;
      if (sc === 'intro') return placeIntro();
      const x0 = L.x0, colW = L.colW;
      const top = L.stageTop, bot = L.stageBot, hh = bot - top;
      const cx = x0 + colW / 2;
      if (mode === 'quick' && lines.length === 2) {
        const avail = colW - 34;
        const slotH = hh / 2;
        let s = Infinity;
        for (const ln of lines) s = Math.min(s, avail / maxWidthEm(ln), slotH * 0.62 / capEm(ln));
        lines.forEach((ln, j) => {
          ln.size = s; ln.cx = cx + 14;
          const band = inkBand(ln);
          const mid = top + slotH * (j + 0.5);
          ln.base = mid - (band.top + band.bot) / 2 * s;
          ln.labelY = ln.base;
        });
        return;
      }
      if (lines.length === 1) {
        const ln = lines[0];
        const s = Math.min(colW * 0.97 / maxWidthEm(ln), hh * 0.55 / capEm(ln), 260);
        ln.size = s; ln.cx = cx;
        const band = inkBand(ln);
        ln.base = top + hh * 0.52 - (band.top + band.bot) / 2 * s;
        return;
      }
      // specimen: head / sub / caption
      const head = lines.find(l => l.role === 'head'), sub = lines.find(l => l.role === 'sub'), capL = lines.find(l => l.role === 'cap');
      let sH = Math.min(colW * 0.96 / maxWidthEm(head), hh * 0.42 / capEm(head), 240);
      let sS = Math.min(colW * 0.94 / maxWidthEm(sub), sH * 0.46);
      let sC = Math.max(10, Math.min(13, colW * 0.92 / maxWidthEm(capL)));
      const bH = inkBand(head), bS = inkBand(sub), bC = inkBand(capL);
      const lead = Math.max(0.5 * sH, 44);
      const total = (bH.bot - bH.top) * sH + lead + (bS.bot - bS.top) * sS + 48 + sC;
      const y0 = top + Math.max(0, (hh - total) / 2);
      head.size = sH; head.cx = cx; head.base = y0 - bH.top * sH;
      sub.size = sS; sub.cx = cx; sub.base = head.base + bH.bot * sH + lead - bS.top * sS;
      capL.size = sC; capL.cx = cx; capL.base = sub.base + bS.bot * sS + 48 + sC * 0.7;
    }
    function maxWidthEm(ln) { return Math.max(widthEm(ln, ln.ref), widthEm(ln, ln.start)) * 1.08 + 0.06; }
    function capEm(ln) { const b = inkBand(ln); return Math.max(0.5, b.bot - b.top); }

    // ------------------------------------------------------------------
    // 09 · Game state
    // ------------------------------------------------------------------
    const ST = { INTRO: 'INTRO', OBSERVE: 'OBSERVE', SELECT_PAIR: 'SELECT_PAIR', ADJUST: 'ADJUST', SUBMIT: 'SUBMIT', FEEDBACK: 'FEEDBACK', ROUND_COMPLETE: 'ROUND_COMPLETE', GAME_OVER: 'GAME_OVER' };
    let state = ST.INTRO;
    let scene = 'intro';
    let mode = null;           // 'fix' | 'quick' | 'spec'
    let rounds = [], ri = 0, round = null;
    let run = null;
    let engineReady = false;
    let dragging = false;
    let timeLeft = 0;
    let attempt = 0;
    const scoreTrack = ctx.game && ctx.game.score ? ctx.game.score() : null;
    const inputOpen = () => state === ST.SELECT_PAIR || state === ST.ADJUST;
    function setState(s) {
      state = s;
      root.setAttribute('data-state', s);
      refreshControls();
    }
    function newRun() {
      return { score: 0, rounds: 0, correct: 0, streak: 0, bestStreak: 0, accSum: 0, accN: 0, highest: 0, showcase: null, history: [] };
    }

    function pick(arr, n, used) {
      const pool = arr.filter(x => !used || !used.has(typeof x === 'string' ? x : x.text));
      const out = [];
      while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      if (used) out.forEach(x => used.add(typeof x === 'string' ? x : x.text));
      return out;
    }
    function buildCampaign() {
      const used = new Set();
      const R = [];
      pick(BANK.l1, 2, used).forEach(w => R.push({ kind: 'word', level: 1, w }));
      pick(BANK.l2, 2, used).forEach(w => R.push({ kind: 'word', level: 2, w }));
      pick(BANK.l3a, 1, used).forEach(w => R.push({ kind: 'word', level: 3, w }));
      pick(BANK.l3b, 1, used).forEach(w => R.push({ kind: 'word', level: 3, w }));
      R.push({ kind: 'optical', level: 4, cands: BANK.l4.filter(w => !used.has(w)).sort(() => Math.random() - 0.5) });
      pick(BANK.l5serif, 1, used).forEach(w => R.push({ kind: 'word', level: 5, w }));
      pick(BANK.l5other, 1, used).forEach(w => R.push({ kind: 'word', level: 5, w }));
      pick(BANK.l6, 2, used).forEach(w => R.push({ kind: 'word', level: 6, w, timer: 20 }));
      pick(SPECIMENS, 1).forEach(sp => R.push({ kind: 'spec', level: 7, sp }));
      return R;
    }
    function buildQuick() {
      const all = [].concat(BANK.l1, BANK.l2, BANK.l3a, BANK.l5serif, BANK.l5other, BANK.l6);
      const seen = new Set();
      const words = all.filter(w => { const k = w.text + w.face; if (seen.has(k)) return false; seen.add(k); return true; });
      const chosen = pick(words, 8);
      return chosen.map((w, j) => ({ kind: 'ab', level: 0, w, n: j, mag: Math.round(100 - j * 9.5) }));
    }
    function buildSpec() {
      return pick(SPECIMENS, 3).map(sp => ({ kind: 'spec', level: 7, sp }));
    }

    // ------------------------------------------------------------------
    // 10 · Intro
    // ------------------------------------------------------------------
    let introLines = [];
    function showIntro() {
      attempt++;
      scene = 'intro'; mode = null;
      setState(ST.INTRO);
      clearScene();
      intro.classList.remove('off'); over.classList.add('off');
      H.meta.style.visibility = 'hidden';
      levelBar.style.opacity = '0';
      msg.style.opacity = '0';
      adj.classList.add('off');
      foot.style.display = 'none';
      rule.style.transform = 'scaleX(1)';
      const unlocked = save.maxLevel >= 5;
      I.spec.disabled = !unlocked;
      I.specD.textContent = unlocked ? 'Headline, line, caption. Fix the whole page.' : 'Unlocks when Fix the Word reaches Level 5.';
      I.spec.querySelector('.a').textContent = unlocked ? '→' : '◦';
      I.best.textContent = save.best > 0 ? 'Best ' + save.best.toLocaleString('en-US') : 'Nº 01 · Optical spacing';
      if (!engineReady) return;
      // The title sets itself: it arrives badly spaced and kerns into place.
      const k = makeLine({ text: 'KERN', face: 'grotesk', role: 'title' });
      const t = makeLine({ text: 'THIS', face: 'grotesk', role: 'title' });
      k.start = k.ref.map((v, i) => v + [0.16, -0.0, 0.12][i]);
      t.start = t.ref.map((v, i) => v + [0.03, 0.14, -0.0][i]);
      k.start[1] = Math.max(k.pairs[1].kmin + 0.012, k.ref[1] - 0.05);
      t.start[2] = Math.max(t.pairs[2].kmin + 0.012, t.ref[2] - 0.045);
      for (const ln of [k, t]) { ln.cur = ln.start.slice(); ln.anim = ln.start.slice(); }
      lines = [k, t]; introLines = lines;
      mountLine(k, 80); mountLine(t, 260);
      placeIntro();
      const myAttempt = attempt;
      ctx.timeout(() => {
        if (myAttempt !== attempt || scene !== 'intro') return;
        for (const ln of introLines) ln.cur = ln.ref.slice();
      }, 1300);
    }
    function placeIntro() {
      if (!introLines.length) return;
      const [k, t] = introLines;
      const top = L.introTitleTop, bot = L.introStageBot;
      const hh = Math.max(80, bot - top);
      const s = Math.min(L.colW * 1.0 / Math.max(maxWidthEm(k), maxWidthEm(t)), hh / 1.55, 300);
      const bk = inkBand(k);
      for (const ln of introLines) { ln.size = s; ln.cx = L.x0 + L.colW / 2; }
      k.base = top - bk.top * s;
      t.base = k.base + s * 0.8;
    }

    // ------------------------------------------------------------------
    // 11 · Rounds
    // ------------------------------------------------------------------
    function startMode(m) {
      if (!engineReady) return;
      attempt++;
      mode = m;
      try { ctx.platform.start({ mode: m }); } catch (e) { }
      if (scoreTrack) scoreTrack.reset({ reason: 'new run' });
      run = newRun();
      rounds = m === 'fix' ? buildCampaign() : m === 'quick' ? buildQuick() : buildSpec();
      ri = -1;
      intro.classList.add('off'); over.classList.add('off');
      H.meta.style.visibility = 'visible';
      foot.style.display = '';
      buildTicks();
      setScore(0);
      // the intro title leaves, then round one enters
      leaveLines(() => nextRound());
      setState(ST.ROUND_COMPLETE);
      sfx.next();
    }
    function leaveLines(done) {
      const myAttempt = attempt;
      for (const ln of lines) { ln.leaving = true; ln.leaveT = 0; }
      showSel(false); clearMarks();
      const longest = lines.reduce((m, l) => Math.max(m, l.chars.length), 0);
      ctx.timeout(() => { if (myAttempt === attempt) done(); }, lines.length ? 380 + longest * 26 : 0);
    }
    function buildTicks() {
      F.ticks.innerHTML = rounds.map(() => '<i></i>').join('');
    }
    function paintTicks() {
      const t = F.ticks.children;
      for (let j = 0; j < t.length; j++) {
        const h = run.history[j];
        t[j].className = j === ri && state !== ST.GAME_OVER ? 'now' : h ? (h.correct ? 'done' : 'miss') : '';
      }
    }
    function setScore(v) {
      run.score = v;
      H.score.textContent = v.toLocaleString('en-US');
      if (scoreTrack) scoreTrack.set(v);
    }
    function nextRound() {
      ri++;
      if (ri >= rounds.length) return gameOver();
      round = rounds[ri];
      round.resetUsed = false;
      round.touched = new Set();
      scene = 'play';
      clearScene();
      introLines = [];
      if (round.kind === 'word') {
        const ln = makeLine({ text: round.w.text, face: round.w.face, role: 'word' });
        applyErrors(ln, round.w.err);
        lines = [ln];
      } else if (round.kind === 'optical') {
        let chosen = null;
        for (const w of round.cands) {
          const ln = makeLine({ text: w, face: 'grotesk', role: 'word' });
          const eq = equalInkStart(ln);
          if (eq.errIdx.length >= 2 && eq.errIdx.length <= 4) { ln.start = eq.start; ln.errIdx = eq.errIdx; chosen = ln; break; }
          if (!chosen && eq.errIdx.length >= 1) { ln.start = eq.start; ln.errIdx = eq.errIdx; chosen = ln; }
        }
        if (!chosen) { chosen = makeLine({ text: 'MOTION', face: 'grotesk', role: 'word' }); applyErrors(chosen, [['OT', 55], ['IO', 45]]); }
        chosen.cur = chosen.start.slice(); chosen.anim = chosen.start.slice();
        lines = [chosen];
      } else if (round.kind === 'spec') {
        lines = round.sp.lines.map(spec => { const ln = makeLine(spec); if (spec.err) applyErrors(ln, spec.err); return ln; });
      } else if (round.kind === 'ab') {
        const base = makeLine({ text: round.w.text, face: round.w.face, role: 'word' });
        const bad = makeLine({ text: round.w.text, face: round.w.face, role: 'word' });
        // choose the flaw: designed errors scaled to this round, or the "equal numbers" setting
        let why = null;
        const eq = equalInkStart(bad);
        if (round.n % 3 === 2 && eq.errIdx.length >= 2) {
          bad.start = eq.start; bad.errIdx = eq.errIdx; bad.cur = bad.start.slice(); bad.anim = bad.start.slice();
          why = { kind: 'equal' };
        } else {
          const errs = round.w.err.slice(0, round.n < 4 ? 1 : 2).map(([p, u]) => [p, Math.sign(u) * Math.max(28, Math.round(Math.abs(u) / 70 * round.mag))]);
          applyErrors(bad, errs);
          why = { kind: 'err' };
        }
        const goodFirst = Math.random() < 0.5;
        lines = goodFirst ? [base, bad] : [bad, base];
        round.good = goodFirst ? 0 : 1;
        round.why = why;
        round.bad = bad;
      }
      lines.forEach((ln, j) => mountLine(ln, 60 + j * 160));
      placeLines();
      if (round.kind === 'ab') mountAbLabels();
      // HUD
      H.round.textContent = (mode === 'spec' ? 'Plate ' : 'Round ') + pad2(ri + 1) + ' / ' + pad2(rounds.length);
      const lv = LEVELS[round.level];
      if (mode === 'quick') setLevel('Which looks better?', 'Tap A or B');
      else if (round.kind === 'spec') setLevel(mode === 'spec' ? 'Perfect Specimen' : 'Level 7 — ' + lv.name, 'Plate Nº ' + round.sp.no);
      else setLevel('Level ' + lv.n + ' — ' + lv.name, faceLabel(lines[0].face));
      timeLeft = round.timer || 0;
      F.timer.style.display = round.timer ? 'block' : 'none';
      F.timerBar.style.transform = 'scaleX(1)';
      setMsg(round.kind === 'ab' ? 'Which one is spaced better?' : round.kind === 'spec' ? 'This page has a few bad gaps. Fix the composition.' :
        round.kind === 'optical' ? 'Every gap here is numerically equal. Does it <b>look</b> equal?' : 'Something feels off. Fix the spacing.',
        round.timer ? round.timer + ' seconds. Go.' : ri === 0 && mode === 'fix' ? 'Tap between two letters to select a gap.' : '');
      adj.classList.add('off');
      F.cmp.style.display = 'none';
      F.goLabel.textContent = round.kind === 'ab' ? 'CHOOSE' : 'CHECK';
      F.go.classList.remove('red');
      setState(ST.OBSERVE);
      paintTicks();
      const myAttempt = attempt;
      const longest = lines.reduce((m, l) => Math.max(m, l.chars.length), 0);
      ctx.timeout(() => { if (myAttempt === attempt && state === ST.OBSERVE) setState(ST.SELECT_PAIR); }, 380 + longest * 38 + (lines.length - 1) * 160);
    }
    const pad2 = n => (n < 10 ? '0' : '') + n;
    const faceLabel = f => f.name + ' ' + f.style;
    function setLevel(a, b) { levelBar.children[0].textContent = a; levelBar.children[1].textContent = b; levelBar.style.opacity = '1'; }
    function setMsg(main, sub) { msg.innerHTML = main + (sub ? '<span class="kt-sub">' + sub + '</span>' : ''); msg.style.opacity = '1'; }

    let abLabels = [];
    function mountAbLabels() {
      abLabels = lines.map((ln, j) => {
        const t = svgEl('text', { 'font-family': cssFam(FACES.mono), 'font-size': '11', fill: C.grey, 'letter-spacing': '1' }, gMarks);
        t.textContent = j === 0 ? 'A' : 'B';
        return t;
      });
      positionAbLabels();
    }
    function positionAbLabels() {
      abLabels.forEach((t, j) => {
        const ln = lines[j]; if (!ln) return;
        const band = inkBand(ln);
        t.setAttribute('x', L.x0); t.setAttribute('y', ln.base + band.top * ln.size + 10);
      });
    }

    // ------------------------------------------------------------------
    // 12 · Selection & adjustment
    // ------------------------------------------------------------------
    function nearestGap(x, y) {
      let best = null, bd = Infinity;
      for (const ln of lines) {
        if (!ln.interactive) continue;
        const band = inkBand(ln);
        const yt = ln.base + band.top * ln.size, yb = ln.base + band.bot * ln.size;
        const pad = Math.max(26, ln.size * 0.35);
        const dy = y < yt - pad ? yt - pad - y : y > yb + pad ? y - yb - pad : 0;
        if (dy > 0 && lines.length > 1) continue;
        for (let i = 0; i < ln.pairs.length; i++) {
          if (ln.pairs[i].fixed) continue;
          const d = Math.abs(gapCenter(ln, i) - x) + dy * 3;
          if (d < bd) { bd = d; best = { line: ln, i }; }
        }
      }
      return best;
    }
    function lineAt(x, y) {
      let best = -1, bd = Infinity;
      lines.forEach((ln, j) => {
        const band = inkBand(ln);
        const yc = ln.base + (band.top + band.bot) / 2 * ln.size;
        const d = Math.abs(y - yc);
        if (d < bd) { bd = d; best = j; }
      });
      return best;
    }
    function select(g) {
      if (!g) return;
      const same = sel && sel.line === g.line && sel.i === g.i;
      sel = g;
      if (!same) { sfx.select(); haptic('light'); }
      if (state !== ST.ADJUST) setState(ST.ADJUST);
      try { ctx.platform.interact({ type: 'select' }); } catch (e) { }
      paintAdjust();
      if (!round.touched.size) setMsg('Drag to open or close the gap.', 'Use − and + for fine steps. Tap another gap any time.');
    }
    function setK(v, fromUser) {
      if (!sel) return;
      const { line, i } = sel;
      const p = line.pairs[i];
      const nv = Math.max(p.kmin, Math.min(p.kmax + Math.max(0, line.start[i] - line.ref[i]), v));
      const q = Math.round(nv * 1000) / 1000;
      if (q !== line.cur[i]) {
        const crossed = Math.floor(line.cur[i] * 200) !== Math.floor(q * 200);
        line.cur[i] = q;
        if (crossed) sfx.adjust();
        if (fromUser && !round.touched.has(line.spec.text + i)) {
          round.touched.add(line.spec.text + i);
          if (round.touched.size === 1) setMsg('Looks right? Press <b>CHECK</b>.', 'Or keep looking — there may be more than one.');
        }
      }
      paintAdjust();
    }
    function paintAdjust() {
      if (!sel || round.kind === 'ab') { adj.classList.add('off'); return; }
      adj.classList.remove('off');
      const { line, i } = sel;
      A.pair.innerHTML = esc(line.chars[i]) + '<i>|</i>' + esc(line.chars[i + 1]);
      const delta = Math.round((line.cur[i] - line.start[i]) * 1000);
      A.val.textContent = delta === 0 ? 'unchanged' : (delta > 0 ? '+' : '−') + Math.abs(delta) + ' · ' + (delta > 0 ? 'looser' : 'tighter');
      A.ruler.style.transform = 'translateX(' + (line.cur[i] * 1000 * 1.6).toFixed(1) + 'px)';
    }
    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

    // pointer on the type
    let pd = null;
    function localXY(e) { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function inStage(p) {
      if (scene !== 'play') return false;
      return p.y >= L.stageTop - 10 && p.y <= L.stageBot + 8;
    }
    ctx.listen(svg, 'pointerdown', e => {
      const p = localXY(e);
      if (!inStage(p)) return;
      audio();
      if (round && round.kind === 'ab') {
        if (state === ST.SELECT_PAIR || state === ST.ADJUST) chooseAB(lineAt(p.x, p.y));
        return;
      }
      if (!inputOpen()) return;
      const g = nearestGap(p.x, p.y);
      if (!g) return;
      e.preventDefault();
      select(g);
      pd = { id: e.pointerId, x0: p.x, k0: g.line.cur[g.i], moved: false };
      try { svg.setPointerCapture(e.pointerId); } catch (er) { }
    });
    ctx.listen(svg, 'pointermove', e => {
      const p = localXY(e);
      if (pd && e.pointerId === pd.id && sel && inputOpen()) {
        const dx = p.x - pd.x0;
        if (!pd.moved && Math.abs(dx) > 6) { pd.moved = true; dragging = true; pd.x0 = p.x; pd.k0 = sel.line.cur[sel.i]; return; }
        if (pd.moved) setK(pd.k0 + dx * 0.55 / sel.line.size, true);
        return;
      }
      if (e.pointerType === 'mouse' && scene === 'play' && round && round.kind !== 'ab' && inStage(p)) hover = nearestGap(p.x, p.y);
      else hover = null;
    });
    const endPd = e => { if (pd && e.pointerId === pd.id) { pd = null; dragging = false; } };
    ctx.listen(svg, 'pointerup', endPd);
    ctx.listen(svg, 'pointercancel', endPd);
    ctx.listen(svg, 'pointerleave', e => { if (e.pointerType === 'mouse') hover = null; });

    // fine track: a ruler you scrub
    let td = null;
    ctx.listen(A.track, 'pointerdown', e => {
      if (!sel || !inputOpen()) return;
      e.preventDefault();
      td = { id: e.pointerId, x0: e.clientX, k0: sel.line.cur[sel.i] };
      dragging = true;
      try { A.track.setPointerCapture(e.pointerId); } catch (er) { }
    });
    ctx.listen(A.track, 'pointermove', e => {
      if (!td || e.pointerId !== td.id || !sel || !inputOpen()) return;
      setK(td.k0 + (e.clientX - td.x0) / 1.6 / 1000, true);
    });
    const endTd = e => { if (td && e.pointerId === td.id) { td = null; dragging = false; } };
    ctx.listen(A.track, 'pointerup', endTd);
    ctx.listen(A.track, 'pointercancel', endTd);
    // − / + with hold-to-repeat (driven by the game loop)
    let nudgeHold = null;
    function tickNudge(dt) {
      if (!nudgeHold) return;
      if (!sel || !inputOpen()) { nudgeHold = null; return; }
      nudgeHold.wait -= dt;
      while (nudgeHold && nudgeHold.wait <= 0) { nudgeHold.wait += 70; setK(sel.line.cur[sel.i] + nudgeHold.d, true); }
    }
    A.nudges.forEach(b => {
      const stop = () => { if (nudgeHold && nudgeHold.b === b) nudgeHold = null; };
      ctx.listen(b, 'pointerdown', e => {
        if (!sel || !inputOpen()) return;
        e.preventDefault();
        const d = +b.dataset.d * 0.005;
        setK(sel.line.cur[sel.i] + d, true);
        nudgeHold = { b, d, wait: 380 };
      });
      ctx.listen(b, 'pointerup', stop); ctx.listen(b, 'pointercancel', stop); ctx.listen(b, 'pointerleave', stop);
    });

    // keyboard (desktop)
    ctx.listen(window, 'keydown', e => {
      if (scene !== 'play' || !round) return;
      if (e.key === 'Enter') { F.go.click(); return; }
      if (round.kind === 'ab') {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowUp') chooseAB(0);
        if (e.key === 'b' || e.key === 'B' || e.key === 'ArrowDown') chooseAB(1);
        return;
      }
      if (!inputOpen()) return;
      const all = [];
      lines.forEach(ln => ln.interactive && ln.pairs.forEach((p, i) => { if (!p.fixed) all.push({ line: ln, i }); }));
      if (e.key === 'Tab' || e.key === ']' || e.key === '[') {
        e.preventDefault();
        let idx = sel ? all.findIndex(g => g.line === sel.line && g.i === sel.i) : -1;
        idx = (idx + ((e.key === '[' || e.shiftKey) ? -1 : 1) + all.length) % all.length;
        select(all[idx]);
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && sel) {
        e.preventDefault();
        setK(sel.line.cur[sel.i] + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.02 : 0.005), true);
      }
    });

    // ------------------------------------------------------------------
    // 13 · Check & scoring
    // ------------------------------------------------------------------
    function pairScore(units, tol) {
      const t = units / tol;
      if (t <= 12) return 100;
      if (t <= 24) return 80;
      if (t <= 40) return 60;
      return Math.round(40 * Math.max(0, 1 - (t - 40) / 60));
    }
    function grade(acc) {
      return acc >= 95 ? ['Excellent', 'excellent'] : acc >= 78 ? ['Very close', 'good'] : acc >= 60 ? ['Acceptable', 'good'] : acc >= 30 ? ['Not quite', 'miss'] : ['Way off', 'miss'];
    }
    function describe(units) {
      const a = Math.abs(units);
      if (a <= 12) return 'spot on';
      const w = a <= 25 ? 'a hair' : a <= 45 ? 'a little' : 'too';
      return w + (units > 0 ? ' loose' : ' tight');
    }
    function check(auto) {
      if (!inputOpen() || round.kind === 'ab') return;
      setState(ST.SUBMIT);
      dragging = false; pd = null; td = null;
      sfx.submit(); haptic('medium');
      try { ctx.platform.interact({ type: 'check' }); } catch (e) { }
      const tol = LEVELS[round.level].tol;
      const evals = [];
      for (const ln of lines) {
        if (!ln.interactive) continue;
        ln.pairs.forEach((p, i) => {
          if (p.fixed) return;
          const err = Math.round((ln.cur[i] - ln.ref[i]) * 1000);
          const wasWrong = ln.errIdx.includes(i);
          const broke = !wasWrong && Math.abs(err) > 15;
          if (wasWrong || broke) evals.push({ ln, i, err, startErr: Math.round((ln.start[i] - ln.ref[i]) * 1000), s: pairScore(Math.abs(err), tol), wasWrong });
        });
      }
      const acc = evals.length ? Math.round(evals.reduce((a, e) => a + e.s, 0) / evals.length) : 100;
      const correct = acc >= 60;
      run.streak = correct ? run.streak + 1 : 0;
      run.bestStreak = Math.max(run.bestStreak, run.streak);
      let pts = round.kind === 'spec' ? acc * 2 : acc;
      const bonus = [];
      if (correct && run.streak > 1) { const b = 10 * Math.min(run.streak - 1, 5); pts += b; bonus.push('streak +' + b); }
      if (correct && !round.resetUsed && acc >= 80) { pts += 15; bonus.push('clean +15'); }
      if (correct && round.timer && timeLeft > 0) { const b = Math.round(timeLeft * 3); pts += b; bonus.push('speed +' + b); }
      run.rounds++; if (correct) run.correct++;
      run.accSum += acc; run.accN++;
      run.highest = Math.max(run.highest, round.level || 0);
      // best before/after for the scorecard: the largest real improvement
      for (const ln of lines) {
        if (!ln.interactive || !ln.errIdx.length) continue;
        const before = ln.errIdx.reduce((a, i) => a + Math.abs(ln.start[i] - ln.ref[i]), 0);
        const after = ln.errIdx.reduce((a, i) => a + Math.abs(ln.cur[i] - ln.ref[i]), 0);
        const gain = before - after;
        if (!run.showcase || gain > run.showcase.gain) run.showcase = { gain, text: ln.spec.text, fid: ln.fid, start: ln.start.slice(), cur: ln.cur.slice(), ref: ln.ref.slice() };
      }
      run.history[ri] = { correct, acc };
      setScore(run.score + pts);
      if (mode === 'fix' && round.level > save.maxLevel) { save.maxLevel = round.level; persist(); }
      // feedback choreography
      sel = null; showSel(false); hover = null;
      adj.classList.add('off');
      const [label, tone] = grade(acc);
      const myAttempt = attempt;
      if (!correct) {
        // a short, quiet shiver on the gaps that still need work
        for (const e of evals) if (e.s < 60) { e.ln.cur[e.i] += 0.012; }
        ctx.timeout(() => { if (myAttempt === attempt) for (const e of evals) if (e.s < 60) e.ln.cur[e.i] -= 0.012; }, 90);
      }
      ctx.timeout(() => {
        if (myAttempt !== attempt) return;
        for (const e of evals) addMark(e.ln, e.i, e.s >= 80 ? '✓ ' + e.ln.chars[e.i] + e.ln.chars[e.i + 1] : (e.err > 0 ? '+' : '−') + Math.abs(e.err), e.s >= 80);
        for (const ln of lines) if (ln.interactive) { mountGhost(ln, ln.cur, C.grey); ln.ghostTarget = correct && acc >= 95 ? 0 : 0.28; ln.show = 'ref'; }
        if (tone === 'excellent') { sfx.excellent(); haptic('success'); }
        else if (tone === 'good') sfx.good();
        else { sfx.miss(); haptic('warning'); }
        const worst = evals.slice().sort((a, b) => a.s - b.s)[0];
        const detail = !evals.length ? 'You left it as it was — and it was right.' :
          acc >= 95 ? 'Settled into the reference.' :
            worst ? worst.ln.chars[worst.i] + worst.ln.chars[worst.i + 1] + ' was ' + describe(worst.err) + '. Grey shows yours; black is the reference.' : '';
        setMsg('<b>' + label + '</b> · ' + acc + (bonus.length ? '<span class="kt-mono" style="color:#85847E;font-size:10px;margin-left:8px">' + bonus.join(' · ') + '</span>' : ''), detail);
        F.goLabel.textContent = ri + 1 >= rounds.length ? 'FINISH' : 'NEXT';
        F.go.classList.toggle('red', false);
        F.cmp.style.display = evals.length && acc < 95 ? 'flex' : 'none';
        F.cmp.textContent = 'Yours'; F.cmp.classList.remove('on');
        setState(ST.FEEDBACK);
        paintTicks();
        try { ctx.platform.milestone(correct ? 'round_correct' : 'round_missed', { round: ri + 1, accuracy: acc }); } catch (e) { }
      }, correct ? 260 : 420);
    }
    function chooseAB(j) {
      if (!(state === ST.SELECT_PAIR || state === ST.ADJUST) || j < 0) return;
      setState(ST.SUBMIT);
      try { ctx.platform.interact({ type: 'choose' }); } catch (e) { }
      sfx.submit(); haptic('light');
      const correct = j === round.good;
      run.streak = correct ? run.streak + 1 : 0;
      run.bestStreak = Math.max(run.bestStreak, run.streak);
      let pts = correct ? 100 : 0;
      if (correct && run.streak > 1) pts += 10 * Math.min(run.streak - 1, 5);
      run.rounds++; if (correct) run.correct++;
      run.accSum += correct ? 100 : 0; run.accN++;
      run.history[ri] = { correct, acc: correct ? 100 : 0 };
      setScore(run.score + pts);
      const bad = round.bad, goodLine = lines[round.good];
      // underline the choice; mark the flaw on the weaker one
      const myAttempt = attempt;
      ctx.timeout(() => {
        if (myAttempt !== attempt) return;
        const chosen = lines[j];
        const band = inkBand(chosen);
        const yU = chosen.base + band.bot * chosen.size + 8;
        const w = widthEm(chosen, chosen.anim) * chosen.size;
        const u = svgEl('line', { x1: chosen.cx - w / 2, x2: chosen.cx + w / 2, y1: yU, y2: yU, stroke: correct ? C.ink : C.red, 'stroke-width': '2' }, gMarks);
        marks.push({ line: chosen, i: 0, g: u, t: svgEl('text', {}, u), tick: svgEl('line', {}, u), a: 1, fixed: true });
        abLabels[round.good].textContent = (round.good === 0 ? 'A' : 'B') + ' ✓';
        abLabels[round.good].setAttribute('fill', C.greenInk);
        abLabels[1 - round.good].setAttribute('fill', C.red);
        // biggest flaw in the weaker setting
        let wi = bad.errIdx[0], wv = 0;
        for (const i of bad.errIdx) { const v = Math.abs(bad.start[i] - bad.ref[i]); if (v > wv) { wv = v; wi = i; } }
        const units = Math.round((bad.start[wi] - bad.ref[wi]) * 1000);
        sel = { line: bad, i: wi }; // air shape shows the pocket of white
        addMark(bad, wi, (units > 0 ? '+' : '−') + Math.abs(units), false);
        const letter = (round.good === 0 ? 'B' : 'A');
        const pairTxt = bad.chars[wi] + bad.chars[wi + 1];
        const exp = round.why.kind === 'equal' ? equalExplain(bad, wi) : pairExplain(bad, wi, units);
        if (correct) { sfx.good(); haptic('success'); } else { sfx.miss(); haptic('warning'); }
        setMsg('<b>' + (correct ? 'Good eye.' : 'Other one.') + '</b> In ' + letter + ', ' + esc(pairTxt) + ' is ' + (units > 0 ? 'too open' : 'too tight') + '.', exp);
        F.goLabel.textContent = ri + 1 >= rounds.length ? 'FINISH' : 'NEXT';
        setState(ST.FEEDBACK);
        paintTicks();
      }, 160);
    }
    function pairExplain(line, i, units) {
      const a = shapeOf(line.fid, line.chars[i], 'R'), b = shapeOf(line.fid, line.chars[i + 1], 'L');
      if (units < 0) return 'The letters crowd each other and make a dark spot in the word.';
      if (a === 'open' || b === 'open') return 'Diagonals and overhangs leave pockets of white, so these letters tuck closer than straight ones.';
      if (a === 'round' || b === 'round') return 'Curves only meet the gap at one point, so round letters sit a little closer than stems.';
      return 'Straight stems face each other all the way down, so even a small extra gap shows.';
    }
    function equalExplain(line, i) {
      return 'It gives every pair the same gap at its narrowest point. Equal numbers aren’t equal space — curves and diagonals end up looking looser.';
    }
    function toggleCompare() {
      if (state !== ST.FEEDBACK) return;
      const on = !F.cmp.classList.contains('on');
      F.cmp.classList.toggle('on', on);
      F.cmp.textContent = on ? 'Reference' : 'Yours';
      for (const ln of lines) {
        if (!ln.interactive || !ln.ghost.length) continue;
        ln.show = on ? 'cur' : 'ref';
        ln.ghostK = on ? ln.ref.slice() : ln.cur.slice();
      }
      sfx.next();
    }
    function advance() {
      if (state !== ST.FEEDBACK) return;
      setState(ST.ROUND_COMPLETE);
      sfx.next();
      abLabels = [];
      leaveLines(() => nextRound());
    }
    function doReset() {
      if (!inputOpen() || round.kind === 'ab') return;
      let changed = false;
      for (const ln of lines) { ln.cur.forEach((v, i) => { if (v !== ln.start[i]) changed = true; }); ln.cur = ln.start.slice(); }
      if (changed) { round.resetUsed = true; round.touched.clear(); sfx.next(); }
      paintAdjust();
    }
    function refreshControls() {
      const play = scene === 'play';
      F.go.disabled = !(play && (state === ST.ADJUST || state === ST.SELECT_PAIR || state === ST.FEEDBACK)) || (round && round.kind === 'ab' && state !== ST.FEEDBACK);
      F.reset.disabled = !(inputOpen() && round && round.kind !== 'ab');
      F.reset.style.visibility = round && round.kind === 'ab' ? 'hidden' : 'visible';
      if (state !== ST.FEEDBACK) F.cmp.style.display = 'none';
    }
    ctx.listen(F.go, 'click', () => {
      audio();
      if (state === ST.FEEDBACK) advance();
      else if (inputOpen()) check(false);
    });
    ctx.listen(F.reset, 'click', doReset);
    ctx.listen(F.cmp, 'click', toggleCompare);
    ctx.listen(H.mute, 'click', () => {
      save.muted = !save.muted; persist(); paintMute();
      if (!save.muted) { audio(); sfx.select(); }
    });
    I.buttons.forEach(b => ctx.listen(b, 'click', () => { if (!b.disabled) { audio(); startMode(b.dataset.mode); } }));
    ctx.listen(O.again, 'click', () => { audio(); startMode(mode || 'fix'); });
    ctx.listen(O.menu, 'click', () => { audio(); sfx.next(); showIntro(); });

    // ------------------------------------------------------------------
    // 14 · Game over: the scorecard
    // ------------------------------------------------------------------
    function gameOver() {
      scene = 'over';
      setState(ST.GAME_OVER);
      clearScene();
      paintTicks();
      const acc = run.accN ? Math.round(run.accSum / run.accN) : 0;
      const prevBest = mode === 'quick' ? save.quickBest : save.best;
      const pb = run.score > prevBest;
      if (mode === 'quick') { if (pb) save.quickBest = run.score; }
      else if (mode === 'fix' && pb) save.best = run.score;
      persist();
      O.big.textContent = run.score.toLocaleString('en-US');
      O.pb.textContent = pb && prevBest > 0 ? 'New personal best' : mode === 'quick' ? 'Which Looks Better?' : mode === 'spec' ? 'Perfect Specimen' : 'Fix the Word';
      O.pb.style.color = pb && prevBest > 0 ? C.red : C.grey;
      const lvl = LEVELS[run.highest];
      const rows = [
        ['Accuracy', acc + '%'],
        ['Rounds completed', run.rounds + ' / ' + rounds.length],
        ['Correct', String(run.correct)],
        ['Best streak', String(run.bestStreak)]
      ];
      if (mode === 'fix' && lvl) rows.push(['Highest level', lvl.n + ' · ' + lvl.name]);
      O.rows.innerHTML = rows.map(r => '<div class="kt-row"><span class="kt-mono">' + r[0] + '</span><span class="v">' + esc(r[1]) + '</span></div>').join('');
      renderBeforeAfter();
      O.board.innerHTML = '';
      over.classList.remove('off');
      intro.classList.add('off');
      foot.style.display = 'none';
      adj.classList.add('off'); msg.style.opacity = '0'; levelBar.style.opacity = '0';
      H.meta.style.visibility = 'hidden';
      sfx.over(); haptic('success');
      try { ctx.platform.complete({ score: run.score, mode, accuracy: acc }); } catch (e) { }
      if (mode === 'fix') submitAndBoard(run.score);
      const myAttempt = attempt;
      ctx.timeout(() => {
        if (myAttempt !== attempt || disposed) return;
        try { if (ctx.pulse && ctx.pulse.complete) ctx.pulse.complete({ score: run.score, mode: mode === 'fix' ? 'Fix the Word' : mode === 'quick' ? 'Which Looks Better?' : 'Perfect Specimen', level: run.highest || undefined, result: acc + '% accuracy' }); } catch (e) { }
      }, 900);
    }
    function renderBeforeAfter() {
      const sc = run.showcase;
      O.ba.innerHTML = '';
      if (!sc || sc.gain <= 0.005) return;
      const W = L.colW;
      const s0 = makeLine({ text: sc.text, face: sc.fid, role: 'word' });
      const wMax = Math.max(widthEm(s0, sc.start), widthEm(s0, sc.cur));
      const size = Math.min(54, (W - 70) / wMax);
      const band = inkBand(s0);
      const rowH = (band.bot - band.top) * size + 14;
      const svgB = svgEl('svg', { height: (rowH * 2 + 6).toFixed(0), viewBox: `0 0 ${W} ${(rowH * 2 + 6).toFixed(0)}` });
      [['BEFORE', sc.start, C.grey], ['AFTER', sc.cur, C.ink]].forEach(([lab, ks, col], j) => {
        const base = j * rowH + 8 - band.top * size;
        const t = svgEl('text', { x: 0, y: base, 'font-family': cssFam(FACES.mono), 'font-size': '9', fill: j ? C.red : C.grey, 'letter-spacing': '1.2' }, svgB);
        t.textContent = lab;
        const xs = positions(s0, ks);
        s0.chars.forEach((ch, i) => {
          const g = svgEl('text', { x: (70 + xs[i] * size).toFixed(2), y: base.toFixed(2), 'font-family': cssFam(s0.face), 'font-weight': s0.face.w, 'font-size': size.toFixed(2), fill: col }, svgB);
          g.textContent = ch;
        });
        if (j === 0) svgEl('line', { x1: 0, x2: W, y1: rowH + 3, y2: rowH + 3, stroke: C.ink, 'stroke-opacity': '0.18' }, svgB);
      });
      O.ba.appendChild(svgB);
    }
    function submitAndBoard(value) {
      const owner = attempt;
      O.board.innerHTML = '<div class="kt-mono" style="color:#85847E;padding-top:4px">Leaderboard · updating…</div>';
      const record = ctx.memory && ctx.memory.record ? ctx.memory.record('score') : null;
      if (!record) { O.board.innerHTML = ''; return; }
      const sub = scoreTrack && scoreTrack.submit ? scoreTrack.submit('score', { label: value.toLocaleString('en-US') + ' pts' }) : record.submit(value, { label: value + ' pts' });
      Promise.resolve(sub).catch(err => { if (owner === attempt && !disposed) { try { ctx.platform.error({ kind: 'record_submit', message: String(err && err.message || err) }); } catch (e) { } } return null; })
        .then(() => record.leaderboard({ scope: 'global', period: 'all_time', limit: 3 }))
        .then(lb => {
          if (disposed || owner !== attempt) return;
          const rows = (lb && lb.rows) || [];
          const me = lb && lb.viewerRank;
          let html = '<div class="kt-mono" style="color:#85847E;padding:2px 0 2px">Leaderboard · all time</div>';
          html += rows.slice(0, 3).map(r => '<div class="kt-row"><span class="kt-mono">' + pad2(r.rank || 0) + '  ' + esc(String(r.username || r.displayName || r.handle || r.name || 'Player')) + '</span><span class="v">' + Number(r.value || 0).toLocaleString('en-US') + '</span></div>').join('');
          if (me && me.rank && !rows.slice(0, 3).some(r => r.rank === me.rank)) html += '<div class="kt-row me"><span class="kt-mono">' + me.rank + '  You</span><span class="v">' + Number(me.value || 0).toLocaleString('en-US') + '</span></div>';
          if (!rows.length && !me) html += '<div class="kt-mono" style="color:#85847E;padding-top:6px">No ranked scores yet.</div>';
          O.board.innerHTML = html;
        })
        .catch(() => { if (!disposed && owner === attempt) O.board.innerHTML = '<div class="kt-mono" style="color:#85847E;padding-top:4px">Leaderboard unavailable right now.</div>'; });
    }

    // ------------------------------------------------------------------
    // 15 · Loop
    // ------------------------------------------------------------------
    function tick(dt) {
      if (disposed) return;
      if (scene === 'play' && round && round.timer && inputOpen() && timeLeft > 0) {
        timeLeft = Math.max(0, timeLeft - dt / 1000);
        F.timerBar.style.transform = 'scaleX(' + (timeLeft / round.timer).toFixed(4) + ')';
        if (timeLeft <= 0) check(true);
      }
      tickNudge(dt);
      renderLines(dt);
      if (abLabels.length) positionAbLabels();
    }
    if (ctx.game && ctx.game.loop) ctx.game.loop({ update: dt => tick(Math.min(dt, 64)) });
    else ctx.onFrame(dt => tick(Math.min(dt || 16, 64)));

    ctx.onResize(() => { layout(); }, { immediate: true });
    layout();
    showIntro();
    ctx.markVisualReady('intro');
    ctx.platform.ready();

    // ------------------------------------------------------------------
    // 16 · Boot the type engine
    // ------------------------------------------------------------------
    I.buttons.forEach(b => { b.dataset.wasDisabled = b.disabled ? '1' : ''; b.disabled = true; b.style.opacity = '.35'; });
    await fontsReady;
    if (disposed) return;
    try { await (root.ownerDocument && root.ownerDocument.fonts ? root.ownerDocument.fonts.ready : null); } catch (e) { }
    if (disposed) return;
    setMeterFont(FACES.grotesk);
    kernSupported = 'fontKerning' in mg;
    if (kernSupported) {
      mg.fontKerning = 'normal'; const a = mg.measureText('AVAVAV').width;
      mg.fontKerning = 'none'; const b = mg.measureText('AVAVAV').width;
      kernSupported = Math.abs(a - b) > 0.5;
    }
    engineReady = true;
    loading.style.display = 'none';
    layout();
    I.buttons.forEach(b => { b.style.opacity = ''; b.disabled = false; });
    if (scene === 'intro') showIntro();
    if (window.__KT_DEV) window.__kt = { FACES, glyph, pairInfo, makeLine, applyErrors, equalInkStart, widthEm, BANK, SPECIMENS, get state() { return state; }, get lines() { return lines; }, get run() { return run; }, get round() { return round; }, check, chooseAB, select, setK, kernSupported: () => kernSupported, startMode, advance };
  }
};
