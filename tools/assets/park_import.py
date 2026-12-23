"""Reduce source assets in a disposable background Blender session."""
from pathlib import Path
import bpy, json, math, random, bmesh
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
src=root/'tools/worldgen/cache/park'
dest=root/'client/public/park'
dest.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def optimize(ob,target):
    bpy.context.view_layer.objects.active=ob
    mod=ob.modifiers.new('lod','DECIMATE')
    mod.ratio=min(1,target/len(ob.data.polygons))
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)

def output(name):
    bpy.ops.export_scene.gltf(filepath=str(src/(name+'.glb')),export_format='GLB',export_image_format='JPEG',export_image_quality=77,export_cameras=False,export_lights=False,export_animations=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)

for model in ['tree_small_02','street_lamp_01','shrub_01']:
    p=src/model/(model+'_1k.gltf')
    if model=='tree_small_02':
        # Keep the UV-mapped woody geometry. The original two million leaf triangles
        # are replaced by alpha-tested tree clusters in the client.
        d=json.loads(p.read_text())
        d['meshes'][0]['primitives']=[d['meshes'][0]['primitives'][2],d['meshes'][0]['primitives'][0]]
        p=p.parent/'bark.gltf'
        p.write_text(json.dumps(d))
    bpy.ops.import_scene.gltf(filepath=str(p))
    for im in bpy.data.images:
        if im.size[0]>512:
            im.scale(512,512)
            im.pack()
    for ob in list(bpy.context.scene.objects):
        if ob.type!='MESH':continue
        print(model,tuple(ob.dimensions),ob.name)
        if model=='tree_small_02':
            # Lower branches use the same bark texture as the main trunk.
            for f in ob.data.polygons:f.material_index=0
            while len(ob.data.materials)>1:ob.data.materials.pop(index=1)
        optimize(ob,{'tree_small_02':1050,'street_lamp_01':1600,'shrub_01':440}[model])
        ob.name={'tree_small_02':'Trunk','street_lamp_01':'Lamp','shrub_01':'Hedge'}[model]
        print('Optimized',ob.name,len(ob.data.polygons),tuple(ob.dimensions))
    output(model)

bpy.ops.import_scene.gltf(filepath=str(src/'ual.glb'))
print('rig',[(o.name,o.type,tuple(o.dimensions)) for o in bpy.context.scene.objects])
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
print('bones',[(b.name,tuple(round(i,3) for i in arm.matrix_world@b.head_local)) for b in arm.data.bones if 'head' in b.name or 'neck' in b.name or 'hand.L' in b.name])
print('actions',list(bpy.data.actions.keys())[:5])
print('base',[(o.name,len(o.data.polygons),len(o.vertex_groups)) for o in bpy.context.scene.objects if o.type=='MESH'])
