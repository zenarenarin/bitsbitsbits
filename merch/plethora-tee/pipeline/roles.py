# Material-role colour map: every region gets a role; each colour direction is a palette over roles.
import numpy as np, cv2, json
from scipy import ndimage as ndi
S=4
line=np.load('line.npy'); lab=np.load('regions.npy'); n=lab.max(); H,W=line.shape
A=np.load('assign.npz',allow_pickle=True); col=A['col']; grp=A['grp']; face=A['face']
F=np.load('feat.npz'); area=F['area']; border=F['border']; cx=F['cx']; cy=F['cy']; votes=F['votes']
cfg=json.load(open('zones.json')); Z=cfg['groups']
def pm(polys):
    m=np.zeros((H,W),np.uint8)
    for p in polys: cv2.fillPoly(m,[np.array(p,np.int32)*S],1)
    return m.astype(bool)
def inz(polys,t=0.5): return (np.bincount(lab[pm(polys)],minlength=n+1)/np.maximum(area,1))>t
def ptin(poly):
    p=np.array(poly,np.float32); return np.array([cv2.pointPolygonTest(p,(float(x),float(y)),False)>=0 for x,y in zip(cx,cy)])
# ---- zones (source px)
W1_MASK=[[[405,232],[472,226],[505,330],[492,372],[440,362],[408,300]]]
W1_BIND=[[[285,180],[335,178],[362,300],[318,312]],[[420,368],[522,418],[515,458],[418,422]],[[262,470],[380,462],[352,565],[300,648],[250,645]]]
W1_WEAP=[[[290,40],[730,30],[730,420],[600,430],[520,470],[480,530],[455,500],[300,200]]]
W2_FACE=[[[630,585],[735,580],[740,700],[640,705]]]
W2_HAIR=[[[690,560],[1015,585],[1015,800],[930,960],[800,760],[720,700]]]
W2_BIND=[[[430,860],[540,850],[565,930],[480,1015],[395,1012]],[[785,950],[885,960],[895,1115],[825,1115]]]
W2_BLADE=[[[560,500],[645,512],[602,612],[532,642],[482,792],[418,797],[440,700],[500,560]]]
BG=[[[120,128],[740,128],[740,218],[120,218]],[[108,150],[245,150],[245,575],[108,575]],[[640,195],[965,195],[965,405],[640,405]]]
TETRIS=[[[270,30],[385,30],[385,125],[270,125]],[[235,115],[300,115],[300,170],[235,170]],[[510,215],[595,215],[595,310],[510,310]],[[145,1195],[245,1195],[245,1345],[145,1345]],[[815,290],[905,290],[905,375],[815,375]],[[445,1225],[525,1225],[525,1305],[445,1305]],[[55,995],[155,995],[155,1185],[55,1185]],[[40,760],[115,760],[115,885],[40,885]]]
TET_HUE=[0,3,2,1,2,2,3,0]   # hue slot per block object: 0 red,1 jade,2 ochre,3 blue
LB=[[[610,340],[830,330],[830,520],[610,525]]]; LB_DISP=[[[650,378],[812,362],[816,472],[650,504]]]
PAC=[[[700,490],[905,480],[905,565],[700,570]]]; HEARTS=[[[80,675],[215,675],[215,745],[80,745]]]; INV=[[[330,1160],[440,1160],[440,1260],[330,1260]]]
CHESS=[[[150,975],[400,975],[470,1095],[420,1150],[300,1185],[110,1105]],[[300,1355],[420,1355],[420,1430],[300,1430]]]
COINS=[[[180,615],[280,615],[280,700],[180,700]],[[60,925],[175,925],[175,1060],[60,1060]]]
PLANE=[[[720,60],[870,60],[870,145],[720,145]]]
JOY=[[[660,1030],[770,1030],[770,1150],[660,1150]],[[700,1180],[880,1180],[880,1250],[700,1250]]]
FLAGS=[[[890,420],[1000,420],[1000,560],[890,560]],[[250,810],[315,810],[315,900],[250,900]]]
RING=[[[840,945],[955,945],[955,1110],[840,1110]]]; GLASS=[[[515,1100],[585,1100],[585,1185],[515,1185]]]
LADDER=[[[735,225],[790,225],[790,330],[735,330]]]; DOOR=[[[355,690],[420,690],[420,800],[355,800]]]
STAIRS=[[[300,830],[470,830],[470,1000],[300,1000]],[[330,1250],[560,1250],[560,1400],[330,1400]],[[560,1150],[700,1150],[700,1300],[560,1300]],[[180,770],[300,770],[300,840],[180,840]]]
R={}  # role names -> id
def rid(name):
    if name not in R: R[name]=len(R)+1
    return R[name]
