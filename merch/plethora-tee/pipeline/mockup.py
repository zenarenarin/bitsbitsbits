import sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0,'.')
from final_inks import INKS
rng=np.random.default_rng(7)
CW,CH=2400,3000; PPI=60            # 60 px per inch on the garment
cx=CW//2
# ---------- garment silhouette (oversized boxy tee, back view, dropped shoulders)
def bez(p0,p1,p2,n=40):
    t=np.linspace(0,1,n)[:,None]; return ((1-t)**2*p0+2*(1-t)*t*p1+t**2*p2)
L=[]
neck_y=360; neck_hw=230
L+= [ (cx-neck_hw,neck_y) ]
L+= list(bez(np.array([cx-neck_hw,neck_y]),np.array([cx-560,385]),np.array([cx-760,455]),30))          # shoulder
L+= list(bez(np.array([cx-760,455]),np.array([cx-930,640]),np.array([cx-1035,930]),30))               # sleeve top
L+= list(bez(np.array([cx-1035,930]),np.array([cx-900,985]),np.array([cx-735,1035]),20))              # sleeve hem
L+= list(bez(np.array([cx-735,1035]),np.array([cx-748,1060]),np.array([cx-752,1110]),10))             # underarm
L+= list(bez(np.array([cx-752,1110]),np.array([cx-760,1900]),np.array([cx-765,2620]),30))             # side seam
L+= list(bez(np.array([cx-765,2620]),np.array([cx,2650]),np.array([cx+765,2620]),60))                 # hem
R=[(2*cx-x,y) for x,y in L[1:-1][::-1] if True]
left=L[:L.index(L[-1])] if False else L
poly=[tuple(map(float,p)) for p in L]
right=[(2*cx-x,y) for x,y in reversed(poly[:-61])]
poly=poly+right
neck=list(bez(np.array([cx+neck_hw,neck_y]),np.array([cx,neck_y+70]),np.array([cx-neck_hw,neck_y]),40))
S=2
m=Image.new('L',(CW*S,CH*S),0); d=ImageDraw.Draw(m)
d.polygon([(x*S,y*S) for x,y in poly+[tuple(p) for p in neck]],fill=255)
mask=np.array(m.resize((CW,CH),Image.LANCZOS)).astype(np.float32)/255
# ---------- fabric relief: folds + drape noise
yy,xx=np.mgrid[0:CH,0:CW].astype(np.float32)
def seg(ax,ay,bx,by,w,a):
    px,py=xx-ax,yy-ay; vx,vy=bx-ax,by-ay; t=np.clip((px*vx+py*vy)/(vx*vx+vy*vy),0,1)
    dd=np.hypot(px-t*vx,py-t*vy); return a*np.exp(-(dd/w)**2)
H=np.zeros((CH,CW),np.float32)
folds=[(cx-735,1080,cx-380,1500,70,1.0),(cx+735,1080,cx+420,1450,65,0.9),(cx-700,1150,cx-520,1900,90,0.7),
       (cx+690,1300,cx+560,2100,80,0.8),(cx-300,2350,cx+150,2560,60,0.6),(cx-760,2200,cx-420,2560,70,0.7),
       (cx+760,2300,cx+520,2600,60,0.6),(cx-760,470,cx-500,700,55,0.6),(cx+760,470,cx+520,720,55,0.6),
       (cx-1000,900,cx-820,700,40,0.6),(cx+1000,900,cx+820,690,40,0.6),(cx-150,1750,cx+250,1980,110,0.35),(cx+300,850,cx+520,1150,90,0.35)]
for f in folds: H+=seg(*f)
low=cv2.GaussianBlur(rng.standard_normal((CH,CW)).astype(np.float32),(0,0),70); H+=low/low.std()*0.07
H=cv2.GaussianBlur(H,(0,0),6)
gx=cv2.Sobel(H,cv2.CV_32F,1,0,ksize=5)/32; gy=cv2.Sobel(H,cv2.CV_32F,0,1,ksize=5)/32
nz=np.ones_like(H); nx,ny=-gx*13,-gy*13; nn=np.sqrt(nx**2+ny**2+nz**2)
light=np.array([-0.45,-0.6,0.66]); light/=np.linalg.norm(light)
shade=(nx*light[0]+ny*light[1]+nz*light[2])/nn                        # 0..1
shade=shade/shade[mask>0.5].mean()
edge=cv2.GaussianBlur((mask>0.5).astype(np.float32),(0,0),25)        # soft roll-off at garment edges
shade*=0.80+0.20*edge
shade*=1.10-0.22*((xx/CW)*0.6+(yy/CH)*0.4)   # soft key light from upper left
# knit texture
knit=(np.sin(xx*2.1)*0.5+np.sin(yy*1.3+np.sin(xx*0.7))*0.5)*0.5+rng.standard_normal((CH,CW))*0.6
knit=cv2.GaussianBlur(knit.astype(np.float32),(0,0),0.7); knit/=knit.std()
base=np.array([11,11,12],np.float32)
shirt=base[None,None,:]*(shade[...,None]*(1+0.06*knit[...,None]))
shirt+=np.clip(shade-1.0,0,None)[...,None]*5                          # sheen on fold crests
# ---------- print: 12 in wide, 3.5 in below collar, knockout outlines, follows folds
INK=np.load('INKMAP.npy'); pal=np.array([[0,0,0]]+[[int(h[i:i+2],16) for i in (1,3,5)] for _,h in INKS.values()],np.float32)
PW_IN=float(sys.argv[2]) if len(sys.argv)>2 else 12.0; TOP_IN=float(sys.argv[3]) if len(sys.argv)>3 else 3.5
pw=int(PW_IN*PPI); ph=int(round(pw*INK.shape[0]/INK.shape[1])); top=neck_y+35+int(TOP_IN*PPI)-20
rgb=pal[INK]; a=(INK>0).astype(np.float32)
if len(sys.argv)>4:   # optional: transparent print PNG (outlines knocked out) instead of the colour map
    im=np.array(Image.open(sys.argv[4]).convert('RGBA').resize((INK.shape[1],INK.shape[0]),Image.LANCZOS)).astype(np.float32)
    rgb=im[...,:3]; a=im[...,3]/255.0
