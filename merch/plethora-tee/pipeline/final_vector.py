import numpy as np, subprocess, re, os, pickle
from scipy import ndimage as ndi
from PIL import Image
from final_inks import INKS
INK=np.load('INKMAP.npy'); LINES=np.load('LINES.npy'); KEY=np.load('KEY.npy'); G=np.load('G2.npy'); H,W=INK.shape
code=list(INKS); hexs={k:INKS[k][1] for k in code}
def lum(h): r,g,b=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return 0.2126*r+0.7152*g+0.0722*b
order=sorted(range(1,len(code)+1),key=lambda i:-lum(hexs[code[i-1]]))   # light -> dark print order
rank={c:k for k,c in enumerate(order)}
os.makedirs('tr2',exist_ok=True)
def trace(mask,name):
    if mask.sum()<20: return None
    Image.fromarray(np.where(mask,0,255).astype(np.uint8)).convert('1').save(f'tr2/{name}.pbm')
    subprocess.run(['potrace','-b','svg','--flat','-t','6','-a','1.0','-O','0.2','-u','10','-o',f'tr2/{name}.svg',f'tr2/{name}.pbm'],check=True)
    t=open(f'tr2/{name}.svg').read()
    return re.search(r'<g transform="([^"]+)"',t).group(1), ' '.join(re.findall(r'<path d="([^"]+)"',t,re.S)).replace('\n',' ')
# trap: each ink spreads 2px (0.5 source px) under any darker neighbouring ink (never into outlines/garment)
spread={}
for c in order:
    m=INK==c
    darker=np.isin(INK,[d for d in order if rank[d]>rank[c]])
    spread[c]=m|(ndi.binary_dilation(m,iterations=2)&darker)
out={}
for g in range(1,8):
    gm=G==g; gd=ndi.binary_dilation(gm,iterations=3)
    for c in order:
        m=spread[c]&gd&~KEY if False else spread[c]&gm&~KEY
        m=m|(spread[c]&gd&~KEY&~(G==g)&False)
        r=trace(m,f'f{g}_{c}')
        if r: out[('fill',g,c)]=r
        r=trace(spread[c]&gm&KEY,f'k{g}_{c}')
        if r: out[('key',g,c)]=r
    out[('line',g,0)]=trace(LINES&gd,f'l{g}')
allink=INK>0
out[('underbase',0,0)]=trace(ndi.binary_erosion(allink,iterations=2),'underbase')
pickle.dump(dict(out=out,order=order,code=code),open('traced2.pkl','wb'))
print('paths',len(out))
