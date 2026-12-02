import numpy as np, cv2
from PIL import Image
a=np.array(Image.open('src_line.webp').convert('L'))
b=np.array(Image.open('ref_colour.webp').convert('L'))
ea=cv2.GaussianBlur(cv2.Canny(a,60,150).astype(np.float32),(0,0),4)
eb=cv2.GaussianBlur(cv2.Canny(b,60,150).astype(np.float32),(0,0),4)
best=None
for warp_mode in [cv2.MOTION_AFFINE]:
  M=np.eye(2,3,dtype=np.float32)
  cc,M=cv2.findTransformECC(ea,eb,M,warp_mode,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,500,1e-6),None,5)
  print(cc,M)
np.save('M_ref_to_src.npy',M)
# warp ref into src frame
ref=np.array(Image.open('ref_colour.webp').convert('RGB'))
w=cv2.warpAffine(ref,M,(a.shape[1],a.shape[0]),flags=cv2.INTER_NEAREST|cv2.WARP_INVERSE_MAP)
Image.fromarray(w).save('ref_aligned.png')
ov=w.copy(); ov[a<110]=[255,0,255]
Image.fromarray(ov).save('overlay.png')
