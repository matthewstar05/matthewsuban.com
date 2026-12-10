"""The living room (task 51), in the corner of the L: the corner fireplace under a tapering chimney hood, the reading
chair, the sofa, the rug, the tea table and the cat's bed; along wall L the bookshelf, the window seat and the study
desk with the laptop; along wall R the front door and the kitchen, and a little dining table on the kitchen's tiles."""
import math
import random

from mathutils import Matrix, Vector

from .cottage_base import (
    BEAM, BEAM_D, BOOKS, BRASS, CB, COPPER, CREAM, D, E, INK, IRON, L, LEAF, LEAF_D, LEATHER, MUSTARD, PEAK, PLASTER,
    PLATE, POT, R, ROSE, RUST, SAGE, SOOT, STONE, STONE_D, STONE_W, T, TEAL, TILE_A, TILE_B, WALL_L, WALL_R, WOOD, WOOD_D,
    WOOD_L, XS, YA, arc, books_row, lantern, leafy, mix, rect, roof_z, srgb, voussoirs, wall_lantern,
)
from .cottage_shell import BREAST, DOOR, FIRE_A, KITCHEN, WIN_DESK, WIN_SEAT, WIN_SINK
from .util import PAL

RNG = random.Random(37)
SOFA = srgb('#6f8fa8')


def on_L(u, d=0.0):
    """Against wall L at u: local +X toward the back corner, -Y into the room, Z up (d: off the wall)."""
    return Matrix.Translation((u, d, 0)) @ Matrix.Rotation(math.pi, 4, 'Z')


