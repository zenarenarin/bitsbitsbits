import numpy as np, json, sys
from PIL import Image, ImageDraw, ImageFont
P=np.load('P.npy'); shadow=np.load('shadow.npy'); K=np.load('K.npy'); VIS=np.load('VIS.npy'); KEY=np.load('KEY.npy'); G=np.load('G.npy')
R=json.load(open('roles.json')); inv={v:k for k,v in R.items()}
def hx(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
def mix(a,b,t): return hx(a)*(1-t)+hx(b)*t if isinstance(a,str) else a*(1-t)+hx(b)*t
def tohex(v): return '#%02X%02X%02X'%tuple(int(round(x)) for x in np.clip(v,0,255))
def resolve(pal,name):
    if name in pal: return pal[name]
    if name.startswith('blk'):
        h=pal['hues'][int(name[3])]; f=name.split('_')[1]
        return {'top':tohex(mix(h,pal['blk_light'],0.30)),'L':h,'R':tohex(mix(h,pal['blk_dark'],0.55)),'u':h}[f]
    for pre in ('bg_','mg_','fg_','lb_','ctrl_'):
        if name.startswith(pre):
            f=name[len(pre):]; base=pal.get(pre+'top')
            if f=='u': return pal[pre+'top']
    raise KeyError(name)
def render(pal,out,scale=1):
    H,W=P.shape
    lut=np.zeros((max(R.values())+1,3)); slut=np.zeros_like(lut)
    for nm,i in R.items():
        b=resolve(pal,nm); lut[i]=hx(b)
        grpkey='w1' if nm.startswith('w1') else 'w2' if nm.startswith('w2') else 'env'
        tint,amt=pal['shadow'][grpkey]
        slut[i]=mix(b,tint,amt)
    img=np.zeros((H,W,3)); img[:]=hx(pal['garment'])
    fill=(VIS!=0)&(VIS!=6)&~KEY&(P>0)
    img[fill]=lut[P[fill]]
    s=fill&shadow; img[s]=slut[P[s]]
    for k,nm in ((1,'key_struct'),(2,'key_drip'),(3,'key_focal'),(4,'key_hair')):
        img[K==k]=hx(pal[nm])
    img[VIS==6]=hx(pal['line'])
    im=Image.fromarray(img.astype(np.uint8)).resize((W//4*scale,H//4*scale),Image.LANCZOS)
    im.save(out); return im
