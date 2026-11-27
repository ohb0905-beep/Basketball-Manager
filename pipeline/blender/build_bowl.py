"""Stage `bowl`: stepped concrete, seats (merged per section), aisle rails, vomitories,
glass fronts and the suite band.

The bowl follows a rounded rectangle around the court; every row is that shape offset
outward. Seats: lower levels get a detailed arena chair (fabric cushions, curved plastic
shell, armrest, pedestal, ~96 tris); the upper bowl a simpler one (~36 tris). Seats are
merged per section so each section carries its own lightmap.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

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
# Arena risers are dark painted concrete: keep the photo's surface detail, not its pale colour.
concrete = c.pbr_material("Bowl_Concrete", "concrete046", color=c.hex_color("#3b3d42"), albedo=False, roughness=0.85, normal_strength=0.6)
front_pad = c.pbr_material("Bowl_FrontPad", "fabric086", color=c.hex_color("#121317"), albedo=False, roughness=0.9, normal_strength=0.5)
fascia = c.material("Bowl_Fascia", c.hex_color("#0d0f14"), roughness=0.6)
rail_mat = c.pbr_material("Rail_Metal", "metal027", roughness=0.4, normal_strength=0.4)
vom_mat = c.material("Vom_Dark", c.hex_color("#050506"), roughness=0.9)
glass = c.material("Glass_Panel", (0.85, 0.9, 0.95), roughness=0.05, alpha=0.15)
glass.surface_render_method = "BLENDED"
suite_glow = c.material("SuiteGlow", c.hex_color("#3a2a1a"), emission=c.hex_color("#ffcf9a"), emission_strength=0.8)


def ring(d, corner_segs=12):
    """Closed polyline of the base rounded rectangle offset outward by d.
    Returns [(x, z, nx, nz)] in project coordinates (counter-clockwise seen from above)."""
    hx, hz, r = BASE["halfLengthM"] - BASE["cornerRadiusM"], BASE["halfWidthM"] - BASE["cornerRadiusM"], BASE["cornerRadiusM"] + d
    pts = []
    for cx, cz, a0 in ((hx, hz, 0.0), (-hx, hz, 90.0), (-hx, -hz, 180.0), (hx, -hz, 270.0)):
        for k in range(corner_segs + 1):
            a = math.radians(a0 + 90.0 * k / corner_segs)
            nx, nz = math.cos(a), math.sin(a)
            pts.append((cx + r * nx, cz + r * nz, nx, nz))
    return pts


def _segments(pts):
    segs, total = [], 0.0
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        ln = math.hypot(b[0] - a[0], b[1] - a[1])
        if ln > 1e-6:
            segs.append((total, ln, a, b))
            total += ln
    return segs, total


def _lerp_seg(seg, s):
    s0, ln, a, b = seg
    t = (s - s0) / ln
    nx, nz = a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t
    nl = math.hypot(nx, nz) or 1.0
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx / nl, nz / nl


def resample(pts, step):
    """Walk the closed polyline and yield (s, x, z, nx, nz) every `step` metres."""
    segs, total = _segments(pts)
    out, s, j = [], step / 2, 0
    while s < total:
        while segs[j][0] + segs[j][1] < s:
            j += 1
        out.append((s, *_lerp_seg(segs[j], s)))
        s += step
    return out, total


def point_at(d, t):
    """Point and outward normal at fraction t (0..1) of the ring offset by d."""
    segs, total = _segments(ring(d))
    s = (t % 1.0) * total
    for seg in segs:
        if seg[0] + seg[1] >= s:
            return _lerp_seg(seg, s)
    return _lerp_seg(segs[-1], s)


def strip(bm, inner, outer):
    """Quad strip between two equal-length closed rings of Blender-space verts."""
    n = len(inner)
    vi = [bm.verts.new(p) for p in inner]
    vo = [bm.verts.new(p) for p in outer]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vi[i], vi[j], vo[j], vo[i]))


def at(d, y):
    return [c.B(p[0], y, p[1]) for p in ring(d)]


def seat_frame(x, y, z, nx, nz):
    """Blender-space origin + axes for a seat facing the court (forward = -normal)."""
    o = Vector(c.B(x, y, z))
    fwd = Vector(c.B(-nx, 0, -nz)).normalized()
    up = Vector((0, 0, 1))
    right = fwd.cross(up).normalized()
    return o, fwd, up, right


def add_seat(bm, x, y, z, nx, nz, detailed):
    """Arena chair on a tread at (x, y, z). Material 0 = fabric cushions, 1 = plastic/metal."""
    o, F, U, R = seat_frame(x, y, z, nx, nz)
    P = lambda f, u, r: o + F * f + U * u + R * r
    w = SEAT_W - 0.06
    tilt = Matrix.Rotation(math.radians(-14), 3, R)  # backrest leans back
    Fb, Ub = tilt @ F, tilt @ U
    c.obox(bm, P(-0.02, 0.21, 0), F, U, R, 0.04, 0.21, 0.04, 1)  # pedestal
    c.obox(bm, P(0.07, 0.44, 0), F, U, R, 0.22, 0.04, w / 2, 0)  # seat cushion
    if detailed:
        # Curved shell: centre panel plus two wings turned in toward the sitter.
        c.obox(bm, P(-0.17, 0.78, 0), Fb, Ub, R, 0.025, 0.30, 0.13, 1)
        for side in (-1, 1):
            yaw = Matrix.Rotation(math.radians(18 * side), 3, U)
            c.obox(bm, P(-0.155, 0.78, side * 0.185), yaw @ Fb, Ub, yaw @ R, 0.025, 0.30, 0.06, 1)
        c.obox(bm, P(-0.13, 0.76, 0), Fb, Ub, R, 0.02, 0.24, w / 2 - 0.04, 0)  # back cushion
        c.obox(bm, P(-0.02, 0.52, w / 2 + 0.03), F, U, R, 0.02, 0.10, 0.02, 1)  # armrest post
        c.obox(bm, P(0.03, 0.63, w / 2 + 0.03), F, U, R, 0.19, 0.02, 0.025, 1)  # armrest
    else:
        c.obox(bm, P(-0.17, 0.76, 0), Fb, Ub, R, 0.03, 0.28, w / 2, 1)


total_seats = 0
rails_bm = {}
for lv in BOWL["levels"]:
    name = lv["name"]
    rise = lv["rowDepthM"] * math.tan(math.radians(lv["rakeDeg"]))
    rows, d0, y0, depth = lv["rows"], lv["innerOffsetM"], lv["firstRowHeightM"], lv["rowDepthM"]
    detailed = name != "Upper"

    # Stepped concrete: front wall, then tread + riser for each row, then a back cap.
    if lv["frontWallM"] > 0:  # padded black front wall, its own object/material
        fbm = bmesh.new()
        strip(fbm, at(d0, y0 - lv["frontWallM"]), at(d0, y0))
        c.box_project_uv(c.bm_object(f"Bowl_{name}_Front", fbm, bowl_col, [front_pad]).data, 1.0)
    bm = bmesh.new()
    for i in range(rows):
        d_in, d_out, y = d0 + i * depth, d0 + (i + 1) * depth, y0 + i * rise
        strip(bm, at(d_in, y), at(d_out, y))
        strip(bm, at(d_out, y), at(d_out, y + rise))
    d_back = d0 + rows * depth
    strip(bm, at(d_back, y0 + rows * rise), at(d_back, y0 + rows * rise + 2.5))
    bowl_obj = c.bm_object(f"Bowl_{name}", bm, bowl_col, [concrete])
    c.box_project_uv(bowl_obj.data, 1.5)

    # Vomitories (tunnel mouths) in the lower bowl: every fourth aisle, rows 8-13.
    voms = set()
    if name == "Lower":
        vbm = bmesh.new()
        for k in range(2, lv["sections"], 4):
            t = k / lv["sections"]
            voms.add(t)
            x, z, nx, nz = point_at(d0 + 10.5 * depth, t)
            o, F, U, R = seat_frame(x, y0 + 8 * rise + 1.15, z, nx, nz)
            c.obox(vbm, o, F, U, R, 3.0 * depth, 1.15, 1.35)
        c.bm_object("Voms_Lower", vbm, bowl_col, [vom_mat])

    # Seats, merged per section; aisles at section boundaries; gaps where voms open.
    cushion = c.pbr_material(f"Seat_{name}", "fabric086", color=c.hex_color(lv["seatColor"]), albedo=False, roughness=0.8, normal_strength=0.8)
    shell = c.material(f"SeatShell_{name}", tuple(v * 0.7 for v in c.hex_color(lv["seatColor"])), roughness=0.35)
    sec_bms = [bmesh.new() for _ in range(lv["sections"])]
    sec_counts = [0] * lv["sections"]
    for i in range(rows):
        d_mid = d0 + (i + 0.55) * depth
        y = y0 + i * rise
        samples, total = resample(ring(d_mid), SEAT_W)
        sec_len = total / lv["sections"]
        for s, x, z, nx, nz in samples:
            k = int(s // sec_len) % lv["sections"]
            local = s - k * sec_len
            if local < AISLE / 2 or local > sec_len - AISLE / 2:
                continue  # aisle
            if 8 <= i <= 13 and any(abs(s / total - t) * total < 1.6 or abs(s / total - t - 1) * total < 1.6 for t in voms):
                continue  # vomitory opening
            add_seat(sec_bms[k], x, y, z, nx, nz, detailed)
            sec_counts[k] += 1
    for k, sbm in enumerate(sec_bms):
        obj = c.bm_object(f"Seats_{name}_{k + 1:02d}", sbm, seat_col, [cushion, shell])
        c.box_project_uv(obj.data, 0.5)
        obj["seatCount"] = sec_counts[k]
    total_seats += sum(sec_counts)
    print(f"{name}: {sum(sec_counts)} seats")

    # Aisle handrails down the centre of every aisle (posts every other row + top rail).
    if name != "Courtside":
        rbm = bmesh.new()
        for k in range(lv["sections"]):
            t = k / lv["sections"]
            if t in voms:
                continue
            prev = None
            for i in range(0, rows, 2):
                x, z, _, _ = point_at(d0 + (i + 0.15) * depth, t)
                yb = y0 + i * rise
                c.beam(rbm, (x, yb, z), (x, yb + 0.9, z), 0.04)
                top = (x, yb + 0.9, z)
                if prev:
                    c.beam(rbm, prev, top, 0.045)
                prev = top
        rails = c.bm_object(f"Rails_{name}", rbm, bowl_col, [rail_mat])
        c.box_project_uv(rails.data, 1.0)

    # Glass front above the level's front wall (lower and upper bowls).
    if lv["frontWallM"] > 0:
        gbm = bmesh.new()
        strip(gbm, at(d0 - 0.05, y0), at(d0 - 0.05, y0 + 0.95))
        c.bm_object(f"Glass_{name}", gbm, bowl_col, [glass])

# Suite / club band between the lower and upper bowls (LED ribbons go on its face in `overhead`).
su = BOWL["suites"]
bm = bmesh.new()
strip(bm, at(su["innerOffsetM"], su["bottomM"]), at(su["innerOffsetM"], 11.8))  # fascia below the glass
strip(bm, at(su["innerOffsetM"], 13.4), at(su["innerOffsetM"], su["topM"]))  # fascia above the glass
strip(bm, at(su["innerOffsetM"], su["bottomM"]), at(su["innerOffsetM"] + su["depthM"], su["bottomM"]))  # floor
strip(bm, at(su["innerOffsetM"], su["topM"]), at(su["innerOffsetM"] + su["depthM"], su["topM"]))  # ceiling
c.bm_object("Suites", bm, bowl_col, [fascia])
gbm = bmesh.new()
strip(gbm, at(su["innerOffsetM"], 11.8), at(su["innerOffsetM"], 13.4))
c.bm_object("Glass_Suites", gbm, bowl_col, [glass])
sbm = bmesh.new()
strip(sbm, at(su["innerOffsetM"] + 1.2, 11.8), at(su["innerOffsetM"] + 1.2, 13.4))  # lit suite interiors
c.bm_object("SuiteGlow", sbm, bowl_col, [suite_glow])
mbm = bmesh.new()  # window mullions every ~3 m
samples, _ = resample(ring(su["innerOffsetM"] - 0.03), 3.0)
for _, x, z, _, _ in samples:
    c.beam(mbm, (x, 11.8, z), (x, 13.4, z), 0.08)
mul = c.bm_object("Rails_Suites", mbm, bowl_col, [rail_mat])
c.box_project_uv(mul.data, 1.0)

print(f"total seats: {total_seats}")
c.save_blend()
