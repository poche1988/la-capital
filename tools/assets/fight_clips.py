"""Exports the fight, knockdown, swimming, rolling, crouch (getting up), pistol and car (open door, sit in, drive, get out) clips of the CC0 Quaternius Universal Animation Library as an
animation-only GLB. The bones match walker.glb (same armature, same export settings), so the client
binds these clips to the walker rigs by bone name.

Run: blender --background --factory-startup --python tools/assets/fight_clips.py
Then: npx -y gltfpack -i tools/worldgen/cache/park/fight.glb -o client/public/park/fight.glb -c -kn
"""
import bpy
from pathlib import Path

CLIPS = ['Punch_Jab', 'Punch_Cross', 'Hit_Chest', 'Hit_Head', 'Death01', 'Interact', 'Sitting_Enter', 'Sitting_Exit', 'Driving_Loop',
         'Pistol_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Shoot', 'Pistol_Reload', 'Crouch_Idle_Loop', 'Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Roll',
         'Jump_Start', 'Jump_Land', 'Punch_Enter', 'Idle_Talking_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Dance_Loop', 'Crouch_Fwd_Loop', 'PickUp_Table']
src = Path(__file__).resolve().parents[1] / 'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src / 'ual.glb'))
for o in list(bpy.context.scene.objects):
    if o.type != 'ARMATURE':
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
for a in list(bpy.data.actions):
    if a.name not in CLIPS:
        bpy.data.actions.remove(a)
arm.animation_data.action = None
for b in arm.pose.bones:
    b.matrix_basis.identity()
print('clips', sorted(bpy.data.actions.keys()))
bpy.ops.export_scene.gltf(
    filepath=str(src / 'fight.glb'),
    export_format='GLB',
    export_animation_mode='ACTIONS',
    export_rest_position_armature=True,
)
