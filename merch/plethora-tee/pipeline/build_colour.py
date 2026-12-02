import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage as ndi
S=4
line=np.load('line.npy'); lab=np.load('regions.npy'); n=lab.max(); H,W=line.shape
A=np.load('assign.npz',allow_pickle=True); col=A['col'].copy(); grp=A['grp'].copy()
F=np.load('feat.npz'); area=F['area']; border=F['border']
cfg=json.load(open('zones.json'))
full=np.load('full.npy')
def polymask(polys):
    m=np.zeros((H,W),np.uint8)
    for p in polys: cv2.fillPoly(m,[np.array(p,np.int32)*S],1)
    return m.astype(bool)
# ---- semantic groups for environment regions: 1 w1, 2 w2, 3 arch, 4 gaming, 5 chess, 6 screens, 7 decorative
G_of=np.where(grp==1,1,np.where(grp==2,2,3)).astype(np.uint8)
order=[('decorative',7),('gaming',4),('screens',6),('chess',5)]   # later wins
for name,g in order:
    fr=np.bincount(lab[polymask(cfg['groups'][name])],minlength=n+1)/np.maximum(area,1)
    sel=(fr>0.5)&(grp==0)&~border
    G_of[sel]=g
G_of[0]=3
# ---- fill colour + group per pixel (partition incl. line pixels)
C=col[full].astype(np.uint8)
G=G_of[full]
# ---- orphan outlines (would vanish on black garment): recolour
reg_col=col[lab]; nonshirt=(~line)&(reg_col!=0)
dn=ndi.distance_transform_edt(~nonshirt); dt=ndi.distance_transform_edt(line)
m=ndi.maximum_filter(dt,size=31)
orph=line&(dn>2*m+6)&~polymask(cfg['no_orphan'])
l,k=ndi.label(orph); sz=np.bincount(l.ravel()); orph&=~np.isin(l,np.where(sz<200)[0])
# small shirt regions fully wrapped by orphan lines (drips, chevrons) become solid
cand=np.where((col==0)&(area<6000)&~border)[0]; cand=cand[cand>0]
ring=ndi.binary_dilation(~line,iterations=3)&line   # boundary line pixels next to regions
bl=lab.copy(); 
# boundary pixels of each region: dilate region labels into line by 3px
dl=ndi.grey_dilation(np.where(line,0,lab),size=7); dl[~line]=0
tot=np.bincount(dl[ring].ravel(),minlength=n+1); orc=np.bincount(dl[ring&orph].ravel(),minlength=n+1)
wrapped=cand[(tot[cand]>0)&(orc[cand]>0.9*tot[cand])]
inner=np.isin(lab,wrapped)
must=polymask(cfg['mustard_lines'])
# drip detection on orphan components: tall & narrow
l,k=ndi.label(orph|inner); objs=ndi.find_objects(l)
oc=np.full(k+1,2,np.uint8)   # default ivory
for i,s in enumerate(objs,1):
    h=s[0].stop-s[0].start; w=s[1].stop-s[1].start
    if h>1.6*w and h<70*S: oc[i]=5
    if h*w<900: oc[i]=5
mm=np.bincount(l[must],minlength=k+1)>0; oc[mm]=5
sel=(orph|inner)
C[sel]=oc[l[sel]]
LINE=line&~orph            # ink-black outlines
# orphan/drip shapes belong to decorative unless inside a warrior
G[sel&(G!=1)&(G!=2)]=7
# ---- primary contour: thicken warrior silhouettes where they meet coloured environment
for g in (1,2):
    wf=(G==g)&(C!=0)&~LINE
    band=ndi.binary_dilation(wf,iterations=9)&~(G==g)&(C!=0)&~sel
    LINE|=band; G[band]=g
# ---- speck cleanup on fills (sub-print-size islands)
vis=np.where(LINE,6,C)
for c in range(0,6):
    l,k=ndi.label(vis==c); sz=np.bincount(l.ravel())
    small=np.isin(l,np.where(sz<80)[0]) & (l>0)
    vis[small]=255
lk,k=ndi.label(LINE); sz=np.bincount(lk.ravel()); tiny=np.isin(lk,np.where(sz<60)[0])&(lk>0); vis[tiny]=255
if (vis==255).any():
    _,(iy,ix)=ndi.distance_transform_edt(vis==255,return_indices=True); vis=vis[iy,ix]
KEY=sel&((vis==2)|(vis==5)); np.save('KEY.npy',KEY)
np.save('VIS.npy',vis); np.save('G.npy',G)
PAL=np.array([[0,0,0],[0x09,0x2E,0x2B],[0xF2,0xDF,0xC0],[0xE6,0x53,0x32],[0x39,0x7D,0x68],[0xD9,0xA8,0x3E],[0x17,0x18,0x17]],np.uint8)
Image.fromarray(PAL[vis]).resize((1024,1535),Image.LANCZOS).save('preview2.png')
gp=np.array([[0,0,0],[255,140,0],[0,190,255],[120,120,120],[200,60,200],[60,200,60],[230,230,40],[255,255,255]],np.uint8)
Image.fromarray(gp[G]).resize((512,768),Image.NEAREST).save('groups2.png')
print('counts',np.bincount(vis.ravel(),minlength=7)/vis.size)
