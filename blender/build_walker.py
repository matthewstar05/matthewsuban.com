"""The ginger cat you walk as (task 63): modelled, painted, rigged and animated here, exported as
src/assets/walker/ginger.glb.

  blender -b --factory-startup -P blender/build_walker.py      (npm run walker)

Task 43b's ginger concept (roadmap/img/43b-cat-ginger.jpg) made smooth: a marmalade cat with a big round head and
chubby cheeks, big green eyes, a white muzzle, bib, belly and socks, three stripes on the forehead, darker stripes down
the back, rings round the tail and a white tip, a pink nose and ears, and a teal collar with a little brass bell.

Built with Selene's pipeline (build_selene.py), whose helpers this imports: metaballs fused by a voxel remesh and
painted per vertex, decimated to two LODs, unwrapped and baked to one 768 px atlas, with lens-shaped eyes UV-mapped onto
a painted corner of the same texture. Some of her helpers read her module's tables (the tail's points, the eyes), so
this script sets its own into that module before calling them.

The rig: root, hips, spine, chest, neck, head, ears, eyes, four three-bone legs and a 6-bone tail. The clips, 30 fps,
all in place (the runtime moves the cat): idle_loop, walk_loop, run_loop, hop, fall_loop, land, sit, groom_loop. The walk
and run loops' stride lengths (metres of ground per loop) go into the armature's extras, so the runtime can match the
playback rate to the ground speed and the paws don't slide.

Cat space (Blender): +X towards the head, +Y its left, +Z up; the origin is on the ground under the middle of the
body. Review renders go to blender/out/walker/.
"""
import math
import os
import subprocess
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_selene as S  # noqa: E402  (her helpers; her own build only runs as a script)

OUT_DIR = os.path.join(HERE, 'out', 'walker')
OUT_GLB = os.path.join(HERE, '..', 'src', 'assets', 'walker', 'ginger.glb')
LOD0_TRIS, LOD1_TRIS = 4800, 2400
FPS = 30
srgb, smooth, rot = S.srgb, S.smooth, S.rot

GINGER = srgb('#e8975e')
GINGER_LIGHT = srgb('#f0ad74')     # the cheeks and flanks catch a little more light in the paint
STRIPE = srgb('#c56b37')
WHITE = srgb('#faf4ea')
NOSE = srgb('#e8928f')
EAR_PINK = srgb('#f2b0a3')
COLLAR = srgb('#5fbdb6')
BELL = srgb('#d6a94c')
IRIS, IRIS_RIM, PUPIL = srgb('#9ccc5e'), srgb('#4c8c3c'), srgb('#221d29')

# ------------------------------------------------------------------ the shapes (surface half-sizes, metres)
HEAD_C = Vector((0.205, 0.0, 0.445))
HEAD_HALF = Vector((0.118, 0.134, 0.108))

# (name, centre, half-sizes, yaw deg, pitch deg); a negative pitch lifts the front
BODY = [
    ('rump', (-0.128, 0.0, 0.245), (0.095, 0.100, 0.095), 0, 0),
    ('belly', (-0.035, 0.0, 0.238), (0.108, 0.096, 0.085), 0, 0),
    ('chest', (0.072, 0.0, 0.255), (0.092, 0.100, 0.098), 0, -10),
    ('neck', (0.148, 0.0, 0.338), (0.066, 0.076, 0.070), 0, -40),
    ('head', tuple(HEAD_C), tuple(HEAD_HALF), 0, 0),
    ('cheek.L', (0.250, 0.080, 0.398), (0.058, 0.055, 0.047), 0, 0),
    ('cheek.R', (0.250, -0.080, 0.398), (0.058, 0.055, 0.047), 0, 0),
    ('muzzle', (0.307, 0.0, 0.404), (0.036, 0.050, 0.031), 0, 0),
    ('chin', (0.290, 0.0, 0.372), (0.030, 0.032, 0.020), 0, 0),
    ('thigh.L', (-0.118, 0.068, 0.198), (0.078, 0.046, 0.082), 0, 0),
    ('thigh.R', (-0.118, -0.068, 0.198), (0.078, 0.046, 0.082), 0, 0),
    ('shoulder.L', (0.092, 0.063, 0.205), (0.054, 0.040, 0.066), 0, 0),
    ('shoulder.R', (0.092, -0.063, 0.205), (0.054, 0.040, 0.066), 0, 0),
]
# (name, top, bottom, radius): short, sturdy legs, a separate family so they stay apart where they only touch
LEGS = [
    ('fleg.L', (0.100, 0.063, 0.200), (0.113, 0.063, 0.052), 0.037),
    ('fleg.R', (0.100, -0.063, 0.200), (0.113, -0.063, 0.052), 0.037),
    ('hleg.L', (-0.115, 0.068, 0.170), (-0.105, 0.068, 0.052), 0.039),
    ('hleg.R', (-0.115, -0.068, 0.170), (-0.105, -0.068, 0.052), 0.039),
]
PAWS = [('fpaw.L', (0.128, 0.063, 0.028)), ('fpaw.R', (0.128, -0.063, 0.028)),
        ('hpaw.L', (-0.090, 0.068, 0.028)), ('hpaw.R', (-0.090, -0.068, 0.028))]
PAW_HALF = (0.047, 0.039, 0.028)
# the tail, from inside the rump, up behind it with a gentle curl forward at the tip
TAIL = [(-0.200, 0.0, 0.265), (-0.262, 0.0, 0.300), (-0.300, 0.0, 0.375), (-0.312, 0.0, 0.460),
        (-0.300, 0.0, 0.540), (-0.272, 0.0, 0.600), (-0.238, 0.0, 0.635)]
TAIL_R = (0.034, 0.033, 0.031, 0.030, 0.029, 0.028, 0.026)
EARS = [('L', Vector((0.172, 0.082, 0.517)), 1), ('R', Vector((0.172, -0.082, 0.517)), -1)]
EAR_H, EAR_W, EAR_D = 0.104, 0.058, 0.025
EYES = [('L', Vector((0.305, 0.068, 0.458)), 1), ('R', Vector((0.305, -0.068, 0.458)), -1)]
EYE_SIZE = (0.034, 0.038)
NOSE_AT = Vector((0.341, 0.0, 0.418))
COLLAR_C = Vector((0.150, 0.0, 0.335))
COLLAR_AXIS = Vector((0.62, 0.0, 0.785)).normalized()     # along the neck
COLLAR_R, COLLAR_T = 0.080, 0.011
BELL_C = COLLAR_C + Vector((0.785, 0.0, -0.62)) * (COLLAR_R + 0.016)


