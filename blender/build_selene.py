"""Selene the cat (task 28): modelled, painted, rigged and animated here, exported as src/assets/selene/selene.glb.

  blender -b --factory-startup -P blender/build_selene.py      (npm run selene)

Selene is Matthew's tuxedo cat (instagram.com/selene_lady_in_tux): charcoal grey and white, a dark mask over her
eyes and ears with a thin white blaze up the forehead (a little to her right), a white muzzle where the dark of her
left side runs down beside the nose to the lip, a dark dot on her chin, white bib, belly and socks, a dark tail, yellow-green eyes,
and a red collar. Here she's drawn rounder and softer, with a big head and big eyes, curled up asleep on the swing's
knitted nest: lying on her front, chin on her paws at the nest's rim, tail wrapped round her side.

How she's made, all in this script:
  1. The body is two families of metaballs (body and head in one, so they blend; legs and tail in two others, so
     they stay apart where they only touch), plus the ears as flattened cones. A voxel remesh fuses them into one
     closed skin, smoothed, and its vertices are painted by `markings()`.
  2. That high-res skin is decimated to the game mesh (LOD0 about 4.7k triangles, LOD1 about half), unwrapped,
     and the paint is baked onto a 512 px texture (Cycles, emission, selected to active). The eyes are separate
     little domes UV-mapped onto a painted corner of the same texture, so each LOD is one mesh, one material.
  3. A feline armature (spine, neck, head, ears, eyes, front and hind legs, a 6-bone tail), bound with heat
     weights, at most 4 influences. The modelled pose is the sleeping pose; the rig's rest pose is that pose.
  4. Three clips: sleep_loop (4 s: breathing, a tail twitch, an ear flick), wake_react (3.5 s: ears up, head lifts,
     eyes open, a slow blink, a little knead of the front paws) and settle (2 s, back to sleep). The eyes are hidden
     by scaling their bones to nothing while she sleeps.

Cat space (Blender): +X towards her head, +Y her left, +Z up; the origin is the cushion's top centre, i.e.
Slot_selene (blender/lib/swing.py). Review renders go to blender/out/selene/.
"""
import math
import os
import subprocess

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, 'out', 'selene')
OUT_GLB = os.path.join(HERE, '..', 'src', 'assets', 'selene', 'selene.glb')
TEX = 512
LOD0_TRIS, LOD1_TRIS = 4700, 2300
EYE_PATCH = (0.875, 0.875, 1.0, 1.0)          # u0, v0, u1, v1 of the texture's painted eye
FPS = 30


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c])


DARK = srgb('#43424d')          # her charcoal, a little cool
DARK_SHEEN = srgb('#56545f')    # the top of her back and head catch a little more light in the paint
WHITE = srgb('#f4efe6')
PINK = srgb('#c4979b')          # inside the ears
NOSE = srgb('#7d5a62')
COLLAR = srgb('#b8333d')
IRIS = srgb('#d8d055')          # yellow-green
IRIS_RIM = srgb('#9b962f')

# ------------------------------------------------------------------ the shapes (surface half-sizes, metres)
SURF = 0.571                    # an isolated metaball's surface sits at 0.571 x its radius (stiffness 2, threshold 0.6)

HEAD_C = Vector((0.152, 0.012, 0.106))
HEAD_YAW, HEAD_PITCH = math.radians(14), math.radians(8)     # turned a little to her left, chin down
HEAD_R = Matrix.Rotation(HEAD_YAW, 3, 'Z') @ Matrix.Rotation(HEAD_PITCH, 3, 'Y')
HEAD_HALF = Vector((0.062, 0.071, 0.058))


def head_pt(x, y, z):
    """A point in the head's frame (x to the nose, y her left, z up), in head half-sizes, to cat space."""
    return HEAD_C + HEAD_R @ Vector((x * HEAD_HALF.x, y * HEAD_HALF.y, z * HEAD_HALF.z))


# (name, centre, half-sizes, yaw deg, pitch deg)
BODY = [
    ('haunch', (-0.07, 0.018, 0.064), (0.072, 0.078, 0.062), 14, 0),
    ('thigh.L', (-0.062, 0.066, 0.05), (0.052, 0.03, 0.044), 20, 0),
    ('thigh.R', (-0.06, -0.056, 0.05), (0.056, 0.032, 0.046), -14, 0),
    ('belly', (-0.008, 0.0, 0.058), (0.062, 0.068, 0.056), 0, 0),
    ('chest', (0.052, -0.004, 0.06), (0.056, 0.06, 0.056), -8, 0),
    ('neck', (0.1, 0.004, 0.076), (0.04, 0.047, 0.045), 6, -10),
    ('head', tuple(HEAD_C), tuple(HEAD_HALF), math.degrees(HEAD_YAW), math.degrees(HEAD_PITCH)),
    ('cheek.L', tuple(head_pt(0.25, 0.6, -0.38)), (0.032, 0.028, 0.027), 14, 8),
    ('cheek.R', tuple(head_pt(0.25, -0.6, -0.38)), (0.032, 0.028, 0.027), 14, 8),
    ('muzzle', tuple(head_pt(0.84, 0.0, -0.44)), (0.021, 0.031, 0.019), 14, 8),
    ('chin', tuple(head_pt(0.68, 0.0, -0.7)), (0.02, 0.021, 0.012), 14, 8),
]


