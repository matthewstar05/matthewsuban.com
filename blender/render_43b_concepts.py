"""Render 3 distinct third-person avatar concepts for task 43b before modelling/rigging.
  blender -b --factory-startup -P blender/render_43b_concepts.py
Outputs:
  roadmap/img/43b-cat-ginger.jpg     (Concept A: Ginger Marmalade Explorer Cat)
  roadmap/img/43b-cat-calico.jpg     (Concept B: Cream Calico Kitten)
  roadmap/img/43b-spirit-sprout.jpg  (Concept C: Non-cat Acorn Sprout Traveler)
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_DIR = os.path.join(ROOT, 'roadmap', 'img')
os.makedirs(OUT_DIR, exist_ok=True)
sys.path.insert(0, HERE)

from lib.util import Builder, make_materials, mix, PAL, srgb  # noqa: E402


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)


def add_plinth(b):
    b.cyl((0, 0, -0.06), 0.42, 0.44, 0.06, srgb('#d8d0c4'), 'M_Stone', seg=24, jit=0.01)
    b.cyl((0, 0, 0.0), 0.36, 0.37, 0.03, srgb('#86b86a'), 'M_Plain', seg=24, jit=0.01)


def add_cat_body(b, base_col, patch_col, accent_col, belly_col, scarf_col, eye_col, calico=False):
    # Compact cozy stylized explorer cat (~0.80 m tall), smooth forms and connected limbs
    for sx in (-1, 1):
        # Tapered front legs + paws
        hip_f = Vector((sx * 0.085, -0.09, 0.25))
        paw_f = Vector((sx * 0.095, -0.11, 0.05))
        b.tube([hip_f, paw_f], [0.055, 0.042], base_col, 'M_Plain', seg=10, jit=0)
        b.ico(tuple(paw_f + Vector((0, -0.018, -0.005))), 0.048, belly_col, sub=2, scale=(0.95, 1.25, 0.65), jit=0)
        # Tapered back legs + paws
        hip_b = Vector((sx * 0.11, 0.09, 0.24))
        paw_b = Vector((sx * 0.115, 0.10, 0.05))
        b.tube([hip_b, paw_b], [0.062, 0.044], base_col, 'M_Plain', seg=10, jit=0)
        b.ico(tuple(paw_b + Vector((0, -0.02, -0.005))), 0.052, belly_col, sub=2, scale=(0.95, 1.3, 0.65), jit=0)

    # Cozy pear torso + neck
    b.tube([Vector((0, 0.11, 0.23)), Vector((0, -0.02, 0.28)), Vector((0, -0.09, 0.43))], [0.16, 0.185, 0.12], base_col, 'M_Plain', seg=16, jit=0)
    b.ico((0, -0.095, 0.26), 0.145, belly_col, sub=2, scale=(0.78, 0.85, 1.05), jit=0)
    if calico:
        b.ico((0.085, 0.07, 0.31), 0.115, patch_col, sub=2, scale=(0.72, 0.95, 0.72), jit=0)
        b.ico((-0.095, 0.03, 0.27), 0.10, accent_col, sub=2, scale=(0.70, 0.92, 0.78), jit=0)
    else:
        for k in range(3):
            b.tube([Vector((-0.09, -0.01 + k * 0.07, 0.39 - k * 0.04)), Vector((0, 0.01 + k * 0.07, 0.415 - k * 0.04)),
                    Vector((0.09, -0.01 + k * 0.07, 0.39 - k * 0.04))], [0.018, 0.024, 0.018], patch_col, 'M_Plain', seg=6, jit=0)

    # Scarf / adventurer neckerchief + brass charm
    b.ring(0.148, 0.105, 0.055, scarf_col, 'M_Plain', seg=20, frame=Matrix.Translation((0, -0.095, 0.39)) @ Matrix.Rotation(math.radians(-16), 4, 'X'), jit=0)
    b.ico((0.05, -0.22, 0.365), 0.038, PAL['brass'] if not calico else PAL['white'], sub=2, scale=(0.9, 0.9, 1.1), jit=0)

    # Round expressive head + soft snout
    hc = Vector((0, -0.145, 0.565))
    b.ico(tuple(hc), 0.185, base_col, sub=3, scale=(1.1, 0.96, 0.90), jit=0)
    b.ico(tuple(hc + Vector((0, -0.135, -0.045))), 0.09, belly_col, sub=2, scale=(1.15, 0.65, 0.68), jit=0)
    b.ico(tuple(hc + Vector((0, -0.19, -0.018))), 0.021, srgb('#e48882'), sub=2, scale=(1.15, 0.75, 0.75), jit=0)
    if calico:
        b.ico(tuple(hc + Vector((0.095, -0.06, 0.065))), 0.11, patch_col, sub=2, scale=(0.72, 0.85, 0.72), jit=0)
        b.ico(tuple(hc + Vector((-0.095, 0.0, 0.075))), 0.095, accent_col, sub=2, scale=(0.72, 0.8, 0.72), jit=0)
    else:
        for dx in (-0.028, 0.0, 0.028):
            b.tube([hc + Vector((dx, -0.11, 0.145)), hc + Vector((dx * 1.15, -0.03, 0.16))], [0.012, 0.01], patch_col, 'M_Plain', seg=6, jit=0)

    # Expressive iris + pupil + highlight + ears sunken neatly into skull
    ink = srgb('#26222c')
    for sx in (-1, 1):
        ep = hc + Vector((sx * 0.075, -0.165, 0.01))
        b.ico(tuple(ep), 0.036, eye_col, sub=2, scale=(0.9, 0.55, 1.05), jit=0)
        b.ico(tuple(ep + Vector((0, -0.015, 0))), 0.022, ink, sub=2, scale=(0.75, 0.45, 0.98), jit=0)
        b.ico(tuple(ep + Vector((sx * 0.01, -0.022, 0.01))), 0.008, PAL['white'], sub=1, jit=0)
        ear_col = patch_col if (calico and sx > 0) else accent_col if calico else base_col
        em = Matrix.Translation(hc + Vector((sx * 0.105, -0.02, 0.105))) @ Matrix.Rotation(math.radians(sx * -20), 4, 'Y')
        b.cyl((0, 0, 0), 0.065, 0.012, 0.14, ear_col, 'M_Plain', seg=12, mtx=em, jit=0)
        b.cyl((0, -0.016, 0.01), 0.035, 0.006, 0.09, srgb('#ebb2b6'), 'M_Plain', seg=8, mtx=em, jit=0)

    # Upright curved tail
    tail_pts = [Vector((0, 0.21, 0.24)), Vector((0.03, 0.34, 0.35)), Vector((0.06, 0.37, 0.53)), Vector((-0.02, 0.30, 0.67))]
    b.tube(tail_pts, [0.052, 0.048, 0.044, 0.030], patch_col if calico else base_col, 'M_Plain', seg=10, jit=0)
    b.ico(tuple(tail_pts[-1]), 0.042, belly_col, sub=2, jit=0)


def add_sprout_spirit(b):
    cream = srgb('#fff4dc')
    acorn = srgb('#8a6248')
    acorn_lip = srgb('#6d4c37')
    leaf = srgb('#7aae62')
    teal = srgb('#6fa9a6')
    ink = srgb('#362f3e')
    # Little stubby feet
    for sx in (-1, 1):
        b.ico((sx * 0.09, -0.02, 0.055), 0.065, acorn_lip, sub=2, scale=(0.85, 1.25, 0.72), jit=0.01)
    # Cozy ceramic cloak body
    b.cyl((0, 0, 0.09), 0.195, 0.13, 0.34, teal, 'M_Plain', seg=16, jit=0.01)
    b.ring(0.18, 0.125, 0.05, mix(teal, PAL['cream'], 0.25), 'M_Plain', seg=16, frame=Matrix.Translation((0, 0, 0.40)), jit=0)
    # Round head + eyes + warm blush cheeks
    hc = Vector((0, -0.02, 0.56))
    b.ico(tuple(hc), 0.185, cream, sub=2, scale=(1.04, 0.96, 0.92), jit=0.01)
    for sx in (-1, 1):
        b.ico((sx * 0.065, -0.17, 0.56), 0.024, ink, sub=2, scale=(0.9, 0.5, 1.15), jit=0)
        b.ico((sx * 0.105, -0.145, 0.525), 0.026, srgb('#f3a89a'), sub=1, scale=(1.1, 0.4, 0.65), jit=0)
    # Acorn cap beret + fresh twig & pair of sprouting leaves
    cm = Matrix.Translation(hc + Vector((0, 0.02, 0.12))) @ Matrix.Rotation(math.radians(-12), 4, 'X')
    b.cyl((0, 0, 0), 0.205, 0.16, 0.06, acorn_lip, 'M_Wood', seg=16, mtx=cm)
    b.cyl((0, 0, 0.05), 0.185, 0.03, 0.11, acorn, 'M_Wood', seg=16, mtx=cm)
    b.tube([hc + Vector((0, 0.02, 0.27)), hc + Vector((0.02, 0.02, 0.42))], [0.02, 0.012], acorn_lip, 'M_Wood', seg=6)
    for sx, yaw in ((-1, -35), (1, 45)):
        lm = Matrix.Translation(hc + Vector((sx * 0.08, -0.01, 0.42))) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(sx * 24), 4, 'Y')
        b.box((0, 0, 0), (0.14, 0.075, 0.022), leaf, bevel=0.01, mtx=lm, jit=0.01)
    # Little glowing paper lantern charm on a leather strap at its side
    b.ico((-0.18, -0.06, 0.26), 0.055, srgb('#ffd58a'), 'M_Glow', sub=1, scale=(0.9, 0.9, 1.2), jit=0)


def setup_studio(out_path):
    sc = bpy.context.scene
    w = sc.world or bpy.data.worlds.new('Studio')
    sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (0.76, 0.85, 0.93, 1.0)
    bg.inputs['Strength'].default_value = 0.85

    def add_area(name, loc, aim, energy, size, color):
        lt = bpy.data.lights.new(name, 'AREA')
        lt.energy = energy; lt.size = size; lt.color = color
        ob = bpy.data.objects.new(name, lt); sc.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

    add_area('Key', (1.8, -2.2, 2.1), (0, 0, 0.42), 140, 1.4, (1.0, 0.94, 0.86))
    add_area('Fill', (-2.1, -1.5, 1.1), (0, 0, 0.42), 45, 2.2, (0.78, 0.88, 1.0))
    add_area('Rim', (-0.4, 2.2, 1.8), (0, 0, 0.45), 95, 1.2, (1.0, 0.9, 0.72))

    cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 52
    cam = bpy.data.objects.new('Cam', cam_d); sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location = (0.85, -1.75, 0.88)
    cam.rotation_euler = (Vector((0, 0, 0.42)) - cam.location).to_track_quat('-Z', 'Y').to_euler()

    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 768, 768
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    sc.view_settings.view_transform = 'AgX'
    sc.render.filepath = out_path


concepts = [
    ('43b-cat-ginger.jpg', lambda b: add_cat_body(b, srgb('#e59254'), srgb('#bf5c2f'), srgb('#e59254'), srgb('#fff1dc'), srgb('#79b8b0'), srgb('#7eb356'), calico=False)),
    ('43b-cat-calico.jpg', lambda b: add_cat_body(b, srgb('#f8ecdc'), srgb('#d97856'), srgb('#4d4859'), srgb('#fffaf0'), srgb('#7aae62'), srgb('#6ea858'), calico=True)),
    ('43b-spirit-sprout.jpg', add_sprout_spirit),
]

for fname, fn in concepts:
    clear_scene()
    make_materials()
    b = Builder()
    add_plinth(b)
    fn(b)
    ob = b.build('Concept', bpy.context.scene.collection)
    for f in ob.data.polygons:
        f.use_smooth = True
    out = os.path.join(OUT_DIR, fname)
    setup_studio(out)
    bpy.ops.render.render(write_still=True)
    print('[43b]', out)