def on_R(u, d=0.0):
    """Against wall R at u: local +X along the wall away from the corner, -Y into the room, Z up."""
    return Matrix.Translation((d, u, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')


def fire_frame():
    """The fireplace's face across the back corner: u along it (from wall L toward wall R), v up, w into the room."""
    tng = Vector((-1, 1, 0)).normalized()
    nrm = Vector((1, 1, 0)).normalized()
    C = Vector((FIRE_A / 2, FIRE_A / 2, 0))
    F = Matrix(((tng.x, 0, nrm.x, C.x), (tng.y, 0, nrm.y, C.y), (0, 1, 0, 0), (0, 0, 0, 1)))
    return F, C, nrm, tng


# ---------------------------------------------------------------------------------------------------- the fireplace

HOOD = [(1.43, BREAST), (2.3, BREAST), (2.55, 1.1), (2.85, 0.92), (3.15, 0.72), (3.45, 0.52), (3.75, 0.35),
        (4.02, 0.23), (PEAK - 0.12, 0.15)]


def hood(b):
    """The chimney hood over the mantel: a plaster corner breast rising straight, then tapering into the stack."""
    rings = []
    for z, l in HOOD:
        rings.append([b.bm.verts.new((0, 0, z)), b.bm.verts.new((l, 0, z)), b.bm.verts.new((0, l, z))])
    faces = [b.bm.faces.new(rings[0][::-1]), b.bm.faces.new(rings[-1])]
    for A, Bv in zip(rings, rings[1:]):
        for i in range(3):
            j = (i + 1) % 3
            faces.append(b.bm.faces.new((A[i], A[j], Bv[j], Bv[i])))
    b.paint(faces, PLASTER, 'M_CottagePlaster', jit=0)
    # a timber band where the taper starts, a moulding under it
    l = BREAST + 0.012
    for z, h, c in ((2.3 - 0.06, 0.12, BEAM), (1.52, 0.05, BEAM_D)):
        p0, p1 = Vector((l, -0.0, z)), Vector((0.0, l, z))
        b.beam(p0 + Vector((0.03, -0.03, 0)), p1 + Vector((-0.03, 0.03, 0)), 0.05, h, c, 'M_Wood', bevel=0.006)


def island_painting(b, F, u, v, w):
    """A little painting of the floating island on the hood: sky, the island's green top and rocky underside, the
    cottage, a cloud. F's w faces into the room."""
    Mp = F @ Matrix.Translation((u, v, w))
    fw, fh = 0.56, 0.42
    b.box((0, 0, 0.012), (fw, fh, 0.024), WOOD_D, 'M_Wood', bevel=0.005, jit=0, mtx=Mp)
    b.box((0, 0, 0.027), (fw - 0.08, fh - 0.08, 0.006), srgb('#a9c9e3'), jit=0, mtx=Mp)              # front 0.030
    b.box((0, -0.1, 0.032), (fw - 0.08, 0.1, 0.004), srgb('#f6d6b8'), jit=0, mtx=Mp)                # a warm horizon, 0.034
    b.extrude([(-0.15, -0.02), (0.15, -0.02), (0.07, -0.13), (0.0, -0.16), (-0.08, -0.12)], 0.008, srgb('#b7a497'),
              frame=Mp @ Matrix.Translation((0, 0, 0.03)), jit=0)                                     # 0.038
    b.extrude([(-0.16, -0.02), (0.16, -0.02), (0.15, 0.02), (-0.15, 0.02)], 0.012, srgb('#8fbf72'),
              frame=Mp @ Matrix.Translation((0, 0, 0.03)), jit=0)                                     # 0.042
    b.box((0.03, 0.05, 0.039), (0.06, 0.05, 0.018), srgb('#fbf1de'), jit=0, mtx=Mp)                 # 0.048
    b.extrude([(-0.005, 0.075), (0.065, 0.075), (0.03, 0.1)], 0.02, srgb('#e88a6a'), frame=Mp @ Matrix.Translation((0, 0, 0.032)),
              jit=0)                                                                                  # 0.052
    b.box((-0.1, 0.11, 0.036), (0.1, 0.025, 0.004), srgb('#fdf8f0'), jit=0, mtx=Mp)                 # 0.038
    b.box((-0.085, 0.125, 0.038), (0.05, 0.02, 0.008), srgb('#fdf8f0'), jit=0, mtx=Mp)              # 0.042


def fireplace(coll):
    """A big corner hearth: a stone surround with an arched firebox and dressed stones, a raised hearth, a chunky
    mantel with candles, a clock and ivy, and the plaster hood above with the island painted on it."""
    b, g, e = CB(), CB(), CB()
    F, C, nrm, tng = fire_frame()
    half = FIRE_A * math.sqrt(2) / 2
    ow, spring_v, top_v = 0.45, 0.68, 1.3
    for outline in (rect(-half, -ow, 0.0, top_v), rect(ow, half, 0.0, top_v),
                    [(-ow, spring_v), *arc(0, spring_v, ow, math.pi, 0, 14), (ow, top_v), (-ow, top_v)]):
        b.extrude(outline, 0.62, STONE_W, 'M_Stone', frame=F @ Matrix.Translation((0, 0, -0.62)), jit=0.03)
    for v0 in (0.0, 0.28, 0.56, 0.84):
        for side in (-1, 1):
            u = side * (ow + 0.17 + RNG.uniform(-0.03, 0.03))
            w_ = RNG.uniform(0.27, 0.34)
            b.box((u, v0 + 0.135, 0.015), (w_, 0.26, 0.04), mix(STONE, STONE_D, RNG.random() * 0.7), 'M_Stone',
                  bevel=0.02, jit=0.04, mtx=F)
    for k in range(9):
        ang = math.pi * (k + 0.5) / 9
        rr = ow + 0.095
        b.box((math.cos(ang) * rr, spring_v + math.sin(ang) * rr, 0.02), (0.17, 0.2, 0.05),
              mix(STONE, STONE_D, RNG.random() * 0.6), 'M_Stone', rot=ang - math.pi / 2, bevel=0.015, jit=0.04, mtx=F)
    # the firebox: sooty back and floor
    b.box((0, 0.5, -0.55), (2 * ow + 0.04, 1.0, 0.06), SOOT, 'M_Stone', jit=0.02, mtx=F)
    b.box((0, 0.02, -0.28), (2 * ow, 0.04, 0.56), SOOT, 'M_Stone', jit=0.02, mtx=F)
    # the raised hearth in front
    b.extrude([(-half, 0.0), (half, 0.0), (half - 0.16, 0.62), (-half + 0.16, 0.62)], 0.09,
              STONE, 'M_Stone', frame=F @ Matrix.Translation((0, 0.09, 0)) @ Matrix.Rotation(R(90), 4, 'X'), jit=0.03)
    # the mantel: a chunky beam, tucked under the hood
    b.box((0, top_v + 0.07, 0.05), (2 * half + 0.04, 0.14, 0.3), BEAM, 'M_Wood', bevel=0.015, mtx=F)
    for s in (-1, 1):   # carved brackets under its ends
        b.box((s * (ow + 0.32), top_v - 0.09, 0.1), (0.1, 0.18, 0.16), BEAM_D, 'M_Wood', bevel=0.012, mtx=F)
    # logs on andirons, embers under them (their glow is baked into its own map: see build_cottage.py)
    for k, (u, w_, ang) in enumerate(((-0.14, -0.28, 12), (0.12, -0.26, -16), (0.0, -0.34, 3))):
        b.cyl((0, 0, 0), 0.06, 0.055, 0.56, PAL['bark'], 'M_Wood', seg=7,
              mtx=F @ Matrix.Translation((u - 0.28, 0.11 + k * 0.055, w_)) @ Matrix.Rotation(R(90 + ang), 4, 'Y'))
    for s in (-1, 1):
        b.box((s * 0.26, 0.08, -0.27), (0.025, 0.16, 0.38), INK, 'M_Wood', jit=0, mtx=F)
    for k in range(16):
        e.ico(tuple(F @ Vector((RNG.uniform(-0.29, 0.29), 0.03, RNG.uniform(-0.44, -0.12)))), RNG.uniform(0.03, 0.058),
              srgb('#ff8a3c'), 'M_Ember', sub=1, noise_amt=0.2, jit=0.15)
    # on the mantel: three candles, a clock, a little jar, a pot of trailing ivy
    mv = top_v + 0.14
    for u, h in ((-0.78, 0.17), (-0.66, 0.12), (-0.56, 0.08)):
        b.cyl(tuple(F @ Vector((u, mv, 0.12))), 0.028, 0.028, h, CREAM, seg=8)
        g.ico(tuple(F @ Vector((u, mv + h + 0.03, 0.12))), 0.018, srgb('#ffd27a'), 'M_Glow', sub=1, scale=(1, 1, 1.7), jit=0)
    b.cyl((0, 0, 0), 0.09, 0.09, 0.05, BRASS, seg=14, mtx=F @ Matrix.Translation((0.32, mv + 0.095, 0.09)))
    b.cyl((0, 0, 0), 0.075, 0.075, 0.006, CREAM, seg=14, mtx=F @ Matrix.Translation((0.32, mv + 0.095, 0.14)))
    b.box((0.32, mv + 0.115, 0.149), (0.008, 0.05, 0.006), INK, jit=0, mtx=F)
    b.box((0.32, mv + 0.012, 0.09), (0.1, 0.024, 0.08), WOOD_D, 'M_Wood', jit=0, mtx=F)
    b.lathe(tuple(F @ Vector((-0.28, mv, 0.1))), [(0, 0), (0.045, 0), (0.05, 0.08), (0.03, 0.1), (0.032, 0.12), (0, 0.12)],
            srgb('#9db8c9'), seg=10)
    pot = F @ Vector((0.78, mv, 0.1))
    b.cyl(tuple(pot), 0.06, 0.075, 0.1, POT, 'M_Roof', seg=8)
    for k in range(6):
        tip = pot + Vector((0, 0, 0.08)) + nrm * RNG.uniform(0.15, 0.2) + tng * RNG.uniform(-0.14, 0.14)
        pts = [pot + Vector((0, 0, 0.1)), tip, tip + nrm * 0.04 + Vector((0, 0, -0.3 - k * 0.06))]
        b.tube(pts, [0.008, 0.007, 0.005], LEAF_D, seg=4)
        for t in (0.35, 0.65, 0.95):
            q = pts[1].lerp(pts[2], t)
            b.ico(tuple(q), 0.03, mix(LEAF, LEAF_D, RNG.random()), sub=1, scale=(1, 1, 0.55), jit=0.05)
    # spare logs on the hearth's left end, the poker set on its right
    for k, (dv, w_) in enumerate(((0.0, 0.24), (0.0, 0.36), (0.1, 0.3))):
        b.cyl((0, 0, 0), 0.05, 0.05, 0.36, PAL['bark'], 'M_Wood', seg=7,
              mtx=F @ Matrix.Translation((-0.86 + k * 0.03, 0.09 + 0.05 + dv, w_)) @ Matrix.Rotation(R(90 + k * 4), 4, 'Y'))
    ps = F @ Vector((0.72, 0.09, 0.3))
    b.cyl(tuple(ps), 0.08, 0.08, 0.02, INK, seg=8)
    for k, dx in enumerate((-0.03, 0.0, 0.03)):
        b.beam(ps + tng * dx + Vector((0, 0, 0.02)), ps + tng * dx * 2 + Vector((0, 0, 0.62 - k * 0.04)), 0.015, 0.015, INK)
    hood(b)
    island_painting(b, F @ Matrix.Translation((0, 0, -(FIRE_A - BREAST) / math.sqrt(2))), 0.0, 1.95, 0.0)
    b.build('Fireplace', coll, extras={'hotspot': 'fire'})
    g.build('Fireplace_Glow', coll, extras={'hotspot': 'fire', 'glow': 1})
    e.build('Embers', coll, extras={'hotspot': 'fire', 'ember': 1})
    fire = F @ Vector((0.0, 0.18, -0.28))
    E('Fire', coll, tuple(fire), extras={'width': 0.56})
    E('Light_candles', coll, tuple(F @ Vector((-0.66, mv + 0.22, 0.14))), extras={'watts': 3})
    return C, nrm


# ---------------------------------------------------------------------------------------------------- wall L

def bookshelf(coll, W):
    """A tall bookshelf (in W: +X along the wall, -Y into the room, its back at Y = 0)."""
    b = CB(W)
    rng = random.Random(371)
    Lb, depth, hgt = 1.08, 0.34, 2.05
    for u in (0.0, Lb):
        b.box((u + (0.015 if u == 0 else -0.015), -depth / 2, hgt / 2), (0.03, depth, hgt), WOOD, 'M_Wood', jit=0.02)
    b.box((Lb / 2, -depth / 2, hgt + 0.015), (Lb + 0.08, depth + 0.05, 0.04), WOOD, 'M_Wood', jit=0.02)
    b.box((Lb / 2, -0.012, hgt / 2 - 0.005), (Lb - 0.012, 0.024, hgt - 0.01), WOOD_D, 'M_Wood', jit=0.02)
    shelves = [0.08, 0.5, 0.92, 1.34, 1.72]
    for v in shelves:
        b.box((Lb / 2, -depth / 2, v - 0.015), (Lb - 0.04, depth - 0.02, 0.03), WOOD, 'M_Wood', jit=0.02)
    b.box((Lb / 2, -depth + 0.015, 0.038), (Lb - 0.04, 0.02, 0.076), WOOD_D, 'M_Wood')
    M = Matrix.Identity(4)
    for k, v in enumerate(shelves[:-1]):
        gap = shelves[k + 1] - v - 0.04
        if k == 2:
            books_row(b, M, 0.05, 0.56, v, depth - 0.04, rng, max_h=min(0.3, gap))
            for j in range(4):
                b.box((0.76, -depth / 2, v + 0.02 + j * 0.035), (0.22 - j * 0.02, 0.17, 0.033), rng.choice(BOOKS), jit=0.03)
            b.cyl((0.94, -depth / 2, v), 0.05, 0.05, 0.13, srgb('#d4e6e0'), seg=10)
        else:
            books_row(b, M, 0.05, Lb - 0.05, v, depth - 0.04, rng, max_h=min(0.3, gap))
    books_row(b, M, 0.05, 0.6, shelves[-1], depth - 0.04, rng, max_h=0.27)
    pot = Vector((0.78, -depth / 2, hgt + 0.035))
    b.cyl(tuple(pot), 0.08, 0.1, 0.14, POT, 'M_Roof', seg=8)
    for k in range(7):
        ang = 2 * math.pi * k / 7
        tip = pot + Vector((math.cos(ang) * 0.2, math.sin(ang) * 0.12, 0.1 + RNG.uniform(-0.08, 0.15)))
        b.tube([pot + Vector((0, 0, 0.12)), tip], [0.01, 0.006], LEAF_D, seg=4)
        b.ico(tuple(tip), 0.06, mix(LEAF, LEAF_D, RNG.random()), sub=1, scale=(1.3, 0.8, 0.45), jit=0.05)
    b.box((0.3, -depth / 2, hgt + 0.1), (0.3, 0.22, 0.16), TEAL, 'M_Plain', bevel=0.01)
    b.build('Bookshelf', coll, extras={'hotspot': 'books'})
    return W @ Vector((Lb / 2, -depth / 2, 1.1))


def window_seat(coll, W, o):
    """A cushioned seat under the window (W centred on it): panels, pillows, a book, curtains on a brass rod."""
    b = CB(W)
    half, d = 0.72, 0.5
    b.box((0, -d / 2, 0.21), (2 * half, d, 0.42), WOOD_L, 'M_Wood', bevel=0.01, jit=0.02)
    for k in range(3):
        y = -half + (k + 0.5) * 2 * half / 3
        b.box((y, -(d + 0.006), 0.21), (2 * half / 3 - 0.08, 0.012, 0.28), WOOD, 'M_Wood', jit=0.02)
    b.box((0, -d / 2, 0.47), (2 * half - 0.02, d - 0.02, 0.1), SAGE, bevel=0.04, jit=0.02)
    for y, c, s in ((-0.45, ROSE, 1.0), (0.42, CREAM, 0.9), (0.18, MUSTARD, 0.7)):
        b.box((y, -0.14, 0.66), (0.34 * s, 0.14 * s, 0.3 * s), c, bevel=0.06, rot=R(RNG.uniform(-12, 12)), jit=0.02)
    b.box((-0.08, -0.33, 0.535), (0.24, 0.16, 0.025), RUST, rot=R(14), jit=0)
    b.box((-0.08, -0.33, 0.55), (0.22, 0.15, 0.012), CREAM, rot=R(14), jit=0)
    sill = o['v0'] - 0.025
    b.cyl((0.24, -0.07, sill), 0.04, 0.04, 0.09, srgb('#e88a6a'), seg=10)
    b.ico((0.24, -0.07, sill + 0.13), 0.05, LEAF, sub=1, scale=(1, 1, 0.8), jit=0.05)
    top = o['v1'] + 0.14
    for s in (-1, 1):
        u = s * (o['w'] / 2 + 0.12)
        pts = [Vector((u, -0.06, top - 0.04)), Vector((u - s * 0.06, -0.09, top - 0.56)), Vector((u + s * 0.03, -0.07, o['v0']))]
        b.tube(pts, [0.07, 0.04, 0.07], srgb('#e3bf93'), seg=7)
    b.beam((-o['w'] / 2 - 0.22, -0.07, top), (o['w'] / 2 + 0.22, -0.07, top), 0.025, 0.025, BRASS)
    for s in (-1, 1):
        b.ico((s * (o['w'] / 2 + 0.23), -0.07, top), 0.024, BRASS, sub=1)
    b.build('WindowSeat', coll, extras={'hotspot': 'window'})


def study(coll, W, o):
    """The study desk under the window (W centred on it, +X toward the back corner): drawers, the laptop, a desk lamp, books, a globe, a mug, a pinboard and a shelf beside the window, its chair."""
    b, g, lap, scr = CB(W), CB(W), CB(W), CB(W)
    rng = random.Random(53)
    hw, dep, top = 0.78, 0.62, 0.76
    yc = -dep / 2 - 0.05
    b.box((0, yc, top - 0.02), (2 * hw, dep, 0.04), WOOD, 'M_Wood', bevel=0.008, jit=0.02)
    b.box((0, yc + dep / 2 - 0.03, top - 0.125), (2 * hw - 0.1, 0.02, 0.15), WOOD_D, 'M_Wood', jit=0.02)    # back apron
    # a pedestal of three drawers on the left, two turned legs on the right
    px = -hw + 0.23
    b.box((px, yc, (top - 0.04) / 2), (0.42, dep - 0.04, top - 0.04), WOOD, 'M_Wood', bevel=0.006, jit=0.02)
    for k, (v, h) in enumerate(((0.12, 0.2), (0.35, 0.2), (0.58, 0.14))):
        b.box((px, yc - dep / 2 + 0.012, v + h / 2), (0.38, 0.012, h - 0.02), WOOD_L, 'M_Wood', jit=0.02)
        b.box((px, yc - dep / 2 + 0.002, v + h / 2), (0.09, 0.012, 0.018), BRASS, jit=0)
    for sy in (-1, 1):
        b.lathe((hw - 0.05, yc + sy * (dep / 2 - 0.05), 0), [(0, 0), (0.03, 0), (0.024, 0.08), (0.032, 0.2), (0.02, 0.45),
                                                             (0.028, 0.68), (0.024, top - 0.04), (0, top - 0.04)],
                WOOD_D, 'M_Wood', seg=8)
    b.box((0.25, yc - dep / 2 + 0.03, top - 0.1), (0.62, 0.02, 0.1), WOOD_D, 'M_Wood', jit=0.02)    # front apron
    # the laptop, a little left of centre
    Ml = Matrix.Translation((0.05, yc + 0.02, top)) @ Matrix.Rotation(R(8), 4, 'Z')
    lap.box((0, 0, 0.009), (0.34, 0.23, 0.018), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ml)
    lap.box((0, -0.02, 0.02), (0.28, 0.1, 0.006), srgb('#5b5f6b'), jit=0, mtx=Ml)
    Ms = Ml @ Matrix.Translation((0, 0.11, 0.018)) @ Matrix.Rotation(R(-14), 4, 'X')
    lap.box((0, 0.0, 0.115), (0.34, 0.012, 0.23), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ms)
    scr.box((0, -0.0075, 0.118), (0.3, 0.004, 0.19), srgb('#bfeee0'), 'M_Glow', jit=0, mtx=Ms)
    lap.build('Laptop', coll, extras={'hotspot': 'desk'})
    scr.build('Laptop_Screen', coll, extras={'hotspot': 'desk', 'glow': 1, 'screen': 1})
    # a desk lamp at the back right
    dl = Vector((hw - 0.16, -0.16, top))
    b.cyl(tuple(dl), 0.07, 0.08, 0.025, TEAL, seg=10)
    b.beam(dl + Vector((0, 0, 0.02)), dl + Vector((0.03, -0.02, 0.36)), 0.02, 0.02, TEAL)
    b.beam(dl + Vector((0.03, -0.02, 0.36)), dl + Vector((-0.04, -0.16, 0.32)), 0.02, 0.02, TEAL)
    g.cyl((0, 0, 0), 0.09, 0.04, 0.11, srgb('#ffe2a8'), 'M_Glow', seg=10, jit=0,
          mtx=Matrix.Translation(dl + Vector((-0.06, -0.18, 0.22))) @ Matrix.Rotation(R(18), 4, 'X'))
    # books stacked at the left, a pen cup, a plant, a globe, a mug, an open notebook
    for j in range(5):
        b.box((-hw + 0.17, -0.2, top + 0.02 + j * 0.04), (0.24 - j * 0.015, 0.17, 0.038), BOOKS[(j * 5 + 2) % len(BOOKS)],
              rot=R(rng.uniform(-8, 8)), jit=0.03)
    b.cyl((-hw + 0.42, -0.14, top), 0.04, 0.04, 0.1, ROSE, seg=10)
    for k in range(4):
        b.beam((-hw + 0.42 + rng.uniform(-0.02, 0.02), -0.14 + rng.uniform(-0.02, 0.02), top + 0.05),
               (-hw + 0.42 + rng.uniform(-0.06, 0.06), -0.14 + rng.uniform(-0.05, 0.05), top + 0.2), 0.008, 0.008, BOOKS[k * 2])
    gb = Vector((0.42, -0.17, top))
    b.cyl(tuple(gb), 0.07, 0.08, 0.02, WOOD_D, 'M_Wood', seg=10)
    b.cyl(tuple(gb + Vector((0, 0, 0.02))), 0.012, 0.012, 0.08, BRASS, seg=6, jit=0)
    b.ico(tuple(gb + Vector((0, 0, 0.19))), 0.1, srgb('#7fb0c8'), sub=2, jit=0)
    for k in range(5):
        a = 2 * math.pi * k / 5
        b.ico(tuple(gb + Vector((math.cos(a) * 0.07, math.sin(a) * 0.07, 0.19 + rng.uniform(-0.05, 0.05)))), 0.04,
              srgb('#cbb98a'), sub=1, scale=(1.2, 1.2, 0.5), jit=0.05)
    b.ring(0.115, 0.105, 0.012, BRASS, seg=18, frame=Matrix.Translation(gb + Vector((0, 0, 0.19))) @
           Matrix.Rotation(R(90), 4, 'X') @ Matrix.Translation((0, 0, -0.006)))
    mug = Vector((0.33, yc - 0.18, top))
    b.lathe(tuple(mug), [(0, 0), (0.035, 0), (0.038, 0.09), (0.032, 0.09), (0.03, 0.012), (0, 0.012)], SAGE, seg=12)
    b.tube([mug + Vector((0.034, 0, 0.07)), mug + Vector((0.065, 0, 0.055)), mug + Vector((0.036, 0, 0.025))],
           [0.008] * 3, SAGE, seg=6)
    nb = Matrix.Translation((-0.34, yc - 0.06, top)) @ Matrix.Rotation(R(-12), 4, 'Z')
    b.box((0, 0, 0.004), (0.3, 0.21, 0.008), srgb('#5e8f87'), jit=0, mtx=nb)
    for s in (-1, 1):
        b.box((s * 0.07, 0, 0.011), (0.135, 0.195, 0.006), CREAM, jit=0, mtx=nb @ Matrix.Rotation(R(4 * s), 4, 'Y'))
    b.cyl((0, 0, 0), 0.004, 0.004, 0.15, MUSTARD, seg=6, jit=0,
          mtx=nb @ Matrix.Translation((0.08, -0.07, 0.016)) @ Matrix.Rotation(R(90), 4, 'X') @ Matrix.Rotation(R(25), 4, 'Y'))
    # a pinboard to the right of the window, notes on it
    Fw = Matrix.Rotation(R(90), 4, 'X')         # +Z of the wall picture points into the room (-Y)
    pb = Matrix.Translation((-0.64, -0.0, 1.66)) @ Fw
    b.box((0, 0, 0.012), (0.3, 0.42, 0.024), WOOD_D, 'M_Wood', bevel=0.004, jit=0, mtx=pb)
    b.box((0, 0, 0.026), (0.25, 0.37, 0.006), srgb('#c9a27a'), jit=0.02, mtx=pb)
    for k, (x, y, c) in enumerate(((-0.06, 0.1, '#f6e27a'), (0.06, 0.12, '#f3b0b8'), (-0.05, -0.04, '#b8e0d2'),
                                   (0.07, -0.03, '#fdf8f0'), (0.0, -0.14, '#f6e27a'))):
        b.box((0, 0, 0), (0.085, 0.085, 0.003), srgb(c), jit=0,
              mtx=pb @ Matrix.Translation((x, y, 0.0305 + k * 0.004)) @ Matrix.Rotation(R(rng.uniform(-9, 9)), 4, 'Z'))
        b.ico(tuple(pb @ Vector((x, y + 0.03, 0.05))), 0.008, (BOOKS[k * 3 % len(BOOKS)]), sub=1, jit=0)
    # a little shelf to the left of the window: books and a candle in a jar
    sx = 0.66
    b.box((sx, -0.09, 1.52), (0.3, 0.18, 0.025), WOOD, 'M_Wood', jit=0.02)
    for s in (-1, 1):
        b.box((sx + s * 0.11, -0.03, 1.46), (0.025, 0.06, 0.1), BEAM_D, 'M_Wood', jit=0)
    books_row(b, Matrix.Translation((sx - 0.14, -0.005, 0)), 0.0, 0.17, 1.5325, 0.16, rng, max_h=0.22, lean=False)
    b.lathe((sx + 0.09, -0.09, 1.5325), [(0, 0), (0.035, 0), (0.035, 0.07), (0, 0.07)], srgb('#e9c79a'), seg=10)
    g.ico((sx + 0.09, -0.09, 1.5325 + 0.09), 0.014, srgb('#ffd27a'), 'M_Glow', sub=1, scale=(1, 1, 1.6), jit=0)
    # the chair, pulled out a little and turned
    Mc = Matrix.Translation((0.08, yc - 0.54, 0)) @ Matrix.Rotation(R(100), 4, 'Z')
    b.box((0, 0, 0.45), (0.42, 0.42, 0.04), WOOD, 'M_Wood', bevel=0.008, mtx=Mc)
    for sx_ in (-1, 1):
        for sy in (-1, 1):
            b.box((sx_ * 0.18, sy * 0.18, 0.22), (0.035, 0.035, 0.45), WOOD_D, 'M_Wood', mtx=Mc)
        b.box((-0.19, sx_ * 0.18, 0.7), (0.035, 0.035, 0.5), WOOD_D, 'M_Wood', mtx=Mc)
    for z in (0.62, 0.8):
        b.box((-0.19, 0, z), (0.022, 0.38, 0.05), WOOD, 'M_Wood', mtx=Mc)
    b.box((0.02, 0, 0.485), (0.36, 0.36, 0.04), ROSE, bevel=0.015, mtx=Mc)
    # task 55: the whole set is one thing, the study desk: desk, drawers, chair, laptop, lamp, globe, pinboard and shelf
    # all carry its hotspot, so pointing at any of them lights them together
    b.build('Desk', coll, extras={'hotspot': 'desk'})
    g.build('DeskLamp_Glow', coll, extras={'glow': 1, 'hotspot': 'desk'})
    E('Light_desk', coll, tuple(dl + Vector((-0.06, -0.18, 0.14))), xf=W, extras={'watts': 14})
    # the close-up looks between the desktop and the window, so the chair, the desk and the window all fit
    return W @ Vector((0.0, yc - 0.09, top + 0.36))


# ---------------------------------------------------------------------------------------------------- the sitting area

def armchair(b, M, color):
    """A fat armchair; M's +X is the way it faces."""
    b.box((0.02, 0, 0.23), (0.7, 0.78, 0.26), color, bevel=0.06, mtx=M)
    b.box((0.06, 0, 0.42), (0.62, 0.56, 0.12), mix(color, CREAM, 0.12), bevel=0.05, mtx=M)
    b.box((-0.3, 0, 0.62), (0.18, 0.76, 0.68), color, bevel=0.07, mtx=M)
    for s in (-1, 1):
        b.box((0.0, s * 0.35, 0.47), (0.7, 0.14, 0.22), color, bevel=0.06, mtx=M)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl(tuple(M @ Vector((sx * 0.28, sy * 0.32, 0.0))), 0.025, 0.02, 0.1, WOOD_D, 'M_Wood', seg=6)


def blanket(b, M):
    """A knitted throw over the chair's left arm: rows of colour."""
    for k in range(7):
        c = (ROSE, CREAM, ROSE, TEAL, ROSE, CREAM, ROSE)[k]
        u = -0.24 + k * 0.075
        b.box((u, 0.36, 0.6), (0.07, 0.2, 0.025), c, jit=0.02, mtx=M)
        b.box((u, 0.452, 0.42), (0.064, 0.022, 0.36), c, jit=0.02, mtx=M)
    for k in range(6):
        b.ico(tuple(M @ Vector((-0.22 + k * 0.09, 0.465, 0.21))), 0.018, CREAM, sub=1, jit=0)


def reading_corner(coll, M):
    """The armchair by the fire (M: where it stands, +X the way it faces), its lamp on a little table at its left."""
    b, g = CB(), CB()
    armchair(b, M, MUSTARD)
    blanket(b, M)
    b.box((0.12, -0.12, 0.6), (0.09, 0.28, 0.24), SAGE, bevel=0.05, mtx=M @ Matrix.Rotation(R(-20), 4, 'Y'))
    st = M @ Vector((-0.05, 0.64, 0))
    b.cyl(tuple(st), 0.04, 0.04, 0.55, WOOD_D, 'M_Wood', seg=8)
    b.cyl(tuple(st), 0.16, 0.18, 0.03, WOOD_D, 'M_Wood', seg=12)
    b.cyl(tuple(st + Vector((0, 0, 0.55))), 0.24, 0.24, 0.035, WOOD, 'M_Wood', seg=16)
    lamp = st + Vector((0.06, 0.06, 0.585))
    b.cyl(tuple(lamp), 0.06, 0.07, 0.03, BRASS, seg=10)
    b.cyl(tuple(lamp + Vector((0, 0, 0.03))), 0.012, 0.012, 0.3, BRASS, seg=6)
    g.cyl(tuple(lamp + Vector((0, 0, 0.27))), 0.15, 0.09, 0.17, srgb('#ffd59a'), 'M_Glow', seg=12, jit=0)
    b.cyl(tuple(st + Vector((-0.1, -0.04, 0.585))), 0.04, 0.04, 0.085, ROSE, seg=10)
    for j in range(3):
        b.box(tuple(st + Vector((0.02, -0.12, 0.6 + j * 0.03))), (0.18 - j * 0.02, 0.12, 0.028), BOOKS[j * 3 + 1],
              rot=R(20 + j * 9), jit=0.02)
    b.build('ReadingChair', coll, extras={'hotspot': 'chair'})
    g.build('ReadingLamp_Glow', coll, extras={'hotspot': 'chair', 'glow': 1})
    E('Light_reading', coll, tuple(lamp + Vector((0, 0, 0.32))), extras={'watts': 30})


def rug(coll, c):
    """A big round rag rug in front of the fire: rings of colour."""
    r = CB()
    cols = (RUST, MUSTARD, CREAM, ROSE, RUST, TEAL, CREAM)
    for k, col in enumerate(cols):
        ro, ri = 1.34 - k * 0.17, 1.34 - (k + 1) * 0.17
        if k == len(cols) - 1:
            r.cyl((c.x, c.y, 0.0), ro, ro, 0.012, col, seg=48, jit=0.0)
        else:
            r.ring(ro, ri, 0.012, col, seg=48, frame=Matrix.Translation((c.x, c.y, 0.0)), jit=0.0)
    r.build('Rug', coll)


def cat_bed(coll, c, yaw):
    """A round bed by the fire; the rigged cat (loaded at runtime) sleeps in it, turned by `yaw` (three's Y)."""
    b = CB()
    b.cyl(tuple(c), 0.32, 0.34, 0.12, ROSE, seg=24)
    b.ring(0.34, 0.24, 0.1, mix(ROSE, CREAM, 0.25), 'M_Plain', seg=24, frame=Matrix.Translation(c + Vector((0, 0, 0.1))))
    b.cyl(tuple(c + Vector((0, 0, 0.1))), 0.25, 0.25, 0.04, CREAM, seg=24)
    b.build('CatBed', coll, extras={'hotspot': 'cat'})
    E('CatSpot', coll, tuple(c + Vector((0, 0, 0.14))), extras={'yaw': yaw})
    # her head, where the purr and the hearts come from: (0.17, -0.115) in the model's own x, z (three's), turned by yaw
    lx, lz = 0.17, -0.115
    wx, wz = lx * math.cos(yaw) + lz * math.sin(yaw), -lx * math.sin(yaw) + lz * math.cos(yaw)
    head = c + Vector((wx, -wz, 0.22))
    E('Purr', coll, tuple(head + Vector((0, 0, 0.14))))
    return head


def tea_table(coll, at):
    """A low round table on the rug with a teapot and two cups (a nod to the Serenitea Pot)."""
    b = CB()
    at = Vector(at)
    b.cyl(tuple(at + Vector((0, 0, 0.32))), 0.3, 0.3, 0.035, WOOD, 'M_Wood', seg=24)
    b.cyl(tuple(at + Vector((0, 0, 0.305))), 0.27, 0.27, 0.016, WOOD_D, 'M_Wood', seg=24)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.4
        p = at + Vector((math.cos(a) * 0.19, math.sin(a) * 0.19, 0))
        b.lathe(tuple(p), [(0, 0), (0.024, 0), (0.018, 0.08), (0.026, 0.16), (0.016, 0.25), (0.022, 0.31), (0, 0.31)],
                WOOD_D, 'M_Wood', seg=8)
    top = at + Vector((0, 0, 0.355))
    tp = top + Vector((0.02, 0.03, 0))
    b.lathe(tuple(tp), [(0, 0), (0.05, 0), (0.075, 0.03), (0.08, 0.06), (0.068, 0.095), (0.04, 0.11), (0.035, 0.115),
                        (0.03, 0.125), (0.012, 0.14), (0, 0.145)], CREAM, seg=16)
    b.cyl(tuple(tp + Vector((0, 0, 0.11))), 0.04, 0.04, 0.008, ROSE, seg=16)
    b.ico(tuple(tp + Vector((0, 0, 0.152))), 0.013, ROSE, sub=1)
    b.tube([tp + Vector((0.07, 0, 0.04)), tp + Vector((0.11, 0, 0.07)), tp + Vector((0.135, 0, 0.11))],
           [0.016, 0.011, 0.008], CREAM, seg=8)
    b.tube([tp + Vector((-0.07, 0, 0.09)), tp + Vector((-0.115, 0, 0.085)), tp + Vector((-0.12, 0, 0.05)),
            tp + Vector((-0.075, 0, 0.035))], [0.009] * 4, ROSE, seg=6, cap=True)
    for k, d in enumerate((Vector((-0.13, -0.14, 0)), Vector((0.16, -0.09, 0)))):
        c = top + d
        b.cyl(tuple(c), 0.05, 0.05, 0.006, CREAM, seg=16)
        b.lathe(tuple(c + Vector((0, 0, 0.006))), [(0, 0), (0.022, 0), (0.033, 0.035), (0.034, 0.045), (0.0, 0.045)],
                (ROSE, SAGE)[k], seg=14)
    b.build('TeaTable', coll)


def sofa(coll, M):
    """A deep three-seat sofa facing the fire (M: +X the way it faces), its back to the room: tufted, on turned feet,
    with cushions and a knitted throw over the back."""
    b = CB()
    rng = random.Random(77)
    hl, d = 1.0, 0.9
    c = SOFA
    b.box((0.0, 0, 0.25), (d, 2 * hl, 0.24), c, bevel=0.05, mtx=M)                                   # base
    for k in range(3):                                                                               # seat cushions
        y = -hl + 0.16 + (k + 0.5) * (2 * hl - 0.32) / 3
        b.box((0.07, y, 0.42), (d - 0.24, (2 * hl - 0.32) / 3 - 0.012, 0.11), mix(c, CREAM, 0.14), bevel=0.045, mtx=M)
    b.box((-d / 2 + 0.095, 0, 0.6), (0.21, 2 * hl - 0.02, 0.62), c, bevel=0.07, mtx=M)              # back
    for k in range(3):                                                                               # back cushions
        y = -hl + 0.16 + (k + 0.5) * (2 * hl - 0.32) / 3
        b.box((-d / 2 + 0.25, y, 0.66), (0.14, (2 * hl - 0.32) / 3 - 0.02, 0.4), mix(c, CREAM, 0.1), bevel=0.06,
              mtx=M @ Matrix.Rotation(R(-8), 4, 'Y'))
    for s in (-1, 1):                                                                                # rolled arms
        b.box((0.006, s * (hl - 0.08), 0.42), (d - 0.012, 0.16, 0.3), c, bevel=0.06, mtx=M)
        b.cyl((0, 0, 0), 0.1, 0.1, d - 0.04, c, seg=12, mtx=M @ Matrix.Translation((d / 2 - 0.01, s * (hl - 0.08), 0.56)) @
              Matrix.Rotation(R(-90), 4, 'Y'))
    for k in range(5):                                                                               # buttons on the back
        b.ico(tuple(M @ Vector((-d / 2 - 0.012, -0.7 + k * 0.35, 0.7))), 0.014, mix(c, INK, 0.3), sub=1, jit=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.lathe(tuple(M @ Vector((sx * (d / 2 - 0.08), sy * (hl - 0.08), 0.0))),
                    [(0, 0), (0.025, 0), (0.035, 0.06), (0.03, 0.13), (0, 0.13)], WOOD_D, 'M_Wood', seg=8)
    for y, col, s, tilt in ((-0.62, MUSTARD, 1.0, 14), (-0.34, ROSE, 0.85, -8), (0.6, CREAM, 0.95, -12)):
        b.box((-0.18, y, 0.68), (0.14 * s, 0.38 * s, 0.34 * s), col, bevel=0.06, rot=R(tilt), mtx=M)
    # a throw over the back, hanging toward the room
    for k in range(6):
        col = (RUST, CREAM, RUST, MUSTARD, RUST, CREAM)[k]
        y = 0.06 + k * 0.075
        b.box((-d / 2 + 0.1, y, 0.92), (0.24, 0.07, 0.025), col, jit=0.02, mtx=M)
        b.box((-d / 2 - 0.026, y, 0.68), (0.022, 0.07, 0.46), col, jit=0.02, mtx=M)
    for k in range(5):
        b.ico(tuple(M @ Vector((-d / 2 - 0.03, 0.08 + k * 0.09, 0.44))), 0.016, CREAM, sub=1, jit=0)
    b.build('Sofa', coll)


def door(coll):
    """The way back out (tasks 40, 45): an arched plank door in wall R, beside the fire, in a timber surround with
    a stone threshold, a rag mat in front of it and a lantern over it."""
    b, g, d = CB(), CB(), CB()
    o = DOOR
    du, dw, spring = o['u'], o['w'], o['v1']
    Fd = WALL_R @ Matrix.Translation((du, 0, 0.08))          # w: -0.06 (the room side) .. 0 (outside)
    outline = [(-dw / 2 + 0.01, 0.012), (dw / 2 - 0.01, 0.012), *arc(0, spring, dw / 2 - 0.01, 0, math.pi, 14)]
    d.extrude(outline, 0.06, WOOD, 'M_Wood', frame=Fd @ Matrix.Rotation(math.pi, 4, 'Y'), jit=0.02)
    for k in range(1, 5):          # the joints between its planks, both faces
        u = -dw / 2 + k * dw / 5
        hgt = spring + math.sqrt(max(0, (dw / 2) ** 2 - u * u)) - 0.03
        for w in (-0.065, 0.005):
            d.box((u, hgt / 2, w), (0.012, hgt - 0.04, 0.01), WOOD_D, 'M_Wood', jit=0, mtx=Fd)
    # inside: two ledges and a brace between them, a brass latch and a knob
    for v in (0.32, 1.22):
        d.box((0.0, v, -0.07), (dw - 0.08, 0.07, 0.024), BEAM_D, 'M_Wood', jit=0, mtx=Fd)
    d.beam(Fd @ Vector((dw / 2 - 0.1, 0.38, -0.068)), Fd @ Vector((-dw / 2 + 0.1, 1.16, -0.068)), 0.06, 0.02, BEAM_D,
           'M_Wood', up=tuple(Fd.to_3x3() @ Vector((0, 0, -1))), jit=0)
    d.box((-dw / 2 + 0.14, 0.95, -0.066), (0.05, 0.12, 0.014), BRASS, jit=0, mtx=Fd)
    d.cyl((0, 0, 0), 0.022, 0.022, 0.05, BRASS, seg=8, mtx=Fd @ Matrix.Translation((-dw / 2 + 0.14, 1.02, -0.12)))
    # outside: strap hinges (seen only through the island's door, task 40)
    for v in (0.32, 1.22):
        d.box((dw * 0.08, v, 0.004), (dw * 0.84, 0.05, 0.012), INK, jit=0, mtx=Fd)
    d.build('Door', coll, origin=(-0.05, du + dw / 2, 0), extras={'hotspot': 'door', 'hinge': 1})
    # the surround: timber jambs on plinths, a ring of oak voussoirs with a keystone, a stone threshold
    F = WALL_R
    r = dw / 2
    for s in (-1, 1):
        u = du + s * (r + 0.06)
        b.box((u, spring / 2, -0.022), (0.12, spring, 0.044), BEAM, 'M_Wood', bevel=0.006, mtx=F)
        b.box((u, 0.1, -0.03), (0.15, 0.2, 0.06), BEAM_D, 'M_Wood', bevel=0.008, mtx=F)
        b.box((du + s * (r - 0.011), spring / 2, T / 2), (0.022, spring, T + 0.02), WOOD, 'M_Wood', mtx=F)
    voussoirs(b, F, du, spring, r, r + 0.12, -0.044, -0.001, 13, BEAM, 'M_Wood', gap=0.004, key=0.05)
    voussoirs(b, F, du, spring, r - 0.022, r - 0.002, -0.02, T + 0.02, 22, WOOD, 'M_Wood', gap=0.002)
    b.box((du, 0.012, T / 2), (dw - 0.02, 0.024, T + 0.1), STONE, 'M_Stone', bevel=0.006, mtx=F)
    # the mat, and a lantern on a bracket over the arch
    for k in range(5):
        col = (RUST, CREAM, RUST, MUSTARD, RUST)[k]
        b.box((0.42, du - 0.24 + k * 0.15, 0.005), (0.52, 0.14, 0.01), col, jit=0.02)
    lc = wall_lantern(b, g, F, du, spring + r + 0.36, reach=0.3)
    b.build('DoorSurround', coll)
    g.build('DoorSurround_Glow', coll, extras={'glow': 1})
    E('Light_door', coll, tuple(lc), extras={'watts': 9})
    return F @ Vector((du, 1.1, -0.05))


# ---------------------------------------------------------------------------------------------------- the kitchen

def kitchen(coll):
    """The kitchen along wall R: a tall pantry, base cabinets under a butcher-block counter with a farmhouse sink
    under the window, a cream cookstove under a plaster hood with the copper kettle on it, open shelves of plates
    and jars, a tiled splashback, and everything a counter collects."""
    b, g, kt = CB(), CB(), CB()
    rng = random.Random(61)
    F = WALL_R
    dep, ch = 0.6, 0.9                   # cabinet depth, counter height
    u0, u1 = KITCHEN
    pan = (u0 + 0.02, u0 + 0.67)
    runA = (pan[1], 4.86)
    rng_u = (runA[1] + 0.02, runA[1] + 0.8)
    runB = (rng_u[1] + 0.02, u1)
    sink_u = WIN_SINK['u']
    cream = srgb('#efe2c6')
    sage = srgb('#9fb59b')
    blk = srgb('#3a3640')

    def at(u, v, d):       # wall-frame position: u along the wall, v up, d out from the wall into the room
        return F @ Vector((u, v, -d))

    def bx(u, v, d, su, sv, sd, col, mat='M_Plain', bevel=0.0, jit=0.03):
        b.box((u, v, -d), (su, sv, sd), col, mat, bevel=bevel, jit=jit, mtx=F)

    # ---- the pantry: a tall painted cupboard, glazed above, panelled below, a crown and baskets on top
    pu, pw = (pan[0] + pan[1]) / 2, pan[1] - pan[0]
    bx(pu, 1.1, dep / 2, pw, 2.2, dep - 0.02, sage, 'M_Wood', bevel=0.008)
    for s in (-1, 1):
        cu = pu + s * pw / 4
        bx(cu, 0.48, dep - 0.012, pw / 2 - 0.05, 0.8, 0.02, mix(sage, CREAM, 0.12), 'M_Wood', bevel=0.004)
        bx(cu, 0.48, dep - 0.001, pw / 2 - 0.16, 0.6, 0.006, mix(sage, INK, 0.08), 'M_Wood')
        bx(cu, 1.48, dep - 0.012, pw / 2 - 0.05, 1.12, 0.02, mix(sage, CREAM, 0.12), 'M_Wood', bevel=0.004)
        bx(cu, 1.48, dep - 0.001, pw / 2 - 0.15, 0.98, 0.006, srgb('#d9e6e9'), 'M_Plain', jit=0)
        bx(cu, 1.48, dep + 0.005, 0.018, 0.98, 0.006, mix(sage, CREAM, 0.12), 'M_Wood', jit=0)
        b.ico(tuple(at(pu + s * 0.04, 0.98, dep + 0.01)), 0.014, BRASS, sub=1, jit=0)
    bx(pu, 0.94, dep - 0.01, pw - 0.04, 0.06, 0.025, mix(sage, CREAM, 0.2), 'M_Wood')
    bx(pu, 2.22, dep / 2 + 0.01, pw + 0.06, 0.05, dep + 0.04, WOOD_D, 'M_Wood', bevel=0.006)
    # jars behind the glass, on two shelves
    for k, v in enumerate((1.02, 1.42)):
        bx(pu, v - 0.01, dep / 2, pw - 0.06, 0.02, dep - 0.1, WOOD_L, 'M_Wood', jit=0.02)
        for j in range(4):
            col = (srgb('#e8cf6a'), srgb('#e9a3b4'), srgb('#cfe3d0'), srgb('#d98b5f'))[(j + k) % 4]
            p = at(pan[0] + 0.1 + j * 0.15, v, dep * 0.55)
            b.lathe(tuple(p), [(0, 0), (0.045, 0), (0.048, 0.14), (0.03, 0.16), (0.03, 0.18), (0, 0.18)], col, seg=10)
            b.cyl(tuple(p + Vector((0, 0, 0.165))), 0.034, 0.034, 0.025, WOOD_D, 'M_Wood', seg=10, jit=0)
    for j, col in enumerate((srgb('#c9a27a'), srgb('#b98f66'))):
        p = at(pan[0] + 0.18 + j * 0.3, 2.245, dep / 2)
        b.box(tuple(p + Vector((0, 0, 0.08))), (0.26, 0.24, 0.16), col, 'M_Wood', bevel=0.02, rot=R(rng.uniform(-6, 6)))

    # ---- base cabinets under the counter (run A with the sink, run B by the threshold)
    def base_run(ua, ub, skip=None):
        uc, w = (ua + ub) / 2, ub - ua
        bx(uc, 0.05, dep / 2 - 0.04, w, 0.1, dep - 0.1, BEAM_D, 'M_Wood', jit=0)          # the toe kick
        for a, c in ((ua, skip[0]), (skip[1], ub)) if skip else ((ua, ub),):
            if c - a < 0.05:
                continue
            m, wd = (a + c) / 2, c - a
            bx(m, (0.1 + ch - 0.04) / 2, dep / 2, wd, ch - 0.04 - 0.1, dep - 0.02, cream, 'M_Wood', jit=0.02)
            n = max(1, round(wd / 0.46))
            dwid = wd / n
            for k in range(n):
                cu = a + (k + 0.5) * dwid
                bx(cu, ch - 0.17, dep - 0.008, dwid - 0.03, 0.15, 0.02, mix(cream, CREAM, 0.3), 'M_Wood', bevel=0.004)
                bx(cu, ch - 0.17, dep + 0.004, 0.1, 0.016, 0.01, BRASS, jit=0)
                bx(cu, 0.42, dep - 0.008, dwid - 0.03, 0.42, 0.02, mix(cream, CREAM, 0.3), 'M_Wood', bevel=0.004)
                bx(cu, 0.42, dep + 0.003, dwid - 0.12, 0.32, 0.006, mix(cream, WOOD_L, 0.25), 'M_Wood', jit=0)
                b.ico(tuple(at(cu + (dwid / 2 - 0.06) * (1 if k % 2 else -1), 0.56, dep + 0.008)), 0.013, BRASS, sub=1, jit=0)
    sink_w = 0.64
    base_run(*runA, skip=(sink_u - sink_w / 2, sink_u + sink_w / 2))
    base_run(*runB)
    # the counters: butcher block, around the sink
    for a, c in ((runA[0], sink_u - sink_w / 2), (sink_u + sink_w / 2, runA[1]), runB):
        bx((a + c) / 2, ch - 0.02, dep / 2 + 0.02, c - a, 0.04, dep + 0.03, WOOD_L, 'M_Wood', bevel=0.004, jit=0.02)
    # the farmhouse sink: an apron front, a basin, a brass tap
    s0, s1 = sink_u - sink_w / 2, sink_u + sink_w / 2
    bx(sink_u, 0.62 + 0.14, 0.035, sink_w, 0.28, 0.07, CREAM, jit=0)                     # back wall of the basin
    bx(sink_u, 0.62 + 0.14, dep + 0.01 - 0.035, sink_w, 0.28, 0.07, CREAM, jit=0)        # the apron
    for s in (-1, 1):
        bx(sink_u + s * (sink_w / 2 - 0.035), 0.62 + 0.14, dep / 2 + 0.005, 0.07, 0.28, dep - 0.13, CREAM, jit=0)
    bx(sink_u, 0.64, dep / 2 + 0.005, sink_w - 0.14, 0.04, dep - 0.13, srgb('#d9d0c2'), jit=0)
    bx(sink_u, 0.31, dep / 2, sink_w, 0.62 - 0.1, dep - 0.02, cream, 'M_Wood', jit=0.02)     # cupboard under it
    bx(sink_u, 0.36, dep - 0.008, sink_w - 0.06, 0.4, 0.02, mix(cream, CREAM, 0.3), 'M_Wood', bevel=0.004)
    tap = at(sink_u, ch, 0.06)
    b.cyl(tuple(tap), 0.02, 0.022, 0.03, BRASS, seg=8, jit=0)
    b.tube([tap + Vector((0, 0, 0.02)), tap + Vector((0, 0, 0.24)), tap + Vector((0.12, 0, 0.27)),
            tap + Vector((0.2, 0, 0.2))], [0.012] * 4, BRASS, seg=8)
    for s in (-1, 1):
        q = at(sink_u + s * 0.11, ch + 0.05, 0.06)
        b.cyl(tuple(q - Vector((0, 0, 0.05))), 0.012, 0.012, 0.05, BRASS, seg=6, jit=0)
        b.box(tuple(q + Vector((0, 0, 0.005))), (0.07, 0.012, 0.012), BRASS, jit=0)
        b.box(tuple(q + Vector((0, 0, 0.005))), (0.012, 0.07, 0.012), BRASS, jit=0)
    # a dish rack with plates to the sink's left; a cutting board leaning on the splashback to its right
    rk = at(runA[0] + 0.22, ch, 0.32)
    b.box(tuple(rk + Vector((0, 0, 0.012))), (0.28, 0.24, 0.024), WOOD_D, 'M_Wood', jit=0)
    for k in range(5):
        p = rk + F.to_3x3() @ Vector((-0.1 + k * 0.05, 0.13, 0))
        b.cyl((0, 0, 0), 0.1, 0.1, 0.012, (CREAM, srgb('#cfe0e6'), CREAM, srgb('#f3c9c0'), CREAM)[k], seg=18, jit=0,
              mtx=Matrix.Translation(p) @ (F.to_3x3() @ Matrix.Rotation(R(90), 3, 'Y')).to_4x4() @
              Matrix.Rotation(R(8), 4, 'X') @ Matrix.Translation((0, 0, -0.006)))
    cb = at(sink_u + 0.5, ch + 0.2, 0.05)
    b.box(tuple(cb), (0.035, 0.26, 0.36), WOOD_L, 'M_Wood', bevel=0.01,
          rot=0.0)

    # ---- the cookstove: cream enamel, black top, an oven door with a window, a warming shelf at its back
    ru, rw = (rng_u[0] + rng_u[1]) / 2, rng_u[1] - rng_u[0]
    kt.box((0, 0, 0), (1, 1, 1), cream, jit=0, mtx=F @ Matrix.Translation((ru, 0.06 + (ch - 0.08) / 2, -0.33)) @
           Matrix.Diagonal((rw, ch - 0.08, 0.62, 1)))
    for s in (-1, 1):
        kt.box(tuple(at(ru + s * (rw / 2 - 0.05), 0.03, 0.56)), (0.08, 0.08, 0.06), blk, jit=0)
        kt.box(tuple(at(ru + s * (rw / 2 - 0.05), 0.03, 0.08)), (0.08, 0.08, 0.06), blk, jit=0)
    b_top = Matrix.Translation(at(ru, ch - 0.01, 0.33))
    kt.box((0, 0, 0), (1, 1, 1), blk, jit=0, mtx=b_top @ (F.to_3x3()).to_4x4() @ Matrix.Diagonal((rw + 0.02, 0.04, 0.64, 1)))
    od = F @ Matrix.Translation((ru, 0.38, -0.645))
    kt.box((0, 0, 0), (rw - 0.14, 0.42, 0.024), mix(cream, CREAM, 0.3), bevel=0.01, jit=0, mtx=od)
    kt.box((0, 0.03, -0.014), (rw - 0.34, 0.16, 0.008), srgb('#3c3540'), jit=0, mtx=od)
    kt.cyl((0, 0, 0), 0.012, 0.012, rw - 0.2, BRASS, seg=8, jit=0,
           mtx=od @ Matrix.Translation((-(rw - 0.2) / 2, 0.24, -0.045)) @ Matrix.Rotation(R(90), 4, 'Y'))
    for s in (-1, 1):
        kt.box((0, 0, 0), (0.02, 0.02, 0.035), BRASS, jit=0, mtx=od @ Matrix.Translation((s * (rw - 0.2) / 2, 0.24, -0.025)))
    for k in range(3):   # knobs along the top front
        kt.cyl((0, 0, 0), 0.02, 0.02, 0.025, blk, seg=10, jit=0,
               mtx=F @ Matrix.Translation((ru - 0.2 + k * 0.2, ch - 0.12, -0.645)) @ Matrix.Rotation(R(180), 4, 'X'))
    for s in (-1, 1):    # two burner rings
        q = at(ru + s * 0.17, ch + 0.012, 0.36)
        kt.ring(0.1, 0.075, 0.008, srgb('#55505c'), seg=18, frame=Matrix.Translation(q))
    kt.box(tuple(at(ru, ch + 0.15, 0.05)), (0.05, rw, 0.3), cream, jit=0)        # the back panel
    kt.box(tuple(at(ru, ch + 0.31, 0.1)), (0.16, rw - 0.04, 0.025), blk, jit=0)  # and its warming shelf
    # the copper kettle on the left burner, a pot on the right
    kp = at(ru - 0.17, ch + 0.016, 0.36)
    kt.lathe(tuple(kp), [(0, 0), (0.09, 0), (0.105, 0.04), (0.1, 0.1), (0.075, 0.14), (0.04, 0.16), (0.035, 0.17),
                         (0, 0.175)], COPPER, seg=16)
    kt.ico(tuple(kp + Vector((0, 0, 0.185))), 0.018, INK, sub=1, jit=0)
    spout_dir = F.to_3x3() @ Vector((0, 0, -1))
    sp0 = kp + Vector((0, 0, 0.06)) + spout_dir * 0.09
    sp1 = sp0 + spout_dir * 0.08 + Vector((0, 0, 0.07))
    kt.tube([sp0, sp0 + spout_dir * 0.045 + Vector((0, 0, 0.03)), sp1], [0.02, 0.014, 0.01], COPPER, seg=8)
    hdl = [kp + Vector((0, 0, 0.13)) - spout_dir * 0.06, kp + Vector((0, 0, 0.26)), kp + Vector((0, 0, 0.13)) + spout_dir * 0.06]
    kt.tube(hdl, [0.009] * 3, INK, seg=6)
    pp = at(ru + 0.17, ch + 0.016, 0.3)
    kt.cyl(tuple(pp), 0.11, 0.11, 0.13, blk, seg=16)
    kt.cyl(tuple(pp + Vector((0, 0, 0.13))), 0.112, 0.112, 0.012, srgb('#55505c'), seg=16)
    kt.ico(tuple(pp + Vector((0, 0, 0.155))), 0.018, WOOD_D, sub=1, jit=0)
    kt.build('Kettle', coll, extras={'hotspot': 'kitchen'})
    E('Steam', coll, tuple(sp1 + Vector((0, 0, 0.02))))
    # the hood over it: plaster, tapering back to the wall, with a timber shelf of spice jars at its foot
    h0, h1 = 1.68, 2.42
    hw0, hw1, hd0, hd1 = rw / 2 + 0.06, rw / 2 - 0.08, 0.5, 0.28
    pts = []
    for (v, hw, hd) in ((h0 + 0.14, hw0, hd0), (h1, hw1, hd1)):
        pts.append([at(ru - hw, v, 0.0), at(ru + hw, v, 0.0), at(ru + hw, v, hd), at(ru - hw, v, hd)])
    ring_a = [b.bm.verts.new(p) for p in pts[0]]
    ring_b = [b.bm.verts.new(p) for p in pts[1]]
    faces = [b.bm.faces.new(ring_a[::-1]), b.bm.faces.new(ring_b)]
    for i in range(4):
        j = (i + 1) % 4
        faces.append(b.bm.faces.new((ring_a[i], ring_a[j], ring_b[j], ring_b[i])))
    b.paint(faces, PLASTER, 'M_CottagePlaster', jit=0)
    bx(ru, h0 - 0.025, 0.3, rw + 0.2, 0.05, 0.62, BEAM, 'M_Wood', bevel=0.006)
    for k in range(7):
        p = at(ru - 0.36 + k * 0.12, h0, 0.52)
        col = (srgb('#c8704f'), srgb('#e8cf6a'), srgb('#9db896'), srgb('#d98b5f'), srgb('#efe6d6'), srgb('#a46b4c'),
               srgb('#e9a3b4'))[k]
        b.lathe(tuple(p), [(0, 0), (0.028, 0), (0.028, 0.08), (0, 0.08)], srgb('#dfe8ea'), seg=8)
        b.cyl(tuple(p + Vector((0, 0, 0.004))), 0.024, 0.024, 0.05, col, seg=8, jit=0)
        b.cyl(tuple(p + Vector((0, 0, 0.08))), 0.03, 0.03, 0.02, WOOD_D, 'M_Wood', seg=8, jit=0)
    for k, (du_, r_) in enumerate(((-0.26, 0.09), (0.0, 0.11), (0.25, 0.08))):     # copper pans hung under the shelf
        hook = at(ru + du_, h0 - 0.05, 0.56)
        b.beam(hook, hook - Vector((0, 0, 0.06)), 0.006, 0.006, INK, jit=0)
        pc = hook - Vector((0, 0, 0.08 + r_))
        b.cyl((0, 0, 0), r_, r_ * 0.8, 0.04, COPPER, seg=16, jit=0,
              mtx=Matrix.Translation(pc) @ (F.to_3x3() @ Matrix.Rotation(R(90), 3, 'X')).to_4x4() @
              Matrix.Translation((0, 0, -0.02)))
    # ---- splashback tiles: cream and sage squares, over both runs and taller behind the stove
    def tiles(ua, ub, va, vb, size=0.1):
        nu, nv = max(1, round((ub - ua) / size)), max(1, round((vb - va) / size))
        su, sv = (ub - ua) / nu, (vb - va) / nv
        bx((ua + ub) / 2, (va + vb) / 2, 0.003, ub - ua, vb - va, 0.006, srgb('#d8cbb3'), jit=0)
        for i in range(nu):
            for j in range(nv):
                col = TILE_A if (i + j) % 2 else mix(TILE_B, CREAM, 0.35)
                bx(ua + (i + 0.5) * su, va + (j + 0.5) * sv, 0.009, su - 0.008, sv - 0.008, 0.008,
                   mix(col, CREAM, rng.random() * 0.2), 'M_Stone', jit=0.02)
    win0 = WIN_SINK['u'] - WIN_SINK['w'] / 2 - 0.07
    win1 = WIN_SINK['u'] + WIN_SINK['w'] / 2 + 0.07
    tiles(runA[0], win0, ch, 1.5)
    tiles(win0, win1, ch, WIN_SINK['v0'] - 0.07)
    tiles(win1, runA[1], ch, 1.5)
    tiles(rng_u[0] - 0.02, rng_u[1] + 0.02, ch + 0.3, h0 - 0.05)
    tiles(runB[0], runB[1], ch, 1.3)
    # ---- open shelves over run B: plates, mugs on hooks, jars and a teapot
    for k, v in enumerate((1.36, 1.78, 2.2)):
        bx((runB[0] + runB[1]) / 2, v, 0.15, runB[1] - runB[0] - 0.06, 0.03, 0.28, WOOD, 'M_Wood', jit=0.02)
        for s in (-1, 1):
            bt = at((runB[0] + runB[1]) / 2 + s * ((runB[1] - runB[0]) / 2 - 0.12), v - 0.07, 0.1)
            b.box(tuple(bt), (0.03, 0.12, 0.13), BEAM_D, 'M_Wood', rot=R(90), jit=0)
    base = (runB[0] + 0.12)
    for k in range(5):   # plates on edge, leaning back
        p = at(base + k * 0.055, 1.375, 0.12)
        b.cyl((0, 0, 0), 0.11, 0.11, 0.014, (CREAM, srgb('#cfe0e6'), CREAM, srgb('#f3c9c0'), CREAM)[k], seg=20, jit=0,
              mtx=Matrix.Translation(p + Vector((0, 0, 0.11))) @ (F.to_3x3() @ Matrix.Rotation(R(90), 3, 'Y')).to_4x4() @
              Matrix.Rotation(R(-12), 4, 'X') @ Matrix.Translation((0, 0, -0.007)))
    for k in range(4):   # mugs hanging under the middle shelf
        hook = at(runB[0] + 0.5 + k * 0.11, 1.765, 0.2)
        b.beam(hook, hook - Vector((0, 0, 0.05)), 0.005, 0.005, BRASS, jit=0)
        m = hook - Vector((0, 0, 0.13))
        b.lathe(tuple(m), [(0, 0), (0.035, 0), (0.038, 0.08), (0.033, 0.08), (0.03, 0.01), (0, 0.01)],
                (ROSE, SAGE, MUSTARD, TEAL)[k], seg=10)
    for k in range(5):   # jars on the middle shelf
        p = at(runB[0] + 0.12 + k * 0.1, 1.795, 0.14)
        col = GLASS_JARS[k % len(GLASS_JARS)]
        b.lathe(tuple(p), [(0, 0), (0.035, 0), (0.038, 0.11), (0.025, 0.13), (0.025, 0.14), (0, 0.14)], col, seg=10)
        b.cyl(tuple(p + Vector((0, 0, 0.13))), 0.028, 0.028, 0.02, BRASS if k % 2 else WOOD_D, seg=8, jit=0)
    tp = at(runB[0] + 0.66, 2.215, 0.14)
    b.lathe(tuple(tp), [(0, 0), (0.05, 0), (0.075, 0.03), (0.08, 0.06), (0.068, 0.095), (0.04, 0.11), (0.012, 0.14),
                        (0, 0.145)], srgb('#e9c4b8'), seg=14)
    for k in range(3):   # bowls stacked on the top shelf
        b.lathe(tuple(at(runB[0] + 0.26, 2.215 + k * 0.035, 0.14)), [(0, 0), (0.05, 0), (0.085, 0.04), (0.08, 0.045),
                                                                    (0, 0.01)], (CREAM, SAGE, CREAM)[k], seg=14)
    # ---- on the counter: a bread box, canisters, a fruit bowl, a crock of spoons, a basil pot
    bb = at(runB[0] + 0.18, ch, 0.24)
    b.box(tuple(bb + Vector((0, 0, 0.1))), (0.3, 0.24, 0.2), WOOD_D, 'M_Wood', bevel=0.02,
          rot=math.atan2((F.to_3x3() @ Vector((1, 0, 0))).y, (F.to_3x3() @ Vector((1, 0, 0))).x))
    for k, col in enumerate((CREAM, SAGE, ROSE)):
        p = at(runB[0] + 0.42 + k * 0.12, ch, 0.12)
        h = 0.2 - k * 0.04
        b.cyl(tuple(p), 0.05, 0.05, h, col, seg=12)
        b.cyl(tuple(p + Vector((0, 0, h))), 0.053, 0.053, 0.02, WOOD_D, 'M_Wood', seg=12, jit=0)
        b.ico(tuple(p + Vector((0, 0, h + 0.03))), 0.014, BRASS, sub=1, jit=0)
    fb = at(runB[0] + 0.72, ch, 0.36)
    b.lathe(tuple(fb), [(0, 0), (0.06, 0), (0.12, 0.06), (0.115, 0.065), (0, 0.015)], srgb('#d9d0c2'), seg=16)
    for k in range(6):
        a = 2 * math.pi * k / 6
        b.ico(tuple(fb + Vector((math.cos(a) * 0.055, math.sin(a) * 0.055, 0.075 + (k % 2) * 0.03))), 0.04,
              (srgb('#f0a23c'), srgb('#d95a4a'), srgb('#f2cf4a'))[k % 3], sub=1, jit=0.05)
    ck = at(runA[0] + 0.62, ch, 0.12)
    b.cyl(tuple(ck), 0.06, 0.055, 0.14, srgb('#b98f66'), 'M_Roof', seg=10)
    for k in range(5):
        a = 2 * math.pi * k / 5
        p0 = ck + Vector((math.cos(a) * 0.02, math.sin(a) * 0.02, 0.05))
        p1 = ck + Vector((math.cos(a) * 0.07, math.sin(a) * 0.07, 0.3 + rng.uniform(-0.03, 0.04)))
        b.beam(p0, p1, 0.012, 0.012, WOOD_L, 'M_Wood', jit=0)
        b.ico(tuple(p1), 0.026, WOOD_L, 'M_Wood', sub=1, scale=(1, 1, 1.5), jit=0)
    bp = at(win1 - 0.08, WIN_SINK['v0'] - 0.02, 0.05)
    b.cyl(tuple(bp), 0.045, 0.055, 0.1, POT, 'M_Roof', seg=10)
    for k in range(7):
        a = 2 * math.pi * k / 7
        b.ico(tuple(bp + Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, 0.15 + rng.uniform(0, 0.05)))), 0.04,
              mix(LEAF, srgb('#8fbf72'), rng.random()), sub=1, scale=(1.2, 1.2, 0.6), jit=0.05)
    # a sill for the window (the counter's splashback stops under it)
    bx(WIN_SINK['u'], WIN_SINK['v0'] - 0.05, 0.05, WIN_SINK['w'] + 0.16, 0.04, 0.12, WOOD_L, 'M_Wood', jit=0.02)
    # a lantern on a bracket over run B, for the evening
    kl = wall_lantern(b, g, F, runB[0] + 0.52, 2.4, reach=0.34)
    b.build('Kitchen', coll, extras={'hotspot': 'kitchen'})
    g.build('Kitchen_Glow', coll, extras={'glow': 1})
    E('Light_kitchen', coll, tuple(kl), extras={'watts': 14})
    E('Light_kitchen_stove', coll, tuple(at(ru, h0 - 0.12, 0.4)), extras={'watts': 6})
    return at(ru, ch + 0.2, 0.3)


GLASS_JARS = [srgb(c) for c in ('#e8cf6a', '#cfe3d0', '#e9a3b4', '#d98b5f', '#efe6d6')]


def dining(coll, c):
    """A little round table on the kitchen's tiles: two chairs, a jug of flowers, a candle in a jar, a loaf."""
    b, g = CB(), CB()
    c = Vector(c)
    th = 0.74
    b.cyl(tuple(c + Vector((0, 0, th - 0.035))), 0.45, 0.45, 0.035, WOOD, 'M_Wood', seg=28)
    b.cyl(tuple(c + Vector((0, 0, th - 0.07))), 0.38, 0.38, 0.035, WOOD_D, 'M_Wood', seg=28)
    b.lathe(tuple(c), [(0, 0), (0.24, 0), (0.24, 0.04), (0.08, 0.08), (0.05, 0.2), (0.07, 0.4), (0.045, 0.6),
                       (0.07, th - 0.07), (0, th - 0.07)], WOOD_D, 'M_Wood', seg=12)
    jug = c + Vector((0.08, -0.06, th))
    b.lathe(tuple(jug), [(0, 0), (0.05, 0), (0.065, 0.06), (0.05, 0.13), (0.04, 0.16), (0.048, 0.18), (0, 0.18)],
            srgb('#9db8c9'), seg=12)
    rng = random.Random(5)
    for k in range(9):
        a = 2 * math.pi * k / 9
        tip = jug + Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.34 + rng.uniform(-0.04, 0.06)))
        b.tube([jug + Vector((0, 0, 0.16)), tip], [0.004, 0.003], LEAF_D, seg=4)
        b.ico(tuple(tip), 0.03, (srgb('#f2cf4a'), srgb('#fdf8f0'), srgb('#e9a3b4'))[k % 3], sub=1, scale=(1, 1, 0.7))
    cj = c + Vector((-0.16, 0.12, th))
    b.lathe(tuple(cj), [(0, 0), (0.04, 0), (0.04, 0.09), (0, 0.09)], srgb('#e9c79a'), seg=10)
    g.ico(tuple(cj + Vector((0, 0, 0.11))), 0.015, srgb('#ffd27a'), 'M_Glow', sub=1, scale=(1, 1, 1.6), jit=0)
    lb = c + Vector((-0.05, -0.22, th))
    b.box(tuple(lb + Vector((0, 0, 0.01))), (0.3, 0.2, 0.02), WOOD_L, 'M_Wood', rot=R(20), jit=0)
    b.ico(tuple(lb + Vector((0, 0, 0.065))), 0.09, srgb('#d9a46a'), sub=2, scale=(1.4, 0.8, 0.6), jit=0)
    for d in (Vector((0.0, -0.66, 0)), Vector((0.56, 0.38, 0))):
        M = Matrix.Translation(c + d) @ Matrix.Rotation(math.atan2(-d.y, -d.x), 4, 'Z')
        b.box((0, 0, 0.45), (0.42, 0.42, 0.04), WOOD, 'M_Wood', bevel=0.008, mtx=M)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * 0.18, sy * 0.18, 0.22), (0.035, 0.035, 0.45), WOOD_D, 'M_Wood', mtx=M)
            b.box((-0.19, sx * 0.18, 0.7), (0.035, 0.035, 0.5), WOOD_D, 'M_Wood', mtx=M)
        for z in (0.62, 0.8):
            b.box((-0.19, 0, z), (0.022, 0.38, 0.05), WOOD, 'M_Wood', mtx=M)
        b.box((0.02, 0, 0.485), (0.36, 0.36, 0.04), SAGE, bevel=0.015, mtx=M)
    b.build('Dining', coll)
    g.build('Dining_Glow', coll, extras={'glow': 1})
    E('Light_dining', coll, tuple(cj + Vector((0, 0, 0.16))), extras={'watts': 4})


