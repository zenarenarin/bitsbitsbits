import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi
from final_inks import INKS, KEYL, role_inks
P=np.load('P.npy'); shadow=np.load('shadow.npy'); K=np.load('K.npy'); VIS=np.load('VIS.npy'); KEY=np.load('KEY.npy')
lab=np.load('regions.npy'); full=np.load('full.npy')
R=json.load(open('roles.json'))
STAGE_IDS=[637]                      # floor under Warrior 02 -> warm stone (separates the cool warrior)
R['stage']=max(R.values())+1
for r in STAGE_IDS: P[full==r]=R['stage']
# Warrior 02 hat horn: its outline touches the leaderboard base, so its fill shares a region; split it at the neck
import cv2
cfgz=json.load(open('zones.json')); G=np.load('G.npy')
hm=np.zeros(P.shape,np.uint8); cv2.fillPoly(hm,[np.array(cfgz['w2_horn'],np.int32)*4],1)
horn=(hm>0)&(full==227)
P[horn]=R['w2_cloak']; G[horn]=2; np.save('G2.npy',G)
code=list(INKS); idx={k:i+1 for i,k in enumerate(code)}   # 0 = garment
base=np.zeros(max(R.values())+1,np.uint8); sh=np.zeros_like(base)
for nm,i in R.items():
    b,s=role_inks(nm); base[i]=idx[b] if b else 0; sh[i]=idx[s] if s else base[i]
INKMAP=np.zeros(P.shape,np.uint8)
fill=(VIS!=0)&(VIS!=6)&~KEY&(P>0)
INKMAP[fill]=base[P[fill]]
s=fill&shadow; INKMAP[s]=sh[P[s]]
for k,c in KEYL.items(): INKMAP[K==k]=idx[c]
INKMAP[VIS==6]=0                     # outlines knock out to garment
# print-size cleanup: islands of any ink under ~0.25 mm^2 merge into neighbours
H,W=INKMAP.shape; lines=VIS==6
for c in range(1,len(code)+1):
    l,n=ndi.label(INKMAP==c); sz=np.bincount(l.ravel())
    small=np.isin(l,np.where(sz<60)[0])&(l>0)
    if small.any():
        tmp=INKMAP.copy(); tmp[small]=255
        _,(iy,ix)=ndi.distance_transform_edt(tmp==255,return_indices=True); INKMAP[small]=tmp[iy,ix][small]
INKMAP[lines]=0
np.save('INKMAP.npy',INKMAP); np.save('LINES.npy',lines)
pal=np.array([[0,0,0]]+[[int(h[i:i+2],16) for i in (1,3,5)] for _,h in INKS.values()],np.uint8)
img=pal[INKMAP]; img[lines]=[22,21,21]
Image.fromarray(img).resize((W//2,H//2),Image.LANCZOS).save('final_preview.png')
cov=np.bincount(INKMAP.ravel(),minlength=len(code)+1)[1:]; cov=cov/cov.sum()*100
print({INKS[k][0]:round(float(v),1) for k,v in zip(code,cov)})
