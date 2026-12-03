"""Scale both warriors up about chosen anchors; scenery is re-cut around them.
python3 scale_warriors.py <scale> <outdir>   (writes INKMAP/LINES/KEY/G2 .npy into outdir)"""
import sys, numpy as np, cv2
from scipy import ndimage as ndi
s=float(sys.argv[1]); od=sys.argv[2]
INK=np.load('INKMAP.npy'); LINES=np.load('LINES.npy'); KEY=np.load('KEY.npy'); G=np.load('G2.npy'); H,W=G.shape
ANCHOR={1:(700,1412),   # W1 (airborne): left of torso so trailing ribbons stay on canvas
        2:(3000,4300)}  # W2: on the floor line between the feet, so it stays planted
# parts of W2's front sandal (toes, strap, sole) were grouped with the floor: re-attach them so they move with the leg
def attach(G,poly_disp,org,f,k):
    poly=np.int32([[org[0]+f*x,org[1]+f*y] for x,y in poly_disp]); P=np.zeros(G.shape,np.uint8); cv2.fillPoly(P,[poly],1); P=P.astype(bool)
    lab,n=ndi.label((INK>0)&P); edge=P&~ndi.binary_erosion(P,iterations=2)
    bad=np.unique(lab[edge]); inner=(lab>0)&~np.isin(lab,bad)&(G!=k)
    ring=LINES&P&ndi.binary_dilation(inner|(G==k),iterations=22)&(G!=k)
    G[inner|ring]=k; return int(inner.sum()),int(ring.sum())
G=G.copy()
print('attached', attach(G,[(95,365),(140,280),(290,215),(400,180),(600,265),(760,280),(780,350),(610,440),(300,475),(110,450)],(1500,3850),0.6,2))
hole=np.isin(G,[1,2])
_,(iy,ix)=ndi.distance_transform_edt(hole,return_indices=True)   # extend scenery into the vacated footprint
eI,eL,eK,eG=INK[iy,ix],LINES[iy,ix],KEY[iy,ix],G[iy,ix]
# only extend large scenery surfaces into the vacated area; small islands seen through gaps in the warriors become shirt black
envlab,_=ndi.label((INK>0)&~hole); csz=np.bincount(envlab.ravel()); big=csz>=3000; big[0]=False
src_big=big[envlab[iy,ix]]; dist=np.hypot(iy-np.arange(H)[:,None],ix-np.arange(W)[None,:])
keep=src_big&(dist<=90)
eI=np.where(hole&~keep,0,eI); eK=eK&~(hole&~keep)
oI,oL,oK,oG=eI.copy(),eL.copy(),eK.copy(),eG.copy()
for k in (1,2):                      # W2 composited last = in front, as in the drawing
    ax,ay=ANCHOR[k]; M=np.float32([[s,0,ax*(1-s)],[0,s,ay*(1-s)]])
    wp=lambda a: cv2.warpAffine(a.astype(np.uint8),M,(W,H),flags=cv2.INTER_NEAREST,borderValue=0)
    F=wp(G==k).astype(bool)
    oI[F]=wp(np.where(G==k,INK,0))[F]; oL[F]=wp(LINES&(G==k))[F].astype(bool); oK[F]=wp(KEY&(G==k))[F].astype(bool); oG[F]=k
    ys,xs=np.nonzero(F); print(f'W{k} new bbox x {xs.min()}-{xs.max()} y {ys.min()}-{ys.max()}')
# drop sub-print-size scenery crumbs created at the vacated edges
cl,_=ndi.label((oI>0)&~np.isin(oG,[1,2])); cs=np.bincount(cl.ravel()); crumbs=np.isin(cl,np.where(cs<150)[0])&(cl>0)&hole
oI[crumbs]=0; print('crumbs removed',int(crumbs.sum()))
VAC=hole&~np.isin(oG,[1,2])&(oI>0); np.save(f'{od}/VAC.npy',VAC)
for n,a in (('INKMAP',oI),('LINES',oL),('KEY',oK),('G2',oG)): np.save(f'{od}/{n}.npy',a)
