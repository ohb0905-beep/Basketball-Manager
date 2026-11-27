"""Stage `bake`: game-night light rig, Cycles lightmap bake, env map and previews.

Lightmaps: Cycles DIFFUSE (direct + indirect, colour off) into a second UV map
named "Lightmap" (exported as TEXCOORD_1). Each map is normalised by its 99.5th
percentile, stored as 8-bit sRGB PNG, and the scale is written to the object's
extras as `lightmapScale` (the web app multiplies it back, times PI for three.js).

Flags after `--`: `--quick` (low samples/resolution for pipeline checks).
"""
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c

c.init()
QUICK = "--quick" in sys.argv
c.open_blend()
scene = bpy.context.scene
# Transparent glass/net and self-lit LEDs get no lightmap.
UNBAKED = re.compile(r"^(Collider_|Net_|Backboard_(home|away)$|Glass_|SuiteGlow|ShotClock_Screen|Scoreboard_Screen_|LEDRing_|ScorersTable_Screen|CourtLights|PreviewCam)")
LM_DIR = c.path("public", "assets", "lightmaps")
ENV_DIR = c.path("public", "assets", "env")
PREV_DIR = c.path("pipeline", "out", "previews")
for d in (LM_DIR, ENV_DIR, PREV_DIR):
    os.makedirs(d, exist_ok=True)

# --- Cycles on the GPU ---------------------------------------------------------------
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for dev_type in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = dev_type
        prefs.get_devices()
        if any(d.type == dev_type for d in prefs.devices):
            break
    except TypeError:
        continue
for d in prefs.devices:
    d.use = d.type != "CPU"
scene.cycles.device = "GPU"
print(f"cycles device: {prefs.compute_device_type}, {[d.name for d in prefs.devices if d.use]}")

# --- Game-night light rig ----------------------------------------------------------------
lights = c.clear_collection("Lights")
world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.006, 0.007, 0.012, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0


def area_light(name, loc, power, size, spread_deg, color=(1.0, 0.97, 0.92), target=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.size = size
    data.spread = math.radians(spread_deg)
    data.color = color
    obj = bpy.data.objects.new(name, data)
    obj.location = Vector(c.B(*loc))
    aim = Vector(c.B(*(target or (loc[0], 0, loc[2])))) - obj.location
    obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    lights.objects.link(obj)
    return obj


# Court: banks on the catwalk ring outside the scoreboard footprint (it would shadow
# anything directly overhead), each aimed at a point on the floor -> bright court,
# dark stands (broadcast look).
# The ring is wide enough (26 x 19 m) that rays to centre court pass under the
# scoreboard's bottom edge (19 m) instead of casting its shadow on the floor.
N_COURT = 28
for i in range(N_COURT):
    a = 2 * math.pi * (i + 0.5) / N_COURT
    lx, lz = 26.0 * math.cos(a), 19.0 * math.sin(a)
    area_light(f"Court_{i}", (lx, 31.0, lz), 1000, 1.6, 24, target=(0.5 * lx, 0, 0.42 * lz))
# Stands: weak wide fill so seats read but stay ~3-4 stops under the court.
for i in range(10):
    a = 2 * math.pi * i / 10
    area_light(f"Stands_{i}", (34 * math.cos(a), 31, 26 * math.sin(a)), 110, 6, 120, color=(0.85, 0.9, 1.0),
               target=(52 * math.cos(a), 8, 42 * math.sin(a)))

# --- Lightmap UVs + bake ---------------------------------------------------------------
scene.cycles.samples = 16 if QUICK else 384
scene.cycles.use_denoising = False
scene.render.bake.margin = 4
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False


def world_area(obj):
    m = obj.matrix_world
    return sum(p.area for p in obj.data.polygons) * max(abs(m.to_scale()[0]), 1e-6) ** 2


def lightmap_res(obj):
    area = world_area(obj)
    px_per_m = 10 if QUICK else 48
    side = math.sqrt(max(area, 1e-4)) * px_per_m
    res = 2 ** math.ceil(math.log2(max(side, 64)))
    return int(min(max(res, 128), 256 if QUICK else 2048))


def ensure_uvs(obj):
    me = obj.data
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if len(me.uv_layers) == 0:
        me.uv_layers.new(name="UVMap")
        me.uv_layers.active = me.uv_layers["UVMap"]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003)
        bpy.ops.object.mode_set(mode="OBJECT")
    if "Lightmap" not in me.uv_layers:
        me.uv_layers.new(name="Lightmap")
    me.uv_layers.active = me.uv_layers["Lightmap"]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=1.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    # Layer references go stale across edit-mode toggles; callers look the layer up by name.
    return "Lightmap"


