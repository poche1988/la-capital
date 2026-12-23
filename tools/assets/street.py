"""Run from Blender's scripting workspace. Exports an isolated scene in game metres."""
import bpy
import math
import random
from math import cos, sin, pi
from pathlib import Path

# Authors work in game coordinates. Convert Y-up to Blender Z-up on insertion.
root = Path(__file__).resolve().parents[2]
verts, faces, colors, smooth = [], [], [], []
rng = random.Random(1810)


def surface(rows, color, soft=True, axis=1):
    start = len(verts)
    n = len(rows[0])
    for row in rows:
        for x, y, z in row:
            if axis == 2:
                x, y, z = x, z, -y
            if axis == 0:
                x, y, z = y, -x, z
            verts.append((x, -z, y))

    def face(indices, c, shade):
        faces.append(tuple(start + i for i in indices))
        colors.append(tuple(int(c[i:i+2],16)/255 for i in (0,2,4))+(1,))
        smooth.append(shade)

    for j in range(len(rows)-1):
        for i in range(n):
            a, b = n*j+i, n*j+(i+1)%n
            face((a,a+n,b+n,b), color(i,j) if callable(color) else color, soft)
    end = n*(len(rows)-1)
    face(range(n), color(0,0) if callable(color) else color, False)
    face(range(end+n-1,end-1,-1), color(0,len(rows)-2) if callable(color) else color, False)


def loft(c, rings, n=12, axis=1, soft=True):
    surface([[(x+rx*cos(2*pi*i/n), y, z+rz*sin(2*pi*i/n)) for i in range(n)]
             for y,rx,rz,x,z in rings], c, soft, axis)


def oval(c,x,y,z,w,h,d,n=10):
    loft(c,[(y+h*sin(a),w*cos(a),d*cos(a),x,z) for a in (-1.49,-.8,0,.8,1.49)],n)


def block(c,x,y,z,w,h,d,bevel=0):
    a,b=w/2,d/2
    r=min(bevel,a*.9,b*.9,h*.42)
    levels=[(-h/2,r),(-h/2+r,0),(h/2-r,0),(h/2,r)] if r else [(-h/2,0),(h/2,0)]
    rows=[]
    for dy,inset in levels:
        u,v=a-inset,b-inset
        t=min(r,u*.8,v*.8)
        pts=[(u,-v+t),(u,v-t),(u-t,v),(-u+t,v),(-u,v-t),(-u,-v+t),(-u+t,-v),(u-t,-v)] if r else [(u,-v),(u,v),(-u,v),(-u,-v)]
        rows.append([(x+i,y+dy,z+j) for i,j in pts])
    surface(rows,c,False)


