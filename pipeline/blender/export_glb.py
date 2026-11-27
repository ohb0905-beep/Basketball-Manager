"""Stage `export`: write pipeline/out/chase_center.raw.glb (optimised afterwards by
scripts/optimize-glb.ts into public/assets/chase_center.glb)."""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c

c.init()
c.open_blend()
out = c.path("pipeline", "out", "chase_center.raw.glb")
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_yup=True,
    export_extras=True,
    export_apply=True,
    use_visible=False,
    use_renderable=False,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_unused_textures=True,  # keeps the Lightmap UV (TEXCOORD_1); see light_bake.py
    export_lights=False,
    export_cameras=False,
)
print(f"exported {out}")