targets = [o for o in scene.objects if o.type == "MESH" and not UNBAKED.match(o.name) and not o.hide_render]
print(f"baking {len(targets)} objects")
for n, obj in enumerate(targets, 1):
    if not obj.data.materials:
        obj.data.materials.append(c.material("Default_Gray", (0.5, 0.5, 0.5), roughness=0.7))
    lm_uv = ensure_uvs(obj)
    res = lightmap_res(obj)
    img = bpy.data.images.new(f"LM_{obj.name}", res, res, float_buffer=True)
    bake_nodes = []
    for mat in obj.data.materials:
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = img
        mat.node_tree.nodes.active = node
        bake_nodes.append((mat, node))
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.uv_layers.active = obj.data.uv_layers[lm_uv]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True, margin=4, target="IMAGE_TEXTURES")
    for mat, node in bake_nodes:
        mat.node_tree.nodes.remove(node)
    obj.data.uv_layers.active = obj.data.uv_layers[0]

    px = np.empty(res * res * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(-1, 4)[:, :3]
    scale = float(np.percentile(rgb.max(axis=1), 99.5)) or 1e-3
    rgb[:] = np.clip(rgb / scale, 0.0, 1.0)
    img.pixels.foreach_set(px)
    out_name = f"{obj.name}.png"
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    img.save_render(os.path.join(LM_DIR, out_name), scene=scene)
    bpy.data.images.remove(img)
    obj["lightmap"] = out_name
    obj["lightmapScale"] = scale
    print(f"[{n}/{len(targets)}] {obj.name}: {res}px scale={scale:.4f}")

# The glTF exporter drops UV maps no texture uses. An unconnected image node reading
# the "Lightmap" UV (exported with export_unused_textures) keeps it as TEXCOORD_1.
keeper_img = bpy.data.images.get("LM_UV_Keeper") or bpy.data.images.new("LM_UV_Keeper", 4, 4)
for mat in {m for o in targets for m in o.data.materials}:
    nt = mat.node_tree
    if "LM_UV_Keeper" in nt.nodes:
        continue
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.name = "LM_UV_Keeper"
    tex.image = keeper_img
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "Lightmap"
    nt.links.new(uvn.outputs["UV"], tex.inputs["Vector"])

c.save_blend()

# --- Env map + previews (AgX like a broadcast grade) -----------------------------------
scene.view_settings.view_transform = "AgX"
scene.cycles.use_denoising = True
scene.cycles.samples = 16 if QUICK else 256
cam_data = bpy.data.cameras.get("BakeCam") or bpy.data.cameras.new("BakeCam")
cam = bpy.data.objects.get("BakeCam") or bpy.data.objects.new("BakeCam", cam_data)
if cam.name not in scene.collection.objects:
    scene.collection.objects.link(cam)
scene.camera = cam

cam_data.type = "PANO"
try:
    cam_data.panorama_type = "EQUIRECTANGULAR"
except AttributeError:
    cam_data.cycles.panorama_type = "EQUIRECTANGULAR"
cam.location = Vector(c.B(0, 1.75, 0))
cam.rotation_euler = (math.radians(90), 0, 0)
scene.render.resolution_x, scene.render.resolution_y = (512, 256) if QUICK else (2048, 1024)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "HDR"
scene.render.filepath = os.path.join(ENV_DIR, "court_center.hdr")
scene.view_settings.view_transform = "Standard"  # HDR keeps linear radiance
bpy.ops.render.render(write_still=True)

scene.view_settings.view_transform = "AgX"
cam_data.type = "PERSP"
cam_data.lens = 20
scene.render.image_settings.file_format = "PNG"
scene.render.resolution_x, scene.render.resolution_y = (640, 360) if QUICK else (1280, 720)
VIEWS = {
    "center": ((0, 1.75, -6.5), (0, 2.5, 8)),
    "corner": ((-13.5, 1.75, 6.8), (0, 4, -2)),
    "stands": ((6, 1.75, 2), (-10, 10, -30)),
}
for name, (eye, target) in VIEWS.items():
    cam.location = Vector(c.B(*eye))
    cam.rotation_euler = (Vector(c.B(*target)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(PREV_DIR, f"{name}.png")
    bpy.ops.render.render(write_still=True)
bpy.data.objects.remove(cam, do_unlink=True)
c.save_blend()
print("bake stage done")
