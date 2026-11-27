"""Stage `court`: floor, hoops, benches, scorer's table and walkable-area colliders.

Starts a fresh .blend (later stages open and extend it).
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c
from common import B

c.init()
c.new_scene()
S = c.SPEC
COURT, HOOP = S["COURT"], S["HOOP"]
L, W, A = COURT["lengthM"], COURT["widthM"], COURT["apronM"]

court_col = c.collection("Court")
hoop_col = c.collection("Hoops")
furn_col = c.collection("Furniture")
coll_col = c.collection("Colliders")

# --- Floor -------------------------------------------------------------------
floor_mat = c.material("Court_Floor", roughness=0.25)
nt = floor_mat.node_tree
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(c.path("public", "assets", "court", "court_albedo.png"))
nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])

bpy.ops.mesh.primitive_plane_add(size=1.0, location=B(0, 0, 0))
floor = bpy.context.active_object
floor.name = floor.data.name = "Court_Floor"
floor.scale = (L + 2 * A, W + 2 * A, 1)
bpy.ops.object.transform_apply(scale=True)
floor.data.materials.append(floor_mat)
c.link(floor, court_col)

surround = c.box("Floor_Surround", (0, -0.03, 0), (70, 0.05, 56), court_col, c.material("Floor_Surround", c.hex_color("#1b1b1d"), roughness=0.8))

# --- Hoops -------------------------------------------------------------------
rim_mat = c.material("Rim", c.hex_color("#e8541e"), roughness=0.35, metallic=0.6)
glass_mat = c.material("Backboard_Glass", (0.9, 0.95, 0.97), roughness=0.05, alpha=0.18)
pad_mat = c.material("Stanchion_Pad", c.hex_color("#1d428a"), roughness=0.6)
steel_mat = c.material("Stanchion_Steel", c.hex_color("#202226"), roughness=0.4, metallic=0.8)
net_mat = c.material("Net", (0.95, 0.95, 0.95), roughness=0.9, alpha=0.55)
line_mat = c.material("Backboard_Lines", (0.92, 0.92, 0.92), roughness=0.4)
for m in (glass_mat, net_mat):
    m.surface_render_method = "BLENDED"  # exported as glTF alphaMode BLEND

rim_center_r = HOOP["rimInnerDiameterM"] / 2 + HOOP["rimTubeRadiusM"]
for side, s in (("home", -1), ("away", 1)):
    base_x = s * L / 2
    inward = -s
    hc = S["hoopCenters"][side]
    hoop = c.empty(f"Hoop_{side}", (hc["x"], hc["y"], hc["z"]), hoop_col)

    # Backboard: court-facing face sits 1.22 m in from the baseline.
    t = HOOP["backboardThicknessM"]
    face_x = base_x + inward * HOOP["backboardFromBaselineM"]
    bb_cy = HOOP["backboardBottomM"] + HOOP["backboardHeightM"] / 2
    board = c.box(f"Backboard_{side}", (face_x - inward * t / 2, bb_cy, 0), (t, HOOP["backboardHeightM"], HOOP["backboardWidthM"]), hoop_col, glass_mat)

    # White border and shooter's square (24" x 18", bottom edge level with the rim) on the face.
    lw, lx = 0.05, face_x + inward * 0.004
    bw, bh, bb = HOOP["backboardWidthM"], HOOP["backboardHeightM"], HOOP["backboardBottomM"]
    sq_w, sq_h, sq_b = 0.61, 0.46, HOOP["rimHeightM"]
    bars = [
        ((lx, bb + bh - lw / 2, 0), (0.006, lw, bw)), ((lx, bb + lw / 2, 0), (0.006, lw, bw)),
        ((lx, bb + bh / 2, bw / 2 - lw / 2), (0.006, bh, lw)), ((lx, bb + bh / 2, -bw / 2 + lw / 2), (0.006, bh, lw)),
        ((lx, sq_b + sq_h - lw / 2, 0), (0.006, lw, sq_w)), ((lx, sq_b + lw / 2, 0), (0.006, lw, sq_w)),
        ((lx, sq_b + sq_h / 2, sq_w / 2 - lw / 2), (0.006, sq_h, lw)), ((lx, sq_b + sq_h / 2, -sq_w / 2 + lw / 2), (0.006, sq_h, lw)),
    ]
    frame_parts = [c.box(f"_bbline_{side}_{i}", ctr, ext, hoop_col, line_mat) for i, (ctr, ext) in enumerate(bars)]
    bpy.ops.object.select_all(action="DESELECT")
    for p in frame_parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = frame_parts[0]
    bpy.ops.object.join()
    frame = frame_parts[0]
    frame.name = frame.data.name = f"BackboardLines_{side}"

    bpy.ops.mesh.primitive_torus_add(major_radius=rim_center_r, minor_radius=HOOP["rimTubeRadiusM"], major_segments=48, minor_segments=8, location=B(hc["x"], hc["y"], hc["z"]))
    rim = bpy.context.active_object
    rim.name = rim.data.name = f"Rim_{side}"
    rim.data.materials.append(rim_mat)
    c.link(rim, hoop_col)

    # Bracket from the board face to the back of the rim.
    gap = abs(hc["x"] - face_x) - rim_center_r
    c.box(f"RimBracket_{side}", (face_x + inward * gap / 2, hc["y"] - 0.03, 0), (gap, 0.06, 0.25), hoop_col, rim_mat)

    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.15, radius2=rim_center_r - 0.01, depth=0.45, end_fill_type="NOTHING", location=B(hc["x"], hc["y"] - 0.225, hc["z"]))
    net = bpy.context.active_object
    net.name = net.data.name = f"Net_{side}"
    net.data.materials.append(net_mat)
    c.link(net, hoop_col)

    # Portable stanchion: padded base behind the baseline, post, and arm to the board.
    base_cx = base_x + s * 1.6
    parts = [
        c.box(f"Stanchion_{side}", (base_cx, 0.6, 0), (2.2, 1.2, 1.1), hoop_col, pad_mat),
        c.box(f"StanchionPost_{side}", (base_x + s * 0.9, 2.0, 0), (0.35, 1.6, 0.45), hoop_col, pad_mat),
        c.box(f"StanchionArm_{side}", ((base_x + s * 0.9 + face_x) / 2 - inward * 0.1, 2.85, 0), (abs(face_x - (base_x + s * 0.9)) - 0.2, 0.18, 0.3), hoop_col, steel_mat),
    ]
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    stanchion = parts[0]

    for child in (board, frame, rim, net, stanchion, bpy.data.objects[f"RimBracket_{side}"]):
        c.parent(child, hoop)

    c.collider_box(f"Collider_Stanchion_{side}", (base_x + s * 1.35, 1.25, 0), (2.7, 2.5, 1.1), coll_col)

# --- Bench side furniture (+Z is the scorer's-table side) ------------------------
table_z = W / 2 + 1.7
c.box("ScorersTable", (0, 0.45, table_z), (8.0, 0.9, 0.8), furn_col, c.material("ScorersTable", c.hex_color("#111318"), roughness=0.5))
screen = c.box("ScorersTable_Screen", (0, 0.45, table_z - 0.41), (7.8, 0.7, 0.01), furn_col,
               c.material("ScorersTable_Screen", c.hex_color("#1d428a"), emission=c.hex_color("#2a5bd7"), emission_strength=4.0))
screen["emissive"] = True
c.collider_box("Collider_ScorersTable", (0, 0.6, table_z), (8.2, 1.2, 1.0), coll_col)

bench_mat = c.material("Bench", c.hex_color("#15171c"), roughness=0.55)
for side, s in (("home", -1), ("away", 1)):
    cx = s * 8.5
    c.box(f"Bench_{side}", (cx, 0.5, W / 2 + 2.7), (6.5, 1.0, 0.7), furn_col, bench_mat)
    c.collider_box(f"Collider_Bench_{side}", (cx, 0.6, W / 2 + 2.7), (6.7, 1.2, 0.9), coll_col)

# --- Walkable-area walls ---------------------------------------------------------
WALK = S["ARENA"]["walkable"]  # shared with the web app's ball-respawn box
north_z = WALK["zMax"]  # bench side: room for table and benches
south_z = -WALK["zMin"]
end_x = WALK["xMax"]
c.collider_box("Collider_Wall_N", (0, 1.5, north_z + 0.5), (2 * end_x + 2, 3.0, 1.0), coll_col)
c.collider_box("Collider_Wall_S", (0, 1.5, -south_z - 0.5), (2 * end_x + 2, 3.0, 1.0), coll_col)
c.collider_box("Collider_Wall_E", (end_x + 0.5, 1.5, (north_z - south_z) / 2), (1.0, 3.0, north_z + south_z + 2), coll_col)
c.collider_box("Collider_Wall_W", (-end_x - 0.5, 1.5, (north_z - south_z) / 2), (1.0, 3.0, north_z + south_z + 2), coll_col)

c.save_blend()
print("court stage done")