def nest_z(x, y):
    """The nest's surface under (x, y): the flat cushion, then the knitted bolster's inner slope (blender/lib/swing.py)."""
    r = math.hypot(x, y)
    d = abs(r - 0.21)
    return max(0.0, -0.014 + 0.85 * math.sqrt(0.068 ** 2 - d * d)) if d < 0.068 else 0.0


def on_nest(x, y, h):
    return (x, y, nest_z(x, y) + h)


# (name, start, end, radius): the front legs, reaching under her chin, and the hind feet tucked along her belly
LEGS = [
    ('fleg.L', (0.07, 0.04, 0.03), on_nest(0.158, 0.058, 0.019), 0.0185),
    ('fleg.R', (0.07, -0.044, 0.03), on_nest(0.15, -0.03, 0.019), 0.0185),
    ('foot.L', (-0.03, 0.084, 0.014), (0.035, 0.08, 0.013), 0.0135),
    ('foot.R', (-0.04, -0.074, 0.014), (0.035, -0.068, 0.013), 0.0135),
]
PAWS = [('paw.L', on_nest(0.17, 0.062, 0.016), (0.025, 0.022, 0.016)),
        ('paw.R', on_nest(0.162, -0.027, 0.016), (0.025, 0.022, 0.016))]
# the tail, from inside the rump round her right side to the front, lying on the nest
TAIL = [(-0.105, 0.008, 0.052), on_nest(-0.155, -0.03, 0.021), on_nest(-0.15, -0.085, 0.02),
        on_nest(-0.1, -0.118, 0.019), on_nest(-0.03, -0.126, 0.018), on_nest(0.04, -0.114, 0.017),
        on_nest(0.098, -0.088, 0.016)]
TAIL_R = (0.022, 0.021, 0.02, 0.019, 0.018, 0.017, 0.015)
EARS = [(side, head_pt(0.0, 0.6 * s, 0.8), s) for side, s in (('L', 1), ('R', -1))]
EYES = [(side, head_pt(0.78, 0.38 * s, 0.13), s) for side, s in (('L', 1), ('R', -1))]   # moved onto the skin by fit_eyes
EYE_FWD = {}
EYE_SIZE = (0.0165, 0.0155)     # half width, half height of each eye


# ------------------------------------------------------------------ helpers
def reset():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.metaballs, bpy.data.armatures, bpy.data.actions,
                 bpy.data.images, bpy.data.cameras, bpy.data.lights):
        for d in list(coll):
            coll.remove(d)


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def rot(yaw, pitch):
    return (Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(pitch), 3, 'Y'))


def evaluated_copy(ob, name):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.name = name
    return link(bpy.data.objects.new(name, me))


def select_only(*obs, active=None):
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or obs[0]


def metaballs(name, elements):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = mb.render_resolution = 0.0035
    mb.threshold = 0.6
    ob = link(bpy.data.objects.new(name, mb))
    for kind, co, size, r in elements:
        e = mb.elements.new(type=kind)
        e.co = co
        e.radius = 0.1
        e.stiffness = 2.0
        if kind == 'ELLIPSOID':
            e.size_x, e.size_y, e.size_z = (s / (SURF * 0.1) for s in size)
        elif kind == 'CAPSULE':
            e.radius = size[1] / SURF
            e.size_x = size[0]
        e.rotation = r.to_quaternion()
    return ob


def spline(pts, n):
    """Catmull-Rom through pts, n samples."""
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for k in range(n):
        t = k / (n - 1) * (len(pts) - 1)
        i = min(int(t), len(pts) - 2)
        f = t - i
        p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f
                          + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3))
    return out


def tail_mesh():
    """The tail as one smooth tube along a spline through TAIL, tapering, with a rounded tip."""
    n, seg = 48, 12
    C = spline(TAIL, n)
    R = [TAIL_R[0] + (TAIL_R[-1] - TAIL_R[0]) * (k / (n - 1)) for k in range(n)]
    for k in range(4):                       # round off the tip
        R[n - 1 - k] *= math.sqrt(1 - ((4 - k) / 4.6) ** 2) if k < 4 else 1
    bm = bmesh.new()
    rings = []
    t0 = (C[1] - C[0]).normalized()
    nrm = t0.cross(Vector((0, 0, 1))).normalized()
    for k in range(n):
        t = (C[min(k + 1, n - 1)] - C[max(k - 1, 0)]).normalized()
        nrm = (nrm - t * nrm.dot(t)).normalized()
        b = t.cross(nrm)
        rings.append([bm.verts.new(C[k] + (nrm * math.cos(a) + b * math.sin(a)) * R[k])
                      for a in (math.tau * j / seg for j in range(seg))])
    for k in range(n - 1):
        for j in range(seg):
            bm.faces.new((rings[k][j], rings[k][(j + 1) % seg], rings[k + 1][(j + 1) % seg], rings[k + 1][j]))
    bm.faces.new(rings[0][::-1])
    tip = bm.verts.new(C[-1] + (C[-1] - C[-2]).normalized() * R[-1] * 0.6)
    for j in range(seg):
        bm.faces.new((rings[-1][j], rings[-1][(j + 1) % seg], tip))
    me = bpy.data.meshes.new('tail')
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new('tail', me))


