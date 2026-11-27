"""Stage `bowl`: stepped concrete, seats (merged per section) and the suite band.

The bowl follows a rounded rectangle around the court; every row is that shape
offset outward. Seats are low-poly (two boxes, 24 tris) and merged per section so
each section can carry its own lightmap.
"""
import json
import math
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # Blender ignores PYTHONPATH
import common as c

c.init()
c.open_blend()
with open(c.path("pipeline", "bowl.json"), encoding="utf-8") as f:
    BOWL = json.load(f)
BASE = BOWL["base"]
SEAT_W = BOWL["seat"]["widthM"]
AISLE = BOWL["seat"]["aisleM"]

bowl_col = c.clear_collection("Bowl")
seat_col = c.clear_collection("Seats")
concrete = c.material("Bowl_Concrete", c.hex_color("#3a3b3f"), roughness=0.85)
fascia = c.material("Bowl_Fascia", c.hex_color("#0d0f14"), roughness=0.6)


def ring(d, corner_segs=12):
    """Closed polyline of the base rounded rectangle offset outward by d.
    Returns [(x, z, nx, nz)] in project coordinates (counter-clockwise seen from above)."""
    hx, hz, r = BASE["halfLengthM"] - BASE["cornerRadiusM"], BASE["halfWidthM"] - BASE["cornerRadiusM"], BASE["cornerRadiusM"] + d
    pts = []
    corners = [(hx, hz, 0.0), (-hx, hz, 90.0), (-hx, -hz, 180.0), (hx, -hz, 270.0)]
    for cx, cz, a0 in corners:
        for k in range(corner_segs + 1):
            a = math.radians(a0 + 90.0 * k / corner_segs)
            nx, nz = math.cos(a), math.sin(a)
            pts.append((cx + r * nx, cz + r * nz, nx, nz))
    return pts


def resample(pts, step):
    """Walk the closed polyline and yield (s, x, z, nx, nz) every `step` metres."""
    segs = []
    total = 0.0
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        ln = math.hypot(b[0] - a[0], b[1] - a[1])
        if ln > 1e-6:
            segs.append((total, ln, a, b))
            total += ln
    out = []
    s = step / 2
    j = 0
    while s < total:
        while segs[j][0] + segs[j][1] < s:
            j += 1
        s0, ln, a, b = segs[j]
        t = (s - s0) / ln
        x = a[0] + (b[0] - a[0]) * t
        z = a[1] + (b[1] - a[1]) * t
        nx, nz = a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t
        nl = math.hypot(nx, nz) or 1.0
        out.append((s, x, z, nx / nl, nz / nl))
        s += step
    return out, total


def strip(bm, inner, outer):
    """Quad strip between two equal-length closed rings of Blender-space verts."""
    n = len(inner)
    vi = [bm.verts.new(p) for p in inner]
    vo = [bm.verts.new(p) for p in outer]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vi[i], vi[j], vo[j], vo[i]))


def mesh_object(name, bm, col, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def add_seat(bm, x, y, z, nx, nz):
    """Two-box chair standing on a tread at (x, y, z), facing the court (-n)."""
    fx, fz = -nx, -nz  # forward (toward court)
    rx, rz = -fz, fx  # right
    def quad_box(cf, cr, cy, sf, sr, sy):
        verts = []
        for dy in (-sy / 2, sy / 2):
            for df, dr in ((-sf / 2, -sr / 2), (sf / 2, -sr / 2), (sf / 2, sr / 2), (-sf / 2, sr / 2)):
                px = x + fx * (cf + df) + rx * (cr + dr)
                pz = z + fz * (cf + df) + rz * (cr + dr)
                verts.append(bm.verts.new(c.B(px, y + cy + dy, pz)))
        b, t = verts[:4], verts[4:]
        for f in ((b[0], b[3], b[2], b[1]), (t[0], t[1], t[2], t[3]), (b[0], b[1], t[1], t[0]), (b[1], b[2], t[2], t[1]), (b[2], b[3], t[3], t[2]), (b[3], b[0], t[0], t[3])):
            bm.faces.new(f)
    w = SEAT_W - 0.04
    quad_box(0.05, 0.0, 0.42, 0.46, w, 0.07)  # seat pan
    quad_box(-0.2, 0.0, 0.72, 0.07, w, 0.56)  # backrest


total_seats = 0
for lv in BOWL["levels"]:
    name = lv["name"]
    rise = lv["rowDepthM"] * math.tan(math.radians(lv["rakeDeg"]))
    rows = lv["rows"]
    d0 = lv["innerOffsetM"]
    y0 = lv["firstRowHeightM"]

    # Stepped concrete: front wall, then tread + riser for each row, then a back cap.
    bm = bmesh.new()

    def at(d, y):
        return [c.B(p[0], y, p[1]) for p in ring(d)]
    if lv["frontWallM"] > 0:
        strip(bm, at(d0, y0 - lv["frontWallM"]), at(d0, y0))
    for i in range(rows):
        d_in = d0 + i * lv["rowDepthM"]
        d_out = d_in + lv["rowDepthM"]
        y = y0 + i * rise
        strip(bm, at(d_in, y), at(d_out, y))
        strip(bm, at(d_out, y), at(d_out, y + rise))
    d_back = d0 + rows * lv["rowDepthM"]
    strip(bm, at(d_back, y0 + rows * rise), at(d_back, y0 + rows * rise + 2.5))
    mesh_object(f"Bowl_{name}", bm, bowl_col, concrete)

    # Seats, merged per section; aisles at section boundaries.
    seat_mat = c.material(f"Seat_{name}", c.hex_color(lv["seatColor"]), roughness=0.55)
    sec_bms = [bmesh.new() for _ in range(lv["sections"])]
    sec_counts = [0] * lv["sections"]
    for i in range(rows):
        d_mid = d0 + (i + 0.55) * lv["rowDepthM"]
        y = y0 + i * rise
        samples, total = resample(ring(d_mid), SEAT_W)
        sec_len = total / lv["sections"]
        for s, x, z, nx, nz in samples:
            k = int(s // sec_len) % lv["sections"]
            local = s - k * sec_len
            if local < AISLE / 2 or local > sec_len - AISLE / 2:
                continue  # aisle
            add_seat(sec_bms[k], x, y, z, nx, nz)
            sec_counts[k] += 1
    for k, sbm in enumerate(sec_bms):
        obj = mesh_object(f"Seats_{name}_{k + 1:02d}", sbm, seat_col, seat_mat)
        obj["seatCount"] = sec_counts[k]
    total_seats += sum(sec_counts)
    print(f"{name}: {sum(sec_counts)} seats")

# Suite / club band between the lower and upper bowls (LED ribbons go on its face in `overhead`).
su = BOWL["suites"]
bm = bmesh.new()
def at_s(d, y):
    return [c.B(p[0], y, p[1]) for p in ring(d)]
strip(bm, at_s(su["innerOffsetM"], su["bottomM"]), at_s(su["innerOffsetM"], su["topM"]))  # glass/fascia face
strip(bm, at_s(su["innerOffsetM"], su["bottomM"]), at_s(su["innerOffsetM"] + su["depthM"], su["bottomM"]))  # floor
strip(bm, at_s(su["innerOffsetM"], su["topM"]), at_s(su["innerOffsetM"] + su["depthM"], su["topM"]))  # ceiling
mesh_object("Suites", bm, bowl_col, fascia)

print(f"total seats: {total_seats}")
c.save_blend()