# The rig's side view (x forward, z up): the hips, spine and chest bones' heads, and for the front and hind legs the
# top joint, the middle joint, the ankle and the toe, and how far out each leg sits (y).
H0, S0, C0 = (-0.19, 0.255), (-0.05, 0.245), (0.07, 0.255)
LEG2D = {
    'f': dict(top=(0.100, 0.235), mid=(0.106, 0.140), ankle=(0.113, 0.045), toe=(0.163, 0.020), bend=-1, y=0.063,
              bones=('arm', 'fore', 'fpaw'), parent='chest'),
    'h': dict(top=(-0.118, 0.235), mid=(-0.110, 0.140), ankle=(-0.105, 0.045), toe=(-0.055, 0.020), bend=1, y=0.068,
              bones=('thigh', 'shin', 'hpaw'), parent='hips'),
}


def ear_axes(s):
    up = (Matrix.Rotation(math.radians(-20 * s), 3, 'X') @ Matrix.Rotation(math.radians(-8), 3, 'Y')
          @ Vector((0, 0, 1))).normalized()
    side = up.cross(Vector((1, 0, 0))).normalized()
    return side, up, side.cross(up).normalized()


def ear_mesh(base, s):
    """A big rounded triangular ear, tipped out and a little back."""
    side, up, fwd = ear_axes(s)
    bm = bmesh.new()
    rings, seg = 8, 16
    verts = []
    for i in range(rings + 1):
        t = i / rings
        w = EAR_W * (1 - t) ** 0.85 + 0.003
        d = EAR_D * (1 - t) + 0.002
        ring = []
        for j in range(seg):
            a = math.tau * j / seg
            ring.append(bm.verts.new(base + up * (EAR_H * t - 0.016) + side * math.cos(a) * w + fwd * math.sin(a) * d))
        verts.append(ring)
    for i in range(rings):
        for j in range(seg):
            bm.faces.new((verts[i][j], verts[i][(j + 1) % seg], verts[i + 1][(j + 1) % seg], verts[i + 1][j]))
    bm.faces.new(verts[0][::-1])
    bm.faces.new(verts[-1])
    me = bpy.data.meshes.new('ear')
    bm.to_mesh(me)
    bm.free()
    return S.link(bpy.data.objects.new('ear', me))


def collar_mesh():
    bm = bmesh.new()
    seg, sides = 40, 10
    q = Vector((0, 0, 1)).rotation_difference(COLLAR_AXIS)
    rings = []
    for i in range(seg):
        a = math.tau * i / seg
        c = Vector((math.cos(a), math.sin(a), 0))
        ring = []
        for j in range(sides):
            b = math.tau * j / sides
            p = c * (COLLAR_R + COLLAR_T * math.cos(b)) + Vector((0, 0, COLLAR_T * 1.6 * math.sin(b)))
            ring.append(bm.verts.new(COLLAR_C + q @ p))
        rings.append(ring)
    for i in range(seg):
        for j in range(sides):
            bm.faces.new((rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][(j + 1) % sides], rings[i][(j + 1) % sides]))
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.021,
                              matrix=Matrix.Translation(BELL_C))
    me = bpy.data.meshes.new('collar')
    bm.to_mesh(me)
    bm.free()
    return S.link(bpy.data.objects.new('collar', me))


# ------------------------------------------------------------------ 1. the high-res skin
def build_skin():
    body = S.metaballs('GingerBody', [('ELLIPSOID', c, h, rot(y, p)) for _, c, h, y, p in BODY])
    legs = S.metaballs('GingerLegs', [S.capsule(a, b, r) for _, a, b, r in LEGS]
                       + [('ELLIPSOID', c, PAW_HALF, rot(0, 0)) for _, c in PAWS])
    parts = [S.evaluated_copy(o, o.name + '_mesh') for o in (body, legs)]
    for o in (body, legs):
        bpy.data.objects.remove(o, do_unlink=True)
    S.TAIL, S.TAIL_R = TAIL, TAIL_R
    extra = [ear_mesh(base, s) for _, base, s in EARS] + [S.tail_mesh(), collar_mesh()]
    S.select_only(*parts, *extra, active=parts[0])
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts + extra):
        bpy.ops.object.join()
    raw = parts[0]
    m = raw.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.0028
    s = raw.modifiers.new('smooth', 'SMOOTH')
    s.factor, s.iterations = 0.6, 6
    hi = S.evaluated_copy(raw, 'Ginger_hi')
    bpy.data.objects.remove(raw, do_unlink=True)
    return hi


# ------------------------------------------------------------------ the markings
def ell(P, c, h):
    return np.sqrt((((P - np.asarray(c)) / np.asarray(h)) ** 2).sum(axis=1))


def to_ears(P):
    """Per vertex: (height up the nearer ear, distance from its axis, how much it faces forward), or far away."""
    best = None
    for _, base, s in EARS:
        side, up, fwd = (np.asarray(a) for a in ear_axes(s))
        rel = P - np.asarray(base)
        h = rel @ up
        lat = np.abs(rel @ side)
        cur = np.stack([h, lat, rel @ fwd], axis=1)
        if best is None:
            best = cur
        else:
            nearer = np.abs(P[:, 1] - base.y) < np.abs(P[:, 1] - EARS[0][1].y)
            best[nearer] = cur[nearer]
    return best