def finish(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    layer=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    for p,c,s in zip(mesh.polygons,colors,smooth):
        p.use_smooth=s
        for i in p.loop_indices:
            layer.data[i].color_srgb=c
    obj=bpy.data.objects.new(name,mesh)
    stage.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    colors.clear()
    smooth.clear()


ink,cream,red,skin,hair='222434','fff1d7','db3041','c88460','301f21'
sides=(-1,1)


def runner():
    # Left and right halves share an unbroken, tailored shoulder line.
    loft(lambda i,j: (red if 4<=i<12 else ink) if j not in (0,7) else '4c2431',
         [(y,w,d,0,z) for y,w,d,z in [(-.075,.21,.149,0),(-.045,.219,.155,0),(.012,.211,.144,0),(.05,.224,.151,0),(.14,.191,.131,0),(.35,.24,.148,.01),(.466,.266,.14,0),(.53,.213,.117,0),(.575,.106,.098,0)]],16)
    loft(cream,[(.549,.151,.106,0,0),(.569,.11,.104,0,0)],16)
    loft(skin,[(.552,.085,.083,0,0),(.693,.075,.079,0,.01)])
    for s in sides:
        block(cream,s*.175,.522,0,.106,.017,.174,.006)
        block(cream,s*.052,.30,-.16,.042,.21,.009)
        block(cream,s*.052-.013,.395,-.16,.065,.027,.009)
    block('edbb61',.115,.369,.145,.061,.065,.012,.005)
    block(ink,.115,.375,.154,.033,.039,.008)
    finish('Kit')
    loft(ink,[(-.14,.204,.145,0,0),(.048,.218,.135,0,0)])
    finish('Hip')
    loft(skin,[(y,w,d,0,z) for y,w,d,z in [(-.012,.06,.067,.06),(.023,.092,.107,.036),(.073,.127,.122,.016),(.147,.133,.14,0),(.216,.129,.135,0),(.266,.084,.095,0)]],16)
    oval(hair,0,.132,-.076,.142,.14,.092)
    for i in range(14):
        a=i*pi/7
        oval(hair if i%3 else '462d26',.094*cos(a),.216+.014*cos(a*3),.109*sin(a)-.012,.058,.064,.059,8)
    oval(hair,.006,.255,-.008,.119,.061,.116)
    for s in sides:
        oval(skin,.128*s,.101,0,.026,.039,.022)
        oval(cream,.052*s,.123,.133,.028,.012,.009)
        oval(hair,.052*s,.124,.142,.011,.012,.006)
        oval(hair,.052*s,.152,.128,.036,.008,.01)
        oval(hair,.118*s,.144,-.01,.02,.058,.069)
    oval('bc7354',0,.093,.147,.018,.031,.022)
    oval('84473c',0,.048,.143,.037,.006,.007)
    finish('Face')
    for s,name in [(-1,'Left'),(1,'Right')]:
        loft(lambda i,j: cream if j==1 else (red if s<0 else ink),[(y,w,w,s*x,0) for y,w,x in [(-.231,.083,.021),(-.206,.089,.022),(-.19,.087,.022),(-.064,.101,.008),(.009,.096,-.006),(.06,.064,-.027),(.069,.035,-.045)]])
        oval(skin,.018*s,-.253,0,.066,.105,.068)
        finish(name+'Sleeve')
    loft(skin,[(-.294,.043,.045,0,.018),(-.19,.048,.05,0,.009),(-.09,.064,.066,0,0),(.015,.058,.063,0,0)])
    oval(skin,0,-.343,.02,.052,.093,.06)
    oval(skin,.018,-.324,.068,.029,.056,.028)
    block(cream,0,-.248,.017,.099,.051,.107,.019)
    finish('Hand')
    loft(ink,[(-.36,.111,.115,0,0),(-.31,.119,.122,0,0),(-.16,.116,.14,0,0),(.066,.117,.131,0,0)])
    loft(red,[(-.345,.115,.119,0,0),(-.329,.118,.122,0,0)])
    oval(skin,0,-.417,.002,.084,.165,.091)
    finish('Thigh')
    loft(lambda i,j: red if j in (2,4) else cream,[(y,w,w,0,z) for y,w,z in [(-.31,.055,.002),(-.19,.059,-.009),(-.124,.077,-.015),(-.106,.079,-.012),(-.09,.08,-.012),(-.071,.082,-.011),(-.044,.081,0)]])
    oval(skin,0,-.024,0,.076,.067,.083)
    block(cream,0,-.362,.056,.161,.035,.31,.014)
    loft(ink,[(-.353,.082,.156,0,.056),(-.314,.083,.155,0,.054),(-.286,.072,.109,0,.01),(-.252,.057,.066,0,0)])
    for i in range(3):
        block(cream,0,-.273-i*.009,.08+i*.021,.085,.009,.011)
    finish('Boot')


def streets():
    for s in sides:
        loft('ffffff',[(-.45,.068,.079,s*.11,s*.061),(-.05,.085,.102,s*.108,0),(.432,.114,.123,s*.102,0)],7)
        block('535664',s*.11,-.404,.039+s*.061,.143,.095,.244)
    finish('Denim')
    loft('ffffff',[(-.35,.201,.13,0,0),(-.19,.178,.117,0,0),(.206,.238,.137,0,0),(.286,.112,.081,0,0)],8)
    for s in sides:
        loft('e5e8ff',[(-.335,.048,.054,s*.294,s*.12),(.024,.062,.065,s*.269,0),(.2,.075,.086,s*.213,0)],7)
    finish('Jacket')
    oval('ffffff',0,-.025,0,.119,.152,.131,8)
    oval('39323b',0,.054,-.026,.13,.109,.14,8)
    finish('Citizen')
    loft(lambda i,j:['937966','d1b093','ffe1ac','b59379'][i%4],
         [(-.5,.62,.61,0,0),(-.4,.432,.456,0,0),(.18,.337,.36,.125,-.054),(.54,.28,.26,-.01,.088),(.926,.109,.144,.45,.163)],8,soft=False)
    for i in range(4):
        a=i*1.57+.35
        loft('c7a78d',[(.13+i*.062,.311,.309,0,0),(.448+i*.043,.23,.207,1.19*cos(a),1.19*sin(a)),(.79,.047,.039,2.2*cos(a+.21),2.2*sin(a+.21))],5,soft=False)
    finish('Bark')
    for i in range(7):
        a=2*pi*i/7
        x,z=.279*cos(a),.27*sin(a)
        y=rng.uniform(-.14,.136)
        loft(lambda k,j: ['577358','93ac89','d6deaa'][j],[(y-.25,.055,.063,x,z),(y-.087,.222,.204,x,z),(y+.107,.181,.194,x,z),(y+.236,.048,.05,x,z)],5,soft=False)
    loft('e2eba5',[(0,.3,.306,0,0),(.281,.29,.271,0,0),(.484,.079,.082,0,0)],7,soft=False)
    finish('Canopy')
    for i in range(4):
        r=.5-i*.088
        loft(lambda k,j:'748c76' if not j else 'deedb2',[(i*.209-.49,r*.53,r*.53,0,0),(i*.209-.416,r,r,0,0),(i*.209-.08,.014,.014,0,0)],8,soft=False)
    finish('Cypress')
    # Unit-width storefront, centred on the wall plane and facing +Z.
    block('423335',0,2.57,.12,.99,.283,.29)
    block('f5c577',0,2.43,.20,1,.04,.11)
    for i in range(9):
        block('b73a38' if i%2 else 'f6e6c2',(i-4)/9,2.323,.272,.1112,.122,.555)
    for s in sides:
        block('c1a384',s*.457,1.27,.066,.072,2.45,.182)
        block('716465',s*.458,.237,.099,.083,.412,.207)
    finish('Toldo')
    block('e7d4ba',0,.075,.34,.955,.15,.774)
    block('625256',0,.161,.34,.909,.023,.728)
    for y in (.29,.68,1.04):
        block('39444c',0,y,.673,.911,.045,.037)
    for i in range(11):
        block('343543',.089*(i-5),.61,.673,.008,.89,.028)
    for s in sides:
        block('39444c',s*.444,1.04,.336,.013,.038,.67)
        block('39444c',s*.444,.61,.06,.014,.89,.033)
    block('a95738',.21,.29,.49,.274,.24,.242)
    for i in range(3):
        oval('52733b',.122+i*.088,.483,.489,.067,.147,.131,5)
    finish('Galeria')

def coupe():
    # Body sections from nose to tail. Raised shoulders, tapered sills and haunches.
    def shell(c,sections):
        rows=[]
        for z,w,base,top,roof in sections:
            h=top-base
            half=[(w*.89,base),(w,base+.23*h),(w,base+.71*h),(w*.965,base+.83*h),(roof,top-.018),(roof*.76,top)]
            rows.append([(x,y,z) for x,y in half]+[(-x,y,z) for x,y in half[::-1]])
        surface(rows,c,False)
    shell('ffffff',[(2.074,.79,.246,.691,.68),(1.87,.895,.221,.803,.719),(1.33,.921,.218,.872,.694),(.846,.889,.211,.917,.69),(-.57,.894,.211,.944,.72),(-1.3,.936,.216,.973,.768),(-1.88,.887,.231,.937,.764),(-2.04,.812,.249,.848,.691)])
    block('ffffff',0,1.417,-.258,1.314,.094,1.418,.046)
    block('ffffff',0,.953,-1.866,1.603,.061,.201,.024)
    for side in sides:
        block('ffffff',side*.908,.334,0,.086,.13,1.92,.023)
    for s in sides:
        block('ffffff',s*.943,1.039,.704,.197,.119,.23,.046)
        for z in (-1.3,1.35):
            for i in range(12):
                a=i*pi/12
                b=a+pi/12
                rows=[]
                for t in (a,b):
                    rows.append([(s*x,.321+r*sin(t),z+r*cos(t)) for x,r in ((.882,.36),(.955,.36),(.967,.39),(.878,.424))])
                surface(rows,'ffffff',False)
    finish('Litoral')
    shell('f7ffff',[(1.092,.81,.883,.922,.765),(.399,.691,.906,1.397,.631),(-.88,.697,.92,1.401,.638),(-1.602,.811,.928,.988,.732)])
    finish('Glazing')
    block('202832',0,.294,0,1.732,.194,4.18,.062)
    for s in sides:
        block(ink,s*.912,.319,0,.073,.116,1.92,.027)
        block('838995',s*.951,.352,0,.012,.023,1.868)
        block('181d27',s*.824,.941,-.171,.044,.058,2.41,.013)
        block('111725',s*.889,1.024,.692,.166,.06,.102)
        block('cddadb',s*.942,1.045,.589,.154,.069,.012)
        for z in (-1.3,1.35):
            loft('111019',[(-.936,.369,.369,-.32,z),(.936,.369,.369,-.32,z)],24,0)
        for z in (-.71,.066):
            block('d2d8e3',s*.924,.756,z,.038,.041,.187,.013)
            block('45404a',s*.905,.562,z-.175,.009,.397,.009)
        for z,lean in [(-.348,0),(.759,-.311),(-1.198,.307)]:
            surface([[(s*x,y,zz+u) for x,u in [(w-.044,-.052),(w+.028,-.052),(w+.028,.052),(w-.044,.052)]] for y,w,zz in [(.93,.814,z-lean),(1.404,.675,z+lean)]],ink,False)
    for s in sides:
        block('161826',0,.549,s*2.047,1.606,.232,.102,.045)
        block('deddd0',0,.446,s*2.107,.414,.109,.013)
        for i in range(7):
            block(ink,(i-3)*.044,.45,s*2.115,.02,.058,.004)
    for i in range(4):
        block('78808c',0,.502+i*.038,2.103,.793,.009,.014)
    for s in sides:
        loft('8d959f',[(1.95,.058,.058,s*.597,.273),(2.134,.058,.058,s*.597,.273)],12,2)
        for z in (-2.105,2.105):
            block('faa52b',s*.763,.596,z,.053,.091,.024)
    finish('Trim')
    for s in sides:
        for i in range(2):
            block(cream,s*.583,.554+i*.072,2.106,.268,.037,.021,.009)
    finish('Front')
    for i in range(2):
        block('ffffff',0,.557+i*.069,-2.109,1.456,.027,.018)
    finish('Rear')
    loft('242329',[(x,r,r,0,0) for x,r in [(-.122,.267),(-.104,.305),(-.075,.321),(.075,.321),(.104,.305),(.122,.267)]],28,0)
    for s in sides:
        loft('939aa3',[(s*.119,.231,.231,0,0),(s*.129,.218,.218,0,0)],24,0)
        loft('242533',[(s*.128,.194,.194,0,0),(s*.131,.194,.194,0,0)],24,0)
        for i in range(7):
            a=i*2*pi/7
            surface([[(s*x,r*cos(a+t),r*sin(a+t)) for r,t in [(.035,-.39),(.208,.04),(.208,.237),(.035,.39)]] for x in (.129,.143)],'d8d8d3',False)
        loft('7b8589',[(s*.141,.05,.05,0,0),(s*.154,.045,.045,0,0)],12,0)
    finish('Alloy')


stage=bpy.data.scenes.new('LC export')
previous=bpy.context.window.scene
try:
    bpy.context.window.scene=stage
    runner()
    streets()
    coupe()
    target=root/'tools/worldgen/cache/street.glb'
    target.parent.mkdir(parents=True,exist_ok=True)
    print([(o.name,len(o.data.polygons)) for o in stage.objects])
    bpy.ops.export_scene.gltf(filepath=str(target),use_active_scene=True,export_format='GLB',
        export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,
        export_cameras=False,export_lights=False)
    print(target,target.stat().st_size)
finally:
    bpy.context.window.scene=previous
    for obj in list(stage.objects):
        mesh=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    bpy.data.scenes.remove(stage)