rgbp=cv2.resize(rgb*a[...,None],(pw,ph),interpolation=cv2.INTER_AREA); ap=cv2.resize(a,(pw,ph),interpolation=cv2.INTER_AREA)
art=np.zeros((CH,CW,3),np.float32); al=np.zeros((CH,CW),np.float32)
x0=cx-pw//2; art[top:top+ph,x0:x0+pw]=rgbp; al[top:top+ph,x0:x0+pw]=ap
mx=xx+gx*-6; my=yy+gy*-6                                            # displacement by relief
art=cv2.remap(art,mx,my,cv2.INTER_LINEAR); al=cv2.remap(al,mx,my,cv2.INTER_LINEAR)
col=np.where(al[...,None]>1e-4,art/np.maximum(al[...,None],1e-4),0)
inklit=col*np.clip(shade,0.55,1.25)[...,None]*(1+0.035*knit[...,None])  # plastisol sits on the knit, picks up its light
inklit*=0.97
out=shirt*(1-al[...,None])+inklit*al[...,None]
# ---------- construction details: collar rib, seams, hem stitch
det=np.zeros((CH,CW),np.float32)
dd=Image.new('L',(CW*S,CH*S),0); D=ImageDraw.Draw(dd)
rib=list(bez(np.array([cx+neck_hw+6,neck_y-4]),np.array([cx,neck_y+105]),np.array([cx-neck_hw-6,neck_y-4]),60))
for k in range(0,40,7): D.line([((x)*S,(y+k*0.55)*S) for x,y in rib],fill=60,width=2*S)
D.line([((x)*S,(y+24)*S) for x,y in rib],fill=150,width=3*S)
sh=list(bez(np.array([cx-neck_hw,neck_y]),np.array([cx-560,385]),np.array([cx-760,455]),30))
for side in (1,-1):
    pts=[((cx+side*(x-cx))*S,y*S) for x,y in sh]; D.line(pts,fill=130,width=3*S)
    arm=list(bez(np.array([cx-760,455]),np.array([cx-735,760]),np.array([cx-748,1080]),30))
    D.line([((cx+side*(x-cx))*S,y*S) for x,y in arm],fill=150,width=3*S)
    sl=list(bez(np.array([cx-1012,880]),np.array([cx-880,930]),np.array([cx-730,980]),20))
    for x0_,y0_ in zip(range(0,len(sl)-1,2),range(0,1)) : pass
    for i in range(0,len(sl)-1,1):
        if i%2==0: D.line([((cx+side*(sl[i][0]-cx))*S,sl[i][1]*S),((cx+side*(sl[i+1][0]-cx))*S,sl[i+1][1]*S)],fill=110,width=2*S)
hem=list(bez(np.array([cx-760,2560]),np.array([cx,2590]),np.array([cx+760,2560]),160))
for i in range(0,len(hem)-1,2): D.line([(hem[i][0]*S,hem[i][1]*S),(hem[i+1][0]*S,hem[i+1][1]*S)],fill=110,width=2*S)
det=np.array(dd.resize((CW,CH),Image.LANCZOS)).astype(np.float32)/255
det_sh=np.roll(det,3,0)
out=out*(1-0.45*det[...,None])+np.array([30,30,32])*np.clip(det_sh-det,0,1)[...,None]*0.9
# collar band slightly different shade (rib knit)
rb=Image.new('L',(CW*S,CH*S),0); D2=ImageDraw.Draw(rb); D2.line([((x)*S,(y+12)*S) for x,y in rib],fill=255,width=26*S)
rb=np.array(rb.resize((CW,CH),Image.LANCZOS)).astype(np.float32)/255
rid=(0.5+0.5*np.sin(xx*1.6))*rb
out=out*(1-0.10*rb[...,None])+ (rid*4)[...,None]
# ---------- background + contact shadow
bgc=np.array([214,210,203],np.float32)
vig=1-0.18*(((xx-cx)/CW)**2+((yy-CH*0.5)/CH)**2)*2
bg=bgc[None,None,:]*vig[...,None]*(1+0.01*rng.standard_normal((CH,CW,1)))
shm=cv2.GaussianBlur(np.roll(np.roll(mask,18,0),10,1),(0,0),28)
bg*=(1-0.38*shm)[...,None]
final=bg*(1-mask[...,None])+out*mask[...,None]
Image.fromarray(np.clip(final,0,255).astype(np.uint8)).save(sys.argv[1] if len(sys.argv)>1 else 'mock/tee_back.png')
# detail crop at print scale
Image.fromarray(np.clip(final,0,255).astype(np.uint8)).crop((cx-420,top+260,cx+420,top+960)).save(sys.argv[1].replace('.png','_detail.png'))
print('print box',x0,top,pw,ph)