def markings(P, N):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    C = np.tile(GINGER, (len(P), 1))
    # a little lighter on the cheeks and the lower flanks
    cheeks = np.minimum(ell(P, BODY[5][1], BODY[5][2]), ell(P, BODY[6][1], BODY[6][2]))
    light = np.maximum(smooth(1.25, 0.9, cheeks),
                       smooth(0.245, 0.185, z) * smooth(0.0, 0.4, np.abs(N[:, 1])) * (x > -0.24) * (x < 0.16))
    C += (GINGER_LIGHT - GINGER) * light[:, None]

    # mackerel stripes: a dark line down the spine, and wavy stripes from it down the flanks, narrowing to points
    trunk = (x > -0.235) & (x < 0.125) & (z > 0.19) & (z < 0.37)
    C[trunk & (np.abs(y) < 0.013 + 0.004 * np.sin(x * 60)) & (N[:, 2] > 0.8)] = STRIPE
    band = np.cos((x + 0.02 + 0.010 * np.sin(z * 34) + 0.006 * np.sin(np.abs(y) * 50)) * math.tau / 0.075)
    narrowing = 0.30 + 0.62 * smooth(0.32, 0.205, z)
    C[trunk & (band > narrowing) & (N[:, 2] > -0.2)] = STRIPE
    # the tail's rings, and its white tip
    tail = (x < -0.215) & (z > 0.285)
    C[tail & (np.cos((z - 0.345) * math.tau / 0.068) > 0.3) & (z < 0.565)] = STRIPE
    C[tail & (z > 0.598)] = WHITE
    # three stripes on the forehead, the middle one longest, tapering down towards the eyes
    rel = (P - np.asarray(HEAD_C)) / np.asarray(HEAD_HALF)
    brow = (rel[:, 0] > 0.15) & (rel[:, 2] < 0.98) & (N[:, 0] > -0.1)
    for k, bottom in ((-1, 0.62), (0, 0.50), (1, 0.62)):
        width = 0.0115 * smooth(bottom - 0.02, bottom + 0.22, rel[:, 2])
        C[brow & (rel[:, 2] > bottom) & (np.abs(y - k * 0.034 * (1 + 0.25 * (rel[:, 2] - 0.6))) < width)] = STRIPE

    # white: the muzzle and chin, the bib, the belly, the socks
    muzzle = ell(P, (0.292, 0.0, 0.388), (0.064, 0.082, 0.043)) < 1.0
    bib = (x > 0.10) & (z < 0.345) & (z > 0.165) & (np.abs(y) < 0.085 - (0.345 - z) * 0.05) & (N[:, 0] > -0.15)
    belly = (N[:, 2] < -0.3) & (z < 0.20) & (x > -0.19) & (x < 0.13) & (np.abs(y) < 0.06)
    socks = z < 0.075
    C[muzzle | bib | belly | socks] = WHITE
    # pink: the nose and the insides of the ears
    C[ell(P, NOSE_AT, (0.016, 0.021, 0.013)) < 1] = NOSE
    E = to_ears(P)
    taper = np.clip(1 - E[:, 0] / EAR_H, 0, 1) ** 0.85
    inner = (E[:, 0] > 0.012) & (E[:, 1] < EAR_W * 0.66 * taper) & (E[:, 2] > 0.0) & (E[:, 0] < EAR_H * 0.82)
    C[inner] = EAR_PINK
    # the collar and its bell
    rel = P - np.asarray(COLLAR_C)
    along = rel @ np.asarray(COLLAR_AXIS)
    radial = np.linalg.norm(rel - np.outer(along, np.asarray(COLLAR_AXIS)), axis=1)
    C[(np.abs(along) < COLLAR_T * 1.9) & (radial > COLLAR_R - 0.012) & (radial < COLLAR_R + 0.03)] = COLLAR
    C[np.linalg.norm(P - np.asarray(BELL_C), axis=1) < 0.026] = BELL
    return C


def paint(hi):
    me = hi.data
    n = len(me.vertices)
    P = np.empty(n * 3)
    me.vertices.foreach_get('co', P)
    N = np.empty(n * 3)
    me.vertices.foreach_get('normal', N)
    C = markings(P.reshape(-1, 3), N.reshape(-1, 3))
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    attr.data.foreach_set('color', np.hstack([C, np.ones((n, 1))]).ravel())


def paint_eye(img):
    """The eye, painted into its corner of the texture: green, a darker rim, a big round pupil, two highlights."""
    W = H = S.TEX
    px = np.array(img.pixels[:]).reshape(H, W, 4)
    u0, v0, u1, v1 = S.EYE_PATCH
    x0, x1, y0, y1 = int(u0 * W), int(u1 * W), int(v0 * H), int(v1 * H)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    s = (xx + 0.5 - x0) / (x1 - x0) * 2 - 1
    t = (yy + 0.5 - y0) / (y1 - y0) * 2 - 1
    r = np.hypot(s, t)
    c = np.zeros(s.shape + (3,))
    c[:] = PUPIL
    iris = r < 0.9
    c[iris] = IRIS_RIM + (IRIS - IRIS_RIM) * np.clip(1.3 - r[iris] * 1.15, 0, 1)[:, None] ** 0.6
    c[iris] *= (1 - 0.22 * np.clip(t[iris] - 0.4, 0, 1) / 0.6)[:, None]
    c[(s / 0.5) ** 2 + ((t + 0.04) / 0.56) ** 2 < 1] = PUPIL
    hl = ((s + 0.26) ** 2 + (t - 0.30) ** 2 < 0.055) | ((s - 0.24) ** 2 + (t + 0.30) ** 2 < 0.014)
    c[hl] = srgb('#fffdf6')
    px[y0:y1, x0:x1, :3] = c
    px[y0:y1, x0:x1, 3] = 1
    img.pixels[:] = px.ravel()


def fit_eyes(hi):
    """Put each eye on the skin: cast in from outside along its direction from the head's centre."""
    tree = BVHTree.FromObject(hi, bpy.context.evaluated_depsgraph_get())
    S.HEAD_R = Matrix.Identity(3)
    S.EYE_SIZE = EYE_SIZE
    S.EYES = []
    for side, c, s in EYES:
        d = (c - HEAD_C).normalized()
        hit, n, _, _ = tree.ray_cast(HEAD_C + d * 0.3, -d, 0.35)
        if hit is None:
            raise ValueError(f'Could not place eye.{side} on the head')
        S.EYES.append((side, hit - n * 0.002, s))
        S.EYE_FWD[side] = n.normalized()
        print('eye', side, tuple(round(v, 4) for v in hit))
    return tree


