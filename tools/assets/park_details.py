"""Park structures surveyed in survey.json. Uses the isolated park_models scene helpers."""
survey=json.loads((cache/'survey.json').read_text())

def points(key):
    return list(zip(key[::2],key[1::2]))

def orient(x,z,angle):
    for j,(u,b,h) in enumerate(verts):
        verts[j]=(x+u*cos(angle)-b*sin(angle),-z+u*sin(angle)+b*cos(angle),h)

def covered_hall():
    # The two long ends project beyond the side aisles. The vault spans the central nave.
    pts=points(survey['arena'])
    x,z=pts[2]
    u,v=pts[13]
    theta=math.atan2(u-x,v-z)
    coral='bd5256'
    glazing='263740'
    roof='bec5d0'
    block(ash,0,5.9,0,30.75,11.8,61.1)
    for side in [-1,1]:
        block(coral,0,5,side*30.55,30.7,10,.25)
        for j in range(7):
            a=(j-3)*4.32
            for y in [2.25,6.4,9.65]:
                block(glazing,a,y,side*30.73,3.81,3.7 if y<8 else 1.94,.12)
                block(steel,a,y,side*30.81,.072,3 if y<8 else 1.94,.1)
            block(coral,a-2.09,5.3,side*30.78,.32,10.6,.42)
        block(steel,0,10.93,side*30.79,31,.34,.65)
        for j in range(31):
            a=j-15
            h=6.3*math.sqrt(1-(a/15.6)**2)
            block('697382',a,11+h/2,side*30.6,1.02,h,.22)
            block(ash,a,11+h/2,side*30.76,.06,h,.1)
        width=9.8 if side>0 else 8.45
        centre=side*(15.35+width/2)
        block('8c969e',centre,5.45,0,width,10.9,39.98)
        block(roof,centre,11.04,0,width+.18,.28,40.2)
        for j in range(9):
            for y in [2.35,6.23]:
                block(glazing,side*(15.39+width),y,(j-4)*4.38,.17,3.2,4)
            block(coral,side*(15.6+width),4,(j-4.5)*4.38,.48,8,.38)
        for y in [.25,4.23,8.07]:block(coral,side*(15.56+width),y,0,.45,.53,40)
        for end in [-1,1]:
            for y in [2.35,6.23]:
                block(glazing,centre,y,20*end,width-.5,3.28,.18)
                block(coral,centre,y-1.89,20.15*end,width,.5,.45)
    # Folded zinc standing seams and shallow transverse ribs.
    def arc(i,d,lift=0):
        t=pi*i/44
        return (15.52*cos(t),11.1+(6.4+lift)*sin(t),d)
    for i in range(44):
        a,b=arc(i,0),arc(i+1,0)
        surface([[(x,y,d) for x,y in [(a[0],a[1]),(b[0],b[1]),(b[0],b[1]-.2),(a[0],a[1]-.2)]] for d in [-31,31]],roof,False)
        beam(arc(i,-31,.08),arc(i,31,.08),.046,'9aa6b4',4)
        for d in [-31,-20,20,31]:beam(arc(i,d,.18),arc(i+1,d,.18),.134,'e2e4ed',5)
    for d in range(-27,28,3):
        beam((0,17.42,d),(0,17.96,d),.31,steel,10)
        beam((0,17.96,d),(0,18.09,d),.62,roof,12)
    for y,h,r,c in [(0,4,2.82,glazing),(4,4,2.8,glazing),(8,4.8,2.84,'828789')]:
        loft(c,[(y,r,r,19,19),(y+h,r,r,19,19)],24)
        loft(coral if y<8 else steel,[(y,3,3,19,19),(y+.48,3,3,19,19)],24)
    orient((x+u)/2,(z+v)/2,theta)
    finish('Arena')