# ---------------------------------------------------------------------------------------------------- plants, lights

def plants(coll):
    b = CB()
    rng = random.Random(9)
    # a fiddle-leaf fig in a basket by the study, before the studio's frame
    pc = Vector((6.6, 0.62, 0))
    b.lathe(tuple(pc), [(0, 0), (0.17, 0), (0.2, 0.3), (0.21, 0.32), (0, 0.3)], srgb('#c9a27a'), 'M_Wood', seg=14)
    for k in range(3):
        b.ring(0.2 + k * 0.004, 0.19, 0.02, srgb('#a8865e'), seg=14, frame=Matrix.Translation(pc + Vector((0, 0, 0.06 + k * 0.09))))
    trunk = [pc + Vector((0, 0, 0.28)), pc + Vector((0.03, -0.02, 0.8)), pc + Vector((-0.02, 0.03, 1.35))]
    b.tube(trunk, [0.025, 0.02, 0.014], PAL['bark'], seg=6)
    for k in range(18):
        t = 0.3 + 0.7 * k / 17
        q = trunk[1].lerp(trunk[2], t) if t > 0.5 else trunk[0].lerp(trunk[1], t * 2)
        a = k * 2.4
        tip = q + Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, 0.06))
        b.tube([q, tip], [0.006, 0.005], LEAF_D, seg=4)
        b.ico(tuple(tip + Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, 0.02))), rng.uniform(0.08, 0.1),
              mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1.3, 0.9, 0.35), noise_amt=0.1, jit=0.05)
    # a fern on a stool at the inner corner of the L
    fs = Vector((4.62, 1.72, 0))
    b.cyl(tuple(fs + Vector((0, 0, 0.42))), 0.2, 0.2, 0.035, WOOD, 'M_Wood', seg=16)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.3
        b.beam(fs + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.42)), fs + Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, 0)),
               0.03, 0.03, WOOD_D, 'M_Wood')
    pot = fs + Vector((0, 0, 0.455))
    b.cyl(tuple(pot), 0.11, 0.14, 0.18, srgb('#d9d0c2'), 'M_Roof', seg=12)
    for k in range(16):
        a = 2 * math.pi * k / 16 + rng.uniform(-0.1, 0.1)
        p0 = pot + Vector((0, 0, 0.17))
        p1 = p0 + Vector((math.cos(a) * 0.2, math.sin(a) * 0.2, 0.16))
        p2 = p0 + Vector((math.cos(a) * 0.38, math.sin(a) * 0.38, -0.06 + rng.uniform(-0.05, 0.05)))
        b.tube([p0, p1, p2], [0.006, 0.005, 0.003], LEAF_D, seg=4)
        for t in (0.3, 0.5, 0.7, 0.9):
            q = p1.lerp(p2, t) if t > 0.5 else p0.lerp(p1, t * 2)
            b.ico(tuple(q), 0.032, mix(LEAF, srgb('#8fbf72'), rng.random()), sub=1, scale=(1.4, 1.0, 0.4), jit=0.05)
    # trailing ivy in a planter, hung on ropes from a wrought-iron bracket on wall L's post beside the study desk
    # (task 55: it used to hang from the studio threshold's tie beam, which came down)
    post = Vector((6.38, 0.037, 0))                  # the post's face (wall_timber: u 6.38, 0.036 proud of the wall)
    arm_z, reach = 2.17, 0.36
    b.box((post.x, post.y + 0.0065, arm_z - 0.09), (0.05, 0.012, 0.24), IRON, bevel=0.003, jit=0)       # the wall plate
    for z in (arm_z + 0.02, arm_z - 0.2):                                                                 # two nails
        b.ico((post.x, post.y + 0.014, z), 0.008, IRON, sub=1, jit=0)
    tip = Vector((post.x, post.y + reach, arm_z))
    b.beam(Vector((post.x, post.y + 0.012, arm_z)), tip, 0.014, 0.014, IRON, jit=0)                     # the arm
    b.beam(Vector((post.x, post.y + 0.012, arm_z - 0.19)), Vector((post.x, post.y + 0.2, arm_z - 0.007)),
           0.011, 0.011, IRON, jit=0)                                                                      # the strut
    b.tube([Vector((post.x, post.y + 0.07, arm_z - 0.035)), Vector((post.x, post.y + 0.1, arm_z - 0.1)),
            Vector((post.x, post.y + 0.15, arm_z - 0.09)), Vector((post.x, post.y + 0.16, arm_z - 0.05))],
           [0.006] * 4, IRON, seg=5)                                                                      # a scroll
    b.ico(tuple(tip + Vector((0, 0.012, 0))), 0.016, IRON, sub=1, jit=0)                                 # its finial
    hook = tip + Vector((0, -0.03, -0.012))
    b.beam(hook, hook + Vector((0, 0, -0.035)), 0.008, 0.008, IRON, jit=0)
    hp = hook + Vector((0, 0, -0.3))
    for a in (0.5, 2.6, 4.7):
        b.beam(hp + Vector((math.cos(a) * 0.09, math.sin(a) * 0.09, 0.15)), hook + Vector((0, 0, -0.035)), 0.006, 0.006,
               PAL['rope'], jit=0)
    b.cyl(tuple(hp), 0.09, 0.12, 0.16, CREAM, 'M_Roof', seg=12)
    for k in range(7):
        ang = 2 * math.pi * k / 7
        p0 = hp + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, 0.14))
        # shorter strands than under the old beam: they clear the fig below and the pinboard beside
        pts = [p0, p0 + Vector((math.cos(ang) * 0.08, math.sin(ang) * 0.08, -0.12)),
               p0 + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, -0.26 - rng.uniform(0, 0.22)))]
        b.tube(pts, [0.006, 0.005, 0.004], LEAF_D, seg=4)
        for t in (0.25, 0.5, 0.75, 1.0):
            q = pts[1].lerp(pts[2], t) if t > 0.3 else pts[0].lerp(pts[1], t * 3)
            b.ico(tuple(q), 0.032, mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1, 1, 0.5), jit=0.04)
    b.build('Plants', coll)