def capsule(a, b, radius):
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((1, 0, 0)).rotation_difference(d.normalized())
    return ('CAPSULE', tuple((a + b) / 2), (d.length / 2, radius), q.to_matrix())


def ear_mesh(base, s):
    """A rounded triangular ear, 54 mm tall, standing up and tipped a little out and back, its front a shallow cup."""
    bm = bmesh.new()
    rings, seg = 6, 14
    up = (HEAD_R @ Matrix.Rotation(math.radians(-18 * s), 3, 'X') @ Matrix.Rotation(math.radians(-12), 3, 'Y')
          @ Vector((0, 0, 1))).normalized()
    fwd = (HEAD_R @ Vector((1, 0, 0)))
    side = up.cross(fwd).normalized()
    fwd = side.cross(up).normalized()
    verts = []
    for i in range(rings + 1):
        t = i / rings
        h = 0.054 * t
        w = 0.029 * (1 - t) ** 0.8 + 0.0018
        d = 0.0095 * (1 - t) + 0.0013
        ring = []
        for j in range(seg):
            a = math.tau * j / seg
            ring.append(bm.verts.new(base + up * (h - 0.012) + side * math.cos(a) * w + fwd * math.sin(a) * d))
        verts.append(ring)
    for i in range(rings):
        for j in range(seg):
            bm.faces.new((verts[i][j], verts[i][(j + 1) % seg], verts[i + 1][(j + 1) % seg], verts[i + 1][j]))
    bm.faces.new(verts[0][::-1])
    bm.faces.new(verts[-1])
    me = bpy.data.meshes.new('ear')
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new('ear', me)), up, fwd


# ------------------------------------------------------------------ 1. the high-res skin
def build_skin():
    body = metaballs('SeleneBody', [('ELLIPSOID', c, h, rot(y, p)) for _, c, h, y, p in BODY])
    legs = metaballs('SeleneLegs', [capsule(a, b, r) for _, a, b, r in LEGS]
                     + [('ELLIPSOID', c, h, rot(10, 0)) for _, c, h in PAWS])
    parts = [evaluated_copy(o, o.name + '_mesh') for o in (body, legs)]
    for o in (body, legs):
        bpy.data.objects.remove(o, do_unlink=True)
    ears = [ear_mesh(base, s)[0] for _, base, s in EARS] + [tail_mesh()]
    select_only(*parts, *ears, active=parts[0])
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts + ears):
        bpy.ops.object.join()
    raw = parts[0]
    m = raw.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.0022
    s = raw.modifiers.new('smooth', 'SMOOTH')
    s.factor, s.iterations = 0.6, 6
    hi = evaluated_copy(raw, 'Selene_hi')
    bpy.data.objects.remove(raw, do_unlink=True)
    return hi


# ------------------------------------------------------------------ her markings
def part_frames():
    """Each shape as (name, kind, data) for the 'which part is this' test, in numpy."""
    out = []
    for name, c, h, y, p in BODY:
        R = np.array(rot(y, p))
        out.append((name, 'ell', (np.array(c), R, np.array(h))))
    for name, a, b, r in LEGS:
        out.append((name, 'cap', (np.array(a), np.array(b), r)))
    for name, c, h in PAWS:
        out.append((name, 'ell', (np.array(c), np.array(rot(10, 0)), np.array(h))))
    for i in range(len(TAIL) - 1):
        out.append((f'tail{i}', 'cap', (np.array(TAIL[i]), np.array(TAIL[i + 1]), TAIL_R[i])))
    for side, base, s in EARS:
        _, up, fwd = ear_axes(s)
        out.append((f'ear.{side}', 'cap', (np.array(base) - np.array(up) * 0.005, np.array(base + up * 0.036), 0.019)))
    return out


def ear_axes(s):
    up = (HEAD_R @ Matrix.Rotation(math.radians(-18 * s), 3, 'X') @ Matrix.Rotation(math.radians(-12), 3, 'Y')
          @ Vector((0, 0, 1))).normalized()
    fwd = HEAD_R @ Vector((1, 0, 0))
    side = up.cross(fwd).normalized()
    return side, up, side.cross(up).normalized()