# ------------------------------------------------------------------ 3. the rig
def bone_list():
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.06), None, False),
        ('hips', (H0[0], 0, H0[1]), (S0[0], 0, S0[1]), 'root', False),
        ('spine', (S0[0], 0, S0[1]), (C0[0], 0, C0[1]), 'hips', True),
        ('chest', (C0[0], 0, C0[1]), (0.14, 0, 0.315), 'spine', True),
        ('neck', (0.14, 0, 0.315), (0.18, 0, 0.385), 'chest', True),
        ('head', (0.18, 0, 0.385), (0.335, 0, 0.415), 'neck', True),
    ]
    for L in LEG2D.values():
        upper, lower, paw = L['bones']
        for side, s in (('L', 1), ('R', -1)):
            p = {k: (L[k][0], L['y'] * s, L[k][1]) for k in ('top', 'mid', 'ankle', 'toe')}
            bones += [(f'{upper}.{side}', p['top'], p['mid'], L['parent'], False),
                      (f'{lower}.{side}', p['mid'], p['ankle'], f'{upper}.{side}', True),
                      (f'{paw}.{side}', p['ankle'], p['toe'], f'{lower}.{side}', True)]
    bones += [(f'tail{i}', TAIL[i], TAIL[i + 1], 'hips' if i == 0 else f'tail{i - 1}', i > 0) for i in range(len(TAIL) - 1)]
    for side, base, s in EARS:
        _, up, _ = ear_axes(s)
        bones.append((f'ear.{side}', tuple(base - up * 0.004), tuple(base + up * 0.09), 'head', False))
    for side, c, s in S.EYES:
        bones.append((f'eye.{side}', tuple(c), tuple(c + S.EYE_FWD[side] * 0.02), 'head', False))
    return bones


def build_rig():
    arm = bpy.data.armatures.new('GingerRig')
    ob = S.link(bpy.data.objects.new('Ginger', arm))
    S.select_only(ob)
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
        for side in 'LR':
            eb[f'eye.{side}'].align_roll(Vector((0, 0, 1)))
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


def seg_dist(P, a, b):
    a, b = np.asarray(a), np.asarray(b)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * d), axis=1)


def leg_weights(P):
    """Below the trunk, each leg's skin follows only its own three bones, by distance, blended at the joints.
    Returns (how much of each vertex is leg, 0..1; per vertex a dict of leg bone weights)."""
    n = len(P)
    legness = np.zeros(n)
    weights = [dict() for _ in range(n)]
    x, y, z = P.T
    for k, L in LEG2D.items():
        upper, lower, paw = L['bones']
        centre = (L['top'][0] + L['toe'][0]) / 2
        for side, sgn in (('L', 1), ('R', -1)):
            pts = {name: (L[name][0], L['y'] * sgn, L[name][1]) for name in ('top', 'mid', 'ankle', 'toe')}
            mine = ((x > -0.005) == (k == 'f')) & ((y > 0) == (sgn > 0))
            amount = (smooth(L['top'][1] - 0.02, L['top'][1] - 0.085, z) * smooth(0.10, 0.08, np.abs(x - centre))
                      * smooth(0.08, 0.06, np.abs(y - L['y'] * sgn)) * mine)
            d = np.stack([seg_dist(P, pts['top'], pts['mid']), seg_dist(P, pts['mid'], pts['ankle']),
                          seg_dist(P, pts['ankle'], pts['toe'])], axis=1)
            w = 1 / (d + 0.004) ** 6
            w /= w.sum(axis=1, keepdims=True)
            for i in np.nonzero(amount > legness)[0]:
                legness[i] = amount[i]
                weights[i] = {f'{upper}.{side}': w[i, 0], f'{lower}.{side}': w[i, 1], f'{paw}.{side}': w[i, 2]}
    return legness, weights


def refine_skin(rig, body):
    """Heat weights for the trunk, with no pull from the other side's legs or the other pair; distance weights for
    the legs; the skull, muzzle and cheeks ride the head rigidly; the ears ride their own bones. At most 4 influences."""
    P = np.array([tuple(v.co) for v in body.data.vertices])
    x, y, z = P.T
    skull = smooth(0.35, 0.393, z) * smooth(0.115, 0.165, x)
    E = to_ears(P)
    ear = smooth(-0.002, 0.016, E[:, 0]) * (1 - smooth(EAR_W * 0.9, EAR_W * 1.25, E[:, 1]))
    legness, legw = leg_weights(P)
    leg_bones = {f'{b}.{s}': (k, s) for k, L in LEG2D.items() for b in L['bones'] for s in 'LR'}
    groups = {b.name: body.vertex_groups.get(b.name) or body.vertex_groups.new(name=b.name)
              for b in rig.data.bones if b.use_deform and not b.name.startswith('eye.')}
    names = {g.index: n for n, g in groups.items()}
    for v in body.data.vertices:
        i = v.index
        side, kind = ('L' if y[i] > 0 else 'R'), ('f' if x[i] > -0.005 else 'h')

        def allowed(name):
            return not name.startswith('ear.') and (name not in leg_bones or leg_bones[name] == (kind, side))
        base = {names[g.group]: g.weight for g in v.groups if g.group in names and g.weight > 0 and allowed(names[g.group])}
        if not base:
            def distance(b):
                span = b.tail_local - b.head_local
                t = max(0, min(1, (v.co - b.head_local).dot(span) / span.length_squared))
                return (v.co - b.head_local - t * span).length_squared
            base = {min((b for b in rig.data.bones if b.name in groups and allowed(b.name)), key=distance).name: 1.0}
        total = sum(base.values())
        w = {n: wt / total * (1 - legness[i]) for n, wt in base.items()}
        for n, wt in legw[i].items():
            w[n] = w.get(n, 0) + wt * legness[i]
        w = {n: wt * (1 - skull[i]) for n, wt in w.items()}
        w['head'] = w.get('head', 0) + skull[i]
        e = w['head'] * ear[i]
        if e > 0:
            w['head'] -= e
            w['ear.L' if y[i] > 0 else 'ear.R'] = e
        strongest = [(n, wt) for n, wt in sorted(w.items(), key=lambda kv: kv[1], reverse=True)[:4] if wt > 0.01]
        total = sum(wt for _, wt in strongest)
        for n in list(groups):
            groups[n].remove([i])
        for n, wt in strongest:
            groups[n].add([i], wt / total, 'REPLACE')


