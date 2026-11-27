"""Shared helpers for the Chase Center Blender pipeline.

Coordinate bridge: the project frame is Y-up (X along court length, home basket
on -X, Z across the width). Blender is Z-up and the glTF exporter maps Blender
(x, y, z) -> glTF (x, z, -y). So a project point (X, Y, Z) lives at Blender
(X, -Z, Y). Use `B()` for every placement so the exported glb lands in the
project frame.
"""
import json
import math
import os
import sys

import bpy

ROOT = None
SPEC = None


def init():
    """Parse `-- --root <path>` and load pipeline/spec.json."""
    global ROOT, SPEC
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ROOT = argv[argv.index("--root") + 1] if "--root" in argv else os.getcwd()
    with open(os.path.join(ROOT, "pipeline", "spec.json"), encoding="utf-8") as f:
        SPEC = json.load(f)
    return ROOT, SPEC


def path(*parts):
    return os.path.join(ROOT, *parts)


BLEND = lambda: path("pipeline", "out", "chase_center.blend")


def B(x, y, z):
    """Project (X, Y-up, Z) -> Blender location."""
    return (x, -z, y)


def size_B(sx, sy, sz):
    """Project extents (along X, Y-up, Z) -> Blender dimensions."""
    return (sx, sz, sy)


def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    return scene


def open_blend():
    bpy.ops.wm.open_mainfile(filepath=BLEND())


def save_blend():
    os.makedirs(os.path.dirname(BLEND()), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND())


def collection(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def clear_collection(name):
    """Delete every object in a collection so a stage can be re-run idempotently."""
    col = bpy.data.collections.get(name)
    if col is None:
        return collection(name)
    for obj in list(col.all_objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    return col


def link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def material(name, color=(0.8, 0.8, 0.8), roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def hex_color(h):
    """sRGB hex -> linear RGB tuple (Blender colour inputs are linear)."""
    h = h.lstrip("#")
    def lin(c):
        c = int(c, 16) / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(h[0:2]), lin(h[2:4]), lin(h[4:6]))


def box(name, center, extents, col, mat=None):
    """Axis-aligned box. center/extents are in the project frame (X, Y-up, Z)."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=B(*center))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    obj.scale = size_B(*extents)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat is not None:
        obj.data.materials.append(mat)
    return link(obj, col)


def collider_box(name, center, extents, col):
    """Physics-only box: tagged for the web app, never rendered or baked."""
    obj = box(name, center, extents, col)
    obj["collider"] = "static"
    obj.hide_render = True
    obj.display_type = "WIRE"
    return obj


def parent(child, par):
    mw = child.matrix_world.copy()
    child.parent = par
    child.matrix_world = mw
    return child


def empty(name, center, col):
    obj = bpy.data.objects.new(name, None)
    obj.location = B(*center)
    col.objects.link(obj)
    return obj


def deg(a):
    return math.radians(a)


def pbr_material(name, tex, color=None, albedo=True, roughness=0.6, normal_strength=1.0):
    """Material from a CC0 photo set assets/textures/<tex>_{albedo,roughness,normal}.jpg.
    With albedo=False the photo only supplies surface detail (roughness + normal) and
    `color` is the base colour (e.g. navy seat fabric). Exports cleanly to glTF."""
    mat = material(name, color or (0.8, 0.8, 0.8), roughness=roughness)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    def img(kind, non_color):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(path("assets", "textures", f"{tex}_{kind}.jpg"), check_existing=True)
        if non_color:
            node.image.colorspace_settings.name = "Non-Color"
        return node
    if albedo:
        nt.links.new(img("albedo", False).outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(img("roughness", True).outputs["Color"], bsdf.inputs["Roughness"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(img("normal", True).outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def box_project_uv(me, tile_m):
    """UV0 by box projection in world metres / tile_m (textures repeat every tile_m)."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for loop in f.loops:
            co = loop.vert.co
            loop[uv].uv = (co[a] / tile_m, co[b] / tile_m)
    bm.to_mesh(me)
    bm.free()


def obox(bm, center, ax_x, ax_y, ax_z, hx, hy, hz, mat_index=0):
    """Oriented box in Blender space: center + unit axes + half extents."""
    from mathutils import Vector
    c0, X, Y, Z = Vector(center), Vector(ax_x), Vector(ax_y), Vector(ax_z)
    vs = []
    for sz in (-1, 1):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            vs.append(bm.verts.new(c0 + X * (sx * hx) + Y * (sy * hy) + Z * (sz * hz)))
    b, t = vs[:4], vs[4:]
    faces = [(b[3], b[2], b[1], b[0]), (t[0], t[1], t[2], t[3]), (b[0], b[1], t[1], t[0]),
             (b[1], b[2], t[2], t[1]), (b[2], b[3], t[3], t[2]), (b[3], b[0], t[0], t[3])]
    for f in faces:
        bm.faces.new(f).material_index = mat_index


def beam(bm, p0, p1, w, h=None, mat_index=0):
    """Square-ish beam between two project-space points (rails, truss members, net strands)."""
    from mathutils import Vector
    a, b = Vector(B(*p0)), Vector(B(*p1))
    d = b - a
    length = d.length
    if length < 1e-6:
        return
    z = d / length
    ref = Vector((0, 0, 1)) if abs(z.z) < 0.9 else Vector((1, 0, 0))
    x = ref.cross(z).normalized()
    y = z.cross(x)
    obox(bm, (a + b) / 2, x, y, z, w / 2, (h or w) / 2, length / 2, mat_index)


def bm_object(name, bm, col, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    for m in mats:
        obj.data.materials.append(m)
    col.objects.link(obj)
    return obj
