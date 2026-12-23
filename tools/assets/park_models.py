"""Model park landmarks in an isolated Blender scene."""
from pathlib import Path
import json
from mathutils import Vector
exec(Path(__file__).with_name('street.py').read_text(encoding='utf-8-sig').split('ink,cream,red,skin,hair=')[0])
cache=root/'tools/worldgen/cache/park'
steel='767a78'
ash='39454a'
stone='e5cfa9'
wood='975633'

def beam(a,b,r,c=steel,n=5):
    d=(Vector(b)-Vector(a)).normalized()
    u=d.orthogonal().normalized()*r
    v=u.cross(d)
    surface([[tuple(Vector(p)+u*cos(i*2*pi/n)+v*sin(i*2*pi/n)) for i in range(n)] for p in (a,b)],c)

def props():
    for i in range(4):
        def corner(j,y):
            a=(j+.5)*pi/2
            return (.98*cos(a),y,.98*sin(a))
        beam(corner(i,0),corner(i,38),.104)
        for j in range(19):
            beam(corner(i,j*2),corner(i+1,j*2),.045)
            beam(corner(i+j%2,j*2),corner(i+1-j%2,j*2+2),.058)
    block(ash,0,39,0,7.4,3,.35)
    for i in range(-5,6):
        for j in range(-2,3):
            beam((i*.66,39+j*.55,.12),(i*.66,39+j*.55,.41),.264,steel,8)
            beam((i*.66,39+j*.55,.41),(i*.66,39+j*.55,.45),.218,'fff0cd',8)
    finish('Tower')
    for i in range(6):
        block(wood,0,.49 if i<3 else .57+(i-3)*.14,(i-1)*.16 if i<3 else -.23,1.88,.06 if i<3 else .11,.135 if i<3 else .055,.012)
    for x in [-.68,.68]:
        for z in [-.21,.21]:beam((x,0,z),(x,.5 if z>0 else .93,z),.046,ash)
        block(ash,x,.42,0,.1,.085,.56)
    finish('Bench')
    beam((0,0,0),(0,.78,0),.07,ash)
    beam((0,.75,0),(0,.81,0),.6,wood,16)
    for i in range(4):
        a=i*pi/2
        x,z=.92*cos(a),.92*sin(a)
        beam((x,0,z),(x,.45,z),.054,ash)
        beam((x,.42,z),(x,.48,z),.24,stone,10)
        beam((1.15*cos(a),.45,1.15*sin(a)),(1.15*cos(a),.92,1.15*sin(a)),.09,wood)
    finish('Table')
    for name in ['Basin','Ceramic']:
        for y,r in [(0,3.4),(.46,3.55),(.57,3.25),(.6,.62),(1.6,1.55),(2.4,.83)]:
            loft((lambda i,j:'25577c' if (i+j)%3 else 'eca443') if name=='Ceramic' else stone,[(y,r*.94,r*.94,0,0),(y+.16,r,r,0,0)],40,soft=False)
        beam((0,0,0),(0,3,0),.31,stone)
        beam((0,.73,0),(0,.75,0),3.15,'649a99',40)
        finish(name)
    for i in range(32):
        a=i*pi/16
        def jet(t):
            r=1+t*(10 if i%2 else 4)
            return r*cos(a),.05+(15 if i%2 else 30)*t*(1-t),r*sin(a)
        for j in range(12):beam(jet(j/12),jet((j+1)/12),.07,'deffff',3)
    finish('Jets')
    loft('e6af38',[(0,.56,1.29,0,0),(.48,.89,1.61,0,0),(.55,.82,1.55,0,0)],16)
    oval(ash,0,.57,0,.69,.08,1.17)
    block(stone,0,.76,-.45,1.33,.55,.19,.07)
    finish('Boat')
    for s in [-1,1]:
        beam((0,0,0),(s*7,11,0),.25,'bc4624')
        for j in range(13):
            beam((s*j,8,0),(s*j,10+j*.23,4*sin(j*.25)),.13,stone)
            beam((s*j,8,0),(s*(j+1),8,0),.21,ash)
    finish('Wings')
    loft('665038',[(0,.28,.28,0,0),(.7,.18,.18,0,0),(6,.14,.14,.12,0),(6.6,.29,.29,0,0)],8)
    for i in range(24):
        a=i*2.4
        def leaf(r,y,w):
            return [(r*cos(a)+s*w*sin(a),y+h,r*sin(a)-s*w*cos(a)) for s,h in [(-1,0),(0,.12),(1,0),(0,-.03)]]
        k=i%5
        surface([leaf(0,6.5,.03),leaf(.64,6.6+k*.33,.17),leaf(1.14,6.25+k*.46,.24),leaf(1.49,5.34+k*.62,.016)],['475224','758536','526730'][i%3],False)
        for j in range(5):
            r=.65+.13*j
            for side in [-1,1]:
                beam((r*cos(a),6.6+k*.33-.12*j,r*sin(a)),
                     ((r+.25)*cos(a)+side*.24*sin(a),6.34+k*.33-.16*j,(r+.25)*sin(a)-side*.24*cos(a)),.031,'6d803a',3)
    finish('Palm')
    for i in range(7):oval(['ac2146','f17057','d53754'][i%3],i*.28-.84,.63+.1*sin(i*7),.12*cos(i),.113,.11,.11,5)
    finish('Rose')

