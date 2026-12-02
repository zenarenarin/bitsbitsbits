import pickle, os, numpy as np
from final_inks import INKS
T=pickle.load(open('traced2.pkl','rb')); out,order,code=T['out'],T['order'],T['code']
W,H=4096,6140; WIN=12.0; HIN=WIN*H/W
GROUPS=[(1,'01','Warrior 01 (locked)',True),(2,'02','Warrior 02 (locked)',True),(3,'03','Primary architecture',False),(4,'04','Secondary gaming elements',False),(5,'05','Chess elements',False),(6,'06','Leaderboard and screens',False),(7,'07','Decorative details',False)]
slug={1:'warrior-01',2:'warrior-02',3:'architecture',4:'gaming',5:'chess',6:'screens',7:'decorative'}
LINE='#161515'
def nm(c): return INKS[code[c-1]][0].lower().replace(' ','-')
def hx(c): return INKS[code[c-1]][1]
def P(key,pid,fill):
    v=out.get(key)
    return f'<path id="{pid}" fill="{fill}" transform="{v[0]}" d="{v[1]}"/>' if v else ''
def doc(title,bg=None,fills=True,lines=True,line_fill=LINE,only=None,mono=None,underbase=False):
    s=['<?xml version="1.0" encoding="UTF-8"?>',
       f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="{WIN}in" height="{HIN:.3f}in" viewBox="0 0 {W} {H}">',
       f'<title>{title}</title>',
       '<desc>Plethora tee, back. Direction: A warriors x C scenery. 9 spot inks, printed light to dark: '+', '.join(f'{INKS[code[c-1]][0]} {hx(c)}' for c in order)+'. Outlines are a garment knockout (no ink).</desc>']
    if bg: s.append(f'<g id="00-garment" inkscape:groupmode="layer" inkscape:label="00 Garment preview (DO NOT PRINT)" sodipodi:insensitive="true"><rect width="{W}" height="{H}" fill="{bg}"/></g>')
    if fills:
        s.append('<g id="08-ink-fills" inkscape:groupmode="layer" inkscape:label="08 Ink fills (print order light to dark)">')
        for g,num,label,lock in GROUPS:
            s.append(f'<g id="fills-{num}-{slug[g]}" inkscape:groupmode="layer" inkscape:label="{num} {label}"'+(' sodipodi:insensitive="true"' if lock else '')+'>')
            for c in order:
                if only and c not in only: continue
                s.append(P(('fill',g,c),f'fill-{slug[g]}-{nm(c)}',mono or hx(c)))
            s.append('</g>')
        s.append('</g>')
    if lines or fills:
        s.append(f'<g id="09-outlines" inkscape:groupmode="layer" inkscape:label="09 Outlines">')
        for g,num,label,lock in GROUPS:
            s.append(f'<g id="lines-{num}-{slug[g]}" inkscape:groupmode="layer" inkscape:label="{num} {label}"'+(' sodipodi:insensitive="true"' if lock else '')+'>')
            if lines: s.append(P(('line',g,0),f'outline-{slug[g]}-knockout',line_fill))
            for c in order:
                if only and c not in only: continue
                if fills: s.append(P(('key',g,c),f'keyline-{slug[g]}-{nm(c)}',mono or hx(c)))
            s.append('</g>')
        s.append('</g>')
    if underbase:
        v=out[('underbase',0,0)]
        s.append(f'<g id="10-underbase" inkscape:groupmode="layer" inkscape:label="10 White underbase (choked 0.5px)" style="display:{"inline" if underbase=="show" else "none"}"><path id="underbase" fill="{mono or "#FFFFFF"}" transform="{v[0]}" d="{v[1]}"/></g>')
    s.append('</svg>'); return '\n'.join(x for x in s if x)
o='out2'; os.makedirs(o+'/separations',exist_ok=True)
open(f'{o}/plethora-tee_master.svg','w').write(doc('Plethora — final master',underbase=True))
open(f'{o}/plethora-tee_print-on-black.svg','w').write(doc('Plethora — on black garment',bg='#000000'))
open(f'{o}/plethora-tee_linework.svg','w').write(doc('Plethora — vector linework',bg='#FFFFFF',fills=False,line_fill='#161515'))
for k,c in enumerate(order,1):
    open(f'{o}/separations/{k:02d}_{nm(c)}.svg','w').write(doc(f'Separation {k:02d} — {INKS[code[c-1]][0]} {hx(c)}',bg='#FFFFFF',lines=False,only={c},mono='#000000'))
open(f'{o}/separations/00_white-underbase.svg','w').write(doc('Separation 00 — white underbase',bg='#FFFFFF',fills=False,lines=False,underbase='show',mono='#000000'))
print('ok')
