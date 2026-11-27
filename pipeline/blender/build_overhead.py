"""Stage `overhead`: centre-hung scoreboard, LED ribbons, ceiling, truss and light fixtures."""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c

c.init()
c.open_blend()
SB = c.SPEC["ARENA"]["scoreboard"]
with open(c.path("pipeline", "bowl.json"), encoding="utf-8") as f:
    BOWL = json.load(f)

col = c.clear_collection("Overhead")
SCREENS = c.path("public", "assets", "screens")


def screen_material(name, image_file, strength):
    """Emissive LED material driven by an image (also used as base colour for baking)."""
    mat = c.material(name, (0.02, 0.02, 0.02), roughness=0.4)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(SCREENS, image_file), check_existing=True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def quad(name, center, right, up, w, h, mat, u_repeat=1.0):
    """Single textured quad in project coords; its normal is right x up."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    cx, cy, cz = center
    corners = []
    for su, sv in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)):
        p = (cx + right[0] * su * w + up[0] * sv * h, cy + right[1] * su * w + up[1] * sv * h, cz + right[2] * su * w + up[2] * sv * h)
        corners.append((bm.verts.new(c.B(*p)), (su + 0.5) * u_repeat, sv + 0.5))
    face = bm.faces.new([v for v, _, _ in corners])
    for loop, (_, u, v) in zip(face.loops, corners):
        loop[uv].uv = (u, v)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


# --- Scoreboard --------------------------------------------------------------------
bottom = 19.0
H, Wx, Lz = SB["heightM"], SB["widthM"], SB["lengthM"]
mid_y = bottom + H / 2
board = c.empty("Scoreboard", (0, mid_y, 0), col)
body = c.box("Scoreboard_Body", (0, mid_y, 0), (Wx - 0.1, H, Lz - 0.1), col, c.material("Scoreboard_Body", c.hex_color("#0b0c10"), roughness=0.5, metallic=0.3))
c.parent(body, board)

long_mat = screen_material("Screen_Long", "scoreboard_long.png", 5.0)
end_mat = screen_material("Screen_End", "scoreboard_end.png", 5.0)
band_mat = screen_material("Screen_Band", "scoreboard_band.png", 4.0)
main_y = bottom + H - 4.6  # main screens on the upper part, band ring lower down
band_y = bottom + 3.2
off = 0.04
faces = [
    ("N", (0, 0, Lz / 2 - 0.05 + off), (-1, 0, 0), Wx - 0.6, long_mat),
    ("S", (0, 0, -(Lz / 2 - 0.05 + off)), (1, 0, 0), Wx - 0.6, long_mat),
    ("E", (Wx / 2 - 0.05 + off, 0, 0), (0, 0, 1), Lz - 0.6, end_mat),
    ("W", (-(Wx / 2 - 0.05 + off), 0, 0), (0, 0, -1), Lz - 0.6, end_mat),
]
for tag, (fx, _, fz), right, width, mat in faces:
    s = quad(f"Scoreboard_Screen_{tag}", (fx, main_y, fz), right, (0, 1, 0), width, 8.0, mat)
    s["emissive"] = True
    c.parent(s, board)
    b = quad(f"Scoreboard_Screen_Band{tag}", (fx, band_y, fz), right, (0, 1, 0), width, 2.2, band_mat)
    b["emissive"] = True
    c.parent(b, board)

# --- LED ribbons -----------------------------------------------------------------
ribbon_mat = screen_material("Ribbon", "ribbon.png", 3.0)
BASE = BOWL["base"]


def ring_pts(d, segs=16):
    hx, hz, r = BASE["halfLengthM"] - BASE["cornerRadiusM"], BASE["halfWidthM"] - BASE["cornerRadiusM"], BASE["cornerRadiusM"] + d
    pts = []
    for cx, cz, a0 in ((hx, hz, 0.0), (-hx, hz, 90.0), (-hx, -hz, 180.0), (hx, -hz, 270.0)):
        for k in range(segs + 1):
            a = math.radians(a0 + 90.0 * k / segs)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def ribbon(name, d, y0, y1):
    """LED band on a ring face; the ribbon image tiles along its length."""
    pts = ring_pts(d)
    tile_len = (y1 - y0) * 1024 / 96
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    s = 0.0
    lo, hi, us = [], [], []
    for i, (x, z) in enumerate(pts + [pts[0]]):
        if i:
            px, pz = pts[i - 1]
            s += math.hypot(x - px, z - pz)
        lo.append(bm.verts.new(c.B(x, y0, z)))
        hi.append(bm.verts.new(c.B(x, y1, z)))
        us.append(s / tile_len)
    for i in range(len(lo) - 1):
        f = bm.faces.new((lo[i + 1], lo[i], hi[i], hi[i + 1]))  # faces the court
        for loop, (u, v) in zip(f.loops, ((us[i + 1], 0), (us[i], 0), (us[i], 1), (us[i + 1], 1))):
            loop[uv].uv = (u, v)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(ribbon_mat)
    obj["emissive"] = True
    col.objects.link(obj)
    return obj


upper = next(l for l in BOWL["levels"] if l["name"] == "Upper")
lower = next(l for l in BOWL["levels"] if l["name"] == "Lower")
# Lower ribbon sits on the wall behind the lower bowl's last row (the club-level fascia);
# anything further out is hidden behind that wall from the court.
lower_back_d = lower["innerOffsetM"] + lower["rows"] * lower["rowDepthM"]
lower_top_y = lower["firstRowHeightM"] + lower["rows"] * lower["rowDepthM"] * math.tan(math.radians(lower["rakeDeg"]))
ribbon("LEDRing_Lower", lower_back_d - 0.05, lower_top_y + 1.2, lower_top_y + 2.0)
ribbon("LEDRing_Upper", upper["innerOffsetM"] - 0.05, upper["firstRowHeightM"] - 1.0, upper["firstRowHeightM"] - 0.2)

# --- Ceiling, outer wall, truss, light fixtures ------------------------------------
dark = c.material("Ceiling", c.hex_color("#101114"), roughness=0.9)
ceiling_y = 37.0
c.box("Ceiling", (0, ceiling_y + 0.25, 0), (140, 0.5, 125), col, dark)

back_d = upper["innerOffsetM"] + upper["rows"] * upper["rowDepthM"]
back_y = upper["firstRowHeightM"] + upper["rows"] * upper["rowDepthM"] * math.tan(math.radians(upper["rakeDeg"])) + 2.5
bm = bmesh.new()
pts = ring_pts(back_d)
vl = [bm.verts.new(c.B(x, back_y, z)) for x, z in pts]
vh = [bm.verts.new(c.B(x, ceiling_y, z)) for x, z in pts]
for i in range(len(pts)):
    j = (i + 1) % len(pts)
    bm.faces.new((vl[i], vl[j], vh[j], vh[i]))
me = bpy.data.meshes.new("Ceiling_Wall")
bm.to_mesh(me)
bm.free()
wall = bpy.data.objects.new("Ceiling_Wall", me)
wall.data.materials.append(dark)
col.objects.link(wall)

steel = c.material("Truss", c.hex_color("#2a2c31"), roughness=0.5, metallic=0.7)
beams = []
for x in range(-42, 43, 7):
    beams.append(c.box(f"_truss_x{x}", (x, 34.8, 0), (0.6, 0.9, 80), col, steel))
for z in range(-35, 36, 7):
    beams.append(c.box(f"_truss_z{z}", (0, 35.7, z), (90, 0.9, 0.6), col, steel))
fixture_mat = c.material("CourtLight_Fixture", c.hex_color("#e8e8e8"), roughness=0.3, emission=(1.0, 0.97, 0.92), emission_strength=20.0)
fixtures = []
for i in range(28):
    a = 2 * math.pi * i / 28
    for rx, rz in ((14.0, 9.0), (20.0, 14.0)):
        fixtures.append(c.box(f"_fix_{i}_{rx}", (rx * math.cos(a), 33.5, rz * math.sin(a)), (0.6, 0.35, 0.6), col, fixture_mat))
for name, parts in (("Truss", beams), ("CourtLights", fixtures)):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = parts[0].data.name = name

c.save_blend()
print("overhead stage done")
