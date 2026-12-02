# Hybrid: A warriors x C scenery, reduced to 9 spot inks. Outlines = garment knockout (no ink).
INKS={ # id: (name, hex)
 'P':('Aged Parchment','#E8D9BD'), 'S':('Warm Stone','#C2AD88'), 'R':('Oxidised Vermilion','#B5452F'),
 'U':('Deep Rust','#74332A'), 'B':('Antique Brass','#B38B4D'), 'T':('Peacock Teal','#24847C'),
 'D':('Midnight Petrol','#173A3F'), 'Y':('Dusty Blue','#6C838A'), 'M':('Smoked Plum','#523F4B')}
G0=None  # garment (no ink)
# role: (base ink, form-shadow ink or None)
MAP={
 # Warrior 01 — warm
 'w1_mask':('P',None),'w1_robe':('P','S'),'w1_bind':('S','U'),'w1_red':('R','U'),'w1_red_back':('U',None),
 'w1_green':('D',None),'w1_brass':('B','U'),'w1_weapon':('S',None),
 # Warrior 02 — cool
 'w2_face':('P','S'),'w2_hair':('P','T'),'w2_cloth':('S','T'),'w2_bind':('P','S'),'w2_cloak':('T','M'),
 'w2_cloak_in':('P','S'),'w2_accent':('M',None),'w2_orn':('B','U'),'w2_blade':('P','S'),'w2_blade_side':('T','M'),'w2_gem':('B',None),
 # scenery — C family, value by depth
 'bg_top':('D',None),'bg_L':('M',None),'bg_R':(G0,None),'bg_curve_light':('D','M'),'bg_curve_dark':('M',None),
 'mg_top':('Y',None),'mg_L':('D',None),'mg_R':(G0,None),'mg_curve_light':('Y','D'),'mg_curve_dark':('D',None),
 'fg_top':('P',None),'fg_L':('Y',None),'fg_R':('D',None),'fg_curve_light':('P','S'),'fg_curve_dark':('D',None),
 'stage':('D',None),'riser':('R',None),'brass':('B',None),
 'lb_top':('Y',None),'lb_L':('D',None),'lb_R':('D',None),'lb_display':('P',None),'lb_detail':('B',None),
 'pac':('B',None),'pellet':('P',None),'ghost_a':('R',None),'ghost_b':('Y',None),'heart':('R',None),'glyph':('B',None),
 'chess_sq':('P',None),'chess_piece':('P','S'),'chess_detail':('B',None),'chess_dark':(G0,None),
 'coin':('B',None),'plane':('P','S'),'plane_detail':('R',None),
 'ctrl_top':('Y',None),'ctrl_L':('D',None),'ctrl_R':('D',None),'ctrl_accent':('R',None),
 'flag':('P',None),'flag_pole':('B',None),'ring_light':('P',None),'ring_dark':('R',None),'sand':('B',None),'glass':('P',None),
}
BLK={0:('R','U','M'),1:('Y','D','M'),2:('S','B','U'),3:('P','Y','D')}   # tetris hue -> (top, L, R)
KEYL={1:'Y',2:'B',3:'B',4:'P'}   # structural, drips, focal burst/chevrons, warrior strand tips
def role_inks(name):
    if name.startswith('blk'):
        h=int(name[3]); f=name.split('_')[1]; t=BLK[h]
        return ({'top':t[0],'L':t[1],'R':t[2],'u':t[1]}[f],None)
    return MAP[name]
