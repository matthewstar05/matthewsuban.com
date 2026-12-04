"""The outdoor chess table on the back-left hill, where the picnic used to be (task 25).

A timber top with an inlaid 8 x 8 board on a stone pedestal, a tree-stump stool either side, a full set of
low-poly pieces in the starting position, and a shepherd's-hook lantern for night games.

Layout, in the table's frame (`frame(L.CHESS, HEADING)`): +x runs from the visitor's stool (white, -x) to
Matthew's (black, +x), towards the windmill across the meadow; z is up from the ground. Files run a..h from +y to -y, so
each player has a light square at their right hand.

Objects:
  Chess        table, frame, stools, lamp post        hotspot 'chess'
  Chess_Board  the 64 squares, with a high texel density in the bake so they stay crisp      hotspot 'chess'
  Chess_Glow   the lantern's panes                    hotspot 'chess', glow
  ChessPieces  the 32 pieces, on their own            hotspot 'chess'; task 41 hides it and draws live pieces.
               A higher texel density too, so each face gets its own light.
               They cast no shadow in the bake, so the board's light map is clean for pieces that move.
  Slot_chess   the board's centre on its playing surface; local +x from rank 1 to rank 8, +y from the h-file
               to the a-file; one square is SQ metres.
  Lantern_chess, View_chess / Look_chess (from the visitor's seat).

Everything is drawn with jit=0 or its own random stream, so the island's shared streams aren't touched.
"""
import math

import bmesh
from mathutils import Matrix, Vector

from .lamps import IRON, pane_lantern
from .util import PAL, Builder, empty, srgb

HEADING = -5.0           # the table's +x: Matthew's side, looking out over the meadow to the windmill
SQ = 0.052               # one square
TOP = 0.725              # the table top's surface
RIM = 0.012              # the board's frame stands this proud of the top
INLAY = 0.009            # the squares sit a little lower, inside the frame
SEAT = 0.44              # stool height
STOOL_X = 0.7            # stools either side of the table

MAPLE = srgb('#ecd3a0')
WALNUT = srgb('#8f5d3e')
FRAME = srgb('#6f4a35')
TIMBER = PAL['wood']
IVORY = srgb('#f6ead3')
EBONY = srgb('#3e3433')

# lathe profiles (radius, height) from the base up; every piece stands on the board's surface
PAWN = [(0.0135, 0.0), (0.0125, 0.007), (0.0055, 0.022), (0.0092, 0.0245)]
ROOK = [(0.0155, 0.0), (0.015, 0.006), (0.0102, 0.012), (0.0095, 0.037), (0.0135, 0.041), (0.0135, 0.05)]
KNIGHT = [(0.0155, 0.0), (0.015, 0.006), (0.0105, 0.011), (0.0095, 0.015)]
BISHOP = [(0.015, 0.0), (0.0145, 0.006), (0.0095, 0.012), (0.0058, 0.036), (0.0092, 0.039), (0.0055, 0.0415)]
QUEEN = [(0.0165, 0.0), (0.016, 0.006), (0.011, 0.013), (0.0062, 0.048), (0.0102, 0.052), (0.0075, 0.0555),
         (0.0115, 0.067)]
KING = [(0.0165, 0.0), (0.016, 0.006), (0.011, 0.013), (0.0066, 0.052), (0.0106, 0.056), (0.0078, 0.0595),
        (0.0102, 0.071), (0.0065, 0.074)]
# the knight's head in profile (forward, up), standing on its base
HORSE = [(-0.0085, 0.0), (0.0075, 0.0), (0.0095, 0.009), (0.0155, 0.017), (0.0165, 0.024), (0.0115, 0.028),
         (0.006, 0.032), (0.0035, 0.040), (-0.0005, 0.044), (-0.003, 0.036), (-0.0095, 0.026), (-0.0105, 0.012)]
BACK_RANK = 'RNBQKBNR'


def _ccw(pts):
    a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    return pts if a > 0 else pts[::-1]


def lathe(b, prof, color, M, seg=6, mat='M_Plain', base=False):
    """A surface of revolution from (r, z) rings, bottom to top, capped on top. The underside stands on the board,
    so it's left open unless `base`."""
    verts, faces = [], []
    for r, z in prof:
        verts += [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z) for k in range(seg)]
    for i in range(len(prof) - 1):
        a, c = i * seg, (i + 1) * seg
        faces += [(a + k, a + (k + 1) % seg, c + (k + 1) % seg, c + k) for k in range(seg)]
    if base:
        faces.append(tuple(range(seg))[::-1])
    faces.append(tuple(range((len(prof) - 1) * seg, len(prof) * seg)))
    return b.mesh(verts, faces, color, mat, mtx=M, jit=0)