def pool_deck():
    for k,raw in enumerate(survey['pools']):
        pts=points(raw)
        x,z=pts[0]
        a,b=pts[3]
        angle=math.atan2(z-b,a-x)
        w=math.hypot(x-a,z-b)
        d=math.dist(pts[0],pts[1])
        for s in [-1,1]:
            block('e5ecec',0,.13,s*(d/2+.12),w+.54,.19,.32)
            block('e5ecec',s*(w/2+.12),.13,0,.32,.19,d)
            if not k:
                for i in range(6):
                    p=(i-2.5)*d/6
                    block('f6f8f6',s*(w/2+.71),.31,p,.52,.43,.51)
                    block('459acc',s*(w/2+.71),.56,p,.63,.1,.62)
        if not k:
            for lane in range(-2,3):
                for segment in range(44):
                    c='d63a32' if segment<4 or segment>=40 else ('f4f4ee' if segment%2 else '2774bc')
                    beam(((segment/44-.5)*w,.108,lane*d/6),(((segment+1)/44-.5)*w,.108,lane*d/6),.07,c,5)
        orient((x+pts[2][0])/2,(z+pts[2][1])/2,angle)
        finish('Natatorium'+str(k))

def colonnade():
    pts=points(survey['columns'])
    ivory='f1e6cc'
    for i,(a,b) in enumerate(zip(pts,pts[1:])):
        n=round(math.dist(a,b)/2.9)
        for j in range(n+(i==len(pts)-2)):
            x,z=[u+(v-u)*j/n for u,v in zip(a,b)]
            block('cdbfa7',x,.24,z,.86,.48,.86)
            loft(ivory,[(h,r,r,x,z) for h,r in [(.45,.39),(.6,.39),(.69,.3),(.79,.32),(.89,.245),(4.64,.195),(4.8,.24),(5,.35),(5.17,.37)]],14)
            for k in range(8):
                t=k*pi/4
                oval(ivory,x+.287*cos(t),4.99,z+.287*sin(t),.09,.155,.09,5)
            block(ivory,x,5.22,z,.84,.16,.84)
        dx,dz=b[0]-a[0],b[1]-a[1]
        for y,r,c in [(5.45,.35,ivory),(5.76,.19,'dccfb1'),(5.92,.18,ivory),(.11,.27,'c7b69c')]:
            start=len(verts)
            block(c,0,y,0,math.hypot(dx,dz)+.13,r,.93 if y>1 else 1.48)
            t=math.atan2(dz,dx)
            for j in range(start,len(verts)):
                u,v,h=verts[j]
                verts[j]=((a[0]+b[0])/2+u*cos(t)+v*sin(t),-(a[1]+b[1])/2-u*sin(t)+v*cos(t),h)
    finish('Colonnade')

covered_hall()
pool_deck()
colonnade()
def annexes():
    # The smaller covered court and the three service wings follow their own OSM rings.
    for index,outline in enumerate(survey['annexes']):
        pts=points(outline)
        h=[7.8,7.6,3.4,9.1][index]
        for (x,z),(u,v) in zip(pts,pts[1:]):
            length=math.hypot(u-x,v-z)
            dx,dz=(u-x)/length,(v-z)/length
            start=len(verts)
            block('ab4c50',length/2,h/2,0,length,h,.2)
            block('b6bdc6',length/2,h,0,length,.37,.4)
            if length>1:
                count=max(1,math.ceil(length/3.8))
                w=length/count
                for i in range(count):
                    for y in ([1.7] if h<4 else [1.9,5.4]):
                        block('30414a',(i+.5)*w,y,0,w*.87,2.62,.26)
                        block('70787d',(i+.5)*w,y,0,.08,2.62,.33)
            for j in range(start,len(verts)):
                a,b,c=verts[j]
                verts[j]=(x+a*dx+b*dz,-z-a*dz+b*dx,c)
        base=len(verts)
        verts.extend((x,-z,h) for x,z in pts[:-1])
        faces.append(tuple(range(base,len(verts))))
        colors.append((.66,.7,.74,1))
        smooth.append(False)
        if index==3:
            for k in range(1,14):
                t=k/14
                a,b=pts[0],pts[4]
                x,z=a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t
                beam((x,h+.07,z),(x+20.4,h+.07,z-.49),.084,'f2f2ef',5)
        finish('ArenaWing'+str(index))

