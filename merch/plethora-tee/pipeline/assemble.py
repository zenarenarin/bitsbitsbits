import pickle, os
out=pickle.load(open('traced.pkl','rb'))
W,H=4096,6140; WIN=12.0; HIN=WIN*H/W
GROUPS=[(1,'01','Warrior 01 (locked source geometry)',True),(2,'02','Warrior 02 (locked source geometry)',True),(3,'03','Primary architecture',False),(4,'04','Secondary gaming elements',False),(5,'05','Chess elements',False),(6,'06','Leaderboard and screens',False),(7,'07','Decorative details',False)]
INKS={1:('deep-petrol','#092E2B'),2:('aged-ivory','#F2DFC0'),3:('vermilion','#E65332'),4:('jade-green','#397D68'),5:('antique-mustard','#D9A83E'),6:('ink-black','#171817')}
slug={1:'warrior-01',2:'warrior-02',3:'architecture',4:'gaming',5:'chess',6:'screens',7:'decorative'}
def head(bg=None,title='Plethora — Arcade Relic'):
    s=[f'<?xml version="1.0" encoding="UTF-8"?>',
       f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="{WIN}in" height="{HIN:.3f}in" viewBox="0 0 {W} {H}">',
       f'<title>{title}</title>',
       '<desc>Plethora T-shirt back graphic. Vectorised from the approved final line drawing. 6 spot inks: Deep Petrol #092E2B, Aged Ivory #F2DFC0, Vermilion #E65332, Jade Green #397D68, Antique Mustard #D9A83E, Ink Black #171817. Unfilled areas = garment.</desc>']
    if bg: s.append(f'<g id="00-garment-preview" inkscape:groupmode="layer" inkscape:label="00 Garment preview (DO NOT PRINT)" sodipodi:insensitive="true"><rect width="{W}" height="{H}" fill="{bg}"/></g>')
    return s
def path(key,pid,colour=None):
    v=out.get(key)
    if not v: return ''
    tf,d=v; c=colour or INKS[key[2]][1]
    return f'<path id="{pid}" fill="{c}" stroke="none" transform="{tf}" d="{d}"/>'
def build(fname,bg=None,fills=True,line_colour=None,inks=None,title=None):
    s=head(bg,title or 'Plethora — Arcade Relic')
    if fills:
        s.append('<g id="08-colour-fills" inkscape:groupmode="layer" inkscape:label="08 Colour fills">')
        for g,num,label,lock in GROUPS:
            s.append(f'<g id="fills-{num}-{slug[g]}" inkscape:groupmode="layer" inkscape:label="{num} {label} — fills"{" sodipodi:insensitive=\"true\"" if lock else ""}>')
            for c in range(1,6):
                if inks and c not in inks: continue
                s.append(path(('fill',g,c),f'fill-{slug[g]}-{INKS[c][0]}', line_colour if inks else None))
            s.append('</g>')
        s.append('</g>')
    s.append('<g id="09-outlines" inkscape:groupmode="layer" inkscape:label="09 Outlines">')
    for g,num,label,lock in GROUPS:
        s.append(f'<g id="lines-{num}-{slug[g]}" inkscape:groupmode="layer" inkscape:label="{num} {label} — outlines"{" sodipodi:insensitive=\"true\"" if lock else ""}>')
        if not inks or 6 in inks: s.append(path(('line',g,6),f'outline-{slug[g]}-ink-black',line_colour))
        for c in (2,5):
            if inks and c not in inks: continue
            s.append(path(('key',g,c),f'keyline-{slug[g]}-{INKS[c][0]}',line_colour))
        s.append('</g>')
    s.append('</g></svg>')
    open(fname,'w').write('\n'.join(x for x in s if x))
os.makedirs('out',exist_ok=True)
build('out/plethora-tee_master.svg')
build('out/plethora-tee_print-on-black.svg',bg='#000000',title='Plethora — print preview on black garment')
build('out/plethora-tee_linework.svg',bg='#FFFFFF',fills=False,line_colour='#171817',title='Plethora — vector linework')
for c,(nm,hexv) in INKS.items():
    build(f'out/sep_{c}_{nm}.svg',bg='#FFFFFF',inks={c},line_colour='#000000',title=f'Separation — {nm} {hexv}')
print('ok')