def piece(b, kind, white, M, facing=0.0):
    """One piece standing at M's origin. `facing` turns the knight's head (degrees about z)."""
    col = IVORY if white else EBONY
    if kind == 'P':
        lathe(b, PAWN, col, M)
        b.ico(tuple(M @ Vector((0, 0, 0.0315))), 0.0085, col, sub=1, jit=0)
    elif kind == 'R':
        lathe(b, ROOK, col, M)
        for k in range(4):   # the battlements
            a = math.radians(45 + 90 * k)
            b.box((0.0105 * math.cos(a), 0.0105 * math.sin(a), 0.0525), (0.007, 0.009, 0.007), col, rot=a, jit=0, mtx=M)
    elif kind == 'N':
        lathe(b, KNIGHT, col, M)
        F = M @ Matrix.Rotation(math.radians(facing), 4, 'Z') @ Matrix.Translation((0, 0, 0.014)) \
            @ Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))) @ Matrix.Translation((0, 0, -0.0055))
        b.extrude(_ccw(HORSE), 0.011, col, frame=F, jit=0)
    elif kind == 'B':
        lathe(b, BISHOP, col, M)
        b.ico(tuple(M @ Vector((0, 0, 0.0505))), 0.0078, col, sub=1, scale=(1, 1, 1.5), jit=0)
        b.cyl((0, 0, 0.0608), 0.0026, 0.0004, 0.0065, col, seg=4, jit=0, mtx=M)   # the finial
    elif kind == 'Q':
        lathe(b, QUEEN, col, M)
        b.ico(tuple(M @ Vector((0, 0, 0.0705))), 0.0045, col, sub=1, jit=0)
    else:   # king: a cross on top, its face towards the opponent
        lathe(b, KING, col, M)
        b.box((0, 0, 0.0815), (0.004, 0.004, 0.016), col, jit=0, mtx=M)
        for s in (-1, 1):   # the arms butt against the upright rather than run through it
            b.box((0, s * 0.004, 0.0835), (0.004, 0.004, 0.004), col, jit=0, mtx=M)


def square(rank, file):
    """Centre of a square (0-based rank 1..8, file a..h) in the board's frame."""
    return Vector(((rank - 3.5) * SQ, (3.5 - file) * SQ, 0.0))


def pieces(coll, B):
    """The starting position, as its own object (ChessPieces). B is the board's frame (Slot_chess)."""
    p = Builder()
    for white in (True, False):
        back, front = (0, 1) if white else (7, 6)
        fwd = 0.0 if white else 180.0
        for f, kind in enumerate(BACK_RANK):
            # knights turned in towards the middle, so both sides show their profile from the seats
            turn = (-60.0 if f < 4 else 60.0) * (1 if white else -1)
            piece(p, kind, white, B @ Matrix.Translation(square(back, f)), fwd + turn)
            piece(p, 'P', white, B @ Matrix.Translation(square(front, f)))
    return p.build('ChessPieces', coll, origin=tuple(B.translation), extras={'hotspot': 'chess'})


def _board(b, M):
    """Timber top and a dark frame standing RIM proud of it (the squares are their own object: see board())."""
    half, fw = 4 * SQ, 0.026
    b.box((0, 0, TOP - 0.02), (0.64, 0.64, 0.04), TIMBER, 'M_Wood', jit=0, mtx=M)
    r2 = math.sqrt(2)
    b.ring((half + fw) * r2, half * r2, RIM, FRAME, 'M_Wood', seg=4, jit=0,
           frame=M @ Matrix.Translation((0, 0, TOP)) @ Matrix.Rotation(math.radians(45), 4, 'Z'))


def board(coll, M):
    """The 64 squares, a few mm below the frame's top, as their own object (Chess_Board). The site's colours come
    from the light map, and at the island's usual texel density a 5 cm square gets about one texel, so the bake
    gives this object far more (blender/lib/bake.py, DENSITY). An open grid: the frame and the table top close
    it from every side, so its normals are checked after building instead of guessed."""
    n = 9
    sq = Builder()
    verts = [((i - 4) * SQ, (j - 4) * SQ, TOP + INLAY) for i in range(n) for j in range(n)]
    for i in range(8):
        for j in range(8):
            q = (i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1)
            # rank i from -x, file 7 - j from +y: a1 (i 0, j 7) is dark, so each player has a light square at the right
            dark = (i + 7 - j) % 2 == 0
            sq.mesh([verts[k] for k in q], [(0, 1, 2, 3)], WALNUT if dark else MAPLE, 'M_Wood', mtx=M, jit=0)
    ob = sq.build('Chess_Board', coll, extras={'hotspot': 'chess'})
    up = (M.to_3x3() @ Vector((0, 0, 1)))
    if sum(p.normal.dot(up) for p in ob.data.polygons) < 0:
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.to_mesh(ob.data); bm.free()
    return ob