def architecture():
    for ident,data in json.loads((cache/'features.json').read_text()).items():
        h=data['height']
        name=data['name']
        ring=data['ring']
        pts=list(zip(ring[::2],ring[1::2]))
        cafe=name=='Cafe'
        shade=name=='Terrace'
        stand=name=='Stand'
        c={'Cafe':'854d34','Castagnino':'ecd9b9','Marc':'cdb398','Children':'b96e47'}.get(name,stone)
        for (x,z),(u,v) in zip(pts,pts[1:]):
            length=math.hypot(u-x,v-z)
            dx,dz=(u-x)/length,(v-z)/length
            def panel(col,t,y,w,height,d,offset=0):
                start=len(verts)
                block(col,t,y,offset,w,height,d)
                for i in range(start,len(verts)):
                    a,b,g=verts[i]
                    verts[i]=(x+a*dx+b*dz,-z-a*dz+b*dx,g)
            panel(ash if cafe or shade else stone,length/2,h,length,.32,.59)
            panel(c,length/2,.24,length,.48,.4)
            if not shade and not stand:panel(c,length/2,h/2,length,h,.18)
            n=max(1,int(length/(2 if cafe else 4)))
            w=length/n
            for j in range(n):
                t=(j+.5)*w
                panel(ash if cafe or shade else stone,j*w,h/2,.19,h,.38)
                if shade or stand or w<1:continue
                door=j==n//2
                y=.23 if door else h*.24
                top=h*.8
                panel(ash,t,(top+y)/2,w*.81,top-y,.23)
                panel(['54747b','375057','41575b'][j%3],t,(top+y)/2,w*.74,top-y-.22,.26)
                panel(ash,t,(top+y)/2,.07,top-y,.31)
                panel(stone,t,top,w*.9,.18,.47)
                panel(stone,t,y,w*.9,.14,.42)
                if name=='Marc':
                    panel('a56b46',t,h-.58,w,.33,.57)
                    panel('f6deb0',t,h-.92,w,.15,.7)
                    for bar in range(7):
                        panel(ash,t+(bar-3)*w*.097,(top+y)/2,.036,top-y,.34)
                if name=='Castagnino':
                    panel('b99477',t,h*.61,w,.12,.42)
                    panel('eee3ca',t,h*.86,w,.35,.56)
                    if length>12:
                        panel('f0ddb3',t-w*.45,h*.46,.34,h*.91,.64)
                if cafe:
                    panel('553a29',t,h-.43,w,.65,.35)
                    for k in range(4):
                        panel('b9895e',t,h-.63+k*.135,w,.049,.38)
                    panel(ash,t,top-.65,w,.06,.37)
                if name=='Children':
                    panel(['e6973d','709b96','a84e37'][j%3],t,h-.43,w,.52,.4)
            if shade and length>14:
                for k in range(28):
                    panel('c4936a',length*(k+.5)/28,h-.19,.11,.1,1.0)
            if stand and length>12:
                # Clockwise ring in XZ, steps face both long sides.
                for k in range(9):
                    panel('9c5946' if k%2 else 'bbab94',length/2,.45+k*.43,length,.47,.6,-.5-k*.55)
        # Closed canopy and floor with concave footprints.
        for y in [h,.19]:
            start=len(verts)
            verts.extend((x,-z,y) for x,z in pts[:-1])
            faces.append(tuple(range(start,len(verts))))
            colors.append((.58,.55,.49,1))
            smooth.append(False)
        finish(name+ident)

stage=bpy.data.scenes.new('Park export')
previous=bpy.context.window.scene
try:
    bpy.context.window.scene=stage
    props()
    architecture()
    exec(Path(__file__).with_name('park_details.py').read_text(encoding='utf-8-sig'))
    bpy.ops.export_scene.gltf(filepath=str(cache/'park.glb'),use_active_scene=True,export_format='GLB',
        export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,
        export_cameras=False,export_lights=False,export_animations=False)
    print('Park meshes',len(stage.objects))
finally:
    bpy.context.window.scene=previous
    for obj in list(stage.objects):
        mesh=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    bpy.data.scenes.remove(stage)
