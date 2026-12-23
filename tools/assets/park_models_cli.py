"""Run park_models.py headless: blender --background --factory-startup --python tools/assets/park_models_cli.py

park_models.py switches the window's scene (it is meant for the live Blender via MCP). Without a window, the same
script runs in the startup scene, emptied first; the export and the cleanup are unchanged.
"""
from pathlib import Path
import bpy

here = Path(__file__).resolve().parent
code = (here / 'park_models.py').read_text(encoding='utf-8-sig')
code = (code.replace("previous=bpy.context.window.scene", "previous=None")
            .replace("bpy.context.window.scene=stage", "pass")
            .replace("bpy.context.window.scene=previous", "pass")
            .replace("bpy.data.scenes.remove(stage)", "pass")
            .replace("stage=bpy.data.scenes.new('Park export')", "stage=bpy.context.scene\nfor o in list(stage.objects): bpy.data.objects.remove(o, do_unlink=True)"))
exec(compile(code, str(here / 'park_models.py'), 'exec'), {'__file__': str(here / 'park_models.py'), '__name__': '__main__'})