def bind(rig, body, eyes):
    """Heat weights on the body, refined, then the lens meshes joined with their rigid eye weights."""
    separate = ('eye.L', 'eye.R', 'ear.L', 'ear.R')
    for name in separate:
        rig.data.bones[name].use_deform = False
    S.select_only(body, rig, active=rig)
    with bpy.context.temp_override(active_object=rig, object=rig, selected_objects=[body, rig],
                                   selected_editable_objects=[body, rig]):
        r = bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for name in separate:
        rig.data.bones[name].use_deform = True
    print('bind', body.name, r, len(body.vertex_groups), 'groups')
    refine_skin(rig, body)
    copies = [S.link(bpy.data.objects.new(e.name + '_c', e.data.copy())) for e in eyes]
    for c, e in zip(copies, eyes):
        c.vertex_groups.new(name=e.name).add(list(range(len(c.data.vertices))), 1.0, 'REPLACE')
    S.select_only(body, *copies, active=body)
    with bpy.context.temp_override(active_object=body, object=body, selected_editable_objects=[body, *copies]):
        bpy.ops.object.join()
    S.select_only(body)
    with bpy.context.temp_override(active_object=body, object=body, selected_objects=[body], selected_editable_objects=[body]):
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    if not any(m.type == 'ARMATURE' for m in body.modifiers):
        body.modifiers.new('rig', 'ARMATURE').object = rig
    for m in body.modifiers:
        if m.type == 'ARMATURE':
            m.object = rig
    body.parent = rig
    names = {g.index: g.name for g in body.vertex_groups}
    if any(n not in rig.data.bones for n in names.values()):
        raise ValueError(f'{body.name}: found an unbound vertex group')
    for v in body.data.vertices:
        ws = [g.weight for g in v.groups if g.weight > 0]
        if not ws or len(ws) > 4 or abs(sum(ws) - 1) > 1e-4:
            raise ValueError(f'{body.name}: invalid weights on vertex {v.index}')


# ------------------------------------------------------------------ 4. the clips
Y, Xa, Z = (0, 1, 0), (1, 0, 0), (0, 0, 1)
SHUT = (1, 1, 0.08)
GROUND_ANKLE = LEG2D['f']['ankle'][1]       # an ankle's height when its paw is flat on the ground


def pose(rig, **kw):
    """rot_<bone>=[(armature axis, deg)...], loc_<bone>=(x, y, z) in armature space, scale_<bone>=(x, y, z).
    Bones not given rest. '_L'/'_R' in a name stand for '.L'/'.R'."""
    out = {pb.name: [Quaternion(), Vector(), (1, 1, 1)] for pb in rig.pose.bones}
    for k, v in kw.items():
        kind, name = k.split('_', 1)
        name = name.replace('_L', '.L').replace('_R', '.R')
        if kind == 'rot':
            out[name][0] = S.q(rig, name, *v)
        elif kind == 'loc':
            out[name][1] = rig.data.bones[name].matrix_local.to_3x3().inverted() @ Vector(v)
        else:
            out[name][2] = v
    return out


def lerp(a, b, t):
    return {k: [a[k][0].slerp(b[k][0], t), a[k][1].lerp(b[k][1], t), tuple(x + (y - x) * t for x, y in zip(a[k][2], b[k][2]))]
            for k in a}


MOVES = {'hips'}             # the only bone that is ever moved; the eyes are the only ones scaled (a blink)


def key(rig, frame, p):
    """Keys each bone's turn; only the hips' offset and the eyes' scale, so the file carries no empty channels."""
    for name, (r, loc, sc) in p.items():
        pb = rig.pose.bones[name]
        pb.rotation_quaternion = r
        pb.keyframe_insert('rotation_quaternion', frame=frame, group=name)
        if name in MOVES:
            pb.location = loc
            pb.keyframe_insert('location', frame=frame, group=name)
        if name.startswith('eye.'):
            pb.scale = sc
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


# The legs are posed in the side view (x forward, z up): each ankle goes where it is asked, the two leg bones bend
# to reach it (the front elbow back, the hind knee forward), and the paw is turned to the angle asked of it. So a
# planted paw stays put while the body passes over it.
def angle(v):
    """The turn about +Y, in degrees, that takes 'straight down' to the direction v."""
    return math.degrees(math.atan2(-v[0], -v[1]))


def turn(p, about, deg):
    a = math.radians(deg)
    dx, dz = p[0] - about[0], p[1] - about[1]
    return (about[0] + dx * math.cos(a) + dz * math.sin(a), about[1] - dx * math.sin(a) + dz * math.cos(a))


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def reach_leg(J, T, a, b, bend):
    """Two-bone reach from the joint J towards the ankle target T: (the middle joint, where the ankle gets to)."""
    d = sub(T, J)
    full = math.hypot(*d)
    u = (d[0] / full, d[1] / full)
    D = min(max(full, abs(a - b) + 1e-4), a + b - 1e-4)
    along = (a * a - b * b + D * D) / (2 * D)
    h = math.sqrt(max(0.0, a * a - along * along)) * bend
    E = (J[0] + u[0] * along - u[1] * h, J[1] + u[1] * along + u[0] * h)
    return E, (J[0] + u[0] * D, J[1] + u[1] * D), full - D


SHORT = []      # (clip, frame, leg, metres short) whenever an ankle could not reach its target


def body_pose(rig, hips=0.0, spine=0.0, chest=0.0, lift=0.0, fwd=0.0, feet=None, where='', **extra):
    """A whole pose. The trunk pitches about +Y (degrees; positive tips the front down) at the hips, spine and chest,
    and moves by (fwd, lift); feet maps legs ('fL', 'hR'...) to (ankle x, ankle z, paw turn) in the cat's ground
    frame, the paw turn positive curling the toes down and back. Anything else goes to pose(); rot_hips, rot_spine
    and rot_chest given there are applied before the pitch."""
    def hips_m(p):
        q_ = turn(p, H0, hips)
        return (q_[0] + fwd, q_[1] + lift)

    def chest_m(p):
        return hips_m(turn(turn(p, C0, chest), S0, spine))

    kw = dict(extra)
    for bone, deg in (('hips', hips), ('spine', spine), ('chest', chest)):
        kw[f'rot_{bone}'] = kw.get(f'rot_{bone}', []) + [(Y, deg)]
    kw['loc_hips'] = (fwd, 0, lift)
    for leg, (x, z, psi) in (feet or {}).items():
        L = LEG2D[leg[0]]
        parent = hips + spine + chest if leg[0] == 'f' else hips
        J = (chest_m if leg[0] == 'f' else hips_m)(L['top'])
        a, b = math.dist(L['top'], L['mid']), math.dist(L['mid'], L['ankle'])
        E, T, short = reach_leg(J, (x, z), a, b, L['bend'])
        if short > 0.004:
            SHORT.append((where, leg, round(short, 3)))
        up = angle(sub(E, J)) - angle(sub(L['mid'], L['top'])) - parent
        low = angle(sub(T, E)) - angle(sub(L['ankle'], L['mid'])) - parent - up
        upper, lower, paw = L['bones']
        kw[f'rot_{upper}_{leg[1]}'] = [(Y, up)]
        kw[f'rot_{lower}_{leg[1]}'] = [(Y, low)]
        kw[f'rot_{paw}_{leg[1]}'] = [(Y, psi - parent - up - low)]
    return pose(rig, **kw)


