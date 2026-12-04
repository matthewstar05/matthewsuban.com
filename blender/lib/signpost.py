"""The plaza's signpost (task 29): a tall carved post under a little shingled roof, a lantern on an iron arm, and a
chunky arrow board for each place, painted at its pointed end in that place's colour and lettered on both faces.
Hovering it says "the island map"; clicking opens the map (#/map).

Objects:
  Signpost        post, roof, arm, boards and lettering           hotspot map
  Signpost_Glow   the lantern's panes                             hotspot map, glow
  Lantern_signpost, the lantern's centre (night bake light + fireflies)
  View_map / Look_map, from the plaza's south side: every board shows its face, the tree and windmill behind

Everything uses fixed colours (jit=0), so the island's shared random streams aren't touched; plaza() replays the old
signpost's draws.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import layout as L
from . import terrain as T
from .lamps import IRON, pane_lantern
from .util import PAL, Builder, empty, mix, srgb

PLAZA_TOP = 0.32         # the plaza's stone disc rises this far above the ground (props.plaza)
POST_H = 3.5             # above the plaza; the old post showed 1.9 m of its 2.2
POST_R = 0.14            # octagonal, 0.28 m across
BOARD_H, BOARD_T = 0.2, 0.055
CAP = 0.095              # the lettering's cap height
INK = srgb('#4e3a2c')
WOOD = mix(PAL['wood_light'], PAL['wood'], 0.2)
SHINGLE = PAL['roof_dark']

# (word, target (x, y), the paint on its pointed end), top board first
BOARDS = [
    ('GROVE', L.TREE, PAL['pink']),
    ('WORKSHOP', L.WORKSHOP[:2], PAL['roof_teal']),
    ('COTTAGE', L.COTTAGE[:2], srgb('#f0a35e')),
    ('MAILBOX', L.MAILBOX, PAL['red']),
    ('CHESS', L.CHESS, PAL['black']),
    ('POND', L.POND[:2], PAL['blue']),
]
TOP_BOARD = 2.95         # above the plaza; each board below is BOARD_STEP lower
BOARD_STEP = 0.27
LANTERN_DIR = -45.0      # degrees: the arm reaches towards the overview camera, clear of every board


def _prism(b, parts, depth, F):
    """A flat board of polygons `parts` [(outline (u, v) counter-clockwise, colour)], `depth` thick across w, in F
    ((u, v, w) -> F @ (u, -w, v)). Neighbouring parts share an edge; only the outer rim gets side faces."""
    def at(u, v, w):
        return tuple(F @ Vector((u, -w, v)))

    edges = {}
    for poly, _ in parts:
        n = len(poly)
        for i in range(n):
            a, c = poly[i], poly[(i + 1) % n]
            k = (min(a, c), max(a, c))
            edges[k] = edges.get(k, 0) + 1
    for poly, col in parts:
        n = len(poly)
        front = [at(u, v, depth / 2) for u, v in poly]
        back = [at(u, v, -depth / 2) for u, v in reversed(poly)]
        b.mesh(front, [tuple(range(n))], col, 'M_Wood', jit=0)
        b.mesh(back, [tuple(range(n))], col, 'M_Wood', jit=0)
        for i in range(n):
            a, c = poly[i], poly[(i + 1) % n]
            if edges[(min(a, c), max(a, c))] > 1:
                continue
            b.mesh([at(*a, depth / 2), at(*a, -depth / 2), at(*c, -depth / 2), at(*c, depth / 2)], [(0, 1, 2, 3)],
                   col, 'M_Wood', jit=0)


def _word(text):
    """The word as flat triangles in its own plane (x along the line, y up, facing +z), centred, cap height CAP;
    each letter turned and lifted a touch, as if painted by hand. Returns (verts, faces, width)."""
    cu = bpy.data.curves.new('SignWord', 'FONT')
    cu.body = text
    cu.resolution_u = 2
    cu.space_character = 1.12
    ob = bpy.data.objects.new('SignWord', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    # the letters, as connected pieces in reading order
    seen, letters = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, part = [v], []
        seen.add(v)
        while stack:
            q = stack.pop()
            part.append(q)
            for e in q.link_edges:
                o = e.other_vert(q)
                if o not in seen:
                    seen.add(o)
                    stack.append(o)
        letters.append(part)
    letters.sort(key=lambda p: min(q.co.x for q in p))
    cap = max(v.co.y for v in bm.verts)          # caps only: the tallest point is the cap height
    s = CAP / cap
    for k, part in enumerate(letters):
        c = sum((q.co for q in part), Vector()) / len(part)
        turn = math.radians(((k * 37) % 7 - 3) * 0.7)
        lift = ((k * 53) % 5 - 2) * 0.0015 / s
        rot = Matrix.Rotation(turn, 3, 'Z')
        for q in part:
            q.co = c + rot @ (q.co - c) + Vector((0, lift, 0))
    xs = [v.co.x for v in bm.verts]
    x0, x1 = min(xs), max(xs)
    verts = [((v.co.x - (x0 + x1) / 2) * s, (v.co.y - cap / 2) * s, 0.0) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return verts, faces, (x1 - x0) * s


def _board(b, F, length, paint, text):
    """An arrow board in F: from inside the post out to its point at u = length; centred on v = 0."""
    hh = BOARD_H / 2
    u0, u2 = -0.05, length - 0.17          # root (hidden in the post), where the painted end starts
    u1 = u2 - 0.07                          # a painted band before the point
    body = [(u0, -hh), (u1, -hh), (u1, hh), (u0, hh)]
    end = [(u1, -hh), (u2, -hh), (length, 0.0), (u2, hh), (u1, hh)]
    _prism(b, [(body, WOOD), (end, paint)], BOARD_T, F)
    verts, faces, width = _word(text)
    room = u1 - POST_R - 0.07               # between the post and the painted band
    k = min(1.0, room / width)
    uc = POST_R + 0.035 + room / 2
    lift = 0.0015                           # proud of the face, so it never z-fights
    for side in (1, -1):
        # +w face: the word runs root -> point; on the -w face it reads the other way, as seen from that side
        vs = [(uc + side * x * k, y * k, side * (BOARD_T / 2 + lift)) for x, y, _ in verts]
        # (x, y) -> (side * u, v) keeps the winding facing +w on the front and -w on the back
        b.decal([tuple(F @ Vector((u, -w, v))) for u, v, w in vs], faces, INK, 'M_Plain')


def _post(b, M):
    rz = Matrix.Rotation(math.radians(22.5), 4, 'Z')
    b.cyl((0, 0, -0.25), POST_R, POST_R * 0.92, POST_H + 0.25, PAL['wood_dark'], 'M_Wood', seg=8, rot=rz, jit=0, mtx=M)
    # a stone footing, and carved collars: one at the foot, one under the boards, one under the roof
    b.cyl((0, 0, -0.05), 0.27, 0.24, 0.27, PAL['stone_dark'], 'M_Stone', seg=8, rot=rz, jit=0, mtx=M)
    for z, h in ((0.2, 0.12), (TOP_BOARD - (len(BOARDS) - 1) * BOARD_STEP - 0.3, 0.07), (POST_H - 0.22, 0.1)):
        b.cyl((0, 0, z), POST_R + 0.03, POST_R + 0.03, h, PAL['wood'], 'M_Wood', seg=8, rot=rz, jit=0, mtx=M)


def _roof(b, M):
    """A little gabled roof of shingles on the post's top, held by four brackets."""
    top = POST_H
    w, d, rise = 0.5, 0.42, 0.26     # half-width along the ridge, half-depth, ridge height
    b.box((0, 0, top + 0.02), (0.36, 0.36, 0.06), PAL['wood'], 'M_Wood', jit=0, mtx=M)   # sunk 1 cm onto the post
    for s in (1, -1):
        # each slope: a slab from the eave up to just past the ridge (so the two cross instead of sharing an edge),
        # then three lapped courses of shingles on it
        p0, p1 = (s * (d + 0.06), top - 0.02), (-s * 0.03, top + rise + 0.03 * rise / d)
        F = M @ Matrix.Rotation(math.radians(90), 4, 'Z')
        wide = 0.006 if s > 0 else 0.0      # the slopes cross at the ridge: keep their ends out of one plane
        b.slab(p0, p1, 2 * w + 0.12 + wide, 0.05, SHINGLE, 'M_Plain', mtx=F, jit=0)
        for k in range(3):
            # each course a little higher than the one below it, so where they lap the upper one lies on top
            t0, t1 = k / 3, min(1.0, (k + 1) / 3 + 0.06)
            lift = 0.045 + 0.012 * k
            q0 = (p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0 + lift)
            q1 = (p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1 + lift)
            # (each a centimetre narrower than the one below, so their ends never lie in one plane where they lap)
            b.slab(q0, q1, 2 * w + 0.15 - 0.01 * k + wide, 0.03, mix(SHINGLE, PAL['roof'], 0.25 * (k % 2)), 'M_Plain', mtx=F,
                   jit=0)
    # a ridge cap along the top
    b.beam((-(w + 0.08), 0, top + rise + 0.035), (w + 0.08, 0, top + rise + 0.035), 0.09, 0.06, PAL['wood_dark'],
           'M_Wood', mtx=M, jit=0)
    # the gable ends (the ridge runs along x): a board triangle under each end of it
    for s in (1, -1):
        x0, x1 = s * (w - 0.05), s * (w - 0.02)
        tri = [(-d + 0.02, top + 0.01), (d - 0.02, top + 0.01), (0.0, top + rise - 0.02)]
        vs = [(x0, y, z) for y, z in tri] + [(x1, y, z) for y, z in tri]
        b.mesh(vs, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], PAL['wood'], 'M_Wood', mtx=M,
               jit=0)
    b.cyl((0, 0, top + rise + 0.07), 0.035, 0.0, 0.12, IRON, 'M_Wood', seg=4, jit=0, mtx=M)   # a little finial
    for a in (45, 135, 225, 315):
        d2 = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
        b.beam(tuple(d2 * (POST_R - 0.02) + Vector((0, 0, top - 0.32))), tuple(d2 * 0.24 + Vector((0, 0, top - 0.01))),
               0.045, 0.05, PAL['wood_dark'], 'M_Wood', mtx=M, jit=0)


