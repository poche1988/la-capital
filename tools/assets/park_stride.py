"""Bake the same skinned walker at eight phase offsets for distant instanced crowds."""
import sys
variant = "_female" if "--female" in sys.argv else ""
import bpy
from pathlib import Path
src = Path(__file__).resolve().parents[1]/'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src/('walker'+variant+'.glb')))
scene=bpy.context.scene
arm=next(o for o in scene.objects if o.type=='ARMATURE')
model=next(o for o in scene.objects if o.type=='MESH')
action=bpy.data.actions['Walk_Loop']
arm.animation_data.action=action
if action.slots:
    arm.animation_data.action_slot=action.slots[0]
bpy.context.view_layer.objects.active=model
# Weld coincident vertices split for texture seams before reducing geometry.
import bmesh
body=bmesh.new()
body.from_mesh(model.data)
bmesh.ops.remove_doubles(body,verts=list(body.verts),dist=.000025)
body.to_mesh(model.data)
body.free()
model.data.update()
mod=model.modifiers.new('Distance','DECIMATE')
# The facial features and fingers occupy few pixels but strongly affect silhouette.
protect=model.vertex_groups.new(name='Reduction')
for v in model.data.vertices:
    x,y,z=model.matrix_world @ v.co
    protect.add([v.index],0 if z>1.56 else .38 if abs(x)>.72 else 1,'REPLACE')
mod.vertex_group=protect.name
mod.vertex_group_factor=.035
mod.ratio=.34
mod.use_collapse_triangulate=True
bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.select_all(action='DESELECT')
first,last=action.frame_range
for i in range(8):
    frame=first+(last-first)*i/8
    scene.frame_set(int(frame),subframe=frame-int(frame))
    graph=bpy.context.evaluated_depsgraph_get()
    posed=model.evaluated_get(graph)
    mesh=bpy.data.meshes.new_from_object(posed,depsgraph=graph)
    mesh.transform(posed.matrix_world)
    # The baked poses have no armature. Strip stale deform indices from the snapshot.
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(mesh)
    if bm.verts.layers.deform.active:
        bm.verts.layers.deform.remove(bm.verts.layers.deform.active)
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(clean_customdata=True)
    mesh.update()
    obj=bpy.data.objects.new('Stride'+str(i),mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    print(obj.name,len(mesh.polygons),tuple(round(k,3) for k in obj.dimensions))
bpy.ops.export_scene.gltf(filepath=str(src/('stride'+variant+'.glb')),export_format='GLB',export_animations=False,use_selection=True,export_image_format='JPEG',export_image_quality=90)