role=np.zeros(n+1,np.int32)
SHADE=np.zeros(n+1,bool)   # receives a flat form-shadow shape
fc={'top':'top','L':'L','R':'R','u':'u'}
def faceof(r):
    f=face[r]
    if f!='u': return f
    return {2:'top',4:'L',1:'R',3:'R',5:'top'}.get(int(col[r]),'top')
m=lambda p,t=0.5: inz(p,t)
zW1M,zW1B,zW1W=m(W1_MASK),m(W1_BIND),m(W1_WEAP); zW2F,zW2H,zW2B,zW2L=m(W2_FACE),m(W2_HAIR),m(W2_BIND),m(W2_BLADE)
zBG=m(BG); zLB,zLBD,zPAC,zHE,zINV=m(LB),m(LB_DISP),m(PAC),m(HEARTS),m(INV)
zCH,zCO,zPL,zJOY,zFL,zRING,zGL,zLAD,zDOOR,zST=m(CHESS),m(COINS),m(PLANE),m(JOY),m(FLAGS),m(RING),m(GLASS),m(LADDER),m(DOOR),m(STAIRS)
tet=[m([p]) for p in TETRIS]
for r in range(1,n+1):
    c=int(col[r]); g=int(grp[r])
    if border[r] or c==0: continue
    if g==1:
        if r==3: role[r]=rid('w1_weapon')
        elif c==2: role[r]=rid('w1_mask') if zW1M[r] else rid('w1_bind') if zW1B[r] else rid('w1_robe')
        elif c==3: role[r]=rid('w1_red_back') if cx[r]<190 or cy[r]<170 else rid('w1_red')
        elif c==4: role[r]=rid('w1_green')
        else: role[r]=rid('w1_brass')
        SHADE[r]=role[r] not in (R.get('w1_mask',-1),R.get('w1_weapon',-1))
        continue
    if g==2:
        if zW2L[r]: role[r]=rid({2:'w2_blade',4:'w2_blade_side',5:'w2_gem',3:'w2_gem',1:'w2_blade_side'}[c])
        elif c==2: role[r]=rid('w2_face') if zW2F[r] else rid('w2_bind') if zW2B[r] else rid('w2_hair') if zW2H[r] else rid('w2_cloth')
        elif c==4: role[r]=rid('w2_cloak') if area[r]>9000 else rid('w2_cloak_in')
        elif c==3: role[r]=rid('w2_accent')
        else: role[r]=rid('w2_orn')
        SHADE[r]=True
        continue
    f=faceof(r)
    if zLBD[r]: role[r]=rid('lb_display') if c in (0,1,2,4) else rid('lb_detail'); continue
    if zLB[r]: role[r]=rid('lb_detail') if c==5 else rid('lb_'+f); continue
    if zPAC[r]: role[r]=rid({5:'pac',3:'ghost_a',4:'ghost_b'}.get(c,'pellet' if area[r]<3000 else 'lb_'+f)); continue
    if zHE[r]: role[r]=rid('heart' if c==3 else 'lb_top'); continue
    if zINV[r]: role[r]=rid('glyph' if c==5 else 'lb_'+f); continue
    if zCH[r]:
        role[r]=rid('chess_detail' if c==5 else 'chess_sq' if (c==2 and face[r]=='top') else 'chess_piece' if c==2 else 'chess_dark'); SHADE[r]=role[r]==R['chess_piece'] if 'chess_piece' in R else False; continue
    if zCO[r] and c==5: role[r]=rid('coin'); continue
    if zPL[r]: role[r]=rid('plane' if c==2 else 'plane_detail'); SHADE[r]=c==2; continue
    if zJOY[r]: role[r]=rid('ctrl_accent' if c==3 else 'ctrl_'+f); continue
    if zFL[r]: role[r]=rid('flag' if c==2 else 'ctrl_accent' if c==3 else 'flag_pole'); continue
    if zRING[r]: role[r]=rid('ring_light' if c==2 else 'ring_dark'); continue
    if zGL[r]: role[r]=rid('sand' if c==5 else 'glass'); continue
    if zLAD[r]: role[r]=rid('brass'); continue
    hit=[k for k,t in enumerate(tet) if t[r]]
    if hit: role[r]=rid(f'blk{TET_HUE[hit[0]]}_{f}'); continue
    tier='bg' if zBG[r] else ('fg' if cy[r]>1040 else 'mg')
    if c==5: role[r]=rid('brass'); continue
    if c==3 and zST[r] and area[r]<20000 and f!='top': role[r]=rid('riser'); continue
    if face[r]=='u' and area[r]>15000:
        role[r]=rid(f'{tier}_curve_{"light" if c==2 else "dark"}'); SHADE[r]=True; continue
    role[r]=rid(f'{tier}_{f}')
