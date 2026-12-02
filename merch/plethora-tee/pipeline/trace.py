import numpy as np, subprocess, re, os
from scipy import ndimage as ndi
from PIL import Image
vis=np.load('VIS.npy'); G=np.load('G.npy'); KEY=np.load('KEY.npy'); H,W=vis.shape
os.makedirs('tr',exist_ok=True)
def trace(mask,name,alpha='1.0'):
    if mask.sum()<20: return None
    Image.fromarray(np.where(mask,0,255).astype(np.uint8)).convert('1').save(f'tr/{name}.pbm')
    subprocess.run(['potrace','-b','svg','--flat','-t','6','-a',alpha,'-O','0.2','-u','10','-o',f'tr/{name}.svg',f'tr/{name}.pbm'],check=True)
    t=open(f'tr/{name}.svg').read()
    tf=re.search(r'<g transform="([^"]+)"',t).group(1)
    d=' '.join(re.findall(r'<path d="([^"]+)"',t,re.S)).replace('\n',' ')
    return tf,d
GROUPS={1:'warrior-01',2:'warrior-02',3:'architecture-primary',4:'gaming-elements-secondary',5:'chess',6:'leaderboard-screens',7:'decorative-details'}
INKS={1:('deep-petrol','#092E2B'),2:('aged-ivory','#F2DFC0'),3:('vermilion','#E65332'),4:('jade-green','#397D68'),5:('antique-mustard','#D9A83E'),6:('ink-black','#171817')}
black=vis==6
out={}
for g in GROUPS:
    gm=G==g; gd=ndi.binary_dilation(gm,iterations=3)
    for c in range(1,6):
        m=(vis==c)&gm&~KEY
        if m.sum()<20: continue
        m=m|(ndi.binary_dilation(m,iterations=3)&black)      # tuck fill under outline (trap)
        r=trace(m,f'f{g}_{c}');  out[('fill',g,c)]=r
    m=black&gd
    out[('line',g,6)]=trace(m,f'l{g}_6')
    for c in (2,5):
        m=KEY&(vis==c)&gd
        r=trace(m,f'k{g}_{c}')
        if r: out[('key',g,c)]=r
import pickle; pickle.dump(out,open('traced.pkl','wb'))
print(len(out),'paths; total d chars',sum(len(v[1]) for v in out.values() if v))
