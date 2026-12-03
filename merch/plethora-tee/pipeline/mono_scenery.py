"""Variant: warriors keep their colours, all scenery is re-inked in a neutral grey ramp.

Run from merch/plethora-tee:  python3 pipeline/mono_scenery.py [master.svg] [outdir]
Reads final/plethora-tee_master.svg, writes final-mono-scenery/.
Geometry, trapping and knockouts are untouched; only scenery fills/keylines are recoloured.
"""
import re, os, sys, subprocess, numpy as np
from skimage.color import lab2rgb

SRC = sys.argv[1] if len(sys.argv) > 1 else 'final/plethora-tee_master.svg'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'final-mono-scenery'
ENV = ['architecture', 'gaming', 'chess', 'screens', 'decorative']

# Neutral grey ramp (CIE L*). Capped below Aged Parchment (L 87) so the warriors stay the brightest, warmest thing on the shirt.
def grey(L):
    r, g, b = (np.clip(lab2rgb(np.array([[[L, 0, 0]]], float))[0, 0], 0, 1) * 255).round().astype(int)
    return f'#{r:02X}{g:02X}{b:02X}'
GREYS = {  # key: (name, L*)
    'g1': ('Pale Ash', 71), 'g2': ('Ash Grey', 58), 'g3': ('Pewter', 46),
    'g4': ('Slate Grey', 35), 'g5': ('Charcoal', 25)}
GHEX = {k: grey(L) for k, (n, L) in GREYS.items()}

# Scenery ink -> grey. Chosen so every isometric face triple stays three distinct values:
# (R,U,M)->(g3,g5,g4)  (Y,D,M)->(g3,g5,g4)  (S,B,U)->(g2,g3,g5)  (P,Y,D)->(g1,g3,g5)
MAP = {'aged-parchment': 'g1', 'warm-stone': 'g2', 'antique-brass': 'g3', 'dusty-blue': 'g3',
       'oxidised-vermilion': 'g3', 'peacock-teal': 'g3', 'smoked-plum': 'g4', 'deep-rust': 'g5',
       'midnight-petrol': 'g5'}

def slug(n): return n.lower().replace(' ', '-')

src = open(SRC).read()
PATH = re.compile(r'<path id="(fill|keyline)-([a-z0-9-]+?)-((?:' + '|'.join(MAP) + r'))" fill="(#[0-9A-F]{6})" transform="([^"]+)" d="([^"]+)"/>')

out = src
for kind in ('fill', 'keyline'):
    for g in ENV:
        ps = [m for m in PATH.finditer(out) if m.group(1) == kind and m.group(2) == g]
        if not ps: continue
        merged = {}
        for m in ps:
            k = MAP[m.group(3)]
            merged.setdefault(k, [m.group(5), []])[1].append(m.group(6))
        new = ''.join(f'<path id="{kind}-{g}-{slug(GREYS[k][0])}" fill="{GHEX[k]}" transform="{t}" d="{" ".join(ds)}"/>\n'
                      for k in sorted(merged) for t, ds in [merged[k]])
        a, b = ps[0].start(), ps[-1].end()
        between = out[a:b]
        assert all(x.group(0) in between for x in ps)
        # paths of one kind+group are contiguous in the master; replace the whole run
        rest = between
        for x in ps: rest = rest.replace(x.group(0), '', 1)
        assert rest.strip() == '', rest[:200]
        out = out[:a] + new.rstrip('\n') + out[b:]

# ink list in print order (light -> dark) for the description
fills = sorted(set(re.findall(r'<path id="(?:fill|keyline)-[a-z0-9-]+" fill="(#[0-9A-F]{6})"', out)))
names = {h: n for n, h in re.findall(r'<path id="(?:fill|keyline)-[a-z0-9-]+?-([a-z-]+)" fill="(#[0-9A-F]{6})"', out)}
def lum(h): r, g, b = (int(h[i:i + 2], 16) for i in (1, 3, 5)); return 0.2126 * r + 0.7152 * g + 0.0722 * b
order = sorted(fills, key=lambda h: -lum(h))
inkname = {}
for h in order:
    n = names[h]
    for k, (gn, _) in GREYS.items():
        if slug(gn) == n: n = gn
    inkname[h] = n if n[0].isupper() else n.replace('-', ' ').title()