def normalized_dist(P, kind, data):
    if kind == 'ell':
        c, R, h = data
        q = (P - c) @ R          # into the part's frame (R's columns are its axes)
        return np.linalg.norm(q / h, axis=1)
    a, b, r = data
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1) / r


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def markings(P, N):
    """Colour per vertex (linear RGB), from where it is on her."""
    frames = part_frames()
    D = np.stack([normalized_dist(P, k, d) for _, k, d in frames], axis=1)
    owner = np.array([frames[i][0] for i in D.argmin(axis=1)])
    col = np.tile(DARK, (len(P), 1))
    sheen = smooth(0.05, 0.13, P[:, 2])[:, None]
    col = col * (1 - sheen * 0.5) + DARK_SHEEN * sheen * 0.5
    white = np.zeros(len(P), bool)

    # the head, in its own frame and half-sizes: u to the nose, v her left, w up
    q = ((P - np.array(HEAD_C)) @ np.array(HEAD_R)) / np.array(HEAD_HALF)
    u, v, w = q[:, 0], q[:, 1], q[:, 2]
    face = np.isin(owner, ['head', 'cheek.L', 'cheek.R', 'muzzle', 'chin'])
    # the white lower face: everything below a line that rises from under the eyes to the nose bridge
    # the white muzzle: an arch from the bridge of the nose (between the eyes) down to the corners of the mouth,
    # then the whole jaw and the lower cheeks
    arch = (w < -0.04 - 1.25 * np.abs(v) - 0.6 * np.clip(np.abs(v) - 0.3, 0, 1)) & (u > 0.0)
    jaw = (w < -0.74 + 0.1 * np.clip(u, -1, 1)) & (u > -0.3)
    # the blaze: a thin streak from the bridge up the forehead, a little to her right
    blaze = (np.abs(v + 0.05 + 0.03 * w) < 0.042 * (1 - 0.55 * np.clip(w, 0, 1))) & (w > -0.1) & (w < 0.66) & (u > 0.2)
    # her left side's dark runs down beside the nose to the lip, and a dark dot on the chin
    lip = (v > 0.09) & (v < 0.27) & (w > -0.52) & (w < -0.24) & (u > 0.5)
    dot = ((v - 0.05) ** 2 / 0.004 + (w + 0.98) ** 2 / 0.006 < 1) & (u > 0.2)
    white |= face & (arch | jaw | blaze) & ~lip & ~dot
    nose = face & (u > 0.8) & (np.abs(v) < 0.12 - 0.35 * np.clip(-0.22 - w, 0, 1)) & (w > -0.4) & (w < -0.2)
    # a small 'w' of a mouth under the nose, and the line between
    av = np.abs(v)
    mouth = face & (u > 0.7) & (av < 0.17) & (np.abs(w - (-0.5 + 9.0 * (av - 0.085) ** 2 - 0.06)) < 0.028)
    mouth |= face & (u > 0.8) & (av < 0.014) & (w < -0.38) & (w > -0.5)

    # neck and chest: a white bib in front and underneath; the collar round the neck
    x, z = P[:, 0], P[:, 2]
    bib_line = 0.028 + 0.075 * smooth(0.035, 0.12, x)
    trunk = np.isin(owner, ['neck', 'chest', 'belly', 'haunch'])
    white |= trunk & (z < bib_line) & (np.abs(P[:, 1] + 0.004) < 0.085 - 0.3 * np.clip(0.04 - x, 0, 1))
    neck_axis = np.array([1.0, 0.0, 0.35]) / np.linalg.norm([1.0, 0.0, 0.35])
    collar = np.isin(owner, ['neck', 'chest', 'head']) & (np.abs((P - np.array([0.098, 0.004, 0.07])) @ neck_axis) < 0.0068)
    collar &= ~face | (u < 0.15)
    # socks: the front legs white below the elbow, the paws and the tucked hind feet white
    legs = np.isin(owner, ['fleg.L', 'fleg.R'])
    white |= legs & ((x > 0.1) | (z < 0.034))
    white |= np.isin(owner, ['paw.L', 'paw.R', 'foot.L', 'foot.R'])
    col[white] = WHITE
    col[nose] = NOSE
    col[mouth] = DARK * 0.8
    col[collar] = COLLAR
    # the insides of the ears
    for side, base, s in EARS:
        sd, up, fwd = (np.array(a) for a in ear_axes(s))
        rel = P - np.array(base)
        h = rel @ up
        inside = (owner == f'ear.{side}') & (N @ fwd > 0.35) & (np.abs(rel @ sd) < 0.017 * (1 - np.clip((h + 0.006) / 0.04, 0, 1)) + 0.002) & (h > -0.004)
        col[inside] = PINK
    return col


def paint(hi):
    me = hi.data
    n = len(me.vertices)
    P = np.empty(n * 3)
    me.vertices.foreach_get('co', P)
    P = P.reshape(-1, 3)
    N = np.empty(n * 3)
    me.vertices.foreach_get('normal', N)
    C = markings(P, N.reshape(-1, 3))
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    attr.data.foreach_set('color', np.hstack([C, np.ones((n, 1))]).ravel())


# ------------------------------------------------------------------ 2. game meshes, texture
def decimated(hi, name, tris):
    lo = link(bpy.data.objects.new(name, hi.data.copy()))
    if 'Col' in lo.data.color_attributes:
        lo.data.color_attributes.remove(lo.data.color_attributes['Col'])
    d = lo.modifiers.new('dec', 'DECIMATE')
    d.decimate_type = 'COLLAPSE'
    d.use_collapse_triangulate = True
    d.ratio = tris / (sum(len(p.vertices) - 2 for p in hi.data.polygons))
    out = evaluated_copy(lo, name)
    bpy.data.objects.remove(lo, do_unlink=True)
    out.name = name
    for p in out.data.polygons:
        p.use_smooth = True
    return out