def _pedestal(b, M):
    stone, dark = PAL['stone'], PAL['stone_dark']
    b.cyl((0, 0, -0.08), 0.24, 0.21, 0.17, dark, 'M_Stone', seg=8, jit=0, mtx=M)
    b.cyl((0, 0, 0.09), 0.095, 0.08, 0.54, stone, 'M_Stone', seg=8, jit=0, mtx=M)
    b.cyl((0, 0, 0.63), 0.085, 0.17, 0.056, dark, 'M_Stone', seg=8, jit=0, mtx=M)


def _stool(b, M, x):
    """A sawn stump: bark round a pale top, sunk into the ground."""
    b.cyl((x, 0, -0.1), 0.2, 0.17, SEAT + 0.1, PAL['bark'], 'M_Wood', seg=8, jit=0, mtx=M)
    b.cyl((x, 0, SEAT), 0.16, 0.16, 0.012, PAL['wood_light'], 'M_Wood', seg=8, jit=0, mtx=M)
    for k in range(3):   # root flares
        a = math.radians(30 + 120 * k + (40 if x > 0 else 0))
        d = Vector((math.cos(a), math.sin(a), 0))
        p0, p1 = Vector((x, 0, 0.16)) + d * 0.12, Vector((x, 0, -0.04)) + d * 0.29
        b.beam(tuple(p0), tuple(p1), 0.07, 0.06, PAL['bark_dark'], 'M_Wood', mtx=M, up=(0, 0, 1), jit=0)


def _lamp(b, g, M, at=(0.36, 0.62), top=1.72):
    """A timber post on the visitor's left with a bracket reaching over the table's corner and a small lantern
    hanging from it (the island's lantern, a size down). Returns the lantern's centre in M's space."""
    post = Vector((at[0], at[1], 0))
    rz = Matrix.Rotation(math.radians(45), 4, 'Z')
    b.cyl((post.x, post.y, -0.12), 0.045, 0.036, top + 0.12, PAL['wood_dark'], 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)
    b.cyl((post.x, post.y, top), 0.06, 0.012, 0.06, IRON, 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)   # a little cap
    d = -post.normalized()                      # towards the table's centre
    za = top - 0.09
    end = post + d * 0.36 + Vector((0, 0, za))
    b.beam(tuple(post + Vector((0, 0, za))), tuple(end + d * 0.02), 0.04, 0.045, PAL['wood_dark'], 'M_Wood', mtx=M, jit=0)
    b.beam(tuple(post + d * 0.02 + Vector((0, 0, za - 0.2))), tuple(post + d * 0.17 + Vector((0, 0, za))), 0.03, 0.03,
           PAL['wood_dark'], 'M_Wood', mtx=M, jit=0)
    s = 0.75
    hang = end - Vector((0, 0, 0.0225))
    c = hang - Vector((0, 0, 0.065 + 0.308 * s))    # the cap's tip (0.308 s above the centre) on the rod's end
    b.cyl((hang.x, hang.y, hang.z - 0.07), 0.006, 0.006, 0.075, IRON, 'M_Wood', seg=4, jit=0, mtx=M)
    pane_lantern(b, g, M, c, s, ring=False)
    return c


def chess_table(coll, M, view):
    """Build the chess corner in M's frame (see the module docstring). `view(sid, cam, look)` adds View_/Look_."""
    b, g = Builder(), Builder()
    _pedestal(b, M)
    _board(b, M)
    for x in (-STOOL_X, STOOL_X):
        _stool(b, M, x)
    lamp = M @ _lamp(b, g, M)
    empty('Lantern_chess', coll, tuple(lamp))
    b.build('Chess', coll, extras={'hotspot': 'chess'})
    board(coll, M)
    g.build('Chess_Glow', coll, extras={'hotspot': 'chess', 'glow': 1})

    B = M @ Matrix.Translation((0, 0, TOP + INLAY))
    slot = empty('Slot_chess', coll, tuple(B.translation))
    slot.rotation_euler = B.to_euler()
    ob = pieces(coll, B)
    ob.visible_shadow = False
    # from the visitor's stool: a seated player's eye, looking down across the board to Matthew's side and the meadow
    # a player's-eye view from the visitor's stool, 1.05 m from the board's centre (the site pulls its near plane in
    # for close-ups, so zooming in doesn't slice the table: src/core/Experience.ts, fitNear)
    view('chess', tuple(M @ Vector((-0.84, 0, 1.27))), tuple(M @ Vector((0.07, 0, TOP + 0.03))))
    return ob