desc = (f'Plethora tee, back. Mono-scenery variant: warriors in colour, scenery in neutral greys. '
        f'{len(order)} spot inks, printed light to dark: ' + ', '.join(f'{inkname[h]} {h}' for h in order) +
        '. Outlines are a garment knockout (no ink).')
out = re.sub(r'<desc>.*?</desc>', '<desc>' + desc + '</desc>', out, flags=re.S)
out = out.replace('<title>Plethora — final master</title>', '<title>Plethora — mono-scenery master</title>')

os.makedirs(OUT + '/separations', exist_ok=True)
B = OUT + '/plethora-tee_mono-scenery'
open(B + '_master.svg', 'w').write(out)

GARMENT = '<g id="00-garment" inkscape:groupmode="layer" inkscape:label="00 Garment preview (DO NOT PRINT)" sodipodi:insensitive="true"><rect width="4096" height="6140" fill="{}"/></g>'
head_end = out.index('</desc>') + len('</desc>')
ub = re.search(r'<g id="10-underbase".*?</g>', out, flags=re.S)
noub = out.replace(ub.group(0), '')
black = noub[:head_end] + '\n' + GARMENT.format('#000000') + noub[head_end:]
open(B + '_print-on-black.svg', 'w').write(black.replace('mono-scenery master', 'mono-scenery on black garment'))
# transparent print render: outlines are knockouts, so drop them
transp = re.sub(r'<path id="outline-[^"]+"[^>]*/>', '', noub)
open(OUT + '/_transp.svg', 'w').write(transp)

def rsvg(svg, png, w):
    subprocess.run(['rsvg-convert', '-w', str(w), '-o', png, svg], check=True)
rsvg(B + '_print-on-black.svg', B + '_print-on-black_4096.png', 4096)
rsvg(OUT + '/_transp.svg', B + '_transparent_4096.png', 4096); os.remove(OUT + '/_transp.svg')
subprocess.run(['rsvg-convert', '-f', 'pdf', '-o', B + '_master_AI-compatible.pdf', B + '_print-on-black.svg'], check=True)

# separations: one per ink (fills + keylines of that ink, black on white), plus the unchanged underbase
allp = re.findall(r'(<path id="(?:fill|keyline)-[^"]+" fill="(#[0-9A-F]{6})"[^>]*/>)', out)
svghead = out[:head_end]
for f in os.listdir(OUT + '/separations'): os.remove(f'{OUT}/separations/{f}')
for k, h in enumerate(order, 1):
    ps = [p.replace(f'fill="{h}"', 'fill="#000000"') for p, c in allp if c == h]
    nm = slug(inkname[h])
    s = svghead.replace('<title>Plethora — mono-scenery master</title>', f'<title>Separation {k:02d} — {inkname[h]} {h}</title>')
    s += '\n' + GARMENT.format('#FFFFFF') + f'\n<g id="ink-{nm}" inkscape:groupmode="layer" inkscape:label="{k:02d} {inkname[h]} {h}">\n' + '\n'.join(ps) + '\n</g>\n</svg>\n'
    fn = f'{OUT}/separations/{k:02d}_{nm}'
    open(fn + '.svg', 'w').write(s)
    rsvg(fn + '.svg', fn + '.png', 1024)
s = svghead.replace('<title>Plethora — mono-scenery master</title>', '<title>Separation 00 — white underbase</title>') + '\n' + GARMENT.format('#FFFFFF') + '\n' + \
    ub.group(0).replace('style="display:none"', 'style="display:inline"').replace('fill="#FFFFFF"', 'fill="#000000"') + '\n</svg>\n'
open(f'{OUT}/separations/00_white-underbase.svg', 'w').write(s)
rsvg(f'{OUT}/separations/00_white-underbase.svg', f'{OUT}/separations/00_white-underbase.png', 1024)
print('\n'.join(f'{k:02d} {inkname[h]:22s} {h}' for k, h in enumerate(order, 1)))
