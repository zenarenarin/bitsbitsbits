import numpy as np, glob
from PIL import Image, ImageDraw, ImageFont
from final_inks import INKS
code=list(INKS)
v=np.array(Image.open('out2/plethora-tee_print-on-black_4096.png').convert('RGB')).astype(int)[:6140]
INK=np.load('INKMAP.npy')
pal=np.array([[0,0,0]]+[[int(h[i:i+2],16) for i in (1,3,5)] for _,h in INKS.values()])
pal2=np.vstack([pal,[[0x16,0x15,0x15]]])
cls=((v[...,None,:]-pal2[None,None])**2).sum(-1).argmin(-1); cls[cls==len(pal)]=0
print('vector vs colour map agreement: %.4f'%(cls==INK).mean())
F=lambda s,b=True: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),s)
order=sorted(range(1,10),key=lambda i:-(0.2126*pal[i][0]+0.7152*pal[i][1]+0.0722*pal[i][2]))
cov=np.bincount(INK.ravel(),minlength=10)[1:]; cov=cov/cov.sum()*100
use={'P':'Fox mask & robe, W2 hair & cloak lining, chess, display, lit tops','S':'Bindings, W2 trousers, chain blade, warm form shadows','B':'Coins, ornaments, beads, burst, drips, sand','Y':'Midground architecture, housings, structural keylines','R':'Fox ribbons, risers, joystick, hearts, ghost','T':'RESERVED FOR WARRIOR 02: cloak, beak mask, hat, hair shadows','M':'W2 cloak shadows & accents, background side planes','U':'Fox rear ribbons, red & binding shadows','D':'Stage under W2, scenery shaded sides, background tops'}
im=Image.new('RGB',(1500,1500),'#F4EFE6'); dr=ImageDraw.Draw(im)
dr.text((60,50),'PLETHORA — FINAL INKS',font=F(44),fill='#161515')
dr.text((60,110),'Warrior identities from A × scenery from C · 9 spot inks + white underbase · black garment',font=F(22,False),fill='#555')
dr.text((60,145),'Outlines = garment knockout (no ink). Print order top to bottom (light → dark), lighter inks trapped 0.5 px under darker.',font=F(22,False),fill='#555')
for k,c in enumerate(order):
    key=code[c-1]; n,h=INKS[key]; y=210+k*138
    dr.rectangle([60,y,280,y+115],fill=h,outline='#161515',width=2); r,g,b=pal[c]
    dr.text((310,y+8),f'{k+1:02d}  {n}',font=F(32),fill='#161515')
    dr.text((310,y+50),f'HEX {h}   RGB {r} {g} {b}   coverage {cov[c-1]:.1f}%',font=F(24,False),fill='#161515')
    dr.text((310,y+84),use[key],font=F(21,False),fill='#666')
im.save('out2/plethora-tee_swatches.png')
files=sorted(glob.glob('out2/separations/*.png')); ims=[Image.open(f).convert('RGB') for f in files]; w,h=ims[0].size; pad=24; top=56
sheet=Image.new('RGB',(5*w+6*pad,2*(h+top)+3*pad),'#E9E5DC'); d=ImageDraw.Draw(sheet)
for i,(f,im2) in enumerate(zip(files,ims)):
    x=pad+(i%5)*(w+pad); y=pad+(i//5)*(h+top+pad); k=int(f.split('/')[-1][:2])
    if k==0: col,label='#FFFFFF','00 WHITE UNDERBASE'
    else: c=order[k-1]; col=INKS[code[c-1]][1]; label=f'{k:02d} {INKS[code[c-1]][0].upper()}  {col}'
    d.rectangle([x,y,x+w,y+top-8],fill=col,outline='#999'); d.text((x+12,y+12),label,font=F(22),fill='#161515' if k<=4 else '#F4EFE6')
    sheet.paste(im2,(x,y+top))
sheet.save('out2/plethora-tee_separations-sheet.png')
