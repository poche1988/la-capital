"""Bake the licensed Poly Haven tree for instanced cutouts (Blender background only)."""
import bpy
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'tools/worldgen/cache/park/tree_small_02/tree_small_02_1k.gltf'))
scene = bpy.context.scene
pts = [o.matrix_world @ Vector(v) for o in scene.objects if o.type == 'MESH' for v in o.bound_box]
lo, hi = [Vector([f(p[i] for p in pts) for i in range(3)]) for f in (min,max)]
center = (lo+hi)/2
bpy.ops.object.camera_add(location=center+Vector((0,-20,0)),rotation=(1.57079633,0,0))
scene.camera = bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=max(hi.x-lo.x,hi.z-lo.z)*1.02
scene.world=bpy.data.worlds.new('Diffuse sky')
scene.world.color=(.92,.97,1)
bpy.ops.object.light_add(type='SUN',rotation=(.55,-.48,0))
bpy.context.object.data.energy=2.7
scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.cycles.max_bounces=2
scene.render.resolution_x=scene.render.resolution_y=768
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(root/'client/public/park/canopy.png')
bpy.ops.render.render(write_still=True)