annexes()

# Surveyed monuments (positions from OSM nodes in park.py). Generic, non-portrait figures; sizes are interpretations.
granite='8f8a84'
plinth='6b6762'
bronze='4d5a48'
bronze_dark='3a4336'

def figure(y0,s,raised=True):
    """A standing bronze figure in a long coat, facing +z; s is the scale (1 = 1.8 m)."""
    for side in [-1,1]:
        beam((side*.11*s,y0,0),(side*.1*s,y0+.92*s,0),.085*s,bronze_dark,6)
        block(bronze_dark,side*.11*s,y0+.04*s,.06*s,.13*s,.08*s,.3*s)
    loft(bronze,[(y0+.38*s,.31*s,.22*s,0,0),(y0+.9*s,.26*s,.17*s,0,0),(y0+1.42*s,.25*s,.15*s,0,0),(y0+1.5*s,.12*s,.1*s,0,0)],12)
    oval(bronze,0,y0+1.62*s,0,.075*s,.07*s,.075*s,8)
    oval(bronze,0,y0+1.74*s,.01*s,.105*s,.125*s,.115*s,10)
    sh=y0+1.4*s
    beam((-.27*s,sh,0),(-.33*s,sh-.55*s,.05*s),.06*s,bronze,6)
    if raised:beam((.27*s,sh,0),(.42*s,sh+.42*s,.3*s),.06*s,bronze,6)
    else:beam((.27*s,sh,0),(.3*s,sh-.5*s,.12*s),.06*s,bronze,6)

def monument():
    block(plinth,0,.25,0,4.6,.5,4.6,.04)
    block(granite,0,.7,0,3.6,.4,3.6,.04)
    block(granite,0,2.5,0,2.5,3.2,2.5,.05)
    block(plinth,0,4.2,0,2.95,.3,2.95,.06)
    block(bronze,0,2.3,1.27,1.3,.85,.05)
    for side in [-1,1]:block(bronze_dark,side*1.2,1.05,1.2,.3,.3,.3,.05)
    figure(4.35,1.55)
    finish('Monument')

def bust():
    block(plinth,0,.12,0,1.0,.24,1.0,.03)
    block(granite,0,.95,0,.6,1.5,.6,.03)
    block(plinth,0,1.76,0,.76,.14,.76,.03)
    block(bronze,0,1.25,.31,.34,.22,.02)
    oval(bronze,0,1.98,0,.3,.17,.17,12)
    beam((0,2.05,0),(0,2.2,.01),.07,bronze,8)
    oval(bronze,0,2.33,.02,.12,.15,.13,10)
    finish('Bust')

def bandstand():
    # Octagonal raised glorieta with eight cast-iron columns, a railing and a zinc roof.
    loft(granite,[(0,5.3,5.3,0,0),(1.0,5.3,5.3,0,0),(1.0,5.45,5.45,0,0),(1.12,5.45,5.45,0,0)],8,soft=False)
    for k in range(4):block(granite,0,.15+k*.25,5.45+.35*(3-k),2.4,.3+k*.25,.4)
    top=[(5.0*cos(i*pi/4+pi/8),5.0*sin(i*pi/4+pi/8)) for i in range(8)]
    for i,(x,z) in enumerate(top):
        beam((x,1.12,z),(x,4.3,z),.13,'ece8df',8)
        u,v=top[(i+1)%8]
        if i!=1:
            for y in [1.3,2.05]:beam((x,y,z),(u,y,v),.035,ash,4)
            for k in range(1,8):
                t=k/8
                beam((x+(u-x)*t,1.3,z+(v-z)*t),(x+(u-x)*t,2.05,z+(v-z)*t),.02,ash,4)
        beam((x,4.3,z),(u,4.3,v),.09,'ece8df',5)
    loft('5d6a70',[(4.25,5.75,5.75,0,0),(4.45,5.75,5.75,0,0),(6.3,.35,.35,0,0),(6.9,.06,.06,0,0)],8,soft=False)
    finish('Bandstand')

monument()
bust()
bandstand()
