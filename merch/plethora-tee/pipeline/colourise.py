import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage as ndi
S=4
line=np.load('line.npy'); lab=np.load('regions.npy'); n=lab.max(); H,W=line.shape
F=np.load('feat.npz'); votes,ori,area,cx,cy,border=[F[k] for k in ['votes','ori','area','cx','cy','border']]
cfg=json.load(open('zones.json'))
def polymask(pts):
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(pts,np.int32)*S],1); return m.astype(bool)
def frac_in(m): return np.bincount(lab[m],minlength=n+1)/np.maximum(area,1)
def seed_ids(pts):
    out=set()
    for x,y in pts:
        r=int(lab[y*S+2,x*S+2])
        if r==0:  # on a line: take most common region in a small window
            w=lab[y*S-8:y*S+8,x*S-8:x*S+8].ravel(); w=w[w>0]
            if len(w)==0: continue
            r=int(np.bincount(w).argmax())
        if not border[r]: out.add(r)
    return out
iso=ori[:,:4].sum(1)/np.maximum(ori.sum(1),1)
# --- membership: 0 env, 1 warrior01, 2 warrior02
grp=np.zeros(n+1,np.int8)
for g,key in [(1,'w1'),(2,'w2')]:
    fr=frac_in(polymask(cfg[key]['poly']))
    sel=(fr>0.6)&~border
    sel&=~((iso>0.80)&(area>600))   # straight-edged faces inside the hull are architecture
    grp[sel]=g
    for s in seed_ids(cfg[key].get('add',[])): grp[s]=g
for g,key in [(1,'w1'),(2,'w2')]:
    for s in seed_ids(cfg[key].get('remove',[])): grp[s]=0
grp[0]=0
# enclosure rule: an environment region almost entirely bordered by one warrior belongs to that warrior
_full=np.load('full.npy')
a=np.concatenate([_full[:,:-1].ravel(),_full[:-1,:].ravel()]); b=np.concatenate([_full[:,1:].ravel(),_full[1:,:].ravel()])
d=a!=b; a,b=a[d],b[d]
pairs=np.concatenate([np.stack([a,b],1),np.stack([b,a],1)])
for _ in range(2):
    gb=grp[pairs[:,1]]
    tot=np.bincount(pairs[:,0],minlength=n+1).astype(float)
    for g in (1,2):
        cnt=np.bincount(pairs[:,0],weights=(gb==g),minlength=n+1)
        sel=(grp==0)&~border&(cnt>0.85*np.maximum(tot,1))&(area<120000)
        grp[sel]=g
names={'shirt':0,'petrol':1,'ivory':2,'vermilion':3,'jade':4,'mustard':5}
# --- colours: 0 shirt,1 petrol,2 ivory,3 vermilion,4 jade,5 mustard
D,I,T,R,M=range(5)
v=votes.copy(); vs=v.sum(1,keepdims=True); share=v/np.maximum(vs,1)
nd=v.copy(); nd[:,D]=0; best=nd.argmax(1)
tot=ori.sum(1)+1e-9; sv,sp,sn,sh=[ori[:,i]/tot for i in range(4)]
face=np.full(n+1,'u',object)
face[(sp>0.18)&(sn>0.18)&(sv<0.22)]='top'
face[(sv>0.22)&(sn>0.15)&(sn>sp*1.6)]='L'
face[(sv>0.22)&(sp>0.15)&(sp>sn*1.6)]='R'
col=np.zeros(n+1,np.uint8)
for r in range(1,n+1):
    if border[r]: col[r]=0; continue
    if grp[r]==0:
        if share[r,D]>0.6: col[r]=0; continue
        b=best[r]
        if b==R: col[r]=3
        elif b==M: col[r]=5
        elif face[r]=='top': col[r]=2
        elif face[r]=='L': col[r]=4
        elif face[r]=='R': col[r]=1
        else: col[r]=2 if b==I else 1
    else:
        if share[r,D]>0.85 and area[r]>20000: col[r]=0; continue
        b=best[r] if share[r,D]<0.9 else I
        col[r]={I:2,T:4,R:3,M:5}.get(b,2)
for z in cfg.get('force',[]):
    fr=frac_in(polymask(z['poly']))
    for r in np.where(fr>0.5)[0]:
        if r==0 or border[r]: continue
        if 'only_from' in z and int(col[r]) not in z['only_from']: continue
        col[r]=names[z['to']]
# explicit overrides  {colour: [[x,y],...]}
for nm,pts in cfg.get('colour',{}).items():
    for s in seed_ids(pts): col[s]=names[nm]
np.savez('assign.npz',grp=grp,col=col,face=face.astype(str))
# --- full partition: line pixels take nearest region
dist,(iy,ix)=ndi.distance_transform_edt(line,return_indices=True)
full=lab[iy,ix]
np.save('full.npy',full)
PAL=np.array([[0,0,0],[0x09,0x2E,0x2B],[0xF2,0xDF,0xC0],[0xE6,0x53,0x32],[0x39,0x7D,0x68],[0xD9,0xA8,0x3E]],np.uint8)
img=PAL[col[full]]; img[line]=[0x17,0x18,0x17]
Image.fromarray(img).resize((1024,1535),Image.LANCZOS).save('preview.png')
g=np.array([[90,90,90],[255,120,0],[0,200,255]],np.uint8)[grp[lab]]; g[line]=0
Image.fromarray(g).resize((512,768),Image.NEAREST).save('groups.png')
print('ok')