def unwrap(ob):
    select_only(ob)
    with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.006, area_weight=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
    uv = ob.data.uv_layers.active
    a = np.empty(len(uv.data) * 2)
    uv.data.foreach_get('uv', a)
    a = a.reshape(-1, 2) * (EYE_PATCH[0] - 0.01)     # keep clear of the eye corner's column
    uv.data.foreach_set('uv', a.ravel())


def bake(hi, lo, img):
    emit = bpy.data.materials.new('bake_src')
    nt = emit.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    a = nt.nodes.new('ShaderNodeAttribute')
    a.attribute_name = 'Col'
    e = nt.nodes.new('ShaderNodeEmission')
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(a.outputs['Color'], e.inputs['Color'])
    nt.links.new(e.outputs['Emission'], o.inputs['Surface'])
    hi.data.materials.clear()
    hi.data.materials.append(emit)
    mat = lo.data.materials[0]
    tex = next(n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE')
    mat.node_tree.nodes.active = tex
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 4
    b = sc.render.bake
    b.use_selected_to_active = True
    b.cage_extrusion = 0.004
    b.max_ray_distance = 0.02
    b.margin = 6
    b.use_clear = True
    select_only(hi, lo, active=lo)
    with bpy.context.temp_override(active_object=lo, object=lo, selected_objects=[hi, lo]):
        r = bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=0.004, max_ray_distance=0.02,
                                margin=6, use_clear=True)
    print('bake', r)


def game_material(img):
    mat = bpy.data.materials.new('M_Selene')
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 1.0
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def paint_eye(img):
    """The eye, painted into its corner of the texture: yellow-green, a darker rim, a tall pupil, two highlights."""
    W = H = TEX
    px = np.array(img.pixels[:]).reshape(H, W, 4)
    u0, v0, u1, v1 = EYE_PATCH
    x0, x1, y0, y1 = int(u0 * W), int(u1 * W), int(v0 * H), int(v1 * H)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    s = (xx + 0.5 - x0) / (x1 - x0) * 2 - 1          # -1..1 across the patch
    t = (yy + 0.5 - y0) / (y1 - y0) * 2 - 1
    r = np.hypot(s, t)
    c = np.zeros(s.shape + (3,))
    c[:] = DARK * 0.35
    iris = r < 0.98
    c[iris] = IRIS_RIM + (IRIS - IRIS_RIM) * np.clip(1.25 - r[iris] * 1.1, 0, 1)[:, None] ** 0.7
    c[iris] *= (1 - 0.28 * np.clip(t[iris] - 0.35, 0, 1) / 0.65)[:, None]      # the lid's shadow on top
    pupil = (s / 0.46) ** 2 + ((t + 0.02) / 0.74) ** 2 < 1
    c[pupil] = srgb('#141218')
    hl = ((s + 0.3) ** 2 + (t - 0.36) ** 2 < 0.07) | ((s - 0.28) ** 2 + (t + 0.34) ** 2 < 0.018)
    c[hl] = srgb('#fffdf4')
    px[y0:y1, x0:x1, :3] = c
    px[y0:y1, x0:x1, 3] = 1
    img.pixels[:] = px.ravel()


def fit_eyes(hi):
    """Put each eye on the skin: cast in from outside along its direction from the head's centre."""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromObject(hi, bpy.context.evaluated_depsgraph_get())
    for k, (side, c, s) in enumerate(EYES):
        d = (c - HEAD_C).normalized()
        hit, n, _, _ = tree.ray_cast(HEAD_C + d * 0.12, -d, 0.2)
        EYES[k] = (side, hit + n * 0.0006, s)
        EYE_FWD[side] = n.normalized()
        print('eye', side, tuple(round(x, 4) for x in hit))


def eye_meshes():
    """Two shallow almond domes on the face, UV-mapped onto the painted eye."""
    obs = []
    for side, c, s in EYES:
        bm = bmesh.new()
        fwd = EYE_FWD[side]
        up = (HEAD_R @ Vector((0, 0, 1)))
        right = fwd.cross(up).normalized()
        up = right.cross(fwd).normalized()
        rings, seg = 4, 16
        uvs = {}
        centre = bm.verts.new(c + fwd * 0.0055)
        uvs[centre] = (0.0, 0.0)
        prev = None
        ring_list = []
        for i in range(1, rings + 1):
            k = i / rings
            ring = []
            for j in range(seg):
                a = math.tau * j / seg
                # almond: a little pointed at the outer corner, the top lid flatter
                ex = math.cos(a) * (1 + 0.08 * math.cos(a) * s)
                ey = math.sin(a) * (0.92 if math.sin(a) > 0 else 1.0)
                p = c + right * (ex * EYE_SIZE[0] * k) * -s + up * (ey * EYE_SIZE[1] * k) + fwd * 0.0055 * (1 - k * k)
                vt = bm.verts.new(p)
                uvs[vt] = (ex * k * 0.97, ey * k * 0.97)
                ring.append(vt)
            ring_list.append(ring)
        for j in range(seg):
            bm.faces.new((centre, ring_list[0][j], ring_list[0][(j + 1) % seg]))
        for i in range(rings - 1):
            for j in range(seg):
                bm.faces.new((ring_list[i][j], ring_list[i + 1][j], ring_list[i + 1][(j + 1) % seg], ring_list[i][(j + 1) % seg]))
        for f in bm.faces:
            if f.normal.dot(fwd) < 0:
                f.normal_flip()
        uvl = bm.loops.layers.uv.new('UVMap')
        u0, v0, u1, v1 = EYE_PATCH
        for f in bm.faces:
            f.smooth = True
            for loop in f.loops:
                a, b = uvs[loop.vert]
                loop[uvl].uv = (u0 + (a * 0.5 + 0.5) * (u1 - u0), v0 + (b * 0.5 + 0.5) * (v1 - v0))
        me = bpy.data.meshes.new(f'eye.{side}')
        bm.to_mesh(me)
        bm.free()
        ob = link(bpy.data.objects.new(f'eye.{side}', me))
        g = ob.vertex_groups.new(name=f'eye.{side}')
        g.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        obs.append(ob)
    return obs


