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

steel = c.pbr_material("Truss", "metal027", roughness=0.45, normal_strength=0.5)

# Space trusses: top + bottom chords, verticals and alternating diagonals.
tbm = bmesh.new()
TOP, BOT = 35.9, 34.5
def truss(p0, p1, panels):
    (x0, z0), (x1, z1) = p0, p1
    for yy in (TOP, BOT):
        c.beam(tbm, (x0, yy, z0), (x1, yy, z1), 0.18)
    for k in range(panels + 1):
        t = k / panels
        x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
        c.beam(tbm, (x, BOT, z), (x, TOP, z), 0.1)
        if k < panels:
            t2 = (k + 1) / panels
            xn, zn = x0 + (x1 - x0) * t2, z0 + (z1 - z0) * t2
            a, b = ((x, BOT, z), (xn, TOP, zn)) if k % 2 == 0 else ((x, TOP, z), (xn, BOT, zn))
            c.beam(tbm, a, b, 0.08)
for x in range(-42, 43, 7):
    truss((x, -40), (x, 40), 23)
for z in range(-35, 36, 7):
    truss((-45, z), (45, z), 26)
c.box_project_uv(c.bm_object("Truss", tbm, col, [steel]).data, 1.0)

# Catwalk ring around the scoreboard: grating deck, two rails, hangers up to the truss.
cbm = bmesh.new()
grate = c.pbr_material("Catwalk_Grate", "metal027", roughness=0.5, normal_strength=0.8)
N_CW = 64
pts = [(24.0 * math.cos(2 * math.pi * i / N_CW), 17.0 * math.sin(2 * math.pi * i / N_CW)) for i in range(N_CW)]
for i in range(N_CW):
    (x0, z0), (x1, z1) = pts[i], pts[(i + 1) % N_CW]
    c.beam(cbm, (x0, 31.5, z0), (x1, 31.5, z1), 1.0, 0.06)
    for off, yy in ((0.5, 32.55), (-0.5, 32.55), (0.5, 32.05), (-0.5, 32.05)):
        r0, r1 = 1 + off / 24.0, 1 + off / 24.0
        c.beam(cbm, (x0 * r0, yy, z0 * r0), (x1 * r1, yy, z1 * r1), 0.04)
    if i % 4 == 0:
        c.beam(cbm, (x0, 31.5, z0), (x0, BOT, z0), 0.05)
        for off in (0.5, -0.5):
            r0 = 1 + off / 24.0
            c.beam(cbm, (x0 * r0, 31.5, z0 * r0), (x0 * r0, 32.6, z0 * r0), 0.04)
c.box_project_uv(c.bm_object("Catwalk", cbm, col, [grate]).data, 1.0)

# Speaker clusters hung at the scoreboard's corners and mid-sides.
sbm = bmesh.new()
spk = c.material("Speakers", c.hex_color("#0c0c0e"), roughness=0.7)
from mathutils import Vector
for sx, sz in ((14.3, 9.2), (-14.3, 9.2), (14.3, -9.2), (-14.3, -9.2), (0, 9.6), (0, -9.6), (14.8, 0), (-14.8, 0)):
    out = Vector(c.B(sx, 0, sz)).normalized()
    up = Vector((0, 0, 1))
    side = up.cross(out).normalized()
    for k in range(4):
        tilt = 0.12 * k
        fwd = (out * math.cos(tilt) - up * math.sin(tilt)).normalized()
        upk = side.cross(fwd).normalized()
        center = Vector(c.B(sx, 31.0 - 0.62 * k, sz))
        c.obox(sbm, center, side, fwd, upk, 0.45, 0.32, 0.3)
    c.beam(sbm, (sx, 31.3, sz), (sx, BOT, sz), 0.04)
c.bm_object("Speakers", sbm, col, [spk])

# Banners: championships over the +X end, retired numbers over the -X end, facing the court.
def banner_material(file):
    mat = c.material(f"Banner_{file}", (0.5, 0.5, 0.5), roughness=0.85)
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(SCREENS, f"{file}.png"), check_existing=True)
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    return mat
champs = [1947, 1956, 1975, 2015, 2017, 2018, 2022]
for i, year in enumerate(champs):
    z = (i - (len(champs) - 1) / 2) * 3.0
    quad(f"Banner_Champ_{year}", (41.0, 28.0, z), (0, 0, 1), (0, 1, 0), 2.4, 4.0, banner_material(f"banner_champ_{year}"))
retired = [13, 14, 16, 17, 24, 42]
for i, num in enumerate(retired):
    z = (i - (len(retired) - 1) / 2) * 3.0
    quad(f"Banner_Retired_{num}", (-41.0, 28.0, z), (0, 0, -1), (0, 1, 0), 2.4, 4.0, banner_material(f"banner_retired_{num}"))

fixture_mat = c.material("CourtLight_Fixture", c.hex_color("#e8e8e8"), roughness=0.3, emission=(1.0, 0.97, 0.92), emission_strength=20.0)
fbm = bmesh.new()
for i in range(28):
    a = 2 * math.pi * (i + 0.5) / 28
    # Fixtures where the bake's court lights are (26 x 19 m ring), aimed at the floor.
    x, z = 26.0 * math.cos(a), 19.0 * math.sin(a)
    c.beam(fbm, (x, 31.25, z), (x * 0.97, 30.75, z * 0.97), 0.55, 0.45)
c.bm_object("CourtLights", fbm, col, [fixture_mat])

c.save_blend()
print("overhead stage done")
