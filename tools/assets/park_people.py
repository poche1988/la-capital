"""Run with factory-startup in background Blender. Uses only CC0 sources."""
import sys
variant = "_female" if "--female" in sys.argv else ""
import bpy,bmesh,math
from pathlib import Path
from mathutils import Vector,Matrix
src=Path(__file__).resolve().parents[1]/'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src/'ual.glb'))
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
ob=next(o for o in bpy.context.scene.objects if o.type=='MESH' and len(o.vertex_groups))
for a in list(bpy.data.actions):
    if a.name not in ['Idle_Loop','Walk_Loop','Sprint_Loop','Jump_Loop','Jog_Fwd_Loop']:
        bpy.data.actions.remove(a)
arm.animation_data.action=None
arm.data.pose_position='REST'
bpy.context.view_layer.update()
world=ob.matrix_world.copy()
inv=world.inverted()
bm=bmesh.new()
bm.from_mesh(ob.data)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if (world@v.co).z>1.563],context='VERTS')
source=src/'mpfb2-2.0.18/src/mpfb/data/3dobjs/base.obj'
verts=[None]
created={}
body=False
for line in source.read_text().splitlines():
    if line.startswith('v '):
        x,y,z=map(float,line.split()[1:4])
        verts.append(Vector((x*.108,(.49-z)*.108,1.83+(y-8.49)*.108)))
    if line.startswith('g '):body=line.strip()=='g body'
    if body and line.startswith('f '):
        ids=[int(t.split('/')[0]) for t in line.split()[1:]]
        if min(verts[i].z for i in ids)<1.534:continue
        for i in ids:
            if i not in created:created[i]=bm.verts.new(inv@verts[i])
        bm.faces.new([created[i] for i in ids])
def sphere(x,y,z,w,d,h):
    bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=1,matrix=inv@Matrix.Translation((x,y,z))@Matrix.Diagonal((w,d,h,1)))
for x in [-.034,.034]:sphere(x,-.093,1.704,.015,.013,.009)
sphere(0,.009,1.774,.089,.109,.069)
sphere(0,.076,1.718,.072,.045,.09)
sphere(0,0,1.555,.062,.058,.081)
if variant:
    # Tailor the jacket, shoulders and hip line in bind space. Preserve the UAL joint names.
    for v in bm.verts:
        x,y,z=world@v.co
        if abs(x)<.24 and .64<z<1.55:
            hip=math.exp(-((z-.91)/.15)**2)
            waist=math.exp(-((z-1.13)/.14)**2)
            shoulder=math.exp(-((z-1.43)/.13)**2)
            v.co=inv@Vector((x*(1+.14*hip-.14*waist-.09*shoulder),y*(1+.09*hip-.08*waist),z))
    sphere(0,.105,1.685,.082,.054,.119)
    sphere(0,.154,1.596,.056,.042,.109)
    for side in [-1,1]:sphere(.077*side,.028,1.694,.024,.071,.098)
weights=bm.verts.layers.deform.verify()
for v in bm.verts:
    if not v[weights]:v[weights][ob.vertex_groups['DEF-head'].index]=1
uv=bm.loops.layers.uv.verify()
for f in bm.faces:
    f.smooth=True
    f.material_index=0
    x,y,z=world@f.calc_center_median()
    zone=0
    if z>1.545 or (abs(x)>.485 and z>1.1):
        zone=1
        if z>1.763+min(0,-y)*.17 or (y>.038 and z>1.65) or (1.69<z<1.716 and y<-.099 and .019<abs(x)<.049):zone=2
        if 1.624<z<1.642 and y<-.104 and abs(x)<.027:zone=3
        if variant and ((y>.085 and z>1.47) or (abs(x)>.063 and z>1.61 and y>-.042)):zone=2
    elif z<.127:zone=4
    elif z<.955:zone=5
    elif z>.99 and abs(x)<.17 and x<0:zone=2
    for l in f.loops:
        x,y,z=world@l.vert.co
        l[uv].uv=((zone+.5+x*.39)/6,z*.51)
bm.to_mesh(ob.data)
bm.free()
ob.data.update()
img=bpy.data.images.new('Kit',width=768,height=256)
pixels=[]
for j in range(256):
    for i in range(768):
        zone=i//128
        rgb=[(.78,.09,.13),(.73,.46,.32),(.14,.12,.13),(.48,.21,.16),(.85,.81,.71),(.19,.23,.31)][zone]
        if variant and zone==5:rgb=(.12,.11,.15)
        shade=.97+.028*math.sin(i*17+j*49)+.018*math.sin(i+j*6)
        if zone in [0,2,5]:shade+=.07*math.sin(j*.45+i*.16)
        if zone in [0,2] and j in [133,134,135]:rgb=(.91,.77,.6)
        pixels.extend([*(v*shade for v in rgb),1])
img.pixels.foreach_set(pixels)
img.pack()
m=bpy.data.materials.new('Kit')
m.use_nodes=True
n=m.node_tree.nodes.new('ShaderNodeTexImage')
n.image=img
m.node_tree.links.new(n.outputs[0],m.node_tree.nodes.get('Principled BSDF').inputs[0])
ob.data.materials.clear()
ob.data.materials.append(m)
bpy.context.view_layer.objects.active=ob
mod=ob.modifiers.new('Game LOD','DECIMATE')
mod.ratio=.42
mod.use_collapse_triangulate=True
bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
bpy.ops.object.modifier_apply(modifier=mod.name)
arm.data.pose_position='POSE'
for b in arm.pose.bones:b.matrix_basis.identity()
print('rig',len(created),len(ob.data.polygons),list(bpy.data.actions.keys()))
bpy.ops.export_scene.gltf(filepath=str(src/('walker'+variant+'.glb')),export_format='GLB',export_animation_mode='ACTIONS',export_rest_position_armature=True,export_image_format='JPEG',export_image_quality=90)