def home(leg, dx=0.0, dz=0.0, psi=0.0):
    """A leg's ankle at its standing place, moved by (dx, dz)."""
    x, z = LEG2D[leg[0]]['ankle']
    return (x + dx, z + dz, psi)


STAND = {leg: home(leg) for leg in ('fL', 'fR', 'hL', 'hR')}


def level(hips=0.0, spine=0.0, chest=0.0, nod=0.0):
    """Neck and head turns that keep the head level whatever the trunk does, plus a nod (positive looks down)."""
    trunk = hips + spine + chest
    return dict(rot_neck=[(Y, -0.6 * trunk + 0.4 * nod)], rot_head=[(Y, -0.4 * trunk + 0.6 * nod)])


def tail(pitch=(), yaw=()):
    """Per tail bone: a pitch about +Y (positive tips it forward) and a yaw about +Z (positive swings it left)."""
    out = {}
    for i in range(6):
        turns = []
        if i < len(pitch) and pitch[i]:
            turns.append((Y, pitch[i]))
        if i < len(yaw) and yaw[i]:
            turns.append((Z, yaw[i]))
        if turns:
            out[f'rot_tail{i}'] = turns
    return out


def tail_along(rig, hips, directions):
    """Turns that lay the tail bones along the given directions (armature space), with the hips pitched `hips`."""
    acc = Quaternion(Vector(Y), math.radians(hips))
    out = {}
    for i, want in enumerate(directions):
        rest = (Vector(TAIL[i + 1]) - Vector(TAIL[i])).normalized()
        delta = (acc @ rest).rotation_difference(Vector(want).normalized())
        turn_ = acc.inverted() @ delta @ acc
        out[f'rot_tail{i}'] = [(tuple(turn_.axis), math.degrees(turn_.angle))]
        acc = delta @ acc
    return out


def gait(rig, name, frames, phases, duty, reach, lift, swing_curl, body):
    """A looping gait, in place. phases: leg -> when (0..1) its paw lands; duty: the share of the loop each paw is
    down; reach: how far ahead of its standing place a paw lands (and behind, when it lifts). body(t) gives the
    trunk and everything else. Returns the keys, and the stride: metres of ground per loop."""
    def at(t):
        feet = {}
        for leg, landing in phases.items():
            x0, z0 = LEG2D[leg[0]]['top'][0], GROUND_ANKLE
            ph = (t - landing) % 1
            if ph < duty:
                feet[leg] = (x0 + reach * (1 - 2 * ph / duty), z0, 0.0)
            else:
                u = (ph - duty) / (1 - duty)
                feet[leg] = (x0 - reach + 2 * reach * (0.5 - 0.5 * math.cos(math.pi * u)),
                             z0 + lift * math.sin(math.pi * u) ** 0.7, swing_curl[leg[0]] * math.sin(math.pi * u))
        return body_pose(rig, feet=feet, where=f'{name}@{t:.2f}', **body(t))
    keys = [(f + 1, at(f / frames)) for f in range(frames)] + [(frames + 1, at(0.0))]
    return keys, 2 * reach / duty


def posed_point(rig, p, bone, rest_point):
    """Where a point riding `bone` ends up (armature space) in the pose p."""
    for name, (r, loc, sc) in p.items():
        pb = rig.pose.bones[name]
        pb.rotation_quaternion, pb.location, pb.scale = r, loc, sc
    bpy.context.view_layer.update()
    m = rig.pose.bones[bone].matrix @ rig.data.bones[bone].matrix_local.inverted()
    out = m @ Vector(rest_point)
    for pb in rig.pose.bones:
        pb.rotation_quaternion, pb.location, pb.scale = Quaternion(), Vector(), (1, 1, 1)
    return out


