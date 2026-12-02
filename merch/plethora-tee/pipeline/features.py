# per-region features at 4x: area, centroid, border-touch, reference-colour votes, edge-orientation histogram
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
S=4
line=np.load('line.npy'); lab=np.load('regions.npy'); n=lab.max()
H,W=line.shape
# reference classes
ref=np.array(Image.open('ref_aligned.png').convert('RGB')).astype(np.float32)
protos=np.array([[18,18,18],[16,48,48],[242,222,180],[200,170,120],[70,135,110],[45,100,85],[232,85,50],[170,50,25],[235,175,55]],np.float32)
pcls=np.array([0,0,1,1,2,2,3,3,4])  # D I T R M
lab_ref=cv2.cvtColor(ref/255,cv2.COLOR_RGB2LAB).reshape(-1,3)
lab_pro=cv2.cvtColor((protos/255)[None],cv2.COLOR_RGB2LAB)[0]
d=((lab_ref[:,None,:]-lab_pro[None])**2).sum(-1)
cls1=pcls[d.argmin(1)].reshape(ref.shape[:2]).astype(np.uint8)
np.save('refcls1x.npy',cls1)
cls=cv2.resize(cls1,(W,H),interpolation=cv2.INTER_NEAREST)
inner=ndi.binary_erosion(~line,iterations=4)
votes=np.bincount((lab[inner]*5+cls[inner]).ravel(),minlength=(n+1)*5).reshape(-1,5).astype(np.float64)
votes_all=np.bincount((lab*5+cls).ravel(),minlength=(n+1)*5).reshape(-1,5).astype(np.float64)
use=votes.sum(1)<50; votes[use]=votes_all[use]
# orientation
f=cv2.GaussianBlur(line.astype(np.float32),(0,0),2.0)
gx=cv2.Sobel(f,cv2.CV_32F,1,0,ksize=3); gy=cv2.Sobel(f,cv2.CV_32F,0,1,ksize=3)
bnd=(~line)&ndi.binary_dilation(line,iterations=2)
mag=np.hypot(gx,gy); bnd&=mag>0.05
phi=np.degrees(np.arctan2(-gy[bnd],gx[bnd]))
edge=(phi+90)%180
b=np.full(edge.shape,4)  # other
b[(edge>=78)&(edge<=102)]=0   # vertical
b[(edge>=8)&(edge<=40)]=1     # up-right '/'
b[(edge>=140)&(edge<=172)]=2  # down-right '\'
b[(edge<8)|(edge>172)]=3      # horizontal
ori=np.bincount(lab[bnd]*5+b,minlength=(n+1)*5).reshape(-1,5).astype(np.float64)
area=np.bincount(lab.ravel(),minlength=n+1)
ys,xs=np.mgrid[0:H:1,0:W:1] if False else (None,None)
cy=ndi.mean(np.arange(H)[:,None].repeat(1,1)*np.ones((1,W)),lab,range(n+1)) if False else None
idx=np.arange(n+1)
cy=np.array(ndi.sum(np.broadcast_to(np.arange(H,dtype=np.float32)[:,None],(H,W)),lab,idx))/np.maximum(area,1)
cx=np.array(ndi.sum(np.broadcast_to(np.arange(W,dtype=np.float32)[None,:],(H,W)),lab,idx))/np.maximum(area,1)
border=np.zeros(n+1,bool); border[np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]]))]=True
np.savez('feat.npz',votes=votes,ori=ori,area=area,cx=cx/S,cy=cy/S,border=border)
print('done',n)