# ------------------------------------------------------------------ 3. the rig
def bone_list():
    tail = [(f'tail{i}', TAIL[i], TAIL[i + 1], 'hips' if i == 0 else f'tail{i - 1}', i > 0) for i in range(len(TAIL) - 1)]
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.04), None, False),
        ('hips', (-0.115, 0.015, 0.064), (-0.035, 0.004, 0.062), 'root', False),
        ('spine', (-0.035, 0.004, 0.062), (0.03, -0.003, 0.06), 'hips', True),
        ('chest', (0.03, -0.003, 0.06), (0.085, 0.0, 0.066), 'spine', True),
        ('neck', (0.085, 0.0, 0.066), (0.112, 0.006, 0.086), 'chest', True),
        ('head', (0.112, 0.006, 0.086), tuple(head_pt(1.05, 0, -0.1)), 'neck', True),
        ('fleg.L', LEGS[0][1], (0.12, 0.05, 0.027), 'chest', False),
        ('fpaw.L', (0.12, 0.05, 0.027), PAWS[0][1], 'fleg.L', True),
        ('fleg.R', LEGS[1][1], (0.115, -0.037, 0.027), 'chest', False),
        ('fpaw.R', (0.115, -0.037, 0.027), PAWS[1][1], 'fleg.R', True),
        ('thigh.L', (-0.075, 0.05, 0.07), (-0.045, 0.078, 0.028), 'hips', False),
        ('foot.L', LEGS[2][1], LEGS[2][2], 'thigh.L', False),
        ('thigh.R', (-0.075, -0.04, 0.07), (-0.048, -0.068, 0.028), 'hips', False),
        ('foot.R', LEGS[3][1], LEGS[3][2], 'thigh.R', False),
    ] + tail
    for side, base, s in EARS:
        _, up, _ = ear_axes(s)
        bones.append((f'ear.{side}', tuple(base - up * 0.004), tuple(base + up * 0.036), 'head', False))
    for side, c, s in EYES:
        bones.append((f'eye.{side}', tuple(c), tuple(c + EYE_FWD[side] * 0.012), 'head', False))
    return bones


def build_rig():
    arm = bpy.data.armatures.new('SeleneRig')
    ob = link(bpy.data.objects.new('Selene', arm))
    select_only(ob)
    with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.mode_set(mode='EDIT')
        eb = arm.edit_bones
        for name, h, t, parent, conn in bone_list():
            b = eb.new(name)
            b.head, b.tail = h, t
            b.roll = 0
            if parent:
                b.parent = eb[parent]
                b.use_connect = conn
            b.use_deform = name != 'root'
        # eyes: local z up, so a blink scales z
        for side in 'LR':
            b = eb[f'eye.{side}']
            b.align_roll(Vector((0, 0, 1)))
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


def bind(rig, body, eyes):
    """Heat weights for the skin (the eye bones stay out of it), then the eyes join with their own groups."""
    for name in ('eye.L', 'eye.R'):
        rig.data.bones[name].use_deform = False
    select_only(body, rig, active=rig)
    with bpy.context.temp_override(active_object=rig, object=rig, selected_objects=[body, rig],
                                   selected_editable_objects=[body, rig]):
        r = bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for name in ('eye.L', 'eye.R'):
        rig.data.bones[name].use_deform = True
    print('bind', body.name, r, len(body.vertex_groups), 'groups')
    copies = [link(bpy.data.objects.new(e.name + '_c', e.data.copy())) for e in eyes]
    for c, e in zip(copies, eyes):
        g = c.vertex_groups.new(name=e.vertex_groups[0].name)
        g.add(list(range(len(c.data.vertices))), 1.0, 'REPLACE')
    select_only(body, *copies, active=body)
    with bpy.context.temp_override(active_object=body, object=body, selected_editable_objects=[body, *copies]):
        bpy.ops.object.join()
    select_only(body)
    with bpy.context.temp_override(active_object=body, object=body, selected_objects=[body], selected_editable_objects=[body]):
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    for m in body.modifiers:
        if m.type == 'ARMATURE':
            m.object = rig
    if not any(m.type == 'ARMATURE' for m in body.modifiers):
        body.modifiers.new('rig', 'ARMATURE').object = rig
    body.parent = rig


