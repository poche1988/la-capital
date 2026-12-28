"""Run with factory-startup in background Blender. Uses only CC0 sources."""
import sys
variant = "_female" if "--female" in sys.argv else ""
import bpy,bmesh,math
import numpy as np
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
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
face_uv={}
coords=[None]
body=False
for line in source.read_text().splitlines():
    if line.startswith('vt '):coords.append(tuple(map(float,line.split()[1:3])))
    if line.startswith('v '):
        x,y,z=map(float,line.split()[1:4])
        verts.append(Vector((x*.108,(.49-z)*.108,1.83+(y-8.49)*.108)))
    if line.startswith('g '):body=line.strip()=='g body'
    if body and line.startswith('f '):
        ids=[int(t.split('/')[0]) for t in line.split()[1:]]
        if min(verts[i].z for i in ids)<1.534:continue
        for i in ids:
            if i not in created:created[i]=bm.verts.new(inv@verts[i])
        face=bm.faces.new([created[i] for i in ids])
        face_uv[face]=[coords[int(t.split('/')[1])] for t in line.split()[1:]]
# Vary jaw, cheekbones and chin without moving the eye sockets or the rig.
for v in created.values():
    x,y,z=world@v.co
    jaw=math.exp(-((z-1.635)/.042)**2)
    cheek=math.exp(-((z-1.675)/.022)**2)
    v.co=inv@Vector((x*(1+(-.12 if variant else .075)*jaw+.04*cheek),y,z+(.004 if variant else -.003)*jaw))
indices={v:i for i,v in enumerate(created.values())}
surface=BVHTree.FromPolygons([world@v.co for v in created.values()],[[indices[v] for v in f.verts] for f in face_uv])
extras={}
def sphere(x,y,z,w,d,h,kind='hair'):
    verts=bmesh.ops.create_uvsphere(bm,u_segments=8 if kind=='brow' else 20,v_segments=4 if kind=='brow' else 12,radius=1,matrix=inv@Matrix.Translation((x,y,z))@Matrix.Diagonal((w,d,h,1)))['verts']
    for v in verts:extras[v]=(kind,x)
for x in [-.034,.034]:
    sphere(x,-.092,1.702,.014,.012,.006,'eye')
    for k in range(11):
        u=k/10
        px=math.copysign(.014+.041*u,x)
        z=1.719+.005*math.sin(u*math.pi)-.001*u
        hit=surface.ray_cast(Vector((px,-.2,z)),Vector((0,1,0)))[0]
        if hit:
            sphere(px,hit.y-.0008,z,.004,.002,(.0021 if variant else .003)*(1-.54*u),'brow')
sphere(0,.009,1.774,.089,.109,.069)
sphere(0,.076,1.718,.072,.045,.09)
sphere(0,0,1.555,.056,.055,.081,'neck')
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
# Above shoes and trousers the last two bands are free for the actual MakeHuman face UVs.
all_uv=np.array([p for ring in face_uv.values() for p in ring])
lo=np.maximum(0,all_uv.min(axis=0)-.003)
hi=np.minimum(1,all_uv.max(axis=0)+.003)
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
    if f in face_uv:
        for l,(u,v) in zip(f.loops,face_uv[f]):
            l[uv].uv=(.67+.326*(u-lo[0])/(hi[0]-lo[0]),.51+.485*(v-lo[1])/(hi[1]-lo[1]))
        continue
    if f.verts[0] in extras:
        kind,center=extras[f.verts[0]]
        if kind=='eye':
            for l in f.loops:
                x,y,z=world@l.vert.co
                l[uv].uv=(.58+(x-center)*4,.72+(z-1.702)*8)
            continue
        zone=1 if kind=='neck' else 2
    for l in f.loops:
        x,y,z=world@l.vert.co
        l[uv].uv=((zone+.5+x*.39)/6,z*.51)
bm.to_mesh(ob.data)
bm.free()
ob.data.update()
W,H=1536,768
img=bpy.data.images.new('Kit',width=W,height=H)
j,i=np.mgrid[0:H,0:W]
zone=i//256
palette=np.array([[.76,.74,.71],[.73,.46,.32],[.14,.12,.13],[.48,.21,.16],[.81,.79,.73],[.12,.11,.15] if variant else [.19,.23,.31]])
shade=.96+np.random.default_rng(27).normal(0,.026,(H,W))
fold=np.sin(.105*j+.07*i+1.4*np.sin(i*.04))
shade+=np.where((zone==0)|(zone==5),.055*fold+.022*np.sin(i*2+j),0)
pixels=np.ones((H,W,4),dtype=np.float32)
pixels[:,:,:3]=palette[zone]*shade[:,:,None]
# Rubber sole, ankle cuff and fine strands in the hair band.
pixels[(zone==4)&(j<11),:3]*=.24
pixels[(zone==5)&(j<61),:3]*=.56
pixels[(zone==2)&(j>590),:3]*=(1+.22*np.sin(i*2.3+j*.08))[(zone==2)&(j>590),None]
folder=src.parent/'people/sys/skins'/('young_caucasian_female' if variant else 'young_caucasian_male')
skin=bpy.data.images.load(str(next(folder.glob('*.png'))))
sw,sh=skin.size
rgba=np.empty(sw*sh*4,dtype=np.float32)
skin.pixels.foreach_get(rgba)
xs=np.clip(((np.arange(1024,W)/W-.67)/.326*(hi[0]-lo[0])+lo[0])*sw,0,sw-1).astype(int)
ys=np.clip(((np.arange(388,H)/H-.51)/.485*(hi[1]-lo[1])+lo[1])*sh,0,sh-1).astype(int)
pixels[388:,1024:,:3]=rgba.reshape(sh,sw,4)[ys[:,None],xs,:3]*[.94,.83,.76]
# Sclera, limbus, iris, pupil and a small reflected highlight.
eye=(zone==3)&(j>480)
radius=np.hypot(i-W*.58,j-H*.72)
pixels[eye,:3]=[.64,.58,.52]
for r,c in [(34,[.13,.10,.09]),(30,[.32,.21,.13]),(16,[.05,.04,.03])]:
    pixels[eye&(radius<r),:3]=c
pixels[eye&(np.hypot(i-W*.58+11,j-H*.72-11)<6),:3]=.98
img.pixels.foreach_set(pixels.ravel())
img.pack()
m=bpy.data.materials.new('Kit')
m.use_nodes=True
n=m.node_tree.nodes.new('ShaderNodeTexImage')
n.image=img
bsdf=next(node for node in m.node_tree.nodes if node.type=='BSDF_PRINCIPLED')
bsdf.inputs['Roughness'].default_value=.74
m.node_tree.links.new(n.outputs[0],bsdf.inputs[0])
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