def _lantern(b, g, M):
    """An iron arm off the post towards the overview, and a lantern hanging from it. Returns its centre (M space)."""
    d = Vector((math.cos(math.radians(LANTERN_DIR)), math.sin(math.radians(LANTERN_DIR)), 0))
    z = POST_H - 0.25
    end = d * 0.8 + Vector((0, 0, z))           # just past the roof's corner, so it shows from above
    b.beam(tuple(d * 0.05 + Vector((0, 0, z))), tuple(end + d * 0.03), 0.035, 0.035, IRON, 'M_Wood', mtx=M, jit=0)
    b.beam(tuple(d * (POST_R - 0.01) + Vector((0, 0, z - 0.34))), tuple(d * 0.48 + Vector((0, 0, z))), 0.025, 0.025,
           IRON, 'M_Wood', mtx=M, jit=0)
    s = 0.85
    c = end - Vector((0, 0, 0.09 + 0.308 * s))
    b.cyl((end.x, end.y, end.z - 0.1), 0.007, 0.007, 0.1, IRON, 'M_Wood', seg=4, jit=0, mtx=M)
    pane_lantern(b, g, M, c, s, ring=False)
    return c


def signpost(coll):
    x, y, _ = L.PLAZA
    z0 = T.height(x, y) + PLAZA_TOP     # it stands on the plaza's stone disc
    M = Matrix.Translation((x, y, z0))
    b, g = Builder(), Builder()
    _post(b, M)
    _roof(b, M)
    for k, (word, (tx, ty), paint) in enumerate(BOARDS):
        a = math.atan2(ty - y, tx - x)
        F = M @ Matrix.Translation((0, 0, TOP_BOARD - k * BOARD_STEP)) @ Matrix.Rotation(a, 4, 'Z')
        _board(b, F, 1.12 if len(word) > 6 else 1.0, paint, word)
    lamp = M @ _lantern(b, g, M)
    b.build('Signpost', coll, extras={'hotspot': 'map'})
    g.build('Signpost_Glow', coll, extras={'hotspot': 'map', 'glow': 1})
    empty('Lantern_signpost', coll, tuple(lamp))
    # from the plaza's south side, a little above eye level: every board turns a face this way, with the tree and the
    # windmill behind. The site stands back a further 30% (Experience.flyTo), so the roof and lowest board both fit.
    cam = Vector((x + 0.6, y - 5.6, 0))
    cam.z = T.height(cam.x, cam.y) + 2.7
    empty('View_map', coll, tuple(cam))
    empty('Look_map', coll, (x, y, z0 + 2.5))