def clips(rig):
    B = lambda where, **kw: body_pose(rig, where=where, **kw)

    # idle_loop (4 s): two slow breaths, the tail swaying, a slow blink, a look to the side, the right ear flicks
    def idle(t):
        breath = 0.5 - 0.5 * math.cos(math.tau * 2 * t)
        look = math.sin(math.tau * t) * 7
        kw = dict(spine=-1.0 * breath, chest=0.8 * breath, feet=STAND, **level(-1.0 * breath, 0.8 * breath),
                  **tail(pitch=[2 * breath, 0, 0, 0, 0, 0], yaw=[7 * math.sin(math.tau * (t - i * 0.05)) for i in range(6)]))
        kw['rot_head'] = kw['rot_head'] + [(Z, look)]
        blink = max(0.0, 1 - abs(t - 0.42) / 0.03)
        if blink:
            kw['scale_eye_L'] = kw['scale_eye_R'] = (1, 1, 1 - 0.92 * blink)
        flick = max(0.0, 1 - abs(t - 0.72) / 0.025)
        if flick:
            kw['rot_ear_R'] = [(Xa, 22 * flick), (Y, -10 * flick)]
        return B(f'idle@{t:.2f}', **kw)
    clip(rig, 'idle_loop', [(f + 1, idle(f / 120)) for f in range(0, 120, 3)] + [(121, idle(0))])

    # walk_loop (0.67 s at 1x): a bouncy trot, diagonal pairs together, a little float between them; the head stays
    # level and the tail rides up behind
    def trot_body(t):
        w = math.tau * t
        bounce = 0.009 * math.cos(2 * w - math.tau * 2 * 0.41)
        return dict(lift=-0.030 + bounce, rot_hips=[(Xa, 2.5 * math.sin(w))], rot_chest=[(Xa, -2.5 * math.sin(w))],
                    **level(), **tail(pitch=[-6, 0, 0, 3, 3, 2], yaw=[6 * math.sin(w - i * 0.7) for i in range(6)]))
    keys, walk_stride = gait(rig, 'walk', 20, {'hL': 0.0, 'fR': 0.03, 'hR': 0.5, 'fL': 0.53}, 0.30, 0.10, 0.055,
                             {'f': 55, 'h': 35}, trot_body)
    clip(rig, 'walk_loop', keys)

    # run_loop (0.8 s at 1x): a rotary gallop, the back gathering and stretching, ears back, the tail streaming out
    def gallop_body(t):
        flex = math.cos(math.tau * (t - 0.93))
        hips, spine, chest = -6 * flex, 7 * flex, 4 * flex
        return dict(hips=hips, spine=spine, chest=chest, lift=-0.04 + 0.012 * math.cos(math.tau * (t - 0.9)),
                    **level(hips, spine, chest, nod=6), rot_ear_L=[(Y, -20)], rot_ear_R=[(Y, -20)],
                    **tail(pitch=[-42 + 6 * flex, -10, -4 * flex, 4, 6, 6], yaw=[4 * math.sin(math.tau * t - i * 0.5) for i in range(6)]))
    keys, run_stride = gait(rig, 'run', 24, {'hL': 0.0, 'hR': 0.1, 'fR': 0.45, 'fL': 0.55}, 0.20, 0.11, 0.07,
                            {'f': 70, 'h': 45}, gallop_body)
    clip(rig, 'run_loop', keys)

    # hop (0.57 s, the time a hop is in the air): push off, tuck, reach down for the landing
    push = B('hop push', hips=-12, chest=4, lift=0.0, feet={'fL': home('fL', 0.05, 0.07, 45), 'fR': home('fR', 0.05, 0.07, 45),
                                                         'hL': home('hL', -0.09, -0.03, 30), 'hR': home('hR', -0.09, -0.03, 30)},
             **level(-12, 0, 4), rot_ear_L=[(Y, -12)], rot_ear_R=[(Y, -12)], **tail(pitch=[-30, -8, 0, 4, 6, 6]))
    tuck = B('hop tuck', hips=-4, feet={'fL': home('fL', 0.03, 0.11, 70), 'fR': home('fR', 0.03, 0.11, 70),
                                        'hL': home('hL', 0.04, 0.10, 40), 'hR': home('hR', 0.04, 0.10, 40)},
             **level(-4), rot_ear_L=[(Y, -8)], rot_ear_R=[(Y, -8)], **tail(pitch=[-14, 0, 4, 6, 6, 4]))
    reach_down = B('hop reach', hips=3, feet={'fL': home('fL', 0.05, 0.02, 10), 'fR': home('fR', 0.05, 0.02, 10),
                                              'hL': home('hL', -0.01, 0.04, 20), 'hR': home('hR', -0.01, 0.04, 20)},
                   **level(3), **tail(pitch=[-4, 4, 6, 6, 4, 2]))
    stand = B('stand', feet=STAND)
    clip(rig, 'hop', [(1, stand), (4, push), (9, tuck), (14, reach_down), (18, reach_down)])

    # fall_loop (1 s): the legs reach down and paddle a little, ears back, the tail up as a rudder
    def fall(t):
        w = math.tau * t
        return B(f'fall@{t:.2f}', hips=-5, feet={
            'fL': home('fL', 0.07 + 0.02 * math.sin(w), 0.05, 15), 'fR': home('fR', 0.07 - 0.02 * math.sin(w), 0.05, 15),
            'hL': home('hL', 0.02 - 0.02 * math.sin(w), 0.04, 15), 'hR': home('hR', 0.02 + 0.02 * math.sin(w), 0.04, 15)},
            **level(-5, nod=4), rot_ear_L=[(Y, -16), (Xa, 8)], rot_ear_R=[(Y, -16), (Xa, -8)],
            **tail(pitch=[8, 4, 0, 0, 0, 0], yaw=[10 * math.sin(w - i * 0.8) for i in range(6)]))
    clip(rig, 'fall_loop', [(f + 1, fall(f / 30)) for f in range(0, 30, 2)] + [(31, fall(0))])

    # land (0.43 s): from the fall into a squash on spread paws, and up again
    squash = B('land squash', hips=4, lift=-0.06, feet={'fL': home('fL', 0.02), 'fR': home('fR', 0.02),
                                                         'hL': home('hL', -0.02), 'hR': home('hR', -0.02)},
               **level(4, nod=10), rot_ear_L=[(Y, -10)], rot_ear_R=[(Y, -10)], **tail(pitch=[10, 6, 4, 0, 0, 0]))
    clip(rig, 'land', [(1, fall(0)), (4, squash), (8, lerp(squash, stand, 0.6)), (14, stand)])

    # sit (1 s): the haunches go down, the chest comes up on straight front legs, the tail curls round the paws
    SIT = dict(hips=-34, spine=6, chest=4, lift=-0.15, fwd=-0.02)
    trunk = (SIT['hips'], SIT['spine'], SIT['chest'])
    sit_feet = {'fL': home('fL', -0.03), 'fR': home('fR', -0.03), 'hL': home('hL', 0.06), 'hR': home('hR', 0.06)}
    # the tail down to the ground behind, then round the right side towards the paws
    sit_tail = tail_along(rig, SIT['hips'], [(-0.5, 0, -0.87), (-0.95, -0.25, -0.15), (-0.45, -0.88, 0), (0.35, -0.94, 0),
                                             (0.88, -0.45, 0.02), (0.98, 0.1, 0.06)])

    def seated_kw(where, **more):
        kw = dict(SIT, feet=dict(sit_feet), **level(*trunk), **sit_tail)
        kw.update(more)
        return B(where, **kw)
    seated = seated_kw('seated')
    clip(rig, 'sit', [(1, stand), (10, lerp(stand, seated, 0.35)), (20, lerp(stand, seated, 0.85)), (26, seated), (31, seated)])

    # groom_loop (3 s, sitting): the right paw comes up to the mouth, a few licks, a wash over the face, and down
    def head_pose(nod, turn_, roll):
        lv = level(*trunk, nod=nod)
        lv['rot_head'] = lv['rot_head'] + [(Z, turn_), (Xa, roll)]
        return lv
    mouth = posed_point(rig, seated_kw('mouth', **head_pose(16, -10, 4)), 'head', (0.315, 0.0, 0.372))
    print('seated mouth', tuple(round(c, 3) for c in mouth))

    def paw_up(nod, turn_, roll, eyes=1.0, at=(-0.025, -0.05), curl=-45):
        more = dict(head_pose(nod, turn_, roll))
        more['feet'] = dict(sit_feet, fR=(mouth.x + at[0], mouth.z + at[1], curl))
        if eyes < 1:
            more['scale_eye_L'] = more['scale_eye_R'] = (1, 1, eyes)
        return seated_kw(f'groom {nod} {turn_}', **more)
    lick_a, lick_b = paw_up(16, -10, 4), paw_up(24, -10, 4, eyes=0.5, at=(-0.03, -0.04))
    wash_a, wash_b = paw_up(-4, -18, 16, eyes=0.08, at=(-0.005, 0.0), curl=-70), paw_up(8, -6, 6, eyes=0.08, at=(-0.02, -0.04))
    groom = [(1, seated), (12, lick_a)]
    f = 12
    for _ in range(4):
        groom += [(f + 4, lick_b), (f + 8, lick_a)]
        f += 8
    for _ in range(2):
        groom += [(f + 8, wash_a), (f + 16, wash_b)]
        f += 16
    groom += [(80, lerp(lick_a, seated, 0.6)), (91, seated)]
    clip(rig, 'groom_loop', groom)

    rig['walk_stride'] = round(walk_stride, 4)
    rig['run_stride'] = round(run_stride, 4)
    print('strides: walk', rig['walk_stride'], 'm per loop of 20 frames; run', rig['run_stride'], 'm per loop of 24')
    short = sorted(SHORT, key=lambda s: -s[2])
    print('ankles short of their targets:', len(short), short[:12])