np.save('role.npy',role); np.save('shade_r.npy',SHADE); json.dump(R,open('roles.json','w'),indent=0)
# ---- per-pixel role + form-shadow mask (light from upper-left)
full=np.load('full.npy'); VIS=np.load('VIS.npy'); KEY=np.load('KEY.npy')
P=role[full]
shadow=np.zeros((H,W),bool)
objs=ndi.find_objects(lab)
for r in np.where(SHADE)[0]:
    if r==0 or area[r]<1500 or objs[r-1] is None: continue
    sl=objs[r-1]; y0,y1=max(sl[0].start-4,0),min(sl[0].stop+4,H); x0,x1=max(sl[1].start-4,0),min(sl[1].stop+4,W)
    Rm=full[y0:y1,x0:x1]==r
    dmax=ndi.distance_transform_edt(lab[y0:y1,x0:x1]==r).max()
    k=int(np.clip(0.85*dmax,6,70))
    Rs=np.zeros_like(Rm); Rs[:-k,:-k]=Rm[k:,k:]       # region seen from k px down-right
    Sm=Rm&~Rs
    Sm=ndi.binary_opening(Sm,iterations=2)
    l,kk=ndi.label(Sm); 
    if kk: sz=np.bincount(l.ravel()); Sm&=~np.isin(l,np.where(sz<120)[0])
    if Sm.sum()>0.8*Rm.sum(): continue   # don't swallow whole thin forms
    shadow[y0:y1,x0:x1]|=Sm
# keyline roles
must=pm(cfg['mustard_lines']); G=np.load('G.npy')
K=np.zeros((H,W),np.uint8)
K[KEY]=1                                     # structural keyline
K[KEY&(VIS==5)]=2                            # drips
K[KEY&must]=3                                # burst / chevrons / keyhole
K[KEY&((G==1)|(G==2))]=4                     # warrior strand tips
K[KEY&pm([cfg['w2']['poly']])&(K==1)]=4      # strand tips inside the W2 hull
np.save('P.npy',P); np.save('shadow.npy',shadow); np.save('K.npy',K)
print('roles',len(R)); print(sorted(R,key=R.get))