def string_lights(coll, runs):
    """Fairy lights along the walls' plates: a cord sagging between posts, warm bulbs on it. runs: (frame, u0, u1)."""
    cord, g = CB(), CB()
    bulbs = []
    for F, a, c in runs:
        n = max(6, int(round((c - a) / 0.1)))
        pts = [F @ Vector((a + (c - a) * k / n, PLATE - 0.09 - 0.12 * math.sin(math.pi * k / n), -0.07)) for k in range(n + 1)]
        cord.tube(pts, [0.005] * len(pts), INK, seg=4, cap=False)
        for k in range(2, n - 1, 3):
            q = pts[k] - Vector((0, 0, 0.025))
            cols = ('#ffd88a', '#ffc27a', '#ffe7b0', '#ffb3a0')
            g.ico(tuple(q), 0.02, srgb(cols[(k // 3 + len(bulbs)) % 4]), 'M_Glow', sub=1, scale=(1, 1, 1.25), jit=0)
            bulbs.append(q)
    cord.build('StringLights', coll)
    g.build('StringLights_Glow', coll, extras={'glow': 1, 'twinkle': 1})
    for k, q in enumerate(bulbs[::5]):
        E(f'Light_bulb_{k}', coll, tuple(q), extras={'watts': 2.5})


def build_living(coll):
    """Everything in the living room. Returns the points the views and close-ups look at."""
    fire_c, fire_n = fireplace(coll)
    shelf_c = bookshelf(coll, on_L(2.84, 0.045))
    window_seat(coll, on_L(WIN_SEAT['u'] - 0.005), WIN_SEAT)
    desk_c = study(coll, on_L(WIN_DESK['u']), WIN_DESK)
    chair_M = Matrix.Translation((2.2, 1.32, 0)) @ Matrix.Rotation(R(203), 4, 'Z')
    reading_corner(coll, chair_M)
    rug_c = Vector((2.3, 2.3, 0))
    rug(coll, rug_c)
    cat_c = cat_bed(coll, Vector((1.22, 1.74, 0)), 1.14)
    tea_table(coll, (2.42, 2.42, 0))
    sofa(coll, Matrix.Translation((3.38, 3.38, 0)) @ Matrix.Rotation(R(225), 4, 'Z'))
    door_c = door(coll)
    stove_c = kitchen(coll)
    dining(coll, (1.5, 4.6, 0))
    plants(coll)
    return dict(fire=(fire_c, fire_n), books=shelf_c, desk=desk_c, chair=chair_M, rug=rug_c, cat=cat_c, door=door_c,
                kitchen=stove_c)