# ------------------------------------------------------------------ 4. the clips
def axis_in(rig, bone, axis):
    return (rig.data.bones[bone].matrix_local.to_3x3().inverted() @ Vector(axis)).normalized()


def q(rig, bone, *turns):
    """Rotations given as (armature-space axis, degrees), composed, as the bone's local quaternion."""
    out = Quaternion()
    for axis, deg in turns:
        out = Quaternion(axis_in(rig, bone, axis), math.radians(deg)) @ out
    return out


Y, Xa, Z = (0, 1, 0), (1, 0, 0), (0, 0, 1)
SHUT = (0.02, 0.02, 0.02)


def pose(rig, **kw):
    """A pose from keywords: rot_<bone>=[(axis, deg)...] and scale_<bone>=(x, y, z). Bones not given are at rest."""
    out = {}
    for pb in rig.pose.bones:
        out[pb.name] = (Quaternion(), (1, 1, 1))
    for k, v in kw.items():
        kind, name = k.split('_', 1)
        name = name.replace('_L', '.L').replace('_R', '.R')
        r, s = out[name]
        out[name] = (q(rig, name, *v), s) if kind == 'rot' else (r, v)
    return out


def key(rig, frame, p, interp=None):
    for name, (r, s) in p.items():
        pb = rig.pose.bones[name]
        pb.rotation_quaternion = r
        pb.scale = s
        pb.keyframe_insert('rotation_quaternion', frame=frame, group=name)
        pb.keyframe_insert('scale', frame=frame, group=name)


def clip(rig, name, keys):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = act
    for f, p in keys:
        key(rig, f, p)
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, int(keys[0][0]), act)
    tr.mute = True
    rig.animation_data.action = None
    return act


def blend(a, b, t):
    out = {}
    for k in a:
        (ra, sa), (rb, sb) = a[k], b[k]
        out[k] = (ra.slerp(rb, t), tuple(x + (y - x) * t for x, y in zip(sa, sb)))
    return out


def clips(rig):
    P = lambda **kw: pose(rig, **kw)
    breath_in = dict(scale_spine=(1.035, 1.0, 1.04), scale_chest=(1.04, 1.0, 1.04), rot_head=[(Y, -1.2)])
    asleep = P(scale_eye_L=SHUT, scale_eye_R=SHUT)
    inhale = P(scale_eye_L=SHUT, scale_eye_R=SHUT, **breath_in)
    # sleep_loop: two slow breaths in 4 s; a tail-tip twitch in the middle, the right ear flicks near the end
    twitch = P(scale_eye_L=SHUT, scale_eye_R=SHUT, rot_tail4=[(Z, 10)], rot_tail5=[(Z, 22)])
    flick = P(scale_eye_L=SHUT, scale_eye_R=SHUT, rot_ear_R=[(Xa, 26), (Y, 12)], **breath_in)
    sleep = [(1, asleep), (26, inhale), (52, asleep), (58, twitch), (64, blend(twitch, asleep, 0.4)), (70, asleep),
             (88, inhale), (94, flick), (99, inhale), (121, asleep)]
    clip(rig, 'sleep_loop', sleep)

    # wake_react: ears up, head lifts and tilts, eyes open, a slow blink, the front paws knead twice, still looking
    ears_up = dict(rot_ear_L=[(Y, -14), (Xa, 6)], rot_ear_R=[(Y, -14), (Xa, -6)])
    up = dict(rot_neck=[(Y, -34)], rot_head=[(Y, -16), (Xa, -9)], rot_chest=[(Y, -5)], **ears_up)
    stir = P(scale_eye_L=SHUT, scale_eye_R=SHUT, rot_neck=[(Y, -6)], rot_head=[(Y, -3)], **ears_up)
    awake = P(**up)
    half = P(scale_eye_L=(1, 1, 0.45), scale_eye_R=(1, 1, 0.45), **up)
    blink = P(scale_eye_L=(1, 1, 0.08), scale_eye_R=(1, 1, 0.08), **up)
    kneadL = P(rot_fpaw_L=[(Y, -26)], rot_fleg_L=[(Y, -6)], rot_spine=[(Y, 3)], **up)
    kneadR = P(rot_fpaw_R=[(Y, -26)], rot_fleg_R=[(Y, -6)], rot_spine=[(Y, 3)], **up)
    opening = P(scale_eye_L=(1, 1, 0.3), scale_eye_R=(1, 1, 0.3), rot_neck=[(Y, -26)], rot_head=[(Y, -12), (Xa, -6)],
                rot_chest=[(Y, -4)], **ears_up)
    wake = [(1, asleep), (7, stir), (20, opening), (27, awake), (44, awake), (50, half), (56, blink), (64, half),
            (70, awake), (76, kneadL), (82, awake), (88, kneadR), (94, awake), (105, awake)]
    clip(rig, 'wake_react', wake)

    # settle: the head goes down slowly, the eyes close on the way, the ears relax
    drowsy = P(scale_eye_L=(1, 1, 0.3), scale_eye_R=(1, 1, 0.3), rot_neck=[(Y, -24)], rot_head=[(Y, -11), (Xa, -5)],
               **ears_up)
    down = P(scale_eye_L=SHUT, scale_eye_R=SHUT, rot_neck=[(Y, -5)], rot_head=[(Y, -2)])
    settle = [(1, awake), (14, drowsy), (30, down), (45, blend(down, asleep, 0.7)), (60, asleep)]
    clip(rig, 'settle', settle)