# ------------------------------------------------------------------ review renders
SHOTS = [('idle_loop', (1, 40, 52, 88)), ('walk_loop', (1, 4, 7, 11, 14, 17)), ('run_loop', (1, 5, 9, 13, 17, 21)),
         ('hop', (1, 4, 9, 14)), ('fall_loop', (1, 8, 16, 23)), ('land', (1, 4, 8, 14)), ('sit', (1, 10, 20, 31)),
         ('groom_loop', (1, 12, 16, 50, 58, 91))]


def review(rig, meshes):
    os.makedirs(OUT_DIR, exist_ok=True)
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.55, depth=0.02, location=(0, 0, -0.01))
    ground = bpy.context.active_object
    m = bpy.data.materials.new('ground')
    m.diffuse_color = (0.55, 0.72, 0.48, 1)
    ground.data.materials.append(m)
    try:
        sc.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as e:
        print(e)
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE'
    sh.show_shadows = True
    sh.show_cavity = False
    sc.render.resolution_x, sc.render.resolution_y = 640, 640
    sc.world = sc.world or bpy.data.worlds.new('w')
    cam = S.link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.lens = 60
    sc.camera = cam
    shots = []

    def shoot(path, az, el, target, dist):
        a, e = math.radians(az), math.radians(el)
        cam.location = target + dist * Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        shots.append(path)

    acts = {a.name: a for a in bpy.data.actions}
    rig.animation_data.action = acts['idle_loop']
    sc.frame_set(1)
    body = Vector((0.0, 0, 0.29))
    for name, az in (('front', 0), ('three-quarter', 35), ('side', 90), ('back-three-quarter', 145), ('back', 180)):
        shoot(os.path.join(OUT_DIR, f'turn-{name}.png'), az, 14, body, 1.55)
    shoot(os.path.join(OUT_DIR, 'face.png'), 20, 8, Vector((0.25, 0, 0.445)), 0.62)
    for name, frames in SHOTS:
        rig.animation_data.action = acts[name]
        for f in frames:
            sc.frame_set(f)
            shoot(os.path.join(OUT_DIR, f'clip-{name}-{f:03d}.png'), 80, 10, body, 1.6)
    rig.animation_data.action = None
    bpy.data.objects.remove(ground, do_unlink=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    return shots


# ------------------------------------------------------------------ main
def main():
    S.reset()
    bpy.context.scene.render.fps = FPS
    hi = build_skin()
    tree = fit_eyes(hi)
    paint(hi)
    print('hi', len(hi.data.vertices), 'verts', len(hi.data.polygons), 'faces', tuple(round(d, 3) for d in hi.dimensions))
    img = bpy.data.images.new('ginger_albedo', S.TEX, S.TEX, alpha=False)
    img.colorspace_settings.name = 'sRGB'
    mat = S.game_material(img)
    mat.name = 'M_Ginger'
    lod0 = S.decimated(hi, 'Ginger_LOD0', LOD0_TRIS)
    lod0.data.materials.append(mat)
    S.unwrap(lod0)
    S.bake(hi, lod0, img)
    lods = [lod0, S.decimated(lod0, 'Ginger_LOD1', LOD1_TRIS)]
    paint_eye(img)
    os.makedirs(OUT_DIR, exist_ok=True)
    img.filepath_raw = os.path.join(OUT_DIR, 'ginger_albedo.png')
    img.file_format = 'PNG'
    img.save()

    rig = build_rig()
    eyes = S.eye_meshes(tree)
    for e in eyes:
        e.data.materials.append(mat)
    bpy.data.objects.remove(hi, do_unlink=True)
    for lo in lods:
        bind(rig, lo, eyes)
    for e in eyes:
        bpy.data.objects.remove(e, do_unlink=True)
    clips(rig)
    for lo in lods:
        print(lo.name, len(lo.data.polygons), 'tris', len(lo.data.vertices), 'verts', len(lo.vertex_groups), 'groups',
              'dims', tuple(round(d, 3) for d in lo.dimensions))

    lods[1].hide_render = True
    print('renders', len(review(rig, lods)))
    lods[1].hide_render = False

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    raw = os.path.join(OUT_DIR, 'ginger_raw.glb')
    S.select_only(rig, *lods, active=rig)
    r = bpy.ops.export_scene.gltf(
        filepath=raw, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_extras=True,
        export_skins=True, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
        export_optimize_animation_size=True, export_def_bones=False, export_influence_nb=4, export_morph=False,
        export_image_format='JPEG', export_jpeg_quality=88, export_image_quality=88, export_vertex_color='NONE',
        export_tangents=False, export_reset_pose_bones=True, export_rest_position_armature=True,
        export_anim_slide_to_zero=True)
    trimmed = os.path.join(OUT_DIR, 'ginger_trimmed.glb')
    subprocess.run(['node', os.path.join(HERE, 'trim_channels.mjs'), raw, trimmed], check=True, cwd=os.path.dirname(HERE))
    subprocess.run(['npx', 'gltf-transform', 'meshopt', trimmed, OUT_GLB, '--level', 'high', '--quantize-position', '14',
                    '--quantize-texcoord', '12', '--quantize-normal', '8'], check=True, cwd=os.path.dirname(HERE))
    print('export', r, 'raw', os.path.getsize(raw), 'bytes; meshopt', os.path.getsize(OUT_GLB), 'bytes')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, 'ginger.blend'))


if __name__ == '__main__':
    main()
