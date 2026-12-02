import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
S=4
g=np.array(Image.open('src_line.webp').convert('L')).astype(np.float32)
H,W=g.shape
up=cv2.resize(g,(W*S,H*S),interpolation=cv2.INTER_CUBIC)
up=cv2.GaussianBlur(up,(0,0),1.2)
line=up<140
# remove tiny specks (noise) from line layer and tiny holes
lab,n=ndi.label(line); sz=ndi.sum(line,lab,range(1,n+1))
line[np.isin(lab,np.where(sz<40)[0]+1)]=False
hole=~line; lab,n=ndi.label(hole); sz=ndi.sum(hole,lab,range(1,n+1))
line[np.isin(lab,np.where(sz<30)[0]+1)]=True
np.save('line.npy',line)
Image.fromarray((~line*255).astype(np.uint8)).save('line4x.png')
lab,n=ndi.label(~line); sz=np.bincount(lab.ravel())
print('size',line.shape,'regions',n,'>=2000px',(sz[1:]>=2000).sum(),'>=200',(sz[1:]>=200).sum())
np.save('regions.npy',lab.astype(np.int32))
