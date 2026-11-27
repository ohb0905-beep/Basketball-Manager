"""Quick solid-shaded previews (Workbench) for checking geometry, not lighting.
Writes pipeline/out/previews/geo_<view>.png."""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c

c.init()
c.open_blend()
scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
out_dir = c.path("pipeline", "out", "previews")
os.makedirs(out_dir, exist_ok=True)

VIEWS = {
    # name: (eye, target) in project coords
    "aerial": ((0, 70, 60), (0, 0, 0)),
    "court": ((-6, 1.75, -4), (4, 6, 14)),
    "corner": ((-14, 1.75, 6.5), (0, 3, 0)),
}
cam_data = bpy.data.cameras.new("PreviewCam")
cam_data.lens = 18
cam = bpy.data.objects.new("PreviewCam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
for name, (eye, target) in VIEWS.items():
    cam.location = Vector(c.B(*eye))
    direction = Vector(c.B(*target)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(out_dir, f"geo_{name}.png")
    bpy.ops.render.render(write_still=True)
print("previews done")