# ------------------------------------------------------------------ review renders
def review(rig, meshes):
    os.makedirs(OUT_DIR, exist_ok=True)
    sc = bpy.context.scene
    # a stand-in nest (cushion and bolster, blender/lib/swing.py) so the fit shows; not exported
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.2, depth=0.07, location=(0, 0, -0.035))
    nest = [bpy.context.active_object]
    bpy.ops.mesh.primitive_torus_add(major_radius=0.21, minor_radius=0.068, location=(0, 0, -0.014))
    nest.append(bpy.context.active_object)
    nest[-1].scale.z = 0.85
    for n in nest:
        m = bpy.data.materials.new('nest')
        m.diffuse_color = (0.85, 0.75, 0.6, 1)
        n.data.materials.append(m)
    try:
        sc.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as e:
        print(e)
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE'
    sh.show_shadows = True
    sh.show_cavity = False
    sc.render.resolution_x, sc.render.resolution_y = 900, 700
    sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new('w')
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.lens = 70
    sc.camera = cam
    shots = []
    views = {'front': (35, 22), 'side': (-75, 20), 'top': (10, 70), 'back': (200, 25)}
    acts = {a.name: a for a in bpy.data.actions}
    for clip_name, frame in (('sleep_loop', 1), ('wake_react', 60), ('wake_react', 80)):
        rig.animation_data.action = acts[clip_name]
        sc.frame_set(frame)
        for vname, (az, el) in views.items():
            if clip_name != 'sleep_loop' and vname in ('top', 'back'):
                continue
            a, e = math.radians(az), math.radians(el)
            target = Vector((0.03, 0, 0.07))
            cam.location = target + 0.95 * Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
            cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
            path = os.path.join(OUT_DIR, f'{clip_name}-{frame}-{vname}.png')
            sc.render.filepath = path
            bpy.ops.render.render(write_still=True)
            shots.append(path)
    rig.animation_data.action = None
    for n in nest:
        bpy.data.objects.remove(n, do_unlink=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    return shots


# ------------------------------------------------------------------ main
def main():
    reset()
    bpy.context.scene.render.fps = FPS
    hi = build_skin()
    paint(hi)
    print('hi', len(hi.data.vertices), 'verts', len(hi.data.polygons), 'faces', tuple(round(d, 3) for d in hi.dimensions))
    img = bpy.data.images.new('selene_albedo', TEX, TEX, alpha=False)
    img.colorspace_settings.name = 'sRGB'
    mat = game_material(img)
    fit_eyes(hi)
    lod0 = decimated(hi, 'Selene_LOD0', LOD0_TRIS)
    lod0.data.materials.append(mat)
    unwrap(lod0)
    bake(hi, lod0, img)
    # LOD1 (the low tier) is LOD0 decimated again, its UVs carried along, so both share the one texture
    lods = [lod0, decimated(lod0, 'Selene_LOD1', LOD1_TRIS)]
    paint_eye(img)
    img.filepath_raw = os.path.join(OUT_DIR, 'selene_albedo.png')
    os.makedirs(OUT_DIR, exist_ok=True)
    img.file_format = 'PNG'
    img.save()
    bpy.data.objects.remove(hi, do_unlink=True)

    rig = build_rig()
    eyes = eye_meshes()
    for e in eyes:
        e.data.materials.append(mat)
    for lo in lods:
        bind(rig, lo, eyes)
    for e in eyes:
        bpy.data.objects.remove(e, do_unlink=True)
    clips(rig)
    for lo in lods:
        print(lo.name, len(lo.data.polygons), 'tris', len(lo.data.vertices), 'verts', len(lo.vertex_groups), 'groups')

    lods[1].hide_render = True
    shots = review(rig, lods)
    lods[1].hide_render = False
    print('renders', len(shots))

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    raw = os.path.join(OUT_DIR, 'selene_raw.glb')
    select_only(rig, *lods, active=rig)
    r = bpy.ops.export_scene.gltf(
        filepath=raw, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_skins=True, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
        export_optimize_animation_size=True, export_def_bones=False, export_influence_nb=4, export_morph=False,
        export_image_format='JPEG', export_jpeg_quality=88, export_image_quality=88, export_vertex_color='NONE',
        export_tangents=False, export_reset_pose_bones=True, export_rest_position_armature=True,
        export_anim_slide_to_zero=True)
    root = os.path.dirname(HERE)
    subprocess.run(['npx', 'gltf-transform', 'meshopt', raw, OUT_GLB, '--level', 'high', '--quantize-position', '14',
                    '--quantize-texcoord', '12', '--quantize-normal', '8'], check=True, cwd=root)
    print('export', r, 'raw', os.path.getsize(raw), 'bytes; meshopt', os.path.getsize(OUT_GLB), 'bytes')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, 'selene.blend'))


main()
